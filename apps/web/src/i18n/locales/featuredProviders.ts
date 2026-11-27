import { getProviderService } from '@monkeys-law/shared';
import type { Locale } from '../types.js';

const FEATURED_PROVIDER_SERVICE_IDS = [
  'google',
  'openai',
  'anthropic',
  'opencode',
  'opencode-go',
] as const;

export function formatFeaturedProviderList(locale: Locale): string {
  const names = FEATURED_PROVIDER_SERVICE_IDS.map(
    (serviceId) => getProviderService(serviceId)?.name[locale],
  ).filter((name): name is string => Boolean(name));

  if (names.length <= 1) {
    return names[0] ?? '';
  }

  const head = names.slice(0, -1);
  const last = names[names.length - 1]!;
  return locale === 'zh-CN' ? `${head.join('、')} 及 ${last}` : `${head.join(', ')}, and ${last}`;
}
