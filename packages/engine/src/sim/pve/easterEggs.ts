import { ANNOUNCE_MAX_LEN, DT, getEasterEggDef, sanitizeText } from '@monkeys-law/shared';
import type { EasterEggId, OracleProphecySnapshot } from '@monkeys-law/shared';
import { pushCoalescedShake } from '../combat.js';
import { getStageSecretAlcoves } from '../stageLayouts.js';
import {
  findPlatform,
  findPlayer,
  getOrCreatePlayerTelemetry,
  isTelemetryTrackedActorId,
  type WorldState,
} from '../world.js';
import { BELT_MELEE_Z_TOLERANCE, isWithinZLane } from './beltScroll.js';
import {
  MERCY_COURIER_DROP_INTERVAL_SEC,
  MERCY_COURIER_DURATION_SEC,
  ORACLE_PROXIMITY_RADIUS,
  getActiveHeroPlayers,
  isTrueEndingEligible,
} from './campaignState.js';
import { dropLootBundle, grantHeroUltCharge } from './rewards.js';

export function unlockEasterEgg(
  world: WorldState,
  eggId: EasterEggId,
  discovererId?: string | null,
): boolean {
  const pve = world.pve;
  if (!pve) {
    return false;
  }
  const alreadyFound = pve.discoveredSecrets.includes(eggId);
  if (!alreadyFound) {
    pve.discoveredSecrets.push(eggId);
  }
  pve.trueEndingUnlocked = isTrueEndingEligible(pve.completedSideQuests, pve.discoveredSecrets);

  const heroId = discovererId ?? getActiveHeroPlayers(world)[0]?.id;
  if (heroId && isTelemetryTrackedActorId(world, heroId)) {
    getOrCreatePlayerTelemetry(world.telemetry, heroId).secretsDiscovered += 1;
  }

  const def = getEasterEggDef(eggId);
  world.events.push(
    { k: 'sfx', id: 'fanfare' },
    { k: 'voice', id: 'announce_easter_egg' },
    {
      k: 'announce',
      text: sanitizeText(`SECRET FOUND: ${def.name}!`, ANNOUNCE_MAX_LEN),
      textZh: sanitizeText(`发现隐藏彩蛋：${def.nameZh}！`, ANNOUNCE_MAX_LEN),
      tone: 'hype',
      icon: def.iconEmoji,
      voiceId: 'announce_easter_egg',
    },
  );
  pushCoalescedShake(world, 0.45, 200);
  return !alreadyFound;
}

function buildFallbackOracleProphecy(world: WorldState): OracleProphecySnapshot {
  const heroes = getActiveHeroPlayers(world);
  const leader = heroes[0];
  const leaderName = leader?.name ?? 'Champion';
  const diff = world.difficulty.toUpperCase();
  const secretsCount = world.pve?.discoveredSecrets.length ?? 0;
  return {
    title: 'Whisper of the Oracle',
    titleZh: '星象神谕碑的预言',
    text: sanitizeText(
      `Hear this, ${leaderName}: on ${diff} trial with ${secretsCount + 1} hidden truths unveiled, the Shattered Crown bends to unity!`,
      240,
    ),
    textZh: sanitizeText(
      `聆听星谕，${leaderName}：在 ${diff} 试炼与 ${secretsCount + 1} 枚秘宝见证之下，碎冠终将臣服于并肩之志！`,
      240,
    ),
    source: 'fallback',
  };
}

export function triggerOracleMonolith(
  world: WorldState,
  x: number,
  y: number,
  discovererId?: string | null,
): void {
  const pve = world.pve;
  if (!pve || pve.oracleTriggered) {
    return;
  }
  pve.oracleTriggered = true;
  pve.oracleProphecy = buildFallbackOracleProphecy(world);

  // +40% Ultimate Charge to all alive heroes & record heroes remembered by the Oracle across rewinds
  for (const hero of getActiveHeroPlayers(world)) {
    if (
      !pve.epochState.oracleRememberedHeroIds.includes(hero.fighterId) &&
      pve.epochState.oracleRememberedHeroIds.length < 10
    ) {
      pve.epochState.oracleRememberedHeroIds.push(hero.fighterId);
    }
    if (hero.lifecycle === 'ALIVE') {
      grantHeroUltCharge(world, hero, 40);
    }
  }
  world.events.push(
    { k: 'fx', preset: 'ultimate_aura', x, y, color: '#38BDF8', count: 7 },
    {
      k: 'float',
      text: 'ORACLE +40% ULT!',
      textZh: '神谕祝福 +40% 大招！',
      x,
      y: y - 34,
      color: '#38BDF8',
    },
  );
  unlockEasterEgg(world, 'easter_oracle_prophecy', discovererId);
  pve.pendingEffects.push({ type: 'PVE_ORACLE_TRIGGERED' });
}

