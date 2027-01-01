export type ContinentId =
  | 'africa'
  | 'europe'
  | 'north_america'
  | 'central_america_caribbean'
  | 'south_america'
  | 'asia_middle_east'
  | 'oceania';

export interface ContinentMeta {
  id: ContinentId;
  nameFr: string;
  nameEn: string;
}

export const CONTINENTS: ContinentMeta[] = [
  { id: 'africa', nameFr: 'Afrique', nameEn: 'Africa' },
  { id: 'europe', nameFr: 'Europe', nameEn: 'Europe' },
  { id: 'north_america', nameFr: 'Amérique du Nord', nameEn: 'North America' },
  { id: 'central_america_caribbean', nameFr: 'Amérique centrale & Caraïbes', nameEn: 'Central America & Caribbean' },
  { id: 'south_america', nameFr: 'Amérique du Sud', nameEn: 'South America' },
  { id: 'asia_middle_east', nameFr: 'Asie & Moyen-Orient', nameEn: 'Asia & Middle East' },
  { id: 'oceania', nameFr: 'Océanie & Îles du Pacifique', nameEn: 'Oceania & Pacific Islands' },
];

export interface WorldCurrency {
  code: string;
  symbol: string;
  name: string;
  /** Approximate units per 1 EUR (used for instant client-side conversion & offline resilience) */
  rateFromEur: number;
}

