# ModCenter 发布阶段支持设计（开发 → 预览 → 正式）

日期：2026-11-29 · 状态：已批准（作者同日要求出实施计划）

## 意图与动因

套件 mod 目前只有一个状态：版本一经 `release.ps1` 发出就进 COS 公开区，全体玩家立刻可见、可装。作者希望新版本先给粉丝群抢先体验和测试，确认稳定后再面向全体玩家；开发中的版本不对外。

为此给每个版本引入三个阶段：**开发 dev → 预览 preview → 正式 release**。

> **这是临时方案。** 后续计划改为服务器后端统一管控更新、预览与发布（含账号权限）。
> 本设计只求最小可用，不为后端铺路的抽象一律不做。

**成功判据**

- 作者用两条命令完成"发预览"和"转正"；各仓现有的 `release.ps1` 一行不改。
- 没填秘钥的玩家，面板与 v2.4.0 一致（只多一个「预览」入口），看不到任何预览内容；≤v2.4.0 的旧客户端行为不变。
- 粉丝填一次秘钥即可看到并更新到预览版 mod；版本转正后他们无感。
- 作者本机打开开发开关后，未发布的自制 mod 出现在套件列表。

## 目标 / 非目标

**目标**

- 同一个版本号依次走完三个阶段；转正只改状态，不重新构建、不换版本号
- 预览版只对填了秘钥的面板可见、可更新；秘钥是作者发到粉丝群的一个共用口令
- 开发阶段只在本地，不上 COS；作者本机的面板可打开"开发状态"，把未发布的自制 mod 显示进套件列表
- COS 公开面文件语义不变（只含正式版），旧客户端零影响
- 发布侧新增两个共享脚本：发预览、转正

**非目标（反目标）**

- **不做 COS 开发区**（开发版上 COS 自测）：作者裁定，管理开发秘钥太麻烦
- 不做一人一号、秘钥吊销、使用统计、账号权限
- 不给预览包加密。秘钥只是"面板里列不列"的门槛，知道 URL 的人仍可下载预览 zip
- 不做后端服务
- 不改各仓 `release.ps1`，不改 mcSpec 2 清单格式
- 安装器、N 网、发版物料、套件 `publish.ps1` 不动（由此带来一条纪律要求，见第 3 节末尾"安装器注意事项"）
- ModCenter 自身不发预览版（约定，不写代码拦截）；预览版面板一旦损坏，粉丝无法在游戏内自救
- 不做自动转正、定时转正、转正审批

## 现状（关键事实）

