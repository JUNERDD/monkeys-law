import { z } from 'zod';
import { MacroBurstMessageSchema, type MacroBurstMessage } from '../agent/protocol.js';
import { ParticipantRoleSchema } from '../agent/roles.js';
import { WISH_WIRE_MAX_LEN } from '../constants/modLimits.js';
import { FighterIdSchema } from '../fighters.js';
import { SafeEmojiSchema } from '../rules.js';
import { SketchGamepadPresetSchema, SketchStrokesSchema } from '../sketch/types.js';
import { RoomConfigPatchSchema } from './common.js';
import {
  AdvanceStoryMessageSchema,
  AllocateStatPointMessageSchema,
  BuyShopItemMessageSchema,
  EnterMapNodeMessageSchema,
  EquipPveLoadoutMessageSchema,
  InteractTownPropMessageSchema,
  LeaveTownMessageSchema,
  NextChapterMessageSchema,
  PickRelicMessageSchema,
  RetryChapterMessageSchema,
  SelectMapNodeMessageSchema,
  SkipStageCutsceneMessageSchema,
  SkipStoryMessageSchema,
  SubmitCrossroadsBargainMessageSchema,
  SyncCampaignProgressMessageSchema,
  TownAcceptBountyMessageSchema,
  TownBuyCurioMessageSchema,
  TownClaimBountyMessageSchema,
  TownMoveIntentMessageSchema,
  TownOrderMealMessageSchema,
  TownTalkNpcMessageSchema,
} from './pve.js';

// ---------------------------------------------------------------------------
// Wire Encoding Negotiation & Client -> Server WebSocket Messages
// ---------------------------------------------------------------------------

export const WIRE_ENCODINGS = ['json', 'bin_v1'] as const;
export type WireEncoding = (typeof WIRE_ENCODINGS)[number];
export const WireEncodingSchema = z.enum(WIRE_ENCODINGS);

export const JoinRoomMessageSchema = z
  .object({
    type: z.literal('JOIN_ROOM'),
    playerName: z.string().min(1).max(64),
    roomCode: z.string().min(1).max(16).optional(),
    reconnectToken: z.string().min(1).max(256).optional(),
    deckId: z.string().min(1).max(64).optional(),
    fighterId: FighterIdSchema.optional(),
    wireEncoding: WireEncodingSchema.optional(),
    participantRole: ParticipantRoleSchema.optional(),
  })
  .strict();

export const SelectFighterMessageSchema = z
  .object({
    type: z.literal('SELECT_FIGHTER'),
    fighterId: FighterIdSchema,
  })
  .strict();

export const InputFrameMessageSchema = z
  .object({
    type: z.literal('INPUT'),
    seq: z.number().int().nonnegative(),
    moveX: z.number().finite().min(-1).max(1),
    moveY: z.number().finite().min(-1).max(1),
    jump: z.boolean(),
    attack: z.boolean(),
    special: z.boolean(),
    shield: z.boolean(),
    downSkill: z.boolean().optional(),
    ultimate: z.boolean().optional(),
    throwItem: z.boolean().optional(),
    aimX: z.number().finite().min(-1).max(1).optional(),
    aimY: z.number().finite().min(-1).max(1).optional(),
  })
  .strict();

export const UpdateRoomConfigMessageSchema = z
  .object({
    type: z.literal('UPDATE_ROOM_CONFIG'),
    patch: RoomConfigPatchSchema,
  })
  .strict();

export const StartMatchMessageSchema = z
  .object({
    type: z.literal('START_MATCH'),
  })
  .strict();

export const SubmitWishMessageSchema = z
  .object({
    type: z.literal('SUBMIT_WISH'),
    text: z.string().min(1).max(WISH_WIRE_MAX_LEN),
    wishEpoch: z.string().min(1).max(128).optional(),
  })
  .strict();

export const VoteEvictMessageSchema = z
  .object({
    type: z.literal('VOTE_EVICT'),
    ruleId: z.string().min(1).max(64),
  })
  .strict();

export const VibeReactMessageSchema = z
  .object({
    type: z.literal('VIBE_REACT'),
    emoji: SafeEmojiSchema,
  })
  .strict();

