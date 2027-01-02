using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using BepInEx;
using BepInEx.Configuration;
using BepInEx.Logging;
using BepInEx.Unity.IL2CPP;
using Il2CppInterop.Runtime.Injection;
using UnityEngine;
using Object = UnityEngine.Object;

namespace SurvivalLog.ModCenter;

/// <summary>
/// MOD 管理中心（宿主插件）：主菜单/ESC 菜单入口 + WebUI 面板 + 套件各 mod 开关桥。
/// 三层架构与迭代史见 DESIGN.md；菜单锚点单源见本目录 ANCHORS.md（T1，改挂钩点须同步）。
/// 任务 3：宿主入口 + Ticker 心跳 + 日志门/自证通道；任务 4：反射桥探针（BridgeProbe，cfg
/// Debug.Probe 门控，结论固化 DESIGN.md「反射桥 API 实证记录」）；任务 5：注入骨架（WebBridge
/// 通道 + MenuEntryInjector 双锚点入口 + panel.js 面板壳 + outbox 轮询）；任务 6：配置桥
/// （Meta 九表 + ConfigBridge 快照/写/消息协议/Save 防抖，面板 UI 任务 7 移植）；任务 8：
/// 键盘门复用（FocusTick——面板开 SetKeyboardEnabled+IME On，关双还原，MC_OPEN/MC_CLOSE 驱动）。
/// v2 生命周期任务 5：网络层 RepoClient（GitHub release 客户端：直连+可配镜像+快速失败，
/// cfg Network 节三键）+ Debug.NetSelfTest 自诊断探针（NetProbe，证据 ModCenter_netspeed.txt）。
/// v2 生命周期任务 6：决策层 RepoDecision（12 仓五态 + gamekb 告警通道 D7/D8 只告警不拦截）+
/// GameVersion 本地游戏版本通道（appmanifest buildid 定案）+ PendingWriter（pending 意图主线程
/// 唯一写者）+ Debug.RepoSelfTest 探针（RepoProbe，证据 ModCenter_reposelftest.txt / ModCenter_gamever.txt）。
/// </summary>
[BepInPlugin(Guid, Name, Version)]
public sealed class ModCenterPlugin : BasePlugin
{
    public const string Guid = "com.local.survivallog.modcenter";
    public const string Name = "ModCenter";
    public const string Version = "2.7.5"; // 版本号 csproj 单源（<Version>），此处与 csproj 同步

    public static ModCenterPlugin Instance { get; private set; }

    // 日志源快照：后续任务统一经 Log(msg) 静态门输出，不自持 ManualLogSource
    // （字段不能与 Log(string) 方法同名，故命名 Logger；new 显式遮蔽 BasePlugin.Log 实例属性）
    internal static ManualLogSource Logger;

    /// <summary>T16（I-2）：patchers\MCShell.dll 缺失——启动清理链（更新/卸载/排序/停用）失效。
    /// Load 时探测；快照带 shellWarn 供面板顶部告警；证据 ModCenter_shell_missing.txt。</summary>
    internal static bool ShellMissing;

    // 任务 4：反射桥诊断探针开关（默认关）。true 时启动 30s 后由 Ticker 主线程跑一轮，
    // 证据落 BepInEx/ModCenter_probe.txt；结论（确切 API/类型/坑）见 DESIGN.md。
    internal static ConfigEntry<bool> DebugProbe;

    // v2 任务 5：网络层 cfg（Network 节，RepoClient 消费）。镜像前缀默认空=直连（选型结论见
    // DESIGN §6.11：本机直连可达，gh-proxy.com 双端点可用作示例；ghproxy.net/ghfast.top 只代理
    // 下载不代理 api.github.com，不能作本键取值）。
    internal static ConfigEntry<string> NetworkMirrorPrefix;
    internal static ConfigEntry<string> NetworkCosBase;            // v2.1.0：COS 主源基址（空=仅 GitHub）
    internal static ConfigEntry<int> NetworkCheckTimeoutMs;    // 默认 5000
    internal static ConfigEntry<int> NetworkDownloadTimeoutMs; // 默认 60000
    /// <summary>更新源基址默认值（CDN 加速域名）；MigrateCosBase 把旧源站域名迁到这里。</summary>
    private const string CdnCosBase = "https://static.nightmods.cn";

    // v2 任务 5：网络自诊断探针开关（默认关，仿 Debug.Probe）。true 时启动 10s 后对
    // RobotSpeed 跑一轮名单拉取+下载+MD5+清理（后台 Task，Ticker 主线程收割），
    // 证据落 BepInEx/ModCenter_netspeed.txt（硬规则 9：不依赖 LogOutput）。
    internal static ConfigEntry<bool> DebugNetSelfTest;

    // v2 任务 6：仓库决策层自诊断探针开关（默认关，仿 NetSelfTest）。true 时启动 10s 后跑一轮：
    // 主线程 gamekb 通道四候选 dump（证据 ModCenter_gamever.txt）+ 12 仓 fetch → 五态决策
    // （真基线 / 强制通道失败 / 合成分支自证三档）+ PendingWriter 合并语义（临时文件，验后即删）。
    // 全程一轮 12 次 API 请求（匿名限流预算内），证据落 BepInEx/ModCenter_reposelftest.txt。
    internal static ConfigEntry<bool> DebugRepoSelfTest;

    // v2 任务 12：L2 补丁碰撞探针开关（默认关，仿 NetSelfTest）。true 时启动 10s 后主线程 dump
    // Harmony.GetAllPatchedMethods 全量清单 + 套件已挂方法 PatchInfo 逐字段/多反射路径，
    // 并跑一轮 PatchScan.Scan() dry-run；证据落 BepInEx/ModCenter_patchscan.txt（硬规则 9）。
    internal static ConfigEntry<bool> DebugPatchScan;

    internal static ConfigEntry<bool> PreviewEnabled;
    internal static ConfigEntry<string> PreviewKeyHash; // 首次切到 preview 输入的秘钥通过后，保存其哈希；之后切换不再要秘钥
    internal static ConfigEntry<bool> DebugDevChannel;

