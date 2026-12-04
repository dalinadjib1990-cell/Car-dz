import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, Bot, Search, Loader2, Wand2 } from 'lucide-react';
import { Ad } from '../types';
import { getAdOriginCountry } from '../constants/data';
import {
  SmartSearchFilters,
  SmartSearchResult,
  parseQueryLocally,
  applyAllSearchFilters,
  scoreAndPickBestAd,
} from '../utils/smartSearchEngine';
import { toast } from 'sonner';

interface SmartSearchAssistantProps {
  allAds: Ad[];
  initialQuery?: string;
  autoRun?: boolean;
  onSmartResult: (result: SmartSearchResult, rawQuery: string) => void;
}

const EXAMPLE_PROMPTS = [
  'أريد رينو سيمبول أو كليو 4 ديزل 1.5 في سطيف ماشية أقل من 200 ألف بسعر تحت 220 مليون',
  'سيارة ألمانية أوتوماتيك نظيفة من سنة 2016 فما فوق',
  'سيارة اقتصادية للزوالي في العاصمة بسعر بين 100 و 150 مليون',
];

export default function SmartSearchAssistant({
  allAds,
  initialQuery = '',
  autoRun = false,
  onSmartResult,
}: SmartSearchAssistantProps) {
  const [queryText, setQueryText] = useState(initialQuery);
  const [searching, setSearching] = useState(false);
  const autoRanRef = useRef(false);

  useEffect(() => {
    if (initialQuery && !queryText) {
      setQueryText(initialQuery);
    }
  }, [initialQuery]);

  useEffect(() => {
    if (autoRun && initialQuery.trim() && allAds.length > 0 && !autoRanRef.current) {
      autoRanRef.current = true;
      runSmartSearch(initialQuery);
    }
  }, [autoRun, initialQuery, allAds.length]);

  const runSmartSearch = async (overrideText?: string) => {
    const q = (overrideText !== undefined ? overrideText : queryText).trim();
    if (!q) {
      toast.error('اكتب مواصفات السيارة التي تبحث عنها أولاً');
      return;
    }

    setSearching(true);
    const localFilters = parseQueryLocally(q);

    try {
      const adsSummary = allAds.slice(0, 45).map((ad) => ({
        id: ad.id,
        title: ad.title,
        brand: ad.brand,
        model: ad.model,
        year: ad.year,
        price: ad.price,
        mileage: ad.mileage,
        fuelType: ad.fuelType,
        engine: ad.engine,
        gearbox: ad.gearbox,
        wilaya: ad.wilaya,
        originCountry: getAdOriginCountry(ad.brand, ad.originCountry),
        condition: ad.condition,
        engineRating: ad.engineRating,
        bodyRating: ad.bodyRating,
        oilConsumption: ad.oilConsumption,
        overheats: ad.overheats,
        repairsCount: (ad.repairs || []).length,
        status: ad.status,
      }));

      const res = await fetch('/api/gemini/smart-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q, adsSummary }),
      });

      if (res.ok) {
        const aiData = await res.json();
        const aiFiltersRaw = aiData.extractedFilters || {};
        const mergedFilters: SmartSearchFilters = {
          brand: aiFiltersRaw.brand || localFilters.brand || '',
          model: aiFiltersRaw.model || localFilters.model || '',
          wilaya: aiFiltersRaw.wilaya || localFilters.wilaya || '',
          originCountry: aiFiltersRaw.originCountry || localFilters.originCountry || '',
          fuelType: aiFiltersRaw.fuelType || localFilters.fuelType || '',
          engine: aiFiltersRaw.engine || localFilters.engine || '',
          gearbox: aiFiltersRaw.gearbox || localFilters.gearbox || '',
          minYear: aiFiltersRaw.minYear ? String(aiFiltersRaw.minYear) : localFilters.minYear || '',
          maxYear: aiFiltersRaw.maxYear ? String(aiFiltersRaw.maxYear) : localFilters.maxYear || '',
          minPrice: aiFiltersRaw.minPrice ? String(aiFiltersRaw.minPrice) : localFilters.minPrice || '',
          maxPrice: aiFiltersRaw.maxPrice ? String(aiFiltersRaw.maxPrice) : localFilters.maxPrice || '',
          minMileage: aiFiltersRaw.minMileage ? String(aiFiltersRaw.minMileage) : localFilters.minMileage || '',
          maxMileage: aiFiltersRaw.maxMileage ? String(aiFiltersRaw.maxMileage) : localFilters.maxMileage || '',
          q: aiFiltersRaw.keywords || '',
        };

        const filtered = applyAllSearchFilters(allAds, mergedFilters);
        const fallbackScored = scoreAndPickBestAd(filtered, allAds, q, mergedFilters);

        const aiBestAd = aiData.bestAdId ? allAds.find((a) => a.id === aiData.bestAdId) || null : null;
        const chosenBest = aiBestAd || fallbackScored.bestAd;

        onSmartResult(
          {
            extractedFilters: mergedFilters,
            bestAd: chosenBest,
            bestMatchScore: Number(aiData.bestMatchScore) || fallbackScored.score,
            bestMatchReason: aiData.bestMatchReason || fallbackScored.reason,
            summary: aiData.summary || 'تم تحليل طلبك بالمساعد الذكي وتطبيق الفلاتر الدقيقة.',
            rankedAds: filtered.length > 0 ? filtered : fallbackScored.ranked,
            usedAi: true,
          },
          q
        );
        toast.success('قام المساعد الذكي بتحليل طلبك واختيار أفضل سيارة لك!');
        setSearching(false);
        return;
      }
    } catch (err) {
      console.warn('AI smart search fallback:', err);
    }

    // Deterministic smart local fallback if Gemini is rate-limited/unavailable
    const filtered = applyAllSearchFilters(allAds, localFilters);
    const scored = scoreAndPickBestAd(filtered, allAds, q, localFilters);

    onSmartResult(
      {
        extractedFilters: localFilters,
        bestAd: scored.bestAd,
        bestMatchScore: scored.score,
        bestMatchReason: scored.reason,
        summary:
          filtered.length > 0
            ? `تم العثور على ${filtered.length} سيارة مطابقة بدقة لمعايير بحثك.`
            : 'لم تتطابق جميع الشروط حرفياً، لكننا اخترنا لك أقرب وأفضل خيار متاح حالياً.',
        rankedAds: filtered.length > 0 ? filtered : scored.ranked,
        usedAi: false,
      },
      q
    );
    toast.success('تمت الفلترة الذكية واختيار أفضل خيار متاح');
    setSearching(false);
  };

  return (
    <div className="glass-card border border-brand-green/35 bg-gradient-to-br from-emerald-950/40 via-slate-900/70 to-cyan-950/30 p-5 sm:p-6 space-y-4 shadow-[0_10px_40px_rgba(0,102,51,0.18)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-brand-green to-cyan-500 flex items-center justify-center shadow-lg shadow-brand-green/25 shrink-0">
            <Bot size={22} className="text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-white">المساعد الذكي للبحث والفلترة الدقيقة</h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 flex items-center gap-1">
                <Sparkles size={11} />
                يفهم الدارجة والفرنسية
              </span>
            </div>
            <p className="text-xs text-white/60">
              اكتب ما تريده بحرية (الولاية، السعر، الكيلومتراج، المحرك، السنة، بلد الصنع...) وسيبحث لك عن أفضل خيار ويعرض معلومات الاتصال فوراً.
            </p>
          </div>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          runSmartSearch();
        }}
        className="flex flex-col sm:flex-row gap-3"
      >
        <div className="flex-1 relative">
          <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-emerald-400/70" size={20} />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="مثال: بغيت كليو 4 ديزل 1.5 في سطيف ماشية قل من 200 ألف بسعر تحت 220 مليون..."
            className="w-full bg-black/50 border border-white/15 focus:border-brand-green rounded-2xl py-3.5 pr-12 pl-4 text-sm sm:text-base text-white outline-none transition-all"
          />
        </div>
        <button
          type="submit"
          disabled={searching}
          className="btn-primary !rounded-2xl flex items-center justify-center gap-2 whitespace-nowrap min-w-[175px] disabled:opacity-60"
        >
          {searching ? <Loader2 size={18} className="animate-spin" /> : <Wand2 size={18} />}
          <span>{searching ? 'جاري البحث الذكي...' : 'ابحث واختر الأفضل'}</span>
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="text-white/40 font-bold">جرّب كتابة:</span>
        {EXAMPLE_PROMPTS.map((ex, i) => (
          <button
            key={i}
            type="button"
            onClick={() => {
              setQueryText(ex);
              runSmartSearch(ex);
            }}
            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-emerald-500/15 border border-white/10 hover:border-emerald-500/35 text-white/75 hover:text-emerald-300 transition-all text-right"
          >
            {ex}
          </button>
        ))}
      </div>
    </div>
  );
}
