import { clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { CEL_GROUND_SHADOW, CEL_INK } from '../mascot/celArtStyle.js';
import { drawExactSilhouetteHitFlash } from '../mascot/hitFlashScratch.js';
import { drawFighterMascotBody } from '../mascot/mascotBodiesSpecial.js';
import type { DeathEchoSlot } from './deathEchoPool.js';
import type { WorldBounds } from './types.js';

/** Pre-allocated scratch actor so corpse rendering performs zero heap allocations per frame. */
const scratchCorpseActor: PackedPlayer = {
  id: '__corpse__',
  name: '',
  color: '#FF595E',
  isBot: false,
  isHost: false,
  connected: true,
  lifecycle: 'ALIVE',
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  aimX: 1,
  aimY: 0,
  radius: 22,
  scale: 1,
  dashing: false,
  dashCooldownRatio: 0,
  abilityCooldownRatio: 0,
  fallProgress: 0,
  score: 0,
  badgeEmoji: null,
  invertControls: false,
  slippery: false,
  impulseImmune: false,
  fighterId: 'bramble',
  damagePct: 0,
  stocks: 0,
  facing: 1,
  grounded: true,
  jumpsLeft: 0,
  actionState: 'hitstun',
  actionTick: 0,
  attackDir: null,
  shieldHp: 0,
  hitstunTicks: 10,
  invulnTicks: 0,
  chargeRatio: 0,
  heldItem: null,
  heldItemUses: 0,
  koType: null,
};

function drawImpactSixPointSpark(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6;
    const rad = k % 2 === 0 ? r * 1.45 : r * 0.42;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/**
 * Renders active death-echo slots as chunky hand-inked X-eyed vector-cel
 * tumbling & flat-resting corpses, strobe-flashing boss cataclysms, and Star-KO twinkle flares
 * (zero raster sprites or `vfx-atlas` stamps).
 */
export function drawDeathEchoSlots(
  ctx: CanvasRenderingContext2D,
  slots: readonly DeathEchoSlot[],
  nowMs: number,
  viewport?: WorldBounds,
): void {
  const time = nowMs * 0.001;

  for (let i = 0; i < slots.length; i++) {
    const s = slots[i]!;
    if (!s.active) continue;
    if (isOutsideViewport(viewport, s.x, s.y, s.radius * 3 + 64)) continue;

    ctx.save();
    if (s.mode === 'star_twinkle') {
      const t = clamp(s.age / s.duration, 0, 1);
      const flare = Math.sin(t * Math.PI);
      const r = (18 + flare * 38) * (1 - t * 0.25);
      ctx.translate(s.x, s.y);
      ctx.globalAlpha = flare;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const rad = k % 2 === 0 ? r : r * 0.24;
        if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      continue;
    }

    const isBoss = s.mode === 'boss_cataclysm';
    const inFreeze = s.age < s.freezeSec;
    const strobeFlash = isBoss
      ? inFreeze || Math.floor(s.age * 20) % 2 === 0
      : inFreeze || s.age < 0.085;
    const jitterAmp = isBoss ? 6 + (s.age / s.duration) * 7 : inFreeze ? 4.5 : 0;
    const jx = jitterAmp > 0 ? Math.sin(nowMs * 0.55 + i * 2.1) * jitterAmp : 0;
    const jy = jitterAmp > 0 ? Math.cos(nowMs * 0.63 + i * 1.7) * jitterAmp * 0.75 : 0;

    // Gentle fade-flicker only in final 0.18s of ground rest before angel-soul puff
    if (s.resting && s.restDuration - s.restTimer < 0.18) {
      ctx.globalAlpha = Math.floor(nowMs / 45) % 2 === 0 ? 0.52 : 0.92;
    }

    // Soft dark ground oval shadow directly beneath flat resting corpses
    if (s.resting) {
      ctx.fillStyle = CEL_GROUND_SHADOW;
      ctx.beginPath();
      ctx.ellipse(
        s.x,
        s.y + s.radius * 0.36,
        s.radius * 1.12,
        Math.max(5, s.radius * 0.28),
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    ctx.translate(s.x + jx, s.y + jy);
    ctx.rotate(s.rotation);

    const scalePop = inFreeze ? 1.14 : isBoss ? 1 + (s.age / s.duration) * 0.14 : 1;
    ctx.scale(scalePop * s.facing, scalePop);

    scratchCorpseActor.fighterId = s.fighterId;
    scratchCorpseActor.enemyKind = s.enemyKind ?? undefined;
    scratchCorpseActor.color = s.color;
    scratchCorpseActor.radius = s.radius;
    scratchCorpseActor.facing = s.facing;
    scratchCorpseActor.role = isBoss ? 'boss' : 'minion';

    drawFighterMascotBody(ctx, scratchCorpseActor, s.radius, false, time, true);

    if (strobeFlash) {
      const flashed = drawExactSilhouetteHitFlash(ctx, s.radius, 0.85, (scratchCtx) => {
        drawFighterMascotBody(scratchCtx, scratchCorpseActor, s.radius, false, time, true);
      });
      if (!flashed) {
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = '#FFFDF5';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, -s.radius * 0.04, s.radius * 0.92, s.radius * 0.98, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    if (inFreeze) {
      ctx.globalAlpha = 0.94;
      drawImpactSixPointSpark(ctx, s.radius * 0.92);
    }
    ctx.restore();
  }
}
