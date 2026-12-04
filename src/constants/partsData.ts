import { PartCategory, SellerAccountType, PartCondition, VehicleCompatibility } from '../types/parts';

export const PART_CATEGORIES: PartCategory[] = [
  {
    id: 'engines',
    nameAr: 'المحركات وملحقاتها',
    nameFr: 'Moteurs & Accessoires',
    descriptionAr: 'محركات كاملة، كيلاس، توربو، انجكتورات، بومبة غازوال',
    descriptionFr: 'Moteurs complets, culasses, turbo, injecteurs, pompes',
    iconName: 'Cog',
    order: 1,
  },
  {
    id: 'gearbox_clutch',
    nameAr: 'علب السرعة والدبرياج',
    nameFr: 'Boîtes de vitesse & Embrayage',
    descriptionAr: 'بواط فيتاس، كيت دبرياج، فولون موتور، كاردون',
    descriptionFr: 'Boîtes manuelles/auto, kits embrayage, volant moteur, cardans',
    iconName: 'Settings2',
    order: 2,
  },
  {
    id: 'brakes',
    nameAr: 'نظام الفرامل',
    nameFr: 'Système de Freinage',
    descriptionAr: 'بلاكات، ديسك فران، إتريي، بلوك ABS، ماستر سيلاندر',
    descriptionFr: 'Plaquettes, disques, étriers, bloc ABS, maître-cylindre',
    iconName: 'Disc',
    order: 3,
  },
  {
    id: 'suspension_steering',
    nameAr: 'نظام التعليق والتوجيه',
    nameFr: 'Suspension & Direction',
    descriptionAr: 'أمورتيسور، تريونغل، كرومايير، روتيل، بيلت',
    descriptionFr: 'Amortisseurs, triangles, crémaillères, rotules, biellettes',
    iconName: 'Compass',
    order: 4,
  },
  {
    id: 'electrical_sensors',
    nameAr: 'الكهرباء والإلكترونيات والحساسات',
    nameFr: 'Électricité, Électronique & Capteurs',
    descriptionAr: 'ميموار ECU، التيرناتور، ديمارور، كابتورات، بطاريات',
    descriptionFr: 'Calculateurs ECU, alternateurs, démarreurs, capteurs, batteries',
    iconName: 'Cpu',
    order: 5,
  },
  {
    id: 'cooling_ac',
    nameAr: 'التبريد والتكييف',
    nameFr: 'Refroidissement & Climatisation',
    descriptionAr: 'رادياتور، كومبريسور كليم، بومبا أُو، فونتيلاتور',
    descriptionFr: 'Radiateurs, compresseurs clim, pompes à eau, ventilateurs',
    iconName: 'Snowflake',
    order: 6,
  },
  {
    id: 'body_doors_glass',
    nameAr: 'الهيكل الخارجي والأبواب والزجاج',
    nameFr: 'Carrosserie, Portes & Vitres',
    descriptionAr: 'أبواب، بارشوك، كابو، لال، زجاج أمامي ومرايا',
    descriptionFr: 'Portières, pare-chocs, capots, ailes, pare-brise, rétroviseurs',
    iconName: 'Shield',
    order: 7,
  },
  {
    id: 'lighting',
    nameAr: 'المصابيح والإنارة',
    nameFr: 'Éclairage & Optiques',
    descriptionAr: 'فار أمامي، ستوب خلفي، كاش أنتي برويار، ليد وزينون',
    descriptionFr: 'Phares avant, feux arrière, antibrouillards, LED/Xénon',
    iconName: 'Lightbulb',
    order: 8,
  },
  {
    id: 'wheels_tires',
    nameAr: 'العجلات والإطارات',
    nameFr: 'Roues, Jantes & Pneus',
    descriptionAr: 'بنو جديد ومستعمل، جانت ألياج، إكسسوارات العجلات',
    descriptionFr: 'Pneus neufs/occasion, jantes alliage, boulonnerie',
    iconName: 'CircleDot',
    order: 9,
  },
  {
    id: 'filters_oils_belts',
    nameAr: 'الفلاتر والزيوت والسيور',
    nameFr: 'Filtres, Huiles & Courroies',
    descriptionAr: 'شين ديستريبيسيون، فلترات زيت وهواء، زيوت أصلية',
    descriptionFr: 'Kits distribution, courroies, filtres, huiles moteur/boîte',
    iconName: 'Droplets',
    order: 10,
  },
  {
    id: 'interior_accessories',
    nameAr: 'القطع الداخلية والإكسسوارات',
    nameFr: 'Intérieur & Accessoires',
    descriptionAr: 'كراسي، طابلو دو بور، كونتور، فولو، إكسسوارات داخلية',
    descriptionFr: 'Sièges, tableaux de bord, compteurs, volants, accessoires',
    iconName: 'Armchair',
    order: 11,
  },
  {
    id: 'small_misc',
    nameAr: 'القطع الصغيرة والمتنوعة',
    nameFr: 'Petites pièces & Divers',
    descriptionAr: 'بولونات، كابلات، جوين، أقفال، قطع نادرة ومتنوعة',
    descriptionFr: 'Visserie, câbles, joints, serrures et pièces diverses',
    iconName: 'Wrench',
    order: 12,
  },
];

