using System;
using System.Collections.Generic;
using System.Text.Json;

namespace SurvivalLog.ModCenter;

internal static class TreeManifest
{
    internal const int MaxDepth = 6;
    internal const int MaxNodes = 512;

    internal static Dictionary<string, List<TreeNodeInfo>> ParseTrees(JsonElement root, string guid, Action<string> log)
    {
        if (!root.TryGetProperty("trees", out var te) || te.ValueKind != JsonValueKind.Object) return null;
        Dictionary<string, List<TreeNodeInfo>> map = null;
        foreach (var prop in te.EnumerateObject())
        {
            var id = prop.Name?.Trim();
            if (string.IsNullOrEmpty(id)) continue;
            if (prop.Value.ValueKind != JsonValueKind.Array)
            {
                log?.Invoke($"清单(tp) {guid} trees.{id} 非数组，跳过");
                continue;
            }
            var nodes = ParseNodeArray(prop.Value, guid, id, log);
            if (nodes == null || nodes.Count == 0) continue;
            map ??= new Dictionary<string, List<TreeNodeInfo>>(StringComparer.Ordinal);
            map[id] = nodes;
        }
        return map;
    }

    internal static List<TreeNodeInfo> ParseNodeArray(JsonElement arr, string guid, string treeId, Action<string> log)
    {
        if (arr.ValueKind != JsonValueKind.Array) return null;
        int count = 0;
        bool depthWarned = false, countWarned = false;
        return ParseChildren(arr, 0, ref count, ref depthWarned, ref countWarned, guid, treeId, log);
    }

    internal static void ParseItemTree(JsonElement ie, ThirdParty.McItem it, string guid, Action<string> log)
    {
        if (ie.TryGetProperty("treeRef", out var rf) && rf.ValueKind == JsonValueKind.String)
        {
            var s = rf.GetString()?.Trim();
            if (!string.IsNullOrEmpty(s)) it.TreeRef = s;
        }
        if (ie.TryGetProperty("tree", out var te) && te.ValueKind == JsonValueKind.Array)
        {
            var nodes = ParseNodeArray(te, guid, it.Key ?? "inline", log);
            if (nodes != null && nodes.Count > 0) it.Tree = nodes;
        }
        if (ie.TryGetProperty("multiple", out var me) && (me.ValueKind == JsonValueKind.True || me.ValueKind == JsonValueKind.False))
            it.Multiple = me.GetBoolean();
        if (ie.TryGetProperty("emptyLabel", out var el) && el.ValueKind == JsonValueKind.String)
        {
            var s = el.GetString()?.Trim();
            if (!string.IsNullOrEmpty(s)) it.EmptyLabel = s;
        }
        if (ie.TryGetProperty("sep", out var se) && se.ValueKind == JsonValueKind.String)
        {
            var s = se.GetString();
            if (!string.IsNullOrWhiteSpace(s)) it.Sep = s;
        }
        if (ie.TryGetProperty("searchable", out var sc) && (sc.ValueKind == JsonValueKind.True || sc.ValueKind == JsonValueKind.False))
            it.Searchable = sc.GetBoolean();
    }

