import { DAY_MS as day, MINUTE_MS } from '@tabtalk/shared/units';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Button } from '@tabtalk/ui/button';
import { TabtalkApp } from '../src/features/tabtalk/app/tabtalk-app';
import type { Message } from '../src/domain/chat/model';
import type { Dataset } from '../src/runtime/composition/dataset';
import { IntegrationIntl } from './intl';
import { tabtalkFixtures } from './fixtures';
import { fixtureState, useFixtureLive } from './fixture-live';
import '@tabtalk/design/fonts.css';
import '../src/styles.css';
import './chat-motion.css';

/** Review page for the chat's own motion: everything here is the production chat, fed local fixtures. */
type Scene = 'send' | 'reading';
const long = Array.from({ length: 10 }, (_, index) => `Line ${index + 1}: a long message for checking where folding, expanding and collapsing leave you.`).join('\n');
function fixture(scene: Scene): Dataset {
  const data = structuredClone(tabtalkFixtures), teamId = `motion-${scene}`;
  data.teams = [{ ...data.teams[0]!, id: teamId, name: 'Motion test squad' }];
  const now = Date.now();
  const message = (id: string, author: string, text: string, ago: number, replyTo?: string): Message => ({ id, teamId, author, text, replyTo, time: '14:32', timestamp: now - ago, status: 'sent' });
  data.messages = scene === 'send' ? [
    message('s0', 'mia', 'Yesterday is here; scrolling history briefly floats the date at the top.', day + MINUTE_MS),
    message('s1', 'robin', 'Send a line and watch it travel from the composer into the chat. You can also select some text and quote it from the menu.', 180_000),
    message('s2', 'mia', long, 120_000),
    message('s3', 'robin', '🔥', 90_000),
    message('s4', 'you', '👀👀', MINUTE_MS),
    message('s5', 'you', 'Unsend the middle one: once it dissolves, the two around it still group together.', 30_000),
    message('s6', 'you', 'The same person\'s third message.', 15_000),
  ] : [
    message('q-origin', 'robin', 'Check the source before the conclusion.\nThis is the earliest original.', day + 600_000),
    message('q-long', 'mia', long, day + 500_000),
    ...Array.from({ length: 18 }, (_, index) => message(`q-${index}`, index % 2 ? 'mia' : 'robin', ['I put the research together.', 'This part needs another check.', 'Read it with the context.', 'Noting it, back to discuss later.'][index % 4]!, day - index * MINUTE_MS)),
    message('q-mid', 'mia', 'This one quotes the earliest line.', 400_000, 'q-origin'),
    ...Array.from({ length: 10 }, (_, index) => message(`r-${index}`, index % 2 ? 'robin' : 'you', ['Keep reading.', 'No conclusions yet.'][index % 2]!, 300_000 - index * 20_000)),
    message('q-fold', 'robin', 'A quoted long message expands once you jump to it.', MINUTE_MS, 'q-long'),
    message('q-far-reply', 'you', 'Tap this quote, then that one: the path is recorded step by step.', 30_000, 'q-mid'),
  ];
  return data;
}

function Stage({ scene, theme, fail }: { scene: Scene; theme: string; fail: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const failing = useRef(fail);
  useEffect(() => { failing.current = fail; }, [fail]);
  useEffect(() => { host.current?.querySelector('[data-tabtalk-app]')?.setAttribute('data-appearance', theme); }, [theme]);
  const live = useFixtureLive(() => fixtureState(fixture(scene)), { delay: 600, fail: () => failing.current });
  return <div ref={host} className="cm-product" data-scene={scene}><TabtalkApp live={live} /></div>;
}

function Preview() {
  const [scene, setScene] = useState<Scene>('send'), [theme, setTheme] = useState('light'), [fail, setFail] = useState(false), [reset, setReset] = useState(0), [width, setWidth] = useState(440);
  return <div className="chat-motion-preview" data-appearance={theme}>
    <nav className="cm-controls" aria-label="Test controls">
      <Button variant={scene === 'send' ? 'primary' : 'surface'} aria-pressed={scene === 'send'} onClick={() => setScene('send')}>Send and unsend</Button>
      <Button variant={scene === 'reading' ? 'primary' : 'surface'} aria-pressed={scene === 'reading'} onClick={() => setScene('reading')}>Quote jumps and path</Button>
      <Button onClick={() => setReset(x => x + 1)}>Reset</Button>
      {scene === 'send' && <Button aria-pressed={fail} onClick={() => setFail(x => !x)}>{fail ? 'Simulate failure' : 'Simulate success'}</Button>}
      <Button onClick={() => setTheme(x => x === 'light' ? 'dark' : 'light')}>{theme === 'light' ? 'Light' : 'Dark'}</Button>
      <Button onClick={() => setWidth(x => x === 360 ? 440 : x === 440 ? 600 : 360)}>{width} px</Button>
    </nav>
    <section style={{ '--preview-width': `${width}px` } as React.CSSProperties}><Stage key={`${scene}-${reset}`} scene={scene} theme={theme} fail={fail} /></section>
  </div>;
}
createRoot(document.getElementById('root')!).render(<IntegrationIntl><Preview /></IntegrationIntl>);
