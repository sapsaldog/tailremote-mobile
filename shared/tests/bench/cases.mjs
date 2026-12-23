/*
 * What the scripts in shared/ have to do in the official viewer. run.mjs runs these.
 * t.open(options) opens a viewer (see viewer.mjs), t.ok(…) and t.near(…) note what is wrong and go
 * on, t.shot(viewer, name) keeps a picture if the runner was given a folder for them.
 */
import { sleep } from './browser.mjs';
import { SIZES } from './viewer.mjs';

const STATE = 'tailremote.gameMode.v1'; // where game mode keeps its settings
const POINTS_PER_PIXEL = 2.5;           // camera: points of the computer's screen for each pixel of the finger
const HOLD_MS = 380 + 250;              // a finger that rests holds the left button; and some time to spare
const LONG_PRESS_MS = 500 + 250;

// ---------------------------------------------------------------- helpers

const moves = (events) => events.filter((e) => e.type === 'mouseMoved');
const sum = (events, name) => moves(events).reduce((n, e) => n + e[name], 0);
const kinds = (events) => events.filter((e) => e.type !== 'mouseMoved' && !(e.type === 'scroll' && !e.dx && !e.dy)).map((e) => (e.type === 'key' ? (e.down ? '+' : '-') + e.code : e.type)).join(' ');
const round = (n) => Math.round(n * 10) / 10;

async function startGame(t, v, aim = 'cursor') {
  await v.page.waitFor('The gamepad button is there', () => document.getElementById('gmToggle')?.checkVisibility(), { ms: 3000 });
  await v.tapOn('#gmToggle');
  await v.page.waitFor('Game mode starts', () => document.body.classList.contains('gm-active'), { ms: 1500 });
  if (aim === 'camera') await switchAim(v, true);
  await v.events();
}

/** The round button #gmAim switches between "cursor" and "camera". */
async function switchAim(v, camera) {
  await v.tapOn('#gmAim');
  await v.page.waitFor(camera ? 'Camera mode starts' : 'Cursor mode starts', (c) => document.body.classList.contains('gm-camera') === c, { ms: 1500, args: [camera] });
}

/** Half a pixel of the page, in points of the computer's screen: DOM events have whole pixels. */
async function tolerance(v) {
  const r = await v.box('#screen');
  return 0.5 * v.screen.width / (r.right - r.left) + 0.6;
}

/** A free place on the picture for a finger that turns the camera, away from the controls. */
const freePlace = (v) => [v.width * 0.45, v.height * 0.3];

/** Checks the amounts of a camera swipe over (dx, dy) pixels of the page. */
function checkTurn(t, what, events, dx, dy) {
  const m = moves(events);
  const want = [dx * POINTS_PER_PIXEL, dy * POINTS_PER_PIXEL];
  const got = [sum(events, 'dx'), sum(events, 'dy')];
  t.ok(Math.abs(got[0] - want[0]) <= 1.5 && Math.abs(got[1] - want[1]) <= 1.5, `${what}: turned by ${got} instead of ${want.map(round)}`);
  const wrong = m.filter((e) => e.dx * want[0] < 0 || e.dy * want[1] < 0 || (!want[0] && Math.abs(e.dx) > 1) || (!want[1] && Math.abs(e.dy) > 1));
  t.ok(!wrong.length, `${what}: ${wrong.length} jumps, the first by ${wrong[0]?.dx}, ${wrong[0]?.dy}`);
  const others = kinds(events);
  t.ok(!others, `${what}: also sent ${others}`);
}

// ---------------------------------------------------------------- cases

