'use client';
import { PIN_LENGTH } from '@tabtalk/shared/rules/accounts';
import { CHAIN_RULES } from '@tabtalk/shared/rules/wallet';
import { SECOND_MS } from '@tabtalk/shared/units';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, ArrowLeft, ArrowUpRight, Check, Clock, Copy, RotateCcw, WifiOff, X } from 'lucide-react';
import { errorMessage } from '@tabtalk/i18n';
import { explorerLink } from '@tabtalk/shared/chain/explorer';
import { shortAddress } from '@tabtalk/shared/navigation';
import { Button, IconButton } from '@tabtalk/ui/button';
import { PinInput } from '@tabtalk/ui/field';
import { Sheet } from '@tabtalk/ui/sheet';
import { Spinner } from '@tabtalk/ui/spinner';
import { parseTabs, terminalPayment, type WalletPayment } from '../../../domain/wallet/model';
import { personFor, type Person } from '../../../domain/account/model';
import type { Viewing } from '../../../domain/assets/model';
import { roomPerson } from '../rooms/rooms';
import type { TabtalkController } from '../app/use-tabtalk';
import { useText } from '../ui/text';
import { PersonAvatar, Token } from '../ui/primitives';
import { DrawnCheck, Fit, Rise, Step, Swap } from '../ui/motion-details';
import { WaitNote, useSlow } from '../ui/wait';
import { useCopied } from '../ui/use-copied';
import { ChunkedAddress, NoteCard } from './funds-ui';
import { TabsAmount, formatTabs, groupTabs } from './amount';
import { quotaResetText } from './quota';
import { recordLabels } from './recovery-state';
import s from './payment.module.css';

export const TABS = { id: 'tabs', name: 'TABS', kind: 'asset', url: '', color: '#7B4DF5', logo: '/brand/tabs-coin.svg' } as Viewing;

/**
 * One sheet carries every payment, from wherever it starts: a transfer begins with who and how much; tips, packets,
 * claims and recoveries arrive already quoted. The flow then reads Confirm → In progress → Done in place, never leaving the screen.
 */
type SheetState = { open: false; session: number } | { open: true; accountId: string; session: number; mode: 'transfer' | 'payment'; recipientId?: string; owned?: string; onDone?: () => void };
let current: SheetState = { open: false, session: 0 };
let paymentSession: { accountId: string } | undefined;
/** How long an opened payment sheet waits for its quoted payment to reach the panel state. */
const PAYMENT_ARRIVAL_MS = 5 * SECOND_MS;
const listeners = new Set<() => void>();
function update(next: SheetState) { current = next; for (const listener of listeners) listener(); }
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
function useSheetState() { return useSyncExternalStore(subscribe, () => current, () => current); }
/** Presentation belongs to the mounted account session; runtime payments settle independently. */
export function usePaymentSession(accountId: string | undefined) {
  useLayoutEffect(() => {
    const owner = accountId ? { accountId } : undefined;
    paymentSession = owner;
    update({ open: false, session: current.session + 1 });
    return () => {
      if (paymentSession !== owner) return;
      paymentSession = undefined;
      update({ open: false, session: current.session + 1 });
    };
  }, [accountId]);
}
/** Starts a transfer; with a recipient the sheet opens on the amount for that teammate. */
export function openTransfer(recipientId?: string) { if (paymentSession) update({ open: true, accountId: paymentSession.accountId, session: current.session + 1, mode: 'transfer', recipientId }); }
/** Shows the payment the wallet already holds (quoted, settling or finished); `onDone` runs once it is confirmed and closed. */
export function openPayment(paymentId: string, onDone?: () => void) { if (paymentSession) update({ open: true, accountId: paymentSession.accountId, session: current.session + 1, mode: 'payment', owned: paymentId, onDone }); }
function own(paymentId: string | undefined, sheet: SheetState) { if (current.open && current === sheet) update({ ...current, owned: paymentId }); }

