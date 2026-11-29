import { SOVEREIGN_SEAL_IDS, clamp, getFighterAwakeningDef } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK } from './celArtStyle.js';
import { actorAttackDrive, type HandPose } from './mascotTypes.js';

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

/** Actor-local rear pass. The free end of the mantle lags the shoulder as the fighter moves. */
export function drawAwakeningBackOverlay(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  reducedMotion = false,
): void {
  if (shouldRenderSealOrbit(p)) drawSixSealOrbit(ctx, p, r, time, false, reducedMotion);
  const tier = p.awakenedTier ?? 0;
  if (tier <= 0) return;

  const rim = getFighterAwakeningDef(p.fighterId)?.rimStrokeHex ?? '#FACC15';
  const travel = clamp((p.vx * p.facing) / 520, -0.28, 0.55);
  const drive = Math.max(0, actorAttackDrive(p));
  const length = (tier >= 2 ? 1.5 : 1.05) + travel + drive * 0.22;
  const lift = -0.19 - travel * 0.55 - drive * 0.46 + Math.sin(time * 6) * 0.1;
  ctx.save();
  ctx.scale(r, r);
  ctx.lineWidth = 0.075;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = CEL_INK;
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.moveTo(-0.25, 0.19);
  ctx.bezierCurveTo(-0.73, 0.39, -length * 0.8, lift + 0.32, -length, lift);
  ctx.bezierCurveTo(-length * 0.88, lift + 0.62, -0.76, 0.66, -0.46, 0.46);
  ctx.quadraticCurveTo(-0.26, 0.55, -0.25, 0.19);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (tier >= 2) {
    // The second fold exposes the gold lining of the full Sovereign mantle.
    ctx.fillStyle = '#F4D495';
    ctx.beginPath();
    ctx.moveTo(-0.41, 0.38);
    ctx.bezierCurveTo(-0.75, 0.59, -length * 0.78, lift + 0.51, -length * 0.91, lift + 0.28);
    ctx.bezierCurveTo(-length * 0.85, lift + 0.7, -0.89, 0.75, -0.69, 0.6);
    ctx.quadraticCurveTo(-0.55, 0.59, -0.41, 0.38);
    ctx.fill();
  }
  ctx.restore();
}

