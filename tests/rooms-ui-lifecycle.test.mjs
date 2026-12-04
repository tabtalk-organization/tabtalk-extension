import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as units from '../packages/shared/src/units.ts';
import { tokenNamed, withProfile } from '../apps/extension/src/runtime/viewing/token-profiles.ts';
import { shortAddress, tokenPageUrl } from '../packages/shared/src/navigation.ts';
import { siteById } from '../packages/shared/src/sites/index.ts';

const root = 'apps/extension/src/features/tabtalk/';
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const drain = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const nodes = (tree, check) => !tree || typeof tree !== 'object' ? [] : [...(check(tree) ? [tree] : []), ...(tree.props?.children ?? []).flat(Infinity).flatMap(child => nodes(child, check))];
const find = (tree, type) => nodes(tree, node => node.type === type || node.type?.name === type)[0];
const button = (tree, text) => nodes(tree, node => node.props?.children?.includes(text))[0];

// Execute complete feature modules with the same hook/host boundary used by composer tests.
function fixture() {
  let running;
  const react = {
    useState(initial) {
      const host = running, index = host.index++;
      if (!(index in host.slots)) host.slots[index] = typeof initial === 'function' ? initial() : initial;
      return [host.slots[index], value => { const next = typeof value === 'function' ? value(host.slots[index]) : value; if (!Object.is(next, host.slots[index])) { host.slots[index] = next; host.dirty = true; } }];
    },
    useRef(initial) { const host = running, index = host.index++; return host.slots[index] ??= { current: initial }; },
    useEffect(effect, deps) {
      const host = running, index = host.index++, previous = host.slots[index];
      if (!previous || !deps || deps.some((value, i) => !Object.is(value, previous.deps?.[i]))) {
        host.effects.push(() => { previous?.cleanup?.(); host.slots[index] = { deps, cleanup: effect() }; });
      }
    },
    useSyncExternalStore(subscribe, snapshot) {
      const host = running;
      react.useEffect(() => subscribe(() => { host.dirty = true; }), [subscribe]);
      return snapshot();
    },
    useMemo(factory, deps) {
      const host = running, index = host.index++, previous = host.slots[index];
      if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) host.slots[index] = { deps, value: factory() };
      return host.slots[index].value;
    },
    useId: () => 'id',
    // A lazy part renders as a named placeholder; its loader is not run.
    lazy: () => 'Lazy', Suspense: 'Suspense',
  };
  react.useLayoutEffect = react.useEffect;
  const social = {}, frames = [], modules = new Map();
  const jsx = (type, props, key) => ({ type, key, props: { ...props, children: [props?.children].flat(Infinity).filter(child => child != null && child !== false) } });
  const stubs = {
    useTranslations: () => key => key, useLocale: () => 'en', useReducedMotion: () => true,
    motion: { span: 'motion.span' }, useSocialUi: () => social, setSocialUi: patch => Object.assign(social, patch),
    message: key => key, errorMessage: error => error.message, characterLength: text => [...text].length,
    HOT_CHAIN_ORDER: [null, 'BNB Chain', 'Robinhood', 'Solana', 'Base', 'Ethereum'], ...units, ROOM_TEXT_MAX: 200, TEAM_MEMBER_LIMIT: 30, viewAsset: view => view?.id,
    tokenNamed, withProfile, shortAddress, tokenPageUrl, siteById, tokenLabel: view => view.name, tokenWaiting: () => undefined, TokenName: 'TokenName',
    capability: () => ({ state: 'on' }), AccountId: 'AccountId', AccountIdText: 'AccountIdText', accountHandle: person => person?.walletAddress, pageUnusable: () => false, pageIssue: () => undefined, roomKeyForAsset: asset => `token:${asset}`, danmakuOn: sites => { const all = sites?.['*'] ?? { on: true, danmaku: true }; return all.on && all.danmaku; }, ConnectionState: 'ConnectionState',
  };
  function load(file) {
    if (modules.has(file)) return modules.get(file);
    const extra = file === 'rooms/danmaku-view.tsx' ? '\nexport { LineMenu, InviteChoices, showPerson };' : '';
    const source = ts.transpileModule(readFileSync(root + file, 'utf8') + extra, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
    const exports = {};
    modules.set(file, exports);
    const require = name => {
      if (name === 'react') return react;
      if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'Fragment' };
      if (name === './rooms' || name === '../rooms/rooms') return load('rooms/rooms.ts');
      if (name === '../assets/token-data' || name === './token-data') return load('assets/token-data.ts');
      if (name === './danmaku-sheet') return load('rooms/danmaku-sheet.tsx');
      return new Proxy({ __esModule: true, default: new Proxy({}, { get: (_, key) => key }) }, { get: (target, key) => key in target ? target[key] : stubs[key] ?? key });
    };
    vm.runInNewContext(`(function(require, exports) { ${source}\n})`, { console, Map, Set, WeakMap, Date, JSON, setInterval, clearInterval, requestAnimationFrame: callback => frames.push(callback), document: { querySelector: () => ({ focus() {} }) } })(require, exports);
    return exports;
  }
  function mount(component) {
    const host = { slots: [], effects: [], dirty: true, index: 0 };
    return {
      render(props) {
        let tree, count = 0;
        do {
          assert.ok(count++ < 20, 'render settles'); host.dirty = false; host.index = 0; running = host;
          tree = component(props); running = undefined;
          for (const effect of host.effects.splice(0)) effect();
        } while (host.dirty);
        return tree;
      },
      unmount() { for (const slot of host.slots) slot?.cleanup?.(); },
    };
  }
  return { load, mount, social, frames, stubs };
}
function controller() {
  const calls = [], pending = [];
  const rooms = { summaries: {}, blocked: [], invites: [], avatars: {} };
  const c = {
    data: { self: 'self', views: [{ id: 'Ethereum:token', name: 'Token', url: 'https://example.test/token' }] },
    people: [], teams: [], team: { joined: true }, current: 'team', screen: 'chat', draft: { text: '' }, canWrite: true, web: { interact: true },
    setPersonId() {}, ownsScreen: () => true, setNotice: notice => calls.push(['notice', notice]), updateDraft: draft => calls.push(['draft', draft]),
    go: screen => { calls.push(['go', screen]); c.screen = screen; },
    selectAsset: id => { calls.push(['asset', id]); c.screen = 'asset'; },
    live: { state: { authenticated: true, account: { id: 'self' }, preferences: {}, rooms, remoteTeams: [] }, command: (name, payload) => { calls.push([name, payload]); const job = deferred(); pending.push({ name, ...job }); return job.promise; } },
  };
  c.run = (name, payload) => c.live.command(name, payload);
  return { c, rooms, calls, pending, take: name => pending.findLast(item => item.name === name) };
}

