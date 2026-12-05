'use client';
import { AVATAR_BYTES, IMAGE_MIME_TYPES } from '@tabtalk/shared/rules/media';
import { message as uiMessage,MessageError,failureText } from '@tabtalk/i18n';

import { useTextState } from '../ui/text';

import { useTranslations } from 'use-intl';
import { use, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Camera, ImagePlus, Plus } from 'lucide-react';
import { Avatar } from '@tabtalk/ui/avatar';
import { Button, IconButton } from '@tabtalk/ui/button';
import { Tooltip } from '@tabtalk/ui/tooltip';
import { prepareImage } from '@tabtalk/ui/lib/image';
import { Dialog } from '@tabtalk/ui/dialog';
import { defaultAvatar, defaultAvatarOptions, TeamPortraits } from './default-avatar';
import { defaultTeamAvatar, defaultTeamAvatarOptions } from '../teams/default-team-avatar';
import type { TabtalkController } from '../app/use-tabtalk';
import { readImage } from './read-image';
import s from './avatar-editor.module.css';

type Choice = { src: string; label: string; data?: string; reset?: boolean };

/** Account/team key closes stale drafts when the user changes identity or destination. Children make the avatar itself the trigger. */
export function AvatarEditor({ c, team = false, compact = false, children }: { c: TabtalkController; team?: boolean; compact?: boolean; children?: ReactNode }) {
  return <AvatarControl key={`${c.data.self}:${team ? c.current : 'personal'}`} c={c} team={team} compact={compact}>{children}</AvatarControl>;
}

function AvatarControl({ c, team, compact, children }: { c: TabtalkController; team: boolean; compact: boolean; children?: ReactNode }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const permitted = !team || (c.team.owner === c.data.self && c.canWrite);
  if (!permitted) return null;
  return <>
    {children ? <Tooltip content={t('extension.copy.changeAvatar')}><button type="button" className={s.trigger} aria-label={t('extension.copy.changeAvatar')} onClick={() => setOpen(true)}>{children}<span className={s.badge} aria-hidden="true"><Camera size={14} /></span></button></Tooltip>
      : compact ? <Tooltip content={t('extension.copy.changeAvatar')}><IconButton label={t('extension.copy.changeAvatar')} variant="quiet" onClick={() => setOpen(true)}><ImagePlus size={16} /></IconButton></Tooltip>
      : <Button size="sm" onClick={() => setOpen(true)}>{t('extension.copy.changeAvatar')}</Button>}
    {open && <AvatarPicker c={c} team={team} onClose={() => setOpen(false)} />}
  </>;
}

/** A preset's picture as the data URL the avatar command takes; it must be one of the small bundled WebP files. */
export async function presetAvatarData(src: string) {
  const response = await fetch(src);
  if (!response.ok) throw new MessageError(uiMessage('extension.copy.avatarLoadFailed'));
  const blob = await response.blob();
  if (blob.type !== 'image/webp' || !blob.size || blob.size > 20_000) throw new MessageError(uiMessage('extension.copy.avatarInvalid'));
  return readImage(blob);
}

/** One scrolling row of the 24 personal presets, for the name step of account setup; the selected face carries the accent ring. */
export function AvatarStrip({ value, disabled, onChange }: { value: string; disabled?: boolean; onChange: (src: string) => void }) {
  const t = useTranslations();
  const strip = useRef<HTMLDivElement>(null);
  // The account's default face may sit past the visible end: start with it in view, without scrolling the page.
  useEffect(() => {
    const row = strip.current, selected = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row && selected) row.scrollLeft = Math.max(0, selected.offsetLeft - row.offsetLeft - (row.clientWidth - selected.offsetWidth) / 2);
  }, []);
  return <div ref={strip} className={s.strip} role="group" aria-label={t('extension.copy.personalAvatarCount', { count: defaultAvatarOptions.length })}>
    {defaultAvatarOptions.map(option => <button type="button" key={option.id} className={s.stripOption} disabled={disabled} aria-label={t(option.label)} aria-pressed={value === option.src} title={t(option.label)} onClick={() => onChange(option.src)}>
      <Avatar fallbackLabel={t(option.label)} name={t(option.label)} src={option.src} shape="circle" className={s.stripFace} />
    </button>)}
  </div>;
}

