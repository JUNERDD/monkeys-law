import { randomBytes } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import { chmod, lstat, mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  AgentSlotSchema,
  ParticipantRoleSchema,
  ROOM_CODE_REGEX,
  isPlainRecord,
  type ParticipantRole,
} from '@monkeys-law/shared';
import { normalizeArenaServerUrl } from './serverUrl.js';

export { ROOM_CODE_REGEX };

export interface StoredArenaSession {
  readonly serverUrl: string;
  readonly roomCode: string;
  readonly sessionToken: string;
  readonly role: ParticipantRole;
  readonly slot: string;
  readonly updatedAt: string;
}

export interface SessionStoreOptions {
  readonly baseDir?: string;
}

const STORED_SESSION_KEYS = new Set([
  'serverUrl',
  'roomCode',
  'sessionToken',
  'role',
  'slot',
  'updatedAt',
]);
const TOKEN_MAX_LEN = 256;
const ISO_TIMESTAMP_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/;

function isEnoent(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 'ENOENT';
}

function hasControlOrWhitespace(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) return true;
  }
  return false;
}

export function normalizeAndValidateRoomCode(raw: string): string {
  if (typeof raw !== 'string' || /[\0./\\\s]/.test(raw)) {
    throw new Error('Invalid room code: must be 4-8 ASCII alphanumeric characters');
  }
  const normalized = raw.toUpperCase();
  if (!ROOM_CODE_REGEX.test(normalized)) {
    throw new Error('Invalid room code: must match /^[A-Z0-9]{4,8}$/');
  }
  return normalized;
}

export function getDefaultSessionBaseDir(): string {
  return path.join(os.homedir(), '.monkeys-law');
}

function resolveDirs(opts?: SessionStoreOptions): {
  readonly baseDir: string;
  readonly sessionsDir: string;
} {
  const baseDir = path.resolve(opts?.baseDir ?? getDefaultSessionBaseDir());
  return { baseDir, sessionsDir: path.resolve(baseDir, 'sessions') };
}

export function resolveSessionFilePath(roomCode: string, opts?: SessionStoreOptions): string {
  const normalized = normalizeAndValidateRoomCode(roomCode);
  const { sessionsDir } = resolveDirs(opts);
  const targetPath = path.resolve(sessionsDir, `${normalized}.json`);
  if (
    path.dirname(targetPath) !== sessionsDir ||
    path.basename(targetPath) !== `${normalized}.json`
  ) {
    throw new Error('Refusing session path outside sessions directory');
  }
  return targetPath;
}

async function assertPathNotSymlink(
  targetPath: string,
  expectedKind: 'dir' | 'file',
): Promise<boolean> {
  try {
    const stats = await lstat(targetPath);
    if (stats.isSymbolicLink()) {
      throw new Error(`Refusing symlink at session store path: ${path.basename(targetPath)}`);
    }
    if (expectedKind === 'dir' ? !stats.isDirectory() : !stats.isFile()) {
      throw new Error(`Unexpected file type at session store path: ${path.basename(targetPath)}`);
    }
    return true;
  } catch (err: unknown) {
    if (isEnoent(err)) return false;
    throw err;
  }
}

async function ensureSecureSessionsDir(opts?: SessionStoreOptions): Promise<string> {
  const { baseDir, sessionsDir } = resolveDirs(opts);
  for (const dir of [baseDir, sessionsDir]) {
    await assertPathNotSymlink(dir, 'dir');
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await assertPathNotSymlink(dir, 'dir');
    await chmod(dir, 0o700);
  }
  return sessionsDir;
}

