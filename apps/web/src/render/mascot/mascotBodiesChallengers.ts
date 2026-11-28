import type { ChallengerFighterId, PackedPlayer } from '@monkeys-law/shared';
import {
  CEL_INK,
  CEL_INNER_LINE,
  computePuppetStrideBob,
  drawCelSpecularDot,
  drawChunkyTunic,
  getContourWidth,
} from './celArtStyle.js';
import {
  drawCelFourPointStar,
  drawCelHighlightRim,
  strokeCelContour,
} from './celDetailPrimitives.js';
import { drawCelPauldron } from './celRigPrimitives.js';
import { drawAerisPlayable, drawVesperPlayable } from './mascotBodiesChallengersExtra.js';

export { drawChallengerDefaultAccessory } from './mascotAccessoriesChallengers.js';

/**
 * Draws distinctive hand-inked 2D cel-vector silhouettes for the 4 Cycle-2 / Parallel
 * Challenger Fighters: `aeris_playable`, `glitch_playable`, `solenne_playable`, `vesper_playable`.
 */
export function drawChallengerSilhouette(
  ctx: CanvasRenderingContext2D,
  fighterId: ChallengerFighterId,
  r: number,
  p: PackedPlayer,
  time: number,
): void {
  switch (fighterId) {
    case 'aeris_playable':
      drawAerisPlayable(ctx, r, p, time);
      return;
    case 'glitch_playable':
      drawGlitchPlayable(ctx, r, p, time);
      return;
    case 'solenne_playable':
      drawSolennePlayable(ctx, r, p, time);
      return;
    case 'vesper_playable':
      drawVesperPlayable(ctx, r, p, time);
      return;
  }
}

function drawGlitchPlayable(
  ctx: CanvasRenderingContext2D,
  r: number,
  p: PackedPlayer,
  time: number,
): void {
  const inkW = getContourWidth(r);
  const bob = computePuppetStrideBob(p, r, time);
  const hy = -r * 0.16 + bob;
  const hr = r * 0.74;
  const tickPulse = Math.floor(time * 8) % 2 === 0 ? 1 : -1;

  for (let i = 0; i < 3; i++) {
    const sy = hy - hr * 0.42 + i * hr * 0.44;
    const sx = -hr * (1.14 + ((i + tickPulse) & 1) * 0.14);
    ctx.fillStyle = i === 1 ? '#A855F7' : '#22D3EE';
    ctx.beginPath();
    ctx.moveTo(sx + hr * 0.16, sy - hr * 0.12);
    ctx.lineTo(sx + hr * 0.34, sy);
    ctx.lineTo(sx + hr * 0.16, sy + hr * 0.12);
    ctx.lineTo(sx, sy);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, inkW * 0.72);
  }

  drawChunkyTunic(ctx, r, '#7E22CE', '#4C1D95', '#1E1B4B', '#22D3EE', 0.96);

  ctx.fillStyle = p.color || '#7E22CE';
  ctx.beginPath();
  ctx.moveTo(-hr * 0.94, hy + hr * 0.86);
  ctx.quadraticCurveTo(-hr * 1.08, hy - hr * 0.74, -hr * 0.1, hy - hr * 1.12);
  ctx.quadraticCurveTo(hr * 0.98, hy - hr * 0.82, hr * 0.92, hy + hr * 0.86);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4C1D95';
  ctx.beginPath();
  ctx.moveTo(-hr * 0.94, hy + hr * 0.86);
  ctx.quadraticCurveTo(-hr * 1.08, hy - hr * 0.74, -hr * 0.1, hy - hr * 1.12);
  ctx.quadraticCurveTo(-hr * 0.34, hy - hr * 0.1, -hr * 0.3, hy + hr * 0.86);
  ctx.closePath();
  ctx.fill();
  drawCelHighlightRim(ctx, hr * 0.04, hy - hr * 0.86, hr * 0.56, hr * 0.14, 3, '#67E8F9');
  ctx.beginPath();
  ctx.moveTo(-hr * 0.94, hy + hr * 0.86);
  ctx.quadraticCurveTo(-hr * 1.08, hy - hr * 0.74, -hr * 0.1, hy - hr * 1.12);
  ctx.quadraticCurveTo(hr * 0.98, hy - hr * 0.82, hr * 0.92, hy + hr * 0.86);
  ctx.closePath();
  strokeCelContour(ctx, inkW);

  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.roundRect(-hr * 0.24, hy - hr * 0.38, hr * 1.12, hr * 0.72, hr * 0.2);
  ctx.fill();
  strokeCelContour(ctx, inkW * 0.85);
  const distressed =
    p.lifecycle === 'FALLING' || p.actionState === 'hitstun' || p.actionState === 'dizzy';
  const glow = distressed ? '#EC4899' : '#22D3EE';
  drawCelFourPointStar(ctx, hr * 0.12, hy - hr * 0.06, hr * 0.18, glow, 1.1);
  drawCelFourPointStar(ctx, hr * 0.54, hy - hr * 0.06, hr * 0.18, glow, 1.1);
  if (!distressed) {
    ctx.strokeStyle = glow;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(hr * 0.33, hy + hr * 0.08, hr * 0.18, 0.15, Math.PI - 0.15);
    ctx.stroke();
    drawCelSpecularDot(ctx, -hr * 0.06, hy - hr * 0.22, hr * 0.08);
  }
}

