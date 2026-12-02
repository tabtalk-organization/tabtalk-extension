import { DAY_MS as day, MINUTE_MS } from '@tabtalk/shared/units';
import { siteCatalog } from '../src/features/tabtalk/settings/site-catalog';
import type { Dataset } from '../src/runtime/composition/dataset';
import type { TeamSnapshot } from '@tabtalk/shared/contracts/team-model';

const fixtureNow = Date.now();

/** Local, fictional review data. No account, market, network or encryption assertion. */
export const tabtalkFixtures: Dataset = {
  self: 'you',
  views: [
    { id: 'bnblife', name: '币安人生', kind: 'asset', chain: 'BNB Chain', source: 'GMGN', address: '0x924fa68a0fc644485b8df8abfa0a41c2e7744444', url: 'https://gmgn.ai/bsc/token/0x924fa68a0fc644485b8df8abfa0a41c2e7744444', color: '#ffe3a0', glyph: 'cat' },
    { id: 'hajimi', name: '哈基米', kind: 'asset', chain: 'BNB Chain', source: 'DEX Screener', address: '0x82ec31d69b3c289e541b50e30681fd1acad24444', url: 'https://dexscreener.com/bsc/0x82ec31d69b3c289e541b50e30681fd1acad24444', color: '#f7bed0', glyph: 'P' },
    { id: 'x', name: 'X', kind: 'website', source: 'x.com', url: 'https://x.com', color: '#29292d', glyph: 'X' },
  ],
  people: [
    { id: 'you', walletAddress: '0x8aad4f5c34ff1413f5f463694706ca0fa3d0223a', name: 'You', tags: [{ preset: 'short-term' }], color: '#e5e6e9', viewing: 'hajimi' },
    { id: 'robin', walletAddress: '0xf5c5cbb0c3dd22f9459e6a3bf1c6ebc105870eeb', name: 'Robin', bio: 'Base new tokens only', tags: [{ preset: 'short-term' }, { preset: 'base' }], color: '#d5e6e0', viewing: 'bnblife', presence: 'away' },
    { id: 'mia', walletAddress: '0x8cfcceae05f217a24c1418e05fe9811f7430cc48', name: 'Mia', tags: [{ preset: 'meme' }, { preset: 'on-chain' }, { preset: 'long-term' }], color: '#efddd3', viewing: 'hajimi', presence: 'active' },
    { id: 'leo', walletAddress: '0x359fb7bdcc9482a713c3274f568c2c9be34140d0', name: 'Leo', color: '#dae4f1', viewing: 'x' },
    { id: 'kai', walletAddress: '0x3061d7227035920065ecbb44b7d6d3f5b507599c', name: 'Kai', color: '#e5ddf1', viewing: 'bnblife', presence: 'active' },
    { id: 'luna', walletAddress: '0xc8f5961fdb6c3a5a70bd3b1097efcf854a4ff2f6', name: 'Luna', color: '#efdec0', viewing: 'bnblife' },
    { id: 'lin', walletAddress: '0x492b997c7cbffa7451793d855f0e13627cc640fa', name: 'Lin', color: '#d4e9e7' },
    { id: 'max', walletAddress: '0x83fd34ec132bf04132857e16f830ad3d2df56b6a', name: 'Max', color: '#e7e1d8' },
    { id: 'alice', walletAddress: '0x8389b553bbc4f3f3dea1d8503a5f29f91438b9de', name: 'Alice', color: '#f1dce5' },
    { id: 'ben', walletAddress: '0x31f12b39d9eb723a04e9f5cb8ead45f452799c45', name: 'Ben', color: '#dce6f1' },
  ],
  teams: [
    { id: 'night', name: 'Night Owls', description: 'Watching tokens together, trading new finds.', owner: 'you', memberIds: ['you', 'robin', 'mia', 'leo', 'kai', 'luna', 'lin', 'max'], joined: true, published: false, muted: false, unread: 0 },
    { id: 'weekend', name: 'Weekend research', description: 'Take it slow, talk it through.', owner: 'mia', memberIds: ['you', 'mia', 'leo'], joined: true, published: false, muted: false, unread: 2 },
    { id: 'lab', publishedAt: fixtureNow - day, recruitmentExpiresAt: fixtureNow + 6 * day, name: 'Onchain watch room', description: 'Public research, calm discussion.', owner: 'robin', memberIds: ['robin', 'kai', 'luna'], joined: false, published: true, muted: false, unread: 0 },
    { id: 'garden', publishedAt: fixtureNow - 4 * day, recruitmentExpiresAt: fixtureNow + 3 * day, name: 'Onchain garden', description: 'New projects, studied slowly.', owner: 'mia', memberIds: ['mia', 'leo'], joined: false, published: true, muted: false, unread: 0 },
    { id: 'sol-watch', name: 'Solana watch', description: 'Spotting new onchain moves and sharing public research.', owner: 'leo', memberIds: ['leo', 'max', 'lin'], joined: false, published: true, publishedAt: fixtureNow - 2 * day, recruitmentExpiresAt: fixtureNow + 5 * day, muted: false, unread: 0 },
    { id: 'base-club', name: 'Base Research', description: 'Sharing project docs and reading notes.', owner: 'kai', memberIds: ['kai', 'lin'], joined: false, published: true, publishedAt: fixtureNow - 3 * day, recruitmentExpiresAt: fixtureNow + 4 * day, muted: false, unread: 0 },
  ],
  messages: [
    { id: 'n1', teamId: 'night', author: 'robin', text: 'On GMGN looking at the BNB token.', time: '14:28', status: 'sent' },
    { id: 'n2', teamId: 'night', author: 'mia', text: 'Looking at Hajimi, sharing it with you.', attachment: { kind: 'asset', assetId: 'hajimi' }, time: '14:29', status: 'sent' },
    { id: 'n3', teamId: 'night', author: 'leo', text: 'Checking the community news.', time: '14:30', status: 'sent' },
    { id: 'n4', teamId: 'night', author: 'robin', text: '@Mia opened it, tell me what you see.', replyTo: 'n2', time: '14:31', status: 'sent' },
    { id: 'n5', teamId: 'night', author: 'you', text: 'Watching this too.', time: '14:32', status: 'sent' },
    { id: 'w1', teamId: 'weekend', author: 'mia', text: 'Look at new projects together this weekend?', time: '13:10', status: 'sent' },
    { id: 'w2', teamId: 'weekend', author: 'leo', text: 'Sure, drop the research here first.', time: '13:12', status: 'sent' },
  ],
  requests: [{ createdAt: fixtureNow, expiresAt: fixtureNow + 7 * day, id: 'a1', personId: 'alice', teamId: 'night', text: 'I would like to talk new projects with you all.' }, { createdAt: fixtureNow, expiresAt: fixtureNow + 7 * day, id: 'a2', personId: 'ben', teamId: 'night', text: 'Watching tokens together and sharing research.' }],
};
// Like real messages, every sample carries its send time, a minute apart and oldest first.
tabtalkFixtures.messages.forEach((message, index, all) => { message.timestamp ??= fixtureNow - (all.length - index) * MINUTE_MS; });
for (const message of tabtalkFixtures.messages) if (message.attachment?.kind === 'asset') { const view = tabtalkFixtures.views.find(view => message.attachment?.kind === 'asset' && view.id === message.attachment.assetId); if (view) message.attachment.view = { ...view }; }
export const demoSites = siteCatalog;

/** A complete server team record; reviews override only the fields their scenario is about. */
export function remoteTeam(fields: Partial<TeamSnapshot> & Pick<TeamSnapshot, 'id' | 'roomId'>): TeamSnapshot {
  return { reason: null, revision: 0, inviteSuspended: false, membersCanInvite: true, name: '', description: '', ownerId: 'you', avatarId: null, memberCount: null, joined: true, publishedAt: null, recruitmentExpiresAt: null, retentionDays: 30, memberIds: [], people: [], periods: [{ joinedAt: 0, leftAt: null }], preferences: { muted: false, readIds: [], revision: 0 }, requests: [], bans: [], transfer: null, ...fields };
}
