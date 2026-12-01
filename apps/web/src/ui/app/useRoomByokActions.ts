import type {
  HostByokRefreshRequest,
  HostByokVerifyRequest,
  HostLlmConfigRequest,
  RoomStatePayload,
} from '@monkeys-law/shared';
import { useCallback, useMemo } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { TranslationMessages } from '../../i18n/index.js';
import type { GameTransport } from '../../transport/GameTransport.js';
import type { AnnouncementToast } from '../banners/CombatAlertOverlays.js';

export interface UseRoomByokActionsParams {
  readonly messages: TranslationMessages;
  readonly transport: GameTransport;
  readonly setRoomState: Dispatch<SetStateAction<RoomStatePayload | null>>;
  readonly pushToast: (
    text: string,
    tone: AnnouncementToast['tone'],
    icon?: string,
    ms?: number,
  ) => void;
}

export function useRoomByokActions(paramsRef: MutableRefObject<UseRoomByokActionsParams>) {
  const requireHostSession = useCallback(() => {
    const p = paramsRef.current;
    const session = p.transport.getSessionInfo();
    if (!session.roomCode || !session.reconnectToken) {
      throw new Error(p.messages.app.missingHostSession);
    }
    return { roomCode: session.roomCode, reconnectToken: session.reconnectToken };
  }, [paramsRef]);

  const handleByokSubmit = useCallback(
    async (payload: HostLlmConfigRequest) => {
      const p = paramsRef.current;
      const { roomCode, reconnectToken } = requireHostSession();
      const res = await p.transport.setHostLlmConfig(roomCode, reconnectToken, payload);
      p.setRoomState((prev) => (prev ? { ...prev, llmStatus: res.llmStatus } : prev));
      p.pushToast(paramsRef.current.messages.app.byokActivatedToast, 'hype', undefined, 3200);
    },
    [paramsRef, requireHostSession],
  );

  const handleByokRevoke = useCallback(async () => {
    const p = paramsRef.current;
    const { roomCode, reconnectToken } = requireHostSession();
    const res = await p.transport.deleteHostLlmConfig(roomCode, reconnectToken);
    p.setRoomState((prev) => (prev ? { ...prev, llmStatus: res.llmStatus } : prev));
    p.pushToast(paramsRef.current.messages.app.byokRevokedToast, 'referee', undefined, 3200);
  }, [paramsRef, requireHostSession]);

  const handleByokVerify = useCallback(
    async (payload: HostByokVerifyRequest) => {
      const { roomCode, reconnectToken } = requireHostSession();
      return paramsRef.current.transport.verifyHostLlmConfig(roomCode, reconnectToken, payload);
    },
    [paramsRef, requireHostSession],
  );

  const handleByokRefresh = useCallback(
    async (payload: HostByokRefreshRequest) => {
      const { roomCode, reconnectToken } = requireHostSession();
      return paramsRef.current.transport.refreshHostLlmModels(roomCode, reconnectToken, payload);
    },
    [paramsRef, requireHostSession],
  );

  return useMemo(
    () => ({
      handleByokSubmit,
      handleByokRevoke,
      handleByokVerify,
      handleByokRefresh,
    }),
    [handleByokSubmit, handleByokRevoke, handleByokVerify, handleByokRefresh],
  );
}
