import { DT, clamp, isLocomotionActionBusy, stepPlayerLocomotionTick } from '@monkeys-law/shared';
import type { LocomotionPlayerState, PackedPlayer, ServerSnapshot } from '@monkeys-law/shared';
import type { InputFramePayload } from '../../input/types.js';
import { isNeutralLocomotionState } from '../arena/localInputFeedbackTracker.js';
import * as inp from './localPredictorInput.js';
import * as pred from './types.js';

export type { LocalJumpFeedbackContext } from './types.js';

const MAX_INPUT_SLOTS = 32;
const MAX_REPLAY_TICKS = 8;
const ERROR_DECAY_RATE = 18;
const ERROR_DEADZONE_PX = 0.75;
const ERROR_MAX_CLAMP_PX = 110;
const DIVERGENCE_POS_PX = 20;
const DIVERGENCE_VEL = 150;
const DIVERGENCE_YIELD_MS = 500;

type Vec3 = { x: number; y: number; z: number };

const createRuntime = () => ({
  slots: [] as pred.PredictedInputSlot[],
  jumpEchoes: [] as inp.JumpEchoEntry[],
  err: { x: 0, y: 0, z: 0 } as Vec3,
  latestSnapshot: null as ServerSnapshot | null,
  latestServer: null as PackedPlayer | null,
  prevServer: null as PackedPlayer | null,
  lastMapId: null as ServerSnapshot['arena']['mapId'] | null,
  lastAckSeq: null as number | null,
  predState: null as LocomotionPlayerState | null,
  active: false,
  accSec: 0,
  lastVis: null as Vec3 | null,
  divergences: 0,
  yieldUntilMs: 0,
  prevJump: false,
  lastSeenSeq: -1,
  pending: inp.createPendingInput(),
  authTimers: inp.createAuthoritativeAirTimers(),
});

/**
 * Fixed-30Hz local locomotion/jump/2.5D-Z predictor with `lastAckSeq` reconciliation,
 * partial-tick visual projection, opaque-mod divergence breaker, and exponential error smoothing.
 */
export class LocalPlayerPredictor {
  private rt = createRuntime();

  reset(): void {
    this.rt = createRuntime();
  }

  isPredicting(): boolean {
    return this.rt.active && this.rt.predState !== null;
  }

  recordInputFrame(frame: InputFramePayload): void {
    if (!Number.isInteger(frame.seq) || frame.seq < 0) return;
    const { rt } = this;
    const { nextPrevJump, jumpRisingEdge } = inp.recordPendingInput(rt.pending, frame, rt.prevJump);
    rt.prevJump = nextPrevJump;
    rt.lastSeenSeq = frame.seq;
    inp.syncJumpEchoesOnInputFrame(rt.jumpEchoes, frame.seq, jumpRisingEdge);
  }

  recordLocalJumpSfx(
    id: 'jump_whoosh' | 'double_jump',
    x: number,
    y: number,
    nowMs: number,
    minAckSeq?: number,
  ): void {
    const { rt } = this;
    const resolved = inp.resolveJumpSfxMinAckSeq(
      rt.jumpEchoes,
      rt.pending,
      rt.lastSeenSeq,
      rt.lastAckSeq,
      minAckSeq,
    );
    inp.pushJumpEcho(rt.jumpEchoes, id, x, y, nowMs, resolved.minAckSeq, resolved.bound);
  }

  consumeEchoedLocalJumpSfx(
    id: 'jump_whoosh' | 'double_jump',
    x: number | undefined,
    y: number | undefined,
    nowMs: number,
    ackSeq?: number,
    pitch?: number,
  ): boolean {
    const effectiveAck = ackSeq !== undefined ? ackSeq : this.rt.lastAckSeq;
    return inp.consumeMatchingJumpEcho(this.rt.jumpEchoes, id, x, y, nowMs, effectiveAck, pitch);
  }

