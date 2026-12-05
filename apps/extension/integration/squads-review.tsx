import { DAY_MS, HOUR_MS } from '@tabtalk/shared/units';
import { messagesFor } from '@tabtalk/i18n';
import React, { useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { IntegrationIntl } from './intl';
import { TabtalkApp } from '../src/features/tabtalk/app/tabtalk-app';
import { tabtalkFixtures } from './fixtures';
import type { RuntimeState } from '../src/runtime/composition/runtime-state';
import type { LivePort } from '../src/features/tabtalk/app/live-port';
import type { TeamSnapshot } from '@tabtalk/shared/contracts/team-model';
import '@tabtalk/design/fonts.css';
import '../src/styles.css';

/**
 * Isolated review of the squad pages: the ways in, create, join with a link, squad settings (captain and member), the invitation rows, members,
 * squad details and level, Discover squads and left squads. `scene` picks one; `theme=dark` and `locale=zh-CN` work on every scene; `w` sets the width.
 * Each scene walks there the way a person does, by clicking labels read from the current locale's dictionary.
 */
const params = new URLSearchParams(location.search);
const scene = params.get('scene') ?? 'paths';
const locale = params.get('locale') === 'zh-CN' ? 'zh-CN' : 'en';
try { localStorage.setItem('tabtalk:appearance', params.get('theme') === 'dark' ? 'dark' : 'light'); } catch { /* The page still renders in the system appearance. */ }
const now = Date.now();
const data = structuredClone(tabtalkFixtures);
const night = data.teams.find(team => team.id === 'night')!;
night.activity = { level: 2, rank: 12, isNew: false };
night.activitySummary = { level: 2, rank: 12, isNew: false, points: 196, nextLevel: 3, pointsToNextLevel: 254, downgrade: params.get('down') === '1' ? { level: 1, at: now + 3 * DAY_MS } : null, averageDailyActive: 6.5, averageDailyMessages: 86, sharedViewingHours: 41.2, activeMembers7d: 7, rankingStatus: 'ranked', calculatedAt: now - HOUR_MS };
const noTeam = ['paths', 'create', 'join', 'lobby', 'applications'].includes(scene);
if (noTeam) data.teams = [];
if (scene === 'member') night.owner = 'mia';
if (scene === 'members-unknown') data.people = data.people.map(person => ({ ...person, presence: undefined }));
// Left squads: one removed (leave time known, so a date), one disbanded (no leave time, so "at most 30 days"), one left on a 7-day squad.
if (scene === 'former') data.teams.push(
  { id: 'weekend', name: 'Weekend research', description: '', owner: 'mia', memberIds: [], joined: false, readonly: true, readonlyReason: 'removed', published: false, muted: false, unread: 0 },
  { id: 'alpha', name: 'Alpha desk', description: '', owner: 'kai', memberIds: [], joined: false, readonly: true, readonlyReason: 'dissolved', published: false, muted: false, unread: 0 },
  { id: 'degen', name: 'Degen crew', description: '', owner: 'leo', memberIds: [], joined: false, readonly: true, readonlyReason: 'left', published: false, muted: false, unread: 0 },
);
const snapshot = (id: string, extra: Partial<TeamSnapshot>): TeamSnapshot => ({ id, name: id, description: '', avatarId: null, memberCount: 8, publishedAt: null, recruitmentExpiresAt: null, ownerId: 'you', roomId: `!${id}:example.test`, joined: true, reason: null, people: [], memberIds: [], revision: 1, retentionDays: null, membersCanInvite: false, periods: [{ joinedAt: now - 30 * DAY_MS, leftAt: null }], preferences: { muted: false, readIds: [], revision: 0 }, requests: [], bans: [], transfer: null, inviteSuspended: scene === 'suspended', ...extra });
const remoteTeams = [
  snapshot('night', { bans: [{ accountId: 'toshi', nickname: 'Toshi', deleted: false }] }),
  snapshot('weekend', { joined: false, reason: 'removed', periods: [{ joinedAt: now - 40 * DAY_MS, leftAt: now - 2 * DAY_MS }] }),
  snapshot('alpha', { joined: false, reason: 'dissolved' }),
  snapshot('degen', { joined: false, reason: 'left', retentionDays: 7, periods: [{ joinedAt: now - 40 * DAY_MS, leftAt: now - DAY_MS }] }),
];
const lobbyTeam = (id: string, name: string, extra: Partial<RuntimeState['data']['teams'][number]>) => ({ id, name, description: '', owner: `owner-${id}`, ownerName: 'Ann', memberIds: [], memberCount: 2, joined: false, published: true, muted: false, unread: 0, publishedAt: now, recruitmentExpiresAt: now + 5 * DAY_MS, listed: true, ...extra });
const lobbyTeams = [
  lobbyTeam('l1', 'Night owls', { description: 'New tokens together, busy at night', activity: { level: 1, rank: 3, isNew: false } }),
  lobbyTeam('l2', 'Onchain sleuths', { ownerName: 'Lia', memberCount: 8, description: 'Tracking smart money, one trade reviewed each day', activity: { level: 3, rank: 5, isNew: false }, appliedOrder: 1, applicationStatus: 'rejected', applicationExpiresAt: now + DAY_MS, applicationRetryAt: now + 20 * HOUR_MS }),
  lobbyTeam('l3', 'Late night trenches', { ownerName: 'Wang', memberCount: 12, description: 'Late-night new token watch', activity: { level: 2, rank: 8, isNew: false }, requested: true, appliedOrder: 0, applicationStatus: 'pending', applicationExpiresAt: now + 6 * DAY_MS }),
  lobbyTeam('l4', 'Base research group', { ownerName: 'Kai', memberCount: 5, description: 'Project notes and reading lists' }),
];
const kenji = { wallet: null, id: 'kenji', nickname: 'Kenji', avatarId: null }, zed = { wallet: null, id: 'zed', nickname: 'Zed', avatarId: null };
const invites = ['paths', 'lobby', 'applications'].includes(scene) ? [
  { id: 'i1', team: { id: 'whale', name: 'Whale watch', avatarId: null, memberCount: 12 }, from: kenji, createdAt: now - HOUR_MS, expiresAt: now + 6 * DAY_MS },
  { id: 'i2', team: { id: 'meme', name: 'Meme lab', avatarId: null, memberCount: 48 }, from: zed, createdAt: now - 2 * DAY_MS, expiresAt: now + DAY_MS },
] : [];
const invitation = scene === 'suspended' ? { url: 'https://example.test/invite/8f3k2q', expiresAt: now + 6 * DAY_MS, active: false, password: 'K7M2', suspended: true }
  : scene === 'no-link' ? undefined
  : { url: 'https://example.test/invite/8f3k2q', expiresAt: now + 6 * DAY_MS, active: true, password: params.get('password'), suspended: false };

const messages = messagesFor(locale) as unknown as Record<string, unknown>;
const label = (key: string) => key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages) as string | undefined ?? key;
const menu = ['extension.copy.teamMenu', 'extension.copy.teamSettings'];
const walks: Record<string, string[]> = {
  create: ['extension.start.createPath'], join: ['extension.start.joinPath'], lobby: ['extension.copy.visitLobby'], applications: ['extension.copy.visitLobby', 'extension.copy.myApplications'],
  settings: menu, member: menu, suspended: menu, 'no-link': menu,
  members: [...menu, 'extension.copy.teamMembers'], 'members-unknown': [...menu, 'extension.copy.teamMembers'], level: [...menu, 'extension.copy.editTeam'],
  former: ['extension.copy.switchTeam', 'extension.copy.lobby', 'extension.start.formerTeams'],
};
/** Clicks by visible text, the strong name inside a row, an accessible name holding the label (the switcher adds the squad name), or text that starts with it (counts follow some);
 * each step waits for its target to appear. */
