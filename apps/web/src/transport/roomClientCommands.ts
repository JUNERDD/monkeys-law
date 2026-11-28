import type {
  CampaignMissionId,
  CampaignRelicId,
  ClientMessage,
  PveShopItemKind,
  PveStatKey,
  PveWorldMapNodeId,
  RoomConfigPatch,
  SketchCommitPayload,
} from '@monkeys-law/shared';
import { RoomRestClient } from './roomRestApi.js';
import { buildSyncCampaignProgressMessage } from './wsProtocol.js';
import type { SyncCampaignProgressPayload } from './wsProtocol.js';

export abstract class RoomClientCommands extends RoomRestClient {
  abstract send(msg: ClientMessage): boolean;

  updateRoomConfig(patch: RoomConfigPatch): boolean {
    return this.send({ type: 'UPDATE_ROOM_CONFIG', patch });
  }
  startMatch(): boolean {
    return this.send({ type: 'START_MATCH' });
  }
  submitWish(text: string, wishEpoch?: string): boolean {
    return this.send({ type: 'SUBMIT_WISH', text, ...(wishEpoch ? { wishEpoch } : {}) });
  }
  voteEvict(ruleId: string): boolean {
    return this.send({ type: 'VOTE_EVICT', ruleId });
  }
  sendVibeReact(emoji: string): boolean {
    return this.send({ type: 'VIBE_REACT', emoji });
  }
  playAgain(mode?: 'replay' | 'remix'): boolean {
    return this.send({ type: 'PLAY_AGAIN', ...(mode ? { mode } : {}) });
  }
  abortMatch(): boolean {
    return this.send({ type: 'ABORT_MATCH' });
  }
  advanceStory(): boolean {
    return this.send({ type: 'ADVANCE_STORY' });
  }
  skipStory(): boolean {
    return this.send({ type: 'SKIP_STORY' });
  }
  pickRelic(relicId: CampaignRelicId): boolean {
    return this.send({ type: 'PICK_RELIC', relicId });
  }
  nextChapter(missionId?: CampaignMissionId): boolean {
    return this.send({ type: 'NEXT_CHAPTER', ...(missionId ? { missionId } : {}) });
  }
  retryChapter(): boolean {
    return this.send({ type: 'RETRY_CHAPTER' });
  }
  selectMapNode(nodeId: PveWorldMapNodeId): boolean {
    return this.send({ type: 'SELECT_MAP_NODE', nodeId });
  }
  enterMapNode(nodeId: PveWorldMapNodeId): boolean {
    return this.send({ type: 'ENTER_MAP_NODE', nodeId });
  }
  allocateStatPoint(stat: PveStatKey): boolean {
    return this.send({ type: 'ALLOCATE_STAT_POINT', stat });
  }
  equipPveLoadout(p: {
    readonly weaponId?: string;
    readonly companionId?: string | null;
  }): boolean {
    return this.send({
      type: 'EQUIP_PVE_LOADOUT',
      ...(p.weaponId !== undefined ? { weaponId: p.weaponId } : {}),
      ...(p.companionId !== undefined ? { companionId: p.companionId } : {}),
    });
  }
  buyShopItem(itemKind: PveShopItemKind, itemId?: string): boolean {
    return this.send({
      type: 'BUY_SHOP_ITEM',
      itemKind,
      ...(itemId !== undefined ? { itemId } : {}),
    });
  }
  submitCrossroadsBargain(p: {
    readonly choiceId?: string;
    readonly customWishText?: string;
  }): boolean {
    return this.send({
      type: 'SUBMIT_CROSSROADS_BARGAIN',
      ...(p.choiceId !== undefined ? { choiceId: p.choiceId } : {}),
      ...(p.customWishText !== undefined ? { customWishText: p.customWishText } : {}),
    });
  }
  syncCampaignProgress(progress: SyncCampaignProgressPayload): boolean {
    return this.send(buildSyncCampaignProgressMessage(progress));
  }
  commitSketch(payload: SketchCommitPayload): boolean {
    return this.send({
      type: 'COMMIT_SKETCH',
      ...(payload.strokes !== undefined ? { strokes: payload.strokes } : {}),
      ...(payload.color !== undefined ? { color: payload.color } : {}),
      ...(payload.gamepadPreset !== undefined ? { gamepadPreset: payload.gamepadPreset } : {}),
    });
  }
}
