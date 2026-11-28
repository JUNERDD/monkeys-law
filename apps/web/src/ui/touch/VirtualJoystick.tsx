import { clamp } from '@monkeys-law/shared';
import { useEffect, useRef, useState } from 'react';
import type { JSX, PointerEvent } from 'react';
import { useI18n } from '../../i18n/index.js';
import { triggerTouchHaptic } from '../../input/haptics.js';
import type { InputController } from '../../input/inputController.js';
import { readTouchMobileCopy } from '../../input/touchSettings.js';
import { CEL_INK } from '../../render/mascot/celArtStyle.js';

export const JOYSTICK_DEADZONE = 0.14;
export const PLATFORM_CARDINAL_SNAP_DEG = 22;
export const PLATFORM_DROP_THROUGH_THRESHOLD = 0.65;
export const JOYSTICK_BASE_DIAMETER_PX = 122;
export const JOYSTICK_KNOB_DIAMETER_PX = 50;
export const JOYSTICK_EDGE_GUARD_MIN_PX = 20;

const SNAP_RAD = (PLATFORM_CARDINAL_SNAP_DEG * Math.PI) / 180;
const HALF_PI = Math.PI / 2;
const ZERO_VEC: TouchStickVector = {
  moveX: 0,
  moveY: 0,
  knobX: 0,
  knobY: 0,
  dropThroughCue: false,
};

export interface TouchStickVector {
  readonly moveX: number;
  readonly moveY: number;
  readonly knobX: number;
  readonly knobY: number;
  readonly dropThroughCue: boolean;
}

/**
 * Quantizes offset `(dx, dy)` into normalized `(moveX, moveY)` plus knob coordinates.
 * 2D platform mode applies symmetric `±22°` cardinal snap and flags drop-through (`moveY > 0.65`);
 * 2.5D belt-scroll preserves smooth 360° analog steering.
 */
export function computeTouchStickVector(
  dx: number,
  dy: number,
  maxRadius: number,
  isBeltScroll: boolean,
): TouchStickVector {
  if (!Number.isFinite(dx + dy + maxRadius) || maxRadius <= 0) return ZERO_VEC;
  const dist = Math.hypot(dx, dy);
  const rawMag = Math.min(1, dist / maxRadius);
  if (dist <= 0 || rawMag <= JOYSTICK_DEADZONE) return ZERO_VEC;

  const mag = clamp((rawMag - JOYSTICK_DEADZONE) / (1 - JOYSTICK_DEADZONE), 0, 1);
  const ux = dx / dist;
  const uy = dy / dist;
  const knobDist = Math.min(dist, maxRadius);
  const knobX = ux * knobDist;
  const knobY = uy * knobDist;
  if (isBeltScroll) {
    return {
      moveX: clamp(ux * mag, -1, 1),
      moveY: clamp(uy * mag, -1, 1),
      knobX,
      knobY,
      dropThroughCue: false,
    };
  }

  const angle = Math.atan2(uy, ux);
  let [moveX, moveY] = [ux * mag, uy * mag];
  if (Math.abs(angle) <= SNAP_RAD) [moveX, moveY] = [mag, 0];
  else if (Math.abs(Math.abs(angle) - Math.PI) <= SNAP_RAD) [moveX, moveY] = [-mag, 0];
  else if (Math.abs(angle - HALF_PI) <= SNAP_RAD) [moveX, moveY] = [0, mag];
  else if (Math.abs(angle + HALF_PI) <= SNAP_RAD) [moveX, moveY] = [0, -mag];

  const clampedY = clamp(moveY, -1, 1);
  return {
    moveX: clamp(moveX, -1, 1),
    moveY: clampedY,
    knobX,
    knobY,
    dropThroughCue: clampedY > PLATFORM_DROP_THROUGH_THRESHOLD,
  };
}

/** Clamps a floating joystick anchor inside safe zone bounds so the cel ring never clips gutters. */
export function clampFloatingStickOrigin(
  localX: number,
  localY: number,
  zoneWidth: number,
  zoneHeight: number,
  baseRadius: number,
): { readonly x: number; readonly y: number } {
  return {
    x: clamp(localX, baseRadius, Math.max(baseRadius * 2, zoneWidth) - baseRadius),
    y: clamp(localY, baseRadius, Math.max(baseRadius * 2, zoneHeight) - baseRadius),
  };
}

export interface VirtualJoystickProps {
  readonly inputController: Pick<InputController, 'setTouchStick' | 'releaseTouchStick'>;
  readonly isBeltScroll: boolean;
  readonly invertControls: boolean;
  readonly floating: boolean;
  readonly leftHandedMirror: boolean;
  readonly scale: number;
  readonly opacity: number;
  readonly hapticsEnabled: boolean;
  readonly onTouchInteract?: () => void;
  readonly disabled?: boolean;
}

