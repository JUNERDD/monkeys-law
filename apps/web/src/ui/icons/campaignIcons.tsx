import type { MatchAwardId, ModCategory } from '@monkeys-law/shared';
import type { JSX } from 'react';

export interface CategoryGlyphProps {
  readonly category: ModCategory;
  readonly size?: number;
  readonly className?: string;
}

export function CategoryGlyph({ category, size = 18, className }: CategoryGlyphProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {renderCategoryGlyphPath(category)}
    </svg>
  );
}

function renderCategoryGlyphPath(category: ModCategory): JSX.Element {
  switch (category) {
    case 'physics':
      return (
        <>
          <circle cx="12" cy="12" r="2.2" />
          <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-32 12 12)" />
          <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(32 12 12)" />
        </>
      );
    case 'hazard':
      return (
        <>
          <path d="M12 3 21 12 12 21 3 12 12 3Z" />
          <path d="M12 8v4.5" />
          <path d="M12 15.8h.01" />
        </>
      );
    case 'chaos':
      return (
        <>
          <path d="M12 3c3.5 0 6 2.2 6 5.2 0 3.2-2.8 4.8-6 4.8-2.4 0-4 1.3-4 3.2C8 18.4 9.8 20 12 20c3.6 0 7-2.4 8-6" />
          <path d="M4 10c1-3.6 4.4-6 8-6" />
          <circle cx="12" cy="12" r="1.5" />
        </>
      );
    case 'power':
      return (
        <>
          <path d="M13.5 2.5 5 13h6.5L10.5 21.5 19 11h-6.5l1-8.5Z" />
        </>
      );
    case 'karma':
      return (
        <>
          <path d="M12 4v16" />
          <path d="M7 20h10" />
          <path d="M5 8h14" />
          <path d="m5 8-2 5h4l-2-5Z" />
          <path d="m19 8-2 5h4l-2-5Z" />
        </>
      );
  }
}

export interface AwardGlyphProps {
  readonly awardId: MatchAwardId;
  readonly size?: number;
  readonly className?: string;
}

export function AwardGlyph({ awardId, size = 18, className }: AwardGlyphProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {renderAwardGlyphPath(awardId)}
    </svg>
  );
}

function renderAwardGlyphPath(awardId: MatchAwardId): JSX.Element {
  switch (awardId) {
    case 'gravitys_favorite':
      return (
        <>
          <circle cx="12" cy="7" r="3" />
          <path d="M12 10v10" />
          <path d="m8 16 4 4 4-4" />
          <path d="M4 20h16" />
        </>
      );
    case 'dash_menace':
      return (
        <>
          <path d="M3 12h10" />
          <path d="M5 7h8" />
          <path d="M5 17h6" />
          <path d="m14 6 7 6-7 6" />
        </>
      );
    case 'chaos_architect':
      return (
        <>
          <path d="M12 3 14.5 9.5 21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z" />
          <circle cx="12" cy="12" r="2" />
        </>
      );
    case 'edge_walker':
      return (
        <>
          <path d="M3 17h11v4" />
          <path d="M14 17h7" strokeDasharray="2 3" />
          <circle cx="13" cy="8" r="2.5" />
          <path d="M9.5 14.5 13 11l3 3.5" />
        </>
      );
    case 'boss_slayer':
      return (
        <>
          <path d="M4 20 15 9" />
          <path d="m14 4 6 6-2 2-6-6 2-2Z" />
          <path d="m7 13 4 4" />
          <path d="M3 17l4 4" />
        </>
      );
    case 'team_savior':
      return (
        <>
          <path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z" />
          <path d="M12 8.5v7" />
          <path d="M8.5 12h7" />
        </>
      );
    case 'keeper_of_secrets':
      return (
        <>
          <circle cx="8" cy="14" r="3.5" />
          <path d="m10.8 11.2 8.2-8.2" />
          <path d="m16 6 2 2" />
          <path d="M18.5 3.5 20.5 5.5" />
          <circle cx="17.5" cy="16.5" r="2.5" />
        </>
      );
  }
}
