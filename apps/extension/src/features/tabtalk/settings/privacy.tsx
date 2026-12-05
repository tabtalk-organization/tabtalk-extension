'use client';
import { KIB } from '@tabtalk/shared/units';
import { Button, IconButton } from '@tabtalk/ui/button';
import { InlineFeedback } from '@tabtalk/ui/inline-feedback';
import { message as uiMessage } from '@tabtalk/i18n';
import { useTranslations } from 'use-intl';
import { useEffect, useState, type ReactNode } from 'react';
import { Activity, Ban, Bell, Clock, Coins, HardDrive, MapPin, Scissors, Star, Users, X, Footprints, ChartCandlestick } from 'lucide-react';
import { emptyFavorites } from '../../../domain/annotations/interaction';
import { revokeAllSites, revokeNotifications, revokeTabs, requestTabGroups, requestTabs, revokeTabGroups } from '../../../runtime/browser/permissions';
import { CountText } from '../ui/motion-details';
import { Sheet } from '@tabtalk/ui/sheet';
import { ChromeMark, DanmakuIcon, ShareIcon } from '../ui/icons';
import { SettingAction, SettingGroup, SettingItem, SettingState } from './setting-rows';
import { captureSocialUi, setSocialUi, useSocialUi, type PermissionKey, type ReadKey } from '../annotations/social-state';
import { useText, useTextState } from '../ui/text';
import { addSite } from './access';
import { allowedCount, allowedSites, permissionGranted, useGrants, type Grants } from './use-grants';
import { usePreferences } from './use-preferences';
import type { TabtalkController } from '../app/use-tabtalk';
import sheet from './access-sheet.module.css';
import frame from '../ui/sheet-frame.module.css';
import pages from '../app/pages.module.css';
import s from './privacy.module.css';

/** The Chrome permissions Tabtalk runs on, named as Chrome's own prompt words them. `active` (current tab) and `idle` (device idle state) come with the install. */
type Permission = PermissionKey | 'active' | 'idle';

/** Each permission Tabtalk asks for and the features that use it. danmaku follows the tab's token only on an added site, like every page feature. */
const permissions: [PermissionKey, ReadKey[]][] = [
  ['sites', ['room', 'signal', 'chart']],
  ['notifications', ['notify']],
  ['tabs', ['share']],
  ['tabGroups', ['follow']],
];
/** What runs on a permission that came with the install, or on none at all (token data comes from the Tabtalk service): nothing to take back. */
const fixed: [Permission | 'none', ReadKey][] = [['active', 'shot'], ['idle', 'presence'], ['none', 'token']];
const uses: Record<ReadKey, Permission[]> = { share: ['tabs'], token: [], signal: ['sites'], chart: ['sites'], room: ['sites'], shot: ['active'], presence: ['idle'], notify: ['notifications'], follow: ['tabGroups'] };

const readIcons: Record<ReadKey, () => ReactNode> = {
  share: () => <ShareIcon size={16} />, token: () => <Coins size={16} />, signal: () => <MapPin size={16} />, chart: () => <ChartCandlestick size={16} />,
  room: () => <DanmakuIcon size={16} />, shot: () => <Scissors size={16} />, presence: () => <Activity size={16} />, notify: () => <Bell size={16} />, follow: () => <Footprints size={16} />,
};

/** The features a permission serves, as this panel shows them (danmaku needs the live runtime). */
function featuresOf(c: TabtalkController, list: ReadKey[]) {
  return list.filter(id => c.live || id !== 'room');
}

/** The state word after a permission's name: Allowed / N sites / All sites / Not allowed, or Granted at install. */
function PermissionState({ c, grants, permission }: { c: TabtalkController; grants: Grants; permission: Permission }) {
  const t = useTranslations();
  if (permission === 'active' || permission === 'idle') return <span className={s.fixed}>{t('extension.privacy.builtIn')}</span>;
  const on = permissionGranted(grants, permission);
  const { all, hosts } = allowedSites(c, grants);
  const text = !on ? t('extension.privacy.notAllowed') : permission !== 'sites' ? t('extension.privacy.allowed') : all ? t('extension.sites.allSites') : <CountText text={t('extension.web.siteCount', { count: hosts.length })} value={hosts.length} />;
  return <SettingState on={on}>{text}</SettingState>;
}

/** What revoking a permission turns off, said beside the action and again in its confirmation. */
function useConsequence(c: TabtalkController, grants: Grants) {
  const t = useTranslations();
  return (permission: PermissionKey) => {
    const { all, hosts } = allowedSites(c, grants);
    return permission === 'sites' ? uiMessage('extension.privacy.revoke_sites', { scope: all ? t('extension.sites.allSites') : t('extension.web.siteCount', { count: hosts.length }) }) : uiMessage(`extension.privacy.revoke_${permission}`);
  };
}

