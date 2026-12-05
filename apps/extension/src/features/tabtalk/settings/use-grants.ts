'use client';
import { useEffect,useRef,useState } from 'react';
import { broadOrigin,getHostPermissions,grantedHost,notificationsGranted,tabGroupsGranted,tabsGranted,watchPermissions } from '../../../runtime/browser/permissions';
import type { TabtalkController } from '../app/use-tabtalk';

/**
 * What Chrome has granted right now — exact sites, All sites (asked for in site or given in Chrome's menu), "Read your browsing history" and notifications — kept live through
 * `permissions.onAdded/onRemoved`, so a change made in Chrome shows everywhere at once.
 */
export function useGrants(c: TabtalkController) {
  const [value, setValue] = useState<{ origins: string[]; notifications: boolean; tabs: boolean; tabGroups: boolean; ready?: boolean; error?: boolean }>({ origins: [], notifications: false, tabs: false, tabGroups: false });
  const account = c.data.self;
  const version = useRef(0);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      const request = ++version.current;
      void Promise.all([getHostPermissions(), notificationsGranted(), tabsGranted(), tabGroupsGranted()]).then(([origins, notifications, tabs, tabGroups]) => {
        if (active && request === version.current) setValue({ origins, notifications, tabs, tabGroups, ready: !subscriptionError, error: subscriptionError });
      }, () => {
        if (active && request === version.current) setValue(old => ({ ...old, ready: false, error: true }));
      });
    };
    let subscriptionError = false;
    let stop: (() => void) | undefined;
    try { stop = watchPermissions(refresh); }
    catch { subscriptionError = true; }
    refresh();
    return () => { active = false; stop?.(); };
  }, [account, attempt]);
  const broad = value.origins.some(broadOrigin);
  const hosts = [...new Set(value.origins.map(grantedHost).filter((host): host is string => Boolean(host)))];
  return {
    error: Boolean(value.error),
    retry: () => setAttempt(value => value + 1),
    /** The latest completed read succeeded; failed refreshes retain the last verified grants. */
    ready: Boolean(value.ready),
    notifications: value.notifications,
    /** "View and manage your tab groups", which names Follow's group. */
    tabGroups: value.tabGroups,
    /** "Read your browsing history", which Share viewing runs on. */
    tabs: value.tabs,
    /** All sites is allowed. */
    broad,
    /** Sites granted one by one, as Chrome lists them. */
    hosts,
    site: (host: string) => broad || hosts.includes(host),
  };
}
export type Grants = ReturnType<typeof useGrants>;

/**
 * Allowed sites: the sites Chrome allows, in catalog order, then other hosts by name. `all`:
 * All sites covers every site.
 */
export function allowedSites(c: TabtalkController, grants: Grants) {
  const order = (host: string) => { const index = c.sites.findIndex(site => site.domain === host); return index < 0 ? Infinity : index; };
  return { all: grants.broad, hosts: [...grants.hosts].sort((a, b) => order(a) - order(b) || a.localeCompare(b)) };
}

/** The Chrome permissions Tabtalk can ask for and give back (the ones that came with the install are not counted). */
export const revocable = ['sites', 'notifications', 'tabs', 'tabGroups'] as const;
export type Revocable = typeof revocable[number];
export function permissionGranted(grants: Grants, permission: Revocable) {
  return permission === 'sites' ? grants.broad || grants.hosts.length > 0 : grants[permission];
}
/** How many of them Chrome allows now; unknown until the first read completes. */
export function allowedCount(grants: Grants) {
  return grants.ready ? revocable.filter(permission => permissionGranted(grants, permission)).length : undefined;
}

/** Chrome allows reading and changing this site. */
export function siteAllowed(c: TabtalkController, grants: Grants, host: string) {
  return grants.site(host);
}
