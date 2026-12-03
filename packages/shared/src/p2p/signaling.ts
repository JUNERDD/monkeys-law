import { z } from 'zod';
import { utf8ByteLength } from '../protocol/binary/utf8.js';
import { P2P_ROOM_CODE_RE } from './addressing.js';

// ---------------------------------------------------------------------------
// WebRTC P2P Signaling REST & WebSocket Envelopes (Bounded, Strict Zod)
// ---------------------------------------------------------------------------

export const P2P_SIGNALING_MAX_SDP_CHARS = 12_288;
export const P2P_SIGNALING_MAX_ICE_CANDIDATE_CHARS = 1_024;
export const P2P_SIGNALING_MAX_PAYLOAD_BYTES = 16_384;
export const P2P_SIGNALING_MAX_GUESTS = 16;

const ICE_SERVER_URL_RE = /^(?:stuns?|turns?):[^\s]+$/i;
const SIGNALING_WS_URL_RE = /^(?:wss?:\/\/|\/)[^\s]+$/;
const PEER_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export const P2pRoomCodeSchema = z.string().regex(P2P_ROOM_CODE_RE);
export type P2pRoomCode = z.infer<typeof P2pRoomCodeSchema>;

export const P2pPeerIdSchema = z.string().regex(PEER_ID_RE);
export type P2pPeerId = z.infer<typeof P2pPeerIdSchema>;

export const P2pHostTokenSchema = z.string().min(16).max(256);

export const P2pSdpSchema = z
  .string()
  .min(1)
  .max(P2P_SIGNALING_MAX_SDP_CHARS)
  .refine((val) => utf8ByteLength(val) <= P2P_SIGNALING_MAX_SDP_CHARS, {
    message: `SDP payload exceeds ${P2P_SIGNALING_MAX_SDP_CHARS} bytes`,
  });

export const P2pIceCandidateSchema = z
  .object({
    candidate: z
      .string()
      .max(P2P_SIGNALING_MAX_ICE_CANDIDATE_CHARS)
      .refine((val) => utf8ByteLength(val) <= P2P_SIGNALING_MAX_ICE_CANDIDATE_CHARS, {
        message: `ICE candidate exceeds ${P2P_SIGNALING_MAX_ICE_CANDIDATE_CHARS} bytes`,
      }),
    sdpMid: z.string().max(64).nullable().optional(),
    sdpMLineIndex: z.number().int().min(0).max(64).nullable().optional(),
    usernameFragment: z.string().max(128).nullable().optional(),
  })
  .strict();

export type P2pIceCandidatePayload = z.infer<typeof P2pIceCandidateSchema>;

export const IceServerUrlSchema = z.string().min(5).max(256).regex(ICE_SERVER_URL_RE);

export const IceServerConfigSchema = z
  .object({
    urls: z.union([IceServerUrlSchema, z.array(IceServerUrlSchema).min(1).max(8)]),
    username: z.string().min(1).max(256).optional(),
    credential: z.string().min(1).max(256).optional(),
  })
  .strict();

export type IceServerConfig = z.infer<typeof IceServerConfigSchema>;

export const SignalingWsUrlSchema = z.string().min(1).max(512).regex(SIGNALING_WS_URL_RE);

// ---------------------------------------------------------------------------
// REST API Responses (`POST /api/p2p/rooms`, `GET /api/p2p/rooms/:code/ice`)
// ---------------------------------------------------------------------------

export const CreateP2pRoomResponseSchema = z
  .object({
    roomCode: P2pRoomCodeSchema,
    hostToken: P2pHostTokenSchema,
    wsUrl: SignalingWsUrlSchema,
    iceServers: z.array(IceServerConfigSchema).max(16),
    expiresAt: z.number().int().positive(),
  })
  .strict();

export type CreateP2pRoomResponse = z.infer<typeof CreateP2pRoomResponseSchema>;

export const GetP2pIceResponseSchema = z
  .object({
    roomCode: P2pRoomCodeSchema.optional(),
    online: z.boolean(),
    iceServers: z.array(IceServerConfigSchema).max(16),
    expiresAt: z.number().int().positive().optional(),
  })
  .strict();

