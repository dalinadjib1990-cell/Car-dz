import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";

export const maxDuration = 60;

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    let keys: string[] = [];
    const keysString =
      process.env.GEMINI_API_KEYS ||
      process.env.GEMINI_API_KEY ||
      process.env.VITE_GEMINI_API_KEYS ||
      process.env.VITE_GEMINI_API_KEY ||
      "";
    if (keysString) {
      keys = keys.concat(keysString.split(",").map((k) => k.trim()).filter(Boolean));
    }
    for (const [key, value] of Object.entries(process.env)) {
      if (key.startsWith("GEMINI_API_KEY_") && typeof value === "string") {
        keys.push(value.trim());
      }
    }
    keys = [...new Set(keys)].filter(Boolean);
    if (keys.length === 0) {
      return res.status(500).json({ error: "لم يتم العثور على مفاتيح API." });
    }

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
    } = req.body || {};

    const confirmedList = Array.isArray(confirmedDtcs) ? confirmedDtcs : [];
    const pendingList = Array.isArray(pendingDtcs) ? pendingDtcs : [];
    const permanentList = Array.isArray(permanentDtcs) ? permanentDtcs : [];
    const hasRealTelemetry = Boolean(liveSnapshot || freezeFrame || protocolInfo?.ecuResponding);

    if (confirmedList.length === 0 && pendingList.length === 0 && permanentList.length === 0 && !hasRealTelemetry) {
      return res.status(400).json({ error: "لا توجد بيانات تشخيص حقيقية أو أكواد أعطال لتحليلها. اتصل بالسيارة أو أضف كوداً يدوياً أولاً." });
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

    const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
    const modelsToTry = ["gemini-4-hydrogen", "gemini-3.1-flash-lite"];
    let lastError: any = null;
    let isRateLimited = false;

    for (let i = 0; i < shuffledKeys.length; i++) {
      for (const modelName of modelsToTry) {
        try {
          const ai = new GoogleGenAI({
            apiKey: shuffledKeys[i],
            httpOptions: { headers: { "User-Agent": "aistudio-build" } },
          });
          const response = await ai.models.generateContent({
            model: modelName,
            contents: promptPayload,
            config: {
              systemInstruction,
              responseMimeType: "application/json",
              responseSchema,
              ...(modelName === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            },
          });
          const raw = (response.text || "").trim();
          if (!raw) throw new Error("Empty response");
          return res.status(200).json(JSON.parse(raw));
        } catch (err: any) {
          lastError = err;
          if (err?.message?.includes("429") || err?.message?.includes("Quota exceeded") || err?.status === "RESOURCE_EXHAUSTED") {
            isRateLimited = true;
          }
        }
      }
    }

    if (isRateLimited) {
      return res.status(429).json({ error: "عذراً، تم تجاوز الحد المسموح به للطلبات المجانية في الوقت الحالي." });
    }
    throw lastError || new Error("All API keys failed");
  } catch (err) {
    console.error("Vercel mechanic-diagnose error:", err);
    return res.status(500).json({ error: "حدث خطأ أثناء تحليل الأعطال بالذكاء الاصطناعي." });
  }
}
