import { clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { CANVAS_FONT_BADGE, CANVAS_GOLD, CANVAS_INK, arenaAssets } from '../arenaTheme.js';
import type { ArenaCamera } from './arenaCamera.js';

/**
 * Layer 7: Platform-Fighter Off-Screen Magnifying Indicator Bubbles for alive contenders,
 * bosses, minibosses, and neutral couriers outside the active camera viewport.
 */
export function drawOffScreenMagnifiers(
  ctx: CanvasRenderingContext2D,
  camera: ArenaCamera,
  players: readonly PackedPlayer[],
  nowMs: number,
  isPve = false,
  simplifyClip = false,
  hasBeltPlane = false,
): void {
  const { width, height, safeInsets, activeCenterX, activeCenterY, camWorldX, camWorldY } = camera;
  const { activeScale } = camera;

  const padX = 44;
  const padTop = Math.max(66, safeInsets.top + 32);
  const padBottom = Math.max(96, safeInsets.bottom + 36);
  const rawMinX = padX;
  const rawMaxX = width - padX;
  const rawMinY = padTop;
  const rawMaxY = height - padBottom;
  const minX = rawMinX <= rawMaxX ? rawMinX : width * 0.5;
  const maxX = rawMinX <= rawMaxX ? rawMaxX : width * 0.5;
  const minY = rawMinY <= rawMaxY ? rawMinY : height * 0.5;
  const maxY = rawMinY <= rawMaxY ? rawMaxY : height * 0.5;

  const rawSafeLeft = safeInsets.left + 8;
  const rawSafeRight = width - safeInsets.right - 8;
  const rawSafeTop = safeInsets.top + 8;
  const rawSafeBottom = height - safeInsets.bottom - 8;
  const safeLeft = Math.min(rawSafeLeft, rawSafeRight);
  const safeRight = Math.max(rawSafeLeft, rawSafeRight);
  const safeTop = Math.min(rawSafeTop, rawSafeBottom);
  const safeBottom = Math.max(rawSafeTop, rawSafeBottom);

  for (const p of players) {
    if (p.lifecycle !== 'ALIVE') continue;
    if (
      p.team === 'enemies' &&
      p.role !== 'boss' &&
      p.role !== 'miniboss' &&
      p.role !== 'courier'
    ) {
      continue;
    }
    const zOff = hasBeltPlane && typeof p.z === 'number' && Number.isFinite(p.z) ? p.z : 0;
    const sx = activeCenterX + (p.x - camWorldX) * activeScale;
    const sy = activeCenterY + (p.y + zOff - camWorldY) * activeScale;

    if (sx >= safeLeft && sx <= safeRight && sy >= safeTop && sy <= safeBottom) {
      continue;
    }

    let bx = clamp(sx, minX, maxX);
    let by = clamp(sy, minY, maxY);
    if (isPve && bx < 292 && by < 136) {
      const canPushRight = maxX >= 296;
      const canPushDown = maxY >= 140;
      if (sy <= minY && sx > minX && canPushRight) {
        bx = 296;
      } else if (sx <= minX && sy > minY && canPushDown) {
        by = 140;
      } else if (canPushDown && (!canPushRight || 140 - by <= 296 - bx)) {
        by = 140;
      } else if (canPushRight) {
        bx = 296;
      } else {
        by = Math.min(maxY, 140);
      }
    }
    const angle = Math.atan2(sy - by, sx - bx);
    const isBossLike = p.role === 'boss' || p.role === 'miniboss';
    const r = isBossLike ? 27 : 24;

    ctx.save();
    ctx.translate(bx, by);

    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = isBossLike ? CANVAS_GOLD : p.color;
    ctx.strokeStyle = CANVAS_INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(r + 13, 0);
    ctx.lineTo(r - 2, -8);
    ctx.lineTo(r - 2, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#111C15';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    if (simplifyClip) {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, r - 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const portrait = p.enemyKind
        ? (arenaAssets.getBossPortrait(p.enemyKind) ?? arenaAssets.getFighterPortrait(p.fighterId))
        : arenaAssets.getFighterPortrait(p.fighterId);
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r - 3, 0, Math.PI * 2);
      ctx.clip();
      if (portrait && typeof ctx.drawImage === 'function') {
        ctx.drawImage(portrait, -r + 3, -r + 3, (r - 3) * 2, (r - 3) * 2);
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(-r, -r, r * 2, r * 2);
      }
      ctx.restore();
    }

    const pulse = 0.7 + Math.sin(nowMs * 0.015) * 0.3;
    ctx.strokeStyle = isBossLike
      ? p.bossEnraged
        ? `rgba(239, 68, 68, ${pulse.toFixed(2)})`
        : CANVAS_GOLD
      : p.damagePct >= 100
        ? `rgba(239, 68, 68, ${pulse.toFixed(2)})`
        : p.color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    const showHpPct =
      (p.team === 'enemies' || p.team === 'neutral') &&
      p.maxHp !== undefined &&
      p.maxHp > 0 &&
      p.hp !== undefined;
    const pillText = showHpPct
      ? `${Math.max(0, Math.round(((p.hp ?? 0) / (p.maxHp ?? 1)) * 100))}%`
      : `${Math.round(p.damagePct)}%`;
    ctx.font = CANVAS_FONT_BADGE;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(17, 28, 21, 0.92)';
    ctx.beginPath();
    ctx.roundRect(-20, r - 6, 40, 16, 5);
    ctx.fill();
    ctx.fillStyle = showHpPct
      ? isBossLike
        ? '#FEF08A'
        : '#FDA4AF'
      : p.damagePct >= 120
        ? '#FF8C8C'
        : p.damagePct >= 60
          ? '#FDE047'
          : '#FFFFFF';
    ctx.fillText(pillText, 0, r + 2);

    ctx.restore();
  }
}
