import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Filter,
  X,
  Wrench,
  FileQuestion,
  ShieldCheck,
  BadgeCheck,
  RotateCcw,
  SlidersHorizontal,
  Cog,
  Settings2,
  Disc,
  Compass,
  Cpu,
  Snowflake,
  Shield,
  Lightbulb,
  CircleDot,
  Droplets,
  Armchair,
} from 'lucide-react';
import { SparePart, PartSearchFilters, SellerProfile } from '../../types/parts';
import { BRANDS, MODELS, WILAYAS } from '../../constants/data';
import { PART_CATEGORIES, PART_ENGINE_TYPES } from '../../constants/partsData';
import {
  subscribeSpareParts,
  subscribeSellerProfiles,
  getFavoritePartIds,
  toggleFavoritePart,
  syncPartCategoriesToFirestore,
} from '../../services/partsService';
import { rankRealParts } from '../../utils/partsSmartSearch';
import { useAuth } from '../../hooks/useAuth';
import { usePartsLang } from '../../hooks/usePartsLang';
import PartsSubNav from '../../components/parts/PartsSubNav';
import PartsSmartSearchBar from '../../components/parts/PartsSmartSearchBar';
import { PartCard } from '../../components/parts/PartCard';
import { cn } from '../../lib/utils';

const CATEGORY_ICON_MAP: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  Cog,
  Settings2,
  Disc,
  Compass,
  Cpu,
  Snowflake,
  Shield,
  Lightbulb,
  CircleDot,
  Droplets,
  Armchair,
  Wrench,
};

const INITIAL_FILTERS: PartSearchFilters = {
  q: '',
  categoryId: '',
  brand: '',
  model: '',
  year: '',
  engineType: '',
  oemNumber: '',
  minPrice: '',
  maxPrice: '',
  wilaya: '',
  commune: '',
  userWilaya: '',
  maxDistanceKm: '',
  conditionGroup: '',
  exactCondition: '',
  originType: '',
  warrantyFilter: '',
  sellerKind: '',
  verifiedOnly: false,
  sortBy: 'best_match',
};

