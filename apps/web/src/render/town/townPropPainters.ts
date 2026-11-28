import type { TownCycleLayer, TownInteractivePropKind } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';

const SEAL_BEAM_COLORS = [
  '#22C55E',
  '#38BDF8',
  '#FACC15',
  '#22D3EE',
  '#F97316',
  '#A855F7',
] as const;

/**
 * Enforces INV-4 (Blind-Spot Dormancy): planted Sovereign Seals in `secret_alcove` stay
 * strictly dormant and non-radiating prior to `act5_convergence` (`T_apex + epsilon`).
 */
export function isTownAlcoveSealRadiating(cycleLayer: TownCycleLayer): boolean {
  return cycleLayer === 'act5_convergence';
}

export function drawTownPropShape(
  ctx: CanvasRenderingContext2D,
  kind: TownInteractivePropKind,
  time: number,
  cycleLayer: TownCycleLayer,
  plantedSealsCount: number,
): void {
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (kind) {
    case 'anvil':
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-18, -14, 36, 16);
      ctx.strokeRect(-18, -14, 36, 16);
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(-26, -28);
      ctx.lineTo(20, -28);
      ctx.lineTo(34, -22);
      ctx.lineTo(14, -14);
      ctx.lineTo(-20, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F97316';
      ctx.fillRect(-8, -34, 18, 6);
      ctx.strokeRect(-8, -34, 18, 6);
      break;

    case 'cauldron':
      ctx.fillStyle = '#27272A';
      ctx.beginPath();
      ctx.arc(0, -16, 22, 0, Math.PI);
      ctx.lineTo(-22, -26);
      ctx.lineTo(22, -26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.ellipse(0, -26, 18, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#FFFDF5';
      ctx.lineWidth = 2.2;
      for (let i = -1; i <= 1; i++) {
        const rise = (time * 18 + (i + 1) * 9) % 24;
        ctx.beginPath();
        ctx.arc(i * 9, -34 - rise, 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;

    case 'lantern_tree':
      ctx.fillStyle = '#5C3A21';
      ctx.fillRect(-8, -68, 16, 68);
      ctx.strokeRect(-8, -68, 16, 68);
      ctx.fillStyle = '#15803D';
      ctx.beginPath();
      ctx.arc(0, -78, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (const lx of [-20, 0, 20]) {
        const sway = Math.sin(time * 4 + lx) * 2.5;
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.roundRect(lx - 5 + sway, -62, 10, 14, 3);
        ctx.fill();
        ctx.stroke();
      }
      break;

    case 'bounty_board':
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-28, -58, 56, 40);
      ctx.strokeRect(-28, -58, 56, 40);
      ctx.fillRect(-22, -18, 8, 20);
      ctx.strokeRect(-22, -18, 8, 20);
      ctx.fillRect(14, -18, 8, 20);
      ctx.strokeRect(14, -18, 8, 20);
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(-20, -52, 16, 20);
      ctx.strokeRect(-20, -52, 16, 20);
      ctx.fillRect(4, -50, 16, 22);
      ctx.strokeRect(4, -50, 16, 22);
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.arc(-12, -48, 3.5, 0, Math.PI * 2);
      ctx.arc(12, -46, 3.5, 0, Math.PI * 2);
      ctx.fill();
      break;

    case 'dummy_yard':
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-5, -48, 10, 50);
      ctx.strokeRect(-5, -48, 10, 50);
      ctx.fillRect(-22, -38, 44, 8);
      ctx.strokeRect(-22, -38, 44, 8);
      ctx.fillStyle = '#D97706';
      ctx.beginPath();
      ctx.arc(0, -54, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;

    case 'ink_wall':
      ctx.fillStyle = '#334155';
      ctx.fillRect(-32, -62, 64, 62);
      ctx.strokeRect(-32, -62, 64, 62);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.6;
      for (let gx = -22; gx <= 22; gx += 14) {
        ctx.beginPath();
        ctx.moveTo(gx, -54);
        ctx.lineTo(gx, -8);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-26, -32);
      ctx.lineTo(26, -32);
      ctx.stroke();
      break;

    case 'curio_cart':
      ctx.fillStyle = '#06B6D4';
      ctx.beginPath();
      ctx.roundRect(-34, -44, 68, 34, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(-38, -44);
      ctx.lineTo(38, -44);
      ctx.lineTo(30, -58);
      ctx.lineTo(-30, -58);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5C3A21';
      ctx.beginPath();
      ctx.arc(-20, -4, 10, 0, Math.PI * 2);
      ctx.arc(20, -4, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;

    case 'wishing_well':
      ctx.fillStyle = '#64748B';
      ctx.beginPath();
      ctx.roundRect(-24, -24, 48, 26, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-20, -56, 6, 34);
      ctx.fillRect(14, -56, 6, 34);
      ctx.beginPath();
      ctx.moveTo(-28, -54);
      ctx.lineTo(0, -72);
      ctx.lineTo(28, -54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;

    case 'chronicle_stele':
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(-20, 0);
      ctx.lineTo(-16, -68);
      ctx.lineTo(0, -82);
      ctx.lineTo(16, -68);
      ctx.lineTo(20, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(0, -46, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;

    case 'rift_gate':
      ctx.fillStyle = '#312E81';
      ctx.beginPath();
      ctx.arc(0, -44, 38, Math.PI, 0);
      ctx.lineTo(38, 0);
      ctx.lineTo(22, 0);
      ctx.lineTo(22, -44);
      ctx.arc(0, -44, 22, 0, Math.PI, true);
      ctx.lineTo(-22, 0);
      ctx.lineTo(-38, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = cycleLayer === 'act5_convergence' ? '#FACC15' : '#38BDF8';
      ctx.globalAlpha = 0.72 + Math.sin(time * 5) * 0.16;
      ctx.beginPath();
      ctx.ellipse(0, -34, 18, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      break;

    case 'secret_alcove': {
      ctx.fillStyle = '#27272A';
      ctx.beginPath();
      ctx.roundRect(-30, -56, 60, 56, 10);
      ctx.fill();
      ctx.stroke();
      const radiating = isTownAlcoveSealRadiating(cycleLayer);
      for (let i = 0; i < 6; i++) {
        const sx = -20 + (i % 3) * 20;
        const sy = i < 3 ? -38 : -18;
        const planted = i < plantedSealsCount;
        if (radiating && planted) {
          const beamCol = SEAL_BEAM_COLORS[i] ?? '#FACC15';
          ctx.save();
          ctx.globalAlpha = 0.45 + Math.sin(time * 8 + i) * 0.2;
          ctx.fillStyle = beamCol;
          ctx.fillRect(sx - 4, -148, 8, 110);
          ctx.restore();
          ctx.fillStyle = beamCol;
        } else {
          // STRICT INV-4: prior to act5_convergence, planted seals stay strictly dormant/non-radiating!
          ctx.fillStyle = planted ? '#3F3A36' : '#181412';
        }
        ctx.beginPath();
        ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
  }
}
