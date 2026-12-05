import { SECOND_MS } from '@tabtalk/shared/units';
import type { PagePerson,PageUp } from '../runtime/browser/page-protocol';
import { defaultSignalSettings,isEmote,normalizeSignalSettings,SIGNAL_TTL,type ReceivedSignal,type SignalKind,type SignalSettings,type SignalTarget } from '../runtime/annotations/signals';
import { Wheel,EmoteStage,spawnPing,signalArtCss,createSignalManifest,WHEEL } from '@tabtalk/shared/signal-art';
import { scanning } from './page-text';
import { captureSignalTarget,resolveSignalSpot,spotAlive,type SignalSpot } from './signal-targets';
import { randomId } from './text.ts';
import { paletteCss } from './palette';

/** A shown signal is checked this often; one not found looks again only after the page changed. */
const RELOCATE_MS = 500;
/** Looking again takes at most one part in this many of the main thread. */
const SCAN_SHARE = 20;
/** Holding still this long opens the wheel; moving this far opens it at once. */
const HOLD_MS = 180;
const DRAG_PX = 8;
/** Fields keep their own Alt-drag. Anything else can start a signal, a chart canvas included: its anchors never read
 * the canvas, so a press there points at the chart area, or at the page when the chart is not known. */
/** A replayed signal on a page that just opened: it may still be rendering the spot, so wait this long before showing it as a card. */
const REPLAY_WAIT_MS = 2_000, REPLAY_RETRY_MS = 250;
/** A replay was asked for, so it stays a little longer than a live signal. */
const REPLAY_SHOW_MS = 4_000;
const blockedStart = 'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],tabtalk-page-layer';
const startable = (hit: Element | null): hit is Element => Boolean(hit && !hit.closest(blockedStart));

const sizes = { sm: 0.8, md: 1, lg: 1.2 };
/** x/y is the press point; cx/cy the drawn wheel centre, which picks measure from; still marks a hold-opened wheel the pointer has not left yet. */
type Gesture = { pointer: number; control: boolean; x: number; y: number; cx: number; cy: number; lx: number; ly: number; active: boolean; still: boolean };
/**
 * `card`: the reminder card in the bottom-right tray, for a received emote (always) and for a received signal that has no spot on screen;
 * `go` on it scrolls to a spot that exists but is off screen. A signal shown at its spot has no visible card.
 */
type Effect = { root: HTMLElement; abort: AbortController; timer: ReturnType<typeof setTimeout>; spot?: SignalSpot; local?: { x: number; y: number }; target: SignalTarget; card?: HTMLElement; go?: HTMLButtonElement; emote: boolean; carded?: boolean; owner: string; clip?: IntersectionObserver; clipped?: boolean; offscreen?: boolean };
/** A card held under the pointer stays; it leaves this long after the pointer does. */
const CARD_LINGER_MS = 1_500;
/** The fade a card takes on its way out. */
const CARD_FADE_MS = 200;

