import { IntegrationIntl } from './intl';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TabtalkApp } from '../src/features/tabtalk/app/tabtalk-app';
import { TabtalkService } from '../src/runtime/composition/core';
import { reactionEmojis, type ReactionEmoji } from '../src/domain/annotations/reactions';
import { tabtalkFixtures } from './fixtures';
import type { LivePort } from '../src/features/tabtalk/app/live-port';
import type { RuntimeState } from '../src/runtime/composition/runtime-state';
import '@tabtalk/design/fonts.css';
import '../src/styles.css';

// Controlled UI fixture: sends are recorded locally and teammates' reactions are injected; no service requests.
function Review() {
  const [width, setWidth] = useState(400);
  const [height, setHeight] = useState(640);
  const [sent, setSent] = useState<string[]>([]);
  const [failing, setFailing] = useState(false);
  const [state, setState] = useState<RuntimeState>(() => ({
    ...new TabtalkService().state, ready: true, authenticated: true, 
    connection: { networkOnline: true, service: 'ready', messaging: 'ready', retrying: false },
    account: { wallet: null, bio: '', tags: [], id: 'you', nickname: 'You', avatarId: null, matrixId: '@fixture:test', revision: 0, acceptTeamInvites: true },
    data: tabtalkFixtures, viewingId: tabtalkFixtures.views[0]?.id, reactions: [],
    preferences: { web: { share: true, interact: true }, current: 'night', notifications: 'off', toured: true },
  }));
  function receive(personId: string, emoji: ReactionEmoji, count = 1, teamId = state.preferences.current) {
    setState(old => ({ ...old, reactions: [...(old.reactions ?? []), { id: crypto.randomUUID(), teamId, personId, emoji, count, at: Date.now() }].slice(-24) }));
  }
  function storm() { ['robin', 'mia', 'leo', 'kai'].forEach((person, i) => setTimeout(() => receive(person, reactionEmojis[i]!.emoji, i + 1), i * 280)); }
  function theme(value: string) { document.querySelector('[data-tabtalk-app]')?.setAttribute('data-appearance', value); }
  const command: LivePort['command'] = async <T,>(name: string, payload: Record<string, unknown> = {}) => {
    if (name === 'react') {
      await new Promise(resolve => setTimeout(resolve, 120));
      setSent(old => [`${new Date().toLocaleTimeString()} ${String(payload.teamId)} ${String(payload.emoji)} ×${String(payload.count)}${failing ? ' (failed)' : ''}`, ...old].slice(0, 8));
      if (failing) throw Object.assign(new Error('rate'), { code: 'RATE_LIMITED', retryAfter: 12 });
      return { delivered: 7 } as T;
    }
    if (name === 'preferences') setState(old => ({ ...old, preferences: { ...old.preferences, ...payload } }));
    return undefined as T;
  };
  return <>
    <nav style={{ display: 'flex', gap: 12, flexWrap: 'wrap', padding: 12, fontSize: 12, alignItems: 'center' }}>
      <span>Isolated controlled fixture: sends are only recorded on this page, member reactions come from the buttons</span>
      <button onClick={() => receive('robin', '🔥')}>Robin 🔥</button>
      <button onClick={() => receive('mia', '🚀', 6)}>Mia 🚀 ×6</button>
      <button onClick={storm}>Four people react in a row</button>
      <button onClick={() => receive('leo', '😂', 2, 'weekend')}>Reaction in another squad (should not show)</button>
      <button onClick={() => setFailing(value => !value)}>Send fails: {String(failing)}</button>
      <button onClick={() => setState(old => ({ ...old, connection: { ...old.connection, networkOnline: !old.connection.networkOnline } }))}>Toggle offline</button>
      <button onClick={() => theme('light')}>Light</button><button onClick={() => theme('dark')}>Dark</button>
      <select aria-label="Container width" value={width} onChange={event => setWidth(Number(event.target.value))}>{[320, 360, 400, 440, 480, 600].map(value => <option key={value}>{value}</option>)}</select>
      <select aria-label="Container height" value={height} onChange={event => setHeight(Number(event.target.value))}>{[480, 640, 800].map(value => <option key={value}>{value}</option>)}</select>
      <output style={{ whiteSpace: 'pre', width: '100%' }}>{sent.join('\n') || 'Nothing sent yet'}</output>
    </nav>
    <div id="product" style={{ width, maxWidth: '100%', height, margin: '8px auto', border: '1px solid #a6acb2' }}>
      <TabtalkApp live={{ state, command, openPage: async () => {} }} />
    </div>
  </>;
}
createRoot(document.getElementById('root')!).render(<IntegrationIntl><Review /></IntegrationIntl>);
