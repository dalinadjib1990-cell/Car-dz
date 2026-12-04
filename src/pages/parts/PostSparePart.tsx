import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Camera,
  X,
  Loader2,
  ShieldAlert,
  CheckCircle2,
  Store,
  PlusSquare,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { usePartsLang } from '../../hooks/usePartsLang';
import { uploadToCloudinary } from '../../lib/cloudinary';
import { BRANDS, MODELS, WILAYAS } from '../../constants/data';
import {
  PART_CATEGORIES,
  PART_CONDITIONS,
  PART_ENGINE_TYPES,
  QUALITY_GRADES,
  SELLER_ACCOUNT_TYPES,
} from '../../constants/partsData';
import {
  publishSparePart,
  validateSparePartNotFullCar,
  subscribeSellerProfiles,
} from '../../services/partsService';
import { PartCondition, SellerAccountType, SellerProfile } from '../../types/parts';
import PartsSubNav from '../../components/parts/PartsSubNav';
import { toast } from 'sonner';

export default function PostSparePart() {
  const { user, profile } = useAuth();
  const { isFr } = usePartsLang();
  const navigate = useNavigate();

  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [mySellerProfile, setMySellerProfile] = useState<SellerProfile | null>(null);

  const [form, setForm] = useState({
    partName: '',
    categoryId: 'engines',
    brand: 'Renault',
    customBrand: '',
    model: 'Clio 4',
    customModel: '',
    yearFrom: 2012,
    yearTo: 2022,
    engineType: '1.5 dCi',
    engineCapacity: '1.5L / 1461 cc',
    oemNumber: '',
    condition: 'مستعمل' as PartCondition,
    qualityGrade: QUALITY_GRADES[1],
    conditionNotes: '',
    hasWarranty: false,
    warrantyMonths: 3,
    price: '',
    isNegotiable: true,
    wilaya: profile?.wilaya || 'الجزائر',
    commune: '',
    description: '',
    sellerPhone: profile?.phone || '',
    sellerType: 'individual' as SellerAccountType,
    showPhone: true,
  });

  useEffect(() => {
    if (!user?.uid) return;
    const unsub = subscribeSellerProfiles((sellers) => {
      const found = sellers.find((s) => s.uid === user.uid || s.id === user.uid) || null;
      setMySellerProfile(found);
      if (found) {
        setForm((prev) => ({
          ...prev,
          sellerType: found.accountType,
          wilaya: prev.wilaya || found.wilaya,
          commune: prev.commune || found.commune || '',
          sellerPhone: prev.sellerPhone || found.phone || '',
        }));
      }
    });
    return () => unsub();
  }, [user?.uid]);

  const handleUploadImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    if (images.length + files.length > 10) {
      toast.error('الحد الأقصى 10 صور');
      e.target.value = '';
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    let uploadedCount = 0;

    for (let i = 0; i < files.length; i++) {
      try {
        const url = await uploadToCloudinary(files[i], (p) => {
          setUploadProgress(Math.round(((i + p / 100) / files.length) * 100));
        });
        setImages((prev) => [...prev, url]);
        uploadedCount += 1;
      } catch (err: any) {
        toast.error(err?.message || `تعذر رفع الصورة ${i + 1}`);
      }
    }

    if (uploadedCount > 0) {
      toast.success(uploadedCount === 1 ? 'تم رفع الصورة بنجاح' : `تم رفع ${uploadedCount} صور بنجاح`);
    }
    e.target.value = '';
    setUploading(false);
    setUploadProgress(0);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error('يرجى تسجيل الدخول أولاً');
      navigate('/login');
      return;
    }

    const finalBrand = form.brand === 'Other' ? form.customBrand.trim() : form.brand;
    const finalModel = form.model === 'Other' ? form.customModel.trim() : form.model;

    if (!form.partName.trim() || !finalBrand || !finalModel || !form.price || !form.commune.trim()) {
      toast.error('يرجى ملء جميع الحقول الأساسية (اسم القطعة، السيارة، السعر، الولاية والبلدية)');
      return;
    }

    if (images.length === 0) {
      toast.error('يرجى رفع صورة حقيقية واحدة على الأقل للقطعة');
      return;
    }

    const guard = validateSparePartNotFullCar({
      partName: form.partName,
      description: form.description,
      categoryId: form.categoryId,
      brand: finalBrand,
      model: finalModel,
    });

    if (!guard.valid) {
      toast.error(guard.reason || 'ممنوع نشر السيارات الكاملة في قسم قطع الغيار');
      return;
    }

    setSubmitting(true);
    try {
      const catObj = PART_CATEGORIES.find((c) => c.id === form.categoryId);
      const condMeta = PART_CONDITIONS.find((c) => c.value === form.condition);
      const sellerMeta = SELLER_ACCOUNT_TYPES.find((s) => s.id === (mySellerProfile?.accountType || form.sellerType));
      const sellerDisplayName =
        mySellerProfile?.shopName ||
        mySellerProfile?.displayName ||
        (profile ? `${profile.firstName || ''} ${profile.lastName || ''}`.trim() : '') ||
        user.displayName ||
        'بائع قطع غيار';

      const created = await publishSparePart({
        userId: user.uid,
        sellerProfileId: mySellerProfile?.id || user.uid,
        sellerName: sellerDisplayName,
        sellerPhone: form.sellerPhone || mySellerProfile?.phone || profile?.phone || '',
        sellerEmail: user.email || '',
        sellerType: mySellerProfile?.accountType || form.sellerType,
        isBusinessSeller: mySellerProfile ? mySellerProfile.isBusiness : Boolean(sellerMeta?.isBusiness),
        isVerifiedSeller: Boolean(mySellerProfile?.isVerified),
        showPhone: form.showPhone,
        partName: form.partName.trim(),
        title: `${form.partName.trim()} - ${finalBrand} ${finalModel}`,
        categoryId: form.categoryId,
        categoryName: isFr ? catObj?.nameFr || '' : catObj?.nameAr || '',
        brand: finalBrand,
        model: finalModel,
        yearFrom: Number(form.yearFrom),
        yearTo: Number(form.yearTo),
        engineType: form.engineType,
        engineCapacity: form.engineCapacity,
        oemNumber: form.oemNumber.trim().toUpperCase(),
        condition: form.condition,
        originType: condMeta?.origin || 'أصلي',
        qualityGrade: form.qualityGrade,
        conditionNotes: form.conditionNotes.trim(),
        hasWarranty: form.hasWarranty,
        warrantyMonths: form.hasWarranty ? Number(form.warrantyMonths) : 0,
        price: Number(form.price),
        isNegotiable: form.isNegotiable,
        wilaya: form.wilaya,
        commune: form.commune.trim(),
        description: form.description.trim(),
        images,
      });

      toast.success('تم نشر إعلان قطعة الغيار بنجاح!');
      navigate(`/parts/${created.id}`);
    } catch (err: any) {
      toast.error('حدث خطأ أثناء نشر القطعة: ' + (err?.message || ''));
    } finally {
      setSubmitting(false);
    }
  };

  const brandModels = MODELS[form.brand] || [];

  return (
    <div className="min-h-screen pb-20" dir={isFr ? 'ltr' : 'rtl'}>
      <PartsSubNav />

      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        {/* Strict Policy Banner */}
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/30 p-4 flex items-start gap-3">
          <ShieldAlert size={22} className="text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-sm font-black text-rose-200">تنبيه صارم: خاص بقطع الغيار فقط</h2>
            <p className="text-xs text-rose-100/80">
              يُمنع منعاً باتاً نشر إعلانات السيارات الكاملة في قسم قطع الغيار. لنشر سيارة كاملة استخدم{' '}
              <Link to="/post" className="underline font-black text-white">
                قسم بيع السيارات
              </Link>
              .
            </p>
          </div>
        </div>

        {/* Seller Profile Reminder */}
        <div className="glass-card p-4 border border-amber-500/25 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <Store size={18} className="text-amber-400" />
            {mySellerProfile ? (
              <span className="text-white/85 font-bold">
                تنشر بصفتك: <strong className="text-amber-300">{mySellerProfile.shopName || mySellerProfile.displayName}</strong>{' '}
                ({SELLER_ACCOUNT_TYPES.find((s) => s.id === mySellerProfile.accountType)?.labelAr})
              </span>
            ) : (
              <span className="text-white/75">
                هل لديك محل قطع غيار أو لاكاس؟ أنشئ ملف البائع التجاري لظهورك على الخريطة والحصول على شارة التوثيق.
              </span>
            )}
          </div>
          <Link
            to="/parts/seller"
            className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-500/35 text-amber-300 text-xs font-black"
          >
            {mySellerProfile ? 'تحديث ملف البائع' : 'إعداد حساب بائع / محل'}
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="glass-card p-6 sm:p-8 space-y-6 border border-white/10">
          <h1 className="text-2xl font-black text-white flex items-center gap-2">
            <PlusSquare className="text-amber-400" />
            <span>نشر إعلان قطعة غيار جديدة</span>
          </h1>

          {/* Real Multiple Photos */}
          <div className="space-y-3">
            <label className="text-xs font-black text-white/80 block">
              صور حقيقية متعددة للقطعة (حتى 10 صور) *
            </label>
            <div className="flex flex-wrap gap-3">
              {images.map((url, idx) => (
                <div key={`${url}_${idx}`} className="relative w-24 h-24 rounded-2xl overflow-hidden border border-white/15 bg-black/40">
                  <img src={url} alt={`صورة ${idx + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    aria-label="حذف الصورة"
                    onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute top-1 left-1 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-rose-600 transition-colors"
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
              {images.length < 10 && (
                <label className="relative w-24 h-24 rounded-2xl border-2 border-dashed border-amber-500/40 hover:border-amber-400 bg-amber-500/5 flex flex-col items-center justify-center gap-1 cursor-pointer text-amber-300 overflow-hidden">
                  {uploading ? (
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center gap-1 p-2">
                      <Loader2 size={20} className="animate-spin text-amber-400" />
                      <span className="text-[10px] font-black text-white">{uploadProgress}%</span>
                      <div className="w-full h-1 bg-white/15 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-400 transition-all duration-200"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <>
                      <Camera size={22} />
                      <span className="text-[10px] font-bold">إضافة صور</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploading}
                    onChange={handleUploadImages}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          {/* Part Identity & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-white/70 block">اسم القطعة *</label>
              <input
                type="text"
                required
                value={form.partName}
                onChange={(e) => setForm({ ...form, partName: e.target.value })}
                placeholder="مثال: محرك 1.5 dCi كامل / فار أمامي يمين..."
                className="input-field"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-white/70 block">تصنيف القطعة *</label>
              <select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                className="input-field"
              >
                {PART_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id} className="bg-[#0a0a0a]">
                    {c.nameAr} ({c.nameFr})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Car Compatibility */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-white/70 block">ماركة السيارة *</label>
              <select
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value, model: MODELS[e.target.value]?.[0] || 'Other' })}
                className="input-field"
              >
                {BRANDS.map((b) => (
                  <option key={b} value={b} className="bg-[#0a0a0a]">{b}</option>
                ))}
              </select>
              {form.brand === 'Other' && (
                <input
                  type="text"
                  placeholder="أدخل الماركة"
                  value={form.customBrand}
                  onChange={(e) => setForm({ ...form, customBrand: e.target.value })}
                  className="input-field mt-2"
                />
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-white/70 block">الموديل *</label>
              {brandModels.length > 0 ? (
                <select
                  value={form.model}
                  onChange={(e) => setForm({ ...form, model: e.target.value })}
                  className="input-field"
                >
                  {brandModels.map((m) => (
                    <option key={m} value={m} className="bg-[#0a0a0a]">{m}</option>
                  ))}
                  <option value="Other" className="bg-[#0a0a0a]">أخرى</option>
                </select>
              ) : (
                <input
                  type="text"
                  value={form.customModel}
                  onChange={(e) => setForm({ ...form, customModel: e.target.value })}
                  placeholder="الموديل"
                  className="input-field"
                />
              )}
              {form.model === 'Other' && (
                <input
                  type="text"
                  placeholder="أدخل الموديل"
                  value={form.customModel}
                  onChange={(e) => setForm({ ...form, customModel: e.target.value })}
                  className="input-field mt-2"
                />
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-white/70 block">من سنة</label>
              <input
                type="number"
                value={form.yearFrom}
                onChange={(e) => setForm({ ...form, yearFrom: Number(e.target.value) })}
                className="input-field"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-white/70 block">إلى سنة</label>
              <input
                type="number"
                value={form.yearTo}
                onChange={(e) => setForm({ ...form, yearTo: Number(e.target.value) })}
                className="input-field"
              />
            </div>
          </div>

          {/* Engine & OEM */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-white/70 block">نوع المحرك</label>
              <select
                value={form.engineType}
                onChange={(e) => setForm({ ...form, engineType: e.target.value })}
                className="input-field"
              >
                {PART_ENGINE_TYPES.map((eng) => (
                  <option key={eng} value={eng} className="bg-[#0a0a0a]">{eng}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-white/70 block">السعة / الكود (مثال 1461cc K9K)</label>
              <input
                type="text"
                value={form.engineCapacity}
                onChange={(e) => setForm({ ...form, engineCapacity: e.target.value })}
                className="input-field"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-white/70 block">رقم القطعة OEM (إن توفر)</label>
              <input
                type="text"
                value={form.oemNumber}
                onChange={(e) => setForm({ ...form, oemNumber: e.target.value })}
                placeholder="مثال: 8200796574"
                className="input-field font-mono"
              />
            </div>
          </div>

          {/* Condition, Quality, Warranty */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-white/70 block">الحالة *</label>
              <select
                value={form.condition}
                onChange={(e) => setForm({ ...form, condition: e.target.value as PartCondition })}
                className="input-field"
              >
                {PART_CONDITIONS.map((c) => (
                  <option key={c.value} value={c.value} className="bg-[#0a0a0a]">
                    {c.value} ({c.labelFr})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-white/70 block">الجودة</label>
              <select
                value={form.qualityGrade}
                onChange={(e) => setForm({ ...form, qualityGrade: e.target.value })}
                className="input-field"
              >
                {QUALITY_GRADES.map((g) => (
                  <option key={g} value={g} className="bg-[#0a0a0a]">{g}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-white/70 block">الضمان</label>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-xs cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={form.hasWarranty}
                    onChange={(e) => setForm({ ...form, hasWarranty: e.target.checked })}
                    className="accent-emerald-500"
                  />
                  <span>ضمان متوفر</span>
                </label>
                {form.hasWarranty && (
                  <input
                    type="number"
                    min={1}
                    max={36}
                    value={form.warrantyMonths}
                    onChange={(e) => setForm({ ...form, warrantyMonths: Number(e.target.value) })}
                    className="input-field !w-20 text-center"
                    title="عدد الأشهر"
                  />
                )}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-white/70 block">ملاحظات الحالة (مثال: نظيف بدون معاودة، مفحوص بالسكانير...)</label>
            <input
              type="text"
              value={form.conditionNotes}
              onChange={(e) => setForm({ ...form, conditionNotes: e.target.value })}
              placeholder="أضف ملاحظة واضحة عن حالة القطعة..."
              className="input-field"
            />
          </div>

          {/* Price, Wilaya, Commune, Seller Info */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-white/70 block">السعر بالدينار الجزائري (دج) *</label>
              <input
                type="number"
                required
                min={0}
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                placeholder="مثال: 175000"
                className="input-field"
              />
              {Number(form.price) >= 10000 && (
                <p className="text-[11px] text-amber-400 font-bold">
                  يعادل: {(Number(form.price) / 10000).toFixed(1)} مليون سنتيم
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-white/70 block">الولاية *</label>
              <select
                value={form.wilaya}
                onChange={(e) => setForm({ ...form, wilaya: e.target.value })}
                className="input-field"
              >
                {WILAYAS.map((w) => (
                  <option key={w} value={w} className="bg-[#0a0a0a]">{w}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-white/70 block">البلدية *</label>
              <input
                type="text"
                required
                value={form.commune}
                onChange={(e) => setForm({ ...form, commune: e.target.value })}
                placeholder="مثال: العلمة / باب الزوار..."
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-white/70 block">رقم هاتف التواصل</label>
              <input
                type="tel"
                value={form.sellerPhone}
                onChange={(e) => setForm({ ...form, sellerPhone: e.target.value })}
                placeholder="0550..."
                className="input-field"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-white/70 block">نوع البائع</label>
              <select
                value={mySellerProfile?.accountType || form.sellerType}
                disabled={Boolean(mySellerProfile)}
                onChange={(e) => setForm({ ...form, sellerType: e.target.value as SellerAccountType })}
                className="input-field disabled:opacity-70"
              >
                {SELLER_ACCOUNT_TYPES.map((s) => (
                  <option key={s.id} value={s.id} className="bg-[#0a0a0a]">{s.labelAr}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-white/70 block">وصف تفصيلي للقطعة</label>
            <textarea
              rows={4}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="اكتب كل التفاصيل الفنية للقطعة، السيارات المتوافقة معها، التوصيل عبر الولايات..."
              className="input-field"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || uploading}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-base flex items-center justify-center gap-2 shadow-xl shadow-amber-500/20 disabled:opacity-50"
          >
            {submitting ? <Loader2 size={20} className="animate-spin" /> : <CheckCircle2 size={20} />}
            <span>{submitting ? 'جاري النشر...' : 'نشر إعلان قطعة الغيار الآن'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