    public override void Load()
    {
        Instance = this;
        Logger = base.Log;
        CheckShellPresence(); // T16 I-2：缺壳 → 更新/卸载/排序/停用失效，面板顶部告警

        DebugProbe = Config.Bind("Debug", "Probe", false,
            "反射桥 API 诊断探针（默认关，仅供开发验证）。true 时启动 30 秒后对 RobotSpeed『机器人提速/移速倍率』\n" +
            "执行一轮：枚举插件 → 取 ConfigFile → 读原值 → 写 3 → 等 5 秒验内存表热重写（真原值 2.4×3=7.2）→ 写回原值并落盘。\n" +
            "证据追加到 BepInEx/ModCenter_probe.txt。玩家长开无意义，验完请改回 false。");

        // v2 任务 5：网络层三键（值语义见 RepoClient 头注；绑定在此、静态门读取）
        NetworkMirrorPrefix = Config.Bind("Network", "MirrorPrefix", "",
            "GitHub 访问镜像前缀（默认空 = 直连）。非空时形如 'https://gh-proxy.com'，\n" +
            "对 api.github.com 与 github.com 的 release 资产 URL 生效（<前缀>/https://github.com/... 形态）。\n" +
            "直连可用就不要填；镜像服务会迁移失效，换了只改这里不改代码。");
        NetworkCheckTimeoutMs = Config.Bind("Network", "CheckTimeoutMs", 5000,
            "检查更新（拉取 suite.json 名单）的单次超时，毫秒。超时即判失败降级，不重试。");
        // v2.1.0：COS 主源（国内直连、无匿名限额）；v2.4.0 起检查/下载唯一源（桶根 suite.json 名单 + 桶内 zip）。
        // 玩家一般不用动；将来桶迁移/换 CDN 域名只改这里不改代码。留空 = 无更新源（检查失败按缓存名单降级）。
        // 默认已是 CDN 加速域名（源站开回源鉴权后匿名读 403）；存量玩家 cfg 里落盘的旧源站域名由
        // MigrateCosBase 启动时迁走。
        NetworkCosBase = Config.Bind("Network", "CosBase",
            CdnCosBase,
            "更新源基址（CDN 加速域名）。检查更新（桶根 suite.json 名单）与下载 zip 都走这里，\n" +
            "拉取失败时用上次结果。留空 = 无更新源（检查失败按缓存名单降级）。");
        MigrateCosBase();
        NetworkDownloadTimeoutMs = Config.Bind("Network", "DownloadTimeoutMs", 60000,
            "下载 zip 资产的超时，毫秒。超时即失败降级（半成品 .part 会被清理），不重试。");
        PreviewEnabled = Config.Bind("Preview", "Enabled", false,
            "预览版开关。首次打开需要作者发的秘钥（整套件一把），通过后会记住；预览版可能不稳定，遇到问题请反馈给作者。");
        PreviewKeyHash = Config.Bind("Preview", "KeyHash", "",
            "预览秘钥通过后保存的哈希（面板自动维护，不用手改）。作者换了秘钥或这里留空时，下次切到预览版要重新输入。");

        DebugNetSelfTest = Config.Bind("Debug", "NetSelfTest", false,
            "网络自诊断探针（默认关，仅供开发验证）。true 时启动 10 秒后对 RobotSpeed\n" +
            "跑一轮：拉 suite.json 取该 mod 行（版本/md5/gamekb + 耗时）→ 下载 zip 到 ModCenter\\staging → 校验 MD5 → 删 zip 不留残留。\n" +
            "全程后台线程（不卡面板/主线程），证据写 BepInEx/ModCenter_netspeed.txt。验完请改回 false。");

        DebugRepoSelfTest = Config.Bind("Debug", "RepoSelfTest", false,
            "仓库决策层自诊断探针（默认关，仅供开发验证）。true 时启动 10 秒后跑一轮（仅此一轮）：\n" +
            "①游戏版本通道四候选 dump（证据 ModCenter_gamever.txt）→ ②后台 1 次拉 suite.json 全名单 → 五态决策\n" +
            "（真基线轮 + 强制通道失败轮 + 合成分支自证轮）→ ③PendingWriter 合并语义对临时文件自证（验后即删）。\n" +
            "证据写 BepInEx/ModCenter_reposelftest.txt。一轮 1 次 COS 请求（无 GitHub 限额消耗），验完请改回 false。");

        DebugPatchScan = Config.Bind("Debug", "PatchScan", false,
            "L2 补丁碰撞探针（默认关，仅供开发验证）。true 时启动 10 秒后跑一轮（仅此一轮）：\n" +
            "Harmony.GetAllPatchedMethods 全量清单 + 套件已挂方法 PatchInfo 逐字段 dump（owners/补丁方法声明类/多反射路径）\n" +
            "+ 面板扫描器 dry-run（碰撞组数与耗时）。证据写 BepInEx/ModCenter_patchscan.txt。验完请改回 false。");

        DebugDevChannel = Config.Bind("Debug", "DevChannel", false,
            "开发状态（仅作者本机用）：把本机未发布的自制 mod 显示进套件列表。玩家长开无意义");

        FocusTick.Reset(); // 任务 8：清上一轮键盘门自证文件（每轮运行从空文件开始）

        DllDisabler.ScanOnLoad(); // 任务 4/T16：[DisabledTp] 对照（改名执行已迁启动清理器——此处仅预 Bind 保键 + 清理器未跑时的软停重放登记）

        // 任务 16：退出双钩子（幂等互备）——MonoBehaviour OnApplicationQuit 消息 + Application.quitting 事件。
        // 后者在某些退出路径（如引擎内部请求退出）可能先到/独到；两钩同函数，_quitDone 守卫只跑一次。
        try
        {
            UnityEngine.Application.add_quitting(
                Il2CppInterop.Runtime.DelegateSupport.ConvertDelegate<Il2CppSystem.Action>(
                    new Action(ModCenterTicker.RunQuitHooks)));
        }
        catch (Exception e) { Log("warn quitting 事件订阅降级（OnApplicationQuit 消息单钩兜底）: " + e.Message); }

        ModCenterBridge.Install();

        if (!ClassInjector.IsTypeRegisteredInIl2Cpp<ModCenterTicker>())
            ClassInjector.RegisterTypeInIl2Cpp<ModCenterTicker>();
        var go = new GameObject("ModCenter.Ticker");
        Object.DontDestroyOnLoad(go);
        go.AddComponent<ModCenterTicker>();

        SuiteRoster.LoadCache(); // v2.4.0：套件名单缓存（主线程；只读文件不碰 Chainloader，失败只 warn）

        // 任务 14：运行错误监听（Error/Fatal → 内存缓冲，面板红标数据源）——注册失败只 warn，不影响面板
        try { ErrorLog.Register(); }
        catch (Exception e) { Log("warn ErrorLog 注册失败: " + e.Message); }

        Log("loaded");
        Trace($"loaded v{Version}（配置桥：Meta 九表+快照/写/消息协议/Save 防抖；面板 UI 待任务 7）"
              + (ShellMissing ? " | WARN 启动清理组件缺失 MCShell.dll" : ""));
        SurvivalLog.ModShared.WelcomeTip.Install(Logger);
    }

