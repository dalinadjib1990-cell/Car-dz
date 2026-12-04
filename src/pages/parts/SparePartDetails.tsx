import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Phone,
  MessageSquare,
  MapPin,
  ShieldCheck,
  BadgeCheck,
  Heart,
  Flag,
  Scale,
  Car,
  CheckCircle2,
  XCircle,
  Star,
  Store,
  User,
  Hash,
  Cpu,
  Trash2,
  X,
} from 'lucide-react';
import { SparePart, VehicleCompatibility, SellerProfile, PartReview } from '../../types/parts';
import { BRANDS, MODELS } from '../../constants/data';
import { SELLER_ACCOUNT_TYPES } from '../../constants/partsData';
import {
  subscribeSpareParts,
  subscribeVehicleCompatibility,
  subscribeSellerProfiles,
  subscribeSellerReviews,
  submitPartReview,
  incrementSparePartViews,
  reportSparePart,
  updateSparePartStatus,
  deleteSparePart,
  getFavoritePartIds,
  toggleFavoritePart,
} from '../../services/partsService';
import { useAuth } from '../../hooks/useAuth';
import { usePartsLang } from '../../hooks/usePartsLang';
import PartsSubNav from '../../components/parts/PartsSubNav';
import PartChatDrawer from '../../components/parts/PartChatDrawer';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';

