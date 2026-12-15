import { GoogleGenAI, Type } from "@google/genai";

export const maxDuration = 60;

const ALLOWED_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

const ANGLE_LABELS: Record<number, string> = {
  0: "أمامية (0°)",
  45: "أمامية يمين (45°)",
  90: "جانبية يمين (90°)",
  135: "خلفية يمين (135°)",
  180: "خلفية (180°)",
  225: "خلفية يسار (225°)",
  270: "جانبية يسار (270°)",
  315: "أمامية يسار (315°)",
};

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
          headers: { "User-Agent": "MarketAutoDZ-360Frames/1.0" },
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

const CLASSIFY_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    identity: {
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
    },
    frames: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          frameIndex: { type: Type.INTEGER },
          angleDeg: { type: Type.INTEGER },
          isExteriorCar: { type: Type.BOOLEAN },
          isSameCar: { type: Type.BOOLEAN },
          qualityScore: { type: Type.INTEGER },
          noteAr: { type: Type.STRING },
        },
        required: ["frameIndex", "angleDeg", "isExteriorCar", "isSameCar", "qualityScore", "noteAr"],
      },
    },
  },
  required: ["identity", "frames"],
};

function snapToAllowedAngle(rawAngle: number): number | null {
  if (!Number.isFinite(rawAngle) || rawAngle < 0) return null;
  let best: number = ALLOWED_ANGLES[0];
  let bestDiff = 999;
  for (const a of ALLOWED_ANGLES) {
    const d = Math.abs(rawAngle - a);
    const circ = Math.min(d, 360 - d);
    if (circ < bestDiff) {
      bestDiff = circ;
      best = a;
    }
  }
  return best;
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
    const { frames = [], adContext = {} } = body;
    if (!Array.isArray(frames) || frames.length === 0) {
      return res.status(400).json({ error: "يرجى إرفاق فيديو أو صور حقيقية للسيارة أولاً." });
    }

    const limitedInput = frames.slice(0, 12);
    const resolved = await Promise.all(
      limitedInput.map(async (item: any, idx: number) => ({
        idx,
        inline: await resolveImageToInlineData(item),
      }))
    );
    const validParts = resolved.filter((r) => r.inline !== null) as Array<{
      idx: number;
      inline: { data: string; mimeType: string };
    }>;

    if (validParts.length === 0) {
      return res.status(400).json({ error: "تعذر قراءة الصور أو إطارات الفيديو المرفوعة." });
    }

    const systemInstruction = `أنت خبير الرؤية الحاسوبية لمحاكي 360° في Market Auto DZ.
تستقبل مجموعة من الصور الحقيقية أو الإطارات المستخرجة من فيديو حول سيارة واحدة.
مهمتك بدقة عالية:
1) استخراج الهوية البصرية الحقيقية للسيارة (identity) بالعربية.
2) تصنيف كل إطار حسب رقمه (frameIndex من 0 إلى ${validParts.length - 1}) بدقة:
   - angleDeg: أقرب زاوية خارجية للسيارة من القائمة [0, 45, 90, 135, 180, 225, 270, 315]:
     * 0: أمام السيارة مباشرة (المصابيح والشبك في الوسط)
     * 45: أمام يمين (الزاوية الأمامية لجهة الراكب الأيمن للسيارة)
     * 90: جانب يمين كامل
     * 135: خلف يمين
     * 180: خلف السيارة مباشرة
     * 225: خلف يسار
     * 270: جانب يسار كامل
     * 315: أمام يسار (جهة السائق)
     * -1: إذا كانت الصورة داخلية (صالون/مقود)، للمحرك، مهزوزة جداً، أو لا تظهر السيارة بوضوح.
   - isExteriorCar: true فقط إذا كانت لقطة خارجية واضحة للسيارة.
   - isSameCar: true إذا كانت لنفس السيارة.
   - qualityScore: من 0 إلى 100 حسب وضوح السيارة وكامل إطارها.`;

    const promptText = `حلل ورتّب هذه اللقطات الـ (${validParts.length}) حول السيارة (معلومات الإعلان: ${adContext?.brand || ""} ${adContext?.model || ""} ${adContext?.year || ""}).
أعطِ كل صورة رقم frameIndex المطابق لترتيبها من 0 إلى ${validParts.length - 1}.`;

    const contents: any[] = [
      { text: promptText },
      ...validParts.flatMap((p) => [
        { text: `frameIndex=${p.idx}:` },
        { inlineData: { data: p.inline.data, mimeType: p.inline.mimeType } },
      ]),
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

    for (let i = 0; i < Math.min(shuffledKeys.length, 6); i++) {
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
              responseSchema: CLASSIFY_SCHEMA,
            },
          });

          let rawText = response.text || "";
          const match = rawText.match(/\{[\s\S]*\}/);
          if (match) rawText = match[0];
          const parsed = JSON.parse(rawText);

          // Pick best frame per allowed angle
          const byAngle: Record<number, { frameIndex: number; qualityScore: number; noteAr: string }> = {};
          const classified = Array.isArray(parsed.frames) ? parsed.frames : [];

          for (const item of classified) {
            const idxNum = Number(item?.frameIndex);
            const rawAngle = Number(item?.angleDeg);
            if (!Number.isInteger(idxNum) || idxNum < 0 || idxNum >= limitedInput.length) continue;
            if (!item?.isExteriorCar || item?.isSameCar === false || rawAngle < 0) continue;

            const snapped = snapToAllowedAngle(rawAngle);
            if (snapped === null) continue;

            const score = Math.max(0, Math.min(100, Math.round(Number(item?.qualityScore) || 75)));
            if (!byAngle[snapped] || score > byAngle[snapped].qualityScore) {
              byAngle[snapped] = {
                frameIndex: idxNum,
                qualityScore: score,
                noteAr: String(item?.noteAr || "").trim(),
              };
            }
          }

          if (Object.keys(byAngle).length === 0) {
            for (const item of classified) {
              const idxNum = Number(item?.frameIndex);
              const rawAngle = Number(item?.angleDeg);
              if (!Number.isInteger(idxNum) || idxNum < 0 || idxNum >= limitedInput.length) continue;
              if (rawAngle < 0) continue;
              const snapped = snapToAllowedAngle(rawAngle);
              if (snapped === null) continue;
              const score = Math.max(0, Math.min(100, Math.round(Number(item?.qualityScore) || 65)));
              if (!byAngle[snapped] || score > byAngle[snapped].qualityScore) {
                byAngle[snapped] = {
                  frameIndex: idxNum,
                  qualityScore: score,
                  noteAr: String(item?.noteAr || "").trim(),
                };
              }
            }
          }

          const selectedAngles = ALLOWED_ANGLES.filter((deg) => Boolean(byAngle[deg])).map((deg) => {
            const chosen = byAngle[deg];
            return {
              angleDeg: deg,
              labelAr: ANGLE_LABELS[deg],
              frameIndex: chosen.frameIndex,
              confidence: chosen.qualityScore,
              isConfirmedAngle: true,
              isApproximate: false,
              mismatchNote: "",
              modelUsed: "gemini-vision-walkaround",
            };
          });

          if (selectedAngles.length === 0) {
            return res.status(400).json({
              error: "لم يُعثر على لقطات خارجية واضحة للسيارة في الفيديو أو الصور المرفوعة. يرجى رفع لقطات واضحة من خارج السيارة.",
            });
          }

          const coveredAngles = selectedAngles.map((a) => a.angleDeg);
          const missingAngles = ALLOWED_ANGLES.filter((deg) => !byAngle[deg]);

          return res.status(200).json({
            identity: {
              ...(parsed.identity || {}),
              coveredReferenceAngles: coveredAngles,
            },
            selectedAngles,
            missingAngles,
            modelUsed: modelName,
          });
        } catch (err: any) {
          lastError = err;
          console.error(`car-360-classify-frames error (key ${i + 1}, model ${modelName}):`, err?.message);
          if (String(err?.message || "").includes("INVALID_ARGUMENT")) break;
        }
      }
    }

    return res.status(502).json({
      error: "تعذر فرز زوايا الفيديو أو الصور عبر Gemini Vision حالياً، يرجى المحاولة مرة أخرى.",
      details: lastError?.message,
    });
  } catch (error: any) {
    console.error("Final error in car-360-classify-frames:", error);
    return res.status(500).json({
      error: error?.message || "حدث خطأ غير متوقع أثناء فرز لقطات 360°.",
    });
  }
}
