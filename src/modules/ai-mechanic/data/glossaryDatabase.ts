import { GlossaryTerm } from '../types';

const GLOSSARY_STORAGE_KEY = 'ai_mechanic_dz_glossary_v1';

export const BUILTIN_GLOSSARY: GlossaryTerm[] = [
  {
    id: 'cat',
    darija: 'كاتليزار',
    arabicName: 'المحول الحفاز (دبة البيئة)',
    frenchTechnical: 'Catalyseur / Pot catalytique',
    wilayaVariants: { 'العاصمة': 'كاتليزار / كاطا', 'وهران': 'كاتاليزور', 'سطيف': 'كاتليزار / ساشا تاع الشاكمو' },
    relatedSystems: ['الانبعاثات والعادم'],
    obdPids: ['P0420', 'P0421', '0114/0115 (سوند لامبدا)'],
    notes: 'تنقية غازات العادم. انسداده يخنق العزم ويسخن السيارة؛ تفريغه يشعل مصباح Check Engine (P0420).',
  },
  {
    id: 'thermostat',
    darija: 'تيرموسطا',
    arabicName: 'منظم حرارة سائل التبريد (الثيرموستات)',
    frenchTechnical: 'Thermostat (Calorstat)',
    wilayaVariants: { 'العاصمة': 'تيرموسطا', 'وهران': 'كالورسطا / تيرموسطا', 'سطيف': 'تيرموسطا' },
    relatedSystems: ['التبريد'],
    obdPids: ['0105 (حرارة التبريد)', 'P0128', 'P0125', 'P0116'],
    notes: 'يثبت حرارة المحرك حول 85-95°م. نزعها يسبب استهلاكاً زائداً وتآكل المحرك بالبرودة.',
  },
  {
    id: 'water_pump',
    darija: 'بومبو / بومبا أو',
    arabicName: 'مضخة سائل التبريد / مضخة الماء',
    frenchTechnical: 'Pompe à eau',
    wilayaVariants: { 'العاصمة': 'بومبا أو / بومبو', 'وهران': 'بومبا دلو / بومبا أو', 'سطيف': 'بومبا أو / بومبو' },
    relatedSystems: ['التبريد'],
    obdPids: ['0105 (ارتفاع الحرارة عند الوقوف/السير)'],
    notes: 'تدفع ماء التبريد داخل المحرك والريدياتور. تُبدل عادة مع كيت ديستريبيسيو (تلفها قد يكسر الكوروا).',
  },
  {
    id: 'hp_pump',
    darija: 'بومبا غازوال / بومبا أوط بريسيو',
    arabicName: 'مضخة الوقود ذات الضغط العالي',
    frenchTechnical: 'Pompe haute pression (Pompe HP)',
    wilayaVariants: { 'العاصمة': 'بومبا HP', 'وهران': 'بومبا غازوال / بومبا ديزل', 'سطيف': 'بومبا غازوال' },
    relatedSystems: ['حقن الوقود'],
    obdPids: ['P0087', 'P0088', 'P0191', '0123 (ضغط الرامب)'],
    notes: 'ترفع ضغط الوقود في سكة الحاقنات. وجود برادة حديد (Limaille) يعني تلفاً يمتد للإنجيكتورات.',
  },
  {
    id: 'starter',
    darija: 'ديمارار',
    arabicName: 'بادئ التشغيل (السلف)',
    frenchTechnical: 'Démarreur',
    wilayaVariants: { 'العاصمة': 'ديمارار', 'وهران': 'ديمارور / ديمارار', 'قسنطينة': 'ديمارار' },
    relatedSystems: ['الكهرباء والشحن'],
    obdPids: ['P0615', 'ATRV (هبوط جهد البطارية عند التشغيل)'],
    notes: 'يدور المحرك عند التدوير بالمفتاح. تأكد من شحن البطارية وأصابعها قبل اتهام الديمارار.',
  },
  {
    id: 'carburetor',
    darija: 'كاربيراتور',
    arabicName: 'المكربن (في السيارات القديمة) / يُخلط أحياناً مع البابييو',
    frenchTechnical: 'Carburateur',
    wilayaVariants: { 'كل الولايات': 'كاربيراتور (أحياناً يطلقها البعض خطأً على البابييو)' },
    relatedSystems: ['السحب والوقود'],
    obdPids: ['غير موجود في سيارات الحقن الإلكتروني الحديثة (OBD-II)'],
    notes: 'السيارات المصنعة بعد 1998 تعتمد على البخاخات + البابييو ولا تحتوي كاربيراتور ميكانيكياً.',
  },
  {
    id: 'turbo',
    darija: 'تيربو',
    arabicName: 'الشاحن التوربيني',
    frenchTechnical: 'Turbocompresseur',
    wilayaVariants: { 'العاصمة': 'تيربو', 'وهران': 'توربو', 'سطيف': 'تيربو' },
    relatedSystems: ['الشحن والتيربو'],
    obdPids: ['P0299', 'P0234', '010B (MAP ضغط السحب)'],
    notes: 'يرفع عزم المحرك بضغط الهواء. تصفير حاد أو دخان أزرق أو زيت زائد في الدوريت علامة فحص عاجل.',
  },
  {
    id: 'coil',
    darija: 'لابوبين',
    arabicName: 'ملف الإشعال (الكويل)',
    frenchTechnical: 'Bobine d\'allumage',
    wilayaVariants: { 'العاصمة': 'لابوبين', 'وهران': 'بوبينا', 'قسنطينة': 'لابوبين' },
    relatedSystems: ['الإشعال والمحرك'],
    obdPids: ['P0300', 'P0301-P0304', 'P0351-P0354'],
    notes: 'تحول تيار البطارية إلى شرارة عالية للبوجيات. تلفها يسبب اهتزازاً واضحاً وتقطع المحرك.',
  },
  {
    id: 'clutch',
    darija: 'أمبرياج',
    arabicName: 'منظومة القابض (الكلتش)',
    frenchTechnical: 'Kit d\'embrayage',
    wilayaVariants: { 'العاصمة': 'أمبرياج / لومبرياج', 'وهران': 'لمبرياج', 'سطيف': 'لامبرياج' },
    relatedSystems: ['علبة السرعة (ميكانيكي)'],
    obdPids: ['لا يُقرأ تآكله بـ OBD-II (ما عدا كونتاكتور الدواسة P0830)'],
    notes: 'ملاحظة تقنية: تآكل الأمبرياج عطل ميكانيكي بحت يُفحص بالانزلاق وثقل الدواسة وليس عبر حساس OBD.',
  },
  {
    id: 'clutch_disc',
    darija: 'ديسك (ديسك أمبرياج)',
    arabicName: 'قرص الاحتكاك للقابض',
    frenchTechnical: 'Disque d\'embrayage',
    wilayaVariants: { 'كل الولايات': 'ديسك' },
    relatedSystems: ['علبة السرعة (ميكانيكي)'],
    obdPids: ['عطل ميكانيكي لا يكشفه جهاز السكانير مباشرة'],
    notes: 'عند التآكل يرتفع RPM بسرعة دون تسارع السيارة عند الضغط في السرعة الرابعة أو الخامسة.',
  },
  {
    id: 'pressure_plate',
    darija: 'بلاطو',
    arabicName: 'الصحن الضاغط للقابض',
    frenchTechnical: 'Mécanisme d\'embrayage (Plateau)',
    wilayaVariants: { 'العاصمة': 'بلاطو', 'وهران': 'ميكانيزم / بلاطو', 'سطيف': 'بلاطو' },
    relatedSystems: ['علبة السرعة (ميكانيكي)'],
    obdPids: ['عطل ميكانيكي لا يكشفه OBD'],
    notes: 'يُغير غالباً كطقم كامل (ديسك + بلاطو + بيطي) لخفض تكلفة تكرار فتح البواط.',
  },
  {
    id: 'spark_plug',
    darija: 'بوجي',
    arabicName: 'شمعة الإشعال (بنزين) / شمعة التسخين (ديزل)',
    frenchTechnical: 'Bougie d\'allumage / Bougie de préchauffage',
    wilayaVariants: { 'كل الولايات': 'بوجي / لي بوجي' },
    relatedSystems: ['الإشعال والمحرك'],
    obdPids: ['P0300-P0304 (بنزين)', 'P0380 / P0671-P0674 (ديزل)'],
    notes: 'تأخر استبدال البوجيات يتلف لابوبين ويرفع استهلاك البنزين.',
  },
  {
    id: 'injector',
    darija: 'إنجكتور',
    arabicName: 'بخاخ الوقود / الحاقن',
    frenchTechnical: 'Injecteur de carburant',
    wilayaVariants: { 'العاصمة': 'إنجكتور', 'وهران': 'إنجيكتور / لانجيكتور', 'عنابة': 'إنجكتور' },
    relatedSystems: ['حقن الوقود'],
    obdPids: ['P0201-P0204', 'P0263-P0272', '0106/0107 Fuel Trim'],
    notes: 'في محركات الديزل Common Rail يتم فحصه باختبار الراجع (Test retour injecteurs).',
  },
  {
    id: 'suspension',
    darija: 'سيسبونسيو / لافونطران',
    arabicName: 'نظام التعليق الأمامي والخلفي',
    frenchTechnical: 'Suspension / Train avant (Triangles, Rotules, Amortisseurs)',
    wilayaVariants: { 'العاصمة': 'سيسبونسيو / أفون طران', 'وهران': 'طران أفو / سيسبونسيو', 'سطيف': 'لاسيسبونسيو' },
    relatedSystems: ['التعليق والمحاور (ميكانيكي)'],
    obdPids: ['ميكانيكي بحت — لا يُشخص بأكواد OBD2 العادية'],
    notes: 'الأصوات والطقطقة في المطبات تفحص عند اختصاصي الطيران/لاسيسبونسيو على الرافعة.',
  },
  {
    id: 'throttle',
    darija: 'بابيو',
    arabicName: 'صمام الخانق الإلكتروني (الثروتل)',
    frenchTechnical: 'Boîtier papillon motorisé',
    wilayaVariants: { 'العاصمة': 'بابييو', 'وهران': 'بابيون / كور بابيون', 'قسنطينة': 'بابيو' },
    relatedSystems: ['السحب والوقود'],
    obdPids: ['0111 (Throttle %)', 'P0120-P0122', 'P0638', 'P0505-P0507'],
    notes: 'اتساخه يجعل الرولونتي يرتعش. بعد تنظيفه غالباً يحتاج برمجة/تهيئة بالسكانير.',
  },
  {
    id: 'maf',
    darija: 'ديبيمتر',
    arabicName: 'حساس تدفق الهواء الكتلي',
    frenchTechnical: 'Débitmètre d\'air massique (MAF)',
    wilayaVariants: { 'العاصمة': 'ديبيمتر', 'وهران': 'ديبيماتر / كابتور ريح', 'سطيف': 'ديبيمتر' },
    relatedSystems: ['السحب والوقود'],
    obdPids: ['0110 (MAF g/s)', 'P0100-P0103'],
    notes: 'يقيس كتلة الهواء الداخل. تنظيفه يكون ببخاخ إلكترونيات خاص فقط ودون لمس السلك الحساس.',
  },
  {
    id: 'ckp',
    darija: 'كابتور فيلبروكان / بي أم أش',
    arabicName: 'حساس موضع عمود المرفق',
    frenchTechnical: 'Capteur position vilebrequin (Capteur PMH)',
    wilayaVariants: { 'العاصمة': 'كابتور PMH / فيلبروكان', 'وهران': 'كابتور فيلبروكا / PMH', 'سطيف': 'كابتور PMH' },
    relatedSystems: ['الإشعال والمحرك'],
    obdPids: ['010C (RPM)', 'P0335', 'P0336'],
    notes: 'إذا انطفأت السيارة وهي ساخنة وتدور دون اشتغال مع بقاء عداد RPM عند 0 فغالباً المشكل منه.',
  },
  {
    id: 'cmp',
    darija: 'كابتور آربر آ كام',
    arabicName: 'حساس عمود الكامات',
    frenchTechnical: 'Capteur position arbre à cames (AAC / CMP)',
    wilayaVariants: { 'كل الولايات': 'كابتور آربر آ كام / AAC' },
    relatedSystems: ['الإشعال والمحرك'],
    obdPids: ['P0340', 'P0341', 'P0016'],
    notes: 'ينسق التوقيت مع حساس الكرنك. إذا ظهر مع P0016 افحص استقامة الشان قبل التبديل.',
  },
  {
    id: 'egr',
    darija: 'فان أو جي آر (EGR)',
    arabicName: 'صمام إعادة تدوير غازات العادم',
    frenchTechnical: 'Vanne EGR (Recirculation des gaz d\'échappement)',
    wilayaVariants: { 'كل الولايات': 'فان EGR / أو جي آر' },
    relatedSystems: ['الانبعاثات والعادم'],
    obdPids: ['P0400', 'P0401', 'P0402', 'P0403'],
    notes: 'كثرة السير داخل المدن تسد الفان بالسخام في سيارات الديزل فتفقد العزم وتطلق دخاناً أسود.',
  },
  {
    id: 'fap',
    darija: 'فاب / فيلتر آ بارتيكول',
    arabicName: 'مرشح الجسيمات الديزل',
    frenchTechnical: 'Filtre à particules (FAP / DPF)',
    wilayaVariants: { 'كل الولايات': 'الفاب (FAP)' },
    relatedSystems: ['العادم ديزل FAP'],
    obdPids: ['P2002', 'P2452', 'P2453', 'P2463'],
    notes: 'يتطلب زيت محرك بمواصفة Low SAPS وقيادة دورية على الطريق السريع للقيام بالتنظيف الحراري.',
  },
  {
    id: 'lambda',
    darija: 'سوند لامبدا',
    arabicName: 'حساس الأكسجين',
    frenchTechnical: 'Sonde à oxygène / Sonde Lambda',
    wilayaVariants: { 'العاصمة': 'سوند لامبدا / سوندا', 'وهران': 'سوند أوكسجين / لامبدا', 'سطيف': 'سوند لامبدا' },
    relatedSystems: ['الوقود والانبعاثات'],
    obdPids: ['0114 / 0115 (O2 Voltage)', '0106 / 0107 Fuel Trim', 'P0130-P0141'],
    notes: 'الأولى تضبط كمية البنزين (المزيج) والثانية تراقب سلامة الكاتليزار.',
  },
  {
    id: 'alternator',
    darija: 'ألتيرناتور',
    arabicName: 'مولد الكهرباء (الدينامو)',
    frenchTechnical: 'Alternateur',
    wilayaVariants: { 'كل الولايات': 'ألتيرناتور' },
    relatedSystems: ['الكهرباء والشحن'],
    obdPids: ['ATRV / 0142 (المثالي 13.7V - 14.5V والمحرك شغال)', 'P0562', 'P0563'],
    notes: 'إذا نزل الجهد تحت 13.0V أثناء تشغيل المحرك والأنوار فالشحن ضعيف.',
  },
  {
    id: 'radiator',
    darija: 'ريدياتور',
    arabicName: 'مبرد سائل التبريد (الرديتر)',
    frenchTechnical: 'Radiateur de refroidissement',
    wilayaVariants: { 'العاصمة': 'ريدياتور', 'وهران': 'رادياتور', 'سطيف': 'ريدياتور' },
    relatedSystems: ['التبريد'],
    obdPids: ['0105 (Coolant Temp)', 'P0480'],
    notes: 'استخدام ماء الحنفية يسبب الكلس والصدأ ويسد قنواته. استعمل ماء تبريد أصلي (Glaciol).',
  },
  {
    id: 'ect',
    darija: 'سوند سخانة / مونو سخانة',
    arabicName: 'حساس حرارة سائل التبريد',
    frenchTechnical: 'Sonde de température liquide de refroidissement (ECT)',
    wilayaVariants: { 'العاصمة': 'سوند سخانة', 'وهران': 'مونو شوف / سوند طومبيراتير', 'سطيف': 'سوند السخانة' },
    relatedSystems: ['التبريد'],
    obdPids: ['0105 (Coolant °C)', 'P0115-P0118'],
    notes: 'قراءته الخاطئة تمنع تشغيل المروحة في الوقت الصحيح أو ترفع استهلاك الوقود صباحاً.',
  },
];

