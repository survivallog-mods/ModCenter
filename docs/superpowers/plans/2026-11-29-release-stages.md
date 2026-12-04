# ModCenter 发布阶段支持（开发 → 预览 → 正式）实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 给套件 mod 的版本加上"开发 → 预览 → 正式"三个阶段：预览版只对在面板填了秘钥的粉丝可见、可更新，转正只改状态；作者本机可打开开发状态看到未发布的自制 mod。

**Architecture:** 发布侧新增两个共享 PowerShell 脚本（`stage.ps1` 发预览与撤出、`promote.ps1` 转正），把预览信息写到 COS 的秘钥路径下，公开面四件不动。客户端在 `SuiteRoster` 里维护正式、预览两张名单表并合并，新增 `PreviewChannel.cs` 承载秘钥与预览状态，`ConfigBridge` 只做接线；面板加「预览」入口、状态标记和行内标签。

**Tech Stack:** C# net6.0 / BepInEx 6 (IL2CPP)、Unity WebUI（`panel.js`，无框架）、PowerShell 5.1、腾讯云 COS（coscli）、GitHub CLI（gh）、System.Text.Json（只读解析）+ 手写 StringBuilder（AOT 写入）。

**Spec:** `docs/superpowers/specs/2026-11-29-release-stages-design.md`
**Prototype:** `docs/superpowers/specs/2026-11-29-release-stages-prototype.html`（Task 8 产出）

## Global Constraints

- 临时方案：不做 COS 开发区、不做一人一号/吊销/加密/后端；不改各仓 `release.ps1`，不改套件 `publish.ps1`、`sync-cos.ps1`、`publish-index.ps1`。
- 公开面四件（桶根 `suite.json`、`mods/<M>/update.json`、`mods/<M>/versions.json`、`mods/<M>/*.zip`）语义保持"只有正式版"；预览 zip 仍放 `mods/<M>/`。
- 预览根 = `<CosBase>/preview/<哈希>/`；`<哈希>` = 秘钥去首尾空白后 UTF-8 的 SHA-256 小写十六进制；`CosBase = https://survival-log-1302318873.cos.ap-shanghai.myqcloud.com`。
- 预览根校验口径：HTTP 200 = 秘钥有效（`mods` 为空也算有效），404 = 秘钥无效，其余（超时、5xx、解析失败）= 本次没拿到。
- 协议只增不改，新增字段缺省不输出：`self.preview`（`"on"` / `"invalid"`）、`self.dev`（`true`）、`mods[].stage`、`MC_REPO_DATA` 与 `MC_UPDATES_READY` 的 `rows[].stage`、`MC_VER_DATA` 的 `versions[].stage`；阶段取值固定 `"preview"`、`"dev"`。入向新增 `MC_PREVIEW_SET {key}`、`MC_PREVIEW_CLEAR`。
- 名单合并：以正式行为底；预览行按 `mod` 匹配（`OrdinalIgnoreCase`），正式表有同名且预览版本高于正式版本时原位替换，不高于（相等或更低）则忽略，正式表没有则追加。版本比较用现有 `RepoDecision.CompareVersions`，结果为 `null` 按"高于"处理。
- 秘钥原文不进日志、不进快照。
- 预览区对象只经 `stage.ps1` / `promote.ps1` 增删；脚本删除桶内对象前，无 `-Yes` 须先列出再询问。
- 新 C# 逻辑落新文件 `PreviewChannel.cs`；`ConfigBridge.cs`、`panel.js` 只做必要接线。行数上限：新增模块 ≤500 行，工具/辅助 ≤300 行。
- PowerShell：UTF-8 带 BOM；`$ErrorActionPreference = 'Continue'` + 逐调用判 `$LASTEXITCODE`；JSON 按字节读再 UTF-8 解；`coscli cp` 目标写完整对象路径；调用 coscli 前 `Push-Location $env:TEMP`，结束后还原。
- 版本号只由作者定：本计划不改任何 csproj `<Version>`，不写 CHANGELOG 版本号。
- 项目无测试工程；按用户规则不新增自动化测试。每个任务的验证 = Release 编译（判退出码，禁管道）+ 指定的只读 PowerShell 场景或实机步骤。
- 实机验证前置：构建命令 `"E:/Game/Mod/survivallog-mods/sdk/dotnet/dotnet.exe" build "E:/Game/Mod/survivallog-mods/ModCenter/SurvivalLog.ModCenter/SurvivalLog.ModCenter.csproj" -c Release > "$TEMP/mc_build.log" 2>&1; echo $?`（期望 `0`）；部署 = 游戏关闭时把 `bin\Release\SurvivalLog.ModCenter.dll` 拷到 `E:\SteamLibrary\steamapps\common\Survival Log\BepInEx\plugins\`；启动用 `powershell Start-Process 'steam://rungameid/4164790'`；面板内脚本经 CDP 9222 在 MainUI iframe 执行（连法参照 `suite\tools\_mc_verify6_cdp.js`）。游戏在运行且作者在玩时不等待、不杀进程。
- 写桶、删桶内对象、发 GitHub release 的步骤只在 Task 12，且须作者同意后执行。
- 提交：仅作者明确要求时执行各任务末尾的提交步骤；格式 `<type>：<描述>`（中文冒号）。例外是 skill 文档——提交并 push 是作者明确要求的（Task 11）。
- 新 UI 先调用 `ui-ux-pro-max` skill，先出局部原型目检，定稿后回写 `panel.js`。

## Review Focus

- 公开 `suite.json` 没拉到但本机有缓存、且配了秘钥：不得去请求预览根，也不得把缓存里的预览行丢掉（Task 6 实机断网步骤）。
- 激活秘钥时恰有一轮检查在跑：那轮结束后必须自动再起一轮，且不能把"本轮没带预览"误判成"秘钥不对"（Task 6 实机连点步骤）。
- 预览根返回 200 但 `mods` 为空：必须判"秘钥有效"，不能套用 `FetchSuite` 的零行即失败（Task 4 代码走查 + Task 12 步骤 5）。
- 对已发布版本执行 `stage.ps1`：必须在构建之前拒绝，不得覆盖该仓 `release\` 下的已发 zip（Task 2 验证场景 1）。
- 关闭预览时恰有检查在跑：收割必须丢弃本轮预览结果，列表不得闪回预览行（Task 6 实机关闭步骤）。

---

### Task 1: `suite-common.ps1` 预览区助手

**Files:**
- Modify: `E:\Game\Mod\survivallog-mods\suite\tools\suite-common.ps1`（`Upsert-SuiteRow` 增参数；文件末尾追加新函数）
- suite 仓工作区有作者未提交改动（`CHANGELOG.md`、`README.md`、`installer/installer.iss`、`tools/get_mod_versions.ps1`、`tools/install_notes.tpl.txt`、`tools/publish.config.json`、`tools/publish.ps1`、`version.json`），一律不碰。

**Interfaces:**
- Consumes：同目录现有 `$coscli`、`$cfg`、`$cosBase`、`Read-CosJson`、`Upload-File`。
- Produces:
  - `Get-PreviewKeyHash` → `string`：读 `$PSScriptRoot\secrets\preview-key.txt`，去首尾空白后算 SHA-256 小写十六进制；文件不存在抛错（生成在 `stage.ps1`）。
  - `Get-PreviewRoot` → `string`：`$cosBase + '/preview/' + (Get-PreviewKeyHash)`。
  - `Read-CosJsonOptional([string]$Url)` → 对象；404 返回 `$null`，其余错误上抛。
  - `Upsert-SuiteRow($Row, [string]$SuiteUrl, [string]$CosObject, [switch]$EnsureV2)`：`$SuiteUrl` 缺省 = 桶根 `suite.json` 的 URL，`$CosObject` 缺省 = `cos://sl/suite.json`；不带新参数时行为与现状一致；`-EnsureV2` 只在"桶里读不到表"的分支生效，从空表新建时写 `{ schema = 2; generatedAt = <unix ms>; mods = @() }`。
  - `Remove-SuiteRow([string]$Mod, [string]$SuiteUrl, [string]$CosObject)`：按 `mod` 移除该行后写回；表里没有该行也照常写回（幂等）。
  - `Remove-CosObject([string]$CosObjectPath)`：`coscli rm` 封装，失败抛错。

