import { CEL_INK } from '../arenaTheme.js';
import { drawInkCrossHatch, fillStrokeClosed, type BeltBiomeSpec } from './beltBiomePalettes.js';
import { BELT_WALL_H, BELT_WALL_STRIP_W } from './beltMidWallsOutdoor.js';

export function paintAbyssMidWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const y = BELT_WALL_H - 6;
  const isCrypt = b.variant === 'crypt';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Weathered low ruin balustrade / crypt wall base (seamless)
  ctx.fillStyle = b.wall[1];
  ctx.fillRect(-4, y - 66, BELT_WALL_STRIP_W + 8, 72);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-6, y - 66);
  ctx.lineTo(BELT_WALL_STRIP_W + 6, y - 66);
  ctx.stroke();

  if (isCrypt) {
    // Gothic wrought-iron spear fence along crypt parapet
    ctx.fillStyle = '#2B2738';
    ctx.fillRect(-4, y - 96, BELT_WALL_STRIP_W + 8, 8);
    ctx.strokeRect(-6, y - 96, BELT_WALL_STRIP_W + 12, 8);
    for (let fx = 16; fx < BELT_WALL_STRIP_W; fx += 32) {
      ctx.beginPath();
      ctx.moveTo(fx, y - 66);
      ctx.lineTo(fx, y - 116);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(fx, y - 128);
      ctx.lineTo(fx + 5.5, y - 114);
      ctx.lineTo(fx - 5.5, y - 114);
      fillStrokeClosed(ctx, '#413B52', CEL_INK, 2);
    }
  } else {
    // Swaying cel-inked giant sea kelp fronds rising behind sunken ruins
    for (let kx = 28; kx < BELT_WALL_STRIP_W; kx += 96) {
      const kh = 92 + ((kx / 96 + variant) % 2) * 34;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(kx, y - 54);
      ctx.quadraticCurveTo(kx - 14, y - 54 - kh * 0.5, kx + 8, y - 54 - kh);
      ctx.stroke();
      ctx.strokeStyle = b.tuft[0];
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  for (let i = 0; i < 4; i++) {
    const ax = i * 256 + 78;
    const brokenTop = (i + variant) % 2 === 1;

    // Submerged temple / crypt archway with fractured weathered masonry
    ctx.beginPath();
    ctx.moveTo(ax - 46, y);
    ctx.lineTo(ax - 42, y - (brokenTop ? 118 : 138));
    if (brokenTop) {
      ctx.lineTo(ax - 12, y - 134);
      ctx.lineTo(ax + 12, y - 112);
      ctx.lineTo(ax + 40, y - 126);
    } else {
      ctx.lineTo(ax, y - 154);
      ctx.lineTo(ax + 42, y - 138);
    }
    ctx.lineTo(ax + 46, y);
    fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.6);

    ctx.fillStyle = b.wall[1];
    ctx.fillRect(ax + 24, y - 120, 18, 118);
    drawInkCrossHatch(ctx, ax + 24, y - 114, 16, 108, 8, 0.25);

    // Recessed pointed gothic/abyssal portal niche
    ctx.beginPath();
    ctx.moveTo(ax - 22, y);
    ctx.lineTo(ax - 22, y - 78);
    ctx.lineTo(ax, y - 104);
    ctx.lineTo(ax + 22, y - 78);
    ctx.lineTo(ax + 22, y);
    fillStrokeClosed(ctx, isCrypt ? '#231F30' : '#1B2D36', CEL_INK, 2.4);

    // Fluted broken temple column flanking arch
    const cx = i * 256 + 194;
    const ch = brokenTop ? 118 : 96;
    ctx.beginPath();
    ctx.moveTo(cx - 18, y);
    ctx.lineTo(cx - 16, y - ch);
    ctx.lineTo(cx + 2, y - ch - 12);
    ctx.lineTo(cx + 16, y - ch + 4);
    ctx.lineTo(cx + 18, y);
    fillStrokeClosed(ctx, b.wall[2], CEL_INK, 2.6);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 6, y - ch + 10);
    ctx.lineTo(cx - 6, y - 8);
    ctx.moveTo(cx + 6, y - ch + 10);
    ctx.lineTo(cx + 6, y - 8);
    ctx.stroke();

    // Branching coral cluster (abyss) or spectral rune fissure (crypt)
    if (isCrypt) {
      ctx.strokeStyle = b.accent[0];
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx, y - ch + 16);
      ctx.lineTo(cx - 6, y - ch + 42);
      ctx.lineTo(cx + 5, y - ch + 62);
      ctx.lineTo(cx, y - ch + 82);
      ctx.stroke();
    } else {
      ctx.fillStyle = i % 2 === 0 ? b.accent[1] : b.accent[0];
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx - 26, y);
      ctx.quadraticCurveTo(cx - 34, y - 30, cx - 22, y - 42);
      ctx.quadraticCurveTo(cx - 14, y - 30, cx - 18, y - 20);
      ctx.quadraticCurveTo(cx - 6, y - 34, cx - 8, y - 16);
      ctx.lineTo(cx - 12, y);
      fillStrokeClosed(ctx, i % 2 === 0 ? b.accent[1] : b.accent[0], CEL_INK, 2.2);
    }
  }
}

