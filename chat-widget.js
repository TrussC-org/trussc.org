// TrussC docs assistant — self-contained, injectable chat widget.
//
// Drop into any page with one line:
//   <script defer src="/chat-widget.js" data-api="https://api.trussc.org"></script>
//
// It injects its own CSS + DOM and is HEALTH-GATED: nothing appears unless the
// API answers GET /api?... → /health. So shipping this to the live site while the
// backend is undeployed keeps the assistant invisible — it self-enables the day
// the server comes online. Public beta: once online, the bubble shows by default
// (the old F1-only reveal is temporarily disabled).
//
// Config (in priority order):
//   <script data-api="…">         per-tag API origin
//   window.TRUSSC_CHAT_API        global override
//   (default) location.origin     same-origin (the dev server serves this file)
(function () {
  'use strict';
  if (window.__trusscChat) return;           // guard against double-injection
  window.__trusscChat = true;

  var cur = document.currentScript;
  var API = (cur && cur.dataset && cur.dataset.api) || window.TRUSSC_CHAT_API || location.origin;
  API = API.replace(/\/+$/, '');             // no trailing slash

  // --- styles (scoped under .cw- prefixes; safe to drop on any page) ----------
  var css = `
    .cw-bubble, .cw-panel, .cw-panel *, .cw-panel *::before, .cw-panel *::after { box-sizing: border-box; margin: 0; padding: 0; }
    .cw-bubble {
      position: fixed; right: 22px; bottom: 22px; z-index: 9998; display: none; align-items: center; gap: 9px;
      height: 46px; padding: 0 20px 0 16px; border-radius: 23px; cursor: pointer; border: 0;
      background: var(--color-primary,#f7cb64); color: var(--on-primary,#1a1400); font: 600 0.9rem/1 var(--font-sans,'Inter','Noto Sans JP',-apple-system,BlinkMacSystemFont,sans-serif);
      letter-spacing: 0; box-shadow: 0 6px 20px rgb(0 0 0 / 0.35);
    }
    .cw-bubble.show { display: inline-flex; }
    .cw-bubble:hover { background: var(--color-primary-light,#f9da88); }
    .cw-bubble:active { background: var(--color-primary-dark,#e0a92e); }
    .cw-bubble svg { width: 19px; height: 19px; flex: none; fill: none; stroke: var(--on-primary,#1a1400); stroke-width: 2; }

    .cw-panel {
      position: fixed; right: 22px; bottom: 22px; z-index: 9999; display: none; flex-direction: column; overflow: hidden;
      width: 546px; max-width: calc(100vw - 24px); height: 600px; max-height: calc(100vh - 44px);
      background: var(--color-bg,#182e4f); color: var(--color-text,#ebf2fa); border: 1px solid var(--ui-line,#486998); border-radius: 14px;
      font-family: var(--font-sans,'Inter','Noto Sans JP',-apple-system,BlinkMacSystemFont,sans-serif); line-height: 1.6; box-shadow: 0 16px 48px rgb(0 0 0 / 0.45);
    }
    .cw-panel.open { display: flex; }
    .cw-head { display: flex; align-items: center; gap: 10px; padding: 0 10px 0 16px; height: 50px; flex: none; border-bottom: 1px solid var(--ui-line,#486998); }
    .cw-head .cw-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--color-primary,#f7cb64); }
    .cw-head .cw-title { font: 600 0.92rem/1 var(--font-sans,'Inter','Noto Sans JP',-apple-system,BlinkMacSystemFont,sans-serif); letter-spacing: 0; text-transform: none; margin-left: 0; }
    .cw-head .cw-beta { font: 500 0.66rem/1 var(--font-mono,'JetBrains Mono','SF Mono',Consolas,monospace); letter-spacing: 0.06em; color: var(--color-text-subtle,#8099bb); border: 1px solid var(--ui-line,#486998); border-radius: 9px; padding: 3px 7px; }
    .cw-head .cw-act, .cw-head .cw-x { background: none; border: 0; cursor: pointer; color: var(--color-text-muted,#a8bbd3); border-radius: 6px; }
    .cw-head .cw-act { font: 500 0.78rem/1 var(--font-sans,'Inter','Noto Sans JP',-apple-system,BlinkMacSystemFont,sans-serif); letter-spacing: 0; text-transform: none; padding: 7px 9px; }
    .cw-head .cw-x { font: 500 1.15rem/1 var(--font-mono,'JetBrains Mono','SF Mono',Consolas,monospace); letter-spacing: 0.08em; text-transform: uppercase; padding: 6px 8px; }
    .cw-head .cw-act:hover, .cw-head .cw-x:hover { color: var(--color-text,#ebf2fa); background: var(--ui-hover,color-mix(in srgb, #182e4f 91%, #ebf2fa)); }
    .cw-head .cw-copy { margin-left: auto; }

    .cw-msgs { flex: 1; overflow-y: auto; padding: 18px 16px 14px; display: flex; flex-direction: column; gap: 14px; scrollbar-width: thin; scrollbar-color: var(--ui-line,#486998) transparent; }
    .cw-note { align-self: stretch; margin: auto 0 0; white-space: pre-line; text-align: center; color: var(--color-text-subtle,#8099bb);
      font-size: 0.72rem; line-height: 1.6; padding: 0 8px; border: 0; border-radius: 0; background: none; }
    .cw-msg { font-size: 0.92rem; line-height: 1.7; max-width: 92%; overflow-wrap: anywhere; }
    .cw-msg.user { align-self: flex-end; max-width: 82%; padding: 9px 14px; border: 0; border-radius: 16px 16px 4px 16px; background: var(--color-primary,#f7cb64); color: var(--on-primary,#1a1400); }
    .cw-msg.bot { align-self: flex-start; max-width: 100%; position: relative; padding-left: 34px; }
    .cw-msg.bot::before { content: ''; position: absolute; left: 0; top: 2px; width: 22px; height: 22px; border-radius: 50%; background: var(--ui-inset,#0f1f36); border: 1px solid var(--ui-line,#486998); }
    .cw-msg.bot::after { content: ''; position: absolute; left: 7px; top: 9px; width: 8px; height: 8px; border-radius: 50%; background: var(--color-primary,#f7cb64); }
    .cw-msg.bot a { color: var(--ui-accent-text,#f9da88); text-decoration: underline; text-underline-offset: 3px; }
    .cw-msg.bot a:hover { color: var(--color-text,#ebf2fa); }
    .cw-msg.bot code { font: 400 0.86em var(--font-mono,'JetBrains Mono','SF Mono',Consolas,monospace); color: var(--color-accent,#8fd3ff); }
    .cw-pre { position: relative; margin: 10px 0; }
    .cw-msg.bot pre { margin: 0; padding: 12px 14px; overflow-x: auto; background: var(--color-bg-code,#0e1c31); color: var(--code-text,#ebf2fa);
      border: 1px solid transparent; border-radius: 8px; font: 400 0.8rem/1.7 var(--font-mono,'JetBrains Mono','SF Mono',Consolas,monospace); }
    .cw-pre .cw-codecopy { position: absolute; top: 7px; right: 7px; opacity: 0; cursor: pointer; padding: 5px 9px; border-radius: 8px;
      background: var(--color-bg,#182e4f); color: var(--color-text-muted,#a8bbd3); border: 1px solid var(--ui-line,#486998); font: 500 0.68rem/1 var(--font-mono,'JetBrains Mono','SF Mono',Consolas,monospace); }
    .cw-pre:hover .cw-codecopy, .cw-pre .cw-codecopy:focus-visible { opacity: 1; }
    .cw-pre .cw-codecopy:hover { color: var(--color-text,#ebf2fa); background: var(--ui-hover,color-mix(in srgb, #182e4f 91%, #ebf2fa)); }
    .cw-msg.bot .code-keyword { color: var(--code-kw,#f9da88); }
    .cw-msg.bot .code-function { color: var(--code-fn,#8fd3ff); }
    .cw-msg.bot .code-number { color: var(--code-num,#ffb38a); }
    .cw-msg.bot .code-string { color: var(--code-str,#8fe0b0); }
    .cw-msg.bot .code-comment { color: var(--code-com,#8099bb); }
    .cw-msg.bot .code-preprocessor { color: var(--code-pre,#d6b4ff); }

    .cw-msg .cw-research { margin-bottom: 10px; padding-left: 10px; border-left: 1px solid var(--ui-line,#486998); }
    .cw-msg .cw-research .cw-rs-msg { color: var(--color-text-muted,#a8bbd3); }
    .cw-msg .cw-research .cw-rs-status { margin-top: 2px; font: 400 0.74rem/1.6 var(--font-mono,'JetBrains Mono','SF Mono',Consolas,monospace); color: var(--color-text-subtle,#8099bb); }
    .cw-msg .cw-reflinks { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--ui-line,#486998); font-size: 0.8rem; color: var(--color-text-muted,#a8bbd3); }
    .cw-msg .cw-sources { margin-top: 8px; font: 400 0.72rem/1.7 var(--font-mono,'JetBrains Mono','SF Mono',Consolas,monospace); color: var(--color-text-subtle,#8099bb); }
    .cw-msg .cw-sources summary { cursor: pointer; user-select: none; letter-spacing: 0.08em; text-transform: uppercase; }
    .cw-msg .cw-sources summary:hover { color: var(--color-text,#ebf2fa); }
    .cw-msg .cw-sources .cw-src { padding: 3px 0; border-top: 1px solid var(--ui-line,#486998); }
    .cw-msg .cw-sources .cw-src:first-of-type { margin-top: 6px; }
    .cw-msg .cw-sources .cw-tag { color: var(--color-accent,#8fd3ff); }

    .cw-hello { margin: 6px 0 0 34px; }
    .cw-hello p { font-size: 0.82rem; color: var(--color-text-muted,#a8bbd3); margin-bottom: 8px; }
    .cw-chips { display: flex; flex-wrap: wrap; gap: 8px; }
    .cw-chip { cursor: pointer; padding: 8px 13px; border-radius: 16px; background: none; color: var(--color-text,#ebf2fa);
      border: 1px solid var(--ui-line,#486998); font: 400 0.84rem/1.3 var(--font-sans,'Inter','Noto Sans JP',-apple-system,BlinkMacSystemFont,sans-serif); text-align: left; }
    .cw-chip:hover { border-color: var(--color-primary,#f7cb64); color: var(--ui-accent-text,#f9da88); }
    .cw-inp { display: flex; align-items: flex-end; gap: 8px; padding: 12px; flex: none; border-top: 0; }
    .cw-inp textarea { flex: 1; min-width: 0; resize: none; height: 44px; max-height: 110px; overflow-y: hidden; padding: 11px 16px; outline: none; border-radius: 22px;
      background: var(--ui-inset,#0f1f36); color: var(--color-text,#ebf2fa); border: 1px solid var(--ui-line,#486998); font: 400 0.92rem/1.5 var(--font-sans,'Inter','Noto Sans JP',-apple-system,BlinkMacSystemFont,sans-serif); }
    .cw-inp textarea::placeholder { color: var(--color-text-subtle,#8099bb); }
    .cw-inp textarea:focus { border-color: var(--color-primary,#f7cb64); }
    /* iOS Safari zooms into focused fields under 16px; touch screens only. */
    @media (pointer: coarse) { .cw-inp textarea { font-size: 16px; } }
    .cw-inp button { width: 44px; height: 44px; flex: none; padding: 0; border: 0; border-radius: 50%; display: grid; place-items: center; cursor: pointer;
      background: var(--color-primary,#f7cb64); color: var(--on-primary,#1a1400); font: 500 0.82rem/1 var(--font-mono,'JetBrains Mono','SF Mono',Consolas,monospace); }
    .cw-inp button svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
    .cw-inp button:hover { background: var(--color-primary-light,#f9da88); }
    .cw-inp button:disabled { opacity: 0.7; cursor: default; }
    .cw-blink::after { content: ''; display: inline-block; width: 0.5em; height: 1em; margin-left: 2px; vertical-align: -0.15em;
      background: var(--ui-accent-text,#f9da88); animation: cw-blink 1s step-end infinite; }
    @keyframes cw-blink { 50% { opacity: 0; } }

    /* Mobile: full-screen overlay with room for the keyboard. */
    @media (max-width: 480px) {
      .cw-panel { inset: 0; width: auto; height: auto; max-width: none; max-height: none; border: 0; border-radius: 0; box-shadow: none; }
      .cw-bubble { right: 16px; bottom: 16px; width: 46px; padding: 0; justify-content: center; }
      .cw-bubble .cw-label { display: none; }
    }
  `;
  var style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  // --- DOM --------------------------------------------------------------------
  var root = document.createElement('div');
  root.innerHTML = `
    <button class="cw-bubble" aria-label="Open Docs AI">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg><span class="cw-label">Docs AI</span>
    </button>
    <div class="cw-panel">
      <div class="cw-head">
        <span class="cw-dot"></span>
        <div class="cw-title">TrussC Guide</div>
        <span class="cw-beta">beta</span>
        <button class="cw-act cw-copy" aria-label="Copy conversation" title="Copy conversation">copy</button>
        <button class="cw-act cw-clear" aria-label="Clear conversation" title="Clear conversation">clear</button>
        <button class="cw-x" aria-label="Close">×</button>
      </div>
      <div class="cw-msgs"></div>
      <div class="cw-inp">
        <textarea class="cw-q" placeholder="Ask me anything…" rows="1"></textarea>
        <button class="cw-send" aria-label="Send"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  var bubble = root.querySelector('.cw-bubble');
  var panel = root.querySelector('.cw-panel');
  var msgs = root.querySelector('.cw-msgs');
  var qEl = root.querySelector('.cw-q');
  var sendBtn = root.querySelector('.cw-send');

  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  var online = false, busy = false;

  // Localized strings. The page locale comes from <html lang> (en/ja/ko on
  // trussc.org). The greeting sets expectations: a reference/examples guide that
  // points you to the right API — not an all-purpose assistant.
  var LANG = (function () {
    var l = (document.documentElement.lang || '').slice(0, 2).toLowerCase();
    return l === 'ja' || l === 'ko' ? l : 'en';
  })();
  var I18N = {
    en: {
      greeting: 'Hi! Got a question about TrussC?',
      placeholder: 'Ask me anything…',
      suggestions: 'Try one of these:',
      chips: ['How do I draw a curve?', 'Any shader examples?', "I'm coming from openFrameworks"],
      more: 'See also: ',
      sources: 'sources',
      research: function (q) { return 'Searching again for \u201C' + q + '\u201D\u2026'; },
      privacy: 'Questions and answers are kept for 6 months to improve the docs.\nYour IP address itself is never stored, only a value derived from it.',
    },
    ja: {
      greeting: '質問ある？',
      placeholder: 'なんでも聞いて',
      suggestions: 'たとえばこんな質問:',
      chips: ['曲線の書き方は？', 'シェーダのサンプルある？', 'openFrameworks から来たよ'],
      more: '詳しくは: ',
      sources: '出典',
      research: function (q) { return '\u300C' + q + '\u300Dで再検索中\u2026'; },
      privacy: '質問と回答は改善のため6か月保存するよ\nIPアドレスそのものは保存しないで、そこから作った値だけ残すよ',
    },
    ko: {
      greeting: '질문 있어?',
      placeholder: '뭐든 물어봐',
      suggestions: '이런 질문 어때?',
      chips: ['곡선은 어떻게 그려?', '셰이더 예제 있어?', 'openFrameworks에서 왔어'],
      more: '자세히: ',
      sources: '출처',
      research: function (q) { return '"' + q + '"(으)로 다시 검색 중\u2026'; },
      privacy: '질문과 답변은 개선을 위해 6개월 동안 보관해\nIP 주소 자체는 저장하지 않고, 그걸로 만든 값만 남겨',
    },
  };
  var STR = I18N[LANG];
  var GREETING = STR.greeting;
  qEl.placeholder = STR.placeholder;

  // Conversation history. Persisted to localStorage so closing the tab doesn't lose
  // the chat — restored (text only; ephemeral links/sources footers are not
  // re-rendered) when the panel reopens. Deliberately lightweight: a single thread,
  // capped to the last 40 turns, dropped after 24h of inactivity. No history list —
  // it's a convenience, fine to lose.
  var STORE_KEY = 'trussc-chat-v2';
  var TTL_MS = 24 * 60 * 60 * 1000;
  function newId() {
    return (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
      : 'c-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }
  function loadStore() {
    try {
      var o = JSON.parse(localStorage.getItem(STORE_KEY));
      if (!o || !Array.isArray(o.c) || (Date.now() - o.ts) > TTL_MS) { localStorage.removeItem(STORE_KEY); return null; }
      return o;
    } catch (e) { return null; }
  }
  function saveConvo() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ ts: Date.now(), id: convId, c: convo.slice(-40), p: pinned.slice(0, 20) })); } catch (e) {}
  }
  var _store = loadStore();
  var convo = _store ? _store.c : [];     // history sent back each turn for follow-up chains
  var convId = (_store && _store.id) || newId();   // stable per conversation → groups stat rows into threads
  // LLM-curated "important" chunk ids, recent-first. Sent back each turn so earlier
  // context survives pronoun follow-ups; the server takes the top few and the model
  // re-curates, so stale ids naturally fall off the end.
  var pinned = (_store && Array.isArray(_store.p)) ? _store.p : [];

  // Panel state across same-tab page loads (e.g. a reference link in an answer):
  // saved on pagehide, so the panel reopens at the same scroll position on the next page.
  var NAV_KEY = 'trussc-chat-nav';
  var navState = null;
  try { navState = JSON.parse(sessionStorage.getItem(NAV_KEY)); sessionStorage.removeItem(NAV_KEY); } catch (e) {}
  window.addEventListener('pagehide', function () {
    try { sessionStorage.setItem(NAV_KEY, JSON.stringify({ open: panel.classList.contains('open'), scroll: msgs.scrollTop })); } catch (e) {}
  });

  // Health gate: only reveal on F1 if the server answers.
  fetch(API + '/health').then(function (r) { return r.json(); })
    .then(function (j) {
      online = !!j.ok;
      if (!online) return;
      bubble.classList.add('show');
      if (navState && navState.open) openPanel(true);
    })
    .catch(function () { online = false; });

  // `restoring`: reopened by the page itself, so it leaves the page's focus alone.
  function openPanel(restoring) {
    if (!online) return;
    bubble.classList.remove('show');
    panel.classList.add('open');
    if (restoring !== true) qEl.focus();
    if (msgs.children.length) return;          // already populated this session
    if (convo.length) {
      // restore a prior conversation across tab closes (text bubbles only)
      for (var i = 0; i < convo.length; i++) {
        if (convo[i].role === 'user') addUser(convo[i].content);
        else { var rb = addBot(convo[i].content); var rbl = rb.el.querySelector('.cw-blink'); if (rbl) rbl.classList.remove('cw-blink'); }
      }
      if (navState && typeof navState.scroll === 'number') msgs.scrollTop = navState.scroll;
      navState = null;
    } else {
      var b = addBot(GREETING);
      var blink = b.el.querySelector('.cw-blink'); if (blink) blink.classList.remove('cw-blink');
      showWelcome();
    }
  }
  function closePanel() { panel.classList.remove('open'); if (online) bubble.classList.add('show'); }
  function clearConvo() {
    convo = [];
    pinned = [];
    convId = newId();   // a fresh thread
    try { localStorage.removeItem(STORE_KEY); } catch (e) {}
    hideNote();
    msgs.innerHTML = '';
    var b = addBot(GREETING); var bl = b.el.querySelector('.cw-blink'); if (bl) bl.classList.remove('cw-blink');
    showWelcome();
    qEl.focus();
  }
  function copyText(text, btn) {
    var done = function () { var o = btn.textContent; btn.textContent = 'copied'; setTimeout(function () { btn.textContent = o; }, 1200); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () {});
    else { var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) {} document.body.removeChild(ta); }
  }
  function copyConvo(btn) {
    if (!convo.length) return;
    copyText(convo.map(function (t) { return (t.role === 'user' ? 'You: ' : 'TrussC: ') + t.content; }).join('\n\n'), btn);
  }

  // Public beta: the bubble shows by default once the backend is online (see the
  // health gate above). The old F1-only reveal is temporarily disabled.
  bubble.addEventListener('click', openPanel);
  root.querySelector('.cw-x').addEventListener('click', closePanel);
  root.querySelector('.cw-clear').addEventListener('click', clearConvo);
  root.querySelector('.cw-copy').addEventListener('click', function (e) { copyConvo(e.currentTarget); });
  // Per-code-block copy (event delegation — bubbles survive innerHTML rebuilds during streaming).
  msgs.addEventListener('click', function (e) {
    // Site links: same tab while the page stays visible (the panel follows via pagehide),
    // a new tab while the panel covers it.
    var a = e.target && e.target.closest ? e.target.closest('a[data-cw-site]') : null;
    if (a) {
      if (panelCovers()) { a.target = '_blank'; a.rel = 'noopener'; }
      else { a.removeAttribute('target'); a.removeAttribute('rel'); }
      return;
    }
    var chip = e.target && e.target.closest ? e.target.closest('.cw-chip') : null;
    if (chip) { qEl.value = chip.textContent; send(); return; }
    var btn = e.target && e.target.closest ? e.target.closest('.cw-codecopy') : null;
    if (!btn) return;
    var pre = btn.parentNode.querySelector('pre');
    if (pre) copyText(pre.textContent, btn);
  });

  // Light C++ coloring: escape first, then wrap recognized tokens only.
  var KW = 'void int unsigned float double bool char const auto for while if else return struct class enum public private override static using namespace new delete true false nullptr this break continue'.split(' ');
  function paint(src) {
    return esc(src).replace(/(\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*")|(&\w+;)|(^[ \t]*#\w+)|\b(\d[\d.]*f?)\b|\b([A-Za-z_]\w*)(?=\()|\b([A-Za-z_]\w*)\b/gm,
      function (m, com, str, entity, pre, num, fn) {
        var kind = entity ? '' : com ? 'comment' : str ? 'string' : pre ? 'preprocessor' : num ? 'number' : KW.indexOf(m) !== -1 ? 'keyword' : fn ? 'function' : '';
        return kind ? '<span class="code-' + kind + '">' + m + '</span>' : m;
      });
  }

  // Other sites always open in a new tab. Site pages are marked and decided on click.
  function link(href, label) {
    var same = false;
    try { same = new URL(href, location.href).origin === location.origin; } catch (e) {}
    return '<a href="' + href + '"' + (same ? ' data-cw-site' : ' target="_blank" rel="noopener"') + '>' + label + '</a>';
  }
  // The panel "covers" the page when less than this much page is visible to its left
  // (always true for the full-screen phone layout).
  var MIN_VISIBLE_PAGE = 360;
  function panelCovers() { return panel.getBoundingClientRect().left < MIN_VISIBLE_PAGE; }

  // --- rendering: escape, then ```code``` → <pre>, links, inline `code`, <br> --
  function render(text) {
    var parts = String(text).split(/```/);
    return parts.map(function (p, i) {
      // Newlines next to a code block would become <br>s on top of its margin.
      if (!(i % 2)) {
        if (i > 0) p = p.replace(/^\n+/, '');
        if (i < parts.length - 1) p = p.replace(/\n+$/, '');
      }
      return i % 2
        ? '<div class="cw-pre"><button class="cw-codecopy" type="button">copy</button><pre>' + paint(p.replace(/^[a-zA-Z]*\n/, '').replace(/\n$/, '')) + '</pre></div>'
        : esc(p)
            .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]+)\)/g, function (m, label, href) { return link(href, label); })
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/\n/g, '<br>');
    }).join('');
  }
  function addUser(text) {
    var el = document.createElement('div'); el.className = 'cw-msg user'; el.textContent = text;
    msgs.appendChild(el); msgs.scrollTop = msgs.scrollHeight;
  }
  function addBot(text) {
    text = text || '';
    var el = document.createElement('div'); el.className = 'cw-msg bot';
    el.innerHTML = render(text) + '<span class="cw-blink"></span>';
    msgs.appendChild(el); msgs.scrollTop = msgs.scrollHeight;
    return { el: el, buf: text };
  }
  // Privacy notice, centered in the empty area before a conversation starts;
  // removed once the user sends their first message.
  var noteEl = null;
  function showWelcome() {
    var hello = document.createElement('div'); hello.className = 'cw-hello';
    var label = document.createElement('p'); label.textContent = STR.suggestions;
    var chips = document.createElement('div'); chips.className = 'cw-chips';
    STR.chips.forEach(function (text) {
      var chip = document.createElement('button'); chip.className = 'cw-chip'; chip.type = 'button'; chip.textContent = text;
      chips.appendChild(chip);
    });
    hello.appendChild(label); hello.appendChild(chips); msgs.appendChild(hello);
    showNote();
  }
  function showNote() {
    if (noteEl) return;
    noteEl = document.createElement('div'); noteEl.className = 'cw-note'; noteEl.textContent = STR.privacy;
    msgs.appendChild(noteEl);
  }
  function hideNote() { if (noteEl) { noteEl.remove(); noteEl = null; } }

  // Re-search rounds (SSE `research` {round, message, queries}): the model's short
  // filler message plus one status line per round, shown above the streamed answer.
  // Both come from the model, so only plain strings are kept, length-capped and
  // escaped when the event arrives; the rendered block is cached.
  // Bound (security): the server allows at most 10 rounds of a 300-char message and 3 queries of 200 chars; a stream sending more is cut to these sizes. Overflow is cut for display and not counted.
  var KNOWN_EVENTS = ['token', 'replace', 'sources', 'links', 'done', 'error', 'research'];
  var RS_ROUNDS = 10, RS_MSG = 300, RS_QUERIES = 3, RS_QUERY = 200;
  function researchRound(p) {
    if (!p || typeof p !== 'object') return null;
    var msg = typeof p.message === 'string' ? p.message.slice(0, RS_MSG) : '';
    var qs = [];
    if (Array.isArray(p.queries)) {
      for (var i = 0; i < p.queries.length && qs.length < RS_QUERIES; i++) {
        if (typeof p.queries[i] === 'string' && p.queries[i]) qs.push(p.queries[i].slice(0, RS_QUERY));
      }
    }
    if (!msg && !qs.length) return null;
    return (msg ? '<div class="cw-rs-msg">' + esc(msg) + '</div>' : '') +
      (qs.length ? '<div class="cw-rs-status">› ' + esc(STR.research(qs.join(' / '))) + '</div>' : '');
  }
  function researchHtml(parts) {
    return parts.length ? '<div class="cw-research">' + parts.join('') + '</div>' : '';
  }

  async function send() {
    var q = qEl.value.trim();
    if (!q || busy || !online) return;
    busy = true; sendBtn.disabled = true; qEl.disabled = true;
    // Whatever the server sends, the controls come back in `finally`.
    try {
      hideNote();
      var hello = msgs.querySelector('.cw-hello'); if (hello) hello.remove();
      qEl.value = ''; qEl.style.height = '44px';   // clear input + collapse back to one row
      addUser(q);
      var bot = addBot('');
      var srcs = null, links = null, rounds = [], rsHtml = '';
      // What the user is currently viewing (reference deep-link hash) → page context.
      var hash = (location.hash || '').slice(1);
      var page = /^(function|type|enum|macro|constant):.+/.test(hash) ? hash : null;
      try {
        var r = await fetch(API + '/chat', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ question: q, history: convo, convId: convId, page: page, pinned: pinned }),
        });
        var reader = r.body.getReader(); var dec = new TextDecoder(); var buf = '';
        for (;;) {
          var chunk = await reader.read(); if (chunk.done) break;
          buf += dec.decode(chunk.value, { stream: true });
          var sep;
          while ((sep = buf.indexOf('\n\n')) !== -1) {
            var block = buf.slice(0, sep); buf = buf.slice(sep + 2);
            var ev = (/event: (.+)/.exec(block) || [])[1];
            var data = (/data: ([\s\S]+)/.exec(block) || [])[1];
            if (!ev || data === undefined) continue;
            // Only the events the widget uses are decoded; others (e.g. `debug`) are
            // for tools and are skipped without parsing their data.
            if (KNOWN_EVENTS.indexOf(ev) < 0) continue;
            var payload = JSON.parse(data);
            if ((ev === 'token' || ev === 'replace' || ev === 'error') && typeof payload !== 'string') continue;
            if (ev === 'token') { bot.buf += payload; bot.el.innerHTML = rsHtml + render(bot.buf) + '<span class="cw-blink"></span>'; msgs.scrollTop = msgs.scrollHeight; }
            else if (ev === 'replace') { bot.buf = payload; bot.el.innerHTML = rsHtml + render(bot.buf) + '<span class="cw-blink"></span>'; msgs.scrollTop = msgs.scrollHeight; }
            else if (ev === 'research') {
              // Input stays disabled (busy) through every round until done/error.
              var part = rounds.length < RS_ROUNDS ? researchRound(payload) : null;
              if (part) { rounds.push(part); rsHtml = researchHtml(rounds); }
              bot.el.innerHTML = rsHtml + render(bot.buf) + '<span class="cw-blink"></span>'; msgs.scrollTop = msgs.scrollHeight;
            }
            else if (ev === 'sources') { srcs = Array.isArray(payload) ? payload : null; }
            else if (ev === 'links') { links = Array.isArray(payload) ? payload : null; }
            else if (ev === 'done') {
              // Fold this turn's curated ids onto the front of the ledger (recent-first,
              // deduped). The model re-picks each turn, so unused ids drift off the tail.
              if (payload && payload.usedIds && payload.usedIds.length) {
                var merged = payload.usedIds.concat(pinned), seen = {}, dedup = [];
                for (var pi = 0; pi < merged.length; pi++) { if (!seen[merged[pi]]) { seen[merged[pi]] = 1; dedup.push(merged[pi]); } }
                pinned = dedup.slice(0, 20);
              }
            }
            else if (ev === 'error') { bot.buf += '\n\n[error: ' + payload + ']'; }
          }
        }
      } catch (e) {
        bot.buf += '\n\n[connection error]';
      }
      // finalize: drop the cursor; append "詳しくは" links + the sources disclosure.
      try {
        // Save first: the answer text is kept even if the footer data is malformed.
        convo.push({ role: 'user', content: q }, { role: 'assistant', content: bot.buf });
        saveConvo();   // survive tab close
        var html = rsHtml + render(bot.buf);
        if (links && links.length) {
          html += '<div class="cw-reflinks">' + STR.more +
            links.filter(function (l) { return l && typeof l === 'object'; }).map(function (l) { return link(esc(l.url), esc(l.label)); }).join(' · ') +
            '</div>';
        }
        if (srcs && srcs.length) {
          html += '<details class="cw-sources"><summary>' + STR.sources + ' (' + srcs.length + ')</summary>' +
            srcs.map(function (s) {
              if (!s || typeof s !== 'object') return '';
              var t = s.link ? link(esc(s.link), esc(s.title)) : esc(s.title);
              var sc = typeof s.score === 'number' && isFinite(s.score) ? ' · ' + s.score.toFixed(2) : '';
              return '<div class="cw-src"><span class="cw-tag">[' + esc(s.source) + ']</span> ' + t + sc + '</div>';
            }).join('') +
            '</details>';
        }
        bot.el.innerHTML = html;
      } catch (e) {
        bot.el.textContent = bot.buf + '\n\n[display error]';
      }
    } finally {
      busy = false; sendBtn.disabled = false; qEl.disabled = false; qEl.focus();
    }
  }

  sendBtn.addEventListener('click', send);
  // Enter inserts a newline; Cmd+Enter (Mac) or Ctrl+Enter sends.
  // Ignore Enter while the IME is composing (Japanese/Korean confirm key).
  sendBtn.title = (/Mac|iPhone|iPad/.test(navigator.userAgent) ? '\u2318' : 'Ctrl') + '+Enter';
  qEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); send(); }
  });
  qEl.addEventListener('input', function (e) {
    e.target.style.height = '44px';
    e.target.style.height = Math.min(110, e.target.scrollHeight) + 'px';
    // Show a scrollbar only once the text outgrows the max height.
    e.target.style.overflowY = e.target.scrollHeight > 110 ? 'auto' : 'hidden';
  });
})();
