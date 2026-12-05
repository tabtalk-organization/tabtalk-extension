'use client';
import { SECOND_MS } from '@tabtalk/shared/units';
import { VisuallyHidden } from '@tabtalk/ui/visually-hidden';
import { NICKNAME_LENGTH, PIN_LENGTH } from '@tabtalk/shared/rules/accounts';
import { localeOrEnglish,pastTime,message as uiMessage,type TextValue,failureText } from '@tabtalk/i18n';
import { ENGLISH_WORDS } from '@tabtalk/shared/identity';
import { useTranslations } from 'use-intl';
import { Count, Roll } from '../ui/motion-details';
import { Band, MarkLogo, WaitNote, useSlow } from '../ui/wait';
import type { SignupPhase } from '../../../runtime/composition/runtime-state';
import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowLeft, Check, ClipboardPaste, Copy, Eye, KeyRound, Laptop, ShieldAlert, Users, WifiOff, X } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { avatarPath, defaultAvatar, type DefaultAvatarName } from '@tabtalk/shared/person-avatars';
import { shortAccountAddress } from '@tabtalk/shared/chain/account-address';
import { Avatar } from '@tabtalk/ui/avatar';
import { AvatarStrip, presetAvatarData } from './avatar-editor';
import { Button } from '@tabtalk/ui/button';
import { HelpTip } from '@tabtalk/ui/tooltip';
import { Input, PinInput, Field } from '@tabtalk/ui/field';
import { Action } from '../ui/primitives';
import { Brand } from '../ui/brand';
import { LanguageSetting } from '../settings/language-setting';
import { AppearanceSetting } from '../settings/appearance';
import { characterLength } from '../../../domain/chat/model';
import { useText, useTextState } from '../ui/text';
import type { TabtalkController } from '../app/use-tabtalk';
import type { Device } from '../../../runtime/account/device-dto';
import { SettingGroup, settingRows as r } from '../settings/setting-rows';
import edge from '../feedback/edge-states.module.css';
import o from './onboarding.module.css';

const words = new Set(ENGLISH_WORDS);
export const onboardingScreens = ['welcome', 'new-account', 'confirm-phrase', 'restore', 'password', 'nickname'];
/** Where Back and Escape lead from a sign-in step; the welcome, PIN and name steps have no way back. */
export function onboardingBack(screen: string): 'welcome' | 'new-account' | undefined {
  return screen === 'confirm-phrase' ? 'new-account' : screen === 'new-account' || screen === 'restore' ? 'welcome' : undefined;
}

type StepKey = 'stepPhrase' | 'stepVerify' | 'stepPassword' | 'stepName';
/**
 * Ordered steps of the current flow and the active index. A typed phrase has no backup steps; a new account from it always
 * ends with a name, while sign-in only grows a name step for accounts without one.
 */
function progress(c: TabtalkController): { steps: StepKey[]; index: number } | undefined {
  const screen = c.working ? 'password' : c.screen;
  if (c.flow !== 'create' || screen === 'restore') {
    const steps: StepKey[] = c.flow === 'import' || c.screen === 'nickname' ? ['stepPhrase', 'stepPassword', 'stepName'] : ['stepPhrase', 'stepPassword'];
    const index = { restore: 0, password: 1, nickname: 2 }[screen as string];
    return index === undefined ? undefined : { steps, index };
  }
  const index = { 'new-account': 0, 'confirm-phrase': 1, password: 2, nickname: 3 }[screen as string];
  return index === undefined ? undefined : { steps: ['stepPhrase', 'stepVerify', 'stepPassword', 'stepName'], index };
}

/** Segmented progress: one bar per step known so far, with the current step named once beside it. No "n of total": sign-in only
    learns whether a name step follows after the PIN, so a count could promise the wrong length. */
