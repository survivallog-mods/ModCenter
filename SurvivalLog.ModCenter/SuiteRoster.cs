using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;
using System.Text.Json;
using BepInEx;

namespace SurvivalLog.ModCenter;

/// <summary>
/// 套件名单（v2.5.0 统一对象）：COS 桶根 suite.json 是套件的唯一名单来源——一个 mod 一条，带全部版本
/// （<see cref="RepoClient.UpdateInfo.Versions"/>，每行 stage 标明 preview / release）。本类是它的客户端
/// 驻留副本：<see cref="LoadCache"/> 启动读 BepInEx\ModCenter\suite-cache.json（上次成功拉取的落盘副本），
/// 网络检查成功后 <see cref="Apply"/> 整体替换并重写缓存。缓存不构成第二来源，只是 COS 数据的本地副本；
/// 指纹状态 suite-cache.state（名单 MD5 + 上次完整拉取时间）同拍落盘——<see cref="RepoClient"/> 每次检查
/// 先比发布侧指纹 suite.ver，未变就不下载名单。
/// 无缓存且拉取失败 → <see cref="Ready"/>=false（调用方按 spec §4 清单自报补偿降级）。
/// 生效名单 <see cref="Entries"/>：原样行按预览开关（<see cref="PreviewChannel.Enabled"/>）逐条过
/// <see cref="RepoClient.EffectiveOf"/>——开关关着时预览版本当不存在，全是预览版本的 mod 不显示；
/// 开关切换走 <see cref="SetPreview"/> 就地重建，不重新拉取。发布侧过渡期（旧版面板 ≤2.4.0 仍在）
/// 线上行同时带旧的平铺字段，本类只读 versions，不读平铺的版本字段。
/// 线程纪律：LoadCache/Apply/SetPreview 均主线程调用；<see cref="BuildRows"/> 的 localVers 由
/// <see cref="RepoDecision.CaptureLocalVersions"/> 主线程取好传入，本类不碰 Chainloader。序列化手写
/// StringBuilder + <see cref="JsonW.Str"/>（AOT 零反射纪律同 Payload.cs），入向解析 JsonDocument 逐行
/// 容错（缺 mod 丢行）；写临时文件 + File.Move 原子替换，坏缓存移存 .bad 自愈（PendingWriter.SafeLoad 同款）。
/// </summary>
internal static class SuiteRoster
{
    private static List<RepoClient.UpdateInfo> _raw;       // 名单原样行（null = 未就绪：无缓存且未成功拉取）
    private static List<RepoClient.UpdateInfo> _effective; // 生效行（按预览开关筛过，每个可见 mod 一行）
    private static string _previewKeyHash;                 // 名单顶层的预览秘钥哈希（null = 作者没开放预览）
    private static string _md5;                            // 当前名单的原始字节 MD5（= 发布侧指纹 suite.ver；null = 未知，下轮必拉名单）
    private static long _fullAt;                           // 上次完整拉取名单的 Unix 毫秒（低频全量的计时起点）

    private const long FullFetchIntervalMs = 7L * 24 * 60 * 60 * 1000;
    private static string CachePath => Path.Combine(Paths.BepInExRootPath, "ModCenter", "suite-cache.json");
    private static string StatePath => Path.Combine(Paths.BepInExRootPath, "ModCenter", "suite-cache.state");

    /// <summary>当前名单的原始字节 MD5（null = 未知）。<see cref="RepoClient"/> 每次检查先拉发布侧指纹
    /// suite.ver 与它比对，相同就不下载名单。</summary>
    public static string RosterMd5 => _md5;

    /// <summary>低频全量到期：距上次完整拉取满 7 天，或本机时钟早于上次拉取。到期的那次检查不看指纹、
    /// 直接拉完整名单——指纹只会被「绕过发布脚本手改名单」弄坏，这一条是它的兜底。</summary>
    public static bool FullFetchOverdue =>
        _fullAt <= 0 || NowMs - _fullAt >= FullFetchIntervalMs || NowMs < _fullAt;

