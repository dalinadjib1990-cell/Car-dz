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
  image_clarity: "clear" | "moderate" | "blurry_or_unusable";
  is_sufficient_for_report: boolean;
  image_quality_note: string;
  is_clean_car: boolean;
  is_engine_bay: boolean;
  is_interior_view: boolean;
  condition_score: number | null;
  summary: string;
  paint_analysis: string;
  uninspected_areas: string[];
  invalid_coordinates_count: number;
  error?: string;
  errorKind?: "invalid_key" | "bad_request" | "model_not_found" | "quota" | "transient" | "unknown";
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

function classifyGeminiError(err: any): {
  kind: "invalid_key" | "bad_request" | "model_not_found" | "quota" | "transient" | "unknown";
} {
  const msg = String(err?.message || "");
  if (
    msg.includes("API_KEY_INVALID") ||
    msg.includes("API key not valid") ||
    msg.includes("UNAUTHENTICATED") ||
    msg.includes("PERMISSION_DENIED") ||
    msg.includes('"code":401') ||
    msg.includes('"code":403')
  ) {
    return { kind: "invalid_key" };
  }
  if (msg.includes("NOT_FOUND") || msg.includes('"code":404')) {
    return { kind: "model_not_found" };
  }
  if (msg.includes("INVALID_ARGUMENT") || msg.includes('"code":400')) {
    return { kind: "bad_request" };
  }
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || /quota/i.test(msg)) {
    return { kind: "quota" };
  }
  if (
    msg.includes("503") ||
    msg.includes("504") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("DEADLINE_EXCEEDED") ||
    msg.includes("500") ||
    msg.includes("ETIMEDOUT") ||
    /timeout|aborted/i.test(msg)
  ) {
    return { kind: "transient" };
  }
  return { kind: "unknown" };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function resolveImageToInlineData(
  item: string | RawInspectorImageInput
): Promise<{ data: string; mimeType: string } | null> {
  if (typeof item === "string") {
    if (item.startsWith("data:")) {
      const match = item.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (match && match[2].length > 32) {
        return { mimeType: match[1], data: match[2] };
      }
      return null;
    } else if (item.startsWith("http")) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetch(item, {
          signal: controller.signal,
          headers: { "User-Agent": "MarketAutoDZ-VisualInspector/1.0" },
        });
        if (!res.ok) return null;
        const mimeType = (res.headers.get("content-type") || "image/jpeg").split(";")[0].trim();
        if (!mimeType.startsWith("image/")) return null;
        const arrBuf = await res.arrayBuffer();
        if (arrBuf.byteLength < 100) return null;
        return { data: Buffer.from(arrBuf).toString("base64"), mimeType };
      } catch (err) {
        console.error("Failed to fetch image for inspection:", (err as any)?.message || "fetch error");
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
        const match = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (match && match[2].length > 32) {
          return { mimeType: match[1], data: match[2] };
        }
        return null;
      }
      const mt = String(item.mimeType || "image/jpeg").split(";")[0].trim();
      if (!mt.startsWith("image/") || raw.length < 32) return null;
      return { data: raw, mimeType: mt };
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
    image_clarity: { type: Type.STRING },
    is_sufficient_for_report: { type: Type.BOOLEAN },
    image_quality_note: { type: Type.STRING },
    is_clean_car: { type: Type.BOOLEAN },
    is_engine_bay: { type: Type.BOOLEAN },
    is_interior_view: { type: Type.BOOLEAN },
    condition_score: { type: Type.INTEGER },
    summary: { type: Type.STRING },
    paint_analysis: { type: Type.STRING },
    uninspected_areas: { type: Type.ARRAY, items: { type: Type.STRING } },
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
    "image_clarity",
    "is_sufficient_for_report",
    "image_quality_note",
    "is_clean_car",
    "is_engine_bay",
    "is_interior_view",
    "condition_score",
    "summary",
    "paint_analysis",
    "uninspected_areas",
    "defects",
    "remanufactured_zones",
    "missing_or_damaged_general",
    "buyer_checklist",
  ],
};

