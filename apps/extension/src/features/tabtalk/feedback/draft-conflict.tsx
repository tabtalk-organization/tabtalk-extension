'use client';
import { Button } from '@tabtalk/ui/button';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { TabtalkController } from '../app/use-tabtalk';
import d from './drafts.module.css';

/** Another window saved this draft too: one line saying so and the two versions to keep, side by side as equal 32px choices. */
export function DraftConflict({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const [resolving, setResolving] = useState(false);
  async function resolve(keepLocal: boolean) {
    if (resolving) return;
    setResolving(true);
    try { await c.resolveDraftConflict(keepLocal); } finally { setResolving(false); }
  }
  if (!c.draftConflict) return null;
  return <div className={d.conflict} aria-busy={resolving}>
    <span role="status">{t('extension.copy.draftConflict')}</span>
    <div className={d.choices}><Button size="sm" disabled={resolving} onClick={() => void resolve(true)}>{t('extension.copy.keepDraft')}</Button>
    <Button size="sm" disabled={resolving} onClick={() => void resolve(false)}>{t('extension.copy.useSharedDraft')}</Button></div>
  </div>;
}

/**
 * What sits on top of the composer before the text: a draft conflict, or, while the connection is down, one line that sending waits for it
 * and that the draft is kept. Send is disabled meanwhile; nothing is sent automatically when it comes back.
 */
export function ComposerNotice({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  if (c.draftConflict) return <DraftConflict c={c} />;
  if (!c.disconnected || c.connection === 'update-required') return null;
  const kept = Boolean(c.draft.text || c.draft.attachment);
  return <p className={d.offline} role="status">{t(kept ? 'extension.copy.sendWhenConnectedKept' : 'extension.copy.sendWhenConnected')}</p>;
}