/** Revoke: confirm, then give the permission back to Chrome; what used it turns off. */
function useRevoke(c: TabtalkController, grants: Grants) {
  const preferences = usePreferences(c.live);
  const consequence = useConsequence(c, grants);
  return function revoke(permission: PermissionKey) {
    const intent = permission === 'notifications' ? preferences.beginPermission('notifications') : undefined;
    const take = {
      // Chrome taking "Read your browsing history" back switches Share viewing off in the background, with its notice.
      tabs: () => void revokeTabs().then(done => { if (!done) c.setNotice(uiMessage('common.error')); }, () => c.setNotice(uiMessage('common.error'))),
      sites: () => { void revokeAllSites().catch(() => c.setNotice(uiMessage('common.error'))); },
      notifications: () => {
        if (!intent?.current()) return;
        const failed = () => { if (intent.current()) c.setNotice(uiMessage('extension.settings.notifyDenied')); };
        const work = preferences.save({ notifications: 'off' }).then(() => intent.settled).then(async () => {
          if (intent.current() && !await revokeNotifications(intent.current)) failed();
        }).catch(failed);
        intent.track(work);
        return work;
      },
      tabGroups: () => { void revokeTabGroups().then(done => { if (!done) c.setNotice(uiMessage('common.error')); }, () => c.setNotice(uiMessage('common.error'))); },
    }[permission];
    c.setConfirmation({ title: uiMessage(`extension.privacy.revoke_${permission}_title`), description: consequence(permission), action: uiMessage('extension.privacy.revoke'), danger: true, confirm: take });
  };
}

/**
 * Privacy & data: one list of the Chrome permissions Tabtalk asks for — Chrome's mark, the permission in Chrome's words over the features
 * that use it, its state — allowed ones first; each opens its drawer, where its one action is. Then what came with the install or needs
 * no permission, which cannot be taken back; each opens what its feature reads. Then what stays on this device.
 */
