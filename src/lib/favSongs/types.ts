import { CHARACTER_GROUPS } from '../constants';

export const FAV_SONG_GROUPS = [
  'IDOLiSH7',
  'TRIGGER',
  'Re:vale',
  'ŹOOĻ',
  'MEZZO"',
  'ソロ',
  'その他',
] as const;

export type FavSongGroup = (typeof FAV_SONG_GROUPS)[number];

export const DEFAULT_ENABLED_GROUPS: readonly FavSongGroup[] = [
  'IDOLiSH7',
  'TRIGGER',
  'Re:vale',
  'ŹOOĻ',
  'MEZZO"',
];

/** 各枠のスパインに並べるメンバーカラー対象キャラ（ソロ・その他は無彩色とし各曲側で表現） */
export const GROUP_SPINE_MEMBERS: Readonly<Record<FavSongGroup, readonly string[]>> = {
  IDOLiSH7: CHARACTER_GROUPS[0].members,
  TRIGGER: CHARACTER_GROUPS[1].members,
  'Re:vale': CHARACTER_GROUPS[2].members,
  ŹOOĻ: CHARACTER_GROUPS[3].members,
  'MEZZO"': ['四葉環', '逢坂壮五'],
  ソロ: [],
  その他: [],
};

/** 枠内で曲名の下に歌唱者名を表示する枠（全員曲の 5 枠は枠名と同一のため省略） */
export const SHOW_ARTIST_IN_GROUPS: ReadonlySet<FavSongGroup> = new Set<FavSongGroup>([
  'ソロ',
  'その他',
]);

export const SLOTS_PER_GROUP = 3;
export const MAX_CREATOR_NAME_LENGTH = 20;
export const MAX_COMMENT_LENGTH = 36;

export interface CatalogSong {
  id: string;
  songId?: number;
  title: string;
  group: FavSongGroup;
  artist: string;
  members?: string[];
  image: string;
}

export interface FavSongSlot {
  songId: string | null;
  comment: string;
}

export type FavSongTuple = [FavSongSlot, FavSongSlot, FavSongSlot];

export interface FavSongsState {
  version: 1;
  creatorName: string;
  ranked: boolean;
  enabledGroups: FavSongGroup[];
  slotsByGroup: Record<FavSongGroup, FavSongTuple>;
}

export interface ResolvedFavSongSlot {
  slotIndex: number;
  song: CatalogSong | null;
  comment: string;
}

export interface ActiveFavGroupRow {
  group: FavSongGroup;
  spineMembers: readonly string[];
  showArtist: boolean;
  slots: [ResolvedFavSongSlot, ResolvedFavSongSlot, ResolvedFavSongSlot];
}
