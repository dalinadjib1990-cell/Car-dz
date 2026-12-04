import React from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  ShieldCheck,
  Heart,
  BadgeCheck,
  Store,
  User,
  Cpu,
  Hash,
} from 'lucide-react';
import { SparePart } from '../../types/parts';
import { calculateWilayaDistanceKm, SELLER_ACCOUNT_TYPES } from '../../constants/partsData';
import { cn } from '../../lib/utils';

interface PartCardProps {
  part: SparePart;
  userWilaya?: string;
  isFavorite: boolean;
  onToggleFavorite: (partId: string) => void;
  isFr?: boolean;
}

export function PartCard({ part, userWilaya, isFavorite, onToggleFavorite, isFr = false }: PartCardProps) {
  const distanceKm = userWilaya ? calculateWilayaDistanceKm(userWilaya, part.wilaya) : null;
  const sellerMeta = SELLER_ACCOUNT_TYPES.find((s) => s.id === part.sellerType);

  const conditionColor =
    part.condition === 'جديد أصلي'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
      : part.condition === 'جديد بديل'
        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/35'
        : part.condition === 'مجدد'
          ? 'bg-purple-500/20 text-purple-300 border-purple-500/35'
          : 'bg-amber-500/20 text-amber-300 border-amber-500/35';

  return (
    <div className="glass-card overflow-hidden border border-white/10 hover:border-amber-500/40 transition-all duration-300 flex flex-col justify-between group relative">
      {/* Photo Header */}
      <div className="relative aspect-[4/3] bg-black/50 overflow-hidden">
        <Link to={`/parts/${part.id}`} className="block w-full h-full">
          <img
            src={
              part.images?.find((u) => Boolean(u && u.trim())) ||
              'https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&q=80&w=700'
            }
            alt={part.partName}
            onError={(e) => {
              const imgEl = e.currentTarget;
              if (!imgEl.dataset.fallbackApplied) {
                imgEl.dataset.fallbackApplied = '1';
                imgEl.src = 'https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&q=80&w=700';
              }
            }}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        </Link>

        {/* Top Badges */}
        <div className="absolute top-2.5 right-2.5 flex flex-wrap gap-1.5 z-10">
          <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-black border backdrop-blur-md', conditionColor)}>
            {part.condition}
          </span>
          {part.hasWarranty && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-600/85 text-white flex items-center gap-1 backdrop-blur-md">
              <ShieldCheck size={10} />
              {isFr ? 'Garantie' : 'ضمان'}
            </span>
          )}
        </div>

        {/* Favorite Heart */}
        <button
          type="button"
          aria-label="حفظ في المفضلة"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleFavorite(part.id);
          }}
          className={cn(
            'absolute top-2.5 left-2.5 z-10 w-9 h-9 rounded-full flex items-center justify-center border backdrop-blur-md transition-all',
            isFavorite
              ? 'bg-rose-500 text-white border-rose-400 shadow-lg shadow-rose-500/30'
              : 'bg-black/60 text-white/75 border-white/15 hover:text-rose-400'
          )}
        >
          <Heart size={16} fill={isFavorite ? 'currentColor' : 'none'} />
        </button>

        {/* Bottom Price Tag */}
        <div className="absolute bottom-2.5 right-2.5 z-10 px-3 py-1 rounded-xl bg-black/80 backdrop-blur-md border border-amber-500/40">
          <p className="text-sm sm:text-base font-black text-amber-400">
            {part.price.toLocaleString()} دج
          </p>
          {part.price >= 10000 && (
            <p className="text-[10px] font-bold text-white/70">
              ({(part.price / 10000).toFixed(part.price % 10000 === 0 ? 0 : 1)} {isFr ? 'M centimes' : 'مليون سنتيم'})
            </p>
          )}
        </div>
      </div>

      {/* Body Content */}
      <Link to={`/parts/${part.id}`} className="p-3.5 sm:p-4 space-y-2.5 flex-1 flex flex-col justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[10px] text-white/50">
            <span className="truncate font-bold text-cyan-300">{part.categoryName}</span>
            {part.oemNumber && (
              <span className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[10px] text-white/70 flex items-center gap-0.5 shrink-0">
                <Hash size={9} />
                {part.oemNumber}
              </span>
            )}
          </div>

          <h3 className="text-sm sm:text-base font-black text-white line-clamp-1 group-hover:text-amber-400 transition-colors">
            {part.partName}
          </h3>

          <p className="text-xs text-white/70 font-bold truncate">
            {part.brand} {part.model} ({part.yearFrom}–{part.yearTo})
          </p>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/55">
            {part.engineType && (
              <span className="inline-flex items-center gap-1 bg-white/5 px-2 py-0.5 rounded-lg border border-white/10">
                <Cpu size={11} className="text-amber-400" />
                {part.engineType}
              </span>
            )}
            <span className="inline-flex items-center gap-1 bg-white/5 px-2 py-0.5 rounded-lg border border-white/10">
              {part.originType}
            </span>
          </div>
        </div>

        {/* Footer: Location + Seller Badge */}
        <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1 text-white/75 min-w-0">
            <MapPin size={12} className="text-emerald-400 shrink-0" />
            <span className="truncate">
              {part.wilaya}
              {part.commune ? ` - ${part.commune}` : ''}
            </span>
            {distanceKm !== null && (
              <span className="text-[10px] text-cyan-300 font-bold shrink-0">
                ({distanceKm === 0 ? 'نفس الولاية' : `${distanceKm} كم`})
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {part.isVerifiedSeller && (
              <span title={isFr ? 'Vendeur Vérifié' : 'بائع موثق'} className="text-emerald-400">
                <BadgeCheck size={15} />
              </span>
            )}
            <span className="text-[10px] font-bold text-white/60 flex items-center gap-1">
              {part.isBusinessSeller ? <Store size={11} className="text-amber-400" /> : <User size={11} />}
              <span className="hidden sm:inline">
                {isFr ? sellerMeta?.labelFr : sellerMeta?.labelAr || 'بائع'}
              </span>
            </span>
          </div>
        </div>
      </Link>
    </div>
  );
}
