import {
  DECK_SCHEMA_VERSION,
  type RuleDeckEntry,
  type RuleDeckSnapshot,
} from '@monkeys-law/shared';
import type { CompileQueue } from '../../api/compileQueue.js';
import type { DeckStore } from '../../api/deckStore.js';

export type VerifiedDeckResult =
  | {
      readonly ok: true;
      readonly verifiedDeck: RuleDeckSnapshot;
      readonly staticGateChecks: number;
    }
  | {
      readonly ok: false;
      readonly code: 'DECK_NOT_FOUND' | 'INVALID_DECK';
      readonly message: string;
      readonly staticGateChecks: number;
    };

/**
 * Fetches a saved rule deck snapshot and re-verifies every rule entry through the
 * isolated zero-key `compileWorker` static security gate under a bounded timeout.
 */
export async function loadAndVerifyDeckForRoom(
  deckId: string,
  deckStore: DeckStore,
  compileQueue: CompileQueue,
  timeoutMs: number,
  onStaticGateCheck: () => void,
): Promise<VerifiedDeckResult> {
  const rawDeck = deckStore.getDeckSnapshot(deckId);
  if (!rawDeck || rawDeck.schemaVersion !== DECK_SCHEMA_VERSION) {
    return {
      ok: false,
      code: 'DECK_NOT_FOUND',
      message: 'Requested playable deck was not found or has an unsupported schema version.',
      staticGateChecks: 0,
    };
  }

  const safeRules: RuleDeckEntry[] = [];
  let staticGateChecks = 0;

  for (const entry of rawDeck.rules) {
    let gateRes;
    try {
      gateRes = await compileQueue.checkStaticGate(entry.code, AbortSignal.timeout(timeoutMs));
    } catch {
      return {
        ok: false,
        code: 'INVALID_DECK',
        message: 'Static security verification timed out for requested deck.',
        staticGateChecks,
      };
    }
    staticGateChecks += 1;
    onStaticGateCheck();
    if (gateRes.ok) {
      safeRules.push(entry);
    }
  }

  if (safeRules.length === 0) {
    return {
      ok: false,
      code: 'INVALID_DECK',
      message: 'No rules in the requested deck passed static security re-verification.',
      staticGateChecks,
    };
  }

  return {
    ok: true,
    verifiedDeck: { ...rawDeck, rules: safeRules },
    staticGateChecks,
  };
}
