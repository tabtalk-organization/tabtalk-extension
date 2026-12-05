'use client';
import { useTranslations } from 'use-intl';
import { Button } from '@tabtalk/ui/button';
import { Brand } from '../ui/brand';
import { ConnectionState } from './session-notice';
import type { TabtalkController } from '../app/use-tabtalk';
import s from '../app/tabtalk.module.css';
import e from './status-card.module.css';

/** No cached squads to show: brand, the connection state in one sentence and its one action, nothing else; it sits a little higher than centre. */
export function ConnectionEmpty({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  return <section className={`${s.connectionEmpty} ${e.empty}`} aria-label={t('extension.copy.serviceDisconnected')}>
    <header className={s.secondaryHeader}><Brand /><Button size="sm" className={e.emptySettings} onClick={() => c.go('settings')}>{t('extension.copy.settings')}</Button></header>
    <ConnectionState c={c} scope="chat" fallback={t('extension.copy.loadingTeams')} />
  </section>;
}