/** Async reviews may update only their initiating account, view and sheet opening. */
export function usePaymentRequest(c: TabtalkController, context: string) {
  const lifetime = useRef<object | undefined>(undefined);
  const accountId = c.live.state.account?.id;
  useLayoutEffect(() => { lifetime.current = {}; return () => { lifetime.current = undefined; }; }, [accountId, context]);
  return {
    cancel: () => { lifetime.current = undefined; },
    capture: () => {
      const mounted = lifetime.current, owner = paymentSession, session = current.session;
      const isMounted = () => !!mounted && lifetime.current === mounted && !!owner && paymentSession === owner && owner.accountId === accountId;
      return {
        isMounted,
        isCurrent: () => isMounted() && current.session === session,
        discard: (paymentId: string) => { if (accountId) void c.live.command('wallet-dismiss', { accountId, paymentId }).catch(() => {}); },
      };
    },
  };
}

type FlowStep = 'compose' | 'confirm' | 'busy' | 'done' | 'failed';
/** A signed payment whose window lapsed proves nothing about its signature, so it stays in the settling step and is only ever checked. */
const lapsedSigned = (payment: WalletPayment) => payment.phase === 'expired' && Boolean(payment.signed);
const stepOf = (payment: WalletPayment): FlowStep => payment.phase === 'review' || payment.phase === 'password' ? 'confirm' : payment.phase === 'confirmed' ? 'done' : lapsedSigned(payment) ? 'busy' : payment.phase === 'failed' || payment.phase === 'expired' ? 'failed' : 'busy';
const ORDER: Record<FlowStep, number> = { compose: 0, confirm: 1, busy: 2, done: 3, failed: 3 };

export function PaymentSheet({ c }: { c: TabtalkController }) {
  const sheet = useSheetState(), payment = c.live.state.wallet?.payment, command = c.live.command;
  const visible = sheet.open && sheet.accountId === c.live.state.account?.id && c.live.state.authenticated;
  useEffect(() => { if (visible) void command('wallet-reconcile', {}).catch(() => {}); }, [command, visible, sheet.session]);
  const owned = visible && sheet.owned && payment?.id === sheet.owned ? payment : undefined;
  // A review's reply can land before the state patch that carries its payment, so the sheet waits for that payment.
  const arrived = useRef<number | undefined>(undefined);
  useEffect(() => { if (owned) arrived.current = sheet.session; }, [owned, sheet.session]);
  // A payment-mode sheet whose payment is gone (dismissed elsewhere, account changed) or never arrives has nothing to show.
  useEffect(() => {
    if (current !== sheet || !sheet.open || sheet.mode !== 'payment' || owned) return;
    if (arrived.current === sheet.session) { update({ open: false, session: sheet.session }); return; }
    const timer = setTimeout(() => { if (current === sheet) update({ open: false, session: sheet.session }); }, PAYMENT_ARRIVAL_MS);
    return () => clearTimeout(timer);
  }, [sheet, owned]);
  function close() {
    if (!sheet.open || current !== sheet) return;
    // Nothing is signed before Pay, so leaving a quote discards it; a payment already on its way keeps settling on its own.
    if (owned && (terminalPayment(owned.phase) || owned.phase === 'review' || owned.phase === 'password')) void c.run('wallet-dismiss', { accountId: sheet.accountId, paymentId: owned.id });
    update({ open: false, session: sheet.session + 1 });
    if (owned?.phase === 'confirmed') sheet.onDone?.();
  }
  // Until its payment arrives, a payment-mode sheet stays down rather than flash the transfer form.
  const shown = visible && (sheet.mode !== 'payment' || !!owned);
  return <Sheet open={shown} onOpenChange={open => { if (!open) close(); }} boundarySelector="[data-tabtalk-app]" aria-labelledby="payment-title" className={s.sheet}>
    {shown && <PaymentFlow key={sheet.session} c={c} sheet={sheet} mode={sheet.mode} initialRecipient={sheet.recipientId} payment={owned} onClose={close} />}
  </Sheet>;
}

