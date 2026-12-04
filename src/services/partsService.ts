import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  getDocs,
  query,
  orderBy,
  limit,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  SparePart,
  PartCategory,
  VehicleCompatibility,
  PartMessage,
  PartMessageLocation,
  SellerProfile,
  PartRequest,
  PartReview,
} from '../types/parts';
import {
  PART_CATEGORIES,
  INITIAL_VEHICLE_COMPATIBILITY,
  WILAYA_COORDS,
} from '../constants/partsData';

const KEYS = {
  PARTS: 'market_auto_dz_spare_parts',
  CATEGORIES: 'market_auto_dz_part_categories',
  COMPATIBILITY: 'market_auto_dz_vehicle_compatibility',
  MESSAGES: 'market_auto_dz_part_messages',
  SELLERS: 'market_auto_dz_seller_profiles',
  REQUESTS: 'market_auto_dz_part_requests',
  REVIEWS: 'market_auto_dz_part_reviews',
  FAVORITES: 'market_auto_dz_part_favorites',
  REPORTS: 'market_auto_dz_part_reports',
};

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, val: T, eventName?: string) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
    if (eventName) window.dispatchEvent(new Event(eventName));
  } catch (e) {
    console.warn('Local storage write error:', e);
  }
}

export function getTimeMs(val: any): number {
  if (!val) return 0;
  if (typeof val === 'object' && val.seconds) return val.seconds * 1000;
  const t = new Date(val).getTime();
  return isNaN(t) ? 0 : t;
}

function mergeById<T extends { id: string; createdAt?: any }>(fsList: T[], localList: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of localList) {
    if (item && item.id) map.set(item.id, item);
  }
  for (const item of fsList) {
    if (item && item.id) map.set(item.id, item);
  }
  return Array.from(map.values()).sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
}

// =========================================================================
// STRICT ANTI-FULL-CAR VALIDATOR
// =========================================================================
export function validateSparePartNotFullCar(input: {
  partName: string;
  description: string;
  categoryId: string;
  brand: string;
  model: string;
}): { valid: boolean; reason?: string } {
  const combined = `${input.partName} ${input.description}`.toLowerCase();

  const forbiddenFullCarPhrases = [
    'سيارة كاملة',
    'سيارة للبيع',
    'طوموبيل للبيع',
    'طونوبيل للبيع',
    'كارت غريز',
    'كارت قريز',
    'carte grise',
    'voiture complète',
    'voiture complete',
    'véhicule complet',
    'vehicule complet',
    'voiture a vendre',
    'voiture à vendre',
    'سيارة نظيفة للبيع',
    'سيارة ماشية',
    'كلشي خالص وبطاقة رمادية',
    'بطاقة رمادية صافية',
    'full car for sale',
    'whole car',
  ];

  for (const phrase of forbiddenFullCarPhrases) {
    if (combined.includes(phrase)) {
      return {
        valid: false,
        reason:
          'ممنوع نشر السيارات الكاملة في سوق قطع الغيار! يرجى استخدام قسم "سوق السيارات" لنشر إعلانات السيارات الكاملة.',
      };
    }
  }

  // Also ensure part name isn't just "Renault Clio 4 2018" without specifying a part
  const strippedName = input.partName.trim().toLowerCase();
  const brandL = input.brand.trim().toLowerCase();
  const modelL = input.model.trim().toLowerCase();
  if (
    strippedName.length < 3 ||
    (brandL && modelL && (strippedName === `${brandL} ${modelL}` || strippedName === modelL))
  ) {
    return {
      valid: false,
      reason: 'يرجى تحديد اسم قطعة الغيار بدقة (مثل: محرك، علبة سرعة، مصباح أمامي، بلاكات فرامل...) وليس اسم السيارة فقط.',
    };
  }

  if (!PART_CATEGORIES.some((c) => c.id === input.categoryId)) {
    return {
      valid: false,
      reason: 'يرجى اختيار تصنيف صالح من تصنيفات قطع الغيار.',
    };
  }

  return { valid: true };
}

