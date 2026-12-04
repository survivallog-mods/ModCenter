using System;
using System.Security.Cryptography;
using System.Text;

namespace SurvivalLog.ModCenter;

internal enum PreviewState { None, On, Invalid }

internal static class PreviewChannel
{
    public static PreviewState State { get; private set; } = PreviewState.None;

    public static string Key => ModCenterPlugin.PreviewKey?.Value?.Trim() ?? "";

    public static bool Enabled => !string.IsNullOrEmpty(Key);

    public static string KeyHashOf(string trimmedKey) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(trimmedKey))).ToLowerInvariant();

    public static bool SetState(PreviewState s)
    {
        if (State == s) return false;
        State = s;
        return true;
    }

    public static void Activate(string key) => ModCenterPlugin.PreviewKey.Value = key;

    public static void Clear()
    {
        ModCenterPlugin.PreviewKey.Value = "";
        State = PreviewState.None;
    }

    public static bool DevChannel => ModCenterPlugin.DebugDevChannel.Value;
}
