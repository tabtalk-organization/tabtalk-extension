import { useState } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { IntegrationIntl } from './intl';
import { createRoot } from 'react-dom/client';
import { Bell, ChevronRight, Copy, Ellipsis, Globe, Pin, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { Button, IconButton } from '@tabtalk/ui/button';
import { Input, Textarea, Field } from '@tabtalk/ui/field';
import { Switch } from '@tabtalk/ui/switch';
import { Checkbox } from '@tabtalk/ui/checkbox';
import { Select } from '@tabtalk/ui/select';
import { InlineFeedback } from '@tabtalk/ui/inline-feedback';
import { AlertDialog } from '@tabtalk/ui/dialog';
import { Tooltip } from '@tabtalk/ui/tooltip';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@tabtalk/ui/menu';
import { Popover, PopoverContent, PopoverTrigger } from '@tabtalk/ui/popover';
import { Sheet } from '@tabtalk/ui/sheet';
import '@tabtalk/design/fonts.css';
import '../src/styles.css';
import s from './design-system-review.module.css';

const samples = { teamName: 'Night Owls' };

/** Local synthetic states using the shipped components. No account or service writes. */
function Review() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const t = useTranslations();
  const locale = useLocale();
  const [width, setWidth] = useState('320');
  const [choice, setChoice] = useState('compact');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState(false);
  const [short, setShort] = useState(false);
  const [sheet, setSheet] = useState(false);
  function switchLanguage() {
    const url = new URL(location.href);
    url.searchParams.set('locale', locale === 'en' ? 'zh-CN' : 'en');
    location.href = url.href;
  }
  function reviewLink(path: string) {
    const url = new URL(path, location.origin);
    url.searchParams.set('locale', locale);
    return url.pathname + url.search;
  }
  return <div className={s.page} data-tabtalk-app data-appearance={theme}>
    <header className={s.header}><a href="#top" className={s.brand}><span className={s.brandMark} aria-hidden="true" />Tabtalk<span>DESIGN REVIEW</span></a>
      <div className={s.controls}><Button variant="quiet" aria-label={t('common.language')} onClick={switchLanguage}>{locale === 'en' ? '简体中文' : 'English'}</Button><Button variant="quiet" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{t(theme === 'light' ? 'extension.copy.dark' : 'extension.copy.light')}</Button><Select aria-label="Preview width" value={width} onChange={e => setWidth(e.target.value)} options={['280','320','380','480'].map(value => ({value,label: value+' px'}))} /></div>
    </header>
    <main id="top" className={s.main}>
      <div className={s.intro}><span className={s.eyebrow}>One component set, every state</span><h1>Shared rules for the details.</h1><p>Tabtalk&apos;s neutral surfaces and dusk purple accent, with one standard for legibility, feedback and narrow widths. These are the real shared components; sample data and actions stay on this page.</p></div>
      <section className={s.section} aria-labelledby="density"><div className={s.sectionHead}><span>01 / Density</span><h2 id="density">Settings page density</h2><p>Both compact and relaxed density wrap long text naturally. Choosing updates this preview only, never the product settings.</p></div>
        <div className={s.comparison}>
          {(['compact','relaxed'] as const).map((density,index) => <article key={density} className={s.option} data-selected={choice === density}>
            <header><h3>{index === 0 ? 'Compact' : 'Relaxed'}</h3><span>{index === 0 ? 'Tight spacing, clear groups' : 'More scrolling, more air'}</span></header>
            <div className={s.preview} style={{width: Number(width)}} data-density={density}>
              <h4>{t('extension.settings.privacy')}</h4><p className={s.groupTitle}>{t('extension.settings.groupWeb')}</p><div className={s.card}>
                <div className={s.row}><span className={s.icon}><Globe size={16} /></span><Switch label={t('extension.web.share')} help={{ label: t('extension.settings.aboutFeature', { name: t('extension.web.share') }), content: t('extension.toggle.shareOff') }} defaultChecked /></div>
                <div className={s.row}><span className={s.icon}><Bell size={16} /></span><Switch label={t('extension.settings.preview')} /></div>
                <button className={s.row} onClick={() => setChoice(density)}><span className={s.icon}><ShieldCheck size={16} /></span><span className={s.rowText}><strong>{t('extension.copy.security')}</strong><small>{t('extension.copy.recoveryPhrase')}</small></span><ChevronRight size={16} /></button>
              </div>
            </div>
            <Button variant={choice === density ? 'primary' : 'surface'} aria-pressed={choice === density} onClick={() => setChoice(density)}>{choice === density ? 'Selected' : 'Preview this density'}</Button>
          </article>)}
        </div><p className={s.selection} role="status">Selected: {choice === 'compact' ? 'Compact' : 'Relaxed'}. Switching affects this preview only.</p>
      </section>
      <section className={s.section} aria-labelledby="states"><div className={s.sectionHead}><span>02 / Real components</span><h2 id="states">Default, focus, waiting and failure</h2><p>Tab through for focus; switch appearance and language to check contrast, wrapping and stable states.</p></div>
        <div className={s.componentGrid}>
          <article className={s.sample}><h3>Actions and feedback</h3><div className={s.actions}><Button variant="primary" loading={busy}>{t('extension.copy.saveChanges')}</Button><Button>{t('common.cancel')}</Button><Button variant="danger">{t('extension.copy.remove')}</Button><Button variant="primary" disabled>{t('extension.invite.unavailable')}</Button><Tooltip content={t('extension.copy.searchMessageContent')}><IconButton label={t('extension.copy.searchMessages')} variant="quiet"><Search /></IconButton></Tooltip></div><Switch label="Simulate waiting" checked={busy} onChange={e => setBusy(e.target.checked)} /><Switch label="Disabled switch" disabled defaultChecked /><Checkbox label={t('extension.settings.notifications')} /><InlineFeedback tone="success">{t('extension.web.saved')}</InlineFeedback><InlineFeedback tone="error" action={{label: t('common.retry'),onClick:()=>setError(false)}}>{t('common.saveFailed')}</InlineFeedback></article>
          <article className={s.sample}><h3>Forms and states</h3><Field label={t('extension.copy.teamName')} error={error ? t('extension.copy.teamNameLimit') : undefined}>{props => <Input {...props} defaultValue={samples.teamName} />}</Field><Field label={t('extension.copy.description')} hint={t('extension.copy.descriptionLimit')}>{props => <Textarea {...props} placeholder={t('extension.copy.teamIntroPlaceholder')} />}</Field><Switch label="Simulate a validation error" checked={error} onChange={e => setError(e.target.checked)} /></article>
          <article className={s.sample}><h3>Confirmations and short windows</h3><Switch label="Simulate a short window" checked={short} onChange={e=>setShort(e.target.checked)} /><div className={s.boundary} data-review-boundary style={{height:short ? 220 : 360}}><p>Panel edge · {short ? 220 : 360}px</p><Button onClick={()=>{setFailure(false);setOpen(true);}}>Open confirmation</Button><AlertDialog open={open} onOpenChange={setOpen} title={t('extension.center.clearTitle')} description={t('extension.center.clearDescription')} confirmLabel={t('extension.center.clear')} cancelLabel={t('common.cancel')} boundarySelector="[data-review-boundary]" placement="bottom" pending={pending} error={failure ? t('common.error') : undefined} onConfirm={()=>{setPending(true);setFailure(false);setTimeout(()=>{setPending(false);setFailure(true);},900);}} /></div></article>
          <article className={s.sample}><h3>Menus, popovers and sheets</h3><div className={s.actions}>
            <Menu align="start"><MenuTrigger asChild><IconButton label={t('extension.web.more')} variant="quiet"><Ellipsis /></IconButton></MenuTrigger><MenuContent aria-label={t('extension.web.more')}><MenuItem icon={<Pin />}>Pin</MenuItem><MenuItem icon={<Copy />}>{t('extension.copy.copy')}</MenuItem><MenuItem icon={<Trash2 />} tone="danger">{t('extension.copy.remove')}</MenuItem></MenuContent></Menu>
            <Popover align="start"><PopoverTrigger asChild><Button>{samples.teamName}</Button></PopoverTrigger><PopoverContent aria-label={samples.teamName} className={s.popover}><Switch label={t('extension.web.share')} defaultChecked /><Switch label={t('extension.settings.preview')} /></PopoverContent></Popover>
          </div><div className={s.boundary} data-sheet-boundary style={{height:280}}><p>Panel edge · 280px</p><Button onClick={() => setSheet(true)}>Open sheet</Button>
            <Sheet open={sheet} onOpenChange={setSheet} aria-labelledby="review-sheet-title" boundarySelector="[data-sheet-boundary]" className={s.sheet}><h3 id="review-sheet-title">{t('extension.center.clearTitle')}</h3><p>{t('extension.center.clearDescription')}</p><div className={s.sheetActions}><Button onClick={() => setSheet(false)}>{t('common.cancel')}</Button><Button variant="danger" onClick={() => setSheet(false)}>{t('extension.center.clear')}</Button></div></Sheet>
          </div></article>
        </div>
      </section>
      <section className={s.section} aria-labelledby="screens"><div className={s.sectionHead}><span>03 / Product screens</span><h2 id="screens">See the real pages</h2></div><div className={s.links}><a href={reviewLink('/design-review.html?w=320')}>{t('extension.copy.chatMessages')} · 320px</a><a href={reviewLink(`/design-review.html?w=320&clicks=${encodeURIComponent([t('extension.copy.teamMenu'), t('extension.copy.settings'), t('extension.settings.privacy')].join(','))}`)}>{t('extension.settings.privacy')}</a><a href={reviewLink('/design-review.html?scene=access-site&w=320')}>{t('extension.privacy.chrome')}</a><a href={reviewLink('/edge-review.html?scene=password')}>{t('extension.copy.password')}</a><a href={`http://localhost:3000/${locale}`}>{t('extension.copy.websiteHome')}</a></div></section>
    </main><footer className={s.footer}>Tabtalk / local design review · browser samples are not real account, permission or service checks</footer>
  </div>;
}
createRoot(document.getElementById('root')!).render(<IntegrationIntl><Review /></IntegrationIntl>);
