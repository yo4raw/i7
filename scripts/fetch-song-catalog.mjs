#!/usr/bin/env node
/**
 * IDOLiSH7 Wiki (idolish7.miraheze.org) の全楽曲情報と Google Spreadsheet の既存楽曲マスターを統合し、
 * 「好きな曲3選」用の全楽曲カタログ (`src/data/song-catalog.json`) と不足ジャケット画像 (`public/assets/songs/w-*.webp`) を生成する。
 *
 * 実行:
 *   npm run fetch-song-catalog                        # オンライン取得 + カタログ・WebP 生成
 *   node scripts/fetch-song-catalog.mjs --from-cache  # tmp/ キャッシュからオフラインで再分類・再生成
 */

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import sharp from 'sharp';
import { fetchRetry, runPool } from './lib/util.mjs';

const ROOT_DIR = join(import.meta.dirname, '..');
const WIKI_API = 'https://idolish7.miraheze.org/w/api.php';
const SPREADSHEET_ID = '1UxM2ekw7KlTTbCfPFMa6ihywrUMTryP5Zrv1DVEUKy4';
const SONGS_GID = 1083871743;

const SONGS_ASSET_DIR = join(ROOT_DIR, 'public', 'assets', 'songs');
const CATALOG_OUT_PATH = join(ROOT_DIR, 'src', 'data', 'song-catalog.json');
const CACHE_DIR = join(ROOT_DIR, 'tmp', 'song-catalog-cache');
const CACHE_JSON_PATH = join(CACHE_DIR, 'raw.json');
const CACHE_IMG_DIR = join(CACHE_DIR, 'images');

const BATCH_SIZE = 50;
const CONCURRENCY = 5;

/** GSheet song_name -> Wiki pageName の手動オーバーライド（表記ゆれ・誤字吸収） */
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

/** Wiki 上でグループ名義になっているグループ内ペア曲やバージョン表記の手動補正 */
const PAGE_ARTIST_OVERRIDES = {
  Ache: { group: 'その他', artist: '亥清悠・棗巳波', members: ['亥清悠', '棗巳波'] },
  'Unbalance Shadow': { group: 'その他', artist: '亥清悠・棗巳波', members: ['亥清悠', '棗巳波'] },
  'Drift driving': { group: 'その他', artist: '狗丸トウマ・御堂虎於', members: ['狗丸トウマ', '御堂虎於'] },
  'STRONGER & STRONGER': { group: 'その他', artist: '狗丸トウマ・御堂虎於', members: ['狗丸トウマ', '御堂虎於'] },
};

/** Wiki 上のユニット名義 -> 日本語表記・歌唱メンバー */
const UNIT_OVERRIDES = [
  { pattern: /\bFly away\b/i, group: 'その他', artist: '和泉一織・七瀬陸', members: ['和泉一織', '七瀬陸'] },
  { pattern: /\bPythagoras Trio\b/i, group: 'その他', artist: '二階堂大和・和泉三月・六弥ナギ', members: ['二階堂大和', '和泉三月', '六弥ナギ'] },
  { pattern: /\bMATSURI\b/i, group: 'その他', artist: 'MATSURI（大和・三月・ナギ・楽）', members: ['二階堂大和', '和泉三月', '六弥ナギ', '八乙女楽'] },
  { pattern: /LOVE&GAME/i, group: 'その他', artist: 'LOVE&GAME（環・壮五・龍之介）', members: ['四葉環', '逢坂壮五', '十龍之介'] },
  { pattern: /\bFurefure\b/i, group: 'その他', artist: 'フレフレ！（一織・陸・天）', members: ['和泉一織', '七瀬陸', '九条天'] },
  { pattern: /\bChameleon Chill\b/i, group: 'その他', artist: 'Chameleon Chill（大和・千・巳波）', members: ['二階堂大和', '千', '棗巳波'] },
  { pattern: /\bGREEN BUBBLE\b/i, group: 'その他', artist: 'GREEN BUBBLE（三月・百・トウマ）', members: ['和泉三月', '百', '狗丸トウマ'] },
  { pattern: /\bTEA take\b/i, group: 'その他', artist: 'TEA take（ナギ・楽・虎於）', members: ['六弥ナギ', '八乙女楽', '御堂虎於'] },
  { pattern: /PLAY GAME!!/i, group: 'その他', artist: 'PLAY GAME!!（環・龍之介・悠）', members: ['四葉環', '十龍之介', '亥清悠'] },
  { pattern: /\bCocona\b/i, group: 'その他', artist: 'ここな', members: [] },
  { pattern: /\bYuki Tanaka\b/i, group: 'その他', artist: '王様プリン', members: [] },
];

