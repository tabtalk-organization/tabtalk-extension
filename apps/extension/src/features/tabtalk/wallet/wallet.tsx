'use client';
import { PIN_LENGTH } from '@tabtalk/shared/rules/accounts';
import { useEffect, useState, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { chatTime, clockTime, localeOrEnglish, shortDateTime } from '@tabtalk/i18n';
import { shortAddress } from '@tabtalk/shared/navigation';
import { motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Check, ChevronRight, Copy, Eye, EyeOff, History, Info, Lock, RotateCcw, Settings, Wallet, WifiOff, X } from 'lucide-react';
import { Button, IconButton } from '@tabtalk/ui/button';
import { Input, PinInput } from '@tabtalk/ui/field';
import { InlineFeedback } from '@tabtalk/ui/inline-feedback';
import { VisuallyHidden } from '@tabtalk/ui/visually-hidden';
import { QRCodeSVG } from 'qrcode.react';
import type { TabtalkController } from '../app/use-tabtalk';
import { PersonAvatar, Token } from '../ui/primitives';
import { Swap } from '../ui/motion-details';
import { TabsAmount } from './amount';
import type { ChainRecord } from '@tabtalk/shared/contracts/chain';
import type { Person } from '../../../domain/account/model';
import { parseTabs } from '../../../domain/wallet/model';
import { Sheet } from '@tabtalk/ui/sheet';
import { TABS, openTransfer } from './payment-sheet';
import { Envelope, PacketDetail } from './packet';
import type { ApiResult } from '../../../runtime/transport/api';
import { WalletInProgress, settlingPayment } from './recovery';
import { recordLabels } from './recovery-state';
import { ChunkedAddress, NoteCard, SectionHead, StatusPill } from './funds-ui';
import { EmptyState } from '../ui/empty-state';
import { useCopied } from '../ui/use-copied';
import s from './wallet.module.css';
import { DAY_MS } from '@tabtalk/shared/units';

function ManualCopy({ value }: { value: string | undefined }) {
  const t = useTranslations();
  return value === undefined ? null : <Input aria-label={t('extension.copy.copyManual')} readOnly value={value} onFocus={event => event.currentTarget.select()} />;
}
function AddressChip({ c, address }: { c: TabtalkController; address: string }) {
  const t = useTranslations(), [copied, copy, failedValue] = useCopied(c);
  return <><button type="button" className={s.addressChip} data-copied={copied || undefined} title={address} onClick={() => copy(address)}>
    <VisuallyHidden>{t('extension.wallet.copyAddress')}</VisuallyHidden><span aria-hidden="true">{shortAddress(address)}</span><Swap k={copied ? 'ok' : 'copy'}>{copied ? <Check /> : <Copy />}</Swap>
  </button><ManualCopy value={failedValue} /></>;
}

/**
 * The wallet home leads with what moved: the balance and its two actions, then whatever is still in progress (one card each), then the
 * three latest records. Settings sit behind the gear; all records behind "All records".
 */
export function WalletHome({ c }: { c: TabtalkController }) {
  const t = useTranslations(), wallet = c.live.state.wallet, command = c.live.command;
  useEffect(() => { void command('wallet-refresh', {}).catch(() => {}); void command('wallet-reconcile', {}).catch(() => {}); }, [command]);
  const loading = !wallet || wallet.availability === 'loading';
  // Loading never sits there for good: past a few seconds it says the wallet is unavailable and offers another try.
  const [stalled, setStalled] = useState(false), [attempt, setAttempt] = useState(0);
  const retry = () => { setStalled(false); setAttempt(value => value + 1); void c.run('wallet-refresh', {}); };
  useEffect(() => { if (!loading) return; const timer = setTimeout(() => setStalled(true), 6000); return () => { clearTimeout(timer); setStalled(false); }; }, [loading, attempt]);
  if (loading && stalled) return <div className={s.empty}><Wallet /><p>{t('extension.wallet.unavailable')}</p><Button onClick={retry}>{t('common.retry')}</Button></div>;
  // Loading draws the page it is about to show: the balance block, the two actions and three record rows, in place, so nothing jumps on arrival.
  if (!wallet || wallet.availability === 'loading') return <div className={s.page} role="status" aria-busy="true" aria-label={t('extension.copy.loading')}>
    <div className={s.overview} aria-hidden="true"><span className={s.skeleton} data-shape="label" /><span className={s.skeleton} data-shape="amount" /><span className={s.skeleton} data-shape="chip" /></div>
    <div className={s.actions} aria-hidden="true"><span className={s.skeleton} data-shape="action" /><span className={s.skeleton} data-shape="action" /></div>
    <div className={s.skeletonLines} aria-hidden="true">{[0, 1, 2].map(index => <span key={index} className={s.skeleton} data-shape="line" />)}</div>
  </div>;
  if (wallet.availability === 'locked') return <><WalletUnlock c={c} /><WalletInProgress c={c} /></>;
  const hidden = wallet.preferences.hideAmounts, offline = wallet.availability === 'offline';
  // Closed, the page holds only what is still settling, under one line saying why the rest is gone; once that resolves there is nothing left to show.
  if (wallet.availability === 'closed') return settlingPayment(wallet.payment) || wallet.recovery?.items.length
    ? <div className={s.page}><NoteCard tone="closed" icon={<Info />} title={t('extension.wallet.closed')} role="status">{t('extension.wallet.closedSettling')}</NoteCard><WalletInProgress c={c} /></div>
    : <div className={s.empty}><Wallet /><p>{t('extension.wallet.closed')}</p></div>;
  return <div className={s.page}>
    <section className={s.overview} aria-label={t('extension.wallet.balanceTitle')}>
      <div className={s.overviewHead}>
        <Token view={TABS} size="xs" /><span>{t('extension.wallet.balanceTitle')}</span>
        <IconButton size="sm" variant="quiet" label={t(hidden ? 'extension.wallet.show' : 'extension.wallet.hide')} onClick={() => void c.run('wallet-preferences', { hideAmounts: !hidden })}><Swap k={String(hidden)}>{hidden ? <EyeOff size={18} /> : <Eye size={18} />}</Swap></IconButton>
        <IconButton size="sm" variant="quiet" label={t('extension.wallet.settings')} onClick={() => c.go('wallet-settings')}><Settings size={18} /></IconButton>
      </div>
      <strong className={s.amount} data-stale={offline || undefined}><Swap k={String(hidden)}><TabsAmount value={wallet.balance?.balance} hidden={hidden} price={wallet.price} /></Swap></strong>
      <div className={s.overviewFoot}>
        <AddressChip c={c} address={wallet.address} />
        {/* Offline is not the person's fault: the last balance stays, marked as the last one read. */}
        {offline && <StatusPill tone="closed" icon={<WifiOff />}>{t('extension.wallet.offlineBalance')}</StatusPill>}
      </div>
    </section>
    {wallet.openedNotice && <Button className={s.opened} onClick={() => void c.run('wallet-opened-ack', {})}>{t('extension.wallet.opened')}</Button>}
    <div className={s.actions}>
      <Button size="lg" leadingIcon={<ArrowDownLeft size={18} />} onClick={() => c.go('wallet-receive')}>{t('extension.wallet.receive')}</Button>
      {offline ? <Button size="lg" disabled leadingIcon={<WifiOff size={18} />}>{t('extension.wallet.transferOffline')}</Button>
        : <Button size="lg" variant="primary" disabled={wallet.availability !== 'ready'} leadingIcon={<ArrowLeftRight size={18} />} onClick={() => openTransfer()}>{t('extension.wallet.transfer')}</Button>}
    </div>
    <WalletInProgress c={c} />
    <RecentRecords c={c} />
  </div>;
}

/** The three latest records under the balance; a failed read says so in this block only. */
function RecentRecords({ c }: { c: TabtalkController }) {
  const t = useTranslations(), locale = localeOrEnglish(useLocale()), wallet = c.live.state.wallet, command = c.live.command;
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading'), [revision, setRevision] = useState(0), [selected, setSelected] = useState<ChainRecord>();
  useEffect(() => { let current = true; void command('wallet-records', { direction: 'all' }).then(() => { if (current) setState('ready'); }, () => { if (current) setState('failed'); }); return () => { current = false; }; }, [command, revision]);
  const items = wallet?.records?.items.slice(0, 3) ?? [];
  if (state === 'loading' && !items.length) return null;
  return <section className={s.recent} aria-label={t('extension.wallet.recent')}>
    <SectionHead end={<button type="button" className={s.sectionLink} onClick={() => c.go('wallet-records')}>{t('extension.wallet.allRecords')}<ChevronRight size={14} aria-hidden="true" /></button>}>{t('extension.wallet.recent')}</SectionHead>
    {state === 'failed' ? <RecordsFailed onRetry={() => { setState('loading'); setRevision(value => value + 1); }} />
      : items.length ? <RecordLines c={c} items={items} time={record => chatTime(record.occurredAt, locale)} onOpen={setSelected} />
      : <p className={s.recentEmpty}>{t('extension.wallet.empty')}</p>}
    {selected && <RecordDetail c={c} record={selected} onClose={() => setSelected(undefined)} />}
  </section>;
}

/** A failed records read, in place: what did not load and that the balance and payments are unaffected, with one retry. */
function RecordsFailed({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations();
  return <NoteCard tone="closed" icon={<AlertTriangle />} title={t('extension.wallet.recordsFailed')} role="alert" action={<Button size="sm" leadingIcon={<RotateCcw size={14} />} onClick={onRetry}>{t('common.retry')}</Button>}>{t('extension.wallet.recordsFailedNote')}</NoteCard>;
}

/** The wallet on this device opens with the local password: a lock, one line, six digits open it at once; the longer story folds under "Forgot it?". */
function WalletUnlock({ c }: { c: TabtalkController }) {
  const t = useTranslations(), [password, setPassword] = useState(''), [busy, setBusy] = useState(false);
  const unlock = (value: string) => { if (busy || value.length !== PIN_LENGTH) return; setBusy(true); void c.run('wallet-unlock', { password: value }).finally(() => { setPassword(''); setBusy(false); }); };
  return <div className={s.unlock}>
    <span className={s.unlockGlyph} aria-hidden="true"><Lock /></span>
    <h2>{t('extension.wallet.unlockTitle')}</h2>
    <p className={s.note}>{t('extension.wallet.unlockHint')}</p>
    <PinInput outlined value={password} disabled={busy} onValueChange={value => { setPassword(value); unlock(value); }} aria-label={t('extension.wallet.password')} autoComplete="off" autoFocus data-autofocus />
    <details className={s.disclosure}><summary>{t('extension.wallet.forgotPassword')}</summary><p>{t('extension.copy.passwordHelp')}</p></details>
  </div>;
}

export function WalletReceive({ c }: { c: TabtalkController }) {
  const t = useTranslations(), command = c.live.command, wallet = c.live.state.wallet, address = wallet?.address;
  const [uri, setUri] = useState(''), [error, setError] = useState(false), [attempt, setAttempt] = useState(0), [amount, setAmount] = useState(''), [copied, copy, failedValue] = useCopied(c);
  const reduced = useReducedMotion(), decimals = wallet?.config?.deployment?.decimals ?? 18;
  let units: string | undefined; try { units = amount ? parseTabs(amount, decimals).toString() : undefined; } catch { units = undefined; }
  const invalid = Boolean(amount) && (units === undefined || units === '0');
  // The code carries the amount when one is set (EIP-681); it fades in again whenever what it encodes changes.
  useEffect(() => {
    if (invalid) return;
    let current = true;
    const read = () => void command('wallet-receive', units ? { amount: units } : {}).then(value => { if (current) { setError(false); setUri(value.uri); } }, () => { if (current) setError(true); });
    // Typing an amount waits for a pause before the code is drawn again; the plain address is read at once.
    const timer = units ? setTimeout(read, 250) : undefined;
    if (!units) read();
    return () => { current = false; clearTimeout(timer); };
  }, [command, attempt, units, invalid]);
  return <div className={s.receive}>
    <div className={s.qrCard}>
      {uri && <motion.div key={uri} className={s.qr} initial={reduced ? false : { opacity: 0, scale: .96, filter: 'blur(3px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}><QRCodeSVG value={uri} size={216} level="H" marginSize={2} imageSettings={{ src: '/brand/tabtalk.svg', width: 40, height: 40, excavate: true }} /></motion.div>}
      <span className={s.chainChip}>{t('extension.wallet.onlyChain')}</span>
      {address && <ChunkedAddress className={s.fullAddress} address={address} />}
    </div>
    <label className={s.receiveAmount} data-error={invalid || undefined}>
      <span>{t('extension.wallet.receiveAmount')}</span>
      <input inputMode="decimal" placeholder="0" autoComplete="off" value={amount} onChange={event => setAmount(event.target.value.replace(/[^\d.]/g, ''))} />
      <span className={s.unitPill}>TABS</span>
    </label>
    {error && <InlineFeedback tone="error" action={{ label: t('common.retry'), onClick: () => { setError(false); setAttempt(value => value + 1); } }}>{t('extension.wallet.unavailable')}</InlineFeedback>}
    <Button variant="primary" size="lg" disabled={!address} leadingIcon={<Swap k={copied ? 'ok' : 'copy'}>{copied ? <Check size={16} /> : <Copy size={16} />}</Swap>} onClick={() => address && copy(address)}><Swap k={copied ? 'ok' : 'copy'}>{t(copied ? 'extension.copy.copied' : 'extension.wallet.copyAddress')}</Swap></Button>
    <ManualCopy value={failedValue} />
  </div>;
}

/** Who is on the other side of a record: a teammate by name, or the short address. */
function counterpart(c: TabtalkController, address: string): { person?: Person; name: string } {
  const person = c.people.find(item => item.walletAddress?.toLowerCase() === address.toLowerCase());
  return { person, name: person?.name ?? shortAddress(address) };
}
/** A record named by what happened and with whom: "Received · 0x2222…2222", "Sent to Mia", "Tipped Robin", the packet ones by their kind. */
function useRecordLine(c: TabtalkController) {
  const t = useTranslations(), self = c.live.state.wallet?.address.toLowerCase();
  return (record: ChainRecord) => {
    const incoming = record.to.toLowerCase() === self, other = counterpart(c, incoming ? record.from : record.to);
    const title = record.kind === 'transfer' ? incoming ? t('extension.wallet.receivedFrom', { name: other.name }) : t('extension.wallet.transferTo', { name: other.name })
      : record.kind === 'tip' ? incoming ? t('extension.wallet.tipFrom', { name: other.name }) : t('extension.wallet.tipTo', { name: other.name })
      : t(recordLabels[record.kind]);
    const art: ReactNode = (record.kind === 'transfer' || record.kind === 'tip') && other.person ? <PersonAvatar person={other.person} size="sm" />
      : <span className={s.glyph} data-kind={record.kind}>{record.kind === 'claim' || record.kind === 'packet' ? <Envelope size="xs" /> : record.kind === 'packet-refund' ? <RotateCcw /> : incoming ? <ArrowDownLeft /> : <ArrowUpRight />}</span>;
    return { incoming, title, art };
  };
}

function RecordLines({ c, items, time, onOpen }: { c: TabtalkController; items: ChainRecord[]; time: (record: ChainRecord) => string; onOpen: (record: ChainRecord) => void }) {
  const reduced = useReducedMotion(), line = useRecordLine(c), hidden = c.live.state.wallet?.preferences.hideAmounts;
  return <div className={s.lines}>{items.map((record, index) => {
    const { incoming, title, art } = line(record);
    return <motion.button key={record.id} type="button" className={s.line} onClick={() => onOpen(record)}
      initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .24, ease: [.22, 1, .36, 1], delay: Math.min(index, 8) * .04 }}>
      {art}
      <span className={s.lineText}><strong>{title}</strong><small>{time(record)}</small></span>
      <span className={s.lineEnd} data-incoming={incoming || undefined}>{!hidden && (incoming ? '+' : '−')}<TabsAmount value={record.amount} hidden={hidden} /></span>
    </motion.button>;
  })}</div>;
}

function RecordDetail({ c, record, onClose }: { c: TabtalkController; record: ChainRecord; onClose: () => void }) {
  const t = useTranslations(), locale = localeOrEnglish(useLocale()), [packet, setPacket] = useState(false), [copied, copy, failedValue] = useCopied(c), command = c.live.command, packetId = record.packetId;
  // The packet is read while this sheet is up, so red packet opens on its content; a failed read still opens and offers retry there.
  const [detail, setDetail] = useState<ApiResult<'chain.packet'> | null>();
  useEffect(() => { if (!packetId) return; let current = true; void command('wallet-packet', { id: packetId }).then(value => { if (current) setDetail(value); }, () => { if (current) setDetail(null); }); return () => { current = false; }; }, [command, packetId]);
  const incoming = record.to.toLowerCase() === c.live.state.wallet?.address.toLowerCase(), title = useRecordLine(c)(record).title;
  if (packet && packetId && detail !== undefined) return <PacketDetail c={c} id={packetId} initial={detail ?? undefined} onClose={() => setPacket(false)} />;
  return <Sheet open onOpenChange={open => { if (!open) onClose(); }} boundarySelector="[data-tabtalk-app]" aria-labelledby="record-title"><div className={`${s.page} ${s.sheetContent} ${s.detail}`}>
    <IconButton size="sm" variant="quiet" className={s.close} label={t('common.close')} onClick={onClose}><X size={18} /></IconButton>
    <h2 id="record-title">{title}</h2>
    <div className={s.hero}><span className={s.heroAmount} data-incoming={incoming || undefined}>{incoming ? '+' : '−'}<TabsAmount value={record.amount} /></span><StatusPill tone="done" icon={<Check />}>{t('extension.wallet.confirmed')}</StatusPill></div>
    <dl className={s.facts}>
      <div><dt>{t('extension.wallet.payer')}</dt><dd className={s.mono}>{record.from}</dd></div>
      <div><dt>{t('extension.wallet.recipient')}</dt><dd className={s.mono}>{record.to}</dd></div>
      <div><dt>{t('extension.wallet.time')}</dt><dd>{shortDateTime(new Date(record.occurredAt), locale)}</dd></div>
      <div><dt>{t('extension.wallet.transaction')}</dt><dd className={s.mono}>{record.transactionHash}<button type="button" className={s.copyMini} aria-label={t('extension.copy.copy')} data-copied={copied || undefined} onClick={() => copy(record.transactionHash)}><Swap k={copied ? 'ok' : 'copy'}>{copied ? <Check /> : <Copy />}</Swap></button></dd></div>
    </dl>
    <ManualCopy value={failedValue} />
    {packetId && <Button loading={packet && detail === undefined} onClick={() => setPacket(true)}>{t('extension.wallet.packet')}</Button>}
  </div></Sheet>;
}

/** "Today", "Yesterday", or the date: the heading over one day of records. */
function dayHeading(timestamp: number, locale: string, now: number) {
  const midnight = (value: number) => new Date(value).setHours(0, 0, 0, 0), days = Math.round((midnight(now) - midnight(timestamp)) / DAY_MS);
  if (days === 0 || days === 1) return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-days, 'day');
  return new Intl.DateTimeFormat(locale, { ...(new Date(timestamp).getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }), month: 'short', day: 'numeric' }).format(timestamp);
}

export function WalletRecords({ c }: { c: TabtalkController }) {
  const t = useTranslations(), locale = localeOrEnglish(useLocale()), wallet = c.live.state.wallet, command = c.live.command;
  const [selected, setSelected] = useState<ChainRecord>(), [now] = useState(() => Date.now());
  const [direction, setDirection] = useState<'all' | 'in' | 'out'>('all'), [busy, setBusy] = useState(true), [failed, setFailed] = useState(false), [revision, setRevision] = useState(0);
  useEffect(() => { let current = true; void command('wallet-records', { direction }).catch(() => { if (current) setFailed(true); }).finally(() => { if (current) setBusy(false); }); return () => { current = false; }; }, [command, direction, revision]);
  const days: { key: string; label: string; items: ChainRecord[] }[] = [];
  for (const record of wallet?.records.items ?? []) {
    const key = new Date(record.occurredAt).toDateString();
    if (days.at(-1)?.key !== key) days.push({ key, label: dayHeading(record.occurredAt, locale, now), items: [] });
    days.at(-1)!.items.push(record);
  }
  return <div className={s.page}>
    <div className={s.segment}>{(['all', 'in', 'out'] as const).map(value => <button key={value} aria-pressed={direction === value} onClick={() => { if (value !== direction) { setBusy(true); setFailed(false); setDirection(value); } }}>{t(value === 'in' ? 'extension.wallet.incoming' : value === 'out' ? 'extension.wallet.outgoing' : 'extension.hot.all')}</button>)}</div>
    {failed && <RecordsFailed onRetry={() => { setFailed(false); setBusy(true); setRevision(value => value + 1); }} />}
    {days.map(day => <section key={day.key} className={s.day} aria-label={day.label}><SectionHead>{day.label}</SectionHead><RecordLines c={c} items={day.items} time={record => clockTime(record.occurredAt, locale)} onOpen={setSelected} /></section>)}
    {!failed && !days.length && (busy ? <p className={s.empty}>{t('extension.copy.loading')}</p> : <EmptyState icon={<History />} title={t('extension.wallet.empty')} />)}
    {wallet?.records.nextCursor && <Button disabled={busy || failed} onClick={() => void c.run('wallet-records', { direction, more: true })}>{t('extension.wallet.more')}</Button>}
    {selected && <RecordDetail c={c} record={selected} onClose={() => setSelected(undefined)} />}
  </div>;
}
