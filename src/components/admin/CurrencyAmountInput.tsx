import React, { useEffect, useMemo, useRef, useState } from 'react';
import { fromUsdToCurrency, isZeroDecimalCurrency, toUsdFromCurrency } from '../../../shared/pricing';
import { getCurrencyByCode, WORLD_CURRENCIES } from '../../../shared/worldData';

interface CurrencyAmountInputProps {
  usdValue: number;
  currency: string;
  onChangeUsd: (usd: number) => void;
  minUsd?: number;
  allowEmpty?: boolean;
  placeholder?: string;
  title?: string;
  className?: string;
}

export const CurrencyAmountInput: React.FC<CurrencyAmountInputProps> = ({
  usdValue,
  currency,
  onChangeUsd,
  minUsd = 0,
  allowEmpty = false,
  placeholder,
  title,
  className = '',
}) => {
  const usdRate = useMemo(() => getCurrencyByCode('USD').rateFromEur || 1.087, []);
  const curMeta = useMemo(() => getCurrencyByCode(currency), [currency]);
  const zeroDec = isZeroDecimalCurrency(curMeta.code);

  const formatDisplay = (usd: number): string => {
    if (allowEmpty && (!Number.isFinite(usd) || usd <= 0)) return '';
    const converted = fromUsdToCurrency(usd, curMeta.code, usdRate, curMeta.rateFromEur);
    if (allowEmpty && converted <= 0) return '';
    return String(converted);
  };

  const [text, setText] = useState<string>(() => formatDisplay(usdValue));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (focusedRef.current) return;
    setText(formatDisplay(usdValue));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usdValue, curMeta.code, allowEmpty]);

  return (
    <input
      type="number"
      min={minUsd > 0 ? fromUsdToCurrency(minUsd, curMeta.code, usdRate, curMeta.rateFromEur) : 0}
      step={zeroDec ? '1' : '0.01'}
      value={text}
      placeholder={placeholder}
      title={title}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        if (raw.trim() === '') {
          onChangeUsd(allowEmpty ? 0 : minUsd);
          return;
        }
        const num = Number(raw);
        if (!Number.isFinite(num) || num < 0) return;
        const convertedUsd = toUsdFromCurrency(num, curMeta.code, usdRate, curMeta.rateFromEur);
        onChangeUsd(Math.max(minUsd, convertedUsd));
      }}
      onBlur={() => {
        focusedRef.current = false;
        setText(formatDisplay(usdValue));
      }}
      className={className}
    />
  );
};

interface AdminCurrencySelectProps {
  value: string;
  onChange: (currencyCode: string) => void;
  localeCurrency?: string;
  lang?: 'fr' | 'en';
  className?: string;
}

const PRIORITY_CURRENCIES = ['XOF', 'XAF', 'EUR', 'USD', 'GBP', 'CAD', 'CHF', 'MAD', 'TND', 'NGN'];

export const AdminCurrencySelect: React.FC<AdminCurrencySelectProps> = ({
  value,
  onChange,
  localeCurrency,
  lang = 'fr',
  className = '',
}) => {
  const options = useMemo(() => {
    const codes = new Set<string>();
    if (localeCurrency) codes.add(getCurrencyByCode(localeCurrency).code);
    for (const c of PRIORITY_CURRENCIES) codes.add(c);
    for (const cur of WORLD_CURRENCIES) codes.add(cur.code);
    return Array.from(codes).map((code) => getCurrencyByCode(code));
  }, [localeCurrency]);

  return (
    <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
      <span className="whitespace-nowrap font-medium">
        {lang === 'fr' ? 'Devise de saisie :' : 'Input currency:'}
      </span>
      <select
        value={getCurrencyByCode(value).code}
        onChange={(e) => onChange(e.target.value)}
        className={`min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs font-medium text-slate-900 dark:text-white ${className}`}
      >
        {options.map((cur) => (
          <option key={cur.code} value={cur.code}>
            {cur.code} · {cur.symbol} ({cur.name})
          </option>
        ))}
      </select>
    </label>
  );
};
