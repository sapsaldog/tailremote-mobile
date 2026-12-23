/*
 * What the scripts in shared/ have to do in the official viewer. run.mjs runs these.
 * t.open(options) opens a viewer (see viewer.mjs), t.ok(…) and t.near(…) note what is wrong and go
 * on, t.shot(viewer, name) keeps a picture if the runner was given a folder for them, t.webkit is
 * true if the viewer runs in WebKit.
 */
import { sleep } from './browser.mjs';
import { SIZES } from './viewer.mjs';

const STATE = 'tailremote.gameMode.v1'; // where game mode keeps its settings
const POINTS_PER_PIXEL = 2.5;           // camera: points of the computer's screen for each pixel of the finger

// ---------------------------------------------------------------- helpers

const moves = (events) => events.filter((e) => e.type === 'mouseMoved');
const sum = (events, name) => moves(events).reduce((n, e) => n + e[name], 0);
const downs = (events) => events.filter((e) => e.type === 'leftMouseDown');
const round = (n) => Math.round(n * 10) / 10;

/** Everything but moves and the empty scrolling of host-input.js, as text: "+KeyW leftMouseDown". */
const kinds = (events) => events.filter((e) => e.type !== 'mouseMoved' && !(e.type === 'scroll' && !e.dx && !e.dy))
  .map((e) => (e.type === 'key' ? (e.down ? '+' : '-') + e.code : e.type)).join(' ');

/** Settings of game mode for { storage }. buttons: { id: [binding, x, y, dragLook] } */
function game({ aim = 'cursor', buttons } = {}) {
  const list = buttons && Object.entries(buttons).map(([id, [binding, x, y, dragLook = false]]) => ({ id, label: id, binding, x, y, size: 60, opacity: 0.7, dragLook }));
  return { [STATE]: JSON.stringify({ aim, buttons: list }) };
}

async function startGame(v) {
  await v.tapOn('#gmToggle');
  await v.waitFor('#gmStick');
  await v.events();
}

/** The round button #gmAim switches between "cursor" and "camera". */
async function switchAim(v, camera) {
  await v.tapOn('#gmAim');
  await v.page.waitFor(camera ? 'Camera mode starts' : 'Cursor mode starts', (c) => document.body.classList.contains('gm-camera') === c, { ms: 1500, args: [camera] });
  await v.events();
}

/** Tilts the joystick up with this finger. */
async function walk(t, v, finger, what = 'joystick up') {
  const s = await v.box('#gmStick');
  v.put(finger, s.x, s.y);
  await v.slide({ [finger]: [[s.x, s.top + 8]] }, 60);
  const held = await v.waitHeld('KeyW');
  t.ok(held === 'KeyW', `${what}: pressed is "${held}"`);
}

/** Half a pixel of the page, in points of the computer's screen: DOM events have whole pixels. */
async function tolerance(v) {
  const r = await v.box('#screen');
  return 0.5 * v.screen.width / (r.right - r.left) + 0.6;
}

/** A free place on the picture for a finger that turns the camera, away from the controls. */
const freePlace = (v) => [Math.round(v.width * 0.45), Math.round(v.height * 0.3)];

/** Checks the amounts of a camera swipe over (dx, dy) pixels of the page. */
function checkTurn(t, what, events, dx, dy) {
  const m = moves(events);
  const want = [dx * POINTS_PER_PIXEL, dy * POINTS_PER_PIXEL];
  const got = [sum(events, 'dx'), sum(events, 'dy')];
  t.ok(Math.abs(got[0] - want[0]) <= 1.5 && Math.abs(got[1] - want[1]) <= 1.5, `${what}: turned by ${got.map(round)} instead of ${want.map(round)}`);
  const wrong = m.filter((e) => e.dx * want[0] < 0 || e.dy * want[1] < 0 || (!want[0] && Math.abs(e.dx) > 1) || (!want[1] && Math.abs(e.dy) > 1));
  t.ok(!wrong.length, `${what}: ${wrong.length} jumps, the first by ${wrong[0]?.dx}, ${wrong[0]?.dy}`);
  const others = kinds(events);
  t.ok(!others, `${what}: also sent ${others}`);
}

/** Turns the camera by a swipe over (dx, dy) pixels and checks the amounts. */
async function turn(t, v, what, dx, dy, ms = 150) {
  const [x, y] = freePlace(v);
  const from = [Math.round(x - dx / 2), Math.round(y - dy / 2)];
  await v.swipe(from, [from[0] + dx, from[1] + dy], ms);
  checkTurn(t, what, await v.events(), dx, dy);
}

/** Taps at a point of the computer's screen in cursor mode and checks the click. */
async function click(t, v, what, x, y) {
  await v.tap(...await v.at(x, y));
  const events = await v.events();
  const near = await tolerance(v);
  t.ok(kinds(events) === 'leftMouseDown leftMouseUp', `${what}: ${kinds(events) || 'nothing came'}`);
  t.near(downs(events)[0], { x, y }, near, what);
  t.near(events.find((e) => e.type === 'leftMouseUp'), { x, y }, near, `${what}, end`);
  return events;
}

// ---------------------------------------------------------------- cases

