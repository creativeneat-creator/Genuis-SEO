import React, { useMemo, useState } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry } from 'geojson';
import worldAtlas from 'world-atlas/countries-50m.json';
import { Globe, MapPin, Minus, Plus, RotateCcw, Search } from 'lucide-react';
import type { Lang, SiteRecord, TrackingEventBuffer } from '../../../../shared/types';

interface GeoWorldMapProps {
  lang: Lang;
  period: string;
  site?: SiteRecord;
  eventsBuffer?: TrackingEventBuffer[];
}

type CountryProps = { name?: string };

const MAP_WIDTH = 960;
const MAP_HEIGHT = 500;

const ISO_NUMERIC_TO_ALPHA2: Record<string, string> = {
  '004': 'AF', '008': 'AL', '012': 'DZ', '020': 'AD', '024': 'AO', '028': 'AG', '031': 'AZ',
  '032': 'AR', '036': 'AU', '040': 'AT', '044': 'BS', '048': 'BH', '050': 'BD', '051': 'AM',
  '056': 'BE', '060': 'BM', '064': 'BT', '068': 'BO', '070': 'BA', '072': 'BW', '076': 'BR',
  '084': 'BZ', '090': 'SB', '096': 'BN', '100': 'BG', '104': 'MM', '108': 'BI', '112': 'BY',
  '116': 'KH', '120': 'CM', '124': 'CA', '132': 'CV', '140': 'CF', '144': 'LK', '148': 'TD',
  '152': 'CL', '156': 'CN', '158': 'TW', '170': 'CO', '174': 'KM', '178': 'CG', '180': 'CD',
  '188': 'CR', '191': 'HR', '192': 'CU', '196': 'CY', '203': 'CZ', '204': 'BJ', '208': 'DK',
  '214': 'DO', '218': 'EC', '222': 'SV', '226': 'GQ', '231': 'ET', '232': 'ER', '233': 'EE',
  '242': 'FJ', '246': 'FI', '250': 'FR', '262': 'DJ', '266': 'GA', '268': 'GE', '270': 'GM',
  '275': 'PS', '276': 'DE', '288': 'GH', '300': 'GR', '304': 'GL', '320': 'GT', '324': 'GN',
  '328': 'GY', '332': 'HT', '340': 'HN', '344': 'HK', '348': 'HU', '352': 'IS', '356': 'IN',
  '360': 'ID', '364': 'IR', '368': 'IQ', '372': 'IE', '376': 'IL', '380': 'IT', '384': 'CI',
  '388': 'JM', '392': 'JP', '398': 'KZ', '400': 'JO', '404': 'KE', '408': 'KP', '410': 'KR',
  '414': 'KW', '417': 'KG', '418': 'LA', '422': 'LB', '426': 'LS', '428': 'LV', '430': 'LR',
  '434': 'LY', '440': 'LT', '442': 'LU', '450': 'MG', '454': 'MW', '458': 'MY', '462': 'MV',
  '466': 'ML', '470': 'MT', '478': 'MR', '480': 'MU', '484': 'MX', '496': 'MN', '498': 'MD',
  '499': 'ME', '504': 'MA', '508': 'MZ', '512': 'OM', '516': 'NA', '524': 'NP', '528': 'NL',
  '540': 'NC', '548': 'VU', '554': 'NZ', '558': 'NI', '562': 'NE', '566': 'NG', '578': 'NO',
  '586': 'PK', '591': 'PA', '598': 'PG', '600': 'PY', '604': 'PE', '608': 'PH', '616': 'PL',
  '620': 'PT', '624': 'GW', '626': 'TL', '630': 'PR', '634': 'QA', '638': 'RE', '642': 'RO',
  '643': 'RU', '646': 'RW', '682': 'SA', '686': 'SN', '688': 'RS', '694': 'SL', '702': 'SG',
  '703': 'SK', '704': 'VN', '705': 'SI', '706': 'SO', '710': 'ZA', '716': 'ZW', '724': 'ES',
  '728': 'SS', '729': 'SD', '732': 'EH', '740': 'SR', '748': 'SZ', '752': 'SE', '756': 'CH',
  '760': 'SY', '762': 'TJ', '764': 'TH', '768': 'TG', '780': 'TT', '784': 'AE', '788': 'TN',
  '792': 'TR', '795': 'TM', '800': 'UG', '804': 'UA', '807': 'MK', '818': 'EG', '826': 'GB',
  '834': 'TZ', '840': 'US', '854': 'BF', '858': 'UY', '860': 'UZ', '862': 'VE', '887': 'YE',
  '894': 'ZM',
};