    private static long NowMs => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    /// <summary>名单是否就绪（读到缓存或拉取成功过；缓存由成功轮写入，正常不为空表）。</summary>
    public static bool Ready => _raw != null;

    /// <summary>预览秘钥的 SHA-256（名单顶层 <c>previewKeyHash</c>，网络与缓存同源）；null = 没开放预览，任何秘钥都不对。</summary>
    public static string PreviewKeyHash => _previewKeyHash;

    /// <summary>生效名单条目（未就绪 = 空表；返回内表引用，调用方只读不改）。</summary>
    public static IReadOnlyList<RepoClient.UpdateInfo> Entries =>
        _effective ?? (IReadOnlyList<RepoClient.UpdateInfo>)Array.Empty<RepoClient.UpdateInfo>();

    /// <summary>按套件 GUID 查（key = <see cref="GuidOf"/>——显式字段优先，缺省命名约定）。</summary>
    public static bool TryGetByGuid(string guid, out RepoClient.UpdateInfo e)
    {
        e = null;
        if (_effective == null || string.IsNullOrEmpty(guid)) return false;
        foreach (var i in _effective)
            if (string.Equals(GuidOf(i), guid, StringComparison.OrdinalIgnoreCase)) { e = i; return true; }
        return false;
    }

    /// <summary>按仓键查（e.Mod，OrdinalIgnoreCase——仓键路由主键）。</summary>
    public static bool TryGetByRepo(string repoKey, out RepoClient.UpdateInfo e)
    {
        e = null;
        if (_effective == null || string.IsNullOrEmpty(repoKey)) return false;
        foreach (var i in _effective)
            if (string.Equals(i.Mod, repoKey, StringComparison.OrdinalIgnoreCase)) { e = i; return true; }
        return false;
    }

    /// <summary>某 mod 的某个版本在名单里的阶段（详情页只读状态标识用）：out stage = "preview" / null（正式）。
    /// 查的是原样行的全部版本——开关关着时预览版本不可见，但已装的预览版仍要如实标出。旧格式名单只有
    /// 正式版，一律按正式返回；名单里没有该版本（或没有该 mod）= false。</summary>
    public static bool TryGetStage(string guid, string version, out string stage)
    {
        stage = null;
        if (_raw == null || string.IsNullOrEmpty(guid) || string.IsNullOrEmpty(version)) return false;
        foreach (var r in _raw)
        {
            if (!string.Equals(GuidOf(r), guid, StringComparison.OrdinalIgnoreCase)) continue;
            if (r.Versions == null) return true; // 旧格式名单：只有正式版
            foreach (var v in r.Versions)
                if (string.Equals(v.Version, version, StringComparison.OrdinalIgnoreCase)) { stage = v.Stage; return true; }
            return false;
        }
        return false;
    }

    /// <summary>按 dll 文件名查名单原样行（停用行 guid=dll 相对名 → 套件 mod 的中文名/预览状态用）：
    /// 只比文件名（OrdinalIgnoreCase），查全部原样行——不受预览开关影响。名单未就绪 = false。</summary>
    public static bool TryGetByDll(string dllRel, out RepoClient.UpdateInfo e)
    {
        e = null;
        if (_raw == null || string.IsNullOrEmpty(dllRel)) return false;
        var name = Path.GetFileName(dllRel.Replace('/', '\\'));
        foreach (var r in _raw)
            if (string.Equals(Path.GetFileName(DllOf(r).Replace('/', '\\')), name, StringComparison.OrdinalIgnoreCase))
            { e = r; return true; }
        return false;
    }

    /// <summary>该原样行在当前预览开关下是否被隐藏（= 纯预览版且开关关着：没有任何正式版本可见）。</summary>
    public static bool IsHidden(RepoClient.UpdateInfo e) =>
        e != null && RepoClient.EffectiveOf(e, PreviewChannel.Enabled) == null;

