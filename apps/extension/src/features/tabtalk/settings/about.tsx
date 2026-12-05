'use client';
import { failureText, type TextValue } from '@tabtalk/i18n';
import { useTranslations } from 'use-intl';
import { useEffect, useRef, useState } from 'react';
import { ClipboardCopy, Code, FileText, Globe, ShieldCheck, Signpost, Tag } from 'lucide-react';
import { browser } from 'wxt/browser';
import { PUBLIC_LINKS } from '@tabtalk/shared/public-links';
import { Button } from '@tabtalk/ui/button';
import { useExtensionUpdate } from '../feedback/extension-update';
import { useText } from '../ui/text';
import { SettingAction, SettingGroup, SettingItem } from './setting-rows';
import type { TabtalkController } from '../app/use-tabtalk';
import s from './settings.module.css';

/** Set by the integration harness, which has no extension manifest to read. */
declare const __TABTALK_VERSION__: string | undefined;

/** The version in the extension manifest, or nothing where there is none to read. */
export function extensionVersion() {
  try {
    return browser.runtime.getManifest().version;
  } catch {
    return typeof __TABTALK_VERSION__ === 'string' ? __TABTALK_VERSION__ : undefined;
  }
}

/**
 * About: one card says it all — the brand with its line, the version (with the newer one and Update once Chrome has downloaded it, or
 * Update when the service needs it), Copy for what support needs to see, and Replay for the tour. Each action is done on the spot, so it is
 * a pill, and its result shows under its own name. Then the links, then whose names and logos the site faces are.
 */
export function About({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const [copy, setCopy] = useState<'copied' | 'failed'>();
  const [replayError, setReplayError] = useState<TextValue>();
  const text = useText();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const live = c.live;
  const update = useExtensionUpdate(c);
  const offerUpdate = Boolean(update.ready || c.connection === 'update-required');
  const website = live.state.config.websiteUrl;
  const version = extensionVersion() ?? '—';
  async function copyDiagnostics() {
    clearTimeout(timer.current);
    try {
      const { text } = await live.command('diagnostics');
      await navigator.clipboard.writeText(text);
      setCopy('copied');
      timer.current = setTimeout(() => setCopy(undefined), 1600);
    } catch {
      setCopy('failed');
    }
  }
  // Replay the tour clears the saved flag and returns to the chat, where the tour starts again.
  async function replayTour() {
    setReplayError(undefined);
    try {
      await live.command('preferences', { accountId: c.data.self, toured: false });
      c.go('chat');
    } catch (error) {
      setReplayError(failureText(error));
    }
  }
  const links = [['', t('extension.copy.aboutWebsite'), <Globe key="" size={16} />], ['/privacy', t('extension.copy.aboutPrivacy'), <ShieldCheck key="" size={16} />], ['/terms', t('extension.copy.aboutTerms'), <FileText key="" size={16} />]] as const;
  return <>
    <SettingGroup compact>
      <div className={s.aboutHero}>
        <img src="/brand/tabtalk.svg" width={44} height={44} alt="" draggable={false} />
        <span className={s.identity}><strong>Tabtalk</strong><small>{t('extension.copy.exploreWithFriends')}</small></span>
      </div>
      <SettingItem icon={<Tag size={16} />} title={t('extension.copy.version')} end={offerUpdate
        ? <span className={s.versionEnd}>{update.ready ? t('extension.copy.versionNext', { current: version, next: update.ready }) : version}<Button size="xs" variant="primary" className={s.updatePill} loading={update.busy} loadingLabel={t('extension.copy.updateChecking')} onClick={() => void update.run()}>{t('extension.copy.update')}</Button></span>
        : version} />
      <SettingItem icon={<ClipboardCopy size={16} />} title={t('extension.center.diagnostics')} detail={copy && <span className={s.result} data-tone={copy === 'failed' ? 'error' : undefined} role={copy === 'failed' ? 'alert' : 'status'}>{t(copy === 'failed' ? 'extension.copy.copyRetry' : 'extension.copy.copied')}</span>} end={<SettingAction onClick={() => void copyDiagnostics()}>{t('extension.copy.copy')}</SettingAction>} />
      <SettingItem icon={<Signpost size={16} />} title={t('extension.tour.label')} detail={replayError && <span className={s.result} data-tone="error" role="alert">{text(replayError)}</span>} end={<SettingAction onClick={() => void replayTour()}>{t('extension.tour.replayShort')}</SettingAction>} />
    </SettingGroup>
    <SettingGroup compact>
      {website && links.map(([path, label, icon]) => <SettingItem key={path} icon={icon} title={label} href={`${website}${path}`} />)}
      <SettingItem icon={<Code size={16} />} title={t('extension.copy.aboutSource')} href={PUBLIC_LINKS.repository} />
    </SettingGroup>
    <p className={s.footnote}>{t('extension.copy.aboutThirdParty', { email: PUBLIC_LINKS.contactEmail })}</p>
  </>;
}
