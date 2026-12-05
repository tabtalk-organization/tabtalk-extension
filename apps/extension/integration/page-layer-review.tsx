import { MINUTE_MS } from '@tabtalk/shared/units';
import { translator } from '@tabtalk/i18n';
import { startPageLayer } from '../src/page-layer';
import type { CaptureLabels, PageDown, PageUp } from '../src/runtime/browser/page-protocol';
import { defaultSignalSettings, type ReceivedSignal, type SignalKind, type SignalTarget } from '../src/runtime/annotations/signals';
import { reviewStatus } from './review-harness';

/** The page layer on a mock token page, driven by a fake background: `?scene=danmaku|packet|capture|hidden|signals` (`packet`: red packet lines among the rest; `signals`: teammates' reminder cards). */
// Review only: open the layer's shadow root so the page can be inspected.
const attach = Element.prototype.attachShadow;
Element.prototype.attachShadow = function (init) { return attach.call(this, { ...init, mode: 'open' }); };
const params = new URLSearchParams(location.search);
const scene = params.get('scene') ?? 'danmaku';
const t = translator('en');
const root = document.getElementById('root')!;
// `real=1`: like the live sites, the chart is drawn inside an iframe and every trade row is a link split over several nodes.
const real = params.get('real') === '1';
const row = (i: number) => {
  const cells = `<span style="color:${i % 3 ? '#3fbf8a' : '#e5484d'}">${i % 3 ? 'Buy' : 'Sell'}</span><span>${(1200 + i * 37).toLocaleString()}</span>`;
  return real ? `<a href="#trade-${i}" style="display:flex;justify-content:space-between;padding:6px 10px;border-radius:6px;background:#12161b;color:inherit;text-decoration:none">${cells}</a>` : `<div style="display:flex;justify-content:space-between;padding:6px 10px;border-radius:6px;background:#12161b">${cells}</div>`;
};
root.innerHTML = `<header style="height:56px;display:flex;align-items:center;gap:16px;padding:0 20px;border-bottom:1px solid #1d2128"><b style="color:#fff;font-size:16px">币安人生</b><span>$0.004182</span><span style="color:#3fbf8a">+18.2%</span></header>
<main style="display:grid;grid-template-columns:1fr 280px;gap:12px;padding:12px"><div class="chart" style="position:relative;height:420px;border-radius:8px;background:#0f1216;border:1px solid #1d2128">${real ? '<iframe id="f" title="Chart" style="width:100%;height:100%;border:0;display:block"></iframe>' : '<canvas id="c" width="900" height="420" style="width:100%;height:100%"></canvas>'}</div>
<aside style="display:flex;flex-direction:column;gap:6px">${Array.from({ length: 14 }, (_, i) => row(i)).join('')}</aside></main>`;
const frame = document.getElementById('f') as HTMLIFrameElement | null;
if (frame) frame.contentDocument!.body.innerHTML = '<canvas id="c" width="900" height="420" style="width:100%;height:100%"></canvas>';
if (frame) frame.contentDocument!.body.style.margin = '0';
const canvas = (frame?.contentDocument ?? document).getElementById('c') as HTMLCanvasElement; const g = canvas.getContext('2d')!;
g.strokeStyle = '#3fbf8a'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= 900; x += 30) g.lineTo(x, 330 - x * 0.25 - Math.sin(x / 40) * 30); g.stroke();
// Plain pages have no extension origin; packaged files are served from the review root.
const host = globalThis as unknown as { chrome: { runtime?: { getURL?: (path: string) => string } } };
host.chrome.runtime = { ...host.chrome.runtime, getURL: path => new URL(`/${path}`, location.origin).href };
const listeners: ((message: PageDown) => void)[] = [];
const down = (message: PageDown) => listeners.forEach(listener => listener(message));
(window as unknown as { down: typeof down }).down = down;
(window as unknown as { pageUp: PageUp[] }).pageUp = [];
startPageLayer({ postMessage: message => { (window as unknown as { pageUp: PageUp[] }).pageUp.push(message); }, onMessage: { addListener: listener => { listeners.push(listener); } } });
const labels = { you: t('extension.page.you'), member: t('common.member'), packetFrom: t('extension.wallet.packetFrom', { name: '{name}' }), locale: 'zh-CN' };
down({ type: 'config', labels, danmaku: { density: 'high', enabled: true, area: 25, speed: 144, size: 'md', opacity: 90 } });
const people = [{ name: 'Kai' }, { name: 'Robin' }, { name: 'Mia' }];
const lines = ['This candle is wild', 'I am in first', 'Take profit set?', 'Holders climbing fast', 'Waiting for a dip', 'Look at this big order'];
if (scene === 'danmaku' || scene === 'hidden' || scene === 'packet') {
  let n = 0;
  const emit = () => { const i = n++; if (scene === 'packet' && i % 4 === 2) { down({ type: 'danmaku', items: [{ id: `p${i}`, key: 'token:solana:fixture', text: '', packet: true, author: people[i % 3]!, timestamp: Date.now() }] }); return; } down({ type: 'danmaku', items: [{ id: `d${i}`, key: 'token:solana:fixture', text: lines[i % lines.length]!, author: people[i % 3]!, self: i % 4 === 1, timestamp: Date.now() - i * MINUTE_MS, ...(i % 3 === 0 ? { likes: 3 + i } : {}) }] }); };
  for (let i = 0; i < 4; i++) setTimeout(emit, i * 300);
  setInterval(emit, 900);
}
if (scene === 'capture') {
  const shot = document.createElement('canvas'); shot.width = innerWidth * devicePixelRatio; shot.height = innerHeight * devicePixelRatio;
  const s = shot.getContext('2d')!; s.scale(devicePixelRatio, devicePixelRatio); s.fillStyle = '#0b0d10'; s.fillRect(0, 0, innerWidth, innerHeight); s.drawImage(canvas, 12, 69, innerWidth - 316, 420);
  const captureLabels: CaptureLabels = {
    ...Object.fromEntries((['rectangle', 'arrow', 'pen', 'text', 'mosaic', 'undo', 'cancel'] as const).map(key => [key, t(`extension.capture.${key}`)])),
    done: t('extension.capture.addToDraft'), hint: t('extension.capture.hint', { key: '{key}' }), exit: t('common.cancel'),
    copy: t('extension.copy.copy'), copied: t('extension.copy.copied'),
  } as CaptureLabels;
  setTimeout(() => down({ type: 'capture', src: shot.toDataURL('image/png'), labels: captureLabels }), 300);
}
if (scene === 'signals') {
  // Teammates' reminders as cards in the bottom-right tray: an emote, a signal whose spot is off screen (Go), and one with no spot here.
  const signalLabels = Object.fromEntries(['attention', 'danger', 'question', 'watch', 'go', 'failed', 'emote', 'emote_fomo'].map(key => [key, t(`extension.signal.${key}`)]));
  const settings = { ...defaultSignalSettings };
  down({ type: 'signal-config', on: true, settings, labels: signalLabels });
  document.querySelector('main')!.insertAdjacentHTML('beforeend', '<div style="grid-column:1/-1;height:1400px"></div>');
  document.querySelector('main')!.lastElementChild!.insertAdjacentHTML('beforeend', '<div id="far" style="margin-top:1300px;padding:8px 10px;border-radius:6px;background:#12161b">0x51d0…a7e4 · 3.1%</div>');
  const far: SignalTarget = { kind: 'spot', anchors: [{ kind: 'element', tag: 'div', id: 'far', nth: 0, of: 1, x: 0.5, y: 0.5 }] };
  const item = (kind: SignalKind, target: SignalTarget, emote?: string): ReceivedSignal => ({ id: crypto.randomUUID(), teamId: 'fixture', url: location.href, sentAt: Date.now(), at: Date.now(), personId: 'fixture', kind, target, ...(emote ? { emote } : {}) });
  const send = () => {
    down({ type: 'signal', item: item('watch', far), author: { name: 'Kai' } });
    down({ type: 'signal', item: item('question', { kind: 'page' }), author: { name: 'Robin' } });
    down({ type: 'signal', item: item('attention', { kind: 'page' }, 'fomo'), author: { name: 'Mia' } });
  };
  setTimeout(send, 200);
  setInterval(send, 2_800);
}
setTimeout(() => reviewStatus('ready'), 600);