- [ ] **Step 1: 实现 `Get-PreviewKeyHash`、`Get-PreviewRoot`**

哈希写法固定：`([BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($key)))).Replace('-','').ToLowerInvariant()`。

- [ ] **Step 2: 实现 `Read-CosJsonOptional`**

调用 `Read-CosJson`；`catch` 里仅当 `WebException.Response.StatusCode` 为 `NotFound` 时返回 `$null`，其余 `throw`。

- [ ] **Step 3: 给 `Upsert-SuiteRow` 加三个参数；实现 `Remove-SuiteRow`、`Remove-CosObject`**

`Remove-SuiteRow` 复用 `Upsert-SuiteRow` 的"读表 → 改 → 写临时文件 → 上传"写法；读不到表（404）时按空表写回。

- [ ] **Step 4: 验证（只读 PowerShell 会话，不写桶）**

```powershell
. E:\Game\Mod\survivallog-mods\suite\tools\suite-common.ps1
(Get-Command Upsert-SuiteRow).Parameters.Keys -join ','
$k = 'TESTKEY234'; ([BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($k)))).Replace('-','').ToLowerInvariant()
Read-CosJsonOptional ($cosBase + '/preview/0000000000000000000000000000000000000000000000000000000000000000/suite.json')
(Read-CosJsonOptional ($cosBase + '/suite.json')) -ne $null
```

Expected：参数列表含 `Row`、`SuiteUrl`、`CosObject`、`EnsureV2`；哈希 = `e43b43990e5ee62538c972664fa0661ea32c61c8ba88beec17bbd8b826809286`；不存在的预览根返回空且不抛错；公开 `suite.json` 返回 `True`。

- [ ] **Step 5: Commit（suite 仓，须作者要求）**

```bash
git -C E:/Game/Mod/survivallog-mods/suite add tools/suite-common.ps1
git -C E:/Game/Mod/survivallog-mods/suite commit -m "feat：suite-common 增预览区助手——秘钥哈希、预览根、按路径 upsert 与移除名单行"
```

---

### Task 2: `stage.ps1`（发预览 / 撤出预览）

**Files:**
- Create: `E:\Game\Mod\survivallog-mods\suite\tools\stage.ps1`
- 运行时创建（不入 git）：`E:\Game\Mod\survivallog-mods\suite\tools\secrets\preview-key.txt`

**Interfaces:**
- Consumes：Task 1 的全部助手；各仓 `release.ps1 -PackageOnly`。
- Produces:
  - `param([Parameter(Mandatory=$true)][string]$Mod, [ValidateSet('preview')][string]$Stage, [switch]$Remove, [switch]$Yes, [switch]$DryRun, [switch]$Force)`
  - 秘钥文件 `secrets\preview-key.txt`（单行、UTF-8 无 BOM、无换行）。
  - 预览区对象：`cos://sl/preview/<哈希>/suite.json`、`cos://sl/preview/<哈希>/mods/<Mod>/update.json`、`cos://sl/preview/<哈希>/mods/<Mod>/versions.json`。
  - 预览台账行字段固定：`version`、`date`（`yyyy-MM-dd`）、`notes`、`asset`、`md5`、`gamekb`、`commit`（构建所在 commit 的完整 sha）。

- [ ] **Step 1: 参数、秘钥初始化、总流程**

`$Remove` 为真走撤出分支，否则走发预览分支。秘钥初始化放在门槛与打包都通过之后：文件不存在时用 `RandomNumberGenerator` 取 10 字节，对字符集 `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` 取模映射成 10 位口令，写入文件并打印一次 `预览秘钥：<口令>（只显示这一次，请发到粉丝群）`。主体包在 `Push-Location $env:TEMP` / `finally { Pop-Location }` 里。

- [ ] **Step 2: 发预览的门槛（顺序即拒绝顺序，全部在构建之前）**

| 顺序 | 条件 | 拒绝文案要点 |
|---|---|---|
| 1 | `<套件根>\<Mod>` 不存在 | 仓不存在 |
| 2 | CHANGELOG 含 `## v<` 占位节 | 占位节未改成作者定号 |
| 3 | CHANGELOG 缺 `## v<版本>` 节 | 缺本版更新说明 |
| 4 | 工作区不干净（放行 `CHANGELOG\.md\s*$`） | 先提交或暂存，并列出文件 |
| 5 | 无上游分支，或 `git fetch origin --quiet` 后 `git rev-list --count '@{u}..HEAD'` 非 0 | 有未推送的提交 |
| 6 | 公开 `mods/<Mod>/update.json` 存在且 `[version]$版本 -le [version]$公开版本` | 版本不高于公开版本 |
| 7 | 预览台账已有该版本且无 `-Force` | 两种文案：预览 `suite.json` 行已是该版本 → 该版本已发到预览区，重新发布请升版本号；否则（上次台账已传、只差预览 suite.json）→ 上次上传中断，加 `-Force` 续传 |

版本取 csproj 的 `<Version>([\d.]+)</Version>`；CHANGELOG 路径 `<仓>\SurvivalLog.<Mod>\CHANGELOG.md`；两个正则与各仓 `release.ps1` 相同（`'##\s*v<'`、`('##\s*v' + [regex]::Escape($ver) + '\b')`）。

- [ ] **Step 3: 打包**

子进程运行 `powershell -NoProfile -ExecutionPolicy Bypass -File <仓>\release.ps1 -PackageOnly`，判 `$LASTEXITCODE`；随后校验 `%TEMP%\update.json` 的 `version` 等于 csproj 版本、`asset` 等于 `<仓>\release\SurvivalLog.<Mod>_v<版本>.zip` 的文件名，不符抛错。

- [ ] **Step 4: 确认与上传**

无 `-Yes` 时打印 mod、版本、四个对象路径（公开 zip + 预览区三件）后 `Read-Host` 确认。`-DryRun` 打印 `DRY-RUN：未上传` 后结束。上传顺序固定：zip → `cos://sl/mods/<Mod>/<asset>`；update.json → 预览区 update.json 对象；预览台账（读旧表，404 = 新建；剔除同版本行；新行插顶，`commit` = `git -C <仓> rev-parse HEAD`）；预览 `suite.json`（`Upsert-SuiteRow (New-SuiteRow $Mod $upd (Get-ModIdentity $Mod)) -SuiteUrl <Get-PreviewRoot>/suite.json -CosObject cos://sl/preview/<哈希>/suite.json -EnsureV2`）。

- [ ] **Step 5: 撤出分支（`-Remove`）**

按固定顺序清理：① 预览 versions.json → ② 从预览 `suite.json` 移除该行（`Remove-SuiteRow`，预览表存在且仍有该行才调用）→ ③ 预览 update.json 最后删，只删确认存在的对象。无 `-Yes` 时 `Read-Host` 确认；`-DryRun` 只列不删。预览 update.json 不在但台账或行还在 → 打印"预览区有残留记录，仅清理"，清理后 `exit 0`；三者皆无 → 打印"该 mod 不在预览区"并 `exit 0`。

- [ ] **Step 6: 结尾输出**

成功行 `=== <Mod> v<版本> 已发到预览区 ===`，其后固定一句：`提醒：套件发版时 version.json 的 pins 必须把 <Mod> 钉在正式版本，否则安装器会打进预览版。`

- [ ] **Step 7: 验证（全部 `-DryRun`，不写桶）**

场景 1（Review Focus：已发布版本必须在构建前拒绝）：

```powershell
$before = (Get-ChildItem E:\Game\Mod\survivallog-mods\RobotSpeed\release\*.zip | Get-FileHash -Algorithm MD5).Hash
powershell -NoProfile -ExecutionPolicy Bypass -File E:\Game\Mod\survivallog-mods\suite\tools\stage.ps1 -Mod RobotSpeed -Stage preview -DryRun
$after = (Get-ChildItem E:\Game\Mod\survivallog-mods\RobotSpeed\release\*.zip | Get-FileHash -Algorithm MD5).Hash
 Compare-Object $before $after
```

