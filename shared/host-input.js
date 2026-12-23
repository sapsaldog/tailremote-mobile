/*
 * TailRemote apps — mouse and keyboard input for the computer, sent from a script in the
 * official viewer. game-mode.js uses it.
 *
 * Nearly everything is given to the viewer as the mouse, wheel and key events that a browser on
 * a computer creates. The viewer does the rest and keeps track of what is held down.
 *
 * Turning the camera of a game needs more. The official hosts take positions, not distances, so
 * the pointer would stop at the edge of the screen. But the Mac host tells each program how far
 * the pointer went since the last position it was given, and a frame "mouse button 9 up" gives it
 * a position and does nothing else, because there is no such button. So each step is a pair:
 * "button 9 up" in the middle of the screen, then a move to the middle + step. The Mac host leaves
 * the distance out while a mouse button is held down: the camera does not turn then.
 *
 *   __trHostInput.live()           the screen of the computer is visible
 *   __trHostInput.start()          call it when the screen appears
 *   __trHostInput.inside(x, y)     this point of the page is on that screen
 *   __trHostInput.pointTo(x, y)    puts the pointer at a point of the page
 *   __trHostInput.nudge(dx, dy)    moves the pointer, in pixels of the page
 *   __trHostInput.turn(dx, dy)     turns the camera, in points of the computer's screen
 *   __trHostInput.endless()        true if turn() does not stop at the edge of the screen
 *   __trHostInput.button(n, down)  mouse button: 0 left, 1 middle, 2 right
 *   __trHostInput.key(code, down)  key, as in KeyboardEvent.code: "KeyW"
 *   __trHostInput.scroll(dx, dy)   turns the mouse wheel, in pixels of the page
 *   __trHostInput.release()        lifts every button and key, also after the connection was lost
 */
