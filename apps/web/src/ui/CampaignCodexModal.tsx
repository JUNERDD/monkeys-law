import type {
  CampaignRelicId,
  ConservedEpochState,
  EasterEggId,
  MainChapterId,
  SideQuestId,
} from '@monkeys-law/shared';
import { useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../i18n/index.js';
import type { LocalCampaignProgress } from './app/campaignProgressStorage.js';
import { CampaignSaveImportDialog } from './codex/CampaignSaveImportDialog.js';
import { CodexBestiaryRosterTab } from './codex/CodexBestiaryRosterTab.js';
import { CodexChaptersTab } from './codex/CodexChaptersTab.js';
import { CodexQuestsRelicsTab } from './codex/CodexQuestsRelicsTab.js';
import { CodexSealsTab } from './codex/CodexSealsTab.js';
import { CodexSecretsTab } from './codex/CodexSecretsTab.js';
import { ArenaIcon } from './icons.js';
import { ModalFrame } from './primitives.js';

export type CodexTab = 'chapters' | 'quests_relics' | 'bestiary' | 'seals' | 'secrets';

export interface CampaignCodexModalProps {
  readonly completedChapters: readonly MainChapterId[];
  readonly completedSideQuests: readonly SideQuestId[];
  readonly discoveredSecrets: readonly EasterEggId[];
  readonly activeRelicIds?: readonly CampaignRelicId[];
  readonly epochState?: ConservedEpochState;
  readonly sketchBrawlMatches?: number;
  readonly initialTab?: CodexTab;
  readonly onReplaceCampaignProgress?: (progress: LocalCampaignProgress) => boolean;
  readonly partyGold?: number;
  readonly onClose: () => void;
}

export function CampaignCodexModal({
  completedChapters,
  completedSideQuests,
  discoveredSecrets,
  activeRelicIds = [],
  epochState,
  sketchBrawlMatches,
  initialTab = 'chapters',
  onReplaceCampaignProgress,
  partyGold = 0,
  onClose,
}: CampaignCodexModalProps): JSX.Element {
  const { messages } = useI18n();
  const [activeTab, setActiveTab] = useState<CodexTab>(initialTab);

  const [importOpen, setImportOpen] = useState(false);
  const [imported, setImported] = useState(false);

  const clearedChaptersSet = new Set<MainChapterId>(completedChapters);
  const clearedQuestsSet = new Set<SideQuestId>(completedSideQuests);
  const discoveredSecretsSet = new Set<EasterEggId>(discoveredSecrets);
  const activeRelicsSet = new Set<CampaignRelicId>(activeRelicIds);

  const tabs: readonly { readonly id: CodexTab; readonly label: string }[] = [
    { id: 'chapters', label: messages.pve.tabChapters },
    { id: 'quests_relics', label: messages.pve.tabQuestsRelics },
    { id: 'bestiary', label: messages.loreExpansion.codexLore.tabBestiary },
    { id: 'seals', label: messages.loreExpansion.codexLore.tabSeals },
    { id: 'secrets', label: messages.pve.tabSecrets },
  ];

  return (
    <>
      <ModalFrame
        maxWidth="3xl"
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
            className="va-hardware-switch inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          >
            <ArenaIcon name="close" size={16} />
          </button>
        }
      >
        {onReplaceCampaignProgress && (
          <div className="mb-3 flex flex-wrap items-center justify-end gap-3">
            {imported && (
              <span role="status" className="va-text-sm text-[#9ee6bc]">
                {messages.pve.saveImport.success}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setImported(false);
                setImportOpen(true);
              }}
              className="va-hardware-switch va-text-sm inline-flex min-h-9 items-center gap-2 rounded-lg px-3 font-bold"
            >
              {messages.pve.saveImport.title}
            </button>
          </div>
        )}
        <div
          role="tablist"
          aria-label={messages.pve.codexTitle}
          className="flex flex-wrap gap-1 rounded-xl border-2 border-[#181412] bg-[#0d1611] p-1 shadow-[inset_0_2px_3px_rgba(0,0,0,0.55)] sm:flex-nowrap"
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
                className={`flex-1 cursor-pointer whitespace-nowrap rounded-lg px-2 py-1.5 text-[12px] font-extrabold transition-[background-color,color,border-color] duration-150 ${
                  selected
                    ? 'border-[1.5px] border-[#181412] bg-[var(--accent-primary)] text-[var(--accent-ink)] shadow-[0_2px_0_#12100e,inset_0_1px_0_rgba(255,253,244,0.28)]'
                    : 'border-[1.5px] border-transparent text-[var(--ink-muted)] hover:bg-[var(--surface-tint)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeTab === 'chapters' && (
          <CodexChaptersTab
            clearedChaptersSet={clearedChaptersSet}
            {...(epochState ? { epochState } : {})}
          />
        )}

        {activeTab === 'quests_relics' && (
          <CodexQuestsRelicsTab
            clearedQuestsSet={clearedQuestsSet}
            activeRelicsSet={activeRelicsSet}
          />
        )}

        {activeTab === 'bestiary' && (
          <CodexBestiaryRosterTab
            completedSideQuests={completedSideQuests}
            {...(epochState ? { epochState } : {})}
            {...(sketchBrawlMatches !== undefined ? { sketchBrawlMatches } : {})}
          />
        )}

        {activeTab === 'seals' && <CodexSealsTab {...(epochState ? { epochState } : {})} />}

        {activeTab === 'secrets' && <CodexSecretsTab discoveredSecretsSet={discoveredSecretsSet} />}
      </ModalFrame>
      {importOpen && onReplaceCampaignProgress && (
        <CampaignSaveImportDialog
          currentChapters={completedChapters.length}
          currentGold={partyGold}
          onClose={() => setImportOpen(false)}
          onReplace={(next) => {
            if (!onReplaceCampaignProgress(next)) return false;
            setImported(true);
            setImportOpen(false);
            return true;
          }}
        />
      )}
    </>
  );
}
