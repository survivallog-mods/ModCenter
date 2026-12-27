using System;
using System.Collections.Generic;
using System.IO;
using BepInEx;
using BepInEx.Unity.IL2CPP;

namespace SurvivalLog.ModCenter;

/// <summary>仓库决策五态（spec §4.1/D7/D8 定稿）：Ok 相等或本地更高（v4.1：降级退役，本地高=静默）/
/// Update 远端 tag 大于本地 / Warn gamekb 不匹配（D8 告警不拦截）/ Install 未安装。
/// Downgrade 成员保留仅为协议兼容（面板 status 字符串历史值），v4.1 起不再产出。</summary>
public enum RepoState { Ok, Update, Downgrade, Warn, Install }

/// <summary>
/// 仓库页一行（任务 6 冻结接口，T7/T8 面板消费）。Status 固定小写五值
/// "ok"|"update"|"downgrade"|"warn"|"install"（控制器裁定 2；v4.1 起 downgrade 不再
/// 产出，值保留为历史兼容）。Why 仅 Warn 态非空（其余态空）；VerNote 为 D8"未校验
/// 游戏版本"注记（基线不可用时任何 fetch 成功行可携带，不改 State——冻结面之外的增量字段）。
/// </summary>
public sealed class RepoRow
{
    public string Name;    // 显示名（= 仓键）
    public RepoState State;
    public string Local;   // 本地版本（PluginInfo.Metadata.Version）；null = 未安装
    public string Remote;  // 远端版本（update.json.version）；null = fetch 失败（面板按 null 渲染"检查失败"，State 不虚报）
    public string Why;     // warn 原因；其余态空（v4.1：downgrade 提示随降级态退役）
    public string RepoKey; // 仓键（= 组织仓名，12 名之一，Ruling 5）
    public string Guid;    // 套件插件 GUID（com.local.survivallog.<小写仓键>）

    // ---- 冻结面之外的增量字段（T8 决策/PendingWriter 消费，不破坏冻结签名）----
    public string Gamekb;  // 远端 gamekb 快照名（update.json.gamekb，fetch 时附带；v2.2.0 起决策不再消费，协议字段保留）
    public string VerNote; // v2.2.0 gamekb 门退役：恒空（协议字段保留防新旧面板互炸）
    public bool Kbw;       // v2.2.0 gamekb 门退役：恒 false（同上）
    public string KbWhy;   // v2.2.0 gamekb 门退役：恒空（同上）
    public int? HttpStatus; // T16/D：本轮 fetch 的 HTTP 状态（403=GitHub 限流；面板专门提示）
    public string Dll;      // v2.4.0：安装/替换目标 dll 的 BepInEx 根相对路径（名单 dll 字段经 SuiteRoster.DllOf 归一；null = 旧路径行，消费方回退 DllRelOf）
    public string Kind;     // "workshop" = 官方创意工坊 Mod；null = BepInEx Mod
    public string Folder;   // 官方创意工坊 Mod 本地目标目录名（<GameRoot>\Mods\<Folder>）
    public string WorkshopItem; // Steam 创意工坊条目 ID
    public string Stage;

    /// <summary>面板态字符串（控制器裁定 2 固定口径，小写）。</summary>
    public string Status => State.ToString().ToLowerInvariant();
}

/// <summary>
/// 仓库决策层（ModCenter v2 生命周期任务 6）：本地版本捕获 + 三态决策。
/// v2.4.0 名单单源：仓清单不再静态硬编码（RepoKeys/SnapshotLocal 过渡件已删）——行构建走
/// <see cref="SuiteRoster.BuildRows"/>（名单 = COS suite.json 的客户端驻留副本）。
/// 决策口径（v4.1 作者拍板 + v2.2.0 gamekb 门退役）：
/// - 远端 tag &gt; 本地 = Update；未安装 = Install；相等或本地更高（超前构建）= Ok 静默
///   （不提示、无任何动作入口）；fetch 失败（Remote=null）= Ok + Remote null（面板按
///   "检查失败"渲染，不虚报）。
/// - gamekb 数据仍随 fetch 附带进 RepoRow（协议字段保留），但决策零消费——v2.2.0 作者
///   拍板：制作基线与玩家游戏版本不一致不构成告警（更新到同版本只是同 zip 反复覆盖，
///   死循环无意义）；Warn/Kbw/VerNote 恒空（字段保留防新旧面板互炸）。
/// <see cref="Build"/> 为纯函数（不碰 IO/interop，任意线程可调）；本地枚举在
/// <see cref="CaptureLocalVersions"/>（主线程，IL2CPPChainloader 契约）。
/// </summary>
public static class RepoDecision
{
    /// <summary>仓键 → 套件插件 GUID（com.local.survivallog.&lt;小写仓键&gt;）。</summary>
    public static string GuidOf(string repoKey) => "com.local.survivallog." + repoKey.ToLowerInvariant();