(function () {
  'use strict';

  if (window.__trHostInput || !window.RTCDataChannel) return;

  var NO_BUTTON = 9;
  var MIDDLE = 32768;               // of 0..65535, which stands for the width or height of the screen
  var OUTSIDE_PX = 16;              // a touch this far beside the picture still counts
  var MAX_WAITING_BYTES = 256;      // on a slow connection several steps go out as one

  var pos = { x: 0.5, y: 0.5 };     // the pointer on the computer's screen, 0..1
  var buttons = 0;                  // like MouseEvent.buttons
  var keys = {};                    // codes of the keys held down
  var mac = false;
  var size = { width: 1440, height: 900 }; // of the computer's screen, in points
  var rest = { x: 0, y: 0 };        // turns not sent yet
  var turnTimer = null;

  // The viewer's reliable data channel. It is known only after a frame of ours went through it.
  var channel = null;
  var readAt = 0;                   // when the host was asked for the size of its screen
  var settledAt = 0;
  var hovered = true;               // the viewer may still repeat the last position of the pointer

  // ---------------------------------------------------------------- the page

  function byId(id) {
    return document.getElementById(id);
  }

  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }

  /** Where the viewer shows the screen of the computer; null without a picture. */
  function picture() {
    var video = byId('screen');
    if (!video || !video.srcObject || !video.videoWidth || !byId('stage')) return null;
    var r = video.getBoundingClientRect();
    return r.width > 2 && r.height > 2 ? r : null;
  }

  function live() {
    var connection = byId('connection'); // covers the picture while the viewer connects
    if (connection && !connection.hidden && getComputedStyle(connection).display !== 'none') return false;
    if (channel && channel.readyState !== 'open') return false; // a new session begins behind the old picture
    return Boolean(picture());
  }

  function modifier(name) {
    return Boolean(keys[name + 'Left'] || keys[name + 'Right']);
  }

  function eventInit(more) {
    var init = {
      bubbles: true,
      cancelable: true,
      view: window,
      shiftKey: modifier('Shift'),
      ctrlKey: modifier('Control'),
      altKey: modifier('Alt'),
      metaKey: modifier('Meta')
    };
    for (var name in more) init[name] = more[name];
    return init;
  }

  /** Dispatches a mouse or wheel event where the pointer is, or as near as the visible part allows. */
  function pointerEvent(Type, type, more) {
    var p = picture();
    if (!p) return;
    var s = byId('stage').getBoundingClientRect();
    var init = eventInit(more);
    init.clientX = clamp(Math.round(p.left + pos.x * (p.width - 1)),
      Math.ceil(Math.max(p.left, s.left)), Math.ceil(Math.min(p.right, s.right)) - 1);
    init.clientY = clamp(Math.round(p.top + pos.y * (p.height - 1)),
      Math.ceil(Math.max(p.top, s.top)), Math.ceil(Math.min(p.bottom, s.bottom)) - 1);
    init.buttons = buttons;
    byId('stage').dispatchEvent(new Type(type, init));
  }

  // ---------------------------------------------------------------- pointer, buttons, keys

  function move() {
    if (!buttons) hovered = true;
    pointerEvent(MouseEvent, 'mousemove', {});
  }

  function inside(x, y) {
    var p = picture();
    return Boolean(p) && x > p.left - OUTSIDE_PX && x < p.right + OUTSIDE_PX &&
      y > p.top - OUTSIDE_PX && y < p.bottom + OUTSIDE_PX;
  }

  function pointTo(x, y) {
    var p = picture();
    if (!p) return;
    pos.x = clamp((x - p.left) / (p.width - 1), 0, 1);
    pos.y = clamp((y - p.top) / (p.height - 1), 0, 1);
    move();
  }

  function nudge(dx, dy) {
    var p = picture();
    if (!p) return;
    pos.x = clamp(pos.x + dx / p.width, 0, 1);
    pos.y = clamp(pos.y + dy / p.height, 0, 1);
    move();
  }

  function button(n, down) {
    var bit = [1, 4, 2][n];
    if (!bit || Boolean(buttons & bit) === down) return;
    buttons ^= bit;
    pointerEvent(MouseEvent, down ? 'mousedown' : 'mouseup', { button: n });
  }

  function key(code, down) {
    if (Boolean(keys[code]) === down || !byId('stage')) return;
    if (down) keys[code] = true;
    else delete keys[code];
    byId('stage').dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', {
      bubbles: true, cancelable: true, view: window, code: code
    }));
  }

  function scroll(dx, dy) {
    pointerEvent(WheelEvent, 'wheel', { deltaX: dx, deltaY: dy });
  }

  function release() {
    clearTimeout(turnTimer);
    turnTimer = null;
    rest.x = rest.y = 0;
    Object.keys(keys).forEach(function (code) { key(code, false); });
    for (var n = 0; n < 3; n++) button(n, false);
    if (channel && channel.readyState !== 'open') channel = null;
  }

  // ---------------------------------------------------------------- the camera

  var send = RTCDataChannel.prototype.send;
  RTCDataChannel.prototype.send = function (data) {
    if (this !== channel && this.label === 'input' && isEmptyScroll(data)) {
      channel = this;
      readHost();
    }
    return send.apply(this, arguments);
  };

  /** The frame settle() makes the viewer send. A viewer with another kind of frames never gets here. */
  function isEmptyScroll(data) {
    if (!(data instanceof ArrayBuffer) || data.byteLength !== 15) return false;
    var frame = new DataView(data);
    return frame.getUint8(0) === 4 && frame.getUint8(2) === 3 && !frame.getFloat32(7) && !frame.getFloat32(11);
  }

  /**
   * Scrolls by nothing. The viewer first repeats the last position of the pointer on its reliable
   * channel, so that no late copy of it gets between two steps, and shows us that channel.
   */
  function settle() {
    settledAt = Date.now();
    hovered = false;
    scroll(0, 0);
  }

  function readHost() {
    readAt = Date.now();
    fetch('/api/status', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (status) {
        var displays = status.displays || [];
        var chosen = localStorage.getItem('tailremote.lastDisplay');
        var display = displays.filter(function (d) { return String(d.id) === chosen; })[0] || displays[0];
        mac = status.platform === 'macos';
        if (display && display.width > 0 && display.height > 0) size = { width: display.width, height: display.height };
      })
      .catch(function () { /* the camera then stops at the edge of the screen */ });
  }

  // The picture has another size: another display was chosen, or a game has changed the resolution.
  document.addEventListener('resize', function (e) {
    if (channel && e.target === byId('screen')) readHost();
  }, true);

  function start() {
    channel = null;
    settle();
  }

  function endless() {
    if (!channel && picture() && Date.now() - settledAt > 1000) settle(); // the viewer was not ready the last time
    return mac && Boolean(channel) && channel.readyState === 'open';
  }

  function turn(dx, dy) {
    if (channel && Date.now() - readAt > 5000) readHost(); // two displays can have pictures of the same size
    rest.x += dx;
    rest.y += dy;
    if (!turnTimer) flushTurn();
  }

  function flushTurn() {
    turnTimer = null;
    var x = Math.round(rest.x);
    var y = Math.round(rest.y);
    if (!x && !y) return;
    if (buttons || !endless()) {
      var p = picture();
      if (p) nudge(rest.x * p.width / size.width, rest.y * p.height / size.height);
      rest.x = rest.y = 0;
      return;
    }
    if (channel.bufferedAmount < MAX_WAITING_BYTES) {
      if (hovered) settle();
      x = clamp(x, -Math.floor(size.width * 0.45), Math.floor(size.width * 0.45));
      y = clamp(y, -Math.floor(size.height * 0.45), Math.floor(size.height * 0.45));
      rest.x -= x;
      rest.y -= y;
      sendStep(x, y);
      if (!Math.round(rest.x) && !Math.round(rest.y)) return;
    }
    turnTimer = setTimeout(flushTurn, 8);
  }

  function sendStep(x, y) {
    var mods = (modifier('Shift') ? 1 : 0) | (modifier('Control') ? 2 : 0) |
      (modifier('Alt') ? 4 : 0) | (modifier('Meta') ? 8 : 0);
    var reset = new DataView(new ArrayBuffer(11)); // the number at the end stays 0: no check of the order
    reset.setUint8(0, 3);
    reset.setUint8(1, mods);
    reset.setUint8(2, NO_BUTTON);
    reset.setUint16(3, MIDDLE, true);
    reset.setUint16(5, MIDDLE, true);
    var step = new DataView(new ArrayBuffer(10));
    step.setUint8(0, 1);
    step.setUint8(1, mods);
    step.setUint16(2, MIDDLE + Math.round(x / (size.width - 1) * 65535), true);
    step.setUint16(4, MIDDLE + Math.round(y / (size.height - 1) * 65535), true);
    channel.send(reset.buffer);
    channel.send(step.buffer);
    pos.x = pos.y = 0.5; // the next click is in the middle too
  }

  window.__trHostInput = {
    live: live,
    start: start,
    inside: inside,
    pointTo: pointTo,
    nudge: nudge,
    turn: turn,
    endless: endless,
    button: button,
    key: key,
    scroll: scroll,
    release: release
  };
})();
