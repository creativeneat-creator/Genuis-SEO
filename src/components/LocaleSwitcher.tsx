import React, { useMemo, useState } from 'react';
import { Check, Coins, Globe, MapPin, RefreshCw, Search, X } from 'lucide-react';
import {
  getCountriesGroupedByContinent,
  getCountryByCode,
  getCurrencyByCode,
  getLanguageByCode,
  WORLD_CURRENCIES,
  WORLD_LANGUAGES,
} from '../../shared/worldData';
import { useLocale } from '../lib/locale';
import { api } from '../lib/api';
import { getInMemoryAccessToken, getInMemorySessionActive } from '../lib/supabaseClient';

interface LocaleSwitcherProps {
  compact?: boolean;
  className?: string;
}

export function LocaleSwitcher({ compact = false, className = '' }: LocaleSwitcherProps) {
  const {
    countryCode,
    language,
    baseLang,
    currency,
    isAutoDetected,
    t,
    setCountry,
    setLanguage,
    setCurrency,
    resetAutoLocale,
  } = useLocale();
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'country' | 'language' | 'currency'>('country');
  const [query, setQuery] = useState('');
  const [applyCountryDefaults, setApplyCountryDefaults] = useState(true);

  const curMeta = getCurrencyByCode(currency);
  const langMeta = getLanguageByCode(language);
  const countryMeta = getCountryByCode(countryCode);

  const groupedCountries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return getCountriesGroupedByContinent(baseLang)
      .map((group) => ({
        continent: group.continent,
        countries: q
          ? group.countries.filter(
              (c) =>
                c.nameFr.toLowerCase().includes(q) ||
                c.nameEn.toLowerCase().includes(q) ||
                c.code.toLowerCase().includes(q) ||
                c.currency.toLowerCase().includes(q) ||
                c.dialCode.includes(q)
            )
          : group.countries,
      }))
      .filter((g) => g.countries.length > 0);
  }, [baseLang, query]);

  const filteredLanguages = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [...WORLD_LANGUAGES].sort((a, b) => Number(b.builtIn) - Number(a.builtIn) || a.name.localeCompare(b.name));
    if (!q) return list;
    return list.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
  }, [query]);

  const filteredCurrencies = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return WORLD_CURRENCIES;
    return WORLD_CURRENCIES.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setQuery('');
          setOpen(true);
        }}
        title={t.localeBtn}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer ${
          compact ? 'px-2.5 py-2 text-xs font-semibold' : 'px-3 py-2 text-xs font-semibold'
        } ${className}`}
      >
        <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
        {countryCode && (
          <>
            <span className="uppercase">{countryCode}</span>
            <span className="text-slate-400">·</span>
          </>
        )}
        <span className="uppercase">{langMeta.code}</span>
        <span className="text-slate-400">·</span>
        <span className="truncate max-w-[60px]">{curMeta.code}</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Globe className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  {t.localeBtn}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {countryMeta ? (baseLang === 'fr' ? countryMeta.nameFr : countryMeta.nameEn) : '—'} ·{' '}
                  {langMeta.nativeName} · {curMeta.code} ({curMeta.symbol})
                  {isAutoDetected ? ' · Auto' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={t.common.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 pt-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('country');
                    setQuery('');
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                    activeTab === 'country'
                      ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  {t.country}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('language');
                    setQuery('');
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                    activeTab === 'language'
                      ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  {t.language}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('currency');
                    setQuery('');
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                    activeTab === 'currency'
                      ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Coins className="w-3.5 h-3.5" />
                  {t.currency}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetAutoLocale();
                  setOpen(false);
                }}
                className="mb-1.5 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                {t.autoDetect}
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              {activeTab === 'country' && (
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyCountryDefaults}
                    onChange={(e) => setApplyCountryDefaults(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  {t.suggestFromCountry}
                </label>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {activeTab === 'country' &&
                groupedCountries.map(({ continent, countries }) => (
                  <div key={continent.id}>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 px-1">
                      {baseLang === 'fr' ? continent.nameFr : continent.nameEn} ({countries.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {countries.map((c) => {
                        const selected = c.code === countryCode;
                        return (
                          <button
                            key={c.code}
                            type="button"
                            onClick={() => {
                              setCountry(c.code, applyCountryDefaults);
                              if (getInMemoryAccessToken() || getInMemorySessionActive()) {
                                void api
                                  .updateMyLocale({
                                    countryCode: c.code,
                                    ...(applyCountryDefaults
                                      ? { preferredCurrency: c.currency, preferredLanguage: c.lang }
                                      : {}),
                                  })
                                  .catch(() => {});
                              }
                              setOpen(false);
                            }}
                            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs border transition-colors cursor-pointer ${
                              selected
                                ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 font-semibold'
                                : 'border-slate-200/70 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <span className="truncate">
                              <span className="font-mono text-[10px] text-slate-400 mr-1.5">{c.code}</span>
                              {baseLang === 'fr' ? c.nameFr : c.nameEn}
                            </span>
                            <span className="shrink-0 flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                              {c.currency}
                              {selected && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}

              {activeTab === 'language' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {filteredLanguages.map((l) => {
                    const selected = l.code === language;
                    return (
                      <button
                        key={l.code}
                        type="button"
                        onClick={() => {
                          setLanguage(l.code);
                          if (getInMemoryAccessToken() || getInMemorySessionActive()) {
                            void api.updateMyLocale({ preferredLanguage: l.code }).catch(() => {});
                          }
                          setOpen(false);
                        }}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left text-xs border transition-colors cursor-pointer ${
                          selected
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 font-semibold'
                            : 'border-slate-200/70 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{l.nativeName}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {l.name} ({l.code.toUpperCase()}){l.dir === 'rtl' ? ' · RTL' : ''}
                          </div>
                        </div>
                        <div className="shrink-0 flex items-center gap-1.5">
                          {l.builtIn && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                              Instant
                            </span>
                          )}
                          {selected && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {activeTab === 'currency' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {filteredCurrencies.map((c) => {
                    const selected = c.code === currency;
                    return (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => {
                          setCurrency(c.code);
                          if (getInMemoryAccessToken() || getInMemorySessionActive()) {
                            void api.updateMyLocale({ preferredCurrency: c.code }).catch(() => {});
                          }
                          setOpen(false);
                        }}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left text-xs border transition-colors cursor-pointer ${
                          selected
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 font-semibold'
                            : 'border-slate-200/70 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">
                            {c.code} <span className="text-slate-500 font-normal">({c.symbol})</span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{c.name}</div>
                        </div>
                        {selected && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
