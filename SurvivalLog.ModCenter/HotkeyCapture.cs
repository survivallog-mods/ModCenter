using System;
using System.Collections.Generic;
using GameCore.HotUpdate;
using UnityEngine;

namespace SurvivalLog.ModCenter;

/// <summary>
/// 面板通用快捷键录制器（Unity 主线程帧采集）。
/// 通过 UnityEngine.Input 统一读取键盘、鼠标中键/侧键与修饰键，绕过 Vuplex 鼠标事件丢修饰键问题；
/// 录制期间使用 HotKey_SetEscBlock(1) 防止在暂停菜单按 Esc 误关游戏菜单，取消/结束延迟 1 帧释放。
/// </summary>
internal static class HotkeyCapture
{
    private static readonly KeyCode[] CandidateKeys = BuildCandidateKeys();
    private static readonly KeyCode[] RejectedKeys =
    {
        KeyCode.Mouse0, KeyCode.Mouse1,
        KeyCode.LeftWindows, KeyCode.RightWindows,
        KeyCode.LeftCommand, KeyCode.RightCommand
    };

    private static bool _active;
    private static bool _skipStartFrame;
    private static string _token;
    private static bool _allowMouse = true;
    private static bool _allowCombo = true;
    private static List<string> _conflictKeys;
    private static string _lastPreview = "";
    private static bool _escBlocked;
    private static int _escReleaseFrames;

    internal static bool IsActive => _active;

    private static KeyCode[] BuildCandidateKeys()
    {
        var list = new List<KeyCode>(HotkeyRules.AllowedKeyboardKeys.Length + HotkeyRules.AllowedMouseKeys.Length);
        foreach (var name in HotkeyRules.AllowedKeyboardKeys)
            if (Enum.TryParse<KeyCode>(name, false, out var kc)) list.Add(kc);
        foreach (var name in HotkeyRules.AllowedMouseKeys)
            if (Enum.TryParse<KeyCode>(name, false, out var kc)) list.Add(kc);
        return list.ToArray();
    }

    internal static void Start(string token, bool allowMouse, bool allowCombo, List<string> conflictKeys)
    {
        _token = token ?? "";
        _allowMouse = allowMouse;
        _allowCombo = allowCombo;
        _conflictKeys = conflictKeys;
        _lastPreview = "";
        _skipStartFrame = true;
        _escReleaseFrames = 0;
        _active = true;
        SetEscBlock(true);
    }

    internal static void Stop(bool deferEscRelease = false)
    {
        if (!_active && !_escBlocked) return;
        _active = false;
        _skipStartFrame = false;
        _token = null;
        _conflictKeys = null;
        _lastPreview = "";
        if (deferEscRelease && _escBlocked)
        {
            _escReleaseFrames = 2;
        }
        else
        {
            _escReleaseFrames = 0;
            SetEscBlock(false);
        }
    }

    internal static void Tick()
    {
        if (_escReleaseFrames > 0)
        {
            _escReleaseFrames--;
            if (_escReleaseFrames == 0 && !_active)
                SetEscBlock(false);
        }

        if (!_active) return;

        if (_skipStartFrame)
        {
            _skipStartFrame = false;
            return;
        }

        try
        {
            if (Input.GetKeyDown(KeyCode.Escape))
            {
                var tok = _token;
                Stop(deferEscRelease: true);
                ConfigBridge.PushHotkeyEvent("MC_HK_CANCEL", tok, null);
                return;
            }

            bool ctrl = Input.GetKey(KeyCode.LeftControl) || Input.GetKey(KeyCode.RightControl);
            bool alt = Input.GetKey(KeyCode.LeftAlt) || Input.GetKey(KeyCode.RightAlt);
            bool shift = Input.GetKey(KeyCode.LeftShift) || Input.GetKey(KeyCode.RightShift);

            for (int i = 0; i < RejectedKeys.Length; i++)
            {
                var rk = RejectedKeys[i];
                if (!Input.GetKeyDown(rk)) continue;
                HotkeyRules.ValidateCapture(rk.ToString(), ctrl, alt, shift, _allowMouse, _allowCombo, _conflictKeys, out _, out var reason);
                ConfigBridge.PushHotkeyEvent("MC_HK_REJECT", _token, reason ?? "不支持该按键");
                return;
            }

            for (int i = 0; i < CandidateKeys.Length; i++)
            {
                var kc = CandidateKeys[i];
                if (!Input.GetKeyDown(kc)) continue;
                if (HotkeyRules.ValidateCapture(kc.ToString(), ctrl, alt, shift, _allowMouse, _allowCombo, _conflictKeys, out var canonical, out var reason))
                {
                    var tok = _token;
                    Stop(deferEscRelease: true);
                    ConfigBridge.PushHotkeyEvent("MC_HK_CAPTURED", tok, canonical);
                }
                else
                {
                    ConfigBridge.PushHotkeyEvent("MC_HK_REJECT", _token, reason ?? "该按键冲突，请重新按键");
                }
                return;
            }

            var preview = HotkeyRules.FormatModifierPreview(ctrl, alt, shift);
            if (!string.Equals(preview, _lastPreview, StringComparison.Ordinal))
            {
                _lastPreview = preview;
                ConfigBridge.PushHotkeyEvent("MC_HK_PREVIEW", _token, preview);
            }
        }
        catch (Exception e)
        {
            ModCenterPlugin.Log("warn 快捷键录制异常（自动退出录制）: " + e.Message);
            var tok = _token;
            Stop(deferEscRelease: false);
            ConfigBridge.PushHotkeyEvent("MC_HK_CANCEL", tok, null);
        }
    }

    private static void SetEscBlock(bool block)
    {
        if (_escBlocked == block) return;
        _escBlocked = block;
        try { EventDispatcherTools.NotifyGlobal(EnumNotify_HotKey.HotKey_SetEscBlock, block ? 1 : 0); }
        catch (Exception e) { ModCenterPlugin.Log("warn HotKey_SetEscBlock(" + (block ? 1 : 0) + ") 异常: " + e.Message); }
    }
}
