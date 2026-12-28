# ModCenter 通用层级下拉选择（`treeSelect`）设计

日期：2026-12-27 · 状态：待作者批准

## 意图与动因

ModCenter 现有下拉控件只有平铺单选 `sel`，以及写死给特定 mod 的专用控件（`actionOverride` 动作覆盖两级单选、`ucb` 不常用柜子行编辑器），缺少由 `modcenter.json` 声明的通用层级下拉控件，也不支持多选。

新套件 mod（如 `CabinetBase` 的 12 个场景标签筛选）需要在单行配置项内弹出多层级树形下拉，支持多选、大组全选/半选、自带值的父节点覆盖互斥（如勾选「食物 `1001`」后锁灰并替代下层 14 个食物子标签），并把结果以逗号分隔字符串写回 `ConfigEntry<string>`。后续其他套件 mod 也可能存在层级单选或自定义顶层分组（如自行把常用项放进一个独立大组）的需求。

目标：在 `mcSpec 3` 上用**一套通用树形数据结构**同时支持层级多选与层级单选；各 mod 在自己的 `modcenter.json` 声明树定义，ModCenter 零业务硬编码，老版面板平滑降级。

## 目标 / 非目标

**目标**
- 留在 `mcSpec 3` 做纯增量扩展：顶层可复用树池 `trees` + 控件 `type: "treeSelect"`，不升 `mcSpec 4`
- 同一数据结构与控件同时覆盖层级多选（默认 `multiple: true`）与层级单选（`multiple: false`）
- 支持递归多层级节点、纯分组容器（可全选大组 / 纯视觉小标题）、自带值父节点的覆盖互斥（`exclusive: true`）
- 100% 兼容 `CabinetBase/SurvivalLog.CabinetBase/modcenter.json` 已预写的 `trees` + `treeRef` + `type: "treeSelect"` 写法
- 快照按 mod 级透传 `trees`，同一 mod 内多个条目共享一棵树不重复序列化
- 写路径复用现有 `MC_SET` / `ConfigBridge.TrySet`（`ConfigEntry<string>`），零协议破坏

**非目标（反目标）**
- **不做第三方 Tier 1（`mcSpec 1/2`）支持**：仅套件 `mcSpec 3` 生效
- **不做「全勾下层自动折算为父级」**：自带值的父节点与下层子项全集在业务上未必等价（如 `1001` 额外匹配未打标签的冰箱），禁止隐式改写用户选择
- **不做 `presets` 快捷组合机制**：其他 mod 如需常用快捷区，直接在树里定义为一个独立的顶层分组节点即可
- **不做运行时动态树目录通道**（如 `ActionCatalog`）：树数据完全静态声明在各 mod 自己的 `modcenter.json`（与 `ucb` 的 `cabs` 同口径）
- 不改造现有 `actionOverride`、`bagOverride`、`ucb`、`sel`

## 约束

- **向后兼容**：不改 `mcSpec` 版本号（保持 `3`）。老版本 ModCenter 解析到未知顶层字段 `trees` 会忽略，解析到未知 `type: "treeSelect"` 会按 `ConfigEntry<string>` 自然退化为普通文本框（显示 `"1001,1013"`），不会整单报废退回 Tier 0。
- **Payload 只增不改**：`ModInfo.trees` 仅非空时输出；`ItemInfo` 新增字段仅在 `t == "treeSelect"` 且非默认值时输出。手写 `StringBuilder` 序列化（AOT 零反射纪律不变）。
- **容错不炸单**：任何单棵树或单个节点结构畸形只跳该树/该节点并记日志，绝不废整单；引用缺失或绑定到非 `string` entry 时该项降级为普通控件并记日志。
- **后台快照保护**：`treeSelect` 弹出层展开期间，`renderCfg(true)` 必须跳过重建并记 `cfgStale`（与现 `.__mc-ovr-dd-pop` 纪律一致），避免后台错误日志推帧把正在勾选的弹层销毁。
- **对照稿同步**：布局与样式改动需同步维护 `prototype.html` 与 `panel.js`（`DESIGN.md` §4 纪律）。

