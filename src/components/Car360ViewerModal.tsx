import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  RotateCw,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  ShieldAlert,
  Sparkles,
  Camera,
  AlertTriangle,
  CheckCircle2,
  Compass,
  MoveHorizontal,
  RefreshCw,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { Car360SimulationData, Car360AngleFrame } from '../types';
import { computeDragSteps, stepFrameIndex } from '../utils/car360Utils';

interface Car360ViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  simulation: Car360SimulationData | null | undefined;
  originalImages: string[];
  carTitle?: string;
  isOwnerOrAdmin?: boolean;
  onRequestRegenerate?: () => void;
}

export default function Car360ViewerModal({
  isOpen,
  onClose,
  simulation,
  originalImages,
  carTitle,
  isOwnerOrAdmin = false,
  onRequestRegenerate,
}: Car360ViewerModalProps) {
  const [viewMode, setViewMode] = useState<'360' | 'originals'>('360');
  const [activeIndex, setActiveIndex] = useState(0);
  const [origIndex, setOrigIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [autoSpin, setAutoSpin] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showIdentityPanel, setShowIdentityPanel] = useState(false);
  const [loadedIndices, setLoadedIndices] = useState<Record<number, boolean>>({});

  const stageRef = useRef<HTMLDivElement>(null);
  const modalRootRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    accumX: number;
    origPanX: number;
    origPanY: number;
  }>({ active: false, startX: 0, startY: 0, accumX: 0, origPanX: 0, origPanY: 0 });

  const pinchRef = useRef<{ active: boolean; startDist: number; startZoom: number }>({
    active: false,
    startDist: 0,
    startZoom: 1,
  });

  const angles: Car360AngleFrame[] = simulation?.angles || [];
  const isRealWalkaround =
    angles.length > 0 && angles.every((a) => a.modelUsed === 'gemini-vision-walkaround');

  useEffect(() => {
    if (!isOpen) {
      setAutoSpin(false);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    setViewMode(angles.length > 0 ? '360' : 'originals');
    setActiveIndex(0);
    setOrigIndex(0);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setLoadedIndices({});
  }, [isOpen, angles.length]);

  useEffect(() => {
    if (!isOpen || !autoSpin || viewMode !== '360' || angles.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => stepFrameIndex(prev, 1, angles.length));
    }, 650);
    return () => window.clearInterval(timer);
  }, [isOpen, autoSpin, viewMode, angles.length]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (viewMode === '360' && angles.length > 1) {
        if (e.key === 'ArrowRight') {
          setAutoSpin(false);
          setActiveIndex((prev) => stepFrameIndex(prev, 1, angles.length));
        } else if (e.key === 'ArrowLeft') {
          setAutoSpin(false);
          setActiveIndex((prev) => stepFrameIndex(prev, -1, angles.length));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, viewMode, angles.length]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  if (!isOpen) return null;

  const activeFrame = angles[activeIndex] || null;

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && modalRootRef.current?.requestFullscreen) {
        await modalRootRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      } else {
        setIsFullscreen((v) => !v);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  const handleZoomChange = (delta: number) => {
    setZoom((z) => {
      const next = Math.max(1, Math.min(4, Number((z + delta).toFixed(2))));
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  // Mouse & Pointer handlers (Desktop + Universal)
  const onStagePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return; // Handled natively by touch events below for pinch accuracy
    setAutoSpin(false);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      accumX: 0,
      origPanX: pan.x,
      origPanY: pan.y,
    };
  };

  const onStagePointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch' || !dragRef.current.active) return;
    if (zoom > 1) {
      setPan({
        x: dragRef.current.origPanX + (e.clientX - dragRef.current.startX),
        y: dragRef.current.origPanY + (e.clientY - dragRef.current.startY),
      });
      return;
    }
    if (viewMode === '360' && angles.length > 1) {
      const dx = e.clientX - dragRef.current.startX;
      dragRef.current.startX = e.clientX;
      const stageW = stageRef.current?.clientWidth || 360;
      const { steps, remainingPx } = computeDragSteps(dragRef.current.accumX + dx, stageW);
      dragRef.current.accumX = remainingPx;
      if (steps !== 0) {
        setActiveIndex((prev) => stepFrameIndex(prev, steps, angles.length));
      }
    }
  };

  const onStagePointerUp = () => {
    dragRef.current.active = false;
  };

  // Android / Mobile Touch Events (Swipe to rotate 360 + Pinch-to-Zoom + Pan)
  const getTouchDist = (t1: React.Touch, t2: React.Touch) =>
    Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);

  const onStageTouchStart = (e: React.TouchEvent) => {
    setAutoSpin(false);
    if (e.touches.length === 2) {
      pinchRef.current = {
        active: true,
        startDist: getTouchDist(e.touches[0], e.touches[1]),
        startZoom: zoom,
      };
      dragRef.current.active = false;
    } else if (e.touches.length === 1) {
      pinchRef.current.active = false;
      dragRef.current = {
        active: true,
        startX: e.touches[0].clientX,
        startY: e.touches[0].clientY,
        accumX: 0,
        origPanX: pan.x,
        origPanY: pan.y,
      };
    }
  };

  const onStageTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchRef.current.active) {
      const dist = getTouchDist(e.touches[0], e.touches[1]);
      if (pinchRef.current.startDist > 0) {
        const nextZoom = Math.max(
          1,
          Math.min(4, Number((pinchRef.current.startZoom * (dist / pinchRef.current.startDist)).toFixed(2)))
        );
        setZoom(nextZoom);
        if (nextZoom <= 1) setPan({ x: 0, y: 0 });
      }
      return;
    }

    if (e.touches.length === 1 && dragRef.current.active) {
      if (zoom > 1) {
        setPan({
          x: dragRef.current.origPanX + (e.touches[0].clientX - dragRef.current.startX),
          y: dragRef.current.origPanY + (e.touches[0].clientY - dragRef.current.startY),
        });
      } else if (viewMode === '360' && angles.length > 1) {
        const dx = e.touches[0].clientX - dragRef.current.startX;
        dragRef.current.startX = e.touches[0].clientX;
        const stageW = stageRef.current?.clientWidth || 340;
        const { steps, remainingPx } = computeDragSteps(dragRef.current.accumX + dx, stageW);
        dragRef.current.accumX = remainingPx;
        if (steps !== 0) {
          setActiveIndex((prev) => stepFrameIndex(prev, steps, angles.length));
        }
      }
    }
  };

  const onStageTouchEnd = () => {
    dragRef.current.active = false;
    pinchRef.current.active = false;
  };

  return (
    <div
      className="fixed inset-0 z-[140] bg-black/92 backdrop-blur-md flex items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={modalRootRef}
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'w-full bg-[#080d14] border border-emerald-500/30 shadow-2xl flex flex-col overflow-hidden transition-all',
          isFullscreen ? 'h-[100dvh] max-w-none rounded-none' : 'max-w-5xl h-[96dvh] sm:h-[92dvh] rounded-none sm:rounded-3xl'
        )}
      >
        {/* Top Header + AI Visual Simulation Honesty Badge */}
        <div className="px-4 sm:px-6 py-3 border-b border-white/10 bg-gradient-to-l from-emerald-950/45 via-[#0b121c] to-cyan-950/35 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500 to-cyan-600 text-slate-950 flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/20">
              <Compass size={21} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-white truncate">
                  {isRealWalkaround ? '360° Real Car Tour' : 'AI 360° Car Simulator'} {carTitle ? `— ${carTitle}` : ''}
                </h2>
                <span
                  className={cn(
                    'px-2 py-0.5 rounded-full text-[10px] font-black border inline-flex items-center gap-1 shrink-0',
                    isRealWalkaround
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                      : 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                  )}
                >
                  <Sparkles size={10} />
                  <span>{isRealWalkaround ? 'Real 360° • Gemini Vision' : 'AI Visual Simulation'}</span>
                </span>
              </div>
              <p className="text-[11px] text-white/60 truncate">
                {isRealWalkaround
                  ? 'اسحب يميناً أو يساراً للتدوير • لقطات حقيقية للسيارة مرتّبة بالذكاء الاصطناعي'
                  : 'اسحب يميناً أو يساراً للتدوير • محاكاة بصرية بالذكاء الاصطناعي وليست بديلاً عن الصور الأصلية'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isOwnerOrAdmin && onRequestRegenerate && (
              <button
                type="button"
                onClick={onRequestRegenerate}
                className="px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-bold text-cyan-300 flex items-center gap-1"
                title="إعادة توليد زوايا 360°"
              >
                <RefreshCw size={14} />
                <span className="hidden sm:inline">إعادة التوليد</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-white/80 hover:text-white border border-white/10"
              aria-label="ملء الشاشة"
            >
              {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-white/80 hover:text-white border border-white/10"
              aria-label="إغلاق"
            >
              <X size={19} />
            </button>
          </div>
        </div>

        {/* Visual Honesty Mandatory Disclaimer Bar */}
        <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/25 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-200 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert size={15} className="text-amber-400 shrink-0" />
            <span className="leading-snug">
              {simulation?.disclaimer ||
                'محاكاة بصرية مولّدة بالذكاء الاصطناعي (AI Visual Simulation) اعتماداً على صور البائع — لا تُعتبر صوراً فوتوغرافية حقيقية ولا تثبت سلامة السيارة أو خلوها من الأضرار.'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setViewMode('360');
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className={cn(
                'px-3 py-1 rounded-lg font-black transition-all',
                viewMode === '360'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-white/10 text-white/75 hover:text-white'
              )}
            >
              عرض 360° ({angles.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('originals');
                setAutoSpin(false);
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className={cn(
                'px-3 py-1 rounded-lg font-black flex items-center gap-1 transition-all',
                viewMode === 'originals'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-white/10 text-white/75 hover:text-white'
              )}
            >
              <Camera size={12} />
              <span>الصور الأصلية ({originalImages.length})</span>
            </button>
          </div>
        </div>

        {/* Main Interactive Stage */}
        <div className="flex-1 flex flex-col overflow-y-auto p-3 sm:p-5 gap-3">
          {viewMode === '360' && angles.length > 0 && (
            <>
              <div
                ref={stageRef}
                onPointerDown={onStagePointerDown}
                onPointerMove={onStagePointerMove}
                onPointerUp={onStagePointerUp}
                onPointerCancel={onStagePointerUp}
                onTouchStart={onStageTouchStart}
                onTouchMove={onStageTouchMove}
                onTouchEnd={onStageTouchEnd}
                style={{ touchAction: zoom > 1 ? 'none' : 'pan-y' }}
                className="relative flex-1 min-h-[290px] sm:min-h-[380px] rounded-2xl border border-white/15 bg-gradient-to-b from-[#0e1520] via-[#090e16] to-[#05080d] overflow-hidden select-none cursor-grab active:cursor-grabbing flex items-center justify-center"
              >
                {/* Stacked preloaded frames for smooth zero-flicker rotation */}
                <div
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    transformOrigin: 'center center',
                  }}
                  className="relative w-full h-full flex items-center justify-center transition-transform duration-75 ease-out"
                >
                  {angles.map((frame, idx) => (
                    <img
                      key={`${frame.angleDeg}_${idx}`}
                      src={frame.imageUrl}
                      alt={frame.labelAr}
                      draggable={false}
                      onLoad={() =>
                        setLoadedIndices((prev) => (prev[idx] ? prev : { ...prev, [idx]: true }))
                      }
                      className={cn(
                        'max-w-full max-h-[55dvh] sm:max-h-[60dvh] w-auto h-auto object-contain select-none pointer-events-none transition-opacity duration-150',
                        idx === activeIndex
                          ? 'opacity-100 relative z-10'
                          : 'opacity-0 absolute inset-0 m-auto z-0'
                      )}
                    />
                  ))}
                  {!loadedIndices[activeIndex] && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                      <span className="px-3 py-1.5 rounded-full bg-black/75 border border-white/15 text-[11px] font-bold text-white/80">
                        جاري تحميل الزاوية...
                      </span>
                    </div>
                  )}
                </div>

                {/* Top-right Angle Indicator Overlay */}
                {activeFrame && (
                  <div className="absolute top-3 right-3 z-20 flex flex-wrap items-center gap-1.5">
                    <span className="px-3 py-1 rounded-full bg-black/80 backdrop-blur-md border border-emerald-400/40 text-xs font-black text-emerald-300 flex items-center gap-1.5">
                      <Compass size={13} />
                      <span>زاوية المشاهدة: {activeFrame.angleDeg}° — {activeFrame.labelAr}</span>
                    </span>

                    {activeFrame.modelUsed === 'gemini-vision-walkaround' ? (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 backdrop-blur-md border border-emerald-400/40 text-[11px] font-black text-emerald-300 flex items-center gap-1">
                        <CheckCircle2 size={12} />
                        <span>لقطة حقيقية للسيارة ({activeFrame.confidence}%)</span>
                      </span>
                    ) : activeFrame.isApproximate || !activeFrame.isConfirmedAngle ? (
                      <span className="px-2.5 py-1 rounded-full bg-amber-500/20 backdrop-blur-md border border-amber-400/45 text-[11px] font-black text-amber-300 flex items-center gap-1">
                        <AlertTriangle size={12} />
                        <span>زاوية مولدة تقريبياً</span>
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 backdrop-blur-md border border-emerald-400/40 text-[11px] font-black text-emerald-300 flex items-center gap-1">
                        <CheckCircle2 size={12} />
                        <span>مدعومة بصورة مرجعية ({activeFrame.confidence}%)</span>
                      </span>
                    )}
                  </div>
                )}

                {/* Top-left Permanent AI Simulation / Real Tour Tag */}
                <div className="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-full bg-black/75 border border-white/15 text-[10px] font-black text-white/85">
                  {isRealWalkaround ? 'Real Photos • Gemini Vision' : 'AI Visual Simulation'}
                </div>

                {/* Bottom Touch Drag Hint */}
                {zoom === 1 && (
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-black/75 backdrop-blur-md border border-white/15 text-[11px] text-white/80 flex items-center gap-1.5 pointer-events-none">
                    <MoveHorizontal size={14} className="text-emerald-400" />
                    <span>اسحب يميناً أو يساراً لتدوير السيارة</span>
                  </div>
                )}
              </div>

              {/* Approximate-Angle Note if applicable */}
              {activeFrame?.mismatchNote && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-xs text-amber-200 flex items-center gap-2">
                  <AlertTriangle size={15} className="text-amber-400 shrink-0" />
                  <span>{activeFrame.mismatchNote}</span>
                </div>
              )}

              {/* Controls Toolbar: Rotate Left/Right, Auto-spin, Zoom In/Out */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white/5 border border-white/10 rounded-2xl p-2.5 shrink-0">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="rotate-right-btn"
                    onClick={() => {
                      setAutoSpin(false);
                      setActiveIndex((prev) => stepFrameIndex(prev, 1, angles.length));
                    }}
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1"
                  >
                    <RotateCw size={15} />
                    <span>دوران يمين</span>
                  </button>
                  <button
                    type="button"
                    data-testid="rotate-left-btn"
                    onClick={() => {
                      setAutoSpin(false);
                      setActiveIndex((prev) => stepFrameIndex(prev, -1, angles.length));
                    }}
                    className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-black flex items-center gap-1"
                  >
                    <RotateCcw size={15} />
                    <span>دوران يسار</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoSpin((s) => !s)}
                    className={cn(
                      'px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1 border',
                      autoSpin
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-white/5 border-white/15 text-white/80 hover:text-white'
                    )}
                  >
                    {autoSpin ? <Pause size={14} /> : <Play size={14} />}
                    <span>{autoSpin ? 'إيقاف' : 'دوران تلقائي'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleZoomChange(0.5)}
                    className="px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-black flex items-center gap-1"
                  >
                    <ZoomIn size={14} />
                    <span>تكبير</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleZoomChange(-0.5)}
                    disabled={zoom <= 1}
                    className="px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-black flex items-center gap-1 disabled:opacity-40"
                  >
                    <ZoomOut size={14} />
                    <span>تصغير</span>
                  </button>
                  <span className="px-2 py-1 rounded-lg bg-black/50 border border-white/10 text-[11px] font-black text-cyan-300">
                    {zoom.toFixed(1)}x
                  </span>
                </div>
              </div>

              {/* 8-Angle Quick Selector Strip + Compass Progress */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar shrink-0">
                {angles.map((frame, idx) => (
                  <button
                    key={frame.angleDeg}
                    type="button"
                    onClick={() => {
                      setAutoSpin(false);
                      setActiveIndex(idx);
                    }}
                    className={cn(
                      'shrink-0 px-3 py-2 rounded-xl border text-center transition-all flex items-center gap-2',
                      idx === activeIndex
                        ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200 shadow-lg shadow-emerald-500/15'
                        : 'border-white/10 bg-white/5 text-white/65 hover:text-white'
                    )}
                  >
                    <img
                      src={frame.imageUrl}
                      alt={frame.labelAr}
                      className="w-10 h-8 rounded-lg object-cover bg-black"
                    />
                    <div className="text-right">
                      <p className="text-[11px] font-black leading-none">{frame.angleDeg}°</p>
                      <p className="text-[10px] opacity-75 mt-0.5">{frame.labelAr.split(' (')[0]}</p>
                    </div>
                  </button>
                ))}
              </div>

              {/* Extracted Identity Summary Collapsible */}
              {simulation?.identity && (
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowIdentityPanel((v) => !v)}
                    className="w-full flex items-center justify-between font-black text-white/85"
                  >
                    <span>
                      الهوية المستخرجة للسيارة: {simulation.identity.brand} {simulation.identity.model} ({simulation.identity.colorName})
                    </span>
                    <span className="text-cyan-400 text-[11px]">
                      {showIdentityPanel ? 'إخفاء التفاصيل ▲' : 'عرض التفاصيل ▼'}
                    </span>
                  </button>
                  {showIdentityPanel && (
                    <div className="mt-2.5 pt-2.5 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-white/75">
                      <p><strong>الهيكل:</strong> {simulation.identity.bodyType}</p>
                      <p><strong>المصابيح:</strong> {simulation.identity.headlights}</p>
                      <p><strong>الشبك:</strong> {simulation.identity.grille}</p>
                      <p><strong>الجنوط:</strong> {simulation.identity.rims}</p>
                      <p><strong>المرايا:</strong> {simulation.identity.mirrors}</p>
                      {simulation.identity.distinctiveDetails?.length > 0 && (
                        <p className="sm:col-span-2">
                          <strong>تفاصيل مميزة:</strong> {simulation.identity.distinctiveDetails.join(' • ')}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* Original Real Seller Photos View */}
          {(viewMode === 'originals' || angles.length === 0) && (
            <div className="flex-1 flex flex-col gap-3">
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
                <Camera size={15} className="text-emerald-400 shrink-0" />
                <span>
                  هذه هي <strong>الصور الفوتوغرافية الأصلية</strong> للسيارة كما رفعها البائع دون أي تعديل أو محاكاة.
                </span>
              </div>
              <div className="flex-1 min-h-[280px] rounded-2xl border border-white/15 bg-black flex items-center justify-center overflow-hidden p-2">
                {originalImages[origIndex] ? (
                  <img
                    src={originalImages[origIndex]}
                    alt={`الصورة الأصلية ${origIndex + 1}`}
                    className="max-w-full max-h-[58dvh] object-contain rounded-xl"
                  />
                ) : (
                  <p className="text-sm text-white/50">لا توجد صور أصلية متاحة.</p>
                )}
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {originalImages.map((src, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setOrigIndex(idx)}
                    className={cn(
                      'w-20 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all',
                      origIndex === idx ? 'border-cyan-400 scale-105' : 'border-white/15 opacity-70 hover:opacity-100'
                    )}
                  >
                    <img src={src} alt={`أصلية ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
