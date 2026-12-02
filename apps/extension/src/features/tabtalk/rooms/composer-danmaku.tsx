'use client';
import { useTranslations } from 'use-intl';
import { IconButton } from '@tabtalk/ui/button';
import { Tooltip } from '@tabtalk/ui/tooltip';
import type { TabtalkController } from '../app/use-tabtalk';
import { openRoom, roomCount, roomsOn, tabRoomKey } from './rooms';
import k from './composer-danmaku.module.css';

/**
 * danmaku: the key beside Send while the tab shows a token — the word danmaku (Danmaku) in a dashed, slightly rounded box. Pressing it opens the
 * token's Details with its danmaku; the squad composer itself never writes anywhere but the squad. Elsewhere, or with danmaku off, there is no key.
 * Hovering reads "Danmaku · 23 watching" once someone is in it.
 */
export function DanmakuKey({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const key = roomsOn(c) ? tabRoomKey(c) : undefined;
  if (!key) return null;
  const count = roomCount(c, key) ?? 0;
  const label = count > 0 ? t('extension.room.keyWatching', { count }) : t('extension.room.name');
  return <Tooltip content={label}><IconButton key={key} size="sm" variant="quiet" className={k.key} label={label} onClick={() => openRoom(c, key)}>
    <span className={k.glyph}><svg fill="none" className={k.frame} aria-hidden="true"><rect className={k.dash} rx="4.5" /></svg><b aria-hidden="true">{t('extension.room.name')}</b></span>
  </IconButton></Tooltip>;
}
