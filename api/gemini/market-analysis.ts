import { GoogleGenAI } from "@google/genai";

export const maxDuration = 60; // Increase Vercel timeout to 60s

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
    if (keys.length === 0) {
      return res.status(500).json({ error: "لم يتم العثور على مفاتيح Gemini API." });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const { adDetails, marketData, platformStats } = body;

    const systemInstruction = `أنت خبير جزائري متخصص في سوق السيارات بالجزائر (Market Auto DZ).
اكتب تحليلك **بكلمات بسيطة وواضحة جداً يفهمها حتى الشخص العادي البسيط** (تجنب المصطلحات المالية المعقدة واشرح بالأمثلة اليومية بالدينار وملايين السنتيم).
اعتمد في تحليلك على:
1) أخبار السوق المتداولة في وسائل التواصل الاجتماعي (مجموعات فيسبوك لبيع السيارات، فيديوهات أسواق تيجلابين وسطيف وباتنة على تيك توك ويوتيوب، وآراء المشترين والبائعين اليوم).
2) المنشورات الحقيقية الموجودة حالياً على منصة Market Auto DZ (كلما زاد عدد المنشورات على المنصة نعتمد على أسعارها الحقيقية كمصدر مباشر).
3) الأسواق الأسبوعية (السبت تيجلابين، الثلاثاء عين أرنات سطيف، الأربعاء شلغوم العيد، الخميس باتنة) وأخبار الوكلاء (فيات وهران، شيري، جيلي، استيراد أقل من 3 سنوات).

يجب أن ترد بصيغة JSON فقط بهذا الهيكل الدقيق:
{
  "simpleSummary": "خلاصة السوق اليوم في 3 أسطر بكلمات بسيطة جداً يفهمها كل مواطن جزائري",
  "marketStatus": "Rising" | "Stable" | "Falling",
  "fairPrice": 2000000,
  "fairPriceMin": 1850000,
  "fairPriceMax": 2150000,
  "nationalAvgPrice": 1980000,
  "supplyDemand": "High" | "Medium" | "Low",
  "avgSellingTime": "12",
  "similarListings": 15,
  "marketPinpoints": [
    {
      "title": "عنوان النقطة الدقيقة",
      "source": "سوشيال ميديا / فيسبوك وتيك توك" | "الأسواق الأسبوعية" | "بيانات المنصة الحية" | "الوكلاء والمصانع",
      "signal": "positive" | "neutral" | "warning",
      "detail": "شرح واضح وبسيط لحالة السوق الفعلية وما يقوله الناس والتجار اليوم"
    }
  ],
  "dailyVolatilityData": [
    {"day": "السبت (تيجلابين)", "date": "سوق بومرداس", "priceIndex": 2020000, "fluctuation": "+0.8%", "marketActivity": "Peak", "notes": "شرح بسيط لما حدث في السوق"},
    {"day": "الأحد", "date": "المنصات", "priceIndex": 2010000, "fluctuation": "-0.3%", "marketActivity": "Medium", "notes": "حركة عادية بين البائعين"},
    {"day": "الإثنين", "date": "تداول", "priceIndex": 2005000, "fluctuation": "-0.2%", "marketActivity": "Medium", "notes": "تفاوض على الأسعار"},
    {"day": "الثلاثاء (سطيف)", "date": "عين أرنات", "priceIndex": 1980000, "fluctuation": "-1.2%", "marketActivity": "Peak", "notes": "أسعار معقولة ومرونة في الشراء"},
    {"day": "الأربعاء (ميلة)", "date": "شلغوم العيد", "priceIndex": 1985000, "fluctuation": "+0.2%", "marketActivity": "High", "notes": "طلب على السيارات الاقتصادية"},
    {"day": "الخميس (باتنة)", "date": "الأوراس", "priceIndex": 1975000, "fluctuation": "-0.5%", "marketActivity": "High", "notes": "فرص تفاوض جيدة"},
    {"day": "الجمعة", "date": "هدوء", "priceIndex": 1975000, "fluctuation": "0.0%", "marketActivity": "Low", "notes": "استعداد لعطلة الأسبوع"}
  ],
  "forecasts": {
    "nextWeek": {"trend": "Stable", "expectedChangePercent": "-0.5% إلى -1.5%", "expectedPrice": 1980000, "summary": "شرح بسيط للأسبوع القادم", "keyDrivers": ["سبب 1", "سبب 2"]},
    "nextMonth": {"trend": "Falling", "expectedChangePercent": "-2% إلى -4%", "expectedPrice": 1940000, "summary": "شرح بسيط للشهر القادم", "keyDrivers": ["سبب 1", "سبب 2"]},
    "upcomingMonths": {"timeframe": "3 إلى 6 أشهر", "trend": "Falling", "expectedChangePercent": "-5% إلى -8%", "expectedPrice": 1880000, "summary": "شرح بسيط للأشهر القادمة", "keyDrivers": ["سبب 1", "سبب 2"]}
  },
  "forecastTrajectoryData": [
    {"name": "قبل 3 أشهر", "price": 2080000, "type": "past"},
    {"name": "الشهر الماضي", "price": 2030000, "type": "past"},
    {"name": "اليوم", "price": 2000000, "type": "current"},
    {"name": "الأسبوع القادم", "price": 1980000, "type": "forecast"},
    {"name": "الشهر القادم", "price": 1940000, "type": "forecast"},
    {"name": "بعد 3 أشهر", "price": 1880000, "type": "forecast"},
    {"name": "بعد 6 أشهر", "price": 1820000, "type": "forecast"}
  ],
  "marketNewsRadar": {
    "importAndLaws": {"title": "الاستيراد والوكلاء", "status": "مستمر", "impact": "أثر واضح", "details": "شرح بسيط"},
    "factoriesAndLocalAssembly": {"title": "المصانع المحلية", "status": "إنتاج متواصل", "impact": "أثر واضح", "details": "شرح بسيط"},
    "socialMediaSentiment": {"title": "نبض مواقع التواصل", "status": "مراقبة حية", "sentiment": "حذر وتفاوض", "buzzTopic": "الموضوع الأكثر تداولاً اليوم", "buyerAttitude": "كيف يفكر المشتري في فيسبوك وتيك توك اليوم"},
    "weeklyMarketsInsights": {"title": "الأسواق الأسبوعية", "highlights": "ملخص بسيط لتيجلابين وسطيف وباتنة"}
  },
  "regionalComparison": [
    {"region": "الجزائر العاصمة", "price": 2050000, "diffText": "+2.5% طلب ثابت"},
    {"region": "سطيف (عين أرنات)", "price": 1940000, "diffText": "-3% أنسب للتفاوض"},
    {"region": "وهران", "price": 2000000, "diffText": "السعر المتوسط"},
    {"region": "قسنطينة", "price": 1970000, "diffText": "-1.5% حركة نشطة"},
    {"region": "باتنة", "price": 1930000, "diffText": "-3.5% فرص جيدة"}
  ],
  "recommendation": "Negotiate" | "Buy Now" | "Wait" | "Avoid",
  "bestTimeToBuy": "نصيحة عملية سهلة للشاري والبايع",
  "explanation": "توضيح بلغة بسيطة جداً يفهمها الجميع",
  "citizenAdvice": {
    "verdict": "اشترِ الآن" | "تفاوض بقوة" | "انتظر ولا تتسرع" | "تجنب هذا السعر",
    "decisionTone": "buy" | "negotiate" | "wait" | "avoid",
    "headline": "جملة مباشرة وصريحة للمواطن البسيط (مثلاً: تقدر تشري بصح ما تقبلش السعر الأول، فاوض حتى 185 مليون)",
    "simpleExplanation": "شرح سهل وبسيط جداً يشرح للمواطن البسيط علاش لازم يشري أو يستنى في ظل وضع السوق الحقيقي اليوم.",
    "targetOfferDzd": 1880000,
    "actionTips": [
      "افحص السيارة بالسكانير (OBD2) قبل دفع العربون",
      "تحقق من خلو الهيكل من الصباغة والمعاودة لأن فرقها يوصل حتى 20 مليون",
      "قارن السعر مع أسواق سطيف وتيجلابين ولا تتسرع تحت ضغط السماسرة"
    ]
  },
  "priceFactors": [
    {"factor": "سنة السيارة والكيلومتراج", "impact": "تأثير كبير", "value": "السيارة الأقل مشياً تحتفظ بقيمتها"},
    {"factor": "الصباغة والمعاودة", "impact": "فارق 5 إلى 20 مليون", "value": "النظيفة بلا صباغة مطلوبة أكثر"}
  ]
}
ملاحظة: جميع الأسعار بالدينار الجزائري (دج) وليس بملايين السنتيم المختصرة (مثال: 180 مليون = 1800000 دج).`;

    const textContent = `إحصائيات المنصة الحية حتى الآن:
${JSON.stringify(platformStats || { totalAds: (marketData || []).length })}

${adDetails?.title ? `معلومات الإعلان الحالي:
العنوان: ${adDetails.title}
السعر: ${adDetails.price ? adDetails.price + " دج" : "غير متوفر"}
الولاية: ${adDetails.wilaya || "غير متوفر"}
الماركة: ${adDetails.brand || "غير متوفر"}
سنة الصنع: ${adDetails.year || "غير متوفر"}
المسافة: ${adDetails.mileage ? adDetails.mileage + " كم" : "غير متوفر"}` : "تحليل شامل لسوق السيارات في الجزائر"}

منشورات السوق الحالية على المنصة (${(marketData || []).length}):
${JSON.stringify((marketData || []).slice(0, 20))}`;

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
              httpOptions: { timeout: 18000, headers: { "User-Agent": "aistudio-build" } },
            });

            let response;
            try {
              response = await ai.models.generateContent({
                model: modelName,
                contents: textContent,
                config: { systemInstruction, temperature: 0.4, tools: [{ googleSearch: {} }] },
              });
            } catch (toolErr: any) {
              const toolKind = classifyGeminiError(toolErr);
              if (toolKind === "invalid_key" || toolKind === "model_not_found" || toolKind === "transient") {
                throw toolErr;
              }
              response = await ai.models.generateContent({
                model: modelName,
                contents: textContent,
                config: { systemInstruction, temperature: 0.4 },
              });
            }

            let responseText = response.text || "";
            const jsonMatch = responseText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
              responseText = jsonMatch[0];
            } else {
              responseText = responseText.replace(/```(json)?/g, "").trim();
            }

            return res.status(200).json(JSON.parse(responseText));
          } catch (error: any) {
            const kind = classifyGeminiError(error);
            console.error(`market-analysis error (key ${i + 1}, model ${modelName}, kind ${kind})`);
            if (kind === "invalid_key") {
              sawInvalidKey = true;
              break;
            }
            if (kind === "bad_request") {
              return res.status(400).json({ error: "تعذر قراءة بيانات السوق المرسلة." });
            }
            if (kind === "model_not_found") break;
            if (kind === "quota") {
              sawQuota = true;
              break;
            }
            if (kind === "transient") {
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
      return res.status(503).json({ error: "خدمة تحليل السوق تشهد ضغطاً مؤقتاً، يرجى إعادة المحاولة." });
    }
    if (sawInvalidKey) {
      return res.status(403).json({ error: "مفاتيح Gemini API الحالية غير صالحة." });
    }
    return res.status(502).json({ error: "تعذر إكمال تحليل السوق حالياً." });
  } catch (error: any) {
    console.error("Final Error from Gemini market-analysis:", error?.message || "unknown");
    return res.status(500).json({ error: "حدث خطأ أثناء تحليل السوق." });
  }
}
