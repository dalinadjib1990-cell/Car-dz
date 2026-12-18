import { GoogleGenAI, Type } from "@google/genai";

export const maxDuration = 60;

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
  item: any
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
          headers: { "User-Agent": "MarketAutoDZ-360Identity/1.0" },
        });
        if (!res.ok) return null;
        const mimeType = res.headers.get("content-type") || "image/jpeg";
        if (!mimeType.startsWith("image/")) return null;
        const arrBuf = await res.arrayBuffer();
        return { data: Buffer.from(arrBuf).toString("base64"), mimeType };
      } catch {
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

const IDENTITY_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    brand: { type: Type.STRING },
    model: { type: Type.STRING },
    yearApprox: { type: Type.STRING },
    colorName: { type: Type.STRING },
    colorHex: { type: Type.STRING },
    bodyType: { type: Type.STRING },
    headlights: { type: Type.STRING },
    grille: { type: Type.STRING },
    rims: { type: Type.STRING },
    mirrors: { type: Type.STRING },
    distinctiveDetails: { type: Type.ARRAY, items: { type: Type.STRING } },
    coveredReferenceAngles: { type: Type.ARRAY, items: { type: Type.INTEGER } },
    identitySummaryAr: { type: Type.STRING },
  },
  required: [
    "brand",
    "model",
    "yearApprox",
    "colorName",
    "colorHex",
    "bodyType",
    "headlights",
    "grille",
    "rims",
    "mirrors",
    "distinctiveDetails",
    "coveredReferenceAngles",
    "identitySummaryAr",
  ],
};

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

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const keys = getGeminiApiKeys();
    if (keys.length === 0) {
      return res.status(500).json({ error: "لم يتم العثور على مفاتيح Gemini API." });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const { images = [], adContext = {} } = body;
    if (!Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: "يرجى إرفاق صور السيارة الحقيقية لتحليل الهوية." });
    }

    const resolvedParts = (await Promise.all(images.slice(0, 5).map(resolveImageToInlineData))).filter(
      Boolean
    ) as Array<{ data: string; mimeType: string }>;

    if (resolvedParts.length === 0) {
      return res.status(400).json({ error: "تعذر تحميل الصور المرجعية للتحليل." });
    }

    const systemInstruction = `أنت خبير تعريف هوية السيارات بالرؤية الحاسوبية لمحاكي 360° في Market Auto DZ.
مهمتك تحليل الصور المرجعية المرفوعة واستخراج البصمة البصرية الدقيقة للسيارة نفسها بدقة متناهية حتى تُستخدم كمرجع ثابت لتوليد 8 زوايا محاكاة بصرية.
القواعد:
- حدد بدقة: الماركة (brand)، الموديل والجيل (model)، السنة التقريبية (yearApprox)، اللون الدقيق بالعربية ورمز hex تقريبي (colorName, colorHex)، شكل الهيكل (bodyType مثل هاتشباك 5 أبواب / سيدان / SUV).
- صف بدقة المصابيح الأمامية والخلفية (headlights)، الشبك الأمامي (grille)، نوع ولون الجنوط أو الأغطية (rims)، المرايا الجانبية ولونها (mirrors).
- اذكر التفاصيل المميزة الحقيقية فقط في distinctiveDetails (مثل: قضبان سقف، ملصقات، كشافات ضباب، خدش أو تلوين خاص، إلخ) ولا تخترع تجهيزات غير موجودة.
- في coveredReferenceAngles اذكر الزوايا القريبة الظاهرة فعلاً في الصور من بين: [0, 45, 90, 135, 180, 225, 270, 315].
- اكتب جميع الأوصاف بالعربية الواضحة.`;

    const prompt = `حلل هذه الصور المرجعية (${resolvedParts.length} صور) واستخرج الهوية البصرية الكاملة للسيارة.
معلومات الإعلان المتوفرة (إن وجدت):
${adContext?.brand || ""} ${adContext?.model || ""} ${adContext?.year || ""} — ${adContext?.title || ""}`;

    const contents: any[] = [
      { text: prompt },
      ...resolvedParts.map((p) => ({ inlineData: { data: p.data, mimeType: p.mimeType } })),
    ];

    const shuffledKeys = [...keys].sort(() => Math.random() - 0.5).slice(0, 6);
    const modelsToTry = [
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash",
      "gemini-2.5-flash",
      "gemini-3.5-flash",
      "gemini-3.1-flash-lite",
    ];
    let sawQuota = false;
    let sawTransient = false;
    let sawInvalidKey = false;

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
              contents,
              config: {
                systemInstruction,
                temperature: 0.1,
                responseMimeType: "application/json",
                responseSchema: IDENTITY_SCHEMA,
              },
            });

            let rawText = response.text || "";
            const match = rawText.match(/\{[\s\S]*\}/);
            if (match) rawText = match[0];
            if (!rawText) throw new Error("Empty response");
            const parsed = JSON.parse(rawText);

            return res.status(200).json({
              identity: parsed,
              referenceCount: resolvedParts.length,
            });
          } catch (err: any) {
            const classified = classifyGeminiError(err);
            console.error(`car-360-identity error (key ${i + 1}, model ${modelName}, kind ${classified.kind})`);
            if (classified.kind === "invalid_key") {
              sawInvalidKey = true;
              keyInvalid = true;
              break;
            }
            if (classified.kind === "bad_request") {
              return res.status(400).json({ error: "تنسيق الصور المرسلة غير صالح لتحليل الهوية." });
            }
            if (classified.kind === "model_not_found") {
              break;
            }
            if (classified.kind === "quota") {
              sawQuota = true;
              break;
            }
            if (classified.kind === "transient") {
              sawTransient = true;
              if (attempt === 0) {
                await sleep(450);
                continue;
              }
            }
            break;
          }
        }
        if (keyInvalid) break;
      }
    }

    if (sawQuota) {
      return res.status(429).json({ error: "تم بلوغ الحد المؤقت لطلبات Gemini، يرجى المحاولة بعد دقيقة." });
    }
    if (sawTransient) {
      return res.status(503).json({ error: "خدمة التحليل تشهد ضغطاً مؤقتاً، يرجى إعادة المحاولة بعد لحظات." });
    }
    if (sawInvalidKey) {
      return res.status(403).json({ error: "مفاتيح Gemini API الحالية غير صالحة." });
    }
    return res.status(502).json({
      error: "تعذر استخراج هوية السيارة حالياً عبر Gemini، يرجى إعادة المحاولة.",
    });
  } catch (error: any) {
    console.error("Final error in car-360-identity:", error?.message || "unknown");
    return res.status(500).json({ error: "حدث خطأ غير متوقع أثناء تحليل هوية السيارة." });
  }
}
