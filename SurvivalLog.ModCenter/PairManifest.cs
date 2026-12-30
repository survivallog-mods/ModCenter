using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text.Json;
using BepInEx.Configuration;

namespace SurvivalLog.ModCenter;

internal static class PairManifest
{
    internal const int MaxEntries = 256;
    internal const int MaxNoticeChars = 500;

    internal static string ParseNotice(JsonElement root)
    {
        if (!root.TryGetProperty("notice", out var ne) || ne.ValueKind != JsonValueKind.String) return null;
        var s = ne.GetString()?.Trim();
        if (string.IsNullOrEmpty(s)) return null;
        return s.Length > MaxNoticeChars ? s.Substring(0, MaxNoticeChars) : s;
    }

    internal static void ParseGroupExtra(JsonElement ge, ThirdParty.McGroup g, string guid, Action<string> log)
    {
        if (ge.TryGetProperty("note", out var ne) && ne.ValueKind == JsonValueKind.String)
        {
            var s = ne.GetString()?.Trim();
            if (!string.IsNullOrEmpty(s)) g.Note = s;
        }
        if (ge.TryGetProperty("badge", out var be) && be.ValueKind == JsonValueKind.String)
        {
            var s = be.GetString()?.Trim();
            if (!string.IsNullOrEmpty(s)) g.Badge = ThirdParty.NormBadge(s);
        }
        if (ge.TryGetProperty("columns", out var ce))
        {
            g.Columns = ParseColumns(ce, guid, g.Title, log);
        }
    }

    internal static PairColumnsInfo ParseColumns(JsonElement ce, string guid, string groupTitle, Action<string> log)
    {
        if (ce.ValueKind != JsonValueKind.Object)
        {
            log?.Invoke($"清单(tp) {guid} '{groupTitle}' columns 非对象，忽略");
            return null;
        }
        if (!ce.TryGetProperty("axes", out var ae) || ae.ValueKind != JsonValueKind.Array)
        {
            log?.Invoke($"清单(tp) {guid} '{groupTitle}' columns 缺 axes 数组，忽略");
            return null;
        }
        var axes = new List<PairColAxisInfo>(2);
        foreach (var el in ae.EnumerateArray())
        {
            if (el.ValueKind != JsonValueKind.Object)
            {
                log?.Invoke($"清单(tp) {guid} '{groupTitle}' columns.axes 元素非对象，忽略 columns");
                return null;
            }
            axes.Add(new PairColAxisInfo
            {
                Header = GetTrimmed(el, "header"),
                Tag = GetTrimmed(el, "tag"),
                Min = GetNum(el, "min"),
                Max = GetNum(el, "max"),
                St = GetNum(el, "step"),
            });
        }
        if (axes.Count != 2)
        {
            log?.Invoke($"清单(tp) {guid} '{groupTitle}' columns.axes 长度须为 2（实为 {axes.Count}），忽略 columns");
            return null;
        }
        string zeroLabel = null;
        if (ce.TryGetProperty("zeroLabel", out var ze) && ze.ValueKind == JsonValueKind.String)
            zeroLabel = ze.GetString().Trim();
        return new PairColumnsInfo
        {
            ItemHeader = GetTrimmed(ce, "itemHeader"),
            ResultHeader = GetTrimmed(ce, "resultHeader"),
            Sep = GetTrimmed(ce, "sep"),
            ZeroLabel = zeroLabel,
            Axes = axes,
        };
    }