const ALPHA2_NAMES: Record<string, string> = {
  AF: 'Afghanistan', AL: 'Albanie', DZ: 'Algérie', AD: 'Andorre', AO: 'Angola', AR: 'Argentine',
  AM: 'Arménie', AU: 'Australie', AT: 'Autriche', AZ: 'Azerbaïdjan', BS: 'Bahamas', BH: 'Bahreïn',
  BD: 'Bangladesh', BE: 'Belgique', BJ: 'Bénin', BT: 'Bhoutan', BO: 'Bolivie', BA: 'Bosnie-Herzégovine',
  BW: 'Botswana', BR: 'Brésil', BG: 'Bulgarie', BF: 'Burkina Faso', BI: 'Burundi', KH: 'Cambodge',
  CM: 'Cameroun', CA: 'Canada', CV: 'Cap-Vert', CF: 'Centrafrique', CL: 'Chili', CN: 'Chine',
  CO: 'Colombie', KM: 'Comores', CG: 'Congo', CD: 'RD Congo', KR: 'Corée du Sud', KP: 'Corée du Nord',
  CR: 'Costa Rica', CI: "Côte d'Ivoire", HR: 'Croatie', CU: 'Cuba', CY: 'Chypre', CZ: 'Tchéquie',
  DK: 'Danemark', DJ: 'Djibouti', DO: 'Rép. dominicaine', EC: 'Équateur', EG: 'Égypte',
  AE: 'Émirats arabes unis', ER: 'Érythrée', ES: 'Espagne', EE: 'Estonie', US: 'États-Unis',
  ET: 'Éthiopie', FI: 'Finlande', FJ: 'Fidji', FR: 'France', GA: 'Gabon', GM: 'Gambie',
  GE: 'Géorgie', GH: 'Ghana', GR: 'Grèce', GT: 'Guatemala', GN: 'Guinée', GW: 'Guinée-Bissau',
  GQ: 'Guinée équatoriale', GY: 'Guyana', HT: 'Haïti', HN: 'Honduras', HK: 'Hong Kong',
  HU: 'Hongrie', IN: 'Inde', ID: 'Indonésie', IQ: 'Irak', IR: 'Iran', IE: 'Irlande',
  IS: 'Islande', IL: 'Israël', IT: 'Italie', JM: 'Jamaïque', JP: 'Japon', JO: 'Jordanie',
  KZ: 'Kazakhstan', KE: 'Kenya', KG: 'Kirghizistan', KW: 'Koweït', LA: 'Laos', LV: 'Lettonie',
  LB: 'Liban', LS: 'Lesotho', LR: 'Libéria', LY: 'Libye', LT: 'Lituanie', LU: 'Luxembourg',
  MK: 'Macédoine du Nord', MG: 'Madagascar', MY: 'Malaisie', MW: 'Malawi', MV: 'Maldives',
  ML: 'Mali', MT: 'Malte', MA: 'Maroc', MU: 'Maurice', MR: 'Mauritanie', MX: 'Mexique',
  MD: 'Moldavie', MN: 'Mongolie', ME: 'Monténégro', MZ: 'Mozambique', MM: 'Myanmar',
  NA: 'Namibie', NP: 'Népal', NI: 'Nicaragua', NE: 'Niger', NG: 'Nigeria', NO: 'Norvège',
  NZ: 'Nouvelle-Zélande', OM: 'Oman', UG: 'Ouganda', UZ: 'Ouzbékistan', PK: 'Pakistan',
  PS: 'Palestine', PA: 'Panama', PG: 'Papouasie-N.-Guinée', PY: 'Paraguay', NL: 'Pays-Bas',
  PE: 'Pérou', PH: 'Philippines', PL: 'Pologne', PT: 'Portugal', PR: 'Porto Rico', QA: 'Qatar',
  RE: 'La Réunion', RO: 'Roumanie', GB: 'Royaume-Uni', RU: 'Russie', RW: 'Rwanda',
  SA: 'Arabie saoudite', SN: 'Sénégal', RS: 'Serbie', SL: 'Sierra Leone', SG: 'Singapour',
  SK: 'Slovaquie', SI: 'Slovénie', SO: 'Somalie', SD: 'Soudan', SS: 'Soudan du Sud',
  LK: 'Sri Lanka', SE: 'Suède', CH: 'Suisse', SR: 'Suriname', SY: 'Syrie', TJ: 'Tadjikistan',
  TW: 'Taïwan', TZ: 'Tanzanie', TD: 'Tchad', TH: 'Thaïlande', TL: 'Timor oriental',
  TG: 'Togo', TT: 'Trinité-et-Tobago', TN: 'Tunisie', TM: 'Turkménistan', TR: 'Turquie',
  UA: 'Ukraine', UY: 'Uruguay', VE: 'Venezuela', VN: 'Vietnam', YE: 'Yémen', ZM: 'Zambie',
  ZW: 'Zimbabwe', BY: 'Biélorussie',
};

