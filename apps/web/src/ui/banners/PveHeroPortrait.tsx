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
  readonly compact?: boolean;
}

export function PveHeroPortrait({
  fighterId,
  enemyKind,
  accentColor,
  name,
  eliminated = false,
  compact = false,
}: PveHeroPortraitProps): JSX.Element {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const alliedPortrait = enemyKind ? ENEMY_ARCHETYPES[enemyKind]?.portraitPath : undefined;
  const challengerPortrait = CHALLENGER_ID_SET.has(fighterId)
    ? FIGHTER_BY_ID[fighterId]?.portraitPath
    : undefined;
  const showAlly = Boolean(alliedPortrait && failedSrc !== alliedPortrait);
  const src = showAlly ? alliedPortrait : challengerPortrait;
  // Draw the 3px inner corners into the tint so repainting the HUD never clips the face paths.
  const corner = (3 * 48) / (compact ? 24 : 42);
  const topRight = 48 - corner;
  const arc = `A${corner} ${corner} 0 0 1`;
  const backdrop = (
    <path
      d={`M0 ${corner} ${arc} ${corner} 0 H${topRight} ${arc} 48 ${corner} V22 Q24 16 0 24 Z`}
      fill={accentColor}
      fillOpacity="0.28"
    />
  );
  if (src && failedSrc !== src) {
    return (
      <div
        data-testid={showAlly ? 'pve-allied-archetype-portrait' : 'pve-challenger-portrait'}
        className={`relative h-full w-full rounded-[3px] bg-[#2A221C] ${eliminated ? 'opacity-50 grayscale' : ''}`}
      >
        <svg aria-hidden="true" viewBox="0 0 48 48" className="absolute inset-0 h-full w-full">
          {backdrop}
        </svg>
        <img
          {...resolveAssetImgProps(src)}
          alt={name}
          onError={() => setFailedSrc(src)}
          className={`relative h-full w-full rounded-[3px] ${showAlly ? 'object-contain' : 'object-cover'}`}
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
      {backdrop}
      <PveHeroFaceArt fighterId={fighterId} accentColor={accentColor} eliminated={eliminated} />
    </svg>
  );
}
