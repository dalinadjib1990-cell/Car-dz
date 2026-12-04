import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  MessageSquare,
  Send,
  Image as ImageIcon,
  MapPin,
  Phone,
  ExternalLink,
  Navigation,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { usePartsLang } from '../../hooks/usePartsLang';
import { uploadToCloudinary } from '../../lib/cloudinary';
import {
  subscribePartMessages,
  sendPartMessage,
  markPartThreadAsRead,
} from '../../services/partsService';
import { WILAYA_COORDS } from '../../constants/partsData';
import { PartMessage } from '../../types/parts';
import PartsSubNav from '../../components/parts/PartsSubNav';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';

export default function PartMessagesPage() {
  const { user, profile } = useAuth();
  const { isFr } = usePartsLang();
  const [messages, setMessages] = useState<PartMessage[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string>('');
  const [text, setText] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!user?.uid) return;
    const unsub = subscribePartMessages(user.uid, (list) => {
      setMessages(list);
    });
    return () => unsub();
  }, [user?.uid]);

  const threads = useMemo(() => {
    const map = new Map<string, { threadId: string; partId: string; partTitle: string; partImage?: string; lastMsg: PartMessage; unread: number }>();
    messages.forEach((m) => {
      const existing = map.get(m.threadId);
      const isUnread = m.senderId !== user?.uid && !(m.readBy || []).includes(user?.uid || '');
      if (!existing) {
        map.set(m.threadId, {
          threadId: m.threadId,
          partId: m.partId,
          partTitle: m.partTitle,
          partImage: m.partImage,
          lastMsg: m,
          unread: isUnread ? 1 : 0,
        });
      } else {
        existing.lastMsg = m;
        if (isUnread) existing.unread += 1;
      }
    });
    return Array.from(map.values()).reverse();
  }, [messages, user?.uid]);

  useEffect(() => {
    if (!selectedThreadId && threads.length > 0) {
      setSelectedThreadId(threads[0].threadId);
    }
  }, [threads.length, selectedThreadId]);

  useEffect(() => {
    if (selectedThreadId && user?.uid) {
      markPartThreadAsRead(selectedThreadId, user.uid);
    }
  }, [selectedThreadId, user?.uid, messages.length]);

  const activeThreadMessages = useMemo(
    () => messages.filter((m) => m.threadId === selectedThreadId),
    [messages, selectedThreadId]
  );

  const sampleMeta = activeThreadMessages[0];

  const handleSendText = async (overrideText?: string, imageUrl?: string | null, loc?: any) => {
    if (!user?.uid || !sampleMeta) return;
    const msgBody = (overrideText ?? text).trim();
    if (!msgBody && !imageUrl && !loc) return;

    const myName =
      (profile ? `${profile.firstName || ''} ${profile.lastName || ''}`.trim() : '') ||
      user.displayName ||
      'مستخدم';

    await sendPartMessage({
      threadId: sampleMeta.threadId,
      partId: sampleMeta.partId,
      partTitle: sampleMeta.partTitle,
      partPrice: sampleMeta.partPrice,
      partImage: sampleMeta.partImage,
      buyerId: sampleMeta.buyerId,
      sellerId: sampleMeta.sellerId,
      buyerName: sampleMeta.buyerName,
      sellerName: sampleMeta.sellerName,
      sellerPhone: sampleMeta.sellerPhone,
      senderId: user.uid,
      senderName: myName,
      text: msgBody || (imageUrl ? 'صورة مرفقة' : 'مشاركة الموقع'),
      imageUrl: imageUrl || null,
      locationData: loc || null,
    });
    if (!overrideText) setText('');
  };

  const handleUploadImg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploading(true);
    try {
      const url = await uploadToCloudinary(f);
      await handleSendText('صورة إضافية 📷', url);
      toast.success('تم إرسال الصورة');
    } catch (err: any) {
      toast.error(err?.message || 'فشل رفع الصورة');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
      setUploading(false);
    }
  };

  const handleShareLoc = () => {
    const w = profile?.wilaya || 'الجزائر';
    const fallback = WILAYA_COORDS[w];
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => handleSendText(`موقعي الحالي (${w}) 📍`, null, { wilaya: w, lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => handleSendText(`موقعي (${w}) 📍`, null, { wilaya: w, lat: fallback?.lat, lng: fallback?.lng }),
        { timeout: 3000 }
      );
    } else {
      handleSendText(`موقعي (${w}) 📍`, null, { wilaya: w, lat: fallback?.lat, lng: fallback?.lng });
    }
  };

  return (
    <div className="min-h-screen pb-16" dir={isFr ? 'ltr' : 'rtl'}>
      <PartsSubNav />

      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="glass-card border border-white/10 overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[70vh]">
          {/* Threads Sidebar */}
          <div className="md:col-span-4 border-l border-white/10 bg-black/30 p-3 space-y-2">
            <h1 className="text-sm font-black text-white px-2 py-2 flex items-center gap-2">
              <MessageSquare size={16} className="text-amber-400" />
              <span>محادثات قطع الغيار ({threads.length})</span>
            </h1>

            {threads.length === 0 ? (
              <p className="text-xs text-white/45 p-4 text-center">
                لا توجد محادثات بعد. افتح أي قطعة واضغط على "مراسلة البائع".
              </p>
            ) : (
              threads.map((t) => (
                <button
                  key={t.threadId}
                  type="button"
                  onClick={() => setSelectedThreadId(t.threadId)}
                  className={cn(
                    'w-full text-right p-3 rounded-2xl border transition-all flex items-center justify-between gap-2',
                    selectedThreadId === t.threadId
                      ? 'bg-amber-500/20 border-amber-500/45'
                      : 'bg-white/5 border-transparent hover:bg-white/10'
                  )}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-black text-white truncate">{t.partTitle}</p>
                    <p className="text-[11px] text-white/55 truncate">{t.lastMsg.text}</p>
                  </div>
                  {t.unread > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-black">
                      {t.unread}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>

          {/* Active Conversation */}
          <div className="md:col-span-8 flex flex-col bg-[#080d13]">
            {sampleMeta ? (
              <>
                <div className="p-4 border-b border-white/10 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-black text-white">{sampleMeta.partTitle}</h2>
                    <p className="text-xs text-amber-400">
                      {sampleMeta.buyerId === user?.uid ? sampleMeta.sellerName : sampleMeta.buyerName}
                    </p>
                  </div>
                  {sampleMeta.sellerPhone && (
                    <a
                      href={`tel:${sampleMeta.sellerPhone}`}
                      className="px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 text-xs font-black flex items-center gap-1.5"
                    >
                      <Phone size={14} />
                      <span>اتصال مباشر</span>
                    </a>
                  )}
                </div>

                <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[52vh]">
                  {activeThreadMessages.map((m) => {
                    const isMine = m.senderId === user?.uid;
                    return (
                      <div key={m.id} className={cn('flex flex-col max-w-[80%]', isMine ? 'mr-auto items-end' : 'ml-auto items-start')}>
                        <div
                          className={cn(
                            'rounded-2xl p-3 text-xs sm:text-sm space-y-2',
                            isMine ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-white/10 text-white'
                          )}
                        >
                          {m.imageUrl && (
                            <img src={m.imageUrl} alt="مرفق" className="rounded-xl max-w-[220px]" />
                          )}
                          <p>{m.text}</p>
                          {m.locationData && (
                            <a
                              href={`https://www.google.com/maps?q=${m.locationData.lat || ''},${m.locationData.lng || ''}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/25 text-xs font-black"
                            >
                              <Navigation size={12} />
                              <span>موقع ({m.locationData.wilaya})</span>
                              <ExternalLink size={11} />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="p-3 border-t border-white/10 flex items-center gap-2">
                  <input ref={fileRef} type="file" accept="image/*" onChange={handleUploadImg} className="hidden" />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-cyan-300"
                  >
                    {uploading ? <Loader2 size={18} className="animate-spin" /> : <ImageIcon size={18} />}
                  </button>
                  <button
                    type="button"
                    onClick={handleShareLoc}
                    className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-emerald-300"
                  >
                    <MapPin size={18} />
                  </button>
                  <input
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSendText();
                      }
                    }}
                    placeholder="اكتب رسالتك هنا..."
                    className="flex-1 bg-white/5 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleSendText()}
                    className="p-2.5 rounded-xl bg-amber-500 text-slate-950 font-black"
                  >
                    <Send size={18} />
                  </button>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-sm text-white/40 p-10">
                اختر محادثة لعرض الرسائل
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
