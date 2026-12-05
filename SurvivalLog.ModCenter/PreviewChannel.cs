using System;
using System.Security.Cryptography;
using System.Text;

namespace SurvivalLog.ModCenter;

/// <summary>
/// 预览开关（v2.5.0）：cfg Preview.Enabled 的读写口 + 秘钥门槛。切到 preview 要输入作者发的秘钥——
/// 只是个门槛，挡住随手乱点、遇到问题又来找作者的人，不是安全机制；切回 release 不需要秘钥。
/// 正确秘钥的 SHA-256 放在名单顶层（<see cref="SuiteRoster.PreviewKeyHash"/>，网络与缓存同源，整套件一把），
/// 换秘钥只改线上名单、不用发新版面板。秘钥只在首次切换时输入：通过后把它的哈希记进本机 cfg
/// （<see cref="ModCenterPlugin.PreviewKeyHash"/>），之后切换拿保存的哈希与线上比对，对得上就不再问；
/// 线上哈希变了（作者换秘钥）或本机配置被清（卸载重装）才需要重新输入。内存驻留态，主线程读写。
/// </summary>
internal static class PreviewChannel
{
    public static bool Enabled => ModCenterPlugin.PreviewEnabled?.Value ?? false;

    public static void Set(bool on) => ModCenterPlugin.PreviewEnabled.Value = on;

    public static bool DevChannel => ModCenterPlugin.DebugDevChannel.Value;

    /// <summary>本机记住的秘钥哈希（cfg <c>Preview.KeyHash</c>；空 = 没输入过）。</summary>
    public static string SavedHash => ModCenterPlugin.PreviewKeyHash?.Value?.Trim() ?? "";

    /// <summary>秘钥通过后记住它（存哈希，不存原文——配置文件里看不出秘钥）。</summary>
    public static void SaveKey(string trimmedKey) => ModCenterPlugin.PreviewKeyHash.Value = KeyHashOf(trimmedKey);

    /// <summary>秘钥的 SHA-256（小写十六进制；入参为去首尾空白后的秘钥，按 UTF-8）。与发布侧 Get-PreviewKeyHash 同一算法。</summary>
    public static string KeyHashOf(string trimmedKey) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(trimmedKey ?? ""))).ToLowerInvariant();

    /// <summary>这次切换能不能过门槛：给了秘钥看秘钥；没给（面板知道本机已记住）看保存的哈希。
    /// 两者都要和线上当前的哈希一致——名单里没配（作者没开放预览）= 过不了。</summary>
    public static bool KeyOk(string key)
    {
        var want = SuiteRoster.PreviewKeyHash;
        if (string.IsNullOrEmpty(want)) return false;
        var got = !string.IsNullOrEmpty(key) ? KeyHashOf(key.Trim()) : SavedHash;
        return string.Equals(got, want, StringComparison.OrdinalIgnoreCase);
    }
}
