'use client';
import { useEffect, useState } from 'react';
import { useTranslations } from 'use-intl';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronRight, Globe2 } from 'lucide-react';
import { motionPresets } from '@tabtalk/design/motion';
import type { TabtalkController } from '../app/use-tabtalk';
import { Token } from '../ui/primitives';
import { CountText, Roll } from '../ui/motion-details';
import { TokenName, tokenWaiting } from '../assets/token-name';
import { tokenStats } from '../assets/token-data';
import { pageIssue } from '../feedback/page-issue';
import { openDanmakuSheet, preloadDanmakuSheet } from './danmaku-sheet';
import { Faces } from './danmaku-view';
import { roomPerson, roomsOn, roomView, tabRoomKey } from './rooms';
import type { RoomKey } from '../../../runtime/rooms/contract-types';
import k from './composer-danmaku.module.css';

/** How long one line of the latest danmaku stays on the bar before the next older one rolls in. */
const LINE_MS = 4000;
/** The newest lines the bar cycles through. */
const LINE_COUNT = 3;

/**
 * The newest danmaku of the tab's token, for the bar's second line: only while that token's danmaku is the one loaded (the tab's own, which the
 * panel keeps live), never folded, reported or blocked lines. The newest shows first; a new line jumps straight to it. Every LINE_MS the next
 * older one rolls in, unless the bar is held (pointer or focus on it), motion is reduced, or there is one line. Undefined when there is none.
 */
function useLatestLine(c: TabtalkController, key: RoomKey | undefined, held: boolean, reduced: boolean | null) {
  const t = useTranslations();
  const room = c.live.state.rooms.current;
  const blocked = new Set((c.live.state.rooms.blocked ?? []).map(person => person.id));
  const lines = key && room?.key === key && !room.loading ? room.messages.filter(message => !message.folded && !message.reported && !blocked.has(message.author.id)).slice(-LINE_COUNT).reverse() : [];
  const newest = lines[0]?.id, count = lines.length;
  const [step, setStep] = useState({ newest, index: 0 });
  if (step.newest !== newest) setStep({ newest, index: 0 });
  useEffect(() => {
    if (held || reduced || count < 2) return;
    const timer = setInterval(() => setStep(old => ({ ...old, index: old.index + 1 })), LINE_MS);
    return () => clearInterval(timer);
  }, [held, reduced, count, newest]);
  const line = count ? lines[(step.newest === newest ? step.index : 0) % count] : undefined;
  if (!line) return undefined;
  const name = line.author.id === c.data.self ? t('extension.page.you') : roomPerson(c, line.author, t('common.member')).name;
  return { id: line.id, text: t('extension.room.barLine', { name, text: line.text }) };
}

/**
 * The tab token's danmaku bar, its own row above the squad composer while the tab shows a token. It wears the public tint, not a border, so beside
 * the grey composer it reads as the public place and never as a second field: the token, "<name> Danmaku" with the Public mark, and under them the
 * newest danmaku rolling one into the next (or, while there are none, who can see them); then who is watching once that number is known (never
 * while the service is away). Pressing it opens the token's danmaku sheet over the chat; the squad composer itself never writes anywhere but the
 * squad. Only the active tab's token has a bar. The row opens and closes by height, so the composer glides instead of jumping; switching tabs swaps
 * only the bar inside it. A page that is no token, or danmaku off, has none.
 */
export function DanmakuBar({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const reduced = useReducedMotion();
  const key = roomsOn(c) ? tabRoomKey(c) : undefined;
  const view = key ? roomView(c, key) : undefined;
  const stats = key && !pageIssue(c, 'service') ? tokenStats(c, key) : undefined;
  const [hovered, setHovered] = useState(false), [focused, setFocused] = useState(false);
  const line = useLatestLine(c, key, hovered || focused, reduced);
  const transition = reduced ? motionPresets.reduced : motionPresets.feedback;
  return <AnimatePresence initial={false}>
    {key && view && <motion.div key="bar" className={k.wrap} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={transition}>
      <div className={k.slot}><AnimatePresence initial={false} mode="popLayout">
        <motion.button key={key} type="button" className={k.bar} data-danmaku-bar data-tour="danmaku" onClick={() => openDanmakuSheet(c, key)}
          onPointerEnter={() => { preloadDanmakuSheet(); setHovered(true); }} onPointerLeave={() => setHovered(false)} onFocus={() => { preloadDanmakuSheet(); setFocused(true); }} onBlur={() => setFocused(false)}
          initial={{ opacity: 0, y: reduced ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : -6 }} transition={transition}>
          <Token view={view} size="sm" waiting={tokenWaiting(c, view)} />
          <span className={k.names}>
            <span className={k.title}><strong><TokenName c={c} view={view} /> {t('extension.room.name')}</strong><span className={k.public}><Globe2 size={10} aria-hidden="true" /><span>{t('extension.room.public')}</span></span></span>
            {/* The rolling line is decoration; the bar's name keeps the one steady sentence. */}
            <small className={k.line}><span aria-hidden={line ? true : undefined}><Roll k={line?.id ?? 'public'}><span className={k.lineText}>{line?.text ?? t('extension.room.publicLine')}</span></Roll></span>{line && <span className={k.hidden}>{t('extension.room.publicLine')}</span>}</small>
          </span>
          {stats && stats.count > 0 && <span className={k.watch}>
            <span aria-hidden="true"><Faces c={c} people={stats.faces.slice(0, 3)} /></span>
            <span><CountText text={t('extension.room.watching', { count: stats.count })} value={stats.count} /></span>
          </span>}
          <ChevronRight size={16} aria-hidden="true" className={k.chevron} />
        </motion.button>
      </AnimatePresence></div>
    </motion.div>}
  </AnimatePresence>;
}
