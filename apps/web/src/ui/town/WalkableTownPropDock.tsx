import type { TownInteractivePropDef } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';

export interface WalkableTownPropDockProps {
  readonly visibleProps: readonly TownInteractivePropDef[];
  readonly nearbyProp: TownInteractivePropDef | null;
  readonly pendingPropId: string | null;
  readonly heroLevel: number;
  readonly onActivateInRangeProp: (prop: TownInteractivePropDef) => void;
  readonly onSelectPropChip: (prop: TownInteractivePropDef) => void;
  readonly onToggleStats: () => void;
}

export function WalkableTownPropDock({
  visibleProps,
  nearbyProp,
  pendingPropId,
  heroLevel,
  onActivateInRangeProp,
  onSelectPropChip,
  onToggleStats,
}: WalkableTownPropDockProps): JSX.Element {
  const { locale, messages } = useI18n();
  const wtText = messages.loreExpansion.walkableTown;

  return (
    <div className="flex flex-col items-center gap-2">
      {nearbyProp && (
        <button
          type="button"
          data-testid="walkable-town-nearby-prompt"
          onClick={() => onActivateInRangeProp(nearbyProp)}
          className="va-btn-brawler-gold pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-2xl border-[2.5px] border-[#181412] px-4 py-2 text-[13px] font-black shadow-[0_4px_0_#12100e]"
        >
          <ArenaIcon name="spark" size={14} />
          <span>
            {wtText.promptInteract(pickBilingualText(nearbyProp.label, nearbyProp.labelZh, locale))}
          </span>
        </button>
      )}

      <div
        data-testid="walkable-town-prop-dock"
        className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border-2 border-[#181412] bg-[#0e1712]/90 px-2.5 py-1.5 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/30"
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
              className={`cursor-pointer rounded-lg border px-2 py-1 text-[10.5px] font-extrabold transition-colors ${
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
          className="cursor-pointer rounded-lg border border-[#181412] bg-[#1a261f] px-2 py-1 text-[10.5px] font-extrabold text-[#5ee08d]"
        >
          {messages.pve.levelShort(heroLevel)}
        </button>
      </div>
    </div>
  );
}
