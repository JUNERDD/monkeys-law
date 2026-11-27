import type { InputFrameMessage, PingMessage } from '../clientMessages.js';
import type { PongMessage } from '../serverMessages.js';
import { BIN_V1_OP_INPUT, BIN_V1_OP_PING, BIN_V1_OP_PONG, MAX_BINARY_C2S_BYTES } from './io.js';

// ---------------------------------------------------------------------------
// Hot C2S / S2C Fixed-Layout Binary Frames: INPUT (0x11), PING (0x12), PONG (0x92)
// ---------------------------------------------------------------------------

const BTN_JUMP = 1 << 0;
const BTN_ATTACK = 1 << 1;
const BTN_SPECIAL = 1 << 2;
const BTN_SHIELD = 1 << 3;
const BTN_DOWN_SKILL = 1 << 4;
const BTN_ULTIMATE = 1 << 5;
const BTN_THROW_ITEM = 1 << 6;
const BTN_RESERVED = 0x80;

const OPT_DOWN_SKILL = 1 << 0;
const OPT_ULTIMATE = 1 << 1;
const OPT_THROW_ITEM = 1 << 2;
const OPT_AIM_X = 1 << 3;
const OPT_AIM_Y = 1 << 4;
const OPT_RESERVED = 0xe0;

const INPUT_BASE_BYTES = 15;
const PING_BYTES = 9;
const PONG_BYTES = 17;

const isAxis = (v: number): boolean => Number.isFinite(v) && v >= -1 && v <= 1;
const nz = (v: number): number => (v === 0 ? 0 : v);

export function encodeBinaryInput(msg: InputFrameMessage): Uint8Array {
  let btn =
    (msg.jump ? BTN_JUMP : 0) |
    (msg.attack ? BTN_ATTACK : 0) |
    (msg.special ? BTN_SPECIAL : 0) |
    (msg.shield ? BTN_SHIELD : 0);
  let opt = 0;
  if (msg.downSkill !== undefined) {
    opt |= OPT_DOWN_SKILL;
    if (msg.downSkill) btn |= BTN_DOWN_SKILL;
  }
  if (msg.ultimate !== undefined) {
    opt |= OPT_ULTIMATE;
    if (msg.ultimate) btn |= BTN_ULTIMATE;
  }
  if (msg.throwItem !== undefined) {
    opt |= OPT_THROW_ITEM;
    if (msg.throwItem) btn |= BTN_THROW_ITEM;
  }
  const hasAimX = msg.aimX !== undefined;
  const hasAimY = msg.aimY !== undefined;
  if (hasAimX) opt |= OPT_AIM_X;
  if (hasAimY) opt |= OPT_AIM_Y;

  const out = new Uint8Array(INPUT_BASE_BYTES + (hasAimX ? 4 : 0) + (hasAimY ? 4 : 0));
  const view = new DataView(out.buffer);
  out[0] = BIN_V1_OP_INPUT;
  out[1] = btn;
  out[2] = opt;
  view.setUint32(3, msg.seq >>> 0, true);
  view.setFloat32(7, msg.moveX, true);
  view.setFloat32(11, msg.moveY, true);
  let off = INPUT_BASE_BYTES;
  if (msg.aimX !== undefined) {
    view.setFloat32(off, msg.aimX, true);
    off += 4;
  }
  if (msg.aimY !== undefined) view.setFloat32(off, msg.aimY, true);
  return out;
}

