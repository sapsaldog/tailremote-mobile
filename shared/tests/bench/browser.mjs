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
  const waiting = new Map();
  const pages = new Map();
  let lastId = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const { resolve, reject, method } = waiting.get(message.id);
      waiting.delete(message.id);
      if (message.error) reject(new Error(`${method}: ${message.error.message}`));
      else resolve(message.result);
    } else {
      pages.get(message.sessionId)?.onEvent(message.method, message.params);
    }
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    waiting.set(++lastId, { resolve, reject, method });
    socket.send(JSON.stringify({ id: lastId, method, params, sessionId }));
  });

  // with this permission WebRTC uses every network address of the computer, also 127.0.0.1
  await send('Browser.grantPermissions', { permissions: ['audioCapture'] });

  return {
    async newPage() {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow: true });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const page = new Page((method, params) => send(method, params, sessionId), async () => {
        pages.delete(sessionId);
        await send('Target.closeTarget', { targetId });
      });
      pages.set(sessionId, page);
      await Promise.all(['Page.enable', 'Runtime.enable', 'Log.enable'].map((method) => page.send(method)));
      return page;
    },
    async close() {
      const ended = new Promise((resolve) => chrome.on('exit', resolve));
      if (running) { send('Browser.close').catch(() => {}); await Promise.race([ended, sleep(2000)]); }
      cleanUp();
    }
  };
}

class Page {
  constructor(send, close) {
    this.send = send;
    this.close = close;
    this.errors = []; // everything the page reports as an error
    this.listeners = [];
    this.answers = [];
  }

  onEvent(method, params) {
    if (method === 'Runtime.exceptionThrown') {
      const { exception, text } = params.exceptionDetails;
      this.errors.push('uncaught ' + (exception?.description || text).split('\n').slice(0, 2).join(' '));
    } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      this.errors.push('console.error ' + params.args.map((a) => a.value ?? a.description).join(' '));
    } else if (method === 'Log.entryAdded' && params.entry.level === 'error') {
      this.errors.push(`${params.entry.text} ${params.entry.url || ''}`.trim());
    }
    if (method === 'Fetch.requestPaused') {
      const body = Buffer.from(this.answers.find((a) => params.request.url.startsWith(a.url)).json).toString('base64');
      const responseHeaders = Object.entries({ 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }).map(([name, value]) => ({ name, value }));
      this.send('Fetch.fulfillRequest', { requestId: params.requestId, responseCode: 200, responseHeaders, body }).catch(() => {});
    }
    this.listeners = this.listeners.filter((l) => l.method !== method || (l.resolve(params), false));
  }

  /** Answers requests for this address with this text, instead of the network. */
  answer(url, json) {
    this.answers.push({ url, json });
    return this.send('Fetch.enable', { patterns: this.answers.map((a) => ({ urlPattern: a.url + '*' })) });
  }

  once(method) {
    return new Promise((resolve) => this.listeners.push({ method, resolve }));
  }

  /** Runs a function (or an expression) in the page and returns its value. */
  async evaluate(what, ...args) {
    const expression = typeof what === 'function' ? `(${what})(...${JSON.stringify(args)})` : what;
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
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

  async screenshot(file) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
  }
}
