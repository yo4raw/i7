// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  FAV_SONGS_HASHTAGS,
  FAV_SONGS_PAGE_URL,
  buildSharePostText,
  buildXIntentUrl,
  canClipboardWriteImage,
  canWebShareFiles,
  dataUrlToBlob,
} from '../../../src/lib/favSongs/share';

describe('buildSharePostText / buildXIntentUrl', () => {
  it('名前未入力時と入力時でそれぞれハッシュタグと固定URLを含む投稿文を作る', () => {
    const anon = buildSharePostText('   ');
    expect(anon).toContain('アイナナ 好きな曲3選を作りました');
    expect(anon).toContain(FAV_SONGS_HASHTAGS);
    expect(anon).toContain(FAV_SONGS_PAGE_URL);

    const named = buildSharePostText('つむぎ', 'https://example.com/fav-songs/');
    expect(named).toContain('つむぎのアイナナ好きな曲3選');
    expect(named).toContain('https://example.com/fav-songs/');

    const intent = buildXIntentUrl(named);
    expect(intent.startsWith('https://x.com/intent/post?text=')).toBe(true);
    expect(decodeURIComponent(intent.replace('https://x.com/intent/post?text=', ''))).toBe(named);
  });
});

describe('dataUrlToBlob', () => {
  it('base64 data URL を対応する MIME の Blob に変換する', () => {
    const pngBase64 = btoa('hello');
    const blob = dataUrlToBlob(`data:image/webp;base64,${pngBase64}`);
    expect(blob.type).toBe('image/webp');
    expect(blob.size).toBe(5);

    const fallbackMime = dataUrlToBlob(`invalidheader,${pngBase64}`);
    expect(fallbackMime.type).toBe('image/png');
  });

  it('カンマがない不正文字列では例外を投げる', () => {
    expect(() => dataUrlToBlob('not-a-data-url')).toThrow();
  });
});

describe('canWebShareFiles / canClipboardWriteImage', () => {
  it('Web Share API の対応可否を安全に判定する', () => {
    expect(canWebShareFiles()).toBe(false);
    expect(canWebShareFiles({})).toBe(false);
    expect(
      canWebShareFiles({
        share: async () => {},
        canShare: () => true,
      }),
    ).toBe(true);
    expect(
      canWebShareFiles({
        share: async () => {},
        canShare: () => {
          throw new TypeError('unsupported');
        },
      }),
    ).toBe(false);
  });

  it('Clipboard API の画像書込可否を判定する', () => {
    expect(canClipboardWriteImage()).toBe(false);
    expect(canClipboardWriteImage({ clipboard: {} }, Number)).toBe(false);
    expect(canClipboardWriteImage({ clipboard: { write: async () => {} } })).toBe(false);
    expect(canClipboardWriteImage({ clipboard: { write: async () => {} } }, Number)).toBe(true);
  });
});