  getJumpFeedbackContext(fallback: PackedPlayer | null): pred.LocalJumpFeedbackContext | null {
    const { rt } = this;
    const snap = rt.latestSnapshot;
    if (snap && snap.phase !== 'ROUND_ACTIVE' && snap.phase !== 'LOBBY_WARMUP') return null;
    const srv = rt.latestServer ?? fallback;
    if (
      !srv ||
      srv.lifecycle !== 'ALIVE' ||
      srv.hitstunTicks > 0 ||
      !isNeutralLocomotionState(srv.actionState)
    ) {
      return null;
    }
    const pendingJumps =
      rt.pending.jumpCount + inp.countUnboundJumpEchoes(rt.jumpEchoes, rt.lastAckSeq);
    const p = rt.active ? rt.predState : null;
    let canGround = p ? p.grounded || p.coyoteTicks > 0 : srv.grounded;
    let jumpsLeft = p ? p.jumpsLeft : srv.jumpsLeft;
    for (let i = 0; i < pendingJumps; i++) {
      if (canGround) canGround = false;
      else if (jumpsLeft > 0) jumpsLeft -= 1;
      else return null;
    }
    if (!canGround && jumpsLeft <= 0) return null;
    const v = p ? rt.lastVis : null;
    const player: PackedPlayer = p
      ? {
          ...srv,
          x: v ? v.x : p.x,
          y: v ? v.y : p.y,
          ...(srv.z !== undefined ? { z: v ? v.z : p.z } : {}),
          grounded: canGround,
          jumpsLeft,
        }
      : { ...srv, grounded: canGround, jumpsLeft };
    return { player, sfxId: canGround ? 'jump_whoosh' : 'double_jump' };
  }

