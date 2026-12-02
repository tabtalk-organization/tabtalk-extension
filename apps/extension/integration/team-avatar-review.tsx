import styles from './team-avatar-review.module.css';
import { IntegrationIntl } from './intl';
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TeamAvatar } from '../src/features/tabtalk/teams/team-avatar';
import { defaultTeamAvatar, defaultTeamAvatarNames } from '../src/features/tabtalk/teams/default-team-avatar';
import type { Team } from '../src/domain/teams/model';
import '@tabtalk/design/fonts.css';
import '../src/styles.css';

const sample: Team = { id: 'sample', name: 'Squad', description: '', owner: 'owner', memberIds: [], joined: true, published: false, muted: false, unread: 0 };
const ids=defaultTeamAvatarNames.map(name=>Array.from({length:1024},(_,i)=>`team-avatar-review-${i}`).find(id=>defaultTeamAvatar(id)===`/team-avatars/team-avatar-${name}.webp`)!);
function Review() {
  const [theme,setTheme]=useState('light');
  const [name,setName]=useState('My squad');
  const [custom,setCustom]=useState(true);
  return <main data-tabtalk-app data-appearance={theme} style={{minHeight:'100dvh',background:'var(--ui-canvas)',color:'var(--ui-text-primary)',padding:24,fontFamily:'var(--ui-font-sans)'}}>
    <header style={{display:'flex',justifyContent:'space-between',gap:16,marginBottom:20}}><strong>Default squad avatars · {defaultTeamAvatarNames.length}</strong><button onClick={()=>setTheme(theme==='light'?'dark':'light')}>Toggle theme</button></header>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:14}}>{defaultTeamAvatarNames.map((key,index)=><section key={key} className={styles.surface} style={{padding:16}}><div style={{display:'flex',alignItems:'center',gap:20}}><TeamAvatar team={{...sample,id:ids[index]!,name:key}}/><TeamAvatar team={{...sample,id:ids[index]!,name:key}} size="lg" /></div><small style={{display:'block',color:'var(--ui-text-secondary)',marginTop:14}}>{key}</small></section>)}</div>
    <section style={{marginTop:24,display:'flex',flexWrap:'wrap',alignItems:'center',gap:16}} aria-label="Custom and fallback check"><label>Squad name <input value={name} onChange={event=>setName(event.target.value)}/></label><TeamAvatar team={{...sample,name,avatar:custom?'/avatars/avatar-frog.webp':undefined}}/><button onClick={()=>setCustom(!custom)}>{custom?'Remove custom avatar':'Restore custom avatar'}</button><TeamAvatar team={{...sample,id:'broken-custom',name:'Broken custom image',avatar:'/team-avatars/missing-image.webp'}}/></section>
  </main>;
}
createRoot(document.getElementById('root')!).render(<IntegrationIntl><Review/></IntegrationIntl>);
