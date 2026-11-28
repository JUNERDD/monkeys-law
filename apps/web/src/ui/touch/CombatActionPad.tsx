import { WEAPON_BY_ID, clamp } from '@monkeys-law/shared';
import type { PackedPlayer, PackedPveState } from '@monkeys-law/shared';
import { useEffect, useRef, useState } from 'react';
import type { JSX, PointerEvent, ReactNode } from 'react';
import { useI18n } from '../../i18n/index.js';
import { triggerTouchHaptic } from '../../input/haptics.js';
import type { InputController, TouchActionId } from '../../input/inputController.js';
import { readTouchMobileCopy } from '../../input/touchSettings.js';
import { ArenaIcon } from '../icons.js';
import type { ArenaIconName } from '../icons.js';

export const SPECIAL_SWIPE_THRESHOLD_PX = 18;
const PAD_W = 228;
const PAD_H = 214;
const RING_CIRC = 2 * Math.PI * 44;
const TRACK = 'rgba(24,20,18,0.52)';

const PALETTE: Readonly<Record<string, readonly [string, string, string]>> = {
  a: ['#F95328', '#D43B18', '#9B240B'],
  j: ['#4ADE80', '#16A34A', '#14532D'],
  s: ['#38BDF8', '#0284C7', '#075985'],
  d: ['#C084FC', '#7E22CE', '#4C1D95'],
  h: ['#2DD4BF', '#0F766E', '#134E4A'],
  u0: ['#2E261C', '#241E17', '#1C1611'],
  u1: ['#FEF08A', '#F4C430', '#EA580C'],
  i: ['#FB923C', '#C2410C', '#7C2D12'],
};
const bgFor = (k: string) => {
  const [a, b, c] = PALETTE[k] ?? PALETTE['u0']!;
  return `linear-gradient(180deg,${a} 0%,${b} 60%,${c} 100%)`;
};

const PAD_SPECS = [
  ['attack', 'touch-btn-attack', 'touchAttack', 184, 174, 68, 'a', 'medium', 'sword', 22],
  ['jump', 'touch-btn-jump', 'touchJump', 112, 180, 56, 'j', 'light', 'dash', 18],
  ['special', 'touch-btn-special', 'touchSpecial', 128, 114, 56, 's', 'special', 'spark', 18],
  ['downSkill', 'touch-btn-down-skill', 'touchDownSkill', 194, 102, 50, 'd', 'special', 'bolt', 17],
  ['shield', 'touch-btn-shield', 'touchShield', 56, 134, 52, 'h', 'shield', 'shield', 18],
  ['ultimate', 'touch-btn-ultimate', 'touchUltimate', 78, 66, 48, 'u0', 'ultimate', 'star', 16],
  ['throwItem', 'touch-btn-item', 'touchItem', 144, 46, 46, 'i', 'item', 'potion', 16],
] as const;

type PadSpec = (typeof PAD_SPECS)[number];
type PadInput = Pick<InputController, 'pressTouchAction' | 'releaseTouchAction'>;

/** Resolves vertical Special swipe: symmetric `±18px` in 2D PvP, disabled (`0`) in 2.5D Belt-Scroll. */
export function resolveSpecialSwipeDirY(dy: number, isBeltScroll: boolean): -1 | 0 | 1 {
  if (isBeltScroll || !Number.isFinite(dy)) return 0;
  return dy <= -SPECIAL_SWIPE_THRESHOLD_PX ? -1 : dy >= SPECIAL_SWIPE_THRESHOLD_PX ? 1 : 0;
}

export function getTouchConsumableCounts(
  localPlayer: PackedPlayer | null | undefined,
  pveState?: PackedPveState | null,
): { readonly healPotions: number; readonly titanTonics: number; readonly titanTicks: number } {
  if (!localPlayer) return { healPotions: 0, titanTonics: 0, titanTicks: 0 };
  const prog = pveState?.heroProgress?.[localPlayer.id];
  return {
    healPotions: Math.max(0, localPlayer.potions ?? prog?.potions ?? 0),
    titanTonics: Math.max(0, localPlayer.tonics ?? prog?.tonics ?? 0),
    titanTicks: Math.max(0, localPlayer.titanTicks ?? 0),
  };
}

