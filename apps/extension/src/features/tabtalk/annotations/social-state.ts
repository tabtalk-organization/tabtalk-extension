'use client';
import { useLayoutEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';

/**
 * Panel-local social state shared by the chat, the asset discussion and the sheets; never sent anywhere.
 * - `follow`: the teammate this panel follows (Follow) in its follow tabs; `paused` once you took one over. Ends on team switch,
 *   panel close or the last follow tab closing.
 * - `site`: Add sites, with `select` already chosen. `then` runs once after the sites are added, if the account, team and tab are unchanged.
 * - `grant`: the Page interaction sheet for the tab's site: what it draws there, its switches, and Chrome's permission for it.
 * - `allSites`: the sheet before Chrome's All sites prompt.
 * - `read`: the Privacy & data drawer for one feature.
 * - `permission`: the Privacy & data drawer for one Chrome permission, with the features that use it and its one action.
 * - `settingsTab`: the Page interaction feature chosen on its page (danmaku, signal or Shared drawings); the first one when unset.
 * - `danmaku`: the token whose danmaku sheet is up over the chat; it keeps that token while open, even if the tab moves on.
 * - `people`: the token Watching shows (else the danmaku view's token). `roomPerson`: the card of someone met in danmaku. `invite`: choosing a team to invite that person to.
 */
type SocialUi = {
  follow?: { teamId: string; personId: string; startedAt?: number; paused?: boolean };
  /** Saved marks for one exact page or an asset; focus identifies a saved record. */
  site?: { select?: string[]; accountId?: string; teamId?: string; tabId?: number; then?: () => void };
  grant?: boolean;
  allSites?: boolean;
  read?: ReadKey;
  permission?: PermissionKey;
  settingsTab?: SettingsTab;
  danmaku?: string;
  people?: string;
  roomPerson?: string;
  roomPersonMessage?: string;
  invite?: string;
  /** A red packet clicked on the page: its envelope opens over that token's danmaku view. */
  roomPacket?: { key: string; id: string };
};
/** A feature as Privacy & data lists it under the Chrome permission it runs on; each opens its own drawer. */
export type ReadKey = 'share' | 'token' | 'signal' | 'chart' | 'room' | 'shot' | 'presence' | 'notify' | 'follow';
/** A Chrome permission Tabtalk asks for and can give back, as Privacy & data lists it. */
export type PermissionKey = 'sites' | 'notifications' | 'tabs' | 'tabGroups';
export type SettingsTab = 'danmaku' | 'signal' | 'chart';
let value: SocialUi = {};
let owner: { accountId: string } | undefined;
const listeners = new Set<() => void>();
function publish(next: SocialUi) {
  value = next;
  for (const listener of listeners) listener();
}

/** One mounted panel session owns transient social state and its asynchronous completions. */
export function beginSocialSession(session: { accountId: string }) {
  owner = session;
  publish({});
  return () => { if (owner === session) { owner = undefined; publish({}); } };
}
export function captureSocialUi() {
  const session = owner;
  return {
    current: () => Boolean(session && owner === session),
    snapshot: () => session && owner === session ? value : undefined,
    set: (patch: Partial<SocialUi> | ((old: SocialUi) => Partial<SocialUi>)) => {
      if (session && owner === session) setSocialUi(patch);
    },
  };
}
export function SocialSession({ accountId, children }: { accountId: string; children: ReactNode }) {
  const session = useMemo(() => ({ accountId }), [accountId]);
  const ready = useSyncExternalStore(subscribe, () => owner === session, () => false);
  useLayoutEffect(() => beginSocialSession(session), [session]);
  return ready ? children : null;
}
export function setSocialUi(patch: Partial<SocialUi> | ((old: SocialUi) => Partial<SocialUi>)) {
  if (!owner) return;
  const next = { ...(typeof patch === 'function' ? patch(value) : patch) };
  if (next.site?.accountId && next.site.accountId !== owner.accountId) return;
  if (next.site?.then) {
    const session = captureSocialUi(), then = next.site.then;
    next.site = { ...next.site, then: () => { if (session.current()) then(); } };
  }
  publish({ ...value, ...next });
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function useSocialUi() {
  return useSyncExternalStore(subscribe, () => value, () => value);
}
