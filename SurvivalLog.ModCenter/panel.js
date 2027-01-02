/* ModCenter 面板 JS（内嵌资源 SurvivalLog.ModCenter.panel.js）。
 * 任务 7 = 完整面板（原型 v4 移植：docs/superpowers/specs/2026-10-24-modcenter-prototype.html
 * 的 <style> 面板段 + renderSide/renderCfg/ctl/toast/toggle/ovr 逻辑；场景模拟与 demo-bar 不迁）。
 * v2 生命周期任务 7 = 图标徽标系统 + 待生效条（原型 2026-10-28-modcenter-v2-prototype.html
 * 移植）：mod 行内 ics 容器（mod.ics=[{k,tip,click?}]，k=red|orange|yellow，
 * 悬停 title 全文，click 路由 cf=冲突详情弹窗/upd=更新确认弹窗壳，
 * 无 click=纯状态；v3.2 起为**裸 SVG 图标**（作者拍板去圆片描边/底色；内嵌 Lucide 路径
 * 离线渲染）；v4 三标记体系（作者拍板）：⚠红18px=确定不可用（L1 严重冲突/未安装）、
 * ⚠橙15px=其余一切告警（碰撞/叠加/版本不符）、↑黄18px=仅有新版本；↓/⊘/⟳/蓝 退役；
 * 底部待生效条（__mcEvent MC_PENDING_SUMMARY{n,labels}，n>0
 * 显示；v2 任务 13 撤销/立即重启两钮接真）；弹窗=面板内浮层（.mc-modal-bg/.mc-modal 同款，
 * ESC/点底关闭，弹窗开着时 ESC 先关弹窗再关面板）。ics 缺省时行渲染与 v1 完全一致
 * （快照协议向后兼容）。
 * v2 生命周期任务 8 = 套件仓库页 + 更新确认链（同原型仓库段照抄）：侧栏入口卡
 * （.__mc-repo-entry 计数徽标）→ 主区仓库视图（.__mc-repo-row 五态：更新 pri/降级 org/
 * 安装 blue/告警 org/✓最新；Remote=null=红字"检查失败"绝不显示"已是最新"；← 返回/
 * 检查更新 blue/全部更新 pri）；真数据更新确认弹窗（版本对比 kv + 校验/生效说明 +
 * D7 降级红字 + D8 版本告警红字 + 橙"降级到 X"/琥珀"更新到 X"主钮）→ 确认后 MC_UPD/MC_INST
 * → 弹窗内联进度条（__mcEvent MC_DL{repoKey,pct,stage} 就地更新，弹窗不重建）；MC_REPO_DATA
 * （rows+lastCheck+checking+dl）驱动视图与入口卡计数（v4：⊘ 消歧 g 字段随三标记体系退役）。
 * v2 生命周期任务 9 = 加载排序模式（原型排序段照抄）：侧栏底部按钮切换（ST.ord 面板内状态，
 * 不新开键盘门——与 MC_OPEN/MC_CLOSE 共存）；排序模式侧栏平铺全列表（不分分组，按当前
 * order 序：行=拖柄 ⋮⋮+序号+名+版本+冲突 chip（显示无 click，裁定 4；↑/⚠ 徽标不显示）），
 * HTML5 DnD（dragstart 记源/dragover 上下半区琥珀插入线/drop 重排，事件委托挂 side 免重挂）
 * + 键盘替代（行 tabindex=0 聚焦 ↑↓ 移动，WCAG 2.2 AA）；工具条（说明+恢复默认+保存顺序）；
 * MC_ORDER_GET 拉序（MC_ORDER_DATA{guids[],rows[],def[]}）→ 本地重排 → MC_ORDER_SAVE{guids[]}
 * → MC_ORDER_OK 退出排序模式+toast / MC_ORDER_FAIL 整单拒绝 toast。
 * v2 生命周期任务 10 = 彻底卸载（原型 delHtml 照抄）：详情页维护动作区"卸载…"按钮 →
 * MC_UNINST{guid} → MC_UNINST_DATA{guid,name,self,files[],note?} 渲染确认弹窗（⚠ 红+名称；
 * "将删除".files 三行红字（dll/cfg/记录说明）；"不受影响"；取消/确认卸载 danger 钮）→ 确认
 * MC_UNINST_DO{guid} → 关弹窗（结果 toast/快照由 C# 回推：底条"卸载 X"）。套件名单
 * 单源任务 10：面板自身移出 mod 列表——侧栏无自身行/无 __self 页，C# HandleUninst*
 * 拒绝自身 GUID，自更新入口迁头部版本区。带出：T9 三小件
 * （ORD.src 改存 guid / ordbar 两钮未加载禁用 / HandleOrderSave 兜底在 C# 侧）+ 待生效条
 * 中性档（MC_PENDING_SUMMARY.applied="自定义加载序生效中"——不计入计数、弱化样式）。
 * v2 生命周期任务 11 = 冲突详情弹窗（原型 cfHtml 照抄）：行内 ics 的 click:"cf"（⚠红冲突 /
 * 橙告警小黄叹号）点击 → 占位壳 + MC_CF{guid} → MC_CF_DATA{guid,cards:[{lv,tag,title,
 * who[],reason,tips[]}]} → 每条冲突一卡片（h3 图标+"mod名 · 标签" / 副标题 / 涉及 mod（脚本
 * 碰撞卡省略——标题已点名对方）·原因·处置建议 sec；多卡片间分隔线）+ 关闭/去调序（仅碰撞卡）
 * 两钮（v3.1：停用/卸载按钮退役——入口在左列开关与详情页维护区）；C# 未回包 5s 超时兜底。
 * v2 生命周期任务 12 = L2 补丁碰撞实测：底部"补丁碰撞 N 组"汇总按钮（MC_SCAN_DATA
 * 驱动；点击弹汇总窗，列出全部碰撞组含未知来源；框架侧多 owner 组标注"框架侧 N 组未计入"
 * 单独披露、不铺行——Ruling 14②；含"重新扫描"→ MC_SCAN）＋ 行内聚合橙标（小黄叹号）
 * （C# 每 mod 一枚，click:"cf" 复用冲突详情弹窗的橙卡片；停用行 w:true → __mc-weak 弱化）；
 * 灰卡（lv=gray）标题用"同域 mod"（T11 M4）；T11 M2/M3/M5/M6 为 C# 侧表/文案修正。
 * v3.1（2026-10-30 二次反馈）：普通告警字形统一（⇄/◎ 退役）；L2 碰撞卡在 C# 侧合并。
 * v3.2（2026-10-31 作者拍板）：①裸 SVG 图标（无圆片描边/底色，方案 A 形状语言）；②L2 碰撞
 * 进一步合并为**每 mod 一张卡**（对方=全组去重短名，不再按 owner 组铺卡），标题去 GUID 括注。
 * v2 生命周期任务 13 = 立即重启助手：底部待生效条两钮接真——"撤销"→ MC_PENDING_UNDO
 * （C# 移除 pending.json：ops 与 order 一并清，回到默认加载序）→ 快照+摘要+toast 由 C# 回推；
 * "立即重启"→ 确认弹窗（面板内浮层，文案含"将退出游戏并在约 10 秒后自动重启以应用 N 项
 * 待生效操作。未保存的对局进度会丢失。"，取消/确认重启）→ 确认后 MC_RESTART → C# 拉分离
 * 进程并延迟退出本进程；结果 toast 一律 C# 回推（"正在重启游戏…"=已请求重启，拉起失败报错
 * 且游戏不退出——不假装成功）。
 * 套件名单单源任务 13 = 版本选择弹窗：详情页维护区「版本」按钮（名单内、非自身）与安装/
 * 更新确认弹窗「选择版本」→ MC_VER_GET {repoKey} → MC_VER_DATA {repoKey,current,versions}
 * （台账发布侧最新在前，照序渲染 v/date/notes 摘要；v===current 标「使用中」）→ 每行
 * 「安装此版本」→ MC_UPD_VER {repoKey,version}（低于 current 先降级红字二次确认；发送后
 * 弹窗就地转 MC_DL 进度态，同 openRepoModal 更新链）；C# 未回包 5s 超时兜底。
 *
 * 注入落点：Root 文档（C# WebBridge.ExecuteJavaScript 上下文）。__McInstalled 守卫幂等。
 * 全局契约（C# Ticker / MenuEntryInjector 对齐）：__McInstalled / __mcOutbox / __mcDrain /
 * __mcOpen(hostDoc) / __mcClose / __mcEsc(e) / __mcRender(snapshot) / __mcEvent(event)。
 * 调试镜像：window.__mcLastSnapshot / __mcLastEvent（T6 存根语义保留，CDP 断言用）。
 *
 * 面板 DOM 挂「入口按钮所在 iframe 文档」（host doc，T5 结论：Root 无 clickThrough）。
 * 点击可达性：宿主页 webui-core clickThrough 清单 = .unity-interactive, button, input,
 * select, a, [data-interactive]——因此左列 mod 行（div）显式带 data-interactive，其余
 * 可点元素一律 button/input/select（原型里的 span 开关改为 button，样式全量自带）。
 *
 * 数据流（T6 契约）：收 __mcRender(snapshot) 全量重绘（无 diff，官方模式）；
 * snapshot = {self:{ver}, mods:[ModInfo], tp:[ModInfo]}，
 * ModInfo={guid,name,en,desc,enabled,groups:[{title,items:[Item]}],ovr?:[{id,ms}],acts?:[{id,n,c,ms}]}，
 * Item={k,l,t,v,min?,max?,st?,b,note?,opts?}。发消息 push __mcOutbox：
 * MC_SET{guid,section,key,value}（section/key 从展示键 k 按首个 '.' 拆分——C# Match
 * 接受真实节名+主键/组合展示键/任一实写键）/ MC_TOGGLE_MOD{guid,enabled} / MC_OPEN{host}
 * / MC_CLOSE{host?,why?}（why='host-doc-gone' 为任务 8 孤儿看门狗补发）。ovr 清单序列化
 * （"id:ms,id:ms" 整串写 其他.Overrides）由本文件承担。acts=动作目录（v2.0.7，QuickAction
 * v1.8.0+ 产 QuickActionCatalog.txt）——动作覆盖新增走五分类下拉显示动作名，无 acts 回退 ID 手输。
 *
 * 全部元素 id/class 与样式 __mc 前缀且选择器锚定 #__mc_overlay（零泄漏）；不碰官方
 * tabs 数组与页面数据（CabinetEverywhere C6 决策同款）。
 * v2.0.9 = 使用说明弹窗：每个套件 mod 详情页标题行右侧「使用说明」按钮（USAGE 按 guid
 * 映射，九套件 mod + 本面板；文案以各仓源码扫描为基线——2026-11-08 四路子智能体实证，
 * 含与 README 出入的修正）→ 通用浮层弹窗分「怎么用/提示」两段
 * 编号要点；tp 第三方无说明不显示按钮。纯前端静态内容（不发消息、不占快照协议），见
 * renderCfg 前的 USAGE 表段。
 * 套件名单单源任务 16 = 错误日志面板（原型 2026-11-21-error-log-panel-prototype 定稿）：
 * 头部「错误日志」按钮 + 告警弹窗运行异常卡「查看错误日志」→ MC_ERR_GET → MC_ERR_DATA
 * {gameVer,rows:[{guid,name,ver,suite,count,last,entries:[{t,lv,src,msg,stack,rep}]}]}
 * → 内容区整体换视图（← 返回；左栏按 suite 布尔分组套件/三方——未归属归三方、组标题仅
 * 非空时出现、全空「暂无错误」；右栏详情头名/版本/GUID + 「仅保留最近 50 条」+ 单一复制
 * 图标 + 条目卡时间/级别/来源/消息（rep>1 内联「（重复 N 次）」）+ 可展开堆栈）。无清空/
 * 批量/单条复制按钮、无历史（会话级，重启即空）。复制=copyText 三级降级（clipboard →
 * execCommand → 手动复制弹窗），环境头带 ModCenter 版本/游戏版本/时间戳。
 */
(function () {
  if (window.__McInstalled) return;
  window.__McInstalled = true;

  /* ---- outbox：JS → C# 单向通道（优先经 vuplex.postMessage 主动直推，桥未就绪时缓冲兜底） ---- */
  var _mcBuf = [];
  function _mcFlush() {
    if (!_mcBuf.length) return false;
    if (!window.__MC_BRIDGE__ || !window.vuplex || !window.vuplex.postMessage) return false;
    var batch = _mcBuf.splice(0);
    try {
      window.vuplex.postMessage('__MODCENTER__:' + JSON.stringify(batch));
      return true;
    } catch (e) {
      _mcBuf = batch.concat(_mcBuf);
      return false;
    }
  }
  window.__mcFlush = _mcFlush;
  window.__mcOutbox = {
    push: function () {
      for (var i = 0; i < arguments.length; i++) _mcBuf.push(arguments[i]);
      _mcFlush();
      return _mcBuf.length;
    }
  };
  window.__mcDrain = function () { return _mcBuf.splice(0); };
  window.addEventListener('vuplexready', function () {
    _mcFlush();
    if (window.__mcNotifyReady) window.__mcNotifyReady();
  });

  var BADGE = {
    now:    { t: '\u7acb\u5373\u751f\u6548', ic: 'bolt',    cls: '__mc-b-now' },
    reload: { t: '\u8bfb\u6863\u540e',       ic: 'folder',  cls: '__mc-b-reload' },
    reboot: { t: '\u91cd\u542f\u540e',       ic: 'pend',    cls: '__mc-b-reboot' },
    cfg:    { t: '\u5df2\u5199 cfg',         ic: 'sliders', cls: '__mc-b-cfg' },
  };
  var TOAST_T = {
    now:    { t: '\u5df2\u7acb\u5373\u751f\u6548', cls: '__mc-t-now', ms: 3000 },
    reload: { t: '\u8bfb\u6863\u540e\u751f\u6548', cls: '__mc-t-reload', ms: 3000 },
    reboot: { t: '\u91cd\u542f\u6e38\u620f\u540e\u751f\u6548', cls: '__mc-t-reboot', ms: 4500 },
    cfg:    { t: '\u5df2\u4fdd\u5b58\uff0c\u4f55\u65f6\u89c1\u6548\u770b\u8be5 mod', cls: '__mc-t-now', ms: 3000 },
    info:   { t: '', cls: '__mc-t-info', ms: 3000 },
    err:    { t: '\u6ca1\u6210\u529f', cls: '__mc-t-err', ms: 4500 },
  };
  var SELF_NAME = 'Mod \u7ba1\u7406\u4e2d\u5fc3'; // Mod 管理中心
  var SELF_GUID = 'com.local.survivallog.modcenter'; // v2.0.4：自身真实 GUID（C# ModCenterPlugin.Guid 同源；头部更新入口/排序面路由用）
  var OVR_SECTION = '\u5176\u4ed6', OVR_KEY = 'Overrides'; // 宿主 cfg 键与动作加速清单声明（modcenter.json lists.key）同源

  /* ---- 状态：host/root=宿主文档与面板根；snap=最近快照；sel=guid ----
   * v2 任务 7：pend=最近 MC_PENDING_SUMMARY（底部待生效条数据，跨开关面板保留）；
   * pendEl/pendTx/mbg/mdl=待生效条与浮层弹窗元素（随面板建/拆）。
   * v2 任务 8：repo=仓库视图开着；repoData=最近 MC_REPO_DATA（跨开关保留）；dl=当前下载链
   * {repoKey,pct,stage}；mdlRepoKey=更新确认弹窗归属仓（MC_DL 进度归属判定）。
   * v2 任务 9：ord=排序模式开着（面板内状态，跨开关保留同 repo）；order=本地工作序
   * （guids[]，进排序模式拉 MC_ORDER_DATA 填充；未保存的本地重排跨开关面板保留）；
   * ordRows=最近 MC_ORDER_DATA（含 rows 显示元数据与 def 默认序）；ordSaving=保存
   * 回执（MC_ORDER_OK/FAIL）在途防连点。ORD.src=DnD 源行 guid（拖拽会话期；T10 带出①）。
   * 任务 16：errView=错误日志视图开着；errRows=最近 MC_ERR_DATA.rows；errSel=选中行 guid；
   * errOpen={entryIdx:true}=堆栈展开态（切选/新数据清）；gameVer=MC_ERR_DATA 附带的游戏版本
   * （复制环境头用）；cfgStale=后台快照重渲被开着的 dd 下拉挡下（待下拉关闭后补渲，见 renderCfg）。 */
  var S = { host: null, root: null, side: null, sideCtrl: null, sideFoot: null, seg: null, stFlt: null, searchIn: null, searchClr: null, cfg: null, sub: null, toastEl: null, patchBtn: null, stageEl: null, pendEl: null, pendTx: null, mbg: null, mdl: null, mdlRepoKey: null };
  var ST = { snap: null, sel: null, flt: 'all', st: '', stKeep: Object.create(null), q: '', pend: null, repoData: null, dl: null, chkWaiting: false, ord: false, order: null, ordRows: null, ordSaving: false, uninstGuid: null, cfGuid: null, scan: null, patchOpen: false, scanWait: false, verKey: null, errView: false, errRows: null, errSel: null, errOpen: {}, gameVer: '', stageBusy: false, stageWant: null, stageWait: false, stageKey: '', stageMsg: null, cfgStale: false };
  var ORD = { src: null }; // v2 任务 9：拖拽源 guid（null=无拖拽会话；T10 带出①：改存 guid 防拖拽中键盘重排错位）
  var TH = Object.create(null); // 滑条 100ms 节流句柄表
  var uninstTimer = null;       // v2 任务 10：MC_UNINST_DATA 等待超时句柄
  var cfTimer = null;           // v2 任务 11：MC_CF_DATA 等待超时句柄
  var verTimer = null;          // 套件名单单源任务 13：MC_VER_DATA 等待超时句柄
  var verData = null;           // 任务 13：最近版本台账 {repoKey,name,current,versions}（降级确认「返回」重渲列表用）
  var chkTimer = null;          // v3.3：MC_CHK 检查超时兜底句柄（busy 复位）
  var stageTimer = null;        // v2.5.0：切换 release/preview 等待 C# 回快照的超时句柄

  var CSS = ''
    + '#__mc_overlay{--mc-scrim:rgba(5,7,12,.82);--mc-bg:#11141c;--mc-side:#151923;--mc-card:#1a1f2c;--mc-card-2:#1f2535;--mc-input:#0d1017;--mc-hover:rgba(255,255,255,.045);--mc-line:rgba(255,255,255,.08);--mc-line-2:rgba(255,255,255,.14);--mc-tx-1:#f1f3f8;--mc-tx-2:#a6b0c4;--mc-tx-3:#7f8a9f;--mc-amber:#e8a33d;--mc-amber-hi:#f3b859;--mc-amber-bg:rgba(232,163,61,.13);--mc-amber-bd:rgba(232,163,61,.38);--mc-ws:#38bdf8;--mc-ws-bg:rgba(56,189,248,.12);--mc-ws-bd:rgba(56,189,248,.32);--mc-bep:#a5b4fc;--mc-bep-bg:rgba(165,180,252,.10);--mc-bep-bd:rgba(165,180,252,.24);--mc-green:#34d399;--mc-blue:#60a5fa;--mc-blue-bg:rgba(96,165,250,.11);--mc-red:#f87171;--mc-red-bg:rgba(248,113,113,.12);--mc-red-bd:rgba(248,113,113,.32);--mc-org:#fb923c;--mc-org-bg:rgba(251,146,60,.12);--mc-org-bd:rgba(251,146,60,.34);--mc-yel:#facc15;--mc-purp:#c084fc;position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:var(--mc-scrim);}'
    + '#__mc_overlay *{box-sizing:border-box;margin:0;padding:0;}'
    + '#__mc_overlay code{font-family:Consolas,monospace;font-size:11.5px;color:var(--mc-tx-1);background:rgba(0,0,0,.32);border:1px solid rgba(255,255,255,.1);border-radius:5px;padding:1px 6px;}'
    + '#__mc_overlay #__mc_panel{width:min(1320px,94%);height:min(840px,90%);background:var(--mc-bg);border:1px solid var(--mc-line-2);border-radius:16px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 28px 90px rgba(0,0,0,.82),0 0 0 1px rgba(255,255,255,.04) inset;font-family:"Segoe UI","Microsoft YaHei UI","Microsoft YaHei",system-ui,sans-serif;color:var(--mc-tx-1);user-select:none;position:relative;}'
    + '#__mc_overlay .__mc-head{display:flex;align-items:center;gap:12px;height:56px;padding:0 18px;flex-shrink:0;background:linear-gradient(180deg,#1e2433 0%,#181d2a 100%);border-bottom:1px solid var(--mc-line);}'
    + '#__mc_overlay .__mc-brand{display:flex;align-items:center;gap:10px;}'
    + '#__mc_overlay .__mc-brand-ic{width:30px;height:30px;border-radius:8px;background:linear-gradient(135deg,rgba(232,163,61,.24),rgba(232,163,61,.06));border:1px solid var(--mc-amber-bd);color:var(--mc-amber);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;}'
    + '#__mc_overlay .__mc-brand-ic svg{width:17px;height:17px;}'
    + '#__mc_overlay .__mc-title{font-size:15.5px;letter-spacing:1.2px;font-weight:700;color:var(--mc-tx-1);}'
    + '#__mc_overlay .__mc-ver-pill{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:rgba(255,255,255,.045);border:1px solid var(--mc-line);font-size:11.5px;font-family:Consolas,monospace;color:var(--mc-tx-2);}'
    + '#__mc_overlay .__mc-sub{font-size:11.5px;color:var(--mc-tx-2);}'
    + '#__mc_overlay .__mc-sub.__mc-sub-upd{color:var(--mc-yel);cursor:pointer;font-weight:600;}'
    + '#__mc_overlay .__mc-stage{display:inline-flex;align-items:center;gap:3px;font-size:11.5px;color:var(--mc-tx-3);font-family:Consolas,monospace;font-weight:400;flex-shrink:0;white-space:nowrap;}'
    + '#__mc_overlay .__mc-stage-sep{color:rgba(255,255,255,.22);margin-right:2px;}'
    + '#__mc_overlay .__mc-stage-ro{cursor:default;}'
    + '#__mc_overlay .__mc-stage-busy{opacity:.5;pointer-events:none;}'
    + '#__mc_overlay .__mc-stage-key input{width:100%;background:var(--mc-input);border:1px solid var(--mc-line-2);border-radius:8px;padding:8px 11px;font-family:inherit;font-size:12.5px;color:var(--mc-tx-1);outline:none;}'
    + '#__mc_overlay .__mc-stage-key input:focus{border-color:var(--mc-amber);}'
    + '#__mc_overlay .__mc-stage-msg{margin-top:6px;font-size:12px;line-height:1.6;color:var(--mc-red);}'
    + '#__mc_overlay .__mc-stage:not(.__mc-stage-ro){cursor:pointer;}'
    + '#__mc_overlay .__mc-stage:not(.__mc-stage-ro):hover .__mc-stage-lb{color:var(--mc-tx-1);}'
    + '#__mc_overlay .__mc-stage:not(.__mc-stage-ro):focus-visible{outline:1px solid var(--mc-amber);outline-offset:3px;border-radius:3px;}'
    + '#__mc_overlay .__mc-stage-preview .__mc-stage-lb{color:var(--mc-amber);font-weight:600;}'
    + '#__mc_overlay .__mc-stage-caret{font-size:9px;opacity:.7;}'
    + '#__mc_overlay .__mc-head-tools{margin-left:auto;display:flex;align-items:center;gap:8px;}'
    + '#__mc_overlay .__mc-head-sep{width:1px;height:20px;background:var(--mc-line);margin:0 2px;}'
    + '#__mc_overlay .__mc-close{width:32px;height:32px;border-radius:8px;border:1px solid var(--mc-line);background:rgba(255,255,255,.025);color:var(--mc-tx-2);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background .15s,border-color .15s,color .15s;}'
    + '#__mc_overlay .__mc-close svg{width:16px;height:16px;}'
    + '#__mc_overlay .__mc-close:hover{border-color:var(--mc-red-bd);background:var(--mc-red-bg);color:var(--mc-red);}'
    /* 主体 + 侧栏 */
    + '#__mc_overlay .__mc-body{flex:1;display:flex;min-height:0;}'
    + '#__mc_overlay .__mc-side-wrap{width:316px;flex-shrink:0;background:var(--mc-side);border-right:1px solid var(--mc-line);display:flex;flex-direction:column;min-height:0;}'
    + '#__mc_overlay .__mc-side-ctrl{padding:10px 10px 0;border-bottom:1px solid var(--mc-line);display:flex;flex-direction:column;gap:8px;flex-shrink:0;}'
    + '#__mc_overlay .__mc-search{position:relative;display:flex;align-items:center;}'
    + '#__mc_overlay .__mc-search-ic{position:absolute;left:10px;top:50%;transform:translateY(-50%);z-index:1;display:inline-flex;align-items:center;justify-content:center;color:var(--mc-tx-3);pointer-events:none;}'
    + '#__mc_overlay .__mc-search-ic svg{width:14px;height:14px;display:block;}'
    + '#__mc_overlay .__mc-search input[type=text]{width:100%;flex:1;min-width:0;background:var(--mc-input);border:1px solid var(--mc-line);color:var(--mc-tx-1);border-radius:8px;padding:6px 26px 6px 29px;font-size:12.5px;font-family:inherit;outline:none;transition:border-color .15s;}'
    + '#__mc_overlay .__mc-search input[type=text]::placeholder{color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-search input[type=text]:focus{border-color:var(--mc-amber-bd);}'
    + '#__mc_overlay .__mc-search-clr{position:absolute;right:6px;top:50%;transform:translateY(-50%);z-index:1;width:20px;height:20px;border:0;background:transparent;color:var(--mc-tx-3);cursor:pointer;display:none;align-items:center;justify-content:center;border-radius:4px;}'
    + '#__mc_overlay .__mc-search-clr.__mc-show{display:inline-flex;}'
    + '#__mc_overlay .__mc-search-clr:hover{color:var(--mc-tx-1);background:rgba(255,255,255,.07);}'
    + '#__mc_overlay .__mc-search-clr svg{width:12px;height:12px;}'
    + '#__mc_overlay .__mc-seg{display:grid;grid-template-columns:repeat(3,1fr);gap:3px;background:var(--mc-input);padding:3px;border-radius:8px;border:1px solid var(--mc-line);}'
    + '#__mc_overlay .__mc-seg button{border:0;background:transparent;color:var(--mc-tx-3);border-radius:6px;padding:4px;font-size:11.5px;font-weight:500;cursor:pointer;font-family:inherit;display:inline-flex;align-items:center;justify-content:center;gap:4px;transition:background .15s,color .15s;white-space:nowrap;}'
    + '#__mc_overlay .__mc-seg button:hover{color:var(--mc-tx-2);}'
    + '#__mc_overlay .__mc-seg button.__mc-act{background:var(--mc-card-2);color:var(--mc-tx-1);box-shadow:0 1px 2px rgba(0,0,0,.35);}'
    + '#__mc_overlay .__mc-seg button.__mc-act[data-flt="ws"]{color:var(--mc-ws);}'
    + '#__mc_overlay .__mc-seg button.__mc-act[data-flt="bep"]{color:var(--mc-bep);}'
    + '#__mc_overlay .__mc-seg-cnt{font-size:10.5px;opacity:.7;font-family:Consolas,monospace;font-variant-numeric:tabular-nums;}'
    + '#__mc_overlay .__mc-stabs{display:flex;align-items:stretch;justify-content:space-between;gap:2px;margin-top:1px;}'
    + '#__mc_overlay .__mc-stabs button{position:relative;border:0;background:transparent;color:var(--mc-tx-3);padding:4px 4px 8px;font-size:11.5px;font-weight:500;cursor:pointer;font-family:inherit;display:inline-flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap;line-height:1.2;transition:color .15s;}'
    + '#__mc_overlay .__mc-stabs button::after{content:"";position:absolute;left:2px;right:2px;bottom:-1px;height:2px;border-radius:2px 2px 0 0;background:transparent;transition:background .15s;}'
    + '#__mc_overlay .__mc-stabs button:hover{color:var(--mc-tx-2);}'
    + '#__mc_overlay .__mc-stabs button:focus-visible{outline:2px solid var(--mc-amber);outline-offset:-2px;border-radius:4px;}'
    + '#__mc_overlay .__mc-stab-cnt{font-size:10.5px;font-family:Consolas,monospace;opacity:.68;font-variant-numeric:tabular-nums;}'
    + '#__mc_overlay .__mc-stabs button.__mc-act{font-weight:600;}'
    + '#__mc_overlay .__mc-stabs button.__mc-act .__mc-stab-cnt{opacity:.95;}'
    + '#__mc_overlay .__mc-stabs button.__mc-act[data-st=""]{color:var(--mc-tx-1);}'
    + '#__mc_overlay .__mc-stabs button.__mc-act[data-st=""]::after{background:var(--mc-amber);}'
    + '#__mc_overlay .__mc-stabs button.__mc-act[data-st="on"]{color:var(--mc-green);}'
    + '#__mc_overlay .__mc-stabs button.__mc-act[data-st="on"]::after{background:var(--mc-green);}'
    + '#__mc_overlay .__mc-stabs button.__mc-act[data-st="off"]{color:var(--mc-tx-1);}'
    + '#__mc_overlay .__mc-stabs button.__mc-act[data-st="off"]::after{background:#cbd5e1;}'
    + '#__mc_overlay .__mc-stabs button.__mc-act[data-st="miss"]{color:var(--mc-amber);}'
    + '#__mc_overlay .__mc-stabs button.__mc-act[data-st="miss"]::after{background:var(--mc-amber);}'
    + '#__mc_overlay .__mc-side{flex:1;overflow-y:auto;padding:6px 8px 10px;display:flex;flex-direction:column;gap:2px;min-height:0;}'
    + '#__mc_overlay .__mc-side>*{flex-shrink:0;}'
    + '#__mc_overlay .__mc-cat{display:flex;align-items:center;justify-content:space-between;font-size:11px;font-weight:600;color:var(--mc-tx-3);letter-spacing:1px;padding:10px 8px 5px;}'
    + '#__mc_overlay .__mc-cat-cnt{font-family:Consolas,monospace;font-size:10.5px;background:rgba(255,255,255,.05);padding:1px 6px;border-radius:999px;color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-mod-row{position:relative;display:flex;align-items:center;gap:10px;padding:9px 10px 9px 10px;border-radius:10px;cursor:pointer;border:1px solid transparent;transition:background .14s,border-color .14s;}'
    + '#__mc_overlay .__mc-mod-row::before{content:"";position:absolute;left:2px;top:9px;bottom:9px;width:3px;border-radius:2px;background:transparent;transition:background .15s;}'
    + '#__mc_overlay .__mc-mod-row:hover{background:var(--mc-hover);}'
    + '#__mc_overlay .__mc-mod-row.__mc-sel{background:rgba(232,163,61,.11);border-color:rgba(232,163,61,.3);}'
    + '#__mc_overlay .__mc-mod-row.__mc-sel::before{background:var(--mc-amber);}'
    + '#__mc_overlay .__mc-mod-row.__mc-kept:not(.__mc-sel){background:rgba(255,255,255,.025);border:1px dashed rgba(255,255,255,.11);}'
    + '#__mc_overlay .__mc-idx{width:22px;flex-shrink:0;text-align:center;font-family:Consolas,"Segoe UI",monospace;font-size:12.5px;font-weight:600;line-height:1;font-variant-numeric:tabular-nums;color:#8893a8;transition:color .14s;}'
    + '#__mc_overlay .__mc-mod-row:hover .__mc-idx{color:var(--mc-tx-2);}'
    + '#__mc_overlay .__mc-mod-row.__mc-off .__mc-idx,#__mc_overlay .__mc-mod-row.__mc-lock .__mc-idx{color:#6c778e;}'
    + '#__mc_overlay .__mc-mod-row.__mc-sel .__mc-idx{color:var(--mc-amber);}'
    + '#__mc_overlay .__mc-row-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;}'
    + '#__mc_overlay .__mc-row-top{display:flex;align-items:center;gap:5px;min-width:0;}'
    + '#__mc_overlay .__mc-nm{font-size:13.5px;font-weight:500;color:var(--mc-tx-1);flex:0 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
    + '#__mc_overlay .__mc-mod-row.__mc-off .__mc-nm,#__mc_overlay .__mc-mod-row.__mc-lock .__mc-nm{color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-row-meta{display:flex;align-items:center;gap:5px;min-width:0;flex-wrap:nowrap;overflow:hidden;}'
    + '#__mc_overlay .__mc-row-end{display:flex;align-items:center;gap:6px;flex-shrink:0;}'
    + '#__mc_overlay .__mc-kind{display:inline-flex;align-items:center;gap:3px;flex-shrink:0;font-size:10.5px;font-weight:600;line-height:1;padding:2px 6px;border-radius:5px;white-space:nowrap;letter-spacing:.2px;}'
    + '#__mc_overlay .__mc-kind svg{width:10px;height:10px;flex-shrink:0;}'
    + '#__mc_overlay .__mc-kind-ws{color:var(--mc-ws);background:var(--mc-ws-bg);border:1px solid var(--mc-ws-bd);}'
    + '#__mc_overlay .__mc-kind-bep{color:var(--mc-bep);background:var(--mc-bep-bg);border:1px solid var(--mc-bep-bd);}'
    + '#__mc_overlay .__mc-mod-row.__mc-off .__mc-kind{opacity:.68;}'
    + '#__mc_overlay .__mc-meta-tx{font-size:11px;color:var(--mc-tx-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
    + '#__mc_overlay .__mc-meta-tx.__mc-m-warn{color:var(--mc-org);font-weight:500;}'
    + '#__mc_overlay .__mc-meta-tx.__mc-m-ws{color:#7dd3fc;}'
    + '#__mc_overlay .__mc-meta-tx.__mc-m-pv{color:var(--mc-amber);font-family:Consolas,monospace;}'
    + '#__mc_overlay .__mc-meta-tx.__mc-m-miss{color:var(--mc-tx-3);font-style:italic;}'
    + '#__mc_overlay .__mc-meta-tx.__mc-m-ok{color:var(--mc-green);}'
    + '#__mc_overlay .__mc-tag{font-size:11px;line-height:16px;padding:0 5px;border-radius:4px;margin-left:5px;flex-shrink:0;white-space:nowrap;}'
    + '#__mc_overlay .__mc-tag-preview{color:var(--mc-amber);background:none;padding:0;font-family:Consolas,monospace;}'
    + '#__mc_overlay .__mc-tag-dev{color:var(--mc-tx-2);background:rgba(154,160,173,.14);}'
    + '#__mc_overlay .__mc-tp-empty{padding:10px;font-size:12px;color:var(--mc-tx-3);text-align:center;}'
    /* 开关 */
    + '#__mc_overlay .__mc-mini-sw{width:34px;height:19px;border-radius:999px;background:#374054;position:relative;cursor:pointer;flex-shrink:0;transition:background .16s,border-color .16s;border:1px solid rgba(255,255,255,.08);appearance:none;outline:none;}'
    + '#__mc_overlay .__mc-mini-sw::after{content:"";position:absolute;left:2px;top:2px;width:13px;height:13px;border-radius:50%;background:#e2e8f0;box-shadow:0 1px 3px rgba(0,0,0,.45);transition:transform .16s,background .16s;}'
    + '#__mc_overlay .__mc-mini-sw.__mc-on{background:#22c55e;border-color:rgba(52,211,153,.5);}'
    + '#__mc_overlay .__mc-mini-sw.__mc-on::after{transform:translateX(15px);background:#fff;}'
    + '#__mc_overlay .__mc-mini-sw.__mc-big{width:44px;height:24px;}'
    + '#__mc_overlay .__mc-mini-sw.__mc-big::after{width:18px;height:18px;left:2px;top:2px;}'
    + '#__mc_overlay .__mc-mini-sw.__mc-big.__mc-on::after{transform:translateX(20px);}'
    + '#__mc_overlay .__mc-mini-sw.__mc-lock{opacity:.36;cursor:not-allowed;pointer-events:none;}'
    /* 右区 Hero + 分组卡 */
    + '#__mc_overlay .__mc-cfg{flex:1;overflow-y:auto;padding:18px 24px 28px;min-width:0;}'
    + '#__mc_overlay .__mc-cfg-inner{max-width:920px;margin:0 auto;display:flex;flex-direction:column;gap:14px;}'
    + '#__mc_overlay .__mc-hero{background:var(--mc-card);border:1px solid var(--mc-line);border-radius:12px;padding:16px 18px;display:flex;flex-direction:column;gap:10px;}'
    + '#__mc_overlay .__mc-hero-top{display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap;}'
    + '#__mc_overlay .__mc-hero-id{flex:1;min-width:220px;display:flex;flex-direction:column;gap:6px;}'
    + '#__mc_overlay .__mc-mod-title{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}'
    + '#__mc_overlay .__mc-mod-title h2{font-size:19px;font-weight:700;letter-spacing:.3px;color:var(--mc-tx-1);}'
    + '#__mc_overlay .__mc-mod-title .__mc-v{font-size:11.5px;color:var(--mc-tx-2);font-weight:400;font-family:Consolas,monospace;}'
    + '#__mc_overlay .__mc-mod-title .__mc-vsel{display:inline-flex;align-items:center;gap:4px;background:rgba(255,255,255,.04);border:1px solid var(--mc-line-2);border-radius:6px;padding:2px 8px;cursor:pointer;font-family:Consolas,monospace;font-size:11.5px;color:var(--mc-tx-2);transition:border-color .15s,color .15s;}'
    + '#__mc_overlay .__mc-mod-title .__mc-vsel:hover{border-color:var(--mc-amber-bd);color:var(--mc-amber);}'
    + '#__mc_overlay .__mc-mod-title .__mc-vwrap{display:inline-flex;align-items:center;gap:4px;}'
    + '#__mc_overlay .__mc-vcaret{font-size:9px;color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-hero-sub{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-mono{font-family:Consolas,monospace;font-size:11.5px;color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-dot-sep{color:rgba(255,255,255,.2);}'
    + '#__mc_overlay .__mc-src-pill{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.05);color:var(--mc-tx-2);}'
    + '#__mc_overlay .__mc-src-pill.__mc-src-ws{color:#7dd3fc;background:rgba(56,189,248,.1);}'
    + '#__mc_overlay .__mc-src-pill.__mc-src-local{color:#fcd34d;background:rgba(251,191,36,.1);}'
    + '#__mc_overlay .__mc-hero-acts{display:flex;align-items:center;gap:8px;flex-shrink:0;}'
    + '#__mc_overlay .__mc-mod-desc{font-size:13px;color:var(--mc-tx-2);line-height:1.68;}'
    + '#__mc_overlay .__mc-hero-notice{padding:9px 12px;font-size:12px;line-height:1.6;}'
    + '#__mc_overlay .__mc-hero-notice b{color:var(--mc-org);font-weight:600;}'
    + '#__mc_overlay .__mc-banner{display:flex;align-items:flex-start;gap:11px;padding:11px 14px;border-radius:10px;border:1px solid transparent;font-size:12.5px;line-height:1.6;}'
    + '#__mc_overlay .__mc-banner-ic{flex-shrink:0;margin-top:2px;}'
    + '#__mc_overlay .__mc-banner-ic svg{width:17px;height:17px;}'
    + '#__mc_overlay .__mc-banner-bd{flex:1;min-width:0;}'
    + '#__mc_overlay .__mc-banner-tt{font-weight:600;margin-bottom:2px;}'
    + '#__mc_overlay .__mc-banner-act{flex-shrink:0;align-self:center;}'
    + '#__mc_overlay .__mc-bn-red{background:var(--mc-red-bg);border-color:var(--mc-red-bd);color:#fecaca;}'
    + '#__mc_overlay .__mc-bn-red .__mc-banner-ic,#__mc_overlay .__mc-bn-red .__mc-banner-tt{color:var(--mc-red);}'
    + '#__mc_overlay .__mc-bn-org{background:var(--mc-org-bg);border-color:var(--mc-org-bd);color:#fed7aa;}'
    + '#__mc_overlay .__mc-bn-org .__mc-banner-ic,#__mc_overlay .__mc-bn-org .__mc-banner-tt{color:var(--mc-org);}'
    + '#__mc_overlay .__mc-bn-ws{background:rgba(56,189,248,.08);border-color:rgba(56,189,248,.26);color:#bae6fd;}'
    + '#__mc_overlay .__mc-bn-ws .__mc-banner-ic,#__mc_overlay .__mc-bn-ws .__mc-banner-tt{color:var(--mc-ws);}'
    /* 分组卡片（保留 __mc-grp 类名兼容） */
    + '#__mc_overlay .__mc-grp,#__mc_overlay .__mc-maint{background:var(--mc-card);border:1px solid var(--mc-line);border-radius:12px;}'
    + '#__mc_overlay .__mc-card-hd{display:flex;align-items:center;gap:8px;padding:11px 16px;background:rgba(255,255,255,.02);border-bottom:1px solid var(--mc-line);border-radius:11px 11px 0 0;flex-wrap:wrap;}'
    + '#__mc_overlay .__mc-card-hd::before{content:"";width:3px;height:13px;border-radius:2px;background:var(--mc-amber);flex-shrink:0;}'
    + '#__mc_overlay .__mc-card-hd h3{font-size:13px;font-weight:600;color:var(--mc-tx-1);letter-spacing:.4px;}'
    + '#__mc_overlay .__mc-card-hd .__mc-hd-tag{margin-left:auto;font-size:11px;color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-card-hd .__mc-hd-meta{margin-left:auto;display:inline-flex;align-items:center;gap:10px;font-size:12px;color:var(--mc-tx-3);flex-wrap:wrap;}'
    + '#__mc_overlay .__mc-card-hd .__mc-hd-badge{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:500;white-space:nowrap;}'
    + '#__mc_overlay .__mc-card-hd .__mc-hd-badge svg{width:13px;height:13px;flex-shrink:0;}'
    + '#__mc_overlay .__mc-card-bd{padding:4px 16px 8px;}'
    + '#__mc_overlay .__mc-item{display:flex;align-items:center;gap:16px;padding:12px 0;border-bottom:1px solid rgba(255,255,255,.055);}'
    + '#__mc_overlay .__mc-item:last-child{border-bottom:0;}'
    + '#__mc_overlay .__mc-item .__mc-info{flex:1;min-width:0;}'
    + '#__mc_overlay .__mc-item .__mc-lb-row{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;}'
    + '#__mc_overlay .__mc-item .__mc-info .__mc-lb{font-size:13.5px;font-weight:500;color:var(--mc-tx-1);}'
    + '#__mc_overlay .__mc-item .__mc-info .__mc-ck{font-size:10.5px;color:var(--mc-tx-3);font-family:Consolas,monospace;opacity:.85;}'
    + '#__mc_overlay .__mc-item .__mc-info .__mc-ck.__mc-note{font-family:inherit;font-size:12px;color:var(--mc-tx-2);margin-top:3px;line-height:1.5;opacity:1;}'
    + '#__mc_overlay .__mc-item.__mc-failed .__mc-ctl,#__mc_overlay .__mc-item.__mc-missing .__mc-ctl{opacity:.38;pointer-events:none;}'
    + '#__mc_overlay .__mc-item .__mc-info .__mc-ck.__mc-fail-note{font-family:inherit;font-size:12px;color:var(--mc-red);margin-top:3px;opacity:1;}'
    + '#__mc_overlay .__mc-item .__mc-ctl{width:min(280px,40%);flex-shrink:0;display:flex;align-items:center;gap:10px;justify-content:flex-end;}'
    + '#__mc_overlay .__mc-item .__mc-badge{width:92px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:flex-end;gap:4px;font-size:11.5px;font-weight:500;white-space:nowrap;}'
    + '#__mc_overlay .__mc-item .__mc-badge svg{width:13px;height:13px;flex-shrink:0;}'
    + '#__mc_overlay .__mc-b-now{color:var(--mc-green);}#__mc_overlay .__mc-b-reload{color:var(--mc-blue);}'
    + '#__mc_overlay .__mc-b-reboot{color:var(--mc-red);}#__mc_overlay .__mc-b-cfg{color:var(--mc-purp);}'
    + '#__mc_overlay .__mc-maint-grid{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:12px 16px;}'
    + '#__mc_overlay .__mc-maint-note{font-size:12px;color:var(--mc-tx-3);margin-right:auto;}'
    /* 版本列表 & Markdown */
    + '#__mc_overlay .__mc-ver-row{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.06);}'
    + '#__mc_overlay .__mc-ver-main{display:flex;align-items:center;gap:8px;min-width:0;flex:1;}'
    + '#__mc_overlay .__mc-ver-date{font-size:11px;color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-ver-cur{font-size:11px;color:var(--mc-green);}'
    + '#__mc_overlay .__mc-ver-acts{display:flex;align-items:center;gap:6px;flex-shrink:0;}'
    + '#__mc_overlay .__mc-iconbtn{width:28px;height:28px;border:1px solid var(--mc-line-2);background:transparent;border-radius:7px;color:var(--mc-tx-2);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;font-family:inherit;transition:.15s;}'
    + '#__mc_overlay .__mc-iconbtn svg{width:14px;height:14px;}'
    + '#__mc_overlay .__mc-iconbtn:hover{border-color:var(--mc-amber-bd);color:var(--mc-amber);}'
    + '#__mc_overlay .__mc-iconbtn-pri{border-color:rgba(96,165,250,.45);color:var(--mc-blue);}'
    + '#__mc_overlay .__mc-iconbtn-pri:hover{border-color:var(--mc-blue);background:var(--mc-blue-bg);}'
    + '#__mc_overlay .__mc-md{font-size:12.5px;line-height:1.72;color:var(--mc-tx-2);word-break:break-word;overflow-wrap:anywhere;}'
    + '#__mc_overlay .__mc-md-h2{font-size:13px;color:var(--mc-amber);font-weight:600;margin:8px 0 4px;}'
    + '#__mc_overlay .__mc-md-h3{font-size:12.5px;color:var(--mc-tx-1);font-weight:600;margin:8px 0 3px;}'
    + '#__mc_overlay .__mc-md-p{margin:3px 0;}'
    + '#__mc_overlay .__mc-md-ul{margin:3px 0 3px 2px;}'
    + '#__mc_overlay .__mc-md-li{position:relative;padding-left:12px;margin:2px 0;}'
    + '#__mc_overlay .__mc-md-li:before{content:"\\2022";position:absolute;left:2px;color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-md-gap{height:6px;}'
    /* 覆盖清单与两级可搜索下拉 */
    + '#__mc_overlay .__mc-ovr-add{display:flex;gap:8px;align-items:center;padding:10px 0 6px;flex-wrap:wrap;}'
    + '#__mc_overlay .__mc-ovr-add input{width:120px;background:var(--mc-input);border:1px solid var(--mc-line-2);color:var(--mc-tx-1);border-radius:7px;padding:5px 9px;font-size:12.5px;font-family:Consolas,monospace;}'
    + '#__mc_overlay .__mc-ovr-dd{position:relative;flex:1 1 auto;min-width:0;max-width:320px;}'
    + '#__mc_overlay .__mc-ovr-dd-btn{width:100%;display:flex;align-items:center;justify-content:space-between;gap:6px;background:var(--mc-input);border:1px solid var(--mc-line-2);color:var(--mc-tx-1);border-radius:7px;padding:6px 10px;font-size:12.5px;cursor:pointer;font-family:inherit;text-align:left;}'
    + '#__mc_overlay .__mc-ovr-dd-btn:hover{border-color:var(--mc-amber-bd);}'
    + '#__mc_overlay .__mc-ovr-dd-btn.__mc-ovr-dd-ph{color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-ovr-dd-caret{color:var(--mc-tx-3);font-size:11px;flex-shrink:0;}'
    + '#__mc_overlay .__mc-ovr-dd-pop{position:absolute;top:calc(100% + 4px);left:0;z-index:8;min-width:100%;width:270px;max-height:280px;overflow:auto;background:#141822;border:1px solid var(--mc-line-2);border-radius:10px;box-shadow:0 14px 36px rgba(0,0,0,.72);padding:5px;}'
    + '#__mc_overlay .__mc-ovr-dd-pop.__mc-ovr-dd-up{top:auto;bottom:calc(100% + 4px);}'
    + '#__mc_overlay .__mc-ovr-dd-pop::-webkit-scrollbar{width:7px;}'
    + '#__mc_overlay .__mc-ovr-dd-pop::-webkit-scrollbar-thumb{background:rgba(255,255,255,.16);border-radius:999px;}'
    + '#__mc_overlay .__mc-ovr-dd-item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 9px;font-size:12.5px;color:var(--mc-tx-1);cursor:pointer;border-radius:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
    + '#__mc_overlay .__mc-ovr-dd-item:hover{background:var(--mc-amber-bg);color:var(--mc-amber);}'
    + '#__mc_overlay .__mc-ovr-dd-cnt{color:var(--mc-tx-3);font-size:11px;flex-shrink:0;}'
    + '#__mc_overlay .__mc-ovr-dd-tools{position:sticky;top:0;display:flex;gap:6px;align-items:center;background:#141822;padding:4px 4px 6px;border-bottom:1px solid var(--mc-line);margin-bottom:4px;z-index:1;}'
    + '#__mc_overlay .__mc-ovr-dd-search{flex:1;min-width:0;background:var(--mc-input);border:1px solid var(--mc-line-2);color:var(--mc-tx-1);border-radius:6px;padding:4px 8px;font-size:12.5px;font-family:inherit;}'
    + '#__mc_overlay .__mc-ovr-dd-back{flex-shrink:0;background:transparent;border:1px solid var(--mc-line-2);color:var(--mc-tx-2);border-radius:6px;padding:4px 8px;font-size:12px;cursor:pointer;font-family:inherit;}'
    + '#__mc_overlay .__mc-ovr-dd-back:hover{color:var(--mc-amber);border-color:var(--mc-amber-bd);}'
    + '#__mc_overlay .__mc-ovr-hint{font-size:12px;color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-ovr-add button{background:var(--mc-amber-bg);border:1px solid var(--mc-amber-bd);color:var(--mc-amber);border-radius:7px;padding:5px 13px;font-size:12.5px;cursor:pointer;font-family:inherit;}'
    + '#__mc_overlay .__mc-ovr-add button:hover{background:rgba(232,163,61,.22);}'
    + '#__mc_overlay .__mc-del{width:28px;height:28px;border-radius:7px;border:1px solid var(--mc-line);background:transparent;color:var(--mc-tx-3);display:inline-flex;align-items:center;justify-content:center;font-size:12px;cursor:pointer;flex-shrink:0;font-family:inherit;line-height:1;}'
    + '#__mc_overlay .__mc-del svg{width:13px;height:13px;}'
    + '#__mc_overlay .__mc-del:hover{border-color:var(--mc-red-bd);background:var(--mc-red-bg);color:var(--mc-red);}'
    + '#__mc_overlay .__mc-ovr-empty{padding:12px 0;font-size:12.5px;color:var(--mc-tx-3);line-height:1.65;}'
    /* mcSpec 3：treeSelect 多层级下拉选择 */
    + '#__mc_overlay .__mc-ts-dd{position:relative;width:100%;min-width:0;}'
    + '#__mc_overlay .__mc-ts-btn{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;background:var(--mc-input);border:1px solid var(--mc-line-2);color:var(--mc-tx-1);border-radius:7px;padding:6px 10px;font-size:12.5px;cursor:pointer;font-family:inherit;text-align:left;transition:border-color .15s,box-shadow .15s;}'
    + '#__mc_overlay .__mc-ts-btn:hover,#__mc_overlay .__mc-ts-btn.__mc-ts-open{border-color:var(--mc-amber);}'
    + '#__mc_overlay .__mc-ts-btn.__mc-ts-open{box-shadow:0 0 0 2px rgba(232,163,61,.18);}'
    + '#__mc_overlay .__mc-ts-btn.__mc-ts-ph{color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-ts-btn-tx{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}'
    + '#__mc_overlay .__mc-ts-caret{color:var(--mc-tx-3);font-size:11px;flex-shrink:0;}'
    + '#__mc_overlay .__mc-ts-pop{position:absolute;top:calc(100% + 4px);right:0;left:auto;z-index:10;width:460px;max-width:min(460px,72vw);max-height:460px;display:flex;flex-direction:column;background:#141822;border:1px solid var(--mc-line-2);border-radius:11px;box-shadow:0 18px 48px rgba(0,0,0,.78);overflow:hidden;}'
    + '#__mc_overlay .__mc-ts-pop[hidden]{display:none;}'
    + '#__mc_overlay .__mc-ts-pop.__mc-ts-up{top:auto;bottom:calc(100% + 4px);}'
    + '#__mc_overlay .__mc-ts-head{flex-shrink:0;background:#171c28;border-bottom:1px solid var(--mc-line);padding:8px 10px;display:flex;flex-direction:column;gap:7px;}'
    + '#__mc_overlay .__mc-ts-tools{display:flex;align-items:center;gap:6px;}'
    + '#__mc_overlay .__mc-ts-search{flex:1;min-width:0;background:var(--mc-input);border:1px solid var(--mc-line-2);color:var(--mc-tx-1);border-radius:6px;padding:5px 9px;font-size:12px;font-family:inherit;outline:none;}'
    + '#__mc_overlay .__mc-ts-search:focus{border-color:var(--mc-amber);}'
    + '#__mc_overlay .__mc-ts-tbtn{flex-shrink:0;background:rgba(255,255,255,.04);border:1px solid var(--mc-line-2);color:var(--mc-tx-2);border-radius:6px;padding:4px 9px;font-size:11.5px;cursor:pointer;font-family:inherit;line-height:1.3;}'
    + '#__mc_overlay .__mc-ts-tbtn:hover{border-color:var(--mc-amber-bd);color:var(--mc-tx-1);}'
    + '#__mc_overlay .__mc-ts-tbtn.__mc-ts-done{background:var(--mc-amber);border-color:var(--mc-amber);color:#12151d;font-weight:600;}'
    + '#__mc_overlay .__mc-ts-tbtn.__mc-ts-done:hover{filter:brightness(1.07);}'
    + '#__mc_overlay .__mc-ts-selbar{display:flex;align-items:center;flex-wrap:wrap;gap:5px;font-size:11.5px;color:var(--mc-tx-3);line-height:1.45;}'
    + '#__mc_overlay .__mc-ts-seltx{color:var(--mc-amber-hi);word-break:break-word;}'
    + '#__mc_overlay .__mc-ts-chip-x{display:inline-flex;align-items:center;gap:4px;background:rgba(248,113,113,.12);border:1px solid rgba(248,113,113,.35);color:#fca5a5;border-radius:5px;padding:1px 6px;font-size:11px;cursor:pointer;font-family:Consolas,monospace;}'
    + '#__mc_overlay .__mc-ts-chip-x:hover{background:rgba(248,113,113,.24);}'
    + '#__mc_overlay .__mc-ts-body{flex:1;min-height:0;overflow-y:auto;padding:8px 10px 10px;display:flex;flex-direction:column;gap:8px;}'
    + '#__mc_overlay .__mc-ts-body>*{flex-shrink:0;}'
    + '#__mc_overlay .__mc-ts-body::-webkit-scrollbar{width:7px;}'
    + '#__mc_overlay .__mc-ts-body::-webkit-scrollbar-thumb{background:rgba(255,255,255,.16);border-radius:999px;}'
    + '#__mc_overlay .__mc-ts-grp{background:rgba(255,255,255,.022);border:1px solid var(--mc-line);border-radius:9px;overflow:hidden;}'
    + '#__mc_overlay .__mc-ts-ghd{display:flex;align-items:center;gap:6px;padding:7px 9px;background:rgba(255,255,255,.025);border-bottom:1px solid var(--mc-line);}'
    + '#__mc_overlay .__mc-ts-grp.__mc-ts-col .__mc-ts-ghd{border-bottom:0;}'
    + '#__mc_overlay .__mc-ts-grp.__mc-ts-col .__mc-ts-gbd{display:none;}'
    + '#__mc_overlay .__mc-ts-gchk{width:17px;height:17px;border-radius:4px;border:1.5px solid var(--mc-line-2);background:var(--mc-input);color:#12151d;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;cursor:pointer;flex-shrink:0;padding:0;line-height:1;}'
    + '#__mc_overlay .__mc-ts-gchk:hover{border-color:var(--mc-amber);}'
    + '#__mc_overlay .__mc-ts-gchk.__mc-ts-chk,#__mc_overlay .__mc-ts-gchk.__mc-ts-ind{background:var(--mc-amber);border-color:var(--mc-amber);color:#12151d;}'
    + '#__mc_overlay .__mc-ts-gchk.__mc-ts-dis{opacity:.38;cursor:not-allowed;}'
    + '#__mc_overlay .__mc-ts-gtog{flex:1;min-width:0;display:flex;align-items:center;gap:6px;background:transparent;border:0;color:var(--mc-tx-1);font-size:12.5px;font-weight:600;cursor:pointer;font-family:inherit;text-align:left;padding:1px 0;}'
    + '#__mc_overlay .__mc-ts-gtog:hover{color:var(--mc-amber-hi);}'
    + '#__mc_overlay .__mc-ts-gcnt{margin-left:auto;font-size:11px;font-weight:500;color:var(--mc-tx-3);font-family:Consolas,monospace;flex-shrink:0;}'
    + '#__mc_overlay .__mc-ts-gcnt.__mc-ts-gcnt-on{color:var(--mc-amber);}'
    + '#__mc_overlay .__mc-ts-gchev{font-size:10px;color:var(--mc-tx-3);flex-shrink:0;width:12px;text-align:center;}'
    + '#__mc_overlay .__mc-ts-gpick{flex-shrink:0;background:rgba(255,255,255,.04);border:1px solid var(--mc-line-2);color:var(--mc-tx-2);border-radius:5px;padding:2px 7px;font-size:11px;cursor:pointer;font-family:inherit;}'
    + '#__mc_overlay .__mc-ts-gpick:hover,#__mc_overlay .__mc-ts-gpick.__mc-ts-on{border-color:var(--mc-amber);background:var(--mc-amber-bg);color:var(--mc-amber-hi);}'
    + '#__mc_overlay .__mc-ts-gbd{padding:8px 9px;display:flex;flex-direction:column;gap:8px;}'
    + '#__mc_overlay .__mc-ts-hint{font-size:11.5px;color:var(--mc-amber-hi);background:rgba(232,163,61,.1);border:1px solid rgba(232,163,61,.26);border-radius:6px;padding:5px 8px;line-height:1.45;}'
    + '#__mc_overlay .__mc-ts-sub{display:flex;flex-direction:column;gap:5px;}'
    + '#__mc_overlay .__mc-ts-subhd{display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:500;color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-ts-grid{display:grid;grid-template-columns:repeat(var(--mc-cols,4),minmax(0,1fr));gap:5px;}'
    + '#__mc_overlay .__mc-ts-opt{display:flex;align-items:center;gap:6px;min-width:0;padding:5px 7px;border-radius:6px;border:1px solid var(--mc-line);background:rgba(255,255,255,.025);color:var(--mc-tx-2);font-size:12px;cursor:pointer;font-family:inherit;text-align:left;transition:border-color .12s,background .12s,color .12s;}'
    + '#__mc_overlay .__mc-ts-opt:hover:not(:disabled){border-color:var(--mc-amber-bd);color:var(--mc-tx-1);background:rgba(255,255,255,.05);}'
    + '#__mc_overlay .__mc-ts-opt.__mc-ts-on{border-color:var(--mc-amber);background:var(--mc-amber-bg);color:var(--mc-tx-1);}'
    + '#__mc_overlay .__mc-ts-opt.__mc-ts-dis,#__mc_overlay .__mc-ts-opt:disabled{opacity:.38;cursor:not-allowed;}'
    + '#__mc_overlay .__mc-ts-box{width:14px;height:14px;border-radius:3px;border:1.5px solid var(--mc-line-2);background:var(--mc-input);display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;flex-shrink:0;color:#12151d;line-height:1;}'
    + '#__mc_overlay .__mc-ts-opt.__mc-ts-on .__mc-ts-box{background:var(--mc-amber);border-color:var(--mc-amber);}'
    + '#__mc_overlay .__mc-ts-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0;}'
    + '#__mc_overlay .__mc-ts-olb{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;}'
    + '#__mc_overlay .__mc-ts-empty{padding:16px 8px;text-align:center;font-size:12px;color:var(--mc-tx-3);}'
    /* 滑条与输入控件 */
    + '#__mc_overlay input[type=range]{-webkit-appearance:none;appearance:none;flex:1;background:transparent;height:18px;cursor:pointer;}'
    + '#__mc_overlay input[type=range]::-webkit-slider-runnable-track{height:5px;border-radius:999px;background:linear-gradient(90deg,var(--mc-amber) 0%,var(--mc-amber) var(--pct,50%),#2b3346 var(--pct,50%),#2b3346 100%);}'
    + '#__mc_overlay input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:15px;height:15px;border-radius:50%;background:#f8fafc;border:2px solid var(--mc-amber);margin-top:-5px;box-shadow:0 1px 4px rgba(0,0,0,.55);}'
    + '#__mc_overlay input[type=range]::-moz-range-track{height:5px;background:#2b3346;border-radius:999px;}'
    + '#__mc_overlay input[type=range]::-moz-range-thumb{width:15px;height:15px;border-radius:50%;background:#f8fafc;border:2px solid var(--mc-amber);}'
    + '#__mc_overlay .__mc-ctl input[type=text]{flex:1;min-width:0;background:var(--mc-input);border:1px solid var(--mc-line-2);color:var(--mc-tx-1);border-radius:7px;padding:5px 9px;font-size:12.5px;text-align:left;font-family:inherit;outline:none;}'
    + '#__mc_overlay .__mc-ctl input[type=text].__mc-numbox,#__mc_overlay input[type=text].__mc-numbox{flex:0 0 auto;width:66px;background:var(--mc-input);border:1px solid var(--mc-line-2);color:var(--mc-tx-1);border-radius:7px;padding:5px 7px;font-size:12.5px;text-align:center;font-family:Consolas,monospace;outline:none;}'
    + '#__mc_overlay .__mc-bov-lb{font-size:11px;color:var(--mc-tx-3);flex-shrink:0;}'
    + '#__mc_overlay .__mc-ovr-add input{flex:0 0 auto;}'
    + '#__mc_overlay input:focus,#__mc_overlay select:focus{border-color:var(--mc-amber);outline:none;}'
    + '#__mc_overlay input[type=text]:disabled{opacity:.5;cursor:not-allowed;}'
    + '#__mc_overlay select{background:var(--mc-input);border:1px solid var(--mc-line-2);color:var(--mc-tx-1);border-radius:7px;padding:6px 10px;font-size:12.5px;font-family:inherit;min-width:130px;max-width:200px;cursor:pointer;}'
    /* 底部栏 & 待生效条（正常流，零遮挡） */
    + '#__mc_overlay .__mc-foot{display:flex;align-items:center;gap:16px;height:40px;padding:0 18px;flex-shrink:0;border-top:1px solid var(--mc-line);background:#161a25;font-size:11.5px;color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-foot .__mc-lg{display:flex;align-items:center;gap:14px;}'
    + '#__mc_overlay .__mc-lg-item{display:inline-flex;align-items:center;gap:4px;}'
    + '#__mc_overlay .__mc-lg-item svg{width:13px;height:13px;}'
    + '#__mc_overlay .__mc-foot .__mc-foot-note{margin-left:auto;}'
    + '#__mc_overlay .__mc-pending{display:none;align-items:center;gap:10px;padding:9px 18px;flex-shrink:0;background:linear-gradient(90deg,rgba(232,163,61,.16) 0%,#1d2333 35%,#1d2333 100%);border-top:1px solid var(--mc-amber-bd);font-size:12.5px;cursor:pointer;}'
    + '#__mc_overlay .__mc-pending.__mc-show{display:flex;}'
    + '#__mc_overlay .__mc-pending.__mc-weak{background:#1a1f2c;border-top-color:var(--mc-line-2);}'
    + '#__mc_overlay .__mc-pending.__mc-pend-reload{background:linear-gradient(90deg,rgba(96,165,250,.15) 0%,#1a2233 35%,#1a2233 100%);border-top-color:rgba(96,165,250,.4);}'
    + '#__mc_overlay .__mc-pending.__mc-pend-reload .__mc-pend-ic{color:var(--mc-blue);}'
    + '#__mc_overlay .__mc-pend-ic{color:var(--mc-amber);display:inline-flex;}'
    + '#__mc_overlay .__mc-pend-ic svg{width:16px;height:16px;}'
    + '#__mc_overlay .__mc-sp{flex:1;}'
    /* Toast */
    + '#__mc_overlay .__mc-toast{position:absolute;left:50%;top:18%;transform:translate(-50%,-10px);background:rgba(17,21,31,.96);border:1px solid rgba(52,211,153,.5);color:var(--mc-tx-1);border-radius:11px;padding:12px 20px;font-size:13.5px;font-weight:600;display:none;box-shadow:0 14px 44px rgba(0,0,0,.72);line-height:1.5;max-width:72%;z-index:12;text-align:center;pointer-events:none;}'
    + '#__mc_overlay .__mc-toast.__mc-show{display:block;}'
    + '#__mc_overlay .__mc-toast small{color:var(--mc-green);display:block;font-size:12px;font-weight:400;margin-top:3px;}'
    + '#__mc_overlay .__mc-toast.__mc-t-now small{color:var(--mc-green);}'
    + '#__mc_overlay .__mc-toast.__mc-t-reboot{border-color:var(--mc-amber-bd);}#__mc_overlay .__mc-toast.__mc-t-reboot small{color:var(--mc-amber);}'
    + '#__mc_overlay .__mc-toast.__mc-t-reload{border-color:rgba(96,165,250,.45);}#__mc_overlay .__mc-toast.__mc-t-reload small{color:var(--mc-blue);}'
    + '#__mc_overlay .__mc-toast.__mc-t-info{border-color:var(--mc-ws-bd);}#__mc_overlay .__mc-toast.__mc-t-info small{color:var(--mc-ws);}'
    + '#__mc_overlay .__mc-toast.__mc-t-err{border-color:var(--mc-red-bd);}#__mc_overlay .__mc-toast.__mc-t-err small{color:var(--mc-red);}'
    + '#__mc_overlay .__mc-loading{padding:40px 0;text-align:center;color:var(--mc-tx-3);font-size:13px;letter-spacing:1px;}'
    /* 行内图标 */
    + '#__mc_overlay .__mc-ics{display:flex;align-items:center;gap:3px;flex-shrink:0;}'
    + '#__mc_overlay .__mc-ic{display:inline-flex;align-items:center;justify-content:center;line-height:1;cursor:pointer;position:relative;border-radius:4px;padding:1px;}'
    + '#__mc_overlay .__mc-ic:hover{filter:brightness(1.25);background:rgba(255,255,255,.06);}'
    + '#__mc_overlay .__mc-ic svg{display:block;width:16px;height:16px;}'
    + '#__mc_overlay .__mc-ic.__mc-sm svg{width:14px;height:14px;}'
    + '#__mc_overlay .__mc-ic.__mc-red{color:var(--mc-red);}'
    + '#__mc_overlay .__mc-ic.__mc-orange{color:var(--mc-org);}'
    + '#__mc_overlay .__mc-ic.__mc-gray{color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-ic.__mc-blue{color:var(--mc-ws);}'
    + '#__mc_overlay .__mc-ic.__mc-yellow{color:var(--mc-yel);}'
    + '#__mc_overlay .__mc-ic.__mc-amber{color:var(--mc-amber);cursor:default;}'
    + '#__mc_overlay .__mc-ic.__mc-weak{opacity:.45;}'
    /* 按钮 */
    + '#__mc_overlay .__mc-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;background:rgba(255,255,255,.035);border:1px solid var(--mc-line-2);color:var(--mc-tx-2);border-radius:8px;padding:7px 13px;font-size:12.5px;font-weight:500;cursor:pointer;font-family:inherit;line-height:1.1;transition:background .15s,border-color .15s,color .15s;white-space:nowrap;}'
    + '#__mc_overlay .__mc-btn svg{display:inline-block;width:14px;height:14px;flex-shrink:0;}'
    + '#__mc_overlay .__mc-btn:hover{border-color:var(--mc-amber-bd);color:var(--mc-tx-1);background:rgba(255,255,255,.06);}'
    + '#__mc_overlay .__mc-btn.__mc-btn-pri{border-color:var(--mc-amber-bd);color:#12151d;background:linear-gradient(180deg,#f2b24e 0%,#e29930 100%);font-weight:600;}'
    + '#__mc_overlay .__mc-btn.__mc-btn-pri:hover{filter:brightness(1.07);color:#0d1017;}'
    + '#__mc_overlay .__mc-btn.__mc-btn-ws{border-color:rgba(56,189,248,.55);color:#081926;background:linear-gradient(180deg,#56ccf9 0%,#30b2eb 100%);font-weight:600;}'
    + '#__mc_overlay .__mc-btn.__mc-btn-ws:hover{filter:brightness(1.07);color:#06131d;}'
    + '#__mc_overlay .__mc-btn.__mc-btn-ws-soft{border-color:var(--mc-ws-bd);color:var(--mc-ws);background:var(--mc-ws-bg);}'
    + '#__mc_overlay .__mc-btn.__mc-btn-ws-soft:hover{background:rgba(56,189,248,.2);border-color:rgba(56,189,248,.5);}'
    + '#__mc_overlay .__mc-btn.__mc-btn-blue{border-color:rgba(96,165,250,.45);color:var(--mc-blue);background:var(--mc-blue-bg);}'
    + '#__mc_overlay .__mc-btn.__mc-btn-blue:hover{background:rgba(96,165,250,.2);}'
    + '#__mc_overlay .__mc-btn.__mc-btn-org{border-color:var(--mc-org-bd);color:var(--mc-org);background:var(--mc-org-bg);}'
    + '#__mc_overlay .__mc-btn.__mc-btn-danger{border-color:var(--mc-red-bd);color:var(--mc-red);background:rgba(248,113,113,.07);}'
    + '#__mc_overlay .__mc-btn.__mc-btn-danger:hover{background:var(--mc-red-bg);border-color:rgba(248,113,113,.55);}'
    + '#__mc_overlay .__mc-btn:disabled{opacity:.42;cursor:not-allowed;}'
    + '#__mc_overlay .__mc-btn.__mc-btn-mini{padding:5px 10px;font-size:12px;border-radius:7px;}'
    + '#__mc_overlay .__mc-btn.__mc-busy svg{animation:__mc-rot .85s linear infinite;}'
    + '#__mc_overlay .__mc-btn.__mc-busy{opacity:.68;cursor:wait;}'
    + '@keyframes __mc-rot{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}'
    /* 浮层弹窗 */
    + '#__mc_overlay .__mc-modal-bg{position:absolute;left:0;top:0;right:0;bottom:0;background:rgba(4,6,11,.74);display:none;align-items:center;justify-content:center;z-index:9;padding:16px;}'
    + '#__mc_overlay .__mc-modal-bg.__mc-show{display:flex;}'
    + '#__mc_overlay .__mc-modal{width:540px;max-width:100%;max-height:88%;overflow-y:auto;background:#1c2230;border:1px solid var(--mc-line-2);border-radius:14px;padding:20px 22px;box-shadow:0 28px 90px rgba(0,0,0,.85);}'
    + '#__mc_overlay .__mc-modal::-webkit-scrollbar{width:7px;}'
    + '#__mc_overlay .__mc-modal::-webkit-scrollbar-thumb{background:rgba(255,255,255,.16);border-radius:999px;}'
    + '#__mc_overlay .__mc-modal.__mc-modal-wide{width:660px;}'
    + '#__mc_overlay .__mc-modal h3{font-size:16px;font-weight:700;display:flex;align-items:center;gap:9px;color:var(--mc-tx-1);}'
    + '#__mc_overlay .__mc-m-sub{font-size:12.5px;color:var(--mc-tx-2);margin-top:5px;line-height:1.6;}'
    + '#__mc_overlay .__mc-m-sec{margin-top:14px;}'
    + '#__mc_overlay .__mc-m-h{font-size:11.5px;font-weight:600;color:var(--mc-amber);letter-spacing:1px;margin-bottom:6px;}'
    + '#__mc_overlay .__mc-m-txt{font-size:12.5px;color:var(--mc-tx-2);line-height:1.72;}'
    + '#__mc_overlay .__mc-m-acts{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:18px;padding-top:14px;border-top:1px solid var(--mc-line);}'
    + '#__mc_overlay .__mc-m-acts .__mc-acts-left{margin-right:auto;display:flex;gap:8px;}'
    + '#__mc_overlay .__mc-ver-cmp{display:inline-flex;align-items:center;gap:8px;margin-top:10px;padding:5px 11px;border-radius:8px;background:var(--mc-input);border:1px solid var(--mc-line);font-family:Consolas,monospace;font-size:12.5px;}'
    + '#__mc_overlay .__mc-risk-box{margin-top:14px;padding:13px 15px;border-radius:10px;background:rgba(251,146,60,.09);border:1px solid var(--mc-org-bd);border-left:3px solid var(--mc-org);}'
    + '#__mc_overlay .__mc-risk-hd{display:flex;align-items:center;gap:7px;font-size:13px;font-weight:700;color:#fdba74;margin-bottom:7px;}'
    + '#__mc_overlay .__mc-risk-hd svg{width:16px;height:16px;flex-shrink:0;}'
    + '#__mc_overlay .__mc-risk-lead{font-size:12.5px;color:#fde4c8;line-height:1.6;margin-bottom:8px;}'
    + '#__mc_overlay .__mc-risk-list{list-style:none;display:flex;flex-direction:column;gap:6px;}'
    + '#__mc_overlay .__mc-risk-list li{position:relative;padding-left:14px;font-size:12px;line-height:1.6;color:var(--mc-tx-2);}'
    + '#__mc_overlay .__mc-risk-list li::before{content:"";position:absolute;left:2px;top:8px;width:5px;height:5px;border-radius:50%;background:var(--mc-org);}'
    + '#__mc_overlay .__mc-risk-list b{color:var(--mc-tx-1);font-weight:600;}'
    + '#__mc_overlay .__mc-shellwarn{margin:4px 4px 8px;padding:9px 12px;border-radius:9px;border:1px solid var(--mc-red-bd);background:var(--mc-red-bg);color:var(--mc-red);font-size:11.5px;line-height:1.55;}'
    + '#__mc_overlay .__mc-scan-grp{border-top:1px solid var(--mc-line);padding-top:9px;margin-top:9px;}'
    + '#__mc_overlay .__mc-scan-grp:first-child{border-top:0;padding-top:0;margin-top:0;}'
    + '#__mc_overlay .__mc-scan-m{font-family:Consolas,monospace;font-size:12.5px;color:var(--mc-tx-1);}'
    + '#__mc_overlay .__mc-scan-o{font-size:11.5px;color:var(--mc-tx-2);margin-top:3px;line-height:1.6;}'
    + '#__mc_overlay .__mc-risk{margin-top:10px;padding:9px 12px;border-radius:8px;font-size:12px;line-height:1.6;background:var(--mc-red-bg);border:1px solid var(--mc-red-bd);color:#fecaca;}'
    + '#__mc_overlay .__mc-pv-note{margin-top:10px;padding:9px 12px;border-radius:8px;font-size:12px;line-height:1.6;background:var(--mc-amber-bg);border:1px solid var(--mc-amber-bd);color:var(--mc-amber);}'
    + '#__mc_overlay .__mc-modal .__mc-files{margin-top:10px;padding:10px 12px;border-radius:8px;background:var(--mc-input);border:1px solid var(--mc-line);font-family:Consolas,monospace;font-size:12px;color:var(--mc-tx-2);line-height:1.85;}'
    + '#__mc_overlay .__mc-modal .__mc-files .__mc-file-del{color:var(--mc-red);}'
    + '#__mc_overlay .__mc-kv{display:flex;align-items:center;gap:10px;padding:7px 0;font-size:13px;flex-wrap:wrap;}'
    + '#__mc_overlay .__mc-kv .__mc-kk{color:var(--mc-tx-2);width:88px;flex-shrink:0;}'
    + '#__mc_overlay .__mc-kv .__mc-kvv{font-family:Consolas,monospace;font-size:12.5px;}'
    + '#__mc_overlay .__mc-dlbar{height:7px;border-radius:999px;background:var(--mc-input);border:1px solid var(--mc-line);overflow:hidden;margin-top:10px;}'
    + '#__mc_overlay .__mc-dlbar i{display:block;height:100%;background:linear-gradient(90deg,#e8a33d,#f7c96e);width:0;transition:width .2s;}'
    /* 排序模式 */
    + '#__mc_overlay .__mc-ordbar{margin:4px 2px 6px;padding:10px 12px;border-radius:10px;border:1px dashed var(--mc-amber-bd);background:rgba(232,163,61,.06);font-size:11.5px;color:var(--mc-tx-2);line-height:1.65;}'
    + '#__mc_overlay .__mc-ordbar .__mc-ord-acts{display:flex;gap:6px;margin-top:8px;}'
    + '#__mc_overlay .__mc-ordbar .__mc-ord-prot{margin-top:6px;color:var(--mc-org);line-height:1.6;}'
    + '#__mc_overlay .__mc-side-foot{padding:9px 10px;border-top:1px solid var(--mc-line);background:rgba(0,0,0,.14);flex-shrink:0;}'
    + '#__mc_overlay .__mc-side-foot button{width:100%;}'
    + '#__mc_overlay .__mc-grip{color:var(--mc-tx-3);font-size:11px;letter-spacing:-2px;cursor:grab;flex-shrink:0;padding:0 2px;}'
    + '#__mc_overlay .__mc-mod-row.__mc-ord-row{padding:7px 10px;}'
    + '#__mc_overlay .__mc-mod-row.__mc-ord-row.__mc-dragging{opacity:.35;}'
    + '#__mc_overlay .__mc-mod-row.__mc-ord-row.__mc-drop-above{box-shadow:0 -2px 0 0 var(--mc-amber);}'
    + '#__mc_overlay .__mc-mod-row.__mc-ord-row.__mc-drop-below{box-shadow:0 2px 0 0 var(--mc-amber);}'
    + '#__mc_overlay .__mc-ver{font-size:11px;color:var(--mc-tx-3);font-family:Consolas,monospace;flex-shrink:0;}'
    /* 错误日志视图 */
    + '#__mc_overlay .__mc-err-empty{padding:24px 18px;text-align:center;font-size:12px;color:var(--mc-tx-3);letter-spacing:1px;}'
    + '#__mc_overlay .__mc-err-top{display:flex;align-items:center;gap:10px;margin-bottom:4px;}'
    + '#__mc_overlay .__mc-err-crumb{font-size:15px;font-weight:600;letter-spacing:.5px;}'
    + '#__mc_overlay .__mc-err-dhead{display:flex;align-items:flex-start;gap:12px;padding:14px 16px;background:var(--mc-card);border:1px solid var(--mc-line);border-radius:12px;}'
    + '#__mc_overlay .__mc-err-dhead h2{font-size:17px;font-weight:700;display:flex;align-items:center;gap:8px;}'
    + '#__mc_overlay .__mc-err-guid{font-size:11px;color:var(--mc-tx-3);font-family:Consolas,monospace;margin-top:4px;word-break:break-all;}'
    + '#__mc_overlay .__mc-err-hint{margin-left:auto;align-self:center;font-size:11.5px;color:var(--mc-tx-3);white-space:nowrap;}'
    + '#__mc_overlay .__mc-err-copy{width:30px;height:30px;border:1px solid var(--mc-line-2);background:transparent;border-radius:7px;color:var(--mc-tx-2);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;cursor:pointer;font-family:inherit;}'
    + '#__mc_overlay .__mc-err-copy:hover{border-color:var(--mc-amber-bd);color:var(--mc-amber);}'
    + '#__mc_overlay .__mc-err-copy svg{width:14px;height:14px;}'
    + '#__mc_overlay .__mc-ecard{background:var(--mc-card);border:1px solid var(--mc-line);border-radius:10px;padding:12px 14px;}'
    + '#__mc_overlay .__mc-ecard-h{display:flex;align-items:center;gap:9px;font-size:11.5px;color:var(--mc-tx-3);font-family:Consolas,monospace;flex-wrap:wrap;}'
    + '#__mc_overlay .__mc-lvl{font-size:10.5px;padding:1px 7px;border-radius:4px;border:1px solid var(--mc-red-bd);color:var(--mc-red);background:var(--mc-red-bg);}'
    + '#__mc_overlay .__mc-lvl.__mc-lvl-fatal{border-color:rgba(239,68,68,.65);background:rgba(239,68,68,.18);color:#fca5a5;}'
    + '#__mc_overlay .__mc-emsg{margin:8px 0 0;font-size:12.5px;line-height:1.55;color:var(--mc-tx-1);word-break:break-word;}'
    + '#__mc_overlay .__mc-estack{margin:8px 0 0;padding:7px 0 0 10px;border-left:2px solid var(--mc-line-2);color:var(--mc-tx-2);font:11.5px/1.6 Consolas,monospace;white-space:pre-wrap;word-break:break-word;overflow:hidden;max-height:54px;transition:max-height .2s ease;}'
    + '#__mc_overlay .__mc-estack.__mc-eopen{max-height:55vh;overflow-y:auto;overflow-x:auto;padding-right:6px;}'
    + '#__mc_overlay .__mc-eexp{margin-top:6px;border:0;background:transparent;color:var(--mc-tx-3);font-size:11.5px;padding:0;cursor:pointer;font-family:inherit;}'
    + '#__mc_overlay .__mc-eexp:hover{color:var(--mc-amber);}'
    + '#__mc_overlay .__mc-copy-ta{width:100%;height:220px;background:var(--mc-input);border:1px solid var(--mc-line-2);color:var(--mc-tx-1);border-radius:8px;padding:8px 10px;font:11.5px/1.5 Consolas,monospace;resize:vertical;user-select:text;}'
    + '#__mc_overlay .__mc-side::-webkit-scrollbar,#__mc_overlay .__mc-cfg::-webkit-scrollbar{width:7px;}'
    + '#__mc_overlay .__mc-side::-webkit-scrollbar-thumb,#__mc_overlay .__mc-cfg::-webkit-scrollbar-thumb{background:rgba(255,255,255,.13);border-radius:999px;}'
    + '#__mc_overlay .__mc-side::-webkit-scrollbar-thumb:hover,#__mc_overlay .__mc-cfg::-webkit-scrollbar-thumb:hover{background:rgba(255,255,255,.22);}'
    /* mcSpec 3：双参数步进表（pair / pairList） */
    + '#__mc_overlay .__mc-dim-head{display:grid;grid-template-columns:minmax(200px,1fr) 114px 14px 114px 86px;align-items:center;gap:8px;padding:7px 16px;font-size:12px;color:var(--mc-tx-3);border-bottom:1px solid rgba(255,255,255,.06);background:rgba(0,0,0,.14);}'
    + '#__mc_overlay .__mc-dim-head .__mc-dim-hc{text-align:center;}'
    + '#__mc_overlay .__mc-dim-head .__mc-dim-hr{text-align:right;}'
    + '#__mc_overlay .__mc-dim-row{display:grid;grid-template-columns:minmax(200px,1fr) 114px 14px 114px 86px;align-items:center;gap:8px;padding:10px 16px;border-bottom:1px solid rgba(255,255,255,.055);transition:background .12s;}'
    + '#__mc_overlay .__mc-dim-head.__mc-dim-noeff,#__mc_overlay .__mc-dim-row.__mc-dim-noeff{grid-template-columns:minmax(200px,1fr) 114px 14px 114px;}'
    + '#__mc_overlay .__mc-dim-row:last-child{border-bottom:0;}'
    + '#__mc_overlay .__mc-dim-row:hover{background:rgba(255,255,255,.025);}'
    + '#__mc_overlay .__mc-dim-row.__mc-dim-hi{background:rgba(232,163,61,.045);}'
    + '#__mc_overlay .__mc-dim-row.__mc-missing .__mc-stp,#__mc_overlay .__mc-dim-row.__mc-missing .__mc-eff,#__mc_overlay .__mc-pl-foot.__mc-missing .__mc-pl-dd{opacity:.38;pointer-events:none;}'
    + '#__mc_overlay .__mc-dim-info{min-width:0;padding-right:8px;}'
    + '#__mc_overlay .__mc-dim-top{display:flex;align-items:center;gap:7px;flex-wrap:wrap;}'
    + '#__mc_overlay .__mc-dim-nm{font-size:13.5px;font-weight:500;color:var(--mc-tx-1);}'
    + '#__mc_overlay .__mc-native-pill{display:inline-flex;align-items:center;padding:1px 6px;border-radius:5px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);font-family:Consolas,monospace;font-size:11.5px;color:var(--mc-tx-3);white-space:nowrap;}'
    + '#__mc_overlay .__mc-dim-btag{display:inline-flex;align-items:center;gap:3px;font-size:11px;font-weight:500;white-space:nowrap;}'
    + '#__mc_overlay .__mc-dim-btag svg{width:11px;height:11px;flex-shrink:0;}'
    + '#__mc_overlay .__mc-dim-note{font-size:12px;color:var(--mc-tx-2);margin-top:3px;line-height:1.45;}'
    + '#__mc_overlay .__mc-dim-sep{text-align:center;font-size:12px;color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-stp{display:inline-flex;align-items:stretch;width:114px;height:30px;border-radius:8px;background:var(--mc-input);border:1px solid var(--mc-line-2);overflow:hidden;transition:border-color .14s,box-shadow .14s,background .14s;}'
    + '#__mc_overlay .__mc-stp.__mc-stp-on{border-color:rgba(232,163,61,.45);background:rgba(232,163,61,.07);}'
    + '#__mc_overlay .__mc-stp:focus-within{border-color:var(--mc-amber);box-shadow:0 0 0 2px rgba(232,163,61,.18);}'
    + '#__mc_overlay .__mc-stp-tag{display:inline-flex;align-items:center;justify-content:center;width:22px;flex-shrink:0;font-size:11.5px;color:var(--mc-tx-3);background:rgba(255,255,255,.03);border-right:1px solid rgba(255,255,255,.07);}'
    + '#__mc_overlay .__mc-stp.__mc-stp-on .__mc-stp-tag{color:var(--mc-amber);background:rgba(232,163,61,.09);border-right-color:rgba(232,163,61,.2);}'
    + '#__mc_overlay .__mc-stp-btn{width:24px;flex-shrink:0;border:0;background:transparent;color:var(--mc-tx-3);font-size:14px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;font-family:inherit;transition:background .12s,color .12s;}'
    + '#__mc_overlay .__mc-stp-btn:hover{background:rgba(255,255,255,.07);color:var(--mc-tx-1);}'
    + '#__mc_overlay .__mc-stp-btn:active{background:var(--mc-amber-bg);color:var(--mc-amber);}'
    + '#__mc_overlay .__mc-stp-in{flex:1;min-width:0;width:42px;border:0;background:transparent;color:var(--mc-tx-3);font-family:Consolas,monospace;font-size:12.5px;font-variant-numeric:tabular-nums;text-align:center;outline:none;padding:0 2px;user-select:text;}'
    + '#__mc_overlay .__mc-stp.__mc-stp-on .__mc-stp-in,#__mc_overlay .__mc-stp.__mc-stp-plain .__mc-stp-in,#__mc_overlay .__mc-stp-in:focus{color:var(--mc-tx-1);font-weight:600;}'
    + '#__mc_overlay .__mc-stp-lock{display:inline-flex;align-items:center;justify-content:center;gap:5px;width:114px;height:30px;border-radius:8px;background:rgba(255,255,255,.025);border:1px dashed rgba(255,255,255,.12);color:var(--mc-tx-3);font-size:12px;}'
    + '#__mc_overlay .__mc-stp-lock svg{width:12px;height:12px;flex-shrink:0;}'
    + '#__mc_overlay .__mc-eff{display:flex;align-items:center;justify-content:flex-end;gap:6px;min-width:0;}'
    + '#__mc_overlay .__mc-eff-val{font-family:Consolas,monospace;font-variant-numeric:tabular-nums;font-size:12px;white-space:nowrap;color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-eff-val.__mc-eff-on{color:var(--mc-amber-hi);font-weight:600;}'
    + '#__mc_overlay .__mc-icbtn{width:26px;height:26px;border-radius:6px;border:1px solid var(--mc-line);background:transparent;color:var(--mc-tx-3);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;padding:0;transition:all .14s;}'
    + '#__mc_overlay .__mc-icbtn svg{width:13px;height:13px;}'
    + '#__mc_overlay .__mc-icbtn:hover{border-color:var(--mc-amber-bd);color:var(--mc-amber);background:var(--mc-amber-bg);}'
    + '#__mc_overlay .__mc-icbtn.__mc-icbtn-del:hover{border-color:var(--mc-red-bd);color:var(--mc-red);background:var(--mc-red-bg);}'
    + '#__mc_overlay .__mc-pl-empty{padding:14px 16px;font-size:12px;color:var(--mc-tx-3);line-height:1.55;}'
    + '#__mc_overlay .__mc-pl-foot{padding:11px 16px;border-top:1px solid var(--mc-line);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;}'
    + '#__mc_overlay .__mc-pl-dd{position:relative;width:100%;max-width:300px;}'
    + '#__mc_overlay .__mc-pl-pop{position:absolute;top:calc(100% + 4px);left:0;z-index:10;width:380px;max-width:min(380px,72vw);max-height:260px;overflow-y:auto;background:#141822;border:1px solid var(--mc-line-2);border-radius:10px;box-shadow:0 16px 40px rgba(0,0,0,.78);padding:5px;}'
    + '#__mc_overlay .__mc-pl-pop[hidden]{display:none;}'
    + '#__mc_overlay .__mc-pl-pop.__mc-ovr-dd-up{top:auto;bottom:calc(100% + 4px);}'
    + '#__mc_overlay .__mc-pl-pop::-webkit-scrollbar{width:7px;}'
    + '#__mc_overlay .__mc-pl-pop::-webkit-scrollbar-thumb{background:rgba(255,255,255,.16);border-radius:999px;}'
    + '#__mc_overlay .__mc-pl-opt{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;padding:7px 10px;border:0;background:transparent;color:var(--mc-tx-1);font-size:12.5px;border-radius:6px;cursor:pointer;text-align:left;font-family:inherit;}'
    + '#__mc_overlay .__mc-pl-opt:hover{background:var(--mc-amber-bg);color:var(--mc-amber-hi);}'
    + '#__mc_overlay .__mc-pl-opt-nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;}'
    + '#__mc_overlay .__mc-pl-opt-nv{font-family:Consolas,monospace;font-size:11px;color:var(--mc-tx-3);flex-shrink:0;}'
    + '#__mc_overlay .__mc-pl-hint{font-size:12px;color:var(--mc-tx-3);}'
    + '#__mc_overlay .__mc-hk-wrap{display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:100%;}'
    + '#__mc_overlay .__mc-hk-btn{min-width:118px;max-width:210px;height:30px;padding:0 11px;border-radius:8px;border:1px solid var(--mc-line-2);background:var(--mc-input);color:var(--mc-tx-1);font-family:Consolas,"Microsoft YaHei",monospace;font-size:12px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:border-color .15s,background .15s,color .15s,box-shadow .15s;}'
    + '#__mc_overlay .__mc-hk-btn:hover{border-color:var(--mc-amber-bd);color:var(--mc-amber-hi);background:var(--mc-amber-bg);}'
    + '#__mc_overlay .__mc-hk-btn.__mc-hk-empty{color:var(--mc-tx-3);font-weight:500;}'
    + '#__mc_overlay .__mc-hk-clr{width:28px;height:30px;flex-shrink:0;border-radius:8px;border:1px solid var(--mc-line-2);background:transparent;color:var(--mc-tx-3);font-size:14px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:border-color .15s,color .15s,background .15s;}'
    + '#__mc_overlay .__mc-hk-clr:hover{border-color:var(--mc-red-bd);color:var(--mc-red);background:var(--mc-red-bg);}'
    + '#__mc_overlay .__mc-hk-mask{position:fixed;inset:0;z-index:2147483000;background:rgba(8,10,16,.66);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:16px;}'
    + '#__mc_overlay .__mc-hk-card{width:min(380px,92vw);background:#171b24;border:1px solid var(--mc-amber-bd);border-radius:12px;padding:18px 20px 16px;box-shadow:0 20px 56px rgba(0,0,0,.78);text-align:center;color:var(--mc-tx-1);}'
    + '#__mc_overlay .__mc-hk-title{font-size:14px;font-weight:600;color:var(--mc-tx-1);margin-bottom:6px;}'
    + '#__mc_overlay .__mc-hk-sub{font-size:12px;color:var(--mc-tx-3);line-height:1.5;margin-bottom:14px;}'
    + '#__mc_overlay .__mc-hk-keys{min-height:42px;padding:8px 14px;border-radius:9px;border:1px dashed var(--mc-amber-bd);background:var(--mc-amber-bg);color:var(--mc-amber-hi);font-family:Consolas,"Microsoft YaHei",monospace;font-size:14px;font-weight:700;display:flex;align-items:center;justify-content:center;margin-bottom:10px;letter-spacing:.4px;}'
    + '#__mc_overlay .__mc-hk-err{min-height:18px;font-size:12px;color:#ff8a80;line-height:1.45;margin-bottom:12px;}'
    + '#__mc_overlay .__mc-hk-foot{display:flex;justify-content:center;gap:10px;}'
    + '#__mc_overlay .__mc-hk-cancel{height:32px;padding:0 16px;border-radius:8px;border:1px solid var(--mc-line-2);background:var(--mc-input);color:var(--mc-tx-1);font-size:12.5px;cursor:pointer;font-family:inherit;}'
    + '#__mc_overlay .__mc-hk-cancel:hover{border-color:var(--mc-amber-bd);color:var(--mc-amber-hi);}';

  function ensureStyle(doc) {
    if (doc.getElementById('__mc_panel_style')) return;
    var st = doc.createElement('style');
    st.id = '__mc_panel_style';
    st.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(st);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(v) { var n = +v; return isNaN(n) ? String(v) : String(Math.round(n * 1000) / 1000); }
  function badgeOf(b) { return BADGE[b] || BADGE.cfg; }

  /* ================= 面板骨架 ================= */

  function build(doc) {
    ensureStyle(doc);
    var ov = doc.createElement('div');
    ov.id = '__mc_overlay';
    ov.setAttribute('data-interactive', ''); // 全屏矩形进 clickThrough 同步 → 点击落 WebView 且不穿透
    var pn = doc.createElement('div');
    pn.id = '__mc_panel';
    pn.style.position = 'relative'; // toast 锚点

    var head = doc.createElement('div'); head.className = '__mc-head';
    var brand = doc.createElement('div'); brand.className = '__mc-brand';
    brand.innerHTML = '<span class="__mc-brand-ic" aria-hidden="true">' + icSvg('layers') + '</span><div class="__mc-title">MOD \u7ba1\u7406\u4e2d\u5fc3</div>';
    var verPill = doc.createElement('div'); verPill.className = '__mc-ver-pill';
    var sub = doc.createElement('span'); sub.className = '__mc-sub'; sub.textContent = 'v\u2026';
    var stage = doc.createElement('span');
    stage.className = '__mc-stage'; stage.setAttribute('role', 'button'); stage.tabIndex = 0;
    stage.setAttribute('data-interactive', '');
    stage.innerHTML = '<span class="__mc-stage-sep">/</span><span class="__mc-stage-lb">release</span><span class="__mc-stage-caret">\u25be</span>';
    stage.addEventListener('click', function (e) { e.stopPropagation(); openStageModal(); });
    stage.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault(); e.stopPropagation(); openStageModal();
    });
    sub.addEventListener('click', function (e) {
      e.stopPropagation();
      if (!repoRowOfGuid(SELF_GUID)) return;
      var m = findMod(SELF_GUID);
      if (m) openUpdModal(m);
    });
    verPill.appendChild(sub); verPill.appendChild(stage);

    var tools = doc.createElement('div'); tools.className = '__mc-head-tools';
    var chk = doc.createElement('button');
    chk.type = 'button'; chk.className = '__mc-btn __mc-btn-mini';
    chk.innerHTML = icSvg('pend') + '<span>\u68c0\u67e5\u66f4\u65b0</span>';
    chk.addEventListener('click', function (e) {
      e.stopPropagation();
      if (ST.chkWaiting) return;
      setChkBusy(true);
      window.__mcOutbox.push({ type: 'MC_CHK' });
      toast('\u6b63\u5728\u68c0\u67e5\u66f4\u65b0\u2026', 'info');
      clearTimeout(chkTimer);
      chkTimer = setTimeout(function () { chkTimer = null; setChkBusy(false); }, 20000);
    });
    var errlog = doc.createElement('button');
    errlog.type = 'button'; errlog.className = '__mc-btn __mc-btn-mini';
    errlog.title = '\u9519\u8bef\u65e5\u5fd7'; errlog.setAttribute('aria-label', '\u9519\u8bef\u65e5\u5fd7');
    errlog.innerHTML = icSvg('warn') + '<span>\u9519\u8bef\u65e5\u5fd7</span>';
    errlog.addEventListener('click', function (e) { e.stopPropagation(); openErrView(null); });
    var hsep = doc.createElement('span'); hsep.className = '__mc-head-sep';
    var x = doc.createElement('button');
    x.type = 'button'; x.className = '__mc-close'; x.setAttribute('aria-label', '\u5173\u95ed\u9762\u677f'); x.innerHTML = icSvg('x');
    x.addEventListener('click', function (e) { e.stopPropagation(); window.__mcClose(); });
    tools.appendChild(chk); tools.appendChild(errlog); tools.appendChild(hsep); tools.appendChild(x);
    head.appendChild(brand); head.appendChild(verPill); head.appendChild(tools);

    var body = doc.createElement('div'); body.className = '__mc-body';
    var sideWrap = doc.createElement('div'); sideWrap.className = '__mc-side-wrap';
    var sideCtrl = doc.createElement('div'); sideCtrl.className = '__mc-side-ctrl';
    sideCtrl.innerHTML = '<div class="__mc-search"><span class="__mc-search-ic" aria-hidden="true">' + icSvg('search') + '</span>'
      + '<input type="text" id="__mc_search_in" placeholder="\u641c\u7d22 Mod \u540d\u79f0\u6216\u4f5c\u8005\u2026">'
      + '<button type="button" class="__mc-search-clr" id="__mc_search_clr" aria-label="\u6e05\u7a7a\u641c\u7d22">' + icSvg('x') + '</button></div>'
      + '<div class="__mc-seg" role="tablist" id="__mc_seg">'
      + '<button type="button" class="__mc-act" data-flt="all">\u5168\u90e8 <span class="__mc-seg-cnt" data-cnt="all">0</span></button>'
      + '<button type="button" data-flt="ws">\u521b\u610f\u5de5\u574a <span class="__mc-seg-cnt" data-cnt="ws">0</span></button>'
      + '<button type="button" data-flt="bep">BepInEx <span class="__mc-seg-cnt" data-cnt="bep">0</span></button>'
      + '</div>'
      + '<div class="__mc-stabs" role="tablist" aria-label="\u6309\u72b6\u6001\u7b5b\u9009" id="__mc_stabs">'
      + '<button type="button" class="__mc-act" data-st="" role="tab" aria-selected="true">\u5168\u90e8</button>'
      + '<button type="button" data-st="on" role="tab" aria-selected="false">\u5df2\u542f\u7528 <span class="__mc-stab-cnt" data-stcnt="on">0</span></button>'
      + '<button type="button" data-st="off" role="tab" aria-selected="false">\u5df2\u505c\u7528 <span class="__mc-stab-cnt" data-stcnt="off">0</span></button>'
      + '<button type="button" data-st="miss" role="tab" aria-selected="false">\u672a\u5b89\u88c5 <span class="__mc-stab-cnt" data-stcnt="miss">0</span></button>'
      + '</div>';
    var side = doc.createElement('div'); side.className = '__mc-side'; side.id = '__mc_side';
    var sideFoot = doc.createElement('div'); sideFoot.className = '__mc-side-foot';
    sideWrap.appendChild(sideCtrl); sideWrap.appendChild(side); sideWrap.appendChild(sideFoot);
    var cfg = doc.createElement('div'); cfg.className = '__mc-cfg'; cfg.id = '__mc_cfg';
    body.appendChild(sideWrap); body.appendChild(cfg);

    var foot = doc.createElement('div'); foot.className = '__mc-foot';
    foot.innerHTML = '<span class="__mc-lg">'
      + '<span class="__mc-lg-item __mc-b-now">' + icSvg('bolt') + '\u7acb\u5373\u751f\u6548</span>'
      + '<span class="__mc-lg-item __mc-b-reload">' + icSvg('folder') + '\u8bfb\u6863\u540e</span>'
      + '<span class="__mc-lg-item __mc-b-reboot">' + icSvg('pend') + '\u91cd\u542f\u540e</span>'
      + '<span class="__mc-lg-item __mc-b-cfg">' + icSvg('sliders') + '\u5df2\u5199 cfg</span>'
      + '</span>'
      + '<button type="button" class="__mc-btn __mc-btn-mini" id="__mc_patch_btn" style="display:none"></button>'
      + '<span class="__mc-foot-note">BepInEx \u5957\u4ef6\u505c\u7528\u7acb\u5373\u751f\u6548 \u00b7 \u521b\u610f\u5de5\u574a\u4e0e\u4e09\u65b9\u542f\u505c\u91cd\u542f\u751f\u6548</span>';

    var toastEl = doc.createElement('div');
    toastEl.className = '__mc-toast'; toastEl.id = '__mc_toast';

    var patchBtn = foot.querySelector('#__mc_patch_btn');
    patchBtn.addEventListener('click', function (e) { e.stopPropagation(); openPatchModal(); });

    var pendEl = doc.createElement('div');
    pendEl.className = '__mc-pending'; pendEl.id = '__mc_pending'; pendEl.setAttribute('data-interactive', '');
    pendEl.innerHTML = '<span class="__mc-pend-ic" aria-hidden="true">' + icSvg('pend') + '</span>'
      + '<span class="__mc-pend-tx" id="__mc_pend_tx"></span><span class="__mc-sp"></span>'
      + '<button type="button" class="__mc-btn __mc-btn-mini" data-x="undo">\u64a4\u9500</button>'
      + '<button type="button" class="__mc-btn __mc-btn-pri __mc-btn-mini" data-x="reboot">\u7acb\u5373\u91cd\u542f</button>';
    pendEl.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-x]') : null;
      if (!b) { openPendModal(); return; }
      var x2 = b.getAttribute('data-x');
      if (x2 === 'undo') { window.__mcOutbox.push({ type: 'MC_PENDING_UNDO' }); return; }
      if (x2 === 'reboot') openRebootModal();
    });

    var mbg = doc.createElement('div');
    mbg.className = '__mc-modal-bg'; mbg.id = '__mc_modal_bg';
    var mdl = doc.createElement('div');
    mdl.className = '__mc-modal'; mdl.id = '__mc_modal';
    mbg.appendChild(mdl);
    mbg.addEventListener('click', function (e) { if (e.target === mbg) closeModal(); });

    pn.appendChild(head); pn.appendChild(body); pn.appendChild(pendEl); pn.appendChild(foot);
    pn.appendChild(mbg); pn.appendChild(toastEl);
    ov.appendChild(pn);
    ov.addEventListener('click', function (e) { if (e.target === ov) window.__mcClose(); });

    var seg = sideCtrl.querySelector('#__mc_seg');
    var stFlt = sideCtrl.querySelector('#__mc_stabs');
    var searchIn = sideCtrl.querySelector('#__mc_search_in');
    var searchClr = sideCtrl.querySelector('#__mc_search_clr');
    seg.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-flt]') : null;
      if (!b) return;
      ST.flt = b.getAttribute('data-flt');
      ST.stKeep = Object.create(null);
      var bs = seg.querySelectorAll('button');
      for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('__mc-act', bs[i] === b);
      renderSide();
    });
    stFlt.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-st]') : null;
      if (!b) return;
      ST.st = b.getAttribute('data-st') || '';
      ST.stKeep = Object.create(null);
      renderSide();
    });
    searchIn.addEventListener('input', function () {
      ST.q = (searchIn.value || '').trim();
      ST.stKeep = Object.create(null);
      searchClr.classList.toggle('__mc-show', ST.q.length > 0);
      renderSide();
    });
    searchClr.addEventListener('click', function (e) {
      e.stopPropagation();
      ST.q = ''; searchIn.value = '';
      ST.stKeep = Object.create(null);
      searchClr.classList.remove('__mc-show');
      renderSide();
    });
    sideFoot.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!b) return;
      e.stopPropagation();
      var a = b.getAttribute('data-act');
      if (a === 'ordtoggle') ordToggle();
      else if (a === 'errback') closeErrView();
    });

    wireSide(side);
    wireCfg(cfg);

    S.side = side; S.sideCtrl = sideCtrl; S.sideFoot = sideFoot; S.seg = seg; S.stFlt = stFlt; S.searchIn = searchIn; S.searchClr = searchClr;
    S.cfg = cfg; S.sub = sub; S.toastEl = toastEl; S.patchBtn = patchBtn; S.chkBtn = chk; S.stageEl = stage;
    S.pendEl = pendEl; S.pendTx = pendEl.querySelector('#__mc_pend_tx'); S.mbg = mbg; S.mdl = mdl;
    return ov;
  }

  /* 检查更新 busy 态（v3.3 作者拍板：未检查完成前不可重复点击）：禁点 + 循环箭头旋转。
   * 复位路径=MC_REPO_DATA（checking 全轮结束）/ 20s 超时兜底（C# 未回包，如缺壳场景）。 */
  function setChkBusy(on) {
    ST.chkWaiting = on;
    if (!S.chkBtn) return;
    S.chkBtn.disabled = on;
    S.chkBtn.classList.toggle('__mc-busy', on);
    var t = S.chkBtn.querySelector('span');
    if (t) t.textContent = on ? '\u68c0\u67e5\u4e2d\u2026' : '\u68c0\u67e5\u66f4\u65b0';
  }

  /* ================= 数据访问 ================= */

  function mods() { return ST.snap ? ST.snap.mods : []; }
  function tps() { return ST.snap ? ST.snap.tp : []; }
  /* 固定展示序：按中文名（带拼音排序）升序，同名按 GUID 兜底；每次渲染复制后排序，
   * 不改变快照数组本身。此前顺序随快照/COS 目录枚举变化，两次启动不一致。 */
  function modNameCmp(a, b) {
    var na = String((a && a.name) || ''), nb = String((b && b.name) || '');
    var c = na.localeCompare(nb, 'zh-Hans-CN');
    if (c !== 0) return c;
    return String((a && a.guid) || '').localeCompare(String((b && b.guid) || ''));
  }
  function findMod(guid) {
    var i, ms = mods();
    for (i = 0; i < ms.length; i++) if (ms[i].guid === guid) return ms[i];
    var ts = tps();
    for (i = 0; i < ts.length; i++) if (ts[i].guid === guid) return ts[i];
    /* v2.0.4：自身虚拟行——自身不在 mods/tp（TpExempt 排除）也无侧栏行/详情页（套件名单
     * 任务 10 移出列表），仅头部更新入口与排序面按 guid 取名/路由用，
     * openUpdModal → repoRowOfGuid(SELF_GUID) 命中仓库行（RepoKeys 含 ModCenter）。 */
    if (guid === SELF_GUID) return { guid: SELF_GUID, name: SELF_NAME, self: true };
    return null;
  }
  function isTpMod(m) { return tps().indexOf(m) !== -1; }
  function curMod() {
    var m = ST.sel ? findMod(ST.sel) : null;
    return m || mods()[0] || tps()[0] || null;
  }
  function itemOf(m, g, i) { return (m.groups[g] && m.groups[g].items[i]) || null; }

  /* vis 条件显示（喜从天降自定义参数首用）：it.vk=同 mod 宿主项完整展示键、it.vv=期望值；
   * 宿主当前值（内存快照 it.v，写入即改）≠期望值时隐藏。宿主 select/开关提交后
   * maybeReRenderVis 即时重渲详情区（数值滑条不触发，防连拖重建 DOM 丢焦点）。 */
  function visHost(m, it) {
    for (var g = 0; g < m.groups.length; g++)
      for (var i = 0; i < m.groups[g].items.length; i++)
        if (m.groups[g].items[i].k === it.vk) return m.groups[g].items[i];
    return null;
  }
  function hiddenItem(m, it) {
    if (!it.vk) return false;
    var h = visHost(m, it);
    return !h || String(h.v) !== String(it.vv);
  }
  function modHasVis(m) {
    for (var g = 0; g < m.groups.length; g++)
      for (var i = 0; i < m.groups[g].items.length; i++)
        if (m.groups[g].items[i].vk) return true;
    return false;
  }
  function maybeReRenderVis(m) { if (m && modHasVis(m)) renderCfg(); }
  function clampItem(it, v) {
    if (typeof it.min === 'number' && v < it.min) v = it.min;
    if (typeof it.max === 'number' && v > it.max) v = it.max;
    return v;
  }

  /* ================= 左列 ================= */

  function swBtn(on, attrs, big) {
    return '<button type="button" class="__mc-mini-sw' + (big ? ' __mc-big' : '') + (on ? ' __mc-on' : '') + '"'
      + attrs + ' aria-checked="' + !!on + '"></button>';
  }

  /* ================= v2 任务 7：行内图标徽标 ================= */

  /* ---- 裸 SVG 图标（作者拍板：去圆片描边/底色）----
   * v4 三标记体系：三角 ⚠=红（确定不可用 18px）/橙（一切告警 15px 小号）、圆箭头 ↑=
   * 黄（有新版本 18px）；↓/⊘/⟳ 行内退役（down/pend 路径仅供弹窗装饰 chip）。
   * 路径取自 Lucide 0.469（MIT），内嵌离线渲染（游戏 WebView 无外网）。 */
  var ICON_PATHS = {
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    warn: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    up: '<circle cx="12" cy="12" r="10"/><path d="m16 12-4-4-4 4"/><path d="M12 16V8"/>',
    pend: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    eye: '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
    down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    bolt: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    sliders: '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
    ext: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M15 2v2"/><path d="M15 20v2"/><path d="M2 15h2"/><path d="M2 9h2"/><path d="M20 15h2"/><path d="M20 9h2"/><path d="M9 2v2"/><path d="M9 20v2"/>',
    shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
    sort: '<path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><path d="m21 8-4-4-4 4"/><path d="M17 4v16"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    rotate: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'
  };
  function icSvg(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON_PATHS[name] + '</svg>';
  }

  /* v4 三标记（作者拍板）：yellow→↑黄（可更新）red→⚠红（确定不可用）其余（orange/gray/
   * legacy blue 之外的未知）一律 ⚠橙告警形——形状只看色级，click 仅管弹窗路由不管形状。
   * blue/gray 分支仅为旧快照兼容保留。 */
  function icIcon(ic) {
    if (ic.k === 'yellow' || ic.k === 'blue') return 'up';
    return 'warn';
  }

  /* v4：⚠橙（一切告警）→ 小号 15px；⚠红/↑黄 保持 18px。 */
  function icSm(ic) {
    return !!ic && ic.k === 'orange';
  }

  /* mod 行 ics 容器（原型 appendRow 的 '<span class="mc-ics">' 段）：空/缺省 ics 返回 ''
   * —— 行渲染与无徽标基线行一致（快照协议向后兼容硬门槛）。v2 任务 12：w:true（停用行）→ __mc-weak。
   * 实机修复：可点徽标（cf/upd）必须带 data-interactive——宿主页 clickThrough 白名单只收
   * button/input/select/a/[data-interactive] 的矩形；裸 span 靠行矩形承载时实机点击到不了
   * 徽标（v2 起的老坑，实机验证暴露：点 ⚠红 只选中行、MC_CF 不发）。无 click 纯状态徽标
   * 不进白名单（本就不可点，cursor:default）。 */
  function icsHtml(m) {
    var ics = m && m.ics;
    if (!ics || !ics.length) return '';
    var h = '<span class="__mc-ics">';
    for (var i = 0; i < ics.length; i++) {
      var ic = ics[i];
      if (!ic || !ic.k || !ic.tip) continue;
      h += '<span class="__mc-ic __mc-' + esc(ic.k) + (ic.w ? ' __mc-weak' : '') + (icSm(ic) ? ' __mc-sm' : '') + '" data-guid="' + esc(m.guid) + '"'
        + (ic.click ? ' data-click="' + esc(ic.click) + '" data-interactive' : ' style="cursor:default"')
        + ' title="' + esc(ic.tip) + '" aria-label="' + esc(ic.tip) + '">'
        + icSvg(icIcon(ic)) + '</span>';
    }
    return h + '</span>';
  }

  /* 阶段标签（侧栏行 / 更新·安装确认窗 / 可用更新列表 / 版本列表共用）：预览版与头部状态标识同名，
   * 一律写 preview；开发态为中性「开发」。 */
  function stageTagHtml(stage) {
    if (stage === 'preview') return '<span class="__mc-tag __mc-tag-preview">preview</span>';
    if (stage === 'dev') return '<span class="__mc-tag __mc-tag-dev">\u5f00\u53d1</span>';
    return '';
  }

  /* ---- v2 任务 8：仓库数据访问（repoCounts 供头部检查完成汇总 toast 用；v3 无独立仓库页） ---- */

  function repoCounts() {
    var d = ST.repoData, c = { upd: 0, inst: 0, warn: 0 };
    if (!d || !d.rows) return c;
    for (var i = 0; i < d.rows.length; i++) {
      var r = d.rows[i];
      if (r.pending) continue; // 待生效行不再计入可更新
      if (r.status === 'update') c.upd++;
      else if (r.status === 'install') c.inst++;
      else if (r.status === 'warn') c.warn++;
    }
    return c;
  }

  /* T16（I-2）：启动清理组件缺失横幅——快照 shellWarn 驱动；侧栏/详情页/仓库视图顶部共用。 */
  function shellWarnHtml() {
    var w = ST.snap && ST.snap.shellWarn;
    if (!w) return '';
    return '<div class="__mc-shellwarn" data-interactive="1">\u8b66\u544a\uff1a' + esc(w) + '</div>';
  }

  /* v3：仓库入口卡/openRepoView/补丁碰撞汇总行已随独立仓库页退役（spec §5.3/D5）——
   * 顶部「检查更新」+ 底部「补丁碰撞 N 组」接管两个入口。 */

  function isWsMod(m) { return !!(m && m.kind === 'ws'); }
  function kindBadgeHtml(kind, full) {
    if (kind === 'ws') return '<span class="__mc-kind __mc-kind-ws">' + icSvg('box') + (full ? '\u521b\u610f\u5de5\u574a Mod' : '\u5de5\u574a') + '</span>';
    return '<span class="__mc-kind __mc-kind-bep">' + icSvg('cpu') + (full ? 'BepInEx Mod' : 'BepInEx') + '</span>';
  }
  function sideMetaHtml(m) {
    if (m.stage === 'preview') return '<span class="__mc-meta-tx __mc-m-pv">preview</span>';
    if (m.stage === 'dev') return '<span class="__mc-meta-tx">\u5f00\u53d1</span>';
    var rr = m.missing ? repoRowOfGuid(m.guid) : null;
    if (isWsMod(m)) {
      if (m.missing) return rr && rr.pending
        ? '<span class="__mc-meta-tx __mc-m-pv">\u5f85\u91cd\u542f\u5b89\u88c5</span>'
        : '<span class="__mc-meta-tx __mc-m-miss">\u672a\u5b89\u88c5</span>';
      if (m.standby) return '<span class="__mc-meta-tx __mc-m-ok">\u5f85\u91cd\u542f\u52a0\u8f7d</span>';
      if (m.wsOver) return '<span class="__mc-meta-tx __mc-m-warn">\u672c\u5730\u8986\u76d6\u5de5\u574a</span>';
      if (m.scriptPend) return '<span class="__mc-meta-tx __mc-m-warn">\u5f85\u786e\u8ba4\u811a\u672c</span>';
      if (m.wsSource === 'workshop') return '<span class="__mc-meta-tx __mc-m-ws">Steam \u8ba2\u9605</span>';
      return '<span class="__mc-meta-tx">\u672c\u5730\u526f\u672c</span>';
    }
    if (m.missing) return rr && rr.pending
      ? '<span class="__mc-meta-tx __mc-m-pv">\u5f85\u91cd\u542f\u5b89\u88c5</span>'
      : '<span class="__mc-meta-tx __mc-m-miss">\u672a\u5b89\u88c5</span>';
    if (m.disabled) return '<span class="__mc-meta-tx">\u5df2\u505c\u7528</span>';
    if (m.standby) return '<span class="__mc-meta-tx __mc-m-ok">\u5f85\u91cd\u542f\u52a0\u8f7d</span>';
    return m.ver ? '<span class="__mc-meta-tx">v' + esc(m.ver) + '</span>' : '';
  }
  function keepInStFilter(guid) {
    if (ST.st && guid) ST.stKeep[guid] = true;
  }
  function modState(m) {
    if (!m || m.missing) return 'miss';
    if (m.standby || m.noToggle) return 'on';
    if (m.scriptPend || m.noEnable) return 'off';
    return m.enabled ? 'on' : 'off';
  }
  function matchSideBase(m) {
    var k = isWsMod(m) ? 'ws' : 'bep';
    if (ST.flt !== 'all' && k !== ST.flt) return false;
    if (ST.q) {
      var q = ST.q.toLowerCase();
      var hay = ((m.name || '') + ' ' + (m.en || '') + ' ' + (m.author || '')).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  }
  function matchSideFilter(m) {
    if (!matchSideBase(m)) return false;
    if (!ST.st) return true;
    return modState(m) === ST.st || !!ST.stKeep[m.guid];
  }
  function updateSideFilterCounts(ms, ts) {
    var all = ms.concat(ts), ws = 0, bep = 0, on = 0, off = 0, miss = 0;
    for (var i = 0; i < all.length; i++) {
      var m = all[i];
      if (isWsMod(m)) ws++; else bep++;
      if (matchSideBase(m)) {
        var st = modState(m);
        if (st === 'on') on++;
        else if (st === 'off') off++;
        else miss++;
      }
    }
    if (S.seg) {
      var ca = S.seg.querySelector('[data-cnt="all"]'), cw = S.seg.querySelector('[data-cnt="ws"]'), cb = S.seg.querySelector('[data-cnt="bep"]');
      if (ca) ca.textContent = String(all.length);
      if (cw) cw.textContent = String(ws);
      if (cb) cb.textContent = String(bep);
      var sbs = S.seg.querySelectorAll('button[data-flt]');
      for (var si = 0; si < sbs.length; si++) sbs[si].classList.toggle('__mc-act', sbs[si].getAttribute('data-flt') === ST.flt);
    }
    if (S.stFlt) {
      var co = S.stFlt.querySelector('[data-stcnt="on"]'), cf = S.stFlt.querySelector('[data-stcnt="off"]'), cm = S.stFlt.querySelector('[data-stcnt="miss"]');
      if (co) co.textContent = String(on);
      if (cf) cf.textContent = String(off);
      if (cm) cm.textContent = String(miss);
      var bs = S.stFlt.querySelectorAll('button[data-st]');
      for (var j = 0; j < bs.length; j++) {
        var act = (bs[j].getAttribute('data-st') || '') === ST.st;
        bs[j].classList.toggle('__mc-act', act);
        bs[j].setAttribute('aria-selected', act ? 'true' : 'false');
      }
    }
  }
  function sideRowHtml(m, isTp, idx) {
    var swHtml;
    if (isTp) {
      swHtml = m.standby
        ? '<span class="__mc-mini-sw __mc-on __mc-lock" title="\u5df2\u6062\u590d\uff1a\u4e0b\u6b21\u542f\u52a8\u52a0\u8f7d"></span>'
        : (m.noEnable
          ? '<span class="__mc-mini-sw __mc-lock" title="\u9884\u89c8\u7248 mod\uff1a\u5207\u5230\u9884\u89c8\u7248\u540e\u624d\u80fd\u542f\u7528"></span>'
          : (m.scriptPend
            ? '<span class="__mc-mini-sw __mc-lock" title="\u542b Lua \u811a\u672c\u5f85\u786e\u8ba4"></span>'
            : swBtn(m.enabled, ' data-act="toggle" data-guid="' + esc(m.guid) + '"')));
    } else {
      swHtml = m.missing
        ? '<span class="__mc-mini-sw __mc-lock" title="\u672a\u5b89\u88c5"></span>'
        : (m.standby
          ? '<span class="__mc-mini-sw __mc-on __mc-lock" title="\u5df2\u5b89\u88c5\uff1a\u4e0b\u6b21\u542f\u52a8\u52a0\u8f7d"></span>'
          : (m.noToggle
            ? '<span class="__mc-mini-sw __mc-on __mc-lock" title="\u8be5 mod \u65e0\u603b\u5f00\u5173"></span>'
            : (m.scriptPend
              ? '<span class="__mc-mini-sw __mc-lock" title="\u542b Lua \u811a\u672c\u5f85\u786e\u8ba4"></span>'
              : swBtn(m.enabled, ' data-act="toggle" data-guid="' + esc(m.guid) + '"'))));
    }
    var keptDiff = !!(ST.st && ST.stKeep[m.guid] && modState(m) !== ST.st);
    return '<div class="__mc-mod-row' + (m.enabled ? '' : ' __mc-off')
      + (ST.sel === m.guid ? ' __mc-sel' : '') + (keptDiff ? ' __mc-kept' : '') + '" data-interactive data-guid="' + esc(m.guid) + '">'
      + '<span class="__mc-idx">' + (idx + 1) + '</span>'
      + '<div class="__mc-row-main">'
      +   '<div class="__mc-row-top"><span class="__mc-nm" title="' + esc(m.name) + '">' + esc(m.name) + '</span></div>'
      +   '<div class="__mc-row-meta">' + kindBadgeHtml(isWsMod(m) ? 'ws' : 'bep') + sideMetaHtml(m) + '</div>'
      + '</div>'
      + '<div class="__mc-row-end">' + icsHtml(m) + swHtml + '</div>'
      + '</div>';
  }

  function renderSide() {
    if (!S.side) return;
    if (S.sideCtrl) S.sideCtrl.style.display = (ST.errView || ST.ord) ? 'none' : '';
    if (ST.errView) { renderErrSide(); if (S.sideFoot) S.sideFoot.innerHTML = '<button type="button" class="__mc-btn __mc-btn-mini" data-act="errback">\u2190 \u8fd4\u56de Mod \u5217\u8868</button>'; return; }
    if (ST.ord) { renderSideOrder(); if (S.sideFoot) S.sideFoot.innerHTML = '<button type="button" class="__mc-btn __mc-btn-mini" data-act="ordtoggle">\u9000\u51fa\u6392\u5e8f\u6a21\u5f0f</button>'; return; }
    var ms = mods().slice().sort(modNameCmp), ts = tps().slice().sort(modNameCmp);
    updateSideFilterCounts(ms, ts);
    var msF = ms.filter(matchSideFilter), tsF = ts.filter(matchSideFilter);
    var h = shellWarnHtml();
    h += '<div class="__mc-cat">\u5957\u4ef6 MOD <span class="__mc-cat-cnt">' + msF.length + '</span></div>';
    if (!msF.length) h += '<div class="__mc-tp-empty">\u65e0\u5339\u914d\u5957\u4ef6 Mod</div>';
    else for (var i = 0; i < msF.length; i++) h += sideRowHtml(msF[i], false, i);
    h += '<div class="__mc-cat" style="margin-top:4px">\u7b2c\u4e09\u65b9 MOD <span class="__mc-cat-cnt">' + tsF.length + '</span></div>';
    if (!tsF.length) h += '<div class="__mc-tp-empty">' + (ts.length ? '\u65e0\u5339\u914d\u7b2c\u4e09\u65b9 Mod' : '\uff08\u6682\u65e0\u7b2c\u4e09\u65b9 mod \u63a5\u5165\uff09') + '</div>';
    else for (var j = 0; j < tsF.length; j++) h += sideRowHtml(tsF[j], true, j);
    S.side.innerHTML = h;
    if (S.sideFoot) S.sideFoot.innerHTML = '<button type="button" class="__mc-btn __mc-btn-mini" data-act="ordtoggle">' + icSvg('sort') + 'BepInEx \u52a0\u8f7d\u6392\u5e8f</button>';
  }

  function sideFootHtml(ordMode) { return ''; }

  /* 行显示元数据：名/启停态取快照行（mods∪tp，中文定制名），版本取 C# rows（快照 ModInfo
   * 不带版本——MC_ORDER_DATA.rows 是行内版本列唯一数据源）；快照外的行（ModCenter 自身等）
   * 名也回退 rows。 */
  function ordInfoOf(guid) {
    var name = guid, ver = '', enabled = true;
    var rows = ST.ordRows && ST.ordRows.rows;
    if (rows) for (var i = 0; i < rows.length; i++)
      if (rows[i] && rows[i].guid === guid) { name = rows[i].name || guid; ver = rows[i].ver || ''; break; }
    var m = findMod(guid);
    if (m) { name = m.name; enabled = m.enabled !== false; }
    return { m: m, name: name, ver: ver, enabled: enabled };
  }

  /* 排序行 ics：只留冲突 chip（click==="cf"：⚠红 18px / ⚠橙小号），显示但无 click
   * （裁定 4——cursor:default、不弹窗不选行）；↑/其余 ⚠ 一律不显示（order 是全局意图，不挂行）。 */
  function ordIcsHtml(info) {
    var ics = info.m && info.m.ics;
    if (!ics || !ics.length) return '';
    var h = '';
    for (var i = 0; i < ics.length; i++) {
      var ic = ics[i];
      if (!ic || !ic.k || !ic.tip || ic.click !== 'cf') continue;
      h += '<span class="__mc-ic __mc-' + esc(ic.k) + (ic.w ? ' __mc-weak' : '') + (icSm(ic) ? ' __mc-sm' : '') + '" style="cursor:default" title="' + esc(ic.tip)
        + '" aria-label="' + esc(ic.tip) + '">' + icSvg(icIcon(ic)) + '</span>';
    }
    return h ? '<span class="__mc-ics">' + h + '</span>' : '';
  }

  function renderSideOrder() {
    /* T10 带出③（T9）：MC_ORDER_DATA 未到（ST.order 空）时两钮禁用——防"恢复默认/保存顺序"
     * 在无数据态空转；数据到达（MC_ORDER_DATA 分支重渲染）自动解禁。 */
    var dis = ST.order ? '' : ' disabled';
    /* 必修 9：清理器 order_protected.txt 披露（MC_ORDER_DATA.prot=[{g,d}]）——按 guid 聚合
     * "被硬依赖保护 N 项：名称（依赖 xxx）"；无文件/空表不显示。 */
    var prot = (ST.ordRows && ST.ordRows.prot) || [];
    var protHtml = '';
    if (prot.length) {
      var byG = {}, orderG = [];
      for (var pi = 0; pi < prot.length; pi++) {
        var pg = prot[pi] && prot[pi].g, pd = prot[pi] && prot[pi].d;
        if (!pg || !pd) continue;
        if (!byG[pg]) { byG[pg] = []; orderG.push(pg); }
        if (byG[pg].indexOf(pd) === -1) byG[pg].push(pd);
      }
      if (orderG.length) {
        var parts = [];
        for (var oi = 0; oi < orderG.length; oi++) {
          var g0 = orderG[oi];
          var nm = ordInfoOf(g0).name;
          var deps = byG[g0].map(function (x) { return ordInfoOf(x).name; }).join('\u3001');
          parts.push(nm + '\uff08\u4f9d\u8d56 ' + deps + '\uff09');
        }
        protHtml = '<div class="__mc-ord-prot">\u88ab\u786c\u4f9d\u8d56\u4fdd\u62a4 ' + orderG.length
          + ' \u9879\uff1a' + esc(parts.join('\u3001')) + '</div>';
      }
    }
    var h = shellWarnHtml() + '<div class="__mc-ordbar">'
      + '<b style="color:var(--mc-amber);font-weight:600">BepInEx \u52a0\u8f7d\u6392\u5e8f\u6a21\u5f0f</b><br>\u62d6\u62fd\u6216\u6309 \u2191\u2193 \u8c03\u6574\u987a\u5e8f\uff0c\u786c\u4f9d\u8d56\u81ea\u52a8\u4fdd\u62a4\u3002\u521b\u610f\u5de5\u574a Mod \u6392\u5e8f\u8bf7\u5728\u6e38\u620f\u4e3b\u83dc\u5355\u300cMod \u7ba1\u7406\u300d\u4e2d\u8c03\u6574\u3002'
      + protHtml
      + '<div class="__mc-ord-acts">'
      + '<button type="button" class="__mc-btn __mc-btn-mini" data-act="ordreset"' + dis + '>\u6062\u590d\u9ed8\u8ba4</button>'
      + '<button type="button" class="__mc-btn __mc-btn-pri __mc-btn-mini" data-act="ordsave"' + dis + '>\u4fdd\u5b58\u987a\u5e8f</button>'
      + '</div></div>';
    h += '<div class="__mc-cat">BepInEx \u63d2\u4ef6\u987a\u5e8f</div>';
    if (!ST.order) {
      h += '<div class="__mc-loading">\u6b63\u5728\u8bfb\u53d6\u52a0\u8f7d\u987a\u5e8f\u2026</div>';
    } else {
      for (var i = 0; i < ST.order.length; i++) {
        var guid = ST.order[i], info = ordInfoOf(guid), n = i + 1;
        h += '<div class="__mc-mod-row __mc-ord-row' + (info.enabled ? '' : ' __mc-off')
          + '" data-interactive data-guid="' + esc(guid) + '" tabindex="0" draggable="true">'
          + '<span class="__mc-grip" aria-hidden="true">\u22ee\u22ee</span>'
          + '<span class="__mc-ver">' + (n < 10 ? '0' : '') + n + '</span>'
          + '<span class="__mc-nm" title="' + esc(info.name) + '">' + esc(info.name) + '</span>'
          + '<span class="__mc-ver">' + esc(info.ver) + '</span>' // v2.0.5：名 flex:1 已把版本顶到行尾；旧 __mc-sp 撤除（它抢走一半弹性导致版本跟名不走右）
          + ordIcsHtml(info)
          + '</div>';
      }
    }
    h += sideFootHtml(true);
    S.side.innerHTML = h;
  }

  /* 排序模式进出：进=关仓库视图+清本地序+拉 MC_ORDER_GET（MC_ORDER_DATA 到达填 ST.order）；
   * 出=丢弃本地未保存重排。排序模式是面板内状态——不动键盘门（裁定 2）。 */
  function ordToggle() {
    if (ST.ord) {
      ST.ord = false; ST.order = null; ST.ordSaving = false; ORD.src = null;
      renderSide(); renderCfg();
      return;
    }
    ST.ord = true; ST.order = null; ST.ordSaving = false; ORD.src = null;
    renderSide(); renderCfg();
    window.__mcOutbox.push({ type: 'MC_ORDER_GET' });
  }

  /* 恢复默认：纯本地重排（def=GUID 字母序，MC_ORDER_DATA 随序下发）——保存仍走"保存顺序"
   *（裁定 1：存字母序与"删除 order 字段"等效，不另做协议）。 */
  function ordReset() {
    if (!ST.ordRows || !ST.ordRows.def || !ST.ordRows.def.length) return;
    ST.order = ST.ordRows.def.slice();
    renderSide();
    toastRaw('\u5df2\u6062\u590d\u9ed8\u8ba4\u987a\u5e8f',
      '\u8fd8\u6ca1\u4fdd\u5b58\uff1a\u70b9\u300c\u4fdd\u5b58\u987a\u5e8f\u300d\u624d\u751f\u6548', 'info');
  }

  function ordSave() {
    if (!ST.order || !ST.order.length || ST.ordSaving) return;
    ST.ordSaving = true; // 回执（OK/FAIL）前防连点
    window.__mcOutbox.push({ type: 'MC_ORDER_SAVE', guids: ST.order.slice() });
    toast('\u6b63\u5728\u4fdd\u5b58\u52a0\u8f7d\u987a\u5e8f\u2026', 'info');
  }

  function ordIndexOf(guid) {
    if (!ST.order) return -1;
    for (var i = 0; i < ST.order.length; i++) if (ST.order[i] === guid) return i;
    return -1;
  }

  /* 重排纯函数（原型 reorder 同款）：from 抽出插到 to，越界/原位不动；重渲染由调用方。 */
  function ordReorderLocal(from, to) {
    if (!ST.order) return;
    if (from === to || from < 0 || to < 0 || from >= ST.order.length) return;
    var g = ST.order.splice(from, 1)[0];
    if (to > ST.order.length) to = ST.order.length;
    ST.order.splice(to, 0, g);
    renderSide();
  }

  function ordClearDrops() {
    if (!S.side) return;
    var rows = S.side.querySelectorAll('.__mc-ord-row');
    for (var i = 0; i < rows.length; i++) {
      rows[i].classList.remove('__mc-drop-above');
      rows[i].classList.remove('__mc-drop-below');
    }
  }

  function ordFocusRow(i) {
    if (!S.side) return;
    var rows = S.side.querySelectorAll('.__mc-ord-row');
    if (rows[i]) rows[i].focus();
  }

  function wireSide(side) {
    side.addEventListener('click', function (e) {
      /* v2 任务 9：排序模式动作（底按钮进出/工具条恢复默认/保存顺序）——先于行/图标分支 */
      var oa = e.target.closest
        ? e.target.closest('[data-act="ordtoggle"],[data-act="ordreset"],[data-act="ordsave"]') : null;
      if (oa) {
        e.stopPropagation();
        var a = oa.getAttribute('data-act');
        if (a === 'ordtoggle') ordToggle();
        else if (a === 'ordreset') ordReset();
        else if (a === 'ordsave') ordSave();
        return;
      }
      var sw = e.target.closest ? e.target.closest('[data-act="toggle"]') : null;
      if (sw) { e.stopPropagation(); toggleMod(sw.getAttribute('data-guid')); return; }
      /* v2 任务 7：图标点击路由（原型 wireSide 同款 stopPropagation——不选行）。
       * cf=冲突详情弹窗（T11 前兜底文案）/ upd=更新确认弹窗（T8 真数据版：按 guid 对照
       * 最近 MC_REPO_DATA；无仓库数据/检查失败回退 T7 兜底壳）；
       * 无 data-click（纯状态，cursor:default）不弹窗不选行。
       * 任务 16：错误视图行内图标无独立路由（errView 时跳过本分支——整行都是选择热区）。 */
      var ic = ST.errView ? null : (e.target.closest ? e.target.closest('.__mc-ic') : null);
      if (ic) {
        e.stopPropagation();
        var click = ic.getAttribute('data-click');
        if (!click) return;
        var m = findMod(ic.getAttribute('data-guid'));
        if (!m) return;
        if (click === 'cf') openCfModal(m);
        else if (click === 'upd') openUpdModal(m);
        else if (click === 'ws-dedup') openWsDedupModal(m);
        else if (click === 'ws-script') openWsScriptModal(m);
        return;
      }
      var row = e.target.closest ? e.target.closest('.__mc-mod-row') : null;
      /* 任务 16：错误日志视图行点击=切换选中行（不进 mod 详情/不走 G4 安装直达） */
      if (row && ST.errView) {
        e.stopPropagation();
        ST.errSel = row.getAttribute('data-guid');
        ST.errOpen = {};
        renderSide(); renderCfg();
        return;
      }
      /* v2 任务 9（裁定 4）：排序模式行点击不选行（不进 mod 详情/不弹窗） */
      if (row) {
        if (ST.ord) return;
        var g = row.getAttribute('data-guid');
        /* v2.2.0 G4：未安装行（仓库 Install 态且查到远端）点行直达安装确认弹窗（含功能说明），
         * 不进详情页——详情页对未安装 mod 无本地信息可展示（终审 Important 修） */
        var rr = repoRowOfGuid(g);
        var fm = findMod(g);
        if (fm && isWsMod(fm) && fm.missing) {
          ST.sel = g; renderSide(); renderCfg();
          openWsInstallModal(fm, rr);
          return;
        }
        if (rr && rr.local == null && rr.remote != null && !rr.pending && (fm || {}).missing) { openRepoModal(rr); return; }
        ST.sel = g; renderSide(); renderCfg();
      }
    });

    /* ---- v2 任务 9：拖拽（HTML5 DnD）+ 键盘替代（↑↓，WCAG 2.2 AA）----
     * 事件委托挂 side（renderSide innerHTML 重建后无需逐行重挂——原型 wireDnD 逐行挂，
     * 委托为等价实现）；仅 .__mc-ord-row 参与（draggable 只在排序行上置位）。
     * dataTransfer 空判：合成事件（CDP 测试）不带 dataTransfer 不炸，真拖拽路径不受影响。 */
    side.addEventListener('dragstart', function (e) {
      if (!ST.ord || !ST.order) return;
      var row = e.target.closest ? e.target.closest('.__mc-ord-row') : null;
      if (!row) return;
      ORD.src = row.getAttribute('data-guid'); // T10 带出①（T9）：存 guid 非 下标——拖拽会话中键盘重排会使下标错位
      if (e.dataTransfer) {
        try { e.dataTransfer.setData('text/plain', String(ORD.src)); } catch (_) {}
        e.dataTransfer.effectAllowed = 'move';
      }
      row.classList.add('__mc-dragging');
    });
    side.addEventListener('dragend', function (e) {
      var row = e.target.closest ? e.target.closest('.__mc-ord-row') : null;
      if (row) row.classList.remove('__mc-dragging');
      ordClearDrops();
      ORD.src = null;
    });
    side.addEventListener('dragover', function (e) {
      if (!ST.ord || ORD.src == null || !ST.order) return;
      var row = e.target.closest ? e.target.closest('.__mc-ord-row') : null;
      if (!row) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      ordClearDrops();
      var r = row.getBoundingClientRect();
      row.classList.add(e.clientY < r.top + r.height / 2 ? '__mc-drop-above' : '__mc-drop-below');
    });
    side.addEventListener('dragleave', function (e) {
      var row = e.target.closest ? e.target.closest('.__mc-ord-row') : null;
      if (row) { row.classList.remove('__mc-drop-above'); row.classList.remove('__mc-drop-below'); }
    });
    side.addEventListener('drop', function (e) {
      if (!ST.ord || ORD.src == null || !ST.order) return;
      e.preventDefault();
      ordClearDrops();
      var row = e.target.closest ? e.target.closest('.__mc-ord-row') : null;
      var srcGuid = ORD.src;
      ORD.src = null;
      if (!row || srcGuid == null) return;
      var src = ordIndexOf(srcGuid); // T10 带出①：drop 时按 guid 现算下标（会话中键盘重排已反映）
      if (src < 0) return;
      var r = row.getBoundingClientRect();
      var below = e.clientY >= r.top + r.height / 2;
      var to = ordIndexOf(row.getAttribute('data-guid')) + (below ? 1 : 0);
      if (to > src) to--; // 目标行在源之后：抽出源后整体前移一位（原型同款）
      ordReorderLocal(src, to);
    });
    side.addEventListener('keydown', function (e) {
      if (!ST.ord || !ST.order) return;
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      var row = e.target.closest ? e.target.closest('.__mc-ord-row') : null;
      if (!row) return;
      e.preventDefault();
      var i = ordIndexOf(row.getAttribute('data-guid'));
      if (i < 0) return;
      var to = e.key === 'ArrowUp' ? i - 1 : i + 1;
      ordReorderLocal(i, to);
      ordFocusRow(to); // 重渲染后焦点跟到移动后的行（原型 focusRow 同款）
    });
  }

  /* ================= 右区 ================= */

  function sliderPct(v, min, max) {
    var mn = +min, mx = +max, n = +v;
    if (isNaN(mn) || isNaN(mx) || isNaN(n) || mx <= mn) return 50;
    return Math.max(0, Math.min(100, ((n - mn) / (mx - mn)) * 100));
  }
  function syncRangeTrack(rng) {
    if (!rng || rng.type !== 'range') return;
    rng.style.setProperty('--pct', sliderPct(rng.value, rng.min, rng.max) + '%');
  }

  function ctlHtml(it, gi, ii) {
    if (it.t === 'bool') {
      return swBtn(!!it.v, ' data-act="set" data-g="' + gi + '" data-i="' + ii + '"', true);
    }
    if (it.t === 'sel') {
      var opts = (it.opts && it.opts.length) ? it.opts : [it.v];
      var o = '';
      for (var i = 0; i < opts.length; i++)
        o += '<option value="' + esc(opts[i]) + '"' + (opts[i] === it.v ? ' selected' : '') + '>' + esc(opts[i]) + '</option>';
      return '<select data-act="set" data-g="' + gi + '" data-i="' + ii + '">' + o + '</select>';
    }
    if (it.t === 'str') { // 任务 14：无选项 string 项（Tier 0 第三方）→ 文本框，change 提交
      return '<input type="text" value="' + esc(it.v) + '" data-act="set" data-g="' + gi + '" data-i="' + ii + '">';
    }
    if (it.t === 'treeSelect') {
      return tsCtlHtml(curMod(), it, gi, ii);
    }
    if (it.t === 'hotkey') {
      return hkCtlHtml(it, gi, ii);
    }
    var step = (it.st != null) ? it.st : 0.1;
    var hasMin = typeof it.min === 'number', hasMax = typeof it.max === 'number';
    var num = '<input type="text" class="__mc-numbox" inputmode="numeric"'
      + ' data-num="' + (it.t === 'float' ? 'float' : 'int') + '"'
      + ' value="' + fmt(it.v)
      + '" data-act="set" data-g="' + gi + '" data-i="' + ii + '">';
    if (!hasMin || !hasMax) return num;
    return '<input type="range" style="--pct:' + sliderPct(it.v, it.min, it.max) + '%" min="' + it.min + '" max="' + it.max + '" step="' + step + '" value="' + fmt(it.v)
      + '" data-act="set" data-g="' + gi + '" data-i="' + ii + '">' + num;
  }

  function hkDisplayPart(p) {
    if (!p) return '';
    if (/^Alpha[0-9]$/.test(p)) return p.slice(5);
    if (/^Keypad[0-9]$/.test(p)) return '\u5c0f\u952e\u76d8 ' + p.slice(6);
    var map = {
      Mouse2: '\u9f20\u6807\u4e2d\u952e', Mouse3: '\u9f20\u6807\u4fa7\u952e1', Mouse4: '\u9f20\u6807\u4fa7\u952e2',
      BackQuote: '~', Minus: '-', Equals: '=', LeftBracket: '[', RightBracket: ']',
      Semicolon: ';', Quote: '\'', Comma: ',', Period: '.', Slash: '/', Backslash: '\\',
      Space: '\u7a7a\u683c', UpArrow: '\u2191', DownArrow: '\u2193', LeftArrow: '\u2190', RightArrow: '\u2192'
    };
    return map[p] || p;
  }
  function hkFormatLabel(val) {
    var s = String(val == null ? '' : val).trim();
    if (!s || s.toLowerCase() === 'none') return '\u672a\u8bbe\u7f6e';
    return s.split('+').map(function (p) { return hkDisplayPart(p.trim()); }).filter(Boolean).join(' + ');
  }
  function hkCtlHtml(it, gi, ii) {
    var raw = String(it.v == null ? 'None' : it.v).trim();
    var isEmpty = !raw || raw.toLowerCase() === 'none';
    var lbl = hkFormatLabel(raw);
    return '<div class="__mc-hk-wrap">'
      + '<button type="button" class="__mc-hk-btn' + (isEmpty ? ' __mc-hk-empty' : '') + '" data-act="hk-start" data-g="' + gi + '" data-i="' + ii + '"'
      + ' title="\u70b9\u51fb\u5f55\u5165\u5feb\u6377\u952e\uff08\u652f\u6301\u7ec4\u5408\u952e\u4e0e\u9f20\u6807\u4e2d\u952e/\u4fa7\u952e\uff09">'
      + esc(lbl) + '</button>'
      + (isEmpty ? '' : '<button type="button" class="__mc-hk-clr" data-act="hk-clear" data-g="' + gi + '" data-i="' + ii + '" title="\u6e05\u7a7a\u5feb\u6377\u952e" aria-label="\u6e05\u7a7a\u5feb\u6377\u952e">\u00d7</button>')
      + '</div>';
  }
  var HK = { active: false, seq: 0, token: '', guid: '', gi: -1, ii: -1, mask: null, keysEl: null, errEl: null };
  function stopHotkeyCapture(notifyCSharp) {
    if (!HK.active && !HK.mask) return;
    var tok = HK.token;
    HK.active = false; HK.token = ''; HK.guid = ''; HK.gi = -1; HK.ii = -1;
    HK.keysEl = null; HK.errEl = null;
    if (HK.mask && HK.mask.parentNode) HK.mask.parentNode.removeChild(HK.mask);
    HK.mask = null;
    if (notifyCSharp) window.__mcOutbox.push({ type: 'MC_HK_STOP', token: tok });
  }
  function startHotkeyCapture(m, it, gi, ii) {
    if (!S.root || !S.host || !m || !it) return;
    stopHotkeyCapture(true);
    try { if (S.host.activeElement && S.host.activeElement.blur) S.host.activeElement.blur(); } catch (e) { }
    var tok = 'hk_' + (++HK.seq);
    HK.active = true; HK.token = tok; HK.guid = m.guid; HK.gi = gi; HK.ii = ii;

    var allowMouse = it.allowMouse !== false;
    var allowCombo = it.allowCombo !== false;
    var subText = allowCombo
      ? (allowMouse
        ? '\u8bf7\u76f4\u63a5\u6309\u4e0b\u952e\u76d8\u952e\u3001Ctrl/Alt/Shift \u7ec4\u5408\u952e\u6216\u9f20\u6807\u4e2d\u952e/\u4fa7\u952e\uff08\u6309 Esc \u53d6\u6d88\uff09'
        : '\u8bf7\u76f4\u63a5\u6309\u4e0b\u952e\u76d8\u952e\u6216 Ctrl/Alt/Shift \u7ec4\u5408\u952e\uff08\u6309 Esc \u53d6\u6d88\uff09')
      : (allowMouse
        ? '\u8bf7\u76f4\u63a5\u6309\u4e0b\u5355\u952e\u6216\u9f20\u6807\u4e2d\u952e/\u4fa7\u952e\uff08\u6309 Esc \u53d6\u6d88\uff09'
        : '\u8bf7\u76f4\u63a5\u6309\u4e0b\u5355\u4e2a\u952e\u76d8\u952e\uff08\u6309 Esc \u53d6\u6d88\uff09');

    var mask = S.host.createElement('div');
    mask.className = '__mc-hk-mask unity-interactive';
    mask.setAttribute('data-interactive', '1');
    mask.setAttribute('role', 'dialog');
    mask.setAttribute('aria-modal', 'true');
    mask.innerHTML = '<div class="__mc-hk-card unity-interactive" data-interactive="1">'
      + '<div class="__mc-hk-title">\u5f55\u5165\u5feb\u6377\u952e\uff1a' + esc(it.l) + '</div>'
      + '<div class="__mc-hk-sub">' + esc(subText) + '</div>'
      + '<div class="__mc-hk-keys">\u7b49\u5f85\u6309\u952e\u2026</div>'
      + '<div class="__mc-hk-err"></div>'
      + '<div class="__mc-hk-foot"><button type="button" class="__mc-hk-cancel">\u53d6\u6d88\u5f55\u5236 (Esc)</button></div>'
      + '</div>';

    var cancelBtn = mask.querySelector('.__mc-hk-cancel');
    HK.keysEl = mask.querySelector('.__mc-hk-keys');
    HK.errEl = mask.querySelector('.__mc-hk-err');
    HK.mask = mask;

    var swallow = function (ev) {
      if (cancelBtn && (ev.target === cancelBtn || cancelBtn.contains(ev.target))) {
        if (ev.type === 'mousedown') {
          ev.preventDefault(); ev.stopPropagation();
          stopHotkeyCapture(true);
        }
        return;
      }
      ev.preventDefault();
      ev.stopPropagation();
    };
    ['mousedown', 'mouseup', 'click', 'auxclick', 'contextmenu', 'wheel', 'keydown', 'keyup'].forEach(function (tp) {
      mask.addEventListener(tp, swallow, true);
    });
    S.root.appendChild(mask);

    window.__mcOutbox.push({
      type: 'MC_HK_START',
      token: tok,
      allowMouse: allowMouse,
      allowCombo: allowCombo,
      conflictKeys: Array.isArray(it.conflictKeys) ? it.conflictKeys : []
    });
  }
  function onHotkeyEvent(ev) {
    if (!HK.active || !ev || ev.token !== HK.token) return;
    if (ev.type === 'MC_HK_PREVIEW') {
      if (HK.keysEl) HK.keysEl.textContent = ev.label ? ev.label : '\u7b49\u5f85\u6309\u952e\u2026';
      return;
    }
    if (ev.type === 'MC_HK_REJECT') {
      if (HK.errEl) HK.errEl.textContent = ev.reason || '\u8be5\u6309\u952e\u51b2\u7a81\uff0c\u8bf7\u91cd\u65b0\u6309\u952e';
      if (HK.keysEl) HK.keysEl.textContent = '\u8bf7\u91cd\u65b0\u6309\u952e\u2026';
      return;
    }
    if (ev.type === 'MC_HK_CANCEL') {
      stopHotkeyCapture(false);
      return;
    }
    if (ev.type === 'MC_HK_CAPTURED') {
      var m = findMod(HK.guid);
      var gi = HK.gi, ii = HK.ii;
      var val = String(ev.value || 'None');
      stopHotkeyCapture(false);
      if (!m) return;
      var it = itemOf(m, gi, ii);
      if (!it) return;
      it.v = val;
      sendSet(m, it, val);
      renderCfg(true);
      toast('\u5df2\u4fdd\u5b58\uff1a' + m.name + ' \u00b7 ' + it.l + ' = ' + hkFormatLabel(val), it.b);
      maybeReRenderVis(m);
    }
  }

  function itemHtml(m, it, gi, ii, hideBadge) {
    /* 不常用柜子清单（2026-11-15）：一组多行（已配置行+尾部添加行），不走单项壳 */
    if (it.t === 'ucb') return ucbHtml(m, it);
    var bd = badgeOf(it.b);
    return '<div class="__mc-item' + (it.fail ? ' __mc-failed' : '') + (m.missing ? ' __mc-missing' : '') + '">'
      + '<div class="__mc-info">'
      + '<div class="__mc-lb-row"><span class="__mc-lb">' + esc(it.l) + '</span><span class="__mc-ck">' + esc(it.k) + '</span></div>'
      + (it.note ? '<div class="__mc-ck __mc-note">' + esc(it.note) + '</div>' : '')
      + (it.fail ? '<div class="__mc-ck __mc-fail-note">\u9519\u8bef\uff1a' + esc(it.fail) + '</div>' : '')
      + '</div>'
      + '<div class="__mc-ctl">' + ctlHtml(it, gi, ii) + '</div>'
      + (hideBadge ? '' : '<div class="__mc-badge ' + bd.cls + '">' + icSvg(bd.ic) + esc(bd.t) + '</div>')
      + '</div>';
  }

  /* ---- v2.0.7 动作覆盖：行内两级可搜索下拉（作者令四稿）----
   * m.acts=[{id,n,c,ms}]（QuickActionCatalog.txt，QuickAction v1.8.0+ 每会话产出，约 3800 条）。
   * 自绘 dd 组件：关闭态=按钮显示当前动作名；点开=第 1 级类型列表（六组+数量）→ 选类型弹
   * 第 2 级该类型动作列表（顶部搜索框过滤 + 返回类型）——不全平铺。点动作即提交（尾行新增
   * 默认 1000ms、已覆盖行换动作保留毫秒、重复拒绝）。守卫口径（不可提速名单）由 QuickAction
   * 单源过滤，列进来的动作覆盖一定生效。无目录回退旧渲染 + ID 手输框（行为不变）。 */
  var OVR_CAT_NAMES = { 1: '\u7269\u54c1\u4f7f\u7528', 2: '\u5bb6\u5177\u529f\u80fd', 3: '\u623f\u5c4b\u7ef4\u62a4', 4: '\u6742\u9879\u4ea4\u4e92', 5: '\u5a31\u4e50\u953b\u70bc', 6: '\u91ce\u5916\u4e0e\u5176\u4ed6' };
  function ovrNameOf(m, id) {
    var acts = m.acts || [];
    for (var i = 0; i < acts.length; i++) if (acts[i].id === id) return acts[i].n;
    return null;
  }
  function ovrLabelOf(m, id) { return ovrNameOf(m, id) || ('\u52a8\u4f5c #' + id); }
  /* dd 组件壳（kind='pick' 已覆盖行 / 'new' 尾部未设置行；label 空=占位态灰字） */
  function ovrDdHtml(kind, idx, label, ph) {
    return '<div class="__mc-ovr-dd" data-kind="' + kind + '"' + (idx != null ? ' data-idx="' + idx + '"' : '') + '>'
      + '<button type="button" class="__mc-ovr-dd-btn' + (label ? '' : ' __mc-ovr-dd-ph') + '" data-act="ovr-dd-toggle">'
      + esc(label || ph) + '<span class="__mc-ovr-dd-caret">\u25be</span></button>'
      + '<div class="__mc-ovr-dd-pop" hidden></div>'
      + '</div>';
  }
  function hasOpenDd() {
    return !!(S.cfg && S.cfg.querySelector('.__mc-ovr-dd-pop:not([hidden]), .__mc-ts-pop:not([hidden]), .__mc-pl-pop:not([hidden])'));
  }
  function isEditingStepper() {
    if (STP_HOLD.active) return true;
    var ae = S.host && S.host.activeElement;
    return !!(ae && S.cfg && S.cfg.contains(ae) && ae.classList && ae.classList.contains('__mc-stp-in'));
  }
  function closeAllOvrDd() {
    if (!S.cfg) return;
    var pops = S.cfg.querySelectorAll('.__mc-ovr-dd-pop, .__mc-ts-pop, .__mc-pl-pop');
    for (var i = 0; i < pops.length; i++) {
      pops[i].hidden = true;
      pops[i].innerHTML = '';
      pops[i].style.maxHeight = '';
      pops[i].style.left = '';
      pops[i].style.right = '';
      pops[i].classList.remove('__mc-ovr-dd-up', '__mc-ts-up');
    }
    var ob = S.cfg.querySelectorAll('.__mc-ts-btn.__mc-ts-open');
    for (var j = 0; j < ob.length; j++) ob[j].classList.remove('__mc-ts-open');
    TS_UI.key = null; TS_UI.guid = null; TS_UI.itemK = null; TS_UI.val = null; TS_UI.dirty = false; TS_UI.q = ''; TS_UI.collapsed = Object.create(null);
    if (ST.cfgStale) setTimeout(flushCfgStale, 0); // 稍后补渲：本次点击若随即又开下拉，补渲时会让开
  }
  /* 欠的右区重渲补上（见 renderCfg）：下拉全关且不在步进编辑态才补。 */
  function flushCfgStale() {
    if (ST.cfgStale && !hasOpenDd() && !isEditingStepper()) renderCfg();
  }
  /* 弹层方向与可视高度：下方空间 <300px 且上方更大 → 向上弹；不足 280px 时钳制 maxHeight 防被滚动容器裁切 */
  function ovrDdPlace(widget) {
    var pop = widget.querySelector('.__mc-ovr-dd-pop, .__mc-pl-pop');
    var host = S.cfg || document.querySelector('#__mc_overlay');
    if (!pop || !host) return;
    var hr = host.getBoundingClientRect(), wr = widget.getBoundingClientRect();
    var below = hr.bottom - wr.bottom, above = wr.top - hr.top;
    var up = below < 300 && above > below;
    if (up) pop.classList.add('__mc-ovr-dd-up');
    else pop.classList.remove('__mc-ovr-dd-up');
    var avail = Math.floor((up ? above : below) - 12);
    pop.style.maxHeight = (avail > 0 && avail < 280) ? Math.max(120, avail) + 'px' : '';
  }
  /* 第 1 级：类型列表（现算各组数量） */
  function ovrDdShowLv1(widget, m) {
    var pop = widget.querySelector('.__mc-ovr-dd-pop');
    var counts = {};
    var acts = m.acts || [];
    for (var i = 0; i < acts.length; i++) counts[acts[i].c] = (counts[acts[i].c] || 0) + 1;
    var h = '';
    for (var c = 1; c <= 6; c++)
      if (counts[c])
        h += '<div class="__mc-ovr-dd-item" data-act="ovr-dd-cat" data-cat="' + c + '">'
          + esc(OVR_CAT_NAMES[c]) + '<span class="__mc-ovr-dd-cnt">' + counts[c] + '</span></div>';
    pop.innerHTML = h;
    pop.hidden = false;
    ovrDdPlace(widget);
  }
  /* 第 2 级：该类型动作列表 + 搜索框（sticky）+ 返回类型。
   * D12：同名动作（看书×8/翻阅笔记×28——同名异 ID 的不同动作）合并为一项（×N 标），
   * data-ids 携全组 ID，提交时逐 ID 落库（引擎语义不变）。合并按"分类内"去重——
   * 同名跨分类（如 上厕所 在物品/杂项）在各自类型列表里仍是两项。 */
  function ovrDdShowLv2(widget, m, cat) {
    var pop = widget.querySelector('.__mc-ovr-dd-pop');
    var acts = m.acts || [];
    var h = '<div class="__mc-ovr-dd-tools">'
      + '<input type="text" class="__mc-ovr-dd-search" data-act="ovr-dd-search" placeholder="\u641c\u7d22\u52a8\u4f5c\u2026">'
      + '<button type="button" class="__mc-ovr-dd-back" data-act="ovr-dd-back">\u2039 \u7c7b\u578b</button>'
      + '</div>';
    var names = [], byName = {};
    for (var i = 0; i < acts.length; i++)
    {
      if (acts[i].c !== cat) continue;
      var nm = acts[i].n;
      if (!byName[nm]) { byName[nm] = { ids: [], ms: 0 }; names.push(nm); }
      byName[nm].ids.push(acts[i].id);
    }
    for (var j = 0; j < names.length; j++)
    {
      var g = byName[names[j]];
      h += '<div class="__mc-ovr-dd-item __mc-ovr-dd-opt" data-act="ovr-dd-opt" data-ids="' + g.ids.join(',') + '">'
        + esc(names[j]) + (g.ids.length > 1 ? '<span class="__mc-ovr-dd-cnt">\u00d7' + g.ids.length + '</span>' : '') + '</div>';
    }
    pop.innerHTML = h;
    pop.hidden = false;
    ovrDdPlace(widget);
    var se = pop.querySelector('.__mc-ovr-dd-search');
    if (se) se.focus();
  }
  /* 已提交行按名聚合（D12）：目录内有名的 ID 归入其名组（跨分类也并组——玩家视角同名
   * 即同物）；目录外 ID 各自单行。返回 [{name|null, idxs:[], label}]（label=显示名）。 */
  function ovrGroupsOf(m) {
    var ovr = m.ovr || [], acts = m.acts || [], groups = [], byName = {};
    for (var i = 0; i < ovr.length; i++)
    {
      var nm = ovrNameOf(m, ovr[i].id);
      if (!nm) { groups.push({ name: null, idxs: [i], label: '\u52a8\u4f5c #' + ovr[i].id }); continue; }
      if (!byName[nm]) { byName[nm] = { name: nm, idxs: [], label: nm }; groups.push(byName[nm]); }
      byName[nm].idxs.push(i);
    }
    return groups;
  }
  function ovrHtml(m) {
    var acts = m.acts || [];
    var h = '<div class="__mc-grp"><div class="__mc-card-hd"><h3>\u52a8\u4f5c\u8986\u76d6\uff08\u5355\u4e2a\u52a8\u4f5c\u5355\u72ec\u8c03\uff09</h3></div><div class="__mc-card-bd">';
    var ovr = m.ovr || [];
    if (acts.length) {
      var groups = ovrGroupsOf(m);
      for (var gi = 0; gi < groups.length; gi++)
      {
        var gr = groups[gi];
        var multi = gr.idxs.length > 1;
        var ms0 = ovr[gr.idxs[0]].ms;
        var label = gr.label + (multi ? ' \u00d7' + gr.idxs.length : '');
        var ck = multi ? OVR_SECTION + '.' + OVR_KEY + ' \u00b7 ' + gr.idxs.length + ' \u9879 \u00b7 ' + ms0 + 'ms'
                       : OVR_SECTION + '.' + OVR_KEY + ' \u00b7 ' + ovr[gr.idxs[0]].id + ':' + ms0;
        var pct0 = sliderPct(ms0, 0, 5000);
        h += '<div class="__mc-item">'
          + '<div class="__mc-info">'
          + ovrDdHtml('pick', gi, label, '')
          + '<div class="__mc-ck">' + ck + '</div>'
          + '</div>'
          + '<div class="__mc-ctl">'
          + (multi
            ? '<input type="range" style="--pct:' + pct0 + '%" min="0" max="5000" step="50" value="' + ms0 + '" data-act="ovr-gset" data-g="' + gi + '">'
              + '<input type="text" class="__mc-numbox" inputmode="numeric" data-num="int" value="' + ms0 + '" data-act="ovr-gset" data-g="' + gi + '">'
            : '<input type="range" style="--pct:' + pct0 + '%" min="0" max="5000" step="50" value="' + ms0 + '" data-act="ovr-set" data-idx="' + gr.idxs[0] + '">'
              + '<input type="text" class="__mc-numbox" inputmode="numeric" data-num="int" value="' + ms0 + '" data-act="ovr-set" data-idx="' + gr.idxs[0] + '">')
          + '</div>'
          + '<div class="__mc-badge __mc-b-now">' + icSvg('bolt') + '\u7acb\u5373\u751f\u6548</div>'
          + (multi
            ? '<button type="button" class="__mc-del" data-act="ovr-gdel" data-g="' + gi + '" title="\u5220\u9664\u6b64\u8986\u76d6\uff08' + gr.idxs.length + ' \u9879\uff09">' + icSvg('x') + '</button>'
            : '<button type="button" class="__mc-del" data-act="ovr-del" data-idx="' + gr.idxs[0] + '" title="\u5220\u9664\u6b64\u8986\u76d6">' + icSvg('x') + '</button>')
          + '</div>';
      }
    } else {
      for (var idx = 0; idx < ovr.length; idx++)
      {
        h += '<div class="__mc-item">'
          + '<div class="__mc-info">'
          + '<div class="__mc-lb">' + esc(ovrLabelOf(m, ovr[idx].id)) + '</div>'
          + '<div class="__mc-ck">' + OVR_SECTION + '.' + OVR_KEY + ' \u00b7 ' + ovr[idx].id + ':' + ovr[idx].ms + '</div>'
          + '</div>'
          + '<div class="__mc-ctl">'
          + '<input type="range" style="--pct:' + sliderPct(ovr[idx].ms, 0, 5000) + '%" min="0" max="5000" step="50" value="' + ovr[idx].ms + '" data-act="ovr-set" data-idx="' + idx + '">'
          + '<input type="text" class="__mc-numbox" inputmode="numeric" data-num="int" value="' + ovr[idx].ms + '" data-act="ovr-set" data-idx="' + idx + '">'
          + '</div>'
          + '<div class="__mc-badge __mc-b-now">' + icSvg('bolt') + '\u7acb\u5373\u751f\u6548</div>'
          + '<button type="button" class="__mc-del" data-act="ovr-del" data-idx="' + idx + '" title="\u5220\u9664\u6b64\u8986\u76d6">' + icSvg('x') + '</button>'
          + '</div>';
      }
    }
    if (acts.length) {
      h += '<div class="__mc-item">'
        + '<div class="__mc-info">' + ovrDdHtml('new', null, '', '\u9009\u62e9\u52a8\u4f5c\u2026') + '</div>'
        + '<div class="__mc-ctl"><span class="__mc-ovr-hint">\u9009\u5b8c\u52a8\u4f5c\u81ea\u52a8\u6dfb\u52a0\uff08\u9ed8\u8ba4 1000ms\uff09</span></div>'
        + '</div>';
    } else {
      h += '<div class="__mc-ovr-add">'
        + '<input type="text" id="__mc_ovr_new" placeholder="\u52a8\u4f5c ID" inputmode="numeric">'
        + '<button type="button" data-act="ovr-add">+ \u65b0\u589e\u8986\u76d6</button>'
        + '</div>'
        + '<div class="__mc-ovr-empty">\u6682\u65e0\u8986\u76d6\u3002\u65b0\u589e\u540e\u5728\u6b64\u5217\u51fa\uff0c\u6ed1\u6761\u5373\u65f6\u8c03\u6574\u3002</div>';
    }
    return h + '</div></div>';
  }

  /* ---- T20 个性化柜子清单（柜子容量 Global.BagOverrides ↔ bagOvr:[{id,w,h}]）----
   * 与动作覆盖清单同构（宿主项整串序列化提交），差异=每行两个纯文本数值框（宽/高，
   * data-num=int 清洗 + 0..40/0..30 钳制）而非滑条；新增行默认 16x12。 */
  var BOV_SECTION = 'Global', BOV_KEY = 'BagOverrides';
  function serializeBov(m) {
    return (m.bagOvr || []).slice().sort(function (a, b) { return a.id - b.id; })
      .map(function (o) { return o.id + ':' + o.w + 'x' + o.h; }).join(',');
  }
  function bovCommit(m) {
    window.__mcOutbox.push({ type: 'MC_SET', guid: m.guid, section: BOV_SECTION, key: BOV_SECTION + '.' + BOV_KEY, value: serializeBov(m) });
  }
  function bagOvrHtml(m) {
    var h = '<div class="__mc-grp"><div class="__mc-card-hd"><h3>\u4e2a\u6027\u5316\u4fee\u6539\uff1a\u4efb\u610f\u67dc\u5b50\u5355\u72ec\u8c03\uff08\u4f18\u5148\u7ea7\u6700\u9ad8\uff09</h3></div><div class="__mc-card-bd">'
      + '<div class="__mc-ovr-add">'
      + '<input type="text" id="__mc_bov_new" placeholder="\u67dc\u5b50 ID" inputmode="numeric" data-num="int">'
      + '<button type="button" data-act="bov-add">+ \u65b0\u589e\u67dc\u5b50</button>'
      + '</div>';
    var bov = m.bagOvr || [];
    if (!bov.length) {
      h += '<div class="__mc-ovr-empty">\u6682\u65e0\u4e2a\u6027\u5316\u6761\u76ee\u3002\u6309 BagId \u65b0\u589e\u4efb\u610f\u67dc\u5b50\uff08\u542b\u7eb8\u7bb1/\u673a\u5668\u69fd\u7b49\u9ed1\u540d\u5355\u67dc\uff09\uff0c\u4f18\u5148\u7ea7\u9ad8\u4e8e\u4e0a\u65b9\u4e13\u5c5e\u4e0e\u901a\u7528\u3002</div>';
    } else {
      for (var idx = 0; idx < bov.length; idx++) {
        h += '<div class="__mc-item">'
          + '<div class="__mc-info">'
          + '<div class="__mc-lb-row"><span class="__mc-lb">\u67dc\u5b50 #' + bov[idx].id + '</span>'
          + '<span class="__mc-ck">' + BOV_SECTION + '.' + BOV_KEY + ' \u00b7 ' + bov[idx].id + ':' + bov[idx].w + 'x' + bov[idx].h + '</span></div>'
          + '</div>'
          + '<div class="__mc-ctl">'
          + '<span class="__mc-bov-lb">\u5bbd</span>'
          + '<input type="text" class="__mc-numbox" inputmode="numeric" data-num="int" value="' + bov[idx].w + '" data-act="bov-set" data-idx="' + idx + '" data-k="w" title="\u5bbd\u5ea6\uff080..40\uff09">'
          + '<span class="__mc-bov-lb">\u9ad8</span>'
          + '<input type="text" class="__mc-numbox" inputmode="numeric" data-num="int" value="' + bov[idx].h + '" data-act="bov-set" data-idx="' + idx + '" data-k="h" title="\u9ad8\u5ea6\uff080..30\uff09">'
          + '</div>'
          + '<div class="__mc-badge __mc-b-now">' + icSvg('bolt') + '\u7acb\u5373\u751f\u6548</div>'
          + '<button type="button" class="__mc-del" data-act="bov-del" data-idx="' + idx + '" title="\u5220\u9664\u6b64\u67dc\u5b50">' + icSvg('x') + '</button>'
          + '</div>';
      }
    }
    return h + '</div></div>';
  }

  /* ---- 不常用柜子高度（2026-11-15，CabinetEverywhere Rail.UncommonHeights ↔ Type=ucb 项）----
   * 动作覆盖同款交互裁剪版：尾部下拉选柜子→自动加一行（默认原生行数）→滑条/数值调高→
   * ✕ 删行=恢复原生。只开高度（宽恒 12）。状态单源=锚项 it.v 整串（"id:h,…"），改动即
   * 重序列化写回 it.v 并 MC_SET（C# TrySet 绑定 string entry→SettingChanged 帧级生效）。
   * mcSpec 2 阶段 3：白名单唯一来源=快照 item.cabs（modcenter.json 清单声明），
   * 无 cabs（旧 dll）返回空表、下拉给更新提示。 */
  var UCB_SECTION = 'Rail', UCB_KEY = 'UncommonHeights';
  function ucbCabs(it) {
    if (it && it.cabs && it.cabs.length)
      return it.cabs.map(function (c) { return { id: c.id, n: c.name, h: c.native }; });
    return [];
  }
  function ucbCabOf(cabs, id) {
    for (var i = 0; i < cabs.length; i++) if (cabs[i].id === id) return cabs[i];
    return null;
  }
  function ucbItemOf(m) {
    for (var g = 0; g < m.groups.length; g++)
      for (var i = 0; i < m.groups[g].items.length; i++)
        if (m.groups[g].items[i].t === 'ucb') return m.groups[g].items[i];
    return null;
  }
  function ucbParse(v) {
    var list = [];
    (v || '').split(',').forEach(function (seg) {
      seg = seg.trim();
      if (!seg) return;
      var ix = seg.indexOf(':');
      if (ix <= 0) return;
      var id = parseInt(seg.substring(0, ix), 10), h = parseInt(seg.substring(ix + 1), 10);
      if (!isNaN(id) && id > 0 && !isNaN(h)) list.push({ id: id, h: h });
    });
    return list;
  }
  function ucbSerialize(list) {
    return list.slice().sort(function (a, b) { return a.id - b.id; })
      .map(function (o) { return o.id + ':' + o.h; }).join(',');
  }
  function ucbCommit(m, it) {
    window.__mcOutbox.push({ type: 'MC_SET', guid: m.guid, section: UCB_SECTION, key: UCB_KEY, value: it.v });
  }
  /* 尾部下拉（复用 ovr-dd 组件壳/CSS：单级列表，无搜索——13 项直列；已配置的不再列出） */
  function ucbDdHtml() {
    return '<div class="__mc-ovr-dd">'
      + '<button type="button" class="__mc-ovr-dd-btn __mc-ovr-dd-ph" data-act="ucb-dd-toggle">\u9009\u62e9\u67dc\u5b50\u2026<span class="__mc-ovr-dd-caret">\u25be</span></button>'
      + '<div class="__mc-ovr-dd-pop" hidden></div>'
      + '</div>';
  }
  function ucbDdShow(widget, m) {
    var pop = widget.querySelector('.__mc-ovr-dd-pop');
    var it = ucbItemOf(m);
    var cabs = ucbCabs(it); // mcSpec 2：cabs 唯一来源=快照（清单声明）
    var have = {};
    ucbParse(it ? it.v : '').forEach(function (o) { have[o.id] = true; });
    var h = '';
    for (var i = 0; i < cabs.length; i++)
      if (!have[cabs[i].id])
        h += '<div class="__mc-ovr-dd-item __mc-ovr-dd-opt" data-act="ucb-dd-opt" data-id="' + cabs[i].id + '">'
          + esc(cabs[i].n) + '<span class="__mc-ovr-dd-cnt">\u539f\u751f ' + cabs[i].h + '</span></div>';
    pop.innerHTML = h || (cabs.length
      ? '<div class="__mc-ovr-dd-item" style="color:#6b7180">\u5168\u90e8 ' + cabs.length + ' \u79cd\u67dc\u5b50\u5df2\u5728\u5217</div>'
      : '<div class="__mc-ovr-dd-item" style="color:#6b7180">\u540d\u5355\u672a\u63d0\u4f9b\uff1a\u8bf7\u66f4\u65b0\u8be5 mod \u540e\u91cd\u5f00\u9762\u677f</div>');
    pop.hidden = false;
    ovrDdPlace(widget);
  }
  /* 行渲染（itemHtml 的 t=ucb 分支调用；一组多行：已配置行×N + 尾部添加行） */
  function ucbHtml(m, it) {
    var rows = ucbParse(it.v);
    var cabs = ucbCabs(it); // mcSpec 2：cabs 唯一来源=快照（清单声明）
    var h = '';
    for (var i = 0; i < rows.length; i++) {
      var cab = ucbCabOf(cabs, rows[i].id);
      var name = cab ? cab.n : ('\u67dc\u5b50 #' + rows[i].id); // 白名单外手输残串：照列可删（C# 侧已忽略）
      h += '<div class="__mc-item">'
        + '<div class="__mc-info">'
        + '<div class="__mc-lb-row"><span class="__mc-lb">' + esc(name) + '\uff08\u539f\u751f ' + (cab ? cab.h : '?') + ' \u884c\uff09</span>'
        + '<span class="__mc-ck">' + UCB_SECTION + '.' + UCB_KEY + ' \u00b7 ' + rows[i].id + ':' + rows[i].h + '</span></div>'
        + '</div>'
        + '<div class="__mc-ctl">'
        + '<input type="range" style="--pct:' + sliderPct(rows[i].h, 1, 100) + '%" min="1" max="100" step="1" value="' + rows[i].h + '" data-act="ucb-set" data-id="' + rows[i].id + '">'
        + '<input type="text" class="__mc-numbox" inputmode="numeric" data-num="int" value="' + rows[i].h + '" data-act="ucb-set" data-id="' + rows[i].id + '">'
        + '</div>'
        + '<div class="__mc-badge __mc-b-now">' + icSvg('bolt') + '\u7acb\u5373\u751f\u6548</div>'
        + '<button type="button" class="__mc-del" data-act="ucb-del" data-id="' + rows[i].id + '" title="\u5220\u9664\u5373\u6062\u590d\u539f\u751f\u9ad8\u5ea6">' + icSvg('x') + '</button>'
        + '</div>';
    }
    if (!rows.length)
      h += '<div class="__mc-ovr-empty">\u6682\u65e0\u6761\u76ee\u3002\u4e0b\u62c9\u9009\u62e9\u8981\u8c03\u9ad8\u5ea6\u7684\u67dc\u5b50\uff0c\u9009\u5b8c\u81ea\u52a8\u52a0\u4e00\u884c\uff08\u9ed8\u8ba4\u539f\u751f\u884c\u6570\uff09\u3002</div>';
    h += '<div class="__mc-item">'
      + '<div class="__mc-info">' + ucbDdHtml() + '</div>'
      + '<div class="__mc-ctl"><span class="__mc-ovr-hint">\u9009\u5b8c\u67dc\u5b50\u81ea\u52a8\u6dfb\u52a0\uff08\u9ed8\u8ba4\u539f\u751f\u884c\u6570\uff0c\u53ef\u518d\u8c03\uff1b\u5220\u9664\u5373\u6062\u590d\u539f\u751f\uff09</span></div>'
      + '</div>';
    return h;
  }

  /* ---- mcSpec 3：treeSelect 通用层级下拉纯逻辑引擎 ---- */
  function tsTreeOf(m, it) {
    if (it && it.treeRef && m && m.trees && m.trees[it.treeRef] && m.trees[it.treeRef].length)
      return m.trees[it.treeRef];
    if (it && it.tree && it.tree.length) return it.tree;
    return [];
  }
  function tsSepOf(it) { return (it && it.sep) ? it.sep : ','; }
  function tsIsMulti(it) { return !(it && it.multi === false); }
  function tsToSet(arr) {
    var s = Object.create(null);
    for (var i = 0; i < arr.length; i++) s[arr[i]] = true;
    return s;
  }
  function tsDescendantValues(nodes) {
    var out = [], seen = Object.create(null);
    function walk(list) {
      if (!list) return;
      for (var i = 0; i < list.length; i++) {
        var n = list[i];
        if (!n) continue;
        if (n.value && !seen[n.value]) { seen[n.value] = true; out.push(n.value); }
        if (n.children && n.children.length) walk(n.children);
      }
    }
    walk(nodes);
    return out;
  }
  function tsIndex(nodes) {
    var metaByVal = Object.create(null), order = [], coversByExcl = Object.create(null),
      coveredBy = Object.create(null), byPath = Object.create(null);
    function walk(list, prefix, depth) {
      if (!list) return;
      for (var i = 0; i < list.length; i++) {
        var n = list[i];
        if (!n) continue;
        var path = prefix ? (prefix + '.' + i) : String(i);
        byPath[path] = { node: n, depth: depth, path: path };
        if (n.value && !metaByVal[n.value]) {
          metaByVal[n.value] = { label: n.label, color: n.color || null, desc: n.desc || null };
          order.push(n.value);
        }
        if (n.value && n.exclusive && n.children && n.children.length) {
          var cov = coversByExcl[n.value] || (coversByExcl[n.value] = Object.create(null));
          var desc = tsDescendantValues(n.children);
          for (var j = 0; j < desc.length; j++) {
            var dv = desc[j];
            if (dv === n.value) continue;
            cov[dv] = true;
            var arr = coveredBy[dv] || (coveredBy[dv] = []);
            if (arr.indexOf(n.value) === -1) arr.push(n.value);
          }
        }
        if (n.children && n.children.length) walk(n.children, path, depth + 1);
      }
    }
    walk(nodes, '', 0);
    return { metaByVal: metaByVal, order: order, coversByExcl: coversByExcl, coveredBy: coveredBy, byPath: byPath };
  }
  function tsIsCovered(val, selSet, idx) {
    var doms = idx.coveredBy[val];
    if (!doms) return false;
    for (var i = 0; i < doms.length; i++) if (selSet[doms[i]]) return true;
    return false;
  }
  function tsParse(raw, multi, sep) {
    if (raw == null) return [];
    var s = String(raw).trim();
    if (!s) return [];
    if (!multi) return [s];
    var parts = s.split(sep || ','), out = [], seen = Object.create(null);
    for (var i = 0; i < parts.length; i++) {
      var tok = parts[i].trim();
      if (tok && !seen[tok]) { seen[tok] = true; out.push(tok); }
    }
    return out;
  }
  function tsNormalize(arr, idx) {
    var set = tsToSet(arr), out = [], seen = Object.create(null);
    for (var i = 0; i < arr.length; i++) {
      var v = arr[i];
      if (!v || seen[v] || tsIsCovered(v, set, idx)) continue;
      seen[v] = true;
      out.push(v);
    }
    return out;
  }
  function tsOrdered(arr, idx) {
    var norm = tsNormalize(arr, idx), set = tsToSet(norm), out = [], used = Object.create(null);
    for (var i = 0; i < idx.order.length; i++) {
      var v = idx.order[i];
      if (set[v]) { out.push(v); used[v] = true; }
    }
    for (var j = 0; j < norm.length; j++) if (!used[norm[j]]) out.push(norm[j]);
    return out;
  }
  function tsSerialize(arr, idx, sep) { return tsOrdered(arr, idx).join(sep || ','); }
  function tsCanonicalTargets(nodes, idx) {
    var raw = [];
    function walk(list) {
      if (!list) return;
      for (var i = 0; i < list.length; i++) {
        var n = list[i];
        if (!n) continue;
        if (n.value && n.exclusive && n.children && n.children.length) { raw.push(n.value); continue; }
        if (n.value) raw.push(n.value);
        if (n.children && n.children.length) walk(n.children);
      }
    }
    walk(nodes);
    return tsOrdered(raw, idx);
  }
  function tsNodeState(node, depth, selSet, idx, multi) {
    if (multi === false) {
      return { checked: !!(node.value && selSet[node.value]), indet: false, disabled: false, selCount: 0, totalCount: 0, mixed: false };
    }
    var hasKids = !!(node.children && node.children.length);
    if (node.value && hasKids && node.exclusive) {
      var dEx = tsDescendantValues(node.children);
      var disEx = tsIsCovered(node.value, selSet, idx);
      if (selSet[node.value]) return { checked: true, indet: false, disabled: disEx, selCount: dEx.length, totalCount: dEx.length, mixed: false };
      var cntEx = 0;
      for (var i = 0; i < dEx.length; i++) if (selSet[dEx[i]]) cntEx++;
      return { checked: false, indet: cntEx > 0, disabled: disEx, selCount: cntEx, totalCount: dEx.length, mixed: false };
    }
    if (node.value) {
      var dPl = hasKids ? tsDescendantValues(node.children) : [];
      var cntPl = 0;
      for (var p = 0; p < dPl.length; p++) if (selSet[dPl[p]]) cntPl++;
      return { checked: !!selSet[node.value], indet: false, disabled: tsIsCovered(node.value, selSet, idx), selCount: cntPl, totalCount: dPl.length, mixed: false };
    }
    var targets = tsCanonicalTargets(node.children, idx);
    var allD = tsDescendantValues(node.children);
    var uncovT = 0, actUncovT = 0, anyD = false, actD = 0;
    for (var t = 0; t < targets.length; t++) {
      if (tsIsCovered(targets[t], selSet, idx)) continue;
      uncovT++;
      if (selSet[targets[t]]) actUncovT++;
    }
    for (var a = 0; a < allD.length; a++) if (selSet[allD[a]]) { anyD = true; actD++; }
    var checked = uncovT > 0 && actUncovT === uncovT;
    var mixed = allD.length !== targets.length;
    return {
      checked: checked,
      indet: !checked && anyD,
      disabled: targets.length > 0 && uncovT === 0,
      selCount: checked && !mixed ? targets.length : actD,
      totalCount: targets.length,
      mixed: mixed,
    };
  }
  function tsApplyAction(action, selectedArr, payload, idx, multi) {
    if (action === 'clear') return [];
    var cur = tsNormalize(selectedArr, idx);
    var set = tsToSet(cur);
    if (action === 'pick-single') return payload ? [payload] : [];
    if (action === 'remove-val') return cur.filter(function (v) { return v !== payload; });
    if (action === 'select-all') {
      var unk = cur.filter(function (v) { return !idx.metaByVal[v]; });
      return tsCanonicalTargets(payload, idx).concat(unk);
    }
    if (action === 'leaf' || action === 'plain-parent') {
      if (!payload || tsIsCovered(payload, set, idx)) return cur;
      if (set[payload]) return cur.filter(function (v) { return v !== payload; });
      return multi ? cur.concat([payload]) : [payload];
    }
    if (action === 'excl') {
      if (!payload || !payload.value || tsIsCovered(payload.value, set, idx)) return cur;
      if (set[payload.value]) return cur.filter(function (v) { return v !== payload.value; });
      var cov = idx.coversByExcl[payload.value] || Object.create(null);
      var drop = tsToSet(tsDescendantValues(payload.children));
      var kept = cur.filter(function (v) { return v !== payload.value && !cov[v] && !drop[v]; });
      return kept.concat([payload.value]);
    }
    if (action === 'group') {
      if (!payload || !payload.node) return cur;
      var st = tsNodeState(payload.node, payload.depth, set, idx, multi);
      var allD = tsToSet(tsDescendantValues(payload.node.children));
      var base = cur.filter(function (v) { return !allD[v]; });
      if (st.checked) return base;
      var baseSet = tsToSet(base);
      var tgts = tsCanonicalTargets(payload.node.children, idx);
      for (var i = 0; i < tgts.length; i++)
        if (!baseSet[tgts[i]] && !tsIsCovered(tgts[i], baseSet, idx)) { base.push(tgts[i]); baseSet[tgts[i]] = true; }
      return base;
    }
    return cur;
  }
  function tsFilter(nodes, query) {
    var q = (query || '').trim().toLowerCase();
    if (!q) return null;
    var visible = Object.create(null), expand = Object.create(null);
    function match(n) {
      return (n.label && n.label.toLowerCase().indexOf(q) >= 0)
        || (n.desc && n.desc.toLowerCase().indexOf(q) >= 0)
        || (n.value && n.value.toLowerCase().indexOf(q) >= 0);
    }
    function walk(list, prefix, ancHit) {
      var any = false;
      for (var i = 0; i < list.length; i++) {
        var n = list[i];
        if (!n) continue;
        var path = prefix ? (prefix + '.' + i) : String(i);
        var selfHit = ancHit || match(n);
        var kidHit = (n.children && n.children.length) ? walk(n.children, path, selfHit) : false;
        if (selfHit || kidHit) {
          visible[path] = true;
          if (kidHit && n.children && n.children.length) expand[path] = true;
          any = true;
        }
      }
      return any;
    }
    walk(nodes || [], '', false);
    return { visible: visible, expand: expand };
  }
  function tsTriggerText(selectedArr, idx, it) {
    var ord = tsOrdered(selectedArr, idx);
    if (!ord.length) return { text: (it && it.emptyLabel) || '\u672a\u9009\u62e9', title: '', empty: true };
    var labels = [];
    for (var i = 0; i < ord.length; i++) {
      var m = idx.metaByVal[ord[i]];
      labels.push(m ? m.label : ('#' + ord[i]));
    }
    var full = labels.join(', ');
    var text = labels.length <= 3 ? full : (labels.slice(0, 3).join(', ') + ' +' + (labels.length - 3));
    return { text: text, title: full, empty: false };
  }
  window.__mcTs = {
    treeOf: tsTreeOf, sepOf: tsSepOf, isMulti: tsIsMulti, toSet: tsToSet, index: tsIndex,
    parse: tsParse, normalize: tsNormalize, serialize: tsSerialize, nodeState: tsNodeState,
    applyAction: tsApplyAction, filter: tsFilter, triggerText: tsTriggerText,
  };

  /* ---- mcSpec 3：treeSelect 面板 UI 与定位 ---- */
  var TS_UI = { key: null, guid: null, itemK: null, val: null, dirty: false, q: '', collapsed: Object.create(null) };
  function tsPatchSnapshot(snap) {
    if (!TS_UI.dirty || !TS_UI.guid || !TS_UI.itemK || !snap) return;
    var lists = [snap.mods || [], snap.tp || []];
    for (var li = 0; li < lists.length; li++) {
      var ms = lists[li];
      for (var mi = 0; mi < ms.length; mi++) {
        if (!ms[mi] || ms[mi].guid !== TS_UI.guid) continue;
        var gs = ms[mi].groups || [];
        for (var gi = 0; gi < gs.length; gi++) {
          var its = gs[gi].items || [];
          for (var ii = 0; ii < its.length; ii++)
            if (its[ii] && its[ii].k === TS_UI.itemK) { its[ii].v = TS_UI.val; return; }
        }
      }
    }
  }

  function tsCtlHtml(m, it, gi, ii) {
    var nodes = tsTreeOf(m, it), idx = tsIndex(nodes);
    var sel = tsParse(it.v, tsIsMulti(it), tsSepOf(it));
    var tr = tsTriggerText(sel, idx, it);
    return '<div class="__mc-ts-dd" data-g="' + gi + '" data-i="' + ii + '">'
      + '<button type="button" class="__mc-ts-btn' + (tr.empty ? ' __mc-ts-ph' : '') + '" data-act="ts-toggle"'
      + (tr.title ? ' title="' + esc(tr.title) + '"' : '') + '>'
      + '<span class="__mc-ts-btn-tx">' + esc(tr.text) + '</span>'
      + '<span class="__mc-ts-caret">\u25be</span></button>'
      + '<div class="__mc-ts-pop" hidden></div>'
      + '</div>';
  }
  function tsSyncBtn(widget, m, it) {
    var btn = widget.querySelector('.__mc-ts-btn');
    if (!btn) return;
    var idx = tsIndex(tsTreeOf(m, it));
    var tr = tsTriggerText(tsParse(it.v, tsIsMulti(it), tsSepOf(it)), idx, it);
    var tx = btn.querySelector('.__mc-ts-btn-tx');
    if (tx) tx.textContent = tr.text;
    btn.title = tr.title || '';
    if (tr.empty) btn.classList.add('__mc-ts-ph');
    else btn.classList.remove('__mc-ts-ph');
  }
  function tsPlace(widget) {
    var pop = widget.querySelector('.__mc-ts-pop');
    var host = S.cfg || (S.host && S.host.querySelector('#__mc_overlay'));
    if (!pop || !host) return;
    pop.classList.remove('__mc-ts-up');
    pop.style.maxHeight = '';
    pop.style.left = '';
    pop.style.right = '0';
    var hr = host.getBoundingClientRect(), wr = widget.getBoundingClientRect();
    var maxW = Math.max(240, Math.floor(hr.width - 16));
    if (maxW < 460) pop.style.width = maxW + 'px';
    else pop.style.width = '';
    var below = hr.bottom - wr.bottom, above = wr.top - hr.top;
    var up = below < 320 && above > below;
    if (up) pop.classList.add('__mc-ts-up');
    var availY = Math.floor((up ? above : below) - 10);
    if (availY > 0) pop.style.maxHeight = Math.max(150, Math.min(460, availY)) + 'px';
    var pr = pop.getBoundingClientRect();
    if (pr.left < hr.left + 8) {
      pop.style.right = 'auto';
      pop.style.left = Math.round(hr.left + 8 - wr.left) + 'px';
      pr = pop.getBoundingClientRect();
    }
    if (pr.right > hr.right - 8) {
      pop.style.left = 'auto';
      pop.style.right = Math.round(wr.right - (hr.right - 8)) + 'px';
    }
  }
  function tsSelBarHtml(sel, idx, multi) {
    var ord = tsOrdered(sel, idx);
    var known = [], unk = [];
    for (var i = 0; i < ord.length; i++) {
      if (idx.metaByVal[ord[i]]) known.push(idx.metaByVal[ord[i]].label);
      else unk.push(ord[i]);
    }
    if (!multi && !unk.length) return '';
    var h = '<span>\u5df2\u9009\uff1a</span>';
    if (!known.length && !unk.length) h += '<span>\u65e0</span>';
    if (known.length) h += '<span class="__mc-ts-seltx">' + esc(known.join('\u3001')) + '</span>';
    for (var u = 0; u < unk.length; u++)
      h += '<button type="button" class="__mc-ts-chip-x" data-act="ts-rm" data-val="' + esc(unk[u]) + '" title="\u79fb\u9664\u672a\u6536\u5f55\u9879">#' + esc(unk[u]) + ' \u00d7</button>';
    return h;
  }
  function tsDotHtml(color) {
    return color ? '<span class="__mc-ts-dot" style="background:' + esc(color) + '"></span>' : '';
  }
  function tsLeafHtml(n, path, depth, selSet, idx, multi) {
    var st = tsNodeState(n, depth, selSet, idx, multi);
    var on = st.checked && !st.disabled;
    var box = multi ? '<span class="__mc-ts-box">' + (on ? '\u2713' : '') + '</span>' : '';
    return '<button type="button" class="__mc-ts-opt' + (on ? ' __mc-ts-on' : '') + (st.disabled ? ' __mc-ts-dis' : '')
      + '" data-act="ts-opt" data-val="' + esc(n.value) + '" data-path="' + esc(path) + '"'
      + (st.disabled ? ' disabled' : '') + (n.desc ? ' title="' + esc(n.desc) + '"' : '') + '>'
      + box + tsDotHtml(n.color) + '<span class="__mc-ts-olb">' + esc(n.label) + '</span></button>';
  }
  function tsChkBtnHtml(path, st, act) {
    var chk = st.checked && !st.disabled, ind = st.indet && !st.disabled;
    var cls = '__mc-ts-gchk' + (chk ? ' __mc-ts-chk' : (ind ? ' __mc-ts-ind' : '')) + (st.disabled ? ' __mc-ts-dis' : '');
    var sym = chk ? '\u2713' : (ind ? '\u2212' : '');
    var aria = chk ? 'true' : (ind ? 'mixed' : 'false');
    return '<button type="button" class="' + cls + '" data-act="' + act + '" data-path="' + esc(path) + '"'
      + ' aria-checked="' + aria + '"' + (st.disabled ? ' disabled' : '') + '>' + sym + '</button>';
  }
  function tsChildrenHtml(list, prefix, depth, cols, selSet, idx, multi, flt) {
    var h = '', leafBuf = [];
    function flushLeaves() {
      if (!leafBuf.length) return;
      h += '<div class="__mc-ts-grid" style="--mc-cols:' + (cols || 4) + '">' + leafBuf.join('') + '</div>';
      leafBuf = [];
    }
    for (var i = 0; i < list.length; i++) {
      var n = list[i];
      if (!n) continue;
      var path = prefix ? (prefix + '.' + i) : String(i);
      if (flt && !flt.visible[path]) continue;
      var hasKids = !!(n.children && n.children.length);
      if (!hasKids) {
        if (n.value) leafBuf.push(tsLeafHtml(n, path, depth, selSet, idx, multi));
        continue;
      }
      flushLeaves();
      var st = tsNodeState(n, depth, selSet, idx, multi);
      var showChk = multi && (!!n.value || (n.checkable != null ? !!n.checkable : depth === 0));
      var act = n.value ? (n.exclusive ? 'ts-excl' : 'ts-plain') : 'ts-grp';
      var subHead = '<div class="__mc-ts-subhd">';
      if (showChk) subHead += tsChkBtnHtml(path, st, act);
      subHead += tsDotHtml(n.color) + '<span>' + esc(n.label) + '</span>';
      if (!multi && n.value)
        subHead += '<button type="button" class="__mc-ts-gpick' + (st.checked ? ' __mc-ts-on' : '') + '" data-act="ts-opt" data-val="' + esc(n.value) + '" data-path="' + esc(path) + '">\u9009\u62e9</button>';
      subHead += '</div>';
      var hint = (multi && n.value && n.exclusive && st.checked && !st.disabled)
        ? '<div class="__mc-ts-hint">\u5df2\u52fe\u9009\u300c' + esc(n.label) + '\u300d\uff0c\u4e0b\u65b9\u5b50\u9879\u5df2\u81ea\u52a8\u5305\u542b\u5e76\u7f6e\u7070\u9632\u6b62\u91cd\u590d\u52fe\u9009</div>'
        : '';
      h += '<div class="__mc-ts-sub" data-path="' + esc(path) + '">'
        + subHead + hint + tsChildrenHtml(n.children, path, depth + 1, n.cols || 4, selSet, idx, multi, flt)
        + '</div>';
    }
    flushLeaves();
    return h;
  }
  function tsBodyHtml(nodes, selSet, idx, multi, flt) {
    var h = '', rootLeaves = [];
    function flushRootLeaves() {
      if (!rootLeaves.length) return;
      h += '<div class="__mc-ts-grid" style="--mc-cols:4">' + rootLeaves.join('') + '</div>';
      rootLeaves = [];
    }
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (!n) continue;
      var path = String(i);
      if (flt && !flt.visible[path]) continue;
      var hasKids = !!(n.children && n.children.length);
      if (!hasKids) {
        if (n.value) rootLeaves.push(tsLeafHtml(n, path, 0, selSet, idx, multi));
        continue;
      }
      flushRootLeaves();
      var st = tsNodeState(n, 0, selSet, idx, multi);
      var col = !!(TS_UI.collapsed[path] && !(flt && flt.expand[path]));
      var showChk = multi && (!!n.value || (n.checkable != null ? !!n.checkable : true));
      var act = n.value ? (n.exclusive ? 'ts-excl' : 'ts-plain') : 'ts-grp';
      var cntTx = '';
      if (multi) {
        if (n.value && n.exclusive && st.checked && !st.disabled) cntTx = '\u5df2\u9009\u672c\u7ec4';
        else if (!n.value && st.mixed) cntTx = st.checked ? '\u5df2\u9009\u672c\u7ec4' : ('\u5df2\u9009 ' + st.selCount);
        else if (n.checkable === false && !n.value) cntTx = '\u5df2\u9009 ' + st.selCount;
        else cntTx = st.selCount + ' / ' + st.totalCount;
      }
      h += '<div class="__mc-ts-grp' + (col ? ' __mc-ts-col' : '') + '" data-path="' + path + '">'
        + '<div class="__mc-ts-ghd" data-path="' + path + '">';
      if (showChk) h += tsChkBtnHtml(path, st, act);
      h += '<button type="button" class="__mc-ts-gtog" data-act="ts-gtog" data-path="' + path + '"'
        + (n.desc ? ' title="' + esc(n.desc) + '"' : '') + '>'
        + tsDotHtml(n.color) + '<span>' + esc(n.label) + '</span>'
        + (cntTx ? '<span class="__mc-ts-gcnt' + ((st.checked || st.indet || st.selCount > 0) && !st.disabled ? ' __mc-ts-gcnt-on' : '') + '">' + cntTx + '</span>' : '')
        + '<span class="__mc-ts-gchev">' + (col ? '\u25b8' : '\u25be') + '</span></button>';
      if (!multi && n.value)
        h += '<button type="button" class="__mc-ts-gpick' + (st.checked ? ' __mc-ts-on' : '') + '" data-act="ts-opt" data-val="' + esc(n.value) + '" data-path="' + path + '">\u9009\u62e9\u672c\u7ec4</button>';
      h += '</div><div class="__mc-ts-gbd">';
      if (multi && n.value && n.exclusive && st.checked && !st.disabled)
        h += '<div class="__mc-ts-hint">\u5df2\u52fe\u9009\u300c' + esc(n.label) + '\u300d\uff0c\u4e0b\u65b9\u5b50\u9879\u5df2\u81ea\u52a8\u5305\u542b\u5e76\u7f6e\u7070\u9632\u6b62\u91cd\u590d\u52fe\u9009</div>';
      h += tsChildrenHtml(n.children, path, 1, n.cols || 4, selSet, idx, multi, flt)
        + '</div></div>';
    }
    flushRootLeaves();
    return h || '<div class="__mc-ts-empty">\u65e0\u5339\u914d\u9879</div>';
  }
  function tsOpen(widget, m, it) {
    var pop = widget.querySelector('.__mc-ts-pop');
    var btn = widget.querySelector('.__mc-ts-btn');
    if (!pop) return;
    TS_UI.key = widget.getAttribute('data-g') + ':' + widget.getAttribute('data-i');
    TS_UI.guid = m.guid;
    TS_UI.itemK = it.k;
    TS_UI.val = String(it.v == null ? '' : it.v);
    TS_UI.dirty = false;
    TS_UI.q = '';
    TS_UI.collapsed = Object.create(null);
    var multi = tsIsMulti(it);
    var searchable = it.searchable !== false;
    var tools = '<div class="__mc-ts-tools">';
    if (searchable)
      tools += '<input type="text" class="__mc-ts-search" data-act="ts-search" placeholder="\u641c\u7d22\u6807\u7b7e\u2026">';
    if (multi)
      tools += '<button type="button" class="__mc-ts-tbtn" data-act="ts-all">\u5168\u9009</button>';
    tools += '<button type="button" class="__mc-ts-tbtn" data-act="ts-clear">\u6e05\u7a7a</button>';
    if (multi)
      tools += '<button type="button" class="__mc-ts-tbtn __mc-ts-done" data-act="ts-done">\u5b8c\u6210</button>';
    tools += '</div>';
    pop.innerHTML = '<div class="__mc-ts-head">' + tools + '<div class="__mc-ts-selbar"></div></div><div class="__mc-ts-body"></div>';
    pop.hidden = false;
    if (btn) btn.classList.add('__mc-ts-open');
    tsRefresh(widget, m, it);
    tsPlace(widget);
  }
  function tsRefresh(widget, m, it) {
    var pop = widget.querySelector('.__mc-ts-pop');
    if (!pop || pop.hidden) return;
    var body = pop.querySelector('.__mc-ts-body');
    var bar = pop.querySelector('.__mc-ts-selbar');
    var scrollTop = body ? body.scrollTop : 0;
    var nodes = tsTreeOf(m, it), idx = tsIndex(nodes), multi = tsIsMulti(it);
    var sel = tsParse(it.v, multi, tsSepOf(it));
    var selSet = tsToSet(multi ? tsNormalize(sel, idx) : sel);
    var flt = tsFilter(nodes, TS_UI.q);
    if (bar) {
      var bh = tsSelBarHtml(sel, idx, multi);
      bar.innerHTML = bh;
      bar.style.display = bh ? '' : 'none';
    }
    if (body) {
      body.innerHTML = tsBodyHtml(nodes, selSet, idx, multi, flt);
      body.scrollTop = scrollTop;
    }
    tsSyncBtn(widget, m, it);
  }
  function tsCommit(widget, m, it, action, payload) {
    var nodes = tsTreeOf(m, it), idx = tsIndex(nodes), multi = tsIsMulti(it), sep = tsSepOf(it);
    var cur = tsParse(it.v, multi, sep);
    var next = tsApplyAction(action, cur, payload, idx, multi);
    var val = tsSerialize(next, idx, sep);
    var changed = val !== String(it.v == null ? '' : it.v);
    it.v = val;
    if (changed) {
      TS_UI.val = val;
      TS_UI.dirty = true;
      sendSet(m, it, val);
      var tr = tsTriggerText(next, idx, it);
      toast('\u5df2\u4fdd\u5b58\uff1a' + m.name + ' \u00b7 ' + it.l + ' = ' + tr.text, it.b);
    }
    if (!multi && (action === 'pick-single' || action === 'clear')) {
      tsSyncBtn(widget, m, it);
      closeAllOvrDd();
    } else {
      tsRefresh(widget, m, it);
    }
  }

  /* ---- mcSpec 3：双参数步进表（pair / pairList）纯逻辑与渲染 ---- */
  var STP_HOLD = { active: false, t1: null, t2: null, win: null, upFn: null };
  function stopStpHold() {
    if (STP_HOLD.t1 != null) { clearTimeout(STP_HOLD.t1); STP_HOLD.t1 = null; }
    if (STP_HOLD.t2 != null) { clearInterval(STP_HOLD.t2); STP_HOLD.t2 = null; }
    if (STP_HOLD.win && STP_HOLD.upFn) {
      try { STP_HOLD.win.removeEventListener('mouseup', STP_HOLD.upFn); } catch (_) {}
    }
    STP_HOLD.win = null; STP_HOLD.upFn = null;
    var was = STP_HOLD.active;
    STP_HOLD.active = false;
    if (was && ST.cfgStale) setTimeout(flushCfgStale, 0);
  }
  function pairStepDecimals(st) {
    if (st == null || isNaN(st)) return 0;
    var s = String(st);
    var ix = s.indexOf('.');
    return ix === -1 ? 0 : Math.min(6, s.length - ix - 1);
  }
  function pairRound(v, dec) {
    if (!dec) return Math.round(v);
    var p = Math.pow(10, dec);
    return Math.round(v * p) / p;
  }
  function pairClampAxis(v, spec) {
    var n = typeof v === 'number' ? v : parseFloat(v);
    if (isNaN(n)) n = (spec && typeof spec.min === 'number') ? spec.min : 0;
    if (spec && typeof spec.min === 'number' && n < spec.min) n = spec.min;
    if (spec && typeof spec.max === 'number' && n > spec.max) n = spec.max;
    if (spec && spec.t === 'float') return pairRound(n, Math.max(pairStepDecimals(spec.st), 3));
    return Math.round(n);
  }
  function pairSanitizeInput(raw, isFloat, allowNeg) {
    var s = String(raw == null ? '' : raw);
    var neg = allowNeg && s.charAt(0) === '-';
    var body = (neg ? s.slice(1) : s).replace(isFloat ? /[^\d.]/g : /[^\d]/g, '');
    if (isFloat) {
      var parts = body.split('.');
      if (parts.length > 2) body = parts[0] + '.' + parts.slice(1).join('');
    }
    return (neg ? '-' : '') + body;
  }
  function pairStepValue(cur, dir, mult, spec, zeroNative) {
    var st = (spec && typeof spec.st === 'number' && spec.st > 0) ? spec.st : (spec && spec.t === 'float' ? 0.1 : 1);
    var dec = spec && spec.t === 'float' ? Math.max(pairStepDecimals(st), 1) : 0;
    var c = typeof cur === 'number' && !isNaN(cur) ? cur : 0;
    var delta = dir * st * (mult || 1);
    var next = (zeroNative && c === 0 && dir > 0 && spec && typeof spec.native === 'number')
      ? (spec.native + delta)
      : (c + delta);
    next = pairRound(next, dec);
    return pairClampAxis(next, spec);
  }
  function pairColMeta(g, isList) {
    var c = (g && g.columns) || {};
    var a0 = (c.axes && c.axes[0]) || {};
    var a1 = (c.axes && c.axes[1]) || {};
    return {
      itemHeader: c.itemHeader || '\u9879\u76ee',
      resultHeader: c.resultHeader || (isList ? '\u751f\u6548 / \u5220\u9664' : '\u751f\u6548 / \u91cd\u7f6e'),
      sep: c.sep || '\u00d7',
      zeroLabel: c.zeroLabel === undefined ? null : c.zeroLabel,
      axes: [
        { header: a0.header || '\u53c2\u6570 1', tag: a0.tag || '1', min: a0.min, max: a0.max, st: a0.st },
        { header: a1.header || '\u53c2\u6570 2', tag: a1.tag || '2', min: a1.min, max: a1.max, st: a1.st }
      ]
    };
  }
  function pairAxisSpec(a, colA) {
    a = a || {}; colA = colA || {};
    return {
      k: a.k || null,
      t: a.t || 'int',
      min: typeof a.min === 'number' ? a.min : (typeof colA.min === 'number' ? colA.min : null),
      max: typeof a.max === 'number' ? a.max : (typeof colA.max === 'number' ? colA.max : null),
      st: typeof a.st === 'number' ? a.st : (typeof colA.st === 'number' ? colA.st : (a.t === 'float' ? 0.1 : 1)),
      tag: a.tag || colA.tag || '',
      native: typeof a.native === 'number' ? a.native : null,
      fixed: typeof a.fixed === 'number' ? a.fixed : null,
      fixedText: a.fixedText || null
    };
  }
  function pairAxisZeroNative(spec, colMeta) {
    if (!spec || spec.fixed != null || spec.native == null) return false;
    if (colMeta && colMeta.zeroLabel === '') return false;
    return spec.min == null || spec.min <= 0;
  }
  function pairEff(axes, colMeta) {
    var s0 = pairAxisSpec(axes && axes[0], colMeta.axes[0]);
    var s1 = pairAxisSpec(axes && axes[1], colMeta.axes[1]);
    var z0 = pairAxisZeroNative(s0, colMeta), z1 = pairAxisZeroNative(s1, colMeta);
    var showEff = z0 || z1;
    if (!showEff) return { showEff: false, custom: false, text: '' };
    var v0 = axes[0] && axes[0].v != null ? +axes[0].v : 0;
    var v1 = axes[1] && axes[1].v != null ? +axes[1].v : 0;
    var custom = (z0 && v0 !== 0) || (z1 && v1 !== 0);
    var zl = (colMeta.zeroLabel != null && colMeta.zeroLabel !== '') ? colMeta.zeroLabel : '\u539f\u751f';
    if (!custom) return { showEff: true, custom: false, text: zl };
    var e0 = s0.fixed != null ? s0.fixed : (z0 && v0 === 0 ? s0.native : v0);
    var e1 = s1.fixed != null ? s1.fixed : (z1 && v1 === 0 ? s1.native : v1);
    return { showEff: true, custom: true, text: fmt(e0) + colMeta.sep + fmt(e1) };
  }
  function pairNativePill(it, colMeta) {
    if (it && it.nativeText) return it.nativeText;
    if (colMeta && colMeta.zeroLabel === '') return '';
    var axes = (it && it.axes) || [];
    if (axes.length !== 2) return '';
    var s0 = pairAxisSpec(axes[0], colMeta.axes[0]), s1 = pairAxisSpec(axes[1], colMeta.axes[1]);
    var b0 = s0.fixed != null ? s0.fixed : s0.native;
    var b1 = s1.fixed != null ? s1.fixed : s1.native;
    if (b0 == null || b1 == null || (s0.native == null && s1.native == null)) return '';
    var zl = (colMeta.zeroLabel != null && colMeta.zeroLabel !== '') ? colMeta.zeroLabel : '\u539f\u751f';
    return zl + ' ' + fmt(b0) + colMeta.sep + fmt(b1);
  }
  function plParse(raw, vSep) {
    var out = [], seen = Object.create(null);
    var sep = vSep || 'x';
    String(raw == null ? '' : raw).split(',').forEach(function (seg) {
      seg = seg.trim();
      if (!seg) return;
      var ix = seg.indexOf(':');
      if (ix <= 0) return;
      var id = seg.substring(0, ix).trim();
      if (!id || seen[id]) return;
      var body = seg.substring(ix + 1).trim();
      var parts = sep === 'x' ? body.split(/x/i) : body.split(sep);
      if (parts.length !== 2) return;
      var v0 = parseFloat(parts[0].trim()), v1 = parseFloat(parts[1].trim());
      if (isNaN(v0) || isNaN(v1)) return;
      seen[id] = true;
      out.push({ id: id, v0: v0, v1: v1 });
    });
    return out;
  }
  function plSerialize(rows, vSep) {
    var sep = vSep || 'x';
    return (rows || []).slice().sort(function (a, b) {
      var na = /^\d+$/.test(a.id), nb = /^\d+$/.test(b.id);
      if (na && nb) return (+a.id) - (+b.id);
      return String(a.id).localeCompare(String(b.id));
    }).map(function (r) {
      return r.id + ':' + fmt(r.v0) + sep + fmt(r.v1);
    }).join(',');
  }
  function plEntryOf(it, id) {
    var list = (it && it.entries) || [];
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }
  function plAxisSpec(colA, it, nativeVal) {
    var min = typeof colA.min === 'number' ? colA.min : (typeof it.min === 'number' ? it.min : 0);
    var max = typeof colA.max === 'number' ? colA.max : (typeof it.max === 'number' ? it.max : null);
    var st = typeof colA.st === 'number' ? colA.st : (typeof it.st === 'number' ? it.st : 1);
    var isF = st % 1 !== 0;
    return { t: isF ? 'float' : 'int', min: min, max: max, st: st, tag: colA.tag || '', native: typeof nativeVal === 'number' ? nativeVal : null };
  }
  function plEntryEff(row, entry, colMeta, it) {
    var hasN = !!(entry && entry.native && entry.native.length === 2);
    var s0 = plAxisSpec(colMeta.axes[0], it, hasN ? entry.native[0] : null);
    var s1 = plAxisSpec(colMeta.axes[1], it, hasN ? entry.native[1] : null);
    var z0 = colMeta.zeroLabel !== '' && (s0.min == null || s0.min <= 0);
    var z1 = colMeta.zeroLabel !== '' && (s1.min == null || s1.min <= 0);
    var zl = (colMeta.zeroLabel != null && colMeta.zeroLabel !== '') ? colMeta.zeroLabel : '\u539f\u751f';
    if (z0 && z1 && row.v0 === 0 && row.v1 === 0) return { custom: false, text: zl };
    var e0 = (z0 && row.v0 === 0 && hasN) ? entry.native[0] : row.v0;
    var e1 = (z1 && row.v1 === 0 && hasN) ? entry.native[1] : row.v1;
    return { custom: true, text: fmt(e0) + colMeta.sep + fmt(e1) };
  }
  window.__mcPair = {
    stepDecimals: pairStepDecimals, clampAxis: pairClampAxis, sanitizeInput: pairSanitizeInput,
    stepValue: pairStepValue, pairEff: pairEff, pairNativePill: pairNativePill,
    plParse: plParse, plSerialize: plSerialize, plEntryEff: plEntryEff
  };

  function pairHeadHtml(colMeta, showEff, hidden) {
    return '<div class="__mc-dim-head' + (showEff ? '' : ' __mc-dim-noeff') + '"' + (hidden ? ' style="display:none"' : '') + '>'
      + '<span>' + esc(colMeta.itemHeader) + '</span>'
      + '<span class="__mc-dim-hc">' + esc(colMeta.axes[0].header) + '</span>'
      + '<span></span>'
      + '<span class="__mc-dim-hc">' + esc(colMeta.axes[1].header) + '</span>'
      + (showEff ? '<span class="__mc-dim-hr">' + esc(colMeta.resultHeader) + '</span>' : '')
      + '</div>';
  }
  function pairStepperHtml(val, spec, zeroNative, attrs) {
    var v = val == null ? 0 : +val;
    var custom = zeroNative && v !== 0;
    var cls = '__mc-stp' + (custom ? ' __mc-stp-on' : (zeroNative ? '' : ' __mc-stp-plain'));
    var tip = (spec.tag ? spec.tag + ' ' : '')
      + (spec.native != null ? '\u539f\u751f ' + fmt(spec.native) + '\uff1b' : '')
      + (zeroNative ? '0 = \u539f\u751f\uff1b' : '')
      + (spec.max != null ? '\u4e0a\u9650 ' + fmt(spec.max) + '\uff1b' : '')
      + '\u652f\u6301\u957f\u6309 / \u6eda\u8f6e / \u2191\u2193 / \u76f4\u63a5\u8f93\u5165';
    return '<div class="' + cls + '" data-zn="' + (zeroNative ? '1' : '0') + '">'
      + (spec.tag ? '<span class="__mc-stp-tag">' + esc(spec.tag) + '</span>' : '')
      + '<button type="button" class="__mc-stp-btn" data-act="stp-dec"' + attrs + ' aria-label="\u51cf\u5c11" title="\u51cf\u5c11\uff08\u957f\u6309\u8fde\u51cf\uff09">\u2212</button>'
      + '<input type="text" class="__mc-stp-in" inputmode="' + (spec.t === 'float' ? 'decimal' : 'numeric') + '" value="' + esc(fmt(v)) + '"' + attrs + ' title="' + esc(tip) + '">'
      + '<button type="button" class="__mc-stp-btn" data-act="stp-inc"' + attrs + ' aria-label="\u589e\u52a0" title="\u589e\u52a0\uff08\u957f\u6309\u8fde\u589e\uff09">+</button>'
      + '</div>';
  }
  function pairEffInnerHtml(eff, gi, ii) {
    if (!eff.custom) return '<span class="__mc-eff-val">' + esc(eff.text) + '</span>';
    return '<span class="__mc-eff-val __mc-eff-on">' + esc(eff.text) + '</span>'
      + '<button type="button" class="__mc-icbtn" data-act="pair-reset" data-g="' + gi + '" data-i="' + ii + '" title="\u6062\u590d\u539f\u751f\uff08\u5f52\u96f6\uff09" aria-label="\u6062\u590d\u539f\u751f">' + icSvg('rotate') + '</button>';
  }
  function pairRowHtml(m, g, it, gi, ii, grpBadge, showEff) {
    var colMeta = pairColMeta(g, false);
    var axes = it.axes || [];
    if (axes.length !== 2) return '';
    var s0 = pairAxisSpec(axes[0], colMeta.axes[0]), s1 = pairAxisSpec(axes[1], colMeta.axes[1]);
    var z0 = pairAxisZeroNative(s0, colMeta), z1 = pairAxisZeroNative(s1, colMeta);
    var pill = pairNativePill(it, colMeta);
    var eff = pairEff(axes, colMeta);
    var diffB = (grpBadge && it.b && it.b !== grpBadge) ? badgeOf(it.b) : null;
    var c0 = s0.fixed != null
      ? '<div class="__mc-stp-lock">' + icSvg('lock') + '<span>' + esc(s0.fixedText || ('\u6052\u5b9a ' + fmt(s0.fixed))) + '</span></div>'
      : pairStepperHtml(axes[0].v, s0, z0, ' data-kind="pair" data-g="' + gi + '" data-i="' + ii + '" data-ax="0"');
    var c1 = s1.fixed != null
      ? '<div class="__mc-stp-lock">' + icSvg('lock') + '<span>' + esc(s1.fixedText || ('\u6052\u5b9a ' + fmt(s1.fixed))) + '</span></div>'
      : pairStepperHtml(axes[1].v, s1, z1, ' data-kind="pair" data-g="' + gi + '" data-i="' + ii + '" data-ax="1"');
    return '<div class="__mc-dim-row' + (showEff ? '' : ' __mc-dim-noeff') + (it.highlight ? ' __mc-dim-hi' : '') + (m.missing ? ' __mc-missing' : '') + '" data-pair-row="' + gi + ':' + ii + '">'
      + '<div class="__mc-dim-info"><div class="__mc-dim-top"><span class="__mc-dim-nm">' + esc(it.l) + '</span>'
      + (pill ? '<span class="__mc-native-pill">' + esc(pill) + '</span>' : '')
      + (diffB ? '<span class="__mc-dim-btag ' + diffB.cls + '">' + icSvg(diffB.ic) + esc(diffB.t) + '</span>' : '')
      + '</div>' + (it.note ? '<div class="__mc-dim-note">' + esc(it.note) + '</div>' : '') + '</div>'
      + c0 + '<span class="__mc-dim-sep">' + esc(colMeta.sep) + '</span>' + c1
      + (showEff ? '<div class="__mc-eff">' + pairEffInnerHtml(eff, gi, ii) + '</div>' : '')
      + '</div>';
  }
  function plRowHtml(m, g, it, gi, ii, row, colMeta) {
    var entry = plEntryOf(it, row.id);
    var name = entry ? entry.name : ('#' + row.id);
    var hasN = !!(entry && entry.native && entry.native.length === 2);
    var s0 = plAxisSpec(colMeta.axes[0], it, hasN ? entry.native[0] : null);
    var s1 = plAxisSpec(colMeta.axes[1], it, hasN ? entry.native[1] : null);
    var z0 = colMeta.zeroLabel !== '' && (s0.min == null || s0.min <= 0);
    var z1 = colMeta.zeroLabel !== '' && (s1.min == null || s1.min <= 0);
    var zl = (colMeta.zeroLabel != null && colMeta.zeroLabel !== '') ? colMeta.zeroLabel : '\u539f\u751f';
    var pill = hasN ? (zl + ' ' + fmt(entry.native[0]) + colMeta.sep + fmt(entry.native[1])) : '';
    var eff = plEntryEff(row, entry, colMeta, it);
    var baseAttrs = ' data-kind="pl" data-g="' + gi + '" data-i="' + ii + '" data-id="' + esc(row.id) + '"';
    return '<div class="__mc-dim-row' + (m.missing ? ' __mc-missing' : '') + '" data-pl-row="' + gi + ':' + ii + ':' + esc(row.id) + '">'
      + '<div class="__mc-dim-info"><div class="__mc-dim-top"><span class="__mc-dim-nm">' + esc(name) + '</span>'
      + (pill ? '<span class="__mc-native-pill">' + esc(pill) + '</span>' : '')
      + '</div>' + (entry && entry.note ? '<div class="__mc-dim-note">' + esc(entry.note) + '</div>' : '') + '</div>'
      + pairStepperHtml(row.v0, s0, z0, baseAttrs + ' data-ax="0"')
      + '<span class="__mc-dim-sep">' + esc(colMeta.sep) + '</span>'
      + pairStepperHtml(row.v1, s1, z1, baseAttrs + ' data-ax="1"')
      + '<div class="__mc-eff"><span class="__mc-eff-val' + (eff.custom ? ' __mc-eff-on' : '') + '">' + esc(eff.text) + '</span>'
      + '<button type="button" class="__mc-icbtn __mc-icbtn-del" data-act="pl-del" data-g="' + gi + '" data-i="' + ii + '" data-id="' + esc(row.id) + '" title="\u5220\u9664\u5373\u6062\u590d\u539f\u751f" aria-label="\u5220\u9664">' + icSvg('x') + '</button></div>'
      + '</div>';
  }
  function pairListHtml(m, g, it, gi, ii) {
    var colMeta = pairColMeta(g, true);
    var rows = plParse(it.v, it.valueSep);
    var h = '<div class="__mc-pl-wrap" data-g="' + gi + '" data-i="' + ii + '">'
      + pairHeadHtml(colMeta, true, rows.length === 0);
    if (!rows.length) {
      h += '<div class="__mc-pl-empty">' + esc(it.emptyText || '\u6682\u65e0\u81ea\u5b9a\u4e49\u6761\u76ee\u3002\u70b9\u51fb\u4e0b\u65b9\u4e0b\u62c9\u6846\u9009\u62e9\u8981\u8c03\u6574\u7684\u9879\u76ee\uff0c\u6dfb\u52a0\u540e\u53ef\u5728\u540c\u4e00\u884c\u76f4\u63a5\u8c03\u6574\u3002') + '</div>';
    } else {
      for (var r = 0; r < rows.length; r++) h += plRowHtml(m, g, it, gi, ii, rows[r], colMeta);
    }
    h += '<div class="__mc-pl-foot' + (m.missing ? ' __mc-missing' : '') + '">'
      + '<div class="__mc-pl-dd" data-g="' + gi + '" data-i="' + ii + '">'
      + '<button type="button" class="__mc-ovr-dd-btn __mc-ovr-dd-ph" data-act="pl-dd-toggle">'
      + esc(it.placeholder || '\u9009\u62e9\u9879\u76ee\u6dfb\u52a0\u2026') + '<span class="__mc-ovr-dd-caret">\u25be</span></button>'
      + '<div class="__mc-pl-pop" hidden></div>'
      + '</div>'
      + (it.note ? '<span class="__mc-pl-hint">' + esc(it.note) + '</span>' : '')
      + '</div></div>';
    return h;
  }
  function plDdShow(widget, m, g, it) {
    var pop = widget.querySelector('.__mc-pl-pop');
    if (!pop) return;
    var entries = (it && it.entries) || [];
    var colMeta = pairColMeta(g, true);
    var zl = (colMeta.zeroLabel != null && colMeta.zeroLabel !== '') ? colMeta.zeroLabel : '\u539f\u751f';
    var have = Object.create(null);
    plParse(it ? it.v : '', it && it.valueSep).forEach(function (r) { have[r.id] = true; });
    var h = '';
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (!e || have[String(e.id)]) continue;
      var nv = (e.native && e.native.length === 2) ? (zl + ' ' + fmt(e.native[0]) + colMeta.sep + fmt(e.native[1])) : '';
      h += '<button type="button" class="__mc-pl-opt" data-act="pl-dd-opt" data-id="' + esc(e.id) + '">'
        + '<span class="__mc-pl-opt-nm">' + esc(e.name) + '</span>'
        + (nv ? '<span class="__mc-pl-opt-nv">' + esc(nv) + '</span>' : '')
        + '</button>';
    }
    pop.innerHTML = h || ('<div class="__mc-pl-empty" style="padding:8px 10px">'
      + (entries.length ? '\u5168\u90e8 ' + entries.length + ' \u9879\u5df2\u5728\u5217' : '\u5019\u9009\u76ee\u5f55\u4e3a\u7a7a') + '</div>');
    pop.hidden = false;
    ovrDdPlace(widget);
  }
  function sendAxisSet(m, axisKey, value) {
    var r = routeOf(axisKey);
    window.__mcOutbox.push({ type: 'MC_SET', guid: m.guid, section: r[0], key: axisKey, value: value });
  }
  function syncStepperBox(stpEl, val) {
    if (!stpEl) return;
    var zn = stpEl.getAttribute('data-zn') === '1';
    stpEl.classList.toggle('__mc-stp-on', zn && +val !== 0);
  }
  function applyStepperChange(el, nextVal, fromInput) {
    var m = curMod(); if (!m) return;
    var kind = el.getAttribute('data-kind');
    var gi = +el.getAttribute('data-g'), ii = +el.getAttribute('data-i'), ax = +el.getAttribute('data-ax');
    var g = m.groups[gi], it = itemOf(m, gi, ii);
    if (!g || !it) return;
    var rowEl = el.closest('.__mc-dim-row');
    var stpEl = el.closest('.__mc-stp');
    var inp = stpEl ? stpEl.querySelector('.__mc-stp-in') : null;
    if (kind === 'pair') {
      var colMeta = pairColMeta(g, false);
      var a = it.axes && it.axes[ax];
      if (!a || a.fixed != null || m.missing) return;
      var spec = pairAxisSpec(a, colMeta.axes[ax]);
      var nv = pairClampAxis(nextVal, spec);
      var changed = +a.v !== nv;
      a.v = nv;
      if (inp && !fromInput) inp.value = fmt(nv);
      syncStepperBox(stpEl, nv);
      if (rowEl) {
        var effEl = rowEl.querySelector('.__mc-eff');
        if (effEl) effEl.innerHTML = pairEffInnerHtml(pairEff(it.axes, colMeta), gi, ii);
      }
      if (changed) {
        throttleSend('p' + gi + '_' + ii + '_' + ax, function () { sendAxisSet(m, a.k, a.v); });
        toast('\u5df2\u4fdd\u5b58\uff1a' + m.name + ' \u00b7 ' + it.l + (spec.tag ? '\uff08' + spec.tag + '\uff09' : '') + ' = ' + fmt(nv), it.b);
      }
      return;
    }
    if (kind === 'pl') {
      if (m.missing) return;
      var id = el.getAttribute('data-id');
      var colMeta2 = pairColMeta(g, true);
      var rows = plParse(it.v, it.valueSep);
      var row = null;
      for (var r = 0; r < rows.length; r++) if (rows[r].id === id) { row = rows[r]; break; }
      if (!row) return;
      var entry = plEntryOf(it, id);
      var hasN = !!(entry && entry.native && entry.native.length === 2);
      var spec2 = plAxisSpec(colMeta2.axes[ax], it, hasN ? entry.native[ax] : null);
      var nv2 = pairClampAxis(nextVal, spec2);
      var prev2 = ax === 0 ? row.v0 : row.v1;
      var changed2 = +prev2 !== nv2;
      if (ax === 0) row.v0 = nv2; else row.v1 = nv2;
      if (changed2) it.v = plSerialize(rows, it.valueSep);
      if (inp && !fromInput) inp.value = fmt(nv2);
      syncStepperBox(stpEl, nv2);
      if (rowEl) {
        var effVal = rowEl.querySelector('.__mc-eff-val');
        if (effVal) {
          var eff2 = plEntryEff(row, entry, colMeta2, it);
          effVal.textContent = eff2.text;
          effVal.classList.toggle('__mc-eff-on', eff2.custom);
        }
      }
      if (changed2) {
        throttleSend('pl' + gi + '_' + ii + '_' + id, function () { sendSet(m, it, it.v); });
        toast('\u5df2\u4fdd\u5b58\uff1a' + m.name + ' \u00b7 ' + (entry ? entry.name : '#' + id) + (spec2.tag ? '\uff08' + spec2.tag + '\uff09' : '') + ' = ' + fmt(nv2), it.b);
      }
    }
  }
  function stepStepperEl(el, dir, mult) {
    var m = curMod(); if (!m) return;
    var kind = el.getAttribute('data-kind');
    var gi = +el.getAttribute('data-g'), ii = +el.getAttribute('data-i'), ax = +el.getAttribute('data-ax');
    var g = m.groups[gi], it = itemOf(m, gi, ii);
    if (!g || !it) return;
    var stpEl = el.closest('.__mc-stp');
    var zn = !!(stpEl && stpEl.getAttribute('data-zn') === '1');
    if (kind === 'pair') {
      var colMeta = pairColMeta(g, false);
      var a = it.axes && it.axes[ax];
      if (!a || a.fixed != null) return;
      var spec = pairAxisSpec(a, colMeta.axes[ax]);
      applyStepperChange(el, pairStepValue(a.v, dir, mult, spec, zn), false);
    } else if (kind === 'pl') {
      var id = el.getAttribute('data-id');
      var colMeta2 = pairColMeta(g, true);
      var rows = plParse(it.v, it.valueSep), row = null;
      for (var r = 0; r < rows.length; r++) if (rows[r].id === id) { row = rows[r]; break; }
      if (!row) return;
      var entry = plEntryOf(it, id);
      var hasN = !!(entry && entry.native && entry.native.length === 2);
      var spec2 = plAxisSpec(colMeta2.axes[ax], it, hasN ? entry.native[ax] : null);
      applyStepperChange(el, pairStepValue(ax === 0 ? row.v0 : row.v1, dir, mult, spec2, zn), false);
    }
  }

  /* ================= v2 任务 10：卸载动作区 + 确认弹窗（原型 delHtml 照抄） ================= */

  /* 维护动作区（原型 detailHtml 的"维护动作"行，视觉同 .mc-grp 段）：kv 布局 + danger"卸载…"钮。
   * 停用/启用=左列开关（v1 已在），此处只承载卸载入口。**独立 __mc-maint 类不挂 __mc-grp**：
   * .__mc-grp 在回归夹具里语义="Meta 配置组（+ovr/bagOvr 扩展块）"，动作区不是配置组——
   * 类名隔离使夹具组数断言零改动（先例：ovr/bagOvr 需夹具 +1 同步，本区不走该路）。 */
  /* v3 维护区（详情页底部）：更新/安装按钮按仓库态出现；卸载常驻（未安装不显示）。
   * 按钮不进左侧列表——更新入口只有列表行内图标与此处（spec §5.3/D2）。 */
  function maintHtml(m) {
    var tp = isTpMod(m);
    var r = tp ? null : repoRowOfGuid(m.guid);
    var h = '<div class="__mc-maint"><div class="__mc-card-hd"><h3>\u7ef4\u62a4\u4e0e\u7ba1\u7406</h3></div><div class="__mc-maint-grid">';
    if (isWsMod(m)) {
      if (r && r.pending) {
        h += '<span class="__mc-maint-note" style="color:var(--mc-amber)">\u5f85\u751f\u6548 \u00b7 \u91cd\u542f\u6e38\u620f\u540e\u5e94\u7528</span>';
      } else if (m.missing) {
        h += '<span class="__mc-maint-note">\u63a8\u8350\u4f7f\u7528 Steam \u521b\u610f\u5de5\u574a\u81ea\u52a8\u66f4\u65b0\uff1b\u65e0\u5de5\u574a\u7f51\u7edc\u65f6\u53ef\u7528\u672c\u5730\u5b89\u88c5\u515c\u5e95\u3002</span>'
          + '<button type="button" class="__mc-btn __mc-btn-mini" data-act="ws-inst" data-guid="' + esc(m.guid) + '">' + icSvg('down') + '\u672c\u5730\u5b89\u88c5\uff08\u515c\u5e95\uff09\u2026</button>';
        if (m.workshopItem)
          h += '<button type="button" class="__mc-btn __mc-btn-ws __mc-btn-mini" data-act="open-steam" data-ws="' + esc(m.workshopItem) + '">' + icSvg('ext') + '\u524d\u5f80\u521b\u610f\u5de5\u574a\u8ba2\u9605</button>';
      } else if (m.wsSource === 'workshop') {
        h += '<span class="__mc-maint-note">\u7531 Steam \u521b\u610f\u5de5\u574a\u6258\u7ba1\uff0c\u9000\u8ba2\u8bf7\u5728 Steam \u5de5\u574a\u9875\u9762\u64cd\u4f5c\u3002</span>';
        if (m.workshopItem)
          h += '<button type="button" class="__mc-btn __mc-btn-ws-soft __mc-btn-mini" data-act="open-steam" data-ws="' + esc(m.workshopItem) + '">' + icSvg('ext') + '\u5728 Steam \u4e2d\u7ba1\u7406 / \u9000\u8ba2</button>';
      } else if (m.standby) {
        h += '<span class="__mc-maint-note">\u5df2\u5b89\u88c5\u672c\u5730\u526f\u672c\uff0c\u4e0b\u6b21\u542f\u52a8\u6e38\u620f\u540e\u81ea\u52a8\u52a0\u8f7d\u3002</span>';
      } else {
        h += '<span class="__mc-maint-note">'
          + (m.wsSource === 'external'
            ? '\u5916\u90e8\u76ee\u5f55 Mod\uff08\u8bf7\u5728\u6e38\u620f\u4e3b\u83dc\u5355\u300cMod \u7ba1\u7406\u300d\u67e5\u770b\u6765\u6e90\uff09'
            : '\u672c\u5730\u76ee\u5f55\uff1a<code>Mods\\' + esc(m.folder || '') + '\\</code>\uff08\u4fee\u6539\u4e0e\u5378\u8f7d\u91cd\u542f\u751f\u6548\uff09')
          + '</span>';
        if (r && r.status === 'update' && r.remote != null)
          h += '<button type="button" class="__mc-btn __mc-btn-pri __mc-btn-mini" data-ract="upd" data-repo="' + esc(r.repoKey) + '">' + icSvg('up') + '\u66f4\u65b0\u5230 v' + esc(r.remote) + '</button>';
        if (m.wsSource === 'local')
          h += '<button type="button" class="__mc-btn __mc-btn-danger __mc-btn-mini" data-act="uninst" data-guid="' + esc(m.guid) + '">' + icSvg('trash') + '\u5378\u8f7d\u672c\u5730\u526f\u672c\u2026</button>';
      }
      return h + '</div></div>';
    }
    var note = m.standby
      ? '\u5df2\u5b89\u88c5\uff0c\u4e0b\u6b21\u542f\u52a8\u52a0\u8f7d\u3002\u91cd\u542f\u540e\u4ecd\u4e0d\u51fa\u73b0\uff0c\u8bf4\u660e\u5b83\u6ca1\u52a0\u8f7d\u6210\u529f\uff08\u89c1\u9519\u8bef\u65e5\u5fd7\uff09\u3002'
      : (r && r.pending
        ? '\u5f85\u751f\u6548 \u00b7 \u91cd\u542f\u6e38\u620f\u540e\u5e94\u7528'
        : (tp ? '\u7b2c\u4e09\u65b9 BepInEx \u63d2\u4ef6\uff08\u542f\u505c\u4e0e\u5378\u8f7d\u91cd\u542f\u540e\u751f\u6548\uff09' : '\u5957\u4ef6 BepInEx \u63d2\u4ef6\uff08\u652f\u6301\u7248\u672c\u5207\u6362\u4e0e\u5728\u7ebf\u66f4\u65b0\uff09'));
    h += '<span class="__mc-maint-note"' + (r && r.pending ? ' style="color:var(--mc-amber)"' : '') + '>' + note + '</span>';
    if (r && !r.pending && m.missing && r.remote != null) {
      h += '<button type="button" class="__mc-btn __mc-btn-blue __mc-btn-mini" data-ract="upd" data-repo="' + esc(r.repoKey) + '">'
        + icSvg('down') + '\u5b89\u88c5 v' + esc(r.remote) + '</button>';
    } else if (r && !r.pending && !m.missing && !m.disabled && !m.standby && r.status === 'update' && r.remote != null) {
      h += '<button type="button" class="__mc-btn __mc-btn-pri __mc-btn-mini" data-ract="upd" data-repo="' + esc(r.repoKey) + '">'
        + icSvg('up') + '\u66f4\u65b0\u5230 v' + esc(r.remote) + '</button>';
    }
    if (m.disabled) {
      h += '<button type="button" class="__mc-btn __mc-btn-pri __mc-btn-mini" data-act="enable" data-guid="' + esc(m.guid) + '">\u542f\u7528</button>';
    }
    if (!m.missing && !m.standby) {
      h += '<button type="button" class="__mc-btn __mc-btn-danger __mc-btn-mini" data-act="uninst" data-guid="' + esc(m.guid) + '">' + icSvg('trash') + '\u5378\u8f7d\u2026</button>';
    }
    return h + '</div></div>';
  }

  function uninstModalHtml(d) {
    var h = '<h3>' + chipHtml('red', icSvg('trash')) + '\u5378\u8f7d \u00b7 ' + esc(d.name) + '</h3>'
      + '<div class="__mc-m-sub">\u5c06\u5220\u9664\u4ee5\u4e0b\u5185\u5bb9\uff0c\u91cd\u542f\u6e38\u620f\u540e\u6267\u884c\u3002\u5b58\u6863\u548c\u5176\u4ed6 mod \u4e0d\u53d7\u5f71\u54cd\u3002</div>'
      + '<div class="__mc-files">';
    var fs = d.files || [];
    for (var i = 0; i < fs.length; i++)
      h += '<div class="__mc-file-del">' + (d.ws ? esc(String(fs[i])) : 'BepInEx\\' + esc(String(fs[i]).replace(/\//g, '\\'))) + '</div>';
    if (!d.ws) h += '<div class="__mc-file-del">\u505c\u7528 / \u6392\u5e8f\u8bb0\u5f55\uff08\u5982\u6709\uff09</div>';
    h += '</div>';
    if (d.note) h += '<div class="__mc-m-sec"><div class="__mc-m-txt" style="font-size:11.5px;color:var(--mc-tx-3)">' + esc(d.note) + '</div></div>';
    h += '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u53d6\u6d88</button>'
      + '<button type="button" class="__mc-btn __mc-btn-danger" data-mact="douninst" data-guid="' + esc(d.guid) + '">' + icSvg('trash') + '\u786e\u8ba4\u5378\u8f7d</button></div>';
    return h;
  }

  /* 明细等待壳（MC_UNINST → MC_UNINST_DATA 一拍 drain 周期内的占位） */
  function uninstLoadingHtml(name) {
    return '<h3>' + chipHtml('red', icSvg('warn')) + '\u5378\u8f7d \u00b7 ' + esc(name || '') + '</h3>'
      + '<div class="__mc-m-sub">\u6b63\u5728\u8bfb\u53d6\u5378\u8f7d\u660e\u7ec6\u2026</div>'
      + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u53d6\u6d88</button></div>';
  }

  function uninstNameOf(guid) {
    var m = findMod(guid);
    return m ? m.name : (guid || '');
  }

  function clearUninstTimer() {
    if (uninstTimer != null) { clearTimeout(uninstTimer); uninstTimer = null; }
  }

  /* "卸载…"点击：占位弹窗 + MC_UNINST 入信箱 + 5s 超时兜底（C# 拒绝路径回 MC_TOAST，超时
   * 只处理消息丢失场景）。结果一律等 C# 回推（MC_UNINST_DATA 渲染真明细 / MC_TOAST 报错），
   * 面板不做乐观 toast。 */
  function openUninstModal(guid) {
    ST.uninstGuid = guid;
    openModal(uninstLoadingHtml(uninstNameOf(guid)));
    window.__mcOutbox.push({ type: 'MC_UNINST', guid: guid });
    clearUninstTimer();
    uninstTimer = setTimeout(function () {
      uninstTimer = null;
      if (ST.uninstGuid !== guid) return;
      ST.uninstGuid = null;
      if (modalOpen() && S.mdl) setModal('<h3>' + chipHtml('red', icSvg('warn')) + '\u5378\u8f7d \u00b7 ' + esc(uninstNameOf(guid)) + '</h3>'
        + '<div class="__mc-m-sub">\u660e\u7ec6\u8bfb\u53d6\u8d85\u65f6\uff08C# \u672a\u56de\u5305\uff0c\u8be6\u89c1 LogOutput\uff09\u3002</div>'
        + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u5173\u95ed</button></div>');
    }, 5000);
  }

  /* MC_UNINST_DATA 到达：占位壳换真明细 + 挂"确认卸载"钮（关弹窗并发 MC_UNINST_DO——
   * 结果 toast/快照由 C# 回推，底条"卸载 X"随快照出现）。 */
  function onUninstData(ev) {
    if (ST.uninstGuid == null || ev.guid !== ST.uninstGuid) return; // 非当前请求（陈旧包）
    ST.uninstGuid = null;
    clearUninstTimer();
    if (!modalOpen() || !S.mdl) return; // 用户已关弹窗：只清状态
    setModal(uninstModalHtml(ev));
    var go = S.mdl.querySelector('[data-mact="douninst"]');
    if (!go) return;
    go.addEventListener('click', function (e) {
      e.stopPropagation();
      window.__mcOutbox.push({ type: 'MC_UNINST_DO', guid: ev.guid });
      closeModal();
    });
  }

  /* ================= v2 任务 8：主区仓库视图 ================= */

  function repoRowOf(key) {
    var d = ST.repoData;
    if (!d || !d.rows || !key) return null;
    for (var i = 0; i < d.rows.length; i++)
      if (d.rows[i].repoKey === key) return d.rows[i];
    return null;
  }
  function repoRowOfGuid(guid) {
    var d = ST.repoData;
    if (!d || !d.rows || !guid) return null;
    for (var i = 0; i < d.rows.length; i++)
      if (d.rows[i].guid === guid) return d.rows[i];
    return null;
  }

  function dlStageText(st, pct) {
    if (st === 'down') return '\u6b63\u5728\u4e0b\u8f7d\u2026 ' + (pct || 0) + '%';
    if (st === 'check') return '\u6821\u9a8c\u4e2d\u2026';
    if (st === 'unzip') return '\u89e3\u5305\u4e2d\u2026';
    if (st === 'write') return '\u5199\u5165\u5f85\u751f\u6548\u2026';
    return '\u5904\u7406\u4e2d\u2026';
  }

  /* v3：仓库视图渲染（repoViewHtml/repoRowHtml）随独立仓库页退役——行内图标与详情「维护」
   * 区按钮共用 openRepoModal 确认链。 */

  /* ================= 使用说明（v2.0.9）：详情页「使用说明」按钮 → 弹窗 =================
   * USAGE 按 guid 映射（面板九套件 mod + 本面板）；文案以各仓源码扫描为基线（2026-11-08
   * 四路子智能体实证，含与 README 的出入修正），后续改文案只动本表。
   * tp 第三方无说明不显示按钮（usageBtnHtml 返回 ''）；纯前端静态内容，不占用快照协议、
   * 不向 C# 发消息（openModal 直开，ESC/点底/关闭钮随通用弹窗收口）。
   * 结构：i=一句话简介；secs=[{h:段名,ls:[要点]}]——复用 .__mc-modal 弹窗与
   * .__mc-m-sec/.__mc-m-h/.__mc-m-txt 段式，编号列表与冲突弹窗 tips 同款。 */
  var USAGE = {
    /* mcSpec 2 阶段 3：九套件条目已随各 mod 清单内嵌迁移（快照 mod.usage）；套件名单任务 10
     * 面板自身页退役后本表清空（原唯一静态条目是 __self 的使用说明） */
  };
  /* 标题行右侧「使用说明」按钮（无说明的 mod 不渲染；button 天然进 clickThrough 白名单） */
  /* mcSpec 2：使用说明双源——快照 mod.usage（清单内嵌）优先，USAGE 静态表兜底（迁移过渡，
   * 套件名单任务 10 后表已空）；两者皆无 = 按钮不渲染（现状同形）。 */
  function usageOf(guid, m) {
    if (m && m.usage) return m.usage;
    return USAGE[guid] || null;
  }
  function usageBtnHtml(guid, m) {
    if (!usageOf(guid, m)) return '';
    return '<button type="button" class="__mc-btn __mc-btn-mini" data-act="usage" data-guid="' + esc(guid) + '">' + icSvg('book') + '\u4f7f\u7528\u8bf4\u660e</button>';
  }
  /* 弹窗：标题 + 一句话简介（m-sub）+ 分段要点（m-h 段名 + m-txt 编号行） */
  function usageModalHtml(name, u) {
    var h = '<h3>\u4f7f\u7528\u8bf4\u660e \u00b7 ' + esc(name) + '</h3>'
      + '<div class="__mc-m-sub">' + esc(u.i) + '</div>';
    for (var si = 0; si < u.secs.length; si++) {
      var sec = u.secs[si];
      h += '<div class="__mc-m-sec"><div class="__mc-m-h">' + esc(sec.h) + '</div><div class="__mc-m-txt">';
      for (var li = 0; li < sec.ls.length; li++)
        h += (li > 0 ? '<br>' : '') + (li + 1) + '. ' + esc(sec.ls[li]);
      h += '</div></div>';
    }
    h += '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u5173\u95ed</button></div>';
    return h;
  }
  /* 按钮点击（wireCfg data-act=usage 分支调用）：名字运行时取
   * （mod=findMod；陈旧 guid 兜底显示原串），静态内容直接开弹窗。 */
  function openUsageModal(guid) {
    var u = usageOf(guid, findMod(guid));
    if (!u) return;
    var name = (findMod(guid) || {}).name || guid;
    openModal(usageModalHtml(name, u), '__mc-modal-wide');
  }




  /* v2.0.6：详情页标题行版本号（名 + 英文标识右侧，等宽灰字）；未安装/读不到不显示 */
  function verHtml(v) { return v ? '<span class="__mc-v">v' + esc(v) + '</span>' : ''; }

  /* 版本状态标识——只读形态（v2.5.0）：紧跟版本号的纯文字“· release / · preview”，不可点。头部可点的那个是
   * build() 里常驻的 span，同一套 .__mc-stage 样式。 */
  function stageHtml(stage) {
    var pv = stage === 'preview';
    return '<span class="__mc-stage __mc-stage-ro' + (pv ? ' __mc-stage-preview' : '') + '">'
      + '<span class="__mc-stage-sep">\u00b7</span><span class="__mc-stage-lb">' + (pv ? 'preview' : 'release') + '</span></span>';
  }

  function sourcePillHtml(m) {
    if (isWsMod(m)) {
      if (m.missing) return '<span class="__mc-src-pill">\u672a\u5b89\u88c5 \u00b7 \u53ef\u4ece\u5de5\u574a\u8ba2\u9605</span>';
      if (m.wsSource === 'workshop') return '<span class="__mc-src-pill __mc-src-ws">Steam \u521b\u610f\u5de5\u574a\u8ba2\u9605</span>';
      if (m.wsSource === 'external') return '<span class="__mc-src-pill">\u5916\u90e8\u76ee\u5f55 Mod</span>';
      return '<span class="__mc-src-pill __mc-src-local">\u672c\u5730 Mods\\' + esc(m.folder || '') + '</span>';
    }
    return '<span class="__mc-src-pill">' + (isTpMod(m) ? '\u7b2c\u4e09\u65b9 BepInEx \u63d2\u4ef6' : 'BepInEx \u63d2\u4ef6') + '</span>';
  }

  function verChipHtml(m) {
    var v = m && m.ver;
    if (!v) return '';
    var allowPick = m.guid !== SELF_GUID && !isTpMod(m) && !(isWsMod(m) && m.wsSource === 'workshop');
    var r = allowPick ? repoRowOfGuid(m.guid) : null;
    var html = r ? '<button type="button" class="__mc-v __mc-vsel" data-act="ver" data-guid="' + esc(m.guid)
      + '" title="\u9009\u62e9\u7248\u672c">v' + esc(v) + '<span class="__mc-vcaret">\u25be</span></button>' : verHtml(v);
    var st = (m.verStage === 'preview' || m.verStage === 'release') ? stageHtml(m.verStage) : '';
    return st ? '<span class="__mc-vwrap">' + html + st + '</span>' : html;
  }

  function renderCfg(keepDd) {
    if (!S.cfg) return;
    if (ST.errView) { renderErrCfg(); return; }
    if (keepDd && (hasOpenDd() || isEditingStepper())) { ST.cfgStale = true; return; }
    if (!ST.snap) {
      S.cfg.innerHTML = '<div class="__mc-loading">\u6b63\u5728\u8bfb\u53d6 mod \u914d\u7f6e\u2026</div>';
      return;
    }
    if (!mods().length && !tps().length) {
      S.cfg.innerHTML = '<div class="__mc-cfg-inner">' + shellWarnHtml() + '<div class="__mc-loading">\uff08\u6ca1\u6709\u53ef\u7ba1\u7406\u7684 mod\uff1a\u540d\u5355\u4e3a\u7a7a\u6216\u4e0d\u53ef\u7528\uff09</div></div>';
      return;
    }
    var m = curMod();
    if (!m) return;
    var tp = isTpMod(m), ws = isWsMod(m);
    var topActs = usageBtnHtml(m.guid, m);
    if (ws && m.workshopItem) {
      topActs += '<button type="button" class="__mc-btn __mc-btn-ws-soft __mc-btn-mini" data-act="open-steam" data-ws="' + esc(m.workshopItem) + '">' + icSvg('ext') + '\u521b\u610f\u5de5\u574a\u9875</button>';
    }
    var h = '<div class="__mc-cfg-inner">' + shellWarnHtml()
      + '<div class="__mc-hero">'
      +   '<div class="__mc-hero-top">'
      +     '<div class="__mc-hero-id">'
      +       '<div class="__mc-mod-title"><h2>' + esc(m.name) + '</h2>' + kindBadgeHtml(ws ? 'ws' : 'bep', true) + verChipHtml(m) + '</div>'
      +       '<div class="__mc-hero-sub">' + sourcePillHtml(m)
      +         (m.en ? '<span class="__mc-dot-sep">\u00b7</span><span class="__mc-mono">' + esc(m.en) + '</span>' : '')
      +         (m.author ? '<span class="__mc-dot-sep">\u00b7</span><span>\u4f5c\u8005\uff1a' + esc(m.author) + '</span>' : '')
      +       '</div>'
      +     '</div>'
      +     (topActs ? '<div class="__mc-hero-acts">' + topActs + '</div>' : '')
      +   '</div>'
      +   (m.desc ? '<div class="__mc-mod-desc">' + esc(m.desc) + '</div>' : '')
      +   (m.notice ? '<div class="__mc-banner __mc-bn-org __mc-hero-notice"><span class="__mc-banner-ic">' + icSvg('warn') + '</span><div class="__mc-banner-bd">'
          + (/^(\u4f7f\u7528\u63d0\u9192|\u6ce8\u610f)[\uff1a:]/.test(String(m.notice)) ? esc(m.notice) : '<b>\u4f7f\u7528\u63d0\u9192\uff1a</b>' + esc(m.notice))
          + '</div></div>' : '')
      + '</div>';

    if (ws && m.wsOver) {
      h += '<div class="__mc-banner __mc-bn-org">'
        + '<span class="__mc-banner-ic">' + icSvg('warn') + '</span>'
        + '<div class="__mc-banner-bd"><div class="__mc-banner-tt">\u672c\u5730\u526f\u672c\u6b63\u5728\u76d6\u8fc7\u4f60\u7684 Steam \u521b\u610f\u5de5\u574a\u8ba2\u9605</div>'
        + '\u6e38\u620f\u4f18\u5148\u8bfb\u53d6 <code>Mods\\' + esc(m.folder || '') + '\\</code>\uff0c\u5bfc\u81f4 Steam \u521b\u610f\u5de5\u574a\u7684\u81ea\u52a8\u66f4\u65b0\u4e0d\u4f1a\u751f\u6548\u3002\u5efa\u8bae\u5220\u9664\u672c\u5730\u526f\u672c\uff0c\u5207\u56de\u5de5\u574a\u81ea\u52a8\u7ba1\u7406\u3002</div>'
        + '<div class="__mc-banner-act"><button type="button" class="__mc-btn __mc-btn-pri __mc-btn-mini" data-act="ws-dedup" data-guid="' + esc(m.guid) + '">\u5220\u672c\u5730\uff0c\u5207\u56de\u5de5\u574a</button></div>'
        + '</div>';
    }
    if (ws && m.scriptPend) {
      h += '<div class="__mc-banner __mc-bn-org">'
        + '<span class="__mc-banner-ic">' + icSvg('shield') + '</span>'
        + '<div class="__mc-banner-bd"><div class="__mc-banner-tt">\u542b Lua \u811a\u672c\uff0c\u5f85\u5b89\u5168\u786e\u8ba4\u540e\u624d\u4f1a\u52a0\u8f7d</div>'
        + '\u5b98\u65b9\u89c4\u5b9a\u542b\u811a\u672c\u7684 Mod \u9996\u6b21\u542f\u7528\u6216\u66f4\u65b0\u811a\u672c\u540e\u5fc5\u987b\u7ecf\u73a9\u5bb6\u786e\u8ba4\uff08\u5171 ' + m.scriptPend.files + ' \u4e2a\u811a\u672c\uff0cAPI ' + m.scriptPend.api + '\uff09\uff0c\u672a\u786e\u8ba4\u524d\u91cd\u542f\u4e0d\u4f1a\u751f\u6548\u3002</div>'
        + '<div class="__mc-banner-act"><button type="button" class="__mc-btn __mc-btn-pri __mc-btn-mini" data-act="ws-script" data-guid="' + esc(m.guid) + '">\u7acb\u5373\u786e\u8ba4\u6388\u6743</button></div>'
        + '</div>';
    }
    if (ws && m.wsSource === 'workshop' && !m.wsOver) {
      h += '<div class="__mc-banner __mc-bn-ws">'
        + '<span class="__mc-banner-ic">' + icSvg('info') + '</span>'
        + '<div class="__mc-banner-bd"><div class="__mc-banner-tt">\u5df2\u901a\u8fc7 Steam \u521b\u610f\u5de5\u574a\u8ba2\u9605</div>'
        + '\u7248\u672c\u66f4\u65b0\u4e0e\u4e91\u540c\u6b65\u7531 Steam \u81ea\u52a8\u5b8c\u6210\uff0c\u65e0\u9700\u5728\u6b64\u91cd\u590d\u5b89\u88c5\u3002\u4f60\u53ef\u4ee5\u5728\u4e0b\u65b9\u76f4\u63a5\u542f\u505c\u6216\u8c03\u6574\u8be5 Mod \u7684\u5b98\u65b9\u8bbe\u7f6e\u9879\u3002</div>'
        + '</div>';
    }
    if (!m.enabled && !m.missing && !m.scriptPend) {
      var stopMsg = ws
        ? '\u91cd\u542f\u6e38\u620f\u540e\u4e0d\u518d\u52a0\u8f7d\uff1b\u4e0b\u65b9\u8bbe\u7f6e\u6539\u52a8\u4ecd\u4f1a\u4fdd\u7559\u3002'
        : (tp
          ? (m.absent
            ? (m.noEnable
              ? '\u9884\u89c8\u7248 mod \u5728\u6b63\u5f0f\u7248\u4e0b\u4e0d\u80fd\u542f\u7528\u3002\u5207\u5230\u9884\u89c8\u7248\u540e\u53ef\u542f\u7528\uff0c\u6216\u5728\u6b64\u5378\u8f7d\u3002'
              : '\u5f53\u524d\u672a\u52a0\u8f7d\u3002\u542f\u7528\u540e\u4e0b\u6b21\u542f\u52a8\u6062\u590d\u3002')
            : (m.soft
              ? '\u884c\u4e3a\u5df2\u505c\u6b62\uff0c\u4e0b\u6b21\u542f\u52a8\u4e0d\u518d\u52a0\u8f7d\u3002'
              : '\u672c\u6b21\u4ecd\u5728\u8fd0\u884c\uff0c\u4e0b\u6b21\u542f\u52a8\u4e0d\u518d\u52a0\u8f7d\u3002'))
          : (m.disabled
            ? '\u4e0b\u6b21\u542f\u52a8\u4e0d\u52a0\u8f7d\u3002\u542f\u7528\u540e\u4e0b\u6b21\u542f\u52a8\u6062\u590d\u3002'
            : '\u6539\u52a8\u4ecd\u4f1a\u4fdd\u5b58\uff0c\u91cd\u65b0\u542f\u7528\u540e\u7acb\u5373\u6062\u590d\u751f\u6548\u3002'));
      h += '<div class="__mc-banner __mc-bn-red">'
        + '<span class="__mc-banner-ic">' + icSvg('warn') + '</span>'
        + '<div class="__mc-banner-bd"><div class="__mc-banner-tt">\u5f53\u524d\u5df2\u505c\u7528</div>' + stopMsg + '</div>'
        + '</div>';
    } else if (m.missing && !ws && m.groups.length > 0) {
      h += '<div class="__mc-banner __mc-bn-red">'
        + '<span class="__mc-banner-ic">' + icSvg('warn') + '</span>'
        + '<div class="__mc-banner-bd"><div class="__mc-banner-tt">\u672a\u5b89\u88c5</div>\u6b64\u9875\u53ea\u8bfb\uff0c\u53ef\u5728\u4e0b\u65b9\u300c\u7ef4\u62a4\u4e0e\u7ba1\u7406\u300d\u5b89\u88c5\u3002</div>'
        + '</div>';
    }

    for (var gi = 0; gi < m.groups.length; gi++) {
      var grp = m.groups[gi];
      var visIdx = [];
      for (var ii = 0; ii < grp.items.length; ii++)
        if (!hiddenItem(m, grp.items[ii])) visIdx.push(ii);
      if (!visIdx.length) continue;
      var hasPairOrList = false;
      for (var vi = 0; vi < visIdx.length; vi++) {
        var vt = grp.items[visIdx[vi]].t;
        if (vt === 'pair' || vt === 'pairList') { hasPairOrList = true; break; }
      }
      var grpBadge = grp.badge || null;
      if (!grpBadge && (grp.columns || hasPairOrList)) {
        var b0 = grp.items[visIdx[0]].b, sameB = true;
        for (var bi = 1; bi < visIdx.length; bi++) if (grp.items[visIdx[bi]].b !== b0) { sameB = false; break; }
        if (sameB && b0) grpBadge = b0;
      }
      var hideNormBadge = !!(grp.badge);
      var bodyH = '', curKind = null, buf = '', pairRunEff = false;
      function flushRun() {
        if (!buf) return;
        if (curKind === 'pair') bodyH += '<div class="__mc-dim-tbl">' + pairHeadHtml(pairColMeta(grp, false), pairRunEff, false) + buf + '</div>';
        else if (curKind === 'norm') bodyH += '<div class="__mc-card-bd">' + buf + '</div>';
        else bodyH += buf;
        buf = ''; curKind = null; pairRunEff = false;
      }
      for (var k = 0; k < visIdx.length; k++) {
        var idx = visIdx[k], it = grp.items[idx];
        if (it.t === 'pair') {
          if (curKind !== 'pair') {
            flushRun(); curKind = 'pair'; pairRunEff = false;
            var cmP = pairColMeta(grp, false);
            for (var pk = k; pk < visIdx.length && grp.items[visIdx[pk]].t === 'pair'; pk++)
              if (pairEff(grp.items[visIdx[pk]].axes, cmP).showEff) { pairRunEff = true; break; }
          }
          buf += pairRowHtml(m, grp, it, gi, idx, grpBadge, pairRunEff);
        } else if (it.t === 'pairList') {
          flushRun(); curKind = 'pl';
          buf += pairListHtml(m, grp, it, gi, idx);
          flushRun();
        } else {
          if (curKind !== 'norm') { flushRun(); curKind = 'norm'; }
          buf += itemHtml(m, it, gi, idx, hideNormBadge && it.b === grp.badge);
        }
      }
      flushRun();
      if (!bodyH) continue;
      var metaH = '';
      if (grp.note) metaH += '<span>' + esc(grp.note) + '</span>';
      else if (ws) metaH += '<span>\u4e0e\u6e38\u620f\u81ea\u5e26\u8bbe\u7f6e\u9875\u540c\u6b65</span>';
      if (grpBadge) {
        var gbd = badgeOf(grpBadge);
        metaH += '<span class="__mc-hd-badge ' + gbd.cls + '">' + icSvg(gbd.ic) + esc(gbd.t) + '</span>';
      }
      h += '<div class="__mc-grp"><div class="__mc-card-hd"><h3>' + esc(grp.title) + '</h3>'
        + (metaH ? '<span class="__mc-hd-meta">' + metaH + '</span>' : '')
        + '</div>' + bodyH + '</div>';
    }
    if (m.groups.length === 0) {
      var emptyHd = m.missing ? '\u5b89\u88c5' : '\u8bbe\u7f6e';
      var emptyMsg = m.missing
        ? (ws
          ? '\u5c1a\u672a\u5b89\u88c5\u6b64 Mod\u3002\u8bf7\u4f18\u5148\u70b9\u51fb\u4e0b\u65b9\u300c\u524d\u5f80\u521b\u610f\u5de5\u574a\u8ba2\u9605\u300d\uff0c\u8fde\u4e0d\u4e0a\u5de5\u574a\u65f6\u518d\u4f7f\u7528\u672c\u5730\u5b89\u88c5\u515c\u5e95\u3002'
          : '\u672a\u5b89\u88c5\uff1a\u6b64\u9875\u6682\u65e0\u53ef\u914d\u7f6e\u9879\u3002\u53bb\u4e0b\u65b9\u300c\u7ef4\u62a4\u4e0e\u7ba1\u7406\u300d\u5b89\u88c5\u540e\uff0c\u914d\u7f6e\u9879\u4f1a\u5728\u8fd9\u91cc\u51fa\u73b0\u3002')
        : m.disabled
          ? '\u5df2\u505c\u7528\uff1a\u542f\u7528\u5e76\u91cd\u542f\u540e\uff0c\u914d\u7f6e\u9879\u4f1a\u51fa\u73b0\u5728\u8fd9\u91cc\u3002'
          : '\u8be5 Mod \u4ec5\u652f\u6301\u542f\u7528 / \u505c\u7528\uff0c\u6ca1\u6709\u53ef\u8c03\u53c2\u6570\u3002';
      h += '<div class="__mc-grp"><div class="__mc-card-hd"><h3>' + emptyHd + '</h3></div><div class="__mc-card-bd"><div class="__mc-ovr-empty">' + emptyMsg + '</div></div></div>';
    }
    if (m.ovr) h += ovrHtml(m);
    if (m.bagOvr) h += bagOvrHtml(m);
    h += maintHtml(m) + '</div>';
    S.cfg.innerHTML = h;
    ST.cfgStale = false;
  }

  /* ================= toast（v4：居中放大 + 彩色生效标识） ================= */

  /* badge=now|reload|reboot|cfg|info|err；err=true 时强制 err 档（小行=没成功：原因）。 */
  function toast(main, badge, err, errDetail) {
    if (!S.toastEl || !S.toastEl.isConnected) return;
    var b = err ? TOAST_T.err : (TOAST_T[badge] || TOAST_T.info);
    var small = err
      ? (TOAST_T.err.t + (errDetail ? '\uff1a' + errDetail : ''))
      : b.t;
    S.toastEl.className = '__mc-toast __mc-show' + (b.cls ? ' ' + b.cls : '');
    S.toastEl.innerHTML = '<span>' + esc(main) + '</span><small>' + esc(small) + '</small>';
    clearTimeout(toast._h);
    toast._h = setTimeout(function () {
      if (S.toastEl) S.toastEl.className = '__mc-toast';
    }, b.ms);
  }

  /* 原文 toast（C# MC_TOAST / 两档语义定制小字）：small 给定则覆盖标识默认文案，
   * 配色/停留仍随 badge（badge=err 红框；缺省 info）。 */
  function toastRaw(main, small, badge) {
    if (!S.toastEl || !S.toastEl.isConnected) return;
    var b = TOAST_T[badge] || TOAST_T.info;
    var line = small != null && small !== '' ? small : b.t;
    S.toastEl.className = '__mc-toast __mc-show' + (b.cls ? ' ' + b.cls : '');
    S.toastEl.innerHTML = '<span>' + esc(main) + '</span><small>' + esc(line) + '</small>';
    clearTimeout(toast._h);
    toast._h = setTimeout(function () {
      if (S.toastEl) S.toastEl.className = '__mc-toast';
    }, b.ms);
  }

  /* ================= v2 任务 7：浮层弹窗 + 底部待生效条 ================= */

  /* 弹窗头装饰图标（原型 h3 内联款：cursor:default 不可点；glyph=icSvg(...) 裸 SVG；
   * sm=true 小号——普通告警三角用） */
  function chipHtml(k, glyph, sm) {
    return '<span class="__mc-ic __mc-' + k + (sm ? ' __mc-sm' : '') + '" style="cursor:default" aria-hidden="true">' + glyph + '</span>';
  }

  /* ---- 冲突详情弹窗（v3 两级卡片：红=严重（只能二选一，18px 三角）/ 橙=普通告警（15px 三角））----
   * h3={tag} · {mod名}；sub=一句话结论；sec：涉及 mod（脚本碰撞卡省略——标题已点名对方）/
   * 原因（reason 空不渲染）/ 怎么办；多卡片间 border-top 分隔线；底部固定风险行删除（各卡自含）。 */
  function cfCardHtml(m, c, i) {
    var lv = c.lv === 'red' ? 'red' : 'orange';
    var sm = lv !== 'red';
    var glyph = icSvg(icIcon({ k: lv, click: 'cf' })); // v3.2：形状只随色级（红/橙三角），协议 g 不再参与
    var h = '';
    if (i > 0) h += '<div style="border-top:1px solid #2a2f3d;margin-top:14px"></div>';
    h += '<h3>' + chipHtml(lv, glyph, sm) + esc((c.tag || '\u63d0\u793a') + ' \u00b7 ' + m.name) + '</h3>'
      + '<div class="__mc-m-sub">' + esc(c.title || '') + '</div>';
    if ((c.who || []).length && c.tag !== '\u811a\u672c\u78b0\u649e')
      h += '<div class="__mc-m-sec"><div class="__mc-m-h">\u6d89\u53ca mod</div>'
        + '<div class="__mc-m-txt"><b style="color:#e8e6e0">' + esc((c.who || []).join('\u3001')) + '</b></div></div>';
    if (c.reason)
      h += '<div class="__mc-m-sec"><div class="__mc-m-h">\u539f\u56e0</div>'
        + '<div class="__mc-m-txt">' + esc(c.reason) + '</div></div>';
    var tips = c.tips || [];
    if (tips.length) {
      h += '<div class="__mc-m-sec"><div class="__mc-m-h">\u600e\u4e48\u529e</div>'
        + '<div class="__mc-m-txt">';
      for (var j = 0; j < tips.length; j++) h += (j > 0 ? '<br>' : '') + (j + 1) + '. ' + esc(tips[j]);
      h += '</div></div>';
    }
    return h;
  }

  function cfModalHtml(m, cards) {
    var h = '', hasPatch = false, hasErr = false;
    for (var i = 0; i < cards.length; i++) {
      h += cfCardHtml(m, cards[i], i);
      if (cards[i] && cards[i].tag === '\u811a\u672c\u78b0\u649e') hasPatch = true;
      if (cards[i] && cards[i].err) hasErr = true; // 任务 15 协议：err=true 运行异常卡（任务 16 挂面板入口）
    }
    /* v3.1 两钮收口：停用/卸载入口在左列开关与详情页维护区，告警弹窗不摆破坏性按钮；
     * "去调序"仅碰撞卡出现（Ruling 20：关闭弹窗 → 进排序模式）。
     * 任务 16：运行异常卡在场 → 追加「查看错误日志」主钮（卡片顺序/内容不变，仅追加）。 */
    h += '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u5173\u95ed</button>'
      + (hasPatch ? '<button type="button" class="__mc-btn __mc-btn-pri __mc-btn-mini" data-mact="cforder">\u53bb\u8c03\u5e8f</button>' : '')
      + (hasErr ? '<button type="button" class="__mc-btn __mc-btn-pri __mc-btn-mini" data-mact="errlog" data-guid="' + esc(m.guid) + '">\u67e5\u770b\u9519\u8bef\u65e5\u5fd7</button>' : '')
      + '</div>';
    return h;
  }

  /* 等待壳（MC_CF → MC_CF_DATA 一拍 drain 周期内的占位；橙告警小黄叹号） */
  function cfLoadingHtml(name) {
    return '<h3>' + chipHtml('orange', icSvg('warn'), true) + '\u51b2\u7a81\u8be6\u60c5 \u00b7 ' + esc(name) + '</h3>'
      + '<div class="__mc-m-sub">\u6b63\u5728\u8bfb\u53d6\u51b2\u7a81\u8be6\u60c5\u2026</div>'
      + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u5173\u95ed</button></div>';
  }

  /* 空态壳（C# 回 cards:[] —— 一般不会到达：ics 由同一数据源产出） */
  function cfEmptyHtml(name) {
    return '<h3>' + chipHtml('orange', icSvg('warn'), true) + '\u51b2\u7a81\u8be6\u60c5 \u00b7 ' + esc(name) + '</h3>'
      + '<div class="__mc-m-sub">\u672a\u53d1\u73b0\u51b2\u7a81\u8be6\u60c5\u3002</div>'
      + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u5173\u95ed</button></div>';
  }

  function clearCfTimer() {
    if (cfTimer != null) { clearTimeout(cfTimer); cfTimer = null; }
  }

  /* cf 图标点击：占位弹窗 + MC_CF 入 outbox + 5s 超时兜底（结果一律等 MC_CF_DATA 真数据）。 */
  function openCfModal(m) {
    ST.cfGuid = m.guid;
    openModal(cfLoadingHtml(m.name));
    window.__mcOutbox.push({ type: 'MC_CF', guid: m.guid });
    clearCfTimer();
    cfTimer = setTimeout(function () {
      cfTimer = null;
      if (ST.cfGuid !== m.guid) return;
      ST.cfGuid = null;
      if (!modalOpen() || !S.mdl) return;
      setModal('<h3>' + chipHtml('red', icSvg('warn')) + '\u51b2\u7a81\u8be6\u60c5 \u00b7 ' + esc(m.name) + '</h3>'
        + '<div class="__mc-m-sub">\u8be6\u60c5\u8bfb\u53d6\u8d85\u65f6\uff08C# \u672a\u56de\u5305\uff0c\u8be6\u89c1 LogOutput\uff09\u3002</div>'
        + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u5173\u95ed</button></div>');
    }, 5000);
  }

  /* MC_CF_DATA 到达：占位壳换真卡片 + 挂"去调序"（陈旧包/已关弹窗只清状态）。
   * v3.1：停用/卸载按钮退役（入口在左列开关与详情页维护区），无 cfoff/cfdel 绑定。 */
  function onCfData(ev) {
    if (ST.cfGuid == null || ev.guid !== ST.cfGuid) return;
    ST.cfGuid = null;
    clearCfTimer();
    if (!modalOpen() || !S.mdl) return;
    var m = findMod(ev.guid);
    var name = m ? m.name : ev.guid;
    var cards = ev.cards || [];
    if (!cards.length) { setModal(cfEmptyHtml(name)); return; }
    setModal(cfModalHtml({ guid: ev.guid, name: name }, cards));
    /* Ruling 20："去调序"——关闭弹窗并进入排序模式（未在排序模式才拉取） */
    var ord = S.mdl.querySelector('[data-mact="cforder"]');
    if (ord) ord.addEventListener('click', function (e) {
      e.stopPropagation();
      closeModal();
      if (!ST.ord) ordToggle();
    });
    /* 任务 16：「查看错误日志」——关闭弹窗并打开错误面板，定位到该 mod */
    var elog = S.mdl.querySelector('[data-mact="errlog"]');
    if (elog) elog.addEventListener('click', function (e) {
      e.stopPropagation();
      closeModal();
      openErrView(elog.getAttribute('data-guid') || ev.guid);
    });
  }

  /* ================= 任务 16：错误日志视图（会话级，无历史/无清空） ================= */

  /* 行查找（guid 匹配 MC_ERR_DATA.rows） */
  function errRowOf(guid) {
    var rows = ST.errRows || [];
    for (var i = 0; i < rows.length; i++) if (rows[i] && rows[i].guid === guid) return rows[i];
    return null;
  }

  /* 左栏：按 suite 布尔分组（套件在前、三方在后——未归属行 C# 侧 suite=false 归三方）；
   * 组标题仅在该组非空时出现；全空「暂无错误」。条数=折叠后记录条数（count，非发生次数）。 */
  function renderErrSide() {
    var h = '';
    var rows = ST.errRows;
    if (!rows) {
      h = '<div class="__mc-loading">\u6b63\u5728\u8bfb\u53d6\u9519\u8bef\u65e5\u5fd7\u2026</div>';
    } else if (!rows.length) {
      h = '<div class="__mc-err-empty">\u6682\u65e0\u9519\u8bef</div>';
    } else {
      var suite = [], tp = [];
      for (var i = 0; i < rows.length; i++) (rows[i].suite ? suite : tp).push(rows[i]);
      suite.sort(modNameCmp); tp.sort(modNameCmp);
      if (suite.length) {
        h += '<div class="__mc-cat">\u5957\u4ef6</div>';
        for (var si = 0; si < suite.length; si++) h += errRowHtml(suite[si]);
      }
      if (tp.length) {
        h += '<div class="__mc-cat"' + (suite.length ? ' style="padding-top:14px"' : '') + '>\u4e09\u65b9</div>';
        for (var ti = 0; ti < tp.length; ti++) h += errRowHtml(tp[ti]);
      }
    }
    S.side.innerHTML = h;
  }

  function errRowHtml(r) {
    return '<div class="__mc-mod-row' + (ST.errSel === r.guid ? ' __mc-sel' : '')
      + '" data-interactive data-guid="' + esc(r.guid) + '" title="' + esc(r.name) + '">'
      + '<span class="__mc-ic __mc-red" style="cursor:default" aria-hidden="true">' + icSvg('warn') + '</span>'
      + '<span class="__mc-nm">' + esc(r.name) + '</span>'
      + '<span class="__mc-ver">' + esc(String(r.count)) + ' \u6761</span>'
      + '<span class="__mc-ver">' + esc(r.last) + '</span>'
      + '</div>';
  }

  /* 右区：← 返回 + 详情头（名/版本/GUID + 仅保留最近 50 条 + 单一复制图标）+ 条目卡列表 */
  function renderErrCfg() {
    var h = '<div class="__mc-cfg-inner"><div class="__mc-err-top"><button type="button" class="__mc-btn __mc-btn-mini" data-act="errback">\u2190 \u8fd4\u56de</button>'
      + '<span class="__mc-err-crumb">\u9519\u8bef\u65e5\u5fd7</span></div>';
    var rows = ST.errRows;
    if (!rows) { S.cfg.innerHTML = h + '<div class="__mc-loading">\u6b63\u5728\u8bfb\u53d6\u9519\u8bef\u65e5\u5fd7\u2026</div></div>'; return; }
    if (!rows.length) { S.cfg.innerHTML = h + '<div class="__mc-err-empty">\u6682\u65e0\u9519\u8bef</div></div>'; return; }
    var r = errRowOf(ST.errSel) || rows[0];
    ST.errSel = r.guid; // 回落首行时同步（复制/展开态以选中行为准）
    h += '<div class="__mc-err-dhead"><div><h2>' + esc(r.name) + verHtml(r.ver) + '</h2>'
      + '<div class="__mc-err-guid">' + esc(r.guid) + '</div></div>'
      + '<span class="__mc-err-hint">\u4ec5\u4fdd\u7559\u6700\u8fd1 50 \u6761</span>'
      + '<button type="button" class="__mc-err-copy" data-act="errcopy" title="\u590d\u5236\u5168\u90e8\u9519\u8bef\u65e5\u5fd7" aria-label="\u590d\u5236\u5168\u90e8\u9519\u8bef\u65e5\u5fd7">' + icSvg('copy') + '</button></div>';
    var entries = r.entries || [];
    for (var i = 0; i < entries.length; i++) h += errEntryHtml(entries[i], i);
    S.cfg.innerHTML = h + '</div>';
  }

  /* 条目卡：时间/级别/来源 + 消息（rep>1 内联「（重复 N 次）」）+ 可展开堆栈。
   * e.t 为完整 yyyy-MM-dd HH:mm:ss（spec §10 复制格式）——卡片只显示时分秒段（t.slice(11)），
   * 复制文本仍用完整 t（copyErrAll）。 */
  function errEntryHtml(e, i) {
    var open = !!ST.errOpen[i];
    var rep = e.rep > 1 ? '\uff08\u91cd\u590d ' + e.rep + ' \u6b21\uff09' : '';
    var tShow = e.t && e.t.length > 10 ? e.t.slice(11) : e.t;
    var h = '<article class="__mc-ecard">'
      + '<div class="__mc-ecard-h"><span>' + esc(tShow) + '</span>'
      + '<span class="__mc-lvl' + (e.lv === 'Fatal' ? ' __mc-lvl-fatal' : '') + '">' + esc(e.lv) + '</span>'
      + '<span>' + esc(e.src) + '</span></div>'
      + '<div class="__mc-emsg">' + esc(e.msg) + esc(rep) + '</div>';
    if (e.stack) {
      h += '<pre class="__mc-estack' + (open ? ' __mc-eopen' : '') + '" data-estk="' + i + '">' + esc(e.stack) + '</pre>'
        + '<button type="button" class="__mc-eexp" data-act="errex" data-i="' + i + '">'
        + (open ? '\u6536\u8d77\u5806\u6808 \u25b4' : '\u5c55\u5f00\u5b8c\u6574\u5806\u6808 \u25be') + '</button>';
    }
    return h + '</article>';
  }

  /* 进错误视图（guid=定位行；null=保留当前/首行）——排序模式让位丢弃（与弹窗互斥视图），
   * 每次进入都发 MC_ERR_GET 拉最新（会话缓冲可能已变）。 */
  function openErrView(guid) {
    ST.ord = false; ST.order = null; ORD.src = null;
    ST.errView = true;
    if (guid) ST.errSel = guid;
    ST.errOpen = {};
    renderSide(); renderCfg();
    window.__mcOutbox.push({ type: 'MC_ERR_GET' });
  }

  function closeErrView() {
    ST.errView = false;
    ST.errSel = null;
    ST.errOpen = {};
    renderSide(); renderCfg();
  }

  /* 堆栈展开/收起：就地切换 class 与按钮文案（不整页重渲——保滚动位置；ST.errOpen 记态防重渲回弹） */
  function toggleErrStack(i) {
    var open = !ST.errOpen[i];
    ST.errOpen[i] = open;
    if (!S.cfg) return;
    var pre = S.cfg.querySelector('[data-estk="' + i + '"]');
    var btn = S.cfg.querySelector('[data-act="errex"][data-i="' + i + '"]');
    if (pre) pre.className = '__mc-estack' + (open ? ' __mc-eopen' : '');
    if (btn) btn.textContent = open ? '\u6536\u8d77\u5806\u6808 \u25b4' : '\u5c55\u5f00\u5b8c\u6574\u5806\u6808 \u25be';
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* 复制选中 mod 全部错误（≤50）：环境头（ModCenter 版本/游戏版本/时间戳）+ 逐条记录 */
  function copyErrAll() {
    var r = errRowOf(ST.errSel);
    if (!r || !r.entries || !r.entries.length) return;
    var selfVer = ST.snap && ST.snap.self ? ST.snap.self.ver : '';
    var d = new Date();
    var stamp = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate())
      + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
    var text = 'ModCenter v' + selfVer + ' \u00b7 \u6e38\u620f ' + (ST.gameVer || '\u672a\u77e5') + ' \u00b7 ' + stamp
      + '\nMod: ' + r.name + (r.ver ? ' ' + r.ver : '') + ' (' + r.guid + ')\n---';
    for (var i = 0; i < r.entries.length; i++) {
      var e = r.entries[i];
      text += (i === 0 ? '\n' : '\n\n') + '[' + e.t + '] [' + e.lv + '] ' + e.src
        + '\n' + e.msg + (e.stack ? '\n' + e.stack : '');
    }
    copyText(text);
  }

  /* 剪贴板三级降级：navigator.clipboard → 宿主文档 textarea+execCommand → 手动复制弹窗 */
  function copyText(text) {
    var ok = function () { toastRaw('\u5df2\u590d\u5236\u5230\u526a\u8d34\u677f', '', 'info'); };
    var fallback = function () {
      var done = false;
      try {
        var ta = S.host.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        S.host.body.appendChild(ta);
        ta.focus(); ta.select();
        try { done = !!S.host.execCommand('copy'); } catch (_) { done = false; }
        if (ta.parentNode) ta.parentNode.removeChild(ta);
      } catch (_) { done = false; }
      if (done) ok();
      else showCopyModal(text);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok, fallback);
      return;
    }
    fallback();
  }

  /* 兜底：可选中的全文弹窗（剪贴板两条通道都失败——CEF 权限/焦点异常场景） */
  function showCopyModal(text) {
    openModal('<h3>\u590d\u5236\u5931\u8d25</h3>'
      + '<div class="__mc-m-sub">\u8bf7\u5168\u9009\u4e0b\u65b9\u6587\u672c\u6846\u5185\u5bb9\uff0c\u53f3\u952e\u6216 Ctrl+C \u624b\u52a8\u590d\u5236\u3002</div>'
      + '<div class="__mc-m-sec"><textarea class="__mc-copy-ta" readonly></textarea></div>'
      + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u5173\u95ed</button></div>');
    if (!S.mdl) return;
    var ta = S.mdl.querySelector('.__mc-copy-ta');
    if (ta) {
      ta.value = text; // 经 value 赋值：不经 innerHTML，无转义面
      ta.focus(); ta.select();
    }
  }

  /* ---- v2 任务 12：L2 补丁碰撞汇总弹窗（MC_SCAN_DATA 全量：可归属组 + 未知来源组）----
   * 侧栏汇总行点击打开；"重新扫描"发 MC_SCAN（C# 主线程重扫 → 新快照 + MC_SCAN_DATA），
   * 数据到达时若弹窗仍开着就地重绘（不关窗）。行内橙标只挂可归属组——本弹窗是全量视图。 */
  function openPatchModal() {
    ST.patchOpen = true;
    openModal(patchModalHtml());
    bindPatchModal();
  }

  function bindPatchModal() {
    if (!S.mdl) return;
    var rs = S.mdl.querySelector('[data-pact="rescan"]');
    if (rs) rs.addEventListener('click', function (e) {
      e.stopPropagation();
      if (ST.scanWait) return;
      ST.scanWait = true;
      window.__mcOutbox.push({ type: 'MC_SCAN' });
      setModal(patchModalHtml()); // 就地转"扫描中…"态
      bindPatchModal();
    });
  }

  /* 补丁碰撞汇总弹窗（v3 精简：一句结论 + 碰撞位置（中文 mod 名）+ 框架侧披露一段；
   * owners 由 C# 给显示名，面板只拼接。数字噪音/风险长文/范围行删除。） */
  function patchModalHtml() {
    var s = ST.scan;
    var h = '<h3>' + chipHtml('orange', icSvg('warn'), true) + '\u8865\u4e01\u78b0\u649e</h3>';
    if (!s) {
      return h + '<div class="__mc-m-sub">\u6b63\u5728\u8bfb\u53d6\u626b\u63cf\u7ed3\u679c\u2026</div>'
        + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u5173\u95ed</button></div>';
    }
    if (s.error) {
      h += '<div class="__mc-risk">' + esc(s.error) + '</div>';
    } else {
      h += '<div class="__mc-m-sub">\u6709 ' + (s.total || 0)
        + ' \u5904\u6e38\u620f\u903b\u8f91\u88ab\u591a\u4e2a mod \u540c\u65f6\u4fee\u6539\uff0c\u540e\u52a0\u8f7d\u7684\u4f1a\u8986\u76d6\u5148\u52a0\u8f7d\u7684\u3002\u4e00\u822c\u4e0d\u7528\u5904\u7406\uff1b\u6e38\u620f\u884c\u4e3a\u5f02\u5e38\u65f6\u518d\u6765\u770b\u3002</div>'
        + '<div class="__mc-m-sec"><div class="__mc-m-h">\u78b0\u649e\u4f4d\u7f6e</div>';
      var items = s.items || [];
      if (!items.length) h += '<div class="__mc-m-txt">\u6ca1\u6709\u53d1\u73b0\u78b0\u649e\u3002</div>';
      for (var i = 0; i < items.length; i++) {
        var it = items[i] || {};
        h += '<div class="__mc-scan-grp"><div class="__mc-scan-m">' + esc(it.method || '?') + '</div>'
          + '<div class="__mc-scan-o">' + esc((it.owners || []).join('\u3001')) + '</div></div>';
      }
      h += '</div>';
      /* 裁定 A（Ruling 14②）：框架侧多 owner 组不铺行/不计入碰撞总数，但汇总必须披露 */
      var fw = s.frameItems || [];
      if (fw.length) {
        h += '<div class="__mc-m-sec"><div class="__mc-m-h">\u53e6\u6709 ' + (s.framework || fw.length) + ' \u5904\u6846\u67b6\u5185\u90e8\u78b0\u649e</div>'
          + '<div class="__mc-m-txt" style="font-size:11.5px">\u4e0d\u5f71\u54cd\u6e38\u620f\u903b\u8f91\uff0c\u672a\u8ba1\u5165\u4e0a\u9762\u7684\u6570\u5b57\u3002</div>'
          + '<div class="__mc-scan-grp">';
        for (var fi = 0; fi < fw.length; fi++) {
          var fit = fw[fi] || {};
          h += '<div class="__mc-scan-m">' + esc(fit.method || '?') + '</div>'
            + '<div class="__mc-scan-o">' + esc((fit.owners || []).join('\u3001')) + '</div>';
        }
        h += '</div></div>';
      }
    }
    h += '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-pact="rescan"'
      + (ST.scanWait ? ' disabled' : '') + '>' + (ST.scanWait ? '\u626b\u63cf\u4e2d\u2026' : '\u91cd\u65b0\u626b\u63cf') + '</button>'
      + '<button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u5173\u95ed</button></div>';
    return h;
  }

  /* ---- 版本状态切换确认窗（v2.5.0）：切到 preview 要过秘钥门槛（整套件一把，作者发的口令——只是个门槛，
   * 挡住随手乱点、遇到问题又来找作者的人）。秘钥只在首次切换时输入：通过后 C# 记住它的哈希（快照 self.previewKey=true），
   * 之后再切就是普通确认窗；作者换了秘钥（self.previewKey 变回 false）才重新问。preview → release 直接确认。
   * 秘钥由 C# 判定，不对回 MC_PREVIEW_RESULT {ok:false}，弹窗就地提示。 ---- */
  function openStageModal() {
    if (ST.stageBusy) return; // 切换中不响应
    var se = ST.snap && ST.snap.self;
    var isPreview = !!(se && se.preview === 'on');
    if (!isPreview && !(se && se.previewKey)) { // release → preview，且本机没记住秘钥：带秘钥输入框
      ST.stageKey = ''; ST.stageMsg = null; ST.stageWait = false;
      renderStageModal();
      return;
    }
    // 不用输秘钥的两种：preview → release；release → preview 且本机已记住有效秘钥
    var toPreview = !isPreview;
    openModal('<h3>' + chipHtml(toPreview ? 'amber' : 'blue', icSvg(toPreview ? 'eye' : 'up'))
      + (toPreview ? '\u5207\u6362\u5230\u9884\u89c8\u7248' : '\u5207\u56de\u6b63\u5f0f\u7248') + '</h3>'
      + '<div class="__mc-m-sec"><div class="__mc-m-txt">' + (toPreview ? STAGE_TIP : '\u5207\u6362\u540e\uff0c\u5217\u8868\u53ea\u663e\u793a\u6b63\u5f0f\u7248\u3002') + '</div></div>'
      + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u53d6\u6d88</button>'
      + '<button type="button" class="__mc-btn __mc-btn-pri" data-pact="stage">'
      + (toPreview ? '\u5207\u6362\u5230\u9884\u89c8' : '\u5207\u56de\u6b63\u5f0f\u7248') + '</button></div>');
    var go = S.mdl && S.mdl.querySelector('[data-pact="stage"]');
    if (!go) return;
    go.addEventListener('click', function (e) {
      e.stopPropagation();
      closeModal();
      requestStage(toPreview, null);
    });
  }

  /* 切到预览版的说明（秘钥弹窗与免秘钥确认窗共用） */
  var STAGE_TIP = '\u5207\u6362\u540e\uff0c\u5217\u8868\u91cc\u4f1a\u51fa\u73b0\u9884\u89c8\u7248\u7684 mod\uff0c\u53ef\u4ee5\u62a2\u5148\u66f4\u65b0\u3002<br>\u9884\u89c8\u7248\u53ef\u80fd\u4e0d\u7a33\u5b9a\uff0c\u9047\u5230\u95ee\u9898\u8bf7\u53cd\u9988\u7ed9\u4f5c\u8005\u3002\u73b0\u5728\u8fd8\u6ca1\u6709\u9884\u89c8\u7248\u7684\u8bdd\uff0c\u5217\u8868\u4e0d\u4f1a\u6709\u53d8\u5316\u3002';

  /* 秘钥弹窗的行内提示（key = ST.stageMsg） */
  var STAGE_MSG = {
    empty: '\u8bf7\u8f93\u5165\u79d8\u94a5',
    wrong: '\u79d8\u94a5\u4e0d\u5bf9\uff0c\u6838\u5bf9\u540e\u518d\u8bd5',
    none: '\u76ee\u524d\u6ca1\u6709\u5f00\u653e\u9884\u89c8',
    timeout: '\u6ca1\u8fde\u4e0a\uff0c\u7a0d\u540e\u518d\u8bd5'
  };

  function stageModalHtml() {
    var wait = ST.stageWait;
    var dis = wait ? ' disabled' : '';
    return '<h3>' + chipHtml('amber', icSvg('eye')) + '\u5207\u6362\u5230\u9884\u89c8\u7248</h3>'
      + '<div class="__mc-m-sec"><div class="__mc-m-txt">' + STAGE_TIP + '</div></div>'
      + '<div class="__mc-m-sec __mc-stage-key"><input type="text" id="__mc_stage_key" placeholder="\u8f93\u5165\u4f5c\u8005\u53d1\u7684\u79d8\u94a5" aria-label="\u9884\u89c8\u79d8\u94a5" spellcheck="false" autocomplete="off" value="' + esc(ST.stageKey) + '"' + dis + '>'
      + (ST.stageMsg ? '<div class="__mc-stage-msg" role="alert">' + STAGE_MSG[ST.stageMsg] + '</div>' : '')
      + '</div>'
      + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close"' + dis + '>\u53d6\u6d88</button>'
      + '<button type="button" class="__mc-btn __mc-btn-pri" data-pact="stage"' + dis + '>' + (wait ? '\u9a8c\u8bc1\u4e2d\u2026' : '\u5207\u6362\u5230\u9884\u89c8') + '</button></div>';
  }

  function renderStageModal() {
    openModal(stageModalHtml()); // 填内容 + 显示弹窗层（setModal 已绑定「取消」）
    if (!stageModalOpen()) return;
    var inp = S.mdl.querySelector('#__mc_stage_key');
    if (inp) {
      inp.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        stageSubmit();
      });
      if (!ST.stageWait) inp.focus();
    }
    var go = S.mdl.querySelector('[data-pact="stage"]');
    if (go) go.addEventListener('click', function (e) { e.stopPropagation(); stageSubmit(); });
  }

  /* 提交秘钥：空 → 行内提示；否则弹窗转「验证中…」交给 C# 判定（期间头部标识同步显示切换中）。 */
  function stageSubmit() {
    if (ST.stageWait || ST.stageBusy) return;
    var inp = S.mdl && S.mdl.querySelector('#__mc_stage_key');
    var key = inp ? String(inp.value || '').trim() : '';
    ST.stageKey = key;
    if (!key) { ST.stageMsg = 'empty'; renderStageModal(); return; }
    ST.stageMsg = null;
    ST.stageWait = true;
    renderStageModal();
    requestStage(true, key);
  }

  /* C# 的秘钥判定回包（只在「切到预览」等待中有效）：不切换；弹窗还开着就地提示，已关则 toast。
   * 另：切回正式版被拒（reason=previewInstalled：还有 mod 装着预览版本，C# 已列出名单）——结束「切换中」，
   * toast 说明先装回正式版或卸载。 */
  function onStageResult(ev) {
    if (ev && ev.reason === 'previewInstalled') {
      if (!ST.stageBusy || ST.stageWant !== false) return;
      clearStageWait();
      if (S.stageEl && ST.snap && ST.snap.self) renderSub();
      toastRaw('\u8fd8\u6709 mod \u88c5\u7740\u9884\u89c8\u7248\uff0c\u5148\u88c5\u56de\u6b63\u5f0f\u7248\u6216\u5378\u8f7d', (ev.mods || []).join('\u3001'), 'info');
      return;
    }
    if (!ST.stageBusy || ST.stageWant !== true || !ST.stageWait) return;
    var msg = ev && ev.reason === 'none' ? 'none' : 'wrong';
    clearStageWait();
    ST.stageWait = false;
    ST.stageMsg = msg;
    if (S.stageEl && ST.snap && ST.snap.self) renderSub();
    if (stageModalOpen()) renderStageModal();
    else toast(STAGE_MSG[msg], 'info');
  }

  function stageModalOpen() {
    return !!(modalOpen() && S.mdl && S.mdl.querySelector('#__mc_stage_key'));
  }

  /* 发出切换：立即按目标状态显示并变淡（切换中），期间不响应重复点击；C# 回的新快照到达
   * （self.preview 与目标一致，见 __mcRender）即恢复正常，5 秒没等到按失败还原并提示。
   * key 给出 = 切到 preview 的秘钥请求（带上秘钥；弹窗停在「验证中…」等 C# 判定）。 */
  function requestStage(on, key) {
    if (ST.stageBusy) return;
    ST.stageBusy = true;
    ST.stageWant = on;
    if (S.stageEl && ST.snap && ST.snap.self) renderSub();
    window.__mcOutbox.push(key == null ? { type: 'MC_PREVIEW_SET', on: on } : { type: 'MC_PREVIEW_SET', on: on, key: key });
    clearTimeout(stageTimer);
    stageTimer = setTimeout(function () {
      stageTimer = null;
      if (!ST.stageBusy) return;
      clearStageWait();
      if (S.stageEl && ST.snap && ST.snap.self) renderSub();
      if (ST.stageWait) { // 秘钥弹窗还等着 C# 判定：就地提示，让玩家重试
        ST.stageWait = false;
        ST.stageMsg = 'timeout';
        if (stageModalOpen()) renderStageModal();
        else toast(STAGE_MSG.timeout, 'info');
      } else toast('\u6ca1\u5207\u6362\u8fc7\u53bb', null, true, '\u7a0d\u540e\u518d\u8bd5');
    }, 5000);
  }

  function clearStageWait() {
    ST.stageBusy = false;
    ST.stageWant = null;
    clearTimeout(stageTimer);
    stageTimer = null;
  }

  /* ---- v2 任务 8：更新确认弹窗（v3 精简：版本对比一行 + 告警红字（仅异常时）+ 一句生效说明）----
   * v4.1 作者拍板：降级全面退役（C# 不再产出 downgrade 态；本地比 release tag 高=静默，
   * 只做 tag 版本比较，tag 大于本地才有更新）。D8 版本告警红字不拦截；主按钮：安装=蓝
   * "安装 X" / 更新=琥珀"更新到 X"。 */
  function repoVerbOf(r) {
    if (r.local == null || r.status === 'install') return '\u5b89\u88c5';
    return '\u66f4\u65b0';
  }

  /* ---- 官方创意工坊 Mod 专属弹窗：本地安装风险提示 / 删本地切回工坊 / Lua 脚本确认 ---- */
  function openWsInstallModal(m, r) {
    if (!m) return;
    var row = r || repoRowOfGuid(m.guid);
    var wsId = (m && m.workshopItem) || (row && row.workshopItem) || '';
    var folder = (m && m.folder) || (row && row.folder) || (m && m.en) || '';
    var rem = (row && row.remote) || '';
    var pend = !!(row && row.pending);
    var h = '<h3>' + chipHtml('blue', icSvg('box')) + '\u5b89\u88c5\u521b\u610f\u5de5\u574a Mod \u00b7 ' + esc(m.name || '') + '</h3>'
      + '<div class="__mc-m-sub">\u65e0\u9700 BepInEx \u524d\u7f6e\u4f9d\u8d56 \u00b7 \u652f\u6301 Steam \u521b\u610f\u5de5\u574a\u81ea\u52a8\u66f4\u65b0\u4e0e\u4e91\u540c\u6b65</div>'
      + (rem ? '<div class="__mc-ver-cmp"><span>\u672a\u5b89\u88c5</span><span style="color:var(--mc-tx-3)">\u2192</span><span style="color:var(--mc-ws)">v' + esc(rem) + '</span>' + kindBadgeHtml('ws') + '</div>' : '')
      + '<div class="__mc-risk-box">'
      +   '<div class="__mc-risk-hd">' + icSvg('warn') + '\u8bf7\u4f18\u5148\u524d\u5f80 Steam \u521b\u610f\u5de5\u574a\u8ba2\u9605\u5e76\u7ba1\u7406</div>'
      +   '<div class="__mc-risk-lead">\u5728 Mod \u7ba1\u7406\u4e2d\u5fc3\u76f4\u63a5\u5b89\u88c5\u4f1a\u843d\u76d8\u4e3a\u672c\u5730\u526f\u672c\uff08\u6e38\u620f\u76ee\u5f55 <code>Mods/' + esc(folder) + '/</code>\uff09\uff0c<b>\u4ec5\u5efa\u8bae\u8fde\u4e0d\u4e0a\u521b\u610f\u5de5\u574a\u65f6\u4f5c\u4e3a\u515c\u5e95\u4f7f\u7528</b>\uff0c\u5426\u5219\u4f1a\u9047\u5230\uff1a</div>'
      +   '<ul class="__mc-risk-list">'
      +     '<li><b>\u4f1a\u76d6\u4f4f\u5de5\u574a\u66f4\u65b0</b>\uff1a\u4ee5\u540e\u4f60\u5728 Steam \u8ba2\u9605\u540c\u4e00 Mod \u65f6\uff0c\u672c\u5730\u526f\u672c\u4f1a\u6c38\u8fdc\u76d6\u8fc7\u5de5\u574a\u7248\uff0c\u5bfc\u81f4 Steam \u81ea\u52a8\u66f4\u65b0\u4e0d\u751f\u6548\u3002</li>'
      +     '<li><b>\u4e0d\u4f1a\u81ea\u52a8\u66f4\u65b0</b>\uff1a\u540e\u7eed\u53ea\u80fd\u56de\u5230\u8fd9\u91cc\u624b\u52a8\u68c0\u67e5\u66f4\u65b0\uff1b\u82e5\u505c\u7528\u6216\u5378\u8f7d Mod \u7ba1\u7406\u4e2d\u5fc3\uff0c\u8be5 Mod \u4f1a\u4e00\u76f4\u505c\u5728\u65e7\u7248\u3002</li>'
      +     '<li><b>\u4e0d\u968f\u8d26\u53f7\u540c\u6b65</b>\uff1a\u672c\u5730\u6587\u4ef6\u53ea\u7559\u5728\u5f53\u524d\u7535\u8111\uff0c\u6362\u8bbe\u5907\u6216\u91cd\u88c5\u6e38\u620f\u5bb9\u6613\u6f0f\u88c5\uff0c\u5bfc\u81f4\u65e7\u5b58\u6863\u63d0\u793a\u7f3a\u5c11 Mod\u3002</li>'
      +     '<li><b>\u6362\u56de\u5de5\u574a\u8981\u91cd\u786e\u8ba4</b>\uff1a\u542b\u811a\u672c\u7684 Mod \u9996\u6b21\u542f\u7528\u6216\u4ee5\u540e\u6539\u56de\u5de5\u574a\u8ba2\u9605\u65f6\uff0c\u90fd\u9700\u5728\u6e38\u620f\u5185\u91cd\u65b0\u786e\u8ba4\u5b89\u5168\u63d0\u793a\u3002</li>'
      +   '</ul>'
      + '</div>'
      + usageIntroHtml(m.guid)
      + '<div class="__mc-m-acts">'
      +   '<div class="__mc-acts-left"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="ws-local-go"' + (pend ? ' disabled' : '') + '>' + icSvg('down') + (pend ? '\u5df2\u5728\u5f85\u751f\u6548\u961f\u5217' : '\u4ecd\u672c\u5730\u5b89\u88c5\uff08\u515c\u5e95\uff09') + '</button></div>'
      +   '<button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u53d6\u6d88</button>'
      +   (wsId ? '<button type="button" class="__mc-btn __mc-btn-ws" data-mact="ws-open-steam">' + icSvg('ext') + '\u524d\u5f80\u521b\u610f\u5de5\u574a\u8ba2\u9605</button>' : '')
      + '</div>';
    openModal(h, '__mc-modal-wide');
    if (!S.mdl) return;
    var goSteam = S.mdl.querySelector('[data-mact="ws-open-steam"]');
    if (goSteam) goSteam.addEventListener('click', function (e) {
      e.stopPropagation();
      window.__mcOutbox.push({ type: 'MC_WS_OPEN', workshopItem: wsId });
      closeModal();
    });
    var goLocal = S.mdl.querySelector('[data-mact="ws-local-go"]');
    if (goLocal) goLocal.addEventListener('click', function (e) {
      e.stopPropagation();
      var rr = row || repoRowOfGuid(m.guid);
      if (rr && rr.pending) { toastRaw('\u5df2\u5728\u5f85\u751f\u6548\u961f\u5217\u4e2d', '\u91cd\u542f\u6e38\u620f\u540e\u81ea\u52a8\u5b89\u88c5', 'info'); return; }
      if (!rr || rr.remote == null) { toastRaw('\u6682\u65e0\u5b89\u88c5\u5305\u4fe1\u606f', '\u8bf7\u5148\u70b9\u53f3\u4e0a\u300c\u68c0\u67e5\u66f4\u65b0\u300d\u540e\u518d\u8bd5', 'info'); return; }
      S.mdlRepoKey = rr.repoKey;
      keepInStFilter(m.guid);
      window.__mcOutbox.push({ type: 'MC_INST', repoKey: rr.repoKey });
      if (setModal(updModalDlHtml(rr, null))) {
        var tx = S.mdl.querySelector('#__mc_dltx');
        if (tx) tx.textContent = '\u51c6\u5907\u4e0b\u8f7d\u2026';
      }
    });
  }

  function openWsDedupModal(m) {
    if (!m) return;
    openModal('<h3>' + chipHtml('orange', icSvg('warn')) + '\u5207\u56de Steam \u521b\u610f\u5de5\u574a\u7248 \u00b7 ' + esc(m.name) + '</h3>'
      + '<div class="__mc-m-sub">\u5220\u9664\u88ab\u672c\u5730\u76d6\u4f4f\u7684\u65e7\u526f\u672c\u540e\uff0c\u4e0b\u6b21\u542f\u52a8\u6e38\u620f\u5c06\u81ea\u52a8\u52a0\u8f7d\u4f60\u5df2\u8ba2\u9605\u7684 Steam \u521b\u610f\u5de5\u574a\u7248\u672c\u5e76\u6062\u590d\u81ea\u52a8\u66f4\u65b0\u3002\u5b58\u6863\u6570\u636e\u4fdd\u7559\u4e0d\u53d7\u5f71\u54cd\u3002</div>'
      + '<div class="__mc-files"><div class="__mc-file-del">Mods\\' + esc(m.folder || '') + '\\\uff08\u6574\u6587\u4ef6\u5939\u5220\u9664\uff09</div></div>'
      + '<div class="__mc-m-sec"><div class="__mc-m-txt">\u63d0\u793a\uff1a\u82e5\u8be5 Mod \u542b Lua \u811a\u672c\uff0c\u5207\u56de\u5de5\u574a\u6765\u6e90\u540e\u9700\u5728\u4e3b\u83dc\u5355\u91cd\u65b0\u786e\u8ba4\u4e00\u6b21\u811a\u672c\u5b89\u5168\u63d0\u793a\u3002</div></div>'
      + '<div class="__mc-m-acts">'
      +   '<button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u53d6\u6d88</button>'
      +   '<button type="button" class="__mc-btn __mc-btn-pri" data-mact="ws-dedup-go">' + icSvg('trash') + '\u5220\u9664\u672c\u5730\u526f\u672c\u5e76\u5207\u56de\u5de5\u574a</button>'
      + '</div>');
    var go = S.mdl && S.mdl.querySelector('[data-mact="ws-dedup-go"]');
    if (go) go.addEventListener('click', function (e) {
      e.stopPropagation();
      window.__mcOutbox.push({ type: 'MC_WS_DEDUP', guid: m.guid });
      closeModal();
    });
  }

  function openWsScriptModal(m) {
    if (!m || !m.scriptPend) return;
    var sp = m.scriptPend;
    var cant = sp.canConfirm === false;
    openModal('<h3>' + chipHtml('orange', icSvg('shield')) + 'Lua \u811a\u672c\u5b89\u5168\u786e\u8ba4 \u00b7 ' + esc(m.name) + '</h3>'
      + '<div class="__mc-m-sub">\u6b64 Mod \u5305\u542b\u7b2c\u4e09\u65b9\u7f16\u5199\u7684 Lua \u811a\u672c\uff0c\u53ea\u80fd\u8c03\u7528\u6e38\u620f\u5f00\u653e\u7684\u5b89\u5168\u6c99\u76d2\u63a5\u53e3\u3002\u786e\u8ba4\u6388\u6743\u540e\u91cd\u542f\u6e38\u620f\u5373\u53ef\u6b63\u5e38\u52a0\u8f7d\u3002</div>'
      + '<div class="__mc-files">'
      +   '<div>\u6765\u6e90\uff1a' + (m.wsSource === 'workshop' ? 'Steam \u521b\u610f\u5de5\u574a\uff08\u6761\u76ee ' + esc(m.workshopItem || '') + '\uff09' : '\u672c\u5730 Mods\\' + esc(m.folder || '') + '\\') + '</div>'
      +   '<div>\u811a\u672c\u6587\u4ef6\uff1a' + sp.files + ' \u4e2a \u00b7 \u63a5\u53e3\u7ea7\u522b\uff1aAPI ' + sp.api + '</div>'
      +   '<div>\u5185\u5bb9\u6307\u7eb9\uff1a' + esc(sp.hash || '\u2014') + '</div>'
      + '</div>'
      + (cant
        ? '<div class="__mc-risk">\u5f53\u524d\u72b6\u6001\u65e0\u6cd5\u76f4\u63a5\u6388\u6743\uff08\u53ef\u80fd\u88ab\u5c4f\u853d\u6216\u79bb\u7ebf\u67e5\u4e0d\u5230\u53d1\u5e03\u8005\uff09\uff0c\u8bf7\u5230\u4e3b\u83dc\u5355\u5b98\u65b9\u300cMod \u7ba1\u7406\u300d\u67e5\u770b\u8be6\u60c5\u3002</div>'
        : '<div class="__mc-m-sec"><div class="__mc-m-txt">\u8c03\u7528\u6e38\u620f\u539f\u751f <code>ModScriptConsent.Confirm</code> \u5199\u5165\u6388\u6743\u8bb0\u5f55\uff0c\u4e0e\u4e3b\u83dc\u5355\u5b98\u65b9\u300cMod \u7ba1\u7406\u300d\u5b8c\u5168\u540c\u6b65\u3002</div></div>')
      + '<div class="__mc-m-acts">'
      +   '<button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u6682\u4e0d\u542f\u7528</button>'
      +   '<button type="button" class="__mc-btn __mc-btn-pri" data-mact="ws-script-ok"' + (cant ? ' disabled' : '') + '>' + icSvg('check') + '\u786e\u8ba4\u6388\u6743\u5e76\u542f\u7528</button>'
      + '</div>');
    var ok = S.mdl && S.mdl.querySelector('[data-mact="ws-script-ok"]');
    if (ok) ok.addEventListener('click', function (e) {
      e.stopPropagation();
      keepInStFilter(m.guid);
      window.__mcOutbox.push({ type: 'MC_WS_CONFIRM_SCRIPT', guid: m.guid });
      closeModal();
    });
  }

  function updModalRealHtml(r) {
    var isInst = r.local == null || r.status === 'install';
    var verb = repoVerbOf(r);
    var isPv = r.stage === 'preview';
    var isWs = r.kind === 'ws';
    var h = '<h3>' + chipHtml('blue', icSvg('up')) + verb + ' \u00b7 ' + esc(r.name) + '</h3>'
      + '<div class="__mc-ver-cmp"><span>' + esc(r.local ? 'v' + r.local : '\u672a\u5b89\u88c5') + '</span>'
      + '<span style="color:var(--mc-tx-3)">\u2192</span>'
      + '<span style="color:var(--mc-amber)">v' + esc(r.remote) + '</span>'
      + kindBadgeHtml(isWs ? 'ws' : 'bep')
      + (isPv ? stageTagHtml('preview') : '') + '</div>';
    if (isPv) h += '<div class="__mc-pv-note">\u8fd9\u662f\u9884\u89c8\u7248\uff0c\u53ef\u80fd\u4e0d\u7a33\u5b9a\uff0c\u9047\u5230\u95ee\u9898\u8bf7\u53cd\u9988\u7ed9\u4f5c\u8005\u3002</div>';
    if (isInst) h += usageIntroHtml(r.guid);
    else if (r.notes) h += notesSecHtml(r.notes);
    h += '<div class="__mc-m-sec"><div class="__mc-m-txt">\u4e0b\u8f7d\u5e76\u6821\u9a8c\u540e\u6682\u5b58\uff0c<b style="color:var(--mc-tx-1)">\u91cd\u542f\u6e38\u620f</b>\u65f6\u81ea\u52a8\u66ff\u6362'
      + (isWs ? '\u6574\u4e2a <code>Mods/' + esc(r.folder || r.repoKey) + '/</code> \u76ee\u5f55' : '\uff08\u4e0d\u4fdd\u7559\u65e7\u7248\uff09') + '\u3002</div></div>'
      + '<div class="__mc-m-acts">'
      + (r.guid && r.guid !== SELF_GUID
        ? '<button type="button" class="__mc-btn __mc-btn-mini" data-mact="versel">\u9009\u62e9\u7248\u672c</button>'
        : '')
      + '<button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u53d6\u6d88</button>'
      + '<button type="button" class="__mc-btn ' + (isInst ? '__mc-btn-blue' : '__mc-btn-pri')
      + '" data-mact="doupd" data-repo="' + esc(r.repoKey) + '">'
      + icSvg('down') + esc(verb === '\u5b89\u88c5' ? '\u5b89\u88c5 v' : verb + '\u5230 v') + esc(r.remote) + '</button></div>';
    return h;
  }

  /* ---- v2.2.0：notes 发版说明渲染。2026-11-21 起改为轻量 markdown 预览：
   * 先整段 esc（防 XSS），再识别标题/加粗/行内代码/无序与有序列表；不引外部库。
   * 覆盖 CHANGELOG 节实际用到的语法，未知语法按段落原文显示。 ---- */
  function mdInline(s) {
    return esc(s)
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
  }

  function mdHtml(md) {
    var lines = String(md || '').split(/\r?\n/), h = '', inList = false;
    function closeList() { if (inList) { h += '</div>'; inList = false; } }
    for (var i = 0; i < lines.length; i++) {
      var t = lines[i].trim();
      if (!t) { closeList(); h += '<div class="__mc-md-gap"></div>'; continue; }
      if (/^###\s+/.test(t)) { closeList(); h += '<div class="__mc-md-h3">' + mdInline(t.replace(/^###\s+/, '')) + '</div>'; continue; }
      if (/^##\s+/.test(t)) { closeList(); h += '<div class="__mc-md-h2">' + mdInline(t.replace(/^##\s+/, '')) + '</div>'; continue; }
      if (/^#\s+/.test(t)) { closeList(); h += '<div class="__mc-md-h2">' + mdInline(t.replace(/^#\s+/, '')) + '</div>'; continue; }
      if (/^[-*]\s+/.test(t) || /^\d+[.)]\s+/.test(t)) {
        if (!inList) { h += '<div class="__mc-md-ul">'; inList = true; }
        h += '<div class="__mc-md-li">' + mdInline(t.replace(/^[-*]\s+/, '').replace(/^\d+[.)]\s+/, '')) + '</div>';
        continue;
      }
      closeList();
      h += '<div class="__mc-md-p">' + mdInline(t) + '</div>';
    }
    closeList();
    return h;
  }

  function notesSecHtml(notes) {
    return '<div class="__mc-m-sec"><div class="__mc-m-h">\u66f4\u65b0\u5185\u5bb9</div>'
      + '<div class="__mc-md">' + mdHtml(notes) + '</div></div>';
  }

  function usageIntroHtml(guid) {
    var u = usageOf(guid, findMod(guid)); // mcSpec 2：已装 mod 用清单 usage；USAGE 表（现已清空）兜底
    if (!u) {
      /* 未安装套件 mod 无清单 usage——回落快照行 desc（roster 最小行/已装行都带），
       * 仍无才给通用一句话（v2.2.0 功能说明段语义尽可能保留） */
      var m = findMod(guid);
      var txt = (m && m.desc)
        ? esc(m.desc)
        : '\u751f\u5b58\u65e5\u5fd7\u5957\u4ef6\u6a21\u7ec4\uff08\u672c\u5730\u7ef4\u62a4\uff09\uff0c\u88c5\u597d\u5373\u751f\u6548\uff0c\u53c2\u6570\u5728\u914d\u7f6e\u9875\u8c03\u6574\u3002';
      return '<div class="__mc-m-sec"><div class="__mc-m-h">\u529f\u80fd\u8bf4\u660e</div>'
        + '<div class="__mc-m-txt">' + txt + '</div></div>';
    }
    var h = '<div class="__mc-m-sec"><div class="__mc-m-h">\u529f\u80fd\u8bf4\u660e</div>'
      + '<div class="__mc-m-txt">' + esc(u.i);
    var ls = u.secs && u.secs.length ? u.secs[0].ls : [];
    var n = Math.min(3, ls.length);
    for (var i = 0; i < n; i++) h += '<br>' + (i + 1) + '. ' + esc(ls[i]);
    return h + '</div></div>';
  }

  /* ---- v2.2.0：可用更新列表弹窗（MC_UPDATES_READY——手动检查完成后弹）：
   * 勾选（默认全选）+ 版本对比 + details 展开发版说明 + 「更新所选」→ MC_UPD_SELECTED。
   * 零勾选禁用主钮（不发消息）；弹窗被关 = 放弃，再入口 = 头部「检查更新」60s 冷却重查。 ---- */
  function updListModalHtml(rows) {
    var h = '<h3>' + chipHtml('blue', icSvg('up')) + '\u53ef\u7528\u66f4\u65b0</h3>'
      + '<div class="__mc-m-sub">\u52fe\u9009\u8981\u66f4\u65b0\u7684 mod\uff0c\u5c55\u5f00\u53ef\u770b\u53d1\u7248\u8bf4\u660e\uff1b\u4e0b\u8f7d\u5b8c\u91cd\u542f\u6e38\u620f\u540e\u4e00\u5e76\u751f\u6548\u3002</div>'
      + '<div class="__mc-m-sec">';
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      h += '<div style="padding:6px 0;border-bottom:1px solid rgba(255,255,255,.06)">'
        + '<label style="display:flex;align-items:center;gap:8px;cursor:pointer">'
        + '<input type="checkbox" data-updsel="' + esc(r.repoKey) + '" checked>'
        + '<b style="color:#e8e6e0">' + esc(r.name) + '</b>'
        + '<span style="color:#8a90a0;font-size:11px">v' + esc(r.local || '?') + '</span>'
        + '<span style="color:#6b7180">\u2192</span>'
        + '<span style="display:inline-flex;align-items:baseline"><span style="color:#60a5fa;font-size:12px">v' + esc(r.remote) + '</span>' + stageTagHtml(r.stage) + '</span></label>';
      if (r.notes) h += '<details style="margin:4px 0 0 26px"><summary style="cursor:pointer;color:#8a90a0;font-size:11px;user-select:none">\u53d1\u7248\u8bf4\u660e</summary>'
        + '<div class="__mc-md" style="padding:4px 0 2px">' + mdHtml(r.notes) + '</div></details>';
      h += '</div>';
    }
    h += '</div>'
      + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u53d6\u6d88</button>'
      + '<button type="button" class="__mc-btn __mc-btn-pri" data-mact="updgo" id="__mc_updgo">\u66f4\u65b0\u6240\u9009 (' + rows.length + ')</button></div>';
    return h;
  }

  function openUpdListModal(rows) {
    if (!rows || !rows.length) return;
    /* 有在开弹窗（卸载确认/冲突详情/下载进度等）不顶掉——降级 toast，再入口=侧栏图标/重查 */
    if (modalOpen()) {
      toastRaw('\u6709\u53ef\u7528\u66f4\u65b0', '\u5171 ' + rows.length + ' \u4e2a mod \u53ef\u66f4\u65b0\uff0c\u5173\u6389\u5f53\u524d\u7a97\u53e3\u540e\u91cd\u65b0\u68c0\u67e5\u53ef\u89c1\u5217\u8868', 'info');
      return;
    }
    openModal(updListModalHtml(rows)); /* openModal 无返回值——成功与否以 S.mdl 判定（终审 Critical 修） */
    var mdl = S.mdl;
    if (!mdl) return;
    var boxes = mdl.querySelectorAll('input[data-updsel]');
    var go = mdl.querySelector('#__mc_updgo');
    if (!go) return;
    function sync() {
      var n = 0;
      for (var i = 0; i < boxes.length; i++) if (boxes[i].checked) n++;
      go.textContent = '\u66f4\u65b0\u6240\u9009 (' + n + ')';
      go.disabled = n === 0; /* 零勾选禁用——不发消息 */
    }
    for (var i = 0; i < boxes.length; i++) boxes[i].addEventListener('change', sync);
    go.addEventListener('click', function (e) {
      e.stopPropagation();
      var sel = [];
      for (var j = 0; j < boxes.length; j++)
        if (boxes[j].checked) sel.push(boxes[j].getAttribute('data-updsel'));
      if (!sel.length) return;
      window.__mcOutbox.push({ type: 'MC_UPD_SELECTED', repos: sel });
      closeModal();
      toastRaw('\u5f00\u59cb\u66f4\u65b0', '\u6240\u9009 ' + sel.length + ' \u4e2a mod \u4f9d\u6b21\u4e0b\u8f7d\uff0c\u5b8c\u6210\u540e\u91cd\u542f\u751f\u6548', 'info');
    });
  }

  /* 确认后的进度态弹窗（MC_DL 就地更新，不重建弹窗；v3 精简） */
  function updModalDlHtml(r, dl) {
    var chip = chipHtml('blue', icSvg('up'));
    var st = dl ? dl.stage : 'down';
    var pct = dl && typeof dl.pct === 'number' ? dl.pct : 0;
    return '<h3>' + chip + repoVerbOf(r) + ' \u00b7 ' + esc(r.name) + '</h3>'
      + '<div class="__mc-m-sec"><div class="__mc-m-h">\u8fdb\u884c\u4e2d</div>'
      + '<div class="__mc-m-txt" id="__mc_dltx">' + esc(dlStageText(st, pct)) + '</div>'
      + '<div class="__mc-dlbar"><i id="__mc_dlfill" style="width:' + (st === 'down' ? pct : 100) + '%"></i></div></div>'
      + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u9690\u85cf</button></div>';
  }

  function updModalDoneHtml(r) {
    return '<h3>' + chipHtml('amber', icSvg('pend')) + '\u5df2\u5c31\u7eea \u00b7 ' + esc(r.name) + '</h3>'
      + '<div class="__mc-m-sec"><div class="__mc-m-txt">\u5df2\u4e0b\u8f7d\u5e76\u6821\u9a8c\u3002<b style="color:#e8e6e0">\u91cd\u542f\u6e38\u620f</b>\u540e\u81ea\u52a8\u66ff\u6362\u3002</div></div>'
      + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-pri __mc-btn-mini" data-mact="close">\u5173\u95ed</button></div>';
  }

  function updModalErrHtml(r, err) {
    return '<h3>' + chipHtml('red', icSvg('warn')) + repoVerbOf(r) + '\u5931\u8d25 \u00b7 ' + esc(r.name) + '</h3>'
      + '<div class="__mc-risk">' + esc(err || '\u672a\u77e5\u9519\u8bef') + '</div>'
      + '<div class="__mc-m-sec"><div class="__mc-m-txt">\u6ca1\u6709\u505a\u4efb\u4f55\u66f4\u6539\uff0c\u7a0d\u540e\u53ef\u91cd\u8bd5\u3002</div></div>'
      + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u5173\u95ed</button></div>';
  }

  /* 侧栏 ↑/⚠橙 图标 → 确认弹窗（按 guid 对照最近 MC_REPO_DATA；无数据回退 toast） */
  function openUpdModal(m) {
    var r = m ? repoRowOfGuid(m.guid) : null;
    /* 只在真有新版本时弹确认窗：面板整块在 clickThrough 全屏矩形内，头部版本区平态（已是最新、
     * 无 ↑黄）也点得到——不设闸会弹出「2.5.3 → 2.5.3 / 更新到 2.5.3」的同版本更新窗（C#
     * RepoActionable 仍会拒，但弹窗本身误导）。已是最新 → toast 说明。 */
    if (r && r.status !== 'ok' && r.remote != null && !r.pending) openRepoModal(r);
    else if (r && r.status === 'ok' && r.remote != null) toastRaw('\u5df2\u662f\u6700\u65b0\u7248\u672c v' + (r.local || ''), '', 'info');
    else toastRaw('\u6682\u65e0\u66f4\u65b0\u4fe1\u606f', '\u5148\u70b9\u53f3\u4e0a\u300c\u68c0\u67e5\u66f4\u65b0\u300d\u67e5\u4e00\u6b21', 'info');
  }

  /* 仓库行/图标共用的确认弹窗：确认 → MC_UPD/MC_INST 入 outbox → 弹窗转进度态 */
  function openRepoModal(r) {
    if (r && r.kind === 'ws' && (r.local == null || r.status === 'install')) {
      openWsInstallModal(findMod(r.guid) || { guid: r.guid, name: r.name, folder: r.folder, workshopItem: r.workshopItem, kind: 'ws' }, r);
      return;
    }
    openModal(updModalRealHtml(r));
    if (!S.mdl) return;
    S.mdlRepoKey = r.repoKey;
    /* 任务 13：「选择版本」→ 版本弹窗（openModal 复用同一弹窗壳，mdlRepoKey 随 openModal 清） */
    var vs = S.mdl.querySelector('[data-mact="versel"]');
    if (vs) vs.addEventListener('click', function (e) {
      e.stopPropagation();
      openVerModal(r);
    });
    var go = S.mdl.querySelector('[data-mact="doupd"]');
    if (!go) return;
    go.addEventListener('click', function (e) {
      e.stopPropagation();
      var row = repoRowOf(S.mdlRepoKey);
      if (!row) return;
      if (row.guid) keepInStFilter(row.guid);
      window.__mcOutbox.push({
        type: (row.local == null || row.status === 'install') ? 'MC_INST' : 'MC_UPD',
        repoKey: row.repoKey,
      });
      if (setModal(updModalDlHtml(row, null))) {
        var tx = S.mdl.querySelector('#__mc_dltx');
        if (tx) tx.textContent = '\u51c6\u5907\u4e0b\u8f7d\u2026';
      }
    });
  }

  /* ================= 套件名单单源任务 13：版本选择弹窗（spec 2026-11-21 §6） =================
   * MC_VER_GET {repoKey} → MC_VER_DATA {repoKey,current,versions:[{v,date,notes}]}（台账发布侧
   * 最新在前，照收到的顺序渲染；current=null=未安装，无「使用中」标记）。每行「安装此版本」→
   * MC_UPD_VER {repoKey,version}（version=台账行 v 原文，同版重装/安装旧版/装新版皆可）；
   * 低于 current（verCmp 语义比较，任一不可解析=不判方向直发）先降级红字二次确认；发送后弹窗
   * 就地转下载进度态（S.mdlRepoKey 置归属，MC_DL 就地更新——同 openRepoModal 链）。
   * 5s 未回包 → 「版本列表读取失败」壳；C# 拉取失败路径只推 MC_TOAST（Kind 6），超时兜底
   * 覆盖消息丢失场景。自身（SELF_GUID）不提供该入口（brief 拍板）。 */
  function verCmp(a, b) {
    if (!a || !b) return null;
    var pa = String(a).split('.'), pb = String(b).split('.');
    var n = Math.max(pa.length, pb.length);
    for (var i = 0; i < n; i++) {
      var x = pa[i] || '0', y = pb[i] || '0';
      if (!/^\d+$/.test(x) || !/^\d+$/.test(y)) return null; // 非纯数字段（预发布等）不判方向
      if (x !== y) return +x < +y ? -1 : 1;
    }
    return 0;
  }

  function clearVerTimer() {
    if (verTimer != null) { clearTimeout(verTimer); verTimer = null; }
  }

  function verLoadingHtml(name) {
    return '<h3>' + chipHtml('blue', icSvg('up')) + '\u7248\u672c \u00b7 ' + esc(name) + '</h3>'
      + '<div class="__mc-m-sub">\u8bfb\u53d6\u7248\u672c\u5217\u8868\u2026</div>'
      + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u53d6\u6d88</button></div>';
  }

  function verErrHtml(name) {
    return '<h3>' + chipHtml('red', icSvg('warn')) + '\u7248\u672c \u00b7 ' + esc(name) + '</h3>'
      + '<div class="__mc-m-sub">\u7248\u672c\u5217\u8868\u8bfb\u53d6\u5931\u8d25\uff0c\u7a0d\u540e\u518d\u8bd5</div>'
      + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u5173\u95ed</button></div>';
  }

  function verListHtml(d) {
    var h = '<h3>' + chipHtml('blue', icSvg('up')) + '\u7248\u672c \u00b7 ' + esc(d.name) + '</h3>'
      + '<div class="__mc-m-sub">\u9009\u62e9\u8981\u5b89\u88c5\u7684\u7248\u672c\uff1b\u4f4e\u4e8e\u5f53\u524d\u7248\u672c\u9700\u4e8c\u6b21\u786e\u8ba4\uff0c\u4e0b\u8f7d\u5b8c\u91cd\u542f\u6e38\u620f\u540e\u751f\u6548\u3002\u70b9\u773c\u775b\u56fe\u6807\u67e5\u770b\u66f4\u65b0\u8bf4\u660e\u3002</div>'
      + '<div class="__mc-m-sec">';
    var acts = '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u5173\u95ed</button></div>';
    if (!d.versions.length) return h + '<div class="__mc-m-txt">\u6682\u65e0\u7248\u672c\u8bb0\u5f55\u3002</div></div>' + acts;
    for (var i = 0; i < d.versions.length; i++) {
      var it = d.versions[i] || {};
      var cur = d.current != null && String(it.v).toLowerCase() === String(d.current).toLowerCase();
      h += '<div class="__mc-ver-row">'
        + '<div class="__mc-ver-main"><span style="display:inline-flex;align-items:baseline"><b style="color:#e8e6e0">v' + esc(it.v) + '</b>' + stageTagHtml(it.stage) + '</span>'
        + (it.date ? '<span class="__mc-ver-date">' + esc(it.date) + '</span>' : '')
        + (cur ? '<span class="__mc-ver-cur">\u2713 \u4f7f\u7528\u4e2d</span>' : '')
        + '</div><div class="__mc-ver-acts">'
        + (it.notes
          ? '<button type="button" class="__mc-iconbtn" data-vnote="' + esc(it.v) + '" title="\u67e5\u770b\u66f4\u65b0\u8bf4\u660e" aria-label="\u67e5\u770b\u66f4\u65b0\u8bf4\u660e">' + icSvg('eye') + '</button>'
          : '')
        + '<button type="button" class="__mc-iconbtn __mc-iconbtn-pri" data-ver="' + esc(it.v) + '" title="\u5b89\u88c5\u6b64\u7248\u672c" aria-label="\u5b89\u88c5\u6b64\u7248\u672c">' + icSvg('down') + '</button>'
        + '</div></div>';
    }
    return h + '</div>' + acts;
  }

  /* 更新说明详情：markdown 预览（列表不再塞原文，避免长说明撑破弹窗/横向滚动） */
  function showVerNotes(v) {
    if (!verData || !v) return;
    var it = null;
    for (var i = 0; i < verData.versions.length; i++)
      if (verData.versions[i] && String(verData.versions[i].v) === String(v)) { it = verData.versions[i]; break; }
    if (!it) return;
    if (!setModal('<h3>' + chipHtml('blue', icSvg('up')) + '\u66f4\u65b0\u8bf4\u660e \u00b7 v' + esc(it.v) + '</h3>'
      + (it.date ? '<div class="__mc-m-sub">' + esc(it.date) + '</div>' : '')
      + '<div class="__mc-md">' + (it.notes ? mdHtml(it.notes) : '<div class="__mc-md-p">\u8be5\u7248\u672c\u6ca1\u6709\u8bf4\u660e\u3002</div>') + '</div>'
      + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="verback">\u8fd4\u56de</button>'
      + '<button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u5173\u95ed</button></div>')) return;
    var back = S.mdl.querySelector('[data-mact="verback"]');
    if (back) back.addEventListener('click', function (e) { e.stopPropagation(); renderVerList(); });
  }

  function renderVerList() {
    if (!verData) return;
    if (!setModal(verListHtml(verData))) return;
    var btns = S.mdl.querySelectorAll('[data-ver]');
    for (var i = 0; i < btns.length; i++)
      btns[i].addEventListener('click', function (e) {
        e.stopPropagation();
        verPick(this.getAttribute('data-ver'));
      });
    var eyes = S.mdl.querySelectorAll('[data-vnote]');
    for (var j = 0; j < eyes.length; j++)
      eyes[j].addEventListener('click', function (e) {
        e.stopPropagation();
        showVerNotes(this.getAttribute('data-vnote'));
      });
  }

  function verPick(v) {
    if (!verData || !v) return;
    /* 低于当前版本先二次确认（旧版写档兼容风险）；同版=修复重装、更高/未安装=直发 */
    if (verData.current != null && verCmp(v, verData.current) < 0) { showVerConfirm(v); return; }
    verSend(v);
  }

  /* 降级确认（红字文案 brief 逐字口径）；「返回」回列表可重选，「仍要安装」直发（C# 只过链闸） */
  function showVerConfirm(v) {
    var pv = false;
    for (var i = 0; verData && i < verData.versions.length; i++)
      if (verData.versions[i] && String(verData.versions[i].v) === String(v)) pv = verData.versions[i].stage === 'preview';
    if (!setModal('<h3>' + chipHtml('red', icSvg('warn')) + '\u5b89\u88c5\u65e7\u7248\u672c \u00b7 ' + esc(verData.name) + '</h3>'
      + '<div class="__mc-kv" style="padding:2px 0 0;align-items:baseline"><span class="__mc-kvv">' + esc(verData.current || '?') + '</span>'
      + '<span style="color:#6b7180">\u2193</span>'
      + '<span class="__mc-kvv" style="color:#f87171;font-size:14px">' + esc(v) + '</span>' + (pv ? stageTagHtml('preview') : '') + '</div>'
      + '<div class="__mc-risk">\u65e7\u7248\u672c\u53ef\u80fd\u4e0d\u9002\u914d\u5f53\u524d\u6e38\u620f\u7248\u672c\uff0c\u5b58\u6863\u7531\u65b0\u7248\u5199\u8fc7\uff0c\u5efa\u8bae\u5148\u5907\u4efd\u5b58\u6863</div>'
      + '<div class="__mc-m-sec"><div class="__mc-m-txt">\u4e0b\u8f7d\u5e76\u6821\u9a8c\u540e\u6682\u5b58\uff0c<b style="color:#e8e6e0">\u91cd\u542f\u6e38\u620f</b>\u65f6\u81ea\u52a8\u66ff\u6362\u3002</div></div>'
      + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="verback">\u8fd4\u56de</button>'
      + '<button type="button" class="__mc-btn __mc-btn-danger" data-mact="vergo">\u4ecd\u8981\u5b89\u88c5 v' + esc(v) + '</button></div>')) return;
    var back = S.mdl.querySelector('[data-mact="verback"]');
    var go = S.mdl.querySelector('[data-mact="vergo"]');
    if (back) back.addEventListener('click', function (e) { e.stopPropagation(); renderVerList(); });
    if (go) go.addEventListener('click', function (e) { e.stopPropagation(); verSend(v); });
  }

  /* 发送 MC_UPD_VER：version=台账行 v 原文；发送后弹窗就地转下载进度态（MC_DL 接管）。
   * 行查不到（repoData 已变，理论不可达——入口即要求仓行在场）→ 只发消息并收弹窗。 */
  function verSend(v) {
    if (!verData) return;
    var key = verData.repoKey;
    window.__mcOutbox.push({ type: 'MC_UPD_VER', repoKey: key, version: v });
    ST.verKey = null; clearVerTimer(); verData = null;
    var row = repoRowOf(key);
    S.mdlRepoKey = key;
    if (row && setModal(updModalDlHtml(row, null))) {
      var tx = S.mdl.querySelector('#__mc_dltx');
      if (tx) tx.textContent = '\u51c6\u5907\u4e0b\u8f7d\u2026';
    } else closeModal();
  }

  /* 版本弹窗入口（m=mod 行或仓库行——统一按 guid 对照 repoRowOfGuid 取仓键；自身拒绝） */
  function openVerModal(m) {
    if (!m || m.guid === SELF_GUID) return;
    var r = repoRowOfGuid(m.guid);
    if (!r) return;
    var name = r.name || m.name || r.repoKey;
    ST.verKey = r.repoKey; verData = null;
    openModal(verLoadingHtml(name));
    window.__mcOutbox.push({ type: 'MC_VER_GET', repoKey: r.repoKey });
    clearVerTimer();
    verTimer = setTimeout(function () {
      verTimer = null;
      if (ST.verKey !== r.repoKey) return; // 已换目标/已收包/已关弹窗
      ST.verKey = null; verData = null;
      if (modalOpen() && S.mdl) setModal(verErrHtml(name));
    }, 5000);
  }

  /* MC_VER_DATA 到达：陈旧包丢弃（verKey 已换/已关）；台账存 verData 供确认「返回」重渲 */
  function onVerData(ev) {
    if (ST.verKey == null || ev.repoKey !== ST.verKey) return;
    ST.verKey = null; clearVerTimer();
    if (!modalOpen() || !S.mdl) return; // 用户已关弹窗：只清状态
    var row = repoRowOf(ev.repoKey);
    verData = {
      repoKey: ev.repoKey,
      name: (row && row.name) || ev.repoKey,
      current: ev.current || null,
      versions: ev.versions || [],
    };
    renderVerList();
  }

  function setModal(html) {
    if (!S.mdl || !S.mbg || !S.mbg.isConnected) return false;
    S.mdl.innerHTML = html;
    var closes = S.mdl.querySelectorAll('[data-mact="close"]');
    for (var i = 0; i < closes.length; i++)
      closes[i].addEventListener('click', function (e) { e.stopPropagation(); closeModal(); });
    return true;
  }

  function openModal(html, cls) {
    if (!setModal(html)) return;
    S.mdlRepoKey = null; // 通用弹窗清归属（openRepoModal 随后置回；防陈旧 MC_DL 改写其他弹窗）
    S.mdl.className = cls ? '__mc-modal ' + cls : '__mc-modal';
    S.mbg.className = '__mc-modal-bg __mc-show';
  }

  function closeModal() {
    if (S.mbg) S.mbg.className = '__mc-modal-bg';
    ST.cfGuid = null; clearCfTimer(); // v2 任务 11：关弹窗=放弃未到的冲突详情（防陈旧回包误渲染）
    ST.patchOpen = false; ST.scanWait = false; // v2 任务 12：碰撞汇总弹窗态随关清
    ST.verKey = null; clearVerTimer(); verData = null; // 任务 13：版本列表等待随关清（防陈旧回包误渲染）
  }

  function modalOpen() {
    return !!(S.mbg && S.mbg.className.indexOf('__mc-show') !== -1);
  }

  function pendMeta(p) {
    var labels = p && p.labels ? p.labels : [];
    var applied = p && p.applied ? p.applied : null;
    var items = p && p.items ? p.items : [];
    var hasUndo = labels.length > 0 || !!applied;
    var needsReboot = hasUndo;
    if (!needsReboot) {
      for (var i = 0; i < items.length; i++)
        if (items[i] && items[i].badge !== 'reload') { needsReboot = true; break; }
    }
    return { labels: labels, applied: applied, items: items, hasUndo: hasUndo, needsReboot: needsReboot, reloadOnly: !needsReboot && items.length > 0 };
  }

  /* 底部待生效条（MC_PENDING_SUMMARY{n,labels,applied?,items?}；显示 = labels/applied/items
   * 任一在场——v2.2.0 items 含 cfg 会话档（参数修改）。计数优先 items（含参数项）。
   * 仅含读档生效参数（reloadOnly）时改蓝色读档提醒并隐藏「撤销」「立即重启」两钮；
   * 仅含重启参数（无 pending.json）时保留「立即重启」、隐藏无效的「撤销」。 */
  function renderPending() {
    if (!S.pendEl || !S.pendEl.isConnected) return;
    var pm = pendMeta(ST.pend);
    if (!pm.labels.length && !pm.applied && !pm.items.length) {
      S.pendEl.className = '__mc-pending';
      return;
    }
    S.pendEl.className = '__mc-pending __mc-show'
      + (pm.reloadOnly ? ' __mc-pend-reload' : (pm.labels.length || pm.items.length ? '' : ' __mc-weak'));
    var icEl = S.pendEl.querySelector('.__mc-pend-ic');
    if (icEl) icEl.innerHTML = icSvg(pm.reloadOnly ? 'folder' : 'pend');
    var undoBtn = S.pendEl.querySelector('[data-x="undo"]');
    var rebBtn = S.pendEl.querySelector('[data-x="reboot"]');
    if (undoBtn) undoBtn.style.display = pm.hasUndo ? '' : 'none';
    if (rebBtn) rebBtn.style.display = pm.needsReboot ? '' : 'none';
    if (!S.pendTx) return;
    var h = '';
    var n = pm.items.length || pm.labels.length; /* 新协议 items（含 cfg）优先；旧协议回退 labels */
    if (n) {
      h += esc(pm.reloadOnly
        ? ('\u5f85\u8bfb\u6863\u751f\u6548 ' + n + ' \u9879\uff08\u53c2\u6570\u4fee\u6539\uff09\u00b7 \u91cd\u8fdb\u5b58\u6863\u540e\u5e94\u7528 \u00b7 \u70b9\u51fb\u67e5\u770b\u660e\u7ec6')
        : ('\u5f85\u751f\u6548 ' + n + ' \u9879\uff08' + (pm.labels.length ? pm.labels.join(' \u00b7 ') : '\u53c2\u6570\u4fee\u6539') + '\uff09\u00b7 \u70b9\u51fb\u67e5\u770b\u660e\u7ec6'));
    }
    if (pm.applied)
      h += (h ? ' \u00b7 ' : '') + '<span style="color:#8a90a0">' + esc(pm.applied) + '</span>';
    S.pendTx.innerHTML = h;
  }

  /* v2.2.0：待生效明细弹窗（底条点击）——items 分组行渲染（mod + 操作说明 + 生效时机徽标：
   * reload=读档后生效 / reboot·其余=重启后生效）；cfg 行不参与撤销（已落盘，撤销钮语义在
   * 底条弹窗外）。旧协议（无 items）降级渲染 labels 文本。 */
  function openPendModal() {
    var p = ST.pend;
    if (!p) return;
    var pm = pendMeta(p);
    var items = pm.items;
    var subTx = pm.reloadOnly
      ? '\u91cd\u65b0\u8bfb\u6863\u540e\u5373\u53ef\u751f\u6548\uff0c\u65e0\u9700\u91cd\u542f\u6e38\u620f\u3002'
      : '\u91cd\u542f\u6e38\u620f\u540e\u7edf\u4e00\u5e94\u7528\uff1b\u53c2\u6570\u7c7b\u6309\u63d0\u793a\u8bfb\u6863\u6216\u91cd\u542f\u751f\u6548\u3002';
    var h = '<h3>' + chipHtml(pm.reloadOnly ? 'blue' : 'amber', icSvg(pm.reloadOnly ? 'folder' : 'pend')) + '\u5f85\u751f\u6548\u660e\u7ec6</h3>'
      + '<div class="__mc-m-sub">' + subTx + '</div>';
    if (items.length) {
      h += '<div class="__mc-m-sec">';
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        var badgeTx = it.badge === 'reload' ? '\u8bfb\u6863\u540e\u751f\u6548' : '\u91cd\u542f\u540e\u751f\u6548';
        var badgeColor = it.badge === 'reload' ? '#5eead4' : '#fbbf24';
        h += '<div style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid rgba(255,255,255,.06)">'
          + '<b style="color:#e8e6e0;min-width:64px">' + esc(it.mod || (it.kind === 'order' ? '\u5168\u5c40' : '\uff1f')) + '</b>'
          + '<span style="color:#b6bccb;font-size:11px;flex:1">' + esc(it.label) + '</span>'
          + '<span style="font-size:10px;color:' + badgeColor + ';white-space:nowrap">' + badgeTx + '</span></div>';
      }
      var footNote = pm.hasUndo
        ? '\u64a4\u9500\u53ea\u4f5c\u7528\u4e8e\u66f4\u65b0/\u5378\u8f7d/\u6392\u5e8f\uff1b\u53c2\u6570\u4fee\u6539\u4e0d\u56de\u6eda\uff0c\u9700\u624b\u52a8\u6539\u56de\u3002'
        : '\u53c2\u6570\u4fee\u6539\u5df2\u5199\u5165 cfg\uff0c\u5982\u9700\u6539\u56de\u8bf7\u624b\u52a8\u8c03\u6574\u3002';
      h += '</div>'
        + '<div class="__mc-m-txt" style="font-size:11px;color:#8a90a0;padding:4px 0">' + footNote + '</div>';
    } else {
      var labels2 = pm.labels;
      h += '<div class="__mc-m-sec"><div class="__mc-m-txt">'
        + (labels2.length ? esc(labels2.join(' \u00b7 ')) : esc(pm.applied || '\u2014')) + '</div></div>';
    }
    h += '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u5173\u95ed</button></div>';
    openModal(h);
  }

  /* v2 任务 13：一键重启确认弹窗（原型无此弹窗，文案自定；brief 逐字口径
   * "将退出游戏并在约 10 秒后自动重启以应用 N 项待生效操作。未保存的对局进度会丢失。"）。
   * 确认 → MC_RESTART 入 outbox 并关弹窗；结果 toast 由 C# 回推（拉起成功="正在重启游戏…"、
   * 失败=报错且游戏不退出）。n=0（仅中性档"生效中"）时文案去掉"N 项待生效操作"，
   * 仍允许重启（应用加载序/重置现场）。 */
  function openRebootModal() {
    var n = ST.pend && ST.pend.n ? ST.pend.n : 0;
    openModal('<h3>' + chipHtml('amber', icSvg('pend')) + '\u7acb\u5373\u91cd\u542f</h3>'
      + '<div class="__mc-m-sub">\u9000\u51fa\u6e38\u620f\uff0c\u7ea6 10 \u79d2\u540e\u81ea\u52a8\u56de\u6765\u3002</div>'
      + '<div class="__mc-risk">\u672a\u4fdd\u5b58\u7684\u5bf9\u5c40\u8fdb\u5ea6\u4f1a\u4e22\u5931\u3002</div>'
      + (n > 0 ? '<div class="__mc-m-sec"><div class="__mc-m-txt">\u91cd\u542f\u540e\u81ea\u52a8\u5e94\u7528 ' + n + ' \u9879\u5f85\u751f\u6548\u64cd\u4f5c\u3002</div></div>' : '')
      + '<div class="__mc-m-acts"><button type="button" class="__mc-btn __mc-btn-mini" data-mact="close">\u53d6\u6d88</button>'
      + '<button type="button" class="__mc-btn __mc-btn-pri" data-mact="doreboot">\u786e\u8ba4\u91cd\u542f</button></div>');
    if (!S.mdl) return;
    var go = S.mdl.querySelector('[data-mact="doreboot"]');
    if (!go) return;
    go.addEventListener('click', function (e) {
      e.stopPropagation();
      window.__mcOutbox.push({ type: 'MC_RESTART' });
      closeModal();
    });
  }

  /* v3：底部「补丁碰撞 N 组」按钮文案/显隐（有碰撞才显示；数据=MC_SCAN_DATA.total）。 */
  function renderPatchBtn() {
    if (!S.patchBtn) return;
    var s = ST.scan, n = s && !s.error ? (s.total || 0) : 0;
    S.patchBtn.style.display = n > 0 ? '' : 'none';
    if (n > 0) {
      S.patchBtn.style.color = 'var(--mc-org)';
      S.patchBtn.style.borderColor = 'var(--mc-org-bd)';
      S.patchBtn.innerHTML = icSvg('warn') + '\u8865\u4e01\u78b0\u649e ' + n + ' \u7ec4';
    }
  }

  /* ================= 消息发送 ================= */

  function routeOf(k) {
    var i = String(k).indexOf('.');
    return i === -1 ? ['', k] : [String(k).slice(0, i), String(k).slice(i + 1)];
  }
  /* C1 修复（评审 Fix Round 1）：key 一律发**完整展示键 k 原串**（"节.键" / 联动"节.键A + 键B"），
   * section 仍发解析出的节前缀（供 C# Match 的节名前置校验）。此前剥前缀后的联动 key
   * "WidthMult + HeightMult" 在 C# Match 三候选（Key/WKeys/组合 K）全不命中——背包+柜子
   * 4 个联动滑条 MC_SET 必败。整串发后命中 it.K 分支（组合展示键逐字相等）；
   * 非联动项整串 = it.K 同样命中；ovr 走 ovrCommit 固定 section='其他'/key='Overrides'（it.Key 分支）。 */
  function sendSet(m, it, value) {
    var r = routeOf(it.k);
    window.__mcOutbox.push({ type: 'MC_SET', guid: m.guid, section: r[0], key: it.k, value: value });
  }
  function serializeOvr(m) {
    return (m.ovr || []).slice().sort(function (a, b) { return a.id - b.id; })
      .map(function (o) { return o.id + ':' + o.ms; }).join(',');
  }
  function ovrCommit(m) {
    window.__mcOutbox.push({ type: 'MC_SET', guid: m.guid, section: OVR_SECTION, key: OVR_KEY, value: serializeOvr(m) });
  }

  /* 100ms 节流（滑条连发防消息风暴）：立即发首条，100ms 窗口内后续合并为末值补发 */
  function throttleSend(id, fn) {
    var now = Date.now();
    var t = TH[id] || (TH[id] = { last: 0, timer: null, pending: null });
    if (now - t.last >= 100) {
      t.last = now; t.pending = null; fn();
    } else {
      t.pending = fn;
      if (t.timer == null) {
        t.timer = setTimeout(function () {
          var p = TH[id]; if (!p) return;
          p.timer = null; p.last = Date.now();
          var f = p.pending; p.pending = null;
          if (f) f();
        }, 100 - (now - t.last));
      }
    }
  }

  function toggleMod(guid) {
    var m = findMod(guid);
    if (!m) return;
    if (isWsMod(m)) {
      if (m.scriptPend) { openWsScriptModal(m); return; }
      keepInStFilter(guid);
      m.enabled = !m.enabled;
      renderSide(); renderCfg();
      window.__mcOutbox.push({ type: 'MC_TOGGLE_MOD', guid: guid, enabled: m.enabled });
      toastRaw((m.enabled ? '\u5df2\u542f\u7528\uff1a' : '\u5df2\u505c\u7528\uff1a') + m.name,
        '\u91cd\u542f\u6e38\u620f\u540e\u751f\u6548\uff08\u5df2\u5199\u5165 mod_state.json\uff09', 'reboot');
      return;
    }
    if (m.noToggle) return; // mcSpec 2：无总开关（锁定开关本不发，防御兼容路径）
    if (m.noEnable) { // 停用行不给启用（正式版下的预览版套件 mod）：开关已锁定，防御兼容路径
      toastRaw(m.name + ' \u662f\u9884\u89c8\u7248 mod', '\u5207\u5230\u9884\u89c8\u7248\u540e\u624d\u80fd\u542f\u7528', 'info');
      return;
    }
    keepInStFilter(guid);
    var wasDisabled = !!m.disabled; // 已停用（dll 已改名）：启用要重启才加载
    m.enabled = !m.enabled;
    renderSide(); renderCfg();
    window.__mcOutbox.push({ type: 'MC_TOGGLE_MOD', guid: guid, enabled: m.enabled });
    var tp = isTpMod(m);
    if (tp) {
      /* 停用两档（v4 白话）：软停=现在已经停了；硬停=这次还在运行；重启后都不再加载。 */
      if (m.enabled) {
        toastRaw('\u5df2\u5f00\u542f\uff1a' + m.name, '\u4e0b\u6b21\u542f\u52a8\u624d\u4f1a\u52a0\u8f7d', 'reboot');
      } else {
        toastRaw('\u5df2\u505c\u7528\uff1a' + m.name,
          m.soft ? '\u73b0\u5728\u5df2\u7ecf\u505c\u4e86 \u00b7 \u91cd\u542f\u540e\u4e0d\u518d\u52a0\u8f7d'
                 : '\u8fd9\u6b21\u8fd8\u5728\u8fd0\u884c \u00b7 \u91cd\u542f\u540e\u4e0d\u518d\u52a0\u8f7d',
          m.soft ? 'now' : 'reboot');
      }
      return;
    }
    /* 套件启停：cfg 即时生效（行为当拍停止/恢复），已挂补丁重启后才彻底下线 */
    if (m.enabled) {
      toastRaw('\u5df2\u5f00\u542f\uff1a' + m.name, wasDisabled ? '\u4e0b\u6b21\u542f\u52a8\u52a0\u8f7d' : '\u5df2\u7ecf\u751f\u6548', wasDisabled ? 'reboot' : 'now');
    } else {
      toastRaw('\u5df2\u505c\u7528\uff1a' + m.name, '\u884c\u4e3a\u5df2\u505c \u00b7 \u91cd\u542f\u540e\u5f7b\u5e95\u4e0b\u7ebf', 'now');
    }
  }

  /* ================= 右区交互 ================= */

  function syncSibling(el, v) {
    if (el.type === 'range') syncRangeTrack(el);
    var ctl = el.closest('.__mc-ctl');
    if (!ctl) return;
    var all = ctl.querySelectorAll('input');
    for (var i = 0; i < all.length; i++) {
      if (all[i] !== el) all[i].value = fmt(v);
      if (all[i].type === 'range') syncRangeTrack(all[i]);
    }
  }

  function wireCfg(cfg) {
    cfg.addEventListener('click', function (e) {
      var t = e.target;
      if (!t.closest) return;
      /* v2.0.7 / mcSpec 3 dd 下拉：点击下拉以外区域关闭已打开的弹出层 */
      if (!t.closest('.__mc-ovr-dd') && !t.closest('.__mc-ts-dd') && !t.closest('.__mc-pl-dd')) closeAllOvrDd();
      /* v3：仓库动作只保留 行内 更新·降级·安装 → 确认弹窗（back/chk/updall/repogoto 随
       * 仓库页退役；检查更新在头部按钮）。 */
      var ra = t.closest('[data-ract]');
      if (ra) {
        var ract = ra.getAttribute('data-ract');
        if (ract === 'upd' || ract === 'inst') {
          var rr = repoRowOf(ra.getAttribute('data-repo'));
          if (rr) openRepoModal(rr);
        }
        return;
      }
      /* v2 任务 10：卸载…按钮 → 拉明细确认弹窗（按钮只在 mod 详情页维护区；仍先于 curMod
       * 判空处理——停用/启用动作不在此区，仍走左列开关）。 */
      var un = t.closest('[data-act="uninst"]');
      if (un) { e.stopPropagation(); openUninstModal(un.getAttribute('data-guid')); return; }
      /* 已停用的套件 mod：「维护」区「启用」钮 = 左列开关同款 */
      var enb = t.closest('[data-act="enable"]');
      if (enb) { e.stopPropagation(); toggleMod(enb.getAttribute('data-guid')); return; }
      /* v2.0.9：使用说明按钮 → 静态弹窗（清单 usage / USAGE 表） */
      var us = t.closest('[data-act="usage"]');
      if (us) { e.stopPropagation(); openUsageModal(us.getAttribute('data-guid')); return; }
      /* 套件名单单源任务 13：维护区「版本」按钮 → 版本选择弹窗（openVerModal 按 guid 对照仓行） */
      var vb = t.closest('[data-act="ver"]');
      if (vb) { e.stopPropagation(); openVerModal(findMod(vb.getAttribute('data-guid'))); return; }
      /* 官方创意工坊 Mod 交互：本地兜底安装风险窗 / 删本地切回工坊 / Lua 脚本安全确认 / 打开 Steam 创意工坊页 */
      var wsi = t.closest('[data-act="ws-inst"]');
      if (wsi) { e.stopPropagation(); var wm1 = findMod(wsi.getAttribute('data-guid')) || curMod(); if (wm1) openWsInstallModal(wm1); return; }
      var wsd = t.closest('[data-act="ws-dedup"]');
      if (wsd) { e.stopPropagation(); var wm2 = findMod(wsd.getAttribute('data-guid')) || curMod(); if (wm2) openWsDedupModal(wm2); return; }
      var wss = t.closest('[data-act="ws-script"]');
      if (wss) { e.stopPropagation(); var wm3 = findMod(wss.getAttribute('data-guid')) || curMod(); if (wm3) openWsScriptModal(wm3); return; }
      var wso = t.closest('[data-act="open-steam"]');
      if (wso) { e.stopPropagation(); var wid = wso.getAttribute('data-ws') || ((curMod() || {}).workshopItem) || ''; if (wid) window.__mcOutbox.push({ type: 'MC_WS_OPEN', workshopItem: wid }); return; }
      /* 任务 16：错误日志视图动作（返回 / 堆栈展开收起 / 复制全部） */
      var ebk = t.closest('[data-act="errback"]');
      if (ebk) { e.stopPropagation(); closeErrView(); return; }
      var eex = t.closest('[data-act="errex"]');
      if (eex) { e.stopPropagation(); toggleErrStack(+eex.getAttribute('data-i')); return; }
      var ecp = t.closest('[data-act="errcopy"]');
      if (ecp) { e.stopPropagation(); copyErrAll(); return; }
      var m = curMod();
      if (!m) return;
      /* bool 开关 */
      var sw = t.closest('.__mc-mini-sw[data-act="set"]');
      if (sw) {
        var it = itemOf(m, +sw.getAttribute('data-g'), +sw.getAttribute('data-i'));
        if (!it) return;
        it.v = !it.v;
        sw.className = '__mc-mini-sw __mc-big' + (it.v ? ' __mc-on' : '');
        sw.setAttribute('aria-checked', String(!!it.v));
        sendSet(m, it, it.v);
        toast('\u5df2\u4fdd\u5b58\uff1a' + m.name + ' \u00b7 ' + it.l + ' = ' + (it.v ? '\u5f00' : '\u5173'), it.b);
        maybeReRenderVis(m);
        return;
      }
      /* 通用快捷键录制 / 清空 */
      var hks = t.closest('[data-act="hk-start"]');
      if (hks) {
        var hgi = +hks.getAttribute('data-g'), hii = +hks.getAttribute('data-i');
        var hit = itemOf(m, hgi, hii);
        if (hit) startHotkeyCapture(m, hit, hgi, hii);
        return;
      }
      var hkc = t.closest('[data-act="hk-clear"]');
      if (hkc) {
        var cgi = +hkc.getAttribute('data-g'), cii = +hkc.getAttribute('data-i');
        var cit = itemOf(m, cgi, cii);
        if (!cit) return;
        cit.v = 'None';
        sendSet(m, cit, 'None');
        renderCfg(true);
        toast('\u5df2\u6e05\u7a7a\uff1a' + m.name + ' \u00b7 ' + cit.l, cit.b);
        maybeReRenderVis(m);
        return;
      }
      /* 覆盖清单 dd 下拉：开/关（切换时先全局关再按需开，保证同时只有一个弹出层） */
      var ddt = t.closest('[data-act="ovr-dd-toggle"]');
      if (ddt) {
        var ddw = ddt.closest('.__mc-ovr-dd');
        var ddPop = ddw.querySelector('.__mc-ovr-dd-pop');
        var ddWasOpen = !ddPop.hidden;
        closeAllOvrDd();
        if (!ddWasOpen) ovrDdShowLv1(ddw, m);
        return;
      }
      /* dd 第 1 级：选类型 → 弹该类型动作列表（第 2 级，带搜索） */
      var ddc = t.closest('[data-act="ovr-dd-cat"]');
      if (ddc) {
        ovrDdShowLv2(ddc.closest('.__mc-ovr-dd'), m, +ddc.getAttribute('data-cat'));
        return;
      }
      /* dd 第 2 级：返回类型列表 */
      var ddb = t.closest('[data-act="ovr-dd-back"]');
      if (ddb) {
        var dbw = ddb.closest('.__mc-ovr-dd');
        closeAllOvrDd();
        ovrDdShowLv1(dbw, m);
        return;
      }
      /* dd 第 2 级：点动作即提交（new=尾部未设置行新增默认 1000ms；pick=已覆盖行/组换动作保留毫秒）。
       * D12：选项按名合并（data-ids 携全组 ID）；提交逐 ID 落库，部分已在则只补缺，全在=重复提示。 */
      var ddo = t.closest('[data-act="ovr-dd-opt"]');
      if (ddo) {
        if (!m.ovr) return;
        var dow = ddo.closest('.__mc-ovr-dd');
        var dIds = (ddo.getAttribute('data-ids') || '').split(',');
        var dLbl = ddo.textContent.replace(/\u00d7\d+$/, '').trim();
        closeAllOvrDd();
        if (dow.dataset.kind === 'new') {
          var addN = 0;
          for (var ai = 0; ai < dIds.length; ai++)
            if (!m.ovr.some(function (x) { return x.id === +dIds[ai]; })) { m.ovr.push({ id: +dIds[ai], ms: 1000 }); addN++; }
          if (!addN) { toast('\u8be5\u52a8\u4f5c\u5df2\u5728\u8986\u76d6\u6e05\u5355\uff0c\u53ef\u76f4\u63a5\u62d6\u6ed1\u6761\u8c03\u6574'); renderCfg(); return; }
          renderCfg();
          ovrCommit(m);
          toast('\u5df2\u6dfb\u52a0\uff1a' + m.name + ' \u00b7 ' + dLbl + (addN > 1 ? '\uff08' + addN + ' \u4e2a\u52a8\u4f5c\uff09' : '') + ' = 1000ms\uff08\u6ed1\u6761\u53ef\u8c03\uff09', 'now');
        } else {
          /* 换动作=整组替换为新选项（组内其余 ID 移除，毫秒沿用组首值） */
          var dgs = ovrGroupsOf(m);
          var dgr = dgs[+dow.getAttribute('data-idx')];
          if (!dgr) { renderCfg(); return; }
          var dOldMs = m.ovr[dgr.idxs[0]].ms;
          var dSame = dgr.idxs.length === dIds.length && dgr.idxs.every(function (oi, k) { return m.ovr[oi].id === +dIds[k]; });
          if (dSame) { renderCfg(); return; } // 未变：复位
          dgr.idxs.slice().sort(function (a, b) { return b - a; }).forEach(function (oi) { m.ovr.splice(oi, 1); });
          for (var ri = dIds.length - 1; ri >= 0; ri--) m.ovr.push({ id: +dIds[ri], ms: dOldMs });
          renderCfg();
          ovrCommit(m);
          toast('\u5df2\u6539\u4e3a\uff1a' + m.name + ' \u00b7 ' + dLbl + (dIds.length > 1 ? '\uff08' + dIds.length + ' \u4e2a\u52a8\u4f5c\uff09' : '') + ' = ' + dOldMs + 'ms', 'now');
        }
        return;
      }
      /* D12：按名聚合组删除（组内全部 ID 一并移除） */
      var gdel = t.closest('[data-act="ovr-gdel"]');
      if (gdel) {
        if (!m.ovr) return;
        var ggs = ovrGroupsOf(m);
        var ggr = ggs[+gdel.getAttribute('data-g')];
        if (!ggr) return;
        var gN = ggr.idxs.length, gLbl = ggr.label;
        ggr.idxs.slice().sort(function (a, b) { return b - a; }).forEach(function (oi) { m.ovr.splice(oi, 1); });
        renderCfg();
        ovrCommit(m);
        toast('\u5df2\u5220\u9664\uff1a' + m.name + ' \u00b7 ' + gLbl + '\uff08' + gN + ' \u9879\uff09', 'now');
        return;
      }
      /* 覆盖清单：新增（仅旧版回退路径——无动作目录时的 ID 手输框；目录路径走 dd 下拉） */
      var add = t.closest('[data-act="ovr-add"]');
      if (add) {
        if (!m.ovr) return;
        var inp = S.cfg.querySelector('#__mc_ovr_new');
        var id = inp ? parseInt(inp.value, 10) : NaN;
        if (!isNaN(id) && id > 0 && !m.ovr.some(function (o) { return o.id === id; })) {
          m.ovr.push({ id: id, ms: 1000 });
          renderCfg();
          ovrCommit(m);
          toast('\u5df2\u6dfb\u52a0\uff1a' + m.name + ' \u00b7 \u8986\u76d6 #' + id, 'now');
        }
        return;
      }
      /* 覆盖清单：删除 */
      var del = t.closest('[data-act="ovr-del"]');
      if (del) {
        if (!m.ovr) return;
        var idx = +del.getAttribute('data-idx');
        if (idx >= 0 && idx < m.ovr.length) {
          var gone = m.ovr[idx].id;
          m.ovr.splice(idx, 1);
          renderCfg();
          ovrCommit(m);
          toast('\u5df2\u5220\u9664\uff1a' + m.name + ' \u00b7 \u8986\u76d6 ' + ovrLabelOf(m, gone), 'now');
        }
        return;
      }
      /* T20 个性化柜子清单：新增 */
      var badd = t.closest('[data-act="bov-add"]');
      if (badd) {
        if (!m.bagOvr) return;
        var binp = S.cfg.querySelector('#__mc_bov_new');
        var bid = binp ? parseInt(binp.value, 10) : NaN;
        if (!isNaN(bid) && bid > 0 && !(m.bagOvr).some(function (o) { return o.id === bid; })) {
          m.bagOvr.push({ id: bid, w: 16, h: 12 });
          renderCfg();
          bovCommit(m);
          toast('\u5df2\u6dfb\u52a0\uff1a' + m.name + ' \u00b7 \u67dc\u5b50 #' + bid + '\uff0816x12\uff0c\u53ef\u518d\u6539\uff09', 'now');
        }
        return;
      }
      /* T20 个性化柜子清单：删除 */
      var bdel = t.closest('[data-act="bov-del"]');
      if (bdel) {
        if (!m.bagOvr) return;
        var bidx = +bdel.getAttribute('data-idx');
        if (bidx >= 0 && bidx < m.bagOvr.length) {
          var bgone = m.bagOvr[bidx].id;
          m.bagOvr.splice(bidx, 1);
          renderCfg();
          bovCommit(m);
          toast('\u5df2\u5220\u9664\uff1a' + m.name + ' \u00b7 \u67dc\u5b50 #' + bgone, 'now');
        }
        return;
      }
      /* 不常用柜子：尾部下拉 开/关（复用 ovr-dd 弹层关闭纪律——同时只有一个开） */
      var ucbT = t.closest('[data-act="ucb-dd-toggle"]');
      if (ucbT) {
        var ucbW = ucbT.closest('.__mc-ovr-dd');
        var ucbPop = ucbW.querySelector('.__mc-ovr-dd-pop');
        var ucbWasOpen = !ucbPop.hidden;
        closeAllOvrDd();
        if (!ucbWasOpen) ucbDdShow(ucbW, m);
        return;
      }
      /* 不常用柜子：下拉选中 → 加一行（默认原生行数；已在列=提示） */
      var ucbO = t.closest('[data-act="ucb-dd-opt"]');
      if (ucbO) {
        var ucbIt = ucbItemOf(m);
        if (!ucbIt) return;
        var ucbId = +ucbO.getAttribute('data-id');
        var ucbCab = ucbCabOf(ucbCabs(ucbIt), ucbId);
        closeAllOvrDd();
        var ucbList = ucbParse(ucbIt.v);
        if (ucbList.some(function (o) { return o.id === ucbId; })) {
          toast('\u8be5\u67dc\u5b50\u5df2\u5728\u5217\uff0c\u53ef\u76f4\u63a5\u62d6\u6ed1\u6761\u8c03\u6574');
          renderCfg();
          return;
        }
        ucbList.push({ id: ucbId, h: ucbCab ? ucbCab.h : 6 });
        ucbIt.v = ucbSerialize(ucbList);
        renderCfg();
        ucbCommit(m, ucbIt);
        toast('\u5df2\u6dfb\u52a0\uff1a' + m.name + ' \u00b7 ' + (ucbCab ? ucbCab.n : '#' + ucbId) + '\uff08\u9ed8\u8ba4\u539f\u751f ' + (ucbCab ? ucbCab.h : '?') + ' \u884c\uff0c\u6ed1\u6761\u53ef\u8c03\uff09', 'now');
        return;
      }
      /* 不常用柜子：删除行=恢复原生（清单移除该 id，引擎写回原生高） */
      var ucbD = t.closest('[data-act="ucb-del"]');
      if (ucbD) {
        var ucbIt2 = ucbItemOf(m);
        if (!ucbIt2) return;
        var ucbGone = +ucbD.getAttribute('data-id');
        var ucbGoneCab = ucbCabOf(ucbCabs(ucbIt2), ucbGone);
        ucbIt2.v = ucbSerialize(ucbParse(ucbIt2.v).filter(function (o) { return o.id !== ucbGone; }));
        renderCfg();
        ucbCommit(m, ucbIt2);
        toast('\u5df2\u5220\u9664\uff1a' + m.name + ' \u00b7 ' + (ucbGoneCab ? ucbGoneCab.n : '#' + ucbGone) + ' \u2192 \u6062\u590d\u539f\u751f\u9ad8\u5ea6', 'now');
        return;
      }
      /* mcSpec 3：pair 重置归零 */
      var prst = t.closest('[data-act="pair-reset"]');
      if (prst) {
        if (m.missing) return;
        var rgi = +prst.getAttribute('data-g'), rii = +prst.getAttribute('data-i');
        var rg = m.groups[rgi], rit = itemOf(m, rgi, rii);
        if (!rg || !rit || !rit.axes) return;
        var rcm = pairColMeta(rg, false);
        var rRow = prst.closest('.__mc-dim-row');
        var rStps = rRow ? rRow.querySelectorAll('.__mc-stp') : [];
        var rStpIdx = 0;
        for (var rax = 0; rax < rit.axes.length; rax++) {
          var ra = rit.axes[rax];
          if (ra.fixed != null) continue;
          var rSpec = pairAxisSpec(ra, rcm.axes[rax]);
          var rZn = pairAxisZeroNative(rSpec, rcm);
          var rStp = rStps[rStpIdx++];
          if (rZn && +ra.v !== 0) {
            ra.v = 0;
            sendAxisSet(m, ra.k, 0);
            if (rStp) {
              var rIn = rStp.querySelector('.__mc-stp-in');
              if (rIn) rIn.value = '0';
              syncStepperBox(rStp, 0);
            }
          }
        }
        if (rRow) {
          var rEff = rRow.querySelector('.__mc-eff');
          if (rEff) rEff.innerHTML = pairEffInnerHtml(pairEff(rit.axes, rcm), rgi, rii);
        }
        toast('\u5df2\u6062\u590d\u539f\u751f\uff1a' + m.name + ' \u00b7 ' + rit.l, rit.b);
        return;
      }
      /* mcSpec 3：pairList 下拉开关 / 选中添加 / 删除行 */
      var plT = t.closest('[data-act="pl-dd-toggle"]');
      if (plT) {
        if (m.missing) return;
        var plW = plT.closest('.__mc-pl-dd');
        var plPop = plW && plW.querySelector('.__mc-pl-pop');
        var plWasOpen = plPop && !plPop.hidden;
        closeAllOvrDd();
        if (!plWasOpen && plW) {
          var pgi = +plW.getAttribute('data-g'), pii = +plW.getAttribute('data-i');
          var pg = m.groups[pgi], pit = itemOf(m, pgi, pii);
          if (pg && pit) plDdShow(plW, m, pg, pit);
        }
        return;
      }
      var plO = t.closest('[data-act="pl-dd-opt"]');
      if (plO) {
        var plW2 = plO.closest('.__mc-pl-dd');
        if (!plW2) return;
        var pgi2 = +plW2.getAttribute('data-g'), pii2 = +plW2.getAttribute('data-i');
        var pg2 = m.groups[pgi2], pit2 = itemOf(m, pgi2, pii2);
        if (!pg2 || !pit2) return;
        var pid = plO.getAttribute('data-id');
        var pEntry = plEntryOf(pit2, pid);
        closeAllOvrDd();
        var pRows = plParse(pit2.v, pit2.valueSep);
        if (pRows.some(function (x) { return x.id === pid; })) {
          toast('\u8be5\u9879\u5df2\u5728\u5217\u8868\u4e2d', 'info');
          return;
        }
        var pcm2 = pairColMeta(pg2, true);
        var hasN2 = !!(pEntry && pEntry.native && pEntry.native.length === 2);
        var ps0 = plAxisSpec(pcm2.axes[0], pit2, hasN2 ? pEntry.native[0] : null);
        var ps1 = plAxisSpec(pcm2.axes[1], pit2, hasN2 ? pEntry.native[1] : null);
        var iv0 = (pcm2.zeroLabel !== '' && (ps0.min == null || ps0.min <= 0)) ? 0 : (ps0.min != null ? ps0.min : 0);
        var iv1 = (pcm2.zeroLabel !== '' && (ps1.min == null || ps1.min <= 0)) ? 0 : (ps1.min != null ? ps1.min : 0);
        pRows.push({ id: pid, v0: iv0, v1: iv1 });
        pit2.v = plSerialize(pRows, pit2.valueSep);
        sendSet(m, pit2, pit2.v);
        var wrap2 = plW2.closest('.__mc-pl-wrap');
        if (wrap2) wrap2.outerHTML = pairListHtml(m, pg2, pit2, pgi2, pii2);
        else renderCfg();
        toast('\u5df2\u6dfb\u52a0\uff1a' + m.name + ' \u00b7 ' + (pEntry ? pEntry.name : '#' + pid), pit2.b);
        return;
      }
      var plD = t.closest('[data-act="pl-del"]');
      if (plD) {
        if (m.missing) return;
        var dgi = +plD.getAttribute('data-g'), dii = +plD.getAttribute('data-i'), did = plD.getAttribute('data-id');
        var dg = m.groups[dgi], dit = itemOf(m, dgi, dii);
        if (!dg || !dit) return;
        var dEntry = plEntryOf(dit, did);
        dit.v = plSerialize(plParse(dit.v, dit.valueSep).filter(function (x) { return x.id !== did; }), dit.valueSep);
        sendSet(m, dit, dit.v);
        var wrap3 = plD.closest('.__mc-pl-wrap');
        if (wrap3) wrap3.outerHTML = pairListHtml(m, dg, dit, dgi, dii);
        else renderCfg();
        toast('\u5df2\u5220\u9664\uff1a' + m.name + ' \u00b7 ' + (dEntry ? dEntry.name : '#' + did) + ' \u2192 \u6062\u590d\u539f\u751f', dit.b);
        return;
      }
      /* mcSpec 3：treeSelect 弹层交互 */
      var tsW = t.closest('.__mc-ts-dd');
      if (tsW) {
        var tsIt = itemOf(m, +tsW.getAttribute('data-g'), +tsW.getAttribute('data-i'));
        if (!tsIt) return;
        var tsBtn = t.closest('[data-act="ts-toggle"]');
        if (tsBtn) {
          var tsPop = tsW.querySelector('.__mc-ts-pop');
          var wasOpen = tsPop && !tsPop.hidden;
          closeAllOvrDd();
          if (!wasOpen) tsOpen(tsW, m, tsIt);
          return;
        }
        if (t.closest('[data-act="ts-done"]')) { closeAllOvrDd(); return; }
        if (t.closest('[data-act="ts-all"]')) { tsCommit(tsW, m, tsIt, 'select-all', tsTreeOf(m, tsIt)); return; }
        if (t.closest('[data-act="ts-clear"]')) { tsCommit(tsW, m, tsIt, 'clear', null); return; }
        var tsRm = t.closest('[data-act="ts-rm"]');
        if (tsRm) { tsCommit(tsW, m, tsIt, 'remove-val', tsRm.getAttribute('data-val')); return; }
        var tsTog = t.closest('[data-act="ts-gtog"]');
        if (tsTog) {
          var tp2 = tsTog.getAttribute('data-path');
          TS_UI.collapsed[tp2] = !TS_UI.collapsed[tp2];
          tsRefresh(tsW, m, tsIt);
          return;
        }
        var tsChk = t.closest('[data-act="ts-excl"],[data-act="ts-plain"],[data-act="ts-grp"]');
        if (tsChk && !tsChk.disabled) {
          var tsAct = tsChk.getAttribute('data-act');
          var tsPath = tsChk.getAttribute('data-path');
          var tsRec = tsIndex(tsTreeOf(m, tsIt)).byPath[tsPath];
          if (!tsRec) return;
          if (tsAct === 'ts-excl') tsCommit(tsW, m, tsIt, 'excl', tsRec.node);
          else if (tsAct === 'ts-plain') tsCommit(tsW, m, tsIt, 'plain-parent', tsRec.node.value);
          else tsCommit(tsW, m, tsIt, 'group', { node: tsRec.node, depth: tsRec.depth });
          return;
        }
        var tsOpt = t.closest('[data-act="ts-opt"]');
        if (tsOpt && !tsOpt.disabled) {
          var tsVal = tsOpt.getAttribute('data-val');
          tsCommit(tsW, m, tsIt, tsIsMulti(tsIt) ? 'leaf' : 'pick-single', tsVal);
          return;
        }
        return;
      }
    });

    cfg.addEventListener('mousedown', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-act="stp-dec"],[data-act="stp-inc"]') : null;
      if (!btn) return;
      e.preventDefault();
      stopStpHold();
      var dir = btn.getAttribute('data-act') === 'stp-inc' ? 1 : -1;
      var mult = e.shiftKey ? 5 : 1;
      stepStepperEl(btn, dir, mult);
      STP_HOLD.active = true;
      STP_HOLD.win = (S.host && S.host.defaultView) || window;
      STP_HOLD.upFn = function () { stopStpHold(); };
      STP_HOLD.win.addEventListener('mouseup', STP_HOLD.upFn);
      btn.addEventListener('mouseleave', stopStpHold, { once: true });
      STP_HOLD.t1 = setTimeout(function () {
        if (!STP_HOLD.active) return;
        STP_HOLD.t2 = setInterval(function () {
          if (!btn.isConnected) { stopStpHold(); return; }
          stepStepperEl(btn, dir, mult);
        }, 75);
      }, 320);
    });

    cfg.addEventListener('keydown', function (e) {
      var el = e.target;
      if (!el || !el.classList || !el.classList.contains('__mc-stp-in')) return;
      if (e.key === 'ArrowUp') { e.preventDefault(); stepStepperEl(el, 1, e.shiftKey ? 5 : 1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); stepStepperEl(el, -1, e.shiftKey ? 5 : 1); }
    });

    cfg.addEventListener('wheel', function (e) {
      var el = e.target;
      if (!el || !el.classList || !el.classList.contains('__mc-stp-in')) return;
      if (!S.host || S.host.activeElement !== el) return;
      e.preventDefault();
      stepStepperEl(el, e.deltaY < 0 ? 1 : -1, e.shiftKey ? 5 : 1);
    }, { passive: false });

    cfg.addEventListener('focusout', function (e) {
      var el = e.target;
      if (!el || !el.classList || !el.classList.contains('__mc-stp-in')) return;
      var raw = (el.value || '').trim();
      var n = parseFloat(raw);
      applyStepperChange(el, isNaN(n) ? 0 : n, false);
      if (ST.cfgStale) setTimeout(flushCfgStale, 0);
    });

    cfg.addEventListener('input', function (e) {
      var el = e.target;
      if (!el.getAttribute) return;
      if (el.classList && el.classList.contains('__mc-stp-in')) {
        var m0 = curMod(); if (!m0) return;
        var sgi = +el.getAttribute('data-g'), sii = +el.getAttribute('data-i'), sax = +el.getAttribute('data-ax');
        var sg = m0.groups[sgi], sit = itemOf(m0, sgi, sii);
        if (!sg || !sit) return;
        var sSpec;
        if (el.getAttribute('data-kind') === 'pair') {
          sSpec = pairAxisSpec(sit.axes && sit.axes[sax], pairColMeta(sg, false).axes[sax]);
        } else {
          var sEnt = plEntryOf(sit, el.getAttribute('data-id'));
          sSpec = plAxisSpec(pairColMeta(sg, true).axes[sax], sit, (sEnt && sEnt.native && sEnt.native.length === 2) ? sEnt.native[sax] : null);
        }
        var cleaned = pairSanitizeInput(el.value, sSpec.t === 'float', sSpec.min == null || sSpec.min < 0);
        if (cleaned !== el.value) el.value = cleaned;
        if (cleaned === '' || cleaned === '-' || cleaned === '.' || cleaned === '-.') return;
        applyStepperChange(el, cleaned, true);
        return;
      }
      /* T20 数值框仅数字清洗（data-num=int|float；type=text 无原生加减钮）：int 剥非数字，
       * float 容恰一个小数点。放在 data-act 判定之前——清单新增 ID 框（无 data-act）同受辖。 */
      var dnum = el.getAttribute('data-num');
      if (dnum) {
        var sv = (el.value || '').replace(/[^\d.]/g, '');
        if (dnum === 'int') sv = sv.replace(/\./g, '');
        else { var sp = sv.split('.'); sv = sp.length > 1 ? sp[0] + '.' + sp.slice(1).join('') : sv; }
        if (sv !== el.value) el.value = sv;
      }
      var act = el.getAttribute('data-act');
      if (!act) return;
      var m = curMod();
      if (!m) return;
      /* mcSpec 3：treeSelect 弹层搜索框 */
      if (act === 'ts-search') {
        var tsSw = el.closest('.__mc-ts-dd');
        if (!tsSw) return;
        var tsSIt = itemOf(m, +tsSw.getAttribute('data-g'), +tsSw.getAttribute('data-i'));
        if (!tsSIt) return;
        TS_UI.q = el.value || '';
        tsRefresh(tsSw, m, tsSIt);
        return;
      }
      /* v2.0.7 dd 下拉第 2 级搜索框：按动作名子串过滤（display 隐藏，保留滚动位置） */
      if (act === 'ovr-dd-search') {
        var sq = (el.value || '').trim().toLowerCase();
        var spop = el.closest('.__mc-ovr-dd-pop');
        var sitems = spop.querySelectorAll('.__mc-ovr-dd-opt');
        for (var si = 0; si < sitems.length; si++)
          sitems[si].style.display = (!sq || sitems[si].textContent.toLowerCase().indexOf(sq) >= 0) ? '' : 'none';
        return;
      }
      /* D12：按名聚合组滑条/数值——组内全部 ID 统一毫秒 */
      if (act === 'ovr-gset') {
        if (!m.ovr) return;
        var zgs = ovrGroupsOf(m);
        var zgr = zgs[+el.getAttribute('data-g')];
        if (!zgr) return;
        var zv = parseFloat(el.value);
        if (isNaN(zv)) return;
        zv = Math.round(Math.max(0, Math.min(5000, zv)));
        for (var zi = 0; zi < zgr.idxs.length; zi++) m.ovr[zgr.idxs[zi]].ms = zv;
        syncSibling(el, zv);
        var zck = el.closest('.__mc-item');
        if (zck) {
          var zckEl = zck.querySelector('.__mc-ck');
          if (zckEl) zckEl.textContent = OVR_SECTION + '.' + OVR_KEY + ' \u00b7 ' + zgr.idxs.length + ' \u9879 \u00b7 ' + zv + 'ms';
        }
        throttleSend('ovrg' + el.getAttribute('data-g'), function () { ovrCommit(m); });
        toast('\u5df2\u4fdd\u5b58\uff1a' + m.name + ' \u00b7 ' + zgr.label + '\uff08' + zgr.idxs.length + ' \u9879\uff09= ' + zv + 'ms', 'now');
        return;
      }
      /* 覆盖清单滑条/数值 */
      if (act === 'ovr-set') {
        if (!m.ovr) return;
        var o = m.ovr[+el.getAttribute('data-idx')];
        if (!o) return;
        var ov = parseFloat(el.value);
        if (isNaN(ov)) return;
        o.ms = Math.round(Math.max(0, Math.min(5000, ov)));
        syncSibling(el, o.ms);
        var ck = el.closest('.__mc-item');
        if (ck) {
          var ckEl = ck.querySelector('.__mc-ck');
          if (ckEl) ckEl.textContent = OVR_SECTION + '.' + OVR_KEY + ' \u00b7 ' + o.id + ':' + o.ms;
        }
        throttleSend('ovr' + el.getAttribute('data-idx'), function () { ovrCommit(m); });
        toast('\u5df2\u4fdd\u5b58\uff1a' + m.name + ' \u00b7 \u8986\u76d6 ' + ovrLabelOf(m, o.id) + ' = ' + o.ms + 'ms', 'now');
        return;
      }
      /* T20 个性化柜子清单：宽/高纯文本框（int 清洗已在上；0..40/0..30 钳制） */
      if (act === 'bov-set') {
        if (!m.bagOvr) return;
        var bo = m.bagOvr[+el.getAttribute('data-idx')];
        if (!bo) return;
        var bk = el.getAttribute('data-k');
        var bv = parseFloat(el.value);
        if (isNaN(bv)) return;
        bv = Math.round(Math.max(0, Math.min(bk === 'w' ? 40 : 30, bv)));
        bo[bk] = bv;
        var bck = el.closest('.__mc-item');
        if (bck) {
          var bckEl = bck.querySelector('.__mc-ck');
          if (bckEl) bckEl.textContent = BOV_SECTION + '.' + BOV_KEY + ' \u00b7 ' + bo.id + ':' + bo.w + 'x' + bo.h;
        }
        if (String(bv) !== el.value) el.value = String(bv); // 钳制值回写显示
        throttleSend('bov' + el.getAttribute('data-idx') + bk, function () { bovCommit(m); });
        toast('\u5df2\u4fdd\u5b58\uff1a' + m.name + ' \u00b7 \u67dc\u5b50 #' + bo.id + ' ' + (bk === 'w' ? '\u5bbd' : '\u9ad8') + ' = ' + bv, 'now');
        return;
      }
      /* 不常用柜子：行高滑条/数值（1..100 钳制；行存在=已配置，恢复原生走删除行） */
      if (act === 'ucb-set') {
        var uIt = ucbItemOf(m);
        if (!uIt) return;
        var uId = +el.getAttribute('data-id');
        var uo = null, uList = ucbParse(uIt.v);
        for (var ui = 0; ui < uList.length; ui++) if (uList[ui].id === uId) { uo = uList[ui]; break; }
        if (!uo) return;
        var uv = parseFloat(el.value);
        if (isNaN(uv)) return; // 数值框清空中途不发
        uv = Math.round(Math.max(1, Math.min(100, uv)));
        uo.h = uv;
        uIt.v = ucbSerialize(uList);
        syncSibling(el, uv);
        var uCab = ucbCabOf(ucbCabs(uIt), uId);
        var uCk = el.closest('.__mc-item');
        if (uCk) {
          var uCkEl = uCk.querySelector('.__mc-ck');
          if (uCkEl) uCkEl.textContent = UCB_SECTION + '.' + UCB_KEY + ' \u00b7 ' + uId + ':' + uv;
        }
        throttleSend('ucb' + uId, function () { ucbCommit(m, uIt); });
        toast('\u5df2\u4fdd\u5b58\uff1a' + m.name + ' \u00b7 ' + (uCab ? uCab.n : '#' + uId) + ' \u9ad8 = ' + uv + ' \u884c', 'now');
        return;
      }
      if (act !== 'set') return;
      if (el.tagName === 'SELECT') return; // 下拉在 change 提交
      if (el.type !== 'range' && !el.getAttribute('data-num')) return;
      var it = itemOf(m, +el.getAttribute('data-g'), +el.getAttribute('data-i'));
      if (!it) return;
      var v = parseFloat(el.value);
      if (isNaN(v)) return; // 数值框清空中途不发
      v = clampItem(it, v);
      if (it.t === 'int') v = Math.round(v);
      it.v = v;
      syncSibling(el, v);
      throttleSend('g' + el.getAttribute('data-g') + 'i' + el.getAttribute('data-i'), function () { sendSet(m, it, it.v); });
      toast('\u5df2\u4fdd\u5b58\uff1a' + m.name + ' \u00b7 ' + it.l + ' = ' + fmt(v), it.b);
    });

    cfg.addEventListener('change', function (e) {
      var el = e.target;
      if (!el.getAttribute) return;
      var act = el.getAttribute('data-act');
      var m = curMod();
      if (!m) return;
      if (act !== 'set') return;
      var it = itemOf(m, +el.getAttribute('data-g'), +el.getAttribute('data-i'));
      if (!it) return;
      if (el.tagName === 'SELECT') {
        it.v = el.value;
        sendSet(m, it, it.v);
        toast('\u5df2\u4fdd\u5b58\uff1a' + m.name + ' \u00b7 ' + it.l + ' = ' + el.value, it.b);
        maybeReRenderVis(m);
      } else if (el.getAttribute('data-num')) {
        // T20 numbox（纯文本数值框）：提交时归位显示值（input 阶段已按钳制值发送）
        el.value = fmt(it.v);
      } else if (el.tagName === 'INPUT' && el.type === 'text') {
        // 任务 14：str 文本框——change（失焦/回车）提交整串，不在逐键 input 发送
        it.v = el.value;
        sendSet(m, it, it.v);
        toast('\u5df2\u4fdd\u5b58\uff1a' + m.name + ' \u00b7 ' + it.l + ' = ' + el.value, it.b);
      }
    });
  }

  /* ================= C# → JS 推送 ================= */

  /* 头部版本区（套件名单任务 10：自身行/页退役，自更新入口迁此）：常态只显版本文本；
   * snap.self.ics 含 ↑黄（k==='yellow'，有新版本）→ “vX → 可更新”可点态（title 用
   * ics.tip，点击路由在 build() 的 sub 监听；仓库行未命中时仍显示但不响应）。 */
  function renderSub() {
    var se = ST.snap.self;
    var dev = se.dev ? ' \u00b7 \u5f00\u53d1' : '';
    var up = null;
    if (se.ics) for (var i = 0; i < se.ics.length; i++)
      if (se.ics[i] && se.ics[i].k === 'yellow') { up = se.ics[i]; break; }
    if (up) {
      S.sub.textContent = 'v' + se.ver + ' \u00b7 \u6709\u66f4\u65b0' + dev;
      S.sub.title = up.tip || '';
      S.sub.className = '__mc-sub __mc-sub-upd';
      S.sub.setAttribute('data-interactive', ''); // div 非原生可点元素，进宿主页 clickThrough 白名单
    } else {
      S.sub.textContent = 'v' + se.ver + dev;
      S.sub.title = '';
      S.sub.className = '__mc-sub';
      S.sub.removeAttribute('data-interactive');
    }
    if (!S.stageEl) return;
    /* 版本状态标识：release（正式版）/ preview（预览版，琥珀）——点击弹确认窗切换。
     * 切换中（stageBusy）先按目标状态显示并变淡，等 C# 回的快照到达再落定。 */
    var pvOn = ST.stageBusy ? !!ST.stageWant : se.preview === 'on';
    S.stageEl.className = '__mc-stage' + (pvOn ? ' __mc-stage-preview' : '') + (ST.stageBusy ? ' __mc-stage-busy' : '');
    S.stageEl.querySelector('.__mc-stage-lb').textContent = pvOn ? 'preview' : 'release';
    S.stageEl.title = ST.stageBusy ? '\u5207\u6362\u4e2d\u2026'
      : (pvOn ? '\u5f53\u524d\u663e\u793a\u9884\u89c8\u7248 mod\uff0c\u70b9\u51fb\u5207\u56de\u6b63\u5f0f\u7248' : '\u5f53\u524d\u663e\u793a\u6b63\u5f0f\u7248 mod\uff0c\u70b9\u51fb\u5207\u6362\u5230\u9884\u89c8\u7248');
    S.stageEl.setAttribute('aria-busy', ST.stageBusy ? 'true' : 'false');
  }

  function renderAll() {
    if (!S.root || !S.root.isConnected) return;
    if (S.sub && ST.snap && ST.snap.self) renderSub();
    renderSide();
    renderCfg(true); // 后台快照重渲：下拉开着则不重建、记账待关闭后补（见 renderCfg）
    renderPending(); // v2 任务 7：面板重开时按已存摘要恢复底部待生效条
    renderPatchBtn(); // v3：底部补丁碰撞按钮
  }

  window.__mcRender = function (snapshot) {
    window.__mcLastSnapshot = snapshot; // 调试/CDP 断言镜像（T6 存根语义保留）
    window.__mcSnapSeq = (window.__mcSnapSeq || 0) + 1; // 推送序号（CDP 判"新快照到达"用）
    tsPatchSnapshot(snapshot);
    ST.snap = snapshot;
    // 切换等待落定：新快照的状态与目标一致 = C# 已切换，结束“切换中”（秘钥弹窗还开着就关掉）
    if (ST.stageBusy && snapshot && snapshot.self && (snapshot.self.preview === 'on') === !!ST.stageWant) {
      clearStageWait();
      if (ST.stageWait) {
        ST.stageWait = false;
        if (stageModalOpen()) closeModal();
      }
    }
    if (ST.sel == null && snapshot) {
      if (snapshot.mods && snapshot.mods.length) ST.sel = snapshot.mods[0].guid;
      else if (snapshot.tp && snapshot.tp.length) ST.sel = snapshot.tp[0].guid;
    }
    renderAll();
  };

  /* ---- v2 任务 8：MC_DL 进度 → 仓库行按钮就地态 + 弹窗进度条（弹窗不重建，裁定 6） ---- */
  function onDlEvent(ev) {
    ST.dl = { repoKey: ev.repoKey, pct: ev.pct, stage: ev.stage };
    if (S.mdlRepoKey === ev.repoKey && modalOpen() && S.mdl) {
      if (ev.stage === 'ok') {
        setModal(updModalDoneHtml(repoRowOf(ev.repoKey) || { name: ev.repoKey, repoKey: ev.repoKey }));
      } else if (ev.stage === 'err') {
        setModal(updModalErrHtml(repoRowOf(ev.repoKey) || { name: ev.repoKey, repoKey: ev.repoKey }, ev.err));
      } else {
        var fill = S.mdl.querySelector('#__mc_dlfill');
        var tx = S.mdl.querySelector('#__mc_dltx');
        if (fill) fill.style.width = (ev.stage === 'down' ? ev.pct : 100) + '%';
        if (tx) tx.textContent = dlStageText(ev.stage, ev.pct);
      }
    }
  }

  window.__mcEvent = function (event) {
    window.__mcLastEvent = event;
    if (event && (event.type === 'MC_HK_PREVIEW' || event.type === 'MC_HK_CAPTURED'
      || event.type === 'MC_HK_CANCEL' || event.type === 'MC_HK_REJECT')) {
      onHotkeyEvent(event);
    }
    if (event && event.type === 'MC_SET_FAIL') {
      toast('\u4fdd\u5b58\u5931\u8d25\uff1a' + (event.k || '?'), null, true, event.err);
    }
    /* MC_SET_OK 不二次 toast：改值瞬间已按徽标 toast，OK 回执仅落 __mcLastEvent 供断言 */
    /* C# 推送 toast（v4：带 badge 生效标识；small 给定则作小行，配色/停留随 badge） */
    if (event && event.type === 'MC_TOAST') {
      toastRaw(event.main || '', event.small || '', event.badge);
      /* v2 任务 10：卸载明细等待期间到达的 toast = C# 拒绝路径（如"不在链上"）——撤掉
       * 等待壳，避免 5s 后显示误导性的"明细读取超时"。 */
      if (ST.uninstGuid != null) {
        ST.uninstGuid = null; clearUninstTimer();
        if (modalOpen()) closeModal();
      }
    }
    /* v2 任务 7：待生效清单摘要（pending.json 泵 2s 巡检推送；面板关着时只存 ST.pend，
     * 重开面板 renderAll 恢复底部条） */
    if (event && event.type === 'MC_PENDING_SUMMARY') {
      ST.pend = event;
      renderPending();
    }
    /* v2 任务 8：仓库快照（MC_REPO_DATA）——入口卡计数 + 仓库视图重绘；弹窗是 cfg 的
     * 兄弟节点不受 renderCfg 影响（弹窗开着绝不重建，进度条由 MC_DL 就地更新——裁定 6） */
    if (event && event.type === 'MC_REPO_DATA') {
      ST.repoData = event;
      /* T8 遗留修③（评审转交）：dl 缺位即下载链空闲——无条件复位（checking 只描述 fetch，
       * 不再作为保留陈旧进度的理由；自愈语义=REPO_DATA 对 dl 态权威）。 */
      if (event.dl) ST.dl = { repoKey: event.dl.repoKey, pct: event.dl.pct, stage: event.dl.stage };
      else ST.dl = null;
      renderSide();
      renderCfg(true);
      /* v3：头部「检查更新」在等结果 → 拼汇总 toast（spec D8；C# 零改动）。
       * v2.0.11：403 限流（rateLimited）只弹 C# 专门 toast（v2.0.11 起带"约 N 分钟后重置"），
       * 此处 failAll 补刀句加 !rateLimited 门——限流不再误报"网络或仓库问题"。 */
      if (ST.chkWaiting && !event.checking) {
        if (chkTimer != null) { clearTimeout(chkTimer); chkTimer = null; }
        setChkBusy(false);
        if (event.failAll && !event.rateLimited) {
          toast('\u68c0\u67e5\u5931\u8d25', 'info', true, '\u7f51\u7edc\u6216\u4ed3\u5e93\u95ee\u9898\uff0c\u7a0d\u540e\u518d\u8bd5');
        } else if (!event.rateLimited) {
          var c = repoCounts(), parts = [];
          if (c.upd) parts.push(c.upd + ' \u4e2a\u53ef\u66f4\u65b0');
          if (c.inst) parts.push(c.inst + ' \u4e2a\u53ef\u5b89\u88c5');
          /* v2.2.0：warn 计数随 gamekb 门退役（C# 不再产出 warn 态），汇总句删除 */
          toastRaw(parts.length ? '\u68c0\u67e5\u5b8c\u6210\uff1a' + parts.join('\u3001') : '\u68c0\u67e5\u5b8c\u6210\uff1a\u90fd\u662f\u6700\u65b0\u7248',
            parts.length ? '\u5217\u8868\u91cc\u5df2\u7528\u56fe\u6807\u6807\u51fa\uff0c\u70b9\u56fe\u6807\u5c31\u80fd\u5347\u7ea7' : '', 'info');
        }
      }
    }
    /* v2 任务 8：下载链进度/结果（MC_DL：down|check|unzip|write|ok|err） */
    if (event && event.type === 'MC_DL') onDlEvent(event);
    /* v2.2.0：可用更新列表（MC_UPDATES_READY——手动检查完成且有 Update 态行时 C# 推）。
     * 事件到达 = 面板活着（PushJs 面板关闭时静默丢弃）→ 直接弹勾选列表；被关放弃，
     * 再入口 = 头部「检查更新」60s 冷却重查。 */
    if (event && event.type === 'MC_UPDATES_READY') openUpdListModal(event.rows);
    /* v2 任务 10：卸载明细（MC_UNINST_DATA）→ 占位壳换真值确认弹窗 */
    if (event && event.type === 'MC_UNINST_DATA') onUninstData(event);
    /* 套件名单单源任务 13：版本台账（MC_VER_DATA）→ 占位壳换版本列表 */
    if (event && event.type === 'MC_VER_DATA') onVerData(event);
    if (event && event.type === 'MC_PREVIEW_RESULT') onStageResult(event); // v2.5.0：切到 preview 的秘钥判定
    /* v2 任务 11：冲突详情（MC_CF_DATA）→ 占位壳换真卡片（L1 卡片 + L3 同域卡） */
    if (event && event.type === 'MC_CF_DATA') onCfData(event);
    /* 任务 16：错误日志数据（MC_ERR_DATA）——存 ST.errRows/gameVer；错误视图开着才重绘
     * （选中行不在新数据=该 mod 已无错误 → 回落首行；展开态清零防索引错位） */
    if (event && event.type === 'MC_ERR_DATA') {
      ST.errRows = event.rows || [];
      ST.gameVer = event.gameVer || '';
      if (ST.errView) {
        if (!errRowOf(ST.errSel)) ST.errSel = ST.errRows.length ? ST.errRows[0].guid : null;
        ST.errOpen = {};
        renderSide(); renderCfg();
      }
    }
    /* v2 任务 12：L2 补丁碰撞扫描数据（MC_SCAN_DATA）→ 侧栏汇总行 + 汇总弹窗就地重绘 */
    if (event && event.type === 'MC_SCAN_DATA') {
      ST.scan = event;
      var wasWait = ST.scanWait;
      ST.scanWait = false;
      renderPatchBtn();
      if (ST.patchOpen) { setModal(patchModalHtml()); bindPatchModal(); }
      if (wasWait) toastRaw(event.error ? '\u626b\u63cf\u5931\u8d25' : ('\u626b\u63cf\u5b8c\u6210\uff1a\u78b0\u649e ' + (event.total || 0) + ' \u5904'), '', event.error ? 'err' : 'info');
    }
    /* v2 任务 9：排序数据（MC_ORDER_DATA：guids=生效序 / rows=显示元数据 / def=默认序）。
     * 面板开着且在排序模式才重绘；数据本体存 ST.ordRows（重进排序模式前可参照）。 */
    if (event && event.type === 'MC_ORDER_DATA') {
      ST.ordRows = event;
      if (ST.ord) { ST.order = event.guids ? event.guids.slice() : []; renderSide(); }
    }
    /* v2 任务 9（裁定 5）：保存成功 → 退出排序模式 + toast；待生效条"加载顺序调整"由
     * C# 同批推的 MC_PENDING_SUMMARY 呈现；行内无 ⟳（order 全局非单 mod，不挂行）。 */
    if (event && event.type === 'MC_ORDER_OK') {
      ST.ordSaving = false;
      if (ST.ord) { ST.ord = false; ST.order = null; renderSide(); renderCfg(); }
      toast('\u5df2\u4fdd\u5b58\u52a0\u8f7d\u987a\u5e8f', 'reboot');
    }
    /* v2 任务 9：整单拒绝（校验失败）——留在排序模式，本地调整不丢可重试 */
    if (event && event.type === 'MC_ORDER_FAIL') {
      ST.ordSaving = false;
      toast('\u4fdd\u5b58\u52a0\u8f7d\u987a\u5e8f\u6ca1\u6210\u529f', 'info', true,
        (event.err || '\u6821\u9a8c\u5931\u8d25') + '\uff0c\u53ef\u91cd\u8bd5\uff08\u8be6\u89c1 LogOutput\uff09');
    }
  };

  /* ================= 开关 ================= */

  window.__mcOpen = function (hostDoc) {
    if (S.root && S.root.isConnected) return; // 已开
    var doc = (hostDoc && hostDoc.body) ? hostDoc : S.host;
    if (!doc || !doc.body) return;
    S.host = doc;
    S.root = build(doc);
    doc.body.appendChild(S.root);
    renderAll(); // 已有快照则立即出内容，否则"正在读取…"占位
    window.__mcOutbox.push({ type: 'MC_OPEN', host: doc.location.pathname });
  };
  window.__mcClose = function () {
    if (!S.root) return;
    stopHotkeyCapture(false);
    var el = S.root;
    S.root = null; S.side = S.sideCtrl = S.sideFoot = S.seg = S.stFlt = S.searchIn = S.searchClr = S.cfg = S.sub = S.toastEl = null;
    S.patchBtn = null;
    S.pendEl = null; S.pendTx = null; S.mbg = null; S.mdl = null; S.mdlRepoKey = null; // v2 任务 7/8：弹窗/待生效条随面板拆
    ST.uninstGuid = null; clearUninstTimer(); // v2 任务 10：卸载明细等待随面板拆终止
    ST.cfGuid = null; clearCfTimer();         // v2 任务 11：冲突详情等待随面板拆终止
    ST.verKey = null; clearVerTimer(); verData = null; // 任务 13：版本列表等待随面板拆终止
    clearStageWait(); // v2.5.0：切换等待随面板拆终止（重开按快照实际状态显示）
    ST.stageWait = false; ST.stageMsg = null; ST.stageKey = '';
    ST.patchOpen = false; ST.scanWait = false; // v2 任务 12：碰撞汇总弹窗态随面板拆清
    ST.errView = false; ST.errSel = null; ST.errOpen = {}; ST.stKeep = Object.create(null); // 任务 16：错误视图随面板拆复位（重开经头部按钮重拉）
    ORD.src = null; // v2 任务 9：面板拆=拖拽会话终止（重开面板需重新 dragstart）
    if (el.isConnected && el.parentNode) el.parentNode.removeChild(el);
    stopStpHold();
    /* 关闭即清节流句柄（评审备忘 3）：撤销未触发的 trailing 补发，面板关闭后不再发消息 */
    for (var id in TH) if (TH[id] && TH[id].timer != null) clearTimeout(TH[id].timer);
    TH = Object.create(null);
    window.__mcOutbox.push({ type: 'MC_CLOSE' });
  };
  window.__mcEsc = function (e) {
    if (e && e.key !== 'Escape') return;
    if (!S.root) return;
    if (HK.active) { if (e) { e.preventDefault(); e.stopPropagation(); } return; }
    /* v2 任务 7（裁定 1）：弹窗开着时 ESC 先关弹窗 → 再关打开的下拉弹层 → 最后才关面板 */
    if (modalOpen()) { closeModal(); return; }
    if (hasOpenDd()) { closeAllOvrDd(); return; }
    window.__mcClose();
  };

  /* Root 文档自身的 ESC（焦点在 Root 时兜底；host doc 的 ESC 由 MenuEntryInjector wireKey 转发；
   * OutSetting 场景 ESC 会被 Unity 截走——✕/点遮罩是保底关闭路径（T5 结论），ESC 仅增强 */
  document.addEventListener('keydown', function (e) { window.__mcEsc(e); });

  /* ---- 面板孤儿看门狗（任务 8）：本脚本活在 Root 上下文，宿主 iframe 消亡不影响本定时器。
   * 宿主文档被游戏重建/导航（如暂停菜单被 Unity 侧 ESC 收起）时面板 DOM 随之消亡，但 iframe
   * 内外都发不出 MC_CLOSE——由 Root 侧每 1s 检查：面板开着的根突然失连 ⇒ 补发 MC_CLOSE
   * （C# 键盘门双还原 + 脏 cfg 落盘收口，FocusTick.cs 消费；层整体消亡另有 C# 侧兜底）。 */
  setInterval(function () {
    if (!S.root) return;
    /* T17 修复（实锤）：本引擎（Vuplex/CEF）里被移除 iframe 的孤儿文档内元素 isConnected 恒
     * true（与 DOM 规范不符，实测 removed 后仍 true），旧判据对宿主 iframe 被移除永远判活——
     * 看门狗不触发，键盘门漏开（enterworld 实证：开面板点继续，kb 恒 on）。改走宿主文档归属
     * 判定：doc.defaultView.frameElement 在 iframe 被移除或文档被导航后即为 null（两死法均
     * 实测），frameElement.isConnected（Root 文档内元素）语义正常。 */
    var alive = false;
    try {
      alive = !!(S.root.isConnected && S.host && S.host.defaultView
        && S.host.defaultView.frameElement && S.host.defaultView.frameElement.isConnected);
    } catch (e) { alive = false; }
    if (alive) return;
    stopHotkeyCapture(false);
    S.root = null; S.side = S.sideCtrl = S.sideFoot = S.seg = S.stFlt = S.searchIn = S.searchClr = S.cfg = S.sub = S.toastEl = null;
    S.patchBtn = null;
    S.pendEl = null; S.pendTx = null; S.mbg = null; S.mdl = null; S.mdlRepoKey = null; // v2 任务 7/8
    ST.uninstGuid = null; clearUninstTimer(); // v2 任务 10
    ST.cfGuid = null; clearCfTimer();         // v2 任务 11
    ST.verKey = null; clearVerTimer(); verData = null; // 任务 13
    clearStageWait(); // v2.5.0
    ST.stageWait = false; ST.stageMsg = null; ST.stageKey = '';
    ST.patchOpen = false; ST.scanWait = false; // v2 任务 12
    ST.errView = false; ST.errSel = null; ST.errOpen = {}; ST.stKeep = Object.create(null); // 任务 16
    ORD.src = null; // v2 任务 9
    stopStpHold();
    for (var id in TH) if (TH[id] && TH[id].timer != null) clearTimeout(TH[id].timer);
    TH = Object.create(null);
    window.__mcOutbox.push({ type: 'MC_CLOSE', why: 'host-doc-gone' });
  }, 1000);
})();
