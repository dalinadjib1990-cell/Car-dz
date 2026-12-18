import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Camera,
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Compass,
  Upload,
  Trash2,
  ShieldCheck,
  Eye,
  Video,
  ArrowLeftRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../lib/utils';
import { uploadToCloudinary } from '../lib/cloudinary';
import {
  Car360AngleFrame,
  Car360Identity,
  Car360SimulationData,
} from '../types';
import {
  CAR_360_ANGLES,
  base64ToFile,
  compressImageFileToDataUrl,
  extractFramesFromVideoFile,
  validateImageFile,
} from '../utils/car360Utils';
import { postJsonWithHandling } from '../utils/apiClient';

interface Car360GeneratorStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialImages: string[];
  adContext?: {
    title?: string;
    brand?: string;
    model?: string;
    year?: number | string;
  };
  existingSimulation?: Car360SimulationData | null;
  onSavedSimulation: (sim: Car360SimulationData) => Promise<void> | void;
  onOpenViewer?: (sim: Car360SimulationData) => void;
}

interface RefPhotoItem {
  id: string;
  src: string;
  isUploadedFile?: boolean;
}

export default function Car360GeneratorStudioModal({
  isOpen,
  onClose,
  initialImages,
  adContext,
  existingSimulation,
  onSavedSimulation,
  onOpenViewer,
}: Car360GeneratorStudioModalProps) {
  const [studioMode, setStudioMode] = useState<'ai_generate' | 'free_vision'>('ai_generate');
  const [refPhotos, setRefPhotos] = useState<RefPhotoItem[]>([]);
  const [walkaroundFrames, setWalkaroundFrames] = useState<RefPhotoItem[]>([]);
  const [extractingVideo, setExtractingVideo] = useState(false);
  const [classifyingFrames, setClassifyingFrames] = useState(false);
  const [walkProgressPct, setWalkProgressPct] = useState(0);
  const [walkProgressText, setWalkProgressText] = useState('');

  const [extractingIdentity, setExtractingIdentity] = useState(false);
  const [generatingAngles, setGeneratingAngles] = useState(false);
  const [saving, setSaving] = useState(false);

  const [identity, setIdentity] = useState<Car360Identity | null>(null);
  const [angleFrames, setAngleFrames] = useState<Record<number, Car360AngleFrame>>({});
  const [angleErrors, setAngleErrors] = useState<Record<number, string>>({});
  const [currentGeneratingDeg, setCurrentGeneratingDeg] = useState<number | null>(null);
  const [fatalError, setFatalError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const walkPhotosInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      cancelRef.current = true;
      return;
    }
    cancelRef.current = false;
    setFatalError(null);

    const cleanInitial = (initialImages || []).filter((u) => Boolean(u && u.trim()));
    const seed = cleanInitial.slice(0, 5).map((src, i) => ({ id: `seed_${i}`, src }));
    setRefPhotos(seed);
    setWalkaroundFrames(
      cleanInitial.slice(0, 12).map((src, i) => ({ id: `walk_seed_${i}`, src }))
    );

    if (existingSimulation?.identity) {
      setIdentity(existingSimulation.identity);
      const map: Record<number, Car360AngleFrame> = {};
      for (const a of existingSimulation.angles || []) {
        map[a.angleDeg] = a;
      }
      setAngleFrames(map);
      if (existingSimulation.angles?.every((a) => a.modelUsed === 'gemini-vision-walkaround')) {
        setStudioMode('free_vision');
      }
    } else {
      setIdentity(null);
      setAngleFrames({});
    }
    setAngleErrors({});
    setCurrentGeneratingDeg(null);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAddPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const slots = 5 - refPhotos.length;
    if (slots <= 0) {
      toast.error('الحد الأقصى لصور المرجع هو 5 صور');
      e.target.value = '';
      return;
    }

    const picked = Array.from(files).slice(0, slots);
    const added: RefPhotoItem[] = [];
    for (let i = 0; i < picked.length; i++) {
      const validationError = validateImageFile(picked[i]);
      if (validationError) {
        toast.error(validationError);
        continue;
      }
      try {
        const dataUrl = await compressImageFileToDataUrl(picked[i], 960, 0.82);
        added.push({
          id: `up_${Date.now()}_${i}`,
          src: dataUrl,
          isUploadedFile: true,
        });
      } catch {
        toast.error(`تعذر قراءة الصورة ${picked[i].name}`);
      }
    }
    if (added.length > 0) {
      setRefPhotos((prev) => [...prev, ...added].slice(0, 5));
    }
    e.target.value = '';
  };

  const removeRefPhoto = (idx: number) => {
    setRefPhotos((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleVideoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFatalError(null);
    setExtractingVideo(true);
    setWalkProgressPct(5);
    setWalkProgressText('جاري تحضير الفيديو واستخراج اللقطات...');
    try {
      const frames = await extractFramesFromVideoFile(file, 10, 820, 0.78, (cur, total) => {
        const pct = Math.round((cur / total) * 100);
        setWalkProgressPct(pct);
        setWalkProgressText(`استخراج لقطات الفيديو (${cur}/${total})...`);
      });
      setWalkaroundFrames(
        frames.map((src, i) => ({ id: `vframe_${Date.now()}_${i}`, src, isUploadedFile: true }))
      );
      toast.success(`تم استخراج ${frames.length} لقطة من الفيديو بنجاح! اضغط الآن على فرز وحفظ الزوايا.`);
    } catch (err: any) {
      toast.error(err?.message || 'تعذر استخراج اللقطات من الفيديو.');
    } finally {
      setExtractingVideo(false);
      setWalkProgressPct(0);
      setWalkProgressText('');
    }
  };

  const handleAddWalkaroundPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    e.target.value = '';
    if (!files || files.length === 0) return;

    const slots = 12 - walkaroundFrames.length;
    if (slots <= 0) {
      toast.error('الحد الأقصى للقطات هو 12 لقطة');
      return;
    }
    const picked = Array.from(files).slice(0, slots);
    const added: RefPhotoItem[] = [];
    for (let i = 0; i < picked.length; i++) {
      const validationError = validateImageFile(picked[i]);
      if (validationError) {
        toast.error(validationError);
        continue;
      }
      try {
        const dataUrl = await compressImageFileToDataUrl(picked[i], 820, 0.78);
        added.push({
          id: `wup_${Date.now()}_${i}`,
          src: dataUrl,
          isUploadedFile: true,
        });
      } catch {
        toast.error(`تعذر قراءة الصورة ${picked[i].name}`);
      }
    }
    if (added.length > 0) {
      setWalkaroundFrames((prev) => [...prev, ...added].slice(0, 12));
    }
  };

  const handleRunFreeVisionSort = async () => {
    if (walkaroundFrames.length === 0) {
      toast.error('يرجى رفع فيديو دائري حول السيارة أو 4 إلى 8 صور حقيقية أولاً.');
      return;
    }
    setFatalError(null);
    setAngleErrors({});
    setClassifyingFrames(true);
    setWalkProgressPct(20);
    setWalkProgressText(`تحليل وفرز ${walkaroundFrames.length} لقطة عبر Gemini Vision...`);
    try {
      const data = await postJsonWithHandling<any>(
        '/api/gemini/car-360-classify-frames',
        {
          frames: walkaroundFrames.map((f) => f.src),
          adContext: adContext || {},
        },
        { timeoutMs: 60000 }
      );
      const extracted: Car360Identity = data.identity;
      setIdentity(extracted);

      const selectedList: Array<{
        angleDeg: (typeof CAR_360_ANGLES)[number]['angleDeg'];
        labelAr: string;
        frameIndex: number;
        confidence: number;
        mismatchNote?: string;
      }> = data.selectedAngles || [];

      if (selectedList.length === 0) {
        throw new Error('لم يتم رصد زوايا خارجية واضحة للسيارة.');
      }

      const builtFrames: Record<number, Car360AngleFrame> = {};
      const storedRefs: string[] = [];

      for (let i = 0; i < selectedList.length; i++) {
        const item = selectedList[i];
        const srcItem = walkaroundFrames[item.frameIndex];
        if (!srcItem) continue;
        setWalkProgressPct(45 + Math.round(((i + 1) / selectedList.length) * 45));
        setWalkProgressText(`رفع الزاوية ${item.labelAr} (${i + 1}/${selectedList.length})...`);

        let finalUrl = srcItem.src;
        if (!finalUrl.startsWith('http')) {
          finalUrl = await uploadToCloudinary(
            base64ToFile(finalUrl, 'image/jpeg', `car_360_real_${item.angleDeg}.jpg`)
          );
        }
        storedRefs.push(finalUrl);
        builtFrames[item.angleDeg] = {
          angleDeg: item.angleDeg,
          labelAr: item.labelAr,
          imageUrl: finalUrl,
          isConfirmedAngle: true,
          isApproximate: false,
          confidence: Number.isFinite(Number(item.confidence))
            ? Math.max(0, Math.min(100, Math.round(Number(item.confidence))))
            : 0,
          mismatchNote: item.mismatchNote || '',
          modelUsed: 'gemini-vision-walkaround',
        };
      }

      const orderedAngles = CAR_360_ANGLES.map((s) => builtFrames[s.angleDeg]).filter(Boolean);
      if (orderedAngles.length === 0) {
        throw new Error('لم يتم رصد زوايا خارجية كافية للسيارة.');
      }

      setAngleFrames(builtFrames);
      setClassifyingFrames(false);
      setWalkProgressPct(95);
      setWalkProgressText('حفظ العرض في الإعلان...');

      const simData: Car360SimulationData = {
        identity: extracted,
        sourceReferenceImages: storedRefs,
        angles: orderedAngles,
        createdAt: new Date().toISOString(),
        disclaimer:
          'جولة بصرية من لقطات حقيقية للسيارة مرتّبة بالزوايا عبر Gemini Vision (تبديل تفاعلي للصور وليس مجسماً ثلاثي الأبعاد 3D Mesh).',
      };

      setSaving(true);
      await onSavedSimulation(simData);
      setSaving(false);
      setWalkProgressPct(100);
      setWalkProgressText('');
      toast.success(`تم فرز وحفظ ${orderedAngles.length} زاوية حقيقية في عرض 360° بنجاح!`);
    } catch (err: any) {
      setClassifyingFrames(false);
      setSaving(false);
      setWalkProgressPct(0);
      setWalkProgressText('');
      const msg = err?.message || 'تعذر فرز اللقطات حالياً.';
      setFatalError(msg);
      toast.error(msg);
    }
  };

  const generateSingleAngle = async (
    deg: (typeof CAR_360_ANGLES)[number]['angleDeg'],
    activeIdentity: Car360Identity,
    refSources: string[],
    previousGeneratedUrl?: string
  ): Promise<Car360AngleFrame> => {
    const data = await postJsonWithHandling<any>(
      '/api/gemini/car-360-angle',
      {
        angleDeg: deg,
        identity: activeIdentity,
        referenceImages: refSources,
        previousAngleImage: previousGeneratedUrl || null,
      },
      { timeoutMs: 60000 }
    );
    const file = base64ToFile(data.imageDataUrl, data.mimeType || 'image/jpeg', `car_360_${deg}.jpg`);
    const uploadedUrl = await uploadToCloudinary(file);
    const rawConf = Number(data.confidence);

    return {
      angleDeg: deg,
      labelAr: data.labelAr,
      imageUrl: uploadedUrl,
      isConfirmedAngle: Boolean(data.isConfirmedAngle),
      isApproximate: Boolean(data.isApproximate),
      confidence: Number.isFinite(rawConf) ? Math.max(0, Math.min(100, Math.round(rawConf))) : 0,
      mismatchNote: data.mismatchNote || '',
      modelUsed: data.modelUsed || 'gemini-image',
    };
  };

  const handleStartFullGeneration = async () => {
    if (refPhotos.length === 0) {
      toast.error('يرجى رفع أو اختيار صور السيارة أولاً (يفضل 5 صور من زوايا مختلفة)');
      return;
    }

    cancelRef.current = false;
    setFatalError(null);
    setAngleErrors({});
    setExtractingIdentity(true);

    try {
      const refInputs = refPhotos.map((p) => p.src);
      const idData = await postJsonWithHandling<any>(
        '/api/gemini/car-360-identity',
        {
          images: refInputs,
          adContext: adContext || {},
        },
        { timeoutMs: 55000 }
      );
      const extracted: Car360Identity = idData.identity;
      setIdentity(extracted);
      setExtractingIdentity(false);

      // Sequentially generate the 8 angles using all 5 reference photos + continuity link
      setGeneratingAngles(true);
      const collected: Record<number, Car360AngleFrame> = {};
      let prevUrl: string | undefined = undefined;
      let stoppedByFatal: string | null = null;

      for (const spec of CAR_360_ANGLES) {
        if (cancelRef.current) break;
        setCurrentGeneratingDeg(spec.angleDeg);
        try {
          const frame = await generateSingleAngle(spec.angleDeg, extracted, refInputs, prevUrl);
          collected[spec.angleDeg] = frame;
          prevUrl = frame.imageUrl;
          setAngleFrames((prev) => ({ ...prev, [spec.angleDeg]: frame }));
        } catch (angleErr: any) {
          const errMsg = angleErr?.message || `تعذر توليد زاوية ${spec.labelAr}`;
          setAngleErrors((prev) => ({ ...prev, [spec.angleDeg]: errMsg }));
          // If quota/billing/free-tier limit:0 is reached across all keys, stop remaining angles immediately
          if (
            errMsg.includes('Quota') ||
            errMsg.includes('limit: 0') ||
            errMsg.includes('Free Tier') ||
            errMsg.includes('حصة') ||
            errMsg.includes('الفوترة') ||
            errMsg.includes('الباقة المجانية') ||
            errMsg.includes('غير مدعوم')
          ) {
            stoppedByFatal = errMsg;
            setFatalError(errMsg);
            toast.error(errMsg);
            break;
          }
        }
      }

      setCurrentGeneratingDeg(null);
      setGeneratingAngles(false);

      const orderedAngles = CAR_360_ANGLES.map((s) => collected[s.angleDeg]).filter(Boolean);
      if (orderedAngles.length === 0) {
        if (!stoppedByFatal) {
          const fallbackMsg = 'لم يتم توليد أي زاوية بنجاح.';
          setFatalError(fallbackMsg);
          toast.error(fallbackMsg);
        }
        return;
      }

      // Persist source refs as Cloudinary URLs if any were local dataUrls
      const storedRefs: string[] = [];
      for (let i = 0; i < refPhotos.length; i++) {
        const item = refPhotos[i];
        if (item.src.startsWith('http')) {
          storedRefs.push(item.src);
        } else {
          try {
            const url = await uploadToCloudinary(base64ToFile(item.src, 'image/jpeg', `ref_${i}.jpg`));
            storedRefs.push(url);
          } catch {
            // Keep skipping oversize data URL in Firestore doc
          }
        }
      }

      const simData: Car360SimulationData = {
        identity: extracted,
        sourceReferenceImages: storedRefs,
        angles: orderedAngles,
        createdAt: new Date().toISOString(),
        disclaimer:
          'محاكاة بصرية بالذكاء الاصطناعي (AI Visual Simulation) اعتماداً على صور البائع — لا تُعتبر صوراً فوتوغرافية حقيقية ولا تثبت خلو السيارة من العيوب.',
      };

      setSaving(true);
      await onSavedSimulation(simData);
      setSaving(false);
      toast.success(`تم حفظ عرض 360° (${orderedAngles.length}/8 زوايا) بنجاح!`);
    } catch (err: any) {
      setExtractingIdentity(false);
      setGeneratingAngles(false);
      setCurrentGeneratingDeg(null);
      setSaving(false);
      const msg = err?.message || 'فشل إنشاء عرض 360°.';
      setFatalError(msg);
      toast.error(msg);
    }
  };

  const handleRetryAngle = async (spec: (typeof CAR_360_ANGLES)[number]) => {
    if (!identity || refPhotos.length === 0 || generatingAngles) return;
    setCurrentGeneratingDeg(spec.angleDeg);
    setAngleErrors((prev) => {
      const next = { ...prev };
      delete next[spec.angleDeg];
      return next;
    });
    try {
      const refInputs = refPhotos.map((p) => p.src);
      const frame = await generateSingleAngle(spec.angleDeg, identity, refInputs);
      const updatedMap = { ...angleFrames, [spec.angleDeg]: frame };
      setAngleFrames(updatedMap);
      const ordered = CAR_360_ANGLES.map((s) => updatedMap[s.angleDeg]).filter(Boolean);
      await onSavedSimulation({
        identity,
        sourceReferenceImages: refPhotos.map((p) => p.src).filter((u) => u.startsWith('http')),
        angles: ordered,
        createdAt: new Date().toISOString(),
        disclaimer:
          'محاكاة بصرية بالذكاء الاصطناعي (AI Visual Simulation) اعتماداً على صور البائع — لا تُعتبر صوراً فوتوغرافية حقيقية ولا تثبت خلو السيارة من العيوب.',
      });
      toast.success(`تمت إعادة توليد زاوية ${spec.labelAr} وحفظها`);
    } catch (err: any) {
      setAngleErrors((prev) => ({
        ...prev,
        [spec.angleDeg]: err?.message || 'فشل إعادة التوليد',
      }));
    } finally {
      setCurrentGeneratingDeg(null);
    }
  };

  const completedCount = Object.keys(angleFrames).length;
  const progressPct = Math.round((completedCount / 8) * 100);
  const currentOrderedAngles = CAR_360_ANGLES.map((s) => angleFrames[s.angleDeg]).filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-[145] bg-black/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[94dvh] bg-[#090e16] border border-emerald-500/35 rounded-3xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-white/10 bg-gradient-to-l from-emerald-950/50 via-[#0d141f] to-cyan-950/40 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500 to-cyan-500 text-slate-950 flex items-center justify-center shrink-0">
              <Compass size={22} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-black text-white truncate">
                AI 360° Car Simulator — استوديو البائع
              </h2>
              <p className="text-[11px] text-white/60 truncate">
                ارفع حتى 5 صور حقيقية للسيارة ليولّد Gemini Image Generation 8 زوايا تفاعلية وتُحفظ في الإعلان
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-white/70 hover:text-white"
            aria-label="إغلاق"
          >
            <X size={20} />
          </button>
        </div>

        {/* Mode Switcher: AI Image Generation (Paid Key) vs 100% Free Gemini Vision Walkaround */}
        <div className="px-4 sm:px-6 pt-3 pb-2 border-b border-white/10 bg-black/40 flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={extractingIdentity || generatingAngles || classifyingFrames || extractingVideo}
            onClick={() => {
              setStudioMode('ai_generate');
              setFatalError(null);
            }}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border transition-all',
              studioMode === 'ai_generate'
                ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow'
                : 'bg-white/5 text-white/70 border-white/10 hover:text-white'
            )}
          >
            <Sparkles size={14} />
            <span>توليد AI بالصور (يتطلب مفتاح بفوترة)</span>
          </button>
          <button
            type="button"
            disabled={extractingIdentity || generatingAngles || classifyingFrames || extractingVideo}
            onClick={() => {
              setStudioMode('free_vision');
              setFatalError(null);
            }}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border transition-all',
              studioMode === 'free_vision'
                ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow'
                : 'bg-white/5 text-white/70 border-white/10 hover:text-white'
            )}
          >
            <Video size={14} />
            <span>تدوير 360° من فيديو أو صور حقيقية (مجاني 100%)</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {studioMode === 'ai_generate' ? (
            <>
              {/* 1. Reference Photos (Up to 5) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <Camera size={16} className="text-emerald-400" />
                    <span>1. الصور المرجعية الحقيقية للسيارة ({refPhotos.length} / 5)</span>
                  </h3>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleAddPhotos}
                    className="hidden"
                  />
                  {refPhotos.length < 5 && (
                    <button
                      type="button"
                      disabled={extractingIdentity || generatingAngles}
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black text-cyan-300 flex items-center gap-1.5 disabled:opacity-40"
                    >
                      <Upload size={14} />
                      <span>إضافة صورة حقيقية</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-5 gap-2.5">
                  {[0, 1, 2, 3, 4].map((slot) => {
                    const item = refPhotos[slot];
                    return item ? (
                      <div key={item.id} className="relative aspect-square rounded-2xl overflow-hidden border border-white/15 bg-black">
                        <img src={item.src} alt={`مرجع ${slot + 1}`} className="w-full h-full object-cover" />
                        {!extractingIdentity && !generatingAngles && (
                          <button
                            type="button"
                            onClick={() => removeRefPhoto(slot)}
                            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center shadow"
                            title="إزالة"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-black text-white">
                          {slot + 1}
                        </span>
                      </div>
                    ) : (
                      <button
                        key={slot}
                        type="button"
                        disabled={extractingIdentity || generatingAngles}
                        onClick={() => fileInputRef.current?.click()}
                        className="aspect-square rounded-2xl border-2 border-dashed border-white/15 hover:border-emerald-400/50 bg-white/[0.02] flex flex-col items-center justify-center gap-1 text-white/40 hover:text-emerald-300 transition-colors"
                      >
                        <Camera size={18} />
                        <span className="text-[10px] font-bold">صورة {slot + 1}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Primary Action & Live Progress */}
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs sm:text-sm font-black text-white">
                      توليد وحفظ تجربة 360° مرة واحدة للإعلان
                    </p>
                    <p className="text-[11px] text-white/65">
                      تُحفظ الزوايا الثمانية في السحابة وتُعاد استخدامها لكل الزوار بدون استهلاك API متكرر.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={refPhotos.length === 0 || extractingIdentity || generatingAngles || saving}
                    onClick={handleStartFullGeneration}
                    className="px-5 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-emerald-500/20 disabled:opacity-50"
                  >
                    {extractingIdentity || generatingAngles || saving ? (
                      <Loader2 size={17} className="animate-spin" />
                    ) : (
                      <Sparkles size={17} />
                    )}
                    <span>
                      {extractingIdentity
                        ? 'جاري استخراج هوية السيارة...'
                        : generatingAngles
                          ? `جاري توليد الزوايا (${completedCount}/8)...`
                          : saving
                            ? 'جاري الحفظ...'
                            : completedCount > 0
                              ? 'إعادة توليد 8 زوايا'
                              : 'ابدأ استخراج الهوية وتوليد 360°'}
                    </span>
                  </button>
                </div>

                {(extractingIdentity || generatingAngles || completedCount > 0) && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-emerald-300">
                        {extractingIdentity
                          ? 'الخطوة 1: تحليل الصور الخمس واستخراج الهوية البصرية...'
                          : currentGeneratingDeg !== null
                            ? `الخطوة 2: توليد زاوية ${currentGeneratingDeg}° عبر Gemini Image Generation...`
                            : `اكتمل ${completedCount} من 8 زوايا`}
                      </span>
                      <span className="text-white">{progressPct}%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-black/50 overflow-hidden border border-white/10">
                      <div
                        className="h-full bg-gradient-to-l from-emerald-400 to-cyan-400 transition-all duration-300"
                        style={{ width: `${extractingIdentity ? 10 : progressPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {fatalError && (
                  <div className="rounded-xl bg-rose-950/60 border border-rose-500/40 p-3 text-xs text-rose-200 space-y-2.5">
                    <div className="flex items-start gap-2">
                      <AlertTriangle size={16} className="text-rose-400 shrink-0 mt-0.5" />
                      <span>{fatalError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStudioMode('free_vision');
                        setFatalError(null);
                      }}
                      className="w-full py-2.5 px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 transition-colors"
                    >
                      <ArrowLeftRight size={15} />
                      <span>الحل المجاني الآن: أنشئ 360° من فيديو حول السيارة أو 8 صور حقيقية (بدون فوترة)</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              {/* Free Gemini Vision Walkaround / Real Photos Mode */}
              <div className="rounded-2xl border border-cyan-500/35 bg-cyan-500/10 p-4 space-y-3">
                <div className="space-y-1">
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <Video size={17} className="text-cyan-400" />
                    <span>تدوير 360° مجاني 100% عبر Gemini Vision (بدون حاجة لفوترة)</span>
                  </h3>
                  <p className="text-xs text-white/75 leading-relaxed">
                    صوّر فيديو قصير (10–20 ثانية) وأنت تدور حول السيارة أو ارفع حتى 12 صورة حقيقية من عدة جهات؛ يقوم Gemini Vision بفرز كل لقطة تلقائياً حسب زاويتها (0° إلى 315°) وبناء عرض 360° تفاعلي حقيقي!
                  </p>
                </div>

                <input
                  ref={videoInputRef}
                  type="file"
                  accept="video/*"
                  onChange={handleVideoSelected}
                  className="hidden"
                />
                <input
                  ref={walkPhotosInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleAddWalkaroundPhotos}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={extractingVideo || classifyingFrames || saving}
                    onClick={() => videoInputRef.current?.click()}
                    className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs flex items-center gap-2 disabled:opacity-50"
                  >
                    {extractingVideo ? <Loader2 size={15} className="animate-spin" /> : <Video size={15} />}
                    <span>{extractingVideo ? 'جاري استخراج اللقطات من الفيديو...' : 'اختر فيديو حول السيارة'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={extractingVideo || classifyingFrames || saving || walkaroundFrames.length >= 12}
                    onClick={() => walkPhotosInputRef.current?.click()}
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-black text-xs flex items-center gap-2 disabled:opacity-40"
                  >
                    <Upload size={15} />
                    <span>إضافة صور حقيقية ({walkaroundFrames.length}/12)</span>
                  </button>

                  <button
                    type="button"
                    disabled={walkaroundFrames.length === 0 || extractingVideo || classifyingFrames || saving}
                    onClick={handleRunFreeVisionSort}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 font-black text-xs flex items-center gap-2 shadow-lg disabled:opacity-50"
                  >
                    {classifyingFrames || saving ? <Loader2 size={15} className="animate-spin" /> : <Compass size={15} />}
                    <span>
                      {classifyingFrames
                        ? 'جاري فرز الزوايا بـ Gemini Vision...'
                        : saving
                          ? 'جاري الحفظ...'
                          : 'فرز وحفظ 360° الآن (مجاني)'}
                    </span>
                  </button>
                </div>

                {walkaroundFrames.length > 0 && (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 pt-1">
                    {walkaroundFrames.map((item, idx) => (
                      <div key={item.id} className="relative aspect-[4/3] rounded-xl overflow-hidden border border-white/15 bg-black">
                        <img src={item.src} alt={`لقطة ${idx + 1}`} className="w-full h-full object-cover" />
                        {!classifyingFrames && !saving && (
                          <button
                            type="button"
                            onClick={() => setWalkaroundFrames((prev) => prev.filter((_, i) => i !== idx))}
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center"
                          >
                            <Trash2 size={10} />
                          </button>
                        )}
                        <span className="absolute bottom-1 right-1 px-1 rounded bg-black/75 text-[9px] font-black text-white">
                          #{idx + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {(extractingVideo || classifyingFrames || saving) && (
                  <div className="space-y-1.5 bg-black/40 border border-cyan-500/30 rounded-xl p-3">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-cyan-300">{walkProgressText || 'جاري المعالجة...'}</span>
                      <span className="text-white">{walkProgressPct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-black/60 overflow-hidden border border-white/10">
                      <div
                        className="h-full bg-gradient-to-l from-cyan-400 to-emerald-400 transition-all duration-300"
                        style={{ width: `${Math.max(6, walkProgressPct)}%` }}
                      />
                    </div>
                  </div>
                )}

                {fatalError && (
                  <div className="rounded-xl bg-rose-950/60 border border-rose-500/40 p-3 text-xs text-rose-200 flex items-start gap-2">
                    <AlertTriangle size={16} className="text-rose-400 shrink-0 mt-0.5" />
                    <span>{fatalError}</span>
                  </div>
                )}
              </div>
            </>
          )}

          {/* 2. Extracted Vehicle Identity Card */}
          {identity && (
            <div className="rounded-2xl border border-cyan-500/30 bg-cyan-950/15 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-cyan-300">
                <ShieldCheck size={17} />
                <span>الهوية البصرية المستخرجة (المرجع الثابت للتوليد):</span>
              </div>
              <p className="text-xs text-white/85 leading-relaxed">{identity.identitySummaryAr}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="rounded-xl bg-black/40 p-2 border border-white/10">
                  <span className="text-white/50 block">النوع والموديل</span>
                  <strong className="text-white">{identity.brand} {identity.model}</strong>
                </div>
                <div className="rounded-xl bg-black/40 p-2 border border-white/10">
                  <span className="text-white/50 block">اللون والهيكل</span>
                  <strong className="text-white">{identity.colorName} • {identity.bodyType}</strong>
                </div>
                <div className="rounded-xl bg-black/40 p-2 border border-white/10">
                  <span className="text-white/50 block">المصابيح والشبك</span>
                  <strong className="text-white line-clamp-2">{identity.headlights}</strong>
                </div>
                <div className="rounded-xl bg-black/40 p-2 border border-white/10">
                  <span className="text-white/50 block">الجنوط والمرايا</span>
                  <strong className="text-white line-clamp-2">{identity.rims}</strong>
                </div>
              </div>
            </div>
          )}

          {/* 3. 8 Angles Progress Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {CAR_360_ANGLES.map((spec) => {
              const frame = angleFrames[spec.angleDeg];
              const err = angleErrors[spec.angleDeg];
              const isActive = currentGeneratingDeg === spec.angleDeg;

              return (
                <div
                  key={spec.angleDeg}
                  className={cn(
                    'rounded-2xl border p-2.5 flex flex-col gap-2 bg-black/40',
                    frame
                      ? 'border-emerald-500/35'
                      : err
                        ? 'border-rose-500/40'
                        : isActive
                          ? 'border-cyan-400 animate-pulse'
                          : 'border-white/10'
                  )}
                >
                  <div className="flex items-center justify-between text-[11px] font-black">
                    <span className="text-white">{spec.angleDeg}° {spec.shortLabelAr}</span>
                    {frame && (
                      frame.isApproximate || !frame.isConfirmedAngle ? (
                        <span className="text-amber-300 text-[10px]">تقريبية</span>
                      ) : (
                        <CheckCircle2 size={14} className="text-emerald-400" />
                      )
                    )}
                  </div>

                  <div className="aspect-[4/3] rounded-xl bg-black overflow-hidden flex items-center justify-center relative">
                    {frame ? (
                      <img src={frame.imageUrl} alt={spec.labelAr} className="w-full h-full object-cover" />
                    ) : isActive ? (
                      <Loader2 size={22} className="animate-spin text-cyan-400" />
                    ) : err ? (
                      <div className="p-2 text-center space-y-1.5">
                        <AlertTriangle size={18} className="text-rose-400 mx-auto" />
                        <p className="text-[10px] text-rose-200 line-clamp-2">{err}</p>
                        {identity && (
                          <button
                            type="button"
                            onClick={() => handleRetryAngle(spec)}
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-black inline-flex items-center gap-1"
                          >
                            <RefreshCw size={10} /> إعادة
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="text-[10px] text-white/30 font-bold">في الانتظار</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-white/10 bg-black/50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-white/55">
            {studioMode === 'free_vision'
              ? 'عرض 360° بزاويا مصورة حقيقية (تبديل صور متسلسل — وليس مجسماً 3D Mesh)'
              : 'محاكاة بصرية بالذكاء الاصطناعي متعدد الزوايا'} • {currentOrderedAngles.length} / 8 زوايا جاهزة
          </span>
          <div className="flex items-center gap-2">
            {currentOrderedAngles.length > 0 && onOpenViewer && identity && (
              <button
                type="button"
                onClick={() =>
                  onOpenViewer({
                    identity,
                    sourceReferenceImages: refPhotos.map((p) => p.src),
                    angles: currentOrderedAngles,
                    createdAt: new Date().toISOString(),
                    disclaimer:
                      'محاكاة بصرية بالذكاء الاصطناعي (AI Visual Simulation) اعتماداً على صور البائع — لا تُعتبر صوراً فوتوغرافية حقيقية ولا تثبت خلو السيارة من العيوب.',
                  })
                }
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5"
              >
                <Eye size={14} />
                <span>معاينة التدوير 360°</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs"
            >
              إغلاق
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
