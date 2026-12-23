/*
 * TailRemote apps — game mode: a joystick, buttons and gestures over the picture, which press keys
 * and move the mouse on the computer. host-input.js sends that to the official host.
 *
 * A finger on the picture does one of two things; the round button under the gamepad switches:
 *   cursor  the pointer follows the finger, a tap clicks there, a finger that rests holds the left
 *           button; two fingers: a tap is a right click, moving scrolls
 *   camera  moving the finger turns the camera, a tap clicks
 */
(function () {
  'use strict';

  var host = window.__trHostInput;
  if (window.__trGameModeInstalled || !host) return;
  window.__trGameModeInstalled = true;

  var STORAGE_KEY = 'tailremote.gameMode.v1';
  var MAX_BUTTONS = 20;
  var LONG_PRESS_MS = 500;
  var GESTURE_SLOP = 10;            // px: a finger that moves less still counts as a tap
  var GESTURE_HOLD_MS = 380;        // a finger that rests this long holds the left button
  var GESTURE_TAP_MS = 300;         // camera: a finger that rests longer does not click
  var DOUBLE_TAP_MS = 450;          // cursor: a second tap this soon and this near clicks at the same place,
  var DOUBLE_TAP_PX = 25;           //   or the computer would not take the two for a double click
  var MIN_PRESS_MS = 50;            // games look at the keys once per frame and could miss a shorter press
  var LOOK_SENS_SCALE = 2.5;        // points on the computer's screen per pixel of the finger, at sensitivity 1

  // ------------------------------------------------------------------ утилиты

  /** Text in the app language (i18n.js); plain English if that file is missing. */
  function T(text, vars) {
    if (window.__trI18n) return window.__trI18n.t(text, vars);
    return text.replace(/\{(\w+)\}/g, function (match, name) {
      return vars && name in vars ? vars[name] : match;
    });
  }

  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }

  function numVal(v, fallback, lo, hi) {
    var n = Number(v);
    if (!isFinite(n)) return fallback;
    n = Math.round(n * 100) / 100;
    return clamp(n, lo, hi);
  }

  function intVal(v, fallback, lo, hi) {
    var n = Number(v);
    if (!isFinite(n)) return fallback;
    return clamp(Math.round(n), lo, hi);
  }

  function mk(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function mkRange(min, max, step, value, onInput) {
    var inp = document.createElement('input');
    inp.type = 'range';
    inp.min = String(min);
    inp.max = String(max);
    inp.step = String(step);
    inp.value = String(value);
    inp.addEventListener('input', function () {
      onInput(Number(inp.value));
    });
    return inp;
  }

  // ------------------------------------------------------------------ клавиши

  var KEY_OPTIONS = [
    ['mouse:0', T('Left click (mouse)')],
    ['mouse:2', T('Right click (mouse)')],
    ['mouse:1', T('Middle click (mouse)')],
    ['key:Space', T('Space')],
    ['key:Enter', 'Enter'],
    ['key:Escape', 'Esc'],
    ['key:Tab', 'Tab'],
    ['key:Backspace', 'Backspace'],
    ['key:Delete', 'Delete'],
    ['key:Insert', 'Insert'],
    ['key:Home', 'Home'],
    ['key:End', 'End'],
    ['key:PageUp', 'Page Up'],
    ['key:PageDown', 'Page Down'],
    ['key:ShiftLeft', 'Shift'],
    ['key:ControlLeft', 'Ctrl'],
    ['key:AltLeft', 'Alt'],
    ['key:CapsLock', 'Caps Lock'],
    ['key:ArrowUp', '↑'],
    ['key:ArrowDown', '↓'],
    ['key:ArrowLeft', '←'],
    ['key:ArrowRight', '→'],
    ['key:KeyE', 'E'],
    ['key:KeyF', 'F'],
    ['key:KeyR', 'R'],
    ['key:KeyQ', 'Q'],
    ['key:KeyC', 'C'],
    ['key:KeyV', 'V'],
    ['key:KeyX', 'X'],
    ['key:KeyZ', 'Z'],
    ['key:KeyG', 'G'],
    ['key:KeyT', 'T'],
    ['key:KeyB', 'B'],
    ['key:KeyH', 'H'],
    ['key:KeyM', 'M'],
    ['key:KeyJ', 'J'],
    ['key:KeyK', 'K'],
    ['key:KeyL', 'L'],
    ['key:KeyU', 'U'],
    ['key:KeyI', 'I'],
    ['key:KeyO', 'O'],
    ['key:KeyP', 'P'],
    ['key:KeyN', 'N'],
    ['key:Digit1', '1'],
    ['key:Digit2', '2'],
    ['key:Digit3', '3'],
    ['key:Digit4', '4'],
    ['key:Digit5', '5'],
    ['key:Digit6', '6'],
    ['key:Digit7', '7'],
    ['key:Digit8', '8'],
    ['key:Digit9', '9'],
    ['key:Digit0', '0'],
    ['key:F1', 'F1'],
    ['key:F2', 'F2'],
    ['key:F3', 'F3'],
    ['key:F4', 'F4'],
    ['key:F5', 'F5'],
    ['key:F6', 'F6'],
    ['key:F7', 'F7'],
    ['key:F8', 'F8'],
    ['key:F9', 'F9'],
    ['key:F10', 'F10'],
    ['key:F11', 'F11'],
    ['key:F12', 'F12']
  ];

  var KEY_LABELS = {};
  for (var ki = 0; ki < KEY_OPTIONS.length; ki++) KEY_LABELS[KEY_OPTIONS[ki][0]] = KEY_OPTIONS[ki][1];

  function labelForBinding(binding) {
    if (KEY_LABELS[binding]) return KEY_LABELS[binding];
    if (typeof binding === 'string' && binding.indexOf('mouse:') === 0) {
      var m = { '0': T('Left click'), '1': T('Middle click'), '2': T('Right click') }[binding.slice(6)];
      return m || T('Mouse {n}', { n: binding.slice(6) });
    }
    if (typeof binding === 'string' && binding.indexOf('key:') === 0) {
      var c = binding.slice(4);
      if (/^Key[A-Z]$/.test(c)) return c.slice(3);
      if (/^Digit[0-9]$/.test(c)) return c.slice(5);
      return c;
    }
    return binding || '—';
  }

  // Labels the app gives to buttons itself. A saved one follows the app language;
  // a label typed by the user stays as it is.
  var DEFAULT_LABELS = {
    'mouse:0': ['Left click', 'Left click (mouse)'],
    'mouse:1': ['Middle click', 'Middle click (mouse)'],
    'mouse:2': ['Right click', 'Right click (mouse)'],
    'key:Space': ['Jump', 'Space']
  };

  function followLanguage(label, binding) {
    var texts = DEFAULT_LABELS[binding];
    return texts && window.__trI18n ? window.__trI18n.follow(label, texts) : label;
  }

  function parseBinding(b) {
    if (typeof b !== 'string') return null;
    if (b.indexOf('mouse:') === 0) {
      var n = parseInt(b.slice(6), 10);
      return n === 0 || n === 1 || n === 2 ? { type: 'mouse', button: n } : null;
    }
    if (b.indexOf('key:') === 0 && b.length > 4) return { type: 'key', code: b.slice(4) };
    return null;
  }

  function normBinding(v, fallback) {
    v = String(v || '');
    if (v.indexOf('mouse:') === 0) {
      var b = parseInt(v.slice(6), 10);
      if (b === 0 || b === 1 || b === 2) return 'mouse:' + b;
    }
    if (v.indexOf('key:') === 0 && v.length > 4) return v;
    return fallback;
  }

  function keyCodeFallback(keyCode) {
    if (keyCode >= 112 && keyCode <= 123) return 'F' + (keyCode - 111);
    if (keyCode >= 65 && keyCode <= 90) return 'Key' + String.fromCharCode(keyCode);
    if (keyCode >= 48 && keyCode <= 57) return 'Digit' + String.fromCharCode(keyCode);
    var map = {
      8: 'Backspace', 9: 'Tab', 13: 'Enter', 16: 'ShiftLeft', 17: 'ControlLeft', 18: 'AltLeft',
      20: 'CapsLock', 27: 'Escape', 32: 'Space', 33: 'PageUp', 34: 'PageDown', 35: 'End',
      36: 'Home', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown',
      45: 'Insert', 46: 'Delete'
    };
    return map[keyCode] || '';
  }

  // В Android WebView аппаратные клавиши приходят без поля code — восстанавливаем его по key/keyCode.
  function codeFromKeyEvent(e) {
    if (e.code) return e.code;
    var key = e.key;
    if (key) {
      if (/^F\d{1,2}$/.test(key)) return key;
      if (key === ' ' || key === 'Spacebar') return 'Space';
      if (key === 'Esc') return 'Escape';
      if (key === 'Left') return 'ArrowLeft';
      if (key === 'Right') return 'ArrowRight';
      if (key === 'Up') return 'ArrowUp';
      if (key === 'Down') return 'ArrowDown';
      if (key === 'Del') return 'Delete';
      var keyMap = {
        Space: 'Space', Enter: 'Enter', Escape: 'Escape', Tab: 'Tab', Backspace: 'Backspace',
        Delete: 'Delete', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp',
        PageDown: 'PageDown', CapsLock: 'CapsLock', Shift: 'ShiftLeft', Control: 'ControlLeft',
        Alt: 'AltLeft', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft',
        ArrowRight: 'ArrowRight'
      };
      if (keyMap[key]) return keyMap[key];
      if (/^[a-zA-Z]$/.test(key)) return 'Key' + key.toUpperCase();
      if (/^[0-9]$/.test(key)) return 'Digit' + key;
    }
    return keyCodeFallback(Number(e.keyCode) || 0);
  }

  // ------------------------------------------------------------------ состояние

  function defaultState() {
    return {
      version: 3,
      aim: 'cursor', // or 'camera'
      lookSensitivity: 1,
      joystick: {
        size: 130,
        opacity: 0.5,
        keys: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' }
      },
      buttons: [
        { id: 'b1', label: T('Left click'), binding: 'mouse:0', x: 0.82, y: 0.38, size: 60, opacity: 0.7, dragLook: false },
        { id: 'b2', label: T('Jump'), binding: 'key:Space', x: 0.86, y: 0.80, size: 60, opacity: 0.7, dragLook: false },
        { id: 'b3', label: 'E', binding: 'key:KeyE', x: 0.72, y: 0.65, size: 54, opacity: 0.65, dragLook: false },
        { id: 'b4', label: 'R', binding: 'key:KeyR', x: 0.72, y: 0.86, size: 54, opacity: 0.65, dragLook: false },
        { id: 'b5', label: T('Right click'), binding: 'mouse:2', x: 0.66, y: 0.46, size: 60, opacity: 0.7, dragLook: false },
        { id: 'b6', label: 'Esc', binding: 'key:Escape', x: 0.09, y: 0.12, size: 46, opacity: 0.6, dragLook: false }
      ]
    };
  }

  function loadState() {
    var st = defaultState();
    var raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      raw = null;
    }
    if (!raw) return st;
    try {
      var d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return st;

      st.lookSensitivity = numVal(d.lookSensitivity, 1, 0.2, 5);
      if (d.aim === 'camera') st.aim = 'camera';

      if (d.joystick && typeof d.joystick === 'object') {
        st.joystick.size = intVal(d.joystick.size, 130, 70, 240);
        st.joystick.opacity = numVal(d.joystick.opacity, 0.5, 0.15, 1);
        if (d.joystick.keys && typeof d.joystick.keys === 'object') {
          var dirs = ['up', 'down', 'left', 'right'];
          for (var i = 0; i < dirs.length; i++) {
            var k = d.joystick.keys[dirs[i]];
            if (typeof k === 'string' && k) {
              if (k.indexOf('key:') === 0) k = k.slice(4);
              if (/^[A-Za-z0-9]+$/.test(k)) st.joystick.keys[dirs[i]] = k;
            }
          }
        }
      }

      if (Array.isArray(d.buttons)) {
        var list = [];
        var seen = {};
        for (var bi = 0; bi < d.buttons.length && list.length < MAX_BUTTONS; bi++) {
          var b = d.buttons[bi];
          if (!b || typeof b !== 'object') continue;
          var id = String(b.id || 'b' + (list.length + 1) + Math.random().toString(36).slice(2, 6));
          if (seen[id]) id = id + '_' + list.length;
          seen[id] = 1;
          var binding = normBinding(b.binding, 'key:Space');
          var label = b.label == null ? labelForBinding(binding) : String(b.label).slice(0, 24);
          label = label ? followLanguage(label, binding) : labelForBinding(binding);
          list.push({
            id: id,
            label: label,
            binding: binding,
            x: clamp(numVal(b.x, 0.8, -1, 2), 0.04, 0.96),
            y: clamp(numVal(b.y, 0.5, -1, 2), 0.06, 0.94),
            size: intVal(b.size, 56, 36, 130),
            opacity: numVal(b.opacity, 0.7, 0.1, 1),
            dragLook: b.dragLook === true
          });
        }
        st.buttons = list;
      }
    } catch (e) {
      return defaultState();
    }
    return st;
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) { /* ignore */ }
  }

  var state = loadState();

  // ------------------------------------------------------------------ runtime

  var active = false;
  var connected = false; // the screen of the computer is visible
  var settingsOpen = false;
  var layoutMode = false;
  var holdCounts = {};
  var holdOwners = {};
  var pressedAt = {};
  var liftTimers = {}; // keys and buttons that are lifted when MIN_PRESS_MS are over

  var toggleEl = null;
  var aimEl = null;
  var layerEl = null;
  var gestureEl = null;
  var stickEl = null;
  var knobEl = null;
  var buttonsEl = null;
  var layoutDoneEl = null;
  var toastEl = null;
  var toastTimer = null;
  var settingsEl = null;
  var settingsBodyEl = null;

  var stickPointerId = null;
  var stickCenter = null;
  var finger = null;       // the finger on the picture: id, x, y, startX, startY, at, mode
  var secondFinger = null; // cursor only
  var tapped = { x: 0, y: 0, at: 0 }; // cursor: where the pointer was put and when that place was clicked
  var fingerTimer = null;
  var captureHandler = null;
  var captureBtnEl = null;
  var captureTimer = null;
  var toggleTimer = null;
  var togglePointerId = null;
  var toggleLongFired = false;

  // ------------------------------------------------------------------ стили и разметка

  var GAMEPAD_SVG =
    '<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M6.5 7h11a4 4 0 0 1 3.9 3.1l1.1 5.2a2.3 2.3 0 0 1-4 1.9l-1.6-1.7H7.1l-1.6 1.7a2.3 2.3 0 0 1-4-1.9l1.1-5.2A4 4 0 0 1 6.5 7Z"/>' +
    '<path d="M8 10.2v3.2M6.4 11.8h3.2"/>' +
    '<circle cx="15.3" cy="10.8" r=".75" fill="currentColor" stroke="none"/>' +
    '<circle cx="17.6" cy="12.9" r=".75" fill="currentColor" stroke="none"/>' +
    '</svg>';

  var CURSOR_SVG =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M5.5 3v15.6l4.1-4 3 6.1 2.6-1.3-3-5.9h5.8Z"/></svg>';

  var CAMERA_SVG =
    '<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="2.9"/></svg>';

  var CSS = [
    '#gmToggle,#gmAim{position:fixed;z-index:2147483600;top:calc(max(12px,env(safe-area-inset-top,0px)) + 54px);right:max(12px,env(safe-area-inset-right,0px));width:44px;height:44px;padding:0;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:rgba(18,18,22,.62);-webkit-backdrop-filter:blur(12px) saturate(140%);backdrop-filter:blur(12px) saturate(140%);color:#f4f4f5;box-shadow:0 8px 32px rgba(0,0,0,.36),inset 0 1px 0 rgba(255,255,255,.14);display:flex;align-items:center;justify-content:center;opacity:.65;transition:opacity .2s,background .2s,border-color .2s,transform .08s;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;touch-action:none;user-select:none;-webkit-user-select:none;cursor:pointer;font-family:inherit}',
    '#gmAim{top:calc(max(12px,env(safe-area-inset-top,0px)) + 108px)}',
    '#gmToggle[hidden],#gmAim[hidden]{display:none}',
    '#gmToggle svg,#gmAim svg{pointer-events:none;display:block}',
    '#gmToggle:active,#gmToggle.gmHolding,#gmAim:active{opacity:1;transform:scale(.95)}',
    '#gmToggle[aria-pressed=true]{opacity:1;background:rgba(37,99,235,.92);border-color:rgba(147,197,253,.75);color:#fff;box-shadow:0 8px 28px rgba(37,99,235,.45),inset 0 1px 0 rgba(255,255,255,.25)}',
    '#gmLayer{position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483500;display:none;pointer-events:none;font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color:#f4f4f5;-webkit-tap-highlight-color:transparent}',
    '#gmLayer *{box-sizing:border-box}',
    '#gmLayer.gmOn,#gmLayer.gmLayout{display:block}',
    '#gmGesture{position:absolute;left:0;top:0;right:0;bottom:0;display:none;pointer-events:auto;touch-action:none;background:transparent;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}',
    '#gmLayer.gmOn #gmGesture{display:block}',
    '#gmStick{position:absolute;left:max(18px,env(safe-area-inset-left,0px));bottom:max(22px,env(safe-area-inset-bottom,0px));display:none;border-radius:50%;border:1.5px solid rgba(255,255,255,.45);background:rgba(9,9,11,.45);box-shadow:inset 0 2px 10px rgba(0,0,0,.35);pointer-events:auto;touch-action:none;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}',
    '#gmLayer.gmOn #gmStick{display:block}',
    '#gmStick .gmKnob{position:absolute;left:50%;top:50%;width:42%;height:42%;border-radius:50%;background:rgba(244,244,245,.32);border:1.5px solid rgba(255,255,255,.75);box-shadow:0 3px 10px rgba(0,0,0,.35);transform:translate(-50%,-50%);pointer-events:none}',
    '#gmStick.gmStickActive .gmKnob{background:rgba(96,165,250,.55);border-color:#bfdbfe}',
    '#gmButtons{position:absolute;top:0;right:0;bottom:0;left:0;pointer-events:none}',
    '#gmLayer .gmBtn{position:absolute;display:none;align-items:center;justify-content:center;padding:0 2px;margin:0;border-radius:50%;border:1.5px solid rgba(255,255,255,.55);background:rgba(17,24,39,.5);color:#fff;font-family:inherit;font-weight:600;line-height:1.05;text-align:center;text-shadow:0 1px 3px rgba(0,0,0,.8);box-shadow:0 3px 12px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.18);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);transform:translate(-50%,-50%);pointer-events:auto;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;cursor:pointer;overflow:hidden;word-break:break-word}',
    '#gmLayer.gmOn .gmBtn,#gmLayer.gmLayout .gmBtn{display:flex}',
    '#gmLayer .gmBtn:active{transform:translate(-50%,-50%)}',
    '#gmLayer .gmBtn.gmPressed{background:rgba(37,99,235,.7);border-color:#bfdbfe;transform:translate(-50%,-50%) scale(.93)}',
    '#gmLayer.gmLayout .gmBtn{border-style:dashed;border-color:#fbbf24;opacity:.92!important;box-shadow:0 0 0 2px rgba(251,191,36,.28),0 3px 12px rgba(0,0,0,.35);cursor:grab}',
    '#gmLayer.gmLayout .gmBtn.gmDragging{border-color:#fde68a;box-shadow:0 0 0 3px rgba(251,191,36,.45),0 6px 18px rgba(0,0,0,.5);z-index:5}',
    '#gmLayoutBar{position:absolute;left:50%;top:max(10px,env(safe-area-inset-top,0px));transform:translateX(-50%);display:none;align-items:center;gap:10px;padding:7px 9px 7px 14px;border-radius:999px;background:rgba(17,17,20,.92);border:1px solid rgba(251,191,36,.45);box-shadow:0 10px 30px rgba(0,0,0,.5);pointer-events:auto;white-space:nowrap;font-size:13px;color:#fde68a;z-index:6;max-width:94vw}',
    '#gmLayer.gmLayout #gmLayoutBar{display:flex}',
    '#gmLayoutDone{padding:6px 14px;border-radius:999px;border:1px solid #fbbf24;background:#fbbf24;color:#1c1917;font-family:inherit;font-weight:700;font-size:13px;cursor:pointer;-webkit-tap-highlight-color:transparent}',
    '#gmToast{position:fixed;left:50%;bottom:calc(max(26px,env(safe-area-inset-bottom,0px)) + 26px);transform:translate(-50%,10px);z-index:2147483645;padding:9px 16px;border-radius:20px;background:rgba(17,17,20,.94);border:1px solid rgba(255,255,255,.16);color:#f4f4f5;font:13.5px/1.3 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5);opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;width:max-content;max-width:min(92vw,460px);text-align:center;text-wrap:balance;word-break:keep-all;overflow-wrap:anywhere}',
    '#gmToast.gmShow{opacity:1;transform:translate(-50%,0)}',
    '#gmSettings{position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483640;display:none;justify-content:center;background:rgba(9,9,12,.86);-webkit-backdrop-filter:blur(14px) saturate(130%);backdrop-filter:blur(14px) saturate(130%);font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color:#f4f4f5;word-break:keep-all;overflow-wrap:anywhere;-webkit-tap-highlight-color:transparent}',
    '#gmSettings *{box-sizing:border-box}',
    '#gmSettings.gmOpen{display:flex}',
    '#gmSettings .gmSheet{width:min(720px,100%);height:100%;display:flex;flex-direction:column;background:#111114;border-left:1px solid rgba(255,255,255,.08);border-right:1px solid rgba(255,255,255,.08);animation:gmSheetIn .18s cubic-bezier(.22,1,.36,1)}',
    '@keyframes gmSheetIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}',
    '#gmSettings .gmHead{display:flex;align-items:center;gap:10px;padding:calc(max(12px,env(safe-area-inset-top,0px)) + 8px) 16px 12px;border-bottom:1px solid rgba(255,255,255,.08);flex:none}',
    '#gmSettings .gmHead h2{flex:1;margin:0;font-size:17px;font-weight:600;line-height:1.25}',
    '#gmSettings .gmClose{width:38px;height:38px;flex:none;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:#f4f4f5;font-size:18px;line-height:1;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;font-family:inherit}',
    '#gmSettings .gmBody{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;padding:14px 16px 24px}',
    '#gmSettings .gmSec{background:rgba(20,20,24,.72);border:1px solid rgba(255,255,255,.09);border-radius:16px;padding:14px;margin-bottom:14px;box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}',
    '#gmSettings .gmSec>h3{margin:0 0 6px;font-size:11px;font-weight:600;letter-spacing:.07em;text-transform:uppercase;color:#a1a1aa}',
    '#gmSettings .gmNote{margin:0 0 8px;font-size:12px;line-height:1.45;color:#a1a1aa}',
    '#gmSettings .gmRow{display:flex;align-items:center;gap:10px;padding:8px 0}',
    '#gmSettings .gmRow+.gmRow{border-top:1px solid rgba(255,255,255,.05)}',
    '#gmSettings .gmRowLabel{flex:1;min-width:126px;font-size:14px}',
    '#gmSettings .gmRowValue{flex:none;min-width:56px;text-align:right;font-size:13px;color:#a1a1aa;font-variant-numeric:tabular-nums}',
    '#gmSettings input[type=range]{flex:1.4;min-width:80px;width:auto;accent-color:#3b82f6;height:28px;margin:0;padding:0}',
    '#gmSettings input[type=text],#gmSettings select{font-family:inherit;font-size:14px;color:#f4f4f5;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:8px 10px;min-height:38px;outline:none;min-width:0;margin:0;max-width:100%}',
    '#gmSettings input[type=text]{width:140px;flex:0 1 170px}',
    '#gmSettings input[type=text]:focus,#gmSettings select:focus{border-color:#3b82f6}',
    '#gmSettings select{flex:0 1 auto;max-width:190px}',
    '#gmSettings .gmBtnBase{font-family:inherit;font-size:13.5px;font-weight:550;color:#f4f4f5;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:9px 13px;cursor:pointer;-webkit-tap-highlight-color:transparent;line-height:1.3}',
    '#gmSettings .gmBtnBase:active{background:rgba(255,255,255,.15)}',
    '#gmSettings .gmPrimary{background:#3b82f6;border-color:#3b82f6;color:#fff}',
    '#gmSettings .gmPrimary:active{background:#2563eb}',
    '#gmSettings .gmDanger{border-color:rgba(248,113,113,.3);background:rgba(248,113,113,.1);color:#fca5a5;padding:6px 11px;font-size:12.5px}',
    '#gmSettings .gmCard{border:1px solid rgba(255,255,255,.09);border-radius:14px;padding:10px 12px;margin-top:10px;background:rgba(255,255,255,.025)}',
    '#gmSettings .gmCardHead{display:flex;align-items:center;gap:8px;margin-bottom:4px}',
    '#gmSettings .gmCardTitle{flex:1;font-size:13px;font-weight:600;color:#d4d4d8}',
    '#gmSettings .gmCard .gmRow{padding:6px 0;gap:8px}',
    '#gmSettings .gmCard .gmRowLabel{font-size:12.5px;flex:0 0 88px;min-width:0}',
    '#gmSettings .gmCard input[type=range]{flex:1;min-width:60px}',
    '#gmSettings .gmKeyCtrl{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:6px;flex:1;min-width:0}',
    '#gmSettings .gmKeyCtrl select{max-width:100%}',
    '#gmSettings .gmCapture{flex:none;padding:8px 10px;font-size:12px;white-space:nowrap;min-height:38px}',
    '#gmSettings .gmCapture.gmCapturing{border-color:#fbbf24;color:#fde68a;background:rgba(251,191,36,.12)}',
    '#gmSettings .gmEmpty{padding:10px 0 4px;color:#a1a1aa;font-size:13px}',
    '#gmSettings .gmActions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}',
    '#gmSettings .gmCheck{position:relative;flex:none;width:48px;height:28px;display:inline-block}',
    '#gmSettings .gmCheck input{position:absolute;opacity:0;width:0;height:0;margin:0;pointer-events:none}',
    '#gmSettings .gmCheck span{position:absolute;top:0;right:0;bottom:0;left:0;border-radius:999px;background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.22);transition:background .18s,border-color .18s;pointer-events:none}',
    '#gmSettings .gmCheck span::after{content:"";position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:999px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.4);transition:transform .18s}',
    '#gmSettings .gmCheck input:checked+span{background:#3b82f6;border-color:#3b82f6}',
    '#gmSettings .gmCheck input:checked+span::after{transform:translateX(20px)}',
    '#gmSettings .gmFoot{display:flex;gap:10px;justify-content:flex-end;flex:none;padding:10px 16px calc(max(10px,env(safe-area-inset-bottom,0px)) + 10px);border-top:1px solid rgba(255,255,255,.08);background:#111114}',
    'body.gm-active #mouseDock,body.gm-active #dockKeyboard,body.gm-active #keyBar,body.gm-active #softKeyboard,body.gm-active #revealBar,body.gm-active #toolbar{display:none!important}',
    'body.gm-camera #touchCursor{display:none!important}'
  ].join('\n');

  // ------------------------------------------------------------------ мост и вьюер

  /** Calls a method of the app, if this app has it. */
  function app(method, value) {
    try {
      var a = window.TailRemoteApp;
      if (a && typeof a[method] === 'function') a[method](value);
    } catch (e) { /* мост недоступен */ }
  }

  function focusStage() {
    var stage = document.getElementById('stage');
    if (stage) stage.focus({ preventScroll: true });
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('gmShow');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 2600);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    toastEl.classList.remove('gmShow');
  }

  // ------------------------------------------------------------------ удержание клавиш

  function sendBinding(canon, down) {
    var p = parseBinding(canon);
    if (!p) return;
    if (p.type === 'mouse') host.button(p.button, down);
    else host.key(p.code, down);
  }

  function lift(canon) {
    clearTimeout(liftTimers[canon]);
    delete liftTimers[canon];
    sendBinding(canon, false);
  }

  function liftWaiting() {
    Object.keys(liftTimers).forEach(lift);
  }

  function acquireBinding(canon) {
    var n = holdCounts[canon] || 0;
    holdCounts[canon] = n + 1;
    if (n > 0) return;
    if (liftTimers[canon]) lift(canon);
    pressedAt[canon] = Date.now();
    sendBinding(canon, true);
  }

  function releaseBinding(canon) {
    var n = holdCounts[canon] || 0;
    if (n > 1) {
      holdCounts[canon] = n - 1;
      return;
    }
    delete holdCounts[canon];
    if (n < 1) return;
    var wait = MIN_PRESS_MS - (Date.now() - pressedAt[canon]);
    if (wait > 0) liftTimers[canon] = setTimeout(function () { lift(canon); }, wait);
    else sendBinding(canon, false);
  }

  function setHold(owner, binding, on) {
    var canon = null;
    if (on && binding) {
      var parsed = typeof binding === 'string' ? parseBinding(binding) : binding;
      if (parsed) canon = parsed.type === 'mouse' ? 'mouse:' + parsed.button : 'key:' + parsed.code;
    }
    var prev = holdOwners[owner] || null;
    if (prev === canon) {
      if (!on && prev) {
        delete holdOwners[owner];
        releaseBinding(prev);
      }
      return;
    }
    if (prev) {
      delete holdOwners[owner];
      releaseBinding(prev);
    }
    if (on && canon) {
      holdOwners[owner] = canon;
      acquireBinding(canon);
    }
  }

  function endStickVisual() {
    stickPointerId = null;
    stickCenter = null;
    if (knobEl) knobEl.style.transform = 'translate(-50%, -50%)';
    if (stickEl) stickEl.classList.remove('gmStickActive');
  }

  function releaseAllHolds() {
    Object.keys(liftTimers).forEach(function (canon) { clearTimeout(liftTimers[canon]); });
    liftTimers = {};
    holdCounts = {};
    holdOwners = {};
    host.release();
    if (buttonsEl) {
      var pressed = buttonsEl.querySelectorAll('.gmPressed');
      for (var k = 0; k < pressed.length; k++) pressed[k].classList.remove('gmPressed');
    }
    endStickVisual();
    resetGesture();
  }

  // ------------------------------------------------------------------ экранные кнопки

  function findButton(id) {
    for (var i = 0; i < state.buttons.length; i++) {
      if (state.buttons[i].id === id) return state.buttons[i];
    }
    return null;
  }

  function renderButtons() {
    if (!buttonsEl) return;
    buttonsEl.innerHTML = '';
    for (var i = 0; i < state.buttons.length; i++) {
      (function (b) {
        var el = document.createElement('button');
        el.type = 'button';
        el.className = 'gmBtn';
        el.setAttribute('data-gm-id', b.id);
        el.setAttribute('aria-label', b.label || labelForBinding(b.binding));
        el.textContent = b.label || labelForBinding(b.binding);
        el.style.left = (b.x * 100).toFixed(2) + '%';
        el.style.top = (b.y * 100).toFixed(2) + '%';
        el.style.width = b.size + 'px';
        el.style.height = b.size + 'px';
        el.style.opacity = String(b.opacity);
        el.style.fontSize = Math.max(10, Math.min(20, Math.round(b.size * 0.2))) + 'px';
        bindButtonPointer(el, b.id);
        buttonsEl.appendChild(el);
      })(state.buttons[i]);
    }
  }

  function bindButtonPointer(el, id) {
    el.addEventListener('pointerdown', function (e) {
      if (!active || !connected || settingsOpen) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      if (layoutMode) {
        startButtonDrag(e, id, el);
        return;
      }
      if (el.classList.contains('gmPressed')) return; // второй палец на той же кнопке — игнорируем
      var b = findButton(id);
      if (!b) return;
      try {
        el.setPointerCapture(e.pointerId);
      } catch (err) { /* ignore */ }
      el.classList.add('gmPressed');
      setHold('btn:' + id, b.binding, true);
      // «Нажать и вести»: при зажатой кнопке свайп вращает камеру или двигает курсор.
      var lastX = e.clientX;
      var lastY = e.clientY;
      function move(ev) {
        if (ev.pointerId !== e.pointerId) return;
        var dx = ev.clientX - lastX;
        var dy = ev.clientY - lastY;
        lastX = ev.clientX;
        lastY = ev.clientY;
        if (!b.dragLook || (dx === 0 && dy === 0)) return;
        if (state.aim === 'camera') look(dx, dy);
        else host.nudge(dx * state.lookSensitivity, dy * state.lookSensitivity);
      }
      var finished = false;
      function finish(ev) {
        if (ev && ev.pointerId != null && ev.pointerId !== e.pointerId) return;
        if (finished) return;
        finished = true;
        el.classList.remove('gmPressed');
        setHold('btn:' + id, null, false);
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', finish);
        el.removeEventListener('pointercancel', finish);
        el.removeEventListener('lostpointercapture', finish);
      }
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', finish);
      el.addEventListener('pointercancel', finish);
      el.addEventListener('lostpointercapture', finish);
    });
  }

  function startButtonDrag(e, id, el) {
    var b = findButton(id);
    if (!b) return;
    try {
      el.setPointerCapture(e.pointerId);
    } catch (err) { /* ignore */ }
    var startX = e.clientX;
    var startY = e.clientY;
    var origX = b.x;
    var origY = b.y;
    el.classList.add('gmDragging');
    function move(ev) {
      if (ev.pointerId !== e.pointerId) return;
      ev.preventDefault();
      var w = window.innerWidth || 1;
      var h = window.innerHeight || 1;
      var nx = clamp(origX + (ev.clientX - startX) / w, 0.04, 0.96);
      var ny = clamp(origY + (ev.clientY - startY) / h, 0.06, 0.94);
      b.x = nx;
      b.y = ny;
      el.style.left = (nx * 100).toFixed(2) + '%';
      el.style.top = (ny * 100).toFixed(2) + '%';
    }
    function end(ev) {
      if (ev && ev.pointerId != null && ev.pointerId !== e.pointerId) return;
      el.classList.remove('gmDragging');
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      el.removeEventListener('lostpointercapture', end);
      saveState();
    }
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
  }

  // ------------------------------------------------------------------ жесты экрана и джойстик

  function playing() {
    return active && connected && !settingsOpen && !layoutMode;
  }

  function look(dx, dy) {
    var scale = state.lookSensitivity * LOOK_SENS_SCALE;
    host.turn(dx * scale, dy * scale);
  }

  function click(button) {
    setHold('gesture:tap', 'mouse:' + button, true);
    setHold('gesture:tap', null, false); // lifted after MIN_PRESS_MS
  }

  function resetGesture() {
    clearTimeout(fingerTimer);
    setHold('gesture', null, false);
    finger = secondFinger = null;
    tapped.at = 0;
  }

  function setupGestures() {
    var el = gestureEl;

    function capture(e) {
      try {
        el.setPointerCapture(e.pointerId);
      } catch (err) { /* ignore */ }
    }

    el.addEventListener('pointerdown', function (e) {
      if (!playing()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      var camera = state.aim === 'camera';
      if (finger) {
        if (camera || finger.mode !== 'tap') return;
        clearTimeout(fingerTimer);
        finger.mode = 'two';
        secondFinger = { id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY };
        capture(e);
        return;
      }
      if (!camera && !host.inside(e.clientX, e.clientY)) return;
      var again = Date.now() - tapped.at < DOUBLE_TAP_MS &&
        Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) < DOUBLE_TAP_PX;
      liftWaiting();
      finger = { id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, at: Date.now(), mode: 'tap' };
      capture(e);
      if (camera) return;
      if (!again) {
        tapped.x = e.clientX;
        tapped.y = e.clientY;
        host.pointTo(e.clientX, e.clientY);
      }
      fingerTimer = setTimeout(function () {
        finger.mode = 'move';
        setHold('gesture', 'mouse:0', true);
      }, GESTURE_HOLD_MS);
    });

    el.addEventListener('pointermove', function (e) {
      var f = finger && finger.id === e.pointerId ? finger
        : secondFinger && secondFinger.id === e.pointerId ? secondFinger : null;
      if (!f) return;
      e.preventDefault();
      e.stopPropagation();
      var dx = e.clientX - f.x;
      var dy = e.clientY - f.y;
      f.x = e.clientX;
      f.y = e.clientY;
      if (finger.mode === 'tap' || finger.mode === 'two') {
        if (Math.hypot(f.x - f.startX, f.y - f.startY) > GESTURE_SLOP) {
          clearTimeout(fingerTimer);
          finger.mode = finger.mode === 'two' ? 'scroll' : 'move';
        } else if (state.aim !== 'camera') {
          return; // the camera turns from the first pixel
        }
      }
      if (finger.mode === 'scroll') host.scroll(-dx, -dy); // both fingers do this: twice their speed
      else if (state.aim === 'camera') look(dx, dy);
      else host.pointTo(e.clientX, e.clientY);
    });

    function end(e) {
      if (!finger || (e.pointerId !== finger.id && !(secondFinger && e.pointerId === secondFinger.id))) return;
      var mode = finger.mode;
      var tooLong = state.aim === 'camera' && Date.now() - finger.at > GESTURE_TAP_MS;
      resetGesture();
      if (e.type !== 'pointerup') return;
      if (mode === 'two') click(2);
      else if (mode === 'tap' && !tooLong) {
        click(0);
        tapped.at = Date.now();
      }
    }

    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
  }

  function applyStickStyle() {
    if (!stickEl) return;
    var s = state.joystick.size;
    stickEl.style.width = s + 'px';
    stickEl.style.height = s + 'px';
    stickEl.style.opacity = String(state.joystick.opacity);
  }

  function endStick() {
    endStickVisual();
    setHold('stick:up', null, false);
    setHold('stick:down', null, false);
    setHold('stick:left', null, false);
    setHold('stick:right', null, false);
  }

  function updateStick(e) {
    if (!stickCenter) return;
    var dx = e.clientX - stickCenter.x;
    var dy = e.clientY - stickCenter.y;
    var dist = Math.hypot(dx, dy);
    var max = stickCenter.radius;
    if (dist > max && dist > 0) {
      dx = (dx / dist) * max;
      dy = (dy / dist) * max;
      dist = max;
    }
    if (knobEl) {
      knobEl.style.transform = 'translate(-50%,-50%) translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
    }
    var dead = max * 0.32;
    var keys = state.joystick.keys;
    var up = dy < -dead;
    var down = dy > dead;
    var left = dx < -dead;
    var right = dx > dead;
    setHold('stick:up', up && keys.up ? 'key:' + keys.up : null, up);
    setHold('stick:down', down && keys.down ? 'key:' + keys.down : null, down);
    setHold('stick:left', left && keys.left ? 'key:' + keys.left : null, left);
    setHold('stick:right', right && keys.right ? 'key:' + keys.right : null, right);
  }

  function setupStick() {
    stickEl.addEventListener('pointerdown', function (e) {
      if (!playing()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (stickPointerId !== null) return;
      e.preventDefault();
      e.stopPropagation();
      stickPointerId = e.pointerId;
      try {
        stickEl.setPointerCapture(e.pointerId);
      } catch (err) { /* ignore */ }
      var r = stickEl.getBoundingClientRect();
      stickCenter = {
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
        radius: Math.max(18, r.width / 2 - 6)
      };
      stickEl.classList.add('gmStickActive');
      updateStick(e);
    });
    stickEl.addEventListener('pointermove', function (e) {
      if (e.pointerId !== stickPointerId) return;
      e.preventDefault();
      e.stopPropagation();
      updateStick(e);
    });
    function end(ev) {
      if (ev && ev.pointerId != null && ev.pointerId !== stickPointerId) return;
      endStick();
    }
    stickEl.addEventListener('pointerup', end);
    stickEl.addEventListener('pointercancel', end);
    stickEl.addEventListener('lostpointercapture', end);
  }

  // ------------------------------------------------------------------ переключатель режима

  function updateLayerClasses() {
    if (!layerEl) return;
    var camera = state.aim === 'camera';
    document.body.classList.toggle('gm-active', active);
    document.body.classList.toggle('gm-camera', active && camera);
    toggleEl.hidden = !connected;
    toggleEl.setAttribute('aria-pressed', active ? 'true' : 'false');
    toggleEl.title = active
      ? T('Game mode is on (long press for settings)')
      : T('Game mode (long press while on for settings)');
    aimEl.hidden = !playing();
    aimEl.innerHTML = camera ? CAMERA_SVG : CURSOR_SVG;
    layerEl.classList.toggle('gmOn', playing());
    layerEl.classList.toggle('gmLayout', active && connected && layoutMode);
  }

  function switchAim() {
    releaseAllHolds();
    state.aim = state.aim === 'camera' ? 'cursor' : 'camera';
    saveState();
    updateLayerClasses();
    showToast(state.aim === 'camera' ? T('Camera: swipe to look around') : T('Cursor: tap where you want to click'));
  }

  function setupToggle() {
    toggleEl.addEventListener('contextmenu', function (e) {
      e.preventDefault();
    });
    toggleEl.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      if (togglePointerId !== null) return;
      togglePointerId = e.pointerId;
      toggleLongFired = false;
      try {
        toggleEl.setPointerCapture(e.pointerId);
      } catch (err) { /* ignore */ }
      toggleEl.classList.add('gmHolding');
      if (toggleTimer) clearTimeout(toggleTimer);
      toggleTimer = setTimeout(function () {
        toggleTimer = null;
        if (active) {
          toggleLongFired = true;
          openSettings();
        }
      }, LONG_PRESS_MS);
    });
    function finishPointer(e, cancelled) {
      if (e && e.pointerId != null && e.pointerId !== togglePointerId) return;
      if (togglePointerId === null) return;
      togglePointerId = null;
      if (toggleTimer) {
        clearTimeout(toggleTimer);
        toggleTimer = null;
      }
      toggleEl.classList.remove('gmHolding');
      if (cancelled) {
        toggleLongFired = false;
        return;
      }
      if (toggleLongFired) {
        toggleLongFired = false;
        return;
      }
      if (active) exitGameMode();
      else enterGameMode();
    }
    toggleEl.addEventListener('pointerup', function (e) {
      finishPointer(e, false);
    });
    toggleEl.addEventListener('pointercancel', function (e) {
      finishPointer(e, true);
    });
    toggleEl.addEventListener('lostpointercapture', function (e) {
      if (togglePointerId !== null) finishPointer(e, true);
    });
  }

  // ------------------------------------------------------------------ сборка DOM

  function initDom() {
    if (document.getElementById('gmToggle')) return true;
    if (!document.body) return false;

    var style = document.createElement('style');
    style.id = 'gmCss';
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);

    toggleEl = document.createElement('button');
    toggleEl.type = 'button';
    toggleEl.id = 'gmToggle';
    toggleEl.setAttribute('aria-label', T('Game mode'));
    toggleEl.setAttribute('aria-pressed', 'false');
    toggleEl.title = T('Game mode (long press while on for settings)');
    toggleEl.innerHTML = GAMEPAD_SVG;
    document.body.appendChild(toggleEl);

    aimEl = document.createElement('button');
    aimEl.type = 'button';
    aimEl.id = 'gmAim';
    aimEl.setAttribute('aria-label', T('Switch between cursor and camera'));
    aimEl.addEventListener('pointerdown', function (e) {
      e.preventDefault(); // the viewer keeps the focus
      switchAim();
    });
    document.body.appendChild(aimEl);

    layerEl = document.createElement('div');
    layerEl.id = 'gmLayer';
    layerEl.setAttribute('aria-hidden', 'true');
    layerEl.innerHTML =
      '<div id="gmGesture" aria-hidden="true"></div>' +
      '<div id="gmButtons"></div>' +
      '<div id="gmStick" role="application" aria-label="' + T('Virtual joystick') + '"><div class="gmKnob"></div></div>' +
      '<div id="gmLayoutBar"><span>' + T('Drag the buttons') + '</span><button type="button" id="gmLayoutDone">' + T('Done') + '</button></div>';
    document.body.appendChild(layerEl);

    gestureEl = document.getElementById('gmGesture');
    buttonsEl = document.getElementById('gmButtons');
    stickEl = document.getElementById('gmStick');
    knobEl = stickEl.querySelector('.gmKnob');
    layoutDoneEl = document.getElementById('gmLayoutDone');

    settingsEl = document.createElement('div');
    settingsEl.id = 'gmSettings';
    settingsEl.setAttribute('role', 'dialog');
    settingsEl.setAttribute('aria-modal', 'true');
    settingsEl.setAttribute('aria-label', T('Game mode settings'));
    settingsEl.innerHTML =
      '<div class="gmSheet">' +
      '<div class="gmHead"><h2>' + T('Game mode settings') + '</h2>' +
      '<button type="button" class="gmClose" id="gmSettingsClose" aria-label="' + T('Close') + '">✕</button></div>' +
      '<div class="gmBody" id="gmSettingsBody"></div>' +
      '<div class="gmFoot">' +
      '<button type="button" class="gmBtnBase" id="gmLayoutOpen">' + T('Arrange buttons') + '</button>' +
      '<button type="button" class="gmBtnBase gmPrimary" id="gmSettingsDone">' + T('Done') + '</button>' +
      '</div></div>';
    document.body.appendChild(settingsEl);
    settingsBodyEl = document.getElementById('gmSettingsBody');

    toastEl = document.createElement('div');
    toastEl.id = 'gmToast';
    toastEl.setAttribute('role', 'status');
    document.body.appendChild(toastEl);

    document.getElementById('gmSettingsClose').addEventListener('click', function () {
      closeSettings();
    });
    document.getElementById('gmSettingsDone').addEventListener('click', function () {
      closeSettings();
    });
    document.getElementById('gmLayoutOpen').addEventListener('click', function () {
      enterLayoutMode();
    });
    layoutDoneEl.addEventListener('click', function () {
      exitLayoutMode(true);
    });
    layerEl.addEventListener('contextmenu', function (e) {
      e.preventDefault();
    });

    setupToggle();
    setupGestures();
    setupStick();
    applyStickStyle();
    renderButtons();
    updateLayerClasses();
    return true;
  }

  // ------------------------------------------------------------------ настройки

  function ensureSelectOption(sel, value, label) {
    for (var i = 0; i < sel.options.length; i++) {
      if (sel.options[i].value === value) return;
    }
    var opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label || value;
    sel.appendChild(opt);
  }

  function fillBindingSelect(sel, value) {
    for (var i = 0; i < KEY_OPTIONS.length; i++) {
      var opt = document.createElement('option');
      opt.value = KEY_OPTIONS[i][0];
      opt.textContent = KEY_OPTIONS[i][1];
      sel.appendChild(opt);
    }
    ensureSelectOption(sel, value, labelForBinding(value));
    sel.value = value;
  }

  function fillJoyKeySelect(sel, value) {
    for (var i = 0; i < KEY_OPTIONS.length; i++) {
      if (KEY_OPTIONS[i][0].indexOf('key:') !== 0) continue;
      var code = KEY_OPTIONS[i][0].slice(4);
      var opt = document.createElement('option');
      opt.value = code;
      opt.textContent = KEY_OPTIONS[i][1];
      sel.appendChild(opt);
    }
    if (value) ensureSelectOption(sel, value, labelForBinding('key:' + value));
    sel.value = value || 'KeyW';
  }

  function cancelCapture() {
    if (captureHandler) {
      window.removeEventListener('keydown', captureHandler, true);
      captureHandler = null;
    }
    if (captureTimer) {
      clearTimeout(captureTimer);
      captureTimer = null;
    }
    if (captureBtnEl) {
      captureBtnEl.classList.remove('gmCapturing');
      captureBtnEl.textContent = T('From keyboard');
      captureBtnEl = null;
    }
  }

  function startCapture(btnEl, b, keySel) {
    cancelCapture();
    captureBtnEl = btnEl;
    btnEl.classList.add('gmCapturing');
    btnEl.textContent = T('Press a key…');
    captureHandler = function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      var code = codeFromKeyEvent(e);
      cancelCapture();
      if (!code || code === 'Escape') return;
      b.binding = 'key:' + code;
      saveState();
      ensureSelectOption(keySel, b.binding, labelForBinding(b.binding));
      keySel.value = b.binding;
      renderButtons();
    };
    captureTimer = setTimeout(function () {
      cancelCapture();
    }, 8000);
    window.addEventListener('keydown', captureHandler, true);
  }

  function fmtSens(v) {
    return (Math.round(v * 100) / 100).toFixed(2) + '×';
  }

  function renderLookSection(body) {
    var sec = mk('section', 'gmSec');
    sec.appendChild(mk('h3', null, T('Controls & camera')));
    var valueEl = mk('span', 'gmRowValue', fmtSens(state.lookSensitivity));
    var row = mk('div', 'gmRow');
    row.appendChild(mk('span', 'gmRowLabel', T('Look sensitivity')));
    row.appendChild(mkRange(0.2, 5, 0.05, state.lookSensitivity, function (val) {
      state.lookSensitivity = numVal(val, 1, 0.2, 5);
      valueEl.textContent = fmtSens(state.lookSensitivity);
      saveState();
    }));
    row.appendChild(valueEl);
    sec.appendChild(row);

    sec.appendChild(mk('p', 'gmNote', T('The round button below the gamepad switches between cursor and camera.')));
    sec.appendChild(mk('p', 'gmNote', T('Cursor: tap to click; touch and hold to keep the left button down, then move to drag. Tap with two fingers to right-click, move two fingers to scroll.')));
    sec.appendChild(mk('p', 'gmNote', T('Camera: swipe to look around, tap to click.')));
    sec.appendChild(mk('p', 'gmNote', host.endless()
      ? T('On a Mac the camera turns without end, but it stands still while a mouse button is held down. If a game needs both at once, set that action to a key in the settings of the game and give the same key to a button here.')
      : T('On this computer the camera stops when the cursor reaches the edge of the screen. Only a Mac can turn it without end.')));
    body.appendChild(sec);
  }

  function renderStickSection(body) {
    var sec = mk('section', 'gmSec');
    sec.appendChild(mk('h3', null, T('Joystick (WASD by default)')));

    var sizeVal = mk('span', 'gmRowValue', state.joystick.size + ' px');
    var sizeRow = mk('div', 'gmRow');
    sizeRow.appendChild(mk('span', 'gmRowLabel', T('Size')));
    sizeRow.appendChild(mkRange(70, 240, 2, state.joystick.size, function (val) {
      state.joystick.size = intVal(val, 130, 70, 240);
      sizeVal.textContent = state.joystick.size + ' px';
      applyStickStyle();
      saveState();
    }));
    sizeRow.appendChild(sizeVal);
    sec.appendChild(sizeRow);

    var opVal = mk('span', 'gmRowValue', Math.round(state.joystick.opacity * 100) + '%');
    var opRow = mk('div', 'gmRow');
    opRow.appendChild(mk('span', 'gmRowLabel', T('Opacity')));
    opRow.appendChild(mkRange(0.15, 1, 0.05, state.joystick.opacity, function (val) {
      state.joystick.opacity = numVal(val, 0.5, 0.15, 1);
      opVal.textContent = Math.round(state.joystick.opacity * 100) + '%';
      applyStickStyle();
      saveState();
    }));
    opRow.appendChild(opVal);
    sec.appendChild(opRow);

    var dirs = [
      ['up', T('Up key')],
      ['down', T('Down key')],
      ['left', T('Left key')],
      ['right', T('Right key')]
    ];
    for (var i = 0; i < dirs.length; i++) {
      (function (d) {
        var row = mk('div', 'gmRow');
        row.appendChild(mk('span', 'gmRowLabel', d[1]));
        var sel = document.createElement('select');
        fillJoyKeySelect(sel, state.joystick.keys[d[0]]);
        sel.addEventListener('change', function () {
          if (!sel.value) return;
          state.joystick.keys[d[0]] = sel.value;
          saveState();
        });
        row.appendChild(sel);
        sec.appendChild(row);
      })(dirs[i]);
    }
    sec.appendChild(mk('p', 'gmNote', T('The joystick is in the bottom left corner. Tilting it presses the direction keys.')));
    body.appendChild(sec);
  }

  function renderButtonsSection(body) {
    var sec = mk('section', 'gmSec');
    sec.appendChild(mk('h3', null, T('On-screen buttons')));
    sec.appendChild(mk('p', 'gmNote', T('Hold a button on the screen to hold down its key. You can move the buttons in arrange mode. “Hold & drag”: while you hold the button, sliding your finger turns the camera at the look sensitivity set above.')));

    if (!state.buttons.length) {
      sec.appendChild(mk('p', 'gmEmpty', T('No buttons yet. Add your first one.')));
    }

    for (var i = 0; i < state.buttons.length; i++) {
      (function (b, index) {
        var card = mk('div', 'gmCard');
        var head = mk('div', 'gmCardHead');
        head.appendChild(mk('span', 'gmCardTitle', T('Button {n}', { n: index + 1 })));
        var del = mk('button', 'gmBtnBase gmDanger', T('Delete'));
        del.type = 'button';
        del.addEventListener('click', function () {
          state.buttons.splice(index, 1);
          saveState();
          renderButtons();
          renderSettings();
        });
        head.appendChild(del);
        card.appendChild(head);

        var rowL = mk('div', 'gmRow');
        rowL.appendChild(mk('span', 'gmRowLabel', T('Label')));
        var labelInp = document.createElement('input');
        labelInp.type = 'text';
        labelInp.value = b.label || '';
        labelInp.maxLength = 24;
        labelInp.placeholder = labelForBinding(b.binding);
        labelInp.addEventListener('input', function () {
          b.label = labelInp.value;
          saveState();
          renderButtons();
        });
        rowL.appendChild(labelInp);
        card.appendChild(rowL);

        var rowB = mk('div', 'gmRow');
        rowB.appendChild(mk('span', 'gmRowLabel', T('Key')));
        var ctrl = mk('div', 'gmKeyCtrl');
        var keySel = document.createElement('select');
        fillBindingSelect(keySel, b.binding);
        keySel.addEventListener('change', function () {
          b.binding = keySel.value;
          saveState();
          renderButtons();
        });
        ctrl.appendChild(keySel);
        var capBtn = mk('button', 'gmBtnBase gmCapture', T('From keyboard'));
        capBtn.type = 'button';
        capBtn.addEventListener('click', function () {
          startCapture(capBtn, b, keySel);
        });
        ctrl.appendChild(capBtn);
        rowB.appendChild(ctrl);
        card.appendChild(rowB);

        var sizeVal = mk('span', 'gmRowValue', b.size + ' px');
        var rowS = mk('div', 'gmRow');
        rowS.appendChild(mk('span', 'gmRowLabel', T('Size')));
        rowS.appendChild(mkRange(36, 130, 2, b.size, function (val) {
          b.size = intVal(val, 56, 36, 130);
          sizeVal.textContent = b.size + ' px';
          saveState();
          renderButtons();
        }));
        rowS.appendChild(sizeVal);
        card.appendChild(rowS);

        var opVal = mk('span', 'gmRowValue', Math.round(b.opacity * 100) + '%');
        var rowO = mk('div', 'gmRow');
        rowO.appendChild(mk('span', 'gmRowLabel', T('Opacity')));
        rowO.appendChild(mkRange(0.15, 1, 0.05, b.opacity, function (val) {
          b.opacity = numVal(val, 0.7, 0.1, 1);
          opVal.textContent = Math.round(b.opacity * 100) + '%';
          saveState();
          renderButtons();
        }));
        rowO.appendChild(opVal);
        card.appendChild(rowO);

        var rowDL = mk('div', 'gmRow');
        rowDL.appendChild(mk('span', 'gmRowLabel', T('Hold & drag')));
        var dlCheck = mk('label', 'gmCheck');
        var dlInp = document.createElement('input');
        dlInp.type = 'checkbox';
        dlInp.checked = !!b.dragLook;
        dlCheck.appendChild(dlInp);
        dlCheck.appendChild(mk('span', null, ''));
        rowDL.appendChild(dlCheck);
        card.appendChild(rowDL);
        dlInp.addEventListener('change', function () {
          b.dragLook = !!dlInp.checked;
          saveState();
        });

        sec.appendChild(card);
      })(state.buttons[i], i);
    }

    var actions = mk('div', 'gmActions');
    var addBtn = mk('button', 'gmBtnBase', T('+ Add button'));
    addBtn.type = 'button';
    addBtn.addEventListener('click', function () {
      if (state.buttons.length >= MAX_BUTTONS) {
        showToast(T('Button limit reached: {max}', { max: MAX_BUTTONS }));
        return;
      }
      addNewButton();
    });
    actions.appendChild(addBtn);
    var layoutBtn = mk('button', 'gmBtnBase', T('Arrange on screen'));
    layoutBtn.type = 'button';
    layoutBtn.addEventListener('click', function () {
      enterLayoutMode();
    });
    actions.appendChild(layoutBtn);
    sec.appendChild(actions);
    body.appendChild(sec);
  }

  function addNewButton() {
    if (state.buttons.length >= MAX_BUTTONS) return;
    var used = {};
    for (var i = 0; i < state.buttons.length; i++) used[state.buttons[i].binding] = true;
    var pool = [
      'key:KeyE', 'key:Space', 'key:KeyR', 'key:KeyF', 'key:KeyQ', 'key:KeyC', 'key:KeyG', 'key:KeyV',
      'key:KeyB', 'key:KeyZ', 'key:KeyX', 'key:Tab', 'key:ShiftLeft', 'key:ControlLeft', 'key:AltLeft',
      'key:Enter', 'key:Escape', 'key:Backspace', 'key:KeyT', 'key:KeyH', 'key:KeyJ', 'key:KeyK',
      'mouse:0', 'mouse:2', 'mouse:1', 'key:ArrowUp', 'key:ArrowDown', 'key:ArrowLeft', 'key:ArrowRight',
      'key:Digit1', 'key:Digit2', 'key:Digit3', 'key:Digit4', 'key:Digit5', 'key:F1', 'key:F2', 'key:F3'
    ];
    var binding = null;
    for (var j = 0; j < pool.length; j++) {
      if (!used[pool[j]]) {
        binding = pool[j];
        break;
      }
    }
    if (!binding) binding = 'key:Space';
    var n = state.buttons.length;
    var col = n % 3;
    var row = Math.floor(n / 3) % 4;
    state.buttons.push({
      id: 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      label: labelForBinding(binding),
      binding: binding,
      x: clamp(0.68 + col * 0.1, 0.04, 0.94),
      y: clamp(0.42 + row * 0.13, 0.06, 0.92),
      size: 56,
      opacity: 0.7,
      dragLook: false
    });
    saveState();
    renderButtons();
    renderSettings();
    try {
      settingsBodyEl.scrollTop = settingsBodyEl.scrollHeight;
    } catch (e) { /* ignore */ }
  }

  function renderSettings() {
    if (!settingsBodyEl) return;
    cancelCapture();
    settingsBodyEl.innerHTML = '';
    renderLookSection(settingsBodyEl);
    renderStickSection(settingsBodyEl);
    renderButtonsSection(settingsBodyEl);
  }

  // ------------------------------------------------------------------ настройки: открытие/закрытие

  function openSettings() {
    if (!active) {
      showToast(T('Turn on game mode first'));
      return;
    }
    if (settingsOpen) return;
    if (layoutMode) layoutMode = false;
    settingsOpen = true;
    hideToast();
    releaseAllHolds();
    renderSettings();
    if (settingsEl) settingsEl.classList.add('gmOpen');
    updateLayerClasses();
    try {
      if (settingsBodyEl) settingsBodyEl.scrollTop = 0;
    } catch (e) { /* ignore */ }
    app('overlay', true);
  }

  function closeSettings() {
    if (!settingsOpen) return;
    settingsOpen = false;
    cancelCapture();
    releaseAllHolds();
    if (settingsEl) settingsEl.classList.remove('gmOpen');
    updateLayerClasses();
    app('overlay', false);
    focusStage();
  }

  function enterLayoutMode() {
    if (!active || layoutMode) return;
    cancelCapture();
    settingsOpen = false;
    if (settingsEl) settingsEl.classList.remove('gmOpen');
    layoutMode = true;
    releaseAllHolds();
    renderButtons();
    updateLayerClasses();
    app('overlay', true);
    try {
      if (layoutDoneEl && layoutDoneEl.focus) layoutDoneEl.focus({ preventScroll: true });
    } catch (e) { /* ignore */ }
  }

  function exitLayoutMode(reopen) {
    if (!layoutMode) return;
    layoutMode = false;
    saveState();
    renderButtons();
    if (reopen && active) {
      settingsOpen = true;
      renderSettings();
      if (settingsEl) settingsEl.classList.add('gmOpen');
      app('overlay', true);
    } else {
      settingsOpen = false;
      if (settingsEl) settingsEl.classList.remove('gmOpen');
      app('overlay', false);
    }
    updateLayerClasses();
  }

  // ------------------------------------------------------------------ вход и выход из игрового режима

  function enterGameMode() {
    if (active || !connected) return;
    active = true;
    if (document.activeElement) document.activeElement.blur(); // closes the viewer's keyboard
    focusStage();
    host.start();
    app('gameMode', true);
    renderButtons();
    applyStickStyle();
    updateLayerClasses();
    showToast(T('Game mode is on. Hold the gamepad button for settings.'));
  }

  function exitGameMode() {
    if (!active) return;
    cancelCapture();
    releaseAllHolds();
    active = false;
    settingsOpen = false;
    layoutMode = false;
    settingsEl.classList.remove('gmOpen');
    updateLayerClasses();
    app('overlay', false);
    app('gameMode', false);
    showToast(T('Game mode off'));
  }

  // ------------------------------------------------------------------ кнопка «Назад» Android

  var previousClose = window.__trCloseSettings;
  window.__trCloseSettings = function () {
    if (layoutMode) exitLayoutMode(true);
    else if (settingsOpen) closeSettings();
    else if (active && !document.querySelector('#trSettingsRoot.trOpen')) exitGameMode();
    else if (typeof previousClose === 'function') previousClose();
  };

  // ------------------------------------------------------------------ запуск

  function checkConnection() {
    if (host.live() === connected) return;
    connected = !connected;
    if (!connected) releaseAllHolds();
    else if (active) host.start();
    updateLayerClasses();
  }

  var bootAttempts = 0;
  function boot() {
    if (!document.body) {
      if (bootAttempts++ < 100) setTimeout(boot, 200);
      return;
    }
    if (!initDom()) return;
    checkConnection();
    setInterval(checkConnection, 500);
    window.addEventListener('resize', function () {
      if (active) releaseAllHolds();
    });
    window.addEventListener('blur', function () {
      if (active) releaseAllHolds();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && active) releaseAllHolds();
    });
    window.addEventListener('pagehide', function () {
      if (active) releaseAllHolds();
    });
  }
  boot();
})();
