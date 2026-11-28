import type { ModCommand } from '@monkeys-law/shared';
import type { CuratedSoloRuleDefinition } from './types.js';

export function deterministicPvpDropX(tick: number, seed: number, halfSpan: number): number {
  const phase = tick * 0.61803398875 + (seed % 997) * 0.13;
  return Math.round(Math.sin(phase) * halfSpan);
}

/**
 * Curated Monkey's Paw PvP rules (1..4): physics, pinball, anvils, and frost rink.
 */
export const CURATED_SOLO_PVP_RULES_PRIMARY: readonly CuratedSoloRuleDefinition[] = [
  {
    id: 'low_gravity_meteors',
    kind: 'pvp',
    title: 'Moon-Jump Meteors',
    titleZh: '月球陨石狂潮',
    monkeyPawNote:
      'Low gravity turns every balcony into a launchpad while flaming meteors rain across the arena!',
    monkeyPawNoteZh: '低重力让每层阳台都化身跳台，同时炽热陨石从天而降席卷全场！',
    category: 'physics',
    iconEmoji: '☄️',
    fairnessMode: 'symmetric',
    keywords: ['moon', 'gravity', 'meteor', 'jump', 'float', 'space', '低重力', '月球', '陨石'],
    hooks: {
      onRoundStart: (_world, ctx) => {
        ctx.state['meteors'] = 0;
        return [
          { type: 'setArenaRule', patch: { gravityY: -780, themeTint: '#1E293B' } },
          { type: 'setGlobalPlayerMod', key: 'jumpMult', value: 1.42 },
          { type: 'setGlobalPlayerMod', key: 'bounciness', value: 1.45 },
          {
            type: 'announce',
            text: 'Moon-Jump Meteors! Low gravity and meteor rain active!',
            textZh: '月球陨石狂潮！低重力与陨石雨同步启动！',
            tone: 'hype',
          },
          { type: 'playSfx', sfxId: 'boing' },
        ];
      },
      onTick: (world, ctx) => {
        const spawned = typeof ctx.state['meteors'] === 'number' ? ctx.state['meteors'] : 0;
        if (world.tick <= 0 || world.tick % 48 !== 0 || spawned >= 14) return [];
        ctx.state['meteors'] = spawned + 1;
        return [
          {
            type: 'spawnEntity',
            id: ctx.nextEntityId('meteor'),
            opts: {
              kind: 'solo_meteor',
              x: deterministicPvpDropX(world.tick, ctx.matchSeed, 620),
              y: -360,
              vx: world.tick % 96 === 0 ? 90 : -90,
              vy: 680,
              radius: 22,
              solid: true,
              bounciness: 0.45,
              color: '#F97316',
              emoji: '☄️',
              ttl: 3.6,
              tag: 'solo_meteor',
              visualKind: 'meteor',
              shape: 'circle',
              phase: 'active',
            },
          },
        ];
      },
      onEntityHit: (ev) => {
        if (ev.entityKind !== 'solo_meteor' || ev.targetType !== 'player') return [];
        return [
          { type: 'addDamage', playerId: ev.targetId, delta: 11 },
          { type: 'applyImpulse', targetId: ev.targetId, ix: 0, iy: -240 },
          {
            type: 'spawnParticles',
            x: ev.x,
            y: ev.y,
            preset: 'flame',
            opts: { count: 12, color: '#FB923C' },
          },
          { type: 'screenShake', intensity: 0.35, durationSec: 0.14 },
          { type: 'playSfx', sfxId: 'boom', opts: { x: ev.x, y: ev.y } },
          { type: 'destroyEntity', entityId: ev.entityId },
        ];
      },
    },
  },
  {
    id: 'pinball_cage_chaos',
    kind: 'pvp',
    title: 'Pinball Cage Riot',
    titleZh: '弹球牢笼狂欢',
    monkeyPawNote:
      'Bouncy cage borders and four jumbo bumpers turn every clash into a high-speed pinball machine!',
    monkeyPawNoteZh: '高弹力牢笼边界搭配四座巨型弹球柱，让每次交锋都像在弹球机里疯狂反弹！',
    category: 'chaos',
    iconEmoji: '🎰',
    fairnessMode: 'symmetric',
    keywords: ['pinball', 'bounce', 'bumper', 'cage', 'wall', '弹球', '反弹', '牢笼'],
    hooks: {
      onRoundStart: (_world, ctx) => {
        const coords: readonly (readonly [number, number])[] = [
          [-500, 50],
          [500, 50],
          [-230, -140],
          [230, -140],
        ];
        const cmds: ModCommand[] = [
          { type: 'setArenaRule', patch: { bumpBorder: true, themeTint: '#312E81' } },
          { type: 'setGlobalPlayerMod', key: 'bounciness', value: 1.85 },
        ];
        for (const [x, y] of coords) {
          cmds.push({
            type: 'spawnEntity',
            id: ctx.nextEntityId('bumper'),
            opts: {
              kind: 'pinball_bumper',
              x,
              y,
              radius: 34,
              solid: true,
              bounciness: 1.9,
              color: '#F43F5E',
              emoji: '🔴',
              ttl: 60,
              tag: 'bumper',
              visualKind: 'pinball_bumper',
              shape: 'circle',
              phase: 'active',
            },
          });
        }
        cmds.push(
          {
            type: 'announce',
            text: 'Pinball Cage Riot! Ricochet chaos engaged!',
            textZh: '弹球牢笼狂欢！全场反弹大乱斗开启！',
            tone: 'hype',
          },
          { type: 'playSfx', sfxId: 'boing' },
        );
        return cmds;
      },
      onEntityHit: (ev) => {
        if (ev.entityKind !== 'pinball_bumper') return [];
        return [
          {
            type: 'spawnParticles',
            x: ev.x,
            y: ev.y,
            preset: 'ring',
            opts: { count: 10, color: '#F43F5E' },
          },
          { type: 'playSfx', sfxId: 'boing', opts: { x: ev.x, y: ev.y, pitch: 1.2 } },
          { type: 'screenShake', intensity: 0.3, durationSec: 0.12 },
        ];
      },
      onPlayerCollide: (ev) => [
        {
          type: 'spawnParticles',
          x: ev.x,
          y: ev.y,
          preset: 'sparks',
          opts: { count: 8, color: '#FACC15' },
        },
        { type: 'playSfx', sfxId: 'boing', opts: { x: ev.x, y: ev.y } },
      ],
    },
  },
  {
    id: 'falling_anvil_storm',
    kind: 'pvp',
    title: 'Falling Anvil Rain',
    titleZh: '天降铁砧风暴',
    monkeyPawNote:
      'Heavy cartoon anvils plummet across the decks, flattening fighters and rattling bridges!',
    monkeyPawNoteZh: '沉重卡通铁砧接连从天而降，压扁斗士并震颤整座战台石桥！',
    category: 'hazard',
    iconEmoji: '🪨',
    fairnessMode: 'symmetric',
    keywords: ['anvil', 'heavy', 'drop', 'rain', 'crush', '铁砧', '坠落', '砸'],
    hooks: {
      onRoundStart: (_world, ctx) => {
        ctx.state['anvils'] = 1;
        return [
          {
            type: 'spawnEntity',
            id: ctx.nextEntityId('anvil'),
            opts: {
              kind: 'solo_anvil',
              x: 0,
              y: -360,
              vx: 0,
              vy: 740,
              radius: 24,
              solid: true,
              bounciness: 0.3,
              color: '#475569',
              emoji: '🪨',
              ttl: 3.5,
              tag: 'solo_anvil',
              visualKind: 'anvil',
              shape: 'rect',
              w: 54,
              h: 42,
              phase: 'active',
            },
          },
          {
            type: 'announce',
            text: 'Falling Anvil Rain! Watch the skies!',
            textZh: '天降铁砧风暴！小心头顶坠物！',
            tone: 'warning',
          },
          { type: 'playSfx', sfxId: 'gong' },
        ];
      },
      onTick: (world, ctx) => {
        const cmds: ModCommand[] = [];
        if (world.tick % 4 === 0) {
          for (const ent of world.entities) {
            if (ent.ownerModId === ctx.modId && ent.kind === 'solo_anvil') {
              cmds.push({ type: 'updateEntity', entityId: ent.id, patch: { vy: 740 } });
            }
          }
        }
        const count = typeof ctx.state['anvils'] === 'number' ? ctx.state['anvils'] : 0;
        if (world.tick > 0 && world.tick % 45 === 0 && count < 14) {
          ctx.state['anvils'] = count + 1;
          cmds.push({
            type: 'spawnEntity',
            id: ctx.nextEntityId('anvil'),
            opts: {
              kind: 'solo_anvil',
              x: deterministicPvpDropX(world.tick, ctx.matchSeed + 17, 640),
              y: -360,
              vx: 0,
              vy: 740,
              radius: 24,
              solid: true,
              bounciness: 0.3,
              color: '#475569',
              emoji: '🪨',
              ttl: 3.5,
              tag: 'solo_anvil',
              visualKind: 'anvil',
              shape: 'rect',
              w: 54,
              h: 42,
              phase: 'active',
            },
          });
        }
        return cmds;
      },
      onEntityHit: (ev) => {
        if (ev.entityKind !== 'solo_anvil' || ev.targetType !== 'player') return [];
        return [
          { type: 'addDamage', playerId: ev.targetId, delta: 14 },
          { type: 'applyImpulse', targetId: ev.targetId, ix: 0, iy: 320 },
          {
            type: 'spawnParticles',
            x: ev.x,
            y: ev.y,
            preset: 'stars',
            opts: { count: 10, color: '#FACC15' },
          },
          { type: 'playSfx', sfxId: 'bonk', opts: { x: ev.x, y: ev.y, pitch: 0.85 } },
          { type: 'destroyEntity', entityId: ev.entityId },
        ];
      },
    },
  },
  {
    id: 'glacial_turbo_rink',
    kind: 'pvp',
    title: 'Glacial Turbo Rink',
    titleZh: '极寒涡轮冰场',
    monkeyPawNote:
      'Mirror-slick frost coats the floor while turbo boots send every dash skidding at wild speed!',
    monkeyPawNoteZh: '极地镜面冰层覆盖全场，涡轮靴让每次冲刺都化作高速漂移！',
    category: 'physics',
    iconEmoji: '❄️',
    fairnessMode: 'symmetric',
    keywords: ['ice', 'frost', 'slip', 'skate', 'speed', 'turbo', '冰', '滑', '加速'],
    hooks: {
      onRoundStart: (_world, ctx) => [
        { type: 'setArenaRule', patch: { frictionMult: 0.16, themeTint: '#0C4A6E' } },
        { type: 'setGlobalPlayerMod', key: 'slippery', value: true },
        { type: 'setGlobalPlayerMod', key: 'speedMult', value: 1.32 },
        {
          type: 'spawnZone',
          id: ctx.nextZoneId('ice'),
          opts: {
            x: 0,
            y: 210,
            radius: 240,
            effect: 'ice',
            strength: 240,
            color: '#38BDF8',
            ttl: 60,
            tag: 'glacial_sheet',
            visualKind: 'ice_sheet',
            shape: 'rect',
            w: 960,
            h: 64,
            phase: 'active',
          },
        },
        {
          type: 'announce',
          text: 'Glacial Turbo Rink! Hold onto your skates!',
          textZh: '极寒涡轮冰场！小心高速打滑！',
          tone: 'hype',
        },
        { type: 'playSfx', sfxId: 'slip' },
      ],
      onPlayerDash: (ev) => [
        { type: 'applyImpulse', targetId: ev.playerId, ix: ev.dirX * 140, iy: 0 },
        {
          type: 'spawnParticles',
          x: ev.x,
          y: ev.y,
          preset: 'frost',
          opts: { count: 9, color: '#7DD3FC' },
        },
        { type: 'playSfx', sfxId: 'slip', opts: { x: ev.x, y: ev.y, pitch: 1.15 } },
      ],
    },
  },
];
