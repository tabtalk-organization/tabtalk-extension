'use client';
import { VisuallyHidden } from '@tabtalk/ui/visually-hidden';
import { localeOrEnglish,pastTime,message as uiMessage,type TextValue,failureText } from '@tabtalk/i18n';
import { accountAddress } from '@tabtalk/shared/chain/account-address';
import { useCopied } from '../ui/use-copied';
import { PIN_LENGTH } from '@tabtalk/shared/rules/accounts';
import { useTranslations } from 'use-intl';
import { useEffect, useState } from 'react';
import { Check, Copy, Eye, EyeOff, Fingerprint, KeyRound, Laptop } from 'lucide-react';
import { Button } from '@tabtalk/ui/button';
import { PinInput, Field } from '@tabtalk/ui/field';
import { InlineFeedback } from '@tabtalk/ui/inline-feedback';
import { HelpTip } from '@tabtalk/ui/tooltip';
import { SettingControl, SettingDanger, SettingGroup, SettingItem, settingRows as r } from '../settings/setting-rows';
import { useText, useTextState } from '../ui/text';
import type { Device } from '../../../runtime/account/device-dto';
import type { TabtalkController } from '../app/use-tabtalk';
import s from '../app/tabtalk.module.css';
import i from './identity.module.css';

/** The account ID in full for checking digit by digit: the EIP-55 address on two lines of 21 characters, in groups of six. The
    copy pill confirms in place. */
function AccountIdRow({ c, address }: { c: TabtalkController; address: string }) {
  const t = useTranslations(), [copied, copy] = useCopied(c), full = accountAddress(address);
  const lines = [full.slice(0, 21), full.slice(21)];
  return <SettingControl icon={<Fingerprint size={16} />}>
    <span className={i.accountId}><VisuallyHidden>{full}</VisuallyHidden>{lines.map((line, at) => <span key={at} aria-hidden="true">{line.match(/.{1,6}/g)!.map((group, n) => <span key={n}>{group}</span>)}</span>)}</span>
    <button type="button" className={i.pill} data-copied={copied || undefined} aria-label={t('extension.copy.copyAccountId')} onClick={() => copy(full)}>{copied ? <Check size={12} strokeWidth={2.4} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}{t(copied ? 'extension.copy.copied' : 'extension.copy.copy')}</button>
  </SettingControl>;
}

function PhraseGrid({ phrase, hidden = false }: { phrase: readonly string[]; hidden?: boolean }) {
  return <ol className={i.phrase} data-hidden={hidden || undefined} aria-hidden={hidden || undefined}>{phrase.map((word, index) => <li key={index}><span>{index + 1}</span>{word}</li>)}</ol>;
}

/** Account-key actions ask for the device PIN each time; nothing stays unlocked. */
/** `auto` submits as soon as the PIN is full; only reading the phrase uses it, never an action that removes or deletes. */
function PasswordForm({ submitLabel, danger = false, auto = false, onSubmit, onCancel }: { submitLabel: string; danger?: boolean; auto?: boolean; onSubmit: (password: string) => Promise<void>; onCancel?: () => void }) {
  const t = useTranslations();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useTextState();
  const ready = password.length === PIN_LENGTH;
  async function submit(value: string) {
    if (value.length !== PIN_LENGTH || busy) return;
    setBusy(true); setError('');
    try { await onSubmit(value); } catch (cause) { setPassword(''); setError(failureText(cause)); } finally { setBusy(false); }
  }
  return <form className={s.form} onSubmit={event => { event.preventDefault(); void submit(password); }}>
    <Field label={t('extension.copy.password')} error={error}>{props => <PinInput {...props} outlined autoComplete="current-password" autoFocus value={password} disabled={busy} onValueChange={value => { setPassword(value); setError(''); if (auto && value.length === PIN_LENGTH) void submit(value); }} />}</Field>
    <div className={i.actions}>{onCancel && <Button onClick={onCancel} disabled={busy}>{t('common.cancel')}</Button>}<Button type="submit" size={onCancel ? undefined : 'lg'} variant={danger ? 'surface' : 'primary'} className={danger ? s.danger : undefined} loading={busy} loadingLabel={t('common.working')} disabled={!ready}>{submitLabel}</Button></div>
  </form>;
}

