using System;
using System.Collections.Generic;
using System.IO;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace SurvivalLog.ModCenter;

/// <summary>
/// 网络层更新源客户端（v2 生命周期任务 5）：更新源契约 = 拆仓设计 §6/§7（已冻结）。
/// v2.4.0 套件名单单源（COS-only）：检查唯一入口 = <see cref="FetchSuite"/>——1 次拉取
/// COS 桶根 suite.json（经 CDN 加速域名，cfg <see cref="CosBase"/>，Network.CosBase）→ 解析
/// N 行 <see cref="UpdateInfo"/>（五字段 + assetUrl + 可选名单字段 guid/display/summary/dll；
/// 发布侧 = 套件根 publish-index.ps1 聚合脚本）；行内 AssetUrl 统一重写为桶内 zip 直连，
/// 下载走 <see cref="DownloadAsset"/>。逐仓 GitHub 补查（FetchLatest/FetchLatestEx，含 403
/// 限流通道）已随名单单源删除——失败即 Status=0，调用方按名单缓存（SuiteRoster）或空表降级。
/// v2.5.0 统一对象：名单一个 mod 一条、版本都在行内 versions[]（stage 标明 preview/release），
/// 逐仓 update.json / versions.json 不再是检查入口（仅旧格式名单保留 versions.json 台账兜底）。
/// 供决策层 / 面板仓库页 / 自诊断探针消费。
///
/// 线程纪律（控制器裁定 1）：本类全部 HTTP 调用只在后台线程跑（调用方 Task.Run 起任务，
/// Ticker 主线程收割——探针参考 ConfigBridge.Pump 模式），任何同步阻塞主线程 = 缺陷。
/// 失败语义（裁定 4）：任何异常（网络/解析/资产缺失）→ <see cref="FetchSuite"/> 返回
/// Status=0/Suite=null / <see cref="DownloadAsset"/> 抛出，调用方降级；类内不做任何重试。
/// fetch 异常留一行 warn 日志（Log 静态门，评审 I-1）——失败原因（超时/404/解析）可排障；
/// 结构性 null（字段缺失丢行）由调用方按"无该行"降级展示。
///
/// cfg 键（绑定在 ModCenterPlugin.Load，Network 节）：MirrorPrefix（默认空 = 直连）、
/// CheckTimeoutMs=5000、DownloadTimeoutMs=60000。镜像前缀语义（裁定 2）：非空时对
/// https://api.github.com/... 与 https://github.com/.../releases/download/... 两类 URL 做
/// 前缀替换（形态 <c>&lt;镜像前缀&gt;/https://github.com/.../xxx.zip</c>，拆仓设计 §7），
/// 其余 URL（COS 全族）原样。
/// UA（裁定 3）：survivallog-modcenter（HTTP 通行习惯，统一携带）。
/// </summary>
public static class RepoClient
{
    private const string UserAgent = "survivallog-modcenter";

    // 懒初始化线程安全（评审 M-1）：Lazy 默认 ExecutionAndPublication 双检锁闭环，
    // T6/T8 并发 fetch 时只会有一个 HttpClient 实例（否则各 new 一个且孤儿不 Dispose）。
    private static readonly Lazy<HttpClient> HttpLazy = new(() =>
    {
        var c = new HttpClient();
        c.DefaultRequestHeaders.TryAddWithoutValidation("User-Agent", UserAgent);
        c.Timeout = Timeout.InfiniteTimeSpan;
        return c;
    });

    /// <summary>单例客户端（默认跟随系统代理；总超时无限——超时由每次请求的 CTS 按 cfg 键控制）。</summary>
    private static HttpClient Http => HttpLazy.Value;

    private static int CheckTimeoutMs
    {
        get
        {
            var v = ModCenterPlugin.NetworkCheckTimeoutMs?.Value ?? 5000;
            return v >= 500 ? v : 500; // 下限保护：0/负值会让 CTS 立即取消（视为配置错误）
        }
    }