/** The facing collar, its seals and cutscene marks follow the same puppet transform as the body. */
export function drawAwakeningFrontOverlay(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  hand?: HandPose,
  reducedMotion = false,
): void {
  const tier = p.awakenedTier ?? 0;
  if (tier > 0) {
    const rim = getFighterAwakeningDef(p.fighterId)?.rimStrokeHex ?? '#FACC15';
    ctx.save();
    ctx.scale(r, r);
    ctx.fillStyle = rim;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 0.046;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-0.59, 0.2);
    ctx.quadraticCurveTo(-0.52, 0.43, -0.14, 0.49);
    ctx.quadraticCurveTo(-0.05, 0.49, 0.02, 0.44);
    ctx.quadraticCurveTo(-0.35, 0.41, -0.45, 0.16);
    ctx.quadraticCurveTo(-0.54, 0.12, -0.59, 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (tier >= 2) {
      ctx.strokeStyle = '#FFF1BC';
      ctx.lineCap = 'round';
      ctx.lineWidth = 0.06;
      ctx.beginPath();
      ctx.moveTo(-0.53, 0.23);
      ctx.quadraticCurveTo(-0.45, 0.39, -0.26, 0.44);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (shouldRenderSealOrbit(p)) drawSixSealOrbit(ctx, p, r, time, true, reducedMotion);
  const pose = p.cutscenePose;
  if (pose === 4 || pose === 5 || pose === 6) drawCutscenePoseFlourish(ctx, r, time, pose, hand);
  const glitch = p.veilGlitchPct ?? 0;
  if (glitch > 0.01) drawActorVeilGlitch(ctx, p, r, time, clamp(glitch, 0, 1));
}

/** Each unlocked seal is a two-tone wax impression. Far impressions pass behind the body. */
export function drawSixSealOrbit(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  front?: boolean,
  reducedMotion = false,
): void {
  const mask = p.sealAuraMask ?? 0;
  if (mask <= 0 || (reducedMotion && front === false)) return;
  const count = SOVEREIGN_SEAL_IDS.length;
  ctx.save();
  ctx.scale(r, r);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const inheritedAlpha = ctx.globalAlpha;
  for (let i = 0; i < count; i++) {
    if ((mask & (1 << i)) === 0) continue;
    // With motion reduced, display every active impression along the front of the sash.
    const a = reducedMotion
      ? ((i + 0.6) * Math.PI) / count
      : time * 1.65 + ((i + 0.25) * Math.PI * 2) / count;
    const depth = Math.sin(a);
    if (front !== undefined && front !== depth >= 0) continue;
    const across = Math.cos(a);
    const x = across * 1.02;
    const y = 0.52 + depth * 0.19 - across * 0.085;
    const w = 0.1 + Math.abs(depth) * 0.055;
    const h = 0.105 + depth * 0.03;
    ctx.globalAlpha = inheritedAlpha * (0.83 + depth * 0.14);
    ctx.fillStyle = SEAL_COLORS[i]!;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 0.048;
    ctx.beginPath();
    ctx.moveTo(x - w, y - h * 0.22);
    ctx.bezierCurveTo(x - w * 0.7, y - h, x + w * 0.7, y - h * 1.25, x + w, y - h * 0.52);
    ctx.quadraticCurveTo(x + w * 1.13, y + h * 0.76, x + w * 0.17, y + h);
    ctx.quadraticCurveTo(x - w, y + h * 1.19, x - w, y - h * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#FFF0C5';
    ctx.lineWidth = 0.036;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.47, y + h * 0.08);
    ctx.quadraticCurveTo(x - w * 0.17, y - h * 0.48, x + w * 0.28, y - h * 0.41);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCutscenePoseFlourish(
  ctx: CanvasRenderingContext2D,
  r: number,
  time: number,
  pose: number,
  hand?: HandPose,
): void {
  ctx.save();
  if (pose === 4) {
    ctx.translate(hand?.x ?? r * 0.65, hand?.y ?? r * 0.14);
    ctx.rotate(hand?.angle ?? 0);
  }
  ctx.scale(r, r);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (pose === 4) {
    // Clash lock: pressure against the leading knuckles.
    const crush = 0.28 + Math.sin(time * 13) * 0.05;
    ctx.moveTo(0.03, -0.22);
    ctx.bezierCurveTo(crush, -0.3, crush + 0.13, -0.13, crush + 0.08, 0.07);
    ctx.quadraticCurveTo(crush + 0.01, -0.11, 0.03, -0.22);
    ctx.fillStyle = '#FFE29B';
    ctx.fill();
  } else if (pose === 5) {
    // Shatter stagger: the collar splits along a broken stitch.
    ctx.moveTo(-0.49, 0.23);
    ctx.lineTo(-0.35, 0.4);
    ctx.lineTo(-0.24, 0.34);
    ctx.lineTo(-0.09, 0.57);
    ctx.strokeStyle = '#D1D8D2';
    ctx.lineWidth = 0.08;
    ctx.stroke();
  } else {
    // Awaken float: the lower hem pulls upward around the trailing heel.
    const lift = Math.sin(time * 5) * 0.09;
    ctx.moveTo(-0.31, 0.77);
    ctx.bezierCurveTo(-0.67, 0.96, -0.87, 0.63, -0.89, 0.41 + lift);
    ctx.bezierCurveTo(-0.74, 0.66, -0.56, 0.65, -0.31, 0.77);
    ctx.fillStyle = '#F2CC7E';
    ctx.fill();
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
  const slip = Math.sin(time * 11 + p.x * 0.05) * (0.018 + pct * 0.065);
  ctx.save();
  ctx.scale(r, r);
  ctx.globalAlpha *= 0.48 + pct * 0.44;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 0.1;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-0.58 + slip, -0.51);
  ctx.quadraticCurveTo(-0.73 + slip, -0.36, -0.74 + slip, -0.22);
  ctx.lineTo(-0.67, -0.18);
  ctx.lineTo(-0.76 + slip, -0.06);
  ctx.stroke();
  ctx.strokeStyle = '#DAB56C';
  ctx.lineWidth = 0.045;
  ctx.stroke();
  if (pct > 0.35) {
    ctx.beginPath();
    ctx.moveTo(-0.68 - slip, 0.04);
    ctx.quadraticCurveTo(-0.72 - slip, 0.19, -0.62, 0.27);
    ctx.stroke();
  }
  ctx.restore();
}