export function decodeBinaryInput(bytes: Uint8Array): InputFrameMessage | null {
  if (
    bytes.byteLength < INPUT_BASE_BYTES ||
    bytes.byteLength > MAX_BINARY_C2S_BYTES ||
    bytes[0] !== BIN_V1_OP_INPUT
  ) {
    return null;
  }
  const btn = bytes[1]!;
  const opt = bytes[2]!;
  if ((btn & BTN_RESERVED) !== 0 || (opt & OPT_RESERVED) !== 0) return null;

  const hasDown = (opt & OPT_DOWN_SKILL) !== 0;
  const hasUlt = (opt & OPT_ULTIMATE) !== 0;
  const hasThrow = (opt & OPT_THROW_ITEM) !== 0;
  const hasAimX = (opt & OPT_AIM_X) !== 0;
  const hasAimY = (opt & OPT_AIM_Y) !== 0;
  if (
    (!hasDown && (btn & BTN_DOWN_SKILL) !== 0) ||
    (!hasUlt && (btn & BTN_ULTIMATE) !== 0) ||
    (!hasThrow && (btn & BTN_THROW_ITEM) !== 0) ||
    bytes.byteLength !== INPUT_BASE_BYTES + (hasAimX ? 4 : 0) + (hasAimY ? 4 : 0)
  ) {
    return null;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const moveX = view.getFloat32(7, true);
  const moveY = view.getFloat32(11, true);
  if (!isAxis(moveX) || !isAxis(moveY)) return null;

  const msg: InputFrameMessage = {
    type: 'INPUT',
    seq: view.getUint32(3, true),
    moveX: nz(moveX),
    moveY: nz(moveY),
    jump: (btn & BTN_JUMP) !== 0,
    attack: (btn & BTN_ATTACK) !== 0,
    special: (btn & BTN_SPECIAL) !== 0,
    shield: (btn & BTN_SHIELD) !== 0,
  };
  if (hasDown) msg.downSkill = (btn & BTN_DOWN_SKILL) !== 0;
  if (hasUlt) msg.ultimate = (btn & BTN_ULTIMATE) !== 0;
  if (hasThrow) msg.throwItem = (btn & BTN_THROW_ITEM) !== 0;

  let off = INPUT_BASE_BYTES;
  if (hasAimX) {
    const v = view.getFloat32(off, true);
    if (!isAxis(v)) return null;
    msg.aimX = nz(v);
    off += 4;
  }
  if (hasAimY) {
    const v = view.getFloat32(off, true);
    if (!isAxis(v)) return null;
    msg.aimY = nz(v);
  }
  return msg;
}

export function encodeBinaryPing(msg: PingMessage): Uint8Array {
  const out = new Uint8Array(PING_BYTES);
  out[0] = BIN_V1_OP_PING;
  new DataView(out.buffer).setFloat64(1, msg.clientTimeMs, true);
  return out;
}

export function decodeBinaryPing(bytes: Uint8Array): PingMessage | null {
  if (bytes.byteLength !== PING_BYTES || bytes[0] !== BIN_V1_OP_PING) return null;
  const t = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getFloat64(1, true);
  return Number.isFinite(t) && t >= 0 ? { type: 'PING', clientTimeMs: nz(t) } : null;
}

export function encodeBinaryPong(msg: PongMessage): Uint8Array {
  const out = new Uint8Array(PONG_BYTES);
  const view = new DataView(out.buffer);
  out[0] = BIN_V1_OP_PONG;
  view.setFloat64(1, msg.clientTimeMs, true);
  view.setFloat64(9, msg.serverTimeMs, true);
  return out;
}

export function decodeBinaryPong(bytes: Uint8Array): PongMessage | null {
  if (bytes.byteLength !== PONG_BYTES || bytes[0] !== BIN_V1_OP_PONG) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const c = view.getFloat64(1, true);
  const s = view.getFloat64(9, true);
  if (!Number.isFinite(c) || c < 0 || !Number.isFinite(s) || s < 0) return null;
  return { type: 'PONG', clientTimeMs: nz(c), serverTimeMs: nz(s) };
}

export function decodeBinaryClientFrame(bytes: Uint8Array): InputFrameMessage | PingMessage | null {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_BINARY_C2S_BYTES) return null;
  if (bytes[0] === BIN_V1_OP_INPUT) return decodeBinaryInput(bytes);
  if (bytes[0] === BIN_V1_OP_PING) return decodeBinaryPing(bytes);
  return null;
}