export const SELLER_ACCOUNT_TYPES: {
  id: SellerAccountType;
  labelAr: string;
  labelFr: string;
  isBusiness: boolean;
  descAr: string;
}[] = [
  {
    id: 'individual',
    labelAr: 'بائع فردي',
    labelFr: 'Particulier',
    isBusiness: false,
    descAr: 'بيع قطع شخصية أو زائدة عن الحاجة',
  },
  {
    id: 'parts_shop',
    labelAr: 'محل قطع غيار',
    labelFr: 'Magasin Pièces Auto',
    isBusiness: true,
    descAr: 'محل تجاري متخصص في بيع قطع الغيار',
  },
  {
    id: 'wholesale_retail',
    labelAr: 'تاجر جملة وتجزئة',
    labelFr: 'Grossiste & Détaillant',
    isBusiness: true,
    descAr: 'بيع بالجملة والتجزئة للورشات والمحلات',
  },
  {
    id: 'car_dismantler',
    labelAr: 'محل تفكيك السيارات (لاكاس)',
    labelFr: 'Casse Automobile',
    isBusiness: true,
    descAr: 'قطع أصلية مستعملة مفككة من السيارات',
  },
  {
    id: 'importer_distributor',
    labelAr: 'مستورد وموزع معتمد',
    labelFr: 'Importateur & Distributeur',
    isBusiness: true,
    descAr: 'استيراد وتوزيع قطع أصلية وبديلة بالضمان',
  },
];

export const PART_CONDITIONS: {
  value: PartCondition;
  labelFr: string;
  group: 'جديد' | 'مستعمل' | 'مجدد';
  origin: 'أصلي' | 'بديل';
}[] = [
  { value: 'جديد أصلي', labelFr: 'Neuf Origine (OEM)', group: 'جديد', origin: 'أصلي' },
  { value: 'جديد بديل', labelFr: 'Neuf Adaptable / Aftermarket', group: 'جديد', origin: 'بديل' },
  { value: 'مستعمل', labelFr: 'Occasion (Casse / Import)', group: 'مستعمل', origin: 'أصلي' },
  { value: 'مجدد', labelFr: 'Reconditionné / Révisé', group: 'مجدد', origin: 'أصلي' },
];

export const PART_ENGINE_TYPES = [
  '1.5 dCi',
  '1.6 HDi',
  '1.4 HDi',
  '2.0 HDi',
  '2.0 TDI',
  '1.9 TDI',
  '1.6 TDI',
  '1.2 Essence',
  '1.2 TCe',
  '1.2 PureTech',
  '1.4 Essence',
  '1.6 Essence',
  '1.6 MPI / CRDi',
  '1.3 VVT-i',
  '1.4 D-4D',
  '1.0 / 1.1',
  'GPL / غاز',
  'كهربائي / هجين',
  'عام / متعدد',
];

