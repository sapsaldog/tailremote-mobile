/*
 * One official viewer with the scripts of the apps in it, connected to a made-up host: opens the
 * page like the apps do, plays fingers on it and tells what the host makes of it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { sleep } from './browser.mjs';
import { makeHost } from './decode.mjs';
import { HOSTS, makeStatus, startServer } from './server.mjs';

const HERE = import.meta.dirname;
const SCRIPTS = ['i18n.js', 'settings-tab.js', 'host-input.js', 'game-mode.js']; // in this order; a missing file is left out
const PHONE = 'Mozilla/5.0 (Linux; Android 16; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36';

export const SIZES = { phone: [412, 915], landscape: [915, 412], unfolded: [800, 900], tablet: [1180, 820] };

/** The bridge of the apps, there before any script runs. Calls are kept in __bridgeCalls. */
function bridgeStub() {
  const settings = { server: location.origin + '/', saved: [], keepScreenOn: true, ignoreSslErrors: true, version: 'test', platform: 'android' };
  window.__bridgeCalls = [];
  window.TailRemoteApp = {
    getSettingsJson: () => JSON.stringify(settings),
    getDiagnosticsJson: () => '{}'
  };
  for (const name of ['setServer', 'forgetServer', 'setSetting', 'overlay', 'reload', 'toast', 'openUrl', 'scanQr', 'installed', 'gameMode', 'home']) {
    window.TailRemoteApp[name] = (...values) => { window.__bridgeCalls.push([name, ...values]); };
  }
}

