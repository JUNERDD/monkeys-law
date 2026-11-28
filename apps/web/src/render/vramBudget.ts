import { clearHitFlashScratch } from './mascot/hitFlashScratch.js';
import {
  createBackgroundVisibilityPurge,
  type BackgroundPurgeOptions,
  type VisibilityDocumentLike,
} from './vramBackgroundPurge.js';
import {
  resolveVramBudgetBytes,
  zeroVramSurfaceRef,
  type VramSurfaceRef,
} from './vramEnvironment.js';

export * from './vramEnvironment.js';
export type { BackgroundPurgeOptions, VisibilityDocumentLike };

export interface VramEntryRegistration {
  readonly id: string;
  readonly surface: VramSurfaceRef;
  readonly bytes: number;
  readonly pinned?: boolean;
  readonly onEvict: () => void;
}

export interface VramLedgerStats {
  readonly totalBytes: number;
  readonly limitBytes: number;
  readonly entryCount: number;
  readonly currentFrame: number;
}

interface InternalVramEntry {
  readonly id: string;
  readonly surface: VramSurfaceRef;
  readonly bytes: number;
  readonly pinned: boolean;
  readonly onEvict: () => void;
  lastUsedSeq: number;
  lastUsedFrame: number;
}

interface VramLedger {
  readonly entries: Map<string, InternalVramEntry>;
  readonly frameCloseCallbacks: Set<() => void>;
  totalBytes: number;
  customLimitBytes: number | null;
  frameSeq: number;
  frameOpen: boolean;
  explicitFrameActive: boolean;
  microtaskScheduled: boolean;
}

const ledgersByCtx = new WeakMap<object, VramLedger>();
const activeLedgerRefs = new Set<WeakRef<VramLedger>>();
const globalFallbackLedger = createLedger();
let globalVramAccessSeq = 0;

function createLedger(): VramLedger {
  return {
    entries: new Map<string, InternalVramEntry>(),
    frameCloseCallbacks: new Set<() => void>(),
    totalBytes: 0,
    customLimitBytes: null,
    frameSeq: 0,
    frameOpen: false,
    explicitFrameActive: false,
    microtaskScheduled: false,
  };
}

function getOrCreateLedger(ctx?: object | null): VramLedger {
  if (!ctx || typeof ctx !== 'object') return globalFallbackLedger;
  let ledger = ledgersByCtx.get(ctx);
  if (!ledger) {
    ledger = createLedger();
    ledgersByCtx.set(ctx, ledger);
    if (activeLedgerRefs.size > 16) {
      for (const ref of activeLedgerRefs) {
        if (ref.deref() === undefined) activeLedgerRefs.delete(ref);
      }
    }
    activeLedgerRefs.add(new WeakRef(ledger));
  }
  return ledger;
}

function getExistingLedger(ctx?: object | null): VramLedger | null {
  if (!ctx || typeof ctx !== 'object') return globalFallbackLedger;
  return ledgersByCtx.get(ctx) ?? null;
}

function resolveLedgerLimit(ledger: VramLedger): number {
  return ledger.customLimitBytes ?? resolveVramBudgetBytes();
}

function evictEntryFromLedger(ledger: VramLedger, entry: InternalVramEntry): number {
  ledger.entries.delete(entry.id);
  ledger.totalBytes = Math.max(0, ledger.totalBytes - entry.bytes);
  zeroVramSurfaceRef(entry.surface);
  try {
    entry.onEvict();
  } catch {
    // Keep ledger accounting consistent even if a cache callback throws
  }
  return entry.bytes;
}

function evictOverBudget(ledger: VramLedger): number {
  const limitBytes = resolveLedgerLimit(ledger);
  let freedBytes = 0;
  while (ledger.totalBytes > limitBytes) {
    let victim: InternalVramEntry | undefined;
    let oldestSeq = Infinity;
    for (const entry of ledger.entries.values()) {
      // Same-frame guard: never evict a surface already touched in the current frame
      if (entry.pinned || entry.lastUsedFrame >= ledger.frameSeq) continue;
      if (entry.lastUsedSeq < oldestSeq) {
        oldestSeq = entry.lastUsedSeq;
        victim = entry;
      }
    }
    if (!victim) break;
    freedBytes += evictEntryFromLedger(ledger, victim);
  }
  return freedBytes;
}

function closeCurrentFrame(ledger: VramLedger): number {
  ledger.frameOpen = false;
  ledger.explicitFrameActive = false;
  if (ledger.frameCloseCallbacks.size > 0) {
    const callbacks = Array.from(ledger.frameCloseCallbacks);
    ledger.frameCloseCallbacks.clear();
    for (let i = 0; i < callbacks.length; i++) {
      try {
        callbacks[i]!();
      } catch {
        // Isolate deferred cache trim failures from ledger reclamation
      }
    }
  }
  return ledger.totalBytes > resolveLedgerLimit(ledger) ? evictOverBudget(ledger) : 0;
}

function scheduleFrameClose(ledger: VramLedger): void {
  if (ledger.microtaskScheduled) return;
  ledger.microtaskScheduled = true;
  queueMicrotask(() => {
    ledger.microtaskScheduled = false;
    if (ledger.frameOpen) {
      closeCurrentFrame(ledger);
    }
  });
}

function ensureFrameOpen(ledger: VramLedger): number {
  if (!ledger.frameOpen) {
    ledger.frameSeq += 1;
    ledger.frameOpen = true;
    scheduleFrameClose(ledger);
  }
  return ledger.frameSeq;
}

/**
 * Starts a new explicit render frame on `ctx`'s VRAM ledger. Closes any open prior frame first
 * (reclaiming stale over-budget surfaces and deferred cache trims) so synchronous multi-frame
 * renders advance `frameSeq` deterministically while single-frame callers still close on microtask.
 */
