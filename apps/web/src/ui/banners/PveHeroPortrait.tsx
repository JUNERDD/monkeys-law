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
  const [failedSources, setFailedSources] = useState<readonly string[]>([]);
  const archetypeArt = enemyKind ? ENEMY_ARCHETYPES[enemyKind]?.portraitPath : undefined;
  const showArchetype = Boolean(archetypeArt && !failedSources.includes(archetypeArt));
  const src = showArchetype ? archetypeArt : FIGHTER_BY_ID[fighterId]?.portraitPath;
  if (src && !failedSources.includes(src)) {
    return (
      <img
        {...resolveAssetImgProps(src)}
        alt={name}
        data-testid={
          showArchetype
            ? 'pve-allied-archetype-portrait'
            : CHALLENGER_ID_SET.has(fighterId)
              ? 'pve-challenger-portrait'
              : 'pve-hero-portrait'
        }
        className="va-party-art"
        data-faded={eliminated || undefined}
        onError={() => setFailedSources((previous) => [...previous, src])}
      />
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
      <PveHeroFaceArt fighterId={fighterId} accentColor={accentColor} eliminated={eliminated} />
    </svg>
  );
}
