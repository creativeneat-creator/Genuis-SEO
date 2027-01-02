import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CheckCircle2,
  Copy,
  ExternalLink,
  Inbox,
  Link2,
  Minus,
  Package,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  EXPLORER_ALERT_CATEGORIES,
  EXPLORER_ALERT_CHANNELS,
  EXPLORER_ALERT_FREQUENCIES,
  EXPLORER_CATEGORIES,
  EXPLORER_STOCK_DISPLAY_MODES,
  EXPLORER_STOCK_MOVEMENT_TYPES,
  formatPublicStockDisplay,
  type ExplorerAlert,
  type ExplorerAlertCategory,
  type ExplorerAlertChannel,
  type ExplorerAlertFrequency,
  type ExplorerAlertPreference,
  type ExplorerDemand,
  type ExplorerOwnerInsights,
  type ExplorerProductVariant,
  type ExplorerResource,
  type ExplorerResourceType,
  type ExplorerStockDisplayMode,
  type ExplorerStockMovement,
  type ExplorerStockMovementType,
  type ProfileClaim,
} from '../../../shared/explorerContracts';
import { api } from '../../lib/api';

const STOCK_MOVEMENT_LABELS: Record<ExplorerStockMovementType, { fr: string; en: string }> = {
  in: { fr: 'Entrée de stock', en: 'Stock in' },
  sale: { fr: 'Vente enregistrée', en: 'Recorded sale' },
  out: { fr: 'Sortie de stock', en: 'Stock out' },
  loss: { fr: 'Perte / endommagé', en: 'Loss / damaged' },
  return: { fr: 'Retour client', en: 'Customer return' },
  correction: { fr: 'Correction d’inventaire', en: 'Inventory correction' },
  restock: { fr: 'Réapprovisionnement', en: 'Restock' },
  adjustment: { fr: 'Ajustement exceptionnel', en: 'Adjustment' },
  reversal: { fr: 'Écriture inverse', en: 'Reversal' },
};

const STOCK_DISPLAY_LABELS: Record<ExplorerStockDisplayMode, { fr: string; en: string }> = {
  exact: { fr: 'Quantité exacte', en: 'Exact quantity' },
  range: { fr: 'Tranche (< 10, 10–49, 50+)', en: 'Range (< 10, 10–49, 50+)' },
  status_only: { fr: 'Statut uniquement (Disponible / Faible / Rupture)', en: 'Status only' },
  hidden: { fr: 'Quantité masquée', en: 'Hidden' },
};

const ALERT_CATEGORY_LABELS: Record<ExplorerAlertCategory, { fr: string; en: string }> = {
  products: { fr: 'Mes produits', en: 'My products' },
  stocks: { fr: 'Mes stocks', en: 'My stock' },
  profiles: { fr: 'Mes fiches', en: 'My profiles' },
  claims: { fr: 'Mes revendications', en: 'My claims' },
  demands: { fr: 'Mes demandes', en: 'My demands' },
  contacts: { fr: 'Mes contacts', en: 'My contacts' },
  favorites: { fr: 'Mes favoris', en: 'Favorites' },
  saved_searches: { fr: 'Recherches suivies', en: 'Saved searches' },
  opportunities: { fr: 'Mes opportunités', en: 'Opportunities' },
  analytics: { fr: 'Mes statistiques', en: 'Analytics' },
  followed_resources: { fr: 'Ressources suivies', en: 'Followed resources' },
};

const ALERT_CHANNEL_LABELS: Record<ExplorerAlertChannel, { fr: string; en: string }> = {
  in_app: { fr: 'Dans l’application', en: 'In-app' },
  email: { fr: 'E-mail', en: 'Email' },
  whatsapp: { fr: 'WhatsApp (si autorisé)', en: 'WhatsApp (opt-in)' },
  sms: { fr: 'SMS (si autorisé)', en: 'SMS (opt-in)' },
};

