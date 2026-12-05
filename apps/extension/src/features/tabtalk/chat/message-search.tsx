'use client';
import { useEffect, useState } from 'react';
import { clockTime, localeOrEnglish } from '@tabtalk/i18n';
import { useLocale, useTranslations } from 'use-intl';
import { Search } from 'lucide-react';
import { Input } from '@tabtalk/ui/field';
import { Spinner } from '@tabtalk/ui/spinner';
import { personFor } from '../../../domain/account/model';
import { assetView } from '../../../domain/assets/model';
import { searchMessages, searchNeedle, type MessageHit } from '../../../domain/chat/search';
import { SharedContent } from '../assets/shared-content';
import { CountText } from '../ui/motion-details';
import { EmptyState } from '../ui/empty-state';
import { PersonAvatar } from '../ui/primitives';
import { HistoryMore } from './history-scope';
import { dayKey, dayLabel } from './day-label';
import { hitSegments } from './text-highlights';
import type { TabtalkController } from '../app/use-tabtalk';
import s from '../app/tabtalk.module.css';

/**
 * The search page's field, in the page's header beside back: it takes focus as the page opens. Escape with words in the field clears
 * them; the page closes only from an empty field.
 */
export function SearchField({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  return <Input type="search" autoFocus className={s.searchField} aria-label={t('extension.copy.searchMessageContent')} leadingIcon={<Search size={16} />} placeholder={t('extension.copy.searchPlaceholder')} value={c.query}
    onChange={event => c.setQuery(event.target.value)}
    onKeyDown={event => { if (event.key === 'Escape' && c.query) { event.preventDefault(); event.stopPropagation(); c.setQuery(''); } }} />;
}

/**
 * Search messages: one query over this device's readable squad history. While a query is typed, earlier pages load by
 * themselves until the whole history is covered, so "no results" is only said once there is nothing left to search.
 * Results group by day (Today, Yesterday, then the date), each row with its clock time and the matched words marked.
 */
export function MessageSearch({ c, onJump }: { c: TabtalkController; onJump: (id: string) => void }) {
  const t = useTranslations();
  const locale = localeOrEnglish(useLocale());
  const needle = searchNeedle(c.query);
  const results = searchMessages(c.currentMessages, c.query);
  const history = c.live.state.history?.[c.current];
  const covering = useHistoryCoverage(c, Boolean(needle));
  const member = t('common.member');
  const snippet = ({ message, field }: MessageHit) => {
    const view = assetView(message.attachment);
    const card = view?.name || (message.attachment?.kind === 'image' ? t('extension.copy.imageQuote') : t('extension.copy.tokenQuote'));
    const shown = field === 'card' ? (view?.name && searchNeedle(view.name).includes(needle) ? view.name : view?.address ?? card) : message.text || card;
    return hitSegments(shown, c.query).map((part, index) => part.hit ? <mark key={index}>{part.text}</mark> : part.text);
  };
  const names = { today: t('extension.copy.today'), yesterday: t('extension.copy.yesterday') };
  const days: { key: string; label: string; hits: MessageHit[] }[] = [];
  // A hit without a time joins the day beside it (the newer one, or else the next dated one), so it never opens a day of its own.
  const dated = results.find(hit => hit.message.timestamp !== undefined)?.message.timestamp;
  for (const hit of results) {
    const timestamp = hit.message.timestamp;
    const key = timestamp === undefined ? days.at(-1)?.key ?? dayKey(dated) : dayKey(timestamp);
    if (days.at(-1)?.key !== key) { const at = timestamp ?? dated; days.push({ key, label: at === undefined ? names.today : dayLabel(at, locale, names), hits: [] }); }
    days.at(-1)!.hits.push(hit);
  }
  const empty = covering ? t('extension.copy.searchingEarlier') : !history ? t('extension.copy.historyNotLoaded') : needle ? t('extension.copy.noSearchResults') : t('extension.copy.noSearchableMessages');
  return <SharedContent c={c} onJump={onJump} messages={<>
    {days.map(day => <section key={day.key} className={s.searchDay} aria-label={day.label}>
      <div className={s.listCaption}>{day.label}<small><CountText text={t('extension.dynamic.messageCount', { count: day.hits.length })} value={day.hits.length} /></small></div>
      <div className={s.group}>{day.hits.map(hit => {
        const person = personFor(c.people, hit.message.author, member);
        const time = hit.message.timestamp === undefined ? hit.message.time : clockTime(hit.message.timestamp, locale);
        return <button type="button" className={s.searchResult} key={hit.message.id} onClick={() => onJump(hit.message.id)}>
          <PersonAvatar person={person} />
          <span><strong>{person.name}{time && <small>{time}</small>}</strong><p>{snippet(hit)}</p></span>
        </button>;
      })}</div>
    </section>)}
    {results.length > 0
      ? covering ? <Covering /> : <HistoryMore c={c} />
      : <EmptyState icon={covering ? <Spinner size={20} /> : <Search />} title={empty}>{!covering && <HistoryMore c={c} />}</EmptyState>}
  </>} />;
}

function Covering() {
  const t = useTranslations();
  return <p className={s.historyNote} role="status"><Spinner size={14} className={s.loadingIcon} />{t('extension.copy.searchingEarlier')}</p>;
}

/**
 * Loads earlier history page after page while a search is active. Stops at the start of the history, when the service
 * is unreachable, or after a failed page (the manual "Load earlier messages" stays for a retry). True while a page is on its way.
 */
function useHistoryCoverage(c: TabtalkController, searching: boolean) {
  const teamId = c.current, live = c.live;
  const history = live.state.history?.[teamId];
  const [failed, setFailed] = useState<string>();
  const wanted = searching && !c.disconnected && !history?.loaded && failed !== teamId;
  useEffect(() => {
    if (!wanted || history?.loading) return;
    void live.command('history', { teamId }).catch(() => setFailed(teamId));
  }, [wanted, history?.loading, live, teamId]);
  return wanted;
}
