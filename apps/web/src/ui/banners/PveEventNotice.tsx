import { ARENA_EVENT_BY_ID } from '@monkeys-law/shared';
import type { ArenaEventKind, PackedArenaEvent } from '@monkeys-law/shared';
import { useState } from 'react';
import type { CSSProperties, JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { resolveAssetImgProps } from '../../render/assetUrl.js';
import { ArenaEventFallbackGlyph } from '../icons/hudEmblems.js';

export function PveEventEmblem({ kind }: { readonly kind: ArenaEventKind }): JSX.Element {
  const { artPath, accentColor } = ARENA_EVENT_BY_ID[kind];
  const [failedPath, setFailedPath] = useState<string | null>(null);
  return (
    <span className="va-event-emblem" aria-hidden="true">
      {failedPath === artPath ? (
        <ArenaEventFallbackGlyph kind={kind} color={accentColor} size={30} />
      ) : (
        <img {...resolveAssetImgProps(artPath)} alt="" onError={() => setFailedPath(artPath)} />
      )}
    </span>
  );
}

export function PveEventNotice({ event }: { readonly event: PackedArenaEvent }): JSX.Element {
  const { messages } = useI18n();
  const def = ARENA_EVENT_BY_ID[event.kind];
  const { name, subtitle } = messages.arenaEvents[event.kind];
  const incoming = event.phase === 'telegraph';
  const progress = Math.min(1, Math.max(0, event.progress));
  return (
    <article
      className="va-field-event"
      aria-label={name}
      data-phase={event.phase}
      style={{ '--event-color': def.color } as CSSProperties}
    >
      <PveEventEmblem kind={event.kind} />
      <div className="va-event-copy">
        <div className="va-event-byline">
          <span className="va-event-phase">
            {incoming ? messages.phaseBanners.eventIncoming : messages.phaseBanners.eventActive}
          </span>
          <span className="va-event-time">
            {messages.common.secondsShort(Math.max(0, Math.ceil(event.timeLeftSec)))}
          </span>
        </div>
        <strong>{name}</strong>
        <p>{subtitle}</p>
      </div>
      <div className="va-event-progress" aria-hidden="true">
        <i style={{ transform: `scaleX(${progress})` }} />
      </div>
    </article>
  );
}
