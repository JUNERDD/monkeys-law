import type { ModCommand } from '@monkeys-law/shared';
import type { CuratedSoloRuleDefinition } from './types.js';

export function deterministicBossDropX(tick: number, seed: number, halfSpan: number): number {
  const phase = tick * 0.531 + (seed % 887) * 0.19;
  return Math.round(Math.sin(phase) * halfSpan);
}

/**
 * Curated PvE Boss Mutators (1..2): Gravity Crush Decree & Frostbite Drift Storm.
 */
export const CURATED_SOLO_PVE_BOSS_EARLY: readonly CuratedSoloRuleDefinition[] = [
  {
    id: 'boss_gravity_crush',
    kind: 'pve_boss',
    title: 'Gravity Crush Decree',
    titleZh: '泰坦重压敕令',
    monkeyPawNote:
      'Crushing gravity pins jumpers low while shockwave anvils hammer the boss arena!',
    monkeyPawNoteZh: '窒息重力压低全员跳跃弧线，同时震荡铁砧不断砸向首领战台！',
    category: 'physics',
    iconEmoji: '🪨',
    fairnessMode: 'symmetric',
    keywords: ['gravity', 'crush', 'anvil', 'heavy', '重压', '铁砧'],
    bossAffinities: ['warden_crag', 'thornveil', 'archon_null'],
    hooks: {
      onRoundStart: (_world, ctx) => {
        ctx.state['drops'] = 1;
        return [
          { type: 'setArenaRule', patch: { gravityY: 480, themeTint: '#334155' } },
          { type: 'setTeamMod', team: 'enemies', key: 'damageDealtMult', value: 1.18 },
          { type: 'setGlobalPlayerMod', key: 'badgeEmoji', value: '🪨' },
          {
            type: 'spawnEntity',
            id: ctx.nextEntityId('boss_anvil'),
            opts: {
              kind: 'boss_anvil',
              x: 0,
              y: -360,
              vx: 0,
              vy: 720,
              radius: 24,
              solid: true,
              bounciness: 0.3,
              color: '#64748B',
              emoji: '🪨',
              ttl: 3.5,
              tag: 'boss_anvil',
              visualKind: 'anvil',
              shape: 'rect',
              w: 56,
              h: 44,
              phase: 'active',
              label: 'CRUSH',
              labelZh: '重压',
            },
          },
          {
            type: 'announce',
            text: 'Gravity Crush! Heavy drops inbound!',
            textZh: '泰坦重压启动！小心高空坠砧！',
            tone: 'warning',
          },
          { type: 'playSfx', sfxId: 'gong' },
        ];
      },
      onTick: (world, ctx) => {
        const cmds: ModCommand[] = [];
        if (world.tick % 4 === 0) {
          for (const ent of world.entities) {
            if (ent.ownerModId === ctx.modId && ent.kind === 'boss_anvil') {
              cmds.push({ type: 'updateEntity', entityId: ent.id, patch: { vy: 720 } });
            }
          }
        }
        const drops = typeof ctx.state['drops'] === 'number' ? ctx.state['drops'] : 0;
        if (world.tick > 0 && world.tick % 54 === 0 && drops < 10) {
          ctx.state['drops'] = drops + 1;
          cmds.push({
            type: 'spawnEntity',
            id: ctx.nextEntityId('boss_anvil'),
            opts: {
              kind: 'boss_anvil',
              x: deterministicBossDropX(world.tick, ctx.matchSeed, 600),
              y: -360,
              vx: 0,
              vy: 720,
              radius: 24,
              solid: true,
              bounciness: 0.3,
              color: '#64748B',
              emoji: '🪨',
              ttl: 3.5,
              tag: 'boss_anvil',
              visualKind: 'anvil',
              shape: 'rect',
              w: 56,
              h: 44,
              phase: 'active',
            },
          });
        }
        return cmds;
      },
      onEntityHit: (ev) => {
        if (ev.entityKind !== 'boss_anvil' || ev.targetType !== 'player') return [];
        return [
          { type: 'addDamage', playerId: ev.targetId, delta: 11 },
          { type: 'applyImpulse', targetId: ev.targetId, ix: 0, iy: 260 },
          {
            type: 'spawnParticles',
            x: ev.x,
            y: ev.y,
            preset: 'shockwave',
            opts: { count: 10, color: '#F59E0B' },
          },
          { type: 'playSfx', sfxId: 'bonk', opts: { x: ev.x, y: ev.y, pitch: 0.8 } },
          { type: 'destroyEntity', entityId: ev.entityId },
        ];
      },
    },
  },
  {
    id: 'boss_frostbite_drift',
    kind: 'pve_boss',
    title: 'Frostbite Drift Storm',
    titleZh: '极寒滑冰风暴',
    monkeyPawNote:
      'Glacial ice coats every bridge while biting crosswinds send reckless brawlers skidding!',
    monkeyPawNoteZh: '极地寒冰封冻整座战桥，刺骨侧风让每个冲锋的斗士疯狂打滑！',
    category: 'physics',
    iconEmoji: '❄️',
    fairnessMode: 'symmetric',
    keywords: ['frost', 'ice', 'drift', 'slip', '寒冰', '打滑'],
    bossAffinities: ['cryovex', 'zephyr_aeris'],
    hooks: {
      onRoundStart: (_world, ctx) => {
        ctx.state['dir'] = 1;
        return [
          {
            type: 'setArenaRule',
            patch: { frictionMult: 0.18, gravityX: 160, themeTint: '#0C4A6E' },
          },
          { type: 'setGlobalPlayerMod', key: 'slippery', value: true },
          { type: 'setGlobalPlayerMod', key: 'speedMult', value: 1.16 },
          {
            type: 'spawnZone',
            id: ctx.nextZoneId('frost_l'),
            opts: {
              x: -360,
              y: 220,
              radius: 210,
              effect: 'ice',
              strength: 240,
              color: '#38BDF8',
              ttl: 60,
              tag: 'frost_left',
              visualKind: 'ice_sheet',
              shape: 'rect',
              w: 440,
              h: 58,
              phase: 'active',
            },
          },
          {
            type: 'spawnZone',
            id: ctx.nextZoneId('frost_r'),
            opts: {
              x: 360,
              y: 220,
              radius: 210,
              effect: 'ice',
              strength: 240,
              color: '#38BDF8',
              ttl: 60,
              tag: 'frost_right',
              visualKind: 'ice_sheet',
              shape: 'rect',
              w: 440,
              h: 58,
              phase: 'active',
            },
          },
          {
            type: 'announce',
            text: 'Frostbite Drift! Watch your footing!',
            textZh: '极寒滑冰风暴！小心脚下打滑！',
            tone: 'warning',
          },
          { type: 'playSfx', sfxId: 'slip' },
        ];
      },
      onTick: (world, ctx) => {
        if (world.tick <= 0 || world.tick % 135 !== 0) return [];
        const nextDir = ctx.state['dir'] === 1 ? -1 : 1;
        ctx.state['dir'] = nextDir;
        return [
          { type: 'setArenaRule', patch: { gravityX: nextDir * 180 } },
          {
            type: 'spawnParticles',
            x: 0,
            y: 60,
            preset: 'frost',
            opts: { count: 12, color: '#BAE6FD' },
          },
          { type: 'playSfx', sfxId: 'whoosh' },
        ];
      },
      onPlayerDash: (ev) => [
        {
          type: 'spawnParticles',
          x: ev.x,
          y: ev.y,
          preset: 'frost',
          opts: { count: 8, color: '#7DD3FC' },
        },
        { type: 'playSfx', sfxId: 'slip', opts: { x: ev.x, y: ev.y, pitch: 1.15 } },
      ],
    },
  },
];
