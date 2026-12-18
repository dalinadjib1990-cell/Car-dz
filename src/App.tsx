import React, { useEffect, Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { BackgroundSlider } from './components/BackgroundSlider';
import Header from './components/Header';
import MobileNav from './components/MobileNav';
import AgreementModal from './components/AgreementModal';
import Home from './pages/Home';
const Search = lazy(() => import('./pages/Search'));
const PostAd = lazy(() => import('./pages/PostAd'));
const Login = lazy(() => import('./pages/Login'));
const AdDetails = lazy(() => import('./pages/AdDetails'));
const Profile = lazy(() => import('./pages/Profile'));
const Messages = lazy(() => import('./pages/Messages'));
const Admin = lazy(() => import('./pages/Admin'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const AiMechanicPage = lazy(() => import('./modules/ai-mechanic/AiMechanicPage'));
const SparePartsMarket = lazy(() => import('./pages/parts/SparePartsMarket'));
const PostSparePart = lazy(() => import('./pages/parts/PostSparePart'));
const SparePartDetails = lazy(() => import('./pages/parts/SparePartDetails'));
const SellerShopSetup = lazy(() => import('./pages/parts/SellerShopSetup'));
const PartRequestsPage = lazy(() => import('./pages/parts/PartRequestsPage'));
const PartMessagesPage = lazy(() => import('./pages/parts/PartMessagesPage'));
import FloatingChatBubble from './components/FloatingChatBubble';
import { useAuth } from './hooks/useAuth';
import { AuthProvider } from './context/AuthContext';
import { LoadingScreen } from './components/LoadingScreen';
import { SecurityMonitor } from './components/SecurityMonitor';
import { securityService, SecurityEvent } from './services/securityService';
import { ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from './lib/firebase';
import { subscribePartMessages } from './services/partsService';
import { notifyIncomingMessage } from './services/notificationService';

function GlobalMessageNotifier() {
  const { user } = useAuth();
  const carsInitRef = React.useRef(false);
  const partsInitRef = React.useRef(false);
  const seenPartMsgIdsRef = React.useRef<Set<string>>(new Set());
  const prevChatStateRef = React.useRef<Record<string, string>>({});

  // 1. Car Market incoming message alerts (distinct Car sound + background notification)
  React.useEffect(() => {
    carsInitRef.current = false;
    prevChatStateRef.current = {};
    if (!user?.uid) return;

    const q = query(collection(db, 'chats'), where('participants', 'array-contains', user.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!carsInitRef.current) {
          snap.docs.forEach((d) => {
            const data = d.data();
            prevChatStateRef.current[d.id] = `${data.lastMessage || ''}_${data.lastSenderId || ''}_${data.unreadCount?.[user.uid] || 0}`;
          });
          carsInitRef.current = true;
          return;
        }

        snap.docChanges().forEach((change) => {
          if (change.type === 'added' || change.type === 'modified') {
            const data = change.doc.data();
            const sig = `${data.lastMessage || ''}_${data.lastSenderId || ''}_${data.unreadCount?.[user.uid] || 0}`;
            const prevSig = prevChatStateRef.current[change.doc.id];
            prevChatStateRef.current[change.doc.id] = sig;

            if (
              prevSig !== sig &&
              data.lastMessage &&
              data.lastSenderId &&
              data.lastSenderId !== user.uid &&
              (data.unreadCount?.[user.uid] || 0) > 0
            ) {
              const title = `رسالة جديدة في سوق السيارات — ${data.adTitle || 'Market Auto DZ'}`;
              const body = String(data.lastMessage);
              notifyIncomingMessage({
                market: 'cars',
                title,
                body,
                url: `/messages?chatId=${change.doc.id}`,
                tag: `cars-${change.doc.id}`,
              });
              if (document.visibilityState === 'visible') {
                toast.info(title, { description: body });
              }
            }
          }
        });
      },
      () => {}
    );

    return () => unsub();
  }, [user?.uid]);

  // 2. Spare Parts Sub-Market incoming message alerts (distinct Parts sound + background notification)
  React.useEffect(() => {
    partsInitRef.current = false;
    seenPartMsgIdsRef.current = new Set();
    if (!user?.uid) return;

    const unsub = subscribePartMessages(user.uid, (msgs) => {
      if (!partsInitRef.current) {
        msgs.forEach((m) => seenPartMsgIdsRef.current.add(m.id));
        partsInitRef.current = true;
        return;
      }

      const newlyArrived = msgs.filter(
        (m) =>
          !seenPartMsgIdsRef.current.has(m.id) &&
          m.senderId !== user.uid &&
          !(m.readBy || []).includes(user.uid)
      );

      msgs.forEach((m) => seenPartMsgIdsRef.current.add(m.id));

      if (newlyArrived.length > 0) {
        const latest = newlyArrived[newlyArrived.length - 1];
        const title = `رسالة قطع غيار من ${latest.senderName || 'بائع'}`;
        const body = `${latest.partTitle}: ${latest.text || 'مرفق جديد'}`;
        notifyIncomingMessage({
          market: 'parts',
          title,
          body,
          url: '/parts/messages',
          tag: `parts-${latest.threadId}`,
        });
        if (document.visibilityState === 'visible') {
          toast.info(title, { description: body });
        }
      }
    });

    return () => unsub();
  }, [user?.uid]);

  return null;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

function AppContent() {
  const isWidget = new URLSearchParams(window.location.search).get('widget') === 'true';
  const { loading, isAdmin, user } = useAuth();

  // Master Admin Real-time Security Alerts
  React.useEffect(() => {
    if (user?.email === "dalinadjib1990@gmail.com") {
      const unsubscribe = securityService.subscribeToAlerts((events) => {
        const latestEvent = events[0];
        if (latestEvent && latestEvent.timestamp) {
           // Only show toast if event is very recent (last 30 seconds)
           const eventTime = latestEvent.timestamp.toDate().getTime();
           const now = Date.now();
           if (now - eventTime < 30000) {
              toast.error(`تنبيه أمني عاجل: ${latestEvent.description}`, {
                description: `المستخدم: ${latestEvent.userEmail} | المسار: ${latestEvent.path}`,
                duration: 10000,
                icon: <ShieldAlert size={20} className="text-brand-red animate-pulse" />
              });
           }
        }
      });
      return () => unsubscribe();
    }
  }, [user]);

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <Router>
      <ScrollToTop />
      <GlobalMessageNotifier />
      <div className="no-print"><BackgroundSlider /></div>
      <div className="min-h-screen flex flex-col w-full text-white bg-transparent" dir="rtl">
        <SecurityMonitor />
        <AgreementModal />
        {!isWidget && <Header />}
        <main className={`flex-1 ${isWidget ? 'pb-0' : 'pb-20 md:pb-0'} w-full`}>
          <Suspense fallback={<LoadingScreen />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/search" element={<Search />} />
              <Route path="/post" element={<PostAd />} />
              <Route path="/login" element={<Login />} />
              <Route path="/ad/:id" element={<AdDetails />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/messages" element={<Messages />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="/privacy-policy" element={<PrivacyPolicy />} />
              <Route path="/ai-mechanic" element={<AiMechanicPage />} />
              <Route path="/parts" element={<SparePartsMarket />} />
              <Route path="/parts/post" element={<PostSparePart />} />
              <Route path="/parts/seller" element={<SellerShopSetup />} />
              <Route path="/parts/shops" element={<SellerShopSetup />} />
              <Route path="/parts/requests" element={<PartRequestsPage />} />
              <Route path="/parts/messages" element={<PartMessagesPage />} />
              <Route path="/parts/:id" element={<SparePartDetails />} />
            </Routes>
          </Suspense>
        </main>
        {!isWidget && <div className="no-print"><FloatingChatBubble /></div>}
        {!isWidget && <div className="no-print"><MobileNav /></div>}
        {!isWidget && (
<footer className="no-print bg-black/40 backdrop-blur-md border-t border-white/10 py-12 hidden md:block">
          <div className="max-w-7xl mx-auto px-4 grid grid-cols-1 md:grid-cols-4 gap-12">
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-brand-green rounded-lg flex items-center justify-center">
                  <span className="text-white font-bold">M</span>
                </div>
                <span className="text-lg font-black tracking-tighter">
                  MARKET<span className="text-brand-green">AUTO</span><span className="text-brand-red">DZ</span>
                </span>
              </div>
              <p className="text-sm text-white/40 leading-relaxed">
                المنصة الجزائرية الأولى لبيع وشراء السيارات باحترافية وسهولة. نحن نربط البائعين والمشترين في كل أنحاء الوطن.
              </p>
            </div>
            
            <div>
              <h4 className="font-bold mb-6">روابط سريعة</h4>
              <ul className="space-y-3 text-sm text-white/40">
                {isAdmin && (
                  <li><Link to="/admin" className="text-brand-green font-black">لوحة المسؤول (Admin)</Link></li>
                )}
                <li><Link to="/" className="hover:text-brand-green transition-colors">سوق السيارات</Link></li>
                <li><Link to="/parts" className="text-amber-400 font-bold hover:text-amber-300 transition-colors">سوق قطع الغيار MARKET AUTO DZ</Link></li>
                <li><Link to="/ai-mechanic" className="hover:text-cyan-400 transition-colors">AI Mechanic DZ (تشخيص OBD2)</Link></li>
                <li><a href="#" className="hover:text-brand-green transition-colors">شروط الاستخدام</a></li>
                <li><Link to="/privacy-policy" className="hover:text-brand-green transition-colors">سياسة الخصوصية</Link></li>
                <li><a href="#" className="hover:text-brand-green transition-colors">اتصل بنا</a></li>
              </ul>
            </div>

            <div>
              <h4 className="font-bold mb-6">الماركات الشهيرة</h4>
              <ul className="space-y-3 text-sm text-white/40">
                <li><a href="#" className="hover:text-brand-green transition-colors">Renault</a></li>
                <li><a href="#" className="hover:text-brand-green transition-colors">Hyundai</a></li>
                <li><a href="#" className="hover:text-brand-green transition-colors">Volkswagen</a></li>
                <li><a href="#" className="hover:text-brand-green transition-colors">Dacia</a></li>
              </ul>
            </div>

            <div>
              <h4 className="font-bold mb-6">تابعنا</h4>
              <div className="flex gap-4">
                <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center hover:bg-brand-green transition-colors cursor-pointer">
                  <span className="text-xs font-bold">FB</span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center hover:bg-brand-green transition-colors cursor-pointer">
                  <span className="text-xs font-bold">IG</span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center hover:bg-brand-green transition-colors cursor-pointer">
                  <span className="text-xs font-bold">YT</span>
                </div>
              </div>
            </div>
          </div>
          <div className="max-w-7xl mx-auto px-4 mt-12 pt-8 border-t border-white/5 text-center text-xs text-white/20">
            © 2026 Market Auto DZ. جميع الحقوق محفوظة. v1.0.5 | صنع بكل فخر في الجزائر 🇩🇿
          </div>
        </footer>
        )}
        <Toaster position="top-center" richColors />
      </div>
    </Router>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