## 方案选择（Approaches）

| 方案 | 要点 | 取舍 |
|---|---|---|
| **A. `mcSpec 3` 增量 `trees` 池 + 通用 `treeSelect`（选定）** | 顶层 `trees` 存树定义，条目用 `treeRef` 引用（或内联 `tree`）；`multiple` 区分多选/单选；静态随 mod 清单分发 | 老面板平滑退化为文本框、12 个场景零重复序列化、ModCenter 零游戏业务硬编码、直接兼容 `CabinetBase` 现有草案。缺点：树变更需随该 mod 发版（与 `ucb` 一致，可接受） |
| B. ModCenter 内置 `TagTreeCatalog`（专用 `tagTree`） | ModCenter 侧读游戏表或硬编码标签树 | 把特定 mod 的业务域耦合进 ModCenter，且无法服务其他 mod 的层级选择需求。否 |
| C. 升 `mcSpec 4` | 新增协议版本号承接树控件 | 老版 ModCenter 见未知 `mcSpec` 会整单丢弃、整页退化为英文 Tier 0，升级体验差。否 |
| D. 树直接内联到每个 item（不设顶层 `trees` 池） | 每个条目重复写完整节点树 | 12 个场景 × 34 节点 = 408 节点，清单冗长且每次快照推送重复序列化。否 |

选定 **A**。

---

## 1. 清单数据结构（`modcenter.json`，mcSpec 3）

### 1.1 结构概览

```json
{
  "mcSpec": 3,
  "trees": {
    "officialFurnitureTags": [
      {
        "label": "食物",
        "value": "1001",
        "exclusive": true,
        "children": [
          {
            "label": "做到哪一步",
            "cols": 3,
            "children": [
              { "value": "1002", "label": "菜品", "color": "#C97B4A" },
              { "value": "1003", "label": "食材" },
              { "value": "1020", "label": "即食" }
            ]
          }
        ]
      },
      {
        "label": "物资",
        "children": [
          { "value": "1012", "label": "材料" },
          { "value": "1011", "label": "工具" }
        ]
      }
    ]
  },
  "groups": [
    {
      "title": "场景标签筛选",
      "items": [
        {
          "key": "Scene:Cooking",
          "label": "烹饪",
          "badge": "now",
          "type": "treeSelect",
          "treeRef": "officialFurnitureTags",
          "emptyLabel": "不筛选（显示全部柜子）",
          "vis": { "key": "Filter:Enable", "value": "true" }
        }
      ]
    }
  ]
}
```

### 1.2 字段表

