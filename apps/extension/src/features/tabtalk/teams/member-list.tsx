'use client';
import { tagKey, tagLabel } from '../../../domain/account/profile-tags';
import { localeOrEnglish, pastTime, message as uiMessage } from '@tabtalk/i18n';
import { useLocale, useTranslations } from 'use-intl';
import { motion, useReducedMotion } from 'motion/react';
import { motionPresets } from '@tabtalk/design/motion';
import { AtSign, Check, Flag, Globe2, MessageSquare, UserPlus, UserRoundMinus, ArrowRightLeft, ChevronRight, MoreHorizontal } from 'lucide-react';
import { TEAM_MEMBER_LIMIT } from '@tabtalk/shared/rules/teams';
import { Input } from '@tabtalk/ui/field';
import { InlineFeedback } from '@tabtalk/ui/inline-feedback';
import { useCopyInvite } from './invitation-panel';
import { Button, IconButton } from '@tabtalk/ui/button';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@tabtalk/ui/menu';
import styles from './member-list.module.css';
import { Count, CountText } from '../ui/motion-details';
import { PersonAvatar } from '../ui/primitives';
import { personFor, type Person } from '../../../domain/account/model';
import { watchKey } from '../viewing/watch-groups';
import type { TabtalkController } from '../app/use-tabtalk';
import s from '../app/tabtalk.module.css';
import edge from '../feedback/edge-states.module.css';

/** The head count beside the Members title: members over the squad limit. */
export function MembersCount({ c }: { c: TabtalkController }) {
  const count = c.team.memberCount ?? c.team.memberIds.length;
  return <span className={styles.titleCount}> <Count value={count} />/{TEAM_MEMBER_LIMIT}</span>;
}

/** Members: the captain's Invite friends and Join requests on top, then members grouped Online (active and away) and Offline once presence is known,
 * one ungrouped card while it is not; you first, without the ··· menu. Removed members have their own group with Allow rejoining. */
