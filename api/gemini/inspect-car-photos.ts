import { GoogleGenAI, Type } from "@google/genai";

export const maxDuration = 60;

interface BoundingBoxNormalized {
  x_min: number;
  y_min: number;
  x_max: number;
  y_max: number;
}

interface RawInspectorImageInput {
  url?: string;
  base64?: string;
  mimeType?: string;
}

interface InspectedDefect {
  id: string;
  defectNumber: number;
  imageIndex: number;
  defect_type: string;
  defect_type_ar: string;
  description: string;
  location: string;
  bounding_box: BoundingBoxNormalized | null;
  has_valid_box: boolean;
  severity: "high" | "medium" | "low";
  confidence: number;
  visual_status: "confirmed" | "suspected";
  remanufactured_or_repainted_likelihood: number;
  possibilities: Array<{ scenario: string; likelihood: number }>;
  suggested_repair: string;
  estimated_cost_dzd: number | null;
  cost_confidence_sufficient: boolean;
}

interface PerImageInspectionResult {
  imageIndex: number;
  view_type: string;
  image_quality_note: string;
  is_clean_car: boolean;
  is_engine_bay: boolean;
  condition_score: number;
  summary: string;
  paint_analysis: string;
  invalid_coordinates_count: number;
  error?: string;
  defects: InspectedDefect[];
}

function validateBoundingBox(raw: any): BoundingBoxNormalized | null {
  if (!raw || typeof raw !== "object") return null;

  const x_min = Number(raw.x_min);
  const y_min = Number(raw.y_min);
  const x_max = Number(raw.x_max);
  const y_max = Number(raw.y_max);

  if (![x_min, y_min, x_max, y_max].every((v) => Number.isFinite(v))) {
    return null;
  }

  if (x_min < 0 || y_min < 0 || x_max > 1000 || y_max > 1000) {
    return null;
  }

  const width = x_max - x_min;
  const height = y_max - y_min;

  if (width < 8 || height < 8) {
    return null;
  }

  if (width > 985 && height > 985) {
    return null;
  }

  return {
    x_min: Math.round(x_min),
    y_min: Math.round(y_min),
    x_max: Math.round(x_max),
    y_max: Math.round(y_max),
  };
}