- **COS 公开面四件**（桶 `survival-log-1302318873`，公有读私有写，无后端）：桶根 `suite.json`（套件名单唯一来源）、`mods/<M>/update.json`（mod/version/asset/md5/gamekb/notes）、`mods/<M>/versions.json`（版本台账）、`mods/<M>/*.zip`。已发布 14 个 mod，全部是正式版。
- **客户端只读 COS**（v2.4.0 起不碰 GitHub）：`RepoClient.FetchSuite` 一轮 1 次直拉桶根 `suite.json`；`SuiteRoster` 是名单的内存驻留副本，落盘 `BepInEx\ModCenter\suite-cache.json`；`ConfigBridge.StartRepoFetch` 起后台拉取，`RepoHarvest`（Kind 1）收割后 `SuiteRoster.ApplyFromFetch` + 推快照与 `MC_REPO_DATA`。
- **名单驱动一切**：套件列表 = `EnumeratePageMods` 遍历 `SuiteRoster.Entries`；名单外的已装 mod 落第三方列表（如未发布的 PreDisasterLoot 现在就在第三方区）；冲突体检、错误日志分组、排序名单都按名单命中判定。
- **版本台账**：`MC_VER_GET` → `RepoClient.FetchVersions(repoKey)` 拉公开 `versions.json` → `VersionCatalog` 会话缓存 → `MC_VER_DATA`。
- **面板**：头部按钮顺序为「检查更新」「错误日志」✕；侧栏行由快照 `mods` 渲染并按中文名排序；更新/安装确认窗 `openRepoModal`、可用更新列表 `updListModalHtml`、版本弹窗 `openVerModal`。
- **面板原型稿已停更**：`SurvivalLog.ModCenter\prototype.html` 最后改动在 2026-11-08（v2.1.1），没有「错误日志」按钮、版本选择和可用更新弹窗。v2.4.0 的错误面板当时是在 `docs\superpowers\specs\` 下另做的局部原型。
- **发布侧**：18 个仓各有一份 `release.ps1`，内容已分叉（76–164 行，含各自的 cfg 归一等打包细节）。18 份都支持 `-PackageOnly`：跳过 CHANGELOG 节、干净树、确认这类发版门槛，只编译、打包、写 update.json，不发 GitHub、不传 COS；各仓自己的版本权威核对照跑（DailySurprise 核对的是 `Core\Ds.cs`），它的美术门槛在 `-PackageOnly` 下也照跑。产物路径一致：zip = `<仓>\release\SurvivalLog.<M>_v<版本>.zip`，update.json = `%TEMP%\update.json`。已发布的 14 个仓在此之上都带 notes 并会写版本台账；已退役的 BackpackExpand / CabinetBurden / CabinetSize 三份脚本较旧（update.json 无 notes、不传 COS），不在本设计支持范围。
- **共享助手**：`suite\tools\suite-common.ps1`（`Read-CosJson` / `Get-ModIdentity` / `New-SuiteRow` / `Upsert-SuiteRow` / `Upload-File` 等）、`sync-cos.ps1`、套件根 `publish-index.ps1`（按桶内 `mods/` 目录全量重建公开 `suite.json`；对只有 zip 没有 update.json 的目录已按"跳过"处理）。
- **套件发版**（`suite\tools\publish.ps1`）：安装器按 `suite\version.json` 的 `pins` 决定各 mod 的版本——钉了的复用该仓 `release\` 下已发的该版 zip（不拉取、不重建），没钉的 `git pull` 后按仓内 csproj `<Version>` 重新 `-PackageOnly` 打包。它不看 COS 上哪个版本是正式版。当前 12 个 mod 全部钉版。
- **GitHub tag**：各仓 `release.ps1` 的 `gh release create` 不带 `--target`，tag 落在远端默认分支当时的 HEAD。
- **凭据先例**：`suite\tools\secrets\`（`coscli.yaml`、`nexus_api_key.txt`），`suite\.gitignore` 已忽略该目录。
- **skill 仓库**：`survivallog-release` 与 `survivallog-cos` 的权威副本在 `survivallog-mods\survivallog-skills\`（远端 `survivallog-mods/survivallog-skills`，已 push）。`~/.agents/skills/` 下这两个 skill 的 junction 目前指向 `C:\Users\wangk\.agents\skills-survivallog\`——同一远端的落后克隆（少 6 个提交），内容暂时相同；另外三个 skill 的 junction 指向权威副本。
- **旧客户端**（≤v2.4.0）直接读公开 `suite.json` 且不做任何过滤：公开文件里只要出现预览行，旧版玩家立刻可见。

## 约束

- 公开面四件的语义保持"只有正式版"。预览信息一律放在公开面之外。
- 协议只增不改：新增字段全部可选、缺省不输出；老面板配新 C#、新面板配老 C# 均不破。
- 沿用既有纪律：AOT 手写 JSON 序列化、主线程唯一读写名单与 pending、HTTP 全部在后台线程、失败降级不抛。
- 版本比较沿用现有 `RepoDecision.CompareVersions`；面板只在"远端版本 > 本地版本"时提示更新。
- 版本号只由作者定（硬规则 1）；本设计不指定 ModCenter 新版的版本号。
- PowerShell 5.1 坑位沿用现有共享脚本做法：UTF-8 带 BOM、`$ErrorActionPreference = 'Continue'` + 逐调用判 `$LASTEXITCODE`、JSON 按字节读再按 UTF-8 解、`coscli cp` 目标写完整对象路径。
- 预览区里的对象只经由本设计的两个脚本增删，不手工删（`survivallog-cos` 铁律）——换秘钥时的整目录复制与删旧目录除外（§2）；脚本内删除桶内对象须经确认。
- `ConfigBridge.cs`（2999 行）与 `panel.js`（3158 行）已是存量超限文件：只做必要接线，新逻辑落新文件。
- 新 UI 按 `ui-ux-pro-max` skill 走，并先出可视原型目检、定稿后回写 `panel.js`。`prototype.html` 已停更，沿用 2026-11-21 的先例：在 `docs\superpowers\specs\` 下另做局部原型，只画本次新增的部分。
- skill 文档以 `survivallog-mods\survivallog-skills\` 仓为准：改动必须落在该仓、提交并 push 到 GitHub（`survivallog-mods/survivallog-skills`），不能只改本地（作者要求）。

## 方案选择

### 预览信息放哪、秘钥怎么校验

| 方案 | 要点 | 取舍 |
|---|---|---|
| **A. 秘钥路径门控的预览根（选定）** | 公开面不动；预览名单放 `preview/<sha256(秘钥)>/` 下。面板拿秘钥去拉，200 = 有效，404 = 无效 | 校验不需要额外逻辑；dll 内无秘密；换秘钥挪文件即可；预览名单不公开。代价：发布脚本要读本机秘钥文件 |
| B. 公开 `suite.json` 加 `preview` 数组 + dll 内置口令哈希 | 改动最少 | 预览名单和发版说明对所有人可见；口令泄露只能靠发新版 ModCenter 轮换 |
| C. 一人一号、可吊销 | 每个粉丝独立秘钥 | 作者裁定：现阶段不做限制，秘钥只发粉丝群 |

### 开发阶段怎么处理

| 方案 | 要点 | 取舍 |
|---|---|---|
| **A. 只在本地 + cfg 开关显示（选定）** | 开发版不上 COS；本机 cfg 打开开发开关后，未发布的自制 mod 进套件列表 | 零服务端改动。代价：COS 下载链路无法抢在粉丝前面单独自测 |
| B. COS 开发区（开发秘钥门控） | 开发版可上 COS 走完整链路自测 | 要多管一个开发秘钥，作者否决 |
| C. 读本机套件目录列出所有仓（含未安装） | 面板即套件总览 | 是一个新功能，超出本次范围 |

### 发布脚本放哪

| 方案 | 要点 | 取舍 |
|---|---|---|
| **A. 新增共享脚本（选定）** | `suite\tools\stage.ps1`、`promote.ps1`，调用各仓现成的 `release.ps1 -PackageOnly` 拿包 | 打包细节已分叉，必须留在各仓；阶段逻辑只写一份 |
| B. 18 份 `release.ps1` 各加 `-Stage` 参数 | 一步到位 | 18 个仓逐个改、逐个提交，新建 mod 还要记得带上 |

### 转正方式

| 方案 | 要点 | 取舍 |
|---|---|---|
| **A. 同版本原地转正（选定）** | 预览包就是正式包，转正只改状态 | 粉丝无感；只有缺陷修复才发新版本 |
| B. 转正必须发新版本 | 流程统一 | 同一份代码换号重发，粉丝白白更新一次 |

## 设计

### 1. 阶段模型

| 阶段 | 版本在哪 | 谁看得到 | 怎么推进 |
|---|---|---|---|
| 开发 dev | 仅本机（源码 + 本地构建的 dll） | 作者 | `stage.ps1 -Stage preview` 发预览 |
| 预览 preview | COS 预览区 + zip 在公开目录 | 填了秘钥的面板 | `promote.ps1` 转正 |
| 正式 release | COS 公开区（现有四件） | 所有玩家 | — |

规则：

- **同一个版本号走完三个阶段**。转正不重新构建、不换版本号，只把该版本的描述信息从预览区搬到公开区。
- **每次重新发布都换版本号**（含预览迭代）。面板只在远端版本大于本地时提示更新，同版本重发粉丝收不到。
- **已发布 mod 的新版本进预览时**，普通玩家不受影响，继续用上一个正式版；填了秘钥的粉丝看到更新提示。
- **跳过预览直接发正式版**照旧用 `release.ps1 -Yes`（热修复等场景）。
- **"初始默认 dev"是隐式的**：没发布过就是开发阶段，仓内不放任何标记。
- 版本不高于正式版的预览信息一律被面板忽略（直发正式版或转正后的残留记录不会生效）。

### 2. COS 布局与秘钥

**预览根**：`<CosBase>/preview/<秘钥哈希>/`，`<秘钥哈希>` = 秘钥去首尾空白后 UTF-8 的 SHA-256，小写十六进制。

| 对象 | 内容 | 谁写 |
|---|---|---|
| `preview/<哈希>/suite.json` | 与公开 `suite.json` 同构（`schema`/`generatedAt`/`mods[]`），只列"有预览版本的 mod" | `stage.ps1` / `promote.ps1` |
| `preview/<哈希>/mods/<M>/update.json` | 与公开 update.json 同一契约（五字段 + notes），指最新预览版本 | `stage.ps1` |
| `preview/<哈希>/mods/<M>/versions.json` | 只含发到过预览区的版本行（`version`/`date`/`notes`/`asset`/`md5`/`gamekb`/`commit`） | `stage.ps1` |
| `mods/<M>/<asset>.zip` | 预览 zip 放在公开目录，与正式包同址 | `stage.ps1` |

**秘钥**

- 一个由作者发到粉丝群的口令。本地存 `suite\tools\secrets\preview-key.txt`（单行，不入 git）。
- 首次运行 `stage.ps1` 时若文件不存在，自动生成一个 10 位口令（字符集 `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`，去掉易混淆的 0/O/1/I），写入文件并**只打印这一次**。
- **校验就是拉取本身**：面板 `GET preview/<哈希>/suite.json`，200 = 秘钥有效，404 = 秘钥无效，其余（超时、5xx、解析失败）= 本次没拿到。预览根的 `suite.json` 即使没有内容也要保留（`mods: []`），删掉它等于让所有粉丝的秘钥失效。
- **换秘钥**：把 `preview/<旧哈希>/` 整目录复制到 `preview/<新哈希>/`，更新本地秘钥文件，再删旧目录。持旧秘钥的粉丝会看到"预览秘钥已失效"。命令写进 `survivallog-cos` skill，不做专门脚本。
- 秘钥原文不进日志、不进快照；面板与日志只出现"开/关/失效"状态。

### 3. 发布侧

#### `suite\tools\stage.ps1`（发预览 / 撤出预览）

```
.\stage.ps1 -Mod <M> -Stage preview [-Yes] [-DryRun] [-Force]
.\stage.ps1 -Mod <M> -Remove [-Yes] [-DryRun]
```

发预览时 `-Stage` 目前只接受 `preview`（显式写出意图，日后加阶段不用改用法）；省略时等同 `preview`（发预览是 `-Remove` 之外唯一的分支）。`-DryRun` 走完门槛与打包但不传任何对象。

**撤出预览**（`-Remove`）**：按固定顺序清理——预览 versions.json → 预览 `suite.json` 中该行（文件保留）→ 预览 update.json 最后（它是"在预览区"的标记，留到最后，中断后的重跑才能走完整条链）；只删确认存在的对象。对残留感知：update.json 不在但台账或名单行还在 → 同样清理。会删桶内对象，无 `-Yes` 时先列出再询问；`-DryRun` 只列不删。

**发预览步骤**

1. **取版本**：读 `<仓>\SurvivalLog.<M>\...csproj` 的 `<Version>`。各仓的版本权威核对和自有门槛不在这里重做，交给第 3 步的 `release.ps1 -PackageOnly`。
2. **门槛**（不过即拒）：
   - `CHANGELOG.md` 有 `## v<版本>` 节，且没有 `## v<` 占位节；
   - 工作区干净（`CHANGELOG.md` 的未提交改动放行）；
   - 当前分支有上游且没有未推送的提交（先 `git fetch`，再比对 `@{u}..HEAD`）——转正时 GitHub tag 要打在这个 commit 上；
   - 版本必须高于公开 `mods/<M>/update.json` 的版本（公开没有则放行）——不得覆盖已发布版本的同名 zip；
   - 该版本不在预览台账里（在则拒绝，两种文案：预览 `suite.json` 行已是该版本 = 已完整发出 → 提示升版本号；否则 = 上次上传中断 → 提示加 `-Force` 续传；`-Force` 两者都可覆盖）。
