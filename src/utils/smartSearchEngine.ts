import { Ad } from '../types';
import { BRANDS, MODELS, WILAYAS, ENGINES, getAdOriginCountry } from '../constants/data';

export interface SmartSearchFilters {
  q?: string;
  brand?: string;
  model?: string;
  wilaya?: string;
  originCountry?: string;
  fuelType?: string;
  engine?: string;
  gearbox?: string;
  minYear?: string;
  maxYear?: string;
  minPrice?: string;
  maxPrice?: string;
  minMileage?: string;
  maxMileage?: string;
}

export interface SmartSearchResult {
  extractedFilters: SmartSearchFilters;
  bestAd: Ad | null;
  bestMatchScore: number;
  bestMatchReason: string;
  summary: string;
  rankedAds: Ad[];
  usedAi: boolean;
}

const ORIGIN_KEYWORDS: Record<string, string[]> = {
  'فرنسا': ['فرنسا', 'فرنسية', 'فرنسي', 'france', 'french'],
  'ألمانيا': ['المانيا', 'ألمانيا', 'المانية', 'ألمانية', 'الماني', 'ألماني', 'germany', 'allemagne', 'german'],
  'كوريا الجنوبية': ['كوريا', 'كورية', 'كوري', 'korea', 'korean'],
  'اليابان': ['اليابان', 'يابانية', 'ياباني', 'japan', 'japanese'],
  'الصين': ['الصين', 'صينية', 'صيني', 'china', 'chinese', 'شينوا'],
  'إيطاليا': ['ايطاليا', 'إيطاليا', 'ايطالية', 'إيطالية', 'ايطالي', 'italy', 'italian'],
  'رومانيا': ['رومانيا', 'رومانية', 'romania'],
  'إسبانيا': ['اسبانيا', 'إسبانيا', 'اسبانيه', 'إسبانية', 'spain'],
  'التشيك': ['التشيك', 'تشيكية', 'czech'],
  'أمريكا': ['امريكا', 'أمريكا', 'امريكية', 'أمريكية', 'usa', 'american'],
};

const BRAND_ALIASES: Record<string, string[]> = {
  Renault: ['renault', 'رينو', 'رونو'],
  Peugeot: ['peugeot', 'بيجو', 'بوجو'],
  Volkswagen: ['volkswagen', 'vw', 'فولكسفاغن', 'فولسفاغن', 'فولكس'],
  Hyundai: ['hyundai', 'هيونداي', 'هونداي'],
  Dacia: ['dacia', 'داسيا'],
  Toyota: ['toyota', 'تويوتا'],
  Kia: ['kia', 'كيا'],
  Seat: ['seat', 'سيات'],
  Suzuki: ['suzuki', 'سوزوكي'],
  Chevrolet: ['chevrolet', 'شيفروليه', 'شفرولي'],
  Ford: ['ford', 'فورد'],
  Fiat: ['fiat', 'فيات'],
  Nissan: ['nissan', 'نيسان'],
  'Mercedes-Benz': ['mercedes', 'مرسيدس', 'ميرسيدس'],
  BMW: ['bmw', 'بي ام'],
  Audi: ['audi', 'اودي', 'أودي'],
  Skoda: ['skoda', 'سكودا'],
  Citroen: ['citroen', 'ستروين', 'سيتروين'],
  Chery: ['chery', 'شيري'],
  Geely: ['geely', 'جيلي'],
  MG: ['mg', 'ام جي'],
  Changan: ['changan', 'شانجان'],
};

