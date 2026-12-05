'use client';
import { deadlineTime,localeOrEnglish,message as uiMessage,failureText } from '@tabtalk/i18n';
import { useLocale, useTranslations } from 'use-intl';
import { useEffect, useState } from 'react';
import { Check, Copy, Link, MoreHorizontal, RefreshCw, X } from 'lucide-react';
import { Button, IconButton } from '@tabtalk/ui/button';
import { Input } from '@tabtalk/ui/field';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@tabtalk/ui/menu';
import { useTextState } from '../ui/text';
import { settingRows as r } from '../settings/setting-rows';
import { InvitePasswordRow } from './invite-password';
import type { TabtalkController } from '../app/use-tabtalk';
import s from './team-settings.module.css';

const absolute = (url: string) => location.protocol.startsWith('http') ? new URL(url, location.origin).href : url;
/** The address as a person reads it: no scheme. */
export const shortInviteUrl = (url: string) => absolute(url).replace(/^https?:\/\//, '');

/** Copy invitation link, the one action every invite entry shares (new squad, settings, members): reuses the active link, and a squad that never had
 * one, or whose link lapsed, gets a fresh one first. A clipboard refusal leaves the address in `manual` to select by hand; a failure is `error`. */
export function useCopyInvite(c: TabtalkController) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState('');
  const [error, setError] = useTextState();
  useEffect(() => { if (!copied) return; const timer = setTimeout(() => setCopied(false), 2400); return () => clearTimeout(timer); }, [copied]);
  async function copy() {
    const live = c.live, teamId = c.current;
    if (busy) return;
    setBusy(true); setError(''); setManual(''); setCopied(false);
    try {
      const read = (invitation?: { url?: string | null; active?: boolean; expiresAt?: number | null } | null) => invitation?.active && (invitation.expiresAt ?? 0) > Date.now() ? invitation.url ?? undefined : undefined;
      const url = read(live.state.invitations[teamId]) ?? read(await live.command('invitation', { teamId })) ?? read(await live.command('invitation', { teamId, action: 'regenerate' }));
      if (!url) { setError(uiMessage('extension.copy.inviteLoadFailed')); return; }
      try { await navigator.clipboard.writeText(absolute(url)); setCopied(true); }
      catch { setManual(absolute(url)); }
    } catch (failure) { setError(failureText(failure, 'extension.copy.inviteLoadFailed')); }
    finally { setBusy(false); }
  }
  return { copy, busy, copied, manual, error };
}

/** Owner rows under Joining: the link (its address and end date, Copy, then Generate again / Revoke) and the join code. Copy works with no link yet;
 * a link switched off by wrong codes says, under the row, what that means and offers its one way back. */
export function InvitationPanel({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const locale = useLocale();
  const [reading, setReading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useTextState();
  const invite = useCopyInvite(c);
  const command = c.live.command;
  const teamId = c.current;
  useEffect(() => {
    let active = true;
    void command('invitation', { teamId }).catch(failure => { if (active) setError(failureText(failure, 'extension.copy.inviteLoadFailed')); }).finally(() => { if (active) setReading(false); });
    return () => { active = false; };
  }, [command, teamId, setError]);
  const invitation = c.live.state.invitations[c.current];
  async function load(regenerate = false) {
    if (busy) return; setBusy(true); setError('');
    try { await command('invitation', { teamId, ...(regenerate ? { action: 'regenerate' } : {}) }); }
    catch (failure) { setError(failureText(failure, 'extension.copy.inviteLoadFailed')); }
    finally { setBusy(false); setReading(false); }
  }
  const state = reading ? <span className={s.skeleton} data-wide role="status" aria-label={t('extension.copy.reading')} />
    : c.inviteActive && invitation?.url ? <span className={s.linkState}><span className={s.address} translate="no">{shortInviteUrl(invitation.url)}</span><span>{t('extension.dynamic.inviteUntil', { date: deadlineTime(new Date(invitation.expiresAt ?? 0).getTime(), localeOrEnglish(locale)) })}</span></span>
    : error ? undefined : t('extension.copy.inviteLifetime');
  const failure = error || invite.error;
  // Link and code are separate rows: either can be replaced without the other.
  return <>
    <div className={r.row}>
      <span className={r.icon} aria-hidden="true"><Link size={16} /></span>
      <span className={r.text}><strong>{t('extension.copy.inviteLink')}</strong>{state && <small>{state}</small>}</span>
      <span className={r.end}>
        {!c.inviteSuspended && <Button className={s.pill} size="sm" disabled={reading || busy || invite.busy} aria-busy={invite.busy || undefined} aria-label={t('extension.copy.copyInvite')} leadingIcon={invite.copied ? <Check size={14} /> : <Copy size={14} />} onClick={() => void invite.copy()}><span aria-live="polite">{invite.copied ? t('extension.copy.copied') : t('extension.copy.copy')}</span></Button>}
        {c.inviteActive && <Menu boundarySelector="[data-tabtalk-app]" align="end">
          <MenuTrigger asChild><IconButton label={t('extension.copy.inviteActions')} size="sm" variant="quiet"><MoreHorizontal size={16} /></IconButton></MenuTrigger>
          <MenuContent aria-label={t('extension.copy.inviteActions')} className={s.actionMenu}><MenuItem disabled={busy} icon={<RefreshCw size={16} />} onClick={() => { void load(true); }}>{t('extension.copy.regenerate')}</MenuItem><MenuItem disabled={busy} icon={<X size={16} />} onClick={() => { c.setConfirmation({ title: uiMessage('extension.copy.revokeInviteTitle'), description: uiMessage('extension.copy.revokeInviteDescription'), action: uiMessage('extension.copy.revokeLink'), danger: true, confirm: async () => { await command('invitation', { teamId, action: 'revoke' }); } }); }}>{t('extension.copy.revokeLink')}</MenuItem></MenuContent></Menu>}
      </span>
    </div>
    {invite.manual && <div className={s.manualCopy}><Input aria-label={t('extension.copy.manualInviteCopy')} readOnly value={invite.manual} onFocus={event => event.currentTarget.select()} /></div>}
    {c.inviteSuspended && !reading && <div className={s.notice}><p role="alert">{t('extension.copy.inviteSuspended')}</p><Button className={s.pill} size="sm" loading={busy} loadingLabel={t('common.working')} onClick={() => void load(true)}>{t('extension.copy.regenerateLink')}</Button></div>}
    {failure && !c.inviteSuspended && <div className={s.notice}><p role="alert">{failure}</p>{error && <Button className={s.pill} size="sm" loading={busy} loadingLabel={t('common.working')} onClick={() => void load()}>{t('common.retry')}</Button>}</div>}
    <InvitePasswordRow c={c} loading={reading} unread={!invitation} />
  </>;
}
