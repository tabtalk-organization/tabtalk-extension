'use client';
import type { ReactNode } from 'react';
import { Button } from '@tabtalk/ui/button';
import s from './status-card.module.css';

export type StatusAction = { label: string; run: () => void; busy?: boolean; primary?: boolean };

/**
 * A connection or read-only state in the top slot: icon, title and the consequence in one line under it, always visible (never only in a
 * tooltip), and at most one action that actually helps. Warning states sit on the soft warning surface; waiting and read-only stay neutral.
 */
export function StatusCard({ tone, icon, title, detail, action }: { tone: 'warning' | 'plain'; icon: ReactNode; title: ReactNode; detail?: ReactNode; action?: StatusAction }) {
  return <div className={s.card} data-tone={tone} role="status">
    <span className={s.icon} aria-hidden="true">{icon}</span>
    <span className={s.body}>
      <span className={s.title}>{title}</span>
      {detail && <span className={s.detail}>{detail}</span>}
    </span>
    {action && <Button size="sm" variant={action.primary ? 'primary' : 'surface'} className={s.action} data-primary={action.primary || undefined}
      aria-busy={action.busy || undefined} onClick={() => { if (!action.busy) action.run(); }}>{action.label}</Button>}
  </div>;
}
