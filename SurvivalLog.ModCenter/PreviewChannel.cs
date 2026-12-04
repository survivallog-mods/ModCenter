namespace SurvivalLog.ModCenter;

/// <summary>
/// 预览开关（v2.5.0：纯开关，无秘钥、无校验）——cfg Preview.Enabled 的读写口。名单里 stage=preview
/// 的版本只在开关打开时可见（<see cref="SuiteRoster"/> 生效行）；内存驻留态，主线程读写。
/// </summary>
internal static class PreviewChannel
{
    public static bool Enabled => ModCenterPlugin.PreviewEnabled?.Value ?? false;

    public static void Set(bool on) => ModCenterPlugin.PreviewEnabled.Value = on;

    public static bool DevChannel => ModCenterPlugin.DebugDevChannel.Value;
}