function Steps({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const state = progress(c);
  if (!state) return null;
  const current = state.steps[state.index]!;
  return <div className={o.progress}>
    <ol className={o.segments} aria-label={t('extension.copy.onboardingSteps')}>
      {state.steps.map((step, index) => {
        const status = index < state.index ? 'done' : index === state.index ? 'current' : 'upcoming';
        return <li key={step} data-state={status} aria-current={status === 'current' ? 'step' : undefined}><VisuallyHidden>{t(`extension.copy.${step}`)}</VisuallyHidden></li>;
      })}
    </ol>
    <span className={o.progressLabel} aria-hidden="true">{t(`extension.copy.${current}`)}</span>
  </div>;
}

/** Screen frame: progress, one heading that takes focus on arrival, content and actions pinned to the bottom. */
function Step({ title, lead, help, hero, footer, children, onSubmit, className }: { title: ReactNode; lead?: string; help?: { label: string; content: string }; hero?: ReactNode; footer?: ReactNode; children?: ReactNode; onSubmit?: () => void; className?: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { const root = heading.current?.closest('section'); if (heading.current?.checkVisibility() && !root?.contains(document.activeElement)) heading.current.focus({ preventScroll: true }); }, []);
  const body = <>
    {hero}
    <div className={o.intro}>
      <h1 ref={heading} tabIndex={-1} data-step-heading>{title}{!lead && help && <HelpTip label={help.label} content={help.content} className={o.help} />}</h1>
      {lead && <div className={o.lead}>{lead}{help && <HelpTip label={help.label} content={help.content} className={o.help} />}</div>}
    </div>
    {children}
    {footer && <div className={o.footer}>{footer}</div>}
  </>;
  const classes = className ? `${o.step} ${className}` : o.step;
  return onSubmit ? <form className={classes} onSubmit={event => { event.preventDefault(); onSubmit(); }}>{body}</form> : <div className={classes}>{body}</div>;
}

const signupPhases: SignupPhase[] = ['seal', 'register', 'connect', 'wallet'];
const phaseTitle = { seal: 'phaseSeal', register: 'phaseRegister', connect: 'phaseConnect', wallet: 'phaseWallet' } as const;

/** Registration names the part the runtime reports it is in; nothing advances on a timer. The mark stays put for the whole wait:
    its eyes blink now and then, a soft band of light passes through the running title, one track split in four fills by finished
    parts with a sweep in the running quarter, and on success the check is drawn in the same tile. Slow (the same part running for
    8 s, measured here), offline (the browser says so) and checking (an unanswered request being confirmed) add one quiet line;
    a failure stops on the part that failed, the mark turns to a cross, and retry or a way back to the PIN sit at the bottom. */
function Working({ c }: { c: TabtalkController }) {
  const t = useTranslations(), text = useText();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  const state = c.live.state, done = c.working === 'done', failed = typeof c.working === 'object' ? c.working : undefined;
  // The runtime clears its phase when password-set fails; the screen keeps the last part it saw so the failure lands there.
  const reported = state?.signupPhase ? signupPhases.indexOf(state.signupPhase) : -1, [last, setLast] = useState(0);
  if (reported >= 0 && reported !== last) setLast(reported);
  const index = done ? signupPhases.length : reported >= 0 ? reported : last;
  const running = !done && !failed, offline = running && state?.connection?.networkOnline === false, checking = running && Boolean(state?.signupChecking);
  const slow = useSlow(running && !offline ? `${index}:${checking}` : undefined);
  const phase = signupPhases[index];
  const title = done ? t(c.flow === 'restore' ? 'extension.copy.restoreDone' : 'extension.copy.createDone')
    : failed ? t(c.flow === 'restore' ? 'extension.copy.restoreFailed' : 'extension.copy.createFailed')
    : checking ? t('extension.copy.signupChecking')
    : phase === 'register' && c.flow === 'restore' ? t('extension.copy.phaseAddDevice') : t(`extension.copy.${phaseTitle[phase ?? 'seal']}`);
  return <>
    <div className={o.working} role="status" aria-live="polite" data-done={done || undefined} data-failed={failed ? true : undefined} data-paused={offline || undefined}>
      <span className={o.workingMark} aria-hidden="true">
        <MarkLogo className={o.workingLogo} blink={running && !offline} />
        <svg className={o.workingCheck} viewBox="0 0 24 24"><path d="M5.5 12.5l4.2 4.2L18.5 7.8" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" pathLength={1} /></svg>
        <X className={o.workingCross} strokeWidth={2.6} />
      </span>
      <h1 ref={heading} tabIndex={-1} className={o.workingTitle}><Roll k={title}><Band active={running && !offline}>{title}</Band></Roll></h1>
      <span className={o.track} role="progressbar" aria-label={t(c.flow === 'restore' ? 'extension.copy.restoreProgressTitle' : 'extension.copy.createTitle')} aria-valuemin={0} aria-valuemax={signupPhases.length} aria-valuenow={index}>
        {signupPhases.map((item, at) => <i key={item} data-state={at < index ? 'done' : at === index ? failed ? 'failed' : offline ? 'paused' : 'current' : undefined} />)}
      </span>
      {failed ? <p className={o.workingError} role="alert">{text(failed.error)}</p>
        : state?.signupWaiting ? <p className={o.waiting}>{t('extension.copy.signupStillPreparing')}<button type="button" onClick={c.cancelSignup}>{t('common.cancel')}</button></p>
        : offline ? <WaitNote icon={<WifiOff />}>{t('common.networkOffline')}</WaitNote>
        : slow ? <WaitNote>{t('common.slowNetwork')}</WaitNote> : null}
    </div>
    {failed && <div className={o.footer}>
      <Button variant="primary" size="lg" onClick={failed.retry}>{t('common.retry')}</Button>
      <Button size="lg" onClick={failed.back}>{t('extension.copy.changePassword')}</Button>
    </div>}
  </>;
}

/* Share viewing as the landing film draws it: every token shows two faces and the rest as +N, with the headcount. Four
   teammates hop between tokens; a newcomer takes a face slot (you first, then the latest arrival), rows re-sort by
   headcount, and the last switch restores the first frame. */
type WelcomeToken = 'bnblife' | 'hajimi' | 'niulai';
type Watcher = 'you' | 'kai' | 'mia' | 'leo';
type WatchState = Record<Watcher, WelcomeToken>;
const welcomeRows: { token: WelcomeToken; name: string; site: string; siteName: string; base: number }[] = [
  { token: 'bnblife', name: '币安人生', site: 'gmgn', siteName: 'GMGN', base: 7 },
  { token: 'hajimi', name: '哈基米', site: 'dexscreener', siteName: 'DEX Screener', base: 8 },
  { token: 'niulai', name: '牛来', site: 'dexscreener', siteName: 'DEX Screener', base: 5 },
];
/** Teammates who never move fill the face slots when no watcher is there. */
const welcomeFill: Record<WelcomeToken, DefaultAvatarName[]> = { bnblife: ['frog', 'cat'], hajimi: ['hoodie', 'duck'], niulai: ['alien', 'ghost'] };
const watcherAvatar: Record<Watcher, DefaultAvatarName> = { you: 'robot', kai: 'mushroom', mia: 'rabbit', leo: 'pear' };
const watchers = Object.keys(watcherAvatar) as Watcher[];
const watchStates: WatchState[] = [
  { you: 'bnblife', leo: 'bnblife', mia: 'hajimi', kai: 'niulai' },
  { you: 'bnblife', leo: 'hajimi', mia: 'hajimi', kai: 'niulai' },
  { you: 'hajimi', leo: 'hajimi', mia: 'hajimi', kai: 'niulai' },
  { you: 'hajimi', leo: 'hajimi', mia: 'hajimi', kai: 'bnblife' },
];
/** Milliseconds before each frame, on the landing film's 7.2 s loop. */
const watchBeats = [2100, 1700, 1700, 1700];

/** Frame index plus when each watcher last moved, so the latest arrival takes the second face slot. */
function useWatchLoop() {
  const reduced = useReducedMotion();
  const [frame, setFrame] = useState({ index: 0, step: 0, seen: {} as Partial<Record<Watcher, number>> });
  useEffect(() => {
    if (reduced) return;
    let timer = 0;
    const next = (delay: number) => { timer = window.setTimeout(() => setFrame(current => {
      const index = (current.index + 1) % watchStates.length, step = current.step + 1, seen = { ...current.seen };
      for (const who of watchers) if (watchStates[current.index]![who] !== watchStates[index]![who]) seen[who] = step;
      next(watchBeats[(index + 1) % watchBeats.length]!);
      return { index, step, seen };
    }), delay); };
    next(1300);
    return () => window.clearTimeout(timer);
  }, [reduced]);
  return frame;
}

function WatchCard() {
  const t = useTranslations();
  const { index, seen } = useWatchLoop();
  const state = watchStates[index]!;
  const here = (token: WelcomeToken) => watchers.filter(who => state[who] === token);
  const total = (row: typeof welcomeRows[number]) => row.base + here(row.token).length;
  const order = [...welcomeRows].sort((a, b) => total(b) - total(a));
  const faces = new Map<DefaultAvatarName, { r: number; s: number; off: boolean }>();
  order.forEach((row, r) => [...here(row.token).sort((a, b) => Number(b === 'you') - Number(a === 'you') || (seen[b] ?? 0) - (seen[a] ?? 0)).map(who => watcherAvatar[who]), ...welcomeFill[row.token]]
    .forEach((name, j) => faces.set(name, { r, s: Math.min(j, 1) + 1, off: j > 1 })));
  return <div className={o.watchCard}>
    <div className={o.watchHead}><img src="/team-avatars/team-avatar-robot-duo.webp" alt="" draggable={false} /><b>{t('extension.copy.welcomeArtTeam')}</b><i className={o.live} /><span><Users size={13} />28</span></div>
    <div className={o.watchRows}>
      {welcomeRows.map(row => <div key={row.token} className={o.watchRow} style={{ ['--r' as string]: order.indexOf(row) }}>
        <span className={o.watchToken}><img src={`/tokens/${row.token}.webp`} alt="" draggable={false} /><img src="/chain-logos/bnb.svg" alt="" draggable={false} /></span>
        <span className={o.watchName}><b>{row.name}</b><small><img src={`/site-logos/${row.site}.webp`} alt="" draggable={false} />{row.siteName}</small></span>
        <span className={o.watchMore}>+<Count value={total(row) - 2} /></span>
        <em className={o.watchCount}><b><Count value={total(row)} /></b> {t('extension.hot.watchingShort')}</em>
      </div>)}
      {[...faces].map(([name, face]) => <span key={name} className={o.watchFace} data-off={face.off || undefined} data-self={name === watcherAvatar.you || undefined} style={{ ['--r' as string]: face.r, ['--s' as string]: face.s }}>
        <img src={avatarPath(name)} alt="" draggable={false} />
      </span>)}
    </div>
  </div>;
}

/** The sky band under the header: it drifts against the pointer while the card tilts toward it; idle, both float. */
function WelcomeArt() {
  const hero = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const element = hero.current, area = element?.closest('section');
    if (!element || !area || reduced) return;
    let frame = 0, pointer: { x: number; y: number } | undefined, x = 0, y = 0;
    const start = performance.now();
    const move = (event: PointerEvent) => { const box = area.getBoundingClientRect(); pointer = { x: (event.clientX - box.left) / box.width * 2 - 1, y: (event.clientY - box.top) / box.height * 2 - 1 }; };
    const leave = () => { pointer = undefined; };
    const tick = (now: number) => {
      const seconds = (now - start) / SECOND_MS, target = pointer ?? { x: Math.sin(seconds * .42) * .5, y: Math.cos(seconds * .31) * .4 };
      x += (target.x - x) * .06; y += (target.y - y) * .06;
      element.style.setProperty('--px', x.toFixed(4)); element.style.setProperty('--py', y.toFixed(4));
      frame = requestAnimationFrame(tick);
    };
    area.addEventListener('pointermove', move); area.addEventListener('pointerleave', leave);
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); area.removeEventListener('pointermove', move); area.removeEventListener('pointerleave', leave); };
  }, [reduced]);
  return <div ref={hero} className={o.welcomeHero} aria-hidden="true">
    <div className={o.sky} />
    <div className={o.tilt}><WatchCard /></div>
  </div>;
}

