/*
 * The web server of a made-up TailRemote host on 127.0.0.1: the official viewer from a checkout of
 * the official repository, and the answers to /api/* that a host of version 2.4 gives.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json'
};

/** What the three kinds of hosts say about themselves; displays in points and pixels. */
export const HOSTS = {
  macos: { name: 'Test Mac', displays: [{ width: 1512, height: 982, scale: 2 }, { width: 1920, height: 1080, scale: 1 }] },
  windows: { name: 'Test PC', displays: [{ width: 1920, height: 1080, scale: 1 }, { width: 1280, height: 1024, scale: 1 }] },
  linux: { name: 'Test Linux', displays: [{ width: 1600, height: 900, scale: 1 }, { width: 1280, height: 1024, scale: 1 }] }
};

export function makeStatus(platform, displays) {
  return {
    name: HOSTS[platform].name,
    platform,
    url: '',
    sameDevice: false,
    networkError: null,
    displayError: null,
    screenRecording: true,
    accessibility: true,
    launchAtLogin: true,
    connections: 0,
    sessions: [],
    displays: displays.map((d, i) => ({
      id: String(i + 1),
      name: 'Display ' + (i + 1),
      width: d.width,
      height: d.height,
      pixelWidth: d.width * d.scale,
      pixelHeight: d.height * d.scale,
      refreshRate: 60,
      primary: i === 0,
      isVirtual: false,
      canRestore: false,
      modes: []
    })),
    codecs: ['H264'],
    localSettings: false,
    update: { current: '2.4.0', state: 'idle' },
    direct: { enabled: false, listening: false, port: 0, addresses: [] },
    lan: []
  };
}

/**
 * web: the folder with the viewer; status(): see makeStatus; connect(sdp, id of the display): answers
 * the offer of a viewer; show(id): a connected viewer chose another display.
 * Returns { url, requests, close }.
 */
export async function startServer({ web, status, connect, show }) {
  const requests = []; // "POST /api/offer" and so on
  let sessions = 0;

  async function api(method, route, body) {
    if (method === 'GET' && route === '/api/status') return status();
    if (method === 'GET' && /^\/api\/displays\/\d+\/modes$/.test(route)) return status().displays.map((d) => ({ width: d.pixelWidth, height: d.pixelHeight }));
    if (method === 'POST' && route === '/api/offer') return { sessionID: 'session-' + ++sessions, sdp: await connect(body.sdp, body.displayID) };
    if (method === 'POST' && /^\/api\/sessions\/[^/]+\/display$/.test(route)) await show(body.displayId);
    if (route.startsWith('/api/sessions/')) return {};
    return null;
  }

  const server = http.createServer(async (request, response) => {
    const route = new URL(request.url, 'http://localhost').pathname;
    const reply = (code, type, body) => {
      response.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff' });
      response.end(body);
    };
    if (route.startsWith('/api/')) {
      requests.push(`${request.method} ${route}`);
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      try {
        const answer = await api(request.method, route, chunks.length ? JSON.parse(Buffer.concat(chunks)) : null);
        reply(answer ? 200 : 404, TYPES['.json'], JSON.stringify(answer || { error: 'Not found' }));
      } catch (error) {
        reply(500, TYPES['.json'], JSON.stringify({ error: error.message }));
      }
      return;
    }
    const isPage = route === '/' || route.startsWith('/display/');
    const file = path.join(web, isPage ? 'index.html' : path.basename(route));
    if (route === '/favicon.ico') return reply(204, TYPES['.png'], '');
    if (!fs.existsSync(file)) return reply(404, 'text/plain', 'Not found');
    let body = fs.readFileSync(file);
    if (isPage) { // hosts put the first status into the page
      const json = JSON.stringify(status()).replace(/[<>&]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
      body = body.toString().replace('<script', () => `<script>window.__trInitialStatus=${json};</script><script`);
    }
    reply(200, TYPES[path.extname(file)] || 'application/octet-stream', body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    requests,
    close: () => { server.closeAllConnections(); server.close(); }
  };
}
