'use client';
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import { Check, Copy } from 'lucide-react';
import { Button } from '@tabtalk/ui/button';
import { PUBLIC_LINKS } from '@tabtalk/shared/public-links';
import { Brand } from '../ui/brand';
import { useAppearance } from '../settings/appearance';
import { LanguageSetting } from '../settings/language-setting';
import { command } from '../../../runtime/transport/bridge';
import shell from '../app/live-app.module.css';
import s from './banned.module.css';

/**
 * A banned account: the title, then the facts the service has proven as rows — when the ban ends (or that it does not), that every device
 * was signed out, and the appeal address with Copy — and one way back to the sign-in page.
 */
export function Banned({ expiresAt }: { expiresAt: number | null }) {
  const t = useTranslations(), appearance = useAppearance();
  const [copied, setCopied] = useState<boolean>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    clearTimeout(timer.current);
    try { await navigator.clipboard.writeText(PUBLIC_LINKS.contactEmail); setCopied(true); }
    catch { setCopied(false); }
    timer.current = setTimeout(() => setCopied(undefined), 1400);
  }
  const ends = expiresAt === null ? t('extension.ban.permanent') : new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'medium', timeStyle: 'short' }).format(expiresAt);
  return <main data-tabtalk-app data-appearance={appearance} className={shell.shell}>
    <header className={shell.header}><Brand /><LanguageSetting compact /></header>
    <section className={s.state} role="alert">
      <h1 className={s.title}>{t('extension.ban.title')}</h1>
      <dl className={s.facts}>
        <div><dt>{t(expiresAt === null ? 'extension.ban.durationLabel' : 'extension.ban.endsLabel')}</dt><dd>{ends}</dd></div>
        <div><dt>{t('extension.copy.devices')}</dt><dd>{t('extension.ban.devicesValue')}</dd></div>
        <div><dt>{t('extension.ban.appealLabel')}</dt><dd className={s.mail}><a href={`mailto:${PUBLIC_LINKS.contactEmail}`}>{PUBLIC_LINKS.contactEmail}</a>
          <Button size="xs" className={s.copy} leadingIcon={copied ? <Check size={12} /> : <Copy size={12} />} onClick={() => void copy()}>{copied ? t('extension.copy.copied') : copied === false ? t('extension.copy.copyFailed') : t('extension.copy.copy')}</Button></dd></div>
      </dl>
      <Button className={s.back} onClick={() => { void command('logout').catch(() => {}); }}>{t('extension.ban.backToSignIn')}</Button>
    </section>
  </main>;
}
