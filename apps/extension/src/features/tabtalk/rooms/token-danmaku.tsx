'use client';
import { useRef, type CSSProperties } from 'react';
import { useTranslations } from 'use-intl';
import { ArrowUp, ChevronRight, Gift } from 'lucide-react';
import { IconButton } from '@tabtalk/ui/button';
import { InlineFeedback } from '@tabtalk/ui/inline-feedback';
import { ROOM_TEXT_MAX } from '@tabtalk/shared/rules/rooms';
import type { RoomKey } from '../../../runtime/rooms/contract-types';
import type { RoomView } from '../../../runtime/rooms/state';
import { Count, CountText } from '../ui/motion-details';
import { Action } from '../ui/primitives';
import { whenWalletOpen } from '../wallet/closed';
import { openPacketForm } from '../wallet/packet';
import { setSocialUi } from '../annotations/social-state';
import { tokenStats } from '../assets/token-data';
import { siteAllows } from '../../../domain/annotations/interaction';
import { openSiteSheet, pageUnusable, siteState, useAsking } from '../viewing/page-key';
import { useGrants } from '../settings/use-grants';
import type { TabtalkController } from '../app/use-tabtalk';
import { tabRoomKey, useRoomDrafts, useRoomRead, useTokenRoom } from './rooms';
import { Faces, PacketBar, RoomList, useRoomSend } from './danmaku-view';
import { PublicMark } from './public-mark';
import s from '../app/tabtalk.module.css';
import d from './danmaku.module.css';
import k from './token-danmaku.module.css';

/**
 * A token's danmaku, the lower half of its Details: a head ("Danmaku" as a section title with the Public mark, who is watching opening Watching), the
 * red packet I can still grab, the lines from old to new, and its own input at the foot — red packet, the field, Send. Public and unencrypted; nothing here writes to a squad. Without the
 * service the page's connection card says so once; the list stays empty and the field waits. Sending never needs Page interaction; when this
 * token is the tab's and its danmaku cannot fly over that page, one line above the field says so and opens the site's Page interaction sheet.
 * In the danmaku sheet (`sheet`) the sheet's own head names the token and who is watching, so this part starts at the lines. Both fields say who
 * will see what is sent.
 */
export function TokenDanmaku({ c, roomKey, sheet = false }: { c: TabtalkController; roomKey: RoomKey; sheet?: boolean }) {
  const t = useTranslations();
  const { room, offline } = useTokenRoom(c, roomKey);
  const read = useRoomRead(c, 'summary', roomKey);
  const stats = offline ? undefined : tokenStats(c, roomKey);
  const people = () => { setSocialUi({ people: roomKey }); c.go('room-people'); };
  const placeholder = t('extension.room.placeholder');
  return <section className={`${k.danmaku} ${sheet ? k.inSheet : ''}`} aria-label={t('extension.room.name')}>
    {!sheet && <h3 className={k.head}><span className={k.title}><span>{t('extension.room.name')}</span><PublicMark /></span>
      {stats && <button type="button" className={k.watch} onClick={people}><Faces c={c} people={stats.faces} /><span><CountText text={t('extension.room.watching', { count: stats.count })} value={stats.count} /></span><ChevronRight size={14} aria-hidden="true" /></button>}
    </h3>}
    {read.status === 'error' && !offline && <InlineFeedback tone="error" action={{ label: t('common.retry'), onClick: read.retry }}>{t('common.error')}</InlineFeedback>}
    <div className={k.lines}>
      {offline ? null
        : room?.failed ? <InlineFeedback tone="error" action={{ label: t('common.retry'), onClick: () => { void c.live.command('room-retry').catch(() => {}); } }}>{t('extension.room.loadFailed')}</InlineFeedback>
        : room ? <><PacketBar c={c} room={room} /><RoomList key={room.key} c={c} room={room} /></>
        : <div className={d.empty}><p>{t('extension.copy.loading')}</p></div>}
    </div>
    {room && <PageHint c={c} roomKey={roomKey} />}
    <div className={s.composerWrap}><div className={`${s.composer} ${k.row}`} data-composer-surface>
      {room ? <RoomField c={c} room={room} placeholder={placeholder} autofocus={sheet} /> : <>
        <Action label={t('extension.wallet.createPacket')} disabled><Gift /></Action>
        <input className={k.input} aria-label={placeholder} placeholder={offline ? t('extension.copy.sendWhenConnected') : t('extension.copy.loading')} readOnly data-autofocus={sheet || undefined} />
        <IconButton size="sm" className={s.sendButton} label={t('extension.copy.sendMessage')} variant="surface" disabled><ArrowUp /></IconButton>
      </>}
    </div></div>
  </section>;
}

/**
 * Why this token's danmaku do not fly over the tab's page: Chrome has not allowed the site, Page interaction is off there, or the site's danmaku
 * tile is off. Silent for any other token (its danmaku fly on its own page), while the page or Chrome's prompt is still pending, and on pages that
 * can never run Page interaction.
 */
function PageHint({ c, roomKey }: { c: TabtalkController; roomKey: RoomKey }) {
  const t = useTranslations();
  const waiting = useAsking();
  const grants = useGrants(c);
  if (roomKey !== tabRoomKey(c) || pageUnusable(c)) return null;
  const state = siteState(c, waiting);
  if (state === 'none' || state === 'loading' || state === 'asking') return null;
  if (state === 'on' && siteAllows(c.siteInteraction, c.pageHost, 'danmaku')) return null;
  return <InlineFeedback action={{ label: t('extension.room.pageTurnOn'), onClick: () => openSiteSheet(c, grants.tabs) }}>
    {t(state === 'on' ? 'extension.room.pageDanmakuOff' : 'extension.room.pageOff')}
  </InlineFeedback>;
}

/**
 * The danmaku field: the token's one draft for this panel session; Enter sends. In slow mode the send key is a ring filling in the accent around the
 * seconds left, and an empty field says when the next line can go; reduced motion keeps the seconds only.
 */
function RoomField({ c, room, placeholder, autofocus }: { c: TabtalkController; room: RoomView; placeholder: string; autofocus: boolean }) {
  const t = useTranslations();
  const input = useRef<HTMLInputElement>(null);
  const drafts = useRoomDrafts(c.live.state.authenticated ? c.data.self : '');
  const { text, setText, length, slow, slowDone, ready, send, key, sendLabel } = useRoomSend(c, room, drafts, input);
  const waiting = slow > 0;
  return <>
    <Action label={t('extension.wallet.createPacket')} onClick={() => whenWalletOpen(c, () => openPacketForm(c, { kind: 'room', key: room.key }))}><Gift /></Action>
    <input ref={input} className={k.input} value={text} aria-label={placeholder} placeholder={waiting ? sendLabel : placeholder} data-autofocus={autofocus || undefined} onChange={event => setText(event.target.value)} onKeyDown={key} />
    {length > ROOM_TEXT_MAX - 10 && <small className={k.counter} data-over={length > ROOM_TEXT_MAX || undefined}><Count value={length} />/{ROOM_TEXT_MAX}</small>}
    <IconButton size="sm" className={`${s.sendButton} ${waiting ? k.wait : ''}`} label={sendLabel} live={waiting} variant={ready ? 'primary' : 'surface'} disabled={!ready} onClick={() => void send()}
      style={waiting ? { '--slow-done': slowDone } as CSSProperties : undefined}>
      {waiting ? <span role="timer"><Count value={slow} /></span> : <ArrowUp />}
    </IconButton>
  </>;
}
