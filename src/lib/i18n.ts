import { useSyncExternalStore } from 'react';

export type Locale = 'en' | 'es' | 'it' | 'de' | 'pt' | 'fr';

export const LOCALES: readonly Locale[] = ['en', 'es', 'it', 'de', 'pt', 'fr'];

type TranslationMap = Partial<Record<Locale, Record<string, string>>>;
type CatalogModule = { messages: TranslationMap };

// Keep catalogs out of the initial production module. English uses the source
// strings directly, and other locales load their catalogs before the app mounts.
const catalogLoadersByLocale = {
  es: import.meta.glob<CatalogModule>('../locales/*.ts', { query: '?locale=es' }),
  it: import.meta.glob<CatalogModule>('../locales/*.ts', { query: '?locale=it' }),
  de: import.meta.glob<CatalogModule>('../locales/*.ts', { query: '?locale=de' }),
  pt: import.meta.glob<CatalogModule>('../locales/*.ts', { query: '?locale=pt' }),
  fr: import.meta.glob<CatalogModule>('../locales/*.ts', { query: '?locale=fr' }),
} satisfies Record<Exclude<Locale, 'en'>, Record<string, () => Promise<CatalogModule>>>;

export const messagesByLocale: Record<Locale, Record<string, string>> = {
  en: {},
  es: {},
  it: {},
  de: {},
  pt: {},
  fr: {},
};

// Feature catalogs load first. Canonical catalog and shared shell wording win
// when a common source phrase also appears in a feature catalog.
const catalogPriority = (path: string) => (path.endsWith('/shell.ts') ? 2 : path.endsWith('/catalog.ts') ? 1 : 0);
const mergeCatalogs = (catalogs: Array<[string, CatalogModule]>, locale: Locale) => {
  const orderedCatalogs = catalogs.sort(([a], [b]) => catalogPriority(a) - catalogPriority(b) || a.localeCompare(b));
  for (const [, catalog] of orderedCatalogs) {
    const localeMessages = catalog.messages[locale];
    if (localeMessages) Object.assign(messagesByLocale[locale], localeMessages);
  }
};

const STORAGE_KEY = 'loconvert-locale';
const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9_]*)\}/g;
const listeners = new Set<() => void>();

function isLocale(value: string | null | undefined): value is Locale {
  return value !== null && value !== undefined && (LOCALES as readonly string[]).includes(value.toLowerCase());
}

function preferredLocale(preferences: readonly string[] = []): Locale | null {
  for (const preference of preferences) {
    const base = preference.trim().toLowerCase().split(/[-_]/, 1)[0];
    if (isLocale(base)) return base;
  }
  return null;
}

/** Resolves an explicit saved choice first, then the first supported browser preference. */
export function resolveLocale(savedLocale: string | null | undefined, preferences: readonly string[] = []): Locale {
  if (isLocale(savedLocale)) return savedLocale.toLowerCase() as Locale;
  return preferredLocale(preferences) ?? 'en';
}

function browserPreferences(): string[] {
  if (typeof navigator === 'undefined') return [];
  try {
    return [...(navigator.languages?.length ? navigator.languages : [navigator.language])];
  } catch {
    return [];
  }
}

