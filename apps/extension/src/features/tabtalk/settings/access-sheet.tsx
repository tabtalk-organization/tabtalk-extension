'use client';
import { InlineFeedback } from '@tabtalk/ui/inline-feedback';
import { Button, IconButton } from '@tabtalk/ui/button';
import { message as uiMessage } from '@tabtalk/i18n';
import { useTranslations } from 'use-intl';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronRight, Globe2, KeyRound, Layers, Plus, Scissors, Search, X } from 'lucide-react';
import { Switch } from '@tabtalk/ui/switch';
import { Input } from '@tabtalk/ui/field';
import { siteRunning, turnSite } from './sites';
import { SiteFeatureTiles } from './site-feature-tiles';
import { requestAllSites, requestSitesAccess } from '../../../runtime/browser/permissions';
import { normalizeSiteHost } from '../../../domain/assets/site-host';
import { CountText } from '../ui/motion-details';
import { siteRequestId } from './access';
import { askSiteAccess, pageSite, pageUnusable, useAsking } from '../viewing/page-key';
import { ChromeMark, DanmakuIcon } from '../ui/icons';
import { captureSocialUi, useSocialUi } from '../annotations/social-state';
import { Sheet } from '@tabtalk/ui/sheet';
import { SiteFace, SiteLogo } from '../assets/site-logo';
import { siteCategories, siteCategory, siteOf, siteTags, type Site, type SiteCategory } from './site-catalog';
import { siteAllowed, useGrants } from './use-grants';
import type { TabtalkController } from '../app/use-tabtalk';
import s from './access-sheet.module.css';
import frame from '../ui/sheet-frame.module.css';
import { openRoom, roomView, roomsOn, tabRoomKey } from '../rooms/rooms';
import { Faces } from '../rooms/danmaku-view';
import { tokenStats } from '../assets/token-data';
import { Token } from '../ui/primitives';
import { TokenName } from '../assets/token-name';

