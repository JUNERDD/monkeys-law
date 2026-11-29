import type { TownCycleLayer, TownInteractivePropKind } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import {
  drawCelGemFacets,
  drawCelHighlightRim,
  drawCelInkHatching,
  drawCelMetalBevel,
  drawCelRivetRow,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import { fillSurfaceReflection, type SurfaceCurve } from '../props/materialReflection.js';
import {
  drawAnvilProp,
  drawCauldronProp,
  drawCurioCartProp,
  drawDummyYardProp,
} from './townPropDetails.js';
import {
  drawBountyBoardProp,
  drawInkWallProp,
  drawLanternTreeProp,
  drawWishingWellProp,
} from './townPropStructures.js';

const SEAL_BEAM_COLORS = [
  '#22C55E',
  '#38BDF8',
  '#FACC15',
  '#22D3EE',
  '#F97316',
  '#A855F7',
] as const;

const STELE_GEM_EDGE: SurfaceCurve = [-6.8, -54, -5.3, -58.6, -0.6, -60.3];
const GATE_INNER_EDGE: SurfaceCurve = [-21.4, -47, -21.6, -62.1, -6.3, -68.7];
const GATE_JAMB_EDGE: SurfaceCurve = [23.2, -45, 24, -27, 23.3, -11];

/**
 * Enforces INV-4 (Blind-Spot Dormancy): planted Sovereign Seals in `secret_alcove` stay
 * strictly dormant and non-radiating prior to `act5_convergence` (`T_apex + epsilon`).
 */
export function isTownAlcoveSealRadiating(cycleLayer: TownCycleLayer): boolean {
  return cycleLayer === 'act5_convergence';
}

function drawChronicleSteleProp(ctx: CanvasRenderingContext2D, time: number): void {
  ctx.fillStyle = '#5D636B';
  ctx.beginPath();
  ctx.roundRect(-26, -12, 52, 14, 2);
  ctx.fill();
  strokeCelContour(ctx, 2.4);

  const traceObelisk = (): void => {
    ctx.beginPath();
    ctx.moveTo(-19, -12);
    ctx.lineTo(-15, -68);
    ctx.lineTo(0, -84);
    ctx.lineTo(15, -68);
    ctx.lineTo(19, -12);
    ctx.closePath();
  };
  ctx.fillStyle = '#747C87';
  traceObelisk();
  ctx.fill();
  ctx.fillStyle = '#4F5661';
  ctx.beginPath();
  ctx.moveTo(0, -84);
  ctx.lineTo(15, -68);
  ctx.lineTo(19, -12);
  ctx.lineTo(4, -12);
  ctx.closePath();
  ctx.fill();
  drawCelInkHatching(ctx, 5, -64, 11, 46, 5.5, 0.75, 'rgba(24, 20, 18, 0.28)');
  drawCelHighlightRim(ctx, -13, -64, 3, 44, 1.5, 'rgba(255, 250, 235, 0.36)');
  traceObelisk();
  strokeCelContour(ctx, 2.6);

  ctx.strokeStyle = 'rgba(24, 20, 18, 0.44)';
  ctx.lineWidth = 1.5;
  for (const ry of [-34, -27, -20]) {
    ctx.beginPath();
    ctx.moveTo(-9, ry);
    ctx.lineTo(9, ry);
    ctx.stroke();
  }

  drawCelGemFacets(ctx, 0, -52, 8.5, 10, '#E6B84C', '#B88424', '#FFF3C4', 1.9);
  ctx.fillStyle = '#FFEFBD';
  fillSurfaceReflection(ctx, STELE_GEM_EDGE, 1, 1, 0.5 + Math.sin(time * 1.8) * 0.48, 2);
}

function drawRiftGateProp(
  ctx: CanvasRenderingContext2D,
  time: number,
  cycleLayer: TownCycleLayer,
): void {
  const isAct5 = cycleLayer === 'act5_convergence';
  const swell = Math.sin(time * 1.8);
  ctx.fillStyle = isAct5 ? '#65503E' : '#344F5C';
  ctx.beginPath();
  ctx.moveTo(-22, 1);
  ctx.lineTo(-22, -48);
  ctx.arc(0, -48, 22, Math.PI, 0);
  ctx.lineTo(22, 1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = isAct5 ? '#C48D48' : '#609195';
  ctx.beginPath();
  ctx.moveTo(-5, -69);
  ctx.quadraticCurveTo(12 + swell * 4, -53, -2, -36);
  ctx.quadraticCurveTo(-12 - swell * 3, -21, 6, 0);
  ctx.lineTo(-1, 0);
  ctx.quadraticCurveTo(-18 - swell * 2, -22, -7, -39);
  ctx.quadraticCurveTo(3 + swell * 3, -55, -9, -68);
  ctx.closePath();
  ctx.fill();

  const traceArch = (): void => {
    ctx.beginPath();
    ctx.arc(0, -48, 39, Math.PI, 0);
    ctx.lineTo(39, 2);
    ctx.lineTo(22, 2);
    ctx.lineTo(22, -48);
    ctx.arc(0, -48, 22, 0, Math.PI, true);
    ctx.lineTo(-22, 2);
    ctx.lineTo(-39, 2);
    ctx.closePath();
  };
  ctx.fillStyle = '#524D66';
  traceArch();
  ctx.fill();
  ctx.fillStyle = '#3B374D';
  ctx.fillRect(22, -48, 17, 50);
  drawCelInkHatching(ctx, 24, -44, 13, 42, 5.5, 0.75, 'rgba(24, 20, 18, 0.28)');
  traceArch();
  strokeCelContour(ctx, 2.8);

  ctx.fillStyle = '#B89552';
  ctx.beginPath();
  ctx.moveTo(-8, -89);
  ctx.lineTo(8, -89);
  ctx.lineTo(5, -70);
  ctx.lineTo(-5, -70);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.0);
  ctx.fillStyle = '#474359';
  ctx.fillRect(-43, -8, 24, 10);
  ctx.strokeRect(-43, -8, 24, 10);
  ctx.fillRect(19, -8, 24, 10);
  ctx.strokeRect(19, -8, 24, 10);
  ctx.fillStyle = isAct5 ? '#9A8054' : '#64807D';
  ctx.beginPath();
  ctx.moveTo(-20, -1.6);
  ctx.quadraticCurveTo(-1, -2.6, 19, -0.9);
  ctx.lineTo(19, 1);
  ctx.lineTo(-20, 1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = isAct5 ? '#F5D38C' : '#A4CDC4';
  fillSurfaceReflection(ctx, GATE_INNER_EDGE, 1, 1, 0.5 + swell * 0.44, 3.2, 0.69);
  fillSurfaceReflection(ctx, GATE_JAMB_EDGE, 1, 1, 0.5 - swell * 0.37, 2.5, 0.42);
  ctx.fillStyle = '#E0B97B';
  ctx.beginPath();
  ctx.moveTo(-6.2, -86.9);
  ctx.lineTo(-2.8, -86.9);
  ctx.lineTo(-3.9, -75.4);
  ctx.closePath();
  ctx.fill();
}

function drawSecretAlcoveProp(
  ctx: CanvasRenderingContext2D,
  time: number,
  cycleLayer: TownCycleLayer,
  plantedSealsCount: number,
): void {
  // Arched stone-and-iron vault sluice bulkhead (ZERO beam colors when dormant — INV-4!)
  ctx.fillStyle = '#57524E';
  ctx.beginPath();
  ctx.roundRect(-34, -62, 68, 64, [16, 16, 2, 2]);
  ctx.fill();
  ctx.fillStyle = '#3E3A37';
  ctx.fillRect(10, -60, 24, 62);
  ctx.beginPath();
  ctx.roundRect(-34, -62, 68, 64, [16, 16, 2, 2]);
  strokeCelContour(ctx, 2.8);

  ctx.fillStyle = '#323033';
  ctx.beginPath();
  ctx.roundRect(-27, -54, 54, 48, [10, 10, 2, 2]);
  ctx.fill();
  drawCelMetalBevel(ctx, -27, -54, 54, 8, '#6E6862', '#1C1A1C', 2);
  strokeCelContour(ctx, 2.2);
  drawCelRivetRow(ctx, -21, -50, 21, -50, 4, 1.4, '#8A847E', '#C4BEB8');

  ctx.fillStyle = '#242224';
  ctx.fillRect(-24, -12, 48, 10);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-24, -12, 48, 10);
  for (let gx = -16; gx <= 16; gx += 8) {
    ctx.beginPath();
    ctx.moveTo(gx, -12);
    ctx.lineTo(gx, -2);
    ctx.stroke();
  }

  const radiating = isTownAlcoveSealRadiating(cycleLayer);
  for (let i = 0; i < 6; i++) {
    const sx = -18 + (i % 3) * 18;
    const sy = i < 3 ? -39 : -22;
    if (radiating && i < plantedSealsCount) {
      const beamCol = SEAL_BEAM_COLORS[i]!;
      const sweep = Math.sin(time * 2.2 + i * 1.7);
      const tipX = sx * 1.55 + (i < 3 ? -5 : 5) + sweep * 1.9;
      const tipY = -147 + (i % 3) * 4 + sweep * 3;
      ctx.save();
      ctx.globalAlpha *= 0.51 + sweep * 0.09;
      ctx.fillStyle = beamCol;
      ctx.beginPath();
      ctx.moveTo(sx - 3.8, sy);
      ctx.quadraticCurveTo(sx - 3.4, -78, tipX - 1.2, -101);
      ctx.quadraticCurveTo(tipX + 2.4, -120, tipX, tipY);
      ctx.quadraticCurveTo(tipX + 5, -120, tipX + 2.5, -98);
      ctx.quadraticCurveTo(sx + 1.8, -66, sx + 3.4, sy);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  for (let i = 0; i < 6; i++) {
    const sx = -18 + (i % 3) * 18;
    const sy = i < 3 ? -39 : -22;
    ctx.fillStyle =
      i < plantedSealsCount ? (radiating ? SEAL_BEAM_COLORS[i]! : '#4C453E') : CEL_INK;
    ctx.beginPath();
    ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 1.8);
  }
}

export function drawTownPropShape(
  ctx: CanvasRenderingContext2D,
  kind: TownInteractivePropKind,
  time: number,
  cycleLayer: TownCycleLayer,
  plantedSealsCount: number,
): void {
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (kind) {
    case 'anvil':
      drawAnvilProp(ctx, time);
      break;
    case 'cauldron':
      drawCauldronProp(ctx, time);
      break;
    case 'lantern_tree':
      drawLanternTreeProp(ctx, time);
      break;
    case 'bounty_board':
      drawBountyBoardProp(ctx);
      break;
    case 'dummy_yard':
      drawDummyYardProp(ctx, time);
      break;
    case 'ink_wall':
      drawInkWallProp(ctx);
      break;
    case 'curio_cart':
      drawCurioCartProp(ctx);
      break;
    case 'wishing_well':
      drawWishingWellProp(ctx, time);
      break;
    case 'chronicle_stele':
      drawChronicleSteleProp(ctx, time);
      break;
    case 'rift_gate':
      drawRiftGateProp(ctx, time, cycleLayer);
      break;
    case 'secret_alcove':
      drawSecretAlcoveProp(ctx, time, cycleLayer, plantedSealsCount);
      break;
  }
}
