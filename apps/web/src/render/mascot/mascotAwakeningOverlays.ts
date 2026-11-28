import { SOVEREIGN_SEAL_IDS, clamp, getFighterAwakeningDef } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, getContourWidth } from './celArtStyle.js';
import { drawCelFourPointStar } from './celDetailPrimitives.js';

const SEAL_COLORS: readonly string[] = [
  '#22C55E', // crownlands_quarantine
  '#38BDF8', // highpeaks_bridge_oath
  '#FACC15', // sunspire_true_ledger
  '#22D3EE', // ironcrypt_20tick_audit
  '#F97316', // brassharbor_ark_manifest
  '#A855F7', // astral_blindfold_shard
];

/**
 * Enforces INV-4 (Blind-Spot Dormancy): the 6-Seal Sovereign orbit renders strictly ONLY
 * when `sealAuraMask > 0` (activated at `T >= T_apex`), never during dormant Cycle-2 planting.
 */
export function shouldRenderSealOrbit(p: PackedPlayer): boolean {
  return (p.sealAuraMask ?? 0) > 0;
}

/**
 * Draws the Sovereign Awakening back-aura (`awakenedTier === 1` Conviction Resonance,
 * `awakenedTier === 2` Full Sovereign Awakening) behind the actor in world space.
 */
