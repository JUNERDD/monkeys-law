import { ENEMY_ARCHETYPES } from '@monkeys-law/shared';
import type { EnemyArchetypeId, FighterId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { resolveAssetImgProps } from '../../render/assetUrl.js';
import { PveChallengerFaceArt } from './PveChallengerFaceArt.js';

export interface PveHeroPortraitProps {
  readonly fighterId: FighterId;
  readonly enemyKind?: EnemyArchetypeId;
  readonly accentColor: string;
  readonly name: string;
  readonly eliminated?: boolean;
}

function CartoonEyes({
  eliminated,
  angry = false,
  y = 28,
}: {
  readonly eliminated: boolean;
  readonly angry?: boolean;
  readonly y?: number;
}): JSX.Element {
  if (eliminated) {
    return (
      <g stroke="#181412" strokeWidth="3" strokeLinecap="round">
        <path d={`M15 ${y - 4} L22 ${y + 3} M22 ${y - 4} L15 ${y + 3}`} />
        <path d={`M28 ${y - 4} L35 ${y + 3} M35 ${y - 4} L28 ${y + 3}`} />
      </g>
    );
  }
  return (
    <g>
      <circle cx="19.5" cy={y} r="4.6" fill="#FFFDF5" stroke="#181412" strokeWidth="2.3" />
      <circle cx="31.5" cy={y} r="4.6" fill="#FFFDF5" stroke="#181412" strokeWidth="2.3" />
      <circle cx="20.7" cy={y} r="2.2" fill="#181412" />
      <circle cx="32.7" cy={y} r="2.2" fill="#181412" />
      <circle cx="19.6" cy={y - 1.3} r="0.9" fill="#FFFFFF" />
      <circle cx="31.6" cy={y - 1.3} r="0.9" fill="#FFFFFF" />
      {angry && (
        <path
          d={`M14 ${y - 6.5} L23.5 ${y - 3} M37 ${y - 6.5} L27.5 ${y - 3}`}
          stroke="#181412"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      )}
    </g>
  );
}

function HeroFaceArt({
  fighterId,
  accentColor,
  eliminated,
}: {
  readonly fighterId: FighterId;
  readonly accentColor: string;
  readonly eliminated: boolean;
}): JSX.Element {
  switch (fighterId) {
    case 'bramble':
      return (
        <g>
          {/* Berry knight silhouette + cel shadow */}
          <path
            d="M24 12 C40 13, 40 36, 24 44 C8 36, 8 13, 24 12 Z"
            fill={accentColor || '#FF595E'}
            stroke="#181412"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path
            d="M21 13.5 C10 15, 10 35, 24 42.5 C16 35, 16 20, 21 13.5 Z"
            fill="#B4232A"
            fillOpacity="0.82"
          />
          <ellipse
            cx="14.5"
            cy="24"
            rx="1.7"
            ry="1.1"
            fill="#FEF08A"
            transform="rotate(24 14.5 24)"
          />
          <ellipse cx="17" cy="34" rx="1.7" ry="1.1" fill="#FEF08A" transform="rotate(20 17 34)" />
          <ellipse
            cx="34.5"
            cy="34"
            rx="1.7"
            ry="1.1"
            fill="#FEF08A"
            transform="rotate(-18 34.5 34)"
          />
          <ellipse cx="32" cy="18.5" rx="3.2" ry="1.7" fill="#FFFFFF" fillOpacity="0.65" />
          {/* Leafy knight plume */}
          <path
            d="M12 16 L16 6.5 L22 12 L26 5 L31 12 L36.5 8 L35 16 Z"
            fill="#43A047"
            stroke="#181412"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <CartoonEyes eliminated={eliminated} y={27.5} />
        </g>
      );
    case 'voltbean':
      return (
        <g>
          <ellipse
            cx="24"
            cy="27"
            rx="15.5"
            ry="17.5"
            fill={accentColor || '#00BBF9'}
            stroke="#181412"
            strokeWidth="2.8"
          />
          <path d="M18 11 C9 15, 8 36, 20 43 C14 34, 14 19, 18 11 Z" fill="#0284C7" />
          <ellipse cx="32" cy="16.5" rx="2.8" ry="1.6" fill="#FFFFFF" fillOpacity="0.65" />
          {/* Aviator goggles strap + cel yellow lenses */}
          <rect
            x="8.5"
            y="14"
            width="31"
            height="6"
            rx="2"
            fill="#2B2420"
            stroke="#181412"
            strokeWidth="2.2"
          />
          <circle cx="19" cy="17" r="4.8" fill="#FFE14D" stroke="#181412" strokeWidth="2.3" />
          <circle cx="31" cy="17" r="4.8" fill="#FFE14D" stroke="#181412" strokeWidth="2.3" />
          <circle cx="20.4" cy="15.6" r="1.4" fill="#FFFDF5" />
          <circle cx="32.4" cy="15.6" r="1.4" fill="#FFFDF5" />
          <CartoonEyes eliminated={eliminated} y={29.5} />
        </g>
      );
    case 'aubergoliath':
      return (
        <g>
          <path
            d="M24 11 C36 12, 41 25, 39 36 C36 44, 12 44, 9 36 C7 25, 12 12, 24 11 Z"
            fill={accentColor || '#9B5DE5'}
            stroke="#181412"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path
            d="M21 12.5 C12 14, 9 26, 11 36 C13 41, 19 42, 18 35 C15 27, 17 18, 21 12.5 Z"
            fill="#7138B8"
          />
          <ellipse cx="31" cy="19" rx="3.1" ry="1.8" fill="#FFFFFF" fillOpacity="0.58" />
          {/* Green calyx crown */}
          <path
            d="M14 15 L18 8.5 L24 5.5 L30 8.5 L34 15 Q24 18 14 15 Z"
            fill="#38B000"
            stroke="#181412"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <CartoonEyes eliminated={eliminated} angry y={28.5} />
        </g>
      );
    case 'peachy':
      return (
        <g>
          {/* Acrobat pink scarf collar */}
          <path
            d="M10 38 Q24 44 38 38 L40 44 L8 44 Z"
            fill="#FFB5C2"
            stroke="#181412"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <circle
            cx="24"
            cy="27"
            r="15.5"
            fill={accentColor || '#FF8C42'}
            stroke="#181412"
            strokeWidth="2.8"
          />
          <path d="M19 12.5 A14.5 14.5 0 0 0 19 41.5 A13 13 0 0 1 19 12.5 Z" fill="#E86238" />
          <ellipse cx="31" cy="18" rx="3.2" ry="1.9" fill="#FFFFFF" fillOpacity="0.62" />
          {/* Crisp green leaf crest */}
          <ellipse
            cx="28"
            cy="10"
            rx="7.5"
            ry="3.6"
            transform="rotate(-20 28 10)"
            fill="#4ADE80"
            stroke="#181412"
            strokeWidth="2.4"
          />
          <CartoonEyes eliminated={eliminated} y={27.5} />
        </g>
      );
    case 'zestlock':
      return (
        <g>
          <ellipse
            cx="24"
            cy="28"
            rx="16.5"
            ry="15"
            fill={accentColor || '#8AC926'}
            stroke="#181412"
            strokeWidth="2.8"
          />
          <path d="M18 14 A14.5 14 0 0 0 18 42 A12 13 0 0 1 18 14 Z" fill="#65A30D" />
          <ellipse cx="32" cy="19" rx="3" ry="1.6" fill="#FFFFFF" fillOpacity="0.6" />
          {/* Brass alchemist goggles */}
          <circle cx="19" cy="17.5" r="5.4" fill="#D97706" stroke="#181412" strokeWidth="2.4" />
          <circle cx="31" cy="17.5" r="5.4" fill="#D97706" stroke="#181412" strokeWidth="2.4" />
          <circle cx="19" cy="17.5" r="3" fill="#D9F99D" />
          <circle cx="31" cy="17.5" r="3" fill="#D9F99D" />
          <CartoonEyes eliminated={eliminated} y={30.5} />
        </g>
      );
    case 'gilded':
      return (
        <g>
          {/* Golden sun-dial crown crest */}
          <path
            d="M12 18 L16 8 L21.5 14 L24 6.5 L26.5 14 L32 8 L36 18 Z"
            fill="#FDE047"
            stroke="#181412"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="13.5" r="2.2" fill="#F59E0B" stroke="#181412" strokeWidth="1.5" />
          {/* Gilded Vault Trickster helm */}
          <path
            d="M24 14 C36 14.5, 40 24, 37.5 36.5 C34 43, 14 43, 10.5 36.5 C8 24, 12 14.5, 24 14 Z"
            fill={accentColor || '#FFCA3A'}
            stroke="#181412"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path
            d="M20 15.5 C11.5 17, 9.5 27, 12 36 C14 40.5, 19.5 41.5, 18.5 34.5 C16.5 26.5, 17.5 19.5, 20 15.5 Z"
            fill="#D9910F"
          />
          <ellipse cx="32" cy="20.5" rx="3.1" ry="1.6" fill="#FFFFFF" fillOpacity="0.65" />
          {/* Obsidian sun-dial visor slit with glowing amber eyes */}
          <path
            d="M13.5 26 Q24 23.5 34.5 26 L33 33 Q24 35.5 15 33 Z"
            fill="#181412"
            stroke="#181412"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M17.5 28.5 L22 29.8 L18.5 31.2 Z" fill={eliminated ? '#EF4444' : '#FEF08A'} />
          <path d="M30.5 28.5 L26 29.8 L29.5 31.2 Z" fill={eliminated ? '#EF4444' : '#FEF08A'} />
          {/* Sovereign diamond emblem on chin guard */}
          <path
            d="M24 34.5 L27 37.5 L24 40.5 L21 37.5 Z"
            fill="#FFFDF5"
            stroke="#181412"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </g>
      );
    case 'aeris_playable':
    case 'glitch_playable':
    case 'solenne_playable':
    case 'vesper_playable':
      return (
        <PveChallengerFaceArt
          fighterId={fighterId}
          accentColor={accentColor}
          eliminated={eliminated}
        />
      );
  }
}

export function PveHeroPortrait({
  fighterId,
  enemyKind,
  accentColor,
  name,
  eliminated = false,
}: PveHeroPortraitProps): JSX.Element {
  const alliedArchetype = enemyKind ? ENEMY_ARCHETYPES[enemyKind] : undefined;
  if (alliedArchetype?.portraitPath) {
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
          className="h-full w-full object-contain"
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
      <HeroFaceArt fighterId={fighterId} accentColor={accentColor} eliminated={eliminated} />
    </svg>
  );
}
