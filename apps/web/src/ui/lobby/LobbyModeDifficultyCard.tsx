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
            <span className="rounded-[6px] border-[1.5px] border-[#181412] bg-[#121a15] px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--ink-muted)] shadow-[0_1.5px_0_#12100e]">
              {messages.lobby.hostPicks}
            </span>
          )}
        </div>

        <div
          role="radiogroup"
          aria-label={messages.pve.modeAria}
          className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-xl border-2 border-[#181412] bg-[#0d1611] p-1.5 shadow-[inset_0_2px_3px_rgba(0,0,0,0.55)] sm:grid-cols-4"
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
                className={`va-text-sm rounded-lg px-3 py-2 font-extrabold transition-[background-color,color,border-color] duration-150 disabled:cursor-default ${
                  selected
                    ? 'border-[1.5px] border-[#181412] bg-[var(--accent-primary)] text-[var(--accent-ink)] shadow-[0_2px_0_#12100e,inset_0_1px_0_rgba(255,253,244,0.28)]'
                    : 'border-[1.5px] border-transparent text-[var(--ink-muted)] hover:bg-[var(--surface-tint)] hover:text-[var(--ink-primary)]'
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
              : modeGroup === 'sketch_brawl'
                ? messages.pve.modeSketchBrawlDesc
                : messages.pve.modePvpDesc}
        </p>
      </div>

      <div className="border-t-2 border-[#181412] pt-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="va-text-body font-bold text-[var(--ink-primary)]">
            {messages.pve.difficultyLabel}
          </h3>
          <span
            style={{ color: previewPreset.badgeColor }}
            className="rounded-[6px] border-[1.5px] border-[#181412] bg-[#121a15] px-2 py-0.5 text-[12px] font-extrabold shadow-[0_1.5px_0_#12100e]"
          >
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
                  backgroundColor: selected ? `${preset.badgeColor}28` : undefined,
                  color: selected ? preset.badgeColor : undefined,
                }}
                className={`va-text-sm rounded-xl border-2 border-[#181412] px-3 py-2 font-extrabold shadow-[0_2.5px_0_#12100e] transition-[background-color,color,transform] duration-150 disabled:cursor-default ${
                  selected
                    ? 'ring-2 ring-inset ring-current'
                    : 'bg-[#121c16] text-[var(--ink-muted)] hover:-translate-y-0.5 hover:bg-[#19281f] hover:text-[var(--ink-primary)]'
                } ${isHost ? 'cursor-pointer' : ''}`}
              >
                {dText.name}
              </button>
            );
          })}
        </div>

        <div
          style={{ borderLeftColor: previewPreset.badgeColor }}
          className="mt-2.5 rounded-xl border-2 border-[#181412] border-l-4 bg-[#101813] px-3 py-2 shadow-[inset_0_2px_3px_rgba(0,0,0,0.45)]"
        >
          <p className="va-text-sm font-medium text-[var(--ink-primary)]/90">
            {messages.pve.difficultyTooltip(previewDiffText.botSummary, previewDiffText.pveSummary)}
          </p>
        </div>
      </div>
    </div>
  );
}
