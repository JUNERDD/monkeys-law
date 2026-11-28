export {
  I18nProvider,
  LOCALE_STORAGE_KEY,
  detectBrowserLocale,
  detectInitialLocale,
  detectQueryLocale,
  getLocaleMeta,
  getMessages,
  getNextLocale,
  hasSavedLocalePreference,
  normalizeLocale,
  readSavedLocalePreference,
  saveLocalePreference,
  useI18n,
} from './I18nProvider.js';
export type { DetectLocaleOptions, I18nContextValue, I18nProviderProps } from './I18nProvider.js';
export { EN_MESSAGES } from './locales/en.js';
export { ZH_CN_MESSAGES } from './locales/zh-CN.js';
export {
  localizeAnnouncementText,
  localizeAward,
  localizeCatalogError,
  localizeCircuitBreaker,
  localizeCredentialBackendDetail,
  localizeEvictedRule,
  localizeFallbackTitle,
  localizeFloatText,
  localizeLlmNotice,
  localizeRuleCard,
  localizeServerError,
  localizeTerminalDisconnect,
} from './serverText.js';
export { DEFAULT_LOCALE, LOCALE_CATALOG, SUPPORTED_LOCALES } from './types.js';
export type {
  ArenaEventTranslation,
  AwardTranslation,
  FighterTranslation,
  Locale,
  LocaleMeta,
  MapTranslation,
  TranslationMessages,
} from './types.js';
export type {
  LoreExpansionMessages,
  WalkableTownDrawerServiceKind,
} from './types/loreExpansion.js';
