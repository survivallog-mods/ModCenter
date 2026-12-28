# ModCenter 通用层级下拉选择（`treeSelect`）实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 ModCenter `mcSpec 3` 上实现通用层级下拉控件 `treeSelect`（同时覆盖层级多选与层级单选），完整打通清单解析、快照透传、面板交互、对照稿同步与文档更新。

**Architecture:** 新增纯托管模块 `TreeManifest.cs` 负责 `mcSpec 3` 的 `trees` 与条目树属性解析及容错裁剪，经 `ThirdParty.cs` → `Meta.cs` → `ConfigBridge.cs` → `Payload.cs` 以 mod 级复用池透传快照；`panel.js` 新增纯逻辑树状态引擎与自绘多层级弹层组件，写回继续走既有 `MC_SET` / `ConfigEntry<string>` 零改动通道，并同步对照稿 `prototype.html`。

**Tech Stack:** .NET 6 (`E:\Game\Mod\survivallog-mods\sdk\dotnet\dotnet.exe`)、BepInEx 6 IL2CPP、C# 手写 `StringBuilder` JSON（AOT 零反射）、`System.Text.Json.JsonDocument`、原生 ES5 兼容 JS 面板（Vuplex WebView 内嵌）、Node.js v24 离线单测。

**Spec:** `docs/superpowers/specs/2026-12-27-tree-select-design.md`

## Global Constraints

- 协议版本保持 `mcSpec: 3`，**不升 `mcSpec 4`**，且仅对套件 `mcSpec 3` 清单生效，不改动第三方 Tier 1（`ThirdParty.Apply` / `mcSpec 1`、`2`）。
- Payload 只增不改：空字典/空列表/默认值字段严格不输出；全部序列化手写 `StringBuilder`（禁止反射序列化）。
- 容错不炸单：节点深度上限 `6`（depth `0..5`）、单树节点上限 `512`、空容器递归剪枝、`color` 仅允许 `#RGB` / `#RRGGBB`、`cols` 钳制 `1..6`；缺有效树或绑定非 `string` entry 时该项降级并记 warn 日志，不抛异常。
- 写路由 `ConfigBridge.TrySet` / `HandleSet` 与既有 `sel` / `ucb` / `actionOverride` / `bagOverride` 保持零改动。
- 离线验证脚本统一放在 `.superpowers/sdd/2026-12-27-tree-select/`（已 `.gitignore`），不污染仓库工作树。
- 行数控制：新增模块 `TreeManifest.cs` ≤ 300 行；不在本任务顺手重构存量超长文件（`ConfigBridge.cs` / `ThirdParty.cs` / `panel.js` 只做最小增量改动）。
- 仅在用户明确要求时执行 `git commit`；格式遵循 `<type>：<描述>`。
- 构建命令：`& "E:\Game\Mod\survivallog-mods\sdk\dotnet\dotnet.exe" build SurvivalLog.ModCenter\SurvivalLog.ModCenter.csproj -c Release`。

## Review Focus

1. **重复 `value` 跨分组互斥与全选冲突**：同一 `value` 同时出现在自建顶层快捷组和 `exclusive: true` 子树时，勾中父节点须全树同步置灰，点「全选」不得产出 `1001,1002` 冲突，标签/色点/前序顺位以首次出现为准。→ Task 3 单测覆盖。
2. **手改 cfg 脏态与未知值保护**：cfg 含父子同存（`"1001, 1002"`）、树外未知值（`"1001,9999"`）或多余空白/重复项时，打开不静默丢弃 `9999`，编辑其他项后自动剥离冗余 `1002` 并保留 `9999`，输出干净无空格的 `"1001,9999"`。→ Task 3 单测覆盖。
3. **畸形/恶意清单防线与降级**：超过 6 层、超过 512 节点、全空嵌套容器、非法 `color`（CSS 注入串）、缺失 `treeRef`、绑定非 `string` entry 时，解析不抛异常、其余项不受影响、坏 `treeSelect` 退化为 `str` 文本框。→ Task 1 & Task 2 `selfcheck` 覆盖。
4. **后台快照推帧与 ESC 优先级**：`treeSelect` 弹层展开期间收到 `__mcRender(snapshot)` 时 `renderCfg(true)` 必须跳过重建并记 `cfgStale`，关闭弹层后补渲；按 `ESC` 优先关弹窗 → 再关打开的下拉弹层 → 最后才关面板。→ Task 4 Node DOM 测试覆盖。
5. **`vis` 隐藏项所引用的树不可被误裁剪**：`CabinetBase` 的 12 个 `Scene:*` 项挂了 `vis: { key: "Filter:Enable", value: "true" }`，即使当前 `Filter:Enable == false`，`BuildSnapshot` 仍会输出这 12 项供面板前端实时显隐；`mi.Trees` 必须按 `mi.Groups` 内全部 `treeSelect` 项的 `TreeRef` 收集，不可漏掉 `vis` 条件项。→ Task 2 `selfcheck` 覆盖。

