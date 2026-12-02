import {
  ClientMessageSchema,
  isFastValidClientVisibilityMessage,
  isFastValidInputMessage,
  isFastValidMacroBurstMessage,
  type ClientMessage,
  type ServerErrorCode,
  type ServerMessage,
} from '@monkeys-law/shared';
import type { RawData, WebSocket } from 'ws';

export const WS_MAX_PAYLOAD_BYTES = 16 * 1024;

export function sendWsMessage(socket: WebSocket, msg: ServerMessage): void {
  if (socket.readyState !== 1) return;
  try {
    socket.send(JSON.stringify(msg));
  } catch {
    // Ignore closed socket send errors
  }
}

export function sendWsError(socket: WebSocket, code: ServerErrorCode, message: string): void {
  sendWsMessage(socket, { type: 'ERROR', code, message });
}

export function sendWsBinary(socket: WebSocket, bytes: Uint8Array): void {
  if (socket.readyState !== 1) return;
  try {
    socket.send(bytes);
  } catch {
    // Ignore closed socket send errors
  }
}

export function rawDataToUint8Array(data: RawData): Uint8Array | null {
  if (Buffer.isBuffer(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (Array.isArray(data)) {
    const b = Buffer.concat(data);
    return new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  }
  const raw: unknown = data;
  return ArrayBuffer.isView(raw)
    ? new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength)
    : null;
}

export function decodeWsPayload(data: RawData): string {
  if (typeof data === 'string') {
    return data;
  }
  if (Buffer.isBuffer(data)) {
    return data.toString('utf8');
  }
  if (Array.isArray(data)) {
    return Buffer.concat(data).toString('utf8');
  }
  return Buffer.from(data).toString('utf8');
}

export function parseIncomingJsonFrame(
  data: RawData,
):
  | { readonly ok: true; readonly msg: ClientMessage }
  | { readonly ok: false; readonly message: string } {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(decodeWsPayload(data)) as unknown;
  } catch {
    return { ok: false, message: 'Malformed JSON payload.' };
  }

  if (
    isFastValidInputMessage(parsedJson) ||
    isFastValidMacroBurstMessage(parsedJson) ||
    isFastValidClientVisibilityMessage(parsedJson)
  ) {
    return { ok: true, msg: parsedJson };
  }

  const parsedMsg = ClientMessageSchema.safeParse(parsedJson);
  if (!parsedMsg.success) {
    return { ok: false, message: 'Client message failed protocol validation.' };
  }
  return { ok: true, msg: parsedMsg.data };
}
