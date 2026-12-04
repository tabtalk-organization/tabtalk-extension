'use client';
import { MINUTE_MS } from '@tabtalk/shared/units';
import { errorMessage } from '@tabtalk/i18n';
import { useLocale, useTranslations } from 'use-intl';
import { CountText } from '../ui/motion-details';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, Copy, Info, MessageSquarePlus, Star } from 'lucide-react';
import { FitAddress } from '@tabtalk/ui/address-copy';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@tabtalk/ui/menu';
import { Tooltip } from '@tabtalk/ui/tooltip';
import { VisuallyHidden } from '@tabtalk/ui/visually-hidden';
import { personFor } from '../../../domain/account/model';
import { relatedMessages, viewingKey, type Viewing } from '../../../domain/assets/model';
import { firstSharer, viewAsset } from '../../../domain/annotations/social';
import { isFavoritePage, toggleFavoritePage } from '../favorites/favorites';
import { Action, PersonAvatar, Token } from '../ui/primitives';
import { SiteLogo } from './site-logo';
import { siteAt, type Site } from '../settings/site-catalog';
import { TokenDanmaku } from '../rooms/token-danmaku';
import { ChainPicker, tabChainChoices } from './chain-picker';
import { openRoom, openTokenSite, roomKeyFor, roomView, roomsOn, tabRoomKey, tokenSiteChoice } from '../rooms/rooms';
import { roomKeyForAsset } from '@tabtalk/shared/contracts/rules';
import { samePage } from '../../../domain/annotations/interaction';
import type { TabtalkController } from '../app/use-tabtalk';
import s from './asset-discussion.module.css';
import { TokenName } from './token-name';
import { liveView } from './token-data';

/** "3 days ago" style distance used by the discussion and the reminder cards. */
export function relativeTime(at: number, locale: string, now = Date.now()) {
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const minutes = Math.round((at - now) / MINUTE_MS);
  if (Math.abs(minutes) < 60) return format.format(Math.min(0, minutes), 'minute');
  const hours = Math.round(minutes / 60);
  return Math.abs(hours) < 24 ? format.format(hours, 'hour') : format.format(Math.round(hours / 24), 'day');
}

/** Rows of each In the squad group shown before "All N". */
const GROUP_ROWS = 2;

/** The page a Details is about: a token known only from the service opens on the site most people use for it. */
function detailView(c: TabtalkController, asset: Viewing) {
  const roomKey = roomsOn(c) ? roomKeyFor(asset) : undefined;
  const rooms = c.live.state.rooms;
  // The site most participants use is the room's public vote, not part of the display record.
  const participantSite = roomKey ? (rooms?.current?.key === roomKey ? rooms.current : rooms?.summaries[roomKey])?.site : undefined;
  const known = asset.kind === 'asset' ? [...new Map(c.data.views.filter(v => viewingKey(v) === viewingKey(asset) && v.url).map(v => [v.url, v])).values()] : asset.url ? [asset] : [];
  const profiled = roomKey && !known.length ? roomView(c, roomKey) : undefined;
  return { roomKey, participantSite, sources: profiled?.url ? [profiled] : known, view: liveView(c, profiled ?? asset) };
}

/** Details's title bar: what the name and icon do not prove, and Favorites. */
export function AssetHeaderActions({ c, asset }: { c: TabtalkController; asset: Viewing }) {
  const t = useTranslations();
  const { view } = detailView(c, asset);
  const favorite = isFavoritePage(c, view.url);
  return <span className={s.headerActions}>
    {view.kind === 'asset' && <Tooltip content={t('extension.copy.assetDisclaimer')}><Action label={t('extension.copy.assetDisclaimerLabel')}><Info /></Action></Tooltip>}
    <Action label={favorite ? t('extension.web.saved') : t('extension.web.save')} aria-pressed={favorite} className={favorite ? s.starOn : undefined} onClick={() => toggleFavoritePage(c, view)}><Star /></Action>
  </span>;
}

