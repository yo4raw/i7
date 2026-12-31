#!/usr/bin/env node
/**
 * IDOLiSH7 Wiki (idolish7.miraheze.org) から不足している楽曲ジャケット画像をクローリングし、
 * Google Spreadsheet の楽曲 ID をファイル名として public/assets/songs/ に保存する。
 * 実行: npm run fetch-songs（取得 + コミット）または node scripts/fetch-song-images.mjs（取得のみ）
 * 頻度: 新曲が追加されたときにローカルで手動実行する。cron ワークフローは Miraheze の 403 で動かなくなったため削除済み（ADR 0092）
 */

import { writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import sharp from 'sharp';
import { fetchRetry, runPool } from './lib/util.mjs';

// ---------- 定数 ----------
const WIKI_API = 'https://idolish7.miraheze.org/w/api.php';
const SPREADSHEET_ID = '1UxM2ekw7KlTTbCfPFMa6ihywrUMTryP5Zrv1DVEUKy4';
const SONGS_GID = 1083871743;
const OUTPUT_DIR = join(import.meta.dirname, '..', 'public', 'assets', 'songs');
const BATCH_SIZE = 50; // MediaWiki API のバッチ上限
const CONCURRENCY = 5; // 同時ダウンロード数

// GSheet song_name → Wiki page name の手動オーバーライド
// 自動マッチできない曲 (表記ゆれ・タイポ・日本語/ローマ字差異) を解決
const MANUAL_OVERRIDES = {
  'Last Dimention': 'Last Dimension',
  'NATSU☆しようぜ！（TRIGGER）': 'NATSU☆Shiyouze! (TRIGGER Version)',
  'HELLO CALiNG': 'HELLO CALLiNG',
  'Welcome Future World!!!': 'Welcome, Future World!!!',
  'Bang! Bang! Bang!': 'Bang!Bang!Bang!',
  'NEVER LOSE,MY RULE': 'NEVER LOSE, MY RULE',
  'Now&Then': 'Now & Then',
  'DiSCOVER FUTURE': 'DiSCOVER THE FUTURE',
  'Dancing∞BEAT': 'Dancing∞BEAT!!',
  'Boys&Girls': 'Boys & Girls',
  'Viva! Fantastiic Life!!!!!!!': 'Viva! Fantastic Life!!!!!!!',
  'miss you': 'Miss you...',
  '男子タルモノ!~MATSURI~': 'Danshi Tarumono! ~MATSURI~',
  'ナナツイロREALiZE': 'Nanatsuiro REALiZE',
  'NATSU☆しようぜ！（IDOLiSH7）': 'NATSU☆Shiyouze! (IDOLiSH7 Version)',
  'Tears Over ~この星の君と~': 'Tears Over ~Kono Hoshi no Kimi to~',
  'Wonderful Octave-IDOLiSH7 Ver.-': 'Wonderful Octave -IDOLiSH7 ver.-',
  'Wonderful Octave-Re:vale ver.-': 'Wonderful Octave -Re:vale ver.-',
  'Pieces of The Wolrd': 'Pieces of The World',
  '激情': 'Gekijo',
};

// ---------- ユーティリティ ----------

/** 配列を指定サイズのチャンクに分割 */
function chunk(arr, size) {
  const chunks = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

// ---------- Step 1: Wiki 楽曲一覧取得 (Cargo API) ----------

async function fetchWikiSongPages() {
  console.log('[1/6] Wiki楽曲一覧を取得中...');
  const params = new URLSearchParams({
    action: 'cargoquery',
    tables: 'Songs',
    fields: '_pageName=Page,display_title',
    limit: '500',
    format: 'json',
  });
  const data = await fetchRetry(`${WIKI_API}?${params}`, { json: true });
  // ユニークなページ名のみ取得
  const pages = new Map();
  for (const entry of data.cargoquery) {
    const page = entry.title.Page;
    if (!pages.has(page)) {
      pages.set(page, entry.title['display title']);
    }
  }
  console.log(`  → ${pages.size} ユニーク楽曲ページ`);
  return pages; // Map<pageName, displayTitle>
}

// ---------- Step 2: Wikitext 解析 (Revisions API) ----------

/** ページ先頭の {{Songs ... }} インフォボックスのみを括弧深さ一致で切り出す */
function extractSongsInfobox(wikitext) {
  const start = wikitext.search(/\{\{Songs(?:\s|\|)/i);
  if (start < 0) return '';
  let depth = 0;
  for (let i = start; i < wikitext.length - 1; i++) {
    if (wikitext[i] === '{' && wikitext[i + 1] === '{') {
      depth++;
      i++;
    } else if (wikitext[i] === '}' && wikitext[i + 1] === '}') {
      depth--;
      if (depth === 0) return wikitext.slice(start, i + 2);
      i++;
    }
  }
  return wikitext.slice(start);
}

/**
 * インフォボックスの |Image= (<gallery> または単一行) とページ名フォールバックから
 * 画像ファイル名候補を優先度順に抽出する
 */
function extractImageCandidates(wikitext, pageName) {
  const infobox = extractSongsInfobox(wikitext) || wikitext;
  const cleanComments = infobox.replaceAll(/<!--[\s\S]*?-->/g, '');
  const candidates = [];

  const addFile = (raw) => {
    if (!raw) return;
    let cleaned = raw
      .trim()
      .replace(/^File:/i, '')
      .replace(/^Image:/i, '')
      .split('|')[0]
      .trim();
    cleaned = cleaned.replaceAll(/^\[+|\]+$/g, '').trim();
    if (cleaned && /\.(?:png|jpe?g|webp|gif)$/i.test(cleaned) && !candidates.includes(cleaned)) {
      candidates.push(cleaned);
    }
  };

  const galleryMatch = cleanComments.match(/\|\s*image[ \t]*=[ \t]*<gallery[^>]*>([\s\S]*?)<\/gallery>/i);
  if (galleryMatch) {
    for (const line of galleryMatch[1].split('\n')) {
      addFile(line);
    }
  }

  const imgLineMatch = cleanComments.match(/^\s*\|\s*image[ \t]*=[ \t]*([^\r\n]*)$/im);
  if (imgLineMatch) {
    const val = imgLineMatch[1].trim();
    for (const m of val.matchAll(/\[\[(?:File|Image):([^|\]]+)/gi)) addFile(m[1]);
    addFile(val);
  }

  addFile(`${pageName}.png`);
  addFile(`${pageName}.jpg`);
  return candidates;
}

/**
 * wikitext から Japanese, Translation, imageCandidates を抽出
 */
function parseWikitext(wikitext, pageName) {
  const get = (key) => {
    const m = wikitext.match(new RegExp(`\\|${key}\\s*=\\s*(.*)`));
    if (!m) return null;
    // HTMLタグ除去 (<span lang="ja">...</span> 等)
    const val = m[1].trim().replaceAll(/<[^>]+>/g, '').trim();
    // ref タグの内容除去
    return val.replaceAll(/\[.*?\]/g, '').trim() || null;
  };
  return {
    japanese: get('Japanese'),
    translation: get('Translation'),
    imageCandidates: extractImageCandidates(wikitext, pageName),
  };
}

async function fetchWikitextBatch(pageNames) {
  const titles = pageNames.join('|');
  const params = new URLSearchParams({
    action: 'query',
    titles,
    prop: 'revisions',
    rvprop: 'content',
    rvslots: 'main',
    format: 'json',
  });
  const data = await fetchRetry(`${WIKI_API}?${params}`, { json: true });
  const result = new Map();
  if (!data.query?.pages) return result;
  for (const page of Object.values(data.query.pages)) {
    if (page.missing !== undefined) continue;
    const content = page.revisions?.[0]?.slots?.main?.['*'];
    if (!content) continue;
    result.set(page.title, parseWikitext(content, page.title));
  }
  return result;
}

async function fetchAllWikitext(pageNames) {
  console.log('[2/6] Wikitextを解析中...');
  const batches = chunk([...pageNames], BATCH_SIZE);
  const allData = new Map();
  for (let i = 0; i < batches.length; i++) {
    const batch = batches[i];
    process.stdout.write(`  → バッチ ${i + 1}/${batches.length} (${batch.length}ページ)\r`);
    const batchResult = await fetchWikitextBatch(batch);
    for (const [k, v] of batchResult) allData.set(k, v);
    // レート制限対策
    if (i < batches.length - 1) await sleep(500);
  }
  console.log(`\n  → ${allData.size} ページのwikitext取得完了`);
  return allData; // Map<pageName, {japanese, translation, image}>
}

// ---------- Step 3: GSheet 楽曲データ取得 ----------

async function fetchGSheetSongs() {
  console.log('[3/6] Google Spreadsheetから楽曲データを取得中...');
  const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:json&gid=${SONGS_GID}&tq=${encodeURIComponent('SELECT A,D')}`;
  const res = await fetchRetry(url);
  const text = await res.text();
  // JSONP ラッパーを除去
  const jsonStr = text.replace(/^[^(]+\(/, '').replace(/\);?\s*$/, '');
  const data = JSON.parse(jsonStr);
  const songs = [];
  for (const row of data.table.rows) {
    const id = row.c?.[0]?.v;
    const name = row.c?.[1]?.v;
    if (id !== null && id !== undefined && name !== null && name !== undefined) {
      songs.push({ id: Math.round(id), name });
    }
  }
  console.log(`  → ${songs.length} 楽曲`);
  return songs; // [{id, name}]
}

// ---------- Step 4: 名前マッピング構築 ----------

function buildMapping(gsheetSongs, wikiData, _wikiPages) {
  console.log('[4/6] マッピングを構築中...');

  // Wiki側: japanese/display_title/translation → pageName のインデックス
  const jpIndex = new Map();    // japanese → pageName
  const titleIndex = new Map(); // display_title (pageName) → pageName
  const transIndex = new Map(); // translation → pageName

  for (const [pageName, info] of wikiData) {
    if (info.japanese) jpIndex.set(info.japanese, pageName);
    titleIndex.set(pageName, pageName);
    if (info.translation) transIndex.set(info.translation, pageName);
  }

  const mapped = [];     // [{id, pageName, image, matchType}]
  const unmapped = [];   // [{id, name}]

  for (const song of gsheetSongs) {
    const name = song.name;
    let pageName = null;
    let matchType = '';

    // 0. 手動オーバーライド
    if (MANUAL_OVERRIDES[name]) {
      const override = MANUAL_OVERRIDES[name];
      if (titleIndex.has(override)) {
        pageName = override;
        matchType = 'override';
      }
    }
    // 1. Japanese フィールドとの完全一致
    if (!pageName && jpIndex.has(name)) {
      pageName = jpIndex.get(name);
      matchType = 'japanese';
    }
    // 2. display_title (ページ名) との完全一致
    if (!pageName && titleIndex.has(name)) {
      pageName = titleIndex.get(name);
      matchType = 'title';
    }
    // 3. Translation フィールドとの完全一致
    if (!pageName && transIndex.has(name)) {
      pageName = transIndex.get(name);
      matchType = 'translation';
    }
    // 4. 大文字小文字無視でのマッチ
    if (!pageName) {
      const lower = name.toLowerCase();
      for (const [key, val] of titleIndex) {
        if (key.toLowerCase() === lower) {
          pageName = val;
          matchType = 'title-ci';
          break;
        }
      }
      if (!pageName) {
        for (const [key, val] of transIndex) {
          if (key && key.toLowerCase() === lower) {
            pageName = val;
            matchType = 'translation-ci';
            break;
          }
        }
      }
    }

    if (pageName) {
      const info = wikiData.get(pageName);
      const imageCandidates = info?.imageCandidates?.length ? info.imageCandidates : [`${pageName}.png`];
      mapped.push({ id: song.id, name: song.name, pageName, imageCandidates, matchType });
    } else {
      unmapped.push(song);
    }
  }

  console.log(`  → マッチ成功: ${mapped.length}, 未マッチ: ${unmapped.length}`);
  if (unmapped.length > 0) {
    console.log('  ⚠ 未マッチ楽曲:');
    for (const s of unmapped) {
      console.log(`    ID=${s.id}: ${s.name}`);
    }
  }

  return { mapped, unmapped };
}

// ---------- Step 5: 画像URL取得 (Imageinfo API) ----------

async function fetchImageUrls(imageFilenames) {
  console.log('[5/6] 画像URLを取得中...');
  const uniqueImages = [...new Set(imageFilenames)];
  const fileTitles = uniqueImages.map((f) => `File:${f}`);
  const batches = chunk(fileTitles, BATCH_SIZE);
  const urlMap = new Map(); // imageFilename (元の名前) → url

  for (let i = 0; i < batches.length; i++) {
    const batch = batches[i];
    process.stdout.write(`  → バッチ ${i + 1}/${batches.length}\r`);
    const params = new URLSearchParams({
      action: 'query',
      titles: batch.join('|'),
      prop: 'imageinfo',
      iiprop: 'url',
      format: 'json',
    });
    const data = await fetchRetry(`${WIKI_API}?${params}`, { json: true });

    // MediaWiki の正規化マッピング (元の名前 → 正規化名) を構築
    const normalizedMap = new Map();
    if (data.query?.normalized) {
      for (const n of data.query.normalized) {
        normalizedMap.set(n.to, n.from);
      }
    }

    if (data.query?.pages) {
      for (const page of Object.values(data.query.pages)) {
        // InstantCommons 経由の Wikimedia Commons 無関係画像を除外し、Wiki ローカル画像のみ採用
        if (page.imagerepository !== 'local') continue;
        if (page.imageinfo?.[0]?.url) {
          const normalizedTitle = page.title; // "File:Compass.png"
          // 正規化前の元の名前があればそれを使う
          const originalTitle = normalizedMap.get(normalizedTitle) || normalizedTitle;
          const normalizedFilename = normalizedTitle.replace(/^File:/, '');
          const originalFilename = originalTitle.replace(/^File:/, '');
          // 両方のキーで登録 (元のファイル名でも正規化後でも引けるように)
          urlMap.set(originalFilename, page.imageinfo[0].url);
          urlMap.set(normalizedFilename, page.imageinfo[0].url);
        }
      }
    }
    if (i < batches.length - 1) await sleep(500);
  }

  console.log(`\n  → ${urlMap.size} 画像URLエントリ`);
  return urlMap;
}

// ---------- Step 6: 画像ダウンロード ----------

async function downloadImages(mapped, urlMap) {
  console.log('[6/6] 画像をダウンロード中...');
  await mkdir(OUTPUT_DIR, { recursive: true });

  let downloaded = 0;
  let skipped = 0;
  let failed = 0;

  // 同じ画像を複数IDで共有する場合の重複ダウンロード回避
  const downloadedImages = new Map(); // image → Buffer

  const tasks = mapped.map((entry) => async () => {
    // Wiki 画像 (PNG/JPG 等) は lossy WebP q85 で保存する。
    const outPath = join(OUTPUT_DIR, `${entry.id}.webp`);

    // 既存ファイルがあればスキップ
    if (existsSync(outPath)) {
      skipped++;
      return;
    }

    let resolvedImage = null;
    let url = null;
    for (const cand of entry.imageCandidates) {
      const candidateUrl = urlMap.get(cand);
      if (candidateUrl) {
        resolvedImage = cand;
        url = candidateUrl;
        break;
      }
    }
    if (!url) {
      console.log(`  ✗ URL不明: ID=${entry.id} (${entry.imageCandidates.join(', ')})`);
      failed++;
      return;
    }

    try {
      let buffer;
      if (downloadedImages.has(resolvedImage)) {
        buffer = downloadedImages.get(resolvedImage);
      } else {
        const res = await fetchRetry(url);
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.startsWith('image/')) {
          console.log(`  ✗ 非画像: ID=${entry.id} (${contentType})`);
          failed++;
          return;
        }
        buffer = Buffer.from(await res.arrayBuffer());
        downloadedImages.set(resolvedImage, buffer);
      }
      const webp = await sharp(buffer)
        .resize({ width: 300, height: 300, fit: 'cover', withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer();
      await writeFile(outPath, webp);
      downloaded++;
      if (downloaded % 10 === 0) {
        process.stdout.write(`  → ${downloaded} ダウンロード済み\r`);
      }
    } catch (e) {
      console.log(`  ✗ エラー: ID=${entry.id} - ${e.message}`);
      failed++;
    }
  });

  await runPool(tasks, CONCURRENCY, (task) => task());
  console.log(`\n  → 完了: ダウンロード=${downloaded}, スキップ=${skipped}, 失敗=${failed}`);
}

// ---------- メイン ----------

async function main() {
  console.log('=== IDOLiSH7 楽曲画像クローラー ===\n');

  const wikiPages = await fetchWikiSongPages();
  const wikiData = await fetchAllWikitext([...wikiPages.keys()]);
  const gsheetSongs = await fetchGSheetSongs();
  const { mapped } = buildMapping(gsheetSongs, wikiData, wikiPages);

  if (mapped.length === 0) {
    console.log('\nマッチする楽曲がありません。終了します。');
    return;
  }

  const imageFilenames = [...new Set(mapped.flatMap((m) => m.imageCandidates))];
  const urlMap = await fetchImageUrls(imageFilenames);
  await downloadImages(mapped, urlMap);

  console.log('\n=== 完了 ===');
}

try {
  await main();
} catch (e) {
  console.error('致命的エラー:', e);
  process.exit(1);
}
