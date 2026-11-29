import type { PackedEntity } from '@monkeys-law/shared';
import { describe, expect, it, vi } from 'vitest';
import { inferEntityVisualKind } from '../render/events/eventVisualInference.js';
import { drawPropOrEntity } from '../render/props/stagePickupDraw.js';

const fire: PackedEntity = {
  id: 'pve_mag_1',
  ownerModId: '__engine__',
  kind: 'magic_bolt',
  tag: 'magic_thorn_fire',
  x: 48,
  y: 91,
  z: 22,
  vx: -420,
  vy: -110,
  radius: 14,
  solid: false,
  color: '#F97316',
  emoji: '🔥',
  ttl: 1.1,
};

function canvas() {
  const methods = {
    globalAlpha: 1,
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    fillRect: vi.fn(),
    roundRect: vi.fn(),
    fillText: vi.fn(),
  };
  return { methods, ctx: methods as unknown as CanvasRenderingContext2D };
}

describe('authored engine projectiles', () => {
  it('dispatches native spells, enemy shots and weapon rounds by their packed origin and tag', () => {
    for (const [kind, tag, expected] of [
      ['magic_bolt', 'magic_thorn_fire', 'thorn_flame'],
      ['magic_bolt', 'magic_gale_lance', 'gale_blade'],
      ['magic_bolt', 'magic_lantern_script', 'spirit_ink'],
      ['magic_bolt', 'calligraphy_lash', 'spirit_ink'],
      ['magic_bolt', 'grand_ledger_rewrite', 'spirit_ink'],
      ['magic_bolt', 'magic_acid_splash', 'acid_splash'],
      ['dark_bolt', 'boiler_flame_lance', 'thorn_flame'],
      ['dark_bolt', 'bailiff_edict_seal', 'edict_scroll'],
      ['dark_bolt', 'dark_bolt', 'dark_wisp'],
      ['dark_bolt', 'sky_relay_bolt', 'electric_dart'],
      ['dark_bolt', 'pixel_cursor_lance', 'electric_dart'],
      ['volt_bolt', 'volt_bolt', 'electric_dart'],
      ['volt_bolt', 'syntax_dart', 'electric_dart'],
      ['slime_shot', 'slime_shot', 'slime_glob'],
      ['goblin_bomb', 'goblin_bomb', 'rivet_bomb'],
      ['goblin_bomb', 'weld_rivet_bomb', 'rivet_bomb'],
    ] as const) {
      expect(inferEntityVisualKind({ ...fire, kind, tag })).toBe(expected);
    }
  });

  it('uses the packed volley motif to distinguish fans which share the same projectile identity', () => {
    for (const [emoji, expected] of [
      ['🔥', 'thorn_flame'],
      ['❄️', 'frost_lance'],
      ['⚡', 'electric_dart'],
      ['🟣', 'dark_wisp'],
      ['📜', 'edict_scroll'],
      ['🖋️', 'spirit_ink'],
      ['🪈', 'gale_blade'],
      ['🪙', 'flying_coin'],
      ['⚔️', 'steel_sliver'],
    ] as const) {
      const volley = { ...fire, kind: 'dark_bolt', tag: 'boss_volley', emoji };
      expect(inferEntityVisualKind(volley)).toBe(expected);
      const { ctx, methods } = canvas();
      drawPropOrEntity(ctx, volley, 500);
      expect(methods.rotate).toHaveBeenCalledWith(Math.atan2(volley.vy, volley.vx));
      expect(methods.fill).toHaveBeenCalled();
      expect(methods.fillText).not.toHaveBeenCalled();
    }
  });

  it('renders distinct ink contours for fire, wind, ink, acid and slime at the projected position', () => {
    const shapes = new Set<string>();
    for (const [kind, tag] of [
      ['magic_bolt', 'magic_thorn_fire'],
      ['magic_bolt', 'magic_gale_lance'],
      ['magic_bolt', 'calligraphy_lash'],
      ['magic_bolt', 'magic_acid_splash'],
      ['slime_shot', 'slime_shot'],
    ] as const) {
      const { methods, ctx } = canvas();
      const ent = { ...fire, kind, tag, rotation: Math.PI / 3 };
      drawPropOrEntity(ctx, ent, 165, 'en', undefined, true);
      expect(methods.translate).toHaveBeenCalledWith(ent.x, ent.y + ent.z!);
      expect(methods.rotate.mock.calls).toEqual([[Math.atan2(ent.vy, ent.vx)]]);
      expect(methods.fillText).not.toHaveBeenCalled();
      expect(methods.fill).toHaveBeenCalled();
      shapes.add(JSON.stringify(methods.quadraticCurveTo.mock.calls));
    }
    expect(shapes.size).toBe(5);
  });

  it('draws the lit stage bomb during enemy bomb throws', () => {
    for (const tag of ['goblin_bomb', 'weld_rivet_bomb']) {
      const { methods, ctx } = canvas();
      drawPropOrEntity(ctx, { ...fire, kind: 'goblin_bomb', tag, emoji: '💣' }, 500);
      expect(methods.arc).toHaveBeenCalled();
      expect(methods.roundRect).toHaveBeenCalled();
      expect(methods.fillText).not.toHaveBeenCalled();
    }
  });

  it('tracks the changing flight tangent of an ink shot, falling back to facing at rest', () => {
    for (const [vx, vy, angle] of [
      [320, -230, Math.atan2(-230, 320)],
      [17, 180, Math.atan2(180, 17)],
      [0, 0, Math.PI],
    ] as const) {
      const { methods, ctx } = canvas();
      drawPropOrEntity(ctx, { ...fire, tag: 'grand_ledger_rewrite', vx, vy, dirX: -1 }, 650);
      expect(methods.rotate.mock.calls).toEqual([[angle]]);
    }
    const offscreen = canvas();
    drawPropOrEntity(offscreen.ctx, fire, 500, 'en', {
      left: 300,
      right: 800,
      top: 0,
      bottom: 240,
    });
    expect(offscreen.methods.save).not.toHaveBeenCalled();
  });

  it('preserves explicit visuals, custom silhouettes and unknown legacy entity glyphs', () => {
    expect(inferEntityVisualKind({ ...fire, visualKind: 'meteor' })).toBe('meteor');
    expect(inferEntityVisualKind({ ...fire, kind: 'unknown' })).toBe('generic');
    expect(inferEntityVisualKind({ ...fire, tag: 'unregistered' })).toBe('lightning_bolt');
    expect(inferEntityVisualKind({ ...fire, ownerModId: 'custom' })).toBe('lightning_bolt');
    const { methods, ctx } = canvas();
    const mod = {
      ...fire,
      kind: 'slime_shot',
      tag: 'slime_shot',
      ownerModId: 'custom',
      emoji: '🟢',
    };
    drawPropOrEntity(ctx, mod, 300);
    expect(methods.fillText).toHaveBeenCalledWith(mod.emoji, 0, 1);
  });
});