export const cases = {
  /** The bench itself: the viewer connects, with the scripts injected like in the two apps. */
  async connect(t) {
    for (const app of t.webkit ? ['iphone'] : ['android', 'iphone']) {
      const v = await t.open({ app });
      const frames = () => v.page.evaluate(() => document.getElementById('screen').getVideoPlaybackQuality().totalVideoFrames);
      const before = await frames();
      await sleep(400);
      t.ok(await frames() > before, `${app}: the picture stands still`);
      t.ok(await v.box('.trCorner'), `${app}: no round button for the settings`);
      t.ok((await v.calls('installed')).length === 1, `${app}: the app was not told that the scripts are there`);
      await t.shot(v, 'connect-' + app);
    }
  },

  /** The bench itself: what the viewer sends for its own touch input and the keyboard. */
  async viewer(t) {
    const v = await t.open({ storage: { 'tailremote.display.1': '{"touch":"direct"}' } });
    await v.events();
    for (const [x, y] of [[300, 200], [1400, 900]]) {
      await v.tap(...await v.at(x, y));
      await sleep(170); // the viewer waits this long for a second tap, for its zoom
      const events = await v.events();
      t.ok(kinds(events) === 'leftMouseDown leftMouseUp', `tap: ${kinds(events)}`);
      t.near(downs(events)[0], { x, y }, t.webkit ? 2.5 : 1, 'tap');
    }
    await v.page.evaluate(() => document.getElementById('stage').focus());
    await v.press('KeyA', 'a', 65);
    const events = await v.events();
    t.ok(kinds(events) === '+KeyA -KeyA', `key: ${kinds(events)}`);
    t.ok(await v.held() === '', 'something is still pressed');
  },

  /** The gamepad button is there only while there is a picture; it turns game mode on and off. */
  async button(t) {
    const v = await t.open({ hold: true });
    await sleep(600);
    t.ok(!await v.box('#gmToggle'), 'the button is there before the picture');
    v.letIn();
    await v.connected();
    for (const on of [true, false, true]) {
      await v.tapOn('#gmToggle');
      await sleep(100);
      t.ok(await v.hasClass('gm-active') === on, `a tap does not turn game mode ${on ? 'on' : 'off'}`);
      t.ok(Boolean(await v.box('#gmStick')) === on, `the joystick is ${on ? 'missing' : 'still there'}`);
    }
    const calls = (await v.calls('gameMode')).join();
    t.ok(calls === 'true,false,true', `calls of gameMode: ${calls}`);
  },

  /** Cursor: the pointer goes where the finger is; tap, hold, drag, two fingers. */
  async cursor(t) {
    const v = await t.open();
    await startGame(v);
    const near = await tolerance(v);
    for (const [x, y] of [[300, 200], [1200, 800], [760, 490]]) {
      const events = await click(t, v, 'tap', x, y);
      t.near(moves(events.slice(0, events.indexOf(downs(events)[0]))).at(-1), { x, y }, near, 'move before the tap');
      t.ok(downs(events)[0]?.clicks === 1, `tap: click number ${downs(events)[0]?.clicks}`);
    }

    await v.swipe(await v.at(300, 300), await v.at(1200, 700), 300);
    let events = await v.events();
    t.ok(!kinds(events), `swipe: also sent ${kinds(events)}`);
    t.near(moves(events)[0], { x: 300, y: 300 }, near, 'start of the swipe');
    t.near(moves(events).at(-1), { x: 1200, y: 700 }, near, 'end of the swipe');
    t.ok(moves(events).slice(1).every((e) => e.dx >= 0 && e.dy >= 0), 'swipe: the pointer goes back');

    await v.put(0, ...await v.at(400, 400));
    await sleep(200);
    t.ok(await v.held() === '', 'a finger that has just come down already holds the button');
    t.ok(await v.waitHeld('left') === 'left', `touch and hold: pressed is "${await v.held()}"`);
    await v.slide({ 0: [await v.at(900, 600)] }, 200);
    t.ok(await v.held() === 'left', `drag: pressed is "${await v.held()}"`);
    await v.lift(0);
    events = await v.events();
    t.near(downs(events)[0], { x: 400, y: 400 }, near, 'touch and hold');
    t.near(events.findLast((e) => e.type === 'leftMouseDragged'), { x: 900, y: 600 }, near, 'end of the drag');
    t.near(events.find((e) => e.type === 'leftMouseUp'), { x: 900, y: 600 }, near, 'drop');
    t.ok(await v.held() === '', `after the drag: pressed is "${await v.held()}"`);

    v.put(0, ...await v.at(500, 300));
    v.put(1, ...await v.at(800, 500));
    await sleep(60);
    v.lift(1);
    await v.lift(0);
    events = await v.events();
    t.ok(kinds(events) === 'rightMouseDown rightMouseUp', `tap with two fingers: ${kinds(events)}`);
    t.near(events.find((e) => e.type === 'rightMouseDown'), { x: 500, y: 300 }, near, 'tap with two fingers');

    const [a, b] = [await v.at(500, 700), await v.at(800, 700)];
    v.put(0, ...a);
    v.put(1, ...b);
    await v.slide({ 0: [[a[0], a[1] - 60]], 1: [[b[0], b[1] - 60]] }, 200);
    v.lift(1);
    await v.lift(0);
    events = await v.events();
    t.ok(!/Mouse/.test(kinds(events)), `two fingers moving: ${kinds(events)}`);
    const wheel = events.filter((e) => e.type === 'scroll').reduce((n, e) => n + e.dy, 0);
    t.ok(wheel < -60, `two fingers up: the wheel turned by ${wheel}`);

    const picture = await v.box('#screen');
    await v.tap(v.width * 0.45, picture.bottom + 60);
    events = await v.events();
    t.ok(!events.length, `a tap below the picture: ${kinds(events)} ${moves(events).length} moves`);
    await t.shot(v, 'cursor');
  },

  /** Cursor: two quick taps near each other are a double click, although a finger never hits the same point twice. */
  async 'double-tap'(t) {
    const v = await t.open();
    await startGame(v);
    const near = await tolerance(v);
    const pixels = 3.67; // points of the screen for each pixel of the page
    for (const [gap, x, y] of [[0, 200, 200], [8, 200, 500], [20, 200, 800], [40, 700, 200]]) {
      const from = (await v.at(x, y)).map(Math.round);
      await v.tap(...from);
      await sleep(70);
      await v.tap(from[0] + gap, from[1]);
      const events = await v.events();
      const what = `second tap ${gap} px beside`;
      const together = gap < 25;
      t.ok(kinds(events) === 'leftMouseDown leftMouseUp leftMouseDown leftMouseUp', `${what}: ${kinds(events)}`);
      t.ok(downs(events).map((e) => e.clicks).join() === (together ? '1,2' : '1,1'), `${what}: click numbers ${downs(events).map((e) => e.clicks)}`);
      t.near(downs(events)[0], { x, y }, near, `${what}, first click`);
      t.near(downs(events)[1], { x: x + (together ? 0 : gap * pixels), y }, near + 1, `${what}, second click`);
    }
    const from = await v.at(900, 700);
    await v.tap(...from);
    await sleep(70);
    await v.put(0, from[0] + 12, from[1]);
    t.ok(await v.waitHeld('left') === 'left', `touch and hold after a tap: pressed is "${await v.held()}"`);
    await v.slide({ 0: [await v.at(1300, 300)] }, 200);
    await v.lift(0);
    const events = await v.events();
    t.near(downs(events)[1], { x: 900, y: 700 }, 12 * pixels + near, 'drag after a tap');
    t.near(events.findLast((e) => e.type === 'leftMouseDragged'), { x: 1300, y: 300 }, near, 'end of the drag after a tap');
    t.near(events.findLast((e) => e.type === 'leftMouseUp'), { x: 1300, y: 300 }, near, 'drop after a tap');
  },

  /** Camera on a Mac: only amounts, the same in every direction and without an end. */
  async 'camera-mac'(t) {
    const v = await t.open();
    await startGame(v);
    const [x, y] = freePlace(v);

    // straight after moving the pointer, and W comes in the middle: the viewer repeats the last position
    // of the pointer for 0.2 s, and once more before the next key
    const s = await v.box('#gmStick');
    await v.swipe(await v.at(300, 300), await v.at(1300, 800), 200);
    await v.flush(0);
    v.taken = v.frames.length;
    await v.tapOn('#gmAim');
    v.put(0, x - 100, y);
    v.put(1, s.x, s.y);
    await v.slide({ 0: [[x - 20, y]] }, 150);
    await v.slide({ 0: [[x + 40, y]], 1: [[s.x, s.top + 8]] }, 80);
    t.ok(await v.waitHeld('KeyW') === 'KeyW', `joystick during the camera: pressed is "${await v.held()}"`);
    await v.slide({ 0: [[x + 100, y]] }, 80);
    await v.lift(0);
    let events = await v.events();
    checkTurn(t, 'right after cursor mode', events.filter((e) => e.type !== 'key'), 200, 0);
    for (const [what, dx, dy] of [['right', 200, 0], ['left', -200, 0], ['up', 0, -200], ['down', 0, 200], ['left and down', -150, 150], ['right and up', 150, -100]]) {
      await turn(t, v, what, dx, dy);
    }
    await turn(t, v, 'very fast', 240, 0, 30);
    await turn(t, v, 'slow', 40, 0, 1000);
    await turn(t, v, 'slow and short', 8, 0, 350);
    await v.lift(1);
    t.ok(await v.waitHeld('') === '', `joystick released: pressed is "${await v.held()}"`);
    await v.events();

    // far beyond the width of the screen, back and forth without lifting the finger
    const zigzag = [];
    for (let i = 0; i < 6; i++) zigzag.push([x + 120, y], [x + 120, y + 1], [x - 120, y + 1], [x - 120, y]);
    v.put(0, x - 120, y);
    await v.slide({ 0: zigzag }, 1000);
    await v.lift(0);
    events = await v.events();
    const way = moves(events).reduce((n, e) => n + Math.abs(e.dx), 0);
    t.ok(way > 2 * v.screen.width, `long swipe: only ${way} points`);
    t.ok(Math.abs(sum(events, 'dx')) <= 2, `there and back: ${sum(events, 'dx')} points are left over`);
    for (let i = 0; i < 5; i++) await v.swipe([x - 140, y], [x + 140, y], 80);
    checkTurn(t, 'five swipes to the right, wider than two screens', await v.events(), 5 * 280, 0);

    // a finger is never quite still: the tap clicks once in the middle, the camera moves by what the finger did
    for (const [dx, dy] of [[0, 0], [3, 2], [-6, 7], [9, 0]]) {
      v.put(0, x, y);
      if (dx || dy) await v.slide({ 0: [[x + dx, y + dy]] }, 60);
      await v.lift(0);
      events = await v.events();
      const what = `tap that slips by ${dx}, ${dy}`;
      t.ok(kinds(events) === 'leftMouseDown leftMouseUp', `${what}: ${kinds(events)}`);
      t.near(downs(events)[0], { x: v.screen.width / 2, y: v.screen.height / 2 }, 4, what);
      checkTurn(t, what, events.filter((e) => !/Mouse(Down|Up)/.test(e.type)), dx, dy);
    }
    await turn(t, v, 'after the taps', 100, 50);
    t.ok(v.host.unknown.every((f) => f.button === 9 && !f.down), 'frames that no host knows');
  },

  /** Camera on a Mac while a mouse button is held: the pointer is dragged, and the camera goes on exactly afterwards. */
  async 'camera-button'(t) {
    const v = await t.open({ storage: game({ aim: 'camera' }) });
    await startGame(v);
    const [x, y] = freePlace(v);
    const b = await v.box('[data-gm-id=b1]');
    v.put(0, x - 90, y);
    await v.slide({ 0: [[x - 40, y]] });
    v.put(1, b.x, b.y);
    t.ok(await v.waitHeld('left') === 'left', `button held: pressed is "${await v.held()}"`);
    await v.slide({ 0: [[x + 40, y + 20]] });
    await v.lift(1);
    t.ok(await v.waitHeld('') === '', `button released: pressed is "${await v.held()}"`);
    await v.slide({ 0: [[x + 90, y + 20]] });
    await v.lift(0);
    const events = await v.events();
    const [from, to] = [events.findIndex((e) => e.type === 'leftMouseDown'), events.findIndex((e) => e.type === 'leftMouseUp')];
    checkTurn(t, 'before the button', events.slice(0, from), 50, 0);
    checkTurn(t, 'after the button', events.slice(to + 1), 50, 0);
    const drags = events.slice(from + 1, to);
    t.ok(drags.length && drags.every((e) => e.type === 'leftMouseDragged'), `while the button is held: ${kinds(drags) || 'nothing'}, ${moves(drags).length} moves`);
    t.near(drags.at(-1), { x: v.screen.width / 2 + 200, y: v.screen.height / 2 + 50 }, 6, 'end of the drag');
  },

  /** Camera on Windows and Linux: the pointer moves as far as the screen goes, with plain frames only. */
  async 'camera-windows'(t) {
    for (const platform of ['windows', 'linux']) {
      const v = await t.open({ platform, storage: game({ aim: 'camera' }) });
      await startGame(v);
      const [x, y] = freePlace(v);
      await v.swipe([x - 60, y], [x + 60, y + 30], 200);
      let events = await v.events();
      t.ok(Math.abs(sum(events, 'dx') - 300) < 6 && Math.abs(sum(events, 'dy') - 75) < 6, `${platform}: the pointer moved by ${round(sum(events, 'dx'))}, ${round(sum(events, 'dy'))} instead of 300, 75`);
      for (let i = 0; i < 4; i++) await v.swipe([x - 140, y], [x + 140, y], 80);
      events = await v.events();
      t.ok(moves(events).at(-1)?.x === v.screen.width - 1, `${platform}: the pointer stops at ${round(moves(events).at(-1)?.x)}`);
      t.ok(moves(events).every((e) => e.dx >= 0), `${platform}: the pointer goes back`);
      t.ok(!v.host.unknown.length, `${platform}: ${v.host.unknown.length} frames with unknown buttons`);
      t.ok(!kinds(events), `${platform}: also sent ${kinds(events)}`);
    }
  },

  /** Tilting the joystick, alone and together with the camera and a button. */
  async joystick(t) {
    const v = await t.open({ size: 'landscape', storage: game({ aim: 'camera' }) });
    await startGame(v);
    const s = await v.box('#gmStick');
    const r = (s.right - s.left) / 2 - 6;
    v.put(0, s.x, s.y);
    for (const [dx, dy, keys] of [[0, -1, 'KeyW'], [0.7, -0.7, 'KeyD KeyW'], [1, 0, 'KeyD'], [0.7, 0.7, 'KeyD KeyS'], [0, 1, 'KeyS'], [-0.7, 0.7, 'KeyA KeyS'], [-1, 0, 'KeyA'], [-0.7, -0.7, 'KeyA KeyW'], [0, 0, '']]) {
      await v.slide({ 0: [[s.x + dx * r, s.y + dy * r]] }, 50);
      const held = await v.waitHeld(keys);
      t.ok(held === keys, `tilted by ${dx}, ${dy}: pressed is "${held}" instead of "${keys}"`);
    }
    await v.slide({ 0: [[s.x, s.y - 3 * r]] }, 50); // the finger may leave the joystick
    t.ok(await v.waitHeld('KeyW') === 'KeyW', 'the joystick ends at its edge');

    await v.events();
    const b = await v.box('[data-gm-id=b2]');
    const [x, y] = freePlace(v);
    v.put(1, x, y);
    v.put(2, b.x, b.y);
    await v.slide({ 1: [[x + 200, y]] }, 300);
    t.ok(await v.waitHeld('KeyW Space') === 'KeyW Space', `three fingers: pressed is "${await v.held()}"`);
    await v.lift(2);
    t.ok(await v.waitHeld('KeyW') === 'KeyW', `button released: pressed is "${await v.held()}"`);
    await v.lift(1);
    const events = await v.events();
    t.ok(kinds(events) === '+Space -Space', `three fingers: ${kinds(events)}`);
    checkTurn(t, 'camera with three fingers', events.filter((e) => e.type !== 'key'), 200, 0);
    await v.lift(0);
    t.ok(await v.waitHeld('') === '', `joystick released: pressed is "${await v.held()}"`);
  },

  /** The buttons on the screen press their key or mouse button as long as they are held. */
  async buttons(t) {
    const v = await t.open();
    await startGame(v);
    const expected = { b1: 'left', b2: 'Space', b3: 'KeyE', b4: 'KeyR', b5: 'right', b6: 'Escape' };
    const there = await v.page.evaluate(() => [...document.querySelectorAll('.gmBtn')].map((b) => b.dataset.gmId).sort().join());
    t.ok(there === Object.keys(expected).join(), `buttons on the screen: ${there}`);
    for (const [id, name] of Object.entries(expected)) {
      const b = await v.box(`[data-gm-id=${id}]`);
      if (!b) { t.ok(false, `${id} cannot be seen`); continue; }
      await v.put(0, b.x, b.y);
      t.ok(await v.waitHeld(name) === name, `${id}: pressed is "${await v.held()}" instead of "${name}"`);
      await sleep(150);
      t.ok(await v.held() === name, `${id} held: pressed is "${await v.held()}"`);
      await v.lift(0);
      t.ok(await v.waitHeld('') === '', `${id} released: pressed is "${await v.held()}"`);
      await v.events();
      v.put(0, b.x, b.y); // a very short tap: a game must have time to see it
      await v.lift(0);
      const events = (await v.events()).filter((e) => e.type !== 'mouseMoved');
      t.ok(events.length === 2, `${id}, short tap: ${kinds(events)}`);
      t.ok(events.at(-1)?.ms - events[0]?.ms > 40, `${id}, short tap: pressed for only ${round(events.at(-1)?.ms - events[0]?.ms)} ms`);
    }
  },

  /** Buttons for Shift and Ctrl count for keys, clicks and the camera; "Hold & drag" moves while the button is held. */
  async 'button-options'(t) {
    const v = await t.open({ storage: game({ buttons: {
      shift: ['key:ShiftLeft', 0.5, 0.7], ctrl: ['key:ControlLeft', 0.7, 0.7], e: ['key:KeyE', 0.5, 0.8],
      f: ['key:KeyF', 0.85, 0.7, true], click: ['mouse:0', 0.85, 0.8, true]
    } }) });
    await startGame(v);
    const at = {};
    for (const id of ['shift', 'ctrl', 'e', 'f', 'click']) at[id] = await v.box(`[data-gm-id=${id}]`);
    /** The modifiers of the frames that make up these events; the position is repeated without them after a key went up. */
    const mods = () => new Set(v.frames.slice(from).filter((f) => f.bytes && !f.bytes.startsWith('06')).map((f) => parseInt(f.bytes.slice(2, 4), 16)));
    let from = 0;
    for (const camera of [false, true]) {
      if (camera) await switchAim(v, true);
      const mode = camera ? 'camera' : 'cursor';
      for (const [id, code, bit] of [['shift', 'ShiftLeft', 1], ['ctrl', 'ControlLeft', 2]]) {
        await v.put(1, at[id].x, at[id].y);
        t.ok(await v.waitHeld(code) === code, `${mode}, ${id}: pressed is "${await v.held()}"`);
        await v.events();
        from = v.frames.length;
        await v.tap(at.e.x, at.e.y);
        await v.tap(...freePlace(v));
        await v.swipe([100, 380], [160, 380], 100);
        await v.events();
        t.ok([...mods()].join() === String(bit), `${mode}, ${id} held: frames with the modifiers ${[...mods()]}`);
        await v.lift(1);
        await v.events();
        t.ok(await v.held() === '', `${mode}, ${id} released: pressed is "${await v.held()}"`);
      }
      for (const id of ['f', 'click']) {
        await v.put(0, at[id].x, at[id].y);
        await v.waitHeld(id === 'f' ? 'KeyF' : 'left');
        await v.events();
        await v.slide({ 0: [[at[id].x - 80, at[id].y - 40]] }, 200);
        const during = await v.events();
        t.ok(await v.held() === (id === 'f' ? 'KeyF' : 'left'), `${mode}, hold ${id} and drag: pressed is "${await v.held()}"`);
        if (id === 'click') t.ok(during.length && during.every((e) => e.type === 'leftMouseDragged'), `${mode}, hold ${id} and drag: ${kinds(during)}, ${moves(during).length} moves`);
        else if (camera) checkTurn(t, `${mode}, hold ${id} and drag`, during, -80, -40);
        else t.ok(Math.abs(sum(during, 'dx') + 80 * 3.67) < 8 && Math.abs(sum(during, 'dy') + 40 * 3.67) < 8, `${mode}, hold ${id} and drag: moved by ${sum(during, 'dx')}, ${sum(during, 'dy')}`);
        await v.lift(0);
        t.ok(await v.waitHeld('') === '', `${mode}, ${id} released: pressed is "${await v.held()}"`);
        await v.events();
      }
    }
  },

  /** Whatever ends or interrupts game mode: nothing stays pressed on the computer. */
  async release(t) {
    const v = await t.open();
    await startGame(v);
    const other = (selector) => async () => { const b = await v.box(selector); v.put(5, b.x, b.y); await sleep(50); await v.lift(5); };
    const ways = {
      'the gamepad button': other('#gmToggle'),
      'the settings': async () => { const g = await v.box('#gmToggle'); v.put(5, g.x, g.y); await v.waitFor('#gmSettings'); await v.lift(5); },
      'the Back button': () => v.page.evaluate(() => window.__trCloseSettings()),
      'the camera switch': other('#gmAim'),
      'a window in front': () => v.page.evaluate(() => { window.dispatchEvent(new Event('blur')); }),
      'turning the phone': () => v.resize('landscape'),
      'a gesture of the system': () => v.cancel(),
      'the app in the background': () => v.hide(true)
    };
    for (const [what, act] of Object.entries(ways)) {
      // walking, the right button held by a button on the screen, the left one by a finger that rests on the picture
      const s = await v.box('#gmStick');
      const b = await v.box('[data-gm-id=b5]');
      const [x, y] = [v.width * 0.4, v.height / 2];
      v.put(0, s.x, s.y);
      v.put(1, b.x, b.y);
      v.put(2, x, y);
      await v.slide({ 0: [[s.x, s.top + 8]] }, 60);
      const before = await v.waitHeld('KeyW left right');
      t.ok(before === 'KeyW left right', `before "${what}": pressed is "${before}"`);
      await act();
      const after = await v.waitHeld('');
      t.ok(after === '', `${what}: "${after}" stays pressed`);
      if (v.down.size) { // the fingers are still there and move on
        await v.slide({ 0: [[s.x + 40, s.y]], 1: [[b.x - 20, b.y + 20]], 2: [[x + 20, y + 20]] }, 80);
        for (const finger of [2, 1, 0]) await v.lift(finger);
      }
      await v.events();
      t.ok(await v.held() === '', `${what}: "${await v.held()}" is pressed when the fingers are gone`);
      // back to where it began
      if (what === 'turning the phone') await v.resize('phone');
      if (what === 'the app in the background') {
        await v.hide(false);
        await sleep(600); // the viewer attaches the picture again, and game mode looks twice a second
        await v.waitFor('#gmStick');
      }
      if (await v.box('#gmSettings')) await v.page.evaluate(() => window.__trCloseSettings());
      if (await v.hasClass('gm-camera')) await switchAim(v, false);
      if (!await v.hasClass('gm-active')) await startGame(v);
    }
    await click(t, v, 'a tap after all that', 700, 500);
  },

  /** The connection breaks while keys are held; the viewer connects again and game mode goes on. */
  async reconnect(t) {
    const v = await t.open({ storage: game({ aim: 'camera' }) });
    await startGame(v);
    await turn(t, v, 'camera', 100, 0);
    await walk(t, v, 0);
    await v.drop();
    await v.page.waitFor('The viewer notices it', () => !document.getElementById('connection').hidden, { ms: 15000 });
    await v.connected();
    t.ok(v.connections === 2, `${v.connections} connections`);
    await v.waitFor('#gmStick');
    await v.lift(0);
    await v.events();
    t.ok(await v.held() === '', `after the reconnect: pressed is "${await v.held()}"`);

    await turn(t, v, 'camera after the reconnect', 200, 0);
    await walk(t, v, 0, 'joystick after the reconnect');
    await v.lift(0);
    await switchAim(v, false);
    await click(t, v, 'tap after the reconnect', 500, 400);
  },

  /** The viewer begins a new session behind the old picture, here because Data Saver was chosen. */
  async 'new-session'(t) {
    const v = await t.open({ storage: game({ aim: 'camera' }) });
    await startGame(v);
    await turn(t, v, 'camera', 100, 40);
    await walk(t, v, 0);
    const b = await v.box('[data-gm-id=b1]');
    v.put(1, b.x, b.y);
    t.ok(await v.waitHeld('KeyW left') === 'KeyW left', `before: pressed is "${await v.held()}"`);
    await v.page.evaluate(() => document.getElementById('dataSaverButton').onclick());
    for (const end = Date.now() + 5000; v.connections < 2 && Date.now() < end;) await sleep(20);
    t.ok(v.connections === 2, 'no new session');
    await v.page.waitFor('The controls are gone for a moment, or let go', () => !document.querySelector('#gmStick.gmStickActive, .gmPressed'), { ms: 1500 });
    await v.connected();
    await v.waitFor('#gmStick');
    await v.slide({ 0: [[60, v.height - 60]], 1: [[b.x - 10, b.y]] }, 100); // the old fingers do nothing any more
    await v.events();
    t.ok(await v.held() === '', `after it: pressed is "${await v.held()}"`);
    t.ok(!await v.box('#gmStick.gmStickActive, .gmPressed'), 'the joystick or a button still looks pressed');
    await v.lift(1);
    await v.lift(0);
    await v.events();

    await turn(t, v, 'camera after it', 100, 40);
    await walk(t, v, 0, 'joystick after it');
    v.put(1, b.x, b.y);
    t.ok(await v.waitHeld('KeyW left') === 'KeyW left', `joystick and button after it: pressed is "${await v.held()}"`);
    await v.lift(1);
    await v.lift(0);
    t.ok(await v.waitHeld('') === '', `fingers gone: pressed is "${await v.held()}"`);
  },

  /** A Mac with two displays: after a switch, and after a new resolution, everything is still exact. */
  async displays(t) {
    const v = await t.open({ screens: 2, storage: game({ aim: 'camera' }) });
    await startGame(v);
    const check = async (what) => {
      await turn(t, v, `camera, ${what}`, 100, 40);
      await switchAim(v, false);
      await click(t, v, `tap, ${what}`, 700, 500);
      await switchAim(v, true);
    };
    const newPicture = async () => {
      const { width, height } = v.screen;
      await v.page.waitFor('The picture changes', (w, h) => { const e = document.getElementById('screen'); return Math.abs(e.videoWidth / e.videoHeight - w / h) < 0.01; }, { args: [width, height] });
      await sleep(300);
    };
    const choose = async (n) => {
      await v.page.evaluate(() => document.querySelector('.trCorner').click());
      await v.page.waitFor('The settings show both displays', () => document.querySelectorAll('#trSettingsRoot .displayRowMain').length === 2, { ms: 3000 });
      await v.page.evaluate((i) => document.querySelectorAll('#trSettingsRoot .displayRowMain')[i].click(), n - 1);
      for (const end = Date.now() + 3000; v.screen !== v.displays[n - 1] && Date.now() < end;) await sleep(20);
      t.ok(v.screen === v.displays[n - 1], `the viewer did not choose display ${n}`);
      await v.page.evaluate(() => window.__trCloseSettings());
    };
    await check('first display');
    await walk(t, v, 1);
    await choose(2);
    await newPicture();
    await v.lift(1);
    await v.events();
    t.ok(await v.held() === '', `after the switch: pressed is "${await v.held()}"`);
    await check('second display');
    await v.changeResolution(1280, 800);
    await newPicture();
    await check('new resolution');
    await choose(1);
    await newPicture();
    await check('first display again');
    t.ok(v.connections === 1, `${v.connections} connections: the viewer did not stay in one session`);
  },

  /** The picture was enlarged before game mode started; with one finger, which touches twice and moves down. */
  async zoom(t) {
    const v = await t.open({ storage: { 'tailremote.display.1': '{"touch":"direct"}' } });
    const before = await v.box('#screen');
    const [x, y] = [before.x - 30, before.y + 20];
    await v.tap(x, y);
    await v.swipe([x, y], [x, y + 90], 250);
    await sleep(500); // the picture comes to rest
    const after = await v.box('#screen');
    t.ok(after.right - after.left > 1.3 * (before.right - before.left), 'the viewer did not enlarge the picture');
    await startGame(v);
    await click(t, v, 'tap', 620, 480);
    await click(t, v, 'tap', 700, 420);
    await switchAim(v, true);
    await turn(t, v, 'camera', 100, 40);
    await v.tap(...freePlace(v));
    const events = await v.events();
    t.near(downs(events)[0], { x: v.screen.width / 2, y: v.screen.height / 2 }, 4, 'tap of the camera');
    await turn(t, v, 'camera after a tap', 100, 40);
  }
};