function PaymentFlow({ c, sheet, mode, initialRecipient, payment, onClose }: { c: TabtalkController; sheet: Extract<SheetState, { open: true }>; mode: 'transfer' | 'payment'; initialRecipient?: string; payment?: WalletPayment; onClose: () => void }) {
  const t = useTranslations();
  const step: FlowStep = payment ? stepOf(payment) : 'compose';
  // A payment that fails after the sheet showed its stages fails in place: the track stays and the stage it reached turns red.
  const [reached, setReached] = useState<{ id: string; at: number }>();
  const stage = payment ? STAGES.indexOf(payment.phase as typeof STAGES[number]) : -1;
  if (payment && stage >= 0 && (reached?.id !== payment.id || reached.at !== stage)) setReached({ id: payment.id, at: stage });
  const failedAt = payment && step === 'failed' && reached?.id === payment.id ? reached.at : undefined;
  const [seen, setSeen] = useState({ step, dir: 1 });
  if (seen.step !== step) setSeen({ step, dir: ORDER[step] < ORDER[seen.step] ? -1 : 1 });
  const [draft, setDraft] = useState<Draft>({ to: 'mate', recipient: initialRecipient ?? '', address: '', amount: '' });
  const back = mode === 'transfer' && step === 'confirm' ? () => { own(undefined, sheet); if (payment) void c.run('wallet-dismiss', { accountId: sheet.accountId, paymentId: payment.id }); }
    : mode === 'transfer' && step === 'compose' && !initialRecipient && draft.to === 'mate' && draft.recipient ? () => setDraft(value => ({ ...value, recipient: '' })) : undefined;
  const title = step === 'compose' ? t('extension.wallet.transfer') : payment ? t(titleKey(payment, step)) : '';
  return <>
    <header className={s.head}>
      {back ? <IconButton size="sm" variant="quiet" label={t('common.back')} onClick={back}><ArrowLeft size={18} /></IconButton> : <span />}
      <h2 id="payment-title" role="status"><Swap k={title}>{title}</Swap></h2>
      <IconButton size="sm" variant="quiet" label={t('common.close')} onClick={onClose}><X size={18} /></IconButton>
    </header>
    <Fit><Step k={failedAt === undefined ? step : 'busy'} dir={seen.dir} className={s.step}>
      {step === 'compose' && <Compose c={c} sheet={sheet} draft={draft} setDraft={setDraft} fixed={Boolean(initialRecipient)} />}
      {payment && step !== 'compose' && <Settle c={c} payment={payment} step={step} failedAt={failedAt} onClose={onClose} onRestart={mode === 'transfer' ? () => { own(undefined, sheet); if (payment) void c.run('wallet-dismiss', { accountId: sheet.accountId, paymentId: payment.id }); } : undefined} />}
    </Step></Fit>
  </>;
}
function titleKey(payment: WalletPayment, step: FlowStep) {
  if (step === 'done') return 'extension.wallet.confirmed';
  if (step === 'failed') return payment.phase === 'expired' ? 'extension.wallet.quoteExpired' : 'extension.wallet.failedTitle';
  // While it settles the title names the payment; the line under the hero carries the progress.
  if (step === 'busy') return recordLabels[payment.order.kind];
  return ({ transfer: 'extension.wallet.confirmTransfer', tip: 'extension.wallet.confirmTip', packet: 'extension.wallet.confirmPacket' } as const)[payment.order.kind];
}

type Draft = { to: 'mate' | 'address'; recipient: string; address: string; amount: string };