// =========================================================================
// 1. SPARE PARTS (spare_parts)
// =========================================================================
export function getStoredSpareParts(): SparePart[] {
  return readLocal<SparePart[]>(KEYS.PARTS, []);
}

export function subscribeSpareParts(onChange: (parts: SparePart[]) => void): () => void {
  const emitMerged = (fsParts: SparePart[]) => {
    const merged = mergeById(fsParts, getStoredSpareParts());
    onChange(merged);
  };

  emitMerged([]);

  const unsubFs = onSnapshot(
    collection(db, 'spare_parts'),
    (snap) => {
      const fsParts = snap.docs.map((d) => ({ id: d.id, ...d.data() } as SparePart));
      emitMerged(fsParts);
    },
    (err) => {
      console.warn('Firestore spare_parts listener notice:', err);
      emitMerged([]);
    }
  );

  const handleLocal = () => emitMerged([]);
  window.addEventListener('spare_parts_updated', handleLocal);
  window.addEventListener('storage', handleLocal);

  return () => {
    unsubFs();
    window.removeEventListener('spare_parts_updated', handleLocal);
    window.removeEventListener('storage', handleLocal);
  };
}

export async function publishSparePart(partData: Omit<SparePart, 'id' | 'createdAt' | 'views' | 'status'>): Promise<SparePart> {
  const docRef = doc(collection(db, 'spare_parts'));
  const coords = WILAYA_COORDS[partData.wilaya];
  const fullPart: SparePart = {
    ...partData,
    id: docRef.id,
    latitude: partData.latitude ?? coords?.lat,
    longitude: partData.longitude ?? coords?.lng,
    status: 'active',
    views: 0,
    reportsCount: 0,
    createdAt: new Date().toISOString(),
  };

  const local = getStoredSpareParts();
  writeLocal(KEYS.PARTS, [fullPart, ...local.filter((p) => p.id !== fullPart.id)], 'spare_parts_updated');

  setDoc(docRef, fullPart).catch((err) => console.warn('Firestore publishSparePart notice:', err));
  return fullPart;
}

export async function updateSparePartStatus(partId: string, status: 'active' | 'sold') {
  const local = getStoredSpareParts().map((p) => (p.id === partId ? { ...p, status, updatedAt: new Date().toISOString() } : p));
  writeLocal(KEYS.PARTS, local, 'spare_parts_updated');
  updateDoc(doc(db, 'spare_parts', partId), { status, updatedAt: new Date().toISOString() }).catch(() => {});
}

export async function deleteSparePart(partId: string) {
  const local = getStoredSpareParts().filter((p) => p.id !== partId);
  writeLocal(KEYS.PARTS, local, 'spare_parts_updated');
  deleteDoc(doc(db, 'spare_parts', partId)).catch(() => {});
}

export async function incrementSparePartViews(partId: string, currentViews = 0) {
  const nextViews = currentViews + 1;
  const local = getStoredSpareParts().map((p) => (p.id === partId ? { ...p, views: nextViews } : p));
  writeLocal(KEYS.PARTS, local, 'spare_parts_updated');
  updateDoc(doc(db, 'spare_parts', partId), { views: nextViews }).catch(() => {});
}

export async function reportSparePart(partId: string, reporterUid: string, reason: string) {
  const parts = getStoredSpareParts();
  const target = parts.find((p) => p.id === partId);
  const nextCount = (target?.reportsCount || 0) + 1;
  const nextReporters = Array.from(new Set([...(target?.reportedBy || []), reporterUid]));

  const updatedParts = parts.map((p) =>
    p.id === partId ? { ...p, reportsCount: nextCount, reportedBy: nextReporters } : p
  );
  writeLocal(KEYS.PARTS, updatedParts, 'spare_parts_updated');

  const reports = readLocal<any[]>(KEYS.REPORTS, []);
  reports.unshift({
    id: `rep_${Date.now()}`,
    partId,
    reporterUid,
    reason,
    createdAt: new Date().toISOString(),
  });
  writeLocal(KEYS.REPORTS, reports);

  updateDoc(doc(db, 'spare_parts', partId), {
    reportsCount: nextCount,
    reportedBy: nextReporters,
  }).catch(() => {});

  setDoc(doc(collection(db, 'security_events')), {
    userId: reporterUid || 'anonymous',
    userEmail: 'part-report',
    type: 'suspicious_activity',
    description: `بلاغ إعلان قطعة غيار وهمي (${partId}): ${reason}`,
    path: `/parts/${partId}`,
    timestamp: new Date().toISOString(),
  }).catch(() => {});
}

