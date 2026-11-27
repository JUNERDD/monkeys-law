import {
  AddUltimateChargeCommandSchema,
  AnnounceCommandSchema,
  EntityVisualKindSchema,
  GiveWeaponCommandSchema,
  MapPickupKindSchema,
  SetTeamModCommandSchema,
  SpawnLootCommandSchema,
  VisualPhaseSchema,
  VisualShapeSchema,
  ZoneVisualKindSchema,
} from '@monkeys-law/shared';

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteInRange(value: unknown, min: number, max: number): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function validateVisualFields(
  obj: Record<string, unknown>,
  target: 'entity' | 'zone',
  allowNullLabels: boolean,
  index: number,
  cmdType: string,
): string | null {
  if (obj['visualKind'] !== undefined) {
    const schema = target === 'entity' ? EntityVisualKindSchema : ZoneVisualKindSchema;
    if (!schema.safeParse(obj['visualKind']).success) {
      return `Invalid ${cmdType}.visualKind at index ${index}.`;
    }
  }
  if (obj['shape'] !== undefined && !VisualShapeSchema.safeParse(obj['shape']).success) {
    return `Invalid ${cmdType}.shape at index ${index}.`;
  }
  const wMin = target === 'entity' ? 8 : 20;
  const wMax = target === 'entity' ? 1800 : 2400;
  const hMin = target === 'entity' ? 8 : 16;
  const hMax = 1200;
  if (obj['w'] !== undefined && !isFiniteInRange(obj['w'], wMin, wMax)) {
    return `Invalid ${cmdType}.w at index ${index} (expected finite number in [${wMin}, ${wMax}]).`;
  }
  if (obj['h'] !== undefined && !isFiniteInRange(obj['h'], hMin, hMax)) {
    return `Invalid ${cmdType}.h at index ${index} (expected finite number in [${hMin}, ${hMax}]).`;
  }
  if (
    obj['rotation'] !== undefined &&
    (typeof obj['rotation'] !== 'number' || !Number.isFinite(obj['rotation']))
  ) {
    return `Invalid ${cmdType}.rotation at index ${index}.`;
  }
  if (obj['phase'] !== undefined && !VisualPhaseSchema.safeParse(obj['phase']).success) {
    return `Invalid ${cmdType}.phase at index ${index}.`;
  }
  if (obj['telegraphProgress'] !== undefined && !isFiniteInRange(obj['telegraphProgress'], 0, 1)) {
    return `Invalid ${cmdType}.telegraphProgress at index ${index} (expected finite number in [0, 1]).`;
  }
  if (obj['dirX'] !== undefined && !isFiniteInRange(obj['dirX'], -1, 1)) {
    return `Invalid ${cmdType}.dirX at index ${index} (expected finite number in [-1, 1]).`;
  }
  if (obj['dirY'] !== undefined && !isFiniteInRange(obj['dirY'], -1, 1)) {
    return `Invalid ${cmdType}.dirY at index ${index} (expected finite number in [-1, 1]).`;
  }
  for (const labelKey of ['label', 'labelZh'] as const) {
    const val = obj[labelKey];
    if (val === undefined) {
      continue;
    }
    if (allowNullLabels && val === null) {
      continue;
    }
    if (typeof val !== 'string' || val.length < 1 || val.length > 32) {
      return `Invalid ${cmdType}.${labelKey} at index ${index} (expected non-empty string <= 32 chars).`;
    }
  }
  return null;
}

export function validateCommandPayload(
  item: Record<string, unknown>,
  index: number,
): string | null {
  const cmdType = item['type'];
  switch (cmdType) {
    case 'giveWeapon': {
      const res = GiveWeaponCommandSchema.safeParse(item);
      if (!res.success) {
        return `Invalid giveWeapon command at index ${index}: ${res.error.issues[0]?.message ?? 'schema mismatch'}`;
      }
      return null;
    }
    case 'addUltimateCharge': {
      const res = AddUltimateChargeCommandSchema.safeParse(item);
      if (!res.success) {
        return `Invalid addUltimateCharge command at index ${index}: ${res.error.issues[0]?.message ?? 'schema mismatch'}`;
      }
      return null;
    }
    case 'spawnItem': {
      if (typeof item['id'] !== 'string' || item['id'].length === 0) {
        return `Invalid spawnItem.id at index ${index}.`;
      }
      if (!MapPickupKindSchema.safeParse(item['kind']).success) {
        return `Invalid spawnItem.kind at index ${index}.`;
      }
      if (
        typeof item['x'] !== 'number' ||
        !Number.isFinite(item['x']) ||
        typeof item['y'] !== 'number' ||
        !Number.isFinite(item['y'])
      ) {
        return `Invalid spawnItem coordinates at index ${index}.`;
      }
      return null;
    }
    case 'announce': {
      const res = AnnounceCommandSchema.safeParse(item);
      if (!res.success) {
        return `Invalid announce command at index ${index}: ${res.error.issues[0]?.message ?? 'schema mismatch'}`;
      }
      return null;
    }
    case 'spawnEntity': {
      const opts = item['opts'];
      if (!isPlainRecord(opts)) {
        return `Invalid spawnEntity.opts at index ${index} (expected object).`;
      }
      return validateVisualFields(opts, 'entity', false, index, 'spawnEntity');
    }
    case 'updateEntity': {
      const patch = item['patch'];
      if (!isPlainRecord(patch)) {
        return `Invalid updateEntity.patch at index ${index} (expected object).`;
      }
      return validateVisualFields(patch, 'entity', true, index, 'updateEntity');
    }
    case 'spawnZone': {
      const opts = item['opts'];
      if (!isPlainRecord(opts)) {
        return `Invalid spawnZone.opts at index ${index} (expected object).`;
      }
      return validateVisualFields(opts, 'zone', false, index, 'spawnZone');
    }
    case 'setTeamMod': {
      const res = SetTeamModCommandSchema.safeParse(item);
      if (!res.success) {
        return `Invalid setTeamMod command at index ${index}: ${res.error.issues[0]?.message ?? 'schema mismatch'}`;
      }
      return null;
    }
    case 'spawnLoot': {
      const res = SpawnLootCommandSchema.safeParse(item);
      if (!res.success) {
        return `Invalid spawnLoot command at index ${index}: ${res.error.issues[0]?.message ?? 'schema mismatch'}`;
      }
      return null;
    }
    default:
      return null;
  }
}