/** transfer: who (a teammate, or any address), then the amount, large. The balance is fetched again as the sheet opens. */
function Compose({ c, sheet, draft, setDraft, fixed }: { c: TabtalkController; sheet: SheetState; draft: Draft; setDraft: (update: (value: Draft) => Draft) => void; fixed: boolean }) {
  const t = useTranslations(), text = useText(), wallet = c.live.state.wallet, command = c.live.command;
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const requests = usePaymentRequest(c, String(sheet.session));
  useEffect(() => { void command('wallet-refresh', {}).catch(() => {}); }, [command]);
  const mates = c.people.filter(person => person.id !== c.data.self && c.team.memberIds.includes(person.id));
  const decimals = wallet?.config?.deployment?.decimals ?? 18, balance = wallet?.balance?.balance;
  let value: bigint | undefined; try { value = draft.amount ? parseTabs(draft.amount, decimals) : undefined; } catch { value = undefined; }
  const minimum = BigInt(CHAIN_RULES.minPayment) * 10n ** BigInt(decimals);
  const amountError = draft.amount && (value === undefined || value < minimum) ? t('extension.wallet.invalidAmount') : value !== undefined && balance !== undefined && value > BigInt(balance) ? t('extension.wallet.insufficient') : undefined;
  const person = draft.to === 'mate' && draft.recipient ? personFor(c.people, draft.recipient, t('common.member')) : undefined;
  const target = draft.to === 'mate' ? draft.recipient : draft.address;
  const set = (patch: Partial<Draft>) => { setError(''); setDraft(value => ({ ...value, ...patch })); };
  async function next() {
    if (!wallet || busy || value === undefined || value < minimum || amountError) return;
    const request = requests.capture();
    setBusy(true); setError('');
    try {
      const input = draft.to === 'address' ? { kind: 'transfer' as const, recipient: draft.address, amount: value.toString() } : { kind: 'transfer' as const, teamId: c.current, recipientId: draft.recipient, amount: value.toString() };
      const quoted = await command('wallet-review', { input });
      if (quoted) { if (request.isCurrent()) own(quoted.id, sheet); else request.discard(quoted.id); }
    } catch (failure) { if (request.isCurrent()) setError(text(errorMessage(failure))); }
    finally { if (request.isCurrent()) setBusy(false); }
  }
  if (draft.to === 'mate' && !draft.recipient) return <>
    <Segment value={draft.to} onChange={to => set({ to })} />
    {mates.length ? <div className={s.list}>{mates.map(mate => <button key={mate.id} type="button" className={s.line} onClick={() => set({ recipient: mate.id })}>
      <PersonAvatar person={mate} size="sm" /><span className={s.lineText}><strong>{mate.name}</strong>{mate.walletAddress && <small className={s.mono} title={mate.walletAddress}>{shortAddress(mate.walletAddress)}</small>}</span>
    </button>)}</div> : <p className={s.empty}>{t('extension.wallet.noTeammates')}</p>}
  </>;
  return <>
    {!fixed && <Segment value={draft.to} onChange={to => set({ to })} />}
    {person ? <div className={s.recipient}><PersonAvatar person={person} size="md" /><span className={s.lineText}><strong>{person.name}</strong><small>{person.walletAddress ? <span className={s.mono} title={person.walletAddress}>{shortAddress(person.walletAddress)}</span> : c.team.name}</small></span></div>
      : <label className={s.addressField}><span>{t('extension.wallet.externalAddress')}</span><input autoComplete="off" spellCheck={false} value={draft.address} onChange={event => set({ address: event.target.value.trim() })} placeholder="0x" autoFocus data-autofocus /></label>}
    <AmountBox c={c} value={draft.amount} onChange={amount => set({ amount })} error={error || amountError} autoFocus={Boolean(person)} />
    <Button className={s.primary} variant="primary" size="lg" loading={busy} disabled={!target || !draft.amount || Boolean(amountError) || wallet?.availability !== 'ready'} onClick={() => void next()}>{t('extension.wallet.next')}</Button>
  </>;
}
function Segment({ value, onChange }: { value: Draft['to']; onChange: (value: Draft['to']) => void }) {
  const t = useTranslations();
  return <div className={s.segment} role="radiogroup" aria-label={t('extension.wallet.recipient')}>{(['mate', 'address'] as const).map(option => <button key={option} type="button" role="radio" aria-checked={value === option} onClick={() => onChange(option)}>{t(option === 'mate' ? 'extension.room.mate' : 'extension.wallet.toAddress')}</button>)}</div>;
}

