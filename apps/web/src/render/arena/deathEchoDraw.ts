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

function drawAsymImpactSpark(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.0;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6 - 0.14;
    const rad = k % 2 === 0 ? r * (k % 4 === 0 ? 1.52 : 1.12) : r * 0.34;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFE14D';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.42);
  ctx.lineTo(r * 0.34, 0);
  ctx.lineTo(0, r * 0.42);
  ctx.lineTo(-r * 0.34, 0);
  ctx.closePath();
  ctx.fill();
}

/**
 * Renders active death-echo slots as chunky hand-inked X-eyed vector-cel
 * tumbling & flat-resting corpses, single-pass strobe-flashing boss cataclysms (zero double
 * `drawFighterMascotBody` on strobe frames), and Star-KO twinkle flares.
 */
export function drawDeathEchoSlots(
  ctx: CanvasRenderingContext2D,
  slots: readonly DeathEchoSlot[],
  nowMs: number,
  viewport?: WorldBounds,
  visible?: WorldBounds,
): void {
  const time = nowMs * 0.001;

  for (let i = 0; i < slots.length; i++) {
    const s = slots[i]!;
    if (!s.active) continue;
    let x = s.x;
    let y = s.y;
    const departing = s.mode === 'star_twinkle' || s.mode === 'ring_out';
    if (departing && s.exitU !== undefined && s.exitV !== undefined && visible) {
      const worldX = x - s.age * s.vx;
      const worldY = y - s.age * s.vy;
      const outside =
        worldX < visible.left ||
        worldX > visible.right ||
        worldY < visible.top ||
        worldY > visible.bottom;
      if (s.followsFallingActor && !outside) continue;
      x = visible.left + s.exitU * (visible.right - visible.left) + s.age * s.vx;
      y = visible.top + s.exitV * (visible.bottom - visible.top) + s.age * s.vy;
    }
    if (isOutsideViewport(viewport, x, y, s.radius * 3 + 64)) continue;

    ctx.save();
    if (departing) {
      const t = clamp(s.age / s.duration, 0, 1);
      const shrink = (1 - t) * (1 + t * 0.55);
      const r = s.radius * (0.1 + shrink * 0.92);
      const angle = Math.atan2(s.vy, s.vx);
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.globalAlpha = (1 - t) * 0.76;
      ctx.fillStyle = '#FFF1D2';
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, -r * 0.55);
      ctx.bezierCurveTo(-r * 1.6, -r * 0.2, -r * 2.6, r * 0.8, -r * (4.4 + t), r * 0.25);
      ctx.bezierCurveTo(-r * 2.7, r * 1.15, -r * 1.2, r * 0.26, 0, r * 0.24);
      ctx.fill();
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.moveTo(-r * 0.4, r * 0.75);
      ctx.quadraticCurveTo(-r * 2.5, r * 1.76, -r * 3.45, r * 1.2);
      ctx.quadraticCurveTo(-r * 2.2, r * 1.48, -r * 0.4, r * 0.37);
      ctx.fill();
      ctx.rotate(-angle + s.spin * s.age * 0.52);
      ctx.scale(s.facing, 1);
      ctx.globalAlpha = clamp((1 - t) * 2.6, 0, 1);
      scratchCorpseActor.fighterId = s.fighterId;
      scratchCorpseActor.enemyKind = s.enemyKind ?? undefined;
      scratchCorpseActor.color = s.color;
      scratchCorpseActor.radius = r;
      scratchCorpseActor.facing = s.facing;
      scratchCorpseActor.role = 'hero';
      drawFighterMascotBody(ctx, scratchCorpseActor, r, false, time);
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

    if (s.resting && s.restDuration - s.restTimer < 0.18) {
      ctx.globalAlpha = Math.floor(nowMs / 45) % 2 === 0 ? 0.52 : 0.92;
    }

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

    // Single-pass strobe flash: render mascot body directly into silhouette scratch canvas once
    // instead of drawing drawFighterMascotBody twice per strobe frame.
    if (strobeFlash) {
      const flashed = drawExactSilhouetteHitFlash(
        ctx,
        s.radius,
        isBoss ? 0.96 : 0.92,
        (scratchCtx) => {
          drawFighterMascotBody(scratchCtx, scratchCorpseActor, s.radius, false, time, true);
        },
      );
      if (!flashed) {
        drawFighterMascotBody(ctx, scratchCorpseActor, s.radius, false, time, true);
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = '#FFFDF5';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, -s.radius * 0.04, s.radius * 0.92, s.radius * 0.98, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      drawFighterMascotBody(ctx, scratchCorpseActor, s.radius, false, time, true);
    }

    if (inFreeze) {
      ctx.globalAlpha = 0.94;
      drawAsymImpactSpark(ctx, s.radius * 0.92);
    }
    ctx.restore();
  }
}
