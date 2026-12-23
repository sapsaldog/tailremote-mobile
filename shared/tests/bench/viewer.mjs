/*
 * One official viewer with the scripts of the apps in it, connected to a made-up host: opens the
 * page like the apps do, plays fingers on it and tells what the host makes of it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { sleep } from './browser.mjs';
import { makeHost } from './decode.mjs';
import { HOSTS, makeStatus, startServer } from './server.mjs';

const FAKE_HOST = fs.readFileSync(path.join(import.meta.dirname, 'fake-host.js'), 'utf8');
const SCRIPTS = ['i18n.js', 'settings-tab.js', 'host-input.js', 'game-mode.js']; // in this order
const MARK = 'bench-mark-';

/** Sizes of the window, and what the system covers there: a camera, rounded corners, the home indicator. */
export const SIZES = {
  phone: [412, 915],
  landscape: [915, 412],
  unfolded: [800, 900],
  tablet: [1180, 820],
  iphone: [393, 852, { top: 59, bottom: 34 }],
  'iphone-landscape': [852, 393, { left: 59, right: 59, bottom: 21 }],
  ipad: [744, 1133, { top: 24, bottom: 20 }],
  'ipad-landscape': [1133, 744, { top: 24, bottom: 20 }]
};

/** The apps: Android runs the scripts when the page has loaded, the iPhone as soon as it is parsed, before the viewer connects. */
const APPS = {
  android: { platform: 'Android', early: false, userAgent: 'Mozilla/5.0 (Linux; Android 16; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36' },
  iphone: { platform: 'iPhone', early: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148' }
};

/** Runs before everything else in the page. */
function prepare({ storage }) {
  for (const [key, value] of Object.entries(storage)) if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
  Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }); // WebKit on a Mac says 0
  // the viewer's data channels, for the marks of flush()
  window.__benchChannels = [];
  const create = RTCPeerConnection.prototype.createDataChannel;
  RTCPeerConnection.prototype.createDataChannel = function (...values) {
    const channel = create.apply(this, values);
    window.__benchChannels.push(channel);
    return channel;
  };
  // what the scripts call in the app
  window.__bridgeCalls = [];
  Object.defineProperty(window, 'webkit', { value: { messageHandlers: { app: { postMessage: (call) => { window.__bridgeCalls.push(call); } } } } });
}

/** Stands for WebAppBridge.java, or for bridge.js of the iPhone app if this checkout does not have it. */
function bridgeStub({ settings, diagnostics, viewerTexts }) {
  window.TailRemoteApp = {
    getSettingsJson: () => JSON.stringify(settings),
    getDiagnosticsJson: () => JSON.stringify(diagnostics)
  };
  for (const name of ['setServer', 'forgetServer', 'setSetting', 'overlay', 'reload', 'toast', 'openUrl', 'scanQr', 'installed', 'gameMode']) {
    window.TailRemoteApp[name] = (...values) => { window.__bridgeCalls.push([name, ...values]); };
  }
  const { fetch } = window; // the apps answer this download themselves
  window.fetch = (...values) => (String(values[0]).startsWith('https://dl.tailremote.com/i18n/') ? Promise.resolve(Response.json(viewerTexts)) : fetch(...values));
}

