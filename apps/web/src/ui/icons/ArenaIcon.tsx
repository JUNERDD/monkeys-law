import type { JSX } from 'react';
import { COMBAT_ICON_PATHS } from './combatIcons.js';
import type { CombatIconName } from './combatIcons.js';
import { UI_CHROME_ICON_PATHS } from './uiChromeIcons.js';
import type { UiChromeIconName } from './uiChromeIcons.js';

export type ArenaIconName = CombatIconName | UiChromeIconName;

export interface ArenaIconProps {
  readonly name: ArenaIconName;
  readonly size?: number;
  readonly className?: string;
}

const ARENA_ICON_PATHS: Readonly<Record<ArenaIconName, () => JSX.Element>> = {
  ...COMBAT_ICON_PATHS,
  ...UI_CHROME_ICON_PATHS,
};

export function ArenaIcon({ name, size = 18, className }: ArenaIconProps): JSX.Element {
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
      {ARENA_ICON_PATHS[name]()}
    </svg>
  );
}