function parseStoredArenaSession(raw: unknown): StoredArenaSession {
  if (!isPlainRecord(raw)) throw new Error('Invalid stored arena session: expected JSON object');
  const keys = Object.keys(raw);
  if (keys.length !== STORED_SESSION_KEYS.size || keys.some((k) => !STORED_SESSION_KEYS.has(k))) {
    throw new Error('Invalid stored arena session: must contain exactly 6 allowed fields');
  }
  if (typeof raw['serverUrl'] !== 'string' || typeof raw['roomCode'] !== 'string') {
    throw new Error('Invalid stored arena session: serverUrl and roomCode must be strings');
  }
  const serverUrl = normalizeArenaServerUrl(raw['serverUrl']);
  const roomCode = normalizeAndValidateRoomCode(raw['roomCode']);
  const sessionToken = raw['sessionToken'];
  if (
    typeof sessionToken !== 'string' ||
    sessionToken.length === 0 ||
    sessionToken.length > TOKEN_MAX_LEN ||
    hasControlOrWhitespace(sessionToken)
  ) {
    throw new Error('Invalid stored arena session: sessionToken is invalid');
  }
  const roleParsed = ParticipantRoleSchema.safeParse(raw['role']);
  if (!roleParsed.success) throw new Error('Invalid stored arena session: role is invalid');
  const slotParsed = AgentSlotSchema.safeParse(raw['slot']);
  if (!slotParsed.success) throw new Error('Invalid stored arena session: slot is invalid');
  const updatedAt = raw['updatedAt'];
  if (
    typeof updatedAt !== 'string' ||
    !ISO_TIMESTAMP_REGEX.test(updatedAt) ||
    Number.isNaN(Date.parse(updatedAt))
  ) {
    throw new Error('Invalid stored arena session: updatedAt must be an ISO-8601 UTC timestamp');
  }
  return {
    serverUrl,
    roomCode,
    sessionToken,
    role: roleParsed.data,
    slot: slotParsed.data,
    updatedAt,
  };
}

export async function readSession(
  roomCode: string,
  opts?: SessionStoreOptions,
): Promise<StoredArenaSession | null> {
  const normalized = normalizeAndValidateRoomCode(roomCode);
  const { baseDir, sessionsDir } = resolveDirs(opts);
  if (!(await assertPathNotSymlink(baseDir, 'dir'))) return null;
  if (!(await assertPathNotSymlink(sessionsDir, 'dir'))) return null;
  const targetPath = resolveSessionFilePath(normalized, opts);
  if (!(await assertPathNotSymlink(targetPath, 'file'))) return null;

  let content: string;
  try {
    content = await readFile(targetPath, 'utf8');
  } catch (err: unknown) {
    if (isEnoent(err)) return null;
    throw err;
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(content) as unknown;
  } catch {
    throw new Error('Corrupted arena session file: invalid JSON');
  }

  const session = parseStoredArenaSession(parsedJson);
  if (session.roomCode !== normalized) {
    throw new Error('Arena session file roomCode does not match filename');
  }
  return session;
}

export async function writeSession(
  session: StoredArenaSession,
  opts?: SessionStoreOptions,
): Promise<StoredArenaSession> {
  const validated = parseStoredArenaSession(session);
  const sessionsDir = await ensureSecureSessionsDir(opts);
  const targetPath = resolveSessionFilePath(validated.roomCode, opts);
  await assertPathNotSymlink(targetPath, 'file');

  const tmpPath = path.join(
    sessionsDir,
    `.${validated.roomCode}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`,
  );
  const payload = `${JSON.stringify(validated, null, 2)}\n`;

  let handle: Awaited<ReturnType<typeof open>> | null = null;
  try {
    handle = await open(
      tmpPath,
      fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_EXCL,
      0o600,
    );
    await handle.writeFile(payload, 'utf8');
    await handle.sync();
    await handle.close();
    handle = null;

    await chmod(tmpPath, 0o600);
    await assertPathNotSymlink(targetPath, 'file');
    await rename(tmpPath, targetPath);
    return validated;
  } catch (err: unknown) {
    if (handle !== null) await handle.close().catch(() => {});
    await unlink(tmpPath).catch(() => {});
    throw err;
  }
}

export async function deleteSession(
  roomCode: string,
  opts?: SessionStoreOptions,
): Promise<boolean> {
  const normalized = normalizeAndValidateRoomCode(roomCode);
  const { baseDir, sessionsDir } = resolveDirs(opts);
  if (!(await assertPathNotSymlink(baseDir, 'dir'))) return false;
  if (!(await assertPathNotSymlink(sessionsDir, 'dir'))) return false;
  const targetPath = resolveSessionFilePath(normalized, opts);
  if (!(await assertPathNotSymlink(targetPath, 'file'))) return false;
  try {
    await unlink(targetPath);
    return true;
  } catch (err: unknown) {
    if (isEnoent(err)) return false;
    throw err;
  }
}
