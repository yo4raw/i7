// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '../../../src/lib/storage';
import {
  buildActiveRows,
  buildCatalogMap,
  catalogSongImageUrl,
  countTotalSelected,
  createDefaultState,
  filterCatalogSongs,
  formatDownloadBasename,
  formatSheetHeading,
  isFavSongGroup,
  loadFavSongsState,
  normalizeFavSongsState,
  pickSongInSlot,
  saveFavSongsState,
  setSlotComment,
  swapSlots,
  toggleGroupEnabled,
} from '../../../src/lib/favSongs/state';
import {
  DEFAULT_ENABLED_GROUPS,
  FAV_SONG_GROUPS,
  MAX_COMMENT_LENGTH,
  MAX_CREATOR_NAME_LENGTH,
  type CatalogSong,
} from '../../../src/lib/favSongs/types';

const SAMPLE_CATALOG: CatalogSong[] = [
  { id: '1', songId: 1, title: 'MONSTER GENERATiON', group: 'IDOLiSH7', artist: 'IDOLiSH7', image: '1.webp' },
  { id: '2', songId: 2, title: 'RESTART POiNTER', group: 'IDOLiSH7', artist: 'IDOLiSH7', image: '2.webp' },
  { id: '3', songId: 3, title: 'Sakura Message', group: 'IDOLiSH7', artist: 'IDOLiSH7', image: '3.webp' },
  { id: '10', songId: 10, title: 'SECRET NIGHT', group: 'TRIGGER', artist: 'TRIGGER', image: '10.webp' },
  { id: 'w-rain', title: '雨', group: 'MEZZO"', artist: 'MEZZO"', members: ['四葉環', '逢坂壮五'], image: 'w-rain.webp' },
  { id: 'w-100', title: '100%ハピネス', group: 'ソロ', artist: '百', members: ['百'], image: 'w-100.webp' },
  { id: 'w-fly', title: 'Fly away!', group: 'その他', artist: '和泉一織・七瀬陸', members: ['和泉一織', '七瀬陸'], image: 'w-fly.webp' },
];

beforeEach(() => {
  localStorage.clear();
});

describe('STORAGE_KEYS.FAV_SONGS_STATE', () => {
  it('FooterTools のバックアップ対象キーに登録されている', () => {
    expect(STORAGE_KEYS.FAV_SONGS_STATE).toBe('i7_fav_songs_state');
  });
});

describe('createDefaultState / normalizeFavSongsState', () => {
  it('初期状態は主要5枠がON・順位なし・全スロット空', () => {
    const s = createDefaultState();
    expect(s.enabledGroups).toEqual([...DEFAULT_ENABLED_GROUPS]);
    expect(s.ranked).toBe(false);
    expect(s.creatorName).toBe('');
    for (const g of FAV_SONG_GROUPS) {
      expect(s.slotsByGroup[g]).toHaveLength(3);
      expect(s.slotsByGroup[g].every((slot) => slot.songId === null && slot.comment === '')).toBe(true);
    }
  });

  it('null や非オブジェクトからは初期状態を返す', () => {
    expect(normalizeFavSongsState(null)).toEqual(createDefaultState());
    expect(normalizeFavSongsState('invalid')).toEqual(createDefaultState());
  });

  it('不正なグループ名を除外して定義順に並べ、文字数上限と枠内重複を正規化する', () => {
    const longName = 'あ'.repeat(30);
    const longComment = 'い'.repeat(50);
    const normalized = normalizeFavSongsState({
      creatorName: longName,
      ranked: 1,
      enabledGroups: ['その他', 'UNKNOWN', 'IDOLiSH7'],
      slotsByGroup: {
        IDOLiSH7: [
          { songId: '1', comment: longComment },
          { songId: '1', comment: '重複' },
          { songId: 999, comment: null },
        ],
      },
    });
    expect(normalized.creatorName).toHaveLength(MAX_CREATOR_NAME_LENGTH);
    expect(normalized.ranked).toBe(true);
    expect(normalized.enabledGroups).toEqual(['IDOLiSH7', 'その他']);
    expect(normalized.slotsByGroup.IDOLiSH7[0].songId).toBe('1');
    expect(normalized.slotsByGroup.IDOLiSH7[0].comment).toHaveLength(MAX_COMMENT_LENGTH);
    // 重複した 2 枠目は null に正規化される
    expect(normalized.slotsByGroup.IDOLiSH7[1].songId).toBeNull();
    expect(normalized.slotsByGroup.IDOLiSH7[2].songId).toBeNull();
  });

  it('enabledGroups が配列でない場合は既定の5枠にフォールバックし、slotsByGroup が欠損でも補完する', () => {
    const normalized = normalizeFavSongsState({ enabledGroups: 'bad', slotsByGroup: null });
    expect(normalized.enabledGroups).toEqual([...DEFAULT_ENABLED_GROUPS]);
    expect(normalized.slotsByGroup.TRIGGER).toHaveLength(3);
  });

  it('isFavSongGroup が正しく判定する', () => {
    expect(isFavSongGroup('IDOLiSH7')).toBe(true);
    expect(isFavSongGroup('その他')).toBe(true);
    expect(isFavSongGroup('NOPE')).toBe(false);
    expect(isFavSongGroup(123)).toBe(false);
  });
});

