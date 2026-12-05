'use client';
import { errorMessage } from '@tabtalk/i18n';
import { useTranslations } from 'use-intl';
import { useEffect, useId, useRef, type CSSProperties } from 'react';
import { Ban, Layers, UserPlus } from 'lucide-react';
import { Switch } from '@tabtalk/ui/switch';
import { useSavingSwitch } from '../ui/use-saving-switch';
import { defaultDanmakuSettings, type DanmakuSettings } from '../../../runtime/browser/page-protocol';
import { CountText } from '../ui/motion-details';
import { ChartOptions, SignalOptions } from './signal-settings';
import { ALL_SITES, allSites, siteFeatures, type SiteFeature } from '../../../domain/annotations/interaction';
import { SettingControl, SettingItem, settingRows } from './setting-rows';
import { Range, Seg, Sub, Tabs } from '../ui/sub-rows';
import { setSocialUi, useSocialUi } from '../annotations/social-state';
import { SiteList } from './sites';
import d from '../rooms/danmaku.module.css';
import type { TabtalkController } from '../app/use-tabtalk';
import s from '../app/pages.module.css';
import w from './web-settings.module.css';

/**
 * Page interaction: one switch for every site heads the page. Under it danmaku, signal and Shared drawings are one segmented choice — a dot
 * says whether each is on — and the chosen one's card below opens with its own switch for every site, then its options, so the page keeps
 * one height whichever is chosen. Last come the sites Chrome allows, each opening its details, and Add sites. Master off, nothing runs on
 * any page and the features grey; a feature off here is off on every site and leaves the site sheets, while each site keeps its own choice
 * for when it comes back. danmaku's switch turns danmaku itself off, in the panel too, and it needs the service.
 */
