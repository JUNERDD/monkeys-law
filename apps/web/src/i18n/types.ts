import type { AgentSpectatorMessages } from './types/agentSpectator.js';
import type { CatalogMessages, CoreMessages } from './types/core.js';
import type { GameplayMessages } from './types/gameplay.js';
import type { LoreExpansionMessages } from './types/loreExpansion.js';
import type { MobileMessages } from './types/mobile.js';
import type { P2pHostMessages } from './types/p2pHost.js';
import type { ProviderMessages } from './types/providers.js';
import type { PveMessages } from './types/pve.js';
import type { TownMessages } from './types/town.js';

export { DEFAULT_LOCALE, LOCALE_CATALOG, SUPPORTED_LOCALES } from './types/core.js';
export type { AgentSpectatorMessages } from './types/agentSpectator.js';
export type {
  ArenaEventTranslation,
  AwardTranslation,
  CameraModeTranslation,
  CatalogMessages,
  CoreMessages,
  DifficultyTranslation,
  FighterTranslation,
  Locale,
  LocaleMeta,
  MapTranslation,
} from './types/core.js';
export type { GameplayMessages } from './types/gameplay.js';
export type {
  LoreExpansionMessages,
  WalkableTownDrawerServiceKind,
} from './types/loreExpansion.js';
export type { MobileMessages } from './types/mobile.js';
export type { P2pHostMessages } from './types/p2pHost.js';
export type { ProviderMessages } from './types/providers.js';
export type { PveMessages } from './types/pve.js';
export type { TownMessages } from './types/town.js';

export interface TranslationMessages
  extends
    AgentSpectatorMessages,
    CoreMessages,
    CatalogMessages,
    GameplayMessages,
    LoreExpansionMessages,
    MobileMessages,
    P2pHostMessages,
    ProviderMessages,
    PveMessages,
    TownMessages {}
