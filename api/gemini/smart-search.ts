import { GoogleGenAI } from "@google/genai";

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

    const { query = "", adsSummary = [] } = req.body || {};
    if (!query || typeof query !== "string" || !query.trim()) {
      return res.status(400).json({ error: "يرجى كتابة ما تبحث عنه." });
    }

    if (keys.length === 0) {
      return res.status(500).json({ error: "لم يتم العثور على مفاتيح API." });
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
2) تقييم قائمة المنشورات الحقيقية المرسلة لك (adsSummary) واختيار **أفضل خيار (bestAdId)** يطابق طلب المستخدم وحالة السيارة والسعر، ثم كتابة شرح بسيط ومفهوم للجميع في حقل bestMatchReason يوضح لماذا هذا الخيار هو الأفضل.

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

    const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
    const maxTries = Math.min(shuffledKeys.length, 3);
    const modelsToTry = ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-2.5-flash", "gemini-3.1-flash-lite", "gemini-3.8-flash"];

    for (let i = 0; i < maxTries; i++) {
      for (const modelName of modelsToTry) {
        try {
          const ai = new GoogleGenAI({
            apiKey: shuffledKeys[i],
            httpOptions: {
              headers: { "User-Agent": "aistudio-build" },
            },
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
          if (jsonMatch) {
            responseText = jsonMatch[0];
          }
          const parsed = JSON.parse(responseText);
          return res.status(200).json(parsed);
        } catch (err: any) {
          console.error(`smart-search error key ${i} model ${modelName}:`, err?.message);
        }
      }
    }

    return res.status(429).json({ error: "تعذر الاتصال بالمساعد الذكي مؤقتاً، تم تفعيل الفلترة الذكية المحلية." });
  } catch (error: any) {
    console.error("Smart search final error:", error);
    return res.status(500).json({ error: "حدث خطأ أثناء البحث الذكي." });
  }
}