function readSavedLocale(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

let currentLocale = resolveLocale(readSavedLocale(), browserPreferences());
const loadedLocales = new Set<Locale>(['en']);
const loadingLocales = new Map<Locale, Promise<void>>();
function updateDocumentLanguage(locale: Locale) {
  if (typeof document !== 'undefined' && document.documentElement) document.documentElement.lang = locale;
}

updateDocumentLanguage(currentLocale);

function publish(locale: Locale) {
  if (locale === currentLocale) {
    updateDocumentLanguage(locale);
    return;
  }
  currentLocale = locale;
  updateDocumentLanguage(locale);
  for (const listener of listeners) listener();
}

export function loadLocale(locale: Locale): Promise<void> {
  if (loadedLocales.has(locale)) return Promise.resolve();
  const existing = loadingLocales.get(locale);
  if (existing) return existing;

  const loaders = locale === 'en' ? {} : catalogLoadersByLocale[locale];
  const promise = Promise.all(Object.entries(loaders).map(async ([path, load]) => [path, await load()] as [string, CatalogModule]))
    .then((catalogs) => {
      mergeCatalogs(catalogs, locale);
      loadedLocales.add(locale);
    })
    .catch((error: unknown) => {
      loadingLocales.delete(locale);
      throw error;
    });
  loadingLocales.set(locale, promise);
  return promise;
}

export function initI18n(): Promise<void> {
  return loadLocale(currentLocale).catch(() => undefined);
}

function activateLocale(locale: Locale): Promise<void> {
  publish(locale);
  return loadLocale(locale)
    .catch(() => undefined)
    .then(() => {
      if (currentLocale === locale) {
        for (const listener of listeners) listener();
      }
    });
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY || event.key === null) void activateLocale(resolveLocale(readSavedLocale(), browserPreferences()));
  });
}

export function getLocale(): Locale {
  return currentLocale;
}

export function setLocale(locale: Locale): Promise<void> {
  if (!isLocale(locale)) return Promise.resolve();
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Keep the in-memory choice when browser storage is unavailable.
  }
  return activateLocale(locale);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function translate(sourceEnglish: string, params: Record<string, string | number> = {}, locale = getLocale()): string {
  const catalog = messagesByLocale[locale];
  const translated = Object.hasOwn(catalog, sourceEnglish) ? catalog[sourceEnglish] : sourceEnglish;
  return translated.replace(PLACEHOLDER, (placeholder, key: string) =>
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : placeholder,
  );
}

interface MessageTemplate {
  source: string;
  pattern: RegExp;
  names: string[];
  literalLength: number;
}
const MIN_TEMPLATE_LITERALS = 8;
const templatesByLocale = new Map<Locale, MessageTemplate[]>();

/** Catalog sources with placeholders, as patterns. The most specific template comes first. */
function messageTemplates(locale: Locale): MessageTemplate[] {
  const cached = templatesByLocale.get(locale);
  if (cached) return cached;
  const templates: MessageTemplate[] = [];
  for (const source of Object.keys(messagesByLocale[locale])) {
    const names = [...source.matchAll(PLACEHOLDER)].map((match) => match[1]);
    if (!names.length) continue;
    const literals = source.split(/\{[A-Za-z][A-Za-z0-9_]*\}/);
    const literalLength = literals.join('').replace(/[^\p{L}]/gu, '').length;
    // Short templates such as "{count} files" would match unrelated text.
    if (literalLength < MIN_TEMPLATE_LITERALS) continue;
    const pattern = new RegExp(`^${literals.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([\\s\\S]+?)')}$`);
    templates.push({ source, pattern, names, literalLength });
  }
  templates.sort((a, b) => b.literalLength - a.literalLength);
  if (loadedLocales.has(locale)) templatesByLocale.set(locale, templates);
  return templates;
}

/**
 * Translates finished English text, including text whose values are already filled in.
 * Workers and parsers have no catalogs, so their messages reach the interface in this form.
 */
export function translateMessage(message: string, locale = getLocale()): string {
  if (locale === 'en' || Object.hasOwn(messagesByLocale[locale], message)) return translate(message, {}, locale);
  for (const { source, pattern, names } of messageTemplates(locale)) {
    const match = pattern.exec(message);
    if (!match) continue;
    const params = Object.fromEntries(names.map((name, index) => [name, translate(match[index + 1], {}, locale)]));
    return translate(source, params, locale);
  }
  return message;
}

export function useI18n() {
  const locale = useSyncExternalStore(subscribe, getLocale, getLocale);
  return { locale, setLocale, t: translate };
}
