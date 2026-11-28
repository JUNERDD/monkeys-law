import { CHALLENGER_FIGHTER_IDS, ENEMY_ARCHETYPES, FIGHTER_BY_ID } from '@monkeys-law/shared';
import type { EnemyArchetypeId, FighterId } from '@monkeys-law/shared';
import { useState } from 'react';
import type { JSX } from 'react';
import { resolveAssetImgProps } from '../../render/assetUrl.js';
import { PveHeroFaceArt } from './PveCoreHeroFaceArt.js';

const CHALLENGER_ID_SET: ReadonlySet<string> = new Set<string>(CHALLENGER_FIGHTER_IDS);

export interface PveHeroPortraitProps {
  readonly fighterId: FighterId;
  readonly enemyKind?: EnemyArchetypeId;
  readonly accentColor: string;
  readonly name: string;
  readonly eliminated?: boolean;
}

export function PveHeroPortrait({
  fighterId,
  enemyKind,
  accentColor,
  name,
  eliminated = false,
}: PveHeroPortraitProps): JSX.Element {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const alliedArchetype = enemyKind ? ENEMY_ARCHETYPES[enemyKind] : undefined;
  if (alliedArchetype?.portraitPath && failedSrc !== alliedArchetype.portraitPath) {
    return (
      <div
        data-testid="pve-allied-archetype-portrait"
        className={`relative h-full w-full bg-[#2A221C] ${eliminated ? 'opacity-50 grayscale' : ''}`}
        style={{
          background: `radial-gradient(circle at 50% 34%, ${accentColor}44 0%, #2A221C 72%, #181412 100%)`,
        }}
      >
        <img
          {...resolveAssetImgProps(alliedArchetype.portraitPath)}
          alt={name}
          onError={() => setFailedSrc(alliedArchetype.portraitPath ?? null)}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }
  const challengerPortrait = CHALLENGER_ID_SET.has(fighterId)
    ? FIGHTER_BY_ID[fighterId]?.portraitPath
    : undefined;
  if (challengerPortrait && failedSrc !== challengerPortrait) {
    return (
      <div
        data-testid="pve-challenger-portrait"
        className={`relative h-full w-full bg-[#2A221C] ${eliminated ? 'opacity-50 grayscale' : ''}`}
        style={{
          background: `radial-gradient(circle at 50% 34%, ${accentColor}44 0%, #2A221C 72%, #181412 100%)`,
        }}
      >
        <img
          {...resolveAssetImgProps(challengerPortrait)}
          alt={name}
          onError={() => setFailedSrc(challengerPortrait)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }
  return (
    <svg
      role="img"
      aria-label={name}
      data-testid="pve-hero-cel-portrait"
      viewBox="0 0 48 48"
      className="h-full w-full"
    >
      {/* Flat 2-tone cel backdrop inside portrait frame */}
      <rect x="0" y="0" width="48" height="48" fill="#2A221C" />
      <path d="M0 0 H48 V22 Q24 16 0 24 Z" fill={accentColor} fillOpacity="0.28" />
      <PveHeroFaceArt fighterId={fighterId} accentColor={accentColor} eliminated={eliminated} />
    </svg>
  );
}