/**
 * The amount, large, with the token beside it; below, what it is worth (or `note`, what the amount means) and what is available. It shakes on
 * an error. `label` names the amount above it when the same box is used for a total or a share.
 */
export function AmountBox({ c, value, onChange, error, autoFocus, label, note, decimals = 18 }: { c: TabtalkController; value: string; onChange: (value: string) => void; error?: string; autoFocus?: boolean; label?: ReactNode; note?: ReactNode; decimals?: number }) {
  const t = useTranslations(), reduced = useReducedMotion(), wallet = c.live.state.wallet, balance = wallet?.balance?.balance;
  return <motion.div className={s.amountBox} data-error={error ? true : undefined} animate={error && !reduced ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }} transition={{ duration: .36 }}>
    {label && <span className={s.amountLabel}>{label}</span>}
    <label className={s.amountTop}>
      <input className={s.amountField} inputMode="decimal" placeholder="0" aria-label={t('extension.wallet.amount')} value={value} onChange={event => onChange(event.target.value.replace(/[^\d.]/g, ''))} autoFocus={autoFocus} data-autofocus={autoFocus || undefined} />
      <span className={s.unit}><Token view={TABS} size="sm" />TABS</span>
    </label>
    <div className={s.amountFoot}>
      <Swap k={error ?? 'ok'}><span data-error={error ? true : undefined}>{error ?? note ?? (value && wallet?.price ? <UsdValue c={c} value={value} /> : ' ')}</span></Swap>
      {balance !== undefined && <span className={s.available}>{t('extension.wallet.available', { amount: groupTabs(formatTabs(balance, decimals)) })}<button type="button" className={s.max} onClick={() => onChange(formatTabs(balance, decimals))}>{t('extension.wallet.max')}</button></span>}
    </div>
  </motion.div>;
}
function UsdValue({ c, value }: { c: TabtalkController; value: string }) {
  const price = c.live.state.wallet?.price, decimals = c.live.state.wallet?.config?.deployment?.decimals ?? 18;
  let amount: bigint; try { amount = parseTabs(value, decimals); } catch { return <>{' '}</>; }
  if (!price || BigInt(price.denominator) <= 0n) return <>{' '}</>;
  const cents = amount * BigInt(price.numerator) * 100n / (10n ** BigInt(decimals) * BigInt(price.denominator));
  return <>≈ ${(cents / 100n).toLocaleString('en-US')}.{(cents % 100n).toString().padStart(2, '0')}</>;
}

/** Who a payment goes to, as the hero shows it: a person, or an address behind a wallet glyph. */
function usePayee(c: TabtalkController, payment: WalletPayment): { person?: Person; line: string; done: string } {
  const t = useTranslations(), input = payment.input;
  const tipLine = input.kind === 'tip' ? c.live.state.rooms.current?.messages.find(item => item.id === input.messageId) : undefined;
  if (tipLine) { const person = roomPerson(c, tipLine.author, t('common.member')); return { person, line: t('extension.wallet.tipTo', { name: person.name }), done: t('extension.wallet.tippedTo', { name: person.name }) }; }
  if (input.kind === 'transfer' && 'recipientId' in input) { const person = personFor(c.people, input.recipientId, t('common.member')); return { person, line: t('extension.wallet.transferTo', { name: person.name }), done: t('extension.wallet.sentTo', { name: person.name }) }; }
  if (input.kind === 'transfer') return { line: t('extension.wallet.transferToAddress', { address: shortAddress(input.recipient) }), done: t('extension.wallet.sentToAddress', { address: shortAddress(input.recipient) }) };
  // A tip whose line has since left the room still names what it is.
  if (input.kind === 'tip') return { line: t('extension.wallet.tip'), done: t('extension.wallet.tip') };
  return { line: t('extension.wallet.packetShares', { count: input.packet.count }), done: t('extension.wallet.packetSent') };
}

