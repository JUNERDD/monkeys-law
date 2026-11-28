import type { AllTownNpcId } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import { CEL_GROUND_SHADOW, drawCelSpecularDot } from '../mascot/celArtStyle.js';
import { drawCelRivetRow, strokeCelContour } from '../mascot/celDetailPrimitives.js';
import { drawNpcSignatureProp } from './townNpcProps.js';
import { NPC_VISUALS, type NpcVisualSpec } from './townNpcSpecs.js';

export { NPC_VISUALS };
export type { NpcVisualSpec };

function drawNpcBoots(
  ctx: CanvasRenderingContext2D,
  npcId: AllTownNpcId,
  spec: NpcVisualSpec,
): void {
  if (spec.floating) return;
  ctx.fillStyle = spec.boot;
  ctx.beginPath();
  ctx.ellipse(-6.5, -2.5, 5.8, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, 2.1);

  if (npcId === 'npc_harbor_brine') {
    ctx.fillStyle = '#C9A45A';
    ctx.beginPath();
    ctx.moveTo(4, -10);
    ctx.lineTo(8.5, -10);
    ctx.lineTo(7, 0);
    ctx.lineTo(5.2, 0);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 2.0);
  } else {
    ctx.fillStyle = spec.boot;
    ctx.beginPath();
    ctx.ellipse(6.5, -2.5, 5.8, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 2.1);
  }
}

function drawNpcOutfitBody(
  ctx: CanvasRenderingContext2D,
  npcId: AllTownNpcId,
  spec: NpcVisualSpec,
  h: number,
): void {
  const topY = -h * 0.63;
  const botY = spec.floating ? -8 : -5;
  const tw = spec.outfit === 'smith' || spec.outfit === 'armor' ? 13 : 11.5;

  const traceBody = (): void => {
    ctx.beginPath();
    ctx.moveTo(-tw, topY);
    ctx.lineTo(tw, topY);
    ctx.lineTo(tw + 4.5, botY);
    ctx.quadraticCurveTo(0, botY + 3.5, -(tw + 4.5), botY);
    ctx.closePath();
  };
  ctx.fillStyle = spec.cloak;
  traceBody();
  ctx.fill();
  ctx.fillStyle = spec.cloakShade;
  ctx.beginPath();
  ctx.moveTo(-tw, topY);
  ctx.lineTo(-2, topY);
  ctx.lineTo(-4, botY + 2);
  ctx.lineTo(-(tw + 4.5), botY);
  ctx.closePath();
  ctx.fill();
  traceBody();
  strokeCelContour(ctx, 2.5);

  if (spec.outfit === 'apron' || spec.outfit === 'smith') {
    ctx.fillStyle = spec.accent;
    ctx.beginPath();
    ctx.roundRect(-8, topY + 4, 16, botY - topY - 5, 3);
    ctx.fill();
    strokeCelContour(ctx, 1.9);
  } else if (spec.outfit === 'parka') {
    ctx.fillStyle = spec.accent;
    ctx.beginPath();
    ctx.roundRect(-(tw + 5), botY - 5, (tw + 5) * 2, 6, 3);
    ctx.fill();
    strokeCelContour(ctx, 1.8);
  } else if (spec.outfit === 'armor') {
    ctx.fillStyle = spec.accent;
    ctx.beginPath();
    ctx.ellipse(-9, topY + 3, 7, 5, -0.3, 0, Math.PI * 2);
    ctx.ellipse(9, topY + 3, 7, 5, 0.3, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 2.0);
  }

  ctx.fillStyle = spec.accent;
  ctx.beginPath();
  ctx.roundRect(-tw - 1, topY - 2, (tw + 1) * 2, 7.5, 3);
  ctx.fill();
  strokeCelContour(ctx, 1.9);

  const beltY = topY + (botY - topY) * 0.5;
  ctx.fillStyle = '#4A3628';
  ctx.fillRect(-(tw + 1.5), beltY, (tw + 1.5) * 2, 4.5);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-(tw + 1.5), beltY, (tw + 1.5) * 2, 4.5);
  ctx.fillStyle = '#D4B059';
  ctx.fillRect(0.5, beltY - 0.8, 5.5, 6);
  ctx.strokeRect(0.5, beltY - 0.8, 5.5, 6);

  if (npcId === 'npc_harbor_brine') {
    drawCelRivetRow(ctx, 4, topY + 9, 4, beltY - 2, 2, 1.4, '#E3C376');
  }
}

