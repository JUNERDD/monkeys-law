import type { JSX } from 'react';

export type CombatIconName =
  | 'paw'
  | 'dash'
  | 'slap'
  | 'crown'
  | 'trophy'
  | 'bolt'
  | 'spark'
  | 'vault'
  | 'bot'
  | 'soundOn'
  | 'soundOff'
  | 'musicOn'
  | 'musicOff'
  | 'keyboard'
  | 'shuffle'
  | 'share'
  | 'shred'
  | 'replay'
  | 'remix'
  | 'play'
  | 'vote'
  | 'map'
  | 'sword'
  | 'anvil'
  | 'flag'
  | 'flame'
  | 'coin'
  | 'potion'
  | 'tonic'
  | 'scales'
  | 'dice';

export const COMBAT_ICON_PATHS: Readonly<Record<CombatIconName, () => JSX.Element>> = {
  paw: () => (
    <>
      <circle cx="7.5" cy="8.5" r="2" />
      <circle cx="12" cy="6.5" r="2" />
      <circle cx="16.5" cy="8.5" r="2" />
      <circle cx="19" cy="12.5" r="1.75" />
      <path d="M7.5 16.5c0-2.6 2-4.5 4.5-4.5s4.5 1.9 4.5 4.5c0 1.7-1.4 3-3.2 3H10.7c-1.8 0-3.2-1.3-3.2-3Z" />
    </>
  ),
  dash: () => (
    <>
      <path d="M4 12h9" />
      <path d="M6 7h7" />
      <path d="M6 17h5" />
      <path d="m14 7 6 5-6 5" />
    </>
  ),
  slap: () => (
    <>
      <path d="M12 4v6" />
      <path d="M8.5 5.5v6.5" />
      <path d="M15.5 6v6" />
      <path d="M18.5 9v4.5a6.5 6.5 0 0 1-13 0v-3a1.5 1.5 0 0 1 3 0" />
      <path d="M3 7.5 5 9" />
      <path d="M21 6.5 19.5 8" />
    </>
  ),
  crown: () => (
    <>
      <path d="M3 18h18" />
      <path d="m4 15 2-9 6 4 6-4 2 9H4Z" />
    </>
  ),
  trophy: () => (
    <>
      <path d="M8 21h8" />
      <path d="M12 17v4" />
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
      <path d="M7 6H4v2a3 3 0 0 0 3 3" />
      <path d="M17 6h3v2a3 3 0 0 1-3 3" />
    </>
  ),
  bolt: () => <path d="M13 2 4.5 13.5H12L11 22l8.5-11.5H12L13 2Z" />,
  spark: () => (
    <>
      <path d="M12 3 14.3 9.7 21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-2.3L12 3Z" />
      <path d="M19 4v3" />
      <path d="M17.5 5.5h3" />
    </>
  ),
  vault: () => (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 8.5V12l2.2 1.5" />
    </>
  ),
  bot: () => (
    <>
      <path d="M12 3v3" />
      <circle cx="12" cy="3" r="1" />
      <rect x="4" y="6" width="16" height="12" rx="3" />
      <path d="M8.5 12h2" />
      <path d="M13.5 12h2" />
      <path d="M9 15.5h6" />
    </>
  ),
  soundOn: () => (
    <>
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.5 5.5a9 9 0 0 1 0 13" />
    </>
  ),
  soundOff: () => (
    <>
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      <path d="m21 9-6 6" />
      <path d="m15 9 6 6" />
    </>
  ),
  musicOn: () => (
    <>
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </>
  ),
  musicOff: () => (
    <>
      <path d="M9 18V5l12-2v10" />
      <circle cx="6" cy="18" r="3" />
      <path d="m3 3 18 18" />
    </>
  ),
  keyboard: () => (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M18 13h.01M9 15h6" />
    </>
  ),
  shuffle: () => (
    <>
      <path d="M16 3h5v5" />
      <path d="M4 20 21 3" />
      <path d="M21 16v5h-5" />
      <path d="M15 15 21 21" />
      <path d="M4 4 9 9" />
    </>
  ),
  share: () => (
    <>
      <circle cx="18" cy="5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="19" r="2.5" />
      <path d="m8.3 13.3 7.4 4.4" />
      <path d="m15.7 6.3-7.4 4.4" />
    </>
  ),
  shred: () => (
    <>
      <path d="M5 12V4a1 1 0 0 1 1-1h8l5 5v4" />
      <path d="M3 12h18" />
      <path d="M6 16v4" />
      <path d="M10 15v6" />
      <path d="M14 16v4" />
      <path d="M18 15v5" />
    </>
  ),
  replay: () => (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </>
  ),
  remix: () => (
    <>
      <path d="M4 8h9a4 4 0 0 1 0 8H7" />
      <path d="m10 13-3 3 3 3" />
      <path d="m17 5 3 3-3 3" />
      <path d="M13 8h7" />
    </>
  ),
  play: () => <polygon points="6,4 20,12 6,20" fill="currentColor" stroke="currentColor" />,
  vote: () => (
    <>
      <path d="m9 11 2 2 4-4" />
      <rect x="4" y="4" width="16" height="12" rx="2" />
      <path d="M3 20h18" />
    </>
  ),
  map: () => (
    <>
      <path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2V6Z" />
      <path d="M9 4v14" />
      <path d="M15 6v14" />
    </>
  ),
  sword: () => (
    <>
      <path d="M14.5 17.5 3 6V3h3l11.5 11.5" />
      <path d="m13 19 6-6" />
      <path d="m16 16 4 4" />
      <path d="m19 21 2-2" />
      <path d="M14.5 6.5 18 3h3v3l-3.5 3.5" />
      <path d="M5 14 9 18" />
      <path d="m7 17-3 3" />
    </>
  ),
  anvil: () => (
    <>
      <path d="M4 9h16l-2 5H8L4 9Z" />
      <path d="M4 9c-1.2 0-2-.8-2-2h6" />
      <path d="M9 14v4" />
      <path d="M15 14v4" />
      <path d="M6 18h12l1 3H5l1-3Z" />
    </>
  ),
  flag: () => (
    <>
      <path d="M5 3v18" />
      <path d="M5 4h12l-2.5 4.5L17 13H5" />
    </>
  ),
  flame: () => (
    <>
      <path d="M12 2.5c2.2 3.1 6 5.4 6 10a6 6 0 1 1-12 0c0-2.5 1.3-4.6 3-6.4.2 1.8 1.2 2.9 2.4 3.4-.5-2.4-.3-4.9.6-7Z" />
    </>
  ),
  coin: () => (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="5" />
      <path d="M12 9v6" />
    </>
  ),
  potion: () => (
    <>
      <path d="M9.5 3h5" />
      <path d="M10.5 3v4.2L6.2 14a4.5 4.5 0 0 0 3.8 7h4a4.5 4.5 0 0 0 3.8-7l-4.3-6.8V3" />
      <path d="M7.5 15h9" />
    </>
  ),
  tonic: () => (
    <>
      <path d="M9 3h6" />
      <path d="M10 3v5l-4.8 7.6A3.2 3.2 0 0 0 7.9 21h8.2a3.2 3.2 0 0 0 2.7-5.4L14 8V3" />
      <path d="m11.5 13.5 1.8 1.5-1.2 2" />
    </>
  ),
  scales: () => (
    <>
      <path d="M12 3v18" />
      <path d="M7 21h10" />
      <path d="M4 7h16" />
      <path d="m4 7-2.5 6h5L4 7Z" />
      <path d="m20 7-2.5 6h5L20 7Z" />
    </>
  ),
  dice: () => (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <circle cx="8.5" cy="8.5" r="1" fill="currentColor" />
      <circle cx="15.5" cy="8.5" r="1" fill="currentColor" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
      <circle cx="8.5" cy="15.5" r="1" fill="currentColor" />
      <circle cx="15.5" cy="15.5" r="1" fill="currentColor" />
    </>
  ),
};
