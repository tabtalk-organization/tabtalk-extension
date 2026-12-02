import { DAY_MS, HOUR_MS, MINUTE_MS } from '../units.ts';
/** Milliseconds; expires danmaku presence. */
export const ROOM_LEASE_MS = 40_000;
/** Milliseconds; renews danmaku presence. */
export const ROOM_RENEW_MS = 20_000;
/** Messages per token; caps retained danmaku. */
export const ROOM_MESSAGE_LIMIT = 10_000;
/** Graphemes per danmaku; caps public messages. */
export const ROOM_TEXT_MAX = 60;
/** Milliseconds between sends; paces danmaku. */
export const ROOM_SLOW_MS = 5_000;
/** Distinct eligible reporters; folds danmaku. */
export const ROOM_FOLD_REPORTS = 5;
/** Messages per page; caps danmaku history responses. */
export const ROOM_PAGE_SIZE = 50;
/** Milliseconds; selects recent danmaku speakers. */
export const ROOM_SPEAKER_WINDOW_MS = DAY_MS;
/** People per token; caps recent speaker lists. */
export const ROOM_SPEAKER_LIMIT = 50;
/** Avatars; caps danmaku presence faces. */
export const ROOM_FACE_LIMIT = 3;
/** Milliseconds; selects recent danmaku for page replay. */
export const ROOM_REPLAY_WINDOW_MS = HOUR_MS;
/** Messages; caps page replay. */
export const ROOM_REPLAY_COUNT = 20;
/** Milliseconds between messages; paces page replay. */
export const ROOM_REPLAY_GAP_MS = 600;
/** Milliseconds; samples hot-board viewers. */
export const ROOM_HOT_SAMPLE_MS = 30_000;
/** Milliseconds; coalesces hot-board pushes. */
export const ROOM_HOT_PUSH_MS = 2_000;
/** Milliseconds; measures hot-board viewer growth. */
export const ROOM_RISE_WINDOW_MS = 5 * MINUTE_MS;
/** Additional viewers; shows the hot-board rise indicator. */
export const ROOM_RISE_MIN = 3;
/** Viewers; qualifies tokens for the hot board. */
export const ROOM_TOP_MIN = 3;
/** Tokens; caps hot-board rows. */
export const ROOM_TOP_LIMIT = 20;