/** The heading arrives one character at a time, as on the landing page. Characters stay grouped by word, so a narrow line breaks
    between words and never inside one; the spaces between groups stay ordinary break opportunities. */
function Arriving({ text }: { text: string }) {
  let index = 0;
  return <><VisuallyHidden>{text}</VisuallyHidden><span className={o.arriving} aria-hidden="true">{text.split(/(\s+)/).map((part, at) => /^\s+$/.test(part) ? part
    : <span key={at} className={o.arrivingWord}>{[...part].map(char => <span key={index} style={{ ['--i' as string]: index++ }}>{char}</span>)}</span>)}</span></>;
}

/** Why this device came back to the welcome screen, as the runtime reported it: the reason, what the phrase brings back, and any
    runtime detail (signing out offline). It stays on the page and follows into the phrase step; it is never a toast. */
function SignedOutNotice({ c }: { c: TabtalkController }) {
  const t = useTranslations(), text = useText();
  const reason = c.live.state.signedOut;
  if (!reason) return null;
  const detail = reason !== 'incomplete' && c.live.state.error ? text(c.live.state.error) : '';
  return <div className={o.notice} role="status">
    <KeyRound size={16} aria-hidden="true" />
    <p><strong>{t(`extension.copy.signedOut_${reason}`)}</strong>{t('extension.copy.signedOutRestore')}{detail && <span>{detail}</span>}</p>
  </div>;
}

