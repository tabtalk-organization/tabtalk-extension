'use client';
import type { ReactNode } from 'react';
import f from './funds.module.css';

/** Where a payment stands, in the one vocabulary every wallet surface shares: processing, checking the result, done, not completed, closed. */
export type FundsTone = 'pending' | 'unknown' | 'failed' | 'done' | 'closed';

/** A status pill: tone colour plus a glyph or a turning ring, so the state never rests on colour alone. */
export function StatusPill({ tone, icon, children }: { tone: FundsTone; icon?: ReactNode; children: ReactNode }) {
  return <span className={f.pill} data-tone={tone}>{icon ?? (tone === 'pending' ? <span className={f.ring} aria-hidden="true" /> : null)}<span>{children}</span></span>;
}

/** A short block that names what happened and its consequence: a glyph, one bold line and one quiet line, with an optional action at its end. */
export function NoteCard({ tone, icon, title, children, action, role }: { tone: 'unknown' | 'failed' | 'closed'; icon: ReactNode; title: ReactNode; children?: ReactNode; action?: ReactNode; role?: 'status' | 'alert' }) {
  return <div className={f.note} data-tone={tone} role={role}>
    <span className={f.noteIcon} aria-hidden="true">{icon}</span>
    <span className={f.noteText}><strong>{title}</strong>{children && <span>{children}</span>}</span>
    {action}
  </div>;
}

/** A full address in groups of four so it can be checked piece by piece; the last four, the ones people compare, are set strong. */
export function ChunkedAddress({ address, className }: { address: string; className?: string }) {
  const body = address.startsWith('0x') ? address.slice(2) : address, head = address.startsWith('0x') ? '0x' : '';
  const groups = body.match(/.{1,4}/g) ?? [], last = groups.pop();
  return <span className={`${f.chunked} ${className ?? ''}`} title={address}>{groups.map((group, index) => <span key={index}>{index ? group : head + group}</span>)}{last && <b>{groups.length ? last : head + last}</b>}</span>;
}

/** A small section label with an optional control at its end, the wallet's 12px group heading. */
export function SectionHead({ children, end }: { children: ReactNode; end?: ReactNode }) {
  return <div className={f.sectionHead}><span>{children}</span>{end}</div>;
}
