import { DIFFICULTY_CATALOG, getDifficultyPreset } from '@monkeys-law/shared';
import type { DifficultyLevel } from '@monkeys-law/shared';
import { useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { LobbyModeGroup } from '../LobbyOverlay.js';

export interface LobbyModeDifficultyCardProps {
  readonly isHost: boolean;
  readonly modeGroup: LobbyModeGroup;
  readonly modeOptions: readonly { readonly id: LobbyModeGroup; readonly label: string }[];
  readonly activeDifficulty: DifficultyLevel;
  readonly onSelectModeGroup: (group: LobbyModeGroup) => void;
  readonly onSelectDifficulty: (difficulty: DifficultyLevel) => void;
}

export function LobbyModeDifficultyCard({
  isHost,
  modeGroup,
  modeOptions,
  activeDifficulty,
  onSelectModeGroup,
  onSelectDifficulty,
}: LobbyModeDifficultyCardProps): JSX.Element {
  const { messages } = useI18n();
  const [hoveredDifficulty, setHoveredDifficulty] = useState<DifficultyLevel | null>(null);
  const previewDifficulty = hoveredDifficulty ?? activeDifficulty;
  const previewPreset = getDifficultyPreset(previewDifficulty);
  const previewDiffText = messages.difficulties[previewDifficulty];

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="va-text-body font-bold text-[var(--ink-primary)]">
            {messages.pve.modeLabel}
          </h3>
          {!isHost && (
            <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-input)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-muted)]">
              {messages.lobby.hostPicks}
            </span>
          )}
        </div>

        <div
          role="radiogroup"
          aria-label={messages.pve.modeAria}
          className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] p-1.5"
        >
          {modeOptions.map((opt) => {
            const selected = modeGroup === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={!isHost}
                onClick={(ev) => {
                  onSelectModeGroup(opt.id);
                  ev.currentTarget.blur();
                }}
                className={`va-text-sm rounded-lg px-3 py-2 font-extrabold transition-[background-color,color] duration-150 disabled:cursor-default ${
                  selected
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)] shadow-sm'
                    : 'text-[var(--ink-muted)] hover:bg-[var(--surface-tint)] hover:text-[var(--ink-primary)]'
                } ${isHost ? 'cursor-pointer' : ''}`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <p className="va-text-sm mt-2 text-[var(--ink-muted)]">
          {modeGroup === 'pve_campaign'
            ? messages.pve.modeCoopDesc
            : modeGroup === 'pve_side_quest'
              ? messages.pve.modeSideQuestDesc
              : messages.pve.modePvpDesc}
        </p>
      </div>

      <div className="border-t border-[var(--border-hairline)] pt-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="va-text-body font-bold text-[var(--ink-primary)]">
            {messages.pve.difficultyLabel}
          </h3>
          <span style={{ color: previewPreset.badgeColor }} className="va-text-sm font-extrabold">
            {previewDiffText.name}
          </span>
        </div>

        <div
          role="radiogroup"
          aria-label={messages.pve.difficultyAria}
          className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4"
        >
          {DIFFICULTY_CATALOG.map((preset) => {
            const selected = preset.id === activeDifficulty;
            const dText = messages.difficulties[preset.id];
            return (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={!isHost}
                onMouseEnter={() => setHoveredDifficulty(preset.id)}
                onMouseLeave={() => setHoveredDifficulty(null)}
                onFocus={() => setHoveredDifficulty(preset.id)}
                onBlur={() => setHoveredDifficulty(null)}
                onClick={(ev) => {
                  onSelectDifficulty(preset.id);
                  ev.currentTarget.blur();
                }}
                title={messages.pve.difficultyTooltip(dText.botSummary, dText.pveSummary)}
                style={{
                  borderColor: selected ? preset.badgeColor : undefined,
                  backgroundColor: selected ? `${preset.badgeColor}24` : undefined,
                  color: selected ? preset.badgeColor : undefined,
                }}
                className={`va-text-sm rounded-xl border px-3 py-2 font-extrabold transition-[border-color,background-color,color] duration-150 disabled:cursor-default ${
                  selected
                    ? 'ring-1 ring-current'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-input)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                } ${isHost ? 'cursor-pointer' : ''}`}
              >
                {dText.name}
              </button>
            );
          })}
        </div>

        <div
          style={{ borderLeftColor: previewPreset.badgeColor }}
          className="mt-2.5 rounded-xl border border-[var(--border-hairline)] border-l-[3px] bg-[var(--surface-input)]/85 px-3 py-2"
        >
          <p className="va-text-sm font-medium text-[var(--ink-primary)]/90">
            {messages.pve.difficultyTooltip(previewDiffText.botSummary, previewDiffText.pveSummary)}
          </p>
        </div>
      </div>
    </div>
  );
}
