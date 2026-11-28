import { DEFAULT_PVE_WEAPON_ID, PVE_KINGDOMS } from '@monkeys-law/shared';
import type {
  CampaignCycle,
  HeroPveProgress,
  TownCycleLayer,
  TownInteractivePropDef,
} from '@monkeys-law/shared';

export const DEFAULT_WALKABLE_HERO_PROGRESS: HeroPveProgress = {
  level: 1,
  xp: 0,
  xpToNext: 100,
  statPoints: 0,
  stats: { str: 1, mag: 1, def: 1, agi: 1 },
  equippedWeaponId: DEFAULT_PVE_WEAPON_ID,
  equippedCompanionId: null,
  unlockedWeaponIds: [DEFAULT_PVE_WEAPON_ID],
  unlockedCompanionIds: [],
  potions: 1,
  tonics: 0,
};

export const TOWN_KINGDOM_BY_ID = Object.fromEntries(PVE_KINGDOMS.map((k) => [k.id, k]));

export function resolveTownCycleLayer(cycle?: CampaignCycle): TownCycleLayer {
  if (cycle === 'chronicle_2') return 'cycle2_crisis';
  if (cycle === 'convergence_act5') return 'act5_convergence';
  return 'cycle1_veiled';
}

export function findNearbyWalkableProp(
  props: readonly TownInteractivePropDef[],
  playerX: number | undefined,
  cycleLayer: TownCycleLayer,
): TownInteractivePropDef | null {
  const visible = props.filter((p) => !p.cycleMask || p.cycleMask.includes(cycleLayer));
  if (visible.length === 0) return null;
  if (playerX === undefined || !Number.isFinite(playerX)) return visible[0] ?? null;
  let best: TownInteractivePropDef | null = null;
  let bestDist = Infinity;
  for (const prop of visible) {
    const dist = Math.abs(prop.x - playerX);
    if (dist <= prop.interactRadius && dist < bestDist) {
      bestDist = dist;
      best = prop;
    }
  }
  return best;
}