const SINGLE_IMAGE_SYSTEM_INSTRUCTION = `أنت خبير فحص سيارات جنائي وميكانيكي معتمد (Market Auto DZ AI Visual Car Inspector).
تقوم بفحص صورة واحدة فقط بشكل مستقل ودقيق للغاية:

قواعد صارمة لا تقبل الاستثناء:
1. **تقييم وضوح الصورة وكفايتها أولاً**:
   - في image_clarity: "clear" (واضحة) أو "moderate" (متوسطة الوضوح) أو "blurry_or_unusable" (ضبابية جداً، مظلمة جداً، مقطوعة أو لا تظهر السيارة بوضوح).
   - اجعل is_sufficient_for_report = false إذا كانت الصورة ضبابية، مظلمة جداً، لا تحتوي على سيارة/محرك/مقصورة واضحة، أو بعيدة جداً بحيث يستحيل فحص العيوب؛ وعندها اجعل condition_score = 0 وdefects = [] واطلب صورة أوضح في image_quality_note وsummary!
   - **ممنوع اختراع عيوب غير مرئية**: لا تذكر أي عيب غير مشاهد في هذه الصورة تحديداً.
2. **عدم الخلط مع الظلال والانعكاسات**:
   - لا تعتبر ظلال الأشجار/المباني أو انعكاسات السماء واللمعان الطبيعي للطلاء عيباً مؤكداً.
   - إذا وجدت تموجاً أو فرق لون طفيفاً غير قاطع، صنّفه visual_status = "suspected" فقط.
3. **نطاق الفحص البصري الكامل**:
   - افحص بعناية: الخدوش السطحية والعميقة، الصدمات والانبعاجات، تفاوت لون الطلاء وآثار إعادة الصباغة/المعجون (Tôlerie)، الكسور والشقوق في الزجاج والمصابيح والمرايا، أضرار المصدات والأبواب والأجنحة، تآكل الإطارات أو خدوش الجنوط، آثار الصدأ والتآكل، وأضرار المقصورة الداخلية (تمزق المقاعد، شقوق التابلوه، أزرار ناقصة، مؤشرات لوحة العدادات إن ظهرت: is_interior_view = true).
4. **تمييز الضرر المؤكد من الاشتباه**:
   - visual_status = "confirmed" فقط عندما يكون الضرر واضحاً بصرياً بما لا يدع مجالاً للشك.
   - visual_status = "suspected" للاشتباه (فرق لون، انعكاس غريب، فجوة غير منتظمة، قطعة تبدو مستبدلة).
5. **إحداثيات Bounding Box دقيقة (0 إلى 1000)**:
   - أرجع bounding_box = { x_min, y_min, x_max, y_max } من 0 إلى 1000 بدقة تامة حول العيب في هذه الصورة.
   - إذا كانت السيارة سليمة تماماً في الصورة الواضحة ولا توجد عيوب، اجعل is_clean_car = true وأرجع defects = [].
6. **أنواع العيوب المسموحة في defect_type**:
   scratch | dent | crack_break | rust | accident_damage | paint_mismatch | panel_gap | glass_light | tire_wheel | interior_damage | missing_part | replaced_part | engine_leak_or_fault | wear_tear
7. **مستوى الخطورة**: high | medium | low.
8. **الأجزاء غير المفحوصة في هذه الصورة (uninspected_areas)**:
   - اذكر بوضوح الأجزاء التي لا تظهر في هذه اللقطة (مثل: حجرة المحرك، المقصورة الداخلية، الجهة الخلفية، أسفل الهيكل، الإطارات الجانبية المقابلة).
9. **تكلفة الإصلاح التقريبية**:
   - ضع estimated_cost_dzd بالدينار الجزائري و cost_confidence_sufficient = true فقط عندما تكفي الصورة لتقدير واقعي للاستئناس، وإلا ضع 0 و false.
10. **اللغة الإلزامية**: جميع الأوصاف بالعربية الواضحة حصراً.`;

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
        view_type: "ملف صورة غير صالح",
        image_clarity: "blurry_or_unusable",
        is_sufficient_for_report: false,
        image_quality_note: "تعذر قراءة ملف الصورة أو صيغته غير مدعومة.",
        is_clean_car: false,
        is_engine_bay: false,
        is_interior_view: false,
        condition_score: null,
        summary: "تعذر تحميل أو قراءة هذه الصورة للفحص.",
        paint_analysis: "",
        uninspected_areas: [],
        invalid_coordinates_count: 0,
        error: "تعذر قراءة هذه الصورة أو رابطها غير متاح. تأكد من أن الملف صورة صالحة (JPG/PNG/WEBP).",
        errorKind: "bad_request",
        defects: [],
      },
      remanufacturedZones: [],
      engineAnalysis: null,
      generalMissing: [],
      checklist: [],
    };
  }

  const promptText = `افحص هذه الصورة رقم (${imageIndex + 1}) بشكل مستقل ودقيق.
معلومات السيارة المتاحة:
- العنوان: ${adContext?.title || "غير محدد"}
- الماركة والموديل: ${adContext?.brand || ""} ${adContext?.model || ""}
- السنة: ${adContext?.year || "غير محددة"}
- المحرك والوقود: ${adContext?.engine || ""} ${adContext?.fuelType || ""}
- تصريح البائع: ${adContext?.paint || "غير مذكور"}

تذكير صارم:
- قيّم وضوح الصورة أولاً؛ وإذا كانت مشوشة أو مظلمة أو لا تظهر السيارة بوضوح اجعل is_sufficient_for_report = false ولا تعطي تقييماً مرتفعاً.
- لا تعتبر الظلال أو انعكاس الضوء عيباً مؤكداً ولا تخترع أي عيوب غير مرئية.
- أرجع إحداثيات x_min, y_min, x_max, y_max من 0 إلى 1000 بدقة، مع قائمة الأجزاء غير الظاهرة في هذه الصورة ضمن uninspected_areas.`;

  const shuffledKeys = [...keys].sort(() => Math.random() - 0.5).slice(0, 6);
  const modelsToTry = [
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-2.5-flash",
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
  ];

  let lastErrorKind: PerImageInspectionResult["errorKind"] = "unknown";

  for (let i = 0; i < shuffledKeys.length; i++) {
    let keyInvalid = false;
    for (const modelName of modelsToTry) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const ai = new GoogleGenAI({
            apiKey: shuffledKeys[i],
            httpOptions: { timeout: 22000, headers: { "User-Agent": "aistudio-build" } },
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
          if (!rawText) throw new Error("Empty response");
          const parsed = JSON.parse(rawText);

          const rawClarity = String(parsed.image_clarity || "").toLowerCase();
          const image_clarity: PerImageInspectionResult["image_clarity"] =
            rawClarity === "blurry_or_unusable"
              ? "blurry_or_unusable"
              : rawClarity === "moderate"
                ? "moderate"
                : "clear";

          const isSufficient =
            parsed.is_sufficient_for_report !== false && image_clarity !== "blurry_or_unusable";

          let invalidCoordsCount = 0;
          const rawDefects = isSufficient && Array.isArray(parsed.defects) ? parsed.defects : [];

          const defects: InspectedDefect[] = rawDefects.map((d: any, dIdx: number) => {
            const validBox = validateBoundingBox(d?.bounding_box);
            if (!validBox) invalidCoordsCount++;

            const rawStatus = String(d?.visual_status || "").toLowerCase();
            const visual_status: "confirmed" | "suspected" =
              rawStatus === "confirmed" ? "confirmed" : "suspected";

            const rawSev = String(d?.severity || "").toLowerCase();
            const severity: "high" | "medium" | "low" =
              rawSev === "high" ? "high" : rawSev === "low" ? "low" : "medium";

            const rawConf = Number(d?.confidence);
            const confidence = Number.isFinite(rawConf)
              ? Math.max(0, Math.min(100, Math.round(rawConf)))
              : 0;

            const rawReman = Number(d?.remanufactured_or_repainted_likelihood);
            const remanufactured_or_repainted_likelihood = Number.isFinite(rawReman)
              ? Math.max(0, Math.min(100, Math.round(rawReman)))
              : 0;

            const rawCost = Number(d?.estimated_cost_dzd);
            const costSufficient =
              Boolean(d?.cost_confidence_sufficient) && Number.isFinite(rawCost) && rawCost >= 0;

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
              confidence,
              visual_status,
              remanufactured_or_repainted_likelihood,
              possibilities: Array.isArray(d?.possibilities) ? d.possibilities : [],
              suggested_repair: String(d?.suggested_repair || "فحص ميداني وتقدير عند مختص"),
              estimated_cost_dzd: costSufficient ? Math.round(rawCost) : null,
              cost_confidence_sufficient: costSufficient,
            };
          });

          const rawCondScore = Number(parsed.condition_score);
          const condition_score = !isSufficient
            ? null
            : Number.isFinite(rawCondScore)
              ? Math.max(0, Math.min(100, Math.round(rawCondScore)))
              : null;

          const result: PerImageInspectionResult = {
            imageIndex,
            view_type: String(parsed.view_type || `صورة ${imageIndex + 1}`),
            image_clarity,
            is_sufficient_for_report: isSufficient,
            image_quality_note: String(parsed.image_quality_note || ""),
            is_clean_car: isSufficient && Boolean(parsed.is_clean_car) && defects.length === 0,
            is_engine_bay: Boolean(parsed.is_engine_bay),
            is_interior_view: Boolean(parsed.is_interior_view),
            condition_score,
            summary: String(parsed.summary || ""),
            paint_analysis: String(parsed.paint_analysis || ""),
            uninspected_areas: Array.isArray(parsed.uninspected_areas)
              ? parsed.uninspected_areas.map((x: any) => String(x || "").trim()).filter(Boolean)
              : [],
            invalid_coordinates_count: invalidCoordsCount,
            defects,
          };

          return {
            result,
            remanufacturedZones:
              isSufficient && Array.isArray(parsed.remanufactured_zones)
                ? parsed.remanufactured_zones.map((z: any) => ({ ...z, imageIndex }))
                : [],
            engineAnalysis:
              isSufficient && parsed.is_engine_bay && parsed.engine_analysis
                ? { ...parsed.engine_analysis, imageIndex }
                : null,
            generalMissing:
              isSufficient && Array.isArray(parsed.missing_or_damaged_general)
                ? parsed.missing_or_damaged_general
                : [],
            checklist: Array.isArray(parsed.buyer_checklist) ? parsed.buyer_checklist : [],
          };
        } catch (err: any) {
          const classified = classifyGeminiError(err);
          lastErrorKind = classified.kind;
          console.error(
            `Single-image inspect error (img ${imageIndex}, key ${i + 1}, model ${modelName}, kind ${classified.kind})`
          );
          if (classified.kind === "invalid_key") {
            keyInvalid = true;
            break;
          }
          if (classified.kind === "bad_request") {
            return {
              result: {
                imageIndex,
                view_type: `صورة ${imageIndex + 1}`,
                image_clarity: "blurry_or_unusable",
                is_sufficient_for_report: false,
                image_quality_note: "صيغة هذه الصورة غير صالحة أو تالفة.",
                is_clean_car: false,
                is_engine_bay: false,
                is_interior_view: false,
                condition_score: null,
                summary: "",
                paint_analysis: "",
                uninspected_areas: [],
                invalid_coordinates_count: 0,
                error: "تنسيق هذه الصورة غير صالح أو تالف، يرجى اختيار صورة أخرى واضحة (JPG/PNG/WEBP).",
                errorKind: "bad_request",
                defects: [],
              },
              remanufacturedZones: [],
              engineAnalysis: null,
              generalMissing: [],
              checklist: [],
            };
          }
          if (classified.kind === "model_not_found" || classified.kind === "quota") {
            break;
          }
          if (classified.kind === "transient" && attempt === 0) {
            await sleep(450);
            continue;
          }
          break;
        }
      }
      if (keyInvalid) break;
    }
  }

  let friendlyError = "تعذر تحليل الصورة عبر الخبير البصري حالياً، يرجى إعادة المحاولة.";
  if (lastErrorKind === "transient") {
    friendlyError = "خدمة الفحص تشهد ضغطاً مؤقتاً حالياً، يرجى إعادة المحاولة بعد ثوانٍ.";
  } else if (lastErrorKind === "quota") {
    friendlyError = "تم الوصول إلى الحد المؤقت للطلبات، يرجى الانتظار دقيقة ثم المحاولة.";
  } else if (lastErrorKind === "invalid_key") {
    friendlyError = "مفاتيح Gemini API غير صالحة أو محظورة.";
  }

  return {
    result: {
      imageIndex,
      view_type: `صورة ${imageIndex + 1}`,
      image_clarity: "blurry_or_unusable",
      is_sufficient_for_report: false,
      image_quality_note: "",
      is_clean_car: false,
      is_engine_bay: false,
      is_interior_view: false,
      condition_score: null,
      summary: "",
      paint_analysis: "",
      uninspected_areas: [],
      invalid_coordinates_count: 0,
      error: friendlyError,
      errorKind: lastErrorKind,
      defects: [],
    },
    remanufacturedZones: [],
    engineAnalysis: null,
    generalMissing: [],
    checklist: [],
  };
}