    /// <summary>条目 GUID：显式 <c>guid</c> 字段优先，缺省回退命名约定 com.local.survivallog.&lt;小写仓键&gt;。</summary>
    public static string GuidOf(RepoClient.UpdateInfo e) =>
        string.IsNullOrEmpty(e.Guid) ? "com.local.survivallog." + e.Mod.ToLowerInvariant() : e.Guid;

    /// <summary>条目显示名：显式 <c>display</c> 优先，缺省回退仓键（spec §1 字段表）。</summary>
    public static string DisplayOf(RepoClient.UpdateInfo e) =>
        string.IsNullOrEmpty(e.Display) ? e.Mod : e.Display;

    /// <summary>安装/替换目标 dll 的 BepInEx 根相对路径：显式 <c>dll</c> 优先，缺省回退
    /// <see cref="RepoDecision.DllRelOf"/>（名单行与缺省约定同形态 "plugins/…"）。</summary>
    public static string DllOf(RepoClient.UpdateInfo e) =>
        string.IsNullOrEmpty(e.Dll) ? RepoDecision.DllRelOf(e.Mod) : e.Dll;

    /// <summary>该条目是否为官方创意工坊 Mod（suite.json kind == "workshop"）。</summary>
    public static bool IsWorkshop(RepoClient.UpdateInfo e) =>
        e != null && string.Equals(e.Kind, "workshop", StringComparison.OrdinalIgnoreCase);

    /// <summary>官方创意工坊 Mod 本地目标目录名（显式 folder 优先，缺省取 Mod）。</summary>
    public static string FolderOf(RepoClient.UpdateInfo e) =>
        string.IsNullOrEmpty(e?.Folder) ? e?.Mod : e.Folder;

    /// <summary>按本地 Mods 文件夹名反查创意工坊套件行（pending 归属用）。</summary>
    public static bool TryGetByFolder(string folder, out RepoClient.UpdateInfo e)
    {
        e = null;
        if (_raw == null || string.IsNullOrEmpty(folder)) return false;
        foreach (var r in _raw)
            if (IsWorkshop(r) && string.Equals(FolderOf(r), folder, StringComparison.OrdinalIgnoreCase))
            { e = r; return true; }
        return false;
    }

    /// <summary>
    /// 读缓存（插件 Load 期主线程调；此时 IL2CPPChainloader 未就绪也不受影响——本口只读文件）。
    /// 任何失败只 warn 不抛，不影响启动。
    /// </summary>
    public static void LoadCache()
    {
        try
        {
            if (!File.Exists(CachePath)) { Log("roster: 无缓存（等首轮拉取）"); return; }
            var parsed = RepoClient.ParseRosterJson(File.ReadAllText(CachePath));
            if (parsed == null) throw new InvalidDataException("结构不符（非对象/缺 mods 数组）");
            _raw = parsed.Mods;
            _previewKeyHash = parsed.PreviewKeyHash;
            LoadState();
            Rebuild();
            Log($"roster: {_effective.Count} 条（缓存）");
        }
        catch (Exception e)
        {
            // 坏缓存移存 .bad 留排障，从空开始：Ready=false，等首轮拉取重建
            Log($"warn suite-cache.json 解析失败，移存 .bad 后从空开始: {e.Message}");
            try { File.Move(CachePath, CachePath + ".bad"); } catch { }
            _raw = null;
            _effective = null;
            _previewKeyHash = null;
            _md5 = null; // 没有名单就没有可比的指纹，下轮必拉
            _fullAt = 0;
        }
    }