    /// <summary>
    /// 更新源基址迁移：源站已开回源鉴权（匿名读 403），存量玩家 cfg 里落盘的旧源站域名会让检查更新失败，
    /// 而拉不到名单就发现不了新版本、无法自愈。值仍是旧默认域名（玩家没手动改过）→ 换成当前默认值
    /// （SaveOnConfigSet 默认开，赋值即落盘）；玩家自定义过的不动。
    /// </summary>
    private static void MigrateCosBase()
    {
        const string legacyOrigin = "https://survival-log-1302318873.cos.ap-shanghai.myqcloud.com";
        try
        {
            if (!string.Equals((NetworkCosBase.Value ?? "").Trim().TrimEnd('/'), legacyOrigin, StringComparison.OrdinalIgnoreCase)) return;
            NetworkCosBase.Value = CdnCosBase;
            Log("CosBase：旧源站域名已迁到 CDN 域名并写回 cfg");
        }
        catch (Exception e) { Log("warn CosBase 迁移未写回 cfg（本次运行仍用 CDN 域名）: " + e.Message); }
    }

    /// <summary>
    /// T16（I-2）：检查 `BepInEx\patchers\MCShell.dll` 是否在场。缺失时启动清理链完全不执行
    /// （旧 MCCleaner 时代用游戏内更新升级的玩家会保留旧清理器、永远拿不到新壳）：
    /// 写证据 `ModCenter_shell_missing.txt` + LogOutput warn；快照 `shellWarn` 驱动面板顶部
    /// 告警。壳在场时清掉该证据（自愈）。
    /// </summary>
    private static void CheckShellPresence()
    {
        try
        {
            var shell = System.IO.Path.Combine(Paths.BepInExRootPath, "patchers", "MCShell.dll");
            ShellMissing = !System.IO.File.Exists(shell);
            var ev = System.IO.Path.Combine(Paths.BepInExRootPath, "ModCenter_shell_missing.txt");
            if (ShellMissing)
            {
                Log("warn 启动清理组件缺失（" + shell + "）：更新/安装/卸载/停用/排序不会生效；请用安装器或完整包补装 MCShell.dll");
                System.IO.File.WriteAllText(ev,
                    "[" + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "] 缺少 " + shell + "\n" +
                    "启动清理组件缺失：更新/安装/卸载/停用/排序不会生效。请用安装器/完整包补装 BepInEx\\patchers\\MCShell.dll。\n");
            }
            else if (System.IO.File.Exists(ev)) System.IO.File.Delete(ev);
        }
        catch (Exception e) { Log("warn 启动清理组件检查异常: " + e.Message); }
    }

    /// <summary>静态日志门：全部面板/桥接代码的统一输出口。</summary>
    public static new void Log(string msg) => Logger?.LogMessage("[ModCenter] " + msg);

    /// <summary>
    /// 自证文件（硬规则 9：不依赖 LogOutput.log，强杀不落盘）。落在游戏 BepInEx 根目录
    /// （本机即 E:/SteamLibrary/steamapps/common/Survival Log/BepInEx/ModCenter_loaded.txt），
    /// 用 Paths.BepInExRootPath 而非写死盘符——本 mod 随套件发布到其他玩家机器也要能写。
    /// </summary>
    internal static void Trace(string line)
    {
        try
        {
            System.IO.File.WriteAllText(
                System.IO.Path.Combine(Paths.BepInExRootPath, "ModCenter_loaded.txt"),
                $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] {line}\n");
        }
        catch { }
    }
}

/// <summary>
/// 宿主心跳：每帧跑配置桥泵（任务 6：outbox 消息分发 + Save 防抖计时，主线程），每 0.2s（unscaled）
/// 轮询面板 outbox（v2.5.0：MenuEntryInjector.DrainOutbox——面板消息不再等慢拍），每 2s 跑注入
/// 守卫自愈（任务 5：WebBridge.GetWebView → MenuEntryInjector.Tick）。另挂任务 4 反射桥探针泵
/// （ProbePump，Debug.Probe 门控）。
/// </summary>
internal sealed class ModCenterTicker : MonoBehaviour
{
    public ModCenterTicker(IntPtr ptr) : base(ptr) { }
    public ModCenterTicker() { }

    private float _acc;
    private float _pollAcc; // v2.5.0：面板 outbox 快拍累加器（0.2s 一拍，只轮询面板消息）
    private float _kbAcc; // 任务 8：键盘门巡检节拍（0.3s，unscaled——暂停菜单打开也要照走）
    private bool _residueSoftDone; // 任务 16：残留软停重放只跑一次（首帧=Chainloader 全插件就绪后）

    // 任务 4：退出钩子只剩落盘——停用 dll 改名已迁启动清理（引导壳 MCShell 唤起 CleanupRunner；v1 退出分离进程机械退役）。
    // 落盘仍关键：[DisabledTp] 意图必须上盘，下次启动清理器才能读到（MC_CLOSE 已即时 Flush，
    // 此处兜底防抖残留）。强杀（taskkill/断电）漏过本钩也一样成立——只要意图已落盘
    // （面板关闭即 Flush），下次启动清理器先于加载执行改名。
    private static bool _quitDone; // 双钩子（MonoBehaviour 消息 + Application.quitting）幂等守卫
    internal static void RunQuitHooks()
    {
        if (_quitDone) return;
        _quitDone = true;
        try { HotkeyCapture.Stop(deferEscRelease: false); } catch { }
        try { ConfigBridge.FlushDirty(); } catch (Exception e) { ModCenterPlugin.Log("warn quit 落盘异常: " + e.Message); }
    }

    private void OnApplicationQuit() => RunQuitHooks();

    // 探针状态机：-1 未启用/已结束；0 等 30s（A 枚举+读+写）；1 等 5s（B 验表+写回）；2 等 3s（C 终验+Save）
    private int _probePhase;
    private float _probeAge;

    // v2 任务 5：网络探针状态机：-1 未启用/已收割；0 等 10s；1 后台任务在跑等收割（Ticker 主线程只查旗）
    private int _netPhase;
    private float _netAge;

