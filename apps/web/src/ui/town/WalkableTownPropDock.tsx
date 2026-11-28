import type { TownInteractivePropDef } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { useTouchControlsSettings } from '../../input/touchSettings.js';
import { ArenaIcon } from '../icons.js';
import { JOYSTICK_BASE_DIAMETER_PX } from '../touch/VirtualJoystick.js';

export interface WalkableTownPropDockProps {
  readonly visibleProps: readonly TownInteractivePropDef[];
  readonly nearbyProp: TownInteractivePropDef | null;
  readonly pendingPropId: string | null;
  readonly heroLevel: number;
  readonly compact?: boolean;
  readonly isTouchMode?: boolean;
  readonly onActivateInRangeProp: (prop: TownInteractivePropDef) => void;
  readonly onSelectPropChip: (prop: TownInteractivePropDef) => void;
  readonly onToggleStats: () => void;
}

export function WalkableTownPropDock({
  visibleProps,
  nearbyProp,
  pendingPropId,
  heroLevel,
  compact = false,
  isTouchMode = false,
  onActivateInRangeProp,
  onSelectPropChip,
  onToggleStats,
}: WalkableTownPropDockProps): JSX.Element {
  const { locale, messages } = useI18n();
  const { settings } = useTouchControlsSettings();
  const wtText = messages.loreExpansion.walkableTown;

  // Reserve horizontal space strictly outside the fixed VirtualJoystick footprint
  // (`left: max(20px, sal + 12px)`, `diameter: 122 * scale`, mirrored when `leftHandedMirror`).
  const joystickOffsetPx = Math.max(
    158,
    Math.round(JOYSTICK_BASE_DIAMETER_PX * settings.buttonScale) + 36,
  );
  const compactClearanceStyle = compact
    ? settings.leftHandedMirror
      ? { paddingRight: `${joystickOffsetPx}px` }
      : { paddingLeft: `${joystickOffsetPx}px` }
    : undefined;

  const nearbyLabel = nearbyProp
    ? pickBilingualText(nearbyProp.label, nearbyProp.labelZh, locale)
    : '';
  const nearbyPromptText = isTouchMode ? nearbyLabel : wtText.promptInteract(nearbyLabel);

  return (
    <div
      data-testid="walkable-town-prop-dock-region"
      data-compact-dock={compact ? 'true' : 'false'}
      data-touch-mode={isTouchMode ? 'true' : 'false'}
      style={compactClearanceStyle}
      className={
        compact
          ? `flex w-full flex-col gap-1.5 ${settings.leftHandedMirror ? 'items-start' : 'items-end'}`
          : 'flex flex-col items-center gap-2'
      }
    >
      {nearbyProp && (
        <button
          type="button"
          data-testid="walkable-town-nearby-prompt"
          onClick={() => onActivateInRangeProp(nearbyProp)}
          className={`va-btn-brawler-gold pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border-[2.5px] border-[#181412] font-black shadow-[0_4px_0_#12100e] ${
            compact ? 'min-h-9 px-3.5 py-1.5 text-[12px]' : 'px-4 py-2 text-[13px]'
          }`}
        >
          <ArenaIcon name="spark" size={14} />
          <span className="whitespace-nowrap">{nearbyPromptText}</span>
        </button>
      )}

      <div
        data-testid="walkable-town-prop-dock"
        className={`pointer-events-auto flex max-w-full items-center gap-1.5 rounded-2xl border-2 border-[#181412] bg-[#0e1712]/90 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/30 ${
          compact
            ? 'va-scrollbar flex-nowrap overflow-x-auto px-2 py-1'
            : 'flex-wrap justify-center px-2.5 py-1.5'
        }`}
      >
        {visibleProps.map((prop) => {
          const label = pickBilingualText(prop.label, prop.labelZh, locale);
          const isNear = nearbyProp?.propId === prop.propId;
          const isPending = pendingPropId === prop.propId;
          return (
            <button
              key={prop.propId}
              type="button"
              data-testid={`town-prop-chip-${prop.kind}`}
              onClick={() => onSelectPropChip(prop)}
              className={`cursor-pointer rounded-lg border font-extrabold transition-colors ${
                compact
                  ? 'min-h-9 shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px]'
                  : 'px-2 py-1 text-[10.5px]'
              } ${
                isNear
                  ? 'border-[#f4c430] bg-[#2a210a] text-[#fde047]'
                  : isPending
                    ? 'border-[#38bdf8] bg-[#0c2738] text-[#7dd3fc]'
                    : 'border-[#181412] bg-[#16221b] text-[#d7cab4] hover:border-[#d4a44a] hover:text-[#fffdf5]'
              }`}
            >
              {label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={onToggleStats}
          className={`cursor-pointer rounded-lg border border-[#181412] bg-[#1a261f] font-extrabold text-[#5ee08d] ${
            compact
              ? 'min-h-9 shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px]'
              : 'px-2 py-1 text-[10.5px]'
          }`}
        >
          {messages.pve.levelShort(heroLevel)}
        </button>
      </div>
    </div>
  );
}
