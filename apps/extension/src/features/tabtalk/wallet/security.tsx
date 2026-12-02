'use client';
import { PIN_LENGTH } from '@tabtalk/shared/rules/accounts';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { ArrowUpRight, Gift, ScrollText, Zap } from 'lucide-react';
import { explorerLink } from '@tabtalk/shared/chain/explorer';
import { Action } from '../ui/primitives';
import { AddressCopy } from '@tabtalk/ui/address-copy';
import { ChainLogo } from '../assets/chain-identity';
import { failureText, message as uiMessage } from '@tabtalk/i18n';
import { Button } from '@tabtalk/ui/button';
import { PinInput } from '@tabtalk/ui/field';
import { Switch } from '@tabtalk/ui/switch';
import { SettingGroup, SettingControl, SettingItem, settingRows } from '../settings/setting-rows';
import type { TabtalkController } from '../app/use-tabtalk';
import { quickPayLimits } from '../../../domain/wallet/model';
import { groupTabs } from './amount';
import s from './wallet.module.css';

export function WalletSettings({ c }: { c: TabtalkController }) {
  const t = useTranslations(), wallet = c.live.state.wallet;
  const [enabling, setEnabling] = useState(false), [password, setPassword] = useState(''), [busy, setBusy] = useState(false);
  const limits = wallet?.config && quickPayLimits(wallet.config.quickPay), deployment = wallet?.config?.deployment, token = deployment?.token, packetContract = deployment?.packetContract;
  const chainIcon = deployment?.chainId === 56 || deployment?.chainId === 97 ? <ChainLogo chain="BNB Chain" /> : undefined;
  const contract = (address: string, label: string, ariaLabel: string) => {
    const url = deployment && explorerLink(deployment.chainId, 'address', address);
    return <span className={s.contract}><AddressCopy address={address} label={label} ariaLabel={ariaLabel} icon={chainIcon} onCopy={copied} />
      {url && <Action label={t('extension.wallet.viewOnExplorer')} onClick={() => void c.live.openPage(url).catch(error => c.setNotice(failureText(error)))}><ArrowUpRight /></Action>}</span>;
  };
  const copied = (ok: boolean) => { if (!ok) c.setNotice(uiMessage('extension.copy.copyFailed')); };
  async function confirm() {
    if (busy || password.length !== PIN_LENGTH) return; setBusy(true);
    try { if (await c.run('wallet-preferences', { smallPayments: true, password }) !== undefined) setEnabling(false); }
    finally { setPassword(''); setBusy(false); }
  }
  return <div className={s.page}><SettingGroup><SettingControl icon={<Zap size={16} />}><Switch className={settingRows.switch} label={t('extension.wallet.smallPayments')} checked={wallet?.preferences.smallPayments ?? false} help={{ label: t('extension.wallet.smallPayments'), content: limits ? t('extension.wallet.smallLimit', { single: groupTabs(limits.single.toString()), daily: groupTabs(limits.daily.toString()) }) : t('extension.copy.loading') }} onChange={e => { if (e.currentTarget.checked) { setEnabling(true); setPassword(''); } else void c.run('wallet-preferences', { smallPayments: false }); }} /></SettingControl>{token && <SettingItem icon={<ScrollText size={16} />} title={t('extension.wallet.tabsContract')} end={contract(token, t('extension.copy.copyContract'), t('extension.dynamic.copyChainContract', { chain: 'BNB Chain', address: token }))} />}{packetContract && <SettingItem icon={<Gift size={16} />} title={t('extension.wallet.packetContract')} end={contract(packetContract, t('extension.copy.copyPacketContract'), t('extension.dynamic.copyChainPacketContract', { chain: 'BNB Chain', address: packetContract }))} />}</SettingGroup>{enabling && <><h2>{t('extension.wallet.smallPayments')}</h2><PinInput outlined aria-label={t('extension.wallet.password')} value={password} onValueChange={setPassword} autoComplete="off" /><div className={s.actions}><Button onClick={() => { setEnabling(false); setPassword(''); }}>{t('common.cancel')}</Button><Button variant="primary" loading={busy} disabled={password.length !== PIN_LENGTH} onClick={() => void confirm()}>{t('common.confirm')}</Button></div></>}</div>;
}