export function beginVramFrame(ctx?: object | null): number {
  const ledger = getOrCreateLedger(ctx);
  if (ledger.frameOpen) {
    closeCurrentFrame(ledger);
  } else if (ledger.totalBytes > resolveLedgerLimit(ledger)) {
    evictOverBudget(ledger);
  }
  ledger.frameSeq += 1;
  ledger.frameOpen = true;
  ledger.explicitFrameActive = true;
  scheduleFrameClose(ledger);
  return ledger.frameSeq;
}

/**
 * Explicitly closes the current render frame on `ctx`'s VRAM ledger, executing deferred cache
 * trims and reclaiming any prior-frame surfaces still exceeding the VRAM budget even on 100%
 * cache-hit frames.
 */
export function endVramFrame(ctx?: object | null): number {
  const ledger = getExistingLedger(ctx);
  if (!ledger || !ledger.frameOpen) return 0;
  return closeCurrentFrame(ledger);
}

export function getActiveVramFrame(ctx?: object | null): number {
  const ledger = getOrCreateLedger(ctx);
  return ensureFrameOpen(ledger);
}

export function isVramExplicitFrameActive(ctx?: object | null): boolean {
  const ledger = getExistingLedger(ctx);
  return ledger?.explicitFrameActive === true;
}

export function onVramFrameClose(ctx: object | null | undefined, callback: () => void): void {
  const ledger = getOrCreateLedger(ctx);
  ensureFrameOpen(ledger);
  ledger.frameCloseCallbacks.add(callback);
}

export function setVramBudgetLimit(
  ctx: object | null | undefined,
  limitBytes: number | null,
): void {
  const ledger = getOrCreateLedger(ctx);
  ensureFrameOpen(ledger);
  ledger.customLimitBytes =
    limitBytes !== null && Number.isFinite(limitBytes) && limitBytes > 0
      ? Math.floor(limitBytes)
      : null;
  evictOverBudget(ledger);
}

export function registerVramSurface(
  ctx: object | null | undefined,
  registration: VramEntryRegistration,
): void {
  const ledger = getOrCreateLedger(ctx);
  const frameSeq = ensureFrameOpen(ledger);
  const existing = ledger.entries.get(registration.id);
  if (existing) {
    ledger.entries.delete(registration.id);
    ledger.totalBytes = Math.max(0, ledger.totalBytes - existing.bytes);
  }
  const bytes =
    Number.isFinite(registration.bytes) && registration.bytes > 0
      ? Math.ceil(registration.bytes)
      : 0;
  globalVramAccessSeq += 1;
  ledger.entries.set(registration.id, {
    id: registration.id,
    surface: registration.surface,
    bytes,
    pinned: registration.pinned === true,
    onEvict: registration.onEvict,
    lastUsedSeq: globalVramAccessSeq,
    lastUsedFrame: frameSeq,
  });
  ledger.totalBytes += bytes;
  evictOverBudget(ledger);
}

export function touchVramSurface(ctx: object | null | undefined, id: string): boolean {
  const ledger = getExistingLedger(ctx);
  if (!ledger) return false;
  const entry = ledger.entries.get(id);
  if (!entry) return false;
  const frameSeq = ensureFrameOpen(ledger);
  globalVramAccessSeq += 1;
  entry.lastUsedSeq = globalVramAccessSeq;
  entry.lastUsedFrame = frameSeq;
  return true;
}

export function unregisterVramSurface(ctx: object | null | undefined, id: string): boolean {
  const ledger = getExistingLedger(ctx);
  if (!ledger) return false;
  const entry = ledger.entries.get(id);
  if (!entry) return false;
  ledger.entries.delete(id);
  ledger.totalBytes = Math.max(0, ledger.totalBytes - entry.bytes);
  return true;
}

export function getVramLedgerStats(ctx?: object | null): VramLedgerStats {
  const ledger = getExistingLedger(ctx);
  if (!ledger) {
    return { totalBytes: 0, limitBytes: resolveVramBudgetBytes(), entryCount: 0, currentFrame: 0 };
  }
  return {
    totalBytes: ledger.totalBytes,
    limitBytes: resolveLedgerLimit(ledger),
    entryCount: ledger.entries.size,
    currentFrame: ledger.frameSeq,
  };
}

function purgeLedgerInternal(ledger: VramLedger, includePinned: boolean): number {
  let freedBytes = 0;
  const victims: InternalVramEntry[] = [];
  for (const entry of ledger.entries.values()) {
    if (includePinned || !entry.pinned) victims.push(entry);
  }
  for (let i = 0; i < victims.length; i++) {
    freedBytes += evictEntryFromLedger(ledger, victims[i]!);
  }
  return freedBytes;
}

export function purgeVramLedger(ctx?: object | null, includePinned = false): number {
  const ledger = getExistingLedger(ctx);
  return ledger ? purgeLedgerInternal(ledger, includePinned) : 0;
}

export function purgeAllVramCaches(includePinned = false): number {
  let freedBytes = purgeLedgerInternal(globalFallbackLedger, includePinned);
  for (const ref of activeLedgerRefs) {
    const ledger = ref.deref();
    if (!ledger) {
      activeLedgerRefs.delete(ref);
      continue;
    }
    freedBytes += purgeLedgerInternal(ledger, includePinned);
  }
  clearHitFlashScratch();
  return freedBytes;
}

export function installBackgroundVramPurge(options: BackgroundPurgeOptions = {}): () => void {
  return createBackgroundVisibilityPurge(() => {
    purgeAllVramCaches(false);
  }, options);
}
