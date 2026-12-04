import React, { useState, useMemo } from 'react';
import { MapPin, BadgeCheck, Phone, Store, User, Navigation, Search } from 'lucide-react';
import { SellerProfile, SparePart, SellerAccountType } from '../../types/parts';
import { WILAYA_COORDS, SELLER_ACCOUNT_TYPES, calculateWilayaDistanceKm } from '../../constants/partsData';
import { WILAYAS } from '../../constants/data';
import { cn } from '../../lib/utils';

interface AlgeriaShopsMapProps {
  sellers: SellerProfile[];
  parts: SparePart[];
  selectedWilaya?: string;
  onSelectWilaya?: (wilaya: string) => void;
}

// Project Algeria lat/lng into clean 800x600 SVG map space
// Algeria approx bounds: lat 18.9..37.2, lng -8.8..12.0
function projectCoord(lat: number, lng: number) {
  const minLng = -8.8;
  const maxLng = 12.0;
  const minLat = 18.9;
  const maxLat = 37.3;
  const x = ((lng - minLng) / (maxLng - minLng)) * 720 + 40;
  const y = ((maxLat - lat) / (maxLat - minLat)) * 520 + 40;
  return { x, y };
}

// Rough recognizable SVG polygon outline of Algeria projected in the same bounds
const ALGERIA_BORDER_COORDS: [number, number][] = [
  [35.1, -2.2], [35.8, -0.6], [36.8, 3.0], [36.9, 8.6], [33.5, 9.5],
  [30.2, 9.6], [26.0, 9.9], [24.2, 11.9], [19.5, 5.8], [21.3, 0.9],
  [25.5, -4.9], [27.6, -8.7], [29.5, -7.8], [32.0, -1.5], [35.1, -2.2],
];

