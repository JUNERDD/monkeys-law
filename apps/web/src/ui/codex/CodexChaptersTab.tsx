import { MAIN_CAMPAIGN_CHAPTERS } from '@monkeys-law/shared';
import type { MainChapterId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { CampaignMissionCard } from '../shared/CampaignMissionCard.js';

export interface CodexChaptersTabProps {
  readonly clearedChaptersSet: ReadonlySet<MainChapterId>;
}

export function CodexChaptersTab({ clearedChaptersSet }: CodexChaptersTabProps): JSX.Element {
  return (
    <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {MAIN_CAMPAIGN_CHAPTERS.map((ch) => (
        <CampaignMissionCard
          key={ch.id}
          mission={ch}
          cleared={clearedChaptersSet.has(ch.id as MainChapterId)}
          variant="codex"
        />
      ))}
    </div>
  );
}
