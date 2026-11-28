import type { ModCommand } from '@monkeys-law/shared';
import { deterministicBossDropX } from './curatedRulesPveEarly.js';
import type { CuratedSoloRuleDefinition } from './types.js';

/**
 * Curated PvE Boss Mutators (3..4): Molten Crucible Surge & Overclock Vortex.
 */
export const CURATED_SOLO_PVE_BOSS_LATE: readonly CuratedSoloRuleDefinition[] = [
  {
    id: 'boss_molten_crucible',
    kind: 'pve_boss',
    title: 'Molten Crucible Surge',
    titleZh: '熔岩坩埚喷涌',
    monkeyPawNote:
      'Superheated magma vents launch fighters skyward while fiery meteors hammer the arena!',
    monkeyPawNoteZh: '过热熔岩喷口将斗士冲向高空，炽热陨石同时猛砸整座舞台！',
    category: 'hazard',
    iconEmoji: '🌋',
    fairnessMode: 'symmetric',
    keywords: ['molten', 'magma', 'fire', 'lava', 'meteor', '熔岩', '火山'],
    bossAffinities: ['cinder_ignis', 'maelstrom'],
    hooks: {
      onRoundStart: (_world, ctx) => {
        ctx.state['meteors'] = 1;
        return [
          { type: 'setArenaRule', patch: { themeTint: '#7C2D12' } },
          { type: 'setGlobalPlayerMod', key: 'damageDealtMult', value: 1.2 },
          {
            type: 'spawnZone',
            id: ctx.nextZoneId('vent_l'),
            opts: {
              x: -360,
              y: 215,
              radius: 130,
              effect: 'bouncy',
              strength: 380,
              color: '#EA580C',
              ttl: 60,
              tag: 'magma_vent_l',
              visualKind: 'magma_vent',
              shape: 'column',
              w: 170,
              h: 72,
              phase: 'active',
            },
          },
          {
            type: 'spawnZone',
            id: ctx.nextZoneId('vent_r'),
            opts: {
              x: 360,
              y: 215,
              radius: 130,
              effect: 'bouncy',
              strength: 380,
              color: '#EA580C',
              ttl: 60,
              tag: 'magma_vent_r',
              visualKind: 'magma_vent',
              shape: 'column',
              w: 170,
              h: 72,
              phase: 'active',
            },
          },
          {
            type: 'spawnEntity',
            id: ctx.nextEntityId('boss_meteor'),
            opts: {
              kind: 'boss_meteor',
              x: 120,
              y: -360,
              vx: -80,
              vy: 690,
              radius: 22,
              solid: true,
              bounciness: 0.45,
              color: '#F97316',
              emoji: '☄️',
              ttl: 3.5,
              tag: 'boss_meteor',
              visualKind: 'meteor',
              shape: 'circle',
              phase: 'active',
            },
          },
          {
            type: 'announce',
            text: 'Molten Surge! Magma vents erupting!',
            textZh: '熔岩喷涌！火山裂隙与陨石齐发！',
            tone: 'warning',
          },
          { type: 'playSfx', sfxId: 'boom' },
        ];
      },
      onTick: (world, ctx) => {
        const cmds: ModCommand[] = [];
        if (world.tick % 4 === 0) {
          for (const ent of world.entities) {
            if (ent.ownerModId === ctx.modId && ent.kind === 'boss_meteor') {
              cmds.push({ type: 'updateEntity', entityId: ent.id, patch: { vy: 690 } });
            }
          }
        }
        const count = typeof ctx.state['meteors'] === 'number' ? ctx.state['meteors'] : 0;
        if (world.tick > 0 && world.tick % 58 === 0 && count < 10) {
          ctx.state['meteors'] = count + 1;
          cmds.push({
            type: 'spawnEntity',
            id: ctx.nextEntityId('boss_meteor'),
            opts: {
              kind: 'boss_meteor',
              x: deterministicBossDropX(world.tick, ctx.matchSeed + 31, 620),
              y: -360,
              vx: world.tick % 116 === 0 ? 75 : -75,
              vy: 690,
              radius: 22,
              solid: true,
              bounciness: 0.45,
              color: '#F97316',
              emoji: '☄️',
              ttl: 3.5,
              tag: 'boss_meteor',
              visualKind: 'meteor',
              shape: 'circle',
              phase: 'active',
            },
          });
        }
        return cmds;
      },
      onEntityHit: (ev) => {
        if (ev.entityKind !== 'boss_meteor' || ev.targetType !== 'player') return [];
        return [
          { type: 'addDamage', playerId: ev.targetId, delta: 10 },
          { type: 'applyImpulse', targetId: ev.targetId, ix: 0, iy: -220 },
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
    id: 'boss_overclock_vortex',
    kind: 'pve_boss',
    title: 'Overclock Vortex',
    titleZh: '超频引力漩涡',
    monkeyPawNote:
      'A pulsing gravity core bends mid-air trajectories while abilities recharge at turbo speed!',
    monkeyPawNoteZh: '脉冲引力核心扭曲半空轨迹，同时全员技能充能全面超频！',
    category: 'chaos',
    iconEmoji: '⚡',
    fairnessMode: 'symmetric',
    keywords: ['vortex', 'overclock', 'lightning', 'glitch', '漩涡', '超频', '雷电'],
    bossAffinities: ['glitch_nine', 'archon_null', 'maelstrom'],
    hooks: {
      onRoundStart: (_world, ctx) => [
        { type: 'setArenaRule', patch: { themeTint: '#3B0764' } },
        { type: 'setGlobalPlayerMod', key: 'dashCooldownMult', value: 0.72 },
        {
          type: 'spawnZone',
          id: ctx.nextZoneId('vortex'),
          opts: {
            x: 0,
            y: -40,
            radius: 170,
            effect: 'gravity',
            strength: 240,
            color: '#A855F7',
            ttl: 60,
            tag: 'overclock_vortex',
            visualKind: 'gravity_vortex',
            shape: 'circle',
            phase: 'active',
          },
        },
        {
          type: 'announce',
          text: 'Overclock Vortex! Gravity pulse engaged!',
          textZh: '超频引力漩涡！脉冲引力场启动！',
          tone: 'hype',
        },
        { type: 'playSfx', sfxId: 'zap' },
      ],
      onTick: (world) => {
        if (world.tick <= 0 || world.tick % 90 !== 0) return [];
        const inward = (world.tick / 90) % 2 === 0;
        return [
          {
            type: 'applyRadialForce',
            x: 0,
            y: -40,
            radius: 260,
            strength: inward ? -240 : 260,
            opts: { affectEntities: true },
          },
          {
            type: 'spawnParticles',
            x: 0,
            y: -40,
            preset: 'lightning',
            opts: { count: 12, color: '#C084FC' },
          },
          { type: 'screenShake', intensity: 0.3, durationSec: 0.12 },
          { type: 'playSfx', sfxId: 'zap' },
        ];
      },
      onPlayerAbility: (ev) => [
        { type: 'addUltimateCharge', playerId: ev.playerId, delta: 5 },
        {
          type: 'spawnParticles',
          x: ev.x,
          y: ev.y,
          preset: 'lightning',
          opts: { count: 8, color: '#E879F9' },
        },
      ],
    },
  },
];
