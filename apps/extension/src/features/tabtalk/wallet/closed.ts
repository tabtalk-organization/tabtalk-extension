import { message as uiMessage } from '@tabtalk/i18n';
import type { TabtalkController } from '../app/use-tabtalk';

export const walletOpen = (c: TabtalkController) => Boolean(c.live.state.wallet?.config?.enabled);

/** TABS entries stay in place while the server has the chain switched off; using one says so instead of opening an empty flow. */
export function whenWalletOpen(c: TabtalkController, open: () => void) {
  if (walletOpen(c)) open();
  else c.setNotice(uiMessage('extension.wallet.closed'));
}