export const QUALITY_GRADES = [
  'أصلي درجة أولى (Origine 1er choix)',
  'ممتاز / نظيف جداً (État neuf)',
  'جيد ومفحوص (Testé & fonctionnel)',
  'بديل ممتاز (Adaptable haute qualité)',
  'اقتصادي (Économique)',
];

// Coordinates of the 58 Algerian Wilayas for real Haversine distance filtering & interactive map
export const WILAYA_COORDS: Record<string, { lat: number; lng: number; code: string }> = {
  'أدرار': { lat: 27.8742, lng: -0.2939, code: '01' },
  'الشلف': { lat: 36.1653, lng: 1.3345, code: '02' },
  'الأغواط': { lat: 33.8000, lng: 2.8651, code: '03' },
  'أم البواقي': { lat: 35.8754, lng: 7.1135, code: '04' },
  'باتنة': { lat: 35.5559, lng: 6.1741, code: '05' },
  'بجاية': { lat: 36.7509, lng: 5.0567, code: '06' },
  'بسكرة': { lat: 34.8481, lng: 5.7248, code: '07' },
  'بشار': { lat: 31.6167, lng: -2.2167, code: '08' },
  'البليدة': { lat: 36.4700, lng: 2.8277, code: '09' },
  'البويرة': { lat: 36.3749, lng: 3.9020, code: '10' },
  'تمنراست': { lat: 22.7850, lng: 5.5228, code: '11' },
  'تبسة': { lat: 35.4042, lng: 8.1242, code: '12' },
  'تلمسان': { lat: 34.8783, lng: -1.3150, code: '13' },
  'تيارت': { lat: 35.3710, lng: 1.3170, code: '14' },
  'تيزي وزو': { lat: 36.7118, lng: 4.0459, code: '15' },
  'الجزائر': { lat: 36.7538, lng: 3.0588, code: '16' },
  'الجلفة': { lat: 34.6728, lng: 3.2630, code: '17' },
  'جيجل': { lat: 36.8205, lng: 5.7667, code: '18' },
  'سطيف': { lat: 36.1898, lng: 5.4108, code: '19' },
  'سعيدة': { lat: 34.8303, lng: 0.1517, code: '20' },
  'سكيكدة': { lat: 36.8762, lng: 6.9092, code: '21' },
  'سيدي بلعباس': { lat: 35.1899, lng: -0.6309, code: '22' },
  'عنابة': { lat: 36.9000, lng: 7.7667, code: '23' },
  'قالمة': { lat: 36.4621, lng: 7.4261, code: '24' },
  'قسنطينة': { lat: 36.3650, lng: 6.6147, code: '25' },
  'المدية': { lat: 36.2642, lng: 2.7539, code: '26' },
  'مستغانم': { lat: 35.9311, lng: 0.0892, code: '27' },
  'المسيلة': { lat: 35.7058, lng: 4.5419, code: '28' },
  'معسكر': { lat: 35.3966, lng: 0.1403, code: '29' },
  'ورقلة': { lat: 31.9493, lng: 5.3250, code: '30' },
  'وهران': { lat: 35.6971, lng: -0.6308, code: '31' },
  'البيض': { lat: 33.6832, lng: 1.0193, code: '32' },
  'إليزي': { lat: 26.4833, lng: 8.4667, code: '33' },
  'برج بوعريريج': { lat: 36.0732, lng: 4.7611, code: '34' },
  'بومرداس': { lat: 36.7664, lng: 3.4772, code: '35' },
  'الطارف': { lat: 36.7672, lng: 8.3138, code: '36' },
  'تندوف': { lat: 27.6711, lng: -8.1474, code: '37' },
  'تيسمسيلت': { lat: 35.6072, lng: 1.8108, code: '38' },
  'الوادي': { lat: 33.3561, lng: 6.8632, code: '39' },
  'خنشلة': { lat: 35.4358, lng: 7.1433, code: '40' },
  'سوق أهراس': { lat: 36.2864, lng: 7.9511, code: '41' },
  'تيبازة': { lat: 36.5897, lng: 2.4475, code: '42' },
  'ميلة': { lat: 36.4503, lng: 6.2644, code: '43' },
  'عين الدفلى': { lat: 36.2641, lng: 1.9679, code: '44' },
  'النعامة': { lat: 33.2667, lng: -0.3167, code: '45' },
  'عين تموشنت': { lat: 35.2975, lng: -1.1404, code: '46' },
  'غرداية': { lat: 32.4909, lng: 3.6735, code: '47' },
  'غليزان': { lat: 35.7373, lng: 0.5560, code: '48' },
  'تيميمون': { lat: 29.2639, lng: 0.2309, code: '49' },
  'برج باجي مختار': { lat: 21.3278, lng: 0.9542, code: '50' },
  'أولاد جلال': { lat: 34.4333, lng: 5.0667, code: '51' },
  'بني عباس': { lat: 30.1322, lng: -2.1669, code: '52' },
  'عين صالح': { lat: 27.1935, lng: 2.4607, code: '53' },
  'عين قزام': { lat: 19.5667, lng: 5.7667, code: '54' },
  'تقرت': { lat: 33.1053, lng: 6.0580, code: '55' },
  'جانت': { lat: 24.5542, lng: 9.4847, code: '56' },
  'المغير': { lat: 33.9506, lng: 5.9242, code: '57' },
  'المنيعة': { lat: 30.5792, lng: 2.8792, code: '58' },
};