    // v2 任务 6：决策层探针状态机（同款三拍）：-1 未启用/已收割；0 等 10s；1 后台任务在跑等收割
    private int _repoPhase;
    private float _repoAge;

    // v2 任务 12：L2 补丁碰撞探针状态机：-1 未启用/已收割；0 等 10s；1 主线程 dump 完等收割
    private int _patchPhase;
    private float _patchAge;

    public void Update()
    {
        ProbePump();
        NetProbePump();
        RepoProbePump();
        PatchScanPump();

        if (!_residueSoftDone)
        {
            _residueSoftDone = true;
            try { DllDisabler.ReapplySoft(); } // 任务 16：残留 Tier 2 软停重放（首帧=全插件已 Load）
            catch (Exception e) { ModCenterPlugin.Log("warn residue 软停重放异常: " + e.Message); }
        }

        // 任务 6：配置桥泵（面板消息分发 + Save 防抖计时）——每帧、主线程（cfg 读写线程纪律，DESIGN §4.2）
        ConfigBridge.Pump(Time.unscaledDeltaTime);
        HotkeyCapture.Tick();

        // 任务 8：键盘门巡检（PlanPick FocusTick 同款 0.3s 快通道；MC_OPEN/MC_CLOSE 消息沿
        // 由 Pump 置位，本口只做沿触发交接/还原——SetKeyboardEnabled + IME，异常只 Warn）
        _kbAcc += Time.unscaledDeltaTime;
        if (_kbAcc >= 0.3f)
        {
            _kbAcc = 0f;
            try { FocusTick.Tick(); }
            catch (Exception e) { ModCenterPlugin.Log("warn 键盘门巡检异常: " + e.Message); }
        }

        // 仅在主动通知桥安装失败时降级走 0.2s outbox 轮询；桥就绪后由 HandleMessageEmitted 当帧直达 Inbox。
        if (!ModCenterBridge.Installed)
        {
            _pollAcc += Time.unscaledDeltaTime;
            if (_pollAcc >= 0.2f)
            {
                _pollAcc = 0f;
                try
                {
                    var web = WebBridge.GetWebView();
                    if (web != null)
                        MenuEntryInjector.DrainOutbox(web);
                }
                catch (Exception e)
                {
                    ModCenterPlugin.Log("warn 面板消息轮询异常: " + e.Message);
                }
            }
        }

        _acc += Time.unscaledDeltaTime;
        if (_acc < 2f && !MenuEntryInjector.HasPendingReload) return;
        _acc = 0f;

        // 任务 5：注入巡检（入口+面板幂等自愈守卫）；WebView 未就绪（主菜单前/重建中）静默跳过本轮
        try
        {
            var web = WebBridge.GetWebView();
            if (web != null)
                MenuEntryInjector.Tick(web);
        }
        catch (Exception e)
        {
            ModCenterPlugin.Log("warn 注入心跳异常: " + e.Message);
        }
    }

    /// <summary>探针泵：全部阶段都在本 Update（Unity 主线程）执行，与 RobotSpeed Ticker 同线程上下文。</summary>
    private void ProbePump()
    {
        if (_probePhase < 0) return;
        var gate = ModCenterPlugin.DebugProbe;
        if (gate == null || !gate.Value) { _probePhase = -1; return; }

        _probeAge += Time.unscaledDeltaTime;
        switch (_probePhase)
        {
            case 0 when _probeAge >= 30f:
                _probeAge = 0f; BridgeProbe.PhaseA(); _probePhase = 1; break;
            case 1 when _probeAge >= 5f:
                _probeAge = 0f; BridgeProbe.PhaseB(); _probePhase = 2; break;
            case 2 when _probeAge >= 3f:
                BridgeProbe.PhaseC(); _probePhase = -1; break;
        }
    }

    /// <summary>
    /// 网络探针泵（v2 任务 5）：等 10s 起 NetProbe（主线程只清证据文件+拉后台 Task——HttpClient
    /// 调用全部后台线程，裁定 1），之后每帧查完成旗收割打印（ConfigBridge.Pump 同款"后台写共享
    /// 状态+证据文件，Ticker 主线程收割"模式）。一轮即终态（-1），探针默认关。
    /// </summary>
    private void NetProbePump()
    {
        if (_netPhase < 0) return;
        var gate = ModCenterPlugin.DebugNetSelfTest;
        if (gate == null || !gate.Value) { _netPhase = -1; return; }

        switch (_netPhase)
        {
            case 0:
                _netAge += Time.unscaledDeltaTime;
                if (_netAge < 10f) return;
                _netPhase = 1;
                NetProbe.Start();
                break;
            case 1:
                if (NetProbe.Done)
                {
                    ModCenterPlugin.Log("netspeed 探针收割: " + NetProbe.Summary);
                    _netPhase = -1;
                }
                break;
        }
    }

    /// <summary>
    /// 决策层探针泵（v2 任务 6，NetProbePump 同款三拍）：等 10s 起 RepoProbe——主线程段跑
    /// gamekb 通道候选 dump（interop 候选须主线程）+ 本地插件快照（IL2CPPChainloader 主线程），
    /// 再拉后台 Task 做 12 仓 fetch + 三档决策自证；Done 旗由本泵收割打印。一轮即终态。
    /// </summary>
    private void RepoProbePump()
    {
        if (_repoPhase < 0) return;
        var gate = ModCenterPlugin.DebugRepoSelfTest;
        if (gate == null || !gate.Value) { _repoPhase = -1; return; }

        switch (_repoPhase)
        {
            case 0:
                _repoAge += Time.unscaledDeltaTime;
                if (_repoAge < 10f) return;
                _repoPhase = 1;
                RepoProbe.Start();
                break;
            case 1:
                if (RepoProbe.Done)
                {
                    ModCenterPlugin.Log("reposelftest 探针收割: " + RepoProbe.Summary);
                    _repoPhase = -1;
                }
                break;
        }
    }

    /// <summary>
    /// L2 补丁碰撞探针泵（v2 任务 12，NetProbePump 同款）：等 10s 起 PatchScanProbe——Harmony 账本
    /// 全部主线程读（裁定 1），dump 与 dry-run 同步跑完置 Done 旗，本泵收割打印。一轮即终态。
    /// </summary>
    private void PatchScanPump()
    {
        if (_patchPhase < 0) return;
        var gate = ModCenterPlugin.DebugPatchScan;
        if (gate == null || !gate.Value) { _patchPhase = -1; return; }

        switch (_patchPhase)
        {
            case 0:
                _patchAge += Time.unscaledDeltaTime;
                if (_patchAge < 10f) return;
                _patchPhase = 1;
                PatchScanProbe.Start();
                break;
            case 1:
                if (PatchScanProbe.Done)
                {
                    ModCenterPlugin.Log("patchscan 探针收割: " + PatchScanProbe.Summary);
                    _patchPhase = -1;
                }
                break;
        }
    }
}

