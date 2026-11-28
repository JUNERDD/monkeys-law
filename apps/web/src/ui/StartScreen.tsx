import type { FighterId } from '@monkeys-law/shared';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { resolveAssetImgProps } from '../render/assetUrl.js';
import type { GraphicsQualityTier, GraphicsSettings } from '../render/graphicsSettings.js';
import type { CameraMode } from './cameraMode.js';
import { useDeviceCapabilities } from './mobile/useDeviceCapabilities.js';
import type { PlayNetworkMode } from './playNetworkMode.js';
import { useModalEscape } from './shared/modalStack.js';
import { ChallengerFighterCard } from './start/ChallengerFighterCard.js';
import { ControlsManualModal } from './start/ControlsManualModal.js';
import { DisplaySettingsModal } from './start/DisplaySettingsModal.js';
import { StartMenuColumn } from './start/StartMenuColumn.js';
import { StartSystemToolbar } from './start/StartSystemToolbar.js';

export interface StartScreenProps {
  readonly playerName: string;
  readonly onChangePlayerName: (name: string) => void;
  readonly onRandomizePlayerName: () => void;
  readonly selectedFighterId: FighterId;
  readonly onSelectFighter: (fighterId: FighterId) => void;
  readonly joinCodeInput: string;
  readonly onChangeJoinCode: (code: string) => void;
  readonly onLaunchArena: () => void;
  readonly onLaunchCoopStory: () => void;
  readonly onJoinByCode: (ev: FormEvent) => void;
  readonly onOpenCodex: () => void;
  readonly connectingAction: boolean;
  readonly errorBanner: string | null;
  readonly onDismissError: () => void;
  readonly completedChaptersCount: number;
  readonly totalChaptersCount: number;
  readonly canOpenServerProviders: boolean;
  readonly onOpenServerProviders: () => void;
  readonly cameraMode: CameraMode;
  readonly onCycleCameraMode: () => void;
  readonly muted: boolean;
  readonly musicMuted: boolean;
  readonly onToggleMute: () => void;
  readonly onToggleMusic: () => void;
  readonly graphicsSettings?: GraphicsSettings;
  readonly autoEffectiveTier?: GraphicsQualityTier;
  readonly detectedHardwareTier?: GraphicsQualityTier;
  readonly onChangeGraphicsSettings?: (next: GraphicsSettings) => void;
  readonly onOpaqueBackdropChange?: (opaque: boolean) => void;
  readonly playNetworkMode?: PlayNetworkMode;
  readonly onChangePlayNetworkMode?: (mode: PlayNetworkMode) => void;
}