export class Viewer {
  /**
   * browsers: { host, viewer }, where the two pages run; the made-up host needs Chrome.
   * options: app 'android' | 'iphone'; platform 'macos' | 'windows' | 'linux'; screens: how many the
   * host has (1 or 2); size: a name from SIZES or [width, height]; lang 'en' | 'ko' | 'ru';
   * storage: { key: value } for localStorage, there before the page runs; hold: the host answers
   * only after letIn(), and open() does not wait for the picture.
   */
  static async open(browsers, { web, shared }, options = {}) {
    const v = new Viewer();
    Object.assign(v, { app: browsers.host === browsers.viewer ? 'android' : 'iphone', platform: 'macos', screens: 1, size: 'phone', lang: 'en', storage: {}, hold: false }, options);
    v.displays = HOSTS[v.platform].displays.slice(0, v.screens).map((d) => ({ ...d }));
    v.screen = v.displays[0]; // the display that the viewer shows
    v.host = makeHost(v.platform, v.screen);
    v.frames = []; // everything the viewer sent: { ms, channel, bytes | text, events }
    v.taken = 0;
    v.marks = new Map(); // see flush()
    v.connections = 0;
    v.down = new Map(); // the fingers on the glass: id -> [x, y]
    let answer; // with hold: true the host does not answer until letIn() is called
    const open = new Promise((resolve) => { answer = resolve; });
    v.letIn = answer;
    if (!v.hold) answer();

    [v.hostPage, v.page, v.server] = await Promise.all([
      browsers.host.newPage(),
      browsers.viewer.newPage(),
      startServer({
        web,
        status: () => makeStatus(v.platform, v.displays),
        show: (id) => v.show(id),
        connect: async (sdp, id) => {
          await open;
          await v.show(id);
          v.host = makeHost(v.platform, v.screen);
          v.connections++;
          return v.hostPage.evaluate((offer) => window.fakeHost.connect(offer), sdp);
        }
      })
    ]);

    const { early, platform, userAgent } = APPS[v.app];
    const read = (file) => fs.readFileSync(path.join(shared, file), 'utf8');
    const facts = {
      lang: v.lang,
      viewerTexts: v.lang === 'ko' ? JSON.parse(read('viewer-ko.json')) : {},
      settings: { server: v.server.url, saved: [], keepScreenOn: true, ignoreSslErrors: true, version: 'test', platform },
      diagnostics: { server: v.server.url, lastError: '', failBarVisible: false }
    };
    const real = path.join(shared, '../ios/TailRemote/bridge.js');
    const bridge = v.app === 'iphone' && fs.existsSync(real) ? fs.readFileSync(real, 'utf8') : `(${bridgeStub})`;
    const scripts = [`window.__trLang = ${JSON.stringify(v.lang)};`, ...SCRIPTS.map(read)];
    const run = (list) => { for (const source of list) (0, eval)(source); };
    await Promise.all([
      v.hostPage.evaluate((source) => { (0, eval)(source); }, FAKE_HOST),
      v.setSize(v.size),
      v.page.phone(userAgent),
      v.page.before(`(${prepare})(${JSON.stringify({ storage: v.storage })});\n${bridge}(${JSON.stringify(facts)});` +
        (early ? `\naddEventListener('DOMContentLoaded', () => (${run})(${JSON.stringify(scripts)}));` : ''))
    ]);
    await v.page.open(v.server.url);
    if (!early) await v.page.evaluate(run, scripts);
    if (!v.hold) await v.connected();
    return v;
  }

  /** Waits for the picture. */
  connected() {
    return this.page.waitFor('The viewer shows the picture', () => {
      const video = document.getElementById('screen');
      return document.getElementById('connection').hidden && video.videoWidth > 0 && video.getVideoPlaybackQuality().totalVideoFrames > 0;
    }, { ms: 15000 });
  }

  async setSize(size) {
    const [width, height, safe = {}] = SIZES[size] || size;
    Object.assign(this, { width, height, safe: await this.page.resize(width, height, safe) });
  }

