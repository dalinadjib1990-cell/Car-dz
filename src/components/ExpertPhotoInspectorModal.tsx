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
  ZoomIn,
  HelpCircle,
  ClipboardCheck,
  RefreshCw,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { toast } from 'sonner';
import DefectZoomModal, { ZoomableDefect } from './DefectZoomModal';
import { mapBoxToSvgCoords } from '../utils/visualInspectionMath';
import { postJsonWithHandling } from '../utils/apiClient';

export interface PerImageReport {
  imageIndex: number;
  view_type: string;
  image_clarity?: 'clear' | 'moderate' | 'blurry_or_unusable';
  is_sufficient_for_report?: boolean;
  image_quality_note: string;
  is_clean_car: boolean;
  is_engine_bay: boolean;
  is_interior_view?: boolean;
  condition_score: number | null;
  summary: string;
  paint_analysis: string;
  uninspected_areas?: string[];
  invalid_coordinates_count: number;
  error?: string;
  defects: ZoomableDefect[];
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
  estimatedEngineRepairDzd: number | null;
}

export interface PhotoInspectionReport {
  analyzedImagesCount: number;
  usableImagesCount?: number;
  failedImagesCount: number;
  insufficientQualityReport?: boolean;
  insufficientQualityReason?: string;
  invalidCoordinatesTotal: number;
  overallConditionScore: number | null;
  overallTrustLevel: string;
  executiveSummary: string;
  paintAndBodyAnalysis: string;
  uninspectedAreas?: string[];
  perImageReports: PerImageReport[];
  defects: ZoomableDefect[];
  remanufacturedOrRepaintedZones: RemanufacturedZone[];
  engineInspection: EngineInspectionReport;
  missingOrDamagedGeneralItems: string[];
  allPossibleScenariosSummary: string[];
  buyerFieldChecklist: string[];
  estimatedTotalCosmeticAndMechanicalFixDzd: number | null;
  costDisclaimer?: string;
  visualVsMechanicalDisclaimer?: string;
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

const SEVERITY_BADGE: Record<string, { label: string; cls: string }> = {
  high: { label: 'خطورة عالية', cls: 'bg-rose-600/25 text-rose-300 border-rose-500/40' },
  medium: { label: 'متوسطة', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  low: { label: 'بسيطة', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' },
};

function compressImageToDataUrl(file: File, maxDim = 1100, quality = 0.78): Promise<string> {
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
  const [naturalDims, setNaturalDims] = useState<Record<number, { width: number; height: number }>>({});
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [report, setReport] = useState<PhotoInspectionReport | null>(null);
  const [selectedDefectId, setSelectedDefectId] = useState<string | null>(null);
  const [zoomDefect, setZoomDefect] = useState<ZoomableDefect | null>(null);
  const [showFrames, setShowFrames] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'confirmed' | 'suspected'>('all');
  const [activeTab, setActiveTab] = useState<'frames' | 'repaint' | 'engine' | 'checklist'>('frames');
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasAutoRunRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      hasAutoRunRef.current = false;
      setZoomDefect(null);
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
    setNaturalDims({});
    setReport(null);
    setErrorMsg(null);
    setSelectedDefectId(null);
    setZoomDefect(null);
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
      const payloadImages = targetList.slice(0, 8).map((item) => {
        if (item.src.startsWith('data:')) return { base64: item.src };
        const resolvedUrl = item.src.startsWith('/')
          ? new URL(item.src, window.location.origin).toString()
          : item.src;
        return { url: resolvedUrl };
      });

      const parsed = await postJsonWithHandling<PhotoInspectionReport>(
        '/api/gemini/inspect-car-photos',
        {
          images: payloadImages,
          adContext: adContext || {},
        },
        { timeoutMs: 65000 }
      );
      setReport(parsed);

      const firstDef = parsed.defects?.[0];
      if (firstDef) {
        setSelectedDefectId(firstDef.id);
        setActiveImageIdx(firstDef.imageIndex || 0);
      } else {
        setSelectedDefectId(null);
      }

      if (parsed.insufficientQualityReport) {
        toast.warning('الصور غير واضحة أو غير كافية — يرجى رفع صور أوضح لإتمام التقرير.');
      } else if (parsed.invalidCoordinatesTotal > 0) {
        toast.warning(`تنبيه: ${parsed.invalidCoordinatesTotal} ملاحظة لم ترجع إحداثيات دقيقة فلم يُرسم لها مربع.`);
      } else {
        toast.success('اكتمل الفحص البصري للصور بنجاح');
      }
    } catch (err: any) {
      const msg = err?.message || 'حدث خطأ أثناء تحليل الصور — لم يتم عرض أي نتائج وهمية.';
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
      toast.error('الحد الأقصى للفحص هو 8 صور في المرة الواحدة');
      e.target.value = '';
      return;
    }

    const MAX_IMAGE_MB = 15;
    const picked = Array.from(files).slice(0, remainingSlots);
    const added: InspectorImageItem[] = [];
    for (let i = 0; i < picked.length; i++) {
      const file = picked[i];
      if (!file.type || !file.type.startsWith('image/')) {
        toast.error(`الملف "${file.name}" ليس صورة صالحة. يرجى اختيار صور JPG أو PNG أو WEBP.`);
        continue;
      }
      if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
        toast.error(`حجم الصورة "${file.name}" يتجاوز ${MAX_IMAGE_MB} ميجابايت.`);
        continue;
      }
      try {
        const compressed = await compressImageToDataUrl(file);
        added.push({
          id: `up_${Date.now()}_${i}`,
          src: compressed,
          sourceType: 'upload',
          label: file.name,
        });
      } catch {
        toast.error(`تعذر قراءة الصورة ${file.name}`);
      }
    }

    if (added.length > 0) {
      const updated = [...images, ...added];
      setImages(updated);
      setActiveImageIdx(images.length);
      if (images.length === 0) {
        // Auto-start when user uploads photos in standalone mode!
        runInspection(updated);
      } else {
        toast.success(`تمت إضافة ${added.length} صورة — اضغط "إعادة التحليل" لفحصها`);
      }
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

  const filteredDefects = useMemo(() => {
    if (!report?.defects) return [];
    return report.defects.filter((d) => {
      if (statusFilter === 'confirmed') return d.visual_status === 'confirmed';
      if (statusFilter === 'suspected') return d.visual_status === 'suspected';
      return true;
    });
  }, [report?.defects, statusFilter]);

  const currentImageReport = useMemo(
    () => report?.perImageReports?.find((r) => r.imageIndex === activeImageIdx) || null,
    [report?.perImageReports, activeImageIdx]
  );

  const currentImageSvgDefects = useMemo(
    () =>
      filteredDefects.filter(
        (d) => d.imageIndex === activeImageIdx && d.has_valid_box && d.bounding_box !== null
      ),
    [filteredDefects, activeImageIdx]
  );

  const stepZoomDefect = (dir: 1 | -1) => {
    if (!zoomDefect || filteredDefects.length === 0) return;
    const idx = filteredDefects.findIndex((d) => d.id === zoomDefect.id);
    const nextIdx = idx === -1 ? 0 : (idx + dir + filteredDefects.length) % filteredDefects.length;
    const next = filteredDefects[nextIdx];
    setZoomDefect(next);
    setSelectedDefectId(next.id);
    setActiveImageIdx(next.imageIndex);
  };

  if (!isOpen) return null;

  const activeImg = images[activeImageIdx];
  const nat = naturalDims[activeImageIdx] || { width: 1000, height: 1000 };
  const strokeUnit = Math.max(3, nat.width * 0.0045);
  const fontUnit = Math.max(16, nat.width * 0.022);
  const badgeH = Math.max(24, nat.width * 0.032);
  const badgeW = Math.max(34, nat.width * 0.044);

  const hasNumericScore =
    typeof report?.overallConditionScore === 'number' && Number.isFinite(report.overallConditionScore);
  const scoreValue = hasNumericScore ? (report!.overallConditionScore as number) : 0;
  const scoreColor = !hasNumericScore
    ? 'text-amber-300 border-amber-500/40 bg-amber-500/15'
    : scoreValue >= 80
      ? 'text-emerald-400 border-emerald-500/40 bg-emerald-500/15'
      : scoreValue >= 55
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
                <span>AI Visual Car Inspector — الفحص البصري المجهري</span>
                <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/30">
                  <Sparkles size={10} /> SVG + Zoom
                </span>
              </h2>
              <p className="text-[11px] text-white/55 truncate">
                فحص مستقل لكل صورة • مربعات حمراء للضرر الظاهر وبرتقالية للاشتباه • اضغط على أي مربع للتكبير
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
            >
              <Camera size={15} />
              <span className="hidden sm:inline">تصوير / إضافة صور</span>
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
          {images.length === 0 && (
            <div className="rounded-3xl border-2 border-dashed border-cyan-500/40 bg-cyan-500/5 p-8 sm:p-12 text-center space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 flex items-center justify-center mx-auto">
                <Camera size={32} />
              </div>
              <div className="space-y-2 max-w-lg mx-auto">
                <h3 className="text-lg sm:text-xl font-black text-white">
                  صوّر السيارة أو ارفع صورها ليحللها الخبير بمربعات دقيقة
                </h3>
                <p className="text-xs sm:text-sm text-white/65 leading-relaxed">
                  يتم فحص كل صورة بشكل مستقل لاكتشاف الخدوش والانبعاجات والصدأ واختلاف الطلاء وحالة المحرك، مع رسم مربعات حمراء للضرر الظاهر وبرتقالية للاشتباه وإمكانية تكبير أي منطقة بلمسة واحدة.
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white font-black text-sm inline-flex items-center gap-2 shadow-xl shadow-cyan-500/25"
              >
                <Plus size={18} />
                <span>تصوير أو اختيار صور السيارة</span>
              </button>
            </div>
          )}

          {images.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* LEFT: Original Photo + SVG Bounding Box Layer */}
              <div className="lg:col-span-7 space-y-3">
                {/* Legend & Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white/5 border border-white/10 rounded-2xl p-2.5">
                  <div className="flex flex-wrap items-center gap-2">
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
                      <span>{showFrames ? 'إخفاء المربعات' : 'إظهار المربعات'}</span>
                    </button>

                    <div className="flex items-center gap-2 text-[11px] font-bold">
                      <span className="inline-flex items-center gap-1 text-red-400">
                        <span className="w-2.5 h-2.5 rounded-sm bg-red-500 inline-block" /> ضرر ظاهر
                      </span>
                      <span className="inline-flex items-center gap-1 text-orange-400">
                        <span className="w-2.5 h-2.5 rounded-sm bg-orange-500 inline-block" /> اشتباه
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => runInspection(images)}
                    disabled={analyzing}
                    className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white text-xs font-black flex items-center gap-1.5 shadow-lg shadow-cyan-500/20 disabled:opacity-50"
                  >
                    {analyzing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                    <span>{analyzing ? 'جاري فحص كل صورة...' : report ? 'إعادة التحليل' : 'تحليل الصور الآن'}</span>
                  </button>
                </div>

                {/* SVG Overlay Canvas Stage */}
                <div className="rounded-2xl border border-white/15 bg-[#04070b] p-2 sm:p-3 flex items-center justify-center min-h-[260px] relative">
                  {activeImg && (
                    <div className="relative inline-block max-w-full leading-none">
                      <img
                        src={activeImg.src}
                        alt={`صورة السيارة ${activeImageIdx + 1}`}
                        onLoad={(e) => {
                          const nw = e.currentTarget.naturalWidth || 1000;
                          const nh = e.currentTarget.naturalHeight || 1000;
                          setNaturalDims((prev) => ({
                            ...prev,
                            [activeImageIdx]: { width: nw, height: nh },
                          }));
                        }}
                        className="block w-auto h-auto max-w-full max-h-[55vh] select-none rounded-xl"
                      />

                      {/* Exact SVG Bounding Boxes Layer */}
                      {showFrames && !analyzing && currentImageSvgDefects.length > 0 && (
                        <svg
                          viewBox={`0 0 ${nat.width} ${nat.height}`}
                          className="absolute inset-0 w-full h-full pointer-events-none rounded-xl"
                        >
                          {currentImageSvgDefects.map((defect) => {
                            if (!defect.bounding_box) return null;
                            const { x, y, width, height } = mapBoxToSvgCoords(
                              defect.bounding_box,
                              nat.width,
                              nat.height
                            );
                            const isConfirmed = defect.visual_status === 'confirmed';
                            const stroke = isConfirmed ? '#ef4444' : '#f97316';
                            const fill = isConfirmed ? 'rgba(239, 68, 68, 0.14)' : 'rgba(249, 115, 22, 0.14)';
                            const isSelected = selectedDefectId === defect.id;

                            // Position number badge right next to the box without clipping off-canvas
                            const labelX = Math.max(2, Math.min(nat.width - badgeW - 2, x));
                            const labelY = y >= badgeH + 4 ? y - badgeH - 2 : Math.min(nat.height - badgeH - 2, y + 4);

                            return (
                              <g
                                key={defect.id}
                                className="pointer-events-auto cursor-pointer"
                                onClick={() => {
                                  setSelectedDefectId(defect.id);
                                  setZoomDefect(defect);
                                }}
                              >
                                <rect
                                  x={x}
                                  y={y}
                                  width={width}
                                  height={height}
                                  fill={fill}
                                  stroke={stroke}
                                  strokeWidth={isSelected ? strokeUnit * 1.45 : strokeUnit}
                                  strokeDasharray={isConfirmed ? undefined : `${strokeUnit * 2} ${strokeUnit * 1.2}`}
                                  rx={strokeUnit * 1.5}
                                />
                                <rect
                                  x={labelX}
                                  y={labelY}
                                  width={badgeW}
                                  height={badgeH}
                                  rx={strokeUnit * 1.4}
                                  fill={stroke}
                                />
                                <text
                                  x={labelX + badgeW / 2}
                                  y={labelY + badgeH * 0.68}
                                  textAnchor="middle"
                                  fill="#ffffff"
                                  fontSize={fontUnit}
                                  fontWeight="900"
                                >
                                  #{defect.defectNumber}
                                </text>
                              </g>
                            );
                          })}
                        </svg>
                      )}

                      {analyzing && (
                        <div className="absolute inset-0 bg-black/75 backdrop-blur-[2px] rounded-xl flex flex-col items-center justify-center gap-3 p-6 text-center z-40">
                          <Loader2 size={32} className="animate-spin text-cyan-400" />
                          <div className="space-y-1">
                            <p className="text-sm sm:text-base font-black text-white">
                              Gemini يفحص {images.length} صورة بشكل مستقل...
                            </p>
                            <p className="text-xs text-cyan-200/80">
                              تمييز العيوب المؤكدة عن الظلال والانعكاسات وحساب إحداثيات المربعات
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Per-image status alerts (Clean Car / Failed / Invalid Coordinates) */}
                {!analyzing && currentImageReport && (
                  <div className="space-y-2">
                    {currentImageReport.error && (
                      <div className="rounded-2xl border border-rose-500/40 bg-rose-950/35 p-3 text-xs text-rose-200 flex items-center justify-between gap-2">
                        <span>{currentImageReport.error}</span>
                        <button
                          type="button"
                          onClick={() => runInspection(images)}
                          className="px-3 py-1 rounded-lg bg-rose-600 text-white font-black shrink-0"
                        >
                          إعادة المحاولة
                        </button>
                      </div>
                    )}

                    {!currentImageReport.error &&
                      (currentImageReport.is_sufficient_for_report === false ||
                        currentImageReport.image_clarity === 'blurry_or_unusable') && (
                        <div className="rounded-2xl border border-rose-500/45 bg-rose-950/35 p-3 text-xs text-rose-200 flex items-center gap-2">
                          <AlertTriangle size={18} className="text-rose-400 shrink-0" />
                          <span>
                            <strong>صورة غير واضحة كفاية:</strong>{' '}
                            {currentImageReport.image_quality_note ||
                              'يرجى إعادة تصوير هذه الزاوية بوضوح وإضاءة جيدة.'}
                          </span>
                        </div>
                      )}

                    {!currentImageReport.error && currentImageReport.is_clean_car && (
                      <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200 flex items-center gap-2">
                        <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
                        <span>
                          <strong>السيارة سليمة بصرياً في هذه الصورة:</strong> لم تُرصد خدوش أو انبعاجات أو عيوب ظاهرة (مع تجاهل الظلال والانعكاسات).
                        </span>
                      </div>
                    )}

                    {currentImageReport.invalid_coordinates_count > 0 && (
                      <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-center gap-2">
                        <AlertTriangle size={17} className="text-amber-400 shrink-0" />
                        <span>
                          لم يرجع النموذج إحداثيات صالحة لـ {currentImageReport.invalid_coordinates_count} ملاحظة في هذه الصورة؛ تم عرض وصفها في التقرير دون رسم مربعات غير دقيقة.
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Thumbnail Strip */}
                <div className="flex items-center gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                  {images.map((imgItem, idx) => {
                    const imgRep = report?.perImageReports?.find((r) => r.imageIndex === idx);
                    const countOnImg = imgRep?.defects?.length || 0;
                    return (
                      <div key={imgItem.id} className="relative shrink-0">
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
                            <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[9px] font-black">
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
                        {imgRep?.view_type && (
                          <p className="text-[9px] text-white/60 text-center mt-1 max-w-[80px] truncate">
                            {imgRep.view_type}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* RIGHT: Full Inspection Report Panel */}
              <div className="lg:col-span-5 space-y-4">
                {errorMsg && (
                  <div className="rounded-2xl border border-rose-500/40 bg-rose-950/35 p-4 text-xs sm:text-sm text-rose-200 flex items-start gap-2.5">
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
                    <p className="text-sm font-bold text-white">جاهز لفحص {images.length} صورة بشكل مستقل</p>
                    <button
                      type="button"
                      onClick={() => runInspection(images)}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white font-black text-sm"
                    >
                      ابدأ الفحص ورسم المربعات
                    </button>
                  </div>
                )}

                {report && (
                  <>
                    {/* Insufficient Quality Gate Alert */}
                    {report.insufficientQualityReport && (
                      <div className="rounded-2xl border border-amber-500/50 bg-amber-950/35 p-4 text-xs text-amber-100 space-y-2.5">
                        <div className="flex items-start gap-2">
                          <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <p className="font-black text-amber-300">
                              تعذر إصدار تقييم نهائي — الصور الحالية غير واضحة أو غير كافية
                            </p>
                            <p className="leading-relaxed text-amber-100/90">
                              {report.insufficientQualityReason}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
                        >
                          <Camera size={14} />
                          <span>رفع صور أوضح للسيارة والمحرك</span>
                        </button>
                      </div>
                    )}

                    {/* Executive Summary Card */}
                    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="space-y-1">
                          <span className="text-[11px] font-bold text-white/55">نتيجة تقرير الفحص البصري</span>
                          <p className="text-sm font-black text-white">{report.overallTrustLevel}</p>
                        </div>
                        <div className={cn('px-3.5 py-2 rounded-2xl border text-center shrink-0', scoreColor)}>
                          <p className="text-xl font-black leading-none">
                            {hasNumericScore ? report.overallConditionScore : '—'}
                          </p>
                          <p className="text-[10px] font-bold mt-0.5">
                            {hasNumericScore ? '/ 100' : 'غير محدد'}
                          </p>
                        </div>
                      </div>

                      <p className="text-xs text-white/80 leading-relaxed">{report.executiveSummary}</p>

                      {report.uninspectedAreas && report.uninspectedAreas.length > 0 && (
                        <div className="rounded-xl bg-white/[0.03] border border-white/10 p-2.5 space-y-1.5">
                          <p className="text-[11px] font-black text-cyan-300">
                            أجزاء لم يتسنَّ فحصها من الصور المرفوعة:
                          </p>
                          <ul className="space-y-0.5 text-[11px] text-white/75 list-disc pr-4">
                            {report.uninspectedAreas.map((area, idx) => (
                              <li key={idx}>{area}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {report.estimatedTotalCosmeticAndMechanicalFixDzd !== null &&
                        report.estimatedTotalCosmeticAndMechanicalFixDzd > 0 && (
                          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 space-y-1 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="text-amber-200 font-bold">تكلفة الإصلاح التقديرية (استئناسية):</span>
                              <span className="font-black text-amber-300">
                                {report.estimatedTotalCosmeticAndMechanicalFixDzd.toLocaleString()} دج
                              </span>
                            </div>
                            <p className="text-[10px] text-amber-200/80">
                              {report.costDisclaimer || 'تقدير تقريبي للاستئناس وليس عرض سعر رسمياً.'}
                            </p>
                          </div>
                        )}

                      <div className="rounded-xl bg-slate-900/80 border border-white/10 px-3 py-2 text-[10px] text-white/65 leading-relaxed">
                        <strong className="text-white/85">تنبيه مهم: </strong>
                        {report.visualVsMechanicalDisclaimer ||
                          'الفحص البصري يكشف العيوب الظاهرة في الصور فقط ولا يكشف الأعطال الميكانيكية أو الإلكترونية الخفية.'}
                      </div>
                    </div>

                    {/* Report Tabs */}
                    <div className="grid grid-cols-4 gap-1.5 bg-black/50 p-1.5 rounded-2xl border border-white/10">
                      <button
                        type="button"
                        onClick={() => setActiveTab('frames')}
                        className={cn(
                          'py-2 px-1.5 rounded-xl text-[11px] font-black transition-all flex flex-col items-center gap-1',
                          activeTab === 'frames' ? 'bg-cyan-500 text-slate-950' : 'text-white/70 hover:bg-white/5'
                        )}
                      >
                        <Scan size={14} />
                        <span>العيوب ({report.defects.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('repaint')}
                        className={cn(
                          'py-2 px-1.5 rounded-xl text-[11px] font-black transition-all flex flex-col items-center gap-1',
                          activeTab === 'repaint' ? 'bg-amber-500 text-slate-950' : 'text-white/70 hover:bg-white/5'
                        )}
                      >
                        <Paintbrush size={14} />
                        <span>الصباغة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('engine')}
                        className={cn(
                          'py-2 px-1.5 rounded-xl text-[11px] font-black transition-all flex flex-col items-center gap-1',
                          activeTab === 'engine' ? 'bg-emerald-500 text-slate-950' : 'text-white/70 hover:bg-white/5'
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
                          activeTab === 'checklist' ? 'bg-indigo-500 text-white' : 'text-white/70 hover:bg-white/5'
                        )}
                      >
                        <ClipboardCheck size={14} />
                        <span>الفحص</span>
                      </button>
                    </div>

                    {/* Tab 1: Defects List */}
                    {activeTab === 'frames' && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { id: 'all', label: `الكل (${report.defects.length})` },
                            {
                              id: 'confirmed',
                              label: `ضرر مؤكد (${report.defects.filter((d) => d.visual_status === 'confirmed').length})`,
                            },
                            {
                              id: 'suspected',
                              label: `اشتباه (${report.defects.filter((d) => d.visual_status === 'suspected').length})`,
                            },
                          ].map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setStatusFilter(f.id as any)}
                              className={cn(
                                'px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all',
                                statusFilter === f.id
                                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                                  : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                              )}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>

                        <div className="space-y-2.5 max-h-[440px] overflow-y-auto pr-0.5">
                          {filteredDefects.length === 0 ? (
                            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-200 flex items-center gap-2">
                              <CheckCircle2 size={18} />
                              <span>لا توجد عيوب مسجلة في هذا التصنيف.</span>
                            </div>
                          ) : (
                            filteredDefects.map((d) => {
                              const isConfirmed = d.visual_status === 'confirmed';
                              const sev = SEVERITY_BADGE[d.severity] || SEVERITY_BADGE.medium;
                              const isSelected = selectedDefectId === d.id;
                              return (
                                <div
                                  key={d.id}
                                  className={cn(
                                    'rounded-2xl border p-3 transition-all space-y-2',
                                    isSelected
                                      ? isConfirmed
                                        ? 'border-red-500 bg-red-950/20'
                                        : 'border-orange-500 bg-orange-950/20'
                                      : 'border-white/10 bg-white/[0.03]'
                                  )}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span
                                        className={cn(
                                          'px-2 py-0.5 rounded-lg text-[11px] font-black shrink-0',
                                          isConfirmed ? 'bg-red-600 text-white' : 'bg-orange-500 text-slate-950'
                                        )}
                                      >
                                        #{d.defectNumber}
                                      </span>
                                      <div className="min-w-0">
                                        <p className="text-xs font-black text-white truncate">{d.defect_type_ar}</p>
                                        <p className="text-[11px] text-white/60 truncate">{d.location}</p>
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedDefectId(d.id);
                                        setActiveImageIdx(d.imageIndex);
                                        setZoomDefect(d);
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-cyan-600/80 hover:bg-cyan-500 text-white text-[11px] font-black flex items-center gap-1 shrink-0"
                                    >
                                      <ZoomIn size={12} />
                                      <span>تكبير</span>
                                    </button>
                                  </div>

                                  <p className="text-xs text-white/80 leading-relaxed">{d.description}</p>

                                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                                    <span className={cn('px-2 py-0.5 rounded-full border', sev.cls)}>{sev.label}</span>
                                    <span className="px-2 py-0.5 rounded-full bg-white/10 text-cyan-300">
                                      ثقة {d.confidence}%
                                    </span>
                                    <span className="px-2 py-0.5 rounded-full bg-white/5 text-white/60">
                                      صورة #{d.imageIndex + 1}
                                    </span>
                                    {!d.has_valid_box && (
                                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                                        بدون إحداثيات مربع صالحة
                                      </span>
                                    )}
                                  </div>

                                  <div className="text-[11px] text-emerald-300 bg-emerald-500/10 rounded-xl px-2.5 py-1.5">
                                    <strong>الإصلاح المقترح: </strong>
                                    {d.suggested_repair}
                                    {d.cost_confidence_sufficient && d.estimated_cost_dzd ? (
                                      <span className="block text-amber-300 font-black mt-0.5">
                                        التكلفة التقديرية: {d.estimated_cost_dzd.toLocaleString()} دج
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}

                    {/* Tab 2: Repaint & Remanufactured Zones */}
                    {activeTab === 'repaint' && (
                      <div className="space-y-3 max-h-[460px] overflow-y-auto">
                        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-100 leading-relaxed whitespace-pre-line">
                          <strong className="block text-amber-300 mb-1">تحليل الطلاء والهيكل:</strong>
                          {report.paintAndBodyAnalysis}
                        </div>

                        {report.remanufacturedOrRepaintedZones?.map((zone, i) => (
                          <div key={i} className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs sm:text-sm font-black text-white">{zone.zoneName}</span>
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black border bg-amber-500/20 text-amber-300 border-amber-500/35">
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
                      </div>
                    )}

                    {/* Tab 3: Engine Inspection */}
                    {activeTab === 'engine' && (
                      <div className="space-y-3 max-h-[460px] overflow-y-auto">
                        {!report.engineInspection?.engineDetected ? (
                          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 text-center space-y-3">
                            <Wrench size={28} className="text-amber-300 mx-auto" />
                            <h4 className="text-sm font-black text-white">لم تتوفر صورة واضحة للمحرك</h4>
                            <p className="text-xs text-white/75 leading-relaxed">{report.engineInspection?.summary}</p>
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
                                <span className="text-xs font-black text-emerald-300">حالة المحرك</span>
                                <span className="px-2.5 py-0.5 rounded-full bg-black/40 text-white text-[11px] font-black">
                                  {report.engineInspection.overallStatus}
                                </span>
                              </div>
                              <p className="text-xs text-white/85 leading-relaxed">{report.engineInspection.summary}</p>
                            </div>

                            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 space-y-2">
                              <h4 className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                                <ShieldAlert size={14} /> قطع ناقصة ({report.engineInspection.missingParts.length})
                              </h4>
                              {report.engineInspection.missingParts.length === 0 ? (
                                <p className="text-xs text-emerald-300">لا توجد قطع ناقصة ظاهرة.</p>
                              ) : (
                                report.engineInspection.missingParts.map((m, i) => (
                                  <div key={i} className="rounded-xl bg-black/40 border border-amber-500/25 p-2.5 text-xs">
                                    <p className="font-black text-amber-200">{m.name}</p>
                                    <p className="text-white/75">{m.details}</p>
                                  </div>
                                ))
                              )}
                            </div>

                            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 space-y-2">
                              <h4 className="text-xs font-black text-rose-300 flex items-center gap-1.5">
                                <AlertTriangle size={14} /> أعطال / تسريبات ({report.engineInspection.damagedOrFaultyParts.length})
                              </h4>
                              {report.engineInspection.damagedOrFaultyParts.length === 0 ? (
                                <p className="text-xs text-emerald-300">لا توجد أعطال أو تسريبات ظاهرة.</p>
                              ) : (
                                report.engineInspection.damagedOrFaultyParts.map((d, i) => (
                                  <div key={i} className="rounded-xl bg-black/40 border border-rose-500/25 p-2.5 text-xs">
                                    <p className="font-black text-rose-200">{d.name}</p>
                                    <p className="text-white/75">{d.details}</p>
                                  </div>
                                ))
                              )}
                            </div>

                            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 space-y-2">
                              <h4 className="text-xs font-black text-cyan-300 flex items-center gap-1.5">
                                <Wrench size={14} /> قطع مستبدلة أو معدلة ({report.engineInspection.replacedOrNonOriginalParts.length})
                              </h4>
                              {report.engineInspection.replacedOrNonOriginalParts.length === 0 ? (
                                <p className="text-xs text-emerald-300">المكونات الظاهرة متناسقة مع الأصل.</p>
                              ) : (
                                report.engineInspection.replacedOrNonOriginalParts.map((r, i) => (
                                  <div key={i} className="rounded-xl bg-black/40 border border-cyan-500/25 p-2.5 text-xs">
                                    <p className="font-black text-cyan-200">{r.name}</p>
                                    <p className="text-white/75">{r.details}</p>
                                  </div>
                                ))
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {/* Tab 4: Buyer Field Checklist */}
                    {activeTab === 'checklist' && (
                      <div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/5 p-4 space-y-3 max-h-[460px] overflow-y-auto">
                        <h4 className="text-xs font-black text-indigo-300 flex items-center gap-1.5">
                          <SearchCheck size={16} /> قائمة التحقق الميداني قبل الشراء:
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

      {/* Dedicated Zoom Modal when clicking any SVG box */}
      <DefectZoomModal
        isOpen={Boolean(zoomDefect)}
        onClose={() => setZoomDefect(null)}
        defect={zoomDefect}
        imageSrc={zoomDefect ? images[zoomDefect.imageIndex]?.src || '' : ''}
        totalDefectsCount={filteredDefects.length}
        onStepDefect={stepZoomDefect}
      />
    </div>
  );
}
