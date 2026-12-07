'use client';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { localeOrEnglish, shortDateTime } from '@tabtalk/i18n';
import { shortAddress } from '@tabtalk/shared/navigation';
import { explorerLink } from '@tabtalk/shared/chain/explorer';
import { AlertTriangle, ArrowUpRight, Check, ChevronRight, Clock, Copy, RotateCcw, X } from 'lucide-react';
import { Button } from '@tabtalk/ui/button';
import type { TabtalkController } from '../app/use-tabtalk';
import type { WalletPayment } from '../../../domain/wallet/model';
import type { WalletRecovery } from '../../../runtime/wallet/controller';
import { personFor } from '../../../domain/account/model';
import { Token } from '../ui/primitives';
import { Swap } from '../ui/motion-details';
import { useCopied } from '../ui/use-copied';
import { TabsAmount } from './amount';
import { recordLabels, recoveryView } from './recovery-state';
import { ChunkedAddress, SectionHead, StatusPill, type FundsTone } from './funds-ui';
import { TABS, openPayment, usePaymentRequest } from './payment-sheet';
import s from './wallet.module.css';

type RecoveryItem = WalletRecovery['items'][number];

/** Failed or expired operations the person has acknowledged on this device; the service ledger is unchanged. */
const acknowledged = new Set<string>(), ackListeners = new Set<() => void>();
let ackVersion = 0;
function acknowledge(orderId: string) { acknowledged.add(orderId); ackVersion++; for (const listener of ackListeners) listener(); }
function useAcknowledged() { useSyncExternalStore(listener => { ackListeners.add(listener); return () => { ackListeners.delete(listener); }; }, () => ackVersion, () => ackVersion); return acknowledged; }

/** The payment this panel is still settling, if any: signed and on its way, not yet confirmed, failed or lapsed. */
export const settlingPayment = (payment: WalletPayment | undefined) => payment && !['review', 'password', 'confirmed', 'expired', 'failed'].includes(payment.phase) ? payment : undefined;

/** What is still in progress, every operation one card with its status, one sentence and one action; the open payment comes first. */
export function WalletInProgress({ c }: { c: TabtalkController }) {
  const t = useTranslations(), wallet = c.live.state.wallet, command = c.live.command;
  const recovery = wallet?.recovery, accountId = c.live.state.account?.id, hidden = useAcknowledged();
  const requests = usePaymentRequest(c, c.screen);
  const [busy, setBusy] = useState<string>(), [errors, setErrors] = useState<Record<string, boolean>>({});
  const [owner, setOwner] = useState({ accountId, screen: c.screen });
  if (owner.accountId !== accountId || owner.screen !== c.screen) {
    setOwner({ accountId, screen: c.screen }); setBusy(undefined); setErrors({});
  }
  useEffect(() => { void command('wallet-recovery', {}).catch(() => {}); }, [command, accountId]);
  async function act(orderId: string, resume: boolean) {
    if (busy) return;
    const request = requests.capture();
    if (!request.isCurrent()) return;
    setBusy(orderId); setErrors(value => ({ ...value, [orderId]: false }));
    try {
      if (resume) {
        const payment = await command('wallet-recovery-resume', { orderId });
        if (!request.isCurrent()) { request.discard(payment.id); return; }
        openPayment(payment.id);
      }
      else await command('wallet-recovery-check', { orderId });
    } catch { if (request.isCurrent()) setErrors(value => ({ ...value, [orderId]: true })); }
    finally { if (request.isMounted()) setBusy(undefined); }
  }
  const settling = settlingPayment(wallet?.payment);
  // The open payment is drawn from the panel; its own ledger row would only repeat it.
  const items = recovery?.items.filter(item => item.order.id !== settling?.order.id && !hidden.has(item.order.id)) ?? [];
  const occupied = wallet?.payment && !['confirmed', 'failed', 'expired'].includes(wallet.payment.phase);
  if (!settling && !recovery?.error && !items.length) return null;
  const count = items.length + (settling ? 1 : 0);
  return <section className={s.progress} aria-label={t('extension.wallet.inProgress', { count })}>
    <SectionHead end={items.length || recovery?.error ? <Button size="sm" variant="quiet" leadingIcon={<RotateCcw size={14} />} loading={recovery?.loading} onClick={() => void c.run('wallet-recovery', {})}>{t('extension.wallet.refreshAll')}</Button> : undefined}>{t('extension.wallet.inProgress', { count })}</SectionHead>
    {recovery?.error && <p className={s.error} role="alert">{t('extension.wallet.recoveryUnavailable')}</p>}
    {settling && <SettlingCard c={c} payment={settling} />}
    {items.map(item => <RecoveryCard key={item.order.id} c={c} item={item} busy={busy} error={errors[item.order.id]} occupied={!!occupied} onAct={resume => void act(item.order.id, resume)} />)}
    {recovery?.nextCursor && <Button disabled={recovery.loading} onClick={() => void c.run('wallet-recovery', { more: true })}>{t('extension.wallet.more')}</Button>}
  </section>;
}