  onServerSnapshot(snapshot: ServerSnapshot, localPlayerId: string, receivedAtMs: number): void {
    const { rt } = this;
    const sp = snapshot.players.find((p) => p.id === localPlayerId) ?? null;
    const prevAuth = rt.prevServer;
    const prevVis = rt.lastVis;
    rt.latestSnapshot = snapshot;
    rt.latestServer = sp;
    if (!sp) {
      rt.prevServer = rt.lastVis = null;
      rt.err = { x: 0, y: 0, z: 0 };
      rt.authTimers = inp.createAuthoritativeAirTimers();
      this.yieldNow(false, null, 0, 0, 0);
      return;
    }

    const ackSeq = sp.lastAckSeq;
    const reconnectReset =
      (ackSeq === undefined && rt.lastAckSeq !== null) ||
      (ackSeq !== undefined && rt.lastAckSeq !== null && ackSeq < rt.lastAckSeq) ||
      (prevAuth !== null && !prevAuth.connected && sp.connected);
    const hardReset =
      reconnectReset ||
      (prevAuth !== null &&
        (pred.hasPlayerDiscontinuity(prevAuth, sp) ||
          (!prevAuth.impulseImmune && sp.impulseImmune))) ||
      (rt.lastMapId !== null && rt.lastMapId !== snapshot.arena.mapId);
    rt.prevServer = sp;
    rt.lastMapId = snapshot.arena.mapId;
    rt.lastAckSeq = ackSeq ?? null;
    if (hardReset) {
      rt.err = { x: 0, y: 0, z: 0 };
      rt.slots.length = rt.divergences = rt.yieldUntilMs = rt.accSec = 0;
      if (reconnectReset) {
        rt.prevJump = false;
        rt.jumpEchoes.length = 0;
        inp.clearPendingInput(rt.pending, true);
        if (ackSeq === undefined) rt.lastSeenSeq = -1;
      }
    }

    const standing = sp.grounded
      ? pred.findStandingPlatform(
          sp.x,
          sp.y,
          sp.radius,
          snapshot.arena.platforms,
          snapshot.arena.beltPlane ? (sp.z ?? 0) : undefined,
        )
      : null;
    inp.advanceAuthoritativeAirTimers(rt.authTimers, snapshot, prevAuth, sp, standing, hardReset);
    const zInf = pred.computeZoneLocomotionInfluence(sp.x, sp.y, sp.radius, snapshot.zones);
    if (
      pred.shouldYieldLocalPrediction(snapshot, sp, standing, zInf, receivedAtMs, rt.yieldUntilMs)
    ) {
      this.yieldNow(!hardReset, prevVis, sp.x, sp.y, sp.z ?? 0);
      return;
    }

    const confirmedAck = ackSeq!;
    let matched: pred.PredictedInputSlot | null = null;
    let acked = 0;
    while (acked < rt.slots.length && rt.slots[acked]!.maxSeq <= confirmedAck)
      matched = rt.slots[acked++]!;
    if (matched) {
      const m = matched.post;
      const posRes = Math.hypot(sp.x - m.x, sp.y - m.y, (sp.z ?? 0) - m.z);
      const velRes = Math.hypot(sp.vx - m.vx, sp.vy - m.vy);
      if (posRes > DIVERGENCE_POS_PX || velRes > DIVERGENCE_VEL) {
        if (++rt.divergences >= 2) {
          rt.yieldUntilMs = receivedAtMs + DIVERGENCE_YIELD_MS;
          this.yieldNow(!hardReset, prevVis, sp.x, sp.y, sp.z ?? 0);
          return;
        }
      } else rt.divergences = 0;
    }

    if (acked > 0) rt.slots.splice(0, acked);
    if (rt.slots.length > MAX_REPLAY_TICKS) rt.slots.splice(0, rt.slots.length - MAX_REPLAY_TICKS);
    for (let i = 0; i < rt.slots.length; i++) {
      inp.pruneAckedInputPulses(rt.slots[i]!, confirmedAck);
    }
    if (rt.pending.hasInput && rt.pending.maxSeq <= confirmedAck) {
      inp.clearPendingInput(rt.pending, false);
      rt.accSec = 0;
    } else {
      inp.pruneAckedInputPulses(rt.pending, confirmedAck);
    }

    const state = pred.createAnchoredLocomotionState(
      sp,
      standing,
      matched?.post ?? null,
      rt.authTimers,
      snapshot.arena.beltPlane ? snapshot.arena.props : undefined,
    );
    for (let i = 0; i < rt.slots.length; i++) {
      const slot = rt.slots[i]!;
      const sz = pred.computeZoneLocomotionInfluence(
        state.x,
        state.y,
        state.radius,
        snapshot.zones,
      );
      stepPlayerLocomotionTick(state, slot, pred.buildPredictionStepEnv(snapshot, sz));
      slot.post = pred.captureLocomotionPost(state);
    }
    rt.predState = state;
    rt.active = true;
    const proj = pred.projectPredictedVisualState(state, snapshot, rt.pending, rt.accSec);
    if (!hardReset && prevVis) this.applyVisualError(prevVis, proj.x, proj.y, proj.z);
    rt.lastVis = { x: proj.x + rt.err.x, y: proj.y + rt.err.y, z: proj.z + rt.err.z };
  }