3. **打包**：以子进程运行 `<仓>\release.ps1 -PackageOnly`，判退出码；校验 `%TEMP%\update.json` 的 `version` 等于 csproj 版本、`asset` 等于 zip 文件名。
4. **确认**（无 `-Yes` 时）：打印 mod、版本、目标路径，Y/N。
5. **上传**，zip 先、其余后（中途失败时预览区不出现指向缺失 zip 的记录）：
   - zip → `mods/<M>/<asset>`；
   - update.json → `preview/<哈希>/mods/<M>/update.json`；
   - 预览台账：读旧表（404 = 新建），剔除同版本行，新行插顶（`date` = 当天，`commit` = 构建所在 commit 的完整 sha），上传；
   - 预览 `suite.json`：读旧表（404 = 初始化为空表并上传），按 `mod` 原地替换或追加一行（`New-SuiteRow` 构造，身份取自 `Get-ModIdentity`），上传。
6. 打印结果：`<M> v<版本> 已发到预览区`，以及一句安装器提醒（见本节末尾）。

不碰 GitHub、不碰公开面四件。失败即抛错；重跑同一命令即可，若失败发生在预览台账已上传之后，重跑需加 `-Force`（门槛 7 的拒绝文案会说明）。

#### `suite\tools\promote.ps1`（转正）