    private static int DownloadTimeoutMs
    {
        get
        {
            var v = ModCenterPlugin.NetworkDownloadTimeoutMs?.Value ?? 60000;
            return v >= 500 ? v : 500;
        }
    }

    /// <summary>COS 主源基址（cfg Network.CosBase，v2.1.0；v2.4.0 起检查/下载唯一源）：
    /// 检查 = 桶根 suite.json，下载 = 桶内 mods/&lt;repo&gt;/ zip。空串/全斜杠 = 未配置
    /// （FetchSuite 必失败，调用方按名单缓存/空表降级）。已 Trim + 去尾斜杠
    /// （拼接处直接 <c>base + "/mods/..."</c>）。</summary>
    internal static string CosBase
    {
        get
        {
            var v = ModCenterPlugin.NetworkCosBase?.Value;
            if (string.IsNullOrEmpty(v)) return null;
            v = v.Trim().TrimEnd('/');
            return v.Length == 0 ? null : v;
        }
    }

    /// <summary>版本阶段（v2.5.0 统一对象，名单 versions[] 行必填的 stage 枚举）。</summary>
    public const string StagePreview = "preview";
    public const string StageRelease = "release";

    /// <summary>更新信息（名单行）。v2.5.0 统一对象后分两种形态：
    /// <b>原样行</b>（<see cref="ParseMods"/> 产出，网络与本地缓存同形）：新格式行版本都在
    /// <see cref="Versions"/>（平铺的版本字段为空）；旧格式行（发布侧过渡期仍在写）带平铺五字段 +
    /// assetUrl，Versions=null。
    /// <b>生效行</b>（<see cref="EffectiveOf"/> 产出，<see cref="SuiteRoster.Entries"/> 的元素）：每个 mod
    /// 一行，Version/Asset/Md5/Notes/Stage 指向当前可见的最新版本，Versions = 当前可见的版本列表
    /// （版本弹窗零请求；旧格式行为 null）。</summary>
    public sealed class UpdateInfo
    {
        public string Mod;      // mod id = 仓库名 = 桶内目录名（如 "RobotSpeed"）
        public string Version;  // 如 "1.7.1"
        public string Asset;    // zip 资产文件名（如 "SurvivalLog.RobotSpeed_v1.7.0.zip"；新格式按 AssetOf 约定）
        public string Md5;      // zip 的 MD5（小写十六进制；校验属调用方，T8 消费）
        public string Gamekb;   // 仅旧格式行携带（新格式名单不再有此字段）
        public string AssetUrl; // zip 直连 URL（桶内直连；镜像映射在 DownloadAsset 内做）
        public string Notes;    // 发版说明（CHANGELOG 节原文，多行 markdown）
        public string Guid;     // mod guid（缺省走 SuiteRoster.GuidOf 约定）
        public string Display;  // 显示名（缺 null 时面板用仓库名降级）
        public string Summary;  // 一句话简介（缺 null 时面板不显示）
        public string Dll;      // mod 程序集文件名（定位已装 dll 用；缺省走 SuiteRoster.DllOf 约定）
        public string Kind;     // "workshop" = 官方创意工坊 Mod；null = BepInEx Mod
        public string Folder;   // 官方创意工坊 Mod 本地目标目录名（<GameRoot>\Mods\<Folder>）
        public string WorkshopItem; // Steam 创意工坊条目 ID（纯数字串，如 "3858738237"）
        public string Stage;    // "preview" = 预览版；null = 正式版
        public List<VersionInfo> Versions; // v2.5.0：见类注释；null = 旧格式行
    }

    // ============ v2.0.6：聚合检查（spec 2026-11-07 单轮检查；v2.4.0 起名单单源唯一入口） ============