export function loadGlossary(): GlossaryTerm[] {
  try {
    const raw = localStorage.getItem(GLOSSARY_STORAGE_KEY);
    if (!raw) return BUILTIN_GLOSSARY;
    const custom: GlossaryTerm[] = JSON.parse(raw);
    if (!Array.isArray(custom)) return BUILTIN_GLOSSARY;
    const customIds = new Set(custom.map(c => c.id));
    return [...custom, ...BUILTIN_GLOSSARY.filter(b => !customIds.has(b.id))];
  } catch {
    return BUILTIN_GLOSSARY;
  }
}

export function saveGlossaryTerm(term: GlossaryTerm): GlossaryTerm[] {
  let customList: GlossaryTerm[] = [];
  try {
    const raw = localStorage.getItem(GLOSSARY_STORAGE_KEY);
    customList = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(customList)) customList = [];
  } catch {
    customList = [];
  }
  const updatedCustom = [
    { ...term, isCustom: true },
    ...customList.filter(t => t.id !== term.id),
  ];
  try {
    localStorage.setItem(GLOSSARY_STORAGE_KEY, JSON.stringify(updatedCustom));
  } catch {}
  return loadGlossary();
}

export function deleteGlossaryTerm(id: string): GlossaryTerm[] {
  try {
    const raw = localStorage.getItem(GLOSSARY_STORAGE_KEY);
    const customList: GlossaryTerm[] = raw ? JSON.parse(raw) : [];
    const updatedCustom = customList.filter(t => t.id !== id);
    localStorage.setItem(GLOSSARY_STORAGE_KEY, JSON.stringify(updatedCustom));
  } catch {}
  return loadGlossary();
}
