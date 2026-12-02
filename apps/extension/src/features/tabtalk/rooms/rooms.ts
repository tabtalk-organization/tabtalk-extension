import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { identifyPage,websiteIdentity } from '@tabtalk/shared/navigation';
import { roomKeyForAsset } from '@tabtalk/shared/contracts/rules';
import type { RoomKey,RoomPerson } from '../../../runtime/rooms/contract-types';
import type { PageStatus } from '../../../runtime/browser/page-protocol';
import { resolveTokenMetadata } from '../../../runtime/viewing/token-name';
import { pageLabel } from '../../../runtime/viewing/page-title';
import { iconDataUrl } from '../../../runtime/viewing/viewing';
import { pageView } from '../../../runtime/viewing/view-snapshot';
import { tokenPage } from '../../../runtime/viewing/page-resolver';
import { tokenNamed } from '../../../runtime/viewing/token-profiles';
import { tokenStats,tokenView } from '../assets/token-data';
import type { Person } from '../../../domain/account/model';
import type { Viewing } from '../../../domain/assets/model';
import { viewAsset } from '../../../domain/annotations/social';
import { danmakuOn } from '../../../domain/annotations/interaction';
import type { TabtalkController } from '../app/use-tabtalk';
import { errorMessage } from '@tabtalk/i18n';
import { defaultTokenSite, tokenSites } from '../../../runtime/rooms/token-sites';
import { siteLogo } from '../settings/site-catalog';
import { pageIssue } from '../feedback/page-issue';

/** danmaku is on (Settings › Page interaction and its danmaku card); it needs the live runtime. Off, every way into it goes. */
export function roomsOn(c: TabtalkController) { return Boolean(danmakuOn(c.siteInteraction)); }

/** The danmaku of a token the panel shows; pages that are not a confirmed token have none. */
export function roomKeyFor(view: Viewing | undefined): RoomKey | undefined {
  const asset = viewAsset(view);
  return asset ? roomKeyForAsset(asset) ?? undefined : undefined;
}

/** The active tab's token, as the panel names it. */
export function tabRoomKey(c: TabtalkController) {
  const asset = c.live.page?.asset;
  return asset ? roomKeyForAsset(asset) ?? undefined : undefined;
}

/** People in a token's danmaku right now, from the one record of its public numbers; undefined when unknown. */
export function roomCount(c: TabtalkController, key: RoomKey) { return tokenStats(c, key)?.count; }

/** The page the active tab shows as a Viewing: a token page parsed from its address, else the page itself. Draw it through `liveView`. */
export function tabView(page: PageStatus | undefined, asset?: string): Viewing | undefined {
  if (!page || asset && page.asset !== asset || !page.url || !page.host) return;
  const identity = identifyPage(page.url, [page.host]);
  // A pool or chainless contract page shows its token once the background reports it (`page.asset`).
  const lookup = identity?.kind === 'pool' || identity?.kind === 'address' ? identity : undefined;
  const source = identity?.kind === 'asset' ? identity : lookup && page.asset ? tokenPage(lookup, page.asset) : websiteIdentity(page.url, 'page');
  return source ? pageView(source, source.kind === 'asset' ? resolveTokenMetadata(source) : { name: pageLabel(page.title, page.host), logo: iconDataUrl(page.favicon) }, lookup && source.kind === 'asset' ? lookup.kind : undefined) : undefined;
}

/** A token by its room key, drawn from its one token record; a known view or the active tab supplies the page it opens. */
export function roomView(c: TabtalkController, key: RoomKey): Viewing {
  const asset = key.slice('token:'.length);
  const views = c.data.views.filter(view => viewAsset(view) === asset);
  const base = views.find(view => tokenNamed(view)) ?? (c.live.page?.asset === asset ? tabView(c.live.page, asset) : undefined) ?? views[0];
  return tokenView(c, asset, base);
}

/** Members of any of my teams, for the green ring. */
export function teammateIds(c: TabtalkController) {
  return new Set(c.teams.filter(team => team.joined).flatMap(team => team.memberIds).filter(id => id !== c.data.self));
}

/** Everyone the open danmaku can name: its faces, Watching, speakers, and the senders of its red packet. */
export function roomKnownPeople(c: TabtalkController): RoomPerson[] {
  const rooms = c.live.state.rooms, current = rooms.current, chain = c.live.state.chainRoom;
  return [...current?.faces ?? [], ...rooms.people?.people ?? [], ...current?.messages.map(message => message.author) ?? [], ...chain && chain.key === current?.key ? chain.people ?? [] : []];
}

/** A room person as the panel draws people: teammates keep their own profile, avatar and presence. */
export function roomPerson(c: TabtalkController, person: RoomPerson, fallback: string, mates = teammateIds(c)): Person & { mate: boolean } {
  const known = c.people.find(item => item.id === person.id);
  const mate = mates.has(person.id);
  if (known) return { ...known, walletAddress: known.walletAddress ?? person.wallet ?? undefined, mate };
  return { id: person.id, name: person.nickname || fallback, color: '#e5e6e9', avatar: c.live.state.rooms.avatars[person.id], walletAddress: person.wallet ?? undefined, mate };
}