/** Seconds left on a quote, ticking once a second while it is on screen. */
function QuoteLeft({ expiresAt }: { expiresAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), SECOND_MS); return () => clearInterval(timer); }, []);
  const left = Math.max(0, Math.floor((expiresAt - now) / SECOND_MS));
  return <>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</>;
}

/** The transaction once it has one: shortened, copied in place, and opened on the explorer. */
function TransactionRow({ c, hash }: { c: TabtalkController; hash: string }) {
  const t = useTranslations(), [copied, copy] = useCopied(c), chainId = c.live.state.wallet?.config?.deployment?.chainId;
  const url = chainId ? explorerLink(chainId, 'tx', hash) : undefined;
  return <dl className={s.facts}><div><dt>{t('extension.wallet.transaction')}</dt><dd className={s.hashCell}>
    <span className={s.mono} title={hash}>{shortAddress(hash)}</span>
    <button type="button" className={s.linkButton} data-copied={copied || undefined} aria-label={t('extension.copy.copy')} onClick={() => copy(hash)}><Swap k={copied ? 'ok' : 'copy'}>{copied ? <Check /> : <Copy />}</Swap></button>
    {url && <button type="button" className={s.linkButton} onClick={() => void c.live.openPage(url).catch(() => {})}>BscScan<ArrowUpRight /></button>}
  </dd></div></dl>;
}