---

### Task 1: 数据模型、树解析模块与快照序列化（C# 基础层）

**Files:**
- Create: `SurvivalLog.ModCenter/TreeManifest.cs`
- Modify: `SurvivalLog.ModCenter/Payload.cs:95-190,210-290`
- Modify: `SurvivalLog.ModCenter/Meta.cs:10-65`
- Modify: `SurvivalLog.ModCenter/ThirdParty.cs:48-85,369-440,510-585`
- Test (gitignored): `.superpowers/sdd/2026-12-27-tree-select/selfcheck/selfcheck.csproj` & `Program.cs`

**Interfaces:**
- Consumes: `System.Text.Json.JsonDocument`、`Payload.JsonW.Str`、`ThirdParty.McManifest` / `McItem` / `Project` / `Parse`。
- Produces:
  - `Payload.cs`:
    - `public sealed class TreeNodeInfo`（字段：`Label`, `Value`, `Exclusive`, `Checkable`, `Cols`, `Color`, `Desc`, `Children`；方法：`internal void Write(StringBuilder sb)`）
    - `ModInfo.Trees` (`public Dictionary<string, List<TreeNodeInfo>>`) + `Write` 仅非空输出 `"trees":{...}`
    - `ItemInfo` 新增 `TreeRef` (`string`)、`Tree` (`List<TreeNodeInfo>`)、`Multi` (`bool?`)、`EmptyLabel` (`string`)、`Sep` (`string`)、`Searchable` (`bool?`) + `Write` 仅非空/非默认输出（`"multi":false`、`"searchable":false`、`"sep"` 仅 `!= ","` 时输出）
  - `Meta.cs`:
    - `MetaMod.Trees` (`public Dictionary<string, List<TreeNodeInfo>>`)
    - `MetaItem` 新增 `TreeRef`、`Tree`、`Multiple` (`bool = true`)、`EmptyLabel`、`Sep`、`Searchable` (`bool = true`)
  - `TreeManifest.cs` (`internal static class TreeManifest`):
    - `internal const int MaxDepth = 6;`、`internal const int MaxNodes = 512;`
    - `internal static Dictionary<string, List<TreeNodeInfo>> ParseTrees(JsonElement root, string guid, Action<string> log)`
    - `internal static List<TreeNodeInfo> ParseNodeArray(JsonElement arr, string guid, string treeId, Action<string> log)`
    - `internal static void ParseItemTree(JsonElement ie, ThirdParty.McItem it, string guid, Action<string> log)`
    - `internal static string SanitizeHexColor(string raw)`（仅放行 `#RGB` / `#RRGGBB`，否则 `null`）
    - `internal static bool TryResolveTree(MetaItem it, Dictionary<string, List<TreeNodeInfo>> modTrees, out string resolvedRef, out List<TreeNodeInfo> inlineTree)`
  - `ThirdParty.cs`:
    - `McManifest.Trees` (`internal Dictionary<string, List<TreeNodeInfo>>`)
    - `McItem` 新增 `TreeRef`、`Tree`、`Multiple` (`bool?`)、`EmptyLabel`、`Sep`、`Searchable` (`bool?`)
    - `internal static McManifest ParseForTest(Stream stream, string guid, string dllName = null)`（薄转发私有 `Parse`，供离线 `selfcheck` 直接调用，零行为开销）

- [ ] **Step 1: 建立离线 C# `selfcheck` 失败测试**

