import { gameMenuScope } from './shared/gameKeyboard.js';
import type { FighterId } from '@monkeys-law/shared';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { resolveAssetImgProps } from '../render/assetUrl.js';
import type { GraphicsQualityTier, GraphicsSettings } from '../render/graphicsSettings.js';
import type { LocalCampaignProgress } from './app/campaignProgressStorage.js';
import type { CameraMode } from './cameraMode.js';
import { useDeviceCapabilities } from './mobile/useDeviceCapabilities.js';
import { DEFAULT_PLAY_NETWORK_MODE } from './playNetworkMode.js';
import type { PlayNetworkMode } from './playNetworkMode.js';
import { useModalEscape } from './shared/modalStack.js';
import { ChallengerFighterCard } from './start/ChallengerFighterCard.js';
import { ControlsManualModal } from './start/ControlsManualModal.js';
import { DisplaySettingsModal } from './start/DisplaySettingsModal.js';
import { StartMenuColumn } from './start/StartMenuColumn.js';
import { StartSystemToolbar } from './start/StartSystemToolbar.js';
import { useDesktopUpdates } from './start/useDesktopUpdates.js';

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
  readonly onSpectateByCode?: () => void;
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
  readonly hostAsSpectator?: boolean;
  readonly onToggleHostAsSpectator?: () => void;
  readonly campaignProgress?: LocalCampaignProgress;
  readonly sketchBrawlMatches?: number;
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
  onSpectateByCode,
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
  playNetworkMode = DEFAULT_PLAY_NETWORK_MODE,
  onChangePlayNetworkMode,
  hostAsSpectator = false,
  onToggleHostAsSpectator,
  campaignProgress,
  sketchBrawlMatches,
}: StartScreenProps): JSX.Element {
  const { isShortLandscape } = useDeviceCapabilities();
  const desktopUpdates = useDesktopUpdates();
  const [joinExpanded, setJoinExpanded] = useState<boolean>(() => joinCodeInput.trim().length > 0);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [displaySettingsOpen, setDisplaySettingsOpen] = useState(false);
  const [heroArtFailed, setHeroArtFailed] = useState(false);
  const wasJoinExpanded = useRef(false);
  const joinInputRef = useRef<HTMLInputElement | null>(null);
  const canOpenDisplaySettings = Boolean(graphicsSettings && onChangeGraphicsSettings);

  useEffect(() => {
    onOpaqueBackdropChange?.(!heroArtFailed);
    return () => {
      // A newly mounted title starts opaque while its own artwork loads.
      onOpaqueBackdropChange?.(true);
    };
  }, [heroArtFailed, onOpaqueBackdropChange]);

  useEffect(() => {
    if (joinExpanded) {
      joinInputRef.current?.focus();
    } else if (wasJoinExpanded.current) {
      document.getElementById('join-room-trigger')?.focus();
    }
    wasJoinExpanded.current = joinExpanded;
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
            {...resolveAssetImgProps('/art/story/start-crownhold.webp')}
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
        ref={gameMenuScope}
        data-game-screen="start"
        data-testid="start-screen-main"
        className="va-scrollbar pointer-events-auto touch-pan-y fixed inset-0 z-30 overflow-x-hidden overflow-y-auto"
      >
        <div
          data-testid="start-screen-layout"
          style={{
            paddingTop: isShortLandscape
              ? 'max(6px, env(safe-area-inset-top, 0px))'
              : 'max(12px, env(safe-area-inset-top, 0px))',
            paddingBottom: isShortLandscape
              ? 'max(8px, env(safe-area-inset-bottom, 0px))'
              : 'max(16px, env(safe-area-inset-bottom, 0px))',
            paddingLeft: 'max(var(--start-gutter, 16px), env(safe-area-inset-left, 0px))',
            paddingRight: 'max(var(--start-gutter, 16px), env(safe-area-inset-right, 0px))',
          }}
          className={`relative mx-auto flex min-h-full w-full flex-col ${
            isShortLandscape ? 'gap-1.5' : 'va-start-layout justify-between'
          }`}
        >
          <StartSystemToolbar
            desktopSettings={desktopUpdates !== null}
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
            compactLandscape={isShortLandscape}
          />

          <div
            data-testid="start-screen-columns"
            className={
              isShortLandscape
                ? 'grid grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] items-start gap-2.5'
                : 'contents'
            }
          >
            <StartMenuColumn
              key="start-menu-column"
              desktopUpdates={desktopUpdates}
              joinCodeInput={joinCodeInput}
              onChangeJoinCode={onChangeJoinCode}
              joinExpanded={joinExpanded}
              onSetJoinExpanded={(open) => {
                if (open && playNetworkMode !== 'online') onChangePlayNetworkMode?.('online');
                setJoinExpanded(open);
              }}
              joinInputRef={joinInputRef}
              onLaunchArena={onLaunchArena}
              onLaunchCoopStory={onLaunchCoopStory}
              onJoinByCode={onJoinByCode}
              {...(onSpectateByCode ? { onSpectateByCode } : {})}
              onOpenCodex={onOpenCodex}
              onOpenControls={() => setControlsOpen(true)}
              connectingAction={connectingAction}
              errorBanner={errorBanner}
              onDismissError={onDismissError}
              completedChaptersCount={completedChaptersCount}
              totalChaptersCount={totalChaptersCount}
              playNetworkMode={playNetworkMode}
              hostAsSpectator={hostAsSpectator}
              {...(onToggleHostAsSpectator ? { onToggleHostAsSpectator } : {})}
              compactLandscape={isShortLandscape}
              {...(onChangePlayNetworkMode
                ? {
                    onChangePlayNetworkMode: (mode) => {
                      if (mode === 'local_solo') setJoinExpanded(false);
                      onChangePlayNetworkMode(mode);
                    },
                  }
                : {})}
            />

            <ChallengerFighterCard
              key="start-challenger-card"
              playerName={playerName}
              onChangePlayerName={onChangePlayerName}
              onRandomizePlayerName={onRandomizePlayerName}
              selectedFighterId={selectedFighterId}
              onSelectFighter={onSelectFighter}
              compactLandscape={isShortLandscape}
              {...(campaignProgress ? { campaignProgress } : {})}
              {...(sketchBrawlMatches !== undefined ? { sketchBrawlMatches } : {})}
            />
          </div>
        </div>
      </main>

      {controlsOpen && <ControlsManualModal onClose={() => setControlsOpen(false)} />}
      {displaySettingsOpen && graphicsSettings && onChangeGraphicsSettings && (
        <DisplaySettingsModal
          desktopUpdates={desktopUpdates}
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
