import { IntegrationIntl } from './intl';
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Token } from '../src/features/tabtalk/ui/primitives';
import { pageView, readView } from '../src/runtime/viewing/view-snapshot';
import { TokenProfiles } from '../src/runtime/viewing/token-profiles';
import { identifyPage } from '@tabtalk/shared/navigation';
import '@tabtalk/design/fonts.css';
import '../src/styles.css';

const identity = identifyPage('https://gmgn.ai/bsc/token/0x82ec31d69b3c289e541b50e30681fd1acad24444', ['gmgn.ai'])!;
if (identity.kind !== 'asset') throw new Error('Invalid fixture');
const asset = `${identity.chain}:${identity.address}`;
const entry = (logo: number | null) => ({ chain: 'bnb' as const, address: identity.address, name: '哈基米', symbol: '哈基米', decimals: 18, logo, logoPending: false });
// The directory's icon is served by Tabtalk's API; the review check answers it locally.
const directory = (logo: number | null) => { const tokens = new TokenProfiles(undefined, undefined, 'https://api.tabtalk.test'); tokens.putDirectory(asset, entry(logo)); return tokens; };
const sender = { ...pageView(identity, { name: '哈基米' }), logo: 'https://untrusted.invalid/tracking.png' };
const read = await readView(JSON.parse(JSON.stringify(sender)));
if (!read || 'logo' in read) throw new Error('Snapshot icons must be ignored');
const received = read;
const shown = directory(1).apply(received), missing = directory(2).apply(received), none = directory(null).apply(received);
if (!shown.logo?.startsWith('https://api.tabtalk.test/tokens/logo/bnb/') || none.logo) throw new Error('Directory icon failed');
function Review() {
 const [generation,setGeneration]=useState(0);
 const [useMissing,setUseMissing]=useState(false);
 return <main data-tabtalk-app data-appearance="dark" style={{ padding: 24, display: 'grid', gap: 16, background: 'var(--ui-canvas)', color: 'var(--ui-text-primary)' }}>
  <h1>Token logos</h1>
  <p>The real Token component; logos come only from the token catalog, and logos inside shared content are always ignored.</p>
  <div data-testid="public-logo"><Token key={generation} view={useMissing?missing:shown} size="lg" /><span>Hajimi · token catalog</span></div>
  <div data-testid="rejected-logo"><Token key={generation} view={received} size="lg" /><span>Logo inside shared content · default logo</span></div>
  <div data-testid="missing-logo"><Token key={generation} view={none} size="lg" /><span>No onchain logo · default logo</span></div>
  <button onClick={()=>setGeneration(value=>value+1)}>Show images again</button>
  <button onClick={()=>setUseMissing(value=>!value)}>Switch image source</button>
  <output>Shown: {generation+1}</output>
 </main>;
}
createRoot(document.getElementById('root')!).render(<IntegrationIntl><Review /></IntegrationIntl>);
