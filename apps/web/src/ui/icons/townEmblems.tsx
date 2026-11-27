import type {
  PveBountyObjectiveKind,
  PveCurioOfferKind,
  PveNpcRole,
  PveTownBuffId,
} from '@monkeys-law/shared';
import type { JSX } from 'react';

const INK = '#181412';

export interface TownGlyphProps {
  readonly size?: number;
  readonly className?: string;
}

function renderSpec(spec: string, key: number): JSX.Element {
  const [kind, color, a = '', b = ''] = spec.split('|');
  if (kind === 'c') {
    const [cx, cy, r, sw] = a.split(' ');
    return (
      <circle key={key} cx={cx} cy={cy} r={r} fill={color} stroke={INK} strokeWidth={sw ?? '1.5'} />
    );
  }
  if (kind === 'e') {
    const [cx, cy, rx, ry, sw] = a.split(' ');
    return (
      <ellipse
        key={key}
        cx={cx}
        cy={cy}
        rx={rx}
        ry={ry}
        fill={color}
        stroke={INK}
        strokeWidth={sw ?? '1.9'}
      />
    );
  }
  if (kind === 'r') {
    const [x, y, w, h, rx, sw] = a.split(' ');
    return (
      <rect
        key={key}
        x={x}
        y={y}
        width={w}
        height={h}
        rx={rx ?? '1'}
        fill={color}
        stroke={INK}
        strokeWidth={sw ?? '1.8'}
      />
    );
  }
  if (kind === 'l') {
    return (
      <path
        key={key}
        d={b}
        fill="none"
        stroke={color}
        strokeWidth={a || '1.8'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }
  return (
    <path
      key={key}
      d={b || a}
      fill={color}
      stroke={INK}
      strokeWidth={b ? a : '2'}
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  );
}

function CelTownSvg({
  spec,
  size,
  vb = '0 0 28 28',
  className,
}: {
  readonly spec: string;
  readonly size: number;
  readonly vb?: string;
  readonly className?: string;
}): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox={vb}
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {spec.split(';').map((item, idx) => renderSpec(item, idx))}
    </svg>
  );
}

const BASTION_SPEC =
  'p|#D4A44A|2.1|M4 13.5 14 4.5 24 13.5H21.5V23.5H6.5V13.5Z;p|#B45309|1.9|M3 13.5 14 4 25 13.5H21.5L14 6.8 6.5 13.5Z;r|#2A2013|7 13.5 14 10 0 1.8;p|#F4C430|1.7|M11 23.5V17.5a3 3 0 0 1 6 0v6Z;c|#FEF08A|14 11.2 2 1.4;l|#FEF08A|1.8|M14 2v2.4';

/** Hand-inked 2D cel-vector Sanctuary Town bastion & lantern-gate crest. */
export function TownBastionGlyph({ size = 20, className }: TownGlyphProps): JSX.Element {
  return <CelTownSvg spec={BASTION_SPEC} size={size} {...(className ? { className } : {})} />;
}