  sample(
    _nowMs: number,
    dtSec: number,
    localPlayerId: string,
    fallbackLocal?: PackedPlayer | null,
  ): PackedPlayer | null {
    const { rt } = this;
    const safeDt = clamp(dtSec, 0, 0.05);
    if (safeDt > 0 && (rt.err.x !== 0 || rt.err.y !== 0 || rt.err.z !== 0)) {
      const decay = Math.exp(-ERROR_DECAY_RATE * safeDt);
      rt.err.x *= decay;
      rt.err.y *= decay;
      rt.err.z *= decay;
      if (Math.hypot(rt.err.x, rt.err.y, rt.err.z) < 0.25) rt.err = { x: 0, y: 0, z: 0 };
    }
    const server = rt.latestServer;
    const snap = rt.latestSnapshot;
    if (!rt.active || !rt.predState || !server || !snap || server.id !== localPlayerId) {
      const base = fallbackLocal?.id === localPlayerId ? fallbackLocal : null;
      if (base && (rt.err.x !== 0 || rt.err.y !== 0 || rt.err.z !== 0)) {
        const out = { x: base.x + rt.err.x, y: base.y + rt.err.y, z: (base.z ?? 0) + rt.err.z };
        rt.lastVis = out;
        return { ...base, x: out.x, y: out.y, ...(base.z !== undefined ? { z: out.z } : {}) };
      }
      rt.lastVis = base ? { x: base.x, y: base.y, z: base.z ?? 0 } : null;
      return null;
    }

    rt.accSec = Math.min(rt.accSec + safeDt, DT * 3);
    while (rt.accSec >= DT) {
      rt.accSec -= DT;
      this.commitOneTick(rt.predState, snap);
    }
    const proj = pred.projectPredictedVisualState(rt.predState, snap, rt.pending, rt.accSec);
    const out = { x: proj.x + rt.err.x, y: proj.y + rt.err.y, z: proj.z + rt.err.z };
    rt.lastVis = out;
    const hasZ = snap.arena.beltPlane !== undefined || server.z !== undefined;
    return {
      ...server,
      x: out.x,
      y: out.y,
      vx: proj.vx,
      vy: proj.vy,
      ...(hasZ ? { z: out.z } : {}),
      grounded: proj.grounded,
      jumpsLeft: proj.jumpsLeft,
      ...(isLocomotionActionBusy(server.actionState)
        ? {}
        : { facing: proj.facing, actionState: proj.actionState }),
    };
  }

  private yieldNow(smooth: boolean, prevVis: Vec3 | null, x: number, y: number, z: number): void {
    if (this.rt.active && smooth && prevVis) this.applyVisualError(prevVis, x, y, z);
    this.rt.active = false;
    this.rt.predState = null;
    this.rt.slots.length = 0;
    this.rt.accSec = 0;
    inp.clearPendingInput(this.rt.pending, false);
  }

  private applyVisualError(prev: Readonly<Vec3>, nx: number, ny: number, nz: number): void {
    const rx = prev.x - nx;
    const ry = prev.y - ny;
    const rz = prev.z - nz;
    const mag = Math.hypot(rx, ry, rz);
    if (mag < ERROR_DEADZONE_PX || mag > pred.TELEPORT_SNAP_THRESHOLD) {
      this.rt.err = { x: 0, y: 0, z: 0 };
      return;
    }
    const s = mag > ERROR_MAX_CLAMP_PX ? ERROR_MAX_CLAMP_PX / mag : 1;
    this.rt.err = { x: rx * s, y: ry * s, z: rz * s };
  }

  private commitOneTick(state: LocomotionPlayerState, snap: ServerSnapshot): void {
    const { rt } = this;
    const p = rt.pending;
    const fb = Math.max(0, rt.lastSeenSeq);
    const slot: pred.PredictedInputSlot = {
      minSeq: p.hasInput ? p.minSeq : fb,
      maxSeq: p.hasInput ? p.maxSeq : fb,
      moveX: p.moveX,
      moveY: p.moveY,
      latchedMoveX: p.latchedMoveX,
      latchedMoveY: p.latchedMoveY,
      latchedMoveXSeq: p.latchedMoveXSeq,
      latchedMoveYSeq: p.latchedMoveYSeq,
      jumpPressed: p.jumpPressed,
      jumpPressSeq: p.jumpPressSeq,
      post: pred.captureLocomotionPost(state),
    };
    inp.clearPendingInput(p, false);
    const zInf = pred.computeZoneLocomotionInfluence(state.x, state.y, state.radius, snap.zones);
    stepPlayerLocomotionTick(state, slot, pred.buildPredictionStepEnv(snap, zInf));
    slot.post = pred.captureLocomotionPost(state);
    rt.slots.push(slot);
    if (rt.slots.length > MAX_INPUT_SLOTS) rt.slots.shift();
  }
}
