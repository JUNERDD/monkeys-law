import { getCampaignMission } from '@monkeys-law/shared';
import type {
  CampaignMissionId,
  DifficultyLevel,
  MapId,
  MatchMode,
  RoomConfigPatch,
  RoomStatePayload,
} from '@monkeys-law/shared';
import { useEffect, useState } from 'react';
import { globalModalEscapeStack } from '../shared/modalStack.js';
import { createInviteCopyController, useClipboardCopy } from '../shared/timeoutRegistry.js';
import type { InviteCopyController } from '../shared/timeoutRegistry.js';
import type { LobbyActiveDrawer, LobbyModeGroup, LobbyRoomView } from './lobbyRoomView.js';

export { createInviteCopyController };
export type { InviteCopyController };

export interface UseLobbyControllerParams {
  readonly roomState: RoomStatePayload;
  readonly roomView: LobbyRoomView;
  readonly isHost: boolean;
  readonly defaultSetupOpen: boolean;
  readonly onUpdateConfig: (patch: RoomConfigPatch) => void;
  readonly onDrawerOpenChange?: (open: boolean) => void;
}

export function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as Partial<HTMLElement>;
  return Boolean(
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable,
  );
}

export type LobbyKeyAction = 'open_setup' | 'none';

/**
 * Resolves global lobby keyboard shortcuts. `Tab` opens Settings ONLY when no drawer/modal is
 * open and Shift/modifier keys are not held, so native `Tab`/`Shift+Tab` focus traversal works
 * inside an open Settings dialog's `tablist` and `tabpanel` controls.
 */
export function resolveLobbyKeyAction(
  ev: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'metaKey' | 'ctrlKey' | 'altKey' | 'target'>,
  effectiveDrawer: LobbyActiveDrawer,
  hasOpenModal: boolean,
): LobbyKeyAction {
  if (
    ev.key === 'Tab' &&
    !ev.shiftKey &&
    !ev.metaKey &&
    !ev.ctrlKey &&
    !ev.altKey &&
    effectiveDrawer === 'none' &&
    !hasOpenModal &&
    !isEditableKeyboardTarget(ev.target)
  ) {
    return 'open_setup';
  }
  return 'none';
}

export function resolveEffectiveLobbyDrawer(
  drawer: LobbyActiveDrawer,
  isPve: boolean,
): LobbyActiveDrawer {
  return drawer === 'mission' && !isPve ? 'none' : drawer;
}

export function useLobbyController({
  roomState,
  roomView,
  isHost,
  defaultSetupOpen,
  onUpdateConfig,
  onDrawerOpenChange,
}: UseLobbyControllerParams) {
  const { isPve, hasDeck, modeGroup, activeMission, activeMapId, activeDifficulty } = roomView;
  const { copied, copy: copyInviteText } = useClipboardCopy(1800);
  const [activeDrawer, setActiveDrawer] = useState<LobbyActiveDrawer>(
    defaultSetupOpen ? 'setup' : 'none',
  );
  const [prevIsPve, setPrevIsPve] = useState(isPve);

  if (prevIsPve !== isPve) {
    setPrevIsPve(isPve);
    if (!isPve && activeDrawer === 'mission') {
      setActiveDrawer('none');
    }
  }

  const effectiveDrawer = resolveEffectiveLobbyDrawer(activeDrawer, isPve);

  useEffect(() => {
    onDrawerOpenChange?.(effectiveDrawer !== 'none');
    return () => {
      onDrawerOpenChange?.(false);
    };
  }, [effectiveDrawer, onDrawerOpenChange]);

  useEffect(() => {
    if (effectiveDrawer !== 'none') {
      return undefined;
    }
    const onKeyDown = (ev: KeyboardEvent) => {
      const hasOpenModal =
        globalModalEscapeStack.hasAny() ||
        (typeof document !== 'undefined' && Boolean(document.querySelector('[role="dialog"]')));
      if (resolveLobbyKeyAction(ev, effectiveDrawer, hasOpenModal) === 'open_setup') {
        ev.preventDefault();
        setActiveDrawer('setup');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [effectiveDrawer]);

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/room/${roomState.roomCode}`
      : `/room/${roomState.roomCode}`;

  const handleCopyInvite = () => copyInviteText(inviteUrl);

  const toggleDrawer = (target: Exclude<LobbyActiveDrawer, 'none'>) => {
    setActiveDrawer((curr) => (curr === target ? 'none' : target));
  };

  const closeDrawer = () => {
    setActiveDrawer('none');
  };

  const handleSelectMap = (mapId: MapId) => {
    if (isHost && !isPve && mapId !== activeMapId) {
      onUpdateConfig({ mapId });
    }
  };

  const handleSelectDifficulty = (difficulty: DifficultyLevel) => {
    if (isHost && difficulty !== activeDifficulty) {
      onUpdateConfig({ difficulty });
    }
  };

  const handleSelectModeGroup = (nextGroup: LobbyModeGroup) => {
    if (!isHost || nextGroup === modeGroup) return;
    if (nextGroup === 'pvp') {
      const nextMode: MatchMode = hasDeck
        ? roomState.config.pureDeckReplay
          ? 'pure_deck_replay'
          : 'deck'
        : 'standard';
      onUpdateConfig({ matchMode: nextMode });
      setActiveDrawer((curr) => (curr === 'mission' ? 'none' : curr));
      return;
    }
    if (nextGroup === 'sketch_brawl') {
      onUpdateConfig({ matchMode: 'sketch_brawl', pureDeckReplay: false });
      setActiveDrawer((curr) => (curr === 'mission' ? 'none' : curr));
      return;
    }
    if (nextGroup === 'pve_campaign') {
      const targetId: CampaignMissionId = !activeMission.isSideQuest
        ? activeMission.id
        : 'ch1_crownhold_keep';
      const mission = getCampaignMission(targetId);
      onUpdateConfig({
        matchMode: 'pve_campaign',
        campaignMissionId: mission.id,
        mapId: mission.mapId,
      });
      return;
    }
    const targetSqId: CampaignMissionId = activeMission.isSideQuest
      ? activeMission.id
      : 'sq_sprite_sanctuary';
    const sqMission = getCampaignMission(targetSqId);
    onUpdateConfig({
      matchMode: 'pve_side_quest',
      campaignMissionId: sqMission.id,
      mapId: sqMission.mapId,
    });
  };

  const handleSelectMission = (missionId: CampaignMissionId) => {
    if (!isHost) return;
    const mission = getCampaignMission(missionId);
    onUpdateConfig({
      matchMode: mission.isSideQuest ? 'pve_side_quest' : 'pve_campaign',
      campaignMissionId: mission.id,
      mapId: mission.mapId,
    });
  };

  return {
    copied,
    effectiveDrawer,
    handleCopyInvite,
    toggleDrawer,
    closeDrawer,
    handleSelectMap,
    handleSelectDifficulty,
    handleSelectModeGroup,
    handleSelectMission,
  };
}
