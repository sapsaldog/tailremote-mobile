/*
 * Headless Google Chrome, driven over the DevTools protocol. No packages: Node has WebSocket.
 * Chrome runs with its own temporary profile and cannot reach anything outside this computer.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const FLAGS = [
  '--headless=new', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--mute-audio',
  '--hide-scrollbars', '--lang=en-US', '--disable-background-networking', '--disable-component-update', '--disable-sync',
  '--autoplay-policy=no-user-gesture-required',
  // pages that are not in front must keep running
  '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
  // WebRTC between two pages: plain addresses instead of mDNS names, and 127.0.0.1 is one of them
  '--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection',
  '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1',
  // the first picture of the hardware encoder can take seconds
  '--disable-accelerated-video-encode', '--disable-accelerated-video-decode'
];

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * What the bench needs of a page. Each browser adds
 *   run(expression)                    the value of an expression, also of a promise
 *   before(source)                     this script runs in every new document before everything else
 *   open(url)                          goes there and waits until the page has loaded
 *   phone(userAgent)                   a touch screen, and always in front
 *   resize(width, height, safe)        safe: what the system covers, { top, right, bottom, left };
 *                                      returns what of it the browser can do
 *   touch(type, points)                'touchStart', 'touchMove', 'touchEnd' or 'touchCancel'; points: the
 *                                      fingers that this is about, [{ id, x, y }]
 *   key(down, code, key, keyCode)      a key of a real keyboard
 *   screenshot(file), close()
 */
export class Page {
  errors = []; // everything the page reports as an error

  /** Runs a function (or an expression) in the page and returns its value. */
  evaluate(what, ...args) {
    return this.run(typeof what === 'function' ? `(${what})(...${JSON.stringify(args)})` : what);
  }

  /** Waits until the function returns something true, and returns that. */
  async waitFor(text, what, { ms = 8000, args = [] } = {}) {
    for (const end = Date.now() + ms; ;) {
      const value = await this.evaluate(what, ...args);
      if (value) return value;
      if (Date.now() > end) throw new Error(`${text}: still not after ${ms / 1000} s`);
      await sleep(25);
    }
  }
}

/** Sends numbered messages and hands out the answers. write(message) passes an object to the browser. */
export class Calls {
  waiting = new Map();
  last = 0;

  constructor(write) { this.write = write; }

  send(method, params = {}, more = {}) {
    return new Promise((resolve, reject) => {
      this.waiting.set(++this.last, { resolve, reject, method });
      this.write({ id: this.last, method, params, ...more });
    });
  }

  answer({ id, result, error }) {
    const call = this.waiting.get(id);
    this.waiting.delete(id);
    if (error) call?.reject(new Error(`${call.method}: ${error.message}`));
    else call?.resolve(result);
  }
}

export async function startChrome() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-bench-'));
  const chrome = spawn(CHROME, [...FLAGS, '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  let running = true;
  chrome.on('exit', () => { running = false; });
  const cleanUp = () => {
    if (running) chrome.kill('SIGKILL');
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); } catch { /* the system empties this folder */ }
  };
  process.on('exit', cleanUp);

  let address = null;
  for (let i = 0; i < 200 && !address && running; i++) {
    await sleep(50);
    try {
      const [port, target] = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n');
      if (target) address = `ws://127.0.0.1:${port}${target}`;
    } catch { /* not there yet */ }
  }
  if (!address) throw new Error('Chrome did not start: ' + CHROME);

  const socket = new WebSocket(address);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('No connection to Chrome')); });
  const calls = new Calls((message) => socket.send(JSON.stringify(message)));
  const pages = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) calls.answer(message);
    else pages.get(message.sessionId)?.onEvent(message.method, message.params);
  };

  // with this permission WebRTC uses every network address of the computer, also 127.0.0.1
  await calls.send('Browser.grantPermissions', { permissions: ['audioCapture'] });

  return {
    async newPage() {
      const { targetId } = await calls.send('Target.createTarget', { url: 'about:blank', newWindow: true });
      const { sessionId } = await calls.send('Target.attachToTarget', { targetId, flatten: true });
      const page = new ChromePage((method, params) => calls.send(method, params, { sessionId }), async () => {
        pages.delete(sessionId);
        await calls.send('Target.closeTarget', { targetId });
      });
      pages.set(sessionId, page);
      await Promise.all(['Page.enable', 'Runtime.enable', 'Log.enable'].map((method) => page.send(method)));
      return page;
    },
    async close() {
      const ended = new Promise((resolve) => chrome.on('exit', resolve));
      if (running) { calls.send('Browser.close').catch(() => {}); await Promise.race([ended, sleep(2000)]); }
      cleanUp();
    }
  };
}

class ChromePage extends Page {
  constructor(send, close) {
    super();
    this.send = send;
    this.close = close;
  }

  onEvent(method, params) {
    if (method === 'Page.loadEventFired') this.loaded?.();
    if (method === 'Runtime.exceptionThrown') {
      const { exception, text } = params.exceptionDetails;
      this.errors.push('uncaught ' + (exception?.description || text).split('\n').slice(0, 2).join(' '));
    } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      this.errors.push('console.error ' + params.args.map((a) => a.value ?? a.description).join(' '));
    } else if (method === 'Log.entryAdded' && params.entry.level === 'error') {
      this.errors.push(`${params.entry.text} ${params.entry.url || ''}`.trim());
    }
  }

  async run(expression) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  }

  before(source) {
    return this.send('Page.addScriptToEvaluateOnNewDocument', { source });
  }

  async open(url) {
    const loaded = new Promise((resolve) => { this.loaded = resolve; });
    await this.send('Page.navigate', { url });
    await loaded;
  }

  phone(userAgent) {
    return Promise.all([
      this.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }),
      this.send('Emulation.setFocusEmulationEnabled', { enabled: true }),
      this.send('Emulation.setUserAgentOverride', { userAgent, platform: /iPhone/.test(userAgent) ? 'iPhone' : 'Linux armv8l', acceptLanguage: 'en-US' })
    ]);
  }

  async resize(width, height, safe = {}) {
    await this.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, right: 0, bottom: 0, left: 0, ...safe } });
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
    return safe;
  }

  touch(type, points) {
    // a cancelled touch is over for all fingers, and Chrome wants none in the list
    const touchPoints = type === 'touchCancel' ? [] : points.map((p) => ({ ...p, radiusX: 10, radiusY: 10, force: 1 }));
    return this.send('Input.dispatchTouchEvent', { type, touchPoints });
  }

  key(down, code, key, keyCode) {
    return this.send('Input.dispatchKeyEvent', { type: down ? 'rawKeyDown' : 'keyUp', code, key, windowsVirtualKeyCode: keyCode });
  }

  async screenshot(file) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
  }
}
