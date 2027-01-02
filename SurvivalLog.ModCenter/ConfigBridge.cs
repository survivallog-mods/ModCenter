using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;
using BepInEx;
using BepInEx.Configuration;
using BepInEx.Unity.IL2CPP;

namespace SurvivalLog.ModCenter;

/// <summary>
/// 配置桥（任务 6）：面板的数据引擎。API 面为任务 4 实证定案（DESIGN §4，逐字消费）：
/// IL2CPPChainloader.Instance.Plugins 枚举 → BasePlugin.Config 直取 → cfg[ConfigDefinition]
/// 非泛型取 entry（SettingType 判型 + BoxedValue 读写，写同样触发 ClampValue+SettingChanged 链）。
/// 职责：快照（BuildSnapshot + BuildTp 第三方页·任务 14 Tier 0 通用 / 任务 15 ThirdParty
/// 清单合并定制）/ 写（TrySet——套件走 Meta 登记键+联动 writeKeys 等值，第三方走通用路由）/ 启停（SetModEnabled——套件=任务 13 直写各 mod
/// 自己的 General.Enabled；第三方=任务 14 回用 T6 时代本插件 cfg [Disabled] 名单标记（重启级，
/// 任务 16 起换 dll .disabled 真禁用））/ 消息分发（MC_OPEN→__mcRender 快照；MC_SET→TrySet→
/// __mcEvent MC_SET_OK；MC_TOGGLE_MOD→回新快照）/ Save 防抖（首写 SaveOnConfigSet=false，
/// 3s 节流 + MC_CLOSE 立即落盘后恢复原值）。
/// v2 生命周期任务 7：待生效清单汇总——BuildSnapshot 前主线程读 pending.json（mtime 节流），
/// v4：行内 ⟳ 徽标退役，待生效只经底条呈现；Pump 每 2s 巡检，摘要变化推 MC_PENDING_SUMMARY。
/// v2 生命周期任务 8：更新链——触发点两处（作者拍板，替代旧"面板打开自动查"）：启动 +10s
/// 预检一轮（Pump _bootDone，面板没开也跑）+ MC_CHK 手动刷新（60 秒冷却；MC_REPO_GET{force}
/// 保留兼容）→ 后台 fetch（v2.4.0 名单驱动 COS-only：1 次拉桶根 suite.json；成功按新名单
/// SuiteRoster.BuildRows 建行 + 收割时 Apply 更名单缓存；失败用缓存名单重建 +
/// FetchFailed"使用上次结果"——逐仓 GitHub 补查/403 限流分支随名单单源退役，见
/// RepoClient.FetchSuite）+ RepoDecision.Build（主线程收割推 MC_REPO_DATA +
/// 快照侧栏 ↑黄 徽标）；MC_UPD/MC_INST 确认后走**串行**下载链（后台：下载（进度
/// 250ms 节流推 MC_DL）→ zip MD5 对名单行 → 解包 BepInEx/plugins/*.dll 暂存 → 主线程
/// PendingWriter.AddUpdate）→ 快照刷新（可动作徽标消失、底条出现该项）。COS 公有读无
/// 匿名限额：每靴只预检一轮，绝不后台轮询，手动按冷却。
/// v2 生命周期任务 9：加载排序模式——MC_ORDER_GET（组装生效序：pending.order 命中项按序
/// 前置 + 其余 GUID 字母序，与清理器 OrderReorder 语义一致）→ 推 MC_ORDER_DATA
/// {guids[],rows[],def[]}；MC_ORDER_SAVE 校验（白名单=当前 Plugins 键、元素不重不漏=与可排序
/// 集精确相等，失败整单拒绝 MC_ORDER_FAIL）→ PendingWriter.SetOrder 整替 → 摘要即时推
/// （待生效条"加载顺序调整"，order==默认序不进摘要——与"删除 order 字段"等效，裁定 1）→
/// MC_ORDER_OK。T8 遗留三项顺手修（评审转交）：fetch 后台异常复位检查锁（Kind 5）/解包与
/// 链中途失败清暂存/面板 ST.dl 复位条件（panel.js 侧）。
/// v2 生命周期任务 10：彻底卸载——MC_UNINST {guid} 校验（Meta 套件/链上第三方/缺席行
/// （guid=dll 相对名）/ModCenter 自身四路由）构造真值明细（dll=DllDisabler.DllRelOf；
/// cfg=PluginInfo.Instance as BasePlugin→Config.ConfigFilePath，v1 §4.1③ 实证写法）回
/// MC_UNINST_DATA {files[],note,self}；MC_UNINST_DO → PendingWriter.AddDelete(dll+cfg)+
/// marker 清除（在链上第三方走 DllDisabler.Enable；缺席行不动 marker——终审必修 2：防
/// marker=false+.disabled 被清理器翻成 enable 复活）+ 排序记录移除 +
/// FlushDirty（强杀免疫：意图即时原子落盘）+ 快照/摘要/仓库数据刷新。带出：RepoPendingGuids
/// 扩含 delete（卸载意图吃掉 ↑黄/⚠橙 可动作徽标）；HandleOrderSave 体内兜底异常→MC_ORDER_FAIL（防保存钮
/// 在途卡死）；待生效条 order 覆盖档分"已保存未重启/生效中"（首拍 order 有效序相同或
/// pending.json mtime 早于本进程启动 = 本靴已应用 → 中性标签不计入计数）。
/// v2 生命周期任务 11：冲突体检 L1——BuildSnapshot 时把 Chainloader 插件投影为 CfRow
/// （GUID/dll 文件名/L1 命中），按 Meta.KnownConflicts（GUID 优先、dll 文件名兜底）
/// 给每行挂 ics（red/orange，click=cf）；MC_CF {guid} →
/// MC_CF_DATA {guid,cards[]}（L1 cards + L2 碰撞卡，面板照原型 cfHtml 渲染）。快照 ics 与
/// 弹窗卡片共用 EntriesFor，杜绝两处口径漂移（L3 同域提示随静态域表退役删除，v2.4.0）。
/// 版本自由选择（spec 2026-11-21 §6）：MC_VER_GET {repoKey} → 版本台账缓存（VersionCatalog，
/// 任务 11）命中即回 MC_VER_DATA（current=_repoRows 该仓 Local）；未命中时新格式名单行直接取
/// 行内版本列表（v2.5.0，零请求），旧格式行才后台 FetchVersionsEx 拉 versions.json，成功 Put 后
/// 主线程回推（失败 toast，不炸）；MC_UPD_VER {repoKey,version}
/// 台账必须命中（未命中="版本列表过期，重新打开"）+ 行取 _repoRows + 只过 RepoBlocked（待生效/
/// 链闸——显式版本允许降级/同版重装，方向闸不参与）→ StartRepoChainJobs 显式 job
///（VersionCatalog.ToUpdateInfo，AssetUrl=桶内 zip 直连，COS 唯一来源）复用整条下载链。
/// 线程纪律：全部 cfg 读写与分发都在 Ticker 主线程（Pump）；outbox 回调线程只入队；
/// 仓库 fetch/下载在后台 Task，结果经 RepoQueue 回主线程收割（PendingWriter 主线程唯一写者）。
/// </summary>
internal static class ConfigBridge
{
    // ---- 插件 ConfigFile 缓存（会话内不变；找不到也缓存 null 防重复扫） ----
    private static readonly Dictionary<string, ConfigFile> CfgCache = new();

    // ---- 消息入队（Eval 回调线程）→ Pump（主线程） ----
    private static readonly ConcurrentQueue<string> Inbox = new();

    // ---- Save 防抖：脏 ConfigFile → 原 SaveOnConfigSet；首写起 3s 节流落盘 ----
    private static readonly Dictionary<ConfigFile, bool> Dirty = new();
    private static float _dirtyAge = -1f; // -1 = 空闲
    private const float FlushInterval = 3f;

    // ---- v2 任务 7：待生效清单（pending.json）汇总——底部待生效条数据（v4：行内 ⟳ 退役） ----
    // 全部主线程（Pump/BuildSnapshot 上下文）；mtime 节流读（Pump 每 2s 查一次，
    // 变了才重读），BuildSnapshot 前强制重读一次（MC_OPEN/MC_TOGGLE 均走快照）。
    private static List<McPending.Op> _pendOps = new();
    private static List<string> _pendOrder = new(); // v2 任务 9：pending.order（排序面/待生效摘要消费；空=无覆盖）
    private static List<string> _bootOrder; // T10：本进程首拍读到的 order（=启动清理器本靴实际应用的覆盖；null=尚未捕获）
    private static long _pendStamp = -1;   // pending.json LastWriteTimeUtc.Ticks（不存在=0）；-1=未读过
    private static string _pendSig;        // 摘要签名（变化才推送）；null=首拍未同步（只同步不推，MC_OPEN 会补推）
    private static float _pendAcc;         // Pump 2s 节拍累加器

    // ---- 任务 14 修复（spec §11）：错误红标即时推送——Drain 入账且距上次错误推送 ≥2s 才推快照 ----
    private static float _errRenderAge = 2f; // 距上次 ErrorLog 触发渲染的秒数（初值 2 = 首个错误立即推）
    private static bool _errRenderDue;       // 有新错误但还在节流窗内 → 到点补推（防"最后一拨"漏推）

    // ---- v2.2.0：cfg 参数修改会话级跟踪（待生效明细 cfg 档数据源）----
    // key = "<guid小写>:<展示键>"，value = badge（reload|reboot）。只在面板写路径记录（HandleSet /
    // 第三方启停）；badge=now 不记（立即生效），cfg 缺省不记（未知时机）。重启后新会话为空 =
    // "生效后自动清空"，零新增清理逻辑。cfg 已落盘无法自动回滚——撤销（MC_PENDING_UNDO）不含它。
    private static readonly Dictionary<string, string> _cfgTouched = new(StringComparer.OrdinalIgnoreCase);
    // 创意工坊 Mod 会话级待重启项（启停/脚本授权写入游戏原生 json，重启生效，提示底部待生效条）
    private static readonly Dictionary<string, (string Mod, string Label)> _wsSessionPending = new(StringComparer.OrdinalIgnoreCase);

    // ---- v2 任务 13：一键重启（MC_RESTART）——拉起成功后延迟一拍再退出，让面板 toast 先上屏 ----
    private static float _restartQuitAge = -1f; // -1=空闲；>=0=已请求重启，累加到 RestartQuitDelay 即 Application.Quit
    private static bool _restartRequested;      // 已拉起分离等待链（进程内只许一条，防连点双拉起/双开）
    private const float RestartQuitDelay = 1.6f;

    // ---- v2 任务 8：仓库页状态（全部主线程持有/变更；后台任务只经 RepoQueue 回传） ----
    private sealed class RepoUi
    {
        public int Kind;                          // 1=fetch 完成 2=下载进度 3=单仓链结果 4=链收尾 5=fetch 异常收尾（T9 顺手修） 6=版本台账拉取结果（MC_VER_GET 后台）
        public List<VersionInfo> Versions;        // 6（spec 2026-11-21 §6：成功=台账全集；null=失败，收割侧只 toast）
        public List<RepoRow> Rows;                // 1
        public Dictionary<string, RepoClient.UpdateInfo> Infos; // 1（repoKey → 名单行；下载链直用）
        public List<RepoClient.UpdateInfo> Entries; // 1：本轮名单原样行（成功=新拉，成功轮 Apply；失败轮/指纹未变轮 null 不动缓存）
        public string PreviewKeyHash;             // 1：本轮名单顶层的预览秘钥哈希（整套件一把秘钥；失败轮/未变轮 null 不动）
        public string Md5;                        // 1：本轮下载名单的原始字节 MD5（Apply 落指纹状态，下轮比对发布侧指纹；失败轮/未变轮 null）
        public byte[] RawBytes;                   // 1：本轮下载名单的原始字节（Apply 直接原样落盘 suite-cache.json；失败轮/未变轮 null）
        public bool Unchanged;                    // 1：指纹一致没下载名单（按成功轮收尾，不 Apply、不续全量计时）
        public bool FetchFailed;                  // 1：suite.json 拉取失败（行=缓存名单重建，"使用上次结果"）
        public bool Manual;                       // 1：v2.2.0 手动检查轮（收割后推 MC_UPDATES_READY）；预检 false
        public string RepoKey;                    // 2/3
        public int Pct;                           // 2
        public string Stage;                      // 2: down|check|unzip|write
        public bool Ok;                           // 3
        public string Err;                        // 3（失败原因）
        public RepoRow Row;                       // 3 ok（主线程 AddUpdate 用）
        public RepoClient.UpdateInfo Info;        // 3 ok
        public string Staged;                     // 3 ok（staging 内 dll 绝对路径）
    }

    private static readonly ConcurrentQueue<RepoUi> RepoQueue = new();
    private static List<RepoRow> _repoRows;      // 最近决策快照；null=从未查过（fetch 期间保持旧值，完成才整体换）
    private static readonly Dictionary<string, RepoClient.UpdateInfo> _repoInfos = new(StringComparer.Ordinal); // repoKey → fetch 结果（下载链直用，不二次 fetch）
    private static long _repoLastCheck;          // 上次完成一轮检查的 Unix 毫秒；0=从未
    private static bool _repoFetching;           // 后台 fetch 在跑（面板行"检查中…"）
    private static bool _repoChain;              // 下载链串行闸（一次一仓，绝不并发）
    private static readonly HashSet<string> _chainGuids = new(StringComparer.OrdinalIgnoreCase); // 当前链覆盖的 guid（卸载竞态闸，必修 1）
    private static string _repoFetchError;       // 上一轮 fetch 异常（Kind5）/拉取失败（Kind1 FetchFailed）；成功轮清（入口卡失败态，必修 8）
    private static string _dlKey;                // 当前下载链仓键；null=空闲（推送体 dl 字段）
    private static int _dlPct;
    private static string _dlStage;
    private const long RepoCacheMs = 15 * 60 * 1000;   // 启动预检会话级缓存（头 10s 内手动查过则启动轮不重复 fetch：12×4=48 < 60 匿名限额）
    private const long RepoCooldownMs = 60 * 1000;     // 手动刷新：60 秒冷却
    // 启动一次性预检（作者拍板，替代 MC_OPEN 自动查）：+10s 起 L2 碰撞扫描 + 仓库 fetch 各一轮
    //（10s 沿用 DebugPatchScan 探针先例等其他 mod 补丁落账；面板未开推送被 PushJs 静默丢弃，状态留 C# 侧待 MC_OPEN 补推）
    private static float _bootAge;
    private static bool _bootDone;
    private static long NowMs => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    private static readonly string EvidencePath =
        System.IO.Path.Combine(Paths.BepInExRootPath, "ModCenter_evidence.txt");

    // ============ 对外契约（任务 7/13/14 消费） ============

    /// <summary>全量快照：{self:{ver}, mods:[ModInfo], tp:[ModInfo]}（tp=第三方 Tier 0 通用页，任务 14）。
    /// v4：行内 ⟳ 待生效徽标退役——待生效只在底条汇总呈现（快照不再带 amber ics）。</summary>
    internal static Snapshot BuildSnapshot()
    {
        RefreshPending(true);
        var repoPend = RepoPendingGuids();  // v2 任务 8：有待生效 install/replace 意图的 guid（仓库行/侧栏徽标判定）
        var cfRows = InstalledCfRows();     // v2 任务 11：冲突体检投影（一次枚举 Plugins，全行复用）
        var wsMap = WorkshopBridge.Scan();  // 官方创意工坊 Mod 运行态投影（一次扫描，套件/第三方共用）
        // v2.0.6：详情页标题行版本号（Chainloader 主线程读一次；未安装行查不到 = null 不输出）
        Dictionary<string, BepInEx.PluginInfo> plugMap = null;
        try { plugMap = IL2CPPChainloader.Instance?.Plugins; } catch { }
        var snap = new Snapshot
        {
            // v2.0.4：自身行也挂仓库态徽标——仓库页 v3 退役后 ↑黄 徽标是更新唯一入口，而自身
            // 不出套件配置页（名单成员才有页）又被 TpExempt 排除在 tp 外，只能经 self.ics 落到
            // 面板自身行（panel.js SELF_GUID 路由 → MC_UPD('ModCenter') 自更新链）。
            Self = new SelfInfo
            {
                Ver = ModCenterPlugin.Version, Ics = RepoIcsOf(ModCenterPlugin.Guid, repoPend),
                Preview = PreviewChannel.Enabled ? "on" : null, // 预览开关（v2.5.0 纯开关：开=名单含预览版本）
                PreviewKey = PreviewChannel.KeyOk(null),        // 本机已记住有效秘钥（与线上哈希一致）：切到 preview 不用再输
                Dev = PreviewChannel.DevChannel,
            },
            // T16 I-2：缺壳 → 面板顶部告警（更新/卸载/排序/停用全部不会执行）
            ShellWarn = ModCenterPlugin.ShellMissing
                ? "启动清理组件缺失（patchers\\MCShell.dll）：更新/安装/卸载/停用/排序不会生效。请用安装器或完整包补装。"
                : null,
        };
        foreach (var orig in EnumeratePageMods())
        {
            if (SuiteRoster.TryGetByGuid(orig.Guid, out var wsRoster) && SuiteRoster.IsWorkshop(wsRoster))
            {
                if (wsMap.TryGetValue(orig.Guid, out var we))
                {
                    wsMap.Remove(orig.Guid);
                    var wsRepoIcs = we.Source == "workshop" ? null : RepoIcsOf(orig.Guid, repoPend);
                    snap.Mods.Add(WorkshopBridge.ToModInfo(we, wsRoster, wsRepoIcs));
                }
                else
                {
                    snap.Mods.Add(WorkshopBridge.MissingSuiteModInfo(wsRoster));
                }
                continue;
            }
            var cfg = CfgOf(orig.Guid);
            // mcSpec 2 路由①/②/③（spec 2026-11-15 §4.2/§4.4；v2.4.0 页面枚举/roster 均 SuiteRoster 单源）：
            // ① dll 在链上且有有效清单 → 清单投影表（配置变更零接触 ModCenter）；
            // ② dll 在链上无清单 → orig 原样（名单合成基线兜底，行为不变）；
            // ③ dll 不在链上 → 最小行（名字+简介+去仓库安装直达，无置灰配置页——作者确认的退化形态）。
            ModInfo mi;
            MetaMod mm;
            ThirdParty.McManifest man = null;
            if (cfg == null && SuiteRoster.TryGetByGuid(orig.Guid, out var rosterHit))
            {
                mm = orig; // ics 公共段沿用 orig.Guid
                // 插件不在链上时按 dll 文件分三种（文件在就不是"未安装"，不给安装入口）：
                // 已改名 .disabled = 已停用（启用/卸载）；dll 在场 = 待重启加载或加载失败；都不在 = 未安装
                var fstate = RosterDllState(rosterHit);
                mi = new ModInfo
                {
                    Guid = orig.Guid, Name = SuiteRoster.DisplayOf(rosterHit), En = rosterHit.Mod,
                    Desc = rosterHit.Summary ?? "",
                    Enabled = fstate == 2,
                    Missing = fstate == 0, // Ver=null（PluginVerOf 对缺席插件本就 null）
                    Disabled = fstate == 1 ? true : null,
                    Standby = fstate == 2 ? true : null,
                };
            }
            else
            {
                mm = ThirdParty.EffectOf(orig, cfg, plugMap, out man);
                mi = new ModInfo
                {
                    Guid = mm.Guid, Name = mm.Name, En = mm.En, Desc = mm.Desc, Notice = mm.Notice,
                    Ver = PluginVerOf(plugMap, mm.Guid), // v2.0.6：详情页标题行版本（未安装 null）
                    // 插件不在链上（dll 级缺失/已卸载）视为未安装：面板呈现"未安装/去仓库安装"态，
                    // 详情控件不可写（必修 7；与"已停用"严格分流——停用有 cfg 可写，未安装没有）
                    Missing = cfg == null,
                    // 在场以该 mod 自己的 General.Enabled 为准
                    // （任务 13 真值源；entry 缺失=旧版 dll，按 Bind 默认 true 兜底）
                    Enabled = cfg != null && ReadModEnabled(mm, cfg, out _)
                };
                // v2.5.0：详情页版本号旁的只读状态标识——已装版本在名单里是正式版还是预览版（名单里查不到不带）
                if (mi.Ver != null && SuiteRoster.TryGetStage(mm.Guid, mi.Ver, out var verStage))
                    mi.VerStage = verStage ?? RepoClient.StageRelease;
                foreach (var mg in mm.Groups)
                {
                    var gi = new GroupInfo { Title = mg.Title, Note = mg.Note, Badge = mg.Badge, Columns = mg.Columns };
                    foreach (var it in mg.Items)
                    {
                        var ii = BuildItem(cfg, mg, it, mm.Trees);
                        if (ii != null) gi.Items.Add(ii); // mcSpec 2：RequireEntry 项 entry 缺失 → 隐藏（spec §3 无兜底→隐藏）
                    }
                    mi.Groups.Add(gi);
                }
                mi.Trees = TreeManifest.CollectReferencedTrees(mi, mm.Trees);
                if (mm.OvrHost != null) mi.Ovr = ReadOvr(cfg, mm.OvrHost);
                if (mm.OvrHost != null) mi.Acts = ActionCatalog.Load(); // v2.0.7：动作目录（QuickAction 产出单源；缺文件=null 不输出→面板回退 ID 手输）
                if (mm.BagOvrHost != null) mi.BagOvr = ReadBagOvr(cfg, mm.BagOvrHost);
                if (man != null) // mcSpec 2：使用说明/无总开关附挂（Payload 只增字段，空不输出；panel 兜底过渡见 spec §4.5）
                {
                    if (man.Usage != null)
                        mi.UsageJson = JsonW.UsageJsonOf(man.Usage.Intro,
                            man.Usage.Sections.Select(s => (s.Heading, (IEnumerable<string>)s.Bullets)));
                    if (man.Enabled != null && man.Enabled.None) mi.NoToggle = true;
                }
            }
            if (orig.Dev) mi.Stage = "dev";
            else if (SuiteRoster.TryGetByGuid(mm.Guid, out var re)) mi.Stage = re.Stage;
            // v4 三标记（作者拍板）：⚠红=确定不可用（L1 严重冲突）、⚠橙=其余一切告警
            // （L2 碰撞/L3 叠加/版本不符）、↑黄=仅有新版本；↓/⊘/⟳/蓝 退役（待生效只留底条）。
            // 未安装（dll 不在场）实机反馈修正：不挂 ⚠红——主动卸载不是故障，行内锁定开关
            // 已表达；红标只留给真冲突（冲突/仓库态对未加载插件本就无意义）。
            // 已有待生效意图的行不再给可动作徽标（裁定 3 语义保留，只是不再补 ⟳）。
            // v2 任务 11：冲突徽标置最前；任务 15：红/橙各一枚（L2 碰撞并入橙标）；停用行弱化（M7）
            var ics = CfIcsFor(cfRows, mm.Guid);
            if (!mi.Enabled) WeakenCfIcs(ics); // T11 M7：套件停用（General.Enabled=false）→ cf 徽标弱化+tip 前缀
            var repoIcs = RepoIcsOf(mm.Guid, repoPend);
            if (repoIcs != null) ics.AddRange(repoIcs);
            if (ics.Count > 0) mi.Ics = ics;
            snap.Mods.Add(mi);
        }
        BuildTp(snap, cfRows); // 任务 14：Tier 0 第三方通用页
        foreach (var kv in wsMap)
            snap.Tp.Add(WorkshopBridge.ToModInfo(kv.Value, null, null));
        return snap;
    }

