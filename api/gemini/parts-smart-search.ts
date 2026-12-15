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

    const { query = "", partsSummary = [] } = req.body || {};
    if (!query || typeof query !== "string" || !query.trim()) {
      return res.status(400).json({ error: "يرجى كتابة القطعة التي تبحث عنها." });
    }

    if (keys.length === 0) {
      return res.status(500).json({ error: "لم يتم العثور على مفاتيح API." });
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

    const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
    const modelsToTry = ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-2.5-flash", "gemini-3.1-flash-lite", "gemini-3.8-flash"];

    for (let i = 0; i < Math.min(shuffledKeys.length, 3); i++) {
      for (const modelName of modelsToTry) {
        try {
          const ai = new GoogleGenAI({
            apiKey: shuffledKeys[i],
            httpOptions: { headers: { "User-Agent": "aistudio-build" } },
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

          // Grounding safeguard: filter out any IDs that do not exist in safeSummary
          const validIds = new Set(safeSummary.map((p: any) => p.id));
          if (Array.isArray(parsed.rankedIds)) {
            parsed.rankedIds = parsed.rankedIds.filter((id: string) => validIds.has(id));
          } else {
            parsed.rankedIds = [];
          }

          return res.status(200).json(parsed);
        } catch (err: any) {
          console.error(`parts-smart-search error key ${i} model ${modelName}:`, err?.message);
        }
      }
    }

    return res.status(429).json({ error: "تعذر الاتصال بالمساعد الذكي مؤقتاً، تم تفعيل البحث الذكي المحلي." });
  } catch (error: any) {
    console.error("parts-smart-search final error:", error);
    return res.status(500).json({ error: "حدث خطأ أثناء البحث الذكي عن قطع الغيار." });
  }
}
