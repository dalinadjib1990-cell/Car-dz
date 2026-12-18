import { GoogleGenAI, Type } from "@google/genai";

export const maxDuration = 60;

const ANGLE_DESCRIPTIONS: Record<number, { labelAr: string; cameraPrompt: string }> = {
  0: {
    labelAr: "أمامية (0°)",
    cameraPrompt: "0 degrees direct straight-on front view, centered symmetrically facing the front grille and headlights",
  },
  45: {
    labelAr: "أمامية يمين (45°)",
    cameraPrompt: "45 degrees front-right three-quarter view showing the front bumper, front grille, and right side profile",
  },
  90: {
    labelAr: "جانبية يمين (90°)",
    cameraPrompt: "90 degrees pure perpendicular right side profile view showing the passenger-side doors, windows, and both right wheels",
  },
  135: {
    labelAr: "خلفية يمين (135°)",
    cameraPrompt: "135 degrees rear-right three-quarter view showing the right side and rear taillights/bumper",
  },
  180: {
    labelAr: "خلفية (180°)",
    cameraPrompt: "180 degrees direct straight-on rear view showing the rear hatch/trunk, taillights, and rear bumper centered",
  },
  225: {
    labelAr: "خلفية يسار (225°)",
    cameraPrompt: "225 degrees rear-left three-quarter view showing the rear end and left driver-side profile",
  },
  270: {
    labelAr: "جانبية يسار (270°)",
    cameraPrompt: "270 degrees pure perpendicular left side profile view showing the driver-side doors, windows, and both left wheels",
  },
  315: {
    labelAr: "أمامية يسار (315°)",
    cameraPrompt: "315 degrees front-left three-quarter view showing the front grille/headlights and left driver-side profile",
  },
};

