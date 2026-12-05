/** The local day a time falls on, as a grouping key; an undated row has none. */
export function dayKey(timestamp?: number) { return timestamp === undefined ? '' : new Date(timestamp).toDateString(); }

/** A day's name: Today, then Yesterday when a name is given for it, otherwise the date with its weekday (and year when not this year). */
export function dayLabel(timestamp: number, locale: string, names: { today: string; yesterday?: string }) {
  const date = new Date(timestamp);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return names.today;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (names.yesterday && date.toDateString() === yesterday.toDateString()) return names.yesterday;
  return new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', weekday: 'short', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) }).format(date);
}