test('opening a token\'s danmaku opens its Details; Details pins a token the tab does not follow and lets the tab\'s own lease be', async () => {
  const f = fixture(), { c, rooms, calls, take } = controller(), api = f.load('rooms/rooms.ts');
  api.openRoom(c, 'token:Ethereum:token');
  assert.equal(c.screen, 'asset');
  assert.deepEqual(calls.find(call => call[0] === 'asset'), ['asset', 'Ethereum:token']);
  assert.equal(calls.some(call => call[0] === 'room-open'), false, 'opening only navigates');
  const hook = f.mount(({ key }) => api.useTokenRoom(c, key));
  assert.equal(hook.render({ key: 'token:Ethereum:a' }).room, undefined);
  assert.equal(calls.findLast(call => call[0] === 'room-open')?.[1].key, 'token:Ethereum:a');
  take('room-open').resolve(); rooms.pinned = 'token:Ethereum:a'; rooms.current = { key: 'token:Ethereum:a', messages: [] }; await drain();
  assert.equal(hook.render({ key: 'token:Ethereum:a' }).room?.key, 'token:Ethereum:a', 'the leased room shows once it is this token');
  assert.equal(calls.filter(call => call[0] === 'room-open').length, 1, 'a pinned token is not opened again');
  rooms.tab = 'token:Ethereum:b';
  hook.render({ key: 'token:Ethereum:b' }); await drain();
  assert.equal(calls.filter(call => call[0] === 'room-open').length, 1, 'the tab\'s own token is already leased');
  assert.ok(calls.some(call => call[0] === 'room-close'), 'and a pin on another token is let go');
  hook.unmount();
});

test('a Details pin that fails shows the error', async () => {
  const f = fixture(), { c, calls, take } = controller(), api = f.load('rooms/rooms.ts');
  const hook = f.mount(() => api.useTokenRoom(c, 'token:Ethereum:a'));
  hook.render();
  take('room-open').reject(new Error('offline')); await drain();
  assert.deepEqual(calls.find(call => call[0] === 'notice'), ['notice', 'offline']);
  hook.unmount();
});