export function Security({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const text = useText();
  const live = c.live;
  const address = c.me.walletAddress;
  const [phrase, setPhrase] = useState<string[]>();
  const [revealing, setRevealing] = useState(false);
  const [shown, setShown] = useState(false);
  const [devices, setDevices] = useState<Device[]>();
  const [devicesError, setDevicesError] = useState<TextValue>('');
  const [removing, setRemoving] = useState<Device>();
  const [load, setLoad] = useState(0);
  const command = live.command;
  useEffect(() => {
    let current = true;
    command('devices').then(result => { if (current) { setDevices(result.devices); setDevicesError(''); } }, cause => { if (current) setDevicesError(failureText(cause, 'extension.copy.devicesUnavailable')); });
    return () => { current = false; };
  }, [command, load]);
  return <div className={i.page}>
    {address && <SettingGroup title={t('extension.copy.accountId')}><AccountIdRow c={c} address={address} /></SettingGroup>}
    <SettingGroup title={<>{t('extension.copy.recoveryPhrase')}<HelpTip label={t('extension.copy.phraseSafety')} content={[t('extension.copy.phraseWarningLost'), t('extension.copy.phraseWarningWallet'), t('extension.copy.phraseWarningNeverAsk')].join('\n')} /></>}>
      {phrase ? <div className={i.panel}>
        <PhraseGrid phrase={phrase} hidden={!shown} />
        <div className={i.actions}><Button onClick={() => { setPhrase(undefined); setShown(false); }}>{t('common.close')}</Button><Button variant="primary" leadingIcon={shown ? <EyeOff size={16} /> : <Eye size={16} />} onClick={() => setShown(value => !value)}>{shown ? t('extension.copy.hidePhrase') : t('extension.copy.showPhrase')}</Button></div>
      </div> : revealing ? <div className={i.panel}>
        <PasswordForm auto submitLabel={t('extension.copy.viewPhrase')} onCancel={() => setRevealing(false)} onSubmit={async password => { const result = await live.command('mnemonic-reveal', { password }); setPhrase(result.words); setRevealing(false); }} />
      </div> : <SettingItem icon={<KeyRound size={16} />} title={t('extension.copy.viewPhrase')} onClick={() => setRevealing(true)} />}
    </SettingGroup>
    {devicesError ? <section className={r.group}>
      <div className={r.head}><span>{t('extension.copy.devices')}</span></div>
      <InlineFeedback tone="error" action={{ label: t('common.retry'), onClick: () => setLoad(n => n + 1) }}>{text(devicesError)}</InlineFeedback>
    </section> : <SettingGroup title={<>{t('extension.copy.devices')}<HelpTip label={t('extension.copy.devicesHelp')} content={t('extension.copy.removeDeviceHint')} /></>}>
      {!devices ? <div className={r.row} role="status" aria-busy="true"><span className={r.icon} aria-hidden="true"><Laptop size={16} /></span><VisuallyHidden>{t('common.working')}</VisuallyHidden><span className={i.lines}><i /><i /></span></div>
        : devices.map(device => <div key={device.id} className={`${r.row} ${i.device}`}>
          <span className={r.icon} aria-hidden="true"><Laptop size={16} /></span>
          <span className={r.text}><strong className={i.deviceName} title={device.label}>{device.label}</strong><small>{t('extension.dynamic.deviceAdded', { date: pastTime(device.createdAt, localeOrEnglish(c.locale), c.now) })}</small></span>
          {device.current ? <span className={i.current}>{t('extension.copy.thisDevice')}</span> : removing?.id !== device.id && <button type="button" className={i.pill} data-tone="danger" aria-label={`${t('extension.copy.removeDevice')} ${device.label}`} onClick={() => setRemoving(device)}>{t('extension.copy.removeDevice')}</button>}
          {removing?.id === device.id && <div className={i.removal}><PasswordForm danger submitLabel={t('extension.copy.removeDevice')} onCancel={() => setRemoving(undefined)} onSubmit={async password => { await live.command('device-remove', { id: device.id, password }); setRemoving(undefined); c.setNotice(uiMessage('extension.dynamic.deviceRemoved', { name: device.label })); setLoad(n => n + 1); }} /></div>}
        </div>)}
    </SettingGroup>}
    <SettingDanger onClick={() => {
      if (c.teams.some(team => team.owner === c.data.self && team.joined)) c.setNotice(uiMessage('extension.copy.transferOwnedTeams'));
      else c.go('delete-account');
    }}>{t('extension.copy.deleteAccount')}</SettingDanger>
  </div>;
}

export function DeleteAccountForm({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  return <div className={s.form}>
    <p>{t('extension.copy.deleteAccountDescription')}</p>
    {/* The page is the confirmation: it states the consequences, and the PIN submits. A wrong PIN stays here. */}
    <PasswordForm danger submitLabel={t('extension.copy.deleteAccount')} onSubmit={async password => { await c.live.command('delete-account', { password }); c.setNotice(uiMessage('extension.copy.accountDeleted')); }} />
  </div>;
}