    /// <summary>套件 zip 内 dll 的 BepInEx 根相对路径（release.ps1 打包布局：BepInEx\plugins\SurvivalLog.&lt;mod&gt;.dll）。</summary>
    public static string DllRelOf(string repoKey) => "plugins/SurvivalLog." + repoKey + ".dll";

    /// <summary>
    /// 本地版本捕获（v2.4.0 名单单源，**主线程**：IL2CPPChainloader 契约）：Chainloader
    /// 全量插件 GUID → 版本串字典（OrdinalIgnoreCase——名单 guid 发布侧小写、Chainloader
    /// 键按插件声明原样）。含第三方多余键无害：调用方按名单 GUID 查询；名单行构建走
    /// <see cref="SuiteRoster.BuildRows"/>（只读传入字典，不碰 Chainloader）。
    /// </summary>
    public static Dictionary<string, string> CaptureLocalVersions()
    {
        var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        Dictionary<string, BepInEx.PluginInfo> plugins = null;
        try { plugins = IL2CPPChainloader.Instance?.Plugins; }
        catch { plugins = null; } // Chainloader 未就绪 = 空表（全部行按未安装处理，不抛）

        if (plugins == null) return map;
        foreach (var kv in plugins)
        {
            var v = kv.Value?.Metadata?.Version;
            if (v != null) map[kv.Key] = v.ToString();
        }
        WorkshopBridge.CaptureLocalVersions(map);
        return map;
    }

    /// <summary>
    /// 五态决策（纯函数，就地改写 src 的 State/Why/VerNote 后返回）。localGame 省略 = 取
    /// <see cref="GameVersion.ReadCached"/>（ReadLocal 首调前 = 不可比对 → 未校验降级）；
    /// 探针 Step 4 传 <see cref="GameVersion.Local.Unverified"/> 强制通道失败路径。
    /// </summary>
    public static List<RepoRow> Build(List<RepoRow> src, GameVersion.Local localGame = null)
    {
        var local = localGame ?? GameVersion.ReadCached()
                    ?? GameVersion.Local.Unverified("本地版本通道未读取（ReadLocal 未调用）");

        foreach (var row in src)
        {
            row.Why = "";
            row.VerNote = "";
            row.Kbw = false;
            row.KbWhy = "";

            // fetch 失败：无可比远端——Ok + Remote=null（面板按 Remote null 渲染"检查失败"；不虚报 update/warn）
            if (string.IsNullOrEmpty(row.Remote))
            {
                row.State = RepoState.Ok;
                continue;
            }

            // 版本基态（v4.1 作者拍板：只做 release tag 版本比较，tag 大于本地才有 Update；
            // 本地更高（开发机构建超前 release）= Ok 静默——降级态/降级提示全面退役）。
            // v2.2.0 gamekb 门退役（作者拍板）：制作基线≠游戏版本不一致就不可用，旧门只会引向
            // "更新到同版本"死循环（同 zip 反复覆盖）；决策回归纯版本三态，gamekb 数据仅存协议。
            RepoState basis;
            if (row.Local == null)
            {
                basis = RepoState.Install;
            }
            else
            {
                var cmp = CompareVersions(row.Local, row.Remote);
                basis = cmp != null && cmp < 0 ? RepoState.Update : RepoState.Ok;
                // 相等 / 本地更高 / 远端不可解析（自家管线不会发生）一律 Ok
            }
            row.State = basis;
        }
        return src;
    }

    /// <summary>语义版本比较（本地/远端均为 x.y.z 形态）；任一不可解析 = null（保守不动作）。
    /// v4.1 起 internal：RepoActionable 复用（tag 不大于本地一律拒动作）。</summary>
    internal static int? CompareVersions(string local, string remote)
    {
        if (!SemanticVersioning.Version.TryParse(remote, out var r) ||
            !SemanticVersioning.Version.TryParse(local, out var l))
            return null;
        return l.CompareTo(r);
    }
}