/**
 * Details: identity on one line, one row of equal actions, then a rule — above it what you can do, below it what people say: the current
 * team's Chat, then for a token its public danmaku, which fills the rest of the page.
 */
export function AssetDiscussion({ c, asset, onJump }: { c: TabtalkController; asset: Viewing; onJump: (id: string) => void }) {
  const t = useTranslations();
  const key = viewAsset(asset);
  const live = c.live, page = live.page;
  const { roomKey, participantSite, sources, view } = detailView(c, asset);
  const current = Boolean(page?.url && (samePage(page.url, asset.url) || key && page.asset === key));
  const site = siteAt(c, view.url, view.kind === 'website' ? view.logo : undefined);
  const [sharing, setSharing] = useState(false);
  const latest = useRef(c);
  useEffect(() => { latest.current = c; }, [c]);
  const open = (target: Viewing) => { void live.openPage(target.url).catch(error => c.setNotice(errorMessage(error))); };
  const address = view.address;
  async function share() {
    if (!c.canWrite || sharing) return;
    if (view.kind === 'asset') { c.attach({ kind: 'asset', assetId: view.id, view }); return; }
    const account = c.data.self, team = c.current;
    setSharing(true);
    try {
      const result = await live.command('link-card', { url: view.url });
      if (latest.current.data.self === account && result.attachment) latest.current.attach(result.attachment, team);
    } catch (error) { c.setNotice(errorMessage(error)); }
    finally { setSharing(false); }
  }
  // Tokens list every site that can show them, default first; other pages keep the sources seen for them.
  const choice = tokenSiteChoice(c, view, participantSite);
  const here = (url: string) => Boolean(current && samePage(url, page?.url));
  const targets: OpenTarget[] = choice.site
    ? [choice.site, ...choice.sites.filter(site => site.id !== choice.site!.id)].filter(site => !here(site.url)).map(site => ({ key: site.id, name: site.name, site, go: () => openTokenSite(c, site) }))
    : choice.sites.length ? [] : sources.filter(source => !here(source.url)).map(source => { const site = siteAt(c, source.url, source.kind === 'website' ? source.logo : undefined); return { key: source.url, name: site?.name ?? source.source, site, go: () => open(source) }; });
  const acts = Boolean(c.canWrite || targets.length);
  // The tab's address can name the token on several chains: Switch chain beside the chain, and Details follows the pick.
  const tabAsset = roomKey && tabRoomKey(c) === roomKey ? roomKey.slice('token:'.length) : undefined;
  const chains = tabAsset ? tabChainChoices(c, tabAsset) : [];
  return <div className={s.detail} data-danmaku={roomKey ? '' : undefined}>
    <header className={s.identity}>
      {view.kind === 'asset' ? <Token view={view} size="lg" /> : <span className={s.pageLogo}><SiteLogo site={site} /></span>}
      <div className={s.names}>
        <h2><TokenName c={c} view={view} /></h2>
        <div className={s.meta}>{view.kind === 'asset'
          ? <>{view.chain && <span>{view.chain}</span>}{chains.length > 1 && <ChainPicker c={c} assets={chains} current={tabAsset!} onPick={pick => { void live.command('page-chain', { asset: pick }).then(() => { const next = roomKeyForAsset(pick); if (next) openRoom(c, next); }, () => {}); }} />}{view.chain && address && <span aria-hidden="true">·</span>}{address && <Tooltip content={t('extension.copy.copyContractAddress')}><button type="button" className={s.address} onClick={() => void c.copy(address)}><VisuallyHidden>{t('extension.copy.copyContractAddress')}</VisuallyHidden><span aria-hidden="true" style={{ display: 'contents' }}><FitAddress address={address} /></span><Copy size={12} aria-hidden="true" /></button></Tooltip>}</>
          : <span>{site?.name ?? view.source}</span>}</div>
      </div>
    </header>
    {acts && <div className={s.actions}>
      {c.canWrite && <button type="button" className={s.action} disabled={sharing} onClick={() => void share()}><MessageSquarePlus size={16} /><span>{t('extension.current.share')}</span></button>}
      <OpenAction targets={targets} />
    </div>}
    {c.team.joined && <TeamRecords c={c} asset={view} onJump={onJump} />}
    {roomKey && <TokenDanmaku key={roomKey} c={c} roomKey={roomKey} />}
  </div>;
}

