'use client';
import { Button } from '@tabtalk/ui/button';
import { Input } from '@tabtalk/ui/field';
import { InlineFeedback } from '@tabtalk/ui/inline-feedback';
import { useTranslations } from 'use-intl';
import { Check, Copy, UsersRound } from 'lucide-react';
import { CountText } from '../ui/motion-details';
import { TeamAvatar } from './team-avatar';
import { useCopyInvite } from './invitation-panel';
import type { TabtalkController } from '../app/use-tabtalk';
import s from './new-team.module.css';

/** An owner's empty, friendless team. Inviting someone or saying something ends it for good. */
export function showsNewTeam(c: TabtalkController) {
  return !c.live.state.preferences.startedTeams?.includes(c.current) && Boolean(c.canWrite) && c.team.owner === c.data.self && c.team.memberIds.length <= 1 && !c.currentMessages.length;
}

/** A new team's first screen: the team itself, centred, and the one thing to do next — copy its invitation link. Any other team without
 * messages shows the same face, name and headcount alone (`invite` off): no button, no prompt. A failed copy says why right under the button. */
export function NewTeam({ c, invite = true }: { c: TabtalkController; invite?: boolean }) {
  const t = useTranslations();
  const link = useCopyInvite(c);
  const count = c.team.memberCount ?? c.team.memberIds.length;
  return <section className={s.newTeam} aria-labelledby="new-team-name">
    <TeamAvatar team={c.team} size="xl" />
    <h2 id="new-team-name" className={s.nameLine}><span className={s.name}>{c.team.name}</span><span className={s.count}><UsersRound size={14} aria-hidden="true" /><CountText text={t('extension.dynamic.peopleCount', { count })} value={count} /></span></h2>
    {invite && <Button variant={link.copied ? "surface" : "primary"} className={s.copy} data-tour="invite" disabled={link.busy} aria-busy={link.busy || undefined} onClick={() => void link.copy()}>
      {link.copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      <span aria-live="polite">{link.copied ? t('extension.newTeam.copied') : t('extension.copy.copyInvite')}</span>
    </Button>}
    {invite && link.manual && <Input className={s.copy} aria-label={t('extension.copy.manualInviteCopy')} readOnly value={link.manual} onFocus={event => event.currentTarget.select()} />}
    {invite && link.error && <InlineFeedback tone="error" className={s.copy}>{link.error}</InlineFeedback>}
  </section>;
}