// =========================================================================
// 1. PRODUCT HUB (Création de produit sans boutique + mode simplifié / pro)
// =========================================================================
export const ProductHubPanel: React.FC<{
  isFr: boolean;
  products: ExplorerResource[];
  onCreated: () => Promise<void>;
  onOpenStock: (explorerId: string) => void;
  onOpenExplorer: (explorerId: string) => void;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}> = ({ isFr, products, onCreated, onOpenStock, onOpenExplorer, onNotify, onError }) => {
  const [proMode, setProMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [title, setTitle] = useState('');
  const [shortDesc, setShortDesc] = useState('');
  const [category, setCategory] = useState('electronics');
  const [price, setPrice] = useState('');
  const [promoPrice, setPromoPrice] = useState('');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [minOrderQty, setMinOrderQty] = useState('1');
  const [currency, setCurrency] = useState('XOF');
  const [initialStock, setInitialStock] = useState('10');
  const [minStockThreshold, setMinStockThreshold] = useState('5');
  const [stockDisplayMode, setStockDisplayMode] = useState<ExplorerStockDisplayMode>('status_only');
  const [brand, setBrand] = useState('');
  const [skuRef, setSkuRef] = useState('');
  const [barcodeOrQr, setBarcodeOrQr] = useState('');
  const [condition, setCondition] = useState<'new' | 'used' | 'refurbished' | 'digital'>('new');
  const [whatsapp, setWhatsapp] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [countryCode, setCountryCode] = useState('BJ');
  const [deliveryAvailable, setDeliveryAvailable] = useState(true);
  const [variantsText, setVariantsText] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    onError('');
    try {
      const parsedPrice = price.trim() ? Number(price) : null;
      const parsedPromo = promoPrice.trim() ? Number(promoPrice) : null;
      if (parsedPromo !== null && parsedPrice !== null && Number.isFinite(parsedPromo) && Number.isFinite(parsedPrice) && parsedPromo > parsedPrice) {
        onError(
          isFr
            ? 'Le prix promotionnel ne peut pas être supérieur au prix standard.'
            : 'Promo price cannot exceed standard price.'
        );
        setSubmitting(false);
        return;
      }

      const variantItems: ExplorerProductVariant[] = variantsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 30)
        .map((line, i) => {
          const [labelRaw, qtyRaw, varPriceRaw] = line.split('|').map((s) => s.trim());
          const parsedQty = qtyRaw && Number.isFinite(Number(qtyRaw)) ? Math.floor(Number(qtyRaw)) : 0;
          if (parsedQty < 0) {
            throw new Error(
              isFr
                ? `Stock négatif interdit pour la variante « ${labelRaw || i + 1} ».`
                : `Negative stock is not allowed for variant "${labelRaw || i + 1}".`
            );
          }
          return {
            id: `var_${Date.now()}_${i}`,
            label: labelRaw || `Variante ${i + 1}`,
            stockCount: parsedQty,
            price: varPriceRaw && Number.isFinite(Number(varPriceRaw)) ? Math.max(0, Number(varPriceRaw)) : null,
          };
        });

      const res = await api.createExplorerProduct({
        title: title.trim(),
        shortDescription: shortDesc.trim(),
        category,
        brand: brand.trim() || undefined,
        skuRef: skuRef.trim() || undefined,
        barcodeOrQr: barcodeOrQr.trim() || undefined,
        price: parsedPrice,
        promoPrice: parsedPromo,
        wholesalePrice: wholesalePrice.trim() ? Number(wholesalePrice) : null,
        minOrderQty: minOrderQty.trim() ? Math.max(1, Math.floor(Number(minOrderQty))) : 1,
        currency: currency.trim() || 'XOF',
        initialStock: Math.max(0, Math.floor(Number(initialStock) || 0)),
        minStockThreshold: Math.max(0, Math.floor(Number(minStockThreshold) || 5)),
        stockDisplayMode,
        condition,
        deliveryAvailable,
        variantItems: variantItems.length > 0 ? variantItems : undefined,
        publicWhatsapp: whatsapp.trim() || undefined,
        publicPhone: phone.trim() || undefined,
        address: city.trim()
          ? {
              countryCode: countryCode || 'BJ',
              adminLevel2: city.trim(),
              addressKind: 'professional',
              personalPrivacyLevel: 'city_only',
              provenance: 'owner_declared',
            }
          : undefined,
      });
      setTitle('');
      setShortDesc('');
      setPrice('');
      setPromoPrice('');
      setWholesalePrice('');
      setBrand('');
      setSkuRef('');
      setBarcodeOrQr('');
      setVariantsText('');
      onNotify(
        isFr
          ? `Produit « ${res.resource.title} » créé et indexé automatiquement (source : GENIUS EXPLORER).`
          : `Product "${res.resource.title}" created and indexed automatically.`
      );
      await onCreated();
    } catch (err) {
      onError(err instanceof Error ? err.message : isFr ? 'Erreur création produit.' : 'Error creating product.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              {isFr ? 'Créer un produit sans boutique' : 'Create a product without a store'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isFr
                ? 'Source de vérité : GENIUS EXPLORER. Génération automatique de la fiche universelle sans dupliquer un module e-commerce.'
                : 'Source of truth: GENIUS EXPLORER. Automatic universal profile generation.'}
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900 shrink-0">
            <button
              type="button"
              onClick={() => setProMode(false)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                !proMode ? 'bg-teal-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isFr ? 'Mode simplifié' : 'Simple mode'}
            </button>
            <button
              type="button"
              onClick={() => setProMode(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                proMode ? 'bg-teal-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isFr ? 'Mode vendeur pro' : 'Pro seller mode'}
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div className="md:col-span-2">
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isFr ? 'Nom du produit *' : 'Product name *'}
            </label>
            <input
              required
              minLength={2}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isFr ? 'Ex : Casque Bluetooth JBL Tune 520BT' : 'e.g. JBL Tune 520BT Headphones'}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isFr ? 'Catégorie' : 'Category'}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {EXPLORER_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 lg:col-span-3">
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isFr ? 'Description courte *' : 'Short description *'}
            </label>
            <input
              required
              minLength={8}
              value={shortDesc}
              onChange={(e) => setShortDesc(e.target.value)}
              placeholder={isFr ? 'Points clés, état, livraison ou garantie...' : 'Key highlights, condition, delivery...'}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isFr ? 'Prix de détail' : 'Retail price'}
            </label>
            <div className="flex gap-1.5">
              <input
                type="number"
                min={0}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="25000"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
              />
              <input
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                maxLength={6}
                className="w-20 h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isFr ? 'Stock initial déclaré' : 'Initial declared stock'}
            </label>
            <input
              type="number"
              min={0}
              value={initialStock}
              onChange={(e) => setInitialStock(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isFr ? 'Affichage public du stock' : 'Public stock display'}
            </label>
            <select
              value={stockDisplayMode}
              onChange={(e) => setStockDisplayMode(e.target.value as ExplorerStockDisplayMode)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {EXPLORER_STOCK_DISPLAY_MODES.map((m) => (
                <option key={m} value={m}>
                  {isFr ? STOCK_DISPLAY_LABELS[m].fr : STOCK_DISPLAY_LABELS[m].en}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isFr ? 'Ville commerciale' : 'City'}
            </label>
            <div className="flex gap-1.5">
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Cotonou"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <input
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                maxLength={3}
                className="w-16 h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">WhatsApp</label>
            <input
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="+229 ..."
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isFr ? 'Téléphone public' : 'Public phone'}
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+229 ..."
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>

          {proMode && (
            <>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isFr ? 'Prix promotionnel' : 'Promo price'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={promoPrice}
                  onChange={(e) => setPromoPrice(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isFr ? 'Prix de gros' : 'Wholesale price'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={wholesalePrice}
                  onChange={(e) => setWholesalePrice(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isFr ? 'Quantité min. commande' : 'Min. order qty'}
                </label>
                <input
                  type="number"
                  min={1}
                  value={minOrderQty}
                  onChange={(e) => setMinOrderQty(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isFr ? 'Marque' : 'Brand'}
                </label>
                <input
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">SKU / Référence</label>
                <input
                  value={skuRef}
                  onChange={(e) => setSkuRef(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isFr ? 'Code-barres / QR' : 'Barcode / QR'}
                </label>
                <input
                  value={barcodeOrQr}
                  onChange={(e) => setBarcodeOrQr(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isFr ? 'Seuil d’alerte stock faible' : 'Low stock threshold'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={minStockThreshold}
                  onChange={(e) => setMinStockThreshold(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isFr ? 'État' : 'Condition'}
                </label>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as typeof condition)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="new">{isFr ? 'Neuf' : 'New'}</option>
                  <option value="used">{isFr ? 'Occasion' : 'Used'}</option>
                  <option value="refurbished">{isFr ? 'Reconditionné' : 'Refurbished'}</option>
                  <option value="digital">{isFr ? 'Numérique' : 'Digital'}</option>
                </select>
              </div>
              <div className="md:col-span-2 lg:col-span-3">
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isFr
                    ? 'Variantes avec stock (1 par ligne : Nom | Stock | Prix optionnel)'
                    : 'Variants with stock (1 per line: Label | Stock | Optional price)'}
                </label>
                <textarea
                  rows={3}
                  value={variantsText}
                  onChange={(e) => setVariantsText(e.target.value)}
                  placeholder={'Noir - Taille M | 8 | 25000\nBlanc - Taille L | 4 | 25000'}
                  className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[11px]"
                />
              </div>
            </>
          )}

          <div className="md:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={deliveryAvailable}
                onChange={(e) => setDeliveryAvailable(e.target.checked)}
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <span>{isFr ? 'Livraison disponible' : 'Delivery available'}</span>
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              <span>{submitting ? (isFr ? 'Création…' : 'Creating…') : isFr ? 'Créer & publier la fiche' : 'Create & publish'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Catalogue produits existants */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {isFr ? `Mon catalogue produits (${products.length})` : `My product catalog (${products.length})`}
        </h3>
        {products.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500">
            {isFr ? 'Aucun produit créé pour l’instant. Utilisez le formulaire ci-dessus sans avoir besoin de boutique.' : 'No products yet.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {products.map((p) => {
              const disp = p.publicStockDisplay ?? formatPublicStockDisplay(p.productDetails, isFr ? 'fr' : 'en');
              return (
                <div
                  key={p.explorerId}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{p.title}</h4>
                      {p.price !== null && p.price !== undefined && (
                        <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                          {p.price.toLocaleString(isFr ? 'fr-FR' : 'en-US')} {p.currency}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-slate-500">
                      {p.sourceOfTruth ? `source: ${p.sourceOfTruth}` : p.sourcePlatform} · {p.category}
                    </p>
                    {disp && (
                      <p className="text-[11px] text-teal-700 dark:text-teal-300 font-medium">
                        {disp.label} <span className="text-slate-400">· {disp.manualNote}</span>
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenStock(p.explorerId)}
                      className="px-3 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 text-xs font-semibold cursor-pointer"
                    >
                      {isFr ? 'Gérer le stock' : 'Manage stock'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenExplorer(p.explorerId)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      {isFr ? 'Voir la fiche' : 'View profile'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

// =========================================================================
// 2. STOCK INTELLIGENCE (Mouvements atomiques, variantes, écriture inverse)
// =========================================================================
export const StockIntelligencePanel: React.FC<{
  isFr: boolean;
  products: ExplorerResource[];
  initialProductId?: string | null;
  onRefreshProfiles: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}> = ({ isFr, products, initialProductId, onRefreshProfiles, onNotify, onError }) => {
  const [selectedId, setSelectedId] = useState<string>(initialProductId || products[0]?.explorerId || '');
  const [movements, setMovements] = useState<ExplorerStockMovement[]>([]);
  const [variants, setVariants] = useState<ExplorerProductVariant[]>([]);
  const [stockCount, setStockCount] = useState<number>(0);
  const [loading, setLoading] = useState(false);

  const [moveType, setMoveType] = useState<ExplorerStockMovementType>('restock');
  const [moveQty, setMoveQty] = useState('1');
  const [moveVariantId, setMoveVariantId] = useState('');
  const [moveRef, setMoveRef] = useState('');
  const [moveNote, setMoveNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialProductId) setSelectedId(initialProductId);
    else if (products.length > 0 && !products.some((p) => p.explorerId === selectedId)) {
      setSelectedId(products[0].explorerId);
      setMoveVariantId('');
    }
  }, [initialProductId, products, selectedId]);

  const reversedIds = useMemo(
    () => new Set(movements.map((x) => x.reversesMovementId).filter(Boolean) as string[]),
    [movements]
  );

  const selectedVariantStock = useMemo(() => {
    if (!moveVariantId) return stockCount;
    return variants.find((v) => v.id === moveVariantId)?.stockCount ?? 0;
  }, [moveVariantId, variants, stockCount]);

  const loadMovements = useCallback(async () => {
    if (!selectedId) return;
    setLoading(true);
    try {
      const res = await api.getExplorerStockMovements(selectedId);
      setMovements(res.movements);
      setVariants(res.variantItems);
      setStockCount(res.stockCount);
      setMoveVariantId((prev) =>
        res.variantItems.length > 0
          ? res.variantItems.some((v) => v.id === prev)
            ? prev
            : res.variantItems[0].id
          : ''
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur chargement stock');
    } finally {
      setLoading(false);
    }
  }, [selectedId, onError]);

  useEffect(() => {
    void loadMovements();
  }, [loadMovements]);

  const submitMovement = async (type: ExplorerStockMovementType, quantity: number, variantId?: string, note?: string, reversesMovementId?: string) => {
    if (!selectedId) return;
    setSaving(true);
    onError('');
    try {
      const res = await api.recordExplorerStockMovement(selectedId, {
        type,
        quantity,
        variantId: variantId || undefined,
        reference: moveRef.trim() || undefined,
        note: note?.trim() || moveNote.trim() || undefined,
        reversesMovementId,
      });
      setMoveNote('');
      setMoveRef('');
      onNotify(
        isFr
          ? `Mouvement enregistré : ${res.movement.previousStock} → ${res.movement.newStock} unité(s).`
          : `Movement recorded: ${res.movement.previousStock} → ${res.movement.newStock} units.`
      );
      await Promise.all([loadMovements(), onRefreshProfiles()]);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Opération refusée');
    } finally {
      setSaving(false);
    }
  };

  if (products.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1320] p-8 text-center text-xs text-slate-500">
        {isFr
          ? 'Créez d’abord un produit dans l’onglet « Produits » pour suivre et ajuster ses stocks.'
          : 'Create a product first in the Products tab to manage stock.'}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              {isFr ? 'Produit suivi' : 'Tracked product'}
            </label>
            <select
              value={selectedId}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setMoveVariantId('');
              }}
              className="w-full max-w-md h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              {products.map((p) => (
                <option key={p.explorerId} value={p.explorerId}>
                  {p.title} ({p.productDetails?.stockCount ?? 0} u.)
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="px-4 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-center">
              <div className="text-[10px] uppercase font-bold text-teal-700 dark:text-teal-300">
                {isFr ? 'Stock actuel' : 'Current stock'}
              </div>
              <div className="text-xl font-black text-teal-900 dark:text-teal-100 tabular-nums">{stockCount}</div>
            </div>
            <button
              type="button"
              disabled={saving || selectedVariantStock <= 0 || (variants.length > 0 && !moveVariantId)}
              onClick={() => void submitMovement('out', 1, moveVariantId, isFr ? 'Sortie rapide -1' : 'Quick -1')}
              className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title="-1"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={saving || (variants.length > 0 && !moveVariantId)}
              onClick={() => void submitMovement('restock', 1, moveVariantId, isFr ? 'Ajout rapide +1' : 'Quick +1')}
              className="h-11 w-11 rounded-xl bg-teal-600 hover:bg-teal-700 text-white flex items-center justify-center cursor-pointer"
              title="+1"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg px-3 py-2">
          {isFr
            ? 'Transparence : les quantités déclarées manuellement ne sont jamais présentées comme synchronisées en temps réel. Les corrections passent par écriture inverse (aucune suppression silencieuse).'
            : 'Manually declared quantities are clearly labeled. Corrections use immutable reversal entries.'}
        </p>

        {variants.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {variants.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setMoveVariantId(v.id === moveVariantId ? '' : v.id)}
                className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                  moveVariantId === v.id
                    ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/40'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <div className="text-xs font-semibold truncate">{v.label}</div>
                <div className="text-[11px] text-slate-500 tabular-nums">{v.stockCount} u.</div>
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const q = Math.floor(Number(moveQty));
            if (!Number.isFinite(q) || (q === 0 && moveType !== 'correction')) return;
            if (moveType === 'correction' && q < 0) {
              onError(isFr ? 'Le stock ne peut pas être négatif.' : 'Stock cannot be negative.');
              return;
            }
            void submitMovement(moveType, q, moveVariantId);
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs pt-2 border-t border-slate-100 dark:border-slate-800"
        >
          <select
            value={moveType}
            onChange={(e) => setMoveType(e.target.value as ExplorerStockMovementType)}
            className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            {EXPLORER_STOCK_MOVEMENT_TYPES.filter((t) => t !== 'reversal').map((t) => (
              <option key={t} value={t}>
                {isFr ? STOCK_MOVEMENT_LABELS[t].fr : STOCK_MOVEMENT_LABELS[t].en}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={moveType === 'correction' ? 0 : undefined}
            value={moveQty}
            onChange={(e) => setMoveQty(e.target.value)}
            placeholder={
              moveType === 'correction'
                ? isFr
                  ? 'Nouveau stock total'
                  : 'New total stock'
                : isFr
                ? 'Quantité'
                : 'Qty'
            }
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
          />
          <input
            value={moveRef}
            onChange={(e) => setMoveRef(e.target.value)}
            placeholder={isFr ? 'Référence (opt.)' : 'Ref (opt.)'}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            value={moveNote}
            onChange={(e) => setMoveNote(e.target.value)}
            placeholder={isFr ? 'Commentaire' : 'Note'}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <button
            type="submit"
            disabled={saving}
            className="h-9 px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-60"
          >
            {isFr ? 'Enregistrer' : 'Record'}
          </button>
        </form>
      </div>

      {/* Historique immuable */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            {isFr ? 'Historique des mouvements (immuable)' : 'Immutable movement history'}
          </h3>
          <button type="button" onClick={() => void loadMovements()} className="text-xs text-teal-600 inline-flex items-center gap-1 cursor-pointer">
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            {isFr ? 'Actualiser' : 'Refresh'}
          </button>
        </div>
        {movements.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">{isFr ? 'Aucun mouvement enregistré.' : 'No movements yet.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-semibold">{isFr ? 'Date' : 'Date'}</th>
                  <th className="px-4 py-2 font-semibold">{isFr ? 'Type' : 'Type'}</th>
                  <th className="px-4 py-2 font-semibold">{isFr ? 'Variante' : 'Variant'}</th>
                  <th className="px-4 py-2 font-semibold text-right">{isFr ? 'Variation' : 'Delta'}</th>
                  <th className="px-4 py-2 font-semibold text-right">{isFr ? 'Avant → Après' : 'Before → After'}</th>
                  <th className="px-4 py-2 font-semibold">{isFr ? 'Note' : 'Note'}</th>
                  <th className="px-4 py-2 font-semibold text-right">{isFr ? 'Correction' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                      {new Date(m.createdAt).toLocaleString(isFr ? 'fr-FR' : 'en-US')}
                    </td>
                    <td className="px-4 py-2.5 font-medium">
                      {isFr ? STOCK_MOVEMENT_LABELS[m.type].fr : STOCK_MOVEMENT_LABELS[m.type].en}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">{m.variantLabel || '—'}</td>
                    <td className={`px-4 py-2.5 text-right font-bold tabular-nums ${m.quantity > 0 ? 'text-teal-600' : 'text-rose-600'}`}>
                      {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {m.previousStock} → {m.newStock}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500 max-w-[200px] truncate">{m.note || m.reference || '—'}</td>
                    <td className="px-4 py-2.5 text-right">
                      {m.type !== 'reversal' &&
                        (reversedIds.has(m.id) ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] text-slate-400">
                            {isFr ? 'Inversée' : 'Reversed'}
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              void submitMovement(
                                'reversal',
                                -m.quantity,
                                m.variantId,
                                `Annulation de ${m.id}`,
                                m.id
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                            {isFr ? 'Inverser' : 'Reverse'}
                          </button>
                        ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

// =========================================================================
// 3. CLAIM CENTER (Recherche, revendication, OTP, rejet motivé, recours)
// =========================================================================
export const ClaimCenterPanel: React.FC<{
  isFr: boolean;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}> = ({ isFr, onNotify, onError }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ExplorerResource[]>([]);
  const [myClaims, setMyClaims] = useState<Array<ProfileClaim & { resourceTitle: string; resourceType: ExplorerResourceType }>>([]);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [method, setMethod] = useState<'domain_dns_meta' | 'tracking_key_verified' | 'business_email_otp' | 'admin_review'>('business_email_otp');
  const [evidence, setEvidence] = useState('');
  const [appealNotes, setAppealNotes] = useState<Record<string, string>>({});
  const [otpCodes, setOtpCodes] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [otpBusyId, setOtpBusyId] = useState<string | null>(null);
  const [appealBusyId, setAppealBusyId] = useState<string | null>(null);

  const loadClaims = useCallback(async () => {
    try {
      const res = await api.getMyExplorerClaims();
      setMyClaims(res.claims);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur chargement revendications');
    }
  }, [onError]);

  useEffect(() => {
    void loadClaims();
  }, [loadClaims]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.searchClaimableExplorerProfiles(query);
      setResults(res.resources);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur recherche');
    }
  };

  const handleSubmitClaim = async (explorerId: string) => {
    const trimmedEvidence = evidence.trim();
    if (trimmedEvidence.length < 4) {
      onError(
        isFr
          ? 'Veuillez fournir un justificatif ou une preuve (min. 4 caractères).'
          : 'Please provide an evidence note (min. 4 characters).'
      );
      return;
    }
    setSubmittingId(explorerId);
    onError('');
    try {
      await api.claimExplorerProfile(explorerId, {
        verificationMethod: method,
        evidenceNote: trimmedEvidence,
      });
      setEvidence('');
      setTargetId(null);
      onNotify(isFr ? 'Demande de revendication soumise.' : 'Claim submitted.');
      await loadClaims();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Revendication refusée');
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-5 space-y-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {isFr ? 'Revendiquer une fiche existante' : 'Claim an existing profile'}
            </h2>
            <p className="text-xs text-slate-500">
              {isFr
                ? 'Une fiche déjà revendiquée ne peut pas être récupérée sans procédure de vérification. Aucun accès automatique aux données privées SEO n’est accordé.'
                : 'Claimed profiles cannot be taken over without verification. Never grants automatic access to private SEO data.'}
            </p>
          </div>
        </div>
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isFr ? 'Rechercher une entreprise, un site, un produit...' : 'Search business, site, product...'}
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
          </div>
          <button type="submit" className="h-9 px-4 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer">
            {isFr ? 'Chercher' : 'Search'}
          </button>
        </form>
        {results.length > 0 && (
          <div className="space-y-2 pt-1">
            {results.map((r) => (
              <div key={r.explorerId} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold">{r.title}</div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {r.namespacedId} · {r.claimedByOwner ? (isFr ? 'Déjà revendiquée' : 'Already claimed') : isFr ? 'Non revendiquée' : 'Unclaimed'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const opening = targetId !== r.explorerId;
                      setTargetId(opening ? r.explorerId : null);
                      if (opening) {
                        setMethod(r.claimedByOwner ? 'admin_review' : 'business_email_otp');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 text-xs font-semibold cursor-pointer"
                  >
                    {r.claimedByOwner
                      ? isFr
                        ? 'Contester'
                        : 'Dispute'
                      : isFr
                      ? 'Revendiquer'
                      : 'Claim'}
                  </button>
                </div>
                {targetId === r.explorerId && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <select
                      value={method}
                      onChange={(e) => setMethod(e.target.value as typeof method)}
                      className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      {!r.claimedByOwner && (
                        <>
                          <option value="business_email_otp">{isFr ? 'Email professionnel + OTP' : 'Business email OTP'}</option>
                          <option value="domain_dns_meta">{isFr ? 'Vérification DNS / meta' : 'Domain DNS / meta'}</option>
                          <option value="tracking_key_verified">{isFr ? 'Clé de suivi GENIUS SEO' : 'Tracking key'}</option>
                        </>
                      )}
                      <option value="admin_review">{isFr ? 'Justificatif / Revue admin' : 'Admin review'}</option>
                    </select>
                    <input
                      value={evidence}
                      onChange={(e) => setEvidence(e.target.value)}
                      placeholder={isFr ? 'Preuve / justificatif (ex: email pro, registre)' : 'Evidence note'}
                      className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="button"
                      disabled={submittingId === r.explorerId || evidence.trim().length < 4}
                      onClick={() => void handleSubmitClaim(r.explorerId)}
                      className="h-9 px-3 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {submittingId === r.explorerId
                        ? isFr
                          ? 'Envoi…'
                          : 'Sending…'
                        : isFr
                        ? 'Envoyer la demande'
                        : 'Submit claim'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Historique des revendications & recours */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-5 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          {isFr ? `Mes revendications (${myClaims.length})` : `My claims (${myClaims.length})`}
        </h3>
        {myClaims.length === 0 ? (
          <p className="text-xs text-slate-500">{isFr ? 'Aucune revendication enregistrée.' : 'No claims yet.'}</p>
        ) : (
          <div className="space-y-2.5">
            {myClaims.map((c) => (
              <div key={c.claimId} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">{c.resourceTitle}</span>
                    <span className="ml-2 font-mono text-[11px] text-slate-500">{c.verificationMethod}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                      c.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : c.status === 'rejected'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
                {c.rejectionReason && (
                  <p className="text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 rounded-lg px-2.5 py-1.5">
                    {isFr ? 'Motif du rejet : ' : 'Rejection reason: '}
                    {c.rejectionReason}
                  </p>
                )}
                {c.status === 'pending' && c.verificationMethod === 'business_email_otp' && !c.otpVerified && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={otpBusyId === c.claimId}
                      onClick={async () => {
                        setOtpBusyId(c.claimId);
                        try {
                          const res = await api.requestExplorerClaimOtp(c.claimId);
                          onNotify(res.deliveryNote);
                        } catch (err) {
                          onError(err instanceof Error ? err.message : 'Erreur OTP');
                        } finally {
                          setOtpBusyId(null);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                    >
                      {isFr ? 'Demander code OTP' : 'Request OTP'}
                    </button>
                    <input
                      value={otpCodes[c.claimId] || ''}
                      onChange={(e) => setOtpCodes((p) => ({ ...p, [c.claimId]: e.target.value }))}
                      placeholder="Code 6 chiffres"
                      className="h-8 w-32 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                    />
                    <button
                      type="button"
                      disabled={otpBusyId === c.claimId || (otpCodes[c.claimId] || '').trim().length !== 6}
                      onClick={async () => {
                        setOtpBusyId(c.claimId);
                        try {
                          await api.verifyExplorerClaimOtp(c.claimId, otpCodes[c.claimId] || '');
                          onNotify(isFr ? 'Code OTP vérifié.' : 'OTP verified.');
                          await loadClaims();
                        } catch (err) {
                          onError(err instanceof Error ? err.message : 'Code invalide');
                        } finally {
                          setOtpBusyId(null);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-teal-600 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {isFr ? 'Vérifier' : 'Verify'}
                    </button>
                  </div>
                )}
                {c.status === 'rejected' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <input
                      value={appealNotes[c.claimId] || ''}
                      onChange={(e) => setAppealNotes((p) => ({ ...p, [c.claimId]: e.target.value }))}
                      placeholder={isFr ? 'Motif de votre recours (min. 8 car.)' : 'Appeal reason'}
                      className="flex-1 min-w-[200px] h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="button"
                      disabled={appealBusyId === c.claimId || (appealNotes[c.claimId] || '').trim().length < 8}
                      onClick={async () => {
                        setAppealBusyId(c.claimId);
                        try {
                          await api.appealExplorerClaim(c.claimId, appealNotes[c.claimId] || '');
                          onNotify(isFr ? 'Recours enregistré.' : 'Appeal submitted.');
                          await loadClaims();
                        } catch (err) {
                          onError(err instanceof Error ? err.message : 'Erreur recours');
                        } finally {
                          setAppealBusyId(null);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {isFr ? 'Déposer un recours' : 'Submit appeal'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// =========================================================================
// 4. ALERT CENTER (11 catégories, fréquence, pause, anti-doublon)
// =========================================================================
export const AlertCenterPanel: React.FC<{
  isFr: boolean;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onUnreadChange?: (count: number) => void;
}> = ({ isFr, onNotify, onError, onUnreadChange }) => {
  const [alerts, setAlerts] = useState<ExplorerAlert[]>([]);
  const [prefs, setPrefs] = useState<ExplorerAlertPreference | null>(null);
  const [filterCat, setFilterCat] = useState<ExplorerAlertCategory | ''>('');
  const [showPrefs, setShowPrefs] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.getExplorerAlerts();
      setAlerts(res.alerts);
      setPrefs(res.preferences);
      onUnreadChange?.(res.unreadCount);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur alertes');
    }
  }, [onError, onUnreadChange]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(
    () => (filterCat ? alerts.filter((a) => a.category === filterCat) : alerts),
    [alerts, filterCat]
  );

  const savePrefs = async (next: ExplorerAlertPreference) => {
    setSavingPrefs(true);
    try {
      const res = await api.saveExplorerAlertPreferences({
        categories: next.categories,
        channels: next.channels,
        frequency: next.frequency,
        paused: next.paused,
      });
      setPrefs(res.preferences);
      onNotify(isFr ? 'Préférences d’alertes enregistrées.' : 'Alert preferences saved.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur sauvegarde');
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setFilterCat('')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border whitespace-nowrap cursor-pointer ${
              !filterCat ? 'bg-teal-600 text-white border-teal-600' : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            {isFr ? 'Toutes' : 'All'} ({alerts.length})
          </button>
          {EXPLORER_ALERT_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setFilterCat(c)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border whitespace-nowrap cursor-pointer ${
                filterCat === c ? 'bg-teal-600 text-white border-teal-600' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {isFr ? ALERT_CATEGORY_LABELS[c].fr : ALERT_CATEGORY_LABELS[c].en}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowPrefs((v) => !v)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
          >
            {isFr ? 'Préférences' : 'Preferences'}
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                await api.markAllExplorerAlertsRead();
                await load();
              } catch (err) {
                onError(err instanceof Error ? err.message : 'Erreur marquage alertes');
              }
            }}
            className="px-3 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-xs font-semibold cursor-pointer"
          >
            {isFr ? 'Tout marquer lu' : 'Mark all read'}
          </button>
        </div>
      </div>

      {showPrefs && prefs && (
        <div className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 space-y-3 text-xs ${savingPrefs ? 'opacity-70' : ''}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.paused}
                onChange={(e) => void savePrefs({ ...prefs, paused: e.target.checked })}
              />
              <span>{isFr ? 'Suspendre temporairement toutes les alertes' : 'Pause all alerts'}</span>
            </label>
            <select
              value={prefs.frequency}
              onChange={(e) => void savePrefs({ ...prefs, frequency: e.target.value as ExplorerAlertFrequency })}
              className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {EXPLORER_ALERT_FREQUENCIES.map((f) => (
                <option key={f} value={f}>
                  {f === 'immediate' ? (isFr ? 'Immédiate' : 'Immediate') : f === 'daily' ? (isFr ? 'Quotidienne' : 'Daily') : isFr ? 'Hebdomadaire' : 'Weekly'}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-3">
            {EXPLORER_ALERT_CHANNELS.map((ch) => (
              <label key={ch} className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(prefs.channels[ch])}
                  onChange={(e) =>
                    void savePrefs({ ...prefs, channels: { ...prefs.channels, [ch]: e.target.checked } })
                  }
                />
                <span>{isFr ? ALERT_CHANNEL_LABELS[ch].fr : ALERT_CHANNEL_LABELS[ch].en}</span>
              </label>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            {EXPLORER_ALERT_CATEGORIES.map((cat) => (
              <label key={cat} className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.categories[cat] !== false}
                  onChange={(e) =>
                    void savePrefs({ ...prefs, categories: { ...prefs.categories, [cat]: e.target.checked } })
                  }
                />
                <span>{isFr ? ALERT_CATEGORY_LABELS[cat].fr : ALERT_CATEGORY_LABELS[cat].en}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1320] p-8 text-center text-xs text-slate-500">
          <Bell className="w-6 h-6 mx-auto mb-2 opacity-50" />
          {isFr ? 'Aucune alerte dans cette catégorie.' : 'No alerts in this category.'}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((a) => (
            <div
              key={a.id}
              className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${
                a.read
                  ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] opacity-75'
                  : 'border-teal-300 dark:border-teal-700 bg-teal-50/40 dark:bg-teal-950/20'
              }`}
            >
              <div className="space-y-0.5 text-xs min-w-0">
                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  {a.severity === 'critical' && <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                  {a.severity === 'success' && <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />}
                  <span>{a.title}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{a.message}</p>
                <p className="text-[11px] text-slate-400">
                  {isFr ? ALERT_CATEGORY_LABELS[a.category].fr : ALERT_CATEGORY_LABELS[a.category].en} ·{' '}
                  {new Date(a.createdAt).toLocaleString(isFr ? 'fr-FR' : 'en-US')}
                </p>
              </div>
              {!a.read && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await api.markExplorerAlertRead(a.id);
                      await load();
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'Erreur marquage alerte');
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium shrink-0 cursor-pointer"
                >
                  {isFr ? 'Lu' : 'Read'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 5. DEMAND & LEAD CENTER (Consentement strict demandeur)
// =========================================================================
export const DemandLeadCenterPanel: React.FC<{
  isFr: boolean;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}> = ({ isFr, onNotify, onError }) => {
  const [demands, setDemands] = useState<ExplorerDemand[]>([]);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [sendingId, setSendingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.getMyExplorerDemands();
      setDemands(res.demands);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur chargement demandes');
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
        <span>
          {isFr
            ? 'Confidentialité : les coordonnées privées d’un demandeur ne sont jamais transmises sans son consentement explicite.'
            : 'Privacy: requester contact details are never shared without explicit consent.'}
        </span>
      </div>

      {demands.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1320] p-8 text-center text-xs text-slate-500">
          <Inbox className="w-6 h-6 mx-auto mb-2 opacity-50" />
          {isFr ? 'Aucune demande commerciale correspondante pour le moment.' : 'No matching buyer demands yet.'}
        </div>
      ) : (
        <div className="space-y-3">
          {demands.map((d) => (
            <div key={d.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-slate-900 dark:text-white">{d.queryText}</div>
                <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-semibold">
                  {d.status}
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                {d.category} · {d.city || d.countryCode} · {d.occurrencesCount}x ·{' '}
                {new Date(d.updatedAt).toLocaleDateString(isFr ? 'fr-FR' : 'en-US')}
              </div>
              {d.ownerReplies && d.ownerReplies.length > 0 && (
                <div className="space-y-1 border-t border-slate-100 dark:border-slate-800 pt-2">
                  {d.ownerReplies.map((rep, idx) => (
                    <div key={idx} className="bg-slate-50 dark:bg-slate-900 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300">
                      <span className="font-semibold">{isFr ? 'Réponse : ' : 'Reply: '}</span>
                      {rep.message}
                    </div>
                  ))}
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <input
                  value={replies[d.id] || ''}
                  onChange={(e) => setReplies((p) => ({ ...p, [d.id]: e.target.value }))}
                  placeholder={isFr ? 'Proposer une disponibilité ou un tarif...' : 'Send availability or quote...'}
                  className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <button
                  type="button"
                  disabled={sendingId === d.id || (replies[d.id] || '').trim().length < 4}
                  onClick={async () => {
                    setSendingId(d.id);
                    try {
                      await api.respondToExplorerDemand(d.id, (replies[d.id] || '').trim());
                      setReplies((p) => ({ ...p, [d.id]: '' }));
                      onNotify(isFr ? 'Réponse envoyée.' : 'Reply sent.');
                      await load();
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'Erreur envoi');
                    } finally {
                      setSendingId(null);
                    }
                  }}
                  className="h-9 px-3.5 rounded-lg bg-teal-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sendingId === d.id ? (isFr ? 'Envoi…' : 'Sending…') : isFr ? 'Répondre' : 'Reply'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 6. OWNER INSIGHTS (Métriques réelles séparées, zéro conversion inventée)
// =========================================================================
export const OwnerInsightsPanel: React.FC<{
  isFr: boolean;
  onError: (msg: string) => void;
}> = ({ isFr, onError }) => {
  const [insights, setInsights] = useState<ExplorerOwnerInsights | null>(null);

  useEffect(() => {
    void api
      .getExplorerOwnerInsights()
      .then((res) => setInsights(res.insights))
      .catch((err) => onError(err instanceof Error ? err.message : 'Erreur statistiques'));
  }, [onError]);

  if (!insights) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-8 text-center text-xs text-slate-500">
        {isFr ? 'Chargement des statistiques réelles…' : 'Loading real metrics…'}
      </div>
    );
  }

  const cards = [
    { label: isFr ? 'Impressions' : 'Impressions', value: insights.totals.impressions },
    { label: isFr ? 'Vues fiche' : 'Profile views', value: insights.totals.views },
    { label: isFr ? 'Ouvertures' : 'Opens', value: insights.totals.profileOpens },
    { label: isFr ? 'Clics' : 'Clicks', value: insights.totals.clicks },
    { label: isFr ? 'Contacts' : 'Contacts', value: insights.totals.contacts },
    { label: isFr ? 'Demandes reçues' : 'Demands', value: insights.totals.demandsReceived },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4">
            <div className="text-[11px] font-medium text-slate-500">{c.label}</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums mt-1">{c.value}</div>
          </div>
        ))}
      </div>

      <p className="text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 flex items-center gap-2">
        <BarChart3 className="w-4 h-4 text-teal-600 shrink-0" />
        <span>{insights.disclaimer}</span>
      </p>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
          <TrendingUp className="w-3.5 h-3.5 text-teal-600" />
          {isFr ? 'Évolution sur 7 jours' : '7-day activity'}
        </h3>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={insights.dailySeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="impressions" name={isFr ? 'Impressions' : 'Impressions'} fill="#94a3b8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="views" name={isFr ? 'Vues' : 'Views'} fill="#0d9488" radius={[4, 4, 0, 0]} />
              <Bar dataKey="contacts" name={isFr ? 'Contacts' : 'Contacts'} fill="#d97706" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {isFr ? 'Fiches les plus consultées' : 'Top resources'}
          </h3>
          {insights.topResources.length === 0 ? (
            <p className="text-xs text-slate-500">{isFr ? 'Aucune donnée encore mesurée.' : 'No data yet.'}</p>
          ) : (
            insights.topResources.slice(0, 5).map((r) => (
              <div key={r.explorerId} className="flex items-center justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-800 last:border-0">
                <span className="truncate font-medium pr-2">{r.title}</span>
                <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                  {r.impressions} imp · {r.views} v · {r.contacts} c
                </span>
              </div>
            ))
          )}
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {isFr ? 'Termes & localisations recherchés' : 'Searched terms & locations'}
          </h3>
          {insights.topSearchedTerms.length === 0 && insights.topLocations.length === 0 ? (
            <p className="text-xs text-slate-500">{isFr ? 'Aucune recherche mesurée pour l’instant.' : 'No search terms yet.'}</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {insights.topSearchedTerms.map((t) => (
                <span key={t.term} className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 text-[11px] font-medium">
                  {t.term} ({t.count})
                </span>
              ))}
              {insights.topLocations.map((l) => (
                <span key={l.location} className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 text-[11px] font-medium">
                  {l.location} ({l.count})
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// 7. GENIUS SELLER LINK & QR CODE (Addendum §6)
// =========================================================================
export const SellerLinkPanel: React.FC<{
  isFr: boolean;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}> = ({ isFr, onNotify, onError }) => {
  const [slug, setSlug] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [tagline, setTagline] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [active, setActive] = useState(true);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const safeHref = (url: string | null | undefined): string | null => {
    if (!url) return null;
    return /^https?:\/\//i.test(url.trim()) ? url.trim() : null;
  };

  useEffect(() => {
    void api
      .getMyExplorerSellerLink()
      .then((res) => {
        if (res.sellerLink) {
          setSlug(res.sellerLink.slug);
          setDisplayName(res.sellerLink.displayName);
          setTagline(res.sellerLink.tagline || '');
          setPhone(res.sellerLink.publicPhone || '');
          setWhatsapp(res.sellerLink.publicWhatsapp || '');
          setEmail(res.sellerLink.publicEmail || '');
          setLocationLabel(res.sellerLink.publicLocationLabel || '');
          setWebsiteUrl(res.sellerLink.websiteUrl || '');
          setActive(res.sellerLink.active !== false);
        }
        setShareUrl(res.shareUrl);
        setQrDataUrl(res.qrDataUrl);
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (websiteUrl.trim() && !/^https?:\/\//i.test(websiteUrl.trim())) {
      onError(isFr ? 'L’URL du site web doit commencer par https:// ou http://.' : 'Website URL must start with https:// or http://.');
      return;
    }
    setSaving(true);
    onError('');
    try {
      const res = await api.saveMyExplorerSellerLink({
        slug,
        displayName,
        tagline: tagline || undefined,
        publicPhone: phone || undefined,
        publicWhatsapp: whatsapp || undefined,
        publicEmail: email || undefined,
        publicLocationLabel: locationLabel || undefined,
        websiteUrl: websiteUrl.trim() || undefined,
        active,
      });
      setSlug(res.sellerLink.slug);
      setActive(res.sellerLink.active !== false);
      setShareUrl(res.shareUrl);
      setQrDataUrl(res.qrDataUrl);
      onNotify(
        res.sellerLink.active !== false
          ? isFr
            ? 'Lien vendeur public et QR code enregistrés.'
            : 'Seller link & QR saved.'
          : isFr
          ? 'Lien vendeur mis en pause (votre identifiant reste réservé).'
          : 'Seller link paused (your slug stays reserved).'
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur lien vendeur');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <form
        onSubmit={handleSave}
        className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-5 space-y-3 text-xs"
      >
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <Link2 className="w-4 h-4 text-teal-600" />
          {isFr ? 'Configurer mon Lien Vendeur public' : 'Configure my public Seller Link'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1">{isFr ? 'Identifiant (slug) *' : 'Slug *'}</label>
            <input
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="mon-atelier-cotonou"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">{isFr ? 'Nom public *' : 'Display name *'}</label>
            <input
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Atelier Cotonou Pro"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">{isFr ? 'Présentation courte' : 'Tagline'}</label>
            <input
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder={isFr ? 'Produits vérifiés, livraison rapide...' : 'Verified products, fast delivery...'}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">WhatsApp</label>
            <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
          </div>
          <div>
            <label className="block font-medium mb-1">{isFr ? 'Téléphone' : 'Phone'}</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
          </div>
          <div>
            <label className="block font-medium mb-1">Email public</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
          </div>
          <div>
            <label className="block font-medium mb-1">{isFr ? 'Localisation publique' : 'Public location'}</label>
            <input value={locationLabel} onChange={(e) => setLocationLabel(e.target.value)} placeholder="Haie Vive, Cotonou, BJ" className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">{isFr ? 'Site web (opt.)' : 'Website (opt.)'}</label>
            <input value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://..." className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
          </div>
          <label className="sm:col-span-2 inline-flex items-center gap-2 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            <span>{isFr ? 'Lien public actif (décocher pour mettre en pause sans perdre le slug)' : 'Public link active'}</span>
          </label>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="h-9 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-60"
        >
          {saving ? (isFr ? 'Enregistrement…' : 'Saving…') : isFr ? 'Enregistrer & générer le QR code' : 'Save & generate QR'}
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-5 flex flex-col items-center justify-center text-center gap-3">
        <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <QrCode className="w-4 h-4 text-teal-600" />
          {isFr ? 'QR code & partage' : 'QR code & share'}
        </div>
        {!active && shareUrl && (
          <span className="px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[11px] font-bold">
            {isFr ? 'En pause (hors ligne)' : 'Paused (offline)'}
          </span>
        )}
        {qrDataUrl && safeHref(shareUrl) ? (
          <>
            <img src={qrDataUrl} alt="Seller QR Code" className="w-44 h-44 rounded-xl border border-slate-200 p-2 bg-white" />
            <div className="w-full text-[11px] font-mono bg-slate-50 dark:bg-slate-900 rounded-lg px-2.5 py-1.5 break-all">
              {shareUrl}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(shareUrl!);
                  onNotify(isFr ? 'Lien copié.' : 'Link copied.');
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {isFr ? 'Copier' : 'Copy'}
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`${displayName} — ${shareUrl}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                <Share2 className="w-3.5 h-3.5" />
                WhatsApp
              </a>
              <a
                href={safeHref(shareUrl)!}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg border border-teal-300 dark:border-teal-700 text-teal-700 dark:text-teal-300 text-xs font-semibold inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {isFr ? 'Ouvrir' : 'Open'}
              </a>
            </div>
          </>
        ) : (
          <p className="text-xs text-slate-500">
            {isFr ? 'Enregistrez votre identifiant pour obtenir votre lien public et son QR code.' : 'Save your slug to generate your link and QR code.'}
          </p>
        )}
      </div>
    </div>
  );
};
