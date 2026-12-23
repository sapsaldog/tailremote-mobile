/*
 * Compares MacHost in decode.mjs with the official Swift class it was ported from:
 *   node shared/tests/bench/mac-check.mjs <official checkout>
 * Needs Xcode's swiftc. Compiles PlatformInput.swift of the checkout in a temporary folder and
 * gives both the same random frames. The events are only collected; the mouse of this Mac does
 * not move. Run it when the official app has a new version.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MacHost } from './decode.mjs';

const SWIFT = `
import AppKit
@MainActor final class PrivilegedInputClient {
  static let shared = PrivilegedInputClient()
  func forward(sessionID: String, display: CGDirectDisplayID, data: Data) -> Bool { false }
  func release(sessionID: String) {}
}
MainActor.assumeIsolated {
  var log: [String] = []
  let bounds = CGRect(x: 0, y: 0, width: 1512, height: 982)
  let session = PlatformInputSession(bounds: bounds) { e in
    var fields: [Int64] = []
    switch e.type {
    case .scrollWheel: // a wheel that turns by lines: macOS makes 10 points of each
      let unit: Int64 = e.getIntegerValueField(.scrollWheelEventIsContinuous) == 1 ? 1 : 10
      fields = [e.getIntegerValueField(.scrollWheelEventPointDeltaAxis2) / unit, e.getIntegerValueField(.scrollWheelEventPointDeltaAxis1) / unit]
    case .mouseMoved, .leftMouseDragged, .rightMouseDragged, .otherMouseDragged:
      fields = [e.getIntegerValueField(.mouseEventDeltaX), e.getIntegerValueField(.mouseEventDeltaY)]
    default:
      fields = [e.getIntegerValueField(.mouseEventClickState), e.getIntegerValueField(.mouseEventButtonNumber)]
    }
    log.append(([String(e.type.rawValue), String(format: "%.2f %.2f", e.location.x, e.location.y)] + fields.map(String.init)).joined(separator: " "))
  }
  while let line = readLine() {
    if line == "wait" { usleep(500_000); continue }
    var bytes = Data(), rest = Substring(line)
    while !rest.isEmpty { bytes.append(UInt8(rest.prefix(2), radix: 16)!); rest = rest.dropFirst(2) }
    log.removeAll()
    session.handleDirect(bytes)
    print(log.joined(separator: ","))
  }
}`;

const checkout = process.argv[2];
if (!checkout) { console.error('Usage: node mac-check.mjs <official checkout>'); process.exit(2); }

// ---- the frames: moves, buttons 0..5 and 9, wheel, keys; near each other, far away and at the edges
let seed = 7;
const random = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
const place = (last) => [0, 65535, random(65536), Math.max(0, Math.min(65535, last + random(400) - 200))][Math.min(3, random(12))];
const frames = [];
let seq = 0;
let x = 32768;
let y = 32768;
for (let i = 0; i < 6000; i++) {
  if (i % 1500 === 1499) { frames.push('wait'); continue; }
  x = place(x);
  y = place(y);
  const number = random(4) === 0 ? 0 : (seq += random(5) - 1, Math.max(1, seq)); // 0: no check of the order; sometimes too old
  const kind = random(12);
  const b = Buffer.alloc(kind < 6 ? 10 : kind < 11 ? 11 : 15);
  if (kind < 6) { b[0] = 1; b.writeUInt16LE(x, 2); b.writeUInt16LE(y, 4); b.writeUInt32LE(number, 6); }
  else if (kind < 11) { b[0] = random(4) ? 3 : 2; b[2] = [0, 0, 0, 1, 2, 3, 4, 5, 9][random(9)]; b.writeUInt16LE(x, 3); b.writeUInt16LE(y, 5); b.writeUInt32LE(number, 7); }
  else { b[0] = 4; b[2] = random(4); b.writeUInt16LE(x, 3); b.writeUInt16LE(y, 5); b.writeFloatLE(random(400) / 4 - 50, 7); b.writeFloatLE(random(400) / 4 - 50, 11); }
  frames.push(b.toString('hex'));
}

// ---- the original
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-mac-check-'));
let original;
try {
  fs.writeFileSync(path.join(folder, 'main.swift'), SWIFT);
  const source = path.join(checkout, 'macos/Sources/TailRemote/Platform/PlatformInput.swift');
  execFileSync('swiftc', ['-swift-version', '5', '-o', path.join(folder, 'check'), path.join(folder, 'main.swift'), source], { stdio: ['ignore', 'ignore', 'pipe'] });
  original = execFileSync(path.join(folder, 'check'), { input: frames.join('\n') + '\n' }).toString().split('\n');
} finally {
  fs.rmSync(folder, { recursive: true, force: true });
}

// ---- the port, written the same way
const TYPES = { leftMouseDown: 1, leftMouseUp: 2, rightMouseDown: 3, rightMouseUp: 4, mouseMoved: 5, leftMouseDragged: 6, rightMouseDragged: 7, scroll: 22, otherMouseDown: 25, otherMouseUp: 26, otherMouseDragged: 27 };
const host = new MacHost({ width: 1512, height: 982 });
let ms = 0;
let line = 0;
let different = 0;
const count = {};
for (const frame of frames) {
  if (frame === 'wait') { ms += 500; continue; }
  const events = host.input(new Uint8Array(Buffer.from(frame, 'hex')), ms);
  const mine = events.map((e) => {
    count[e.type] = (count[e.type] || 0) + 1;
    return [TYPES[e.type], e.x.toFixed(2), e.y.toFixed(2), ...(e.clicks ? [e.clicks, e.number] : [e.dx, e.dy])].join(' ');
  }).join(',');
  const theirs = original[line++];
  if (mine !== theirs && ++different <= 10) console.log(`frame ${line} ${frame}\n  original: ${theirs}\n  port:     ${mine}`);
}
console.log(`${line} frames, ${different} different; events: ${JSON.stringify(count)}`);
process.exit(different ? 1 : 0);
