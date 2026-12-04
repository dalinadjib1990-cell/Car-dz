import { SparePart, PartSearchFilters, PartCondition, PartOriginType } from '../types/parts';
import { WILAYAS, BRANDS, MODELS } from '../constants/data';
import { PART_CATEGORIES, PART_ENGINE_TYPES, calculateWilayaDistanceKm } from '../constants/partsData';

export interface ParsedPartQuery {
  filters: Partial<PartSearchFilters>;
  partKeywords: string;
  nearWilaya?: string;
  summary: string;
}

const CATEGORY_KEYWORDS: { categoryId: string; terms: string[] }[] = [
  { categoryId: 'engines', terms: ['محرك', 'موتور', 'moteur', 'engine', 'كيلاس', 'culasse', 'توربو', 'turbo', 'انجكتور', 'injecteur', 'بومبة', 'pompe', 'بلوك', 'bloc'] },
  { categoryId: 'gearbox_clutch', terms: ['بواط', 'boite', 'boîte', 'علبة سرعة', 'دبرياج', 'embrayage', 'فولون', 'volant', 'كاردون', 'cardan', 'dsg', 'فيتاس'] },
  { categoryId: 'brakes', terms: ['فرامل', 'فران', 'بلاكات', 'plaquette', 'ديسك', 'disque', 'frein', 'إتريي', 'etrier', 'abs'] },
  { categoryId: 'suspension_steering', terms: ['أمورتيسور', 'amortisseur', 'تريونغل', 'triangle', 'كرومايير', 'crémaillère', 'cremaillere', 'روتيل', 'rotule', 'سيسبونسيون', 'suspension', 'توجيه'] },
  { categoryId: 'electrical_sensors', terms: ['كهرباء', 'ميموار', 'calculateur', 'ecu', 'التيرناتور', 'alternateur', 'ديمارور', 'démarreur', 'demarreur', 'كابتور', 'capteur', 'حساس', 'بطارية', 'batterie', 'بوبين', 'bobine'] },
  { categoryId: 'cooling_ac', terms: ['رادياتور', 'radiateur', 'كليم', 'climatiseur', 'compresseur', 'تكييف', 'تبريد', 'بومبا أو', 'pompe à eau', 'فونتيلاتور', 'ventilateur', 'تيرموستات'] },
  { categoryId: 'body_doors_glass', terms: ['باب', 'أبواب', 'porte', 'بارشوك', 'pare-choc', 'parechoc', 'كابو', 'capot', 'لال', 'aile', 'زجاج', 'pare-brise', 'مراية', 'rétroviseur', 'هيكل', 'كاروسري'] },
  { categoryId: 'lighting', terms: ['فار', 'phare', 'مصباح', 'مصابيح', 'ستوب', 'feu', 'ليد', 'زينون', 'xenon', 'أنتي برويار', 'antibrouillard', 'إنارة', 'إضاءة'] },
  { categoryId: 'wheels_tires', terms: ['عجلة', 'عجلات', 'بنو', 'pneu', 'إطار', 'إطارات', 'جانت', 'jante', 'روة'] },
  { categoryId: 'filters_oils_belts', terms: ['فلتر', 'فلاتر', 'filtre', 'زيت', 'زيوت', 'huile', 'سير', 'سيور', 'courroie', 'شين', 'chaine', 'ديستريبيسيون', 'distribution'] },
  { categoryId: 'interior_accessories', terms: ['كرسي', 'كراسي', 'siège', 'siege', 'طابلو', 'tableau', 'كونتور', 'compteur', 'فولو', 'volant', 'إكسسوار', 'داخلي', 'صالون'] },
  { categoryId: 'small_misc', terms: ['بولون', 'كابل', 'cable', 'جوين', 'joint', 'قفل', 'serrure', 'متنوعة'] },
];

