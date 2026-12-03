import type { TranslationMessages } from '../types.js';
import { ZH_CN_AGENT_SPECTATOR_MESSAGES } from './zh-CN/agentSpectator.js';
import { ZH_CN_CATALOG_MESSAGES } from './zh-CN/catalogs.js';
import { ZH_CN_CORE_MESSAGES } from './zh-CN/core.js';
import { ZH_CN_GAMEPLAY_MESSAGES } from './zh-CN/gameplay.js';
import { ZH_CN_LORE_EXPANSION_MESSAGES } from './zh-CN/loreExpansion.js';
import { ZH_CN_MOBILE_MESSAGES } from './zh-CN/mobile.js';
import { ZH_CN_P2P_HOST_MESSAGES } from './zh-CN/p2pHost.js';
import { ZH_CN_PROVIDER_MESSAGES } from './zh-CN/providers.js';
import { ZH_CN_PVE_MESSAGES } from './zh-CN/pve.js';
import { ZH_CN_TOWN_MESSAGES } from './zh-CN/town.js';

export const ZH_CN_MESSAGES: TranslationMessages = {
  ...ZH_CN_AGENT_SPECTATOR_MESSAGES,
  ...ZH_CN_CORE_MESSAGES,
  ...ZH_CN_CATALOG_MESSAGES,
  ...ZH_CN_GAMEPLAY_MESSAGES,
  ...ZH_CN_LORE_EXPANSION_MESSAGES,
  ...ZH_CN_MOBILE_MESSAGES,
  ...ZH_CN_P2P_HOST_MESSAGES,
  ...ZH_CN_PROVIDER_MESSAGES,
  ...ZH_CN_PVE_MESSAGES,
  ...ZH_CN_TOWN_MESSAGES,
};
