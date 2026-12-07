import { SONG_IMAGE_BASE_URL } from '../constants';
import { STORAGE_KEYS, loadJson, saveJson } from '../storage';
import {
  DEFAULT_ENABLED_GROUPS,
  FAV_SONG_GROUPS,
  GROUP_SPINE_MEMBERS,
  MAX_COMMENT_LENGTH,
  MAX_CREATOR_NAME_LENGTH,
  SHOW_ARTIST_IN_GROUPS,
  SLOTS_PER_GROUP,
  type ActiveFavGroupRow,
  type CatalogSong,
  type FavSongGroup,
  type FavSongSlot,
  type FavSongsState,
  type FavSongTuple,
  type ResolvedFavSongSlot,
} from './types';

function emptyTuple(): FavSongTuple {
  return [
    { songId: null, comment: '' },
    { songId: null, comment: '' },
    { songId: null, comment: '' },
  ];
}

export function isFavSongGroup(val: unknown): val is FavSongGroup {
  return typeof val === 'string' && (FAV_SONG_GROUPS as readonly string[]).includes(val);
}

export function createDefaultState(): FavSongsState {
  const slotsByGroup = {} as Record<FavSongGroup, FavSongTuple>;
  for (const g of FAV_SONG_GROUPS) {
    slotsByGroup[g] = emptyTuple();
  }
  return {
    version: 1,
    creatorName: '',
    ranked: false,
    enabledGroups: [...DEFAULT_ENABLED_GROUPS],
    slotsByGroup,
  };
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return [...val].slice(0, maxLen).join('');
}

function normalizeTuple(rawSlots: unknown): FavSongTuple {
  const arr = Array.isArray(rawSlots) ? rawSlots : [];
  const usedIds = new Set<string>();
  const out: FavSongSlot[] = [];

  for (let i = 0; i < SLOTS_PER_GROUP; i++) {
    const item = arr[i] as Record<string, unknown> | null | undefined;
    const rawId = item && typeof item === 'object' ? item.songId : null;
    let songId: string | null = null;
    if (typeof rawId === 'string' && rawId.trim() !== '' && !usedIds.has(rawId)) {
      songId = rawId;
      usedIds.add(rawId);
    }
    const comment = item && typeof item === 'object' ? clampString(item.comment, MAX_COMMENT_LENGTH) : '';
    out.push({ songId, comment });
  }

  return out as FavSongTuple;
}

export function normalizeFavSongsState(raw: unknown): FavSongsState {
  if (!raw || typeof raw !== 'object') {
    return createDefaultState();
  }
  const obj = raw as Record<string, unknown>;
  const creatorName = clampString(obj.creatorName, MAX_CREATOR_NAME_LENGTH);
  const ranked = Boolean(obj.ranked);

  let enabledGroups: FavSongGroup[];
  if (Array.isArray(obj.enabledGroups)) {
    const set = new Set(obj.enabledGroups.filter(isFavSongGroup));
    enabledGroups = FAV_SONG_GROUPS.filter((g) => set.has(g));
  } else {
    enabledGroups = [...DEFAULT_ENABLED_GROUPS];
  }

  const rawMap = (obj.slotsByGroup && typeof obj.slotsByGroup === 'object'
    ? obj.slotsByGroup
    : {}) as Record<string, unknown>;

  const slotsByGroup = {} as Record<FavSongGroup, FavSongTuple>;
  for (const g of FAV_SONG_GROUPS) {
    slotsByGroup[g] = normalizeTuple(rawMap[g]);
  }

  return {
    version: 1,
    creatorName,
    ranked,
    enabledGroups,
    slotsByGroup,
  };
}

export function loadFavSongsState(): FavSongsState {
  const raw = loadJson<unknown>(STORAGE_KEYS.FAV_SONGS_STATE, null);
  return normalizeFavSongsState(raw);
}

export function saveFavSongsState(state: FavSongsState): void {
  saveJson(STORAGE_KEYS.FAV_SONGS_STATE, state);
}

export function toggleGroupEnabled(state: FavSongsState, group: FavSongGroup): FavSongsState {
  const set = new Set(state.enabledGroups);
  if (set.has(group)) {
    set.delete(group);
  } else {
    set.add(group);
  }
  const enabledGroups = FAV_SONG_GROUPS.filter((g) => set.has(g));
  return { ...state, enabledGroups };
}

