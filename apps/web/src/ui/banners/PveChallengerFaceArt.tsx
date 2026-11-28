import type { ChallengerFighterId } from '@monkeys-law/shared';
import type { JSX } from 'react';

export interface ChallengerFaceArtProps {
  readonly fighterId: ChallengerFighterId;
  readonly accentColor: string;
  readonly eliminated: boolean;
}

function VisorEyes({
  eliminated,
  color,
  y = 28,
}: {
  readonly eliminated: boolean;
  readonly color: string;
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
      <circle cx="19.5" cy={y} r="4.2" fill="#FFFDF5" stroke="#181412" strokeWidth="2.2" />
      <circle cx="30.5" cy={y} r="4.2" fill="#FFFDF5" stroke="#181412" strokeWidth="2.2" />
      <circle cx="20.5" cy={y} r="2" fill={color} />
      <circle cx="31.5" cy={y} r="2" fill={color} />
    </g>
  );
}

export function PveChallengerFaceArt({
  fighterId,
  accentColor,
  eliminated,
}: ChallengerFaceArtProps): JSX.Element {
  switch (fighterId) {
    case 'aeris_playable':
      return (
        <g>
          {/* Twin Valkyrie storm-wing crest */}
          <path
            d="M8 22 L4 10 L16 14 L24 6 L32 14 L44 10 L40 22 Z"
            fill="#FDE047"
            stroke="#181412"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle
            cx="24"
            cy="28"
            r="14.5"
            fill={accentColor || '#0284C7'}
            stroke="#181412"
            strokeWidth="2.8"
          />
          <path d="M19 14 A14 14 0 0 0 19 42 A11 12 0 0 1 19 14 Z" fill="#0369A1" />
          <VisorEyes eliminated={eliminated} color="#181412" y={28.5} />
        </g>
      );
    case 'glitch_playable':
      return (
        <g>
          {/* CRT wireframe visor head */}
          <rect
            x="9"
            y="12"
            width="30"
            height="28"
            rx="6"
            fill={accentColor || '#7E22CE'}
            stroke="#181412"
            strokeWidth="2.8"
          />
          <rect
            x="13"
            y="18"
            width="22"
            height="14"
            rx="3"
            fill="#0F172A"
            stroke="#22D3EE"
            strokeWidth="1.8"
          />
          {eliminated ? (
            <path
              d="M16 21 L22 29 M22 21 L16 29 M26 21 L32 29 M32 21 L26 29"
              stroke="#F43F5E"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          ) : (
            <g fill="#22D3EE">
              <rect x="16.5" y="22.5" width="4.5" height="5" rx="1" />
              <rect x="27" y="22.5" width="4.5" height="5" rx="1" />
            </g>
          )}
          <path d="M18 12 L15 6 M30 12 L33 6" stroke="#22D3EE" strokeWidth="2.4" />
        </g>
      );
    case 'solenne_playable':
      return (
        <g>
          {/* Shattered obsidian blindfold headband + golden crown edge */}
          <path
            d="M24 11 C36 12, 39 24, 37 36 C34 43, 14 43, 11 36 C9 24, 12 12, 24 11 Z"
            fill={accentColor || '#1E293B'}
            stroke="#181412"
            strokeWidth="2.8"
          />
          <path d="M10 20 L38 17 L37 22 L11 25 Z" fill="#F59E0B" stroke="#181412" strokeWidth="2" />
          <VisorEyes eliminated={eliminated} color="#F59E0B" y={30} />
        </g>
      );
    case 'vesper_playable':
      return (
        <g>
          {/* Lantern-Road ink-scribe beret + glowing brush nib */}
          <path
            d="M8 21 Q24 6 40 21 L36 25 Q24 18 12 25 Z"
            fill="#FDE047"
            stroke="#181412"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle
            cx="24"
            cy="29"
            r="14"
            fill={accentColor || '#4338CA'}
            stroke="#181412"
            strokeWidth="2.8"
          />
          <path d="M19 16 A13 13 0 0 0 19 42 A10 11 0 0 1 19 16 Z" fill="#312E81" />
          <VisorEyes eliminated={eliminated} color="#181412" y={29.5} />
        </g>
      );
  }
}
