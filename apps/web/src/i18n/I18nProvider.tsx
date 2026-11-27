import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { JSX, ReactNode } from 'react';
import { getSafeLocalStorage } from '../storage.js';
import type { StorageLike } from '../storage.js';
import { EN_MESSAGES } from './locales/en.js';
import { ZH_CN_MESSAGES } from './locales/zh-CN.js';
import {
  DEFAULT_LOCALE,
  LOCALE_CATALOG,
  SUPPORTED_LOCALES,
  type Locale,
  type LocaleMeta,
  type TranslationMessages,
} from './types.js';

export const LOCALE_STORAGE_KEY = 'monkeys-law:locale';
const LEGACY_LOCALE_STORAGE_KEY = 'vibe-arena:locale';

const MESSAGES_BY_LOCALE: Readonly<Record<Locale, TranslationMessages>> = {
  en: EN_MESSAGES,
  'zh-CN': ZH_CN_MESSAGES,
};

export function normalizeLocale(raw: string | null | undefined): Locale | null {
  if (!raw) {
    return null;
  }
  const cleaned = raw.trim().toLowerCase().replaceAll('_', '-');
  if (cleaned.length === 0) {
    return null;
  }
  if (cleaned === 'zh' || cleaned.startsWith('zh-')) {
    return 'zh-CN';
  }
  if (cleaned === 'en' || cleaned.startsWith('en-')) {
    return 'en';
  }
  return null;
}

export function getMessages(locale: Locale): TranslationMessages {
  return MESSAGES_BY_LOCALE[locale];
}

export function getLocaleMeta(locale: Locale): LocaleMeta {
  return LOCALE_CATALOG.find((entry) => entry.code === locale) ?? LOCALE_CATALOG[0]!;
}

export function getNextLocale(current: Locale): Locale {
  const idx = SUPPORTED_LOCALES.indexOf(current);
  const nextIdx = idx === -1 ? 0 : (idx + 1) % SUPPORTED_LOCALES.length;
  return SUPPORTED_LOCALES[nextIdx] ?? DEFAULT_LOCALE;
}

export interface DetectLocaleOptions {
  readonly storage?: StorageLike | null;
  readonly languages?: readonly string[];
  readonly language?: string;
  readonly search?: string | null;
}

export function detectQueryLocale(search?: string | null): Locale | null {
  const rawSearch =
    search !== undefined
      ? search
      : typeof window !== 'undefined' && typeof window.location?.search === 'string'
        ? window.location.search
        : null;
  if (!rawSearch) {
    return null;
  }
  try {
    const params = new URLSearchParams(rawSearch);
    return normalizeLocale(params.get('lang') ?? params.get('locale'));
  } catch {
    return null;
  }
}

export function readSavedLocalePreference(storage?: StorageLike | null): Locale | null {
  const target = getSafeLocalStorage(storage);
  if (!target) {
    return null;
  }
  try {
    return normalizeLocale(
      target.getItem(LOCALE_STORAGE_KEY) ?? target.getItem(LEGACY_LOCALE_STORAGE_KEY),
    );
  } catch {
    // Ignore storage access errors in privacy-restricted contexts
    return null;
  }
}

export function hasSavedLocalePreference(storage?: StorageLike | null): boolean {
  return readSavedLocalePreference(storage) !== null;
}

export function detectBrowserLocale(
  options: Pick<DetectLocaleOptions, 'languages' | 'language'> = {},
): Locale {
  const hasExplicitNavigatorOverride =
    options.languages !== undefined || options.language !== undefined;
  const candidateLanguages: string[] = [];
  if (options.languages !== undefined) {
    candidateLanguages.push(...options.languages);
  } else if (typeof navigator !== 'undefined' && Array.isArray(navigator.languages)) {
    candidateLanguages.push(...navigator.languages);
  }
  if (options.language !== undefined) {
    candidateLanguages.push(options.language);
  } else if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
    candidateLanguages.push(navigator.language);
  }

  for (const candidate of candidateLanguages) {
    const matched = normalizeLocale(candidate);
    if (matched) {
      return matched;
    }
  }

  if (!hasExplicitNavigatorOverride) {
    try {
      const intlLocale = normalizeLocale(Intl.DateTimeFormat().resolvedOptions().locale);
      if (intlLocale) {
        return intlLocale;
      }
    } catch {
      // Ignore Intl resolution failures in restricted runtimes
    }
  }

  return DEFAULT_LOCALE;
}

export function detectInitialLocale(options: DetectLocaleOptions = {}): Locale {
  const fromQuery = detectQueryLocale(options.search);
  if (fromQuery) {
    return fromQuery;
  }

  const saved = readSavedLocalePreference(options.storage);
  if (saved) {
    return saved;
  }

  return detectBrowserLocale(options);
}

export function saveLocalePreference(locale: Locale, storage?: StorageLike | null): void {
  const target = getSafeLocalStorage(storage);
  if (!target) {
    return;
  }
  try {
    target.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export interface I18nContextValue {
  readonly locale: Locale;
  readonly messages: TranslationMessages;
  readonly setLocale: (next: Locale) => void;
  readonly toggleLocale: () => void;
  readonly supportedLocales: readonly LocaleMeta[];
}

const DEFAULT_CONTEXT: I18nContextValue = {
  locale: DEFAULT_LOCALE,
  messages: EN_MESSAGES,
  setLocale: () => {},
  toggleLocale: () => {},
  supportedLocales: LOCALE_CATALOG,
};

const I18nContext = createContext<I18nContextValue>(DEFAULT_CONTEXT);

export interface I18nProviderProps {
  readonly initialLocale?: Locale;
  readonly children?: ReactNode;
}

function applyDocumentLocale(locale: Locale, documentTitle: string): void {
  if (typeof document === 'undefined') {
    return;
  }
  const meta = getLocaleMeta(locale);
  document.documentElement.lang = meta.htmlLang;
  document.title = documentTitle;
}

export function I18nProvider({ initialLocale, children }: I18nProviderProps): JSX.Element {
  const [locale, setLocaleState] = useState<Locale>(() => initialLocale ?? detectInitialLocale());
  const shouldPersistRef = useRef(false);
  const manualOverrideRef = useRef(
    initialLocale !== undefined || detectQueryLocale() !== null || hasSavedLocalePreference(),
  );

  const setLocale = useCallback((next: Locale) => {
    shouldPersistRef.current = true;
    manualOverrideRef.current = true;
    setLocaleState(next);
  }, []);

  const toggleLocale = useCallback(() => {
    shouldPersistRef.current = true;
    manualOverrideRef.current = true;
    setLocaleState((prev) => getNextLocale(prev));
  }, []);

  const messages = getMessages(locale);

  useEffect(() => {
    applyDocumentLocale(locale, messages.app.documentTitle);
    if (shouldPersistRef.current) {
      saveLocalePreference(locale);
    }
  }, [locale, messages.app.documentTitle]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return;
    }
    const handleLanguageChange = (): void => {
      if (manualOverrideRef.current || hasSavedLocalePreference()) {
        return;
      }
      setLocaleState(detectBrowserLocale());
    };
    window.addEventListener('languagechange', handleLanguageChange);
    return () => {
      window.removeEventListener('languagechange', handleLanguageChange);
    };
  }, []);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      messages,
      setLocale,
      toggleLocale,
      supportedLocales: LOCALE_CATALOG,
    }),
    [locale, messages, setLocale, toggleLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
