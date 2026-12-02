import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { BRAND_VIEWBOX, brandMark } from '@tabtalk/design/brand-mark';
import w from './wait.module.css';

/** The brand master drawn inline (@tabtalk/design/brand-mark); while something runs its eyes blink now and then, alive without bouncing. */
export function MarkLogo({ className, blink = false }: { className?: string; blink?: boolean }) {
  const key = `pm${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const markup = useMemo(() => ({ __html: brandMark(key) }), [key]);
  return <svg className={[className, blink ? w.blink : undefined].filter(Boolean).join(' ') || undefined} viewBox={BRAND_VIEWBOX} aria-hidden="true" dangerouslySetInnerHTML={markup} />;
}

/** A running word: a soft band of light passes through it. A mask, so the ink stays the real text colour. */
export function Band({ active = true, children }: { active?: boolean; children: ReactNode }) {
  return <span className={active ? w.band : undefined}>{children}</span>;
}

/** The quiet line under a wait: slow, offline, checking. */
export function WaitNote({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return <p className={w.note} role="status">{icon}{children}</p>;
}

/** True once the same step has been running for `ms`; the clock restarts whenever `key` changes. Measured, never assumed. */
export function useSlow(key: string | undefined, ms = 8_000) {
  const [slow, setSlow] = useState<string>();
  useEffect(() => {
    if (key === undefined) return;
    const timer = setTimeout(() => setSlow(key), ms);
    return () => clearTimeout(timer);
  }, [key, ms]);
  return key !== undefined && slow === key;
}