export function pickSongInSlot(
  state: FavSongsState,
  group: FavSongGroup,
  slotIndex: number,
  songId: string | null,
): FavSongsState {
  if (slotIndex < 0 || slotIndex >= SLOTS_PER_GROUP) return state;
  const current = state.slotsByGroup[group];
  if (songId !== null) {
    const duplicateInOther = current.some((s, idx) => idx !== slotIndex && s.songId === songId);
    if (duplicateInOther) return state;
  }
  const nextTuple = current.map((slot, idx) =>
    idx === slotIndex
      ? { songId, comment: songId === null ? '' : slot.comment }
      : slot,
  ) as FavSongTuple;
  return {
    ...state,
    slotsByGroup: {
      ...state.slotsByGroup,
      [group]: nextTuple,
    },
  };
}

export function setSlotComment(
  state: FavSongsState,
  group: FavSongGroup,
  slotIndex: number,
  comment: string,
): FavSongsState {
  if (slotIndex < 0 || slotIndex >= SLOTS_PER_GROUP) return state;
  const clamped = clampString(comment, MAX_COMMENT_LENGTH);
  const nextTuple = state.slotsByGroup[group].map((slot, idx) =>
    idx === slotIndex ? { ...slot, comment: clamped } : slot,
  ) as FavSongTuple;
  return {
    ...state,
    slotsByGroup: {
      ...state.slotsByGroup,
      [group]: nextTuple,
    },
  };
}

export function swapSlots(
  state: FavSongsState,
  group: FavSongGroup,
  fromIndex: number,
  toIndex: number,
): FavSongsState {
  if (
    fromIndex < 0 || fromIndex >= SLOTS_PER_GROUP
    || toIndex < 0 || toIndex >= SLOTS_PER_GROUP
    || fromIndex === toIndex
  ) {
    return state;
  }
  const nextTuple = [...state.slotsByGroup[group]] as FavSongTuple;
  const tmp = nextTuple[fromIndex];
  nextTuple[fromIndex] = nextTuple[toIndex];
  nextTuple[toIndex] = tmp;
  return {
    ...state,
    slotsByGroup: {
      ...state.slotsByGroup,
      [group]: nextTuple,
    },
  };
}

export function buildCatalogMap(songs: readonly CatalogSong[]): Map<string, CatalogSong> {
  return new Map(songs.map((s) => [s.id, s]));
}

export function buildActiveRows(
  state: FavSongsState,
  catalogById: ReadonlyMap<string, CatalogSong>,
): ActiveFavGroupRow[] {
  const enabledSet = new Set(state.enabledGroups);
  const rows: ActiveFavGroupRow[] = [];

  for (const group of FAV_SONG_GROUPS) {
    if (!enabledSet.has(group)) continue;
    const tuple = state.slotsByGroup[group];
    const resolved = tuple.map((slot, slotIndex): ResolvedFavSongSlot => {
      const song = slot.songId ? (catalogById.get(slot.songId) ?? null) : null;
      return {
        slotIndex,
        song,
        comment: song ? slot.comment.trim() : '',
      };
    }) as [ResolvedFavSongSlot, ResolvedFavSongSlot, ResolvedFavSongSlot];

    // 0 曲のグループ枠は出力画像から自動省略する
    if (resolved.every((r) => r.song === null)) continue;

    rows.push({
      group,
      spineMembers: GROUP_SPINE_MEMBERS[group],
      showArtist: SHOW_ARTIST_IN_GROUPS.has(group),
      slots: resolved,
    });
  }

  return rows;
}

export function countTotalSelected(
  state: FavSongsState,
  catalogById: ReadonlyMap<string, CatalogSong>,
): number {
  let total = 0;
  for (const row of buildActiveRows(state, catalogById)) {
    for (const slot of row.slots) {
      if (slot.song !== null) total++;
    }
  }
  return total;
}

export function formatSheetHeading(creatorName: string): string {
  const trimmed = creatorName.trim();
  return trimmed ? `${trimmed}の好きな曲3選` : 'アイナナ 好きな曲3選';
}

export function formatDownloadBasename(creatorName: string): string {
  const trimmed = creatorName.trim().replaceAll(/[\\/:*?"<>|\s]+/g, '_');
  return trimmed ? `i7-fav-songs-${trimmed}` : 'i7-fav-songs';
}

export function catalogSongImageUrl(imageFilename: string): string {
  return `${SONG_IMAGE_BASE_URL}/${imageFilename}`;
}

export function filterCatalogSongs(
  songs: readonly CatalogSong[],
  group: FavSongGroup,
  query: string,
): CatalogSong[] {
  const q = query.trim().toLowerCase();
  return songs.filter((s) => {
    if (s.group !== group) return false;
    if (!q) return true;
    return s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q);
  });
}
