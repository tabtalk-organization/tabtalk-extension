'use client';
import { LevelChip } from './team-level';
import type { TeamRetentionDays } from '@tabtalk/shared/contracts/team-model';

import { localeOrEnglish, message as uiMessage,failureText } from '@tabtalk/i18n';
import { useRef, useState } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { ArrowRightLeft, Bell, ChevronRight, Clock, Lock, LogOut, Trash2, Users, UserPlus } from 'lucide-react';
import { Button } from '@tabtalk/ui/button';
import { Switch } from '@tabtalk/ui/switch';
import { Count } from '../ui/motion-details';
import { useSavingSwitch } from '../ui/use-saving-switch';
import { TeamAvatar } from './team-avatar';
import { InvitationPanel } from './invitation-panel';
import { defaultRetentionDays, isShorterRetention, readonlyKept, readonlyKeptUntil, retentionFromKey, retentionKey, retentionOptions, retentionPeriod } from './retention';
import { PersonAvatar } from '../ui/primitives';
import { personFor } from '../../../domain/account/model';
import { useText } from '../ui/text';
import { RecruitmentSettings } from './lobby';
import { SettingControl, SettingCount, SettingGroup, SettingItem, ValueSelect, settingRows as r } from '../settings/setting-rows';
import type { TabtalkController } from '../app/use-tabtalk';
import { NeedsService } from '../feedback/session-notice';
import s from './team-settings.module.css';

/** Squad settings: the squad's face as one way into its details, then (captain) the invitation rows, members and requests, recruiting and permissions with
 * what going public shows, messages, and last the one card of actions that end something, each saying what it does. A member's page is the short version. */