describe('localStorage 保存・読込', () => {
  it('未保存時は初期状態を返し、保存後は復元できる', () => {
    expect(loadFavSongsState()).toEqual(createDefaultState());
    let s = createDefaultState();
    s = { ...s, creatorName: 'つむぎ', ranked: true };
    s = pickSongInSlot(s, 'IDOLiSH7', 0, '1');
    saveFavSongsState(s);
    const loaded = loadFavSongsState();
    expect(loaded.creatorName).toBe('つむぎ');
    expect(loaded.ranked).toBe(true);
    expect(loaded.slotsByGroup.IDOLiSH7[0].songId).toBe('1');
  });
});

describe('状態更新ヘルパー', () => {
  it('toggleGroupEnabled はトグル後も FAV_SONG_GROUPS の定義順を保つ', () => {
    let s = createDefaultState();
    s = toggleGroupEnabled(s, 'その他');
    expect(s.enabledGroups).toContain('その他');
    expect(s.enabledGroups.at(-1)).toBe('その他');
    s = toggleGroupEnabled(s, 'IDOLiSH7');
    expect(s.enabledGroups).not.toContain('IDOLiSH7');
  });

  it('pickSongInSlot は同一枠内の重複選択を拒否し、クリア時はコメントも消す', () => {
    let s = createDefaultState();
    s = pickSongInSlot(s, 'IDOLiSH7', 0, '1');
    s = setSlotComment(s, 'IDOLiSH7', 0, '最高');
    // 別スロットへの同曲セットは無視される
    const dup = pickSongInSlot(s, 'IDOLiSH7', 1, '1');
    expect(dup).toBe(s);
    // 範囲外インデックスは無視される
    expect(pickSongInSlot(s, 'IDOLiSH7', -1, '2')).toBe(s);
    expect(pickSongInSlot(s, 'IDOLiSH7', 3, '2')).toBe(s);
    // 同スロット自身の再選択はそのまま通る
    const same = pickSongInSlot(s, 'IDOLiSH7', 0, '1');
    expect(same.slotsByGroup.IDOLiSH7[0].comment).toBe('最高');
    // クリア時はコメントもリセット
    const cleared = pickSongInSlot(s, 'IDOLiSH7', 0, null);
    expect(cleared.slotsByGroup.IDOLiSH7[0]).toEqual({ songId: null, comment: '' });
  });

  it('setSlotComment は文字数を上限で切り詰め、範囲外は無視する', () => {
    let s = createDefaultState();
    expect(setSlotComment(s, 'TRIGGER', 5, 'abc')).toBe(s);
    s = setSlotComment(s, 'TRIGGER', 1, 'あ'.repeat(100));
    expect(s.slotsByGroup.TRIGGER[1].comment).toHaveLength(MAX_COMMENT_LENGTH);
  });

  it('swapSlots はスロットの曲とコメントを入れ替え、不正指定は無視する', () => {
    let s = createDefaultState();
    s = pickSongInSlot(s, 'IDOLiSH7', 0, '1');
    s = setSlotComment(s, 'IDOLiSH7', 0, '1曲目');
    s = pickSongInSlot(s, 'IDOLiSH7', 1, '2');
    s = setSlotComment(s, 'IDOLiSH7', 1, '2曲目');

    expect(swapSlots(s, 'IDOLiSH7', 0, 0)).toBe(s);
    expect(swapSlots(s, 'IDOLiSH7', -1, 1)).toBe(s);
    expect(swapSlots(s, 'IDOLiSH7', 0, 3)).toBe(s);

    const swapped = swapSlots(s, 'IDOLiSH7', 0, 1);
    expect(swapped.slotsByGroup.IDOLiSH7[0]).toEqual({ songId: '2', comment: '2曲目' });
    expect(swapped.slotsByGroup.IDOLiSH7[1]).toEqual({ songId: '1', comment: '1曲目' });
  });
});

