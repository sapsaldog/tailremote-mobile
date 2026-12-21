/*
 * TailRemote Android — вкладка настроек.
 * Инжектируется в страницу веб-просмотрщика TailRemote после загрузки.
 * Добавляет угловую кнопку (правый верхний угол) и полноэкранную вкладку настроек:
 * сервер, сохранённые серверы, сеанс (поток и дисплеи встроены прямо в меню),
 * настройки приложения, статус, диагностика.
 */
(function () {
  'use strict';

  var ROOT_ID = 'trSettingsRoot';
  if (window.__trSettingsInstalled || document.getElementById(ROOT_ID)) return;
  window.__trSettingsInstalled = true;

  var A = window.Android || null;

  function call(method) {
    if (!A || typeof A[method] !== 'function') return;
    var args = Array.prototype.slice.call(arguments, 1);
    try { A[method].apply(A, args); } catch (e) { /* мост недоступен */ }
  }

  function readSettings() {
    try {
      if (A && typeof A.getSettingsJson === 'function') return JSON.parse(A.getSettingsJson());
    } catch (e) { /* ignore */ }
    return {};
  }

  // ---------------------------------------------------------------- стили

  var CSS = [
    '#trSettingsRoot{position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483646;background:rgba(9,9,12,.97);-webkit-backdrop-filter:blur(18px) saturate(130%);backdrop-filter:blur(18px) saturate(130%);color:var(--ink,#f4f4f5);font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;display:none;flex-direction:column;animation:trIn .18s cubic-bezier(.22,1,.36,1)}',
    '#trSettingsRoot.trOpen{display:flex}',
    '@keyframes trIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}',
    /* Сброс отступов только для собственных элементов: содержимое встроенных
       панелей просмотрщика (.trPanelHost) сохраняет свои стили из style.css. */
    '#trSettingsRoot *:not(.trPanelHost):not(.trPanelHost *){box-sizing:border-box;margin:0}',
    '#trHead{display:flex;align-items:center;gap:10px;padding:calc(max(12px,env(safe-area-inset-top)) + 10px) 16px 12px;border-bottom:1px solid rgba(255,255,255,.08);flex:none}',
    '#trHead h1{font-size:18px;font-weight:600;flex:1}',
    '.trIconBtn{width:38px;height:38px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:var(--ink,#f4f4f5);font-size:16px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;flex:none;font-family:inherit;-webkit-tap-highlight-color:transparent}',
    '.trIconBtn:active{background:rgba(255,255,255,.14)}',
    '#trBody{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:14px 16px calc(max(20px,env(safe-area-inset-bottom)) + 28px);width:100%;max-width:600px;margin:0 auto}',
    '.trSec{background:rgba(20,20,24,.72);border:1px solid rgba(255,255,255,.09);border-radius:16px;padding:14px;margin-bottom:14px;box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}',
    '.trSec>h2{font-size:11px;font-weight:600;letter-spacing:.07em;text-transform:uppercase;color:var(--faint,#a1a1aa);margin-bottom:10px}',
    '.trRow{display:flex;align-items:center;gap:12px;padding:8px 0}',
    '.trRow>.trLabel{flex:1;font-size:14px;min-width:0}',
    '.trSub{font-size:12px;color:var(--faint,#a1a1aa);margin-top:4px;line-height:1.45;word-break:break-word}',
    '.trBtn{border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:var(--ink,#f4f4f5);border-radius:12px;padding:10px 14px;font-size:14px;font-weight:500;cursor:pointer;font-family:inherit;transition:background .15s,border-color .15s;-webkit-tap-highlight-color:transparent}',
    '.trBtn:active{background:rgba(255,255,255,.14)}',
    '.trBtnBlock{display:block;width:100%;text-align:left;margin-bottom:8px}',
    '.trBtnPrimary{background:#3b82f6;border-color:#3b82f6;color:#fff}',
    '.trBtnPrimary:active{background:#2563eb}',
    '.trInput{display:block;width:100%;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.14);border-radius:12px;color:var(--ink,#f4f4f5);padding:11px 12px;font-size:14px;font-family:inherit;outline:none;margin:8px 0}',
    '.trInput:focus{border-color:#3b82f6}',
    '.trServerItem{display:flex;align-items:center;gap:6px;padding:8px 10px;border:1px solid rgba(255,255,255,.09);border-radius:12px;margin-bottom:6px;background:rgba(255,255,255,.03)}',
    '.trServerItem .trName{flex:1;text-align:left;background:none;border:none;color:var(--ink,#f4f4f5);font-size:13px;font-family:inherit;cursor:pointer;padding:2px 0;word-break:break-all;min-width:0}',
    '.trServerItem .trName small{display:block;color:var(--faint,#a1a1aa);font-size:11px;margin-top:1px}',
    '.trServerItem .trDel{width:32px;height:32px;flex:none;border-radius:999px;border:1px solid rgba(248,113,113,.25);background:rgba(248,113,113,.08);color:#fca5a5;font-size:14px;cursor:pointer;line-height:1}',
    /* Переключатель: отдельный класс для подписи, чтобы .trRow>.trLabel
       не растягивал сам переключатель. */
    '.trSwitch{position:relative;flex:0 0 auto;width:48px;height:28px;cursor:pointer;display:inline-block}',
    '.trSwitch input{position:absolute;opacity:0;width:0;height:0;margin:0;pointer-events:none}',
    '.trSwitch i{position:absolute;top:0;left:0;right:0;bottom:0;background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.22);border-radius:999px;transition:background .18s,border-color .18s;pointer-events:none}',
    '.trSwitch i::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:999px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.4);transition:transform .18s,background .18s}',
    '.trSwitch input:checked+i{background:#3b82f6;border-color:#3b82f6}',
    '.trSwitch input:checked+i::after{transform:translateX(20px)}',
    '.trSwitch input:disabled+i{opacity:.5}',
    /* Раскрывающиеся секции (по умолчанию развёрнуты) */
    '.trFold{padding:0;overflow:hidden}',
    '.trFold>summary{list-style:none;display:flex;align-items:center;gap:8px;padding:14px;cursor:pointer;font-size:14px;font-weight:600;color:var(--ink,#f4f4f5);-webkit-tap-highlight-color:transparent;user-select:none}',
    '.trFold>summary::-webkit-details-marker{display:none}',
    '.trFold>summary .trFoldTitle{flex:1;min-width:0}',
    '.trFold>summary .trChev{flex:none;display:flex;align-items:center;justify-content:center;color:var(--faint,#a1a1aa);transition:transform .18s}',
    '.trFold[open]>summary .trChev{transform:rotate(180deg)}',
    '.trFoldBody{padding:0 14px 12px;border-top:1px solid rgba(255,255,255,.07)}',
    /* Контейнер для перенесённых узлов родных панелей просмотрщика:
       переменные те же, что у dialog в style.css просмотрщика. */
    '.trPanelHost{--ink:#f4f4f5;--faint:#a1a1aa;--line:rgba(255,255,255,.12);--accent:#60a5fa;--accent-soft:rgba(59,130,246,.22);--accent-ink:#93c5fd;color-scheme:dark;color:var(--ink);font-size:14px;line-height:1.45;padding-top:12px;min-height:24px}',
    '.trPanelHost .sub{margin:8px 0 4px;font-size:12.5px;color:var(--faint);line-height:1.45}',
    '.trPanelHost select{max-width:64%}',
    '.trPanelHost a{color:var(--accent);text-decoration:none}',
    '.trPanelHost a:hover{text-decoration:underline}',
    '.trPanelHost details{margin:12px 0 4px;padding-top:10px;border-top:1px solid var(--line)}',
    '.trPanelHost details summary{font-size:13px;font-weight:600;color:var(--faint);padding:2px 0}',
    '.trPanelHost .field{padding:8px 0;gap:10px}',
    '.trPanelHost .field>span{font-size:13.5px;color:rgba(244,244,245,.92)}',
    '.trPanelHost :where(button,select){background-color:rgba(255,255,255,.08);border-color:rgba(255,255,255,.12);color:#f4f4f5}',
    '.trPanelHost :where(button,select):hover:not(:disabled){background-color:rgba(255,255,255,.14);border-color:rgba(255,255,255,.22)}',
    '.trPanelHost :where(button){min-height:38px}',
    '.trPanelHost input[type=number],.trPanelHost input[type=text],.trPanelHost select{background-color:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:9px;color:#f4f4f5;padding:8px 10px;font-size:14px;outline:none;min-height:38px}',
    '.trPanelHost input[type=number]{width:96px;text-align:right}',
    '.trPanelHost input[type=number]:focus,.trPanelHost select:focus{border-color:var(--accent)}',
    '.trPanelHost .trNote{font-size:12px;color:#fbbf24;margin:4px 0 0;line-height:1.45}',
    '.trPanelHost .trPlaceholder{font-size:12.5px;color:var(--faint);padding:4px 0}',
    '.trCorner{position:fixed;z-index:2147483600;width:44px;height:44px;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:rgba(18,18,22,.62);-webkit-backdrop-filter:blur(12px) saturate(140%);backdrop-filter:blur(12px) saturate(140%);color:#f4f4f5;box-shadow:0 8px 32px rgba(0,0,0,.36),inset 0 1px 0 rgba(255,255,255,.14);display:flex;align-items:center;justify-content:center;cursor:pointer;opacity:.6;transition:opacity .2s;-webkit-tap-highlight-color:transparent;padding:0;top:max(12px,env(safe-area-inset-top));right:max(12px,env(safe-area-inset-right))}',
    '.trCorner:active,.trCorner.trVisible{opacity:1}',
    '.trCorner svg{width:22px;height:22px;fill:currentColor;pointer-events:none}',
    '.trQrBtn{flex:none;width:46px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:var(--ink,#f4f4f5);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;-webkit-tap-highlight-color:transparent}',
    '.trQrBtn:active{background:rgba(255,255,255,.14)}',
    '.trQrBtn svg{width:22px;height:22px;pointer-events:none}',
    '#toolbar,#revealBar{display:none!important}',
    'dialog#panel{display:none!important}'
  ].join('\n');

  var GEAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/></svg>';

  var QR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" fill="currentColor" d="M2,2h8v8H2V2z M4,4v4h4V4z M14,2h8v8h-8V2z M16,4v4h4V4z M2,14h8v8H2v-8z M4,16v4h4v-4H4z M11,3h2v2h-2z M11,7h2v2h-2z M3,11h2v2H3z M7,11h2v2H7z M11,11h2v2h-2z M13,13h2.5v2.5H13z M17.5,13H20v2.5h-2.5z M13,17.5h2.5V20H13z M17.5,17.5H20V20h-2.5z M22,14h1v3h-1z M14,22h6v1h-6z"/></svg>';

  var CHEV_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

  // ---------------------------------------------------------------- хелперы

  function el(tag, attrs) {
    var n = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
        var v = attrs[k];
        if (k === 'class') n.className = v;
        else if (k === 'text') n.textContent = v;
        else if (k.indexOf('on') === 0 && typeof v === 'function') n.addEventListener(k.slice(2), v);
        else if (v !== null && v !== undefined) n.setAttribute(k, String(v));
      }
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c) n.appendChild(c);
    }
    return n;
  }

  function ensureStyles() {
    if (document.getElementById('trCss')) return;
    var s = document.createElement('style');
    s.id = 'trCss';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  function toggleRow(labelText, checked, onChange) {
    var row = el('div', { class: 'trRow' });
    var sw = el('label', { class: 'trSwitch' });
    var inp = el('input', { type: 'checkbox' });
    inp.checked = !!checked;
    inp.addEventListener('change', function () { onChange(inp.checked, inp); });
    sw.appendChild(inp);
    sw.appendChild(el('i'));
    row.appendChild(el('label', { class: 'trLabel', text: labelText }));
    row.appendChild(sw);
    return { row: row, input: inp };
  }

  function visible(node) {
    if (!node) return false;
    if (node.hidden) return false;
    var cs = window.getComputedStyle(node);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  }

  function attrOn(id, name) {
    var n = document.getElementById(id);
    return !!(n && n.getAttribute(name) === 'true');
  }

  // ---------------------------------------------------------------- перевод панелей просмотрщика

  // В веб-просмотрщике нет русской локали — переводим известные подписи
  // встроенных панелей «Поток и изображение» и «Дисплеи и разрешение».
  var TR_TEXT = {
    'FPS': 'Частота кадров (FPS)',
    'Bitrate (Mbps)': 'Битрейт (Мбит/с)',
    'Auto': 'Авто',
    'Applied immediately. Leave bitrate empty for the automatic limit.': 'Применяется сразу. Оставьте битрейт пустым — ограничение подберётся автоматически.',
    'Stats HUD': 'Статистика поверх видео',
    'Off': 'Выкл.',
    'On': 'Вкл.',
    'Send Ctrl+Alt+Del': 'Отправить Ctrl+Alt+Del',
    'Advanced & diagnostics': 'Дополнительно и диагностика',
    'Codec': 'Кодек',
    'Automatic': 'Автоматически',
    'Host Encoder': 'Кодировщик хоста',
    'Browser Decoder': 'Декодер браузера',
    'Connection': 'Соединение',
    'Waiting for media…': 'Ожидание данных…',
    'Waiting for encoder…': 'Ожидание кодировщика…',
    'Waiting for network…': 'Ожидание сети…',
    'Copy AI fix prompt': 'Скопировать запрос для ИИ',
    'Copied': 'Скопировано',
    'Swap Ctrl / Cmd': 'Поменять местами Ctrl и Cmd',
    'Mode': 'Режим',
    'Maxxing': 'Максимум',
    'Data Saver': 'Экономия трафика',
    'Sharp image with best smoothness when possible. Data Saver uses less bandwidth.': 'Чёткая картинка и максимальная плавность, когда это возможно. Экономия трафика расходует меньше полосы пропускания.',
    'Offline devices on this LAN': 'Выключенные устройства в этой локальной сети',
    'Offline': 'Не в сети',
    'Wake': 'Включить',
    'just now': 'только что',
    'Displays': 'Дисплеи',
    'Scale': 'Масштаб',
    'Fit': 'Вписать',
    'Open in new tab': 'Открыть в новой вкладке',
    'Remove virtual display': 'Удалить виртуальный дисплей',
    '+ Add virtual display': '+ Добавить виртуальный дисплей',
    'Create a virtual display matched 1:1 to this screen': 'Создать виртуальный дисплей под размер этого экрана (1:1)',
    'Setting up virtual display: approve any Windows driver prompt if shown': 'Настройка виртуального дисплея: подтвердите запрос драйвера Windows, если он появится',
    'macOS uses 1× or 2× scaling.': 'macOS использует масштаб 1× или 2×.',
    'Restore': 'Вернуть как было',
    'Use a virtual display': 'Создать виртуальный дисплей',
    'Host resolution': 'Разрешение хоста',
    'Enable Screen Recording on the host to view its desktop.': 'Включите запись экрана на хосте, чтобы видеть его рабочий стол.',
    'This display is no longer connected.': 'Этот дисплей больше не подключён.',
    'No display connected on this device.': 'На этом устройстве нет подключённых дисплеев.'
  };

  var TR_PATTERNS = [
    [/^Match my screen$/, 'Под размер экрана'],
    [/^Match my screen \((\d+\s*×\s*\d+)\)$/, 'Под размер экрана ($1)'],
    [/^Matched \((\d+\s*×\s*\d+)\)$/, 'Совпадает ($1)'],
    [/^Automatic \(([^)]+)\)$/, 'Автоматически ($1)'],
    [/^Open (.+) in new tab$/, 'Открыть «$1» в новой вкладке'],
    [/^(\d+)m ago$/, '$1 мин назад'],
    [/^(\d+)h ago$/, '$1 ч назад'],
    [/^(\d+)d ago$/, '$1 дн. назад'],
    [/^Connecting to (.+)…$/, 'Подключение к $1…'],
    [/^Reconnecting to (.+)…$/, 'Переподключение к $1…'],
    [/^Reconnecting…$/, 'Переподключение…'],
    [/^Connection lost$/, 'Соединение потеряно'],
    [/^Connection failed$/, 'Не удалось подключиться'],
    [/^Connected to (.+)$/, 'Подключено к $1']
  ];

  function translateString(s) {
    if (!s || typeof s !== 'string') return s;
    var lead = /^\s*/.exec(s)[0];
    var trail = /\s*$/.exec(s)[0];
    var core = s.slice(lead.length, s.length - trail.length);
    if (!core) return s;
    if (Object.prototype.hasOwnProperty.call(TR_TEXT, core)) return lead + TR_TEXT[core] + trail;
    for (var i = 0; i < TR_PATTERNS.length; i++) {
      if (TR_PATTERNS[i][0].test(core)) return lead + core.replace(TR_PATTERNS[i][0], TR_PATTERNS[i][1]) + trail;
    }
    return s;
  }

  var TR_ATTRS = ['placeholder', 'title', 'aria-label'];

  function translateTree(root) {
    if (!root || !document.createTreeWalker) return;
    try {
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
      var node;
      while ((node = walker.nextNode())) {
        var p = node.parentNode;
        if (p && (p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE')) continue;
        var v = node.nodeValue;
        // Разбиваем по переводам строк: подписи обычно занимают всю текстовую ноду.
        var nv = translateString(v);
        if (nv !== v) node.nodeValue = nv;
      }
      if (root.querySelectorAll) {
        var els = root.querySelectorAll('[placeholder],[title],[aria-label]');
        for (var i = 0; i < els.length; i++) {
          for (var k = 0; k < TR_ATTRS.length; k++) {
            var an = TR_ATTRS[k];
            var av = els[i].getAttribute(an);
            if (!av) continue;
            var nav = translateString(av);
            if (nav !== av) els[i].setAttribute(an, nav);
          }
        }
      }
    } catch (e) { /* ignore */ }
  }

  function watchTranslations(host) {
    if (!host || !window.MutationObserver || host.__trObs) return;
    var obs = new MutationObserver(function (muts) {
      if (host.__trBusy) return;
      host.__trBusy = true;
      try {
        for (var i = 0; i < muts.length; i++) {
          var m = muts[i];
          if (m.type === 'characterData') {
            var p = m.target.parentNode;
            if (p && (p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE')) continue;
            var nv = translateString(m.target.nodeValue);
            if (nv !== m.target.nodeValue) m.target.nodeValue = nv;
          } else if (m.type === 'attributes') {
            var an = m.attributeName;
            if (TR_ATTRS.indexOf(an) < 0) continue;
            var av = m.target.getAttribute(an);
            var nav = translateString(av);
            if (nav !== av) m.target.setAttribute(an, nav);
          } else if (m.type === 'childList') {
            for (var j = 0; j < m.addedNodes.length; j++) {
              var a = m.addedNodes[j];
              if (a.nodeType === 3) {
                var tv = translateString(a.nodeValue);
                if (tv !== a.nodeValue) a.nodeValue = tv;
              } else if (a.nodeType === 1) {
                translateTree(a);
              }
            }
          }
        }
      } finally {
        host.__trBusy = false;
      }
    });
    obs.observe(host, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: TR_ATTRS });
    host.__trObs = obs;
  }

  // ---------------------------------------------------------------- состояние

  var cornerBtn = null;
  var overlay = null;
  var overlayBody = null;
  var soundRow = null;
  var mouseRow = null;
  var serverInput = null;
  var serverListWrap = null;
  var statusRow = null;
  var statusTimer = null;

  var streamFold = null;
  var displayFold = null;
  var streamHost = null;
  var displayHost = null;
  var displayEnabled = false;
  var streamOk = false;
  var displayOk = false;
  var hydrating = false;
  var suppressPanelClose = false;
  var panelBound = false;
  var streamFpsInput = null;
  var streamBitrateInput = null;

  // ---------------------------------------------------------------- угловая кнопка

  function buildCorner() {
    if (cornerBtn && cornerBtn.isConnected) return;
    cornerBtn = el('button', {
      class: 'trCorner',
      'aria-label': 'Настройки TailRemote',
      onclick: function () { open(); }
    });
    cornerBtn.innerHTML = GEAR_SVG;
    document.body.appendChild(cornerBtn);
  }

  // ---------------------------------------------------------------- встроенные панели просмотрщика

  function viewerPanelEl() {
    return document.getElementById('panel');
  }

  function clearNode(n) {
    if (!n) return;
    while (n.firstChild) n.removeChild(n.firstChild);
  }

  function closeViewerPanel() {
    var p = viewerPanelEl();
    if (!p || !p.open) return;
    suppressPanelClose = true;
    try { p.close(); } catch (e) {
      try { p.removeAttribute('open'); } catch (e2) { /* ignore */ }
    }
    suppressPanelClose = false;
  }

  function setPlaceholder(host, text) {
    if (!host) return;
    var first = host.firstElementChild;
    if (host.childElementCount === 1 && first && first.className === 'trPlaceholder' && first.textContent === text) return;
    clearNode(host);
    host.appendChild(el('div', { class: 'trPlaceholder', text: text }));
  }

  function takeContent(host) {
    var c = document.getElementById('panelContent');
    clearNode(host);
    if (!c) return false;
    while (c.firstChild) host.appendChild(c.firstChild);
    return host.childElementCount > 0;
  }

  function clampNumberInput(input, min, max) {
    if (!input) return;
    var raw = String(input.value).trim();
    if (!raw) return;
    var v = parseInt(raw, 10);
    if (isNaN(v)) return;
    var next = Math.min(max, Math.max(min, v));
    if (String(next) !== String(input.value)) {
      input.value = String(next);
      try { input.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) { /* ignore */ }
    }
  }

  /** min/max поля (если объявлены на странице) должны попадать в ожидаемый диапазон. */
  function rangeCompatible(input, min, max) {
    var lo = parseFloat(input.getAttribute('min'));
    var hi = parseFloat(input.getAttribute('max'));
    if (!isNaN(lo) && (lo < min || lo > max)) return false;
    if (!isNaN(hi) && (hi < min || hi > max)) return false;
    return true;
  }

  function postProcessStream(host) {
    streamFpsInput = null;
    streamBitrateInput = null;
    var inputs = host.querySelectorAll('input[type="number"]');
    if (inputs.length) {
      var fps = inputs[0];
      var bitrate = inputs.length > 1 ? inputs[1] : null;
      // Если страница изменилась и поля объявляют чужие диапазоны — не переопределяем и не клампим.
      if (!rangeCompatible(fps, 1, 120) || (bitrate && !rangeCompatible(bitrate, 1, 50))) {
        console.warn('[TailRemote] Поля настроек потока не совпадают с ожиданиями — переопределение диапазонов пропущено');
        return;
      }
      streamFpsInput = fps;
      fps.setAttribute('min', '1');
      fps.setAttribute('max', '120');
      fps.setAttribute('step', '1');
      fps.title = '1–120 кадров/с';
      if (bitrate) {
        streamBitrateInput = bitrate;
        bitrate.setAttribute('min', '1');
        bitrate.setAttribute('max', '50');
        bitrate.setAttribute('step', '1');
        bitrate.title = '1–50 Мбит/с';
      }
      // Сохранённые ранее значения вне диапазона приводим к допустимым.
      setTimeout(function () {
        if (!fps.isConnected) return;
        clampNumberInput(fps, 1, 120);
        if (streamBitrateInput && streamBitrateInput.isConnected) {
          clampNumberInput(streamBitrateInput, 1, 50);
        }
      }, 600);
    }
    // Подсказка о допустимых диапазонах.
    var hint = host.querySelector('p.sub');
    var note = el('p', {
      class: 'trNote',
      text: 'FPS 1–120, битрейт 1–50 Мбит/с. Значения применяются сразу.'
    });
    if (hint && hint.parentNode) hint.parentNode.insertBefore(note, hint.nextSibling);
    else host.appendChild(note);
  }

  function hydratePanels() {
    if (!overlay || !overlay.classList.contains('trOpen') || hydrating) return;
    var p = viewerPanelEl();
    if (!p || !streamHost) return;
    var qBtn = document.getElementById('qualityButton');
    var dBtn = document.getElementById('displayButton');
    hydrating = true;
    try {
      closeViewerPanel();
      if (qBtn) qBtn.setAttribute('aria-expanded', 'false');
      if (dBtn) dBtn.setAttribute('aria-expanded', 'false');

      streamOk = false;
      if (qBtn) {
        try { qBtn.click(); } catch (e) { /* ignore */ }
        if (p.open && takeContent(streamHost)) {
          streamOk = true;
          postProcessStream(streamHost);
          translateTree(streamHost);
        }
      }
      if (!streamOk) {
        setPlaceholder(streamHost, 'Настройки потока станут доступны после подключения к серверу.');
      }

      displayOk = false;
      if (displayEnabled && displayHost && dBtn) {
        try { dBtn.click(); } catch (e) { /* ignore */ }
        if (p.open && takeContent(displayHost)) {
          displayOk = true;
          translateTree(displayHost);
        }
        if (!displayOk) {
          setPlaceholder(displayHost, 'Список дисплеев станет доступен после подключения к серверу.');
        }
      }
      // Если открыть панель не удалось (просмотрщик ещё не готов) — диалог не оставляем.
      if (!p.open) {
        if (qBtn) qBtn.setAttribute('aria-expanded', 'false');
        if (dBtn) dBtn.setAttribute('aria-expanded', 'false');
      }
    } finally {
      hydrating = false;
    }
    bindPanelWatchers();
  }

  function bindPanelWatchers() {
    var p = viewerPanelEl();
    if (!p || panelBound) return;
    panelBound = true;
    p.addEventListener('close', function () {
      if (p.open || suppressPanelClose || hydrating) return;
      if (!overlay || !overlay.classList.contains('trOpen')) return;
      // Просмотрщик закрыл панель сам (например, при смене дисплея или
      // переподключении) — возвращаем содержимое в меню настроек.
      setTimeout(function () {
        if (overlay && overlay.classList.contains('trOpen') && !hydrating) hydratePanels();
      }, 300);
    });
  }

  function syncPanelsIfNeeded() {
    if (!overlay || !overlay.classList.contains('trOpen') || hydrating) return;
    var p = viewerPanelEl();
    if (!p) return;
    var need = !p.open || !streamOk || (displayEnabled && !displayOk);
    if (need) hydratePanels();
  }

  // ---------------------------------------------------------------- вкладка

  function connectTo(url) {
    var u = (url || '').trim();
    if (!u) { call('toast', 'Введите адрес сервера'); return; }
    call('setServer', u);
  }

  function serverItem(s) {
    var name = s.url;
    try { name = (new URL(s.url)).host; } catch (e) { /* ok */ }
    var item = el('div', { class: 'trServerItem' });
    var btn = el('button', {
      class: 'trName',
      onclick: function () { connectTo(s.url); }
    });
    btn.appendChild(document.createTextNode(name));
    btn.appendChild(el('small', { text: s.url }));
    item.appendChild(btn);
    item.appendChild(el('button', {
      class: 'trDel',
      'aria-label': 'Удалить сервер',
      text: '×',
      onclick: function () {
        call('forgetServer', s.url);
        fillServerList(readSettings());
      }
    }));
    return item;
  }

  function fillServerList(cfg) {
    if (!serverListWrap) return;
    serverListWrap.innerHTML = '';
    var saved = cfg.saved || [];
    if (!saved.length) {
      serverListWrap.appendChild(el('div', { class: 'trSub', text: 'Пока пусто. Подключитесь к серверу — он появится здесь.' }));
      return;
    }
    saved.forEach(function (s) { serverListWrap.appendChild(serverItem(s)); });
  }

  function foldSection(title, hostId) {
    var det = el('details', { class: 'trFold trSec' });
    det.open = true;
    var sum = el('summary');
    sum.appendChild(el('span', { class: 'trFoldTitle', text: title }));
    var chev = el('span', { class: 'trChev', 'aria-hidden': 'true' });
    chev.innerHTML = CHEV_SVG;
    sum.appendChild(chev);
    det.appendChild(sum);
    var bodyWrap = el('div', { class: 'trFoldBody' });
    var host = el('div', { class: 'trPanelHost', id: hostId || null });
    bodyWrap.appendChild(host);
    det.appendChild(bodyWrap);
    watchTranslations(host);
    return { details: det, host: host };
  }

  function buildOverlay() {
    var cfg = readSettings();

    overlay = el('div', { id: ROOT_ID, role: 'dialog', 'aria-label': 'Настройки' });
    // Инлайновые стили — страховка: вкладка гарантированно поверх видео
    // (position:fixed + максимальный z-index), даже если CSS не применился.
    overlay.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483646;'
        + 'display:none;flex-direction:column;background:rgba(9,9,12,.97);color:#f4f4f5;'
        + 'font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';

    // Изоляция от глобальных обработчиков просмотрщика (клики вне его dialog
    // закрывают панель, Escape закрывает панель, клавиши уходят на удалённый ПК).
    function stop(e) { e.stopPropagation(); }
    overlay.addEventListener('pointerdown', stop, false);
    overlay.addEventListener('pointerup', stop, false);
    overlay.addEventListener('mousedown', stop, false);
    overlay.addEventListener('click', function (e) {
      // Ссылки «открыть в новой вкладке» (например, у дисплея) в приложении
      // не должны уводить основной WebView от трансляции — открываем в браузере.
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      e.preventDefault();
      var href = a.getAttribute('href') || '';
      try { href = new URL(href, location.href).href; } catch (err) { /* ignore */ }
      if (/^https?:/i.test(href)) call('openUrl', href);
    }, false);
    overlay.addEventListener('click', stop, false);
    overlay.addEventListener('dblclick', stop, false);
    overlay.addEventListener('touchstart', stop, { passive: true, capture: false });
    overlay.addEventListener('keyup', stop, false);
    overlay.addEventListener('keypress', stop, false);
    overlay.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    }, false);

    // --- шапка
    var head = el('div', { id: 'trHead' });
    head.appendChild(el('h1', { text: 'Настройки' }));
    head.appendChild(el('button', { class: 'trIconBtn', 'aria-label': 'Закрыть', text: '✕', onclick: function () { close(); } }));
    overlay.appendChild(head);

    var body = el('div', { id: 'trBody' });
    overlayBody = body;
    overlay.appendChild(body);

    // --- секция «Сервер»
    var secServer = el('section', { class: 'trSec' });
    secServer.appendChild(el('h2', { text: 'Сервер' }));
    var input = el('input', {
      class: 'trInput',
      type: 'url',
      inputmode: 'url',
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: 'false',
      placeholder: 'https://machine.ts.net:7443'
    });
    input.value = cfg.server || '';
    serverInput = input;
    var inputRow = el('div', { class: 'trRow', style: 'align-items:stretch;gap:8px;padding:0' });
    input.style.flex = '1';
    input.style.margin = '0';
    inputRow.appendChild(input);
    var bQr = el('button', {
      class: 'trQrBtn',
      'aria-label': 'Сканировать QR-код',
      title: 'Сканировать QR-код',
      onclick: function () { call('scanQr'); }
    });
    bQr.innerHTML = QR_SVG;
    inputRow.appendChild(bQr);
    secServer.appendChild(inputRow);
    var rowBtns = el('div', { class: 'trRow' });
    rowBtns.style.cssText = 'display:flex;gap:8px;margin-top:8px;padding:0';
    var bConnect = el('button', { class: 'trBtn trBtnPrimary', text: 'Подключиться', onclick: function () { connectTo(input.value); } });
    bConnect.style.flex = '1';
    var bReconnect = el('button', { class: 'trBtn', text: 'Переподключить', onclick: function () {
      var rc = document.getElementById('reconnect');
      if (rc) { close(); setTimeout(function () { rc.click(); }, 90); }
      else call('reload');
    } });
    rowBtns.appendChild(bConnect);
    rowBtns.appendChild(bReconnect);
    secServer.appendChild(rowBtns);
    secServer.appendChild(el('div', { class: 'trSub', text: 'Tailscale: https://имя-машины.ts.net:7443 · Локальная сеть: https://ip-адрес:7444. Токен указывается в адресе: https://адрес:7444/?token=…' }));
    body.appendChild(secServer);

    // --- секция «Сохранённые серверы»
    var secSaved = el('section', { class: 'trSec' });
    secSaved.appendChild(el('h2', { text: 'Сохранённые серверы' }));
    serverListWrap = el('div');
    fillServerList(cfg);
    secSaved.appendChild(serverListWrap);
    body.appendChild(secSaved);

    // --- секция «Сеанс»
    var secSession = el('section', { class: 'trSec' });
    secSession.appendChild(el('h2', { text: 'Сеанс' }));

    // звук
    var soundCfg = toggleRow('Звук', attrOn('sound', 'aria-pressed'), function (checked, inp) {
      var btn = document.getElementById('sound');
      if (!btn) { inp.checked = !checked; return; }
      btn.click();
      setTimeout(function () { inp.checked = btn.getAttribute('aria-pressed') === 'true'; }, 150);
    });
    soundRow = soundCfg.row;
    secSession.appendChild(soundCfg.row);

    // кнопки мыши (только на сенсорных экранах)
    var mouseBtn = document.getElementById('mouseButton');
    if (mouseBtn && visible(mouseBtn)) {
      var mouseCfg = toggleRow('Кнопки мыши', attrOn('mouseButton', 'aria-pressed'), function (checked, inp) {
        var btn = document.getElementById('mouseButton');
        if (!btn) { inp.checked = !checked; return; }
        btn.click();
        setTimeout(function () { inp.checked = btn.getAttribute('aria-pressed') === 'true'; }, 120);
      });
      mouseRow = mouseCfg.row;
      secSession.appendChild(mouseCfg.row);
    }

    var updBtn = document.getElementById('updateButton');
    if (updBtn && visible(updBtn)) {
      secSession.appendChild(el('button', {
        class: 'trBtn trBtnBlock',
        text: '⬇  Обновить хост',
        style: 'margin-top:6px;margin-bottom:0',
        onclick: function () { clickViewer('updateButton'); }
      }));
    }
    if (secSession.childNodes.length > 1) body.appendChild(secSession);

    // --- «Поток и изображение» (встроенная панель просмотрщика, развёрнута)
    streamFold = foldSection('Поток и изображение', 'trStreamHost');
    streamHost = streamFold.host;
    body.appendChild(streamFold.details);

    // --- «Дисплеи и разрешение» (встроенная панель просмотрщика, развёрнута)
    displayEnabled = visible(document.getElementById('displayButton'));
    if (displayEnabled) {
      displayFold = foldSection('Дисплеи и разрешение', 'trDisplayHost');
      displayHost = displayFold.host;
      body.appendChild(displayFold.details);
    }

    // Фиксация FPS 1–120 и битрейта 1–50 до того, как обработчик просмотрщика прочитает значение.
    streamHost.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || (t !== streamFpsInput && t !== streamBitrateInput)) return;
      if (!String(t.value).trim()) return;
      var v = parseInt(t.value, 10);
      if (isNaN(v)) return;
      var min = 1;
      var max = t === streamFpsInput ? 120 : 50;
      var next = Math.min(max, Math.max(min, v));
      if (String(next) !== String(t.value)) t.value = String(next);
    }, true);

    // --- секция «Приложение»
    var secApp = el('section', { class: 'trSec' });
    secApp.appendChild(el('h2', { text: 'Приложение' }));

    var keepCfg = toggleRow('Не выключать экран', cfg.keepScreenOn !== false, function (v) {
      call('setSetting', 'keepScreenOn', v ? '1' : '0');
    });
    secApp.appendChild(keepCfg.row);

    var sslCfg = toggleRow('Доверять самоподписанным сертификатам', cfg.ignoreSslErrors !== false, function (v) {
      call('setSetting', 'ignoreSslErrors', v ? '1' : '0');
    });
    secApp.appendChild(sslCfg.row);
    secApp.appendChild(el('div', { class: 'trSub', text: 'При включении первое подключение к серверу с самоподписанным сертификатом спросит разрешение и запомнит его отпечаток. Если отпечаток потом изменится — соединение будет отклонено с кнопкой повторного доверия. Нужен для локальных адресов вида https://192.168.x.x:7444.' }));
    body.appendChild(secApp);

    // --- секция «Статус»
    var secStatus = el('section', { class: 'trSec' });
    secStatus.appendChild(el('h2', { text: 'Статус' }));
    statusRow = el('div', { class: 'trRow' }, el('label', { class: 'trLabel', text: 'Соединение' }), el('div', { class: 'trSub', id: 'trStatusText', text: '…' }));
    statusRow.lastChild.style.marginTop = '0';
    secStatus.appendChild(statusRow);
    secStatus.appendChild(el('div', { class: 'trSub', id: 'trAddrText', text: '' }));
    body.appendChild(secStatus);

    // --- секция «Диагностика»
    var secDiag = el('section', { class: 'trSec' });
    secDiag.appendChild(el('h2', { text: 'Диагностика' }));
    var diagOut = el('div', { class: 'trSub' });
    diagOut.style.cssText = 'white-space:pre-wrap;word-break:break-word;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;line-height:1.5';
    diagOut.textContent = 'Нажмите «Проверить сервер» — будут показаны ответ /api/status и состояние видеопотока.';
    secDiag.appendChild(diagOut);
    secDiag.appendChild(el('button', {
      class: 'trBtn trBtnBlock',
      text: '🔍  Проверить сервер',
      style: 'margin-top:8px',
      onclick: function () { runDiagnostics(diagOut); }
    }));
    secDiag.appendChild(el('button', {
      class: 'trBtn trBtnBlock',
      text: '🔗  Открыть адрес в системном браузере',
      onclick: function () { call('openUrl', location.href); }
    }));
    body.appendChild(secDiag);

    // --- секция «О приложении»
    var secAbout = el('section', { class: 'trSec' });
    secAbout.appendChild(el('h2', { text: 'О приложении' }));
    secAbout.appendChild(el('div', { class: 'trSub', text: 'TailRemote для Android 1.0 — оболочка для веб-просмотрщика TailRemote.' }));
    secAbout.appendChild(el('div', { class: 'trSub', text: 'Встроенный просмотрщик: LewisOrton/tailremote (AGPL-3.0).' }));
    secAbout.appendChild(el('button', {
      class: 'trBtn trBtnBlock',
      text: 'Открыть страницу проекта',
      onclick: function () { call('openUrl', 'https://github.com/LewisOrton/tailremote'); },
      style: 'margin-top:10px;margin-bottom:0'
    }));
    body.appendChild(secAbout);

    document.body.appendChild(overlay);
  }

  function clickViewer(id) {
    close();
    setTimeout(function () {
      var t = document.getElementById(id);
      if (t) t.click();
    }, 90);
  }

  function runDiagnostics(out) {
    var lines = [];
    lines.push('Страница: ' + location.href);
    lines.push('Сеть: ' + (navigator.onLine ? 'в сети' : 'нет сети'));
    var v = document.getElementById('screen');
    lines.push('Видео: ' + (v && v.srcObject ? 'поток есть' : 'потока нет'));
    var conn = document.getElementById('connection');
    if (conn && !conn.hidden && window.getComputedStyle(conn).display !== 'none') {
      var ct = document.getElementById('connectionTitle');
      lines.push('Окно подключения: ' + (ct ? (ct.textContent || '') : 'видно'));
    }
    try {
      if (A && typeof A.getDiagnosticsJson === 'function') {
        var d = JSON.parse(A.getDiagnosticsJson());
        if (d.lastError) lines.push('Последняя ошибка: ' + d.lastError);
      }
    } catch (e) { /* ignore */ }
    var ua = navigator.userAgent || '';
    var wv = /Chrome\/([\d.]+)/.exec(ua);
    lines.push('Браузер (WebView): ' + (wv ? 'Chrome ' + wv[1] : ua.slice(0, 60)));
    out.textContent = lines.join('\n');
    fetch('/api/status', { cache: 'no-store' })
      .then(function (r) { return r.text().then(function (t) { return { status: r.status, text: t }; }); })
      .then(function (res) {
        lines.push('GET /api/status → HTTP ' + res.status);
        lines.push(String(res.text || '').slice(0, 500));
        out.textContent = lines.join('\n');
      })
      .catch(function (e) {
        lines.push('GET /api/status → ошибка: ' + (e && e.message ? e.message : e));
        out.textContent = lines.join('\n');
      });
  }

  function syncStatus() {
    var t = document.getElementById('trStatusText');
    if (!t || !overlay || !overlay.classList.contains('trOpen')) return;
    var conn = document.getElementById('connection');
    var connTitle = document.getElementById('connectionTitle');
    var txt = '…';
    if (conn && !conn.hidden && window.getComputedStyle(conn).display !== 'none') {
      txt = translateString(connTitle ? (connTitle.textContent || 'Подключение…') : 'Подключение…');
    } else {
      txt = 'Подключено';
    }
    t.textContent = txt;
    var a = document.getElementById('trAddrText');
    if (a) {
      var cfg = readSettings();
      a.textContent = cfg.server ? 'Сервер: ' + cfg.server : '';
    }
    syncPanelsIfNeeded();
  }

  function syncStates() {
    var cfg = readSettings();
    if (soundRow) {
      var si = soundRow.querySelector('input');
      if (si) si.checked = attrOn('sound', 'aria-pressed');
    }
    if (mouseRow) {
      var mi = mouseRow.querySelector('input');
      if (mi) mi.checked = attrOn('mouseButton', 'aria-pressed');
    }
    if (serverListWrap) fillServerList(cfg);
    syncStatus();
  }

  function open() {
    if (!overlay) buildOverlay();
    overlay.classList.add('trOpen');
    overlay.style.display = 'flex';
    if (cornerBtn) cornerBtn.classList.add('trVisible');
    syncStates();
    hydratePanels();
    call('overlay', true);
    if (statusTimer) clearInterval(statusTimer);
    statusTimer = setInterval(syncStatus, 1500);
  }

  function close() {
    if (!overlay) return;
    overlay.classList.remove('trOpen');
    overlay.style.display = 'none';
    if (cornerBtn) cornerBtn.classList.remove('trVisible');
    if (statusTimer) { clearInterval(statusTimer); statusTimer = null; }
    closeViewerPanel();
    call('overlay', false);
  }

  window.__trCloseSettings = close;

  // Вызывается из MainActivity после успешного сканирования QR-кода.
  window.__trOnQrScanned = function (url) {
    var u = String(url || '').trim();
    if (!u) return;
    if (serverInput) {
      serverInput.value = u;
      try { serverInput.focus(); } catch (e) { /* ok */ }
    }
    call('toast', 'QR-код прочитан: ' + u);
  };

  // ---------------------------------------------------------------- установка

  function install(foundViewer) {
    ensureStyles();
    buildCorner();
    bindPanelWatchers();
    if (foundViewer) call('installed');
  }

  function tryInstall(attempt) {
    var proto = location.protocol || '';
    if (proto.indexOf('chrome-error') === 0 || proto === 'about:') return;
    if (!document.body) {
      if (attempt < 60) setTimeout(function () { tryInstall(attempt + 1); }, 300);
      return;
    }
    var ready = document.getElementById('toolbar') || document.getElementById('stage') || document.getElementById('connection');
    if (ready) install(true);
    else if (attempt < 50) setTimeout(function () { tryInstall(attempt + 1); }, 300);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { tryInstall(0); });
  } else {
    tryInstall(0);
  }
})();
