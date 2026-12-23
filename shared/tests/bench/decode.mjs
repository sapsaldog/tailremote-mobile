/*
 * Reads the frames that the official viewer sends to a host and works out what the host does with
 * them. MacHost is a port of PlatformInputSession in macos/Sources/TailRemote/Platform/
 * PlatformInput.swift (version 2.4.0; mac-check.mjs compares it with the original). OtherHost
 * stands for the Windows and the Linux host, which know only positions.
 *
 * host.input(bytes, ms) returns the events it causes, for example
 *   { type: 'mouseMoved', x, y, dx, dy }    { type: 'leftMouseDown', x, y, clicks }
 *   { type: 'key', code, down, mods, repeat }    { type: 'scroll', x, y, dx, dy }
 * host.held() names everything that is pressed at the moment: ['left', 'KeyW'].
 */

export function decode(bytes) {
  const b = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const size = b.byteLength;
  const text = (at, length) => new TextDecoder().decode(bytes.subarray(at, at + length));
  const kind = size ? b.getUint8(0) : 0;
  if (kind === 1 && size === 10) {
    return { type: 'move', mods: b.getUint8(1), x: b.getUint16(2, true), y: b.getUint16(4, true), seq: b.getUint32(6, true) };
  }
  if ((kind === 2 || kind === 3) && size === 11) {
    return { type: 'button', down: kind === 2, mods: b.getUint8(1), button: b.getUint8(2), x: b.getUint16(3, true), y: b.getUint16(5, true), seq: b.getUint32(7, true) };
  }
  if (kind === 4 && size === 15) {
    const flags = b.getUint8(2);
    return { type: 'wheel', mods: b.getUint8(1), pixels: Boolean(flags & 1), hasPoint: Boolean(flags & 2), x: b.getUint16(3, true), y: b.getUint16(5, true), dx: b.getFloat32(7, true), dy: b.getFloat32(11, true) };
  }
  if ((kind === 5 || kind === 6) && size > 4 && size === 4 + b.getUint8(3)) {
    return { type: 'key', down: kind === 5, mods: b.getUint8(1), repeat: b.getUint8(2) !== 0, code: text(4, size - 4) };
  }
  if (kind === 7 && size > 3 && size === 3 + b.getUint16(1, true)) return { type: 'text', text: text(3, size - 3) };
  if (kind === 8 && size === 11) {
    return { type: 'magnify', phase: b.getUint8(1), hasPoint: Boolean(b.getUint8(2) & 1), x: b.getUint16(3, true), y: b.getUint16(5, true), amount: b.getFloat32(7, true) };
  }
  return { type: 'unknown', bytes: Buffer.from(bytes).toString('hex') };
}

const NAMES = ['left', 'right', 'middle', 'button4', 'button5']; // by the button numbers of macOS: 0, 1, 2, 3, 4
const FROM_DOM = [0, 2, 1, 3, 4]; // a browser counts left, middle, right
const isNewer = (seq, last) => ((seq - last) | 0) > 0;
const roundAway = (n) => Math.sign(n) * Math.round(Math.abs(n)) || 0; // like rounded() in Swift

class Host {
  constructor(screen) {
    this.buttons = [];
    this.keys = [];
    this.show(screen);
    this.lastSeq = null;
    this.unknown = []; // frames that no host understands, and buttons that do not exist
  }

  point(frame) {
    const { x, y, width, height } = this.screen;
    return { x: x + (frame.x / 65535) * (width - 1), y: y + (frame.y / 65535) * (height - 1) };
  }

  held() {
    return [...this.buttons.map((n) => NAMES[n]), ...this.keys];
  }

  key(frame) {
    this.keys = this.keys.filter((code) => code !== frame.code);
    if (frame.down) this.keys.push(frame.code);
    return [{ type: 'key', code: frame.code, down: frame.down, mods: frame.mods, repeat: frame.repeat }];
  }

  input(bytes, ms) {
    const frame = decode(bytes);
    if (frame.type === 'unknown' || (frame.type === 'button' && !(frame.button in FROM_DOM))) this.unknown.push(frame);
    return this[frame.type](frame, ms).map((event) => ({ ...event, ms }));
  }

  unknownFrame() { return []; }
  text(frame) { return [{ type: 'text', text: frame.text }]; }
  magnify(frame) { return [{ type: 'magnify', phase: frame.phase, amount: frame.amount }]; }

  /** The viewer chose this display: the host lifts what is pressed and goes on there. */
  show({ width, height, x = 0, y = 0 }) {
    this.screen = { x, y, width, height };
    return this.release();
  }

  /** The session ended: the host lifts what is still pressed. */
  release() {
    const events = [
      ...this.keys.map((code) => ({ type: 'key', code, down: false, mods: 0, repeat: false })),
      ...this.buttons.map((n) => ({ type: NAMES[n] + 'MouseUp', byHost: true }))
    ];
    this.keys = [];
    this.buttons = [];
    return events;
  }
}
Host.prototype.unknown = Host.prototype.unknownFrame;

