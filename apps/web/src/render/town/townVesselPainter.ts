import type { WalkableTownStageDef } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import { CEL_GROUND_SHADOW, drawCelSpecularDot } from '../mascot/celArtStyle.js';
import {
  drawCelHighlightRim,
  drawCelInkHatching,
  drawCelMetalBevel,
  drawCelRivetRow,
  drawCelWoodGrain,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import type { TownPalette } from './townArchitectureDetails.js';
import { drawBracketLantern } from './townStreetDetails.js';

/**
 * Draws the Wayfarer Guild frontier caravan / airship skiff docked at `town.caravanDockX`
 * using curved timber hull planks, brass rivets, strapped cargo, pleated canopy, and wheels/vents.
 */
export function drawWayfarerVessel(
  ctx: CanvasRenderingContext2D,
  town: WalkableTownStageDef,
  pal: TownPalette,
): void {
  const x = town.caravanDockX;
  const y = town.groundY - 4;
  const isAirSkiff =
    town.townId === 'town_starlight_cloister' ||
    town.townId === 'town_brass_anchorage' ||
    town.townId === 'town_frosthearth';

  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.fillStyle = CEL_GROUND_SHADOW;
  ctx.beginPath();
  ctx.ellipse(0, 4, 86, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rear strapped supply trunk
  ctx.fillStyle = '#75593F';
  ctx.beginPath();
  ctx.roundRect(-84, -42, 26, 22, 3);
  ctx.fill();
  drawCelWoodGrain(ctx, -82, -40, 22, 18, 2);
  strokeCelContour(ctx, 2.2);
  ctx.fillStyle = '#B89552';
  ctx.fillRect(-74, -42, 5, 22);
  ctx.strokeRect(-74, -42, 5, 22);

  // Pleated fabric frontier canopy supported by timber ribs
  const traceCanopy = (): void => {
    ctx.beginPath();
    ctx.moveTo(-64, -52);
    ctx.quadraticCurveTo(-56, -98, 0, -100);
    ctx.quadraticCurveTo(56, -98, 64, -52);
    ctx.closePath();
  };
  ctx.fillStyle = pal.canopyColor;
  traceCanopy();
  ctx.fill();
  ctx.fillStyle = 'rgba(24, 20, 18, 0.22)';
  ctx.beginPath();
  ctx.moveTo(10, -99);
  ctx.quadraticCurveTo(56, -96, 64, -52);
  ctx.lineTo(14, -52);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(24, 20, 18, 0.36)';
  ctx.lineWidth = 1.6;
  for (const px of [-36, -12, 12, 36]) {
    ctx.beginPath();
    ctx.moveTo(px * 0.72, -96);
    ctx.quadraticCurveTo(px * 1.05, -74, px, -52);
    ctx.stroke();
  }
  drawCelHighlightRim(ctx, -42, -92, 48, 4, 2, 'rgba(255, 250, 235, 0.34)');
  traceCanopy();
  strokeCelContour(ctx, 2.6);

  ctx.fillStyle = '#D9CBB2';
  for (let vx = -60; vx < 60; vx += 15) {
    ctx.beginPath();
    ctx.arc(vx + 7.5, -52, 7.5, 0, Math.PI);
    ctx.fill();
    strokeCelContour(ctx, 1.8);
  }

  // Curved timber boat/caravan hull with riveted brass gunwale & portholes
  const traceHull = (): void => {
    ctx.beginPath();
    ctx.moveTo(-76, -52);
    ctx.lineTo(74, -52);
    ctx.quadraticCurveTo(92, -48, 86, -24);
    ctx.quadraticCurveTo(72, -8, 48, -8);
    ctx.lineTo(-56, -8);
    ctx.quadraticCurveTo(-76, -12, -76, -34);
    ctx.closePath();
  };
  ctx.fillStyle = pal.vesselColor;
  traceHull();
  ctx.fill();
  ctx.fillStyle = 'rgba(24, 20, 18, 0.24)';
  ctx.beginPath();
  ctx.moveTo(-74, -26);
  ctx.lineTo(84, -26);
  ctx.quadraticCurveTo(72, -8, 48, -8);
  ctx.lineTo(-56, -8);
  ctx.closePath();
  ctx.fill();
  drawCelWoodGrain(ctx, -68, -48, 136, 20, 3, true);
  drawCelInkHatching(ctx, 22, -25, 52, 15, 6, 0.75, 'rgba(24, 20, 18, 0.26)');

  ctx.fillStyle = '#9C7D46';
  ctx.fillRect(-75, -52, 150, 8);
  drawCelMetalBevel(ctx, -75, -52, 150, 8, '#E3CA8B', '#544120', 1.8);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.8;
  ctx.strokeRect(-75, -52, 150, 8);
  drawCelRivetRow(ctx, -64, -48, 64, -48, 7, 1.6, '#D9BC7A');

  for (const px of [-34, 4, 42]) {
    ctx.fillStyle = '#F5D68A';
    ctx.beginPath();
    ctx.arc(px, -31, 7, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 2.0);
    drawCelSpecularDot(ctx, px - 2, -33, 2.2, 1.4);
  }
  traceHull();
  strokeCelContour(ctx, 2.8);

  if (isAirSkiff) {
    for (const vx of [-40, 32]) {
      ctx.fillStyle = '#736552';
      ctx.beginPath();
      ctx.roundRect(vx - 16, -12, 32, 14, 5);
      ctx.fill();
      drawCelMetalBevel(ctx, vx - 16, -12, 32, 14, '#C8B48A', '#3B3228', 2);
      strokeCelContour(ctx, 2.2);
      ctx.fillStyle = '#F5D68A';
      ctx.fillRect(vx - 10, -7, 20, 4);
    }
  } else {
    for (const wx of [-44, 40]) {
      ctx.fillStyle = '#4A3A2C';
      ctx.beginPath();
      ctx.arc(wx, -4, 15, 0, Math.PI * 2);
      ctx.fill();
      strokeCelContour(ctx, 2.4);
      ctx.fillStyle = '#8C6B4A';
      ctx.beginPath();
      ctx.arc(wx, -4, 10.5, 0, Math.PI * 2);
      ctx.fill();
      strokeCelContour(ctx, 1.6);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.6;
      for (let s = 0; s < 6; s++) {
        const a = (s / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(wx, -4);
        ctx.lineTo(wx + Math.cos(a) * 10.5, -4 + Math.sin(a) * 10.5);
        ctx.stroke();
      }
      ctx.fillStyle = '#B89552';
      ctx.beginPath();
      ctx.arc(wx, -4, 3.6, 0, Math.PI * 2);
      ctx.fill();
      strokeCelContour(ctx, 1.4);
    }
  }

  drawBracketLantern(ctx, 76, -44, 1, 0.28);
  ctx.restore();
}