const MODEL_ALIASES: Record<string, { brand: string; model: string }> = {
  'كليو 4': { brand: 'Renault', model: 'Clio 4' },
  'clio 4': { brand: 'Renault', model: 'Clio 4' },
  'كليو 3': { brand: 'Renault', model: 'Clio 3' },
  'clio 3': { brand: 'Renault', model: 'Clio 3' },
  'كليو 2': { brand: 'Renault', model: 'Clio 2' },
  'كليو': { brand: 'Renault', model: 'Clio' },
  'سيمبول': { brand: 'Renault', model: 'Symbol' },
  'سامبول': { brand: 'Renault', model: 'Symbol' },
  'symbol': { brand: 'Renault', model: 'Symbol' },
  'ميغان': { brand: 'Renault', model: 'Megane' },
  'كانغو': { brand: 'Renault', model: 'Kangoo' },
  'غولف 7': { brand: 'Volkswagen', model: 'Golf 7' },
  'قلف 7': { brand: 'Volkswagen', model: 'Golf 7' },
  'golf 7': { brand: 'Volkswagen', model: 'Golf 7' },
  'غولف 6': { brand: 'Volkswagen', model: 'Golf 6' },
  'غولف 5': { brand: 'Volkswagen', model: 'Golf 5' },
  'غولف 4': { brand: 'Volkswagen', model: 'Golf 4' },
  'بولو': { brand: 'Volkswagen', model: 'Polo' },
  'باسات': { brand: 'Volkswagen', model: 'Passat' },
  'كادي': { brand: 'Volkswagen', model: 'Caddy' },
  'أكسنت': { brand: 'Hyundai', model: 'Accent' },
  'اكسنت': { brand: 'Hyundai', model: 'Accent' },
  'أطوس': { brand: 'Hyundai', model: 'Atos' },
  'اتوس': { brand: 'Hyundai', model: 'Atos' },
  'توسان': { brand: 'Hyundai', model: 'Tucson' },
  'ستيبواي': { brand: 'Dacia', model: 'Stepway' },
  'سانديرو': { brand: 'Dacia', model: 'Sandero' },
  'لوغان': { brand: 'Dacia', model: 'Logan' },
  'داستر': { brand: 'Dacia', model: 'Duster' },
  'بيكانتو': { brand: 'Kia', model: 'Picanto' },
  'ياريس': { brand: 'Toyota', model: 'Yaris' },
  'كورولا': { brand: 'Toyota', model: 'Corolla' },
  'إيبيزا': { brand: 'Seat', model: 'Ibiza' },
  'ايبيزا': { brand: 'Seat', model: 'Ibiza' },
  'ليون': { brand: 'Seat', model: 'Leon' },
  'بارتنر': { brand: 'Peugeot', model: 'Partner' },
  '208': { brand: 'Peugeot', model: '208' },
  '207': { brand: 'Peugeot', model: '207' },
  '206': { brand: 'Peugeot', model: '206' },
  '301': { brand: 'Peugeot', model: '301' },
  '308': { brand: 'Peugeot', model: '308' },
  'تيغو': { brand: 'Chery', model: 'Tiggo' },
  'دوبلو': { brand: 'Fiat', model: 'Doblo' },
  'تيبو': { brand: 'Fiat', model: 'Tipo' },
  '500': { brand: 'Fiat', model: '500' },
};