const BRAND_ALIASES: Record<string, string[]> = {
  Renault: ['رينو', 'رونو', 'renault', 'reno'],
  Peugeot: ['بيجو', 'بوجو', 'peugeot'],
  Volkswagen: ['فولكس', 'فولسفاغن', 'فولكسفاغن', 'vw', 'volkswagen', 'غولف', 'golf', 'بولو', 'polo'],
  Hyundai: ['هيونداي', 'هونداي', 'hyundai', 'اكسنت', 'أكسنت', 'accent'],
  Dacia: ['داسيا', 'dacia', 'ستيبواي', 'stepway', 'لوغان', 'logan', 'سانديرو', 'sandero'],
  Toyota: ['تويوتا', 'toyota', 'ياريس', 'yaris', 'كورولا', 'corolla', 'هايلكس', 'hilux'],
  Kia: ['كيا', 'kia', 'بيكانتو', 'picanto', 'ريو', 'rio'],
  Seat: ['سيات', 'seat', 'إيبيزا', 'ibiza', 'ليون', 'leon'],
  Fiat: ['فيات', 'fiat', 'دوبلو', 'doblo', 'تيبو', 'tipo'],
  Citroen: ['ستروين', 'سيتروين', 'citroen', 'citroën', 'برلينغو', 'berlingo'],
  Skoda: ['سكودا', 'skoda', 'أوكتافيا', 'octavia', 'فابيا', 'fabia'],
  Mercedes: ['مرسيدس', 'mercedes'],
  BMW: ['بي ام', 'بي إم', 'bmw'],
  Audi: ['أودي', 'audi'],
  Chery: ['شيري', 'chery'],
  Geely: ['جيلي', 'geely'],
};

const MODEL_ALIASES: Record<string, string[]> = {
  'Clio 4': ['كليو 4', 'كليو4', 'clio 4', 'clio4'],
  'Clio 3': ['كليو 3', 'كليو3', 'clio 3', 'clio3'],
  'Clio 2': ['كليو 2', 'كليو2', 'clio 2', 'كومبيس', 'campus'],
  'Symbol': ['سيمبول', 'سمبول', 'symbol'],
  'Megane': ['ميغان', 'megane'],
  'Kangoo': ['كانغو', 'kangoo'],
  'Golf 7': ['غولف 7', 'قوولف 7', 'golf 7', 'golf7'],
  'Golf 6': ['غولف 6', 'golf 6'],
  'Golf 5': ['غولف 5', 'golf 5'],
  'Golf 4': ['غولف 4', 'golf 4'],
  'Polo': ['بولو', 'polo'],
  'Passat': ['باسات', 'passat'],
  '208': ['208', 'بيجو 208'],
  '207': ['207', 'بيجو 207'],
  '206': ['206', 'بيجو 206'],
  '301': ['301'],
  '308': ['308'],
  'Partner': ['بارتنير', 'partner'],
  'Accent': ['اكسنت', 'أكسنت', 'accent'],
  'i10': ['i10'],
  'i20': ['i20'],
  'Stepway': ['ستيبواي', 'stepway'],
  'Sandero': ['سانديرو', 'sandero'],
  'Logan': ['لوغان', 'logan'],
  'Duster': ['داستر', 'duster'],
  'Ibiza': ['إيبيزا', 'ايبيزا', 'ibiza'],
  'Yaris': ['ياريس', 'yaris'],
  'Picanto': ['بيكانتو', 'picanto'],
  'Doblo': ['دوبلو', 'doblo'],
};

function normalizeAr(text: string): string {
  return text
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim();
}

