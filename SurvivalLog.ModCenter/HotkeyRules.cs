using System;
using System.Collections.Generic;
using System.Text;

namespace SurvivalLog.ModCenter;

/// <summary>
/// 通用快捷键规范化与校验纯函数（零 Unity/BepInEx 依赖，可供离线 selfcheck 单元测试）。
/// 规范格式：[Ctrl+][Alt+][Shift+]<MainKey>，禁用为 "None"。
/// 禁止鼠标左键/右键（含组合键）、Escape、系统键与单独修饰键。
/// </summary>
internal static class HotkeyRules
{
    internal static readonly string[] AllowedKeyboardKeys =
    {
        "A","B","C","D","E","F","G","H","I","J","K","L","M",
        "N","O","P","Q","R","S","T","U","V","W","X","Y","Z",
        "Alpha0","Alpha1","Alpha2","Alpha3","Alpha4","Alpha5","Alpha6","Alpha7","Alpha8","Alpha9",
        "Keypad0","Keypad1","Keypad2","Keypad3","Keypad4","Keypad5","Keypad6","Keypad7","Keypad8","Keypad9",
        "F1","F2","F3","F4","F5","F6","F7","F8","F9","F10","F11","F12",
        "BackQuote","Minus","Equals","LeftBracket","RightBracket","Semicolon","Quote",
        "Comma","Period","Slash","Backslash","Tab","Space",
        "Insert","Delete","Home","End","PageUp","PageDown",
        "UpArrow","DownArrow","LeftArrow","RightArrow"
    };

    internal static readonly string[] AllowedMouseKeys = { "Mouse2", "Mouse3", "Mouse4" };

    private static readonly Dictionary<string, string> CanonicalMainKeys = BuildCanonicalMap();

