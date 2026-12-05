'use client';
import { DAY_MS } from '@tabtalk/shared/units';
import { InlineFeedback } from '@tabtalk/ui/inline-feedback';
import { Button } from '@tabtalk/ui/button';
import { message as uiMessage } from '@tabtalk/i18n';
import { useTranslations } from 'use-intl';
import { useState } from 'react';
import type { TeamInvite } from '../../../runtime/rooms/contract-types';
import { TeamAvatar } from './team-avatar';
import { roomPerson, useRoomRead } from '../rooms/rooms';
import type { TabtalkController } from '../app/use-tabtalk';
import l from './lobby.module.css';

/** Discover squads › Invited you: squads someone met in danmaku invited you to, first on the page in one card. Each row says who invited, the head count and
 * how many days are left. Join joins at once; Ignore keeps that squad from asking again for a week. */
export function ReceivedInvites({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const read = useRoomRead(c, 'invites');
  const invites = c.live.state.rooms.invites ?? [];
  const feedback = read.status === 'error' ? <InlineFeedback tone="error" action={{ label: t('common.retry'), onClick: read.retry }}>{t('common.error')}</InlineFeedback> : null;
  if (!invites.length) return feedback;
  return <section className={l.received} aria-labelledby="received-invites">
    <h2 id="received-invites" className={l.groupHead}>{t('extension.invite.received', { count: invites.length })}</h2>
    {feedback}
    <div className={l.rows}>{invites.map(invite => <InviteRow key={invite.id} c={c} invite={invite} />)}</div>
  </section>;
}

function InviteRow({ c, invite }: { c: TabtalkController; invite: TeamInvite }) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const from = roomPerson(c, invite.from, t('common.member'));
  const avatar = c.live.state.rooms.avatars[`team:${invite.team.id}`];
  async function run(name: 'invite-accept' | 'invite-ignore') {
    if (busy) return;
    setBusy(true);
    try {
      const result = await c.run(name, { id: invite.id });
      if (name === 'invite-accept' && result && 'teamId' in result && result.teamId) { c.chooseTeam(result.teamId); c.setNotice(uiMessage('extension.invite.joined', { name: invite.team.name })); }
    } finally { setBusy(false); }
  }
  const days = Math.max(1, Math.ceil((invite.expiresAt - c.now) / DAY_MS));
  return <div className={l.row} data-wrap>
    <TeamAvatar team={{ id: invite.team.id, name: invite.team.name, avatar }} size="sm" />
    <span className={l.rowText}><strong>{invite.team.name}</strong><small>{t('extension.invite.from', { name: from.name, count: invite.team.memberCount })} · {t('extension.invite.expires', { count: days })}</small></span>
    <Button size="sm" variant="quiet" disabled={busy} onClick={() => void run('invite-ignore')}>{t('extension.invite.ignore')}</Button>
    <Button size="sm" variant="primary" disabled={busy} onClick={() => void run('invite-accept')}>{t('extension.invite.accept')}</Button>
  </div>;
}
