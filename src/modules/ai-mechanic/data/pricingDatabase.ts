import { PartPriceEntry } from '../types';

const PRICING_STORAGE_KEY = 'ai_mechanic_dz_pricing_v1';

export const BUILTIN_PRICING: PartPriceEntry[] = [
  {
    id: 'renault-15dci-egr-alg',
    make: 'Renault',
    model: 'Clio 4 / Symbol / Kangoo',
    yearRange: '2013 - 2021',
    engine: '1.5 dCi',
    partNameAr: 'صمام إعادة تدوير العادم (EGR)',
    partNameDarija: 'فان EGR',
    partNameFr: 'Vanne EGR complète',
    quality: 'original',
    wilaya: 'الجزائر العاصمة',
    minPriceDzd: 14500,
    maxPriceDzd: 21000,
    avgPriceDzd: 17500,
    laborMinDzd: 2500,
    laborMaxDzd: 4500,
    updatedAt: '2026-11-15',
  },
  {
    id: 'renault-15dci-injector-alg',
    make: 'Renault',
    model: 'Clio 4 / Megane 3 / Kangoo',
    yearRange: '2012 - 2020',
    engine: '1.5 dCi',
    partNameAr: 'حاقن وقود ديزل (إنجيكتور Continental/Siemens)',
    partNameDarija: 'إنجيكتور مازوط',
    partNameFr: 'Injecteur Diesel Common Rail',
    quality: 'original',
    wilaya: 'الجزائر العاصمة',
    minPriceDzd: 36000,
    maxPriceDzd: 46000,
    avgPriceDzd: 41000,
    laborMinDzd: 3000,
    laborMaxDzd: 6000,
    updatedAt: '2026-11-18',
  },
  {
    id: 'renault-15dci-ckp-setif',
    make: 'Renault',
    model: 'Symbol / Clio 3 / Clio 4',
    yearRange: '2008 - 2021',
    engine: '1.5 dCi',
    partNameAr: 'حساس عمود المرفق (CKP)',
    partNameDarija: 'كابتور فيلبروكان (PMH)',
    partNameFr: 'Capteur PMH Vilebrequin',
    quality: 'original',
    wilaya: 'سطيف',
    minPriceDzd: 3200,
    maxPriceDzd: 5200,
    avgPriceDzd: 4200,
    laborMinDzd: 1000,
    laborMaxDzd: 2000,
    updatedAt: '2026-11-10',
  },
  {
    id: 'renault-1216v-coil-oran',
    make: 'Renault',
    model: 'Symbol / Clio 4 / Dacia Sandero',
    yearRange: '2009 - 2020',
    engine: '1.2 16V',
    partNameAr: 'ملف الإشعال الكامل (Coil Pack)',
    partNameDarija: 'لابوبين بالخيوط',
    partNameFr: 'Bobine d\'allumage bloc avec faisceau',
    quality: 'original',
    wilaya: 'وهران',
    minPriceDzd: 6800,
    maxPriceDzd: 9500,
    avgPriceDzd: 8200,
    laborMinDzd: 1000,
    laborMaxDzd: 2000,
    updatedAt: '2026-11-12',
  },
  {
    id: 'psa-16hdi-dpf-sensor-alg',
    make: 'Peugeot',
    model: '208 / 301 / 308 / Partner',
    yearRange: '2013 - 2021',
    engine: '1.6 HDi',
    partNameAr: 'حساس الضغط التفاضلي لفلتر الجسيمات (FAP)',
    partNameDarija: 'كابتور بريسيو تاع الفاب',
    partNameFr: 'Capteur pression différentielle FAP',
    quality: 'original',
    wilaya: 'الجزائر العاصمة',
    minPriceDzd: 7500,
    maxPriceDzd: 11500,
    avgPriceDzd: 9500,
    laborMinDzd: 1500,
    laborMaxDzd: 3000,
    updatedAt: '2026-11-14',
  },
  {
    id: 'psa-16hdi-glowplugs-setif',
    make: 'Peugeot',
    model: '208 / 301 / Citroën C-Elysée',
    yearRange: '2012 - 2020',
    engine: '1.6 HDi',
    partNameAr: 'طقم 4 شمعات تسخين ديزل',
    partNameDarija: '4 بوجيات بريشوفاج',
    partNameFr: 'Jeu de 4 bougies de préchauffage',
    quality: 'original',
    wilaya: 'سطيف',
    minPriceDzd: 6000,
    maxPriceDzd: 9200,
    avgPriceDzd: 7600,
    laborMinDzd: 2500,
    laborMaxDzd: 5000,
    updatedAt: '2026-11-11',
  },
  {
    id: 'hyundai-14-o2-alg',
    make: 'Hyundai',
    model: 'Accent RB / i20 / Kia Rio',
    yearRange: '2012 - 2020',
    engine: '1.4 MPI / 1.6 MPI',
    partNameAr: 'حساس الأكسجين الأول (Lambda B1S1)',
    partNameDarija: 'سوند لامبدا اللولا',
    partNameFr: 'Sonde Lambda amont (O2)',
    quality: 'original',
    wilaya: 'الجزائر العاصمة',
    minPriceDzd: 11000,
    maxPriceDzd: 16500,
    avgPriceDzd: 13500,
    laborMinDzd: 1500,
    laborMaxDzd: 2500,
    updatedAt: '2026-11-16',
  },
  {
    id: 'hyundai-12-coil-constantine',
    make: 'Hyundai',
    model: 'i10 / Picanto',
    yearRange: '2011 - 2020',
    engine: '1.2 Kappa',
    partNameAr: 'ملف إشعال فردي (1 قطعة)',
    partNameDarija: 'لابوبين (للحبة)',
    partNameFr: 'Bobine d\'allumage crayon (unitaire)',
    quality: 'aftermarket',
    wilaya: 'قسنطينة',
    minPriceDzd: 2800,
    maxPriceDzd: 4500,
    avgPriceDzd: 3600,
    laborMinDzd: 800,
    laborMaxDzd: 1500,
    updatedAt: '2026-11-09',
  },
  {
    id: 'vw-20tdi-egr-alg',
    make: 'Volkswagen',
    model: 'Golf 7 / Tiguan / Ibiza / Leon',
    yearRange: '2013 - 2020',
    engine: '2.0 TDI / 1.6 TDI',
    partNameAr: 'صمام EGR مع المبرد (EGR + Cooler)',
    partNameDarija: 'فان EGR بالرادياتور تاعها',
    partNameFr: 'Vanne EGR avec refroidisseur complet',
    quality: 'original',
    wilaya: 'الجزائر العاصمة',
    minPriceDzd: 38000,
    maxPriceDzd: 56000,
    avgPriceDzd: 47000,
    laborMinDzd: 8000,
    laborMaxDzd: 15000,
    updatedAt: '2026-11-19',
  },
  {
    id: 'dacia-15dci-maf-oran',
    make: 'Dacia',
    model: 'Stepway / Logan / Duster',
    yearRange: '2014 - 2022',
    engine: '1.5 dCi',
    partNameAr: 'حساس تدفق الهواء (MAF)',
    partNameDarija: 'ديبيمتر (MAF)',
    partNameFr: 'Débitmètre d\'air massique (Siemens/VDO)',
    quality: 'original',
    wilaya: 'وهران',
    minPriceDzd: 9500,
    maxPriceDzd: 14500,
    avgPriceDzd: 12000,
    laborMinDzd: 1000,
    laborMaxDzd: 2000,
    updatedAt: '2026-11-17',
  },
  {
    id: 'renault-15dci-turbo-casse-setif',
    make: 'Renault',
    model: 'Clio 4 / Megane 3 / Kangoo',
    yearRange: '2012 - 2020',
    engine: '1.5 dCi',
    partNameAr: 'شاحن تيربو مستورد مستعمل (كاس)',
    partNameDarija: 'تيربو تاع الكاس نقي',
    partNameFr: 'Turbocompresseur occasion import (Casse)',
    quality: 'casse',
    wilaya: 'سطيف',
    minPriceDzd: 38000,
    maxPriceDzd: 55000,
    avgPriceDzd: 46000,
    laborMinDzd: 7000,
    laborMaxDzd: 12000,
    updatedAt: '2026-11-20',
  },
];

