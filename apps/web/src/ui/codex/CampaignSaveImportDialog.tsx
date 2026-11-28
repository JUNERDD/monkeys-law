import { useEffect, useId, useRef, useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import {
  CAMPAIGN_IMPORT_MAX_BYTES,
  parseCampaignProgressImport,
} from '../app/campaignProgressImport.js';
import { CAMPAIGN_PROGRESS_STORAGE_KEY } from '../app/campaignProgressStorage.js';
import type { LocalCampaignProgress } from '../app/campaignProgressStorage.js';
import { ModalFrame } from '../primitives.js';

interface CampaignSaveImportDialogProps {
  readonly currentChapters: number;
  readonly currentGold: number;
  readonly onReplace: (progress: LocalCampaignProgress) => boolean;
  readonly onClose: () => void;
}

export function CampaignSaveImportDialog({
  currentChapters,
  currentGold,
  onReplace,
  onClose,
}: CampaignSaveImportDialogProps): JSX.Element {
  const { messages } = useI18n();
  const copy = messages.pve.saveImport;
  const fieldId = useId();
  const [raw, setRaw] = useState('');
  const [preview, setPreview] = useState<LocalCampaignProgress | null>(null);
  const [error, setError] = useState<'invalid' | 'empty' | 'tooLarge' | 'storage' | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (preview) cancel.current?.focus({ preventScroll: true });
  }, [preview]);

  function previewSave(): void {
    const result = parseCampaignProgressImport(raw);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setPreview(result.progress);
  }

  return (
    <ModalFrame title={copy.title} maxWidth="lg" zIndex="top" onClose={onClose}>
      {preview ? (
        <>
          <dl className="grid gap-3 sm:grid-cols-2">
            {[
              [copy.current, copy.summary(currentChapters, currentGold)],
              [
                copy.incoming,
                copy.summary(preview.completedChapters.length, preview.partyGold ?? 0),
              ],
            ].map(([label, value]) => (
              <div key={label} className="va-recessed-well rounded-xl p-3">
                <dt className="va-text-sm text-[var(--ink-muted)]">{label}</dt>
                <dd className="mt-1 font-bold text-[var(--ink-primary)]">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="va-text-sm mt-4 text-[var(--ink-primary)]">{copy.replaceNotice}</p>
        </>
      ) : (
        <>
          <p id={fieldId + '-hint'} className="va-text-sm break-words text-[var(--ink-muted)]">
            {copy.instructions(CAMPAIGN_PROGRESS_STORAGE_KEY)}
          </p>
          <label htmlFor={fieldId} className="va-text-sm mt-4 mb-1 block font-bold">
            {copy.pasteLabel}
          </label>
          <textarea
            id={fieldId}
            data-game-initial
            value={raw}
            rows={5}
            spellCheck={false}
            aria-describedby={fieldId + '-hint'}
            aria-invalid={Boolean(error)}
            onChange={(event) => {
              const text = event.currentTarget.value;
              if (text.length > CAMPAIGN_IMPORT_MAX_BYTES) {
                setRaw('');
                setError('tooLarge');
                return;
              }
              setRaw(text);
              setError(null);
            }}
            className="va-recessed-well w-full resize-y rounded-lg border border-[var(--border-strong)] p-3 font-mono text-sm"
          />
        </>
      )}
      {error && (
        <p role="alert" className="va-text-sm mt-2 text-[#ffae91]">
          {copy[error]}
        </p>
      )}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button
          ref={cancel}
          type="button"
          onClick={onClose}
          className="va-hardware-switch va-text-sm min-h-10 rounded-lg px-4 font-bold"
        >
          {messages.matchMenu.cancel}
        </button>
        {preview ? (
          <button
            key="confirm"
            type="button"
            onClick={() => {
              if (!onReplace(preview)) setError('storage');
            }}
            className="va-btn-brawler-primary va-text-sm min-h-10 rounded-lg px-4 font-bold"
          >
            {copy.confirm}
          </button>
        ) : (
          <button
            key="preview"
            type="button"
            disabled={raw.length === 0}
            onClick={previewSave}
            className="va-btn-brawler-gold va-text-sm min-h-10 rounded-lg px-4 font-bold disabled:opacity-50"
          >
            {copy.preview}
          </button>
        )}
      </div>
    </ModalFrame>
  );
}