```
.\promote.ps1 -Mod <M> [-Yes] [-DryRun]
```

把 `<M>` 在预览区的最新版本原样转为正式版。步骤：

1. 读预览区 `update.json`。不存在时：若该 mod 在预览区还有残留（预览 versions.json 存在，或预览 `suite.json` 里还有它的行）→ 打印"预览区有残留记录，仅清理"，只执行第 5 步后退出；否则 → "该 mod 不在预览区"，退出。
2. 读公开 `update.json`：
   - 预览版本 **低于** 公开版本 → 这是过期记录（期间直发过更新的正式版），不转正，只执行第 5 步清理后退出；
   - **等于** → 可能是上次转正中途失败，也可能已完整转正。不跳步：照常执行第 4 步（各步幂等）后再执行第 5 步清理。
3. **取 zip**：本地 `<仓>\release\<asset>` 存在且 MD5 一致就用它；否则从 COS `mods/<M>/<asset>` 下载并校验 MD5。
4. **转正**，顺序固定，任一步失败重跑即可：
   1. GitHub release：tag `v<版本>` 不存在 → `gh release create`，资产 = zip + update.json，正文 = update.json 的 notes（与各仓 `release.ps1` 第 6 步同款）。**tag 用 `--target` 指向预览台账行记录的构建 commit**，保证 `v<版本>` 对应产出该 zip 的源码——发预览到转正之间作者会继续提交，远端 HEAD 已经前移。台账行没有 `commit` 时退回现状做法并打印警告。tag 已存在时先用 `gh release view <tag> --json assets` 核对：两个资产齐全则跳过；缺任一则 `gh release upload <tag> <zip> <update.json> --clobber` 补传——`gh release create` 不是原子操作（先建 release 再传资产），资产传一半失败会留下没有资产的 release。
   2. 公开 `mods/<M>/update.json` ← 预览区那份原样上传。
   3. 公开 `versions.json`：已有该版本行则不动；否则剔除同版本行后把新行插顶（`date` = 转正当天）并上传。
   4. 公开 `suite.json`：`Upsert-SuiteRow (New-SuiteRow …)`。
5. **清理预览区**，固定顺序、update.json 最后删（它是"在预览区"的标记，留到最后，中断后的重跑才能走完整条链）：① 预览 versions.json → ② 从预览 `suite.json` 移除该行（文件保留）→ ③ 预览 update.json。只删确认存在的对象。

整个操作只在开始前确认一次：无 `-Yes` 时，在第一个写操作之前列出将创建的 GitHub release、将上传的公开对象、将删除的预览对象，再询问；拒绝则不做任何改动。`-DryRun` 不询问。`-Mod` 与 `stage.ps1` 同款按仓目录真实大小写规范化（转正路径上仓目录不存在即拒绝）；公开 `suite.json` 行的身份在确认之前算好，本地失败不会留下半转正状态。
6. 打印结果：`<M> v<版本> 已转正`。转正脚本自己维护了公开 `suite.json` 行，**不需要再跑 `publish-index.ps1`**。

