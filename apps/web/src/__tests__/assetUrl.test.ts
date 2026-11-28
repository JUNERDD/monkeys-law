import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultMediaAudioFactory } from '../audio/types.js';
import { createLoadedImageRecord } from '../render/assetLoadHelpers.js';
import {
  isCrossOriginAssetUrl,
  resolveAssetImgProps,
  resolveAssetUrl,
} from '../render/assetUrl.js';

describe('resolveAssetUrl & cross-origin CDN helpers', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('preserves root-relative /art and /audio literals unchanged when VITE_ASSET_BASE_URL is empty', () => {
    vi.stubEnv('VITE_ASSET_BASE_URL', '');
    expect(resolveAssetUrl('/art/fighters/fighter-bramble.webp')).toBe(
      '/art/fighters/fighter-bramble.webp',
    );
    expect(resolveAssetUrl('/audio/bgm/bgm-lobby.mp3')).toBe('/audio/bgm/bgm-lobby.mp3');
    expect(resolveAssetImgProps('/art/story/start-hero-keyart.webp')).toEqual({
      src: '/art/story/start-hero-keyart.webp',
    });
  });

  it('normalizes trailing slashes on CDN baseUrl and leading slashes on asset paths', () => {
    expect(
      resolveAssetUrl('/art/stages/stage-crownhold-keep.webp', 'https://cdn.example.com/'),
    ).toBe('https://cdn.example.com/art/stages/stage-crownhold-keep.webp');
    expect(
      resolveAssetUrl('/art/stages/stage-crownhold-keep.webp', 'https://cdn.example.com///'),
    ).toBe('https://cdn.example.com/art/stages/stage-crownhold-keep.webp');
    expect(resolveAssetUrl('audio/bgm/bgm-boss.mp3', '  https://cdn.example.com/static/  ')).toBe(
      'https://cdn.example.com/static/audio/bgm/bgm-boss.mp3',
    );
  });

  it('reads VITE_ASSET_BASE_URL from import.meta.env when baseUrl is omitted', () => {
    vi.stubEnv('VITE_ASSET_BASE_URL', 'https://assets.monkeys-law.test/');
    expect(resolveAssetUrl('/art/weapons/katana.webp')).toBe(
      'https://assets.monkeys-law.test/art/weapons/katana.webp',
    );
    expect(resolveAssetImgProps('/art/weapons/katana.webp')).toEqual({
      src: 'https://assets.monkeys-law.test/art/weapons/katana.webp',
      crossOrigin: 'anonymous',
    });
  });

  it('leaves absolute, protocol-relative, data:, and blob: URLs untouched', () => {
    const cdn = 'https://cdn.example.com';
    expect(resolveAssetUrl('https://other.example.com/a.webp', cdn)).toBe(
      'https://other.example.com/a.webp',
    );
    expect(resolveAssetUrl('data:image/png;base64,AAAA', cdn)).toBe('data:image/png;base64,AAAA');
    expect(resolveAssetUrl('blob:https://game.example.com/123', cdn)).toBe(
      'blob:https://game.example.com/123',
    );
    expect(resolveAssetUrl('', cdn)).toBe('');
  });

  it('accurately distinguishes same-origin vs cross-origin resolved asset URLs', () => {
    expect(isCrossOriginAssetUrl('/art/fighters/fighter-peachy.webp', 'https://game.app')).toBe(
      false,
    );
    expect(
      isCrossOriginAssetUrl(
        'https://game.app/art/fighters/fighter-peachy.webp',
        'https://game.app',
      ),
    ).toBe(false);
    expect(
      isCrossOriginAssetUrl(
        'https://cdn.game.app/art/fighters/fighter-peachy.webp',
        'https://game.app',
      ),
    ).toBe(true);
    expect(isCrossOriginAssetUrl('data:image/webp;base64,abc', 'https://game.app')).toBe(false);
    expect(isCrossOriginAssetUrl('blob:https://cdn.game.app/abc', 'https://game.app')).toBe(false);
    // In Node/SSR without window, external absolute URLs default to crossOrigin=true
    expect(isCrossOriginAssetUrl('https://cdn.game.app/art/card-back-sigil.webp')).toBe(true);
  });

  it('wires resolveAssetUrl and conditional crossOrigin into Image and Audio factories', () => {
    const images: Array<{ src: string; crossOrigin?: string | null; decoding?: string }> = [];
    const audios: Array<{ src: string; crossOrigin?: string | null; preload?: string }> = [];

    class FakeImage {
      src = '';
      crossOrigin: string | null = null;
      decoding = '';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() {
        images.push(this);
      }
    }

    class FakeAudio {
      src = '';
      crossOrigin: string | null = null;
      preload = '';
      loop = false;
      volume = 1;
      currentTime = 0;
      paused = true;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      play = vi.fn();
      pause = vi.fn();
      constructor() {
        audios.push(this);
      }
    }

    vi.stubGlobal('Image', FakeImage);
    vi.stubGlobal('Audio', FakeAudio);
    try {
      vi.stubEnv('VITE_ASSET_BASE_URL', '');
      createLoadedImageRecord('/art/fighters/fighter-bramble.webp');
      defaultMediaAudioFactory('/audio/bgm/bgm-lobby.mp3');
      expect(images[0]?.src).toBe('/art/fighters/fighter-bramble.webp');
      expect(images[0]?.crossOrigin).toBeNull();
      expect(audios[0]?.src).toBe('/audio/bgm/bgm-lobby.mp3');
      expect(audios[0]?.crossOrigin).toBeNull();

      vi.stubEnv('VITE_ASSET_BASE_URL', 'https://cdn.monkeys-law.test/');
      createLoadedImageRecord('/art/fighters/fighter-bramble.webp');
      defaultMediaAudioFactory('/audio/bgm/bgm-lobby.mp3');
      expect(images[1]?.src).toBe('https://cdn.monkeys-law.test/art/fighters/fighter-bramble.webp');
      expect(images[1]?.crossOrigin).toBe('anonymous');
      expect(audios[1]?.src).toBe('https://cdn.monkeys-law.test/audio/bgm/bgm-lobby.mp3');
      expect(audios[1]?.crossOrigin).toBe('anonymous');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
