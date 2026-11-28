import type { AllTownNpcId } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import { drawCelSpecularDot } from '../mascot/celArtStyle.js';
import {
  drawCelGripWrap,
  drawCelMetalBevel,
  drawCelRivetRow,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';

/**
 * Draws each of the 12 Town NPCs' crafted signature held tool, shoulder companion, or pack
 * with hand-inked 2D cel-vector contours, metallic bevels, and subtle idle motion.
 */
export function drawNpcSignatureProp(
  ctx: CanvasRenderingContext2D,
  npcId: AllTownNpcId,
  h: number,
  time: number,
): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (npcId) {
    case 'elder_rowan': {
      // Strapped twin bronze scroll tubes on back
      for (const ox of [-18, -11]) {
        ctx.fillStyle = '#9A6838';
        ctx.beginPath();
        ctx.roundRect(ox, -h * 0.66, 7.5, 24, 2);
        ctx.fill();
        strokeCelContour(ctx, 2.0);
        ctx.fillStyle = '#F5EDE0';
        ctx.beginPath();
        ctx.ellipse(ox + 3.75, -h * 0.67, 3.6, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        strokeCelContour(ctx, 1.4);
      }
      // Hovering golden Counter-Quill
      const bob = Math.sin(time * 4) * 2.5;
      ctx.fillStyle = '#E5B94C';
      ctx.beginPath();
      ctx.moveTo(13, -h * 0.5 + bob);
      ctx.quadraticCurveTo(24, -h * 0.72 + bob, 22, -h * 0.86 + bob);
      ctx.quadraticCurveTo(15, -h * 0.7 + bob, 11, -h * 0.52 + bob);
      ctx.closePath();
      ctx.fill();
      strokeCelContour(ctx, 2.0);
      drawCelSpecularDot(ctx, 18, -h * 0.72 + bob, 2.0, 1.1);
      break;
    }

    case 'warden_kael': {
      // Crafted oak-and-steel frontier halberd
      ctx.fillStyle = '#6E4A2E';
      ctx.fillRect(11, -h * 1.05, 4.5, h * 1.04);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.0;
      ctx.strokeRect(11, -h * 1.05, 4.5, h * 1.04);
      drawCelGripWrap(ctx, 10.8, -h * 0.42, 5, 12, 3, '#4A311E', '#8C6239');
      // Steel axe crescent & spear point
      ctx.fillStyle = '#94A3B8';
      ctx.beginPath();
      ctx.moveTo(13.2, -h * 1.24);
      ctx.lineTo(17.5, -h * 1.05);
      ctx.lineTo(24, -h * 0.96);
      ctx.quadraticCurveTo(22, -h * 0.8, 15.5, -h * 0.78);
      ctx.lineTo(11, -h * 0.88);
      ctx.lineTo(9.5, -h * 1.05);
      ctx.closePath();
      ctx.fill();
      strokeCelContour(ctx, 2.1);
      ctx.fillStyle = '#B84343';
      ctx.beginPath();
      ctx.moveTo(11, -h * 0.8);
      ctx.lineTo(6, -h * 0.68);
      ctx.lineTo(12, -h * 0.72);
      ctx.closePath();
      ctx.fill();
      strokeCelContour(ctx, 1.5);
      break;
    }

    case 'innkeeper_mira': {
      const stir = Math.sin(time * 5.5) * 2.6;
      ctx.fillStyle = '#8C5A32';
      ctx.fillRect(11, -h * 0.78 + stir, 4.2, 34);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.0;
      ctx.strokeRect(11, -h * 0.78 + stir, 4.2, 34);
      // Hammered copper ladle bowl
      ctx.fillStyle = '#D97B3A';
      ctx.beginPath();
      ctx.arc(13, -h * 0.79 + stir, 8.5, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      strokeCelContour(ctx, 2.1);
      drawCelSpecularDot(ctx, 10, -h * 0.75 + stir, 2.0, 1.2);
      break;
    }

    case 'smith_gorim': {
      const hit = Math.sin(time * 8.5) * 0.45;
      ctx.save();
      ctx.translate(11, -h * 0.48);
      ctx.rotate(hit);
      ctx.fillStyle = '#754C2E';
      ctx.fillRect(-2.2, -22, 4.8, 24);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.0;
      ctx.strokeRect(-2.2, -22, 4.8, 24);
      ctx.fillStyle = '#64707D';
      ctx.beginPath();
      ctx.roundRect(-11, -30, 22, 11, 2);
      ctx.fill();
      drawCelMetalBevel(ctx, -11, -30, 22, 11, '#CBD5E1', '#333A42', 2);
      strokeCelContour(ctx, 2.2);
      ctx.restore();
      break;
    }

    case 'mystic_lyra': {
      // Brass lantern staff + two orbiting mini star-lanterns
      ctx.fillStyle = '#8A6B3F';
      ctx.fillRect(11, -h * 1.02, 4, h * 0.94);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.0;
      ctx.strokeRect(11, -h * 1.02, 4, h * 0.94);
      ctx.fillStyle = '#F5D68A';
      ctx.beginPath();
      ctx.roundRect(8, -h * 1.15, 10, 13, 3);
      ctx.fill();
      strokeCelContour(ctx, 2.0);
      for (const side of [-1, 1] as const) {
        const ly = -h - 10 + Math.sin(time * 4 + side) * 3;
        ctx.fillStyle = '#FDE68A';
        ctx.beginPath();
        ctx.arc(side * 15, ly, 4.5, 0, Math.PI * 2);
        ctx.fill();
        strokeCelContour(ctx, 1.8);
      }
      break;
    }

    case 'peddler_pip': {
      const bob = Math.sin(time * 5) * 1.4;
      // Multi-tier strapped merchant pack + rolled bedroll + dangling flask
      ctx.fillStyle = '#8C5B34';
      ctx.beginPath();
      ctx.roundRect(-27, -h * 1.08 + bob, 20, 32, 4);
      ctx.fill();
      strokeCelContour(ctx, 2.2);
      ctx.fillStyle = '#627B65';
      ctx.beginPath();
      ctx.roundRect(-29, -h * 1.24 + bob, 22, 10, 4);
      ctx.fill();
      strokeCelContour(ctx, 2.0);
      ctx.fillStyle = '#C9A45A';
      ctx.fillRect(-27, -h * 0.8 + bob, 20, 4);
      ctx.strokeRect(-27, -h * 0.8 + bob, 20, 4);
      drawCelRivetRow(ctx, -23, -h * 0.78 + bob, -11, -h * 0.78 + bob, 3, 1.2, '#F5E4B0');
      break;
    }

    case 'npc_oakhaven_maren': {
      // Heavy bronze sluice-gate wrench
      ctx.fillStyle = '#9E7442';
      ctx.fillRect(10, -h * 0.82, 5.5, 34);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.0;
      ctx.strokeRect(10, -h * 0.82, 5.5, 34);
      ctx.fillStyle = '#B8894F';
      ctx.beginPath();
      ctx.arc(12.8, -h * 0.86, 8, Math.PI * 0.2, Math.PI * 1.8);
      ctx.lineTo(12.8, -h * 0.86);
      ctx.closePath();
      ctx.fill();
      strokeCelContour(ctx, 2.0);
      break;
    }

    case 'npc_frosthearth_tova': {
      // White mechanical courier falcon perched on shoulder
      const tilt = Math.sin(time * 3.5) * 0.1;
      ctx.save();
      ctx.translate(-12, -h * 0.72);
      ctx.rotate(tilt);
      ctx.fillStyle = '#EDF2F7';
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.5, 5.8, -0.25, 0, Math.PI * 2);
      ctx.fill();
      strokeCelContour(ctx, 2.0);
      ctx.fillStyle = '#D99B38';
      ctx.beginPath();
      ctx.moveTo(7, -2);
      ctx.lineTo(12, 0);
      ctx.lineTo(7, 2);
      ctx.closePath();
      ctx.fill();
      strokeCelContour(ctx, 1.4);
      ctx.fillStyle = CEL_INK;
      ctx.beginPath();
      ctx.arc(4.5, -1.5, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'npc_sunspire_nadir': {
      // Glassblower blowpipe + glowing amber sand-prism
      ctx.fillStyle = '#5E6670';
      ctx.fillRect(9, -h * 0.56, 20, 4);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(9, -h * 0.56, 20, 4);
      ctx.fillStyle = '#E89B3C';
      ctx.beginPath();
      ctx.arc(31, -h * 0.54, 6.5, 0, Math.PI * 2);
      ctx.fill();
      strokeCelContour(ctx, 2.0);
      drawCelSpecularDot(ctx, 29, -h * 0.56, 2.2, 1.4);
      break;
    }

    case 'npc_undercity_bit': {
      // Clutched warm octagonal brass lantern + soft floating ledger spark
      ctx.fillStyle = '#9C7B46';
      ctx.fillRect(7, -h * 0.54, 12, 4);
      ctx.strokeRect(7, -h * 0.54, 12, 4);
      ctx.fillStyle = '#F5D68A';
      ctx.beginPath();
      ctx.roundRect(8, -h * 0.5, 10, 14, 2.5);
      ctx.fill();
      strokeCelContour(ctx, 2.0);
      drawCelSpecularDot(ctx, 11.5, -h * 0.45, 2.0, 1.3);
      ctx.fillStyle = '#7DD3FC';
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.arc(16, -h * 0.72 + Math.sin(time * 6) * 2.5, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }

    case 'npc_harbor_brine': {
      // Brass spyglass held at hand + coiled dock rope
      ctx.fillStyle = '#B89552';
      ctx.beginPath();
      ctx.roundRect(9, -h * 0.56, 16, 6, 2);
      ctx.fill();
      strokeCelContour(ctx, 2.0);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(23, -h * 0.55, 3, 4);
      ctx.strokeStyle = '#B89B72';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(-11, -h * 0.36, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'npc_cloister_vesper': {
      // Giant starlight calligraphy brush slung across shoulder
      ctx.save();
      ctx.translate(12, -h * 0.58);
      ctx.rotate(0.18);
      ctx.fillStyle = '#524973';
      ctx.fillRect(-2.5, -26, 5, 48);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.0;
      ctx.strokeRect(-2.5, -26, 5, 48);
      drawCelGripWrap(ctx, -2.5, -4, 5, 12, 3, '#3B3457', '#C9A75C');
      ctx.fillStyle = '#F5E4B0';
      ctx.beginPath();
      ctx.moveTo(-4, -26);
      ctx.quadraticCurveTo(-7, -36, 0, -44);
      ctx.quadraticCurveTo(7, -36, 4, -26);
      ctx.closePath();
      ctx.fill();
      strokeCelContour(ctx, 2.1);
      ctx.restore();
      break;
    }
  }
}
