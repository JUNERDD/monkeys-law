const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const LIMITS = Object.freeze({
  classA: 900_000,
  classB: 9_000_000,
  storageBytes: 9_000_000_000,
});
const HEALTHY_EVENTS = new Set(['within_limits', 'recovery_ready', 'paused_check_passed']);
const PAUSE_EVENTS = new Set(['paused', 'would_pause', 'pause_failed', 'paused_check_failed']);

function count(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function recent(timestamp, now, age) {
  return Number.isFinite(timestamp) && timestamp <= now + 5_000 && now - timestamp <= age;
}

function risk(value, fraction = 1) {
  if (value?.classA >= LIMITS.classA * fraction) return 'class_a_limit';
  if (value?.classB >= LIMITS.classB * fraction) return 'class_b_limit';
  if (value?.storageBytes >= LIMITS.storageBytes * fraction) return 'storage_limit';
  if (value?.projectedOperations?.classA >= LIMITS.classA * fraction) return 'class_a_projection';
  if (value?.projectedOperations?.classB >= LIMITS.classB * fraction) return 'class_b_projection';
  return null;
}

function sampleOf(healthy) {
  if (!healthy) return null;
  const {
    checkedAt,
    storageCheckedAt,
    storageBytes,
    classA,
    classB,
    projectedOperations,
    billingPeriod,
  } = healthy;
  const projectedA = projectedOperations?.classA;
  const projectedB = projectedOperations?.classB;
  const periodStart = Date.parse(billingPeriod?.start);
  const periodEnd = Date.parse(billingPeriod?.end);
  if (
    ![classA, classB, projectedA, projectedB, storageBytes, checkedAt, storageCheckedAt].every(
      count,
    ) ||
    projectedA < classA ||
    projectedB < classB ||
    storageCheckedAt > checkedAt ||
    !(periodStart <= checkedAt && checkedAt < periodEnd)
  )
    return null;
  return {
    checkedAt,
    storageCheckedAt,
    storageBytes,
    classA,
    classB,
    projectedA,
    projectedB,
    periodStart,
    periodEnd,
  };
}

function current(sample, now, maxAge) {
  return (
    sample &&
    recent(sample.checkedAt, now, maxAge) &&
    recent(sample.storageCheckedAt, now, HOUR + 5 * MINUTE) &&
    sample.periodStart <= now &&
    now < sample.periodEnd
  );
}

export function hasRecoveryHeadroom(sample) {
  return (
    !!sample &&
    [sample.classA, sample.classB, sample.projectedA, sample.projectedB, sample.storageBytes].every(
      count,
    ) &&
    sample.projectedA >= sample.classA &&
    sample.projectedB >= sample.classB &&
    sample.projectedA < LIMITS.classA * 0.8 &&
    sample.projectedB < LIMITS.classB * 0.8 &&
    sample.storageBytes < LIMITS.storageBytes * 0.8
  );
}

// The producer can stop a check as soon as a threshold is reached, before recording
// a new complete sample. Inspect the raw result and its pending pause first.
export function assessUsage(snapshot, now) {
  const result = snapshot?.lastResult;
  const usage = result?.usage;
  const state = snapshot?.monitorState;
  const sample = sampleOf(state?.lastHealthy);
  const over =
    risk(usage) ??
    risk(usage?.observed) ??
    risk(state?.pendingPause?.usage) ??
    risk(state?.lastHealthy);
  if (over) return { kind: 'pause', reason: over, sample };
  if (state?.pendingPause || PAUSE_EVENTS.has(result?.event)) {
    return { kind: 'pause', reason: 'account_guard_pause', sample };
  }

  const checkedAt = Date.parse(result?.checkedAt);
  const recentStart = Date.parse(usage?.recentWindow?.start);
  const end = Date.parse(usage?.recentWindow?.end);
  const valid =
    HEALTHY_EVENTS.has(result?.event) &&
    current(sample, now, 2 * MINUTE) &&
    checkedAt === sample.checkedAt &&
    checkedAt === end &&
    end - recentStart === 10 * MINUTE &&
    Date.parse(usage?.operationsWindow?.start) === sample.periodStart &&
    Date.parse(usage?.operationsWindow?.end) === checkedAt &&
    Date.parse(usage?.billingPeriod?.start) === sample.periodStart &&
    Date.parse(usage?.billingPeriod?.end) === sample.periodEnd &&
    (usage.storageBytes === null || usage.storageBytes === sample.storageBytes) &&
    usage.classA === sample.classA &&
    usage.classB === sample.classB &&
    count(usage.recentOperations?.classA) &&
    count(usage.recentOperations?.classB) &&
    usage.projectedOperations?.classA === sample.projectedA &&
    usage.projectedOperations?.classB === sample.projectedB &&
    sample.classA + usage.recentOperations.classA === sample.projectedA &&
    sample.classB + usage.recentOperations.classB === sample.projectedB;
  if (valid) return { kind: 'healthy', sample };
  // A partial reading near a cutoff overrides an older, lower grace sample.
  if ([usage, usage?.observed, state?.lastHealthy].some((value) => risk(value, 0.8))) {
    return { kind: 'pause', reason: 'usage_unverified', sample };
  }
  // Incomplete telemetry from this check cannot be its own proof of past health.
  const previousSample = sample && sample.checkedAt < checkedAt ? sample : null;
  return { kind: 'unavailable', reason: 'usage_unverified', sample: previousSample };
}

export function canWaitForUsage(sample, since, now) {
  return (
    current(sample, now, 5 * MINUTE) &&
    hasRecoveryHeadroom(sample) &&
    recent(since, now, 3 * MINUTE) &&
    now - since < 3 * MINUTE
  );
}