export const WORLD_CURRENCIES: WorldCurrency[] = [
  { code: 'EUR', symbol: '€', name: 'Euro', rateFromEur: 1 },
  { code: 'USD', symbol: '$', name: 'Dollar américain', rateFromEur: 1.08 },
  { code: 'XOF', symbol: 'FCFA', name: 'Franc CFA (UEMOA)', rateFromEur: 655.957 },
  { code: 'XAF', symbol: 'FCFA', name: 'Franc CFA (CEMAC)', rateFromEur: 655.957 },
  { code: 'GBP', symbol: '£', name: 'Livre sterling', rateFromEur: 0.85 },
  { code: 'CAD', symbol: 'CA$', name: 'Dollar canadien', rateFromEur: 1.49 },
  { code: 'CHF', symbol: 'CHF', name: 'Franc suisse', rateFromEur: 0.94 },
  { code: 'MAD', symbol: 'MAD', name: 'Dirham marocain', rateFromEur: 10.8 },
  { code: 'DZD', symbol: 'DZD', name: 'Dinar algérien', rateFromEur: 145 },
  { code: 'TND', symbol: 'TND', name: 'Dinar tunisien', rateFromEur: 3.38 },
  { code: 'EGP', symbol: 'E£', name: 'Livre égyptienne', rateFromEur: 52.5 },
  { code: 'NGN', symbol: '₦', name: 'Naira nigérian', rateFromEur: 1680 },
  { code: 'GHS', symbol: 'GH₵', name: 'Cedi ghanéen', rateFromEur: 16.5 },
  { code: 'KES', symbol: 'KSh', name: 'Shilling kényan', rateFromEur: 139 },
  { code: 'ZAR', symbol: 'R', name: 'Rand sud-africain', rateFromEur: 19.6 },
  { code: 'ETB', symbol: 'Br', name: 'Birr éthiopien', rateFromEur: 130 },
  { code: 'TZS', symbol: 'TSh', name: 'Shilling tanzanien', rateFromEur: 2880 },
  { code: 'UGX', symbol: 'USh', name: 'Shilling ougandais', rateFromEur: 4000 },
  { code: 'RWF', symbol: 'FRw', name: 'Franc rwandais', rateFromEur: 1460 },
  { code: 'BIF', symbol: 'FBu', name: 'Franc burundais', rateFromEur: 3150 },
  { code: 'CDF', symbol: 'FC', name: 'Franc congolais', rateFromEur: 3080 },
  { code: 'GNF', symbol: 'FG', name: 'Franc guinéen', rateFromEur: 9300 },
  { code: 'MGA', symbol: 'Ar', name: 'Ariary malgache', rateFromEur: 4950 },
  { code: 'MUR', symbol: 'Rs', name: 'Roupie mauricienne', rateFromEur: 50 },
  { code: 'SCR', symbol: 'SR', name: 'Roupie seychelloise', rateFromEur: 14.9 },
  { code: 'CVE', symbol: 'Esc', name: 'Escudo cap-verdien', rateFromEur: 110.265 },
  { code: 'KMF', symbol: 'CF', name: 'Franc comorien', rateFromEur: 491.967 },
  { code: 'MRU', symbol: 'UM', name: 'Ouguiya mauritanien', rateFromEur: 43 },
  { code: 'GMD', symbol: 'D', name: 'Dalasi gambien', rateFromEur: 76 },
  { code: 'SLE', symbol: 'Le', name: 'Leone sierra-léonais', rateFromEur: 24.5 },
  { code: 'LRD', symbol: 'L$', name: 'Dollar libérien', rateFromEur: 205 },
  { code: 'STN', symbol: 'Db', name: 'Dobra santoméen', rateFromEur: 24.5 },
  { code: 'AOA', symbol: 'Kz', name: 'Kwanza angolais', rateFromEur: 990 },
  { code: 'MZN', symbol: 'MT', name: 'Metical mozambicain', rateFromEur: 69 },
  { code: 'ZMW', symbol: 'ZK', name: 'Kwacha zambien', rateFromEur: 28.5 },
  { code: 'MWK', symbol: 'MK', name: 'Kwacha malawite', rateFromEur: 1870 },
  { code: 'BWP', symbol: 'P', name: 'Pula botswanais', rateFromEur: 14.5 },
  { code: 'NAD', symbol: 'N$', name: 'Dollar namibien', rateFromEur: 19.6 },
  { code: 'SZL', symbol: 'E', name: 'Lilangeni swazi', rateFromEur: 19.6 },
  { code: 'LSL', symbol: 'L', name: 'Loti lésothan', rateFromEur: 19.6 },
  { code: 'ZWL', symbol: 'ZiG', name: 'Or zimbabwéen', rateFromEur: 27 },
  { code: 'SOS', symbol: 'Sh', name: 'Shilling somalien', rateFromEur: 615 },
  { code: 'DJF', symbol: 'Fdj', name: 'Franc djiboutien', rateFromEur: 192 },
  { code: 'ERN', symbol: 'Nfk', name: 'Nakfa érythréen', rateFromEur: 16.2 },
  { code: 'SDG', symbol: '£SD', name: 'Livre soudanaise', rateFromEur: 648 },
  { code: 'SSP', symbol: 'SSP', name: 'Livre sud-soudanaise', rateFromEur: 3300 },
  { code: 'LYD', symbol: 'LD', name: 'Dinar libyen', rateFromEur: 5.2 },
  { code: 'CNY', symbol: '¥', name: 'Yuan chinois', rateFromEur: 7.82 },
  { code: 'JPY', symbol: '¥', name: 'Yen japonais', rateFromEur: 166 },
  { code: 'KRW', symbol: '₩', name: 'Won sud-coréen', rateFromEur: 1510 },
  { code: 'INR', symbol: '₹', name: 'Roupie indienne', rateFromEur: 91 },
  { code: 'PKR', symbol: 'Rs', name: 'Roupie pakistanaise', rateFromEur: 300 },
  { code: 'BDT', symbol: '৳', name: 'Taka bangladais', rateFromEur: 129 },
  { code: 'LKR', symbol: 'Rs', name: 'Roupie sri-lankaise', rateFromEur: 320 },
  { code: 'NPR', symbol: 'Rs', name: 'Roupie népalaise', rateFromEur: 145 },
  { code: 'IDR', symbol: 'Rp', name: 'Roupie indonésienne', rateFromEur: 17100 },
  { code: 'MYR', symbol: 'RM', name: 'Ringgit malaisien', rateFromEur: 4.8 },
  { code: 'SGD', symbol: 'S$', name: 'Dollar de Singapour', rateFromEur: 1.45 },
  { code: 'HKD', symbol: 'HK$', name: 'Dollar de Hong Kong', rateFromEur: 8.4 },
  { code: 'TWD', symbol: 'NT$', name: 'Dollar taïwanais', rateFromEur: 35 },
  { code: 'THB', symbol: '฿', name: 'Baht thaïlandais', rateFromEur: 37 },
  { code: 'PHP', symbol: '₱', name: 'Peso philippin', rateFromEur: 62 },
  { code: 'VND', symbol: '₫', name: 'Dong vietnamien', rateFromEur: 27400 },
  { code: 'KHR', symbol: '៛', name: 'Riel cambodgien', rateFromEur: 4380 },
  { code: 'LAK', symbol: '₭', name: 'Kip laotien', rateFromEur: 23500 },
  { code: 'MMK', symbol: 'K', name: 'Kyat birman', rateFromEur: 2270 },
  { code: 'BND', symbol: 'B$', name: 'Dollar brunéien', rateFromEur: 1.45 },
  { code: 'MNT', symbol: '₮', name: 'Tugrik mongol', rateFromEur: 3680 },
  { code: 'KZT', symbol: '₸', name: 'Tenge kazakh', rateFromEur: 530 },
  { code: 'UZS', symbol: 'soʻm', name: 'Sum ouzbek', rateFromEur: 13800 },
  { code: 'KGS', symbol: 'сом', name: 'Som kirghiz', rateFromEur: 93 },
  { code: 'TJS', symbol: 'SM', name: 'Somoni tadjik', rateFromEur: 11.7 },
  { code: 'TMT', symbol: 'm', name: 'Manat turkmène', rateFromEur: 3.78 },
  { code: 'AFN', symbol: '؋', name: 'Afghani afghan', rateFromEur: 74 },
  { code: 'IRR', symbol: '﷼', name: 'Rial iranien', rateFromEur: 45400 },
  { code: 'IQD', symbol: 'ع.د', name: 'Dinar irakien', rateFromEur: 1415 },
  { code: 'SYP', symbol: '£S', name: 'Livre syrienne', rateFromEur: 14000 },
  { code: 'LBP', symbol: 'L£', name: 'Livre libanaise', rateFromEur: 96500 },
  { code: 'JOD', symbol: 'JD', name: 'Dinar jordanien', rateFromEur: 0.766 },
  { code: 'ILS', symbol: '₪', name: 'Shekel israélien', rateFromEur: 4.02 },
  { code: 'SAR', symbol: 'SR', name: 'Riyal saoudien', rateFromEur: 4.05 },
  { code: 'AED', symbol: 'AED', name: 'Dirham des Émirats', rateFromEur: 3.97 },
  { code: 'QAR', symbol: 'QR', name: 'Riyal qatarien', rateFromEur: 3.93 },
  { code: 'KWD', symbol: 'KD', name: 'Dinar koweïtien', rateFromEur: 0.33 },
  { code: 'BHD', symbol: 'BD', name: 'Dinar bahreïni', rateFromEur: 0.407 },
  { code: 'OMR', symbol: 'OMR', name: 'Rial omanais', rateFromEur: 0.416 },
  { code: 'YER', symbol: '﷼', name: 'Rial yéménite', rateFromEur: 270 },
  { code: 'TRY', symbol: '₺', name: 'Lire turque', rateFromEur: 37 },
  { code: 'GEL', symbol: '₾', name: 'Lari géorgien', rateFromEur: 2.95 },
  { code: 'AMD', symbol: '֏', name: 'Dram arménien', rateFromEur: 418 },
  { code: 'AZN', symbol: '₼', name: 'Manat azerbaïdjanais', rateFromEur: 1.84 },
  { code: 'MVR', symbol: 'Rf', name: 'Rufiyaa maldivienne', rateFromEur: 16.6 },
  { code: 'BTN', symbol: 'Nu.', name: 'Ngultrum bhoutanais', rateFromEur: 91 },
  { code: 'MOP', symbol: 'MOP$', name: 'Pataca macanaise', rateFromEur: 8.65 },
  { code: 'SEK', symbol: 'kr', name: 'Couronne suédoise', rateFromEur: 11.4 },
  { code: 'NOK', symbol: 'kr', name: 'Couronne norvégienne', rateFromEur: 11.7 },
  { code: 'DKK', symbol: 'kr', name: 'Couronne danoise', rateFromEur: 7.46 },
  { code: 'ISK', symbol: 'kr', name: 'Couronne islandaise', rateFromEur: 149 },
  { code: 'PLN', symbol: 'zł', name: 'Zloty polonais', rateFromEur: 4.32 },
  { code: 'CZK', symbol: 'Kč', name: 'Couronne tchèque', rateFromEur: 25.3 },
  { code: 'HUF', symbol: 'Ft', name: 'Forint hongrois', rateFromEur: 405 },
  { code: 'RON', symbol: 'lei', name: 'Leu roumain', rateFromEur: 4.97 },
  { code: 'BGN', symbol: 'лв', name: 'Lev bulgare', rateFromEur: 1.956 },
  { code: 'RSD', symbol: 'din', name: 'Dinar serbe', rateFromEur: 117 },
  { code: 'BAM', symbol: 'KM', name: 'Mark bosniaque', rateFromEur: 1.956 },
  { code: 'ALL', symbol: 'L', name: 'Lek albanais', rateFromEur: 99 },
  { code: 'MKD', symbol: 'ден', name: 'Denar macédonien', rateFromEur: 61.5 },
  { code: 'UAH', symbol: '₴', name: 'Hryvnia ukrainienne', rateFromEur: 44.6 },
  { code: 'MDL', symbol: 'L', name: 'Leu moldave', rateFromEur: 19.3 },
  { code: 'BYN', symbol: 'Br', name: 'Rouble biélorusse', rateFromEur: 3.55 },
  { code: 'RUB', symbol: '₽', name: 'Rouble russe', rateFromEur: 105 },
  { code: 'MXN', symbol: 'MX$', name: 'Peso mexicain', rateFromEur: 21.5 },
  { code: 'BRL', symbol: 'R$', name: 'Réal brésilien', rateFromEur: 6.2 },
  { code: 'ARS', symbol: 'AR$', name: 'Peso argentin', rateFromEur: 1080 },
  { code: 'CLP', symbol: 'CL$', name: 'Peso chilien', rateFromEur: 1030 },
  { code: 'COP', symbol: 'CO$', name: 'Peso colombien', rateFromEur: 4600 },
  { code: 'PEN', symbol: 'S/', name: 'Sol péruvien', rateFromEur: 4.05 },
  { code: 'UYU', symbol: '$U', name: 'Peso uruguayen', rateFromEur: 44 },
  { code: 'PYG', symbol: '₲', name: 'Guaraní paraguayen', rateFromEur: 8400 },
  { code: 'BOB', symbol: 'Bs', name: 'Boliviano bolivien', rateFromEur: 7.46 },
  { code: 'VES', symbol: 'Bs.S', name: 'Bolívar vénézuélien', rateFromEur: 48 },
  { code: 'GYD', symbol: 'G$', name: 'Dollar guyanien', rateFromEur: 226 },
  { code: 'SRD', symbol: 'SR$', name: 'Dollar surinamais', rateFromEur: 38 },
  { code: 'GTQ', symbol: 'Q', name: 'Quetzal guatémaltèque', rateFromEur: 8.34 },
  { code: 'HNL', symbol: 'L', name: 'Lempira hondurien', rateFromEur: 27 },
  { code: 'NIO', symbol: 'C$', name: 'Córdoba nicaraguayen', rateFromEur: 39.7 },
  { code: 'CRC', symbol: '₡', name: 'Colón costaricain', rateFromEur: 550 },
  { code: 'PAB', symbol: 'B/.', name: 'Balboa panaméen', rateFromEur: 1.08 },
  { code: 'BZD', symbol: 'BZ$', name: 'Dollar bélizien', rateFromEur: 2.16 },
  { code: 'DOP', symbol: 'RD$', name: 'Peso dominicain', rateFromEur: 64.5 },
  { code: 'CUP', symbol: '$', name: 'Peso cubain', rateFromEur: 26 },
  { code: 'HTG', symbol: 'G', name: 'Gourde haïtienne', rateFromEur: 142 },
  { code: 'JMD', symbol: 'J$', name: 'Dollar jamaïcain', rateFromEur: 169 },
  { code: 'TTD', symbol: 'TT$', name: 'Dollar trinidadien', rateFromEur: 7.3 },
  { code: 'BBD', symbol: 'Bds$', name: 'Dollar barbadien', rateFromEur: 2.16 },
  { code: 'BSD', symbol: 'B$', name: 'Dollar bahaméen', rateFromEur: 1.08 },
  { code: 'XCD', symbol: 'EC$', name: 'Dollar des Caraïbes orientales', rateFromEur: 2.92 },
  { code: 'AWG', symbol: 'ƒ', name: 'Florin arubais', rateFromEur: 1.94 },
  { code: 'ANG', symbol: 'ƒ', name: 'Florin antillais', rateFromEur: 1.93 },
  { code: 'BMD', symbol: 'BD$', name: 'Dollar bermudien', rateFromEur: 1.08 },
  { code: 'KYD', symbol: 'CI$', name: 'Dollar des îles Caïmans', rateFromEur: 0.9 },
  { code: 'AUD', symbol: 'A$', name: 'Dollar australien', rateFromEur: 1.65 },
  { code: 'NZD', symbol: 'NZ$', name: 'Dollar néo-zélandais', rateFromEur: 1.8 },
  { code: 'FJD', symbol: 'FJ$', name: 'Dollar fidjien', rateFromEur: 2.42 },
  { code: 'PGK', symbol: 'K', name: 'Kina papouan-néo-guinéen', rateFromEur: 4.3 },
  { code: 'SBD', symbol: 'SI$', name: 'Dollar des îles Salomon', rateFromEur: 9.05 },
  { code: 'VUV', symbol: 'VT', name: 'Vatu vanuatais', rateFromEur: 129 },
  { code: 'WST', symbol: 'WS$', name: 'Tala samoan', rateFromEur: 2.95 },
  { code: 'TOP', symbol: 'T$', name: 'Paʻanga tongan', rateFromEur: 2.55 },
  { code: 'XPF', symbol: 'CFP', name: 'Franc CFP (Pacifique)', rateFromEur: 119.332 },
  { code: 'USDT', symbol: 'USDT', name: 'Tether USD (Stablecoin)', rateFromEur: 1.08 },
];