  /** A new size of the window, for example because the phone was turned. */
  async resize(size) {
    await this.setSize(size);
    await this.page.waitFor('The window has its new size', (w, h) => innerWidth === w && innerHeight === h, { args: [this.width, this.height] });
    await this.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done()))); // the resize event comes before that
  }

  async close() {
    await Promise.all([this.page.close(), this.hostPage.close()]);
    this.server.close();
  }

  // ---------------------------------------------------------------- the host

  /** The viewer chose the display with this id; they count from 1. */
  async show(id) {
    await this.receive();
    this.screen = this.displays[id - 1];
    this.host.show(this.screen);
    await this.hostPage.evaluate((w, h) => window.fakeHost.show(w, h), this.screen.width, this.screen.height);
  }

  /** The display gets another resolution, for example because a game starts. Mac hosts do not tell the viewer. */
  async changeResolution(width, height) {
    await this.receive();
    Object.assign(this.screen, { width, height });
    this.host.screen = { x: 0, y: 0, width, height };
    await this.hostPage.evaluate((w, h) => window.fakeHost.show(w, h), width, height);
    if (this.platform !== 'macos') await this.hostPage.evaluate(() => window.fakeHost.send('display-configuration-changed'));
  }

  /** The connection breaks. The viewer notices this only after a while; it reconnects by itself. */
  async drop() {
    await this.receive();
    await this.hostPage.evaluate(() => window.fakeHost.drop());
    this.host.release();
  }

  /** Fetches the new messages from the host page and gives them to the model of the host. */
  async receive() {
    for (const [ms, channel, data, type] of await this.hostPage.evaluate(() => window.fakeHost.take())) {
      if (type !== 'string') this.frames.push({ ms, channel, bytes: data, events: this.host.input(new Uint8Array(Buffer.from(data, 'hex')), ms) });
      else if (data.startsWith(MARK)) this.marks.set(data, [...this.marks.get(data) || [], ms]);
      else this.frames.push({ ms, channel, text: data, events: [] });
    }
  }

  /**
   * Waits this long in the page, and then until all that the page has sent is at the host. Returns the
   * time there. The timers of a page on a busy computer can be 0.1 s late; a stream of messages keeps
   * the page awake, and they are on time.
   */
  async flush(ms) {
    const mark = MARK + (this.marks.size + 1);
    this.marks.set(mark, []);
    const sent = await this.page.evaluate((wait, text) => new Promise((done) => {
      const end = performance.now() + wait;
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => {
        if (performance.now() < end) return port2.postMessage(0);
        const open = window.__benchChannels.filter((channel) => channel.readyState === 'open');
        for (const channel of open) channel.send(text);
        done(open.length);
      };
      port2.postMessage(0);
    }), ms, mark);
    for (const end = Date.now() + 1000; Date.now() < end; await sleep(4)) {
      await this.receive();
      if (this.marks.get(mark).length >= sent) break;
    }
    return this.marks.get(mark).at(-1) ?? this.hostPage.evaluate(() => performance.now());
  }

  /**
   * The events since the last call, when the page has nothing more to send by itself: game mode ends
   * a short press after 50 ms, and the viewer repeats the last position of the pointer for 185 ms.
   */
  async events() {
    const now = await this.flush(70);
    const last = this.frames.findLast((frame) => frame.channel === 'mouse');
    if (last && now - last.ms < 195) await this.flush(195 - (now - last.ms));
    const events = this.frames.slice(this.taken).flatMap((frame) => frame.events);
    this.taken = this.frames.length;
    return events;
  }

  /** What is pressed on the host now. */
  async held() {
    await this.receive();
    return this.host.held().sort().join(' ');
  }

  /** Waits until exactly this is pressed. Returns what is pressed in the end. */
  async waitHeld(expected, ms = 1500) {
    const end = Date.now() + ms;
    let held = await this.held();
    while (held !== expected && Date.now() < end) { await sleep(10); held = await this.held(); }
    return held;
  }

  /** The frames as text, for a look at a failure. */
  trace() {
    const start = this.frames[0]?.ms || 0;
    return this.frames.map((f) => [(f.ms - start).toFixed(0).padStart(6), f.channel.padEnd(5), f.text || f.bytes,
      ...f.events.map(({ ms, ...e }) => JSON.stringify(e, (k, n) => (typeof n === 'number' ? Math.round(n * 100) / 100 : n)))].join('  ')).join('\n');
  }

  // ---------------------------------------------------------------- the page

  /** Where the element is: { x, y (its middle), left, top, right, bottom }, or null if it cannot be seen. */
  box(selector) {
    return this.page.evaluate((s) => {
      const e = document.querySelector(s);
      if (!e || !e.checkVisibility({ visibilityProperty: true })) return null;
      const { left, top, right, bottom } = e.getBoundingClientRect();
      return right > left && bottom > top ? { x: (left + right) / 2, y: (top + bottom) / 2, left, top, right, bottom } : null;
    }, selector);
  }

  /** Waits for the element, and returns where it is. */
  async waitFor(selector, ms = 3000) {
    for (const end = Date.now() + ms; ; await sleep(10)) {
      const box = await this.box(selector);
      if (box) return box;
      if (Date.now() > end) throw new Error(`${selector} cannot be seen after ${ms / 1000} s`);
    }
  }

  /** The place in the page of a point on the computer's screen. */
  async at(x, y) {
    const r = await this.box('#screen');
    return [r.left + (x / (this.screen.width - 1)) * (r.right - r.left - 1), r.top + (y / (this.screen.height - 1)) * (r.bottom - r.top - 1)];
  }

  hasClass(name) {
    return this.page.evaluate((c) => document.body.classList.contains(c), name);
  }

  /** The calls of this method of the app, as a list of what was passed. */
  calls(name) {
    return this.page.evaluate((n) => window.__bridgeCalls.filter((c) => c[0] === n).map((c) => c.slice(1)), name);
  }

  // ---------------------------------------------------------------- fingers and keys

  /** ids: the fingers that go down, move or go up; the others stay as they are. */
  touch(type, ids) {
    return this.page.touch(type, ids.map((id) => ({ id, x: this.down.get(id)[0], y: this.down.get(id)[1] })));
  }

  put(id, x, y) {
    this.down.set(id, [x, y]);
    return this.touch('touchStart', [id]);
  }

  lift(id) {
    const done = this.touch('touchEnd', [id]);
    this.down.delete(id);
    return done;
  }

  /** The system takes the fingers away, for example for a gesture of its own. */
  cancel() {
    const done = this.touch('touchCancel', [...this.down.keys()]);
    this.down.clear();
    return done;
  }

  /**
   * Moves fingers at the same time: moves is { id: [[x, y], …] }, places that the finger passes at an
   * even speed. Nothing waits for the page, so the times are right on a slow computer too.
   */
  async slide(moves, ms = 300) {
    const start = performance.now();
    const paths = Object.entries(moves).map(([id, places]) => [Number(id), [this.down.get(Number(id)), ...places]]);
    const sent = [];
    for (let part = 0; part < 1;) {
      await sleep(12);
      part = Math.min(1, (performance.now() - start) / ms);
      for (const [id, places] of paths) {
        const at = part * (places.length - 1);
        const n = Math.min(places.length - 2, Math.floor(at));
        this.down.set(id, [0, 1].map((k) => places[n][k] + (places[n + 1][k] - places[n][k]) * (at - n)));
      }
      sent.push(this.touch('touchMove', paths.map(([id]) => id)));
    }
    await Promise.all(sent);
  }

  async tap(x, y, ms = 40) {
    const down = this.put(0, x, y);
    await sleep(ms);
    await Promise.all([down, this.lift(0)]);
  }

  async swipe(from, to, ms = 300) {
    const down = this.put(0, ...from);
    await this.slide({ 0: [to] }, ms);
    await Promise.all([down, this.lift(0)]);
  }

  /** A tap on the middle of an element, with another finger than the ones of the test. */
  async tapOn(selector) {
    const box = await this.waitFor(selector);
    const down = this.put(9, box.x, box.y);
    await sleep(40);
    await Promise.all([down, this.lift(9)]);
  }

  async press(code, key, keyCode) {
    await this.page.key(true, code, key, keyCode);
    await this.page.key(false, code, key, keyCode);
  }

  /** As if the app went to the background, or came back. */
  hide(hidden) {
    return this.page.evaluate((h) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    }, hidden);
  }
}
