import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bell,
  BellOff,
  Car,
  Wrench,
  Volume2,
  VolumeX,
  X,
  Play,
  Smartphone,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  NotificationPrefs,
  getNotificationPrefs,
  saveNotificationPrefs,
  playCarsMessageSound,
  playPartsMessageSound,
  getSystemNotificationPermission,
  requestSystemNotificationsPermission,
  showSystemNotification,
} from '../services/notificationService';
import { cn } from '../lib/utils';
import { toast } from 'sonner';

interface NotificationSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function NotificationSettingsModal({ isOpen, onClose }: NotificationSettingsModalProps) {
  const [prefs, setPrefs] = useState<NotificationPrefs>(getNotificationPrefs);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(
    getSystemNotificationPermission
  );

  useEffect(() => {
    const sync = () => {
      setPrefs(getNotificationPrefs());
      setPermission(getSystemNotificationPermission());
    };
    window.addEventListener('notification_prefs_updated', sync);
    return () => window.removeEventListener('notification_prefs_updated', sync);
  }, []);

  const updatePref = (patch: Partial<NotificationPrefs>) => {
    const updated = saveNotificationPrefs(patch);
    setPrefs(updated);
  };

  const handleEnableBackground = async () => {
    const res = await requestSystemNotificationsPermission();
    setPermission(res);
    if (res === 'granted') {
      toast.success('تم تفعيل إشعارات الخلفية وإشعارات الهاتف بنجاح');
      await showSystemNotification({
        market: 'cars',
        title: 'Market Auto DZ — الإشعارات مفعلة',
        body: 'ستصلك تنبيهات الرسائل الصوتية وإشعارات النظام حتى عند تصغير التطبيق.',
        force: true,
      });
    } else if (res === 'denied') {
      toast.error('تم رفض إذن الإشعارات من المتصفح. يمكنك تفعيلها من إعدادات الموقع.');
    } else if (res === 'unsupported') {
      toast.info('هذا المتصفح لا يدعم إشعارات النظام، سيعمل الصوت داخل التطبيق.');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.94, y: 16 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.94, y: 16 }}
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
            className="w-full max-w-lg bg-[#0d121a] border border-white/15 rounded-3xl p-5 sm:p-6 space-y-5 text-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-brand-green/20 border border-brand-green/40 flex items-center justify-center text-brand-green">
                  <Bell size={20} />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black">إعدادات الصوت وإشعارات الرسائل</h3>
                  <p className="text-[11px] text-white/55">تحكم مستقل لكل سوق مع أصوات مميزة وتنبيهات الخلفية</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/15 flex items-center justify-center text-white/70"
              >
                <X size={16} />
              </button>
            </div>

            {/* 1. Car Market Sound Toggle */}
            <div className="rounded-2xl bg-white/[0.04] border border-brand-green/30 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-brand-green/15 text-brand-green flex items-center justify-center shrink-0">
                    <Car size={18} />
                  </div>
                  <div>
                    <p className="text-sm font-black text-white">صوت رسائل سوق السيارات</p>
                    <p className="text-[11px] text-white/55">نغمة رنين كلاسيكية هادئة لرسائل السيارات</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => updatePref({ carsSoundEnabled: !prefs.carsSoundEnabled })}
                  className={cn(
                    'px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border transition-all',
                    prefs.carsSoundEnabled
                      ? 'bg-brand-green text-white border-brand-green'
                      : 'bg-white/5 text-white/45 border-white/10'
                  )}
                >
                  {prefs.carsSoundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                  <span>{prefs.carsSoundEnabled ? 'مفعّل' : 'موقوف'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => playCarsMessageSound(true)}
                className="text-xs font-bold text-brand-green hover:underline flex items-center gap-1.5"
              >
                <Play size={13} />
                <span>تجربة نغمة رسائل سوق السيارات</span>
              </button>
            </div>

            {/* 2. Spare Parts Sub-Market Distinct Sound Toggle */}
            <div className="rounded-2xl bg-white/[0.04] border border-amber-500/35 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                    <Wrench size={18} />
                  </div>
                  <div>
                    <p className="text-sm font-black text-white">صوت رسائل سوق قطع الغيار</p>
                    <p className="text-[11px] text-amber-200/75">صوت مختلف تماماً (نغمة ثلاثية سريعة) لتمييز طلبات القطع</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => updatePref({ partsSoundEnabled: !prefs.partsSoundEnabled })}
                  className={cn(
                    'px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border transition-all',
                    prefs.partsSoundEnabled
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-white/5 text-white/45 border-white/10'
                  )}
                >
                  {prefs.partsSoundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                  <span>{prefs.partsSoundEnabled ? 'مفعّل' : 'موقوف'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => playPartsMessageSound(true)}
                className="text-xs font-bold text-amber-300 hover:underline flex items-center gap-1.5"
              >
                <Play size={13} />
                <span>تجربة النغمة المختلفة لسوق قطع الغيار</span>
              </button>
            </div>

            {/* 3. Background / Closed-App System Notifications */}
            <div className="rounded-2xl bg-cyan-950/25 border border-cyan-400/30 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-cyan-500/15 text-cyan-300 flex items-center justify-center shrink-0">
                    <Smartphone size={18} />
                  </div>
                  <div>
                    <p className="text-sm font-black text-white">إشعارات الخلفية والنظام (Service Worker)</p>
                    <p className="text-[11px] text-white/60">
                      تشغيل تنبيهات الهاتف والصوت حتى عند تصغير التطبيق أو قفل الشاشة
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => updatePref({ backgroundNotificationsEnabled: !prefs.backgroundNotificationsEnabled })}
                  className={cn(
                    'px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border transition-all',
                    prefs.backgroundNotificationsEnabled
                      ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                      : 'bg-white/5 text-white/45 border-white/10'
                  )}
                >
                  {prefs.backgroundNotificationsEnabled ? <Bell size={15} /> : <BellOff size={15} />}
                  <span>{prefs.backgroundNotificationsEnabled ? 'مفعّل' : 'موقوف'}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {permission === 'granted' ? (
                  <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 size={14} />
                    <span>إذن إشعارات المتصفح ممنوح ويعمل في الخلفية</span>
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                    <AlertCircle size={14} />
                    <span>{permission === 'denied' ? 'الإشعارات محجوبة من إعدادات المتصفح' : 'يلزم السماح بالإشعارات لتنبيهات الخلفية'}</span>
                  </span>
                )}

                <div className="flex items-center gap-2">
                  {permission !== 'granted' && (
                    <button
                      type="button"
                      onClick={handleEnableBackground}
                      className="px-3 py-1.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-black"
                    >
                      تفعيل إذن الخلفية
                    </button>
                  )}
                  {permission === 'granted' && (
                    <button
                      type="button"
                      onClick={() =>
                        showSystemNotification({
                          market: 'parts',
                          title: 'تجربة إشعار الخلفية — Market Auto DZ',
                          body: 'سيصلك هذا الإشعار مع صوت التنبيه حتى لو كان المتصفح مصغراً.',
                          force: true,
                        })
                      }
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-cyan-200"
                    >
                      اختبار الإشعار
                    </button>
                  )}
                </div>
              </div>

              <p className="text-[10px] text-white/45 leading-relaxed">
                ملاحظة: على الهاتف، ثبّت المنصة عبر خيار "إضافة إلى الشاشة الرئيسية" مع تفعيل الإشعارات لضمان وصول التنبيهات في الخلفية وبقاء تنبيهات النظام فعالة.
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