export function drawAwakeningBackOverlay(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  const tier = p.awakenedTier ?? 0;
  if (tier <= 0) return;

  const def = getFighterAwakeningDef(p.fighterId);
  const rimHex = def?.rimStrokeHex ?? '#FACC15';
  const pulse = 1 + Math.sin(time * 10) * 0.07;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Tier 1+: Crisp hand-inked celestial crest halo behind head
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = getContourWidth(r, 1.05);
  ctx.beginPath();
  ctx.arc(0, -r * 0.34, r * (tier >= 2 ? 1.18 : 0.96) * pulse, -Math.PI * 0.88, -Math.PI * 0.12);
  ctx.stroke();
  ctx.strokeStyle = rimHex;
  ctx.lineWidth = tier >= 2 ? 3.2 : 2.2;
  ctx.stroke();

  if (tier >= 2) {
    // Tier 2 Full Sovereign Awakening: 3 rising hand-inked golden cel flame plumes
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.6;
    for (let i = -1; i <= 1; i++) {
      const fx = i * r * 0.56;
      const fh = r * (1.28 + (i === 0 ? 0.36 : 0.08)) * pulse;
      const sway = Math.sin(time * 14 + i * 1.4) * 5;
      ctx.fillStyle = i === 0 ? '#FFFDF5' : rimHex;
      ctx.beginPath();
      ctx.moveTo(fx - r * 0.24, r * 0.64);
      ctx.quadraticCurveTo(
        fx + sway - r * 0.1,
        r * 0.64 - fh * 0.55,
        fx + sway * 0.5,
        r * 0.64 - fh,
      );
      ctx.quadraticCurveTo(fx + sway + r * 0.16, r * 0.64 - fh * 0.5, fx + r * 0.24, r * 0.64);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Draws Sovereign Awakening front crest glints, 6-Seal Orbit (STRICTLY gated by `sealAuraMask > 0`
 * per INV-4), `cutscenePose` dramatic flourishes, and `veilGlitchPct` cel-ink tear bars.
 */
export function drawAwakeningFrontOverlay(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  const tier = p.awakenedTier ?? 0;
  if (tier > 0) {
    const def = getFighterAwakeningDef(p.fighterId);
    const rimHex = def?.rimStrokeHex ?? '#FACC15';
    const starCount = tier >= 2 ? 3 : 1;
    ctx.save();
    for (let i = 0; i < starCount; i++) {
      const a = time * 3.1 + (i * Math.PI * 2) / starCount;
      const sx = p.x + Math.cos(a) * r * 1.06;
      const sy = p.y - r * 0.24 + Math.sin(a * 1.4) * r * 0.42;
      drawCelFourPointStar(ctx, sx, sy, tier >= 2 ? 5.8 : 4.2, rimHex, 1.5);
    }
    ctx.restore();
  }

  // INV-4 strictly gated 6-Seal Orbit (renders ONLY when sealAuraMask > 0 at T >= T_apex)
  if (shouldRenderSealOrbit(p)) {
    drawSixSealOrbit(ctx, p, r, time);
  }

  // Cutscene pose visual cues (index matches STAGE_BEAT_ACTOR_POSES)
  if (p.cutscenePose !== undefined && p.cutscenePose > 0) {
    drawCutscenePoseFlourish(ctx, p, r, time, p.cutscenePose);
  }

  // Per-actor veilGlitchPct cel-ink seam flicker
  if ((p.veilGlitchPct ?? 0) > 0.01) {
    drawActorVeilGlitch(ctx, p, r, time, clamp(p.veilGlitchPct!, 0, 1));
  }
}

export function drawSixSealOrbit(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  const mask = p.sealAuraMask ?? 0;
  if (mask <= 0) return;

  ctx.save();
  // Low, compact waist/base halo so orbiting seals never obscure the fighter's face or eyes
  ctx.translate(p.x, p.y + r * 0.36);
  const orbitRx = r * 1.18;
  const orbitRy = r * 0.3;
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.28)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, orbitRx, orbitRy, -0.06, 0, Math.PI * 2);
  ctx.stroke();

  const totalSeals = SOVEREIGN_SEAL_IDS.length;
  for (let i = 0; i < totalSeals; i++) {
    if ((mask & (1 << i)) === 0) continue;
    const a = time * 1.85 + (i * Math.PI * 2) / totalSeals;
    const sx = Math.cos(a) * orbitRx;
    const sy = Math.sin(a) * orbitRy;
    const frontFactor = Math.sin(a) > 0 ? 0.62 : 0.8;
    const col = SEAL_COLORS[i] ?? '#FACC15';
    ctx.globalAlpha = frontFactor;
    ctx.fillStyle = col;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 4.4);
    ctx.lineTo(sx + 3.4, sy);
    ctx.lineTo(sx, sy + 4.4);
    ctx.lineTo(sx - 3.4, sy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawCutscenePoseFlourish(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  poseCode: number,
): void {
  ctx.save();
  ctx.translate(p.x, p.y - r * 0.96);
  if (poseCode === 5) {
    // shatter_stagger: fractured conviction ring
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (poseCode === 4) {
    // clash_lock: golden clash cross spark
    drawCelFourPointStar(
      ctx,
      p.facing * r * 0.72,
      r * 0.78,
      9 + Math.sin(time * 24) * 2,
      '#FEF08A',
      2.0,
    );
  } else if (poseCode === 6) {
    // awaken_float: ascending celestial rings
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, r * 1.45, r * 0.85, r * 0.24, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawActorVeilGlitch(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  pct: number,
): void {
  const jitter = Math.sin(time * 24 + p.x * 0.05) * r * (0.14 + pct * 0.16);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Crisp inked silhouette ghost-offset echo arcs (zero flat cyan/red debug bars)
  ctx.globalAlpha = clamp(0.18 + pct * 0.28, 0.14, 0.44);
  ctx.strokeStyle = '#EAB308';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(-jitter - 3, -r * 0.06, r * 0.94, Math.PI * 0.68, Math.PI * 1.46);
  ctx.stroke();

  ctx.globalAlpha = clamp(0.24 + pct * 0.34, 0.18, 0.56);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(jitter + 3, -r * 0.04, r * 0.96, -Math.PI * 0.38, Math.PI * 0.36);
  ctx.stroke();

  // Organic hand-inked parchment fracture wisps flanking the actor contour
  const side = jitter >= 0 ? 1 : -1;
  ctx.globalAlpha = clamp(0.32 + pct * 0.45, 0.24, 0.74);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(side * r * 0.78, -r * 0.54);
  ctx.lineTo(side * r * 1.06, -r * 0.32);
  ctx.lineTo(side * r * 0.94, -r * 0.1);
  ctx.stroke();
  ctx.strokeStyle = '#F5EDE0';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  if (pct > 0.35) {
    drawCelFourPointStar(ctx, -side * r * 0.86, -r * 0.48, 3.6 + pct * 2.2, '#FEF08A', 1.2);
  }
  ctx.restore();
}
