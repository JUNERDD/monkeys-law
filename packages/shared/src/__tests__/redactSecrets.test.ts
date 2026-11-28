import { describe, expect, it } from 'vitest';
import { redactSecrets } from '../index.js';

describe('redactSecrets (@monkeys-law/shared)', () => {
  it('redacts explicit secret strings in both raw and URL-encoded forms', () => {
    const raw = 'Token failed: my/secret+val=1 and encoded my%2Fsecret%2Bval%3D1';
    const out = redactSecrets(raw, ['my/secret+val=1', '']);
    expect(out).not.toContain('my/secret+val=1');
    expect(out).not.toContain('my%2Fsecret%2Bval%3D1');
    expect(out).toBe('Token failed: [REDACTED] and encoded [REDACTED]');
  });

  it('redacts HTTP(S) and WS(S) URLs including query params, path tokens, and host creds', () => {
    const dirty = [
      'fetch https://api.openai.com/v1/chat?api_key=abc123',
      'ws ws://user:pass@localhost:3000/ws?reconnectToken=rt_secret_999&room=ABCD12',
      'wss wss://arena.example.com/room/WXYZ89/ws?token=tok_live_123456',
    ].join(' | ');
    const out = redactSecrets(dirty);
    expect(out).not.toContain('https://');
    expect(out).not.toContain('ws://');
    expect(out).not.toContain('wss://');
    expect(out).not.toContain('abc123');
    expect(out).not.toContain('rt_secret_999');
    expect(out).not.toContain('tok_live_123456');
    expect(out).not.toContain('WXYZ89');
    expect(out).toContain('[REDACTED_URL]');
    expect(out).toContain('[REDACTED_WS_URL]');
  });

  it('redacts provider auth headers, Bearer tokens, and global/regional API key prefixes', () => {
    const dirty = [
      'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
      'x-goog-api-key: AIzaSyD_1234567890abcdef1234567890',
      'x-api-key: sk-ant-api03-secretvalue123456',
      'x-provider-admin-token: adm_super_secret_001',
      'x-admin-token=adm_header_9999',
      'openai=sk-proj-1234567890abcdef',
      'regional1=rk-live-9876543210abcdef',
      'regional2=ak-cn-1234567890abcdef',
      'pat=pat_abc1234567890xyz',
      'gh=ghp_1234567890abcdefghij',
      'gho=gho_1234567890abcdefghij',
      'ghpat=github_pat_11ABCDEF0123456789',
      'groq=gsk_1234567890abcdefghij',
      'xai=xai-1234567890abcdefghij',
      'ali=dashscope-1234567890abcdef',
    ].join('\n');

    const out = redactSecrets(dirty);
    const leakedSamples = [
      'eyJhbGciOiJIUzI1NiJ9',
      'AIzaSyD_1234567890abcdef1234567890',
      'sk-ant-api03-secretvalue123456',
      'adm_super_secret_001',
      'adm_header_9999',
      'sk-proj-1234567890abcdef',
      'rk-live-9876543210abcdef',
      'ak-cn-1234567890abcdef',
      'pat_abc1234567890xyz',
      'ghp_1234567890abcdefghij',
      'gho_1234567890abcdefghij',
      'github_pat_11ABCDEF0123456789',
      'gsk_1234567890abcdefghij',
      'xai-1234567890abcdefghij',
      'dashscope-1234567890abcdef',
    ];
    for (const sample of leakedSamples) {
      expect(out, `Expected secret ${sample} to be redacted`).not.toContain(sample);
    }
  });

  it('redacts reconnectToken, providerAdminToken, roomCode, /room/<CODE>, and *Key/*Token/*Secret fields', () => {
    const jsonPayload = JSON.stringify({
      reconnectToken: 'rec_tok_aabbccddeeff001122',
      providerAdminToken: 'prov_adm_998877665544',
      apiKey: 'custom-regional-key-1234567890',
      byokSecret: 'deadbeef0123456789abcdef',
      session_token: 'sess_abcdef1234567890',
      roomCode: 'AB12CD',
      path: '/room/ZQ98XY/join?reconnectToken=rt_inline_777&providerAdminToken=pat_inline_888',
      monkey: 'paw',
      phase: 'ROUND_ACTIVE',
    });

    const out = redactSecrets(jsonPayload);
    expect(out).not.toContain('rec_tok_aabbccddeeff001122');
    expect(out).not.toContain('prov_adm_998877665544');
    expect(out).not.toContain('custom-regional-key-1234567890');
    expect(out).not.toContain('deadbeef0123456789abcdef');
    expect(out).not.toContain('sess_abcdef1234567890');
    expect(out).not.toContain('AB12CD');
    expect(out).not.toContain('ZQ98XY');
    expect(out).not.toContain('rt_inline_777');
    expect(out).not.toContain('pat_inline_888');
    // Innocent game words ending in "key" (like "monkey") and game state stay intact
    expect(out).toContain('"monkey":"paw"');
    expect(out).toContain('"phase":"ROUND_ACTIVE"');
  });
});