/** Shows Throw / Consumable button for held stage item/weapon, heal potions, or usable Titan Tonics. */
export function isTouchItemButtonVisible(
  localPlayer: PackedPlayer | null | undefined,
  pveState?: PackedPveState | null,
): boolean {
  if (!localPlayer) return false;
  if (
    Boolean((localPlayer as { readonly heldWeapon?: unknown }).heldWeapon) ||
    Boolean(localPlayer.heldItem)
  ) {
    return true;
  }
  const { healPotions, titanTonics, titanTicks } = getTouchConsumableCounts(localPlayer, pveState);
  return healPotions > 0 || (titanTonics > 0 && titanTicks <= 0);
}

function tryCapture(el: Element | null | undefined, id: number, acquire: boolean): void {
  try {
    if (acquire) el?.setPointerCapture?.(id);
    else el?.releasePointerCapture?.(id);
  } catch {
    // Ignore unsupported synthetic pointer capture.
  }
}

export interface CombatActionPadProps {
  readonly inputController: PadInput;
  readonly localPlayer: PackedPlayer | null;
  readonly pveState?: PackedPveState | null;
  readonly isBeltScroll: boolean;
  readonly leftHandedMirror: boolean;
  readonly scale: number;
  readonly opacity: number;
  readonly hapticsEnabled: boolean;
  readonly onTouchInteract?: () => void;
}