export function TeamSettings({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const text = useText();
  const locale = localeOrEnglish(useLocale());
  const owner = c.team.owner === c.data.self && c.canWrite;
  const requests = c.requests.filter(request => request.teamId === c.current).length;
  const remote = c.live.state.remoteTeams.find(team => team.id === c.current);
  const invite = useSavingSwitch(Boolean(remote?.membersCanInvite));
  const mute = useSavingSwitch(c.team.muted);
  const transfer = remote?.transfer;
  const receiving = transfer?.toId === c.data.self;
  const retention = c.team.retentionDays ?? defaultRetentionDays;
  const retentionPending = useRef(false);
  const [retentionBusy, setRetentionBusy] = useState(false);
  function changeRetention(days: TeamRetentionDays | undefined) {
    if (days === undefined || days === retention || retentionPending.current) return;
    const apply = async () => {
      if (retentionPending.current) return;
      retentionPending.current = true;
      setRetentionBusy(true);
      try {
        await c.live.command('retention', { teamId: c.current, retentionDays: days });
      } finally {
        retentionPending.current = false;
        setRetentionBusy(false);
      }
    };
    if (isShorterRetention(days, retention)) c.setConfirmation({ title: uiMessage('extension.copy.retentionShorterTitle'), description: uiMessage('extension.dynamic.retentionShorterDescription', { period: text(retentionPeriod(days)) }), confirm: apply });
    else void apply().catch(error => c.setConfirmation({ title: uiMessage('common.error'), description: failureText(error), action: uiMessage('common.retry'), confirm: apply }));
  }
  const members = () => { c.setMemberFilter(undefined); c.go('members'); };
  const dissolve = () => c.setConfirmation({ title: uiMessage('extension.copy.dissolveTitle'), description: uiMessage('extension.copy.dissolveDescription'), action: uiMessage('extension.copy.dissolveTeam'), danger: true, confirm: () => { const { current, team } = c; const done = () => c.exitTeam(current, uiMessage('extension.start.dissolvedNotice', { name: team.name })); return c.live.command('dissolve', { teamId: current }).then(done); } });
  const count = c.team.memberCount ?? c.team.memberIds.length;
  const faces = c.team.memberIds.slice(0, 3).map(id => personFor(c.people, id, t('common.member')));

  return <div className={s.page}>
    {/* One target: the whole face opens the squad details, where the captain also changes the picture. */}
    <button type="button" className={s.identity} onClick={() => c.go('team-profile')}>
      <TeamAvatar team={c.team} size="xl" />
      <strong>{c.team.name}</strong>
      {c.team.description && <span className={s.identityDescription}>{c.team.description}</span>}
      <span className={s.identityMeta}><LevelChip level={c.team.activity?.level ?? 1} /><span>{t('extension.dynamic.teamRole', { count, role: c.team.readonly ? 'none' : c.team.owner === c.data.self ? 'owner' : 'member' })}</span><span className={s.identityLink}>{t('extension.copy.editTeam')}<ChevronRight size={14} aria-hidden="true" /></span></span>
    </button>

    {c.team.readonly && <section className={s.readonly} aria-label={t('extension.copy.leftTeam')}><Lock size={16} aria-hidden="true" /><p><strong>{t('extension.dynamic.readonlyTitle', { reason: c.team.readonlyReason === 'removed' || c.team.readonlyReason === 'dissolved' ? c.team.readonlyReason : 'left' })}</strong><span>{text(readonlyKept(readonlyKeptUntil(remote), locale))}</span></p></section>}

    {transfer && c.canWrite && (owner || receiving) && <section className={s.transfer} aria-label={t('extension.copy.teamTransfer')}>
      <p>{receiving ? t('extension.copy.transferOffered') : t('extension.copy.transferWaiting')}</p>
      <div>{receiving ? <><Button size="sm" onClick={() => void c.run('transfer', { teamId: c.current, action: 'reject' })}>{t('extension.copy.reject')}</Button><Button size="sm" variant="primary" onClick={() => void c.run('transfer', { teamId: c.current, action: 'accept' })}>{t('extension.copy.acceptTransfer')}</Button></> : <Button size="sm" onClick={() => void c.run('transfer', { teamId: c.current, action: 'cancel' })}>{t('extension.copy.cancelTransfer')}</Button>}</div>
    </section>}

    <NeedsService c={c}>
    {owner && <SettingGroup label={t('extension.copy.joiningGroup')}><InvitationPanel key={c.current} c={c} /></SettingGroup>}
    </NeedsService>

    <SettingGroup label={t('extension.copy.teamMembers')}>
      <SettingItem icon={<Users size={16} />} title={t('extension.copy.teamMembers')} value={<><span className={s.faces} aria-hidden="true">{faces.map(person => <PersonAvatar key={person.id} person={{ ...person, presence: undefined }} size="xs" />)}</span><Count value={count} /></>} onClick={members} />
      {owner && <SettingItem icon={<UserPlus size={16} />} title={t('extension.copy.joinRequests')} value={requests > 0 ? <SettingCount><Count value={requests} /></SettingCount> : undefined} onClick={() => c.go('requests')} />}
    </SettingGroup>

    <NeedsService c={c}>
    {owner && <SettingGroup title={t('extension.copy.recruitingGroup')}>
      <RecruitmentSettings c={c} />
      <SettingControl icon={<UserPlus size={16} />}><Switch className={r.switch} label={t('extension.invite.membersCan')} checked={invite.checked} pending={invite.pending} refused={invite.refused} onChange={event => { const on = event.currentTarget.checked, teamId = c.current; void invite.save(on, async () => await c.run('team-invite-permission', { teamId, on }) !== undefined); }} /></SettingControl>
    </SettingGroup>}

    <SettingGroup title={t('extension.copy.messagesGroup')}>
      {owner
        ? <SettingControl icon={<Clock size={16} />}><label className={r.label} htmlFor="team-retention">{t('extension.copy.messageRetention')}</label><ValueSelect id="team-retention" value={retentionKey(retention)} disabled={retentionBusy} onChange={event => changeRetention(retentionFromKey(event.target.value))} options={retentionOptions.map(days => [retentionKey(days), text(retentionPeriod(days))] as const)} /></SettingControl>
        : <SettingItem icon={<Clock size={16} />} title={t('extension.copy.messageRetention')} end={text(retentionPeriod(retention))} />}
      <SettingControl icon={<Bell size={16} />}><Switch className={r.switch} label={t('extension.copy.muteMessages')} checked={mute.checked} pending={mute.pending} refused={mute.refused} onChange={event => { const muted = event.target.checked, teamId = c.current; void mute.save(muted, async () => await c.run('team-preferences', { teamId, muted }) !== undefined); }} /></SettingControl>
    </SettingGroup>

    {owner && <SettingGroup><SettingItem icon={<ArrowRightLeft size={16} />} title={t('extension.copy.transferTeam')} disabled={Boolean(transfer)} onClick={() => { c.setMemberFilter(undefined); c.setSelectingOwner(true); c.go('members'); }} /></SettingGroup>}
    {/* The page's one destructive action, alone in the last card, its consequence under its name. */}
    {c.canWrite && <SettingGroup>
      {owner
        ? <SettingItem tone="danger" icon={<Trash2 size={16} />} title={t('extension.copy.dissolveTeam')} detail={t('extension.copy.dissolveConsequence')} onClick={dissolve} />
        : <SettingItem tone="danger" icon={<LogOut size={16} />} title={t('extension.copy.leaveTeam')} detail={t('extension.copy.leaveConsequence')} onClick={c.leave} />}
    </SettingGroup>}
    </NeedsService>
  </div>;
}
