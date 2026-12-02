import { IntegrationIntl } from './intl';
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TabtalkService } from '../src/runtime/composition/core';
import { TabtalkApp } from '../src/features/tabtalk/app/tabtalk-app';
import { API_URL } from '../src/runtime/composition/config';
import '@tabtalk/design/fonts.css';
import '../src/styles.css';
const mediaUnavailable = new URLSearchParams(location.search).get('qa') === 'media-offline';
let apiUnavailable = new URLSearchParams(location.search).get('qa') === 'api-offline';
if (mediaUnavailable || apiUnavailable) {
  const original = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.href);
    if (url.origin === new URL(API_URL).origin && (apiUnavailable || (mediaUnavailable && url.pathname.startsWith('/media/')))) return Promise.reject(new TypeError('Service unavailable in this local recovery test'));
    return original(input, init);
  };
}
const service = new TabtalkService();
export const command = <T,>(name: string, payload?: Record<string, unknown>) => service.command({ name, payload }) as Promise<T>;
function Integration() {
  const [state, setState] = useState(service.state);
  const [apiBlocked, setApiBlocked] = useState(apiUnavailable);
  const [probeError, setProbeError] = useState('');
  useEffect(() => { const unsubscribe = service.subscribe(setState); void service.initialise(); return () => { unsubscribe(); }; }, []);
  if (!state.ready) return <p>Connecting to local services…</p>;
  const target = state.data.messages.find(message => message.status === 'sent' && message.author !== state.data.self && !message.recalled);
  const editTarget = state.data.messages.find(message => message.status === 'sent' && message.author === state.data.self && message.text.startsWith('Concurrent edit baseline') && !message.recalled);
  return <>{new URLSearchParams(location.search).get('qa') === 'api-offline' && <aside aria-label="Offline start probe" style={{ position: 'fixed', top: 8, left: 8, maxWidth: 240 }}><p>{apiBlocked ? 'Local service requests blocked' : 'Local service requests restored'}</p><button disabled={!apiBlocked} onClick={() => { apiUnavailable = false; setApiBlocked(false); }}>Restore local service requests</button></aside>}{mediaUnavailable && <output aria-label="Media cache probe" style={{ position: 'fixed', top: 8, left: 8, maxWidth: 240 }}>Media requests are blocked; only the local cache is checked.</output>}<div style={{ maxWidth: 600, height: '100dvh', margin: 'auto', position: 'relative' }}><TabtalkApp live={{ state, command, openPage: async url => { window.open(url, '_blank', 'noopener,noreferrer'); } }} /></div>{new URLSearchParams(location.search).get('qa') === 'notification' && <aside style={{ position: 'fixed', top: 8, left: 8, maxWidth: 240, padding: 12, background: 'white', border: '1px solid #ddd', zIndex: 100 }} aria-label="Notification jump probe">
    <p>Tests client-side jumping only; no system notification was clicked.</p>
    <p>Target: {target?.text.slice(0, 60) ?? 'Waiting for a real message'}</p>
    <button disabled={!target} onClick={() => { if (target) void command('notification-open', { accountId: state.account?.id, messageId: target.id, windowId: 1 }).catch(error => setProbeError(error.message)); }}>Simulate a notification click</button>
    <output aria-label="Notification jump state">{probeError || (state.jumpMessageId ? 'Pending' : 'No pending jump')}</output>
  </aside>}{new URLSearchParams(location.search).get('qa') === 'edit-conflict' && <aside aria-label="Concurrent edit probe" style={{ position: 'fixed', top: 8, left: 8, maxWidth: 220 }}>
    <p>Creates a committed version with a same-account command to test edit conflicts only.</p>
    <button disabled={!editTarget} onClick={() => { if (editTarget) void command('edit', { teamId: editTarget.teamId, id: editTarget.id, text: 'Competing committed edit', baseEditedAt: editTarget.editedAt ?? 0 }).then(() => setProbeError('Concurrent version committed')).catch(error => setProbeError(error.message)); }}>Commit a concurrent same-account edit</button>
    <output aria-label="Concurrent edit result">{probeError}</output>
  </aside>}</>;
}
createRoot(document.getElementById('root')!).render(<IntegrationIntl><Integration /></IntegrationIntl>);
