import { gameMenuScope } from '../shared/gameKeyboard.js';
import type {
  CampaignMissionId,
  DifficultyLevel,
  MainChapterId,
  MapId,
  RoomConfigPatch,
  RoomStatePayload,
  SideQuestId,
} from '@monkeys-law/shared';
import { useId, useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { GraphicsQualityTier, GraphicsSettings } from '../../render/graphicsSettings.js';
import type { CameraMode } from '../cameraMode.js';
import { ControlsLegend } from '../shared/ControlsLegend.js';
import { useModalEscape } from '../shared/modalStack.js';
import { LobbyAiRefereeSection } from './LobbyAiRefereeSection.js';
import { LobbyClientPrefsCard } from './LobbyClientPrefsCard.js';
import { LobbyCodexButton } from './LobbyCodexButton.js';
import { LobbyMatchSettings } from './LobbyMatchSettings.js';
import { LobbyMissionCards } from './LobbyMissionCards.js';
import { LobbyModeDifficultyCard } from './LobbyModeDifficultyCard.js';
import { LobbyPlayersRosterCard } from './LobbyPlayersRosterCard.js';
import { LobbySettingsSectionHeader } from './LobbySettingsSectionHeader.js';
import {
  LobbySettingsSidebar,
  SETTINGS_SECTIONS,
  getSettingsPanelId,
  getSettingsTabId,
} from './LobbySettingsSidebar.js';
import type { SettingsSectionId } from './LobbySettingsSidebar.js';
import { LobbyStageSection } from './LobbyStageSection.js';
import { deriveLobbyRoomView } from './lobbyRoomView.js';
import type { LobbyModeGroup } from './lobbyRoomView.js';

export type { SettingsSectionId };

export interface LobbySetupDrawerProps {
  readonly roomState: RoomStatePayload;
  readonly localPlayerId: string | null;
  readonly isHost: boolean;
  readonly isLocalSolo?: boolean;
  readonly clearedChaptersSet: ReadonlySet<MainChapterId>;
  readonly clearedQuestsSet: ReadonlySet<SideQuestId>;
  readonly discoveredSecretsCount: number;
  readonly cameraMode: CameraMode;
  readonly graphicsSettings?: GraphicsSettings;
  readonly autoEffectiveTier?: GraphicsQualityTier;
  readonly detectedHardwareTier?: GraphicsQualityTier;
  readonly onChangeGraphicsSettings?: (next: GraphicsSettings) => void;
  readonly canManageServerProviders: boolean;
  readonly initialSection?: SettingsSectionId;
  readonly muted?: boolean;
  readonly musicMuted?: boolean;
  readonly onSelectModeGroup: (group: LobbyModeGroup) => void;
  readonly onSelectDifficulty: (difficulty: DifficultyLevel) => void;
  readonly onSelectMission: (missionId: CampaignMissionId) => void;
  readonly onSelectMap: (mapId: MapId) => void;
  readonly onUpdateConfig: (patch: RoomConfigPatch) => void;
  readonly onChangeCameraMode?: (mode: CameraMode) => void;
  readonly onToggleMute?: () => void;
  readonly onToggleMusic?: () => void;
  readonly onOpenByok: () => void;
  readonly onOpenCodex?: () => void;
  readonly onOpenServerProviders?: () => void;
  readonly onClose: () => void;
}

export function LobbySetupDrawer({
  roomState,
  localPlayerId,
  isHost,
  isLocalSolo = false,
  clearedChaptersSet,
  clearedQuestsSet,
  discoveredSecretsCount,
  cameraMode,
  graphicsSettings,
  autoEffectiveTier = 'high',
  detectedHardwareTier = 'high',
  onChangeGraphicsSettings,
  canManageServerProviders,
  initialSection,
  muted,
  musicMuted,
  onSelectModeGroup,
  onSelectDifficulty,
  onSelectMission,
  onSelectMap,
  onUpdateConfig,
  onChangeCameraMode,
  onToggleMute,
  onToggleMusic,
  onOpenByok,
  onOpenCodex,
  onOpenServerProviders,
  onClose,
}: LobbySetupDrawerProps): JSX.Element {
  const { messages } = useI18n();
  const titleId = useId();
  const idPrefix = useId();
  const [activeSection, setActiveSection] = useState<SettingsSectionId>(
    initialSection ?? (isHost ? 'stage' : 'preferences'),
  );

  useModalEscape(true, 'modal', onClose);

  const {
    isPve,
    hasDeck,
    humanCount,
    modeGroup,
    modeOptions,
    activeModeLabel,
    activeDifficulty,
    activeMission,
    activeMapId,
  } = deriveLobbyRoomView(roomState, messages);

  const activeMeta =
    SETTINGS_SECTIONS.find((section) => section.id === activeSection) ?? SETTINGS_SECTIONS[0]!;
  const activeSectionCopy = messages.settings.sections[activeSection];

  return (
    <div
      data-testid="lobby-settings-scrim"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) {
          onClose();
        }
      }}
      style={{
        paddingTop: 'max(12px, env(safe-area-inset-top, 0px))',
        paddingBottom: 'max(12px, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(12px, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(12px, env(safe-area-inset-right, 0px))',
      }}
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[var(--surface-scrim-matte)] sm:p-5"
    >
      <div
        ref={gameMenuScope}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-lobby-drawer="setup"
        data-modal-layer="modal"
        data-testid="lobby-settings-dialog"
        className="va-desktop-scale va-pop-in relative flex h-[min(760px,calc(100dvh-24px-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)))] w-[min(1080px,calc(100vw-24px-env(safe-area-inset-left,0px)-env(safe-area-inset-right,0px)))] flex-col overflow-hidden rounded-2xl border-[3px] border-[#181412] bg-[var(--surface-panel)] shadow-[var(--shadow-modal)] ring-1 ring-inset ring-[#d4a44a]/45 md:flex-row"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-1 bg-gradient-to-r from-[#8b5e1a] via-[#f4c430] to-[#8b5e1a]"
        />
        <LobbySettingsSidebar
          isHost={isHost}
          isLocalSolo={isLocalSolo}
          titleId={titleId}
          idPrefix={idPrefix}
          roomState={roomState}
          modeGroup={modeGroup}
          activeModeLabel={activeModeLabel}
          activeDifficulty={activeDifficulty}
          activeSection={activeSection}
          onSelectSection={setActiveSection}
        />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <LobbySettingsSectionHeader
            icon={activeMeta.icon}
            title={activeSectionCopy.label}
            subtitle={activeSectionCopy.subtitle}
            onClose={onClose}
          />

          <div
            id={getSettingsPanelId(idPrefix, activeSection)}
            role="tabpanel"
            aria-labelledby={getSettingsTabId(idPrefix, activeSection)}
            data-settings-panel={activeSection}
            className="va-scrollbar min-h-0 flex-1 overflow-y-auto p-5 sm:p-6"
          >
            {activeSection === 'stage' && (
              <div className="space-y-5">
                <LobbyModeDifficultyCard
                  isHost={isHost}
                  modeGroup={modeGroup}
                  modeOptions={modeOptions}
                  activeDifficulty={activeDifficulty}
                  onSelectModeGroup={onSelectModeGroup}
                  onSelectDifficulty={onSelectDifficulty}
                />

                {isPve && (
                  <section className="border-t-2 border-[#181412] pt-5">
                    <LobbyMissionCards
                      modeGroup={modeGroup}
                      activeMissionId={activeMission.id}
                      isHost={isHost}
                      compact={false}
                      columns="two"
                      clearedChaptersSet={clearedChaptersSet}
                      clearedQuestsSet={clearedQuestsSet}
                      onSelectMission={onSelectMission}
                    />
                    {onOpenCodex && (
                      <LobbyCodexButton
                        discoveredSecretsCount={discoveredSecretsCount}
                        variant="banner"
                        onBeforeOpen={onClose}
                        onOpenCodex={onOpenCodex}
                      />
                    )}
                  </section>
                )}

                <LobbyStageSection
                  roomState={roomState}
                  isHost={isHost}
                  isPve={isPve}
                  activeMission={activeMission}
                  activeMapId={activeMapId}
                  onSelectMap={onSelectMap}
                />
              </div>
            )}

            {activeSection === 'rules' && (
              <div className="space-y-5">
                <LobbyMatchSettings
                  roomState={roomState}
                  isHost={isHost}
                  isPve={isPve}
                  hasDeck={hasDeck}
                  onUpdateConfig={onUpdateConfig}
                />
                <LobbyPlayersRosterCard
                  roomState={roomState}
                  localPlayerId={localPlayerId}
                  humanCount={humanCount}
                />
              </div>
            )}

            {activeSection === 'ai' && (
              <LobbyAiRefereeSection
                isLocalSolo={isLocalSolo}
                llmStatus={roomState.llmStatus}
                isHost={isHost}
                canManageServerProviders={canManageServerProviders}
                onOpenByok={onOpenByok}
                onOpenServerProviders={onOpenServerProviders}
              />
            )}

            {activeSection === 'preferences' && (
              <LobbyClientPrefsCard
                cameraMode={cameraMode}
                onChangeCameraMode={onChangeCameraMode}
                {...(graphicsSettings ? { graphicsSettings } : {})}
                autoEffectiveTier={autoEffectiveTier}
                detectedHardwareTier={detectedHardwareTier}
                {...(onChangeGraphicsSettings ? { onChangeGraphicsSettings } : {})}
                muted={muted}
                musicMuted={musicMuted}
                onToggleMute={onToggleMute}
                onToggleMusic={onToggleMusic}
              />
            )}

            {activeSection === 'controls' && <ControlsLegend variant="grid" />}
          </div>
        </div>
      </div>
    </div>
  );
}
