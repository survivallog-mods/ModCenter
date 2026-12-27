using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using BepInEx;
using GameCore.HotUpdate;

namespace SurvivalLog.ModCenter;

/// <summary>
/// 官方创意工坊 Mod 桥接层：直连游戏原生 ModRuntime / ModUserStateStore / ModSettingsStore /
/// ModScriptConsent / ModScriptHost，提供列表扫描、启停（重启生效，与官方 Mod 管理页互通）、
/// 官方 settings 调参（实时同步 Lua）、脚本安全确认与 Steam 条目页唤起。
/// 线程纪律：全部调用须在 Unity 主线程（ConfigBridge.Pump / BuildSnapshot 上下文）。
/// </summary>
internal static class WorkshopBridge
{
    internal sealed class WsEntry
    {
        public string Id;
        public string Name;
        public string En;
        public string Author;
        public string Desc;
        public string Version;
        public string Source;             // "local" | "workshop" | "external"
        public string Folder;             // 优先本地目录名（用于卸载/切回工坊），否则当前记录目录名
        public string WorkshopItem;       // Steam 条目 ID（纯数字串）
        public bool OverridesWorkshop;    // 本地 Mods/ 副本正在覆盖同 id 的 Steam 订阅
        public bool Enabled;              // ModUserStateStore 权威开关意图
        public bool Loaded;               // 本靴是否已加载
        public ModRecord Primary;         // 胜出记录（Local > External > Workshop）
        public ScriptPendInfo ScriptPend; // 含 Lua 脚本且待确认（非空即待确认）
    }