/// <summary>
/// 任务 4 反射桥 API 实证探针（cfg Debug.Probe 门控，一轮三拍：A 写 3 → B 验表/写回 → C 终验落盘）。
/// 靶：RobotSpeed『机器人提速/移速倍率』（float，默认 2）。表当前值 MoveSpeed=4.8（三机型 2003/2004/2005）
/// = 真原值 2.4 × 现倍率 2（DESIGN §4.3-3：gamekb 的 4.8 是套件生效中 dump，勿当原始基线）；
/// 探针写 3→表 7.2（2.4×3）；写回 2→表回 4.8。全部证据追加写 BepInEx/ModCenter_probe.txt。
/// 确切可用 API/类型转换/线程上下文/踩坑结论固化于 DESIGN.md「反射桥 API 实证记录」，任务 6 逐字消费。
/// </summary>
internal static class BridgeProbe
{
    private const string TargetGuid = "com.local.survivallog.robotspeed";
    private const string Section = "机器人提速";
    private const string Key = "移速倍率";

    private static ConfigFile _cfg;
    private static ConfigEntry<float> _entry;
    private static float _orig;

    private static string ProbePath => System.IO.Path.Combine(Paths.BepInExRootPath, "ModCenter_probe.txt");

    private static void P(string line)
    {
        try { System.IO.File.AppendAllText(ProbePath, $"[{DateTime.Now:HH:mm:ss.fff}] {line}\n"); } catch { }
        ModCenterPlugin.Log("probe " + line);
    }

    /// <summary>A（Load 后 30s）：枚举 Chainloader 插件 → 取 RobotSpeed ConfigFile → 读原值 → 写 3f。</summary>
    public static void PhaseA()
    {
        try
        {
            try { if (System.IO.File.Exists(ProbePath)) System.IO.File.Delete(ProbePath); } catch { }

            // 第一环：本机构 BepInEx（IL2CPP BE 构型）无静态 Chainloader.PluginInfos，
            // 实例字典在 BepInEx.Unity.IL2CPP.IL2CPPChainloader.Instance.Plugins（Dictionary<string, PluginInfo>）
            var plugins = IL2CPPChainloader.Instance?.Plugins;
            if (plugins == null) { P("A FAIL：IL2CPPChainloader.Instance/Plugins 为 null"); return; }
            P($"A 枚举到 {plugins.Count} 个插件: {string.Join(", ", plugins.Values.Select(p => p.Metadata.GUID))}");

            var info = plugins.Values.FirstOrDefault(p => p.Metadata.GUID == TargetGuid);
            if (!(info?.Instance is BasePlugin bp)) { P("A FAIL：RobotSpeed 实例未找到或非 BasePlugin"); return; }

            // 第二环：BasePlugin.Config 是 public getter 的公共属性，强类型直取、零反射
            _cfg = bp.Config;

            // 第三环：泛型 TryGetEntry(section, key, out ConfigEntry<T>)（T 必须与 Bind 时一致，float）
            if (!_cfg.TryGetEntry(Section, Key, out _entry)) { P($"A FAIL：TryGetEntry({Section}/{Key}) 未命中"); return; }

            _orig = _entry.Value;
            P($"A entry 读原值 Value={_orig:0.###}（期望 2）；SaveOnConfigSet={_cfg.SaveOnConfigSet}");
            P($"A 写前表快照: {Table()}");

            // 第四环：typed Value 写 → ConfigFile.SettingChanged → RobotSpeed.Rerun=true（0.5s 内重写表）
            _entry.Value = 3f;
            P("A 已写 Value=3（期望 RobotSpeed Ticker ≤0.5s 把表 MoveSpeed 重写为 2.4×3=7.2）");
        }
        catch (Exception e) { P("A 异常: " + e); }
    }

    /// <summary>B（写 3 后 5s）：验 entry 与内存表已被目标 mod 热重写，随后写回原值。</summary>
    public static void PhaseB()
    {
        if (_entry == null) { P("B SKIP：A 阶段未取得 entry"); return; }
        try
        {
            P($"B 5s 后 entry.Value={_entry.Value:0.###}（期望 3）");
            P($"B 5s 后表快照: {Table()}（期望三行 7.2 = 热重写实证）");
            _entry.Value = _orig;
            P($"B 已写回原值 {_orig:0.###}（期望 Ticker ≤0.5s 内表回 2.4×2=4.8）");
        }
        catch (Exception e) { P("B 异常: " + e); }
    }

    /// <summary>C（写回后 3s）：终验 entry/表已还原，主动 Save 落盘防脏值残留。</summary>
    public static void PhaseC()
    {
        if (_entry == null) { P("C SKIP：A 阶段未取得 entry"); return; }
        try
        {
            P($"C 终验 entry.Value={_entry.Value:0.###}（期望 2）");
            P($"C 终验表快照: {Table()}（期望三行 4.8 已还原）");
            _cfg.Save(); // SaveOnConfigSet=true 时每写即存，此处兜底确保盘上=原值
            P("C ConfigFile.Save 已调；探针 DONE");
        }
        catch (Exception e) { P("C 异常: " + e); }
    }

    /// <summary>读内存表 Config_RobotAttribute 全行 MoveSpeed（读法与 RobotSpeedPlugin 现役代码一致；
    /// 任务 6 起供 ConfigBridge 装机证据复用，internal）。</summary>
    internal static string Table()
    {
        try
        {
            if (!GameCore.HotUpdate.BaseSingleton<GameCore.HotUpdate.ConfigManager>.IsInstanceCreated)
                return "ConfigManager 未就绪";
            var cm = GameCore.HotUpdate.BaseSingleton<GameCore.HotUpdate.ConfigManager>.Instance;
            var dict = cm._Config_RobotAttribute_Dict;
            if (dict == null || dict.Count == 0) return "Config_RobotAttribute 空";
            var sb = new StringBuilder();
            foreach (var kv in dict)
                sb.Append(kv.Key).Append('(').Append(kv.Value.Comment).Append(")MoveSpeed=")
                  .Append(kv.Value.MoveSpeed.ToString("0.###")).Append(' ');
            return sb.ToString().Trim();
        }
        catch (Exception e) { return "表读异常: " + e.Message; }
    }
}