export function createSignals(send: (message: PageUp) => void, base: string, onPageChange: (listener: () => void) => () => void) {
  const manifest = createSignalManifest(base);
  const host = document.createElement('tabtalk-page-layer');
  host.setAttribute('data-signals', '');
  // The top layer, above danmaku at any area size, so a reminder card can always be read and pressed.
  host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483647!important;';
  const shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = paletteCss + signalArtCss + `
    :host { color-scheme: dark; --ui-text-secondary:var(--ui-dark-text-secondary); }
    .notice { font: 12px/18px var(--ui-font-sans); color: var(--pl-signal-ink); background: var(--pl-signal-surface); border:0; border-radius:var(--ui-radius-s);corner-shape:var(--ui-corner-shape); }
    button:focus-visible { outline:var(--ui-focus-width) solid var(--pl-signal-ink);outline-offset:var(--ui-focus-offset); }
    .notice { position: fixed; right: 16px; top: 16px; width: 24px; height: 24px; padding: 0; text-align: center; line-height: 24px; pointer-events: auto; }
    .static-art { position: absolute; width: var(--size); height: var(--size); left: calc(var(--size) * -.5); top: calc(var(--size) * -.5); object-fit: contain; }
    .carded { visibility: hidden; }
    /* Reminder cards: bottom right, where prices, the chart and the latest trades are least likely to be; newest at the bottom, older ones
       pushed up, at most three. Who and what on the card itself; Go when the spot exists but is off screen. */
    #tray { position: fixed; right: 16px; bottom: 16px; display: flex; flex-direction: column; align-items: stretch; gap: 8px; width: min(264px, calc(100vw - 32px)); pointer-events: none; }
    .card { display: flex; align-items: center; gap: 10px; box-sizing: border-box; min-height: 52px; padding: 8px 8px 8px 10px; border-radius: var(--ui-radius-m); corner-shape: var(--ui-corner-shape); background: var(--pl-signal-surface); color: var(--pl-signal-ink); box-shadow: 0 0 0 1px color-mix(in srgb, var(--pl-signal-line) 45%, transparent), 0 8px 24px var(--pl-signal-drop); font: 12px/16px var(--ui-font-sans); pointer-events: auto; animation: card-in .22s cubic-bezier(.2, .8, .2, 1); transition: opacity ${CARD_FADE_MS}ms ease-in, translate ${CARD_FADE_MS}ms ease-in; }
    .card[hidden] { display: none; }
    .card.leaving { opacity: 0; translate: 8px 0; }
    .card img { flex-shrink: 0; width: 32px; height: 32px; object-fit: contain; }
    .card-body { display: flex; flex-direction: column; flex: 1; min-width: 0; }
    .card-body b, .card-body span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .card-body b { font-size: 13px; line-height: 18px; font-weight: 600; }
    .card-body span { color: var(--pl-signal-line); }
    .card .go { flex-shrink: 0; height: 32px; padding: 0 12px; border: 0; border-radius: var(--ui-radius-pill); background: var(--pl-signal-ink); color: var(--pl-signal-surface); font: 600 12px/1 var(--ui-font-sans); cursor: pointer; }
    .card .go:hover { background: color-mix(in srgb, var(--pl-signal-ink) 85%, var(--pl-signal-surface)); }
    .card .go[hidden] { display: none; }
    @keyframes card-in { from { opacity: 0; translate: 0 8px; } }
    @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } .ping .ring { display:none; } .ping .art, .ping .pop, .ping .tag, .ping .art img { opacity: 1 !important; transform: none !important; translate: none !important; } }
  `;
  const layer = document.createElement('div'); layer.id = 'pings';
  const emotes = document.createElement('div'); emotes.id = 'emotes';
  const tray = document.createElement('div'); tray.id = 'tray';
  const notice = document.createElement('div'); notice.className = 'notice'; notice.hidden = true; notice.setAttribute('role', 'status');
  const makeWheel = (id: string) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = id; svg.setAttribute('viewBox', '-300 -300 600 600'); svg.setAttribute('aria-hidden', 'true');
    return svg;
  };
  const wheelSvg = makeWheel('wheel');
  shadow.append(style, layer, emotes, tray, wheelSvg, notice);
  document.documentElement.append(host);
  function syncHostZoom() {
    // CSS zoom on the root scales fixed descendants too. Pointer coordinates and
    // innerWidth already use browser CSS pixels; never compensate devicePixelRatio.
    const zoom = Number.parseFloat(getComputedStyle(document.documentElement).zoom);
    host.style.setProperty('zoom', String(Number.isFinite(zoom) && zoom > 0 ? 1 / zoom : 1), 'important');
  }
  syncHostZoom();
  const listeners = new AbortController();
  const stage = new EmoteStage(emotes);
  let settings: SignalSettings = { ...defaultSignalSettings };
  let labels: Record<string, string> = {};
  let enabled = false, suspended = false, disposed = false;
  let gesture: Gesture | undefined;
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  let clickTimer: ReturnType<typeof setTimeout> | undefined;
  let suppressClick = false, menuSwallow = false;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  let swallow: number | undefined;
  let audio: HTMLAudioElement | undefined;
  let tick: HTMLAudioElement | undefined;
  let lastSound = -Infinity, lastTick = -Infinity;
  const effects: Effect[] = [];
  let frame: number | undefined, relocating: ReturnType<typeof setTimeout> | undefined;
  let pageChanged = false, searchAllowedAt = 0;
  const stopWatching = onPageChange(() => { pageChanged = true; });
  const pending = new Map<string, ReturnType<typeof setTimeout>>();
  const seen = new Map<string, number>();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const text = (key: string) => labels[key] ?? '';
  // Visible is enough: the page only gains focus after pointerdown, and typing in the side panel blurs it while
  // the page stays in view. The background still requires the focused window's active tab for every send and delivery.
  const showable = () => !suspended && !disposed && document.visibilityState === 'visible';
  const pressable = () => enabled && showable();
  const wheelScale = () => parseFloat(wheelSvg.style.width) / WHEEL.size;
  const release = (item: HTMLAudioElement | undefined) => { if (item) { item.pause(); item.removeAttribute('src'); item.load(); } };
  const stopAudio = () => { release(audio); release(tick); audio = tick = undefined; };
  function sound(url: string, vary = true) {
    if (!settings.sound || settings.volume === 0) return;
    // Hover ticks and signal sounds play on separate channels, so a tick never swallows the signal.
    const now = performance.now();
    if (now - (vary ? lastSound : lastTick) < 100) return;
    if (vary) { lastSound = now; release(audio); release(tick); tick = undefined; } else { lastTick = now; release(tick); }
    try {
      const item = new Audio(url); item.volume = settings.volume / 100;
      // A ±3% pitch offset keeps repeats from sounding stamped.
      if (vary) { item.preservesPitch = false; item.playbackRate = 1 + (Math.random() * 2 - 1) * 0.03; audio = item; } else tick = item;
      void item.play().catch(() => {});
    } catch { /* Playback can be denied by the host. */ }
  }
  function centerText(key: string) {
    const label = wheelSvg.querySelector('.centerTxt');
    if (label) label.textContent = text(key);
    const back = wheelSvg.querySelector('.backTxt');
    if (back) back.textContent = text('cancel');
  }
  /** One wheel: each slot holds the signal or emote the user put there. */
  const wheel = new Wheel(wheelSvg, '', index => {
    const entry = settings.wheel[index];
    if (entry) centerText(isEmote(entry) ? labels[`emote_${entry}`] ? `emote_${entry}` : 'emote' : entry);
    sound(manifest.tickSound, false);
  });
  const icon = (entry: string) => (isEmote(entry) ? manifest.emotes : manifest.pings).find(item => item.id === entry)?.icon ?? '';
  const fill = () => wheel.setItems(settings.wheel.map(entry => ({ key: entry, icon: icon(entry) })));
  fill();
  function cancel() { gesture = undefined; clearTimeout(holdTimer); wheel.cancel(); }
  function toast(key: string) {
    clearTimeout(noticeTimer); notice.textContent = '!'; notice.title = text(key); notice.setAttribute('aria-label', text(key)); notice.hidden = false;
    noticeTimer = setTimeout(() => { notice.hidden = true; }, 2200);
  }
  function remove(effect: Effect) {
    if (!effects.includes(effect)) return;
    effect.abort.abort(); clearTimeout(effect.timer); effect.clip?.disconnect();
    if (effect.emote) stage.clear(effect.owner);
    effect.root.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    effect.root.remove(); effect.card?.remove(); effects.splice(effects.indexOf(effect), 1);
  }
  /** Time is up: a card on screen fades out first, anything else goes at once. */
  function retire(effect: Effect) {
    if (!effects.includes(effect)) return;
    if (!effect.card || effect.card.hidden || motion.matches) { remove(effect); return; }
    effect.card.classList.add('leaving');
    clearTimeout(effect.timer); effect.timer = setTimeout(() => remove(effect), CARD_FADE_MS);
  }
  /** Who and what, as a card in the tray: the signal's or emote's own art, the sender's name, and what it is. */
  function makeCard(effect: Effect, art: string, name: string, what: string, go: boolean) {
    const card = document.createElement('div'); card.className = 'card'; card.setAttribute('role', 'status');
    const image = document.createElement('img'); image.src = art; image.alt = '';
    const body = document.createElement('div'); body.className = 'card-body';
    const who = document.createElement('b'); who.textContent = name; // never HTML: the name comes from another machine
    const label = document.createElement('span'); label.textContent = what;
    if (name) body.append(who);
    body.append(label);
    card.append(image, body);
    if (go) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'go'; button.hidden = true; button.textContent = text('go');
      button.addEventListener('click', event => {
        if (event.isTrusted === false) return;
        event.preventDefault(); event.stopPropagation();
        reveal(effect);
      }, { signal: effect.abort.signal });
      card.append(button); effect.go = button;
    }
    // Under the pointer it stays, so Go can be read and pressed; it leaves a moment after the pointer does.
    card.addEventListener('pointerenter', () => { clearTimeout(effect.timer); card.classList.remove('leaving'); }, { signal: effect.abort.signal });
    card.addEventListener('pointerleave', () => { clearTimeout(effect.timer); effect.timer = setTimeout(() => retire(effect), CARD_LINGER_MS); }, { signal: effect.abort.signal });
    tray.append(card); effect.card = card;
    return card;
  }
  function position(effect: Effect) {
    if (effect.local) {
      effect.root.style.left = `${effect.local.x}px`; effect.root.style.top = `${effect.local.y}px`;
      return;
    }
    if (effect.emote) return;
    const spot = effect.spot, rect = spot?.box.getBoundingClientRect();
    const located = spot && rect && rect.width > 0 && rect.height > 0;
    const px = located ? rect.left + rect.width * spot.x : 0;
    const py = located ? rect.top + rect.height * spot.y : 0;
    const offscreen = Boolean(located && (effect.clipped || px < 0 || py < 0 || px > innerWidth || py > innerHeight));
    if (located && !offscreen) { effect.root.style.left = `${Math.max(32, Math.min(innerWidth - 32, px))}px`; effect.root.style.top = `${Math.max(32, Math.min(innerHeight - 64, py))}px`; }
    // Not found, or found off screen: the card says who and what; Go scrolls to a spot that exists. Nothing is clamped to an edge.
    const carded = !located || offscreen;
    if (effect.carded === carded && effect.offscreen === offscreen) return;
    effect.carded = carded; effect.offscreen = offscreen;
    effect.root.classList.toggle('carded', carded);
    if (effect.card) { effect.card.hidden = !carded; effect.card.classList.remove('leaving'); }
    if (effect.go) effect.go.hidden = !offscreen;
  }
  /** Set a received signal's spot. A spot scrolled out of an inner list counts as off screen, whatever its coordinates. */
  function place(effect: Effect, spot: SignalSpot | undefined) {
    effect.spot = spot; effect.clipped = false; effect.clip?.disconnect(); effect.clip = undefined;
    let box = spot && ('tagName' in spot.box ? spot.box : spot.box.startContainer.parentElement);
    while (box && !box.getBoundingClientRect().width) box = box.parentElement;
    if (!box) return;
    effect.clip = new IntersectionObserver(entries => { effect.clipped = !entries.at(-1)!.isIntersecting; });
    effect.clip.observe(box);
  }
  const received = () => effects.filter(effect => !effect.local && !effect.emote && effect.target.kind !== 'page');
  /** Layout moves without any event a page script can hear, so a shown signal is measured every frame. It lives seconds. */
  function follow() {
    frame = undefined;
    const list = received();
    if (!list.length || !showable()) return;
    for (const effect of list) position(effect);
    frame = requestAnimationFrame(follow);
  }
  /** Spots that went away, and spots not found while the page changes, within the search budget. */
  function relocate() {
    relocating = undefined;
    const list = received();
    if (!list.length || !showable()) return;
    for (const effect of list) if (effect.spot && !spotAlive(effect.spot)) { place(effect, undefined); pageChanged = true; }
    const lost = list.filter(effect => !effect.spot), now = performance.now();
    if (lost.length && pageChanged && now >= searchAllowedAt) {
      pageChanged = false;
      scanning(() => { for (const effect of lost) place(effect, resolveSignalSpot(effect.target)); });
      const end = performance.now();
      searchAllowedAt = end + (end - now) * SCAN_SHARE;
    }
    relocating = setTimeout(relocate, RELOCATE_MS);
  }
  function play(kind: SignalKind, target: SignalTarget, emote: string | undefined, author: PagePerson, duration = 3000, local?: { x: number; y: number }) {
    if (!showable()) return;
    syncHostZoom();
    const emoteDef = emote ? manifest.emotes.find(item => item.id === emote) : undefined;
    if (emote && !emoteDef) return;
    const ping = manifest.pings.find(item => item.id === kind);
    if (!ping) return;
    while (effects.length >= 3) remove(effects[0]!);
    const owner = randomId();
    const abort = new AbortController();
    let root: HTMLElement | undefined;
    const effect: Effect = { root: undefined as unknown as HTMLElement, abort, timer: setTimeout(() => retire(effect), local && emoteDef && !motion.matches ? 10_000 : duration), local, target, emote: Boolean(emoteDef), owner };
    if (emoteDef && !local) {
      // A teammate's emote is a card: who sent which, in the tray, never over the top of the page.
      root = makeCard(effect, emoteDef.image, author.name, labels[`emote_${emoteDef.id}`] ?? text('emote'), false);
      sound(emoteDef.sound);
    } else if (emoteDef && local) {
      const size = 110 * sizes[settings.emoteSize];
      if (!motion.matches) {
        stage.spawn(owner, emoteDef.image, local.x, local.y, { sizePx: size, onReady: () => {
          // Local playback gets its full visible lifetime once the art has loaded.
          if (!effect.abort.signal.aborted) { clearTimeout(effect.timer); effect.timer = setTimeout(() => remove(effect), duration); }
        } });
        root = emotes.lastElementChild as HTMLElement;
      } else {
        root = document.createElement('div'); root.className = 'emote';
        root.style.left = `${local.x}px`; root.style.top = `${local.y}px`; root.style.setProperty('--size', `${size}px`);
        const img = document.createElement('img'); img.className = 'static-art'; img.src = emoteDef.image; img.alt = text('emote');
        root.append(img); emotes.append(root);
      }
      sound(emoteDef.sound);
    } else {
      root = spawnPing(layer, ping, local?.x ?? innerWidth - 32, local?.y ?? 48, { sizePx: 110 * sizes[settings.size], durationS: duration / SECOND_MS, keep: true, tag: author.name ? { name: author.name, color: 0 } : undefined });
      // Hidden until the signal turns out to have no spot on screen.
      if (!local) makeCard(effect, ping.icon, author.name, text(kind), target.kind !== 'page').hidden = true;
      sound(ping.sound);
    }
    effect.root = root;
    effects.push(effect);
    // A new signal is the one search that does not wait for the budget.
    if (!local && !emoteDef && target.kind !== 'page') place(effect, resolveSignalSpot(target));
    position(effect);
    if (received().includes(effect)) {
      frame ??= requestAnimationFrame(follow);
      relocating ??= setTimeout(relocate, RELOCATE_MS);
    }
    return effect;
  }
  function reveal(effect: Effect) {
    position(effect);
    const box = effect.spot?.box;
    const anchor = box && ('tagName' in box ? box : box.startContainer.parentElement);
    anchor?.scrollIntoView({ block: 'center', behavior: motion.matches ? 'instant' : 'smooth' });
  }
  /** The shortcut is the exact set of modifiers held: Alt alone and Alt + Shift are different shortcuts. */
  function held(event: { altKey: boolean; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) {
    const key = settings.key;
    return !event.metaKey && event.altKey === key.includes('Alt') && event.shiftKey === key.includes('Shift') && event.ctrlKey === key.includes('Control');
  }
  function armClickSuppression() {
    suppressClick = true; clearTimeout(clickTimer);
    clickTimer = setTimeout(() => { suppressClick = false; }, 0);
  }
  /**
   * Opens the wheel on the press point. Near an edge only the centre core is kept on screen and the ring may run
   * past the edge, so a drag toward the page still leaves the core right away. Picks are measured from the centre
   * that is drawn, so the highlighted slice is always the one in the pointer's direction on screen.
   */
  function activate(g: Gesture, held: boolean) {
    g.active = true; g.still = held; clearTimeout(holdTimer);
    const size = Math.min(WHEEL.size * sizes[settings.wheelSize], Math.max(1, Math.min(innerWidth, innerHeight) - 16) * WHEEL.size / (WHEEL.outerR * 2));
    const core = WHEEL.innerR * size / WHEEL.size + 8;
    g.cx = Math.max(core, Math.min(innerWidth - core, g.x));
    g.cy = Math.max(core, Math.min(innerHeight - core, g.y));
    centerText(''); wheel.setSize(size); wheel.open(g.cx, g.cy);
    // A hold near an edge opens with the pointer off-centre; nothing is picked until it moves.
    if (!held) track(g, g.lx, g.ly);
  }
  function track(g: Gesture, x: number, y: number) {
    g.lx = x; g.ly = y;
    if (g.still && Math.hypot(x - g.x, y - g.y) >= DRAG_PX) g.still = false;
    const px = g.still ? g.cx : x, py = g.still ? g.cy : y;
    wheel.move(px, py);
    if (Math.hypot(px - g.cx, py - g.cy) < WHEEL.innerR * wheelScale()) centerText('');
  }
  /** Ends the gesture but keeps swallowing this press, so its release cannot fall through as a modified click. */
  function abandon() {
    if (gesture?.active) swallow = gesture.pointer;
    cancel();
  }
  /** Sends what the wheel shows at x/y; the centre sends nothing. */
  function commit(g: Gesture, x: number, y: number) {
    armClickSuppression();
    if (!pressable()) { cancel(); return; }
    const selection = g.still ? null : wheel.release(x, y);
    cancel(); if (!selection) return;
    const emote = isEmote(selection.key) ? selection.key : undefined;
    const kind = emote ? 'attention' : selection.key as SignalKind;
    const requestId = randomId();
    // Read the page once, at release: the wheel is closed and the press point still shows what was meant.
    const target = captureSignalTarget(g.x, g.y);
    play(kind, target, emote, { name: '' }, 3000, { x: g.x, y: g.y });
    const timer = setTimeout(() => { pending.delete(requestId); if (pressable()) toast('failed'); }, 10_000);
    pending.set(requestId, timer);
    try { send({ type: 'signal-send', requestId, kind, target, ...(emote ? { emote } : {}) }); }
    catch { result(requestId, false); }
  }
  const consume = (event: Event) => { event.preventDefault(); event.stopImmediatePropagation(); };
  // Window capture runs before any listener the page puts on the document or its elements,
  // so a page that stops pointer events for its own drag handling cannot starve the wheel.
  const early = { signal: listeners.signal, capture: true, passive: true };
  const blocking = { signal: listeners.signal, capture: true, passive: false };
  window.addEventListener('pointerdown', event => {
    if (event.isTrusted === false) return;
    if (!pressable() || (event.button !== 0 && !(event.button === 2 && event.ctrlKey)) || !event.isPrimary || event.pointerType === 'touch') return;
    syncHostZoom();
    if (!held(event) || event.composedPath().includes(host)) return;
    if (!startable(document.elementFromPoint(event.clientX, event.clientY))) return;
    // Reserve native drag/context-menu handling while the recognized gesture is pending.
    cancel(); swallow = undefined;
    const g: Gesture = { pointer: event.pointerId, control: event.ctrlKey, x: event.clientX, y: event.clientY, cx: event.clientX, cy: event.clientY, lx: event.clientX, ly: event.clientY, active: false, still: false };
    gesture = g;
    // Holding still opens the wheel too, so the choices are visible before picking a direction.
    holdTimer = setTimeout(() => { if (gesture === g && !g.active && pressable()) activate(g, true); }, HOLD_MS);
  }, early);
  window.addEventListener('pointermove', event => {
    if (event.isTrusted === false) return;
    const g = gesture;
    if (swallow === event.pointerId && !g) { consume(event); return; }
    if (!g || event.pointerId !== g.pointer) return;
    if (!pressable()) { abandon(); return; }
    if (!(event.buttons & (g.control ? 3 : 1))) {
      // The release happened where this page could not see it (the side panel, outside the window): it still
      // counts as a release, at the last position the wheel saw.
      if (g.active) { consume(event); commit(g, g.lx, g.ly); } else cancel();
      return;
    }
    // The modifier only starts the gesture; once the wheel is open, letting go of it early must not lose the pick.
    if (!g.active && !held(event)) { cancel(); return; }
    // A second button during a left-button gesture cancels, as right-click does on a game ping wheel.
    if (!g.control && event.buttons & 2) { menuSwallow = true; abandon(); consume(event); return; }
    if (!g.active && Math.hypot(event.clientX - g.x, event.clientY - g.y) < DRAG_PX) return;
    g.lx = event.clientX; g.ly = event.clientY;
    if (!g.active) activate(g, false);
    consume(event);
    track(g, event.clientX, event.clientY);
  }, blocking);
  window.addEventListener('pointerup', event => {
    if (event.isTrusted === false) return;
    const g = gesture;
    if (swallow === event.pointerId && !g) { swallow = undefined; consume(event); armClickSuppression(); return; }
    if (!g || event.pointerId !== g.pointer) return;
    if (!g.active) { cancel(); return; }
    consume(event);
    track(g, event.clientX, event.clientY);
    commit(g, g.still ? g.cx : event.clientX, g.still ? g.cy : event.clientY);
  }, blocking);
  window.addEventListener('click', event => {
    if (event.isTrusted === false) return;
    if (!suppressClick) return;
    suppressClick = false; consume(event);
  }, blocking);
  window.addEventListener('contextmenu', event => {
    if (event.isTrusted === false) return;
    if (!gesture?.active && !gesture?.control && !suppressClick && !menuSwallow) return;
    menuSwallow = false; consume(event);
  }, blocking);
  window.addEventListener('keydown', event => { if (event.isTrusted === false) return; if (event.key === 'Escape' && gesture) abandon(); }, early);
  window.addEventListener('keyup', event => { if (event.isTrusted === false) return; if (gesture && !gesture.active && !held(event)) cancel(); }, early);
  window.addEventListener('pointercancel', event => { if (event.isTrusted === false) return; cancel(); }, early);
  window.addEventListener('dragstart', event => { if (event.isTrusted === false) return; if (gesture) consume(event); }, blocking);
  window.addEventListener('selectstart', event => { if (event.isTrusted === false) return; if (gesture) event.preventDefault(); }, blocking);
  const removeLocal = () => { for (const effect of [...effects]) if (effect.local) remove(effect); };
  // Live pages scroll their own lists all the time; a local effect stays for those, and goes when the page itself scrolls.
  window.addEventListener('scroll', event => { if (event.target === document || event.target === document.documentElement || event.target === window) removeLocal(); }, { signal: listeners.signal, capture: true, passive: true });
  window.addEventListener('resize', () => {
    cancel(); syncHostZoom(); removeLocal(); pageChanged = true;
    for (const effect of effects) position(effect);
  }, { signal: listeners.signal });
  // Focus moving to the side panel blurs the page; shown signals stay, only a gesture in progress ends.
  window.addEventListener('blur', () => abandon(), { signal: listeners.signal });
  window.addEventListener('pagehide', clear, { signal: listeners.signal });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') clear(); }, { signal: listeners.signal });
  motion.addEventListener('change', clear, { signal: listeners.signal });

  function clear() {
    cancel(); for (const effect of [...effects]) remove(effect);
    if (frame !== undefined) cancelAnimationFrame(frame);
    clearTimeout(relocating); frame = relocating = undefined; pageChanged = false; searchAllowedAt = 0;
    stage.dispose(); stopAudio();
    for (const timer of pending.values()) clearTimeout(timer);
    pending.clear(); seen.clear(); clearTimeout(noticeTimer); clearTimeout(clickTimer); suppressClick = menuSwallow = false; swallow = undefined; notice.hidden = true;
  }
  function result(requestId: string, ok: boolean, error?: string) {
    // Only the background's localized, bounded message may accompany a failed receipt.
    const timer = pending.get(requestId); if (timer === undefined) return;
    clearTimeout(timer); pending.delete(requestId);
    if (!ok && pressable()) {
      toast('failed');
      if (typeof error === 'string' && error.trim()) { notice.title = error.slice(0, 200); notice.setAttribute('aria-label', notice.title); }
    }
  }
  return {
    configure(on: boolean, next: SignalSettings, nextLabels: Record<string, string>) {
      if (disposed) return;
      const was = enabled;
      cancel(); enabled = on; settings = normalizeSignalSettings(next); labels = nextLabels;
      fill(); centerText('');
      // Only turning off clears: a page where signals stay off may be showing a replay the user just asked for.
      if (!on && was) clear();
      if (!settings.sound) stopAudio();
    },
    receive(item: ReceivedSignal, author: PagePerson) {
      // Lifetime counts from arrival on this device; members' clocks may disagree.
      const now = Date.now(), age = now - item.at;
      if (!pressable() || !Number.isFinite(age) || age >= SIGNAL_TTL || age < -SECOND_MS) return;
      for (const [id, time] of seen) if (now - time > SIGNAL_TTL) seen.delete(id);
      if (seen.has(item.id)) return;
      seen.set(item.id, now);
      play(item.kind, item.target, item.emote, author, Math.max(1, Math.min(3000, SIGNAL_TTL - age)));
    },
    /** Asked for from the chat, on any site, whether or not it shows live signals. */
    async replay(kind: SignalKind, target: SignalTarget, author: PagePerson): Promise<'shown' | 'unavailable'> {
      const deadline = performance.now() + REPLAY_WAIT_MS;
      while (showable() && target.kind !== 'page' && !resolveSignalSpot(target) && performance.now() < deadline) await new Promise(resolve => setTimeout(resolve, REPLAY_RETRY_MS));
      if (!showable()) return 'unavailable';
      const effect = play(kind, target, undefined, author, REPLAY_SHOW_MS);
      if (!effect) return 'unavailable';
      if (effect.offscreen) reveal(effect);
      return 'shown';
    },
    result,
    suspend(on: boolean) { suspended = on; if (on) clear(); },
    clear,
    dispose() { if (disposed) return; disposed = true; clear(); stopWatching(); listeners.abort(); host.remove(); },
  };
}
