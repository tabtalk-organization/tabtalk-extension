'use client';
import { useRef } from 'react';
import { useTranslations } from 'use-intl';
import { ArrowUp, Gift } from 'lucide-react';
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
import type { TabtalkController } from '../app/use-tabtalk';
import { useRoomDrafts, useRoomRead, useTokenRoom } from './rooms';
import { Faces, PacketBar, RoomList, useRoomSend } from './danmaku-view';
import s from '../app/tabtalk.module.css';
import d from './danmaku.module.css';
import k from './token-danmaku.module.css';

/**
 * A token's danmaku, the lower half of its Details: a head with who is watching (opening Watching), the red packet I can still grab, the lines from old
 * to new, and its own input at the foot — red packet, the field, Send. Public and unencrypted; nothing here writes to a squad. Without the
 * service the page's connection card says so once; the list stays empty and the field waits.
 */
export function TokenDanmaku({ c, roomKey }: { c: TabtalkController; roomKey: RoomKey }) {
  const t = useTranslations();
  const { room, offline } = useTokenRoom(c, roomKey);
  const read = useRoomRead(c, 'summary', roomKey);
  const stats = offline ? undefined : tokenStats(c, roomKey);
  const people = () => { setSocialUi({ people: roomKey }); c.go('room-people'); };
  return <section className={k.danmaku} aria-label={t('extension.room.name')}>
    <h3 className={k.head}><span>{t('extension.room.name')}</span>
      {stats && <button type="button" className={k.watch} onClick={people}><Faces c={c} people={stats.faces} /><span><CountText text={t('extension.room.watching', { count: stats.count })} value={stats.count} /></span></button>}
    </h3>
    {read.status === 'error' && !offline && <InlineFeedback tone="error" action={{ label: t('common.retry'), onClick: read.retry }}>{t('common.error')}</InlineFeedback>}
    <div className={k.lines}>
      {offline ? null
        : room?.failed ? <InlineFeedback tone="error" action={{ label: t('common.retry'), onClick: () => { void c.live.command('room-retry').catch(() => {}); } }}>{t('extension.room.loadFailed')}</InlineFeedback>
        : room ? <><PacketBar c={c} room={room} /><RoomList key={room.key} c={c} room={room} /></>
        : <div className={d.empty}><p>{t('extension.copy.loading')}</p></div>}
    </div>
    <div className={s.composerWrap}><div className={`${s.composer} ${k.row}`} data-composer-surface>
      {room ? <RoomField c={c} room={room} /> : <>
        <Action label={t('extension.wallet.createPacket')} disabled><Gift /></Action>
        <input className={k.input} aria-label={t('extension.room.placeholder')} placeholder={offline ? t('extension.copy.sendWhenConnected') : t('extension.copy.loading')} readOnly />
        <IconButton size="sm" className={s.sendButton} label={t('extension.copy.sendMessage')} variant="surface" disabled><ArrowUp /></IconButton>
      </>}
    </div></div>
  </section>;
}

/** The danmaku field: the token's one draft for this panel session; Enter sends, and the send key counts down slow mode. */
function RoomField({ c, room }: { c: TabtalkController; room: RoomView }) {
  const t = useTranslations();
  const input = useRef<HTMLInputElement>(null);
  const drafts = useRoomDrafts(c.live.state.authenticated ? c.data.self : '');
  const { text, setText, length, slow, ready, send, key, sendLabel } = useRoomSend(c, room, drafts, input);
  return <>
    <Action label={t('extension.wallet.createPacket')} onClick={() => whenWalletOpen(c, () => openPacketForm(c, { kind: 'room', key: room.key }))}><Gift /></Action>
    <input ref={input} className={k.input} value={text} aria-label={t('extension.room.placeholder')} placeholder={t('extension.room.placeholder')} onChange={event => setText(event.target.value)} onKeyDown={key} />
    {length > ROOM_TEXT_MAX - 10 && <small className={k.counter} data-over={length > ROOM_TEXT_MAX || undefined}><Count value={length} />/{ROOM_TEXT_MAX}</small>}
    <IconButton size="sm" className={s.sendButton} label={sendLabel} variant={ready ? 'primary' : 'surface'} disabled={!ready} onClick={() => void send()}>
      {slow > 0 ? <span role="timer"><Count value={slow} /></span> : <ArrowUp />}
    </IconButton>
  </>;
}