export class MacHost extends Host {
  constructor(screen) {
    super(screen);
    this.last = null; // lastPointerLocation: what the amounts of a move are counted from
    this.click = { button: null, ms: -Infinity, x: 0, y: 0, count: 1 };
  }

  move(frame) {
    if (frame.seq) {
      if (this.lastSeq !== null && !isNewer(frame.seq, this.lastSeq)) return [];
      this.lastSeq = frame.seq;
    }
    const at = this.point(frame);
    const held = this.buttons.includes(0) ? 0 : this.buttons.includes(1) ? 1 : this.buttons.find((n) => n >= 2);
    if (held !== undefined) { // a drag comes without amounts
      this.last = at;
      return [{ type: ['left', 'right'][held] ? ['left', 'right'][held] + 'MouseDragged' : 'otherMouseDragged', x: at.x, y: at.y, dx: 0, dy: 0 }];
    }
    const { x, y, width, height } = this.screen;
    const atLeft = frame.x === 0;
    const atRight = frame.x === 65535;
    const atBottom = frame.y === 65535;
    if (atLeft) at.x = x;
    if (atRight) at.x = x + width - 1;
    if (atBottom) at.y = y + height - 1;
    let dx = this.last ? roundAway(at.x - this.last.x) : 0;
    let dy = this.last ? roundAway(at.y - this.last.y) : 0;
    if (atLeft) dx = Math.min(dx, -4);
    if (atRight) dx = Math.max(dx, 4);
    if (atBottom) dy = Math.max(dy, 4);
    this.last = at;
    return [{ type: 'mouseMoved', x: at.x, y: at.y, dx, dy }];
  }

  button(frame, ms) {
    if (frame.seq && (this.lastSeq === null || isNewer(frame.seq, this.lastSeq))) this.lastSeq = frame.seq;
    const at = this.point(frame);
    this.last = at;
    const n = FROM_DOM[frame.button];
    if (n === undefined) return []; // the pointer's last position is set all the same
    if (frame.down) {
      const c = this.click;
      const again = c.button === n && ms - c.ms < 480 && Math.hypot(at.x - c.x, at.y - c.y) < 5;
      this.click = { button: n, ms, x: at.x, y: at.y, count: again ? Math.min(3, c.count + 1) : 1 };
      if (!this.buttons.includes(n)) this.buttons.push(n);
    } else {
      this.buttons = this.buttons.filter((other) => other !== n);
    }
    return [{ type: (['left', 'right'][n] || 'other') + (frame.down ? 'MouseDown' : 'MouseUp'), x: at.x, y: at.y, clicks: this.click.count, number: n }];
  }

  wheel(frame) {
    if (frame.hasPoint) this.last = this.point(frame);
    return [{ type: 'scroll', ...this.last, dx: -roundAway(frame.dx) || 0, dy: -roundAway(frame.dy) || 0 }];
  }
}

export class OtherHost extends Host {
  constructor(screen, platform) {
    super(screen);
    this.linux = platform === 'linux';
    this.last = null;
  }

  moveTo(at) {
    const event = { type: 'mouseMoved', x: at.x, y: at.y, dx: at.x - (this.last || at).x, dy: at.y - (this.last || at).y };
    this.last = at;
    return event;
  }

  move(frame) {
    if (frame.seq && this.lastSeq && !isNewer(frame.seq, this.lastSeq)) return [];
    if (frame.seq || this.linux) this.lastSeq = frame.seq;
    return [this.moveTo(this.point(frame))];
  }

  /** Both move the pointer to the position first. An unknown button: Windows ignores the frame, Linux still moves. */
  button(frame) {
    const n = FROM_DOM[frame.button];
    if (n === undefined && !this.linux) return [];
    if (this.linux || (frame.seq && (!this.lastSeq || isNewer(frame.seq, this.lastSeq)))) this.lastSeq = frame.seq;
    const events = [this.moveTo(this.point(frame))];
    if (n === undefined || (!this.linux && frame.down === this.buttons.includes(n))) return events;
    this.buttons = this.buttons.filter((other) => other !== n);
    if (frame.down) this.buttons.push(n);
    return [...events, { type: (['left', 'right'][n] || 'other') + (frame.down ? 'MouseDown' : 'MouseUp'), x: this.last.x, y: this.last.y, number: n }];
  }

  wheel(frame) {
    const events = frame.hasPoint ? [this.moveTo(this.point(frame))] : [];
    return [...events, { type: 'scroll', ...this.last, dx: frame.dx, dy: -frame.dy }];
  }
}

export const makeHost = (platform, screen) => (platform === 'macos' ? new MacHost(screen) : new OtherHost(screen, platform));
