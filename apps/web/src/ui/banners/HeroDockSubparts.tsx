import type { WeaponDef, WeaponRarity } from '@monkeys-law/shared';
import { useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { resolveAssetImgProps } from '../../render/assetUrl.js';
import { ArenaIcon } from '../icons.js';
import { ArtImage } from '../primitives.js';

const WEAPON_RARITY_STYLE: Readonly<
  Record<WeaponRarity, { readonly borderClass: string; readonly pipBg: string }>
> = {
  common: { borderClass: 'border-[#CBD5E1]', pipBg: '#CBD5E1' },
  rare: { borderClass: 'border-[#38BDF8]', pipBg: '#38BDF8' },
  epic: { borderClass: 'border-[#F4C430] ring-1 ring-[#C084FC]/80', pipBg: '#F4C430' },
};

export interface HeroDockWeaponBadgeProps {
  readonly weapon: WeaponDef;
  readonly weaponName: string;
  readonly uses: number;
  readonly maxUses: number;
  readonly pve?: boolean;
}

function HeroDockWeaponIcon({
  src,
  name,
  border,
}: {
  readonly src: string;
  readonly name: string;
  readonly border: string;
}): JSX.Element {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  return (
    <span
      className={`flex h-7 w-7 items-center justify-center rounded-[5px] border-[1.5px] bg-[#101d15] text-[#f4c430] ${border}`}
    >
      {failedSrc === src ? (
        <ArenaIcon name="sword" size={14} />
      ) : (
        <img
          {...resolveAssetImgProps(src)}
          alt={name}
          className="h-full w-full object-contain"
          onError={() => setFailedSrc(src)}
        />
      )}
    </span>
  );
}

export function HeroDockWeaponBadge({
  weapon,
  weaponName,
  uses,
  maxUses,
  pve = false,
}: HeroDockWeaponBadgeProps): JSX.Element {
  const { messages } = useI18n();
  const rarityStyle = WEAPON_RARITY_STYLE[weapon.rarity];

  return (
    <div
      title={weaponName}
      aria-label={messages.phaseBanners.weaponAmmoAria(weaponName, uses, maxUses)}
      className="flex shrink-0 flex-col items-center gap-0.5 rounded-lg border-[2px] border-[#181412] bg-[#121915] p-0.5 shadow-[0_2px_0_#12100e]"
    >
      {pve ? (
        <HeroDockWeaponIcon
          src={weapon.iconPath}
          name={weaponName}
          border={rarityStyle.borderClass}
        />
      ) : (
        <ArtImage
          src={weapon.iconPath}
          alt={weaponName}
          aspectClassName="h-7 w-7 aspect-square rounded-[5px]"
          className={`border-[1.5px] bg-[#101d15] ${rarityStyle.borderClass}`}
          fallback={
            <span
              aria-hidden="true"
              className="flex h-full w-full items-center justify-center bg-[#101d15] text-[#f4c430]"
            >
              <ArenaIcon name="sword" size={14} />
            </span>
          }
        />
      )}
      <div className="flex items-center gap-0.5 px-0.5">
        {Array.from({ length: Math.min(maxUses, 6) }, (_, idx) => {
          const filled = idx < uses;
          return (
            <span
              key={idx}
              className="h-1.5 w-1.5 rounded-[2px] border border-[#181412]"
              style={{
                backgroundColor: filled ? rarityStyle.pipBg : '#222b25',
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
  readonly pve?: boolean;
}

export function HeroDockSkillStrip({
  skillSlots,
  isLocal,
  pve = false,
}: HeroDockSkillStripProps): JSX.Element {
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
            className={`relative flex h-[20px] items-center justify-center rounded-[5px] border-[2px] border-[#181412] bg-[#121915] shadow-[0_2px_0_#12100e] ${pve ? '' : 'overflow-hidden'} ${
              isLocal ? 'min-w-[22px] px-1' : 'w-[16px]'
            }`}
            style={{
              boxShadow: ready
                ? `0 2px 0 #12100e, inset 0 1px 0 rgba(255,253,245,0.28), inset 0 0 0 1px ${skill.accent}88`
                : pve
                  ? '0 2px 0 #12100e, inset 0 1px 0 #080d09'
                  : '0 2px 0 #12100e, inset 0 1px 2px rgba(0,0,0,0.65)',
            }}
          >
            <div
              className={
                pve
                  ? 'absolute inset-x-0 bottom-0 rounded-[2px]'
                  : 'absolute inset-0 origin-bottom transition-transform duration-150 will-change-transform'
              }
              style={
                pve
                  ? {
                      height: `${fillPct}%`,
                      backgroundColor: `${skill.accent}${ready ? '5C' : '29'}`,
                    }
                  : {
                      transform: `scaleY(${fillRatio})`,
                      backgroundColor: skill.accent,
                      opacity: ready ? 0.36 : 0.16,
                    }
              }
            />
            {isLocal ? (
              <span
                className="relative z-10 text-[9.5px] font-black leading-none tracking-tight"
                style={{
                  color: ready ? '#FFFDF5' : 'rgba(169,194,177,0.52)',
                  textShadow: ready ? '0 1px 0 #181412' : 'none',
                }}
              >
                {skill.keyLabel}
              </span>
            ) : (
              <span
                aria-hidden="true"
                className="relative z-10 h-2 w-2 rotate-45 rounded-[1.5px] border border-[#181412]"
                style={{
                  backgroundColor: ready ? skill.accent : '#2a342e',
                }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
