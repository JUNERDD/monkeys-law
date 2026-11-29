import { ARENA_EVENT_BY_ID } from '@monkeys-law/shared';
import type { ArenaEventKind, PackedArenaEvent } from '@monkeys-law/shared';
import { useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { resolveAssetImgProps } from '../../render/assetUrl.js';
import { ArenaEventFallbackGlyph } from '../icons/hudEmblems.js';
import { ArenaEventProgress } from './ArenaEventProgress.js';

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
  const { name, subtitle } = messages.arenaEvents[event.kind];
  const incoming = event.phase === 'telegraph';
  return (
    <article className="va-field-event" aria-label={name} data-phase={event.phase}>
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
      <ArenaEventProgress event={event} layout="field" />
    </article>
  );
}
