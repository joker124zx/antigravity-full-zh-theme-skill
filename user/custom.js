/**
 * user/custom.js — 极速切换对话（增量 O(1) 脏节点汉化，彻底告别全屏 TreeWalker 卡顿）、按需右键/三点菜单汉化（平时 100% 原生 Array.map）与 85% 上下文自动压缩守卫
 */
(() => {
  // 1. 清理任何旧版残留定时器和额外 Observer，防止热更新时旧 MutationObserver 叠加泄漏
  if (window.__ag_custom_i18n_observer) {
    try {
      window.__ag_custom_i18n_observer.disconnect();
    } catch (e) {}
    window.__ag_custom_i18n_observer = null;
  }
  if (window.__ag_prev_i18n_observer && window.__ag_prev_i18n_observer !== window.__ag_i18n_observer) {
    try {
      const realDisc = window.__ag_prev_i18n_observer.__realDisconnect || window.__ag_prev_i18n_observer.disconnect;
      if (typeof realDisc === 'function') realDisc.call(window.__ag_prev_i18n_observer);
    } catch (e) {}
  }
  if (window.__ag_i18n_observer) {
    if (!window.__ag_i18n_observer.__realDisconnect) {
      window.__ag_i18n_observer.__realDisconnect = window.__ag_i18n_observer.disconnect.bind(window.__ag_i18n_observer);
    }
    window.__ag_prev_i18n_observer = window.__ag_i18n_observer;
  }

  // 2. 恢复 100% 原生 Array.prototype.map，仅在右键菜单 (contextmenu) 或点击「更多选项 (⋮)」按钮的 80ms 窗口内按需拦截汉化菜单
  if (window.__ag_orig_array_map) {
    Array.prototype.map = window.__ag_orig_array_map;
  } else {
    window.__ag_orig_array_map = Array.prototype.map;
  }
  const origArrayMap = window.__ag_orig_array_map;

  function translateMenuLabel(raw) {
    if (!raw || typeof raw !== 'string') return raw;
    const trimmed = raw.trim();
    if (!trimmed) return raw;
    const dict = window.__ag_i18n_dict;
    if (dict && typeof dict[trimmed] === 'string') {
      return dict[trimmed];
    }
    if (trimmed.endsWith(' (Default)')) {
      const base = trimmed.slice(0, -10).trim();
      const baseZh = dict && typeof dict[base] === 'string' ? dict[base] : base;
      return `${baseZh}（默认）`;
    }
    if (trimmed.startsWith('Move to Group: ')) {
      return '移动到分组：' + trimmed.slice(15);
    }
    if (trimmed.startsWith('Close ')) {
      return '关闭 ' + trimmed.slice(6);
    }
    if (trimmed.startsWith('Open in ')) {
      return '在 ' + trimmed.slice(8) + ' 中打开';
    }
    return raw;
  }

  function translateMenuItemsInPlace(arr) {
    if (!Array.isArray(arr)) return;
    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      if (!item || typeof item !== 'object') continue;
      if (typeof item.label === 'string') {
        item.label = translateMenuLabel(item.label);
      }
      if (Array.isArray(item.submenu)) {
        translateMenuItemsInPlace(item.submenu);
      }
      if (Array.isArray(item.items)) {
        translateMenuItemsInPlace(item.items);
      }
    }
  }

  let mapRestoreTimer = null;
  function enableTempMenuMapHook() {
    if (mapRestoreTimer) clearTimeout(mapRestoreTimer);
    Array.prototype.map = function (fn, thisArg) {
      const res = origArrayMap.call(this, fn, thisArg);
      if (res.length > 0 && res.length <= 60) {
        const first = res[0];
        if (
          first &&
          typeof first === 'object' &&
          !first.$$typeof &&
          (('label' in first && ('accelerator' in first || 'onClick' in first || 'type' in first)) ||
            first.type === 'separator')
        ) {
          translateMenuItemsInPlace(res);
        }
      }
      return res;
    };
    mapRestoreTimer = setTimeout(() => {
      Array.prototype.map = origArrayMap;
      mapRestoreTimer = null;
    }, 80);
  }

  window.__ag_enable_temp_menu_hook = enableTempMenuMapHook;

  if (!window.__ag_ctx_menu_hook_installed_v3) {
    window.__ag_ctx_menu_hook_installed_v3 = true;
    window.addEventListener(
      'contextmenu',
      () => {
        if (typeof window.__ag_enable_temp_menu_hook === 'function') window.__ag_enable_temp_menu_hook();
      },
      true
    );
    const onMenuBtnTrigger = (e) => {
      const t = e.target;
      if (
        t &&
        t.closest &&
        t.closest('[data-testid="conversation-kebab"], [data-testid*="more"], [aria-haspopup="menu"], [aria-label="More options"], [aria-label="更多选项"]')
      ) {
        if (typeof window.__ag_enable_temp_menu_hook === 'function') window.__ag_enable_temp_menu_hook();
      }
    };
    window.addEventListener('pointerdown', onMenuBtnTrigger, true);
  }

  // 3. 保持 Chromium 原生 C++ Runtime.addBinding (__agRequestMetrics / __ag_on_session_change) 纯净直通
  if (window.__ag_orig_req_metrics) {
    try {
      delete window.__agRequestMetrics;
      delete window.__ag_on_session_change;
      delete window.__ag_orig_req_metrics;
    } catch (e) {}
  }

  // 4. 增量汉化外框、设置弹窗、插件市场与首页动态文本（严禁全屏扫描 document.body，仅增量处理脏节点）
  const EXCLUDE_CHROME_SEL =
    '[data-testid="autoscroll-viewport"], [contenteditable="true"], .monaco-editor, .xterm, pre, code, svg, #ag-live-metrics-pill, #ag-live-metrics-tooltip, #ag-ctx-ring-pill, #ag-ctx-popover-card, [data-testid="conversation-row-sidebar"] a[href^="/c/"]';
  const STEP_PILL_ALLOW_SEL =
    '[data-testid="step-plan-chip"], [data-testid="step-plan"], [data-testid="load-more-status-pill"], [data-testid*="load-older"], [data-testid="browser-subagent-step"], h6.sr-only, h5.sr-only';

  function isExcludedFromDynI18n(el) {
    if (!el || !el.closest) return true;
    const hit = el.closest(EXCLUDE_CHROME_SEL);
    if (!hit) return false;
    if (hit.getAttribute && hit.getAttribute('data-testid') === 'autoscroll-viewport') {
      return !el.closest(STEP_PILL_ALLOW_SEL);
    }
    return true;
  }

  const RE_UPDATED_AT = /^Updated\s+(.+)$/;
  const RE_MODIFIED_IN = /^Modified in\s+(.+)$/;
  const RE_N_PROJECTS = /^(\d+)\s+projects?$/i;
  const RE_N_MODELS_SELECTED = /^(\d+)\s+models\s+selected$/i;
  const RE_SEE_N_MORE = /^See\s+(\d+)\s+more(?:\s+.*)?$/i;
  const RE_STEP_CHIP = /^(\d+\/\d+)\s+steps?(?:\s*·\s*(.+))?$/i;
  const RE_SHOW_EARLIER_STEPS = /^Show\s+(\d+)\s+earlier\s+steps?$/i;
  const RE_NO_MSG_STEPS = /^No messages in last\s+(\d+)\s+steps?\s*(?:—|·|,)\s*(load older|Load more)$/i;
  const RE_LOAD_OLDER_COUNT = /^Load older messages,\s*showing\s+(\d+)\s+of\s+(\d+)$/i;
  const RE_PLAN_DONE_ARIA = /^Plan,\s*(\d+)\s+of\s+(\d+)\s+steps?\s+done$/i;
  const RE_STEP_CHIP_ARIA = /^(.+?)\.\s*(Show|Hide)\s+plan$/i;
  const RE_TURN_ARIA = /^Turn\s+(\d+)\s+of\s+(\d+)$/i;
  const RE_GREET_HEY = /^Hey\s+(.+?),\s*what should we build today\?$/i;
  const RE_GREET_WELCOME = /^Welcome back,\s*(.+?)\.\s*Where should we pick up\?$/i;
  const RE_GREET_GOOD = /^Good to see you,\s*(.+?)\.\s*What['’]s next\?$/i;
  const RE_TODAY_TIME = /\(Today\s+([^)]+)\)/g;
  const RE_YESTERDAY_TIME = /\(Yesterday\s+([^)]+)\)/g;
  const RE_TRAJECTORY_ID = /^Trajectory ID:\s*(.+)$/;
  const RE_MODEL_UNAVAIL_RETRY_FULL = /^Model unavailable,\s*retrying in\s+(\d+)\s*s\s*\(attempt\s+(\d+)\/(\d+)\)$/i;
  const RE_MODEL_UNAVAIL_RETRY_SEC = /^Model unavailable,\s*retrying in\s+(\d+)\s*s$/i;
  const RE_MODEL_UNAVAIL_RETRY_ATT = /^Model unavailable,\s*retrying\s*\(attempt\s+(\d+)\/(\d+)\)$/i;
  const RE_MODEL_UNAVAIL_RETRY_BARE = /^Model unavailable,\s*retrying(?:\.\.\.|…)?$/i;
  const RE_RETRY_TRANSCRIPTION = /^Retrying transcription\s*\(attempt\s+(\d+)\)(?:\.\.\.|…)?$/i;
  const RE_WINDOW_LIMIT = /^(\d+)([smhd])\s+limit$/i;
  const RE_QUOTA_RESETS = /^(?:(Daily limit|Weekly limit|\d+[smhd]\s+limit),\s*)?[Rr]esets in\s+(.+)$/;
  const RE_MODELS_IN_GROUP = /^Models within this group:\s*(.+)$/;
  const RE_AVAIL_CREDITS = /^Available AI Credits:\s*(.+)$/;
  const RE_EFFORT_CTX = /^(Low|Medium|High|Extra High|XHigh|Extra|Max)(\s*·\s*.+)$/;
  const RE_MODEL_EFFORT_SUFFIX = /^((?:Gemini|Claude|GPT|Orchestrator)\s+.+?)\s+(Low|Medium|High|Extra High|XHigh|Extra|Max)$/;
  const RE_MODEL_PAREN_EFFORT = /^((?:Gemini|Claude|GPT)\s+.+?)\s*\((Low|Medium|High|Extra High|XHigh|Extra|Max)\)$/;
  const EFFORT_ZH_MAP = { Low: '低', Medium: '中', High: '高', 'Extra High': '超高', XHigh: '超高', Extra: '超高', Max: '极高' };
  const UNIT_ZH_MAP = { s: '秒', m: '分钟', h: '小时', d: '天' };
  const DISCLAIMER_ZH =
    'Google 不控制第三方开发者工具的可用性或功能。您通过连接到 Antigravity 实例的第三方开发者工具产生的数据可能会与 Google 共享。Google 将严格按照《Google 隐私权政策》保护此类数据，详情请参阅： ';

  function formatResetSpanZh(spanRaw) {
    const t = spanRaw.trim();
    if (t === '<1m') return '即将重置（<1 分钟）';
    return (
      t
        .replace(/(\d+)d\b/g, '$1 天')
        .replace(/(\d+)h\b/g, '$1 小时')
        .replace(/(\d+)m\b/g, '$1 分钟')
        .replace(/(\d+)s\b/g, '$1 秒')
        .replace(/\s+/g, ' ')
        .trim() + '后重置'
    );
  }

  function formatLimitPrefixZh(prefixRaw) {
    if (!prefixRaw) return '';
    const p = prefixRaw.trim();
    if (/^Daily limit$/i.test(p)) return '每日限额';
    if (/^Weekly limit$/i.test(p)) return '每周限额';
    const m = p.match(RE_WINDOW_LIMIT);
    if (m) return `${m[1]} ${UNIT_ZH_MAP[m[2].toLowerCase()] || m[2]}限额`;
    return p;
  }

  function formatStepChipZh(s) {
    const m = s.match(RE_STEP_CHIP);
    if (!m) return null;
    let out = `${m[1]} 步`;
    if (m[2]) {
      const extra = m[2]
        .replace(/(\d+)\s+failed/gi, '$1 失败')
        .replace(/(\d+)\s+skipped/gi, '$1 跳过');
      out += ` · ${extra}`;
    }
    return out;
  }

  function translateDynamicString(raw, dict) {
    if (!raw || raw.length > 420) return null;
    const s = raw.trim();
    if (!s || !/[A-Za-z]/.test(s)) return null;
    if (dict[s]) return raw.replace(s, dict[s]);
    const stepZh = formatStepChipZh(s);
    if (stepZh) return raw.replace(s, stepZh);
    if (RE_SHOW_EARLIER_STEPS.test(s)) return raw.replace(RE_SHOW_EARLIER_STEPS, '展开前 $1 步');
    if (RE_NO_MSG_STEPS.test(s)) return raw.replace(RE_NO_MSG_STEPS, '最近 $1 步无消息 · 加载更早记录');
    if (RE_SEE_N_MORE.test(s)) return raw.replace(RE_SEE_N_MORE, '展开其余 $1 项');
    if (RE_UPDATED_AT.test(s)) return raw.replace(RE_UPDATED_AT, '更新于 $1');
    if (RE_MODIFIED_IN.test(s)) return raw.replace(RE_MODIFIED_IN, '修改自项目：$1');
    if (RE_N_PROJECTS.test(s)) return raw.replace(RE_N_PROJECTS, '$1 个项目');
    if (RE_N_MODELS_SELECTED.test(s)) return raw.replace(RE_N_MODELS_SELECTED, '已选择 $1 个模型');
    const mWin = s.match(RE_WINDOW_LIMIT);
    if (mWin) return raw.replace(s, `${mWin[1]} ${UNIT_ZH_MAP[mWin[2].toLowerCase()] || mWin[2]}限额`);
    const mReset = s.match(RE_QUOTA_RESETS);
    if (mReset) {
      const prefixZh = formatLimitPrefixZh(mReset[1]);
      const spanZh = formatResetSpanZh(mReset[2]);
      return raw.replace(s, prefixZh ? `${prefixZh} · ${spanZh}` : spanZh);
    }
    const mGroup = s.match(RE_MODELS_IN_GROUP);
    if (mGroup) {
      const listZh = mGroup[1]
        .split(/,\s*/)
        .map((name) => dict[name.trim()] || name.trim())
        .join('、');
      return raw.replace(s, `此分组包含的模型：${listZh}`);
    }
    if (RE_AVAIL_CREDITS.test(s)) return raw.replace(RE_AVAIL_CREDITS, '可用 AI 点数：$1');
    const mEff = s.match(RE_EFFORT_CTX);
    if (mEff && EFFORT_ZH_MAP[mEff[1]]) {
      return raw.replace(s, EFFORT_ZH_MAP[mEff[1]] + mEff[2]);
    }
    const mModelEff = s.match(RE_MODEL_EFFORT_SUFFIX);
    if (mModelEff && EFFORT_ZH_MAP[mModelEff[2]]) {
      return raw.replace(s, `${mModelEff[1]} ${EFFORT_ZH_MAP[mModelEff[2]]}`);
    }
    const mParenEff = s.match(RE_MODEL_PAREN_EFFORT);
    if (mParenEff && EFFORT_ZH_MAP[mParenEff[2]]) {
      return raw.replace(s, `${mParenEff[1]}（${EFFORT_ZH_MAP[mParenEff[2]]}）`);
    }
    if (RE_GREET_GOOD.test(s)) return raw.replace(RE_GREET_GOOD, '很高兴见到您，$1。接下来做点什么？');
    if (RE_GREET_WELCOME.test(s)) return raw.replace(RE_GREET_WELCOME, '欢迎回来，$1。我们接着做哪部分？');
    if (RE_GREET_HEY.test(s)) return raw.replace(RE_GREET_HEY, '嗨，$1，今天想构建点什么？');
    if (s.startsWith('Google does not control the availability or functionality of third')) {
      return DISCLAIMER_ZH;
    }
    if (s.includes('(Today ')) return raw.replace(RE_TODAY_TIME, '（今天 $1）');
    if (s.includes('(Yesterday ')) return raw.replace(RE_YESTERDAY_TIME, '（昨天 $1）');
    if (RE_TRAJECTORY_ID.test(s)) return raw.replace(RE_TRAJECTORY_ID, '轨迹 ID：$1');
    if (RE_MODEL_UNAVAIL_RETRY_FULL.test(s)) return raw.replace(RE_MODEL_UNAVAIL_RETRY_FULL, '模型不可用，$1 秒后重试（第 $2/$3 次尝试）');
    if (RE_MODEL_UNAVAIL_RETRY_SEC.test(s)) return raw.replace(RE_MODEL_UNAVAIL_RETRY_SEC, '模型不可用，$1 秒后重试');
    if (RE_MODEL_UNAVAIL_RETRY_ATT.test(s)) return raw.replace(RE_MODEL_UNAVAIL_RETRY_ATT, '模型不可用，正在重试（第 $1/$2 次尝试）');
    if (RE_MODEL_UNAVAIL_RETRY_BARE.test(s)) return raw.replace(RE_MODEL_UNAVAIL_RETRY_BARE, '模型不可用，正在重试');
    if (RE_RETRY_TRANSCRIPTION.test(s)) return raw.replace(RE_RETRY_TRANSCRIPTION, '正在重试转录（第 $1 次尝试）…');
    return null;
  }

  function localizeElementButtonAttrs(el, dict) {
    for (const attr of ['placeholder', 'title', 'aria-label']) {
      const val = el.getAttribute(attr);
      if (!val || !/[A-Za-z]/.test(val)) continue;
      const trimmed = val.trim();
      let next = null;
      if (dict[trimmed]) {
        next = dict[trimmed];
      } else if (RE_STEP_CHIP_ARIA.test(trimmed)) {
        const m = trimmed.match(RE_STEP_CHIP_ARIA);
        const headZh = formatStepChipZh(m[1].trim()) || m[1].trim();
        next = `${headZh} · ${/^hide$/i.test(m[2]) ? '隐藏计划' : '显示计划'}`;
      } else if (RE_PLAN_DONE_ARIA.test(trimmed)) {
        next = trimmed.replace(RE_PLAN_DONE_ARIA, '计划：已完成 $1/$2 步');
      } else if (RE_LOAD_OLDER_COUNT.test(trimmed)) {
        next = trimmed.replace(RE_LOAD_OLDER_COUNT, '加载更早的消息（当前显示 $1 / $2 条）');
      } else if (RE_NO_MSG_STEPS.test(trimmed)) {
        next = trimmed.replace(RE_NO_MSG_STEPS, '最近 $1 步无消息 · 加载更早记录');
      } else if (RE_TURN_ARIA.test(trimmed)) {
        next = trimmed.replace(RE_TURN_ARIA, '第 $1 / $2 轮对话');
      } else if (RE_SEE_N_MORE.test(trimmed)) {
        next = trimmed.replace(RE_SEE_N_MORE, '展开其余 $1 项');
      } else if (trimmed.startsWith('Select model, current: ')) {
        let curModelStr = trimmed.slice(23).trim();
        let suffixZh = '';
        const dotIdx = curModelStr.indexOf('. Applies to /btw and messages sent after this turn');
        if (dotIdx !== -1) {
          curModelStr = curModelStr.slice(0, dotIdx).trim();
          suffixZh = '（适用于 /btw 及本轮之后发送的消息）';
        }
        if (dict[curModelStr]) {
          curModelStr = dict[curModelStr];
        } else {
          curModelStr = curModelStr.replace(/\b(Extra High|Low|Medium|High|Extra|Max)\b$/, (m) => EFFORT_ZH_MAP[m] || m);
        }
        next = '选择模型（当前：' + curModelStr + '）' + suffixZh;
      } else if (trimmed.startsWith('Agent permissions preset: ')) {
        next = trimmed
          .replace(/^Agent permissions preset:\s*/i, '智能体权限预设：')
          .replace(/\bTurbo\b/g, '极速')
          .replace(/\bAuto\b/g, '自动')
          .replace(/\bSupervised\b/g, '受控')
          .replace(/,\s*Permissions cannot be changed while the agent is running$/i, '（智能体运行期间无法更改权限）');
      } else if (trimmed.startsWith('Project: ')) {
        next = '项目：' + trimmed.slice(9);
      } else if (trimmed.startsWith('Close ')) {
        next = '关闭 ' + trimmed.slice(6).replace(RE_TODAY_TIME, '（今天 $1）');
      }
      if (next && next !== val) {
        el.setAttribute(attr, next);
      }
    }
  }

  function localizeDynamicChromeStrings(rootNode) {
    try {
      const dict = window.__ag_i18n_dict || {};
      if (!rootNode) return;

      // 单文本节点 O(1) 极速路径
      if (rootNode.nodeType === 3) {
        const p = rootNode.parentElement;
        if (!p || isExcludedFromDynI18n(p)) return;
        const next = translateDynamicString(rootNode.nodeValue, dict);
        if (next && next !== rootNode.nodeValue) {
          rootNode.nodeValue = next;
        }
        return;
      }

      if (rootNode.nodeType !== 1) return;
      const isRootBody = rootNode === document.body;
      if (!isRootBody && isExcludedFromDynI18n(rootNode)) return;

      if (rootNode.matches && rootNode.matches('[aria-label], [title], input[placeholder]')) {
        localizeElementButtonAttrs(rootNode, dict);
      }

      const walker = document.createTreeWalker(
        rootNode,
        NodeFilter.SHOW_TEXT,
        {
          acceptNode(node) {
            const p = node.parentElement;
            if (!p) return NodeFilter.FILTER_REJECT;
            const tag = p.tagName;
            if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'CODE' || tag === 'PRE' || tag === 'TEXTAREA' || tag === 'SVG') {
              return NodeFilter.FILTER_REJECT;
            }
            if (isExcludedFromDynI18n(p)) {
              return NodeFilter.FILTER_REJECT;
            }
            return NodeFilter.FILTER_ACCEPT;
          }
        }
      );

      let tn;
      while ((tn = walker.nextNode())) {
        const next = translateDynamicString(tn.nodeValue, dict);
        if (next && next !== tn.nodeValue) {
          tn.nodeValue = next;
        }
      }

      const attrEls = rootNode.querySelectorAll
        ? rootNode.querySelectorAll('button[aria-label], button[title], input[placeholder], [data-testid="step-plan"], nav[aria-label], section[aria-label], div[aria-label="Sidecar View"]')
        : [];
      for (let j = 0; j < attrEls.length; j++) {
        const el = attrEls[j];
        if (isExcludedFromDynI18n(el)) continue;
        localizeElementButtonAttrs(el, dict);
      }
    } catch (e) {}
  }

  if (window.__ag_dyn_chrome_observer) {
    try {
      window.__ag_dyn_chrome_observer.disconnect();
    } catch (e) {}
    window.__ag_dyn_chrome_observer = null;
  }

  const dynDirtyNodes = new Set();
  let dynRafPending = false;

  function flushDynChromeNodes() {
    dynRafPending = false;
    if (dynDirtyNodes.size === 0) return;
    const batchSet = new Set(dynDirtyNodes);
    const batch = Array.from(batchSet);
    dynDirtyNodes.clear();

    for (let i = 0; i < batch.length; i++) {
      const node = batch[i];
      if (!node || !node.isConnected) continue;
      // 跳过已被同批次祖先元素覆盖的子节点（O(1) Set 查找，避免大批量变更时 O(N²) 假死）
      if (node.nodeType === 1 || node.nodeType === 3) {
        let covered = false;
        for (let p = node.parentNode; p && p !== document.body; p = p.parentNode) {
          if (batchSet.has(p)) {
            covered = true;
            break;
          }
        }
        if (!covered) {
          localizeDynamicChromeStrings(node);
        }
      }
    }
  }

  window.__ag_dyn_chrome_observer = new MutationObserver((mutations) => {
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i];
      if (m.type === 'characterData') {
        const t = m.target;
        if (t && t.parentElement && !isExcludedFromDynI18n(t.parentElement)) {
          dynDirtyNodes.add(t);
        }
      } else if (m.type === 'childList' && m.addedNodes.length > 0) {
        const targetEl = m.target && m.target.nodeType === 1 ? m.target : null;
        if (targetEl && isExcludedFromDynI18n(targetEl)) {
          // 若新增节点内部包含步骤胶囊或加载胶囊，仅精准入队该小胶囊
          for (let j = 0; j < m.addedNodes.length; j++) {
            const n = m.addedNodes[j];
            if (n.nodeType === 1) {
              if (n.matches && n.matches(STEP_PILL_ALLOW_SEL)) {
                dynDirtyNodes.add(n);
              } else if (n.querySelectorAll) {
                const pills = n.querySelectorAll(STEP_PILL_ALLOW_SEL);
                for (let k = 0; k < pills.length; k++) dynDirtyNodes.add(pills[k]);
              }
            }
          }
          continue;
        }
        for (let j = 0; j < m.addedNodes.length; j++) {
          const n = m.addedNodes[j];
          if (n.nodeType === 1 || n.nodeType === 3) {
            dynDirtyNodes.add(n);
          }
        }
      }
    }
    if (dynDirtyNodes.size > 0 && !dynRafPending) {
      dynRafPending = true;
      requestAnimationFrame(flushDynChromeNodes);
    }
  });

  if (document.body) {
    window.__ag_dyn_chrome_observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(() => localizeDynamicChromeStrings(document.body), { timeout: 1000 });
  } else {
    setTimeout(() => localizeDynamicChromeStrings(document.body), 250);
  }

  // 4.5 优化路由与指标自愈巡检：平时 0 DOM 扫描，仅在路由切换时触发标题检测
  if (window.__ag_metrics_route_watcher) {
    try {
      clearInterval(window.__ag_metrics_route_watcher);
    } catch (e) {}
    window.__ag_metrics_route_watcher = null;
  }
  let lastHref = '';
  let lastWatchedTitleSig = '';
  window.__ag_metrics_route_watcher = setInterval(() => {
    if (document.hidden) return;
    const curHref = window.location.href;
    const routeChanged = curHref !== lastHref;
    const pill = document.getElementById('ag-live-metrics-pill');
    const btn = document.getElementById('ag-ctx-ring-pill');
    const cidMatch = window.location.pathname.match(/\/c\/([0-9a-f-]{36})/i);
    const curCid = cidMatch ? cidMatch[1] : '';
    const metricsMismatch = !!(curCid && (!window.__ag_last_metrics || window.__ag_last_metrics.cascadeId !== curCid));

    // O(1) 检测当前活跃对话标题是否刚由后端异步生成（如从 "新建对话" 变为英文标题），平时已处理对话 0 开销
    let titleChanged = false;
    if (curCid && !processedCids.has(curCid)) {
      const selRow = document.querySelector('[data-testid="conversation-row-sidebar"][data-selected="true"]');
      const curRowTitle = selRow ? (selRow.querySelector('span.truncate')?.textContent || '').trim() : '';
      const sig = `${curCid}:${curRowTitle}`;
      if (sig !== lastWatchedTitleSig) {
        lastWatchedTitleSig = sig;
        titleChanged = true;
      }
      // 趁新对话首屏可见时提前缓存用户的首条中文提问主题，防止后续对话变长虚拟滚动卸载首条消息
      if (!firstTopicCache.has(curCid)) {
        const firstMsgEl = document.querySelector('[data-testid="user-message-content"]');
        if (firstMsgEl) {
          const cachedTopic = extractChineseTopic(firstMsgEl.textContent || '');
          if (cachedTopic) firstTopicCache.set(curCid, cachedTopic);
        }
      }
    }

    if (routeChanged || !pill || !btn || metricsMismatch || titleChanged) {
      lastHref = curHref;
      if (metricsMismatch && typeof window.__agRequestMetrics === 'function') {
        window.__ag_watched_cascade_id = '';
      }
      if (typeof window.__ag_check_route_fn === 'function') {
        window.__ag_check_route_fn();
      }
      if (typeof updateAutoCompactBadge === 'function') {
        try {
          updateAutoCompactBadge(window.__ag_last_metrics || null);
        } catch (e) {}
      }
      if (routeChanged || titleChanged) {
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(() => autoLocalizeActiveConvTitle(), { timeout: 1200 });
        } else {
          setTimeout(autoLocalizeActiveConvTitle, 350);
        }
      }
    }
  }, 3000);

  // 5. 当新建对话（含项目内对话）被后端异步生成英文标题时，若用户提问包含中文，自动重命名为中文标题（兼容 v2.34.0+ 顶栏 segments.onRename 与全局 updateConversationAnnotations）
  const RE_HAS_CJK = /[\u4e00-\u9fa5]/;
  const RE_MIN_2_CJK = /(?:[\u4e00-\u9fa5].*){2,}/;
  const RE_MIN_3_CJK = /(?:[\u4e00-\u9fa5].*){3,}/;
  const RE_PURE_EN_OR_PATH_TITLE = /^(?:[A-Za-z0-9\s\-_.,:()'"/&+#\\]+|"[A-Za-z]:\\[^"]*)$/;
  const processedCids = window.__ag_auto_titled_cids_v3 || (window.__ag_auto_titled_cids_v3 = new Set());
  const firstTopicCache = window.__ag_first_topic_cache || (window.__ag_first_topic_cache = new Map());

  function extractChineseTopic(rawText) {
    if (!rawText) return '';
    let cleaned = rawText
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[`*_#>~"]/g, '')
      .trim();

    // 若用户输入的是本地文件路径（如 D:\项目归档\方案介绍.mp4），提取路径中有意义的中文词段
    if (/^[A-Za-z]:[\\/]/.test(cleaned) && RE_HAS_CJK.test(cleaned)) {
      const parts = cleaned
        .replace(/^[A-Za-z]:[\\/]+/, '')
        .replace(/\.[A-Za-z0-9]{1,6}$/, '')
        .split(/[\\/]+/)
        .map((p) => p.replace(/\d{5,}$/, '').replace(/_找回重建|_备份|_副本/g, '').trim())
        .filter((p) => RE_MIN_2_CJK.test(p) && !/^(Users|Administrator|Desktop|Documents|Downloads)$/i.test(p));
      if (parts.length > 0) {
        const joined = parts.slice(-2).join('·');
        return joined.length > 18 ? joined.slice(0, 18) : joined;
      }
    }

    cleaned = cleaned.replace(/[A-Za-z]:\\[^\s，。！？；,!?]+/g, ' ').trim();
    const clauses = cleaned
      .split(/[\r\n，。！？；、,!?;]+/)
      .map((s) =>
        s
          .replace(/^(请问|帮我|请帮我|麻烦帮我|我需要你帮我|我需要你|我想让你|我想|能不能|可以帮我|帮我看一下|帮我看看)/, '')
          .trim()
      )
      .filter((s) => RE_HAS_CJK.test(s));
    if (clauses.length === 0) return '';
    const meaningful = clauses.find((s) => RE_MIN_3_CJK.test(s)) || clauses[0];
    if (!RE_MIN_2_CJK.test(meaningful)) return '';
    return meaningful.length > 18 ? meaningful.slice(0, 18) : meaningful;
  }

  function findBreadcrumbOnRename() {
    try {
      const header = document.querySelector('.agy-layout-vars');
      if (!header) return null;
      const fk = Object.keys(header).find((k) => k.startsWith('__reactFiber'));
      if (!fk) return null;
      let foundFn = null;
      const seen = new WeakSet();
      function walk(f, d = 0) {
        if (!f || d > 22 || seen.has(f) || foundFn) return;
        seen.add(f);
        const segs = f.memoizedProps?.segments;
        if (Array.isArray(segs)) {
          for (let i = segs.length - 1; i >= 0; i--) {
            if (segs[i] && typeof segs[i].onRename === 'function') {
              foundFn = segs[i].onRename;
              return;
            }
          }
        }
        walk(f.child, d + 1);
        walk(f.sibling, d + 1);
      }
      walk(header[fk], 0);
      return foundFn;
    } catch (e) {
      return null;
    }
  }

  function findGlobalUpdateAnnotations() {
    if (typeof window.__ag_cached_update_annotations === 'function') {
      return window.__ag_cached_update_annotations;
    }
    try {
      const rootEl = document.getElementById('root') || document.body.firstElementChild;
      const fk = rootEl && Object.keys(rootEl).find((k) => k.startsWith('__reactContainer') || k.startsWith('__reactFiber'));
      if (!fk) return null;
      let fn = null;
      const seen = new WeakSet();
      function walk(f, d = 0) {
        if (!f || d > 55 || seen.has(f) || fn) return;
        seen.add(f);
        if (typeof f.memoizedProps?.value?.updateConversationAnnotations === 'function') {
          fn = f.memoizedProps.value.updateConversationAnnotations;
          return;
        }
        walk(f.child, d + 1);
        walk(f.sibling, d + 1);
      }
      walk(rootEl[fk], 0);
      if (fn) window.__ag_cached_update_annotations = fn;
      return fn;
    } catch (e) {
      return null;
    }
  }

  function autoLocalizeActiveConvTitle() {
    try {
      const cidMatch = window.location.pathname.match(/\/c\/([0-9a-f-]{36})/i);
      const selectedRow = document.querySelector('[data-testid="conversation-row-sidebar"][data-selected="true"]');
      const cid = selectedRow?.getAttribute('data-cascade-id') || (cidMatch ? cidMatch[1] : '');
      if (!cid || processedCids.has(cid)) return;

      const titleSpan = selectedRow ? selectedRow.querySelector('span.truncate') : null;
      let curTitle = titleSpan ? (titleSpan.textContent || '').trim() : '';
      if (!curTitle) {
        // 若侧边栏折叠，从顶栏面包屑读取当前对话标题
        const header = document.querySelector('.agy-layout-vars');
        if (header) {
          const spans = header.querySelectorAll('button, span');
          if (spans.length > 0) curTitle = (spans[spans.length - 1].textContent || '').trim();
        }
      }
      if (!curTitle || curTitle === 'New Conversation' || curTitle === '新建对话') return;
      if (RE_HAS_CJK.test(curTitle) || !RE_PURE_EN_OR_PATH_TITLE.test(curTitle)) {
        processedCids.add(cid);
        return;
      }

      let zhTopic = firstTopicCache.get(cid) || '';
      if (!zhTopic) {
        const userMsgs = document.querySelectorAll('[data-testid="user-message-content"]');
        for (let i = 0; i < userMsgs.length; i++) {
          zhTopic = extractChineseTopic(userMsgs[i].textContent || '');
          if (zhTopic) break;
        }
      }
      if (!zhTopic) return;

      const onRename = findBreadcrumbOnRename();
      if (onRename) {
        processedCids.add(cid);
        Promise.resolve(onRename(zhTopic)).catch(() => {
          processedCids.delete(cid);
        });
        return;
      }

      const updateAnnotations = findGlobalUpdateAnnotations();
      if (updateAnnotations) {
        processedCids.add(cid);
        Promise.resolve(updateAnnotations([cid], { title: zhTopic }, true)).catch(() => {
          processedCids.delete(cid);
        });
      }
    } catch (e) {}
  }
  setTimeout(autoLocalizeActiveConvTitle, 700);

  // ============================================================================
  // 6. 上下文 85% 自动压缩防卡死守卫（Auto-Compact Guard + 底部胶囊一键压缩按钮）
  // ============================================================================
  const AUTO_COMPACT_KEY = 'ag-auto-compact-v2-enabled';
  const AUTO_COMPACT_THRESHOLD_KEY = 'ag-auto-compact-threshold';
  const COMPACT_COMMAND = '/compact';
  const compactCooldownMap = window.__ag_compact_cooldown || (window.__ag_compact_cooldown = new Map());
  if (window.__ag_pending_compact_timer) {
    clearTimeout(window.__ag_pending_compact_timer);
    window.__ag_pending_compact_timer = null;
  }
  const existingCompactBtn = document.getElementById('ag-auto-compact-btn');
  if (existingCompactBtn) {
    existingCompactBtn.remove();
  }

  function isAutoCompactEnabled() {
    try {
      const v = localStorage.getItem(AUTO_COMPACT_KEY);
      return v === 'true';
    } catch (e) {
      return false;
    }
  }

  function setAutoCompactEnabled(val) {
    try {
      localStorage.setItem(AUTO_COMPACT_KEY, val ? 'true' : 'false');
    } catch (e) {}
  }

  function getAutoCompactThreshold() {
    try {
      const n = parseInt(localStorage.getItem(AUTO_COMPACT_THRESHOLD_KEY) || '85', 10);
      return Number.isFinite(n) && n >= 50 && n <= 98 ? n : 85;
    } catch (e) {
      return 85;
    }
  }

  function showCompactToast(msg, isWarn = false) {
    try {
      let toast = document.getElementById('ag-compact-toast');
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'ag-compact-toast';
        document.body.appendChild(toast);
      }
      toast.textContent = msg;
      toast.setAttribute('data-warn', isWarn ? '1' : '0');
      toast.setAttribute('data-show', '1');
      if (window.__ag_toast_timer) clearTimeout(window.__ag_toast_timer);
      window.__ag_toast_timer = setTimeout(() => {
        if (toast) toast.removeAttribute('data-show');
      }, 4200);
    } catch (e) {}
  }

  function getComposerController() {
    try {
      const footer = document.querySelector('.agy-composer-footer');
      if (!footer) return null;
      const fk = Object.keys(footer).find((k) => k.startsWith('__reactFiber'));
      let f = fk ? footer[fk] : null;
      while (f && (!f.memoizedProps || !('isRunning' in f.memoizedProps || 'slashCommandItems' in f.memoizedProps))) {
        f = f.return;
      }
      if (!f || !f.memoizedProps) return null;
      return f.memoizedProps;
    } catch (e) {
      return null;
    }
  }

  function isAgentBusy() {
    const ctrl = getComposerController();
    if (ctrl && (ctrl.isRunning || ctrl.isConvoLoading)) return true;
    const box = document.getElementById('antigravity.agentSidePanelInputBox');
    if (document.querySelector('[data-testid="status-loading-spinner"]')) return true;
    if (
      box &&
      box.querySelector(
        '[data-testid="input-cancel-button"], [data-testid="stop-button"], [data-testid="send-button-loading"], [data-testid="send-button-pending"], [aria-label*="Cancel"], [aria-label*="取消"], [aria-label*="Stop"], [aria-label*="停止"]'
      )
    ) {
      return true;
    }
    return false;
  }

  function getComposerEditor() {
    const box = document.getElementById('antigravity.agentSidePanelInputBox');
    if (!box) return null;
    return (
      box.querySelector('[contenteditable="true"]') ||
      box.querySelector('textarea') ||
      null
    );
  }

  function getEditorText(editor) {
    if (!editor) return '';
    if (editor.tagName === 'TEXTAREA' || editor.tagName === 'INPUT') {
      return (editor.value || '').trim();
    }
    return (editor.textContent || '').trim();
  }

  function clearEditorSafely(editor) {
    if (!editor) return;
    try {
      editor.focus();
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(editor);
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand('delete', false, null);
    } catch (e) {}
  }

  function setEditorTextAndFire(editor, text) {
    editor.focus();
    if (editor.tagName === 'TEXTAREA' || editor.tagName === 'INPUT') {
      const proto = editor.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (nativeSetter) {
        nativeSetter.call(editor, text);
      } else {
        editor.value = text;
      }
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      editor.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }

    clearEditorSafely(editor);

    let execOk = false;
    try {
      execOk = document.execCommand('insertText', false, text);
    } catch (e) {
      execOk = false;
    }

    if (!execOk) {
      try {
        const dt = new DataTransfer();
        dt.setData('text/plain', text);
        editor.dispatchEvent(
          new ClipboardEvent('paste', {
            clipboardData: dt,
            bubbles: true,
            cancelable: true
          })
        );
      } catch (e) {}
    }
  }

  function trySelectCompactChipFromMentionMenu() {
    const menu = document.querySelector('[data-mention-menu]');
    if (!menu) return false;
    try {
      const fk = Object.keys(menu).find((k) => k.startsWith('__reactFiber'));
      let f = fk ? menu[fk] : null;
      while (f && (!f.memoizedProps || !f.memoizedProps.menuProps)) {
        f = f.return;
      }
      const mp = f?.memoizedProps?.menuProps;
      if (mp && Array.isArray(mp.options) && typeof mp.selectOptionAndCleanUp === 'function') {
        const opt = mp.options.find(
          (o) =>
            (o?.item?.scopeItem?.case === 'slashCommand' && o?.item?.scopeItem?.value?.info?.name === 'compact') ||
            o?.value === 'compact'
        );
        if (opt) {
          mp.selectOptionAndCleanUp(opt);
          return true;
        }
      }
    } catch (e) {}

    // DOM fallback: click option item matching /compact
    const opts = menu.querySelectorAll('[role="option"], [data-testid*="option"], div.cursor-pointer');
    for (let i = 0; i < opts.length; i++) {
      const txt = (opts[i].textContent || '').trim();
      if (/^\/?compact\b/i.test(txt)) {
        opts[i].click();
        return true;
      }
    }
    return false;
  }

  function hasVerifiedCompactChip(box, ctrl) {
    if (box && box.querySelector('[data-beautiful-mention="/compact"], [data-lexical-beautiful-mention-value="compact"]')) {
      return true;
    }
    try {
      const lex = ctrl?.lexicalRef?.current;
      if (lex && typeof lex.getEditorState === 'function') {
        const json = lex.getEditorState().toJSON();
        const str = JSON.stringify(json);
        if (str.includes('"beautifulMention"') && str.includes('"compact"')) {
          return true;
        }
      }
    } catch (e) {}
    return false;
  }

  function clearQueuedCompact() {
    window.__ag_compact_queued = false;
    window.__ag_compact_queued_path = null;
    if (window.__ag_compact_queue_timer) {
      clearInterval(window.__ag_compact_queue_timer);
      window.__ag_compact_queue_timer = null;
    }
  }

  function queueCompactWhenIdle() {
    window.__ag_compact_queued = true;
    window.__ag_compact_queued_path = window.location.pathname;
    if (window.__ag_compact_queue_timer) {
      clearInterval(window.__ag_compact_queue_timer);
    }
    window.__ag_compact_queue_timer = setInterval(() => {
      if (!window.__ag_compact_queued) {
        clearQueuedCompact();
        return;
      }
      if (window.location.pathname !== window.__ag_compact_queued_path) {
        clearQueuedCompact();
        return;
      }
      if (isAgentBusy() || window.__ag_compact_in_flight) return;
      clearQueuedCompact();
      const editorNow = getComposerEditor();
      if (!editorNow) {
        showCompactToast('⚠️ 未找到聊天输入框，已取消排队压缩', true);
        return;
      }
      if (getEditorText(editorNow).length > 0) {
        showCompactToast('⚠️ 输入框已有草稿，已取消排队压缩以免覆盖内容', true);
        return;
      }
      setTimeout(() => {
        if (!isAgentBusy() && !window.__ag_compact_in_flight) {
          executeSlashCompact(true);
        }
      }, 250);
    }, 600);
  }

  function executeSlashCompact(isManual = false) {
    if (window.__ag_compact_in_flight) return false;
    const box = document.getElementById('antigravity.agentSidePanelInputBox');
    const editor = getComposerEditor();
    if (!box || !editor) {
      if (isManual) showCompactToast('⚠️ 未找到聊天输入框，请进入对话页面后再试', true);
      return false;
    }
    if (isAgentBusy()) {
      if (isManual) {
        if (window.__ag_compact_queued) {
          clearQueuedCompact();
          showCompactToast('已取消排队压缩', false);
        } else {
          queueCompactWhenIdle();
          showCompactToast('⏳ 当前回答仍在运行，已排队：结束后自动执行 /compact（再点可取消）', false);
        }
        const cardNow = document.getElementById('ag-ctx-popover-card');
        if (cardNow && cardNow.getAttribute('data-visible') === '1' && typeof renderPopoverContent === 'function') {
          renderPopoverContent(cardNow, window.__ag_last_rich_metrics);
        }
      }
      return false;
    }
    if (window.__ag_compact_queued) clearQueuedCompact();
    const existingText = getEditorText(editor);
    if (!isManual && existingText.length > 0) {
      return false;
    }

    window.__ag_compact_in_flight = true;
    const releaseLock = () => {
      window.__ag_compact_in_flight = false;
    };
    setTimeout(releaseLock, 4000);

    showCompactToast(
      isManual
        ? '⚡ 正在执行原生 /compact 压缩当前会话上下文...'
        : `⚡ 上下文已达 ${getAutoCompactThreshold()}% 警戒线，正在自动执行原生 /compact...`,
      false
    );

    // 第 1 步：输入 "/compact" 唤起 Lexical 斜杠命令菜单 [data-mention-menu]
    setEditorTextAndFire(editor, COMPACT_COMMAND);

    // 第 2 步：轮询等待斜杠候选菜单挂载，将其转换为真正的 beautifulMention 斜杠命令芯片（放宽至 2s 适应高负载渲染）
    let menuAttempts = 0;
    const waitMenuTimer = setInterval(() => {
      menuAttempts++;
      const ctrlNow = getComposerController();
      if (hasVerifiedCompactChip(box, ctrlNow)) {
        clearInterval(waitMenuTimer);
        submitVerifiedChip();
        return;
      }
      if (trySelectCompactChipFromMentionMenu()) {
        clearInterval(waitMenuTimer);
        setTimeout(submitVerifiedChip, 90);
        return;
      }
      if (menuAttempts === 6 || menuAttempts === 14) {
        editor.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Tab', code: 'Tab', keyCode: 9, which: 9, bubbles: true, cancelable: true })
        );
      }
      if (menuAttempts >= 40) {
        clearInterval(waitMenuTimer);
        submitVerifiedChip();
      }
    }, 50);

    // 第 3 步：硬门禁校验——仅当输入框内已生成真实 /compact 芯片且 Agent 空闲时才提交，绝不误发纯文本 "/compact"
    function submitVerifiedChip() {
      const ctrl = getComposerController();
      if (isAgentBusy()) {
        clearEditorSafely(editor);
        releaseLock();
        return false;
      }
      if (!hasVerifiedCompactChip(box, ctrl)) {
        clearEditorSafely(editor);
        releaseLock();
        if (isManual) {
          showCompactToast('⚠️ 斜杠命令芯片未就绪，已取消发送以避免误发纯文本', true);
        }
        return false;
      }
      const lex = ctrl?.lexicalRef?.current;
      const doneUnlock = () => setTimeout(releaseLock, 250);
      if (ctrl && typeof ctrl.handleSubmit === 'function' && lex) {
        ctrl.handleSubmit(lex);
        doneUnlock();
        return true;
      }
      const sendBtn = box.querySelector('[data-testid="send-button"], button[aria-label*="Send"], button[aria-label*="发送"]');
      if (sendBtn && !sendBtn.disabled) {
        sendBtn.click();
        doneUnlock();
        return true;
      }
      editor.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true })
      );
      doneUnlock();
      return true;
    }

    return true;
  }

  window.__ag_trigger_compact = () => executeSlashCompact(true);

  const CTX_WINDOW_LIMIT_KEY = 'ag-ctx-window-limit';
  const CTX_LIMIT_PRESETS = [512000, 1000000, 256000];
  const avgTpsTracker = window.__ag_avg_tps_map || (window.__ag_avg_tps_map = new Map());

  // 清理热重载旧节点
  const oldRingPill = document.getElementById('ag-ctx-ring-pill');
  if (oldRingPill) oldRingPill.remove();
  const oldPopCard = document.getElementById('ag-ctx-popover-card');
  if (oldPopCard) oldPopCard.remove();

  function getCustomWindowLimit(modelLabel = '') {
    if (/GPT-OSS/i.test(modelLabel)) return 128000;
    try {
      const saved = parseInt(localStorage.getItem(CTX_WINDOW_LIMIT_KEY) || '512000', 10);
      if (CTX_LIMIT_PRESETS.includes(saved)) return saved;
    } catch (e) {}
    return 512000;
  }

  function cycleWindowLimit() {
    try {
      const cur = getCustomWindowLimit('');
      const idx = CTX_LIMIT_PRESETS.indexOf(cur);
      const next = CTX_LIMIT_PRESETS[(idx + 1) % CTX_LIMIT_PRESETS.length];
      localStorage.setItem(CTX_WINDOW_LIMIT_KEY, String(next));
      updateAutoCompactBadge(window.__ag_last_metrics || null);
    } catch (e) {}
  }

  function formatTokCompactUpper(n) {
    if (!n || n <= 0) return '0';
    if (n >= 1000000) return (n / 1000000).toFixed(2).replace(/\.00$/, '') + 'M';
    if (n >= 1000) {
      const k = n / 1000;
      return (k >= 100 ? k.toFixed(1).replace(/\.0$/, '') : k.toFixed(1).replace(/\.0$/, '')) + 'K';
    }
    return String(n);
  }

  function formatLimitLabel(limit) {
    if (limit >= 1000000) return (limit / 1000000).toFixed(0) + 'M';
    return Math.round(limit / 1000) + 'K';
  }

  function parseTokCompact(str) {
    if (!str) return 0;
    const s = String(str).replace(/,/g, '').trim();
    const m = s.match(/^([\d.]+)\s*([kKmM])?$/);
    if (!m) return 0;
    const num = parseFloat(m[1]) || 0;
    const unit = (m[2] || '').toUpperCase();
    if (unit === 'M') return Math.round(num * 1000000);
    if (unit === 'K') return Math.round(num * 1000);
    return Math.round(num);
  }

  function resolveActiveCascadeId() {
    if (window.__ag_watched_cascade_id && /^[0-9a-f-]{36}$/i.test(window.__ag_watched_cascade_id)) {
      return window.__ag_watched_cascade_id.toLowerCase();
    }
    try {
      const sp = new URLSearchParams(window.location.search || '');
      const focused = (sp.get('focused') || sp.get('cascadeId') || '').trim().toLowerCase();
      if (/^[0-9a-f-]{36}$/.test(focused)) return focused;
      const m = decodeURIComponent(window.location.pathname || '').match(/\/c\/([0-9a-f-]{36})/i);
      if (m) return m[1].toLowerCase();
      const sel = document.querySelector('[data-testid="conversation-row-sidebar"][data-selected="true"]');
      const selCid = sel ? (sel.getAttribute('data-cascade-id') || '').trim().toLowerCase() : '';
      if (/^[0-9a-f-]{36}$/.test(selCid)) return selCid;
    } catch (e) {}
    return '';
  }

  function extractRichMetrics(payload) {
    const ctrl = getComposerController();
    const modelLabel = ctrl?.currentModelConfig?.label || 'Gemini 4';
    const windowLimit = getCustomWindowLimit(modelLabel);

    if (!payload || !payload.hasData || typeof payload.tooltipHtml !== 'string') {
      return {
        hasData: false,
        usedTokens: 0,
        remainTokens: windowLimit,
        windowLimit,
        pctExact: 0,
        pctInt: 0,
        newInTokens: 0,
        lastCacheTokens: 0,
        lastCachePct: '0.0',
        outTokens: 0,
        thinkTokens: 0,
        respTokens: 0,
        tps: 0,
        avgTps: 0,
        sessionCachePct: '0.0',
        sessionCacheStr: '0',
        modelLabel
      };
    }

    const tt = payload.tooltipHtml;
    let usedTokens = 0;
    let newInTokens = 0;
    let lastCacheTokens = 0;
    let lastCachePct = '0.0';

    // 1. Detailed mode (zh / en)
    const mCtx =
      tt.match(/当前上下文<\/span><span[^>]*>([\d,]+)\s*\(新增\s*([\d,]+)\s*\+\s*缓存\s*([\d,]+),\s*([\d.]+)%\)/) ||
      tt.match(/Context<\/span><span[^>]*>([\d,]+)\s*\(New\s*([\d,]+)\s*\+\s*Cache\s*([\d,]+),\s*([\d.]+)%\)/i);
    if (mCtx) {
      usedTokens = parseInt(mCtx[1].replace(/,/g, ''), 10) || 0;
      newInTokens = parseInt(mCtx[2].replace(/,/g, ''), 10) || 0;
      lastCacheTokens = parseInt(mCtx[3].replace(/,/g, ''), 10) || 0;
      lastCachePct = mCtx[4] || '0.0';
    } else {
      // 2. Compact mode (v6.2.2 default: 会话总计 bar + 本轮净增 + 缓存率)
      const mBar = tt.match(/class="ag-tt-bar-lbl[^"]*"[^>]*>([\d.,]+[kKmM]?)\s*\/\s*([\d.,]+[kKmM]?)\s*\(([\d.]+)%\)/);
      if (mBar) {
        usedTokens = parseTokCompact(mBar[1]);
      }
      const mTurnIn =
        tt.match(/(?:本轮净增|Net Input)<\/span><span[^>]*>(?:<span[^>]*>)?\+([\d.,]+[kKmM]?)<\/span><span[^>]*>(?:缓存率|Cache)\s*([\d.]+)%/i);
      if (mTurnIn) {
        newInTokens = parseTokCompact(mTurnIn[1]);
        lastCachePct = mTurnIn[2] || '0.0';
        const pctNum = parseFloat(lastCachePct) || 0;
        if (usedTokens > 0 && pctNum > 0) {
          lastCacheTokens = Math.round(usedTokens * (pctNum / 100));
          if (newInTokens === 0) newInTokens = Math.max(0, usedTokens - lastCacheTokens);
        }
      } else if (usedTokens > 0) {
        lastCacheTokens = usedTokens;
      }
    }

    let outTokens = 0;
    let thinkTokens = 0;
    let respTokens = 0;
    const mOut =
      tt.match(/本步输出量<\/span><span[^>]*>([\d,]+)\s*\(思考链\s*([\d,]+)\s*\+\s*正文\/工具\s*([\d,]+)\)/) ||
      tt.match(/Step Output<\/span><span[^>]*>([\d,]+)\s*\(Think\s*([\d,]+)\s*\+\s*Resp\s*([\d,]+)\)/i);
    if (mOut) {
      outTokens = parseInt(mOut[1].replace(/,/g, ''), 10) || 0;
      thinkTokens = parseInt(mOut[2].replace(/,/g, ''), 10) || 0;
      respTokens = parseInt(mOut[3].replace(/,/g, ''), 10) || 0;
    } else {
      const mOutMerged =
        tt.match(/(?:本步输出量|本轮输出)<\/span><span[^>]*>([\d.,]+[kKmM]?)\s*\((?:接口合并计入思考链|接口合并计入思考链)\)/) ||
        tt.match(/(?:Step Output|Output)<\/span><span[^>]*>([\d.,]+[kKmM]?)\s*\(Think\+Resp merged\)/i);
      if (mOutMerged) {
        outTokens = parseTokCompact(mOutMerged[1]);
        respTokens = outTokens;
      } else {
        const mSplit = tt.match(/(?:思考链|Think)\s*([\d.]+)%[\s\S]*?(?:正文\/工具|Resp)\s*([\d.]+)%/i);
        if (mSplit) {
          const tPct = parseFloat(mSplit[1]) || 0;
          const rPct = parseFloat(mSplit[2]) || 0;
          thinkTokens = Math.round(tPct);
          respTokens = Math.round(rPct);
          outTokens = thinkTokens + respTokens;
        }
      }
    }

    let tps = 0;
    const mSpd =
      tt.match(/生成速度<\/span><span[^>]*>(?:流式\s*([\d.]+)\s*tok\/s\s*\|\s*)?端到端(?:（[^）]*）)?\s*([\d.]+)\s*tok\/s/) ||
      tt.match(/Throughput<\/span><span[^>]*>(?:Stream\s*([\d.]+)\s*tok\/s\s*\|\s*)?E2E\s*([\d.]+)\s*tok\/s/i);
    if (mSpd) {
      tps = parseFloat(mSpd[1] || mSpd[2] || '0') || 0;
    }

    let avgTps = Math.round(tps);
    if (payload.cascadeId && tps > 0) {
      let rec = avgTpsTracker.get(payload.cascadeId);
      if (!rec) {
        rec = { lastSig: '', sum: 0, count: 0 };
        avgTpsTracker.set(payload.cascadeId, rec);
      }
      if (rec.lastSig !== payload.sig) {
        rec.lastSig = payload.sig;
        rec.sum += tps;
        rec.count += 1;
      }
      if (rec.count > 0) avgTps = Math.round(rec.sum / rec.count);
    }

    let sessionCachePct = '0.0';
    let sessionCacheStr = '0';
    const mCum =
      tt.match(/累计输入量<\/span><span[^>]*>新增\s*([\d.]+[kKmM]?)\s*\+\s*缓存读取\s*([\d.]+[kKmM]?)\s*\(命中率\s*([\d.]+)%\)/) ||
      tt.match(/Total Input<\/span><span[^>]*>New\s*([\d.]+[kKmM]?)\s*\+\s*Cache\s*([\d.]+[kKmM]?)\s*\(([\d.]+)%\s*hit\)/i);
    if (mCum) {
      sessionCacheStr = (mCum[2] || '0').toUpperCase();
      sessionCachePct = mCum[3] || '0.0';
    } else {
      const mAvgCache = tt.match(/(?:全轮次平均缓存|Avg Cache)\s*<\/span><span[^>]*>([\d.]+)%/i);
      if (mAvgCache) {
        sessionCachePct = mAvgCache[1] || '0.0';
        sessionCacheStr = lastCacheTokens > 0 ? formatTokCompactUpper(lastCacheTokens) : '—';
      }
    }

    const remainTokens = Math.max(0, windowLimit - usedTokens);
    const pctExact = windowLimit > 0 ? Math.min(999.9, (usedTokens / windowLimit) * 100) : 0;
    const pctInt = Math.round(pctExact);

    return {
      hasData: true,
      usedTokens,
      remainTokens,
      windowLimit,
      pctExact,
      pctInt,
      newInTokens,
      lastCacheTokens,
      lastCachePct,
      outTokens,
      thinkTokens,
      respTokens,
      tps,
      avgTps,
      sessionCachePct,
      sessionCacheStr,
      modelLabel
    };
  }

  function getGaugeVisualStatus(pct) {
    if (pct >= 92) return { color: '#EF4444', level: 'crit', text: '即将耗尽' };
    if (pct >= 75) return { color: '#F59E0B', level: 'warn', text: '占用偏高' };
    if (pct >= 45) return { color: '#38BDF8', level: 'mid', text: '占用适中' };
    return { color: '#22C55E', level: 'ok', text: '空间充裕' };
  }

  function buildMiniRingSvg(pct, strokeColor) {
    const clamped = Math.max(0, Math.min(100, pct));
    const r = 5.6;
    const circ = 2 * Math.PI * r;
    const arcMax = circ * 0.75; // 270° 开口圆弧
    const arcFill = (clamped / 100) * arcMax;
    return `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="${r}" stroke="currentColor" stroke-opacity="0.2" stroke-width="2" stroke-dasharray="${arcMax.toFixed(2)} ${circ.toFixed(2)}" stroke-linecap="round" transform="rotate(135 8 8)"/>
      <circle cx="8" cy="8" r="${r}" stroke="${strokeColor}" stroke-width="2" stroke-dasharray="${arcFill.toFixed(2)} ${circ.toFixed(2)}" stroke-linecap="round" transform="rotate(135 8 8)"/>
      <circle cx="8" cy="8" r="1.45" fill="${strokeColor}"/>
    </svg>`;
  }

  function buildHeroGaugeSvg(pct, strokeColor) {
    const clamped = Math.max(0, Math.min(100, pct));
    const r = 28;
    const circ = 2 * Math.PI * r;
    const arcMax = circ * 0.75; // 270° 仪表盘弧度
    const arcFill = (clamped / 100) * arcMax;
    return `<svg viewBox="0 0 70 70" fill="none" aria-hidden="true">
      <circle cx="35" cy="35" r="${r}" stroke="rgba(255,255,255,0.12)" stroke-width="5.5" stroke-dasharray="${arcMax.toFixed(2)} ${circ.toFixed(2)}" stroke-linecap="round" transform="rotate(135 35 35)"/>
      <circle cx="35" cy="35" r="${r}" stroke="${strokeColor}" stroke-width="5.5" stroke-dasharray="${arcFill.toFixed(2)} ${circ.toFixed(2)}" stroke-linecap="round" transform="rotate(135 35 35)"/>
    </svg>`;
  }

  let popHideTimer = null;
  let compDrawerOpen = false;

  function ensureCtxPopoverCard() {
    let card = document.getElementById('ag-ctx-popover-card');
    if (!card && document.body) {
      card = document.createElement('div');
      card.id = 'ag-ctx-popover-card';
      card.setAttribute('data-ag-plugin-ui', '1');
      card.setAttribute('data-ag-no-i18n', '1');
      document.body.appendChild(card);

      card.addEventListener('mouseenter', () => {
        if (popHideTimer) {
          clearTimeout(popHideTimer);
          popHideTimer = null;
        }
      });
      card.addEventListener('mouseleave', () => {
        scheduleHidePopover();
      });
      card.addEventListener('click', (e) => {
        const t = e.target;
        if (!t || !t.closest) return;
        if (t.closest('[data-ag-act="toggle-comp"]')) {
          e.stopPropagation();
          compDrawerOpen = !compDrawerOpen;
          renderPopoverContent(card, window.__ag_last_rich_metrics);
        } else if (t.closest('[data-ag-act="cycle-limit"]')) {
          e.stopPropagation();
          cycleWindowLimit();
        } else if (t.closest('[data-ag-act="run-compact"]')) {
          e.stopPropagation();
          const wasBusy = isAgentBusy();
          if (!wasBusy) hidePopoverNow();
          executeSlashCompact(true);
        } else if (t.closest('[data-ag-act="copy-handoff"]')) {
          e.stopPropagation();
          if (typeof window.__ag_copy_handoff === 'function') window.__ag_copy_handoff();
        } else if (t.closest('[data-ag-act="toggle-perf"]')) {
          e.stopPropagation();
          if (typeof window.__ag_toggle_perf_mode === 'function') {
            window.__ag_toggle_perf_mode();
            renderPopoverContent(card, window.__ag_last_rich_metrics);
          }
        } else if (t.closest('[data-ag-act="toggle-auto"]')) {
          e.stopPropagation();
          const next = !isAutoCompactEnabled();
          setAutoCompactEnabled(next);
          updateAutoCompactBadge(window.__ag_last_metrics || null);
          showCompactToast(
            next
              ? `✅ 已开启 ${getAutoCompactThreshold()}% 自动压缩上下文守卫`
              : '⏸️ 已关闭自动压缩守卫',
            !next
          );
        }
      });
    }
    return card;
  }

  function showPopoverForPill(pill) {
    if (popHideTimer) {
      clearTimeout(popHideTimer);
      popHideTimer = null;
    }
    if (!window.__ag_last_metrics || !window.__ag_last_metrics.hasData) {
      try {
        if (typeof window.__ag_check_route_fn === 'function') window.__ag_check_route_fn();
        const cidNow = resolveActiveCascadeId();
        if (cidNow && typeof window.__agRequestMetrics === 'function') {
          window.__agRequestMetrics(JSON.stringify([cidNow]));
        }
      } catch (e) {}
    }
    const card = ensureCtxPopoverCard();
    if (!card || !pill) return;
    renderPopoverContent(card, window.__ag_last_rich_metrics);
    const r = pill.getBoundingClientRect();
    const cardW = 318;
    const left = Math.max(12, Math.min(r.right - cardW + 24, window.innerWidth - cardW - 14));
    const bottomPx = Math.max(12, window.innerHeight - r.top + 10);
    card.style.left = `${left}px`;
    card.style.bottom = `${bottomPx}px`;
    card.setAttribute('data-visible', '1');
    pill.setAttribute('data-open', '1');
  }

  function hidePopoverNow() {
    if (popHideTimer) {
      clearTimeout(popHideTimer);
      popHideTimer = null;
    }
    const card = document.getElementById('ag-ctx-popover-card');
    if (card) card.removeAttribute('data-visible');
    const pill = document.getElementById('ag-ctx-ring-pill');
    if (pill) pill.removeAttribute('data-open');
  }

  function scheduleHidePopover() {
    if (popHideTimer) clearTimeout(popHideTimer);
    popHideTimer = setTimeout(hidePopoverNow, 180);
  }

  function formatQuotaResetCountdown(resetSec) {
    if (!resetSec || resetSec <= 0) return '';
    const diffSec = Math.max(0, Math.floor(resetSec - Date.now() / 1000));
    if (diffSec <= 60) return '即将重置';
    const d = Math.floor(diffSec / 86400);
    const h = Math.floor((diffSec % 86400) / 3600);
    const m = Math.floor((diffSec % 3600) / 60);
    if (d > 0) return `${d}天${h}小时后重置`;
    if (h > 0) return `${h}小时${m}分后重置`;
    return `${m}分钟后重置`;
  }

  let cachedModelPools = { ts: 0, gemini: null, claude: null, active: null };
  function readLiveModelPoolsQuota() {
    const now = Date.now();
    const ctrl = getComposerController();
    const curMc = ctrl?.currentModelConfig;
    const parseQi = (qi) => {
      if (!qi || typeof qi.remainingFraction !== 'number') return null;
      const pct = Math.max(0, Math.min(100, qi.remainingFraction * 100));
      const sec = qi.resetTime?.seconds !== undefined ? Number(qi.resetTime.seconds) : 0;
      return { pct, resetStr: formatQuotaResetCountdown(sec) };
    };

    const activeQuota = parseQi(curMc?.quotaInfo);
    if (now - cachedModelPools.ts < 8000 && (cachedModelPools.gemini || cachedModelPools.claude || activeQuota)) {
      return { ...cachedModelPools, active: activeQuota || cachedModelPools.active };
    }

    let geminiPool = null;
    let claudePool = null;
    try {
      const rootEl = document.getElementById('root');
      const rfk = rootEl && Object.keys(rootEl).find((k) => k.startsWith('__reactContainer') || k.startsWith('__reactFiber'));
      const q = rfk ? [rootEl[rfk]] : [];
      const seen = new Set();
      const seenObjs = new Set();
      let steps = 0;
      const scan = (o, d = 0) => {
        if (!o || typeof o !== 'object' || d > 4 || seenObjs.has(o) || o.$$typeof || o instanceof Node) return;
        seenObjs.add(o);
        if ('quotaInfo' in o && typeof o.label === 'string' && o.quotaInfo) {
          const parsed = parseQi(o.quotaInfo);
          if (parsed) {
            if (!geminiPool && /^Gemini\s+4/i.test(o.label)) geminiPool = parsed;
            if (!claudePool && /^Claude\s+/i.test(o.label)) claudePool = parsed;
          }
          return;
        }
        if (Array.isArray(o)) {
          for (let i = 0; i < o.length; i++) scan(o[i], d + 1);
        } else if (!(o instanceof Map) && !(o instanceof Set)) {
          const vals = Object.values(o);
          for (let i = 0; i < vals.length; i++) scan(vals[i], d + 1);
        }
      };
      while (q.length && steps < 2800 && (!geminiPool || !claudePool)) {
        const n = q.shift();
        if (!n || seen.has(n)) continue;
        seen.add(n);
        steps++;
        scan(n.memoizedProps, 0);
        let st = n.memoizedState;
        let sc = 0;
        while (st && sc++ < 16) {
          scan(st.memoizedState, 0);
          st = st.next;
        }
        if (n.child) q.push(n.child);
        if (n.sibling) q.push(n.sibling);
      }
    } catch (e) {}

    cachedModelPools = { ts: now, gemini: geminiPool, claude: claudePool, active: activeQuota };
    return cachedModelPools;
  }

  function renderPopoverContent(card, m) {
    if (!card || !m) return;
    const st = getGaugeVisualStatus(m.pctExact);
    const pctText = m.hasData ? `${m.pctExact.toFixed(1)}%` : '—';
    const enabled = isAutoCompactEnabled();
    const threshold = getAutoCompactThreshold();

    const totalComp = Math.max(1, m.lastCacheTokens + m.newInTokens + m.outTokens);
    const wCache = ((m.lastCacheTokens / totalComp) * 100).toFixed(1);
    const wNewIn = ((m.newInTokens / totalComp) * 100).toFixed(1);
    const wOut = Math.max(1.5, (m.outTokens / totalComp) * 100).toFixed(1);

    const pools = readLiveModelPoolsQuota();
    const primaryQuota = pools.active || pools.gemini;
    let quotaHtml = '';
    if (primaryQuota) {
      const qPct = primaryQuota.pct.toFixed(1);
      const qColor = primaryQuota.pct <= 12 ? '#EF4444' : primaryQuota.pct <= 30 ? '#F59E0B' : '#22C55E';
      const subClaude =
        pools.claude && (!pools.active || !/^Claude/i.test(m.modelLabel))
          ? `<div class="ag-ctx-row" style="font-size:11.5px"><span class="ag-ctx-lbl">Claude 独立池</span><span class="ag-ctx-val">${pools.claude.pct.toFixed(0)}% 剩余${pools.claude.resetStr ? ' · ' + pools.claude.resetStr : ''}</span></div>`
          : '';
      quotaHtml = `
        <div class="ag-ctx-quota-box">
          <div class="ag-ctx-row" style="font-size:12px">
            <span class="ag-ctx-lbl">当前配额池</span>
            <span class="ag-ctx-val" style="color:${qColor}">${qPct}% 剩余${primaryQuota.resetStr ? ' · ' + primaryQuota.resetStr : ''}</span>
          </div>
          <div class="ag-ctx-quota-bar-bg"><div class="ag-ctx-quota-bar-fill" style="width:${qPct}%;background:${qColor}"></div></div>
          ${subClaude}
        </div>
      `;
    }

    card.innerHTML = `
      <div class="ag-ctx-card-hdr">
        <div class="ag-ctx-card-hdr-left">
          <span class="ag-ctx-card-title">上下文窗口</span>
          <span class="ag-ctx-comp-toggle" data-ag-act="toggle-comp">${compDrawerOpen ? '⌃' : '⌄'} 构成</span>
        </div>
        <span class="ag-ctx-status-badge" data-level="${st.level}">${st.text}</span>
      </div>
      <div class="ag-ctx-hero">
        <div class="ag-ctx-gauge-wrap">
          ${buildHeroGaugeSvg(m.pctExact, st.color)}
          <div class="ag-ctx-gauge-center">
            <span class="ag-ctx-gauge-pct">${pctText}</span>
            <span class="ag-ctx-sub" style="font-size:10.5px;color:#9CA3AF;margin-top:2px">已用</span>
          </div>
        </div>
        <div class="ag-ctx-hero-rows">
          <div class="ag-ctx-row"><span class="ag-ctx-lbl">已用 Token</span><span class="ag-ctx-val">${formatTokCompactUpper(m.usedTokens)}</span></div>
          <div class="ag-ctx-row"><span class="ag-ctx-lbl">剩余可用</span><span class="ag-ctx-val">${formatTokCompactUpper(m.remainTokens)}</span></div>
          <div class="ag-ctx-row"><span class="ag-ctx-lbl">窗口上限</span><span class="ag-ctx-val ag-ctx-limit-click" data-ag-act="cycle-limit" title="默认对齐后端真实上限 512K（自动压缩 85%≈435K 提前触发），点击可切换 512K / 1M / 256K">${formatLimitLabel(m.windowLimit)}</span></div>
        </div>
      </div>
      <div class="ag-ctx-comp-drawer" data-open="${compDrawerOpen ? '1' : '0'}">
        <div class="ag-ctx-comp-bar">
          <div style="width:${wCache}%;background:#38BDF8"></div>
          <div style="width:${wNewIn}%;background:#F59E0B"></div>
          <div style="width:${wOut}%;background:#A855F7"></div>
        </div>
        <div class="ag-ctx-comp-grid">
          <div class="ag-ctx-row"><span class="ag-ctx-lbl"><i class="ag-ctx-dot" style="background:#38BDF8"></i>缓存命中读取</span><span class="ag-ctx-val">${formatTokCompactUpper(m.lastCacheTokens)}</span></div>
          <div class="ag-ctx-row"><span class="ag-ctx-lbl"><i class="ag-ctx-dot" style="background:#F59E0B"></i>本轮新增输入</span><span class="ag-ctx-val">${formatTokCompactUpper(m.newInTokens)}</span></div>
          <div class="ag-ctx-row"><span class="ag-ctx-lbl"><i class="ag-ctx-dot" style="background:#A855F7"></i>本步输出 (思考+正文)</span><span class="ag-ctx-val">${formatTokCompactUpper(m.thinkTokens)} + ${formatTokCompactUpper(m.respTokens)}</span></div>
        </div>
      </div>
      <div class="ag-ctx-divider"></div>
      <div class="ag-ctx-meta-rows">
        <div class="ag-ctx-row"><span class="ag-ctx-lbl">采样模型</span><span class="ag-ctx-val">${m.modelLabel}</span></div>
        <div class="ag-ctx-row"><span class="ag-ctx-lbl">生成速率</span><span class="ag-ctx-val">${m.tps > 0 ? `${m.tps.toFixed(1)} t/s · 均 ${m.avgTps}` : '—'}</span></div>
        <div class="ag-ctx-row"><span class="ag-ctx-lbl">本次缓存</span><span class="ag-ctx-val">${m.hasData ? `${m.lastCachePct}% · ${formatTokCompactUpper(m.lastCacheTokens)}` : '—'}</span></div>
        <div class="ag-ctx-row"><span class="ag-ctx-lbl">累计缓存</span><span class="ag-ctx-val">${m.hasData ? `${m.sessionCachePct}% · ${m.sessionCacheStr}` : '—'}</span></div>
      </div>
      ${quotaHtml}
      <div class="ag-ctx-actions">
        <span class="ag-ctx-act-btn" data-ag-act="run-compact" data-queued="${window.__ag_compact_queued ? '1' : '0'}" title="${window.__ag_compact_queued ? '点击取消排队压缩' : isAgentBusy() ? '当前回答仍在运行，点击排队在结束后自动执行 /compact' : '立即执行原生 /compact 压缩当前对话'}">${window.__ag_compact_queued ? '✓ 已排队 · 点击取消' : isAgentBusy() ? '⏳ 运行中 · 点击排队压缩' : '⚡ 立即压缩 (/compact)'}</span>
        <span class="ag-ctx-auto-toggle" data-ag-act="toggle-auto" data-on="${enabled ? '1' : '0'}" title="达到 ${threshold}% 时空闲自动执行 /compact">${enabled ? `● ${threshold}%自动:开` : '○ 自动:关'}</span>
      </div>
    `;
  }

  function findComposerRightGroup() {
    const box = document.getElementById('antigravity.agentSidePanelInputBox');
    if (!box) return null;
    const footer =
      box.querySelector('.agy-composer-footer') ||
      box.querySelector('div.flex.w-full.items-center.justify-between');
    if (!footer) return null;
    return footer.lastElementChild || null;
  }

  function updateAutoCompactBadge(payload) {
    const isChatPage = window.location.pathname.startsWith('/c/');
    let pill = document.getElementById('ag-ctx-ring-pill');

    if (!isChatPage) {
      if (pill) pill.style.display = 'none';
      hidePopoverNow();
      return;
    }

    const rightGroup = findComposerRightGroup();
    if (!rightGroup) return;

    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'ag-ctx-ring-pill';
      pill.setAttribute('data-ag-plugin-ui', '1');
      pill.setAttribute('data-ag-no-i18n', '1');
      pill.addEventListener('mouseenter', () => showPopoverForPill(pill));
      pill.addEventListener('mouseleave', () => scheduleHidePopover());
      pill.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const card = document.getElementById('ag-ctx-popover-card');
        if (card && card.getAttribute('data-visible') === '1') {
          hidePopoverNow();
        } else {
          showPopoverForPill(pill);
        }
      });
      pill.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const nextState = !isAutoCompactEnabled();
        setAutoCompactEnabled(nextState);
        updateAutoCompactBadge(window.__ag_last_metrics || null);
        showCompactToast(
          nextState
            ? `✅ 已开启 ${getAutoCompactThreshold()}% 自动压缩上下文守卫`
            : '⏸️ 已关闭自动压缩守卫',
          !nextState
        );
      });
    }

    // 挂载到 rightGroup 最左侧（「极速模式」左侧），保持官方「极速模式 + 语音 + 发送」位置纹丝不动
    if (rightGroup.firstElementChild !== pill) {
      rightGroup.insertBefore(pill, rightGroup.firstElementChild);
    }

    if (pill.style.display === 'none') {
      pill.style.display = 'inline-flex';
    }

    const currentCid = resolveActiveCascadeId();
    const payloadCid = payload && typeof payload.cascadeId === 'string' ? payload.cascadeId.trim().toLowerCase() : '';
    const validPayload =
      payload && payload.hasData && (!currentCid || !payloadCid || payloadCid === currentCid) ? payload : null;

    const rich = extractRichMetrics(validPayload);
    window.__ag_last_rich_metrics = rich;
    const st = getGaugeVisualStatus(rich.pctExact);
    pill.innerHTML = `${buildMiniRingSvg(rich.pctExact, st.color)}<span>${rich.hasData ? rich.pctInt + '%' : '—'}</span>`;

    const openCard = document.getElementById('ag-ctx-popover-card');
    if (openCard && openCard.getAttribute('data-visible') === '1') {
      renderPopoverContent(openCard, rich);
    }

    const enabled = isAutoCompactEnabled();
    const threshold = getAutoCompactThreshold();
    if (!enabled || !validPayload || !validPayload.hasData || !validPayload.cascadeId) return;
    if (rich.pctExact < threshold) return;

    const now = Date.now();
    const lastRecord = compactCooldownMap.get(validPayload.cascadeId);
    if (lastRecord) {
      const prevTokens = Number(lastRecord.usedTokens || 0);
      const curTokens = Number(rich.usedTokens || 0);
      const droppedEnough = prevTokens > 0 && curTokens > 0 && curTokens <= prevTokens * 0.85;
      if (!droppedEnough) {
        // 若上次自动压缩后上下文未明显下降（例如后端 5 分钟超时或芯片未就绪），熔断 30 分钟避免无限重发
        if (now - lastRecord.ts < 1800000) {
          if (!lastRecord.warned && now - lastRecord.ts >= 15000) {
            lastRecord.warned = true;
            showCompactToast('⚠️ 自动 /compact 未生效或超时，已暂停本会话自动压缩（可手动重试或新开会话）', true);
          }
          return;
        }
      } else if (now - lastRecord.ts < 180000 || lastRecord.sig === validPayload.sig) {
        return;
      }
    }

    if (window.__ag_pending_compact_timer) clearTimeout(window.__ag_pending_compact_timer);
    window.__ag_pending_compact_timer = setTimeout(() => {
      window.__ag_pending_compact_timer = null;
      if (!isAutoCompactEnabled()) return;
      if (isAgentBusy()) return;
      const editor = getComposerEditor();
      if (!editor || getEditorText(editor).length > 0 || document.activeElement === editor) return;

      const latestPayload = window.__ag_last_metrics;
      if (!latestPayload || latestPayload.cascadeId !== validPayload.cascadeId) return;
      const latestRich = extractRichMetrics(latestPayload);
      if (latestRich.pctExact < getAutoCompactThreshold()) return;

      compactCooldownMap.set(validPayload.cascadeId, {
        ts: Date.now(),
        sig: latestPayload.sig,
        usedTokens: latestRich.usedTokens || 0,
        warned: false
      });
      executeSlashCompact(false);
    }, 1800);
  }

  if (typeof window.__ag_render_metrics === 'function' && !window.__ag_orig_render_metrics_v1) {
    window.__ag_orig_render_metrics_v1 = window.__ag_render_metrics;
  }
  if (window.__ag_orig_render_metrics_v1) {
    window.__ag_render_metrics = function (payload) {
      window.__ag_orig_render_metrics_v1(payload);
      try {
        updateAutoCompactBadge(payload);
      } catch (e) {}
    };
    window.__ag_update_live_metrics = window.__ag_render_metrics;
  }
  try {
    updateAutoCompactBadge(window.__ag_last_metrics || null);
  } catch (e) {}
  setTimeout(() => {
    try {
      updateAutoCompactBadge(window.__ag_last_metrics || null);
    } catch (e) {}
  }, 600);

  // ============================================================================
  // 7. 「字体习惯」三档切换（默认锁定 ★ 原习惯字体）+ AreSet01 五套创意皮肤一键热切面板
  // ============================================================================
  const FONT_PREF_KEY = 'ag-user-font-pref';
  const ARESET_SKIN_KEY = 'ag-areset-active-skin';

  function getFontPref() {
    try {
      const v = localStorage.getItem(FONT_PREF_KEY);
      if (v === 'classic' || v === 'serif' || v === 'skin') return v;
    } catch (e) {}
    return 'classic'; // 默认启用您习惯的原版经典字体
  }

  function applyFontPref(pref) {
    const valid = pref === 'serif' || pref === 'skin' ? pref : 'classic';
    try {
      localStorage.setItem(FONT_PREF_KEY, valid);
    } catch (e) {}
    if (document.documentElement) {
      document.documentElement.setAttribute('data-ag-font-pref', valid);
    }
    syncAppearanceExtraRowsState();
  }

  function getActiveAresetSkin() {
    try {
      return localStorage.getItem(ARESET_SKIN_KEY) || 'none';
    } catch (e) {
      return 'none';
    }
  }

  function cleanupAresetSkinDom() {
    const st = document.getElementById('ag-areset-skin-style');
    if (st) st.remove();
    const dpr = document.getElementById('px-dpr-grid');
    if (dpr) dpr.remove();
    document.querySelectorAll('[id^="px-lens-"], #px-glass-panel-pill, #px-glass-panel-card').forEach((el) => el.remove());
  }

  function selectAresetSkin(skin, fromChuanbanClick = false) {
    const targetSkin = skin || 'none';
    try {
      localStorage.setItem(ARESET_SKIN_KEY, targetSkin);
    } catch (e) {}

    if (targetSkin === 'none') {
      cleanupAresetSkinDom();
      if (typeof window.__agApplyAresetSkin === 'function') {
        try {
          window.__agApplyAresetSkin('none');
        } catch (e) {}
      }
      syncAppearanceExtraRowsState();
      return;
    }

    // 启用 AreSet 创意皮肤前，先将船板切到 A 原版直通档，保留全套汉化同时避免双皮肤底色冲突
    if (!fromChuanbanClick) {
      const nativeBtn = document.querySelector('[data-ag-theme-toggle-group="1"] button:first-child');
      if (nativeBtn && document.body?.getAttribute('data-ag-preset') !== 'native') {
        try {
          nativeBtn.click();
        } catch (e) {}
      }
      // 若选的是 8-Bit 像素风且用户没手动改过字体，提示或自动支持像素字体；保持用户当前字体偏好选择
    }

    if (typeof window.__agApplyAresetSkin === 'function') {
      try {
        window.__agApplyAresetSkin(targetSkin);
      } catch (e) {}
    } else {
      showCompactToast('⏳ 正在连接后台皮肤引擎，请稍候再试...', true);
    }
    syncAppearanceExtraRowsState();
  }

  window.__ag_on_areset_skin_applied = (skinName) => {
    try {
      localStorage.setItem(ARESET_SKIN_KEY, skinName || 'none');
    } catch (e) {}
    if (!skinName || skinName === 'none') {
      cleanupAresetSkinDom();
    }
    syncAppearanceExtraRowsState();
  };

  function syncAppearanceExtraRowsState() {
    const curFont = getFontPref();
    const curSkin = getActiveAresetSkin();
    document.querySelectorAll('[data-ag-font-pref-btn]').forEach((btn) => {
      btn.setAttribute('data-active', btn.getAttribute('data-ag-font-pref-btn') === curFont ? '1' : '0');
    });
    document.querySelectorAll('[data-ag-areset-skin-btn]').forEach((btn) => {
      btn.setAttribute('data-active', btn.getAttribute('data-ag-areset-skin-btn') === curSkin ? '1' : '0');
    });
  }

  function mountAppearanceExtraRows() {
    const anchors = [];
    const langRows = document.querySelectorAll('[data-ag-lang-row="1"]');
    for (let i = 0; i < langRows.length; i++) {
      if (langRows[i].parentElement) anchors.push({ row: langRows[i], card: langRows[i].parentElement });
    }
    if (!anchors.length) {
      const tgs = document.querySelectorAll('[data-slot="toggle-group"][data-ag-theme-toggle-group="1"]');
      for (let i = 0; i < tgs.length; i++) {
        const card = tgs[i].closest('.agy-card') || tgs[i].parentElement?.parentElement;
        const row = tgs[i].closest('.flex.justify-between') || tgs[i].parentElement;
        if (card && row) anchors.push({ row, card });
      }
    }
    if (!anchors.length) {
      const updRows = document.querySelectorAll('[data-ag-patch-update-row="1"]');
      for (let i = 0; i < updRows.length; i++) {
        if (updRows[i].parentElement) anchors.push({ row: updRows[i], card: updRows[i].parentElement });
      }
    }
    if (!anchors.length) return;

    for (let i = 0; i < anchors.length; i++) {
      const langRow = anchors[i].row;
      const card = anchors[i].card;
      if (!card) continue;

      // 绑定上方船板 7 套皮肤按钮点击：点船板非原版皮肤时自动退出 AreSet 创意皮肤
      const themeGroup = card.querySelector('[data-ag-theme-toggle-group="1"]');
      if (themeGroup && !themeGroup.__agAresetBound) {
        themeGroup.__agAresetBound = true;
        themeGroup.addEventListener(
          'click',
          (e) => {
            const btn = e.target && e.target.closest ? e.target.closest('button') : null;
            if (!btn) return;
            const isFirstNativeBtn = btn === themeGroup.firstElementChild;
            if (!isFirstNativeBtn && getActiveAresetSkin() !== 'none') {
              selectAresetSkin('none', true);
            }
          },
          true
        );
      }

      // 1) 挂载「字体习惯」切换行
      if (!card.querySelector('[data-ag-font-pref-row="1"]')) {
        const fontRow = document.createElement('div');
        fontRow.setAttribute('data-ag-font-pref-row', '1');
        fontRow.setAttribute('data-ag-plugin-ui', '1');
        fontRow.setAttribute('data-ag-no-i18n', '1');
        fontRow.className = langRow.className || 'py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center';

        const left = document.createElement('div');
        left.className = 'flex-1 flex flex-col gap-0.5';
        left.innerHTML = `<div class="flex items-center gap-1.5"><span>字体习惯</span></div><span class="text-xs text-muted-foreground">默认锁定您习惯的经典更纱/Georgia字体，亦可切换书卷衬线或皮肤自带像素字</span>`;

        const right = document.createElement('div');
        right.className = 'shrink-0';
        const grp = document.createElement('div');
        grp.className = 'ag-ext-pill-group';

        const fontOpts = [
          { id: 'classic', label: '★ 原习惯字体', tip: '使用升级前的更纱黑体 UI + Georgia / 等距更纱 Slab 正文（清脆零晕墨）' },
          { id: 'serif', label: 'v6 书卷衬线', tip: '使用船板 v6.2.2 的 Google Sans Flex + Anthropic Serif 书卷排版' },
          { id: 'skin', label: '跟随皮肤', tip: '释放草墨无衬线或 AreSet 皮肤自带的 Fusion Pixel 中文点阵像素字体' }
        ];
        for (const opt of fontOpts) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'ag-ext-pill-btn';
          b.setAttribute('data-ag-font-pref-btn', opt.id);
          b.title = opt.tip;
          b.textContent = opt.label;
          b.addEventListener('click', () => applyFontPref(opt.id));
          grp.appendChild(b);
        }
        right.appendChild(grp);
        fontRow.appendChild(left);
        fontRow.appendChild(right);
        langRow.insertAdjacentElement('afterend', fontRow);
      }

      // 2) 挂载「创意换肤 (AreSet01)」五套皮肤切换行
      if (!card.querySelector('[data-ag-areset-skin-row="1"]')) {
        const anchor = card.querySelector('[data-ag-font-pref-row="1"]') || langRow;
        const skinRow = document.createElement('div');
        skinRow.setAttribute('data-ag-areset-skin-row', '1');
        skinRow.setAttribute('data-ag-plugin-ui', '1');
        skinRow.setAttribute('data-ag-no-i18n', '1');
        skinRow.className = langRow.className || 'py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center flex-wrap';

        const left = document.createElement('div');
        left.className = 'flex-1 flex flex-col gap-0.5 min-w-[140px]';
        left.innerHTML = `<div class="flex items-center gap-1.5"><span>创意换肤 (AreSet)</span></div><span class="text-xs text-muted-foreground">零改安装包一键切换 P5怪盗 / 抹茶手账 / 漫画手绘 / 8-Bit像素 / 液态玻璃</span>`;

        const right = document.createElement('div');
        right.className = 'shrink-0';
        const grp = document.createElement('div');
        grp.className = 'ag-ext-pill-group';

        const skinOpts = [
          { id: 'none', label: '关闭', tip: '使用上方船板 7 套书卷/莫兰迪/草木主题' },
          { id: 'phantom', label: '🎭 P5怪盗', tip: 'Persona 5 潮酷怪盗红黑波普风' },
          { id: 'matcha', label: '🍵 抹茶手账', tip: '治愈系日式抹茶和纸日记手账风' },
          { id: 'doodle', label: '✒️ 漫画手绘', tip: '纯线稿漫画分镜框 + 落款红印手绘风' },
          { id: 'pixel', label: '👾 8-Bit像素', tip: 'Sweetie-16 复古像素极客风（切换「跟随皮肤」字体可看点阵像素字）' },
          { id: 'glass', label: '🔮 液态玻璃', tip: '极光流体壁纸 + 边缘透镜折射毛玻璃拟态风' }
        ];
        for (const opt of skinOpts) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'ag-ext-pill-btn';
          b.setAttribute('data-ag-areset-skin-btn', opt.id);
          b.title = opt.tip;
          b.textContent = opt.label;
          b.addEventListener('click', () => selectAresetSkin(opt.id, false));
          grp.appendChild(b);
        }
        right.appendChild(grp);
        skinRow.appendChild(left);
        skinRow.appendChild(right);
        anchor.insertAdjacentElement('afterend', skinRow);
      }
    }
    syncAppearanceExtraRowsState();
  }

  // 初始化立即应用用户字体偏好（默认 ★ 原习惯经典字体）
  applyFontPref(getFontPref());

  if (window.__ag_appearance_ext_obs) {
    try {
      window.__ag_appearance_ext_obs.disconnect();
    } catch (e) {}
  }
  let appearanceExtTimer = null;
  window.__ag_appearance_ext_obs = new MutationObserver((muts) => {
    if (appearanceExtTimer) return;
    let mayHaveSettings = false;
    for (let i = 0; i < muts.length; i++) {
      const m = muts[i];
      if (!m.addedNodes || !m.addedNodes.length) continue;
      const t = m.target && m.target.nodeType === 1 ? m.target : null;
      if (t && t.closest && t.closest('[data-testid="autoscroll-viewport"], .monaco-editor, .xterm, pre, code')) {
        continue;
      }
      mayHaveSettings = true;
      break;
    }
    if (!mayHaveSettings) return;
    appearanceExtTimer = setTimeout(() => {
      appearanceExtTimer = null;
      if (document.querySelector('[data-ag-lang-row="1"]:not([data-ag-ext-checked="1"])')) {
        document.querySelectorAll('[data-ag-lang-row="1"]').forEach((el) => el.setAttribute('data-ag-ext-checked', '1'));
        mountAppearanceExtraRows();
      } else if (document.querySelector('[data-ag-lang-row="1"]') && !document.querySelector('[data-ag-font-pref-row="1"]')) {
        mountAppearanceExtraRows();
      }
    }, 180);
  });
  if (document.body) {
    window.__ag_appearance_ext_obs.observe(document.body, { childList: true, subtree: true });
    mountAppearanceExtraRows();
  }

  // ============================================================================
  // 8. 超长代码块右上角一键「▾ 展开 / ▴ 收起」悬浮按钮（>26 行代码块自动挂载，不打断流式输出）
  // ============================================================================
  function enhanceLongCodeBlocks() {
    if (document.hidden) return;
    const viewport = document.querySelector('[data-testid="autoscroll-viewport"]');
    if (!viewport) return;
    const pres = viewport.querySelectorAll('pre:not([data-ag-fold-ready])');
    for (let i = 0; i < pres.length; i++) {
      const pre = pres[i];
      const txt = pre.textContent || '';
      if (txt.length < 400) continue;
      const lineCount = txt.split('\n').length;
      if (lineCount < 26) continue;
      pre.setAttribute('data-ag-fold-ready', '1');
      pre.classList.add('ag-code-collapsible');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ag-code-fold-btn';
      btn.setAttribute('data-ag-plugin-ui', '1');
      btn.setAttribute('data-ag-no-i18n', '1');
      btn.textContent = `▴ 收起 (${lineCount}行)`;
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const collapsed = pre.classList.toggle('ag-code-collapsed');
        btn.textContent = collapsed ? `▾ 展开全部 (${lineCount}行)` : `▴ 收起 (${lineCount}行)`;
      });
      pre.appendChild(btn);
    }
  }
  if (window.__ag_code_fold_timer) clearInterval(window.__ag_code_fold_timer);
  window.__ag_code_fold_timer = setInterval(enhanceLongCodeBlocks, 4500);
  setTimeout(enhanceLongCodeBlocks, 1200);
})();

/* __AG_PLUGIN_SIDEBAR_ENHANCE_START__ */
/**
 * agy-sidebar-enhance — Standalone user/custom.js plugin for chuanban-antigravity-theme-patch >= 6.0.0
 *
 * Features:
 * - Bell toggle icon in the "Projects" sidebar header that switches the entire Projects list
 *   in-place to a DSH-style time-grouped "Recent" view (top 15 conversations grouped by
 *   Active / Today / Yesterday / Earlier, single-line title + right-aligned project name).
 * - Full native-parity hover action bar on every Recent row (Archive/Stop, Pin/Unpin, More ⋮)
 *   plus right-click & kebab menu matching Antigravity's native menu (Rename, Pin/Unpin,
 *   Mark Read/Unread, Copy Name/ID/Project, Split Right/Down, Archive, Delete).
 * - Collapsed project folder status badges (aggregated pending / running / unread indicators).
 * - Independent switches in Settings -> Appearance, synced across windows via localStorage.
 * - Full chuanban 5-theme palette, font stack & [ EN | 中文 ] language sync.
 *
 * Credits (MIT License):
 * - Sidebar Redux/Fiber state & Recent/Folder-Status logic adapted from fxzer/agy-kit (src/folder-status.js, src/recent-section.js).
 * - chuanban user/ layer plugin & Appearance settings pattern adapted from ghang/ghang-antigravity-local-ui.
 */
(function (ctx) {
  'use strict';

  try {
    if (typeof window.__ag_teardown_sidebar_enhance_fn === 'function') {
      window.__ag_teardown_sidebar_enhance_fn();
    }
  } catch (e) {}

  const PREFS_STORAGE_KEY = 'ag_sidebar_enhance_prefs_v1';
  const RECENT_LIMIT = 15;
  const RECENT_LIST_WRAP_ID = 'ag-sb-recent-list-wrap';
  const KEBAB_MENU_ID = 'ag-sb-kebab-menu';
  const KEBAB_SUBMENU_ID = 'ag-sb-kebab-submenu';
  const DELETE_BACKDROP_ID = 'ag-sb-delete-backdrop';
  const RECENT_MODE_ATTR = 'data-ag-sb-recent-mode';
  const LIST_ROOT_ATTR = 'data-ag-sb-list-root';
  const STICKY_HDR_ATTR = 'data-ag-sb-sticky-hdr';
  const STATE_WATCH_INTERVAL_MS = 1500;

  const CASCADE_STATUS = { UNSPECIFIED: 0, IDLE: 1, RUNNING: 2, CANCELING: 3, BUSY: 4 };
  const IGNORED_TRAJECTORY_TYPES = new Set([21, 22, 23]);

  const COPY = {
    en: {
      title: 'Recent',
      aria: 'Recent conversations',
      empty: 'No recent conversations',
      toggleToRecent: 'Switch to Recent (15)',
      toggleToProjects: 'Back to Projects',
      groupActive: 'Active',
      groupToday: 'Today',
      groupYesterday: 'Yesterday',
      groupEarlier: 'Earlier',
      pendingLabel: 'action required',
      runningLabel: 'running',
      unreadLabel: 'unread',
      actArchive: 'Archive conversation',
      actStop: 'Stop execution',
      actPin: 'Pin conversation',
      actUnpin: 'Unpin conversation',
      actMore: 'More options',
      menuRename: 'Rename',
      menuPin: 'Pin',
      menuUnpin: 'Unpin',
      menuMarkUnread: 'Mark Unread',
      menuMarkRead: 'Mark Read',
      menuCopy: 'Copy',
      menuCopyName: 'Conversation Name',
      menuCopyId: 'Conversation ID',
      menuCopyProject: 'Project Name',
      menuSplit: 'Split',
      menuSplitRight: 'Split Right',
      menuSplitDown: 'Split Down',
      menuArchive: 'Archive',
      menuDelete: 'Delete',
      deleteTitle: 'Delete conversation?',
      deleteDesc: (name) => `Delete "${name}" permanently? This cannot be undone.`,
      cancel: 'Cancel',
      confirmDelete: 'Delete',
      recentSettingLabel: 'Sidebar Recent Toggle',
      recentSettingDesc: 'Add bell icon in Projects header to switch to grouped top 15 recent tasks',
      folderSettingLabel: 'Collapsed Project Badges',
      folderSettingDesc: 'Show pending, running & unread badges on collapsed projects'
    },
    zh: {
      title: '最近',
      aria: '最近任务',
      empty: '暂无最近对话',
      toggleToRecent: '切换为最近任务（15 条）',
      toggleToProjects: '返回项目管理',
      groupActive: '进行中',
      groupToday: '今天',
      groupYesterday: '昨天',
      groupEarlier: '更早',
      pendingLabel: '待处理',
      runningLabel: '运行中',
      unreadLabel: '已完成未读',
      actArchive: '归档对话',
      actStop: '停止执行',
      actPin: '置顶对话',
      actUnpin: '取消置顶',
      actMore: '更多选项',
      menuRename: '重命名',
      menuPin: '置顶',
      menuUnpin: '取消置顶',
      menuMarkUnread: '标记为未读',
      menuMarkRead: '标记为已读',
      menuCopy: '复制',
      menuCopyName: '对话名称',
      menuCopyId: '对话 ID',
      menuCopyProject: '项目名称',
      menuSplit: '分屏打开',
      menuSplitRight: '向右分屏',
      menuSplitDown: '向下分屏',
      menuArchive: '归档',
      menuDelete: '删除',
      deleteTitle: '删除对话？',
      deleteDesc: (name) => `确定永久删除「${name}」吗？此操作无法撤销。`,
      cancel: '取消',
      confirmDelete: '删除',
      recentSettingLabel: '侧边栏最近任务切换',
      recentSettingDesc: '在项目管理右侧新增小铃铛图标，点击切换为按时间分组的最近 15 条任务',
      folderSettingLabel: '折叠项目状态角标',
      folderSettingDesc: '项目折叠时聚合显示待授权、运行中与已完成未读角标'
    }
  };

  // Native Material Symbols SVGs (0 -960 960 960) matching Antigravity 2.35.0
  const BELL_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M180-210v-60h70v-290q0-88 53.5-154.5T440-802v-28q0-17 11.5-28.5T480-870q17 0 28.5 11.5T520-830v28q83 21 136.5 87.5T710-560v290h70v60H180Zm300-300Zm0 410q-33 0-56.5-23.5T400-180h160q0 33-23.5 56.5T480-100ZM310-270h340v-290q0-71-49.5-120.5T480-730q-71 0-120.5 49.5T310-560v290Z"/></svg>';
  const ARCHIVE_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-256.16L626.15-402.31L584-444.46l-74,74v-178H450v178l-74-74l-42.15,42.15L480-256.16ZM200-643.85v431.54q0,5.39 3.46,8.85t8.85,3.46H747.69q5.39,0 8.85-3.46t3.46-8.85V-643.85H200ZM215.39-140q-29.92,0-52.65-22.73T140-215.39V-679.77q0-12.85 4.12-24.5t12.35-21.5l56.15-67.92q9.85-12.85 24.62-19.58T268.46-820h422.3q16.46,0 31.42,6.73T747-793.69L803.54-725q8.23,9.85 12.35,21.69T820-678.61v463.23q0,29.92-22.73,52.65T744.61-140H215.39Zm0.23-563.84H744l-43.62-51.92q-1.92-1.92-4.42-3.08T690.77-760H268.85q-2.69,0-5.19,1.15t-4.42,3.08l-43.62,51.92Z"/></svg>';
  const STOP_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M330-330H630V-630H330v300ZM480-100q-79,0-148.5-30t-121-81.5T130-332T100-480t30-148.5t81.5-121T332-830T480-860t148.5,30t121,81.5T830-628T860-480t-30,148.5t-81.5,121T628-130T480-100Zm0-60q134,0 227-93t93-227t-93-227t-227-93t-227,93t-93,227t93,227t227,93Z"/></svg>';
  const PIN_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M620-471.54L691.54-400v60H510v220L480-90l-30-30V-340H268.46v-60L340-471.54V-760H300v-60H660v60H620v288.46ZM354-400H606l-46-46V-760H400v314l-46,46Z"/></svg>';
  const UNPIN_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M620-528l-60-60v-172H400v12l-60-60v-12h320v60h-40v232Zm178 444L542-340h-32v220l-30 30-30-30v-220H268v-60l72-72v-120L98-834l42-42 700 700-42 42ZM354-400h128l-82-82v36l-46 46Z"/></svg>';
  const PIN_SM_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M620-471.54L691.54-400v60H510v220L480-90l-30-30V-340H268.46v-60L340-471.54V-760H300v-60H660v60H620v288.46ZM354-400H606l-46-46V-760H400v314l-46,46Z"/></svg>';
  const KEBAB_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z"/></svg>';
  const RENAME_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M200-200h57l391-391-57-57-391 391v57Zm-80 80v-170l528-527q12-11 26.5-17t30.5-6q16 0 31 6t26 18l55 56q12 11 17.5 26t5.5 30q0 16-5.5 30.5T817-647L290-120H120Z"/></svg>';
  const MAIL_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm320-280L160-640v400h640v-400L480-440Zm0-80 320-200H160l320 200Z"/></svg>';
  const COPY_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M360-240q-33 0-56.5-23.5T280-320v-480q0-33 23.5-56.5T360-880h360q33 0 56.5 23.5T800-800v480q0 33-23.5 56.5T720-240H360Zm0-80h360v-480H360v480ZM200-80q-33 0-56.5-23.5T120-160v-560h80v560h440v80H200Z"/></svg>';
  const SPLIT_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h560q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Zm240-80v-560H200v560h240Zm80 0h240v-560H520v560Z"/></svg>';
  const DELETE_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M280-120q-33 0-56.5-23.5T200-200v-520h-40v-80h200v-40h240v40h200v80h-40v520q0 33-23.5 56.5T680-120H280Zm400-600H280v520h400v-520ZM360-280h80v-360h-80v360Zm160 0h80v-360h-80v360Z"/></svg>';
  const CHEVRON_RIGHT_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="ag-sb-menu-arrow"><path d="M504-480 320-664l56-56 240 240-240 240-56-56 184-184Z"/></svg>';

  const DEFAULT_ICON_BTN_CLASS =
    'agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 flex items-center justify-center rounded-md hover:bg-sidebar-secondary';

  function normalizeBoolPref(val, fallback = true) {
    if (typeof val === 'boolean') return val;
    if (val === 'false' || val === '0' || val === 0 || val === 'off') return false;
    if (val === 'true' || val === '1' || val === 1 || val === 'on') return true;
    return fallback;
  }

  function isZhLang() {
    try {
      const attr = String(document.documentElement?.getAttribute?.('data-ag-lang') || '').trim().toLowerCase();
      if (attr) {
        if (attr === 'en' || attr.startsWith('en-')) return false;
        if (attr.startsWith('zh')) return true;
        return false;
      }
    } catch (e) {}
    if (ctx?.modules?.i18n === false) return false;
    try {
      const inst = String(ctx?.config?.installedLocale || '').trim().toLowerCase();
      if (inst === 'none' || inst === 'en' || inst.startsWith('en-')) return false;
      if (inst.startsWith('zh')) return true;
    } catch (e) {}
    if (typeof document === 'object') {
      const title = document.querySelector?.('[data-testid="section-header"]')?.getAttribute?.('data-title') || '';
      if (title) return /[\u4e00-\u9fff]/.test(title);
      const lang = document.documentElement?.lang || '';
      if (lang) return /^zh/i.test(lang);
    }
    return true;
  }

  function getCopy(zh = isZhLang()) {
    return zh ? COPY.zh : COPY.en;
  }

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  }

  function secondsOf(ts) {
    if (!ts) return 0;
    if (typeof ts === 'number') return ts;
    if (ts.seconds !== undefined && ts.seconds !== null) return Number(ts.seconds) || 0;
    return 0;
  }

  function resolvePendingKind(waitingStep) {
    const tool = String(waitingStep?.metadata?.toolCall?.name || '').split(':').pop();
    if (tool === 'ask_permission') {
      try {
        const args = JSON.parse(waitingStep?.metadata?.toolCall?.argumentsJson || '{}');
        if (args.command || args.CommandLine) return 'terminal';
        if (args.read_file || args.write_file || args.Path || args.AbsolutePath || args.TargetFile) return 'file';
      } catch (e) {}
      return 'lock';
    }
    if (/run_command|command/i.test(tool)) return 'terminal';
    if (/question|ask_user/i.test(tool)) return 'bell';
    return 'bell';
  }

  function isHiddenConversation(id, summary) {
    if (!id || !summary) return true;
    if (summary.annotations?.archived) return true;
    const meta = summary.trajectoryMetadata;
    if (meta?.parentConversationId) return true;
    if (meta?.isBattleModeFork) return true;
    if (meta?.sourceMetadata?.hideFromConversationList) return true;
    if (meta?.rootConversationId && meta.rootConversationId !== id && !summary.forkParentConversationId) return true;
    if (IGNORED_TRAJECTORY_TYPES.has(summary.trajectoryType)) return true;
    return false;
  }

  function classifyConversation(id, summary, state, activeCascadeId, hasFocus = true) {
    if (isHiddenConversation(id, summary)) return null;

    const summaries = state?.trajectorySummaries?.summaries || {};
    const indexes = state?.trajectorySummaries?.indexes;
    let waitingStep = summary.waitingSteps?.[0] || null;
    const rawChildren = indexes?.byParent?.[id];
    if (!waitingStep && rawChildren) {
      const childIds =
        typeof rawChildren[Symbol.iterator] === 'function'
          ? rawChildren
          : typeof rawChildren === 'object'
            ? Object.keys(rawChildren)
            : [];
      for (const childId of childIds) {
        const child = summaries[childId];
        if (child?.waitingSteps?.length) {
          waitingStep = child.waitingSteps[0];
          break;
        }
      }
    }
    if (waitingStep) {
      return {
        kind: 'pending',
        subkind: resolvePendingKind(waitingStep),
        title: summary.annotations?.title || summary.summary || id
      };
    }

    const status = summary.status ?? CASCADE_STATUS.UNSPECIFIED;
    const isWorking =
      !summary.killed &&
      (status === CASCADE_STATUS.RUNNING ||
        status === CASCADE_STATUS.BUSY ||
        status === CASCADE_STATUS.CANCELING ||
        !!summary.hasRunningSubagents);
    const isBackgroundWorking =
      !summary.killed &&
      (status === CASCADE_STATUS.IDLE || status === CASCADE_STATUS.UNSPECIFIED) &&
      !summary.hasRunningSubagents &&
      !!summary.notFullyIdle;

    if (isWorking || isBackgroundWorking) {
      return {
        kind: 'running',
        subkind: isWorking ? 'loading' : 'background',
        title: summary.annotations?.title || summary.summary || id
      };
    }

    if (!summary.notFullyIdle) {
      const marked = !!summary.annotations?.markedAsUnread;
      const isCurrentFocused = activeCascadeId === id && hasFocus;
      if (marked || !isCurrentFocused) {
        const lastMod = secondsOf(summary.lastModifiedTime);
        const remoteView = secondsOf(summary.annotations?.lastUserViewTime);
        const localView = Number(state?.conversation?.localLastViewedTimes?.[id] || 0);
        const viewedAt = Math.max(remoteView, localView);
        if (marked || (lastMod > 0 && lastMod > viewedAt)) {
          return {
            kind: 'unread',
            subkind: 'dot',
            title: summary.annotations?.title || summary.summary || id
          };
        }
      }
    }

    return null;
  }

  function aggregateProject(conversationIds, state, activeCascadeId, hasFocus = true, zh = isZhLang()) {
    const summaries = state?.trajectorySummaries?.summaries || {};
    const buckets = {
      pending: { kind: 'pending', count: 0, subkind: null, titles: [] },
      running: { kind: 'running', count: 0, subkind: null, titles: [] },
      unread: { kind: 'unread', count: 0, subkind: 'dot', titles: [] }
    };
    const seen = new Set();

    for (const id of conversationIds || []) {
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const item = classifyConversation(id, summaries[id], state, activeCascadeId, hasFocus);
      if (!item) continue;
      const b = buckets[item.kind];
      b.count += 1;
      if (!b.subkind || item.subkind === 'loading') b.subkind = item.subkind;
      if (b.titles.length < 3 && item.title) b.titles.push(item.title);
    }

    const active = ['pending', 'running', 'unread'].map((k) => buckets[k]).filter((b) => b.count > 0);
    if (!active.length) return { badges: [], summaryText: '', tooltipText: '', all: [] };

    const t = getCopy(zh);
    const labels = { pending: t.pendingLabel, running: t.runningLabel, unread: t.unreadLabel };
    const summaryText = active
      .map((b) => (zh ? `${b.count} 个${labels[b.kind]}` : `${b.count} ${labels[b.kind]}`))
      .join(' · ');
    const detailLines = active.flatMap((b) => b.titles.map((title) => `${labels[b.kind]}: ${title}`)).slice(0, 4);
    const tooltipText = detailLines.length ? `${summaryText}\n${detailLines.join('\n')}` : summaryText;

    return {
      badges: active.slice(0, 2),
      all: active,
      summaryText,
      tooltipText
    };
  }

  function renderBadgeIcon(kind, subkind) {
    if (kind === 'unread') {
      return '<span aria-hidden="true" data-testid="ag-sb-folder-unread-dot" class="relative inline-flex items-center justify-center shrink-0" style="width:16px;height:16px"><span class="ag-sb-unread-halo absolute rounded-full" style="width:12px;height:12px"></span><span class="ag-sb-unread-core rounded-full" style="width:6px;height:6px"></span></span>';
    }
    if (kind === 'running') {
      if (subkind === 'background') {
        return '<svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" class="opacity-70 shrink-0"><path d="M3.7 5.2L6.7 8L3.7 10.8"/><path d="M8.3 10.8H12.3"/></svg>';
      }
      return '<span aria-hidden="true" data-testid="ag-sb-status-loading-spinner" class="grid place-content-center shrink-0 opacity-70" style="width:16px;height:16px;grid-template-columns:repeat(2,4px);gap:2px"><span data-agent-state-dot="" class="ag-sb-dot-pulse rounded-full bg-current" style="width:4px;height:4px;animation-delay:0s"></span><span data-agent-state-dot="" class="ag-sb-dot-pulse rounded-full bg-current" style="width:4px;height:4px;animation-delay:-1.05s"></span><span data-agent-state-dot="" class="ag-sb-dot-pulse rounded-full bg-current" style="width:4px;height:4px;animation-delay:-0.35s"></span><span data-agent-state-dot="" class="ag-sb-dot-pulse rounded-full bg-current" style="width:4px;height:4px;animation-delay:-0.7s"></span></span>';
    }
    const glyph =
      subkind === 'terminal'
        ? '<svg aria-hidden="true" viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 5l3 3-3 3"/><path d="M8 11h4.5"/></svg>'
        : subkind === 'lock'
          ? '<svg aria-hidden="true" viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="7" width="9" height="6" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>'
          : '<svg aria-hidden="true" viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 6.5a3.5 3.5 0 1 0-7 0c0 3.2-1.3 4.3-1.3 4.3h9.6s-1.3-1.1-1.3-4.3"/><path d="M6.8 13a1.3 1.3 0 0 0 2.4 0"/></svg>';
    return `<span aria-hidden="true" class="relative inline-flex items-center justify-center shrink-0" style="width:16px;height:16px">${glyph}<span class="ag-sb-pending-dot absolute rounded-full" style="width:5px;height:5px;top:0;right:0"></span></span>`;
  }

  const bindingsCache = {
    sidebar: null,
    listDiv: null,
    fiberKey: null,
    store: null,
    router: null,
    agentService: null,
    startProjectConversation: null,
    groupsById: new Map(),
    projectLabels: new Map(),
    groupsMaxDepth: 36,
    groupsSyncedAt: 0,
    fullCrawlCount: 0
  };

  function resetBindingsCache() {
    bindingsCache.sidebar = null;
    bindingsCache.listDiv = null;
    bindingsCache.fiberKey = null;
    bindingsCache.store = null;
    bindingsCache.router = null;
    bindingsCache.agentService = null;
    bindingsCache.startProjectConversation = null;
    bindingsCache.groupsById = new Map();
    bindingsCache.projectLabels = new Map();
    bindingsCache.groupsMaxDepth = 36;
    bindingsCache.groupsSyncedAt = 0;
  }

  function extractGroupsFromFiber(startFiber, maxDepth) {
    const groupsById = new Map();
    const projectLabels = new Map();
    let foundDepth = -1;
    for (let d = 0, f = startFiber; f && d < maxDepth; d++, f = f.return) {
      for (let s = f.memoizedState; s; s = s.next) {
        const v = s.memoizedState;
        if (Array.isArray(v) && v.length && v[0]?.conversationIds) {
          for (const g of v) {
            if (g?.id) {
              groupsById.set(g.id, g.conversationIds);
              if (typeof g.label === 'string') projectLabels.set(g.id, g.label);
            }
          }
          foundDepth = d;
          break;
        }
      }
      if (groupsById.size) break;
    }
    return { groupsById, projectLabels, foundDepth };
  }

  function findSidebarBindings({ refreshGroups = true } = {}) {
    if (typeof document !== 'object') return null;
    const sidebar = document.querySelector?.('[data-testid="conversation-list-sidebar"]');
    if (!sidebar) {
      resetBindingsCache();
      return null;
    }
    const listDiv = sidebar.firstElementChild || sidebar;
    const now = Date.now();

    if (
      bindingsCache.sidebar === sidebar &&
      bindingsCache.listDiv === listDiv &&
      sidebar.isConnected !== false &&
      bindingsCache.store
    ) {
      if (refreshGroups && now - bindingsCache.groupsSyncedAt >= 250) {
        const key =
          bindingsCache.fiberKey ||
          Object.keys(listDiv).find((k) => k.startsWith('__reactFiber$')) ||
          Object.keys(sidebar).find((k) => k.startsWith('__reactFiber$'));
        const f = key ? listDiv[key] || sidebar[key] : null;
        if (f) {
          const { groupsById, projectLabels, foundDepth } = extractGroupsFromFiber(f, bindingsCache.groupsMaxDepth);
          if (groupsById.size) {
            bindingsCache.groupsById = groupsById;
            bindingsCache.projectLabels = projectLabels;
            if (foundDepth >= 0) bindingsCache.groupsMaxDepth = Math.min(36, foundDepth + 4);
          }
        }
        bindingsCache.groupsSyncedAt = now;
      }
      return {
        store: bindingsCache.store,
        router: bindingsCache.router,
        agentService: bindingsCache.agentService,
        startProjectConversation: bindingsCache.startProjectConversation,
        groupsById: bindingsCache.groupsById,
        projectLabels: bindingsCache.projectLabels,
        sidebar
      };
    }

    const key =
      Object.keys(listDiv).find((k) => k.startsWith('__reactFiber$')) ||
      Object.keys(sidebar).find((k) => k.startsWith('__reactFiber$'));
    let f = key ? listDiv[key] || sidebar[key] : null;
    let store = null;
    let router = null;
    let agentService = null;
    let startProjectConversation = null;
    let foundGroupsDepth = -1;
    const groupsById = new Map();
    const projectLabels = new Map();
    bindingsCache.fullCrawlCount += 1;

    for (let d = 0; f && d < 36; d++, f = f.return) {
      for (let s = f.memoizedState; s; s = s.next) {
        const v = s.memoizedState;
        if (!groupsById.size && Array.isArray(v) && v.length && v[0]?.conversationIds) {
          for (const g of v) {
            if (g?.id) {
              groupsById.set(g.id, g.conversationIds);
              if (typeof g.label === 'string') projectLabels.set(g.id, g.label);
            }
          }
          foundGroupsDepth = d;
        }
        if (
          !startProjectConversation &&
          Array.isArray(v) &&
          typeof v[0] === 'function' &&
          String(v[0]).includes('AGENT_MANAGER_NEW_WORKSPACE_CONVERSATION')
        ) {
          startProjectConversation = v[0];
        }
      }
      if (!store || !router || !agentService) {
        for (let c = f.dependencies?.firstContext; c; c = c.next) {
          const v = c.memoizedValue;
          if (!store && v?.store && typeof v.store.getState === 'function' && typeof v.store.subscribe === 'function') {
            store = v.store;
          }
          if (!router && v && typeof v.navigate === 'function' && v.buildLocation) {
            router = v;
          }
          if (!agentService && v && typeof v.updateConversationAnnotations === 'function') {
            agentService = v;
          }
        }
      }
      if (store && router && agentService && groupsById.size && startProjectConversation) break;
    }

    if (!store) return null;
    bindingsCache.sidebar = sidebar;
    bindingsCache.listDiv = listDiv;
    bindingsCache.fiberKey = key || null;
    bindingsCache.store = store;
    bindingsCache.router = router;
    bindingsCache.agentService = agentService;
    bindingsCache.startProjectConversation = startProjectConversation;
    bindingsCache.groupsById = groupsById;
    bindingsCache.projectLabels = projectLabels;
    bindingsCache.groupsMaxDepth = foundGroupsDepth >= 0 ? Math.min(36, foundGroupsDepth + 4) : 12;
    bindingsCache.groupsSyncedAt = now;
    return { store, router, agentService, startProjectConversation, groupsById, projectLabels, sidebar };
  }

  function isPluginDomNode(node) {
    if (!node || typeof node !== 'object') return false;
    if (
      typeof node.matches === 'function' &&
      (node.matches('.ag-sb-folder-badges') || node.matches('[data-ag-sb-ui="1"]') || node.matches('[data-ag-plugin-ui="1"]'))
    ) {
      return true;
    }
    if (
      typeof node.closest === 'function' &&
      (node.closest('.ag-sb-folder-badges') || node.closest('[data-ag-sb-ui="1"]') || node.closest('[data-ag-plugin-ui="1"]'))
    ) {
      return true;
    }
    return false;
  }

  function isSelfSidebarMutation(mutation) {
    if (!mutation) return true;
    if (isPluginDomNode(mutation.target)) return true;
    if (mutation.type === 'childList') {
      const added = Array.from(mutation.addedNodes || []);
      const removed = Array.from(mutation.removedNodes || []);
      if ((added.length > 0 || removed.length > 0) && added.every(isPluginDomNode) && removed.every(isPluginDomNode)) {
        return true;
      }
    }
    return false;
  }

  function conversationIdsForProject(projectId, state, groupsById) {
    if (groupsById?.has(projectId)) return groupsById.get(projectId);
    const summaries = state?.trajectorySummaries?.summaries || {};
    const ids = [];
    for (const [id, summary] of Object.entries(summaries)) {
      const pid = summary?.trajectoryMetadata?.projectId || 'outside-of-project';
      if (pid === projectId) ids.push(id);
    }
    return ids;
  }

  function resolveProjectLabel(summary, projectLabels) {
    const pid = summary?.trajectoryMetadata?.projectId;
    if (pid === 'outside-of-project') return '';
    if (pid && projectLabels?.has(pid)) return projectLabels.get(pid);
    const uri = summary?.trajectoryMetadata?.workspaceUris?.[0] || '';
    try {
      const name = decodeURIComponent(String(uri).split('/').filter(Boolean).pop() || '');
      return name || '';
    } catch (e) {
      return String(uri).split('/').filter(Boolean).pop() || '';
    }
  }

  function resolveProjectId(summary, projectLabels, projectLabel) {
    const pid = summary?.trajectoryMetadata?.projectId;
    if (pid && pid !== 'outside-of-project') return pid;
    const label = projectLabel ?? resolveProjectLabel(summary, projectLabels);
    if (label && projectLabels && typeof projectLabels.entries === 'function') {
      for (const [id, name] of projectLabels.entries()) {
        if (name === label && id && id !== 'outside-of-project') return id;
      }
    }
    return summary?.trajectoryMetadata?.workspaceUris?.[0] || '';
  }

  function selectRecentConversations(state, projectLabels, activeCascadeId, hasFocus = true, limit = RECENT_LIMIT) {
    const summaries = state?.trajectorySummaries?.summaries || {};
    const list = [];
    for (const [id, summary] of Object.entries(summaries)) {
      if (isHiddenConversation(id, summary)) continue;
      const title = summary.annotations?.title || summary.summary;
      if (!title) continue;
      const updatedAt = Math.max(secondsOf(summary.lastModifiedTime), secondsOf(summary.createdTime));
      const status = classifyConversation(id, summary, state, activeCascadeId, hasFocus);
      const priority = status?.kind === 'pending' ? 3 : status?.kind === 'running' ? 2 : 1;
      const project = resolveProjectLabel(summary, projectLabels);
      const projectId = project ? resolveProjectId(summary, projectLabels, project) : '';
      const pinned = Boolean(summary.annotations?.pinned);
      const isUnread = status?.kind === 'unread' || Boolean(summary.annotations?.markedAsUnread);
      list.push({
        id,
        title,
        project,
        projectId,
        updatedAt,
        status,
        priority,
        pinned,
        isUnread
      });
    }
    list.sort((a, b) => b.priority - a.priority || b.updatedAt - a.updatedAt);
    return { items: list.slice(0, limit), total: list.length };
  }

  function groupRecentConversations(items, nowMs = Date.now(), zh = isZhLang()) {
    const t = getCopy(zh);
    const nowDate = new Date(nowMs);
    const todayStartSec = Math.floor(
      new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime() / 1000
    );
    const yesterdayStartSec = todayStartSec - 86400;

    const buckets = [
      { key: 'active', label: t.groupActive, items: [] },
      { key: 'today', label: t.groupToday, items: [] },
      { key: 'yesterday', label: t.groupYesterday, items: [] },
      { key: 'earlier', label: t.groupEarlier, items: [] }
    ];

    for (const item of items || []) {
      if (item.priority >= 2) {
        buckets[0].items.push(item);
      } else if (item.updatedAt >= todayStartSec) {
        buckets[1].items.push(item);
      } else if (item.updatedAt >= yesterdayStartSec) {
        buckets[2].items.push(item);
      } else {
        buckets[3].items.push(item);
      }
    }

    return buckets.filter((b) => b.items.length > 0);
  }

  function navigateToConversation(id, router) {
    if (!id) return;
    if (router && typeof router.navigate === 'function') {
      try {
        router.navigate({ to: '/c/$cascadeId', params: { cascadeId: id } });
        return;
      } catch (e) {}
    }
    const existing = typeof document === 'object' ? document.querySelector?.(`a[href*="/c/${id}"]`) : null;
    if (existing && typeof existing.click === 'function') {
      existing.click();
      return;
    }
    if (typeof history === 'object' && typeof history.pushState === 'function') {
      history.pushState(null, '', `/c/${id}`);
      if (typeof window === 'object' && typeof PopStateEvent === 'function') {
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
  }

  async function copyTextSafe(text) {
    if (!text) return false;
    try {
      if (typeof navigator === 'object' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(String(text));
        return true;
      }
    } catch (e) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = String(text);
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand?.('copy');
      ta.remove();
      return true;
    } catch (e) {
      return false;
    }
  }

  function dispatchSplitConversation(id, direction, bindings) {
    const store = bindings?.store;
    if (!id || !store || typeof store.dispatch !== 'function') return false;
    try {
      const targetPaneId = store.getState?.()?.multiConvoLayout?.focusedPaneId || undefined;
      store.dispatch({
        type: 'multiConvoLayout/splitPane',
        payload: {
          targetPaneId,
          cascadeId: id,
          direction: direction === 'vertical' ? 'vertical' : 'horizontal'
        }
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  async function runConversationAction(action, item, bindings, extra = {}) {
    if (!item?.id) return false;
    const svc = bindings?.agentService;
    const id = item.id;
    try {
      if (action === 'archive') {
        if (typeof svc?.updateConversationAnnotations === 'function') {
          await svc.updateConversationAnnotations(id, { archived: true }, true);
          return true;
        }
      } else if (action === 'stop') {
        if (typeof svc?.cancelCascadeInvocation === 'function') {
          await svc.cancelCascadeInvocation({ conversationId: id });
          return true;
        }
      } else if (action === 'pin') {
        if (typeof svc?.updateConversationAnnotations === 'function') {
          await svc.updateConversationAnnotations(id, { pinned: !item.pinned }, true);
          return true;
        }
      } else if (action === 'toggle-read') {
        if (typeof svc?.updateConversationAnnotations === 'function') {
          if (item.isUnread) {
            await svc.updateConversationAnnotations(
              id,
              { markedAsUnread: false, lastUserViewTime: { seconds: Math.floor(Date.now() / 1000) } },
              true
            );
          } else {
            await svc.updateConversationAnnotations(id, { markedAsUnread: true }, true);
          }
          return true;
        }
      } else if (action === 'rename') {
        const nextTitle = String(extra.title || '').trim();
        if (nextTitle && nextTitle !== item.title && typeof svc?.updateConversationAnnotations === 'function') {
          await svc.updateConversationAnnotations(id, { title: nextTitle }, true);
          return true;
        }
      } else if (action === 'delete') {
        if (typeof svc?.deleteCascadeTrajectory === 'function') {
          await svc.deleteCascadeTrajectory(id);
          return true;
        }
      } else if (action === 'copy-name') {
        return await copyTextSafe(item.title);
      } else if (action === 'copy-id') {
        return await copyTextSafe(item.id);
      } else if (action === 'copy-project') {
        return await copyTextSafe(item.project);
      } else if (action === 'split-right') {
        return dispatchSplitConversation(id, 'horizontal', bindings);
      } else if (action === 'split-down') {
        return dispatchSplitConversation(id, 'vertical', bindings);
      }
    } catch (e) {}
    return false;
  }

  function findProjectsSectionHeader(sidebar) {
    if (!sidebar) return null;
    const exact = sidebar.querySelector?.('[data-testid="section-header"][data-section-id="main-section-header"]');
    if (exact) return exact;
    const all = sidebar.querySelectorAll?.('[data-testid="section-header"]') || [];
    for (const el of all) {
      const dt = String(el.getAttribute?.('data-title') || '');
      if (/projects|项目管理/i.test(dt)) return el;
    }
    return all[0] || null;
  }

  function findHeaderActionsContainer(sectionHeader) {
    if (!sectionHeader) return null;
    const addBtn = sectionHeader.querySelector?.('[data-testid="sidebar-add-project-button"]');
    if (addBtn?.parentElement) return addBtn.parentElement;
    const btns = Array.from(sectionHeader.querySelectorAll?.('button') || []).filter((b) => !b.closest?.('h2'));
    if (btns.length && btns[0].parentElement) return btns[0].parentElement;
    return null;
  }

  class FolderStatusModule {
    constructor() {
      this.mounted = false;
      this.observer = null;
      this.sidebarEl = null;
      this.unsubscribe = null;
      this.storeRef = null;
      this.timer = null;
      this.onFocus = () => this.scheduleSync();
    }

    mount() {
      if (this.mounted) return;
      this.mounted = true;
      window.addEventListener('focus', this.onFocus);
      window.addEventListener('blur', this.onFocus);
      this.attachObserver();
      this.sync();
    }

    attachObserver() {
      if (!this.mounted) return;
      const sidebar = document.querySelector?.('[data-testid="conversation-list-sidebar"]');
      if (!sidebar) {
        if (this.observer) {
          this.observer.disconnect();
          this.observer = null;
          this.sidebarEl = null;
        }
        return;
      }
      if (this.sidebarEl === sidebar && this.observer) return;
      this.observer?.disconnect();
      this.sidebarEl = sidebar;
      if (typeof MutationObserver === 'function') {
        this.observer = new MutationObserver((mutations) => {
          if (Array.isArray(mutations) && mutations.length > 0 && mutations.every(isSelfSidebarMutation)) {
            return;
          }
          this.scheduleSync();
        });
        this.observer.observe(sidebar, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['aria-expanded']
        });
      }
    }

    scheduleSync() {
      if (!this.mounted) return;
      this.attachObserver();
      if (this.timer) return;
      this.timer = setTimeout(() => {
        this.timer = null;
        this.sync();
      }, 120);
    }

    ensureSubscription(store) {
      if (this.storeRef === store) return;
      this.unsubscribe?.();
      this.storeRef = store;
      this.unsubscribe = store.subscribe(() => this.scheduleSync());
    }

    sync() {
      if (!this.mounted) return;
      this.attachObserver();
      const bindings = findSidebarBindings();
      if (!bindings) {
        this.clearBadges();
        return;
      }
      const { store, groupsById } = bindings;
      this.ensureSubscription(store);
      const state = store.getState();
      const activeId =
        (typeof location === 'object' ? location.pathname.match(/\/c\/([a-f0-9-]{36})/i)?.[1] : null) || null;
      const hasFocus = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
      const zh = isZhLang();

      const headers = document.querySelectorAll?.('[data-testid="project-header"]') || [];
      for (const btn of headers) {
        const container = btn.closest?.('[data-sidebar-section-drop-id]');
        const labelSpan = btn.querySelector?.('.truncate');
        const host = labelSpan?.parentElement || btn;
        if (!container || !host) continue;
        const expanded = btn.getAttribute('aria-expanded') !== 'false';
        const existing = container.querySelector?.('.ag-sb-folder-badges');
        if (expanded) {
          existing?.remove();
          continue;
        }
        const projectId = container.getAttribute('data-sidebar-section-drop-id');
        const ids = conversationIdsForProject(projectId, state, groupsById);
        const result = aggregateProject(ids, state, activeId, hasFocus, zh);
        if (!result.badges.length) {
          existing?.remove();
          continue;
        }
        const badgeEl = existing && existing.parentElement === host ? existing : document.createElement('span');
        if (existing && existing !== badgeEl) existing.remove();
        badgeEl.className = 'ag-sb-folder-badges';
        badgeEl.setAttribute('data-ag-sb-ui', '1');
        badgeEl.setAttribute('data-ag-plugin-ui', '1');
        badgeEl.setAttribute('data-ag-no-i18n', '1');
        badgeEl.setAttribute('aria-label', result.summaryText);
        badgeEl.setAttribute('title', result.tooltipText || result.summaryText);
        const html = result.badges
          .map((b) => {
            const count = b.count > 1 ? `<span class="ag-sb-folder-badge-count">${b.count}</span>` : '';
            return `<span class="ag-sb-folder-badge" data-kind="${b.kind}">${renderBadgeIcon(b.kind, b.subkind)}${count}</span>`;
          })
          .join('');
        if (badgeEl.__agSbHtml !== html) {
          badgeEl.innerHTML = html;
          badgeEl.__agSbHtml = html;
        }
        if (!badgeEl.isConnected) host.appendChild(badgeEl);
      }
    }

    clearBadges() {
      const list = document.querySelectorAll?.('.ag-sb-folder-badges') || [];
      for (const el of list) el.remove();
    }

    unmount() {
      if (!this.mounted) return;
      this.mounted = false;
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      this.observer?.disconnect();
      this.observer = null;
      this.sidebarEl = null;
      this.unsubscribe?.();
      this.unsubscribe = null;
      this.storeRef = null;
      window.removeEventListener('focus', this.onFocus);
      window.removeEventListener('blur', this.onFocus);
      this.clearBadges();
    }
  }

  class RecentToggleModule {
    constructor() {
      this.mounted = false;
      this.recentMode = Boolean(window.__ag_sb_recent_mode_state);
      this.limit = RECENT_LIMIT;
      this.bellBtn = null;
      this.titleLabel = null;
      this.listWrap = null;
      this.sidebarEl = null;
      this.listRootEl = null;
      this.stickyHdrEl = null;
      this.sectionHdrEl = null;
      this.observer = null;
      this.storeRef = null;
      this.routerRef = null;
      this.bindingsRef = null;
      this.unsubscribe = null;
      this.timer = null;
      this.savedScrollTop = 0;
      this.itemsById = new Map();
      this.menuEl = null;
      this.submenuEl = null;
      this.menuOpenId = null;
      this.renamingId = null;
      this.deleteBackdropEl = null;
      this.lastSummariesRef = null;
      this.lastViewedRef = null;
      this.lastLabelsRef = null;
      this.lastInputMeta = '';
      this.lastRenderSig = '';
      this.selectRunCount = 0;
      this.renderWriteCount = 0;
      this.onFocus = () => {
        if (typeof document.hasFocus === 'function' && !document.hasFocus()) {
          this.closeKebabMenu();
        }
        this.scheduleSync();
      };
      this.onGlobalPointerDown = (ev) => {
        if (!this.menuEl) return;
        const target = ev?.target;
        if (
          target &&
          (this.menuEl.contains?.(target) ||
            this.submenuEl?.contains?.(target) ||
            target.closest?.('[data-recent-action="more"]'))
        ) {
          return;
        }
        this.closeKebabMenu();
      };
      this.onGlobalKeydown = (ev) => {
        if (ev?.key === 'Escape') {
          if (this.deleteBackdropEl) this.closeDeleteDialog();
          else if (this.menuEl) this.closeKebabMenu();
          else if (this.renamingId) {
            this.renamingId = null;
            this.sync();
          }
        }
      };
    }

    mount() {
      if (this.mounted) return;
      this.mounted = true;
      window.addEventListener('focus', this.onFocus);
      window.addEventListener('blur', this.onFocus);
      document.addEventListener?.('pointerdown', this.onGlobalPointerDown, true);
      document.addEventListener?.('keydown', this.onGlobalKeydown, true);
      this.attachObserver();
      this.sync();
    }

    attachObserver() {
      if (!this.mounted) return;
      const sidebar = document.querySelector?.('[data-testid="conversation-list-sidebar"]');
      if (!sidebar) {
        if (this.observer) {
          this.observer.disconnect();
          this.observer = null;
        }
        return;
      }
      if (this.sidebarEl === sidebar && this.observer) return;
      this.observer?.disconnect();
      this.sidebarEl = sidebar;
      if (typeof MutationObserver === 'function') {
        this.observer = new MutationObserver(() => {
          if (!this.mounted) return;
          const hdr = findProjectsSectionHeader(sidebar);
          if (hdr && (!this.bellBtn || !this.bellBtn.isConnected)) {
            this.scheduleSync();
          }
        });
        this.observer.observe(sidebar, { childList: true, subtree: true });
      }
    }

    scheduleSync() {
      if (!this.mounted) return;
      this.attachObserver();
      if (this.timer) return;
      this.timer = setTimeout(() => {
        this.timer = null;
        this.sync();
      }, 100);
    }

    ensureSubscription(store) {
      if (this.storeRef === store) return;
      this.unsubscribe?.();
      this.storeRef = store;
      this.unsubscribe = store.subscribe(() => {
        if (this.recentMode && !this.renamingId) this.scheduleSync();
      });
    }

    setRecentMode(nextMode) {
      const target = Boolean(nextMode);
      if (this.recentMode === target) return;
      this.closeKebabMenu();
      this.closeDeleteDialog();
      this.renamingId = null;
      if (target && this.sidebarEl && typeof this.sidebarEl.scrollTop === 'number') {
        this.savedScrollTop = this.sidebarEl.scrollTop;
      }
      this.recentMode = target;
      window.__ag_sb_recent_mode_state = target;
      this.sync();
      if (this.sidebarEl && typeof this.sidebarEl.scrollTop === 'number') {
        this.sidebarEl.scrollTop = target ? 0 : this.savedScrollTop;
      }
    }

    ensureHeaderControls(sectionHdr, zh) {
      const t = getCopy(zh);
      const actions = findHeaderActionsContainer(sectionHdr);
      if (actions) {
        let btn = actions.querySelector?.('.ag-sb-recent-bell-btn');
        if (!btn) {
          const siblingBtn = actions.querySelector?.('button');
          btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `ag-sb-recent-bell-btn ${siblingBtn ? siblingBtn.className.replace(/\bpopover-trigger-element\b/g, '').trim() : DEFAULT_ICON_BTN_CLASS}`;
          btn.setAttribute('data-ag-sb-ui', '1');
          btn.setAttribute('data-ag-plugin-ui', '1');
          btn.setAttribute('data-ag-no-i18n', '1');
          btn.setAttribute('data-testid', 'ag-sb-recent-toggle-button');
          btn.setAttribute('data-no-drag', '');
          btn.innerHTML = BELL_SVG;
          btn.addEventListener('click', (ev) => {
            ev.preventDefault?.();
            ev.stopPropagation?.();
            this.setRecentMode(!this.recentMode);
          });
          actions.insertBefore(btn, actions.firstChild || null);
        }
        const tip = this.recentMode ? t.toggleToProjects : t.toggleToRecent;
        if (btn.getAttribute('aria-pressed') !== String(this.recentMode)) {
          btn.setAttribute('aria-pressed', String(this.recentMode));
        }
        if (btn.getAttribute('aria-label') !== tip) btn.setAttribute('aria-label', tip);
        if (btn.getAttribute('title') !== tip) btn.setAttribute('title', tip);
        this.bellBtn = btn;
      }

      const h2 = sectionHdr.querySelector?.('h2');
      if (h2) {
        let lbl = h2.querySelector?.('.ag-sb-recent-title-label');
        if (!lbl) {
          lbl = document.createElement('span');
          lbl.className = 'ag-sb-recent-title-label truncate';
          lbl.setAttribute('data-ag-sb-ui', '1');
          lbl.setAttribute('data-ag-plugin-ui', '1');
          lbl.setAttribute('data-ag-no-i18n', '1');
          h2.appendChild(lbl);
        }
        if (lbl.textContent !== t.title) lbl.textContent = t.title;
        this.titleLabel = lbl;
      }
    }

    closeSubmenu() {
      this.submenuEl?.remove();
      this.submenuEl = null;
      if (this.menuEl) {
        const opened = this.menuEl.querySelectorAll?.('[data-sub-open="1"]') || [];
        for (const el of opened) el.removeAttribute('data-sub-open');
      }
    }

    closeKebabMenu() {
      this.closeSubmenu();
      this.menuEl?.remove();
      this.menuEl = null;
      if (this.menuOpenId && this.listWrap) {
        const prevRow = this.listWrap.querySelector?.(`[data-recent-id="${this.menuOpenId}"]`);
        prevRow?.removeAttribute?.('data-menu-open');
      }
      this.menuOpenId = null;
    }

    closeDeleteDialog() {
      this.deleteBackdropEl?.remove();
      this.deleteBackdropEl = null;
    }

    openDeleteDialog(item) {
      this.closeKebabMenu();
      this.closeDeleteDialog();
      if (!item || !document.body) return;
      const t = getCopy();
      const backdrop = document.createElement('div');
      backdrop.id = DELETE_BACKDROP_ID;
      backdrop.setAttribute('data-ag-sb-ui', '1');
      backdrop.setAttribute('data-ag-plugin-ui', '1');
      backdrop.setAttribute('data-ag-no-i18n', '1');
      const dlg = document.createElement('div');
      dlg.id = 'ag-sb-delete-dialog';
      dlg.setAttribute('role', 'dialog');
      dlg.setAttribute('aria-modal', 'true');
      dlg.innerHTML = `
        <h3 class="ag-sb-dlg-title">${esc(t.deleteTitle)}</h3>
        <p class="ag-sb-dlg-desc">${esc(t.deleteDesc(item.title))}</p>
        <div class="ag-sb-dlg-actions">
          <button type="button" class="ag-sb-dlg-btn" data-cancel="1">${esc(t.cancel)}</button>
          <button type="button" class="ag-sb-dlg-btn" data-confirm="1">${esc(t.confirmDelete)}</button>
        </div>
      `;
      backdrop.addEventListener('click', (ev) => {
        if (ev.target === backdrop || ev.target.closest?.('[data-cancel="1"]')) {
          this.closeDeleteDialog();
          return;
        }
        if (ev.target.closest?.('[data-confirm="1"]')) {
          this.closeDeleteDialog();
          void runConversationAction('delete', item, this.bindingsRef).then(() => this.scheduleSync());
        }
      });
      backdrop.appendChild(dlg);
      document.body.appendChild(backdrop);
      this.deleteBackdropEl = backdrop;
    }

    startInlineRename(item) {
      this.closeKebabMenu();
      if (!item?.id) return;
      this.renamingId = item.id;
      this.sync();
      if (!this.listWrap) return;
      const input = this.listWrap.querySelector?.('.ag-sb-rename-input');
      if (!input) return;
      input.focus?.();
      input.select?.();
      let settled = false;
      const finish = (commit) => {
        if (settled) return;
        settled = true;
        const val = String(input.value || '').trim();
        this.renamingId = null;
        if (commit && val && val !== item.title) {
          void runConversationAction('rename', item, this.bindingsRef, { title: val }).then(() => this.scheduleSync());
        }
        this.sync();
      };
      input.addEventListener('keydown', (ev) => {
        ev.stopPropagation?.();
        if (ev.key === 'Enter') {
          ev.preventDefault?.();
          finish(true);
        } else if (ev.key === 'Escape') {
          ev.preventDefault?.();
          finish(false);
        }
      });
      input.addEventListener('blur', () => finish(true));
      input.addEventListener('click', (ev) => ev.stopPropagation?.());
    }

    openSubmenu(parentBtn, subItems, item) {
      this.closeSubmenu();
      if (!parentBtn || !subItems?.length || !document.body) return;
      parentBtn.setAttribute('data-sub-open', '1');
      const sub = document.createElement('div');
      sub.id = KEBAB_SUBMENU_ID;
      sub.setAttribute('role', 'menu');
      sub.setAttribute('data-ag-sb-ui', '1');
      sub.setAttribute('data-ag-plugin-ui', '1');
      sub.setAttribute('data-ag-no-i18n', '1');
      for (const s of subItems) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ag-sb-menu-item';
        b.setAttribute('role', 'menuitem');
        b.setAttribute('data-menu-act', s.act);
        b.innerHTML = `<span class="ag-sb-menu-item-left"><span>${esc(s.label)}</span></span>`;
        b.addEventListener('click', (ev) => {
          ev.stopPropagation?.();
          this.closeKebabMenu();
          void runConversationAction(s.act, item, this.bindingsRef).then(() => this.scheduleSync());
        });
        sub.appendChild(b);
      }
      document.body.appendChild(sub);
      const pr = parentBtn.getBoundingClientRect ? parentBtn.getBoundingClientRect() : { right: 260, top: 100, left: 100 };
      const sr = sub.getBoundingClientRect ? sub.getBoundingClientRect() : { width: 156, height: 96 };
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 800;
      let left = pr.right + 4;
      if (left + sr.width > vw - 8) left = Math.max(8, pr.left - sr.width - 4);
      let top = pr.top - 4;
      if (top + sr.height > vh - 8) top = Math.max(8, vh - sr.height - 8);
      if (sub.style) {
        sub.style.left = `${Math.round(left)}px`;
        sub.style.top = `${Math.round(top)}px`;
      }
      this.submenuEl = sub;
    }

    openKebabMenu(item, anchorRect) {
      if (!item || !document.body) return;
      if (this.menuOpenId === item.id && this.menuEl) {
        this.closeKebabMenu();
        return;
      }
      this.closeKebabMenu();
      const t = getCopy();
      const menu = document.createElement('div');
      menu.id = KEBAB_MENU_ID;
      menu.setAttribute('role', 'menu');
      menu.setAttribute('data-ag-sb-ui', '1');
      menu.setAttribute('data-ag-plugin-ui', '1');
      menu.setAttribute('data-ag-no-i18n', '1');
      menu.setAttribute('data-cascade-id', item.id);

      const copySubItems = [
        { act: 'copy-name', label: t.menuCopyName },
        { act: 'copy-id', label: t.menuCopyId }
      ];
      if (item.project) copySubItems.push({ act: 'copy-project', label: t.menuCopyProject });

      const splitSubItems = [
        { act: 'split-right', label: t.menuSplitRight },
        { act: 'split-down', label: t.menuSplitDown }
      ];

      const entries = [
        { act: 'rename', label: t.menuRename, icon: RENAME_SVG },
        { act: 'pin', label: item.pinned ? t.menuUnpin : t.menuPin, icon: item.pinned ? UNPIN_SVG : PIN_SVG },
        { act: 'toggle-read', label: item.isUnread ? t.menuMarkRead : t.menuMarkUnread, icon: MAIL_SVG },
        { sep: true },
        { act: 'copy', label: t.menuCopy, icon: COPY_SVG, submenu: copySubItems },
        { act: 'split', label: t.menuSplit, icon: SPLIT_SVG, submenu: splitSubItems },
        { sep: true },
        { act: 'archive', label: t.menuArchive, icon: ARCHIVE_SVG },
        { act: 'delete', label: t.menuDelete, icon: DELETE_SVG, danger: true }
      ];

      for (const entry of entries) {
        if (entry.sep) {
          const sep = document.createElement('div');
          sep.className = 'ag-sb-menu-sep';
          menu.appendChild(sep);
          continue;
        }
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ag-sb-menu-item';
        b.setAttribute('role', 'menuitem');
        b.setAttribute('data-menu-act', entry.act);
        if (entry.danger) b.setAttribute('data-danger', '1');
        b.innerHTML = `<span class="ag-sb-menu-item-left"><span class="ag-sb-menu-item-icon">${entry.icon}</span><span>${esc(entry.label)}</span></span>${entry.submenu ? CHEVRON_RIGHT_SVG : ''}`;
        if (entry.submenu) {
          b.addEventListener('mouseenter', () => this.openSubmenu(b, entry.submenu, item));
          b.addEventListener('click', (ev) => {
            ev.stopPropagation?.();
            this.openSubmenu(b, entry.submenu, item);
          });
        } else {
          b.addEventListener('mouseenter', () => this.closeSubmenu());
          b.addEventListener('click', (ev) => {
            ev.stopPropagation?.();
            if (entry.act === 'rename') {
              this.startInlineRename(item);
            } else if (entry.act === 'delete') {
              this.openDeleteDialog(item);
            } else {
              this.closeKebabMenu();
              void runConversationAction(entry.act, item, this.bindingsRef).then(() => this.scheduleSync());
            }
          });
        }
        menu.appendChild(b);
      }

      document.body.appendChild(menu);
      const mr = menu.getBoundingClientRect ? menu.getBoundingClientRect() : { width: 176, height: 270 };
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 800;
      let left = anchorRect.left;
      if (left + mr.width > vw - 8) left = Math.max(8, vw - mr.width - 8);
      let top = anchorRect.bottom + 4;
      if (top + mr.height > vh - 8) top = Math.max(8, anchorRect.top - mr.height - 4);
      if (menu.style) {
        menu.style.left = `${Math.round(left)}px`;
        menu.style.top = `${Math.round(top)}px`;
      }

      this.menuEl = menu;
      this.menuOpenId = item.id;
      const row = this.listWrap?.querySelector?.(`[data-recent-id="${item.id}"]`);
      row?.setAttribute?.('data-menu-open', '1');
    }

    ensureListWrap(listRoot, stickyHdr) {
      if (this.listWrap && this.listWrap.parentElement === listRoot) return this.listWrap;
      this.listWrap?.remove();
      const wrap = document.createElement('div');
      wrap.id = RECENT_LIST_WRAP_ID;
      wrap.setAttribute('data-ag-sb-ui', '1');
      wrap.setAttribute('data-ag-plugin-ui', '1');
      wrap.setAttribute('data-ag-no-i18n', '1');
      wrap.setAttribute('role', 'region');
      wrap.addEventListener('click', (e) => {
        if (e.target.closest?.('.ag-sb-rename-input')) return;
        const actBtn = e.target.closest?.('[data-recent-action]');
        if (actBtn) {
          e.preventDefault?.();
          e.stopPropagation?.();
          const row = actBtn.closest?.('[data-recent-id]');
          const id = row?.dataset?.recentId;
          const item = id ? this.itemsById.get(id) : null;
          if (!item) return;
          const act = actBtn.getAttribute('data-recent-action');
          if (act === 'more') {
            const r = actBtn.getBoundingClientRect
              ? actBtn.getBoundingClientRect()
              : { left: 180, top: 120, bottom: 144 };
            this.openKebabMenu(item, r);
          } else {
            this.closeKebabMenu();
            void runConversationAction(act, item, this.bindingsRef).then(() => this.scheduleSync());
          }
          return;
        }
        const row = e.target.closest?.('[data-recent-id]');
        if (row) {
          this.closeKebabMenu();
          navigateToConversation(row.dataset.recentId, this.routerRef);
          this.scheduleSync();
        }
      });
      wrap.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (e.target.closest?.('.ag-sb-rename-input') || e.target.closest?.('[data-recent-action]')) return;
        const row = e.target.closest?.('[data-recent-id]');
        if (row) {
          e.preventDefault?.();
          this.closeKebabMenu();
          navigateToConversation(row.dataset.recentId, this.routerRef);
          this.scheduleSync();
        }
      });
      wrap.addEventListener('contextmenu', (e) => {
        const row = e.target.closest?.('[data-recent-id]');
        if (!row) return;
        const item = this.itemsById.get(row.dataset.recentId);
        if (!item) return;
        e.preventDefault?.();
        e.stopPropagation?.();
        this.openKebabMenu(item, {
          left: e.clientX || 180,
          top: e.clientY || 120,
          bottom: (e.clientY || 120) + 2
        });
      });
      const nextSib = stickyHdr && stickyHdr.parentElement === listRoot ? stickyHdr.nextSibling : null;
      listRoot.insertBefore(wrap, nextSib);
      this.listWrap = wrap;
      return wrap;
    }

    clearModeAttrs() {
      this.closeKebabMenu();
      this.closeDeleteDialog();
      this.renamingId = null;
      this.lastSummariesRef = null;
      this.lastViewedRef = null;
      this.lastLabelsRef = null;
      this.lastInputMeta = '';
      this.lastRenderSig = '';
      this.listWrap?.remove();
      this.listWrap = null;
      try {
        this.sidebarEl?.removeAttribute?.(RECENT_MODE_ATTR);
        this.sectionHdrEl?.removeAttribute?.(RECENT_MODE_ATTR);
        this.listRootEl?.removeAttribute?.(LIST_ROOT_ATTR);
        this.stickyHdrEl?.removeAttribute?.(STICKY_HDR_ATTR);
      } catch (e) {}
    }

    sync() {
      if (!this.mounted) return;
      this.attachObserver();
      const bindings = findSidebarBindings({ refreshGroups: this.recentMode });
      if (!bindings?.sidebar) return;

      const { store, router, projectLabels, sidebar } = bindings;
      this.bindingsRef = bindings;
      this.routerRef = router || this.routerRef;
      this.sidebarEl = sidebar;
      this.ensureSubscription(store);

      const sectionHdr = findProjectsSectionHeader(sidebar);
      if (!sectionHdr) return;
      this.sectionHdrEl = sectionHdr;

      const zh = isZhLang();
      const t = getCopy(zh);
      this.ensureHeaderControls(sectionHdr, zh);

      const listRoot = sidebar.firstElementChild || sidebar;
      let stickyHdr = sectionHdr;
      while (stickyHdr && stickyHdr.parentElement && stickyHdr.parentElement !== listRoot) {
        stickyHdr = stickyHdr.parentElement;
      }
      this.listRootEl = listRoot;
      this.stickyHdrEl = stickyHdr && stickyHdr.parentElement === listRoot ? stickyHdr : null;

      if (!this.recentMode) {
        this.clearModeAttrs();
        return;
      }

      listRoot.setAttribute?.(LIST_ROOT_ATTR, '1');
      this.stickyHdrEl?.setAttribute?.(STICKY_HDR_ATTR, '1');
      sidebar.setAttribute?.(RECENT_MODE_ATTR, '1');
      sectionHdr.setAttribute?.(RECENT_MODE_ATTR, '1');

      const state = store.getState();
      const activeId =
        (typeof location === 'object' ? location.pathname.match(/\/c\/([a-f0-9-]{36})/i)?.[1] : null) || null;
      const hasFocus = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
      const nowMs = Date.now();
      const nowDate = new Date(nowMs);
      const dayKey = `${nowDate.getFullYear()}-${nowDate.getMonth()}-${nowDate.getDate()}`;
      const summariesRef = state?.trajectorySummaries?.summaries || null;
      const viewedRef = state?.conversation?.localLastViewedTimes || null;
      const inputMeta = `${activeId || ''}|${hasFocus ? 1 : 0}|${zh ? 1 : 0}|${this.renamingId || ''}|${this.menuOpenId || ''}|${dayKey}|${this.limit}`;
      const wrap = this.ensureListWrap(listRoot, this.stickyHdrEl);
      if (wrap.getAttribute('aria-label') !== t.aria) wrap.setAttribute('aria-label', t.aria);

      // Level-1 O(1) short-circuit: skip scanning 1,500+ summaries when Redux summaries & view inputs are unchanged
      if (
        wrap.__agSbSig &&
        summariesRef === this.lastSummariesRef &&
        viewedRef === this.lastViewedRef &&
        projectLabels === this.lastLabelsRef &&
        inputMeta === this.lastInputMeta
      ) {
        return;
      }

      this.selectRunCount += 1;
      const { items } = selectRecentConversations(state, projectLabels, activeId, hasFocus, this.limit);

      this.itemsById.clear();
      for (const it of items) this.itemsById.set(it.id, it);

      const groups = groupRecentConversations(items, nowMs, zh);
      this.lastSummariesRef = summariesRef;
      this.lastViewedRef = viewedRef;
      this.lastLabelsRef = projectLabels;
      this.lastInputMeta = inputMeta;

      // Level-2 Top-15 render signature short-circuit: skip HTML generation & DOM rebuild when visible Top-15 is unchanged
      const renderSig = `${zh ? 'zh' : 'en'}::${groups
        .map(
          (grp) =>
            `${grp.key}[${grp.items
              .map(
                (item) =>
                  `${item.id}|${item.title}|${item.project}|${item.status?.kind || ''}|${item.status?.subkind || ''}|${item.pinned ? 1 : 0}|${item.isUnread ? 1 : 0}|${item.id === activeId ? 1 : 0}|${this.renamingId === item.id ? 1 : 0}|${this.menuOpenId === item.id ? 1 : 0}`
              )
              .join(';')}]`
        )
        .join('||')}`;

      if (wrap.__agSbSig === renderSig) {
        this.lastRenderSig = renderSig;
        return;
      }

      const html = groups.length
        ? groups
            .map((grp) => {
              const rowsHtml = grp.items
                .map((item) => {
                  const selected = item.id === activeId;
                  const isRunning = item.status?.kind === 'running';
                  const isRenaming = this.renamingId === item.id;
                  const isMenuOpen = this.menuOpenId === item.id;
                  const firstAct = isRunning ? 'stop' : 'archive';
                  const firstLabel = isRunning ? t.actStop : t.actArchive;
                  const firstSvg = isRunning ? STOP_SVG : ARCHIVE_SVG;
                  const pinLabel = item.pinned ? t.actUnpin : t.actPin;
                  const pinSvg = item.pinned ? UNPIN_SVG : PIN_SVG;
                  const statusHtml = item.status
                    ? `<span class="ag-sb-recent-status-slot" data-kind="${item.status.kind}">${renderBadgeIcon(item.status.kind, item.status.subkind)}</span>`
                    : '';
                  const pinDotHtml =
                    item.pinned && !item.status ? `<span class="ag-sb-recent-pin-dot">${PIN_SM_SVG}</span>` : '';
                  const titleHtml = isRenaming
                    ? `<input type="text" class="ag-sb-rename-input" value="${esc(item.title)}" />`
                    : `<span class="ag-sb-recent-title" data-ag-no-i18n="1" title="${esc(item.title)}">${esc(item.title)}</span>`;
                  const projHtml = item.project
                    ? `<span class="ag-sb-recent-project" data-ag-no-i18n="1" title="${esc(item.project)}">${esc(item.project)}</span>`
                    : '';

                  return `
                    <div role="button" tabindex="0" class="ag-sb-recent-row agy-sidebar-row group" data-recent-id="${esc(item.id)}" data-selected="${selected}" data-pinned="${item.pinned}"${isMenuOpen ? ' data-menu-open="1"' : ''}${isRenaming ? ' data-renaming="1"' : ''}>
                      <span class="ag-sb-recent-row-left">${statusHtml}${pinDotHtml}${titleHtml}</span>
                      ${projHtml}
                      <span class="ag-sb-row-actions">
                        <button type="button" class="ag-sb-row-act-btn" data-recent-action="${firstAct}" aria-label="${esc(firstLabel)}" title="${esc(firstLabel)}">${firstSvg}</button>
                        <button type="button" class="ag-sb-row-act-btn" data-recent-action="pin" data-pinned="${item.pinned}" aria-label="${esc(pinLabel)}" title="${esc(pinLabel)}">${pinSvg}</button>
                        <button type="button" class="ag-sb-row-act-btn" data-recent-action="more" aria-label="${esc(t.actMore)}" title="${esc(t.actMore)}">${KEBAB_SVG}</button>
                      </span>
                    </div>
                  `;
                })
                .join('');
              return `
                <div class="ag-sb-time-group" data-time-group="${grp.key}">
                  <div class="ag-sb-time-group-label">${esc(grp.label)}</div>
                  ${rowsHtml}
                </div>
              `;
            })
            .join('')
        : `<div class="ag-sb-recent-empty">${esc(t.empty)}</div>`;

      wrap.innerHTML = html;
      wrap.__agSbHtml = html;
      wrap.__agSbSig = renderSig;
      this.lastRenderSig = renderSig;
      this.renderWriteCount += 1;
    }

    unmount(resetMode = false) {
      if (!this.mounted) return;
      this.mounted = false;
      if (resetMode) {
        this.recentMode = false;
        window.__ag_sb_recent_mode_state = false;
      }
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      this.observer?.disconnect();
      this.observer = null;
      this.unsubscribe?.();
      this.unsubscribe = null;
      this.storeRef = null;
      this.routerRef = null;
      this.bindingsRef = null;
      window.removeEventListener('focus', this.onFocus);
      window.removeEventListener('blur', this.onFocus);
      document.removeEventListener?.('pointerdown', this.onGlobalPointerDown, true);
      document.removeEventListener?.('keydown', this.onGlobalKeydown, true);
      this.clearModeAttrs();
      this.bellBtn?.remove();
      this.bellBtn = null;
      this.titleLabel?.remove();
      this.titleLabel = null;
      this.sidebarEl = null;
      this.listRootEl = null;
      this.stickyHdrEl = null;
      this.sectionHdrEl = null;
    }
  }

  // ==========================================================================
  // Preferences & Settings -> Appearance Independent Switches
  // ==========================================================================

  function readPrefsFromStorage() {
    const cfg = ctx?.config || {};
    const defaults = {
      recentSection: normalizeBoolPref(cfg.sidebarRecentSection, true),
      folderStatus: normalizeBoolPref(cfg.sidebarFolderStatus, true)
    };
    try {
      const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaults;
      return {
        recentSection:
          parsed.recentSection !== undefined ? normalizeBoolPref(parsed.recentSection, defaults.recentSection) : defaults.recentSection,
        folderStatus:
          parsed.folderStatus !== undefined ? normalizeBoolPref(parsed.folderStatus, defaults.folderStatus) : defaults.folderStatus
      };
    } catch (e) {
      return defaults;
    }
  }

  function writePrefsToStorage(nextPrefs) {
    try {
      window.localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({
          recentSection: normalizeBoolPref(nextPrefs.recentSection, true),
          folderStatus: normalizeBoolPref(nextPrefs.folderStatus, true)
        })
      );
    } catch (e) {}
  }

  let disposed = false;
  let prefs = readPrefsFromStorage();
  let lastLangZh = isZhLang();
  let stateWatcherTimer = null;
  let settingsSyncTimer1 = null;
  let settingsSyncTimer2 = null;

  const recentMod = new RecentToggleModule();
  const folderMod = new FolderStatusModule();

  function applyModulesForPrefs() {
    if (disposed) return;
    if (prefs.recentSection) {
      if (!recentMod.mounted) recentMod.mount();
      else recentMod.sync();
    } else if (recentMod.mounted) {
      recentMod.unmount(true);
    }
    if (prefs.folderStatus) {
      if (!folderMod.mounted) folderMod.mount();
      else folderMod.sync();
    } else if (folderMod.mounted) {
      folderMod.unmount();
    }
  }

  function findAppearanceThemeGroup() {
    const marked = document.querySelector?.('[data-slot="toggle-group"][data-ag-theme-toggle-group="1"]');
    if (marked) return marked;
    const groups = document.querySelectorAll?.('.agy-card [data-slot="toggle-group"]') || [];
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      if (g.querySelector?.('button[data-ag-native-theme-slot="light"]')) return g;
      if (g.getAttribute?.('data-ag-theme-toggle-group') === '0') continue;
      const btns = g.querySelectorAll?.('button') || [];
      if (btns.length >= 3) {
        const joined = Array.from(btns)
          .map((b) => String(b.getAttribute?.('aria-label') || ''))
          .join('|');
        if (/light|dark|system|浅色|深色|跟随系统|ライト|ダーク/i.test(joined)) return g;
      }
    }
    return null;
  }

  function syncAppearanceSidebarSettingsRows() {
    const t = getCopy();
    const specs = [
      {
        rowAttr: 'data-ag-sb-recent-row',
        labelAttr: 'data-ag-sb-recent-label',
        descAttr: 'data-ag-sb-recent-desc',
        swAttr: 'data-ag-sb-recent-switch',
        label: t.recentSettingLabel,
        desc: t.recentSettingDesc,
        checked: Boolean(prefs.recentSection)
      },
      {
        rowAttr: 'data-ag-sb-folder-row',
        labelAttr: 'data-ag-sb-folder-label',
        descAttr: 'data-ag-sb-folder-desc',
        swAttr: 'data-ag-sb-folder-switch',
        label: t.folderSettingLabel,
        desc: t.folderSettingDesc,
        checked: Boolean(prefs.folderStatus)
      }
    ];
    for (const spec of specs) {
      const rows = document.querySelectorAll?.(`[${spec.rowAttr}="1"]`) || [];
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const lbl = row.querySelector?.(`[${spec.labelAttr}="1"]`);
        if (lbl && lbl.textContent !== spec.label) lbl.textContent = spec.label;
        const desc = row.querySelector?.(`[${spec.descAttr}="1"]`);
        if (desc && desc.textContent !== spec.desc) desc.textContent = spec.desc;
        const sw = row.querySelector?.(`[${spec.swAttr}="1"]`);
        if (sw) {
          if (sw.getAttribute('aria-checked') !== String(spec.checked)) {
            sw.setAttribute('aria-checked', String(spec.checked));
          }
          if (sw.getAttribute('aria-label') !== spec.label) {
            sw.setAttribute('aria-label', spec.label);
          }
        }
      }
    }
  }

  function buildSwitchRow(rowClassName, spec, onToggle) {
    const row = document.createElement('div');
    row.setAttribute(spec.rowAttr, '1');
    row.setAttribute('data-ag-sb-ui', '1');
    row.setAttribute('data-ag-plugin-ui', '1');
    row.setAttribute('data-ag-no-i18n', '1');
    row.className = rowClassName;

    const leftCol = document.createElement('div');
    leftCol.className = 'flex-1 flex flex-col gap-0.5';
    const labelInner = document.createElement('div');
    labelInner.className = 'flex items-center gap-1.5';
    const labelSpan = document.createElement('span');
    labelSpan.setAttribute(spec.labelAttr, '1');
    labelSpan.textContent = spec.label;
    labelInner.appendChild(labelSpan);

    const descSpan = document.createElement('span');
    descSpan.className = 'ag-sb-row-desc';
    descSpan.setAttribute(spec.descAttr, '1');
    descSpan.textContent = spec.desc;

    leftCol.appendChild(labelInner);
    leftCol.appendChild(descSpan);

    const rightCol = document.createElement('div');
    rightCol.className = 'shrink-0 flex items-center';
    const sw = document.createElement('button');
    sw.type = 'button';
    sw.setAttribute('role', 'switch');
    sw.setAttribute('data-ag-sb-switch', spec.key);
    sw.setAttribute(spec.swAttr, '1');
    sw.setAttribute('aria-checked', String(spec.checked));
    sw.setAttribute('aria-label', spec.label);
    const thumb = document.createElement('span');
    thumb.className = 'ag-sb-switch-thumb';
    sw.appendChild(thumb);
    sw.addEventListener('click', (ev) => {
      ev.preventDefault?.();
      ev.stopPropagation?.();
      onToggle();
    });
    rightCol.appendChild(sw);

    row.appendChild(leftCol);
    row.appendChild(rightCol);
    return row;
  }

  function ensureAppearanceSidebarSettingsRows() {
    const group = findAppearanceThemeGroup();
    if (!group) return false;
    const themeRow = group.closest ? group.closest('.agy-card > div') : null;
    const card = themeRow ? themeRow.parentElement : null;
    if (!card) return false;

    const rowClassName =
      themeRow?.className || 'py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center';
    const t = getCopy();

    if (!card.querySelector?.('[data-ag-sb-recent-row="1"]')) {
      card.appendChild(
        buildSwitchRow(
          rowClassName,
          {
            key: 'recentSection',
            rowAttr: 'data-ag-sb-recent-row',
            labelAttr: 'data-ag-sb-recent-label',
            descAttr: 'data-ag-sb-recent-desc',
            swAttr: 'data-ag-sb-recent-switch',
            label: t.recentSettingLabel,
            desc: t.recentSettingDesc,
            checked: Boolean(prefs.recentSection)
          },
          () => setSidebarEnhancePrefs({ recentSection: !prefs.recentSection }, true)
        )
      );
    }

    if (!card.querySelector?.('[data-ag-sb-folder-row="1"]')) {
      card.appendChild(
        buildSwitchRow(
          rowClassName,
          {
            key: 'folderStatus',
            rowAttr: 'data-ag-sb-folder-row',
            labelAttr: 'data-ag-sb-folder-label',
            descAttr: 'data-ag-sb-folder-desc',
            swAttr: 'data-ag-sb-folder-switch',
            label: t.folderSettingLabel,
            desc: t.folderSettingDesc,
            checked: Boolean(prefs.folderStatus)
          },
          () => setSidebarEnhancePrefs({ folderStatus: !prefs.folderStatus }, true)
        )
      );
    }

    syncAppearanceSidebarSettingsRows();
    return true;
  }

  function setSidebarEnhancePrefs(nextPrefs, persist = true) {
    if (!nextPrefs || typeof nextPrefs !== 'object') return;
    prefs = {
      recentSection:
        nextPrefs.recentSection !== undefined
          ? normalizeBoolPref(nextPrefs.recentSection, prefs.recentSection)
          : prefs.recentSection,
      folderStatus:
        nextPrefs.folderStatus !== undefined
          ? normalizeBoolPref(nextPrefs.folderStatus, prefs.folderStatus)
          : prefs.folderStatus
    };
    if (persist) writePrefsToStorage(prefs);
    applyModulesForPrefs();
    syncAppearanceSidebarSettingsRows();
  }

  function pollRuntimeSignals() {
    if (disposed) return;
    const nowZh = isZhLang();
    const langChanged = nowZh !== lastLangZh;
    if (langChanged) {
      lastLangZh = nowZh;
      if (prefs.recentSection && recentMod.mounted && !recentMod.renamingId) recentMod.sync();
      if (prefs.folderStatus && folderMod.mounted) folderMod.sync();
    }
    if (prefs.recentSection && recentMod.mounted && !recentMod.bellBtn?.isConnected) {
      recentMod.sync();
    }
    if (prefs.folderStatus && folderMod.mounted && !folderMod.sidebarEl?.isConnected) {
      folderMod.sync();
    }
    ensureAppearanceSidebarSettingsRows();
  }

  function handleDocumentClick(ev) {
    if (disposed) return;
    const t = ev?.target;
    if (!t || typeof t.closest !== 'function') return;
    if (
      t.closest('[data-testid="settings-button"]') ||
      t.closest('[data-testid^="settings-nav-item-"]') ||
      t.closest('[data-ag-lang-toggle-group="1"]') ||
      t.closest('[data-ag-theme-toggle-group="1"]')
    ) {
      if (settingsSyncTimer1) clearTimeout(settingsSyncTimer1);
      if (settingsSyncTimer2) clearTimeout(settingsSyncTimer2);
      settingsSyncTimer1 = setTimeout(() => {
        settingsSyncTimer1 = null;
        if (!disposed) pollRuntimeSignals();
      }, 80);
      settingsSyncTimer2 = setTimeout(() => {
        settingsSyncTimer2 = null;
        if (!disposed) pollRuntimeSignals();
      }, 260);
    }
  }

  function handleStorageSync(ev) {
    if (disposed || !ev) return;
    if (ev.key === PREFS_STORAGE_KEY) {
      prefs = readPrefsFromStorage();
      applyModulesForPrefs();
      syncAppearanceSidebarSettingsRows();
    }
  }

  function handlePopstate() {
    if (disposed) return;
    if (prefs.recentSection && recentMod.mounted && recentMod.recentMode) recentMod.scheduleSync();
    if (prefs.folderStatus && folderMod.mounted) folderMod.scheduleSync();
  }

  function cleanupSettingsDom() {
    const els = document.querySelectorAll?.('[data-ag-sb-recent-row="1"], [data-ag-sb-folder-row="1"]') || [];
    for (const el of els) el.remove();
  }

  function teardownSidebarEnhance() {
    if (disposed) return;
    disposed = true;
    if (stateWatcherTimer) clearInterval(stateWatcherTimer);
    if (settingsSyncTimer1) clearTimeout(settingsSyncTimer1);
    if (settingsSyncTimer2) clearTimeout(settingsSyncTimer2);
    stateWatcherTimer = settingsSyncTimer1 = settingsSyncTimer2 = null;
    document.removeEventListener?.('click', handleDocumentClick, true);
    window.removeEventListener?.('storage', handleStorageSync);
    window.removeEventListener?.('popstate', handlePopstate);
    recentMod.unmount(false);
    folderMod.unmount();
    resetBindingsCache();
    cleanupSettingsDom();
    try {
      delete window.__ag_teardown_sidebar_enhance_fn;
      delete window.__ag_sync_sidebar_enhance_fn;
      delete window.__ag_set_sidebar_enhance_prefs_fn;
    } catch (e) {
      window.__ag_teardown_sidebar_enhance_fn = null;
      window.__ag_sync_sidebar_enhance_fn = null;
      window.__ag_set_sidebar_enhance_prefs_fn = null;
    }
  }

  window.__ag_teardown_sidebar_enhance_fn = teardownSidebarEnhance;
  window.__ag_sync_sidebar_enhance_fn = () => {
    if (disposed) return;
    pollRuntimeSignals();
    if (prefs.recentSection && recentMod.mounted) recentMod.sync();
    if (prefs.folderStatus && folderMod.mounted) folderMod.sync();
  };
  window.__ag_set_sidebar_enhance_prefs_fn = setSidebarEnhancePrefs;

  if (ctx && ctx.__agSidebarEnhanceExposeForTest) {
    ctx.__agSidebarEnhanceExports = {
      isHiddenConversation,
      classifyConversation,
      aggregateProject,
      conversationIdsForProject,
      renderBadgeIcon,
      secondsOf,
      findSidebarBindings,
      bindingsCache,
      isSelfSidebarMutation,
      isZhLang,
      resolveProjectLabel,
      resolveProjectId,
      selectRecentConversations,
      groupRecentConversations,
      navigateToConversation,
      runConversationAction,
      dispatchSplitConversation,
      FolderStatusModule,
      RecentToggleModule,
      ensureAppearanceSidebarSettingsRows,
      syncAppearanceSidebarSettingsRows,
      setSidebarEnhancePrefs,
      getPrefs: () => ({ ...prefs }),
      teardownSidebarEnhance,
      recentMod,
      folderMod
    };
  }

  document.addEventListener?.('click', handleDocumentClick, true);
  window.addEventListener?.('storage', handleStorageSync);
  window.addEventListener?.('popstate', handlePopstate);

  stateWatcherTimer = setInterval(pollRuntimeSignals, STATE_WATCH_INTERVAL_MS);

  if (typeof ctx?.onCleanup === 'function') {
    ctx.onCleanup(teardownSidebarEnhance);
  } else if (Array.isArray(window.__ag_cleanup_fns)) {
    window.__ag_cleanup_fns.push(teardownSidebarEnhance);
  }

  if (document.body) {
    applyModulesForPrefs();
    ensureAppearanceSidebarSettingsRows();
  }
})(typeof ctx !== 'undefined' ? ctx : undefined);
/* __AG_PLUGIN_SIDEBAR_ENHANCE_END__ */

/* __AG_NATIVE_ZH_CATALOG_BRIDGE_START__ */
/**
 * Antigravity 2.42.0+ Native `/i18n/zh-CN.json` Bridge (Zero-ASAR)
 * - Hooks `window.chrome.i18n.getMessage` to serve Google's built-in 7,000+ localized Chinese strings
 *   (including dynamic parameterized messages like `Model unavailable, retrying in Xs (attempt N/M)`).
 * - Respects the `[ EN | 中文 ]` toggle (`html[data-ag-lang="en"]` falls back cleanly to original EN).
 * - Also patches any already-rendered retry status text nodes inside `[data-testid="autoscroll-viewport"]`
 *   (never touches code/pre/markdown/user messages).
 */
(() => {
  'use strict';

  const RE_HAS_CJK = /[\u4e00-\u9fa5]/;
  const RE_ESCAPE_RE = /[.*+?^${}()|[\]\\]/g;
  const RE_RETRY_FULL = /^Model unavailable,\s*retrying in\s+(\d+)\s*s\s*\(attempt\s+(\d+)\/(\d+)\)$/i;
  const RE_RETRY_SEC = /^Model unavailable,\s*retrying in\s+(\d+)\s*s$/i;
  const RE_RETRY_ATT = /^Model unavailable,\s*retrying\s*\(attempt\s+(\d+)\/(\d+)\)$/i;
  const RE_RETRY_BARE = /^Model unavailable,\s*retrying(?:\.\.\.|…)?$/i;
  const RE_TRANS_RETRY = /^Retrying transcription\s*\(attempt\s+(\d+)\)(?:\.\.\.|…)?$/i;

  function isZhModeActive() {
    try {
      const lang = String(document.documentElement?.getAttribute?.('data-ag-lang') || '').trim().toLowerCase();
      if (lang === 'en' || lang.startsWith('en-')) return false;
      return true;
    } catch {
      return true;
    }
  }

  function formatChromeI18nMessage(entry, subs, opts) {
    if (!entry || typeof entry.message !== 'string') return '';
    const msg = opts && opts.escapeLt ? entry.message.replace(/</g, '&lt;') : entry.message;
    if (!msg.includes('$')) return msg;
    const arr = Array.isArray(subs) ? subs : subs !== undefined && subs !== null ? [subs] : [];
    const strOf = (v) => (v === undefined || v === null ? '' : String(v));
    const map = Object.create(null);
    if (entry.placeholders && typeof entry.placeholders === 'object') {
      for (const [k, v] of Object.entries(entry.placeholders)) {
        const content = v && typeof v.content === 'string' ? v.content : '';
        map[k.toLowerCase()] = content.replace(/\$(\$|(\d+))/g, (_, whole, idx) => {
          if (whole === '$') return '$';
          const i = Number(idx) - 1;
          return i >= 0 && i < arr.length ? strOf(arr[i]) : '';
        });
      }
    }
    const keys = Object.keys(map).filter(Boolean).sort((a, b) => b.length - a.length);
    if (!keys.length) {
      return msg.replace(/\$(\$|(\d+))/g, (_, whole, idx) => {
        if (whole === '$') return '$';
        const i = Number(idx) - 1;
        return i >= 0 && i < arr.length ? strOf(arr[i]) : '';
      });
    }
    const re = new RegExp(`\\$(?:\\$|(${keys.map((k) => k.replace(RE_ESCAPE_RE, '\\$&')).join('|')})\\$|(\\d+))`, 'gi');
    return msg.replace(re, (m, name, idx) => {
      if (m === '$$') return '$';
      if (name) {
        const lk = name.toLowerCase();
        return lk in map ? map[lk] : m;
      }
      if (idx) {
        const i = Number(idx) - 1;
        return i >= 0 && i < arr.length ? strOf(arr[i]) : '';
      }
      return m;
    });
  }

  function installChromeI18nHook() {
    const ch = window.chrome;
    if (!ch || !ch.i18n || typeof ch.i18n.getMessage !== 'function') return false;
    if (!window.__ag_orig_chrome_get_message) {
      window.__ag_orig_chrome_get_message = ch.i18n.getMessage.bind(ch.i18n);
    }
    const origGet = window.__ag_orig_chrome_get_message;
    if (!ch.i18n.__ag_zh_hooked_v1) {
      const wrapped = function (id, subs, opts) {
        if (isZhModeActive()) {
          const cat = window.__ag_native_zh_catalog;
          const entry = cat && cat[id];
          if (entry && typeof entry.message === 'string' && RE_HAS_CJK.test(entry.message)) {
            return formatChromeI18nMessage(entry, subs, opts);
          }
        }
        return origGet(id, subs, opts);
      };
      try {
        ch.i18n.getMessage = wrapped;
        ch.i18n.__ag_zh_hooked_v1 = true;
      } catch {}
    }
    return true;
  }

  function translateRetryTextNode(node) {
    if (!node || node.nodeType !== 3 || !isZhModeActive()) return;
    const p = node.parentElement;
    if (!p || !p.closest) return;
    if (p.closest('code, pre, kbd, samp, textarea, input, [contenteditable="true"], [data-markdown-root], [data-testid="user-message-content"], .agy-user-bubble, .monaco-editor, .xterm')) {
      return;
    }
    const raw = node.nodeValue;
    if (!raw || raw.length > 140 || !/unavailable|retrying/i.test(raw)) return;
    const s = raw.trim();
    let next = null;
    if (RE_RETRY_FULL.test(s)) next = raw.replace(RE_RETRY_FULL, '模型不可用，$1 秒后重试（第 $2/$3 次尝试）');
    else if (RE_RETRY_SEC.test(s)) next = raw.replace(RE_RETRY_SEC, '模型不可用，$1 秒后重试');
    else if (RE_RETRY_ATT.test(s)) next = raw.replace(RE_RETRY_ATT, '模型不可用，正在重试（第 $1/$2 次尝试）');
    else if (RE_RETRY_BARE.test(s)) next = raw.replace(RE_RETRY_BARE, '模型不可用，正在重试');
    else if (RE_TRANS_RETRY.test(s)) next = raw.replace(RE_TRANS_RETRY, '正在重试转录（第 $1 次尝试）…');
    if (next && next !== raw) node.nodeValue = next;
  }

  function sweepRetryBanners(root) {
    if (!root || !isZhModeActive()) return;
    if (root.nodeType === 3) {
      translateRetryTextNode(root);
      return;
    }
    if (root.nodeType !== 1) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) translateRetryTextNode(n);
  }

  async function loadNativeZhCatalog() {
    if (window.__ag_native_zh_catalog) {
      installChromeI18nHook();
      return;
    }
    if (window.__ag_native_zh_loading) return;
    window.__ag_native_zh_loading = true;
    try {
      const origin = window.location?.origin || '';
      if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)) return;
      const res = await fetch(`${origin}/i18n/zh-CN.json`, { credentials: 'same-origin' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        window.__ag_native_zh_catalog = data;
        installChromeI18nHook();
      }
    } catch {} finally {
      window.__ag_native_zh_loading = false;
    }
  }

  if (window.__ag_retry_banner_obs) {
    try { window.__ag_retry_banner_obs.disconnect(); } catch {}
    window.__ag_retry_banner_obs = null;
  }
  const retryQueue = new Set();
  let retryRaf = 0;
  function flushRetryQueue() {
    retryRaf = 0;
    if (!retryQueue.size || !isZhModeActive()) {
      retryQueue.clear();
      return;
    }
    const items = Array.from(retryQueue);
    retryQueue.clear();
    for (let i = 0; i < items.length; i++) {
      const n = items[i];
      if (!n || !n.isConnected) continue;
      if (n.nodeType === 3) {
        translateRetryTextNode(n);
      } else if (n.nodeType === 1) {
        const txt = n.textContent || '';
        if (txt.length > 0 && txt.length <= 160 && /unavailable|retrying/i.test(txt)) {
          sweepRetryBanners(n);
        }
      }
    }
  }
  window.__ag_retry_banner_obs = new MutationObserver((muts) => {
    if (!isZhModeActive()) return;
    for (let i = 0; i < muts.length; i++) {
      const m = muts[i];
      if (m.type === 'characterData') {
        const t = m.target;
        const p = t && t.parentElement;
        if (p && p.closest && p.closest('code, pre, [contenteditable="true"], [data-markdown-root], .monaco-editor, .xterm')) continue;
        const val = t && t.nodeValue;
        if (val && val.length <= 140 && /unavailable|retrying/i.test(val)) retryQueue.add(t);
      } else if (m.type === 'childList' && m.addedNodes.length) {
        const targetEl = m.target && m.target.nodeType === 1 ? m.target : null;
        if (targetEl && targetEl.closest && targetEl.closest('code, pre, [contenteditable="true"], [data-markdown-root], .monaco-editor, .xterm')) continue;
        for (let j = 0; j < m.addedNodes.length; j++) {
          const n = m.addedNodes[j];
          if (!n || (n.nodeType !== 1 && n.nodeType !== 3)) continue;
          const val = n.nodeType === 3 ? n.nodeValue : n.textContent;
          if (val && val.length > 0 && val.length <= 160 && /unavailable|retrying/i.test(val)) {
            retryQueue.add(n);
          }
        }
      }
    }
    if (retryQueue.size && !retryRaf) {
      retryRaf = requestAnimationFrame(flushRetryQueue);
    }
  });

  installChromeI18nHook();
  loadNativeZhCatalog();
  if (document.body) {
    sweepRetryBanners(document.body);
    window.__ag_retry_banner_obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (Array.isArray(window.__ag_cleanup_fns)) {
    window.__ag_cleanup_fns.push(() => {
      if (window.__ag_retry_banner_obs) {
        try { window.__ag_retry_banner_obs.disconnect(); } catch {}
        window.__ag_retry_banner_obs = null;
      }
    });
  }
})();
/* __AG_NATIVE_ZH_CATALOG_BRIDGE_END__ */

/* __AG_DONE_BADGE_START__ */
(() => {
  'use strict';
  if (window.__ag_done_badge_timer) {
    clearInterval(window.__ag_done_badge_timer);
    window.__ag_done_badge_timer = null;
  }

  const PREFIX_RE = /^🔴\s*\[\d+个已完成\]\s*|^🔴\s*\[已完成\]\s*/;
  const unreadSet = window.__ag_unread_done_cids instanceof Set
    ? window.__ag_unread_done_cids
    : (window.__ag_unread_done_cids = new Set());
  let runningSet = window.__ag_running_cids instanceof Set
    ? window.__ag_running_cids
    : (window.__ag_running_cids = new Set());
  let lastRenderedCount = -1;
  let origTitle = null;
  let origFaviconHref = null;

  function getActiveCid() {
    const m = window.location.pathname.match(/\/c\/([0-9a-f-]{36})/i);
    return m ? m[1].toLowerCase() : '__current__';
  }

  function buildNumberedFavicon(baseHref, count) {
    const label = count >= 10 ? '9+' : String(count);
    const fs = label.length > 1 ? 26 : 32;
    const dot = "<circle cx='78' cy='22' r='22' fill='#EF4444'/>" +
      "<text x='78' y='24' fill='#FFFFFF' font-family='Segoe UI,Arial,sans-serif' font-size='" + fs + "' font-weight='700' text-anchor='middle' dominant-baseline='central'>" + label + "</text>";
    if (baseHref && baseHref.startsWith('data:image/svg+xml,')) {
      try {
        const rawSvg = decodeURIComponent(baseHref.slice('data:image/svg+xml,'.length));
        if (rawSvg.includes('</svg>')) {
          return 'data:image/svg+xml,' + encodeURIComponent(rawSvg.replace('</svg>', dot + '</svg>'));
        }
      } catch (e) {}
    }
    return 'data:image/svg+xml,' + encodeURIComponent(
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'>" +
      "<rect width='100' height='100' rx='22' fill='#18181B'/>" + dot + "</svg>"
    );
  }

  function getFaviconLink() {
    return document.querySelector('link[rel="icon"], link[rel="shortcut icon"], link[rel*="icon"]');
  }

  function getActiveComposerRunning() {
    try {
      const footer = document.querySelector('.agy-composer-footer');
      if (footer) {
        const fk = Object.keys(footer).find((k) => k.startsWith('__reactFiber'));
        let f = fk ? footer[fk] : null;
        let steps = 0;
        while (f && steps < 40) {
          if (f.memoizedProps && ('isRunning' in f.memoizedProps || 'isConvoLoading' in f.memoizedProps)) {
            return !!f.memoizedProps.isRunning;
          }
          f = f.return;
          steps++;
        }
      }
      const box = document.getElementById('antigravity.agentSidePanelInputBox');
      if (box && box.querySelector('[data-testid="input-cancel-button"], [data-testid="stop-button"]')) {
        return true;
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  function collectAllRunningCids() {
    const nowRunning = new Set();
    try {
      const rows = document.querySelectorAll('[data-testid="conversation-row-sidebar"][data-cascade-id]');
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (r.querySelector('[data-testid="status-loading-spinner"]')) {
          const cid = (r.getAttribute('data-cascade-id') || '').toLowerCase();
          if (cid) nowRunning.add(cid);
        }
      }
    } catch (e) {}
    const activeCid = getActiveCid();
    if (getActiveComposerRunning()) {
      nowRunning.add(activeCid);
    }
    return nowRunning;
  }

  function syncBadgeVisual() {
    const count = unreadSet.size;
    if (count === lastRenderedCount) return;
    lastRenderedCount = count;

    try {
      if (typeof window.__agTaskbarAlert === 'function') {
        window.__agTaskbarAlert(String(count));
      }
    } catch (e) {}

    if (count <= 0) {
      try {
        const curTitle = document.title || '';
        if (PREFIX_RE.test(curTitle)) {
          document.title = curTitle.replace(PREFIX_RE, '');
        } else if (origTitle) {
          document.title = origTitle;
        }
      } catch (e) {}
      origTitle = null;
      try {
        const link = getFaviconLink();
        if (link && origFaviconHref) {
          link.setAttribute('href', origFaviconHref);
        }
      } catch (e) {}
      return;
    }

    const prefix = '🔴 [' + count + '个已完成] ';
    try {
      const curTitle = (document.title || 'Antigravity').replace(PREFIX_RE, '');
      if (!origTitle) origTitle = curTitle;
      document.title = prefix + curTitle;
    } catch (e) {}
    try {
      const link = getFaviconLink();
      if (link) {
        if (!origFaviconHref) origFaviconHref = link.getAttribute('href') || '';
        link.setAttribute('href', buildNumberedFavicon(origFaviconHref, count));
      }
    } catch (e) {}
  }

  function scanAndSync() {
    const activeCid = getActiveCid();
    const isViewingForeground = !document.hidden && document.hasFocus();
    const nowRunning = collectAllRunningCids();

    // Any conversation that was running and just finished
    let changed = false;
    for (const cid of runningSet) {
      if (!nowRunning.has(cid)) {
        const add = !isViewingForeground || cid !== activeCid;
        try {
          const log = window.__ag_badge_debug_log || (window.__ag_badge_debug_log = []);
          log.push({ ts: new Date().toLocaleTimeString(), cid: cid.slice(0, 8), activeCid: activeCid.slice(0, 8), fg: isViewingForeground, hidden: document.hidden, focus: document.hasFocus(), added: add });
          if (log.length > 12) log.shift();
        } catch (e) {}
        if (add) {
          if (!unreadSet.has(cid)) {
            unreadSet.add(cid);
            changed = true;
          }
        }
      }
    }
    runningSet = window.__ag_running_cids = nowRunning;

    // If a conversation starts working again, remove it from unread done set
    for (const cid of nowRunning) {
      if (unreadSet.delete(cid)) {
        changed = true;
      }
    }

    // Remove orphaned IDs no longer visible in sidebar (archived/deleted/collapsed)
    if (unreadSet.size > 0) {
      const visibleSidebarCids = new Set();
      try {
        const rows = document.querySelectorAll('[data-testid="conversation-row-sidebar"][data-cascade-id]');
        for (let i = 0; i < rows.length; i++) {
          const c = (rows[i].getAttribute('data-cascade-id') || '').toLowerCase();
          if (c) visibleSidebarCids.add(c);
        }
      } catch (e) {}
      if (visibleSidebarCids.size > 0) {
        for (const cid of Array.from(unreadSet)) {
          if (cid !== activeCid && cid !== '__current__' && !visibleSidebarCids.has(cid)) {
            unreadSet.delete(cid);
            changed = true;
          }
        }
      }
    }

    // Only mark current conversation as read when actually viewing it in foreground
    if (isViewingForeground && unreadSet.delete(activeCid)) {
      changed = true;
    }
    if (changed) syncBadgeVisual();
    return unreadSet.size;
  }

  window.__ag_scan_done_badge = scanAndSync;
  window.addEventListener('focus', scanAndSync);
  document.addEventListener('visibilitychange', scanAndSync);
  window.addEventListener('popstate', scanAndSync);

  window.__ag_done_badge_timer = setInterval(scanAndSync, 1000);
  scanAndSync();

  if (Array.isArray(window.__ag_cleanup_fns)) {
    window.__ag_cleanup_fns.push(() => {
      if (window.__ag_done_badge_timer) {
        clearInterval(window.__ag_done_badge_timer);
        window.__ag_done_badge_timer = null;
      }
      window.removeEventListener('focus', scanAndSync);
      document.removeEventListener('visibilitychange', scanAndSync);
      window.removeEventListener('popstate', scanAndSync);
    });
  }
})();
/* __AG_DONE_BADGE_END__ */

/* __AG_PERF_HANDOFF_START__ */
(() => {
  'use strict';
  const PERF_KEY = 'ag-perf-mode';

  function applyPerfMode(on) {
    if (on) {
      document.documentElement.setAttribute('data-ag-perf-mode', '1');
    } else {
      document.documentElement.removeAttribute('data-ag-perf-mode');
    }
  }

  try {
    applyPerfMode(localStorage.getItem(PERF_KEY) === '1');
  } catch (e) {}

  window.__ag_toggle_perf_mode = function () {
    const next = document.documentElement.getAttribute('data-ag-perf-mode') !== '1';
    applyPerfMode(next);
    try { localStorage.setItem(PERF_KEY, next ? '1' : '0'); } catch (e) {}
    showCompactToast(
      next ? '⚡ 已开启纯性能模式（关闭毛玻璃/大阴影，保留颜色与字体）' : '已退出纯性能模式，恢复完整视觉效果',
      false
    );
    return next;
  };

  function collectKeyPaths(text) {
    const set = new Set();
    const re = /(?:[A-Za-z]:\\[^\s"'`()<>]+|file:\/\/\/[^\s"'`()<>]+)/g;
    let m;
    while ((m = re.exec(text)) && set.size < 12) {
      const cleaned = m[0].replace(/[.,;:)\]]+$/, '');
      if (cleaned.length > 6 && cleaned.length < 180) set.add(cleaned);
    }
    return Array.from(set);
  }

  window.__ag_copy_handoff = async function () {
    try {
      const rawTitle = (document.title || '当前对话').replace(/^🔴\s*\[已完成\]\s*/, '').trim();
      const cidMatch = window.location.pathname.match(/\/c\/([^/?#]+)/);
      const cid = cidMatch ? cidMatch[1] : '';
      const mainRoot = document.querySelector('main') || document.body;

      // Gather recent readable text blocks (avoid huge tool outputs)
      const nodes = Array.from(mainRoot.querySelectorAll('[data-markdown-root], [data-testid*="user-message"], [data-testid*="assistant-message"], .prose'));
      const snippets = [];
      let allTextForPaths = '';
      const slice = nodes.slice(-10);
      for (const el of slice) {
        const txt = (el.innerText || el.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
        if (!txt || txt.length < 6) continue;
        allTextForPaths += '\n' + txt;
        const shortTxt = txt.length > 420 ? txt.slice(0, 420) + ' ...（已截断）' : txt;
        snippets.push('- ' + shortTxt.replace(/\n/g, '\n  '));
      }

      const paths = collectKeyPaths(allTextForPaths);
      const lines = [
        '## 对话交接摘要（请接着以下进度继续）',
        `- 原会话：${rawTitle}`,
        cid ? `- 会话 ID：\`${cid}\`` : '',
        paths.length ? '\n### 涉及的关键路径\n' + paths.map((p) => `- \`${p}\``).join('\n') : '',
        snippets.length ? '\n### 最近关键内容\n' + snippets.slice(-6).join('\n') : '',
        '\n请简短确认已理解以上上下文，然后等我继续指示。'
      ].filter(Boolean);

      const summary = lines.join('\n');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(summary);
      } else {
        const ta = document.createElement('textarea');
        ta.value = summary;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      showCompactToast(`📋 已复制交接摘要（${summary.length} 字），新开对话粘贴即可继续`, false);
      return true;
    } catch (err) {
      showCompactToast('⚠️ 复制交接摘要失败，请重试', true);
      return false;
    }
  };
})();
/* __AG_PERF_HANDOFF_END__ */

/* __AG_MEDIA_GUARD_START__ */
(() => {
  'use strict';
  if (window.__ag_media_guard_timer) {
    clearInterval(window.__ag_media_guard_timer);
    window.__ag_media_guard_timer = null;
  }

  const activeMedia = new Set();

  function killMedia(el) {
    try { el.loop = false; el.removeAttribute('loop'); } catch (e) {}
    try { el.pause(); } catch (e) {}
    try { el.muted = true; } catch (e) {}
    try {
      el.removeAttribute('src');
      el.srcObject = null;
      if (typeof el.load === 'function') el.load();
    } catch (e) {}
  }

  function disableLoop(el) {
    if (!el) return;
    try { el.loop = false; } catch (e) {}
    try { el.removeAttribute('loop'); } catch (e) {}
  }

  function onPlayCapture(ev) {
    const el = ev && ev.target;
    if (!el || (el.tagName !== 'VIDEO' && el.tagName !== 'AUDIO')) return;
    if (el.tagName === 'VIDEO') disableLoop(el);
    activeMedia.add(el);
  }

  function onEndedCapture(ev) {
    const el = ev && ev.target;
    if (!el || (el.tagName !== 'VIDEO' && el.tagName !== 'AUDIO')) return;
    activeMedia.delete(el);
  }

  function checkAndCleanupMedia() {
    if (!activeMedia.size) return;
    for (const el of Array.from(activeMedia)) {
      if (!el.isConnected) {
        killMedia(el);
        activeMedia.delete(el);
        continue;
      }
      if (el.paused || el.ended) {
        activeMedia.delete(el);
        continue;
      }
      if (el.tagName === 'VIDEO') {
        disableLoop(el);
        const st = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (st.display === 'none' || st.visibility === 'hidden' || (r.width === 0 && r.height === 0)) {
          killMedia(el);
          activeMedia.delete(el);
        }
      }
    }
  }

  document.addEventListener('play', onPlayCapture, true);
  document.addEventListener('ended', onEndedCapture, true);
  window.addEventListener('popstate', checkAndCleanupMedia);
  window.__ag_media_guard_timer = setInterval(checkAndCleanupMedia, 500);

  if (Array.isArray(window.__ag_cleanup_fns)) {
    window.__ag_cleanup_fns.push(() => {
      if (window.__ag_media_guard_timer) {
        clearInterval(window.__ag_media_guard_timer);
        window.__ag_media_guard_timer = null;
      }
      document.removeEventListener('play', onPlayCapture, true);
      document.removeEventListener('ended', onEndedCapture, true);
      window.removeEventListener('popstate', checkAndCleanupMedia);
    });
  }
})();
/* __AG_MEDIA_GUARD_END__ */

/* __AG_SIDEBAR_TIME_ZH_START__ */
(() => {
  'use strict';
  if (window.__ag_sidebar_time_timer) {
    clearInterval(window.__ag_sidebar_time_timer);
    window.__ag_sidebar_time_timer = null;
  }

  function toZhRelTime(raw) {
    const t = String(raw || '').trim();
    if (!t) return null;
    if (/^(now|just now)$/i.test(t)) return '刚刚';
    const m = t.match(/^(\d+)\s*(mo|s|m|h|d|w|y)$/i);
    if (!m) return null;
    const n = m[1];
    const u = m[2].toLowerCase();
    if (u === 's') return n + '秒';
    if (u === 'm') return n + '分钟';
    if (u === 'h') return n + '小时';
    if (u === 'd') return n + '天';
    if (u === 'w') return n + '周';
    if (u === 'mo') return n + '个月';
    if (u === 'y') return n + '年';
    return null;
  }

  function translateSidebarTimes() {
    if ((document.documentElement.getAttribute('lang') || '').toLowerCase() !== 'zh-cn') return;
    const spans = document.querySelectorAll('[data-testid="conversation-row-sidebar"] .agy-row-status span');
    for (let i = 0; i < spans.length; i++) {
      const el = spans[i];
      if (el.children.length > 0) continue;
      const next = toZhRelTime(el.textContent);
      if (next && el.textContent !== next) {
        el.textContent = next;
      }
    }
  }

  translateSidebarTimes();
  window.__ag_sidebar_time_timer = setInterval(translateSidebarTimes, 2000);

  if (Array.isArray(window.__ag_cleanup_fns)) {
    window.__ag_cleanup_fns.push(() => {
      if (window.__ag_sidebar_time_timer) {
        clearInterval(window.__ag_sidebar_time_timer);
        window.__ag_sidebar_time_timer = null;
      }
    });
  }
})();
/* __AG_SIDEBAR_TIME_ZH_END__ */

/* __AG_MARKETPLACE_ZH_START__ */
(() => {
  'use strict';
  if (window.__ag_marketplace_zh_timer) {
    clearInterval(window.__ag_marketplace_zh_timer);
    window.__ag_marketplace_zh_timer = null;
  }

  const EXACT_MAP = {
    'Google Workspace': 'Google 办公套件',
    'Connect to Google Workspace, including Docs, Sheets, Slides, Drive, Calendar, and Gmail.': '连接 Google 办公套件（文档、表格、幻灯片、云盘、日历与 Gmail）。',
    'Build with Google': 'Google 开发者平台',
    "Build on Google's developer platforms, including Android, Chrome, Gemini, and Google Cloud.": '基于 Android、Chrome、Gemini 与 Google Cloud 等平台构建应用。',
    'Design, Creative & Media': '设计、创意与媒体',
    'Design, creative, and media tools.': '设计、创意与多媒体制作工具。',
    'Robotics & Hardware Engineering': '机器人与硬件工程',
    'Robot simulation, planning and control, human-robot interaction, and hardware engineering.': '机器人仿真、规划控制、人机交互与硬件工程工具。',
    'Science': '科学研究',
    'Agent skills, databases, and interactive viewers for scientific research.': '面向科研的智能体技能、权威数据库与交互式查看器。',
    'Productivity & Project Management': '效率与项目管理',
    'Plan work, track issues, sign documents, and manage your notes and files.': '规划任务、追踪问题、签署文档并管理笔记与文件。',
    'Cloud Hosting & Deployment': '云托管与部署',
    'Deploy and host your apps, sites, and their backends.': '部署并托管你的应用、网站与后端服务。',
    'Developer Tools': '开发者工具',
    'APIs, services, and tools to build, test, secure, and run your apps.': '用于构建、测试、安全加固与运行应用的 API 和服务。',
    'Business': '商业与自动化',
    'Payments, CRM, accounting, data, identity, customer support, marketing, and workflow automation.': '支付、客户管理、财务、数据、身份认证、客服与工作流自动化。',
    'More Plugins': '更多插件',
    'Explore other marketplace plugins': '探索更多市场插件',
    'Search, upload, download, and share files.': '搜索、上传、下载并分享云端文件。',
    'Read, write, and format spreadsheets.': '读取、写入并格式化电子表格。',
    'Core tools and knowledge required to develop for Android.': 'Android 开发所需的核心工具与知识库。',
    'Keep your coding agent up to date with the latest web best practices.': '让编程智能体紧跟最新 Web 开发最佳实践。',
    'Create and edit images with Kling Image 4.0, generate Kling 4.0 and Flash videos with supported HDR settings, reuse Elements, and track tasks.': '使用 Kling Image 4.0 生图修图、生成 Kling 4.0/Flash 视频（支持 HDR）并管理任务。',
    'Give your AI agent 600,000+ real app screens, and the skills to use them.': '为 AI 提供 60 万+ 真实应用界面参考与配套设计技能。',
    'Build 3D CAD models, PCBs & physics sims with a live 3D viewer — parametric parts, 2D DXF/DWG, schematics, FEA/CFD/SPICE, 3D printing & renders.': '带实时 3D 查看器的参数化建模、PCB 设计与物理仿真工具。',
    'Review pull requests, triage issues, debug GitHub Actions runs, and call the GitHub API from your AI tools.': '审阅 PR、分拣 Issue、排查 GitHub Actions 并直接调用 GitHub API。',
    'Work with local Obsidian vaults using the Obsidian CLI and skills for Markdown, Bases, Canvas, Sync and Publish, web extraction, and templates.': '通过 CLI 与技能管理本地 Obsidian 知识库、白板、同步发布与模板。',
    'Accept payments and grow your business.': '接入在线支付并管理商业收款。',
    'Automate workflows across 10,000+ apps.': '跨 10,000+ 应用实现自动化工作流。',
    'Up-to-date documentation lookup.': '实时检索最新官方开发文档。',
    'Tools to work with molecules, their properties, and the data associated with them.': '用于分子结构、理化性质及相关科研数据处理与分析的化学信息学工具集。',
    'Tools to analyze protein sequence, structure, function, interactions, and pathways.': '用于蛋白质序列、三维结构、功能注释、互作网络与生物通路分析的工具集。',
    'Build, deploy, and manage Google Cloud with gcloud CLI safety, IAM/ADC authentication, project onboarding, and resource management.': '提供 gcloud CLI 安全护栏、IAM/ADC 认证、项目初始化及 Google Cloud 部署管理指南。',
    'Build applications and shell workflows with the Gemini Interactions API, Decisions API, Live API, Embeddings and more.': '基于 Gemini Interactions / Live / Embeddings 等 API 构建应用与命令行工作流。',
    'Installed': '已安装',
    'Install': '安装',
    'Add': '添加',
    'Added': '已添加',
    'Needs setup': '需要设置',
    'Official': '官方',
    'Partner': '合作伙伴',
    'Featured': '精选推荐',
    "Google Antigravity SDK": "Google Antigravity SDK",
    "Modern Web Guidance": "现代 Web 开发指南",
    "CAD and Simulation": "CAD 与物理仿真",
    "Robotics Planning & Control": "机器人规划与控制",
    "Robotics Simulation (MuJoCo)": "机器人仿真（MuJoCo）",
    "Human-Robot Interaction": "人机交互（HRI）",
    "Robotics Hardware Design": "机器人硬件设计",
    "Scientific Literature": "科学文献检索与核查",
    "Structural Biology": "结构生物学",
    "Adspirer Marketing Analytics": "Adspirer 营销分析",
    "Atlassian Teamwork Graph CLI": "Atlassian 协作图谱 CLI",
  };

  const PREFIX_MAP = [
  [
    "Connect Antigravity to your Notion workspace",
    "将 Antigravity 连接到你的 Notion 工作区，使用 MCP 服务器与技能进行研究、文档、会议准备与任务跟踪。"
  ],
  [
    "The product development system for teams and agents",
    "面向团队与智能体的产品研发管理系统。"
  ],
  [
    "Teamwork Graph CLI is Atlassian's agent-first",
    "Atlassian 面向智能体的协作图谱 CLI，统一连接 Jira、Confluence 与团队工作流。"
  ],
  [
    "Connect Antigravity to Dropbox to search",
    "将 Antigravity 连接到 Dropbox，支持搜索、预览与管理云端文件。"
  ],
  [
    "Connect Antigravity to your ClickUp workspace",
    "将 Antigravity 连接到你的 ClickUp 工作区，管理任务、文档与项目进度。"
  ],
  [
    "The AI notepad for meetings. Connect to your",
    "AI 会议纪要笔记本，连接并检索你的会议记录与待办要点。"
  ],
  [
    "Build and deploy web apps and AI agents on Vercel",
    "在 Vercel 上构建并部署 Web 应用与 AI 智能体，支持 Next.js、AI SDK 与官方 MCP。"
  ],
  [
    "Build and deploy on Netlify:",
    "在 Netlify 上构建并部署：函数、边缘函数、Blobs、数据库、图像 CDN 与 AI Gateway。"
  ],
  [
    "Official Supabase plugin for Antigravity",
    "Antigravity 官方 Supabase 插件：提供数据库、认证、存储与 Postgres 最佳实践。"
  ],
  [
    "Overview and routing guide for the Antigravity Robotics plugin suite",
    "Antigravity 机器人与 CAD 仿真插件套件总览及路由指南。"
  ],
  [
    "Collection of tools for tandem mass spectrometry",
    "面向串联质谱（MS/MS）分析、谱图预处理与谱库检索的工具集。"
  ],
  [
    "Collection of tools for earth science analysis",
    "面向地球科学分析、卫星嵌入与地球引擎地理空间工作流的工具集。"
  ],
  [
    "Prototype, build & run modern apps that users love with Firebase",
    "使用 Firebase 的后端、AI 与运维基础设施快速原型开发、构建并运行现代应用。"
  ],
  [
    "Up-to-date documentation lookup. Pull version-specific documentation",
    "实时检索最新官方文档：将指定版本的文档与代码示例直接拉取到编程智能体上下文。"
  ],
  [
    "Investigate production issues with real Dynatrace data:",
    "基于真实 Dynatrace 数据排查线上问题：根因分析、日志、指标、链路追踪与漏洞。"
  ],
  [
    "Accept payments and grow your business. Stripe's official MCP server",
    "接入在线支付并助力业务增长：通过 Stripe 官方 MCP 管理客户、商品、价格、账单、订阅与退款。"
  ],
  [
    "Read, draft, and edit docs.",
    "读取、起草并编辑 Google 文档。"
  ],
  [
    "Search, read, draft, and send emails in Gmail.",
    "在 Gmail 中搜索、阅读、起草并发送邮件。"
  ],
  [
    "Check availability, schedule events, and RSVP.",
    "查看空闲时间、安排日程并回复邀请。"
  ],
  [
    "Read, edit, and export presentations.",
    "读取、编辑并导出演示文稿。"
  ],
  [
    "Reliable automation, in-depth debugging, and performance analysis in Chrome",
    "使用 Chrome DevTools 与 Puppeteer 在 Chrome 中进行可靠自动化、深度调试与性能分析。"
  ],
  [
    "Build applications and shell workflows with the Gemini Interactions API",
    "使用 Gemini Interactions / Decisions / Live / Embeddings / Genie 4 与 CLI 构建应用与多模态工作流。"
  ],
  [
    "Using the Google Antigravity Python SDK to build AI agents",
    "使用 Google Antigravity Python SDK 构建自主 AI 智能体。"
  ],
  [
    "Create, edit, review, resize, and brand-check Canva designs",
    "通过 Canva MCP 服务器创建、编辑、审阅、调整尺寸并核验 Canva 设计的品牌规范。"
  ],
  [
    "Turn Figma designs into production code, map components with Code Connect",
    "将 Figma 设计稿转为生产代码、通过 Code Connect 映射组件，并在 Antigravity 中创建或编辑 Figma 文件。"
  ],
  [
    "Give your AI agent 600,000+ real app screens",
    "为 AI 提供 60 万+ 真实应用界面参考，按你的设计系统重绘界面并附参考来源。"
  ],
  [
    "Connect your agent to invideo's AI-native video editor",
    "连接 invideo AI 原生视频剪辑器，在真实时间线上实时完成剪辑、调色与混音。"
  ],
  [
    "Connect to the official Blender Lab MCP server",
    "连接官方 Blender Lab MCP 服务器，检查、创建并编辑 Blender 三维场景。"
  ],
  [
    "Build 3D CAD models, PCBs & physics sims with a live 3D viewer",
    "带实时 3D 查看器的参数化 CAD 建模、PCB 设计、FEA/CFD/SPICE 物理仿真与渲染工具。"
  ],
  [
    "Bring up, calibrate, perceive, plan, and control real and simulated robots",
    "校准、感知、规划并控制真实与仿真机器人：三维定位、逆运动学、避障规划、视觉伺服与安全规则。"
  ],
  [
    "Build and inspect live MuJoCo Studio simulations",
    "构建与检查 MuJoCo Studio 实时仿真、在 Blender 中审计 3D 资产并训练 GPU 强化学习策略。"
  ],
  [
    "Human-robot interaction (HRI) skills for expressive robot gestures",
    "面向机器人表情动作、视频引导模仿（MuJoCo）与社交机器人的人机交互技能。"
  ],
  [
    "Design, verify, and build 3D-printable robot tools, fixtures, scenes",
    "在 MuJoCo 中设计、验证并构建可 3D 打印的机器人工具、夹具、场景与桌面机械臂。"
  ],
  [
    "Search, synthesize, and review scientific literature, clinical trials",
    "检索、综合并审阅科学文献、临床试验与预印本论文。"
  ],
  [
    "Antigravity for science highlights, and an overview of the main science plugins.",
    "Antigravity 科研套件亮点速览及核心科学插件总览。"
  ],
  [
    "AlphaGenome and major genetics databases to analyze DNA variants",
    "基于 AlphaGenome 与主流遗传学数据库分析 DNA 变异、基因调控与疾病关联。"
  ],
  [
    "Teamwork Graph CLI is Atlassian's agent-first interface",
    "Atlassian 面向智能体的协作图谱 CLI，统一连接 Jira 问题、Confluence 页面、Bitbucket PR 与团队上下文。"
  ],
  [
    "Build, deploy and manage apps on Cloudflare Workers",
    "通过单一 MCP 服务器与平台技能在 Cloudflare Workers、存储和 AI 上构建、部署与管理应用。"
  ],
  [
    "Deploy, configure, monitor, and troubleshoot apps, databases, and infrastructure on Railway",
    "通过 Railway 官方技能与托管 MCP 在 Antigravity 中部署、配置、监控与排查应用和数据库。"
  ],
  [
    "Build, publish, and manage WordPress.com and Jetpack-connected sites",
    "构建、发布并管理 WordPress.com 与 Jetpack 站点：起草文章、编辑区块、查看流量与管理插件。"
  ],
  [
    "Build Wix apps and headless sites, and manage Wix stores",
    "使用 Wix CLI 技能与官方 MCP 构建 Wix 应用、无头站点并管理商店、预约与 CMS。"
  ],
  [
    "Make your coding agent a better engineer",
    "提升编程智能体的工程实践与代码质量。"
  ],
  [
    "Unity's official plugin for Antigravity, with curated skills",
    "Unity 官方 Antigravity 插件，内置游戏开发、变现与性能优化精选技能。"
  ],
  [
    "CodeRabbit is the governance and control layer for agentic software development",
    "CodeRabbit 为智能体软件开发提供治理与审查控制层，提升 AI 编写代码的可信度。"
  ],
  [
    "Give your agent a real browser: navigate, click, type, screenshot",
    "为智能体配备真实浏览器：在本地或 Browserbase 云端导航、点击、输入、截图并提取网页数据。"
  ],
  [
    "Automate workflows across 10,000+ apps. Run one-off actions",
    "跨 10,000+ 应用自动化工作流：一键操作或编排 YouTube、Instagram、Gmail、Slack 等任务。"
  ],
  [
    "SEO workflows on live Semrush data:",
    "基于 Semrush 实时数据的 SEO 工作流：关键词研究、站点审计、外链、竞品与流量分析。"
  ],
  [
    "Search and read your Wispr Flow meeting notes",
    "只读检索并查看你的 Wispr Flow 会议纪要、转写文本、便签与日历事件。"
  ],
  [
    "Databricks skills for the CLI, Apps, Lakebase",
    "Databricks 官方技能：覆盖 CLI、Apps、Lakebase、模型服务、Lakeflow Jobs 与 Spark 管道迁移。"
  ],
  [
    "Manage your Bigin CRM from Antigravity:",
    "在 Antigravity 中管理 Bigin CRM：查看销售管道、联系人和商机、跟进记录与发送邮件。"
  ],
  [
    "Review pull requests, triage issues, debug GitHub Actions runs",
    "审阅 PR、分拣 Issue、排查 GitHub Actions 并直接调用 GitHub API（自动配置 gh CLI）。"
  ],
  [
    "Bring Claude, GPT, Kimi & more into Antigravity.",
    "将 Claude、GPT、Kimi 等多模型接入 Antigravity，支持多模型圆桌讨论与交叉审阅。"
  ],
  [
    "Generate and edit 3D models from text or images, including texturing",
    "通过 Tripo API 文/图生成与编辑 3D 模型（含贴图、分割、绑骨与动画），适用于游戏与 3D 打印。"
  ],
  [
    "Read-only marketing analytics: report spend, conversions",
    "只读营销分析：汇总多广告平台、GA4 与 Search Console 的花费、转化、CPA 和 ROAS。"
  ],
  [
    "Build, test, and manage n8n workflows and Agents",
    "通过实例 MCP 服务器与官方技能构建、测试并管理 n8n 工作流与智能体。"
  ],
  [
    "Search and access more data. Search the web",
    "搜索并获取更多网页数据：全网检索、抓取与结构化提取网页内容。"
  ],
  [
    "Transcribe meetings, interviews, podcasts and",
    "将会议、访谈、播客等音视频高精度转写为带时间轴文本与纪要。"
  ],
  [
    "Shared codebase context for Antigravity:",
    "面向 Antigravity 的共享代码库上下文：语义检索与跨文件理解。"
  ],
  [
    "See what GPTBot, ClaudeBot, PerplexityBot",
    "查看 GPTBot、ClaudeBot、PerplexityBot 等 AI 爬虫对网站的抓取与收录情况。"
  ],
  [
    "Generate 3D models from text or images with",
    "通过文生 3D / 图生 3D 快速生成带贴图的三维模型资产。"
  ],
  [
    "Interactive Deep Review manuscript and",
    "交互式学术稿件深度审阅与页边批注工具。"
  ],
  [
    "Create product images, marketing visuals,",
    "生成电商商品图、营销视觉海报与宣传素材。"
  ],
  [
    "Create images, logos, slide decks, videos,",
    "一站式生成图片、Logo、演示文稿、视频与广告设计。"
  ],
  [
    "Use files, terminal and processes on your own",
    "安全操作本机的文件、终端命令与运行中进程。"
  ],
  [
    "Design pages, components, and snippets in",
    "在 Subframe 中可视化设计页面、组件并导出代码片段。"
  ],
  [
    "Search and resolve primary legal sources",
    "检索并解析多法域原始法律法规与判例来源。"
  ],
  [
    "Antigravity CLI plugin for Sinch:",
    "Sinch 官方 CLI 插件：接入多渠道消息通信与对话 API。"
  ],
  [
    "Design, update, and publish websites with",
    "使用 Framer 设计、更新并一键发布现代响应式网站。"
  ],
  [
    "Research U.S. case law, statutes, regulations,",
    "检索美国判例法、成文法、法规与法律依据。"
  ],
  [
    "Create 3D models, worlds, materials, and",
    "生成 3D 模型、虚拟场景、PBR 材质与三维资产。"
  ],
  [
    "Bird is the communications infrastructure",
    "面向 AI 智能体的全渠道消息通信基础设施（短信/邮件/WhatsApp 等）。"
  ],
  [
    "Investigate cloud risk from your IDE:",
    "直接在 IDE 中排查云安全风险、资产漏洞与合规告警。"
  ],
  [
    "Research US case law, statutes, and",
    "检索美国判例法、成文法与监管条文（法律研究助手）。"
  ],
  [
    "Search European procurement data and",
    "检索欧洲招投标与公共采购数据并管理商机。"
  ],
  [
    "Connect to your managed Looker MCP server",
    "连接托管的 Looker MCP 服务器，查询 BI 指标与数据报表。"
  ]
];

  function translateMarketplace() {
    if ((document.documentElement.getAttribute('lang') || '').toLowerCase() !== 'zh-cn') return;
    if (!window.location.pathname.includes('/customizations')) return;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      const p = node.parentElement;
      if (!p || p.closest('style, script, noscript, code, pre, [contenteditable="true"], input, textarea')) continue;
      const raw = node.nodeValue || '';
      const trimmed = raw.trim();
      if (!trimmed || trimmed.length > 260) continue;
      if (EXACT_MAP[trimmed]) {
        const next = raw.replace(trimmed, EXACT_MAP[trimmed]);
        if (node.nodeValue !== next) node.nodeValue = next;
        continue;
      }
      for (let i = 0; i < PREFIX_MAP.length; i++) {
        if (trimmed.startsWith(PREFIX_MAP[i][0])) {
          const next = raw.replace(trimmed, PREFIX_MAP[i][1]);
          if (node.nodeValue !== next) node.nodeValue = next;
          break;
        }
      }
    }
  }

  translateMarketplace();
  window.__ag_marketplace_zh_timer = setInterval(translateMarketplace, 1500);

  if (Array.isArray(window.__ag_cleanup_fns)) {
    window.__ag_cleanup_fns.push(() => {
      if (window.__ag_marketplace_zh_timer) {
        clearInterval(window.__ag_marketplace_zh_timer);
        window.__ag_marketplace_zh_timer = null;
      }
    });
  }
})();
/* __AG_MARKETPLACE_ZH_END__ */
