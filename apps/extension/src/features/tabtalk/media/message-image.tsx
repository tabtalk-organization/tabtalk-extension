'use client';
import { useTranslations } from 'use-intl';
import { useState } from 'react';
import { motion } from 'motion/react';
import { ImageOff, RotateCcw } from 'lucide-react';
import type { Attachment } from '../../../domain/chat/model';
import type { TabtalkController } from '../app/use-tabtalk';
import { imageExpiry } from '../../../runtime/chat/message-expiry';
import s from '../feedback/edge-states.module.css';

/** A chat image; past its 30-day limit it stays in place as one static "Image expired" line, with nothing to retry or open. */
export function MessageImage({ c, id, sentAt, image, compact = false }: { c: TabtalkController; id: string; sentAt?: number; image: Extract<Attachment, { kind: 'image' }>; compact?: boolean }) {
  const t = useTranslations();
  if (imageExpiry({ timestamp: sentAt }, Infinity) <= c.now) return <div className={s.image} data-state="expired" data-compact={compact}><ImageOff size={15} aria-hidden="true" /><span>{t('extension.copy.imageExpired')}</span></div>;
  return <ImageContent key={image.src} c={c} id={id} image={image} compact={compact} />;
}

/**
 * Three states that look different: loading is a placeholder in picture proportions with a band of light; failed says why and offers
 * Reload as a real button; ready is the picture itself, which opens the viewer.
 */
function ImageContent({ c, id, image, compact }: { c: TabtalkController; id: string; image: Extract<Attachment, { kind: 'image' }>; compact: boolean }) {
  const t = useTranslations();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>(image.src ? 'loading' : 'failed');
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  async function reload() {
    if (busy) return; setBusy(true);
    try {
      await c.live.command('reload-image', { id });
      if (image.src) { setAttempt(n => n + 1); setState('loading'); }
    } catch { setState('failed'); }
    finally { setBusy(false); }
  }
  const name = image.name ?? '';
  return <div className={s.image} data-state={state} data-compact={compact} role={state === 'loading' ? 'status' : undefined}
    aria-label={state === 'loading' ? t('extension.copy.loadingImage') : undefined} aria-busy={state === 'loading' || busy || undefined}>
    {image.src && state !== 'failed' && <motion.img key={attempt} src={image.src} alt="" onLoad={() => setState('ready')} onError={() => setState('failed')} />}
    {state === 'ready' && <button type="button" className={s.imageOpen} aria-label={t('extension.dynamic.viewImage', { name })} onClick={() => c.setImage(image)} />}
    {compact && state === 'ready' && <span>{image.name}</span>}
    {state === 'failed' && <>
      <span>{t('extension.copy.imageReadFailed')}</span>
      <button type="button" className={s.imageReload} disabled={busy} aria-label={t('extension.dynamic.reloadImage', { name })} onClick={() => void reload()}>
        <RotateCcw size={14} aria-hidden="true" />{busy ? t('extension.copy.loading') : t('extension.copy.reloadImage')}
      </button>
    </>}
  </div>;
}