function splitKeyList(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((k) => k.trim().replace(/^["']|["']$/g, ""))
    .filter((k) => k.length >= 10);
}

function getGeminiApiKeys(): string[] {
  const keys: string[] = [];
  const listVars = [
    process.env.GEMINI_API_KEYS,
    process.env.GEMINI_API_KEY,
    process.env.VITE_GEMINI_API_KEYS,
    process.env.VITE_GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
    process.env.GOOGLE_API_KEYS,
  ];
  for (const val of listVars) {
    if (typeof val === "string" && val.trim()) {
      keys.push(...splitKeyList(val));
    }
  }
  for (const [key, value] of Object.entries(process.env)) {
    if (
      typeof value === "string" &&
      value.trim() &&
      /^(VITE_)?(GEMINI|GOOGLE)(_[A-Z0-9]+)*_?KEY[0-9_]*$/i.test(key)
    ) {
      keys.push(...splitKeyList(value));
    }
  }
  return [...new Set(keys)].filter((k) => k.length >= 10);
}

async function resolveImageToInlineData(
  item: string | RawInspectorImageInput
): Promise<{ data: string; mimeType: string } | null> {
  if (typeof item === "string") {
    if (item.startsWith("data:")) {
      const match = item.match(/^data:([^;]+);base64,(.+)$/);
      if (match) return { mimeType: match[1], data: match[2] };
    } else if (item.startsWith("http")) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetch(item, {
          signal: controller.signal,
          headers: { "User-Agent": "MarketAutoDZ-VisualInspector/1.0" },
        });
        if (!res.ok) return null;
        const mimeType = res.headers.get("content-type") || "image/jpeg";
        if (!mimeType.startsWith("image/")) return null;
        const arrBuf = await res.arrayBuffer();
        return { data: Buffer.from(arrBuf).toString("base64"), mimeType };
      } catch (err) {
        console.error("Failed to fetch image for inspection:", item, (err as any)?.message);
        return null;
      } finally {
        clearTimeout(timeout);
      }
    }
    return null;
  }

  if (item && typeof item === "object") {
    if (item.base64) {
      const raw = String(item.base64);
      if (raw.startsWith("data:")) {
        const match = raw.match(/^data:([^;]+);base64,(.+)$/);
        if (match) return { mimeType: match[1], data: match[2] };
      }
      return { data: raw, mimeType: item.mimeType || "image/jpeg" };
    }
    if (item.url && String(item.url).startsWith("http")) {
      return resolveImageToInlineData(String(item.url));
    }
  }
  return null;
}

const PER_IMAGE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    view_type: { type: Type.STRING },
    image_quality_note: { type: Type.STRING },
    is_clean_car: { type: Type.BOOLEAN },
    is_engine_bay: { type: Type.BOOLEAN },
    condition_score: { type: Type.INTEGER },
    summary: { type: Type.STRING },
    paint_analysis: { type: Type.STRING },
    defects: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          defect_type: { type: Type.STRING },
          defect_type_ar: { type: Type.STRING },
          description: { type: Type.STRING },
          location: { type: Type.STRING },
          bounding_box: {
            type: Type.OBJECT,
            properties: {
              x_min: { type: Type.INTEGER },
              y_min: { type: Type.INTEGER },
              x_max: { type: Type.INTEGER },
              y_max: { type: Type.INTEGER },
            },
            required: ["x_min", "y_min", "x_max", "y_max"],
          },
          severity: { type: Type.STRING },
          confidence: { type: Type.INTEGER },
          visual_status: { type: Type.STRING },
          remanufactured_or_repainted_likelihood: { type: Type.INTEGER },
          possibilities: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                scenario: { type: Type.STRING },
                likelihood: { type: Type.INTEGER },
              },
              required: ["scenario", "likelihood"],
            },
          },
          suggested_repair: { type: Type.STRING },
          estimated_cost_dzd: { type: Type.INTEGER },
          cost_confidence_sufficient: { type: Type.BOOLEAN },
        },
        required: [
          "defect_type",
          "defect_type_ar",
          "description",
          "location",
          "bounding_box",
          "severity",
          "confidence",
          "visual_status",
          "remanufactured_or_repainted_likelihood",
          "possibilities",
          "suggested_repair",
          "estimated_cost_dzd",
          "cost_confidence_sufficient",
        ],
      },
    },
    remanufactured_zones: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          zone_name: { type: Type.STRING },
          status: { type: Type.STRING },
          confidence: { type: Type.INTEGER },
          evidence: { type: Type.STRING },
          probabilities: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ["zone_name", "status", "confidence", "evidence", "probabilities"],
      },
    },
    engine_analysis: {
      type: Type.OBJECT,
      properties: {
        overall_status: { type: Type.STRING },
        summary: { type: Type.STRING },
        missing_parts: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              details: { type: Type.STRING },
              severity: { type: Type.STRING },
            },
            required: ["name", "details", "severity"],
          },
        },
        damaged_parts: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              details: { type: Type.STRING },
              severity: { type: Type.STRING },
            },
            required: ["name", "details", "severity"],
          },
        },
        replaced_parts: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              details: { type: Type.STRING },
              likelihood: { type: Type.STRING },
            },
            required: ["name", "details", "likelihood"],
          },
        },
        fluid_leaks: { type: Type.ARRAY, items: { type: Type.STRING } },
        estimated_engine_repair_dzd: { type: Type.INTEGER },
      },
      required: [
        "overall_status",
        "summary",
        "missing_parts",
        "damaged_parts",
        "replaced_parts",
        "fluid_leaks",
        "estimated_engine_repair_dzd",
      ],
    },
    missing_or_damaged_general: { type: Type.ARRAY, items: { type: Type.STRING } },
    buyer_checklist: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: [
    "view_type",
    "image_quality_note",
    "is_clean_car",
    "is_engine_bay",
    "condition_score",
    "summary",
    "paint_analysis",
    "defects",
    "remanufactured_zones",
    "missing_or_damaged_general",
    "buyer_checklist",
  ],
};