// =========================================================================
// 2. PART CATEGORIES (part_categories) & VEHICLE COMPATIBILITY (vehicle_compatibility)
// =========================================================================
export async function syncPartCategoriesToFirestore(): Promise<PartCategory[]> {
  writeLocal(KEYS.CATEGORIES, PART_CATEGORIES);
  try {
    const snap = await getDocs(collection(db, 'part_categories'));
    if (snap.empty) {
      for (const cat of PART_CATEGORIES) {
        setDoc(doc(db, 'part_categories', cat.id), cat).catch(() => {});
      }
    }
  } catch {}
  return PART_CATEGORIES;
}

export function getCompatibilityRecords(): VehicleCompatibility[] {
  const stored = readLocal<VehicleCompatibility[]>(KEYS.COMPATIBILITY, []);
  const map = new Map<string, VehicleCompatibility>();
  for (const rec of INITIAL_VEHICLE_COMPATIBILITY) map.set(rec.id, rec);
  for (const rec of stored) map.set(rec.id, rec);
  return Array.from(map.values());
}

export function subscribeVehicleCompatibility(onChange: (items: VehicleCompatibility[]) => void): () => void {
  onChange(getCompatibilityRecords());

  // Seed initial reference compatibility records in Firestore if empty
  getDocs(query(collection(db, 'vehicle_compatibility'), limit(5)))
    .then((snap) => {
      if (snap.empty) {
        INITIAL_VEHICLE_COMPATIBILITY.forEach((rec) => {
          setDoc(doc(db, 'vehicle_compatibility', rec.id), rec).catch(() => {});
        });
      }
    })
    .catch(() => {});

  const unsub = onSnapshot(
    collection(db, 'vehicle_compatibility'),
    (snap) => {
      const fsItems = snap.docs.map((d) => ({ id: d.id, ...d.data() } as VehicleCompatibility));
      const map = new Map<string, VehicleCompatibility>();
      INITIAL_VEHICLE_COMPATIBILITY.forEach((r) => map.set(r.id, r));
      getCompatibilityRecords().forEach((r) => map.set(r.id, r));
      fsItems.forEach((r) => map.set(r.id, r));
      onChange(Array.from(map.values()));
    },
    () => onChange(getCompatibilityRecords())
  );

  return unsub;
}

export async function addVehicleCompatibilityRecord(rec: Omit<VehicleCompatibility, 'id' | 'createdAt'>) {
  const docRef = doc(collection(db, 'vehicle_compatibility'));
  const payload: VehicleCompatibility = {
    ...rec,
    id: docRef.id,
    createdAt: new Date().toISOString(),
  };
  const current = getCompatibilityRecords();
  writeLocal(KEYS.COMPATIBILITY, [payload, ...current]);
  setDoc(docRef, payload).catch(() => {});
  return payload;
}

// =========================================================================
// 3. SELLER PROFILES (seller_profiles)
// =========================================================================
export function getStoredSellerProfiles(): SellerProfile[] {
  return readLocal<SellerProfile[]>(KEYS.SELLERS, []);
}

