import { WEAPON_BY_ID } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { memo, useEffect, useRef } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { FighterAvatar } from '../icons.js';
import { HeroDockSkillStrip, HeroDockWeaponBadge } from './HeroDockSubparts.js';

function getDamageColorClass(damagePct: number): string {
  if (damagePct >= 150) return 'text-[#FF4D4F] animate-pulse';
  if (damagePct >= 100) return 'text-[#FF7A2F]';
  if (damagePct >= 50) return 'text-[#FFD15C]';
  return 'text-[#FFFDF5]';
}

export interface HeroDockCardProps {
  readonly player: PackedPlayer;
  readonly resolvedLocalId: string | null;
  readonly isPveActive: boolean;
  readonly topScore: number;
  readonly maxStocks: number;
}

function HeroDockCardInner({
  player: p,
  resolvedLocalId,
  isPveActive,
  topScore,
  maxStocks,
}: HeroDockCardProps): JSX.Element {
  const { messages } = useI18n();
  const isLocal = resolvedLocalId !== null && p.id === resolvedLocalId;
  const isLeader = !isPveActive && topScore > 0 && p.score === topScore;
  const isAlly = isPveActive && !isLocal && (p.team === 'heroes' || p.role === 'ally');
  const reviveProgress = p.downedReviveProgress ?? 0;
  const isDownedPve = isPveActive && (p.lifecycle === 'ELIMINATED' || reviveProgress > 0);
  const isEliminated = p.lifecycle === 'ELIMINATED' || p.lifecycle === 'SPECTATOR_QUEUED';
  const displayStocks = Math.max(maxStocks, p.stocks);
  const dmgRounded = Math.round(p.damagePct);
  const dmgRef = useRef<HTMLDivElement | null>(null);
  const prevDmgRef = useRef(dmgRounded);
  const shakeToggleRef = useRef(false);

  useEffect(() => {
    const prev = prevDmgRef.current;
    prevDmgRef.current = dmgRounded;
    if (dmgRounded > prev && dmgRef.current) {
      shakeToggleRef.current = !shakeToggleRef.current;
      dmgRef.current.classList.remove('va-dmg-shake', 'va-dmg-shake-b');
      dmgRef.current.classList.add(shakeToggleRef.current ? 'va-dmg-shake-b' : 'va-dmg-shake');
    }
  }, [dmgRounded]);

  const heldWeapon = p.heldItem ? WEAPON_BY_ID[p.heldItem] : null;
  const weaponName = p.heldItem ? messages.items[p.heldItem] : '';
  const weaponMaxUses = heldWeapon
    ? Math.max(p.heldItemMaxUses ?? heldWeapon.uses, p.heldItemUses, 1)
    : 0;

  const ultPct = Math.min(100, Math.max(0, Math.round(p.ultimateCharge ?? 0)));
  const ultReady = ultPct >= 100 && !isEliminated;
  const comboCount = p.comboCount ?? 0;

  const fighterText = messages.fighters[p.fighterId];
  const skillSlots = [
    {
      keyLabel: messages.phaseBanners.skill1Short,
      cdRatio: p.abilityCooldownRatio,
      name: fighterText.specialName,
      accent: '#38BDF8',
    },
    {
      keyLabel: messages.phaseBanners.skill2Short,
      cdRatio: p.upSpecialCooldownRatio ?? 0,
      name: fighterText.upSpecialName,
      accent: '#5EE08D',
    },
    {
      keyLabel: messages.phaseBanners.skill3Short,
      cdRatio: p.downSpecialCooldownRatio ?? 0,
      name: fighterText.downSpecialName,
      accent: '#D19EFF',
    },
  ] as const;

  return (
    <div
      style={{ borderBottomColor: ultReady ? '#F4C430' : p.color }}
      className={`relative flex min-w-[162px] max-w-[218px] shrink-0 flex-col gap-1.5 rounded-2xl border-[2.5px] border-b-[4.5px] border-[#181412] bg-[var(--surface-panel-glass)] px-2.5 py-2 shadow-[0_4px_0_#12100e] ring-1 ring-inset transition-opacity duration-200 ${
        ultReady && isLocal
          ? 'va-ult-ready-pulse ring-[#F4C430]'
          : isDownedPve
            ? 'ring-[#34D399]/70'
            : isLocal
              ? 'ring-[#f4c430]/55'
              : 'ring-[#d4a44a]/25'
      } ${isEliminated && !isDownedPve ? 'opacity-45 grayscale' : isDownedPve ? 'opacity-85' : ''}`}
    >
      {comboCount >= 2 && !isEliminated && (
        <div
          key={`${p.id}:combo:${comboCount}`}
          className="va-pop-in absolute -top-3 right-2 z-10 rounded-full border-2 border-[#181412] bg-[#D43B18] px-2 py-0.5 text-[10px] font-extrabold leading-none tracking-wide text-[#F4C430] shadow-[0_2px_0_#12100e]"
        >
          {messages.phaseBanners.comboLabel(comboCount)}
        </div>
      )}

      <div className="flex items-center gap-2">
        <FighterAvatar
          color={p.color}
          name={p.name}
          fighterId={p.fighterId}
          size="md"
          isBot={p.isBot}
          isLeader={isLeader}
          isLocal={isLocal}
          eliminated={isEliminated}
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[12px] font-extrabold text-[var(--ink-primary)]">
              {p.name}
            </span>
            {isLocal ? (
              <span className="shrink-0 rounded border border-[#181412] bg-[var(--accent-primary)] px-1 py-0.5 text-[9px] font-extrabold leading-none text-white">
                {messages.phaseBanners.youBadge}
              </span>
            ) : isAlly ? (
              <span className="shrink-0 rounded border border-[#181412] bg-[#047857] px-1 py-0.5 text-[9px] font-extrabold leading-none text-[#d1fae5]">
                {messages.pve.allyBadge}
              </span>
            ) : null}
          </div>

          <div className="mt-0.5 flex items-end justify-between gap-1.5">
            <div
              ref={dmgRef}
              key={p.id}
              className={`va-cel-ink-text tabular-nums font-black leading-none tracking-tight ${
                dmgRounded > 0 ? 'va-dmg-shake' : ''
              } ${getDamageColorClass(dmgRounded)}`}
              style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem' }}
            >
              {dmgRounded}
              <span className="text-[0.8rem] font-bold opacity-90">%</span>
            </div>

            {heldWeapon && !isEliminated && (
              <HeroDockWeaponBadge
                weapon={heldWeapon}
                weaponName={weaponName}
                uses={p.heldItemUses}
                maxUses={weaponMaxUses}
              />
            )}
          </div>

          {isDownedPve ? (
            <div className="mt-1">
              <div className="flex items-center justify-between text-[9px] font-extrabold text-[#6EE7B7]">
                <span>
                  {reviveProgress > 0
                    ? messages.pve.revivingBadge(reviveProgress * 100)
                    : messages.pve.downedBadge}
                </span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-[3px] border border-[#181412] bg-[#09120c]">
                <div
                  className="h-full origin-left bg-[#34D399] transition-transform duration-150"
                  style={{
                    transform: `scaleX(${Math.min(1, Math.max(0, reviveProgress))})`,
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="mt-1 flex items-center justify-between gap-1.5">
              <div
                aria-label={messages.phaseBanners.stocksAria(p.stocks)}
                className="flex items-center gap-1"
              >
                {Array.from({ length: Math.min(displayStocks, 8) }, (_, idx) => {
                  const alivePip = idx < p.stocks && !isEliminated;
                  return (
                    <span
                      key={idx}
                      className="h-2.5 w-2.5 rounded-full border-[1.5px] border-[#181412] transition-colors duration-200"
                      style={{
                        backgroundColor: alivePip ? p.color : 'rgba(255, 255, 255, 0.14)',
                        boxShadow: alivePip ? '0 1px 0 #12100e' : 'none',
                      }}
                    />
                  );
                })}
              </div>

              {!isEliminated && <HeroDockSkillStrip skillSlots={skillSlots} isLocal={isLocal} />}
            </div>
          )}
        </div>
      </div>

      <div className="w-full">
        <div className="relative h-3.5 w-full overflow-hidden rounded-md border-[1.5px] border-[#181412] bg-[#0e1a13]">
          <div
            className="h-full origin-left transition-transform duration-150 ease-out"
            style={{
              transform: `scaleX(${ultPct / 100})`,
              background: ultReady
                ? 'linear-gradient(90deg, #D97706, #F4C430, #FEF08A)'
                : 'linear-gradient(90deg, #92400E, #F4C430)',
            }}
          />
          <div className="absolute inset-0 flex items-center justify-between px-1.5 text-[9px] font-extrabold leading-none tracking-wide">
            {ultReady && isLocal ? (
              <span className="w-full text-center text-[#111c15] [text-shadow:0_1px_0_rgba(255,255,255,0.45)]">
                {messages.phaseBanners.ultimateReady}
              </span>
            ) : (
              <>
                <span className={ultReady ? 'text-[#111c15]' : 'text-[#f5f7f0]/90'}>
                  {ultReady
                    ? `★ ${messages.phaseBanners.ultShort}`
                    : messages.phaseBanners.ultimateCharging(ultPct)}
                </span>
                {ultReady && <span className="tabular-nums text-[#111c15]">100%</span>}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function heroHudSignature(p: PackedPlayer): string {
  const cd1 = Math.round(p.abilityCooldownRatio * 100);
  const cd2 = Math.round((p.upSpecialCooldownRatio ?? 0) * 100);
  const cd3 = Math.round((p.downSpecialCooldownRatio ?? 0) * 100);
  const rev = Math.round((p.downedReviveProgress ?? 0) * 100);
  return `${p.id}|${p.name}|${p.color}|${p.fighterId}|${p.isBot ? 1 : 0}|${p.lifecycle}|${p.team ?? ''}|${p.role ?? ''}|${p.score}|${p.stocks}|${Math.round(p.damagePct)}|${p.heldItem ?? ''}|${p.heldItemUses}|${p.heldItemMaxUses ?? 0}|${Math.round(p.ultimateCharge ?? 0)}|${p.comboCount ?? 0}|${cd1}|${cd2}|${cd3}|${rev}`;
}

export function areHeroDockCardPropsEqual(
  prev: HeroDockCardProps,
  next: HeroDockCardProps,
): boolean {
  return (
    prev.resolvedLocalId === next.resolvedLocalId &&
    prev.isPveActive === next.isPveActive &&
    prev.topScore === next.topScore &&
    prev.maxStocks === next.maxStocks &&
    (prev.player === next.player || heroHudSignature(prev.player) === heroHudSignature(next.player))
  );
}

export const HeroDockCard = memo(HeroDockCardInner, areHeroDockCardPropsEqual);