    /// <summary>聚合结果：Suite=null = 名单不可用（Status=0 失败 / 200 拿到）。
    /// 调用方失败语义：按 <see cref="SuiteRoster"/> 缓存名单兜底（无缓存=空表）。</summary>
    public sealed class SuiteResult
    {
        public List<UpdateInfo> Suite; // 解析成功的行；null = 名单不可用（Status=0 失败）或本轮指纹未变没下载（Unchanged）
        public int Status;             // 200=拿到（≥1 行）或指纹未变；0=其余失败（CosBase 未配/网络/解析/零行）
        public string PreviewKeyHash;  // 顶层 previewKeyHash（预览秘钥的 SHA-256；缺省 null = 预览未开放）
        public bool Unchanged;         // true = 指纹未变，本轮没下载名单（Suite/Md5 为 null）：调用方按成功轮收尾，不 Apply
        public string Md5;             // 本轮下载名单的原始字节 MD5（小写十六进制）；Apply 落 state，供下轮指纹比对
        public byte[] RawBytes;        // 本轮下载名单的原始字节；Apply 直接原样落盘 suite-cache.json（无损，不丢未来新增字段）
    }

    /// <summary>名单文件解析结果（桶根 suite.json 与本地缓存同形）：Mods = 条目原样行；
    /// PreviewKeyHash = 顶层可选字段 <c>previewKeyHash</c>——预览秘钥的 SHA-256，面板用它判断玩家输入的秘钥对不对
    /// （只是个门槛，挡住随手乱点的人；不是安全机制）。缺省 null = 作者没开放预览，任何秘钥都不对。</summary>
    internal sealed class RosterDoc
    {
        public List<UpdateInfo> Mods;
        public string PreviewKeyHash;
    }

    /// <summary>聚合检查（v2.4.0 COS-only）：GET 桶根 suite.json（无 API 消耗）→ 解析 N 行 UpdateInfo
    /// （契约与 update.json 五字段同构 + assetUrl + 可选名单字段；发布侧 = 各仓发版脚本经 sync-cos.ps1
    /// 增量维护，名单与指纹 suite.ver 由同一个发布函数同步写出）。任何失败（CosBase 未配置/网络/JSON 坏/
    /// 解析不符/零行）→ Status=0、Suite=null，调用方按名单缓存兜底或空表降级。类内零重试（同款纪律）。
    /// 指纹先导：本地已有名单时先拉 suite.ver（几十字节 = 名单原始字节的 MD5），与本地名单的 MD5 相同
    /// 就不下载名单，返回 Unchanged；指纹拉不到 / 格式不对 / 与本地不同，或该做低频全量了，才下载名单。
    /// forceFull=true（自诊断探针 / 手动「检查更新」）跳过指纹、必拉名单。</summary>
    public static async Task<SuiteResult> FetchSuite(bool forceFull = false)
    {
        try
        {
            if (!forceFull && await SuiteStampUnchanged()) return new SuiteResult { Status = 200, Unchanged = true };
            var bytes = await GetBytes(CosBase + "/suite.json", CheckTimeoutMs);
            var parsed = ParseRosterJson(Encoding.UTF8.GetString(bytes));
            if (parsed != null && parsed.Mods.Count > 0)
                return new SuiteResult { Suite = parsed.Mods, PreviewKeyHash = parsed.PreviewKeyHash, Status = 200, Md5 = Md5Hex(bytes), RawBytes = bytes };
            ModCenterPlugin.Log("warn fetch suite 解析不符（零行/结构坏）");
        }
        catch (Exception e)
        {
            ModCenterPlugin.Log($"warn fetch suite 失败: {e.GetType().Name} {e.Message}");
        }
        return new SuiteResult { Status = 0 };
    }

    /// <summary>指纹比对：本地没有名单、或已到低频全量（<see cref="SuiteRoster.FullFetchOverdue"/>）→ false。
    /// 指纹拉不到或不是 32 位十六进制 → false 并留一行日志（退回下载名单，不影响可用性）。</summary>
    private static async Task<bool> SuiteStampUnchanged()
    {
        var known = SuiteRoster.RosterMd5;
        if (known == null || SuiteRoster.FullFetchOverdue) return false;
        string stamp;
        try { stamp = (await GetString(CosBase + "/suite.ver", CheckTimeoutMs)).TrimStart('\uFEFF').Trim(); }
        catch (Exception e) { ModCenterPlugin.Log($"suite.ver 拉取失败，改拉完整名单: {e.GetType().Name}"); return false; }
        if (!IsMd5(stamp)) { ModCenterPlugin.Log("warn suite.ver 格式不符，改拉完整名单"); return false; }
        return string.Equals(stamp, known, StringComparison.OrdinalIgnoreCase);
    }

