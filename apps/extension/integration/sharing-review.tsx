import { IntegrationIntl } from './intl';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TabtalkApp } from '../src/features/tabtalk/app/tabtalk-app';
import { TabtalkService } from '../src/runtime/composition/core';
import { pageView } from '../src/runtime/viewing/view-snapshot';
import { identifyPage, websiteIdentity } from '@tabtalk/shared/navigation';
import { tabtalkFixtures } from './fixtures';
import type { LivePort } from '../src/features/tabtalk/app/live-port';
import type { RuntimeState } from '../src/runtime/composition/runtime-state';
import '@tabtalk/design/fonts.css';
import '../src/styles.css';
const mint='So11111111111111111111111111111111111111112';
const gmgn=pageView(identifyPage(`https://gmgn.ai/sol/token/${mint}`,['gmgn.ai']) as Extract<ReturnType<typeof identifyPage>,{kind:'asset'}>,{name:'SOL'});
const fomo=pageView(identifyPage(`https://fomo.family/tokens/sol/${mint}`,['fomo.family']) as Extract<ReturnType<typeof identifyPage>,{kind:'asset'}>,{name:'SOL'});
const x1=pageView(websiteIdentity('https://x.com/alice/status/123','page')!);
const x2=pageView(websiteIdentity('https://x.com/bob/status/456','page')!);
const xs=pageView(websiteIdentity('https://x.com/account','site')!);
function data(scene:string){
 const targets=scene==='token-rank'?[gmgn,fomo,gmgn,gmgn,xs,undefined]:scene==='single'?[gmgn,gmgn,xs,xs,undefined,undefined]:scene==='mixed'?[gmgn,fomo,x1,x2,xs,undefined]:scene==='rank'?[gmgn,fomo,x1,x2,xs,xs]:scene==='gone'?[gmgn,fomo,undefined,undefined,undefined,undefined]:[gmgn,fomo,x1,undefined,undefined,undefined];
 return {...tabtalkFixtures,views:[gmgn,fomo,x1,x2,xs],messages:[],people:tabtalkFixtures.people.map((p,i)=>({...p,viewing:targets[i]?.id,presence:'active' as const}))};
}
function Review(){
 const [state,setState]=useState<RuntimeState>(()=>({...new TabtalkService().state,ready:true,authenticated:true,account:{ wallet: null, bio: '', tags: [], id:'you',nickname:'You',avatarId:null,matrixId:'@fixture:test',revision:0,acceptTeamInvites:true},data:data('mixed'),preferences:{web:{share:true,interact:true},current:'night',notifications:'off'}}));
 const [opened,setOpened]=useState('');
 const command:LivePort['command']=async<T,>(name:string,p:Record<string,unknown>={})=>{if(name==='preferences')setState(old=>({...old,preferences:{...old.preferences,...p}}));return undefined as T;};
 return <><nav style={{display:'flex',gap:4,flexWrap:'wrap',padding:6,fontSize:12}}>{[['mixed','Mixed sources'],['single','Same page'],['rank','Viewer change'],['gone','Site left'],['late-token-rank','Late viewer change'],['late-gone','Late site left']].map(([scene,label])=><button key={scene} onClick={()=>{if(scene!.startsWith('late-'))setTimeout(()=>setState(old=>({...old,data:data(scene!.slice(5))})),1500);else setState(old=>({...old,data:data(scene!)}));}}>{label}</button>)}<output aria-label="Jump result">{opened}</output></nav><div style={{height:'calc(100dvh - 64px)'}}><TabtalkApp live={{state,command,openPage:async url=>{setOpened(url);}}} /></div></>;
}
createRoot(document.getElementById('root')!).render(<IntegrationIntl><Review/></IntegrationIntl>);