export function calculateWilayaDistanceKm(wilayaA?: string, wilayaB?: string): number | null {
  if (!wilayaA || !wilayaB) return null;
  const a = WILAYA_COORDS[wilayaA.trim()];
  const b = WILAYA_COORDS[wilayaB.trim()];
  if (!a || !b) return null;
  if (wilayaA.trim() === wilayaB.trim()) return 0;

  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

// Reference vehicle compatibility matrix (seed for vehicle_compatibility collection)
export const INITIAL_VEHICLE_COMPATIBILITY: VehicleCompatibility[] = [
  {
    id: 'compat_k9k_15dci',
    oemNumber: '8200796574',
    partName: 'محرك كامل / بلوك 1.5 dCi (K9K)',
    categoryId: 'engines',
    brand: 'Renault',
    model: 'Clio 4',
    yearFrom: 2012,
    yearTo: 2020,
    engineType: '1.5 dCi',
    engineCapacity: '1461 cc',
    notes: 'يتوافق أيضاً مع Renault Clio 3، Dacia Sandero/Stepway، Dacia Duster، و Renault Megane 3 (حسب كود البومبة وECU).',
  },
  {
    id: 'compat_dv6_16hdi',
    oemNumber: '1607556780',
    partName: 'محرك / توربو 1.6 HDi (DV6)',
    categoryId: 'engines',
    brand: 'Peugeot',
    model: '208',
    yearFrom: 2012,
    yearTo: 2020,
    engineType: '1.6 HDi',
    engineCapacity: '1560 cc',
    notes: 'يركب على Peugeot 208، 301، 308، Partner و Citroen C-Elysee / Berlingo.',
  },
  {
    id: 'compat_golf7_20tdi',
    oemNumber: '04L100034M',
    partName: 'محرك / علبة سرعة 2.0 TDI',
    categoryId: 'engines',
    brand: 'Volkswagen',
    model: 'Golf 7',
    yearFrom: 2013,
    yearTo: 2020,
    engineType: '2.0 TDI',
    engineCapacity: '1968 cc',
    notes: 'متوافق مع Golf 7، Passat B8، Seat Leon 3، و Skoda Octavia A7.',
  },
  {
    id: 'compat_symbol_12',
    oemNumber: '7701477092',
    partName: 'كيت دبرياج / بواط فيتاس 1.2 16V',
    categoryId: 'gearbox_clutch',
    brand: 'Renault',
    model: 'Symbol',
    yearFrom: 2010,
    yearTo: 2021,
    engineType: '1.2 Essence',
    engineCapacity: '1149 cc',
    notes: 'متوافق مع Symbol و Clio 2/3/4 و Dacia Logan 1.2 16V (محرك D4F).',
  },
  {
    id: 'compat_accent_brakes',
    oemNumber: '58101-1RA00',
    partName: 'بلاكات وديسك فران أمامي',
    categoryId: 'brakes',
    brand: 'Hyundai',
    model: 'Accent',
    yearFrom: 2011,
    yearTo: 2021,
    engineType: '1.4 Essence',
    engineCapacity: '1396 cc',
    notes: 'يركب على Hyundai Accent RB و Kia Rio الجيل الثالث/الرابع.',
  },
];

export const PARTS_UI_TEXT = {
  ar: {
    brandTitle: 'سوق قطع الغيار MARKET AUTO DZ',
    subtitle: 'السوق الجزائري المتخصص لبيع وشراء قطع غيار السيارات الأصلية والمستعملة',
    carsMarketBtn: 'سوق السيارات',
    partsMarketBtn: 'سوق قطع الغيار MARKET AUTO DZ',
    postPart: 'نشر قطعة غيار',
    browseParts: 'تصفح القطع',
    shopsMap: 'خريطة المحلات والبائعين',
    requestsTab: 'طلب قطعة غير متوفرة',
    favoritesTab: 'المفضلة',
    messagesTab: 'رسائل القطع',
    sellerAccountTab: 'حساب البائع / المحل',
    searchPlaceholder: 'مثال: نحتاج موتور 1.5 dCi تاع كليو 4 مستعمل ونظيف ما يفوتش 18 مليون وقريب لسوق أهراس',
    oemSearchPlaceholder: 'بحث برقم OEM (مثال: 8200796574)',
    noResultsTitle: 'لم يتم العثور على قطعة مطابقة في الإعلانات الحقيقية الحالية',
    requestPartCta: 'اطلب هذه القطعة الآن ليراسلَك البائعون',
    verifiedSeller: 'بائع موثق',
    warrantyAvailable: 'مع الضمان',
    callNow: 'اتصال مباشر',
    chatSeller: 'مراسلة البائع',
    comparePrices: 'مقارنة الأسعار لنفس القطعة',
    compatibilityTitle: 'التوافق مع السيارات',
    reportFakeAd: 'الإبلاغ عن إعلان وهمي',
  },
  fr: {
    brandTitle: 'Pièces Auto MARKET AUTO DZ',
    subtitle: 'Marketplace algérienne dédiée aux pièces détachées neuves, origine et occasion',
    carsMarketBtn: 'Marché Voitures',
    partsMarketBtn: 'Pièces Auto MARKET AUTO DZ',
    postPart: 'Publier une pièce',
    browseParts: 'Catalogue Pièces',
    shopsMap: 'Carte des Magasins & Casses',
    requestsTab: 'Demander une pièce',
    favoritesTab: 'Favoris',
    messagesTab: 'Messages Pièces',
    sellerAccountTab: 'Compte Vendeur / Pro',
    searchPlaceholder: 'Ex: Moteur 1.5 dCi Clio 4 occasion propre moins de 18M près de Souk Ahras',
    oemSearchPlaceholder: 'Recherche par réf. OEM (ex: 8200796574)',
    noResultsTitle: 'Aucune pièce correspondante trouvée dans les annonces réelles',
    requestPartCta: 'Publier une demande de pièce introuvable',
    verifiedSeller: 'Vendeur Vérifié',
    warrantyAvailable: 'Sous Garantie',
    callNow: 'Appeler',
    chatSeller: 'Contacter',
    comparePrices: 'Comparateur de prix entre vendeurs',
    compatibilityTitle: 'Compatibilité véhicules',
    reportFakeAd: 'Signaler cette annonce',
  },
} as const;