export function triggerGoldenPawShrine(
  world: WorldState,
  x: number,
  y: number,
  discovererId?: string | null,
): void {
  const pve = world.pve;
  if (!pve || pve.goldenPawTriggered) {
    return;
  }
  pve.goldenPawTriggered = true;
  dropLootBundle(world, x, y, ['star_orb', 'ult_core', 'greatsword']);
  world.events.push(
    { k: 'fx', preset: 'star_burst', x, y, color: '#FACC15', count: 7 },
    {
      k: 'float',
      text: 'GOLDEN RELIC RAIN!',
      textZh: '黄金秘宝骤雨！',
      x,
      y: y - 36,
      color: '#FACC15',
    },
  );
  unlockEasterEgg(world, 'easter_golden_paw', discovererId);
}

export function stepEasterEggsPerTick(world: WorldState): void {
  const pve = world.pve;
  if (!pve) {
    return;
  }
  const heroes = getActiveHeroPlayers(world);

  // 1. Secret Referee Tea Room (driven by typed stageLayouts secretAlcoves metadata)
  if (!pve.tearoomTriggered) {
    const alcoves = getStageSecretAlcoves(world.arena.mapId);
    for (const alcove of alcoves) {
      if (alcove.id !== 'referee_tearoom') continue;
      const wall = findPlatform(world, alcove.wallPlatformId);
      if (!wall || wall.state !== 'broken') continue;
      for (const h of heroes) {
        if (h.lifecycle !== 'ALIVE') continue;
        const inX =
          (alcove.minX === undefined || h.x >= alcove.minX) &&
          (alcove.maxX === undefined || h.x <= alcove.maxX);
        const inY = h.y >= alcove.minY && h.y <= alcove.maxY;
        if (inX && inY) {
          pve.tearoomTriggered = true;
          dropLootBundle(world, alcove.stashX, alcove.stashY, ['railgun', 'katana', 'peach_heal']);
          unlockEasterEgg(world, 'easter_referee_tearoom', h.id);
          break;
        }
      }
      if (pve.tearoomTriggered) break;
    }
  }

  // 2. Oracle Monolith proximity check (frostpeak_glacier & astral_colosseum)
  if (!pve.oracleTriggered) {
    const monolith = world.arena.props.find((pr) => pr.anchorId === 'egg_oracle_monolith');
    if (monolith) {
      for (const h of heroes) {
        if (
          h.lifecycle === 'ALIVE' &&
          isWithinZLane(world, h.z, monolith.z, BELT_MELEE_Z_TOLERANCE) &&
          Math.hypot(h.x - monolith.x, h.y - monolith.y) <= ORACLE_PROXIMITY_RADIUS + h.radius
        ) {
          triggerOracleMonolith(world, monolith.x, monolith.y, h.id);
          break;
        }
      }
    }
  }

  // 3. Mercy for the Peach Courier (12s undamaged -> joins heroes & drops peach_heal every 10s)
  if (pve.mercyCourierId) {
    const courier = findPlayer(world, pve.mercyCourierId);
    if (!courier || courier.lifecycle !== 'ALIVE') {
      if (!pve.mercyCourierAllied) {
        pve.mercyCourierId = null;
      }
    } else if (!pve.mercyCourierAllied && !pve.mercyCourierDamaged) {
      pve.mercyCourierTimerSec += DT;
      if (pve.mercyCourierTimerSec >= MERCY_COURIER_DURATION_SEC) {
        pve.mercyCourierAllied = true;
        courier.team = 'heroes';
        courier.role = 'ally';
        pve.mercyCourierDropTimerSec = 1.0;
        unlockEasterEgg(world, 'easter_mercy_courier', heroes[0]?.id ?? null);
      }
    } else if (pve.mercyCourierAllied) {
      pve.mercyCourierDropTimerSec -= DT;
      if (pve.mercyCourierDropTimerSec <= 0) {
        pve.mercyCourierDropTimerSec = MERCY_COURIER_DROP_INTERVAL_SEC;
        dropLootBundle(world, courier.x, courier.y - 8, ['peach_heal']);
      }
    }
  }
}