export default function SparePartDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, profile, isAdmin } = useAuth();
  const { t, isFr } = usePartsLang();

  const [allParts, setAllParts] = useState<SparePart[]>([]);
  const [compatList, setCompatList] = useState<VehicleCompatibility[]>([]);
  const [sellers, setSellers] = useState<SellerProfile[]>([]);
  const [reviews, setReviews] = useState<PartReview[]>([]);
  const [currentImage, setCurrentImage] = useState(0);
  const [showPhone, setShowPhone] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState('إعلان وهمي أو صور غير حقيقية');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => getFavoritePartIds(user?.uid));

  // Interactive Vehicle Compatibility Checker state
  const [checkBrand, setCheckBrand] = useState('Renault');
  const [checkModel, setCheckModel] = useState('Clio 4');
  const [checkYear, setCheckYear] = useState('2016');
  const [checkEngine, setCheckEngine] = useState('');

  // Seller Review form state
  const [newRating, setNewRating] = useState(5);
  const [newReviewText, setNewReviewText] = useState('');

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    setCurrentImage(0);
    setShowPhone(false);
  }, [id]);

  useEffect(() => {
    const unsubP = subscribeSpareParts(setAllParts);
    const unsubC = subscribeVehicleCompatibility(setCompatList);
    const unsubS = subscribeSellerProfiles(setSellers);
    return () => {
      unsubP();
      unsubC();
      unsubS();
    };
  }, []);

  const part = useMemo(() => allParts.find((p) => p.id === id) || null, [allParts, id]);

  useEffect(() => {
    if (!part) return;
    setCheckBrand(part.brand);
    setCheckModel(part.model);
    setCheckEngine(part.engineType || '');
    incrementSparePartViews(part.id, part.views || 0);
    const unsubRev = subscribeSellerReviews(part.userId, setReviews);
    return () => unsubRev();
  }, [part?.id]);

  const sellerProfile = useMemo(
    () => (part ? sellers.find((s) => s.uid === part.userId || s.id === part.userId) || null : null),
    [sellers, part]
  );

  // Price Comparison across real sellers for the same OEM or same part+brand+model
  const priceComparisonList = useMemo(() => {
    if (!part) return [];
    const partTokens = part.partName
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3);

    return allParts
      .filter((other) => {
        if (other.status === 'sold') return false;
        if (part.oemNumber && other.oemNumber && part.oemNumber.trim() === other.oemNumber.trim()) {
          return true;
        }
        const sameCar =
          other.brand.toLowerCase() === part.brand.toLowerCase() &&
          other.model.toLowerCase() === part.model.toLowerCase() &&
          other.categoryId === part.categoryId;
        if (!sameCar) return false;
        const otherName = other.partName.toLowerCase();
        return partTokens.some((tok) => otherName.includes(tok));
      })
      .sort((a, b) => a.price - b.price);
  }, [allParts, part]);

  // Vehicle compatibility check result
  const compatibilityResult = useMemo(() => {
    if (!part) return null;
    const yr = Number(checkYear);
    const directMatch =
      part.brand.toLowerCase() === checkBrand.toLowerCase() &&
      part.model.toLowerCase().includes(checkModel.toLowerCase()) &&
      (!yr || (yr >= (part.yearFrom || 1950) && yr <= (part.yearTo || 2026))) &&
      (!checkEngine.trim() ||
        !part.engineType ||
        part.engineType.toLowerCase().includes(checkEngine.toLowerCase()) ||
        checkEngine.toLowerCase().includes(part.engineType.toLowerCase()));

    const matrixMatches = compatList.filter((rec) => {
      if (part.oemNumber && rec.oemNumber && rec.oemNumber.toLowerCase() === part.oemNumber.toLowerCase()) {
        return true;
      }
      return (
        rec.brand.toLowerCase() === checkBrand.toLowerCase() &&
        rec.model.toLowerCase() === checkModel.toLowerCase() &&
        rec.categoryId === part.categoryId
      );
    });

    return {
      isCompatible: directMatch || matrixMatches.length > 0,
      matrixNotes: matrixMatches.map((m) => m.notes).filter(Boolean),
    };
  }, [part, compatList, checkBrand, checkModel, checkYear, checkEngine]);

  const handleToggleFav = () => {
    if (!part) return;
    setFavoriteIds(toggleFavoritePart(part.id, user?.uid));
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!part) return;
    if (!user) {
      toast.error('يرجى تسجيل الدخول لإضافة تقييم للبائع');
      return;
    }
    if (!newReviewText.trim()) {
      toast.error('اكتب تعليقك عن التجربة مع البائع');
      return;
    }
    try {
      await submitPartReview({
        sellerId: part.userId,
        partId: part.id,
        reviewerId: user.uid,
        reviewerName:
          (profile ? `${profile.firstName || ''} ${profile.lastName || ''}`.trim() : '') ||
          user.displayName ||
          'مشتري',
        rating: newRating,
        comment: newReviewText.trim(),
      });
      setNewReviewText('');
      toast.success('تم نشر تقييمك للبائع بنجاح');
    } catch {
      toast.error('فشل إرسال التقييم');
    }
  };

  const handleSubmitReport = async () => {
    if (!part) return;
    await reportSparePart(part.id, user?.uid || 'guest', reportReason);
    setReportModalOpen(false);
    toast.success('تم استلام بلاغك لمراجعة الإعلان');
  };

  if (!part) {
    return (
      <div className="min-h-screen" dir={isFr ? 'ltr' : 'rtl'}>
        <PartsSubNav />
        <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
          <p className="text-white/70 font-bold">جاري البحث عن القطعة أو الإعلان غير موجود...</p>
          <Link to="/parts" className="btn-primary inline-flex">
            العودة إلى سوق قطع الغيار
          </Link>
        </div>
      </div>
    );
  }

  const validImages = (part.images || []).filter((u) => Boolean(u && u.trim()));
  const gallery =
    validImages.length > 0
      ? validImages
      : ['https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&q=80&w=900'];
  const safeImgIdx = currentImage < gallery.length ? currentImage : 0;
  const isOwnerOrAdmin = Boolean(user && (user.uid === part.userId || isAdmin));
  const sellerMeta = SELLER_ACCOUNT_TYPES.find((s) => s.id === part.sellerType);
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((a, r) => a + r.rating, 0) / reviews.length).toFixed(1)
      : sellerProfile?.ratingAvg
        ? sellerProfile.ratingAvg.toFixed(1)
        : null;

  return (
    <div className="min-h-screen pb-20" dir={isFr ? 'ltr' : 'rtl'}>
      <PartsSubNav />

      <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT/MAIN: PHOTOS FIRST + SPECS + COMPATIBILITY + PRICE COMPARISON */}
          <div className="lg:col-span-8 space-y-6 order-1">
            {/* 1. PHOTOS FIRST */}
            <div className="space-y-3">
              <div className="relative aspect-video rounded-3xl overflow-hidden glass-card border border-white/10">
                <img
                  src={gallery[safeImgIdx]}
                  alt={part.partName}
                  onError={(e) => {
                    const imgEl = e.currentTarget;
                    if (!imgEl.dataset.fallbackApplied) {
                      imgEl.dataset.fallbackApplied = '1';
                      imgEl.src = 'https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&q=80&w=900';
                    }
                  }}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-4 right-4 px-3.5 py-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-xs font-black text-white">
                  صور القطعة • {safeImgIdx + 1} / {gallery.length}
                </div>
                {part.status === 'sold' && (
                  <div className="absolute top-4 left-4 px-4 py-1.5 rounded-full bg-red-600 text-white text-xs font-black">
                    تم البيع / Vendu
                  </div>
                )}
                {gallery.length > 1 && (
                  <div className="absolute inset-0 flex items-center justify-between px-3">
                    <button
                      type="button"
                      onClick={() => setCurrentImage((p) => (p > 0 ? p - 1 : gallery.length - 1))}
                      className="w-11 h-11 rounded-full bg-black/65 border border-white/15 text-white flex items-center justify-center"
                    >
                      <ChevronRight size={22} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentImage((p) => (p < gallery.length - 1 ? p + 1 : 0))}
                      className="w-11 h-11 rounded-full bg-black/65 border border-white/15 text-white flex items-center justify-center"
                    >
                      <ChevronLeft size={22} />
                    </button>
                  </div>
                )}
              </div>

              {gallery.length > 1 && (
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                  {gallery.map((img, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setCurrentImage(i)}
                      className={cn(
                        'w-20 h-20 rounded-2xl overflow-hidden shrink-0 border-2',
                        safeImgIdx === i ? 'border-amber-400 scale-105' : 'border-transparent opacity-60'
                      )}
                    >
                      <img src={img} alt={`صورة ${i + 1}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 2. PART TECHNICAL DETAILS */}
            <div className="glass-card p-6 sm:p-8 border border-white/10 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-white/10 pb-5">
                <div className="space-y-2">
                  <span className="text-xs font-black text-cyan-300">{part.categoryName}</span>
                  <h1 className="text-2xl sm:text-3xl font-black text-white">{part.partName}</h1>
                  <p className="text-sm text-white/70 font-bold">
                    مناسبة لـ: {part.brand} {part.model} ({part.yearFrom} – {part.yearTo})
                  </p>
                </div>

                <div className="text-right space-y-1 shrink-0">
                  <p className="text-3xl font-black text-amber-400">{part.price.toLocaleString()} دج</p>
                  {part.price >= 10000 && (
                    <p className="text-xs font-bold text-white/60">
                      ({(part.price / 10000).toFixed(1)} مليون سنتيم)
                    </p>
                  )}
                  {part.isNegotiable && (
                    <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[11px] font-bold">
                      قابل للتفاوض
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                  <span className="text-white/45 block text-[10px] font-bold">الحالة</span>
                  <span className="font-black text-white">{part.condition}</span>
                </div>
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                  <span className="text-white/45 block text-[10px] font-bold">الأصل / النوع</span>
                  <span className="font-black text-white">{part.originType}</span>
                </div>
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                  <span className="text-white/45 block text-[10px] font-bold flex items-center gap-1">
                    <Cpu size={11} /> المحرك
                  </span>
                  <span className="font-black text-white">
                    {part.engineType} {part.engineCapacity ? `(${part.engineCapacity})` : ''}
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                  <span className="text-white/45 block text-[10px] font-bold flex items-center gap-1">
                    <Hash size={11} /> رقم OEM
                  </span>
                  <span className="font-mono font-black text-cyan-300">{part.oemNumber || 'غير محدد'}</span>
                </div>
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                  <span className="text-white/45 block text-[10px] font-bold">الضمان</span>
                  <span className="font-black text-emerald-300">
                    {part.hasWarranty ? `نعم (${part.warrantyMonths || 3} أشهر)` : 'بدون ضمان'}
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                  <span className="text-white/45 block text-[10px] font-bold">الجودة</span>
                  <span className="font-black text-white">{part.qualityGrade}</span>
                </div>
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1 col-span-2">
                  <span className="text-white/45 block text-[10px] font-bold">الموقع</span>
                  <span className="font-black text-white flex items-center gap-1">
                    <MapPin size={13} className="text-emerald-400" />
                    {part.wilaya} - {part.commune}
                  </span>
                </div>
              </div>

              {part.conditionNotes && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200">
                  <strong>ملاحظات الحالة:</strong> {part.conditionNotes}
                </div>
              )}

              {part.description && (
                <div className="space-y-2">
                  <h3 className="text-sm font-black text-white">الوصف التفصيلي</h3>
                  <p className="text-xs sm:text-sm text-white/75 leading-relaxed whitespace-pre-wrap">{part.description}</p>
                </div>
              )}
            </div>

            {/* 3. INTERACTIVE VEHICLE COMPATIBILITY CHECKER */}
            <div className="glass-card p-6 border border-cyan-500/30 space-y-4">
              <div className="flex items-center gap-2">
                <Car size={20} className="text-cyan-400" />
                <h2 className="text-base sm:text-lg font-black text-white">{t.compatibilityTitle} — تحقق من التوافق مع سيارتك</h2>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <select
                  value={checkBrand}
                  onChange={(e) => {
                    setCheckBrand(e.target.value);
                    setCheckModel(MODELS[e.target.value]?.[0] || '');
                  }}
                  className="input-field !py-2"
                >
                  {BRANDS.map((b) => (
                    <option key={b} value={b} className="bg-[#0a0a0a]">{b}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={checkModel}
                  onChange={(e) => setCheckModel(e.target.value)}
                  placeholder="الموديل"
                  className="input-field !py-2"
                />
                <input
                  type="number"
                  value={checkYear}
                  onChange={(e) => setCheckYear(e.target.value)}
                  placeholder="السنة"
                  className="input-field !py-2"
                />
                <input
                  type="text"
                  value={checkEngine}
                  onChange={(e) => setCheckEngine(e.target.value)}
                  placeholder="المحرك (1.5 dCi)"
                  className="input-field !py-2"
                />
              </div>

              {compatibilityResult && (
                <div
                  className={cn(
                    'p-4 rounded-2xl border flex items-start gap-3',
                    compatibilityResult.isCompatible
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                  )}
                >
                  {compatibilityResult.isCompatible ? (
                    <CheckCircle2 size={20} className="text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle size={20} className="text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="text-xs space-y-1">
                    <p className="font-black">
                      {compatibilityResult.isCompatible
                        ? `متوافقة مع ${checkBrand} ${checkModel} (${checkYear})`
                        : `قد لا تتوافق مباشرة مع ${checkBrand} ${checkModel} (${checkYear}) — تأكد من رقم OEM مع البائع`}
                    </p>
                    {compatibilityResult.matrixNotes.map((n, idx) => (
                      <p key={idx} className="text-white/80">• {n}</p>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 4. PRICE COMPARISON ACROSS SELLERS */}
            <div className="glass-card p-6 border border-amber-500/30 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Scale size={20} className="text-amber-400" />
                  <h2 className="text-base sm:text-lg font-black text-white">{t.comparePrices}</h2>
                </div>
                <span className="text-xs text-white/50 font-bold">
                  ({priceComparisonList.length} عروض حقيقية)
                </span>
              </div>

              {priceComparisonList.length > 1 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-right">
                    <thead>
                      <tr className="border-b border-white/10 text-white/50">
                        <th className="py-2 px-2">البائع</th>
                        <th className="py-2 px-2">الولاية</th>
                        <th className="py-2 px-2">الحالة</th>
                        <th className="py-2 px-2">الضمان</th>
                        <th className="py-2 px-2">السعر</th>
                        <th className="py-2 px-2">عرض</th>
                      </tr>
                    </thead>
                    <tbody>
                      {priceComparisonList.map((item) => (
                        <tr
                          key={item.id}
                          className={cn(
                            'border-b border-white/5',
                            item.id === part.id ? 'bg-amber-500/10 font-bold' : 'hover:bg-white/5'
                          )}
                        >
                          <td className="py-2.5 px-2 flex items-center gap-1">
                            <span>{item.sellerName}</span>
                            {item.isVerifiedSeller && <BadgeCheck size={13} className="text-emerald-400" />}
                          </td>
                          <td className="py-2.5 px-2">{item.wilaya}</td>
                          <td className="py-2.5 px-2">{item.condition}</td>
                          <td className="py-2.5 px-2">{item.hasWarranty ? 'نعم' : 'لا'}</td>
                          <td className="py-2.5 px-2 font-black text-amber-400">{item.price.toLocaleString()} دج</td>
                          <td className="py-2.5 px-2">
                            {item.id === part.id ? (
                              <span className="text-emerald-300">الإعلان الحالي</span>
                            ) : (
                              <Link to={`/parts/${item.id}`} className="text-cyan-300 underline">
                                معاينة
                              </Link>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-white/60">
                  هذا هو العرض الوحيد المتوفر حالياً لهذه القطعة ({part.oemNumber || `${part.brand} ${part.model}`}) في قاعدة البيانات.
                </p>
              )}
            </div>

            {/* 5. SELLER RATINGS & REVIEWS (part_reviews) */}
            <div className="glass-card p-6 border border-white/10 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                  <Star size={18} className="text-amber-400" fill="currentColor" />
                  <span>تقييمات البائع ({reviews.length})</span>
                </h2>
                {avgRating && (
                  <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-black">
                    التقييم العام: {avgRating} / 5
                  </span>
                )}
              </div>

              <form onSubmit={handleSubmitReview} className="bg-white/5 p-4 rounded-2xl border border-white/10 space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-white/70">تقييمك:</span>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button key={star} type="button" onClick={() => setNewRating(star)} className="text-amber-400">
                      <Star size={18} fill={star <= newRating ? 'currentColor' : 'none'} />
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newReviewText}
                    onChange={(e) => setNewReviewText(e.target.value)}
                    placeholder="أضف تقييمك بعد التعامل مع البائع..."
                    className="input-field flex-1 !py-2 text-xs"
                  />
                  <button type="submit" className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-black text-xs">
                    تقييم
                  </button>
                </div>
              </form>

              <div className="space-y-3">
                {reviews.length === 0 ? (
                  <p className="text-xs text-white/45">لا توجد تقييمات لهذا البائع بعد.</p>
                ) : (
                  reviews.map((rev) => (
                    <div key={rev.id} className="p-3 rounded-2xl bg-black/35 border border-white/10 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-white">{rev.reviewerName}</span>
                        <span className="text-amber-400 flex items-center gap-0.5">
                          {'★'.repeat(rev.rating)}
                        </span>
                      </div>
                      <p className="text-xs text-white/75">{rev.comment}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* RIGHT SIDEBAR: SELLER CONTACT & ACTIONS */}
          <div className="lg:col-span-4 space-y-4 order-2 lg:sticky lg:top-36">
            <div className="glass-card p-6 border border-amber-500/30 space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/35 flex items-center justify-center text-amber-300 shrink-0">
                  {part.isBusinessSeller ? <Store size={24} /> : <User size={24} />}
                </div>
                <div className="min-w-0">
                  <h3 className="font-black text-base text-white truncate flex items-center gap-1.5">
                    <span>{part.sellerName}</span>
                    {part.isVerifiedSeller && <BadgeCheck size={16} className="text-emerald-400 shrink-0" />}
                  </h3>
                  <p className="text-xs text-amber-300 font-bold">
                    {sellerMeta?.labelAr || 'بائع'} {part.isVerifiedSeller ? '• موثق ✓' : ''}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {part.showPhone !== false && part.sellerPhone && (
                  showPhone ? (
                    <a
                      href={`tel:${part.sellerPhone}`}
                      className="w-full py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2"
                    >
                      <Phone size={18} />
                      <span dir="ltr">{part.sellerPhone}</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowPhone(true)}
                      className="w-full py-3.5 rounded-2xl bg-brand-green hover:bg-brand-green/90 text-white font-black text-sm flex items-center justify-center gap-2"
                    >
                      <Phone size={18} />
                      <span>{t.callNow} ({part.sellerPhone.slice(0, 4)}...)</span>
                    </button>
                  )
                )}

                <button
                  type="button"
                  onClick={() => setChatOpen(true)}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2"
                >
                  <MessageSquare size={18} />
                  <span>{t.chatSeller} (رسائل + صور + موقع)</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleFav}
                  className={cn(
                    'w-full py-3 rounded-2xl border font-bold text-xs flex items-center justify-center gap-2 transition-all',
                    favoriteIds.includes(part.id)
                      ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                      : 'bg-white/5 border-white/10 text-white/80 hover:bg-white/10'
                  )}
                >
                  <Heart size={15} fill={favoriteIds.includes(part.id) ? 'currentColor' : 'none'} />
                  <span>{favoriteIds.includes(part.id) ? 'محفوظ في المفضلة' : 'حفظ في المفضلة'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setReportModalOpen(true)}
                  className="w-full py-2.5 rounded-2xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-red-300 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Flag size={14} />
                  <span>{t.reportFakeAd}</span>
                </button>
              </div>

              {isOwnerOrAdmin && (
                <div className="pt-4 border-t border-white/10 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateSparePartStatus(part.id, part.status === 'sold' ? 'active' : 'sold')}
                    className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black text-white"
                  >
                    {part.status === 'sold' ? 'إعادة التوفر' : 'تحديد كـ تم البيع'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (window.confirm('حذف إعلان القطعة نهائياً؟')) {
                        await deleteSparePart(part.id);
                        toast.success('تم الحذف');
                        navigate('/parts');
                      }
                    }}
                    className="py-2.5 px-3 rounded-xl bg-red-600/20 border border-red-500/40 text-xs font-black text-red-300 flex items-center justify-center gap-1"
                  >
                    <Trash2 size={14} />
                    <span>حذف</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Report Fake Ad Modal */}
      {reportModalOpen && (
        <div className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4" onClick={() => setReportModalOpen(false)}>
          <div className="glass-card max-w-md w-full p-6 border border-red-500/35 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-black text-white flex items-center gap-2">
                <Flag size={18} className="text-red-400" />
                <span>الإبلاغ عن إعلان وهمي أو مخالف</span>
              </h3>
              <button onClick={() => setReportModalOpen(false)} className="text-white/60">
                <X size={18} />
              </button>
            </div>
            <select value={reportReason} onChange={(e) => setReportReason(e.target.value)} className="input-field text-xs">
              <option value="إعلان وهمي أو صور غير حقيقية" className="bg-[#0a0a0a]">إعلان وهمي أو صور غير حقيقية</option>
              <option value="يحاول بيع سيارة كاملة في قسم قطع الغيار" className="bg-[#0a0a0a]">يحاول بيع سيارة كاملة في قسم قطع الغيار</option>
              <option value="سعر احتيالي أو رقم هاتف لا يرد" className="bg-[#0a0a0a]">سعر احتيالي أو رقم هاتف لا يرد</option>
              <option value="قطعة غير مطابقة للوصف" className="bg-[#0a0a0a]">قطعة غير مطابقة للوصف</option>
            </select>
            <button onClick={handleSubmitReport} className="w-full py-3 rounded-xl bg-red-600 text-white font-black text-xs">
              إرسال البلاغ للإدارة
            </button>
          </div>
        </div>
      )}

      <PartChatDrawer isOpen={chatOpen} onClose={() => setChatOpen(false)} part={part} />
    </div>
  );
}