/** The host a search reads as an address, if it is one: a pasted link counts by its host. */
function typedHost(query: string) {
  const value = query.trim().toLowerCase();
  if (!value.includes('.')) return;
  try {
    return normalizeSiteHost(/^https?:\/\//.test(value) ? new URL(value).hostname : value.replace(/\/.*$/, ''));
  } catch { return; }
}

/** One fact row of a sheet: an icon, then the label above its answer (or the answer alone). */
function Fact({ icon, label, children }: { icon: ReactNode; label?: string; children: ReactNode }) {
  return <div>{icon}{label && <dt>{label}</dt>}<dd>{children}</dd></div>;
}
function Group({ title, children }: { title: string; children: ReactNode }) {
  return <section className={s.group}><h3 className={s.groupHead}>{title}</h3><dl className={s.facts}>{children}</dl></section>;
}

/**
 * Add sites: search, categories, then one list — the sites that recognize token pages under their own heading with Select all for them,
 * then the others — and one Add for every selected site, a single Chrome prompt. Sites Chrome already allows read Added and cannot be
 * picked. At the foot, for whoever would rather not pick, Allow all sites opens its own sheet.
 */
export function SitePicker({ c }: { c: TabtalkController }) {
  const request = useSocialUi().site;
  const session = captureSocialUi();
  const close = () => { if (session.snapshot()?.site === request) session.set({ site: undefined }); };
  return <Sheet open={Boolean(request)} onOpenChange={open => { if (!open) close(); }} boundarySelector="[data-tabtalk-app]" aria-labelledby="site-picker-title" className={`${frame.sheet} ${s.picker}`}>
    {request && <Picker key={siteRequestId(request)} c={c} request={request} onClose={close} />}
  </Sheet>;
}

type Request = NonNullable<ReturnType<typeof useSocialUi>['site']>;
type Filter = SiteCategory | 'all';

function Picker({ c, request, onClose }: { c: TabtalkController; request: Request; onClose: () => void }) {
  const t = useTranslations();
  const grants = useGrants(c);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<string[]>(() => request.select ?? []);
  // Hosts typed into the search join the grid as their own tiles for as long as the sheet is open.
  const [typed, setTyped] = useState<string[]>(() => (request.select ?? []).filter(host => !c.sites.some(site => site.domain === host)));
  const [busy, setBusy] = useState(false);
  const [session] = useState(captureSocialUi);
  const active = useRef(false);
  const accountId = c.data.self, teamId = c.current, tabId = c.live.page?.tabId, url = c.live.page?.url;
  const [context] = useState({ accountId, teamId, tabId, url });
  useLayoutEffect(() => {
    active.current = context.accountId === accountId && context.teamId === teamId && context.tabId === tabId && context.url === url;
    if (!active.current && session.snapshot()?.site === request) session.set({ site: undefined });
    return () => { active.current = false; };
  }, [request, session, context, accountId, teamId, tabId, url]);
  const current = () => active.current && session.current() && session.snapshot()?.site === request && c.ownsAccess()
    && (!request.accountId || request.accountId === c.data.self) && (!request.teamId || request.teamId === c.current)
    && (request.tabId === undefined || request.tabId === c.live.page?.tabId);

  const all: Site[] = [...c.sites, ...typed.filter(host => !c.sites.some(site => site.domain === host)).map(host => siteOf(c, host))];
  const on = (host: string) => siteAllowed(c, grants, host);
  const q = query.trim().toLowerCase();
  const host = typedHost(query);
  // Sites that recognize token pages lead every view, keeping their catalog order; the rest follow in theirs.
  const shown = (q ? all.filter(site => `${site.name} ${site.domain}`.toLowerCase().includes(q) || site.domain === host)
    : filter === 'all' ? all : all.filter(site => siteCategory(site.domain) === filter))
    .map(site => ({ site, token: siteTags(site.domain).token })).sort((a, b) => Number(b.token) - Number(a.token));
  const custom = host && !all.some(site => site.domain === host) ? host : undefined;
  const tokens = shown.filter(({ token }) => token), others = shown.filter(({ token }) => !token);
  const open = tokens.filter(({ site }) => !on(site.domain)).map(({ site }) => site.domain);
  const every = open.length > 0 && open.every(domain => selected.includes(domain));
  const filters = (['all', ...siteCategories] as const).filter(id => id === 'all' || all.some(site => siteCategory(site.domain) === id));

  const toggle = (domain: string) => setSelected(list => list.includes(domain) ? list.filter(item => item !== domain) : [...list, domain]);
  function addTyped(domain: string) {
    if (!c.sites.some(site => site.domain === domain)) setTyped(list => list.includes(domain) ? list : [...list, domain]);
    if (!on(domain)) setSelected(list => list.includes(domain) ? list : [...list, domain]);
    setQuery('');
  }
  function selectShown() {
    setSelected(list => every ? list.filter(domain => !open.includes(domain)) : [...new Set([...list, ...open])]);
  }
  function add() {
    if (busy || !selected.length || !current()) return;
    const hosts = selected.filter(domain => !on(domain));
    if (!hosts.length) { onClose(); return; }
    setBusy(true);
    // Chrome's prompt must open synchronously from this click; a refusal keeps the sheet and its selection.
    const asking = requestSitesAccess(hosts);
    void asking.then(added => {
      if (!current()) return;
      if (!added) { c.setNotice(uiMessage('extension.sites.denied')); return; }
      c.setNotice(hosts.length === 1 ? uiMessage('extension.sites.added', { name: all.find(site => site.domain === hosts[0])?.name ?? hosts[0]! }) : uiMessage('extension.sites.addedMany', { count: hosts.length }));
      onClose();
      request.then?.();
    }, () => { if (current()) c.setNotice(uiMessage('extension.sites.denied')); }).finally(() => { if (current()) setBusy(false); });
  }
  function allowAll() {
    if (session.snapshot()?.site === request) session.set({ site: undefined, allSites: true });
  }
  const row = (site: Site) => {
    const done = on(site.domain), picked = !done && selected.includes(site.domain);
    return <button key={site.domain} type="button" className={s.pick} disabled={done} data-done={done || undefined} aria-pressed={done ? undefined : picked} onClick={() => toggle(site.domain)}>
      <SiteLogo site={site} />
      <span className={s.pickText}><span className={s.pickName}>{site.name}</span>{site.name !== site.domain && <span className={s.pickHost}>{site.domain}</span>}</span>
      {done ? <span className={s.added}>{t('extension.sites.addedState')}</span> : <span className={s.box} aria-hidden="true">{picked && <Check size={12} strokeWidth={3} />}</span>}
    </button>;
  };
  const one = selected.length === 1 ? all.find(site => site.domain === selected[0]) : undefined;

  return <>
    {grants.error && <InlineFeedback tone="error" action={{ label: t('common.retry'), onClick: grants.retry }}>{t('common.error')}</InlineFeedback>}
    <div className={s.top}>
    <header className={frame.head}>
      <h2 id="site-picker-title" className={frame.title}>{t('extension.sites.add')}</h2>
      <IconButton size="sm" variant="quiet" className={frame.close} label={t('common.close')} onClick={onClose}><X size={16} /></IconButton>
    </header>
    <div className={s.searchRow}>
      <Input type="search" enterKeyHint="done" aria-label={t('extension.sites.search')} leadingIcon={<Search size={16} />} placeholder={t('extension.sites.search')} value={query}
        onChange={event => setQuery(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing && host) { event.preventDefault(); addTyped(host); } }} />
    </div>
    {!q && <div className={s.chips} role="radiogroup" aria-label={t('extension.web.category')}>
      {filters.map(id => <button key={id} type="button" role="radio" aria-checked={filter === id} onClick={() => setFilter(id)}>{t(`extension.web.category_${id}`)}</button>)}
    </div>}
    </div>
    <div className={s.list}>
      {custom && <div className={s.listCard}><button type="button" className={s.pick} data-custom onClick={() => addTyped(custom)}>
        <span className={s.customMark} aria-hidden="true"><Plus size={16} /></span>
        <span className={s.pickText}><span className={s.pickName}>{t('extension.sites.addCustom', { host: custom })}</span></span>
      </button></div>}
      {tokens.length > 0 && <section className={s.section} aria-label={t('extension.sites.tokenSection')}>
        <div className={s.sectionHead}><span>{t('extension.sites.tokenSection')}</span>
          <button type="button" className={s.selectAll} disabled={!open.length} onClick={selectShown}>{t(every ? 'extension.sites.clearAll' : 'extension.sites.selectAll')}</button></div>
        <div className={s.listCard}>{tokens.map(({ site }) => row(site))}</div>
      </section>}
      {others.length > 0 && <section className={s.section} aria-label={t('extension.sites.otherSection')}>
        {tokens.length > 0 && <div className={s.sectionHead}><span>{t('extension.sites.otherSection')}</span></div>}
        <div className={s.listCard}>{others.map(({ site }) => row(site))}</div>
      </section>}
      {q && !shown.length && !custom && <p className={s.empty}>{t('extension.web.noMatch')}</p>}
      {!grants.broad && <p className={s.allowAll}><Globe2 size={15} aria-hidden="true" />{t('extension.sites.allowAllLead')}<button type="button" aria-haspopup="dialog" onClick={allowAll}>{t('extension.sites.allowAll')}</button></p>}
    </div>
    <footer className={s.foot}>
      <Button variant="solid" size="lg" className={s.primary} disabled={!selected.length || busy} aria-busy={busy || undefined} onClick={add}>
        {!selected.length ? t('extension.sites.choose') : one ? t('extension.sites.addOne', { name: one.name }) : <CountText text={t('extension.sites.addMany', { count: selected.length })} value={selected.length} />}
      </Button>
    </footer>
  </>;
}