export function parsePartQueryLocally(rawQuery: string): ParsedPartQuery {
  const q = rawQuery.trim();
  const qNorm = normalizeAr(q);
  const filters: Partial<PartSearchFilters> = {};
  const foundParts: string[] = [];

  // 1. Category detection
  for (const cat of CATEGORY_KEYWORDS) {
    for (const term of cat.terms) {
      if (qNorm.includes(normalizeAr(term))) {
        filters.categoryId = cat.categoryId;
        foundParts.push(term);
        break;
      }
    }
    if (filters.categoryId) break;
  }

  // 2. Brand detection
  for (const [brand, aliases] of Object.entries(BRAND_ALIASES)) {
    if (aliases.some((al) => qNorm.includes(normalizeAr(al)))) {
      filters.brand = brand === 'Mercedes' ? 'Mercedes-Benz' : brand;
      break;
    }
  }
  if (!filters.brand) {
    const exactB = BRANDS.find((b) => qNorm.includes(b.toLowerCase()));
    if (exactB) filters.brand = exactB;
  }

  // 3. Model detection
  for (const [model, aliases] of Object.entries(MODEL_ALIASES)) {
    if (aliases.some((al) => qNorm.includes(normalizeAr(al)))) {
      filters.model = model;
      break;
    }
  }
  if (!filters.model && filters.brand && MODELS[filters.brand]) {
    const m = MODELS[filters.brand].find((mod) => qNorm.includes(mod.toLowerCase()));
    if (m) filters.model = m;
  }

  // 4. Engine type detection (e.g. 1.5 dCi, 1.6 HDi, 2.0 TDI)
  for (const eng of PART_ENGINE_TYPES) {
    if (qNorm.includes(eng.toLowerCase())) {
      filters.engineType = eng;
      break;
    }
  }
  if (!filters.engineType) {
    const engMatch = q.match(/\b(1\.[0-9]|2\.[0-9])\s*(dci|hdi|tdi|tsi|tce|vti|mpi|crdi|essence|diesel)?\b/i);
    if (engMatch) {
      const cap = engMatch[1];
      const suffix = engMatch[2] ? ` ${engMatch[2]}` : '';
      const matchedPreset = PART_ENGINE_TYPES.find((e) => e.toLowerCase().includes(cap) && (!engMatch[2] || e.toLowerCase().includes(engMatch[2].toLowerCase())));
      filters.engineType = matchedPreset || `${cap}${suffix}`.trim();
    }
  }

  // 5. OEM Number detection (alphanumeric 6-14 chars with digits like 8200796574 or 58101-1RA00)
  const oemMatch = q.match(/\b([A-Z0-9]{2,6}-[A-Z0-9]{2,8}|[0-9]{7,12}|[A-Z]{2,3}[0-9]{5,10}[A-Z]?)\b/i);
  if (oemMatch && !/^(19|20)\d{2}$/.test(oemMatch[0])) {
    filters.oemNumber = oemMatch[1].toUpperCase();
  }

  // 6. Year detection
  const yearMatch = q.match(/\b(199\d|20[0-2]\d)\b/);
  if (yearMatch) {
    filters.year = yearMatch[1];
  }

  // 7. Condition & Origin detection
  if (qNorm.includes('مستعمل') || qNorm.includes('occasion') || qNorm.includes('كاس') || qNorm.includes('casse')) {
    filters.exactCondition = 'مستعمل';
    filters.conditionGroup = 'مستعمل';
  } else if (qNorm.includes('مجدد') || qNorm.includes('reconditionn') || qNorm.includes('مرفيزي')) {
    filters.exactCondition = 'مجدد';
    filters.conditionGroup = 'مجدد';
  } else if (qNorm.includes('جديد اصلي') || qNorm.includes('neuf origine')) {
    filters.exactCondition = 'جديد أصلي';
    filters.conditionGroup = 'جديد';
    filters.originType = 'أصلي';
  } else if (qNorm.includes('جديد بديل') || qNorm.includes('adaptable')) {
    filters.exactCondition = 'جديد بديل';
    filters.conditionGroup = 'جديد';
    filters.originType = 'بديل';
  } else if (qNorm.includes('جديد') || qNorm.includes('neuf')) {
    filters.conditionGroup = 'جديد';
  }

  if (!filters.originType) {
    if (qNorm.includes('اصلي') || qNorm.includes('origine')) filters.originType = 'أصلي';
    if (qNorm.includes('بديل') || qNorm.includes('adaptable')) filters.originType = 'بديل';
  }

  // 8. Price detection ("ما يفوتش 18 مليون" / "تحت 5 مليون" / "أقل من 50000 دج")
  const maxMillionMatch = qNorm.match(/(?:ما\s*يفوتش|اقل\s*من|قل\s*من|تحت|بحدود|حتي|حتى|moins\s*de|max|<)\s*(\d+(?:\.\d+)?)\s*(?:مليون|m\b|million)/i);
  if (maxMillionMatch) {
    filters.maxPrice = String(Math.round(Number(maxMillionMatch[1]) * 10000));
  } else {
    const anyMillionMatch = qNorm.match(/(\d+(?:\.\d+)?)\s*(?:مليون|million)/i);
    if (anyMillionMatch) {
      filters.maxPrice = String(Math.round(Number(anyMillionMatch[1]) * 10000));
    } else {
      const dzdMatch = qNorm.match(/(?:ما\s*يفوتش|اقل\s*من|تحت|max)\s*(\d{4,8})\s*(?:دج|da)?/i);
      if (dzdMatch) filters.maxPrice = dzdMatch[1];
    }
  }

  // 9. Wilaya & Proximity detection ("قريب لسوق أهراس" or direct wilaya)
  let detectedWilaya = '';
  for (const w of WILAYAS) {
    if (qNorm.includes(normalizeAr(w))) {
      detectedWilaya = w;
      break;
    }
  }
  const nearPhrase = qNorm.includes('قريب') || qNorm.includes('بجوار') || qNorm.includes('pres') || qNorm.includes('près');
  let nearWilaya = '';
  if (detectedWilaya) {
    if (nearPhrase) {
      nearWilaya = detectedWilaya;
      filters.userWilaya = detectedWilaya;
      filters.maxDistanceKm = '150';
      filters.sortBy = 'nearest';
    } else {
      filters.wilaya = detectedWilaya;
    }
  }

  // 10. Warranty / Verified seller mentions
  if (qNorm.includes('ضمان') || qNorm.includes('garanti')) {
    filters.warrantyFilter = 'yes';
  }
  if (qNorm.includes('موثق') || qNorm.includes('مضمون') || qNorm.includes('verifi')) {
    filters.verifiedOnly = true;
  }

  const catLabel = filters.categoryId
    ? PART_CATEGORIES.find((c) => c.id === filters.categoryId)?.nameAr
    : '';
  const summaryParts = [
    catLabel && `التصنيف: ${catLabel}`,
    filters.engineType && `المحرك: ${filters.engineType}`,
    filters.brand && `السيارة: ${filters.brand}${filters.model ? ' ' + filters.model : ''}`,
    filters.exactCondition && `الحالة: ${filters.exactCondition}`,
    filters.maxPrice && `السعر الأقصى: ${Math.round(Number(filters.maxPrice) / 10000)} مليون سنتيم`,
    nearWilaya && `قريب من: ${nearWilaya} (≤ 150 كم)`,
    filters.wilaya && `الولاية: ${filters.wilaya}`,
  ].filter(Boolean);

  return {
    filters,
    partKeywords: foundParts.join(' '),
    nearWilaya,
    summary: summaryParts.length > 0 ? summaryParts.join(' • ') : 'بحث ذكي في جميع القطع الحقيقية',
  };
}