    internal static string Md5Hex(byte[] bytes)
    {
        using var md5 = System.Security.Cryptography.MD5.Create();
        return Convert.ToHexString(md5.ComputeHash(bytes)).ToLowerInvariant();
    }

    internal static bool IsMd5(string s)
    {
        if (s == null || s.Length != 32) return false;
        foreach (var c in s) if (!Uri.IsHexDigit(c)) return false;
        return true;
    }

    /// <summary>桶内 zip 直连 URL（v2.4.0）：&lt;CosBase&gt;/mods/&lt;repoKey&gt;/&lt;asset&gt;。
    /// 供名单行重写与决策/面板层拼装（repoKey/asset 均来自名单行，受控输入免编码）。
    /// CosBase 未配置时返回相对形态（调用方不可直连，仅在 FetchSuite 失败前置场景出现）。</summary>
    public static string AssetUrlOf(string repoKey, string asset) => CosBase + "/mods/" + repoKey + "/" + asset;

    /// <summary>版本包名约定（各仓 release.ps1 打包命名）：<c>SurvivalLog.&lt;Mod&gt;_v&lt;version&gt;.zip</c>。
    /// 新格式名单行不写 asset，按此推导。</summary>
    public static string AssetOf(string repoKey, string version) => "SurvivalLog." + repoKey + "_v" + version + ".zip";

    /// <summary>解析名单文件（桶根 suite.json 与本地缓存 BepInEx\ModCenter\suite-cache.json 同形，网络与缓存共用）：
    /// 根对象取 mods 数组与可选 workshopMods 数组 → <see cref="ParseMods"/> 合并（若两处并存同 mod，以 workshopMods 为准），
    /// 顶层可选 <c>previewKeyHash</c> 一并带出。结构不符（非对象 / 无 mods 数组）返回 null（调用方按坏文件处理）；
    /// 零行由调用方决定是否算失败（网络算，缓存不算）。JSON 语法坏抛 JsonException，由调用方 catch。</summary>
    internal static RosterDoc ParseRosterJson(string json)
    {
        if (json != null && json.Length > 0 && json[0] == '\uFEFF') json = json.Substring(1);
        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;
        if (root.ValueKind != JsonValueKind.Object
            || !root.TryGetProperty("mods", out var mods) || mods.ValueKind != JsonValueKind.Array)
            return null;
        var list = ParseMods(mods, null);
        if (root.TryGetProperty("workshopMods", out var wsMods) && wsMods.ValueKind == JsonValueKind.Array)
        {
            var ws = ParseMods(wsMods, "workshop");
            if (ws.Count > 0)
            {
                var wsKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                var wsGuids = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (var w in ws)
                {
                    wsKeys.Add(w.Mod);
                    wsGuids.Add(SuiteRoster.GuidOf(w));
                }
                list.RemoveAll(m => wsKeys.Contains(m.Mod) || wsGuids.Contains(SuiteRoster.GuidOf(m)));
                list.AddRange(ws);
            }
        }
        return new RosterDoc
        {
            Mods = list,
            PreviewKeyHash = GetStr(root, "previewKeyHash"),
        };
    }