export function StartScreen({
  playerName,
  onChangePlayerName,
  onRandomizePlayerName,
  selectedFighterId,
  onSelectFighter,
  joinCodeInput,
  onChangeJoinCode,
  onLaunchArena,
  onLaunchCoopStory,
  onJoinByCode,
  onOpenCodex,
  connectingAction,
  errorBanner,
  onDismissError,
  completedChaptersCount,
  totalChaptersCount,
  canOpenServerProviders,
  onOpenServerProviders,
  cameraMode,
  onCycleCameraMode,
  muted,
  musicMuted,
  onToggleMute,
  onToggleMusic,
  graphicsSettings,
  autoEffectiveTier = 'high',
  detectedHardwareTier = 'high',
  onChangeGraphicsSettings,
  onOpaqueBackdropChange,
  playNetworkMode = 'online',
  onChangePlayNetworkMode,
}: StartScreenProps): JSX.Element {
  const { isShortLandscape } = useDeviceCapabilities();
  const [joinExpanded, setJoinExpanded] = useState<boolean>(() => joinCodeInput.trim().length > 0);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [displaySettingsOpen, setDisplaySettingsOpen] = useState(false);
  const [heroArtFailed, setHeroArtFailed] = useState(false);
  const joinInputRef = useRef<HTMLInputElement | null>(null);
  const canOpenDisplaySettings = Boolean(graphicsSettings && onChangeGraphicsSettings);

  useEffect(() => {
    onOpaqueBackdropChange?.(!heroArtFailed);
    return () => {
      onOpaqueBackdropChange?.(false);
    };
  }, [heroArtFailed, onOpaqueBackdropChange]);

  useEffect(() => {
    if (joinExpanded) {
      joinInputRef.current?.focus();
    }
  }, [joinExpanded]);

  useModalEscape(joinExpanded, 'modal', () => setJoinExpanded(false));

  return (
    <>
      <div
        aria-hidden="true"
        data-testid="start-hero-backdrop"
        className={`pointer-events-none fixed inset-0 z-10 overflow-hidden ${
          heroArtFailed ? 'va-start-hero-backdrop' : 'bg-[#0b150f]'
        }`}
      >
        {!heroArtFailed && (
          <img
            {...resolveAssetImgProps('/art/story/start-hero-keyart.webp')}
            alt=""
            onError={() => setHeroArtFailed(true)}
            className="h-full w-full object-cover object-center opacity-100"
          />
        )}
      </div>
      <div
        aria-hidden="true"
        className="va-start-scrim-desktop pointer-events-none fixed inset-0 z-20 hidden lg:block"
      />
      <div
        aria-hidden="true"
        className="va-start-scrim-mobile pointer-events-none fixed inset-0 z-20 lg:hidden"
      />

      <main
        className={`va-scrollbar pointer-events-none fixed inset-0 z-30 overflow-x-hidden overflow-y-auto ${
          isShortLandscape ? '' : 'lg:overflow-hidden'
        }`}
      >
        <div
          data-testid="start-screen-layout"
          style={{
            paddingTop: 'max(12px, env(safe-area-inset-top, 0px))',
            paddingBottom: 'max(16px, env(safe-area-inset-bottom, 0px))',
            paddingLeft: 'max(16px, env(safe-area-inset-left, 0px))',
            paddingRight: 'max(16px, env(safe-area-inset-right, 0px))',
          }}
          className={`relative mx-auto flex min-h-full w-full max-w-[1600px] flex-col ${
            isShortLandscape
              ? 'gap-2.5'
              : 'justify-between sm:px-6 lg:h-full lg:flex-row lg:items-stretch lg:px-8 lg:py-7'
          }`}
        >
          <StartSystemToolbar
            canOpenServerProviders={canOpenServerProviders}
            onOpenServerProviders={onOpenServerProviders}
            {...(canOpenDisplaySettings
              ? { onOpenDisplaySettings: () => setDisplaySettingsOpen(true) }
              : {})}
            cameraMode={cameraMode}
            onCycleCameraMode={onCycleCameraMode}
            muted={muted}
            musicMuted={musicMuted}
            onToggleMute={onToggleMute}
            onToggleMusic={onToggleMusic}
          />

          {isShortLandscape ? (
            <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] items-start gap-3">
              <StartMenuColumn
                joinCodeInput={joinCodeInput}
                onChangeJoinCode={onChangeJoinCode}
                joinExpanded={joinExpanded}
                onSetJoinExpanded={setJoinExpanded}
                joinInputRef={joinInputRef}
                onLaunchArena={onLaunchArena}
                onLaunchCoopStory={onLaunchCoopStory}
                onJoinByCode={onJoinByCode}
                onOpenCodex={onOpenCodex}
                onOpenControls={() => setControlsOpen(true)}
                connectingAction={connectingAction}
                errorBanner={errorBanner}
                onDismissError={onDismissError}
                completedChaptersCount={completedChaptersCount}
                totalChaptersCount={totalChaptersCount}
                playNetworkMode={playNetworkMode}
                compactLandscape
                {...(onChangePlayNetworkMode ? { onChangePlayNetworkMode } : {})}
              />

              <ChallengerFighterCard
                playerName={playerName}
                onChangePlayerName={onChangePlayerName}
                onRandomizePlayerName={onRandomizePlayerName}
                selectedFighterId={selectedFighterId}
                onSelectFighter={onSelectFighter}
              />
            </div>
          ) : (
            <>
              <StartMenuColumn
                joinCodeInput={joinCodeInput}
                onChangeJoinCode={onChangeJoinCode}
                joinExpanded={joinExpanded}
                onSetJoinExpanded={setJoinExpanded}
                joinInputRef={joinInputRef}
                onLaunchArena={onLaunchArena}
                onLaunchCoopStory={onLaunchCoopStory}
                onJoinByCode={onJoinByCode}
                onOpenCodex={onOpenCodex}
                onOpenControls={() => setControlsOpen(true)}
                connectingAction={connectingAction}
                errorBanner={errorBanner}
                onDismissError={onDismissError}
                completedChaptersCount={completedChaptersCount}
                totalChaptersCount={totalChaptersCount}
                playNetworkMode={playNetworkMode}
                {...(onChangePlayNetworkMode ? { onChangePlayNetworkMode } : {})}
              />

              <div className="hidden flex-1 lg:block" aria-hidden="true" />

              <ChallengerFighterCard
                playerName={playerName}
                onChangePlayerName={onChangePlayerName}
                onRandomizePlayerName={onRandomizePlayerName}
                selectedFighterId={selectedFighterId}
                onSelectFighter={onSelectFighter}
              />
            </>
          )}
        </div>
      </main>

      {controlsOpen && <ControlsManualModal onClose={() => setControlsOpen(false)} />}
      {displaySettingsOpen && graphicsSettings && onChangeGraphicsSettings && (
        <DisplaySettingsModal
          settings={graphicsSettings}
          autoEffectiveTier={autoEffectiveTier}
          detectedHardwareTier={detectedHardwareTier}
          onChangeSettings={onChangeGraphicsSettings}
          onClose={() => setDisplaySettingsOpen(false)}
        />
      )}
    </>
  );
}
