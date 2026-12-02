import type { Favorites,SiteInteractions } from '../annotations/interaction.ts';
/**
 * Kept per account on this device. `share`: Share viewing is on (it stays on across browser restarts until pressed off).
 * `siteInteraction`: Page interaction per site. `toured`: the first-run tour has been shown.
 */
export type Preferences = { /** site: the site tokens last opened on. Whether danmaku is on at all is `siteInteraction` (`danmakuOn`). */ rooms?: { site?: string }; startedTeams?: string[]; /** Read-only teams whose history the user removed from this device. */ forgottenTeams?: string[]; current: string; notificationPreview?: boolean; notifications: 'off' | 'mentions' | 'all'; share?: boolean; siteInteraction?: SiteInteractions; favorites?: Favorites; toured?: boolean };
