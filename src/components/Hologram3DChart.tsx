import React, { useState, useEffect } from 'react';
import { Sparkles, MapPin, TrendingUp, TrendingDown, Minus, Info } from 'lucide-react';
import { cn } from '../lib/utils';

export interface HologramPoint {
  label: string;
  sublabel?: string;
  price: number;
  changeText?: string;
  status?: 'up' | 'down' | 'stable';
  color?: 'emerald' | 'cyan' | 'amber' | 'rose' | 'violet';
  pinpointNote: string;
  badge?: string;
}

interface Hologram3DChartProps {
  title: string;
  subtitle: string;
  points: HologramPoint[];
  accentColor?: 'emerald' | 'cyan';
}

const COLOR_MAP = {
  emerald: {
    stroke: '#34d399',
    fillTop: 'rgba(52, 211, 153, 0.55)',
    fillSide: 'rgba(16, 185, 129, 0.22)',
    glow: 'rgba(52, 211, 153, 0.85)',
    text: 'text-emerald-300',
    badgeBg: 'bg-emerald-500/20 border-emerald-400/40',
  },
  cyan: {
    stroke: '#22d3ee',
    fillTop: 'rgba(34, 211, 238, 0.55)',
    fillSide: 'rgba(6, 182, 212, 0.22)',
    glow: 'rgba(34, 211, 238, 0.85)',
    text: 'text-cyan-300',
    badgeBg: 'bg-cyan-500/20 border-cyan-400/40',
  },
  amber: {
    stroke: '#fbbf24',
    fillTop: 'rgba(251, 191, 36, 0.55)',
    fillSide: 'rgba(245, 158, 11, 0.22)',
    glow: 'rgba(251, 191, 36, 0.85)',
    text: 'text-amber-300',
    badgeBg: 'bg-amber-500/20 border-amber-400/40',
  },
  rose: {
    stroke: '#fb7185',
    fillTop: 'rgba(251, 113, 133, 0.55)',
    fillSide: 'rgba(244, 63, 94, 0.22)',
    glow: 'rgba(251, 113, 133, 0.85)',
    text: 'text-rose-300',
    badgeBg: 'bg-rose-500/20 border-rose-400/40',
  },
  violet: {
    stroke: '#c084fc',
    fillTop: 'rgba(192, 132, 252, 0.55)',
    fillSide: 'rgba(168, 85, 247, 0.22)',
    glow: 'rgba(192, 132, 252, 0.85)',
    text: 'text-purple-300',
    badgeBg: 'bg-purple-500/20 border-purple-400/40',
  },
};

function normalizeDzd(val: number): number {
  const num = Number(val) || 0;
  if (num > 0 && num < 5000) {
    // Price entered in millions of centimes (e.g., 125 => 1,250,000 DZD)
    return num * 10000;
  }
  return num;
}

function formatMillionsLabel(priceDzd: number): string {
  const normalized = normalizeDzd(priceDzd);
  if (normalized <= 0) return '—';
  const millions = normalized / 10000;
  if (millions >= 10) {
    return Number.isInteger(millions) ? `${millions}M` : `${millions.toFixed(1)}M`;
  }
  return `${millions.toFixed(1)}M`;
}

function formatMillionsArabic(priceDzd: number): string {
  const normalized = normalizeDzd(priceDzd);
  if (normalized <= 0) return 'غير محدد';
  const millions = normalized / 10000;
  const formatted = Number.isInteger(millions) || millions >= 100 ? Math.round(millions) : Number(millions.toFixed(1));
  return `${formatted} مليون`;
}

/**
 * Generates a smooth Catmull-Rom -> Cubic Bezier SVG path through points
 */