export interface WorldLanguage {
  code: string;
  name: string;
  nativeName: string;
  dir: 'ltr' | 'rtl';
  /** Built-in instant zero-latency dictionary available */
  builtIn?: boolean;
}

export const WORLD_LANGUAGES: WorldLanguage[] = [
  { code: 'fr', name: 'Français', nativeName: 'Français', dir: 'ltr', builtIn: true },
  { code: 'en', name: 'Anglais', nativeName: 'English', dir: 'ltr', builtIn: true },
  { code: 'es', name: 'Espagnol', nativeName: 'Español', dir: 'ltr', builtIn: true },
  { code: 'pt', name: 'Portugais', nativeName: 'Português', dir: 'ltr', builtIn: true },
  { code: 'ar', name: 'Arabe', nativeName: 'العربية', dir: 'rtl', builtIn: true },
  { code: 'de', name: 'Allemand', nativeName: 'Deutsch', dir: 'ltr', builtIn: true },
  { code: 'it', name: 'Italien', nativeName: 'Italiano', dir: 'ltr', builtIn: true },
  { code: 'nl', name: 'Néerlandais', nativeName: 'Nederlands', dir: 'ltr', builtIn: true },
  { code: 'ru', name: 'Russe', nativeName: 'Русский', dir: 'ltr', builtIn: true },
  { code: 'zh', name: 'Chinois', nativeName: '中文', dir: 'ltr', builtIn: true },
  { code: 'ja', name: 'Japonais', nativeName: '日本語', dir: 'ltr', builtIn: true },
  { code: 'ko', name: 'Coréen', nativeName: '한국어', dir: 'ltr', builtIn: true },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', dir: 'ltr', builtIn: true },
  { code: 'tr', name: 'Turc', nativeName: 'Türkçe', dir: 'ltr', builtIn: true },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', dir: 'ltr', builtIn: true },
  { code: 'pl', name: 'Polonais', nativeName: 'Polski', dir: 'ltr' },
  { code: 'uk', name: 'Ukrainien', nativeName: 'Українська', dir: 'ltr' },
  { code: 'ro', name: 'Roumain', nativeName: 'Română', dir: 'ltr' },
  { code: 'el', name: 'Grec', nativeName: 'Ελληνικά', dir: 'ltr' },
  { code: 'cs', name: 'Tchèque', nativeName: 'Čeština', dir: 'ltr' },
  { code: 'sv', name: 'Suédois', nativeName: 'Svenska', dir: 'ltr' },
  { code: 'no', name: 'Norvégien', nativeName: 'Norsk', dir: 'ltr' },
  { code: 'da', name: 'Danois', nativeName: 'Dansk', dir: 'ltr' },
  { code: 'fi', name: 'Finnois', nativeName: 'Suomi', dir: 'ltr' },
  { code: 'hu', name: 'Hongrois', nativeName: 'Magyar', dir: 'ltr' },
  { code: 'bg', name: 'Bulgare', nativeName: 'Български', dir: 'ltr' },
  { code: 'hr', name: 'Croate', nativeName: 'Hrvatski', dir: 'ltr' },
  { code: 'sr', name: 'Serbe', nativeName: 'Српски', dir: 'ltr' },
  { code: 'sk', name: 'Slovaque', nativeName: 'Slovenčina', dir: 'ltr' },
  { code: 'sl', name: 'Slovène', nativeName: 'Slovenščina', dir: 'ltr' },
  { code: 'et', name: 'Estonien', nativeName: 'Eesti', dir: 'ltr' },
  { code: 'lv', name: 'Letton', nativeName: 'Latviešu', dir: 'ltr' },
  { code: 'lt', name: 'Lituanien', nativeName: 'Lietuvių', dir: 'ltr' },
  { code: 'is', name: 'Islandais', nativeName: 'Íslenska', dir: 'ltr' },
  { code: 'sq', name: 'Albanais', nativeName: 'Shqip', dir: 'ltr' },
  { code: 'mk', name: 'Macédonien', nativeName: 'Македонски', dir: 'ltr' },
  { code: 'bs', name: 'Bosniaque', nativeName: 'Bosanski', dir: 'ltr' },
  { code: 'be', name: 'Biélorusse', nativeName: 'Беларуская', dir: 'ltr' },
  { code: 'ca', name: 'Catalan', nativeName: 'Català', dir: 'ltr' },
  { code: 'ga', name: 'Irlandais', nativeName: 'Gaeilge', dir: 'ltr' },
  { code: 'mt', name: 'Maltais', nativeName: 'Malti', dir: 'ltr' },
  { code: 'he', name: 'Hébreu', nativeName: 'עברית', dir: 'rtl' },
  { code: 'fa', name: 'Persan', nativeName: 'فارسی', dir: 'rtl' },
  { code: 'ur', name: 'Ourdou', nativeName: 'اردو', dir: 'rtl' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', dir: 'ltr' },
  { code: 'pa', name: 'Pendjabi', nativeName: 'ਪੰਜਾਬੀ', dir: 'ltr' },
  { code: 'ta', name: 'Tamoul', nativeName: 'தமிழ்', dir: 'ltr' },
  { code: 'te', name: 'Télougou', nativeName: 'తెలుగు', dir: 'ltr' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', dir: 'ltr' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', dir: 'ltr' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', dir: 'ltr' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', dir: 'ltr' },
  { code: 'si', name: 'Cingalais', nativeName: 'සිංහල', dir: 'ltr' },
  { code: 'ne', name: 'Népalais', nativeName: 'नेपाली', dir: 'ltr' },
  { code: 'id', name: 'Indonésien', nativeName: 'Bahasa Indonesia', dir: 'ltr' },
  { code: 'ms', name: 'Malais', nativeName: 'Bahasa Melayu', dir: 'ltr' },
  { code: 'vi', name: 'Vietnamien', nativeName: 'Tiếng Việt', dir: 'ltr' },
  { code: 'th', name: 'Thaï', nativeName: 'ไทย', dir: 'ltr' },
  { code: 'tl', name: 'Tagalog / Filipino', nativeName: 'Filipino', dir: 'ltr' },
  { code: 'my', name: 'Birman', nativeName: 'မြန်မာ', dir: 'ltr' },
  { code: 'km', name: 'Khmer', nativeName: 'ខ្មែរ', dir: 'ltr' },
  { code: 'lo', name: 'Laotien', nativeName: 'ລາວ', dir: 'ltr' },
  { code: 'ka', name: 'Géorgien', nativeName: 'ქართული', dir: 'ltr' },
  { code: 'hy', name: 'Arménien', nativeName: 'Հայերեն', dir: 'ltr' },
  { code: 'az', name: 'Azéri', nativeName: 'Azərbaycan', dir: 'ltr' },
  { code: 'kk', name: 'Kazakh', nativeName: 'Қазақ', dir: 'ltr' },
  { code: 'uz', name: 'Ouzbek', nativeName: 'Oʻzbek', dir: 'ltr' },
  { code: 'ky', name: 'Kirghiz', nativeName: 'Кыргызча', dir: 'ltr' },
  { code: 'tg', name: 'Tadjik', nativeName: 'Тоҷикӣ', dir: 'ltr' },
  { code: 'tk', name: 'Turkmène', nativeName: 'Türkmençe', dir: 'ltr' },
  { code: 'mn', name: 'Mongol', nativeName: 'Монгол', dir: 'ltr' },
  { code: 'dz', name: 'Dzongkha', nativeName: 'རྫོང་ཁ', dir: 'ltr' },
  { code: 'ps', name: 'Pachto', nativeName: 'پښتو', dir: 'rtl' },
  { code: 'dv', name: 'Maldivien', nativeName: 'ދިވެހި', dir: 'rtl' },
  { code: 'ha', name: 'Haoussa', nativeName: 'Hausa', dir: 'ltr' },
  { code: 'yo', name: 'Yoruba', nativeName: 'Yorùbá', dir: 'ltr' },
  { code: 'ig', name: 'Igbo', nativeName: 'Igbo', dir: 'ltr' },
  { code: 'wo', name: 'Wolof', nativeName: 'Wolof', dir: 'ltr' },
  { code: 'am', name: 'Amharique', nativeName: 'አማርኛ', dir: 'ltr' },
  { code: 'so', name: 'Somali', nativeName: 'Soomaali', dir: 'ltr' },
  { code: 'mg', name: 'Malgache', nativeName: 'Malagasy', dir: 'ltr' },
  { code: 'rw', name: 'Kinyarwanda', nativeName: 'Kinyarwanda', dir: 'ltr' },
  { code: 'ln', name: 'Lingala', nativeName: 'Lingála', dir: 'ltr' },
  { code: 'zu', name: 'Zoulou', nativeName: 'isiZulu', dir: 'ltr' },
  { code: 'af', name: 'Afrikaans', nativeName: 'Afrikaans', dir: 'ltr' },
  { code: 'ht', name: 'Créole haïtien', nativeName: 'Kreyòl ayisyen', dir: 'ltr' },
  { code: 'mi', name: 'Maori', nativeName: 'Te Reo Māori', dir: 'ltr' },
  { code: 'sm', name: 'Samoan', nativeName: 'Gagana Samoa', dir: 'ltr' },
  { code: 'to', name: 'Tongien', nativeName: 'Lea fakatonga', dir: 'ltr' },
  { code: 'fj', name: 'Fidjien', nativeName: 'Vosa Vakaviti', dir: 'ltr' },
];

export interface WorldCountry {
  code: string;
  nameFr: string;
  nameEn: string;
  continent: ContinentId;
  dialCode: string;
  lang: string;
  currency: string;
}

// Tuple format for ultra-compact bundle size: [ISO2, nameFr, nameEn, continent, dialCode, lang, currency]
type CountryTuple = [string, string, string, ContinentId, string, string, string];

const RAW_COUNTRIES: CountryTuple[] = [
  // AFRIQUE (58 pays & territoires)
  ['DZ', 'Algérie', 'Algeria', 'africa', '+213', 'ar', 'DZD'],
  ['AO', 'Angola', 'Angola', 'africa', '+244', 'pt', 'AOA'],
  ['BJ', 'Bénin', 'Benin', 'africa', '+229', 'fr', 'XOF'],
  ['BW', 'Botswana', 'Botswana', 'africa', '+267', 'en', 'BWP'],
  ['BF', 'Burkina Faso', 'Burkina Faso', 'africa', '+226', 'fr', 'XOF'],
  ['BI', 'Burundi', 'Burundi', 'africa', '+257', 'fr', 'BIF'],
  ['CM', 'Cameroun', 'Cameroon', 'africa', '+237', 'fr', 'XAF'],
  ['CV', 'Cap-Vert', 'Cabo Verde', 'africa', '+238', 'pt', 'CVE'],
  ['CF', 'Centrafrique', 'Central African Republic', 'africa', '+236', 'fr', 'XAF'],
  ['KM', 'Comores', 'Comoros', 'africa', '+269', 'fr', 'KMF'],
  ['CG', 'Congo', 'Republic of the Congo', 'africa', '+242', 'fr', 'XAF'],
  ['CD', 'Congo (RDC)', 'DR Congo', 'africa', '+243', 'fr', 'CDF'],
  ['CI', 'Côte d’Ivoire', 'Côte d’Ivoire', 'africa', '+225', 'fr', 'XOF'],
  ['DJ', 'Djibouti', 'Djibouti', 'africa', '+253', 'fr', 'DJF'],
  ['EG', 'Égypte', 'Egypt', 'africa', '+20', 'ar', 'EGP'],
  ['GQ', 'Guinée équatoriale', 'Equatorial Guinea', 'africa', '+240', 'es', 'XAF'],
  ['ER', 'Érythrée', 'Eritrea', 'africa', '+291', 'ar', 'ERN'],
  ['SZ', 'Eswatini', 'Eswatini', 'africa', '+268', 'en', 'SZL'],
  ['ET', 'Éthiopie', 'Ethiopia', 'africa', '+251', 'am', 'ETB'],
  ['GA', 'Gabon', 'Gabon', 'africa', '+241', 'fr', 'XAF'],
  ['GM', 'Gambie', 'Gambia', 'africa', '+220', 'en', 'GMD'],
  ['GH', 'Ghana', 'Ghana', 'africa', '+233', 'en', 'GHS'],
  ['GN', 'Guinée', 'Guinea', 'africa', '+224', 'fr', 'GNF'],
  ['GW', 'Guinée-Bissau', 'Guinea-Bissau', 'africa', '+245', 'pt', 'XOF'],
  ['KE', 'Kenya', 'Kenya', 'africa', '+254', 'sw', 'KES'],
  ['LS', 'Lesotho', 'Lesotho', 'africa', '+266', 'en', 'LSL'],
  ['LR', 'Libéria', 'Liberia', 'africa', '+231', 'en', 'LRD'],
  ['LY', 'Libye', 'Libya', 'africa', '+218', 'ar', 'LYD'],
  ['MG', 'Madagascar', 'Madagascar', 'africa', '+261', 'mg', 'MGA'],
  ['MW', 'Malawi', 'Malawi', 'africa', '+265', 'en', 'MWK'],
  ['ML', 'Mali', 'Mali', 'africa', '+223', 'fr', 'XOF'],
  ['MA', 'Maroc', 'Morocco', 'africa', '+212', 'ar', 'MAD'],
  ['MR', 'Mauritanie', 'Mauritania', 'africa', '+222', 'ar', 'MRU'],
  ['MU', 'Maurice', 'Mauritius', 'africa', '+230', 'fr', 'MUR'],
  ['YT', 'Mayotte', 'Mayotte', 'africa', '+262', 'fr', 'EUR'],
  ['MZ', 'Mozambique', 'Mozambique', 'africa', '+258', 'pt', 'MZN'],
  ['NA', 'Namibie', 'Namibia', 'africa', '+264', 'en', 'NAD'],
  ['NE', 'Niger', 'Niger', 'africa', '+227', 'fr', 'XOF'],
  ['NG', 'Nigeria', 'Nigeria', 'africa', '+234', 'en', 'NGN'],
  ['RE', 'La Réunion', 'Réunion', 'africa', '+262', 'fr', 'EUR'],
  ['RW', 'Rwanda', 'Rwanda', 'africa', '+250', 'rw', 'RWF'],
  ['SH', 'Sainte-Hélène', 'Saint Helena', 'africa', '+290', 'en', 'GBP'],
  ['ST', 'São Tomé-et-Príncipe', 'São Tomé and Príncipe', 'africa', '+239', 'pt', 'STN'],
  ['SN', 'Sénégal', 'Senegal', 'africa', '+221', 'fr', 'XOF'],
  ['SC', 'Seychelles', 'Seychelles', 'africa', '+248', 'fr', 'SCR'],
  ['SL', 'Sierra Leone', 'Sierra Leone', 'africa', '+232', 'en', 'SLE'],
  ['SO', 'Somalie', 'Somalia', 'africa', '+252', 'so', 'SOS'],
  ['ZA', 'Afrique du Sud', 'South Africa', 'africa', '+27', 'en', 'ZAR'],
  ['SS', 'Soudan du Sud', 'South Sudan', 'africa', '+211', 'en', 'SSP'],
  ['SD', 'Soudan', 'Sudan', 'africa', '+249', 'ar', 'SDG'],
  ['TZ', 'Tanzanie', 'Tanzania', 'africa', '+255', 'sw', 'TZS'],
  ['TD', 'Tchad', 'Chad', 'africa', '+235', 'fr', 'XAF'],
  ['TG', 'Togo', 'Togo', 'africa', '+228', 'fr', 'XOF'],
  ['TN', 'Tunisie', 'Tunisia', 'africa', '+216', 'ar', 'TND'],
  ['UG', 'Ouganda', 'Uganda', 'africa', '+256', 'en', 'UGX'],
  ['EH', 'Sahara occidental', 'Western Sahara', 'africa', '+212', 'ar', 'MAD'],
  ['ZM', 'Zambie', 'Zambia', 'africa', '+260', 'en', 'ZMW'],
  ['ZW', 'Zimbabwe', 'Zimbabwe', 'africa', '+263', 'en', 'ZWL'],

  // EUROPE (50 pays & territoires)
  ['AL', 'Albanie', 'Albania', 'europe', '+355', 'sq', 'ALL'],
  ['DE', 'Allemagne', 'Germany', 'europe', '+49', 'de', 'EUR'],
  ['AD', 'Andorre', 'Andorra', 'europe', '+376', 'ca', 'EUR'],
  ['AT', 'Autriche', 'Austria', 'europe', '+43', 'de', 'EUR'],
  ['BE', 'Belgique', 'Belgium', 'europe', '+32', 'fr', 'EUR'],
  ['BY', 'Biélorussie', 'Belarus', 'europe', '+375', 'be', 'BYN'],
  ['BA', 'Bosnie-Herzégovine', 'Bosnia and Herzegovina', 'europe', '+387', 'bs', 'BAM'],
  ['BG', 'Bulgarie', 'Bulgaria', 'europe', '+359', 'bg', 'BGN'],
  ['CY', 'Chypre', 'Cyprus', 'europe', '+357', 'el', 'EUR'],
  ['HR', 'Croatie', 'Croatia', 'europe', '+385', 'hr', 'EUR'],
  ['DK', 'Danemark', 'Denmark', 'europe', '+45', 'da', 'DKK'],
  ['ES', 'Espagne', 'Spain', 'europe', '+34', 'es', 'EUR'],
  ['EE', 'Estonie', 'Estonia', 'europe', '+372', 'et', 'EUR'],
  ['FI', 'Finlande', 'Finland', 'europe', '+358', 'fi', 'EUR'],
  ['FR', 'France', 'France', 'europe', '+33', 'fr', 'EUR'],
  ['GI', 'Gibraltar', 'Gibraltar', 'europe', '+350', 'en', 'GBP'],
  ['GR', 'Grèce', 'Greece', 'europe', '+30', 'el', 'EUR'],
  ['GG', 'Guernesey', 'Guernsey', 'europe', '+44', 'en', 'GBP'],
  ['HU', 'Hongrie', 'Hungary', 'europe', '+36', 'hu', 'HUF'],
  ['IE', 'Irlande', 'Ireland', 'europe', '+353', 'en', 'EUR'],
  ['IS', 'Islande', 'Iceland', 'europe', '+354', 'is', 'ISK'],
  ['IT', 'Italie', 'Italy', 'europe', '+39', 'it', 'EUR'],
  ['JE', 'Jersey', 'Jersey', 'europe', '+44', 'en', 'GBP'],
  ['XK', 'Kosovo', 'Kosovo', 'europe', '+383', 'sq', 'EUR'],
  ['LV', 'Lettonie', 'Latvia', 'europe', '+371', 'lv', 'EUR'],
  ['LI', 'Liechtenstein', 'Liechtenstein', 'europe', '+423', 'de', 'CHF'],
  ['LT', 'Lituanie', 'Lithuania', 'europe', '+370', 'lt', 'EUR'],
  ['LU', 'Luxembourg', 'Luxembourg', 'europe', '+352', 'fr', 'EUR'],
  ['MK', 'Macédoine du Nord', 'North Macedonia', 'europe', '+389', 'mk', 'MKD'],
  ['MT', 'Malte', 'Malta', 'europe', '+356', 'mt', 'EUR'],
  ['IM', 'Île de Man', 'Isle of Man', 'europe', '+44', 'en', 'GBP'],
  ['MD', 'Moldavie', 'Moldova', 'europe', '+373', 'ro', 'MDL'],
  ['MC', 'Monaco', 'Monaco', 'europe', '+377', 'fr', 'EUR'],
  ['ME', 'Monténégro', 'Montenegro', 'europe', '+382', 'sr', 'EUR'],
  ['NO', 'Norvège', 'Norway', 'europe', '+47', 'no', 'NOK'],
  ['NL', 'Pays-Bas', 'Netherlands', 'europe', '+31', 'nl', 'EUR'],
  ['PL', 'Pologne', 'Poland', 'europe', '+48', 'pl', 'PLN'],
  ['PT', 'Portugal', 'Portugal', 'europe', '+351', 'pt', 'EUR'],
  ['CZ', 'Tchéquie', 'Czechia', 'europe', '+420', 'cs', 'CZK'],
  ['RO', 'Roumanie', 'Romania', 'europe', '+40', 'ro', 'RON'],
  ['GB', 'Royaume-Uni', 'United Kingdom', 'europe', '+44', 'en', 'GBP'],
  ['RU', 'Russie', 'Russia', 'europe', '+7', 'ru', 'RUB'],
  ['SM', 'Saint-Marin', 'San Marino', 'europe', '+378', 'it', 'EUR'],
  ['RS', 'Serbie', 'Serbia', 'europe', '+381', 'sr', 'RSD'],
  ['SK', 'Slovaquie', 'Slovakia', 'europe', '+421', 'sk', 'EUR'],
  ['SI', 'Slovénie', 'Slovenia', 'europe', '+386', 'sl', 'EUR'],
  ['SE', 'Suède', 'Sweden', 'europe', '+46', 'sv', 'SEK'],
  ['CH', 'Suisse', 'Switzerland', 'europe', '+41', 'fr', 'CHF'],
  ['UA', 'Ukraine', 'Ukraine', 'europe', '+380', 'uk', 'UAH'],
  ['VA', 'Vatican', 'Vatican City', 'europe', '+39', 'it', 'EUR'],
  ['FO', 'Îles Féroé', 'Faroe Islands', 'europe', '+298', 'da', 'DKK'],

  // AMÉRIQUE DU NORD (5 pays & territoires)
  ['BM', 'Bermudes', 'Bermuda', 'north_america', '+1', 'en', 'BMD'],
  ['CA', 'Canada', 'Canada', 'north_america', '+1', 'fr', 'CAD'],
  ['US', 'États-Unis', 'United States', 'north_america', '+1', 'en', 'USD'],
  ['GL', 'Groenland', 'Greenland', 'north_america', '+299', 'da', 'DKK'],
  ['MX', 'Mexique', 'Mexico', 'north_america', '+52', 'es', 'MXN'],
  ['PM', 'Saint-Pierre-et-Miquelon', 'Saint Pierre and Miquelon', 'north_america', '+508', 'fr', 'EUR'],

  // AMÉRIQUE CENTRALE & CARAÏBES (34 pays & îles)
  ['AI', 'Anguilla', 'Anguilla', 'central_america_caribbean', '+1', 'en', 'XCD'],
  ['AG', 'Antigua-et-Barbuda', 'Antigua and Barbuda', 'central_america_caribbean', '+1', 'en', 'XCD'],
  ['AW', 'Aruba', 'Aruba', 'central_america_caribbean', '+297', 'nl', 'AWG'],
  ['BS', 'Bahamas', 'Bahamas', 'central_america_caribbean', '+1', 'en', 'BSD'],
  ['BB', 'Barbade', 'Barbados', 'central_america_caribbean', '+1', 'en', 'BBD'],
  ['BZ', 'Belize', 'Belize', 'central_america_caribbean', '+501', 'en', 'BZD'],
  ['KY', 'Îles Caïmans', 'Cayman Islands', 'central_america_caribbean', '+1', 'en', 'KYD'],
  ['CR', 'Costa Rica', 'Costa Rica', 'central_america_caribbean', '+506', 'es', 'CRC'],
  ['CU', 'Cuba', 'Cuba', 'central_america_caribbean', '+53', 'es', 'CUP'],
  ['CW', 'Curaçao', 'Curaçao', 'central_america_caribbean', '+599', 'nl', 'ANG'],
  ['DM', 'Dominique', 'Dominica', 'central_america_caribbean', '+1', 'en', 'XCD'],
  ['SV', 'Salvador', 'El Salvador', 'central_america_caribbean', '+503', 'es', 'USD'],
  ['GD', 'Grenade', 'Grenada', 'central_america_caribbean', '+1', 'en', 'XCD'],
  ['GP', 'Guadeloupe', 'Guadeloupe', 'central_america_caribbean', '+590', 'fr', 'EUR'],
  ['GT', 'Guatemala', 'Guatemala', 'central_america_caribbean', '+502', 'es', 'GTQ'],
  ['HT', 'Haïti', 'Haiti', 'central_america_caribbean', '+509', 'ht', 'HTG'],
  ['HN', 'Honduras', 'Honduras', 'central_america_caribbean', '+504', 'es', 'HNL'],
  ['JM', 'Jamaïque', 'Jamaica', 'central_america_caribbean', '+1', 'en', 'JMD'],
  ['MQ', 'Martinique', 'Martinique', 'central_america_caribbean', '+596', 'fr', 'EUR'],
  ['MS', 'Montserrat', 'Montserrat', 'central_america_caribbean', '+1', 'en', 'XCD'],
  ['NI', 'Nicaragua', 'Nicaragua', 'central_america_caribbean', '+505', 'es', 'NIO'],
  ['PA', 'Panama', 'Panama', 'central_america_caribbean', '+507', 'es', 'PAB'],
  ['PR', 'Porto Rico', 'Puerto Rico', 'central_america_caribbean', '+1', 'es', 'USD'],
  ['DO', 'République dominicaine', 'Dominican Republic', 'central_america_caribbean', '+1', 'es', 'DOP'],
  ['BL', 'Saint-Barthélemy', 'Saint Barthélemy', 'central_america_caribbean', '+590', 'fr', 'EUR'],
  ['KN', 'Saint-Christophe-et-Niévès', 'Saint Kitts and Nevis', 'central_america_caribbean', '+1', 'en', 'XCD'],
  ['LC', 'Sainte-Lucie', 'Saint Lucia', 'central_america_caribbean', '+1', 'en', 'XCD'],
  ['MF', 'Saint-Martin (FR)', 'Saint Martin', 'central_america_caribbean', '+590', 'fr', 'EUR'],
  ['SX', 'Sint Maarten (NL)', 'Sint Maarten', 'central_america_caribbean', '+1', 'nl', 'ANG'],
  ['VC', 'Saint-Vincent-et-les-Grenadines', 'Saint Vincent and the Grenadines', 'central_america_caribbean', '+1', 'en', 'XCD'],
  ['TT', 'Trinité-et-Tobago', 'Trinidad and Tobago', 'central_america_caribbean', '+1', 'en', 'TTD'],
  ['TC', 'Îles Turques-et-Caïques', 'Turks and Caicos Islands', 'central_america_caribbean', '+1', 'en', 'USD'],
  ['VG', 'Îles Vierges britanniques', 'British Virgin Islands', 'central_america_caribbean', '+1', 'en', 'USD'],
  ['VI', 'Îles Vierges américaines', 'U.S. Virgin Islands', 'central_america_caribbean', '+1', 'en', 'USD'],

  // AMÉRIQUE DU SUD (14 pays & territoires)
  ['AR', 'Argentine', 'Argentina', 'south_america', '+54', 'es', 'ARS'],
  ['BO', 'Bolivie', 'Bolivia', 'south_america', '+591', 'es', 'BOB'],
  ['BR', 'Brésil', 'Brazil', 'south_america', '+55', 'pt', 'BRL'],
  ['CL', 'Chili', 'Chile', 'south_america', '+56', 'es', 'CLP'],
  ['CO', 'Colombie', 'Colombia', 'south_america', '+57', 'es', 'COP'],
  ['EC', 'Équateur', 'Ecuador', 'south_america', '+593', 'es', 'USD'],
  ['GY', 'Guyana', 'Guyana', 'south_america', '+592', 'en', 'GYD'],
  ['GF', 'Guyane française', 'French Guiana', 'south_america', '+594', 'fr', 'EUR'],
  ['FK', 'Îles Malouines', 'Falkland Islands', 'south_america', '+500', 'en', 'GBP'],
  ['PY', 'Paraguay', 'Paraguay', 'south_america', '+595', 'es', 'PYG'],
  ['PE', 'Pérou', 'Peru', 'south_america', '+51', 'es', 'PEN'],
  ['SR', 'Suriname', 'Suriname', 'south_america', '+597', 'nl', 'SRD'],
  ['UY', 'Uruguay', 'Uruguay', 'south_america', '+598', 'es', 'UYU'],
  ['VE', 'Venezuela', 'Venezuela', 'south_america', '+58', 'es', 'VES'],

  // ASIE & MOYEN-ORIENT (50 pays & territoires)
  ['AF', 'Afghanistan', 'Afghanistan', 'asia_middle_east', '+93', 'ps', 'AFN'],
  ['SA', 'Arabie saoudite', 'Saudi Arabia', 'asia_middle_east', '+966', 'ar', 'SAR'],
  ['AM', 'Arménie', 'Armenia', 'asia_middle_east', '+374', 'hy', 'AMD'],
  ['AZ', 'Azerbaïdjan', 'Azerbaijan', 'asia_middle_east', '+994', 'az', 'AZN'],
  ['BH', 'Bahreïn', 'Bahrain', 'asia_middle_east', '+973', 'ar', 'BHD'],
  ['BD', 'Bangladesh', 'Bangladesh', 'asia_middle_east', '+880', 'bn', 'BDT'],
  ['BT', 'Bhoutan', 'Bhutan', 'asia_middle_east', '+975', 'dz', 'BTN'],
  ['MM', 'Birmanie (Myanmar)', 'Myanmar', 'asia_middle_east', '+95', 'my', 'MMK'],
  ['BN', 'Brunei', 'Brunei', 'asia_middle_east', '+673', 'ms', 'BND'],
  ['KH', 'Cambodge', 'Cambodia', 'asia_middle_east', '+855', 'km', 'KHR'],
  ['CN', 'Chine', 'China', 'asia_middle_east', '+86', 'zh', 'CNY'],
  ['KR', 'Corée du Sud', 'South Korea', 'asia_middle_east', '+82', 'ko', 'KRW'],
  ['KP', 'Corée du Nord', 'North Korea', 'asia_middle_east', '+850', 'ko', 'USD'],
  ['AE', 'Émirats arabes unis', 'United Arab Emirates', 'asia_middle_east', '+971', 'ar', 'AED'],
  ['GE', 'Géorgie', 'Georgia', 'asia_middle_east', '+995', 'ka', 'GEL'],
  ['HK', 'Hong Kong', 'Hong Kong', 'asia_middle_east', '+852', 'zh', 'HKD'],
  ['IN', 'Inde', 'India', 'asia_middle_east', '+91', 'hi', 'INR'],
  ['ID', 'Indonésie', 'Indonesia', 'asia_middle_east', '+62', 'id', 'IDR'],
  ['IQ', 'Irak', 'Iraq', 'asia_middle_east', '+964', 'ar', 'IQD'],
  ['IR', 'Iran', 'Iran', 'asia_middle_east', '+98', 'fa', 'IRR'],
  ['IL', 'Israël', 'Israel', 'asia_middle_east', '+972', 'he', 'ILS'],
  ['JP', 'Japon', 'Japan', 'asia_middle_east', '+81', 'ja', 'JPY'],
  ['JO', 'Jordanie', 'Jordan', 'asia_middle_east', '+962', 'ar', 'JOD'],
  ['KZ', 'Kazakhstan', 'Kazakhstan', 'asia_middle_east', '+7', 'kk', 'KZT'],
  ['KG', 'Kirghizistan', 'Kyrgyzstan', 'asia_middle_east', '+996', 'ky', 'KGS'],
  ['KW', 'Koweït', 'Kuwait', 'asia_middle_east', '+965', 'ar', 'KWD'],
  ['LA', 'Laos', 'Laos', 'asia_middle_east', '+856', 'lo', 'LAK'],
  ['LB', 'Liban', 'Lebanon', 'asia_middle_east', '+961', 'ar', 'LBP'],
  ['MO', 'Macao', 'Macao', 'asia_middle_east', '+853', 'zh', 'MOP'],
  ['MY', 'Malaisie', 'Malaysia', 'asia_middle_east', '+60', 'ms', 'MYR'],
  ['MV', 'Maldives', 'Maldives', 'asia_middle_east', '+960', 'dv', 'MVR'],
  ['MN', 'Mongolie', 'Mongolia', 'asia_middle_east', '+976', 'mn', 'MNT'],
  ['NP', 'Népal', 'Nepal', 'asia_middle_east', '+977', 'ne', 'NPR'],
  ['OM', 'Oman', 'Oman', 'asia_middle_east', '+968', 'ar', 'OMR'],
  ['UZ', 'Ouzbékistan', 'Uzbekistan', 'asia_middle_east', '+998', 'uz', 'UZS'],
  ['PK', 'Pakistan', 'Pakistan', 'asia_middle_east', '+92', 'ur', 'PKR'],
  ['PS', 'Palestine', 'Palestine', 'asia_middle_east', '+970', 'ar', 'ILS'],
  ['PH', 'Philippines', 'Philippines', 'asia_middle_east', '+63', 'tl', 'PHP'],
  ['QA', 'Qatar', 'Qatar', 'asia_middle_east', '+974', 'ar', 'QAR'],
  ['SG', 'Singapour', 'Singapore', 'asia_middle_east', '+65', 'en', 'SGD'],
  ['LK', 'Sri Lanka', 'Sri Lanka', 'asia_middle_east', '+94', 'si', 'LKR'],
  ['SY', 'Syrie', 'Syria', 'asia_middle_east', '+963', 'ar', 'SYP'],
  ['TJ', 'Tadjikistan', 'Tajikistan', 'asia_middle_east', '+992', 'tg', 'TJS'],
  ['TW', 'Taïwan', 'Taiwan', 'asia_middle_east', '+886', 'zh', 'TWD'],
  ['TH', 'Thaïlande', 'Thailand', 'asia_middle_east', '+66', 'th', 'THB'],
  ['TL', 'Timor oriental', 'Timor-Leste', 'asia_middle_east', '+670', 'pt', 'USD'],
  ['TM', 'Turkménistan', 'Turkmenistan', 'asia_middle_east', '+993', 'tk', 'TMT'],
  ['TR', 'Turquie', 'Turkey', 'asia_middle_east', '+90', 'tr', 'TRY'],
  ['VN', 'Viêt Nam', 'Vietnam', 'asia_middle_east', '+84', 'vi', 'VND'],
  ['YE', 'Yémen', 'Yemen', 'asia_middle_east', '+967', 'ar', 'YER'],

  // OCÉANIE & ÎLES DU PACIFIQUE (24 pays & territoires)
  ['AU', 'Australie', 'Australia', 'oceania', '+61', 'en', 'AUD'],
  ['CK', 'Îles Cook', 'Cook Islands', 'oceania', '+682', 'en', 'NZD'],
  ['FJ', 'Fidji', 'Fiji', 'oceania', '+679', 'fj', 'FJD'],
  ['GU', 'Guam', 'Guam', 'oceania', '+1', 'en', 'USD'],
  ['KI', 'Kiribati', 'Kiribati', 'oceania', '+686', 'en', 'AUD'],
  ['MP', 'Îles Mariannes du Nord', 'Northern Mariana Islands', 'oceania', '+1', 'en', 'USD'],
  ['MH', 'Îles Marshall', 'Marshall Islands', 'oceania', '+692', 'en', 'USD'],
  ['FM', 'Micronésie', 'Micronesia', 'oceania', '+691', 'en', 'USD'],
  ['NR', 'Nauru', 'Nauru', 'oceania', '+674', 'en', 'AUD'],
  ['NU', 'Niue', 'Niue', 'oceania', '+683', 'en', 'NZD'],
  ['NF', 'Île Norfolk', 'Norfolk Island', 'oceania', '+672', 'en', 'AUD'],
  ['NC', 'Nouvelle-Calédonie', 'New Caledonia', 'oceania', '+687', 'fr', 'XPF'],
  ['NZ', 'Nouvelle-Zélande', 'New Zealand', 'oceania', '+64', 'en', 'NZD'],
  ['PW', 'Palaos', 'Palau', 'oceania', '+680', 'en', 'USD'],
  ['PG', 'Papouasie-Nouvelle-Guinée', 'Papua New Guinea', 'oceania', '+675', 'en', 'PGK'],
  ['PF', 'Polynésie française', 'French Polynesia', 'oceania', '+689', 'fr', 'XPF'],
  ['SB', 'Îles Salomon', 'Solomon Islands', 'oceania', '+677', 'en', 'SBD'],
  ['WS', 'Samoa', 'Samoa', 'oceania', '+685', 'sm', 'WST'],
  ['AS', 'Samoa américaines', 'American Samoa', 'oceania', '+1', 'en', 'USD'],
  ['TK', 'Tokelau', 'Tokelau', 'oceania', '+690', 'en', 'NZD'],
  ['TO', 'Tonga', 'Tonga', 'oceania', '+676', 'to', 'TOP'],
  ['TV', 'Tuvalu', 'Tuvalu', 'oceania', '+688', 'en', 'AUD'],
  ['VU', 'Vanuatu', 'Vanuatu', 'oceania', '+678', 'fr', 'VUV'],
  ['WF', 'Wallis-et-Futuna', 'Wallis and Futuna', 'oceania', '+681', 'fr', 'XPF'],
];

export const WORLD_COUNTRIES: WorldCountry[] = RAW_COUNTRIES.map(
  ([code, nameFr, nameEn, continent, dialCode, lang, currency]) => ({
    code,
    nameFr,
    nameEn,
    continent,
    dialCode,
    lang,
    currency,
  })
);

const COUNTRY_MAP = new Map<string, WorldCountry>(WORLD_COUNTRIES.map((c) => [c.code.toUpperCase(), c]));
const CURRENCY_MAP = new Map<string, WorldCurrency>(WORLD_CURRENCIES.map((c) => [c.code.toUpperCase(), c]));
const LANGUAGE_MAP = new Map<string, WorldLanguage>(WORLD_LANGUAGES.map((l) => [l.code.toLowerCase(), l]));

export function getCountryByCode(code?: string): WorldCountry | undefined {
  if (!code) return undefined;
  return COUNTRY_MAP.get(code.trim().toUpperCase());
}

export function getCurrencyByCode(code?: string): WorldCurrency {
  if (code) {
    const found = CURRENCY_MAP.get(code.trim().toUpperCase());
    if (found) return found;
  }
  return CURRENCY_MAP.get('EUR')!;
}

export function getLanguageByCode(code?: string): WorldLanguage {
  if (code) {
    const clean = code.trim().toLowerCase().split(/[-_]/)[0];
    const found = LANGUAGE_MAP.get(clean);
    if (found) return found;
  }
  return LANGUAGE_MAP.get('fr')!;
}

export function getCountriesGroupedByContinent(lang: 'fr' | 'en' = 'fr'): Array<{
  continent: ContinentMeta;
  countries: WorldCountry[];
}> {
  return CONTINENTS.map((continent) => ({
    continent,
    countries: WORLD_COUNTRIES.filter((c) => c.continent === continent.id).sort((a, b) =>
      lang === 'en' ? a.nameEn.localeCompare(b.nameEn) : a.nameFr.localeCompare(b.nameFr)
    ),
  }));
}

export function convertFromEur(amountEur: number, currencyCode: string, customRates?: Record<string, number>): number {
  const code = currencyCode.toUpperCase();
  const rate = customRates?.[code] ?? getCurrencyByCode(code).rateFromEur;
  return amountEur * rate;
}

export function formatMoneyFromEur(
  amountEur: number,
  currencyCode: string,
  localeCode = 'fr',
  customRates?: Record<string, number>
): string {
  const cur = getCurrencyByCode(currencyCode);
  const converted = convertFromEur(amountEur, cur.code, customRates);
  const zeroDecimals = ['XOF', 'XAF', 'XPF', 'JPY', 'KRW', 'VND', 'IDR', 'CLP', 'PYG', 'GNF', 'UGX', 'TZS', 'RWF', 'BIF', 'NGN', 'CDF', 'MGA', 'IRR', 'IQD', 'LBP', 'LAK', 'KHR', 'MMK', 'UZS'].includes(cur.code);
  const rounded = zeroDecimals ? Math.round(converted) : Number(converted.toFixed(2));
  if (cur.code === 'XOF' || cur.code === 'XAF') {
    return `${new Intl.NumberFormat(localeCode).format(rounded)} FCFA`;
  }
  if (cur.code === 'XPF') {
    return `${new Intl.NumberFormat(localeCode).format(rounded)} CFP`;
  }
  if (cur.code === 'USDT') {
    return `${new Intl.NumberFormat(localeCode, { maximumFractionDigits: 2 }).format(rounded)} USDT`;
  }
  try {
    return new Intl.NumberFormat(localeCode, {
      style: 'currency',
      currency: cur.code,
      maximumFractionDigits: zeroDecimals ? 0 : 2,
      minimumFractionDigits: 0,
    }).format(rounded);
  } catch {
    return `${new Intl.NumberFormat(localeCode).format(rounded)} ${cur.symbol}`;
  }
}

export function convertCurrency(
  amount: number,
  fromCurrencyCode: string,
  toCurrencyCode: string,
  customRates?: Record<string, number>
): number {
  const fromCode = getCurrencyByCode(fromCurrencyCode).code;
  const toCode = getCurrencyByCode(toCurrencyCode).code;
  if (fromCode === toCode) return amount;
  const fromRate = customRates?.[fromCode] ?? getCurrencyByCode(fromCode).rateFromEur;
  const toRate = customRates?.[toCode] ?? getCurrencyByCode(toCode).rateFromEur;
  if (!fromRate || !Number.isFinite(fromRate)) return amount;
  return (amount / fromRate) * toRate;
}

export function formatMoneyConverted(
  amount: number,
  fromCurrencyCode: string,
  toCurrencyCode: string,
  localeCode = 'fr',
  customRates?: Record<string, number>
): string {
  const fromCode = getCurrencyByCode(fromCurrencyCode).code;
  const fromRate = customRates?.[fromCode] ?? getCurrencyByCode(fromCode).rateFromEur;
  const amountEur = fromRate && Number.isFinite(fromRate) ? amount / fromRate : amount;
  return formatMoneyFromEur(amountEur, toCurrencyCode, localeCode, customRates);
}

export function guessCountryFromTimezone(tz?: string): string {
  if (!tz) return '';
  const map: Record<string, string> = {
    'Africa/Porto-Novo': 'BJ',
    'Africa/Cotonou': 'BJ',
    'Africa/Abidjan': 'CI',
    'Africa/Dakar': 'SN',
    'Africa/Lome': 'TG',
    'Africa/Ouagadougou': 'BF',
    'Africa/Bamako': 'ML',
    'Africa/Niamey': 'NE',
    'Africa/Douala': 'CM',
    'Africa/Libreville': 'GA',
    'Africa/Brazzaville': 'CG',
    'Africa/Kinshasa': 'CD',
    'Africa/Casablanca': 'MA',
    'Africa/Algiers': 'DZ',
    'Africa/Tunis': 'TN',
    'Africa/Cairo': 'EG',
    'Africa/Lagos': 'NG',
    'Africa/Accra': 'GH',
    'Africa/Nairobi': 'KE',
    'Africa/Johannesburg': 'ZA',
    'Africa/Addis_Ababa': 'ET',
    'Africa/Kigali': 'RW',
    'Indian/Antananarivo': 'MG',
    'Indian/Mauritius': 'MU',
    'Indian/Reunion': 'RE',
    'Europe/Paris': 'FR',
    'Europe/Brussels': 'BE',
    'Europe/Zurich': 'CH',
    'Europe/Luxembourg': 'LU',
    'Europe/London': 'GB',
    'Europe/Madrid': 'ES',
    'Europe/Lisbon': 'PT',
    'Europe/Berlin': 'DE',
    'Europe/Rome': 'IT',
    'Europe/Amsterdam': 'NL',
    'Europe/Warsaw': 'PL',
    'Europe/Moscow': 'RU',
    'Europe/Istanbul': 'TR',
    'Europe/Athens': 'GR',
    'Europe/Stockholm': 'SE',
    'Europe/Oslo': 'NO',
    'Europe/Copenhagen': 'DK',
    'Europe/Helsinki': 'FI',
    'Europe/Prague': 'CZ',
    'Europe/Budapest': 'HU',
    'Europe/Bucharest': 'RO',
    'Europe/Kyiv': 'UA',
    'America/New_York': 'US',
    'America/Chicago': 'US',
    'America/Denver': 'US',
    'America/Los_Angeles': 'US',
    'America/Toronto': 'CA',
    'America/Montreal': 'CA',
    'America/Vancouver': 'CA',
    'America/Mexico_City': 'MX',
    'America/Sao_Paulo': 'BR',
    'America/Argentina/Buenos_Aires': 'AR',
    'America/Bogota': 'CO',
    'America/Lima': 'PE',
    'America/Santiago': 'CL',
    'America/Guadeloupe': 'GP',
    'America/Martinique': 'MQ',
    'America/Port-au-Prince': 'HT',
    'America/Cayenne': 'GF',
    'Asia/Dubai': 'AE',
    'Asia/Riyadh': 'SA',
    'Asia/Qatar': 'QA',
    'Asia/Kuwait': 'KW',
    'Asia/Jerusalem': 'IL',
    'Asia/Tehran': 'IR',
    'Asia/Karachi': 'PK',
    'Asia/Kolkata': 'IN',
    'Asia/Dhaka': 'BD',
    'Asia/Bangkok': 'TH',
    'Asia/Ho_Chi_Minh': 'VN',
    'Asia/Jakarta': 'ID',
    'Asia/Kuala_Lumpur': 'MY',
    'Asia/Singapore': 'SG',
    'Asia/Manila': 'PH',
    'Asia/Hong_Kong': 'HK',
    'Asia/Shanghai': 'CN',
    'Asia/Taipei': 'TW',
    'Asia/Seoul': 'KR',
    'Asia/Tokyo': 'JP',
    'Australia/Sydney': 'AU',
    'Australia/Melbourne': 'AU',
    'Australia/Perth': 'AU',
    'Pacific/Auckland': 'NZ',
    'Pacific/Fiji': 'FJ',
    'Pacific/Noumea': 'NC',
    'Pacific/Tahiti': 'PF',
  };
  return map[tz] || '';
}

export function resolveCountryFromTimezone(tz?: string, langHint?: string): string {
  if (!tz) return '';
  const cleanTz = tz.trim();
  const cleanLang = (langHint || '').trim().toLowerCase().split(/[-_]/)[0];
  // Many Windows/Android devices in Benin / Togo / Niger default to Africa/Lagos (WAT UTC+1)
  if (cleanTz === 'Africa/Lagos' && cleanLang === 'fr') {
    return 'BJ';
  }
  return guessCountryFromTimezone(cleanTz);
}
