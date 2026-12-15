import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  HelpCircle,
  Wrench,
  Coins,
  Maximize2,
  Move,
} from 'lucide-react';
import { cn } from '../lib/utils';
import {
  BoundingBoxNormalized,
  clampZoomScale,
  computeInitialZoomForBox,
  mapBoxToSvgCoords,
} from '../utils/visualInspectionMath';

export interface ZoomableDefect {
  id: string;
  defectNumber: number;
  imageIndex: number;
  defect_type: string;
  defect_type_ar: string;
  description: string;
  location: string;
  bounding_box: BoundingBoxNormalized | null;
  has_valid_box: boolean;
  severity: 'high' | 'medium' | 'low';
  confidence: number;
  visual_status: 'confirmed' | 'suspected';
  remanufactured_or_repainted_likelihood: number;
  possibilities: Array<{ scenario: string; likelihood: number }>;
  suggested_repair: string;
  estimated_cost_dzd: number | null;
  cost_confidence_sufficient: boolean;
}

interface DefectZoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  defect: ZoomableDefect | null;
  imageSrc: string;
  totalDefectsCount: number;
  onStepDefect?: (dir: 1 | -1) => void;
}

const SEVERITY_MAP: Record<string, { label: string; badgeClass: string }> = {
  high: { label: 'خطورة عالية', badgeClass: 'bg-rose-600/25 text-rose-300 border-rose-500/40' },
  medium: { label: 'خطورة متوسطة', badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  low: { label: 'خطورة بسيطة', badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' },
};

export default function DefectZoomModal({
  isOpen,
  onClose,
  defect,
  imageSrc,
  totalDefectsCount,
  onStepDefect,
}: DefectZoomModalProps) {
  const [zoom, setZoom] = useState(2.2);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [naturalSize, setNaturalSize] = useState({ width: 1000, height: 1000 });
  const [renderedSize, setRenderedSize] = useState({ width: 0, height: 0 });

  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const pinchRef = useRef<{ active: boolean; startDist: number; startZoom: number }>({
    active: false,
    startDist: 0,
    startZoom: 1,
  });

  const focusOnDefect = (targetBox: BoundingBoxNormalized | null, imgW: number, imgH: number) => {
    if (!targetBox) {
      setZoom(1.8);
      setPan({ x: 0, y: 0 });
      return;
    }
    const { scale, centerXPercent, centerYPercent } = computeInitialZoomForBox(targetBox);
    setZoom(scale);
    if (imgW > 0 && imgH > 0) {
      const dx = ((centerXPercent - 50) / 100) * imgW;
      const dy = ((centerYPercent - 50) / 100) * imgH;
      setPan({ x: -dx * scale, y: -dy * scale });
    } else {
      setPan({ x: 0, y: 0 });
    }
  };

  useEffect(() => {
    if (!isOpen || !defect) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    focusOnDefect(defect.bounding_box, rect?.width || renderedSize.width, rect?.height || renderedSize.height);
  }, [isOpen, defect?.id, imageSrc]);

  if (!isOpen || !defect) return null;

  const isConfirmed = defect.visual_status === 'confirmed';
  const strokeColor = isConfirmed ? '#ef4444' : '#f97316';
  const fillColor = isConfirmed ? 'rgba(239, 68, 68, 0.14)' : 'rgba(249, 115, 22, 0.14)';
  const sevInfo = SEVERITY_MAP[defect.severity] || SEVERITY_MAP.medium;
  const svgRect =
    defect.has_valid_box && defect.bounding_box
      ? mapBoxToSvgCoords(defect.bounding_box, naturalSize.width, naturalSize.height)
      : null;

  const handleImageLoaded = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const imgEl = e.currentTarget;
    const nw = imgEl.naturalWidth || 1000;
    const nh = imgEl.naturalHeight || 1000;
    setNaturalSize({ width: nw, height: nh });
    const rect = imgEl.getBoundingClientRect();
    setRenderedSize({ width: rect.width, height: rect.height });
    focusOnDefect(defect.bounding_box, rect.width, rect.height);
  };

  // Mouse Drag Pan
  const handleMouseDown = (e: React.MouseEvent) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragRef.current.active) return;
    setPan({
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
    });
  };

  const handleMouseUp = () => {
    dragRef.current.active = false;
  };

  // Touch Drag & Pinch-to-Zoom on Mobile
  const getTouchDist = (t1: React.Touch, t2: React.Touch) => {
    const dx = t1.clientX - t2.clientX;
    const dy = t1.clientY - t2.clientY;
    return Math.hypot(dx, dy);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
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
        origX: pan.x,
        origY: pan.y,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchRef.current.active) {
      const dist = getTouchDist(e.touches[0], e.touches[1]);
      if (pinchRef.current.startDist > 0) {
        const nextScale = clampZoomScale(pinchRef.current.startZoom * (dist / pinchRef.current.startDist), 1, 6);
        setZoom(nextScale);
      }
    } else if (e.touches.length === 1 && dragRef.current.active) {
      setPan({
        x: dragRef.current.origX + (e.touches[0].clientX - dragRef.current.startX),
        y: dragRef.current.origY + (e.touches[0].clientY - dragRef.current.startY),
      });
    }
  };

  const handleTouchEnd = () => {
    dragRef.current.active = false;
    pinchRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    setZoom((z) => clampZoomScale(z + delta, 1, 6));
  };

  return (
    <div
      className="fixed inset-0 z-[160] bg-black/92 backdrop-blur-md flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[94dvh] bg-[#0a0f18] border border-white/15 rounded-3xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3 border-b border-white/10 bg-black/40 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={cn(
                'px-2.5 py-1 rounded-xl text-xs font-black shrink-0',
                isConfirmed ? 'bg-red-600 text-white' : 'bg-orange-500 text-slate-950'
              )}
            >
              عيب #{defect.defectNumber}
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-white truncate">
                {defect.defect_type_ar} — {defect.location}
              </h3>
              <p className="text-[11px] text-white/60 truncate">
                {isConfirmed ? 'ضرر ظاهر مؤكد بصرياً (إطار أحمر)' : 'منطقة اشتباه بصري (إطار برتقالي)'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {totalDefectsCount > 1 && onStepDefect && (
              <>
                <button
                  type="button"
                  onClick={() => onStepDefect(-1)}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-white border border-white/10"
                  title="العيب السابق"
                >
                  <ChevronRight size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => onStepDefect(1)}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-white border border-white/10"
                  title="العيب التالي"
                >
                  <ChevronLeft size={16} />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق التكبير"
              className="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-white/75 hover:text-white"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-4">
          {/* Controls Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white/5 border border-white/10 rounded-2xl p-2.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoom((z) => clampZoomScale(z + 0.5, 1, 6))}
                className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-black flex items-center gap-1"
              >
                <ZoomIn size={15} />
                <span>Zoom In</span>
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => clampZoomScale(z - 0.5, 1, 6))}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-black flex items-center gap-1"
              >
                <ZoomOut size={15} />
                <span>Zoom Out</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const rect = canvasRef.current?.getBoundingClientRect();
                  focusOnDefect(defect.bounding_box, rect?.width || renderedSize.width, rect?.height || renderedSize.height);
                }}
                className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-cyan-300 text-xs font-bold flex items-center gap-1"
              >
                <RotateCcw size={14} />
                <span>تركيز على العيب</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs text-white/70">
              <Move size={14} className="text-cyan-400" />
              <span>اسحب للتحريك أو كبّر بإصبعين على الهاتف</span>
              <span className="px-2 py-0.5 rounded-lg bg-black/50 border border-cyan-500/30 font-black text-cyan-300">
                {zoom.toFixed(1)}x
              </span>
            </div>
          </div>

          {/* Side-by-Side: Before Zoom vs Interactive Zoomed Defect */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            {/* 1. Original Photo Before Zoom (Context Reference) */}
            <div className="md:col-span-4 rounded-2xl border border-white/10 bg-[#05080d] p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-black text-white/85">قبل التكبير (موقع العيب)</span>
                <span className="text-[10px] text-white/50">الصورة الكاملة</span>
              </div>
              <div className="flex-1 flex items-center justify-center bg-black/60 rounded-xl overflow-hidden p-2">
                <div className="relative inline-block max-w-full">
                  <img
                    src={imageSrc}
                    alt="الصورة قبل التكبير"
                    className="block max-w-full max-h-[240px] w-auto h-auto select-none rounded-lg"
                  />
                  {svgRect && (
                    <svg
                      viewBox={`0 0 ${naturalSize.width} ${naturalSize.height}`}
                      className="absolute inset-0 w-full h-full pointer-events-none"
                    >
                      <rect
                        x={svgRect.x}
                        y={svgRect.y}
                        width={svgRect.width}
                        height={svgRect.height}
                        fill={fillColor}
                        stroke={strokeColor}
                        strokeWidth={Math.max(4, naturalSize.width * 0.006)}
                        rx={Math.max(4, naturalSize.width * 0.005)}
                      />
                    </svg>
                  )}
                </div>
              </div>
            </div>

            {/* 2. Interactive Zoomed Region (Touch Pinch + Drag Pan) */}
            <div className="md:col-span-8 rounded-2xl border border-cyan-500/35 bg-[#04060a] p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-black text-cyan-300 flex items-center gap-1.5">
                  <Maximize2 size={14} />
                  <span>صورة مكبرة لمنطقة العيب ({zoom.toFixed(1)}x)</span>
                </span>
                <span className="text-[10px] text-white/50">تفاعل مباشر باللمس والماوس</span>
              </div>

              <div
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onWheel={handleWheel}
                style={{ touchAction: 'none' }}
                className="relative flex-1 min-h-[280px] sm:min-h-[340px] bg-black rounded-xl overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing select-none"
              >
                <div
                  ref={canvasRef}
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    transformOrigin: 'center center',
                  }}
                  className="relative inline-block transition-transform duration-75 ease-out"
                >
                  <img
                    src={imageSrc}
                    alt="صورة مكبرة للعيب"
                    onLoad={handleImageLoaded}
                    draggable={false}
                    className="block max-w-full max-h-[340px] w-auto h-auto select-none pointer-events-none"
                  />
                  {svgRect && (
                    <svg
                      viewBox={`0 0 ${naturalSize.width} ${naturalSize.height}`}
                      className="absolute inset-0 w-full h-full pointer-events-none"
                    >
                      <rect
                        x={svgRect.x}
                        y={svgRect.y}
                        width={svgRect.width}
                        height={svgRect.height}
                        fill={fillColor}
                        stroke={strokeColor}
                        strokeWidth={Math.max(2, (naturalSize.width * 0.0045) / Math.max(1, zoom * 0.55))}
                        rx={Math.max(2, naturalSize.width * 0.004)}
                      />
                    </svg>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Defect Report Below Zoomed Region */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn('px-3 py-1 rounded-full text-xs font-black border', sevInfo.badgeClass)}>
                  {sevInfo.label}
                </span>
                <span
                  className={cn(
                    'px-3 py-1 rounded-full text-xs font-black border',
                    isConfirmed
                      ? 'bg-red-500/20 text-red-300 border-red-500/40'
                      : 'bg-orange-500/20 text-orange-300 border-orange-500/40'
                  )}
                >
                  {isConfirmed ? 'مؤكد بصرياً' : 'اشتباه بصري فقط'}
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  درجة الثقة: {defect.confidence}%
                </span>
              </div>

              {defect.cost_confidence_sufficient && defect.estimated_cost_dzd && defect.estimated_cost_dzd > 0 ? (
                <span className="px-3 py-1 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-black flex items-center gap-1.5">
                  <Coins size={14} />
                  <span>التكلفة التقديرية: {defect.estimated_cost_dzd.toLocaleString()} دج</span>
                </span>
              ) : (
                <span className="text-[11px] text-white/55">تقدير التكلفة يتطلب معاينة ميدانية مباشرة</span>
              )}
            </div>

            <div className="space-y-1">
              <p className="text-xs font-bold text-white/60">وصف الضرر والملاحظة:</p>
              <p className="text-sm text-white leading-relaxed">{defect.description}</p>
            </div>

            {defect.possibilities?.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                  <HelpCircle size={14} />
                  <span>الاحتمالات الممكنة:</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {defect.possibilities.map((p, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-black/40 border border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-white/85">{p.scenario}</span>
                      <span className="px-2 py-0.5 rounded bg-white/10 text-amber-300 font-black shrink-0">
                        {p.likelihood}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 text-xs text-emerald-200 flex items-start gap-2">
              <Wrench size={15} className="text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <strong className="text-emerald-300">الإصلاح المقترح: </strong>
                <span>{defect.suggested_repair}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
