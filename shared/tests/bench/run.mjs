/*
 * Tests the scripts of the apps in the official viewer, with a made-up host and headless Chrome:
 *   node shared/tests/bench/run.mjs <official checkout> [case name…]
 * <official checkout>: the folder of a checkout of the official TailRemote repository.
 *   --shots <folder>   keeps pictures there, and for each failed case what the viewer sent
 *   --shared <folder>  takes the scripts from another folder than the shared/ of this checkout
 * No packages needed. Nothing leaves this computer, and no real host is contacted. Prints one line
 * for each case; exit code 1 if one failed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { startChrome } from './browser.mjs';
import { cases } from './cases.mjs';
import { Viewer } from './viewer.mjs';

const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i < 0 ? null : path.resolve(args.splice(i, 2)[1]); };
const shots = option('--shots');
const shared = option('--shared') || path.join(import.meta.dirname, '../..');
const [checkout, ...names] = args;
const web = checkout && path.join(checkout, 'web');
const unknown = names.filter((name) => !cases[name]);
if (!web || !fs.existsSync(path.join(web, 'index.html')) || unknown.length) {
  console.error(unknown.length ? `No such case: ${unknown.join(', ')}` : 'Usage: node run.mjs <official checkout> [case name…]');
  console.error('Cases: ' + Object.keys(cases).join(', '));
  process.exit(2);
}
if (shots) fs.mkdirSync(shots, { recursive: true });

const chrome = await startChrome();
const started = Date.now();
let failed = 0;
for (const name of names.length ? names : Object.keys(cases)) {
  const begin = Date.now();
  const problems = [];
  const viewers = [];
  const t = {
    ok(right, text) { if (!right) problems.push(text); },
    near(event, place, tolerance, text) {
      if (!event) problems.push(`${text}: nothing came`);
      else if (Math.abs(event.x - place.x) > tolerance || Math.abs(event.y - place.y) > tolerance) {
        problems.push(`${text}: at ${event.x.toFixed(1)}, ${event.y.toFixed(1)} instead of ${place.x}, ${place.y}`);
      }
    },
    async open(options) {
      await Promise.all(viewers.map(end)); // one viewer at a time
      const viewer = await Viewer.open(chrome, { web, shared }, options);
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
  } catch (error) {
    problems.push(error.message);
    if (shots && viewers.length) await viewers.at(-1).page.screenshot(path.join(shots, name + '-failed.png')).catch(() => {});
  }
  if (shots && problems.length) fs.writeFileSync(path.join(shots, name + '-failed.txt'), problems.join('\n') + '\n\n' + viewers.map((v) => v.trace()).join('\n\n'));
  await Promise.all(viewers.map(end)).catch((error) => problems.push(error.message));
  if (problems.length) failed++;
  const time = ((Date.now() - begin) / 1000).toFixed(1).padStart(5) + ' s';
  console.log(problems.length ? `FAILED  ${name.padEnd(15)}${time}  ${problems.join('; ')}` : `ok      ${name.padEnd(15)}${time}`);
}
console.log(`${failed ? failed + ' failed' : 'All ok'}, ${((Date.now() - started) / 1000).toFixed(0)} s`);
await chrome.close();
process.exit(failed ? 1 : 0);