/// <summary>
/// pending 意图写入器（任务 6，控制器裁定 3）：对 <see cref="McPending"/> 的静态薄封装——
/// **主线程唯一写者**（全部方法只在主线程 Ticker/消息分发上下文调用；后台写 pending = 缺陷，
/// 清理器启动早期独占读改写，运行期单写者避免竞争。唯一例外：探针对**临时路径**的后台自证
/// 走 internal <see cref="AppendOps(string, List{McPending.Op})"/>，不写真 pending.json）。
/// 写前读旧清单合并（保留他人 ops，**旧 ops 在前新 ops 在后**）；Save 防抖不必（写频率极低——面板确认动作级）。
/// cfg 文件名 = GUID 命名 com.local.survivallog.&lt;mod&gt;.cfg（T4 实证 BepInEx cfg 按 GUID 命名）——
/// <see cref="AddDelete"/> 的 cfgRel 由调用方传，本封装不管映射。
/// 消费方：T8 更新/安装（AddUpdate）、T10 卸载（AddDelete）、T9 顺序（SetOrder）。
/// </summary>
public static class PendingWriter
{
    /// <summary>
    /// 更新/安装意图（T8）：install（未装，row.Local==null）/ replace（已装）一条 op。
    /// Target = plugins/SurvivalLog.&lt;RepoKey&gt;.dll；Staged = staging 绝对路径转 BepInEx 根相对
    /// ——T8 下载链解 zip 后暂存的 **dll**（清理器 install/replace 实测语义 = File.Copy(staged→target)
    /// 且先对 staged 本件强校验 Md5，故 op.Md5 取暂存 dll 自身 MD5；zip 整包 MD5（update.json.md5）
    /// 由下载链在解包前校验，此处不重复。info 仅契约保留）。
    /// </summary>
    public static void AddUpdate(RepoRow row, RepoClient.UpdateInfo info, string stagedAbsPath)
    {
        if (row == null || string.IsNullOrEmpty(row.RepoKey)) throw new ArgumentException("row/RepoKey 为空", nameof(row));
        if (info == null || string.IsNullOrEmpty(info.Md5)) throw new ArgumentException("info/Md5 为空（update.json 契约五字段）", nameof(info));
        if (string.IsNullOrEmpty(stagedAbsPath) || !File.Exists(stagedAbsPath))
            throw new ArgumentException("staged dll 不在场: " + stagedAbsPath, nameof(stagedAbsPath));

        // v2.4.0：目标 dll 统一走 RepoRow.Dll（名单 dll 字段经 SuiteRoster.DllOf 归一）；
        // null（旧路径行）回退 DllRelOf 缺省推导——下载链不再直接依赖静态仓清单。
        var target = row.Dll ?? RepoDecision.DllRelOf(row.RepoKey);

        AppendOps(McPending.File, new List<McPending.Op>
        {
            new()
            {
                Type = string.IsNullOrEmpty(row.Local) ? McPending.TypeInstall : McPending.TypeReplace,
                Target = target,
                Staged = ToRel(stagedAbsPath),
                Md5 = RepoClient.Md5Of(stagedAbsPath), // 清理器执行侧对 staged 本件强校验（T2 实测语义）
            },
        });

        // T16 自更新预置（壳的接口）：更新对象是 ModCenter 本体时，除上条 pending op
        // （撤销/待生效摘要/⟳ 徽标照常）外再写 BepInEx\ModCenter\selfupdate.flag——
        // 下一靴壳在 LoadFrom **之前**替换本体，当靴即加载新程序集。原因：本体被壳 LoadFrom 后
        // 同程序集身份不允许在本靴内被 Chainloader 重新加载，CleanupRunner 只能在下一靴落盘。
        // 写预置失败不影响已落盘的 pending op（旧 CleanupRunner 会自行写预置，代价=多一次重启）。
        if (!string.IsNullOrEmpty(row.Guid)
            && string.Equals(row.Guid, ModCenterPlugin.Guid, StringComparison.OrdinalIgnoreCase))
        {
            var targetAbs = Path.Combine(Paths.BepInExRootPath, target.Replace('/', '\\'));
            // 写预置失败不抛：pending op 已落盘，下次启动 CleanupRunner 会重试补写（代价=多一次重启）。
            if (!CleanupRunner.WriteSelfUpdateFlag(stagedAbsPath, RepoClient.Md5Of(stagedAbsPath), targetAbs))
                ModCenterPlugin.Log("warn 自更新预置写入失败（pending op 已落盘，下次启动重试）");
        }
    }

