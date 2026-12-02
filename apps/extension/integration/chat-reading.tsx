import { SECOND_MS, MINUTE_MS } from '@tabtalk/shared/units';
import { IntegrationIntl } from './intl';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { TabtalkApp } from '../src/features/tabtalk/app/tabtalk-app';
import { tabtalkFixtures } from './fixtures';
import type { Message } from '../src/domain/chat/model';
import type { LivePort } from '../src/features/tabtalk/app/live-port';
import type { RuntimeState } from '../src/runtime/composition/runtime-state';
import { verifyChatArrival } from './verify-chat-arrival';
import { autoRun, reviewStatus } from './review-harness';
import '@tabtalk/design/fonts.css';
import '../src/styles.css';

// Exercises real product components with synthetic messages and no network commands.
const host = document.getElementById('root')!;
const root = createRoot(host);
const output = document.getElementById('result')!;
const checks: string[] = [];
const reports: string[][] = [];
let historyRequests = 0;
let serial = 0;
let finishSend: ((value: unknown) => void) | undefined;
let dark = false;
const wait = (ms = 420) => new Promise(resolve => setTimeout(resolve, ms));
const initialTime = Date.now() - MINUTE_MS;
const message = (id: string, patch: Partial<Message> = {}): Message => ({ id, teamId: 'night', author: 'mia', text: `History ${id.replace('m', '')} — what you are reading stays put.`, timestamp: initialTime + Number(id.replace(/^\D+/, '')) * SECOND_MS, time: '12:00', status: 'sent', ...patch });
const data = structuredClone(tabtalkFixtures);
data.self = `reading-review-${crypto.randomUUID()}`;
data.people = [...data.people.map(p => ({ ...p, viewing: undefined })), { id: data.self, name: 'Reading check', color: '#ddd' }];
data.teams = data.teams.slice(0, 2).map(t => ({ ...t, memberIds: [...t.memberIds, data.self], unread: 3 }));
data.messages = [...Array.from({ length: 30 }, (_, i) => message(`m${i}`, i === 18 ? { replyTo: 'm3' } : i === 3 ? { replyTo: 'm1' } : {})), ...Array.from({ length: 15 }, (_, i) => message(`other${i}`, { teamId: 'weekend' }))];
let state: RuntimeState = {
  revision: 0, ready: true, rooms: { summaries: {}, blocked: [], invites: [], acceptInvites: true, avatars: {} }, authenticated: true, connection: { networkOnline: true, service: 'ready', messaging: 'ready', retrying: false },
  account: { wallet: null, bio: '', tags: [], id: data.self, nickname: 'Reading check', avatarId: null, matrixId: '@reading:example.test', revision: 0, acceptTeamInvites: true }, data, 
  drafts: {}, preferences: { share: false, current: 'night', notifications: 'off', toured: true },
  remoteTeams: [], config: { websiteUrl: '', signupDifficulty: 0 }, invitations: {}, history: { night: { missingKeys: 0, loaded: false, loading: false }, weekend: { missingKeys: 0, loaded: true, loading: false } },
};
const command: LivePort['command'] = async <T,>(name: string, payload?: Record<string, unknown>) => {
  if (name === 'visible') { reports.push(payload?.ids as string[]); return undefined as T; }
  if (name === 'history') {
    historyRequests += 1;
    state = { ...state, history: { ...state.history, night: { ...(state.history?.night ?? { missingKeys: 0, loaded: false, loading: false }), loading: true } } };
    render(); await wait(30); history();
    state = { ...state, history: { ...state.history, night: { ...(state.history?.night ?? { missingKeys: 0, loaded: false, loading: false }), loading: false } } };
    render(); return {} as T;
  }
  if (name === 'preferences') { state = { ...state, preferences: { ...state.preferences, ...payload } }; render(); }
  if (name === 'draft') { const teamId = String(payload?.teamId); state = { ...state, drafts: { ...state.drafts, [teamId]: { revision: Number(payload?.revision) + 1, updatedAt: Date.now(), value: { ...state.drafts[teamId]?.value, ...payload?.patch as object, text: String((payload?.patch as { text?: string })?.text ?? '') } } } }; render(); }
  if (name === 'send') {
    const sending = payload?.message as Message;
    updateMessages([...state.data.messages, sending]);
    return new Promise<T>(resolve => { finishSend = value => { updateMessages(state.data.messages.map(m => m.id === sending.id ? { ...m, status: 'sent' } : m)); resolve(value as T); }; });
  }
  return {} as T;
};
function render() { root.render(<IntegrationIntl><TabtalkApp live={{ state, command, openPage: async () => {} }} /></IntegrationIntl>); }
function updateMessages(messages: Message[]) { state = { ...state, data: { ...state.data, messages } }; render(); }
function incoming() { updateMessages([...state.data.messages, ...Array.from({ length: 3 }, () => message(`live${++serial}`, { text: `Just arrived ${serial}`, timestamp: Date.now() + serial, liveArrival: true }))]); }
function history() {
  const earliest = Math.min(...state.data.messages.filter(m => m.teamId === 'night').map(m => m.timestamp!));
  updateMessages([...Array.from({ length: 6 }, (_, i) => message(`history${++serial}`, { timestamp: earliest - (6 - i) * SECOND_MS })), ...state.data.messages]);
}
function list() { const el = host.querySelector<HTMLDivElement>('[aria-label="Chat messages"]'); if (!el) throw Error('chat list missing'); return el; }
function row(id: string) { const el = list().querySelector<HTMLElement>(`[data-message-id="${id}"]`); if (!el) throw Error(`message ${id} missing`); return el; }
function nav() { return host.querySelector<HTMLElement>('[aria-label="Chat reading navigation"]'); }
function button(label: string) { const el = [...host.querySelectorAll<HTMLButtonElement>('button')].find(b => b.getAttribute('aria-label') === label || b.textContent === label); if (!el) throw Error(`button ${label} missing`); return el; }
function top(id: string) { return row(id).getBoundingClientRect().top - list().getBoundingClientRect().top; }
function visibleRow() { return [...list().querySelectorAll<HTMLElement>('[data-message-id]')].find(el => el.getBoundingClientRect().bottom > list().getBoundingClientRect().top + 3)!.dataset.messageId!; }
function check(value: unknown, label: string): asserts value { if (!value) throw Error(label); checks.push(label); output.textContent = JSON.stringify({ status: 'running', checks }, null, 2); }
function close(a: number, b: number) { return Math.abs(a - b) < 2; }
async function scroll(top: number) { list().scrollTop = top; await wait(); }
// Slow machines may still be scrolling after the fixed wait: without a condition this waits until the position holds.
async function settled(ready?: () => boolean, ms = 3000) { const end = Date.now() + ms; let last = NaN; while (Date.now() < end && (ready ? !ready() : list().scrollTop !== last)) { last = list().scrollTop; await wait(100); } return ready?.() ?? true; }
function size(width: number, height: number) { host.style.width = `${width}px`; host.style.height = `${height}px`; }