function TouchActionButton(p: {
  readonly spec: PadSpec;
  readonly pad: CombatActionPadProps;
  readonly label: string;
  readonly ultReady: boolean;
  readonly iconOverride?: ArenaIconName;
  readonly ring: readonly [number, string, string];
  readonly badge: ReactNode;
}): JSX.Element {
  const [action, testId, , x, y, dia, bgKey, haptic, baseIcon, iconSize] = p.spec;
  const icon = p.iconOverride ?? baseIcon;
  const { inputController, isBeltScroll, leftHandedMirror, hapticsEnabled } = p.pad;
  const scale = clamp(p.pad.scale, 0.85, 1.25);
  const disabled = action === 'ultimate' && !p.ultReady;
  const swipeSpecial = action === 'special' && !isBeltScroll;
  const gestureRef = useRef<{ pointerId: number; startY: number; dispatched: boolean } | null>(
    null,
  );
  const [rawPressed, setPressed] = useState(false);
  const [rawSwipeDir, setSwipeDir] = useState<-1 | 0 | 1>(0);
  const pressed = !disabled && rawPressed;
  const swipeDir = disabled ? 0 : rawSwipeDir;

  useEffect(() => {
    const release = () => {
      const g = gestureRef.current;
      gestureRef.current = null;
      if (g?.dispatched) inputController.releaseTouchAction(action, g.pointerId);
    };
    if (disabled) release();
    return release;
  }, [action, disabled, inputController]);

  const onDown = (ev: PointerEvent<HTMLButtonElement>) => {
    if (disabled || (ev.pointerType === 'mouse' && ev.button !== 0) || gestureRef.current) return;
    ev.preventDefault?.();
    ev.stopPropagation?.();
    p.pad.onTouchInteract?.();
    tryCapture(ev.currentTarget, ev.pointerId, true);
    setPressed(true);
    setSwipeDir(0);
    gestureRef.current = { pointerId: ev.pointerId, startY: ev.clientY, dispatched: !swipeSpecial };
    if (!swipeSpecial) {
      triggerTouchHaptic(haptic, hapticsEnabled);
      inputController.pressTouchAction(action, { pointerId: ev.pointerId });
    }
  };

  const onMove = (ev: PointerEvent<HTMLButtonElement>) => {
    const g = gestureRef.current;
    if (!swipeSpecial || !g || g.pointerId !== ev.pointerId || g.dispatched) return;
    const dirY = resolveSpecialSwipeDirY(ev.clientY - g.startY, false);
    if (dirY === 0) return;
    g.dispatched = true;
    setSwipeDir(dirY);
    triggerTouchHaptic('swipe', hapticsEnabled);
    inputController.pressTouchAction('special', { overrideDirY: dirY, pointerId: ev.pointerId });
  };

  const finish = (ev: PointerEvent<HTMLButtonElement>, isCancel: boolean) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== ev.pointerId) return;
    if (!isCancel) ev.preventDefault?.();
    gestureRef.current = null;
    setPressed(false);
    setSwipeDir(0);
    tryCapture(ev.currentTarget, ev.pointerId, false);
    if (!isCancel && !g.dispatched) {
      const dirY = resolveSpecialSwipeDirY(ev.clientY - g.startY, !swipeSpecial);
      triggerTouchHaptic(dirY === 0 ? haptic : 'swipe', hapticsEnabled);
      inputController.pressTouchAction(
        action,
        dirY === 0 ? { pointerId: ev.pointerId } : { overrideDirY: dirY, pointerId: ev.pointerId },
      );
      inputController.releaseTouchAction(action, ev.pointerId);
      return;
    }
    if (g.dispatched) inputController.releaseTouchAction(action, ev.pointerId);
  };

  const cx = Math.round((leftHandedMirror ? PAD_W - x : x) * scale);
  const cy = Math.round(y * scale);
  const size = Math.round(dia * scale);
  const ringRatio = clamp(p.ring[0], 0, 1);

  return (
    <button
      type="button"
      data-testid={testId}
      data-action={action}
      data-swipe-enabled={action === 'special' ? (swipeSpecial ? 'true' : 'false') : undefined}
      data-swipe-dir={action === 'special' ? String(swipeDir) : undefined}
      aria-label={p.label}
      aria-disabled={disabled ? 'true' : undefined}
      disabled={disabled}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={(ev) => finish(ev, false)}
      onPointerCancel={(ev) => finish(ev, true)}
      onLostPointerCapture={(ev) => finish(ev, true)}
      className={`va-touch-none pointer-events-auto absolute flex select-none flex-col items-center justify-center rounded-full border-[3px] border-[#181412] font-black ${disabled ? 'opacity-55' : ''} ${pressed ? 'translate-y-0.5 scale-95 shadow-[0_1px_0_#12100e,inset_0_2px_4px_rgba(0,0,0,0.45)]' : 'shadow-[0_4px_0_#12100e,inset_0_2px_0_rgba(255,253,245,0.34)]'}`}
      style={{
        left: `${cx - size / 2}px`,
        top: `${cy - size / 2}px`,
        width: `${size}px`,
        height: `${size}px`,
        background: bgFor(action === 'ultimate' && p.ultReady ? 'u1' : bgKey),
        color: action === 'ultimate' ? (p.ultReady ? '#181412' : '#E2D4B7') : '#FFFDF5',
      }}
    >
      {ringRatio > 0.005 && (
        <svg
          viewBox="0 0 100 100"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
        >
          <circle cx="50" cy="50" r="44" fill="none" stroke={p.ring[2]} strokeWidth="7" />
          <circle
            cx="50"
            cy="50"
            r="44"
            fill="none"
            stroke={p.ring[1]}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={`${RING_CIRC * ringRatio} ${RING_CIRC}`}
          />
        </svg>
      )}
      {swipeSpecial &&
        ([-1, 1] as const).map((dir) => (
          <span
            key={dir}
            aria-hidden="true"
            className={`pointer-events-none absolute text-[8px] leading-none ${dir === -1 ? '-top-1' : '-bottom-1'} ${swipeDir === dir ? 'text-[#FEF08A]' : 'text-[#E0F2FE]/80'}`}
          >
            {dir === -1 ? '▲' : '▼'}
          </span>
        ))}
      <span className="relative z-10 flex items-center justify-center">
        <ArenaIcon
          name={icon}
          size={iconSize}
          className={action === 'jump' ? '-rotate-90' : undefined}
        />
      </span>
      <span className="va-cel-ink-text-sm relative z-10 mt-0.5 text-[9px] uppercase leading-none tracking-tight">
        {p.label}
      </span>
      {p.badge}
    </button>
  );
}