const MEAL_SPECS: Readonly<Record<PveTownBuffId, string>> = {
  hearth_stew:
    'l|#FEF08A|1.7|M9 8.5c0-1.6 1.2-2.2 1.2-3.5M14 7.8c0-1.6 1.2-2.2 1.2-3.5M19 8.5c0-1.6 1.2-2.2 1.2-3.5;p|#991B1B|2.1|M4.5 12.5h19v3.2a8.5 8.5 0 0 1-8.5 8.5h-2a8.5 8.5 0 0 1-8.5-8.5Z;e|#EF4444|14 12.5 9.5 2.8 2;c|#FDE047|10.8 12.3 1.4 1.1;c|#F97316|15.8 12.6 1.5 1.1;l|#D4A44A|2.4|M9.5 24.2h9',
  stormbrew_tea:
    'l|#BAE6FD|1.7|M11 7.6c0-1.5 1.3-2.2 1.3-3.6M15.8 7.6c0-1.5 1.3-2.2 1.3-3.6;p|#0284C7|2.1|M5 10.5h13.5v6a6.75 6.75 0 0 1-13.5 0Z;l|#D4A44A|2.2|M18.5 12h2.2a2.6 2.6 0 0 1 0 5.2h-2.2;e|#38BDF8|11.75 10.8 6.7 2 1.8;p|#FEF08A|1.1|M12.5 13.5 10 17h2.2l-.6 3 2.8-3.7h-2.2Z',
  ember_roast:
    'e|#78350F|14 20.5 10.2 3.2 2;p|#EA580C|2.1|M7 18.5c0-5.4 3.4-9.2 8.2-9.2 3.8 0 6.8 3 6.8 6.8 0 2.5-1.5 4.2-4.2 4.2H9.5C7.9 20.3 7 19.6 7 18.5Z;l|#7C2D12|1.7|M11 11.4c1.6 1 2.8 2.8 3.2 5.4M15.4 10.6c1.5 1 2.6 2.8 3 5.2;l|#FEF3C7|2.8|M21 14.5 24.4 12.2;c|#FEF3C7|24.6 11.4 1.5 1.2;c|#FEF3C7|25.2 13.2 1.4 1.2',
  fortune_dumplings:
    'p|#B45309|2.1|M4.5 18.5h19a9.5 6.2 0 0 1-19 0Z;p|#FEF3C7|2|M6.5 18c0-4.2 3-7.6 7.5-7.6s7.5 3.4 7.5 7.6Z;p|#FACC15|1.8|M10.5 11.2 14 8.2l3.5 3;l|#D97706|1.5|M10.8 14.6c1-1.3 2.2-2.2 3.2-3.4M17.2 14.6c-1-1.3-2.2-2.2-3.2-3.4;c|#FACC15|14 16 1.6 1.1',
};

/** Hand-inked 2D cel-vector emblems for Innkeeper Mira's 4 Hearth Tavern meals. */
export function TownMealGlyph({
  buffId,
  size = 24,
  className,
}: TownGlyphProps & { readonly buffId: PveTownBuffId }): JSX.Element {
  return <CelTownSvg spec={MEAL_SPECS[buffId]} size={size} {...(className ? { className } : {})} />;
}

const BOUNTY_SEAL_COLOR: Readonly<Record<PveBountyObjectiveKind, string>> = {
  slay_enemies: '#B91C1C',
  slay_elites: '#DC2626',
  destroy_props: '#EA580C',
  clear_kingdom_stage: '#D97706',
  visit_wayfarer_camp: '#10B981',
};

/** Hand-inked 2D cel-vector wax-sealed Guild Bounty crest keyed by objective kind. */
export function BountySealGlyph({
  kind,
  size = 22,
  className,
}: TownGlyphProps & { readonly kind?: PveBountyObjectiveKind }): JSX.Element {
  const seal = kind ? BOUNTY_SEAL_COLOR[kind] : '#B91C1C';
  const spec = `p|#D6C29F|2.1|M7 4.5h14v18.5l-7-3.2-7 3.2Z;l|#5C4426|1.7|M10 9h8M10 12.6h6.5;c|${seal}|19.5 19 5.2 1.9;p|#FEF08A|0|M19.5 16.2 20.5 18.2 22.7 18.5 21.1 20 21.5 22.1 19.5 21 17.5 22.1 17.9 20 16.3 18.5 18.5 18.2Z`;
  return <CelTownSvg spec={spec} size={size} {...(className ? { className } : {})} />;
}

const CURIO_SPECS: Readonly<Record<PveCurioOfferKind, string>> = {
  consumable_pack:
    'l|#D4A44A|2.2|M9.5 8.5C9.5 5.6 11.5 4 14 4s4.5 1.6 4.5 4.5;p|#15803D|2.1|M6.2 9.5h15.6l1.7 11.2a2.8 2.8 0 0 1-2.8 3.3H7.3a2.8 2.8 0 0 1-2.8-3.3Z;l|#F4C430|2|M6.2 12.2h15.6;c|#FEF08A|14 16.4 2.2 1.5',
  stat_tome:
    'r|#1D4ED8|6 4.5 16 19 2.4 2.1;l|#F4C430|2.2|M9.5 4.5v19;p|#FEF08A|1.2|M15.8 9.2 17 12.2 20 13.4 17 14.6 15.8 17.6 14.6 14.6 11.6 13.4 14.6 12.2Z',
  mystery_relic:
    'r|#92400E|4.5 10 19 12.5 2.2 2.1;p|#D97706|2.1|M4.5 10 8 5.5h12l3.5 4.5Z;r|#FACC15|11.6 13 4.8 5 1 1.6;c|#181412|14 15.5 1 0',
  spirit_tonic:
    'r|#D4A44A|11 3.5 6 3.2 1 1.7;p|#9333EA|2.1|M11 6.7h6v3.6l4.6 6.8a4.8 4.8 0 0 1-4 7.4h-7.2a4.8 4.8 0 0 1-4-7.4L11 10.3Z;c|#E9D5FF|12.2 17.8 1.7 0;c|#FEF08A|16.4 15.2 1.2 0',
};

