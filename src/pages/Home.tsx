import React, { useState, useEffect } from 'react';
import { collection, query, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Ad } from '../types';
import Hero from '../components/Hero';
import { AdCard } from '../components/AdCard';
import { ArrowRight, ArrowLeft, Star, ShieldCheck, Zap, Shield, Car, Wrench, Store, FileQuestion } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { Link } from 'react-router-dom';
import { getStoredLocalAds, mergeAndDeduplicateAds } from '../utils/adUtils';

export default function Home() {
  const { user, profile, isAdmin } = useAuth();
  const [latestAds, setLatestAds] = useState<Ad[]>(getStoredLocalAds);
  const [loading, setLoading] = useState<boolean>(() => getStoredLocalAds().length === 0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(false);
    }, 1500);

    const syncAds = (fsAds: Ad[]) => {
      const combined = mergeAndDeduplicateAds(fsAds);
      setLatestAds(combined);
      setLoading(false);
    };

    const unsubscribe = onSnapshot(collection(db, 'ads'), (snap) => {
      clearTimeout(timer);
      const fsAds = snap.docs.map(d => ({ id: d.id, ...d.data() } as Ad));
      syncAds(fsAds);
    }, (err) => {
      console.warn('Firestore ads stream notice:', err);
      syncAds([]);
    });

    const handleLocalUpdate = () => {
      syncAds([]);
    };

    window.addEventListener('storage', handleLocalUpdate);
    window.addEventListener('local_ad_posted', handleLocalUpdate);

    return () => {
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener('storage', handleLocalUpdate);
      window.removeEventListener('local_ad_posted', handleLocalUpdate);
    };
  }, []);

  return (
    <div className="space-y-20 pb-20">
      {isAdmin && (
        <div className="bg-brand-green/20 backdrop-blur-md border-y border-brand-green/30 py-4 px-4 sticky top-20 z-40">
           <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                 <div className="w-10 h-10 bg-brand-green rounded-xl flex items-center justify-center text-white shadow-lg">
                    <Shield size={20} fill="currentColor" />
                 </div>
                 <div>
                    <h4 className="text-sm font-black text-white">منطقة المسؤول</h4>
                    <p className="text-[10px] text-white/40 font-bold uppercase">Admin Dashboard Shortcut</p>
                 </div>
              </div>
              <Link 
                to="/admin" 
                className="px-6 py-2 bg-brand-green text-white rounded-xl text-xs font-black shadow-lg shadow-brand-green/20 hover:scale-105 transition-transform"
              >
                دخول لوحة التحكم
              </Link>
           </div>
        </div>
      )}
      <div className="pt-8 text-center space-y-4">
        <h2 className="shiny-text text-2xl md:text-5xl">بسم الله الرحمن الرحيم</h2>
        <div className="flex justify-center">
          <h3 className="shiny-text text-xl md:text-3xl italic">
            اللهم صلي و سلم على سيدنا محمد
          </h3>
        </div>
      </div>

      {/* Dual Market Entry Switcher: Cars Market vs Spare Parts Market */}
      <section className="max-w-7xl mx-auto px-4 !mt-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <a
            href="#cars-market-hero"
            className="glass-card p-5 sm:p-6 border-2 border-brand-green/60 bg-gradient-to-br from-brand-green/15 via-black/40 to-black/60 flex items-center justify-between gap-4 hover:border-brand-green transition-all group"
          >
            <div className="flex items-center gap-4 text-right">
              <div className="w-14 h-14 rounded-2xl bg-brand-green text-white flex items-center justify-center shrink-0 shadow-lg shadow-brand-green/25 group-hover:scale-105 transition-transform">
                <Car size={28} />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-lg sm:text-xl font-black text-white">سوق السيارات</h3>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-brand-green/20 text-brand-green border border-brand-green/35">
                    نشط الآن
                  </span>
                </div>
                <p className="text-xs text-white/65 leading-relaxed">
                  بيع وشراء السيارات الكاملة في 58 ولاية مع تحليل السوق والبحث الذكي.
                </p>
              </div>
            </div>
            <ArrowLeft className="text-brand-green shrink-0 group-hover:-translate-x-1 transition-transform" size={20} />
          </a>

          <Link
            to="/parts"
            className="glass-card p-5 sm:p-6 border-2 border-amber-500/45 bg-gradient-to-br from-amber-500/15 via-[#120e07]/85 to-black/70 flex items-center justify-between gap-4 hover:border-amber-400 transition-all group shadow-lg shadow-amber-500/10"
          >
            <div className="flex items-center gap-4 text-right">
              <div className="w-14 h-14 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 shadow-lg shadow-amber-500/25 group-hover:scale-105 transition-transform">
                <Wrench size={28} />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg sm:text-xl font-black text-white">سوق قطع الغيار MARKET AUTO DZ</h3>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/25 text-amber-300 border border-amber-400/35">
                    جديد
                  </span>
                </div>
                <p className="text-xs text-white/70 leading-relaxed">
                  قسم مستقل لقطع الغيار الجديدة والمستعملة، المحلات ولاكاس، مقارنة الأسعار، والبحث برقم OEM.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[10px] font-bold text-amber-300/90">
                  <span className="inline-flex items-center gap-1"><Store size={11} /> المحلات والبائعين</span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1"><FileQuestion size={11} /> اطلب قطعة</span>
                </div>
              </div>
            </div>
            <ArrowLeft className="text-amber-400 shrink-0 group-hover:-translate-x-1 transition-transform" size={20} />
          </Link>
        </div>
      </section>

      <div id="cars-market-hero">
        <Hero />
      </div>

      {/* Features Section */}
      <section className="max-w-7xl mx-auto px-4 grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="glass-card p-8 space-y-4 hover:border-brand-green/30 transition-colors">
          <div className="w-12 h-12 bg-brand-green/10 rounded-2xl flex items-center justify-center">
            <ShieldCheck className="text-brand-green" size={28} />
          </div>
          <h3 className="text-xl font-bold">أمان تام</h3>
          <p className="text-white/40 text-sm leading-relaxed">
            نحن نتحقق من الإعلانات لضمان تجربة شراء آمنة وموثوقة لكل المستخدمين في الجزائر.
          </p>
        </div>
        <div className="glass-card p-8 space-y-4 hover:border-brand-green/30 transition-colors">
          <div className="w-12 h-12 bg-brand-green/10 rounded-2xl flex items-center justify-center">
            <Zap className="text-brand-green" size={28} />
          </div>
          <h3 className="text-xl font-bold">سرعة في النشر</h3>
          <p className="text-white/40 text-sm leading-relaxed">
            أضف إعلانك في أقل من دقيقتين مع نظام رفع الصور الذكي والمباشر إلى Cloudinary.
          </p>
        </div>
        <div className="glass-card p-8 space-y-4 hover:border-brand-green/30 transition-colors">
          <div className="w-12 h-12 bg-brand-green/10 rounded-2xl flex items-center justify-center">
            <Star className="text-brand-green" size={28} />
          </div>
          <h3 className="text-xl font-bold">أفضل العروض</h3>
          <p className="text-white/40 text-sm leading-relaxed">
            تصفح آلاف السيارات يومياً واحصل على أفضل الأسعار في السوق الجزائري.
          </p>
        </div>
      </section>

      {/* Latest Ads */}
      <section className="max-w-7xl mx-auto px-4 space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-3xl font-black tracking-tighter">أحدث الإعلانات</h2>
            <p className="text-white/40 text-sm">اكتشف أحدث السيارات المضافة مؤخراً</p>
          </div>
          <button className="flex items-center gap-2 text-brand-green font-bold hover:gap-3 transition-all">
            عرض الكل
            <ArrowRight size={20} />
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="glass-card aspect-[16/20] animate-pulse"></div>
            ))}
          </div>
        ) : latestAds.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
            {latestAds.map(ad => (
              <AdCard key={ad.id} ad={ad} />
            ))}
          </div>
        ) : (
          <div className="text-center py-20 glass-card">
            <p className="text-white/40">لا توجد إعلانات حالياً. كن أول من ينشر!</p>
          </div>
        )}
      </section>

      {/* CTA Section */}
      <section className="max-w-7xl mx-auto px-4">
        <div className="relative rounded-[40px] overflow-hidden bg-brand-green p-12 md:p-20 text-center space-y-8">
          <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')] opacity-10"></div>
          <h2 className="text-4xl md:text-6xl font-black tracking-tighter text-white relative z-10">
            هل تريد بيع سيارتك؟
          </h2>
          <p className="text-white/80 text-lg max-w-xl mx-auto relative z-10">
            انضم إلى آلاف البائعين الناجحين على Market Auto DZ وابدأ في استقبال العروض اليوم.
          </p>
          <div className="relative z-10">
            <button className="bg-white text-brand-green font-black py-4 px-12 rounded-2xl text-xl hover:scale-105 transition-transform shadow-2xl">
              انشر إعلانك مجاناً
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