    internal static bool ParsePairItem(JsonElement ie, ThirdParty.McItem it, string guid, string groupTitle, Action<string> log)
    {
        if (!ie.TryGetProperty("axes", out var ae) || ae.ValueKind != JsonValueKind.Array)
        {
            log?.Invoke($"清单(tp) {guid} '{groupTitle}' pair 项 '{it.Label ?? "?"}' 缺 axes，跳过");
            return false;
        }
        var axes = new List<MetaPairAxis>(2);
        int editableCount = 0;
        foreach (var el in ae.EnumerateArray())
        {
            if (el.ValueKind != JsonValueKind.Object)
            {
                log?.Invoke($"清单(tp) {guid} '{groupTitle}' pair 项 '{it.Label ?? "?"}' axes 元素非对象，跳过");
                return false;
            }
            var fixedVal = GetNum(el, "fixed");
            if (fixedVal.HasValue)
            {
                axes.Add(new MetaPairAxis
                {
                    Fixed = fixedVal,
                    FixedText = GetTrimmed(el, "fixedText"),
                    Tag = GetTrimmed(el, "tag"),
                });
                continue;
            }
            var rawKey = GetTrimmed(el, "key");
            if (string.IsNullOrEmpty(rawKey) || !ThirdParty.Split(rawKey, out var sec, out var key))
            {
                log?.Invoke($"清单(tp) {guid} '{groupTitle}' pair 项 '{it.Label ?? "?"}' 轴缺有效 key 或 fixed，跳过");
                return false;
            }
            editableCount++;
            axes.Add(new MetaPairAxis
            {
                Section = sec,
                Key = key,
                Tag = GetTrimmed(el, "tag"),
                Native = GetNum(el, "native"),
                Min = GetNum(el, "min"),
                Max = GetNum(el, "max"),
                St = GetNum(el, "step"),
            });
        }
        if (axes.Count != 2 || editableCount == 0)
        {
            log?.Invoke($"清单(tp) {guid} '{groupTitle}' pair 项 '{it.Label ?? "?"}' 须恰有 2 轴且至少 1 个可调 key，跳过");
            return false;
        }
        it.Axes = axes;
        it.NativeText = GetTrimmed(ie, "nativeText");
        it.Highlight = ie.TryGetProperty("highlight", out var hi) && hi.ValueKind == JsonValueKind.True;
        return true;
    }

    internal static void ParsePairListItem(JsonElement ie, ThirdParty.McItem it, string guid, Action<string> log)
    {
        it.Placeholder = GetTrimmed(ie, "placeholder");
        it.EmptyText = GetTrimmed(ie, "emptyText");
        if (ie.TryGetProperty("valueSep", out var ve) && ve.ValueKind == JsonValueKind.String)
        {
            var vs = ve.GetString()?.Trim();
            if (string.IsNullOrEmpty(vs) || vs.IndexOf(',') >= 0 || vs.IndexOf(':') >= 0)
                log?.Invoke($"清单(tp) {guid} pairList '{it.Key}' valueSep 非法（'{vs}'），回退 'x'");
            else
                it.ValueSep = vs;
        }
        if (!ie.TryGetProperty("entries", out var ee) || ee.ValueKind != JsonValueKind.Array) return;
        var list = new List<PairEntryInfo>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        bool capWarned = false;
        foreach (var el in ee.EnumerateArray())
        {
            if (el.ValueKind != JsonValueKind.Object) continue;
            if (list.Count >= MaxEntries)
            {
                if (!capWarned)
                {
                    capWarned = true;
                    log?.Invoke($"清单(tp) {guid} pairList '{it.Key}' entries 超过上限 {MaxEntries}，已截断");
                }
                break;
            }
            var id = GetId(el);
            var name = GetTrimmed(el, "name");
            if (string.IsNullOrEmpty(id) || string.IsNullOrEmpty(name)) continue;
            if (id.IndexOf(',') >= 0 || id.IndexOf(':') >= 0)
            {
                log?.Invoke($"清单(tp) {guid} pairList '{it.Key}' 条目 id '{id}' 含保留符，跳过");
                continue;
            }
            if (!seen.Add(id)) continue;
            double? n0 = null, n1 = null;
            if (el.TryGetProperty("native", out var nv) && nv.ValueKind == JsonValueKind.Array)
            {
                var nums = new List<double>(2);
                foreach (var nEl in nv.EnumerateArray())
                    if (nEl.ValueKind == JsonValueKind.Number && nEl.TryGetDouble(out var d))
                        nums.Add(d);
                if (nums.Count == 2) { n0 = nums[0]; n1 = nums[1]; }
            }
            list.Add(new PairEntryInfo
            {
                Id = id,
                Name = name,
                N0 = n0,
                N1 = n1,
                Note = GetTrimmed(el, "note"),
            });
        }
        if (list.Count > 0) it.Entries = list;
    }