async function walk() {
  for (const key of walks[scene] ?? []) {
    const text = label(key);
    for (let attempt = 0; attempt < 20; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 300));
      const nodes = [...document.querySelectorAll<HTMLElement>('button, a, [role="button"], [role="tab"], [role="menuitem"]')].filter(node => node.checkVisibility());
      const target = nodes.find(node => node.getAttribute('aria-label') === text || node.textContent?.trim() === text)
        ?? nodes.find(node => node.querySelector('strong')?.textContent?.trim() === text)
        ?? nodes.find(node => node.getAttribute('aria-label')?.includes(text) || node.textContent?.trim().startsWith(text));
      if (target) { target.click(); break; }
    }
  }
}
void walk();

function Review() {
  const [state, setState] = useState<RuntimeState>({
    revision: 0, ready: true, authenticated: true, connection: { networkOnline: true, service: 'ready', messaging: 'ready', retrying: false },
    account: { wallet: null, id: data.self, nickname: 'Test member', bio: '', tags: [], avatarId: null, matrixId: '@review:example.test', revision: 0, acceptTeamInvites: true }, data,
    drafts: {}, preferences: { toured: true, share: false, current: noTeam ? '' : 'night', notifications: 'all', notificationPreview: true },
    rooms: { summaries: {}, blocked: [], invites, acceptInvites: true, avatars: {} },
    remoteTeams, lobbyTeams, config: { websiteUrl: 'https://example.test', signupDifficulty: 0 },
    invitations: invitation ? { night: invitation } : {},
  } as RuntimeState);
  const command: LivePort['command'] = useCallback(async <T,>(name: string, payload?: Record<string, unknown>): Promise<T> => {
    await new Promise(resolve => setTimeout(resolve, 120));
    if (name === 'lobby') return { hasMore: { teams: false, applications: false } } as T;
    if (name === 'invitation' && payload?.action === 'regenerate') setState(old => ({ ...old, remoteTeams: old.remoteTeams.map(team => ({ ...team, inviteSuspended: false })), invitations: { night: { url: 'https://example.test/invite/k2m9xa', expiresAt: Date.now() + 7 * DAY_MS, active: true, password: null, suspended: false } } }));
    if (name === 'invitation' && payload && 'password' in payload) setState(old => ({ ...old, invitations: { night: { ...old.invitations.night!, password: payload.password as string | null } } }));
    if (name === 'invite-accept' || name === 'invite-ignore') setState(old => ({ ...old, rooms: { ...old.rooms, invites: old.rooms.invites.filter(invite => invite.id !== payload?.id) } }));
    if (name === 'unban') setState(old => ({ ...old, remoteTeams: old.remoteTeams.map(team => ({ ...team, bans: team.bans.filter(ban => ban.accountId !== payload?.accountId) })) }));
    if (name === 'team') setState(old => ({ ...old, data: { ...old.data, teams: old.data.teams.map(team => team.id === payload?.teamId ? { ...team, name: String(payload.name), description: String(payload.description) } : team) } }));
    if (name === 'preferences') setState(old => ({ ...old, preferences: { ...old.preferences, ...payload } }));
    return { ok: true } as T;
  }, []);
  return <div style={{ height: '100dvh', width: `${params.get('w') ?? 400}px`, maxWidth: '100%', overflow: 'hidden' }}><TabtalkApp live={{ state, command, openPage: async () => {} }} /></div>;
}
createRoot(document.getElementById('root')!).render(<IntegrationIntl><Review /></IntegrationIntl>);
