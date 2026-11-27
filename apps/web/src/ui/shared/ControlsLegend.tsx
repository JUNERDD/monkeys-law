import { Fragment } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { TranslationMessages } from '../../i18n/index.js';
import { Keycap } from '../primitives.js';
import type { KeycapProps } from '../primitives.js';

type ControlsMessages = TranslationMessages['controls'];
type ControlGroupId = 'movement' | 'combat' | 'defense';

interface ControlBindingEntry {
  readonly id: string;
  readonly group: ControlGroupId;
  readonly keyField: keyof ControlsMessages;
  readonly labelField: keyof ControlsMessages;
  readonly accent?: KeycapProps['accent'];
}

export const CONTROL_BINDINGS: readonly ControlBindingEntry[] = [
  { id: 'move', group: 'movement', keyField: 'moveKey', labelField: 'moveLabel' },
  { id: 'jump', group: 'movement', keyField: 'jumpKey', labelField: 'jumpLabel' },
  { id: 'drop', group: 'movement', keyField: 'dropKey', labelField: 'dropLabel' },
  {
    id: 'attack',
    group: 'combat',
    keyField: 'attackKey',
    labelField: 'attackLabel',
    accent: 'slap',
  },
  {
    id: 'special',
    group: 'combat',
    keyField: 'specialKey',
    labelField: 'specialLabel',
    accent: 'dash',
  },
  {
    id: 'downSkill',
    group: 'combat',
    keyField: 'downSkillKey',
    labelField: 'downSkillLabel',
    accent: 'dash',
  },
  {
    id: 'ultimate',
    group: 'combat',
    keyField: 'ultimateKey',
    labelField: 'ultimateLabel',
    accent: 'ult',
  },
  { id: 'throw', group: 'defense', keyField: 'throwKey', labelField: 'throwLabel' },
  { id: 'shield', group: 'defense', keyField: 'shieldKey', labelField: 'shieldLabel' },
];

const MANUAL_GROUP_ORDER: readonly {
  readonly id: ControlGroupId;
  readonly headingClass: string;
  readonly headingKey: 'controlsMovementGroup' | 'controlsCombatGroup' | 'controlsDefenseGroup';
  readonly bindingIds: readonly string[];
}[] = [
  {
    id: 'movement',
    headingClass: 'text-[var(--tone-info)]',
    headingKey: 'controlsMovementGroup',
    bindingIds: ['move', 'jump', 'drop'],
  },
  {
    id: 'combat',
    headingClass: 'text-[var(--accent-text)]',
    headingKey: 'controlsCombatGroup',
    bindingIds: ['attack', 'special', 'downSkill', 'ultimate'],
  },
  {
    id: 'defense',
    headingClass: 'text-[#f4c430]',
    headingKey: 'controlsDefenseGroup',
    bindingIds: ['shield', 'throw'],
  },
];

const BINDING_BY_ID: ReadonlyMap<string, ControlBindingEntry> = new Map(
  CONTROL_BINDINGS.map((entry) => [entry.id, entry]),
);

export interface ControlsLegendProps {
  readonly variant: 'manual' | 'grid' | 'strip';
}

export function ControlsLegend({ variant }: ControlsLegendProps): JSX.Element {
  const { messages } = useI18n();

  if (variant === 'manual') {
    return (
      <div className="space-y-5">
        {MANUAL_GROUP_ORDER.map((group, idx) => (
          <section
            key={group.id}
            className={idx > 0 ? 'border-t border-[var(--border-hairline)] pt-4' : undefined}
          >
            <h3 className={`va-text-body font-extrabold ${group.headingClass}`}>
              {messages.startScreen[group.headingKey]}
            </h3>
            <ul className="mt-2.5 divide-y divide-[var(--border-hairline)]">
              {group.bindingIds.map((bindingId) => {
                const entry = BINDING_BY_ID.get(bindingId);
                if (!entry) return null;
                return (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-4 py-2.5 first:pt-1 last:pb-1"
                  >
                    <span className="va-text-body font-semibold text-[var(--ink-primary)]">
                      {messages.controls[entry.labelField]}
                    </span>
                    <Keycap {...(entry.accent ? { accent: entry.accent } : {})}>
                      {messages.controls[entry.keyField]}
                    </Keycap>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    );
  }

  if (variant === 'grid') {
    return (
      <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {CONTROL_BINDINGS.map((entry) => {
          const label = messages.controls[entry.labelField];
          return (
            <li
              key={entry.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)]/75 px-3.5 py-2.5"
            >
              <span
                title={label}
                className="va-text-sm min-w-0 font-medium leading-snug text-[var(--ink-primary)]/90"
              >
                {label}
              </span>
              <Keycap {...(entry.accent ? { accent: entry.accent } : {})}>
                {messages.controls[entry.keyField]}
              </Keycap>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="va-pop-in pointer-events-none fixed bottom-[92px] left-3 z-35 hidden max-w-[92vw] flex-wrap items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel-glass)] px-3 py-2 text-[12px] font-semibold text-[var(--ink-primary)] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] sm:flex">
      {CONTROL_BINDINGS.map((entry, idx) => (
        <Fragment key={entry.id}>
          {idx > 0 && <span className="text-[var(--border-strong)]">·</span>}
          <span className="inline-flex items-center gap-1">
            <Keycap {...(entry.accent ? { accent: entry.accent } : {})}>
              {messages.controls[entry.keyField]}
            </Keycap>
            <span>{messages.controls[entry.labelField]}</span>
          </span>
        </Fragment>
      ))}
    </div>
  );
}