export const PlayAgainMessageSchema = z
  .object({
    type: z.literal('PLAY_AGAIN'),
    mode: z.enum(['replay', 'remix']).optional(),
  })
  .strict();

export const LeaveRoomMessageSchema = z
  .object({
    type: z.literal('LEAVE_ROOM'),
  })
  .strict();

export const AbortMatchMessageSchema = z
  .object({
    type: z.literal('ABORT_MATCH'),
  })
  .strict();

export const PingMessageSchema = z
  .object({
    type: z.literal('PING'),
    clientTimeMs: z.number().finite().nonnegative(),
  })
  .strict();

export const ClientVisibilityMessageSchema = z
  .object({
    type: z.literal('CLIENT_VISIBILITY'),
    hidden: z.boolean(),
  })
  .strict();

export const CommitSketchMessageSchema = z
  .object({
    type: z.literal('COMMIT_SKETCH'),
    strokes: SketchStrokesSchema.optional(),
    gamepadPreset: SketchGamepadPresetSchema.optional(),
    color: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/)
      .optional(),
  })
  .strict()
  .refine((val) => val.strokes !== undefined || val.gamepadPreset !== undefined, {
    message: 'COMMIT_SKETCH requires strokes or gamepadPreset',
  });

export const ClientMessageSchema = z.discriminatedUnion('type', [
  JoinRoomMessageSchema,
  SelectFighterMessageSchema,
  InputFrameMessageSchema,
  MacroBurstMessageSchema,
  UpdateRoomConfigMessageSchema,
  StartMatchMessageSchema,
  SubmitWishMessageSchema,
  VoteEvictMessageSchema,
  VibeReactMessageSchema,
  PlayAgainMessageSchema,
  LeaveRoomMessageSchema,
  AbortMatchMessageSchema,
  PingMessageSchema,
  ClientVisibilityMessageSchema,
  CommitSketchMessageSchema,
  AdvanceStoryMessageSchema,
  SkipStoryMessageSchema,
  SkipStageCutsceneMessageSchema,
  PickRelicMessageSchema,
  NextChapterMessageSchema,
  RetryChapterMessageSchema,
  SelectMapNodeMessageSchema,
  EnterMapNodeMessageSchema,
  AllocateStatPointMessageSchema,
  EquipPveLoadoutMessageSchema,
  BuyShopItemMessageSchema,
  SubmitCrossroadsBargainMessageSchema,
  TownTalkNpcMessageSchema,
  InteractTownPropMessageSchema,
  TownMoveIntentMessageSchema,
  TownOrderMealMessageSchema,
  TownAcceptBountyMessageSchema,
  TownClaimBountyMessageSchema,
  TownBuyCurioMessageSchema,
  LeaveTownMessageSchema,
  SyncCampaignProgressMessageSchema,
]);

export { MacroBurstMessageSchema, type MacroBurstMessage };
export type JoinRoomMessage = z.infer<typeof JoinRoomMessageSchema>;
export type SelectFighterMessage = z.infer<typeof SelectFighterMessageSchema>;
export type InputFrameMessage = z.infer<typeof InputFrameMessageSchema>;
export type UpdateRoomConfigMessage = z.infer<typeof UpdateRoomConfigMessageSchema>;
export type StartMatchMessage = z.infer<typeof StartMatchMessageSchema>;
export type SubmitWishMessage = z.infer<typeof SubmitWishMessageSchema>;
export type VoteEvictMessage = z.infer<typeof VoteEvictMessageSchema>;
export type VibeReactMessage = z.infer<typeof VibeReactMessageSchema>;
export type PlayAgainMessage = z.infer<typeof PlayAgainMessageSchema>;
export type LeaveRoomMessage = z.infer<typeof LeaveRoomMessageSchema>;
export type AbortMatchMessage = z.infer<typeof AbortMatchMessageSchema>;
export type PingMessage = z.infer<typeof PingMessageSchema>;
export type ClientVisibilityMessage = z.infer<typeof ClientVisibilityMessageSchema>;
export type CommitSketchMessage = z.infer<typeof CommitSketchMessageSchema>;
export type ClientMessage = z.infer<typeof ClientMessageSchema>;