/** The token danmaku follows, exactly as the runtime leases it: the active tab of the panel window the user last worked in, on an added site.
 *  Another window's panel gets none (`elsewhere`). */
export function followedTabRoomKey(c: TabtalkController) {
  const rooms = c.live.state.rooms;
  return rooms && !rooms.elsewhere ? rooms.tab : undefined;
}

/** Opens a token's danmaku — from the danmaku key, Hot, search, a card or the page: its Details, where the danmaku sits under the token. */
export function openRoom(c: TabtalkController, key: RoomKey) {
  if (!roomsOn(c)) return;
  const view = roomView(c, key);
  c.selectAsset(view.id, view);
}

/**
 * The live danmaku Details shows. The tab's own token is already leased (auto-follow); any other token is pinned while Details or a screen opened from
 * it is up, and let go on the way back (use-panel-navigation). Without the service it holds nothing that may be stale.
 */
export function useTokenRoom(c: TabtalkController, key: RoomKey) {
  const rooms = c.live.state.rooms, command = c.live.command;
  const followed = followedTabRoomKey(c) === key, pinned = rooms.pinned;
  const notice = useRef(c.setNotice);
  useEffect(() => { notice.current = c.setNotice; });
  useEffect(() => {
    if (!command) return;
    if (followed) { if (pinned) void command('room-close').catch(() => {}); return; }
    if (pinned === key) return;
    void command('room-open', { key }).catch(error => notice.current(errorMessage(error)));
  }, [command, key, followed, pinned]);
  const offline = Boolean(pageIssue(c, 'service'));
  return { offline, room: !offline && rooms.current?.key === key ? rooms.current : undefined };
}

/** Drafts belong to the mounted panel account, including visits to other screens. */
export function useRoomDrafts(account: string) {
  const create = () => ({ account, values: new Map<string, string>(), sending: new Set<string>(), listeners: new Set<() => void>() });
  const [drafts, setDrafts] = useState(create);
  useLayoutEffect(() => () => { drafts.values.clear(); drafts.sending.clear(); drafts.listeners.clear(); }, [drafts]);
  if (drafts.account !== account) { const next = create(); setDrafts(next); return next; }
  return drafts;
}

export function useRoomRead(c: TabtalkController, kind: 'summary' | 'people' | 'hot' | 'blocks' | 'invites', key?: string | null) {
  const command = c.live.command, account = c.data.self;
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ command: typeof command; account: string; kind: typeof kind; key: typeof key; revision: number; status: 'loading' | 'error' | 'success' }>();
  useEffect(() => {
    let current = true;
    const hot = kind === 'hot', watched = kind === 'summary' || kind === 'people', ignore = () => {};
    if (!command || watched && !key) return;
    const update = (status: 'loading' | 'error' | 'success') => { if (current) setResult({ command, account, kind, key, revision, status }); };
    const read = async () => {
      if (hot) await command('room-hot', { open: true });
      else if (watched) {
        await command('room-watch', { id: kind, view: key! });
        if (!current) return;
        await command(kind === 'summary' ? 'room-summary' : 'room-people', { key: key! });
      } else if (kind === 'blocks') await command('room-blocks');
      else await command('invite-list');
    };
    void read().then(() => update('success'), () => update('error'));
    return () => {
      current = false;
      if (hot) void command('room-hot', { open: false }).catch(ignore);
      else if (watched) void command('room-watch', { id: kind }).catch(ignore);
    };
  }, [command, account, kind, key, revision]);
  let status = result && result.command === command && result.account === account && result.kind === kind && result.key === key && result.revision === revision ? result.status : 'loading';
  // A hot subscription acknowledgement does not contain a verified ranking.
  if (kind === 'hot' && status === 'success' && !c.live.state.rooms.hot?.loaded) status = 'loading';
  if (!command) status = 'success';
  return { status, retry: () => setRevision(value => value + 1) };
}

/** The sites that can show this token, and the one a single click uses: last used → the danmaku's site → GMGN. */
export function tokenSiteChoice(c: TabtalkController, view: Viewing, participantSite?: string | null) {
  const token = view.kind === 'asset' && view.chain && view.address ? { chain: view.chain, address: view.address } : undefined;
  if (!token) return { sites: [], site: undefined };
  const withLogo = <Site extends { id: string }>(site: Site) => ({ ...site, logo: siteLogo(site.id) });
  const site = defaultTokenSite(token, c.live.state.preferences.rooms?.site, participantSite);
  return { sites: tokenSites(token).map(withLogo), site: site && withLogo(site) };
}

/** Opens the token on a site the usual way (beside the panel, reusing an open tab) and makes that site the default. */
export function openTokenSite(c: TabtalkController, site: { id: string; url: string }) {
  const live = c.live;
  void live.openPage(site.url).catch(error => c.setNotice(errorMessage(error)));
  if (live.state.preferences.rooms?.site !== site.id) void live.command('preferences', { accountId: c.data.self, rooms: { site: site.id } }).catch(() => {});
}
