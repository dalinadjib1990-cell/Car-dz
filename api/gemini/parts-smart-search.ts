import { GoogleGenAI } from "@google/genai";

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

function classifyGeminiError(err: any): "invalid_key" | "bad_request" | "model_not_found" | "quota" | "transient" | "unknown" {
  const msg = String(err?.message || "");
  if (
    msg.includes("API_KEY_INVALID") ||
    msg.includes("API key not valid") ||
    msg.includes("UNAUTHENTICATED") ||
    msg.includes("PERMISSION_DENIED") ||
    msg.includes('"code":401') ||
    msg.includes('"code":403')
  ) {
    return "invalid_key";
  }
  if (msg.includes("NOT_FOUND") || msg.includes('"code":404')) return "model_not_found";
  if (msg.includes("INVALID_ARGUMENT") || msg.includes('"code":400')) return "bad_request";
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || /quota/i.test(msg)) return "quota";
  if (
    msg.includes("503") ||
    msg.includes("504") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("DEADLINE_EXCEEDED") ||
    msg.includes("500") ||
    msg.includes("ETIMEDOUT") ||
    /timeout|aborted/i.test(msg)
  ) return "transient";
  return "unknown";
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
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const { query = "", partsSummary = [] } = body;
    if (!query || typeof query !== "string" || !query.trim()) {
      return res.status(400).json({ error: "يرجى كتابة القطعة التي تبحث عنها." });
    }

    if (keys.length === 0) {
      return res.status(500).json({ error: "لم يتم العثور على مفاتيح Gemini API." });
    }

    const systemInstruction = `أنت المساعد الذكي المتخصص في سوق قطع غيار السيارات بالجزائر (MARKET AUTO DZ).
مهمتك الصارمة:
1) تحليل طلب المستخدم (بالعربية أو الدارجة الجزائرية أو الفرنسية) وتحويله إلى فلاتر بحث دقيقة:
   - categoryId (واحد من: engines, gearbox_clutch, brakes, suspension_steering, electrical_sensors, cooling_ac, body_doors_glass, lighting, wheels_tires, filters_oils_belts, interior_accessories, small_misc، أو فارغ)
   - partKeywords (اسم القطعة المستخلص مثل محرك، موتور، بواط فيتاس، توربو، بلاكات، رادياتور، فار، كابتور...)
   - brand (الماركة بالإنجليزية مثل Renault, Peugeot, Volkswagen, Hyundai, Dacia, Toyota, Kia, Seat, Fiat, Citroen, Skoda, Chery, Geely)
   - model (الموديل مثل Clio 4, Symbol, Golf 7, 208, Accent, Stepway...)
   - year (رقم السنة إن ذكر أو null)
   - engineType (مثل 1.5 dCi, 1.6 HDi, 2.0 TDI, 1.2 Essence)
   - oemNumber (رقم القطعة OEM إن ذكر)
   - condition (واحد من: جديد أصلي، جديد بديل، مستعمل، مجدد أو فارغ)
   - originType (واحد من: أصلي، بديل أو فارغ)
   - maxPrice (بالدينار الجزائري! تذكر: 18 مليون سنتيم = 1800000 دج)
   - minPrice (بالدينار الجزائري أو null)
   - wilaya (الولاية بالعربية مثل سوق أهراس، سطيف، الجزائر، وهران، قسنطينة...)
   - nearWilaya (إذا قال المستخدم "قريب من..." ضع اسم الولاية هنا)
2) البحث فقط في قائمة الإعلانات الحقيقية المرسلة لك (partsSummary).
   - قاعدة صارمة جداً: يمنع منعاً باتاً اختراع أي إعلان أو سعر أو رقم هاتف أو معلومة غير موجودة في partsSummary!
   - إذا كانت قائمة partsSummary لا تحتوي على قطعة مطابقة، أعد rankedIds: [] و explainReason يوضح أنه لا توجد قطعة مطابقة حالياً في قاعدة البيانات ويمكن للمستخدم نشر طلب قطعة غير متوفرة.
   - إذا وجدت إعلانات مطابقة في partsSummary، رتب معرفاتها في rankedIds من الأفضل تطابقاً (حسب تطابق القطعة والسعر والموقع والجودة وحالة التوثيق).

أجب بصيغة JSON فقط بدون أي نص خارج JSON:
{
  "extractedFilters": {
    "categoryId": "",
    "partKeywords": "",
    "brand": "",
    "model": "",
    "year": null,
    "engineType": "",
    "oemNumber": "",
    "condition": "",
    "originType": "",
    "minPrice": null,
    "maxPrice": null,
    "wilaya": "",
    "nearWilaya": ""
  },
  "rankedIds": [],
  "matchSummary": "ملخص واضح ومفهوم للفلاتر المستخرجة",
  "explainReason": "شرح مختصر مبني فقط على الإعلانات الحقيقية الموجودة"
}`;

    const safeSummary = Array.isArray(partsSummary) ? partsSummary.slice(0, 60) : [];
    const prompt = `طلب المستخدم:\n"${query.trim()}"\n\nالإعلانات الحقيقية المتوفرة في قاعدة البيانات (${safeSummary.length} إعلان):\n${JSON.stringify(safeSummary)}`;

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
              httpOptions: { timeout: 14000, headers: { "User-Agent": "aistudio-build" } },
            });

            const response = await ai.models.generateContent({
              model: modelName,
              contents: prompt,
              config: {
                systemInstruction,
                temperature: 0.1,
                responseMimeType: "application/json",
              },
            });

            let responseText = response.text || "";
            const jsonMatch = responseText.match(/\{[\s\S]*\}/);
            if (jsonMatch) responseText = jsonMatch[0];
            const parsed = JSON.parse(responseText);

            const validIds = new Set(safeSummary.map((p: any) => p.id));
            parsed.rankedIds = Array.isArray(parsed.rankedIds)
              ? parsed.rankedIds.filter((id: string) => validIds.has(id))
              : [];

            return res.status(200).json(parsed);
          } catch (err: any) {
            const kind = classifyGeminiError(err);
            console.error(`parts-smart-search error (key ${i + 1}, model ${modelName}, kind ${kind})`);
            if (kind === "invalid_key") {
              sawInvalidKey = true;
              break;
            }
            if (kind === "bad_request") {
              return res.status(400).json({ error: "صيغة البحث غير صالحة." });
            }
            if (kind === "model_not_found") break;
            if (kind === "quota") {
              sawQuota = true;
              break;
            }
            if (kind === "transient") {
              sawTransient = true;
              if (attempt === 0) {
                await sleep(400);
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
      return res.status(429).json({ error: "تعذر الاتصال بالمساعد الذكي مؤقتاً، تم تفعيل البحث الذكي المحلي." });
    }
    if (sawTransient) {
      return res.status(503).json({ error: "خدمة البحث الذكي مشغولة مؤقتاً." });
    }
    if (sawInvalidKey) {
      return res.status(403).json({ error: "مفاتيح Gemini API الحالية غير صالحة." });
    }
    return res.status(502).json({ error: "تعذر إتمام البحث الذكي عن قطع الغيار حالياً." });
  } catch (error: any) {
    console.error("parts-smart-search final error:", error?.message || "unknown");
    return res.status(500).json({ error: "حدث خطأ أثناء البحث الذكي عن قطع الغيار." });
  }
}
