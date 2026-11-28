import type { GamePhase } from '@monkeys-law/shared';
import { useState } from 'react';
import type { JSX, ReactNode } from 'react';
import { useI18n } from '../i18n/index.js';
import type { InputMode } from '../input/touchCapabilities.js';
import type { GraphicsQualityTier, GraphicsSettings } from '../render/graphicsSettings.js';
import { CAMERA_MODES } from './cameraMode.js';
import type { CameraMode } from './cameraMode.js';
import { ArenaIcon } from './icons.js';
import {
  buildMobileDiagnosticsSnapshot,
  copyMobileDiagnosticsReport,
} from './mobile/mobileDiagnostics.js';
import type { MobileDiagnosticsSnapshot } from './mobile/mobileDiagnostics.js';
import { canRequestFullscreen, requestFullscreenSafe } from './mobile/OrientationGuardOverlay.js';
import { useInputMode } from './mobile/useMobileShellEffects.js';
import { Keycap, ModalFrame, ToggleSwitch } from './primitives.js';
import { GraphicsSettingsPanel } from './shared/GraphicsSettingsPanel.js';
import { useTimeoutRegistry } from './shared/timeoutRegistry.js';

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
  readonly inputMode?: InputMode;
  readonly touchSettingsSlot?: ReactNode;
  readonly getDiagnosticsSnapshot?: () => MobileDiagnosticsSnapshot;
  readonly fullscreenAvailable?: boolean;
  readonly onRequestFullscreen?: () => void;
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
  inputMode,
  touchSettingsSlot,
  getDiagnosticsSnapshot,
  fullscreenAvailable,
  onRequestFullscreen,
}: MatchMenuModalProps): JSX.Element {
  const { messages } = useI18n();
  const activeInputMode = useInputMode(inputMode);
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const [diagStatus, setDiagStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timers = useTimeoutRegistry();

  const canAbortToLobby = isHost && activePhase !== 'LOBBY_WARMUP';
  const needsLeaveConfirm = requiresLeaveConfirmation(activePhase);
  const sfxEnabled = !muted;
  const musicEnabled = !musicMuted && !muted;
  const showFullscreen = fullscreenAvailable ?? canRequestFullscreen();
  const resumeKeycap =
    activeInputMode === 'keyboard' ? 'Esc' : activeInputMode === 'gamepad' ? 'B' : null;

  const handleLeaveClick = () => {
    if (needsLeaveConfirm && !confirmingLeave) {
      setConfirmingLeave(true);
      return;
    }
    onLeaveRoom();
  };

  const handleCopyDiagnostics = async () => {
    const snapshot =
      getDiagnosticsSnapshot?.() ??
      buildMobileDiagnosticsSnapshot({
        hardwareTier: detectedHardwareTier,
        activeTier: autoEffectiveTier,
        inputMode: activeInputMode,
        audioState: muted ? 'muted' : musicMuted ? 'sfx-only' : 'active',
        wsState: 'connected',
        extraSecrets: [roomCode],
      });
    const { copied } = await copyMobileDiagnosticsReport(snapshot, [roomCode]);
    setDiagStatus(copied ? 'copied' : 'failed');
    timers.scheduleReplacing('diag_copy_reset', () => setDiagStatus('idle'), 2200);
  };

  const handleFullscreen = () =>
    onRequestFullscreen ? onRequestFullscreen() : void requestFullscreenSafe();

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
          className="va-hardware-switch inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          <ArenaIcon name="close" size={16} />
        </button>
      }
    >
      <div data-testid="match-menu-dialog" data-input-mode={activeInputMode} className="space-y-5">
        <div className="space-y-2.5">
          <button
            type="button"
            data-game-initial
            data-testid="match-menu-resume"
            onClick={onClose}
            className="va-btn-brawler-primary va-text-body flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-4 py-3 font-extrabold"
          >
            <span className="inline-flex items-center gap-2">
              <ArenaIcon name="play" size={16} />
              <span>{messages.matchMenu.resume}</span>
            </span>
            {resumeKeycap && (
              <Keycap className="border-[#181412] bg-[#5c1607]/85 text-[#fffdf5]">
                {resumeKeycap}
              </Keycap>
            )}
          </button>

          {canAbortToLobby && (
            <button
              type="button"
              data-testid="match-menu-return-lobby"
              onClick={onAbortMatch}
              className="va-btn-brawler-slate flex w-full cursor-pointer items-start gap-3 rounded-xl px-4 py-3 text-left"
            >
              <ArenaIcon
                name="arrowLeft"
                size={18}
                className="mt-0.5 shrink-0 text-[var(--tone-warning)]"
              />
              <div className="min-w-0">
                <div className="va-text-body font-extrabold text-[var(--ink-primary)]">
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
              className="va-crest-plaque-danger rounded-xl p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <span className="va-text-sm font-extrabold text-[var(--ink-primary)]">
                  {messages.matchMenu.confirmLeaveTitle}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="match-menu-cancel-leave"
                    onClick={() => setConfirmingLeave(false)}
                    className="va-hardware-switch va-text-sm cursor-pointer rounded-lg px-3 py-1.5 font-bold"
                  >
                    {messages.matchMenu.cancel}
                  </button>
                  <button
                    type="button"
                    data-testid="match-menu-confirm-leave"
                    onClick={onLeaveRoom}
                    className="va-btn-brawler-primary va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-extrabold"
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
              className="flex w-full cursor-pointer items-start gap-3 rounded-xl border-2 border-[#181412] bg-[#241313] px-4 py-3 text-left shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[var(--tone-danger)]/45 transition-[background-color,transform] duration-150 hover:bg-[#331817] active:translate-y-0.5"
            >
              <ArenaIcon
                name="leave"
                size={18}
                className="mt-0.5 shrink-0 text-[var(--tone-danger)]"
              />
              <div className="min-w-0">
                <div className="va-text-body font-extrabold text-[var(--ink-primary)]">
                  {messages.matchMenu.leaveMatch}
                </div>
                <p className="va-text-sm mt-0.5 text-[var(--ink-muted)]">
                  {messages.matchMenu.leaveMatchDesc}
                </p>
              </div>
            </button>
          )}
        </div>

        <section className="space-y-3 border-t-2 border-[#181412] pt-4">
          <h3 className="va-text-sm font-extrabold text-[#e2d4b7]">
            {messages.matchMenu.quickAudioHeading}
          </h3>

          <div
            role="radiogroup"
            aria-label={messages.camera.ariaLabel}
            className="grid grid-cols-3 gap-1.5 rounded-xl border-2 border-[#181412] bg-[#0d1611] p-1 shadow-[inset_0_2px_3px_rgba(0,0,0,0.55)]"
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
                  className={`cursor-pointer rounded-lg px-2 py-1.5 text-[12px] font-extrabold transition-[background-color,color,border-color] duration-150 ${
                    selected
                      ? 'border-[1.5px] border-[#181412] bg-[var(--accent-primary)] text-[var(--accent-ink)] shadow-[0_2px_0_#12100e,inset_0_1px_0_rgba(255,253,244,0.28)]'
                      : 'border-[1.5px] border-transparent text-[var(--ink-muted)] hover:bg-[var(--surface-tint)] hover:text-[var(--ink-primary)]'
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

        {touchSettingsSlot != null && (
          <section
            data-testid="match-menu-touch-settings"
            className="space-y-3 border-t-2 border-[#181412] pt-4"
          >
            {touchSettingsSlot}
          </section>
        )}

        <section className="space-y-3 border-t-2 border-[#181412] pt-4">
          <h3 className="va-text-sm font-extrabold text-[#e2d4b7]">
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

        <section className="space-y-2.5 border-t-2 border-[#181412] pt-4">
          <h3 className="va-text-sm font-extrabold text-[#e2d4b7]">
            {messages.mobile.diagnosticsHeading}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            {showFullscreen && (
              <button
                type="button"
                data-testid="match-menu-fullscreen"
                onClick={handleFullscreen}
                className="va-hardware-switch va-text-sm inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold text-[var(--ink-primary)]"
              >
                <ArenaIcon name="eye" size={14} className="shrink-0 text-[#f4c430]" />
                <span>{messages.mobile.enterFullscreen}</span>
              </button>
            )}
            <button
              type="button"
              data-testid="match-menu-copy-diagnostics"
              onClick={() => void handleCopyDiagnostics()}
              className="va-hardware-switch va-text-sm inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold text-[var(--ink-primary)]"
            >
              <ArenaIcon
                name={diagStatus === 'copied' ? 'check' : 'copy'}
                size={14}
                className={`shrink-0 ${diagStatus === 'copied' ? 'text-[var(--tone-success)]' : 'text-[#f4c430]'}`}
              />
              <span>
                {diagStatus === 'copied'
                  ? messages.mobile.diagnosticsCopied
                  : diagStatus === 'failed'
                    ? messages.mobile.diagnosticsCopyFailed
                    : messages.mobile.copyDiagnostics}
              </span>
            </button>
          </div>
        </section>
      </div>
    </ModalFrame>
  );
}