function Settle({ c, payment, step, failedAt, onClose, onRestart }: { c: TabtalkController; payment: WalletPayment; step: FlowStep; failedAt?: number; onClose: () => void; onRestart?: () => void }) {
  const t = useTranslations(), locale = useLocale(), text = useText(), reduced = useReducedMotion();
  const [password, setPassword] = useState(''), [busy, setBusy] = useState(false), [refreshing, setRefreshing] = useState(false);
  const payee = usePayee(c, payment), input = payment.input;
  const needsPin = payment.phase === 'password' || payment.passwordRequired;
  const submitted = useRef('');
  // While it runs: offline is what the browser reports; checking is a submitted payment whose reply was lost (or whose window lapsed
  // after signing) and is being reconciled; slow is the same stage still running after 8 s, measured here.
  const busyStep = step === 'busy', offline = busyStep && c.live.state?.connection?.networkOnline === false;
  const checking = busyStep && (lapsedSigned(payment) || payment.phase === 'pending' && (Boolean(payment.error) || payment.retrying === 'unclear'));
  // Signed, and the service keeps resubmitting it unchanged until fee sponsorship answers or the window closes as "not sent".
  const sponsorRetry = busyStep && payment.phase === 'pending' && payment.retrying === 'sponsor';
  const slow = useSlow(busyStep && !offline ? `${payment.id}:${payment.phase}` : undefined);
  async function pay(pin?: string) {
    if (busy) return; setBusy(true);
    try { await c.live.command('wallet-confirm', { accountId: c.data.self, paymentId: payment.id, password: pin || undefined }); } catch { /* The payment carries its own error and shakes the cells. */ }
    finally { setPassword(''); setBusy(false); }
  }
  // Six digits pay at once, as a payment pad does; with a PIN there is no Pay button to press as well.
  useEffect(() => { if (password.length === PIN_LENGTH && submitted.current !== password && !busy) { submitted.current = password; void pay(password); } if (password.length < PIN_LENGTH) submitted.current = ''; });
  // A known cause is named (wrong PIN, balance, expiry); anything else stays the general line.
  const failure = payment.error ? errorMessage({ code: payment.error }) : undefined;
  const failureText = payment.error === 'CHAIN_SPONSOR_LIMIT' ? t('extension.wallet.sponsorLimit', { reset: quotaResetText(t, locale) }) : failure && failure.key !== 'common.error' ? text(failure)
    // "Try again" only where Start over is offered (a transfer); a tip or red packet is sent again from where it was started.
    : t(onRestart ? 'extension.wallet.failed' : 'extension.wallet.failedElsewhere');
  const hint = payment.quickPayResetAt && payment.quickPayResetAt > c.now ? t('extension.wallet.smallDailyLimit', { reset: quotaResetText(t, locale, payment.quickPayResetAt) }) : ' ';
  const toAddress = input.kind === 'transfer' && 'recipient' in input;
  const hero = (muted = false) => <div className={s.hero} data-muted={muted || undefined}>
    {payee.person ? <span className={s.party}><PersonAvatar person={payee.person} size="xl" /><span className={s.badge}><Token view={TABS} size="sm" /></span></span> : <Token view={TABS} size="lg" />}
    <span className={s.heroAmount}><TabsAmount value={payment.order.amount} /></span>
    <small>{step === 'confirm' && toAddress ? t('extension.wallet.toAddressLine') : payee.line}</small>
  </div>;
  const hash = payment.order.transactionHash, rich = { b: (chunks: ReactNode) => <b>{chunks}</b> };
  if (step === 'confirm') return <>
    {hero()}
    <dl className={s.facts}>
      {/* The address is the one fact to check before paying: in groups of four, the last four set strong. A packet goes to its contract. */}
      {input.kind !== 'packet' && payment.order.recipient && <div data-stack><dt>{t('extension.wallet.checkAddress')}</dt><dd><ChunkedAddress address={payment.order.recipient} /></dd></div>}
      <div><dt>{t('extension.wallet.gas')}</dt><dd>{t('extension.wallet.sponsored')}</dd></div>
      {payment.order.expiresAt && <div><dt>{t('extension.wallet.quoteValid')}</dt><dd className={s.tabular}><QuoteLeft expiresAt={payment.order.expiresAt} /></dd></div>}
    </dl>
    {needsPin ? <div className={s.pin}>
      <span>{t('extension.wallet.pinPay')}</span>
      <motion.div key={payment.error ?? 'pin'} animate={payment.error && !reduced ? { x: [0, -10, 10, -6, 6, -2, 0] } : { x: 0 }} transition={{ duration: .42 }}>
        <PinInput outlined aria-label={t('extension.wallet.password')} value={password} onValueChange={setPassword} autoComplete="off" autoFocus data-autofocus disabled={busy} />
      </motion.div>
      <p className={s.error} role="alert" data-busy={busy || undefined}><Swap k={busy ? 'busy' : payment.error ?? 'ok'}>{busy ? <Spinner size={14} /> : payment.error ? failureText : hint}</Swap></p>
    </div> : <div className={s.foot}>
      <Swap k={payment.error ?? 'ok'}><p className={s.error} role="alert">{payment.error ? failureText : hint}</p></Swap>
      <Button className={s.primary} variant="primary" size="lg" loading={busy} onClick={() => void pay()}>{t('extension.wallet.pay')}</Button>
    </div>}
  </>;
  const labels = [t('extension.wallet.stageSign'), t('extension.wallet.stageSend'), t(checking ? 'extension.wallet.checkingResult' : 'extension.wallet.pending')];
  if (step === 'busy') return <>
    {hero()}
    <Stages at={checking ? 2 : STAGES.indexOf(payment.phase as typeof STAGES[number])} mode={offline ? 'offline' : checking ? 'unknown' : undefined} labels={labels} />
    {/* Not knowing is said plainly, with the one rule that matters: do not pay again; only the original is checked. */}
    {checking && <NoteCard tone="unknown" icon={<AlertTriangle />} title={t('extension.wallet.unknownTitle')} role="status">{t.rich('extension.wallet.unknownNote', rich)}</NoteCard>}
    {hash && <TransactionRow c={c} hash={hash} />}
    <div className={s.noteRow}>{offline ? <WaitNote key="offline" icon={<WifiOff />}>{t('common.networkOffline')}</WaitNote>
      : sponsorRetry ? <WaitNote key="sponsor">{t('extension.wallet.retrySponsor')}</WaitNote>
      : slow && !checking ? <WaitNote key="slow">{t('common.slowNetwork')}</WaitNote> : !checking ? <span className={s.closeNote}>{t('extension.wallet.closeKeeps')}</span> : null}</div>
    <div className={s.foot}><Button className={s.primary} variant="surface" leadingIcon={<RotateCcw size={16} />} disabled={offline} loading={refreshing} onClick={() => { setRefreshing(true); void c.run('wallet-reconcile', {}).finally(() => setRefreshing(false)); }}>{t('extension.wallet.checkStatus')}</Button></div>
  </>;
  if (step === 'done') return <>
    <div className={s.hero}>
      <DrawnCheck />
      <Rise delay={reduced ? 0 : .32} className={s.heroAmount}><TabsAmount value={payment.order.amount} /></Rise>
      <Rise delay={reduced ? 0 : .4}><small>{payee.done}</small></Rise>
    </div>
    {hash && <Rise delay={reduced ? 0 : .46}><TransactionRow c={c} hash={hash} /></Rise>}
    <Rise delay={reduced ? 0 : .52} className={s.foot}><Button className={s.primary} variant="primary" size="lg" onClick={onClose}>{t('extension.capture.done')}</Button></Rise>
  </>;
  // Not completed: the stage it reached turns red (inferred when the sheet opens on it), the cause and its consequence, one next step.
  const expired = payment.phase === 'expired', reverted = payment.error === 'CHAIN_REVERTED';
  const reachedAt = failedAt ?? (expired ? undefined : reverted || hash ? 2 : payment.sentAt ? 1 : undefined);
  return <>
    {hero(true)}
    {reachedAt !== undefined && <Stages at={reachedAt} mode="failed" labels={[labels[0]!, labels[1]!, t('extension.wallet.stageChain')]} />}
    {expired ? <NoteCard tone="closed" icon={<Clock />} title={t('extension.wallet.quoteExpiredTitle')} role="alert">{t('extension.wallet.quoteExpiredNote')}</NoteCard>
      : <NoteCard tone="failed" icon={<X />} title={reverted ? t('extension.wallet.revertedTitle') : failureText} role="alert">{reverted ? t('extension.wallet.revertedNote') : undefined}</NoteCard>}
    {hash && <TransactionRow c={c} hash={hash} />}
    <div className={s.foot}>
      {onRestart ? <Button className={s.primary} variant="primary" size="lg" onClick={onRestart}>{t('extension.wallet.again')}</Button>
        : <Button className={s.primary} size="lg" onClick={onClose}>{t('common.close')}</Button>}
    </div>
  </>;
}

