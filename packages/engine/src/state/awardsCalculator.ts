import { DT, quantize } from '@monkeys-law/shared';
import type { MatchAward } from '@monkeys-law/shared';
import type { PlayerState, WorldState } from '../sim/world.js';

function pickWinner(
  roster: readonly PlayerState[],
  scoreFn: (p: PlayerState) => number,
  tiebreakFn?: (p: PlayerState) => number,
): { readonly player: PlayerState; readonly value: number } {
  let best = roster[0]!;
  let bestScore = scoreFn(best);
  let bestTie = tiebreakFn ? tiebreakFn(best) : 0;

  for (let i = 1; i < roster.length; i++) {
    const candidate = roster[i];
    if (!candidate) {
      continue;
    }
    const s = scoreFn(candidate);
    const t = tiebreakFn ? tiebreakFn(candidate) : 0;
    if (s > bestScore || (s === bestScore && t > bestTie)) {
      best = candidate;
      bestScore = s;
      bestTie = t;
    }
  }
  return { player: best, value: bestScore };
}

export function computeMatchAwards(
  world: WorldState,
  roster: readonly PlayerState[],
): MatchAward[] {
  if (roster.length === 0) {
    return [];
  }

  const gravityWinner = pickWinner(roster, (p) => world.telemetry.byPlayer.get(p.id)?.falls ?? 0);
  const brawlerWinner = pickWinner(
    roster,
    (p) => Math.round(world.telemetry.byPlayer.get(p.id)?.damageDealt ?? 0),
    (p) => world.telemetry.byPlayer.get(p.id)?.kos ?? 0,
  );
  const chaosWinner = pickWinner(
    roster,
    (p) => world.telemetry.byPlayer.get(p.id)?.modEffectsTriggered ?? 0,
    (p) => world.telemetry.byPlayer.get(p.id)?.wishesSubmitted ?? 0,
  );
  const edgeWinner = pickWinner(roster, (p) =>
    quantize((world.telemetry.byPlayer.get(p.id)?.edgeTicks ?? 0) * DT, 10),
  );

  const chaosUsesEffects =
    (world.telemetry.byPlayer.get(chaosWinner.player.id)?.modEffectsTriggered ?? 0) > 0;
  const chaosStatVal = chaosUsesEffects
    ? chaosWinner.value
    : (world.telemetry.byPlayer.get(chaosWinner.player.id)?.wishesSubmitted ?? 0);

  return [
    {
      id: 'gravitys_favorite',
      title: "Gravity's Favorite",
      subtitle: 'Most enthusiastic visitor to the blast zones',
      iconEmoji: '🌋',
      winnerPlayerId: gravityWinner.player.id,
      winnerName: gravityWinner.player.name,
      statLabel: 'Blast-zone KOs taken',
      statValue: gravityWinner.value,
    },
    {
      id: 'dash_menace',
      title: 'Knockout Menace',
      subtitle: 'Turned Damage % into low-Earth orbit',
      iconEmoji: '💥',
      winnerPlayerId: brawlerWinner.player.id,
      winnerName: brawlerWinner.player.name,
      statLabel: 'Damage % dealt',
      statValue: brawlerWinner.value,
    },
    {
      id: 'chaos_architect',
      title: 'Chaos Architect',
      subtitle: 'Unleashed the wildest Monkey Paw rule mayhem',
      iconEmoji: '🐒',
      winnerPlayerId: chaosWinner.player.id,
      winnerName: chaosWinner.player.name,
      statLabel: chaosUsesEffects ? 'Mod chaos triggers' : 'Wishes cast',
      statValue: chaosStatVal,
    },
    {
      id: 'edge_walker',
      title: 'Ledge Legend',
      subtitle: 'Lived dangerously off-stage and lived to tell the tale',
      iconEmoji: '🩰',
      winnerPlayerId: edgeWinner.player.id,
      winnerName: edgeWinner.player.name,
      statLabel: 'Seconds off-stage',
      statValue: edgeWinner.value,
    },
  ];
}

export function computePveAwards(
  world: WorldState,
  roster: readonly PlayerState[],
  fallbackSecretsCount: number,
): MatchAward[] {
  if (roster.length === 0) {
    return [];
  }

  const bossSlayer = pickWinner(
    roster,
    (p) => Math.round(world.telemetry.byPlayer.get(p.id)?.bossDamageDealt ?? 0),
    (p) => Math.round(world.telemetry.byPlayer.get(p.id)?.damageDealt ?? 0),
  );
  const savior = pickWinner(
    roster,
    (p) => world.telemetry.byPlayer.get(p.id)?.teammateRevives ?? 0,
    (p) => world.telemetry.byPlayer.get(p.id)?.kos ?? 0,
  );
  const brawler = pickWinner(
    roster,
    (p) => Math.round(world.telemetry.byPlayer.get(p.id)?.damageDealt ?? 0),
    (p) => world.telemetry.byPlayer.get(p.id)?.kos ?? 0,
  );
  const secretsCount = world.pve?.discoveredSecrets.length ?? fallbackSecretsCount;
  const secretKeeper = pickWinner(
    roster,
    (p) => world.telemetry.byPlayer.get(p.id)?.secretsDiscovered ?? 0,
    (p) => (p.isHost ? 1 : 0),
  );
  const edgeWinner = pickWinner(roster, (p) =>
    quantize((world.telemetry.byPlayer.get(p.id)?.edgeTicks ?? 0) * DT, 10),
  );

  return [
    {
      id: 'boss_slayer',
      title: 'Boss Slayer',
      subtitle: 'Dealt devastating damage to the Syndicate bosses',
      iconEmoji: '👑',
      winnerPlayerId: bossSlayer.player.id,
      winnerName: bossSlayer.player.name,
      statLabel: 'Boss HP dealt',
      statValue: bossSlayer.value,
    },
    {
      id: 'team_savior',
      title: 'Squad Savior',
      subtitle: 'Pulled fallen teammates back into the fight',
      iconEmoji: '💖',
      winnerPlayerId: savior.player.id,
      winnerName: savior.player.name,
      statLabel: savior.value > 0 ? 'Teammate revives' : 'Enemies defeated',
      statValue:
        savior.value > 0
          ? savior.value
          : (world.telemetry.byPlayer.get(savior.player.id)?.kos ?? 0),
    },
    {
      id: 'dash_menace',
      title: 'Vanguard Striker',
      subtitle: 'Led the co-op assault across all 8 realms',
      iconEmoji: '💥',
      winnerPlayerId: brawler.player.id,
      winnerName: brawler.player.name,
      statLabel: 'Total damage dealt',
      statValue: brawler.value,
    },
    secretsCount > 0
      ? {
          id: 'keeper_of_secrets',
          title: 'Keeper of Secrets',
          subtitle: 'Uncovered hidden Easter eggs & the True Ending',
          iconEmoji: '🔮',
          winnerPlayerId: secretKeeper.player.id,
          winnerName: secretKeeper.player.name,
          statLabel: 'Secrets discovered',
          statValue: secretsCount,
        }
      : {
          id: 'edge_walker',
          title: 'Ledge Legend',
          subtitle: 'Lived dangerously off-stage and lived to tell the tale',
          iconEmoji: '🩰',
          winnerPlayerId: edgeWinner.player.id,
          winnerName: edgeWinner.player.name,
          statLabel: 'Seconds off-stage',
          statValue: edgeWinner.value,
        },
  ];
}
