import { IntegrationIntl } from './intl';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { TabtalkApp } from '../src/features/tabtalk/app/tabtalk-app';
import { tabtalkFixtures } from './fixtures';
import { fixtureState, useFixtureLive } from './fixture-live';
import '@tabtalk/design/fonts.css';
import '../src/styles.css';

const scene = new URLSearchParams(location.search).get('scene');
const empty = scene === 'empty' || scene === 'history';
const data = { ...tabtalkFixtures, teams: scene === 'menus' ? tabtalkFixtures.teams.map(team => team.id === 'night' ? { ...team, name: 'Chrome real services', unread: 4 } : team.id === 'weekend' ? { ...team, name: 'Account cleanup', unread: 13 } : team) : tabtalkFixtures.teams, messages: empty ? [] : tabtalkFixtures.messages.map(message => message.id === 'n4' ? { ...message, mentionIds: ['mia'] } : message), people: empty ? tabtalkFixtures.people.map(person => ({ ...person, viewing: undefined })) : tabtalkFixtures.people.map(person => ({ ...person, presence: ['mia', 'you'].includes(person.id) ? 'active' as const : 'away' as const })) };
function Review() {
  const live = useFixtureLive(() => fixtureState(data, {
    ...(scene === 'offline' ? { connection: { networkOnline: false, service: 'connecting', messaging: 'connecting', retrying: false } } : {}),
    ...(scene === 'history' ? { history: { [data.teams[0]!.id]: { missingKeys: 1, loaded: true, loading: false } } } : {}),
  }), { delay: 1800 });
  return <TabtalkApp live={live} />;
}
createRoot(document.getElementById('root')!).render(<IntegrationIntl><div style={{ width: '100%', height: '100dvh' }}><Review /></div></IntegrationIntl>);
