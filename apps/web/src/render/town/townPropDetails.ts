import { CEL_INK } from '../arenaTheme.js';
import { drawCelSpecularDot } from '../mascot/celArtStyle.js';
import {
  drawCelGripWrap,
  drawCelHighlightRim,
  drawCelInkHatching,
  drawCelLiquidBottle,
  drawCelMetalBevel,
  drawCelRivetRow,
  drawCelWoodGrain,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';

export function drawAnvilProp(ctx: CanvasRenderingContext2D, time: number): void {
  // Banded oak stump pedestal
  ctx.fillStyle = '#8A5B36';
  ctx.beginPath();
  ctx.roundRect(-20, -18, 40, 20, 3);
  ctx.fill();
  ctx.fillStyle = '#633F23';
  ctx.fillRect(2, -18, 18, 20);
  drawCelWoodGrain(ctx, -18, -16, 36, 16, 3);
  strokeCelContour(ctx, 2.6);

  // Iron stump hoop + rivets
  ctx.fillStyle = '#525763';
  ctx.fillRect(-21, -11, 42, 6);
  drawCelMetalBevel(ctx, -21, -11, 42, 6, '#94A3B8', '#262930', 1.5);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.8;
  ctx.strokeRect(-21, -11, 42, 6);
  drawCelRivetRow(ctx, -14, -8, 14, -8, 3, 1.4, '#CBD5E1');

  // Forged steel anvil body with tapered horn & 2-tone cel bevel
  const traceAnvil = (): void => {
    ctx.beginPath();
    ctx.moveTo(-26, -34);
    ctx.lineTo(18, -34);
    ctx.lineTo(35, -28);
    ctx.lineTo(18, -22);
    ctx.lineTo(14, -18);
    ctx.lineTo(-16, -18);
    ctx.lineTo(-20, -24);
    ctx.lineTo(-26, -24);
    ctx.closePath();
  };
  ctx.fillStyle = '#64707D';
  traceAnvil();
  ctx.fill();
  ctx.fillStyle = '#434C57';
  ctx.beginPath();
  ctx.moveTo(-16, -25);
  ctx.lineTo(28, -26);
  ctx.lineTo(14, -18);
  ctx.lineTo(-16, -18);
  ctx.closePath();
  ctx.fill();
  drawCelHighlightRim(ctx, -23, -33, 38, 3, 1, 'rgba(255, 253, 245, 0.55)');
  drawCelInkHatching(ctx, -14, -24, 24, 6, 4.5, 0.8, 'rgba(24, 20, 18, 0.3)');
  traceAnvil();
  strokeCelContour(ctx, 2.6);

  // A hot shoulder and a lifting flake of scale mark the working end of the ingot.
  ctx.fillStyle = '#CE8050';
  ctx.beginPath();
  ctx.roundRect(-10, -40, 20, 6.5, 2);
  ctx.fill();
  strokeCelContour(ctx, 2.0);
  const heat = 0.5 + Math.sin(time * 2.9) * 0.5;
  ctx.fillStyle = '#FFE1A1';
  ctx.beginPath();
  ctx.moveTo(-8, -38.6);
  ctx.lineTo(2 + heat * 4, -38.4);
  ctx.quadraticCurveTo(-1, -37.1, -8, -36.5);
  ctx.closePath();
  ctx.fill();
  const drift = (time * 0.8) % 1;
  if (drift < 0.68) {
    const x = -6 + drift * 8;
    const y = -39 - drift * (28 - 19 * drift);
    ctx.save();
    ctx.globalAlpha *= 1 - drift / 0.68;
    ctx.fillStyle = '#DC9961';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 0.8, y - 2, x + 2.5, y - 3.1);
    ctx.lineTo(x + 1.4, y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

export function drawCauldronProp(ctx: CanvasRenderingContext2D, time: number): void {
  // Cobble fire ring & warm flame tongues beneath cauldron
  ctx.fillStyle = '#5E5B57';
  for (const sx of [-18, -6, 6, 18]) {
    ctx.beginPath();
    ctx.ellipse(sx, 0, 7, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 1.8);
  }
  const flicker = Math.sin(time * 11) * 1.8;
  ctx.fillStyle = '#EA580C';
  ctx.beginPath();
  ctx.moveTo(-10, -2);
  ctx.quadraticCurveTo(-4, -14 - flicker, 0, -6);
  ctx.quadraticCurveTo(5, -16 + flicker, 10, -2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FDE047';
  ctx.beginPath();
  ctx.arc(0, -5, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // Cast-iron curved belly + tripod feet + lift handles
  ctx.fillStyle = '#383A42';
  ctx.beginPath();
  ctx.arc(0, -18, 22, -0.15, Math.PI + 0.15);
  ctx.lineTo(-23, -30);
  ctx.lineTo(23, -30);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#24252B';
  ctx.beginPath();
  ctx.arc(4, -17, 19, 0.1, Math.PI * 0.72);
  ctx.lineTo(22, -30);
  ctx.lineTo(6, -30);
  ctx.closePath();
  ctx.fill();
  drawCelInkHatching(ctx, 4, -27, 15, 18, 5, 0.75, 'rgba(24, 20, 18, 0.36)');
  drawCelSpecularDot(ctx, -11, -18, 3.2, 6, 0.25);
  ctx.beginPath();
  ctx.arc(0, -18, 22, -0.15, Math.PI + 0.15);
  ctx.lineTo(-23, -30);
  ctx.lineTo(23, -30);
  ctx.closePath();
  strokeCelContour(ctx, 2.8);

  // Side iron rings & flared rim lip
  for (const sx of [-24, 24]) {
    ctx.beginPath();
    ctx.arc(sx, -22, 4.5, 0, Math.PI * 2);
    strokeCelContour(ctx, 2.2);
  }
  ctx.fillStyle = '#4B4E59';
  ctx.beginPath();
  ctx.roundRect(-25, -34, 50, 6, 3);
  ctx.fill();
  strokeCelContour(ctx, 2.2);

  // Bubbling hearty golden-amber stew + wooden ladle handle
  ctx.fillStyle = '#D97736';
  ctx.beginPath();
  ctx.ellipse(0, -31, 19, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, 1.8);
  ctx.fillStyle = '#A66F3A';
  ctx.save();
  ctx.translate(10, -32);
  ctx.rotate(0.42);
  ctx.fillRect(-2.5, -16, 5, 18);
  ctx.strokeRect(-2.5, -16, 5, 18);
  ctx.restore();

  // Steam peels from the broth in short curling ribbons.
  ctx.strokeStyle = 'rgba(255, 248, 232, 0.78)';
  ctx.lineWidth = 2.0;
  for (let i = 0; i < 2; i++) {
    const phase = (time * 0.55 + i * 0.45) % 1;
    const x = -10 + i * 12 + Math.sin(time * 2.3 + i) * 1.6;
    const y = -32 - phase * 19;
    ctx.save();
    ctx.globalAlpha *= Math.sin(phase * Math.PI) * 0.75;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x - 4, y - 4, x + 4, y - 6, x + 1.5, y - 11);
    ctx.stroke();
    ctx.restore();
  }
}

export function drawCurioCartProp(ctx: CanvasRenderingContext2D): void {
  // Canopy corner support posts
  ctx.fillStyle = '#6E4B2E';
  for (const px of [-32, 26]) {
    ctx.fillRect(px, -60, 6, 22);
    ctx.strokeRect(px, -60, 6, 22);
  }

  // Handcrafted timber wagon bed + wood grain + brass brackets & rivets
  ctx.fillStyle = '#A67242';
  ctx.beginPath();
  ctx.roundRect(-36, -40, 72, 30, 4);
  ctx.fill();
  ctx.fillStyle = '#7D532E';
  ctx.fillRect(-35, -24, 70, 14);
  drawCelWoodGrain(ctx, -34, -38, 68, 26, 3, true);
  drawCelInkHatching(ctx, 10, -24, 24, 13, 5, 0.8, 'rgba(24, 20, 18, 0.25)');
  ctx.beginPath();
  ctx.roundRect(-36, -40, 72, 30, 4);
  strokeCelContour(ctx, 2.8);

  // Brass corner straps & rivets
  ctx.fillStyle = '#B89552';
  ctx.fillRect(-36, -40, 72, 6);
  drawCelMetalBevel(ctx, -36, -40, 72, 6, '#E8D298', '#6B5224', 1.5);
  ctx.strokeRect(-36, -40, 72, 6);
  drawCelRivetRow(ctx, -28, -37, 28, -37, 5, 1.4, '#F5E4B0');

  // Tiny displayed curio potion bottles & relic chest on counter
  drawCelLiquidBottle(ctx, -18, -46, 5.5, '#D95B5B', '#9E3434', '#F5B5B5', '#8C5225', 1.6);
  drawCelLiquidBottle(ctx, -4, -46, 5.5, '#4A9C96', '#2E6E69', '#A8DFDA', '#8C5225', 1.6);
  ctx.fillStyle = '#B89552';
  ctx.beginPath();
  ctx.roundRect(8, -50, 16, 10, 2);
  ctx.fill();
  strokeCelContour(ctx, 1.8);

  // Scalloped striped cloth awning canopy
  const stripes = ['#7D4D45', '#EDE2CA', '#4E726E', '#EDE2CA', '#7D4D45'];
  const sw = 80 / stripes.length;
  for (let i = 0; i < stripes.length; i++) {
    const sx = -40 + i * sw;
    ctx.fillStyle = stripes[i]!;
    ctx.beginPath();
    ctx.moveTo(sx + 3, -72);
    ctx.lineTo(sx + sw + 3 - (i === stripes.length - 1 ? 6 : 0), -72);
    ctx.lineTo(sx + sw, -58);
    ctx.lineTo(sx, -58);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 1.8);
    ctx.beginPath();
    ctx.arc(sx + sw * 0.5, -58, sw * 0.5, 0, Math.PI);
    ctx.fill();
    strokeCelContour(ctx, 1.6);
  }

  // Spoked wooden wagon wheels
  for (const wx of [-22, 22]) {
    ctx.fillStyle = '#4F3B2B';
    ctx.beginPath();
    ctx.arc(wx, -6, 12, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 2.4);
    ctx.fillStyle = '#9C7248';
    ctx.beginPath();
    ctx.arc(wx, -6, 8.2, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 1.5);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.5;
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(wx, -6);
      ctx.lineTo(wx + Math.cos(a) * 8.2, -6 + Math.sin(a) * 8.2);
      ctx.stroke();
    }
    ctx.fillStyle = '#C9A75C';
    ctx.beginPath();
    ctx.arc(wx, -6, 2.8, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 1.4);
  }
}

export function drawDummyYardProp(ctx: CanvasRenderingContext2D, time: number): void {
  const sway = Math.sin(time * 2.6) * 0.04;
  // Grounded pegged timber pedestal base
  ctx.fillStyle = '#6E4B2E';
  ctx.beginPath();
  ctx.roundRect(-20, -6, 40, 8, 2);
  ctx.fill();
  strokeCelContour(ctx, 2.4);

  ctx.save();
  ctx.rotate(sway);
  // Central oak post
  ctx.fillStyle = '#7D5432';
  ctx.fillRect(-5, -52, 10, 48);
  drawCelWoodGrain(ctx, -4, -50, 8, 44, 1);
  ctx.strokeRect(-5, -52, 10, 48);

  // Cross-beam arms with cord wrap + wooden training buckler
  ctx.fillStyle = '#8C5F39';
  ctx.fillRect(-26, -42, 52, 8);
  ctx.strokeRect(-26, -42, 52, 8);
  drawCelGripWrap(ctx, -24, -38, 12, 7.5, 3, '#5C3D24', '#B89B72');
  ctx.fillStyle = '#9C734B';
  ctx.beginPath();
  ctx.arc(24, -38, 10, 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, 2.2);
  ctx.fillStyle = '#64707D';
  ctx.beginPath();
  ctx.arc(24, -38, 3.8, 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, 1.5);

  // Stuffed burlap torso + stitched leather harness
  ctx.fillStyle = '#C4A574';
  ctx.beginPath();
  ctx.roundRect(-13, -46, 26, 24, 6);
  ctx.fill();
  ctx.fillStyle = '#9E7F52';
  ctx.fillRect(2, -46, 11, 24);
  drawCelInkHatching(ctx, 2, -44, 9, 20, 4.5, 0.75, 'rgba(24, 20, 18, 0.25)');
  ctx.beginPath();
  ctx.roundRect(-13, -46, 26, 24, 6);
  strokeCelContour(ctx, 2.4);
  drawCelGripWrap(ctx, -13, -34, 26, 6, 4, '#593A22', '#8A5A32', true);

  // Burlap stitched dummy head with target cross & straw tufts
  ctx.fillStyle = '#D4B684';
  ctx.beginPath();
  ctx.ellipse(0, -58, 12, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#AE9060';
  ctx.beginPath();
  ctx.ellipse(4, -57, 7, 11, 0, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -58, 12, 13, 0, 0, Math.PI * 2);
  strokeCelContour(ctx, 2.6);
  // Painted crimson bullseye stitch cross
  ctx.strokeStyle = '#A8382B';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-4, -61);
  ctx.lineTo(4, -55);
  ctx.moveTo(4, -61);
  ctx.lineTo(-4, -55);
  ctx.stroke();
  ctx.restore();
}
