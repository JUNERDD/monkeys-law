import type {
  AllTownNpcId,
  PackedPlayer,
  TownCycleLayer,
  TownNpcScheduleDef,
  WalkableTownStageDef,
} from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { CANVAS_FONT_BADGE, CEL_INK } from '../arenaTheme.js';
import {
  isOutsideViewport,
  layoutWrappedBubbleText,
  type WrappedBubbleLayout,
} from '../canvasRenderUtils.js';
import { CEL_GROUND_SHADOW } from '../mascot/celArtStyle.js';

interface NpcVisualSpec {
  readonly cloak: string;
  readonly accent: string;
  readonly height: number;
  readonly floating?: boolean;
}

const NPC_VISUALS: Readonly<Record<AllTownNpcId, NpcVisualSpec>> = {
  elder_rowan: { cloak: '#4D7C0F', accent: '#84CC16', height: 56 },
  warden_kael: { cloak: '#B45309', accent: '#D97706', height: 58 },
  innkeeper_mira: { cloak: '#E11D48', accent: '#FB7185', height: 52 },
  smith_gorim: { cloak: '#44403C', accent: '#F97316', height: 50 },
  mystic_lyra: { cloak: '#7E22CE', accent: '#A855F7', height: 55, floating: true },
  peddler_pip: { cloak: '#0E7490', accent: '#06B6D4', height: 44 },
  npc_oakhaven_maren: { cloak: '#475569', accent: '#64748B', height: 52 },
  npc_frosthearth_tova: { cloak: '#0369A1', accent: '#0284C7', height: 54 },
  npc_sunspire_nadir: { cloak: '#B45309', accent: '#D97706', height: 56 },
  npc_undercity_bit: { cloak: '#1E1B4B', accent: '#22D3EE', height: 42 },
  npc_harbor_brine: { cloak: '#134E4A', accent: '#0F766E', height: 54 },
  npc_cloister_vesper: { cloak: '#312E81', accent: '#818CF8', height: 52 },
};

export function selectTownNpcBark(
  schedule: TownNpcScheduleDef,
  cycleLayer: TownCycleLayer,
  locale: 'en' | 'zh-CN',
): string {
  const isCycle2OrLater = cycleLayer !== 'cycle1_veiled';
  if (locale === 'zh-CN') {
    return isCycle2OrLater ? schedule.ambientBarkCycle2Zh : schedule.ambientBarkCycle1Zh;
  }
  return isCycle2OrLater ? schedule.ambientBarkCycle2 : schedule.ambientBarkCycle1;
}

export function resolveTownNpcPosition(
  schedule: TownNpcScheduleDef,
  timeSec: number,
): { x: number; z: number; facing: 1 | -1 } {
  const wps = schedule.patrolWaypoints;
  if (wps.length < 2) {
    return { x: schedule.homeX, z: schedule.homeZ, facing: 1 };
  }
  const cycle = (((timeSec * 0.14 + schedule.homeX * 0.001) % 2) + 2) % 2;
  const t = cycle <= 1 ? cycle : 2 - cycle;
  const [x0, z0] = wps[0]!;
  const [x1, z1] = wps[1]!;
  return {
    x: x0 + (x1 - x0) * t,
    z: z0 + (z1 - z0) * t,
    facing: cycle <= 1 ? (x1 >= x0 ? 1 : -1) : x0 >= x1 ? 1 : -1,
  };
}

