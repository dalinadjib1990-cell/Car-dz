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
    const { query = "", adsSummary = [] } = body;
    if (!query || typeof query !== "string" || !query.trim()) {
      return res.status(400).json({ error: "يرجى كتابة ما تبحث عنه." });
    }

    if (keys.length === 0) {
      return res.status(500).json({ error: "لم يتم العثور على مفاتيح Gemini API." });
    }

    const systemInstruction = `أنت المساعد الذكي للبحث والفلترة الدقيقة في سوق السيارات الجزائري (Market Auto DZ).
مهمتك:
1) تحليل طلب المستخدم (سواء بالعربية أو الدارجة الجزائرية أو الفرنسية) بدقة واستخراج فلاتر البحث:
   - brand (الماركة بالإنجليزية مثل Renault, Volkswagen, Hyundai, Peugeot, Dacia, Toyota, Kia, Seat, Fiat, Chery, Geely, Skoda, Citroen)
   - model (الموديل مثل Clio 4, Symbol, Golf 7, Accent, Stepway, 208, Picanto)
   - wilaya (الولاية بالعربية مثل الجزائر، سطيف، وهران، باتنة، قسنطينة، بجاية...)
   - originCountry (بلد التصنيع من القائمة: فرنسا، ألمانيا، كوريا الجنوبية، اليابان، الصين، إيطاليا، رومانيا، إسبانيا، التشيك، أمريكا، أخرى)
   - fuelType (واحد من: بنزين، ديزل، غاز، كهرباء)
   - engine (مثل 1.2، 1.4، 1.5، 1.6، 1.9، 2.0، HDI، DCI، TDI)
   - gearbox (واحد من: يدوي (Manuelle)، أوتوماتيكي (Automatique))
   - minYear / maxYear (أرقام مثل 2015)
   - minPrice / maxPrice (بالدينار الجزائري! تذكر: 1 مليون سنتيم = 10,000 دج، مثلاً 180 مليون = 1800000 دج)
   - minMileage / maxMileage (بالكيلومتر، مثلاً 150 ألف = 150000)
   - keywords (كلمات مفتاحية إضافية أو اتركها فارغة)
2) تقييم قائمة المنشورات الحقيقية المرسلة لك (adsSummary) واختيار **أفضل خيار (bestAdId)** يطابق طلب المستخدم وحالة السيارة والسعر، ثم كتابة شرح بسيط ومفهوم للجميع في حقل bestMatchReason يوضح لماذا هذا الإعلان هو الأفضل.

أجب بصيغة JSON فقط بدون أي نص خارج JSON:
{
  "extractedFilters": {
    "brand": "",
    "model": "",
    "wilaya": "",
    "originCountry": "",
    "fuelType": "",
    "engine": "",
    "gearbox": "",
    "minYear": null,
    "maxYear": null,
    "minPrice": null,
    "maxPrice": null,
    "minMileage": null,
    "maxMileage": null,
    "keywords": ""
  },
  "bestAdId": "",
  "bestMatchScore": 92,
  "bestMatchReason": "شرح مختصر ومفهوم لعامة الناس لماذا هذا الإعلان هو أفضل خيار متاح.",
  "summary": "ملخص واضح للفلاتر المستخرجة",
  "topAdIds": []
}`;

    const prompt = `طلب المستخدم:
"${query.trim()}"

الإعلانات المتوفرة حالياً على المنصة (${Array.isArray(adsSummary) ? adsSummary.length : 0} إعلان):
${JSON.stringify(Array.isArray(adsSummary) ? adsSummary.slice(0, 45) : [])}`;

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
                temperature: 0.2,
                responseMimeType: "application/json",
              },
            });

            let responseText = response.text || "";
            const jsonMatch = responseText.match(/\{[\s\S]*\}/);
            if (jsonMatch) responseText = jsonMatch[0];
            return res.status(200).json(JSON.parse(responseText));
          } catch (err: any) {
            const kind = classifyGeminiError(err);
            console.error(`smart-search error (key ${i + 1}, model ${modelName}, kind ${kind})`);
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
      return res.status(429).json({ error: "تعذر الاتصال بالمساعد الذكي مؤقتاً، تم تفعيل الفلترة الذكية المحلية." });
    }
    if (sawTransient) {
      return res.status(503).json({ error: "خدمة البحث الذكي مشغولة مؤقتاً، يرجى المحاولة بعد قليل." });
    }
    if (sawInvalidKey) {
      return res.status(403).json({ error: "مفاتيح Gemini API الحالية غير صالحة." });
    }
    return res.status(502).json({ error: "تعذر إتمام البحث الذكي حالياً." });
  } catch (error: any) {
    console.error("Smart search final error:", error?.message || "unknown");
    return res.status(500).json({ error: "حدث خطأ أثناء البحث الذكي." });
  }
}