export default function AlgeriaShopsMap({
  sellers,
  parts,
  selectedWilaya = '',
  onSelectWilaya,
}: AlgeriaShopsMapProps) {
  const [accountFilter, setAccountFilter] = useState<'' | SellerAccountType>('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [referenceWilaya, setReferenceWilaya] = useState(selectedWilaya || 'الجزائر');
  const [activeSeller, setActiveSeller] = useState<SellerProfile | null>(null);
  const [zoomRegion, setZoomRegion] = useState<'all' | 'north'>('north');

  const combinedMarkers = useMemo(() => {
    // Include registered seller_profiles plus unique sellers inferred from real spare_parts listings
    const map = new Map<string, SellerProfile>();
    sellers.forEach((s) => map.set(s.uid, s));
    parts.forEach((p) => {
      if (!map.has(p.userId)) {
        const coords = WILAYA_COORDS[p.wilaya];
        map.set(p.userId, {
          id: p.userId,
          uid: p.userId,
          displayName: p.sellerName,
          shopName: p.isBusinessSeller ? p.sellerName : '',
          accountType: p.sellerType || 'individual',
          isBusiness: p.isBusinessSeller,
          isVerified: p.isVerifiedSeller,
          phone: p.sellerPhone,
          wilaya: p.wilaya,
          commune: p.commune || '',
          latitude: p.latitude ?? coords?.lat,
          longitude: p.longitude ?? coords?.lng,
          ratingAvg: 0,
          reviewsCount: 0,
          createdAt: p.createdAt,
        });
      }
    });

    return Array.from(map.values()).filter((s) => {
      if (accountFilter && s.accountType !== accountFilter) return false;
      if (verifiedOnly && !s.isVerified) return false;
      if (selectedWilaya && s.wilaya !== selectedWilaya) return false;
      return true;
    });
  }, [sellers, parts, accountFilter, verifiedOnly, selectedWilaya]);

  const borderPath = useMemo(() => {
    return (
      ALGERIA_BORDER_COORDS.map(([lat, lng], idx) => {
        const { x, y } = projectCoord(lat, lng);
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      }).join(' ') + ' Z'
    );
  }, []);

  // ViewBox zooms into northern Algeria (where most 58-wilaya shops are concentrated) or shows full Algeria
  const viewBox = zoomRegion === 'north' ? '150 20 520 220' : '0 0 800 600';

  return (
    <div className="space-y-4">
      {/* Map Controls */}
      <div className="glass-card p-4 border border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value as any)}
            className="bg-black/50 border border-white/15 rounded-xl px-3 py-2 text-xs font-bold text-white outline-none"
          >
            <option value="">كل البائعين والمحلات ({combinedMarkers.length})</option>
            {SELLER_ACCOUNT_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.labelAr}
              </option>
            ))}
          </select>

          <select
            value={referenceWilaya}
            onChange={(e) => setReferenceWilaya(e.target.value)}
            className="bg-black/50 border border-white/15 rounded-xl px-3 py-2 text-xs font-bold text-cyan-300 outline-none"
          >
            {WILAYAS.map((w) => (
              <option key={w} value={w}>
                موقعي: {w}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setVerifiedOnly(!verifiedOnly)}
            className={cn(
              'px-3 py-2 rounded-xl text-xs font-black border flex items-center gap-1.5 transition-all',
              verifiedOnly
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-white/5 text-white/70 border-white/10'
            )}
          >
            <BadgeCheck size={14} />
            <span>موثقين فقط</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoomRegion('north')}
            className={cn(
              'px-3 py-1.5 rounded-xl text-xs font-bold border transition-all',
              zoomRegion === 'north'
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-white/5 text-white/70 border-white/10'
            )}
          >
            تركيز الشمال والشرق/الغرب
          </button>
          <button
            type="button"
            onClick={() => setZoomRegion('all')}
            className={cn(
              'px-3 py-1.5 rounded-xl text-xs font-bold border transition-all',
              zoomRegion === 'all'
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-white/5 text-white/70 border-white/10'
            )}
          >
            كل الجزائر (58 ولاية)
          </button>
        </div>
      </div>

      {/* Map + Details Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Interactive Algeria Vector Map */}
        <div dir="ltr" className="lg:col-span-8 glass-card border border-cyan-500/25 bg-[#060d15] p-3 relative overflow-hidden">
          <svg viewBox={viewBox} className="w-full h-[360px] sm:h-[440px] select-none">
            <defs>
              <radialGradient id="mapBgGlow" cx="50%" cy="35%" r="60%">
                <stop offset="0%" stopColor="#0f293a" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#040910" stopOpacity="0.95" />
              </radialGradient>
            </defs>
            <rect x="0" y="0" width="800" height="600" fill="url(#mapBgGlow)" />

            {/* Algeria Territory Polygon */}
            <path
              d={borderPath}
              fill="rgba(16, 185, 129, 0.08)"
              stroke="rgba(34, 211, 238, 0.35)"
              strokeWidth="1.6"
            />

            {/* Subtle Reference Wilaya Nodes */}
            {Object.entries(WILAYA_COORDS).map(([wName, coords]) => {
              const { x, y } = projectCoord(coords.lat, coords.lng);
              const countInW = combinedMarkers.filter((m) => m.wilaya === wName).length;
              const isSelected = selectedWilaya === wName || referenceWilaya === wName;
              return (
                <g
                  key={wName}
                  className="cursor-pointer"
                  onClick={() => onSelectWilaya && onSelectWilaya(wName === selectedWilaya ? '' : wName)}
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={isSelected ? 4.5 : countInW > 0 ? 3.5 : 1.8}
                    fill={countInW > 0 ? '#f59e0b' : isSelected ? '#22d3ee' : 'rgba(255,255,255,0.2)'}
                  />
                  {(countInW > 0 || isSelected || ['الجزائر', 'وهران', 'سطيف', 'سوق أهراس', 'قسنطينة', 'عنابة', 'ورقلة', 'تمنراست'].includes(wName)) && (
                    <text
                      x={x}
                      y={y - 6}
                      textAnchor="middle"
                      fill={countInW > 0 ? '#fbbf24' : '#94a3b8'}
                      fontSize={zoomRegion === 'north' ? '6.5' : '9'}
                      fontWeight="700"
                    >
                      {wName}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Real Seller & Shop Pins */}
            {combinedMarkers.map((seller, idx) => {
              const fallback = WILAYA_COORDS[seller.wilaya] || WILAYA_COORDS['الجزائر'];
              const lat = seller.latitude ?? fallback.lat;
              const lng = seller.longitude ?? fallback.lng;
              // Slight deterministic spread when multiple sellers share same wilaya center
              const jitterX = ((idx % 5) - 2) * 2.5;
              const jitterY = ((Math.floor(idx / 5) % 3) - 1) * 2.5;
              const { x, y } = projectCoord(lat, lng);
              const isSelected = activeSeller?.uid === seller.uid;

              return (
                <g
                  key={seller.uid}
                  className="cursor-pointer"
                  onClick={() => setActiveSeller(seller)}
                >
                  <circle
                    cx={x + jitterX}
                    cy={y + jitterY}
                    r={isSelected ? 9 : 6}
                    fill={seller.isVerified ? '#10b981' : seller.isBusiness ? '#f59e0b' : '#38bdf8'}
                    stroke="#040910"
                    strokeWidth="1.5"
                    opacity={0.92}
                  />
                </g>
              );
            })}
          </svg>

          {/* Map Legend */}
          <div className="flex flex-wrap items-center gap-4 text-[11px] pt-2 px-2 border-t border-white/10 text-white/70">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> بائع / محل موثق
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> محل تجاري / لاكاس / مستورد
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400" /> بائع فردي
            </span>
          </div>
        </div>

        {/* Active Seller Card + Scrollable Directory */}
        <div className="lg:col-span-4 space-y-3 max-h-[500px] overflow-y-auto no-scrollbar">
          {activeSeller && (
            <div className="glass-card p-4 border-2 border-amber-500/45 bg-amber-500/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/20 flex items-center justify-center text-amber-300 shrink-0">
                    {activeSeller.isBusiness ? <Store size={18} /> : <User size={18} />}
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-black text-sm text-white truncate flex items-center gap-1">
                      <span>{activeSeller.shopName || activeSeller.displayName}</span>
                      {activeSeller.isVerified && <BadgeCheck size={14} className="text-emerald-400 shrink-0" />}
                    </h4>
                    <p className="text-[11px] text-amber-300 font-bold">
                      {SELLER_ACCOUNT_TYPES.find((t) => t.id === activeSeller.accountType)?.labelAr}
                    </p>
                  </div>
                </div>
              </div>

              <div className="text-xs text-white/80 space-y-1">
                <p className="flex items-center gap-1.5">
                  <MapPin size={13} className="text-emerald-400" />
                  <span>
                    {activeSeller.wilaya}
                    {activeSeller.commune ? ` - ${activeSeller.commune}` : ''}
                    {activeSeller.address ? ` (${activeSeller.address})` : ''}
                  </span>
                </p>
                {(() => {
                  const d = calculateWilayaDistanceKm(referenceWilaya, activeSeller.wilaya);
                  return d !== null ? (
                    <p className="text-[11px] text-cyan-300 font-bold flex items-center gap-1">
                      <Navigation size={12} />
                      <span>المسافة من {referenceWilaya}: {d === 0 ? 'نفس الولاية' : `${d} كم`}</span>
                    </p>
                  ) : null;
                })()}
              </div>

              <div className="flex gap-2 pt-1">
                {activeSeller.phone && (
                  <a
                    href={`tel:${activeSeller.phone}`}
                    className="flex-1 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
                  >
                    <Phone size={14} />
                    <span dir="ltr">{activeSeller.phone}</span>
                  </a>
                )}
                {onSelectWilaya && (
                  <button
                    type="button"
                    onClick={() => onSelectWilaya(activeSeller.wilaya)}
                    className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1"
                  >
                    <Search size={13} />
                    <span>القطع</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {combinedMarkers.length === 0 ? (
            <div className="glass-card p-6 text-center text-xs text-white/50 border border-white/10">
              لا توجد محلات مسجلة بهذه التصفية حالياً. يمكنك تسجيل محلك أو متجرك في تبويب "حساب البائع / المحل".
            </div>
          ) : (
            combinedMarkers.map((seller) => {
              const count = parts.filter((p) => p.userId === seller.uid && p.status !== 'sold').length;
              const dist = calculateWilayaDistanceKm(referenceWilaya, seller.wilaya);
              return (
                <button
                  key={seller.uid}
                  type="button"
                  onClick={() => setActiveSeller(seller)}
                  className={cn(
                    'w-full text-right glass-card p-3.5 border transition-all flex items-center justify-between gap-3',
                    activeSeller?.uid === seller.uid
                      ? 'border-amber-500/60 bg-amber-500/10'
                      : 'border-white/10 hover:border-white/25'
                  )}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-black text-xs sm:text-sm text-white truncate">
                        {seller.shopName || seller.displayName}
                      </span>
                      {seller.isVerified && <BadgeCheck size={14} className="text-emerald-400 shrink-0" />}
                    </div>
                    <p className="text-[11px] text-white/60 truncate">
                      {SELLER_ACCOUNT_TYPES.find((t) => t.id === seller.accountType)?.labelAr} • {seller.wilaya}
                      {dist !== null ? ` (${dist} كم)` : ''}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[10px] font-black text-amber-300 shrink-0">
                    {count} قطعة
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
