import { EXTENSION_ID } from './extension.ts';

const repository = 'https://github.com/tabtalk-organization/tabtalk-extension';

/** Public project links only. Service origins, extension trust and contract addresses have separate configuration. */
export const PUBLIC_LINKS = {
  website: 'https://tabtalk.xyz',
  repository,
  issues: `${repository}/issues`,
  x: 'https://x.com/tabtalk_xyz',
  contactEmail: 'tabtalk@pm.me',
  chromeStore: `https://chromewebstore.google.com/detail/${EXTENSION_ID}`,
} as const;
