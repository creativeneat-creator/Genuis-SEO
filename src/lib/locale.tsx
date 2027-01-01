import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Lang } from '../../shared/types';
import {
  formatMoneyFromEur,
  getCountryByCode,
  getCurrencyByCode,
  getLanguageByCode,
  resolveCountryFromTimezone,
} from '../../shared/worldData';
import { api } from './api';
import { getUiTranslation, type UiTranslationPack } from './translations';

const STORAGE_KEY = 'gseo_locale_prefs_v3';

interface StoredLocalePrefs {
  countryCode: string;
  language: string;
  currency: string;
  manual: boolean;
}

export interface LocaleContextValue {
  countryCode: string;
  language: string;
  baseLang: Lang;
  currency: string;
  currencySymbol: string;
  dir: 'ltr' | 'rtl';
  isAutoDetected: boolean;
  t: UiTranslationPack;
  setCountry: (code: string, applyDefaults?: boolean) => void;
  setLanguage: (langCode: string) => void;
  setCurrency: (currencyCode: string) => void;
  hydrateFromAccount: (prefs: { countryCode?: string; currency?: string; language?: string }) => void;
  resetAutoLocale: () => void;
  formatPrice: (amountEur: number) => string;
  formatPlanPriceLabel: (rawLabel: string) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function readStoredPrefs(): StoredLocalePrefs | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLocalePrefs>;
    if (!parsed.language || !parsed.currency) return null;
    return {
      countryCode: parsed.countryCode || '',
      language: getLanguageByCode(parsed.language).code,
      currency: getCurrencyByCode(parsed.currency).code,
      manual: Boolean(parsed.manual),
    };
  } catch {
    return null;
  }
}

