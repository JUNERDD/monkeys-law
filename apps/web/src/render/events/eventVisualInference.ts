import { MAP_PICKUP_KINDS } from '@monkeys-law/shared';
import type {
  EntityVisualKind,
  MapPickupKind,
  PackedEntity,
  PackedZone,
  ZoneVisualKind,
} from '@monkeys-law/shared';

const PICKUP_KIND_SET: ReadonlySet<string> = new Set<string>(MAP_PICKUP_KINDS);

export function isPickupKind(val: string | null | undefined): val is MapPickupKind {
  return typeof val === 'string' && PICKUP_KIND_SET.has(val);
}

// ---------------------------------------------------------------------------
// Semantic Visual Inference (Zero Plain-Circle Fallback for Legacy Mods!)
// ---------------------------------------------------------------------------

/**
 * Resolves the canonical `EntityVisualKind` for any packed entity.
 * Prefers explicit `ent.visualKind` (when not `'generic'`), and otherwise infers
 * an iconic silhouette from `ent.kind`, `ent.tag`, and `ent.emoji`.
 */
export function inferEntityVisualKind(ent: PackedEntity): EntityVisualKind {
  if (ent.visualKind && ent.visualKind !== 'generic') {
    return ent.visualKind;
  }
  const haystack = `${ent.kind} ${ent.tag ?? ''}`.toLowerCase();
  const emoji = ent.emoji ?? '';

  if (haystack.includes('anvil') || emoji.includes('🪨')) return 'anvil';
  if (haystack.includes('meteor') || emoji.includes('☄')) return 'meteor';
  if (
    haystack.includes('lightning') ||
    haystack.includes('thunder') ||
    haystack.includes('bolt') ||
    emoji.includes('⚡') ||
    emoji.includes('🌩')
  ) {
    return 'lightning_bolt';
  }
  if (haystack.includes('bumper') || haystack.includes('pinball') || emoji.includes('🔴')) {
    return 'pinball_bumper';
  }
  if (haystack.includes('duck') || emoji.includes('🦆')) return 'karma_duck';
  if (haystack.includes('banana') || emoji.includes('🍌')) return 'banana_peel';
  if (haystack.includes('bowl') || emoji.includes('🎳')) return 'bowling_ball';
  if (
    haystack.includes('crate') ||
    haystack.includes('supply') ||
    haystack.includes('airlift') ||
    emoji.includes('📦')
  ) {
    return 'supply_crate';
  }
  if (haystack.includes('acid') || haystack.includes('flask') || emoji.includes('🍋')) {
    return 'acid_flask';
  }
  if (haystack.includes('rail')) return 'rail_beam';
  if (haystack.includes('solar') || haystack.includes('sovereign')) return 'solar_beam';
  if (haystack.includes('boomerang') || emoji.includes('🪃')) return 'boomerang';
  if (
    haystack.includes('frost') ||
    haystack.includes('lance') ||
    haystack.includes('icicle') ||
    emoji.includes('❄')
  ) {
    return 'frost_lance';
  }
  if (haystack.includes('tesla') || haystack.includes('pylon') || haystack.includes('coil')) {
    return 'tesla_pylon';
  }
  if (haystack.includes('petal') || haystack.includes('blossom') || emoji.includes('🌸')) {
    return 'petal_bomb';
  }
  if (
    haystack.includes('vault') ||
    haystack.includes('seal') ||
    haystack.includes('snare') ||
    haystack.includes('lock') ||
    emoji.includes('🔐')
  ) {
    return 'vault_trap';
  }
  if (haystack.includes('mortar') || haystack.includes('citrus')) return 'citrus_mortar';
  if (haystack.includes('thrown')) return 'thrown_weapon';
  if (
    haystack.includes('geyser') ||
    haystack.includes('magma') ||
    haystack.includes('lava') ||
    emoji.includes('🌋')
  ) {
    return 'magma_geyser';
  }
  if (haystack.includes('saw') || haystack.includes('blade') || haystack.includes('buzz')) {
    return 'hazard_saw';
  }
  return 'generic';
}

/**
 * Resolves the canonical `ZoneVisualKind` for any packed zone.
 * Prefers explicit `zone.visualKind` (when not `'generic'`), then tag keywords,
 * then `zone.effect` mapping.
 */
export function inferZoneVisualKind(zone: PackedZone): ZoneVisualKind {
  if (zone.visualKind && zone.visualKind !== 'generic') {
    return zone.visualKind;
  }
  const tag = (zone.tag ?? '').toLowerCase();
  if (tag.includes('acid') || tag.includes('slime') || tag.includes('caustic')) return 'acid_pool';
  if (tag.includes('blossom') || tag.includes('petal')) return 'blossom_vortex';
  if (tag.includes('magma') || tag.includes('vent') || tag.includes('volcan')) return 'magma_vent';
  if (tag.includes('overdrive') || tag.includes('beacon')) return 'overdrive_beacon';
  if (tag.includes('wind') || tag.includes('gale') || tag.includes('gust')) return 'wind_tunnel';
  if (tag.includes('honey') || tag.includes('goo') || tag.includes('sticky')) return 'sticky_honey';
  if (tag.includes('ice') || tag.includes('frost')) return 'ice_sheet';
  if (tag.includes('trampoline') || tag.includes('spring') || tag.includes('bounce')) {
    return 'trampoline_pad';
  }
  if (tag.includes('gravity') || tag.includes('vortex') || tag.includes('blackhole')) {
    return 'gravity_vortex';
  }

  switch (zone.effect) {
    case 'ice':
      return 'ice_sheet';
    case 'bouncy':
      return 'trampoline_pad';
    case 'gravity':
      return 'gravity_vortex';
    case 'repel':
      return 'wind_tunnel';
    case 'sticky':
      return 'sticky_honey';
    case 'speed':
      return 'overdrive_beacon';
    case 'custom':
    default:
      return 'generic';
  }
}
