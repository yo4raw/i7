export const FAV_SONGS_PAGE_URL = 'https://i7.yo4raw.com/fav-songs/';
export const FAV_SONGS_HASHTAGS = '#アイナナ好きな曲3選 #アイナナ';

export function buildSharePostText(creatorName: string, pageUrl = FAV_SONGS_PAGE_URL): string {
  const trimmed = creatorName.trim();
  const lead = trimmed
    ? `${trimmed}のアイナナ好きな曲3選🎵`
    : 'アイナナ 好きな曲3選を作りました🎵';
  return `${lead}\n${FAV_SONGS_HASHTAGS}\n${pageUrl}`;
}

export function buildXIntentUrl(text: string): string {
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}`;
}

/** data URL (base64) を Blob に変換する */
export function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) {
    throw new Error('不正な data URL です');
  }
  const header = dataUrl.slice(0, commaIdx);
  const base64 = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/^data:([^;]+)/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.codePointAt(i) ?? 0;
  }
  return new Blob([bytes], { type: mime });
}

/** Web Share API で画像ファイルを共有できる環境か判定する */
export function canWebShareFiles(nav?: {
  share?: (data?: ShareData) => Promise<void>;
  canShare?: (data?: ShareData) => boolean;
}): boolean {
  if (!nav || typeof nav.share !== 'function' || typeof nav.canShare !== 'function') {
    return false;
  }
  try {
    const dummy = new File([new Uint8Array([0])], 'test.png', { type: 'image/png' });
    return nav.canShare({ files: [dummy] });
  } catch {
    return false;
  }
}

/** Clipboard API で画像を書き込める環境か判定する */
export function canClipboardWriteImage(
  nav?: { clipboard?: { write?: unknown } },
  clipboardItemCtor?: unknown,
): boolean {
  return Boolean(nav && typeof nav.clipboard?.write === 'function' && typeof clipboardItemCtor === 'function');
}
