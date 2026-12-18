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
  item: any
): Promise<{ data: string; mimeType: string } | null> {
  if (typeof item === "string") {
    if (item.startsWith("data:")) {
      const match = item.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (match && match[2].length > 32) return { mimeType: match[1], data: match[2] };
      return null;
    } else if (item.startsWith("http")) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetch(item, {
          signal: controller.signal,
          headers: { "User-Agent": "MarketAutoDZ-360Frames/1.0" },
        });
        if (!res.ok) return null;
        const mimeType = (res.headers.get("content-type") || "image/jpeg").split(";")[0].trim();
        if (!mimeType.startsWith("image/")) return null;
        const arrBuf = await res.arrayBuffer();
        if (arrBuf.byteLength < 100) return null;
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
        const match = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (match && match[2].length > 32) return { mimeType: match[1], data: match[2] };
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

/**
 * Enforces unique 1-to-1 frameIndex-to-angle assignment sorted by quality descending,
 * so a single photo/frame is never duplicated across multiple angles.
 */
export function selectUniqueAngleFrames(
  classified: any[],
  validFrameIndices: Set<number>,
  strictMode: boolean
): Record<number, { frameIndex: number; qualityScore: number; noteAr: string }> {
  const candidates: Array<{
    frameIndex: number;
    angleDeg: number;
    qualityScore: number;
    noteAr: string;
  }> = [];

  for (const item of classified) {
    const idxNum = Number(item?.frameIndex);
    const rawAngle = Number(item?.angleDeg);
    if (!Number.isInteger(idxNum) || !validFrameIndices.has(idxNum)) continue;
    if (rawAngle < 0) continue;
    if (strictMode && (!item?.isExteriorCar || item?.isSameCar === false)) continue;

    const snapped = snapToAllowedAngle(rawAngle);
    if (snapped === null) continue;

    const rawScore = Number(item?.qualityScore);
    const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(100, Math.round(rawScore))) : 0;
    if (strictMode && score < 35) continue;

    candidates.push({
      frameIndex: idxNum,
      angleDeg: snapped,
      qualityScore: score,
      noteAr: String(item?.noteAr || "").trim(),
    });
  }

  candidates.sort((a, b) => b.qualityScore - a.qualityScore);

  const byAngle: Record<number, { frameIndex: number; qualityScore: number; noteAr: string }> = {};
  const usedFrames = new Set<number>();

  for (const c of candidates) {
    if (byAngle[c.angleDeg]) continue;
    if (usedFrames.has(c.frameIndex)) continue;
    byAngle[c.angleDeg] = {
      frameIndex: c.frameIndex,
      qualityScore: c.qualityScore,
      noteAr: c.noteAr,
    };
    usedFrames.add(c.frameIndex);
  }

  return byAngle;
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

    const validFrameIndices = new Set(validParts.map((p) => p.idx));

    const systemInstruction = `أنت خبير الرؤية الحاسوبية لمحاكي 360° في Market Auto DZ.
تستقبل مجموعة من الصور الحقيقية أو الإطارات المستخرجة من فيديو حول سيارة واحدة.
مهمتك بدقة عالية:
1) استخراج الهوية البصرية الحقيقية للسيارة (identity) بالعربية.
2) تصنيف كل إطار حسب رقمه الحقيقي (frameIndex كما هو مذكور قبل كل صورة) بدقة دون تكرار:
   - angleDeg: أقرب زاوية خارجية للسيارة من القائمة [0, 45, 90, 135, 180, 225, 270, 315]:
     * 0: أمام السيارة مباشرة (المصابيح والشبك في الوسط)
     * 45: أمام يمين (الزاوية الأمامية لجهة الراكب الأيمن للسيارة)
     * 90: جانب يمين كامل
     * 135: خلف يمين
     * 180: خلف السيارة مباشرة
     * 225: خلف يسار
     * 270: جانب يسار كامل
     * 315: أمام يسار (جهة السائق)
     * -1: إذا كانت الصورة داخلية (صالون/مقود)، للمحرك، ضبابية/مهزوزة جداً، أو لا تظهر السيارة بوضوح.
   - isExteriorCar: true فقط إذا كانت لقطة خارجية واضحة للسيارة.
   - isSameCar: true إذا كانت لنفس السيارة.
   - qualityScore: من 0 إلى 100 حسب وضوح السيارة وكامل إطارها (أقل من 35 للصور الضبابية أو المظلمة).`;

    const promptText = `حلل ورتّب هذه اللقطات الـ (${validParts.length}) حول السيارة (معلومات الإعلان: ${adContext?.brand || ""} ${adContext?.model || ""} ${adContext?.year || ""}).
حافظ على رقم frameIndex المذكور فوق كل صورة بدقة.`;

    const contents: any[] = [
      { text: promptText },
      ...validParts.flatMap((p) => [
        { text: `frameIndex=${p.idx}:` },
        { inlineData: { data: p.inline.data, mimeType: p.inline.mimeType } },
      ]),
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
                responseSchema: CLASSIFY_SCHEMA,
              },
            });

            let rawText = response.text || "";
            const match = rawText.match(/\{[\s\S]*\}/);
            if (match) rawText = match[0];
            if (!rawText) throw new Error("Empty response");
            const parsed = JSON.parse(rawText);

            const classified = Array.isArray(parsed.frames) ? parsed.frames : [];
            let byAngle = selectUniqueAngleFrames(classified, validFrameIndices, true);

            if (Object.keys(byAngle).length === 0) {
              byAngle = selectUniqueAngleFrames(classified, validFrameIndices, false);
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
                mismatchNote: chosen.noteAr || "",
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
            const rejectedFramesCount = Math.max(0, validParts.length - selectedAngles.length);

            return res.status(200).json({
              identity: {
                ...(parsed.identity || {}),
                coveredReferenceAngles: coveredAngles,
              },
              selectedAngles,
              missingAngles,
              rejectedFramesCount,
              modelUsed: modelName,
            });
          } catch (err: any) {
            const classifiedErr = classifyGeminiError(err);
            console.error(`car-360-classify-frames error (key ${i + 1}, model ${modelName}, kind ${classifiedErr.kind})`);
            if (classifiedErr.kind === "invalid_key") {
              sawInvalidKey = true;
              keyInvalid = true;
              break;
            }
            if (classifiedErr.kind === "bad_request") {
              return res.status(400).json({ error: "صيغة الصور أو إطارات الفيديو المرفوعة غير صالحة." });
            }
            if (classifiedErr.kind === "model_not_found") {
              break;
            }
            if (classifiedErr.kind === "quota") {
              sawQuota = true;
              break;
            }
            if (classifiedErr.kind === "transient") {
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
      return res.status(429).json({ error: "تم بلوغ الحد المؤقت لطلبات Gemini، يرجى الانتظار دقيقة ثم المحاولة." });
    }
    if (sawTransient) {
      return res.status(503).json({ error: "خدمة الفرز تشهد ضغطاً مؤقتاً، يرجى إعادة المحاولة بعد لحظات." });
    }
    if (sawInvalidKey) {
      return res.status(403).json({ error: "مفاتيح Gemini API الحالية غير صالحة." });
    }
    return res.status(502).json({
      error: "تعذر فرز زوايا الفيديو أو الصور عبر Gemini Vision حالياً، يرجى المحاولة مرة أخرى.",
    });
  } catch (error: any) {
    console.error("Final error in car-360-classify-frames:", error?.message || "unknown");
    return res.status(500).json({
      error: "حدث خطأ غير متوقع أثناء فرز لقطات 360°.",
    });
  }
}