export type GetP2pIceResponse = z.infer<typeof GetP2pIceResponseSchema>;

// ---------------------------------------------------------------------------
// Signaling WebSocket Messages (Client -> Signaling DO)
// ---------------------------------------------------------------------------

export const SignalingHostAuthMessageSchema = z
  .object({
    type: z.literal('HOST_AUTH'),
    roomCode: P2pRoomCodeSchema,
    hostToken: P2pHostTokenSchema,
  })
  .strict();

export const SignalingGuestJoinMessageSchema = z
  .object({
    type: z.literal('GUEST_JOIN'),
    roomCode: P2pRoomCodeSchema,
    peerId: P2pPeerIdSchema.optional(),
  })
  .strict();

export const SignalingGuestOfferClientMessageSchema = z
  .object({
    type: z.literal('GUEST_OFFER'),
    peerId: P2pPeerIdSchema.optional(),
    sdp: P2pSdpSchema,
  })
  .strict();

export const SignalingHostAnswerMessageSchema = z
  .object({
    type: z.literal('HOST_ANSWER'),
    peerId: P2pPeerIdSchema,
    sdp: P2pSdpSchema,
  })
  .strict();

export const SignalingIceCandidateClientMessageSchema = z
  .object({
    type: z.literal('ICE_CANDIDATE'),
    peerId: P2pPeerIdSchema.optional(),
    candidate: P2pIceCandidateSchema,
  })
  .strict();

export const SignalingPeerLeaveMessageSchema = z
  .object({
    type: z.literal('PEER_LEAVE'),
    peerId: P2pPeerIdSchema.optional(),
  })
  .strict();

export const SignalingHostCloseMessageSchema = z
  .object({
    type: z.literal('HOST_CLOSE'),
    reason: z.string().min(1).max(128).optional(),
  })
  .strict();

export const SignalingClientMessageSchema = z.discriminatedUnion('type', [
  SignalingHostAuthMessageSchema,
  SignalingGuestJoinMessageSchema,
  SignalingGuestOfferClientMessageSchema,
  SignalingHostAnswerMessageSchema,
  SignalingIceCandidateClientMessageSchema,
  SignalingPeerLeaveMessageSchema,
  SignalingHostCloseMessageSchema,
]);

export type SignalingHostAuthMessage = z.infer<typeof SignalingHostAuthMessageSchema>;
export type SignalingGuestJoinMessage = z.infer<typeof SignalingGuestJoinMessageSchema>;
export type SignalingGuestOfferClientMessage = z.infer<
  typeof SignalingGuestOfferClientMessageSchema
>;
export type SignalingHostAnswerMessage = z.infer<typeof SignalingHostAnswerMessageSchema>;
export type SignalingIceCandidateClientMessage = z.infer<
  typeof SignalingIceCandidateClientMessageSchema
>;
export type SignalingPeerLeaveMessage = z.infer<typeof SignalingPeerLeaveMessageSchema>;
export type SignalingHostCloseMessage = z.infer<typeof SignalingHostCloseMessageSchema>;
export type SignalingClientMessage = z.infer<typeof SignalingClientMessageSchema>;

// ---------------------------------------------------------------------------
// Signaling WebSocket Messages (Signaling DO -> Client)
// ---------------------------------------------------------------------------

export const P2P_SIGNALING_ERROR_CODES = [
  'INVALID_MESSAGE',
  'PAYLOAD_TOO_LARGE',
  'UNAUTHORIZED',
  'ROOM_NOT_FOUND',
  'P2P_ROOM_OFFLINE',
  'ROOM_FULL',
  'PEER_NOT_FOUND',
  'RATE_LIMITED',
  'HOST_CLOSED',
  'INTERNAL_ERROR',
] as const;

export type P2pSignalingErrorCode = (typeof P2P_SIGNALING_ERROR_CODES)[number];
export const P2pSignalingErrorCodeSchema = z.enum(P2P_SIGNALING_ERROR_CODES);