function splitKeyList(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((k) => k.trim().replace(/^["']|["']$/g, ""))
    .filter((k) => k.length >= 10);
}

function getGeminiApiKeys(): string[] {
  const priorityKeys: string[] = [];
  const generalKeys: string[] = [];

  const priorityVars = [
    process.env.GEMINI_IMAGE_API_KEY,
    process.env.GEMINI_IMAGE_API_KEYS,
  ];
  for (const val of priorityVars) {
    if (typeof val === "string" && val.trim()) {
      priorityKeys.push(...splitKeyList(val));
    }
  }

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
      generalKeys.push(...splitKeyList(val));
    }
  }

  for (const [key, value] of Object.entries(process.env)) {
    if (
      typeof value === "string" &&
      value.trim() &&
      /^(VITE_)?(GEMINI|GOOGLE)(_[A-Z0-9]+)*_?KEY[0-9_]*$/i.test(key)
    ) {
      if (/IMAGE/i.test(key)) {
        priorityKeys.push(...splitKeyList(value));
      } else {
        generalKeys.push(...splitKeyList(value));
      }
    }
  }

  const shuffledGeneral = [...new Set(generalKeys)].sort(() => Math.random() - 0.5);
  return [...new Set([...priorityKeys, ...shuffledGeneral])].filter((k) => k.length >= 10);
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
          headers: { "User-Agent": "MarketAutoDZ-360Angle/1.0" },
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

function hasCloseReferenceCoverage(angleDeg: number, covered: number[]): boolean {
  if (!Array.isArray(covered) || covered.length === 0) return false;
  return covered.some((c) => {
    const diff = Math.abs(c - angleDeg);
    const circularDiff = Math.min(diff, 360 - diff);
    return circularDiff <= 45;
  });
}

const VERIFY_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    matchesIdentity: { type: Type.BOOLEAN },
    matchesAngle: { type: Type.BOOLEAN },
    confidence: { type: Type.INTEGER },
    mismatchNoteAr: { type: Type.STRING },
  },
  required: ["matchesIdentity", "matchesAngle", "confidence", "mismatchNoteAr"],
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
    const {
      angleDeg,
      identity = {},
      referenceImages = [],
      previousAngleImage = null,
    } = body;

    const angleSpec = ANGLE_DESCRIPTIONS[Number(angleDeg)];
    if (!angleSpec) {
      return res.status(400).json({ error: "زاوية الدوران المطلوبة غير صالحة." });
    }

    const refParts = (await Promise.all((referenceImages || []).slice(0, 5).map(resolveImageToInlineData))).filter(
      Boolean
    ) as Array<{ data: string; mimeType: string }>;

    if (refParts.length === 0) {
      return res.status(400).json({ error: "لا توجد صور مرجعية صالحة لتوليد الزاوية." });
    }

    const prevPart = previousAngleImage ? await resolveImageToInlineData(previousAngleImage) : null;

    const generationPrompt = `You are a precision automotive visual simulator.
Using ALL provided reference photos of this exact vehicle as strict visual references${prevPart ? " (and the final continuity frame from the previous angle)" : ""}, generate ONE photorealistic image of THIS EXACT SAME CAR photographed from:
CAMERA ANGLE: ${angleSpec.cameraPrompt}.

STRICT VEHICLE IDENTITY LOCK (DO NOT CHANGE OR HALLUCINATE FEATURES):
- Make & Model: ${identity?.brand || ""} ${identity?.model || ""} (${identity?.yearApprox || ""})
- Color: ${identity?.colorName || ""} (${identity?.colorHex || ""})
- Body shape: ${identity?.bodyType || ""}
- Headlights/Taillights: ${identity?.headlights || ""}
- Front Grille: ${identity?.grille || ""}
- Wheels / Rims: ${identity?.rims || ""}
- Side Mirrors: ${identity?.mirrors || ""}
- Distinctive real details: ${Array.isArray(identity?.distinctiveDetails) ? identity.distinctiveDetails.join(", ") : "keep exact trim"}

CRITICAL CONSISTENCY RULES:
1. Keep the EXACT same car model, generation, proportions, paint color, wheels/rims, headlights, mirrors, and trim shown in the reference photos.
2. Do NOT upgrade wheels, do NOT add non-existent spoilers/sunroofs/body kits, and do NOT change the car into another model.
3. Frame the full vehicle cleanly centered at eye-level (horizon steady, vehicle occupying ~70% of frame width) inside a neutral light-gray concrete automotive studio turntable with soft natural studio lighting so all 8 angles align seamlessly in a 360° viewer.
4. No text, watermarks, logos, or license plate text overlays.`;

    const contentsParts: any[] = [
      { text: generationPrompt },
      ...refParts.map((p) => ({ inlineData: { data: p.data, mimeType: p.mimeType } })),
      ...(prevPart ? [{ inlineData: { data: prevPart.data, mimeType: prevPart.mimeType } }] : []),
    ];

    const orderedKeys = keys;
    const imageModelsToTry = [
      "gemini-2.5-flash-image",
      "gemini-3.1-flash-image",
      "gemini-3.1-flash-lite-image",
      "gemini-3-pro-image",
    ];

    let generatedBase64 = "";
    let generatedMime = "image/jpeg";
    let modelUsed = "";
    let workingKey = orderedKeys[0];
    let lastError: any = null;
    let freeTierZeroKeys = 0;
    let rateLimitedKeys = 0;
    let invalidKeys = 0;
    let regionBlockedCount = 0;
    let keysTried = 0;

    const tryKeyForImage = async (apiKey: string, keyIdx: number) => {
      let thisKeySawQuota = false;
      let thisKeyFreeTierZero = false;
      let thisKeyInvalid = false;
      let thisKeyRegionBlocked = false;
      let keyLastErr: any = null;

      for (const modelName of imageModelsToTry) {
        try {
          const ai = new GoogleGenAI({
            apiKey,
            httpOptions: { timeout: 25000, headers: { "User-Agent": "aistudio-build" } },
          });

          const response = await ai.models.generateContent({
            model: modelName,
            contents: contentsParts,
            config: {
              responseModalities: ["IMAGE", "TEXT"],
            },
          });

          const parts = response.candidates?.[0]?.content?.parts || [];
          const imgPart = parts.find((p: any) => p.inlineData?.data);
          if (imgPart?.inlineData?.data) {
            return {
              ok: true as const,
              data: imgPart.inlineData.data,
              mimeType: imgPart.inlineData.mimeType || "image/jpeg",
              modelUsed: modelName,
              apiKey,
            };
          }
        } catch (err: any) {
          keyLastErr = err;
          const msg = String(err?.message || "");
          console.error(`car-360-angle error (angle ${angleDeg}, key ${keyIdx + 1}/${orderedKeys.length}, model ${modelName}):`, msg);

          const isFreeTierZero =
            (msg.includes("limit: 0") || msg.includes("limit:0")) &&
            /FreeTier|free_tier/i.test(msg);

          if (isFreeTierZero) {
            thisKeyFreeTierZero = true;
            break;
          }

          if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || /quota/i.test(msg)) {
            thisKeySawQuota = true;
          } else if (msg.includes("FAILED_PRECONDITION") || msg.includes("not available in your country")) {
            thisKeyRegionBlocked = true;
            break;
          } else if (
            msg.includes("API_KEY_INVALID") ||
            msg.includes("API key not valid") ||
            msg.includes("UNAUTHENTICATED") ||
            msg.includes("PERMISSION_DENIED")
          ) {
            thisKeyInvalid = true;
            break;
          }
        }
      }

      return {
        ok: false as const,
        thisKeySawQuota,
        thisKeyFreeTierZero,
        thisKeyInvalid,
        thisKeyRegionBlocked,
        keyLastErr,
      };
    };

    const KEY_BATCH_SIZE = 6;
    for (let start = 0; start < orderedKeys.length; start += KEY_BATCH_SIZE) {
      const batch = orderedKeys.slice(start, start + KEY_BATCH_SIZE);
      const outcomes = await Promise.all(
        batch.map((k, offset) => tryKeyForImage(k, start + offset))
      );

      for (const out of outcomes) {
        keysTried++;
        if (out.ok) {
          generatedBase64 = out.data;
          generatedMime = out.mimeType;
          modelUsed = out.modelUsed;
          workingKey = out.apiKey;
          break;
        }
        if (out.keyLastErr) lastError = out.keyLastErr;
        if (out.thisKeyFreeTierZero) freeTierZeroKeys++;
        else if (out.thisKeySawQuota) rateLimitedKeys++;
        else if (out.thisKeyInvalid) invalidKeys++;
        if (out.thisKeyRegionBlocked) regionBlockedCount++;
      }

      if (generatedBase64) break;
    }

    if (!generatedBase64) {
      if (freeTierZeroKeys > 0 && rateLimitedKeys === 0) {
        const extraNote = invalidKeys > 0 ? ` و${invalidKeys} غير صالح` : "";
        return res.status(429).json({
          isFreeTierImageBlock: true,
          keysFoundCount: keys.length,
          keysTriedCount: keysTried,
          freeTierZeroCount: freeTierZeroKeys,
          invalidKeysCount: invalidKeys,
          error: `تم فحص ${keysTried} من أصل ${keys.length} مفاتيح Gemini (${freeTierZeroKeys} باقة مجانية limit: 0${extraNote}). جوجل تجعل حصة توليد الصور = 0 على المفاتيح المجانية بعكس تحليل النصوص وفحص الصور؛ لذا التدوير بين عدة مفاتيح مجانية لا يفعّل توليد الصور، ويلزم تفعيل الفوترة (Billing) على مشروع لمفتاح واحد على الأقل في Vercel.`,
        });
      }
      if (rateLimitedKeys > 0 || freeTierZeroKeys > 0) {
        return res.status(429).json({
          isFreeTierImageBlock: false,
          keysFoundCount: keys.length,
          keysTriedCount: keysTried,
          error: `تم فحص ${keysTried} مفاتيح Gemini (${freeTierZeroKeys} باقة مجانية limit:0، و${rateLimitedKeys} تجاوزت الحد المؤقت). يرجى الانتظار دقيقة أو التأكد من ربط مفتاح بفوترة مفعّلة في إعدادات Vercel.`,
        });
      }
      if (regionBlockedCount > 0) {
        return res.status(400).json({
          error: "نموذج توليد الصور غير مدعوم حالياً في المنطقة الجغرافية لمفتاح API المستخدم.",
          details: lastError?.message,
        });
      }
      return res.status(502).json({
        error: `تعذر توليد صورة الزاوية ${angleSpec.labelAr} عبر Gemini Image Generation بعد تجربة ${keysTried} مفاتيح.`,
        details: lastError?.message,
      });
    }

    // Visual Fidelity & Consistency Audit against original reference photo #1
    const coveredRef = Array.isArray(identity?.coveredReferenceAngles)
      ? identity.coveredReferenceAngles
      : [];
    const directRefAvailable = hasCloseReferenceCoverage(Number(angleDeg), coveredRef);

    let matchesIdentity = true;
    let matchesAngle = true;
    let confidence = directRefAvailable ? 85 : 68;
    let mismatchNote = directRefAvailable
      ? ""
      : "زاوية مولدة تقريبياً بالذكاء الاصطناعي لعدم توفر لقطة أصلية قريبة لهذه الجهة.";

    try {
      const verifyAi = new GoogleGenAI({
        apiKey: workingKey,
        httpOptions: { timeout: 15000, headers: { "User-Agent": "aistudio-build" } },
      });
      const verifyRes = await verifyAi.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: [
          {
            text: `قارن الصورة المولدة (الثانية) بالصورة المرجعية الأصلية للسيارة (الأولى) وهوية السيارة: ${identity?.brand || ""} ${identity?.model || ""} ${identity?.colorName || ""}.
هل تحافظ الصورة المولدة على نفس السيارة، اللون، الشكل، والجنوط وهل تعكس زاوية ${angleSpec.cameraPrompt}؟
أرجع JSON دقيقاً واكتب mismatchNoteAr بالعربية.`,
          },
          { inlineData: { data: refParts[0].data, mimeType: refParts[0].mimeType } },
          { inlineData: { data: generatedBase64, mimeType: generatedMime } },
        ],
        config: {
          temperature: 0.1,
          responseMimeType: "application/json",
          responseSchema: VERIFY_SCHEMA,
        },
      });
      let vText = verifyRes.text || "";
      const vMatch = vText.match(/\{[\s\S]*\}/);
      if (vMatch) vText = vMatch[0];
      const vParsed = JSON.parse(vText);
      matchesIdentity = Boolean(vParsed.matchesIdentity);
      matchesAngle = Boolean(vParsed.matchesAngle);
      if (Number.isFinite(Number(vParsed.confidence))) {
        confidence = Math.max(0, Math.min(100, Math.round(Number(vParsed.confidence))));
      }
      if (!matchesIdentity || !matchesAngle || confidence < 65) {
        mismatchNote =
          String(vParsed.mismatchNoteAr || "").trim() ||
          "زاوية مولدة تقريبياً — قد تختلف بعض التفاصيل عن السيارة الأصلية.";
      }
    } catch (verifyErr) {
      console.warn("car-360-angle verify warning:", (verifyErr as any)?.message);
    }

    const isConfirmedAngle = matchesIdentity && matchesAngle && confidence >= 65 && directRefAvailable;
    const isApproximate = !isConfirmedAngle;

    return res.status(200).json({
      angleDeg: Number(angleDeg),
      labelAr: angleSpec.labelAr,
      imageDataUrl: `data:${generatedMime};base64,${generatedBase64}`,
      mimeType: generatedMime,
      isConfirmedAngle,
      isApproximate,
      confidence,
      mismatchNote,
      modelUsed,
    });
  } catch (error: any) {
    console.error("Final error in car-360-angle:", error);
    return res.status(500).json({
      error: error?.message || "حدث خطأ غير متوقع أثناء توليد زاوية 360°.",
    });
  }
}
