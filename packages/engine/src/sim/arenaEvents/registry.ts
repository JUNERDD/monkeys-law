import type { ArenaEventKind } from '@monkeys-law/shared';
import {
  lightningStormHandler,
  meteorShowerHandler,
  supplyAirliftHandler,
} from './staggeredHandlers.js';
import type { ArenaEventHandler } from './types.js';
import { hurricaneGaleHandler, magmaGeyserHandler, overdriveSurgeHandler } from './zoneHandlers.js';

export const ARENA_EVENT_HANDLERS: Readonly<Record<ArenaEventKind, ArenaEventHandler>> = {
  meteor_shower: meteorShowerHandler,
  lightning_storm: lightningStormHandler,
  supply_airlift: supplyAirliftHandler,
  hurricane_gale: hurricaneGaleHandler,
  magma_geyser: magmaGeyserHandler,
  overdrive_surge: overdriveSurgeHandler,
};
