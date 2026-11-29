import type { HeroPveProgress, PackedPlayer } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import './partyVitals.css';

interface MeterProps {
  readonly kind: 'hp' | 'mp' | 'xp' | 'revive';
  readonly label: string;
  readonly value: number;
  readonly max: number;
}

function Meter({ kind, label, value, max }: MeterProps): JSX.Element {
  return (
    <div
      data-testid={kind === 'revive' ? undefined : `pve-hero-${kind}-bar`}
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemax={max}
      title={label}
      className={`va-party-meter va-party-${kind}`}
    >
      <i style={{ width: `${(value / max) * 100}%` }} />
    </div>
  );
}

interface PvePartyVitalsProps {
  readonly player: PackedPlayer;
  readonly heroProgress: HeroPveProgress | undefined;
  readonly compact: boolean;
}

export function PvePartyVitals({
  player: p,
  heroProgress,
  compact,
}: PvePartyVitalsProps): JSX.Element {
  const { messages } = useI18n();
  const maxHp = Math.max(1, Math.round(p.maxHp ?? 100));
  const hp = Math.max(0, Math.min(maxHp, Math.round(p.hp ?? maxHp)));
  const maxMana = Math.max(1, Math.round(p.maxMana ?? 100));
  const mana = Math.max(0, Math.min(maxMana, Math.round(p.mana ?? maxMana)));
  const revivePct = Math.min(100, Math.max(0, (p.downedReviveProgress ?? 0) * 100));
  const downed = p.lifecycle === 'ELIMINATED' || (p.downedReviveProgress ?? 0) > 0;
  const reviveLabel = revivePct
    ? messages.pve.revivingBadge(Math.round(revivePct))
    : messages.pve.downedBadge;
  const ultPct = Math.min(100, Math.max(0, Math.round(p.ultimateCharge ?? 0)));
  const ready =
    ultPct === 100 && p.lifecycle !== 'ELIMINATED' && p.lifecycle !== 'SPECTATOR_QUEUED';
  const xpPct = heroProgress
    ? Math.min(100, Math.max(0, (heroProgress.xp / Math.max(1, heroProgress.xpToNext)) * 100))
    : ultPct;
  const ultLabel = ready
    ? messages.phaseBanners.ultimateReady
    : messages.phaseBanners.ultimateCharging(ultPct);
  const xpLabel = heroProgress
    ? `XP ${heroProgress.xp}/${heroProgress.xpToNext} · ${ultLabel}`
    : ultLabel;
  const hpLabel = `${messages.pve.hpLabel} ${hp}/${maxHp}`;
  const mpLabel = `${messages.pve.manaLabel} ${mana}/${maxMana}`;

  return (
    <div
      className="va-party-vitals"
      data-low-hp={(!downed && hp > 0 && hp / maxHp <= 0.25) || undefined}
      data-secondary={ready || !heroProgress ? 'ultimate' : 'xp'}
      data-ready={ready || undefined}
    >
      {downed ? (
        <div className="va-party-revival">
          <span data-testid={compact ? `pve-compact-downed-${p.id}` : undefined}>
            {reviveLabel}
          </span>
          <Meter kind="revive" label={reviveLabel} value={revivePct} max={100} />
        </div>
      ) : (
        <div className="va-party-health">
          <Meter kind="hp" label={hpLabel} value={hp} max={maxHp} />
          {!compact && (
            <span aria-hidden="true">
              {hp}
              <span className="va-party-hp-max">/{maxHp}</span>
            </span>
          )}
        </div>
      )}
      {(!downed || !compact) && (
        <div className="va-party-secondary">
          {!downed && (
            <>
              {!compact && <span>{messages.pve.manaLabel}</span>}
              <Meter kind="mp" label={mpLabel} value={mana} max={maxMana} />
            </>
          )}
          {!compact && (
            <span>{ready || !heroProgress ? messages.phaseBanners.ultShort : 'XP'}</span>
          )}
          <Meter kind="xp" label={xpLabel} value={ready ? 100 : xpPct} max={100} />
        </div>
      )}
    </div>
  );
}