for (const kind of ['people', 'summary', 'blocks', 'invites', 'hot']) test(`${kind} read exposes failure/retry, ignores late results, and keeps snapshot data`, async () => {
  const f = fixture(), { c, rooms, calls, take } = controller(), { useRoomRead } = f.load('rooms/rooms.ts');
  const name = { people: 'room-people', summary: 'room-summary', blocks: 'room-blocks', invites: 'invite-list', hot: 'room-hot' }[kind];
  const verified = { people: [{ id: 'friend' }], key: 'a' }; rooms.people = verified;
  const hook = f.mount(({ key }) => useRoomRead(c, kind, key));
  assert.equal(hook.render({ key: 'a' }).status, 'loading');
  if (take('room-watch')) { take('room-watch').resolve(); await drain(); }
  take(name).reject(new Error('failed')); await drain();
  let read = hook.render({ key: 'a' }); assert.equal(read.status, 'error'); assert.equal(rooms.people, verified);
  read.retry(); assert.equal(hook.render({ key: 'a' }).status, 'loading');
  if (take('room-watch')) { take('room-watch').resolve(); await drain(); }
  take(name).resolve({}); if (kind === 'hot') rooms.hot = { rows: [], loaded: true }; await drain();
  assert.equal(hook.render({ key: 'a' }).status, 'success');
  const before = calls.length; hook.render({ key: 'a' }); assert.equal(calls.length, before, 'unrelated render does not resubscribe');
  hook.render({ key: 'b' }); const old = take(name);
  c.data = { ...c.data, self: 'other' }; hook.render({ key: 'c' });
  old.reject(new Error('late response')); await drain(); assert.equal(hook.render({ key: 'c' }).status, 'loading');
  hook.unmount();
});

test('people, blocks, invites and Hot show retry without replacing verified rows', () => {
  const f = fixture(), { c, rooms } = controller(), api = f.load('rooms/rooms.ts');
  let retries = 0; api.useRoomRead = () => ({ status: 'error', retry: () => retries++ });
  rooms.pinned = 'token:Ethereum:token';
  rooms.people = { key: rooms.pinned, people: [{ id: 'friend', nickname: 'Friend' }], count: 1 };
  rooms.blocked = rooms.people.people;
  rooms.invites = [{ id: 'invite' }];
  rooms.hot = { rows: [{ key: 'room', count: 3, faces: [] }], loaded: true };
  for (const [file, name] of [['rooms/danmaku-view.tsx', 'RoomPeople'], ['rooms/danmaku-view.tsx', 'BlockedPeople'], ['teams/invites.tsx', 'ReceivedInvites'], ['rooms/hot.tsx', 'Hot']]) {
    const tree = f.mount(f.load(file)[name]).render({ c });
    const feedback = find(tree, 'InlineFeedback'); assert.ok(feedback, name); feedback.props.action.onClick();
    assert.ok(nodes(tree, node => node.type !== 'InlineFeedback').length > 2, `${name} keeps content`);
  }
  assert.equal(retries, 4);
});

test('room drafts survive remounts, clear after successful send, and isolate rooms and accounts', async () => {
  const f = fixture(), { c, take } = controller(), api = f.load('rooms/rooms.ts'), { useRoomSend } = f.load('rooms/danmaku-view.tsx');
  const owner = f.mount(api.useRoomDrafts); let drafts = owner.render('self');
  const room = { key: 'room-a', slowUntil: 0 }, input = { current: { focus() {} } };
  const field = () => f.mount(props => useRoomSend(c, props.room, props.drafts, input));
  let box = field(); box.render({ room, drafts }).setText('keep me'); box.unmount();
  assert.equal(owner.render('self'), drafts);
  box = field(); let send = box.render({ room, drafts }); assert.equal(send.text, 'keep me');
  void send.send(); take('room-send').resolve(undefined); await drain();
  assert.equal(box.render({ room, drafts }).text, 'keep me', 'an unconfirmed send keeps the draft');
  void box.render({ room, drafts }).send(); box.unmount();
  box = field(); assert.equal(box.render({ room, drafts }).ready, false, 'pending send survives remount');
  take('room-send').resolve({ id: 'sent' }); await drain(); assert.equal(box.render({ room, drafts }).text, '');
  box.render({ room, drafts }).setText('private');
  const other = field(); assert.equal(other.render({ room: { ...room, key: 'room-b' }, drafts }).text, ''); other.unmount();
  drafts = owner.render(''); assert.equal(drafts.values.size, 0);
  drafts = owner.render('self'); assert.equal(drafts.values.size, 0);
  assert.equal(f.mount(api.useRoomDrafts).render('self').values.size, 0);
  box.unmount(); owner.unmount();
});