Expected：输出"版本不高于公开版本"拒绝（RobotSpeed 仓内 1.7.1 = 公开 1.7.1）；最后一行无输出（已发 zip 未被重建）。

场景 2：`-Stage release` → Expected：PowerShell 参数校验错误（`ValidateSet`）。

场景 3：`-Mod NoSuchMod -Stage preview -DryRun` → Expected："仓不存在"。

场景 4（正例，mod 与版本由作者指定，须已提交并推送、CHANGELOG 已有本版节）：`-Mod <X> -Stage preview -DryRun` → Expected：打印三个将上传的对象路径与 `DRY-RUN：未上传`；`%TEMP%\update.json` 的 `version` 等于 csproj 版本；`secrets\preview-key.txt` 已存在。

场景 5：`-Mod RobotSpeed -Remove -DryRun` → Expected："该 mod 不在预览区"，退出码 0。

场景 6（代码走查）：门槛 5（未推送的提交）无法在不改作者仓库的前提下只读验证，以代码走查代替，并在最终汇报里列为未实跑项。

- [ ] **Step 8: Commit（suite 仓，须作者要求）**

```bash
git -C E:/Game/Mod/survivallog-mods/suite add tools/stage.ps1
git -C E:/Game/Mod/survivallog-mods/suite commit -m "feat：新增 stage.ps1——发预览版到 COS 秘钥路径，支持撤出与 DryRun"
```

---

### Task 3: `promote.ps1`（转正）

**Files:**
- Create: `E:\Game\Mod\survivallog-mods\suite\tools\promote.ps1`

**Interfaces:**
- Consumes：Task 1 助手；Task 2 写出的预览区三件；`suite\tools\gh\bin\gh.exe`。
- Produces：`param([Parameter(Mandatory=$true)][string]$Mod, [switch]$Yes, [switch]$DryRun)`。

- [ ] **Step 1: 读两份 update.json 并分流**

预览区 update.json 不存在时：若该 mod 在预览区还有残留（预览 versions.json 存在，或预览 `suite.json` 里还有它的行）→ 打印"预览区有 <Mod> 的残留记录，仅清理"，执行 Step 4 的清理后 `exit 0`；否则打印"该 mod 不在预览区"后 `exit 0`。读公开 update.json（不存在视为无）：`[version]` 比较，预览低 → 打印"预览记录已过期（正式版更新）"，只执行 Step 4 的清理后退出；相等 → 可能是上次转正中途失败：打印"公开版本已是 v<版本>：补齐公开面后清理预览区"，照常执行 Step 3（各步幂等）后再执行 Step 4 的清理。

- [ ] **Step 2: 取 zip**

本地 `<仓>\release\<asset>` 存在且 MD5 等于预览 update.json 的 `md5` → 用它；否则 `-DryRun` 下只打印"将从 COS 下载"，非 `-DryRun` 下 `Invoke-WebRequest -UseBasicParsing -OutFile` 到 `$env:TEMP` 并校验 MD5，不符抛错。

- [ ] **Step 3: 转正三步（顺序固定）**

1. GitHub release：tag `v<版本>` 不存在 → 把预览 update.json 的 `notes` 写成临时 md，执行 `gh release create v<版本> --repo survivallog-mods/<Mod> --title v<版本> --notes-file <md> --target <commit> <zip> <update.json>`。`<commit>` 取预览台账里该版本行的 `commit`；台账行没有 `commit` 时去掉 `--target` 并打印警告。tag 已存在 → `gh release view v<版本> --repo survivallog-mods/<Mod> --json assets`，zip 与 update.json 两个资产都在则跳过，缺任一则 `gh release upload v<版本> <zip> <update.json> --repo survivallog-mods/<Mod> --clobber` 补传（`gh release create` 先建 release 再传资产，资产传一半失败会留下没有资产的 release）。
2. `Upload-File <预览区 update.json 的本地副本> cos://sl/mods/<Mod>/update.json`。
3. 公开台账：读旧表（404 = 新建）；已有该版本行则不动，否则剔除同版本行后把新行插顶（`date` = 当天）并上传到 `cos://sl/mods/<Mod>/versions.json`；随后 `Upsert-SuiteRow`（缺省桶根；行由 `New-SuiteRow $Mod $upd (Get-ModIdentity $Mod)` 构造，身份在开始前的确认之前算好）。

**确认**：无 `-Yes` 时在第一个写操作之前确认一次——列出将创建的 GitHub release（或"已存在，跳过"）、将上传的公开对象、将删除的预览对象，Y/N；拒绝则打印"已取消"并 `exit 1`，不做任何改动。`-DryRun` 不询问，这三步只打印将执行的动作。

- [ ] **Step 4: 清理预览区**

`-DryRun` 只列不删；否则按固定顺序清理，update.json 最后删（它是"在预览区"的标记，留到最后，中断后的重跑才能走完整条链）：① 预览 versions.json → ② 预览 `suite.json` 的该行（表存在时 `Remove-SuiteRow`，两个目标参数都要传）→ ③ 预览 update.json。只删确认存在的对象。删除对象已在开始前的确认里列出。

- [ ] **Step 5: 结尾输出**

`=== <Mod> v<版本> 已转正 ===`，其后一句 `公开 suite.json 已更新，无需再跑 publish-index.ps1`。

