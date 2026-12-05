import { SECOND_MS, HOUR_MS, MINUTE_MS } from '@tabtalk/shared/units';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChainOrderInput } from '@tabtalk/shared/contracts/chain';
import type { ApiResult } from '../src/runtime/transport/api';
import { TeamLevel } from '../src/features/tabtalk/teams/team-level';
import { PacketPage } from '../src/features/tabtalk/wallet/packet';
import { createRoot } from 'react-dom/client';
import { IntegrationIntl } from './intl';
import { reviewStatus } from './review-harness';
import { WalletSettings } from '../src/features/tabtalk/wallet/security';
import { RoomPacketCard, TipPayment } from '../src/features/tabtalk/wallet/room-payments';
import { WalletHome, WalletReceive, WalletRecords } from '../src/features/tabtalk/wallet/wallet';
import { PaymentSheet, openPayment, openTransfer, usePaymentSession } from '../src/features/tabtalk/wallet/payment-sheet';
import { TeamPaymentCard } from '../src/features/tabtalk/wallet/team-feed';
import type { TabtalkController } from '../src/features/tabtalk/app/use-tabtalk';
import type { WalletState } from '../src/runtime/wallet/controller';
import type { PaymentPhase } from '../src/domain/wallet/model';
import type { CommandFunction } from '../src/runtime/transport/command-map';
import { tabtalkFixtures } from './fixtures';
import '@tabtalk/design/fonts.css';
import '../src/styles.css';

