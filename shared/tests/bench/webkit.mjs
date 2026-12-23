/*
 * WebKit, the engine of Safari and of the iPhone app, in the build that Playwright makes for tests. It
 * runs without a window and takes real touches of several fingers, which Safari on a Mac cannot.
 * This uses only the browser, not the npm package: it is driven over its own protocol (protocol.json
 * beside it), messages that end with a zero byte on two pipes. "npx playwright install webkit" puts it
 * into the folder below; WEBKIT is another place for it.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Calls, Page, sleep } from './browser.mjs';

const BUILDS = path.join(os.homedir(), 'Library/Caches/ms-playwright');

function newestBuild() {
  const builds = fs.existsSync(BUILDS) ? fs.readdirSync(BUILDS).filter((name) => /^webkit-\d+$/.test(name)) : [];
  if (!builds.length) throw new Error('No WebKit in ' + BUILDS);
  return path.join(BUILDS, builds.sort((a, b) => a.slice(7) - b.slice(7)).at(-1));
}

export async function startWebKit() {
  const script = path.join(process.env.WEBKIT || newestBuild(), 'pw_run.sh');
  const webkit = spawn(script, ['--inspector-pipe', '--headless', '--no-startup-window'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], detached: true });
  let running = true;
  webkit.on('exit', () => { running = false; });
  const cleanUp = () => { if (running) try { process.kill(-webkit.pid, 'SIGKILL'); } catch { /* it has just ended */ } };
  process.on('exit', cleanUp);

  const calls = new Calls((message) => webkit.stdio[3].write(JSON.stringify(message) + '\0'));
  const pages = new Map();
  let early = []; // the first messages of a page come before its id
  let rest = Buffer.alloc(0);
  webkit.stdio[3].on('error', () => {});
  webkit.stdio[4].on('data', (data) => {
    rest = Buffer.concat([rest, data]);
    for (let end; (end = rest.indexOf(0)) >= 0; rest = rest.subarray(end + 1)) {
      const message = JSON.parse(rest.subarray(0, end));
      if (message.id) calls.answer(message);
      else if (pages.has(message.pageProxyId)) pages.get(message.pageProxyId).onEvent(message.method, message.params);
      else early.push(message);
    }
  });
  await calls.send('Playwright.enable');

  return {
    async newPage() {
      const { browserContextId } = await calls.send('Playwright.createContext');
      const { pageProxyId } = await calls.send('Playwright.createPage', { browserContextId });
      const page = new WebKitPage((method, params) => calls.send(method, params, { pageProxyId }));
      page.navigate = (url) => calls.send('Playwright.navigate', { url, pageProxyId });
      page.close = async () => {
        pages.delete(pageProxyId);
        await calls.send('Playwright.deleteContext', { browserContextId });
      };
      pages.set(pageProxyId, page);
      for (const { method, params } of early.filter((message) => message.pageProxyId === pageProxyId)) page.onEvent(method, params);
      early = [];
      await page.ready;
      return page;
    },
    async close() {
      const ended = new Promise((resolve) => webkit.on('exit', resolve));
      calls.send('Playwright.close').catch(() => {});
      await Promise.race([ended, sleep(2000)]);
      cleanUp();
    }
  };
}

/** On an iPhone the system makes a click of a tap, unless the page took the touch for itself. WebKit on a Mac does not. */
function clickAfterTap() {
  let start = null;
  addEventListener('touchstart', (event) => { start = event; }, { capture: true, passive: true });
  addEventListener('touchend', (end) => {
    const [from, to] = [start.changedTouches[0], end.changedTouches[0]];
    const tap = end.timeStamp - start.timeStamp < 500 && Math.hypot(to.clientX - from.clientX, to.clientY - from.clientY) < 10;
    if (tap) setTimeout((begin) => { if (!begin.defaultPrevented && !end.defaultPrevented) end.target.click(); }, 0, start);
  }, { capture: true, passive: true });
}

/**
 * A page has two addresses: WebKit's side of it (send) and the process that shows the document (tell).
 * The second one changes when the page goes to another site, and then needs all settings again.
 */