export function subscribeSellerProfiles(onChange: (sellers: SellerProfile[]) => void): () => void {
  const emit = (fsList: SellerProfile[]) => {
    onChange(mergeById(fsList, getStoredSellerProfiles()));
  };
  emit([]);

  const unsub = onSnapshot(
    collection(db, 'seller_profiles'),
    (snap) => {
      emit(snap.docs.map((d) => ({ id: d.id, ...d.data() } as SellerProfile)));
    },
    () => emit([])
  );

  const onLocal = () => emit([]);
  window.addEventListener('seller_profiles_updated', onLocal);
  return () => {
    unsub();
    window.removeEventListener('seller_profiles_updated', onLocal);
  };
}

export async function upsertSellerProfile(
  uid: string,
  profileData: Omit<SellerProfile, 'id' | 'uid' | 'createdAt' | 'ratingAvg' | 'reviewsCount' | 'isVerified'> & {
    isVerified?: boolean;
  }
): Promise<SellerProfile> {
  const existing = getStoredSellerProfiles().find((s) => s.uid === uid || s.id === uid);
  const coords = WILAYA_COORDS[profileData.wilaya];
  const fullProfile: SellerProfile = {
    id: uid,
    uid,
    displayName: profileData.displayName,
    shopName: profileData.shopName || '',
    accountType: profileData.accountType,
    isBusiness: profileData.isBusiness,
    isVerified: profileData.isVerified ?? existing?.isVerified ?? false,
    verificationBadge: existing?.verificationBadge || '',
    phone: profileData.phone,
    whatsapp: profileData.whatsapp || profileData.phone,
    email: profileData.email || '',
    wilaya: profileData.wilaya,
    commune: profileData.commune || '',
    address: profileData.address || '',
    latitude: profileData.latitude ?? existing?.latitude ?? coords?.lat,
    longitude: profileData.longitude ?? existing?.longitude ?? coords?.lng,
    specialties: profileData.specialties || existing?.specialties || [],
    ratingAvg: existing?.ratingAvg ?? 0,
    reviewsCount: existing?.reviewsCount ?? 0,
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const others = getStoredSellerProfiles().filter((s) => s.uid !== uid && s.id !== uid);
  writeLocal(KEYS.SELLERS, [fullProfile, ...others], 'seller_profiles_updated');
  setDoc(doc(db, 'seller_profiles', uid), fullProfile, { merge: true }).catch(() => {});

  // Keep seller's spare_parts ads synced with business/verified badge
  const updatedParts = getStoredSpareParts().map((p) =>
    p.userId === uid
      ? {
          ...p,
          sellerType: fullProfile.accountType,
          isBusinessSeller: fullProfile.isBusiness,
          isVerifiedSeller: fullProfile.isVerified,
          sellerName: fullProfile.shopName || fullProfile.displayName,
          sellerPhone: fullProfile.phone,
        }
      : p
  );
  writeLocal(KEYS.PARTS, updatedParts, 'spare_parts_updated');

  return fullProfile;
}

export async function toggleSellerVerification(sellerUid: string, isVerified: boolean) {
  const sellers = getStoredSellerProfiles().map((s) =>
    s.uid === sellerUid || s.id === sellerUid ? { ...s, isVerified, updatedAt: new Date().toISOString() } : s
  );
  writeLocal(KEYS.SELLERS, sellers, 'seller_profiles_updated');
  updateDoc(doc(db, 'seller_profiles', sellerUid), { isVerified, updatedAt: new Date().toISOString() }).catch(() => {});

  const parts = getStoredSpareParts().map((p) => (p.userId === sellerUid ? { ...p, isVerifiedSeller: isVerified } : p));
  writeLocal(KEYS.PARTS, parts, 'spare_parts_updated');
}

// =========================================================================
// 4. DIRECT PART MESSAGES (part_messages)
// =========================================================================
export function getStoredPartMessages(): PartMessage[] {
  return readLocal<PartMessage[]>(KEYS.MESSAGES, []);
}

export function subscribePartMessages(userId: string | undefined, onChange: (msgs: PartMessage[]) => void): () => void {
  const filterAndEmit = (fsMsgs: PartMessage[]) => {
    const merged = mergeById(fsMsgs, getStoredPartMessages());
    if (!userId) {
      onChange([]);
      return;
    }
    const mine = merged
      .filter((m) => m.participants?.includes(userId) || m.buyerId === userId || m.sellerId === userId || m.senderId === userId)
      .sort((a, b) => getTimeMs(a.createdAt) - getTimeMs(b.createdAt));
    onChange(mine);
  };

  filterAndEmit([]);

  const unsub = onSnapshot(
    collection(db, 'part_messages'),
    (snap) => {
      filterAndEmit(snap.docs.map((d) => ({ id: d.id, ...d.data() } as PartMessage)));
    },
    () => filterAndEmit([])
  );

  const onLocal = () => filterAndEmit([]);
  window.addEventListener('part_messages_updated', onLocal);
  window.addEventListener('storage', onLocal);

  return () => {
    unsub();
    window.removeEventListener('part_messages_updated', onLocal);
    window.removeEventListener('storage', onLocal);
  };
}

export async function sendPartMessage(params: {
  threadId: string;
  partId: string;
  partTitle: string;
  partPrice?: number;
  partImage?: string;
  buyerId: string;
  sellerId: string;
  buyerName?: string;
  sellerName?: string;
  sellerPhone?: string;
  senderId: string;
  senderName: string;
  text: string;
  imageUrl?: string | null;
  locationData?: PartMessageLocation | null;
}): Promise<PartMessage> {
  const docRef = doc(collection(db, 'part_messages'));
  const msg: PartMessage = {
    id: docRef.id,
    threadId: params.threadId,
    partId: params.partId,
    partTitle: params.partTitle,
    partPrice: params.partPrice,
    partImage: params.partImage,
    participants: Array.from(new Set([params.buyerId, params.sellerId])),
    buyerId: params.buyerId,
    sellerId: params.sellerId,
    buyerName: params.buyerName || '',
    sellerName: params.sellerName || '',
    sellerPhone: params.sellerPhone || '',
    senderId: params.senderId,
    senderName: params.senderName,
    text: params.text,
    imageUrl: params.imageUrl || null,
    locationData: params.locationData || null,
    readBy: [params.senderId],
    createdAt: new Date().toISOString(),
  };

  const all = getStoredPartMessages();
  writeLocal(KEYS.MESSAGES, [...all, msg], 'part_messages_updated');
  setDoc(docRef, msg).catch(() => {});
  return msg;
}

export async function markPartThreadAsRead(threadId: string, uid: string) {
  const all = getStoredPartMessages();
  let changed = false;
  const updated = all.map((m) => {
    if (m.threadId === threadId && !(m.readBy || []).includes(uid)) {
      changed = true;
      const nextRead = [...(m.readBy || []), uid];
      updateDoc(doc(db, 'part_messages', m.id), { readBy: nextRead }).catch(() => {});
      return { ...m, readBy: nextRead };
    }
    return m;
  });
  if (changed) {
    writeLocal(KEYS.MESSAGES, updated, 'part_messages_updated');
  }
}

// =========================================================================
// 5. MISSING PART REQUESTS (part_requests)
// =========================================================================
export function getStoredPartRequests(): PartRequest[] {
  return readLocal<PartRequest[]>(KEYS.REQUESTS, []);
}

export function subscribePartRequests(onChange: (reqs: PartRequest[]) => void): () => void {
  const emit = (fsList: PartRequest[]) => {
    onChange(mergeById(fsList, getStoredPartRequests()));
  };
  emit([]);

  const unsub = onSnapshot(
    collection(db, 'part_requests'),
    (snap) => {
      emit(snap.docs.map((d) => ({ id: d.id, ...d.data() } as PartRequest)));
    },
    () => emit([])
  );

  const onLocal = () => emit([]);
  window.addEventListener('part_requests_updated', onLocal);
  return () => {
    unsub();
    window.removeEventListener('part_requests_updated', onLocal);
  };
}

export async function createPartRequest(reqData: Omit<PartRequest, 'id' | 'createdAt' | 'status' | 'offersCount'>): Promise<PartRequest> {
  const docRef = doc(collection(db, 'part_requests'));
  const item: PartRequest = {
    ...reqData,
    id: docRef.id,
    status: 'open',
    offersCount: 0,
    createdAt: new Date().toISOString(),
  };
  const current = getStoredPartRequests();
  writeLocal(KEYS.REQUESTS, [item, ...current], 'part_requests_updated');
  setDoc(docRef, item).catch(() => {});
  return item;
}

export async function togglePartRequestFulfilled(requestId: string, status: 'open' | 'fulfilled') {
  const current = getStoredPartRequests().map((r) => (r.id === requestId ? { ...r, status } : r));
  writeLocal(KEYS.REQUESTS, current, 'part_requests_updated');
  updateDoc(doc(db, 'part_requests', requestId), { status }).catch(() => {});
}

// =========================================================================
// 6. SELLER REVIEWS (part_reviews)
// =========================================================================
export function getStoredPartReviews(): PartReview[] {
  return readLocal<PartReview[]>(KEYS.REVIEWS, []);
}

export function subscribeSellerReviews(sellerId: string, onChange: (reviews: PartReview[]) => void): () => void {
  const emit = (fsList: PartReview[]) => {
    const merged = mergeById(fsList, getStoredPartReviews()).filter((r) => r.sellerId === sellerId);
    onChange(merged);
  };
  emit([]);

  const unsub = onSnapshot(
    collection(db, 'part_reviews'),
    (snap) => {
      emit(snap.docs.map((d) => ({ id: d.id, ...d.data() } as PartReview)));
    },
    () => emit([])
  );

  const onLocal = () => emit([]);
  window.addEventListener('part_reviews_updated', onLocal);
  return () => {
    unsub();
    window.removeEventListener('part_reviews_updated', onLocal);
  };
}

export async function submitPartReview(reviewData: Omit<PartReview, 'id' | 'createdAt'>): Promise<PartReview> {
  const docRef = doc(collection(db, 'part_reviews'));
  const review: PartReview = {
    ...reviewData,
    id: docRef.id,
    createdAt: new Date().toISOString(),
  };

  const allReviews = [review, ...getStoredPartReviews()];
  writeLocal(KEYS.REVIEWS, allReviews, 'part_reviews_updated');
  setDoc(docRef, review).catch(() => {});

  // Update seller profile rating average
  const sellerReviews = allReviews.filter((r) => r.sellerId === reviewData.sellerId);
  const avg = Number((sellerReviews.reduce((acc, r) => acc + r.rating, 0) / sellerReviews.length).toFixed(1));
  const sellers = getStoredSellerProfiles().map((s) =>
    s.uid === reviewData.sellerId || s.id === reviewData.sellerId
      ? { ...s, ratingAvg: avg, reviewsCount: sellerReviews.length }
      : s
  );
  writeLocal(KEYS.SELLERS, sellers, 'seller_profiles_updated');
  updateDoc(doc(db, 'seller_profiles', reviewData.sellerId), {
    ratingAvg: avg,
    reviewsCount: sellerReviews.length,
  }).catch(() => {});

  return review;
}

// =========================================================================
// 7. FAVORITES
// =========================================================================
export function getFavoritePartIds(uid?: string): string[] {
  const all = readLocal<Record<string, string[]>>(KEYS.FAVORITES, {});
  return all[uid || 'guest'] || [];
}

export function toggleFavoritePart(partId: string, uid?: string): string[] {
  const key = uid || 'guest';
  const all = readLocal<Record<string, string[]>>(KEYS.FAVORITES, {});
  const current = all[key] || [];
  const next = current.includes(partId) ? current.filter((id) => id !== partId) : [partId, ...current];
  all[key] = next;
  writeLocal(KEYS.FAVORITES, all, 'part_favorites_updated');
  return next;
}
