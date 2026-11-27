export { MOD_API_PROMPT_REFERENCE } from './prompts/modApiReference.js';

export {
  MONKEY_PAW_SYSTEM_PROMPT,
  buildSelfHealPrompt,
  buildWishUserPrompt,
  type BuildSelfHealPromptInput,
  type BuildWishPromptInput,
} from './prompts/wishPrompts.js';

export {
  BOSS_MUTATOR_SYSTEM_PROMPT,
  buildBossMutatorUserPrompt,
  type BossMutatorPromptInput,
  type BossMutatorTelemetry,
  type BuildBossMutatorPromptInput,
} from './prompts/bossMutatorPrompts.js';
