import type { ActiveRuleSlot, GamePhase, PackedPlayer, PackedPveState } from '@monkeys-law/shared';
import { memo, useEffect, useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { BossHealthBar } from '../banners/BossHealthBar.js';
import { PvePartyHudCards } from '../banners/PvePartyHudCards.js';
import { getNextCameraMode } from '../cameraMode.js';
import type { CameraMode } from '../cameraMode.js';
import { ArenaIcon } from '../icons.js';
import { retainTouchHudHeaderMount, useSyncedActiveRules } from './touchHudMode.js';
import { TouchChalkBar, TouchPvpCombatStrip, TouchRulesDrawer } from './TouchHudHeaderParts.js';

export interface TouchHudHeaderProps {
  readonly phase: GamePhase;
  readonly phaseTimeLeftSec: number;
  readonly round: number;
  readonly totalRounds: number;
  readonly shrinkWarning: boolean;
  readonly suddenDeath?: boolean;
  readonly collapseProgress?: number;
  readonly maxStocks: number;
  readonly isPveActive: boolean;
  readonly isBeltScrollHud: boolean;
  readonly pveState: PackedPveState | null;
  readonly localPlayer: PackedPlayer | null;
  readonly resolvedLocalId: string | null;
  readonly heroDockPlayers: readonly PackedPlayer[];
  readonly activeBoss: PackedPlayer | null;
  readonly hasDownedAlly: boolean;
  readonly activeRules?: readonly ActiveRuleSlot[];
  readonly sketchEnabled?: boolean;
  readonly cameraMode: CameraMode;
  readonly onChangeCameraMode?: (mode: CameraMode) => void;
  readonly onOpenMatchMenu?: () => void;
}

/**
 * Mode-aware cel-vector compact combat top HUD header for touch/mobile & unfolded foldables:
 * - 2.5D Belt-Scroll PvE: compact `PvePartyHudCards` + top-docked `BossHealthBar` (off `bottom-3`).
 * - Ink Forge: compact `0–100` chalk meter bar directly in the header.
 * - PvP / Combat: local & opponent stocks/damage%, `0–99%` ult badge, weapon ammo & skill CD cues.
 * - Zero `0–58px` collision: collapses `TopRuleBar` into a tappable rules badge/drawer, preserves
 *   `SPECTATOR_QUEUED`/`ELIMINATED` camera toggle & queue banner, and exposes quick Match Menu `≡`.
 */
function TouchHudHeaderInner({
  phase,
  phaseTimeLeftSec,
  round,
  totalRounds,
  shrinkWarning,
  suddenDeath = false,
  collapseProgress,
  maxStocks,
  isPveActive,
  isBeltScrollHud,
  pveState,
  localPlayer,
  resolvedLocalId,
  heroDockPlayers,
  activeBoss,
  hasDownedAlly,
  activeRules: explicitActiveRules,
  sketchEnabled = false,
  cameraMode,
  onChangeCameraMode,
  onOpenMatchMenu,
}: TouchHudHeaderProps): JSX.Element {
  const { messages } = useI18n();
  const [rulesDrawerOpen, setRulesDrawerOpen] = useState(false);
  const activeRules = useSyncedActiveRules(explicitActiveRules);

  useEffect(() => retainTouchHudHeaderMount(), []);

  const collapseActive =
    !isPveActive &&
    phase === 'ROUND_ACTIVE' &&
    collapseProgress !== undefined &&
    collapseProgress > 0;
  const isDangerClock = suddenDeath || shrinkWarning || collapseActive;
  const showMatchTimer = phase !== 'ROUND_ACTIVE' && phase !== 'LOBBY_WARMUP';
  const isSpectatorQueued = localPlayer?.lifecycle === 'SPECTATOR_QUEUED';
  const isEliminated = localPlayer?.lifecycle === 'ELIMINATED';
  const showSpectatorControls = isSpectatorQueued || isEliminated;

  const localChalk =
    localPlayer?.chalk ?? heroDockPlayers.find((p) => p.id === resolvedLocalId)?.chalk;
  const showChalkMeter = sketchEnabled || localChalk !== undefined;
  const chalkPct = localChalk ?? 0;

  const nextCameraMode = getNextCameraMode(cameraMode);
  const switchCameraLabel = messages.mobile.hudSwitchCamera;
  const spectatingLabel = messages.mobile.hudSpectating;
  const reviveAllyLabel = messages.mobile.hudReviveAlly;
  const rulesBadgeLabel = `${messages.mobile.hudRulesBadge} ${activeRules.length}`;

  return (
    <header
      data-testid="touch-hud-header"
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingLeft: 'max(6px, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(6px, env(safe-area-inset-right, 0px))',
      }}
      className="va-hud-contain pointer-events-none fixed inset-x-0 top-0 z-35 flex flex-col"
    >
      <div className="pointer-events-auto flex min-h-[40px] items-center gap-1 border-b-[2.5px] border-[#181412] bg-[#111a14]/95 px-1.5 py-1 shadow-[0_3px_0_#12100e] min-[480px]:gap-1.5">
        {onOpenMatchMenu && (
          <button
            type="button"
            data-testid="touch-hud-menu-btn"
            onClick={(ev) => {
              onOpenMatchMenu();
              ev.currentTarget.blur();
            }}
            title={messages.matchMenu.buttonTitle}
            aria-label={messages.matchMenu.buttonTitle}
            className="va-hardware-switch inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#F4C430] min-[480px]:h-8 min-[480px]:w-8"
          >
            <ArenaIcon name="menu" size={14} />
          </button>
        )}

        {isBeltScrollHud ? (
          <PvePartyHudCards
            compact
            heroDockPlayers={heroDockPlayers}
            pveState={pveState}
            resolvedLocalId={resolvedLocalId}
          />
        ) : (
          <TouchPvpCombatStrip
            heroDockPlayers={heroDockPlayers}
            resolvedLocalId={resolvedLocalId}
            maxStocks={maxStocks}
          />
        )}

        {showChalkMeter && <TouchChalkBar chalkPct={chalkPct} />}

        <div className="flex shrink-0 items-center gap-1">
          {/* Compact Round/Wave + Timer Pill */}
          {!isBeltScrollHud && (
            <div
              data-testid="touch-hud-timer"
              className={`flex h-7 items-center gap-0.5 rounded-lg border-[2px] border-[#181412] px-1 text-[9.5px] font-black leading-none tabular-nums shadow-[0_2px_0_#12100e] min-[480px]:gap-1 min-[480px]:px-1.5 min-[480px]:text-[10px] ${
                isDangerClock ? 'bg-[#451215] text-[#FFE4E6]' : 'bg-[#17251d] text-[#F4D474]'
              }`}
              style={{ fontFamily: 'var(--font-display)' }}
            >
              <span>
                {isPveActive && pveState
                  ? messages.pve.waveCounter(Math.max(1, pveState.waveIndex), pveState.totalWaves)
                  : messages.phaseBanners.roundShort(round, totalRounds)}
              </span>
              {showMatchTimer && (
                <span className="rounded bg-[#101813] px-1 py-0.5 text-[#FEF08A]">
                  {messages.common.secondsShort(Math.max(0, Math.ceil(phaseTimeLeftSec)))}
                </span>
              )}
            </div>
          )}

          {/* Tappable Rules Count Badge (replaces 0-58px TopRuleBar) */}
          <button
            type="button"
            data-testid="touch-hud-rules-btn"
            aria-expanded={rulesDrawerOpen}
            onClick={(ev) => {
              setRulesDrawerOpen((open) => !open);
              ev.currentTarget.blur();
            }}
            className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg border-[2px] border-[#181412] px-1.5 text-[9.5px] font-black leading-none shadow-[0_2px_0_#12100e] min-[480px]:px-2 min-[480px]:text-[10px] ${
              rulesDrawerOpen
                ? 'bg-[#F4C430] text-[#181412]'
                : activeRules.length > 0
                  ? 'bg-[#2a1d34] text-[#FEF3C7]'
                  : 'bg-[#17251d] text-[#c8b288]'
            }`}
          >
            <ArenaIcon
              name="paw"
              size={11}
              className={rulesDrawerOpen ? 'text-[#181412]' : 'text-[#F4C430]'}
            />
            <span className="tabular-nums">{rulesBadgeLabel}</span>
          </button>

          {/* Spectator / Camera Mode Toggle */}
          {onChangeCameraMode && (
            <button
              type="button"
              data-testid="touch-hud-camera-btn"
              onClick={(ev) => {
                onChangeCameraMode(nextCameraMode);
                ev.currentTarget.blur();
              }}
              aria-label={`${switchCameraLabel}: ${messages.camera.modes[cameraMode].label}`}
              title={messages.camera.switchModeTitle(
                messages.camera.modes[cameraMode].label,
                messages.camera.modes[nextCameraMode].label,
              )}
              className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg border-[2px] border-[#181412] px-1.5 text-[10px] font-black leading-none shadow-[0_2px_0_#12100e] ${
                showSpectatorControls
                  ? 'bg-[#0f332c] text-[#5EE08D] ring-1 ring-[#5EE08D]/70'
                  : 'va-hardware-switch text-[#D1DEC8]'
              }`}
            >
              <ArenaIcon name="eye" size={12} className="shrink-0 text-[#5EE08D]" />
              <span>{messages.camera.modes[cameraMode].shortLabel}</span>
            </button>
          )}
        </div>
      </div>

      {/* Top-Docked Compact Boss Health Bar (off bottom-3 so touch controls stay unobstructed) */}
      {activeBoss && (
        <BossHealthBar activeBoss={activeBoss} isBeltScrollHud={isBeltScrollHud} compactTop />
      )}

      {/* Spectator / Eliminated Status Pill */}
      {showSpectatorControls && (
        <div className="pointer-events-none mt-1 flex justify-center px-2">
          <div
            data-testid="touch-hud-spectator-banner"
            className="inline-flex items-center gap-1.5 rounded-full border-[2px] border-[#181412] bg-[#0e2624]/95 px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#A7F3D0] shadow-[0_2px_0_#12100e]"
          >
            <ArenaIcon name="eye" size={12} className="shrink-0 text-[#5EE08D]" />
            <span>
              {isSpectatorQueued ? messages.phaseBanners.spectatingNotice : spectatingLabel}
            </span>
          </div>
        </div>
      )}

      {/* Downed Ally Revive Prompt (docked under header instead of colliding with bottom touch buttons) */}
      {hasDownedAlly && (
        <div className="pointer-events-none mt-1 flex justify-center px-2">
          <div
            data-testid="touch-hud-revive-banner"
            className="inline-flex items-center gap-1.5 rounded-full border-[2px] border-[#181412] bg-[#0a291d]/95 px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#6EE7B7] shadow-[0_2px_0_#12100e]"
          >
            <ArenaIcon name="shield" size={12} className="animate-pulse text-[#34D399]" />
            <span>{reviveAllyLabel}</span>
          </div>
        </div>
      )}

      {/* Expandable Active Rules Drawer */}
      {rulesDrawerOpen && (
        <TouchRulesDrawer activeRules={activeRules} onClose={() => setRulesDrawerOpen(false)} />
      )}
    </header>
  );
}

export const TouchHudHeader = memo(TouchHudHeaderInner);
