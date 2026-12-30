/** Why a video has no length. "live" covers streams that are running or have not started. */
export type MissingReason = 'private' | 'deleted' | 'live' | 'unavailable';

export interface Video {
  title: string;
  /** Length in seconds. Null when the video cannot be counted. */
  sec: number | null;
  /** YouTube video ID. Samples have none. */
  id?: string;
  /** Present only when sec is null. */
  reason?: MissingReason;
}

export interface Playlist {
  id: string;
  title: string;
  channel?: string;
  videos: Video[];
  /** True when the playlist is longer than MAX_VIDEOS and only the first ones are here. */
  truncated?: boolean;
}

/** YouTube itself stops a playlist at 5,000 videos. */
export const MAX_VIDEOS = 5000;

export type FailureCode =
  | 'no-key'
  | 'bad-key'
  | 'quota'
  | 'rate-limited'
  | 'private'
  | 'not-found'
  | 'empty'
  | 'upstream'
  | 'bad-request';