    /// <summary>
    /// 网络检查成功后整体替换名单并重写缓存（主线程——RepoQueue 收割上下文）。
    /// 拉取失败 / 指纹未变的轮次调用方不进本口（spec §3 失败语义；未变轮名单没动）。
    /// md5 = 本轮下载名单的原始字节 MD5，随缓存落盘，下轮检查用它比对发布侧指纹。
    /// </summary>
    public static void Apply(List<RepoClient.UpdateInfo> raw, string previewKeyHash, string md5)
    {
        _raw = raw ?? new List<RepoClient.UpdateInfo>();
        _previewKeyHash = previewKeyHash;
        _md5 = md5;
        _fullAt = NowMs;
        Rebuild();
        Log($"roster: {_raw.Count} 条（生效 {_effective.Count} 条）");
        SaveCache();
        SaveState();
    }

    /// <summary>预览开关切换（主线程）：名单数据不变，只按新开关重建生效行。</summary>
    public static void SetPreview(bool on) => Rebuild();

    private static void Rebuild()
    {
        _effective = new List<RepoClient.UpdateInfo>();
        if (_raw == null) return;
        var previewOn = PreviewChannel.Enabled;
        foreach (var r in _raw)
        {
            var e = RepoClient.EffectiveOf(r, previewOn);
            if (e != null) _effective.Add(e);
        }
    }

    /// <summary>
    /// 名单 → 仓库页行（纯函数不读静态表；localVers 主线程取好传入）：
    /// Local 按 GUID 查本地版本（缺 = null 未安装），Remote = 名单 version，
    /// State/协议字段由调用方走 <see cref="RepoDecision.Build"/> 附。
    /// </summary>
    public static List<RepoRow> BuildRows(IEnumerable<RepoClient.UpdateInfo> entries, Dictionary<string, string> localVers)
    {
        var rows = new List<RepoRow>();
        if (entries == null) return rows;
        foreach (var e in entries)
        {
            if (e == null || string.IsNullOrEmpty(e.Mod)) continue;
            var guid = GuidOf(e);
            rows.Add(new RepoRow
            {
                Name = DisplayOf(e),
                RepoKey = e.Mod,
                Guid = guid,
                Dll = IsWorkshop(e) ? null : DllOf(e),
                Kind = IsWorkshop(e) ? "workshop" : null,
                Folder = IsWorkshop(e) ? FolderOf(e) : null,
                WorkshopItem = e.WorkshopItem,
                Remote = e.Version,
                Local = localVers != null && localVers.TryGetValue(guid, out var ver) ? ver : null,
                Stage = e.Stage,
            });
        }
        return rows;
    }

