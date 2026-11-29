import { ARENA_EVENT_BY_ID } from '@monkeys-law/shared';
import type { PackedArenaEvent } from '@monkeys-law/shared';
import type { CSSProperties, JSX } from 'react';
import './combatNotices.css';

interface ArenaEventProgressProps {
  readonly event: PackedArenaEvent;
  readonly layout: 'field' | 'plaque' | 'ticker';
}

/** Only the shallow rail is clipped to the corner of its notice. */
export function ArenaEventProgress({ event, layout }: ArenaEventProgressProps): JSX.Element {
  const { color, accentColor } = ARENA_EVENT_BY_ID[event.kind];
  const progress = Math.min(1, Math.max(0, event.progress));
  return (
    <div
      aria-hidden="true"
      className="va-event-rail"
      data-layout={layout}
      style={{ '--event-color': color, '--event-accent': accentColor } as CSSProperties}
    >
      <div className="va-event-track">
        <i style={{ transform: `scaleX(${progress})` }} />
      </div>
    </div>
  );
}