/**
 * The Page interaction sheet, from the left half of the header capsule: the tab's site, Chrome's permission for it, then Page interaction with the
 * site's danmaku, signal and Shared drawings. Switching Page interaction on asks Chrome in the same click when the site is not allowed yet; off keeps Chrome's grant.
 */
export function GrantSheet({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const open = Boolean(useSocialUi().grant);
  const session = captureSocialUi();
  const snapshot = session.snapshot();
  const close = () => { if (session.snapshot() === snapshot) session.set({ grant: undefined }); };
  const unusable = pageUnusable(c);
  const host = unusable ? undefined : c.pageHost;
  const site = host ? pageSite(c) : undefined;
  return <Sheet open={open} onOpenChange={open => { if (!open) close(); }} boundarySelector="[data-tabtalk-app]" aria-labelledby="grant-sheet-title" className={frame.sheet}>
    {open && <div key={host ?? ''} className={s.swap}>
      <header className={frame.head}>
        <SiteFace site={site} className={s.headLogo} />
        <h2 id="grant-sheet-title" className={frame.title}>{site?.name ?? t('extension.web.thisPage')}{host && site?.name !== host && <small>{host}</small>}</h2>
        <IconButton size="sm" variant="quiet" className={frame.close} label={t('common.close')} onClick={close}><X size={16} /></IconButton>
      </header>
      {host ? <SiteControls c={c} host={host}><PageToken c={c} onOpen={close} /></SiteControls> : <p className={s.note}>{t(unusable ? 'extension.web.pageUnusable' : 'extension.web.siteLoading')}</p>}
    </div>}
  </Sheet>;
}

/**
 * Page interaction for one site: first a quiet line with Chrome's permission in Chrome's own words (Allowed / Not allowed, never a switch), then
 * one card with the Page interaction switch and the site's danmaku, signal and Shared drawings tiles, shown even while it is off.
 */
export function SiteControls({ c, host, children }: { c: TabtalkController; host: string; children?: ReactNode }) {
  const t = useTranslations();
  const grants = useGrants(c);
  const waiting = useAsking();
  const allowed = siteAllowed(c, grants, host);
  const on = allowed && siteRunning(c, host);
  const busy = waiting === host;
  const session = captureSocialUi();
  function turn(next: boolean) {
    if (!next || allowed) { void turnSite(c, host, next); return; }
    const denied = () => { if (session.current()) c.setNotice(uiMessage('extension.sites.denied')); };
    // Chrome's prompt must open synchronously from this click.
    const asking = askSiteAccess(host);
    void asking.then(granted => { if (!session.current()) return; if (granted) void turnSite(c, host, true); else denied(); }, denied);
  }
  const label = t('extension.settings.interaction');
  return <>
    <div className={s.siteAccess}>
      <ChromeMark size={14} />
      <span>{t('extension.access.sites')}</span>
      <b data-on={allowed || undefined}>{t(allowed ? 'extension.privacy.allowed' : 'extension.privacy.notAllowed')}</b>
    </div>
    {children}
    <section className={s.siteCard}>
      <div className={s.siteMaster}>
        <Layers size={16} />
        <span>{label}</span>
        <Switch hideLabel label={label} checked={on} disabled={busy} onChange={event => turn(event.currentTarget.checked)} />
      </div>
      <SiteFeatureTiles c={c} host={host} live={on} />
    </section>
  </>;
}

/**
 * Allow all sites, from the foot of Add sites: what every site gains and Chrome's own words, then Allow — Chrome asks in the same click.
 * The sites added one by one stay granted underneath.
 */
export function AllSitesSheet({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const open = Boolean(useSocialUi().allSites);
  const session = captureSocialUi();
  const opening = useRef<object | undefined>(undefined);
  useLayoutEffect(() => () => { opening.current = undefined; }, []);
  const snapshot = session.snapshot();
  const close = () => { if (session.snapshot() === snapshot) session.set({ allSites: undefined }); };
  function allow() {
    // Chrome's prompt must open synchronously from this click.
    close();
    const id = {}; opening.current = id;
    const completion = session.snapshot();
    const current = () => session.current() && c.ownsAccess() && opening.current === id && session.snapshot() === completion;
    void requestAllSites().then(allowed => { if (current()) { c.setNotice(uiMessage(allowed ? 'extension.sites.allowedAll' : 'extension.sites.denied')); } }, () => { if (current()) { c.setNotice(uiMessage('extension.sites.denied')); } });
  }
  return <Sheet open={open} onOpenChange={open => { if (!open) close(); }} boundarySelector="[data-tabtalk-app]" aria-labelledby="all-sites-title" className={frame.sheet}>
    {open && <>
      <header className={frame.head}>
        <span className={s.target} aria-hidden="true"><Globe2 size={16} /></span>
        <h2 id="all-sites-title" className={frame.title}>{t('extension.sites.allSites')}</h2>
        <IconButton size="sm" variant="quiet" className={frame.close} label={t('common.close')} onClick={close}><X size={16} /></IconButton>
      </header>
      <Group title={t('extension.sites.allowAllAnywhere')}>
        <Fact icon={<Layers size={16} />}>{t('extension.settings.interaction')}</Fact>
        <Fact icon={<DanmakuIcon size={16} />}>{t('extension.room.pageDanmaku')}</Fact>
        <Fact icon={<Scissors size={16} />}>{t('extension.sites.allowAllShot')}</Fact>
      </Group>
      <Group title={t('extension.access.chrome')}>
        <Fact icon={<KeyRound size={16} />}>{t('extension.sites.allowAllAccess')}</Fact>
      </Group>
      <div className={s.actions}>
        <Button size="lg" className={s.soft} onClick={close}>{t('common.cancel')}</Button>
        <Button variant="solid" size="lg" className={s.primary} onClick={allow}>{t('extension.grant.allow')}</Button>
      </div>
    </>}
  </Sheet>;
}

/** The tab's token in its site's sheet: one row above Page interaction — the token, danmaku and who is watching — opening its Details with the danmaku. */
function PageToken({ c, onOpen }: { c: TabtalkController; onOpen: () => void }) {
  const t = useTranslations();
  const key = roomsOn(c) ? tabRoomKey(c) : undefined;
  if (!key) return null;
  const view = roomView(c, key), stats = tokenStats(c, key);
  return <button type="button" className={s.pageToken} onClick={() => { onOpen(); openRoom(c, key); }}>
    <Token view={view} size="sm" />
    <span className={s.pageTokenName}><b><TokenName c={c} view={view} /></b><small>{t('extension.room.name')}</small></span>
    {stats && <span className={s.pageTokenWatch}><Faces c={c} people={stats.faces} /><CountText text={t('extension.room.watching', { count: stats.count })} value={stats.count} /></span>}
    <ChevronRight size={16} aria-hidden="true" />
  </button>;
}
