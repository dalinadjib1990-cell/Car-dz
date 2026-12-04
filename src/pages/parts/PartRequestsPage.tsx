import React, { useState, useEffect } from 'react';
import { FileQuestion, Send, Phone, MessageSquare, CheckCircle2, MapPin, Loader2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { usePartsLang } from '../../hooks/usePartsLang';
import { BRANDS, MODELS, WILAYAS } from '../../constants/data';
import { PART_CATEGORIES, PART_ENGINE_TYPES } from '../../constants/partsData';
import {
  subscribePartRequests,
  createPartRequest,
  togglePartRequestFulfilled,
  sendPartMessage,
} from '../../services/partsService';
import { PartRequest } from '../../types/parts';
import PartsSubNav from '../../components/parts/PartsSubNav';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';

export default function PartRequestsPage() {
  const { user, profile, setLocalUserSession } = useAuth();
  const { isFr } = usePartsLang();
  const navigate = useNavigate();

  const [requests, setRequests] = useState<PartRequest[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    partName: '',
    categoryId: 'engines',
    brand: 'Renault',
    model: 'Clio 4',
    year: '2016',
    engineType: '1.5 dCi',
    oemNumber: '',
    conditionPreference: 'الكل' as PartRequest['conditionPreference'],
    maxBudget: '',
    wilaya: profile?.wilaya || 'سوق أهراس',
    commune: '',
    phone: profile?.phone || '',
    notes: '',
  });

  useEffect(() => {
    const unsub = subscribePartRequests(setRequests);
    return () => unsub();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.partName.trim()) {
      toast.error('يرجى كتابة اسم القطعة المطلوبة');
      return;
    }

    let actorUid = user?.uid;
    let actorName = profile ? `${profile.firstName || ''} ${profile.lastName || ''}`.trim() : user?.displayName || '';
    if (!actorUid) {
      actorUid = `guest_req_${Math.random().toString(36).slice(2, 9)}`;
      actorName = 'مشتري باحث';
      setLocalUserSession({
        uid: actorUid,
        email: 'guest@marketauto.dz',
        firstName: 'مشتري',
        lastName: 'باحث',
        wilaya: form.wilaya,
        phone: form.phone,
        role: 'user',
        createdAt: new Date().toISOString(),
      });
    }

    setSubmitting(true);
    try {
      await createPartRequest({
        userId: actorUid,
        requesterName: actorName || 'مشتري',
        requesterPhone: form.phone.trim(),
        partName: form.partName.trim(),
        categoryId: form.categoryId,
        brand: form.brand,
        model: form.model,
        year: form.year ? Number(form.year) : undefined,
        engineType: form.engineType,
        oemNumber: form.oemNumber.trim().toUpperCase(),
        conditionPreference: form.conditionPreference,
        maxBudget: form.maxBudget ? Number(form.maxBudget) : undefined,
        wilaya: form.wilaya,
        commune: form.commune.trim(),
        notes: form.notes.trim(),
      });
      toast.success('تم نشر طلب القطعة بنجاح! سيظهر لجميع البائعين والمحلات.');
      setForm((prev) => ({ ...prev, partName: '', oemNumber: '', notes: '' }));
    } catch {
      toast.error('حدث خطأ أثناء نشر الطلب');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSellerOffer = async (req: PartRequest) => {
    if (!user?.uid) {
      toast.error('يرجى تسجيل الدخول لمراسلة صاحب الطلب');
      navigate('/login');
      return;
    }
    const senderName =
      (profile ? `${profile.firstName || ''} ${profile.lastName || ''}`.trim() : '') ||
      user.displayName ||
      'بائع قطع غيار';
    const threadId = `req_${req.id}_${user.uid}`;
    await sendPartMessage({
      threadId,
      partId: req.id,
      partTitle: `طلب قطعة: ${req.partName} (${req.brand} ${req.model})`,
      partPrice: req.maxBudget,
      buyerId: req.userId,
      sellerId: user.uid,
      buyerName: req.requesterName,
      sellerName: senderName,
      sellerPhone: profile?.phone || '',
      senderId: user.uid,
      senderName,
      text: `السلام عليكم، عندي القطعة المطلوبة (${req.partName} - ${req.brand} ${req.model}) متوفرة. تواصل معي للتفاصيل.`,
    });
    toast.success('تم إرسال عرضك لصاحب الطلب!');
    navigate('/parts/messages');
  };

  return (
    <div className="min-h-screen pb-20" dir={isFr ? 'ltr' : 'rtl'}>
      <PartsSubNav />

      <div className="max-w-7xl mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Form: Post Missing Part Request */}
        <form onSubmit={handleCreate} className="lg:col-span-5 glass-card p-6 border border-amber-500/35 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center">
              <FileQuestion size={20} />
            </div>
            <div>
              <h1 className="text-lg font-black text-white">طلب قطعة غيار غير متوفرة</h1>
              <p className="text-[11px] text-white/60">انشر طلبك ليراه تجار المحلات واللاكاس والمستوردون</p>
            </div>
          </div>

          <input
            type="text"
            required
            value={form.partName}
            onChange={(e) => setForm({ ...form, partName: e.target.value })}
            placeholder="اسم القطعة المطلوبة (مثال: موتور 1.5 dCi، ميموار...)"
            className="input-field text-xs"
          />

          <div className="grid grid-cols-2 gap-3">
            <select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} className="input-field text-xs">
              {PART_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id} className="bg-[#0a0a0a]">{c.nameAr}</option>
              ))}
            </select>
            <select
              value={form.brand}
              onChange={(e) => setForm({ ...form, brand: e.target.value, model: MODELS[e.target.value]?.[0] || '' })}
              className="input-field text-xs"
            >
              {BRANDS.map((b) => (
                <option key={b} value={b} className="bg-[#0a0a0a]">{b}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <input
              type="text"
              value={form.model}
              onChange={(e) => setForm({ ...form, model: e.target.value })}
              placeholder="الموديل"
              className="input-field text-xs"
            />
            <input
              type="number"
              value={form.year}
              onChange={(e) => setForm({ ...form, year: e.target.value })}
              placeholder="السنة"
              className="input-field text-xs"
            />
            <select value={form.engineType} onChange={(e) => setForm({ ...form, engineType: e.target.value })} className="input-field text-xs">
              {PART_ENGINE_TYPES.map((eng) => (
                <option key={eng} value={eng} className="bg-[#0a0a0a]">{eng}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={form.oemNumber}
              onChange={(e) => setForm({ ...form, oemNumber: e.target.value })}
              placeholder="رقم OEM (اختياري)"
              className="input-field text-xs font-mono"
            />
            <input
              type="number"
              value={form.maxBudget}
              onChange={(e) => setForm({ ...form, maxBudget: e.target.value })}
              placeholder="أقصى ميزانية (دج)"
              className="input-field text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <select value={form.wilaya} onChange={(e) => setForm({ ...form, wilaya: e.target.value })} className="input-field text-xs">
              {WILAYAS.map((w) => (
                <option key={w} value={w} className="bg-[#0a0a0a]">{w}</option>
              ))}
            </select>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="رقم هاتفك للتواصل"
              className="input-field text-xs"
            />
          </div>

          <textarea
            rows={3}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="ملاحظات إضافية (جديد أصلي أو مستعمل نظيف...)"
            className="input-field text-xs"
          />

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-sm flex items-center justify-center gap-2"
          >
            {submitting ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
            <span>نشر طلب القطعة الآن</span>
          </button>
        </form>

        {/* Live Buyer Requests Board */}
        <div className="lg:col-span-7 space-y-4">
          <h2 className="text-xl font-black text-white">طلبات المشترين الحالية ({requests.length})</h2>

          {requests.length === 0 ? (
            <div className="glass-card p-10 text-center text-sm text-white/50 border border-white/10">
              لا توجد طلبات قطع منشورة حالياً. كن أول من ينشر طلب قطعة غير متوفرة!
            </div>
          ) : (
            <div className="space-y-3">
              {requests.map((req) => (
                <div key={req.id} className="glass-card p-5 border border-white/10 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-black text-white">{req.partName}</h3>
                      <p className="text-xs text-amber-300 font-bold">
                        {req.brand} {req.model} {req.year || ''} • {req.engineType}
                        {req.oemNumber ? ` • OEM: ${req.oemNumber}` : ''}
                      </p>
                    </div>
                    <span
                      className={
                        req.status === 'fulfilled'
                          ? 'px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black'
                          : 'px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-black'
                      }
                    >
                      {req.status === 'fulfilled' ? 'تم إيجاد القطعة ✓' : 'مطلوب حالياً'}
                    </span>
                  </div>

                  {req.notes && <p className="text-xs text-white/75">{req.notes}</p>}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10 text-xs">
                    <div className="flex items-center gap-3 text-white/60">
                      <span className="flex items-center gap-1">
                        <MapPin size={13} className="text-emerald-400" />
                        {req.wilaya}
                      </span>
                      {req.maxBudget && (
                        <span className="text-emerald-300 font-black">
                          الميزانية: {req.maxBudget.toLocaleString()} دج
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {req.requesterPhone && (
                        <a
                          href={`tel:${req.requesterPhone}`}
                          className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold flex items-center gap-1"
                        >
                          <Phone size={13} />
                          <span>اتصال</span>
                        </a>
                      )}
                      {user?.uid === req.userId ? (
                        <button
                          type="button"
                          onClick={() => togglePartRequestFulfilled(req.id, req.status === 'open' ? 'fulfilled' : 'open')}
                          className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 font-black flex items-center gap-1"
                        >
                          <CheckCircle2 size={14} />
                          <span>{req.status === 'open' ? 'تحديد كمُلبّى' : 'إعادة فتح'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSellerOffer(req)}
                          className="px-3.5 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-black flex items-center gap-1.5"
                        >
                          <MessageSquare size={14} />
                          <span>أملك هذه القطعة — راسل المشتري</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