    /// <summary>写缓存（与 suite.json 同形：mods[] + 可选的顶层 previewKeyHash；临时文件 + File.Move 原子替换；
    /// 失败只 warn——内存名单不受影响，下次成功轮重写）。</summary>
    private static void SaveCache()
    {
        var tmp = CachePath + ".tmp";
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(CachePath)); // 首用建目录（幂等）
            var sb = new StringBuilder(4096);
            sb.Append("{\"mods\":[");
            AppendRows(sb, _raw);
            sb.Append(']');
            if (!string.IsNullOrEmpty(_previewKeyHash))
                sb.Append(",\"previewKeyHash\":").Append(JsonW.Str(_previewKeyHash));
            sb.Append('}');
            File.WriteAllText(tmp, sb.ToString(), new UTF8Encoding(false));
            File.Move(tmp, CachePath, true); // net6 单 API 原子覆盖（无 Delete+Move 的空窗/半态窗口）
        }
        catch (Exception e)
        {
            Log($"warn suite-cache.json 写入失败（内存名单不受影响）: {e.Message}");
            try { if (File.Exists(tmp)) File.Delete(tmp); } catch { }
        }
    }

    /// <summary>读指纹状态（两行文本：名单 MD5、上次完整拉取的 Unix 毫秒）。缺文件 / 坏格式 = 无记录——
    /// 下次检查必拉完整名单并重写，不影响可用性。</summary>
    private static void LoadState()
    {
        try
        {
            var lines = File.ReadAllLines(StatePath);
            var md5 = lines.Length > 0 ? lines[0].Trim() : null;
            _md5 = RepoClient.IsMd5(md5) ? md5 : null;
            _fullAt = lines.Length > 1 && long.TryParse(lines[1].Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var at) ? at : 0;
        }
        catch { _md5 = null; _fullAt = 0; }
    }

    /// <summary>写指纹状态（同 <see cref="SaveCache"/>：临时文件 + File.Move 原子替换；失败只 warn——
    /// 内存值仍在，下次检查会多下载一次名单，无其它影响）。</summary>
    private static void SaveState()
    {
        var tmp = StatePath + ".tmp";
        try
        {
            File.WriteAllText(tmp, (_md5 ?? "") + "\n" + _fullAt.ToString(CultureInfo.InvariantCulture) + "\n", new UTF8Encoding(false));
            File.Move(tmp, StatePath, true);
        }
        catch (Exception e)
        {
            Log($"warn suite-cache.state 写入失败（下次检查多拉一次名单）: {e.Message}");
            try { if (File.Exists(tmp)) File.Delete(tmp); } catch { }
        }
    }

    private static void AppendRows(StringBuilder sb, List<RepoClient.UpdateInfo> entries)
    {
        var first = true;
        foreach (var e in entries)
        {
            if (e == null || string.IsNullOrEmpty(e.Mod)) continue;
            if (!first) sb.Append(',');
            first = false;
            sb.Append("{\"mod\":").Append(JsonW.Str(e.Mod));
            if (!string.IsNullOrEmpty(e.Guid)) sb.Append(",\"guid\":").Append(JsonW.Str(e.Guid));
            if (!string.IsNullOrEmpty(e.Display)) sb.Append(",\"display\":").Append(JsonW.Str(e.Display));
            if (!string.IsNullOrEmpty(e.Summary)) sb.Append(",\"summary\":").Append(JsonW.Str(e.Summary));
            if (!string.IsNullOrEmpty(e.Kind)) sb.Append(",\"kind\":").Append(JsonW.Str(e.Kind));
            if (!string.IsNullOrEmpty(e.Folder)) sb.Append(",\"folder\":").Append(JsonW.Str(e.Folder));
            if (!string.IsNullOrEmpty(e.WorkshopItem)) sb.Append(",\"workshopItem\":").Append(JsonW.Str(e.WorkshopItem));
            if (e.Versions != null)
            {
                sb.Append(",\"versions\":[");
                var fv = true;
                foreach (var v in e.Versions)
                {
                    if (!fv) sb.Append(',');
                    fv = false;
                    sb.Append("{\"version\":").Append(JsonW.Str(v.Version))
                      .Append(",\"stage\":").Append(JsonW.Str(v.Stage ?? RepoClient.StageRelease))
                      .Append(",\"md5\":").Append(JsonW.Str(v.Md5));
                    if (!string.IsNullOrEmpty(v.Date)) sb.Append(",\"date\":").Append(JsonW.Str(v.Date));
                    if (!string.IsNullOrEmpty(v.Notes)) sb.Append(",\"notes\":").Append(JsonW.Str(v.Notes));
                    sb.Append('}');
                }
                sb.Append("]}");
                continue;
            }
            sb.Append(",\"version\":").Append(JsonW.Str(e.Version))
              .Append(",\"asset\":").Append(JsonW.Str(e.Asset))
              .Append(",\"md5\":").Append(JsonW.Str(e.Md5))
              .Append(",\"gamekb\":").Append(JsonW.Str(e.Gamekb))
              .Append(",\"assetUrl\":").Append(JsonW.Str(e.AssetUrl));
            if (!string.IsNullOrEmpty(e.Guid)) sb.Append(",\"guid\":").Append(JsonW.Str(e.Guid));
            if (!string.IsNullOrEmpty(e.Dll)) sb.Append(",\"dll\":").Append(JsonW.Str(e.Dll));
            if (!string.IsNullOrEmpty(e.Notes)) sb.Append(",\"notes\":").Append(JsonW.Str(e.Notes));
            sb.Append('}');
        }
    }

    private static void Log(string msg) => ModCenterPlugin.Log(msg);
}
