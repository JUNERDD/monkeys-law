import type { RoomConfigPatch, RoomStatePayload } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { SegmentedControl, ToggleSwitch } from '../primitives.js';
import type { SegmentedOption } from '../primitives.js';

const ROUND_PRESETS: readonly number[] = [3, 5, 7, 10];
const STOCK_OPTIONS: readonly SegmentedOption<number>[] = [
  { value: 1, label: '1' },
  { value: 2, label: '2' },
  { value: 3, label: '3' },
  { value: 4, label: '4' },
  { value: 5, label: '5' },
];
const ROSTER_OPTIONS: readonly SegmentedOption<number>[] = [
  { value: 2, label: '2' },
  { value: 3, label: '3' },
  { value: 4, label: '4' },
  { value: 5, label: '5' },
  { value: 6, label: '6' },
];

export interface LobbyMatchSettingsProps {
  readonly roomState: RoomStatePayload;
  readonly isHost: boolean;
  readonly isPve: boolean;
  readonly hasDeck: boolean;
  readonly onUpdateConfig: (patch: RoomConfigPatch) => void;
}

export function LobbyMatchSettings({
  roomState,
  isHost,
  isPve,
  hasDeck,
  onUpdateConfig,
}: LobbyMatchSettingsProps): JSX.Element {
  const { messages } = useI18n();
  const roundValues = ROUND_PRESETS.includes(roomState.config.totalRounds)
    ? ROUND_PRESETS
    : [...ROUND_PRESETS, roomState.config.totalRounds].sort((a, b) => a - b);
  const roundOptions: readonly SegmentedOption<number>[] = roundValues.map((value) => ({
    value,
    label: String(value),
  }));

  return (
    <section className="space-y-4">
      {!isHost && (
        <div className="flex justify-end">
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-input)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-muted)]">
            {messages.lobby.hostPicks}
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="va-text-sm font-semibold text-[var(--ink-primary)]">
          {messages.lobby.stocks}
        </span>
        <SegmentedControl
          options={STOCK_OPTIONS}
          value={roomState.config.stocks}
          onChange={(stocks) => onUpdateConfig({ stocks })}
          disabled={!isHost}
          ariaLabel={messages.lobby.stocksAria}
          size="sm"
        />
      </div>

      {!isPve && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="va-text-sm font-semibold text-[var(--ink-primary)]">
            {messages.lobby.totalRounds}
          </span>
          <SegmentedControl
            options={roundOptions}
            value={roomState.config.totalRounds}
            onChange={(totalRounds) => onUpdateConfig({ totalRounds })}
            disabled={!isHost}
            ariaLabel={messages.lobby.totalRounds}
            size="sm"
          />
        </div>
      )}

      <div className="border-t border-[var(--border-hairline)] pt-4">
        <ToggleSwitch
          label={isPve ? messages.pve.autoFillAllies : messages.lobby.autoFillBots}
          checked={roomState.config.autoFillBots}
          onChange={(autoFillBots) => onUpdateConfig({ autoFillBots })}
          disabled={!isHost}
        />
      </div>

      {roomState.config.autoFillBots && (
        <div className="flex flex-wrap items-center justify-between gap-3 pl-1">
          <span className="va-text-sm font-semibold text-[var(--ink-muted)]">
            {isPve ? messages.pve.targetSquad : messages.lobby.targetRoster}
          </span>
          <SegmentedControl
            options={ROSTER_OPTIONS}
            value={roomState.config.botFillCount}
            onChange={(botFillCount) => onUpdateConfig({ botFillCount })}
            disabled={!isHost}
            ariaLabel={isPve ? messages.pve.targetSquadAria : messages.lobby.targetRosterAria}
            size="sm"
          />
        </div>
      )}

      {!isPve && (
        <div className="border-t border-[var(--border-hairline)] pt-4">
          <ToggleSwitch
            label={messages.lobby.aiChaosWishes}
            checked={roomState.config.chaosBotEnabled}
            onChange={(chaosBotEnabled) => onUpdateConfig({ chaosBotEnabled })}
            disabled={!isHost}
          />
        </div>
      )}

      {hasDeck && !isPve && (
        <div className="border-t border-[var(--border-hairline)] pt-4">
          <ToggleSwitch
            label={messages.lobby.pureDeckReplay}
            description={messages.lobby.pureDeckReplayDesc}
            checked={roomState.config.pureDeckReplay}
            onChange={(pureDeckReplay) =>
              onUpdateConfig({
                pureDeckReplay,
                matchMode: pureDeckReplay ? 'pure_deck_replay' : 'deck',
              })
            }
            disabled={!isHost}
          />
        </div>
      )}
    </section>
  );
}
