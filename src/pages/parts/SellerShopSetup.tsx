import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Store, MapPin, BadgeCheck, Save, Navigation, ShieldCheck, Loader2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { usePartsLang } from '../../hooks/usePartsLang';
import { WILAYAS } from '../../constants/data';
import { SELLER_ACCOUNT_TYPES, WILAYA_COORDS } from '../../constants/partsData';
import {
  subscribeSellerProfiles,
  subscribeSpareParts,
  upsertSellerProfile,
} from '../../services/partsService';
import { SellerProfile, SparePart, SellerAccountType } from '../../types/parts';
import PartsSubNav from '../../components/parts/PartsSubNav';
import AlgeriaShopsMap from '../../components/parts/AlgeriaShopsMap';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';

export default function SellerShopSetup() {
  const { user, profile } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { isFr } = usePartsLang();

  const isMapDefault = location.pathname.includes('/parts/shops');
  const [tab, setTab] = useState<'map' | 'profile'>(isMapDefault ? 'map' : 'profile');
  const [sellers, setSellers] = useState<SellerProfile[]>([]);
  const [parts, setParts] = useState<SparePart[]>([]);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    displayName: profile ? `${profile.firstName || ''} ${profile.lastName || ''}`.trim() : '',
    shopName: '',
    accountType: 'parts_shop' as SellerAccountType,
    phone: profile?.phone || '',
    whatsapp: profile?.phone || '',
    wilaya: profile?.wilaya || 'الجزائر',
    commune: '',
    address: '',
    latitude: undefined as number | undefined,
    longitude: undefined as number | undefined,
  });

  useEffect(() => {
    setTab(location.pathname.includes('/parts/shops') ? 'map' : 'profile');
  }, [location.pathname]);

  useEffect(() => {
    const unsubS = subscribeSellerProfiles((list) => {
      setSellers(list);
      if (user?.uid) {
        const mine = list.find((s) => s.uid === user.uid || s.id === user.uid);
        if (mine) {
          setForm({
            displayName: mine.displayName,
            shopName: mine.shopName || '',
            accountType: mine.accountType,
            phone: mine.phone,
            whatsapp: mine.whatsapp || mine.phone,
            wilaya: mine.wilaya,
            commune: mine.commune || '',
            address: mine.address || '',
            latitude: mine.latitude,
            longitude: mine.longitude,
          });
        }
      }
    });
    const unsubP = subscribeSpareParts(setParts);
    return () => {
      unsubS();
      unsubP();
    };
  }, [user?.uid]);

  const myProfile = sellers.find((s) => s.uid === user?.uid || s.id === user?.uid);

  const captureGps = () => {
    if (!navigator.geolocation) {
      toast.info('تحديد الموقع عبر المتصفح غير متاح، سيتم استخدام إحداثيات الولاية تلقائياً');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }));
        toast.success('تم التقاط إحداثيات GPS لمحلك بنجاح');
      },
      () => toast.info('سيتم الاعتماد على موقع الولاية والبلدية')
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error('يرجى تسجيل الدخول أولاً');
      navigate('/login');
      return;
    }
    if (!form.displayName.trim() || !form.phone.trim()) {
      toast.error('يرجى إدخال الاسم ورقم الهاتف');
      return;
    }

    setSaving(true);
    try {
      const meta = SELLER_ACCOUNT_TYPES.find((t) => t.id === form.accountType);
      const wCoord = WILAYA_COORDS[form.wilaya];
      await upsertSellerProfile(user.uid, {
        displayName: form.displayName.trim(),
        shopName: meta?.isBusiness ? form.shopName.trim() || form.displayName.trim() : '',
        accountType: form.accountType,
        isBusiness: Boolean(meta?.isBusiness),
        phone: form.phone.trim(),
        whatsapp: form.whatsapp.trim() || form.phone.trim(),
        email: user.email || '',
        wilaya: form.wilaya,
        commune: form.commune.trim(),
        address: form.address.trim(),
        latitude: form.latitude ?? wCoord?.lat,
        longitude: form.longitude ?? wCoord?.lng,
      });
      toast.success('تم حفظ ملف البائع بنجاح وظهر الآن في دليل الخريطة!');
    } catch {
      toast.error('فشل حفظ بيانات البائع');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen pb-20" dir={isFr ? 'ltr' : 'rtl'}>
      <PartsSubNav />

      <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-white">
              {tab === 'map' ? 'خريطة محلات وبائعي قطع الغيار في الجزائر' : 'حساب البائع الفردي والتجاري والتوثيق'}
            </h1>
            <p className="text-xs sm:text-sm text-white/60 mt-1">
              سجّل حسابك كفرد أو محل قطع غيار أو تاجر جملة أو لاكاس أو مستورد مع إمكانية التوثيق والظهور على الخريطة.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('map')}
              className={cn(
                'px-4 py-2.5 rounded-xl text-xs font-black border flex items-center gap-1.5',
                tab === 'map' ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-white/5 text-white border-white/10'
              )}
            >
              <MapPin size={15} />
              <span>خريطة المحلات والبائعين</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('profile')}
              className={cn(
                'px-4 py-2.5 rounded-xl text-xs font-black border flex items-center gap-1.5',
                tab === 'profile' ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-white/5 text-white border-white/10'
              )}
            >
              <Store size={15} />
              <span>إعداد حسابي كبائع</span>
            </button>
          </div>
        </div>

        {tab === 'map' ? (
          <AlgeriaShopsMap sellers={sellers} parts={parts} />
        ) : (
          <form onSubmit={handleSaveProfile} className="glass-card max-w-3xl mx-auto p-6 sm:p-8 border border-white/10 space-y-6">
            {myProfile && (
              <div
                className={cn(
                  'p-4 rounded-2xl border flex items-center justify-between gap-3',
                  myProfile.isVerified
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                )}
              >
                <div className="flex items-center gap-2 text-xs font-black">
                  <BadgeCheck size={18} />
                  <span>
                    {myProfile.isVerified
                      ? 'حسابك موثق رسمياً بشارة البائع الموثق ✓'
                      : 'ملفك نشط — يمكن لمسؤول المنصة توثيق حسابك من لوحة التحكم'}
                  </span>
                </div>
                <ShieldCheck size={18} />
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-black text-white/75 block">اختر نوع الحساب في سوق قطع الغيار *</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SELLER_ACCOUNT_TYPES.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setForm({ ...form, accountType: acc.id })}
                    className={cn(
                      'p-3.5 rounded-2xl border text-right transition-all space-y-1',
                      form.accountType === acc.id
                        ? 'bg-amber-500/20 border-amber-400 text-white'
                        : 'bg-white/5 border-white/10 text-white/75 hover:border-white/25'
                    )}
                  >
                    <p className="text-xs sm:text-sm font-black">{acc.labelAr}</p>
                    <p className="text-[11px] text-white/55">{acc.descAr}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-white/70 block">الاسم الكامل للمسؤول *</label>
                <input
                  type="text"
                  required
                  value={form.displayName}
                  onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                  className="input-field"
                />
              </div>

              {form.accountType !== 'individual' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-white/70 block">اسم المحل / الشركة / اللاكاس</label>
                  <input
                    type="text"
                    value={form.shopName}
                    onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                    placeholder="مثال: مؤسسة النور لقطع الغيار الأصلية"
                    className="input-field"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-white/70 block">رقم الهاتف *</label>
                <input
                  type="tel"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="input-field"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-white/70 block">واتساب (اختياري)</label>
                <input
                  type="tel"
                  value={form.whatsapp}
                  onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                <label className="text-xs font-bold text-white/70 block">البلدية</label>
                <input
                  type="text"
                  value={form.commune}
                  onChange={(e) => setForm({ ...form, commune: e.target.value })}
                  placeholder="البلدية أو المنطقة الصناعية"
                  className="input-field"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-white/70 block">العنوان والموقع على الخريطة</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="الشارع / الحي / رقم المحل..."
                  className="input-field flex-1"
                />
                <button
                  type="button"
                  onClick={captureGps}
                  className="px-4 py-2 rounded-xl bg-cyan-500/20 border border-cyan-500/35 text-cyan-300 text-xs font-black flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Navigation size={15} />
                  <span>التقاط GPS</span>
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-sm flex items-center justify-center gap-2"
            >
              {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
              <span>حفظ ملف البائع وإظهاره على الخريطة</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