    /// <summary>卸载意图（T10）：dll + cfg 两条 delete op（cfgRel 传 GUID 命名 cfg 的 BepInEx 根相对
    /// 路径，如 "config/com.local.survivallog.robotspeed.cfg"；null = 仅删 dll）。</summary>
    public static void AddDelete(string dllRel, string cfgRel)
    {
        if (string.IsNullOrEmpty(dllRel)) throw new ArgumentException("dllRel 为空", nameof(dllRel));
        var add = new List<McPending.Op> { new() { Type = McPending.TypeDelete, Target = dllRel } };
        if (!string.IsNullOrEmpty(cfgRel))
            add.Add(new McPending.Op { Type = McPending.TypeDelete, Target = cfgRel });
        AppendOps(McPending.File, add);
    }

    /// <summary>官方创意工坊 Mod 整目录安装/覆盖意图：stagedZipAbsPath 位于 staging，重启前由 CleanupRunner 校验并整目录解压至 Mods/&lt;folder&gt;/。</summary>
    public static void AddInstallDir(string folderName, string stagedZipAbsPath, string md5)
    {
        if (string.IsNullOrEmpty(folderName)) throw new ArgumentException("folderName 为空", nameof(folderName));
        if (string.IsNullOrEmpty(stagedZipAbsPath) || !File.Exists(stagedZipAbsPath))
            throw new ArgumentException("staged zip 不在场: " + stagedZipAbsPath, nameof(stagedZipAbsPath));
        AppendOps(McPending.File, new List<McPending.Op>
        {
            new()
            {
                Type = McPending.TypeInstallDir,
                Target = "mods/" + folderName.Trim().Trim('/', '\\'),
                Staged = ToRel(stagedZipAbsPath),
                Md5 = string.IsNullOrEmpty(md5) ? RepoClient.Md5Of(stagedZipAbsPath) : md5,
            },
        });
    }

    /// <summary>官方创意工坊 Mod 整目录删除意图：重启前由 CleanupRunner 删除 Mods/&lt;folder&gt;/。</summary>
    public static void AddDeleteDir(string folderName)
    {
        if (string.IsNullOrEmpty(folderName)) throw new ArgumentException("folderName 为空", nameof(folderName));
        AppendOps(McPending.File, new List<McPending.Op>
        {
            new()
            {
                Type = McPending.TypeDeleteDir,
                Target = "mods/" + folderName.Trim().Trim('/', '\\'),
            },
        });
    }

    /// <summary>顺序覆盖（T9）：ops 原样保留（不读不改），order 整体替换。</summary>
    public static void SetOrder(List<string> order)
    {
        var oldOps = SafeLoad(McPending.File, out var _);
        McPending.Save(McPending.File, oldOps, order ?? new List<string>());
    }

    /// <summary>
    /// 读旧→追加→原子写（合并语义：旧 ops 在前新 ops 在后，order 恒回传旧值不丢 T3 顺序覆盖）。
    /// internal 带路径重载供探针对临时文件自证合并语义（不碰真 pending.json——真文件会被
    /// 清理器下次启动消费，探针绝不写入假意图）。
    /// </summary>
    internal static List<McPending.Op> AppendOps(string path, List<McPending.Op> add)
    {
        var oldOps = SafeLoad(path, out var oldOrder);
        var merged = new List<McPending.Op>(oldOps.Count + add.Count);
        merged.AddRange(oldOps); // 旧在前
        merged.AddRange(add);    // 新在后
        McPending.Save(path, merged, oldOrder);
        return merged;
    }

    /// <summary>读旧清单（坏文件移存 .bad 自愈后从空表开始——坏 ops 清理器同样无法执行，留 .bad 可排障）。</summary>
    private static List<McPending.Op> SafeLoad(string path, out List<string> order)
    {
        try
        {
            order = McPending.LoadOrder(path);
            return McPending.Load(path);
        }
        catch (Exception e)
        {
            ModCenterPlugin.Log($"warn {Path.GetFileName(path)} 解析失败，移存 .bad 后重写: {e.Message}");
            try { System.IO.File.Move(path, path + ".bad"); } catch { }
            order = new List<string>();
            return new List<McPending.Op>();
        }
    }

    /// <summary>绝对路径 → BepInEx 根相对（'/' 分隔；越界拒收——清理器 ResolveRel 同款语义）。</summary>
    private static string ToRel(string absPath)
    {
        if (string.IsNullOrEmpty(absPath)) throw new ArgumentException("stagedAbsPath 为空", nameof(absPath));
        var rel = Path.GetRelativePath(Paths.BepInExRootPath, absPath).Replace('\\', '/');
        if (rel.Length == 0 || rel.StartsWith("..", StringComparison.Ordinal) || Path.IsPathRooted(rel))
            throw new ArgumentException("staged 不在 BepInEx 根下: " + absPath, nameof(absPath));
        return rel;
    }
}