    internal static ItemInfo BuildPairItem(ConfigFile cfg, MetaGroup mg, MetaItem it, Action<string> log)
    {
        if (cfg == null || it?.Axes == null || it.Axes.Count != 2) return null;
        var outAxes = new List<PairAxisInfo>(2);
        string firstKey = null;
        var colAxes = mg?.Columns?.Axes;

        for (int i = 0; i < 2; i++)
        {
            var a = it.Axes[i];
            if (a.IsFixed)
            {
                outAxes.Add(new PairAxisInfo
                {
                    Fixed = a.Fixed,
                    FixedText = a.FixedText,
                    Tag = a.Tag,
                });
                continue;
            }
            var e = ConfigBridge.Entry(cfg, a.Section, a.Key);
            if (e == null) return null;
            var t = ConfigBridge.TypeName(e.SettingType);
            if (t != "int" && t != "float")
            {
                log?.Invoke($"warn pair {a.K} 绑定非数值类型（{e.SettingType?.Name ?? "null"}），隐藏该行");
                return null;
            }
            var probe = new ItemInfo { T = t };
            ConfigBridge.ApplyRange(probe, e);
            var colA = colAxes != null && i < colAxes.Count ? colAxes[i] : null;
            var min = probe.Min ?? a.Min ?? colA?.Min;
            var max = probe.Max ?? a.Max ?? colA?.Max;
            var st = a.St ?? colA?.St ?? (t == "int" ? 1.0 : 0.1);
            firstKey ??= a.K;
            outAxes.Add(new PairAxisInfo
            {
                K = a.K,
                T = t,
                V = e.BoxedValue,
                Min = min,
                Max = max,
                St = st,
                Tag = a.Tag,
                Native = a.Native,
            });
        }
        if (string.IsNullOrEmpty(firstKey)) return null;
        return new ItemInfo
        {
            K = firstKey,
            L = string.IsNullOrEmpty(it.Label) ? firstKey : it.Label,
            T = "pair",
            B = it.Badge,
            Note = it.Note,
            VisK = it.VisKey,
            VisV = it.VisVal,
            Axes = outAxes,
            NativeText = it.NativeText,
            Highlight = it.Highlight,
        };
    }

    internal static void ApplyPairListItem(ItemInfo ii, MetaItem it, Type settingType, Action<string> log)
    {
        if (ii == null || it == null || !string.Equals(it.Type, "pairList", StringComparison.Ordinal)) return;
        if (settingType != typeof(string))
        {
            log?.Invoke($"warn pairList {it.K} 绑定非 string 类型（{settingType?.Name ?? "null"}），保持原反射控件");
            return;
        }
        ii.T = "pairList";
        ii.Entries = it.Entries;
        ii.Placeholder = it.Placeholder;
        ii.EmptyText = it.EmptyText;
        ii.ValueSep = !string.IsNullOrEmpty(it.ValueSep) && it.ValueSep != "x" ? it.ValueSep : null;
    }

    private static string GetTrimmed(JsonElement el, string prop)
    {
        if (!el.TryGetProperty(prop, out var v) || v.ValueKind != JsonValueKind.String) return null;
        var s = v.GetString()?.Trim();
        return string.IsNullOrEmpty(s) ? null : s;
    }

    private static double? GetNum(JsonElement el, string prop) =>
        el.TryGetProperty(prop, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetDouble(out var d)
            ? d : null;

    private static string GetId(JsonElement el)
    {
        if (!el.TryGetProperty("id", out var v)) return null;
        if (v.ValueKind == JsonValueKind.String)
        {
            var s = v.GetString()?.Trim();
            return string.IsNullOrEmpty(s) ? null : s;
        }
        if (v.ValueKind == JsonValueKind.Number)
        {
            if (v.TryGetInt64(out var l)) return l.ToString(CultureInfo.InvariantCulture);
            if (v.TryGetDouble(out var d)) return d.ToString("0.###", CultureInfo.InvariantCulture);
        }
        return null;
    }
}