function writeStoredPrefs(prefs: StoredLocalePrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

function detectBrowserLocale(): { countryCode: string; language: string; currency: string } {
  const navLangs = typeof navigator !== 'undefined' ? (navigator.languages || [navigator.language]) : ['fr-BJ'];
  const primary = navLangs.find(Boolean) || 'fr';
  const langMatch = primary.match(/^([a-z]{2,3})(?:[-_]([A-Za-z]{2}))?/i);
  const langFromNav = langMatch ? getLanguageByCode(langMatch[1]).code : 'fr';
  const rawNavCountry = langMatch?.[2] ? getCountryByCode(langMatch[2]) : undefined;
  // Browsers in Benin & French-speaking West Africa almost always report fr-FR;
  // rely on timezone or server GeoIP before assuming France.
  const countryFromNav =
    rawNavCountry && !(rawNavCountry.code === 'FR' && langFromNav === 'fr') ? rawNavCountry : undefined;
  const tz = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '';
  const countryFromTz = getCountryByCode(resolveCountryFromTimezone(tz, langFromNav));
  const country = countryFromTz || countryFromNav;
  return {
    countryCode: country?.code || 'BJ',
    language: country?.lang || langFromNav || 'fr',
    currency: country?.currency || (langFromNav === 'en' ? 'USD' : 'XOF'),
  };
}

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<StoredLocalePrefs>(() => {
    const stored = readStoredPrefs();
    if (stored) return stored;
    const detected = detectBrowserLocale();
    return { ...detected, manual: false };
  });

  const runServerDetect = useCallback(async (force = false) => {
    const existing = readStoredPrefs();
    if (!force && existing?.manual) return;
    const browserFallback = detectBrowserLocale();
    const tz = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '';
    try {
      const server = await api.detectPublicLocale(tz);
      const navLang = browserFallback.language || 'fr';
      const tzCountry = getCountryByCode(resolveCountryFromTimezone(tz, navLang));
      const authoritativeServerCountry =
        (server.source === 'edge_country_header' || server.source === 'ip_geo_lookup' || server.source === 'browser_timezone') &&
        server.countryCode
          ? server.countryCode
          : '';
      const finalCountryCode =
        authoritativeServerCountry || tzCountry?.code || server.countryCode || browserFallback.countryCode || 'BJ';
      const finalCountry = getCountryByCode(finalCountryCode);
      const isPlatformDefault = server.source === 'platform_default' && !authoritativeServerCountry && !tzCountry;
      const next: StoredLocalePrefs = {
        countryCode: finalCountry?.code || 'BJ',
        language: getLanguageByCode(
          isPlatformDefault
            ? server.language || browserFallback.language || 'fr'
            : finalCountry?.lang || server.language || browserFallback.language || 'fr'
        ).code,
        currency: getCurrencyByCode(
          isPlatformDefault
            ? server.currency || browserFallback.currency || 'XOF'
            : finalCountry?.currency || server.currency || browserFallback.currency || 'XOF'
        ).code,
        manual: false,
      };
      setPrefs(next);
      writeStoredPrefs(next);
    } catch {
      if (force) {
        const next: StoredLocalePrefs = { ...browserFallback, manual: false };
        setPrefs(next);
        writeStoredPrefs(next);
      }
    }
  }, []);

  useEffect(() => {
    void runServerDetect(false);
  }, [runServerDetect]);

  const langMeta = getLanguageByCode(prefs.language);
  const currencyMeta = getCurrencyByCode(prefs.currency);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = langMeta.code;
      document.documentElement.dir = langMeta.dir;
    }
  }, [langMeta.code, langMeta.dir]);

  const setCountry = useCallback((code: string, applyDefaults = true) => {
    const country = getCountryByCode(code);
    setPrefs((prev) => {
      const next: StoredLocalePrefs = {
        countryCode: country?.code || code.toUpperCase(),
        language: applyDefaults && country ? getLanguageByCode(country.lang).code : prev.language,
        currency: applyDefaults && country ? getCurrencyByCode(country.currency).code : prev.currency,
        manual: true,
      };
      writeStoredPrefs(next);
      return next;
    });
  }, []);

  const setLanguage = useCallback((langCode: string) => {
    const resolved = getLanguageByCode(langCode).code;
    setPrefs((prev) => {
      const next: StoredLocalePrefs = { ...prev, language: resolved, manual: true };
      writeStoredPrefs(next);
      return next;
    });
  }, []);

  const setCurrency = useCallback((currencyCode: string) => {
    const resolved = getCurrencyByCode(currencyCode).code;
    setPrefs((prev) => {
      const next: StoredLocalePrefs = { ...prev, currency: resolved, manual: true };
      writeStoredPrefs(next);
      return next;
    });
  }, []);

  const hydrateFromAccount = useCallback(
    (incoming: { countryCode?: string; currency?: string; language?: string }) => {
      setPrefs((prev) => {
        const nextCountry = incoming.countryCode
          ? getCountryByCode(incoming.countryCode)?.code || incoming.countryCode.toUpperCase()
          : prev.countryCode;
        const nextCurrency = incoming.currency
          ? getCurrencyByCode(incoming.currency).code
          : prev.currency;
        const nextLanguage = incoming.language
          ? getLanguageByCode(incoming.language).code
          : prev.language;
        if (
          nextCountry === prev.countryCode &&
          nextCurrency === prev.currency &&
          nextLanguage === prev.language &&
          prev.manual
        ) {
          return prev;
        }
        const next: StoredLocalePrefs = {
          countryCode: nextCountry,
          currency: nextCurrency,
          language: nextLanguage,
          manual: true,
        };
        writeStoredPrefs(next);
        return next;
      });
    },
    []
  );

  const resetAutoLocale = useCallback(() => {
    void runServerDetect(true);
  }, [runServerDetect]);

  const formatPrice = useCallback(
    (amountEur: number) => formatMoneyFromEur(amountEur, currencyMeta.code, langMeta.code),
    [currencyMeta.code, langMeta.code]
  );

  const t = useMemo(() => getUiTranslation(langMeta.code), [langMeta.code]);

  const formatPlanPriceLabel = useCallback(
    (rawLabel: string) => {
      const clean = (rawLabel || '').trim();
      if (!clean) return clean;
      if (/^0\s*(€|\$|eur|usd|xof|fcfa)?(\s*\/\s*mois|\s*\/\s*mo)?$/i.test(clean) || /gratuit|free/i.test(clean)) {
        return t.freeLabel;
      }
      const numMatch = clean.replace(/\s/g, '').replace(',', '.').match(/(\d+(?:\.\d+)?)/);
      if (!numMatch) return clean;
      const numeric = Number(numMatch[1]);
      if (!Number.isFinite(numeric)) return clean;

      let amountEur = numeric;
      if (/\$|usd/i.test(clean)) amountEur = numeric / getCurrencyByCode('USD').rateFromEur;
      else if (/fcfa|xof|xaf/i.test(clean)) amountEur = numeric / getCurrencyByCode('XOF').rateFromEur;
      else if (/£|gbp/i.test(clean)) amountEur = numeric / getCurrencyByCode('GBP').rateFromEur;

      const hasMonthly = /\/?\s*(mois|mo|month|mes|mês|monat|mese)/i.test(clean);
      const hasAnnual = /\/?\s*(an|ans|year|yr|año|ano|jahr|anno)/i.test(clean);
      const formatted = formatMoneyFromEur(amountEur, currencyMeta.code, langMeta.code);
      if (hasAnnual && !hasMonthly) {
        return `${formatted}${langMeta.code === 'fr' ? ' / an' : ' / yr'}`;
      }
      return hasMonthly ? `${formatted}${t.perMonth}` : formatted;
    },
    [currencyMeta.code, langMeta.code, t.freeLabel, t.perMonth]
  );

  const value = useMemo<LocaleContextValue>(
    () => ({
      countryCode: prefs.countryCode,
      language: langMeta.code,
      baseLang: langMeta.code === 'fr' ? 'fr' : 'en',
      currency: currencyMeta.code,
      currencySymbol: currencyMeta.symbol,
      dir: langMeta.dir,
      isAutoDetected: !prefs.manual,
      t,
      setCountry,
      setLanguage,
      setCurrency,
      hydrateFromAccount,
      resetAutoLocale,
      formatPrice,
      formatPlanPriceLabel,
    }),
    [
      prefs.countryCode,
      prefs.manual,
      langMeta.code,
      langMeta.dir,
      currencyMeta.code,
      currencyMeta.symbol,
      t,
      setCountry,
      setLanguage,
      setCurrency,
      hydrateFromAccount,
      resetAutoLocale,
      formatPrice,
      formatPlanPriceLabel,
    ]
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error('useLocale must be used within LocaleProvider');
  }
  return ctx;
}