type OpenTarget = { key: string; name: string; site?: Site; go: () => void };

/** Open: one site opens at once; several share one menu, so the row never grows or wraps. */
function OpenAction({ targets }: { targets: OpenTarget[] }) {
  const t = useTranslations();
  const only = targets.length === 1 ? targets[0] : undefined;
  if (only) return <button type="button" className={s.action} aria-label={t('extension.dynamic.openSource', { name: only.name })} onClick={only.go}><SiteLogo site={only.site} size="xs" /><span>{t('extension.top.open')}</span></button>;
  if (!targets.length) return null;
  return <Menu boundarySelector="[data-tabtalk-app]" align="end">
    <MenuTrigger asChild><button type="button" className={s.action}><span className={s.logos} aria-hidden="true">{targets.slice(0, 3).map(target => <SiteLogo key={target.key} site={target.site} size="xs" />)}</span><span>{t('extension.top.open')}</span><ChevronDown size={12} aria-hidden="true" /></button></MenuTrigger>
    <MenuContent aria-label={t('extension.top.open')}>
      {targets.map(target => <MenuItem key={target.key} icon={<SiteLogo site={target.site} size="xs" />} onClick={target.go}>{target.name}</MenuItem>)}
    </MenuContent>
  </Menu>;
}

/** Chat about this page, two rows until "All N"; a group with nothing in it is not shown. */
function RecordGroup({ title, rows }: { title: string; rows: ReactNode[] }) {
  const t = useTranslations();
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  return <div className={s.group}>
    <h4>{title}{rows.length > GROUP_ROWS && <button type="button" aria-expanded={all} onClick={() => setAll(value => !value)}>{all ? t('extension.discussion.fewer') : <CountText text={t('extension.discussion.all', { count: rows.length })} value={rows.length} />}</button>}</h4>
    <div className={s.records}>{all ? rows : rows.slice(0, GROUP_ROWS)}</div>
  </div>;
}

/** The current team: its name beside who shared first, and what was said. */
function TeamRecords({ c, asset, onJump }: { c: TabtalkController; asset: Viewing; onJump: (id: string) => void }) {
  const t = useTranslations();
  const locale = useLocale();
  const key = viewAsset(asset);
  const first = key ? firstSharer(c.currentMessages, key) : undefined;
  const said = key ? [...relatedMessages(c.currentMessages, asset.id, c.data.views)].reverse().filter(message => message.id !== first?.id) : [];
  const name = (id: string) => id === c.data.self ? t('extension.page.you') : personFor(c.people, id, t('common.member')).name;
  const row = (id: string, author: string, text: string, at: number, onClick: () => void) => <button key={id} type="button" className={s.recordRow} onClick={onClick}><PersonAvatar person={personFor(c.people, author, t('common.member'))} size="xs" /><span><b>{name(author)}</b>{text}</span><time>{relativeTime(at, locale, c.now)}</time></button>;
  return <section className={s.team} aria-label={t('extension.discussion.team')}>
    <h3 className={s.teamHead}><span>{c.team.name}</span>
      {first ? <span className={s.first}><PersonAvatar person={personFor(c.people, first.author, t('common.member'))} size="xs" /><span>{t.rich('extension.discussion.firstShared', { name: name(first.author), b: chunks => <b>{chunks}</b> })} · {relativeTime(first.timestamp ?? c.now, locale, c.now)}</span></span>
        : !said.length && <span className={s.first}><span>{t('extension.discussion.noDiscussion')}</span></span>}
    </h3>
    <RecordGroup title={t('extension.discussion.chat')} rows={said.map(message => row(message.id, message.author, message.text || t('extension.copy.tokenQuote'), message.timestamp ?? c.now, () => onJump(message.id)))} />
  </section>;
}
