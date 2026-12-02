'use client';
import { useTranslations } from 'use-intl';
import { Brand } from '../ui/brand';
import { ConnectionState } from './session-notice';
import { Settings2 } from 'lucide-react';
import { Action } from '../ui/primitives';
import type { TabtalkController } from '../app/use-tabtalk';
import s from '../app/tabtalk.module.css';

/** No cached squads to show: brand, the connection state in one sentence and Reconnect, nothing else. */
export function ConnectionEmpty({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  return <section className={s.connectionEmpty} aria-label={t('extension.copy.serviceDisconnected')}>
    <header className={s.secondaryHeader}><Brand /><Action label={t('extension.copy.settings')} onClick={() => c.go('settings')}><Settings2 /></Action></header>
    <ConnectionState c={c} scope="chat" fallback={t('extension.copy.loadingTeams')} />
  </section>;
}