- [ ] **Step 6: 验证（只读，不写桶）**

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File E:\Game\Mod\survivallog-mods\suite\tools\promote.ps1 -Mod RobotSpeed -DryRun; echo $LASTEXITCODE
powershell -NoProfile -ExecutionPolicy Bypass -File E:\Game\Mod\survivallog-mods\suite\tools\promote.ps1 -Mod NoSuchMod -DryRun; echo $LASTEXITCODE
```

Expected：两条都输出"该 mod 不在预览区"，退出码 `0`，无任何上传或删除。正例在 Task 12 验证。

- [ ] **Step 7: Commit（suite 仓，须作者要求）**

```bash
git -C E:/Game/Mod/survivallog-mods/suite add tools/promote.ps1
git -C E:/Game/Mod/survivallog-mods/suite commit -m "feat：新增 promote.ps1——预览版原地转正，补建 GitHub release 并清理预览区"
```

---

### Task 4: cfg 键、数据字段与 `PreviewChannel`

**Files:**
- Modify: `ModCenter/SurvivalLog.ModCenter/ModCenterPlugin.cs`（`Load()` 的 cfg 绑定段）
- Create: `ModCenter/SurvivalLog.ModCenter/PreviewChannel.cs`
- Modify: `ModCenter/SurvivalLog.ModCenter/RepoClient.cs`
- Modify: `ModCenter/SurvivalLog.ModCenter/RepoDecision.cs`（`RepoRow`）
- Modify: `ModCenter/SurvivalLog.ModCenter/Payload.cs`（`SelfInfo`、`Snapshot.ToJson`、`ModInfo`、`RepoRowInfo`、`VerRowInfo`）

**Interfaces:**
- Produces:
  - `ModCenterPlugin.PreviewKey`：`ConfigEntry<string>`，`Config.Bind("Preview", "Key", "", …)`；`ModCenterPlugin.DebugDevChannel`：`ConfigEntry<bool>`，`Config.Bind("Debug", "DevChannel", false, …)`。
  - `enum PreviewState { None, On, Invalid }`。
  - `static class PreviewChannel`：
    - `PreviewState State { get; }`
    - `string Key`：`PreviewKey.Value?.Trim()`，空串 = 未配
    - `bool Enabled`：`Key` 非空
    - `string KeyHashOf(string trimmedKey)`：SHA-256 小写十六进制
    - `bool SetState(PreviewState s)`：状态变化时返回 `true`
    - `void Activate(string key)`：`PreviewKey.Value = key`（BepInEx `SaveOnConfigSet` 默认为 true，赋值即落盘）
    - `void Clear()`：`PreviewKey.Value = ""`，`State = None`
    - `bool DevChannel`：`DebugDevChannel.Value`
  - `RepoClient.UpdateInfo.Stage`、`RepoClient.VersionInfo.Stage`、`RepoRow.Stage`：`string`，`null` = 正式，`"preview"` = 来自预览区。
  - `RepoClient.PreviewResult { int Status; List<UpdateInfo> Suite; }`（`Status` = 200 / 404 / 0）、`RepoClient.VersionResult { int Status; List<VersionInfo> Versions; }`。
  - `string RepoClient.PreviewRootOf(string keyHash)`；`Task<PreviewResult> RepoClient.FetchPreview(string keyHash)`；`Task<VersionResult> RepoClient.FetchVersionsEx(string repoKey, string root = null)`。（原计划的 `FetchVersions` 薄封装在最终修复波删除，调用方统一用 `FetchVersionsEx`。）
  - `SelfInfo.Preview`（`"on"` / `"invalid"` / `null`）、`SelfInfo.Dev`；`ModInfo.Stage`、`RepoRowInfo.Stage`、`VerRowInfo.Stage`。

- [ ] **Step 1: cfg 绑定**

`Load()` 里 `NetworkDownloadTimeoutMs` 之后绑定 `PreviewKey`（说明：预览秘钥（作者发的口令）。填对后能看到预览版 mod；留空 = 只看正式版），`DebugPatchScan` 之后绑定 `DebugDevChannel`（说明：开发状态（仅作者本机用）：把本机未发布的自制 mod 显示进套件列表。玩家长开无意义）。

- [ ] **Step 2: 新建 `PreviewChannel.cs`**

按 Interfaces 实现；`KeyHashOf` 用 `System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(trimmedKey))`，结果 `Convert.ToHexString(...).ToLowerInvariant()`。

- [ ] **Step 3: `RepoClient` 增量**

加 `Stage` 字段与 `PreviewRootOf`。新增 `private static async Task<(int Status, string Body)> GetStringStatus(string url, int timeoutMs)`：不调用 `EnsureSuccessStatusCode`，非 2xx 返回状态码与空体；现有 `GetString` 不动。`FetchPreview`：`GetStringStatus(PreviewRootOf(keyHash) + "/suite.json", CheckTimeoutMs)`，200 → 逐行解析（行规则同 `ParseSuiteJson`，但**零行返回空表而不是 `null`**），每行 `Stage = "preview"`、`AssetUrl = AssetUrlOf(Mod, Asset)`；404 → `Status = 404`；其余（含解析异常）→ `Status = 0` 并留一行 warn（不含秘钥）。`FetchVersionsEx`：URL = `(root ?? CosBase) + "/mods/" + repoKey + "/versions.json"`，`root != null` 时每行 `Stage = "preview"`；状态口径同上。类内不重试。

- [ ] **Step 4: `Payload.cs` 字段与序列化**

`Snapshot.ToJson` 在 `self` 对象里按缺省不输出规则写 `"preview"` 与 `"dev"`；`ModInfo.Write`、`RepoRowInfo.Write`、`VerRowInfo.Write` 各加 `stage`（非空才写）。

- [ ] **Step 5: 验证**

构建退出码 `0`（见 Global Constraints 的构建命令）。代码走查：`FetchPreview` 对 200 + `{"mods":[]}` 返回 `Status = 200` 且 `Suite` 为空表（Review Focus）。

- [ ] **Step 6: Commit（ModCenter 仓，须作者要求）**

```bash
git -C E:/Game/Mod/survivallog-mods/ModCenter add SurvivalLog.ModCenter/PreviewChannel.cs SurvivalLog.ModCenter/ModCenterPlugin.cs SurvivalLog.ModCenter/RepoClient.cs SurvivalLog.ModCenter/RepoDecision.cs SurvivalLog.ModCenter/Payload.cs
git -C E:/Game/Mod/survivallog-mods/ModCenter commit -m "feat：cfg 增 Preview.Key 与 Debug.DevChannel，RepoClient 增预览根拉取，新增 PreviewChannel 承载秘钥与预览状态"
```

---

### Task 5: `SuiteRoster` 双表与合并

**Files:**
- Modify: `ModCenter/SurvivalLog.ModCenter/SuiteRoster.cs`

**Interfaces:**
- Consumes：Task 4 的 `UpdateInfo.Stage`、`PreviewChannel.Enabled`、`PreviewChannel.SetState`、`PreviewState.On`；现有 `RepoDecision.CompareVersions`。
- Produces:
  - `bool SuiteRoster.Ready`：正式表非空
  - `IReadOnlyList<UpdateInfo> SuiteRoster.Entries`：合并后的生效名单（签名不变）
  - `IReadOnlyList<UpdateInfo> SuiteRoster.ReleaseEntries`、`SuiteRoster.PreviewEntries`
  - `void SuiteRoster.Apply(List<UpdateInfo> release, List<UpdateInfo> preview)`
  - `void SuiteRoster.ClearPreview()`
  - `List<RepoRow> SuiteRoster.BuildRows(…)`：每行带 `Stage = e.Stage`
  - `List<UpdateInfo> SuiteRoster.Merge(List<UpdateInfo> release, List<UpdateInfo> preview)`：纯函数

- [ ] **Step 1: 换成三张表**

字段改为 `_release`、`_preview`、`_merged`；`Entries` 返回 `_merged ?? 空表`；`Ready` = `_release != null`；`TryGetByGuid`、`TryGetByRepo` 改查 `_merged`。

- [ ] **Step 2: 实现 `Merge`、`Apply`、`ClearPreview`**

`Merge` 按 Global Constraints 的合并规则（版本相等时保留正式行）；输出顺序 = 正式行原序（被替换的原位替换）+ 追加的预览行（预览表原序）。`Apply`：`_release`、`_preview` 赋值（`null` 视为空表），`_merged = Merge(...)`，`SaveCache()`，日志一行 `roster: 正式 N 行 + 预览 M 行`。`ClearPreview`：清空预览表、重算 `_merged`、`SaveCache()`。

- [ ] **Step 3: 缓存读写**

`SaveCache` 写 `{"schema":2,"mods":[正式行],"preview":[预览行]}`，预览表为空时不写 `preview`。`LoadCache` 解析两个数组（`preview` 里的行 `Stage = "preview"`）；`PreviewChannel.Enabled` 为假时忽略 `preview` 数组；读到的预览行数大于 0 且 `Enabled` 为真时调用 `PreviewChannel.SetState(PreviewState.On)`（启动首轮检查前先按"开"显示）。坏文件处理不变。

- [ ] **Step 4: 保留 `ApplyFromFetch` 作过渡**

`ApplyFromFetch(entries)` 改为一行 `Apply(entries, null)`，保证本任务结束后仍能编译；Task 6 换调用点后删除它。

- [ ] **Step 5: 验证**

构建退出码 `0`。代码走查 `Merge` 的四种输入：正式表无同名 → 追加；同名且预览版本高 → 原位替换；同名且相等 → 保留正式行；同名且预览版本低 → 保留正式行；任一版本不可解析 → 替换。

- [ ] **Step 6: Commit（ModCenter 仓，须作者要求）**

```bash
git -C E:/Game/Mod/survivallog-mods/ModCenter add SurvivalLog.ModCenter/SuiteRoster.cs
git -C E:/Game/Mod/survivallog-mods/ModCenter commit -m "refactor：SuiteRoster 拆正式与预览两张表并合并，缓存增 preview 数组"
```

---

### Task 6: `ConfigBridge` 接线

**Files:**
- Modify: `ModCenter/SurvivalLog.ModCenter/ConfigBridge.cs`（`RepoUi`、`StartRepoFetch`、`RepoHarvest`、`PushRepoData`、`BuildSnapshot`、`EnumeratePageMods`、`BuildTp`、`HandleOutbox`）
- Modify: `ModCenter/SurvivalLog.ModCenter/Meta.cs:8`（`MetaMod`）

**Interfaces:**
- Consumes：Task 4 的 `PreviewChannel`、`FetchPreview`；Task 5 的 `SuiteRoster.Apply`、`ClearPreview`、`PreviewEntries`。
- Produces:
  - `MetaMod.Dev`：`bool`
  - `RepoUi.Preview`：`List<RepoClient.UpdateInfo>`；`RepoUi.PreviewStatus`：`int`（200 / 404 / 0；0 = 本轮未请求预览根或没拿到）；`RepoUi.PreviewHash`：`string`（本轮使用的秘钥哈希；未请求为 null）
  - `private static void ConfigBridge.HandlePreviewSet(string key)`、`HandlePreviewClear()`、`bool IsDevMod(string guid, string name)`
  - 静态量 `_previewActivating`（本轮是否由激活触发）、`_previewRefetch`（等当前检查结束后再起一轮）

- [ ] **Step 1: `MetaMod.Dev` 与 `RepoUi` 两个字段**

- [ ] **Step 2: `StartRepoFetch`**

后台段在 `FetchSuite` 之后：公开 `suite.json` 拉到且 `PreviewChannel.Enabled` 时 `await RepoClient.FetchPreview(PreviewChannel.KeyHashOf(PreviewChannel.Key))`，结果写入 Kind 1 的 `RepoUi`。公开没拉到时不请求预览根，保持现状（Review Focus：有缓存时不丢预览行、不误报失效）。

- [ ] **Step 3: `RepoHarvest` case 1 的名单更新**

`FetchFailed` → 名单不动（现状）。否则 `preview` 取值：`PreviewStatus == 200` → `ui.Preview`；`== 404` → `null`；其余 → `SuiteRoster.PreviewEntries` 的拷贝。`!PreviewChannel.Enabled && ui.PreviewStatus != 0` → `preview = null`（关闭与后台拉取的竞态）。调用 `SuiteRoster.Apply(ui.Entries, preview)`，删除 `ApplyFromFetch` 调用。

- [ ] **Step 4: 同处的预览状态与提示**

`PreviewStatus == 200`：记旧状态，`SetState(On)`；本轮是激活轮 → `McToast("预览已开启", "info", "列表里带「预览」标记的是预览版")`（启动轮与普通检查轮一律不提示）。
`PreviewStatus == 404`：记旧状态，`SetState(Invalid)`；`_previewActivating` 为真 → `McToast("秘钥不对", "err", "核对后再试")`；否则旧状态为 `On` → `McToast("预览秘钥已失效", "err", "只显示正式版；可点右上角「预览」重新输入")`；否则不提示。
`PreviewStatus != 0` 时清 `_previewActivating`。
激活那一轮（`_previewActivating` 且本轮请求了预览根）结束时推事件 `MC_PREVIEW_RESULT`，`state` = `"on"` / `"invalid"`；本轮想请求但没拿到（公开拉取失败，或预览根超时等返回 0）→ `state` = `"failed"`，并保留 `_previewActivating`，由后续轮次给出最终结果。
哈希守卫：`RepoUi` 记下本轮使用的秘钥哈希；收割时若它与当前秘钥的哈希不一致（检查期间秘钥被换过），本轮的预览结果、状态变化、提示与事件全部作废，不清 `_previewActivating`，并起一轮新的。

- [ ] **Step 5: 激活时恰有检查在跑**

case 1 与 case 5 的收尾处：`_previewRefetch` 为真 → 置假并 `StartRepoFetch(false)`。

- [ ] **Step 6: 快照**

`BuildSnapshot`：`Self.Preview` 取 `On → "on"`、`Invalid → "invalid"`、`None → null`；`Self.Dev = PreviewChannel.DevChannel`。每个套件行的 `mi.Stage`：`mm.Dev` 为真 → `"dev"`；否则 `SuiteRoster.TryGetByGuid(mm.Guid, out var re)` 命中取 `re.Stage`（`"preview"` 或 `null`），未命中为 `null`。

- [ ] **Step 7: 开发状态**

`IsDevMod(guid, name)`：`guid` 以 `com.local.survivallog.` 开头（`OrdinalIgnoreCase`），且不等于 `ModCenterPlugin.Guid`、`!IsProbeName(name)`、`!SuiteRoster.TryGetByGuid(guid, out _)`。
`EnumeratePageMods`：名单循环之后、`if (SuiteRoster.Ready) yield break;` 之前，`PreviewChannel.DevChannel` 为真时遍历 `LoadedPlugins()`，`IsDevMod` 命中且 `seen` 未记录的产一行 `MetaMod { Guid, Name = 清单 display 或 md.Name, En = 清单 en 或 md.Name, Desc = 清单 summary 或 "", Dev = true }`（清单经 `ThirdParty.ManifestOf(info)`）。
`BuildTp`：`TpExempt` 判断之后加 `if (PreviewChannel.DevChannel && IsDevMod(md.GUID, md.Name)) continue;`。

- [ ] **Step 8: 仓库行带阶段**

`PushRepoData` 与 case 1 里构造 `UpdatesReady` 行处：`Stage = r.Stage`。

- [ ] **Step 9: 两条入向消息**

`HandleOutbox` 的 `switch` 增 `"MC_PREVIEW_SET"` → `HandlePreviewSet(GetStr(el, "key"))`，`"MC_PREVIEW_CLEAR"` → `HandlePreviewClear()`。
`HandlePreviewSet(key)`：`key = key?.Trim()`；空 → 转 `HandlePreviewClear()`；`PreviewChannel.Activate(key)`；`_previewActivating = true`；`_repoFetching` 为真 → `_previewRefetch = true`，否则 `StartRepoFetch(false)`。
`HandlePreviewClear()`：`PreviewChannel.Clear()`；`SuiteRoster.ClearPreview()`；就地重建行集（`_repoRows = SuiteRoster.BuildRows(SuiteRoster.Entries, RepoDecision.CaptureLocalVersions())` 后 `RepoDecision.Build(_repoRows)`，`_repoInfos` 按当前生效名单整体重建——`Clear()` 后逐行回填 `SuiteRoster.Entries`，被预览行替换过的 mod 拿回正式行）；`_previewActivating = false`；`McToast("已关闭预览", "info")`；推快照与 `PushRepoData()`。

- [ ] **Step 10: 验证**

构建退出码 `0`。部署后实机（只读，不动桶）：
1. 不配秘钥启动：日志出现 `roster: 正式 14 行 + 预览 0 行`；套件列表与检查更新行为同 v2.4.0。
2. 面板内向 outbox 发 `{type:'MC_PREVIEW_SET', key:'wrong-key'}` → toast「秘钥不对」；`__mcLastSnapshot.self.preview === 'invalid'`；cfg 出现 `[Preview]` 节 `Key = wrong-key`。
3. 发 `{type:'MC_PREVIEW_CLEAR'}` → `__mcLastSnapshot.self.preview` 为 `undefined`；cfg `Key` 为空。
4. 连点场景：在 1 步之后的启动预检（+10 秒）尚未完成时执行 2 步 → 预检结束后自动再起一轮，最终仍得到 2 步的结果，中途不出现"秘钥不对"以外的失效提示。
5. 关闭竞态：发 `{type:'MC_PREVIEW_SET', key:'wrong-key'}` 后立刻发 `{type:'MC_PREVIEW_CLEAR'}` → 最终 `self.preview` 为 `undefined`、状态不是 `invalid`。
6. 断网：配一个任意秘钥前先断网，点「检查更新」→ toast「检查失败，使用上次结果」，不出现「预览秘钥已失效」，列表不变。
7. 开发状态：cfg `Debug.DevChannel = true` 重启 → `__mcLastSnapshot.self.dev === true`；已装的未发布自制 mod（如 PreDisasterLoot）`stage === 'dev'` 且不在 `tp` 里。验后改回 `false`，并把 `Preview.Key` 恢复为空。

- [ ] **Step 11: Commit（ModCenter 仓，须作者要求）**

```bash
git -C E:/Game/Mod/survivallog-mods/ModCenter add SurvivalLog.ModCenter/ConfigBridge.cs SurvivalLog.ModCenter/SuiteRoster.cs SurvivalLog.ModCenter/Meta.cs
git -C E:/Game/Mod/survivallog-mods/ModCenter commit -m "feat：检查更新并入预览名单——激活/关闭预览、预览状态提示、开发状态显示本机未发布 mod"
```

---

### Task 7: 版本台账合并

**Files:**
- Modify: `ModCenter/SurvivalLog.ModCenter/VersionCatalog.cs`
- Modify: `ModCenter/SurvivalLog.ModCenter/ConfigBridge.cs`（`HandleVerGet`、`PushVerData`、Task 6 的状态变化处）

**Interfaces:**
- Consumes：Task 4 的 `FetchVersionsEx`、`PreviewRootOf`、`VersionInfo.Stage`、`VerRowInfo.Stage`。
- Produces：`void VersionCatalog.Clear()`（清空会话缓存）。

- [ ] **Step 1: `VersionCatalog.Clear()`**

- [ ] **Step 2: `HandleVerGet`**

`SuiteRoster.TryGetByRepo(repoKey, out e)`；`e?.Stage == "preview" && PreviewChannel.Enabled` → `root = RepoClient.PreviewRootOf(PreviewChannel.KeyHashOf(PreviewChannel.Key))`，否则 `root = null`。缓存命中逻辑不变。后台段：

```text
pub = await FetchVersionsEx(repoKey)
pub.Status == 404 且 root != null → 公开表视为空表（只发过预览、从未正式发布的新 mod 没有公开台账）
pub.Status 为其它非 200 → 入队 Versions = null，结束
list = pub.Versions
root != null:
    pv = await FetchVersionsEx(repoKey, root)
    pv.Status == 200 → list = pv.Versions 在前 + pub.Versions 在后
    pv.Status != 404   → 入队 Versions = null，结束