只在预览区存在过的更早预览版本（如 1.1.0、1.1.1 预览后转正 1.1.2）随清理一起消失，不进公开台账；装着它们的粉丝会看到更新到转正版本。

#### 与现有脚本的关系

- 各仓 `release.ps1`、`sync-cos.ps1`、`publish-index.ps1`、`migrate-cos.ps1` **均不改**。`publish-index.ps1` 对"只有 zip 没有 update.json"的预览 mod 继续按现状跳过并提示。
- `suite-common.ps1` 增三个助手：读秘钥并算哈希、拼预览根 URL、`Upsert-SuiteRow` 增加可选的目标路径参数（缺省行为不变）。
- `coscli` 会在当前目录留下 `coscli_output\`：两个脚本调用前 `Push-Location $env:TEMP`，结束后还原，避免弄脏 suite 工作区。
- 发布顺序：先发含本功能的 ModCenter 新版，再发第一个预览版（旧版面板读不到预览区）。

**安装器注意事项（不改脚本，靠纪律）**

套件发版按 `suite\version.json` 的 `pins` 取版本，不看阶段。预览中的 mod 在 `pins` 里必须钉在它的正式版本上，不能写成预览版本，也不能删掉钉版——否则安装器会把预览版（该仓 `release\` 下恰好有同名 zip）打进给全体玩家的套件。这与现有"仓内有未发版版本时继续钉旧版"的做法是同一类纪律。`stage.ps1` 每次发预览成功后打印这句提醒，`survivallog-release` skill 同步写明。

### 4. 客户端：名单

**cfg**（绑定在 `ModCenterPlugin.Load`）

| 节.键 | 默认 | 说明 |
|---|---|---|
| `Preview.Key` | 空 | 预览秘钥。空 = 只看正式版 |
| `Debug.DevChannel` | false | 开发状态开关，仅作者本机用 |

**`RepoClient`**

- `UpdateInfo.Stage`（null = 正式，`"preview"` = 来自预览区）、`VersionInfo.Stage`。
- `PreviewRootOf(key)`：`CosBase + "/preview/" + 哈希`。
- `FetchPreview(key)`：返回状态 200 / 404 / 0（其余失败）+ 行列表。**200 且零行是合法结果**（秘钥有效但预览区为空），因此不能复用 `FetchSuite` 的"零行即失败"判定。行解析与 `FetchSuite` 同款，`assetUrl` 同样重写为公开目录 zip 直连，并标 `Stage = "preview"`。
- `FetchVersionsEx(repoKey, root = null)`：可选根路径，供预览台账使用（原 `FetchVersions` 薄封装已删除）。

**`SuiteRoster`**

- 内存分两张表：正式行、预览行。对外 `Entries` 是合并后的生效名单，`Ready` = 正式表非空。
- **合并规则**：以正式行为底；预览行按 `mod` 匹配——正式表有同名且预览版本 **高于** 正式版本时替换该行，不高于（相等或更低）则忽略；正式表没有则追加。版本不可解析时按"高于"处理。
- 缓存文件 `suite-cache.json` 增一个顶层 `preview` 数组存预览行（`mods` 仍只有正式行；预览行为空时不写出该数组）。旧版客户端只读 `mods`，不受影响。
- `LoadCache` 时若 `Preview.Key` 为空，忽略缓存里的预览行。

**检查更新流程**（`StartRepoFetch` 后台段）

| 公开 `suite.json` | 预览根 | 结果 |
|---|---|---|
| 拉到 | 未配秘钥 | 与现状完全一致 |
| 拉到 | 200 | 生效名单 = 正式行 + 预览行；预览状态 = 开 |
| 拉到 | 404 | 生效名单 = 仅正式行；预览状态 = 失效；此前是"开"则弹一次提示 |
| 拉到 | 超时/5xx/解析失败 | 沿用上一次成功的预览行，预览状态不变，不提示 |
| 没拉到 | 不请求 | 与现状一致（用缓存名单） |

有秘钥时一轮检查多 1 次请求（共 2 次）。失效状态下每轮仍然请求预览根，预览根恢复后自动回到"开"。

**激活与关闭**（新文件 `PreviewChannel.cs` 承载，`ConfigBridge` 只接线）

- `MC_PREVIEW_SET {key}`：去首尾空白；写入 cfg 并落盘；立即起一轮检查，**不受 60 秒冷却限制**。若已有检查在跑，等它结束后自动再起一轮。结果通过 `MC_PREVIEW_RESULT` 事件（`state` = `"on"` / `"invalid"` / `"failed"`，只在激活触发的那一轮推送；`failed` = 本轮没拿到）、快照的 `self.preview` 与 toast 回报。收割时若发现秘钥在检查期间被换过（本轮用的哈希与当前不一致），本轮的预览结果作废，等新一轮。
- `MC_PREVIEW_CLEAR`：清空 cfg 并落盘；丢弃内存中的预览行并重写缓存；清掉受影响 mod 的版本台账缓存；推快照与仓库数据。
- 收割时若发现 cfg 里的秘钥已被清空，丢弃本轮预览结果（防关闭与后台拉取竞态）。
- 启动时首轮检查完成前：有秘钥且缓存里有预览行 → 先按"开"显示，首轮检查后校正。
- 离线、或缓存里没有预览行时，有秘钥的面板在首轮检查完成前显示「预览」且不提示（「预览已开启」只在激活那一轮提示）。
- `self.preview` 取值：未配秘钥不输出；`"on"`；`"invalid"`。

**`RepoRow.Stage` → `RepoRowInfo.Stage`**：预览行输出 `"preview"`，正式行不输出。`MC_REPO_DATA` 与 `MC_UPDATES_READY` 的行都带上。

### 5. 客户端：开发状态

`Debug.DevChannel = true` 时：

- `EnumeratePageMods` 在名单行之后追加：已加载、GUID 以 `com.local.survivallog.` 开头、不在名单里、不是 ModCenter 自身、不是探针的插件，各产一行。显示名与简介取该 mod 内嵌清单的 `display`/`summary`，缺项回退插件名。快照 `mods[].stage = "dev"`。
- `BuildTp` 同时跳过这些插件，它们不再出现在第三方区。
- 这些行的配置页走现有套件投影（mcSpec 2 清单生效）；**改值、启停、卸载沿用第三方路由**，与"名单未就绪时的补偿行"相同，不新写路由。
- 快照 `self.dev = true`。预览内容在任何状态下都需要秘钥，开发开关不放宽它。

### 6. 面板

**头部**

- 「错误日志」右侧、「✕」左侧加一个低强调按钮「预览」。文案随状态：未开 = `预览`；已开 = `预览已开启`（琥珀色，与"有新版本"同色系）；失效 = `预览已失效`。
- 版本行末尾加小标记：`v2.x.x · 多数改动即时生效 · 开发`（仅 `self.dev` 时出现）。

**「预览」弹窗**（点头部按钮）

| 状态 | 内容 | 按钮 |
|---|---|---|
| 未开 | 一句话说明 + 秘钥输入框（提示"注意大小写"） | 取消 / 激活 |
| 验证中 | 输入框与按钮禁用，按钮文案 `验证中…` | — |
| 已开 | "预览已开启。列表里带「预览」标记的就是预览版。" | 关闭 / 关闭预览 |
| 失效 | 红字"秘钥不对，核对后再试" + 输入框 | 取消 / 激活 |

说明文案：`输入作者发的秘钥，就能在列表里看到预览版 mod 并更新。预览版可能不稳定，遇到问题请反馈给作者。` 发出后 10 秒没收到新快照，显示"验证失败，稍后再试"。

**标记**

- 侧栏行名字后：`预览`（琥珀小标签）/ `开发`（中性灰小标签）；正式版无标记。预览版 mod 留在套件列表原排序位置，不单分组。
- 版本号旁：凡是显示预览版版本号的地方，版本号右侧带 `预览` 标签——详情页标题行、更新/安装确认窗、可用更新列表、安装旧版本确认窗、版本列表的预览版本行；下载就绪的提示文字里版本号后缀「（预览）」。
- 更新/安装确认窗：版本对比下方加一行"这是预览版，可能不稳定，遇到问题请反馈给作者。"
- 详情页标题行是否带标签由实现者定。

**toast（C# 推送）**

| 场景 | 主文案 | 副文案 |
|---|---|---|
| 激活成功 | 预览已开启 | 列表里带「预览」标记的是预览版 |
| 激活时秘钥无效 | 秘钥不对 | 核对后再试 |
| 检查中发现秘钥失效 | 预览秘钥已失效 | 只显示正式版；可点右上角「预览」重新输入 |
| 关闭预览 | 已关闭预览 | — |

**可视原型**：`docs\superpowers\specs\2026-11-29-release-stages-prototype.html`，独立浏览器可开，画头部三种状态与开发标记、「预览」弹窗四种状态、侧栏行标签、确认窗与版本列表里的标签和提示。CSS 与 DOM 定稿后回写 `panel.js`。

### 7. 协议增量

| 方向 | 位置 | 字段 | 取值 |
|---|---|---|---|
| C# → 面板 | 快照 | `self.preview` | `"on"` / `"invalid"`；未配秘钥不输出 |
| | 快照 | `self.dev` | `true`；否则不输出 |
| | 快照 | `mods[].stage` | `"preview"` / `"dev"`；正式版不输出 |
| | `MC_REPO_DATA` | `rows[].stage` | `"preview"`；否则不输出 |
| | `MC_UPDATES_READY` | `rows[].stage` | 同上 |
| | `MC_VER_DATA` | `versions[].stage` | 同上 |
| | `MC_PREVIEW_RESULT` | `state` | `"on"` / `"invalid"` / `"failed"`；仅激活触发的那一轮推送 |
| 面板 → C# | outbox | `MC_PREVIEW_SET {key}` | 激活 |
| | outbox | `MC_PREVIEW_CLEAR` | 关闭 |

### 8. 版本台账（预览 mod 的「选择版本」）

- `MC_VER_GET` 命中预览行时，后台拉两份：公开 `mods/<M>/versions.json` 与 `preview/<哈希>/mods/<M>/versions.json`（后者 404 视为空）。
- 合并后按版本号从新到旧排列（新 → 旧；被弃用的旧预览版不会排在更新的正式版上面）。无法解析的版本号保持原相对顺序排在末尾。预览行标 `stage = "preview"`。公开台账 404 视为空表（只发过预览、从未正式发布的新 mod 没有公开台账）。
- 预览台账只存发到过预览区的版本，不复制公开行，所以公开区新发的正式版不会在预览用户的版本列表里缺席。
- `MC_UPD_VER` 不变：台账里的版本都从公开 zip 目录下载。

### 9. 文档同步

- `SurvivalLog.ModCenter/DESIGN.md`：新增"发布阶段"一节；组件清单补 `PreviewChannel.cs` 与两个发布脚本；协议全表补两条入向消息与新字段。
- `SurvivalLog.ModCenter/CHANGELOG.md` 的 `## 未发布` 节：按现有格式写玩家可感知的变化；版本号与定号由作者决定。
- `SurvivalLog.ModCenter/README.md` 第五节 cfg 表：补 `Preview.Key` 与 `Debug.DevChannel` 两行。
- `survivallog-release` skill：发版流程补"发预览 / 转正 / 撤出"命令与适用场景；套件发版一节补"预览中的 mod 在 `pins` 里钉正式版本"的注意事项。
- `survivallog-cos` skill：玩家链路契约表补预览根三个对象（只经脚本增删）；常用命令补查看预览区、换秘钥。
- **两个 skill 都改在套件根的 `survivallog-mods\survivallog-skills\` 仓，提交并 push 到 GitHub**（作者要求：所有 skill 改动都要同步到 GitHub，不能只改本地）。分支沿用该仓现有做法：直接提交 `main` 并 push `origin/main`。
- 当前 `~/.agents/skills/survivallog-release` 与 `~/.agents/skills/survivallog-cos` 两个 junction 指向落后克隆。只改仓里的文件，生效副本不会跟着变。因此一并把这两个 junction 改指向 `survivallog-skills\survivallog-release` 与 `survivallog-skills\survivallog-cos`，与另外三个 skill 的做法一致；旧克隆留在原地不删。
- 该仓工作区有作者未提交的 `survivallog-cover` 改动：提交只 `git add` 本次改的两个 `SKILL.md`，不动其他文件（suite AGENTS 硬规则 2）。

### 10. 失败与边界

| 场景 | 行为 |
|---|---|
| 粉丝装了只在预览区存在的 mod，之后关闭预览或秘钥失效 | mod 保持已装、功能不受影响；从套件列表落到第三方列表 |
| 粉丝装了某 mod 的预览版本，该版本不转正、被撤出预览区 | 本地版本高于正式版，按现有规则静默；可在「选择版本」里手动装回正式版 |
| 预览版本转正 | 粉丝本地版本与公开版本相同，无更新提示，无感 |
| 作者直发正式版后预览区留着旧记录 | 版本不高于正式版，面板忽略；下次 `promote.ps1` 识别为过期记录并清理，也可随时 `stage.ps1 -Remove` |
| 作者决定某个预览版不转正 | `stage.ps1 -Mod <M> -Remove` 撤出；已装的粉丝同上 |
| 预览根 `suite.json` 为空 | 秘钥有效，面板无预览标记，按钮显示「预览已开启」 |
| 激活时网络不通 | 沿用"本次没拿到"：状态不变，弹窗超时提示稍后再试；不误判秘钥无效 |
| 关闭预览时恰有检查在跑 | 收割侧发现秘钥已清空，丢弃预览结果 |
| `stage.ps1` 门槛不过 | 不构建、不上传，打印原因 |
| `stage.ps1` 上传中途失败 | 预览区无残缺记录（zip 先传）；重跑同一命令，若失败发生在预览台账已上传之后，重跑需加 `-Force`（门槛 7 会说明） |
| `promote.ps1` 中途失败 | 重跑即可，各步幂等 |
| 发预览到转正之间作者又提交了代码 | GitHub tag 仍指向发预览时记录的构建 commit |
| 套件发版时 `pins` 写成了预览版本 | 安装器会打进预览版——本设计不拦截，靠注意事项与 `stage.ps1` 的提醒 |
| 新面板配老 C#（≤v2.4.0 的 dll） | 「预览」按钮可点，消息被忽略，10 秒后提示验证失败；其余不受影响 |
| 老面板配新 C# | 新字段被忽略，行为同 v2.4.0 |
| ModCenter 自身 | 约定不发预览区；客户端不做特判 |

### 11. 验收清单

**发布侧**

- `stage.ps1 -DryRun`：门槛不过时给出对应原因且不上传；门槛通过时打印将上传的对象清单。
- 工作区干净但有未推送的提交时，`stage.ps1` 拒绝。
- `stage.ps1 -Mod X -Stage preview` 成功后：预览根 `suite.json` 有 X 行，`preview/<哈希>/mods/X/` 有 update.json 与 versions.json（行含构建 commit），`mods/X/` 有 zip；公开 `suite.json`、`update.json`、`versions.json` 内容不变；GitHub 无新 release；结尾打印安装器提醒。
- 对已在预览区的版本再次执行被拒；版本不高于公开版本时被拒。
- `stage.ps1 -Mod X -Remove` 后预览区不再有 X 的条目，预览 `suite.json` 保留。
- `promote.ps1 -Mod X` 成功后：公开三件出现该版本，GitHub 出现 `v<版本>` release 且 tag 指向发预览时记录的构建 commit、zip 的 MD5 与预览包一致，预览区不再有 X 的条目；重复执行不出错。
- 预览期间另有更新的正式版直发时，`promote.ps1` 只清理预览区，不动公开面与 GitHub。

**客户端**

- 未配秘钥：套件列表、检查更新、版本选择与 v2.4.0 逐项一致，头部只多一个「预览」按钮。
- 填入正确秘钥：按钮变「预览已开启」；预览版 mod 出现在套件列表原位置并带 `预览` 标；可更新或可安装；确认窗有预览提示；版本列表含带标的预览版本行；重启游戏后状态保持。
- 填入错误秘钥：弹窗红字提示，列表不变。
- 关闭预览：预览标消失；只在预览区存在且未安装的 mod 从列表消失；已装的保持可用。
- 秘钥失效：一轮检查后出现提示，按钮变「预览已失效」，列表退回正式版；预览根恢复后自动回到「预览已开启」。
- 开发开关：打开后本机未发布的自制 mod 进套件列表带 `开发` 标、不再出现在第三方区，头部出现 `开发` 标记，配置页可读可改；关闭后恢复。
- 断网或预览请求超时：不提示秘钥失效，沿用上一次预览名单。
- 旧客户端（v2.4.0 dll）连接同一桶：行为不变。

**文档**

- 两个 skill 的新内容已提交并 push 到 GitHub（`survivallog-mods/survivallog-skills` 的 `origin/main` 含该提交）；`~/.agents/skills` 下 `survivallog-release`、`survivallog-cos` 两个 junction 指向本地该仓，新会话读到的即新内容。

**验证方式**：构建判退出码；面板改动先在局部原型目检再装机实测；两个脚本先用 `-DryRun`。装机实测与脚本实跑会向正式桶写入、转正与撤出会删桶内对象并发 GitHub release，**须经作者同意后才能执行**，用哪个 mod、哪个版本由作者指定。

## 留给实现者

- `PreviewChannel.cs` 的类名与方法划分；`SuiteRoster` 双表的内部结构与合并实现
- `FetchPreview` 区分 404 与其他失败的具体写法（建议单独看状态码，不依赖异常里的 `StatusCode`）
- 弹窗与快照状态联动的具体机制（监听 `__mcRender` 的 `self.preview` 变化，或单独事件）
- 标签的具体配色、字号、间距；头部按钮的具体样式；详情页标题行是否带标签
- `stage.ps1` / `promote.ps1` 内部函数划分与输出措辞
- 版本号比较在 PowerShell 里的写法（`[version]` 转换即可，x.y.z 三段）
- 公开 `versions.json` 转正行是否保留 `commit` 字段
- `CHANGELOG.md` 未发布节的条目措辞

## 代定的细节（作者未逐条确认，可否决）

1. 秘钥自动生成（10 位、去易混淆字符）、存 `suite\tools\secrets\preview-key.txt`、首次运行只打印一次。
2. 哈希用 SHA-256 小写十六进制；预览根路径为 `preview/<哈希>/`。
3. 预览台账只存预览发布过的版本行，由客户端与公开台账合并。
4. `stage.ps1` 以子进程调用 `release.ps1 -PackageOnly`，并支持 `-DryRun`、`-Force`、`-Remove`；`promote.ps1` 支持 `-DryRun`。
5. 激活后立即检查且不受冷却限制；激活结果通过快照状态与 toast 回报。
6. 预览请求超时不判秘钥失效，沿用上次名单且不提示。
7. 关闭预览或秘钥失效后，只在预览区存在的已装 mod 落到第三方列表。
8. 版本不高于正式版的预览行一律忽略。
9. 转正时台账行的 `date` 取转正当天；只在预览区存在过的更早版本不进公开台账。
10. 开发状态下的本机 mod 沿用第三方写路由，不新写路由。
11. 新逻辑落新文件 `PreviewChannel.cs`；`ConfigBridge.cs` 与 `panel.js` 只接线。
12. 预览 = 琥珀色小标签，开发 = 中性灰小标签；具体样式在局部原型定稿。
13. 文档同步范围：DESIGN.md、CHANGELOG 未发布节、README cfg 表、两个 skill。
14. 换秘钥走手工命令（整目录复制 + 删旧），不做脚本。
15. 两个 skill 的 junction 改指向 `survivallog-skills` 仓；旧克隆 `skills-survivallog` 留在原地不删。
16. 转正的 GitHub tag 指向发预览时记录的构建 commit；发预览要求当前分支没有未推送的提交。
17. 预览版本低于正式版时 `promote.ps1` 不转正、只清理过期记录；另提供 `stage.ps1 -Remove` 主动撤出，不留手工删除路径。
18. 安装器可能打进预览版的风险只用提醒和文档兜底，不改套件 `publish.ps1`。备选是在 `publish.ps1` 里加拦截，但那个文件有作者未提交的改动，也与"套件发布链不动"冲突。
19. 可视原型另做局部文件，不补全已停更的 `prototype.html`。
