// Locales the CMS serves (i18n plugin). Idempotent: runs on every boot, only creates what is missing.
export const LOCALES = [
  { code: 'uk', name: 'Ukrainian (uk)' },
  { code: 'ru', name: 'Russian (ru)' },
  { code: 'en', name: 'English (en)' },
] as const;

export type LocaleCode = (typeof LOCALES)[number]['code'];

export const DEFAULT_LOCALE: LocaleCode = 'uk';

export type LocaleStore = {
  codes: () => Promise<string[]>;
  create: (locale: { code: string; name: string }) => Promise<void>;
  getDefault: () => Promise<string | undefined>;
  setDefault: (code: string) => Promise<void>;
};

export const syncLocales = async (store: LocaleStore): Promise<{ created: string[]; defaultChanged: boolean }> => {
  const existing = new Set(await store.codes());
  const created: string[] = [];
  for (const locale of LOCALES) {
    if (existing.has(locale.code)) continue;
    await store.create({ code: locale.code, name: locale.name });
    created.push(locale.code);
  }
  const current = await store.getDefault();
  const defaultChanged = current !== DEFAULT_LOCALE;
  if (defaultChanged) await store.setDefault(DEFAULT_LOCALE);
  return { created, defaultChanged };
};