/// <summary>
/// v2 任务 5 网络自诊断探针（cfg Debug.NetSelfTest 门控，Ticker 10s 后拉起，一轮即终态）。
/// 靶：RobotSpeed（真实在线名单行）。后台 Task 跑：拉 suite.json 取该 mod 行（版本/md5/gamekb
/// + 耗时）→ 下载 zip 到 StagingDir → MD5 对名单行 → **删 zip 不留残留**；失败场景
/// （如 CosBase 指向不可达地址）记录失败耗时（应秒级 &lt; CheckTimeout 上限）。
/// 证据追加 BepInEx/ModCenter_netspeed.txt（硬规则 9）；Ticker 主线程只收割 Done 旗打印。
/// </summary>
internal static class NetProbe
{
    private const string TargetRepo = "RobotSpeed";

    internal static volatile bool Done;
    internal static string Summary = "";

    private static string EvidencePath => System.IO.Path.Combine(Paths.BepInExRootPath, "ModCenter_netspeed.txt");

    private static void P(string line)
    {
        try { System.IO.File.AppendAllText(EvidencePath, $"[{DateTime.Now:HH:mm:ss.fff}] {line}\n"); } catch { }
        ModCenterPlugin.Log("netspeed " + line);
    }

    /// <summary>Ticker 主线程调：清旧证据 → 写头行 → 拉后台 Task（HTTP 全在后台，裁定 1）。</summary>
    public static void Start()
    {
        Done = false;
        Summary = "";
        try { if (System.IO.File.Exists(EvidencePath)) System.IO.File.Delete(EvidencePath); } catch { }
        var mirror = ModCenterPlugin.NetworkMirrorPrefix?.Value ?? "";
        var check = ModCenterPlugin.NetworkCheckTimeoutMs?.Value ?? 5000;
        var dl = ModCenterPlugin.NetworkDownloadTimeoutMs?.Value ?? 60000;
        P($"probe start: target=survivallog-mods/{TargetRepo} mirror='{mirror}' checkTimeout={check}ms downloadTimeout={dl}ms");
        System.Threading.Tasks.Task.Run(RunAsync);
    }

    private static async System.Threading.Tasks.Task RunAsync()
    {
        var watch = System.Diagnostics.Stopwatch.StartNew();
        try
        {
            // ① fetch：suite.json 1 次直拉（探针强制全量，不走指纹） → 取 RobotSpeed 名单行（失败=null 秒级返回，不抛）
            var suite = await RepoClient.FetchSuite(true); // forceFull：探针要看真实的名单拉取，不走指纹
            var info = suite.Suite?.Find(i => string.Equals(i.Mod, TargetRepo, StringComparison.OrdinalIgnoreCase));
            if (info != null) info = RepoClient.EffectiveOf(info, PreviewChannel.Enabled); // v2.5.0：名单原样行 → 生效行
            var fetchMs = watch.ElapsedMilliseconds;
            if (info == null)
            {
                P($"FAIL fetch=null（网络/解析/名单缺行降级）耗时 {fetchMs}ms");
                Summary = $"fetch FAIL {fetchMs}ms（探针一轮终态）";
                return;
            }
            P($"fetch OK {fetchMs}ms: mod={info.Mod} version={info.Version} md5={info.Md5} gamekb={info.Gamekb}");
            P($"fetch zip 资产: {info.Asset} ← {info.AssetUrl}");

            // ② 下载到 staging 临时名（progress 25% 台阶落一行证据）
            var lastStep = 0;
            var path = await RepoClient.DownloadAsset(info, (done, total) =>
            {
                if (total <= 0) return;
                var step = (int)(done * 100 / total) / 25;
                if (step <= lastStep) return;
                lastStep = step;
                P($"download 进度 {done}/{total}B ({done * 100 / total}%)");
            });
            var dlMs = watch.ElapsedMilliseconds - fetchMs;
            var size = new System.IO.FileInfo(path).Length;

            // ③ MD5 对 update.json（下载完整性实证）
            var md5 = RepoClient.Md5Of(path);
            var match = string.Equals(md5, info.Md5, StringComparison.OrdinalIgnoreCase);
            P($"download OK {dlMs}ms {size}B md5={md5} match={(match ? "PASS" : "MISMATCH 期望 " + info.Md5)}");

            // ④ 测完即删（staging 不留测试残留）
            System.IO.File.Delete(path);
            P($"staging 清理: {System.IO.Path.GetFileName(path)} 已删");

            Summary = match
                ? $"OK fetch {fetchMs}ms + download {dlMs}ms {size}B md5 PASS（zip 已清）"
                : $"FAIL md5 MISMATCH（zip 已清）";
        }
        catch (Exception e)
        {
            P($"FAIL {e.GetType().Name}: {e.Message} @{watch.ElapsedMilliseconds}ms");
            Summary = $"FAIL {e.GetType().Name} {watch.ElapsedMilliseconds}ms（探针一轮终态）";
        }
        finally { Done = true; }
    }
}

/// <summary>
/// v2 任务 6 仓库决策层自诊断探针（cfg Debug.RepoSelfTest 门控，Ticker 10s 后拉起，一轮即终态）。
/// 主线程段：gamekb 通道四候选 dump（GameVersion.ProbeRead → ModCenter_gamever.txt）+ 名单行构建
/// （SuiteRoster.BuildRows × CaptureLocalVersions，v2.4.0 名单单源）。后台段（HTTP 全在后台，裁定 1）：
/// 1 次 FetchSuite 拉桶根 suite.json 按 Mod 回填 Remote/Gamekb → 三档决策自证——A 真仓真基线 /
/// B 强制通道失败（D8 Step 4：不误报 Warn + "未校验"标注）/ C 合成分支自证（五态各至少一行，
/// 走同一 Build 代码路径，不碰本机枚举与网络）→ D PendingWriter 合并语义对临时文件自证
/// （真 pending.json 绝不写入假意图）。证据 BepInEx/ModCenter_reposelftest.txt（硬规则 9）；
/// Ticker 主线程只收割 Done 旗打印。
/// </summary>
internal static class RepoProbe
{
    internal static volatile bool Done;
    internal static string Summary = "";

