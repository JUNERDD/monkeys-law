import { PLAYER_COLORS } from '@monkeys-law/shared';
import type { FighterId } from '@monkeys-law/shared';

export interface AttractFighterSpec {
  readonly id: string;
  readonly name: string;
  readonly fighterId: FighterId;
  readonly color: string;
  readonly isBot: boolean;
  readonly score: number;
  readonly damagePct: number;
  readonly phaseOffset: number;
  readonly baseX: number;
  readonly roamX: number;
  readonly freqX: number;
  readonly jumpFreq: number;
  readonly attackBeat: number;
}

export const ATTRACT_FIGHTERS: readonly AttractFighterSpec[] = [
  {
    id: 'attract:bramble',
    name: 'Bramble',
    fighterId: 'bramble',
    color: PLAYER_COLORS[0],
    isBot: false,
    score: 4,
    damagePct: 42,
    phaseOffset: 0.3,
    baseX: -155,
    roamX: 195,
    freqX: 0.85,
    jumpFreq: 1.45,
    attackBeat: 0.12,
  },
  {
    id: 'attract:voltbean',
    name: 'Volt Bean',
    fighterId: 'voltbean',
    color: PLAYER_COLORS[1],
    isBot: false,
    score: 3,
    damagePct: 68,
    phaseOffset: 1.9,
    baseX: 150,
    roamX: 205,
    freqX: -0.96,
    jumpFreq: 1.72,
    attackBeat: 0.44,
  },
  {
    id: 'attract:aubergoliath',
    name: 'Aubergoliath',
    fighterId: 'aubergoliath',
    color: PLAYER_COLORS[4],
    isBot: true,
    score: 2,
    damagePct: 94,
    phaseOffset: 3.4,
    baseX: -245,
    roamX: 135,
    freqX: 0.62,
    jumpFreq: 1.05,
    attackBeat: 0.72,
  },
  {
    id: 'attract:peachy',
    name: 'Peachy',
    fighterId: 'peachy',
    color: PLAYER_COLORS[5],
    isBot: true,
    score: 2,
    damagePct: 28,
    phaseOffset: 4.8,
    baseX: 245,
    roamX: 155,
    freqX: -0.78,
    jumpFreq: 1.32,
    attackBeat: 0.88,
  },
];
