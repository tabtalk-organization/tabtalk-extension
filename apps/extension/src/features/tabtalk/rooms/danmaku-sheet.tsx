'use client';
import { lazy, Suspense, useEffect } from 'react';
import { useTranslations } from 'use-intl';
import { ChevronRight, Globe2, X } from 'lucide-react';
import { IconButton } from '@tabtalk/ui/button';
import { Sheet } from '@tabtalk/ui/sheet';
import type { RoomKey } from '../../../runtime/rooms/contract-types';
import type { TabtalkController } from '../app/use-tabtalk';
import { setSocialUi, useSocialUi } from '../annotations/social-state';
import { Token } from '../ui/primitives';
import { CountText } from '../ui/motion-details';
import { TokenName, tokenWaiting } from '../assets/token-name';
import { tokenStats } from '../assets/token-data';
import { Faces } from './danmaku-view';
import { openRoom, roomsOn, roomView } from './rooms';
import { pageIssue } from '../feedback/page-issue';
import k from './danmaku-sheet.module.css';

/** The danmaku list and field are not part of the panel's first load: pointing at or focusing the danmaku bar fetches them, so the sheet opens with them in place. */
const loadDanmaku = () => import('./token-danmaku');
const TokenDanmaku = lazy(() => loadDanmaku().then(module => ({ default: module.TokenDanmaku })));
export function preloadDanmakuSheet() { void loadDanmaku(); }

/** Screens the sheet steps aside for and comes back over: the chat, and what opens from its danmaku (Watching, Report, a red packet). */
const sheetScreens = new Set(['chat', 'room-people', 'report', 'wallet-packet']);

/** Opens a token's danmaku sheet over the chat (the danmaku bar's press). */
export function openDanmakuSheet(c: TabtalkController, key: RoomKey) {
  if (roomsOn(c)) setSocialUi({ danmaku: key });
}

/**
 * A token's danmaku as a sheet over the squad chat: the token, "<name> Danmaku" over a Public mark and who is watching (opening Watching), Token details and
 * Close; under them the same danmaku Details shows, with its own field. The chat stays where it was underneath, its draft untouched. The sheet keeps
 * the token it opened on while it is up, even if the tab moves on; a token it had to pin is let go on close. It shows over the chat only: a screen
 * opened from it (Watching, Report, a red packet) hides it, and coming back shows it again; any other screen (Details from a page danmaku, say) ends
 * it, so it never comes back later on its own. Token details closes it and opens that token's Details. Counts stay hidden while the service is away.
 */
export function DanmakuSheet({ c }: { c: TabtalkController }) {
  const asked = useSocialUi().danmaku;
  const on = roomsOn(c);
  const screen = c.screen;
  useEffect(() => { if (asked && (!on || !sheetScreens.has(screen))) setSocialUi({ danmaku: undefined }); }, [asked, on, screen]);
  const key = asked && on ? asked as RoomKey : undefined;
  const close = () => {
    if (key && c.live.state.rooms.pinned === key) void c.live.command('room-close').catch(() => {});
    setSocialUi({ danmaku: undefined });
  };
  return <Sheet open={Boolean(key) && c.screen === 'chat'} onOpenChange={open => { if (!open) close(); }} boundarySelector="[data-tabtalk-app]" aria-labelledby="danmaku-sheet-title" className={k.sheet}>
    {key && <SheetBody key={key} c={c} roomKey={key} onClose={close} />}
  </Sheet>;
}

function SheetBody({ c, roomKey, onClose }: { c: TabtalkController; roomKey: RoomKey; onClose: () => void }) {
  const t = useTranslations();
  const view = roomView(c, roomKey);
  const stats = pageIssue(c, 'service') ? undefined : tokenStats(c, roomKey);
  const people = () => { setSocialUi({ people: roomKey }); c.go('room-people'); };
  // Details pins the same token, so the pin carries over instead of being let go and taken again.
  const details = () => { setSocialUi({ danmaku: undefined }); openRoom(c, roomKey); };
  return <>
    <header className={k.head}>
      <Token view={view} size="card" waiting={tokenWaiting(c, view)} />
      <div className={k.names}>
        <h2 id="danmaku-sheet-title"><TokenName c={c} view={view} /> {t('extension.room.name')}</h2>
        <div className={k.sub}>
          <span className={k.public}><Globe2 size={11} aria-hidden="true" />{t('extension.room.public')}</span>
          {stats && stats.count > 0 && <button type="button" className={k.watch} onClick={people}><span aria-hidden="true"><Faces c={c} people={stats.faces.slice(0, 3)} /></span><span><CountText text={t('extension.room.watching', { count: stats.count })} value={stats.count} /></span></button>}
        </div>
      </div>
      <button type="button" className={k.details} onClick={details}>{t('extension.room.openDetails')}<ChevronRight size={13} aria-hidden="true" /></button>
      <IconButton size="sm" variant="quiet" className={k.close} label={t('common.close')} onClick={onClose}><X size={16} /></IconButton>
    </header>
    <Suspense fallback={null}><TokenDanmaku c={c} roomKey={roomKey} sheet /></Suspense>
  </>;
}
