import { WEAPON_BY_ID } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { memo, useEffect, useRef } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { FighterAvatar } from '../icons.js';
import { ComboStarburstTag, PlaqueCornerRivets, StockShieldToken } from './HeroDockArtwork.js';
import { HeroDockSkillStrip, HeroDockWeaponBadge } from './HeroDockSubparts.js';

function getDamageColorClass(damagePct: number): string {
  if (damagePct >= 150) return 'text-[#FF4D4F] animate-pulse';
  if (damagePct >= 100) return 'text-[#FF7A2F]';
  if (damagePct >= 50) return 'text-[#FFD54F]';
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
  const chalkPct = p.chalk !== undefined ? Math.min(100, Math.max(0, Math.round(p.chalk))) : null;
  const comboCount = p.comboCount ?? 0;
  const accentBarColor = ultReady ? '#F4C430' : p.color;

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
      data-testid={`pvp-fighter-plaque-${p.id}`}
      className={`relative flex min-w-[164px] max-w-[194px] shrink-0 flex-col gap-1.5 overflow-visible rounded-[14px] px-2.5 pb-2 pt-2 transition-opacity duration-200 2xl:min-w-[186px] 2xl:max-w-[228px] ${
        isLocal ? 'va-brawler-plaque-local' : 'va-brawler-plaque'
      } ${ultReady && isLocal ? 'va-ult-ready-pulse' : ''} ${
        isEliminated && !isDownedPve ? 'opacity-45 grayscale' : isDownedPve ? 'opacity-85' : ''
      }`}
    >
      <PlaqueCornerRivets gilded={isLocal || ultReady} />

      {/* Top Fighter Accent Crest Strip (clipped inside rounded corners) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-3 top-0 h-[3.5px] rounded-b-full border-x border-b border-[#181412]"
        style={{ backgroundColor: accentBarColor }}
      />

      {/* Unclipped Comic Starburst Combo Tag perched above top-right corner */}
      {comboCount >= 2 && !isEliminated && (
        <div
          key={`${p.id}:combo:${comboCount}`}
          data-testid={`pvp-combo-tag-${p.id}`}
          className="va-pop-in pointer-events-none absolute -right-2 -top-4 z-20"
        >
          <ComboStarburstTag label={messages.phaseBanners.comboLabel(comboCount)} />
        </div>
      )}

      {/* Main Row: Break-the-frame Medallion + Nameplate + Arcade Damage % */}
      <div className="relative z-10 flex items-start gap-2">
        {/* Oversized Riveted Fighter Medallion breaking top-left frame */}
        <div className="relative -ml-1.5 -mt-5 shrink-0">
          <div
            className="relative flex h-[54px] w-[54px] items-center justify-center rounded-full border-[3px] border-[#181412] bg-[#1b1511] p-[2px] shadow-[0_4px_0_#12100e]"
            style={{
              boxShadow: isLocal
                ? '0 4px 0 #12100e, 0 0 0 1.5px rgba(244,196,48,0.85)'
                : '0 4px 0 #12100e, 0 0 0 1px rgba(212,164,74,0.4)',
            }}
          >
            <FighterAvatar
              color={p.color}
              name={p.name}
              fighterId={p.fighterId}
              size="md"
              isBot={p.isBot}
              isLeader={isLeader}
              isLocal={isLocal}
              eliminated={isEliminated}
              className="!h-[44px] !w-[44px]"
            />
          </div>

          {isLocal ? (
            <span className="absolute -bottom-1.5 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-[5px] border-[2px] border-[#181412] bg-gradient-to-b from-[#F8CF4C] to-[#D48D14] px-1.5 py-[1px] text-[8.5px] font-black uppercase leading-none tracking-wider text-[#181412] shadow-[0_2px_0_#12100e]">
              {messages.phaseBanners.youBadge}
            </span>
          ) : isAlly ? (
            <span className="absolute -bottom-1.5 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-[5px] border-[2px] border-[#181412] bg-gradient-to-b from-[#34D399] to-[#047857] px-1.5 py-[1px] text-[8.5px] font-black uppercase leading-none tracking-wider text-[#181412] shadow-[0_2px_0_#12100e]">
              {messages.pve.allyBadge}
            </span>
          ) : null}
        </div>

        {/* Nameplate + Big Cel-Inked Arcade Damage % + Weapon Badge */}
        <div className="min-w-0 flex-1 pt-0.5">
          <div className="flex items-center justify-between gap-1">
            <span
              className="va-cel-ink-text-sm truncate text-[12px] font-black uppercase tracking-[0.02em] text-[#FFFDF5]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {p.name}
            </span>
          </div>

          <div className="mt-0.5 flex items-end justify-between gap-1.5">
            <div ref={dmgRef} key={p.id} className={dmgRounded > 0 ? 'va-dmg-shake' : ''}>
              <span
                className={`va-pvp-dmg-num inline-block -skew-x-4 -rotate-2 tabular-nums font-black leading-none tracking-tight ${getDamageColorClass(dmgRounded)}`}
                style={{ fontFamily: 'var(--font-display)', fontSize: '1.85rem' }}
              >
                {dmgRounded}
                <span className="ml-0.5 text-[0.9rem] font-extrabold opacity-95">%</span>
              </span>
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
        </div>
      </div>

      {/* Tactile Stock Shield Crests + Bevelled Skill Keycap Medallions */}
      {isDownedPve ? (
        <div className="relative z-10">
          <div className="flex items-center justify-between text-[9.5px] font-extrabold text-[#6EE7B7]">
            <span>
              {reviveProgress > 0
                ? messages.pve.revivingBadge(reviveProgress * 100)
                : messages.pve.downedBadge}
            </span>
          </div>
          <div className="mt-0.5 h-2 w-full overflow-hidden rounded-[4px] border-[1.5px] border-[#181412] bg-[#0e1712]">
            <div
              className="h-full origin-left bg-[#34D399] transition-transform duration-150"
              style={{
                transform: `scaleX(${Math.min(1, Math.max(0, reviveProgress))})`,
              }}
            />
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex items-center justify-between gap-1.5 pt-0.5">
          <div
            aria-label={messages.phaseBanners.stocksAria(p.stocks)}
            className="flex items-center gap-0.5"
          >
            {Array.from({ length: Math.min(displayStocks, 8) }, (_, idx) => {
              const alivePip = idx < p.stocks && !isEliminated;
              return <StockShieldToken key={idx} alive={alivePip} accentColor={p.color} />;
            })}
          </div>

          {!isEliminated && <HeroDockSkillStrip skillSlots={skillSlots} isLocal={isLocal} />}
        </div>
      )}

      {/* Ink Forge Arcane Chalk Meter (Sketch Brawl only) */}
      {chalkPct !== null && !isEliminated && (
        <div data-testid={`pvp-chalk-meter-${p.id}`} className="relative z-10 w-full space-y-0.5">
          <div className="relative h-[14px] w-full overflow-hidden rounded-[5px] border-[1.5px] border-[#181412] bg-[#0c1519] shadow-[inset_0_1px_2px_rgba(0,0,0,0.75)]">
            <div
              className="h-full w-full origin-left transition-transform duration-100 ease-out"
              style={{
                transform: `scaleX(${chalkPct / 100})`,
                background: 'linear-gradient(90deg, #0284C7 0%, #38BDF8 55%, #E0F2FE 100%)',
              }}
            />
            <div className="absolute inset-0 flex items-center justify-between px-1.5 text-[8.5px] font-black leading-none tracking-wide text-[#FFFDF5]">
              <span className="va-cel-ink-text-sm">{messages.phaseBanners.chalkShort}</span>
              <span className="va-cel-ink-text-sm tabular-nums">{chalkPct}/100</span>
            </div>
          </div>
          {isLocal && (
            <div className="truncate text-center text-[8.5px] font-extrabold tracking-tight text-[#BAE6FD]">
              {messages.phaseBanners.chalkDrawHint}
            </div>
          )}
        </div>
      )}

      {/* Forged Ultimate Rage Gauge with Diagonal Sheen & Notched Ticks */}
      <div className="relative z-10 w-full">
        <div
          className={`relative h-[18px] w-full overflow-hidden rounded-[6px] border-[2px] border-[#181412] bg-[#110e0c] shadow-[inset_0_2px_3px_rgba(0,0,0,0.75)] ${
            ultReady ? 'ring-1 ring-[#FEF08A]/75' : ''
          }`}
        >
          <div
            className="relative h-full w-full origin-left transition-transform duration-150 ease-out"
            style={{
              transform: `scaleX(${ultPct / 100})`,
              background: ultReady
                ? 'linear-gradient(90deg, #EA580C 0%, #F4C430 48%, #FEF08A 100%)'
                : 'linear-gradient(90deg, #7C2D12 0%, #D97706 60%, #F4C430 100%)',
            }}
          >
            <div className="va-ult-bar-sheen absolute inset-0" />
            <div className="h-[3px] w-full bg-[#FFFBEB]/45" />
          </div>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-[#181412]/55"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[#181412]/65"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-[#181412]/55"
          />
          <div className="absolute inset-0 flex items-center justify-between px-1.5 text-[9.5px] font-black leading-none tracking-wide">
            {ultReady && isLocal ? (
              <span className="w-full text-center text-[#181412] [text-shadow:0_1px_0_rgba(255,253,245,0.6)]">
                ★ {messages.phaseBanners.ultimateReady}
              </span>
            ) : (
              <>
                <span
                  className={
                    ultReady
                      ? 'text-[#181412] [text-shadow:0_1px_0_rgba(255,253,245,0.5)]'
                      : 'va-cel-ink-text-sm text-[#FFFDF5]'
                  }
                >
                  {ultReady
                    ? `★ ${messages.phaseBanners.ultShort}`
                    : messages.phaseBanners.ultimateCharging(ultPct)}
                </span>
                {ultReady && (
                  <span className="tabular-nums text-[#181412] [text-shadow:0_1px_0_rgba(255,253,245,0.5)]">
                    100%
                  </span>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Fighter Enamel Accent Lip */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 bottom-0 h-[3px] rounded-t-full"
        style={{ backgroundColor: accentBarColor }}
      />
    </div>
  );
}

function heroHudSignature(p: PackedPlayer): string {
  const cd1 = Math.round(p.abilityCooldownRatio * 100);
  const cd2 = Math.round((p.upSpecialCooldownRatio ?? 0) * 100);
  const cd3 = Math.round((p.downSpecialCooldownRatio ?? 0) * 100);
  const rev = Math.round((p.downedReviveProgress ?? 0) * 100);
  return `${p.id}|${p.name}|${p.color}|${p.fighterId}|${p.isBot ? 1 : 0}|${p.lifecycle}|${p.team ?? ''}|${p.role ?? ''}|${p.score}|${p.stocks}|${Math.round(p.damagePct)}|${p.heldItem ?? ''}|${p.heldItemUses}|${p.heldItemMaxUses ?? 0}|${Math.round(p.ultimateCharge ?? 0)}|${Math.round(p.chalk ?? -1)}|${p.heldSketchId ?? ''}|${p.comboCount ?? 0}|${cd1}|${cd2}|${cd3}|${rev}`;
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
