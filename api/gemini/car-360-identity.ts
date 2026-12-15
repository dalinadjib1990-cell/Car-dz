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

    const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
    const modelsToTry = [
      "gemini-3.5-flash-lite",
      "gemini-3.5-flash",
      "gemini-2.5-flash",
      "gemini-3.1-flash-lite",
      "gemini-3.8-flash",
    ];
    let lastError: any = null;

    for (let i = 0; i < Math.min(shuffledKeys.length, 3); i++) {
      for (const modelName of modelsToTry) {
        try {
          const ai = new GoogleGenAI({
            apiKey: shuffledKeys[i],
            httpOptions: { headers: { "User-Agent": "aistudio-build" } },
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
          const parsed = JSON.parse(rawText);

          return res.status(200).json({
            identity: parsed,
            referenceCount: resolvedParts.length,
          });
        } catch (err: any) {
          lastError = err;
          console.error(`car-360-identity error (key ${i}, model ${modelName}):`, err?.message);
          if (String(err?.message || "").includes("INVALID_ARGUMENT")) break;
        }
      }
    }

    return res.status(502).json({
      error: "تعذر استخراج هوية السيارة حالياً عبر Gemini، يرجى إعادة المحاولة.",
      details: lastError?.message,
    });
  } catch (error: any) {
    console.error("Final error in car-360-identity:", error);
    return res.status(500).json({ error: error?.message || "حدث خطأ غير متوقع أثناء تحليل هوية السيارة." });
  }
}