入队 Kind 6，Versions = list
```

合并时同一版本号同时出现在两份台账里只保留公开行（转正瞬间可能并存）。合并后按版本号从新到旧稳定排序（`RepoDecision.CompareVersions`；无法解析的保持原相对顺序排在末尾）。

- [ ] **Step 3: `PushVerData` 带阶段**

`Stage = v.Stage`。

- [ ] **Step 4: 状态变化时清缓存**

Task 6 Step 4 里每次 `SetState` 返回 `true` 之后，以及 `HandlePreviewClear()`、`HandlePreviewSet()` 的激活处，调用 `VersionCatalog.Clear()`（后者覆盖"有效秘钥直接换成另一把有效秘钥、状态不变"的情形）。

- [ ] **Step 5: 验证**

构建退出码 `0`。部署后实机（只读）：对任一正式 mod 点「选择版本」→ 列表与 v2.4.0 一致，行上无预览标签。预览合并路径在 Task 12 步骤 4 验证。

- [ ] **Step 6: Commit（ModCenter 仓，须作者要求）**

```bash
git -C E:/Game/Mod/survivallog-mods/ModCenter add SurvivalLog.ModCenter/VersionCatalog.cs SurvivalLog.ModCenter/ConfigBridge.cs
git -C E:/Game/Mod/survivallog-mods/ModCenter commit -m "feat：预览 mod 的版本列表并入预览台账，预览状态变化时清版本缓存"
```

---

### Task 8: 局部原型

**Files:**
- Create: `ModCenter/docs/superpowers/specs/2026-11-29-release-stages-prototype.html`

**Interfaces:**
- Produces：Task 9 回写 `panel.js` 的视觉依据（配色、尺寸、文案）。

- [ ] **Step 1: 调用 `ui-ux-pro-max` skill**，取配色、字号与控件规范。

- [ ] **Step 2: 画原型**

独立浏览器可开；沿用 `2026-11-21-error-log-panel-prototype.html` 的 CSS 变量与 `.viewport` 尺寸。包含：头部三种状态（未开「预览」、已开「预览已开启」、失效「预览已失效」）与版本行末尾的「开发」标记；「预览」弹窗四种状态（未开、验证中、已开、失效）；侧栏行标签三种（`预览`、`开发`、无标签）；更新确认窗（标题带 `预览` 标签 + 一行提示）；版本列表（预览版本行带标签）。文案逐字取 spec 第 6 节。标签用色：`预览` = 琥珀 `#e8a33d`，`开发` = 中性灰 `#9aa0ad`。