    private static string ModsRootDir()
    {
        var gameRoot = Path.GetDirectoryName(Paths.BepInExRootPath.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar));
        return string.IsNullOrEmpty(gameRoot) ? null : Path.Combine(gameRoot, "Mods");
    }

    /// <summary>枚举本靴游戏扫描到的全部官方 Mod，按 Id 聚合（识别本地盖住工坊双副本）。</summary>
    internal static Dictionary<string, WsEntry> Scan()
    {
        var map = new Dictionary<string, WsEntry>(StringComparer.OrdinalIgnoreCase);
        try
        {
            var rawList = ModRuntime.Mods;
            if (rawList == null) return map;

            ModUserStateStore userState = null;
            try { userState = ModUserStateStore.Load(); } catch { }

            var records = EnumerateRecords(rawList);
            var byId = new Dictionary<string, List<ModRecord>>(StringComparer.OrdinalIgnoreCase);
            foreach (var r in records)
            {
                var id = r?.Id;
                if (string.IsNullOrEmpty(id)) continue;
                if (!byId.TryGetValue(id, out var list)) { list = new List<ModRecord>(); byId[id] = list; }
                list.Add(r);
            }

            foreach (var kv in byId)
            {
                var e = BuildEntry(kv.Key, kv.Value, userState);
                if (e != null) map[kv.Key] = e;
            }
        }
        catch (Exception ex)
        {
            ModCenterPlugin.Log("warn WorkshopBridge.Scan 异常: " + ex.Message);
        }
        return map;
    }

    internal static bool TryGet(string id, out WsEntry entry)
    {
        entry = null;
        if (string.IsNullOrEmpty(id)) return false;
        return Scan().TryGetValue(id, out entry);
    }

    /// <summary>把已安装官方 Mod（含本地与 Steam 订阅）的版本并入本地版本表，供 RepoDecision 比对。</summary>
    internal static void CaptureLocalVersions(Dictionary<string, string> map)
    {
        if (map == null) return;
        foreach (var kv in Scan())
            if (!string.IsNullOrEmpty(kv.Value.Version) && !map.ContainsKey(kv.Key))
                map[kv.Key] = kv.Value.Version;
    }

    /// <summary>官方 Mod 投影为面板 ModInfo（套件工坊 Mod 与第三方工坊 Mod 共用）。</summary>
    internal static ModInfo ToModInfo(WsEntry e, RepoClient.UpdateInfo roster, List<IcInfo> extraIcs)
    {
        var display = !string.IsNullOrEmpty(roster?.Display) ? roster.Display : e.Name;
        var desc = !string.IsNullOrEmpty(e.Desc) ? e.Desc : (roster?.Summary ?? "");
        var workshopItem = !string.IsNullOrEmpty(e.WorkshopItem) ? e.WorkshopItem : roster?.WorkshopItem;
        var ics = new List<IcInfo>();
        if (e.OverridesWorkshop)
            ics.Add(new IcInfo { K = "orange", Click = "ws-dedup", Tip = "本地副本正在覆盖你的 Steam 创意工坊订阅，点击处理" });
        if (e.ScriptPend != null)
            ics.Add(new IcInfo { K = "orange", Click = "ws-script", Tip = "含 Lua 脚本待安全确认，确认并重启后才会加载" });
        if (extraIcs != null) ics.AddRange(extraIcs);

        var mi = new ModInfo
        {
            Guid = e.Id,
            Name = display,
            En = string.IsNullOrEmpty(e.En) ? (roster?.Mod ?? e.Id) : e.En,
            Author = e.Author,
            Ver = e.Version,
            Desc = desc,
            Enabled = e.Enabled,
            Kind = "ws",
            WsSource = e.Source,
            WsOver = e.OverridesWorkshop,
            WorkshopItem = workshopItem,
            Folder = e.Folder,
            ScriptPend = e.ScriptPend,
            Groups = BuildSettingsGroups(e),
            Ics = ics.Count > 0 ? ics : null,
        };
        if (roster != null)
        {
            if (e.Version != null && SuiteRoster.TryGetStage(e.Id, e.Version, out var vs))
                mi.VerStage = vs ?? RepoClient.StageRelease;
            mi.Stage = roster.Stage;
        }
        return mi;
    }

    /// <summary>未安装的套件创意工坊 Mod 最小行（点击弹风险提示弹窗，首选去 Steam 订阅）。</summary>
    internal static ModInfo MissingSuiteModInfo(RepoClient.UpdateInfo roster)
    {
        var guid = SuiteRoster.GuidOf(roster);
        var folder = SuiteRoster.FolderOf(roster);
        var standby = HasLocalFolder(folder);
        return new ModInfo
        {
            Guid = guid,
            Name = SuiteRoster.DisplayOf(roster),
            En = roster.Mod,
            Desc = roster.Summary ?? "",
            Enabled = standby,
            Missing = !standby,
            Standby = standby ? true : null,
            Kind = "ws",
            WsSource = standby ? "local" : "none",
            WorkshopItem = roster.WorkshopItem,
            Folder = folder,
            Stage = roster.Stage,
        };
    }

    /// <summary>启停官方 Mod：直写游戏原生 ModUserStateStore（mod_state.json），重启生效。</summary>
    internal static (bool Ok, string Err) SetEnabled(string id, bool enabled)
    {
        try
        {
            var store = ModUserStateStore.Load();
            if (store == null) return (false, "无法读取游戏 mod_state.json");
            store.SetEnabled(id, enabled);
            string err = null;
            if (!store.TrySave(out err)) return (false, string.IsNullOrEmpty(err) ? "保存 mod_state.json 失败" : err);
            ModCenterPlugin.Log($"ws toggle {id} -> {enabled}（已写入 mod_state.json，重启生效）");
            return (true, null);
        }
        catch (Exception ex)
        {
            ModCenterPlugin.Log("warn ws toggle 异常: " + ex.Message);
            return (false, ex.Message);
        }
    }

    /// <summary>修改官方 Mod 设置项（mod_settings.json）并实时派发 Lua setting_change 事件。</summary>
    internal static (bool Ok, string Err) SetSetting(string id, string key, string raw)
    {
        try
        {
            if (!TryGet(id, out var e) || e.Primary?.Content?.Settings == null)
                return (false, "该 Mod 未加载设置定义");
            var def = FindSettingDef(e.Primary.Content.Settings, key);
            if (def == null) return (false, "未知设置项: " + key);

            var type = (def.Type ?? "").ToLowerInvariant();
            int intVal;
            var isToggle = false;
            if (type == "toggle")
            {
                isToggle = true;
                intVal = string.Equals(raw, "true", StringComparison.OrdinalIgnoreCase) || raw == "1" ? 1 : 0;
            }
            else if (type == "select")
            {
                intVal = ResolveSelectIndex(def, raw);
                if (intVal < 1) return (false, "无效选项: " + raw);
            }
            else
            {
                if (!double.TryParse(raw, NumberStyles.Float, CultureInfo.InvariantCulture, out var d))
                    return (false, "无效数值: " + raw);
                intVal = (int)Math.Round(d);
                if (def.Min != null && def.Min.HasValue && intVal < def.Min.Value) intVal = def.Min.Value;
                if (def.Max != null && def.Max.HasValue && intVal > def.Max.Value) intVal = def.Max.Value;
            }

            if (!ModSettingsStore.TrySet(id, key, intVal))
                return (false, "游戏设置存储拒绝写入");
            ModSettingsStore.Save();
            try { ModScriptHost.DispatchSettingChange(id, key, isToggle, intVal); } catch { }
            ModCenterPlugin.Log($"ws set {id}.{key} = {intVal}");
            return (true, null);
        }
        catch (Exception ex)
        {
            ModCenterPlugin.Log("warn ws set 异常: " + ex.Message);
            return (false, ex.Message);
        }
    }

    /// <summary>确认 Lua 脚本安全授权（调用游戏原生 ModScriptConsent.Confirm），同时确保启用状态为开。</summary>
    internal static (bool Ok, string Err) ConfirmScript(string id)
    {
        try
        {
            if (!TryGet(id, out var e) || e.Primary == null) return (false, "找不到该 Mod 记录");
            if (!ModScriptConsent.CanConfirm(e.Primary)) return (false, "当前状态不可确认（可能被屏蔽或离线查不到发布者）");
            string err = null;
            if (!ModScriptConsent.Confirm(e.Primary, out err))
                return (false, string.IsNullOrEmpty(err) ? "授权确认失败" : err);
            if (!e.Enabled) SetEnabled(id, true);
            ModCenterPlugin.Log($"ws confirm-script {id} OK（重启后加载）");
            return (true, null);
        }
        catch (Exception ex)
        {
            ModCenterPlugin.Log("warn ws confirm-script 异常: " + ex.Message);
            return (false, ex.Message);
        }
    }

    /// <summary>唤起 Steam 创意工坊条目页（仅接受纯数字 ID）。</summary>
    internal static bool OpenWorkshopPage(string publishedFileId)
    {
        if (string.IsNullOrWhiteSpace(publishedFileId)) return false;
        var id = publishedFileId.Trim();
        foreach (var c in id) if (c < '0' || c > '9') return false;
        try
        {
            Process.Start(new ProcessStartInfo("steam://url/CommunityFilePage/" + id) { UseShellExecute = true });
            return true;
        }
        catch (Exception ex)
        {
            ModCenterPlugin.Log("warn 打开 Steam 创意工坊失败: " + ex.Message);
            return false;
        }
    }

    internal static bool HasLocalFolder(string folder)
    {
        if (string.IsNullOrEmpty(folder)) return false;
        var root = ModsRootDir();
        if (string.IsNullOrEmpty(root)) return false;
        return File.Exists(Path.Combine(root, folder, "mod.json"));
    }

    internal static string LocalFolderOf(string id)
    {
        if (TryGet(id, out var e) && e.Source == "local" && !string.IsNullOrEmpty(e.Folder))
            return e.Folder;
        if (SuiteRoster.TryGetByGuid(id, out var re) && SuiteRoster.IsWorkshop(re))
        {
            var f = SuiteRoster.FolderOf(re);
            if (HasLocalFolder(f)) return f;
        }
        return null;
    }

    // ============ 内部辅助 ============

    private static List<ModRecord> EnumerateRecords(Il2CppSystem.Collections.Generic.IReadOnlyList<ModRecord> rawList)
    {
        var res = new List<ModRecord>();
        var concrete = rawList.TryCast<Il2CppSystem.Collections.Generic.List<ModRecord>>();
        if (concrete != null)
        {
            for (var i = 0; i < concrete.Count; i++) res.Add(concrete[i]);
            return res;
        }
        var col = rawList.TryCast<Il2CppSystem.Collections.Generic.IReadOnlyCollection<ModRecord>>();
        var cnt = col != null ? col.Count : 0;
        for (var i = 0; i < cnt; i++) res.Add(rawList[i]);
        return res;
    }

    private static WsEntry BuildEntry(string id, List<ModRecord> records, ModUserStateStore userState)
    {
        ModRecord local = null, external = null, workshop = null;
        foreach (var r in records)
        {
            if (r == null) continue;
            if (r.Source == ModSource.Local && local == null) local = r;
            else if (r.Source == ModSource.External && external == null) external = r;
            else if (r.Source == ModSource.Workshop && workshop == null) workshop = r;
        }
        var primary = local ?? external ?? workshop;
        if (primary == null) return null;

        var mf = primary.Manifest;
        var wsId = primary.PublishedFileId > 0
            ? primary.PublishedFileId.ToString(CultureInfo.InvariantCulture)
            : (workshop != null && workshop.PublishedFileId > 0
                ? workshop.PublishedFileId.ToString(CultureInfo.InvariantCulture)
                : (mf != null && mf.WorkshopItem > 0 ? mf.WorkshopItem.ToString(CultureInfo.InvariantCulture) : null));

        ScriptPendInfo sp = null;
        if (primary.HasScripts)
        {
            try
            {
                if (ModScriptConsent.TryGetVerdict(primary, out var v) && v != null
                    && v.Status == ModScriptConsentStatus.NeedsConsent && !v.ConfirmedThisSession)
                {
                    sp = new ScriptPendInfo
                    {
                        Files = v.FileCount,
                        Api = v.Api,
                        Hash = ShortHash(v.Fingerprint ?? v.ContentHash),
                        CanConfirm = ModScriptConsent.CanConfirm(primary),
                    };
                }
            }
            catch { }
        }

        var enabled = userState != null ? userState.IsEnabled(id) : primary.State != ModState.Disabled;
        return new WsEntry
        {
            Id = id,
            Name = PickText(mf?.Name, true) ?? primary.FolderName ?? id,
            En = PickText(mf?.Name, false) ?? primary.FolderName ?? id,
            Author = mf?.Author,
            Desc = PickText(mf?.Description, true) ?? "",
            Version = mf?.Version,
            Source = primary.Source == ModSource.Local ? "local" : (primary.Source == ModSource.Workshop ? "workshop" : "external"),
            Folder = local?.FolderName ?? primary.FolderName,
            WorkshopItem = wsId,
            OverridesWorkshop = local != null && workshop != null,
            Enabled = enabled,
            Loaded = primary.State == ModState.Loaded,
            Primary = primary,
            ScriptPend = sp,
        };
    }

    private static List<GroupInfo> BuildSettingsGroups(WsEntry e)
    {
        var groups = new List<GroupInfo>();
        var defs = e.Primary?.Content?.Settings;
        if (defs == null || defs.Count == 0) return groups;

        var grp = new GroupInfo { Title = "官方 Mod 设置（mod_settings.json）" };
        for (var i = 0; i < defs.Count; i++)
        {
            var d = defs[i];
            if (d == null || string.IsNullOrEmpty(d.Key)) continue;
            var type = (d.Type ?? "").ToLowerInvariant();
            int cur;
            if (!ModSettingsStore.TryGet(e.Id, d.Key, out cur))
            {
                if (type == "toggle") cur = d.DefaultBool != null && d.DefaultBool.HasValue && d.DefaultBool.Value ? 1 : 0;
                else cur = d.DefaultInt != null && d.DefaultInt.HasValue ? d.DefaultInt.Value : 0;
            }

            var item = new ItemInfo
            {
                K = "settings." + d.Key,
                L = PickText(d.Label, true) ?? d.Key,
                Note = PickText(d.Desc, true),
                B = "now",
            };

            if (type == "toggle")
            {
                item.T = "bool";
                item.V = cur != 0;
            }
            else if (type == "select")
            {
                item.T = "sel";
                item.Opts = new List<string>();
                if (d.Options != null)
                    for (var oi = 0; oi < d.Options.Count; oi++)
                        item.Opts.Add(PickText(d.Options[oi], true) ?? (oi + 1).ToString(CultureInfo.InvariantCulture));
                var idx = cur - 1;
                item.V = idx >= 0 && idx < item.Opts.Count ? item.Opts[idx] : (item.Opts.Count > 0 ? item.Opts[0] : "");
            }
            else
            {
                item.T = "int";
                item.V = cur;
                if (d.Min != null && d.Min.HasValue) item.Min = d.Min.Value;
                if (d.Max != null && d.Max.HasValue) item.Max = d.Max.Value;
                item.St = d.Step != null && d.Step.HasValue && d.Step.Value > 0 ? d.Step.Value : 1;
            }
            grp.Items.Add(item);
        }
        if (grp.Items.Count > 0) groups.Add(grp);
        return groups;
    }

    private static ModSettingDef FindSettingDef(Il2CppSystem.Collections.Generic.List<ModSettingDef> defs, string key)
    {
        for (var i = 0; i < defs.Count; i++)
            if (defs[i] != null && string.Equals(defs[i].Key, key, StringComparison.OrdinalIgnoreCase))
                return defs[i];
        return null;
    }

    private static int ResolveSelectIndex(ModSettingDef def, string raw)
    {
        if (def.Options != null)
        {
            for (var i = 0; i < def.Options.Count; i++)
            {
                var opt = PickText(def.Options[i], true);
                if (string.Equals(opt, raw, StringComparison.Ordinal)) return i + 1;
            }
        }
        if (int.TryParse(raw, NumberStyles.Integer, CultureInfo.InvariantCulture, out var idx)
            && def.Options != null && idx >= 1 && idx <= def.Options.Count)
            return idx;
        return -1;
    }

    private static string PickText(ModText t, bool zhFirst)
    {
        if (t == null || t.IsEmpty) return null;
        if (zhFirst) return !string.IsNullOrEmpty(t.Zh) ? t.Zh : t.En;
        return !string.IsNullOrEmpty(t.En) ? t.En : t.Zh;
    }

    private static string ShortHash(string h)
    {
        if (string.IsNullOrEmpty(h)) return "";
        return h.Length > 18 ? h.Substring(0, 8) + "…" + h.Substring(h.Length - 8) : h;
    }
}
