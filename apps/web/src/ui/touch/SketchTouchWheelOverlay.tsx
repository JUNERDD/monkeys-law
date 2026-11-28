import { SKETCH_ATTACHMENTS, SKETCH_KINDS, SKETCH_KIND_LABELS } from '@monkeys-law/shared';
import type { SketchAttachment, SketchKind } from '@monkeys-law/shared';
import { useRef } from 'react';
import type { JSX, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import type { TranslationMessages } from '../../i18n/index.js';
import {
  TOUCH_WHEEL_RADIUS_PX,
  resolveTouchWheelAttachment,
} from '../../input/sketchWheelHelpers.js';
import { CEL_INK } from '../../render/mascot/celArtStyle.js';
import type { ActiveGamepadWheelDraft } from '../../render/sketch/sketchStore.js';
import { readSafeAreaInsetsFromDom } from '../app/arenaSafeInsets.js';
import { useDeviceCapabilities } from '../mobile/useDeviceCapabilities.js';
import { SKETCH_WHEEL_SIZE_PX, computeClampedSketchWheelLayout } from './sketchWheelLayout.js';

export { computeClampedSketchWheelLayout } from './sketchWheelLayout.js';
export type { ClampedSketchWheelLayout, SketchWheelLayoutParams } from './sketchWheelLayout.js';

export interface SketchMobileText {
  readonly sketchBtnLabel: string;
  readonly sketchHoldWheelHint: string;
  readonly sketchFreehandBarTitle: string;
  readonly sketchColorCycle: string;
  readonly sketchCommitDone: string;
  readonly sketchCancel: string;
  readonly sketchAttachNone: string;
  readonly sketchAttachScope: string;
  readonly sketchAttachHeavy: string;
  readonly sketchAttachMine: string;
}

export function resolveSketchTouchText(
  mobile: TranslationMessages['mobile'] | undefined,
  locale: 'en' | 'zh-CN',
): SketchMobileText {
  const isZh = locale === 'zh-CN';
  return {
    sketchBtnLabel: mobile?.sketchBtnLabel ?? (isZh ? '灵墨' : 'INK'),
    sketchHoldWheelHint:
      mobile?.sketchHoldWheelHint ??
      (isZh ? '轻点手绘 · 长按轮盘' : 'Tap to draw · Hold for wheel'),
    sketchFreehandBarTitle: mobile?.sketchFreehandBarTitle ?? (isZh ? '自由手绘' : 'Freehand Ink'),
    sketchColorCycle: mobile?.sketchColorCycle ?? (isZh ? '换色' : 'Color'),
    sketchCommitDone: mobile?.sketchCommitDone ?? (isZh ? '完成' : 'Done'),
    sketchCancel: mobile?.sketchCancel ?? (isZh ? '取消' : 'Cancel'),
    sketchAttachNone: mobile?.sketchAttachNone ?? (isZh ? '无配件' : 'None'),
    sketchAttachScope: mobile?.sketchAttachScope ?? (isZh ? '瞄准镜' : 'Scope'),
    sketchAttachHeavy: mobile?.sketchAttachHeavy ?? (isZh ? '重锤头' : 'Heavy'),
    sketchAttachMine: mobile?.sketchAttachMine ?? (isZh ? '引信雷' : 'Mine'),
  };
}

function attachmentLabel(att: SketchAttachment, text: SketchMobileText): string {
  if (att === 'scope') return text.sketchAttachScope;
  if (att === 'heavy_head') return text.sketchAttachHeavy;
  if (att === 'fuse_mine') return text.sketchAttachMine;
  return text.sketchAttachNone;
}

function sectorPathD(cx: number, cy: number, r: number, startRad: number, endRad: number): string {
  const x1 = cx + Math.cos(startRad) * r;
  const y1 = cy + Math.sin(startRad) * r;
  const x2 = cx + Math.cos(endRad) * r;
  const y2 = cy + Math.sin(endRad) * r;
  return `M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
}

const WHEEL_SIZE = SKETCH_WHEEL_SIZE_PX;
const WHEEL_CX = WHEEL_SIZE * 0.5;
const WHEEL_CY = WHEEL_SIZE * 0.5;
const SECTOR_STEP = (Math.PI * 2) / SKETCH_KINDS.length;
const LABEL_RADIUS = TOUCH_WHEEL_RADIUS_PX * 0.64;

export interface SketchTouchWheelOverlayProps {
  readonly locale: 'en' | 'zh-CN';
  readonly text: SketchMobileText;
  readonly selectedIndex: number | null;
  readonly inCancelDeadzone: boolean;
  readonly selectedAttachment: SketchAttachment;
  readonly selectedColor: string;
  readonly previewDraft: ActiveGamepadWheelDraft | null;
  readonly leftHandedMirror: boolean;
  readonly anchorX?: number;
  readonly anchorY?: number;
  readonly onSelectAttachment: (att: SketchAttachment) => void;
  readonly onCycleColor: () => void;
}

export function SketchTouchWheelOverlay({
  locale,
  text,
  selectedIndex,
  inCancelDeadzone,
  selectedAttachment,
  selectedColor,
  previewDraft,
  leftHandedMirror,
  anchorX,
  anchorY,
  onSelectAttachment,
  onCycleColor,
}: SketchTouchWheelOverlayProps): JSX.Element {
  const { viewportWidth, viewportHeight } = useDeviceCapabilities();
  const safeInsets = readSafeAreaInsetsFromDom();
  const layout = computeClampedSketchWheelLayout({
    ...(anchorX !== undefined ? { anchorX } : {}),
    ...(anchorY !== undefined ? { anchorY } : {}),
    viewportWidth,
    viewportHeight,
    leftHandedMirror,
    safeTop: safeInsets.top,
    safeBottom: safeInsets.bottom,
    safeLeft: safeInsets.left,
    safeRight: safeInsets.right,
  });
  const activeKind: SketchKind | null =
    selectedIndex !== null ? (SKETCH_KINDS[selectedIndex] ?? null) : null;
  const effectiveAttachment = activeKind
    ? resolveTouchWheelAttachment(activeKind, selectedAttachment)
    : selectedAttachment;
  const canAfford = previewDraft?.canAfford ?? true;
  const costLabel = previewDraft ? `${previewDraft.chalkCost}` : '--';

  const suppressNextColorClickRef = useRef(false);
  const stopPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    e.stopPropagation();
  };
  const handleColorPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    suppressNextColorClickRef.current = true;
    onCycleColor();
  };
  const handleColorClick = (e: ReactMouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (suppressNextColorClickRef.current) {
      suppressNextColorClickRef.current = false;
      return;
    }
    onCycleColor();
  };

  return (
    <div
      data-testid="sketch-touch-wheel"
      data-cancel-deadzone={inCancelDeadzone ? 'true' : 'false'}
      data-selected-kind={activeKind ?? 'none'}
      data-wheel-center-x={String(layout.wheelCenterX)}
      data-wheel-center-y={String(layout.wheelCenterY)}
      className="va-touch-none pointer-events-none fixed inset-0 z-[45] select-none"
    >
      <div
        data-testid="sketch-touch-wheel-dial"
        className="pointer-events-auto fixed"
        style={{
          left: `${layout.wheelLeft}px`,
          top: `${layout.wheelTop}px`,
          width: `${WHEEL_SIZE}px`,
          height: `${WHEEL_SIZE}px`,
        }}
      >
        <svg
          width={WHEEL_SIZE}
          height={WHEEL_SIZE}
          viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`}
          className="overflow-visible drop-shadow-[0_4px_0_#181412]"
          aria-hidden="true"
        >
          <circle
            cx={WHEEL_CX}
            cy={WHEEL_CY}
            r={TOUCH_WHEEL_RADIUS_PX}
            fill="rgba(16, 28, 22, 0.92)"
            stroke={CEL_INK}
            strokeWidth={3.2}
          />
          {SKETCH_KINDS.map((kind, i) => {
            const startA = i * SECTOR_STEP - Math.PI * 0.5 - SECTOR_STEP * 0.5;
            const endA = startA + SECTOR_STEP;
            const midA = (startA + endA) * 0.5;
            const isSelected = !inCancelDeadzone && selectedIndex === i;
            const fill = isSelected
              ? canAfford
                ? `${selectedColor}55`
                : 'rgba(239, 68, 68, 0.45)'
              : 'transparent';
            const lx = WHEEL_CX + Math.cos(midA) * LABEL_RADIUS;
            const ly = WHEEL_CY + Math.sin(midA) * LABEL_RADIUS;
            return (
              <g
                key={kind}
                data-testid={`sketch-wheel-sector-${kind}`}
                data-selected={isSelected ? 'true' : 'false'}
              >
                <path
                  d={sectorPathD(WHEEL_CX, WHEEL_CY, TOUCH_WHEEL_RADIUS_PX - 2, startA, endA)}
                  fill={fill}
                  stroke={CEL_INK}
                  strokeWidth={1.8}
                />
                <text
                  x={lx}
                  y={ly}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={isSelected ? '#FEF08A' : '#E2E8F0'}
                  fontSize={isSelected ? 11 : 9.5}
                  fontWeight={isSelected ? 900 : 700}
                  stroke={CEL_INK}
                  strokeWidth={2.2}
                  paintOrder="stroke"
                >
                  {SKETCH_KIND_LABELS[kind][locale]}
                </text>
              </g>
            );
          })}
          <circle
            data-testid="sketch-touch-wheel-cancel-hub"
            cx={WHEEL_CX}
            cy={WHEEL_CY}
            r={22}
            fill={inCancelDeadzone ? '#991B1B' : '#1E293B'}
            stroke={CEL_INK}
            strokeWidth={2.8}
          />
          <text
            x={WHEEL_CX}
            y={WHEEL_CY}
            textAnchor="middle"
            dominantBaseline="central"
            fill={inCancelDeadzone ? '#FECACA' : '#FEF08A'}
            fontSize={9}
            fontWeight={900}
          >
            {inCancelDeadzone ? text.sketchCancel : costLabel}
          </text>
        </svg>
      </div>

      <div
        data-testid="sketch-wheel-attachments"
        style={{
          left: `${layout.attachLeft}px`,
          top: `${layout.attachTop}px`,
          maxWidth: `${layout.attachMaxWidth}px`,
        }}
        className="pointer-events-auto fixed flex flex-nowrap items-center justify-center gap-1 overflow-x-auto rounded-xl border-[2.5px] border-[#181412] bg-[#101c16]/94 px-1 py-1 shadow-[0_3px_0_#181412] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {SKETCH_ATTACHMENTS.map((att) => {
          const active = selectedAttachment === att;
          const applied = active && effectiveAttachment === att;
          return (
            <button
              key={att}
              type="button"
              data-testid={`sketch-attach-${att}`}
              data-active={active ? 'true' : 'false'}
              onPointerDown={(e) => {
                stopPointerDown(e);
                onSelectAttachment(att);
              }}
              onClick={(e: ReactMouseEvent<HTMLButtonElement>) => {
                e.stopPropagation();
                onSelectAttachment(att);
              }}
              className={`min-h-[30px] shrink-0 whitespace-nowrap rounded-lg border-2 border-[#181412] px-1.5 py-0.5 text-[10px] font-black tracking-tight transition-colors ${
                applied
                  ? 'bg-[#FDE047] text-[#181412]'
                  : active
                    ? 'bg-[#38BDF8] text-[#181412]'
                    : 'bg-[#1e293b] text-[#E2E8F0]'
              }`}
            >
              {attachmentLabel(att, text)}
            </button>
          );
        })}
        <button
          type="button"
          data-testid="sketch-wheel-color-btn"
          onPointerDown={handleColorPointerDown}
          onClick={handleColorClick}
          className="flex min-h-[30px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border-2 border-[#181412] bg-[#1e293b] px-1.5 py-0.5 text-[10px] font-black text-[#FFFDF5]"
        >
          <span
            className="inline-block h-3 w-3 rounded-full border-[1.5px] border-[#181412]"
            style={{ backgroundColor: selectedColor }}
          />
          <span>{text.sketchColorCycle}</span>
        </button>
      </div>
    </div>
  );
}
