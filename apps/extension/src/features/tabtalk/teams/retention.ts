import { message as uiMessage,type TextValue } from '@tabtalk/i18n';
import { TEAM_RETENTION_CAP_DAYS, TEAM_RETENTION_DAYS, TEAM_RETENTION_DEFAULT } from '@tabtalk/shared/rules/retention';
import { DAY_MS } from '@tabtalk/shared/units';
import type { TeamRetentionDays } from '@tabtalk/shared/contracts/team-model';

/** Finite periods, then permanent (`null`). */
export const retentionOptions: readonly TeamRetentionDays[] = [...TEAM_RETENTION_DAYS, null];
export const defaultRetentionDays: TeamRetentionDays = TEAM_RETENTION_DEFAULT;

/** Message for a retention period; the list is fixed server-side, so each period has its own key. */
export function retentionPeriod(days: TeamRetentionDays): TextValue {
  switch (days) {
    case 1: return uiMessage('extension.copy.retention1');
    case 7: return uiMessage('extension.copy.retention7');
    case 30: return uiMessage('extension.copy.retention30');
    case null: return uiMessage('extension.copy.retentionForever');
  }
  throw new RangeError('Invalid retention period');
}

/** Select values: the day count, or `forever` for permanent retention. */
export const retentionKey = (days: TeamRetentionDays) => days === null ? 'forever' : String(days);
export const retentionFromKey = (key: string) => retentionOptions.find(days => retentionKey(days) === key);

/** Shortening applies to existing messages at once, so it needs confirmation; permanent is the longest. */
export const isShorterRetention = (next: TeamRetentionDays, current: TeamRetentionDays) => next !== null && (current === null || next < current);

/** Until when a left squad stays readable here: the last leave plus 30 days, or the squad's shorter finite period. Unknown (no leave time, as after a
 * disband) returns undefined, and the caller says "at most 30 days" instead of a date it cannot prove. */
export function readonlyKeptUntil(remote?: { periods: readonly { leftAt: number | null }[]; retentionDays: TeamRetentionDays }) {
  const leftAt = remote?.periods.at(-1)?.leftAt;
  if (!remote || !leftAt) return undefined;
  return leftAt + Math.min(TEAM_RETENTION_CAP_DAYS, remote.retentionDays ?? TEAM_RETENTION_CAP_DAYS) * DAY_MS;
}

/** Why a squad became read-only, as one short phrase (removed, disbanded, left). */
export const readonlyReason = (reason?: string) => uiMessage(reason === 'removed' ? 'extension.start.removed' : reason === 'dissolved' ? 'extension.start.dissolved' : 'extension.start.left');

/** "Kept until {date}", or "Kept 30 days at most" when the date is unknown. */
export function readonlyKept(keptUntil: number | undefined, locale: string): TextValue {
  if (keptUntil === undefined) return uiMessage('extension.start.keptAtMost', { count: TEAM_RETENTION_CAP_DAYS });
  return uiMessage('extension.start.keptUntil', { date: new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(keptUntil) });
}