    /// <summary>名单行解析（v2.5.0 统一对象，网络与缓存共用）：一个 mod 一条，缺 mod 丢行。
    /// 新格式行：<c>versions</c> 数组在场 → 版本逐行走 <see cref="ParseVersionRows"/>（stage 必填），随后
    /// <see cref="AddFlatRelease"/> 用平铺字段补齐缺失的正式版，有效版本为零 = 坏行丢弃；
    /// display/summary（及过渡期的 guid/dll）照取。
    /// 旧格式行（无 versions，发布侧过渡期仍在写）：平铺五字段 + assetUrl 齐全才收，Versions=null。</summary>
    internal static List<UpdateInfo> ParseMods(JsonElement mods, string defaultKind = null)
    {
        var list = new List<UpdateInfo>();
        foreach (var m in mods.EnumerateArray())
        {
            if (m.ValueKind != JsonValueKind.Object) continue;
            var kind = GetStr(m, "kind");
            var info = new UpdateInfo
            {
                Mod = GetStr(m, "mod"),
                Guid = GetStr(m, "guid"), Display = GetStr(m, "display"),
                Summary = GetStr(m, "summary"), Dll = GetStr(m, "dll"),
                Kind = string.IsNullOrWhiteSpace(kind) ? defaultKind : kind, Folder = GetStr(m, "folder"), WorkshopItem = GetStr(m, "workshopItem"),
                Version = GetStr(m, "version"), Asset = GetStr(m, "asset"),
                Md5 = GetStr(m, "md5"), Gamekb = GetStr(m, "gamekb"), AssetUrl = GetStr(m, "assetUrl"),
                Notes = GetStr(m, "notes"),
            };
            if (string.IsNullOrEmpty(info.Mod)) continue;
            if (m.TryGetProperty("versions", out var vs) && vs.ValueKind == JsonValueKind.Array)
            {
                info.Versions = ParseVersionRows(vs, info.Mod, true);
                AddFlatRelease(info);
                if (info.Versions.Count == 0) continue;
            }
            else if (string.IsNullOrEmpty(info.Version) || string.IsNullOrEmpty(info.Asset) ||
                     string.IsNullOrEmpty(info.Md5) || string.IsNullOrEmpty(info.Gamekb) ||
                     string.IsNullOrEmpty(info.AssetUrl))
                continue; // 旧格式行契约不完整：丢行
            list.Add(info);
        }
        return list;
    }

    /// <summary>过渡期数据自愈：条目还带着旧的平铺正式版字段，<see cref="UpdateInfo.Versions"/> 里却没有这个版本
    /// （旧发预览脚本只往 versions 加了一行预览，正式版从没入表；撤出预览后 versions 甚至为空）——用平铺字段补一行
    /// 正式版，按版本号从新到旧插到该在的位置。不补的话 release 状态下找不到正式版本，整个 mod 会被藏起来
    /// （已装的还会掉进第三方区）。平铺字段不完整、或 versions 里已有该版本 = 不动。</summary>
    private static void AddFlatRelease(UpdateInfo info)
    {
        if (string.IsNullOrEmpty(info.Version) || string.IsNullOrEmpty(info.Md5)) return;
        foreach (var v in info.Versions)
            if (string.Equals(v.Version, info.Version, StringComparison.OrdinalIgnoreCase)) return;
        var row = new VersionInfo
        {
            Version = info.Version, Md5 = info.Md5, Gamekb = info.Gamekb, Notes = info.Notes,
            Asset = string.IsNullOrEmpty(info.Asset) ? AssetOf(info.Mod, info.Version) : info.Asset,
        };
        var at = info.Versions.Count;
        for (var i = 0; i < info.Versions.Count; i++)
        {
            var cmp = RepoDecision.CompareVersions(info.Versions[i].Version, info.Version);
            if (cmp.HasValue && cmp.Value < 0) { at = i; break; } // 这一行比平铺正式版旧：插到它前面
        }
        info.Versions.Insert(at, row);
    }

