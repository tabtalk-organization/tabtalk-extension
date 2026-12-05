'use client';
import { useText } from '../ui/text';

import { useTranslations } from 'use-intl';
import { useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUpCircle, LockKeyhole, WifiOff, ServerOff, LoaderCircle, CircleAlert } from 'lucide-react';
import { Button } from '@tabtalk/ui/button';
import { motionPresets } from '@tabtalk/design/motion';
import { message as uiMessage } from '@tabtalk/i18n';
import { connectionNotices, readonlyNotice, type ConnectionStatus } from '../../../runtime/transport/connection';
import { PageState } from '../ui/page-state';
import { Band } from '../ui/wait';
import { Swap } from '../ui/motion-details';
import type { TabtalkController } from '../app/use-tabtalk';
import { pageIssue, type ConnectionScope } from './page-issue';
import { useExtensionUpdate } from './extension-update';
import { StatusCard, type StatusAction } from './status-card';
import s from '../ui/refinement.module.css';

export function useReconnect(c: TabtalkController) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  async function reconnect() {
    if (pending.current) return;
    pending.current = true; setBusy(true);
    try { await c.live.command('reconnect'); }
    catch { /* The shared connection notice owns failure feedback. */ }
    finally { pending.current = false; setBusy(false); }
  }
  return { reconnect, busy: busy || Boolean(c.live.state.connection.retrying) };
}

/** The runtime keeps trying on its own in these states, so the action only asks it to try now. */
const retriesOnItsOwn = (status: ConnectionStatus | undefined) => status === 'service-unavailable' || status === 'messaging-unavailable';

/**
 * The one action a connection state offers, or none: Update when the service refuses this version; nothing while it is still connecting
 * (it is already trying); Retry now while it retries on its own; Reconnect otherwise.
 */
function useIssueAction(c: TabtalkController, status: ConnectionStatus | undefined): StatusAction | undefined {
  const t = useTranslations();
  const { reconnect, busy } = useReconnect(c);
  const update = useExtensionUpdate(c);
  if (!status || status === 'connected' || status === 'connecting') return undefined;
  if (status === 'update-required') return { label: update.busy ? t('extension.copy.updateChecking') : t('extension.copy.update'), busy: update.busy, run: () => void update.run(), primary: true };
  return { label: busy ? t('extension.copy.reconnecting') : t(retriesOnItsOwn(status) ? 'extension.copy.retryNow' : 'extension.copy.reconnect'), busy, run: () => void reconnect() };
}

export { pageIssue, type ConnectionScope } from './page-issue';
function issueTitle(status: ConnectionStatus, scope: ConnectionScope) {
  return status === 'connected' ? undefined : scope === 'service' && status === 'connecting' ? uiMessage('extension.runtime.serviceConnectingTitle') : connectionNotices[status].title;
}
function IssueIcon({ status }: { status: ConnectionStatus }) {
  const Icon = status === 'update-required' ? ArrowUpCircle : status === 'network-offline' ? WifiOff : status === 'connecting' ? LoaderCircle : status === 'initialization-failed' ? CircleAlert : ServerOff;
  return <Icon className={status === 'connecting' ? s.spin : undefined} />;
}

/** Days a left squad's history stays readable on this device at most; a shorter squad message period ends it sooner. */
const FORMER_TEAM_DAYS = 30;

/**
 * Connection trouble or a read-only squad, in the chat's top slot: the Watching chips are empty then anyway. The consequence is the card's
 * second line, never only a tooltip. A read-only squad states the fact and how long its history stays; reconnecting would not give the
 * right to speak back, so it offers no action, and a connection problem only replaces its second line.
 */
export function SessionCard({ c }: { c: TabtalkController }) {
  const text = useText();
  const t = useTranslations();
  const action = useIssueAction(c, c.connection);
  const issue = c.connection === 'connected' ? undefined : connectionNotices[c.connection];
  if (c.team.readonly) {
    const days = Math.min(FORMER_TEAM_DAYS, c.team.retentionDays ?? FORMER_TEAM_DAYS);
    return <StatusCard tone="plain" icon={<LockKeyhole />} title={text(readonlyNotice(c.team.readonlyReason).title)}
      detail={issue ? text(issue.title) : t('extension.runtime.readonlyKept', { days })} />;
  }
  if (!issue) return null;
  return <StatusCard tone={c.connection === 'connecting' ? 'plain' : 'warning'} icon={<IssueIcon status={c.connection} />}
    title={<Swap k={c.connection}>{text(issue.title)}</Swap>} detail={text(issue.detail)} action={action} />;
}

/**
 * The same card at the top of a secondary page whose content comes from the server. It opens and closes in place (height and fade),
 * so the page below slides instead of jumping; nothing is shown while connected.
 */
export function ConnectionCard({ c, scope = 'service' }: { c: TabtalkController; scope?: ConnectionScope }) {
  const text = useText();
  const reduced = useReducedMotion();
  const status = pageIssue(c, scope);
  const action = useIssueAction(c, status);
  const title = status && issueTitle(status, scope);
  return <AnimatePresence initial={false}>
    {status && title && <motion.div key="connection" style={{ overflow: 'hidden', flexShrink: 0 }} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0, marginBottom: -16 }} transition={reduced ? motionPresets.reduced : { type: 'spring', stiffness: 420, damping: 38 }}>
      <StatusCard tone={status === 'connecting' ? 'plain' : 'warning'} icon={<IssueIcon status={status} />} title={<Swap k={status}>{text(title)}</Swap>} action={action} />
    </motion.div>}
  </AnimatePresence>;
}

/**
 * A whole page that cannot show anything without the connection: the state in one sentence and at most one action. While the runtime is
 * still trying, a band of light runs through the sentence, and the action asks it to retry now.
 */
export function ConnectionState({ c, scope = 'service', fallback }: { c: TabtalkController; scope?: ConnectionScope; fallback?: string }) {
  const text = useText();
  const t = useTranslations();
  const status = pageIssue(c, scope);
  const action = useIssueAction(c, status);
  const title = status ? issueTitle(status, scope) : undefined;
  const trying = !title || status === 'connecting' || retriesOnItsOwn(status) || Boolean(action?.busy);
  return <PageState busy={status === 'connecting' || !title} title={<Band active={trying}>{title ? text(title) : fallback}</Band>}
    action={action && <Button variant={action.primary ? 'primary' : 'surface'} loadingLabel={t('common.working')} loading={action.busy} onClick={action.run}>{action.label}</Button>} />;
}

/**
 * Controls that only the server can carry out. Without it they are disabled in place (a native disabled fieldset, laid out as if absent),
 * so nothing invites a tap that can only fail; the page's connection card says why.
 */
export function NeedsService({ c, children }: { c: TabtalkController; children: ReactNode }) {
  return <fieldset disabled={Boolean(pageIssue(c, 'service'))} style={{ display: 'contents' }}>{children}</fieldset>;
}