    internal static string SanitizeHexColor(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var s = raw.Trim();
        if (s[0] != '#' || (s.Length != 4 && s.Length != 7)) return null;
        for (int i = 1; i < s.Length; i++)
        {
            char c = s[i];
            bool hex = (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
            if (!hex) return null;
        }
        return s;
    }

    internal static bool TryResolveTree(MetaItem it, Dictionary<string, List<TreeNodeInfo>> modTrees,
        out string resolvedRef, out List<TreeNodeInfo> inlineTree)
    {
        resolvedRef = null;
        inlineTree = null;
        if (it == null) return false;
        if (!string.IsNullOrEmpty(it.TreeRef) && modTrees != null
            && modTrees.TryGetValue(it.TreeRef, out var shared) && shared != null && shared.Count > 0)
        {
            resolvedRef = it.TreeRef;
            return true;
        }
        if (it.Tree != null && it.Tree.Count > 0)
        {
            inlineTree = it.Tree;
            return true;
        }
        return false;
    }

    internal static void ApplyTreeItem(ItemInfo ii, MetaItem it, Type settingType,
        Dictionary<string, List<TreeNodeInfo>> modTrees, Action<string> log)
    {
        if (ii == null || it == null || !string.Equals(it.Type, "treeSelect", StringComparison.Ordinal)) return;
        if (settingType != typeof(string))
        {
            log?.Invoke($"warn treeSelect {it.K} 绑定非 string 类型（{settingType?.Name ?? "null"}），保持原反射控件");
            return;
        }
        if (!TryResolveTree(it, modTrees, out var resolvedRef, out var inlineTree))
        {
            log?.Invoke($"warn treeSelect {it.K} 未找到有效树定义（treeRef='{it.TreeRef ?? ""}'），降级为文本框");
            ii.T = "str";
            return;
        }
        ii.T = "treeSelect";
        ii.TreeRef = resolvedRef;
        ii.Tree = inlineTree;
        ii.Multi = it.Multiple ? (bool?)null : false;
        ii.EmptyLabel = it.EmptyLabel;
        ii.Sep = !string.IsNullOrEmpty(it.Sep) && it.Sep != "," ? it.Sep : null;
        ii.Searchable = it.Searchable ? (bool?)null : false;
    }

    internal static Dictionary<string, List<TreeNodeInfo>> CollectReferencedTrees(
        ModInfo mi, Dictionary<string, List<TreeNodeInfo>> modTrees)
    {
        if (mi?.Groups == null || modTrees == null || modTrees.Count == 0) return null;
        Dictionary<string, List<TreeNodeInfo>> used = null;
        foreach (var g in mi.Groups)
        {
            if (g?.Items == null) continue;
            foreach (var it in g.Items)
            {
                if (it == null || it.T != "treeSelect" || string.IsNullOrEmpty(it.TreeRef)) continue;
                if (!modTrees.TryGetValue(it.TreeRef, out var nodes) || nodes == null || nodes.Count == 0) continue;
                used ??= new Dictionary<string, List<TreeNodeInfo>>(StringComparer.Ordinal);
                used[it.TreeRef] = nodes;
            }
        }
        return used;
    }

    private static List<TreeNodeInfo> ParseChildren(JsonElement arr, int depth, ref int count,
        ref bool depthWarned, ref bool countWarned, string guid, string treeId, Action<string> log)
    {
        var list = new List<TreeNodeInfo>();
        foreach (var el in arr.EnumerateArray())
        {
            if (el.ValueKind != JsonValueKind.Object) continue;
            if (count >= MaxNodes)
            {
                if (!countWarned)
                {
                    countWarned = true;
                    log?.Invoke($"清单(tp) {guid} trees.{treeId} 节点数超上限 {MaxNodes}，已截断");
                }
                break;
            }
            var label = GetTrimmed(el, "label");
            if (string.IsNullOrEmpty(label))
            {
                log?.Invoke($"清单(tp) {guid} trees.{treeId} 有节点缺 label，跳过");
                continue;
            }
            count++;
            var node = new TreeNodeInfo
            {
                Label = label,
                Value = GetTrimmed(el, "value"),
                Exclusive = el.TryGetProperty("exclusive", out var ex) && ex.ValueKind == JsonValueKind.True,
                Color = SanitizeHexColor(GetTrimmed(el, "color")),
                Desc = GetTrimmed(el, "desc"),
            };
            if (el.TryGetProperty("checkable", out var ck) && (ck.ValueKind == JsonValueKind.True || ck.ValueKind == JsonValueKind.False))
                node.Checkable = ck.GetBoolean();
            if (el.TryGetProperty("cols", out var co) && co.ValueKind == JsonValueKind.Number && co.TryGetInt32(out var cols))
                node.Cols = Math.Max(1, Math.Min(6, cols));

            if (el.TryGetProperty("children", out var ch) && ch.ValueKind == JsonValueKind.Array)
            {
                if (depth + 1 >= MaxDepth)
                {
                    if (!depthWarned)
                    {
                        depthWarned = true;
                        log?.Invoke($"清单(tp) {guid} trees.{treeId} 层级超过 {MaxDepth} 层，深层子节点已忽略");
                    }
                }
                else
                {
                    var kids = ParseChildren(ch, depth + 1, ref count, ref depthWarned, ref countWarned, guid, treeId, log);
                    if (kids.Count > 0) node.Children = kids;
                }
            }

            if (string.IsNullOrEmpty(node.Value) && (node.Children == null || node.Children.Count == 0))
            {
                count--;
                continue;
            }
            list.Add(node);
        }
        return list;
    }

    private static string GetTrimmed(JsonElement el, string prop)
    {
        if (!el.TryGetProperty(prop, out var v) || v.ValueKind != JsonValueKind.String) return null;
        var s = v.GetString()?.Trim();
        return string.IsNullOrEmpty(s) ? null : s;
    }
}
