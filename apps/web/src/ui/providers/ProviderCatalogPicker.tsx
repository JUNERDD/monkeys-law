import { PROVIDER_SERVICES } from '@monkeys-law/shared';
import type { ProviderCategory, ProviderServiceCatalogEntry } from '@monkeys-law/shared';
import { useMemo, useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { SegmentedControl } from '../primitives.js';
import type { SegmentedOption } from '../primitives.js';

export type ProviderCatalogFilter = 'all' | ProviderCategory;

export interface ProviderCatalogPickerProps {
  readonly services?: readonly ProviderServiceCatalogEntry[];
  readonly selectedServiceId?: string | null;
  readonly onSelectService: (service: ProviderServiceCatalogEntry) => void;
  readonly compact?: boolean;
}

function matchesSearch(service: ProviderServiceCatalogEntry, rawQuery: string): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (query.length === 0) {
    return true;
  }
  const haystackParts: string[] = [
    service.serviceId,
    service.name.en,
    service.name['zh-CN'],
    service.description.en,
    service.description['zh-CN'],
    service.aliases,
  ];
  for (const plan of service.plans) {
    haystackParts.push(
      plan.presetId,
      plan.planName.en,
      plan.planName['zh-CN'],
      plan.planDescription.en,
      plan.planDescription['zh-CN'],
      plan.defaultModel,
    );
  }
  const haystack = haystackParts.join(' ').toLowerCase();
  return query.split(/\s+/).every((token) => haystack.includes(token));
}

export function ProviderCatalogPicker({
  services = PROVIDER_SERVICES,
  selectedServiceId = null,
  onSelectService,
  compact = false,
}: ProviderCatalogPickerProps): JSX.Element {
  const { locale, messages } = useI18n();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ProviderCatalogFilter>('all');

  const categoryOptions: readonly SegmentedOption<ProviderCatalogFilter>[] = [
    { value: 'all', label: messages.providers.categoryAll },
    { value: 'api', label: messages.providers.categoryApi },
    { value: 'local', label: messages.providers.categoryLocal },
  ];

  const filteredServices = useMemo(() => {
    return services.filter((service) => {
      if (category !== 'all' && service.category !== category) {
        return false;
      }
      return matchesSearch(service, query);
    });
  }, [services, category, query]);

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative min-w-0 flex-1">
          <ArenaIcon
            name="search"
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]"
          />
          <input
            type="search"
            value={query}
            onChange={(ev) => setQuery(ev.target.value)}
            placeholder={messages.providers.searchPlaceholder}
            aria-label={messages.providers.searchAria}
            autoComplete="off"
            spellCheck={false}
            className="va-text-sm w-full rounded-xl border-2 border-[#181412] bg-[#0c1510] py-2 pl-9 pr-3 text-[var(--ink-primary)] shadow-[inset_0_2px_3px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-[#d4a44a]/22 placeholder:text-[var(--ink-muted)]/65 transition-[border-color] duration-150 focus:border-[#f4c430] focus:outline-none focus:ring-[#f4c430]/55"
          />
        </div>

        <SegmentedControl
          options={categoryOptions}
          value={category}
          onChange={setCategory}
          ariaLabel={messages.providers.categoryAria}
          size="sm"
          className="shrink-0 self-start sm:self-auto"
        />
      </div>

      {filteredServices.length === 0 ? (
        <div className="va-text-sm rounded-xl border-2 border-[#181412] bg-[#101813] px-4 py-6 text-center text-[var(--ink-muted)] shadow-[inset_0_2px_3px_rgba(0,0,0,0.45)]">
          {messages.providers.noMatchingProviders}
        </div>
      ) : (
        <div
          className={`grid gap-2.5 ${
            compact
              ? 'max-h-72 grid-cols-1 overflow-y-auto pr-1 sm:grid-cols-2'
              : 'grid-cols-1 sm:grid-cols-2'
          }`}
        >
          {filteredServices.map((service) => {
            const isSelected = service.serviceId === selectedServiceId;
            const firstPlan = service.plans[0];
            const protocolLabel = firstPlan
              ? messages.providers.protocolNames[firstPlan.protocol]
              : '';
            const isLocal = service.category === 'local';

            return (
              <button
                key={service.serviceId}
                type="button"
                onClick={(ev) => {
                  onSelectService(service);
                  ev.currentTarget.blur();
                }}
                className={`group flex cursor-pointer flex-col justify-between rounded-xl border-2 border-[#181412] p-3 text-left shadow-[0_3px_0_#12100e] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:translate-y-0.5 ${
                  isSelected
                    ? 'bg-[#223529] ring-2 ring-inset ring-[#f4c430]'
                    : 'bg-[#121c16] ring-1 ring-inset ring-[#d4a44a]/22 hover:-translate-y-0.5 hover:bg-[#1a2920] hover:ring-[#d4a44a]/60'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="va-text-body inline-flex items-center gap-1.5 font-extrabold text-[var(--ink-primary)]">
                      <ArenaIcon
                        name={isLocal ? 'cpu' : 'key'}
                        size={14}
                        className={
                          isSelected
                            ? 'shrink-0 text-[#f4c430]'
                            : isLocal
                              ? 'shrink-0 text-[var(--tone-info)]'
                              : 'shrink-0 text-[#d4a44a]'
                        }
                      />
                      <span>{service.name[locale]}</span>
                    </span>

                    <div className="flex shrink-0 items-center gap-1">
                      {service.plans.length > 1 && (
                        <span className="rounded-[5px] border-[1.5px] border-[#181412] bg-[#0e2a23] px-1.5 py-0.5 text-[11px] font-extrabold text-[var(--tone-info)] shadow-[0_1px_0_#12100e]">
                          {messages.providers.multiPlanBadge(service.plans.length)}
                        </span>
                      )}
                      <ArenaIcon
                        name="chevronRight"
                        size={14}
                        className="text-[var(--ink-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--ink-primary)]"
                      />
                    </div>
                  </div>

                  <p className="va-text-sm mt-1 line-clamp-2 text-[var(--ink-muted)]">
                    {service.description[locale]}
                  </p>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-[5px] border-[1.5px] border-[#181412] bg-[#0e1712] px-1.5 py-0.5 text-[11px] font-bold text-[var(--ink-subtle)]">
                    {isLocal ? messages.providers.categoryLocal : messages.providers.categoryApi}
                  </span>
                  {protocolLabel && (
                    <span className="rounded-[5px] border-[1.5px] border-[#181412] bg-[#0e1712] px-1.5 py-0.5 text-[11px] font-bold text-[var(--ink-muted)]">
                      {protocolLabel}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