    private static GameVersion.Local _local;   // 主线程读好，后台只读
    private static List<RepoRow> _rows;        // 主线程构建（BuildRows，缓存名单），后台附最新 Remote/Gamekb

    private static string EvidencePath => System.IO.Path.Combine(Paths.BepInExRootPath, "ModCenter_reposelftest.txt");

    private static void P(string line)
    {
        try { System.IO.File.AppendAllText(EvidencePath, $"[{DateTime.Now:HH:mm:ss.fff}] {line}\n"); } catch { }
        ModCenterPlugin.Log("reposelftest " + line);
    }

    /// <summary>Ticker 主线程调：清旧证据 → 写头行 → gamekb 通道探针（主线程 interop）→ 本地快照 → 拉后台 Task。</summary>
    public static void Start()
    {
        Done = false;
        Summary = "";
        try { if (System.IO.File.Exists(EvidencePath)) System.IO.File.Delete(EvidencePath); } catch { }
        var mirror = ModCenterPlugin.NetworkMirrorPrefix?.Value ?? "";
        var check = ModCenterPlugin.NetworkCheckTimeoutMs?.Value ?? 5000;
        P($"probe start: 名单 {SuiteRoster.Entries.Count} 行 mirror='{mirror}' checkTimeout={check}ms（1 次 COS 请求）");

        // ① gamekb 通道探针（主线程：interop 候选）；证据双写 gamever.txt + 本文件摘要
        _local = GameVersion.ProbeRead(line => P("gamever | " + line));
        P($"本地基线: baseline='{_local.Baseline}' display='{_local.Display}' channel='{_local.Channel}' note='{_local.Note}'");

        // ② 本地版本捕获 + 名单行构建（主线程：IL2CPPChainloader；名单=SuiteRoster 缓存）
        _rows = SuiteRoster.BuildRows(SuiteRoster.Entries, RepoDecision.CaptureLocalVersions());
        foreach (var r in _rows)
            P($"local {r.RepoKey}: {(r.Local ?? "未安装")} (guid={r.Guid})");

        System.Threading.Tasks.Task.Run(RunAsync);
    }

    private static async System.Threading.Tasks.Task RunAsync()
    {
        var pass = true;
        try
        {
            // ---- fetch 轮（suite.json 1 次直拉，按 Mod 回填名单行）----
            var fetchFail = 0;
            var watch = System.Diagnostics.Stopwatch.StartNew();
            var suite = await RepoClient.FetchSuite(true); // forceFull：探针要看真实的名单拉取，不走指纹
            if (suite.Suite == null)
            {
                fetchFail = _rows.Count;
                foreach (var r in _rows) { r.Remote = null; r.Gamekb = null; }
                P("fetch FAIL suite.json 拉取失败（warn 已留 LogOutput；决策降级 Remote=null 不虚报）");
            }
            else
            {
                var byMod = new Dictionary<string, RepoClient.UpdateInfo>(StringComparer.OrdinalIgnoreCase);
                foreach (var i in suite.Suite)
                {
                    var eff = RepoClient.EffectiveOf(i, PreviewChannel.Enabled); // v2.5.0：名单原样行 → 生效行
                    if (eff != null) byMod[i.Mod] = eff;
                }
                foreach (var r in _rows)
                {
                    if (byMod.TryGetValue(r.RepoKey, out var info))
                    {
                        r.Remote = info.Version; r.Gamekb = info.Gamekb;
                        P($"fetch OK {r.RepoKey}: remote={info.Version} gamekb={info.Gamekb}");
                    }
                    else
                    {
                        r.Remote = null; r.Gamekb = null; fetchFail++;
                        P($"fetch FAIL {r.RepoKey}（suite.json 缺行）");
                    }
                }
            }
            P($"fetch 轮完: {watch.ElapsedMilliseconds}ms {_rows.Count} 行 fail={fetchFail}");

            // ---- A 真仓真基线 ----
            P($"--- A 真仓真基线（本机 {_rows.Count} 行） ---");
            RepoDecision.Build(_rows, _local);
            foreach (var r in _rows) P(RowLine(r));
            var dist = Distribution(_rows);
            P($"A 分布: {dist}");

            // ---- B 通道失败降级（v2.2.0 gamekb 门退役：决策不再消费基线——通道状态与三态无关，
            //      恒等断言：零 Warn、零 VerNote/Kbw 残留）----
            P("--- B 通道失败降级（基线强制 null；gamekb 门退役后决策不看基线） ---");
            var unverified = GameVersion.Local.Unverified("探针强制通道失败（Step 4 降级实测）");
            RepoDecision.Build(_rows, unverified);
            foreach (var r in _rows) P(RowLine(r));
            var bWarn = _rows.Count(r => r.State == RepoState.Warn);
            var bNotes = _rows.Count(r => !string.IsNullOrEmpty(r.VerNote) || r.Kbw);
            var bPass = bWarn == 0 && bNotes == 0;
            P($"B 断言: warn={bWarn}（期望 0） 退役字段残留={bNotes}（期望 0 恒空） → {(bPass ? "PASS" : "FAIL")}");
            pass &= bPass;

            // ---- C 合成分支自证（合成输入走同一 Build 路径；不碰本机枚举/网络；三态各至少一行）----
            P("--- C 分支自证（合成输入，非本机枚举/非网络；三态 + gamekb 无关性） ---");
            var gk = _rows.Find(x => !string.IsNullOrEmpty(x.Gamekb))?.Gamekb ?? "2026-10-23_26157732";
            var gkBad = "2000-01-01_1"; // 与任何真 buildid 都不等的合成快照名——v2.2.0 决策不看（无关性自证）
            var cases = new List<SynthCase>
            {
                Synth("未装",                       null,    "1.7.0", gk,     RepoState.Install),
                Synth("旧版",                       "1.0.0", "1.7.0", gk,     RepoState.Update),
                Synth("同版",                       "1.7.0", "1.7.0", gk,     RepoState.Ok),
                Synth("本地高（v4.1 静默）",         "9.9.9", "1.7.0", gk,     RepoState.Ok),
                Synth("未装+基线不匹配（v2.2.0 无关）", null,    "1.7.0", gkBad, RepoState.Install),
                Synth("旧版+基线不匹配（v2.2.0 无关）", "1.0.0", "1.7.0", gkBad, RepoState.Update),
                Synth("同版+基线不匹配（v2.2.0 无关）", "1.7.0", "1.7.0", gkBad, RepoState.Ok),
                Synth("快照名形态异常（v2.2.0 无关）",  "1.0.0", "1.7.0", "2000-01-01_pre1", RepoState.Update),
                Synth("fetch 失败路径",              "1.7.0", null,    null,   RepoState.Ok),
            };
            var cPass = true;
            RepoDecision.Build(cases.ConvertAll(c => c.Row), _local);
            cPass &= AssertRows(cases);
            // 基线不可用再跑一遍同批（决策与基线无关的直接证明——两轮结果必须一致）
            var statesLocal = cases.ConvertAll(c => c.Row.State.ToString());
            RepoDecision.Build(cases.ConvertAll(c => c.Row), unverified);
            var statesUnverified = cases.ConvertAll(c => c.Row.State.ToString());
            var same = statesLocal.SequenceEqual(statesUnverified);
            P($"C 基线无关性: 真基线/强制 null 两轮态序列一致 → {(same ? "PASS" : "FAIL")}");
            cPass &= same;
            var cRows = cases.ConvertAll(c => c.Row);
            var cDist = Distribution(cRows);
            var threeOk = CountState(cRows, RepoState.Ok) >= 1 && CountState(cRows, RepoState.Update) >= 1 &&
                          CountState(cRows, RepoState.Install) >= 1 &&
                          CountState(cRows, RepoState.Warn) == 0 &&
                          CountState(cRows, RepoState.Downgrade) == 0; // v2.2.0：Warn 不再产出（gamekb 门退役）
            P($"C 三态覆盖+零 Warn/降级: {cDist} → {(threeOk ? "PASS" : "FAIL")}");
            cPass &= threeOk;
            pass &= cPass;

            // ---- D PendingWriter 合并语义（临时文件；真 pending.json 绝不写入假意图）----
            P("--- D PendingWriter 合并语义（临时文件自证，验后即删） ---");
            var tmp = System.IO.Path.Combine(System.IO.Path.GetDirectoryName(McPending.File), "selftest-pending.json");
            var dOk = false;
            try
            {
                try { System.IO.File.Delete(tmp); } catch { }
                var ops1 = new List<McPending.Op>
                {
                    new() { Type = McPending.TypeDelete,  Target = "plugins/a.dll" },
                    new() { Type = McPending.TypeReplace, Target = "plugins/b.dll", Staged = "ModCenter/staging/b.zip", Md5 = "00" },
                };
                McPending.Save(tmp, ops1, new List<string> { "g1", "g2" }); // 旧清单（他人 ops + T3 order）
                PendingWriter.AppendOps(tmp, new List<McPending.Op>
                {
                    new() { Type = McPending.TypeInstall, Target = "plugins/c.dll", Staged = "ModCenter/staging/c.zip", Md5 = "01" },
                });
                var back = McPending.Load(tmp);
                var order = McPending.LoadOrder(tmp);
                dOk = back.Count == 3
                      && back[0].Target == "plugins/a.dll" && back[1].Target == "plugins/b.dll" // 旧在前
                      && back[2].Target == "plugins/c.dll"                                     // 新在后
                      && back[2].Type == McPending.TypeInstall && back[2].Md5 == "01"
                      && order.Count == 2 && order[0] == "g1";                                  // order 不丢
                P($"D 断言: 追加后 ops={back.Count} 条（旧2前新1后） order={order.Count} 条（g1,g2 保留） → {(dOk ? "PASS" : "FAIL")}");
                pass &= dOk;
            }
            finally
            {
                try { if (System.IO.File.Exists(tmp)) System.IO.File.Delete(tmp); } catch { } // 痕迹清
                P("D 清理: selftest-pending.json 已删（真 pending.json 全程零触碰）");
            }

            Summary = $"DONE A[{dist}] fetchFail={fetchFail} | B 通道无关 {(bPass ? "PASS" : "FAIL")}（warn=0 退役字段恒空） | " +
                      $"C 三态分支 {(cPass ? "PASS" : "FAIL")} | D 合并语义 {(dOk ? "PASS" : "FAIL")}（探针一轮终态）";
        }
        catch (Exception e)
        {
            P($"FAIL {e.GetType().Name}: {e.Message}");
            Summary = $"FAIL {e.GetType().Name} {e.Message}（探针一轮终态）";
        }
        finally { Done = true; }
    }

