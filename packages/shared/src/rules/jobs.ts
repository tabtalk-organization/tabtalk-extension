import { SECOND_MS, MINUTE_MS, HOUR_MS } from '../units.ts';
/** Milliseconds; starts retries for chain obligations. */
export const CHAIN_RETRY_BASE_MS = 5 * SECOND_MS;
/** Milliseconds; caps retries for chain obligations. */
export const CHAIN_RETRY_MAX_MS = 5 * MINUTE_MS;
/** Milliseconds; alerts operators about persistent money failures. */
export const MONEY_FAILURE_ALERT_MS = HOUR_MS;
/** Milliseconds; bounds each background work pass. */
export const WORK_BUDGET_MS = 5 * SECOND_MS;
