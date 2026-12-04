import React, { useState } from 'react';
import { Bot, Sparkles, Search, Loader2, Wand2, ShieldAlert } from 'lucide-react';
import { SparePart, PartSearchFilters } from '../../types/parts';
import { parsePartQueryLocally, rankRealParts } from '../../utils/partsSmartSearch';
import { usePartsLang } from '../../hooks/usePartsLang';
import { toast } from 'sonner';

interface PartsSmartSearchBarProps {
  allParts: SparePart[];
  onSmartSearchApplied: (payload: {
    filters: Partial<PartSearchFilters>;
    rankedParts: SparePart[];
    summary: string;
    explainReason: string;
    usedAi: boolean;
  }) => void;
}

const EXAMPLE_QUERIES_AR = [
  'نحتاج موتور 1.5 dCi تاع كليو 4 مستعمل ونظيف ما يفوتش 18 مليون وقريب لسوق أهراس',
  'رادياتور تاع بيجو 208 1.6 HDi جديد أصلي في سطيف',
  'بلاكات فران هيونداي أكسنت أصلية مع الضمان',
];

const EXAMPLE_QUERIES_FR = [
  'Moteur 1.5 dCi Clio 4 occasion propre max 18 millions près de Souk Ahras',
  'Radiateur Peugeot 208 1.6 HDi neuf origine à Sétif',
  'Plaquettes de frein Hyundai Accent OEM avec garantie',
];