/** Hand-inked 2D cel-vector Curio Satchel & Peddler Pip offer emblems. */
export function CurioSatchelGlyph({
  kind = 'consumable_pack',
  size = 24,
  className,
}: TownGlyphProps & { readonly kind?: PveCurioOfferKind }): JSX.Element {
  return <CelTownSvg spec={CURIO_SPECS[kind]} size={size} {...(className ? { className } : {})} />;
}

const NPC_ROLE_SPECS: Readonly<Record<PveNpcRole, string>> = {
  chronicler: 'r|#84CC16|5 4 14 16 2 2;l|#181412|1.8|M8.5 8.5h7M8.5 12h7M8.5 15.5h4.5',
  warden:
    'p|#D97706|2|M12 3 20 6.5v5.8c0 4.5-3.2 7.8-8 9.2-4.8-1.4-8-4.7-8-9.2V6.5Z;p|#FEF08A|0|M12 7.5 13.4 10.6 16.6 11 14.2 13.1 14.8 16.3 12 14.7 9.2 16.3 9.8 13.1 7.4 11 10.6 10.6Z',
  innkeeper:
    'p|#FB7185|2|M5 10h11v5a5.5 5.5 0 0 1-11 0Z;l|#F4C430|2|M16 11.5h2a2 2 0 0 1 0 4h-2;l|#FEF08A|1.8|M8.5 7V5M12.5 7V5',
  blacksmith:
    'p|#F97316|2|M4 9.5h16l-2.2 4.5H7.2L4 9.5Z;p|#D4A44A|1.9|M9.5 14v4M14.5 14v4M6.5 18h11l1 2.5h-13Z',
  mystic:
    'c|#A855F7|12 12 7.5 2;p|#FEF08A|1.2|M12 7 13.5 10.5 17 12 13.5 13.5 12 17 10.5 13.5 7 12 10.5 10.5Z',
  peddler: 'c|#06B6D4|12 12 8 2;c|#FEF08A|12 12 4.2 1.6;l|#181412|1.7|M12 9.5v5',
};

/** Hand-inked 2D cel-vector role crests for all 6 Sanctuary Town NPCs. */
export function NpcRoleGlyph({
  role,
  size = 18,
  className,
}: TownGlyphProps & { readonly role: PveNpcRole }): JSX.Element {
  return (
    <CelTownSvg
      spec={NPC_ROLE_SPECS[role]}
      size={size}
      vb="0 0 24 24"
      {...(className ? { className } : {})}
    />
  );
}

const ZONE_KIND_SPECS: Readonly<Record<'outpost_defense' | 'wayfarer_camp', string>> = {
  outpost_defense: 'p|#F59E0B|2|M5 6h3v3h3V6h2v3h3V6h3v14H5Z;p|#181412|0|M10 20v-5a2 2 0 0 1 4 0v5',
  wayfarer_camp: 'p|#34D399|2|M12 4.5 21 19.5H3Z;p|#FEF08A|1.6|M12 11.5 15.2 19.5H8.8Z',
};

/** Hand-inked cel-vector HUD badges for expanded belt-scroll zone types. */
export function ZoneKindGlyph({
  kind,
  size = 15,
  className,
}: TownGlyphProps & { readonly kind: 'outpost_defense' | 'wayfarer_camp' }): JSX.Element {
  return (
    <CelTownSvg
      spec={ZONE_KIND_SPECS[kind]}
      size={size}
      vb="0 0 24 24"
      {...(className ? { className } : {})}
    />
  );
}