export function CombatActionPad(props: CombatActionPadProps): JSX.Element {
  const { localPlayer, pveState, isBeltScroll, leftHandedMirror } = props;
  const { locale, messages } = useI18n();
  const s = clamp(props.scale, 0.85, 1.25);

  const ultPct = Math.round(clamp(localPlayer?.ultimateCharge ?? 0, 0, 100));
  const ultReady = ultPct >= 100;
  const heldWeapon = localPlayer?.heldItem ? WEAPON_BY_ID[localPlayer.heldItem] : null;
  const ammoUses = Math.max(0, localPlayer?.heldItemUses ?? 0);
  const ammoMax = heldWeapon
    ? Math.max(localPlayer?.heldItemMaxUses ?? heldWeapon.uses, ammoUses, 1)
    : 0;
  const { healPotions, titanTonics } = getTouchConsumableCounts(localPlayer, pveState);
  const itemVisible = isTouchItemButtonVisible(localPlayer, pveState);
  const itemCount = localPlayer?.heldItem ? ammoUses : healPotions > 0 ? healPotions : titanTonics;
  const itemIcon: ArenaIconName = localPlayer?.heldItem
    ? 'sword'
    : healPotions > 0
      ? 'potion'
      : 'tonic';
  const shieldRatio = clamp((localPlayer?.shieldHp ?? 100) / 100, 0, 1);

  const rings: Readonly<Partial<Record<TouchActionId, readonly [number, string, string]>>> = {
    attack: [clamp(localPlayer?.chargeRatio ?? 0, 0, 1), '#FEF08A', TRACK],
    special: [
      clamp(localPlayer?.abilityCooldownRatio ?? 0, 0, 1),
      '#0F172A',
      'rgba(14,165,233,0.28)',
    ],
    downSkill: [clamp(localPlayer?.downSpecialCooldownRatio ?? 0, 0, 1), '#1E1B4B', TRACK],
    shield: [shieldRatio < 0.99 ? shieldRatio : 0, '#99F6E4', TRACK],
    ultimate: [ultReady ? 1 : ultPct / 100, ultReady ? '#FEF08A' : '#F4C430', TRACK],
  };

  return (
    <div
      data-testid="touch-combat-action-pad"
      data-mirror={leftHandedMirror ? 'true' : 'false'}
      data-mode={isBeltScroll ? 'belt' : 'platform'}
      className="va-touch-none pointer-events-none fixed select-none"
      style={{
        [leftHandedMirror ? 'left' : 'right']:
          `max(14px, calc(var(--${leftHandedMirror ? 'sal' : 'sar'}, 0px) + 10px))`,
        bottom: 'max(12px, calc(var(--sab, 0px) + 8px))',
        width: `${Math.round(PAD_W * s)}px`,
        height: `${Math.round(PAD_H * s)}px`,
        opacity: props.opacity,
      }}
    >
      {PAD_SPECS.map((spec) => {
        const [action, , copyKey] = spec;
        if (action === 'throwItem' && !itemVisible) return null;
        const label =
          action === 'ultimate' && !ultReady
            ? `${ultPct}%`
            : readTouchMobileCopy(messages, locale, copyKey);
        const badge =
          action === 'attack' && ammoMax > 0 ? (
            <span
              data-testid="touch-weapon-ammo-dots"
              className="pointer-events-none absolute -bottom-2 flex items-center gap-0.5 rounded-full border-[1.5px] border-[#181412] bg-[#141110] px-1 py-0.5"
            >
              {Array.from({ length: Math.min(ammoMax, 6) }, (_, idx) => (
                <span
                  key={idx}
                  data-filled={idx < ammoUses ? 'true' : 'false'}
                  className="h-1.5 w-1.5 rounded-full border border-[#181412]"
                  style={{ backgroundColor: idx < ammoUses ? '#F4C430' : '#334155' }}
                />
              ))}
            </span>
          ) : action === 'throwItem' && itemCount > 0 ? (
            <span
              data-testid="touch-item-count"
              className="pointer-events-none absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full border-[1.5px] border-[#181412] bg-[#FEF08A] px-1 text-[9px] font-black leading-none text-[#181412]"
            >
              {itemCount}
            </span>
          ) : null;
        return (
          <TouchActionButton
            key={action === 'ultimate' ? `ultimate-${ultReady ? 1 : 0}` : action}
            spec={spec}
            pad={props}
            label={label}
            ultReady={ultReady}
            {...(action === 'throwItem' ? { iconOverride: itemIcon } : {})}
            ring={rings[action] ?? [0, '#4ADE80', TRACK]}
            badge={badge}
          />
        );
      })}
    </div>
  );
}