export const cases = {
  /** The bench itself: the viewer connects, with the scripts injected like on Android and like on an iPhone. */
  async connect(t) {
    for (const inject of ['load', 'end']) {
      const v = await t.open({ inject });
      const frames = () => v.page.evaluate(() => document.getElementById('screen').getVideoPlaybackQuality().totalVideoFrames);
      const before = await frames();
      await sleep(400);
      t.ok(await frames() > before, `${inject}: the picture stands still`);
      t.ok(await v.box('.trCorner'), `${inject}: no round button for the settings`);
      const calls = await v.page.evaluate(() => window.__bridgeCalls.map((c) => c[0]).join());
      t.ok(calls === 'installed', `${inject}: calls to the app: ${calls || 'none'}`);
      await t.shot(v, 'connect-' + inject);
    }
  },

  /** The bench itself: what the viewer sends for its own touch input and the keyboard. */
  async viewer(t) {
    const v = await t.open({ storage: { 'tailremote.display.1': '{"touch":"direct"}' } });
    await v.events();
    for (const [x, y] of [[300, 200], [1400, 900]]) {
      await v.tap(...await v.at(x, y));
      const events = await v.events();
      t.ok(kinds(events) === 'leftMouseDown leftMouseUp', `tap: ${kinds(events)}`);
      const down = events.find((e) => e.type === 'leftMouseDown');
      t.near(down, { x, y }, 1, 'tap');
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
    await sleep(700);
    t.ok(!await v.box('#gmToggle'), 'the button is there before the picture');
    v.letIn();
    await v.connected();
    await v.page.waitFor('The button appears with the picture', () => document.getElementById('gmToggle')?.checkVisibility(), { ms: 2000 });
    for (const on of [true, false, true]) {
      await v.tapOn('#gmToggle');
      await sleep(150);
      t.ok(await v.hasClass('gm-active') === on, `a tap does not turn game mode ${on ? 'on' : 'off'}`);
      t.ok(Boolean(await v.box('#gmStick')) === on, `the joystick is ${on ? 'missing' : 'still there'}`);
    }
    const calls = await v.page.evaluate(() => window.__bridgeCalls.filter((c) => c[0] === 'gameMode').map((c) => c[1]).join());
    t.ok(calls === 'true,false,true', `calls of gameMode: ${calls}`);
  },

  /** Cursor: the pointer goes where the finger is; tap, hold, drag, two fingers. */
  async cursor(t) {
    const v = await t.open();
    await startGame(t, v);
    const near = await tolerance(v);
    for (const [x, y] of [[300, 200], [1200, 800], [760, 490]]) {
      await v.tap(...await v.at(x, y));
      const events = await v.events();
      t.ok(kinds(events) === 'leftMouseDown leftMouseUp', `tap: ${kinds(events)}`);
      const down = events.findIndex((e) => e.type === 'leftMouseDown');
      t.near(moves(events.slice(0, down)).at(-1), { x, y }, near, 'move before the tap');
      t.near(events[down], { x, y }, near, 'tap');
      t.near(events.find((e) => e.type === 'leftMouseUp'), { x, y }, near, 'end of the tap');
      t.ok(events[down]?.clicks === 1, `tap: click number ${events[down]?.clicks}`);
    }

    await v.swipe(await v.at(300, 300), await v.at(1200, 700), 400);
    let events = await v.events();
    t.ok(!kinds(events), `swipe: also sent ${kinds(events)}`);
    t.near(moves(events)[0], { x: 300, y: 300 }, near, 'start of the swipe');
    t.near(moves(events).at(-1), { x: 1200, y: 700 }, near, 'end of the swipe');
    t.ok(moves(events).every((e) => e.dx >= 0 && e.dy >= 0 || e === moves(events)[0]), 'swipe: the pointer goes back');

    await v.put(0, ...await v.at(400, 400));
    await sleep(HOLD_MS);
    t.ok(await v.held() === 'left', `touch and hold: pressed is "${await v.held()}"`);
    await v.slide({ 0: [await v.at(900, 600)] });
    t.ok(await v.held() === 'left', `drag: pressed is "${await v.held()}"`);
    await v.lift(0);
    events = await v.events();
    t.near(events.find((e) => e.type === 'leftMouseDown'), { x: 400, y: 400 }, near, 'touch and hold');
    t.near(events.findLast((e) => e.type === 'leftMouseDragged'), { x: 900, y: 600 }, near, 'end of the drag');
    t.near(events.find((e) => e.type === 'leftMouseUp'), { x: 900, y: 600 }, near, 'drop');
    t.ok(await v.held() === '', `after the drag: pressed is "${await v.held()}"`);

    v.put(0, ...await v.at(500, 300));
    v.put(1, ...await v.at(800, 500));
    await sleep(80);
    v.lift(1);
    await v.lift(0);
    events = await v.events();
    t.ok(kinds(events) === 'rightMouseDown rightMouseUp', `tap with two fingers: ${kinds(events)}`);
    t.near(events.find((e) => e.type === 'rightMouseDown'), { x: 500, y: 300 }, near, 'tap with two fingers');

    const [a, b] = [await v.at(500, 700), await v.at(800, 700)];
    v.put(0, ...a);
    v.put(1, ...b);
    await v.slide({ 0: [[a[0], a[1] - 60]], 1: [[b[0], b[1] - 60]] });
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

  /** Camera on a Mac: only amounts, the same in every direction and without an end. */
  async 'camera-mac'(t) {
    const v = await t.open();
    await startGame(t, v);
    const [x, y] = freePlace(v);
    const stick = await v.box('#gmStick');
    const swipe = async (what, dx, dy, ms) => {
      const [sx, sy] = [x - dx / 2, y - dy / 2];
      await v.swipe([sx, sy], [sx + dx, sy + dy], ms);
      checkTurn(t, what, await v.events(), dx, dy);
    };
    const walk = async () => {
      v.put(1, stick.x, stick.y);
      await v.slide({ 1: [[stick.x, stick.top + 8]] }, 60);
      t.ok(await v.waitHeld('KeyW') === 'KeyW', `joystick up: pressed is "${await v.held()}"`);
    };

    // straight after moving the pointer, while walking: the viewer still repeats the last position
    await v.swipe(await v.at(300, 300), await v.at(1300, 800), 250);
    await v.tapOn('#gmAim');
    await walk();
    await v.receive();
    v.taken = v.frames.length;
    await swipe('right after cursor mode', 160, 0, 250);
    for (const [what, dx, dy] of [['right', 200, 0], ['left', -200, 0], ['up', 0, -200], ['down', 0, 200], ['left and down', -150, 150], ['right and up', 150, -100]]) {
      await swipe(what, dx, dy, 200);
    }
    await swipe('very fast', 240, 0, 30);
    await swipe('very slow', 40, 0, 1500);
    await v.lift(1);
    t.ok(await v.waitHeld('') === '', `joystick released: pressed is "${await v.held()}"`);
    await v.events();

    // far beyond the width of the screen, back and forth without lifting the finger
    const zigzag = [];
    for (let i = 0; i < 6; i++) zigzag.push([x + 120, y], [x + 120, y + 1], [x - 120, y + 1], [x - 120, y]);
    v.put(0, x - 120, y);
    await v.slide({ 0: zigzag }, 1200);
    await v.lift(0);
    let events = await v.events();
    const way = moves(events).reduce((n, e) => n + Math.abs(e.dx), 0);
    t.ok(way > 2 * v.screen.width, `long swipe: only ${way} points`);
    t.ok(Math.abs(sum(events, 'dx')) <= 2, `there and back: ${sum(events, 'dx')} points are left over`);
    let total = 0;
    for (let i = 0; i < 6; i++) {
      await v.swipe([x - 140, y], [x + 140, y], 100);
      total += 280 * POINTS_PER_PIXEL;
    }
    events = await v.events();
    checkTurn(t, 'six swipes to the right', events, 6 * 280, 0);
    t.ok(total > 2 * v.screen.width, 'the test itself: the swipes are too short');

    await v.tap(x, y);
    events = await v.events();
    t.ok(kinds(events) === 'leftMouseDown leftMouseUp', `tap: ${kinds(events)}`);
    t.near(events.find((e) => e.type === 'leftMouseDown'), { x: v.screen.width / 2, y: v.screen.height / 2 }, 4, 'tap');
    const jump = moves(events).reduce((n, e) => Math.max(n, Math.abs(e.dx), Math.abs(e.dy)), 0);
    t.ok(jump <= 4, `tap: the pointer jumps by ${jump}`);
    await swipe('after the tap', 100, 50, 150);
    t.ok(v.host.unknown.every((f) => f.button === 9 && !f.down), 'frames that no host knows');
  },

  /** Camera on Windows and Linux: the pointer moves as far as the screen goes, with plain frames only. */
  async 'camera-windows'(t) {
    for (const platform of ['windows', 'linux']) {
      const v = await t.open({ platform, storage: { [STATE]: '{"aim":"camera"}' } });
      await startGame(t, v);
      const [x, y] = freePlace(v);
      await v.swipe([x - 60, y], [x + 60, y + 30], 250);
      let events = await v.events();
      t.ok(Math.abs(sum(events, 'dx') - 300) < 6 && Math.abs(sum(events, 'dy') - 75) < 6, `${platform}: the pointer moved by ${round(sum(events, 'dx'))}, ${round(sum(events, 'dy'))} instead of 300, 75`);
      for (let i = 0; i < 4; i++) await v.swipe([x - 140, y], [x + 140, y], 100);
      events = await v.events();
      t.ok(moves(events).at(-1)?.x === v.screen.width - 1, `${platform}: the pointer stops at ${round(moves(events).at(-1)?.x)}`);
      t.ok(moves(events).every((e) => e.dx >= 0), `${platform}: the pointer goes back`);
      t.ok(!v.host.unknown.length, `${platform}: ${v.host.unknown.length} frames with unknown buttons`);
      t.ok(!kinds(events), `${platform}: also sent ${kinds(events)}`);
    }
  },

  /** Tilting the joystick, alone and together with the camera and a button. */
  async joystick(t) {
    const v = await t.open({ size: 'landscape', storage: { [STATE]: '{"aim":"camera"}' } });
    await startGame(t, v);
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
    await v.slide({ 1: [[x + 200, y]] }, 400);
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
    await startGame(t, v);
    const expected = { b1: 'left', b2: 'Space', b3: 'KeyE', b4: 'KeyR', b5: 'right', b6: 'Escape' };
    const there = await v.page.evaluate(() => [...document.querySelectorAll('.gmBtn')].map((b) => b.dataset.gmId).sort().join());
    t.ok(there === Object.keys(expected).join(), `buttons on the screen: ${there}`);
    for (const [id, name] of Object.entries(expected)) {
      const b = await v.box(`[data-gm-id=${id}]`);
      if (!b) { t.ok(false, `${id} cannot be seen`); continue; }
      await v.put(0, b.x, b.y);
      t.ok(await v.waitHeld(name) === name, `${id}: pressed is "${await v.held()}" instead of "${name}"`);
      await sleep(300);
      t.ok(await v.held() === name, `${id} held: pressed is "${await v.held()}"`);
      await v.lift(0);
      t.ok(await v.waitHeld('') === '', `${id} released: pressed is "${await v.held()}"`);
      await v.events();
      v.put(0, b.x, b.y); // a very short tap: a game must have time to see it
      await v.lift(0);
      const events = (await v.events()).filter((e) => e.type !== 'mouseMoved');
      t.ok(events.length === 2, `${id}, short tap: ${kinds(events)}`);
      t.ok(events.at(-1).ms - events[0].ms > 40, `${id}, short tap: pressed for only ${round(events.at(-1).ms - events[0].ms)} ms`);
    }
  },

  /** Whatever ends or interrupts game mode: nothing stays pressed on the computer. */
  async release(t) {
    const v = await t.open();
    await startGame(t, v);
    const ways = {
      'the gamepad button': async () => { const g = await v.box('#gmToggle'); v.put(5, g.x, g.y); await sleep(60); await v.lift(5); },
      'the settings': async () => { const g = await v.box('#gmToggle'); v.put(5, g.x, g.y); await sleep(LONG_PRESS_MS); await v.lift(5); },
      'the Back button': () => v.page.evaluate(() => window.__trCloseSettings()),
      'the camera switch': async () => { const a = await v.box('#gmAim'); v.put(5, a.x, a.y); await sleep(60); await v.lift(5); },
      'a window in front': () => v.page.evaluate(() => { window.dispatchEvent(new Event('blur')); }),
      'the app in the background': () => v.hide(true),
      'a gesture of the system': () => v.cancel()
    };
    for (const [what, act] of Object.entries(ways)) {
      for (const finger of ['button', 'picture']) {
        // walking, and the left button held by an on-screen button or by a finger that rests on the picture
        const s = await v.box('#gmStick');
        const place = finger === 'button' ? await v.box('[data-gm-id=b1]') : { x: v.width * 0.4, y: v.height / 2 };
        v.put(0, s.x, s.y);
        v.put(1, place.x, place.y);
        await v.slide({ 0: [[s.x, s.top + 8]] }, 60);
        await sleep(finger === 'picture' ? HOLD_MS : 100);
        const before = await v.waitHeld('KeyW left');
        t.ok(before === 'KeyW left', `before "${what}" (${finger}): pressed is "${before}"`);
        await act();
        const after = await v.waitHeld('');
        t.ok(after === '', `${what} (${finger}): "${after}" stays pressed`);
        if (v.down.size) { // the fingers are still there and move on
          await v.slide({ 0: [[s.x + 40, s.y]], 1: [[place.x - 20, place.y + 20]] }, 100);
          await v.lift(1);
          await v.lift(0);
        }
        await v.events();
        t.ok(await v.held() === '', `${what} (${finger}): "${await v.held()}" is pressed when the fingers are gone`);
        // back to where it began
        if (what === 'the app in the background') {
          await v.hide(false);
          await sleep(600); // the viewer attaches the picture again, and game mode looks twice a second
          await v.page.waitFor('Game mode is there again', () => document.getElementById('gmStick').checkVisibility(), { ms: 3000 });
        }
        await v.page.evaluate(() => { if (document.querySelector('#gmSettings.gmOpen')) window.__trCloseSettings(); });
        if (await v.hasClass('gm-camera')) await switchAim(v, false);
        if (!await v.hasClass('gm-active')) await v.tapOn('#gmToggle');
        await sleep(100);
      }
    }
    await v.events();
    await v.tap(...await v.at(700, 500));
    const events = await v.events();
    t.ok(kinds(events) === 'leftMouseDown leftMouseUp', `a tap after all that: ${kinds(events)}`);
  },

  /** The connection breaks while keys are held; the viewer connects again and game mode goes on. */
  async reconnect(t) {
    const v = await t.open();
    await startGame(t, v, 'camera');
    const s = await v.box('#gmStick');
    const [x, y] = freePlace(v);
    await v.swipe([x - 50, y], [x + 50, y], 100);
    await v.events();
    v.put(0, s.x, s.y);
    await v.slide({ 0: [[s.x, s.top + 8]] }, 60);
    t.ok(await v.waitHeld('KeyW') === 'KeyW', `joystick up: pressed is "${await v.held()}"`);
    await v.drop();
    await v.page.waitFor('The viewer notices it', () => !document.getElementById('connection').hidden, { ms: 15000 });
    await v.connected();
    t.ok(v.connections === 2, `${v.connections} connections`);
    await v.page.waitFor('Game mode is there again', () => document.getElementById('gmStick').checkVisibility(), { ms: 3000 });
    await v.lift(0);
    await v.events();
    t.ok(await v.held() === '', `after the reconnect: pressed is "${await v.held()}"`);

    await v.swipe([x - 100, y], [x + 100, y], 200);
    checkTurn(t, 'camera after the reconnect', await v.events(), 200, 0);
    v.put(0, s.x, s.y);
    await v.slide({ 0: [[s.x, s.top + 8]] }, 60);
    t.ok(await v.waitHeld('KeyW') === 'KeyW', `joystick after the reconnect: pressed is "${await v.held()}"`);
    await v.lift(0);
    await switchAim(v, false);
    await v.events();
    await v.tap(...await v.at(500, 400));
    const events = await v.events();
    t.ok(kinds(events) === 'leftMouseDown leftMouseUp', `tap after the reconnect: ${kinds(events)}`);
    t.near(events.find((e) => e.type === 'leftMouseDown'), { x: 500, y: 400 }, await tolerance(v), 'tap after the reconnect');
  },

  /** A Mac with two displays: after a switch, and after a new resolution, everything still fits. */
  async displays(t) {
    const v = await t.open({ screens: 2 });
    await startGame(t, v, 'camera');
    const [x, y] = freePlace(v);
    const check = async (what) => {
      await v.swipe([x - 50, y], [x + 50, y + 40], 150);
      checkTurn(t, `camera, ${what}`, await v.events(), 100, 40);
      await switchAim(v, false);
      await v.events();
      await v.tap(...await v.at(700, 500));
      const events = await v.events();
      t.ok(kinds(events) === 'leftMouseDown leftMouseUp', `tap, ${what}: ${kinds(events)}`);
      t.near(events.find((e) => e.type === 'leftMouseDown'), { x: 700, y: 500 }, await tolerance(v), `tap, ${what}`);
      await switchAim(v, true);
      await v.events();
    };
    await check('first display');
    const s = await v.box('#gmStick');
    v.put(1, s.x, s.y);
    await v.slide({ 1: [[s.x, s.top + 8]] }, 60);
    t.ok(await v.waitHeld('KeyW') === 'KeyW', `joystick up: pressed is "${await v.held()}"`);
    await v.page.evaluate(() => document.querySelector('.trCorner').click());
    await v.page.waitFor('The settings show both displays', () => document.querySelectorAll('#trSettingsRoot .displayRowMain').length === 2, { ms: 3000 });
    await v.page.evaluate(() => document.querySelectorAll('#trSettingsRoot .displayRowMain')[1].click());
    await v.page.waitFor('The other display is there', (w, h) => { const e = document.getElementById('screen'); return Math.abs(e.videoWidth / e.videoHeight - w / h) < 0.01; }, { args: [1920, 1080] });
    await v.page.evaluate(() => window.__trCloseSettings());
    t.ok(v.connections === 1, 'the viewer connected again for the other display');
    await v.lift(1);
    await v.events();
    t.ok(await v.held() === '', `after the switch: pressed is "${await v.held()}"`);
    await check('second display');
    await v.changeResolution(1280, 800);
    await v.page.waitFor('The picture changes', (w, h) => { const e = document.getElementById('screen'); return Math.abs(e.videoWidth / e.videoHeight - w / h) < 0.01; }, { args: [1280, 800] });
    await sleep(700);
    await check('new resolution');
  },

  /** Every control is inside the window, none covers another, in every size and language. */
  async layout(t) {
    for (const lang of ['en', 'ko', 'ru']) {
      const v = await t.open({ lang });
      const everySize = async (part, look) => {
        for (const size of Object.keys(SIZES)) {
          await v.resize(size);
          await v.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
          await look(`${lang}, ${size}, ${part}`);
          await t.shot(v, `layout-${lang}-${size}-${part}`);
        }
      };
      await startGame(t, v);
      await everySize('game', async (name) => {
        await v.page.evaluate(() => document.getElementById('gmToast').classList.add('gmShow')); // the longest message, from the start
        checkPlaces(t, name, v, await controls(v, '.trCorner, #gmToggle, #gmAim, #gmStick, .gmBtn'), await controls(v, '#gmToast'));
      });
      await v.page.evaluate(() => document.getElementById('gmToast').classList.remove('gmShow'));
      await v.tapOn('#gmToggle', LONG_PRESS_MS);
      t.ok(await v.box('#gmSettings'), `${lang}: a long press does not open the settings`);
      await everySize('settings', async (name) => {
        checkPlaces(t, name, v, await controls(v, '#gmSettingsClose, #gmLayoutOpen, #gmSettingsDone'), []);
        t.ok(await fits(v, '#gmSettings .gmBody'), `${name}: wider than the window`);
      });
      await v.tapOn('#gmLayoutOpen');
      await v.page.waitFor('The buttons can be arranged', () => document.getElementById('gmLayoutBar').checkVisibility(), { ms: 1500 });
      await everySize('arrange', async (name) => checkPlaces(t, name, v, await controls(v, '.trCorner, #gmToggle, #gmLayoutBar, .gmBtn'), []));
      for (const left of ['#gmLayoutBar', '#gmSettings', '#gmStick']) { // the Back button goes back one step at a time
        t.ok(await v.box(left), `${lang}: Back leaves more than one step, ${left} is gone`);
        await v.page.evaluate(() => window.__trCloseSettings());
      }
      t.ok(!await v.hasClass('gm-active'), `${lang}: Back does not end game mode`);
    }
  }
};

// ---------------------------------------------------------------- layout helpers

/** All visible elements for a selector, with their name, place and the space their text needs. */
function controls(v, selector) {
  return v.page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.checkVisibility()).map((e) => {
    const { left, top, right, bottom } = e.getBoundingClientRect();
    const round = parseFloat(getComputedStyle(e).borderTopLeftRadius) >= (right - left) / 2 - 1 || getComputedStyle(e).borderTopLeftRadius === '50%';
    return { name: e.dataset.gmId || e.id || e.className, left, top, right, bottom, round, cut: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 };
  }), selector);
}

function fits(v, selector) {
  return v.page.evaluate((s) => { const e = document.querySelector(s); return e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().right <= innerWidth; }, selector);
}

/** solid: controls that must not cover each other; loose: only have to be inside the window. */
function checkPlaces(t, name, v, solid, loose) {
  for (const c of [...solid, ...loose]) {
    t.ok(c.left >= 0 && c.top >= 0 && c.right <= v.width && c.bottom <= v.height, `${name}: ${c.name} is not completely in the window`);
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