interface StickVisual {
  readonly active: boolean;
  readonly knobX: number;
  readonly knobY: number;
  readonly dropThroughCue: boolean;
  readonly floatingOrigin: { readonly x: number; readonly y: number } | null;
}

const IDLE_VISUAL: StickVisual = {
  active: false,
  knobX: 0,
  knobY: 0,
  dropThroughCue: false,
  floatingOrigin: null,
};
const THEMES = [
  {
    baseBg: 'linear-gradient(180deg, rgba(33,56,43,0.84) 0%, rgba(16,29,21,0.9) 100%)',
    knobBg: 'linear-gradient(180deg, #FFF5D6 0%, #F4C430 56%, #C98B16 100%)',
    shadow: '0 4px 0 #12100e, inset 0 2px 0 rgba(244,196,48,0.28)',
    ring: 'rgba(212,164,74,0.34)',
  },
  {
    baseBg: 'linear-gradient(180deg, rgba(64,24,96,0.86) 0%, rgba(28,12,46,0.9) 100%)',
    knobBg: 'linear-gradient(180deg, #E9D5FF 0%, #A855F7 58%, #6D28D9 100%)',
    shadow: '0 4px 0 #12100e, 0 0 0 2.5px #A855F7, inset 0 2px 0 rgba(233,213,255,0.34)',
    ring: 'rgba(216,180,254,0.52)',
  },
] as const;

function tryCapture(el: Element | null | undefined, id: number, acquire: boolean): void {
  try {
    if (acquire) el?.setPointerCapture?.(id);
    else el?.releasePointerCapture?.(id);
  } catch {
    // Ignore unsupported synthetic pointer capture.
  }
}

