'use client';
import { message as uiMessage,failureText } from '@tabtalk/i18n';
import { useTranslations } from 'use-intl';
import { useState } from 'react';
import { Check, ClipboardCopy, Code, FileText, Globe, ShieldCheck, Signpost, Tag } from 'lucide-react';
import { browser } from 'wxt/browser';
import { PUBLIC_LINKS } from '@tabtalk/shared/public-links';
import { Button } from '@tabtalk/ui/button';
import { Brand } from '../ui/brand';
import { useExtensionUpdate } from '../feedback/extension-update';
import { SettingGroup, SettingItem } from './setting-rows';
import type { TabtalkController } from '../app/use-tabtalk';
import s from '../app/tabtalk.module.css';

/** Set by the integration harness, which has no extension manifest to read. */
declare const __TABTALK_VERSION__: string | undefined;

function version() {
  try {
    return browser.runtime.getManifest().version;
  } catch {
    return typeof __TABTALK_VERSION__ === 'string' ? __TABTALK_VERSION__ : undefined;
  }
}

/** About: version (with "Update to x" once Chrome has downloaded a newer one, or Update when the service needs it), links, and a one-click copy of
 *  what support needs to see. */
export function About({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const [copied, setCopied] = useState(false);
  const live = c.live;
  const update = useExtensionUpdate(c);
  const offerUpdate = Boolean((update.ready || c.connection === 'update-required'));
  const website = live.state.config.websiteUrl;
  async function copyDiagnostics() {
    try {
      const { text } = await live.command('diagnostics');
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      c.setNotice(uiMessage('extension.copy.copyFailed'));
    }
  }
  // Replay the tour clears the saved flag and returns to the chat, where the tour starts again.
  async function replayTour() {
    try {
      await live.command('preferences', { accountId: c.data.self, toured: false });
      c.go('chat');
    } catch (error) {
      c.setNotice(failureText(error));
    }
  }
  const links = [['', t('extension.copy.aboutWebsite'), <Globe key="" size={16} />], ['/privacy', t('extension.copy.aboutPrivacy'), <ShieldCheck key="" size={16} />], ['/terms', t('extension.copy.aboutTerms'), <FileText key="" size={16} />]] as const;
  return <>
    <div className={s.aboutHero}><Brand /><p>{t('extension.copy.exploreWithFriends')}</p></div>
    <SettingGroup>
      <SettingItem icon={<Tag size={16} />} title={t('extension.copy.version')} end={offerUpdate
        ? <span className={s.versionEnd}>{version() ?? '—'}<Button size="sm" variant="primary" loading={update.busy} loadingLabel={t('extension.copy.updateChecking')} onClick={() => void update.run()}>{update.ready ? t('extension.copy.updateTo', { version: update.ready }) : t('extension.copy.update')}</Button></span>
        : version() ?? '—'} />
    </SettingGroup>
    <SettingGroup>
      <SettingItem icon={copied ? <Check size={16} /> : <ClipboardCopy size={16} />} title={copied ? t('extension.copy.copied') : t('extension.center.diagnostics')} end={null} onClick={() => void copyDiagnostics()} />
      <SettingItem icon={<Signpost size={16} />} title={t('extension.tour.replay')} onClick={() => void replayTour()} />
    </SettingGroup>
    <SettingGroup>
      {website && links.map(([path, label, icon]) => <SettingItem key={path} icon={icon} title={label} href={`${website}${path}`} />)}
      <SettingItem icon={<Code size={16} />} title={t('extension.copy.aboutSource')} href={PUBLIC_LINKS.repository} />
    </SettingGroup>
  </>;
}
