'use client';
import { useState } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { motion, useReducedMotion } from 'motion/react';
import { Zap } from 'lucide-react';
import { failureText } from '@tabtalk/i18n';
import { Button } from '@tabtalk/ui/button';
import { Field, Input, Textarea } from '@tabtalk/ui/field';
import { Tooltip } from '@tabtalk/ui/tooltip';
import { TEAM_DESCRIPTION_LENGTH, TEAM_LEVEL_THRESHOLDS, TEAM_NAME_LENGTH } from '@tabtalk/shared/rules/teams';
import { Count, Swap } from '../ui/motion-details';
import { Chip, type ChipTone } from '../ui/chip';
import { useTextState } from '../ui/text';
import { SettingGroup } from '../settings/setting-rows';
import { AvatarEditor } from '../account/avatar-editor';
import { NeedsService } from '../feedback/session-notice';
import { characterLength } from '../../../domain/chat/model';
import { TeamAvatar } from './team-avatar';
import type { TabtalkController } from '../app/use-tabtalk';
import s from './team-level.module.css';

const tones: Record<number, ChipTone> = { 1: 'neutral', 2: 'accent', 3: 'blue', 4: 'purple' };
const spring = { type: 'spring', stiffness: 120, damping: 20 } as const;

/** Squad level as a chip; the same chip wherever a team is listed. */
export function LevelChip({ level, size }: { level: number; size?: 'md' }) {
  return <Chip tone={tones[level]} size={size} icon={<Zap />}><Swap k={String(level)}><span>Lv{level}</span></Swap></Chip>;
}

