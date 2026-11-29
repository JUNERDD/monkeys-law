import { CEL_INK } from './celArtStyle.js';

type Context = CanvasRenderingContext2D;

export function closeCarving(c: Context, color: string, edge = 0): void {
  c.closePath();
  c.fillStyle = color;
  c.fill();
  if (edge > 0) {
    c.strokeStyle = CEL_INK;
    c.lineWidth = edge;
    c.stroke();
  }
}

export function carveLine(c: Context, color: string, width: number): void {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

export function thornLeaf(
  c: Context,
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  front: boolean,
): void {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(-width * 0.7, -length * 0.17, -width, -length * 0.5, 1, -length);
  c.bezierCurveTo(
    width * 0.29,
    -length * 0.7,
    width * 1.1,
    -length * 0.5,
    width * 0.68,
    -length * 0.27,
  );
  c.quadraticCurveTo(width * 0.44, -length * 0.08, 0, 0);
  closeCarving(c, front ? '#71914e' : '#40674b', 1.65);
  c.beginPath();
  c.moveTo(0, -1);
  c.quadraticCurveTo(-width * 0.12, -length * 0.48, 1, -length + 2);
  c.quadraticCurveTo(width * 0.89, -length * 0.42, width * 0.42, -length * 0.22);
  closeCarving(c, front ? '#466d45' : '#304e3d');
  c.beginPath();
  c.moveTo(0, -1.5);
  c.quadraticCurveTo(-width * 0.19, -length * 0.35, 0, -length * 0.68);
  carveLine(c, front ? '#b8bd76' : '#869660', 1.05);
  c.restore();
}

export function thornRose(c: Context, x: number, y: number, radius: number, tilt: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.scale(radius / 8, radius / 8);
  c.beginPath();
  c.moveTo(-6, 3);
  c.quadraticCurveTo(-10, -1, -6.6, -5);
  c.quadraticCurveTo(-5.8, -7.2, -2.5, -6.2);
  c.quadraticCurveTo(1.4, -10.2, 4.9, -6.1);
  c.quadraticCurveTo(9.4, -5.6, 7.6, -0.2);
  c.quadraticCurveTo(8, 5.2, 3.6, 5.8);
  c.quadraticCurveTo(-1.6, 10, -6, 3);
  closeCarving(c, '#c55269', 1.9);
  c.beginPath();
  c.moveTo(-6, -3.1);
  c.quadraticCurveTo(-5.3, 1.2, -2.1, 2);
  c.quadraticCurveTo(0.8, 4.1, 4.6, 0.2);
  c.quadraticCurveTo(4.3, 5.2, -0.2, 6);
  c.quadraticCurveTo(-5.4, 5.8, -6, -3.1);
  closeCarving(c, '#8c3c54');
  c.beginPath();
  c.moveTo(-3.8, -1.4);
  c.quadraticCurveTo(-1.9, -6.4, 2.9, -4);
  c.quadraticCurveTo(5.2, -2.6, 2, 0.6);
  c.quadraticCurveTo(-1.4, 3.2, -2, -0.9);
  c.quadraticCurveTo(-0.6, -2.7, 1, -1.7);
  carveLine(c, '#713649', 1.3);
  c.beginPath();
  c.moveTo(-5.9, -4.2);
  c.quadraticCurveTo(-5, -6.1, -2.7, -5.5);
  c.moveTo(0.4, -5.7);
  c.quadraticCurveTo(2, -7, 4.1, -5);
  carveLine(c, '#f698a0', 1.25);
  c.restore();
}

function heartwood(c: Context): void {
  c.beginPath();
  c.moveTo(-7, -28);
  c.bezierCurveTo(-20, -29, -25, -18, -19, -5);
  c.bezierCurveTo(-17, 3, -9, 8, -12, 20);
  c.quadraticCurveTo(-8, 27, -3, 28);
  c.quadraticCurveTo(0, 22, 3, 18);
  c.quadraticCurveTo(7, 24, 11, 25);
  c.bezierCurveTo(8, 9, 21, 3, 18, -10);
  c.quadraticCurveTo(23, -25, 11, -30);
  closeCarving(c, '#745940', 3.05);
  c.beginPath();
  c.moveTo(-17, -18);
  c.quadraticCurveTo(-11, -27, -7, -22);
  c.quadraticCurveTo(-10, -15, -1, -5);
  c.bezierCurveTo(8, 5, 0, 17, -5.8, 24);
  c.quadraticCurveTo(-2.8, 9, -10.8, 1);
  c.quadraticCurveTo(-18, -7, -17, -18);
  closeCarving(c, '#a08357');
  c.beginPath();
  c.moveTo(10, -18);
  c.bezierCurveTo(18, -10, 15, 0, 10, 6);
  c.quadraticCurveTo(7, 12, 8, 16);
  c.moveTo(-11, -10);
  c.quadraticCurveTo(-12, -5, -7.6, -0.9);
  carveLine(c, '#4f4336', 1.65);
}

function mantle(c: Context): void {
  // Gnarled shoulder boughs carry the leaves. Their forks curl back into the collar.
  c.beginPath();
  c.moveTo(-5, -28);
  c.bezierCurveTo(-25, -37, -39, -25, -31, -10);
  c.quadraticCurveTo(-36, -13, -38, -20);
  c.quadraticCurveTo(-40, -7.5, -26, -5);
  c.quadraticCurveTo(-14, -3, -10.5, -12);
  c.quadraticCurveTo(-20, -7, -24.6, -12.5);
  c.bezierCurveTo(-32, -24, -18, -29, -7, -20);
  closeCarving(c, '#695639', 2.4);
  c.beginPath();
  c.moveTo(-29.8, -12);
  c.quadraticCurveTo(-34.5, -25, -22.8, -28);
  carveLine(c, '#a88c59', 1.4);
  thornLeaf(c, -20, -26, -0.84, 15, 5.2, false);
  thornLeaf(c, 11.8, -20, 1.04, 17, 6.3, true);
  // Leaves grow from the collar and overlap the far shoulder and wrist like articulated plates.
  thornLeaf(c, -8, -22, -1.57, 23, 8, false);
  thornLeaf(c, -12, -16, -2.15, 25, 8, false);
  thornLeaf(c, -9, -20, -1.96, 30, 10.7, true);
  thornLeaf(c, -7, -24, -1.47, 21, 8, true);
  thornLeaf(c, 10, -21, 1.78, 18, 7.5, false);
  thornLeaf(c, 12, -22, 1.55, 22.5, 8.4, true);
  thornRose(c, -19.2, -22.6, 4.6, -0.62);
  thornLeaf(c, -6, -4, -2.61, 18.5, 6.1, true);
  thornLeaf(c, 7.2, -5.1, 2.72, 17.6, 5.9, true);
  thornLeaf(c, -0.7, 5.1, -2.87, 14, 5, false);
  c.beginPath();
  c.moveTo(-17, -17);
  c.quadraticCurveTo(-8, -10, -0.7, -9.2);
  c.quadraticCurveTo(8, -9.7, 15, -16);
  c.moveTo(-17, -16);
  c.quadraticCurveTo(-8, -5.5, -1, -6);
  carveLine(c, '#49392d', 3.5);
  carveLine(c, '#c49c61', 1.4);
}

function crownWood(c: Context, open: boolean): void {
  c.save();
  c.scale(open ? 1.13 : 1, open ? 1.04 : 1);
  // Braided branches emerge from behind the hood, crossing once over the brow.
  c.beginPath();
  c.moveTo(-14, -27);
  c.bezierCurveTo(-24, -37, -25, -44, -22, -51);
  c.bezierCurveTo(-32, -53, -34, -58, -32, -63);
  c.quadraticCurveTo(-31, -56, -22, -55);
  c.quadraticCurveTo(-26, -66, -20, -69);
  c.bezierCurveTo(-24, -59, -14, -57, -11, -48);
  c.quadraticCurveTo(-3, -54, 5, -56);
  c.bezierCurveTo(9, -61, 5, -65, 5, -67);
  c.quadraticCurveTo(13, -62, 10.8, -56);
  c.quadraticCurveTo(18, -58, 22, -64);
  c.bezierCurveTo(21, -54, 13, -49, 7, -47);
  c.quadraticCurveTo(-8, -43, -14, -27);
  closeCarving(c, '#776348', 2.5);
  c.beginPath();
  c.moveTo(-18.5, -35);
  c.bezierCurveTo(-27, -53, -15, -57, -11.5, -62);
  c.quadraticCurveTo(-8, -66, -8, -71);
  c.quadraticCurveTo(-3.6, -66.5, -6.5, -62);
  c.quadraticCurveTo(-3.5, -63, 0.5, -62);
  c.quadraticCurveTo(-10, -58.5, -13.8, -51);
  c.quadraticCurveTo(-19.5, -43, -16, -36);
  closeCarving(c, '#8a7950', 1.9);
  c.beginPath();
  c.moveTo(-22, -48);
  c.quadraticCurveTo(-21, -56, -14, -61);
  c.moveTo(9, -53);
  c.quadraticCurveTo(15.5, -56, 18.5, -59);
  carveLine(c, '#bdac72', 1.4);
  // The lowest vine is woven across the brow and into the far temple.
  c.beginPath();
  c.moveTo(-17, -39);
  c.bezierCurveTo(-24, -51, -13, -60, -4.4, -56.4);
  c.bezierCurveTo(3, -53, 10.5, -55, 12.4, -60.7);
  c.bezierCurveTo(14.8, -55, 7.4, -50.7, -1.5, -52.6);
  c.quadraticCurveTo(-12, -57.5, -15, -45);
  closeCarving(c, '#77915a', 1.9);
  thornLeaf(c, -15.3, -50, -1.31, 10.8, 4, false);
  thornLeaf(c, -23, -54, -1.15, 9, 3.4, true);
  thornLeaf(c, 13.5, -55, 1.47, 10, 3.6, true);
  thornRose(c, -17.5, -55.2, open ? 8.4 : 5.9, -0.35);
  thornRose(c, 14.8, -55.1, open ? 7.6 : 5.1, 0.4);
  c.restore();
}

function jadeMask(c: Context): void {
  // A weathered hood and the ochre inner bark separate the face from the green canopy.
  c.beginPath();
  c.moveTo(-13, -24);
  c.quadraticCurveTo(-22, -34, -16, -45);
  c.quadraticCurveTo(-13, -53, -3.8, -55);
  c.quadraticCurveTo(6, -61, 17, -51);
  c.quadraticCurveTo(23, -45, 20, -38);
  c.lineTo(23.2, -30);
  c.quadraticCurveTo(21, -22, 14, -20);
  c.quadraticCurveTo(2, -13, -10, -19);
  c.quadraticCurveTo(-16, -19, -19, -15);
  closeCarving(c, '#5c5039', 2.8);
  c.beginPath();
  c.moveTo(-16, -26);
  c.quadraticCurveTo(-18, -38, -11, -45);
  c.quadraticCurveTo(-6, -52, 4, -53);
  c.quadraticCurveTo(-7, -45, -9, -38);
  c.quadraticCurveTo(-11, -28, -6, -21);
  closeCarving(c, '#9f8b5c');
  c.beginPath();
  c.moveTo(-8.5, -35);
  c.quadraticCurveTo(-11, -45, -2, -48);
  c.lineTo(5, -53);
  c.quadraticCurveTo(16, -49, 18.5, -44);
  c.lineTo(18.8, -38.7);
  c.lineTo(22.4, -34.4);
  c.lineTo(19.3, -32.8);
  c.quadraticCurveTo(20, -27, 13.5, -23.7);
  c.lineTo(7.4, -19.5);
  c.quadraticCurveTo(0.5, -20.5, -5.4, -26);
  closeCarving(c, '#579c70', 2.3);
  c.beginPath();
  c.moveTo(-7.5, -38.4);
  c.quadraticCurveTo(-3.5, -44.5, 0.6, -45.5);
  c.lineTo(-0.3, -39);
  c.lineTo(3.9, -34.7);
  c.lineTo(0.8, -30.7);
  c.lineTo(6.8, -24);
  c.lineTo(7.1, -21.7);
  c.quadraticCurveTo(0, -22, -4.5, -28.5);
  closeCarving(c, '#30765d');
  c.beginPath();
  c.moveTo(4.5, -49.2);
  c.lineTo(13.3, -44.3);
  c.lineTo(9.2, -42.8);
  c.lineTo(5.6, -45.5);
  closeCarving(c, '#89bf85');
  c.beginPath();
  c.moveTo(-4.2, -39.5);
  c.quadraticCurveTo(0.4, -39.5, 5.7, -35.9);
  c.moveTo(10.2, -38.5);
  c.lineTo(16.8, -42.2);
  c.moveTo(11, -37.7);
  c.lineTo(9.8, -33);
  c.lineTo(13.5, -32);
  c.moveTo(3.4, -27.8);
  c.quadraticCurveTo(8.4, -31.2, 14.1, -28.6);
  carveLine(c, '#243e34', 1.75);
  c.beginPath();
  c.moveTo(2.1, -30);
  c.lineTo(-1.4, -32.4);
  c.moveTo(6.7, -24.6);
  c.lineTo(10.1, -25.6);
  carveLine(c, '#a8c896', 1.05);
  // Stepped brows, nose and lower lip are carved surfaces, visible even at the small battle zoom.
  c.beginPath();
  c.moveTo(-7, -39);
  c.quadraticCurveTo(-4.4, -42.6, 0, -40.9);
  c.lineTo(6, -36.8);
  c.lineTo(4.4, -34.9);
  c.lineTo(-0.8, -38);
  closeCarving(c, '#83b68a', 0.9);
  c.beginPath();
  c.moveTo(9.8, -39.8);
  c.lineTo(15, -44.4);
  c.lineTo(19, -43.2);
  c.lineTo(17.1, -41.1);
  c.lineTo(11.7, -37.4);
  closeCarving(c, '#86bc8c', 0.95);
  c.beginPath();
  c.moveTo(8.8, -38.2);
  c.lineTo(12.2, -33.4);
  c.lineTo(9.4, -31.8);
  c.lineTo(7.4, -32.8);
  closeCarving(c, '#8fb38a');
  c.beginPath();
  c.moveTo(2.2, -28);
  c.quadraticCurveTo(8, -32.6, 14.7, -28.8);
  c.lineTo(12.4, -26.8);
  c.quadraticCurveTo(7.5, -28.2, 4.2, -26.5);
  closeCarving(c, '#294e3c', 0.8);
  c.beginPath();
  c.moveTo(-7.7, -43.3);
  c.quadraticCurveTo(-14, -34, -8.1, -25);
  c.quadraticCurveTo(-4.3, -20, -8.1, -17);
  c.quadraticCurveTo(-6.8, -21, -12.3, -26.6);
  c.quadraticCurveTo(-17, -37, -7.7, -43.3);
  closeCarving(c, '#82764e', 1.35);
}

function flowerCanopy(c: Context): void {
  c.save();
  c.scale(1.13, 1.04);
  for (let side = -1; side <= 1; side += 2) {
    c.save();
    c.translate(side < 0 ? -21 : 17, -54);
    c.rotate(side * 0.97);
    thornLeaf(c, -0.5, -3.5, -0.7, 14, 4.7, true);
    thornLeaf(c, 2.5, -5.3, 0.65, 12, 4.4, false);
    thornRose(c, 0.4, -11.8, side < 0 ? 8.1 : 6.8, side * 0.42);
    c.restore();
  }
  c.restore();
}

export function paintThornveilCarving(
  c: Context,
  radius: number,
  mask: number,
  open: boolean,
): void {
  c.save();
  c.scale(radius / 48, radius / 48);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (mask & 2) heartwood(c);
  if (mask & 8) crownWood(c, open);
  if (open && mask & 32) flowerCanopy(c);
  if (mask & 4) mantle(c);
  if (mask & 8) jadeMask(c);
  c.restore();
}
