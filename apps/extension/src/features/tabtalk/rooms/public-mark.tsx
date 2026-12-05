'use client';
import { useTranslations } from 'use-intl';
import { Globe2 } from 'lucide-react';
import d from './danmaku.module.css';

/** The one Public mark on danmaku: a globe and "Public" in the public ink on its chip. `md` sits beside the sheet's 15px title, `sm` beside a section title. */
export function PublicMark({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  const t = useTranslations();
  return <span className={d.public} data-size={size}><Globe2 size={size === 'md' ? 11 : 10} aria-hidden="true" />{t('extension.room.public')}</span>;
}
