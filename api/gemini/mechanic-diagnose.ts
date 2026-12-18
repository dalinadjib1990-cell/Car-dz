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
      return res.status(500).json({ error: "لم يتم العثور على مفاتيح Gemini API في إعدادات السيرفر." });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const {
      vehicle,
      confirmedDtcs,
      pendingDtcs,
      permanentDtcs,
      freezeFrame,
      liveSnapshot,
      protocolInfo,
      glossaryTerms,
      pricingMatches,
    } = body;

    const confirmedList = Array.isArray(confirmedDtcs) ? confirmedDtcs : [];
    const pendingList = Array.isArray(pendingDtcs) ? pendingDtcs : [];
    const permanentList = Array.isArray(permanentDtcs) ? permanentDtcs : [];
    const hasRealTelemetry = Boolean(liveSnapshot || freezeFrame || protocolInfo?.ecuResponding);

    if (confirmedList.length === 0 && pendingList.length === 0 && permanentList.length === 0 && !hasRealTelemetry) {
      return res.status(400).json({
        error: "لا توجد بيانات تشخيص حقيقية أو أكواد أعطال لتحليلها. اتصل بالسيارة أو أضف كوداً يدوياً أولاً.",
      });
    }

    const systemInstruction = `أنت رئيس مهندسي تشخيص الأعطال والكهرباء الميكانيكية في منصة AI Mechanic DZ الجزائرية.
مهمتك تحليل أكواد الأعطال (المؤكدة vs المعلقة/الدائمة) وإطار التجميد Freeze Frame والبيانات الحية بدقة علمية صارمة:
1. اللغات الثلاث لكل عطل: darijaExplanation (الدارجة الجزائرية بمصطلحات الميكانيكيين)، arabicExplanation (العربية الفصحى)، frenchExplanation (الفرنسية التقنية).
2. التمييز الصارم بين الأكواد المؤكدة والاحتمالات التشخيصية وعدم الادعاء أن OBD-II يكشف الأعطال الميكانيكية البحتة غير الإلكترونية.
3. التسعير الواقعي في الجزائر بالدينار الجزائري بناءً على pricingMatches المرسلة، ودون اختراع أسعار مؤكدة عند غيابها.
4. لكل عطل أعطِ severityLevel (1-4)، driveSafety ("safe" | "caution" | "stop_immediately")، وconfidencePercent (0-100) مع تنبيه أنها تقديرية.`;

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        overallVerdictDarija: { type: Type.STRING },
        overallVerdictArabic: { type: Type.STRING },
        overallVerdictFrench: { type: Type.STRING },
        confirmedVsProbabilitiesNote: { type: Type.STRING },
        mechanicalLimitationsNote: { type: Type.STRING },
        diagnoses: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              code: { type: Type.STRING },
              codeCategory: { type: Type.STRING },
              faultName: { type: Type.STRING },
              darijaExplanation: { type: Type.STRING },
              arabicExplanation: { type: Type.STRING },
              frenchExplanation: { type: Type.STRING },
              probableCauses: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    cause: { type: Type.STRING },
                    probability: { type: Type.NUMBER },
                    note: { type: Type.STRING },
                  },
                  required: ["cause", "probability", "note"],
                },
              },
              partsToCheck: { type: Type.ARRAY, items: { type: Type.STRING } },
              confirmationTests: { type: Type.ARRAY, items: { type: Type.STRING } },
              proposedFix: { type: Type.STRING },
              severityLevel: { type: Type.NUMBER },
              driveSafety: { type: Type.STRING },
              driveSafetyNote: { type: Type.STRING },
              partsCostText: { type: Type.STRING },
              laborCostText: { type: Type.STRING },
              repairDuration: { type: Type.STRING },
              confidencePercent: { type: Type.NUMBER },
              confidenceDisclaimer: { type: Type.STRING },
              pricingNote: { type: Type.STRING },
            },
            required: [
              "code", "codeCategory", "faultName",
              "darijaExplanation", "arabicExplanation", "frenchExplanation",
              "probableCauses", "partsToCheck", "confirmationTests",
              "proposedFix", "severityLevel", "driveSafety", "driveSafetyNote",
              "partsCostText", "laborCostText", "repairDuration",
              "confidencePercent", "confidenceDisclaimer", "pricingNote"
            ],
          },
        },
      },
      required: [
        "overallVerdictDarija",
        "overallVerdictArabic",
        "overallVerdictFrench",
        "confirmedVsProbabilitiesNote",
        "mechanicalLimitationsNote",
        "diagnoses",
      ],
    };

    const promptPayload = `معلومات السيارة:\n${JSON.stringify(vehicle || {})}
معلومات وحدة التحكم ECU والبروتوكول:\n${JSON.stringify(protocolInfo || null)}
الأكواد المؤكدة:\n${JSON.stringify(confirmedList)}
الأكواد المعلقة:\n${JSON.stringify(pendingList)}
الأكواد الدائمة:\n${JSON.stringify(permanentList)}
Freeze Frame:\n${JSON.stringify(freezeFrame || null)}
Live Snapshot (RPM / Speed / Coolant / Engine Load % / Sensors):\n${JSON.stringify(liveSnapshot || null)}
ملاحظة: إذا كانت الأكواد فارغة وتوجد بيانات حساسات حقيقية من ECU، حلل الحالة الصحية للمحرك والحساسات بوضوح وأنشئ عنصراً في diagnoses برمز "NO_DTC_HEALTH" يشرح قراءة الحساسات الحقيقية.
القاموس:\n${JSON.stringify((Array.isArray(glossaryTerms) ? glossaryTerms : []).slice(0, 20))}
الأسعار:\n${JSON.stringify((Array.isArray(pricingMatches) ? pricingMatches : []).slice(0, 15))}`;

    const shuffledKeys = [...keys].sort(() => Math.random() - 0.5).slice(0, 6);
    const modelsToTry = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-2.5-flash", "gemini-3.5-flash", "gemini-3.1-flash-lite"];

    let sawQuota = false;
    let sawTransient = false;
    let sawInvalidKey = false;

    for (let i = 0; i < shuffledKeys.length; i++) {
      for (const modelName of modelsToTry) {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const ai = new GoogleGenAI({
              apiKey: shuffledKeys[i],
              httpOptions: { timeout: 16000, headers: { "User-Agent": "aistudio-build" } },
            });
            const response = await ai.models.generateContent({
              model: modelName,
              contents: promptPayload,
              config: {
                systemInstruction,
                temperature: 0.2,
                responseMimeType: "application/json",
                responseSchema,
              },
            });
            let raw = (response.text || "").trim();
            const match = raw.match(/\{[\s\S]*\}/);
            if (match) raw = match[0];
            if (!raw) throw new Error("Empty response");
            return res.status(200).json(JSON.parse(raw));
          } catch (err: any) {
            const classified = classifyGeminiError(err);
            console.error(`mechanic-diagnose error (key ${i + 1}, model ${modelName}, kind ${classified.kind})`);
            if (classified.kind === "invalid_key") {
              sawInvalidKey = true;
              break;
            }
            if (classified.kind === "bad_request") {
              return res.status(400).json({ error: "بيانات التشخيص المرسلة غير صالحة." });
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
        if (sawInvalidKey) break;
      }
    }

    if (sawQuota) {
      return res.status(429).json({ error: "عذراً، تم تجاوز الحد المسموح به للطلبات المجانية في الوقت الحالي." });
    }
    if (sawTransient) {
      return res.status(503).json({ error: "خدمة التشخيص تشهد ضغطاً مؤقتاً، يرجى المحاولة بعد لحظات." });
    }
    if (sawInvalidKey) {
      return res.status(403).json({ error: "مفاتيح Gemini API الحالية غير صالحة." });
    }
    return res.status(502).json({ error: "تعذر إكمال تشخيص الأعطال حالياً." });
  } catch (err: any) {
    console.error("Vercel mechanic-diagnose error:", err?.message || "unknown");
    return res.status(500).json({ error: "حدث خطأ أثناء تحليل الأعطال بالذكاء الاصطناعي." });
  }
}
