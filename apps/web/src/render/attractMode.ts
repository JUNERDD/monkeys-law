import {
  BLAST_ZONE_DEFAULT,
  DEFAULT_MAP_ID,
  FIGHTER_BY_ID,
  GRAVITY_Y,
  R_BASE,
  R_MIN,
  clamp,
  getMapCatalogEntry,
} from '@monkeys-law/shared';
import type {
  PackedPlayer,
  PlayerActionState,
  SensoryEvent,
  ServerSnapshot,
} from '@monkeys-law/shared';
import {
  ATTRACT_FIGHTERS,
  ATTRACT_ITEMS,
  ATTRACT_PLATFORMS,
  buildAttractProps,
} from './attract/attractStageData.js';
import type { AttractFighterSpec } from './attract/attractStageData.js';

export interface AttractCamera {
  readonly centerX: number;
  readonly centerY: number;
  readonly scale: number;
}

/**
 * Computes grand side-view Crownhold Keep castle showcase framing for the Landing screen.
 */
export function getAttractCamera(width: number, height: number): AttractCamera {
  const stageW = 1320;
  const stageH = 700;
  const scale = clamp(Math.min(width / stageW, height / stageH), 0.45, 1.35);
  return {
    centerX: width * 0.5,
    centerY: height * 0.52,
    scale,
  };
}

let cachedMatchMediaFn: typeof window.matchMedia | null = null;
let cachedReducedMotionQuery: MediaQueryList | null = null;
let cachedReducedMotionValue = false;

/**
 * Safely checks `prefers-reduced-motion: reduce` in browser contexts (false in Node/SSR/tests),
 * caching the MediaQueryList and subscribing to change events to avoid per-frame DOM queries.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    cachedMatchMediaFn = null;
    cachedReducedMotionQuery = null;
    cachedReducedMotionValue = false;
    return false;
  }
  if (cachedMatchMediaFn !== window.matchMedia || cachedReducedMotionQuery === null) {
    cachedMatchMediaFn = window.matchMedia;
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    cachedReducedMotionQuery = mql;
    cachedReducedMotionValue = Boolean(mql?.matches);
    const onChange = (ev: MediaQueryListEvent) => {
      cachedReducedMotionValue = Boolean(ev.matches);
    };
    if (typeof mql?.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
    } else if (typeof mql?.addListener === 'function') {
      mql.addListener(onChange);
    }
  }
  return cachedReducedMotionValue;
}

function computeAttractKinematics(
  spec: AttractFighterSpec,
  t: number,
): { x: number; y: number; vx: number; vy: number; grounded: boolean; facing: 1 | -1 } {
  const ax = t * spec.freqX + spec.phaseOffset;
  const x = clamp(spec.baseX + Math.sin(ax) * spec.roamX, -380, 380);
  const vx = Math.cos(ax) * spec.roamX * spec.freqX;

  const hopCycle = (((t * spec.jumpFreq + spec.phaseOffset) % 2) + 2) % 2;
  const deckY = 119 - 22; // standing cleanly atop the stone fortress deck (y = 146 - 27 - 22 = 97)
  let y = deckY;
  let vy = 0;
  let grounded = true;

  if (hopCycle < 1.0) {
    // Crisp parabolic platform jump arc
    const arc = Math.sin(hopCycle * Math.PI);
    const height = 156 + (spec.fighterId === 'peachy' ? 38 : 0);
    y = deckY - arc * height;
    vy = -Math.cos(hopCycle * Math.PI) * height * Math.PI * spec.jumpFreq;
    grounded = arc < 0.04;
  }

  return {
    x,
    y,
    vx,
    vy,
    grounded,
    facing: vx >= 0 ? 1 : -1,
  };
}

/**
 * Generates a deterministic grand multi-tier Crownhold Keep castle duel showcase snapshot
 * (with destructible bridge, crates, explosive barrels, pillar & crystal) for the Landing screen.
 */