export function InteractionSettings({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const id = useId();
  const all = allSites(c.siteInteraction);
  const features = siteFeatures.filter(feature => feature !== 'danmaku' || c.live);
  const chosen = useSocialUi().settingsTab;
  const tab = chosen && features.includes(chosen) ? chosen : features[0]!;
  const panel = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  // A feature chosen by hand is brought into view, so a tall one (the signal wheel) never opens below the fold.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    panel.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [tab]);
  const masterLabel = t('extension.settings.interactionAll');
  return <div className={s.page}>
    <div className={settingRows.card}>
      <div className={`${settingRows.row} ${w.master}`} data-on={all.on || undefined}>
        <span className={settingRows.icon} aria-hidden="true"><Layers size={16} /></span>
        <Switch className={settingRows.switch} label={masterLabel} checked={all.on} onChange={event => void c.setSite(ALL_SITES, { on: event.currentTarget.checked })} />
      </div>
    </div>
    <div className={w.features} data-dim={!all.on || undefined} inert={!all.on}>
      <Tabs id={id} className={w.tabs} label={t('extension.settings.interaction')} value={tab} onChange={next => { moved.current = true; setSocialUi({ settingsTab: next }); }}
        tabs={features.map(feature => [feature, <><i className={w.dot} data-on={(all.on && all[feature]) || undefined} aria-hidden="true" /><span className={w.tabName}>{featureName(t, feature)}</span></>])} />
      <div ref={panel} key={tab} id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${tab}`} className={`${settingRows.card} ${w.panel}`}>
        <FeaturePanel c={c} feature={tab} />
      </div>
    </div>
    {c.preferenceError && <p className={s.error} role="alert">{c.preferenceError}</p>}
    <SiteList c={c} />
  </div>;
}

function featureName(t: ReturnType<typeof useTranslations>, feature: SiteFeature) {
  return t(feature === 'danmaku' ? 'extension.room.name' : `extension.web.${feature}`);
}

/** One feature's card: its switch for every site first, then its options, grey and inert while it is off. */
function FeaturePanel({ c, feature }: { c: TabtalkController; feature: SiteFeature }) {
  const t = useTranslations();
  const all = allSites(c.siteInteraction);
  const on = all.on && all[feature];
  return <>
    <div className={`${settingRows.row} ${w.enable}`}>
      <Switch className={settingRows.switch} label={t('extension.settings.enableFeature', { name: featureName(t, feature) })} checked={on} onChange={event => void c.setSite(ALL_SITES, { [feature]: event.currentTarget.checked })} />
    </div>
    <div className={w.body} data-dim={!on || undefined} inert={!on}>
      {feature === 'danmaku' ? <DanmakuOptions c={c} />
        : <div className={s.options}>{feature === 'signal' ? <SignalOptions c={c} /> : <ChartOptions c={c} />}</div>}
    </div>
  </>;
}

/** danmaku's options: how they cross the page, then the strangers they bring — who is blocked and whether they may invite you into a squad. */
function DanmakuOptions({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const rooms = c.live.state.rooms;
  const invites = useSavingSwitch(rooms?.acceptInvites ?? true);
  const blocked = rooms?.blocked.length ?? 0;
  return <>
    <DanmakuStyle c={c} />
    <div className={w.rows}>
      <SettingItem icon={<Ban size={16} />} title={t('extension.room.blocked')} value={blocked ? <CountText text={t('extension.dynamic.peopleCount', { count: blocked })} value={blocked} /> : t('extension.room.blockedNone')} onClick={() => c.go('blocked')} />
      <SettingControl icon={<UserPlus size={16} />}>
        <Switch className={settingRows.switch} label={t('extension.settings.acceptInvites')} checked={invites.checked} pending={invites.pending} refused={invites.refused} onChange={event => { const accept = event.currentTarget.checked; void invites.save(accept, async () => await c.run('invite-settings', { accept }) !== undefined); }} />
      </SettingControl>
    </div>
  </>;
}

// The page's 20/24/28px, scaled to the preview's width.
const previewSize = { sm: 14, md: 16, lg: 19 } as const;
/** The preview draws as many lines as the density allows, in the lanes of the chosen area. */
const previewLines = ['sampleA', 'sampleB', 'sampleC', 'sampleD'] as const;
const previewCount = { low: 2, mid: 3, high: 4 } as const;
// Lane tops within the 132px preview, so each area shows lines only in its share of the height.
const previewLanes = { 25: [4, 4, 18, 18], 50: [6, 6, 36, 36], 75: [8, 40, 72, 8], 100: [8, 40, 72, 100] } as const;
const previewLeft = [20, 150, 80, 210] as const;

/** How danmaku look on pages: a still preview, then amount, size, position, speed and opacity. */
function DanmakuStyle({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const live = c.live;
  const danmaku = live.danmaku ?? defaultDanmakuSettings;
  const set = (settings: Partial<DanmakuSettings>) => live.command('danmaku-settings', { settings }).catch(error => { c.setNotice(errorMessage(error)); return false; });
  return <div className={s.options}>
    <div className={d.preview} aria-hidden="true" style={{ '--dm-size': `${previewSize[danmaku.size]}px`, '--dm-alpha': danmaku.opacity / 100 } as CSSProperties}>
      <svg viewBox="0 0 300 120" preserveAspectRatio="none">{Array.from({ length: 20 }, (_, i) => { const y = 90 - i * 2.6 - Math.sin(i / 2) * 9; return <rect key={i} x={6 + i * 14.5} y={y - 14} width="7" height={14 + (i % 3) * 5} fill={i % 4 ? '#3FB27F' : '#E5566B'} />; })}</svg>
      {previewLines.slice(0, previewCount[danmaku.density]).map((line, index) => <span key={line} style={{ top: previewLanes[danmaku.area][index], left: previewLeft[index] }}>{t(`extension.style.${line}`)}</span>)}
    </div>
    <Sub label={t('extension.style.density')}><Seg label={t('extension.style.density')} value={danmaku.density} options={[['low', t('extension.style.low')], ['mid', t('extension.style.mid')], ['high', t('extension.style.high')]]} onChange={density => set({ density })} /></Sub>
    <Sub label={t('extension.center.fontSize')}><Seg label={t('extension.center.fontSize')} value={danmaku.size} options={[['sm', t('extension.center.small')], ['md', t('extension.center.medium')], ['lg', t('extension.center.large')]]} onChange={size => set({ size })} /></Sub>
    <Sub label={t('extension.style.area')}><Seg label={t('extension.style.area')} value={danmaku.area} options={[[25, t('extension.style.quarter')], [50, t('extension.style.half')], [75, t('extension.style.threeQuarters')], [100, t('extension.style.full')]]} onChange={area => set({ area })} /></Sub>
    <Sub label={t('extension.overlay.speed')}><Seg label={t('extension.overlay.speed')} value={danmaku.speed} options={[[110, t('extension.overlay.slow')], [144, t('extension.overlay.medium')], [190, t('extension.overlay.fast')]]} onChange={speed => set({ speed })} /></Sub>
    <Sub label={t('extension.overlay.opacity')}><Range label={t('extension.overlay.opacity')} min={30} max={100} value={danmaku.opacity} onChange={opacity => set({ opacity })} /></Sub>
  </div>;
}
