'use client';
import { message as uiMessage } from '@tabtalk/i18n';
import { useTranslations } from 'use-intl';
import { ArrowLeftRight, Copy, Plus, Trash2 } from 'lucide-react';
import { Button } from '@tabtalk/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@tabtalk/ui/popover';
import { TeamOptions } from '../chat/chat-header';
import { assetView } from '../../../domain/assets/model';
import { AssetCard } from '../assets/asset-card';
import { DraftConflict } from './draft-conflict';
import type { TabtalkController } from '../app/use-tabtalk';
import s from '../app/tabtalk.module.css';
import d from './drafts.module.css';
import h from '../chat/chat-header.module.css';
import { liveView } from '../assets/token-data';

/** Where the composer was, a read-only team offers the ways onward — another team, or a new one — with any kept draft above them. */
export function ReadonlyDraft({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const others = c.teams.some(team => team.joined && team.id !== c.current);
  return <section className={s.readonlyFooter} aria-label={t('extension.copy.readonlyDraft')}>
    <KeptDraft c={c} />
    <div className={s.readonlyActions}>
      {others && <Popover side="top" boundarySelector="[data-tabtalk-app]">
        <PopoverTrigger asChild><Button size="lg" leadingIcon={<ArrowLeftRight size={16} />}>{t('extension.copy.switchTeam')}</Button></PopoverTrigger>
        <PopoverContent aria-label={t('extension.copy.switchTeam')} className={h.teamPopup}><TeamOptions c={c} onTeam={c.chooseTeam} /></PopoverContent>
      </Popover>}
      <Button size="lg" variant={others ? 'surface' : 'primary'} leadingIcon={<Plus size={16} />} onClick={() => c.go('add-team')}>{t(others ? 'extension.start.createOrJoin' : 'extension.copy.startTeam')}</Button>
    </div>
  </section>;
}

function KeptDraft({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const draft = c.draft;
  if (!c.draftConflict && !draft.text && !draft.attachment && !draft.replyTo) return null;
  const snapshot = assetView(draft.attachment);
  const view = snapshot && liveView(c, snapshot);
  const copy = [draft.text, view?.url].filter(Boolean).join('\n');
  function remove() {
    const teamId = c.current;
    c.setConfirmation({ title: uiMessage('extension.copy.clearDraft'), description: uiMessage('extension.copy.clearDraftDescription'), action: uiMessage('extension.copy.clearDraft'), confirm: async () => {
      c.updateDraft({ text: '', attachment: undefined, replyTo: undefined, replyRange: undefined, mentions: [] }, teamId);
      try { await c.flushDraft(teamId); }
      catch (error) { c.updateDraft(draft, teamId); throw error; }
    } });
  }
  // Until the conflict is settled it is not known which version is the draft, so there is nothing to copy yet.
  return <div className={d.kept}>
      <DraftConflict c={c} />
      <div className={d.keptHead}><span>{t('extension.copy.readonlyDraft')}</span>
        {copy && <Button size="sm" disabled={c.draftConflict} leadingIcon={<Copy size={14} />} onClick={() => void c.copy(copy)}>{t('extension.copy.copy')}</Button>}
        <Button size="sm" leadingIcon={<Trash2 size={14} />} onClick={remove}>{t('extension.copy.delete')}</Button></div>
      {draft.text && <p className={d.keptText}>{draft.text}</p>}
      {view && <AssetCard view={view} onOpen={() => c.selectAsset(view.id)} />}
      {draft.attachment?.kind === 'image' && <div className={d.keptImage}>
        <img src={draft.attachment.src} alt={draft.attachment.name} /><span>{draft.attachment.name}</span>
      </div>}
  </div>;
}