    /// <summary>名单原样行 → 生效行（v2.5.0 统一对象）：新格式行按预览开关取当前可见的最新版本——
    /// 开 = versions[0]（数组新的在前）；关 = 第一个正式版本；全是预览版本而开关关着 = null
    /// （该 mod 不显示）。生效行的 Versions = 当前可见的版本列表。旧格式行原样返回（Versions=null，
    /// 版本列表仍走 <see cref="FetchVersionsEx"/> 旧通道）。</summary>
    internal static UpdateInfo EffectiveOf(UpdateInfo raw, bool previewOn)
    {
        if (raw.Versions == null) return raw;
        List<VersionInfo> visible = raw.Versions;
        if (!previewOn)
        {
            visible = new List<VersionInfo>();
            foreach (var v in raw.Versions) if (v.Stage == null) visible.Add(v);
            if (visible.Count == 0) return null;
        }
        var pick = visible[0];
        return new UpdateInfo
        {
            Mod = raw.Mod, Display = raw.Display, Summary = raw.Summary, Guid = raw.Guid, Dll = raw.Dll,
            Kind = raw.Kind, Folder = raw.Folder, WorkshopItem = raw.WorkshopItem,
            Version = pick.Version, Asset = pick.Asset, Md5 = pick.Md5,
            AssetUrl = AssetUrlOf(raw.Mod, pick.Asset),
            Notes = pick.Notes, Stage = pick.Stage, Versions = visible,
        };
    }

    // ============ 版本台账（spec 2026-11-21 §6 版本自由选择） ============

    public sealed class VersionResult
    {
        public List<VersionInfo> Versions;
        public int Status;
    }

    /// <summary>旧格式名单的版本台账兜底（&lt;CosBase&gt;/mods/&lt;repoKey&gt;/versions.json）：新格式名单的
    /// 版本列表就在名单行里（<see cref="UpdateInfo.Versions"/>），不走本口。</summary>
    public static async Task<VersionResult> FetchVersionsEx(string repoKey)
    {
        try
        {
            var (status, body) = await GetStringStatus(CosBase + "/mods/" + repoKey + "/versions.json", CheckTimeoutMs);
            if (status == 404)
            {
                ModCenterPlugin.Log($"warn fetch versions 404: {repoKey}");
                return new VersionResult { Status = 404 };
            }
            if (status != 200)
            {
                ModCenterPlugin.Log($"warn fetch versions 失败: {repoKey} HTTP {status}");
                return new VersionResult { Status = 0 };
            }
            var parsed = ParseVersionsJson(body);
            if (parsed == null)
            {
                ModCenterPlugin.Log($"warn fetch versions 解析不符（零行/结构坏）: {repoKey}");
                return new VersionResult { Status = 0 };
            }
            return new VersionResult { Versions = parsed, Status = 200 };
        }
        catch (Exception e)
        {
            ModCenterPlugin.Log($"warn fetch versions 失败: {repoKey} {e.GetType().Name} {e.Message}");
            return new VersionResult { Status = 0 };
        }
    }

    /// <summary>解析旧台账 versions.json：versions 数组 → <see cref="ParseVersionRows"/>（无 stage =
    /// 正式）。结构不符（非对象/无 versions 数组）或零行返回 null；JSON 语法坏抛 JsonException
    /// 由调用方 catch。</summary>
    private static List<VersionInfo> ParseVersionsJson(string json)
    {
        using var doc = JsonDocument.Parse(json);
        if (!doc.RootElement.TryGetProperty("versions", out var versions) || versions.ValueKind != JsonValueKind.Array)
            return null;
        var list = new List<VersionInfo>();
        foreach (var v in ParseVersionRows(versions, null, false))
            if (!string.IsNullOrEmpty(v.Asset)) list.Add(v); // 旧台账行 asset 必填（缺 = 该版本不可选）
        return list.Count == 0 ? null : list;
    }