export default function SparePartsMarket() {
  const { user } = useAuth();
  const { t, isFr } = usePartsLang();
  const [allParts, setAllParts] = useState<SparePart[]>([]);
  const [sellers, setSellers] = useState<SellerProfile[]>([]);
  const [filters, setFilters] = useState<PartSearchFilters>(INITIAL_FILTERS);
  const [aiRankedIds, setAiRankedIds] = useState<string[]>([]);
  const [aiExplain, setAiExplain] = useState<{ summary: string; reason: string; usedAi: boolean } | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => getFavoritePartIds(user?.uid));
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  useEffect(() => {
    syncPartCategoriesToFirestore();
    const unsubParts = subscribeSpareParts(setAllParts);
    const unsubSellers = subscribeSellerProfiles(setSellers);
    return () => {
      unsubParts();
      unsubSellers();
    };
  }, []);

  useEffect(() => {
    const syncFav = () => setFavoriteIds(getFavoritePartIds(user?.uid));
    syncFav();
    window.addEventListener('part_favorites_updated', syncFav);
    return () => window.removeEventListener('part_favorites_updated', syncFav);
  }, [user?.uid]);

  const updateFilter = <K extends keyof PartSearchFilters>(key: K, value: PartSearchFilters[K]) => {
    setAiRankedIds([]);
    setFilters((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'brand') next.model = '';
      return next;
    });
  };

  const handleToggleFav = (partId: string) => {
    const next = toggleFavoritePart(partId, user?.uid);
    setFavoriteIds(next);
  };

  const displayedParts = useMemo(() => {
    const ranked = rankRealParts(allParts, filters, aiRankedIds);
    if (!favoritesOnly) return ranked;
    return ranked.filter((p) => favoriteIds.includes(p.id));
  }, [allParts, filters, aiRankedIds, favoritesOnly, favoriteIds]);

  const availableModels = filters.brand && MODELS[filters.brand] ? MODELS[filters.brand] : [];

  const resetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setAiRankedIds([]);
    setAiExplain(null);
    setFavoritesOnly(false);
  };

  return (
    <div className="min-h-screen pb-20" dir={isFr ? 'ltr' : 'rtl'}>
      <PartsSubNav
        favoritesOnly={favoritesOnly}
        onOpenFavoritesFilter={() => setFavoritesOnly((prev) => !prev)}
      />

      <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
        {/* Market Hero Banner */}
        <div className="glass-card border border-amber-500/30 bg-gradient-to-br from-[#16120a] via-[#0c1218] to-[#0a1410] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-black">
              <Wrench size={13} />
              <span>{isFr ? 'Section Indépendante Pièces Auto' : 'قسم مستقل تماماً عن إعلانات السيارات الكاملة'}</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white">{t.brandTitle}</h1>
            <p className="text-xs sm:text-sm text-white/65 leading-relaxed">{t.subtitle}</p>
          </div>

          <div className="grid grid-cols-3 gap-3 shrink-0 text-center">
            <div className="bg-black/45 border border-white/10 rounded-2xl px-4 py-3">
              <p className="text-lg sm:text-2xl font-black text-amber-400">
                {allParts.filter((p) => p.status !== 'sold').length}
              </p>
              <p className="text-[10px] text-white/55 font-bold">{isFr ? 'Pièces actives' : 'قطعة متوفرة'}</p>
            </div>
            <div className="bg-black/45 border border-white/10 rounded-2xl px-4 py-3">
              <p className="text-lg sm:text-2xl font-black text-emerald-400">{sellers.length}</p>
              <p className="text-[10px] text-white/55 font-bold">{isFr ? 'Vendeurs / Shops' : 'محل وبائع'}</p>
            </div>
            <div className="bg-black/45 border border-white/10 rounded-2xl px-4 py-3">
              <p className="text-lg sm:text-2xl font-black text-cyan-400">12</p>
              <p className="text-[10px] text-white/55 font-bold">{isFr ? 'Catégories' : 'تصنيفاً'}</p>
            </div>
          </div>
        </div>

        {/* AI Smart Search Bar */}
        <PartsSmartSearchBar
          allParts={allParts}
          onSmartSearchApplied={({ filters: extracted, rankedParts, summary, explainReason, usedAi }) => {
            setFilters((prev) => ({ ...INITIAL_FILTERS, ...extracted }));
            setAiRankedIds(rankedParts.map((p) => p.id));
            setAiExplain({ summary, reason: explainReason, usedAi });
          }}
        />

        {/* AI Result Summary Callout */}
        {aiExplain && (
          <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-black text-emerald-300">
                {aiExplain.usedAi ? 'تحليل الذكاء الاصطناعي لطلبك:' : 'الفلاتر الذكية المطبقة:'} {aiExplain.summary}
              </p>
              <p className="text-xs text-white/80">{aiExplain.reason}</p>
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1"
            >
              <RotateCcw size={13} />
              <span>مسح البحث</span>
            </button>
          </div>
        )}

        {/* 12 Sub-Categories Horizontal Selector */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-black text-white">
              {isFr ? 'Catégories de pièces détachées (12)' : 'تصنيفات قطع الغيار (12 تصنيفاً)'}
            </h2>
            {filters.categoryId && (
              <button
                type="button"
                onClick={() => updateFilter('categoryId', '')}
                className="text-xs font-bold text-amber-400 hover:underline"
              >
                {isFr ? 'Tout afficher' : 'عرض كل التصنيفات'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {PART_CATEGORIES.map((cat) => {
              const IconComp = CATEGORY_ICON_MAP[cat.iconName] || Wrench;
              const isSelected = filters.categoryId === cat.id;
              const count = allParts.filter((p) => p.categoryId === cat.id && p.status !== 'sold').length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => updateFilter('categoryId', isSelected ? '' : cat.id)}
                  className={cn(
                    'p-3 rounded-2xl border text-right transition-all flex flex-col gap-1.5',
                    isSelected
                      ? 'bg-amber-500/20 border-amber-400 text-white shadow-lg shadow-amber-500/15'
                      : 'bg-white/[0.03] border-white/10 hover:border-amber-500/35 text-white/80'
                  )}
                >
                  <div className="flex items-center justify-between w-full">
                    <div
                      className={cn(
                        'w-8 h-8 rounded-xl flex items-center justify-center',
                        isSelected ? 'bg-amber-500 text-slate-950' : 'bg-white/5 text-amber-400'
                      )}
                    >
                      <IconComp size={16} />
                    </div>
                    <span className="text-[10px] font-black text-white/45">{count}</span>
                  </div>
                  <p className="text-xs font-black leading-snug line-clamp-2">
                    {isFr ? cat.nameFr : cat.nameAr}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Content: 12+ Advanced Filters + Results */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowMobileFilters(true)}
              className="lg:hidden btn-secondary !py-2.5 !px-4 text-xs flex items-center gap-2"
            >
              <Filter size={15} />
              <span>{isFr ? 'Filtres avancés' : 'الفلاتر المتقدمة'}</span>
            </button>
            <span className="text-xs sm:text-sm font-bold text-white/70">
              {isFr ? `${displayedParts.length} pièce(s) trouvée(s)` : `${displayedParts.length} قطعة معروضة`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <SlidersHorizontal size={15} className="text-amber-400" />
            <select
              value={filters.sortBy || 'best_match'}
              onChange={(e) => updateFilter('sortBy', e.target.value as any)}
              className="bg-black/50 border border-white/15 rounded-xl px-3 py-2 text-xs font-bold text-white outline-none"
            >
              <option value="best_match">{isFr ? 'Meilleure pertinence' : 'الأفضل تطابقاً'}</option>
              <option value="price_asc">{isFr ? 'Prix croissant' : 'السعر: من الأقل للأعلى'}</option>
              <option value="price_desc">{isFr ? 'Prix décroissant' : 'السعر: من الأعلى للأقل'}</option>
              <option value="nearest">{isFr ? 'Plus proche' : 'الأقرب مسافة'}</option>
              <option value="newest">{isFr ? 'Plus récent' : 'الأحدث نشراً'}</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Advanced Filters Sidebar */}
          <aside
            className={cn(
              'lg:col-span-3 space-y-4',
              showMobileFilters
                ? 'fixed inset-0 z-[80] bg-[#0a0e14]/98 backdrop-blur-xl p-5 overflow-y-auto'
                : 'hidden lg:block'
            )}
          >
            <div className="flex items-center justify-between lg:hidden pb-3 border-b border-white/10">
              <h3 className="text-lg font-black text-white">الفلاتر المتقدمة لقطع الغيار</h3>
              <button onClick={() => setShowMobileFilters(false)} className="p-2 rounded-xl bg-white/10">
                <X size={18} />
              </button>
            </div>

            <div className="glass-card p-4 space-y-4 border border-white/10 text-xs">
              {/* OEM Search */}
              <div className="space-y-1.5">
                <label className="font-bold text-white/55 block">رقم القطعة OEM</label>
                <input
                  type="text"
                  value={filters.oemNumber || ''}
                  onChange={(e) => updateFilter('oemNumber', e.target.value)}
                  placeholder={t.oemSearchPlaceholder}
                  className="input-field !py-2 text-xs font-mono"
                />
              </div>

              {/* Part Category */}
              <div className="space-y-1.5">
                <label className="font-bold text-white/55 block">نوع القطعة (التصنيف)</label>
                <select
                  value={filters.categoryId || ''}
                  onChange={(e) => updateFilter('categoryId', e.target.value)}
                  className="input-field !py-2 text-xs"
                >
                  <option value="" className="bg-[#0a0a0a]">كل أنواع القطع</option>
                  {PART_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id} className="bg-[#0a0a0a]">
                      {isFr ? c.nameFr : c.nameAr}
                    </option>
                  ))}
                </select>
              </div>

              {/* Brand, Model, Year */}
              <div className="space-y-1.5">
                <label className="font-bold text-white/55 block">ماركة السيارة</label>
                <select
                  value={filters.brand || ''}
                  onChange={(e) => updateFilter('brand', e.target.value)}
                  className="input-field !py-2 text-xs"
                >
                  <option value="" className="bg-[#0a0a0a]">كل الماركات</option>
                  {BRANDS.map((b) => (
                    <option key={b} value={b} className="bg-[#0a0a0a]">{b}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="font-bold text-white/55 block">الموديل</label>
                  {availableModels.length > 0 ? (
                    <select
                      value={filters.model || ''}
                      onChange={(e) => updateFilter('model', e.target.value)}
                      className="input-field !py-2 text-xs"
                    >
                      <option value="" className="bg-[#0a0a0a]">الكل</option>
                      {availableModels.map((m) => (
                        <option key={m} value={m} className="bg-[#0a0a0a]">{m}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={filters.model || ''}
                      onChange={(e) => updateFilter('model', e.target.value)}
                      placeholder="Clio 4..."
                      className="input-field !py-2 text-xs"
                    />
                  )}
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-white/55 block">السنة</label>
                  <input
                    type="number"
                    value={filters.year || ''}
                    onChange={(e) => updateFilter('year', e.target.value)}
                    placeholder="2016"
                    className="input-field !py-2 text-xs"
                  />
                </div>
              </div>

              {/* Engine Type */}
              <div className="space-y-1.5">
                <label className="font-bold text-white/55 block">نوع المحرك</label>
                <select
                  value={filters.engineType || ''}
                  onChange={(e) => updateFilter('engineType', e.target.value)}
                  className="input-field !py-2 text-xs"
                >
                  <option value="" className="bg-[#0a0a0a]">كل المحركات</option>
                  {PART_ENGINE_TYPES.map((eng) => (
                    <option key={eng} value={eng} className="bg-[#0a0a0a]">{eng}</option>
                  ))}
                </select>
              </div>

              {/* Price Min / Max */}
              <div className="space-y-1.5">
                <label className="font-bold text-white/55 block">السعر (دج)</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    placeholder="الأدنى"
                    value={filters.minPrice || ''}
                    onChange={(e) => updateFilter('minPrice', e.target.value)}
                    className="input-field !py-2 text-xs"
                  />
                  <input
                    type="number"
                    placeholder="الأقصى"
                    value={filters.maxPrice || ''}
                    onChange={(e) => updateFilter('maxPrice', e.target.value)}
                    className="input-field !py-2 text-xs"
                  />
                </div>
              </div>

              {/* Wilaya + Commune */}
              <div className="space-y-1.5">
                <label className="font-bold text-white/55 block">الولاية والبلدية</label>
                <select
                  value={filters.wilaya || ''}
                  onChange={(e) => updateFilter('wilaya', e.target.value)}
                  className="input-field !py-2 text-xs"
                >
                  <option value="" className="bg-[#0a0a0a]">كل الولايات (58)</option>
                  {WILAYAS.map((w) => (
                    <option key={w} value={w} className="bg-[#0a0a0a]">{w}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="البلدية (اختياري)..."
                  value={filters.commune || ''}
                  onChange={(e) => updateFilter('commune', e.target.value)}
                  className="input-field !py-2 text-xs"
                />
              </div>

              {/* Distance Filter */}
              <div className="space-y-1.5 bg-cyan-950/20 p-2.5 rounded-xl border border-cyan-500/20">
                <label className="font-bold text-cyan-300 block">البحث حسب المسافة (كم)</label>
                <select
                  value={filters.userWilaya || ''}
                  onChange={(e) => updateFilter('userWilaya', e.target.value)}
                  className="input-field !py-2 text-xs"
                >
                  <option value="" className="bg-[#0a0a0a]">اختر ولايتك لحساب المسافة</option>
                  {WILAYAS.map((w) => (
                    <option key={w} value={w} className="bg-[#0a0a0a]">موقعي: {w}</option>
                  ))}
                </select>
                <select
                  value={filters.maxDistanceKm || ''}
                  onChange={(e) => updateFilter('maxDistanceKm', e.target.value)}
                  className="input-field !py-2 text-xs"
                  disabled={!filters.userWilaya}
                >
                  <option value="" className="bg-[#0a0a0a]">أي مسافة</option>
                  <option value="50" className="bg-[#0a0a0a]">أقل من 50 كم</option>
                  <option value="100" className="bg-[#0a0a0a]">أقل من 100 كم</option>
                  <option value="150" className="bg-[#0a0a0a]">أقل من 150 كم</option>
                  <option value="300" className="bg-[#0a0a0a]">أقل من 300 كم</option>
                </select>
              </div>

              {/* Condition, Origin, Warranty */}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="font-bold text-white/55 block">الحالة</label>
                  <select
                    value={filters.conditionGroup || ''}
                    onChange={(e) => updateFilter('conditionGroup', e.target.value as any)}
                    className="input-field !py-2 text-xs"
                  >
                    <option value="" className="bg-[#0a0a0a]">الكل</option>
                    <option value="جديد" className="bg-[#0a0a0a]">جديد</option>
                    <option value="مستعمل" className="bg-[#0a0a0a]">مستعمل</option>
                    <option value="مجدد" className="bg-[#0a0a0a]">مجدد</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-white/55 block">أصلي / بديل</label>
                  <select
                    value={filters.originType || ''}
                    onChange={(e) => updateFilter('originType', e.target.value as any)}
                    className="input-field !py-2 text-xs"
                  >
                    <option value="" className="bg-[#0a0a0a]">الكل</option>
                    <option value="أصلي" className="bg-[#0a0a0a]">أصلي (OEM)</option>
                    <option value="بديل" className="bg-[#0a0a0a]">بديل</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="font-bold text-white/55 block">الضمان</label>
                  <select
                    value={filters.warrantyFilter || ''}
                    onChange={(e) => updateFilter('warrantyFilter', e.target.value as any)}
                    className="input-field !py-2 text-xs"
                  >
                    <option value="" className="bg-[#0a0a0a]">الكل</option>
                    <option value="yes" className="bg-[#0a0a0a]">ضمان متوفر</option>
                    <option value="no" className="bg-[#0a0a0a]">بدون ضمان</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-white/55 block">نوع البائع</label>
                  <select
                    value={filters.sellerKind || ''}
                    onChange={(e) => updateFilter('sellerKind', e.target.value as any)}
                    className="input-field !py-2 text-xs"
                  >
                    <option value="" className="bg-[#0a0a0a]">الكل</option>
                    <option value="individual" className="bg-[#0a0a0a]">بائع فردي</option>
                    <option value="business" className="bg-[#0a0a0a]">محل / شركة</option>
                  </select>
                </div>
              </div>

              {/* Verified Only Toggle */}
              <label className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 cursor-pointer">
                <span className="font-black text-emerald-300 flex items-center gap-1.5">
                  <BadgeCheck size={15} />
                  <span>بائع موثق فقط</span>
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(filters.verifiedOnly)}
                  onChange={(e) => updateFilter('verifiedOnly', e.target.checked)}
                  className="w-4 h-4 accent-emerald-500"
                />
              </label>

              <button
                type="button"
                onClick={resetFilters}
                className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/75 font-bold border border-white/10"
              >
                إعادة ضبط جميع الفلاتر
              </button>
            </div>

            {showMobileFilters && (
              <button
                type="button"
                onClick={() => setShowMobileFilters(false)}
                className="w-full py-3 rounded-2xl bg-amber-500 text-slate-950 font-black text-sm"
              >
                عرض النتائج ({displayedParts.length})
              </button>
            )}
          </aside>

          {/* Listings Grid */}
          <div className="lg:col-span-9">
            {displayedParts.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                {displayedParts.map((part) => (
                  <PartCard
                    key={part.id}
                    part={part}
                    userWilaya={filters.userWilaya}
                    isFavorite={favoriteIds.includes(part.id)}
                    onToggleFavorite={handleToggleFav}
                    isFr={isFr}
                  />
                ))}
              </div>
            ) : (
              <div className="glass-card border border-white/10 p-10 text-center space-y-5">
                <div className="w-16 h-16 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-400">
                  <FileQuestion size={30} />
                </div>
                <div className="space-y-1.5 max-w-md mx-auto">
                  <h3 className="text-lg font-black text-white">{t.noResultsTitle}</h3>
                  <p className="text-xs text-white/60">
                    {isFr
                      ? 'Aucune annonce réelle ne correspond pour le moment. Publiez votre pièce ou créez une demande.'
                      : 'لا نعرض نتائج وهمية أبداً. يمكنك نشر أول إعلان لهذه القطعة أو إرسال طلب قطعة غير متوفرة ليصلك عرض من المحلات.'}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-3">
                  <Link
                    to="/parts/requests"
                    className="px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2"
                  >
                    <FileQuestion size={16} />
                    <span>{t.requestPartCta}</span>
                  </Link>
                  <Link
                    to="/parts/post"
                    className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs sm:text-sm"
                  >
                    {t.postPart}
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