创建 `.superpowers/sdd/2026-12-27-tree-select/selfcheck/selfcheck.csproj`（引用 `BepInEx.Core.dll`、link 编译 `Payload.cs`、`Meta.cs`、`TreeManifest.cs`、`ThirdParty.cs` 等最小必需文件或用条件桩替代 `ModCenterPlugin.Log` / `SuiteRoster`）与 `Program.cs`，覆盖以下断言：
1. 读取真实文件 `E:\Game\Mod\survivallog-mods\CabinetBase\SurvivalLog.CabinetBase\modcenter.json`，经 `ThirdParty.ParseForTest` + `ThirdParty.Project` 后：`Trees["officialFurnitureTags"]` 含 2 棵根节点（`食物` `Value="1001"` `Exclusive=true` 含 3 个子分组共 14 叶子；`物资` 无 `Value` 含 19 叶子），12 个 `Scene:*` 条目均为 `Type="treeSelect"`、`TreeRef="officialFurnitureTags"`、`Multiple=true`；多余 `"id"` 字段静默忽略。
2. `TreeNodeInfo` / `ModInfo` / `ItemInfo` 序列化为 JSON 后可用 `JsonDocument.Parse` 重解析，且默认值（`Multiple=true`、`Searchable=true`、`Sep=","`、`Exclusive=false`、空 `Trees`）**不输出对应键**。
3. 深度超过 `6`（7 层嵌套）→ 截断到 depth `0..5` 并记日志；节点总数超过 `512` → 截断至 `512` 并记日志；全空嵌套容器 → 剪枝后不出现在结果中；缺 `label` 节点 → 跳过。
4. `SanitizeHexColor`：`"#E8A33D"` / `"#abc"` 通过；`"red;background:url(x)"` / `"#12345"` / `"rgb(1,2,3)"` 返回 `null`；`cols` 输入 `0` 钳为 `1`、输入 `99` 钳为 `6`。
5. `mcSpec: 1` 与 `mcSpec: 2` 清单包含 `trees` / `treeRef` 时**不解析进 `Trees`**（套件 `mcSpec 3` 专属隔离）。

- [ ] **Step 2: 运行 `selfcheck` 验证当前编译失败（Red）**

Run: `& "E:\Game\Mod\survivallog-mods\sdk\dotnet\dotnet.exe" run --project .superpowers/sdd/2026-12-27-tree-select/selfcheck/selfcheck.csproj`
Expected: FAIL（`TreeManifest` / `TreeNodeInfo` / `ParseForTest` 尚未定义）

- [ ] **Step 3: 实现 `Payload.cs` 的 `TreeNodeInfo` 与 `ModInfo` / `ItemInfo` 序列化增量**

在 `SurvivalLog.ModCenter/Payload.cs` 新增 `TreeNodeInfo` 类及其手写 `Write(StringBuilder)`，按 Spec §2.1–2.2 在 `ModInfo` 增加 `Trees`、在 `ItemInfo` 增加 `TreeRef`/`Tree`/`Multi`/`EmptyLabel`/`Sep`/`Searchable` 的条件输出。

- [ ] **Step 4: 实现 `Meta.cs` 增量字段**

在 `SurvivalLog.ModCenter/Meta.cs` 的 `MetaMod` 增加 `Trees`，在 `MetaItem` 增加 `TreeRef`/`Tree`/`Multiple`（默认 `true`）/`EmptyLabel`/`Sep`/`Searchable`（默认 `true`）。

- [ ] **Step 5: 实现 `SurvivalLog.ModCenter/TreeManifest.cs`**

实现 `ParseTrees`、`ParseNodeArray`（递归深度计数 + 引用传参的总节点计数器 + 空容器剪枝）、`ParseItemTree`（读取 `treeRef`/`tree`/`multiple`/`emptyLabel`/`sep`/`searchable`，`sep` 空/空白归一化为 `null`）、`SanitizeHexColor` 与 `TryResolveTree`。

- [ ] **Step 6: 接线 `SurvivalLog.ModCenter/ThirdParty.cs`**

在 `McManifest` / `McItem` 增加树字段；`Parse` 仅在 `v3` 下调用 `TreeManifest.ParseTrees` 与 `TreeManifest.ParseItemTree`；`Project` / `ToMetaItem` 透传到 `MetaMod` / `MetaItem`；补充 `ParseForTest`；确认 `ThirdParty.Apply`（第三方路径）零改动。

- [ ] **Step 7: 运行 `selfcheck` 与正式 Release 构建（Green）**