function buildSmoothCurveCommands(pts: { x: number; y: number }[], reverse = false): string {
  if (pts.length === 0) return '';
  const list = reverse ? [...pts].reverse() : pts;
  if (list.length === 1) return `M ${list[0].x.toFixed(1)} ${list[0].y.toFixed(1)}`;
  if (list.length === 2) {
    const mx = (list[0].x + list[1].x) / 2;
    return `M ${list[0].x.toFixed(1)} ${list[0].y.toFixed(1)} C ${mx.toFixed(1)} ${list[0].y.toFixed(1)}, ${mx.toFixed(1)} ${list[1].y.toFixed(1)}, ${list[1].x.toFixed(1)} ${list[1].y.toFixed(1)}`;
  }

  let d = `M ${list[0].x.toFixed(1)} ${list[0].y.toFixed(1)}`;
  const tension = 0.22;

  for (let i = 0; i < list.length - 1; i++) {
    const p0 = list[Math.max(0, i - 1)];
    const p1 = list[i];
    const p2 = list[i + 1];
    const p3 = list[Math.min(list.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export default function Hologram3DChart({
  title,
  subtitle,
  points,
  accentColor = 'cyan',
}: Hologram3DChartProps) {
  const [selectedIdx, setSelectedIdx] = useState<number>(Math.max(0, points.length - 1));

  useEffect(() => {
    setSelectedIdx(points.length > 2 ? Math.min(2, points.length - 1) : 0);
  }, [points.length]);

  if (!points || points.length === 0) return null;

  const normalizedPoints = points.map((pt) => ({
    ...pt,
    price: normalizeDzd(pt.price),
  }));

  const safeIdx = Math.min(selectedIdx, normalizedPoints.length - 1);
  const activePoint = normalizedPoints[safeIdx];

  const prices = normalizedPoints.map((p) => Number(p.price) || 0).filter((v) => v > 0);
  const minVal = prices.length > 0 ? Math.min(...prices) : 1000000;
  const maxVal = prices.length > 0 ? Math.max(...prices) : 2000000;

  // Tight dynamic zoom range so even 1-3% fluctuations create a crisp, unmistakable 3D curve!
  const spread = maxVal - minVal;
  const effectiveRange = Math.max(spread, maxVal * 0.035, 10000);
  const yMin = Math.max(0, minVal - effectiveRange * 0.25);
  const yMax = maxVal + effectiveRange * 0.22;
  const span = Math.max(1, yMax - yMin);

  // SVG 3D Isometric Coordinate Canvas
  const W = 780;
  const H = 335;
  const padL = 72;
  const padR = 54;
  const padT = 46;
  const padB = 68;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const depthX = 26;
  const depthY = -20;

  const coords = normalizedPoints.map((p, idx) => {
    const x =
      normalizedPoints.length === 1
        ? padL + plotW / 2
        : padL + (idx / (normalizedPoints.length - 1)) * plotW;
    const norm = (p.price - yMin) / span;
    const y = padT + plotH - norm * plotH;
    return { x, y, point: p, idx };
  });

  const backCoords = coords.map((c) => ({ x: c.x + depthX, y: c.y + depthY }));
  const baseFloorY = padT + plotH;

  // Smooth Curved Bezier Splines for Front Laser, Back Echo Laser, 3D Ribbon, and Area Curtain
  const frontCurvePath = buildSmoothCurveCommands(coords);
  const backCurvePath = buildSmoothCurveCommands(backCoords);
  const backCurveReversedNoMove = buildSmoothCurveCommands(backCoords, true).replace(/^M [^CML]+/, '');

  const ribbonPath =
    coords.length > 1
      ? `${frontCurvePath} L ${backCoords[backCoords.length - 1].x.toFixed(1)} ${backCoords[backCoords.length - 1].y.toFixed(1)} ${backCurveReversedNoMove} Z`
      : '';

  const areaPath =
    coords.length > 1
      ? `${frontCurvePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baseFloorY} L ${coords[0].x.toFixed(1)} ${baseFloorY} Z`
      : '';

  const backAreaPath =
    coords.length > 1
      ? `${backCurvePath} L ${backCoords[backCoords.length - 1].x.toFixed(1)} ${baseFloorY + depthY} L ${backCoords[0].x.toFixed(1)} ${baseFloorY + depthY} Z`
      : '';

  const primaryHex = accentColor === 'emerald' ? '#34d399' : '#22d3ee';
  const secondaryHex = accentColor === 'emerald' ? '#22d3ee' : '#a855f7';

  return (
    <div className="relative rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-cyan-400/35 bg-gradient-to-b from-[#04101d] via-[#071525] to-[#040914] shadow-[0_0_45px_rgba(34,211,238,0.16)] overflow-hidden space-y-4">
      {/* Hologram emitter ambient glow */}
      <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-96 h-40 bg-cyan-400/15 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-16 left-1/2 -translate-x-1/2 w-[85%] h-24 bg-emerald-400/15 blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 relative z-10">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 flex items-center gap-1 shadow-[0_0_12px_rgba(34,211,238,0.3)]">
              <Sparkles size={11} />
              منحنى هيلوغرام 3D تفاعلي
            </span>
            <h3 className="text-sm sm:text-base font-black text-white">{title}</h3>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-300 mt-0.5">{subtitle}</p>
        </div>

        <span className="text-[10px] font-bold text-emerald-300 bg-emerald-500/15 px-2.5 py-1 rounded-lg border border-emerald-400/30">
          اضغط على أي نقطة لقراءة التفاصيل
        </span>
      </div>

      {/* 3D Perspective Hologram Projection Stage */}
      <div
        className="relative rounded-2xl border border-cyan-400/25 bg-[#030a12]/90 p-2 sm:p-3 overflow-hidden"
        style={{ perspective: '1000px' }}
      >
        {/* Subtle Hologram Scanline Overlay */}
        <div
          className="absolute inset-0 pointer-events-none opacity-20"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(34,211,238,0.18) 0px, rgba(34,211,238,0.18) 1px, transparent 1px, transparent 6px)',
          }}
        />

        <div className="w-full overflow-x-auto no-scrollbar" dir="ltr">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full min-w-[540px] h-64 sm:h-76 select-none"
            style={{ transform: 'rotateX(7deg)', transformOrigin: 'center bottom' }}
          >
            <defs>
              <linearGradient id={`holoArea_${accentColor}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={primaryHex} stopOpacity="0.52" />
                <stop offset="55%" stopColor={secondaryHex} stopOpacity="0.20" />
                <stop offset="100%" stopColor="#040b16" stopOpacity="0.02" />
              </linearGradient>

              <linearGradient id={`holoBackArea_${accentColor}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#c084fc" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#040b16" stopOpacity="0.0" />
              </linearGradient>

              <linearGradient id={`holoRibbon_${accentColor}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#34d399" stopOpacity="0.52" />
                <stop offset="50%" stopColor="#22d3ee" stopOpacity="0.68" />
                <stop offset="100%" stopColor="#c084fc" stopOpacity="0.52" />
              </linearGradient>

              <linearGradient id={`holoLine_${accentColor}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#34d399" />
                <stop offset="50%" stopColor="#22d3ee" />
                <stop offset="100%" stopColor="#f472b6" />
              </linearGradient>

              <filter id="holoGlow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* 3D Isometric Perspective Base Platform & Grid */}
            <polygon
              points={`${padL},${baseFloorY} ${padL + depthX},${baseFloorY + depthY} ${W - padR + depthX},${baseFloorY + depthY} ${W - padR},${baseFloorY}`}
              fill="rgba(34, 211, 238, 0.14)"
              stroke="rgba(34, 211, 238, 0.5)"
              strokeWidth="1.2"
            />

            {/* Back Hologram Vertical Wall Backdrop */}
            <polygon
              points={`${padL + depthX},${padT + depthY} ${W - padR + depthX},${padT + depthY} ${W - padR + depthX},${baseFloorY + depthY} ${padL + depthX},${baseFloorY + depthY}`}
              fill="rgba(6, 24, 42, 0.35)"
              stroke="rgba(34, 211, 238, 0.14)"
              strokeWidth="1"
            />

            {/* Perspective Floor Grid Depth Lines */}
            {coords.map((c, idx) => (
              <line
                key={`floor-grid-${idx}`}
                x1={c.x}
                y1={baseFloorY}
                x2={c.x + depthX}
                y2={baseFloorY + depthY}
                stroke="rgba(34, 211, 238, 0.25)"
                strokeWidth="1"
              />
            ))}

            {/* Y-Axis Depth Grid Lines */}
            {[0, 0.33, 0.66, 1].map((t, i) => {
              const gy = padT + plotH * (1 - t);
              const val = Math.round(yMin + span * t);
              return (
                <g key={i}>
                  <line
                    x1={padL}
                    y1={gy}
                    x2={padL + depthX}
                    y2={gy + depthY}
                    stroke="rgba(34, 211, 238, 0.22)"
                    strokeDasharray="3 3"
                  />
                  <line
                    x1={padL + depthX}
                    y1={gy + depthY}
                    x2={W - padR + depthX}
                    y2={gy + depthY}
                    stroke="rgba(255, 255, 255, 0.1)"
                    strokeDasharray="4 4"
                  />
                  <text
                    x={padL - 8}
                    y={gy + 4}
                    textAnchor="end"
                    fill="#cbd5e1"
                    fontSize="11"
                    fontWeight="700"
                  >
                    {formatMillionsLabel(val)}
                  </text>
                </g>
              );
            })}

            {/* Back Z-Layer Translucent Area Curtain */}
            {backAreaPath && <path d={backAreaPath} fill={`url(#holoBackArea_${accentColor})`} />}

            {/* Front Translucent Hologram Area Curtain */}
            {areaPath && <path d={areaPath} fill={`url(#holoArea_${accentColor})`} />}

            {/* 3D Extruded Curved Holographic Surface Ribbon */}
            {ribbonPath && (
              <path
                d={ribbonPath}
                fill={`url(#holoRibbon_${accentColor})`}
                stroke="rgba(255,255,255,0.38)"
                strokeWidth="1.2"
              />
            )}

            {/* Back Hologram Echo Curve */}
            {backCurvePath && (
              <path
                d={backCurvePath}
                fill="none"
                stroke="rgba(192, 132, 252, 0.65)"
                strokeWidth="1.8"
                strokeDasharray="5 3"
              />
            )}

            {/* Slim 3D Isometric Depth Connectors at Each Node */}
            {coords.map(({ x, y, point, idx }) => {
              const cTheme = COLOR_MAP[point.color || accentColor];
              return (
                <line
                  key={`z-link-${idx}`}
                  x1={x}
                  y1={y}
                  x2={x + depthX}
                  y2={y + depthY}
                  stroke={cTheme.stroke}
                  strokeWidth="1.2"
                  strokeOpacity="0.65"
                />
              );
            })}

            {/* Front Primary Smooth Neon Laser Curve */}
            {frontCurvePath && (
              <path
                d={frontCurvePath}
                fill="none"
                stroke={`url(#holoLine_${accentColor})`}
                strokeWidth="4"
                filter="url(#holoGlow)"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Interactive 3D Pinpoints & Light Pillars */}
            {coords.map(({ x, y, point, idx }) => {
              const isSelected = idx === safeIdx;
              const cTheme = COLOR_MAP[point.color || accentColor];
              return (
                <g
                  key={`pin-${idx}`}
                  className="cursor-pointer"
                  onClick={() => setSelectedIdx(idx)}
                  onMouseEnter={() => setSelectedIdx(idx)}
                >
                  {/* Vertical Holographic Light Pillar */}
                  <line
                    x1={x}
                    y1={y}
                    x2={x}
                    y2={baseFloorY}
                    stroke={isSelected ? '#ffffff' : cTheme.stroke}
                    strokeWidth={isSelected ? 2.4 : 1.2}
                    strokeDasharray={isSelected ? undefined : '3 3'}
                    opacity={isSelected ? 0.95 : 0.45}
                  />

                  {/* Floor Isometric Target Rings */}
                  <ellipse
                    cx={x + depthX * 0.35}
                    cy={baseFloorY + depthY * 0.35}
                    rx={isSelected ? 12 : 7}
                    ry={isSelected ? 4.5 : 2.6}
                    fill={isSelected ? cTheme.fillSide : 'none'}
                    stroke={cTheme.stroke}
                    strokeWidth={isSelected ? 1.8 : 1}
                    opacity={isSelected ? 1 : 0.5}
                  />

                  {/* Outer Pulse Ring when Selected */}
                  {isSelected && (
                    <circle
                      cx={x}
                      cy={y}
                      r={14}
                      fill={cTheme.fillSide}
                      stroke={cTheme.stroke}
                      strokeWidth="1.6"
                      filter="url(#holoGlow)"
                    />
                  )}

                  {/* Core Glowing Pinpoint */}
                  <circle
                    cx={x}
                    cy={y}
                    r={isSelected ? 7.5 : 5.2}
                    fill={isSelected ? '#ffffff' : cTheme.stroke}
                    stroke="#04101d"
                    strokeWidth="2"
                  />

                  {/* Subtle Price Tag for Unselected Points / Highlighted Pill for Selected */}
                  {isSelected ? (
                    <g>
                      <rect
                        x={Math.min(W - 122, Math.max(8, x - 56))}
                        y={Math.max(4, y - 36)}
                        width="112"
                        height="24"
                        rx="9"
                        fill="#06182a"
                        stroke={cTheme.stroke}
                        strokeWidth="1.5"
                      />
                      <text
                        x={Math.min(W - 66, Math.max(64, x))}
                        y={Math.max(20, y - 20)}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="11"
                        fontWeight="800"
                      >
                        {formatMillionsArabic(point.price)}
                      </text>
                    </g>
                  ) : (
                    <text
                      x={x}
                      y={Math.max(14, y - 12)}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="9.5"
                      fontWeight="700"
                    >
                      {formatMillionsLabel(point.price)}
                    </text>
                  )}

                  {/* X-Axis Period Label */}
                  <text
                    x={x}
                    y={baseFloorY + 22}
                    textAnchor="middle"
                    fill={isSelected ? '#ffffff' : '#cbd5e1'}
                    fontSize="11"
                    fontWeight={isSelected ? '800' : '600'}
                  >
                    {point.label}
                  </text>
                  {point.changeText && (
                    <text
                      x={x}
                      y={baseFloorY + 38}
                      textAnchor="middle"
                      fill={cTheme.stroke}
                      fontSize="10"
                      fontWeight="700"
                    >
                      {point.changeText}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Hologram Base Projection Bar */}
        <div className="h-1.5 w-3/4 mx-auto rounded-full bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent blur-[1px]" />
      </div>

      {/* Interactive Pinpoint Selector Pills & Plain-Language Explanation */}
      <div className="space-y-3 relative z-10" dir="rtl">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {normalizedPoints.map((pt, idx) => {
            const isSelected = idx === safeIdx;
            const cTheme = COLOR_MAP[pt.color || accentColor];
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className={cn(
                  'px-3 py-1.5 rounded-xl text-[11px] font-black whitespace-nowrap border transition-all flex items-center gap-1.5',
                  isSelected
                    ? `${cTheme.badgeBg} text-white shadow-md scale-[1.02]`
                    : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                )}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: cTheme.stroke }}
                />
                <span>{pt.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Pinpoint Plain-Language Callout */}
        {activePoint && (
          <div className="rounded-2xl bg-black/55 border border-cyan-400/30 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <MapPin size={15} className="text-cyan-300 shrink-0" />
                <span className="text-xs sm:text-sm font-black text-white">
                  نقطة دقيقة: {activePoint.label}
                  {activePoint.sublabel ? ` (${activePoint.sublabel})` : ''}
                </span>
                {activePoint.badge && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-cyan-200">
                    {activePoint.badge}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed flex items-start gap-2">
                <Info size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                <span>{activePoint.pinpointNote}</span>
              </p>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-left sm:text-center shrink-0">
              <div className="flex items-center justify-end sm:justify-center gap-1.5">
                {activePoint.status === 'up' ? (
                  <TrendingUp size={15} className="text-rose-400" />
                ) : activePoint.status === 'down' ? (
                  <TrendingDown size={15} className="text-emerald-400" />
                ) : (
                  <Minus size={15} className="text-amber-300" />
                )}
                <span className="text-base sm:text-lg font-black text-white">
                  {formatMillionsArabic(activePoint.price)}
                </span>
              </div>
              <div className="text-[11px] font-bold text-slate-300">
                {activePoint.price.toLocaleString()} دج
                {activePoint.changeText ? ` • ${activePoint.changeText}` : ''}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
