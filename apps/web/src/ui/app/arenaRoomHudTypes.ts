import type {
  ActiveRuleSlot,
  FighterId,
  GamePhase,
  PackedPlayer,
  PackedPveState,
  RoomConfigPatch,
  RoomStatePayload,
  RuleEvictedMessage,
  ServerSnapshot,
  WishSlotStatus,
} from '@monkeys-law/shared';
import type { ReactNode } from 'react';
import type { SfxEngine } from '../../audio/sfxEngine.js';
import type { InputMode } from '../../input/touchCapabilities.js';
import type { GraphicsQualityTier, GraphicsSettings } from '../../render/graphicsSettings.js';
import type { ConnectionState, GameTransport } from '../../transport/GameTransport.js';
import type { CameraMode } from '../cameraMode.js';
import type { MobileDiagnosticsSnapshot } from '../mobile/mobileDiagnostics.js';
import type { AnnouncementToast } from '../PhaseBanners.js';
import type { LocalCampaignProgress } from './campaignProgressStorage.js';

export interface ArenaRoomHudProps {
  readonly transport: GameTransport;
  readonly sfx: SfxEngine;
  readonly roomState: RoomStatePayload;
  readonly hudSnapshot: ServerSnapshot | null;
  readonly activePhase: GamePhase;
  readonly activePveState: PackedPveState | null;
  readonly localPlayerId: string | null;
  readonly localPackedPlayer: PackedPlayer | null;
  readonly isHost: boolean;
  readonly isLocalSpectator?: boolean;
  readonly canControlPve: boolean;
  readonly selectedFighterId: FighterId;
  readonly campaignProgress: LocalCampaignProgress;
  readonly sketchBrawlMatches?: number;
  readonly displayedRevealCards: readonly ActiveRuleSlot[];
  readonly evictedRules: readonly RuleEvictedMessage[];
  readonly effectiveWishSlots: readonly WishSlotStatus[];
  readonly effectiveTimeLeft: number;
  readonly toasts: readonly AnnouncementToast[];
  readonly connectionState: ConnectionState;
  readonly errorBanner: string | null;
  readonly muted: boolean;
  readonly musicMuted: boolean;
  readonly cameraMode: CameraMode;
  readonly matchMenuOpen: boolean;
  readonly hasTopOverlayOpen?: boolean;
  readonly graphicsSettings: GraphicsSettings;
  readonly autoEffectiveTier: GraphicsQualityTier;
  readonly detectedHardwareTier: GraphicsQualityTier;
  readonly canOpenServerProviders: boolean;
  readonly onSelectFighter: (fighterId: FighterId) => void;
  readonly onUpdateConfig: (patch: RoomConfigPatch) => void;
  readonly onChangeCameraMode: (mode: CameraMode) => void;
  readonly onChangeGraphicsSettings: (next: GraphicsSettings) => void;
  readonly onToggleMute: () => void;
  readonly onToggleMusic: () => void;
  readonly onDismissError: () => void;
  readonly onLeaveRoom: () => void;
  readonly onSetLobbyDrawerOpen: (open: boolean) => void;
  readonly onSetWalkableTownDrawerOpen?: (open: boolean) => void;
  readonly onOpenDeckReplay?: (deckId: string) => void;
  readonly onSetMatchMenuOpen: (open: boolean) => void;
  readonly onSetByokOpen: (open: boolean) => void;
  readonly onSetCodexOpen: (open: boolean) => void;
  readonly onSetServerProvidersOpen: (open: boolean) => void;
  readonly onCardFlipSfx: (legendary: boolean) => void;
  readonly onEvictShredSfx: () => void;
  readonly onPlayStoryNarration: (clipId: string) => void;
  readonly onStopStoryNarration: () => void;
  readonly inputMode?: InputMode;
  readonly touchSettingsSlot?: ReactNode;
  readonly getDiagnosticsSnapshot?: () => MobileDiagnosticsSnapshot;
}