    /// <summary>版本行解析（名单 versions[] 与旧台账共用）：version/md5 必填，缺一丢行；asset 缺省按
    /// <see cref="AssetOf"/> 约定补（mod 为 null 时不补）；date/notes/gamekb 可选；保持数组原顺序。
    /// 名单行（stageRequired）：stage 必填，只认 preview / release（release 归一为 null），否则丢行；
    /// 旧台账行无 stage = 正式。</summary>
    private static List<VersionInfo> ParseVersionRows(JsonElement rows, string mod, bool stageRequired)
    {
        var list = new List<VersionInfo>();
        foreach (var r in rows.EnumerateArray())
        {
            if (r.ValueKind != JsonValueKind.Object) continue;
            var info = new VersionInfo
            {
                Version = GetStr(r, "version"), Date = GetStr(r, "date"), Notes = GetStr(r, "notes"),
                Asset = GetStr(r, "asset"), Md5 = GetStr(r, "md5"), Gamekb = GetStr(r, "gamekb"),
                Stage = GetStr(r, "stage"),
            };
            if (string.IsNullOrEmpty(info.Version) || string.IsNullOrEmpty(info.Md5)) continue;
            if (string.Equals(info.Stage, StagePreview, StringComparison.OrdinalIgnoreCase)) info.Stage = StagePreview;
            else if (stageRequired && !string.Equals(info.Stage, StageRelease, StringComparison.OrdinalIgnoreCase)) continue;
            else info.Stage = null;
            if (string.IsNullOrEmpty(info.Asset) && mod != null) info.Asset = AssetOf(mod, info.Version);
            list.Add(info);
        }
        return list;
    }

    /// <summary>
    /// 下载 zip 资产到 StagingDir（BepInEx\ModCenter\staging\，T2 契约目录）：先落
    /// <c>&lt;asset&gt;.part</c> 临时名，成功后原子落位为 <c>&lt;asset&gt;</c> 并返回该绝对路径
    /// （T8 写 pending op 的 Staged 字段即此文件的 BepInEx 根相对路径）。
    /// progress(done, total) 在下载线程回调（total&lt;0 = 服务器未报 Content-Length），
    /// 每读满 64KB 一次——节流由调用方做。任何失败：清理 .part 后抛出（不重试）。
    /// </summary>
    public static async Task<string> DownloadAsset(UpdateInfo info, Action<long, long> progress)
    {
        if (info == null || string.IsNullOrEmpty(info.AssetUrl))
            throw new ArgumentException("info/AssetUrl 为空", nameof(info));
        var assetFile = Path.GetFileName(info.Asset); // 只取文件名——资产名不是路径，防越界
        if (string.IsNullOrEmpty(assetFile) || assetFile == ".part")
            throw new ArgumentException("Asset 资产名非法: " + info.Asset, nameof(info));

        var dir = McPending.StagingDir;
        Directory.CreateDirectory(dir); // 首用建目录（幂等）
        var finalPath = Path.Combine(dir, assetFile);
        var tmpPath = finalPath + ".part";
        try
        {
            using var cts = new CancellationTokenSource(DownloadTimeoutMs);
            using var resp = await Http.GetAsync(MapUrl(info.AssetUrl), HttpCompletionOption.ResponseHeadersRead, cts.Token);
            resp.EnsureSuccessStatusCode();
            var total = resp.Content.Headers.ContentLength ?? -1L;
            using var src = await resp.Content.ReadAsStreamAsync(cts.Token);
            using (var dst = new FileStream(tmpPath, FileMode.Create, FileAccess.Write, FileShare.None, 65536, useAsync: true))
            {
                var buf = new byte[65536];
                long done = 0;
                int n;
                while ((n = await src.ReadAsync(buf.AsMemory(0, buf.Length), cts.Token)) > 0)
                {
                    await dst.WriteAsync(buf.AsMemory(0, n), cts.Token);
                    done += n;
                    progress?.Invoke(done, total);
                }
            } // dst 必须先关再 Move（Windows 句柄锁：using 声明在块尾释放，Move 若留在同块内必撞 IOException）

            if (File.Exists(finalPath)) File.Delete(finalPath); // 陈旧同名残留先清（staging 由下载方独占管理）
            File.Move(tmpPath, finalPath); // 落位（同卷原子）
            return finalPath;
        }
        catch
        {
            try { if (File.Exists(tmpPath)) File.Delete(tmpPath); } catch { }
            throw;
        }
    }