export function loadPricingDatabase(): PartPriceEntry[] {
  try {
    const raw = localStorage.getItem(PRICING_STORAGE_KEY);
    if (!raw) return BUILTIN_PRICING;
    const custom: PartPriceEntry[] = JSON.parse(raw);
    if (!Array.isArray(custom)) return BUILTIN_PRICING;
    const customIds = new Set(custom.map(c => c.id));
    return [...custom, ...BUILTIN_PRICING.filter(b => !customIds.has(b.id))];
  } catch {
    return BUILTIN_PRICING;
  }
}

export function savePriceEntry(entry: PartPriceEntry): PartPriceEntry[] {
  let customList: PartPriceEntry[] = [];
  try {
    const raw = localStorage.getItem(PRICING_STORAGE_KEY);
    customList = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(customList)) customList = [];
  } catch {
    customList = [];
  }
  const avg = entry.avgPriceDzd || Math.round((entry.minPriceDzd + entry.maxPriceDzd) / 2);
  const updatedCustom = [
    { ...entry, avgPriceDzd: avg, isCustom: true },
    ...customList.filter(p => p.id !== entry.id),
  ];
  try {
    localStorage.setItem(PRICING_STORAGE_KEY, JSON.stringify(updatedCustom));
  } catch {}
  return loadPricingDatabase();
}

export function deletePriceEntry(id: string): PartPriceEntry[] {
  try {
    const raw = localStorage.getItem(PRICING_STORAGE_KEY);
    const customList: PartPriceEntry[] = raw ? JSON.parse(raw) : [];
    const updatedCustom = customList.filter(p => p.id !== id);
    localStorage.setItem(PRICING_STORAGE_KEY, JSON.stringify(updatedCustom));
  } catch {}
  return loadPricingDatabase();
}

export function findMatchingPrices(
  brand?: string,
  model?: string,
  engine?: string,
  wilaya?: string
): PartPriceEntry[] {
  const all = loadPricingDatabase();
  const b = (brand || '').trim().toLowerCase();
  const m = (model || '').trim().toLowerCase();
  const e = (engine || '').trim().toLowerCase();
  const w = (wilaya || '').trim().toLowerCase();

  return all
    .map(item => {
      let score = 0;
      if (b && item.make.toLowerCase().includes(b)) score += 3;
      if (m && item.model.toLowerCase().includes(m)) score += 2;
      if (e && item.engine.toLowerCase().includes(e)) score += 2;
      if (w && item.wilaya.toLowerCase().includes(w)) score += 1;
      return { item, score };
    })
    .filter(x => (!b && !m && !e) || x.score > 0)
    .sort((a, b2) => b2.score - a.score)
    .map(x => x.item);
}
