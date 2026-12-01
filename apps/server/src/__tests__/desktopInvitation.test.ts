import type { IncomingMessage } from 'node:http';
import { describe, expect, it } from 'vitest';
import { desktopInvitation } from '../net/ws/desktopInvitation.js';

function makeReq(
  host: string | undefined,
  options: { encrypted?: boolean; headers?: Record<string, string> } = {},
): IncomingMessage {
  return {
    headers: {
      ...(host !== undefined ? { host } : {}),
      ...options.headers,
    },
    socket: {
      remoteAddress: '127.0.0.1',
      ...(options.encrypted ? { encrypted: true } : {}),
    },
  } as unknown as IncomingMessage;
}

describe('desktopInvitation', () => {
  it('forwards spectate=1 on valid room invitations', () => {
    const req = makeReq('play.example.org');
    const url = new URL('https://play.example.org/room/K9X2?spectate=1');
    expect(desktopInvitation(req, url, 0)).toBe(
      'monkeyslaw://game/room/K9X2?spectate=1&server=https%3A%2F%2Fplay.example.org',
    );
  });

  it('omits spectate when absent on room invitations', () => {
    const req = makeReq('play.example.org');
    const url = new URL('https://play.example.org/room/K9X2');
    expect(desktopInvitation(req, url, 0)).toBe(
      'monkeyslaw://game/room/K9X2?server=https%3A%2F%2Fplay.example.org',
    );
  });

  it('omits spectate when value is not strictly "1"', () => {
    const req = makeReq('play.example.org');
    for (const raw of ['true', '0', '', 'yes', '1&x=2']) {
      const url = new URL(`https://play.example.org/room/K9X2?spectate=${encodeURIComponent(raw)}`);
      expect(desktopInvitation(req, url, 0)).toBe(
        'monkeyslaw://game/room/K9X2?server=https%3A%2F%2Fplay.example.org',
      );
    }
  });

  it('strips unrelated query parameters while preserving spectate=1', () => {
    const req = makeReq('play.example.org');
    const url = new URL(
      'https://play.example.org/room/K9X2?spectate=1&foo=bar&server=http://evil.invalid&token=secret',
    );
    expect(desktopInvitation(req, url, 0)).toBe(
      'monkeyslaw://game/room/K9X2?spectate=1&server=https%3A%2F%2Fplay.example.org',
    );
  });

  it('strips unrelated query parameters when spectate is absent', () => {
    const req = makeReq('localhost:3000');
    const url = new URL('http://localhost:3000/room/ORCHRD?lang=en&utm_source=test');
    expect(desktopInvitation(req, url, 0)).toBe(
      'monkeyslaw://game/room/ORCHRD?server=http%3A%2F%2Flocalhost%3A3000',
    );
  });

  it('does not forward spectate on deck invitations and keeps deck validation intact', () => {
    const req = makeReq('play.example.org');
    const url = new URL('https://play.example.org/?deck=dk_284&spectate=1&extra=1');
    expect(desktopInvitation(req, url, 0)).toBe(
      'monkeyslaw://game/?deck=dk_284&server=https%3A%2F%2Fplay.example.org',
    );
  });

  it('returns null for unsupported paths or invalid hosts', () => {
    expect(
      desktopInvitation(
        makeReq('play.example.org'),
        new URL('https://play.example.org/room/bad/path?spectate=1'),
        0,
      ),
    ).toBeNull();
    expect(
      desktopInvitation(
        makeReq('bad host'),
        new URL('https://play.example.org/room/K9X2?spectate=1'),
        0,
      ),
    ).toBeNull();
    expect(
      desktopInvitation(
        makeReq(undefined),
        new URL('https://play.example.org/room/K9X2?spectate=1'),
        0,
      ),
    ).toBeNull();
  });
});