    /// <summary>镜像前缀映射：非空时对 https://github.com / https://api.github.com 两族 URL
    /// 前置镜像域（&lt;prefix&gt;/&lt;原 URL&gt;，ghproxy 类通行形态），其余 URL 原样。</summary>
    internal static string MapUrl(string url)
    {
        var p = ModCenterPlugin.NetworkMirrorPrefix?.Value;
        if (string.IsNullOrEmpty(p)) return url;
        p = p.Trim().TrimEnd('/');
        if (p.Length == 0) return url;
        if (url.StartsWith("https://api.github.com/", StringComparison.Ordinal) ||
            url.StartsWith("https://github.com/", StringComparison.Ordinal))
            return p + "/" + url;
        return url;
    }

    /// <summary>文件 MD5（小写十六进制；与清理器侧 Md5Of 同款，T8 校验消费）。</summary>
    internal static string Md5Of(string path)
    {
        using var md5 = System.Security.Cryptography.MD5.Create();
        using var fs = File.OpenRead(path);
        return Convert.ToHexString(md5.ComputeHash(fs)).ToLowerInvariant();
    }

    /// <summary>GET 文本（UA 已在客户端默认头）。非 2xx 抛 HttpRequestException 由调用方
    /// catch（404=桶无该文件/配置错，超时=TaskCanceledException）。</summary>
    private static async Task<string> GetString(string url, int timeoutMs) =>
        Encoding.UTF8.GetString(await GetBytes(url, timeoutMs));

    /// <summary>GET 原始字节（异常语义同 <see cref="GetString"/>）。</summary>
    private static async Task<byte[]> GetBytes(string url, int timeoutMs)
    {
        using var cts = new CancellationTokenSource(timeoutMs);
        using var req = new HttpRequestMessage(HttpMethod.Get, url);
        using var resp = await Http.SendAsync(req, cts.Token);
        resp.EnsureSuccessStatusCode();
        // v2.3.0 实证修复：BepInEx 环境下部分 handler 对无 charset 响应按 ISO-8859-1 解
        // ReadAsStringAsync——桶内 update.json/suite.json（Content-Type: application/json 无
        // charset）的中文 notes 全变 ï¼ˆ 式 mojibake（静态 UI 中文不受影响，v2.2.0 前拉取的
        // 五字段全 ASCII 故未暴露）。JSON 规范即 UTF-8：按字节读+强制 UTF-8 解码，无视响应头。
        var bytes = await resp.Content.ReadAsByteArrayAsync(cts.Token);
        return bytes;
    }

    private static async Task<(int Status, string Body)> GetStringStatus(string url, int timeoutMs)
    {
        using var cts = new CancellationTokenSource(timeoutMs);
        using var req = new HttpRequestMessage(HttpMethod.Get, url);
        using var resp = await Http.SendAsync(req, cts.Token);
        if (!resp.IsSuccessStatusCode) return ((int)resp.StatusCode, "");
        var bytes = await resp.Content.ReadAsByteArrayAsync(cts.Token);
        return ((int)resp.StatusCode, Encoding.UTF8.GetString(bytes));
    }

    private static string GetStr(JsonElement e, string prop) =>
        e.TryGetProperty(prop, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
}

/// <summary>版本台账行（名单 versions[] 的版本行；旧格式名单则为 COS mods/&lt;repo&gt;/versions.json 的行）。
/// 与 <see cref="RepoClient.UpdateInfo"/> 五字段同构但独立成型：date/notes 可选（缺失 = null，面板降级
/// 不显示），version/md5 由解析侧强制非空；asset 缺省按 <see cref="RepoClient.AssetOf"/> 约定补。
/// Stage："preview" = 预览版本，null = 正式版本。</summary>
public sealed class VersionInfo
{
    public string Version; // 版本号（如 "1.7.1"，台账主键）
    public string Date;    // 发布日期（可选：面板版本列表显示）
    public string Notes;   // 该版发版说明（可选：版本弹窗显示，多行 markdown）
    public string Asset;   // zip 资产文件名（如 "SurvivalLog.RobotSpeed_v1.7.0.zip"）
    public string Md5;     // zip 的 MD5（小写十六进制；校验属调用方）
    public string Gamekb;  // 仅旧台账行携带（新格式名单不再有此字段）
    public string Stage;   // "preview" = 预览版本；null = 正式版本
}