export const SignalingHostReadyMessageSchema = z
  .object({
    type: z.literal('HOST_READY'),
    roomCode: P2pRoomCodeSchema,
    expiresAt: z.number().int().positive(),
  })
  .strict();

export const SignalingGuestJoinedMessageSchema = z
  .object({
    type: z.literal('GUEST_JOINED'),
    roomCode: P2pRoomCodeSchema,
    peerId: P2pPeerIdSchema,
  })
  .strict();

export const SignalingGuestOfferServerMessageSchema = z
  .object({
    type: z.literal('GUEST_OFFER'),
    peerId: P2pPeerIdSchema,
    sdp: P2pSdpSchema,
  })
  .strict();

export const SignalingIceCandidateServerMessageSchema = z
  .object({
    type: z.literal('ICE_CANDIDATE'),
    peerId: P2pPeerIdSchema,
    candidate: P2pIceCandidateSchema,
  })
  .strict();

export const SignalingPeerLeftMessageSchema = z
  .object({
    type: z.literal('PEER_LEFT'),
    peerId: P2pPeerIdSchema,
    reason: z.string().min(1).max(128).optional(),
  })
  .strict();

export const SignalingRoomClosedMessageSchema = z
  .object({
    type: z.literal('ROOM_CLOSED'),
    roomCode: P2pRoomCodeSchema,
    code: z.enum(['HOST_CLOSED', 'P2P_ROOM_OFFLINE']).optional(),
    reason: z.string().min(1).max(128).optional(),
  })
  .strict();

export const SignalingErrorMessageSchema = z
  .object({
    type: z.literal('SIGNALING_ERROR'),
    code: P2pSignalingErrorCodeSchema,
    message: z.string().min(1).max(256),
  })
  .strict();

export const SignalingServerMessageSchema = z.discriminatedUnion('type', [
  SignalingHostReadyMessageSchema,
  SignalingGuestJoinedMessageSchema,
  SignalingGuestOfferServerMessageSchema,
  SignalingHostAnswerMessageSchema,
  SignalingIceCandidateServerMessageSchema,
  SignalingPeerLeftMessageSchema,
  SignalingRoomClosedMessageSchema,
  SignalingErrorMessageSchema,
]);

export type SignalingHostReadyMessage = z.infer<typeof SignalingHostReadyMessageSchema>;
export type SignalingGuestJoinedMessage = z.infer<typeof SignalingGuestJoinedMessageSchema>;
export type SignalingGuestOfferServerMessage = z.infer<
  typeof SignalingGuestOfferServerMessageSchema
>;
export type SignalingIceCandidateServerMessage = z.infer<
  typeof SignalingIceCandidateServerMessageSchema
>;
export type SignalingPeerLeftMessage = z.infer<typeof SignalingPeerLeftMessageSchema>;
export type SignalingRoomClosedMessage = z.infer<typeof SignalingRoomClosedMessageSchema>;
export type SignalingErrorMessage = z.infer<typeof SignalingErrorMessageSchema>;
export type SignalingServerMessage = z.infer<typeof SignalingServerMessageSchema>;

// ---------------------------------------------------------------------------
// Bounded Raw Payload Helpers (Zero Node/DOM Globals)
// ---------------------------------------------------------------------------

export function isWithinSignalingPayloadCap(raw: string | Uint8Array): boolean {
  const bytes = typeof raw === 'string' ? utf8ByteLength(raw) : raw.byteLength;
  return bytes > 0 && bytes <= P2P_SIGNALING_MAX_PAYLOAD_BYTES;
}

export function parseSignalingClientMessage(raw: string): SignalingClientMessage | null {
  if (!isWithinSignalingPayloadCap(raw)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const result = SignalingClientMessageSchema.safeParse(parsed);
  return result.success ? result.data : null;
}

export function parseSignalingServerMessage(raw: string): SignalingServerMessage | null {
  if (!isWithinSignalingPayloadCap(raw)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const result = SignalingServerMessageSchema.safeParse(parsed);
  return result.success ? result.data : null;
}