export class Viewer {
  /**
   * options: platform 'macos' | 'windows' | 'linux'; screens: how many (1 or 2); size: a name from
   * SIZES or [width, height]; lang 'en' | 'ko' | 'ru'; inject 'load' (Android: when the page has
   * loaded) or 'end' (iPhone: when the document is parsed, before the viewer connects);
   * storage: { key: value } for localStorage, there before the page runs; hold: the host answers
   * only after letIn(), and open() does not wait for the picture.
   */
  static async open(chrome, { web, shared }, options = {}) {
    const v = new Viewer();
    Object.assign(v, { platform: 'macos', screens: 1, size: 'phone', lang: 'en', inject: 'load', storage: {}, hold: false }, options);
    v.displays = HOSTS[v.platform].displays.slice(0, v.screens).map((d) => ({ ...d }));
    v.screen = v.displays[0]; // the display that the viewer shows
    v.host = makeHost(v.platform, v.screen);
    v.frames = []; // everything the viewer sent: { ms, channel, bytes | text, events }
    v.taken = 0;
    v.connections = 0;
    v.down = new Map(); // the fingers on the glass: id -> [x, y]
    let answer; // with hold: true the host does not answer until letIn() is called
    const open = new Promise((resolve) => { answer = resolve; });
    v.letIn = answer;
    if (!v.hold) answer();

    v.hostPage = await chrome.newPage();
    await v.hostPage.evaluate(fs.readFileSync(path.join(HERE, 'fake-host.js'), 'utf8'));
    v.server = await startServer({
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
    });

    const page = v.page = await chrome.newPage();
    const scripts = SCRIPTS.map((name) => path.join(shared, name)).filter((file) => fs.existsSync(file)).map((file) => fs.readFileSync(file, 'utf8'));
    scripts.unshift(`window.__trLang = ${JSON.stringify(v.lang)};`);
    await v.resize(v.size);
    await Promise.all([
      // the apps answer this download themselves
      page.answer('https://dl.tailremote.com/i18n/ko.json', v.lang === 'ko' ? fs.readFileSync(path.join(shared, 'viewer-ko.json'), 'utf8') : '{}'),
      page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }),
      page.send('Emulation.setFocusEmulationEnabled', { enabled: true }),
      page.send('Emulation.setUserAgentOverride', { userAgent: PHONE, platform: 'Linux armv8l', acceptLanguage: 'en-US' }),
      page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(${bridgeStub})();for (const [k, x] of Object.entries(${JSON.stringify(v.storage)})) if (localStorage.getItem(k) === null) localStorage.setItem(k, x);` })
    ]);
    if (v.inject === 'end') {
      const run = scripts.map((source) => `(0, eval)(${JSON.stringify(source)});`).join('\n');
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `addEventListener('DOMContentLoaded', () => { ${run} });` });
    }
    const loaded = page.once('Page.loadEventFired');
    await page.send('Page.navigate', { url: v.server.url });
    await loaded;
    if (v.inject === 'load') for (const source of scripts) await page.evaluate(source + '\n;void 0');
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

  resize(size) {
    [this.width, this.height] = SIZES[size] || size;
    return this.page.send('Emulation.setDeviceMetricsOverride', { width: this.width, height: this.height, deviceScaleFactor: 2, mobile: true });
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

  /** Fetches the new messages from the host page and gives them to the model of the host. */
  async receive() {
    const messages = await this.hostPage.evaluate(() => window.fakeHost.take());
    for (const [ms, channel, data, type] of messages) {
      if (type === 'string') this.frames.push({ ms, channel, text: data, events: [] });
      else this.frames.push({ ms, channel, bytes: data, events: this.host.input(new Uint8Array(Buffer.from(data, 'hex')), ms) });
    }
    return messages.length;
  }

  /**
   * Waits until nothing has come for a moment (the viewer repeats the last position of the pointer
   * for about 200 ms) and returns the events since the last call.
   */
  async events(quietMs = 300) {
    for (let last = Date.now(); Date.now() - last < quietMs; await sleep(40)) {
      if (await this.receive()) last = Date.now();
    }
    const events = this.frames.slice(this.taken).flatMap((frame) => frame.events);
    this.taken = this.frames.length;
    return events;
  }

  /** What is pressed on the host now. */
  async held() {
    await this.receive();
    return this.host.held().sort().join(' ');
  }

  async waitHeld(expected, ms = 1500) {
    const end = Date.now() + ms;
    let held = await this.held();
    while (held !== expected && Date.now() < end) { await sleep(30); held = await this.held(); }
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

  /** The place in the page of a point on the computer's screen. */
  async at(x, y) {
    const r = await this.box('#screen');
    return [r.left + (x / (this.screen.width - 1)) * (r.right - r.left - 1), r.top + (y / (this.screen.height - 1)) * (r.bottom - r.top - 1)];
  }

  hasClass(name) {
    return this.page.evaluate((c) => document.body.classList.contains(c), name);
  }

  // ---------------------------------------------------------------- fingers and keys

  /** One touch message; Chrome compares it with the ones before. ids: the fingers it is about. */
  touch(type, ids) {
    const touchPoints = ids.map((id) => ({ id, x: this.down.get(id)[0], y: this.down.get(id)[1], radiusX: 10, radiusY: 10, force: 1 }));
    return this.page.send('Input.dispatchTouchEvent', { type, touchPoints });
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
    this.down.clear();
    return this.touch('touchCancel', []);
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

  async tap(x, y, ms = 60) {
    const down = this.put(0, x, y);
    await sleep(ms);
    await Promise.all([down, this.lift(0)]);
  }

  async swipe(from, to, ms = 300) {
    const down = this.put(0, ...from);
    await this.slide({ 0: [to] }, ms);
    await Promise.all([down, this.lift(0)]);
  }

  async tapOn(selector, ms) {
    const box = await this.box(selector);
    if (!box) throw new Error(selector + ' cannot be seen');
    await this.tap(box.x, box.y, ms);
  }

  async press(code, key, keyCode) {
    await this.page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key, windowsVirtualKeyCode: keyCode });
    await this.page.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: keyCode });
  }

  /** As if the app went to the background, or came back. */
  hide(hidden) {
    return this.page.evaluate((h) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    }, hidden);
  }

  /** The connection breaks. The viewer notices this only after a while; it reconnects by itself. */
  async drop() {
    await this.receive();
    await this.hostPage.evaluate(() => window.fakeHost.drop());
    return this.host.release();
  }
}