| 层 | 字段 | 类型 | 必填 | 默认值 | 语义 |
|---|---|---|---|---|---|
| 顶层 | `trees` | `Record<string, TreeNode[]>` | 否 | — | 树定义复用池；键为非空树标识，值为根节点数组。仅 `mcSpec 3` 解析消费 |
| `TreeNode` | `label` | `string` | 是 | — | 节点显示名；缺或空串则跳过该节点并记日志 |
| | `value` | `string` | 否 | `null` | 选中后写入 cfg 的值（去首尾空白，非空有效）。无 `value` = 纯分组容器；有 `value` 且无 `children` = 叶子选项；有 `value` 且有 `children` = 自带值的父节点 |
| | `exclusive` | `bool` | 否 | `false` | 仅对「自带值的父节点」生效；`true` 表示勾中它后只写父 `value` 并清除/锁灰所有后代值。不因后代全选而自动折算为父 `value` |
| | `checkable` | `bool` | 否 | 顶层 `true`，子层 `false` | 仅对多选模式下的「纯分组容器」生效；`true` 显示组级三态全选复选框（如「物资」），`false` 作为纯视觉标题（如「做到哪一步」或 mod 自建的快捷分组） |
| | `cols` | `int` | 否 | `4` | 该容器下直属叶子网格的列数提示，钳制 `1..6` |
| | `color` | `string` | 否 | `null` | 节点色点（仅接受 `#RGB` / `#RRGGBB` 十六进制，非法忽略防样式注入） |
| | `desc` | `string` | 否 | `null` | 悬停提示文案（`title`） |
| | `children` | `TreeNode[]` | 否 | `null` | 递归子节点 |
| `item` | `type` | `string` | 是 | — | 固定 `"treeSelect"` |
| | `treeRef` | `string` | 二选一 | `null` | 引用顶层 `trees` 中的键名 |
| | `tree` | `TreeNode[]` | 二选一 | `null` | 单次使用的内联树；与 `treeRef` 同时存在时优先有效 `treeRef` |
| | `multiple` | `bool` | 否 | `true` | `true` = 多选；`false` = 层级单选 |
| | `emptyLabel` | `string` | 否 | `"未选择"` | cfg 为空串 `""` 时触发按钮显示的文案 |
| | `sep` | `string` | 否 | `","` | 多选落盘与解析分隔符；空串/纯空白回退 `","` |
| | `searchable` | `bool` | 否 | `true` | 是否在弹出层顶部显示搜索框 |

> 说明：`TreeNode` 里允许存在多余字段（如 `CabinetBase` 草案里的 `"id"`），解析器静默忽略不报错。

### 1.3 解析防线与容错

- 递归深度上限 **6 层**（depth `0..5`），超过深度的 `children` 丢弃并记 warn 日志。
- 单棵树节点总数上限 **512**，超出部分截断并记 warn 日志。
- **空容器剪枝**：解析完成后若某节点既无有效 `value` 又无有效 `children`，递归剪除，避免界面出现空标题。
- **类型与引用校验**（`ConfigBridge.BuildItem`）：
  - cfg entry 必须存在（遵守 `mcSpec 3` 既有 `RequireEntry` 规则）；
  - entry 的 `SettingType` 必须是 `string`，否则记 warn 并按反射类型正常渲染；
  - `treeRef` 在 `mm.Trees` 中找不到且无有效内联 `tree` 时，记 warn 并降级为 `t: "str"`（文本框）。

---

## 2. C# 内部表示与快照契约

### 2.1 `Payload.TreeNodeInfo`（`Meta.cs` 与 `Payload.cs` 共用，同 `ItemInfo.CabInfo` 先例）

- 字段：`Label`、`Value`、`Exclusive`、`Checkable`（`bool?`）、`Cols`（`int?`）、`Color`、`Desc`、`Children`（`List<TreeNodeInfo>`）。
- 手写 `Write(StringBuilder)`：必写 `"label"`；其余字段仅非空/非默认时输出（`exclusive` 仅 `true` 输出，`checkable` 非 null 输出，`cols`/`color`/`desc`/`value`/`children` 非空输出）。

### 2.2 `ModInfo` 与 `ItemInfo` 增量字段

- `ModInfo`：新增 `Dictionary<string, List<TreeNodeInfo>> Trees`。
  - `ConfigBridge.BuildSnapshot` 只把**当前快照可见项实际引用到的 `treeRef`** 复制进 `mi.Trees`，避免无用树进入快照；空字典不输出 `"trees"` 字段。
- `ItemInfo`：当 `T == "treeSelect"` 时携带：
  - `TreeRef` → `"treeRef"`（非空输出）
  - `Tree` → `"tree"`（内联树，非空输出）
  - `Multi`（`bool?`）→ `"multi":false`（仅 `false` 输出，省略等价 `true`）
  - `EmptyLabel` → `"emptyLabel"`（非空输出）
  - `Sep` → `"sep"`（非空且 `!= ","` 时输出）
  - `Searchable`（`bool?`）→ `"searchable":false`（仅 `false` 输出，省略等价 `true`）

### 2.3 涉及 C# 文件清单

