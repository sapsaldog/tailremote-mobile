/*
 * Tests the scripts of the apps in the official viewer, with a made-up host and headless Chrome:
 *   node shared/tests/bench/run.mjs <official checkout> [case name…]
 * <official checkout>: the folder of a checkout of the official TailRemote repository. The beginning
 * of a name stands for all cases that begin with it: "layout", "camera".
 *   --webkit           opens the viewer in WebKit, the engine of the iPhone app; see webkit.mjs
 *   --shots <folder>   keeps pictures there, and for each failed case what the viewer sent
 *   --shared <folder>  takes the scripts from another folder than the shared/ of this checkout
 *   --one              one case after the other; otherwise two run at the same time
 * No packages needed. Nothing leaves this computer, and no real host is contacted. Prints one line
 * for each case; exit code 1 if one failed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { startChrome } from './browser.mjs';
import { cases } from './cases.mjs';
import { Viewer } from './viewer.mjs';
import { startWebKit } from './webkit.mjs';

const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i < 0 ? null : path.resolve(args.splice(i, 2)[1]); };
const flag = (name) => { const i = args.indexOf(name); return i >= 0 && args.splice(i, 1).length > 0; };
const shots = option('--shots');
const shared = option('--shared') || path.join(import.meta.dirname, '../..');
const webkit = flag('--webkit');
const one = flag('--one');
const [checkout, ...wanted] = args;
const web = checkout && path.join(checkout, 'web');
const all = Object.keys(cases);
const queue = all.filter((name) => !wanted.length || wanted.some((w) => name === w || (!cases[w] && name.startsWith(w))));
const unknown = wanted.filter((w) => !all.some((name) => name.startsWith(w)));
if (!web || !fs.existsSync(path.join(web, 'index.html')) || unknown.length) {
  console.error(unknown.length ? `No such case: ${unknown.join(', ')}` : 'Usage: node run.mjs <official checkout> [case name…]');
  console.error('Cases: ' + all.join(', '));
  process.exit(2);
}
if (shots) fs.mkdirSync(shots, { recursive: true });

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit(130)); // ends the browsers too
const started = Date.now();
const host = await startChrome();
const browsers = { host, viewer: webkit ? await startWebKit() : host };
let failed = 0;

/** All problems as one text; one that shows in several places ("phone, game: …") is there only once. */
function joined(problems) {
  const places = new Map();
  for (const problem of problems) {
    const [, place, text] = /^([^:"]+): (.*)$/s.exec(problem) || [null, '', problem];
    places.set(text, [...places.get(text) || [], ...place ? [place] : []]);
  }
  return [...places].map(([text, list]) => (list.length ? [...new Set(list)].join(' + ') + ': ' : '') + text).join('; ');
}

async function run(name) {
  const begin = Date.now();
  const problems = [];
  const viewers = [];
  const t = {
    webkit,
    ok(right, text) { if (!right) problems.push(text); },
    near(event, place, tolerance, text) {
      if (!event) problems.push(`${text}: nothing came`);
      else if (Math.abs(event.x - place.x) > tolerance || Math.abs(event.y - place.y) > tolerance) {
        problems.push(`${text}: at ${event.x.toFixed(1)}, ${event.y.toFixed(1)} instead of ${place.x}, ${place.y}`);
      }
    },
    async open(options) {
      await Promise.all(viewers.map(end)); // one viewer at a time
      const viewer = await Viewer.open(browsers, { web, shared }, options);
      viewers.push(viewer);
      return viewer;
    },
    async shot(viewer, file) { if (shots) await viewer.page.screenshot(path.join(shots, file + '.png')); }
  };
  const end = async (viewer) => {
    if (viewer.ended) return;
    viewer.ended = true;
    problems.push(...viewer.page.errors.map((e) => 'error in the page: ' + e), ...viewer.hostPage.errors.map((e) => 'error in the fake host: ' + e));
    await viewer.close();
  };
  try {
    await cases[name](t);
  } catch (error) { // the rest of the case is left out
    const line = [...error.stack.matchAll(/cases\.mjs:(\d+)/g)].at(-1)?.[1];
    problems.push(error.message + (line ? ` (cases.mjs, line ${line})` : ''));
    if (shots && viewers.length) await viewers.at(-1).page.screenshot(path.join(shots, name + '-failed.png')).catch(() => {});
  }
  if (shots && problems.length) fs.writeFileSync(path.join(shots, name + '-failed.txt'), problems.join('\n') + '\n\n' + viewers.map((v) => v.trace()).join('\n\n'));
  await Promise.all(viewers.map(end)).catch((error) => problems.push(error.message));
  if (problems.length) failed++;
  const time = ((Date.now() - begin) / 1000).toFixed(1).padStart(5) + ' s';
  console.log(problems.length ? `FAILED  ${name.padEnd(15)}${time}  ${joined(problems)}` : `ok      ${name.padEnd(15)}${time}`);
}

const work = async () => { while (queue.length) await run(queue.shift()); };
await Promise.all(one ? [work()] : [work(), work()]);
console.log(`${failed ? failed + ' failed' : 'All ok'}, ${((Date.now() - started) / 1000).toFixed(0)} s${webkit ? ', in WebKit' : ''}`);
await Promise.all([host.close(), webkit && browsers.viewer.close()]);
process.exit(failed ? 1 : 0);
