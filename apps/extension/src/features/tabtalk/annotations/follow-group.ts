import { requestTabGroups } from '../../../runtime/browser/permissions';

const ASKED = 'tabtalk:follow-group-asked';

/**
 * The first Follow on this device asks Chrome to let Tabtalk name its tab group; asked once, so a no stays a no and a Revoke in Privacy & data
 * is not silently undone by the next Follow. Privacy & data can allow it later. Call synchronously from the click; following never waits on the answer's outcome.
 */
export async function askFollowGroup(): Promise<void> {
  let asked = false;
  try { asked = localStorage.getItem(ASKED) !== null; } catch { /* Ask again next time. */ }
  if (asked) return;
  const asking = requestTabGroups().catch(() => false);
  try { localStorage.setItem(ASKED, '1'); } catch { /* Ask again next time. */ }
  await asking;
}