/** The kind and amount, then to whom and when; the status pill closes the row. */
function OperationHead({ c, kind, amount, line, pill }: { c: TabtalkController; kind: keyof typeof recordLabels; amount: string; line: ReactNode; pill: ReactNode }) {
  const t = useTranslations();
  return <div className={s.opHead}>
    <Token view={TABS} size="md" />
    <span className={s.opText}><strong>{t(recordLabels[kind])} · <TabsAmount value={amount} hidden={c.live.state.wallet?.preferences.hideAmounts} /></strong><small>{line}</small></span>
    {pill}
  </div>;
}

/** Who a settling payment goes to, in a few words. */
function payeeLine(c: TabtalkController, t: ReturnType<typeof useTranslations>, payment: WalletPayment) {
  const input = payment.input;
  if (input.kind === 'transfer' && 'recipientId' in input) return t('extension.wallet.transferTo', { name: personFor(c.people, input.recipientId, t('common.member')).name });
  if (input.kind === 'packet') return t('extension.wallet.packetShares', { count: input.packet.count });
  return t('extension.wallet.transferToAddress', { address: shortAddress(payment.order.recipient) });
}

/** The payment this panel holds, while it settles: where it is on the three stages, and a tap opens its sheet. */
function SettlingCard({ c, payment }: { c: TabtalkController; payment: WalletPayment }) {
  const t = useTranslations();
  const checking = payment.phase === 'pending' && (Boolean(payment.error) || payment.retrying === 'unclear');
  const at = payment.phase === 'signing' ? 0 : payment.phase === 'submitting' ? 1 : 2;
  const stage = checking ? 'extension.wallet.stageChecking' : at === 0 ? 'extension.wallet.signing' : at === 1 ? 'extension.wallet.stageSending' : 'extension.wallet.stageWaiting';
  return <button type="button" className={s.op} data-tone={checking ? 'unknown' : 'pending'} onClick={() => openPayment(payment.id)}>
    <OperationHead c={c} kind={payment.order.kind} amount={payment.order.amount} line={payeeLine(c, t, payment)}
      pill={<StatusPill tone={checking ? 'unknown' : 'pending'} icon={checking ? <AlertTriangle /> : undefined}>{t(checking ? 'extension.wallet.checkingResult' : 'extension.wallet.processing')}</StatusPill>} />
    <span className={s.opTrack}>
      <span className={s.mini} aria-hidden="true">{[0, 1, 2].map(index => <i key={index} data-state={index < at ? 'done' : index === at ? 'current' : undefined} />)}</span>
      <span className={s.opStage}><Swap k={stage}>{t(stage)}</Swap></span>
      <ChevronRight size={16} aria-hidden="true" />
    </span>
  </button>;
}

const toneIcon: Partial<Record<FundsTone, ReactNode>> = { unknown: <AlertTriangle />, failed: <X />, done: <Check />, closed: undefined };