    /// <summary>套件页面迭代源：SuiteRoster.Entries（suite.json 名单单源，v2.4.0）——每条产
    /// 合成基线 MetaMod。名单未就绪（spec §4 降级）时按清单 <c>suite:true</c> 补偿（任务 9）：
    /// 链上插件清单自报套件且 GUID 未被产出 → 补一行（display/en/summary 取清单，缺项回退
    /// 插件名；分组专用，不产安装/更新条目，快照侧经 EffectOf 照常投影配置页）。spec §7：自身
    /// （ModCenterPlugin.Guid，名单行在场）不进套件页——与面板 __self 行重复，且自身按设计
    /// 永无清单，进枚举还会触发 EffectOf 的"清单缺失"误报日志。</summary>
    private static IEnumerable<MetaMod> EnumeratePageMods()
    {
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var e in SuiteRoster.Entries)
        {
            if (e == null || string.IsNullOrEmpty(e.Mod)) continue;
            var guid = SuiteRoster.GuidOf(e);
            if (string.Equals(guid, ModCenterPlugin.Guid, StringComparison.OrdinalIgnoreCase)) continue;
            if (!seen.Add(guid)) continue; // suite.json 重复行（同 GUID）只出一条侧栏行
            yield return new MetaMod { Guid = guid, Name = SuiteRoster.DisplayOf(e), En = e.Mod, Desc = e.Summary ?? "" };
        }
        if (PreviewChannel.DevChannel)
            foreach (var info in LoadedPlugins())
            {
                var md = info?.Metadata;
                if (md == null || string.IsNullOrEmpty(md.GUID) || info.Instance == null) continue;
                if (!IsDevMod(md.GUID, md.Name) || !seen.Add(md.GUID)) continue;
                var man = ThirdParty.ManifestOf(info);
                yield return new MetaMod
                {
                    Guid = md.GUID,
                    Name = string.IsNullOrEmpty(man?.Display) ? md.Name : man.Display,
                    En = string.IsNullOrEmpty(man?.En) ? md.Name : man.En,
                    Desc = man?.Summary ?? "",
                    Dev = true,
                };
            }
        if (SuiteRoster.Ready) yield break; // 名单就绪 = 唯一成员源，绝不做清单补偿（spec §4）
        foreach (var info in LoadedPlugins())
        {
            var md = info?.Metadata;
            if (md == null || string.IsNullOrEmpty(md.GUID) || info.Instance == null) continue;
            if (string.Equals(md.GUID, ModCenterPlugin.Guid, StringComparison.OrdinalIgnoreCase)) continue;
            if (IsProbeName(md.Name)) continue;
            if (!ThirdParty.DeclaresSuite(info)) continue;
            if (!seen.Add(md.GUID)) continue; // 名单行/本轮已产出过 → 去重
            var man = ThirdParty.ManifestOf(info); // DeclaresSuite 命中 ⇒ 同缓存非空
            yield return new MetaMod
            {
                Guid = md.GUID,
                Name = string.IsNullOrEmpty(man.Display) ? md.Name : man.Display,
                En = string.IsNullOrEmpty(man.En) ? md.Name : man.En,
                Desc = man.Summary ?? "",
            };
        }
    }

    private static bool IsDevMod(string guid, string name) =>
        !string.IsNullOrEmpty(guid)
        && guid.StartsWith("com.local.survivallog.", StringComparison.OrdinalIgnoreCase)
        && !string.Equals(guid, ModCenterPlugin.Guid, StringComparison.OrdinalIgnoreCase)
        && !IsProbeName(name)
        && !SuiteRoster.TryGetByGuid(guid, out _);

    /// <summary>
    /// 写一项：guid 可用完整 GUID 或短名（en，大小写不敏感，如 'RobotSpeed'）；
    /// key 可为主键、任一 writeKeys 或组合展示键（联动项）。类型按 entry.SettingType 转换
    /// （float/int/bool/string/enum），联动项 writeKeys 逐键等值写；写前标脏（关该文件自动落盘）。
    /// 任务 14：guid 解析不到 Meta 时落第三方通用路由（只写对方 cfg 实际存在的键）。
    /// </summary>
    internal static bool TrySet(string guidOrName, string section, string key, string raw)
    {
        var mm = Resolve(guidOrName);
        if (mm == null)
        {
            var tp = FindTp(guidOrName);
            if (tp != null) return TrySetTp(tp, section, key, raw);
            Log("set 拒绝：未知插件 " + guidOrName); return false;
        }
        if (!FindWriteTarget(mm, section, key, out var it, out var targetSec, out var targetKeys, out var displayK))
        { Log($"set 拒绝：{mm.En} 无登记项 {section}.{key}（只写元数据表声明过的键）"); return false; }
        var cfg = CfgOf(mm.Guid);
        if (cfg == null) { Log("set 拒绝：" + mm.En + " 不在链上"); return false; }

        var first = Entry(cfg, targetSec, targetKeys[0]);
        if (first == null) { Log($"set 拒绝：{mm.En} {targetSec}.{targetKeys[0]} entry 不存在（任务 8 待新增？）"); return false; }
        if (!ConvertValue(raw, first.SettingType, out var val)) { Log($"set 拒绝：'{raw}' 无法转为 {first.SettingType.Name}"); return false; }

        MarkDirty(cfg); // 先关自动落盘再写（滑条连写防抖前提，DESIGN §4.3-2）
        foreach (var wk in targetKeys)
        {
            var e = Entry(cfg, targetSec, wk);
            if (e == null) { Log($"set 中断：{targetSec}.{wk} entry 不存在"); return false; }
            e.BoxedValue = val; // 同值写被 BepInEx 短路（不发 SettingChanged，§4.3-1）
        }
        Log($"set {mm.En} {displayK} = {raw}");
        return true;
    }

    /// <summary>
    /// 启停（任务 13 实装）：套件直写目标 mod 自己的 <c>General.Enabled</c>（节/键按
    /// MetaMod.EnabledSection/EnabledKey，默认 General:Enabled）。写入即触发该 mod 现役
    /// SettingChanged→Rerun 链（各 mod Ticker 首行 gate 消费：热关闭=按原值缓存还原并停写，
    /// 重开=重新落笔），Save 走统一防抖。旧的本插件 cfg [Disabled] 名单机制已移除（避免双轨，
    /// 快照真值源=各 mod entry 本身）。
    /// 任务 14：guid 解析不到 Meta 时走第三方分支——回用 T6 时代 [Disabled] 名单标记
    /// （重启级语义；任务 16 起换"退出时 dll 改名 .disabled"真禁用，名单届时退役）。
    /// </summary>
    internal static void SetModEnabled(string guidOrName, bool enabled)
    {
        var mm = Resolve(guidOrName);
        if (mm == null)
        {
            var tp = FindTp(guidOrName);
            if (tp != null)
            {
                SetTpEnabled(tp, enabled);
                // v2.2.0：第三方启停 = 重启级（dll 改名真禁用）——进 cfg 会话跟踪（底条/明细可见）
                _cfgTouched[tp.Metadata.GUID.ToLowerInvariant() + ":" + (enabled ? "启用" : "停用")] = "reboot";
                PushPendingSummary();
                return;
            }
            // 正式版下被预览开关隐藏的预览版套件 mod：停用行只给卸载——启用会让预览版 mod 跑在正式版下
            if (enabled && System.IO.File.Exists(Path.Combine(Paths.PluginPath, guidOrName + ".disabled"))
                && SuiteRoster.TryGetByDll(guidOrName, out var hidden) && SuiteRoster.IsHidden(hidden))
            {
                Log("toggle 拒绝：预览版套件 mod 在正式版下不启用 " + guidOrName);
                McToast(SuiteRoster.DisplayOf(hidden) + " 是预览版 mod", "info", "切到预览版后才能启用");
                return;
            }
            if (DllDisabler.TrySetAbsent(guidOrName, enabled)) return; // 任务 16：缺席行（dll 已禁用）启用路由
            Log("toggle 拒绝：未知插件 " + guidOrName); return;
        }
        var cfg = CfgOf(mm.Guid);
        if (cfg == null)
        {
            // 套件行"已停用"（dll 已改名 .disabled、未加载）：启用 = 反向改名，下次启动加载；其余不在链上的形态照旧拒绝
            if (enabled && SuiteRoster.TryGetByGuid(mm.Guid, out var re))
            {
                var dn = DllNameOf(SuiteRoster.DllOf(re));
                if (System.IO.File.Exists(Path.Combine(Paths.PluginPath, dn + ".disabled")))
                {
                    DllDisabler.Enable(dn);
                    Log($"toggle {mm.En} → 启用（已停用的 dll 反向改名，下次启动加载）");
                    return;
                }
            }
            Log("toggle 拒绝：" + mm.En + " 不在链上（dll 缺失？）"); return;
        }
        var en = Entry(cfg, mm.EnabledSection, mm.EnabledKey);
        if (en == null)
        { Log($"toggle 拒绝：{mm.En} 无 {mm.EnabledSection}.{mm.EnabledKey} entry（旧版 dll？）"); return; }
        if (!ConvertValue(enabled ? "true" : "false", en.SettingType, out var val))
        { Log($"toggle 拒绝：{mm.En} {mm.EnabledSection}.{mm.EnabledKey} 非 bool（{en.SettingType.Name}）"); return; }
        MarkDirty(cfg); // 先关自动落盘再写（统一防抖，同 TrySet）
        en.BoxedValue = val; // 同值写被 BepInEx 短路（不发 SettingChanged，§4.3-1）；值变化即触发目标 mod Rerun
        FlushDirty(); // 终审必修 4：启停意图即时落盘——3s 防抖窗口内强杀会丢意图
        Log($"toggle {mm.En} → {(enabled ? "启用" : "停用")}（直写 {mm.Guid} {mm.EnabledSection}.{mm.EnabledKey}）");
    }

    /// <summary>读某 mod 的启停 entry（true/false）；entry 缺失=旧版 dll，按 Bind 默认 true 兜底。</summary>
    private static bool ReadModEnabled(MetaMod mm, ConfigFile cfg, out ConfigEntryBase entry)
    {
        entry = Entry(cfg, mm.EnabledSection, mm.EnabledKey);
        if (entry == null) return true;
        try
        {
            return Convert.ToBoolean(entry.BoxedValue, CultureInfo.InvariantCulture);
        }
        catch { return true; }
    }

    // ============ 快照细节 ============

    private static ItemInfo BuildItem(ConfigFile cfg, MetaGroup mg, MetaItem it, Dictionary<string, List<TreeNodeInfo>> modTrees = null)
    {
        if (string.Equals(it.Type, "pair", StringComparison.Ordinal))
            return PairManifest.BuildPairItem(cfg, mg, it, Log);
        var e1 = cfg != null ? Entry(cfg, it.Section, it.WKeys[0]) : null;
        if (it.RequireEntry && e1 == null) return null; // mcSpec 2 清单项无 type+def 兜底：entry 缺失即隐藏（spec §3）
        var ii = new ItemInfo { K = it.K, L = it.Label, B = it.Badge };
        if (e1 != null)
        {
            ii.T = TypeName(e1.SettingType);
            ii.V = e1.BoxedValue;
            ApplyRange(ii, e1); // 范围/白名单反射合入（元数据不写死为准）
        }
        else
        {
            ii.T = it.Type;   // entry 缺失（如 RoleUnlock Plan.* 待任务 8）：全走元数据兜底
            ii.V = it.Def;
        }
        if (ii.Min == null) ii.Min = it.Min;
        if (ii.Max == null) ii.Max = it.Max;
        ii.St = it.St; // 步进无反射来源，永远兜底
        ii.VisK = it.VisKey; ii.VisV = it.VisVal; // 条件显示（panel 侧按宿主项当前值即时显隐）
        if (it.Cabs != null) ii.Cabs = it.Cabs; // mcSpec 2：清单 cabs 透传（ucb 下拉数据源，UNCOMMON_CABS 兜底过渡）
        if (ii.Opts == null && it.Opts != null) ii.Opts = it.Opts.ToList();
        // string 型 entry 无选项来源时按文本框渲染（任务 14；套件现役 string 项均带 Opts→sel 不受影响）
        if (ii.T == "sel" && ii.Opts == null && e1 != null && e1.SettingType == typeof(string)) ii.T = "str";
        // 不常用柜子清单（2026-11-15）：Type=ucb 元数据直通面板（下拉行渲染），值照常走 V 整串读写
        if (string.Equals(it.Type, "ucb", StringComparison.Ordinal)) ii.T = "ucb";
        if (string.Equals(it.Type, "hotkey", StringComparison.Ordinal) && (e1 == null || e1.SettingType == typeof(string)))
        {
            ii.T = "hotkey";
            ii.AllowMouse = it.AllowMouse;
            ii.AllowCombo = it.AllowCombo;
            ii.ConflictKeys = it.ConflictKeys;
        }
        TreeManifest.ApplyTreeItem(ii, it, e1?.SettingType, modTrees, Log);
        PairManifest.ApplyPairListItem(ii, it, e1?.SettingType, Log);
        ii.Note = it.Note ?? (it.Linked ? LinkedNote(cfg, it) : null);
        return ii;
    }

    /// <summary>范围/白名单反射合入（AcceptableValueRange/List 是 closed generic，走 GetType 反射；
    /// 任务 15 起 ThirdParty（Tier 1 清单页）共用——清单 min/max 覆盖在调用方合入后追加）。</summary>
    internal static void ApplyRange(ItemInfo ii, ConfigEntryBase e)
    {
        var av = e.Description != null ? e.Description.AcceptableValues : null;
        if (av != null)
        {
            var t = av.GetType();
            var pMin = t.GetProperty("MinValue");
            var pMax = t.GetProperty("MaxValue");
            if (pMin != null && pMax != null)
            {
                ii.Min = ToD(pMin.GetValue(av));
                ii.Max = ToD(pMax.GetValue(av));
            }
            else if (t.GetProperty("AcceptableValues") is { } pl && pl.GetValue(av) is System.Collections.IEnumerable en)
            {
                ii.Opts = en.Cast<object>()
                    .Select(o => Convert.ToString(o, CultureInfo.InvariantCulture)).ToList();
            }
        }
        if (ii.Opts == null && e.SettingType.IsEnum)
            ii.Opts = Enum.GetNames(e.SettingType).ToList();
    }

    /// <summary>联动项动态注记：当前 宽w×高h（v 展示宽度键值；宽高默认不一致的照实展示，拖动后同步）。</summary>
    private static string LinkedNote(ConfigFile cfg, MetaItem it)
    {
        string Fmt(ConfigEntryBase e) => e != null
            ? System.Convert.ToDouble(e.BoxedValue, CultureInfo.InvariantCulture).ToString("0.###", CultureInfo.InvariantCulture)
            : "?";
        var w = cfg != null ? Entry(cfg, it.Section, it.WKeys[0]) : null;
        var h = cfg != null ? Entry(cfg, it.Section, it.WKeys[1]) : null;
        return "当前 宽" + Fmt(w) + "×高" + Fmt(h) + (it.LinkedSuffix ?? "");
    }

    private static List<OvrInfo> ReadOvr(ConfigFile cfg, MetaItem host)
    {
        var list = new List<OvrInfo>();
        var s = cfg != null ? Entry(cfg, host.Section, host.Key)?.BoxedValue as string : null;
        if (string.IsNullOrWhiteSpace(s)) return list;
        foreach (var part in s.Split(','))
        {
            var seg = part.Trim();
            if (seg.Length == 0) continue;
            var ix = seg.IndexOf(':');
            if (ix <= 0) continue;
            if (int.TryParse(seg.Substring(0, ix), NumberStyles.Integer, CultureInfo.InvariantCulture, out var id) &&
                int.TryParse(seg.Substring(ix + 1), NumberStyles.Integer, CultureInfo.InvariantCulture, out var ms))
                list.Add(new OvrInfo { Id = id, Ms = ms });
        }
        return list;
    }

    /// <summary>bagOvr 清单解析（T20，柜子容量 个性化 Global.BagOverrides）："id:WxH,id:WxH" → [{id,w,h}]。
    /// 与 CabinetSize SizeEngine.ParseOverrides 同格式同容错（坏条目静默跳过）；写路径=面板整串序列化走常规 TrySet（绑定 string entry）。</summary>
    private static List<BagOvrInfo> ReadBagOvr(ConfigFile cfg, MetaItem host)
    {
        var list = new List<BagOvrInfo>();
        var s = cfg != null ? Entry(cfg, host.Section, host.Key)?.BoxedValue as string : null;
        if (string.IsNullOrWhiteSpace(s)) return list;
        foreach (var part in s.Split(','))
        {
            var seg = part.Trim();
            if (seg.Length == 0) continue;
            var ix = seg.IndexOf(':');
            if (ix <= 0) continue;
            if (!int.TryParse(seg.Substring(0, ix), NumberStyles.Integer, CultureInfo.InvariantCulture, out var id) || id <= 0) continue;
            var dims = seg.Substring(ix + 1).Trim();
            var x = dims.IndexOf('x'); if (x < 0) x = dims.IndexOf('X');
            if (x <= 0) continue;
            if (!int.TryParse(dims.Substring(0, x), NumberStyles.Integer, CultureInfo.InvariantCulture, out var w) ||
                !int.TryParse(dims.Substring(x + 1), NumberStyles.Integer, CultureInfo.InvariantCulture, out var h)) continue;
            list.Add(new BagOvrInfo { Id = id, W = w, H = h });
        }
        return list;
    }

    private static double? ToD(object o) =>
        o == null ? (double?)null : System.Convert.ToDouble(o, CultureInfo.InvariantCulture);

    internal static string TypeName(Type t)
    {
        if (t == typeof(float) || t == typeof(double)) return "float";
        if (t == typeof(int) || t == typeof(long) || t == typeof(short) || t == typeof(byte)
            || t == typeof(uint) || t == typeof(ulong) || t == typeof(ushort) || t == typeof(sbyte))
            return "int";
        if (t == typeof(bool)) return "bool";
        return "sel"; // enum / string / 其他 → 下拉
    }

    // ============ Tier 0 第三方通用页（任务 14，接入协议 docs/modcenter-integration-guide.md §二） ============

    // 探针豁免名（BepInPlugin.Name 含其一即豁免；v2.4.0 起套件判定走 SuiteRoster 名单，
    // GUID 前缀族豁免退役——名单外的 com.local.* 测试 mod 按第三方进 tp 页）
    private static readonly string[] TpProbeNames = { "ActionProbe", "ViewportProbe", "ConfigDumpProbe" };

    /// <summary>
    /// 枚举 Chainloader 全插件 → 未登记且未豁免 → 通用页：有 cfg entry 逐条生成 Item
    /// （section 分组沿用对方 cfg 节名；徽标一律 cfg；Description→note）；无 entry →
    /// 仅启停形态（空 groups + desc 说明，同灾前加速页）。按 Name 排序稳定输出。
    /// </summary>
    /// <summary>guid → 插件版本串（Chainloader 主线程；缺/异常 = null）。v2.0.6：详情页标题行显示用。</summary>
    private static string PluginVerOf(Dictionary<string, BepInEx.PluginInfo> plugins, string guid)
    {
        if (plugins != null && plugins.TryGetValue(guid, out var pi))
            try { return pi?.Metadata?.Version?.ToString(); } catch { }
        return null;
    }

    private static void BuildTp(Snapshot snap, List<CfRow> cfRows)
    {
        Dictionary<string, PluginInfo> plugins = null;
        try { plugins = IL2CPPChainloader.Instance?.Plugins; } catch { }
        if (plugins == null) return;
        BepInEx.PluginInfo[] list;
        try { list = plugins.Values.OrderBy(p => p.Metadata?.Name, StringComparer.OrdinalIgnoreCase).ToArray(); }
        catch (Exception e) { Log("warn tp 枚举失败: " + e.Message); return; }
        var loadedDlls = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var info in list)
        {
            try
            {
                var rel = DllDisabler.DllRelOf(info);
                if (!string.IsNullOrEmpty(rel)) loadedDlls.Add(rel);
                var md = info?.Metadata;
                if (md == null || string.IsNullOrEmpty(md.GUID) || info.Instance == null) continue;
                if (TpExempt(md.GUID, md.Name)) continue;
                if (PreviewChannel.DevChannel && IsDevMod(md.GUID, md.Name)) continue;
                // 任务 9：名单不可用时自报套件的 mod 由 EnumeratePageMods 补偿进套件区（spec §4 降级分流排他），
                // 此处只跳过三方区显示——不改 TpExempt（FindTp 复用它做写路由，豁免会让补偿行 set/toggle 无处落键）
                if (!SuiteRoster.Ready && ThirdParty.DeclaresSuite(info)) continue;
                snap.Tp.Add(BuildTpMod(info, cfRows));
            }
            catch (Exception e) { Log("warn tp 构建跳过 " + (info?.Metadata?.GUID ?? "?") + ": " + e.Message); }
        }
        // 任务 16：dll 已禁用（.disabled 在场）→ 未加载 → 链上枚举不可见；补停用行供玩家重新启用/卸载
        foreach (var dllRel in DllDisabler.AbsentDisabled())
        {
            var nm = dllRel.EndsWith(".dll", StringComparison.OrdinalIgnoreCase)
                ? dllRel.Substring(0, dllRel.Length - 4) : dllRel;
            // 套件 mod 的 .disabled：名单生效行在场时套件列表那一行按文件状态显示"已停用"，这里不重复；
            // 被预览开关隐藏的纯预览版（正式版下）→ 这里补停用行，带中文名与 preview 标记，只给卸载
            if (SuiteRoster.TryGetByDll(dllRel, out var re))
            {
                if (SuiteRoster.TryGetByGuid(SuiteRoster.GuidOf(re), out _)) continue;
                snap.Tp.Add(new ModInfo
                {
                    Guid = dllRel, // 未加载无 GUID，用 dll 相对名作路由键（DllDisabler.TrySetAbsent 消费）
                    Name = SuiteRoster.DisplayOf(re),
                    En = re.Mod,
                    Enabled = false,
                    Absent = true,
                    NoEnable = true, // 正式版下启用会让预览版 mod 跑起来——切到预览版后再启用
                    Stage = RepoClient.StagePreview,
                    Desc = "预览版套件 mod：已停用（当前未加载）。正式版下不能启用：切到预览版后可启用，或在此卸载。",
                });
                continue;
            }
            snap.Tp.Add(new ModInfo
            {
                Guid = dllRel, // 未加载无 GUID，用 dll 相对名作路由键（DllDisabler.TrySetAbsent 消费）
                Name = nm,
                En = nm,
                Enabled = false,
                Absent = true,
                Desc = "第三方 mod：dll 已禁用（当前未加载）。此处启用将恢复 dll 文件，下次启动正常加载。",
            });
        }
        foreach (var dllRel in DllDisabler.SessionStandby())
        {
            if (loadedDlls.Contains(dllRel) || SuiteRoster.TryGetByDll(dllRel, out _)) continue;
            var nm = dllRel.EndsWith(".dll", StringComparison.OrdinalIgnoreCase)
                ? dllRel.Substring(0, dllRel.Length - 4) : dllRel;
            snap.Tp.Add(new ModInfo
            {
                Guid = dllRel,
                Name = nm,
                En = nm,
                Enabled = true,
                Standby = true,
                Absent = true,
                Desc = "第三方 mod：dll 已恢复（当前未加载）。下次启动游戏自动加载。",
            });
        }
        if (snap.Tp.Count > 0)
            Log("tp 快照: " + snap.Tp.Count + " 个第三方条目（" + string.Join(", ", snap.Tp.Select(m => m.En)) + "）");
    }

    /// <summary>豁免判定：套件名单命中（SuiteRoster）/ ModCenter 自身 / 探针名。
    /// v2.4.0：GUID 前缀族豁免删除——名单外的第一方前缀 mod 按第三方进 tp 页（名单是唯一成员源）。</summary>
    private static bool TpExempt(string guid, string name)
    {
        if (!string.IsNullOrEmpty(guid))
        {
            if (SuiteRoster.TryGetByGuid(guid, out _)) return true;
            if (string.Equals(guid, ModCenterPlugin.Guid, StringComparison.OrdinalIgnoreCase)) return true;
        }
        if (!string.IsNullOrEmpty(name))
            foreach (var p in TpProbeNames)
                if (name.IndexOf(p, StringComparison.OrdinalIgnoreCase) >= 0) return true;
        return false;
    }

    /// <summary>
    /// 逐插件构建第三方页：先按 Tier 0 通用页（枚举 cfg entry → 节名分组/键名标签/徽标 cfg/
    /// Description→note/AcceptableValueRange 反射，任务 14）；随后交任务 15 清单合并层
    /// <see cref="ThirdParty.Apply"/>——插件程序集内嵌 modcenter.json（mcSpec 1）有效时
    /// display/summary/groups/label/badge/min-max-step/order 全量覆盖为中文定制页
    /// （清单没列的键不出现；清单键不在 cfg → 该项隐藏），无效时保持 Tier 0 形态。
    /// 任务 16：启停真值源=DllDisabler [DisabledTp] marker 取反（下次启动由启动清理器改名不加载，T4）；
    /// Tier 2 软停能力标记（约定类型在场或清单 softDisable）与 QueryStates 状态回报随后合入。
    /// </summary>
    private static ModInfo BuildTpMod(BepInEx.PluginInfo info, List<CfRow> cfRows)
    {
        var md = info.Metadata;
        var dllRel = DllDisabler.DllRelOf(info);
        var mi = new ModInfo
        {
            Guid = md.GUID,
            Name = md.Name,          // Tier 0：显示名 = 插件自报名（无中文定制，Tier 1 清单才有）
            En = md.Name,
            Enabled = dllRel == null || !DllDisabler.MarkerOf(dllRel), // 任务 16：[DisabledTp] marker 取反
            Desc = "第三方 mod（Tier 0 自动识别）：通用页由其 cfg 自动生成；写入即触发其 SettingChanged，生效视该 mod。",
        };
        try { mi.Ver = md.Version?.ToString(); } catch { } // v2.0.6：详情页标题行版本
        // v2 任务 11：冲突徽标（L1 红/橙）——GUID 优先、dll 名兜底在 CfRows 内解析
        // v4：⟳ 待生效徽标退役（底条汇总保留），tp 行只挂冲突/告警族
        var cfIcs = CfIcsFor(cfRows, md.GUID);
        if (cfIcs.Count > 0) mi.Ics = cfIcs;
        ConfigFile cfg = null;
        try { if (info.Instance is BasePlugin bp) cfg = bp.Config; } catch { }

        if (ThirdParty.Apply(info, mi, cfg))
        {
            ApplyStates(mi, ThirdParty.QueryStatesOf(info)); // Tier 2 状态回报（清单定制页组之后）
            mi.Soft = ThirdParty.SoftOf(info); // 两层语义标记（面板横幅/toast 措辞分流）
            return mi;
        }
        var defs = new List<ConfigDefinition>();
        if (cfg != null) { try { defs.AddRange(cfg.Keys); } catch { } } // Keys=现役 API（ConfigDefinitions 已过时）

        // section 分组沿用对方 cfg 节名（首现顺序）；空文件 = 仅启停形态（空 groups）
        var groups = new Dictionary<string, GroupInfo>();
        foreach (var def in defs)
        {
            if (def == null || string.IsNullOrEmpty(def.Key)) continue;
            ConfigEntryBase e = null;
            try { e = cfg[def]; } catch { }
            if (e == null) continue;
            if (!groups.TryGetValue(def.Section, out var g))
            {
                g = new GroupInfo { Title = def.Section };
                groups[def.Section] = g;
                mi.Groups.Add(g);
            }
            g.Items.Add(BuildTpItem(def, e));
        }
        if (mi.Groups.Count == 0)
            mi.Desc = "第三方 mod（Tier 0 自动识别）：无公开 cfg 配置，仅支持启用/停用（重启级）。";
        ApplyStates(mi, ThirdParty.QueryStatesOf(info));
        mi.Soft = ThirdParty.SoftOf(info);
        return mi;
    }

    /// <summary>Tier 2 状态回报合入（任务 16）：Key "Section:Key" → 定位项 K "Section.Key" 置灰
    /// （ItemInfo.Fail=Reason）；空 Key=整 mod 级（Desc 追加警示）。State 只认 ok，非 ok 一律 failed。</summary>
    private static void ApplyStates(ModInfo mi, List<ThirdParty.McState> states)
    {
        if (states == null) return;
        foreach (var st in states)
        {
            if (string.IsNullOrEmpty(st.Key))
            {
                if (!string.Equals(st.State, "ok", StringComparison.OrdinalIgnoreCase))
                    mi.Desc += "\n⚠ " + (string.IsNullOrEmpty(st.Reason) ? "状态异常：" + st.State : st.Reason);
                continue;
            }
            var want = st.Key.Replace(':', '.');
            foreach (var g in mi.Groups)
                foreach (var it in g.Items)
                    if (string.Equals(it.K, want, StringComparison.OrdinalIgnoreCase)
                        && !string.Equals(st.State, "ok", StringComparison.OrdinalIgnoreCase))
                        it.Fail = string.IsNullOrEmpty(st.Reason) ? "状态：" + st.State : st.Reason;
        }
    }

    /// <summary>逐 entry→Item：键名即标签（英文）、k=节.键、徽标一律 cfg、Description→note、
    /// AcceptableValueRange/List 反射范围/选项（无范围的 string→文本框 str）、步进兜底 整型1/浮点0.1。</summary>
    private static ItemInfo BuildTpItem(ConfigDefinition def, ConfigEntryBase e)
    {
        var ii = new ItemInfo
        {
            K = def.Section + "." + def.Key,
            L = def.Key,
            B = "cfg",
            T = TypeName(e.SettingType),
            V = e.BoxedValue,
            Note = e.Description?.Description,
        };
        ApplyRange(ii, e);
        if (ii.T == "sel" && ii.Opts == null && e.SettingType == typeof(string)) ii.T = "str";
        if (ii.St == null && ii.Min != null) ii.St = ii.T == "int" ? 1 : 0.1; // tp 无元数据步进来源
        return ii;
    }

    /// <summary>第三方启停（任务 16 分流，指南 §五）：套件→直写 General.Enabled（上方主流程）；
    /// 第三方→Tier 2 软停回调优先（OnEnabledChanged 返回 true=行为已立即停止），清单 softDisable
    /// 次之（自实现 gate）；两者都无=重启级。三层统一写 [DisabledTp] marker（下次启动由启动清理器
    /// 改名 .disabled 不加载，T4——Tier 2 行的"下次启动不加载"由此兜底），区别只在面板文案语义。</summary>
    private static void SetTpEnabled(BepInEx.PluginInfo tp, bool enabled)
    {
        var self = ModCenterPlugin.Instance;
        if (self == null) { Log("toggle 拒绝：ModCenter 宿主未就绪"); return; }
        var dllRel = DllDisabler.DllRelOf(tp);
        if (string.IsNullOrEmpty(dllRel)) { Log("toggle 拒绝：插件 Location 缺失 " + tp.Metadata.GUID); return; }
        var name = tp.Metadata.Name;
        if (enabled)
        {
            var restored = ThirdParty.FireEnabledChanged(tp, true); // Tier 2 恢复回调（无契约/降级=false 静默）
            DllDisabler.Enable(dllRel);
            Log($"toggle(tp) {name} → 启用（Tier2 回调 {(restored ? "已恢复" : "无/降级")}；marker 清除）");
        }
        else
        {
            var soft = ThirdParty.FireEnabledChanged(tp, false);
            var viaManifest = ThirdParty.SoftDisableOf(tp.Metadata.GUID);
            DllDisabler.Disable(dllRel);
            Log($"toggle(tp) {name} → 停用（"
                + (soft ? "Tier2 软停回调已处理，行为立即停止"
                        : viaManifest ? "清单 softDisable：对方自实现 gate（面板按软停语义展示）"
                                      : "重启级：本会话仍在运行，下次启动清理器改名 .disabled")
                + $"；marker [{dllRel}]=true）");
        }
    }

    /// <summary>第三方插件解析（完整 GUID / 插件名 / GUID 尾段，大小写不敏感；仅未豁免者）。</summary>
    private static BepInEx.PluginInfo FindTp(string guidOrName)
    {
        if (string.IsNullOrEmpty(guidOrName)) return null;
        Dictionary<string, PluginInfo> plugins = null;
        try { plugins = IL2CPPChainloader.Instance?.Plugins; } catch { }
        if (plugins == null) return null;
        foreach (var info in plugins.Values)
        {
            var md = info?.Metadata;
            if (md == null || string.IsNullOrEmpty(md.GUID)) continue;
            if (TpExempt(md.GUID, md.Name)) continue;
            if (string.Equals(md.GUID, guidOrName, StringComparison.OrdinalIgnoreCase)) return info;
            if (string.Equals(md.Name, guidOrName, StringComparison.OrdinalIgnoreCase)) return info;
            var tail = md.GUID.Substring(md.GUID.LastIndexOf('.') + 1);
            if (string.Equals(tail, guidOrName, StringComparison.OrdinalIgnoreCase)) return info;
        }
        return null;
    }

    /// <summary>第三方通用写：按 section/key 直取对方 entry（无登记表——只写实际存在的键，
    /// 指南 §二核心原则；面板发整展示键 k 原串时剥一次节前缀兜底）。写入触发其 ClampValue+
    /// SettingChanged 链（对方订阅即热响应），Save 走统一防抖。</summary>
    private static bool TrySetTp(BepInEx.PluginInfo tp, string section, string key, string raw)
    {
        ConfigFile cfg = null;
        try { if (tp.Instance is BasePlugin bp) cfg = bp.Config; } catch { }
        if (cfg == null) { Log("set 拒绝：" + tp.Metadata.Name + " 无 ConfigFile"); return false; }
        var e = Entry(cfg, section, key);
        if (e == null && !string.IsNullOrEmpty(section) && key != null
            && key.StartsWith(section + ".", StringComparison.OrdinalIgnoreCase))
            e = Entry(cfg, section, key.Substring(section.Length + 1));
        if (e == null) { Log($"set 拒绝：{tp.Metadata.Name} 无 entry {section}.{key}（只写实际存在的键）"); return false; }
        if (!ConvertValue(raw, e.SettingType, out var val)) { Log($"set 拒绝：'{raw}' 无法转为 {e.SettingType.Name}"); return false; }
        MarkDirty(cfg);
        e.BoxedValue = val;
        Log($"set(tp) {tp.Metadata.Name} {section}.{key} = {raw}");
        return true;
    }

    // ============ 底层查找 ============

    private static ConfigFile CfgOf(string guid)
    {
        if (CfgCache.TryGetValue(guid, out var c)) return c;
        try
        {
            var plugins = IL2CPPChainloader.Instance?.Plugins;
            var info = plugins?.Values.FirstOrDefault(p => p.Metadata.GUID == guid);
            if (info?.Instance is BasePlugin bp && bp.Config != null) c = bp.Config;
        }
        catch { }
        CfgCache[guid] = c;
        return c;
    }

    /// <summary>名单行 dll 的文件状态（插件不在链上时判定用）：0=不在场（未安装）/ 1=已改名 .disabled（已停用）/
    /// 2=dll 在场（点了启用待重启，或没加载成功）。两者并存按已停用（清理器会留新去旧）。</summary>
    private static int RosterDllState(RepoClient.UpdateInfo e)
    {
        var p = Path.Combine(Paths.PluginPath, DllNameOf(SuiteRoster.DllOf(e)));
        if (System.IO.File.Exists(p + ".disabled")) return 1;
        return System.IO.File.Exists(p) ? 2 : 0;
    }

    /// <summary>名单 dll 路径（BepInEx 根相对，如 plugins/SurvivalLog.X.dll）→ plugins 相对名
    /// （DllDisabler 路由口径：去 plugins\ 前缀、'/'→'\'；无该前缀时退化为文件名）。</summary>
    private static string DllNameOf(string dllRootRel)
    {
        var n = (dllRootRel ?? "").Replace('/', '\\');
        var i = n.IndexOf("plugins\\", StringComparison.OrdinalIgnoreCase);
        return i >= 0 ? n.Substring(i + "plugins\\".Length) : Path.GetFileName(n);
    }

    internal static ConfigEntryBase Entry(ConfigFile cfg, string section, string key)
    {
        try { return cfg[new ConfigDefinition(section, key)]; }
        catch { return null; }
    }

    /// <summary>guid 或短名解析（完整 GUID / En=仓键 / 插件名 / GUID 尾段，大小写不敏感；与
    /// <see cref="EnumeratePageMods"/> 同源：先查 SuiteRoster，再补 DevChannel 本机开发 mod 与
    /// 名单未就绪时的自报套件 mod，避免读写口径分叉误落第三方路由）。</summary>
    private static MetaMod Resolve(string guidOrName)
    {
        if (string.IsNullOrEmpty(guidOrName)) return null;
        foreach (var e in SuiteRoster.Entries)
        {
            if (e == null || string.IsNullOrEmpty(e.Mod)) continue;
            var guid = SuiteRoster.GuidOf(e);
            if (MatchesModKey(guid, e.Mod, null, guidOrName)) return EffectiveOf(RosterBase(e));
        }
        if (PreviewChannel.DevChannel)
            foreach (var info in LoadedPlugins())
            {
                var md = info?.Metadata;
                if (md == null || string.IsNullOrEmpty(md.GUID) || info.Instance == null) continue;
                if (!IsDevMod(md.GUID, md.Name)) continue;
                var man = ThirdParty.ManifestOf(info);
                var en = string.IsNullOrEmpty(man?.En) ? md.Name : man.En;
                if (!MatchesModKey(md.GUID, en, md.Name, guidOrName)) continue;
                return EffectiveOf(new MetaMod
                {
                    Guid = md.GUID,
                    Name = string.IsNullOrEmpty(man?.Display) ? md.Name : man.Display,
                    En = en,
                    Desc = man?.Summary ?? "",
                    Dev = true,
                });
            }
        if (!SuiteRoster.Ready)
            foreach (var info in LoadedPlugins())
            {
                var md = info?.Metadata;
                if (md == null || string.IsNullOrEmpty(md.GUID) || info.Instance == null) continue;
                if (string.Equals(md.GUID, ModCenterPlugin.Guid, StringComparison.OrdinalIgnoreCase)) continue;
                if (IsProbeName(md.Name) || !ThirdParty.DeclaresSuite(info)) continue;
                var man = ThirdParty.ManifestOf(info);
                var en = string.IsNullOrEmpty(man?.En) ? md.Name : man.En;
                if (!MatchesModKey(md.GUID, en, md.Name, guidOrName)) continue;
                return EffectiveOf(new MetaMod
                {
                    Guid = md.GUID,
                    Name = string.IsNullOrEmpty(man?.Display) ? md.Name : man.Display,
                    En = en,
                    Desc = man?.Summary ?? "",
                });
            }
        return null;
    }

    private static bool MatchesModKey(string guid, string en, string plugName, string target)
    {
        if (string.Equals(guid, target, StringComparison.OrdinalIgnoreCase)) return true;
        if (!string.IsNullOrEmpty(en) && string.Equals(en, target, StringComparison.OrdinalIgnoreCase)) return true;
        if (!string.IsNullOrEmpty(plugName) && string.Equals(plugName, target, StringComparison.OrdinalIgnoreCase)) return true;
        var tail = guid.Substring(guid.LastIndexOf('.') + 1);
        return string.Equals(tail, target, StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>名单条目 → 合成基线 MetaMod（在链走清单投影的入口；未安装时仅供路由键）。</summary>
    private static MetaMod RosterBase(RepoClient.UpdateInfo e) =>
        new() { Guid = SuiteRoster.GuidOf(e), Name = SuiteRoster.DisplayOf(e), En = e.Mod, Desc = e.Summary ?? "" };

    /// <summary>mcSpec 2：写路径与快照同源投影——TrySet/SetModEnabled 的白名单/启停键随清单生效
    /// （有清单=清单键集；无=Meta 冻结表原样）。主线程（HandleSet/SetModEnabled 均 Pump 上下文）。</summary>
    private static MetaMod EffectiveOf(MetaMod mm)
    {
        var cfg = CfgOf(mm.Guid);
        if (cfg == null) return mm;
        Dictionary<string, BepInEx.PluginInfo> plugins = null;
        try { plugins = IL2CPPChainloader.Instance?.Plugins; } catch { }
        return ThirdParty.EffectOf(mm, cfg, plugins, out _);
    }

    private static bool FindWriteTarget(MetaMod mm, string section, string key,
        out MetaItem item, out string targetSec, out string[] targetKeys, out string displayK)
    {
        item = null; targetSec = null; targetKeys = null; displayK = null;
        if (mm == null) return false;
        foreach (var g in mm.Groups)
            foreach (var it in g.Items)
            {
                if (string.Equals(it.Type, "pair", StringComparison.Ordinal) && it.Axes != null)
                {
                    foreach (var a in it.Axes)
                    {
                        if (a == null || a.IsFixed) continue;
                        if (string.Equals(a.K, key, StringComparison.OrdinalIgnoreCase)
                            || (string.Equals(a.Section, section, StringComparison.OrdinalIgnoreCase)
                                && string.Equals(a.Key, key, StringComparison.OrdinalIgnoreCase)))
                        {
                            item = it; targetSec = a.Section; targetKeys = new[] { a.Key }; displayK = a.K;
                            return true;
                        }
                    }
                    continue;
                }
                if (Match(it, section, key))
                {
                    item = it; targetSec = it.Section; targetKeys = it.WKeys; displayK = it.K;
                    return true;
                }
            }
        if (mm.OvrHost != null && Match(mm.OvrHost, section, key))
        { item = mm.OvrHost; targetSec = mm.OvrHost.Section; targetKeys = mm.OvrHost.WKeys; displayK = mm.OvrHost.K; return true; }
        if (mm.BagOvrHost != null && Match(mm.BagOvrHost, section, key))
        { item = mm.BagOvrHost; targetSec = mm.BagOvrHost.Section; targetKeys = mm.BagOvrHost.WKeys; displayK = mm.BagOvrHost.K; return true; }
        return false;
    }

    private static bool Match(MetaItem it, string section, string key)
    {
        // T17：完整展示键逐字命中 = 最强匹配，节名前置校验不再否决——面板 routeOf 对
        // "节.键"做首点切分，点分节名（CabinetSize v3 的 Tier.Small 等）会被切成错节
        // （"Tier.Small.Width"→section="Tier"），旧序（节守卫在 K 判之前）该类写必拒。
        // K 全串在 mod 内唯一（含联动"节.键A + 键B"），前置放行安全；短键/ovr 分支仍走
        // 节守卫（ovrCommit 发 key='Overrides'，只可能命中 it.Key 分支，行为不变）。
        if (string.Equals(it.K, key, StringComparison.OrdinalIgnoreCase)) return true;
        if (!string.Equals(it.Section, section, StringComparison.OrdinalIgnoreCase)) return false;
        if (string.Equals(it.Key, key, StringComparison.OrdinalIgnoreCase)) return true;
        return it.WKeys.Any(wk => string.Equals(wk, key, StringComparison.OrdinalIgnoreCase));
    }

    private static bool ConvertValue(string raw, Type t, out object val)
    {
        val = null;
        if (raw == null) return false;
        try
        {
            if (t == typeof(float))
            {
                if (!float.TryParse(raw, NumberStyles.Float, CultureInfo.InvariantCulture, out var f)) return false;
                val = f; return true;
            }
            if (t == typeof(double))
            {
                if (!double.TryParse(raw, NumberStyles.Float, CultureInfo.InvariantCulture, out var d)) return false;
                val = d; return true;
            }
            if (t == typeof(int))
            {
                if (!int.TryParse(raw, NumberStyles.Integer, CultureInfo.InvariantCulture, out var i)) return false;
                val = i; return true;
            }
            if (t == typeof(bool))
            {
                if (!bool.TryParse(raw, out var b)) return false;
                val = b; return true;
            }
            if (t == typeof(string)) { val = raw; return true; }
            if (t.IsEnum) { val = Enum.Parse(t, raw, true); return true; }
            // 其余整型兜底
            if (t == typeof(long) || t == typeof(short) || t == typeof(byte) || t == typeof(sbyte)
                || t == typeof(uint) || t == typeof(ulong) || t == typeof(ushort))
            {
                if (!long.TryParse(raw, NumberStyles.Integer, CultureInfo.InvariantCulture, out var l)) return false;
                val = System.Convert.ChangeType(l, t, CultureInfo.InvariantCulture); return true;
            }
            return false;
        }
        catch { return false; }
    }

    // ============ 待生效清单汇总（v2 任务 7：MC_PENDING_SUMMARY 推送；v4 行内 ⟳ 退役） ============

    /// <summary>读 pending.json 到 <see cref="_pendOps"/>（主线程）。force=true 无条件读（BuildSnapshot 前）；
    /// 否则 mtime 未变跳过（Pump 2s 节拍）。文件不存在=空清单（stamp 0）；坏文件按空清单展示并 Warn。</summary>
    private static void RefreshPending(bool force)
    {
        long stamp = 0;
        try
        {
            if (System.IO.File.Exists(McPending.File))
                stamp = System.IO.File.GetLastWriteTimeUtc(McPending.File).Ticks;
        }
        catch { }
        if (!force && stamp == _pendStamp) return;
        _pendStamp = stamp;
        try
        {
            _pendOps = McPending.Load(McPending.File);
            _pendOrder = McPending.LoadOrder(McPending.File); // v2 任务 9：order 与 ops 同文件同拍读
            // T10（T9 改进项）：首拍 order = 启动清理器本靴实际应用的覆盖（此后任何写入都不改变
            // "已应用"这一事实；仅用于待生效条中性档判定，不参与排序面校验）。
            _bootOrder ??= new List<string>(_pendOrder);
        }
        catch (Exception e)
        {
            Log("warn pending.json 解析失败（按空清单展示）: " + e.Message);
            _pendOps = new List<McPending.Op>();
            _pendOrder = new List<string>();
            _bootOrder ??= new List<string>();
        }
    }

    /// <summary>待生效分组：按归属行（guid）合并 ops——同 mod 的 dll+cfg 两条 delete 合成一档
    /// "卸载 X"；归属不到行（第三方 dll 路径等）按目标文件自成一组，仍进底部条摘要。</summary>
    private sealed class PendGroup
    {
        public string RowKey;            // 归属行键（guid 小写）；null=不归属任何行
        public string Name;              // 显示名（Meta 中文名 / GUID 尾段 / 文件名）
        public readonly List<string> Verbs = new(); // 动作词（有序去重）
        public string FixedLabel;        // 整档固定标签（v2 任务 9：order 覆盖="加载顺序调整"，绕过动词拼装）
        public bool Neutral;             // v2 任务 10（T9 改进项）：中性档——本靴已应用（如 order 生效中），不计入待生效计数
    }

    private static readonly string[] PendVerbOrder = { "卸载", "安装", "更新", "停用", "启用" };

    private static List<PendGroup> PendGroups()
    {
        var groups = new List<PendGroup>();
        var byKey = new Dictionary<string, PendGroup>(StringComparer.Ordinal);
        foreach (var op in _pendOps)
        {
            var rowKey = PendRowKeyOf(op.Target);
            var gkey = rowKey ?? "#" + (op.Target ?? "").Replace('/', '\\').ToLowerInvariant();
            if (!byKey.TryGetValue(gkey, out var g))
            {
                g = new PendGroup
                {
                    RowKey = rowKey,
                    Name = rowKey != null ? PendDisplayName(rowKey) : PendFileName(op.Target),
                };
                byKey[gkey] = g;
                groups.Add(g);
            }
            var verb = op.Type switch
            {
                McPending.TypeDelete => "卸载",
                McPending.TypeDeleteDir => "卸载",
                McPending.TypeInstall => "安装",
                McPending.TypeInstallDir => ResolveInstallDirVerb(op.Target),
                McPending.TypeReplace => "更新",
                McPending.TypeDisable => "停用",
                McPending.TypeEnable => "启用",
                _ => null,
            };
            if (verb != null && !g.Verbs.Contains(verb)) g.Verbs.Add(verb);
        }
        // v2 任务 9：order 覆盖档——RowKey=null（全局非单 mod：不挂行，底部条承载）；
        // order==默认序（GUID 字母序）不进摘要——"恢复默认存字母序"与删除 order 字段等效（裁定 1/5）。
        // v2 任务 10（T9 改进项）：覆盖在场但本靴已应用（首拍有效序相同，或 pending.json mtime
        // 早于本进程启动）→ 挂中性标签"自定义加载序生效中"（不计入待生效计数，面板弱化样式）；
        // 未重启维持原"加载顺序调整"计入计数。
        if (_pendOrder.Count > 0 && !OrderEqualsDefault(_pendOrder))
        {
            var applied = OrderAppliedThisBoot();
            groups.Add(new PendGroup
            {
                RowKey = null,
                FixedLabel = applied ? "自定义加载序生效中" : "加载顺序调整",
                Neutral = applied,
            });
        }
        return groups;
    }

    /// <summary>order 覆盖是否本靴已应用（T9 改进项，任务 10 实装）：
    /// ①首拍 order 与现值对"本靴仍将生效的 mod 集"产生的有效加载序相同 → 已应用。比原件更准：
    /// 卸载确认会从 order 移除该 mod（记录清理），其余 mod 的相对序并未变；面板任何 pending
    /// 写入抬 mtime 也不影响"本靴已应用"事实——避免 T10 主链路的必现误报；②裁定原口径：
    /// pending.json LastWriteTimeUtc 早于当前进程启动时间（Process.GetCurrentProcess().StartTime）。
    /// StartTime 读取异常按未应用兜底（保守方向：宁可多提示重启）。</summary>
    private static bool OrderAppliedThisBoot()
    {
        try
        {
            if (_bootOrder != null && _pendOrder.Count > 0 && SameEffectiveOrder(_bootOrder, _pendOrder))
                return true;
        }
        catch { }
        try
        {
            if (!System.IO.File.Exists(McPending.File)) return false;
            var startUtc = System.Diagnostics.Process.GetCurrentProcess().StartTime.ToUniversalTime();
            return System.IO.File.GetLastWriteTimeUtc(McPending.File) < startUtc;
        }
        catch { return false; }
    }

    /// <summary>两份 order 覆盖对"当前仍会加载的 mod 集"产生的有效加载序是否一致（清理器
    /// OrderReorder / MC_ORDER_GET 同语义：命中项按覆盖序前置、其余按默认序接后；待删除意图的
    /// mod 排除——它们下次启动不再存在，其 order 条目被移除不改变其余 mod 的相对序）。</summary>
    private static bool SameEffectiveOrder(List<string> a, List<string> b)
    {
        var del = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var op in _pendOps)
            if (op.Type == McPending.TypeDelete)
            {
                var g = PendRowKeyOf(op.Target);
                if (!string.IsNullOrEmpty(g)) del.Add(g);
            }
        var avail = new List<string>();
        var availSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var g in OrderableGuids()) // 已字母序（默认序）
            if (!del.Contains(g) && availSet.Add(g)) avail.Add(g);
        return EffectiveOrder(a, avail, availSet).SequenceEqual(
            EffectiveOrder(b, avail, availSet), StringComparer.OrdinalIgnoreCase);
    }

    /// <summary>有效加载序：order 命中且在场项去重前置 + 其余按默认序（与清理器/排序面同口径）。</summary>
    private static List<string> EffectiveOrder(List<string> order, List<string> avail,
        HashSet<string> availSet)
    {
        var res = new List<string>(avail.Count);
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var g in order)
            if (!string.IsNullOrEmpty(g) && availSet.Contains(g) && seen.Add(g)) res.Add(g);
        foreach (var g in avail)
            if (seen.Add(g)) res.Add(g);
        return res;
    }

    /// <summary>组标签（底部待生效条呈现）：动词+名（多动词按既定序 "、" 连接）。</summary>
    private static string PendLabel(PendGroup g)
    {
        if (g.FixedLabel != null) return g.FixedLabel; // v2 任务 9：order 整档固定标签
        var ordered = PendVerbOrder.Where(g.Verbs.Contains).ToList();
        if (ordered.Count == 0) ordered = g.Verbs.ToList();
        return string.Join("、", ordered.Select(v => v + " " + g.Name));
    }

    /// <summary>行归属：Target（BepInEx 根相对）→ guid（小写）。套件 dll（plugins/SurvivalLog.&lt;仓键&gt;.dll，
    /// RepoDecision.DllRelOf 同款布局）与 GUID 命名 cfg（config/&lt;guid&gt;.cfg，T4 实证命名）可归属；
    /// 第三方 dll 按链上插件的 DllRelOf 反查 GUID（T10：卸载的 dll+cfg 两条 delete 才能合成一档
    /// "卸载 X"，否则 dll 组与 cfg 组各报一条）；反查不到（已卸载/未加载）留空只进底部条摘要。</summary>
    private static string PendRowKeyOf(string target)
    {
        if (string.IsNullOrEmpty(target)) return null;
        var t = target.Replace('/', '\\').Trim().TrimStart('\\').ToLowerInvariant();
        const string plugins = "plugins\\", config = "config\\";
        if (t.StartsWith(plugins, StringComparison.Ordinal))
        {
            var f = t.Substring(plugins.Length);
            if (!f.EndsWith(".dll", StringComparison.Ordinal)) return null;
            var stem = f.Substring(0, f.Length - 4);
            if (stem.StartsWith("survivallog.", StringComparison.Ordinal))
                return "com.local.survivallog." + stem.Substring("survivallog.".Length);
            // T10：第三方 dll → 链上插件 GUID（DllRelOf 口径，忽略大小写/分隔符差异）
            foreach (var p in LoadedPlugins())
            {
                var rel = DllDisabler.DllRelOf(p);
                if (string.IsNullOrEmpty(rel)) continue;
                if (string.Equals(rel.Replace('/', '\\').ToLowerInvariant(), f, StringComparison.Ordinal))
                    return p.Metadata?.GUID?.ToLowerInvariant();
            }
            return null;
        }
        if (t.StartsWith(config, StringComparison.Ordinal) && t.EndsWith(".cfg", StringComparison.Ordinal))
        {
            var stem = t.Substring(config.Length, t.Length - config.Length - 4);
            return stem.IndexOf('.') == -1 ? null : stem; // GUID 命名 cfg（含点）；无点=旧式文件名不归属
        }
        const string modsPref = "mods\\";
        if (t.StartsWith(modsPref, StringComparison.Ordinal))
        {
            var folder = t.Substring(modsPref.Length).TrimEnd('\\');
            if (SuiteRoster.TryGetByFolder(folder, out var wre))
                return SuiteRoster.GuidOf(wre).ToLowerInvariant();
            foreach (var kv in WorkshopBridge.Scan())
                if (string.Equals(kv.Value.Folder, folder, StringComparison.OrdinalIgnoreCase))
                    return kv.Key.ToLowerInvariant();
            return null;
        }
        return null;
    }

    private static string ResolveInstallDirVerb(string target)
    {
        if (string.IsNullOrEmpty(target)) return "安装";
        var n = target.Replace('\\', '/');
        if (n.StartsWith("mods/", StringComparison.OrdinalIgnoreCase))
            return WorkshopBridge.HasLocalFolder(n.Substring(5).TrimEnd('/')) ? "更新" : "安装";
        return "安装";
    }

    /// <summary>guid → 显示名：套件名单中文名优先，其次链上插件自报名，最后 GUID 尾段（如 modcenter）。</summary>
    private static string PendDisplayName(string guidLower)
    {
        if (SuiteRoster.TryGetByGuid(guidLower, out var re)) return SuiteRoster.DisplayOf(re); // 未安装成员的待生效明细显示名
        if (WorkshopBridge.TryGet(guidLower, out var we)) return we.Name;
        if (string.Equals(guidLower, ModCenterPlugin.Guid, StringComparison.OrdinalIgnoreCase))
            return Meta.SelfName; // 与 HandleOrderGet 的自身显示名一致
        foreach (var p in LoadedPlugins())
            if (string.Equals(p?.Metadata?.GUID, guidLower, StringComparison.OrdinalIgnoreCase)
                && !string.IsNullOrEmpty(p.Metadata?.Name)) return p.Metadata.Name;
        var ix = guidLower.LastIndexOf('.');
        return ix == -1 ? guidLower : guidLower.Substring(ix + 1);
    }

    /// <summary>目标文件名（去扩展名）——归属不到行时的组名。先剥 .disabled 再剥扩展名
    /// （T10：缺席行卸载目标是 <c>X.dll.disabled</c>，组名应为 "X" 而非 "X.dll"）。</summary>
    private static string PendFileName(string target)
    {
        if (string.IsNullOrEmpty(target)) return "?";
        var n = target.Replace('/', '\\');
        var ix = n.LastIndexOf('\\');
        if (ix != -1) n = n.Substring(ix + 1);
        if (n.EndsWith(".disabled", StringComparison.OrdinalIgnoreCase))
            n = n.Substring(0, n.Length - ".disabled".Length);
        ix = n.LastIndexOf('.');
        return ix > 0 ? n.Substring(0, ix) : n;
    }

    /// <summary>摘要签名（条数+标签串）——变化才推送。含中性档（"生效中"↔"加载顺序调整"切换
    /// 也是摘要变化，须触发推送）。</summary>
    private static string PendingSig()
    {
        var gs = PendGroups();
        return gs.Count.ToString(CultureInfo.InvariantCulture) + "\u0001"
               + string.Join("\u0001", gs.Select(PendLabel));
    }

    /// <summary>推 MC_PENDING_SUMMARY（__mcEvent）：{type,n,labels[],applied?,items[]}。
    /// n/labels 只计 pending.json 档（中性档不计入，任务 10 T9 改进项；**不含 cfg 项**——语义
    /// 冻结给旧面板）；applied=中性档标签（有才带，面板弱化呈现）。
    /// items（v2.2.0 待生效明细，新面板底条可点开弹窗渲染）：pending 档（kind 按 verb）+
    /// 未应用 order 档 + cfg 会话档（_cfgTouched 按 guid+badge 聚合）。条件 n&gt;0 或
    /// applied 在场或 items 非空 → 面板显底部待生效条。</summary>
    private static void PushPendingSummary()
    {
        var gs = PendGroups();
        var real = gs.Where(g => !g.Neutral).ToList();
        var applied = gs.FirstOrDefault(g => g.Neutral);
        var sb = new StringBuilder(256);
        sb.Append("{\"type\":\"MC_PENDING_SUMMARY\",\"n\":")
          .Append(real.Count.ToString(CultureInfo.InvariantCulture)).Append(",\"labels\":[");
        for (var i = 0; i < real.Count; i++)
        {
            if (i > 0) sb.Append(',');
            sb.Append(JsonW.Str(PendLabel(real[i])));
        }
        sb.Append(']');
        if (applied != null) sb.Append(",\"applied\":").Append(JsonW.Str(applied.FixedLabel));

        // ---- items（v2.2.0）：明细行 {guid,mod,kind,label,badge} ----
        var items = new List<(string guid, string mod, string kind, string label, string badge)>();
        foreach (var g in real)
        {
            var kind = PendKindOf(g);
            if (kind == null) continue; // order 档走下方专门行（FixedLabel 判定）
            items.Add((g.RowKey, g.Name, kind, PendLabel(g), "reboot"));
        }
        if (_pendOrder.Count > 0 && !OrderEqualsDefault(_pendOrder) && !(applied != null))
            items.Add((null, null, "order", "加载顺序调整", "reboot"));
        // cfg 会话档：按 (guid, badge) 聚合——reload/reboot 分行（明细里分别提示读档/重启生效）
        if (_cfgTouched.Count > 0)
        {
            var agg = new Dictionary<string, (int cnt, string mod)>(StringComparer.OrdinalIgnoreCase);
            foreach (var kv in _cfgTouched)
            {
                var gi = kv.Key.Substring(0, Math.Max(0, kv.Key.IndexOf(':')));
                var ak = gi + "\u0001" + kv.Value;
                if (!agg.TryGetValue(ak, out var v)) v = (0, null);
                agg[ak] = (v.cnt + 1, v.mod ?? PendDisplayName(gi));
            }
            foreach (var kv in agg)
            {
                var parts = kv.Key.Split('\u0001');
                var isReboot = parts[1] == "reboot";
                items.Add((parts[0], kv.Value.mod, "cfg",
                    kv.Value.cnt.ToString(CultureInfo.InvariantCulture) + " 项参数待" + (isReboot ? "重启生效" : "读档生效"),
                    parts[1]));
            }
        }
        foreach (var kv in _wsSessionPending)
            items.Add((kv.Key, kv.Value.Mod, "toggle", kv.Value.Label, "reboot"));
        sb.Append(",\"items\":[");
        for (var i = 0; i < items.Count; i++)
        {
            if (i > 0) sb.Append(',');
            var it = items[i];
            sb.Append("{\"guid\":").Append(it.guid == null ? "null" : JsonW.Str(it.guid))
              .Append(",\"mod\":").Append(it.mod == null ? "null" : JsonW.Str(it.mod))
              .Append(",\"kind\":").Append(JsonW.Str(it.kind))
              .Append(",\"label\":").Append(JsonW.Str(it.label))
              .Append(",\"badge\":").Append(JsonW.Str(it.badge))
              .Append('}');
        }
        sb.Append("]}");
        PushEvent(sb.ToString());
    }

    /// <summary>pending 档 → items.kind 映射（v2.2.0）：更新/安装/卸载/启停；order 档（无 verbs）
    /// 返回 null（调用方专门组行）。</summary>
    private static string PendKindOf(PendGroup g)
    {
        if (g.Verbs.Contains("卸载")) return "uninstall";
        if (g.Verbs.Contains("更新")) return "update";
        if (g.Verbs.Contains("安装")) return "install";
        if (g.Verbs.Contains("停用") || g.Verbs.Contains("启用")) return "toggle";
        return g.FixedLabel != null ? null : "update";
    }

    // ============ 待生效条动作（v2 任务 13：撤销全部待生效 / 一键重启） ============

    /// <summary>
    /// MC_PENDING_UNDO（v2 任务 13）：撤销全部待生效操作——pending.json 整体移除（ops 清空；
    /// **order 一并清空**，裁定=撤销语义包含本会话刚保存的加载顺序，"回到默认序"与删除 order
    /// 字段等效，见 T9 裁定 1/5）。随后强制重读 + 同拍推新快照与摘要（底条一起消失）。
    /// 删除失败只 toast 报错、不清空内存态（不假装成功）；幂等（文件不在场=成功）。
    /// 暂存（staging）不做运行期清理：下次启动清理器的目录 sweep（Ruling 12）回收，避免运行期
    /// 与后台下载链抢文件。
    /// </summary>
    private static void HandlePendingUndo()
    {
        try
        {
            if (System.IO.File.Exists(McPending.File))
                System.IO.File.Delete(McPending.File);
            // 原子写中断的 .tmp 孤儿同清（不是意图介质，留着只会误导排障）
            var tmp = McPending.File + ".tmp";
            if (System.IO.File.Exists(tmp)) System.IO.File.Delete(tmp);
            // T16 M-6：两阶段 flag 的 .tmp 孤儿同清（残留会让 RunDirSweep 判"其他内容"永久 SKIP）
            foreach (var orphan in new[] { CleanupRunner.SelfUpdateFlagPath + ".tmp", CleanupRunner.UninstalledFlagPath + ".tmp" })
                if (System.IO.File.Exists(orphan)) System.IO.File.Delete(orphan);
            CleanupRunner.DeleteSelfUpdateFlag(); // T16：撤销全部待生效 = 自更新预置一并撤销
        }
        catch (Exception e)
        {
            Log("warn 撤销待生效失败: " + e.Message);
            McToast("撤销没成功", "err", "原因：" + e.Message);
            return;
        }
        RefreshPending(true); // 内存态对齐磁盘（文件已不在=空清单/空 order）
        _pendSig = PendingSig();
        PushRender(BuildSnapshot().ToJson()); // 待生效徽标同拍消失（BuildSnapshot 内部再强制重读）
        PushPendingSummary();                 // 底条隐藏（n=0 且无 applied）
        PushRepoData();
        McToast("已撤销更新/卸载/排序", "now",
            _cfgTouched.Count > 0 ? "参数修改不回滚——如需改回请在面板再手动调整" : "什么都没变；加载顺序也恢复默认");
    }

    /// <summary>
    /// MC_RESTART（v2 任务 13）：一键重启——先把脏 cfg 落盘，再拉分离 PowerShell
    /// （RestartHelper：等本进程 PID 退出 → 9 秒 Steam 延迟补偿 → steam://rungameid/&lt;appid&gt;）。
    /// 拉起成功只代表"已请求重启"（分离进程启动成功 ≠ 重启成功），toast 措辞按此诚实表述；
    /// 随后由 Pump 在 <see cref="RestartQuitDelay"/> 秒后调 Application.Quit（让 toast 先上屏）。
    /// 拉起失败 → toast 报错且**不退出**（不假装成功）。重复命令（连点/双发）只保留第一条
    /// 等待链，后续回"重启已请求"提示（不再起第二条分离进程）。
    /// </summary>
    private static void HandleRestart()
    {
        if (_restartRequested)
        {
            // 连点/双发：等待链已拉起，不再起第二条（防退出后 Steam 被拉两次）
            McToast("已经在重启了", "info", "游戏马上会自己关掉，再由 Steam 自动打开");
            return;
        }
        try { FlushDirty(); }
        catch (Exception e) { Log("warn 一键重启：前置落盘异常: " + e.Message); }
        if (!RestartHelper.Request())
        {
            McToast("没法自动重启", "err", "请自己退出游戏，再重新打开");
            return;
        }
        _restartRequested = true;
        _restartQuitAge = 0f;
        McToast("正在重启游戏…", "info", "游戏会自己关掉，Steam 会自动再打开");
    }

    // ============ 套件仓库页（v2 任务 8：拉取/检查节流 + 下载确认链） ============

    /// <summary>guid → 待生效 install/replace/delete 意图集合（小写 guid；仓库行/侧栏徽标与动作闸共用）。
    /// v2 任务 10（T8 带出）：delete 类 op（卸载意图）同样进集合——待卸载的行 ↑黄/⚠橙 徽标
    /// 被吃掉（裁定 3 同款语义）、仓库行动作被闸（已要删的 mod 不该再更新）。</summary>
    private static HashSet<string> RepoPendingGuids()
    {
        var set = new HashSet<string>(StringComparer.Ordinal);
        foreach (var op in _pendOps)
        {
            if (op.Type != McPending.TypeInstall && op.Type != McPending.TypeReplace
                && op.Type != McPending.TypeDelete && op.Type != McPending.TypeInstallDir
                && op.Type != McPending.TypeDeleteDir) continue;
            var g = PendRowKeyOf(op.Target);
            if (g != null) set.Add(g);
        }
        return set;
    }

    /// <summary>侧栏仓库态徽标（v4 单标记；BuildSnapshot 消费）。无远端（未查/检查失败）或已有
    /// 待生效意图的行返回 null。归级（v2.2.0 gamekb 门退役——⚠橙/Kbw/Warn 全下线，只剩 ↑黄）：
    /// Update → ↑黄（有新版本）；其余（含本地比远端新，v4.1 起静默）零标记。</summary>
    private static List<IcInfo> RepoIcsOf(string guid, HashSet<string> repoPend)
    {
        if (_repoRows == null) return null;
        RepoRow row = null;
        foreach (var r in _repoRows)
            if (string.Equals(r.Guid, guid, StringComparison.OrdinalIgnoreCase)) { row = r; break; }
        if (row == null || string.IsNullOrEmpty(row.Remote)) return null;
        if (repoPend.Contains(guid.ToLowerInvariant())) return null;
        var ics = new List<IcInfo>();
        if (row.State == RepoState.Update) ics.Add(UpIc());
        // Warn/Kbw 分支 v2.2.0 退役：决策层不再产出（RepoDecision.Build 三态收敛）
        return ics.Count > 0 ? ics : null;
    }

    /// <summary>↑黄 徽标（仅有新版本；点击走更新确认窗，版本对比在弹窗）。</summary>
    private static IcInfo UpIc() => new()
    {
        K = "yellow",
        Tip = "有新版本，点击升级",
        Click = "upd",
    };

    /// <summary>仓库检查共用入口：启动预检（Pump +10s，force=false）/ MC_CHK 手动"检查更新"
    /// （force=true；MC_REPO_GET{force} v3 起面板不再发送，保留兼容）。
    /// 节流（裁定 2/D6）：fetch 在跑→只推现状；force=false（启动预检）15 分钟缓存内推缓存
    ///（=头 10s 内手动查过则不重复 fetch）；手动 60 秒冷却内推数据+toast"刚检查过"（全失败轮
    /// 豁免可立即重试，必修 8）；否则起一轮后台 fetch（12 仓顺序，匿名限额预算内）。</summary>
    private static void HandleRepoGet(bool force)
    {
        if (_repoFetching) { PushRepoData(); return; }
        if (!force && SuiteRoster.AutoCheckInCooldown)
        {
            if (HydrateRepoFromCache())
                PushRender(BuildSnapshot().ToJson());
            PushRepoData();
            return;
        }
        if (_repoRows != null)
        {
            var age = NowMs - _repoLastCheck;
            if (age < 0) age = 0;
            if (!force && age < RepoCacheMs) { PushRepoData(); return; }
            if (force && age < RepoCooldownMs)
            {
                // 终审必修 8：全部失败时"点击重试"不受 60 秒冷却限制（失败轮不构成有效检查）
                if (!RepoAllFailed())
                {
                    PushRepoData();
                    McToast("检查太频繁", "err", "等 1 分钟再点");
                    return;
                }
            }
        }
        StartRepoFetch(force); // force=手动（MC_CHK）→ manual=true；预检 HandleRepoGet(false) → false
    }

    private static bool HydrateRepoFromCache()
    {
        if (_repoRows != null || !SuiteRoster.Ready) return false;
        RebuildRepoRows();
        _repoLastCheck = SuiteRoster.LastCheckAt;
        _repoFetchError = null;
        var mins = Math.Max(0, (NowMs - SuiteRoster.LastCheckAt) / 60000);
        Log($"repo 启动检查静默跳过（距上次检查 {mins} 分钟 < 6 小时），使用本地缓存 {SuiteRoster.Entries.Count} 行");
        return true;
    }

    /// <summary>最近一轮是否全失败（12 行 Remote 皆 null 或 fetch 异常）——入口卡重试判定（必修 8）。</summary>
    private static bool RepoAllFailed()
    {
        if (_repoFetchError != null) return true;
        if (_repoRows == null || _repoRows.Count == 0) return false;
        foreach (var r in _repoRows)
            if (!string.IsNullOrEmpty(r.Remote)) return false;
        return true;
    }

    /// <summary>起一轮后台 fetch：游戏基线主线程先取好（文件通道，结果缓存），
    /// _repoFetching 置位即推 checking 快照（fetch 期间 _repoRows 保持旧值，后台只拉取不建行，
    /// 收割时主线程按当前名单建行整体替换——零跨线程行读写）。异常路径经 Kind 5 收尾复位检查锁（T8 遗留修①）。
    /// v2.4.0 名单驱动（COS-only）：后台 1 次 FetchSuite 拉桶根 suite.json（Entries 随队列回主线程
    /// Apply）；失败轮名单缓存不动、标 FetchFailed（"使用上次结果"）。v2.2.0：manual=手动检查轮
    /// （收割后推 MC_UPDATES_READY 可用更新列表）；预检传 false。</summary>
    private static void StartRepoFetch(bool manual)
    {
        _ = GameVersion.ReadCached() ?? GameVersion.ReadLocal(); // 文件通道线程无关，结果缓存
        _repoFetching = true;
        PushRepoData();
        System.Threading.Tasks.Task.Run(async () =>
        {
            try
            {
                var suite = await RepoClient.FetchSuite(manual); // 启动预检走指纹省流量；手动「检查更新」强制全量重拉
                // 未变轮（指纹一致，没下载名单）按成功轮收尾，只是不 Apply；失败轮才走缓存名单兜底
                var failed = suite.Suite == null && !suite.Unchanged; // CosBase 未配/网络/解析/零行（warn 已留 RepoClient）
                var entries = failed ? null : suite.Suite; // 失败轮不动缓存（收割侧只对成功轮 Apply）
                // 失败兜底 = SuiteRoster 缓存名单（无缓存=空表）；行/Infos 由收割侧按当前名单重建
                // （成功=新名单，失败=缓存名单，同一 BuildRows 纯函数）。
                if (failed) Log("repo fetch: 失败（status=" + suite.Status + "），缓存名单 " + SuiteRoster.Entries.Count + " 行兜底");
                else if (suite.Unchanged) Log("repo fetch: 名单未变（指纹一致，未下载）");
                else Log("repo fetch: 名单 " + entries.Count + " 行");
                RepoQueue.Enqueue(new RepoUi { Kind = 1, Entries = entries, PreviewKeyHash = suite.PreviewKeyHash, Md5 = suite.Md5, RawBytes = suite.RawBytes, FetchFailed = failed, Manual = manual, Unchanged = suite.Unchanged });
            }
            catch (Exception e) // T8 遗留修①：异常也收尾——Kind 5 回主线程复位 _repoFetching（防永久"检查中"）
            {
                Log("warn repo fetch 异常: " + e.Message);
                RepoQueue.Enqueue(new RepoUi { Kind = 5, Err = e.GetType().Name + ": " + e.Message });
            }
        });
    }

    /// <summary>预览切换（MC_PREVIEW_SET {on, key?}，v2.5.0）：写 cfg → 名单就地重建生效行
    /// （不重新拉取）→ 同拍推新快照与仓库数据；版本台账缓存清空（可见版本集变了）。
    /// 切到 preview 要过秘钥门槛（整套件一把秘钥）：带了秘钥看秘钥，没带看本机记住的哈希（首次通过后保存在 cfg）；
    /// 过不了就只回 <c>MC_PREVIEW_RESULT {ok:false, reason}</c>（wrong = 秘钥不对；none = 名单里没配哈希，作者没开放
    /// 预览），不切换、不 toast。带秘钥通过 = 首次输入，记住它的哈希，之后切换不再问（线上哈希变了才需要重输）。
    /// 切回 release 不用秘钥；但还装着预览版本的 mod 时拒绝（<c>reason:"previewInstalled"</c> + <c>mods[]</c>）。</summary>
    private static void HandlePreviewSet(bool on, string key)
    {
        if (on && !PreviewChannel.Enabled && !PreviewChannel.KeyOk(key))
        {
            PushEvent("{\"type\":\"MC_PREVIEW_RESULT\",\"ok\":false,\"reason\":"
                + JsonW.Str(string.IsNullOrEmpty(SuiteRoster.PreviewKeyHash) ? "none" : "wrong") + "}");
            return;
        }
        if (on && !PreviewChannel.Enabled && !string.IsNullOrEmpty(key)) PreviewChannel.SaveKey(key.Trim());
        if (PreviewChannel.Enabled == on)
        {
            PushRender(BuildSnapshot().ToJson()); // 已是目标状态：仍回一帧快照，面板的「切换中」等待以此结束
            return;
        }
        if (!on)
        {
            // 切回正式版前：还装着预览版本的 mod 必须先处理掉（装回正式版或卸载），否则拒绝——纯预览版 mod
            // 留在正式版下会从套件列表消失、落进第三方分组。只看已加载插件（版本取自插件自身），
            // 不看待生效的安装/卸载：卸载后重启一次文件真删掉了自然能切。
            var installed = PreviewModsInstalled();
            if (installed.Count > 0)
            {
                var ev = new StringBuilder(256);
                ev.Append("{\"type\":\"MC_PREVIEW_RESULT\",\"ok\":false,\"reason\":\"previewInstalled\",\"mods\":[");
                for (var i = 0; i < installed.Count; i++)
                {
                    if (i > 0) ev.Append(',');
                    ev.Append(JsonW.Str(installed[i]));
                }
                PushEvent(ev.Append("]}").ToString());
                return;
            }
        }
        PreviewChannel.Set(on);
        VersionCatalog.Clear();
        SuiteRoster.SetPreview(on);
        RebuildRepoRows();
        McToast(on ? "已切换到预览版" : "已切回正式版", "info",
            on ? "列表里带 preview 标记的是预览版" : "列表只显示正式版");
        PushRender(BuildSnapshot().ToJson());
        PushRepoData();
    }

    /// <summary>当前已加载、且已装版本在名单里标为预览版的 mod（"名字 vX.Y.Z"）——切回正式版前必须清空。
    /// 版本取自插件自身，阶段查名单原样行（<see cref="SuiteRoster.TryGetStage"/>，名单里查不到的版本不算）。</summary>
    private static List<string> PreviewModsInstalled()
    {
        var list = new List<string>();
        var local = RepoDecision.CaptureLocalVersions();
        foreach (var e in SuiteRoster.Entries)
        {
            var guid = SuiteRoster.GuidOf(e);
            if (!local.TryGetValue(guid, out var ver)) continue;
            if (!SuiteRoster.TryGetStage(guid, ver, out var stage) || stage != RepoClient.StagePreview) continue;
            list.Add(SuiteRoster.DisplayOf(e) + " v" + ver);
        }
        return list;
    }

    /// <summary>按当前生效名单重建仓库行与信息表（名单变化/预览开关切换后调用，主线程）。</summary>
    private static void RebuildRepoRows()
    {
        _repoRows = RepoDecision.Build(SuiteRoster.BuildRows(SuiteRoster.Entries, RepoDecision.CaptureLocalVersions()));
        _repoInfos.Clear();
        foreach (var e in SuiteRoster.Entries) _repoInfos[e.Mod] = e;
    }

    /// <summary>确认更新/安装（MC_UPD/MC_INST {repoKey}）。下载串行闸 _repoChain。
    /// v3：MC_UPDALL（全部更新）退役——批量入口随仓库页删除，逐仓确认（spec §5.3/D4）。</summary>
    private static void HandleRepoUpd(string repoKey)
    {
        if (_repoChain)
        {
            McToast("已有下载在进行", "info", "一次只处理一个，下完再点");
            return;
        }
        if (_repoFetching)
        {
            McToast("正在检查更新", "info", "查完就能更新");
            return;
        }
        if (_repoRows == null)
        {
            McToast("还没检查过更新", "info", "先点「检查更新」");
            return;
        }
        var pend = RepoPendingGuids();
        RepoRow row = null;
        foreach (var r in _repoRows)
            if (string.Equals(r.RepoKey, repoKey, StringComparison.OrdinalIgnoreCase)) { row = r; break; }
        if (row == null) { Log("repo upd 拒绝：未知仓键 " + repoKey); return; }
        if (row.Kind == "workshop" && WorkshopBridge.TryGet(row.Guid, out var wsCur) && wsCur.Source == "workshop")
        {
            McToast(row.Name + " 已在 Steam 创意工坊订阅", "info", "由 Steam 自动更新，无需本地重复安装");
            return;
        }
        if (!RepoActionable(row, pend, out var why))
        {
            McToast(row.Name + "：现在没有可做的", "info", why);
            return;
        }
        StartRepoChain(new List<RepoRow> { row });
    }

    /// <summary>批量更新所选（v2.2.0，MC_UPD_SELECTED {repos[]}——可用更新弹窗勾选确认入口）：
    /// 逐仓 RepoActionable 校验（不可动作仓 toast 原因跳过，不中断整批），空批拒绝；
    /// 串行链闸/下载链与单仓 MC_UPD 完全共用。</summary>
    private static void HandleRepoUpdSelected(List<string> repos)
    {
        if (repos == null || repos.Count == 0) return;
        if (_repoChain) { McToast("已有下载在进行", "info", "一次只处理一个，下完再点"); return; }
        if (_repoFetching) { McToast("正在检查更新", "info", "查完就能更新"); return; }
        if (_repoRows == null) { McToast("还没检查过更新", "info", "先点「检查更新」"); return; }
        var pend = RepoPendingGuids();
        var targets = new List<RepoRow>();
        foreach (var key in repos)
        {
            RepoRow row = null;
            foreach (var r in _repoRows)
                if (string.Equals(r.RepoKey, key, StringComparison.OrdinalIgnoreCase)) { row = r; break; }
            if (row == null) { Log("repo upd-sel 跳过：未知仓键 " + key); continue; }
            if (!RepoActionable(row, pend, out var why)) { McToast(row.Name + " 跳过", "info", why); continue; }
            targets.Add(row);
        }
        if (targets.Count == 0) { McToast("所选都没有可更新的", "info", "重新检查更新后再试"); return; }
        StartRepoChain(targets);
    }

    /// <summary>版本列表（spec 2026-11-21 §6，MC_VER_GET {repoKey}）：<see cref="VersionCatalog"/> 命中即回
    /// MC_VER_DATA（current 取 _repoRows 该仓 Local）；新格式名单行自带版本列表（v2.5.0，当前可见版本）
    /// ——直接入驻台账并回推，零请求；旧格式行才后台 <see cref="RepoClient.FetchVersionsEx"/>
    /// （versions.json 1 次直拉，线程纪律同 FetchSuite），Kind 6 回主线程 Put + 回推（失败 toast，不炸不重试）。</summary>
    private static void HandleVerGet(string repoKey)
    {
        if (string.IsNullOrEmpty(repoKey)) return;
        if (VersionCatalog.TryGet(repoKey, out var cached)) { PushVerData(repoKey, cached); return; }
        if (SuiteRoster.TryGetByRepo(repoKey, out var re) && re.Versions != null)
        {
            VersionCatalog.Put(repoKey, re.Versions);
            PushVerData(repoKey, re.Versions);
            return;
        }
        System.Threading.Tasks.Task.Run(async () =>
        {
            try
            {
                var pub = await RepoClient.FetchVersionsEx(repoKey); // 内部全 catch，失败=Status 0
                RepoQueue.Enqueue(pub.Status == 200
                    ? new RepoUi { Kind = 6, RepoKey = repoKey, Versions = pub.Versions }
                    : new RepoUi { Kind = 6, RepoKey = repoKey });
            }
            catch (Exception e) // 理论不可达（FetchVersionsEx 不抛）；兜底防任务孤儿（面板重开可重试）
            {
                Log("warn fetch versions 异常: " + repoKey + " " + e.GetType().Name + ": " + e.Message);
                RepoQueue.Enqueue(new RepoUi { Kind = 6, RepoKey = repoKey });
            }
        });
    }

    /// <summary>显式版本安装/回退（spec 2026-11-21 §6，MC_UPD_VER {repoKey, version}）：面板自身
    /// 先拒（面板无入口，探针/直发同拒——repoKey 推导 GUID 比对）；台账缓存
    /// 必须命中（面板打开时拉的表——未命中/查无该版本=会话内无数据，同步拒"版本列表过期，
    /// 重新打开"）；行取 _repoRows（行不在=没检查过更新，dll/guid 就绪才有得装）；只过
    /// <see cref="RepoBlocked"/>（待生效/链闸）——显式版本允许降级/同版重装（方向闸不参与，
    /// 与常规更新路径唯一差别）；job 用 <see cref="VersionCatalog.ToUpdateInfo"/> 构造
    /// （AssetUrl=桶内 zip 直连，COS 唯一来源），<see cref="StartRepoChainJobs"/> 复用整条下载链。</summary>
    private static void HandleUpdVer(string repoKey, string version)
    {
        // spec §6：面板自身不提供版本选择（只能更新到最新版）——事件带 repoKey，按命名约定
        // 推导 GUID 比对（"ModCenter" → com.local.survivallog.modcenter），链路启动前先拒。
        if (!string.IsNullOrEmpty(repoKey)
            && string.Equals(RepoDecision.GuidOf(repoKey), ModCenterPlugin.Guid, StringComparison.OrdinalIgnoreCase))
        {
            Log("upd-ver 拒绝：面板自身");
            McToast("面板自身不提供版本选择", "err", "只能更新到最新版本");
            return;
        }
        if (!VersionCatalog.TryGet(repoKey, out var versions))
        {
            McToast("版本列表过期了", "info", "重新打开版本列表再选");
            return;
        }
        VersionInfo ver = null;
        if (!string.IsNullOrEmpty(version))
            foreach (var v in versions)
                if (string.Equals(v.Version, version, StringComparison.OrdinalIgnoreCase)) { ver = v; break; }
        if (ver == null) { McToast("版本列表过期了", "info", "重新打开版本列表再选"); return; }
        if (_repoRows == null) { McToast("还没检查过更新", "info", "先点「检查更新」"); return; }
        RepoRow row = null;
        foreach (var r in _repoRows)
            if (string.Equals(r.RepoKey, repoKey, StringComparison.OrdinalIgnoreCase)) { row = r; break; }
        if (row == null) { Log("repo upd-ver 拒绝：未知仓键 " + repoKey); McToast("没找到 " + repoKey, "info", "先点「检查更新」"); return; }
        if (!RepoBlocked(row, RepoPendingGuids(), out var why))
        {
            McToast(row.Name + " 现在不能装", "info", why);
            return;
        }
        StartRepoChainJobs(new List<(RepoRow row, RepoClient.UpdateInfo info)>
        {
            (row, VersionCatalog.ToUpdateInfo(repoKey, ver)),
        });
    }

    /// <summary>下载链启动（常规单仓/批量共用，v2.2.0 从 HandleRepoUpd 抽出）：按 _repoInfos 组 jobs
    /// 后委托 <see cref="StartRepoChainJobs"/>。</summary>
    private static void StartRepoChain(List<RepoRow> targets)
    {
        var jobs = new List<(RepoRow row, RepoClient.UpdateInfo info)>();
        foreach (var t in targets) jobs.Add((t, _repoInfos[t.RepoKey]));
        StartRepoChainJobs(jobs);
    }

    /// <summary>下载链启动本体（常规 MC_UPD/批量与显式版本 MC_UPD_VER 共用，spec 2026-11-21 §6）：
    /// 闸置位 + 卸载竞态闸（必修 1，_chainGuids 在此统一收录）+ 后台串行链（RunRepoChainAsync：
    /// 下载/MD5/解包/pending 写入全复用）。显式版本路径的 info 由 VersionCatalog.ToUpdateInfo
    /// 构造（不走 _repoInfos），下载/校验照用 job 的 AssetUrl/Md5。</summary>
    private static void StartRepoChainJobs(List<(RepoRow row, RepoClient.UpdateInfo info)> jobs)
    {
        _repoChain = true;
        _chainGuids.Clear();
        foreach (var t in jobs)
            if (!string.IsNullOrEmpty(t.row.Guid)) _chainGuids.Add(t.row.Guid); // 卸载竞态闸（必修 1）
        Log("repo 下载链启动: " + string.Join(", ", jobs.ConvertAll(j => j.row.RepoKey + " " + j.row.Local + "→" + j.info.Version)));
        System.Threading.Tasks.Task.Run(() => RunRepoChainAsync(jobs));
    }

    /// <summary>行阻塞判定（spec 2026-11-21 §6 从 RepoActionable 拆出，只查"动不了"硬闸）：
    /// 链闸（_repoChain 串行——常规入口已前置自查，对本路径恒空过）+ 待生效意图（install/
    /// replace/delete，pend 集含卸载）。显式版本路径只过本闸（降级/同版重装合法）。</summary>
    private static bool RepoBlocked(RepoRow r, HashSet<string> pend, out string why)
    {
        why = null;
        if (_repoChain) { why = "已有下载在进行，一次只处理一个，下完再点"; return false; }
        if (pend.Contains(r.Guid.ToLowerInvariant())) { why = "它已有排队中的操作，重启游戏后应用"; return false; }
        return true;
    }

    /// <summary>行可动作判定：fetch 成功（Remote/信息在）且无待生效意图，且 tag 方向成立——
    /// v4.1 作者拍板：只做 release tag 版本比较，本地比 tag 高（超前构建）一律拒，杜绝变相
    /// 降级入口；v2.2.0 gamekb 门退役：同版本也拒（旧"更新到同版本"是 ⚠橙 行修复路径，
    /// 该行不复存在，同版本覆盖 = 同 zip 反复下载，无意义）。链闸/待生效硬闸见
    /// <see cref="RepoBlocked"/>（常规入口调用前已自查 _repoChain，行为不变）。</summary>
    private static bool RepoActionable(RepoRow r, HashSet<string> pend, out string why)
    {
        if (!RepoBlocked(r, pend, out why)) return false;
        if (string.IsNullOrEmpty(r.Remote)) { why = "上次没查到它的版本，先重新检查更新"; return false; }
        if (!_repoInfos.ContainsKey(r.RepoKey)) { why = "版本信息过期了，先重新检查更新"; return false; }
        if (r.Local != null
            && RepoDecision.CompareVersions(r.Local, r.Remote) is >= 0)
        {
            why = "本地版本不低于仓库，不用动";
            return false;
        }
        return true;
    }

    /// <summary>下载链（后台，串行）：下载（进度 250ms/1% 节流入队）→ zip MD5 对 update.json（失败
    /// 清 staging 不写 pending，裁定 3）→ 解包 BepInEx/plugins/*.dll 暂存（zip 随即清理）→
    /// kind3 回主线程 PendingWriter.AddUpdate。单仓失败不阻断后续仓（各自报错）。</summary>
    private static async System.Threading.Tasks.Task RunRepoChainAsync(List<(RepoRow row, RepoClient.UpdateInfo info)> jobs)
    {
        try
        {
            foreach (var (row, info) in jobs)
            {
                string zipPath = null;
                string stagedDll = null; // T8 遗留修②：链中途失败连已解包暂存 dll 一并清理（不留半成品/孤儿暂存）
                try
                {
                    RepoQueue.Enqueue(new RepoUi { Kind = 2, RepoKey = row.RepoKey, Pct = 0, Stage = "down" });
                    long lastPush = 0;
                    var lastPct = -1;
                    zipPath = await RepoClient.DownloadAsset(info, (done, total) =>
                    {
                        if (total <= 0) return; // 服务器未报 Content-Length：不推百分比（面板显示"下载中…"）
                        var pct = (int)(done * 100 / total);
                        var now = Environment.TickCount64;
                        if (pct == lastPct || (pct < 100 && now - lastPush < 250)) return;
                        lastPush = now; lastPct = pct;
                        RepoQueue.Enqueue(new RepoUi { Kind = 2, RepoKey = row.RepoKey, Pct = pct, Stage = "down" });
                    });
                    RepoQueue.Enqueue(new RepoUi { Kind = 2, RepoKey = row.RepoKey, Pct = 100, Stage = "check" });
                    var md5 = RepoClient.Md5Of(zipPath);
                    if (!string.Equals(md5, info.Md5, StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException($"MD5 校验失败（期望 {info.Md5} 实得 {md5}），暂存已清理");
                    RepoQueue.Enqueue(new RepoUi { Kind = 2, RepoKey = row.RepoKey, Pct = 100, Stage = "unzip" });
                    if (string.Equals(row.Kind, "workshop", StringComparison.OrdinalIgnoreCase))
                    {
                        if (!ZipHasModJson(zipPath))
                            throw new InvalidDataException("zip 内未找到 mod.json（官方创意工坊包结构异常）");
                        stagedDll = zipPath;
                        zipPath = null;
                        RepoQueue.Enqueue(new RepoUi { Kind = 2, RepoKey = row.RepoKey, Pct = 100, Stage = "write" });
                        RepoQueue.Enqueue(new RepoUi { Kind = 3, RepoKey = row.RepoKey, Ok = true, Row = row, Info = info, Staged = stagedDll });
                        stagedDll = null;
                    }
                    else
                    {
                        var dll = ExtractPluginDll(zipPath);
                        if (dll == null) throw new InvalidDataException("zip 内未找到 BepInEx/plugins/*.dll（打包布局异常）");
                        stagedDll = dll;
                        try { System.IO.File.Delete(zipPath); } catch { } // dll 已暂存，zip 即刻清理
                        zipPath = null;
                        RepoQueue.Enqueue(new RepoUi { Kind = 2, RepoKey = row.RepoKey, Pct = 100, Stage = "write" });
                        RepoQueue.Enqueue(new RepoUi { Kind = 3, RepoKey = row.RepoKey, Ok = true, Row = row, Info = info, Staged = dll });
                        stagedDll = null; // 已交主线程 AddUpdate 消费（写清单成功后暂存留存=清理器执行语义）
                    }
                }
                catch (Exception e)
                {
                    if (zipPath != null) { try { System.IO.File.Delete(zipPath); } catch { } } // 失败清 staging
                    if (stagedDll != null) { try { System.IO.File.Delete(stagedDll); } catch { } } // T8 遗留修②
                    RepoQueue.Enqueue(new RepoUi { Kind = 3, RepoKey = row.RepoKey, Ok = false, Err = e.Message });
                }
            }
        }
        finally { RepoQueue.Enqueue(new RepoUi { Kind = 4 }); }
    }

    /// <summary>解包 zip 内套件 dll（release.ps1 布局：BepInEx/plugins/SurvivalLog.&lt;mod&gt;.dll
    /// + BepInEx/config/ + README）→ 落 staging 同名暂存（覆盖旧残留）。未找到返回 null。</summary>
    private static string ExtractPluginDll(string zipPath)
    {
        using var zip = System.IO.Compression.ZipFile.OpenRead(zipPath);
        foreach (var e in zip.Entries)
        {
            var n = (e.FullName ?? "").Replace('\\', '/');
            if (n.Length == 0 || !n.EndsWith(".dll", StringComparison.OrdinalIgnoreCase)) continue;
            var lower = n.ToLowerInvariant();
            const string prefix = "bepinex/plugins/";
            if (!lower.StartsWith(prefix, StringComparison.Ordinal)) continue;
            if (lower.IndexOf('/', prefix.Length) != -1) continue; // 只取 plugins 直下（防子目录夹带）
            var dest = Path.Combine(McPending.StagingDir, n.Substring(prefix.Length));
            // 流式解出（不用 ExtractToFile 扩展——它住在 System.IO.Compression.FileSystem，
            // 游戏运行时在場性未实证；ZipArchive/Open 为 System.IO.Compression 本体，net6 内置）。
            // T8 遗留修②（T9 落地）：解包中途异常把半写 dest 一并删除再抛（不留残缺 dll 冒充暂存）。
            using (var src = e.Open())
            using (var dst = new FileStream(dest, FileMode.Create, FileAccess.Write, FileShare.None, 65536))
            {
                try { src.CopyTo(dst); }
                catch { try { System.IO.File.Delete(dest); } catch { } throw; }
            }
            return dest;
        }
        return null;
    }

    /// <summary>校验官方创意工坊 zip 是否包含根级或单层目录内的 mod.json（不解压，只读目录表）。</summary>
    private static bool ZipHasModJson(string zipPath)
    {
        using var zip = System.IO.Compression.ZipFile.OpenRead(zipPath);
        foreach (var e in zip.Entries)
        {
            var n = (e.FullName ?? "").Replace('\\', '/').TrimStart('/');
            if (string.Equals(n, "mod.json", StringComparison.OrdinalIgnoreCase)) return true;
            var slash = n.IndexOf('/');
            if (slash > 0 && string.Equals(n.Substring(slash + 1), "mod.json", StringComparison.OrdinalIgnoreCase))
                return true;
        }
        return false;
    }

    /// <summary>后台队列收割（Pump 主线程）：fetch 完成=换快照+推数据+侧栏徽标快照；
    /// 进度=推 MC_DL；单仓成功=主线程 AddUpdate+快照刷新（可动作徽标消失/底条出现该项）；失败=MC_DL err+toast；
    /// 链收尾=释放串行闸+推数据。</summary>
    private static void RepoHarvest(RepoUi ui)
    {
        switch (ui.Kind)
        {
            case 1:
                // v2.4.0：成功轮先整体替换名单缓存（Apply 落 suite-cache.json）；
                // 失败轮（FetchFailed）传 null 不覆盖——保留旧缓存等下次成功。
                // 指纹未变轮（Unchanged）名单没动，同样不 Apply——全量计时不该被它续上。
                if (!ui.FetchFailed)
                {
                    if (!ui.Unchanged)
                    {
                        SuiteRoster.Apply(ui.Entries, ui.PreviewKeyHash, ui.Md5, ui.RawBytes);
                        VersionCatalog.Clear(); // 名单换新：新格式行的版本列表随之变化，台账按需重建
                    }
                    else
                    {
                        SuiteRoster.MarkChecked();
                    }
                }
                ui.Rows = RepoDecision.Build(SuiteRoster.BuildRows(SuiteRoster.Entries, RepoDecision.CaptureLocalVersions()));
                ui.Infos = new Dictionary<string, RepoClient.UpdateInfo>(StringComparer.Ordinal);
                foreach (var e in SuiteRoster.Entries) ui.Infos[e.Mod] = e;
                _repoRows = ui.Rows;
                _repoInfos.Clear();
                foreach (var kv in ui.Infos) _repoInfos[kv.Key] = kv.Value;
                _repoLastCheck = NowMs;
                _repoFetching = false;
                _repoFetchError = ui.FetchFailed ? "检查失败，使用上次结果" : null; // 失败轮入口卡可重试（必修 8 语义）
                if (ui.FetchFailed) McToast("检查失败", "err", "使用上次结果");
                PushRender(BuildSnapshot().ToJson()); // 侧栏 ↑黄 徽标（快照协议承载；v2.2.0 ⚠橙 随 gamekb 门退役）
                PushRepoData();
                // v2.2.0：手动检查完成且有可更新行 → 推可用更新列表（面板弹勾选弹窗）。
                // 仅 Update 态且无 pending 意图（Install 归安装确认弹窗、待重启行放着只会误导）；
                // 预检轮不推（只标行，现状不变）——弹窗被关/面板未开事件被 PushJs 丢弃可接受，
                // 再入口 = 仓库页「检查更新」60s 冷却重查。下载链进行中不推（终审判定：弹窗会
                // 顶掉进度弹窗，勾选也会被链闸弹回——检查数据本身照常生效，只让位弹窗）。
                // v2.4.0：失败轮（用上次结果）不推。
                if (ui.Manual && !ui.FetchFailed && !_repoChain)
                {
                    var pend = RepoPendingGuids();
                    var wsSnap = WorkshopBridge.Scan();
                    var upd = new UpdatesReady();
                    foreach (var r in ui.Rows)
                    {
                        if (r.Kind == "workshop" && wsSnap.TryGetValue(r.Guid, out var we) && we.Source == "workshop")
                            continue; // Steam 订阅版由 Steam 自动更新，不进批量更新弹窗
                        if (r.State == RepoState.Update && !pend.Contains(r.Guid.ToLowerInvariant())
                            && ui.Infos.ContainsKey(r.RepoKey))
                            upd.Rows.Add(new RepoRowInfo
                            {
                                Name = r.Name, Status = r.Status, Local = r.Local, Remote = r.Remote,
                                RepoKey = r.RepoKey, Guid = r.Guid,
                                Kind = r.Kind == "workshop" ? "ws" : null,
                                Folder = r.Folder, WorkshopItem = r.WorkshopItem,
                                Notes = ui.Infos[r.RepoKey].Notes,
                                Stage = r.Stage,
                            });
                    }
                    if (upd.Rows.Count > 0) PushEvent(upd.ToJson());
                }
                break;
            case 2:
                _dlKey = ui.RepoKey; _dlPct = ui.Pct; _dlStage = ui.Stage;
                PushEvent("{\"type\":\"MC_DL\",\"repoKey\":" + JsonW.Str(ui.RepoKey)
                    + ",\"pct\":" + ui.Pct.ToString(CultureInfo.InvariantCulture)
                    + ",\"stage\":" + JsonW.Str(ui.Stage) + "}");
                break;
            case 3:
                if (ui.Ok)
                {
                    var name = ui.Row.Name;
                    var to = ui.Row.Stage == "preview" ? ui.Info.Version + "（preview）" : ui.Info.Version;
                    try
                    {
                        // 终审必修 1：写 op 前复查 delete 意图（下载期间用户卸载同一 mod 的
                        // 兜底——HandleUninstDo 已拒绝在链仓，但卸载可能先于链尾落盘；命中则
                        // 丢弃本次下载并清暂存，绝不把 replace 追加在 delete 之后（D2 复活）。
                        RefreshPending(true); // 磁盘意图为准（卸载路径即时落盘）
                        var isWs = string.Equals(ui.Row.Kind, "workshop", StringComparison.OrdinalIgnoreCase);
                        var hasDel = isWs ? HasDeleteDirIntentFor(ui.Row.Folder) : HasDeleteIntentFor(ui.Row.Dll);
                        if (hasDel)
                        {
                            try { System.IO.File.Delete(ui.Staged); } catch { }
                            Log("repo 下载丢弃：检测到卸载意图 " + ui.Row.RepoKey + "（暂存已清理）");
                            PushEvent("{\"type\":\"MC_DL\",\"repoKey\":" + JsonW.Str(ui.RepoKey)
                                + ",\"pct\":100,\"stage\":\"err\",\"err\":"
                                + JsonW.Str("该 mod 已加入待生效卸载——本次下载已丢弃（暂存已清理）") + "}");
                            McToast(name + " 的更新已取消", "info", "你同时要卸载它，本次下载作废");
                            RefreshPending(true);
                            _pendSig = PendingSig();
                            PushPendingSummary();
                            PushRender(BuildSnapshot().ToJson());
                            PushRepoData();
                            break;
                        }
                        if (isWs) PendingWriter.AddInstallDir(ui.Row.Folder, ui.Staged, ui.Info.Md5);
                        else PendingWriter.AddUpdate(ui.Row, ui.Info, ui.Staged); // 主线程唯一写者
                        PushEvent("{\"type\":\"MC_DL\",\"repoKey\":" + JsonW.Str(ui.RepoKey)
                            + ",\"pct\":100,\"stage\":\"ok\"}");
                        McToast(name + " " + to + " 已就绪", "reboot", "重启游戏后自动换上新版");
                        RefreshPending(true);
                        _pendSig = PendingSig();
                        PushPendingSummary();
                        PushRender(BuildSnapshot().ToJson()); // 可动作徽标消失（裁定 3，底条出现该项）
                        PushRepoData();
                    }
                    catch (Exception e)
                    {
                        Log("warn AddUpdate 失败(" + ui.RepoKey + "): " + e.Message);
                        PushEvent("{\"type\":\"MC_DL\",\"repoKey\":" + JsonW.Str(ui.RepoKey)
                            + ",\"pct\":100,\"stage\":\"err\",\"err\":" + JsonW.Str("写入待生效清单失败：" + e.Message) + "}");
                    }
                }
                else
                {
                    PushEvent("{\"type\":\"MC_DL\",\"repoKey\":" + JsonW.Str(ui.RepoKey)
                        + ",\"pct\":100,\"stage\":\"err\",\"err\":" + JsonW.Str(ui.Err ?? "未知错误") + "}");
                    var v = ui.Row != null && !string.IsNullOrEmpty(ui.Row.Local) ? "更新" : "安装"; // v4：降级术语退役
                    McToast(v + "没成功", "err", (ui.Err ?? "不知道哪里出了问题") + "；什么都没改，稍后再试");
                }
                break;
            case 4:
                _repoChain = false;
                _chainGuids.Clear();
                _dlKey = null; _dlPct = 0; _dlStage = null;
                PushRepoData();
                break;
            case 5: // T8 遗留修①（T9 落地）：fetch 后台异常收尾——复位检查锁（旧 _repoRows 保留自愈），推数据+toast
                _repoFetching = false;
                _repoFetchError = ui.Err ?? "未知异常"; // 入口卡"检查失败（点击重试）"（必修 8）
                PushRepoData();
                McToast("检查失败", "err", (ui.Err ?? "网络或仓库问题") + "，稍后再试");
                break;
            case 6: // 版本台账后台拉取收割（spec 2026-11-21 §6，MC_VER_GET，仅旧格式名单行）：成功 Put 进会话缓存
                //（面板下次打开即缓存命中）+ 回推 MC_VER_DATA；失败只 toast（面板重开版本列表可重试），不炸不重试
                if (ui.Versions != null)
                {
                    VersionCatalog.Put(ui.RepoKey, ui.Versions);
                    PushVerData(ui.RepoKey, ui.Versions);
                }
                else McToast("版本列表没拿到", "err", "网络或仓库问题，稍后再试");
                break;
        }
    }

    /// <summary>推 MC_REPO_DATA（__mcEvent 通道）：rows（含 pending 意图标记）+ lastCheck + checking
    /// + 当前下载链状态（面板重开恢复行内/弹窗进度态）。</summary>
    private static void PushRepoData()
    {
        var d = new RepoData
        {
            LastCheck = _repoLastCheck,
            Checking = _repoFetching,
            Mirror = string.IsNullOrEmpty(ModCenterPlugin.NetworkMirrorPrefix?.Value) ? "直连" : "镜像",
        };
        var updCount = 0;
        if (_repoRows != null)
        {
            RefreshPending(false); // mtime 未变零开销；变了才有新意图
            var pend = RepoPendingGuids();
            var wsSnap = WorkshopBridge.Scan();
            foreach (var r in _repoRows)
            {
                string wsSrc = null;
                if (r.Kind == "workshop")
                    wsSrc = wsSnap.TryGetValue(r.Guid, out var we) ? we.Source : (WorkshopBridge.HasLocalFolder(r.Folder) ? "local" : "none");
                var isPend = pend.Contains(r.Guid.ToLowerInvariant());
                if (r.State == RepoState.Update && !string.IsNullOrEmpty(r.Remote) && !isPend && wsSrc != "workshop")
                    updCount++;
                d.Rows.Add(new RepoRowInfo
                {
                    Name = r.Name, Status = r.Status, Local = r.Local, Remote = r.Remote,
                    Why = r.Why, RepoKey = r.RepoKey, Guid = r.Guid, Gamekb = r.Gamekb,
                    VerNote = r.VerNote, Kbw = r.Kbw, KbWhy = r.KbWhy,
                    Pending = isPend,
                    HttpStatus = r.HttpStatus, // T16/D：403 限流行内专门提示
                    Notes = _repoInfos.TryGetValue(r.RepoKey, out var ni) ? ni.Notes : null, // v2.2.0：远端发版说明（旧源无 = null）
                    Stage = r.Stage,
                    Kind = r.Kind == "workshop" ? "ws" : null,
                    Folder = r.Folder,
                    WorkshopItem = r.WorkshopItem,
                    WsSource = wsSrc,
                });
            }
            // 终审必修 8：全失败（12 行 Remote 皆 null）或 fetch 异常 → 入口卡"检查失败（点击重试）"；
            // 行级"检查失败"由 Remote=null 渲染，不受影响。
            var allRemoteNull = d.Rows.Count > 0;
            foreach (var r in d.Rows)
                if (!string.IsNullOrEmpty(r.Remote)) { allRemoteNull = false; break; }
            d.FailAll = allRemoteNull;
        }
        MenuEntryInjector.SetUpdateCount(updCount);
        if (_repoFetchError != null) d.FailAll = true; // 首轮 fetch 异常（_repoRows 仍 null）也要暴露失败态
        if (_dlKey != null) { d.DlKey = _dlKey; d.DlPct = _dlPct; d.DlStage = _dlStage; }
        PushEvent(d.ToJson());
    }

    /// <summary>推 MC_VER_DATA（__mcEvent 通道，spec 2026-11-21 §6）：repoKey + current（_repoRows
    /// 该仓 Local，null=未安装——行不在/从未查过同为 null）+ versions（台账全集，发布侧最新在前；
    /// 预览 mod 的预览行排在前）。</summary>
    private static void PushVerData(string repoKey, List<VersionInfo> versions)
    {
        var d = new VerListData { RepoKey = repoKey };
        if (_repoRows != null)
            foreach (var r in _repoRows)
                if (string.Equals(r.RepoKey, repoKey, StringComparison.OrdinalIgnoreCase)) { d.Current = r.Local; break; }
        foreach (var v in versions)
            d.Versions.Add(new VerRowInfo { V = v.Version, Date = v.Date, Notes = v.Notes, Stage = v.Stage });
        PushEvent(d.ToJson());
    }

    /// <summary>该目标 dll 在 pending 里是否已有 delete 意图（必修 1 下载链尾兜底；
    /// dllRel = RepoRow.Dll——v2.4.0 目标路径统一走名单 dll 字段，不再由仓键推导）。</summary>
    private static bool HasDeleteIntentFor(string dllRel)
    {
        if (string.IsNullOrEmpty(dllRel)) return false;
        var target = NormOpRel(dllRel);
        foreach (var op in _pendOps)
            if (op.Type == McPending.TypeDelete
                && string.Equals(NormOpRel(op.Target), target, StringComparison.OrdinalIgnoreCase))
                return true;
        return false;
    }

    private static bool HasDeleteDirIntentFor(string folder)
    {
        if (string.IsNullOrEmpty(folder)) return false;
        var target = NormOpRel("mods/" + folder);
        foreach (var op in _pendOps)
            if (op.Type == McPending.TypeDeleteDir
                && string.Equals(NormOpRel(op.Target), target, StringComparison.OrdinalIgnoreCase))
                return true;
        return false;
    }

    // ============ 加载排序模式（v2 任务 9：MC_ORDER_GET / MC_ORDER_SAVE） ============

    /// <summary>可排序插件全集（GUID）：当前 Chainloader 插件去掉探针族（TpProbeNames——面板
    /// 不可见的开发探针，原型 MODS 同样不含），按 GUID 字母序（=默认加载序，原型注释定稿）。
    /// 套件 + ModCenter 自身 + 第三方全在内（含 Meta 未登记的第一方 mod——排序面对其可见）。</summary>
    private static List<string> OrderableGuids()
    {
        var list = new List<string>();
        foreach (var info in LoadedPlugins())
        {
            var md = info?.Metadata;
            if (md == null || string.IsNullOrEmpty(md.GUID)) continue;
            if (IsProbeName(md.Name)) continue;
            list.Add(md.GUID);
        }
        list.Sort(StringComparer.OrdinalIgnoreCase);
        return list;
    }

    private static List<BepInEx.PluginInfo> LoadedPlugins()
    {
        var list = new List<BepInEx.PluginInfo>();
        try
        {
            var plugins = IL2CPPChainloader.Instance?.Plugins;
            if (plugins != null) list.AddRange(plugins.Values);
        }
        catch { }
        return list;
    }

    private static bool IsProbeName(string name)
    {
        if (string.IsNullOrEmpty(name)) return false;
        foreach (var p in TpProbeNames)
            if (name.IndexOf(p, StringComparison.OrdinalIgnoreCase) >= 0) return true;
        return false;
    }

    /// <summary>order 是否等于默认序（条目集与序都同，大小写不敏感）——摘要档抑制判定用。</summary>
    private static bool OrderEqualsDefault(List<string> order)
    {
        var def = OrderableGuids();
        if (order.Count != def.Count) return false;
        for (var i = 0; i < order.Count; i++)
            if (!string.Equals(order[i], def[i], StringComparison.OrdinalIgnoreCase)) return false;
        return true;
    }

    /// <summary>终审必修 9：清理器披露文件（BepInEx\ModCenter\order_protected.txt，每靴覆盖；
    /// 每行 "&lt;guid&gt;\t&lt;被依赖guid&gt;"）。缺失/坏行静默跳过——永不因披露文件阻断排序面。</summary>
    private static string OrderProtectedPath =>
        Path.Combine(Paths.BepInExRootPath, "ModCenter", "order_protected.txt");

    private static List<(string G, string D)> ReadOrderProtected()
    {
        var list = new List<(string G, string D)>();
        try
        {
            if (!System.IO.File.Exists(OrderProtectedPath)) return list;
            foreach (var raw in System.IO.File.ReadAllLines(OrderProtectedPath))
            {
                var line = raw.Trim();
                if (line.Length == 0) continue;
                var ix = line.IndexOf('\t');
                if (ix <= 0) continue;
                var g = line.Substring(0, ix).Trim();
                var d = line.Substring(ix + 1).Trim();
                if (g.Length == 0 || d.Length == 0) continue;
                list.Add((g, d));
            }
        }
        catch (Exception e) { Log("warn order_protected.txt 读取失败: " + e.Message); }
        return list;
    }

    /// <summary>MC_ORDER_GET：推 MC_ORDER_DATA。guids=生效序（pending.order 命中项按序前置 +
    /// 其余按 GUID 字母序——与清理器 OrderReorder "命中前置、其余原相对序" 语义一致，链上基线
    /// 即字母序）；rows=同序显示元数据 {guid,name,ver}（name=Meta 中文名优先，ModCenter 自身给
    /// 面板名，其余插件自报名；ver=插件版本——快照 ModInfo 不带版本，行内版本列数据源）；
    /// def=默认序（面板"恢复默认"本地重排用，裁定 1：不另做协议）。</summary>
    private static void HandleOrderGet()
    {
        var def = OrderableGuids();
        RefreshPending(false);
        var effective = new List<string>(def.Count);
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var defSet = new HashSet<string>(def, StringComparer.OrdinalIgnoreCase);
        foreach (var g in _pendOrder) // 幽灵 GUID/重复项丢弃（清理器同语义）
            if (!string.IsNullOrEmpty(g) && seen.Add(g) && defSet.Contains(g)) effective.Add(g);
        foreach (var g in def)
            if (!seen.Contains(g)) effective.Add(g);

        var nameOf = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var e in SuiteRoster.Entries) // 名单行显示名（未安装行也进排序名单）
            if (e != null && !string.IsNullOrEmpty(e.Mod)) nameOf[SuiteRoster.GuidOf(e)] = SuiteRoster.DisplayOf(e);
        var plugins = LoadedPlugins();

        var sb = new StringBuilder(2048);
        sb.Append("{\"type\":\"MC_ORDER_DATA\",\"guids\":[");
        for (var i = 0; i < effective.Count; i++)
        {
            if (i > 0) sb.Append(',');
            sb.Append(JsonW.Str(effective[i]));
        }
        sb.Append("],\"rows\":[");
        for (var i = 0; i < effective.Count; i++)
        {
            if (i > 0) sb.Append(',');
            var g = effective[i];
            var name = ResolveOrderRowName(g, nameOf, plugins);
            var ver = string.Empty;
            foreach (var p in plugins)
                if (string.Equals(p?.Metadata?.GUID, g, StringComparison.OrdinalIgnoreCase))
                { try { ver = p.Metadata.Version?.ToString() ?? string.Empty; } catch { } break; }
            sb.Append("{\"guid\":").Append(JsonW.Str(g))
              .Append(",\"name\":").Append(JsonW.Str(name))
              .Append(",\"ver\":").Append(JsonW.Str(ver)).Append('}');
        }
        sb.Append("],\"def\":[");
        for (var i = 0; i < def.Count; i++)
        {
            if (i > 0) sb.Append(',');
            sb.Append(JsonW.Str(def[i]));
        }
        sb.Append(']');
        // 终审必修 9：清理器每靴写 order_protected.txt（<guid>\t<被依赖guid> 逐行）——排序视图
        // 披露"被硬依赖保护 N 项"。文件不在场=不输出（旧清理器/从未有 order）。
        var prot = ReadOrderProtected();
        if (prot.Count > 0)
        {
            sb.Append(",\"prot\":[");
            for (var i = 0; i < prot.Count; i++)
            {
                if (i > 0) sb.Append(',');
                sb.Append("{\"g\":").Append(JsonW.Str(prot[i].G))
                  .Append(",\"d\":").Append(JsonW.Str(prot[i].D)).Append('}');
            }
            sb.Append(']');
        }
        sb.Append('}');
        PushEvent(sb.ToString());
        Log("order data 推送: " + effective.Count + " 项（默认 " + def.Count + "，覆盖 "
            + _pendOrder.Count + " 条）");
    }

    private static string ResolveOrderRowName(string guid, Dictionary<string, string> metaNames,
        List<BepInEx.PluginInfo> plugins)
    {
        if (metaNames.TryGetValue(guid, out var n) && !string.IsNullOrEmpty(n)) return n; // 名单中文名
        if (string.Equals(guid, ModCenterPlugin.Guid, StringComparison.OrdinalIgnoreCase)) return Meta.SelfName;
        foreach (var p in plugins)
            if (string.Equals(p?.Metadata?.GUID, guid, StringComparison.OrdinalIgnoreCase)
                && !string.IsNullOrEmpty(p.Metadata?.Name)) return p.Metadata.Name;
        var ix = guid.LastIndexOf('.');
        return ix == -1 ? guid : guid.Substring(ix + 1); // GUID 尾段兜底
    }

    /// <summary>MC_ORDER_SAVE {guids[]}：校验（白名单=当前 Plugins 键；元素不重不漏=与可排序集
    /// 精确相等——探针族不入排序面故不在期望集）→ PendingWriter.SetOrder 整替（ops 原样保留）→
    /// 摘要即时推（order==默认序时摘要档自动缺席）→ MC_ORDER_OK；任何不符整单拒绝 MC_ORDER_FAIL。
    /// v2 任务 10（T9 带出②）：体内兜底 try/catch——任何异常也回 MC_ORDER_FAIL（否则面板
    /// ordSaving 在途永不复位，保存钮卡死）。</summary>
    private static void HandleOrderSave(JsonElement el)
    {
        try { HandleOrderSaveCore(el); }
        catch (Exception e)
        {
            Log("warn order save 异常: " + e.GetType().Name + ": " + e.Message);
            PushEvent("{\"type\":\"MC_ORDER_FAIL\",\"err\":" + JsonW.Str("内部异常：" + e.Message) + "}");
        }
    }

    private static void HandleOrderSaveCore(JsonElement el)
    {
        var guids = new List<string>();
        if (el.TryGetProperty("guids", out var arr) && arr.ValueKind == JsonValueKind.Array)
            foreach (var g in arr.EnumerateArray())
                if (g.ValueKind == JsonValueKind.String && !string.IsNullOrEmpty(g.GetString()))
                    guids.Add(g.GetString());

        var def = OrderableGuids();
        var defSet = new HashSet<string>(def, StringComparer.OrdinalIgnoreCase);
        string why = null;
        if (guids.Count == 0) why = "空顺序表";
        else if (guids.Count != def.Count)
            why = "条数不符（收 " + guids.Count.ToString(CultureInfo.InvariantCulture)
                  + " 项，期望 " + def.Count.ToString(CultureInfo.InvariantCulture) + "）";
        else
        {
            var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var g in guids)
            {
                if (!seen.Add(g)) { why = "重复项 " + g; break; }
                if (!defSet.Contains(g)) { why = "白名单外/未知插件 " + g; break; }
            }
        }
        if (why != null)
        {
            Log("order save 拒绝：" + why);
            PushEvent("{\"type\":\"MC_ORDER_FAIL\",\"err\":" + JsonW.Str(why) + "}");
            return;
        }
        PendingWriter.SetOrder(guids); // 主线程唯一写者；ops 原样保留（T6 契约）
        Log("order save：顺序覆盖整替 " + guids.Count.ToString(CultureInfo.InvariantCulture) + " 项"
            + (OrderEqualsDefault(guids) ? "（=默认序，等效无覆盖）" : ""));
        RefreshPending(true);
        _pendSig = PendingSig();
        PushPendingSummary();
        PushEvent("{\"type\":\"MC_ORDER_OK\"}");
    }

    // ============ 彻底卸载（v2 任务 10：MC_UNINST / MC_UNINST_DO） ============

    /// <summary>卸载明细（MC_UNINST_DATA / MC_UNINST_DO 共用构造）。</summary>
    private sealed class UninstInfo
    {
        public string Name;         // 显示名（Meta 中文名 / 插件自报名 / dll 名去扩展）
        public string DllBaseRel;   // plugins 目录相对名（DllDisabler 口径；null=解析失败）
        public bool DisabledTwin;   // plugins 下同名 .disabled 在场（residue/缺席行——一并列入删除）
        public string CfgRel;       // cfg 的 BepInEx 根相对路径（'/' 分隔）；null=无/不在场
        public bool Self;           // ModCenter 自身（面板 __self 行——弹窗特别文案分支）
        public bool Loaded;         // 在链上（marker 清除走 DllDisabler.Enable）
        public bool Tp;             // 第三方（有 [DisabledTp] marker 记录；Meta 套件无 marker 不建孤儿键）
        public bool Absent;         // 缺席行（dll 已是 .disabled 未加载——明细只列 .disabled，不列不存在的裸 dll）
        public string Note;         // 补充说明（缺席行 cfg 无法定位等）；null=无
    }

    /// <summary>guid → 卸载明细。四路由：①ModCenter 自身（特别文案分支）②Meta 套件③链上第三方
    /// （FindTp——探针/引导壳 MCShell 豁免不可达，防呆）④缺席行（guid=dll 相对名，DllDisabler.
    /// AbsentDisabled——dll 已禁用未加载）。cfg 真值源 = PluginInfo.Instance as BasePlugin →
    /// Config.ConfigFilePath（v1 §4.1③ 实证写法；T4 实证 cfg 按 GUID 命名，不自拼），不在场不列。</summary>
    private static UninstInfo BuildUninst(string guid)
    {
        if (string.IsNullOrEmpty(guid)) return null;

        // ① ModCenter 自身
        if (string.Equals(guid, ModCenterPlugin.Guid, StringComparison.OrdinalIgnoreCase))
        {
            var self = new UninstInfo { Name = Meta.SelfName, Self = true, Loaded = true };
            var info = PluginOfGuid(ModCenterPlugin.Guid);
            self.DllBaseRel = info != null ? DllDisabler.DllRelOf(info) : "SurvivalLog.ModCenter.dll";
            try
            {
                var p = ModCenterPlugin.Instance?.Config?.ConfigFilePath;
                if (!string.IsNullOrEmpty(p) && System.IO.File.Exists(p)) self.CfgRel = ToRootRel(p);
            }
            catch { }
            return self;
        }

        // ②③ Meta 套件 / 链上第三方（FindTp 已豁免探针与第一方；引导壳 MCShell 是 patcher 不在 Plugins，不可达）
        BepInEx.PluginInfo pi = null;
        var mm = Resolve(guid);
        if (mm != null) pi = PluginOfGuid(mm.Guid);
        if (pi == null) pi = FindTp(guid);
        if (pi != null)
        {
            var u = new UninstInfo
            {
                Name = mm != null ? mm.Name : (pi.Metadata?.Name ?? guid),
                DllBaseRel = DllDisabler.DllRelOf(pi),
                Loaded = true,
                Tp = mm == null, // 第三方才有 [DisabledTp] marker；Meta 套件不建孤儿键
            };
            if (u.DllBaseRel != null)
                u.DisabledTwin = System.IO.File.Exists(Path.Combine(Paths.PluginPath, u.DllBaseRel + ".disabled"));
            try
            {
                if (pi.Instance is BasePlugin bp && bp.Config != null
                    && !string.IsNullOrEmpty(bp.Config.ConfigFilePath)
                    && System.IO.File.Exists(bp.Config.ConfigFilePath))
                    u.CfgRel = ToRootRel(bp.Config.ConfigFilePath);
            }
            catch { }
            return u;
        }

        // ③' 套件行"已停用"（dll 已改名 .disabled、未加载）：名单行给出 dll 名与中文名，按缺席形态卸载
        if (mm != null && SuiteRoster.TryGetByGuid(mm.Guid, out var re))
        {
            var dn = DllNameOf(SuiteRoster.DllOf(re));
            if (System.IO.File.Exists(Path.Combine(Paths.PluginPath, dn + ".disabled")))
                return new UninstInfo
                {
                    Name = mm.Name,
                    DllBaseRel = dn,
                    DisabledTwin = true, // dll 现名即 .disabled
                    CfgRel = null,
                    Loaded = false,
                    Absent = true,
                    Note = "该 mod 已停用（dll 未加载），其 cfg（如有）不随本次卸载删除——如不需要请自行删除 "
                           + @"BepInEx\config 下对应 <GUID>.cfg。",
                };
        }

        // ④ 缺席行（dll 已禁用未加载；guid = dll 相对名）
        foreach (var rel in DllDisabler.AbsentDisabled())
            if (string.Equals(rel, guid, StringComparison.OrdinalIgnoreCase))
                return new UninstInfo
                {
                    Name = SuiteRoster.TryGetByDll(rel, out var re4) // 套件 mod 用名单中文名（与列表停用行一致）
                        ? SuiteRoster.DisplayOf(re4)
                        : rel.EndsWith(".dll", StringComparison.OrdinalIgnoreCase) ? rel.Substring(0, rel.Length - 4) : rel,
                    DllBaseRel = rel,
                    DisabledTwin = true, // 缺席行本义：dll 现名即 .disabled
                    CfgRel = null,
                    Loaded = false,
                    Tp = true,
                    Absent = true,
                    Note = "该 mod 已停用（dll 未加载），其 cfg（如有）无法自动定位——确认后请自行检查 "
                           + @"BepInEx\config 下对应 <GUID>.cfg。",
                };
        return null;
    }

    /// <summary>MC_UNINST {guid}：构造明细回 MC_UNINST_DATA {guid,name,self,files[],note?}
    /// （files=BepInEx 根相对'/'路径，面板渲染 BepInEx\ 前缀）。不在链上/解析失败→MC_TOAST 拒绝。</summary>
    private static void HandleUninst(string guid)
    {
        // 套件名单任务 10：面板自身不可卸载（面板内入口已退役，探针/直发同样拒绝）
        if (string.Equals(guid, ModCenterPlugin.Guid, StringComparison.OrdinalIgnoreCase))
        {
            Log("uninst 拒绝：面板自身");
            McToast("面板自身不能卸载", "err", @"想删除请手动删除 BepInEx\plugins\SurvivalLog.ModCenter.dll");
            return;
        }
        if (TryHandleWsUninst(guid, false)) return;
        var u = BuildUninst(guid);
        if (u == null || string.IsNullOrEmpty(u.DllBaseRel))
        {
            Log("uninst 拒绝：未知/不在链上 " + (guid ?? "?"));
            McToast("没法卸载它", "err", "找不到它的文件（详见 LogOutput）");
            return;
        }
        // 明细只列实际在场的目标：缺席行的裸 dll 已不存在（现名 .disabled），列它等于谎报——
        // 只列 .disabled；常规行列裸 dll（+ 同在场 .disabled 冗余件，如有）。
        var files = new List<string>();
        if (!u.Absent) files.Add(UninstDllOp(u));
        if (u.DisabledTwin) files.Add(UninstDllOp(u) + ".disabled");
        if (u.CfgRel != null) files.Add(u.CfgRel);
        var sb = new StringBuilder(256);
        sb.Append("{\"type\":\"MC_UNINST_DATA\",\"guid\":").Append(JsonW.Str(guid))
          .Append(",\"name\":").Append(JsonW.Str(u.Name))
          .Append(",\"self\":").Append(u.Self ? "true" : "false")
          .Append(",\"files\":[");
        for (var i = 0; i < files.Count; i++)
        {
            if (i > 0) sb.Append(',');
            sb.Append(JsonW.Str(files[i]));
        }
        sb.Append(']');
        if (u.Note != null) sb.Append(",\"note\":").Append(JsonW.Str(u.Note));
        sb.Append('}');
        PushEvent(sb.ToString());
        Log("uninst 明细: " + u.Name + " → " + string.Join(", ", files));
    }

    /// <summary>MC_UNINST_DO {guid}：确认卸载——PendingWriter.AddDelete(dll+cfg)（缺席行只写
    /// .disabled 一条——裸 dll 不存在）→ marker 处理（第三方在链上走 DllDisabler.Enable：dll 即将被删，反向改名
    /// 副作用无害、marker 留 false 即可；**缺席行不动 marker**（终审必修 2）；
    /// Meta 套件无 marker 不建孤儿键；Self 跳过）→ order 记录清掉该 guid（弹窗"排序记录"承诺）→
    /// FlushDirty（意图即时落盘，强杀免疫）→ 快照/摘要/仓库数据刷新（底条、仓库 pending 标记）。
    /// 防重：已有同目标 delete 意图→幂等跳过（toast 提示，不二次写）。
    /// 终审必修 1：该仓下载/更新链在跑 → 整单拒绝（toast），绝不与链尾 AddUpdate 竞争。</summary>
    private static void HandleUninstDo(string guid)
    {
        // 套件名单任务 10：面板自身不可卸载（与 HandleUninst 同拒，防绕过明细直接确认）
        if (string.Equals(guid, ModCenterPlugin.Guid, StringComparison.OrdinalIgnoreCase))
        {
            Log("uninst-do 拒绝：面板自身");
            McToast("面板自身不能卸载", "err", @"想删除请手动删除 BepInEx\plugins\SurvivalLog.ModCenter.dll");
            return;
        }
        if (TryHandleWsUninst(guid, true)) return;
        var u = BuildUninst(guid);
        if (u == null || string.IsNullOrEmpty(u.DllBaseRel))
        {
            Log("uninst-do 拒绝：未知/不在链上 " + (guid ?? "?"));
            McToast("没法卸载它", "err", "它不在运行列表里（详见 LogOutput）");
            return;
        }

        RefreshPending(true);

        // 终审必修 1：该 mod 的下载/更新链在跑 → 拒绝卸载（否则链尾 AddUpdate 会把新 dll
        // 追加在 delete 之后，清理器按序执行后新 dll 复活——违反 D2）。链尾另有 delete 复查兜底。
        var chainId = Resolve(guid)?.Guid ?? guid; // 短名路由归一
        if (_repoChain && _chainGuids.Contains(chainId))
        {
            Log("uninst-do 拒绝：下载链正在处理 " + guid);
            McToast("这个 mod 正在下载更新", "info", "等下载完成后再卸载（或先撤销待生效操作）");
            return;
        }

        var dllOp = UninstDllOp(u);
        var targets = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { NormOpRel(dllOp) };
        if (u.DisabledTwin) targets.Add(NormOpRel(dllOp + ".disabled"));
        if (u.CfgRel != null) targets.Add(NormOpRel(u.CfgRel));
        foreach (var op in _pendOps)
            if (op.Type == McPending.TypeDelete && targets.Contains(NormOpRel(op.Target)))
            {
                McToast(u.Name + " 已经在卸载队列里", "info", "重启游戏后彻底删除");
                return;
            }

        try
        {
            // 缺席行只有 .disabled 在场（裸 dll 不存在）——只写这一条，避免空转 op 在底部条
            // 里多报一项、与弹窗"将删除"清单不一致。
            if (u.Absent)
            {
                PendingWriter.AddDelete(dllOp + ".disabled", null);
            }
            else
            {
                PendingWriter.AddDelete(dllOp, u.CfgRel); // 主线程唯一写者（原子写）
                if (u.DisabledTwin) PendingWriter.AddDelete(dllOp + ".disabled", null);
            }
            // T16：卸载本体时清掉可能存在的自更新预置（避免"先自更新再卸载"的靴先装新件）
            if (u.Self) CleanupRunner.DeleteSelfUpdateFlag();
            if (u.Tp && u.Loaded) DllDisabler.Enable(u.DllBaseRel); // 在链上第三方：marker 清除（裁定路径）
            // 缺席行：**不动 marker**（终审必修 2）。marker=true + 裸 dll 不在场时清理器零动作；
            // 若在此清成 false，撤销卸载/删除失败后下一次启动会被翻译成 enable（.disabled 反向
            // 改名）→ 已卸载 mod 复活。卸载意图只由下面的 pending delete 承载。
            // 排序记录清理：pending.order 里该 guid 的条目一并移除（否则留幽灵引用；弹窗
            // "ModCenter 停用 / 排序记录（如有）"承诺的"排序记录"即此。清理器虽会丢幽灵，
            // 但记录本体不该残留）。
            if (_pendOrder.Count > 0
                && _pendOrder.Any(o => string.Equals(o, guid, StringComparison.OrdinalIgnoreCase)))
            {
                var kept = _pendOrder
                    .Where(o => !string.Equals(o, guid, StringComparison.OrdinalIgnoreCase)).ToList();
                PendingWriter.SetOrder(kept); // ops 原样保留，order 整替
                Log("uninst 排序记录移除: " + guid + "（order " + _pendOrder.Count + " → " + kept.Count + "）");
            }
            FlushDirty(); // marker 等 cfg 写入立即落盘（不留 3s 防抖窗口——确认即持久）
            Log("uninst " + u.Name + " → delete "
                + (u.Absent
                    ? dllOp + ".disabled"
                    : dllOp + (u.CfgRel != null ? " + " + u.CfgRel : "")
                      + (u.DisabledTwin ? " + " + dllOp + ".disabled" : "")));
            McToast("卸载已备好：" + u.Name, "reboot", "重启游戏后移除");
        }
        catch (Exception e)
        {
            Log("warn uninst-do 写入失败(" + u.Name + "): " + e.Message);
            McToast("卸载没成功", "err", e.Message + "（详见 LogOutput）");
        }
        RefreshPending(true);
        _pendSig = PendingSig();
        PushPendingSummary();
        PushRender(BuildSnapshot().ToJson()); // 行内 ⟳（cfg/dll 意图归属行）
        PushRepoData();                       // 仓库行 pending 标记（RepoPendingGuids 已含 delete）
    }

    /// <summary>dll op 目标（BepInEx 根相对 'plugins/…'，与清理器 ResolveRel/待生效清单同口径）。</summary>
    private static string UninstDllOp(UninstInfo u) => "plugins/" + u.DllBaseRel.Replace('\\', '/');

    /// <summary>创意工坊 Mod 本地副本卸载（execute=false 推明细；execute=true 写 delete_dir）。非创意工坊 Mod 返回 false。</summary>
    private static bool TryHandleWsUninst(string guid, bool execute)
    {
        var hasEntry = WorkshopBridge.TryGet(guid, out var we);
        var folder = WorkshopBridge.LocalFolderOf(guid);
        if (!hasEntry && string.IsNullOrEmpty(folder)) return false;
        var name = we?.Name ?? (SuiteRoster.TryGetByGuid(guid, out var re) ? SuiteRoster.DisplayOf(re) : guid);
        if (string.IsNullOrEmpty(folder))
        {
            McToast("由 Steam 创意工坊托管", "info", "请前往 Steam 创意工坊页面取消订阅");
            return true;
        }
        if (!execute)
        {
            var sb = new StringBuilder(256);
            sb.Append("{\"type\":\"MC_UNINST_DATA\",\"guid\":").Append(JsonW.Str(guid))
              .Append(",\"name\":").Append(JsonW.Str(name))
              .Append(",\"self\":false,\"ws\":true,\"files\":[")
              .Append(JsonW.Str("Mods\\" + folder + "\\（整文件夹删除）"))
              .Append(']');
            if (we != null && we.OverridesWorkshop)
                sb.Append(",\"note\":").Append(JsonW.Str("删除本地副本后，下次启动游戏将自动切回你已订阅的 Steam 创意工坊版本。"));
            sb.Append('}');
            PushEvent(sb.ToString());
            return true;
        }
        RefreshPending(true);
        if (_repoChain && _chainGuids.Contains(guid))
        {
            McToast("这个 mod 正在下载更新", "info", "等下载完成后再卸载");
            return true;
        }
        if (HasDeleteDirIntentFor(folder))
        {
            McToast(name + " 已经在卸载队列里", "info", "重启游戏后删除");
            return true;
        }
        try
        {
            PendingWriter.AddDeleteDir(folder);
            McToast("卸载已备好：" + name, "reboot", "重启游戏后移除 Mods\\" + folder + "\\");
        }
        catch (Exception e)
        {
            Log("warn ws uninst-do 失败: " + e.Message);
            McToast("卸载没成功", "err", e.Message);
        }
        RefreshPending(true);
        _pendSig = PendingSig();
        PushPendingSummary();
        PushRender(BuildSnapshot().ToJson());
        PushRepoData();
        return true;
    }

    /// <summary>op 路径归一（清理器 NormRel 同款：'/'→'\'，OrdinalIgnoreCase 比对用）。</summary>
    private static string NormOpRel(string rel) => (rel ?? "").Trim().Replace('/', '\\');

    /// <summary>guid → 链上插件（LoadedPlugins 线性找，OrdinalIgnoreCase）。</summary>
    private static BepInEx.PluginInfo PluginOfGuid(string guid)
    {
        foreach (var p in LoadedPlugins())
            if (string.Equals(p?.Metadata?.GUID, guid, StringComparison.OrdinalIgnoreCase)) return p;
        return null;
    }

    /// <summary>绝对路径 → BepInEx 根相对（'/' 分隔；越界/解析失败返回 null）。</summary>
    private static string ToRootRel(string abs)
    {
        try
        {
            var rel = Path.GetRelativePath(Paths.BepInExRootPath, abs).Replace('\\', '/');
            if (rel.Length == 0 || rel.StartsWith("..", StringComparison.Ordinal) || Path.IsPathRooted(rel)) return null;
            return rel;
        }
        catch { return null; }
    }

    // ============ 冲突体检（v2 任务 11：L1 已知冲突库；L3 功能域标注 v2.4.0 随静态域表删除） ============

    /// <summary>已装插件的一轮体检投影：GUID/dll 文件名/L1 命中（GUID 优先→dll 兜底）。
    /// 数据源=IL2CPPChainloader.Instance.Plugins（与 BuildSnapshot 同源）+ Meta.KnownConflicts。
    /// 快照 ics 与 MC_CF 卡片共用本投影，保证行内图标与弹窗内容永远同源。</summary>
    private sealed class CfRow
    {
        public string Guid;
        public ConflictEntry Entry; // L1 命中（null=未收录）
    }

    private static List<CfRow> InstalledCfRows()
    {
        var list = new List<CfRow>();
        foreach (var p in LoadedPlugins())
        {
            var md = p?.Metadata;
            if (md == null || string.IsNullOrEmpty(md.GUID)) continue;
            var dllRel = DllDisabler.DllRelOf(p);
            var dllName = string.IsNullOrEmpty(dllRel) ? null : Path.GetFileName(dllRel);
            list.Add(new CfRow { Guid = md.GUID, Entry = Meta.MatchL1(md.GUID, dllName) });
        }
        return list;
    }

    /// <summary>套件名单精确 GUID 查找（不用 Resolve 的 En/尾段宽松匹配——第三方 GUID 尾段
    /// 撞名（如某 mod 尾段恰为 BackpackExpand）时不得被误当套件行做冲突扩散）。</summary>
    private static MetaMod MetaOfGuid(string guid)
    {
        return SuiteRoster.TryGetByGuid(guid, out var e) ? RosterBase(e) : null; // 名单命中 → 合成基线（冲突行中文名/Who 匹配 En）
    }

    /// <summary>该行应展示的 L1 条目：①本行自身命中（GUID→dll 兜底，见 Meta.MatchL1）；
    /// ②套件行被已装冲突源波及（条目的 Who 含本行 En，且该冲突源确在链上）。按色级
    /// red→orange→gray 稳定排序（OrderBy 稳定，同色级保持表序）。</summary>
    private static List<ConflictEntry> EntriesFor(CfRow row, List<CfRow> all)
    {
        var list = new List<ConflictEntry>();
        if (row.Entry != null) list.Add(row.Entry);
        var mm = MetaOfGuid(row.Guid);
        if (mm != null)
        {
            foreach (var e in Meta.KnownConflicts)
            {
                if (ReferenceEquals(e, row.Entry)) continue;
                var affected = false;
                foreach (var w in e.Who)
                    if (string.Equals(w, mm.En, StringComparison.OrdinalIgnoreCase)) { affected = true; break; }
                if (!affected) continue;
                var sourceInstalled = all.Any(x => ReferenceEquals(x.Entry, e));
                if (sourceInstalled) list.Add(e); // 冲突源未装 = 无冲突（不跨行误报）
            }
        }
        return list.OrderBy(e => e.Level == "red" ? 0 : 1).ToList(); // v3 两级：red→orange 稳定排序
    }

    /// <summary>行内冲突 ics（BuildSnapshot/BuildTp 共用，任务 15 起按色级各一枚）：
    /// ⚠红一枚 = 任一 L1 red 条目或 ErrorLog 有运行报错（两者都有时 tip 提示"冲突与运行报错"）；
    /// ⚠橙一枚 = 任一 L1 orange 条目或 L2 补丁碰撞（tip 优先橙色 L1 的 TipShort，否则 L2 聚合 tip）。
    /// click 均为 cf（停用行由 WeakenCfIcs 统一弱化）。（L3 同域叠加标随静态域表 v2.4.0 删除。）
    /// 未加载行（套件 dll 缺失/缺席行）不产冲突标。无命中=空表。</summary>
    private static List<IcInfo> CfIcsFor(List<CfRow> all, string guid)
    {
        var list = new List<IcInfo>();
        if (string.IsNullOrEmpty(guid)) return list;
        CfRow row = null;
        foreach (var r in all)
            if (string.Equals(r.Guid, guid, StringComparison.OrdinalIgnoreCase)) { row = r; break; }
        if (row == null) return list;
        var entries = EntriesFor(row, all); // red→orange 稳定序
        var redEntry = entries.FirstOrDefault(e => e.Level == "red");
        var hasErrors = ErrorLog.HasErrors(guid);
        if (redEntry != null || hasErrors)
        {
            string tip;
            if (redEntry != null && hasErrors) tip = "严重告警：冲突与运行报错，点击查看";
            else if (hasErrors) tip = "运行报错，点击查看";
            else tip = redEntry.TipShort;
            list.Add(new IcInfo { K = "red", Click = "cf", Tip = tip });
        }
        // v2 任务 12：L2 运行时碰撞（只统计可归属已装 mod 的组；未知来源只进扫描汇总，裁定 3）
        var l2 = PatchScan.IcsFor(guid);
        var orangeEntry = entries.FirstOrDefault(e => e.Level == "orange");
        if (orangeEntry != null || l2 != null)
            list.Add(new IcInfo
            {
                K = "orange",
                Click = "cf",
                Tip = orangeEntry != null ? orangeEntry.TipShort
                    : !string.IsNullOrEmpty(l2.Tip) ? l2.Tip
                    : "和其他 mod 有冲突，点击查看",
            });
        return list;
    }

    /// <summary>T11 M7：停用套件行的冲突/碰撞/同域徽标保留但弱化（面板降透明度）+ tip 前缀
    /// "（已停用）"——保留信息量又不误导。裁定 C（Ruling 15）：停用语义=入口隐藏/General.Enabled
    /// 关闭（套件行为停写），**已挂 Harmony 补丁不从账本移除**；因此徽标保留、只标停用态。</summary>
    private static void WeakenCfIcs(List<IcInfo> ics)
    {
        foreach (var ic in ics)
            if (ic.Click == "cf")
            {
                ic.W = true;
                ic.Tip = "（已停用）" + ic.Tip;
            }
    }

    /// <summary>MC_CF {guid} → MC_CF_DATA {guid,cards[]}：卡片顺序与行内 ics 同组同源（任务 15）：
    /// 红 L1 冲突卡 → 运行异常卡（ErrorLog 命中时追加，Err=true）→ 橙 L1 → L2 碰撞卡
    /// （v2 任务 12；v3.2 起全部碰撞一张卡）。（L3 同域卡随静态域表 v2.4.0 删除。）
    /// 未在链上/缺席行 → 空 cards（面板给空态壳，不误报）。</summary>
    private static void HandleCf(string guid)
    {
        var rows = InstalledCfRows();
        CfRow row = null;
        if (!string.IsNullOrEmpty(guid))
            foreach (var r in rows)
                if (string.Equals(r.Guid, guid, StringComparison.OrdinalIgnoreCase)) { row = r; break; }
        var data = new CfData { Guid = guid };
        var nRed = 0; var nOr = 0; var nErr = 0;
        if (row != null)
        {
            var entries = EntriesFor(row, rows); // red→orange 稳定序
            foreach (var e in entries)
                if (e.Level == "red") { data.Cards.Add(EntryCard(e)); nRed++; }
            if (ErrorLog.HasErrors(row.Guid))
            {
                var recs = ErrorLog.ForGuid(row.Guid); // newest-first
                var n = recs.Sum(r => r.Repeat); // Repeat 1 基且逐次 ++，本身即该族总次数（Task 14 验收口径）
                var reason = recs[0].Message ?? ""; // 最新一条（ErrorLog 已拆首行=单行；再按 spec §11 截长）
                if (reason.Length > 200) reason = reason.Substring(0, 200) + "…";
                var card = new CfCardInfo
                {
                    Lv = "red",
                    Tag = "运行异常",
                    Err = true,
                    Title = "本次启动运行时报错 " + n.ToString(CultureInfo.InvariantCulture) + " 次，可能影响功能。",
                    Reason = reason,
                };
                card.Tips.Add("打开错误日志，复制详情反馈给作者");
                card.Tips.Add("重启后仍出现，先停用该 mod 排查");
                data.Cards.Add(card);
                nErr = 1;
            }
            foreach (var e in entries)
                if (e.Level != "red") { data.Cards.Add(EntryCard(e)); nOr++; }
            var cols = PatchScan.CollisionsFor(row.Guid);
            if (cols.Count > 0) data.Cards.Add(PatchCard(cols, row.Guid)); // T12 L2（v3.2：全部碰撞一张卡）
        }
        PushEvent(data.ToJson());
        Log("cf " + guid + " → 红" + nRed + "/橙" + nOr + "/异常" + nErr + " 卡" + (row == null ? "（不在链上/缺席行）" : ""));
    }

    private static CfCardInfo EntryCard(ConflictEntry e)
    {
        var c = new CfCardInfo
        {
            Lv = e.Level,
            Tag = string.IsNullOrEmpty(e.Tag) ? Meta.TagOf(e.Level) : e.Tag, // v3：Tag 入表逐字（旧条目兜底派生）
            Title = e.Title,
            Reason = e.Reason,
        };
        foreach (var w in e.Who) c.Who.Add(Meta.DisplayNameOf(w));
        c.Tips.AddRange(e.Tips);
        return c;
    }

    /// <summary>L2 碰撞卡（v3.2 二次合并）：该 mod 的**全部碰撞一张卡**——按组/按方法铺卡都会
    /// 让标题与「怎么办」成串重复（玩家两次投诉的噪音源）。对方=各组 owner 去重后的短名；
    /// 单处保留方法名，多处只给总数（精确位置在「补丁碰撞」汇总弹窗）。</summary>
    private static CfCardInfo PatchCard(List<PatchCollision> cols, string selfGuid)
    {
        var others = new List<string>();
        foreach (var c in cols)
            foreach (var o in c.Owners)
            {
                if (o.Guid != null && string.Equals(o.Guid, selfGuid, StringComparison.OrdinalIgnoreCase)) continue;
                if (others.IndexOf(o.DisplayShort) < 0) others.Add(o.DisplayShort);
            }
        var card = new CfCardInfo
        {
            Lv = "orange",
            Tag = "脚本碰撞",
            Title = cols.Count == 1
                ? "和「" + string.Join("、", others.ToArray()) + "」改了同一处游戏逻辑（" + cols[0].Method + "），后加载的生效，行为可能异常。"
                : "和「" + string.Join("、", others.ToArray()) + "」有 " + cols.Count + " 处改了同一段游戏逻辑，后加载的生效，行为可能异常。",
            Reason = "",
        };
        card.Who.AddRange(others);
        card.Tips.Add("一般不用管");
        card.Tips.Add("出现异常就停用其中一个，或试试「去调序」");
        return card;
    }

    /// <summary>MC_SCAN（v2 任务 12）：手动刷新 L2 补丁碰撞——重扫（主线程）→ 推新快照
    /// （行内橙标随之重算）+ MC_SCAN_DATA（面板汇总行与汇总弹窗）。</summary>
    private static void HandlePatchScan()
    {
        PatchScan.Refresh();
        PushRender(BuildSnapshot().ToJson());
        PushScanData();
    }

    /// <summary>推 MC_SCAN_DATA（最近一轮结果；扫描异常也推——面板显示错误态而不装死）。</summary>
    private static void PushScanData()
    {
        try { PushEvent(PatchScan.BuildData().ToJson()); }
        catch (Exception e) { Log("warn MC_SCAN_DATA 推送失败: " + e.Message); }
    }

    // ============ 错误日志面板（任务 16：MC_ERR_GET → MC_ERR_DATA 快照即回） ============

    /// <summary>错误日志数据装配：遍历 <see cref="ErrorLog.Keys"/>（会话级缓冲，无历史）。
    /// 名称/版本 _repoRows 优先（RepoRow.Guid==key），缺省回退 SuiteRoster 显示名/名单版本，
    /// 再缺省回退链上插件元数据（三方未入名单场景）；未归属行固定 name=未归属（suite=false）；
    /// 自身行 name=Mod 管理中心、ver=本插件版本（spec：自身错误也须可见，名单含自身行则归套件组）。
    /// count=折叠后记录条数（非 Repeat 总和）；last=最新一条 HH:mm:ss；entries=newest-first ≤50。</summary>
    private static ErrData BuildErrData()
    {
        var data = new ErrData
        {
            GameVer = (GameVersion.ReadCached() ?? GameVersion.ReadLocal())?.Display ?? "",
        };
        foreach (var key in ErrorLog.Keys)
        {
            var recs = ErrorLog.ForGuid(key);
            if (recs.Count == 0) continue; // 防 Keys 与列表瞬间不一致（理论不可达，Drain 只增不删）
            var row = new ErrRowInfo
            {
                Guid = key,
                Count = recs.Count,
                Last = recs[0].At.ToString("HH:mm:ss", CultureInfo.InvariantCulture),
            };
            if (string.Equals(key, ErrorLog.Unattributed, StringComparison.OrdinalIgnoreCase))
            {
                row.Name = "未归属";
            }
            else if (string.Equals(key, ModCenterPlugin.Guid, StringComparison.OrdinalIgnoreCase))
            {
                row.Name = "Mod 管理中心";
                row.Ver = ModCenterPlugin.Version;
                row.Suite = SuiteRoster.TryGetByGuid(key, out _);
            }
            else
            {
                RepoRow rr = null;
                if (_repoRows != null)
                    foreach (var r in _repoRows)
                        if (r != null && string.Equals(r.Guid, key, StringComparison.OrdinalIgnoreCase)) { rr = r; break; }
                if (rr != null)
                {
                    row.Name = rr.Name;
                    row.Ver = rr.Local ?? "";
                }
                else if (SuiteRoster.TryGetByGuid(key, out var e))
                {
                    row.Name = SuiteRoster.DisplayOf(e);
                    row.Ver = e.Version ?? "";
                }
                else
                {
                    var p = PluginOfGuid(key);
                    row.Name = p?.Metadata?.Name ?? key;
                    row.Ver = p?.Metadata?.Version?.ToString() ?? "";
                }
                row.Suite = SuiteRoster.TryGetByGuid(key, out _);
            }
            foreach (var rec in recs)
                row.Entries.Add(new ErrEntryInfo
                {
                    // spec §10：复制格式逐条 [yyyy-MM-dd HH:mm:ss]——T 给全文，面板显示自行截时分秒
                    T = rec.At.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture),
                    Lv = rec.Level,
                    Src = rec.Source,
                    Msg = rec.Message,
                    Stack = rec.Stack,
                    Rep = rec.Repeat,
                });
            data.Rows.Add(row);
        }
        return data;
    }

    // ============ 消息泵（主线程，Ticker 每帧调） ============

    internal static void EnqueueOutboxJson(string json) => Inbox.Enqueue(json);

    internal static void Pump(float dt)
    {
        try
        {
            // 启动一次性预检（作者拍板）：+10s 起 L2 补丁碰撞扫描 + 仓库更新 fetch 各一轮——
            // 面板开没开都跑（结果留 C# 侧），替代旧的 MC_OPEN 打开自动查；手动按钮 60s 冷却不变。
            if (!_bootDone)
            {
                _bootAge += dt;
                if (_bootAge >= 10f)
                {
                    _bootDone = true;
                    try { PatchScan.Refresh(); }
                    catch (Exception e) { Log("warn 启动碰撞扫描异常: " + e.Message); }
                    HandleRepoGet(false); // _repoRows==null 必然直落 StartRepoFetch；头 10s 内手动查过则走缓存分支不重复 fetch
                }
            }
            while (Inbox.TryDequeue(out var json))
            {
                if (string.IsNullOrEmpty(json) || json == "[]") continue;
                var logged = json.Contains("MC_PREVIEW_SET")
                    ? System.Text.RegularExpressions.Regex.Replace(json, @"(""key""\s*:\s*)""(?:[^""\\]|\\.)*""", @"$1""***""") : json;
                ModCenterPlugin.Log("面板消息: " + logged);
                HandleOutbox(json);
            }
            // 任务 14：错误缓冲排空（主线程归属/去重/裁剪；隔离——ErrorLog 异常不炸桥泵）。
            // 入账 >0 → 面板开着也即时推快照（行内红标立刻出现，spec §11）；2s 节流挡错误风暴
            // 逐拍刷屏，窗内到账的记 _errRenderDue 到点补推——不影响周期推送/pending 节拍。
            var errNew = 0;
            try { errNew = ErrorLog.Drain(); }
            catch (Exception e) { Log("warn ErrorLog 排空异常: " + e.Message); }
            _errRenderAge += dt;
            if (errNew > 0) _errRenderDue = true;
            if (_errRenderDue && _errRenderAge >= 2f)
            {
                _errRenderDue = false;
                _errRenderAge = 0f;
                try { PushRender(BuildSnapshot().ToJson()); }
                catch (Exception e) { Log("warn 错误红标快照推送失败: " + e.Message); }
            }
            if (Dirty.Count > 0)
            {
                _dirtyAge += dt;
                if (_dirtyAge >= FlushInterval) FlushDirty();
            }
            // v2 任务 7：pending.json 2s 节拍巡检（mtime 变才重读；摘要变化才推送；
            // 首拍只同步签名不推——面板未开，MC_OPEN 分支必补推一轮初始态）
            _pendAcc += dt;
            if (_pendAcc >= 2f)
            {
                _pendAcc = 0f;
                RefreshPending(false);
                var sig = PendingSig();
                if (_pendSig == null) _pendSig = sig;
                else if (sig != _pendSig)
                {
                    _pendSig = sig;
                    PushPendingSummary();
                    if (_repoRows != null) PushRepoData();
                }
            }
            // v2 任务 8：仓库后台队列收割（fetch 完成/下载进度/单仓结果/链收尾 → 推送或落 pending）
            while (RepoQueue.TryDequeue(out var ui)) RepoHarvest(ui);
            // v2 任务 13：一键重启已请求——延迟到点再请求引擎退出（让"正在重启游戏…"toast 先上屏；
            // 分离进程按本 PID 等我们退出，见 RestartHelper）
            if (_restartQuitAge >= 0f)
            {
                _restartQuitAge += dt;
                if (_restartQuitAge >= RestartQuitDelay)
                {
                    _restartQuitAge = -1f;
                    RestartHelper.QuitGame();
                }
            }
        }
        catch (Exception e) { Log("warn 桥泵异常: " + e.Message); }
    }

    private static void HandleOutbox(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            if (doc.RootElement.ValueKind != JsonValueKind.Array) return;
            foreach (var el in doc.RootElement.EnumerateArray())
            {
                if (el.ValueKind != JsonValueKind.Object) continue;
                // 逐条 try（任务 7，DESIGN §6.2 旧债收口）：批内消息互相独立，
                // 单条异常只弃该条——不弃同批后续（面板滑条+关闭常同批到达）。
                try
                {
                    var type = GetStr(el, "type");
                    switch (type)
                    {
                        case "MC_OPEN":
                            FocusTick.NotifyOpen(); // 任务 8：面板开⇒键盘门交给网页（FocusTick 0.3s 沿触发）
                            if (!_repoFetching && SuiteRoster.AutoCheckInCooldown)
                                HydrateRepoFromCache();
                            // v2 任务 12 改口径（作者拍板）：打开不再扫不查——L2 碰撞与仓库更新
                            // 均由启动 +10s 预检跑一轮（Pump 内 _bootDone），此处只推最近结果；
                            // 手动重扫=MC_SCAN、手动检查更新=头部按钮（60 秒冷却）。
                            PushRender(BuildSnapshot().ToJson());
                            PushScanData();
                            // v2 任务 7：开门即推待生效摘要（面板底部条初始态；BuildSnapshot 内已刷新 _pendOps）
                            _pendSig = PendingSig();
                            PushPendingSummary();
                            // 只推存量仓库数据（rows/最近轮/checking 态）：启动预检或手动检查的
                            // 结果原样上屏；fetch 仍在跑则推 checking，完成时 RepoHarvest(Kind1) 补推。
                            PushRepoData();
                            // 任务 4：v1"上次停用未完成"残留 toast 已删——改名执行迁启动清理器，无残留概念
                            break;
                        case "MC_CLOSE": // 面板关闭：停止快捷键录制 + 键盘门双还原（任务 8）+ 立即落盘全部脏 cfg（防抖收口）
                            HotkeyCapture.Stop(deferEscRelease: false);
                            FocusTick.NotifyClose();
                            FlushDirty();
                            break;
                        case "MC_HK_START":
                            HotkeyCapture.Start(
                                GetStr(el, "token"),
                                !el.TryGetProperty("allowMouse", out var hkm) || hkm.ValueKind != JsonValueKind.False,
                                !el.TryGetProperty("allowCombo", out var hkc) || hkc.ValueKind != JsonValueKind.False,
                                GetStrArr(el, "conflictKeys"));
                            break;
                        case "MC_HK_STOP":
                            HotkeyCapture.Stop(deferEscRelease: false);
                            break;
                        case "MC_SET":
                            HandleSet(GetStr(el, "guid"), GetStr(el, "section"), GetStr(el, "key"), el);
                            break;
                        case "MC_TOGGLE_MOD":
                            HandleToggle(GetStr(el, "guid"), el);
                            break;
                        // v2 任务 8：仓库页命令（面板 → C#；fetch/下载在后台 Task，收割推 MC_REPO_DATA/MC_DL）
                        case "MC_REPO_GET":
                            HandleRepoGet(el.TryGetProperty("force", out var f)
                                && (f.ValueKind == JsonValueKind.True
                                    || (f.ValueKind == JsonValueKind.String && bool.TryParse(f.GetString(), out var fb) && fb)));
                            break;
                        case "MC_CHK":
                            HandleRepoGet(true); // 手动"检查更新"（60 秒冷却）
                            break;
                        case "MC_UPD":
                            HandleRepoUpd(GetStr(el, "repoKey"));
                            break;
                        case "MC_UPD_SELECTED": // v2.2.0：可用更新弹窗「更新所选」（勾选批量）
                            HandleRepoUpdSelected(GetStrArr(el, "repos"));
                            break;
                        case "MC_INST":
                            HandleRepoUpd(GetStr(el, "repoKey"));
                            break;
                        // 版本自由选择（spec 2026-11-21 §6）：版本列表拉取（缓存命中即回/后台拉台账）/
                        // 指定版本安装（显式 job 走同一下载链，允许降级/同版重装）
                        case "MC_VER_GET":
                            HandleVerGet(GetStr(el, "repoKey"));
                            break;
                        case "MC_UPD_VER":
                            HandleUpdVer(GetStr(el, "repoKey"), GetStr(el, "version"));
                            break;
                        case "MC_PREVIEW_SET": // v2.5.0 预览切换：{on:true|false, key?}（切到 preview 带秘钥）
                            HandlePreviewSet(el.TryGetProperty("on", out var pon)
                                && (pon.ValueKind == JsonValueKind.True
                                    || (pon.ValueKind == JsonValueKind.String && bool.TryParse(pon.GetString(), out var pb) && pb)),
                                GetStr(el, "key"));
                            break;
                        // v2 任务 9：加载排序模式（进模式拉序 / 保存顺序覆盖——校验+整替在专门节）
                        case "MC_ORDER_GET":
                            HandleOrderGet();
                            break;
                        case "MC_ORDER_SAVE":
                            HandleOrderSave(el);
                            break;
                        // v2 任务 10：彻底卸载（拉卸载明细弹窗 / 确认写 delete 意图——专门节）
                        case "MC_UNINST":
                            HandleUninst(GetStr(el, "guid"));
                            break;
                        case "MC_UNINST_DO":
                            HandleUninstDo(GetStr(el, "guid"));
                            break;
                        // v2 任务 11：冲突详情（行内红/灰图标点击 → 回 MC_CF_DATA{guid,cards[]}）
                        case "MC_CF":
                            HandleCf(GetStr(el, "guid"));
                            break;
                        // v2 任务 12：L2 补丁碰撞手动刷新（重扫 → 快照橙标 + MC_SCAN_DATA 汇总）
                        case "MC_SCAN":
                            HandlePatchScan();
                            break;
                        // 任务 16：错误日志面板（会话级缓冲快照即回——无后台链路/无历史）
                        case "MC_ERR_GET":
                            PushEvent(BuildErrData().ToJson());
                            break;
                        // v2 任务 13：底部待生效条两钮（撤销全部待生效 / 一键重启）
                        case "MC_PENDING_UNDO":
                            HandlePendingUndo();
                            break;
                        case "MC_RESTART":
                            HandleRestart();
                            break;
                        case "MC_WS_OPEN":
                            HandleWsOpen(GetStr(el, "workshopItem"));
                            break;
                        case "MC_WS_CONFIRM_SCRIPT":
                            HandleWsConfirmScript(GetStr(el, "guid"));
                            break;
                        case "MC_WS_DEDUP":
                            TryHandleWsUninst(GetStr(el, "guid"), true);
                            break;
                        case "MC_EVIDENCE": // 验证辅助（只读）：写证据文件供装机断言（见 DESIGN §6.4）
                            WriteEvidence(GetStr(el, "tag"));
                            break;
                        default:
                            if (!string.IsNullOrEmpty(type)) Log("忽略未知消息类型: " + type);
                            break;
                    }
                }
                catch (Exception e) { Log("warn 单条消息处理异常(" + (GetStr(el, "type") ?? "?") + "): " + e.Message); }
            }
        }
        catch (Exception e) { Log("warn 消息解析异常: " + e.Message); }
    }

    private static void HandleSet(string guid, string section, string key, JsonElement el)
    {
        var raw = el.TryGetProperty("value", out var v) ? RawOf(v) : null;
        if (string.Equals(section, "settings", StringComparison.OrdinalIgnoreCase) && WorkshopBridge.TryGet(guid, out _))
        {
            var cleanKey = key != null && key.StartsWith("settings.", StringComparison.OrdinalIgnoreCase)
                ? key.Substring("settings.".Length) : key;
            var (wsOk, wsErr) = WorkshopBridge.SetSetting(guid, cleanKey, raw);
            var wsDisp = DisplayK("settings", cleanKey);
            if (wsOk)
                PushEvent("{\"type\":\"MC_SET_OK\",\"k\":" + JsonW.Str(wsDisp) + ",\"badge\":\"now\"}");
            else
                PushEvent("{\"type\":\"MC_SET_FAIL\",\"k\":" + JsonW.Str(wsDisp) + ",\"err\":" + JsonW.Str(wsErr ?? "写入失败") + "}");
            return;
        }
        var mm = Resolve(guid);
        var hit = FindWriteTarget(mm, section, key, out var it, out _, out _, out var hitK);
        var ok = TrySet(guid, section, key, raw);
        // 任务 14：第三方无登记项——回执 k=展示键（面板 key 发整串 k 已含节前缀，勿重复拼接）、
        // 徽标一律 cfg；任务 15：Tier 1 清单项回执徽标取清单声明（归一面板词汇，缺省 cfg）
        var k = hit ? hitK : DisplayK(section, key);
        var badge = hit ? it.Badge : (ThirdParty.BadgeOf(guid, DisplayK(section, key)) ?? "cfg");
        if (ok)
        {
            // v2.2.0：reload/reboot 档参数写入进会话级待生效跟踪（now=立即生效不记；cfg=未知时机
            // 不记）——底条/明细弹窗即时呈现"参数修改待读档/重启生效"，重启后新会话自动清空。
            if (badge == "reload" || badge == "reboot")
            {
                _cfgTouched[guid.ToLowerInvariant() + ":" + k] = badge;
                PushPendingSummary(); // 直推（pending.json 未变，Pump 签名巡检不会双推）
            }
            PushEvent("{\"type\":\"MC_SET_OK\",\"k\":" + JsonW.Str(k) + ",\"badge\":" + JsonW.Str(badge) + "}");
        }
        else
            PushEvent("{\"type\":\"MC_SET_FAIL\",\"k\":" + JsonW.Str(k)
                + ",\"err\":\"write rejected（详见 LogOutput）\"}");
    }

    /// <summary>展示键拼装：面板 key 一律发整展示键 k 原串（已含节前缀）——已带前缀直接用，否则补全。</summary>
    private static string DisplayK(string section, string key)
    {
        if (!string.IsNullOrEmpty(section) && key != null
            && key.StartsWith(section + ".", StringComparison.OrdinalIgnoreCase)) return key;
        return section + "." + key;
    }

    private static void HandleToggle(string guid, JsonElement el)
    {
        var enabled = el.TryGetProperty("enabled", out var v)
            && (v.ValueKind == JsonValueKind.True || (v.ValueKind == JsonValueKind.String && bool.TryParse(v.GetString(), out var b) && b));
        if (WorkshopBridge.TryGet(guid, out var we))
        {
            var (ok, err) = WorkshopBridge.SetEnabled(guid, enabled);
            if (ok)
            {
                _wsSessionPending[guid] = (we.Name, (enabled ? "启用 " : "停用 ") + we.Name);
                PushPendingSummary();
            }
            else McToast("切换失败", "err", err ?? "写入 mod_state.json 失败");
            PushRender(BuildSnapshot().ToJson());
            return;
        }
        SetModEnabled(guid, enabled);
        PushRender(BuildSnapshot().ToJson()); // 回新快照（左列状态点/横幅即时反映）
    }

    private static void HandleWsOpen(string workshopItem)
    {
        if (WorkshopBridge.OpenWorkshopPage(workshopItem))
            McToast("已打开 Steam 创意工坊页", "info", "在 Steam 中订阅后重启游戏即可自动加载");
        else
            McToast("没法打开创意工坊页", "err", "未找到有效的 Steam 创意工坊条目 ID");
    }

    private static void HandleWsConfirmScript(string guid)
    {
        if (!WorkshopBridge.TryGet(guid, out var we)) { McToast("未找到该创意工坊 Mod", "err", ""); return; }
        var (ok, err) = WorkshopBridge.ConfirmScript(guid);
        if (ok)
        {
            _wsSessionPending[guid] = (we.Name, "脚本授权 " + we.Name);
            PushPendingSummary();
            PushRender(BuildSnapshot().ToJson());
            McToast("已确认脚本授权：" + we.Name, "reboot", "重启游戏后加载生效");
        }
        else McToast("脚本授权未通过", "err", err ?? "请到主菜单官方「Mod 管理」查看详情");
    }

    private static string RawOf(JsonElement e) => e.ValueKind switch
    {
        JsonValueKind.String => e.GetString(),
        JsonValueKind.Number => e.GetRawText(),
        JsonValueKind.True => "true",
        JsonValueKind.False => "false",
        _ => e.GetRawText()
    };

    private static string GetStr(JsonElement el, string prop) =>
        el.TryGetProperty(prop, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    /// <summary>字符串数组字段解析（v2.2.0，MC_UPD_SELECTED repos[] 用）：缺失/非数组 = 空表。</summary>
    private static List<string> GetStrArr(JsonElement el, string prop)
    {
        var list = new List<string>();
        if (!el.TryGetProperty(prop, out var v) || v.ValueKind != JsonValueKind.Array) return list;
        foreach (var item in v.EnumerateArray())
            if (item.ValueKind == JsonValueKind.String && !string.IsNullOrEmpty(item.GetString()))
                list.Add(item.GetString());
        return list;
    }

    // ---- C# → JS 推送（Root 上下文；panel.js 存根先存 __mcLastSnapshot/__mcLastEvent，任务 7 长成渲染） ----

    private static void PushRender(string snapshotJson) => PushJs("window.__mcRender&&window.__mcRender(" + snapshotJson + ")");

    private static void PushEvent(string eventJson) => PushJs("window.__mcEvent&&window.__mcEvent(" + eventJson + ")");

    internal static void PushHotkeyEvent(string type, string token, string payload)
    {
        var sb = new StringBuilder(128);
        sb.Append("{\"type\":").Append(JsonW.Str(type))
          .Append(",\"token\":").Append(JsonW.Str(token ?? ""));
        if (type == "MC_HK_CAPTURED") sb.Append(",\"value\":").Append(JsonW.Str(payload ?? "None"));
        else if (type == "MC_HK_PREVIEW") sb.Append(",\"label\":").Append(JsonW.Str(payload ?? ""));
        else if (type == "MC_HK_REJECT") sb.Append(",\"reason\":").Append(JsonW.Str(payload ?? ""));
        sb.Append('}');
        PushEvent(sb.ToString());
    }

    /// <summary>MC_TOAST（v4：badge=now|reboot|reload|info|err，面板按档配色/停留；small 给定
    /// 则作 toast 第二行，缺省用 badge 默认文案）。文案原则：大白话——做了什么+什么时候见效，
    /// 失败说原因；不出现 gamekb/待生效/Remote 这类术语。</summary>
    private static void McToast(string main, string badge, string small = null)
    {
        var sb = new StringBuilder(128);
        sb.Append("{\"type\":\"MC_TOAST\",\"main\":").Append(JsonW.Str(main))
          .Append(",\"badge\":").Append(JsonW.Str(badge));
        if (small != null) sb.Append(",\"small\":").Append(JsonW.Str(small));
        sb.Append('}');
        PushEvent(sb.ToString());
    }

    private static void PushJs(string js)
    {
        var web = WebBridge.GetWebView();
        if (web != null) WebBridge.Exec(web, js);
    }

    // ============ Save 防抖 ============

    internal static void MarkDirty(ConfigFile f)
    {
        if (!Dirty.ContainsKey(f))
        {
            Dirty[f] = f.SaveOnConfigSet;
            f.SaveOnConfigSet = false; // 滑条连写不再每写落盘（DESIGN §4.3-2 防抖前提）
        }
        if (_dirtyAge < 0f) _dirtyAge = 0f; // 首写起 3s 节流（写入不重置计时，长拖动也按 3s 批落盘）
    }

    internal static void FlushDirty()
    {
        if (Dirty.Count == 0) { _dirtyAge = -1f; return; }
        foreach (var kv in Dirty)
        {
            try { kv.Key.Save(); }
            catch (Exception e) { Log("warn cfg Save 失败: " + e.Message); }
            try { kv.Key.SaveOnConfigSet = kv.Value; }
            catch { }
        }
        Log($"cfg 落盘（防抖收口）: {Dirty.Count} 个文件");
        Dirty.Clear();
        _dirtyAge = -1f;
    }

    // ============ 验证辅助（只读；装机断言用，正常玩家不触发） ============

    // 断言锚点行（任务 13 热还原断言口径，与各 mod DESIGN 判别字段同源）：
    // 动作：9075 上厕所(QA) / 9098,9099,9100,9130,9131 机器人动作(RS；9130 与 QA 共管)
    //       / 1611 正在种植(QA BT) / 1615 浇水(QA) / 1915 空调吹风(QA)
    private static readonly int[] EvActionIds = { 9075, 9098, 9099, 9100, 9130, 9131, 1611, 1615, 1915 };
    // 包行：1/8/11 背包(BP) / 1061,1063 货舱(RS) / 110001,110009 柜子+材料架(CE尺寸)
    //       / 1004,115000 冰箱包(CE尺寸) / 3002,1023 冰箱包+门口袋(FC+CE载具)
    private static readonly int[] EvBagIds = { 1, 8, 11, 1061, 1063, 110001, 110009, 1004, 115000, 3002, 1023 };
    // FridgeChill 受管包（其 DefaultBagIds 同源；ColdRate 在 Config_Furniture 上按 BagId 过滤）
    private static readonly int[] EvFridgeBags = { 1004, 115000, 115001, 115005, 3002 };

    /// <summary>
    /// 写证据文件（任务 13 扩为多表断言快照，全部只读）：RobotSpeed 移速倍率 entry 值 +
    /// Config_RobotAttribute.MoveSpeed 全行 + 判别动作行 During + 判别包行 Size/Burden +
    /// 冰箱家具 ColdRate 统计（受管 16 行中已被压低行数/最小值）+ Talent 受限行数与花瓶 325
    /// 等级 + 储物柜白名单集合计数。装机断言在 toggle 前后各拍一轮对照（表/trace/cfg 三源之一）。
    /// </summary>
    private static void WriteEvidence(string tag)
    {
        try
        {
            var cfg = CfgOf("com.local.survivallog.robotspeed");
            var e = cfg != null ? Entry(cfg, "机器人提速", "移速倍率") : null;
            var sb = new StringBuilder();
            sb.Append($"[{DateTime.Now:HH:mm:ss.fff}] tag={tag}")
              .Append(" rs=" + (e != null ? System.Convert.ToDouble(e.BoxedValue, CultureInfo.InvariantCulture).ToString("0.###", CultureInfo.InvariantCulture) : "?"))
              .Append(" ms=" + BridgeProbe.Table())
              .Append(" acts=" + EvActions())
              .Append(" bags=" + EvBags())
              .Append(" cold=" + EvCold())
              .Append(" talent=" + EvTalent())
              .Append(" ce=" + EvCeWhitelist());
            System.IO.File.AppendAllText(EvidencePath, sb + "\n");
            Log("evidence: " + sb);
        }
        catch (Exception ex) { Log("warn evidence 失败: " + ex.Message); }
    }

    private static GameCore.HotUpdate.ConfigManager EvCm()
    {
        if (!GameCore.HotUpdate.BaseSingleton<GameCore.HotUpdate.ConfigManager>.IsInstanceCreated)
            return null;
        return GameCore.HotUpdate.BaseSingleton<GameCore.HotUpdate.ConfigManager>.Instance;
    }

    private static string EvActions()
    {
        try
        {
            var d = EvCm()?._Config_Action_Dict;
            if (d == null || d.Count == 0) return "未就绪";
            var sb = new StringBuilder();
            foreach (var id in EvActionIds)
            {
                sb.Append(id).Append('=');
                try { sb.Append(d.TryGetValue(id, out var a) && a != null ? a.During.ToString("0.#", CultureInfo.InvariantCulture) : "-").Append(' '); }
                catch { sb.Append("? "); }
            }
            return sb.ToString().Trim();
        }
        catch (Exception e) { return "异常:" + e.Message; }
    }

    private static string EvBags()
    {
        try
        {
            var d = EvCm()?._Config_Bag_Dict;
            if (d == null || d.Count == 0) return "未就绪";
            var sb = new StringBuilder();
            foreach (var id in EvBagIds)
            {
                sb.Append(id).Append('=');
                try
                {
                    if (!d.TryGetValue(id, out var b) || b == null) { sb.Append("- "); continue; }
                    var s = b.Size;
                    sb.Append(s != null && s.Count >= 2 ? s[0] + "x" + s[1] : "?").Append('/');
                    sb.Append(b.Burden).Append(' ');
                }
                catch { sb.Append("? "); }
            }
            return sb.ToString().Trim();
        }
        catch (Exception e) { return "异常:" + e.Message; }
    }

    /// <summary>冰箱家具 ColdRate 统计：受管行数中已低于原生 0.2 的行数与最小值（FC 生效=16/16@0.1，还原=0/16@0.2）。</summary>
    private static string EvCold()
    {
        try
        {
            var d = EvCm()?._Config_Furniture_Dict;
            if (d == null || d.Count == 0) return "未就绪";
            int total = 0, chilled = 0;
            float min = float.MaxValue;
            var bags = new HashSet<int>(EvFridgeBags);
            foreach (var kv in d)
            {
                var f = kv.Value;
                if (f == null) continue;
                try
                {
                    if (f.ColdRate <= 0f || !bags.Contains(f.BagId)) continue;
                    total++;
                    if (f.ColdRate < 0.199f) chilled++;
                    if (f.ColdRate < min) min = f.ColdRate;
                }
                catch { }
            }
            return total == 0 ? "0" : $"{chilled}/{total}@{min.ToString("0.###", CultureInfo.InvariantCulture)}";
        }
        catch (Exception e) { return "异常:" + e.Message; }
    }

    /// <summary>Talent 受限行数（PlayerSelectId 非空=官方 123；ClearPool 生效=77）+ 花瓶 325 craft/show 等级。</summary>
    private static string EvTalent()
    {
        try
        {
            var cm = EvCm();
            if (cm == null) return "未就绪";
            var td = cm._Config_Talent_Dict;
            int restricted = -1;
            if (td != null && td.Count > 0)
            {
                restricted = 0;
                foreach (var kv in td)
                {
                    var r = kv.Value;
                    if (r == null) continue;
                    try { var p = r.PlayerSelectId; if (p != null && p.Count > 0) restricted++; }
                    catch { }
                }
            }
            var pd = cm._Config_ProductionList_Dict;
            string vase = "?";
            if (pd != null && pd.TryGetValue(325, out var v) && v != null)
            {
                try { vase = v.craft_level + "/" + v.show_level; } catch { }
            }
            return $"restricted={restricted} vase={vase}";
        }
        catch (Exception e) { return "异常:" + e.Message; }
    }

    /// <summary>储物柜白名单集合计数（官方 1；CabinetEverywhere 注入后 710）。</summary>
    private static string EvCeWhitelist()
    {
        try
        {
            var set = GameCore.HotUpdate.ToolCabinetConfig.CraftSourceFurnitureIds;
            return set != null ? set.Count.ToString(CultureInfo.InvariantCulture) : "null";
        }
        catch (Exception e) { return "异常:" + e.Message; }
    }

    private static void Log(string msg) => ModCenterPlugin.Log(msg);
}
