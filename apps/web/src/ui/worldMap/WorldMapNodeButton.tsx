import type { PveWorldMapNodeDef, PveWorldMapNodeId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { TownBastionGlyph } from '../icons/townEmblems.js';
import { KINGDOM_COLOR, NODE_KIND_ICON_NAME } from './worldMapGeometry.js';
import type { WorldMapLabelPlacement } from './worldMapGeometry.js';

export interface WorldMapNodeButtonProps {
  readonly node: PveWorldMapNodeDef;
  readonly unlocked: boolean;
  readonly labelUnlocked?: boolean;
  readonly completed: boolean;
  readonly isCurrent: boolean;
  readonly isSelected: boolean;
  readonly compact?: boolean;
  readonly labelPlacement?: WorldMapLabelPlacement;
  readonly onSelectNode: (nodeId: PveWorldMapNodeId, keyboard?: boolean) => void;
}

export function WorldMapNodeButton({
  node,
  unlocked,
  labelUnlocked,
  completed,
  isCurrent,
  isSelected,
  compact = false,
  labelPlacement,
  onSelectNode,
}: WorldMapNodeButtonProps): JSX.Element {
  const { locale, messages } = useI18n();
  const accent = KINGDOM_COLOR[node.kingdom] ?? '#F4C430';
  const title = pickBilingualText(node.title, node.titleZh, locale);
  const isBigStage = node.kind === 'stage';
  const isTown = node.kind === 'town';
  const isAvailable = (labelUnlocked ?? unlocked) && !completed;
  const alwaysShowLabel = isSelected || isCurrent || isAvailable;
  const resolvedPlacement: WorldMapLabelPlacement = labelPlacement ?? {
    vertical: node.y >= 0.76 ? 'above' : 'below',
    horizontal: node.x <= 0.14 ? 'left' : node.x >= 0.86 ? 'right' : 'center',
  };
  const labelPositionClass =
    resolvedPlacement.side === 'right'
      ? `left-full top-1/2 -translate-y-1/2 ${compact ? 'ml-1' : 'ml-1.5'}`
      : resolvedPlacement.side === 'left'
        ? `right-full top-1/2 -translate-y-1/2 ${compact ? 'mr-1' : 'mr-1.5'}`
        : `${
            resolvedPlacement.vertical === 'above'
              ? compact
                ? 'bottom-full mb-0.5'
                : 'bottom-full mb-1'
              : compact
                ? 'top-full mt-0.5'
                : 'top-full mt-1'
          } ${
            resolvedPlacement.horizontal === 'left'
              ? 'left-0'
              : resolvedPlacement.horizontal === 'right'
                ? 'right-0'
                : 'left-1/2 -translate-x-1/2'
          }`;

  return (
    <button
      type="button"
      data-testid={`map-node-${node.id}`}
      aria-pressed={isSelected}
      data-game-initial={isSelected || undefined}
      aria-label={`${title} (${completed ? messages.pve.nodeCompleted : unlocked ? (isTown ? messages.pve.enterTown : messages.pve.enterStage) : messages.pve.nodeLocked})`}
      title={title}
      tabIndex={unlocked ? 0 : -1}
      data-game-arrow-stop={!unlocked || undefined}
      onClick={(event) => onSelectNode(node.id, event.detail === 0)}
      style={{
        left: `${node.x * 100}%`,
        top: `${node.y * 100}%`,
      }}
      className={`group absolute flex min-h-10 min-w-10 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center transition-transform duration-150 hover:z-30 hover:scale-115 ${
        isSelected ? 'z-25 scale-110' : 'z-20'
      }`}
    >
      <span
        style={{
          borderColor: isSelected
            ? '#FFFDF5'
            : isTown && unlocked
              ? '#F4C430'
              : completed
                ? '#F4C430'
                : unlocked
                  ? accent
                  : '#94A3B8',
          boxShadow: isSelected
            ? '0 0 0 2.5px #181412, 0 0 0 5px #F4C430, 0 4px 0 3px #12100e'
            : isCurrent
              ? '0 0 0 2.5px #181412, 0 0 0 4.5px #F4C430, 0 3px 0 2px #12100e'
              : '0 0 0 2px #181412, 0 3px 0 #12100e',
        }}
        className={`relative flex items-center justify-center border-[2.5px] ${
          isTown ? 'rounded-[10px]' : 'rounded-full'
        } ${
          compact
            ? isBigStage || isTown
              ? 'h-7 w-7'
              : 'h-6 w-6'
            : isBigStage || isTown
              ? 'h-8 w-8 sm:h-9 sm:w-9'
              : 'h-7 w-7 sm:h-8 sm:w-8'
        } ${
          isTown && unlocked
            ? 'bg-gradient-to-b from-[#4c3410] to-[#231807] text-[#FEF08A]'
            : completed
              ? 'bg-gradient-to-b from-[#3d2d0d] to-[#231907] text-[#FDE047]'
              : unlocked
                ? 'bg-gradient-to-b from-[#1e3325] to-[#0f1d14] text-[#FFFDF5]'
                : 'bg-gradient-to-b from-[#2b3748] to-[#1a2230] text-[#CBD5E1]'
        }`}
      >
        {isSelected && (
          <span
            aria-hidden="true"
            className={`va-node-beacon-ring pointer-events-none absolute -inset-2 border-[2.5px] border-[#FEF08A] ${
              isTown ? 'rounded-[13px]' : 'rounded-full'
            }`}
          />
        )}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-[2px] border border-white/15 ${
            isTown ? 'rounded-[7px]' : 'rounded-full'
          }`}
        />
        {!unlocked ? (
          <ArenaIcon name="lock" size={13} />
        ) : node.kind === 'town' ? (
          <TownBastionGlyph size={18} />
        ) : (
          <ArenaIcon name={NODE_KIND_ICON_NAME[node.kind]} size={isBigStage ? 15 : 13} />
        )}
        {completed && (
          <span
            aria-hidden="true"
            className="absolute -right-1 -bottom-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border-[1.5px] border-[#181412] bg-gradient-to-b from-[#34D399] to-[#059669] text-[#181412] shadow-[0_1.5px_0_#12100e]"
          >
            <ArenaIcon name="check" size={9} />
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        data-testid={`map-node-label-${node.id}`}
        data-label-vertical={resolvedPlacement.vertical}
        data-label-horizontal={resolvedPlacement.horizontal}
        data-label-side={resolvedPlacement.side ?? 'none'}
        className={`pointer-events-none absolute ${labelPositionClass} whitespace-nowrap rounded-[6px] border-[2px] border-[#181412] bg-[#1e1710] font-black tracking-[0.02em] text-[#FFFDF5] shadow-[0_2.5px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/55 transition-opacity duration-150 ${
          compact
            ? 'max-w-[84px] truncate px-1 py-[1px] text-[8px] leading-tight'
            : 'px-2 py-[2px] text-[10px]'
        } ${alwaysShowLabel ? 'z-30 opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'}`}
      >
        {title}
      </span>
    </button>
  );
}