/** First visit: the brand screen with Create account first. Back after the runtime signed this device out: the reason in a page
    card and sign-in first, so a returning person never makes a second account by habit; Create stays as a quiet link. */
function Welcome({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const back = Boolean(c.live.state.signedOut);
  const create = () => void c.startCreate();
  return <Step className={o.welcome} title={back ? t('extension.copy.welcomeBack') : <Arriving text={t('extension.copy.friendsAlongside')} />} lead={back ? undefined : t('extension.copy.welcomeNote')} hero={<WelcomeArt />} footer={back ? <>
    <Button variant="primary" size="lg" leadingIcon={<KeyRound size={16} />} onClick={() => c.go('restore')}>{t('extension.copy.haveAccount')}</Button>
    <Button variant="quiet" loading={c.authBusy} loadingLabel={t('common.working')} className={o.createLink} onClick={create}>{t('extension.copy.createNewAccount')}</Button>
  </> : <>
    <Button variant="primary" size="lg" loading={c.authBusy} loadingLabel={t('common.working')} onClick={create}>{t('extension.copy.createAccount')}</Button>
    <Button size="lg" onClick={() => c.go('restore')}>{t('extension.copy.haveAccount')}</Button>
  </>}>{back && <SignedOutNotice c={c} />}</Step>;
}

function NewPhrase({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const [revealed, setRevealed] = useState(false);
  return <Step title={t('extension.copy.backUpPhraseTitle')} lead={t('extension.copy.newPhraseHint')} footer={<Button variant="primary" size="lg" disabled={!revealed} onClick={() => c.go('confirm-phrase')}>{t('extension.copy.phraseBackedUp')}</Button>}>
    <div className={o.phraseCard} data-revealed={revealed || undefined}>
      <ol className={o.phrase} aria-hidden={!revealed || undefined}>{c.phrase.map((word, index) => <li key={index} style={{ ['--i' as string]: index }}><span>{index + 1}</span>{word}</li>)}</ol>
      {revealed ? <div className={o.phraseTools}><Button size="sm" leadingIcon={<Copy size={14} />} onClick={() => void c.copy(c.phrase.join(' '))}>{t('extension.copy.copyPhrase')}</Button></div>
        : <button type="button" className={o.reveal} onClick={() => setRevealed(true)}><span className={o.revealIcon}><Eye size={18} /></span><strong>{t('extension.copy.revealPhrase')}</strong><small>{t('extension.copy.revealHint')}</small></button>}
    </div>
    <div className={o.warning}><ShieldAlert size={16} aria-hidden="true" /><p>{t('extension.copy.phraseWarningLost')}</p>
      <HelpTip label={t('extension.copy.phraseSafety')} content={`${t('extension.copy.phraseWarningWallet')}\n${t('extension.copy.phraseWarningNeverAsk')}`} className={o.help} />
    </div>
  </Step>;
}

/** First BIP39 word with this prefix; the list is sorted, so completion is stable. */
function completion(value: string) {
  const prefix = value.trim().toLowerCase();
  if (prefix.length < 2 || words.has(prefix)) return '';
  return ENGLISH_WORDS.find(word => word.startsWith(prefix))?.slice(prefix.length) ?? '';
}

/** False once no BIP39 word can start this way. */
const possible = (value: string) => { const prefix = value.trim().toLowerCase(); return !prefix || ENGLISH_WORDS.some(word => word.startsWith(prefix)); };

/**
 * Phrase cell with inline completion instead of a native suggestion list.
 * Tab, Enter or → accepts the grey suffix; space accepts and moves to the next cell.
 */
function WordInput({ number, value, invalid, onValue, onPaste, autoFocus, disabled, label }: { number: number; value: string; invalid?: boolean; onValue: (value: string) => void; onPaste?: (event: ClipboardEvent<HTMLInputElement>) => void; autoFocus?: boolean; disabled?: boolean; label: string }) {
  const suffix = completion(value);
  const valid = words.has(value.trim().toLowerCase());
  function next(input: HTMLInputElement) {
    const cells = [...input.closest('[data-word-grid]')?.querySelectorAll('input') ?? []];
    cells[cells.indexOf(input) + 1]?.focus();
  }
  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const atEnd = input.selectionStart === input.value.length;
    if (event.key === ' ') { event.preventDefault(); if (suffix) onValue(value.trim().toLowerCase() + suffix); next(input); return; }
    if (!suffix || !atEnd) return;
    if (event.key === 'Tab' && !event.shiftKey) onValue(value.trim().toLowerCase() + suffix);
    else if (event.key === 'Enter' || event.key === 'ArrowRight') { event.preventDefault(); onValue(value.trim().toLowerCase() + suffix); }
  }
  return <label className={o.word} data-state={invalid ? 'invalid' : valid ? 'valid' : undefined}>
    <span className={o.wordNumber}>{number}</span>
    <span className={o.wordBox}>
      <input aria-label={label} aria-invalid={invalid || undefined} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" autoFocus={autoFocus} value={value} disabled={disabled} onPaste={onPaste} onKeyDown={keyDown} onChange={event => onValue(event.target.value.replace(/\s+/g, ''))} />
      {suffix && <span className={o.ghost} aria-hidden="true"><span>{value}</span>{suffix}</span>}
    </span>
  </label>;
}

/** Uniform pick from [0, n) using the platform CSPRNG. */
function pick(n: number) { const value = new Uint32Array(1); crypto.getRandomValues(value); return value[0]! % n; }

/** Two questions, up to four distinct candidates each. Decoys come from the same phrase, so only the order proves the backup. */
function quiz(phrase: string[]) {
  const distinct = new Set(phrase).size;
  const positions: number[] = [];
  while (positions.length < 2) { const position = pick(phrase.length); if (!positions.includes(position)) positions.push(position); }
  return positions.sort((a, b) => a - b).map(position => {
    const choices = [phrase[position]!];
    while (choices.length < Math.min(4, distinct)) { const word = phrase[pick(phrase.length)]!; if (!choices.includes(word)) choices.push(word); }
    for (let i = choices.length - 1; i > 0; i--) { const j = pick(i + 1); [choices[i], choices[j]] = [choices[j]!, choices[i]!]; }
    return { position, choices };
  });
}

function ConfirmPhrase({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const text = useText();
  const [questions] = useState(() => quiz(c.phrase));
  const [round, setRound] = useState(0);
  const [chosen, setChosen] = useState<string>();
  const [error, setError] = useState<TextValue>('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const active = useRef(false);
  useLayoutEffect(() => {
    active.current = true;
    return () => { active.current = false; clearTimeout(timer.current); };
  }, []);
  const finished = round >= questions.length;
  const question = questions[Math.min(round, questions.length - 1)]!;
  async function create() {
    if (!active.current || !c.ownsScreen() || c.authBusy) return;
    setError(''); try { await c.createAccount(); } catch (cause) { if (active.current && c.ownsScreen()) setError(failureText(cause)); }
  }
  function choose(word: string) {
    if (!active.current || !c.ownsScreen() || chosen || finished) return;
    setChosen(word);
    if (word !== c.phrase[question.position]) { setError(uiMessage('extension.copy.phraseMismatch')); timer.current = setTimeout(() => { if (active.current && c.ownsScreen()) setChosen(undefined); }, 700); return; }
    setError('');
    timer.current = setTimeout(() => { if (!active.current || !c.ownsScreen()) return; setChosen(undefined); setRound(round + 1); if (round + 1 === questions.length) void create(); }, 420);
  }
  // Two right answers move on by themselves; a button only appears when that step failed.
  return <Step title={t('extension.copy.confirmPhraseTitle')} lead={t('extension.copy.confirmPhraseHint')} footer={finished && error ? <Button variant="primary" size="lg" loading={c.authBusy} loadingLabel={t('common.working')} onClick={() => void create()}>{t('common.retry')}</Button> : null}>
    <div className={o.quiz} key={finished ? 'done' : round}>
      <div className={o.quizHead}>
        <p className={o.quizQuestion}>{t('extension.dynamic.whichWord', { number: question.position + 1 })}</p>
        <span className={o.quizDots} aria-hidden="true">{questions.map((_, index) => <i key={index} data-done={index < round || undefined} data-current={index === round || undefined} />)}</span>
      </div>
      <div className={o.choices} role="group" aria-label={t('extension.dynamic.whichWord', { number: question.position + 1 })}>
        {question.choices.map((word, index) => {
          const state = finished && word === c.phrase[question.position] ? 'right' : chosen === word ? (word === c.phrase[question.position] ? 'right' : 'wrong') : undefined;
          return <button key={word} type="button" className={o.choice} data-state={state} disabled={finished || c.authBusy} autoFocus={index === 0} onClick={() => choose(word)}>{word}{state === 'right' && <Check size={14} strokeWidth={2.5} aria-hidden="true" />}</button>;
        })}
      </div>
    </div>
    {error && <p className={edge.error} role="alert">{text(error)}</p>}
  </Step>;
}

/**
 * Sign in with recovery phrase. A valid phrase with no account (never registered, or deleted) keeps its words and turns the same button into
 * Create an account with this phrase, with one line on what that phrase becomes; changing any word goes back to sign-in.
 * An account on every device slot lists its devices under the words; removing one signs in straight away.
 */
function RestorePhrase({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const text = useText();
  const [phrase, setPhrase] = useState<string[]>(() => Array(12).fill(''));
  const [error, setError] = useState<TextValue>('');
  const [unclaimed, setUnclaimed] = useState(false);
  const [full, setFull] = useState<Device[]>();
  const [removing, setRemoving] = useState<string>();
  const filled = phrase.filter(word => words.has(word.trim().toLowerCase())).length;
  const valid = filled === 12;
  function edit(change: (old: string[]) => string[]) { setPhrase(change); setError(''); setUnclaimed(false); setFull(undefined); }
  function paste(index: number, event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData('text').trim().toLowerCase().split(/\s+/);
    if (pasted.length < 2) return;
    event.preventDefault();
    edit(old => old.map((word, n) => n >= index && n - index < pasted.length ? pasted[n - index]! : word));
  }
  async function submit() {
    if (!valid || c.authBusy) return;
    setError('');
    try {
      if (unclaimed) await c.importAccount(phrase);
      else setFull((await c.restoreAccount(phrase))?.devices);
    } catch (cause) {
      if (!unclaimed && cause && typeof cause === 'object' && 'code' in cause && cause.code === 'ACCOUNT_NOT_FOUND') { setUnclaimed(true); return; }
      setError(failureText(cause));
    }
  }
  async function remove(device: Device) {
    if (c.authBusy) return;
    setError(''); setRemoving(device.id);
    try { setFull((await c.removeLoginDevice(phrase, device.id))?.devices); }
    catch (cause) { setError(failureText(cause)); }
    finally { setRemoving(undefined); }
  }
  /** The paste zone is a real field, so ⌘V / Ctrl+V lands without clipboard permission; typing there starts the first empty cell. */
  function intoZone(value: string) {
    const typed = value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!typed.length) return;
    if (typed.length > 1) { edit(old => old.map((word, n) => typed[n] ?? word)); return; }
    const at = Math.max(0, phrase.findIndex(word => !word));
    edit(old => old.map((word, n) => n === at ? typed[0]! : word));
    requestAnimationFrame(() => zone.current?.closest('form')?.querySelectorAll<HTMLInputElement>('[data-word-grid] input')[at]?.focus());
  }
  const zone = useRef<HTMLInputElement>(null);
  const action = unclaimed ? t('extension.copy.createWithPhrase') : t('extension.copy.signIn');
  return <Step title={t('extension.copy.restoreTitle')} onSubmit={() => void submit()} footer={<Button type="submit" variant="primary" size="lg" loading={c.authBusy} loadingLabel={unclaimed ? t('common.working') : t('extension.copy.signingIn')} disabled={!valid}><Roll k={action}>{action}</Roll></Button>}>
    <SignedOutNotice c={c} />
    <label className={o.paste} data-disabled={c.authBusy || undefined}>
      <span className={o.pasteIcon} aria-hidden="true"><ClipboardPaste size={16} /></span>
      <strong>{t('extension.copy.pastePhrase')}</strong>
      <kbd aria-hidden="true">{/Mac/i.test(navigator.userAgent) ? '⌘V' : 'Ctrl V'}</kbd>
      <input ref={zone} className={o.pasteInput} aria-label={t('extension.copy.pastePhrase')} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus disabled={c.authBusy} value=""
        onPaste={event => { event.preventDefault(); intoZone(event.clipboardData.getData('text')); }} onChange={event => intoZone(event.target.value)} />
    </label>
    <div className={o.sheet}>
      <div className={o.sheetHead}>
        <span className={o.sheetCount} data-complete={valid || undefined}><b><Count value={filled} /></b> / 12</span>
        {phrase.some(Boolean) && !c.authBusy && <Button size="sm" variant="quiet" className={o.sheetClear} onClick={() => edit(() => Array(12).fill(''))}>{t('extension.copy.clearPhrase')}</Button>}
      </div>
      <div className={o.wordGrid} data-word-grid>{phrase.map((word, index) => <WordInput key={index} number={index + 1} label={t('extension.dynamic.wordNumber', { number: index + 1 })} invalid={!possible(word)} value={word} disabled={c.authBusy} onPaste={event => paste(index, event)} onValue={value => edit(old => old.map((item, n) => n === index ? value : item))} />)}</div>
    </div>
    {unclaimed && <div className={o.warning} role="status"><ShieldAlert size={16} aria-hidden="true" /><p>{t('extension.copy.phraseNoAccount')}</p>
      <HelpTip label={t('extension.copy.phraseSafety')} content={t('extension.copy.importRisk')} className={o.help} />
    </div>}
    {full && <>
      <div className={o.warning} role="status"><Laptop size={16} aria-hidden="true" /><p>{t('extension.dynamic.devicesFull', { count: full.length })}</p></div>
      <SettingGroup label={t('extension.copy.devices')}>
        {full.map(device => <div key={device.id} className={r.row}>
          <span className={r.icon} aria-hidden="true"><Laptop size={16} /></span>
          <span className={r.text}><strong>{device.label}</strong><small>{t('extension.dynamic.deviceAdded', { date: pastTime(device.createdAt, localeOrEnglish(c.locale), c.now) })}</small></span>
          <Button size="sm" loading={removing === device.id} loadingLabel={t('common.working')} disabled={c.authBusy} aria-label={`${t('extension.copy.removeAndSignIn')} ${device.label}`} onClick={() => void remove(device)}>{t('extension.copy.removeAndSignIn')}</Button>
        </div>)}
      </SettingGroup>
    </>}
    {error && <p className={edge.error} role="alert">{text(error)}</p>}
  </Step>;
}

/** Six visible digits, entered once; the person sees exactly what they chose. */
function PasswordSetup({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const text = useText();
  const [pin, setPin] = useState('');
  const [error, setError] = useTextState();
  async function submit() {
    if (pin.length < PIN_LENGTH || c.authBusy) return;
    setError(''); try { await c.setPassword(pin); } catch (cause) { setError(failureText(cause)); }
  }
  return <Step title={t('extension.copy.passwordTitle')} help={{ label: t('extension.copy.passwordHelpLabel'), content: `${t('extension.copy.passwordHint')}\n${t('extension.copy.passwordHelp')}` }} onSubmit={() => void submit()}
    footer={<Button type="submit" variant="primary" size="lg" loading={c.authBusy} loadingLabel={t('common.working')} disabled={pin.length < PIN_LENGTH}>{t(c.flow === 'restore' ? 'extension.copy.signIn' : 'extension.copy.createAccount')}</Button>}>
    <div className={o.pinBlock}>
      <PinInput outlined reveal aria-label={t('extension.copy.password')} aria-invalid={Boolean(error)} aria-describedby={error ? 'pin-error' : undefined} autoComplete="off" autoFocus value={pin} disabled={c.authBusy} onValueChange={value => { setPin(value); setError(''); }} />
      {error && <p id="pin-error" className={edge.error} role="alert">{text(error)}</p>}
    </div>
  </Step>;
}

/** The last step shows the card teammates will see: the name updates as it is typed, and the face is the stable default for this
    account until another preset is picked. Saving sends the name first; a picked face follows, and if only that fails the name stays
    saved, setup continues and a notice says the avatar can be retried in Settings. */
function Nickname({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const text = useText();
  const accountId = c.data.self;
  const initial = defaultAvatar(accountId) ?? avatarPath('robot');
  const [name, setName] = useState('');
  const [face, setFace] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TextValue>('');
  const invalid = characterLength(name.trim()) > NICKNAME_LENGTH ? t('extension.copy.nicknameLimit') : '';
  async function submit() {
    if (busy || invalid || !name.trim()) return;
    setBusy(true); setError('');
    const live = c.live;
    try {
      await live.command('profile', { name: name.trim() });
    } catch (cause) { setError(failureText(cause, 'extension.copy.profileSaveFailed')); setBusy(false); return; }
    if (face !== initial) {
      try { await live.command('avatar', { accountId, data: await presetAvatarData(face) }); }
      catch { c.setNotice(uiMessage('extension.copy.avatarRetryLater')); }
    }
    setBusy(false);
    if (c.data.pendingInvite) c.openInvitation();
    else c.go('chat');
  }
  const shown = name.trim() || t('extension.copy.namePreview');
  return <Step title={t('extension.copy.seenAsTitle')} onSubmit={() => void submit()} footer={<Button type="submit" variant="primary" size="lg" loading={busy} loadingLabel={t('common.working')} disabled={!name.trim() || Boolean(invalid)}>{t('extension.copy.finishSetup')}</Button>}>
    <div className={o.card} aria-hidden="true">
      <Avatar name={shown} fallbackLabel={shown} src={face} shape="circle" className={o.cardFace} />
      <span className={o.cardText}><strong data-empty={!name.trim() || undefined}>{shown}</strong>{c.me.walletAddress && <small>{shortAccountAddress(c.me.walletAddress)}</small>}</span>
    </div>
    <Field label={t('extension.copy.nickname')} error={invalid}>{props => <Input {...props} required autoFocus placeholder={t('extension.copy.yourName')} value={name} disabled={busy} onChange={event => { setName(event.target.value); setError(''); }} />}</Field>
    <div className={o.faces}>
      <span className={o.facesLabel}>{t('extension.copy.avatar')}</span>
      <AvatarStrip value={face} disabled={busy} onChange={setFace} />
    </div>
    {error && <p className={edge.error} role="alert">{text(error)}</p>}
  </Step>;
}

export function Onboarding({ c }: { c: TabtalkController }) {
  const t = useTranslations();
  const back = c.working ? undefined : onboardingBack(c.screen);
  const shell = useRef<HTMLElement>(null);
  const wasRunning = useRef(false);
  useEffect(() => {
    if (c.working) { wasRunning.current = true; return; }
    if (wasRunning.current) { wasRunning.current = false; shell.current?.querySelector<HTMLElement>('[data-step-heading]')?.focus({ preventScroll: true }); }
  }, [c.working]);
  return <section ref={shell} className={o.shell} data-screen={c.working ? 'working' : c.screen} aria-label={t('extension.copy.onboardingSteps')}>
    <header className={o.header}>
      {back ? <Action label={t('common.back')} onClick={() => c.go(back)}><ArrowLeft /></Action> : <Brand />}
      <span className={o.headerTools}><AppearanceSetting compact /><LanguageSetting compact /></span>
    </header>
    <Steps c={c} />
    {c.working && <div className={o.body}><Working c={c} /></div>}
    {/* The step stays mounted underneath so a failed request returns to the same answers and error. */}
    <div className={o.body} key={c.screen} hidden={Boolean(c.working)} data-tabtalk-panel-scroll>
      {c.screen === 'welcome' ? <Welcome c={c} />
        : c.screen === 'new-account' ? <NewPhrase c={c} />
        : c.screen === 'confirm-phrase' ? <ConfirmPhrase key={`${c.flow}:${c.phrase.join(' ')}`} c={c} />
        : c.screen === 'restore' ? <RestorePhrase c={c} />
        : c.screen === 'password' ? <PasswordSetup c={c} />
        : <Nickname c={c} />}
    </div>
  </section>;
}