/** Every control is inside the window, none covers another, no text is cut off, in every size and language. */
for (const lang of ['en', 'ko', 'ru']) {
  cases['layout-' + lang] = async (t) => {
    const v = await t.open({ lang });
    const everySize = async (part, look) => {
      for (const size of Object.keys(SIZES)) {
        await v.resize(size);
        await look(`${size}, ${part}`);
        await t.shot(v, `layout-${lang}-${size}-${part}`);
      }
      await v.resize('phone');
    };
    const texts = async (name, selector) => {
      for (const problem of await badTexts(v, selector)) t.ok(false, `${name}: ${problem}`);
    };
    await startGame(v);
    await everySize('game', async (name) => {
      await v.page.evaluate(() => document.getElementById('gmToast').classList.add('gmShow')); // the longest message, from the start
      checkPlaces(t, name, v, await controls(v, '.trCorner, #gmToggle, #gmAim, #gmStick, .gmBtn'), await controls(v, '#gmToast'));
      await texts(name, '#gmLayer');
      await texts(name, '#gmToast');
    });
    const g = await v.box('#gmToggle');
    v.put(0, g.x, g.y);
    await v.waitFor('#gmSettings');
    await v.lift(0);
    t.ok(!await v.hasClass('gmShow') && !await v.box('#gmToast.gmShow'), 'the message is still there when the settings open');
    await everySize('settings', async (name) => {
      checkPlaces(t, name, v, await controls(v, '#gmSettingsClose, #gmLayoutOpen, #gmSettingsDone'), []);
      await texts(name, '#gmSettings');
    });
    await v.tapOn('#gmLayoutOpen');
    await v.waitFor('#gmLayoutBar');
    await everySize('arrange', async (name) => checkPlaces(t, name, v, await controls(v, '.trCorner, #gmToggle, #gmLayoutBar, .gmBtn'), []));
    for (const left of ['#gmLayoutBar', '#gmSettings', '#gmStick']) { // the Back button goes back one step at a time
      t.ok(await v.box(left), `Back leaves more than one step, ${left} is gone`);
      await v.page.evaluate(() => window.__trCloseSettings());
    }
    t.ok(!await v.hasClass('gm-active'), 'Back does not end game mode');
    await v.tapOn('.trCorner');
    await v.waitFor('#trSettingsRoot');
    await v.page.waitFor('The settings show the stream', () => document.querySelectorAll('#trSettingsRoot details').length > 0);
    await v.page.evaluate(() => { for (const fold of document.querySelectorAll('#trSettingsRoot details')) fold.open = true; });
    const cards = await controls(v, '#trBody > *');
    const gaps = cards.slice(1).map((card, i) => card.top - cards[i].bottom);
    t.ok(Math.min(...gaps) >= 6, `the cards of the settings tab are ${round(Math.min(...gaps))} px apart`);
    await everySize('tab', async (name) => {
      await texts(name, '#trSettingsRoot');
      checkPlaces(t, name, v, await controls(v, '#trHead > *'), []);
      const { left = 0, right = 0 } = v.safe;
      const over = Math.max(...(await controls(v, '#trBody > *')).map((c) => Math.max(left - c.left, c.right - (v.width - right))));
      t.ok(over <= 0.5, `${name}: the cards reach ${round(over)} px under what the system covers`);
    });
  };
}