export function buildAttractSnapshot(
  nowMs: number,
  reducedMotion: boolean,
  locale: 'en' | 'zh-CN' = 'en',
): ServerSnapshot {
  const t = reducedMotion ? 1.4 : nowMs * 0.001;
  const cycleSec = 3.0;
  const cyclePhase = (t % cycleSec) / cycleSec;

  const players: PackedPlayer[] = ATTRACT_FIGHTERS.map((spec, idx) => {
    const kin = computeAttractKinematics(spec, t);
    const beatDelta = (cyclePhase - spec.attackBeat + 1) % 1;
    let actionState: PlayerActionState = kin.grounded
      ? Math.abs(kin.vx) > 25
        ? 'run'
        : 'idle'
      : kin.vy < 0
        ? 'jump'
        : 'fall';
    let chargeRatio = 0;

    if (!reducedMotion) {
      if (beatDelta < 0.08) {
        actionState = 'smash_charge';
        chargeRatio = clamp(beatDelta / 0.08, 0, 1);
      } else if (beatDelta < 0.16) {
        actionState = idx % 2 === 0 ? 'side_smash' : 'special';
      } else if (beatDelta > 0.5 && beatDelta < 0.58 && kin.grounded) {
        actionState = 'shield';
      }
    }

    const fighterDef = FIGHTER_BY_ID[spec.fighterId];
    const localizedName = locale === 'zh-CN' ? fighterDef.nameZh : fighterDef.name;

    return {
      id: spec.id,
      name: localizedName,
      color: spec.color,
      isBot: spec.isBot,
      isHost: idx === 0,
      connected: true,
      lifecycle: 'ALIVE',
      x: kin.x,
      y: kin.y,
      vx: kin.vx,
      vy: kin.vy,
      aimX: kin.facing,
      aimY: 0,
      radius: spec.fighterId === 'aubergoliath' ? 27 : 22,
      scale: 1,
      dashing: false,
      dashCooldownRatio: 0,
      abilityCooldownRatio: 0,
      fallProgress: 0,
      score: spec.score,
      badgeEmoji: null,
      invertControls: false,
      slippery: false,
      impulseImmune: false,
      fighterId: spec.fighterId,
      damagePct: spec.damagePct,
      stocks: 3,
      facing: kin.facing,
      grounded: kin.grounded,
      jumpsLeft: kin.grounded ? 1 : 0,
      actionState,
      actionTick: Math.floor(t * 30) % 20,
      attackDir: actionState === 'side_smash' ? 'forward' : null,
      shieldHp: 85,
      hitstunTicks: 0,
      invulnTicks: 0,
      chargeRatio,
      heldItem: null,
      heldItemUses: 0,
      koType: null,
    };
  });

  const mapCatalog = getMapCatalogEntry(DEFAULT_MAP_ID);

  return {
    tick: Math.floor(t * 30),
    roundTick: Math.floor(t * 30),
    phase: 'LOBBY_WARMUP',
    phaseTimeLeftSec: 0,
    round: 0,
    totalRounds: 5,
    arena: {
      mapId: DEFAULT_MAP_ID,
      blastZone: { ...BLAST_ZONE_DEFAULT },
      playableBounds: { ...mapCatalog.playableBounds },
      worldBounds: { ...mapCatalog.worldBounds },
      platforms: [...ATTRACT_PLATFORMS],
      props: buildAttractProps(t, reducedMotion),
      lavaY: null,
      suddenDeath: false,
      radius: R_BASE,
      baseRadius: R_BASE,
      minRadius: R_MIN,
      shrinkWarning: false,
      bumpBorder: false,
      gravityX: 0,
      gravityY: GRAVITY_Y,
      frictionMult: 1,
      themeTint: null,
    },
    players,
    entities: [...ATTRACT_ITEMS],
    zones: [],
    events: [],
  };
}

/**
 * Convenience localized attract snapshot helper matching `(nowMs, locale)` call sites.
 */
export function getAttractSnapshot(
  nowMs: number,
  locale: 'en' | 'zh-CN' = 'en',
  reducedMotion = false,
): ServerSnapshot {
  return buildAttractSnapshot(nowMs, reducedMotion, locale);
}

/**
 * Emits deterministic local arena smash/slash/spark/debris showcase bursts during Attract Mode.
 */
export function collectAttractBurstEvents(
  prevTimeSec: number,
  nextTimeSec: number,
  reducedMotion: boolean,
): readonly SensoryEvent[] {
  if (reducedMotion || nextTimeSec <= prevTimeSec) {
    return [];
  }
  const beatSec = 1.1;
  const prevBeat = Math.floor(prevTimeSec / beatSec);
  const nextBeat = Math.floor(nextTimeSec / beatSec);
  if (nextBeat <= prevBeat) {
    return [];
  }

  const fighter = ATTRACT_FIGHTERS[nextBeat % ATTRACT_FIGHTERS.length]!;
  const kin = computeAttractKinematics(fighter, nextTimeSec);
  const events: SensoryEvent[] = [
    {
      k: 'fx',
      preset: nextBeat % 2 === 0 ? 'slash' : 'shockwave',
      x: kin.x + kin.facing * 26,
      y: kin.y,
      count: 4,
      color: fighter.color,
    },
    {
      k: 'fx',
      preset: 'sparks',
      x: kin.x + kin.facing * 22,
      y: kin.y,
      count: 7,
      color: '#FFCA3A',
    },
  ];
  if (nextBeat % 3 === 0) {
    events.push({
      k: 'fx',
      preset: nextBeat % 6 === 0 ? 'debris_wood' : 'debris_stone',
      x: nextBeat % 6 === 0 ? 0 : -320,
      y: 122,
      count: 5,
    });
  }
  return events;
}