- [ ] **Step 3: 验证**

浏览器打开，逐项对照 spec 第 6 节的状态表与四段文案；目检通过。

- [ ] **Step 4: Commit（ModCenter 仓，须作者要求）**

```bash
git -C E:/Game/Mod/survivallog-mods/ModCenter add docs/superpowers/specs/2026-11-29-release-stages-prototype.html
git -C E:/Game/Mod/survivallog-mods/ModCenter commit -m "docs：发布阶段面板局部原型——预览入口、状态标记、行内标签"
```

---

### Task 9: `panel.js` 回写

**Files:**
- Modify: `ModCenter/SurvivalLog.ModCenter/panel.js`（CSS 字符串、`build`、`renderSide`、`renderSub`、`updModalRealHtml`、`updListModalHtml`、`verListHtml`、`__mcEvent`、`__mcClose`、孤儿看门狗）

**Interfaces:**
- Consumes：C# 字段 `self.preview`、`self.dev`、`mods[].stage`、`rows[].stage`、`versions[].stage`；C# 事件 `MC_PREVIEW_RESULT {state}`；Task 8 原型。
- Produces：outbox 消息 `MC_PREVIEW_SET {key}`、`MC_PREVIEW_CLEAR`；内部函数 `stageTagHtml(stage)`、`previewModalHtml()`、`openPreviewModal()`、`onPreviewResult(ev)`；状态量 `ST.pvOpen`、`ST.pvWait`、`ST.pvKey`（已输入的秘钥，失效/超时态回显）、`ST.pvMsg`（`'invalid'` / `'failed'` / null）；句柄 `pvTimer`；`S.pvBtn`。

- [ ] **Step 1: CSS**

把原型 `docs/superpowers/specs/2026-11-29-release-stages-prototype.html` 里所有标注「新增」的规则逐条回写进 `panel.js` 的样式字符串（作用域 `.mc` 换回 `#__mc_overlay`，其余逐字不变）：头部按钮状态色 `.__mc-btn.__mc-preview-on`（字 `#e8a33d`）、`.__mc-btn.__mc-preview-invalid` 及其 `:hover` 变体（字 `#f87171`，悬停边框 `#f87171`；放在通用 `.__mc-btn:hover` 规则之后）；标签 `.__mc-tag`（`font-size:11px;line-height:16px;padding:0 5px;border-radius:3px;margin-left:6px;flex-shrink:0;white-space:nowrap`）、`.__mc-tag-preview`（字 `#e8a33d`，底 `rgba(232,163,61,.12)`）、`.__mc-tag-dev`（字 `#9aa0ad`，底 `rgba(154,160,173,.12)`）；名字与标签的包裹层 `.__mc-nmwrap{display:flex;align-items:center;flex:1;min-width:0}` 与 `.__mc-mod-row .__mc-nmwrap .__mc-nm{flex:0 1 auto}`（现有 `.__mc-nm` 规则不动——第三方行、排序行、错误日志行仍直接用它）；`.__mc-mod-row.__mc-off .__mc-tag{opacity:.55}`；确认窗提示行 `.__mc-pv-note`（除配色改为琥珀底 `rgba(232,163,61,.10)`、边 `rgba(232,163,61,.25)`、字 `#e8a33d` 外，其余同 `.__mc-risk`）；`input[type=text]:disabled{opacity:.5;cursor:not-allowed}`；弹窗结果行 `.__mc-pv-msg{margin-top:6px;font-size:12px;line-height:1.6}`、`.__mc-pv-err{color:#f87171}`、`.__mc-pv-warn{color:#e8a33d}`。

- [ ] **Step 2: `stageTagHtml(stage)`**

`'preview'` → `<span class="__mc-tag __mc-tag-preview">预览</span>`；`'dev'` → `<span class="__mc-tag __mc-tag-dev">开发</span>`；其余返回空串。

- [ ] **Step 3: 头部**

`build()`：在 `errlog` 之后、`x` 之前创建并插入按钮 `pv`（`type="button"`、class `__mc-btn __mc-btn-mini __mc-preview`、文案 `预览`；`aria-label="预览"` 只在文案为「预览」时设置，状态文案本身即可见文字，不再设 `aria-label`），点击 `openPreviewModal()`；`S.pvBtn = pv`。
`renderSub()`：常态文案末尾按 `se.dev` 追加 ` · 开发`；按 `se.preview` 设置 `S.pvBtn`：`'on'` → `预览已开启` + `__mc-preview-on`，`'invalid'` → `预览已失效` + `__mc-preview-invalid`，其余 `预览`。