/** Squad details, the same page for everyone: who the squad is, then its level. The captain's Edit opens the form in place of the heading. */
export function TeamProfile({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const [editing, setEditing] = useState(false);
  const owner = c.team.owner === c.data.self && c.canWrite;
  return <div className={s.page}>
    {owner && editing
      ? <NeedsService c={c}><TeamProfileForm c={c} onClose={() => setEditing(false)} /></NeedsService>
      : <header className={s.identity}>
        <TeamAvatar team={c.team} size="lg" />
        <span className={s.identityText}><strong>{c.team.name}</strong>{c.team.description && <span>{c.team.description}</span>}</span>
        {owner && <Button size="sm" variant="quiet" onClick={() => setEditing(true)}>{t('extension.copy.edit')}</Button>}
      </header>}
    <TeamLevel c={c} />
  </div>;
}

function TeamProfileForm({ c, onClose }: { c: TabtalkController; onClose: () => void }) {
  const t = useTranslations();
  const [name, setName] = useState(c.team.name);
  const [description, setDescription] = useState(c.team.description);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useTextState();
  const nameError = characterLength(name.trim()) > TEAM_NAME_LENGTH ? t('extension.copy.teamNameLimit') : '';
  const descriptionLength = characterLength(description.trim());
  const descriptionError = descriptionLength > TEAM_DESCRIPTION_LENGTH ? t('extension.copy.descriptionLimit') : '';
  const changed = name.trim() !== c.team.name || description.trim() !== c.team.description.trim();
  return <form className={s.form} onSubmit={async event => {
    event.preventDefault(); if (busy || !changed || nameError || descriptionError || !name.trim()) return;
    setBusy(true); setError('');
    try {
      await c.live.command('team', { teamId: c.current, name: name.trim(), description: description.trim() });
      onClose();
    } catch (failure) { setError(failureText(failure, 'extension.copy.teamSaveFailed')); }
    finally { setBusy(false); }
  }}>
    <div className={s.formHead}>
      <AvatarEditor c={c} team><TeamAvatar team={c.team} size="lg" /></AvatarEditor>
      <Field label={t('extension.copy.teamName')} hideLabel error={nameError} className={s.formName}>{props => <Input {...props} required value={name} disabled={busy} autoFocus onChange={event => { setName(event.target.value); setError(''); }} />}</Field>
    </div>
    <Field label={t('extension.copy.description')} hideLabel error={descriptionError} counter={descriptionLength > TEAM_DESCRIPTION_LENGTH - 10 ? <><Count value={descriptionLength} />/{TEAM_DESCRIPTION_LENGTH}</> : undefined}>{props => <Textarea {...props} placeholder={t('extension.copy.description')} value={description} disabled={busy} onChange={event => { setDescription(event.target.value); setError(''); }} />}</Field>
    {error && <p className={s.error} role="alert">{error}</p>}
    <div className={s.formActions}>
      <Button size="sm" disabled={busy} onClick={onClose}>{t('common.cancel')}</Button>
      <Button size="sm" loadingLabel={t('common.working')} type="submit" variant="primary" loading={busy} disabled={!changed || !name.trim() || Boolean(nameError || descriptionError)}>{t('extension.copy.save')}</Button>
    </div>
  </form>;
}

/** Squad level: ring and activity side by side over a progress line, one stat line, then the four levels with the current one lit.
 * Nothing to buy; it follows how active the team is. Ring, line and the current row take the warning colour while a downgrade is pending. */
export function TeamLevel({ c }: { c: TabtalkController }) {
  const t = useTranslations(), locale = useLocale();
  const reduced = useReducedMotion();
  const summary = c.team.activitySummary;
  if (!summary) return <p className={s.empty} role="status">{t('extension.copy.loading')}</p>;
  const down = summary.downgrade;
  const thresholds: readonly number[] = TEAM_LEVEL_THRESHOLDS;
  const from = thresholds[summary.level - 1] ?? 0, to = thresholds[summary.level];
  const share = to === undefined ? 1 : Math.min(1, Math.max(0, (summary.points - from) / (to - from)));
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const stats: [string, string, string?][] = [
    [decimal.format(summary.averageDailyActive), t('extension.wallet.activeMembers')],
    [decimal.format(summary.averageDailyMessages), t('extension.wallet.dailyMessages')],
    [decimal.format(summary.sharedViewingHours), t('extension.wallet.sharedViewing'), t('extension.wallet.hoursUnit')],
  ];
  return <>
    <section className={s.hero} data-warn={down ? true : undefined} aria-label={t('extension.wallet.level')}>
      <div className={s.heroTop}>
        <span className={s.ring}>
          <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" className={s.track} />
            <motion.circle cx="50" cy="50" r="44" className={s.fill} initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: Math.max(share, .001) }} transition={reduced ? { duration: 0 } : spring} /></svg>
          <b><Swap k={String(summary.level)}><span>Lv{summary.level}</span></Swap></b>
        </span>
        <span className={s.score}>
          <small>{t('extension.wallet.activity')}</small>
          <strong><Count value={summary.points} /></strong>
          <small data-warn={down ? true : undefined}>{down
            ? t('extension.wallet.levelDown', { date: new Date(down.at).toLocaleDateString(locale, { month: 'short', day: 'numeric' }), level: down.level })
            : summary.nextLevel ? t('extension.wallet.levelNext', { count: summary.pointsToNextLevel, level: summary.nextLevel }) : t('extension.wallet.levelTop')}
            {summary.rank !== null && <> · {t('extension.wallet.heat')} #<Count value={summary.rank} /></>}</small>
        </span>
      </div>
      <span className={s.bar} aria-hidden="true"><motion.i initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: Math.max(share, .001) }} transition={reduced ? { duration: 0 } : spring} /></span>
    </section>
    <dl className={s.stats}>{stats.map(([value, label, unit]) => <div key={label}><dt>{label}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl>
    <SettingGroup title={t('extension.wallet.honor')} aside={<Tooltip content={t('extension.wallet.levelHowTip')}><span className={s.how} tabIndex={0}>{t('extension.wallet.levelHow')}</span></Tooltip>}>
      {TEAM_LEVEL_THRESHOLDS.map((points, index) => {
        const level = index + 1, current = summary.level === level, reached = summary.points >= points || summary.level >= level;
        return <div key={points} className={s.level} data-current={current || undefined} data-warn={current && down ? true : undefined} data-dim={!reached || undefined}>
          <LevelChip level={level} />
          <span><Count value={points} /></span>
          <small>{current ? t('extension.wallet.levelCurrent') : reached ? t('extension.wallet.levelReached') : t('extension.wallet.levelShort', { count: points - summary.points })}</small>
        </div>;
      })}
    </SettingGroup>
  </>;
}