const SINGLE_IMAGE_SYSTEM_INSTRUCTION = `أنت خبير فحص سيارات جنائي وميكانيكي معتمد (Market Auto DZ AI Visual Car Inspector).
تقوم بفحص صورة واحدة فقط من صور السيارة بشكل مستقل ودقيق للغاية:

قواعد صارمة لا تقبل الاستثناء:
1. **عدم الخلط مع الظلال والانعكاسات**: لا تعتبر أبداً ظلال الأشجار أو المباني أو انعكاس السماء أو لمعان الطلاء الطبيعي عيباً مؤكداً. إذا كان الموضع مشبوهاً بسبب تغير خفيف في اللمعان أو زاوية التصوير، فصنّفه على أنه suspected (اشتباه فقط) وليس confirmed.
2. **تمييز الضرر المؤكد من الاشتباه**:
   - visual_status = "confirmed" فقط عندما يكون الخدش، الانبعاج، الكسر، الصدأ، الشق، التقشر، التسريب، أو القطعة الناقصة واضحاً بصرياً بما لا يدع مجالاً للشك.
   - visual_status = "suspected" عندما توجد إشارات غير قاطعة مثل فرق لون طفيف، تموج انعكاس يوحي بمعجون/صباغة، فجوة باب مشبوهة، أو قطعة قد تكون مبدلة.
3. **إحداثيات Bounding Box دقيقة (0 إلى 1000)**:
   - أرجع bounding_box بصيغة { x_min, y_min, x_max, y_max } كنسب مئوية مضروبة في 10 (من 0 إلى 1000)، حيث x_min هي الحافة اليسرى، y_min الحافة العليا، x_max الحافة اليمنى، y_max الحافة السفلى، بحيث يحيط المربع بدقة متناهية بموضع العيب داخل هذه الصورة تحديداً.
   - تأكد دائماً أن 0 <= x_min < x_max <= 1000 وأن 0 <= y_min < y_max <= 1000.
   - إذا كانت السيارة في الصورة سليمة تماماً ولا توجد أي عيوب أو مناطق مشبوهة واضحة، اجعل is_clean_car = true وأرجع defects = [] (مصفوفة فارغة تماماً — لا تخترع عيوباً غير موجودة!).
4. **أنواع العيوب المسموحة في defect_type**:
   scratch | dent | crack_break | rust | accident_damage | paint_mismatch | panel_gap | missing_part | replaced_part | engine_leak_or_fault | wear_tear
5. **مستوى الخطورة في severity**:
   high (خطير/مكلف/يؤثر على السلامة أو الهيكل) | medium (متوسط/تجميلي واضح/تعديل) | low (بسيط/سطحي)
6. **الصباغة وإعادة التصنيع والاحتمالات**:
   - اذكر كل الاحتمالات الممكنة في possibilities مع نسبة مئوية، وقدّر remanufactured_or_repainted_likelihood (0..100).
7. **فحص المحرك (إذا كانت الصورة لحجرة المحرك)**:
   - اجعل is_engine_bay = true واملأ engine_analysis بدقة: الأشياء الناقصة (missing_parts)، المعطلة أو المسربة (damaged_parts و fluid_leaks)، والمستبدلة أو غير الأصلية (replaced_parts).
   - إذا لم تكن الصورة للمحرك فاجعل is_engine_bay = false.
8. **تكلفة الإصلاح**:
   - ضع estimated_cost_dzd بالدينار الجزائري و cost_confidence_sufficient = true فقط عندما تكفي الصورة ونوع السيارة لتقدير واقعي؛ وإلا ضع estimated_cost_dzd = 0 و cost_confidence_sufficient = false.
9. **اللغة الإلزامية**:
   - يجب أن تكون جميع النصوص الوصفية (view_type, summary, paint_analysis, defect_type_ar, description, location, suggested_repair, scenarios, engine_analysis) باللغة العربية الواضحة والمفهومة حصراً.`;