    private static Dictionary<string, string> BuildCanonicalMap()
    {
        var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var k in AllowedKeyboardKeys) map[k] = k;
        foreach (var k in AllowedMouseKeys) map[k] = k;
        for (int i = 0; i <= 9; i++) map[i.ToString()] = "Alpha" + i;
        map["~"] = "BackQuote";
        map["`"] = "BackQuote";
        map["-"] = "Minus";
        map["="] = "Equals";
        map["["] = "LeftBracket";
        map["]"] = "RightBracket";
        map[";"] = "Semicolon";
        map["'"] = "Quote";
        map[","] = "Comma";
        map["."] = "Period";
        map["/"] = "Slash";
        map["\\"] = "Backslash";
        map["MiddleMouse"] = "Mouse2";
        return map;
    }

    internal static bool IsMouseKey(string canonicalMain) =>
        string.Equals(canonicalMain, "Mouse2", StringComparison.Ordinal)
        || string.Equals(canonicalMain, "Mouse3", StringComparison.Ordinal)
        || string.Equals(canonicalMain, "Mouse4", StringComparison.Ordinal);

    internal static bool TryCanonicalMainKey(string raw, out string canonical)
    {
        canonical = null;
        if (string.IsNullOrWhiteSpace(raw)) return false;
        return CanonicalMainKeys.TryGetValue(raw.Trim(), out canonical);
    }

    internal static string Format(bool ctrl, bool alt, bool shift, string canonicalMain)
    {
        if (string.IsNullOrEmpty(canonicalMain)) return "None";
        var sb = new StringBuilder(24);
        if (ctrl) sb.Append("Ctrl+");
        if (alt) sb.Append("Alt+");
        if (shift) sb.Append("Shift+");
        sb.Append(canonicalMain);
        return sb.ToString();
    }

    internal static string FormatModifierPreview(bool ctrl, bool alt, bool shift)
    {
        if (!ctrl && !alt && !shift) return "";
        var sb = new StringBuilder(24);
        if (ctrl) sb.Append("Ctrl + ");
        if (alt) sb.Append("Alt + ");
        if (shift) sb.Append("Shift + ");
        sb.Append('…');
        return sb.ToString();
    }

    internal static bool ValidateCapture(
        string rawMainKey,
        bool ctrl,
        bool alt,
        bool shift,
        bool allowMouse,
        bool allowCombo,
        IReadOnlyCollection<string> conflictKeys,
        out string canonical,
        out string rejectReason)
    {
        canonical = null;
        rejectReason = null;

        if (string.IsNullOrWhiteSpace(rawMainKey))
        {
            rejectReason = "不支持该按键，请换一个键";
            return false;
        }

        var trimmed = rawMainKey.Trim();
        if (string.Equals(trimmed, "Mouse0", StringComparison.OrdinalIgnoreCase)
            || string.Equals(trimmed, "Mouse1", StringComparison.OrdinalIgnoreCase))
        {
            rejectReason = "不支持绑定鼠标左键/右键，请改用中键、侧键或键盘键";
            return false;
        }

        if (trimmed.IndexOf("Windows", StringComparison.OrdinalIgnoreCase) >= 0
            || trimmed.IndexOf("Command", StringComparison.OrdinalIgnoreCase) >= 0)
        {
            rejectReason = "不支持绑定系统键，请换一个键";
            return false;
        }

        if (!TryCanonicalMainKey(trimmed, out var main))
        {
            rejectReason = "不支持该按键，请换用字母、数字、F1-F12 或鼠标中键/侧键";
            return false;
        }

        if (!allowMouse && IsMouseKey(main))
        {
            rejectReason = "该项不支持绑定鼠标按键，请按键盘键";
            return false;
        }

        if (!allowCombo && (ctrl || alt || shift))
        {
            rejectReason = "该项仅支持单键，请不要搭配 Ctrl/Alt/Shift";
            return false;
        }

        if (conflictKeys != null)
        {
            foreach (var c in conflictKeys)
            {
                if (TryCanonicalMainKey(c, out var cMain)
                    && string.Equals(cMain, main, StringComparison.Ordinal))
                {
                    rejectReason = $"与游戏原版快捷键（{DisplayMainKey(main)}）冲突，请重新按键";
                    return false;
                }
            }
        }

        canonical = Format(ctrl, alt, shift, main);
        return true;
    }

    internal static string NormalizeOrNone(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return "None";
        var s = raw.Trim();
        if (string.Equals(s, "None", StringComparison.OrdinalIgnoreCase)) return "None";

        bool ctrl = false, alt = false, shift = false;
        string main = null;
        foreach (var part in s.Split('+', StringSplitOptions.RemoveEmptyEntries))
        {
            var p = part.Trim();
            if (p.Length == 0) continue;
            if (string.Equals(p, "Ctrl", StringComparison.OrdinalIgnoreCase)
                || string.Equals(p, "Control", StringComparison.OrdinalIgnoreCase))
            { ctrl = true; continue; }
            if (string.Equals(p, "Alt", StringComparison.OrdinalIgnoreCase))
            { alt = true; continue; }
            if (string.Equals(p, "Shift", StringComparison.OrdinalIgnoreCase))
            { shift = true; continue; }
            if (main != null) return "None";
            if (!TryCanonicalMainKey(p, out main)) return "None";
        }
        return main == null ? "None" : Format(ctrl, alt, shift, main);
    }

    internal static string DisplayMainKey(string canonicalMain)
    {
        if (string.IsNullOrEmpty(canonicalMain)) return "";
        if (canonicalMain.StartsWith("Alpha", StringComparison.Ordinal) && canonicalMain.Length == 6)
            return canonicalMain.Substring(5);
        if (canonicalMain.StartsWith("Keypad", StringComparison.Ordinal) && canonicalMain.Length == 7)
            return "小键盘 " + canonicalMain.Substring(6);
        return canonicalMain switch
        {
            "Mouse2" => "鼠标中键",
            "Mouse3" => "鼠标侧键1",
            "Mouse4" => "鼠标侧键2",
            "BackQuote" => "~",
            "Minus" => "-",
            "Equals" => "=",
            "LeftBracket" => "[",
            "RightBracket" => "]",
            "Semicolon" => ";",
            "Quote" => "'",
            "Comma" => ",",
            "Period" => ".",
            "Slash" => "/",
            "Backslash" => "\\",
            "Space" => "空格",
            "UpArrow" => "↑",
            "DownArrow" => "↓",
            "LeftArrow" => "←",
            "RightArrow" => "→",
            _ => canonicalMain,
        };
    }
}