- `ThirdParty.cs`：`McManifest` 增 `Trees`、`McItem` 增 `treeRef/tree/multiple/emptyLabel/sep/searchable`；`Parse` 在 `v3` 下解析顶层 `trees` 与条目字段（含深度/节点数上限与空容器剪枝）；`Project` 透传到 `MetaMod`/`MetaItem`。
- `Meta.cs`：`MetaMod` 增 `Trees`，`MetaItem` 增 `TreeRef/Tree/Multiple/EmptyLabel/Sep/Searchable`。
- `Payload.cs`：新增 `TreeNodeInfo`，扩展 `ModInfo.Write` 与 `ItemInfo.Write`。
- `ConfigBridge.cs`：`BuildItem` 校验并输出 `t: "treeSelect"`；`BuildSnapshot` 仅附挂被引用的 `Trees`。`TrySet` / `HandleSet` **无需修改**。

---

## 3. 选择语义、落盘格式与交互规范（`panel.js`）

### 3.1 解析与序列化

- **解析 `it.v`**：
  - 单选（`multi === false`）：`v.trim()` 非空则 `[v.trim()]`，否则 `[]`。
  - 多选（默认）：按 `sep`（默认 `","`）拆分，逐项 `trim()`，去空、去重。
- **序列化写回 cfg**：
  - 按「树前序遍历顺序的已知值 + 末尾保留原序的未知值」用 `sep` 直接拼接（无多余空格，如 `"1001,1013"`，空集合写 `""`），与 `CabinetBasePlugin` 默认值格式完全一致。
  - **提交时机**：每次勾选/取消/全选/清空/移除芯片立即更新本地 `it.v`、就地刷新弹层与按钮文案并发送 `MC_SET`（不触发整块 `renderCfg()`，避免销毁弹层或丢失滚动与搜索焦点）。「完成」按钮仅负责关闭弹层。

### 3.2 多选节点联动规则

- **顶层折叠交互（统一规则）**：所有带 `children` 的顶层节点（depth 0，无论是否自带 `value` 或是否可勾选）均为可折叠分组卡——**点击复选框本身只切换勾选态**，**点击标题行空白/折叠角标切换展开/收起**；弹层打开时默认全部展开。
- **同值多处出现与值级支配（兼容 mod 自建快捷组）**：允许同一 `value` 在树内多处出现（例如某 mod 把高频项放进自建的顶层分组，同时保留在下方主分类里）。面板按**值级支配图**处理联动：记录每个 `exclusive: true` 节点的 `value` 所覆盖的全部后代 `value` 集合；一旦该 `exclusive` 值处于已选集，全树所有命中该覆盖集的节点同步置灰禁点、并在切换/全选/序列化时统一去重与清理冗余子值；同一 `value` 的显示标签、色点与前序序列化顺位以**树前序首次出现**为准。

| 节点类型 | 复选框视觉态 | 点击复选框行为 |
|---|---|---|
| **叶子**（有 `value`，无 `children`） | `[✓]` 在已选集 / `[ ]` 不在；若自身 `value` 命中任一已选 `exclusive` 值的覆盖集则置灰禁点 | 切换自身 `value` 进出已选集 |
| **覆盖父节点**（有 `value`，有 `children`，`exclusive: true`） | `[✓]` 父 `value` 在已选集（子项全置灰禁点，并在组内显示提示条）；`[-]` 父 `value` 不在集且 ≥1 个后代值在集（即使后代全满也保持 `[-]`，**不折算**）；`[ ]` 均不在集 | `[✓]` → 移除父 `value`（解锁子项）；`[ ]` 或 `[-]` → 加入父 `value` 并清除其覆盖集内的所有后代值 |
| **普通带值父节点**（有 `value`，有 `children`，`exclusive` 为 `false`/省略） | `[✓]` / `[ ]` 仅反映自身 `value`（若被更上层已选 `exclusive` 覆盖则置灰禁点） | 独立切换自身 `value`，不影响子项 |
| **可勾选纯分组**（无 `value`，有 `children`，有效 `checkable === true`） | 按本组「规范全选目标集」判定：`[✓]` 全部目标已选；`[-]` 部分已选或有后代已选；`[ ]` 全未选 | `[✓]` → 清除本子树全部后代值；`[ ]` 或 `[-]` → 清除嵌套 `exclusive` 覆盖的冗余后代并选中本组全部规范目标 |
| **不可勾选纯分组**（无 `value`，有 `children`，有效 `checkable === false`） | 无复选框，仅显示分组标题（顶层可带 `已选 N` 计数） | 无复选框（顶层点击标题行折叠/展开；子层作纯小标题） |

