import type { ModCommand } from '@monkeys-law/shared';
import type { CuratedSoloRuleDefinition } from './types.js';

/**
 * Curated Monkey's Paw PvP rules (5..8): crosswind, trampolines, fireworks, and karma crown.
 */
export const CURATED_SOLO_PVP_RULES_SECONDARY: readonly CuratedSoloRuleDefinition[] = [
  {
    id: 'hurricane_crosswind',
    kind: 'pvp',
    title: 'Hurricane Crosswind',
    titleZh: '飓风侧向狂吹',
    monkeyPawNote:
      'Howling crosswinds sweep every tower and abruptly reverse direction every four seconds!',
    monkeyPawNoteZh: '狂暴侧向飓风席卷整座高塔，而且每隔四秒就会突然反转风向！',
    category: 'physics',
    iconEmoji: '🌪️',
    fairnessMode: 'symmetric',
    keywords: ['wind', 'hurricane', 'gale', 'storm', 'blow', '风', '飓风', '风暴'],
    hooks: {
      onRoundStart: (_world, ctx) => {
        const zoneId = ctx.nextZoneId('gust');
        ctx.state['dir'] = 1;
        ctx.state['zoneId'] = zoneId;
        return [
          { type: 'setArenaRule', patch: { gravityX: 240, themeTint: '#0F172A' } },
          {
            type: 'spawnZone',
            id: zoneId,
            opts: {
              x: 0,
              y: 80,
              radius: 220,
              effect: 'repel',
              strength: 260,
              color: '#38BDF8',
              ttl: 60,
              tag: 'gust_core',
              visualKind: 'wind_tunnel',
              shape: 'rect',
              w: 1360,
              h: 340,
              dirX: 1,
              dirY: 0,
              phase: 'active',
            },
          },
          {
            type: 'announce',
            text: 'Hurricane Crosswind! Brace for shifting gales!',
            textZh: '飓风侧向狂吹！注意风向突变！',
            tone: 'warning',
          },
          { type: 'playSfx', sfxId: 'whoosh' },
        ];
      },
      onTick: (world, ctx) => {
        if (world.tick <= 0 || world.tick % 120 !== 0) return [];
        const nextDir = ctx.state['dir'] === 1 ? -1 : 1;
        const prevZoneId = typeof ctx.state['zoneId'] === 'string' ? ctx.state['zoneId'] : null;
        const nextZoneId = ctx.nextZoneId('gust');
        ctx.state['dir'] = nextDir;
        ctx.state['zoneId'] = nextZoneId;
        const cmds: ModCommand[] = [{ type: 'setArenaRule', patch: { gravityX: nextDir * 250 } }];
        if (prevZoneId) {
          cmds.push({ type: 'destroyZone', zoneId: prevZoneId });
        }
        cmds.push(
          {
            type: 'spawnZone',
            id: nextZoneId,
            opts: {
              x: 0,
              y: 80,
              radius: 220,
              effect: 'repel',
              strength: 260,
              color: '#38BDF8',
              ttl: 60,
              tag: 'gust_core',
              visualKind: 'wind_tunnel',
              shape: 'rect',
              w: 1360,
              h: 340,
              dirX: nextDir,
              dirY: 0,
              phase: 'active',
            },
          },
          {
            type: 'spawnParticles',
            x: 0,
            y: 60,
            preset: 'smoke',
            opts: { count: 12, color: '#BAE6FD' },
          },
          { type: 'playSfx', sfxId: 'whoosh' },
        );
        return cmds;
      },
    },
  },
  {
    id: 'trampoline_sky_party',
    kind: 'pvp',
    title: 'Sky Trampoline Park',
    titleZh: '冲天蹦床派对',
    monkeyPawNote:
      'Giant spring pads line the stage and every landed hit pops rivals sky-high for aerial brawls!',
    monkeyPawNoteZh: '巨型弹簧蹦床铺满舞台，每记命中都会把对手高高弹飞开启空战！',
    category: 'chaos',
    iconEmoji: '🎪',
    fairnessMode: 'symmetric',
    keywords: ['trampoline', 'spring', 'air', 'sky', 'fly', '蹦床', '弹簧', '空中'],
    hooks: {
      onRoundStart: (_world, ctx) => {
        const xs = [-420, 0, 420];
        const cmds: ModCommand[] = [{ type: 'setGlobalPlayerMod', key: 'jumpMult', value: 1.35 }];
        for (const x of xs) {
          cmds.push({
            type: 'spawnZone',
            id: ctx.nextZoneId('pad'),
            opts: {
              x,
              y: 220,
              radius: 120,
              effect: 'bouncy',
              strength: 380,
              color: '#EC4899',
              ttl: 60,
              tag: 'trampoline_pad',
              visualKind: 'trampoline_pad',
              shape: 'rect',
              w: 180,
              h: 44,
              phase: 'active',
            },
          });
        }
        cmds.push(
          {
            type: 'announce',
            text: 'Sky Trampoline Park! Keep your eyes aloft!',
            textZh: '冲天蹦床派对！全员起飞空战！',
            tone: 'hype',
          },
          { type: 'playSfx', sfxId: 'boing' },
        );
        return cmds;
      },
      onPlayerHit: (ev) => [
        { type: 'applyImpulse', targetId: ev.targetId, ix: 0, iy: -180 },
        {
          type: 'spawnParticles',
          x: ev.x,
          y: ev.y,
          preset: 'stars',
          opts: { count: 8, color: '#F472B6' },
        },
        { type: 'playSfx', sfxId: 'boing', opts: { x: ev.x, y: ev.y, pitch: 1.1 } },
      ],
    },
  },
  {
    id: 'heavy_smash_fireworks',
    kind: 'pvp',
    title: 'Fireworks Slugfest',
    titleZh: '烟花重击盛宴',
    monkeyPawNote:
      'Supercharged strikes unleash radial fireworks shockwaves and rapid Ultimate meter bursts!',
    monkeyPawNoteZh: '强化重击命中即引爆环形烟花冲击波，同时加速终极大招充能！',
    category: 'power',
    iconEmoji: '🎇',
    fairnessMode: 'symmetric',
    keywords: ['firework', 'smash', 'boom', 'explode', 'power', 'damage', '烟花', '重击', '爆炸'],
    hooks: {
      onRoundStart: () => [
        { type: 'setGlobalPlayerMod', key: 'damageDealtMult', value: 1.3 },
        { type: 'setGlobalPlayerMod', key: 'knockbackTakenMult', value: 1.2 },
        { type: 'setGlobalPlayerMod', key: 'badgeEmoji', value: '🎇' },
        {
          type: 'announce',
          text: 'Fireworks Slugfest! Heavy strikes pack shockwaves!',
          textZh: '烟花重击盛宴！每次重击都自带冲击波！',
          tone: 'hype',
        },
        { type: 'playSfx', sfxId: 'fanfare' },
      ],
      onPlayerHit: (ev) => {
        const heavy = ev.damageDealt >= 14;
        const cmds: ModCommand[] = [
          { type: 'addUltimateCharge', playerId: ev.attackerId, delta: 6 },
          {
            type: 'spawnParticles',
            x: ev.x,
            y: ev.y,
            preset: heavy ? 'shockwave' : 'sparks',
            opts: { count: heavy ? 14 : 8, color: heavy ? '#F97316' : '#FACC15' },
          },
        ];
        if (heavy) {
          cmds.push(
            {
              type: 'applyRadialForce',
              x: ev.x,
              y: ev.y,
              radius: 180,
              strength: 260,
              opts: { excludePlayerId: ev.attackerId, affectEntities: true },
            },
            { type: 'screenShake', intensity: 0.45, durationSec: 0.18 },
            { type: 'playSfx', sfxId: 'boom', opts: { x: ev.x, y: ev.y } },
          );
        } else {
          cmds.push({ type: 'playSfx', sfxId: 'bonk', opts: { x: ev.x, y: ev.y } });
        }
        return cmds;
      },
    },
  },
  {
    id: 'karma_crown_bounty',
    kind: 'pvp',
    title: 'Karma Crown Bounty',
    titleZh: '因果王冠悬赏',
    monkeyPawNote:
      'The match leader wears a cursed crown taking extra knockback while challengers surge faster!',
    monkeyPawNoteZh: '全场领先者将戴上诅咒王冠承受更高击飞，落后斗士则获得极速追击！',
    category: 'karma',
    iconEmoji: '👑',
    fairnessMode: 'symmetric',
    keywords: ['crown', 'karma', 'leader', 'bounty', 'comeback', '王冠', '因果', '领先'],
    hooks: {
      onRoundStart: (_world, ctx) => [
        {
          type: 'spawnZone',
          id: ctx.nextZoneId('beacon'),
          opts: {
            x: 0,
            y: 120,
            radius: 140,
            effect: 'speed',
            strength: 220,
            color: '#FACC15',
            ttl: 60,
            tag: 'crown_beacon',
            visualKind: 'overdrive_beacon',
            shape: 'circle',
            phase: 'active',
          },
        },
        {
          type: 'announce',
          text: 'Karma Crown Bounty! Heavy rests the leading crown!',
          textZh: '因果王冠悬赏！领先者小心成为全场焦点！',
          tone: 'karma',
        },
        { type: 'playSfx', sfxId: 'gong' },
      ],
      onTick: (world) => {
        if (world.tick <= 0 || world.tick % 60 !== 0) return [];
        const alive = world.players.filter((p) => p.alive);
        if (alive.length < 2) return [];
        let leader = alive[0]!;
        for (let i = 1; i < alive.length; i++) {
          const cand = alive[i]!;
          if (
            cand.score > leader.score ||
            (cand.score === leader.score && cand.damagePct < leader.damagePct)
          ) {
            leader = cand;
          }
        }
        const cmds: ModCommand[] = [
          {
            type: 'setPlayerMod',
            playerId: leader.id,
            key: 'badgeEmoji',
            value: '👑',
            durationSec: 2.5,
          },
          {
            type: 'setPlayerMod',
            playerId: leader.id,
            key: 'knockbackTakenMult',
            value: 1.32,
            durationSec: 2.5,
          },
        ];
        for (const p of alive) {
          if (p.id !== leader.id) {
            cmds.push(
              {
                type: 'setPlayerMod',
                playerId: p.id,
                key: 'speedMult',
                value: 1.18,
                durationSec: 2.5,
              },
              { type: 'addUltimateCharge', playerId: p.id, delta: 5 },
            );
          }
        }
        return cmds;
      },
      onPlayerOut: (ev) => [
        {
          type: 'spawnParticles',
          x: ev.x,
          y: ev.y,
          preset: 'confetti',
          opts: { count: 14, color: '#FACC15' },
        },
        { type: 'screenShake', intensity: 0.35, durationSec: 0.15 },
        { type: 'playSfx', sfxId: 'fanfare', opts: { x: ev.x, y: ev.y } },
      ],
    },
  },
];
