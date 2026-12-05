import type { WalletRecovery } from '../../../runtime/wallet/controller';
import type { FundsTone } from './funds-ui';

export const recordLabels = { transfer: 'extension.wallet.transfer', tip: 'extension.wallet.tip', packet: 'extension.wallet.sentPacket', claim: 'extension.wallet.claimedPacket', 'packet-refund': 'extension.wallet.packetRefund' } as const;

/**
 * One unfinished operation as its card reads it: a tone, a status word, one sentence and its single action. No state that leaves the
 * outcome open offers anything that could pay again; only an unsigned quote may go back to its confirm step.
 * - refresh: check the original transaction again. explorer: it is on chain, look it up. acknowledge: hide it on this device. review: back to confirm.
 */
type RecoveryLabel = 'confirmed' | 'recoveryIndexing' | 'recoveryFailed' | 'recoveryReserved' | 'recoveryCancelled' | 'checkingResult' | 'processing' | 'recoveryExpired' | 'recoveryUnpaid';
/** The sentence: plain, or `rich` when it carries the bold "do not pay again". */
type RecoveryLine = { plain: 'recoveryIndexingLine' | 'recoveryFailedLine' | 'recoveryPendingLine' | 'recoveryExpiredLine' | 'recoveryResumeLine' } | { rich: 'recoveryReservedLine' | 'recoveryCancelledLine' | 'recoveryUnknownLine' };
export type RecoveryView = { tone: FundsTone; label: RecoveryLabel; line: RecoveryLine; action: 'refresh' | 'explorer' | 'acknowledge' | 'review' };
export function recoveryView(item: WalletRecovery['items'][number]): RecoveryView {
  const relay = item.relay?.state, status = item.order.status;
  if (status === 'confirmed') return { tone: 'done', label: 'confirmed', line: { plain: 'recoveryIndexingLine' }, action: 'explorer' };
  if (relay === 'included' || relay === 'confirmed') return { tone: 'done', label: 'recoveryIndexing', line: { plain: 'recoveryIndexingLine' }, action: 'explorer' };
  if (status === 'failed' || relay === 'failed') return { tone: 'failed', label: 'recoveryFailed', line: { plain: 'recoveryFailedLine' }, action: 'acknowledge' };
  // Cancelled or lapsed after signing proves nothing about the signature: the result stays open until the original is settled.
  if (relay === 'cancelled' || relay === 'expired') return item.relay?.fundsReserved
    ? { tone: 'unknown', label: 'recoveryReserved', line: { rich: 'recoveryReservedLine' }, action: 'refresh' }
    : { tone: 'unknown', label: relay === 'cancelled' ? 'recoveryCancelled' : 'checkingResult', line: { rich: 'recoveryCancelledLine' }, action: 'refresh' };
  if (relay === 'uncertain') return { tone: 'unknown', label: 'checkingResult', line: { rich: 'recoveryUnknownLine' }, action: 'refresh' };
  if (relay === 'submitting' || relay === 'submitted' || status === 'submitted') return { tone: 'pending', label: 'processing', line: { plain: 'recoveryPendingLine' }, action: 'refresh' };
  // Only an order that expired with nothing handed to the relay is known to have paid nothing.
  if (status === 'expired' && !item.relay) return { tone: 'closed', label: 'recoveryExpired', line: { plain: 'recoveryExpiredLine' }, action: 'acknowledge' };
  if (item.canResume) return { tone: 'closed', label: 'recoveryUnpaid', line: { plain: 'recoveryResumeLine' }, action: 'review' };
  return { tone: 'pending', label: 'processing', line: { plain: 'recoveryPendingLine' }, action: 'refresh' };
}