- [ ] **Step 4: 侧栏标签**

`renderSide()`：套件行把名字与标签包进 `.__mc-nmwrap`（`<span class="__mc-nmwrap"><span class="__mc-nm" title="全名">名字</span>` + `stageTagHtml(m.stage)` + `</span>`），整体替换原来的裸 `.__mc-nm`；无标签的套件行同样包一层；第三方行不变。标签必须紧贴名字，长名字先于标签截断。

- [ ] **Step 5: 「预览」弹窗**

`previewModalHtml()` 按 `ST.snap.self.preview`、`ST.pvWait`、`ST.pvMsg` 返回各态 HTML，结构与文案照原型 C1–C5（标题「预览」配眼睛图标；说明两行；输入框占位符 `粘贴秘钥（注意大小写）`，失效/超时态回显 `ST.pvKey` 并在其下方显示结果行；已开态两钮同为小号），文案逐字取 spec 第 6 节。`openPreviewModal()`：置 `ST.pvOpen = true`，`openModal`，绑定 `data-pact="activate"`（输入框值 `.trim()`，空则不动；非空 → `ST.pvWait = true`、重绘、`window.__mcOutbox.push({ type: 'MC_PREVIEW_SET', key })`、起 10 秒 `pvTimer`；回车等同点击）、`data-pact="clear"`（`window.__mcOutbox.push({ type: 'MC_PREVIEW_CLEAR' })`，随后 `closeModal()`）、`data-pact="close"`（`closeModal()`）。

- [ ] **Step 6: 激活结果联动与超时**

`__mcEvent` 里处理 `MC_PREVIEW_RESULT`（C# 只在激活触发的那一轮推送）：`ST.pvWait` 为真时清等待与 `pvTimer`；`state === 'on'` → `closeModal()`（toast 另由 C# 推送）；`'invalid'` → 就地重绘为失效态；`'failed'` → 显示"验证失败，稍后再试"，按钮恢复可点。**不以快照到达作为解锁条件**（无关的快照推送很频繁）。10 秒超时按 `failed` 处理。

- [ ] **Step 7: 确认窗、可用更新列表、版本列表**

`updModalRealHtml(r)`：`r.stage === 'preview'` 时标题名后加 `stageTagHtml('preview')`，版本对比之后插入 `<div class="__mc-pv-note">这是预览版，可能不稳定，遇到问题请反馈给作者。</div>`。
`updListModalHtml(rows)`：名字 `<b>` 之后加 `stageTagHtml(r.stage)`。
`verListHtml(d)`：版本号 `<b>` 之后加 `stageTagHtml(it.stage)`。

- [ ] **Step 8: 面板拆卸**

`__mcClose` 与孤儿看门狗里清 `pvTimer`，置 `ST.pvOpen = false`、`ST.pvWait = false`。

- [ ] **Step 9: 验证**

构建退出码 `0`（`panel.js` 是内嵌资源）。部署后实机（只读）：
1. 未配秘钥：头部出现「预览」按钮，点开为未开态；输入 `wrong-key` 点「激活」→ 红字"秘钥不对，核对后再试"，列表不变。
2. 合成快照走查标签：执行
   `window.__mcRender(Object.assign({}, window.__mcLastSnapshot, { self: Object.assign({}, window.__mcLastSnapshot.self, { dev: true, preview: 'on' }), mods: window.__mcLastSnapshot.mods.map(function (m, i) { return i === 0 ? Object.assign({}, m, { stage: 'preview' }) : i === 1 ? Object.assign({}, m, { stage: 'dev' }) : m; }) }))`
   → 前两行分别带 `预览`、`开发` 标签，头部显示「预览已开启」与「开发」；重开面板恢复真实快照。
3. 对照 Task 8 原型逐项目检。

- [ ] **Step 10: Commit（ModCenter 仓，须作者要求）**

```bash
git -C E:/Game/Mod/survivallog-mods/ModCenter add SurvivalLog.ModCenter/panel.js
git -C E:/Game/Mod/survivallog-mods/ModCenter commit -m "feat：面板增预览入口与预览/开发标记——头部状态、预览弹窗、行内标签、确认窗提示"
```

---

### Task 10: ModCenter 文档同步

**Files:**
- Modify: `ModCenter/SurvivalLog.ModCenter/DESIGN.md`
- Modify: `ModCenter/SurvivalLog.ModCenter/README.md`（第五节 cfg 表）
- Modify: `ModCenter/SurvivalLog.ModCenter/CHANGELOG.md`（`## 未发布` 节）

- [ ] **Step 1: DESIGN.md**

`# 附录 B` 之前新增 `## 11. 发布阶段（dev → preview → release）`：阶段模型、COS 布局与秘钥、两个脚本、名单合并、检查更新流程、面板、协议增量、版本台账，要点取 spec 第 1–8 节并指向 spec。`§2.4 组件清单` 表加 `PreviewChannel.cs` 一行与两个发布脚本；`§3.1` 入向表加 `MC_PREVIEW_SET`、`MC_PREVIEW_CLEAR` 两行。

- [ ] **Step 2: README.md**

`Debug.PatchScan` 行之后加两行：

```markdown
| Preview.Key | （空） | 预览秘钥（作者发的口令）。填对后列表里会出现带「预览」标记的 mod，可抢先更新；留空 = 只看正式版。一般直接在面板右上角「预览」里填，不用手改 |
| Debug.DevChannel | false | 开发状态（仅作者本机用）：把本机未发布的自制 mod 显示进套件列表。玩家长开无意义 |
```

- [ ] **Step 3: CHANGELOG.md `## 未发布`**

```markdown
- **新增**：预览版抢先体验——在面板「预览」里输入作者发的秘钥，即可更新预览版 mod。
- **优化**：作者本机可打开开发状态，未发布的自制 mod 直接进套件列表。
```

- [ ] **Step 4: 验证**

通读三处与 spec 第 1–9 节一致；`grep -n "MC_PREVIEW_SET" ModCenter/SurvivalLog.ModCenter/DESIGN.md` 有命中。

- [ ] **Step 5: Commit（ModCenter 仓，须作者要求）**

```bash
git -C E:/Game/Mod/survivallog-mods/ModCenter add SurvivalLog.ModCenter/DESIGN.md SurvivalLog.ModCenter/README.md SurvivalLog.ModCenter/CHANGELOG.md
git -C E:/Game/Mod/survivallog-mods/ModCenter commit -m "docs：DESIGN、README、CHANGELOG 同步发布阶段设计"
```

---

### Task 11: skill 文档、junction 改指向、提交并 push

**Files:**
- Modify: `E:\Game\Mod\survivallog-mods\survivallog-skills\survivallog-release\SKILL.md`
- Modify: `E:\Game\Mod\survivallog-mods\survivallog-skills\survivallog-cos\SKILL.md`
- 环境：`C:\Users\wangk\.agents\skills\survivallog-release`、`C:\Users\wangk\.agents\skills\survivallog-cos` 两个 junction

**Interfaces:**
- Consumes：Task 2、Task 3 的命令行与对象路径。

- [ ] **Step 1: `survivallog-release/SKILL.md`**

`metadata.version` 由 `1.2.0` 升 `1.3.0`；`description` 补触发词"发预览"、"转正"。铁律之后新增一节「发预览 / 转正 / 撤出」：三条命令、适用场景、转正只改状态不换版本号、发预览到转正之间每次重发必须升版本号、ModCenter 自身不发预览。A 节第 6 步后补一句：套件发版前确认 `suite\version.json` 的 `pins` 把预览中的 mod 钉在正式版本。D 节补三条补救：`stage.ps1` 或 `promote.ps1` 中途失败重跑同一命令；预览版不转正用 `stage.ps1 -Remove`；首次发预览前先发含本功能的 ModCenter 新版。

- [ ] **Step 2: `survivallog-cos/SKILL.md`**

