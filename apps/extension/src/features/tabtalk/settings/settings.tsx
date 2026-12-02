'use client';
import { message as uiMessage } from '@tabtalk/i18n';
import { useTranslations } from 'use-intl';
import { ArrowUpRight, Bell, ChevronRight, Globe2, Keyboard, KeyRound, Languages, Layers, LogOut, Monitor, ShieldCheck, Wallet } from 'lucide-react';
import { InlineFeedback } from '@tabtalk/ui/inline-feedback';
import { usePreferences } from './use-preferences';
import { Switch } from '@tabtalk/ui/switch';
import { permissionRemovalPending, requestNotifications, revokeNotifications } from '../../../runtime/browser/permissions';
import { openShortcuts, shortcutKeys } from '../../../runtime/browser/shortcuts';
import { setSocialUi } from '../annotations/social-state';
import { LanguageSetting } from './language-setting';
import { AccountIdText } from '../account/account-id';
import { Brand } from '../ui/brand';
import { AppearanceSetting } from './appearance';
import { ShareIcon } from '../ui/icons';
import { KeyCaps } from './signal-settings';
import { useCaptureShortcut } from './use-shortcut';
import { CountText } from '../ui/motion-details';
import { PersonAvatar } from '../ui/primitives';
import { TabsAmount } from '../wallet/amount';
import { SettingControl, SettingGroup, SettingItem, settingRows } from './setting-rows';
import { allowedSites, useGrants } from './use-grants';
import { useSiteSummary } from './sites';
import { ALL_SITES } from '../../../domain/annotations/interaction';
import type { TabtalkController } from '../app/use-tabtalk';
import pages from '../app/pages.module.css';
import { whenWalletOpen } from '../wallet/closed';
import s from './settings.module.css';
import privacy from './privacy.module.css';

type Mode = 'off' | 'mentions' | 'all';
const modes: Mode[] = ['all', 'mentions', 'off'];
const modeKey = { off: 'extension.settings.notifyOff', mentions: 'extension.settings.notifyMentions', all: 'extension.settings.notifyAll' } as const;

/**
 * Settings: the account first — profile and wallet in one card. Then Web, one card of states: Share viewing and whether Chrome allows it (its read sheet
 * takes it back), Page interaction with what runs on every site (its page holds the master switch and each feature's options), and site with what
 * runs on each. Then General (notifications, screenshot shortcut, appearance, language) and Account
 * (Privacy & data, Account & security, About) — then Sign out.
 * Every page opens one level down and leads nowhere else, so Back always comes back here.
 */