describe('buildActiveRows / countTotalSelected / フィルタ・フォーマット', () => {
  const map = buildCatalogMap(SAMPLE_CATALOG);

  it('ONかつ1曲以上選ばれている枠のみ返し、0曲枠・OFF枠・カタログ未存在IDは除外する', () => {
    let s = createDefaultState();
    s = toggleGroupEnabled(s, 'ソロ');
    s = pickSongInSlot(s, 'IDOLiSH7', 0, '1');
    s = setSlotComment(s, 'IDOLiSH7', 0, '  コメント前後空白  ');
    s = pickSongInSlot(s, 'IDOLiSH7', 2, 'deleted-id');
    s = pickSongInSlot(s, 'ソロ', 0, 'w-100');
    // その他は OFF のまま選曲しておく → OFF なので出ない
    s = pickSongInSlot(s, 'その他', 0, 'w-fly');

    const rows = buildActiveRows(s, map);
    expect(rows.map((r) => r.group)).toEqual(['IDOLiSH7', 'ソロ']);
    expect(rows[0].showArtist).toBe(false);
    expect(rows[0].spineMembers).toHaveLength(7);
    expect(rows[0].slots[0].comment).toBe('コメント前後空白');
    expect(rows[0].slots[1].song).toBeNull();
    expect(rows[0].slots[2].song).toBeNull();

    expect(rows[1].showArtist).toBe(true);
    expect(rows[1].spineMembers).toHaveLength(0);
    expect(countTotalSelected(s, map)).toBe(2);
  });

  it('見出し・ファイル名・画像URL・楽曲検索が正しく動作する', () => {
    expect(formatSheetHeading('')).toBe('アイナナ 好きな曲3選');
    expect(formatSheetHeading('  紡  ')).toBe('紡の好きな曲3選');
    expect(formatDownloadBasename('')).toBe('i7-fav-songs');
    expect(formatDownloadBasename('紡 / マネ')).toBe('i7-fav-songs-紡_マネ');
    expect(catalogSongImageUrl('w-rain.webp')).toBe('/assets/songs/w-rain.webp');

    expect(filterCatalogSongs(SAMPLE_CATALOG, 'IDOLiSH7', '')).toHaveLength(3);
    expect(filterCatalogSongs(SAMPLE_CATALOG, 'IDOLiSH7', 'restart')).toHaveLength(1);
    expect(filterCatalogSongs(SAMPLE_CATALOG, 'その他', '一織')).toHaveLength(1);
  });
});