export function Members({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const reduced = useReducedMotion();
  const owner = c.team.owner === c.data.self;
  const manager = owner && c.canWrite;
  const link = useCopyInvite(c);
  const requests = c.requests.filter(request => request.teamId === c.current).length;
  const presenceKnown = !c.disconnected && c.team.memberIds.some(id => c.people.find(person => person.id === id)?.presence !== undefined);
  const filter = c.data.views.find(view => watchKey(view) === c.memberFilter);
  const members = c.team.memberIds.map(id => personFor(c.people, id, t('common.member'))).filter(person => {
    if (c.selectingOwner) return person.id !== c.data.self;
    if (!c.memberFilter) return true;
    const view = c.data.views.find(view => view.id === person.viewing);
    return Boolean(view && watchKey(view) === c.memberFilter);
  });
  // You first; the rest keep the squad's order.
  if (!c.selectingOwner) members.sort((a, b) => Number(b.id === c.data.self) - Number(a.id === c.data.self));
  const bans = manager && !c.selectingOwner && !c.memberFilter ? c.live.state.remoteTeams.find(team => team.id === c.current)?.bans ?? [] : [];
  function transfer(person: Person) {
    c.setConfirmation({ title: uiMessage('extension.dynamic.transferOffer', { name: (person.name) ?? '' }), description: uiMessage('extension.copy.transferAcceptance'), confirm: async () => {
      await c.live.command('transfer', { teamId: c.current, action: 'request', accountId: person.id });
      c.go('team');
    } });
  }
  if (c.selectingOwner) return members.length ? <div className={styles.card}>{members.map(person => <button type="button" className={edge.memberChoice} key={person.id} onClick={() => transfer(person)}><PersonAvatar person={person} /><span>{person.name}</span><ChevronRight size={16} /></button>)}</div>
    : <p className={edge.quietState}>{t('extension.copy.noEligibleOwner')}</p>;
  const row = (person: Person) => {
    const self = person.id === c.data.self;
    const known = c.people.some(item => item.id === person.id);
    const view = c.data.views.find(item => item.id === person.viewing);
    const canManage = manager && !self;
    const canMention = !self && c.canWrite;
    const away = presenceKnown && person.presence === 'away';
    const detail = Boolean(away || person.bio || person.tags?.length);
    return <motion.div className={styles.row} key={person.id} data-offline={(presenceKnown && !self && person.presence === 'offline') || undefined}
      layout={reduced ? false : 'position'} transition={reduced ? motionPresets.reduced : motionPresets.reorder}>
      <PersonAvatar person={person} onClick={known ? () => c.setPersonId(person.id) : undefined} />
      <div><span className={styles.memberTitle}>{known ? <button type="button" className={styles.memberName} onClick={() => c.setPersonId(person.id)}>{person.name}</button> : <strong>{person.name}</strong>}{person.id === c.team.owner && <small className={styles.memberRole}>{t('extension.copy.owner')}</small>}</span>
        {detail && <span className={styles.memberBio}>{away && <span className={styles.away}>{t('extension.copy.presenceAway')}</span>}{person.tags?.map(tag => <b key={tagKey(tag)} className={styles.memberTag}>{tagLabel(tag, t)}</b>)}{person.bio && <span>{person.bio}</span>}</span>}</div>
      {!self && <Menu boundarySelector="[data-tabtalk-app]" align="end">
        <MenuTrigger asChild><IconButton label={t('extension.dynamic.memberActions', { name: (person.name) ?? '' })} size="sm" variant="quiet"><MoreHorizontal size={16} /></IconButton></MenuTrigger>
        <MenuContent aria-label={t('extension.dynamic.memberActions', { name: (person.name) ?? '' })} className={styles.menu}>
        <MenuItem icon={<Flag size={16} />} onClick={() => { c.setReportTarget({ kind: 'account', targetId: person.id, preview: `${person.name} #${person.id}` }); c.go('report'); }}>{t('extension.copy.reportAccount')}</MenuItem>
        {canMention && <MenuItem icon={<AtSign size={16} />} onClick={() => { c.mention(person.id); c.go('chat'); }}>@ {person.name}</MenuItem>}
        {view && <MenuItem icon={<Globe2 size={16} />} onClick={() => { c.selectAsset(view.id); }}>{t('extension.copy.openViewing')}</MenuItem>}
        {canManage && <><MenuItem icon={<UserRoundMinus size={16} />} onClick={() => { c.setConfirmation({ title: uiMessage('extension.dynamic.removeMember', { name: (person.name) ?? '' }), description: uiMessage('extension.copy.removeMemberDescription'), action: uiMessage('extension.copy.removeMember'), danger: true, confirm: async () => { await c.live.command('remove', { teamId: c.current, accountId: person.id }); } }); }}>{t('extension.copy.removeMember')}</MenuItem><MenuItem icon={<ArrowRightLeft size={16} />} onClick={() => { transfer(person); }}>{t('extension.copy.transferTeam')}</MenuItem></>}
      </MenuContent></Menu>}
    </motion.div>;
  };
  // You are here, so you are online.
  const isOnline = (person: Person) => person.id === c.data.self || person.presence === 'active' || person.presence === 'away';
  const online = members.filter(isOnline);
  const offline = members.filter(person => !isOnline(person));
  const groups: [string | undefined, Person[]][] = presenceKnown && !c.memberFilter ? [[t('extension.dynamic.onlineGroup', { count: online.length }), online], [t('extension.dynamic.offlineGroup', { count: offline.length }), offline]] : [[undefined, members]];
  return <>
    {manager && !c.memberFilter && <div className={styles.card}>
      <button type="button" className={styles.action} data-invite disabled={link.busy} aria-busy={link.busy || undefined} onClick={() => void link.copy()}><span className={styles.actionMark}>{link.copied ? <Check size={16} /> : <UserPlus size={16} />}</span><span className={styles.actionText}><strong>{t('extension.tour.inviteTitle')}</strong><small aria-live="polite">{link.copied ? t('extension.newTeam.copied') : t('extension.copy.copyInviteLifetime')}</small></span></button>
      <button type="button" className={styles.action} onClick={() => c.go('requests')}><span className={styles.actionMark}><MessageSquare size={16} /></span><span className={styles.actionText}><strong>{t('extension.copy.joinRequests')}</strong></span>{requests > 0 && <span className={styles.count}><Count value={requests} /></span>}<ChevronRight size={15} aria-hidden="true" /></button>
    </div>}
    {link.manual && <Input aria-label={t('extension.copy.manualInviteCopy')} readOnly value={link.manual} onFocus={event => event.currentTarget.select()} />}
    {link.error && <InlineFeedback tone="error">{link.error}</InlineFeedback>}
    {c.memberFilter && <div className={s.listCaption}><span><CountText last text={t('extension.dynamic.viewingMembersCaption', { name: filter?.name ?? t('extension.copy.thisPage'), count: members.length })} value={members.length} /></span></div>}
    {groups.filter(([, people]) => people.length).map(([title, people]) => <section key={title ?? 'all'} className={styles.group} aria-label={title}>
      {title && <h2 className={styles.head}>{title}</h2>}
      <div className={styles.card}>{people.map(row)}</div>
    </section>)}
    {!members.length && <p className={edge.quietState}>{c.memberFilter ? t('extension.copy.nobodyViewing') : t('extension.copy.noMembers')}</p>}
    {bans.length > 0 && <section className={styles.group} aria-label={t('extension.copy.removedMembers')}>
      <h2 className={styles.head}>{t('extension.dynamic.removedGroup', { count: bans.length })}</h2>
      <div className={styles.card}>{bans.map(ban => <div key={ban.accountId} className={styles.row} data-removed>
        <PersonAvatar person={{ ...personFor(c.people, ban.accountId, ban.nickname || t('common.member')), presence: undefined }} />
        <div><span className={styles.memberTitle}><strong>{ban.deleted ? t('common.deletedMember') : ban.nickname || t('common.member')}</strong></span></div>
        <Button size="sm" className={styles.pill} onClick={() => void c.run('unban', { teamId: c.current, accountId: ban.accountId })}>{t('extension.copy.allowRejoin')}</Button>
      </div>)}</div>
    </section>}
  </>;
}

export function Requests({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const locale = useLocale();
  const requests = c.requests.filter(request => request.teamId === c.current);
  return <>{requests.map(request => {
    const person = personFor(c.people, request.personId, t('common.member'));
    const known = c.people.some(item => item.id === person.id);
    return <div className={s.requestRow} key={request.id}><PersonAvatar person={person} onClick={known ? () => c.setPersonId(person.id) : undefined} /><div><strong>{person.name}</strong>{request.text && <p>{request.text}</p>}{request.createdAt && <small>{pastTime(request.createdAt, localeOrEnglish(locale), c.now)}</small>}<div className={s.inlineActions}><Button size="sm" onClick={() => c.approve(request.id, false)}>{t('extension.copy.reject')}</Button><Button size="sm" variant="primary" onClick={() => c.approve(request.id, true)}>{t('extension.copy.approve')}</Button></div></div></div>;
  })}{!requests.length && <p className={edge.quietState}>{t('extension.copy.noRequests')}</p>}</>;
}
