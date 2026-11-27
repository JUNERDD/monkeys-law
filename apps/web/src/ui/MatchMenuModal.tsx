import type { GamePhase } from '@monkeys-law/shared';
import { useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../i18n/index.js';
import type { GraphicsQualityTier, GraphicsSettings } from '../render/graphicsSettings.js';
import { CAMERA_MODES } from './cameraMode.js';
import type { CameraMode } from './cameraMode.js';
import { ArenaIcon } from './icons.js';
import { Keycap, ModalFrame, ToggleSwitch } from './primitives.js';
import { GraphicsSettingsPanel } from './shared/GraphicsSettingsPanel.js';

export function requiresLeaveConfirmation(phase: GamePhase): boolean {
  return (
    phase === 'ROUND_INTRO' ||
    phase === 'ROUND_ACTIVE' ||
    phase === 'ROUND_END' ||
    phase === 'WAVE_CLEAR'
  );
}

export interface MatchMenuModalProps {
  readonly roomCode: string;
  readonly activePhase: GamePhase;
  readonly isHost: boolean;
  readonly onClose: () => void;
  readonly onAbortMatch: () => void;
  readonly onLeaveRoom: () => void;
  readonly cameraMode: CameraMode;
  readonly onChangeCameraMode: (mode: CameraMode) => void;
  readonly muted: boolean;
  readonly musicMuted: boolean;
  readonly onToggleMute: () => void;
  readonly onToggleMusic: () => void;
  readonly graphicsSettings: GraphicsSettings;
  readonly autoEffectiveTier: GraphicsQualityTier;
  readonly detectedHardwareTier: GraphicsQualityTier;
  readonly onChangeGraphicsSettings: (next: GraphicsSettings) => void;
}

export function MatchMenuModal({
  roomCode,
  activePhase,
  isHost,
  onClose,
  onAbortMatch,
  onLeaveRoom,
  cameraMode,
  onChangeCameraMode,
  muted,
  musicMuted,
  onToggleMute,
  onToggleMusic,
  graphicsSettings,
  autoEffectiveTier,
  detectedHardwareTier,
  onChangeGraphicsSettings,
}: MatchMenuModalProps): JSX.Element {
  const { messages } = useI18n();
  const [confirmingLeave, setConfirmingLeave] = useState(false);

  const canAbortToLobby = isHost && activePhase !== 'LOBBY_WARMUP';
  const needsLeaveConfirm = requiresLeaveConfirmation(activePhase);
  const sfxEnabled = !muted;
  const musicEnabled = !musicMuted && !muted;

  const handleLeaveClick = () => {
    if (needsLeaveConfirm && !confirmingLeave) {
      setConfirmingLeave(true);
      return;
    }
    onLeaveRoom();
  };

  return (
    <ModalFrame
      title={messages.matchMenu.title}
      subtitle={messages.matchMenu.subtitleRoom(roomCode)}
      maxWidth="lg"
      zIndex="top"
      onClose={onClose}
      headerRight={
        <button
          type="button"
          onClick={onClose}
          aria-label={messages.common.close}
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] text-[var(--ink-muted)] transition-[border-color,color] duration-150 hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
        >
          <ArenaIcon name="close" size={16} />
        </button>
      }
    >
      <div data-testid="match-menu-dialog" className="space-y-5">
        <div className="space-y-2.5">
          <button
            type="button"
            data-testid="match-menu-resume"
            onClick={onClose}
            className="va-text-body flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl bg-[var(--accent-primary)] px-4 py-3 font-extrabold text-[var(--accent-ink)] shadow-[var(--shadow-cta)] transition-[background-color,transform] duration-150 hover:bg-[var(--accent-hover)] active:translate-y-0.5"
          >
            <span className="inline-flex items-center gap-2">
              <ArenaIcon name="play" size={16} />
              <span>{messages.matchMenu.resume}</span>
            </span>
            <Keycap className="border-black/25 bg-black/15 text-[var(--accent-ink)]">Esc</Keycap>
          </button>

          {canAbortToLobby && (
            <button
              type="button"
              data-testid="match-menu-return-lobby"
              onClick={onAbortMatch}
              className="flex w-full cursor-pointer items-start gap-3 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-4 py-3 text-left transition-[border-color,background-color] duration-150 hover:border-[var(--accent-bright)]"
            >
              <ArenaIcon
                name="arrowLeft"
                size={18}
                className="mt-0.5 shrink-0 text-[var(--tone-warning)]"
              />
              <div className="min-w-0">
                <div className="va-text-body font-bold text-[var(--ink-primary)]">
                  {messages.matchMenu.returnToLobby}
                </div>
                <p className="va-text-sm mt-0.5 text-[var(--ink-muted)]">
                  {messages.matchMenu.returnToLobbyDesc}
                </p>
              </div>
            </button>
          )}

          {confirmingLeave ? (
            <div
              data-testid="match-menu-leave-confirm-bar"
              className="rounded-xl border border-[var(--tone-danger)]/75 bg-[var(--surface-danger-bg)] p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <span className="va-text-sm font-bold text-[var(--ink-primary)]">
                  {messages.matchMenu.confirmLeaveTitle}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="match-menu-cancel-leave"
                    onClick={() => setConfirmingLeave(false)}
                    className="va-text-sm cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3 py-1.5 font-bold text-[var(--ink-primary)] hover:border-[var(--accent-bright)]"
                  >
                    {messages.matchMenu.cancel}
                  </button>
                  <button
                    type="button"
                    data-testid="match-menu-confirm-leave"
                    onClick={onLeaveRoom}
                    className="va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--tone-danger)] px-3.5 py-1.5 font-extrabold text-white hover:opacity-90"
                  >
                    <ArenaIcon name="leave" size={14} />
                    <span>{messages.matchMenu.confirmLeaveButton}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              data-testid="match-menu-leave"
              onClick={handleLeaveClick}
              className="flex w-full cursor-pointer items-start gap-3 rounded-xl border border-[var(--tone-danger)]/45 bg-[var(--surface-input)] px-4 py-3 text-left transition-[border-color,background-color] duration-150 hover:border-[var(--tone-danger)] hover:bg-[var(--surface-danger-bg)]"
            >
              <ArenaIcon
                name="leave"
                size={18}
                className="mt-0.5 shrink-0 text-[var(--tone-danger)]"
              />
              <div className="min-w-0">
                <div className="va-text-body font-bold text-[var(--ink-primary)]">
                  {messages.matchMenu.leaveMatch}
                </div>
                <p className="va-text-sm mt-0.5 text-[var(--ink-muted)]">
                  {messages.matchMenu.leaveMatchDesc}
                </p>
              </div>
            </button>
          )}
        </div>

        <section className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
          <h3 className="va-text-sm font-extrabold text-[var(--ink-muted)]">
            {messages.matchMenu.quickAudioHeading}
          </h3>

          <div
            role="radiogroup"
            aria-label={messages.camera.ariaLabel}
            className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] p-1"
          >
            {CAMERA_MODES.map((mode) => {
              const selected = cameraMode === mode;
              const modeText = messages.camera.modes[mode];
              return (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={(ev) => {
                    onChangeCameraMode(mode);
                    ev.currentTarget.blur();
                  }}
                  className={`cursor-pointer rounded-lg px-2 py-1.5 text-[12px] font-extrabold transition-[background-color,color] duration-150 ${
                    selected
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)] shadow-sm'
                      : 'text-[var(--ink-muted)] hover:bg-[var(--surface-tint)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {modeText.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-2.5">
            <ToggleSwitch
              label={messages.settings.soundEffectsLabel}
              checked={sfxEnabled}
              onChange={() => onToggleMute()}
            />
            <ToggleSwitch
              label={messages.settings.backgroundMusicLabel}
              description={muted ? messages.settings.audioMutedNote : undefined}
              checked={musicEnabled}
              disabled={muted}
              onChange={() => onToggleMusic()}
            />
          </div>
        </section>

        <section className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
          <h3 className="va-text-sm font-extrabold text-[var(--ink-muted)]">
            {messages.graphics.sectionTitle}
          </h3>
          <GraphicsSettingsPanel
            settings={graphicsSettings}
            autoEffectiveTier={autoEffectiveTier}
            detectedHardwareTier={detectedHardwareTier}
            onChangeSettings={onChangeGraphicsSettings}
            compact
          />
        </section>
      </div>
    </ModalFrame>
  );
}