const STAGES = ['signing', 'submitting', 'pending'] as const;
/** signature → Send → Confirm on one track: passed stages are checked, a thin arc turns around the current one, the line fills behind it.
    Offline stops the arc and shows the offline glyph; an unknown result turns the stage amber with a question mark; a failure turns the stage it reached into a red cross. */
function Stages({ at, labels, mode }: { at: number; labels: string[]; mode?: 'offline' | 'failed' | 'unknown' }) {
  const reduced = useReducedMotion(), current = Math.max(0, at);
  return <ol className={s.stages} aria-label={labels[current]}>
    <motion.span className={s.stageFill} aria-hidden="true" initial={false} animate={{ scaleX: current / (labels.length - 1) }} transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 34 }} />
    {labels.map((label, index) => <li key={index} data-state={index < current ? 'done' : index === current ? mode ?? 'current' : undefined} aria-current={index === current ? 'step' : undefined}>
      <span className={s.stageNode}>{index < current ? <DrawnCheck size="sm" /> : index !== current ? null
        : mode === 'failed' ? <span className={s.stageFailed}><X /></span> : mode === 'offline' ? <WifiOff className={s.stageOffline} /> : mode === 'unknown' ? <span className={s.stageUnknown}>?</span> : <><span className={s.stageSpin} /><span className={s.stageCore} /></>}</span>
      <span>{label}</span>
    </li>)}
  </ol>;
}
