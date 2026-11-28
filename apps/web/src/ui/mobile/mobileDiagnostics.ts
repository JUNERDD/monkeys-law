import { redactSecrets } from '@monkeys-law/shared';
import type { InputMode } from '../../input/touchCapabilities.js';
import type { GraphicsQualityTier } from '../../render/graphicsSettings.js';
import type { ConnectionState } from '../../transport/GameTransport.js';
import { copyTextWithFallback } from '../shared/timeoutRegistry.js';
import type { ShareOrCopyEnv } from '../shared/timeoutRegistry.js';

export const MOBILE_DIAGNOSTICS_MAX_ENTRIES = 25;
const MAX_DIAGNOSTIC_TEXT_LEN = 240;

export type DiagnosticCategory = 'transport' | 'render' | 'audio' | 'input' | 'shell';

export interface DiagnosticEventEntry {
  readonly ts: string;
  readonly category: DiagnosticCategory;
  readonly event: string;
  readonly detail?: string;
}

export interface MobileDiagnosticsViewport {
  readonly width: number;
  readonly height: number;
}

export interface MobileDiagnosticsVisualViewport {
  readonly width: number;
  readonly height: number;
  readonly offsetTop: number;
  readonly scale: number;
}

export interface MobileDiagnosticsSnapshot {
  readonly capturedAt: string;
  readonly viewport: MobileDiagnosticsViewport;
  readonly visualViewport: MobileDiagnosticsVisualViewport | null;
  readonly dpr: number;
  readonly hardwareTier: GraphicsQualityTier;
  readonly activeTier: GraphicsQualityTier;
  readonly inputMode: InputMode;
  readonly audioState: string;
  readonly wsState: ConnectionState;
  readonly userAgent: string;
  readonly events: readonly DiagnosticEventEntry[];
}

export interface MobileDiagnosticsSnapshotInput {
  readonly hardwareTier: GraphicsQualityTier;
  readonly activeTier: GraphicsQualityTier;
  readonly inputMode: InputMode;
  readonly audioState: string;
  readonly wsState: ConnectionState;
  readonly extraSecrets?: readonly string[];
  readonly buffer?: MobileDiagnosticsBuffer;
}

export interface MobileDiagnosticsEnv {
  readonly window?: {
    readonly innerWidth?: number;
    readonly innerHeight?: number;
    readonly devicePixelRatio?: number;
    readonly visualViewport?: {
      readonly width?: number;
      readonly height?: number;
      readonly offsetTop?: number;
      readonly scale?: number;
    } | null;
  } | null;
  readonly navigator?: {
    readonly userAgent?: string;
  } | null;
  readonly now?: () => Date;
}