Run:
`& "E:\Game\Mod\survivallog-mods\sdk\dotnet\dotnet.exe" run --project .superpowers/sdd/2026-12-27-tree-select/selfcheck/selfcheck.csproj`
`& "E:\Game\Mod\survivallog-mods\sdk\dotnet\dotnet.exe" build SurvivalLog.ModCenter\SurvivalLog.ModCenter.csproj -c Release`
Expected: `selfcheck` 全部断言 PASS；`ModCenter` 构建 0 error。

---

### Task 2: 快照装配、降级校验与引用树裁剪（`ConfigBridge.cs`）

**Files:**
- Modify: `SurvivalLog.ModCenter/TreeManifest.cs`（补充纯静态快照装配辅助，便于离线单测覆盖 `ConfigBridge` 的同类判定逻辑）
- Modify: `SurvivalLog.ModCenter/ConfigBridge.cs:240-270,455-490`
- Test (gitignored): `.superpowers/sdd/2026-12-27-tree-select/selfcheck/Program.cs`

**Interfaces:**
- Consumes: Task 1 的 `MetaMod.Trees`、`MetaItem` 树字段、`TreeManifest.TryResolveTree`、`ItemInfo` / `ModInfo` 增量字段。
- Produces:
  - `TreeManifest.ApplyTreeItem(ItemInfo ii, MetaItem it, Type settingType, Dictionary<string, List<TreeNodeInfo>> modTrees, Action<string> log)`：
    - `it.Type != "treeSelect"` → 直接返回；
    - `settingType != typeof(string)` → 记 warn 日志并保持反射类型返回；
    - `TryResolveTree` 成功 → 置 `ii.T = "treeSelect"`，填 `ii.TreeRef` / `ii.Tree`、`ii.Multi = it.Multiple ? null : false`、`ii.EmptyLabel`、`ii.Sep`（仅 `!= ","` 时）、`ii.Searchable = it.Searchable ? null : false`；
    - `TryResolveTree` 失败 → 记 warn 日志，确保 `ii.T = "str"`（文本降级）。
  - `TreeManifest.CollectReferencedTrees(ModInfo mi, Dictionary<string, List<TreeNodeInfo>> modTrees)`：遍历 `mi.Groups` 内全部 `ItemInfo`（含带 `VisK` 条件显示的项），仅收集被引用的 `TreeRef` 写入 `Dictionary<string, List<TreeNodeInfo>>`；无引用返回 `null`。
  - `ConfigBridge.BuildItem(ConfigFile cfg, MetaItem it, Dictionary<string, List<TreeNodeInfo>> modTrees)` 调用 `TreeManifest.ApplyTreeItem`；`BuildSnapshot` 在 `mi.Groups` 构建完成后调用 `mi.Trees = TreeManifest.CollectReferencedTrees(mi, mm.Trees)`。

- [ ] **Step 1: 在 `selfcheck/Program.cs` 增加 Task 2 失败测试**

追加以下断言：
1. `ApplyTreeItem` 绑定 `typeof(string)` + 有效 `treeRef` → `ii.T == "treeSelect"`、`ii.TreeRef == "officialFurnitureTags"`、`ii.Multi == null`、`ii.Searchable == null`、`ii.Sep == null`。
2. `ApplyTreeItem` 绑定 `typeof(int)` → 记 warn、`ii.T` 保持 `"int"`。
3. `ApplyTreeItem` 绑定 `typeof(string)` + 缺失 `treeRef` 且无内联 `tree` → 记 warn、`ii.T == "str"`。
4. `ApplyTreeItem` 绑定 `typeof(string)` + 缺失 `treeRef` 但有有效内联 `tree` → `ii.T == "treeSelect"`、`ii.TreeRef == null`、`ii.Tree.Count > 0`。
5. `ApplyTreeItem` 配置 `Multiple=false`、`Searchable=false`、`Sep=";"`、`EmptyLabel="未配"` → 快照字段全部精确落位。
6. `CollectReferencedTrees`：mod 定义 `treeA` 与 `treeB`，组内仅有带 `VisK="Filter.Enable"` 的项引用 `treeA`、`treeB` 无引用 → 返回字典仅含 `treeA`（验证 Review Focus #5）。

- [ ] **Step 2: 运行 `selfcheck` 验证失败（Red）**

Run: `& "E:\Game\Mod\survivallog-mods\sdk\dotnet\dotnet.exe" run --project .superpowers/sdd/2026-12-27-tree-select/selfcheck/selfcheck.csproj`
Expected: FAIL（`ApplyTreeItem` / `CollectReferencedTrees` 未定义）