// ---------------------------------------------------------------- layout helpers

/** All visible elements for a selector, with their name, place and the space their text needs. */
function controls(v, selector) {
  return v.page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.checkVisibility()).map((e) => {
    const { left, top, right, bottom } = e.getBoundingClientRect();
    const round = parseFloat(getComputedStyle(e).borderTopLeftRadius) >= (right - left) / 2 - 1 || getComputedStyle(e).borderTopLeftRadius === '50%';
    return { name: e.dataset.gmId || e.id || e.className || e.nodeName, left, top, right, bottom, round, cut: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 };
  }), selector);
}

/** What is wrong with the texts in there: they are wider than their box, or a line ends in the middle of a word. */
function badTexts(v, selector) {
  return v.page.evaluate((s) => {
    const pen = document.createElement('canvas').getContext('2d');
    const range = document.createRange();
    const listIsCut = (e) => { // a list box does not tell that its text is too long
      const style = getComputedStyle(e);
      pen.font = style.font;
      return pen.measureText(e.selectedOptions[0]?.text || '').width > e.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) + 1;
    };
    const isBroken = (e) => [...e.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && [...node.data.matchAll(/[\p{L}\d]+/gu)].some((word) => {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1;
    }));
    const problems = [];
    for (const e of document.querySelectorAll(`${s}, ${s} *`)) {
      if (!e.checkVisibility() || !e.clientWidth || e.closest('svg') || e.matches('input, option')) continue;
      const text = `"${(e.matches('select') ? e.selectedOptions[0].text : e.textContent).trim().slice(0, 40)}"`;
      const { left, right } = e.getBoundingClientRect();
      if (left < -1 || right > innerWidth + 1) problems.push('reaches out of the window: ' + text);
      else if (e.matches('select') ? listIsCut(e) : e.scrollWidth > e.clientWidth + 1 && !e.querySelector('select')) problems.push('wider than its box: ' + text);
      else if (!e.matches('select') && isBroken(e)) problems.push('a word is broken in two: ' + text);
    }
    return problems;
  }, selector);
}