/** One unfinished operation from the service ledger: a coloured status, one sentence, one action; the long identifiers fold into Details. */
function RecoveryCard({ c, item, busy, error, occupied, onAct }: { c: TabtalkController; item: RecoveryItem; busy?: string; error?: boolean; occupied: boolean; onAct: (resume: boolean) => void }) {
  const t = useTranslations(), locale = localeOrEnglish(useLocale()), wallet = c.live.state.wallet;
  const view = recoveryView(item), hash = item.relay?.transactionHash ?? item.order.transactionHash ?? undefined;
  const deployment = wallet?.config?.deployment, url = hash && deployment ? explorerLink(deployment.chainId, 'tx', hash) : undefined;
  const icon = view.label === 'recoveryExpired' ? <Clock /> : toneIcon[view.tone];
  const id = item.order.id, rich = { b: (chunks: ReactNode) => <b>{chunks}</b> };
  const action = view.action === 'review'
    ? <Button size="sm" variant="primary" disabled={!!busy || occupied || wallet?.availability !== 'ready'} loading={busy === id} onClick={() => onAct(true)}>{t('extension.wallet.recoveryReview')}</Button>
    : view.action === 'explorer' && url ? <Button size="sm" variant="surface" onClick={() => void c.live.openPage(url).catch(() => {})}>{t('extension.wallet.viewOnExplorer')}<ArrowUpRight size={14} aria-hidden="true" /></Button>
    : view.action === 'acknowledge' ? <Button size="sm" variant="surface" onClick={() => acknowledge(id)}>{t('extension.start.gotIt')}</Button>
    : <Button size="sm" variant="surface" leadingIcon={<RotateCcw size={14} />} disabled={!!busy} loading={busy === id} onClick={() => onAct(false)}>{t('extension.wallet.checkStatus')}</Button>;
  return <article className={s.op} data-tone={view.tone}>
    <OperationHead c={c} kind={item.order.kind} amount={item.order.amount} line={<span className={s.opMeta}><span>{t('extension.wallet.transferToAddress', { address: shortAddress(item.order.recipient) })}</span><span>{shortDateTime(new Date(item.order.createdAt), locale)}</span></span>}
      pill={<StatusPill tone={view.tone} icon={icon}>{t(`extension.wallet.${view.label}`)}</StatusPill>} />
    <p className={s.opLine}>{'rich' in view.line ? t.rich(`extension.wallet.${view.line.rich}`, rich) : t(`extension.wallet.${view.line.plain}`)}</p>
    {error && <p className={s.error} role="alert">{t('extension.wallet.recoveryUnavailable')}</p>}
    <div className={s.opFoot}>
      <details className={s.disclosure}><summary>{t('extension.copy.details')}</summary>
        <dl className={s.opFacts}>
          <div data-stack><dt>{t('extension.wallet.externalAddress')}</dt><dd><ChunkedAddress address={item.order.recipient} /></dd></div>
          <div><dt>{t('extension.wallet.orderId')}</dt><dd><CopyValue c={c} value={id} /></dd></div>
          {hash && <div><dt>{t('extension.wallet.transaction')}</dt><dd><CopyValue c={c} value={hash} /></dd></div>}
        </dl>
      </details>
      {action}
    </div>
  </article>;
}

/** A long identifier, shortened, that copies in full and says so in place. */
function CopyValue({ c, value }: { c: TabtalkController; value: string }) {
  const t = useTranslations(), [copied, copy] = useCopied(c);
  return <button type="button" className={s.copyValue} data-copied={copied || undefined} title={value} aria-label={`${t('extension.copy.copy')} ${value}`} onClick={() => copy(value)}>
    <span className={s.mono}>{shortAddress(value)}</span><Swap k={copied ? 'ok' : 'copy'}>{copied ? <span className={s.copiedText}><Check />{t('extension.copy.copied')}</span> : <Copy />}</Swap>
  </button>;
}