export function paintCitadelMidWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const y = BELT_WALL_H - 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Grand marble sky-terrace balustrade with gilded cornice (seamless)
  ctx.fillStyle = b.wall[1];
  ctx.fillRect(-4, y - 58, BELT_WALL_STRIP_W + 8, 64);
  ctx.fillStyle = b.wall[2];
  ctx.fillRect(-4, y - 64, BELT_WALL_STRIP_W + 8, 10);
  ctx.fillStyle = b.accent[0];
  ctx.fillRect(-4, y - 54, BELT_WALL_STRIP_W + 8, 4);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-6, y - 64);
  ctx.lineTo(BELT_WALL_STRIP_W + 6, y - 64);
  ctx.moveTo(-6, y - 54);
  ctx.lineTo(BELT_WALL_STRIP_W + 6, y - 54);
  ctx.stroke();

  // Carved marble balusters along terrace rail
  for (let bx = 24; bx < BELT_WALL_STRIP_W; bx += 32) {
    ctx.fillStyle = b.wall[0];
    ctx.fillRect(bx - 5, y - 50, 10, 44);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(bx - 5, y - 50, 10, 44);
  }

  for (let i = 0; i < 4; i++) {
    const ax = i * 256 + 78;
    const isGrandArch = (i + variant) % 2 === 0;

    if (isGrandArch) {
      // Pointed celestial marble colonnade arch opening onto sky/cosmos!
      ctx.beginPath();
      ctx.moveTo(ax - 52, y);
      ctx.lineTo(ax - 46, y - 134);
      ctx.lineTo(ax, y - 160);
      ctx.lineTo(ax + 46, y - 134);
      ctx.lineTo(ax + 52, y);
      ctx.lineTo(ax + 26, y);
      ctx.lineTo(ax + 26, y - 100);
      ctx.lineTo(ax, y - 124);
      ctx.lineTo(ax - 26, y - 100);
      ctx.lineTo(ax - 26, y);
      fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.6);

      // Inner gilded arch trim + cross-hatching on right column
      drawInkCrossHatch(ctx, ax + 30, y - 126, 14, 118, 8, 0.22);
      ctx.strokeStyle = b.accent[0];
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ax - 32, y - 104);
      ctx.lineTo(ax, y - 134);
      ctx.lineTo(ax + 32, y - 104);
      ctx.stroke();

      // Golden keystone finial medallion
      ctx.fillStyle = b.accent[0];
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(ax, y - 144, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Twin fluted sky-citadel columns with hanging banneret
      for (const colOff of [-34, 34]) {
        const cx = ax + colOff;
        ctx.fillStyle = b.wall[2];
        ctx.fillRect(cx - 12, y - 124, 24, 124);
        ctx.fillStyle = b.wall[1];
        ctx.fillRect(cx + 3, y - 122, 8, 120);
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 2.4;
        ctx.strokeRect(cx - 12, y - 124, 24, 124);
        ctx.fillStyle = b.accent[0];
        ctx.fillRect(cx - 16, y - 134, 32, 10);
        ctx.strokeRect(cx - 16, y - 134, 32, 10);
      }
      ctx.fillStyle = b.wall[0];
      ctx.fillRect(ax - 52, y - 146, 104, 14);
      ctx.strokeRect(ax - 52, y - 146, 104, 14);
    }

    // Floating carved rune obelisk hovering above bay plinth
    const mx = i * 256 + 196;
    ctx.beginPath();
    ctx.moveTo(mx - 16, y - 16);
    ctx.lineTo(mx - 12, y - 116);
    ctx.lineTo(mx, y - 142);
    ctx.lineTo(mx + 12, y - 116);
    ctx.lineTo(mx + 16, y - 16);
    ctx.lineTo(mx, y - 4);
    fillStrokeClosed(ctx, b.wall[1], CEL_INK, 2.6);

    // Luminous etched rune diamond
    ctx.strokeStyle = b.accent[1];
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(mx, y - 114);
    ctx.lineTo(mx - 7, y - 84);
    ctx.lineTo(mx, y - 58);
    ctx.lineTo(mx + 7, y - 84);
    ctx.closePath();
    ctx.stroke();
  }
}
