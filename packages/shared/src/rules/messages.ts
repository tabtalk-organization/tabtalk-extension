/** Graphemes per message; caps chat input. */
export const CHAT_TEXT_MAX = 4000;
/** Messages per burst; paces squad sends. */
export const CHAT_SEND_BURST = 10;
/** Messages per minute; replenishes chat send budget. */
export const CHAT_SEND_PER_MINUTE = 60;
/** UTF-16 code units; caps protocol identifiers. */
export const IDENTIFIER_LENGTH = 100;
/** UTF-16 code units; caps Matrix event IDs. */
export const EVENT_ID_LENGTH = 255;
/** Event IDs per request; caps read acknowledgements. */
export const READ_IDS_LIMIT = 500;
/** UTF-16 code units; caps encrypted Matrix messages. */
export const CHAT_CIPHERTEXT_LENGTH = 500_000;
