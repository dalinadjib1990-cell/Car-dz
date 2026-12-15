import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  Scan,
  Camera,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Wrench,
  Eye,
  EyeOff,
  Sparkles,
  Paintbrush,
  SearchCheck,
  Cog,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  ClipboardCheck,
  RefreshCw,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { toast } from 'sonner';

export interface VisualFindingBox {
  id: string;
  imageIndex: number;
  box_2d: [number, number, number, number];
  category:
    | 'scratch'
    | 'dent_impact'
    | 'repainted_refinished'
    | 'panel_gap_misalignment'
    | 'rust_corrosion'
    | 'engine_issue'
    | 'missing_part'
    | 'replaced_modified'
    | 'wear_tear';
  severity: 'critical' | 'warning' | 'info' | 'good';
  title: string;
  confidence: number;
  evidence: string;
  possibilities: Array<{ scenario: string; likelihood: number }>;
  remanufacturedOrRepaintedLikelihood: number;
  inspectionTip: string;
}

export interface RemanufacturedZone {
  zoneName: string;
  status: string;
  confidence: number;
  evidence: string;
  probabilities: string[];
  imageIndex?: number;
}

export interface EngineInspectionReport {
  engineDetected: boolean;
  overallStatus: string;
  summary: string;
  missingParts: Array<{ name: string; details: string; severity: string; imageIndex?: number }>;
  damagedOrFaultyParts: Array<{ name: string; details: string; severity: string; imageIndex?: number }>;
  replacedOrNonOriginalParts: Array<{ name: string; details: string; likelihood: string; imageIndex?: number }>;
  fluidAndLeakSigns: string[];
  estimatedEngineRepairDzd: number;
}

export interface PhotoInspectionReport {
  analyzedImagesCount: number;
  overallConditionScore: number;
  overallTrustLevel: string;
  executiveSummary: string;
  paintAndBodyAnalysis: string;
  findings: VisualFindingBox[];
  remanufacturedOrRepaintedZones: RemanufacturedZone[];
  engineInspection: EngineInspectionReport;
  missingOrDamagedGeneralItems: string[];
  allPossibleScenariosSummary: string[];
  buyerFieldChecklist: string[];
  estimatedTotalCosmeticAndMechanicalFixDzd: number;
  imageNotes?: Array<{ imageIndex: number; viewType: string; qualityNote: string }>;
}

interface InspectorImageItem {
  id: string;
  src: string;
  sourceType: 'ad' | 'upload';
  label?: string;
}

interface ExpertPhotoInspectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialImages?: string[];
  adContext?: {
    title?: string;
    brand?: string;
    model?: string;
    year?: number | string;
    price?: number | string;
    mileage?: number | string;
    engine?: string;
    fuelType?: string;
    paint?: string;
    description?: string;
    wilaya?: string;
  };
  autoRunOnOpen?: boolean;
}

const CATEGORY_LABELS: Record<string, string> = {
  scratch: 'خدش / احتكاك',
  dent_impact: 'ضربة / طعجة',
  repainted_refinished: 'صباغة / معاودة',
  panel_gap_misalignment: 'عدم تناسق الفواصل',
  rust_corrosion: 'صدأ / تآكل',
  engine_issue: 'خلل بالمحرك',
  missing_part: 'قطعة ناقصة',
  replaced_modified: 'قطعة مستبدلة / معدلة',
  wear_tear: 'تآكل واستهلاك',
};

const SEVERITY_COLORS: Record<
  string,
  { border: string; bg: string; badge: string; text: string; ring: string }
> = {
  critical: {
    border: 'border-rose-500',
    bg: 'bg-rose-500/15',
    badge: 'bg-rose-600 text-white',
    text: 'text-rose-300',
    ring: 'shadow-[0_0_22px_rgba(244,63,94,0.7)]',
  },
  warning: {
    border: 'border-amber-400',
    bg: 'bg-amber-400/15',
    badge: 'bg-amber-500 text-slate-950',
    text: 'text-amber-300',
    ring: 'shadow-[0_0_22px_rgba(251,191,36,0.65)]',
  },
  info: {
    border: 'border-cyan-400',
    bg: 'bg-cyan-400/15',
    badge: 'bg-cyan-500 text-slate-950',
    text: 'text-cyan-300',
    ring: 'shadow-[0_0_22px_rgba(34,211,238,0.65)]',
  },
  good: {
    border: 'border-emerald-400',
    bg: 'bg-emerald-400/10',
    badge: 'bg-emerald-500 text-slate-950',
    text: 'text-emerald-300',
    ring: 'shadow-[0_0_20px_rgba(52,211,153,0.55)]',
  },
};

