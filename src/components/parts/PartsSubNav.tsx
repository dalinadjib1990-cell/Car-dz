import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Wrench,
  MapPin,
  FileQuestion,
  MessageSquare,
  Store,
  PlusSquare,
  Car,
  Languages,
  Heart,
  Volume2,
  VolumeX,
  Bell,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { usePartsLang } from '../../hooks/usePartsLang';
import { subscribePartMessages, getFavoritePartIds } from '../../services/partsService';
import {
  getNotificationPrefs,
  saveNotificationPrefs,
  playPartsMessageSound,
} from '../../services/notificationService';
import NotificationSettingsModal from '../NotificationSettingsModal';
import { cn } from '../../lib/utils';

interface PartsSubNavProps {
  onOpenFavoritesFilter?: () => void;
  favoritesOnly?: boolean;
}

export default function PartsSubNav({ onOpenFavoritesFilter, favoritesOnly = false }: PartsSubNavProps) {
  const { user } = useAuth();
  const location = useLocation();
  const { lang, setLang, t, isFr } = usePartsLang();
  const [unreadCount, setUnreadCount] = useState(0);
  const [favCount, setFavCount] = useState(0);
  const [partsSoundOn, setPartsSoundOn] = useState(() => getNotificationPrefs().partsSoundEnabled);
  const [showNotifModal, setShowNotifModal] = useState(false);

  useEffect(() => {
    const updateFav = () => setFavCount(getFavoritePartIds(user?.uid).length);
    updateFav();
    window.addEventListener('part_favorites_updated', updateFav);
    return () => window.removeEventListener('part_favorites_updated', updateFav);
  }, [user?.uid]);

  useEffect(() => {
    const syncPrefs = () => setPartsSoundOn(getNotificationPrefs().partsSoundEnabled);
    window.addEventListener('notification_prefs_updated', syncPrefs);
    return () => window.removeEventListener('notification_prefs_updated', syncPrefs);
  }, []);

  useEffect(() => {
    if (!user?.uid) {
      setUnreadCount(0);
      return;
    }
    const unsub = subscribePartMessages(user.uid, (msgs) => {
      const unread = msgs.filter(
        (m) => m.senderId !== user.uid && !(m.readBy || []).includes(user.uid)
      ).length;
      setUnreadCount(unread);
    });
    return () => unsub();
  }, [user?.uid]);

  const navLinks = [
    { to: '/parts', label: t.browseParts, icon: Wrench },
    { to: '/parts/shops', label: t.shopsMap, icon: MapPin },
    { to: '/parts/requests', label: t.requestsTab, icon: FileQuestion },
    { to: '/parts/messages', label: t.messagesTab, icon: MessageSquare, badge: unreadCount },
    { to: '/parts/seller', label: t.sellerAccountTab, icon: Store },
  ];

  return (
    <div
      className="bg-[#0b1118]/90 backdrop-blur-xl border-b border-amber-500/20 sticky top-20 z-40"
      dir={isFr ? 'ltr' : 'rtl'}
    >
      <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Left/Right Identity & Switch Back to Cars */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <Link
            to="/"
            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white/80 hover:text-white flex items-center gap-1.5 transition-all"
          >
            <Car size={14} className="text-brand-green" />
            <span>{t.carsMarketBtn}</span>
          </Link>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-black">
            <Wrench size={14} />
            <span>{t.brandTitle}</span>
          </div>
        </div>

        {/* Navigation Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full py-0.5">
          {navLinks.map((item) => {
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'px-3 py-2 rounded-xl text-xs font-black whitespace-nowrap flex items-center gap-1.5 border transition-all relative',
                  active
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-lg shadow-amber-500/20'
                    : 'bg-white/5 text-white/75 border-white/10 hover:bg-white/10 hover:text-white'
                )}
              >
                <item.icon size={14} />
                <span>{item.label}</span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-red-500 text-white">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}

          {onOpenFavoritesFilter && (
            <button
              type="button"
              onClick={onOpenFavoritesFilter}
              className={cn(
                'px-3 py-2 rounded-xl text-xs font-black whitespace-nowrap flex items-center gap-1.5 border transition-all',
                favoritesOnly
                  ? 'bg-rose-500 text-white border-rose-400'
                  : 'bg-white/5 text-white/75 border-white/10 hover:bg-white/10'
              )}
            >
              <Heart size={14} fill={favoritesOnly ? 'currentColor' : 'none'} />
              <span>{t.favoritesTab}</span>
              {favCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-black/30">{favCount}</span>
              )}
            </button>
          )}
        </div>

        {/* Post Part, Sound Toggle & Language Toggle */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !partsSoundOn;
              saveNotificationPrefs({ partsSoundEnabled: next });
              setPartsSoundOn(next);
              if (next) playPartsMessageSound(true);
            }}
            className={cn(
              'px-2.5 py-2 rounded-xl border text-xs font-black flex items-center gap-1.5 transition-all',
              partsSoundOn
                ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                : 'bg-white/5 border-white/10 text-white/40'
            )}
            title={isFr ? 'Son des messages pièces' : 'تفعيل/إيقاف الصوت المختلف لرسائل قطع الغيار'}
          >
            {partsSoundOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
            <span className="hidden sm:inline">{partsSoundOn ? 'صوت القطع' : 'صامت'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowNotifModal(true)}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-cyan-300 transition-all"
            title="إعدادات إشعارات الخلفية والأصوات"
          >
            <Bell size={14} />
          </button>

          <button
            type="button"
            onClick={() => setLang(lang === 'ar' ? 'fr' : 'ar')}
            className="px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-black text-cyan-300 flex items-center gap-1.5 transition-all"
            title="تغيير اللغة / Changer de langue"
          >
            <Languages size={14} />
            <span>{lang === 'ar' ? 'FR' : 'عربي'}</span>
          </button>

          <Link
            to="/parts/post"
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg shadow-amber-500/20 transition-all whitespace-nowrap"
          >
            <PlusSquare size={15} />
            <span>{t.postPart}</span>
          </Link>
        </div>
      </div>
      <NotificationSettingsModal isOpen={showNotifModal} onClose={() => setShowNotifModal(false)} />
    </div>
  );
}