class WebKitPage extends Page {
  constructor(send) {
    super();
    this.send = send;
    this.target = null;
    this.touches = 0;
    this.numbers = new Map(); // finger -> number of its touch
    this.inner = new Calls(({ id: call, method, params, targetId }) => {
      send('Target.sendMessageToTarget', { targetId, message: JSON.stringify({ id: call, method, params }) }).catch((error) => this.inner.answer({ id: call, error }));
    });
    this.settings = [
      ['Page.enable'], ['Runtime.enable'], ['Console.enable'],
      ['Page.setTouchEmulationEnabled', { enabled: true }],
      ['Page.overrideSetting', { setting: 'ICECandidateFilteringEnabled', value: false }] // plain addresses instead of mDNS names
    ];
    this.ready = new Promise((resolve) => { this.isReady = resolve; });
  }

  tell(method, params, targetId = this.target) {
    return this.inner.send(method, params, { targetId });
  }

  /** A setting for this document and for the ones that follow. */
  async set(method, params) {
    this.settings = [...this.settings.filter((s) => s[0] !== method || method === 'Page.overrideSetting'), [method, params]];
    await this.tell(method, params);
  }

  async onEvent(method, params) {
    if (method === 'Target.targetCreated' && params.targetInfo.type === 'page') {
      const { targetId, isProvisional, isPaused } = params.targetInfo;
      await Promise.all(this.settings.map(([name, values]) => this.tell(name, values, targetId)));
      if (isPaused) await this.send('Target.resume', { targetId });
      if (!isProvisional) this.target = targetId;
      this.isReady();
    } else if (method === 'Target.didCommitProvisionalTarget') {
      this.target = params.newTargetId;
    } else if (method === 'Target.dispatchMessageFromTarget') {
      const message = JSON.parse(params.message);
      if (message.id) this.inner.answer(message);
      else if (message.method === 'Page.loadEventFired') this.loaded?.();
      else if (message.method === 'Console.messageAdded' && message.params.message.level === 'error') {
        const { text, url = '' } = message.params.message;
        // about the viewport of the official page: only Chrome knows this key
        if (!text.startsWith('Viewport argument key "interactive-widget"')) this.errors.push(`${text} ${url}`.trim());
      }
    }
  }

  async run(expression) {
    const code = `(async () => JSON.stringify(await (${expression.replace(/;\s*$/, '')}\n)))()`;
    const { result } = await this.tell('Runtime.evaluate', { expression: code });
    const { result: value, wasThrown } = await this.tell('Runtime.awaitPromise', { promiseObjectId: result.objectId, returnByValue: true });
    if (wasThrown) throw new Error(value.description || String(value.value));
    return value.value === undefined ? undefined : JSON.parse(value.value);
  }

  before(source) {
    return this.set('Page.setBootstrapScript', { source: `(${clickAfterTap})();\n${source}` });
  }

  async open(url) {
    const loaded = new Promise((resolve) => { this.loaded = resolve; });
    await this.navigate(url);
    await loaded;
  }

  async phone(userAgent) {
    await this.set('Page.overrideUserAgent', { value: userAgent });
    await this.set('Page.overridePlatform', { value: 'iPhone' });
    await this.send('Emulation.setActiveAndFocused', { active: true });
  }

  /** WebKit on a Mac has no safe area: env(safe-area-inset-top) and the others stay 0. */
  async resize(width, height) {
    await this.set('Page.setScreenSizeOverride', { width, height });
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, fixedLayout: false });
    return {};
  }

  /**
   * WebKit takes whole pixels only. The pointer events are like those of an iPhone, where every touch
   * has a new number. The lists of a touch event (event.touches) hold only the fingers that this event
   * is about.
   */
  touch(type, points) {
    if (type === 'touchStart') for (const { id } of points) this.numbers.set(id, ++this.touches);
    return this.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(({ id, x, y }) => ({ id: this.numbers.get(id), x: Math.round(x), y: Math.round(y) })) });
  }

  key(down, code, key, keyCode) {
    return this.send('Input.dispatchKeyEvent', { type: down ? 'keyDown' : 'keyUp', code, key, windowsVirtualKeyCode: keyCode, macCommands: [] });
  }

  async screenshot(file) {
    const { width, height } = await this.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    const { dataURL } = await this.tell('Page.snapshotRect', { x: 0, y: 0, width, height, coordinateSystem: 'Viewport' });
    fs.writeFileSync(file, Buffer.from(dataURL.split(',')[1], 'base64'));
  }
}
