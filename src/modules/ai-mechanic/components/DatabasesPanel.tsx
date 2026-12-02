import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Trash2,
  BookOpen,
  Cpu,
  Coins,
  Edit3,
  Check,
  X,
} from 'lucide-react';
import { DtcDefinition, GlossaryTerm, PartPriceEntry, PartQuality } from '../types';
import {
  getAllDtcs,
  resolveDtcDefinition,
  saveCustomDtc,
  deleteCustomDtc,
} from '../data/dtcDatabase';
import {
  loadGlossary,
  saveGlossaryTerm,
  deleteGlossaryTerm,
} from '../data/glossaryDatabase';
import {
  loadPricingDatabase,
  savePriceEntry,
  deletePriceEntry,
} from '../data/pricingDatabase';
import { WILAYAS } from '../../../constants/data';
import { toast } from 'sonner';
import { cn } from '../../../lib/utils';

type DbSubTab = 'dtcs' | 'glossary' | 'pricing';

interface DatabasesPanelProps {
  initialTab?: DbSubTab;
  onUseDtcInScan?: (code: string) => void;
}

export default function DatabasesPanel({
  initialTab = 'dtcs',
  onUseDtcInScan,
}: DatabasesPanelProps) {
  const [activeTab, setActiveTab] = useState<DbSubTab>(initialTab);

  // === DTC State ===
  const [dtcs, setDtcs] = useState<DtcDefinition[]>(() => getAllDtcs());
  const [dtcSearch, setDtcSearch] = useState('');
  const [dtcSystemFilter, setDtcSystemFilter] = useState('');
  const [showDtcForm, setShowDtcForm] = useState(false);
  const [dtcForm, setDtcForm] = useState({
    code: '',
    titleAr: '',
    titleDarija: '',
    titleFr: '',
    system: 'السحب والوقود',
    manufacturer: '',
    severityDefault: 2 as 1 | 2 | 3 | 4,
    commonCauses: '',
    relatedParts: '',
  });

  // === Glossary State ===
  const [glossary, setGlossary] = useState<GlossaryTerm[]>(() => loadGlossary());
  const [glossarySearch, setGlossarySearch] = useState('');
  const [showGlossaryForm, setShowGlossaryForm] = useState(false);
  const [glossaryForm, setGlossaryForm] = useState({
    id: '',
    darija: '',
    arabicName: '',
    frenchTechnical: '',
    wilayaVariantsText: 'العاصمة: , وهران: , سطيف: ',
    relatedSystems: 'المحرك والسحب',
    obdPids: '',
    notes: '',
  });

  // === Pricing State ===
  const [prices, setPrices] = useState<PartPriceEntry[]>(() => loadPricingDatabase());
  const [priceSearch, setPriceSearch] = useState('');
  const [priceQualityFilter, setPriceQualityFilter] = useState('');
  const [showPriceForm, setShowPriceForm] = useState(false);
  const [priceForm, setPriceForm] = useState({
    id: '',
    make: 'Renault',
    model: '',
    yearRange: '2012 - 2020',
    engine: '',
    partNameAr: '',
    partNameDarija: '',
    partNameFr: '',
    quality: 'original' as PartQuality,
    wilaya: 'الجزائر العاصمة',
    minPriceDzd: '',
    maxPriceDzd: '',
    laborMinDzd: '',
    laborMaxDzd: '',
  });

  // === Filtered DTCs ===
  const dtcSystems = useMemo(
    () => Array.from(new Set(dtcs.map(d => d.system))),
    [dtcs]
  );

  const filteredDtcs = useMemo(() => {
    const q = dtcSearch.trim().toLowerCase();
    return dtcs.filter(d => {
      if (dtcSystemFilter && d.system !== dtcSystemFilter) return false;
      if (!q) return true;
      return (
        d.code.toLowerCase().includes(q) ||
        d.titleAr.toLowerCase().includes(q) ||
        d.titleDarija.toLowerCase().includes(q) ||
        d.titleFr.toLowerCase().includes(q) ||
        d.system.toLowerCase().includes(q) ||
        (d.manufacturer || '').toLowerCase().includes(q)
      );
    });
  }, [dtcs, dtcSearch, dtcSystemFilter]);

  const algorithmicPreview = useMemo(() => {
    const cleaned = dtcSearch.trim().toUpperCase();
    if (!/^[PCBU][0-9A-F]{4}$/.test(cleaned)) return null;
    const exists = dtcs.some(d => d.code.toUpperCase() === cleaned);
    if (exists) return null;
    return resolveDtcDefinition(cleaned);
  }, [dtcSearch, dtcs]);

  // === Filtered Glossary ===
  const filteredGlossary = useMemo(() => {
    const q = glossarySearch.trim().toLowerCase();
    if (!q) return glossary;
    return glossary.filter(g => {
      const variantsStr = Object.entries(g.wilayaVariants || {})
        .map(([k, v]) => `${k} ${v}`)
        .join(' ')
        .toLowerCase();
      return (
        g.darija.toLowerCase().includes(q) ||
        g.arabicName.toLowerCase().includes(q) ||
        g.frenchTechnical.toLowerCase().includes(q) ||
        variantsStr.includes(q) ||
        g.obdPids.join(' ').toLowerCase().includes(q) ||
        g.notes.toLowerCase().includes(q)
      );
    });
  }, [glossary, glossarySearch]);

  // === Filtered Pricing ===
  const filteredPrices = useMemo(() => {
    const q = priceSearch.trim().toLowerCase();
    return prices.filter(p => {
      if (priceQualityFilter && p.quality !== priceQualityFilter) return false;
      if (!q) return true;
      return (
        p.make.toLowerCase().includes(q) ||
        p.model.toLowerCase().includes(q) ||
        p.engine.toLowerCase().includes(q) ||
        p.partNameAr.toLowerCase().includes(q) ||
        p.partNameDarija.toLowerCase().includes(q) ||
        p.partNameFr.toLowerCase().includes(q) ||
        p.wilaya.toLowerCase().includes(q)
      );
    });
  }, [prices, priceSearch, priceQualityFilter]);

  // === Handlers ===
  const handleSaveDtc = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = dtcForm.code.trim().toUpperCase();
    if (!/^[PCBU][0-9A-F]{4}$/.test(cleanCode)) {
      toast.error('أدخل كود عطل صحيحاً مثل P0401 أو U0100');
      return;
    }
    if (!dtcForm.titleDarija.trim() && !dtcForm.titleAr.trim()) {
      toast.error('أدخل اسم العطل بالدارجة أو العربية على الأقل');
      return;
    }
    saveCustomDtc({
      code: cleanCode,
      titleAr: dtcForm.titleAr.trim() || dtcForm.titleDarija.trim(),
      titleDarija: dtcForm.titleDarija.trim() || dtcForm.titleAr.trim(),
      titleFr: dtcForm.titleFr.trim() || `Code ${cleanCode}`,
      system: dtcForm.system.trim() || 'عام',
      manufacturer: dtcForm.manufacturer.trim() || undefined,
      severityDefault: dtcForm.severityDefault,
      commonCauses: dtcForm.commonCauses
        .split('،')
        .join(',')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean),
      relatedParts: dtcForm.relatedParts
        .split('،')
        .join(',')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean),
    });
    setDtcs(getAllDtcs());
    setShowDtcForm(false);
    setDtcForm({
      code: '',
      titleAr: '',
      titleDarija: '',
      titleFr: '',
      system: 'السحب والوقود',
      manufacturer: '',
      severityDefault: 2,
      commonCauses: '',
      relatedParts: '',
    });
    toast.success(`تم حفظ الكود ${cleanCode} في القاعدة بنجاح`);
  };

  const handleSaveGlossary = (e: React.FormEvent) => {
    e.preventDefault();
    if (!glossaryForm.darija.trim() || !glossaryForm.arabicName.trim() || !glossaryForm.frenchTechnical.trim()) {
      toast.error('أدخل المصطلح بالدارجة والفصحى والفرنسية التقنية');
      return;
    }
    const wilayaVariants: Record<string, string> = {};
    glossaryForm.wilayaVariantsText
      .split(',')
      .map(s => s.trim())
      .forEach(pair => {
        const [k, v] = pair.split(':').map(x => x?.trim());
        if (k && v) wilayaVariants[k] = v;
      });

    const id = glossaryForm.id || `custom_${Date.now()}`;
    const updated = saveGlossaryTerm({
      id,
      darija: glossaryForm.darija.trim(),
      arabicName: glossaryForm.arabicName.trim(),
      frenchTechnical: glossaryForm.frenchTechnical.trim(),
      wilayaVariants,
      relatedSystems: glossaryForm.relatedSystems.split(',').map(s => s.trim()).filter(Boolean),
      obdPids: glossaryForm.obdPids.split(',').map(s => s.trim()).filter(Boolean),
      notes: glossaryForm.notes.trim(),
    });
    setGlossary(updated);
    setShowGlossaryForm(false);
    setGlossaryForm({
      id: '',
      darija: '',
      arabicName: '',
      frenchTechnical: '',
      wilayaVariantsText: 'العاصمة: , وهران: , سطيف: ',
      relatedSystems: 'المحرك والسحب',
      obdPids: '',
      notes: '',
    });
    toast.success('تم تحديث القاموس بنجاح');
  };

  const handleEditGlossary = (term: GlossaryTerm) => {
    setGlossaryForm({
      id: term.id,
      darija: term.darija,
      arabicName: term.arabicName,
      frenchTechnical: term.frenchTechnical,
      wilayaVariantsText: Object.entries(term.wilayaVariants || {})
        .map(([k, v]) => `${k}: ${v}`)
        .join(', '),
      relatedSystems: (term.relatedSystems || []).join(', '),
      obdPids: (term.obdPids || []).join(', '),
      notes: term.notes || '',
    });
    setShowGlossaryForm(true);
  };

  const handleSavePrice = (e: React.FormEvent) => {
    e.preventDefault();
    const minP = Number(priceForm.minPriceDzd);
    const maxP = Number(priceForm.maxPriceDzd);
    const lMin = Number(priceForm.laborMinDzd) || 0;
    const lMax = Number(priceForm.laborMaxDzd) || lMin;
    if (!priceForm.partNameDarija.trim() || !minP || !maxP) {
      toast.error('أدخل اسم القطعة وأقل وأعلى سعر حقيقي بالدينار الجزائري');
      return;
    }
    const updated = savePriceEntry({
      id: priceForm.id || `price_${Date.now()}`,
      make: priceForm.make.trim(),
      model: priceForm.model.trim() || 'عام',
      yearRange: priceForm.yearRange.trim() || '2012 - 2022',
      engine: priceForm.engine.trim() || 'متعدد',
      partNameAr: priceForm.partNameAr.trim() || priceForm.partNameDarija.trim(),
      partNameDarija: priceForm.partNameDarija.trim(),
      partNameFr: priceForm.partNameFr.trim() || priceForm.partNameDarija.trim(),
      quality: priceForm.quality,
      wilaya: priceForm.wilaya,
      minPriceDzd: minP,
      maxPriceDzd: maxP,
      avgPriceDzd: Math.round((minP + maxP) / 2),
      laborMinDzd: lMin,
      laborMaxDzd: lMax,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setPrices(updated);
    setShowPriceForm(false);
    setPriceForm({
      id: '',
      make: 'Renault',
      model: '',
      yearRange: '2012 - 2020',
      engine: '',
      partNameAr: '',
      partNameDarija: '',
      partNameFr: '',
      quality: 'original',
      wilaya: 'الجزائر العاصمة',
      minPriceDzd: '',
      maxPriceDzd: '',
      laborMinDzd: '',
      laborMaxDzd: '',
    });
    toast.success('تم حفظ السعر في قاعدة بيانات الأسعار');
  };

  const qualityLabel: Record<PartQuality, string> = {
    original: 'أصلي (Origine)',
    aftermarket: 'تجاري جيد (Adaptable)',
    casse: 'مستعمل كاس (Casse)',
  };

  return (
    <div className="space-y-5" dir="rtl">
      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('dtcs')}
          className={cn(
            'px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 border transition-colors',
            activeTab === 'dtcs'
              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
          )}
        >
          <Cpu size={16} />
          قاعدة أكواد الأعطال القابلة للتوسعة ({dtcs.length}+)
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('glossary')}
          className={cn(
            'px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 border transition-colors',
            activeTab === 'glossary'
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
          )}
        >
          <BookOpen size={16} />
          قاموس الميكانيك الجزائري ({glossary.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('pricing')}
          className={cn(
            'px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 border transition-colors',
            activeTab === 'pricing'
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
          )}
        >
          <Coins size={16} />
          أسعار القطع والأجرة بالدينار ({prices.length})
        </button>
      </div>

      {/* === TAB 1: DTC DATABASE === */}
      {activeTab === 'dtcs' && (
        <div className="space-y-4">
          <div className="glass-card p-4 border border-white/10 bg-[#0b111c]/85 flex flex-col md:flex-row gap-3">
            <div className="flex-1 relative">
              <Search size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={dtcSearch}
                onChange={e => setDtcSearch(e.target.value)}
                placeholder="ابحث بكود مثل P0401 أو P1351 أو كلمة بالدارجة/الفرنسية..."
                className="w-full bg-white/5 border border-white/10 rounded-xl py-2.5 pr-10 pl-3 text-xs sm:text-sm text-white outline-none focus:border-cyan-500/40"
              />
            </div>

            <select
              value={dtcSystemFilter}
              onChange={e => setDtcSystemFilter(e.target.value)}
              className="bg-white/5 border border-white/10 rounded-xl py-2.5 px-3 text-xs sm:text-sm text-white outline-none"
            >
              <option value="" className="bg-[#0a0a0a]">كل الأنظمة ({dtcs.length})</option>
              {dtcSystems.map(s => (
                <option key={s} value={s} className="bg-[#0a0a0a]">{s}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowDtcForm(!showDtcForm)}
              className="px-4 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Plus size={16} />
              أضف كوداً مخصصاً
            </button>
          </div>

          {showDtcForm && (
            <form onSubmit={handleSaveDtc} className="glass-card p-5 border border-cyan-500/30 bg-[#0d1624] space-y-4">
              <h4 className="text-sm font-black text-cyan-300">إضافة أو تخصيص كود عطل (SAE أو كود شركة مصنعة)</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="الكود (مثال: P1351)"
                  value={dtcForm.code}
                  onChange={e => setDtcForm(f => ({ ...f, code: e.target.value.toUpperCase() }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white font-mono"
                  required
                />
                <input
                  type="text"
                  placeholder="الشرح بالدارجة الجزائرية"
                  value={dtcForm.titleDarija}
                  onChange={e => setDtcForm(f => ({ ...f, titleDarija: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                  required
                />
                <input
                  type="text"
                  placeholder="الاسم بالعربية الفصحى"
                  value={dtcForm.titleAr}
                  onChange={e => setDtcForm(f => ({ ...f, titleAr: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                />
                <input
                  type="text"
                  placeholder="Nom technique (Français)"
                  value={dtcForm.titleFr}
                  onChange={e => setDtcForm(f => ({ ...f, titleFr: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                />
                <input
                  type="text"
                  placeholder="النظام (مثال: الحقن ديزل)"
                  value={dtcForm.system}
                  onChange={e => setDtcForm(f => ({ ...f, system: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                />
                <input
                  type="text"
                  placeholder="الشركة المصنعة (اختياري: Renault, PSA...)"
                  value={dtcForm.manufacturer}
                  onChange={e => setDtcForm(f => ({ ...f, manufacturer: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                />
                <select
                  value={dtcForm.severityDefault}
                  onChange={e => setDtcForm(f => ({ ...f, severityDefault: Number(e.target.value) as 1 | 2 | 3 | 4 }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                >
                  <option value={1} className="bg-[#0a0a0a]">خطورة 1/4 — بسيط</option>
                  <option value={2} className="bg-[#0a0a0a]">خطورة 2/4 — متوسط</option>
                  <option value={3} className="bg-[#0a0a0a]">خطورة 3/4 — مرتفع</option>
                  <option value={4} className="bg-[#0a0a0a]">خطورة 4/4 — حرج</option>
                </select>
                <input
                  type="text"
                  placeholder="الأسباب المحتملة (مفصولة بفاصلة)"
                  value={dtcForm.commonCauses}
                  onChange={e => setDtcForm(f => ({ ...f, commonCauses: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white sm:col-span-2"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowDtcForm(false)}
                  className="px-4 py-2 rounded-xl bg-white/5 text-slate-300 text-xs font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-black"
                >
                  حفظ في قاعدة الأكواد
                </button>
              </div>
            </form>
          )}

          {/* Dynamic SAE J2012 fallback preview */}
          {algorithmicPreview && (
            <div className="glass-card p-4 border border-emerald-500/35 bg-emerald-950/20 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-emerald-300">
                  فك تشفير تلقائي بمعيار SAE J2012 للكود {algorithmicPreview.code} (غير محدود بـ 50 كوداً):
                </span>
                {onUseDtcInScan && (
                  <button
                    type="button"
                    onClick={() => onUseDtcInScan(algorithmicPreview.code)}
                    className="px-3 py-1 rounded-lg bg-emerald-500/20 text-emerald-200 text-xs font-bold border border-emerald-500/30"
                  >
                    إضافة لفحص الذكاء الاصطناعي
                  </button>
                )}
              </div>
              <p className="text-sm font-black text-white">{algorithmicPreview.titleDarija}</p>
              <p className="text-xs text-slate-300">{algorithmicPreview.titleAr} · {algorithmicPreview.titleFr}</p>
            </div>
          )}

          {/* DTC List */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[580px] overflow-y-auto pr-1">
            {filteredDtcs.slice(0, 120).map(item => (
              <div
                key={item.code}
                className="glass-card p-4 border border-white/10 bg-[#0b111c]/85 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-sm font-black text-cyan-300">{item.code}</span>
                      <span className="text-xs font-bold text-slate-400">
                        · {item.system} {item.manufacturer ? `(${item.manufacturer})` : ''}
                      </span>
                      {item.isCustom && (
                        <span className="text-[11px] font-bold text-emerald-300">· مخصص</span>
                      )}
                    </div>
                    <h5 className="text-sm font-black text-white mt-1">{item.titleDarija}</h5>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onUseDtcInScan && (
                      <button
                        type="button"
                        onClick={() => onUseDtcInScan(item.code)}
                        className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-emerald-500/20 text-emerald-300 text-[11px] font-bold border border-white/10"
                      >
                        افحصه بالـ AI
                      </button>
                    )}
                    {item.isCustom && (
                      <button
                        type="button"
                        onClick={() => {
                          deleteCustomDtc(item.code);
                          setDtcs(getAllDtcs());
                        }}
                        className="p-1.5 rounded-lg bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-300">{item.titleAr}</p>
                <p className="text-[11px] text-slate-400 font-mono" dir="ltr">{item.titleFr}</p>
                {item.commonCauses?.length > 0 && (
                  <p className="text-[11px] text-slate-300 pt-1 border-t border-white/5">
                    <strong className="text-slate-200">أبرز الأسباب:</strong> {item.commonCauses.join(' · ')}
                  </p>
                )}
              </div>
            ))}
          </div>
          {filteredDtcs.length > 120 && (
            <p className="text-xs text-center text-slate-400">
              يتم عرض أول 120 نتيجة من أصل {filteredDtcs.length} كود — استعمل البحث للوصول لأي كود محدد أو اكتب أي كود SAE/مصنّع لفك تصنيفه فوراً.
            </p>
          )}
        </div>
      )}

      {/* === TAB 2: ALGERIAN MECHANIC GLOSSARY === */}
      {activeTab === 'glossary' && (
        <div className="space-y-4">
          <div className="glass-card p-4 border border-white/10 bg-[#0b111c]/85 flex flex-col sm:flex-row gap-3">
            <div className="flex-1 relative">
              <Search size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={glossarySearch}
                onChange={e => setGlossarySearch(e.target.value)}
                placeholder="ابحث بالدارجة (تيرموسطا، بوجي، لابوبين، سيسبونسيو...) أو الفرنسية أو الولاية..."
                className="w-full bg-white/5 border border-white/10 rounded-xl py-2.5 pr-10 pl-3 text-xs sm:text-sm text-white outline-none focus:border-emerald-500/40"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowGlossaryForm(!showGlossaryForm)}
              className="px-4 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Plus size={16} />
              أضف / عدّل مصطلحاً
            </button>
          </div>

          {showGlossaryForm && (
            <form onSubmit={handleSaveGlossary} className="glass-card p-5 border border-emerald-500/30 bg-[#0d1820] space-y-4">
              <h4 className="text-sm font-black text-emerald-300">
                {glossaryForm.id ? 'تعديل مصطلح في القاموس' : 'إضافة مصطلح ميكانيكي جزائري جديد'}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="الدارجة الجزائرية (مثال: بومبا أو)"
                  value={glossaryForm.darija}
                  onChange={e => setGlossaryForm(f => ({ ...f, darija: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                  required
                />
                <input
                  type="text"
                  placeholder="المصطلح بالعربية الفصحى"
                  value={glossaryForm.arabicName}
                  onChange={e => setGlossaryForm(f => ({ ...f, arabicName: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                  required
                />
                <input
                  type="text"
                  placeholder="الفرنسية التقنية (Pompe à eau)"
                  value={glossaryForm.frenchTechnical}
                  onChange={e => setGlossaryForm(f => ({ ...f, frenchTechnical: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                  required
                />
                <input
                  type="text"
                  placeholder="تسميات الولايات (مثال: العاصمة: بومبا أو, وهران: بومبا دلو)"
                  value={glossaryForm.wilayaVariantsText}
                  onChange={e => setGlossaryForm(f => ({ ...f, wilayaVariantsText: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white sm:col-span-2"
                />
                <input
                  type="text"
                  placeholder="أكواد/PIDs مرتبطة (مثال: 0105, P0118)"
                  value={glossaryForm.obdPids}
                  onChange={e => setGlossaryForm(f => ({ ...f, obdPids: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                />
                <input
                  type="text"
                  placeholder="ملاحظة ميكانيكية مهمة"
                  value={glossaryForm.notes}
                  onChange={e => setGlossaryForm(f => ({ ...f, notes: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white sm:col-span-3"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowGlossaryForm(false)}
                  className="px-4 py-2 rounded-xl bg-white/5 text-slate-300 text-xs font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black"
                >
                  حفظ المصطلح
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredGlossary.map(term => (
              <div key={term.id} className="glass-card p-4 border border-white/10 bg-[#0b111c]/85 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-base font-black text-emerald-300">{term.darija}</h4>
                    <p className="text-xs font-bold text-white">{term.arabicName}</p>
                    <p className="text-xs text-cyan-300 font-mono" dir="ltr">{term.frenchTechnical}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleEditGlossary(term)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300"
                      title="تعديل"
                    >
                      <Edit3 size={14} />
                    </button>
                    {term.isCustom && (
                      <button
                        type="button"
                        onClick={() => setGlossary(deleteGlossaryTerm(term.id))}
                        className="p-1.5 rounded-lg bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                        title="حذف التعديل المخصص"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                {term.wilayaVariants && Object.keys(term.wilayaVariants).length > 0 && (
                  <div className="text-xs text-slate-300 bg-white/[0.03] px-3 py-2 rounded-xl border border-white/5">
                    <span className="font-bold text-slate-400">حسب الولاية: </span>
                    {Object.entries(term.wilayaVariants)
                      .map(([w, v]) => `${w}: ${v}`)
                      .join(' · ')}
                  </div>
                )}

                <div className="text-[11px] text-slate-400 font-mono">
                  OBD / PIDs: {(term.obdPids || []).join(' · ') || '--'}
                </div>

                {term.notes && (
                  <p className="text-xs text-slate-200 leading-relaxed pt-1 border-t border-white/5">
                    {term.notes}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* === TAB 3: PRICING DATABASE === */}
      {activeTab === 'pricing' && (
        <div className="space-y-4">
          <div className="glass-card p-4 border border-white/10 bg-[#0b111c]/85 flex flex-col md:flex-row gap-3">
            <div className="flex-1 relative">
              <Search size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={priceSearch}
                onChange={e => setPriceSearch(e.target.value)}
                placeholder="ابحث بالماركة (Renault, Peugeot...)، المحرك (1.5 dCi, 1.6 HDi...)، القطعة أو الولاية..."
                className="w-full bg-white/5 border border-white/10 rounded-xl py-2.5 pr-10 pl-3 text-xs sm:text-sm text-white outline-none focus:border-amber-500/40"
              />
            </div>

            <select
              value={priceQualityFilter}
              onChange={e => setPriceQualityFilter(e.target.value)}
              className="bg-white/5 border border-white/10 rounded-xl py-2.5 px-3 text-xs sm:text-sm text-white outline-none"
            >
              <option value="" className="bg-[#0a0a0a]">كل الأنواع (أصلي / تجاري / كاس)</option>
              <option value="original" className="bg-[#0a0a0a]">أصلي</option>
              <option value="aftermarket" className="bg-[#0a0a0a]">تجاري جيد</option>
              <option value="casse" className="bg-[#0a0a0a]">كاس مستعمل</option>
            </select>

            <button
              type="button"
              onClick={() => setShowPriceForm(!showPriceForm)}
              className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Plus size={16} />
              أضف / حدّث سعراً
            </button>
          </div>

          {showPriceForm && (
            <form onSubmit={handleSavePrice} className="glass-card p-5 border border-amber-500/30 bg-[#17130b] space-y-4">
              <h4 className="text-sm font-black text-amber-300">إضافة سعر قطعة غيار وأجرة ميكانيكي حقيقية بالدينار (DZD)</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  placeholder="الماركة (Renault, Hyundai...)"
                  value={priceForm.make}
                  onChange={e => setPriceForm(f => ({ ...f, make: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                  required
                />
                <input
                  type="text"
                  placeholder="الموديل (Clio 4, Accent...)"
                  value={priceForm.model}
                  onChange={e => setPriceForm(f => ({ ...f, model: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                />
                <input
                  type="text"
                  placeholder="المحرك (1.5 dCi, 1.4 MPI...)"
                  value={priceForm.engine}
                  onChange={e => setPriceForm(f => ({ ...f, engine: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                />
                <select
                  value={priceForm.wilaya}
                  onChange={e => setPriceForm(f => ({ ...f, wilaya: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                >
                  {WILAYAS.map(w => (
                    <option key={w} value={w} className="bg-[#0a0a0a]">{w}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="اسم القطعة بالدارجة"
                  value={priceForm.partNameDarija}
                  onChange={e => setPriceForm(f => ({ ...f, partNameDarija: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                  required
                />
                <input
                  type="text"
                  placeholder="الاسم بالعربية الفصحى"
                  value={priceForm.partNameAr}
                  onChange={e => setPriceForm(f => ({ ...f, partNameAr: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                />
                <input
                  type="text"
                  placeholder="Nom en français"
                  value={priceForm.partNameFr}
                  onChange={e => setPriceForm(f => ({ ...f, partNameFr: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                />
                <select
                  value={priceForm.quality}
                  onChange={e => setPriceForm(f => ({ ...f, quality: e.target.value as PartQuality }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
                >
                  <option value="original" className="bg-[#0a0a0a]">أصلي</option>
                  <option value="aftermarket" className="bg-[#0a0a0a]">تجاري جيد</option>
                  <option value="casse" className="bg-[#0a0a0a]">مستعمل (كاس)</option>
                </select>
                <input
                  type="number"
                  placeholder="أقل سعر قطعة (دج)"
                  value={priceForm.minPriceDzd}
                  onChange={e => setPriceForm(f => ({ ...f, minPriceDzd: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white tabular-nums"
                  required
                />
                <input
                  type="number"
                  placeholder="أعلى سعر قطعة (دج)"
                  value={priceForm.maxPriceDzd}
                  onChange={e => setPriceForm(f => ({ ...f, maxPriceDzd: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white tabular-nums"
                  required
                />
                <input
                  type="number"
                  placeholder="أقل أجرة ميكانيكي (دج)"
                  value={priceForm.laborMinDzd}
                  onChange={e => setPriceForm(f => ({ ...f, laborMinDzd: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white tabular-nums"
                />
                <input
                  type="number"
                  placeholder="أعلى أجرة ميكانيكي (دج)"
                  value={priceForm.laborMaxDzd}
                  onChange={e => setPriceForm(f => ({ ...f, laborMaxDzd: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white tabular-nums"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPriceForm(false)}
                  className="px-4 py-2 rounded-xl bg-white/5 text-slate-300 text-xs font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-black"
                >
                  حفظ السعر
                </button>
              </div>
            </form>
          )}

          {filteredPrices.length === 0 ? (
            <div className="glass-card p-6 border border-white/10 text-center space-y-2">
              <p className="text-sm font-bold text-amber-300">
                لا توجد أسعار مطابقة في قاعدة البيانات لهذا البحث.
              </p>
              <p className="text-xs text-slate-400">
                النظام لا يخترع أسعاراً من العدم — يمكنك إضافة الأسعار الفعلية من السوق الجزائري عبر زر «أضف / حدّث سعراً».
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredPrices.map(entry => (
                <div key={entry.id} className="glass-card p-4 border border-white/10 bg-[#0b111c]/85 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-amber-300">
                        {entry.make} {entry.model} ({entry.yearRange}) · {entry.engine}
                      </p>
                      <h5 className="text-sm font-black text-white mt-0.5">{entry.partNameDarija}</h5>
                      <p className="text-xs text-slate-300">{entry.partNameAr}</p>
                      <p className="text-[11px] text-slate-400 font-mono" dir="ltr">{entry.partNameFr}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      {entry.isCustom && (
                        <button
                          type="button"
                          onClick={() => setPrices(deletePriceEntry(entry.id))}
                          className="p-1.5 rounded-lg bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                          title="حذف"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/5 text-xs tabular-nums">
                    <div>
                      <span className="text-slate-400 block text-[11px]">سعر القطعة ({qualityLabel[entry.quality]})</span>
                      <span className="font-black text-emerald-300">
                        {entry.minPriceDzd.toLocaleString()} – {entry.maxPriceDzd.toLocaleString()} دج
                      </span>
                      <span className="block text-[11px] text-slate-400">
                        المتوسط: {entry.avgPriceDzd.toLocaleString()} دج
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">أجرة الميكانيكي التقديرية</span>
                      <span className="font-black text-cyan-300">
                        {entry.laborMinDzd.toLocaleString()} – {entry.laborMaxDzd.toLocaleString()} دج
                      </span>
                      <span className="block text-[11px] text-slate-400">
                        {entry.wilaya} · تحديث {entry.updatedAt}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