export function Privacy({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const grants = useGrants(c);
  const favorites = c.favorites.sites.length + c.favorites.pages.length;
  const allowed = allowedCount(grants);
  const names = (list: ReadKey[]) => featuresOf(c, list).map(id => t(`extension.privacy.feature_${id}`)).join(t('extension.access.separator'));
  // Allowed first; within each kind a permission keeps its place.
  const listed = [...permissions].sort(([a], [b]) => Number(permissionGranted(grants, b)) - Number(permissionGranted(grants, a)));
  return <div className={pages.page}>
    {grants.error && <InlineFeedback tone="error" action={{ label: t('common.retry'), onClick: grants.retry }}>{t('extension.settings.permissionsReadFailed')}</InlineFeedback>}
    <SettingGroup title={t('extension.privacy.chrome')} aside={allowed !== undefined ? <CountText text={t('extension.privacy.allowedCount', { count: allowed })} value={allowed} /> : undefined}>
      {listed.map(([permission, features]) => <SettingItem key={permission} icon={<ChromeMark />} title={t(`extension.privacy.perm_${permission}`)} detail={names(features)}
        value={<PermissionState c={c} grants={grants} permission={permission} />} onClick={() => setSocialUi({ permission })} />)}
    </SettingGroup>
    <SettingGroup title={t('extension.privacy.fixed')} compact>
      {fixed.map(([permission, feature]) => <SettingItem key={permission} icon={permission === 'none' ? <Coins size={16} /> : <ChromeMark />} title={t(`extension.privacy.perm_${permission}`)} value={t(`extension.privacy.feature_${feature}`)} onClick={() => setSocialUi({ read: feature })} />)}
    </SettingGroup>
    <SettingGroup title={t('extension.settings.seeLocal')}>
      <Cache c={c} />
      <SettingItem icon={<Star size={16} />} title={t('extension.web.favorites')} detail={<CountText text={t('extension.web.favoriteCount', { count: favorites })} value={favorites} />}
        end={<SettingAction disabled={!favorites} onClick={() => c.setConfirmation({ title: uiMessage('extension.web.clearFavoritesTitle'), description: uiMessage('extension.web.clearFavoritesDescription'), action: uiMessage('extension.center.clear'), danger: true, confirm: () => c.setFavorites(() => emptyFavorites) })}>{t('extension.center.clear')}</SettingAction>} />
    </SettingGroup>
  </div>;
}

/**
 * One Chrome permission, opened from Privacy & data: its state, the features that use it (each opening what it reads), then its one
 * action — Revoke while allowed, with what that turns off under it; Allow, or the page that asks for it, while not.
 */
export function PermissionSheet({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const text = useText();
  const grants = useGrants(c);
  const revoke = useRevoke(c, grants);
  const consequence = useConsequence(c, grants);
  const permission = useSocialUi().permission;
  const session = captureSocialUi();
  const close = () => session.set({ permission: undefined });
  const on = permission ? permissionGranted(grants, permission) : false;
  const features = permission ? featuresOf(c, permissions.find(([key]) => key === permission)?.[1] ?? []) : [];
  const denied = () => { if (session.current()) c.setNotice(uiMessage('extension.sites.denied')); };
  function allow(key: PermissionKey) {
    // Chrome's prompt must open synchronously from this click.
    if (key === 'tabs') void requestTabs().then(granted => { if (!granted) denied(); }, denied);
    else if (key === 'tabGroups') void requestTabGroups().then(granted => { if (!granted) denied(); }, denied);
    else if (key === 'sites') { close(); addSite(c); }
    else { close(); c.go('notifications'); }
  }
  return <Sheet open={Boolean(permission)} onOpenChange={open => { if (!open) close(); }} boundarySelector="[data-tabtalk-app]" aria-labelledby="permission-sheet-title" className={frame.sheet}>
    {permission && <>
      <header className={frame.head}>
        <ChromeMark size={28} />
        <h2 id="permission-sheet-title" className={frame.title}>{t(`extension.privacy.perm_${permission}`)}<small><PermissionState c={c} grants={grants} permission={permission} /></small></h2>
        <IconButton size="sm" variant="quiet" className={frame.close} label={t('common.close')} onClick={close}><X size={16} /></IconButton>
      </header>
      <SettingGroup title={t('extension.privacy.usedBy')} compact>
        {features.map(id => <SettingItem key={id} icon={readIcons[id]()} title={t(`extension.privacy.feature_${id}`)} onClick={() => session.set({ permission: undefined, read: id })} />)}
      </SettingGroup>
      <div className={s.action}>
        {on
          ? <Button size="lg" className={s.revoke} onClick={() => { close(); revoke(permission); }}>{t('extension.privacy.revoke')}</Button>
          : <Button size="lg" onClick={() => allow(permission)}>{t(permission === 'sites' ? 'extension.sites.add' : permission === 'notifications' ? 'extension.privacy.chooseNotifications' : 'extension.privacy.allow')}</Button>}
        {on && <p className={s.note}>{text(consequence(permission))}</p>}
      </div>
    </>}
  </Sheet>;
}

/** One feature, opened from Privacy & data: the Chrome permission it runs on and its state, then what it reads, who sees it, how long it is kept and what it never reads. Nothing is managed here. */
export function ReadSheet({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const grants = useGrants(c);
  const id = useSocialUi().read;
  const close = () => setSocialUi({ read: undefined });
  const needs = id ? uses[id] : [];
  return <Sheet open={Boolean(id)} onOpenChange={open => { if (!open) close(); }} boundarySelector="[data-tabtalk-app]" aria-labelledby="read-sheet-title" className={`${frame.sheet} ${s.drawer}`}>
    {id && <>
      <header className={frame.head}>
        <span className={sheet.target} aria-hidden="true">{readIcons[id]()}</span>
        <h2 id="read-sheet-title" className={frame.title}>{t(`extension.privacy.feature_${id}`)}</h2>
        <IconButton size="sm" variant="quiet" className={frame.close} label={t('common.close')} onClick={close}><X size={16} /></IconButton>
      </header>
      <div className={s.permBox}>
        <small>{t('extension.privacy.chrome')}</small>
        {needs.map(permission => <div key={permission} className={s.permRow}><ChromeMark size={18} /><b>{t(`extension.privacy.perm_${permission}`)}</b><PermissionState c={c} grants={grants} permission={permission} /></div>)}
        {!needs.length && <div className={s.permRow}><b>{t('extension.privacy.perm_none')}</b></div>}
      </div>
      <p className={sheet.lead}>{t(`extension.privacy.read.${id}.line`)}</p>
      <dl className={sheet.facts}>
        {([['who', Users], ['keep', Clock], ['no', Ban]] as const).map(([key, Icon]) => <div key={key}><Icon size={16} /><dt>{t(`extension.access.${key}`)}</dt><dd>{t(`extension.privacy.read.${id}.${key}`)}</dd></div>)}
      </dl>
    </>}
  </Sheet>;
}

function formatBytes(bytes: number, locale: string) {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes, unit = 0;
  while (value >= KIB && unit < units.length - 1) { value /= KIB; unit += 1; }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: unit > 1 && value < 10 ? 1 : 0 }).format(value)} ${units[unit]}`;
}

/** The cache on this device: its size, or why it could not be read in the error ink, with Clear or Retry as the row's pill. */
function Cache({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const [bytes, setBytes] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useTextState();
  const [reload, setReload] = useState(0);
  const live = c.live;
  useEffect(() => {
    let current = true;
    void live.command('cache-usage').then(value => { if (current) { setBytes(value?.bytes); setError(''); } }, () => { if (current) setError(uiMessage('extension.center.cacheUnavailable')); });
    return () => { current = false; };
  }, [live, reload, setError]);
  function clear() {
    c.setConfirmation({ title: uiMessage('extension.center.clearTitle'), description: uiMessage('extension.center.clearDescription'), action: uiMessage('extension.center.clear'), confirm: async () => {
      setBusy(true);
      try { setBytes((await live.command('clear-cache'))?.bytes); } finally { setBusy(false); }
    } });
  }
  return <SettingItem icon={<HardDrive size={16} />} title={t('extension.center.cache')}
    detail={error ? <span className={s.error} role="alert">{error}</span> : bytes === undefined ? t('extension.copy.loading') : formatBytes(bytes, c.locale)}
    end={<SettingAction disabled={busy || (!error && !bytes)} onClick={error ? () => { setError(''); setBytes(undefined); setReload(value => value + 1); } : clear}>{t(error ? 'common.retry' : 'extension.center.clear')}</SettingAction>} />;
}
