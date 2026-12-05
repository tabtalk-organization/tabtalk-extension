'use client';
import { AllSitesSheet, GrantSheet, SitePicker } from './access-sheet';
import { PermissionSheet, ReadSheet } from './privacy';
import type { TabtalkController } from '../app/use-tabtalk';

/** The site access and privacy sheets the app root keeps mounted; loaded after the first paint as their own chunk. */
export function SiteSheets({ c }: { c: TabtalkController }) {
  return <>
    <SitePicker c={c} />
    <GrantSheet c={c} />
    <AllSitesSheet c={c} />
    <PermissionSheet c={c} />
    <ReadSheet c={c} />
  </>;
}
