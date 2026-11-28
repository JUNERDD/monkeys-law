import { clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import type { JSX, PointerEvent as ReactPointerEvent } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { SketchInputController } from '../../input/sketchInputController.js';
import { MIN_TOUCH_SKETCH_CHALK } from '../../input/sketchWheelHelpers.js';
import { SketchTouchWheelOverlay, resolveSketchTouchText } from './SketchTouchWheelOverlay.js';
import { useSketchTouchGesture } from './useSketchTouchGesture.js';

export { resolveSketchTouchText } from './SketchTouchWheelOverlay.js';
export type { SketchTouchGestureMode } from './useSketchTouchGesture.js';

export interface SketchTouchControlsProps {
  readonly sketchController: SketchInputController | null;
  readonly localPlayer: PackedPlayer | null;
  readonly enabled: boolean;
  readonly cooldownRemainingMs?: number;
  readonly minChalkCost?: number;
  readonly leftHandedMirror?: boolean;
  readonly buttonScale?: number;
  readonly opacity?: number;
  readonly onHaptic?: (kind: 'tap' | 'confirm' | 'cancel') => void;
  readonly onFreehandActiveChange?: (active: boolean) => void;
}

export function SketchTouchControls({
  sketchController,
  localPlayer,
  enabled,
  cooldownRemainingMs = 0,
  minChalkCost = MIN_TOUCH_SKETCH_CHALK,
  leftHandedMirror = false,
  buttonScale = 1,
  opacity = 0.78,
  onHaptic,
  onFreehandActiveChange,
}: SketchTouchControlsProps): JSX.Element | null {
  const { locale, messages } = useI18n();
  const text = resolveSketchTouchText(messages.mobile, locale);

  const chalk = localPlayer?.chalk ?? 0;
  const chalkPct = clamp(Math.round(chalk), 0, 100);
  const playerCanSketch =
    enabled &&
    sketchController !== null &&
    localPlayer !== null &&
    localPlayer.lifecycle === 'ALIVE' &&
    localPlayer.stocks > 0 &&
    localPlayer.hitstunTicks === 0;
  const canTrigger = playerCanSketch && chalk >= minChalkCost && cooldownRemainingMs <= 0;

  const g = useSketchTouchGesture({
    sketchController,
    playerCanSketch,
    canTrigger,
    leftHandedMirror,
    onHaptic,
    onFreehandActiveChange,
  });

  if (!enabled) return null;

  const safeScale = clamp(buttonScale, 0.85, 1.25);
  const safeOpacity = clamp(opacity, 0.35, 0.9);
  const stopBubble = (e: ReactPointerEvent<HTMLElement>) => e.stopPropagation();

  return (
    <>
      {g.mode === 'wheel_active' && (
        <SketchTouchWheelOverlay
          locale={locale}
          text={text}
          selectedIndex={g.selectedIndex}
          inCancelDeadzone={g.inCancelDeadzone}
          selectedAttachment={g.selectedAttachment}
          selectedColor={g.selectedColor}
          previewDraft={g.previewDraft}
          leftHandedMirror={leftHandedMirror}
          anchorX={g.anchorX}
          anchorY={g.anchorY}
          onSelectAttachment={g.handleSelectAttachment}
          onCycleColor={g.handleCycleColor}
        />
      )}

      <div
        data-testid="sketch-touch-controls"
        data-gesture-mode={g.mode}
        className="va-touch-none pointer-events-none relative z-40 select-none"
        style={{
          opacity: g.mode === 'idle' ? safeOpacity : Math.max(safeOpacity, 0.92),
          transform: `scale(${safeScale})`,
          transformOrigin: leftHandedMirror ? 'bottom left' : 'bottom right',
        }}
      >
        {g.mode === 'freehand_active' ? (
          <div
            data-testid="sketch-touch-freehand-bar"
            onPointerDown={stopBubble}
            className="va-touch-none pointer-events-auto flex flex-col gap-1.5 rounded-2xl border-[2.5px] border-[#181412] bg-[#101c16]/94 p-2 shadow-[0_4px_0_#181412]"
          >
            <div className="flex items-center justify-between gap-2 px-1 text-[10px] font-black text-[#BAE6FD]">
              <span className="va-cel-ink-text-sm">{text.sketchFreehandBarTitle}</span>
              <span className="tabular-nums text-[#FDE047]">{chalkPct}/100</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="sketch-touch-color-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  g.handleCycleColor();
                }}
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-[#181412] bg-[#1e293b] px-2.5 text-xs font-black text-[#FFFDF5] shadow-[0_2px_0_#181412]"
              >
                <span
                  className="inline-block h-3.5 w-3.5 rounded-full border-2 border-[#181412]"
                  style={{ backgroundColor: g.selectedColor }}
                />
                <span>{text.sketchColorCycle}</span>
              </button>

              <button
                type="button"
                data-testid="sketch-touch-commit-btn"
                onClick={g.handleCommitFreehand}
                className="relative min-h-[40px] overflow-hidden rounded-xl border-2 border-[#181412] bg-[#FDE047] px-3 text-xs font-black text-[#181412] shadow-[0_2px_0_#181412]"
              >
                <span className="relative z-10 flex items-center gap-1">
                  <span>{text.sketchCommitDone}</span>
                  {g.countdownMs > 0 && (
                    <span data-testid="sketch-touch-countdown" className="tabular-nums text-[10px]">
                      {(g.countdownMs / 1000).toFixed(1)}s
                    </span>
                  )}
                </span>
                {g.countdownRatio > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-1 origin-left bg-[#0284C7]"
                    style={{ transform: `scaleX(${g.countdownRatio})` }}
                  />
                )}
              </button>

              <button
                type="button"
                data-testid="sketch-touch-cancel-btn"
                onClick={g.handleCancelFreehand}
                className="min-h-[40px] rounded-xl border-2 border-[#181412] bg-[#991B1B] px-2.5 text-xs font-black text-[#FFFDF5] shadow-[0_2px_0_#181412]"
              >
                {text.sketchCancel}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            data-testid="sketch-touch-trigger"
            disabled={!canTrigger && g.mode === 'idle'}
            aria-label={text.sketchBtnLabel}
            onPointerDown={g.handleTriggerPointerDown}
            onPointerMove={g.handleGestureMove}
            onPointerUp={g.handleGestureUp}
            onPointerCancel={g.handleGestureCancel}
            className={`va-touch-none pointer-events-auto relative flex h-[56px] min-w-[68px] flex-col items-center justify-center overflow-hidden rounded-2xl border-[2.5px] border-[#181412] px-2.5 shadow-[0_3px_0_#181412] transition-transform ${
              g.mode === 'wheel_active'
                ? 'opacity-0'
                : g.mode === 'pending_tap'
                  ? 'scale-95 bg-[#0284C7] text-[#FFFDF5]'
                  : canTrigger
                    ? 'bg-[#101c16]/90 text-[#FFFDF5]'
                    : 'bg-[#1e293b]/70 text-[#94A3B8] opacity-60'
            }`}
          >
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-1.5 origin-left bg-gradient-to-r from-[#0284C7] via-[#38BDF8] to-[#FDE047]"
              style={{ transform: `scaleX(${chalkPct / 100})` }}
            />
            <span className="va-cel-ink-text-sm relative z-10 flex items-center gap-1 text-xs font-black leading-none">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full border border-[#181412]"
                style={{ backgroundColor: g.selectedColor }}
              />
              <span>{text.sketchBtnLabel}</span>
            </span>
            <span className="relative z-10 mt-0.5 text-[9px] font-extrabold leading-none text-[#BAE6FD]">
              {cooldownRemainingMs > 0
                ? `${(cooldownRemainingMs / 1000).toFixed(1)}s`
                : `${chalkPct}`}
            </span>
            <span className="sr-only">{text.sketchHoldWheelHint}</span>
          </button>
        )}
      </div>
    </>
  );
}