`metadata.version` 由 `1.0.0` 升 `1.1.0`。玩家链路契约表加三行：`/preview/<秘钥哈希>/suite.json`、`/preview/<秘钥哈希>/mods/<Mod>/update.json`、`/preview/<秘钥哈希>/mods/<Mod>/versions.json`，维护方 = `stage.ps1 / promote.ps1`，说明"只经这两个脚本增删，不手改不手删"。常用命令补：查看预览区（`coscli ls cos://sl/preview/ -r`）、换秘钥（把 `preview/<旧哈希>/` 整目录复制到 `preview/<新哈希>/` → 改本地 `secrets\preview-key.txt` → 删旧目录；持旧秘钥的粉丝会看到"预览秘钥已失效"）。

- [ ] **Step 3: junction 改指向（PowerShell，两条 skill 各执行一次）**

```powershell
cmd /c rmdir "C:\Users\wangk\.agents\skills\survivallog-release"
cmd /c mklink /J "C:\Users\wangk\.agents\skills\survivallog-release" "E:\Game\Mod\survivallog-mods\survivallog-skills\survivallog-release"
cmd /c rmdir "C:\Users\wangk\.agents\skills\survivallog-cos"
cmd /c mklink /J "C:\Users\wangk\.agents\skills\survivallog-cos" "E:\Game\Mod\survivallog-mods\survivallog-skills\survivallog-cos"
```

`rmdir` 对 junction 只删链接、不删目标。旧克隆 `C:\Users\wangk\.agents\skills-survivallog` 留在原地。

- [ ] **Step 4: 验证**

`cmd /c dir /AL C:\Users\wangk\.agents\skills` 显示两条 junction 指向 `E:\Game\Mod\survivallog-mods\survivallog-skills\…`；`findstr "stage.ps1" C:\Users\wangk\.agents\skills\survivallog-release\SKILL.md` 有命中。

- [ ] **Step 5: 提交并 push（作者明确要求；只加这两个文件）**

```bash
git -C E:/Game/Mod/survivallog-mods/survivallog-skills add survivallog-release/SKILL.md survivallog-cos/SKILL.md
git -C E:/Game/Mod/survivallog-mods/survivallog-skills commit -m "docs：release 与 cos skill 补发预览、转正流程，预览区契约与换秘钥命令"
git -C E:/Game/Mod/survivallog-mods/survivallog-skills push origin main
git -C E:/Game/Mod/survivallog-mods/survivallog-skills log --oneline -1 origin/main
git -C E:/Game/Mod/survivallog-mods/survivallog-skills status --short
```

Expected：`origin/main` 的最新提交是本次提交；`status --short` 仍只剩作者原有的 `survivallog-cover` 两项。

---

### Task 12: 端到端验收（须作者同意后执行）

**前置**：作者指定用于验收的 mod `<X>` 与版本，并同意写桶、删桶内对象、发 GitHub release；游戏未运行或作者不在玩。Task 2–11 全部完成。

- [ ] **Step 1: 留底**：把公开 `suite.json`、`mods/<X>/update.json`、`mods/<X>/versions.json`（存在则）复制到 `%TEMP%\mc_e2e_backup\`。

- [ ] **Step 2: 发预览**：`stage.ps1 -Mod <X> -Stage preview -Yes`。核对：预览根三件可读（`Read-CosJson`）；Step 1 的三件内容与执行前一致；GitHub 无新 release；结尾有安装器提醒。随后再执行一次 `stage.ps1 -Mod <X> -Stage preview -DryRun` → Expected：拒绝"该版本已在预览区"。

- [ ] **Step 3: 激活与更新**：部署新 dll，面板「预览」里输入秘钥 → 「预览已开启」；`<X>` 行带 `预览` 标；点更新 → 确认窗有预览提示 → 下载就绪 → 重启生效。

- [ ] **Step 4: 版本列表**：`<X>` 的「选择版本」里预览版本行带标签，公开版本行不带。

- [ ] **Step 5: 秘钥有效但预览区为空**（Review Focus）：`stage.ps1 -Mod <X> -Remove -Yes` 后点「检查更新」→ 仍是「预览已开启」，无标签，不出现失效提示（`mods: []` 的预览根 = 200）。随后重新执行 Step 2。

- [ ] **Step 6: 错误秘钥**：面板里关闭预览后输入错误秘钥 → 红字提示，列表不变。

- [ ] **Step 7: 关闭预览**：标消失；已装的 `<X>` 保持可用。

- [ ] **Step 8: 秘钥失效**：重新激活正确秘钥后，把 cfg 的 `Preview.Key` 改成任意错误值（模拟换秘钥后持旧秘钥），点「检查更新」→ toast「预览秘钥已失效」，按钮变「预览已失效」，列表退回正式版。再把 cfg 改回正确秘钥，点「检查更新」→ 回到「预览已开启」。

- [ ] **Step 9: 转正**：`promote.ps1 -Mod <X> -Yes`。核对：公开三件含该版本；GitHub 有 `v<版本>` release，tag 指向预览台账行的 `commit`，zip 的 MD5 与预览包一致；预览区无 `<X>` 条目；面板里 `<X>` 不再带标、无更新提示；再执行一次 `promote.ps1 -Mod <X> -Yes` 输出"该 mod 不在预览区"且退出码 0。

- [ ] **Step 10: 清理与汇报**：恢复 cfg（`Preview.Key` 清空、`Debug.DevChannel = false`）；删除 `%TEMP%\mc_e2e_backup\`；汇报通过项与未验证项。未实跑项固定包含两条：门槛 5（未推送的提交）与 `promote.ps1` 的"预览记录已过期、只清理"分支——两者都要改动作者的正式发布状态才能触发，以代码走查代替。

---

## 发布顺序（代码完成后）

1. 作者定 ModCenter 新版版本号，在 CHANGELOG 把 `## 未发布` 改成该版本节；`release.ps1 -Yes` 发 ModCenter，随后跑一次 `publish-index.ps1 -Yes`。
2. `stage.ps1 -Mod <X> -Stage preview` 发第一个预览版；首次运行时记下打印的秘钥。
3. 把秘钥发到粉丝群。

## 自检记录

- **spec 覆盖**：§1 阶段模型 → Task 2、3、5；§2 COS 布局与秘钥 → Task 1、2（发布侧），Task 4、6（客户端），Task 11 Step 2（换秘钥命令）；§3 发布侧 → Task 1、2、3，安装器注意事项 → Task 2 Step 6 与 Task 11 Step 1；§4 名单 → Task 4、5、6；§5 开发状态 → Task 6 Step 7；§6 面板 → Task 8、9；§7 协议增量 → Task 4、6、7、9；§8 版本台账 → Task 7；§9 文档同步 → Task 10、11；§10 失败与边界 → 各任务的验证步骤与 Task 12；§11 验收清单 → Task 2 Step 7、Task 3 Step 6、Task 6 Step 10、Task 7 Step 5、Task 9 Step 9、Task 12。
- **类型一致性**：`PreviewChannel.Key / Enabled / KeyHashOf / SetState / Activate / Clear / DevChannel`、`RepoClient.PreviewRootOf / FetchPreview / FetchVersionsEx`、`SuiteRoster.Apply / ClearPreview / ReleaseEntries / PreviewEntries / Merge`、`VersionCatalog.Clear`、`ConfigBridge.HandlePreviewSet / HandlePreviewClear / IsDevMod`、`stageTagHtml / previewModalHtml / openPreviewModal / onPreviewSnapshot`、`Get-PreviewKeyHash / Get-PreviewRoot / Read-CosJsonOptional / Remove-SuiteRow / Remove-CosObject` 在各任务间一致。
- **Review Focus**：五条各自落在 Task 6 Step 10（第 4、5、6 项）、Task 4 Step 5、Task 12 Step 5、Task 2 Step 7 场景 1。
- **未实跑项**：门槛 5（未推送的提交）与 `promote.ps1` 的"预览记录已过期、只清理"分支只有代码走查（Task 2 Step 7 场景 6、Task 12 Step 10）。
- **篇幅**：计划与 spec 相当，未抄写函数体。