async function inspectSingleImage(
  imageInput: string | RawInspectorImageInput,
  imageIndex: number,
  adContext: Record<string, any>,
  keys: string[]
): Promise<{
  result: PerImageInspectionResult;
  remanufacturedZones: any[];
  engineAnalysis: any | null;
  generalMissing: string[];
  checklist: string[];
}> {
  const inline = await resolveImageToInlineData(imageInput);
  if (!inline) {
    return {
      result: {
        imageIndex,
        view_type: "صورة غير متاحة",
        image_quality_note: "تعذر تحميل ملف الصورة من المصدر.",
        is_clean_car: false,
        is_engine_bay: false,
        condition_score: 0,
        summary: "تعذر تحميل هذه الصورة للفحص.",
        paint_analysis: "",
        invalid_coordinates_count: 0,
        error: "تعذر تحميل هذه الصورة للفحص. تحقق من الرابط أو أعد رفع الصورة.",
        defects: [],
      },
      remanufacturedZones: [],
      engineAnalysis: null,
      generalMissing: [],
      checklist: [],
    };
  }

  const promptText = `افحص هذه الصورة رقم (${imageIndex + 1}) بشكل مستقل ودقيق.
معلومات السيارة المتاحة (إن وجدت):
- العنوان: ${adContext?.title || "غير محدد"}
- الماركة والموديل: ${adContext?.brand || ""} ${adContext?.model || ""}
- السنة: ${adContext?.year || "غير محددة"}
- المحرك والوقود: ${adContext?.engine || ""} ${adContext?.fuelType || ""}
- تصريح البائع: ${adContext?.paint || "غير مذكور"}

تذكير: لا تعتبر الظلال أو انعكاس الضوء عيباً مؤكداً، ولا تخترع عيوباً إذا كانت السيارة سليمة في الصورة، وأرجع إحداثيات x_min, y_min, x_max, y_max من 0 إلى 1000 بدقة.`;

  const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
  const maxTries = Math.min(shuffledKeys.length, 3);
  const modelsToTry = [
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-2.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
  ];
  let lastError: any = null;

  for (let i = 0; i < maxTries; i++) {
    for (const modelName of modelsToTry) {
      try {
        const ai = new GoogleGenAI({
          apiKey: shuffledKeys[i],
          httpOptions: { headers: { "User-Agent": "aistudio-build" } },
        });

        const response = await ai.models.generateContent({
          model: modelName,
          contents: [
            { text: promptText },
            { inlineData: { data: inline.data, mimeType: inline.mimeType } },
          ],
          config: {
            systemInstruction: SINGLE_IMAGE_SYSTEM_INSTRUCTION,
            temperature: 0.15,
            responseMimeType: "application/json",
            responseSchema: PER_IMAGE_SCHEMA,
          },
        });

        let rawText = response.text || "";
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) rawText = jsonMatch[0];
        const parsed = JSON.parse(rawText);

        let invalidCoordsCount = 0;
        const rawDefects = Array.isArray(parsed.defects) ? parsed.defects : [];

        const defects: InspectedDefect[] = rawDefects.map((d: any, dIdx: number) => {
          const validBox = validateBoundingBox(d?.bounding_box);
          if (!validBox) invalidCoordsCount++;

          const rawStatus = String(d?.visual_status || "").toLowerCase();
          const visual_status: "confirmed" | "suspected" =
            rawStatus === "confirmed" ? "confirmed" : "suspected";

          const rawSev = String(d?.severity || "").toLowerCase();
          const severity: "high" | "medium" | "low" =
            rawSev === "high" ? "high" : rawSev === "low" ? "low" : "medium";

          const costSufficient =
            Boolean(d?.cost_confidence_sufficient) && Number(d?.estimated_cost_dzd) > 0;

          return {
            id: `img${imageIndex}_def${dIdx + 1}`,
            defectNumber: 0,
            imageIndex,
            defect_type: String(d?.defect_type || "scratch"),
            defect_type_ar: String(d?.defect_type_ar || "ملاحظة بصرية"),
            description: String(d?.description || ""),
            location: String(d?.location || "غير محدد"),
            bounding_box: validBox,
            has_valid_box: validBox !== null,
            severity,
            confidence: Math.max(10, Math.min(100, Math.round(Number(d?.confidence) || 70))),
            visual_status,
            remanufactured_or_repainted_likelihood: Math.max(
              0,
              Math.min(100, Math.round(Number(d?.remanufactured_or_repainted_likelihood) || 0))
            ),
            possibilities: Array.isArray(d?.possibilities) ? d.possibilities : [],
            suggested_repair: String(d?.suggested_repair || "فحص ميداني وتقدير عند مختص"),
            estimated_cost_dzd: costSufficient ? Math.round(Number(d.estimated_cost_dzd)) : null,
            cost_confidence_sufficient: costSufficient,
          };
        });

        const result: PerImageInspectionResult = {
          imageIndex,
          view_type: String(parsed.view_type || `صورة ${imageIndex + 1}`),
          image_quality_note: String(parsed.image_quality_note || ""),
          is_clean_car: Boolean(parsed.is_clean_car) && defects.length === 0,
          is_engine_bay: Boolean(parsed.is_engine_bay),
          condition_score: Math.max(0, Math.min(100, Math.round(Number(parsed.condition_score) || 75))),
          summary: String(parsed.summary || ""),
          paint_analysis: String(parsed.paint_analysis || ""),
          invalid_coordinates_count: invalidCoordsCount,
          defects,
        };

        return {
          result,
          remanufacturedZones: Array.isArray(parsed.remanufactured_zones)
            ? parsed.remanufactured_zones.map((z: any) => ({ ...z, imageIndex }))
            : [],
          engineAnalysis:
            parsed.is_engine_bay && parsed.engine_analysis
              ? { ...parsed.engine_analysis, imageIndex }
              : null,
          generalMissing: Array.isArray(parsed.missing_or_damaged_general)
            ? parsed.missing_or_damaged_general
            : [],
          checklist: Array.isArray(parsed.buyer_checklist) ? parsed.buyer_checklist : [],
        };
      } catch (err: any) {
        const msg = String(err?.message || "");
        console.error(`Single-image inspect error (img ${imageIndex}, key ${i}, model ${modelName}):`, msg);
        lastError = err;
        if (msg.includes("INVALID_ARGUMENT") || msg.includes('"code":400')) {
          break;
        }
      }
    }
  }

  const rawErrMsg = String(lastError?.message || "");
  let friendlyError = "تعذر تحليل الصورة عبر الخبير البصري حالياً، يرجى إعادة المحاولة.";
  if (rawErrMsg.includes("503") || rawErrMsg.includes("UNAVAILABLE")) {
    friendlyError = "خدمة الفحص تشهد ضغطاً مؤقتاً حالياً، يرجى إعادة المحاولة بعد ثوانٍ.";
  } else if (rawErrMsg.includes("429") || rawErrMsg.includes("RESOURCE_EXHAUSTED")) {
    friendlyError = "تم الوصول إلى الحد المؤقت للطلبات، يرجى الانتظار دقيقة ثم المحاولة.";
  } else if (rawErrMsg.includes("INVALID_ARGUMENT") || rawErrMsg.includes('"code":400')) {
    friendlyError = "تنسيق هذه الصورة غير صالح أو تالف، يرجى اختيار صورة أخرى واضحة.";
  }

  return {
    result: {
      imageIndex,
      view_type: `صورة ${imageIndex + 1}`,
      image_quality_note: "",
      is_clean_car: false,
      is_engine_bay: false,
      condition_score: 0,
      summary: "",
      paint_analysis: "",
      invalid_coordinates_count: 0,
      error: friendlyError,
      defects: [],
    },
    remanufacturedZones: [],
    engineAnalysis: null,
    generalMissing: [],
    checklist: [],
  };
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const keys = getGeminiApiKeys();
    if (keys.length === 0) {
      return res.status(500).json({
        error: "لم يتم العثور على مفاتيح Gemini API في إعدادات السيرفر.",
      });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const { images = [], adContext = {} } = body;
    if (!Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: "يرجى إرفاق صورة واحدة على الأقل لفحصها." });
    }

    const targetImages = images.slice(0, 8);
    const outcomes: Array<Awaited<ReturnType<typeof inspectSingleImage>>> = [];

    const BATCH_SIZE = 4;
    for (let start = 0; start < targetImages.length; start += BATCH_SIZE) {
      const batch = targetImages.slice(start, start + BATCH_SIZE);
      const batchResults = await Promise.all(
        batch.map((img, offset) => inspectSingleImage(img, start + offset, adContext, keys))
      );
      outcomes.push(...batchResults);
    }

    const perImageReports = outcomes.map((o) => o.result);
    const succeeded = perImageReports.filter((r) => !r.error);
    const failedCount = perImageReports.length - succeeded.length;

    if (succeeded.length === 0) {
      return res.status(502).json({
        error: perImageReports[0]?.error || "فشل تحليل جميع الصور عبر Gemini Vision.",
      });
    }

    let counter = 1;
    const allDefects: InspectedDefect[] = [];
    for (const imgReport of perImageReports) {
      for (const def of imgReport.defects) {
        def.defectNumber = counter++;
        allDefects.push(def);
      }
    }

    const invalidCoordinatesTotal = perImageReports.reduce(
      (sum, r) => sum + r.invalid_coordinates_count,
      0
    );

    const avgScore = Math.round(
      succeeded.reduce((sum, r) => sum + r.condition_score, 0) / succeeded.length
    );

    const confirmedCount = allDefects.filter((d) => d.visual_status === "confirmed").length;
    const suspectedCount = allDefects.filter((d) => d.visual_status === "suspected").length;

    let overallTrustLevel = "جيدة مع ملاحظات بسيطة";
    if (allDefects.length === 0) {
      overallTrustLevel = "سليمة بصرياً — لم تُرصد عيوب ظاهرة";
    } else if (allDefects.some((d) => d.severity === "high" && d.visual_status === "confirmed")) {
      overallTrustLevel = "تحتاج حذراً وفحصاً ميكانيكياً دقيقاً";
    } else if (confirmedCount === 0 && suspectedCount > 0) {
      overallTrustLevel = "اشتباه بصري فقط — يلزم تأكيد ميداني";
    }

    const engineItems = outcomes.map((o) => o.engineAnalysis).filter(Boolean);
    const missingParts = engineItems.flatMap((e: any) =>
      (e.missing_parts || []).map((m: any) => ({ ...m, imageIndex: e.imageIndex }))
    );
    const damagedParts = engineItems.flatMap((e: any) =>
      (e.damaged_parts || []).map((d: any) => ({ ...d, imageIndex: e.imageIndex }))
    );
    const replacedParts = engineItems.flatMap((e: any) =>
      (e.replaced_parts || []).map((r: any) => ({ ...r, imageIndex: e.imageIndex }))
    );
    const fluidLeaks = Array.from(new Set(engineItems.flatMap((e: any) => e.fluid_leaks || [])));
    const engineCosts = engineItems
      .map((e: any) => Number(e.estimated_engine_repair_dzd) || 0)
      .filter((n) => n > 0);

    const validDefectCosts = allDefects.map((d) => d.estimated_cost_dzd || 0).filter((n) => n > 0);
    const totalFixCost =
      validDefectCosts.length + engineCosts.length > 0
        ? validDefectCosts.reduce((a, b) => a + b, 0) + engineCosts.reduce((a, b) => a + b, 0)
        : null;

    const remanufacturedOrRepaintedZones = outcomes.flatMap((o) =>
      o.remanufacturedZones.map((z: any) => ({
        zoneName: String(z.zone_name || "منطقة"),
        status: String(z.status || "مشكوك فيها"),
        confidence: Number(z.confidence) || 70,
        evidence: String(z.evidence || ""),
        probabilities: Array.isArray(z.probabilities) ? z.probabilities : [],
        imageIndex: z.imageIndex,
      }))
    );

    const missingOrDamagedGeneralItems = Array.from(
      new Set(outcomes.flatMap((o) => o.generalMissing))
    ).filter(Boolean);

    const buyerFieldChecklist = Array.from(
      new Set(outcomes.flatMap((o) => o.checklist))
    ).filter(Boolean);

    const allPossibleScenariosSummary = Array.from(
      new Set(
        allDefects.flatMap((d) =>
          (d.possibilities || []).map((p) => `${d.location}: ${p.scenario} (${p.likelihood}%)`)
        )
      )
    ).slice(0, 12);

    const executiveSummary =
      allDefects.length === 0
        ? `تم فحص ${succeeded.length} صورة بشكل مستقل، وتبدو السيارة سليمة وخالية من الخدوش أو الأضرار الظاهرة.`
        : `تم فحص ${succeeded.length} صورة بشكل مستقل ورصد ${confirmedCount} ضرراً ظاهراً مؤكداً و${suspectedCount} حالة اشتباه بصري.`;

    const paintAndBodyAnalysis =
      succeeded
        .map((r) => (r.paint_analysis ? `• ${r.view_type}: ${r.paint_analysis}` : ""))
        .filter(Boolean)
        .join("\n") || "لم تظهر مؤشرات صباغة غير طبيعية في الصور المفحوصة.";

    return res.status(200).json({
      analyzedImagesCount: succeeded.length,
      failedImagesCount: failedCount,
      invalidCoordinatesTotal,
      overallConditionScore: avgScore,
      overallTrustLevel,
      executiveSummary,
      paintAndBodyAnalysis,
      perImageReports,
      defects: allDefects,
      remanufacturedOrRepaintedZones,
      engineInspection: {
        engineDetected: engineItems.length > 0,
        overallStatus:
          engineItems.length > 0
            ? String(engineItems[0].overall_status || "تم فحص المحرك")
            : "لم ترفق صورة للمحرك",
        summary:
          engineItems.length > 0
            ? engineItems.map((e: any) => e.summary).filter(Boolean).join(" | ")
            : "لم تتضمن الصور المرفوعة لقطة لحجرة المحرك. يمكنك إضافة صورة للمحرك أدناه لفحص الأجزاء الناقصة أو المعطلة أو المستبدلة.",
        missingParts,
        damagedOrFaultyParts: damagedParts,
        replacedOrNonOriginalParts: replacedParts,
        fluidAndLeakSigns: fluidLeaks,
        estimatedEngineRepairDzd:
          engineCosts.length > 0 ? engineCosts.reduce((a, b) => a + b, 0) : null,
      },
      missingOrDamagedGeneralItems,
      allPossibleScenariosSummary,
      buyerFieldChecklist:
        buyerFieldChecklist.length > 0
          ? buyerFieldChecklist
          : [
              "فحص الطلاء تحت ضوء الشمس المباشر وبجهاز قياس سمك الطلاء (إذا توفر)",
              "مطابقة فواصل الأبواب وغطاء المحرك وبراغي التثبيت",
              "فحص المحرك عند التشغيل البارد والتأكد من عدم وجود دخان أو تسريب",
            ],
      estimatedTotalCosmeticAndMechanicalFixDzd: totalFixCost,
    });
  } catch (error: any) {
    console.error("Final error in inspect-car-photos:", error);
    return res.status(500).json({
      error: error?.message || "حدث خطأ أثناء تحليل صور السيارة.",
    });
  }
}