export function Settings({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const grants = useGrants(c);
  const shortcut = useCaptureShortcut();
  const notifications = notifyMode(c, grants.notifications);
  const sites = allowedSites(c, grants);
  const interaction = useSiteSummary(c);
  const wallet = c.live.state.wallet;
  const balance = wallet?.config?.enabled && wallet.availability === 'ready' ? wallet.balance?.balance : undefined;
  // With the chain off, a payment still settling or an order left to recover keeps the wallet reachable until it resolves.
  const pending = !wallet?.config?.enabled && Boolean((wallet?.payment && !['confirmed', 'expired', 'failed'].includes(wallet.payment.phase)) || wallet?.recovery?.items.length);
  return <div className={s.page}>
    {grants.error && <InlineFeedback tone="error" action={{ label: t('common.retry'), onClick: grants.retry }}>{t('extension.settings.permissionsReadFailed')}</InlineFeedback>}
    <SettingGroup>
      <button type="button" className={s.profile} onClick={() => c.go('profile')} aria-label={t('extension.copy.editPersonalProfile')}>
        <PersonAvatar person={c.me} size="lg" />
        <span className={s.identity}><strong>{c.me.name}</strong><AccountIdText address={c.me.walletAddress} /></span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>
      <SettingItem icon={<Wallet size={16} />} title={t('extension.wallet.title')} value={!wallet?.config?.enabled ? t(pending ? 'extension.wallet.pending' : 'extension.wallet.soon') : balance !== undefined ? <TabsAmount value={balance} hidden={wallet.preferences.hideAmounts} /> : undefined} onClick={() => { if (pending) c.go('wallet'); else whenWalletOpen(c, () => c.go('wallet')); }} />
    </SettingGroup>
    <SettingGroup title={t('extension.settings.groupWeb')}>
      <SettingItem icon={<ShareIcon size={16} />} title={t('extension.web.share')} value={<span className={privacy.state} data-on={grants.tabs || undefined}>{t(grants.tabs ? 'extension.privacy.allowed' : 'extension.privacy.notAllowed')}</span>} onClick={() => setSocialUi({ read: 'share' })} />
      <SettingItem icon={<Layers size={16} />} title={t('extension.settings.interaction')} value={interaction(ALL_SITES)} onClick={() => c.go('interaction')} />
      <SettingItem icon={<Globe2 size={16} />} title={t('extension.settings.sites')} value={sites.all ? t('extension.sites.allSites') : <CountText text={t('extension.web.siteCount', { count: sites.hosts.length })} value={sites.hosts.length} />} onClick={() => c.go('sites')} />
    </SettingGroup>
    <SettingGroup title={t('extension.settings.groupGeneral')}>
      <SettingItem icon={<Bell size={16} />} title={t('extension.settings.notifications')} value={t(modeKey[notifications])} onClick={() => c.go('notifications')} />
      <SettingItem icon={<Keyboard size={16} />} title={t('extension.shot.shortcut')} value={shortcut ? <KeyCaps keys={shortcutKeys(shortcut)} /> : t('extension.shot.unset')} end={<span className={settingRows.arrow} aria-hidden="true"><ArrowUpRight size={15} /></span>} onClick={() => void openShortcuts()} />
      <SettingControl icon={<Monitor size={16} />}><label className={settingRows.label} htmlFor="appearance">{t('extension.copy.appearance')}</label><AppearanceSetting /></SettingControl>
      <SettingControl icon={<Languages size={16} />}><label className={settingRows.label} htmlFor="language">{t('common.language')}</label><LanguageSetting /></SettingControl>
    </SettingGroup>
    <SettingGroup title={t('extension.settings.groupAccount')}>
      <SettingItem icon={<ShieldCheck size={16} />} title={t('extension.settings.privacy')} onClick={() => c.go('privacy')} />
      <SettingItem icon={<KeyRound size={16} />} title={t('extension.copy.security')} onClick={() => c.go('security')} />
      <SettingItem icon={<Brand markOnly />} title={t('extension.copy.aboutTabtalk')} onClick={() => c.go('about')} />
    </SettingGroup>
    <SettingGroup>
      <SettingItem tone="danger" icon={<LogOut size={16} />} title={t('extension.copy.signOut')} end={null} onClick={() => c.setConfirmation({ title: uiMessage('extension.copy.signOutTitle'), description: uiMessage('extension.copy.signOutDescription'), action: uiMessage('extension.copy.signOut'), danger: true, confirm: () => c.live.command('logout').then(() => {}) })} />
    </SettingGroup>
  </div>;
}

/** The notifications choice as it works now: one Chrome does not allow is Off. */
function notifyMode(c: TabtalkController, granted: boolean): Mode {
  const mode = c.live.state.preferences.notifications ?? 'off';
  return granted ? mode : 'off';
}

/**
 * notifications: which messages notify on this desktop, as one choice from most to fewest, and whether they show their text (hidden while Off). Choosing anything but Off
 * asks Chrome in the same click and a refusal leaves it on Off; Off gives the permission back.
 */
export function NotificationSettings({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const grants = useGrants(c);
  const live = c.live;
  const preferences = usePreferences(live);
  const mode = grants.notifications ? preferences.values.notifications ?? 'off' : 'off';
  function choose(next: Mode) {
    if (!preferences.current()) return;
    if (next !== 'off' && permissionRemovalPending('notifications')) { c.setNotice(uiMessage('common.error')); return; }
    const intent = preferences.beginPermission('notifications');
    const failed = () => { if (intent.current()) c.setNotice(uiMessage('extension.settings.notifyDenied')); };
    if (next === 'off') {
      const work = preferences.save({ notifications: 'off' }).then(() => intent.settled).then(async () => {
        if (intent.current() && !await revokeNotifications(intent.current)) failed();
      }).catch(failed);
      intent.track(work);
      return;
    }
    // Chrome's prompt must open synchronously from this click.
    const asking = requestNotifications();
    const work = asking.then(async allowed => {
      if (!intent.current()) return;
      if (allowed) await preferences.save({ notifications: next });
      else failed();
    }).catch(failed);
    intent.track(work);
  }
  return <div className={pages.page}>
    {grants.error && <InlineFeedback tone="error" action={{ label: t('common.retry'), onClick: grants.retry }}>{t('extension.settings.permissionsReadFailed')}</InlineFeedback>}
    <div className={pages.card} role="radiogroup" aria-label={t('extension.settings.notifications')}>
      {modes.map(value => <button key={value} type="button" role="radio" aria-checked={mode === value} className={pages.radioRow} onClick={() => choose(value)}>
        <span className={pages.text}><strong>{t(modeKey[value])}</strong></span>
        <span className={pages.radio} aria-hidden="true" />
      </button>)}
    </div>
    {mode !== 'off' && <div className={pages.card}><div className={pages.row}>
      <Switch className={pages.switch} label={t('extension.settings.preview')} checked={Boolean(preferences.values.notificationPreview)} onChange={event => { void preferences.save({ notificationPreview: event.currentTarget.checked }).catch(() => { if (preferences.current()) c.setNotice(uiMessage('common.error')); }); }} />
    </div></div>}
  </div>;
}