/**
 * solid: controls that must not cover each other; loose: only have to be where the system covers
 * nothing. The buttons, which the user can move, may reach a little into the sides: the camera of an
 * iPhone ends 10 px before the safe area begins.
 */
function checkPlaces(t, name, v, solid, loose) {
  const { top = 0, right = 0, bottom = 0, left = 0 } = v.safe;
  for (const c of [...solid, ...loose]) {
    const side = Math.max(left - c.left, c.right - (v.width - right)) - (left && /^b\d$/.test(c.name) ? 8 : 0);
    const over = Math.max(side, top - c.top, c.bottom - (v.height - bottom));
    t.ok(over <= 0.5, `${name}: ${c.name} is ${round(over)} px outside ${Object.keys(v.safe).length ? 'the safe area' : 'the window'}`);
    t.ok(!c.cut, `${name}: the text of ${c.name} is cut off`);
  }
  for (const [i, a] of solid.entries()) {
    for (const b of solid.slice(i + 1)) {
      const apart = a.round && b.round
        ? Math.hypot((a.left + a.right - b.left - b.right) / 2, (a.top + a.bottom - b.top - b.bottom) / 2) - (a.right - a.left + b.right - b.left) / 2
        : Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom);
      t.ok(apart >= 0, `${name}: ${a.name} and ${b.name} overlap by ${round(-apart)} px`);
    }
  }
}