// Test-only host for production wallet components. No signer, network or real account exists here.
const query = new URLSearchParams(location.search), scene = query.get('scene') ?? 'home';
const address = '0x1111111111111111111111111111111111111111', recipient = '0x2222222222222222222222222222222222222222';
const unit = 10n ** 18n, now = 1_792_627_200_000;
const roomKey = 'token:BNB Chain:0x1111111111111111111111111111111111111111';
const packet = { id: '0x' + 'c'.repeat(64), accountId: 'mia', kind: 'room' as const, scope: roomKey, status: 'active' as const, count: 20, amount: String(100n * unit), claimedCount: 4, claimedAmount: String(20n * unit), createdAt: now, expiresAt: now + HOUR_MS };
const chainRoom = { key: roomKey, packets: [packet] };
const deployment = { chainId: 56 as const, token: '0x3333333333333333333333333333333333333333', packetContract: '0x5555555555555555555555555555555555555555', decimals: 18 as const };
const teamPacket = { ...packet, id: '0x' + 'e'.repeat(64), accountId: tabtalkFixtures.self, kind: 'team' as const, scope: tabtalkFixtures.teams[0]!.id };
const teamDetail = { packet: teamPacket, distribution: 'equal', blessing: 'Squad test packet', eligibility: 'eligible', eligibleAt: null, myClaim: null, claims: [] };
// Squad payments in chat order: one I sent, one to me (still confirming), one between two teammates, and a red packet.
const transfer = (id: string, accountId: string, recipientId: string, amount: bigint, status: 'confirmed' | 'submitted') => ({ id, accountId, recipientId, amount: String(amount * unit), status, createdAt: now, submittedAt: now, confirmedAt: status === 'confirmed' ? now : null });
const feedItems = [
  { id: 'feed-mine', timestamp: now, transfer: transfer('feed-mine', tabtalkFixtures.self, 'mia', 20n, 'confirmed') },
  { id: 'feed-incoming', timestamp: now + MINUTE_MS, transfer: transfer('feed-incoming', 'mia', tabtalkFixtures.self, 5n, 'submitted') },
  { id: 'feed-between', timestamp: now + 120_000, transfer: transfer('feed-between', 'robin', 'leo', 12n, 'confirmed') },
  { id: 'feed-packet', timestamp: now + 180_000, packet: { ...teamDetail, packet: { ...teamPacket, id: '0x' + 'f'.repeat(64), accountId: 'kai', kind: 'team' as const, createdAt: now }, distribution: 'random', blessing: 'Friday close packet', eligibility: 'eligible' } },
  // My fully opened red packet: under the card, my own line plus a combined line for teammates.
  { id: 'feed-claimed', timestamp: now + 240_000, packet: { ...teamDetail, packet: { ...teamPacket, id: '0x' + 'e'.repeat(64), accountId: tabtalkFixtures.self, kind: 'team' as const, count: 4, claimedCount: 4, status: 'exhausted' as const, createdAt: now }, distribution: 'random', blessing: 'Best wishes', eligibility: 'claimed',
    claims: [tabtalkFixtures.self, 'mia', 'robin', 'leo'].map((accountId, index) => ({ accountId, amount: String(BigInt(index + 1) * unit), claimedAt: now + 250_000 + index * 1_000, status: 'issued' as const, best: index === 3 })) } },
  // A packet I just paid that is not onchain yet, and one whose payment failed: only I see them.
  { id: 'feed-sending', timestamp: now + 300_000, packet: { ...teamDetail, packet: { ...teamPacket, id: '0x' + 'd'.repeat(64), status: 'pending' as const, claimedCount: 0, createdAt: now + 300_000 }, blessing: 'Just sent', eligibility: 'unavailable' } },
  { id: 'feed-failed', timestamp: now + 320_000, packet: { ...teamDetail, packet: { ...teamPacket, id: '0x' + 'a'.repeat(64), status: 'failed' as const, claimedCount: 0, createdAt: now + 320_000 }, blessing: 'Did not send', eligibility: 'unavailable' } },
];
// scene=recovery: one unfinished ledger operation per card state, so every status, sentence and single action can be reviewed together.
const recoveryOrder = (id: string, status: 'quoted' | 'submitted' | 'failed' | 'expired') => ({ id: '0x' + id.repeat(64), accountId: tabtalkFixtures.self, payer: address, recipient, kind: 'transfer' as const, status, amount: String(50n * unit), createdAt: now, expiresAt: now + 300000, confirmedAt: null, transactionHash: null, configVersion: 1, deployment, payload: { kind: 'transfer' as const, recipient, amount: String(50n * unit) } });
const relay = (state: 'submitted' | 'uncertain' | 'cancelled' | 'included', fundsReserved = false) => ({ requestId: 'fixture-relay', state, fundsReserved, transactionHash: state === 'included' ? '0x' + 'a'.repeat(64) : null, updatedAt: now, expiresAt: now + 300000 });
const recovery = { nextCursor: null, items: [
  { order: recoveryOrder('1', 'submitted'), relay: relay('submitted'), canResume: false },
  { order: recoveryOrder('2', 'submitted'), relay: relay('uncertain'), canResume: false },
  { order: recoveryOrder('3', 'submitted'), relay: relay('cancelled', true), canResume: false },
  { order: recoveryOrder('4', 'submitted'), relay: relay('included'), canResume: false },
  { order: recoveryOrder('5', 'failed'), relay: null, canResume: false },
  { order: recoveryOrder('6', 'expired'), relay: null, canResume: false },
  { order: recoveryOrder('7', 'quoted'), relay: null, canResume: true },
] };
function initial(): WalletState {
  // Home and closed carry a payment still settling, so the in-progress card is part of what they show.
  const phase = (scene === 'done' ? 'confirmed' : scene === 'flow' ? 'password' : ['home', 'closed'].includes(scene) ? 'pending' : ['review', 'password', 'pending', 'failed'].includes(scene) ? scene : 'review') as PaymentPhase;
  const input = { kind: 'transfer' as const, recipient, amount: String(50n * unit) };
  return { address, availability: scene === 'closed' ? 'closed' : scene === 'locked' ? 'locked' : scene === 'offline' ? 'offline' : scene === 'loading' ? 'loading' : 'ready', preferences: { smallPayments: false, hideAmounts: false }, openedNotice: false,
    config: { enabled: scene !== 'closed', version: 1, deployment, dailySponsoredLimit: 50, quickPay: { single: String(20n * unit), daily: String(100n * unit) }, tips: { options: ['500000', '2000000', '5000000'], max: '400000000' }, minimumLiquidity: String(BigInt(SECOND_MS) * unit), updatedAt: now },
    // The tip sheet is reviewed with a balance that covers its quick amounts; elsewhere the balance is 4,200 TABS.
    balance: { address, token: deployment.token, chainId: 56, balance: String((scene === 'tip' ? 12_000_000n : 4200n) * unit), blockNumber: '1200' },
    records: { items: [], nextCursor: null },
    ...(scene === 'recovery' ? { recovery } : {}),
    payment: { id: '0x' + 'b'.repeat(64), input, phase, passwordRequired: true, total: input.amount, ...(phase === 'failed' ? { error: 'CHAIN_REVERTED' } : {}), order: { id: '0x' + 'b'.repeat(64), accountId: tabtalkFixtures.self, payer: address, recipient, kind: 'transfer', status: phase === 'failed' ? 'failed' : phase === 'pending' ? 'submitted' : phase === 'confirmed' ? 'confirmed' : 'quoted', amount: input.amount, createdAt: now, expiresAt: now + 300000, confirmedAt: phase === 'confirmed' ? now : null, transactionHash: null, configVersion: 1, deployment, payload: input } },
  };
}
function Fixture() {
  usePaymentSession(tabtalkFixtures.self);
  const [wallet, setWallet] = useState(initial), [page, setPage] = useState(scene), [chainRevision, setChainRevision] = useState(0);
  const walletRef = useRef(wallet), eligibleAt = useRef<number | undefined>(undefined), grabbed = useRef<ApiResult<'chain.claim'> | undefined>(undefined);
  useLayoutEffect(() => { walletRef.current = wallet; }, [wallet]);
  const command = useCallback(async (name: string, payload?: Record<string, unknown>) => {
    const calls = JSON.parse(document.documentElement.dataset.chainCalls ?? '[]') as unknown[];
    calls.push({ name, payload }); document.documentElement.dataset.chainCalls = JSON.stringify(calls);
    const wallet = walletRef.current;
    const quote = (input: ChainOrderInput, amount: string) => {
      const payment = { ...initial().payment!, input, phase: 'review' as const, total: amount, order: { ...initial().payment!.order, kind: input.kind, amount, payload: input, status: 'quoted' as const } };
      setWallet(value => ({ ...value, payment })); return payment;
    };
    if (name === 'wallet-room') return chainRoom;
    if (name === 'wallet-team') { if (payload?.teamId !== teamPacket.scope) throw Error('Wrong fixture team'); return { packets: [teamDetail], transfers: [], nextCursor: null }; }
    if (name === 'wallet-review') {
      const input = payload?.input as ChainOrderInput;
      if (input?.kind === 'tip' && input.messageId === 'fixture-tip-message' && BigInt(input.amount) > 0n) return quote(input, input.amount);
      if (input?.kind === 'transfer' && 'recipient' in input && input.recipient === recipient && input.amount === String(12n * unit)) return quote(input, input.amount);
      throw Error('Unmodelled fixture review');
    }
    if (name === 'wallet-packet-review') {
      if (payload?.kind !== 'team' || payload.scope !== teamPacket.scope || payload.distribution !== 'random' || payload.total !== String(25n * unit) || payload.blessing !== 'Friday close') throw Error('Unexpected packet fixture review');
      return quote({ kind: 'packet', packet: { kind: 'team', scope: teamPacket.scope, distribution: 'random', count: 5, amounts: Array(5).fill(String(5n * unit)), allocationSalts: Array(5).fill('0x' + 'f'.repeat(64)), blessing: 'Friday close' } }, String(25n * unit));
    }
    if (name === 'wallet-claim') {
      if (payload?.packetId !== packet.id || !eligibleAt.current || Date.now() < eligibleAt.current) throw Error('Premature or wrong packet claim');
      // The service assigns the share at once and settles it later: the grab returns it as Arriving.
      grabbed.current = { packetId: packet.id, accountId: tabtalkFixtures.self, recipient: address, index: 4, amount: String(5n * unit), claimedAt: Date.now(), nonce: '1', deadline: now + HOUR_MS, status: 'issued' as const, transactionHash: null };
      // As in production, the claim's chain event arrives at once and refreshes open packets while the seal is still spinning.
      setChainRevision(value => value + 1);
      return grabbed.current;
    }
    if (name === 'wallet-packet') {
      if (payload?.id === teamPacket.id) return teamDetail;
      if (payload?.id !== packet.id) throw Error('Unknown fixture packet');
      // Short explicit fixture deadline exercises the production refresh timer; it does not prove a real 30-second stay.
      eligibleAt.current ??= Date.now() + 3000;
      const eligible = Date.now() >= eligibleAt.current;
      const mine = grabbed.current, others = ['mia', 'leo', 'ava', 'kai'].map((accountId, index) => ({ accountId, amount: String(BigInt(index + 3) * unit), claimedAt: now + index * MINUTE_MS, status: 'confirmed' as const, best: false }));
      if (mine) return { packet: { ...packet, claimedCount: 5, claimedAmount: String(25n * unit) }, distribution: 'random', blessing: 'Test packet, good luck all', eligibility: 'claimed', eligibleAt: null, myClaim: mine, claims: [...others, { accountId: mine.accountId, amount: mine.amount, claimedAt: mine.claimedAt, status: 'issued' as const, best: false }] };
      return { packet, distribution: 'random', blessing: 'Test packet, good luck all', eligibility: eligible ? 'eligible' : 'stay-too-short', eligibleAt: eligible ? null : eligibleAt.current, myClaim: null, claims: others };
    }
    if (name === 'wallet-receive') return { uri: address };
    if (name === 'wallet-records') {
      if (scene === 'records' && calls.filter(call => (call as { name: string }).name === name).length === 1) throw Error('Fixture record request failed');
      const records: WalletState['records'] = { items: [{ id: 'fixture-transfer', kind: 'transfer', status: 'confirmed', orderId: null, packetId: null, orderAmount: null, part: 'transfer', transactionHash: '0x' + 'a'.repeat(64), from: recipient, to: address, amount: String(300n * unit), blockNumber: '1199', transactionIndex: 1, logIndex: 0, occurredAt: now }], nextCursor: null };
      setWallet(value => ({ ...value, records })); return records;
    }
    if (name === 'wallet-refresh') return wallet;
    if (name === 'wallet-confirm' || name === 'wallet-dismiss') {
      if (payload?.accountId !== tabtalkFixtures.self || payload.paymentId !== wallet.payment?.id || wallet.payment?.order.accountId !== tabtalkFixtures.self) throw Error('Wrong fixture payment owner');
      // scene=flow plays the whole wait after the PIN: a held confirm, then signature → Send → Confirming → Arrived on fixture timers.
      if (scene === 'flow' && name === 'wallet-confirm' && payload.password) {
        const at = (phase: PaymentPhase) => { walletRef.current = { ...walletRef.current, payment: { ...walletRef.current.payment!, phase } }; setWallet(walletRef.current); };
        await new Promise(resolve => setTimeout(resolve, 900));
        at('signing');
        // ?end=failed ends on a reverted payment instead, to show the failure in place on the stage it reached.
        const end = query.get('end') === 'failed' ? 'failed' as const : 'confirmed' as const;
        (['submitting', 'pending', end] as const).forEach((phase, index) => setTimeout(() => {
          if (phase === 'failed') { walletRef.current = { ...walletRef.current, payment: { ...walletRef.current.payment!, phase, error: 'CHAIN_REVERTED' } }; setWallet(walletRef.current); }
          else at(phase);
        }, 1600 * (index + 1)));
        return walletRef.current.payment;
      }
      const payment = name === 'wallet-confirm' ? { ...wallet.payment, phase: payload.password ? 'pending' as const : 'password' as const } : undefined;
      walletRef.current = { ...wallet, payment };
      setWallet(walletRef.current);
      return payment;
    }
    if (name === 'wallet-preferences') setWallet(value => ({ ...value, preferences: { ...value.preferences, hideAmounts: !!payload?.hideAmounts } }));
    if (name === 'wallet-unlock') setWallet(value => ({ ...value, availability: 'ready' }));
    return wallet.payment;
  }, []);
  const controller = { live: { state: { account: { id: tabtalkFixtures.self }, authenticated: true, chainRevision, connection: { networkOnline: !query.has('offline'), service: 'ready', messaging: 'ready', retrying: false }, wallet, chainRoom, chainTeam: { teamId: teamPacket.scope, packets: [teamDetail] }, rooms: { pinned: scene === 'packet' ? undefined : roomKey, avatars: {}, current: { messages: [{ id: 'fixture-tip-message', author: { wallet: null, id: 'fixture-tip-author', nickname: 'Mia', avatarId: null }, text: 'This test danmaku deserves a tip' }] } } }, command: command as CommandFunction }, now, run: command, people: tabtalkFixtures.people, teams: tabtalkFixtures.teams, me: tabtalkFixtures.people.find(person => person.id === tabtalkFixtures.self), data: tabtalkFixtures, team: { ...tabtalkFixtures.teams[0], activitySummary: { level: 2, rank: 12, isNew: false, points: 196, nextLevel: 3, pointsToNextLevel: 254, downgrade: null, averageDailyActive: 6.5, averageDailyMessages: 86, sharedViewingHours: 41, activeMembers7d: 7, rankingStatus: 'ranked', calculatedAt: now } }, current: tabtalkFixtures.teams[0]!.id, go: (next: string) => setPage(next.replace('wallet-', '')), copy: async () => true } as unknown as TabtalkController;
  useEffect(() => {
    // Payment scenes open the production sheet over the wallet home, exactly as an entry point would.
    if (['review', 'password', 'pending', 'done', 'failed', 'flow'].includes(scene)) openPayment(initial().payment!.id);
    if (scene === 'transfer') openTransfer();
    reviewStatus('ready');
  }, []);
  return <main data-tabtalk-app data-appearance={query.get('theme') ?? 'light'} data-chain-scene={scene} style={{ height: '100%', overflowY: 'auto', padding: 16, boxSizing: 'border-box', background: 'var(--ui-canvas)', color: 'var(--ui-text-primary)' }}>
    {page === 'level' ? <TeamLevel c={controller} /> : page === 'tip' ? <TipPayment c={controller} messageId="fixture-tip-message" onClose={() => setPage('home')} /> : page === 'packet' ? <PacketPage c={controller} /> : page === 'settings' ? <WalletSettings c={controller} /> : page === 'room' ? <div data-room-packet><RoomPacketCard c={controller} packet={packet} /></div> : page === 'feed' ? <div data-feed style={{ display: 'flex', flexDirection: 'column' }}>{feedItems.map(item => <TeamPaymentCard key={item.id} c={controller} item={item as never} />)}</div> : page === 'receive' ? <WalletReceive c={controller} /> : page === 'records' ? <WalletRecords c={controller} /> : <WalletHome c={controller} />}
    <PaymentSheet c={controller} />
  </main>;
}
createRoot(document.getElementById('root')!).render(<IntegrationIntl><Fixture /></IntegrationIntl>);
