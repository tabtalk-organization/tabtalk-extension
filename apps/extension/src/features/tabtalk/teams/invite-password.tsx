'use client';
import { message as uiMessage,failureText } from '@tabtalk/i18n';
import { INVITE_PASSWORD_ALPHABET, INVITE_PASSWORD_LENGTH } from '@tabtalk/shared/rules/teams';
import { normalizeInvitePassword } from '@tabtalk/shared/contracts/rules';
import { useTranslations } from 'use-intl';
import { useEffect, useId, useRef, useState } from 'react';
import { Check, Copy, KeyRound, MoreHorizontal, Pencil, Shuffle, X } from 'lucide-react';
import { Button, IconButton } from '@tabtalk/ui/button';
import { PinInput, Field, Input } from '@tabtalk/ui/field';
import { Dialog } from '@tabtalk/ui/dialog';
import { Tooltip } from '@tabtalk/ui/tooltip';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@tabtalk/ui/menu';
import { settingRows as r } from '../settings/setting-rows';
import { useTextState } from '../ui/text';
import type { TabtalkController } from '../app/use-tabtalk';
import s from './team-settings.module.css';

/** Uniform over the alphabet: bytes past the last whole multiple are drawn again. */
export function randomInvitePassword() {
  const size = INVITE_PASSWORD_ALPHABET.length; const limit = 256 - (256 % size);
  let value = '';
  while (value.length < INVITE_PASSWORD_LENGTH) for (const byte of crypto.getRandomValues(new Uint8Array(8))) if (byte < limit && value.length < INVITE_PASSWORD_LENGTH) value += INVITE_PASSWORD_ALPHABET[byte % size];
  return value;
}

/** Owner row under the invite link. Off says what that means (anyone with the link joins) and offers Set; on shows the code itself so it can be read out
 * or copied on its own. While the link is read it shows a placeholder; when it could not be read (the error sits above) it claims no state. */
export function InvitePasswordRow({ c, loading, unread = false }: { c: TabtalkController; loading: boolean; unread?: boolean }) {
  const t = useTranslations();
  const password = c.invitePassword;
  const [editing, setEditing] = useState(false);
  // Copy feedback belongs to the value that was copied, so a changed password starts clean.
  const [copiedValue, setCopiedValue] = useState<string>();
  const [failedValue, setFailedValue] = useState<string>();
  const copied = Boolean(password) && copiedValue === password;
  const copyFailed = Boolean(password) && failedValue === password;
  useEffect(() => { if (!copiedValue) return; const timer = setTimeout(() => setCopiedValue(undefined), 1800); return () => clearTimeout(timer); }, [copiedValue]);
  async function copy() {
    if (!password) return;
    try { await navigator.clipboard.writeText(password); setCopiedValue(password); setFailedValue(undefined); } catch { setFailedValue(password); }
  }
  const editor = editing && <InvitePasswordEditor c={c} onClose={() => setEditing(false)} />;
  const icon = <span className={r.icon} aria-hidden="true"><KeyRound size={16} /></span>;
  if (loading || unread || !password) return <>
    <div className={r.row}>{icon}
      <span className={r.text}><strong>{t('extension.copy.invitePassword')}</strong>{loading ? <small><span className={s.skeleton} role="status" aria-label={t('extension.copy.reading')} /></small> : !unread && <small>{t('extension.copy.invitePasswordOff')}</small>}</span>
      <span className={r.end}><Button className={s.pill} size="sm" disabled={loading || unread} onClick={() => setEditing(true)}>{t('extension.copy.setInvitePassword')}</Button></span>
    </div>
    {editor}
  </>;
  return <>
    <div className={r.row}>{icon}
      <span className={r.text}><strong>{t('extension.copy.invitePassword')}</strong><small className={s.passwordValue} translate="no">{password}</small></span>
      <span className={r.end}>
        <Button className={s.pill} size="sm" aria-label={t('extension.copy.copyInvitePassword')} leadingIcon={copied ? <Check size={14} /> : <Copy size={14} />} onClick={() => void copy()}>{copied ? t('extension.copy.copied') : t('extension.copy.copy')}</Button>
        <Menu boundarySelector="[data-tabtalk-app]" align="end">
          <MenuTrigger asChild><IconButton label={t('extension.copy.invitePasswordActions')} size="sm" variant="quiet"><MoreHorizontal size={16} /></IconButton></MenuTrigger>
          <MenuContent aria-label={t('extension.copy.invitePasswordActions')} className={s.actionMenu}>
          <MenuItem icon={<Pencil size={16} />} onClick={() => { setEditing(true); }}>{t('extension.copy.changeInvitePassword')}</MenuItem>
          <MenuItem icon={<X size={16} />} onClick={() => { c.setConfirmation({ title: uiMessage('extension.copy.turnOffInvitePasswordTitle'), description: uiMessage('extension.copy.turnOffInvitePasswordDescription'), action: uiMessage('extension.copy.turnOffInvitePassword'), confirm: () => c.saveInvitePassword(null) }); }}>{t('extension.copy.turnOffInvitePassword')}</MenuItem>
        </MenuContent></Menu>
      </span>
    </div>
    {copyFailed && <div className={s.manualCopy}><Input aria-label={t('extension.copy.manualInvitePasswordCopy')} readOnly value={password} onFocus={event => event.currentTarget.select()} /></div>}
    {editor}
  </>;
}

/** Set or change: starts from a random code (or the current one) that the owner may keep, shuffle or overtype. */
function InvitePasswordEditor({ c, onClose }: { c: TabtalkController; onClose: () => void }) {
  const t = useTranslations();
  const current = c.invitePassword;
  const [value, setValue] = useState(() => current ?? randomInvitePassword());
  const [error, setError] = useTextState();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const form = useId();
  const ready = value.length === INVITE_PASSWORD_LENGTH && value !== current;
  async function save() {
    if (!ready || busy) return;
    setBusy(true); setError('');
    try { await c.saveInvitePassword(value); onClose(); }
    catch (failure) { setError(failureText(failure)); }
    finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }} title={current ? t('extension.copy.changeInvitePasswordTitle') : t('extension.copy.setInvitePasswordTitle')} pending={busy} initialFocusRef={input} placement="bottom" boundarySelector="[data-tabtalk-app]"
    footer={<><Button disabled={busy} onClick={onClose}>{t('common.cancel')}</Button><Button type="submit" form={form} variant="primary" loading={busy} loadingLabel={t('common.working')} disabled={!ready}>{t('extension.copy.save')}</Button></>}>
    <form id={form} className={s.passwordForm} onSubmit={event => { event.preventDefault(); void save(); }}>
      <Field label={t('extension.copy.invitePassword')} hideLabel error={error}>{props => <div className={s.passwordInput}>
        {/* Selecting on focus lets the first keystroke replace the suggestion. */}
        <PinInput {...props} ref={input} className={s.passwordCells} length={INVITE_PASSWORD_LENGTH} reveal normalize={normalizeInvitePassword} autoComplete="off" value={value} disabled={busy} onFocus={event => event.currentTarget.select()} onValueChange={next => { setValue(next); setError(''); }} />
        <Tooltip content={t('extension.copy.randomInvitePassword')}><IconButton label={t('extension.copy.randomInvitePassword')} variant="quiet" disabled={busy} onClick={() => { setValue(randomInvitePassword()); setError(''); input.current?.focus(); }}><Shuffle size={16} /></IconButton></Tooltip>
      </div>}</Field>
    </form>
  </Dialog>;
}