function drawNpcHeadAndHat(
  ctx: CanvasRenderingContext2D,
  spec: NpcVisualSpec,
  headY: number,
): void {
  ctx.fillStyle = spec.skin;
  ctx.beginPath();
  ctx.arc(0, headY, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(130, 74, 42, 0.22)';
  ctx.beginPath();
  ctx.arc(-2.5, headY + 1, 9.5, Math.PI * 0.55, Math.PI * 1.48);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, headY, 11.5, 0, Math.PI * 2);
  strokeCelContour(ctx, 2.4);

  const eyeY = headY - 0.5;
  for (const ex of [2.4, 7.6]) {
    if (spec.headgear === 'captain_cap' && ex < 5) {
      ctx.fillStyle = CEL_INK;
      ctx.beginPath();
      ctx.arc(ex, eyeY, 2.8, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, 2.4, 2.9, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 1.3);
    ctx.fillStyle = CEL_INK;
    ctx.beginPath();
    ctx.arc(ex + 0.6, eyeY, 1.45, 0, Math.PI * 2);
    ctx.fill();
    drawCelSpecularDot(ctx, ex + 0.1, eyeY - 1, 0.85, 0.7);
  }
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0.4, eyeY - 4.2);
  ctx.lineTo(4.2, eyeY - 4.8);
  ctx.moveTo(5.8, eyeY - 4.8);
  ctx.lineTo(9.4, eyeY - 4.1);
  ctx.stroke();

  if (
    spec.headgear === 'scholar' ||
    spec.headgear === 'goggles' ||
    spec.headgear === 'captain_cap'
  ) {
    ctx.fillStyle = spec.hair;
    ctx.beginPath();
    ctx.moveTo(-4, headY + 4);
    ctx.quadraticCurveTo(3, headY + 15, 10, headY + 5);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 1.8);
  } else {
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(5, headY + 4, 2.6, 0.15, Math.PI * 0.85);
    ctx.stroke();
  }

  if (spec.headgear === 'explorer_hat') {
    ctx.fillStyle = '#6E4B2E';
    ctx.beginPath();
    ctx.ellipse(0, headY - 8, 16, 4.2, -0.08, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 2.0);
    ctx.beginPath();
    ctx.moveTo(-9, headY - 9);
    ctx.lineTo(-4, headY - 21);
    ctx.lineTo(8, headY - 19);
    ctx.lineTo(10, headY - 9);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 2.0);
    ctx.fillStyle = '#D95B5B';
    ctx.beginPath();
    ctx.ellipse(-9, headY - 15, 5, 2.4, -0.5, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 1.4);
  } else if (spec.headgear === 'pointed_hood' || spec.headgear === 'veil') {
    ctx.fillStyle = spec.cloak;
    ctx.beginPath();
    ctx.moveTo(-12, headY + 4);
    ctx.quadraticCurveTo(-15, headY - 15, 1, headY - 17);
    ctx.lineTo(11, headY - 8);
    ctx.lineTo(4, headY - 8);
    ctx.quadraticCurveTo(-5, headY - 7, -6, headY + 4);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 2.2);
  } else if (spec.headgear === 'turban') {
    ctx.fillStyle = spec.accent;
    ctx.beginPath();
    ctx.ellipse(0, headY - 9, 13, 8, -0.1, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 2.1);
    ctx.fillStyle = '#E6B84C';
    ctx.beginPath();
    ctx.arc(4, headY - 10, 2.6, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 1.3);
  } else if (spec.headgear === 'captain_cap' || spec.headgear === 'cap') {
    ctx.fillStyle = spec.cloakShade;
    ctx.beginPath();
    ctx.arc(0, headY - 6, 11.5, Math.PI, 0);
    ctx.lineTo(15, headY - 5);
    ctx.lineTo(11, headY - 3);
    ctx.lineTo(-11, headY - 5);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 2.0);
  } else if (spec.headgear === 'bonnet' || spec.headgear === 'fur_hood') {
    ctx.fillStyle = spec.accent;
    ctx.beginPath();
    ctx.arc(-1, headY - 3, 13, Math.PI * 0.72, Math.PI * 1.98);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 2.1);
  } else {
    ctx.fillStyle = spec.hair;
    ctx.beginPath();
    ctx.arc(-1, headY - 3, 11.8, Math.PI * 0.78, Math.PI * 2.04);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 2.0);
    if (spec.headgear === 'goggles') {
      ctx.fillStyle = '#C99B48';
      ctx.beginPath();
      ctx.arc(0, headY - 10, 3.6, 0, Math.PI * 2);
      ctx.arc(7, headY - 10, 3.6, 0, Math.PI * 2);
      ctx.fill();
      strokeCelContour(ctx, 1.5);
    } else if (spec.headgear === 'headband') {
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(-11, headY - 9, 22, 3.5);
      ctx.strokeRect(-11, headY - 9, 22, 3.5);
    } else if (spec.headgear === 'hairpin') {
      ctx.fillStyle = '#F5D68A';
      ctx.beginPath();
      ctx.arc(-6, headY - 9, 3.2, 0, Math.PI * 2);
      ctx.fill();
      strokeCelContour(ctx, 1.4);
    }
  }
}

export function drawTownNpcRig(
  ctx: CanvasRenderingContext2D,
  npcId: AllTownNpcId,
  x: number,
  y: number,
  facing: 1 | -1,
  time: number,
): void {
  const spec = NPC_VISUALS[npcId];
  const h = spec.height;
  const hover = spec.floating
    ? -5 + Math.sin(time * 4.5) * 3
    : Math.sin(time * 3.5 + x * 0.02) * 1.5;

  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = CEL_GROUND_SHADOW;
  ctx.beginPath();
  ctx.ellipse(0, 2, 17, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, hover);
  ctx.scale(facing, 1);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  drawNpcBoots(ctx, npcId, spec);
  drawNpcOutfitBody(ctx, npcId, spec, h);
  drawNpcHeadAndHat(ctx, spec, -h * 0.8);
  drawNpcSignatureProp(ctx, npcId, h, time);
  ctx.restore();
}
