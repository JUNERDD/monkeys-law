import type { WeaponDef, WeaponRarity } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { ArtImage } from '../primitives.js';

const WEAPON_RARITY_STYLE: Readonly<
  Record<WeaponRarity, { readonly borderClass: string; readonly pipBg: string }>
> = {
  common: { borderClass: 'border-[#94A3B8]', pipBg: '#94A3B8' },
  rare: { borderClass: 'border-[#38BDF8]', pipBg: '#38BDF8' },
  epic: { borderClass: 'border-[#F4C430] ring-1 ring-[#A855F7]/75', pipBg: '#F4C430' },
};

export interface HeroDockWeaponBadgeProps {
  readonly weapon: WeaponDef;
  readonly weaponName: string;
  readonly uses: number;
  readonly maxUses: number;
}

export function HeroDockWeaponBadge({
  weapon,
  weaponName,
  uses,
  maxUses,
}: HeroDockWeaponBadgeProps): JSX.Element {
  const { messages } = useI18n();
  const rarityStyle = WEAPON_RARITY_STYLE[weapon.rarity];

  return (
    <div
      title={weaponName}
      aria-label={messages.phaseBanners.weaponAmmoAria(weaponName, uses, maxUses)}
      className="flex shrink-0 flex-col items-center gap-0.5"
    >
      <ArtImage
        src={weapon.iconPath}
        alt={weaponName}
        aspectClassName="h-7 w-7 aspect-square rounded-lg"
        className={`border-2 bg-[#101d15] shadow-[0_1.5px_0_#12100e] ${rarityStyle.borderClass}`}
        fallback={
          <span
            aria-hidden="true"
            className="flex h-full w-full items-center justify-center bg-[#101d15] text-[#f4c430]"
          >
            <ArenaIcon name="sword" size={14} />
          </span>
        }
      />
      <div className="flex items-center gap-0.5">
        {Array.from({ length: Math.min(maxUses, 6) }, (_, idx) => {
          const filled = idx < uses;
          return (
            <span
              key={idx}
              className="h-1 w-1.5 rounded-full"
              style={{
                backgroundColor: filled ? rarityStyle.pipBg : 'rgba(255,255,255,0.18)',
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

export interface HeroDockSkillSlot {
  readonly keyLabel: string;
  readonly cdRatio: number;
  readonly name: string;
  readonly accent: string;
}

export interface HeroDockSkillStripProps {
  readonly skillSlots: readonly HeroDockSkillSlot[];
  readonly isLocal: boolean;
}

export function HeroDockSkillStrip({ skillSlots, isLocal }: HeroDockSkillStripProps): JSX.Element {
  const { messages } = useI18n();

  return (
    <div className="flex items-center gap-1">
      {skillSlots.map((skill) => {
        const ready = skill.cdRatio <= 0.02;
        const fillRatio = 1 - Math.min(1, Math.max(0, skill.cdRatio));
        const fillPct = Math.round(fillRatio * 100);
        return (
          <div
            key={skill.keyLabel}
            title={`${skill.name} — ${
              ready ? messages.phaseBanners.skillCooldownReady : `${fillPct}%`
            }`}
            className={`relative flex h-4 items-center justify-center overflow-hidden rounded border-[1.5px] border-[#181412] bg-[#0e1a13] ${
              isLocal ? 'min-w-[18px] px-1' : 'w-3'
            }`}
          >
            <div
              className="absolute inset-0 origin-bottom transition-transform duration-150 will-change-transform"
              style={{
                transform: `scaleY(${fillRatio})`,
                backgroundColor: skill.accent,
                opacity: ready ? 0.34 : 0.18,
              }}
            />
            {isLocal ? (
              <span
                className="relative z-10 text-[9px] font-extrabold leading-none"
                style={{
                  color: ready ? skill.accent : 'rgba(169,194,177,0.55)',
                }}
              >
                {skill.keyLabel}
              </span>
            ) : (
              <span
                className="relative z-10 h-1.5 w-1.5 rounded-full"
                style={{
                  backgroundColor: ready ? skill.accent : 'rgba(169,194,177,0.3)',
                }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