export function VirtualJoystick(props: VirtualJoystickProps): JSX.Element {
  const { inputController, isBeltScroll, invertControls, floating, leftHandedMirror } = props;
  const disabled = props.disabled ?? false;
  const { locale, messages } = useI18n();
  const activePointerIdRef = useRef<number | null>(null);
  const originClientRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const prevDropCueRef = useRef(false);
  const [rawVisual, setVisual] = useState<StickVisual>(IDLE_VISUAL);
  const visual = disabled ? IDLE_VISUAL : rawVisual;

  const clampedScale = clamp(props.scale, 0.85, 1.25);
  const baseDiameter = Math.round(JOYSTICK_BASE_DIAMETER_PX * clampedScale);
  const baseRadius = baseDiameter / 2;
  const knobDiameter = Math.round(JOYSTICK_KNOB_DIAMETER_PX * clampedScale);
  const maxTravel = Math.max(24, Math.round(baseRadius - knobDiameter * 0.36));

  useEffect(() => {
    const release = () => {
      const id = activePointerIdRef.current;
      if (id === null) return;
      activePointerIdRef.current = null;
      prevDropCueRef.current = false;
      inputController.releaseTouchStick(id);
    };
    if (disabled) {
      release();
    }
    return release;
  }, [disabled, inputController]);

  const applySample = (
    clientX: number,
    clientY: number,
    pointerId: number,
    originOverride?: { readonly x: number; readonly y: number } | null,
  ) => {
    const vec = computeTouchStickVector(
      clientX - originClientRef.current.x,
      clientY - originClientRef.current.y,
      maxTravel,
      isBeltScroll,
    );
    if (vec.dropThroughCue && !prevDropCueRef.current)
      triggerTouchHaptic('dropThrough', props.hapticsEnabled);
    prevDropCueRef.current = vec.dropThroughCue;
    setVisual((prev) => ({
      active: true,
      knobX: vec.knobX,
      knobY: vec.knobY,
      dropThroughCue: vec.dropThroughCue,
      floatingOrigin: originOverride !== undefined ? originOverride : prev.floatingOrigin,
    }));
    inputController.setTouchStick(vec.moveX, vec.moveY, pointerId);
  };

  const handlePointerDown = (ev: PointerEvent<HTMLDivElement>) => {
    if (
      disabled ||
      (ev.pointerType === 'mouse' && ev.button !== 0) ||
      activePointerIdRef.current !== null
    )
      return;
    ev.preventDefault?.();
    ev.stopPropagation?.();
    props.onTouchInteract?.();
    tryCapture(ev.currentTarget, ev.pointerId, true);
    const rect = ev.currentTarget?.getBoundingClientRect?.() ?? {
      left: 0,
      top: 0,
      width: baseDiameter * 2,
      height: baseDiameter * 1.8,
    };
    activePointerIdRef.current = ev.pointerId;
    prevDropCueRef.current = false;
    const floatingOrigin = floating
      ? clampFloatingStickOrigin(
          ev.clientX - rect.left,
          ev.clientY - rect.top,
          rect.width,
          rect.height,
          baseRadius,
        )
      : null;
    originClientRef.current = floating
      ? { x: ev.clientX, y: ev.clientY }
      : { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    applySample(ev.clientX, ev.clientY, ev.pointerId, floatingOrigin);
  };

  const handlePointerMove = (ev: PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current === null || ev.pointerId !== activePointerIdRef.current) return;
    ev.preventDefault?.();
    applySample(ev.clientX, ev.clientY, ev.pointerId);
  };

  const handlePointerEnd = (ev: PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current === null || ev.pointerId !== activePointerIdRef.current) return;
    ev.preventDefault?.();
    activePointerIdRef.current = null;
    prevDropCueRef.current = false;
    tryCapture(ev.currentTarget, ev.pointerId, false);
    setVisual(IDLE_VISUAL);
    inputController.releaseTouchStick(ev.pointerId);
  };

  const theme = THEMES[invertControls ? 1 : 0];
  const edgeGuard = `max(${JOYSTICK_EDGE_GUARD_MIN_PX}px, calc(var(--${leftHandedMirror ? 'sar' : 'sal'}, 0px) + 12px))`;
  const restingPos = !floating
    ? { left: '0px', top: '0px' }
    : visual.floatingOrigin
      ? {
          left: `${visual.floatingOrigin.x - baseRadius}px`,
          top: `${visual.floatingOrigin.y - baseRadius}px`,
        }
      : { [leftHandedMirror ? 'right' : 'left']: '12px', bottom: '12px' };

  return (
    <div
      data-testid="touch-virtual-joystick-zone"
      data-floating={floating ? 'true' : 'false'}
      data-mirror={leftHandedMirror ? 'true' : 'false'}
      data-mode={isBeltScroll ? 'belt' : 'platform'}
      data-inverted={invertControls ? 'true' : 'false'}
      data-drop-through={visual.dropThroughCue ? 'true' : 'false'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onLostPointerCapture={handlePointerEnd}
      className="va-touch-none pointer-events-auto fixed select-none"
      style={{
        [leftHandedMirror ? 'right' : 'left']: edgeGuard,
        bottom: 'max(12px, calc(var(--sab, 0px) + 8px))',
        width: floating ? 'min(42vw, 290px)' : `${baseDiameter}px`,
        height: floating ? 'min(54dvh, 236px)' : `${baseDiameter}px`,
      }}
    >
      <div
        data-testid="touch-virtual-joystick-base"
        className="pointer-events-none absolute flex items-center justify-center rounded-full"
        style={{
          ...restingPos,
          width: `${baseDiameter}px`,
          height: `${baseDiameter}px`,
          opacity: visual.active ? clamp(props.opacity + 0.14, 0.45, 0.96) : props.opacity,
          background: theme.baseBg,
          border: `3px solid ${CEL_INK}`,
          boxShadow: theme.shadow,
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 rounded-full border-2 border-dashed"
          style={{ borderColor: theme.ring }}
        />
        {!isBeltScroll && (
          <span
            aria-hidden="true"
            data-testid="touch-joystick-drop-cue"
            className={`pointer-events-none absolute bottom-1.5 flex items-center justify-center rounded-full px-1.5 text-[10px] font-black leading-none transition-transform duration-100 ${
              visual.dropThroughCue
                ? 'scale-110 bg-[#F4C430] text-[#181412] shadow-[0_1.5px_0_#181412]'
                : 'text-[#d2c3a4]/65'
            }`}
          >
            ▼
          </span>
        )}
        {invertControls && (
          <span
            data-testid="touch-joystick-inverted-badge"
            className="pointer-events-none absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md border-2 border-[#181412] bg-[#7E22CE] px-1.5 py-0.5 text-[9.5px] font-black uppercase tracking-wider text-[#FAF5FF] shadow-[0_2px_0_#12100e]"
          >
            {readTouchMobileCopy(messages, locale, 'touchInverted')}
          </span>
        )}
        <div
          data-testid="touch-virtual-joystick-knob"
          className="pointer-events-none flex items-center justify-center rounded-full"
          style={{
            width: `${knobDiameter}px`,
            height: `${knobDiameter}px`,
            transform: `translate3d(${visual.knobX.toFixed(1)}px, ${visual.knobY.toFixed(1)}px, 0)`,
            background: theme.knobBg,
            border: `3px solid ${CEL_INK}`,
            boxShadow:
              '0 3px 0 #12100e, inset 0 2px 0 rgba(255,253,245,0.55), inset 0 -3px 0 rgba(24,20,18,0.22)',
          }}
        >
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-full border border-[#181412] bg-[#FFFDF5]/70"
          />
        </div>
      </div>
    </div>
  );
}