function drawSolennePlayable(
  ctx: CanvasRenderingContext2D,
  r: number,
  p: PackedPlayer,
  time: number,
): void {
  const inkW = getContourWidth(r);
  const bob = computePuppetStrideBob(p, r, time);
  const hy = -r * 0.16 + bob;
  const hr = r * 0.74;
  const stream = Math.sin(time * 9) * r * 0.18;

  // Flowing crimson decree scarf with gilded center stripe
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = Math.max(8.0, r * 0.34);
  ctx.beginPath();
  ctx.moveTo(-hr * 0.44, hy + hr * 0.24);
  ctx.quadraticCurveTo(
    -r * 1.24,
    hy - hr * 0.12 + stream,
    -r * 1.74,
    hy + hr * 0.28 + stream * 0.6,
  );
  ctx.stroke();
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = Math.max(4.4, r * 0.19);
  ctx.stroke();
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = CEL_INNER_LINE;
  ctx.stroke();
  ctx.restore();

  drawChunkyTunic(ctx, r, '#333B4F', '#181B26', '#991B1B', '#F59E0B', 1.04);
  drawCelPauldron(
    ctx,
    -r * 0.54,
    r * 0.26,
    r * 0.3,
    r * 0.23,
    '#F59E0B',
    '#B45309',
    '#FEF08A',
    inkW * 0.85,
  );

  // Sculpted obsidian visor-helm dome framing open face
  ctx.fillStyle = '#333B4F';
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#181B26';
  ctx.beginPath();
  ctx.arc(0, hy, hr * 0.94, Math.PI * 0.58, Math.PI * 1.52);
  ctx.fill();
  ctx.fillStyle = '#FDE6C9';
  ctx.beginPath();
  ctx.ellipse(hr * 0.28, hy + hr * 0.06, hr * 0.62, hr * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();
  drawCelHighlightRim(
    ctx,
    -hr * 0.18,
    hy - hr * 0.86,
    hr * 0.54,
    hr * 0.16,
    3,
    'rgba(254,240,138,0.55)',
  );
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  strokeCelContour(ctx, inkW);

  // Ornate gilded obsidian visor-crown crest with scale emblem
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.moveTo(-hr * 0.74, hy - hr * 0.42);
  ctx.lineTo(-hr * 0.94, hy - hr * 1.04);
  ctx.lineTo(-hr * 0.26, hy - hr * 0.78);
  ctx.lineTo(hr * 0.12, hy - hr * 1.24);
  ctx.lineTo(hr * 0.46, hy - hr * 0.78);
  ctx.lineTo(hr * 0.88, hy - hr * 0.94);
  ctx.lineTo(hr * 0.82, hy - hr * 0.42);
  ctx.quadraticCurveTo(hr * 0.12, hy - hr * 0.58, -hr * 0.74, hy - hr * 0.42);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, inkW * 0.86);
  drawCelFourPointStar(ctx, hr * 0.14, hy - hr * 0.68, hr * 0.16, '#DC2626', 1.3);
}
