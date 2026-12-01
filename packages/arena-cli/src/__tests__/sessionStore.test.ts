import { mkdtemp, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  deleteSession,
  normalizeAndValidateRoomCode,
  readSession,
  resolveSessionFilePath,
  writeSession,
  type StoredArenaSession,
} from '../sessionStore.js';

describe('sessionStore', () => {
  let tmpRoot: string;
  let baseDir: string;

  beforeEach(async () => {
    tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'ml-arena-session-test-'));
    baseDir = path.join(tmpRoot, '.monkeys-law');
  });

  afterEach(async () => {
    await rm(tmpRoot, { recursive: true, force: true });
  });

  const sampleSession = (overrides: Partial<StoredArenaSession> = {}): StoredArenaSession => ({
    serverUrl: 'http://127.0.0.1:3001',
    roomCode: 'K9X2',
    sessionToken: 'tok_secret_value_abc123',
    role: 'combatant',
    slot: 'P1',
    updatedAt: '2026-12-01T06:00:00.000Z',
    ...overrides,
  });

  it('normalizes valid room codes and rejects traversal, symbols, whitespace, and bad lengths', () => {
    expect(normalizeAndValidateRoomCode('k9x2')).toBe('K9X2');
    expect(normalizeAndValidateRoomCode('ABCD1234')).toBe('ABCD1234');

    const badCodes = [
      '',
      'ab',
      'ABC',
      '123456789',
      '../evil',
      '..\\evil',
      'a/b123',
      'a\\b123',
      'AB 12',
      ' AB12',
      'AB12\n',
      'AB\0CD',
      'K9.2',
      'K9-2',
    ];
    for (const raw of badCodes) {
      expect(
        () => normalizeAndValidateRoomCode(raw),
        `should reject ${JSON.stringify(raw)}`,
      ).toThrow();
    }
  });

  it('writes atomically with POSIX 0o700 dirs and 0o600 file permissions, reads back, and deletes cleanly', async () => {
    const saved = await writeSession(sampleSession({ roomCode: 'k9x2' }), { baseDir });
    expect(saved.roomCode).toBe('K9X2');

    const loaded = await readSession('k9x2', { baseDir });
    expect(loaded).toEqual(saved);

    const sessionsDir = path.join(baseDir, 'sessions');
    const filePath = resolveSessionFilePath('K9X2', { baseDir });
    if (process.platform !== 'win32') {
      const baseMode = (await stat(baseDir)).mode & 0o777;
      const sessionsMode = (await stat(sessionsDir)).mode & 0o777;
      const fileMode = (await stat(filePath)).mode & 0o777;
      expect(baseMode).toBe(0o700);
      expect(sessionsMode).toBe(0o700);
      expect(fileMode).toBe(0o600);
    }

    const entries = await readdir(sessionsDir);
    expect(entries).toEqual(['K9X2.json']);

    expect(await deleteSession('K9X2', { baseDir })).toBe(true);
    expect(await deleteSession('K9X2', { baseDir })).toBe(false);
    expect(await readSession('K9X2', { baseDir })).toBeNull();
  });

  it('handles concurrent atomic writes without corrupting JSON or leaving temp files', async () => {
    await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        writeSession(
          sampleSession({
            sessionToken: `tok_concurrent_${i}`,
            updatedAt: `2026-12-01T06:00:${String(i).padStart(2, '0')}.000Z`,
          }),
          { baseDir },
        ),
      ),
    );

    const loaded = await readSession('K9X2', { baseDir });
    expect(loaded).not.toBeNull();
    expect(loaded?.sessionToken).toMatch(/^tok_concurrent_\d+$/);

    const entries = await readdir(path.join(baseDir, 'sessions'));
    expect(entries).toEqual(['K9X2.json']);
  });

  it('rejects symlinks for session files and sessions directories', async () => {
    await writeSession(sampleSession(), { baseDir });
    const decoyFile = path.join(tmpRoot, 'decoy.json');
    await writeFile(decoyFile, JSON.stringify(sampleSession({ roomCode: 'SYM1' })), 'utf8');

    const symlinkTarget = path.join(baseDir, 'sessions', 'SYM1.json');
    await symlink(decoyFile, symlinkTarget);

    await expect(readSession('SYM1', { baseDir })).rejects.toThrow(/symlink/i);
    await expect(writeSession(sampleSession({ roomCode: 'SYM1' }), { baseDir })).rejects.toThrow(
      /symlink/i,
    );
    await expect(deleteSession('SYM1', { baseDir })).rejects.toThrow(/symlink/i);

    // Symlinked sessions directory is also rejected
    const linkedBase = path.join(tmpRoot, 'linked-base');
    const realDir = path.join(tmpRoot, 'real-dir');
    await writeSession(sampleSession({ roomCode: 'ABCD' }), { baseDir: realDir });
    await symlink(path.join(realDir, 'sessions'), linkedBase);
    await expect(readSession('ABCD', { baseDir: linkedBase })).rejects.toThrow(/symlink/i);
  });

  it('enforces strict 6-field schema and rejects extra fields or insecure serverUrl', async () => {
    const extraFieldSession = {
      ...sampleSession(),
      apiKey: 'sk-should-never-be-stored',
    } as unknown as StoredArenaSession;
    await expect(writeSession(extraFieldSession, { baseDir })).rejects.toThrow(/6 allowed fields/i);

    await expect(
      writeSession(sampleSession({ serverUrl: 'http://remote.example.com' }), { baseDir }),
    ).rejects.toThrow(/plaintext http/i);

    await writeSession(sampleSession(), { baseDir });
    const filePath = resolveSessionFilePath('K9X2', { baseDir });
    await writeFile(filePath, JSON.stringify({ ...sampleSession(), extra: 'forbidden' }), 'utf8');
    await expect(readSession('K9X2', { baseDir })).rejects.toThrow(/6 allowed fields/i);
  });
});
