import { clamp } from '@monkeys-law/shared';
import { CEL_INK } from './celArtStyle.js';
import {
  computeWeaponWindupAngle,
  drawCachedRigPart,
  isRigPartEnabled,
  quantizeRigRadius,
  type BossRigDrawParams,
} from './bossRigCache.js';

/**
 * 14. High Censor Vellum (`unwritten_quill_usurper`) — 3-Phase Act V True Final Boss:
 * - Phase 1 (Chancellery Censor): gaunt hunched dark-slate clerk with monocle, Grand Ledger & quill spear.
 * - Phase 2 (Six-Clause Usurper): massive 2.9r origami tome-page wings dripping ink, dual stitched
 *   carnival/blank face mask, caged crimson Root-Ledger core & 4 writhing black Redaction ribbons.
 * - Phase 3 (Unwritten Sovereign): bleached-white high-contrast uncolored line-art collapse, cracked
 *   by vibrant Spirit-Ink recoloring as HP approaches 1%!
 */
export function drawCensorVellumRig(params: BossRigDrawParams): void {
  const { ctx, p, r, time, phase, partMask, deadEyes, maxSpriteScale } = params;
  const qr = quantizeRigRadius(r);
  const hover = phase >= 2 ? Math.sin(time * 3.6) * r * 0.12 : 0;
  const swing = computeWeaponWindupAngle(p) * 0.55;
  const hpRatio = p.maxHp && p.maxHp > 0 && p.hp !== undefined ? clamp(p.hp / p.maxHp, 0, 1) : 1;
  const isPhase3Blank = phase >= 3;

  ctx.save();
  ctx.translate(0, hover);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.6;

  // Phase 3 Blank-Page Reality Collapse Aura
  if (isPhase3Blank && isRigPartEnabled(partMask, 6)) {
    ctx.save();
    ctx.strokeStyle = CEL_INK;
    ctx.fillStyle = '#F8F7F2';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(0, -r * 0.1, r * 1.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Vibrating ink-color reclamation strokes when heroes push Vellum toward 1% HP!
    if (hpRatio < 0.45) {
      const inkPalette = ['#EF4444', '#38BDF8', '#FACC15', '#22C55E', '#A855F7'] as const;
      ctx.lineWidth = 3.0;
      for (let i = 0; i < inkPalette.length; i++) {
        const a = time * 1.6 + (i * Math.PI * 2) / inkPalette.length;
        ctx.strokeStyle = inkPalette[i]!;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45);
        ctx.lineTo(Math.cos(a + 0.35) * r * 1.4, Math.sin(a + 0.35) * r * 1.4);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Part 3 (Phase 2 & 3): Massive 2.9r origami wings made of ripped contract parchment pages
  if (phase >= 2 && isRigPartEnabled(partMask, 3)) {
    const wingFlap = Math.sin(time * 5.2) * 0.16;
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * r * 0.22, -r * 0.32);
      ctx.rotate(side * (-0.18 + wingFlap));
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = isPhase3Blank ? '#FFFFFF' : k % 2 === 0 ? '#F5F0E1' : '#E5DEC9';
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(0, k * r * 0.16 - r * 0.2);
        ctx.lineTo(side * r * (1.45 - k * 0.14), -r * 0.72 + k * r * 0.34);
        ctx.lineTo(side * r * (1.16 - k * 0.12), -r * 0.18 + k * r * 0.36);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Dripping black ink edge blotches
        ctx.fillStyle = CEL_INK;
        ctx.fillRect(
          side * r * (1.18 - k * 0.12) - r * 0.06,
          -r * 0.32 + k * r * 0.34,
          r * 0.12,
          r * 0.24,
        );
      }
      ctx.restore();
    }
  }

  // Part 5 (Phase 2 & 3): 4 writhing black Redaction-Bar tentacles
  if (phase >= 2 && isRigPartEnabled(partMask, 5)) {
    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? -1 : 1;
      const idx = i % 2;
      const wave = Math.sin(time * 8 + i * 1.7) * r * 0.22;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = r * 0.2;
      ctx.beginPath();
      ctx.moveTo(side * r * 0.32, r * (0.1 + idx * 0.28));
      ctx.quadraticCurveTo(
        side * r * 0.96,
        r * (-0.1 + idx * 0.4) + wave,
        side * r * 1.38,
        r * (0.35 + idx * 0.32) - wave,
      );
      ctx.stroke();
      ctx.strokeStyle = isPhase3Blank ? '#FFFFFF' : '#DC2626';
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }
  }

  // Part 0: Pre-baked torso (P1 gaunt dark clerk robe vs P2/P3 exposed cage usurper body)
  if (isRigPartEnabled(partMask, 0)) {
    drawCachedRigPart(
      ctx,
      'boss',
      `boss:vellum_body:${qr}:p${phase}`,
      qr * 2.4,
      qr * 2.8,
      qr * 1.2,
      qr * 1.4,
      (c) => {
        c.lineJoin = 'round';
        c.strokeStyle = CEL_INK;
        c.lineWidth = 3.6;
        c.fillStyle = isPhase3Blank ? '#FFFFFF' : phase === 1 ? '#27272A' : '#F5F0E1';
        c.beginPath();
        c.moveTo(-r * 0.42, -r * 0.72);
        c.lineTo(r * 0.42, -r * 0.72);
        c.lineTo(r * (phase === 1 ? 0.54 : 0.72), r * 0.98);
        c.lineTo(-r * (phase === 1 ? 0.54 : 0.72), r * 0.98);
        c.closePath();
        c.fill();
        c.stroke();
        // High collar & crimson censor sash
        c.fillStyle = isPhase3Blank ? '#F8F7F2' : '#DC2626';
        c.fillRect(-r * 0.16, -r * 0.68, r * 0.32, r * 1.56);
        c.strokeRect(-r * 0.16, -r * 0.68, r * 0.32, r * 1.56);
      },
      maxSpriteScale,
    );
  }

  // Part 1: Caged pulsing Root-Ledger crimson core in chest
  if (isRigPartEnabled(partMask, 1)) {
    const pulse = 1 + Math.sin(time * 9) * 0.14;
    ctx.fillStyle = isPhase3Blank ? '#FFFFFF' : '#F43F5E';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.arc(0, -r * 0.14, r * 0.24 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Iron ledger cage bars
    ctx.beginPath();
    ctx.moveTo(-r * 0.1, -r * 0.38);
    ctx.lineTo(-r * 0.1, r * 0.1);
    ctx.moveTo(r * 0.1, -r * 0.38);
    ctx.lineTo(r * 0.1, r * 0.1);
    ctx.stroke();
  }

  // Part 4 (Head): P1 clerk with monocle vs P2/P3 stitched dual carnival/blank face mask
  if (phase === 1 || isRigPartEnabled(partMask, 4)) {
    ctx.fillStyle = isPhase3Blank ? '#FFFFFF' : '#F5F0E1';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.98, r * 0.36, r * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (phase === 1) {
      // Asymmetric gold monocle + stern ink slit
      ctx.strokeStyle = '#EAB308';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(r * 0.14, -r * 1.0, r * 0.14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = deadEyes ? '#EF4444' : '#DC2626';
      ctx.beginPath();
      ctx.arc(r * 0.14, -r * 1.0, r * 0.06, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Stitched dual mask: left blank parchment void, right grotesque smiling veil mask!
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.42);
      ctx.lineTo(0, -r * 0.54);
      ctx.stroke();
      if (!isPhase3Blank) {
        ctx.strokeStyle = '#DC2626';
        ctx.beginPath();
        ctx.arc(r * 0.16, -r * 0.88, r * 0.14, 0.1, Math.PI - 0.1);
        ctx.stroke();
      }
    }
  }

  // Part 2: Towering Obsidian Gold-Nibbed Quill Spear
  if (isRigPartEnabled(partMask, 2)) {
    ctx.save();
    ctx.translate(r * 0.56, -r * 0.12);
    ctx.rotate(swing - 0.22);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.4;
    // Obsidian feather plume
    ctx.fillStyle = isPhase3Blank ? '#FFFFFF' : '#181412';
    ctx.beginPath();
    ctx.moveTo(-r * 0.18, -r * 1.56);
    ctx.quadraticCurveTo(r * 0.42, -r * 1.24, r * 0.08, -r * 0.48);
    ctx.lineTo(-r * 0.12, -r * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Shaft + gleaming stolen gold nib
    ctx.fillStyle = '#27272A';
    ctx.fillRect(-r * 0.06, -r * 1.38, r * 0.12, r * 1.98);
    ctx.strokeRect(-r * 0.06, -r * 1.38, r * 0.12, r * 1.98);
    ctx.fillStyle = isPhase3Blank ? '#FFFFFF' : '#EAB308';
    ctx.beginPath();
    ctx.moveTo(-r * 0.16, r * 0.56);
    ctx.lineTo(r * 0.16, r * 0.56);
    ctx.lineTo(0, r * 1.18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}
