'use client';
import { errorMessage, message as uiMessage } from '@tabtalk/i18n';
import { useTranslations } from 'use-intl';
import { Star, X } from 'lucide-react';
import { pageScopeUrl } from '../../../domain/annotations/social';
import { normalizeSiteHost } from '../../../domain/assets/site-host';
import { captureSocialUi } from '../annotations/social-state';
import { currentPage } from '../viewing/current-page';
import { SiteFace } from '../assets/site-logo';
import { siteAt, siteOf, type Site } from '../settings/site-catalog';
import { Action, Token } from '../ui/primitives';
import { EmptyState } from '../ui/empty-state';
import type { Viewing } from '../../../domain/assets/model';
import type { TabtalkController } from '../app/use-tabtalk';
import f from './favorites.module.css';
import { tokenLabel } from '../assets/token-name';

const LIMIT = 200;

/** Save or remove a page by its canonical public URL. */
export function toggleFavoritePage(c: TabtalkController, view: Pick<Viewing, 'url' | 'name'>) {
  const url = pageScopeUrl(view.url);
  if (!url) return;
  const saved = c.favorites.pages.some(page => page.url === url);
  if (!saved && c.favorites.pages.length >= LIMIT) { c.setNotice(uiMessage('extension.web.favoritesFull', { count: LIMIT })); return; }
  void c.setFavorites(old => ({ ...old, pages: saved ? old.pages.filter(page => page.url !== url) : [{ url, title: view.name.slice(0, 200) }, ...old.pages] })).catch(error => c.setNotice(errorMessage(error)));
}
export function isFavoritePage(c: TabtalkController, url: string) {
  const scope = pageScopeUrl(url);
  return Boolean(scope && c.favorites.pages.some(page => page.url === scope));
}
function toggleFavoriteSite(c: TabtalkController, host: string) {
  const saved = c.favorites.sites.includes(host);
  if (!saved && c.favorites.sites.length >= LIMIT) { c.setNotice(uiMessage('extension.web.favoritesFull', { count: LIMIT })); return; }
  void c.setFavorites(old => ({ ...old, sites: saved ? old.sites.filter(item => item !== host) : [host, ...old.sites] })).catch(error => c.setNotice(errorMessage(error)));
}

/** Save / Saved: a toggle that says its state in words, the star filled once saved. */
function SaveToggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  const t = useTranslations();
  return <button type="button" className={f.toggle} aria-pressed={on} onClick={onClick}><Star size={14} aria-hidden="true" />{on ? t('extension.web.saved') : t('extension.web.save')}</button>;
}

/**
 * Favorites: whole websites and single pages, for this account on this device. "Current tab" on top offers the open tab's page and its site,
 * each with a Save toggle; while nothing is saved, one line under it says where saves go and that they stay on this device. Saved sites, then
 * saved pages, follow in one row language — a 32px icon, the name over its address (opening it), × to remove — under a section title with the
 * count; an empty group is not shown.
 */
export function Favorites({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const view = currentPage(c);
  const host = normalizeSiteHost(c.live.page?.host);
  const site: Site | undefined = host ? siteOf(c, host) : undefined;
  const pageSaved = Boolean(view && isFavoritePage(c, view.url));
  const siteSaved = Boolean(host && c.favorites.sites.includes(host));
  const open = (url: string) => { const session = captureSocialUi(); void c.live.openPage(url).catch(error => { if (session.current()) c.setNotice(errorMessage(error)); }); };
  const sites = c.favorites.sites.map(domain => siteOf(c, domain));
  const pages = c.favorites.pages;
  const empty = !sites.length && !pages.length;
  const tab = view && site ? { view, site } : undefined;
  return <div className={f.page} data-fill={empty && !tab ? '' : undefined}>
    {tab && <section className={f.group} aria-labelledby="favorites-tab">
      <h3 id="favorites-tab" className={f.title}>{t('extension.web.currentTab')}</h3>
      <div className={f.card}>
        <div className={f.row}><span className={f.token}><Token view={tab.view} size="sm" /></span><span className={f.text}><strong>{tokenLabel(tab.view, t, c)}</strong><small>{t('extension.web.pageScope')}</small></span><SaveToggle on={pageSaved} onClick={() => toggleFavoritePage(c, tab.view)} /></div>
        <div className={f.row}><SiteFace site={tab.site} className={f.face} /><span className={f.text}><strong>{tab.site.name}</strong><small>{t('extension.web.siteScope')}</small></span><SaveToggle on={siteSaved} onClick={() => toggleFavoriteSite(c, tab.site.domain)} /></div>
      </div>
      {empty && <p className={f.hint}>{t('extension.web.favoritesHint')}</p>}
    </section>}
    {empty && !tab && <EmptyState icon={<Star />} title={t('extension.web.favoritesHint')} />}
    {sites.length > 0 && <section className={f.group} aria-labelledby="favorites-sites">
      <h3 id="favorites-sites" className={f.title}>{t('extension.center.sites')}<small>{sites.length}</small></h3>
      <div className={f.card}>{sites.map(item => <div key={item.domain} className={f.row}>
        <SiteFace site={item} className={f.face} />
        <button type="button" className={f.open} onClick={() => open(`https://${item.domain}/`)}><strong>{item.name}</strong><small>{item.domain}</small></button>
        <Action label={t('extension.web.unsave', { name: item.name })} onClick={() => toggleFavoriteSite(c, item.domain)}><X size={14} /></Action>
      </div>)}</div>
    </section>}
    {pages.length > 0 && <section className={f.group} aria-labelledby="favorites-pages">
      <h3 id="favorites-pages" className={f.title}>{t('extension.web.pages')}<small>{pages.length}</small></h3>
      <div className={f.card}>{pages.map(item => <div key={item.url} className={f.row}>
        <SiteFace site={siteAt(c, item.url)} className={f.face} />
        <button type="button" className={f.open} onClick={() => open(item.url)}><strong>{item.title}</strong><small>{new URL(item.url).hostname}</small></button>
        <Action label={t('extension.web.unsave', { name: item.title })} onClick={() => toggleFavoritePage(c, { url: item.url, name: item.title })}><X size={14} /></Action>
      </div>)}</div>
    </section>}
  </div>;
}
