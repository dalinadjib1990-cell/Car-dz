import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Ad } from '../types';
import { AdCard } from '../components/AdCard';
import SmartSearchAssistant from '../components/SmartSearchAssistant';
import {
  Search as SearchIcon,
  Filter,
  X,
  Award,
  Phone,
  MapPin,
  Gauge,
  Calendar,
  Cpu,
  Globe,
  Sparkles,
  ExternalLink,
  CheckCircle2,
  User,
} from 'lucide-react';
import {
  BRANDS,
  MODELS,
  WILAYAS,
  FUEL_TYPES,
  ENGINES,
  GEARBOXES,
  ORIGIN_COUNTRIES,
  getAdOriginCountry,
} from '../constants/data';
import { cn } from '../lib/utils';
import { getStoredLocalAds, mergeAndDeduplicateAds } from '../utils/adUtils';
import {
  SmartSearchFilters,
  SmartSearchResult,
  applyAllSearchFilters,
  scoreAndPickBestAd,
} from '../utils/smartSearchEngine';

export default function Search() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [allAds, setAllAds] = useState<Ad[]>(getStoredLocalAds);
  const [loading, setLoading] = useState<boolean>(() => getStoredLocalAds().length === 0);
  const [showFilters, setShowFilters] = useState(false);
  const [smartResult, setSmartResult] = useState<SmartSearchResult | null>(null);
  const [revealBestPhone, setRevealBestPhone] = useState(false);

  const qParam = searchParams.get('q') || '';
  const brandParam = searchParams.get('brand') || '';
  const modelParam = searchParams.get('model') || '';
  const wilayaParam = searchParams.get('wilaya') || '';
  const originCountryParam = searchParams.get('originCountry') || '';
  const engineParam = searchParams.get('engine') || '';
  const gearboxParam = searchParams.get('gearbox') || '';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const priceRange = searchParams.get('priceRange') || '';
  const mileageRange = searchParams.get('mileageRange') || '';
  const minMileage = searchParams.get('minMileage') || '';
  const maxMileage = searchParams.get('maxMileage') || '';
  const fuelType = searchParams.get('fuelType') || '';
  const minYear = searchParams.get('minYear') || '';
  const maxYear = searchParams.get('maxYear') || '';

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value && value.trim()) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    if (key === 'brand') {
      next.delete('model');
    }
    setSearchParams(next);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(false);
    }, 1500);

    const unsubscribe = onSnapshot(
      collection(db, 'ads'),
      (snap) => {
        clearTimeout(timer);
        const fsAds = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Ad));
        setAllAds(mergeAndDeduplicateAds(fsAds));
        setLoading(false);
      },
      (err) => {
        console.warn('Firestore search notice:', err);
        setAllAds(getStoredLocalAds());
        setLoading(false);
      }
    );

    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  const ads = useMemo(() => {
    let effectiveMinPrice = minPrice;
    let effectiveMaxPrice = maxPrice;
    if (priceRange && !minPrice && !maxPrice) {
      const factor = 10000;
      const [minR, maxR] = priceRange.split('-').map(Number);
      if (minR) effectiveMinPrice = String(minR * factor);
      if (maxR) effectiveMaxPrice = String(maxR * factor);
    }

    let effectiveMinMileage = minMileage;
    let effectiveMaxMileage = maxMileage;
    if (mileageRange && !minMileage && !maxMileage) {
      if (mileageRange === '300000+') {
        effectiveMinMileage = '300000';
      } else if (mileageRange === '<100000') {
        effectiveMaxMileage = '99999';
      } else {
        const [minM, maxM] = mileageRange.split('-').map(Number);
        if (minM) effectiveMinMileage = String(minM);
        if (maxM) effectiveMaxMileage = String(maxM);
      }
    }

    const activeFilters: SmartSearchFilters = {
      q: qParam,
      brand: brandParam,
      model: modelParam,
      wilaya: wilayaParam,
      originCountry: originCountryParam,
      fuelType,
      engine: engineParam,
      gearbox: gearboxParam,
      minYear,
      maxYear,
      minPrice: effectiveMinPrice,
      maxPrice: effectiveMaxPrice,
      minMileage: effectiveMinMileage,
      maxMileage: effectiveMaxMileage,
    };

    return applyAllSearchFilters(allAds, activeFilters);
  }, [
    allAds,
    qParam,
    brandParam,
    modelParam,
    wilayaParam,
    originCountryParam,
    engineParam,
    gearboxParam,
    minPrice,
    maxPrice,
    priceRange,
    mileageRange,
    minMileage,
    maxMileage,
    fuelType,
    minYear,
    maxYear,
  ]);

  // Keep a fallback best option ready even for manual specialized filter queries
  const autoBestPick = useMemo(() => {
    if (smartResult?.bestAd) {
      return {
        ad: smartResult.bestAd,
        score: smartResult.bestMatchScore,
        reason: smartResult.bestMatchReason,
        summary: smartResult.summary,
        isAi: smartResult.usedAi,
      };
    }
    const hasAnyFilter = Boolean(
      qParam ||
        brandParam ||
        modelParam ||
        wilayaParam ||
        originCountryParam ||
        engineParam ||
        gearboxParam ||
        fuelType ||
        minPrice ||
        maxPrice ||
        priceRange ||
        mileageRange ||
        minMileage ||
        maxMileage ||
        minYear ||
        maxYear
    );
    if (!hasAnyFilter || ads.length === 0) return null;
    const scored = scoreAndPickBestAd(ads, allAds, qParam, {
      brand: brandParam,
      model: modelParam,
      wilaya: wilayaParam,
      originCountry: originCountryParam,
      fuelType,
      engine: engineParam,
      maxPrice,
      maxMileage,
    });
    if (!scored.bestAd) return null;
    return {
      ad: scored.bestAd,
      score: scored.score,
      reason: scored.reason,
      summary: `تمت تصفية ${ads.length} سيارة وترشيح الأفضل حسب شروطك.`,
      isAi: false,
    };
  }, [
    smartResult,
    ads,
    allAds,
    qParam,
    brandParam,
    modelParam,
    wilayaParam,
    originCountryParam,
    engineParam,
    gearboxParam,
    fuelType,
    minPrice,
    maxPrice,
    priceRange,
    mileageRange,
    minMileage,
    maxMileage,
    minYear,
    maxYear,
  ]);

  const handleSmartResult = (result: SmartSearchResult, rawQuery: string) => {
    setSmartResult(result);
    setRevealBestPhone(false);

    const next = new URLSearchParams();
    const f = result.extractedFilters;
    if (f.q) next.set('q', f.q);
    else if (rawQuery && !f.brand && !f.wilaya && !f.originCountry && !f.fuelType && !f.maxPrice) {
      next.set('q', rawQuery);
    }
    if (f.brand) next.set('brand', f.brand);
    if (f.model) next.set('model', f.model);
    if (f.wilaya) next.set('wilaya', f.wilaya);
    if (f.originCountry) next.set('originCountry', f.originCountry);
    if (f.fuelType) next.set('fuelType', f.fuelType);
    if (f.engine) next.set('engine', f.engine);
    if (f.gearbox) next.set('gearbox', f.gearbox);
    if (f.minYear) next.set('minYear', f.minYear);
    if (f.maxYear) next.set('maxYear', f.maxYear);
    if (f.minPrice) next.set('minPrice', f.minPrice);
    if (f.maxPrice) next.set('maxPrice', f.maxPrice);
    if (f.minMileage) next.set('minMileage', f.minMileage);
    if (f.maxMileage) next.set('maxMileage', f.maxMileage);

    setSearchParams(next);
  };

  const resetAllFilters = () => {
    setSmartResult(null);
    setRevealBestPhone(false);
    setSearchParams({});
  };

  const availableModels = brandParam && MODELS[brandParam] ? MODELS[brandParam] : [];

  return (
    <div className="max-w-7xl mx-auto px-4 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tighter">البحث المتخصص والذكي</h1>
          <p className="text-white/50 text-sm mt-1">
            فلترة دقيقة حسب الولاية، المسافة، الماركة، الموديل، المحرك، السنة، السعر، وبلد التصنيع • ({ads.length} سيارة مطابقة)
          </p>
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className="flex items-center justify-center gap-2 btn-secondary lg:hidden"
        >
          <Filter size={18} />
          الفلاتر المتخصصة
        </button>
      </div>

      {/* Smart AI Search Assistant */}
      <SmartSearchAssistant
        allAds={allAds}
        initialQuery={qParam}
        autoRun={searchParams.get('smart') === '1'}
        onSmartResult={handleSmartResult}
      />

      {/* Best Option Recommendation + Direct Seller Contact Info */}
      {autoBestPick && (
        <div className="glass-card border-2 border-emerald-500/45 bg-gradient-to-br from-emerald-950/50 via-[#0d141b] to-cyan-950/35 p-5 sm:p-6 space-y-5 shadow-[0_0_40px_rgba(16,185,129,0.18)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                <Award size={22} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm sm:text-base font-black text-emerald-300">
                    أفضل خيار مناسب لبحثك
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-500 text-slate-950">
                    نسبة التطابق {autoBestPick.score}%
                  </span>
                  {autoBestPick.isAi && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/35 flex items-center gap-1">
                      <Sparkles size={10} /> اختيار الذكاء الاصطناعي
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-300 mt-0.5">{autoBestPick.reason}</p>
              </div>
            </div>

            <Link
              to={`/ad/${autoBestPick.ad.id}`}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black text-white flex items-center gap-1.5 transition-all"
            >
              <span>عرض الصور والتفاصيل</span>
              <ExternalLink size={14} />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <Link
              to={`/ad/${autoBestPick.ad.id}`}
              className="md:col-span-4 aspect-video rounded-2xl overflow-hidden border border-white/15 block group"
            >
              <img
                src={
                  autoBestPick.ad.images?.[0] ||
                  'https://images.unsplash.com/photo-1494976388531-d1058494cdd8?auto=format&fit=crop&q=80&w=800'
                }
                alt={autoBestPick.ad.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            </Link>

            <div className="md:col-span-5 space-y-3">
              <div>
                <h3 className="text-xl font-black text-white">{autoBestPick.ad.title}</h3>
                <p className="text-2xl font-black text-emerald-400 mt-1">
                  {autoBestPick.ad.price?.toLocaleString()} دج
                  <span className="text-xs text-slate-300 font-bold mr-2">
                    ({Math.round((autoBestPick.ad.price || 0) / 10000)} مليون سنتيم)
                  </span>
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <div className="bg-black/35 px-2.5 py-1.5 rounded-lg border border-white/10 flex items-center gap-1.5">
                  <MapPin size={13} className="text-emerald-400 shrink-0" />
                  <span className="truncate">{autoBestPick.ad.wilaya || 'الجزائر'}</span>
                </div>
                <div className="bg-black/35 px-2.5 py-1.5 rounded-lg border border-white/10 flex items-center gap-1.5">
                  <Calendar size={13} className="text-cyan-400 shrink-0" />
                  <span>{autoBestPick.ad.year}</span>
                </div>
                <div className="bg-black/35 px-2.5 py-1.5 rounded-lg border border-white/10 flex items-center gap-1.5">
                  <Gauge size={13} className="text-amber-400 shrink-0" />
                  <span className="truncate">{autoBestPick.ad.mileage?.toLocaleString() || '---'} كم</span>
                </div>
                <div className="bg-black/35 px-2.5 py-1.5 rounded-lg border border-white/10 flex items-center gap-1.5">
                  <Cpu size={13} className="text-purple-400 shrink-0" />
                  <span className="truncate">{autoBestPick.ad.engine || autoBestPick.ad.fuelType}</span>
                </div>
                <div className="bg-black/35 px-2.5 py-1.5 rounded-lg border border-white/10 flex items-center gap-1.5 col-span-2 sm:col-span-2">
                  <Globe size={13} className="text-emerald-400 shrink-0" />
                  <span>تصنيع: {getAdOriginCountry(autoBestPick.ad.brand, autoBestPick.ad.originCountry)}</span>
                </div>
              </div>
            </div>

            {/* Seller Contact Box on Best Option */}
            <div className="md:col-span-3 bg-black/45 rounded-2xl p-4 border border-emerald-500/30 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 flex items-center justify-center text-emerald-300 shrink-0">
                  <User size={18} />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] text-slate-400 font-bold">معلومات اتصال البائع</p>
                  <p className="text-sm font-black text-white truncate">{autoBestPick.ad.sellerName || 'البائع'}</p>
                </div>
              </div>

              {autoBestPick.ad.showPhone !== false && autoBestPick.ad.sellerPhone ? (
                revealBestPhone ? (
                  <a
                    href={`tel:${autoBestPick.ad.sellerPhone}`}
                    className="w-full py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 transition-all"
                  >
                    <Phone size={15} />
                    <span dir="ltr">{autoBestPick.ad.sellerPhone}</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setRevealBestPhone(true)}
                    className="w-full py-2.5 px-3 rounded-xl bg-brand-green hover:bg-brand-green/90 text-white font-black text-xs flex items-center justify-center gap-2 transition-all"
                  >
                    <Phone size={15} />
                    <span>إظهار رقم الهاتف ({autoBestPick.ad.sellerPhone.slice(0, 4)}...)</span>
                  </button>
                )
              ) : (
                <div className="text-xs text-slate-400 bg-white/5 rounded-xl p-2 text-center">
                  الرقم مخفي — تواصل عبر المراسلة في الإعلان
                </div>
              )}

              <Link
                to={`/ad/${autoBestPick.ad.id}`}
                className="w-full py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
              >
                <CheckCircle2 size={14} className="text-emerald-400" />
                <span>الدخول للمنشور</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 lg:gap-10">
        {/* Specialized Filters Sidebar */}
        <aside
          className={cn(
            'lg:block space-y-6',
            showFilters ? 'fixed inset-0 z-[60] bg-[#0a0a0a]/95 backdrop-blur-md p-6 overflow-y-auto' : 'hidden'
          )}
        >
          <div className="flex items-center justify-between lg:hidden pb-2 border-b border-white/10">
            <h2 className="text-xl font-black">فلاتر البحث المتخصصة</h2>
            <button onClick={() => setShowFilters(false)} className="p-2 rounded-lg bg-white/10">
              <X size={20} />
            </button>
          </div>

          <div className="glass-card p-5 space-y-5 border border-white/10">
            {/* Free text keyword */}
            <div className="space-y-2">
              <h4 className="font-bold text-xs uppercase tracking-widest text-white/50">كلمات مفتاحية</h4>
              <input
                type="text"
                placeholder="مثال: نظيفة، بواط أوتوماتيك، أول يد..."
                value={qParam}
                onChange={(e) => updateParam('q', e.target.value)}
                className="input-field !py-2.5 text-sm"
              />
            </div>

            {/* Origin Country */}
            <div className="space-y-2">
              <h4 className="font-bold text-xs uppercase tracking-widest text-white/50">بلد التصنيع (المنشأ)</h4>
              <select
                value={originCountryParam}
                onChange={(e) => updateParam('originCountry', e.target.value)}
                className="input-field appearance-none !py-2.5 text-sm"
              >
                <option value="" className="bg-[#0a0a0a]">كل البلدان</option>
                {ORIGIN_COUNTRIES.map((c) => (
                  <option key={c} value={c} className="bg-[#0a0a0a]">{c}</option>
                ))}
              </select>
            </div>

            {/* Brand */}
            <div className="space-y-2">
              <h4 className="font-bold text-xs uppercase tracking-widest text-white/50">الماركة (النوع)</h4>
              <select
                value={brandParam}
                onChange={(e) => updateParam('brand', e.target.value)}
                className="input-field appearance-none !py-2.5 text-sm"
              >
                <option value="" className="bg-[#0a0a0a]">كل الماركات</option>
                {BRANDS.map((b) => (
                  <option key={b} value={b} className="bg-[#0a0a0a]">{b}</option>
                ))}
              </select>
            </div>

            {/* Model */}
            <div className="space-y-2">
              <h4 className="font-bold text-xs uppercase tracking-widest text-white/50">الموديل</h4>
              {availableModels.length > 0 ? (
                <select
                  value={modelParam}
                  onChange={(e) => updateParam('model', e.target.value)}
                  className="input-field appearance-none !py-2.5 text-sm"
                >
                  <option value="" className="bg-[#0a0a0a]">كل موديلات {brandParam}</option>
                  {availableModels.map((m) => (
                    <option key={m} value={m} className="bg-[#0a0a0a]">{m}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  placeholder="مثال: Clio 4, Golf 7, Symbol..."
                  value={modelParam}
                  onChange={(e) => updateParam('model', e.target.value)}
                  className="input-field !py-2.5 text-sm"
                />
              )}
            </div>

            {/* Wilaya */}
            <div className="space-y-2">
              <h4 className="font-bold text-xs uppercase tracking-widest text-white/50">الولاية</h4>
              <select
                value={wilayaParam}
                onChange={(e) => updateParam('wilaya', e.target.value)}
                className="input-field appearance-none !py-2.5 text-sm"
              >
                <option value="" className="bg-[#0a0a0a]">كل الولايات</option>
                {WILAYAS.map((w) => (
                  <option key={w} value={w} className="bg-[#0a0a0a]">{w}</option>
                ))}
              </select>
            </div>

            {/* Engine & Fuel & Gearbox */}
            <div className="grid grid-cols-1 gap-4">
              <div className="space-y-2">
                <h4 className="font-bold text-xs uppercase tracking-widest text-white/50">نوع المحرك</h4>
                <select
                  value={engineParam}
                  onChange={(e) => updateParam('engine', e.target.value)}
                  className="input-field appearance-none !py-2.5 text-sm"
                >
                  <option value="" className="bg-[#0a0a0a]">كل المحركات</option>
                  {ENGINES.map((eng) => (
                    <option key={eng} value={eng} className="bg-[#0a0a0a]">{eng}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <h4 className="font-bold text-xs uppercase tracking-widest text-white/50">نوع الوقود</h4>
                <select
                  value={fuelType}
                  onChange={(e) => updateParam('fuelType', e.target.value)}
                  className="input-field appearance-none !py-2.5 text-sm"
                >
                  <option value="" className="bg-[#0a0a0a]">كل أنواع الوقود</option>
                  {FUEL_TYPES.map((f) => (
                    <option key={f} value={f} className="bg-[#0a0a0a]">{f}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <h4 className="font-bold text-xs uppercase tracking-widest text-white/50">علبة السرعة</h4>
                <select
                  value={gearboxParam}
                  onChange={(e) => updateParam('gearbox', e.target.value)}
                  className="input-field appearance-none !py-2.5 text-sm"
                >
                  <option value="" className="bg-[#0a0a0a]">الكل</option>
                  {GEARBOXES.map((g) => (
                    <option key={g} value={g} className="bg-[#0a0a0a]">{g}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Price Range & Exact DZD */}
            <div className="space-y-2">
              <h4 className="font-bold text-xs uppercase tracking-widest text-white/50">السعر (مليون سنتيم)</h4>
              <select
                value={priceRange}
                onChange={(e) => updateParam('priceRange', e.target.value)}
                className="input-field appearance-none !py-2.5 text-sm"
              >
                <option value="" className="bg-[#0a0a0a]">كل الأسعار</option>
                <option value="20-50" className="bg-[#0a0a0a]">20 - 50 مليون</option>
                <option value="50-80" className="bg-[#0a0a0a]">50 - 80 مليون</option>
                <option value="80-120" className="bg-[#0a0a0a]">80 - 120 مليون</option>
                <option value="120-160" className="bg-[#0a0a0a]">120 - 160 مليون</option>
                <option value="160-200" className="bg-[#0a0a0a]">160 - 200 مليون</option>
                <option value="200-250" className="bg-[#0a0a0a]">200 - 250 مليون</option>
                <option value="250-300" className="bg-[#0a0a0a]">250 - 300 مليون</option>
                <option value="300" className="bg-[#0a0a0a]">أكثر من 300 مليون</option>
              </select>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <input
                  type="number"
                  placeholder="من (دج)"
                  value={minPrice}
                  onChange={(e) => updateParam('minPrice', e.target.value)}
                  className="input-field !py-2 text-xs"
                />
                <input
                  type="number"
                  placeholder="إلى (دج)"
                  value={maxPrice}
                  onChange={(e) => updateParam('maxPrice', e.target.value)}
                  className="input-field !py-2 text-xs"
                />
              </div>
            </div>

            {/* Mileage Preset + Exact */}
            <div className="space-y-2">
              <h4 className="font-bold text-xs uppercase tracking-widest text-white/50">المسافة المقطوعة (كم)</h4>
              <select
                value={mileageRange}
                onChange={(e) => updateParam('mileageRange', e.target.value)}
                className="input-field appearance-none !py-2.5 text-sm"
              >
                <option value="" className="bg-[#0a0a0a]">كل المسافات</option>
                <option value="<100000" className="bg-[#0a0a0a]">أقل من 100 ألف كم</option>
                <option value="100000-200000" className="bg-[#0a0a0a]">100 ألف - 200 ألف كم</option>
                <option value="200000-300000" className="bg-[#0a0a0a]">200 ألف - 300 ألف كم</option>
                <option value="300000+" className="bg-[#0a0a0a]">أكثر من 300 ألف كم</option>
              </select>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <input
                  type="number"
                  placeholder="من (كم)"
                  value={minMileage}
                  onChange={(e) => updateParam('minMileage', e.target.value)}
                  className="input-field !py-2 text-xs"
                />
                <input
                  type="number"
                  placeholder="أقصى (كم)"
                  value={maxMileage}
                  onChange={(e) => updateParam('maxMileage', e.target.value)}
                  className="input-field !py-2 text-xs"
                />
              </div>
            </div>

            {/* Year Range */}
            <div className="space-y-2">
              <h4 className="font-bold text-xs uppercase tracking-widest text-white/50">سنة التصنيع</h4>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  placeholder="من سنة"
                  value={minYear}
                  onChange={(e) => updateParam('minYear', e.target.value)}
                  className="input-field !py-2 text-xs"
                />
                <input
                  type="number"
                  placeholder="إلى سنة"
                  value={maxYear}
                  onChange={(e) => updateParam('maxYear', e.target.value)}
                  className="input-field !py-2 text-xs"
                />
              </div>
            </div>

            <button
              onClick={resetAllFilters}
              className="w-full py-3 bg-white/5 hover:bg-white/10 text-white/60 hover:text-white rounded-xl font-bold text-xs transition-all border border-white/10"
            >
              إعادة ضبط جميع الفلاتر
            </button>
          </div>

          {showFilters && (
            <button onClick={() => setShowFilters(false)} className="w-full btn-primary mt-4">
              عرض {ads.length} نتيجة
            </button>
          )}
        </aside>

        {/* Results Grid */}
        <div className="lg:col-span-3 space-y-6">
          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-2 xl:grid-cols-3 gap-4 md:gap-6">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="glass-card aspect-[16/20] animate-pulse"></div>
              ))}
            </div>
          ) : ads.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-2 xl:grid-cols-3 gap-4 md:gap-6">
              {ads.map((ad) => (
                <AdCard key={ad.id} ad={ad} />
              ))}
            </div>
          ) : (
            <div className="text-center py-24 glass-card space-y-4">
              <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center mx-auto">
                <SearchIcon size={32} className="text-white/20" />
              </div>
              <p className="text-white/50 font-bold">لم نجد أي سيارة تطابق جميع هذه الشروط حرفياً</p>
              <button onClick={resetAllFilters} className="text-brand-green font-bold hover:underline">
                إعادة ضبط البحث وعرض كل السيارات
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
