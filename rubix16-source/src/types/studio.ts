import type { Timestamp } from 'firebase/firestore';

export interface StudioBrick {
  id: string;
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  color: string;
}

export interface PublishedGameRecord {
  id: string;
  creatorUid: string;
  creatorUsername: string;
  title: string;
  description: string;
  iconDataUrl: string;
  thumbnailDataUrl: string;
  bricks: StudioBrick[];
  customBaseplate?: boolean;
  isPublished: boolean;
  visits: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ClassicGameStatsRecord {
  id: 'baseplate';
  visits: number;
  favoritesCount: number;
  likesCount: number;
  dislikesCount: number;
  updatedAt: Timestamp | null;
}

export const STUDIO_BASEPLATE_ID = 'baseplate';

export const DEFAULT_STUDIO_BASEPLATE: StudioBrick = {
  id: STUDIO_BASEPLATE_ID,
  x: 0,
  y: -2,
  z: 0,
  sx: 256,
  sy: 4,
  sz: 256,
  color: '#635F62', // Classic 2016 Dark stone grey
};

export const STUDIO_MAX_BRICKS = 120;
export const GAME_TITLE_MAX_LENGTH = 50;
export const GAME_DESCRIPTION_MAX_LENGTH = 500;
export const ICON_MAX_DATA_URL_LENGTH = 115_000;
export const THUMBNAIL_MAX_DATA_URL_LENGTH = 175_000;
