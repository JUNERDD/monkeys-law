// ---------------------------------------------------------------------------
// Anthropic Messages Model Compatibility
// ---------------------------------------------------------------------------

/** `[minMajor, minMinor]` generation from which each Claude family rejects `temperature`. */
const NO_TEMPERATURE_FROM: Readonly<Record<string, readonly [minMajor: number, minMinor: number]>> =
  {
    opus: [4, 7],
    sonnet: [5, 0],
    haiku: [5, 5],
  };

// `claude-<family>-<major>[-|.<minor>]` after stripping any gateway `/` or `:` prefix segments.
// Minor version is bounded to 1-2 digits before a boundary so 8-digit date snapshots
// (e.g. `claude-opus-4-20250514`) parse as generation `[4, 0]`, while `4-10` parses as `[4, 10]`.
const CLAUDE_MODEL_RE =
  /^claude-(opus|sonnet|haiku)-(\d+)(?:[.-](\d{1,2})(?=$|[-@:]))?(?:$|[-@:])/i;

function extractClaudeModelSegment(model: string): string {
  const slashIdx = model.lastIndexOf('/');
  const afterSlash = slashIdx === -1 ? model : model.slice(slashIdx + 1);
  const colonSegments = afterSlash.split(':');
  return (
    colonSegments.find((segment) => /^claude-/i.test(segment)) ??
    colonSegments[colonSegments.length - 1] ??
    afterSlash
  );
}

/**
 * Whether an Anthropic Messages model accepts `temperature`. Mirrors pi-ai's
 * `compat.supportsTemperature: false` on Claude Opus >= 4.7, Sonnet >= 5, and Haiku >= 5.5 across
 * the anthropic, opencode, and opencode-go catalogs; every other model keeps the parameter.
 */
export function anthropicModelSupportsTemperature(model: string): boolean {
  const match = CLAUDE_MODEL_RE.exec(extractClaudeModelSegment(model));
  if (!match) {
    return true;
  }
  const [minMajor, minMinor] = NO_TEMPERATURE_FROM[match[1]!.toLowerCase()]!;
  const major = Number(match[2]);
  const minor = match[3] !== undefined ? Number(match[3]) : 0;
  return major < minMajor || (major === minMajor && minor < minMinor);
}
