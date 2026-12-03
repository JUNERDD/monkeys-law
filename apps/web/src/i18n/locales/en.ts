import type { TranslationMessages } from '../types.js';
import { EN_AGENT_SPECTATOR_MESSAGES } from './en/agentSpectator.js';
import { EN_CATALOG_MESSAGES } from './en/catalogs.js';
import { EN_CORE_MESSAGES } from './en/core.js';
import { EN_GAMEPLAY_MESSAGES } from './en/gameplay.js';
import { EN_LORE_EXPANSION_MESSAGES } from './en/loreExpansion.js';
import { EN_MOBILE_MESSAGES } from './en/mobile.js';
import { EN_P2P_HOST_MESSAGES } from './en/p2pHost.js';
import { EN_PROVIDER_MESSAGES } from './en/providers.js';
import { EN_PVE_MESSAGES } from './en/pve.js';
import { EN_TOWN_MESSAGES } from './en/town.js';

export const EN_MESSAGES: TranslationMessages = {
  ...EN_AGENT_SPECTATOR_MESSAGES,
  ...EN_CORE_MESSAGES,
  ...EN_CATALOG_MESSAGES,
  ...EN_GAMEPLAY_MESSAGES,
  ...EN_LORE_EXPANSION_MESSAGES,
  ...EN_MOBILE_MESSAGES,
  ...EN_P2P_HOST_MESSAGES,
  ...EN_PROVIDER_MESSAGES,
  ...EN_PVE_MESSAGES,
  ...EN_TOWN_MESSAGES,
};