- [ ] **Step 3: 实现 `TreeManifest.ApplyTreeItem` 与 `CollectReferencedTrees`，并接入 `ConfigBridge.cs`**

在 `TreeManifest.cs` 实现两方法；修改 `ConfigBridge.cs` 的 `BuildItem` 签名增加 `mm.Trees` 传入（或内部调用 `TreeManifest.ApplyTreeItem`），在 `BuildSnapshot` 的 `mi.Groups` 循环后赋值 `mi.Trees`。确认 `TrySet` / `HandleSet` 不做任何修改。

- [ ] **Step 4: 运行 `selfcheck` 与正式 Release 构建（Green）**

Run:
`& "E:\Game\Mod\survivallog-mods\sdk\dotnet\dotnet.exe" run --project .superpowers/sdd/2026-12-27-tree-select/selfcheck/selfcheck.csproj`
`& "E:\Game\Mod\survivallog-mods\sdk\dotnet\dotnet.exe" build SurvivalLog.ModCenter\SurvivalLog.ModCenter.csproj -c Release`
Expected: 全部断言 PASS；`ModCenter` 构建 0 error。

---

### Task 3: `treeSelect` 纯逻辑引擎（`panel.js` + Node 单测）

**Files:**
- Modify: `SurvivalLog.ModCenter/panel.js:1520-1540`（在 `ucbHtml` 后、`maintHtml` 前插入 `treeSelect` 纯逻辑与渲染区）
- Test (gitignored): `.superpowers/sdd/2026-12-27-tree-select/ts-logic.test.cjs`

**Interfaces:**
- Consumes: 快照 `m.trees`、`it`（`t: "treeSelect"`, `v`, `treeRef`, `tree`, `multi`, `emptyLabel`, `sep`, `searchable`）。
- Produces（`panel.js` 内部纯函数，并在 `window.__mcTreeApi` 仅无侵入暴露或供 Node harness 加载测试——更干净做法：挂到 `window.__mcDebug` 或单测经 `vm` 执行 `panel.js` 后复用函数，或在 `window.__mcTs` 暴露纯逻辑接口，生产零副作用）:
  - `tsTreeOf(m, it)` → `TreeNode[]`（优先 `m.trees[it.treeRef]`，回退 `it.tree`，否则 `[]`）
  - `tsSepOf(it)` → `string`（默认 `","`）
  - `tsIndex(nodes)` → `{ metaByVal, order, coversByExcl, coveredBy, paths }`：
    - `metaByVal[v]`：树前序首次出现的 `{ label, color, desc }`
    - `order`：去重后的前序全部 `value` 数组
    - `coversByExcl[exclVal]`：该 `exclusive` 节点全部后代 `value` 的 map
    - `coveredBy[val]`：支配 `val` 的所有 `exclusive` 值数组（**值级支配图**，天然支持同 `value` 在多分组重复出现）
  - `tsParse(raw, multi, sep)` → `string[]`（去空白、去空串、保序去重；单选至多 1 项）
  - `tsNormalize(selectedArr, idx)` → `string[]`（剔除被已选 `exclusive` 值覆盖的冗余后代值，保持非冗余项与未知值）
  - `tsSerialize(selectedArr, idx, sep)` → `string`（先规范化，再按 `idx.order` 排已知值 + 末尾按原序拼树外未知值，用 `sep` 无空格拼接）
  - `tsNodeState(node, depth, selectedSet, idx)` → `{ checked, indet, disabled, selCount, totalCount }`（实现 Spec §3.2 完整状态表：`exclusive` 父节点在所有子项全勾满时仍返回 `indet: true, checked: false` 不折算；纯分组按有效 `checkable = node.checkable != null ? !!node.checkable : depth === 0` 判定）
  - `tsApplyAction(action, selectedArr, nodeOrVal, idx, multi)` → 新 `string[]`：
    - `leaf` / `excl` / `plain-parent` / `group` / `pick-single` / `select-all` / `clear` / `remove-val`
    - `select-all`：按 Spec §3.2 规范全选目标集收集，去重并剔除被目标集中 `exclusive` 值覆盖的重复子值
  - `tsFilter(nodes, query)` → 可见路径集合 `visibleMap`（不区分大小写匹配 `label`/`desc`/`value`；命中分组标题时展示其整棵子树；命中叶节点时保留全部祖先）
  - `tsTriggerText(selectedArr, idx, it)` → `{ text, title, empty }`（空态用 `it.emptyLabel || "未选择"`；非空展示前 3 个标签 + 超出 `+N`；未知值展示 `#<val>`）