export function applyPartFilters(parts: SparePart[], filters: PartSearchFilters): SparePart[] {
  const activeParts = parts.filter((p) => p.status !== 'sold');

  const filtered = activeParts.filter((part) => {
    // 1. Free text keywords
    if (filters.q && filters.q.trim()) {
      const qN = normalizeAr(filters.q);
      const tokens = qN.split(/\s+/).filter((t) => t.length >= 2);
      const hay = normalizeAr(
        `${part.partName} ${part.title} ${part.brand} ${part.model} ${part.engineType} ${part.engineCapacity} ${part.oemNumber || ''} ${part.description} ${part.wilaya} ${part.commune} ${part.categoryName}`
      );
      const matchedCount = tokens.filter((t) => hay.includes(t)).length;
      if (tokens.length > 0 && matchedCount === 0) return false;
    }

    // 2. Category
    if (filters.categoryId && part.categoryId !== filters.categoryId) return false;

    // 3. Brand
    if (filters.brand && part.brand.toLowerCase() !== filters.brand.toLowerCase()) return false;

    // 4. Model
    if (filters.model && !part.model.toLowerCase().includes(filters.model.toLowerCase())) return false;

    // 5. Year compatibility range
    if (filters.year && Number(filters.year) > 1940) {
      const y = Number(filters.year);
      if (y < (part.yearFrom || 1950) || y > (part.yearTo || 2026)) return false;
    }

    // 6. Engine Type
    if (filters.engineType) {
      const engF = filters.engineType.toLowerCase();
      const engPart = `${part.engineType} ${part.engineCapacity}`.toLowerCase();
      if (!engPart.includes(engF) && !engF.includes(part.engineType.toLowerCase())) return false;
    }

    // 7. OEM Number
    if (filters.oemNumber && filters.oemNumber.trim()) {
      const targetOem = filters.oemNumber.trim().toLowerCase();
      if (!(part.oemNumber || '').toLowerCase().includes(targetOem)) return false;
    }

    // 8. Price Min/Max
    if (filters.minPrice && Number(part.price) < Number(filters.minPrice)) return false;
    if (filters.maxPrice && Number(part.price) > Number(filters.maxPrice)) return false;

    // 9. Exact Wilaya & Commune
    if (filters.wilaya && part.wilaya !== filters.wilaya) return false;
    if (filters.commune && filters.commune.trim()) {
      if (!normalizeAr(part.commune || '').includes(normalizeAr(filters.commune))) return false;
    }

    // 10. Geographic Distance filter
    if (filters.userWilaya && filters.maxDistanceKm && Number(filters.maxDistanceKm) > 0) {
      const dist = calculateWilayaDistanceKm(filters.userWilaya, part.wilaya);
      if (dist !== null && dist > Number(filters.maxDistanceKm)) return false;
    }

    // 11. Condition Group / Exact Condition
    if (filters.exactCondition && part.condition !== filters.exactCondition) return false;
    if (filters.conditionGroup) {
      if (filters.conditionGroup === 'جديد' && !part.condition.startsWith('جديد')) return false;
      if (filters.conditionGroup === 'مستعمل' && part.condition !== 'مستعمل') return false;
      if (filters.conditionGroup === 'مجدد' && part.condition !== 'مجدد') return false;
    }

    // 12. Origin Type (أصلي / بديل)
    if (filters.originType && part.originType !== filters.originType) return false;

    // 13. Warranty
    if (filters.warrantyFilter === 'yes' && !part.hasWarranty) return false;
    if (filters.warrantyFilter === 'no' && part.hasWarranty) return false;

    // 14. Seller Kind (فردي / محل تجاري) & Verified
    if (filters.sellerKind === 'individual' && part.isBusinessSeller) return false;
    if (filters.sellerKind === 'business' && !part.isBusinessSeller) return false;
    if (filters.verifiedOnly && !part.isVerifiedSeller) return false;

    return true;
  });

  // Sort results
  const sortMode = filters.sortBy || 'best_match';
  return [...filtered].sort((a, b) => {
    if (sortMode === 'price_asc') return a.price - b.price;
    if (sortMode === 'price_desc') return b.price - a.price;
    if (sortMode === 'nearest' && filters.userWilaya) {
      const dA = calculateWilayaDistanceKm(filters.userWilaya, a.wilaya) ?? 9999;
      const dB = calculateWilayaDistanceKm(filters.userWilaya, b.wilaya) ?? 9999;
      return dA - dB;
    }
    if (sortMode === 'newest') {
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    }
    // Default best_match: verified + warranty + distance + price
    let scoreA = (a.isVerifiedSeller ? 20 : 0) + (a.hasWarranty ? 10 : 0);
    let scoreB = (b.isVerifiedSeller ? 20 : 0) + (b.hasWarranty ? 10 : 0);
    if (filters.userWilaya) {
      const dA = calculateWilayaDistanceKm(filters.userWilaya, a.wilaya) ?? 500;
      const dB = calculateWilayaDistanceKm(filters.userWilaya, b.wilaya) ?? 500;
      scoreA += Math.max(0, 30 - dA / 10);
      scoreB += Math.max(0, 30 - dB / 10);
    }
    return scoreB - scoreA;
  });
}

export function rankRealParts(
  parts: SparePart[],
  filters: PartSearchFilters,
  aiRankedIds: string[] = []
): SparePart[] {
  const filtered = applyPartFilters(parts, filters);
  if (aiRankedIds.length === 0) return filtered;

  const rankMap = new Map<string, number>();
  aiRankedIds.forEach((id, index) => rankMap.set(id, index));

  return [...filtered].sort((a, b) => {
    const rA = rankMap.has(a.id) ? rankMap.get(a.id)! : 9999;
    const rB = rankMap.has(b.id) ? rankMap.get(b.id)! : 9999;
    return rA - rB;
  });
}