/** Wiki ページ名ごとの曲名サフィックス補正（原曲と同名になるカバー・合同 Ver. の区別用） */
const TITLE_OVERRIDES = {
  'NATSU☆Shiyouze! (IDOLiSH7 Version)': 'NATSU☆しようぜ！（IDOLiSH7）',
  'NATSU☆Shiyouze! (TRIGGER Version)': 'NATSU☆しようぜ！（TRIGGER）',
  'NATSU☆Shiyouze! (IDOLiSH7 feat. TRIGGER Version)': 'NATSU☆しようぜ！（IDOLiSH7 feat. TRIGGER）',
  'SECRET NIGHT (IDOLiSH7 Version)': 'SECRET NIGHT（IDOLiSH7 Ver.）',
  'Gekijo (TRIGGER & IDOLiSH7 Version)': '激情（TRIGGER & IDOLiSH7 Ver.）',
  'TOMORROW EViDENCE (IDOLiSH7 & TRIGGER & Re:vale & ŹOOĻ Version)': 'TOMORROW EViDENCE（4グループVer.）',
  'Welcome, Future World!!! (IDOLiSH7 & TRIGGER & Re:vale & ŹOOĻ Version)': 'Welcome, Future World!!!（4グループVer.）',
  'Wonderful Octave -IDOLiSH7 ver.-': 'Wonderful Octave（IDOLiSH7 Ver.）',
  'Wonderful Octave -TRIGGER ver.-': 'Wonderful Octave（TRIGGER Ver.）',
  'Wonderful Octave -Re:vale ver.-': 'Wonderful Octave（Re:vale Ver.）',
  'Wonderful Octave -ŹOOĻ ver.-': 'Wonderful Octave（ŹOOĻ Ver.）',
};

/** Wiki 上の英語キャラ名 -> 日本語キャラ名 */
const MEMBER_EN_TO_JA = [
  ['Iori Izumi', '和泉一織'],
  ['Yamato Nikaido', '二階堂大和'],
  ['Mitsuki Izumi', '和泉三月'],
  ['Tamaki Yotsuba', '四葉環'],
  ['Sogo Osaka', '逢坂壮五'],
  ['Sougo Osaka', '逢坂壮五'],
  ['Nagi Rokuya', '六弥ナギ'],
  ['Riku Nanase', '七瀬陸'],
  ['Gaku Yaotome', '八乙女楽'],
  ['Tenn Kujo', '九条天'],
  ['Ryunosuke Tsunashi', '十龍之介'],
  ['Momo', '百'],
  ['Yuki', '千'],
  ['Haruka Isumi', '亥清悠'],
  ['Toma Inumaru', '狗丸トウマ'],
  ['Touma Inumaru', '狗丸トウマ'],
  ['Minami Natsume', '棗巳波'],
  ['Torao Mido', '御堂虎於'],
  ['Banri Ogami', '大神万理'],
];

const GROUP_MEMBERS = {
  IDOLiSH7: ['和泉一織', '二階堂大和', '和泉三月', '四葉環', '逢坂壮五', '六弥ナギ', '七瀬陸'],
  TRIGGER: ['八乙女楽', '九条天', '十龍之介'],
  'Re:vale': ['百', '千'],
  ŹOOĻ: ['亥清悠', '狗丸トウマ', '棗巳波', '御堂虎於'],
  'MEZZO"': ['四葉環', '逢坂壮五'],
};