async function run() {
  checks.length = 0;
  list().focus();
  historyRequests = 0;
  await verifyChatArrival(check);
  await wait();
  check(!nav() && close(list().scrollTop + list().clientHeight, list().scrollHeight), 'first open lands on the latest; an old unread count of 3 shows no new-message hint');
  await scroll(0); await wait(500);
  check(historyRequests === 1, 'scrolling to the top loads earlier messages');
  await scroll(list().scrollHeight * .4);
  const height = list().clientHeight;
  check(nav()?.textContent === 'Jump to latest', 'scrolling up alone shows Jump to latest, never a fake new-message count');
  const anchor = visibleRow(), offset = top(anchor);
  incoming(); await wait();
  check(nav()?.textContent === '3 new messages' && close(top(anchor), offset), 'live arrivals count exactly 3 and the reading position holds');
  check(list().clientHeight === height, 'the hint does not shrink the chat area');
  updateMessages(state.data.messages.map(m => m.id.startsWith('live') ? { ...m, edited: true, text: m.text + ' (edited)' } : m)); await wait();
  check(nav()?.textContent === '3 new messages', 'edits and repeated snapshots are not counted twice');
  state = { ...state, data: { ...state.data, teams: state.data.teams.map(t => ({ ...t, unread: 0 })) } }; render(); await wait();
  check(nav()?.textContent === '3 new messages', 'a read sync from another window keeps this window\'s arrival hint');
  history(); await wait();
  check(nav()?.textContent === '3 new messages' && close(top(anchor), offset), 'loading history adds nothing to the count and keeps the same anchor');
  updateMessages(state.data.messages.map(m => m.id === 'm1' ? { ...m, attachment: { kind: 'image', src: '', name: 'Check image' } } : m)); await wait();
  const imageOffset = top(anchor);
  updateMessages(state.data.messages.map(m => m.id === 'm1' ? { ...m, attachment: { kind: 'image', src: '/avatars/avatar-frog.webp', name: 'Check image' } } : m)); await wait(700);
  check(close(top(anchor), imageOffset), 'an image above the reading position growing on load keeps the anchor');
  button('3 new messages. Back to latest.').click(); await wait();
  check(!nav() && close(list().scrollTop + list().clientHeight, list().scrollHeight), 'jumping to the latest clears this window\'s hint');
  await scroll(list().scrollHeight * .5);
  check(nav()?.textContent === 'Jump to latest', 'scrolling up again does not repeat earlier arrivals');
  const beforeQuote = list().scrollTop;
  reports.length = 0;
  const quote = [...row('m18').querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.includes('History 3 —'))!;
  // Jumps glide, then visible messages are reported after a 300 ms dwell.
  quote.click(); await wait(1500);
  check(nav()?.querySelector('[aria-label="Jump path"]') && list().scrollTop < beforeQuote, 'a quote jump shows the jump path and can return');
  check(reports.some(ids => ids.includes('m3')) && !reports.some(ids => ids.includes('m10')), 'a jump reports only messages actually seen, not the ones skipped');
  const nestedQuote = [...row('m3').querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.includes('History 1 —'))!;
  nestedQuote.click(); await wait(1500);
  button('Back to Start').click(); await wait(1500);
  check(close(list().scrollTop, beforeQuote), 'chained quote jumps still return to the first position');
  const searchOrigin = list().scrollTop;
  button('Search messages').click();
  // Panels loads lazily; wait for its visible back control instead of timing the module download.
  const searchDeadline = Date.now() + 10_000;
  let back: HTMLButtonElement | null = null;
  while (Date.now() < searchDeadline) {
    back = host.querySelector<HTMLButtonElement>('section[aria-label="Search messages"] button[aria-label="Back"]');
    if (back?.checkVisibility()) break;
    await wait(50);
  }
  if (!back?.checkVisibility()) throw Error('search back button missing');
  await Promise.all(back.closest('section')!.getAnimations().map(animation => animation.finished));
  incoming(); await wait();
  // Return through the product's back control; chat stays mounted while hidden.
  back.click(); await wait();
  check(close(list().scrollTop, searchOrigin) && nav()?.textContent?.includes('3 new messages'), 'messages arriving while the chat is hidden keep the position and show the hint on return');
  const resizeAnchor = visibleRow(), resizeOffset = top(resizeAnchor);
  size(320, 480); await wait();
  check(close(top(resizeAnchor), resizeOffset), 'a narrow reflow keeps the message anchor');
  button('3 new messages. Back to latest.').click(); await wait();
  size(600, 800); await wait();
  check(close(list().scrollTop + list().clientHeight, list().scrollHeight), 'at the latest, a resize stays at the bottom');
  for (const theme of ['light', 'dark']) for (const width of [320, 360, 400, 440, 480, 600]) for (const h of [480, 640, 800]) {
    host.querySelector('[data-tabtalk-app]')!.setAttribute('data-appearance', theme);
    size(width, h); await wait(30); await scroll(Math.max(0, list().scrollHeight * .4));
    check(host.scrollWidth <= host.clientWidth + 1 && list().scrollWidth <= list().clientWidth + 1, `${theme} ${width}×${h} has no horizontal overflow`);
  }
  size(400, 640); await wait();
  const teamPosition = list().scrollTop;
  state = { ...state, drafts: { ...state.drafts, night: { revision: 1, updatedAt: Date.now(), value: { text: 'Delayed send check' } } } }; render(); await wait();
  button('Send message').click(); await wait();
  // The send flight follows the new bubble to the latest position as it starts.
  check(Boolean(finishSend) && list().scrollTop > teamPosition && close(list().scrollTop + list().clientHeight, list().scrollHeight), 'the send animation starts at my new message');
  await settled(); const sentPosition = list().scrollTop;
  state = { ...state, preferences: { ...state.preferences, current: 'weekend' } }; render(); await wait();
  await scroll(list().scrollHeight * .3); const otherTop = list().scrollTop;
  finishSend?.({ eventId: 'synthetic-send' }); finishSend = undefined; await wait();
  check(close(list().scrollTop, otherTop), 'a send finishing in the old squad leaves the new squad\'s scroll alone');
  state = { ...state, preferences: { ...state.preferences, current: 'night' } }; render(); await wait();
  check(await settled(() => close(list().scrollTop, sentPosition)), 'switching back restores the squad\'s reading position');
  const savedMessages = state.data.messages;
  // An emptied team has no older history to load; removed rows dissolve before they unmount.
  state = { ...state, history: { ...state.history, night: { missingKeys: 0, loaded: true, loading: false } } };
  updateMessages([]); await wait(2000);
  const emptyTitle = host.querySelector('#new-team-name');
  check(!nav() && emptyTitle && emptyTitle.getBoundingClientRect().top >= list().getBoundingClientRect().top && emptyTitle.getBoundingClientRect().bottom <= list().getBoundingClientRect().bottom, 'after the messages clear, the empty state shows whole with no leftover navigation');
  incoming(); await wait();
  check(!nav() && close(list().scrollTop + list().clientHeight, list().scrollHeight), 'an empty chat follows the latest when the first messages arrive');
  updateMessages(savedMessages); await wait();
  reviewStatus('passed');
  output.textContent = JSON.stringify({ status: 'passed', checks, count: checks.length, scope: 'real product components, browser layout and a simulated message adapter; not a real Matrix or native side panel check' }, null, 2);
}
document.getElementById('run')!.onclick = () => { const button = document.getElementById('run') as HTMLButtonElement; button.disabled = true; void run().catch(error => { reviewStatus('failed'); output.textContent = JSON.stringify({ status: 'failed', error: String(error), checks }, null, 2); }).finally(() => { button.disabled = false; }); };
document.getElementById('incoming')!.onclick = incoming;
document.getElementById('history')!.onclick = history;
document.getElementById('theme')!.onclick = () => { dark = !dark; host.querySelector('[data-tabtalk-app]')?.setAttribute('data-appearance', dark ? 'dark' : 'light'); };
document.getElementById('small')!.onclick = () => size(320, 480);
document.getElementById('normal')!.onclick = () => size(400, 640);
document.getElementById('large')!.onclick = () => size(600, 800);
render();
// React renders after this module finishes; start once the chat list exists.
if (autoRun) { const start = () => host.querySelector('[aria-label="Chat messages"]') ? document.getElementById('run')!.click() : requestAnimationFrame(start); start(); }