export default function PartsSmartSearchBar({ allParts, onSmartSearchApplied }: PartsSmartSearchBarProps) {
  const { t, isFr } = usePartsLang();
  const [queryText, setQueryText] = useState('');
  const [loading, setLoading] = useState(false);

  const runSearch = async (override?: string) => {
    const q = (override !== undefined ? override : queryText).trim();
    if (!q) {
      toast.error(isFr ? 'Veuillez saisir votre recherche' : 'اكتب اسم القطعة أو مواصفاتها أولاً');
      return;
    }

    setLoading(true);
    const localParsed = parsePartQueryLocally(q);

    try {
      const partsSummary = allParts
        .filter((p) => p.status !== 'sold')
        .slice(0, 60)
        .map((p) => ({
          id: p.id,
          partName: p.partName,
          categoryId: p.categoryId,
          brand: p.brand,
          model: p.model,
          yearFrom: p.yearFrom,
          yearTo: p.yearTo,
          engineType: p.engineType,
          oemNumber: p.oemNumber || '',
          condition: p.condition,
          originType: p.originType,
          qualityGrade: p.qualityGrade,
          hasWarranty: p.hasWarranty,
          price: p.price,
          wilaya: p.wilaya,
          commune: p.commune,
          isVerifiedSeller: p.isVerifiedSeller,
        }));

      const res = await fetch('/api/gemini/parts-smart-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q, partsSummary }),
      });

      if (res.ok) {
        const aiData = await res.json();
        const rawF = aiData.extractedFilters || {};
        const mergedFilters: Partial<PartSearchFilters> = {
          categoryId: rawF.categoryId || localParsed.filters.categoryId || '',
          q: rawF.partKeywords || localParsed.partKeywords || '',
          brand: rawF.brand || localParsed.filters.brand || '',
          model: rawF.model || localParsed.filters.model || '',
          year: rawF.year ? String(rawF.year) : localParsed.filters.year || '',
          engineType: rawF.engineType || localParsed.filters.engineType || '',
          oemNumber: rawF.oemNumber || localParsed.filters.oemNumber || '',
          exactCondition: rawF.condition || localParsed.filters.exactCondition || '',
          originType: rawF.originType || localParsed.filters.originType || '',
          minPrice: rawF.minPrice ? String(rawF.minPrice) : localParsed.filters.minPrice || '',
          maxPrice: rawF.maxPrice ? String(rawF.maxPrice) : localParsed.filters.maxPrice || '',
          wilaya: rawF.wilaya || localParsed.filters.wilaya || '',
          userWilaya: rawF.nearWilaya || localParsed.nearWilaya || '',
          maxDistanceKm: rawF.nearWilaya || localParsed.nearWilaya ? '150' : '',
          warrantyFilter: localParsed.filters.warrantyFilter || '',
          verifiedOnly: localParsed.filters.verifiedOnly || false,
          sortBy: rawF.nearWilaya || localParsed.nearWilaya ? 'nearest' : 'best_match',
        };

        const ranked = rankRealParts(allParts, mergedFilters as PartSearchFilters, aiData.rankedIds || []);

        onSmartSearchApplied({
          filters: mergedFilters,
          rankedParts: ranked,
          summary: aiData.matchSummary || localParsed.summary,
          explainReason:
            aiData.explainReason ||
            (ranked.length > 0
              ? `تم العثور على ${ranked.length} قطعة حقيقية مطابقة في قاعدة البيانات وترتيبها حسب المواصفات والسعر والموقع.`
              : 'لم يتم العثور على إعلان حقيقي مطابق حالياً في قاعدة البيانات.'),
          usedAi: true,
        });
        setLoading(false);
        return;
      }
    } catch (err) {
      console.warn('Parts smart search local fallback:', err);
    }

    // Strict local database retrieval fallback (never invents listings!)
    const rankedLocal = rankRealParts(allParts, localParsed.filters as PartSearchFilters);
    onSmartSearchApplied({
      filters: {
        ...localParsed.filters,
        q: localParsed.partKeywords,
      },
      rankedParts: rankedLocal,
      summary: localParsed.summary,
      explainReason:
        rankedLocal.length > 0
          ? `تمت مطابقة ${rankedLocal.length} إعلان حقيقي في قاعدة البيانات وترتيبها حسب التطابق والسعر والموقع.`
          : 'لا توجد حالياً إعلانات حقيقية تطابق هذا الطلب بدقة — يمكنك نشر طلب قطعة غير متوفرة ليراسلك البائعون.',
      usedAi: false,
    });
    setLoading(false);
  };

  const examples = isFr ? EXAMPLE_QUERIES_FR : EXAMPLE_QUERIES_AR;

  return (
    <div className="glass-card border border-amber-500/35 bg-gradient-to-br from-[#131922] via-[#0c1219] to-[#1a1408] p-5 sm:p-6 space-y-4 shadow-[0_12px_40px_rgba(245,158,11,0.12)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 flex items-center justify-center text-slate-950 shadow-lg shrink-0">
            <Bot size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-white">
                {isFr ? 'Recherche Intelligente IA (AR / Darja / FR)' : 'محرك البحث الذكي لقطع الغيار (عربي / دارجة / فرنسية)'}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 flex items-center gap-1">
                <Sparkles size={11} />
                {isFr ? '100% Annonces Réelles' : 'نتائج حقيقية من قاعدة البيانات فقط'}
              </span>
            </div>
            <p className="text-xs text-white/60">
              {isFr
                ? 'Décrivez la pièce souhaitée librement : pièce, moteur, modèle, état, budget et wilaya.'
                : 'اكتب طلبك بطبيعتك وسيقوم الذكاء الاصطناعي بتحويله لفلاتر دقيقة وترتيب الإعلانات الحقيقية فقط.'}
            </p>
          </div>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          runSearch();
        }}
        className="flex flex-col sm:flex-row gap-3"
      >
        <div className="flex-1 relative">
          <Search
            className={`absolute ${isFr ? 'left-4' : 'right-4'} top-1/2 -translate-y-1/2 text-amber-400/70`}
            size={20}
          />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={t.searchPlaceholder}
            className={`w-full bg-black/55 border border-white/15 focus:border-amber-500 rounded-2xl py-3.5 ${
              isFr ? 'pl-12 pr-4' : 'pr-12 pl-4'
            } text-sm sm:text-base text-white outline-none transition-all`}
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 whitespace-nowrap min-w-[180px] disabled:opacity-60 transition-all shadow-lg shadow-amber-500/20"
        >
          {loading ? <Loader2 size={18} className="animate-spin" /> : <Wand2 size={18} />}
          <span>{loading ? (isFr ? 'Analyse en cours...' : 'جاري التحليل...') : isFr ? 'Rechercher par IA' : 'بحث ذكي عن القطعة'}</span>
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="text-white/45 font-bold">{isFr ? 'Exemples :' : 'أمثلة جاهزة:'}</span>
        {examples.map((ex, i) => (
          <button
            key={i}
            type="button"
            onClick={() => {
              setQueryText(ex);
              runSearch(ex);
            }}
            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-amber-500/15 border border-white/10 hover:border-amber-500/40 text-white/75 hover:text-amber-300 transition-all text-right"
          >
            {ex}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1.5 text-[10px] text-white/45">
        <ShieldAlert size={12} className="text-emerald-400 shrink-0" />
        <span>
          {isFr
            ? 'Zéro invention : le moteur n’affiche que les annonces réellement publiées par les vendeurs.'
            : 'ضمان المصداقية: لا يختلق الذكاء الاصطناعي أي إعلانات أو أسعار وهمية، والنتائج مأخوذة حصرياً من قاعدة البيانات الحقيقية.'}
        </span>
      </div>
    </div>
  );
}
