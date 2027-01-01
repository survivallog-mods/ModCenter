using System;
using System.Collections.Generic;
using HarmonyLib;

namespace SurvivalLog.ModCenter;

/// <summary>
/// JS → C# 主动通知桥（Harmony Prefix on BaseWebView.HandleMessageEmitted）：
/// 面板消息经 window.vuplex.postMessage('__MODCENTER__:' + json) 当帧直达 ConfigBridge.Inbox，
/// 消除 0.2s ExecuteJavaScript(cb) 轮询；安装失败时自动降级回 DrainOutbox 轮询。
/// </summary>
internal static class ModCenterBridge
{
    private const string PrefixTag = "__MODCENTER__:";
    private static bool _attempted;
    private static readonly HashSet<string> Warned = new();

    internal static bool Installed { get; private set; }

    internal static void Install()
    {
        if (_attempted) return;
        _attempted = true;
        try
        {
            var target = AccessTools.Method(
                typeof(Vuplex.WebView.Internal.BaseWebView),
                "HandleMessageEmitted",
                new[] { typeof(string) });
            if (target == null)
            {
                ModCenterPlugin.Log("warn HandleMessageEmitted 缺失，面板通信降级回 0.2s 轮询");
                return;
            }

            var h = new Harmony(ModCenterPlugin.Guid + ".bridge");
            h.Patch(target, prefix: new HarmonyMethod(typeof(ModCenterBridge), nameof(HandleMessagePrefix)));
            Installed = true;
            ModCenterPlugin.Log("主动通知桥已挂（HandleMessageEmitted）：面板消息改走 vuplex.postMessage，轮询清零");
        }
        catch (Exception e)
        {
            ModCenterPlugin.Log("warn 主动通知桥安装异常（降级回 0.2s 轮询）: " + e.Message);
        }
    }

    private static bool HandleMessagePrefix(string __0)
    {
        if (string.IsNullOrEmpty(__0)) return true;
        bool own = __0.StartsWith(PrefixTag, StringComparison.Ordinal);
        try
        {
            if (!own)
            {
                if (__0.Length >= 2 && __0[0] == '1' && __0[1] == '\x1E')
                    MenuEntryInjector.EnqueueControl("reload");
                return true;
            }
            var payload = __0.Substring(PrefixTag.Length);
            if (payload == "ready" || payload == "reinject")
                MenuEntryInjector.EnqueueControl(payload);
            else if (!string.IsNullOrEmpty(payload))
                ConfigBridge.EnqueueOutboxJson(payload);
            return false;
        }
        catch (Exception e)
        {
            if (Warned.Add("prefix"))
                ModCenterPlugin.Log("warn 主动通知桥处理异常: " + e.Message);
            return !own;
        }
    }
}
