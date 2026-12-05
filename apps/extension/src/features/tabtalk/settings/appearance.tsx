'use client';

import { useTranslations } from 'use-intl';
import { useSyncExternalStore, type KeyboardEvent } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { Select } from '@tabtalk/ui/select';
import { Tooltip } from '@tabtalk/ui/tooltip';
import s from './appearance.module.css';

type Appearance = 'system' | 'light' | 'dark';
const key = 'tabtalk:appearance';
const changed = 'tabtalk:appearance-change';
let fallback: Appearance = 'system';
function read(): Appearance {
  try { const value = localStorage.getItem(key); return value === 'light' || value === 'dark' ? value : 'system'; }
  catch { return fallback; }
}
function subscribe(listener: () => void) {
  const storage = (event: StorageEvent) => { if (event.key === key || event.key === null) listener(); };
  window.addEventListener('storage', storage);
  window.addEventListener(changed, listener);
  return () => { window.removeEventListener('storage', storage); window.removeEventListener(changed, listener); };
}
export function useAppearance() { return useSyncExternalStore(subscribe, read, () => 'system' as const); }
function save(value: Appearance) {
  fallback = value;
  try { localStorage.setItem(key, value); } catch { /* Keep this window usable when storage is unavailable. */ }
  window.dispatchEvent(new Event(changed));
}
const glyphs = { system: Monitor, light: Sun, dark: Moon };
const order: Appearance[] = ['system', 'light', 'dark'];

/**
 * Three glyphs in one rail, the current one raised: one click picks and the choice stays in sight. Each glyph names itself in its tooltip
 * and to screen readers; arrows, Home and End move the choice. Compact is the signed-out header's bare glyph beside the globe.
 */
export function AppearanceSetting({ compact = false, labelledBy }: { compact?: boolean; labelledBy?: string }) {
  const t = useTranslations();
  const appearance = useAppearance();
  const names: Record<Appearance, string> = { system: t('extension.copy.browserDefault'), light: t('extension.copy.light'), dark: t('extension.copy.dark') };
  if (compact) {
    const Glyph = glyphs[appearance];
    return <span style={{ width: 40, flex: '0 0 40px' }}><Select variant="ghost" compact leading={<Glyph size={18} />} aria-label={t('extension.copy.appearance')} value={appearance} options={order.map(value => ({ value, label: names[value] }))} onChange={event => save(event.target.value as Appearance)} /></span>;
  }
  function keys(event: KeyboardEvent<HTMLElement>) {
    const index = order.indexOf(appearance);
    const next = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? index + 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? index - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? order.length - 1 : undefined;
    if (next === undefined) return;
    event.preventDefault();
    const position = (next + order.length) % order.length;
    save(order[position]!);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[position]?.focus();
  }
  return <span id="appearance" className={s.rail} role="radiogroup" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : t('extension.copy.appearance')} onKeyDown={keys}>
    {order.map(value => {
      const Glyph = glyphs[value];
      return <Tooltip key={value} content={names[value]}>
        <button type="button" role="radio" aria-checked={appearance === value} aria-label={names[value]} tabIndex={appearance === value ? 0 : -1} onClick={() => save(value)}><Glyph size={16} aria-hidden="true" /></button>
      </Tooltip>;
    })}
  </span>;
}