    /// <summary>合成用例（C 档专用）：公共 RepoRow + 用例名/期望态（RepoRow 冻结密封， wrapper 旁挂）。</summary>
    private sealed class SynthCase
    {
        public RepoRow Row;
        public string Name;
        public RepoState Expected;
    }

    private static SynthCase Synth(string caseName, string local, string remote, string gamekb, RepoState expected) => new()
    {
        Name = caseName,
        Row = new RepoRow
        {
            RepoKey = "Synth", Name = "Synth", Guid = "com.local.survivallog.synth",
            Local = local, Remote = remote, Gamekb = gamekb,
        },
        Expected = expected,
    };

    private static bool AssertRows(List<SynthCase> cases)
    {
        var ok = true;
        foreach (var c in cases)
        {
            var good = c.Row.State == c.Expected;
            P($"{SynthLine(c)} → 期望 {c.Expected} {(good ? "PASS" : "FAIL")}");
            ok &= good;
        }
        return ok;
    }

    private static string SynthLine(SynthCase c)
    {
        var r = c.Row;
        return $"C [{c.Name}] local='{r.Local ?? "null"}' remote='{r.Remote ?? "null"}' gamekb='{r.Gamekb ?? "null"}' → state={r.Status} why='{r.Why}' vernote='{r.VerNote}'";
    }

    private static string RowLine(RepoRow r) =>
        $"A/B {r.RepoKey}: local={r.Local ?? "未装"} remote={r.Remote ?? "fetch失败"} gamekb={r.Gamekb ?? "-"} → {r.Status}" +
        (string.IsNullOrEmpty(r.Why) ? "" : $" why='{r.Why}'") +
        (string.IsNullOrEmpty(r.VerNote) ? "" : $" vernote='{r.VerNote}'");

    private static string Distribution(List<RepoRow> rows) =>
        $"ok={CountState(rows, RepoState.Ok)} update={CountState(rows, RepoState.Update)} " +
        $"downgrade={CountState(rows, RepoState.Downgrade)} warn={CountState(rows, RepoState.Warn)} " +
        $"install={CountState(rows, RepoState.Install)}";

    private static int CountState(List<RepoRow> rows, RepoState s)
    {
        var n = 0;
        foreach (var r in rows)
            if (r.State == s) n++;
        return n;
    }
}