test('invitation openings reset picks and send requires a current eligible option in the handler and button', async () => {
  const f = fixture(), { c, rooms, calls, take } = controller(), { InviteSheet, InviteChoices } = f.load('rooms/danmaku-view.tsx');
  rooms.people = { people: [{ id: 'friend', nickname: 'Friend' }] };
  c.teams = [{ id: 'team', joined: true, owner: 'self', name: 'Squad', memberIds: ['self'] }];
  f.social.invite = 'friend'; const sheet = f.mount(InviteSheet); assert.equal(sheet.render({ c }).type, InviteChoices);
  let choices = f.mount(InviteChoices); choices.render({ c, id: 'friend' });
  take('invite-options').resolve({ accepts: true, teams: [{ teamId: 'team', state: 'can' }] }); await drain();
  let tree = choices.render({ c, id: 'friend' }); find(tree, 'button').props.onClick();
  tree = choices.render({ c, id: 'friend' }); const send = button(tree, 'extension.invite.send'); assert.equal(send.props.disabled, false);
  c.teams = [{ ...c.teams[0], memberIds: Array.from({ length: 30 }, (_, i) => String(i)) }];
  tree = choices.render({ c, id: 'friend' }); assert.equal(button(tree, 'extension.invite.send').props.disabled, true);
  send.props.onClick(); assert.equal(calls.some(call => call[0] === 'invite-send'), false, 'retained handler also rejects invalid selection');
  take('invite-options').reject(new Error('offline')); await drain(); tree = choices.render({ c, id: 'friend' }); assert.ok(find(tree, 'InlineFeedback'));
  f.social.invite = undefined; assert.equal(sheet.render({ c }).props.id, undefined);
  assert.equal(choices.render({ c, id: undefined }).props.open, false);
  f.social.invite = 'friend'; tree = choices.render({ c, id: 'friend' }); assert.equal(button(tree, 'extension.invite.send').props.disabled, true);
  take('invite-options').resolve({ accepts: true, teams: [{ teamId: 'team', state: 'full' }] }); await drain(); tree = choices.render({ c, id: 'friend' }); assert.equal(button(tree, 'extension.invite.send').props.disabled, true);
  choices.unmount(); sheet.unmount();
});

test('a public-room teammate opens the room card with invitation, block and report actions', () => {
  const f = fixture(), { c, rooms } = controller(), api = f.load('rooms/danmaku-view.tsx');
  const person = { id: 'friend', name: 'Friend', mate: true }; c.people = [person]; c.teams = [{ joined: true, memberIds: ['friend'] }];
  rooms.people = { people: [{ id: 'friend', nickname: 'Friend' }] };
  api.showPerson(c, person, 'message'); assert.equal(f.social.roomPerson, 'friend');
  const tree = f.mount(api.RoomPersonSheet).render({ c });
  for (const key of ['extension.invite.action', 'extension.room.block', 'extension.copy.report']) assert.ok(button(tree, key));
});


test('unknown viewer counts stay absent until a verified room, summary or hot row exists', () => {
  const f = fixture(), { c, rooms } = controller(), { roomCount } = f.load('rooms/rooms.ts');
  assert.equal(roomCount(c, 'room'), undefined);
  rooms.current = { key: 'room', count: 0, loading: true };
  assert.equal(roomCount(c, 'room'), undefined);
  rooms.hot = { rows: [{ key: 'room', count: 7, faces: [] }], loaded: true };
  assert.equal(roomCount(c, 'room'), 7);
  rooms.summaries.room = { count: 4 }; assert.equal(roomCount(c, 'room'), 4);
  rooms.current.loading = false; assert.equal(roomCount(c, 'room'), 0);
});