function compressImageToDataUrl(file: File, maxDim = 1400, quality = 0.84): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('تعذر قراءة ملف الصورة'));
    };
    img.src = objectUrl;
  });
}

export default function ExpertPhotoInspectorModal({
  isOpen,
  onClose,
  initialImages = [],
  adContext,
  autoRunOnOpen = true,
}: ExpertPhotoInspectorModalProps) {
  const [images, setImages] = useState<InspectorImageItem[]>([]);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [report, setReport] = useState<PhotoInspectionReport | null>(null);
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [showFrames, setShowFrames] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'body_paint' | 'scratches' | 'engine_missing'>('all');
  const [activeTab, setActiveTab] = useState<'frames' | 'repaint' | 'engine' | 'checklist'>('frames');
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasAutoRunRef = useRef(false);

  // Sync initial images whenever modal opens
  useEffect(() => {
    if (!isOpen) {
      hasAutoRunRef.current = false;
      return;
    }

    const cleanInitial: InspectorImageItem[] = (initialImages || [])
      .filter((u) => Boolean(u && u.trim()))
      .slice(0, 8)
      .map((src, idx) => ({
        id: `init_${idx}_${Date.now()}`,
        src,
        sourceType: 'ad',
      }));

    setImages(cleanInitial);
    setActiveImageIdx(0);
    setReport(null);
    setErrorMsg(null);
    setSelectedFindingId(null);
    setCheckedItems({});
    setActiveTab('frames');

    if (autoRunOnOpen && cleanInitial.length > 0 && !hasAutoRunRef.current) {
      hasAutoRunRef.current = true;
      runInspection(cleanInitial);
    }
  }, [isOpen]);

  const runInspection = async (targetList: InspectorImageItem[] = images) => {
    if (targetList.length === 0) {
      toast.error('يرجى إضافة صورة واحدة على الأقل للسيارة أو المحرك');
      return;
    }

    setAnalyzing(true);
    setErrorMsg(null);
    try {
      const payloadImages = targetList.slice(0, 8).map((item) =>
        item.src.startsWith('data:') ? { base64: item.src } : { url: item.src }
      );

      const response = await fetch('/api/gemini/inspect-car-photos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          images: payloadImages,
          adContext: adContext || {},
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'تعذر تحليل الصور');
      }

      setReport(data as PhotoInspectionReport);
      const firstFinding = data?.findings?.[0];
      if (firstFinding) {
        setSelectedFindingId(firstFinding.id);
        setActiveImageIdx(firstFinding.imageIndex || 0);
      } else {
        setSelectedFindingId(null);
      }
      toast.success('تم إكمال الفحص البصري المجهري للصور بنجاح');
    } catch (err: any) {
      const msg = err?.message || 'حدث خطأ أثناء الفحص البصري للصور';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAddFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const remainingSlots = 8 - images.length;
    if (remainingSlots <= 0) {
      toast.error('الحد الأقصى للفحص المجهري هو 8 صور في المرة الواحدة');
      e.target.value = '';
      return;
    }

    const picked = Array.from(files).slice(0, remainingSlots);
    const added: InspectorImageItem[] = [];
    for (let i = 0; i < picked.length; i++) {
      try {
        const compressed = await compressImageToDataUrl(picked[i]);
        added.push({
          id: `up_${Date.now()}_${i}`,
          src: compressed,
          sourceType: 'upload',
          label: picked[i].name,
        });
      } catch {
        toast.error(`تعذر قراءة الصورة ${picked[i].name}`);
      }
    }

    if (added.length > 0) {
      const updated = [...images, ...added];
      setImages(updated);
      setActiveImageIdx(images.length);
      toast.success(`تمت إضافة ${added.length} صورة — اضغط "تحليل الصور الآن" لتحديث الفحص`);
    }
    e.target.value = '';
  };

  const handleRemoveImage = (idxToRemove: number) => {
    const updated = images.filter((_, idx) => idx !== idxToRemove);
    setImages(updated);
    if (activeImageIdx >= updated.length) {
      setActiveImageIdx(Math.max(0, updated.length - 1));
    }
    setReport(null);
  };

  const filteredFindings = useMemo(() => {
    if (!report?.findings) return [];
    return report.findings.filter((f) => {
      if (categoryFilter === 'scratches') {
        return f.category === 'scratch' || f.category === 'dent_impact' || f.category === 'wear_tear';
      }
      if (categoryFilter === 'body_paint') {
        return (
          f.category === 'repainted_refinished' ||
          f.category === 'panel_gap_misalignment' ||
          f.category === 'rust_corrosion'
        );
      }
      if (categoryFilter === 'engine_missing') {
        return (
          f.category === 'engine_issue' ||
          f.category === 'missing_part' ||
          f.category === 'replaced_modified'
        );
      }
      return true;
    });
  }, [report?.findings, categoryFilter]);

  const currentImageFindings = useMemo(
    () => filteredFindings.filter((f) => f.imageIndex === activeImageIdx),
    [filteredFindings, activeImageIdx]
  );

  const selectedFinding = useMemo(
    () => filteredFindings.find((f) => f.id === selectedFindingId) || null,
    [filteredFindings, selectedFindingId]
  );

  const stepFinding = (dir: 1 | -1) => {
    if (filteredFindings.length === 0) return;
    const currentIdx = filteredFindings.findIndex((f) => f.id === selectedFindingId);
    const nextIdx =
      currentIdx === -1
        ? 0
        : (currentIdx + dir + filteredFindings.length) % filteredFindings.length;
    const next = filteredFindings[nextIdx];
    setSelectedFindingId(next.id);
    setActiveImageIdx(next.imageIndex);
  };

  if (!isOpen) return null;

  const activeImg = images[activeImageIdx];
  const scoreColor =
    (report?.overallConditionScore || 0) >= 80
      ? 'text-emerald-400 border-emerald-500/40 bg-emerald-500/15'
      : (report?.overallConditionScore || 0) >= 55
        ? 'text-amber-300 border-amber-500/40 bg-amber-500/15'
        : 'text-rose-400 border-rose-500/40 bg-rose-500/15';

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl h-[94dvh] bg-[#090d14] border border-cyan-500/35 rounded-3xl shadow-2xl shadow-cyan-500/15 flex flex-col overflow-hidden"
      >
        {/* Top Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-white/10 bg-gradient-to-l from-cyan-950/50 via-[#0d131d] to-indigo-950/40 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-cyan-500 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-cyan-500/25">
              <Scan size={22} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-black text-white truncate flex items-center gap-2">
                <span>الخبير البصري المجهري للسيارة والمحرك</span>
                <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/30">
                  <Sparkles size={10} /> تحليل بالإطارات
                </span>
              </h2>
              <p className="text-[11px] text-white/55 truncate">
                {adContext?.title
                  ? `${adContext.title} — كشف الخدوش، الصباغة وإعادة التصنيع، وحالة المحرك والقطع الناقصة`
                  : 'ارفع صور السيارة والمحرك ليقوم الخبير بوضع إطارات دقيقة على كل عيب واحتمال'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleAddFiles}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={analyzing || images.length >= 8}
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-cyan-300 flex items-center gap-1.5 disabled:opacity-40"
              title="إضافة صور محرك أو زوايا إضافية"
            >
              <Camera size={15} />
              <span className="hidden sm:inline">إضافة صورة (محرك/زاوية)</span>
              <span className="sm:hidden">+ صورة</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-white/70 hover:text-white transition-colors"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-5">
          {/* Empty / Upload Prompt State */}
          {images.length === 0 && (
            <div className="rounded-3xl border-2 border-dashed border-cyan-500/40 bg-cyan-500/5 p-8 sm:p-12 text-center space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 flex items-center justify-center mx-auto">
                <Camera size={32} />
              </div>
              <div className="space-y-2 max-w-lg mx-auto">
                <h3 className="text-lg sm:text-xl font-black text-white">
                  ارفع صور السيارة أو المحرك للفحص المجهري بالإطارات
                </h3>
                <p className="text-xs sm:text-sm text-white/65 leading-relaxed">
                  أضف صوراً واضحة للهيكل الخارجي، الفواصل بين الأبواب، الصالون، وحجرة المحرك (حتى 8 صور). سيضع الخبير إطارات ملونة مباشرة فوق كل خدش، صباغة، قطعة ناقصة، أو عطل مع كل الاحتمالات الممكنة.
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white font-black text-sm inline-flex items-center gap-2 shadow-xl shadow-cyan-500/25"
              >
                <Plus size={18} />
                <span>اختيار أو تصوير صور السيارة</span>
              </button>
            </div>
          )}

          {/* Photo Viewer + Interactive Bounding Boxes Canvas */}
          {images.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* LEFT/TOP: Interactive Framed Photo Stage */}
              <div className="lg:col-span-7 space-y-3">
                {/* Controls Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white/5 border border-white/10 rounded-2xl p-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowFrames((v) => !v)}
                      className={cn(
                        'px-3 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1.5 transition-all',
                        showFrames
                          ? 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200'
                          : 'bg-white/5 border-white/10 text-white/60'
                      )}
                    >
                      {showFrames ? <Eye size={14} /> : <EyeOff size={14} />}
                      <span>{showFrames ? 'إخفاء الإطارات' : 'إظهار الإطارات'}</span>
                    </button>

                    {report && filteredFindings.length > 0 && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => stepFinding(-1)}
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-white"
                          title="الملاحظة السابقة"
                        >
                          <ChevronRight size={15} />
                        </button>
                        <span className="text-[11px] font-bold text-white/70 px-1.5">
                          {currentImageFindings.length} إطار في هذه الصورة
                        </span>
                        <button
                          type="button"
                          onClick={() => stepFinding(1)}
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-white"
                          title="الملاحظة التالية"
                        >
                          <ChevronLeft size={15} />
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => runInspection(images)}
                    disabled={analyzing}
                    className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white text-xs font-black flex items-center gap-1.5 shadow-lg shadow-cyan-500/20 disabled:opacity-50"
                  >
                    {analyzing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                    <span>{analyzing ? 'جاري الفحص المجهري...' : report ? 'إعادة التحليل' : 'تحليل الصور الآن'}</span>
                  </button>
                </div>

                {/* Natural Aspect Image Container with Pixel-Accurate Bounding Box Overlays */}
                <div className="rounded-2xl border border-white/15 bg-[#04070b] p-2 sm:p-3 flex items-center justify-center min-h-[260px] relative">
                  {activeImg && (
                    <div className="relative w-fit max-w-full mx-auto overflow-hidden rounded-xl">
                      <img
                        src={activeImg.src}
                        alt={`صورة الفحص ${activeImageIdx + 1}`}
                        className="block w-auto h-auto max-w-full max-h-[54vh] select-none"
                      />

                      {/* Bounding Box Overlays */}
                      {showFrames &&
                        !analyzing &&
                        currentImageFindings.map((finding) => {
                          const [ymin, xmin, ymax, xmax] = finding.box_2d;
                          const topPct = (ymin / 10).toFixed(2);
                          const leftPct = (xmin / 10).toFixed(2);
                          const heightPct = Math.max(2, (ymax - ymin) / 10).toFixed(2);
                          const widthPct = Math.max(2, (xmax - xmin) / 10).toFixed(2);
                          const style = SEVERITY_COLORS[finding.severity] || SEVERITY_COLORS.warning;
                          const isSelected = selectedFindingId === finding.id;
                          const globalIdx = filteredFindings.findIndex((x) => x.id === finding.id) + 1;

                          return (
                            <button
                              key={finding.id}
                              type="button"
                              onClick={() => {
                                setSelectedFindingId(finding.id);
                                setActiveTab('frames');
                              }}
                              style={{
                                top: `${topPct}%`,
                                left: `${leftPct}%`,
                                width: `${widthPct}%`,
                                height: `${heightPct}%`,
                              }}
                              className={cn(
                                'absolute rounded-lg border-2 transition-all cursor-pointer group text-right',
                                style.border,
                                style.bg,
                                isSelected ? `${style.ring} border-[3px] z-30 scale-[1.01]` : 'z-20 opacity-90 hover:opacity-100 hover:z-30'
                              )}
                              title={finding.title}
                            >
                              <span
                                className={cn(
                                  'absolute -top-5 right-0 px-1.5 py-0.5 rounded text-[10px] font-black whitespace-nowrap shadow-md flex items-center gap-1',
                                  style.badge
                                )}
                              >
                                <span>#{globalIdx}</span>
                                <span className="hidden sm:inline">
                                  {CATEGORY_LABELS[finding.category] || 'ملاحظة'}
                                </span>
                              </span>
                            </button>
                          );
                        })}

                      {analyzing && (
                        <div className="absolute inset-0 bg-black/70 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 p-6 text-center z-40">
                          <div className="w-14 h-14 rounded-2xl bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center text-cyan-300">
                            <Loader2 size={30} className="animate-spin" />
                          </div>
                          <div className="space-y-1">
                            <p className="text-sm sm:text-base font-black text-white">
                              الخبير البصري يفحص {images.length} صور بدقة مجهرية...
                            </p>
                            <p className="text-xs text-cyan-200/80">
                              فحص الطلاء والانعكاسات، الفواصل، الخدوش، المحرك، وتحديد الإطارات والاحتمالات
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Thumbnail Selector Strip */}
                <div className="flex items-center gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                  {images.map((imgItem, idx) => {
                    const countOnImg =
                      report?.findings?.filter((f) => f.imageIndex === idx).length || 0;
                    const imgNote = report?.imageNotes?.find((n) => n.imageIndex === idx);
                    return (
                      <div key={imgItem.id} className="relative shrink-0 group">
                        <button
                          type="button"
                          onClick={() => setActiveImageIdx(idx)}
                          className={cn(
                            'w-20 h-20 rounded-2xl overflow-hidden border-2 transition-all relative block',
                            activeImageIdx === idx
                              ? 'border-cyan-400 scale-[1.03] shadow-lg shadow-cyan-500/25'
                              : 'border-white/15 opacity-70 hover:opacity-100'
                          )}
                        >
                          <img src={imgItem.src} alt={`صورة ${idx + 1}`} className="w-full h-full object-cover" />
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-[9px] font-black text-white">
                            #{idx + 1}
                          </span>
                          {countOnImg > 0 && (
                            <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-black">
                              {countOnImg}
                            </span>
                          )}
                        </button>
                        {imgItem.sourceType === 'upload' && (
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(idx)}
                            className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-md"
                            title="إزالة الصورة"
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                        {imgNote?.viewType && (
                          <p className="text-[9px] text-white/60 text-center mt-1 max-w-[80px] truncate">
                            {imgNote.viewType}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Selected Finding Spotlight Card below image */}
                {selectedFinding && (
                  <div
                    className={cn(
                      'rounded-2xl border p-4 space-y-3',
                      SEVERITY_COLORS[selectedFinding.severity]?.border || 'border-cyan-500/40',
                      'bg-white/[0.04]'
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            'px-2.5 py-1 rounded-lg text-[11px] font-black',
                            SEVERITY_COLORS[selectedFinding.severity]?.badge
                          )}
                        >
                          {CATEGORY_LABELS[selectedFinding.category] || selectedFinding.category}
                        </span>
                        <h4 className="text-sm sm:text-base font-black text-white">
                          {selectedFinding.title}
                        </h4>
                      </div>
                      <span className="text-xs font-bold text-cyan-300 bg-cyan-500/10 px-2.5 py-1 rounded-lg border border-cyan-500/25">
                        ثقة الفحص: {selectedFinding.confidence}%
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                      <strong className="text-cyan-300">الملاحظة البصرية: </strong>
                      {selectedFinding.evidence}
                    </p>

                    {selectedFinding.remanufacturedOrRepaintedLikelihood > 0 && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-bold">
                          <span className="text-amber-300">احتمال الصباغة / المعاودة أو إعادة التصنيع:</span>
                          <span className="text-white">{selectedFinding.remanufacturedOrRepaintedLikelihood}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-l from-rose-500 to-amber-400 rounded-full"
                            style={{ width: `${selectedFinding.remanufacturedOrRepaintedLikelihood}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {selectedFinding.possibilities?.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <p className="text-[11px] font-black text-white/70">كل الاحتمالات الممكنة:</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {selectedFinding.possibilities.map((p, i) => (
                            <div
                              key={i}
                              className="rounded-xl bg-black/40 border border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="text-white/85 leading-snug">{p.scenario}</span>
                              <span className="px-2 py-0.5 rounded-md bg-white/10 text-amber-300 font-black shrink-0">
                                {p.likelihood}%
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-2">
                      <strong>نصيحة الفحص الميداني: </strong>
                      {selectedFinding.inspectionTip}
                    </p>
                  </div>
                )}
              </div>

              {/* RIGHT: Comprehensive Forensic Report Panel */}
              <div className="lg:col-span-5 space-y-4">
                {errorMsg && (
                  <div className="rounded-2xl border border-rose-500/40 bg-rose-950/30 p-4 text-xs sm:text-sm text-rose-200 flex items-start gap-2.5">
                    <AlertTriangle size={18} className="text-rose-400 shrink-0 mt-0.5" />
                    <div className="space-y-2">
                      <p>{errorMsg}</p>
                      <button
                        type="button"
                        onClick={() => runInspection(images)}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-black"
                      >
                        إعادة المحاولة
                      </button>
                    </div>
                  </div>
                )}

                {!report && !analyzing && !errorMsg && (
                  <div className="rounded-2xl border border-cyan-500/25 bg-white/[0.03] p-6 text-center space-y-3">
                    <Scan size={28} className="text-cyan-400 mx-auto" />
                    <p className="text-sm font-bold text-white">جاهز لتحليل {images.length} صورة</p>
                    <p className="text-xs text-white/60">
                      اضغط على زر "تحليل الصور الآن" ليقوم الخبير بفحص الخدوش، الصباغة، القطع المبدلة وحالة المحرك.
                    </p>
                    <button
                      type="button"
                      onClick={() => runInspection(images)}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white font-black text-sm"
                    >
                      ابدأ الفحص المجهري الآن
                    </button>
                  </div>
                )}

                {report && (
                  <>
                    {/* Executive Score Card */}
                    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="space-y-1">
                          <span className="text-[11px] font-bold text-white/55">التقييم البصري العام للهيكل والمحرك</span>
                          <p className="text-sm font-black text-white">{report.overallTrustLevel}</p>
                        </div>
                        <div className={cn('px-3.5 py-2 rounded-2xl border text-center shrink-0', scoreColor)}>
                          <p className="text-xl font-black leading-none">{report.overallConditionScore}</p>
                          <p className="text-[10px] font-bold mt-0.5">/ 100</p>
                        </div>
                      </div>

                      <p className="text-xs text-white/80 leading-relaxed">{report.executiveSummary}</p>

                      {report.estimatedTotalCosmeticAndMechanicalFixDzd > 0 && (
                        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 flex items-center justify-between text-xs">
                          <span className="text-amber-200 font-bold">التكلفة التقديرية للإصلاحات الظاهرة:</span>
                          <span className="font-black text-amber-300">
                            {report.estimatedTotalCosmeticAndMechanicalFixDzd.toLocaleString()} دج (
                            {(report.estimatedTotalCosmeticAndMechanicalFixDzd / 10000).toFixed(1)} مليون)
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Report Sub-Tabs */}
                    <div className="grid grid-cols-4 gap-1.5 bg-black/50 p-1.5 rounded-2xl border border-white/10">
                      <button
                        type="button"
                        onClick={() => setActiveTab('frames')}
                        className={cn(
                          'py-2 px-1.5 rounded-xl text-[11px] font-black transition-all flex flex-col items-center gap-1',
                          activeTab === 'frames'
                            ? 'bg-cyan-500 text-slate-950'
                            : 'text-white/70 hover:bg-white/5'
                        )}
                      >
                        <Scan size={14} />
                        <span>الإطارات ({filteredFindings.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('repaint')}
                        className={cn(
                          'py-2 px-1.5 rounded-xl text-[11px] font-black transition-all flex flex-col items-center gap-1',
                          activeTab === 'repaint'
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-white/70 hover:bg-white/5'
                        )}
                      >
                        <Paintbrush size={14} />
                        <span>الصباغة ({report.remanufacturedOrRepaintedZones?.length || 0})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('engine')}
                        className={cn(
                          'py-2 px-1.5 rounded-xl text-[11px] font-black transition-all flex flex-col items-center gap-1',
                          activeTab === 'engine'
                            ? 'bg-emerald-500 text-slate-950'
                            : 'text-white/70 hover:bg-white/5'
                        )}
                      >
                        <Cog size={14} />
                        <span>المحرك</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('checklist')}
                        className={cn(
                          'py-2 px-1.5 rounded-xl text-[11px] font-black transition-all flex flex-col items-center gap-1',
                          activeTab === 'checklist'
                            ? 'bg-indigo-500 text-white'
                            : 'text-white/70 hover:bg-white/5'
                        )}
                      >
                        <ClipboardCheck size={14} />
                        <span>الميدان</span>
                      </button>
                    </div>

                    {/* Tab 1: Findings & Bounding Boxes List */}
                    {activeTab === 'frames' && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { id: 'all', label: 'الكل' },
                            { id: 'scratches', label: 'خدوش وضربات' },
                            { id: 'body_paint', label: 'صباغة وإعادة تصنيع' },
                            { id: 'engine_missing', label: 'المحرك والنواقص' },
                          ].map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setCategoryFilter(f.id as any)}
                              className={cn(
                                'px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all',
                                categoryFilter === f.id
                                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                                  : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                              )}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>

                        <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-0.5">
                          {filteredFindings.length === 0 ? (
                            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-200 flex items-center gap-2">
                              <CheckCircle2 size={18} />
                              <span>لا توجد ملاحظات مشكوك فيها في هذا التصنيف.</span>
                            </div>
                          ) : (
                            filteredFindings.map((f, idx) => {
                              const style = SEVERITY_COLORS[f.severity] || SEVERITY_COLORS.warning;
                              const isSelected = selectedFindingId === f.id;
                              return (
                                <button
                                  key={f.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedFindingId(f.id);
                                    setActiveImageIdx(f.imageIndex);
                                  }}
                                  className={cn(
                                    'w-full text-right rounded-2xl border p-3 transition-all space-y-1.5',
                                    isSelected
                                      ? `${style.border} bg-white/10 shadow-lg`
                                      : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
                                  )}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className={cn('px-2 py-0.5 rounded text-[10px] font-black shrink-0', style.badge)}>
                                        #{idx + 1}
                                      </span>
                                      <span className="text-xs font-black text-white truncate">{f.title}</span>
                                    </div>
                                    <span className="text-[10px] text-white/55 shrink-0">صورة #{f.imageIndex + 1}</span>
                                  </div>
                                  <p className="text-[11px] text-white/70 line-clamp-2">{f.evidence}</p>
                                  <div className="flex flex-wrap items-center gap-2 text-[10px] text-amber-300 font-bold">
                                    <span>{CATEGORY_LABELS[f.category] || f.category}</span>
                                    {f.remanufacturedOrRepaintedLikelihood > 0 && (
                                      <span>• احتمال صباغة/تصنيع: {f.remanufacturedOrRepaintedLikelihood}%</span>
                                    )}
                                  </div>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}

                    {/* Tab 2: Repainted / Remanufactured Zones + All Scenarios */}
                    {activeTab === 'repaint' && (
                      <div className="space-y-3 max-h-[460px] overflow-y-auto">
                        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-100 leading-relaxed">
                          <strong className="block text-amber-300 mb-1">تحليل الطلاء والهيكل:</strong>
                          {report.paintAndBodyAnalysis}
                        </div>

                        {report.remanufacturedOrRepaintedZones?.map((zone, i) => (
                          <div
                            key={i}
                            className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs sm:text-sm font-black text-white">{zone.zoneName}</span>
                              <span
                                className={cn(
                                  'px-2.5 py-0.5 rounded-full text-[10px] font-black border',
                                  zone.status.includes('أصلية')
                                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                                    : zone.status.includes('مشكوك')
                                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/35'
                                      : 'bg-rose-500/20 text-rose-300 border-rose-500/35'
                                )}
                              >
                                {zone.status} ({zone.confidence}%)
                              </span>
                            </div>
                            <p className="text-xs text-white/75">{zone.evidence}</p>
                            {zone.probabilities?.length > 0 && (
                              <ul className="space-y-1 pt-1">
                                {zone.probabilities.map((prob, pi) => (
                                  <li key={pi} className="text-[11px] text-cyan-200/90 flex items-start gap-1.5">
                                    <HelpCircle size={12} className="shrink-0 mt-0.5 text-cyan-400" />
                                    <span>{prob}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}

                        {report.allPossibleScenariosSummary?.length > 0 && (
                          <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-3.5 space-y-2">
                            <h4 className="text-xs font-black text-cyan-300">ملخص جميع الاحتمالات الممكنة للسيارة:</h4>
                            <ul className="space-y-1.5 text-xs text-white/85">
                              {report.allPossibleScenariosSummary.map((s, i) => (
                                <li key={i} className="flex items-start gap-2">
                                  <span className="text-cyan-400 font-black">•</span>
                                  <span>{s}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {report.missingOrDamagedGeneralItems?.length > 0 && (
                          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 space-y-2">
                            <h4 className="text-xs font-black text-rose-300">أشياء ناقصة أو تالفة ملاحظة في الصور:</h4>
                            <ul className="space-y-1 text-xs text-rose-100">
                              {report.missingOrDamagedGeneralItems.map((item, i) => (
                                <li key={i}>• {item}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Tab 3: Engine Bay Forensics */}
                    {activeTab === 'engine' && (
                      <div className="space-y-3 max-h-[460px] overflow-y-auto">
                        {!report.engineInspection?.engineDetected ? (
                          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 text-center space-y-3">
                            <Wrench size={28} className="text-amber-300 mx-auto" />
                            <h4 className="text-sm font-black text-white">لم يتم رصد صورة واضحة للمحرك في صور الإعلان</h4>
                            <p className="text-xs text-white/75 leading-relaxed">
                              {report.engineInspection?.summary ||
                                'أضف صورة واضحة تحت غطاء المحرك (الكابو مفتوح) ليتمكن الخبير من كشف الأغطية الناقصة، التسريبات، الأسلاك، أو القطع المستبدلة.'}
                            </p>
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-black text-xs inline-flex items-center gap-2"
                            >
                              <Camera size={15} />
                              <span>إضافة صورة المحرك الآن</span>
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-black text-emerald-300">حالة حجرة المحرك</span>
                                <span className="px-2.5 py-0.5 rounded-full bg-black/40 text-white text-[11px] font-black">
                                  {report.engineInspection.overallStatus}
                                </span>
                              </div>
                              <p className="text-xs text-white/85 leading-relaxed">{report.engineInspection.summary}</p>
                              {report.engineInspection.estimatedEngineRepairDzd > 0 && (
                                <p className="text-[11px] font-black text-amber-300 pt-1">
                                  تقدير مصاريف تدارك ملاحظات المحرك:{' '}
                                  {report.engineInspection.estimatedEngineRepairDzd.toLocaleString()} دج
                                </p>
                              )}
                            </div>

                            {/* Missing Engine Parts */}
                            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 space-y-2">
                              <h4 className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                                <ShieldAlert size={14} /> أشياء ناقصة أو منزوعة ({report.engineInspection.missingParts.length})
                              </h4>
                              {report.engineInspection.missingParts.length === 0 ? (
                                <p className="text-xs text-emerald-300">لم يتم رصد أغطية أو أجزاء ناقصة ظاهرة.</p>
                              ) : (
                                report.engineInspection.missingParts.map((m, i) => (
                                  <div key={i} className="rounded-xl bg-black/40 border border-amber-500/25 p-2.5 text-xs space-y-0.5">
                                    <p className="font-black text-amber-200">{m.name}</p>
                                    <p className="text-white/75">{m.details}</p>
                                  </div>
                                ))
                              )}
                            </div>

                            {/* Damaged / Faulty Parts */}
                            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 space-y-2">
                              <h4 className="text-xs font-black text-rose-300 flex items-center gap-1.5">
                                <AlertTriangle size={14} /> أشياء معطلة / متضررة / تسريبات ({report.engineInspection.damagedOrFaultyParts.length})
                              </h4>
                              {report.engineInspection.damagedOrFaultyParts.length === 0 ? (
                                <p className="text-xs text-emerald-300">لا توجد أعطال أو تشققات ظاهرة في الصورة.</p>
                              ) : (
                                report.engineInspection.damagedOrFaultyParts.map((d, i) => (
                                  <div key={i} className="rounded-xl bg-black/40 border border-rose-500/25 p-2.5 text-xs space-y-0.5">
                                    <p className="font-black text-rose-200">{d.name}</p>
                                    <p className="text-white/75">{d.details}</p>
                                  </div>
                                ))
                              )}
                              {report.engineInspection.fluidAndLeakSigns?.length > 0 && (
                                <div className="pt-1 space-y-1">
                                  {report.engineInspection.fluidAndLeakSigns.map((sign, si) => (
                                    <p key={si} className="text-[11px] text-rose-200">
                                      • {sign}
                                    </p>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* Replaced / Remanufactured / Non-OEM Parts */}
                            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 space-y-2">
                              <h4 className="text-xs font-black text-cyan-300 flex items-center gap-1.5">
                                <Wrench size={14} /> قطع مستبدلة أو غير أصلية ({report.engineInspection.replacedOrNonOriginalParts.length})
                              </h4>
                              {report.engineInspection.replacedOrNonOriginalParts.length === 0 ? (
                                <p className="text-xs text-emerald-300">المكونات الظاهرة تبدو متناسقة مع القطع الأصلية.</p>
                              ) : (
                                report.engineInspection.replacedOrNonOriginalParts.map((r, i) => (
                                  <div key={i} className="rounded-xl bg-black/40 border border-cyan-500/25 p-2.5 text-xs space-y-0.5">
                                    <div className="flex justify-between gap-2">
                                      <p className="font-black text-cyan-200">{r.name}</p>
                                      <span className="text-[10px] text-amber-300 font-bold">{r.likelihood}</span>
                                    </div>
                                    <p className="text-white/75">{r.details}</p>
                                  </div>
                                ))
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {/* Tab 4: Field Inspection Checklist */}
                    {activeTab === 'checklist' && (
                      <div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/5 p-4 space-y-3 max-h-[460px] overflow-y-auto">
                        <h4 className="text-xs font-black text-indigo-300 flex items-center gap-1.5">
                          <SearchCheck size={16} /> خطوات التحقق الميداني قبل دفع العربون:
                        </h4>
                        <div className="space-y-2">
                          {(report.buyerFieldChecklist || []).map((item, idx) => (
                            <label
                              key={idx}
                              className={cn(
                                'flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer text-xs transition-all',
                                checkedItems[idx]
                                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200 line-through opacity-75'
                                  : 'bg-black/40 border-white/10 text-white/85'
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(checkedItems[idx])}
                                onChange={(e) =>
                                  setCheckedItems((prev) => ({ ...prev, [idx]: e.target.checked }))
                                }
                                className="mt-0.5 accent-emerald-500"
                              />
                              <span className="leading-relaxed">{item}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