const GROUP_ORDER = ['IDOLiSH7', 'TRIGGER', 'Re:vale', 'ŹOOĻ', 'MEZZO"', 'ソロ', 'その他'];

function chunk(arr, size) {
  const chunks = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

function sha1Short(input) {
  return createHash('sha1').update(input).digest('hex').slice(0, 8);
}

function makeWikiSlug(pageName, usedSlugs) {
  const base = pageName
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
    .slice(0, 48);
  const clean = base || `song-${sha1Short(pageName)}`;
  let candidate = `w-${clean}`;
  if (usedSlugs.has(candidate)) {
    candidate = `w-${clean}-${sha1Short(pageName)}`;
  }
  usedSlugs.add(candidate);
  return candidate;
}

function stripWikiMarkup(raw) {
  if (!raw) return '';
  return raw
    .replaceAll(/<!--[\s\S]*?-->/g, '')
    .replaceAll(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replaceAll(/<ref[^/]*\/>/gi, '')
    .replaceAll(/<br\s*\/?>/gi, ' / ')
    .replaceAll(/<[^>]+>/g, '')
    .replaceAll(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, '$1')
    .replaceAll(/'''|''/g, '')
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll(/\s+/g, ' ')
    .trim();
}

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

function extractImageCandidates(infobox, pageName) {
  const candidates = [];
  const cleanComments = infobox.replaceAll(/<!--[\s\S]*?-->/g, '');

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

function parseSongWikitext(wikitext, pageName) {
  const infobox = extractSongsInfobox(wikitext);
  const cleanBox = infobox.replaceAll(/<!--[\s\S]*?-->/g, '');

  const getLine = (keys) => {
    for (const key of keys) {
      const re = new RegExp(`^\\s*\\|\\s*${key}[ \\t]*=[ \\t]*([^\\r\\n]*)$`, 'im');
      const m = cleanBox.match(re);
      if (m && m[1].trim()) {
        return m[1].trim();
      }
    }
    return null;
  };

  const japaneseRaw = getLine(['Japanese']);
  const englishRaw = getLine(['English', 'Title']);
  const translationRaw = getLine(['Translation']);
  const artistRaw = getLine(['Artist']);
  const lyricsRaw = getLine(['Lyrics']);

  return {
    hasInfobox: Boolean(infobox),
    japanese: japaneseRaw ? stripWikiMarkup(japaneseRaw) : null,
    english: englishRaw ? stripWikiMarkup(englishRaw) : null,
    translation: translationRaw ? stripWikiMarkup(translationRaw) : null,
    artistRaw,
    lyricsRaw: lyricsRaw ? stripWikiMarkup(lyricsRaw) : null,
    imageCandidates: extractImageCandidates(infobox, pageName),
  };
}

async function fetchWikiSongPages() {
  console.log('[1/5] Wiki楽曲一覧を取得中...');
  const params = new URLSearchParams({
    action: 'cargoquery',
    tables: 'Songs',
    fields: '_pageName=Page,display_title',
    limit: '500',
    format: 'json',
  });
  const data = await fetchRetry(`${WIKI_API}?${params}`, { json: true });
  const pages = {};
  for (const entry of data.cargoquery) {
    const page = entry.title.Page;
    if (!(page in pages)) {
      pages[page] = entry.title['display title'] || page;
    }
  }
  console.log(`  → ${Object.keys(pages).length} ユニーク楽曲ページ`);
  return pages;
}

async function fetchAllWikitext(pageNames) {
  console.log('[2/5] Wikitextを取得中...');
  const batches = chunk(pageNames, BATCH_SIZE);
  const wikitexts = {};
  for (let i = 0; i < batches.length; i++) {
    const batch = batches[i];
    process.stdout.write(`  → バッチ ${i + 1}/${batches.length} (${batch.length}ページ)\r`);
    const params = new URLSearchParams({
      action: 'query',
      titles: batch.join('|'),
      prop: 'revisions',
      rvprop: 'content',
      rvslots: 'main',
      format: 'json',
    });
    // oxlint-disable-next-line no-await-in-loop -- MediaWiki API レート制限対策のため直列バッチ取得
    const data = await fetchRetry(`${WIKI_API}?${params}`, { json: true });
    if (data.query?.pages) {
      for (const page of Object.values(data.query.pages)) {
        if (page.missing !== undefined) continue;
        const content = page.revisions?.[0]?.slots?.main?.['*'];
        if (content) wikitexts[page.title] = content;
      }
    }
    if (i < batches.length - 1) {
      // oxlint-disable-next-line no-await-in-loop -- バッチ間インターバル
      await sleep(400);
    }
  }
  console.log(`\n  → ${Object.keys(wikitexts).length} ページのwikitext取得完了`);
  return wikitexts;
}

async function fetchGSheetSongs() {
  console.log('[3/5] Google Spreadsheetから既存楽曲マスターを取得中...');
  const tq = encodeURIComponent('SELECT A,B,C,D,F');
  const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:json&gid=${SONGS_GID}&tq=${tq}`;
  const res = await fetchRetry(url);
  const text = await res.text();
  const jsonStr = text.replace(/^[^(]+\(/, '').replace(/\);?\s*$/, '');
  const data = JSON.parse(jsonStr);
  const songs = [];
  for (const row of data.table.rows) {
    const id = row.c?.[0]?.v;
    const category = row.c?.[1]?.v ?? null;
    const artist = row.c?.[2]?.v ?? null;
    const name = row.c?.[3]?.v ?? null;
    const difficulty = row.c?.[4]?.v ?? null;
    if (id !== null && id !== undefined && name) {
      songs.push({
        id: Math.round(Number(id)),
        category: category ? String(category).trim() : null,
        artist: artist ? String(artist).trim() : null,
        name: String(name).trim(),
        difficulty: difficulty ? String(difficulty).trim() : null,
      });
    }
  }
  console.log(`  → ${songs.length} 行`);
  return songs;
}

async function fetchImageUrls(filenames) {
  console.log('[4/5] 画像URLを取得中...');
  const unique = [...new Set(filenames)];
  const batches = chunk(unique.map((f) => `File:${f}`), BATCH_SIZE);
  const urlMap = {};
  for (let i = 0; i < batches.length; i++) {
    process.stdout.write(`  → バッチ ${i + 1}/${batches.length}\r`);
    const params = new URLSearchParams({
      action: 'query',
      titles: batches[i].join('|'),
      prop: 'imageinfo',
      iiprop: 'url',
      format: 'json',
    });
    // oxlint-disable-next-line no-await-in-loop -- MediaWiki API レート制限対策のため直列バッチ取得
    const data = await fetchRetry(`${WIKI_API}?${params}`, { json: true });
    const normalizedMap = new Map();
    if (data.query?.normalized) {
      for (const n of data.query.normalized) normalizedMap.set(n.to, n.from);
    }
    if (data.query?.pages) {
      for (const page of Object.values(data.query.pages)) {
        // InstantCommons 経由の Wikimedia Commons 無関係画像を除外し、Wiki ローカル画像のみ採用
        if (page.imagerepository !== 'local') continue;
        const url = page.imageinfo?.[0]?.url;
        if (!url) continue;
        const normTitle = page.title;
        const origTitle = normalizedMap.get(normTitle) || normTitle;
        urlMap[origTitle.replace(/^File:/, '')] = url;
        urlMap[normTitle.replace(/^File:/, '')] = url;
      }
    }
    if (i < batches.length - 1) {
      // oxlint-disable-next-line no-await-in-loop -- バッチ間インターバル
      await sleep(400);
    }
  }
  console.log(`\n  → ${Object.keys(urlMap).length} 画像URL解決`);
  return urlMap;
}

/**
 * 細かな派生（リミックス・アルバムエディット・リアレンジ・Wonderful Octave 個人 Ver. 等）を除外判定する
 */
function shouldExcludeVariant(pageName, info) {
  if (pageName.startsWith('Sandbox:') || pageName.startsWith('Template:')) return true;
  if (!info.hasInfobox) return true;
  // 歌唱者または作詞が存在しないページはすべてインスト・Overture・幕間 BGM
  if (!info.artistRaw || !info.lyricsRaw) return true;

  const p = pageName.toLowerCase();

  // リミックス・リアレンジ・アルバムエディション等の細かな派生
  if (
    /remix|re:mix|extended mix|album edition|symphonic edition|glorious arrangement|re:act|boost off beat|badass style|swing notes style|eternal ver|pull the trigger|re[-:]dialed|solo ver\./i.test(
      pageName,
    )
  ) {
    return true;
  }

  // Wonderful Octave は 16 人個別 Ver. ではなくグループ Ver.（および原曲）に集約
  if (p.startsWith('wonderful octave')) {
    const isGroupVer =
      /idolish7|trigger|re:vale|zool|źooļ/i.test(pageName) || p === 'wonderful octave';
    if (!isGroupVer) return true;
  }

  // STARDOM GENIUS の各グループソロパート Ver. は 4 グループ原曲に集約
  if (p.startsWith('stardom genius') && p !== 'stardom genius') {
    return true;
  }

  return false;
}

function analyzeArtistAndGroup(artistRaw, pageName, gsheetMatch) {
  if (PAGE_ARTIST_OVERRIDES[pageName]) {
    return PAGE_ARTIST_OVERRIDES[pageName];
  }

  const raw = artistRaw || '';

  for (const u of UNIT_OVERRIDES) {
    if (u.pattern.test(raw)) {
      return { group: u.group, artist: u.artist, members: u.members };
    }
  }

  const members = [];
  for (const [en, ja] of MEMBER_EN_TO_JA) {
    const re = new RegExp(`\\b${en.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (re.test(raw) && !members.includes(ja)) {
      members.push(ja);
    }
  }

  const hasI7 = /\bidolish7\b/i.test(raw);
  const hasTrigger = /\btrigger\b/i.test(raw);
  const hasRevale = /re:vale/i.test(raw);
  const hasZool = /źooļ|zool/i.test(raw);
  const hasMezzo = /mezzo/i.test(raw);
  const hasCollabExternal = /jupiter/i.test(raw);

  const groupFlags = [hasI7, hasTrigger, hasRevale, hasZool, hasMezzo].filter(Boolean).length;

  if (groupFlags >= 2 || hasCollabExternal) {
    const names = [];
    if (hasI7) names.push('IDOLiSH7');
    if (hasTrigger) names.push('TRIGGER');
    if (hasRevale) names.push('Re:vale');
    if (hasZool) names.push('ŹOOĻ');
    if (hasMezzo) names.push('MEZZO"');
    if (hasCollabExternal) names.push('Jupiter');
    return {
      group: 'その他',
      artist: names.join(' & '),
      members: [],
    };
  }

  if (hasMezzo && members.length === 0) {
    return { group: 'MEZZO"', artist: 'MEZZO"', members: GROUP_MEMBERS['MEZZO"'] };
  }
  if (hasI7 && members.length === 0) {
    return { group: 'IDOLiSH7', artist: 'IDOLiSH7', members: [] };
  }
  if (hasTrigger && members.length === 0) {
    return { group: 'TRIGGER', artist: 'TRIGGER', members: [] };
  }
  if (hasRevale && members.length === 0) {
    return { group: 'Re:vale', artist: 'Re:vale', members: [] };
  }
  if (hasZool && members.length === 0) {
    return { group: 'ŹOOĻ', artist: 'ŹOOĻ', members: [] };
  }

  if (members.length > 0) {
    const sameSet = (target) =>
      members.length === target.length && target.every((m) => members.includes(m));

    if (sameSet(GROUP_MEMBERS.IDOLiSH7)) {
      return { group: 'IDOLiSH7', artist: 'IDOLiSH7', members: [] };
    }
    if (sameSet(GROUP_MEMBERS.TRIGGER)) {
      return { group: 'TRIGGER', artist: 'TRIGGER', members: [] };
    }
    if (sameSet(GROUP_MEMBERS['Re:vale'])) {
      // Re:vale は 2 人組のため、百・千の個人名義デュエット曲（Get in the groove 等）もその他か Re:vale か確認:
      // 個人名義で書かれている場合はユニット・デュエット扱いのため「その他」へ入れる
      return { group: 'その他', artist: members.join('・'), members };
    }
    if (sameSet(GROUP_MEMBERS.ŹOOĻ)) {
      return { group: 'ŹOOĻ', artist: 'ŹOOĻ', members: [] };
    }
    if (sameSet(GROUP_MEMBERS['MEZZO"'])) {
      return { group: 'MEZZO"', artist: 'MEZZO"', members: GROUP_MEMBERS['MEZZO"'] };
    }
    if (members.length === 1) {
      return { group: 'ソロ', artist: members[0], members };
    }
    return {
      group: 'その他',
      artist: members.join('・'),
      members,
    };
  }

  if (gsheetMatch?.category) {
    const mainGroups = ['IDOLiSH7', 'TRIGGER', 'Re:vale', 'ŹOOĻ', 'MEZZO"'];
    if (
      mainGroups.includes(gsheetMatch.category)
      && gsheetMatch.artist
      && gsheetMatch.artist !== gsheetMatch.category
    ) {
      return { group: 'その他', artist: gsheetMatch.artist, members: [] };
    }
    return {
      group: GROUP_ORDER.includes(gsheetMatch.category) ? gsheetMatch.category : 'その他',
      artist: gsheetMatch.artist || gsheetMatch.category,
      members: [],
    };
  }

  return { group: 'その他', artist: stripWikiMarkup(raw) || pageName, members: [] };
}

function matchGSheetToWiki(gsheetSongs, parsedWiki) {
  const jpIndex = new Map();
  const titleIndex = new Map();
  const transIndex = new Map();

  for (const [pageName, info] of Object.entries(parsedWiki)) {
    if (info.japanese && !jpIndex.has(info.japanese)) jpIndex.set(info.japanese, pageName);
    titleIndex.set(pageName, pageName);
    if (info.english && !titleIndex.has(info.english)) titleIndex.set(info.english, pageName);
    if (info.translation && !transIndex.has(info.translation)) transIndex.set(info.translation, pageName);
  }

  const pageToGSheet = new Map();
  const unmatchedGSheet = [];

  for (const s of gsheetSongs) {
    let pageName = null;
    if (MANUAL_OVERRIDES[s.name] && titleIndex.has(MANUAL_OVERRIDES[s.name])) {
      pageName = MANUAL_OVERRIDES[s.name];
    }
    if (!pageName && jpIndex.has(s.name)) pageName = jpIndex.get(s.name);
    if (!pageName && titleIndex.has(s.name)) pageName = titleIndex.get(s.name);
    if (!pageName && transIndex.has(s.name)) pageName = transIndex.get(s.name);
    if (!pageName) {
      const lower = s.name.toLowerCase();
      for (const [key, val] of titleIndex.entries()) {
        if (key.toLowerCase() === lower) {
          pageName = val;
          break;
        }
      }
    }
    if (pageName) {
      if (!pageToGSheet.has(pageName)) {
        pageToGSheet.set(pageName, s);
      }
    } else {
      unmatchedGSheet.push(s);
    }
  }

  return { pageToGSheet, unmatchedGSheet };
}

async function ensureCachedImageBuffer(imageUrl, offlineOnly = false) {
  await mkdir(CACHE_IMG_DIR, { recursive: true });
  const cacheKey = `${sha1Short(imageUrl)}-${encodeURIComponent(imageUrl.split('/').pop() || 'img').slice(0, 40)}`;
  const cachePath = join(CACHE_IMG_DIR, cacheKey);
  if (existsSync(cachePath)) {
    return readFile(cachePath);
  }
  if (offlineOnly) {
    throw new Error('ローカル画像キャッシュ未保存 (--from-cache)');
  }
  const res = await fetchRetry(imageUrl);
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.startsWith('image/')) {
    throw new Error(`非画像レスポンス: ${contentType}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(cachePath, buf);
  return buf;
}

async function main() {
  const fromCache = process.argv.includes('--from-cache');
  console.log(`=== IDOLiSH7 全楽曲カタログ生成 (${fromCache ? 'cache' : 'online'}) ===\n`);

  let rawData;
  if (fromCache) {
    if (!existsSync(CACHE_JSON_PATH)) {
      throw new Error(`キャッシュが存在しません: ${CACHE_JSON_PATH}`);
    }
    rawData = JSON.parse(await readFile(CACHE_JSON_PATH, 'utf8'));
  } else {
    const wikiPages = await fetchWikiSongPages();
    const wikitexts = await fetchAllWikitext(Object.keys(wikiPages));
    const gsheetSongs = await fetchGSheetSongs();

    const allCandidates = [];
    for (const [pageName, wt] of Object.entries(wikitexts)) {
      const infobox = extractSongsInfobox(wt);
      allCandidates.push(...extractImageCandidates(infobox, pageName));
    }
    const imageUrls = await fetchImageUrls(allCandidates);

    rawData = { wikiPages, wikitexts, gsheetSongs, imageUrls };
    await mkdir(CACHE_DIR, { recursive: true });
    await writeFile(CACHE_JSON_PATH, JSON.stringify(rawData, null, 2));
  }

  const { wikiPages, wikitexts, gsheetSongs, imageUrls } = rawData;

  const parsedWiki = {};
  for (const [pageName, wt] of Object.entries(wikitexts)) {
    parsedWiki[pageName] = parseSongWikitext(wt, pageName);
  }

  const { pageToGSheet, unmatchedGSheet } = matchGSheetToWiki(gsheetSongs, parsedWiki);
  if (unmatchedGSheet.length > 0) {
    console.log(`  ⚠ Wiki未一致のGSheet楽曲: ${unmatchedGSheet.length}件`);
    for (const u of unmatchedGSheet) console.log(`    ID=${u.id}: ${u.name} (${u.category} / ${u.artist})`);
  }

  await mkdir(SONGS_ASSET_DIR, { recursive: true });
  const usedSlugs = new Set();
  const entries = [];
  const downloadQueue = [];
  const skippedNoImage = [];
  const skippedVariant = [];

  for (const pageName of Object.keys(wikiPages).toSorted()) {
    const info = parsedWiki[pageName];
    if (!info) continue;

    if (shouldExcludeVariant(pageName, info)) {
      skippedVariant.push(pageName);
      continue;
    }

    const gsheet = pageToGSheet.get(pageName) ?? null;
    const title =
      TITLE_OVERRIDES[pageName]
      || info.japanese
      || info.english
      || wikiPages[pageName]
      || pageName;

    const { group, artist, members } = analyzeArtistAndGroup(info.artistRaw, pageName, gsheet);

    if (gsheet && existsSync(join(SONGS_ASSET_DIR, `${gsheet.id}.webp`))) {
      entries.push({
        id: String(gsheet.id),
        songId: gsheet.id,
        title,
        group,
        artist,
        ...(members.length > 0 ? { members } : {}),
        image: `${gsheet.id}.webp`,
      });
      continue;
    }

    let resolvedUrl = null;
    for (const cand of info.imageCandidates) {
      if (imageUrls[cand]) {
        resolvedUrl = imageUrls[cand];
        break;
      }
    }

    if (!resolvedUrl) {
      skippedNoImage.push({ pageName, title, artist });
      continue;
    }

    const slug = gsheet ? String(gsheet.id) : makeWikiSlug(pageName, usedSlugs);
    const imageFile = `${slug}.webp`;
    entries.push({
      id: slug,
      ...(gsheet ? { songId: gsheet.id } : {}),
      title,
      group,
      artist,
      ...(members.length > 0 ? { members } : {}),
      image: imageFile,
    });

    downloadQueue.push({ slug, imageFile, resolvedUrl, pageName });
  }

  const addedSongIds = new Set(entries.map((e) => e.songId).filter(Boolean));
  for (const s of unmatchedGSheet) {
    if (addedSongIds.has(s.id)) continue;
    if (!existsSync(join(SONGS_ASSET_DIR, `${s.id}.webp`))) continue;
    if (/remix/i.test(s.name)) continue;
    const { group, artist, members } = analyzeArtistAndGroup('', s.name, s);
    addedSongIds.add(s.id);
    entries.push({
      id: String(s.id),
      songId: s.id,
      title: s.name,
      group,
      artist,
      ...(members.length > 0 ? { members } : {}),
      image: `${s.id}.webp`,
    });
  }

  console.log(`[5/5] 新規ジャケット画像を処理中... (対象 ${downloadQueue.length} 件)`);
  let writtenImages = 0;
  let reusedImages = 0;
  const failedIds = new Set();

  await runPool(downloadQueue, CONCURRENCY, async (item) => {
    const outPath = join(SONGS_ASSET_DIR, item.imageFile);
    if (existsSync(outPath)) {
      reusedImages++;
      return;
    }
    try {
      const buf = await ensureCachedImageBuffer(item.resolvedUrl, fromCache);
      const webp = await sharp(buf)
        .resize({ width: 300, height: 300, fit: 'cover', withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer();
      await writeFile(outPath, webp);
      writtenImages++;
    } catch (e) {
      console.log(`  ✗ 画像取得失敗: ${item.pageName} (${e.message})`);
      failedIds.add(item.slug);
    }
  });

  const finalEntries = entries
    .filter((e) => !failedIds.has(e.id))
    .toSorted((a, b) => {
      const ga = GROUP_ORDER.indexOf(a.group);
      const gb = GROUP_ORDER.indexOf(b.group);
      if (ga !== gb) return ga - gb;
      return a.title.localeCompare(b.title, 'ja');
    });

  // 不要になった w-*.webp（除外対象に変更された派生曲の画像等）を掃除する
  const activeWikiFiles = new Set(
    finalEntries.map((e) => e.image).filter((f) => f.startsWith('w-')),
  );
  let cleanedImages = 0;
  for (const file of await readdir(SONGS_ASSET_DIR)) {
    if (file.startsWith('w-') && file.endsWith('.webp') && !activeWikiFiles.has(file)) {
      // oxlint-disable-next-line no-await-in-loop -- ローカルファイル数件の掃除のみ
      await unlink(join(SONGS_ASSET_DIR, file));
      cleanedImages++;
    }
  }

  await mkdir(join(ROOT_DIR, 'src', 'data'), { recursive: true });
  await writeFile(CATALOG_OUT_PATH, `${JSON.stringify(finalEntries, null, 2)}\n`);

  const byGroup = {};
  for (const e of finalEntries) {
    byGroup[e.group] = (byGroup[e.group] || 0) + 1;
  }
  console.log(`\n=== 完了: 合計 ${finalEntries.length} 曲 ===`);
  console.log('  グループ内訳:', byGroup);
  console.log(
    `  画像: 新規生成=${writtenImages}, 既存再利用=${reusedImages}, 掃除=${cleanedImages}, 失敗=${failedIds.size}`,
  );
  console.log(`  除外(インスト・派生)=${skippedVariant.length}, 画像なしスキップ=${skippedNoImage.length}`);
  if (skippedNoImage.length > 0) {
    for (const s of skippedNoImage) {
      console.log(`    [画像なし] ${s.pageName} (${s.title}) / ${s.artist}`);
    }
  }
}

try {
  await main();
} catch (e) {
  console.error('致命的エラー:', e);
  process.exit(1);
}