- [ ] **Step 1: 编写 Node 单测 `.superpowers/sdd/2026-12-27-tree-select/ts-logic.test.cjs`（Red）**

用 Node `vm` 加载 `panel.js` 跑以下断言（直接读取真实 `CabinetBase/SurvivalLog.CabinetBase/modcenter.json` + 合成边界树）：
1. `CabinetBase` 树基础解析与触发文案：`""` → `{ text: "未选择" / 自定义 emptyLabel, empty: true }`；`"1001,1013"` → `"食物, 燃料"`；4 项选中 → 前 3 项 + `" +1"` 且 `title` 含全部 4 项。
2. `exclusive: true` 联动与**不自动折算**：
   - 勾 `食物(1001)`：清除已选的 `1002,1021`，`1002` 与 `1021` 的 `disabled === true`，`食物` 的 `checked === true`；
   - 取消 `食物(1001)`：`食物` 变 `checked: false, indet: false`，`1002` 解锁；
   - 把 `食物` 下全部 14 个叶子全勾满：`食物` 的 `checked === false` 且 `indet === true`（**绝不折算为 `1001`**），序列化仍为 14 个子 ID。
3. **Review Focus #1（重复 `value` 跨分组支配 + 全选无冲突）**：构造树 = `[顶层快捷组(checkable:false, 含 1002 菜品、1013 燃料), 食物(1001, exclusive:true, 含 1002 菜品), 物资(含 1013 燃料、1012 材料)]`：
   - 勾 `1001` 后，快捷组里的 `1002` 同步 `disabled === true`；
   - 点「全选」产出 `"1013,1001,1012"`（去重且不含被 `1001` 覆盖的 `1002`，顺位以前序首次出现为准）。
4. **Review Focus #2（脏态与未知值保护）**：
   - `tsParse(" 1001 , 1002 , 9999 , 1001 ", true, ",")` 保留 `9999`；
   - 渲染时 `1001` 生效且 `1002` 置灰；
   - 再勾选 `1013` 后序列化为 `"1001,1013,9999"`（冗余 `1002` 自动清除、未知 `9999` 保留、无空格）；
   - `remove-val` 移除 `"9999"` → `"1001,1013"`；`clear` → `""`。
5. **纯分组 `checkable` 与半选**：`物资` 选 1/19 → `indet: true`；点 `物资` 复选框 → 全选 19 项（`checked: true`）；再点 → 清空 19 项（保留 `食物` 的已选项）。
6. **单选模式 (`multi: false`)**：`pick-single` 切换值时替换整串为单一值；`clear` → `""`。
7. **搜索过滤**：搜 `"肉"` 仅保留 `食物` → `什么食物` → `肉类`；搜 `"做到"`（命中子分组标题）保留整个 `做到哪一步` 下 3 叶子；搜 `"1013"` 命中 `燃料`；搜 `""` 返回全部可见。

- [ ] **Step 2: 运行单测验证失败（Red）**

Run: `node .superpowers/sdd/2026-12-27-tree-select/ts-logic.test.cjs`
Expected: FAIL（`__mcTs` 尚未实现）

- [ ] **Step 3: 在 `SurvivalLog.ModCenter/panel.js` 实现 `treeSelect` 纯逻辑函数段**

按上述精确接口实现所有 `ts*` 函数，并挂载只读测试入口 `window.__mcTs`（仅纯函数引用，不影响面板任何运行时状态）。

- [ ] **Step 4: 运行 Node 单测验证全部通过（Green）**

Run: `node .superpowers/sdd/2026-12-27-tree-select/ts-logic.test.cjs`
Expected: 全部断言 PASS。

---

### Task 4: `treeSelect` 面板 UI、交互接线与 `prototype.html` 同步

**Files:**
- Modify: `SurvivalLog.ModCenter/panel.js:310-335,1197-1275,1520-1600,1776-1785,3095-3330,3691-3705`
- Modify: `SurvivalLog.ModCenter/prototype.html`（同步 `treeSelect` CSS + DOM 渲染 + 交互接线，并在模拟数据加 1 个多选 33 标签场景 + 1 个单选层级场景）
- Test (gitignored): `.superpowers/sdd/2026-12-27-tree-select/ts-ui.test.cjs`