function normalizeDigits(input: string): string {
  return input.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

export function parseQueryLocally(rawQuery: string): SmartSearchFilters {
  const normalized = normalizeDigits(rawQuery).trim();
  const low = normalized.toLowerCase();
  const filters: SmartSearchFilters = {};

  // 1. Model aliases first
  for (const [alias, meta] of Object.entries(MODEL_ALIASES)) {
    if (low.includes(alias.toLowerCase())) {
      filters.brand = meta.brand;
      filters.model = meta.model;
      break;
    }
  }

  // 2. Brand aliases
  if (!filters.brand) {
    for (const [brand, aliases] of Object.entries(BRAND_ALIASES)) {
      if (aliases.some((a) => low.includes(a))) {
        filters.brand = brand;
        break;
      }
    }
  }

  // Check exact model names inside BRANDS/MODELS
  if (filters.brand && !filters.model && MODELS[filters.brand]) {
    const matchedModel = MODELS[filters.brand].find((m) => low.includes(m.toLowerCase()));
    if (matchedModel) filters.model = matchedModel;
  }

  // 3. Wilaya
  const wilayaAliasMap: Record<string, string> = {
    'العاصمة': 'الجزائر',
    'دزاير': 'الجزائر',
    'alger': 'الجزائر',
    'setif': 'سطيف',
    'oran': 'وهران',
    'batna': 'باتنة',
    'constantine': 'قسنطينة',
    'bejaia': 'بجاية',
    'annaba': 'عنابة',
    'blida': 'البليدة',
    'boumerdes': 'بومرداس',
    'tizi': 'تيزي وزو',
    'tlemcen': 'تلمسان',
  };
  for (const w of WILAYAS) {
    if (normalized.includes(w)) {
      filters.wilaya = w;
      break;
    }
  }
  if (!filters.wilaya) {
    for (const [alias, target] of Object.entries(wilayaAliasMap)) {
      if (low.includes(alias)) {
        filters.wilaya = target;
        break;
      }
    }
  }

  // 4. Origin country
  for (const [country, words] of Object.entries(ORIGIN_KEYWORDS)) {
    if (words.some((w) => low.includes(w))) {
      filters.originCountry = country;
      break;
    }
  }

  // 5. Fuel type
  if (/(ديزل|مازوت|diesel|mazout|hdi|dci|tdi)/.test(low)) filters.fuelType = 'ديزل';
  else if (/(بنزين|ايصونص|essence|vti|tsi)/.test(low)) filters.fuelType = 'بنزين';
  else if (/(غاز|gpl|سيرغاز|سيرقاز)/.test(low)) filters.fuelType = 'غاز';
  else if (/(كهرباء|electrique|electric)/.test(low)) filters.fuelType = 'كهرباء';

  // 6. Gearbox
  if (/(اوتوماتيك|أوتوماتيك|اوطوماتيك|automatique|bva|dsg)/.test(low)) {
    filters.gearbox = 'أوتوماتيكي (Automatique)';
  } else if (/(يدوي|مانويل|manuelle|bvm)/.test(low)) {
    filters.gearbox = 'يدوي (Manuelle)';
  }

  // 7. Engine size or code
  for (const eng of ENGINES) {
    const escaped = eng.replace('.', '\\.');
    if (new RegExp(`(^|\\s)${escaped}(\\s|$)`, 'i').test(low) || (eng.length >= 3 && low.includes(eng.toLowerCase()))) {
      filters.engine = eng;
      break;
    }
  }

  // 8. Years (1990..2026)
  const yearMatches = normalized.match(/\b(199\d|20[0-2]\d)\b/g);
  if (yearMatches && yearMatches.length > 0) {
    const years = yearMatches.map(Number).sort((a, b) => a - b);
    if (years.length >= 2) {
      filters.minYear = String(years[0]);
      filters.maxYear = String(years[years.length - 1]);
    } else {
      const y = years[0];
      if (/(فوق|أحدث|ابتداء|من|>=|above)/.test(low)) filters.minYear = String(y);
      else if (/(قبل|أقل|تحت|<=)/.test(low)) filters.maxYear = String(y);
      else {
        filters.minYear = String(y);
        filters.maxYear = String(y);
      }
    }
  }

  // 9. Price in million centimes or DZD
  const millionRange = normalized.match(/بين\s*(\d{2,4})\s*(?:و|إلى|الى|-)\s*(\d{2,4})\s*(?:مليون|ملاين|m)?/);
  if (millionRange) {
    const a = Number(millionRange[1]);
    const b = Number(millionRange[2]);
    filters.minPrice = String(Math.min(a, b) * 10000);
    filters.maxPrice = String(Math.max(a, b) * 10000);
  } else {
    const millionMatch = normalized.match(/(تحت|أقل من|اقل من|قل من|حد أقصى|ماكس|بسعر|حوالي|فوق|أكثر من|اكثر من)?\s*(\d{2,4})\s*(?:مليون|ملاين)/);
    if (millionMatch) {
      const dir = millionMatch[1] || '';
      const valDzd = Number(millionMatch[2]) * 10000;
      if (/(فوق|أكثر|اكثر)/.test(dir)) {
        filters.minPrice = String(valDzd);
      } else if (/(حوالي)/.test(dir)) {
        filters.minPrice = String(Math.round(valDzd * 0.85));
        filters.maxPrice = String(Math.round(valDzd * 1.15));
      } else {
        filters.maxPrice = String(valDzd);
      }
    }
  }

  // 10. Mileage
  const kmRange = normalized.match(/ماشية?\s*(?:بين)?\s*(\d{2,3})\s*(?:ألف|الف|k)?\s*(?:و|-|إلى)\s*(\d{2,3})\s*(?:ألف|الف|k)/i);
  if (kmRange) {
    filters.minMileage = String(Number(kmRange[1]) * 1000);
    filters.maxMileage = String(Number(kmRange[2]) * 1000);
  } else {
    const kmMatch = normalized.match(/(?:ماشية?|مسافة|كيلومتراج|km|كم)?\s*(?:تحت|أقل من|اقل من|قل من|<)?\s*(\d{2,3})\s*(?:ألف|الف|k)\b/i);
    if (kmMatch) {
      const num = Number(kmMatch[1]) * 1000;
      if (num <= 500000) filters.maxMileage = String(num);
    } else {
      const exactKm = normalized.match(/(\d{5,6})\s*(?:كم|km)\b/i);
      if (exactKm) filters.maxMileage = exactKm[1];
    }
  }

  return filters;
}

export function applyAllSearchFilters(allAds: Ad[], filters: SmartSearchFilters): Ad[] {
  let results = [...allAds];

  if (filters.brand) {
    const b = filters.brand.toLowerCase();
    results = results.filter((ad) => (ad.brand || '').toLowerCase() === b || (ad.title || '').toLowerCase().includes(b));
  }

  if (filters.model) {
    const m = filters.model.toLowerCase();
    results = results.filter(
      (ad) => (ad.model || '').toLowerCase().includes(m) || (ad.title || '').toLowerCase().includes(m)
    );
  }

  if (filters.wilaya) {
    results = results.filter((ad) => ad.wilaya === filters.wilaya);
  }

  if (filters.originCountry) {
    results = results.filter((ad) => getAdOriginCountry(ad.brand, ad.originCountry) === filters.originCountry);
  }

  if (filters.fuelType) {
    results = results.filter((ad) => ad.fuelType === filters.fuelType);
  }

  if (filters.engine) {
    const eng = filters.engine.toLowerCase();
    results = results.filter(
      (ad) =>
        (ad.engine || '').toLowerCase().includes(eng) ||
        (ad.title || '').toLowerCase().includes(eng) ||
        (ad.description || '').toLowerCase().includes(eng)
    );
  }

  if (filters.gearbox) {
    const gb = filters.gearbox.toLowerCase();
    const isAuto = gb.includes('أوتوماتيك') || gb.includes('auto');
    results = results.filter((ad) => {
      const adGb = (ad.gearbox || '').toLowerCase();
      return isAuto ? adGb.includes('أوتوماتيك') || adGb.includes('auto') : adGb.includes('يدوي') || adGb.includes('man');
    });
  }

  if (filters.minYear) results = results.filter((ad) => Number(ad.year || 0) >= Number(filters.minYear));
  if (filters.maxYear) results = results.filter((ad) => Number(ad.year || 9999) <= Number(filters.maxYear));

  if (filters.minPrice) results = results.filter((ad) => Number(ad.price || 0) >= Number(filters.minPrice));
  if (filters.maxPrice) results = results.filter((ad) => Number(ad.price || 0) <= Number(filters.maxPrice));

  if (filters.minMileage) results = results.filter((ad) => Number(ad.mileage || 0) >= Number(filters.minMileage));
  if (filters.maxMileage) {
    results = results.filter((ad) => ad.mileage !== undefined && ad.mileage !== null ? Number(ad.mileage) <= Number(filters.maxMileage) : true);
  }

  if (filters.q && filters.q.trim()) {
    const tokens = normalizeDigits(filters.q)
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    if (tokens.length > 0) {
      results = results.filter((ad) => {
        const hay = `${ad.title || ''} ${ad.brand || ''} ${ad.model || ''} ${ad.description || ''} ${ad.wilaya || ''} ${ad.engine || ''} ${ad.fuelType || ''} ${getAdOriginCountry(ad.brand, ad.originCountry)}`.toLowerCase();
        // Match if at least one meaningful token appears (or fallback filters already matched)
        return tokens.some((tok) => hay.includes(tok));
      });
    }
  }

  return results;
}

export function scoreAndPickBestAd(candidates: Ad[], allAds: Ad[], queryText: string, filters: SmartSearchFilters): {
  bestAd: Ad | null;
  score: number;
  reason: string;
  ranked: Ad[];
} {
  const pool = candidates.length > 0 ? candidates : allAds;
  if (pool.length === 0) {
    return { bestAd: null, score: 0, reason: 'لا توجد إعلانات متوفرة حالياً في المنصة للمقارنة.', ranked: [] };
  }

  const lowQ = normalizeDigits(queryText).toLowerCase();

  const scored = pool.map((ad) => {
    let score = 50;
    const reasons: string[] = [];

    if (ad.status === 'sold') score -= 45;
    if (filters.brand && (ad.brand || '').toLowerCase() === filters.brand.toLowerCase()) {
      score += 18;
      reasons.push(`تطابق الماركة (${ad.brand})`);
    }
    if (filters.model && `${ad.model || ''} ${ad.title || ''}`.toLowerCase().includes(filters.model.toLowerCase())) {
      score += 18;
      reasons.push(`تطابق الموديل (${ad.model})`);
    }
    if (filters.wilaya && ad.wilaya === filters.wilaya) {
      score += 14;
      reasons.push(`متواجدة في ${ad.wilaya}`);
    }
    if (filters.originCountry && getAdOriginCountry(ad.brand, ad.originCountry) === filters.originCountry) {
      score += 12;
      reasons.push(`تصنيع ${filters.originCountry}`);
    }
    if (filters.fuelType && ad.fuelType === filters.fuelType) {
      score += 10;
      reasons.push(`محرك ${ad.fuelType}`);
    }
    if (filters.engine && `${ad.engine || ''} ${ad.title || ''}`.toLowerCase().includes(filters.engine.toLowerCase())) {
      score += 10;
      reasons.push(`سعة المحرك ${ad.engine}`);
    }

    if (filters.maxPrice && Number(ad.price) <= Number(filters.maxPrice)) {
      score += 12;
      reasons.push(`السعر ضمن ميزانيتك (${Math.round(ad.price / 10000)} مليون)`);
    }
    if (filters.maxMileage && ad.mileage && ad.mileage <= Number(filters.maxMileage)) {
      score += 10;
      reasons.push(`كيلومتراج مناسب (${ad.mileage.toLocaleString()} كم)`);
    }

    // Condition & Mechanical health bonus
    const avgHealth =
      ((ad.engineRating || 7) + (ad.bodyRating || 7) + (ad.suspensionRating || 7)) / 3;
    if (avgHealth >= 8.5) {
      score += 10;
      reasons.push('تقييم ممتاز للمحرك والهيكل');
    }
    if (!ad.overheats && ad.oilConsumption === 'none') {
      score += 8;
      reasons.push('بدون مشاكل سخونة أو نقص زيت');
    } else if (ad.overheats || ad.oilConsumption === 'much') {
      score -= 12;
    }

    if (lowQ.includes('نظيف') || lowQ.includes('نضيفة') || lowQ.includes('نقية')) {
      if ((ad.repairs || []).length === 0) {
        score += 8;
        reasons.push('هيكل سليم بدون معاودة');
      }
    }

    return { ad, score: Math.min(99, Math.max(10, Math.round(score))), reasons };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  const reasonText =
    top.reasons.length > 0
      ? `تم اختيارها كأفضل خيار لأنها تجمع بين: ${top.reasons.slice(0, 3).join('، ')}.`
      : `تقدم أفضل توازن بين السعر (${top.ad.price.toLocaleString()} دج) والحالة العامة للسيارة.`;

  return {
    bestAd: top.ad,
    score: top.score,
    reason: reasonText,
    ranked: scored.map((s) => s.ad),
  };
}