/** The selected cell is the preview: upload is the grid's first cell, a picture not among the presets (the saved one or a new upload) follows it. */
function AvatarPicker({ c, team, onClose }: { c: TabtalkController; team: boolean; onClose: () => void }) {
  const t = useTranslations();
  const input = useRef<HTMLInputElement>(null);
  const lock = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useTextState();
  const [choice, setChoice] = useState<Choice>();
  const accountId = c.data.self;
  const teamId = team ? c.current : undefined;
  const current = team ? c.team.avatar : 'avatar' in c.me ? c.me.avatar : undefined;
  const portraits = use(TeamPortraits);
  const fallback = (team ? defaultTeamAvatar(c.current) : portraits?.get(accountId) ?? defaultAvatar(accountId))!;
  const avatarId = team ? c.live.state.remoteTeams.find(item => item.id === teamId)?.avatarId : c.live.state.account?.avatarId;
  const options = team ? defaultTeamAvatarOptions : defaultAvatarOptions;
  const shown = choice?.src ?? current ?? fallback;
  const canSave = Boolean(choice) && !busy && !c.disconnected;
  const shape = team ? 'rounded' : 'circle';
  const own: Choice[] = [];
  if (current && !options.some(option => option.src === current)) own.push({ src: current, label: 'extension.copy.currentAvatar' });
  if (choice?.data) own.push(choice);

  async function upload(file?: File) {
    if (!file || lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const { blob } = await prepareImage(file, { maxBytes: AVATAR_BYTES, maxDimension: 256 });
      const data = await readImage(blob);
      if (alive.current) setChoice({ src: data, data, label: 'extension.copy.uploadedImage' });
    } catch (failure) {
      if (alive.current) setError(failureText(failure, 'extension.copy.imageReadFailed'));
    } finally { lock.current = false; if (alive.current) setBusy(false); }
  }

  async function save() {
    if (!choice || !canSave || lock.current) return;
    lock.current = true; setBusy(true); setError('');
    // Capture the destination before image I/O. Runtime and server re-check identity/ownership.
    const selected = choice;
    const live = c.live;
    try {
      if (selected.reset) {
        if (avatarId) await live.command('remove-avatar', { id: avatarId, accountId });
      } else {
        const data = selected.data ?? await presetAvatarData(selected.src);
        if (!alive.current) return;
        await live.command('avatar', { accountId, data, ...(teamId ? { teamId } : {}) });
      }
      if (alive.current) { c.setNotice(uiMessage('extension.copy.avatarUpdated')); onClose(); }
    } catch (failure) {
      if (alive.current) setError(failureText(failure, 'extension.copy.avatarSaveFailed'));
    } finally { lock.current = false; if (alive.current) setBusy(false); }
  }

  const cell = (item: Choice, key: string) => {
    const selected = !choice?.reset && shown === item.src;
    return <button type="button" className={s.option} key={key} disabled={busy} aria-label={t(item.label)} aria-pressed={selected} title={t(item.label)} onClick={() => { setChoice(item); setError(''); }}>
      <Avatar fallbackLabel={t(item.label)} name={t(item.label)} src={item.src} shape={shape} className={s.thumbnail} />
    </button>;
  };
  return <Dialog open placement="bottom" title={team ? t('extension.copy.changeTeamAvatar') : t('extension.copy.changePersonalAvatar')} boundarySelector="[data-tabtalk-app]" pending={busy}
    onOpenChange={open => { if (!open && !lock.current) onClose(); }}
    headerAction={<IconButton label={t('common.back')} variant="quiet" disabled={busy} onClick={onClose}><ArrowLeft /></IconButton>}
    footer={<><Button disabled={busy} onClick={onClose}>{t('common.cancel')}</Button><Button loadingLabel={t('common.working')} variant="primary" disabled={!canSave} loading={busy} onClick={() => void save()}>{t('extension.copy.saveAvatar')}</Button></>}>
    <div className={s.picker} data-avatar-picker={team ? 'team' : 'personal'} data-shape={shape}>
      <input ref={input} type="file" accept={IMAGE_MIME_TYPES.join(',')} className={s.fileInput} tabIndex={-1} aria-label={t('extension.copy.uploadAvatar')} disabled={busy} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void upload(file); }} />
      {c.disconnected && <p className={s.error} role="status">{t('extension.copy.avatarSaveOnline')}</p>}
      {error && <p className={s.error} role="alert">{error}</p>}
      <div className={s.grid} role="group" aria-label={team ? t('extension.copy.teamAvatarCount', { count: defaultTeamAvatarOptions.length }) : t('extension.copy.personalAvatarCount', { count: defaultAvatarOptions.length })}>
        <Tooltip content={t('extension.copy.uploadImage')}><button type="button" className={`${s.option} ${s.upload}`} disabled={busy} aria-label={t('extension.copy.uploadAvatar')} onClick={() => input.current?.click()}><Plus size={18} aria-hidden="true" /></button></Tooltip>
        {own.map((item, index) => cell(item, `own-${index}`))}
        {options.map(option => cell(option, option.id))}
      </div>
      {(current || avatarId) && <Button size="sm" variant="quiet" className={s.reset} disabled={busy || Boolean(choice?.reset)} onClick={() => { setChoice({ src: fallback, label: 'extension.copy.restoreDefault', reset: true }); setError(''); }}>{t('extension.copy.restoreDefault')}</Button>}
    </div>
  </Dialog>;
}