**Interfaces:**
- Consumes: Task 3 的全部 `ts*` 纯逻辑函数、既有 `sendSet` / `toast` / `closeAllOvrDd` / `flushCfgStale` / `renderCfg(keepDd)` / `__mcEsc` / `maybeReRenderVis`。
- Produces:
  - CSS（`panel.js` `CSS` 串与 `prototype.html` `<style>` 逐字一致）：`.__mc-ts-dd`、`.__mc-ts-btn`、`.__mc-ts-pop`（默认右对齐 `right: 0`，宽度 `min(460px, 72vw)`，深色滚动条）、`.__mc-ts-tools`、`.__mc-ts-selbar`、`.__mc-ts-grp`、`.__mc-ts-ghd`（复选框点击区与标题折叠区分离）、`.__mc-ts-sub`、`.__mc-ts-grid`（`--mc-cols` 控制 1..6 列）、`.__mc-ts-opt`（勾选态/置灰态/单选高亮/色点）、`.__mc-ts-hint`、`.__mc-ts-chip`（未知值可点 `×`）。
  - `ctlHtml(it, gi, ii)` 新增 `it.t === 'treeSelect'` 分支 → 返回 `tsCtlHtml(curMod(), it, gi, ii)`。
  - `tsPlace(widget)`：按 `S.cfg` 边界同时做**水平左右防裁切**与**上下自动翻转 + `maxHeight` 钳制**（复用 `ovrDdPlace` 思路）。
  - `tsCloseAll()` 并入 `closeAllOvrDd()`（同一时刻面板内最多打开一个下拉，互斥 `ovr-dd` / `ucb-dd` / `ts-dd`）。
  - `renderCfg(true)` 与 `flushCfgStale()` 判据扩展为 `S.cfg.querySelector('.__mc-ovr-dd-pop:not([hidden]), .__mc-ts-pop:not([hidden])')`。
  - `__mcEsc(e)` 顺序：`modalOpen()` → 存在打开的下拉（关闭之并 `return`）→ `__mcClose()`。
  - `wireCfg` 接线：
    - 点触发按钮：关闭其他下拉 → 打开/关闭本弹层 → 渲染并 `tsPlace`；
    - 弹层内勾选/全选/清空/单选/未知芯片 `×`：调用 `tsApplyAction` → 更新 `it.v` → 就地更新弹层内容（保持滚动条位置、折叠态与搜索框焦点）+ 就地更新触发按钮文字 → `sendSet(m, it, it.v)` + `toast`（单选点选后自动关弹层；多选点「完成」关弹层）；
    - 点顶层标题行（非复选框区域）：仅切换该组折叠态并就地刷新弹层，不发 `MC_SET`；
    - 搜索输入（`input` 事件）：实时按 `tsFilter` 更新可见性与临时展开态，清空恢复原折叠态。
    - 宿主 `clickThrough` 合规：所有可点元素均为 `<button>` / `<input>` 或显式挂 `data-interactive`。

- [ ] **Step 1: 编写 Node DOM 交互测试 `.superpowers/sdd/2026-12-27-tree-select/ts-ui.test.cjs`（Red）**

构建轻量最小 DOM 桩（支持 `createElement` / `querySelector` / `querySelectorAll` / `addEventListener` / `closest` / `classList` / `hidden` / `getBoundingClientRect`）运行真实 `panel.js`：
1. 注入含 `CabinetBase` 树 + `Scene:Cooking`（`v: "1001,1013"`, `emptyLabel: "不筛选"`）+ 单选项的快照 → 验证触发按钮显示 `"食物, 燃料"`。
2. 点击打开弹层 → 点 `食物` 标题行折叠区 → 不发 `MC_SET`，仅收起子项；点 `食物` 复选框 → 发 `MC_SET` 值为 `"1013"`，弹层仍保持展开。
3. **Review Focus #4（后台推帧守卫）**：弹层展开期间再次调用 `window.__mcRender(snapshot)` → 弹层保持打开（未被销毁），`ST` 记 stale；关闭弹层后补渲触发。
4. **Review Focus #4（ESC 层级）**：弹层打开时调用 `window.__mcEsc({ key: 'Escape' })` → 弹层关闭、面板保持打开；再按一次 `Escape` → 面板关闭。
5. 单选模式点击节点 → 发 `MC_SET` 单一值并自动关闭弹层。