> **规范全选目标集定义**（用于可勾选纯分组与顶部「全选」按钮）：从目标节点向下遍历，遇到 `exclusive: true` 且有 `value` 的节点时收录其 `value` 并**停止向其 `children` 递归**；其余节点收录自身 `value`（如有）并继续递归 `children`。最后做去重，并剔除被本次目标集中任一 `exclusive` 值所覆盖的重复子值。
>
> **手改 cfg 脏态兜底**：
> - **父子同存**（如手改 `"1001,1002"`，`1001` 为 `exclusive`）：渲染时以 `1001` 生效为准（父 `[✓]`、子置灰），下次任意交互写回时自动清理冗余的 `1002`。
> - **树外未知值**（如手改 `"1001,9999"`）：开关弹层或勾选其他项时**保留** `9999`，不静默丢弃；在弹层顶部「已选」条展示可点 `×` 删除的 `#9999` 芯片，点击「清空」时一并清除。

### 3.3 单选规则（`multiple: false`）

- 任意带 `value` 的节点可选；点击直接替换为单一 `[node.value]`、发 `MC_SET` 并关闭弹层。
- 顶部工具栏保留搜索框（受 `searchable` 控制）与「清空」按钮，不显示「全选」与「完成」。
- 纯分组容器无复选框，仅作分类标题（顶层仍可折叠）。

### 3.4 搜索、布局与浮层守卫

- **搜索**：大小写不敏感子串匹配节点的 `label`、`desc`、`value`。搜索非空时隐藏不匹配分支并临时展开命中祖先（若某分组标题自身命中，展示其整棵子树）；清空搜索恢复折叠态。
- **触发按钮（收起态）**：放在 `.__mc-ctl` 内（宽同普通控件）；空态显示 `emptyLabel || "未选择"`；非空显示前 3 个已选项标签拼接（超出附 `+N`），完整已选列表放 `title`。
- **弹层定位与尺寸**：
  - 弹层宽度适配多列网格（约 `460px`，窄窗下 `min(460px, 72vw)`），默认右对齐触发按钮（防右侧溢出 `S.cfg`），并在打开时按 `S.cfg` 边界同时做水平防裁切与上下翻转 + `maxHeight` 钳制。
  - 复用统一下拉开关管理：同一时刻面板内最多打开一个下拉（与 `ovr-dd` / `ucb-dd` 互斥）；点外部或按 `ESC` 关闭弹层（`ESC` 优先关弹窗 → 再关打开的下拉弹层 → 最后才关面板）。
  - `renderCfg(true)` 与 `flushCfgStale()` 同时检查打开的 `treeSelect` 弹层，避免后台快照推帧销毁正在操作的弹层。

---

## 4. 留给实施阶段的细节

- CSS 具体色值、间距、阴影与深色滚动条样式沿用 `panel.js` 现有 `--mc-*` 变量体系，并同步落到 `prototype.html`。
- 节点折叠状态仅在单次弹层打开周期内或按 item 内存态保持（不持久化到 cfg）。
- 文档同步：实施完成后更新 `suite/docs/modcenter-integration-guide.md` §10.2、`survivallog-skills/survivallog-manifest/SKILL.md` 及 `SurvivalLog.ModCenter/DESIGN.md`。
