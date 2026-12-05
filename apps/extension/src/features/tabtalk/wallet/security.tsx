'use client';
import { PIN_LENGTH } from '@tabtalk/shared/rules/accounts';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import { ArrowUpRight, Check, Copy, Gift, ScrollText, X, Zap } from 'lucide-react';
import { explorerLink } from '@tabtalk/shared/chain/explorer';
import { shortAddress } from '@tabtalk/shared/navigation';
import { failureText } from '@tabtalk/i18n';
import { IconButton } from '@tabtalk/ui/button';
import { PinInput } from '@tabtalk/ui/field';
import { Sheet } from '@tabtalk/ui/sheet';
import { Spinner } from '@tabtalk/ui/spinner';
import { Switch } from '@tabtalk/ui/switch';
import { SettingGroup, SettingControl, SettingItem, settingRows } from '../settings/setting-rows';
import type { TabtalkController } from '../app/use-tabtalk';
import { quickPayLimits } from '../../../domain/wallet/model';
import { Swap } from '../ui/motion-details';
import { useCopied } from '../ui/use-copied';
import { groupTabs } from './amount';
import s from './wallet.module.css';

/** Wallet settings: small payments with what it means written under the switch, then the two contracts with copy and explorer at the row's end. */
export function WalletSettings({ c }: { c: TabtalkController }) {
  const t = useTranslations(), wallet = c.live.state.wallet;
  const [enabling, setEnabling] = useState(false);
  const limits = wallet?.config && quickPayLimits(wallet.config.quickPay), deployment = wallet?.config?.deployment, token = deployment?.token, packetContract = deployment?.packetContract;
  const amounts = limits && { single: groupTabs(limits.single.toString()), daily: groupTabs(limits.daily.toString()) };
  const smallLimit = amounts ? t('extension.wallet.smallLimit', amounts) : t('extension.copy.loading'), smallWithin = amounts ? t('extension.wallet.smallWithin', amounts) : t('extension.copy.loading');
  return <div className={s.page}>
    <SettingGroup title={t('extension.wallet.paymentsGroup')}>
      <SettingControl icon={<Zap size={16} />}><Switch className={settingRows.switch} label={t('extension.wallet.smallPayments')} status={smallLimit} checked={wallet?.preferences.smallPayments ?? false} onChange={e => { if (e.currentTarget.checked) setEnabling(true); else void c.run('wallet-preferences', { smallPayments: false }); }} /></SettingControl>
    </SettingGroup>
    {(token || packetContract) && <SettingGroup title={t('extension.wallet.contractsGroup')}>
      {token && <ContractRow c={c} icon={<ScrollText size={16} />} title={t('extension.wallet.tabsContract')} address={token} copyLabel={t('extension.dynamic.copyChainContract', { chain: 'BNB Chain', address: token })} />}
      {packetContract && <ContractRow c={c} icon={<Gift size={16} />} title={t('extension.wallet.packetContract')} address={packetContract} copyLabel={t('extension.dynamic.copyChainPacketContract', { chain: 'BNB Chain', address: packetContract })} />}
    </SettingGroup>}
    {enabling && <EnableSmallPayments c={c} smallLimit={smallWithin} onClose={() => setEnabling(false)} />}
  </div>;
}

/** A contract: its name over the short address, then copy (a check in place once copied) and the explorer, each a full-size icon button. */
function ContractRow({ c, icon, title, address, copyLabel }: { c: TabtalkController; icon: ReactNode; title: string; address: string; copyLabel: string }) {
  const t = useTranslations(), [copied, copy] = useCopied(c), chainId = c.live.state.wallet?.config?.deployment?.chainId;
  const url = chainId ? explorerLink(chainId, 'address', address) : undefined;
  return <SettingItem icon={icon} title={title} detail={<span className={s.mono} title={address}>{shortAddress(address)}</span>} end={<>
    <IconButton size="sm" variant="quiet" label={copied ? t('extension.copy.copied') : copyLabel} onClick={() => copy(address)}><Swap k={copied ? 'ok' : 'copy'}>{copied ? <Check size={16} className={s.ok} /> : <Copy size={16} />}</Swap></IconButton>
    {url && <IconButton size="sm" variant="quiet" label={t('extension.wallet.viewOnExplorer')} onClick={() => void c.live.openPage(url).catch(error => c.setNotice(failureText(error)))}><ArrowUpRight size={16} /></IconButton>}
  </>} />;
}

/** Turning small payments on: what it allows and risks, then the local password; six digits turn it on, as the payment pad pays. */
function EnableSmallPayments({ c, smallLimit, onClose }: { c: TabtalkController; smallLimit: string; onClose: () => void }) {
  const t = useTranslations(), [password, setPassword] = useState(''), [busy, setBusy] = useState(false), submitted = useRef('');
  useEffect(() => {
    if (password.length < PIN_LENGTH) { submitted.current = ''; return; }
    if (busy || submitted.current === password) return;
    submitted.current = password; setBusy(true);
    void c.run('wallet-preferences', { smallPayments: true, password }).then(result => { if (result !== undefined) onClose(); }).finally(() => { setPassword(''); setBusy(false); });
  }, [password, busy, c, onClose]);
  return <Sheet open onOpenChange={open => { if (!open) onClose(); }} boundarySelector="[data-tabtalk-app]" aria-labelledby="small-payments-title"><div className={`${s.page} ${s.sheetContent} ${s.enableSheet}`}>
    <header className={s.sheetHead}><span /><h2 id="small-payments-title">{t('extension.wallet.enableSmallPayments')}</h2><IconButton size="sm" variant="quiet" label={t('common.cancel')} onClick={onClose}><X size={18} /></IconButton></header>
    <ul className={s.consequences}><li>{smallLimit}</li><li>{t('extension.wallet.smallDevice')}</li><li>{t('extension.wallet.smallOff')}</li></ul>
    <div className={s.enablePin}>
      <span>{t('extension.wallet.enablePin')}</span>
      <PinInput outlined aria-label={t('extension.wallet.password')} value={password} onValueChange={setPassword} autoComplete="off" autoFocus data-autofocus disabled={busy} />
      <span className={s.enableBusy} aria-live="polite">{busy && <Spinner size={14} />}</span>
    </div>
  </div></Sheet>;
}
