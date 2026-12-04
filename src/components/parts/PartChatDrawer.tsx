import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Send,
  Image as ImageIcon,
  MapPin,
  Phone,
  Loader2,
  ExternalLink,
  Navigation,
} from 'lucide-react';
import { SparePart, PartMessage, PartMessageLocation } from '../../types/parts';
import { useAuth } from '../../hooks/useAuth';
import { uploadToCloudinary } from '../../lib/cloudinary';
import {
  subscribePartMessages,
  sendPartMessage,
  markPartThreadAsRead,
} from '../../services/partsService';
import { WILAYA_COORDS } from '../../constants/partsData';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';

interface PartChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  part: SparePart;
}

export default function PartChatDrawer({ isOpen, onClose, part }: PartChatDrawerProps) {
  const { user, profile, setLocalUserSession } = useAuth();
  const [messages, setMessages] = useState<PartMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const ensureActor = () => {
    if (user?.uid) {
      const name = profile
        ? `${profile.firstName || ''} ${profile.lastName || ''}`.trim()
        : user.displayName || 'مشتري';
      return { uid: user.uid, name: name || 'مشتري' };
    }
    const guestUid = `guest_part_${Math.random().toString(36).slice(2, 9)}`;
    const guestProf = {
      uid: guestUid,
      email: 'guest@marketauto.dz',
      firstName: 'زائر',
      lastName: 'القطع',
      wilaya: part.wilaya || 'الجزائر',
      phone: '',
      role: 'user' as const,
      createdAt: new Date().toISOString(),
    };
    setLocalUserSession(guestProf);
    return { uid: guestUid, name: 'زائر القطع' };
  };

  const buyerId = user?.uid === part.userId ? `buyer_preview_${part.id}` : user?.uid || '';
  const threadId = buyerId ? `part_${part.id}_${buyerId}` : '';

  useEffect(() => {
    if (!isOpen || !user?.uid) return;
    const unsub = subscribePartMessages(user.uid, (allMine) => {
      const threadMsgs = allMine.filter((m) => m.partId === part.id);
      setMessages(threadMsgs);
      if (threadMsgs.length > 0) {
        markPartThreadAsRead(threadMsgs[0].threadId, user.uid);
      }
    });
    return () => unsub();
  }, [isOpen, user?.uid, part.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isOpen]);

  const handleSend = async (customText?: string, imageUrl?: string | null, locationData?: PartMessageLocation | null) => {
    const bodyText = (customText ?? text).trim();
    if (!bodyText && !imageUrl && !locationData) return;

    const actor = ensureActor();
    const activeBuyerId = actor.uid === part.userId ? `guest_inquiry_${part.id}` : actor.uid;
    const activeThreadId = `part_${part.id}_${activeBuyerId}`;

    setSending(true);
    try {
      await sendPartMessage({
        threadId: activeThreadId,
        partId: part.id,
        partTitle: part.partName,
        partPrice: part.price,
        partImage: part.images?.[0] || '',
        buyerId: activeBuyerId,
        sellerId: part.userId,
        buyerName: actor.name,
        sellerName: part.sellerName,
        sellerPhone: part.sellerPhone,
        senderId: actor.uid,
        senderName: actor.name,
        text: bodyText || (imageUrl ? 'صورة مرفقة للقطعة' : 'تمت مشاركة الموقع'),
        imageUrl: imageUrl || null,
        locationData: locationData || null,
      });
      if (!customText) setText('');
    } catch {
      toast.error('تعذر إرسال الرسالة');
    } finally {
      setSending(false);
    }
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const url = await uploadToCloudinary(file);
      await handleSend('صورة إضافية للتأكد من تطابق القطعة 📷', url, null);
      toast.success('تم إرسال الصورة');
    } catch (err: any) {
      toast.error(err?.message || 'فشل رفع الصورة');
    } finally {
      setUploadingImg(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleShareLocation = () => {
    const fallbackCoords = WILAYA_COORDS[part.wilaya];
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          handleSend('موقعي للمعاينة أو الاستلام 📍', null, {
            wilaya: profile?.wilaya || part.wilaya,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
          toast.success('تمت مشاركة موقعك بنجاح');
        },
        () => {
          handleSend(`موقعي: ${profile?.wilaya || part.wilaya} 📍`, null, {
            wilaya: profile?.wilaya || part.wilaya,
            lat: fallbackCoords?.lat,
            lng: fallbackCoords?.lng,
          });
        },
        { timeout: 3500 }
      );
    } else {
      handleSend(`موقعي: ${profile?.wilaya || part.wilaya} 📍`, null, {
        wilaya: profile?.wilaya || part.wilaya,
        lat: fallbackCoords?.lat,
        lng: fallbackCoords?.lng,
      });
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div
        className="w-full sm:max-w-lg h-[88dvh] sm:h-[640px] bg-[#0b1118] border border-amber-500/35 sm:rounded-3xl rounded-t-3xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        {/* Header */}
        <div className="p-4 border-b border-white/10 bg-black/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {part.images?.[0] && (
              <img src={part.images[0]} alt={part.partName} className="w-11 h-11 rounded-xl object-cover border border-white/15 shrink-0" />
            )}
            <div className="min-w-0">
              <h3 className="text-sm font-black text-white truncate">{part.partName}</h3>
              <p className="text-xs text-amber-400 font-bold truncate">
                {part.sellerName} • {part.price.toLocaleString()} دج
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {part.sellerPhone && (
              <a
                href={`tel:${part.sellerPhone}`}
                className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500 hover:text-slate-950 transition-all"
                title="اتصال مباشر"
              >
                <Phone size={16} />
              </a>
            )}
            <button onClick={onClose} className="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-white/70">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 no-scrollbar">
          {messages.length === 0 ? (
            <div className="text-center py-10 space-y-3">
              <p className="text-xs text-white/50">ابدأ محادثة مباشرة مع البائع حول هذه القطعة.</p>
              <div className="flex flex-wrap justify-center gap-2">
                {[
                  'السلام عليكم، هل القطعة مازالت متوفرة؟',
                  'هل تركب على سيارتي بدون تعديل؟',
                  'ممكن صور إضافية للقطعة ورقم OEM؟',
                  'ممكن مشاركة موقع المحل الدقيق؟',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSend(q)}
                    className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-amber-500/20 border border-white/10 text-[11px] font-bold text-white/80"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => {
              const isMine = m.senderId === user?.uid;
              return (
                <div key={m.id} className={cn('flex flex-col max-w-[82%] space-y-1', isMine ? 'mr-auto items-end' : 'ml-auto items-start')}>
                  <div
                    className={cn(
                      'rounded-2xl p-3 text-xs sm:text-sm space-y-2',
                      isMine ? 'bg-amber-500 text-slate-950 font-bold rounded-tl-none' : 'bg-white/10 text-white border border-white/10 rounded-tr-none'
                    )}
                  >
                    {m.imageUrl && (
                      <a href={m.imageUrl} target="_blank" rel="noopener noreferrer" className="block rounded-xl overflow-hidden max-w-[220px]">
                        <img src={m.imageUrl} alt="مرفق" className="w-full h-auto object-cover" />
                      </a>
                    )}
                    <p className="leading-relaxed">{m.text}</p>
                    {m.locationData && (
                      <a
                        href={`https://www.google.com/maps?q=${m.locationData.lat || ''},${m.locationData.lng || ''}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                          'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-black',
                          isMine ? 'bg-black/20 text-slate-950' : 'bg-emerald-500/20 text-emerald-300'
                        )}
                      >
                        <Navigation size={12} />
                        <span>فتح الموقع ({m.locationData.wilaya})</span>
                        <ExternalLink size={11} />
                      </a>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {/* Input Bar */}
        <div className="p-3 border-t border-white/10 bg-black/50 space-y-2">
          <div className="flex items-center gap-2">
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImagePick} className="hidden" />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingImg}
              className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-cyan-300"
              title="إرسال صورة إضافية"
            >
              {uploadingImg ? <Loader2 size={18} className="animate-spin" /> : <ImageIcon size={18} />}
            </button>
            <button
              type="button"
              onClick={handleShareLocation}
              className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-emerald-300"
              title="مشاركة الموقع"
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
                  handleSend();
                }
              }}
              placeholder="اكتب رسالتك للبائع..."
              className="flex-1 bg-white/5 border border-white/15 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
            />
            <button
              type="button"
              onClick={() => handleSend()}
              disabled={sending || !text.trim()}
              className="p-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black disabled:opacity-40"
            >
              {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
