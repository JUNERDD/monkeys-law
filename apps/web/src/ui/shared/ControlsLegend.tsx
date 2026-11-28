import { Fragment } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { TranslationMessages } from '../../i18n/index.js';
import type { InputMode } from '../../input/touchCapabilities.js';
import { useInputMode } from '../mobile/useMobileShellEffects.js';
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

const GAMEPAD_KEY_BY_ID: Readonly<Record<string, string>> = {
  move: 'LS / D-Pad',
  jump: 'A / Y',
  drop: 'LS ↓',
  attack: 'X',
  special: 'B',
  downSkill: 'RB',
  ultimate: 'LB+RB',
  throw: 'RT',
  shield: 'LB / LT',
};

function resolveBindingDisplay(
  entry: ControlBindingEntry,
  inputMode: InputMode,
  messages: TranslationMessages,
): { readonly keyText: string; readonly labelText: string } {
  if (inputMode === 'gamepad') {
    return {
      keyText: GAMEPAD_KEY_BY_ID[entry.id] ?? messages.controls[entry.keyField],
      labelText:
        entry.id === 'special'
          ? messages.mobile.gamepadSpecialLabel
          : messages.controls[entry.labelField],
    };
  }
  if (inputMode === 'touch') {
    const touchKeyById: Readonly<Record<string, string>> = {
      move: messages.mobile.touchStickLabel,
      jump: messages.mobile.touchJump,
      drop: messages.mobile.touchDropKey,
      attack: messages.mobile.touchAttack,
      special: messages.mobile.touchSpecialKey,
      downSkill: messages.mobile.touchDownSkill,
      ultimate: messages.mobile.touchUltimate,
      throw: messages.mobile.touchItem,
      shield: messages.mobile.touchShield,
    };
    return {
      keyText: touchKeyById[entry.id] ?? messages.controls[entry.keyField],
      labelText:
        entry.id === 'special'
          ? messages.mobile.touchSpecialLabel
          : messages.controls[entry.labelField],
    };
  }
  return {
    keyText: messages.controls[entry.keyField],
    labelText: messages.controls[entry.labelField],
  };
}

export function resolveHeroDockPromptLabels(
  inputMode: InputMode,
  messages: TranslationMessages,
): {
  readonly skillKeys: readonly [string, string, string];
  readonly ultReadyLabel: string;
  readonly ultShortLabel: string;
} {
  if (inputMode === 'gamepad') {
    return {
      skillKeys: ['B', '↑B', 'RB'],
      ultReadyLabel: messages.mobile.ultimateReadyGamepad,
      ultShortLabel: 'LB+RB',
    };
  }
  if (inputMode === 'touch') {
    return {
      skillKeys: [messages.mobile.touchSpecial, '↑', messages.mobile.touchDownSkill],
      ultReadyLabel: messages.mobile.ultimateReadyTouch,
      ultShortLabel: messages.mobile.touchUltimate,
    };
  }
  return {
    skillKeys: [
      messages.phaseBanners.skill1Short,
      messages.phaseBanners.skill2Short,
      messages.phaseBanners.skill3Short,
    ],
    ultReadyLabel: messages.phaseBanners.ultimateReady,
    ultShortLabel: messages.phaseBanners.ultShort,
  };
}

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
  readonly inputMode?: InputMode;
}

export function ControlsLegend({ variant, inputMode }: ControlsLegendProps): JSX.Element | null {
  const { messages } = useI18n();
  const activeInputMode = useInputMode(inputMode);
  const modeHeading =
    activeInputMode === 'touch'
      ? messages.mobile.controlsTouchLegendTitle
      : activeInputMode === 'gamepad'
        ? messages.mobile.controlsGamepadLegendTitle
        : null;

  if (variant === 'manual') {
    return (
      <div className="space-y-5" data-input-mode={activeInputMode}>
        {modeHeading && (
          <div
            data-testid="controls-legend-mode-heading"
            className="inline-flex items-center rounded-lg border-2 border-[#181412] bg-[#16271d] px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-[#f4d474]"
          >
            {modeHeading}
          </div>
        )}
        {MANUAL_GROUP_ORDER.map((group, idx) => (
          <section
            key={group.id}
            className={idx > 0 ? 'border-t-2 border-[#181412] pt-4' : undefined}
          >
            <h3 className={`va-text-body font-extrabold ${group.headingClass}`}>
              {messages.startScreen[group.headingKey]}
            </h3>
            <ul className="mt-2.5 space-y-1.5">
              {group.bindingIds.map((bindingId) => {
                const entry = BINDING_BY_ID.get(bindingId);
                if (!entry) return null;
                const { keyText, labelText } = resolveBindingDisplay(
                  entry,
                  activeInputMode,
                  messages,
                );
                return (
                  <li
                    key={entry.id}
                    className="va-stat-rune-tile flex items-center justify-between gap-4 rounded-xl px-3.5 py-2"
                  >
                    <span className="va-text-body font-semibold text-[var(--ink-primary)]">
                      {labelText}
                    </span>
                    <Keycap {...(entry.accent ? { accent: entry.accent } : {})}>{keyText}</Keycap>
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
      <div className="space-y-2.5" data-input-mode={activeInputMode}>
        {modeHeading && (
          <div
            data-testid="controls-legend-mode-heading"
            className="inline-flex items-center rounded-lg border-2 border-[#181412] bg-[#16271d] px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-[#f4d474]"
          >
            {modeHeading}
          </div>
        )}
        <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {CONTROL_BINDINGS.map((entry) => {
            const { keyText, labelText } = resolveBindingDisplay(entry, activeInputMode, messages);
            return (
              <li
                key={entry.id}
                className="va-stat-rune-tile flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5"
              >
                <span
                  title={labelText}
                  className="va-text-sm min-w-0 font-semibold leading-snug text-[var(--ink-primary)]"
                >
                  {labelText}
                </span>
                <Keycap {...(entry.accent ? { accent: entry.accent } : {})}>{keyText}</Keycap>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  if (activeInputMode === 'touch') {
    return null;
  }

  return (
    <div
      data-input-mode={activeInputMode}
      className="va-pop-in va-crest-plaque pointer-events-none fixed bottom-[92px] left-3 z-35 hidden max-w-[92vw] flex-wrap items-center gap-2 rounded-xl px-3.5 py-2 text-[12px] font-bold text-[var(--ink-primary)] sm:flex"
    >
      {CONTROL_BINDINGS.map((entry, idx) => {
        const { keyText, labelText } = resolveBindingDisplay(entry, activeInputMode, messages);
        return (
          <Fragment key={entry.id}>
            {idx > 0 && <span className="text-[#d4a44a]/65">·</span>}
            <span className="inline-flex items-center gap-1">
              <Keycap {...(entry.accent ? { accent: entry.accent } : {})}>{keyText}</Keycap>
              <span>{labelText}</span>
            </span>
          </Fragment>
        );
      })}
    </div>
  );
}
