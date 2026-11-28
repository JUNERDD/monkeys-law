import { clearHitFlashScratch } from './mascot/hitFlashScratch.js';
import {
  BACKGROUND_PURGE_DELAY_MS,
  resolveVramBudgetBytes,
  zeroVramSurfaceRef,
  type VramSurfaceRef,
} from './vramEnvironment.js';

export * from './vramEnvironment.js';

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

export interface VisibilityDocumentLike {
  readonly hidden?: boolean;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
}

export interface BackgroundPurgeOptions {
  readonly doc?: VisibilityDocumentLike | null;
  readonly delayMs?: number;
  readonly nowMs?: () => number;
  readonly onPurge?: () => void;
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
  totalBytes: number;
  customLimitBytes: number | null;
  frameSeq: number;
  frameOpen: boolean;
  microtaskScheduled: boolean;
}

const ledgersByCtx = new WeakMap<object, VramLedger>();
const activeLedgerRefs = new Set<WeakRef<VramLedger>>();
const globalFallbackLedger = createLedger();
let globalVramAccessSeq = 0;

function createLedger(): VramLedger {
  return {
    entries: new Map<string, InternalVramEntry>(),
    totalBytes: 0,
    customLimitBytes: null,
    frameSeq: 0,
    frameOpen: false,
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

function scheduleFrameClose(ledger: VramLedger): void {
  if (ledger.microtaskScheduled) return;
  ledger.microtaskScheduled = true;
  queueMicrotask(() => {
    ledger.frameOpen = false;
    ledger.microtaskScheduled = false;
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

export function beginVramFrame(ctx?: object | null): number {
  const ledger = getOrCreateLedger(ctx);
  ledger.frameSeq += 1;
  ledger.frameOpen = true;
  scheduleFrameClose(ledger);
  return ledger.frameSeq;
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

/**
 * Installs a `visibilitychange` listener that evicts non-pinned offscreen sprite/belt caches and
 * clears `hitFlashScratch` after the page remains hidden for at least `delayMs` (default 15s).
 */
export function installBackgroundVramPurge(options: BackgroundPurgeOptions = {}): () => void {
  const targetDoc =
    options.doc !== undefined
      ? options.doc
      : typeof document !== 'undefined' &&
          typeof document.addEventListener === 'function' &&
          typeof document.removeEventListener === 'function'
        ? (document as unknown as VisibilityDocumentLike)
        : null;
  if (!targetDoc) return () => {};

  const delayMs = Math.max(0, options.delayMs ?? BACKGROUND_PURGE_DELAY_MS);
  const nowMs = options.nowMs ?? (() => Date.now());
  let timer: ReturnType<typeof setTimeout> | null = null;
  let hiddenAtMs: number | null = null;
  let purgedForHide = false;
  let disposed = false;

  const cancelTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const runPurge = (): void => {
    if (disposed || purgedForHide) return;
    purgedForHide = true;
    purgeAllVramCaches(false);
    options.onPurge?.();
  };

  const onVisibilityChange = (): void => {
    if (disposed) return;
    if (targetDoc.hidden === true) {
      if (hiddenAtMs === null) {
        hiddenAtMs = nowMs();
        purgedForHide = false;
        cancelTimer();
        timer = setTimeout(() => {
          timer = null;
          runPurge();
        }, delayMs);
      }
      return;
    }
    cancelTimer();
    if (!purgedForHide && hiddenAtMs !== null && nowMs() - hiddenAtMs >= delayMs) {
      runPurge();
    }
    hiddenAtMs = null;
    purgedForHide = false;
  };

  targetDoc.addEventListener('visibilitychange', onVisibilityChange);
  if (targetDoc.hidden === true) onVisibilityChange();

  return () => {
    if (disposed) return;
    disposed = true;
    cancelTimer();
    hiddenAtMs = null;
    purgedForHide = false;
    targetDoc.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