function drawNpcSignatureProp(
  ctx: CanvasRenderingContext2D,
  npcId: AllTownNpcId,
  h: number,
  time: number,
): void {
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  switch (npcId) {
    case 'elder_rowan':
      // Twin bronze scroll tubes on back + hovering golden quill
      ctx.fillStyle = '#B45309';
      ctx.fillRect(-17, -h * 0.65, 8, 22);
      ctx.strokeRect(-17, -h * 0.65, 8, 22);
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(14, -h * 0.56 + Math.sin(time * 4) * 3);
      ctx.lineTo(22, -h * 0.78 + Math.sin(time * 4) * 3);
      ctx.lineTo(18, -h * 0.48 + Math.sin(time * 4) * 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'warden_kael':
      ctx.fillStyle = '#64748B';
      ctx.fillRect(11, -h * 0.95, 5, h * 0.92);
      ctx.strokeRect(11, -h * 0.95, 5, h * 0.92);
      break;
    case 'innkeeper_mira':
      // Oversized copper soup ladle
      ctx.fillStyle = '#D97706';
      ctx.fillRect(10, -h * 0.75 + Math.sin(time * 6) * 3, 5, 36);
      ctx.strokeRect(10, -h * 0.75 + Math.sin(time * 6) * 3, 5, 36);
      ctx.beginPath();
      ctx.arc(12.5, -h * 0.78 + Math.sin(time * 6) * 3, 8, 0, Math.PI);
      ctx.fill();
      ctx.stroke();
      break;
    case 'smith_gorim': {
      // Rhythmic hammering square forge hammer
      const hit = Math.sin(time * 9) * 0.5;
      ctx.save();
      ctx.translate(10, -h * 0.48);
      ctx.rotate(hit);
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-2, -20, 5, 22);
      ctx.strokeRect(-2, -20, 5, 22);
      ctx.fillStyle = '#57534E';
      ctx.fillRect(-10, -28, 20, 11);
      ctx.strokeRect(-10, -28, 20, 11);
      ctx.restore();
      break;
    }
    case 'mystic_lyra':
      // Two orbiting mini star-lanterns above head
      for (const side of [-1, 1] as const) {
        const ly = -h - 8 + Math.sin(time * 4 + side) * 3;
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(side * 14, ly, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      break;
    case 'peddler_pip':
      // Towering swaying multi-tier merchant pack
      ctx.fillStyle = '#B45309';
      ctx.beginPath();
      ctx.roundRect(-24, -h * 1.15, 18, 34, 4);
      ctx.fill();
      ctx.stroke();
      break;
    case 'npc_oakhaven_maren':
      // Giant bronze sluice wrench
      ctx.fillStyle = '#B45309';
      ctx.fillRect(10, -h * 0.85, 6, 36);
      ctx.strokeRect(10, -h * 0.85, 6, 36);
      break;
    case 'npc_frosthearth_tova':
      // White mechanical messenger falcon perched on shoulder
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.ellipse(-12, -h * 0.72, 7, 5, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'npc_sunspire_nadir':
      // Glowing glassblower pipe + amber sand-prism
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(9, -h * 0.54, 18, 4);
      ctx.beginPath();
      ctx.arc(28, -h * 0.52, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'npc_undercity_bit':
      // Clutched warm brass lantern + cyan 20-tick scanline tick
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(4, -h * 0.42, 10, 12);
      ctx.strokeRect(4, -h * 0.42, 10, 12);
      ctx.fillStyle = '#22D3EE';
      ctx.fillRect(-14, -h * 0.65, 28, 2);
      break;
    case 'npc_harbor_brine':
      // Brass peg-leg + sea captain cap
      ctx.fillStyle = '#D97706';
      ctx.fillRect(3, -12, 4, 12);
      ctx.strokeRect(3, -12, 4, 12);
      break;
    case 'npc_cloister_vesper':
      // Giant starlight calligraphy brush slung across shoulder
      ctx.fillStyle = '#4338CA';
      ctx.fillRect(9, -h * 1.05, 5, 48);
      ctx.strokeRect(9, -h * 1.05, 5, 48);
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(11.5, -h * 1.08, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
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

  // Soft oval cel ground contact shadow
  ctx.fillStyle = CEL_GROUND_SHADOW;
  ctx.beginPath();
  ctx.ellipse(0, 2, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, hover);
  ctx.scale(facing, 1);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Cloaked / aproned body silhouette
  ctx.fillStyle = spec.cloak;
  ctx.beginPath();
  ctx.moveTo(-11, -h * 0.62);
  ctx.lineTo(11, -h * 0.62);
  ctx.lineTo(14, -4);
  ctx.lineTo(-14, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Accent scarf / shawl / vest stripe
  ctx.fillStyle = spec.accent;
  ctx.fillRect(-11, -h * 0.6, 22, 10);
  ctx.strokeRect(-11, -h * 0.6, 22, 10);

  // Expressive hand-inked head
  const headY = -h * 0.78;
  ctx.fillStyle = '#FDE6C9';
  ctx.beginPath();
  ctx.arc(0, headY, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.arc(3, headY - 1, 1.9, 0, Math.PI * 2);
  ctx.arc(7.5, headY - 1, 1.9, 0, Math.PI * 2);
  ctx.fill();

  drawNpcSignatureProp(ctx, npcId, h, time);
  ctx.restore();
}

export function layoutNpcBarkBubble(
  ctx: CanvasRenderingContext2D,
  text: string,
): WrappedBubbleLayout {
  return layoutWrappedBubbleText(ctx, CANVAS_FONT_BADGE, text, {
    horizontalPad: 32,
    minBoxW: 96,
    maxBoxW: 320,
  });
}

function drawNpcBarkBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
): void {
  ctx.save();
  const { line1, line2, boxW: w } = layoutNpcBarkBubble(ctx, text);
  const h = line2 ? 40 : 26;
  ctx.fillStyle = '#FFFDF5';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(x - w * 0.5, y - h, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 5, y);
  ctx.lineTo(x, y + 7);
  ctx.lineTo(x + 5, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.font = CANVAS_FONT_BADGE;
  ctx.fillStyle = CEL_INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (line2) {
    ctx.fillText(line1, x, y - h + 13);
    ctx.fillText(line2, x, y - h + 27);
  } else {
    ctx.fillText(line1, x, y - h * 0.5 + 0.5);
  }
  ctx.restore();
}

/**
 * Draws all scheduled Guild NPCs & local town residents with patrol animation and
 * ambient cycle-aware bilingual bark bubbles when the local hero is nearby.
 */
export function drawWalkableTownNpcs(
  ctx: CanvasRenderingContext2D,
  town: WalkableTownStageDef,
  cycleLayer: TownCycleLayer,
  localPlayer: PackedPlayer | null,
  viewport: WorldBounds | undefined,
  nowMs: number,
  locale: 'en' | 'zh-CN',
): number {
  const time = nowMs * 0.001;
  let rendered = 0;

  for (let i = 0; i < town.npcSchedules.length; i++) {
    const schedule = town.npcSchedules[i]!;
    const pos = resolveTownNpcPosition(schedule, time);
    const wy = town.groundY + pos.z;
    if (isOutsideViewport(viewport, pos.x, wy - 32, 120, 120)) continue;

    drawTownNpcRig(ctx, schedule.npcId, pos.x, wy, pos.facing, time);
    rendered += 1;

    const nearHero =
      localPlayer !== null &&
      Math.hypot(localPlayer.x - pos.x, (localPlayer.z ?? 0) - pos.z) <= 155;
    const ambientPulse = Math.floor(time / 6 + i) % Math.max(1, town.npcSchedules.length) === 0;
    if (nearHero || ambientPulse) {
      const bark = selectTownNpcBark(schedule, cycleLayer, locale);
      const spec = NPC_VISUALS[schedule.npcId];
      drawNpcBarkBubble(ctx, pos.x, wy - spec.height - 20, bark);
    }
  }
  return rendered;
}
