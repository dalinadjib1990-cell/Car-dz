export const WILAYAS = [
  "أدرار", "الشلف", "الأغواط", "أم البواقي", "باتنة", "بجاية", "بسكرة", "بشار", "البليدة", "البويرة",
  "تمنراست", "تبسة", "تلمسان", "تيارت", "تيزي وزو", "الجزائر", "الجلفة", "جيجل", "سطيف", "سعيدة",
  "سكيكدة", "سيدي بلعباس", "عنابة", "قالمة", "قسنطينة", "المدية", "مستغانم", "المسيلة", "معسكر", "ورقلة",
  "وهران", "البيض", "إليزي", "برج بوعريريج", "بومرداس", "الطارف", "تندوف", "تيسمسيلت", "الوادي", "خنشلة",
  "سوق أهراس", "تيبازة", "ميلة", "عين الدفلى", "النعامة", "عين تموشنت", "غرداية", "غليزان",
  "تيميمون", "برج باجي مختار", "أولاد جلال", "بني عباس", "عين صالح", "عين قزام", "تقرت", "جانت", "المغير", "المنيعة"
];

export const BRANDS = [
  "Renault", "Hyundai", "Volkswagen", "Peugeot", "Dacia", "Toyota", "Kia", "Seat", "Suzuki", "Chevrolet",
  "Ford", "Fiat", "Nissan", "Mercedes-Benz", "BMW", "Audi", "Skoda", "Citroen", "Chery", "Geely", "MG", "Changan", "Other"
];

export const MODELS: Record<string, string[]> = {
  "Renault": ["Clio 1", "Clio 2", "Clio 3", "Clio 4", "Clio 5", "Symbol", "Megane", "Scenic", "Kangoo", "Master", "Trafic"],
  "Volkswagen": ["Golf 1", "Golf 2", "Golf 3", "Golf 4", "Golf 5", "Golf 6", "Golf 7", "Golf 8", "Polo", "Passat", "Tiguan", "Caddy"],
  "Peugeot": ["206", "207", "208", "301", "307", "308", "2008", "3008", "406", "508", "Partner"],
  "Hyundai": ["Accent", "Atos", "i10", "i20", "i30", "Elantra", "Tucson", "Santa Fe", "Creta"],
  "Dacia": ["Logan", "Sandero", "Stepway", "Duster", "Dokker"],
  "Toyota": ["Yaris", "Corolla", "Hilux", "Rav4", "Land Cruiser"],
  "Kia": ["Picanto", "Rio", "Cerato", "Sportage", "Sorento"],
  "Seat": ["Ibiza", "Leon", "Arona", "Ateca"],
  "Suzuki": ["Swift", "Alto", "Celerio", "Baleno", "Vitara"],
  "Fiat": ["500", "500X", "Tipo", "Panda", "Punto", "Doblo", "Scudo"],
  "Chery": ["Tiggo 2", "Tiggo 4", "Tiggo 7", "Tiggo 8", "Arrizo 5"],
  "Geely": ["GX3 Pro", "Coolray", "Emgrand", "Starray"],
  "MG": ["MG 3", "MG 5", "MG ZS", "MG HS"],
  "Skoda": ["Fabia", "Octavia", "Rapid", "Kamiq", "Kodiaq"],
  "Citroen": ["C3", "C4", "C-Elysee", "Berlingo"],
};

export const ORIGIN_COUNTRIES = [
  "فرنسا",
  "ألمانيا",
  "كوريا الجنوبية",
  "اليابان",
  "الصين",
  "إيطاليا",
  "رومانيا",
  "إسبانيا",
  "التشيك",
  "أمريكا",
  "أخرى"
] as const;

export const BRAND_ORIGIN_MAP: Record<string, string> = {
  "Renault": "فرنسا",
  "Peugeot": "فرنسا",
  "Citroen": "فرنسا",
  "Dacia": "رومانيا",
  "Volkswagen": "ألمانيا",
  "Mercedes-Benz": "ألمانيا",
  "BMW": "ألمانيا",
  "Audi": "ألمانيا",
  "Skoda": "التشيك",
  "Seat": "إسبانيا",
  "Hyundai": "كوريا الجنوبية",
  "Kia": "كوريا الجنوبية",
  "Toyota": "اليابان",
  "Suzuki": "اليابان",
  "Nissan": "اليابان",
  "Fiat": "إيطاليا",
  "Ford": "أمريكا",
  "Chevrolet": "أمريكا",
  "Chery": "الصين",
  "Geely": "الصين",
  "MG": "الصين",
  "Changan": "الصين",
};

export function getAdOriginCountry(brand?: string, explicitOrigin?: string): string {
  if (explicitOrigin && explicitOrigin.trim()) return explicitOrigin.trim();
  if (!brand) return "أخرى";
  const direct = BRAND_ORIGIN_MAP[brand];
  if (direct) return direct;
  const lower = brand.toLowerCase();
  const matchedKey = Object.keys(BRAND_ORIGIN_MAP).find(k => k.toLowerCase() === lower);
  return matchedKey ? BRAND_ORIGIN_MAP[matchedKey] : "أخرى";
}

export const FUEL_TYPES = ['بنزين', 'ديزل', 'غاز', 'كهرباء'] as const;

export const CONDITIONS = ['ممتازة', 'جيدة', 'متوسطة', 'تحت الوسط'] as const;

export const REPAIR_OPTIONS = [
  "معاودة فوال",
  "فيها راكور",
  "خبشات خفاف",
  "بروتال",
  "معاودة رونجرو",
  "كايو",
  "معاودة على نظافة",
  "باب محطوط",
  "لال محطوط",
  "موتور معاود"
];

export const ENGINES = ["1.0", "1.1", "1.2", "1.3", "1.4", "1.5", "1.6", "1.9", "2.0", "2.2", "HDI", "DCI", "TDI", "TSI", "VTi"];

export const GEARBOXES = ["يدوي (Manuelle)", "أوتوماتيكي (Automatique)"];

export const YEARS = Array.from({ length: 2026 - 1950 + 1 }, (_, i) => (2026 - i).toString());

export const AD_TEMPLATES = [
  { id: 'commercial', name: 'تجاري', class: 'border-brand-green shadow-brand-green/20' },
  { id: 'attractive', name: 'جذاب', class: 'border-brand-red shadow-brand-red/20' },
  { id: 'special', name: 'مميز', class: 'border-amber-500 shadow-amber-500/20' },
  { id: 'practical', name: 'عملي', class: 'border-blue-500 shadow-blue-500/20' }
];