test('the danmaku bar shows only the tab\'s token, hides counts while the service is away, and opens that token\'s sheet', () => {
  const f = fixture(), { c, rooms } = controller(), { DanmakuBar } = f.load('rooms/composer-danmaku.tsx'), host = f.mount(DanmakuBar);
  const bar = () => nodes(host.render({ c }), node => node.props?.['data-danmaku-bar'])[0];
  assert.equal(bar(), undefined, 'a tab on no token has no bar');
  c.live.page = { asset: 'Ethereum:token' };
  rooms.summaries['token:Ethereum:token'] = { count: 23, faces: [] };
  assert.ok(bar(), 'the tab\'s token has its bar');
  assert.ok(nodes(bar(), node => node.props?.text === 'extension.room.watching').length, 'a known count shows');
  f.stubs.pageIssue = () => ({ kind: 'service' });
  assert.equal(nodes(bar(), node => node.props?.text === 'extension.room.watching').length, 0, 'no count while the service is away');
  f.stubs.pageIssue = () => undefined;
  // The second line: who can see it until the token's danmaku are loaded, then the newest line, which a newer one replaces at once.
  const line = () => find(bar(), 'Roll').props.k;
  assert.equal(line(), 'public', 'no lines loaded: the public sentence');
  const said = (id, extra = {}) => ({ id, key: 'token:Ethereum:token', author: { id: `p-${id}`, nickname: id }, text: id, createdAt: 1, folded: false, reported: false, ...extra });
  rooms.current = { key: 'token:Ethereum:token', loading: false, messages: [said('a'), said('b')] };
  assert.equal(line(), 'b', 'the newest line shows first');
  rooms.current.messages = [said('a'), said('b'), said('c', { folded: true })];
  assert.equal(line(), 'b', 'a folded line is never shown on the bar');
  rooms.current.messages = [said('a'), said('b'), said('d')];
  assert.equal(line(), 'd', 'a new line takes the bar at once');
  rooms.current = { ...rooms.current, loading: true };
  assert.equal(line(), 'public', 'while the token\'s danmaku load, the public sentence again');
  bar().props.onClick();
  assert.equal(f.social.danmaku, 'token:Ethereum:token', 'pressing it opens this token\'s sheet');
  c.siteInteraction = { '*': { on: true, danmaku: false } };
  assert.equal(bar(), undefined, 'danmaku off: no bar');
});

test('the danmaku sheet keeps its token, steps aside for screens opened from it, and lets go only a pin it took', () => {
  const f = fixture(), { c, rooms, calls } = controller(), api = f.load('rooms/danmaku-sheet.tsx'), key = 'token:Ethereum:token';
  const sheet = f.mount(api.DanmakuSheet), view = () => find(sheet.render({ c }), 'Sheet');
  api.openDanmakuSheet(c, key);
  assert.equal(view().props.open, true);
  c.live.page = { asset: 'Ethereum:other' };
  assert.equal(nodes(view(), node => node.props?.roomKey === key).length, 1, 'switching tabs keeps the token it opened on');
  view().props.onOpenChange(false);
  assert.equal(f.social.danmaku, undefined);
  assert.equal(calls.some(call => call[0] === 'room-close'), false, 'the tab\'s own lease is not touched');
  api.openDanmakuSheet(c, key); rooms.pinned = key;
  view().props.onOpenChange(false);
  assert.ok(calls.some(call => call[0] === 'room-close'), 'a pin the sheet took is let go on close');
  api.openDanmakuSheet(c, key); c.screen = 'room-people';
  assert.equal(view().props.open, false, 'Watching hides it');
  assert.equal(f.social.danmaku, key, 'and keeps it');
  c.screen = 'chat';
  assert.equal(view().props.open, true, 'back from Watching it shows again');
  c.screen = 'asset'; view();
  assert.equal(f.social.danmaku, undefined, 'any other screen ends it, so it never comes back on its own');
  c.screen = 'chat'; api.openDanmakuSheet(c, key); rooms.pinned = key; calls.length = 0;
  const body = nodes(view(), node => node.type?.name === 'SheetBody')[0];
  const details = button(body.type(body.props), 'extension.room.openDetails');
  details.props.onClick();
  assert.equal(f.social.danmaku, undefined);
  assert.deepEqual(calls.find(call => call[0] === 'asset'), ['asset', 'Ethereum:token'], 'Token details opens that token\'s Details');
  assert.equal(calls.some(call => call[0] === 'room-close'), false, 'and the pin carries over to Details');
  c.siteInteraction = { '*': { on: false, danmaku: true } }; c.screen = 'chat';
  api.openDanmakuSheet(c, key);
  assert.equal(f.social.danmaku, undefined, 'danmaku off: nothing opens');
  sheet.unmount();
});