interface CountryAgg {
  code: string;
  name: string;
  hits: number;
  conversions: number;
  avgDwellSec: number;
  bouncePct: number;
  topPaths: Array<{ path: string; count: number }>;
  devices: Record<string, number>;
}

export const GeoWorldMap: React.FC<GeoWorldMapProps> = ({
  lang,
  period,
  site,
  eventsBuffer = [],
}) => {
  const [zoom, setZoom] = useState(1);
  const [search, setSearch] = useState('');
  const [selectedCode, setSelectedCode] = useState<string>('');
  const fr = lang === 'fr';

  const countries = useMemo(() => {
    const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection<CountryProps> }>;
    const fc = feature(topo, topo.objects.countries) as FeatureCollection<Geometry, CountryProps>;
    const projection = geoNaturalEarth1().fitExtent(
      [[10, 10], [MAP_WIDTH - 10, MAP_HEIGHT - 10]],
      fc
    );
    const pathGen = geoPath(projection);
    return fc.features.map((f, idx) => {
      const numId = String(f.id ?? '').padStart(3, '0');
      const alpha2 = ISO_NUMERIC_TO_ALPHA2[numId] || '';
      return {
        key: `${numId}_${idx}`,
        alpha2,
        name: f.properties?.name || ALPHA2_NAMES[alpha2] || numId,
        d: pathGen(f) || '',
      };
    });
  }, []);

  const statsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        hits: number;
        conversions: number;
        dwellSum: number;
        dwellCount: number;
        bounces: number;
        paths: Map<string, number>;
        devices: Record<string, number>;
      }
    >();
    for (const ev of eventsBuffer) {
      const code = (ev.countryCode || '').trim().toUpperCase();
      if (!code || code.length !== 2) continue;
      const cur = map.get(code) || {
        hits: 0,
        conversions: 0,
        dwellSum: 0,
        dwellCount: 0,
        bounces: 0,
        paths: new Map(),
        devices: {},
      };
      cur.hits += 1;
      if (/conversion|lead|purchase|submit|contact|whatsapp/i.test(ev.eventName || '')) {
        cur.conversions += 1;
      }
      if (typeof ev.durationSec === 'number' && ev.durationSec >= 0) {
        cur.dwellSum += ev.durationSec;
        cur.dwellCount += 1;
        if (ev.durationSec <= 10 && (ev.scrollDepth ?? 0) < 15) cur.bounces += 1;
      }
      const p = ev.path || '/';
      cur.paths.set(p, (cur.paths.get(p) || 0) + 1);
      const dev: string = ev.deviceType || 'unknown';
      const devicesMap = cur.devices as Record<string, number>;
      devicesMap[dev] = (devicesMap[dev] || 0) + 1;
      map.set(code, cur);
    }

    const out = new Map<string, CountryAgg>();
    for (const [code, s] of map.entries()) {
      out.set(code, {
        code,
        name: ALPHA2_NAMES[code] || code,
        hits: s.hits,
        conversions: s.conversions,
        avgDwellSec: s.dwellCount > 0 ? Math.round(s.dwellSum / s.dwellCount) : 0,
        bouncePct: s.hits > 0 ? Math.round((s.bounces / s.hits) * 1000) / 10 : 0,
        topPaths: Array.from(s.paths.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([path, count]) => ({ path, count })),
        devices: s.devices,
      });
    }
    return out;
  }, [eventsBuffer]);

  const rankedCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Array.from(statsMap.values())
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q))
      .sort((a, b) => b.hits - a.hits);
  }, [statsMap, search]);

  const maxHits = useMemo(() => Math.max(1, ...rankedCountries.map((c) => c.hits)), [rankedCountries]);
  const totalGeoHits = useMemo(() => rankedCountries.reduce((s, c) => s + c.hits, 0), [rankedCountries]);
  const selected = (selectedCode && statsMap.get(selectedCode)) || rankedCountries[0] || null;

  const getFill = (alpha2: string) => {
    const s = alpha2 ? statsMap.get(alpha2) : undefined;
    if (!s) return undefined;
    const ratio = s.hits / maxHits;
    if (ratio > 0.65) return '#0D9488';
    if (ratio > 0.3) return '#14B8A6';
    return '#5EEAD4';
  };

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Globe className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>
              {fr
                ? `Audience géographique observée${site ? ` — ${site.siteName}` : ''}`
                : `Observed geographic audience${site ? ` — ${site.siteName}` : ''}`}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {fr
              ? `${period} · ${rankedCountries.length} pays actif(s) · ${totalGeoHits} événement(s) géolocalisé(s) via /t.js.`
              : `${period} · ${rankedCountries.length} active country(ies) · ${totalGeoHits} geolocated hit(s) from /t.js.`}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.35).toFixed(2))))}
            className="min-h-[34px] w-[34px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            aria-label={fr ? 'Zoom arrière' : 'Zoom out'}
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.35).toFixed(2))))}
            className="min-h-[34px] w-[34px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            aria-label={fr ? 'Zoom avant' : 'Zoom in'}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => { setZoom(1); setSelectedCode(''); }}
            className="min-h-[34px] w-[34px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            aria-label={fr ? 'Réinitialiser' : 'Reset'}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Real TopoJSON Map */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 overflow-hidden">
        <div className="overflow-auto">
          <svg
            viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
            className="w-full h-auto block transition-transform duration-300 origin-center"
            style={{ transform: `scale(${zoom})` }}
            role="img"
            aria-label={fr ? 'Carte mondiale du trafic observé' : 'World map of observed traffic'}
          >
            {countries.map((c) => {
              const fill = getFill(c.alpha2);
              const isSelected = Boolean(c.alpha2 && selected?.code === c.alpha2);
              return (
                <path
                  key={c.key}
                  d={c.d}
                  fill={fill || undefined}
                  onClick={() => c.alpha2 && statsMap.has(c.alpha2) && setSelectedCode(c.alpha2)}
                  className={`${
                    fill
                      ? 'cursor-pointer hover:opacity-85'
                      : 'fill-slate-200 dark:fill-slate-800'
                  } ${isSelected ? 'stroke-slate-900 dark:stroke-white stroke-[1.4]' : 'stroke-white dark:stroke-slate-950 stroke-[0.45]'}`}
                >
                  <title>
                    {c.name}
                    {c.alpha2 && statsMap.has(c.alpha2) ? ` : ${statsMap.get(c.alpha2)!.hits} év.` : ''}
                  </title>
                </path>
              );
            })}
          </svg>
        </div>
      </div>

      {rankedCountries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-1.5">
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            {fr ? 'Aucune donnée géographique enregistrée pour ce site.' : 'No geographic data recorded for this site yet.'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {fr
              ? 'Installez le script /t.js pour visualiser vos pays réels sur la carte. Aucun chiffre fictif n’est affiché.'
              : 'Install the /t.js script to map real visitor countries. No synthetic data is shown.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-5 space-y-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={fr ? 'Filtrer un pays…' : 'Filter country…'}
                className="w-full min-h-[36px] pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
              />
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[260px] overflow-y-auto pr-1">
              {rankedCountries.map((c) => {
                const active = selected?.code === c.code;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => setSelectedCode(c.code)}
                    className={`w-full text-left py-2.5 px-2.5 rounded-lg flex items-center justify-between gap-2 text-xs transition-colors ${
                      active ? 'bg-teal-500/10 text-teal-800 dark:text-teal-300' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <MapPin className="w-3.5 h-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                      <span className="font-medium truncate">{c.name}</span>
                      <span className="font-mono text-[10px] text-slate-400">{c.code}</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold shrink-0">{c.hits}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {selected && (
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {selected.name} · <span className="font-mono text-slate-500">{selected.code}</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {totalGeoHits > 0 ? Math.round((selected.hits / totalGeoHits) * 100) : 0}% {fr ? 'du trafic géolocalisé' : 'of geolocated hits'}
                  </p>
                </div>
                <span className="font-mono text-lg font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                  {selected.hits} {fr ? 'év.' : 'hits'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs border-y border-slate-100 dark:border-slate-800 py-3">
                <div>
                  <p className="text-slate-500">{fr ? 'Durée moy.' : 'Avg. dwell'}</p>
                  <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">{selected.avgDwellSec}s</p>
                </div>
                <div>
                  <p className="text-slate-500">{fr ? 'Rebond' : 'Bounce'}</p>
                  <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">{selected.bouncePct}%</p>
                </div>
                <div>
                  <p className="text-slate-500">{fr ? 'Conversions' : 'Conversions'}</p>
                  <p className="font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-400 mt-0.5">{selected.conversions}</p>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <p className="font-medium text-slate-700 dark:text-slate-300">{fr ? 'Pages consultées' : 'Top pages'}</p>
                {selected.topPaths.map((tp) => (
                  <div key={tp.path} className="flex items-center justify-between gap-2 font-mono">
                    <span className="text-slate-600 dark:text-slate-400 truncate">{tp.path}</span>
                    <span className="tabular-nums text-slate-900 dark:text-white shrink-0">{tp.count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
