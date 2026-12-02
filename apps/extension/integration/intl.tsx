import type { ReactNode } from 'react';
import { IntlProvider } from 'use-intl';
import { messagesFor } from '@tabtalk/i18n';
/** Integration fixtures render in English; ?locale=zh-CN exercises the same UI in Chinese. */
export function IntegrationIntl({ children }: { children?: ReactNode }) {
  const locale = new URLSearchParams(location.search).get('locale') === 'zh-CN' ? 'zh-CN' : 'en';
  return <IntlProvider timeZone={Intl.DateTimeFormat().resolvedOptions().timeZone} locale={locale} messages={messagesFor(locale)}>{children}</IntlProvider>;
}
