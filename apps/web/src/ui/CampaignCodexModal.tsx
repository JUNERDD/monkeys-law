import type { CampaignRelicId, EasterEggId, MainChapterId, SideQuestId } from '@monkeys-law/shared';
import { useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../i18n/index.js';
import { CodexChaptersTab } from './codex/CodexChaptersTab.js';
import { CodexQuestsRelicsTab } from './codex/CodexQuestsRelicsTab.js';
import { CodexSecretsTab } from './codex/CodexSecretsTab.js';
import { ArenaIcon } from './icons.js';
import { ModalFrame } from './primitives.js';

export type CodexTab = 'chapters' | 'quests_relics' | 'secrets';

export interface CampaignCodexModalProps {
  readonly completedChapters: readonly MainChapterId[];
  readonly completedSideQuests: readonly SideQuestId[];
  readonly discoveredSecrets: readonly EasterEggId[];
  readonly activeRelicIds?: readonly CampaignRelicId[];
  readonly initialTab?: CodexTab;
  readonly onClose: () => void;
}

export function CampaignCodexModal({
  completedChapters,
  completedSideQuests,
  discoveredSecrets,
  activeRelicIds = [],
  initialTab = 'chapters',
  onClose,
}: CampaignCodexModalProps): JSX.Element {
  const { messages } = useI18n();
  const [activeTab, setActiveTab] = useState<CodexTab>(initialTab);

  const clearedChaptersSet = new Set<MainChapterId>(completedChapters);
  const clearedQuestsSet = new Set<SideQuestId>(completedSideQuests);
  const discoveredSecretsSet = new Set<EasterEggId>(discoveredSecrets);
  const activeRelicsSet = new Set<CampaignRelicId>(activeRelicIds);

  const tabs: readonly { readonly id: CodexTab; readonly label: string }[] = [
    { id: 'chapters', label: messages.pve.tabChapters },
    { id: 'quests_relics', label: messages.pve.tabQuestsRelics },
    { id: 'secrets', label: messages.pve.tabSecrets },
  ];

  return (
    <ModalFrame
      maxWidth="2xl"
      zIndex="top"
      onClose={onClose}
      title={messages.pve.codexTitle}
      subtitle={messages.pve.codexSubtitle(
        clearedChaptersSet.size,
        clearedQuestsSet.size,
        discoveredSecretsSet.size,
      )}
      headerRight={
        <button
          type="button"
          onClick={onClose}
          aria-label={messages.common.close}
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
        >
          <ArenaIcon name="close" size={16} />
        </button>
      }
    >
      <div
        role="tablist"
        aria-label={messages.pve.codexTitle}
        className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] p-1"
      >
        {tabs.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`va-text-sm flex-1 cursor-pointer rounded-lg px-3 py-1.5 font-bold transition-[background-color,color] duration-150 ${
                selected
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)] shadow-sm'
                  : 'text-[var(--ink-muted)] hover:bg-[var(--surface-tint)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'chapters' && <CodexChaptersTab clearedChaptersSet={clearedChaptersSet} />}

      {activeTab === 'quests_relics' && (
        <CodexQuestsRelicsTab
          clearedQuestsSet={clearedQuestsSet}
          activeRelicsSet={activeRelicsSet}
        />
      )}

      {activeTab === 'secrets' && <CodexSecretsTab discoveredSecretsSet={discoveredSecretsSet} />}
    </ModalFrame>
  );
}