function sanitizeField(text: string, extraSecrets?: readonly string[]): string {
  const cleaned = redactSecrets(text, extraSecrets).replace(/\s+/g, ' ').trim();
  if (cleaned.length <= MAX_DIAGNOSTIC_TEXT_LEN) {
    return cleaned;
  }
  return `${cleaned.slice(0, MAX_DIAGNOSTIC_TEXT_LEN - 3)}...`;
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * Bounded FIFO ring buffer storing sanitized client transport, render, audio, input, and shell
 * diagnostic events for 1-click troubleshooting without embedding heavy DevTools overlays.
 */
export class MobileDiagnosticsBuffer {
  private readonly maxEntries: number;
  private readonly entries: DiagnosticEventEntry[] = [];

  constructor(maxEntries = MOBILE_DIAGNOSTICS_MAX_ENTRIES) {
    this.maxEntries = Math.max(1, Math.floor(maxEntries));
  }

  record(
    category: DiagnosticCategory,
    event: string,
    detail?: string,
    extraSecrets?: readonly string[],
    now: Date = new Date(),
  ): DiagnosticEventEntry {
    const entry: DiagnosticEventEntry = {
      ts: now.toISOString(),
      category,
      event: sanitizeField(event, extraSecrets),
      ...(detail !== undefined && detail.length > 0
        ? { detail: sanitizeField(detail, extraSecrets) }
        : {}),
    };
    if (this.entries.length >= this.maxEntries) {
      this.entries.shift();
    }
    this.entries.push(entry);
    return entry;
  }

  getEntries(): readonly DiagnosticEventEntry[] {
    return [...this.entries];
  }

  getSize(): number {
    return this.entries.length;
  }

  clear(): void {
    this.entries.length = 0;
  }
}

export const mobileDiagnostics = new MobileDiagnosticsBuffer(MOBILE_DIAGNOSTICS_MAX_ENTRIES);

export function recordDiagnosticEvent(
  category: DiagnosticCategory,
  event: string,
  detail?: string,
  extraSecrets?: readonly string[],
): DiagnosticEventEntry {
  return mobileDiagnostics.record(category, event, detail, extraSecrets);
}

export function getDiagnosticEvents(): readonly DiagnosticEventEntry[] {
  return mobileDiagnostics.getEntries();
}

export function clearDiagnosticEvents(): void {
  mobileDiagnostics.clear();
}

export function buildMobileDiagnosticsSnapshot(
  input: MobileDiagnosticsSnapshotInput,
  env?: MobileDiagnosticsEnv,
): MobileDiagnosticsSnapshot {
  const win =
    env && 'window' in env
      ? env.window
      : typeof window !== 'undefined'
        ? (window as unknown as NonNullable<MobileDiagnosticsEnv['window']>)
        : null;
  const nav =
    env && 'navigator' in env
      ? env.navigator
      : typeof navigator !== 'undefined'
        ? (navigator as unknown as NonNullable<MobileDiagnosticsEnv['navigator']>)
        : null;
  const now = env?.now ? env.now() : new Date();
  const buffer = input.buffer ?? mobileDiagnostics;

  const viewport: MobileDiagnosticsViewport = {
    width: Math.round(finiteOr(win?.innerWidth, 0)),
    height: Math.round(finiteOr(win?.innerHeight, 0)),
  };

  const rawVv = win?.visualViewport ?? null;
  const visualViewport: MobileDiagnosticsVisualViewport | null = rawVv
    ? {
        width: Math.round(finiteOr(rawVv.width, viewport.width)),
        height: Math.round(finiteOr(rawVv.height, viewport.height)),
        offsetTop: Math.round(finiteOr(rawVv.offsetTop, 0)),
        scale: Number(finiteOr(rawVv.scale, 1).toFixed(2)),
      }
    : null;

  const dpr = Number(finiteOr(win?.devicePixelRatio, 1).toFixed(2));
  const rawUa = typeof nav?.userAgent === 'string' ? nav.userAgent : 'unknown';

  return {
    capturedAt: now.toISOString(),
    viewport,
    visualViewport,
    dpr,
    hardwareTier: input.hardwareTier,
    activeTier: input.activeTier,
    inputMode: input.inputMode,
    audioState: sanitizeField(input.audioState, input.extraSecrets),
    wsState: input.wsState,
    userAgent: sanitizeField(rawUa, input.extraSecrets),
    events: buffer.getEntries(),
  };
}

export function formatMobileDiagnosticsReport(
  snapshot: MobileDiagnosticsSnapshot,
  extraSecrets?: readonly string[],
): string {
  const raw = JSON.stringify(snapshot, null, 2);
  return redactSecrets(raw, extraSecrets);
}

export async function copyMobileDiagnosticsReport(
  snapshot: MobileDiagnosticsSnapshot,
  extraSecrets?: readonly string[],
  env?: ShareOrCopyEnv,
): Promise<{ readonly copied: boolean; readonly report: string }> {
  const report = formatMobileDiagnosticsReport(snapshot, extraSecrets);
  const copied = await copyTextWithFallback(report, env);
  return { copied, report };
}