- [ ] **Step 2: 运行 DOM 交互测试验证失败（Red）**

Run: `node .superpowers/sdd/2026-12-27-tree-select/ts-ui.test.cjs`
Expected: FAIL

- [ ] **Step 3: 实现 `panel.js` 的 `treeSelect` CSS、渲染器、事件接线与守卫**

按 Interfaces 逐项落位，确保 ES5 语法风格与 `panel.js` 既有代码一致（`var` / `function` / unicode 转义或 UTF-8 统一），所有可点非原生元素带 `data-interactive`。

- [ ] **Step 4: 同步更新 `SurvivalLog.ModCenter/prototype.html`**

将 `treeSelect` CSS 与渲染/交互逻辑同步到 `prototype.html`，在模拟套件列表加入演示项（含 `CabinetBase` 33 标签多选 + 一个 2 层单选示例），确保浏览器直开可点击验收。

- [ ] **Step 5: 运行全部 JS 测试 + Release 构建 + 语法与目检（Green）**

Run:
`node .superpowers/sdd/2026-12-27-tree-select/ts-logic.test.cjs`
`node .superpowers/sdd/2026-12-27-tree-select/ts-ui.test.cjs`
`& "E:\Game\Mod\survivallog-mods\sdk\dotnet\dotnet.exe" build SurvivalLog.ModCenter\SurvivalLog.ModCenter.csproj -c Release`
Expected: 全部 JS 测试 PASS；`ModCenter` 构建 0 error（确认 `panel.js` 内嵌资源无误）。

---

### Task 5: 文档同步与全链路最终验证

**Files:**
- Modify: `E:\Game\Mod\survivallog-mods\ModCenter\SurvivalLog.ModCenter\DESIGN.md`（登记 `treeSelect` 控件与快照增量）
- Modify: `E:\Game\Mod\survivallog-mods\suite\docs\modcenter-integration-guide.md`（§10.2 补 `trees` 与 `type: "treeSelect"` 字段表与样例）
- Modify: `E:\Game\Mod\survivallog-mods\survivallog-skills\survivallog-manifest\SKILL.md`（字段速查表补 `trees` / `treeSelect`）

- [ ] **Step 1: 同步三份文档**

逐字对齐 Spec §1.2 字段名、默认值、仅套件 `mcSpec 3` 适用范围与旧面板平滑降级为文本框的承诺。

- [ ] **Step 2: 最终全量离线验证**

Run:
`& "E:\Game\Mod\survivallog-mods\sdk\dotnet\dotnet.exe" run --project .superpowers/sdd/2026-12-27-tree-select/selfcheck/selfcheck.csproj`
`node .superpowers/sdd/2026-12-27-tree-select/ts-logic.test.cjs`
`node .superpowers/sdd/2026-12-27-tree-select/ts-ui.test.cjs`
`& "E:\Game\Mod\survivallog-mods\sdk\dotnet\dotnet.exe" build SurvivalLog.ModCenter\SurvivalLog.ModCenter.csproj -c Release`
Expected: 全部 PASS，0 error；确认 `git status` 只包含预期改动文件（无 `.superpowers/` 残留跟踪）。

- [ ] **Step 3: 真机验收清单（部署后由用户或在游戏关闭时执行）**

1. 确认游戏已退出，将 `SurvivalLog.ModCenter\bin\Release\SurvivalLog.ModCenter.dll`（以及 `CabinetBase` 构建产物）部署到 `E:\SteamLibrary\steamapps\common\Survival Log\BepInEx\plugins\`；
2. 启动游戏 → 主菜单「Mod 管理中心」→ 打开「基础·储物柜直达」；
3. 验证 `LogOutput.log` 命中 `SurvivalLog.CabinetBase.modcenter.json` 且无解析告警；
4. 验证 12 个场景均为 `treeSelect` 下拉、切换 `启用标签筛选` 时 `vis` 显隐正常、勾选 `食物(1001)` 置灰下层、取消勾选后细选子项写入 `BepInEx\config\com.local.survivallog.cabinetbase.cfg` 正确、`ESC` 先关弹层再关面板。