const STANDARD_UNINSPECTED_HINTS = [
  { key: "محرك", label: "حجرة المحرك والمكونات الداخلية تحت الغطاء", match: (r: PerImageInspectionResult) => r.is_engine_bay },
  { key: "مقصورة", label: "المقصورة الداخلية (المقاعد، التابلوه، العدادات)", match: (r: PerImageInspectionResult) => r.is_interior_view || /داخل|مقصور|صالون/i.test(r.view_type) },
  { key: "أمام", label: "الواجهة الأمامية (المصابيح، الشبك، المصد الأمامي)", match: (r: PerImageInspectionResult) => /أمام/i.test(r.view_type) },
  { key: "خلف", label: "الواجهة الخلفية (الأضواء، باب الصندوق، المصد الخلفي)", match: (r: PerImageInspectionResult) => /خلف/i.test(r.view_type) },
  { key: "جانب", label: "الجوانب والأبواب والأجنحة والإطارات", match: (r: PerImageInspectionResult) => /جانب|يمين|يسار/i.test(r.view_type) },
];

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
      const firstErr = perImageReports[0];
      const statusMap: Record<string, number> = {
        bad_request: 400,
        invalid_key: 403,
        quota: 429,
        transient: 503,
      };
      const httpCode = statusMap[firstErr?.errorKind || ""] || 502;
      return res.status(httpCode).json({
        error: firstErr?.error || "فشل تحليل جميع الصور عبر Gemini Vision.",
      });
    }

    const usableSucceeded = succeeded.filter(
      (r) => r.is_sufficient_for_report && r.image_clarity !== "blurry_or_unusable"
    );

    // Gate: If NO uploaded image is clear enough or shows a car reliably, refuse to emit a misleading score
    if (usableSucceeded.length === 0) {
      return res.status(200).json({
        analyzedImagesCount: succeeded.length,
        usableImagesCount: 0,
        failedImagesCount: failedCount,
        insufficientQualityReport: true,
        insufficientQualityReason:
          succeeded.map((s) => s.image_quality_note || s.summary).filter(Boolean).join(" • ") ||
          "الصور المرفوعة ضبابية، مظلمة، أو لا تُظهر أجزاء السيارة بوضوح كافٍ لإصدار تقرير فحص بصري دقيق.",
        invalidCoordinatesTotal: 0,
        overallConditionScore: null,
        overallTrustLevel: "الصور غير واضحة أو غير كافية لإصدار تقرير موثوق",
        executiveSummary:
          "لم يتم إصدار تقييم رقمي لأن الصور المرفوعة غير واضحة أو غير كافية للفحص البصري الموثوق. يرجى رفع صور أوضح في إضاءة نهارية جيدة من زوايا متعددة (أمام، خلف، الجانبين، المقصورة، والمحرك).",
        paintAndBodyAnalysis: "تعذر تقييم الطلاء بسبب عدم وضوح الصور المرفوعة.",
        uninspectedAreas: [
          "الهيكل الخارجي والطلاء (يتطلب صوراً واضحة في إضاءة نهارية)",
          "المصابيح والزجاج والمصدات",
          "الإطارات والجنوط",
          "المقصورة الداخلية",
          "حجرة المحرك",
          "أسفل السيارة والشاصيه (لا يظهر في الصور العادية)",
        ],
        perImageReports,
        defects: [],
        remanufacturedOrRepaintedZones: [],
        engineInspection: {
          engineDetected: false,
          overallStatus: "تعذر الفحص لعدم وضوح الصور",
          summary: "يرجى إرفاق صورة واضحة وقريبة لحجرة المحرك في إضاءة جيدة.",
          missingParts: [],
          damagedOrFaultyParts: [],
          replacedOrNonOriginalParts: [],
          fluidAndLeakSigns: [],
          estimatedEngineRepairDzd: null,
        },
        missingOrDamagedGeneralItems: [],
        allPossibleScenariosSummary: [],
        buyerFieldChecklist: [
          "أعد تصوير السيارة في ضوء النهار بدون اهتزاز أو فلاتر من 4 زوايا خارجية كاملة",
          "أرفق صورة قريبة للمقصورة الداخلية وأخرى لحجرة المحرك",
        ],
        estimatedTotalCosmeticAndMechanicalFixDzd: null,
        costDisclaimer:
          "تقدير تقريبي للاستئناس وليس عرض سعر رسمياً — لا يمكن تقدير أي تكلفة قبل توفر صور واضحة أو معاينة ميدانية.",
        visualVsMechanicalDisclaimer:
          "الفحص البصري بالذكاء الاصطناعي يكشف الملاحظات الظاهرة في الصور الواضحة فقط ولا يكشف الأعطال الميكانيكية الداخلية أو الإلكترونية، ولا يغني عن الفحص الميداني لدى مختص.",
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

    const validScores = usableSucceeded
      .map((r) => r.condition_score)
      .filter((s): s is number => typeof s === "number" && Number.isFinite(s));

    const avgScore =
      validScores.length > 0
        ? Math.round(validScores.reduce((sum, s) => sum + s, 0) / validScores.length)
        : null;

    const confirmedCount = allDefects.filter((d) => d.visual_status === "confirmed").length;
    const suspectedCount = allDefects.filter((d) => d.visual_status === "suspected").length;

    let overallTrustLevel = "جيدة مع ملاحظات بسيطة";
    if (usableSucceeded.length < succeeded.length) {
      overallTrustLevel = "تقييم جزئي — بعض الصور غير واضحة الكفاية";
    }
    if (allDefects.length === 0 && usableSucceeded.length === succeeded.length) {
      overallTrustLevel = "سليمة بصرياً — لم تُرصد عيوب ظاهرة في الصور المفحوصة";
    } else if (allDefects.some((d) => d.severity === "high" && d.visual_status === "confirmed")) {
      overallTrustLevel = "تحتاج حذراً وفحصاً ميكانيكياً وهيكلياً دقيقاً";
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
      .map((e: any) => Number(e.estimated_engine_repair_dzd))
      .filter((n) => Number.isFinite(n) && n > 0);

    const validDefectCosts = allDefects
      .map((d) => d.estimated_cost_dzd)
      .filter((n): n is number => typeof n === "number" && Number.isFinite(n) && n > 0);
    const totalFixCost =
      validDefectCosts.length + engineCosts.length > 0
        ? validDefectCosts.reduce((a, b) => a + b, 0) + engineCosts.reduce((a, b) => a + b, 0)
        : null;

    const remanufacturedOrRepaintedZones = outcomes.flatMap((o) =>
      o.remanufacturedZones.map((z: any) => {
        const rawConf = Number(z.confidence);
        return {
          zoneName: String(z.zone_name || "منطقة"),
          status: String(z.status || "مشكوك فيها"),
          confidence: Number.isFinite(rawConf) ? Math.max(0, Math.min(100, Math.round(rawConf))) : 0,
          evidence: String(z.evidence || ""),
          probabilities: Array.isArray(z.probabilities) ? z.probabilities : [],
          imageIndex: z.imageIndex,
        };
      })
    );

    const missingOrDamagedGeneralItems = Array.from(
      new Set(outcomes.flatMap((o) => o.generalMissing))
    ).filter(Boolean);

    const buyerFieldChecklist = Array.from(
      new Set(outcomes.flatMap((o) => o.checklist))
    ).filter(Boolean);

    // Aggregate uninspected areas explicitly so buyers know what photos did NOT show
    const uninspectedSet = new Set<string>(["أسفل الهيكل (الشاصيه، نظام التعليق، العادم)"]);
    for (const hint of STANDARD_UNINSPECTED_HINTS) {
      if (!usableSucceeded.some((r) => hint.match(r))) {
        uninspectedSet.add(hint.label);
      }
    }
    for (const r of usableSucceeded) {
      for (const area of r.uninspected_areas) {
        if (area.length >= 4 && uninspectedSet.size < 10) {
          uninspectedSet.add(area);
        }
      }
    }
    const uninspectedAreas = Array.from(uninspectedSet);

    const allPossibleScenariosSummary = Array.from(
      new Set(
        allDefects.flatMap((d) =>
          (d.possibilities || []).map((p) => `${d.location}: ${p.scenario} (${p.likelihood}%)`)
        )
      )
    ).slice(0, 12);

    const executiveSummary =
      allDefects.length === 0
        ? `تم فحص ${usableSucceeded.length} صورة واضحة بشكل مستقل، وتبدو الأجزاء الظاهرة سليمة وخالية من الخدوش أو الأضرار المرئية.`
        : `تم فحص ${usableSucceeded.length} صورة واضحة بشكل مستقل ورصد ${confirmedCount} ضرراً ظاهراً مؤكداً و${suspectedCount} حالة اشتباه بصري.`;

    const paintAndBodyAnalysis =
      usableSucceeded
        .map((r) => (r.paint_analysis ? `• ${r.view_type}: ${r.paint_analysis}` : ""))
        .filter(Boolean)
        .join("\n") || "لم تظهر مؤشرات صباغة غير طبيعية في الصور المفحوصة.";

    return res.status(200).json({
      analyzedImagesCount: succeeded.length,
      usableImagesCount: usableSucceeded.length,
      failedImagesCount: failedCount,
      insufficientQualityReport: false,
      invalidCoordinatesTotal,
      overallConditionScore: avgScore,
      overallTrustLevel,
      executiveSummary,
      paintAndBodyAnalysis,
      uninspectedAreas,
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
            : "لم تتضمن الصور المرفوعة لقطة واضحة لحجرة المحرك. يمكنك إضافة صورة للمحرك أدناه لفحص الأجزاء الناقصة أو المعطلة أو المستبدلة.",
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
              "فحص الطلاء تحت ضوء الشمس المباشر وبجهاز قياس سمك الطلاء (إن توفر)",
              "مطابقة فواصل الأبواب وغطاء المحرك وبراغي التثبيت",
              "فحص المحرك عند التشغيل البارد والتأكد من عدم وجود دخان أو تسريب",
            ],
      estimatedTotalCosmeticAndMechanicalFixDzd: totalFixCost,
      costDisclaimer:
        "تقدير تقريبي للاستئناس وليس عرض سعر رسمياً — تختلف التكلفة الفعلية حسب الورشة وتوفر قطع الغيار والمعاينة المباشرة.",
      visualVsMechanicalDisclaimer:
        "الفحص البصري بالذكاء الاصطناعي يكشف الملاحظات الظاهرة في الصور فقط ولا يكشف الأعطال الميكانيكية الداخلية أو الإلكترونية أو عيوب الشاصيه الخفية، ولا يغني عن الفحص الميداني لدى ميكانيكي مختص.",
    });
  } catch (error: any) {
    console.error("Final error in inspect-car-photos:", error?.message || "unknown");
    return res.status(500).json({
      error: "حدث خطأ أثناء تحليل صور السيارة.",
    });
  }
}
