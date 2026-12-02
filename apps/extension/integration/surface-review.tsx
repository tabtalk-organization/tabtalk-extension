import { useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Bold, Globe } from 'lucide-react';
import { Button } from '@tabtalk/ui/button';
import { Input, Textarea, PinInput } from '@tabtalk/ui/field';
import { Select } from '@tabtalk/ui/select';
import { Checkbox } from '@tabtalk/ui/checkbox';
import { Switch } from '@tabtalk/ui/switch';
import tabtalk from '../src/features/tabtalk/app/tabtalk.module.css';
import s from './surface-review.module.css';
import '@tabtalk/design/fonts.css';
import '../src/styles.css';

// Review-only: real shared components and product classes in both themes.
function Themes({ title, render }: { title: string; render: () => ReactNode }) {
  return <section className={s.section}><h2>{title}</h2><div className={s.grid}>
    {(['light', 'dark'] as const).map(appearance => <div key={appearance} data-tabtalk-app data-appearance={appearance} style={{ display: 'contents' }}><div className={s.stage}>{render()}</div></div>)}
  </div></section>;
}
function Controls() {
  const [pin, setPin] = useState('12');
  return <>
    <Input placeholder="Squad name" aria-label="Squad name" />
    <Select aria-label="Notifications" defaultValue="all" options={[{ value: 'all', label: 'All messages' }, { value: 'mention', label: 'Mentions only' }]} />
    <Textarea aria-label="Bio" rows={2} placeholder="Bio" />
    <PinInput aria-label="Code" value={pin} onValueChange={setPin} length={4} />
    <div className={s.row}><Checkbox label="Remember this device" defaultChecked /><Checkbox label="Unchecked" /><Switch label="Notifications" defaultChecked /><Switch label="Off" /></div>
  </>;
}
function Review() {
  return <>
    <nav className={s.nav}><a href="/language-button-review.html">← Language button</a><span>Surfaces and layers · real components · light / dark</span></nav>
    <main className={s.page}>
      <Themes title="Inputs: filled, no stroke" render={() => <Controls />} />
      <Themes title="Buttons: press darkens the face, selected uses the accent tint" render={() => <div className={s.row}><Button>Cancel</Button><Button variant="primary">Save</Button><Button aria-pressed="true" leadingIcon={<Bold size={16} />}>Selected</Button><Button variant="quiet">More</Button><Button disabled variant="primary">Unavailable</Button></div>} />
      <Themes title="Ghost Select: language" render={() => <div className={s.row} style={{ justifyContent: 'space-between' }}><Select variant="ghost" compact leading={<Globe size={18} />} aria-label="Language" defaultValue="zh-CN" options={[{ value: 'en', label: 'English' }, { value: 'zh-CN', label: '简体中文' }]} /><Select variant="ghost" aria-label="Language" defaultValue="zh-CN" options={[{ value: 'en', label: 'English' }, { value: 'zh-CN', label: '简体中文' }]} /></div>} />
      <Themes title="Segmented tabs: selected is filled" render={() => <div className={tabtalk.sharedTabs} role="tablist"><button role="tab" aria-selected="true">Web</button><button role="tab" aria-selected="false">Images</button><button role="tab" aria-selected="false">Danmaku</button></div>} />
    </main>
  </>;
}
createRoot(document.getElementById('root')!).render(<Review />);
