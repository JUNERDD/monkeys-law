import type { ChallengerFighterId, PackedPlayer } from '@monkeys-law/shared';
import {
  CEL_INK,
  CEL_INNER_LINE,
  computePuppetStrideBob,
  drawCelSpecularDot,
  drawChunkyTunic,
  getContourWidth,
} from './celArtStyle.js';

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

function drawAerisPlayable(
  ctx: CanvasRenderingContext2D,
  r: number,
  p: PackedPlayer,
  time: number,
): void {
  const inkW = getContourWidth(r);
  const bob = computePuppetStrideBob(p, r, time);
  const hy = -r * 0.18 + bob;
  const hr = r * 0.72;
  const wingOpen = !p.grounded || p.dashing ? 1.28 : 0.86;
  const flutter = Math.sin(time * 12) * 0.14;

  // Three folded/spread origami wind-wing blades behind back
  ctx.save();
  ctx.translate(-r * 0.34, hy + r * 0.14);
  ctx.rotate(-0.22 + flutter);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW * 0.88;
  ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i === 0 ? '#FDE047' : '#E0F2FE';
    ctx.beginPath();
    ctx.moveTo(0, i * r * 0.14);
    ctx.lineTo(-r * (1.05 - i * 0.16) * wingOpen, -r * 0.42 + i * r * 0.32);
    ctx.lineTo(-r * (0.68 - i * 0.1) * wingOpen, -r * 0.08 + i * r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // High golden wind-swept ponytail
  ctx.fillStyle = '#FDE047';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW * 0.85;
  ctx.beginPath();
  ctx.moveTo(-hr * 0.46, hy - hr * 0.56);
  ctx.quadraticCurveTo(-hr * 1.48, hy - hr * 0.72 + flutter * r, -hr * 1.62, hy - hr * 0.12);
  ctx.quadraticCurveTo(-hr * 0.98, hy - hr * 0.24, -hr * 0.42, hy - hr * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cobalt valkyrie light-plate tunic
  drawChunkyTunic(ctx, r, '#0284C7', '#0369A1', '#1E3A8A', '#FDE047', 0.94);

  // Streamlined sky-valkyrie head with winged feather crest
  ctx.fillStyle = p.color || '#0284C7';
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0369A1';
  ctx.beginPath();
  ctx.arc(0, hy, hr * 0.94, Math.PI * 0.56, Math.PI * 1.5);
  ctx.fill();
  drawCelSpecularDot(ctx, hr * 0.32, hy - hr * 0.52, hr * 0.18, hr * 0.1);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  ctx.stroke();

  // Winged golden tiara crest
  ctx.fillStyle = '#FDE047';
  ctx.beginPath();
  ctx.moveTo(-hr * 0.52, hy - hr * 0.72);
  ctx.lineTo(-hr * 0.92, hy - hr * 1.18);
  ctx.lineTo(-hr * 0.16, hy - hr * 0.88);
  ctx.lineTo(hr * 0.42, hy - hr * 1.24);
  ctx.lineTo(hr * 0.48, hy - hr * 0.74);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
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

  // Offset cel-inked 20-tick afterimage pixel slices on trailing hood edge
  ctx.fillStyle = '#22D3EE';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW * 0.78;
  for (let i = 0; i < 3; i++) {
    const sy = hy - hr * 0.42 + i * hr * 0.44;
    const sx = -hr * (1.12 + ((i + tickPulse) & 1) * 0.16);
    ctx.fillRect(sx, sy, hr * 0.34, hr * 0.2);
    ctx.strokeRect(sx, sy, hr * 0.34, hr * 0.2);
  }

  // Neon violet hacker tunic + cyan sash
  drawChunkyTunic(ctx, r, '#7E22CE', '#581C87', '#1E1B4B', '#22D3EE', 0.94);

  // Hooded pixel-collar head shell
  ctx.fillStyle = p.color || '#7E22CE';
  ctx.beginPath();
  ctx.roundRect(-hr * 0.92, hy - hr * 0.92, hr * 1.84, hr * 1.78, hr * 0.34);
  ctx.fill();
  ctx.fillStyle = '#581C87';
  ctx.beginPath();
  ctx.roundRect(-hr * 0.92, hy - hr * 0.92, hr * 0.62, hr * 1.78, hr * 0.28);
  ctx.fill();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.roundRect(-hr * 0.92, hy - hr * 0.92, hr * 1.84, hr * 1.78, hr * 0.34);
  ctx.stroke();

  // Floating cyan `0x09` visor screen (replaces standard mascot eyes)
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.roundRect(-hr * 0.24, hy - hr * 0.36, hr * 1.12, hr * 0.68, hr * 0.16);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = p.lifecycle === 'FALLING' ? '#EC4899' : '#22D3EE';
  ctx.fillRect(0, hy - hr * 0.16, hr * 0.24, hr * 0.24);
  ctx.fillRect(hr * 0.4, hy - hr * 0.16, hr * 0.28, hr * 0.24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(hr * 0.06, hy - hr * 0.12, hr * 0.08, hr * 0.08);
  ctx.fillRect(hr * 0.46, hy - hr * 0.12, hr * 0.08, hr * 0.08);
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

  // Severed black blindfold silk ribbon tied behind head (eyes are OPEN!)
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = Math.max(6.2, r * 0.26);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-hr * 0.56, hy - hr * 0.18);
  ctx.quadraticCurveTo(-r * 1.26, hy - hr * 0.42 + stream, -r * 1.72, hy + stream * 0.6);
  ctx.stroke();
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = CEL_INNER_LINE;
  ctx.stroke();

  // Slate obsidian justiciar coat + asymmetric broken gold-scale pauldron
  drawChunkyTunic(ctx, r, '#1E293B', '#0F172A', '#334155', '#F59E0B', 1.02);
  ctx.fillStyle = '#F59E0B';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW * 0.85;
  ctx.beginPath();
  ctx.ellipse(-r * 0.54, r * 0.26, r * 0.28, r * 0.22, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Ivory white hair & crisp head silhouette
  ctx.fillStyle = '#F1F5F9';
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.arc(0, hy, hr * 0.94, Math.PI * 0.58, Math.PI * 1.52);
  ctx.fill();
  drawCelSpecularDot(ctx, hr * 0.3, hy - hr * 0.54, hr * 0.18, hr * 0.1);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  ctx.stroke();

  // Severed headband strap on forehead + open amber-gold eyes
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(-hr * 0.88, hy - hr * 0.68, hr * 1.76, hr * 0.24);
  ctx.strokeRect(-hr * 0.88, hy - hr * 0.68, hr * 1.76, hr * 0.24);
}

function drawVesperPlayable(
  ctx: CanvasRenderingContext2D,
  r: number,
  p: PackedPlayer,
  time: number,
): void {
  const inkW = getContourWidth(r);
  const bob = computePuppetStrideBob(p, r, time);
  const hy = -r * 0.16 + bob;
  const hr = r * 0.72;

  // Starlight indigo scribe tunic + mini hip brass lantern
  drawChunkyTunic(ctx, r, '#4338CA', '#312E81', '#1E1B4B', '#FDE047', 0.96);
  ctx.fillStyle = '#FDE047';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW * 0.78;
  ctx.beginPath();
  ctx.roundRect(-r * 0.72, r * 0.42, r * 0.28, r * 0.34, 4);
  ctx.fill();
  ctx.stroke();

  // Star-hooded apprentice head
  ctx.fillStyle = p.color || '#4338CA';
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#312E81';
  ctx.beginPath();
  ctx.arc(0, hy, hr * 0.94, Math.PI * 0.56, Math.PI * 1.52);
  ctx.fill();
  drawCelSpecularDot(ctx, hr * 0.32, hy - hr * 0.5, hr * 0.18, hr * 0.1);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  ctx.stroke();

  // Pointed star-scribe hood peak
  ctx.fillStyle = '#6366F1';
  ctx.beginPath();
  ctx.moveTo(-hr * 0.82, hy - hr * 0.32);
  ctx.quadraticCurveTo(-hr * 1.05, hy - hr * 1.25, -hr * 0.08, hy - hr * 1.32);
  ctx.quadraticCurveTo(hr * 0.56, hy - hr * 1.02, hr * 0.76, hy - hr * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Two hovering ink droplets orbiting cuff
  for (let i = 0; i < 2; i++) {
    const a = time * 4 + i * Math.PI;
    const dx = Math.cos(a) * r * 1.02;
    const dy = hy + Math.sin(a) * r * 0.38;
    ctx.fillStyle = i === 0 ? '#FDE047' : '#818CF8';
    ctx.beginPath();
    ctx.arc(dx, dy, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
