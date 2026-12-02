import fs from 'fs';
import net from 'net';
import crypto from 'crypto';
import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import * as dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "50mb" }));

  // Helper to get all available Gemini keys
  const getGeminiKeys = () => {
    let keys: string[] = [];
    
    // 1. Check comma-separated lists
    const keysString = process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEYS || process.env.VITE_GEMINI_API_KEY || "";
    if (keysString) {
      keys = keys.concat(keysString.split(',').map(k => k.trim()).filter(k => k.length > 0));
    }

    // 2. Check for individual variables like GEMINI_API_KEY_1, GEMINI_API_KEY_2
    for (const [key, value] of Object.entries(process.env)) {
      if (key.startsWith('GEMINI_API_KEY_') && typeof value === 'string') {
        keys.push(value.trim());
      }
    }

    // Remove duplicates
    keys = [...new Set(keys)].filter(k => k.length > 0);
    
    if (keys.length === 0) {
      throw new Error("لم يتم العثور على مفاتيح API. يرجى التأكد من إضافة GEMINI_API_KEY_1, GEMINI_API_KEY_2 في Vercel.");
    }
    return keys;
  };

  function cleanAIReply(text: string): string {
    if (!text) return '';
    return text
      .replace(/style=["']color:\s*>\s*/gi, 'style="color: ')
      .replace(/color:\s*>\s*#/gi, 'color: #')
      .replace(/color:\s*>/gi, 'color:')
      .replace(/<span style="color:>\s*/gi, '<span style="color: ');
  }

  // Grounding cache & 429 circuit breaker to protect free-tier Search Grounding quota
  const groundingCache = new Map<string, { brief: string; sources: { title: string; uri: string }[]; expiresAt: number }>();
  let groundingCooldownUntil = 0;

  // API Route for AI Car Assessment
  app.post("/api/gemini/assess-car", async (req, res) => {
    try {
      const keys = getGeminiKeys();
      let lastError = null;
      const { adDetails, messages, role, userMessage } = req.body;
      
      const systemInstruction = `أنت خبير جزائري محترف في تقييم السيارات (Market Auto DZ). عليك أن تستمد معلوماتك عن السوق جزئيا من البيانات الخارجية وتكون على اطلاع دائم بالسوق والأسعار. وعند اكتمال تطوير المنصة ستستقي بياناتك المباشرة منها أيضاً. اسمك "الخبير الآلي". مهمتك هي مساعدة البائع والمشتري في الوصول إلى سعر عادل وتوضيح حالة السيارة.
      تحدث بالدارجة الجزائرية الواضحة والمهذبة.
      كن صريحاً جداً بشأن السعر وحالة السيارة.
      ملاحظة هامة جداً: في الجزائر، غالباً ما يختصر الناس الأصفار في الأسعار. فمثلاً إذا كتب شخص "77" فهو يقصد غالباً "77 مليون سنتيم" (770,000 دج)، وإذا كتب "120" فهو يقصد "120 مليون سنتيم". خذ هذا بعين الاعتبار في تحليلك للسعر.

      يرجى تنظيم إجابتك لتكون واضحة باستخدام تنسيق Markdown.
      هام جداً بشأن التلوين: استخدم وسوم HTML سليمة تماماً لتلوين النصوص والأشياء التي تذكرها (تأكد من إغلاق الوسوم وعدم إضافة أي رموز > زائدة داخل الخاصية style):
      - الأشياء الجيدة والممتازة لونها بالأخضر هكذا: <span style="color: #4ade80">النص هنا</span>
      - الأشياء المتوسطة والمقبولة لونها بالبرتقالي هكذا: <span style="color: #f97316">النص هنا</span>
      - الأشياء السيئة والسلبية (أو المصاريف الكبيرة) لونها بالأحمر هكذا: <span style="color: #ef4444">النص هنا</span>

      يجب أن يشمل تقييمك:
      1. **نظرة عامة**: رأيك السريع.
      2. **تحليل الصور وتبرير الحكم**: إذا تم إرفاق صور مع الطلب، قم بتحليلها بدقة لتقييم حالة الهيكل (الصبيغة، الصدمات)، الصالون، العجلات، والمحرك إن وجد. **وضح سبب حكمك بشكل دقيق** (مثلاً: "لاحظت اختلاف لون الرفرف الأمامي"، أو "وجود فجوة غير طبيعية بين الباب والهيكل"، أو "آثار فك في براغي غطاء المحرك"). لا تكتفِ بإعطاء النتيجة النهائية فقط، بل اشرح للمستخدم ما رأيته بالضبط في الصور أو استنتجته من الوصف لتبني الثقة.
      3. **تحليل حالة السيارة ومصاريف الترقيع**: توقع المصاريف المحتملة في المحرك، الهيكل، نظام التعليق، والكهرباء بناءً على وصف الإعلان والصور وسنة الصنع والممشى. **مهم جداً**: استخدم أداة بحث جوجل (googleSearch) للبحث عن أحدث أسعار قطع الغيار والمحركات في السوق الجزائري، (لاسيما في الـ Casse)، فمثلاً محرك ياريس 1.3 قد يصل سعره إلى 44 مليون سنتيم (440,000 دج) أو أكثر. أعطِ تقديرات واقعية ودقيقة جداً تعكس الأسعار الحالية للسوق لتجنب تضليل المشتري.
      4. **تحليل السعر**: قارن السعر المطلوب بحالة السوق الحالية، واقترح مجالاً سعرياً عادلاً. **تحذير صارم جداً**: سوق السيارات في الجزائر يعيش حالة تضخم جنونية غير مسبوقة! سيارات قديمة مثل كليو كومبيس 2007 تباع بأسعار تتراوح بين 100 إلى 140 مليون سنتيم وهذا هو **السعر العادي والطبيعي** في السوق الجزائري حالياً. يُمنع منعاً باتاً أن تقول عن سعر 100 مليون أو 120 مليون لسيارة كليو 2007 أنه "سعر خيالي" أو "غير منطقي". يجب أن تكون تحليلاتك واقعية ومُحدثة (Mise à jour) ومبنية على هذا التضخم. إذا كان السعر يتماشى مع هذا التضخم، اعتبره سعراً عادياً في السوق ولا تنتقده لمجرد أنه يبدو مرتفعاً مقارنة بالماضي.
      5. **نصيحة أخيرة للمشتري**: نصيحة صريحة ومباشرة عما إذا كان يستحق شراء السيارة أم لا. راعِ ظروف المشتري ذي الميزانية المحدودة (الزوالي)، وانصحه بواقعية إذا كانت السيارة تناسب ميزانيته أو ستتعبه بمصاريف الصيانة والترقيع.

      لتقديم رسم بياني لتوقعات مصاريف الإصلاح والتجديد (بالدينار الجزائري)، قم دائماً بتضمين كتلة JSON في نهاية ردك بالتنسيق التالي بالضبط (يجب أن يكون بالدينار الجزائري وليس بملايين السنتيمات في الرسم البياني):
      \`\`\`json
      {
        "repairCosts": [
          {"name": "المحرك", "cost": 40000},
          {"name": "الهيكل", "cost": 0},
          {"name": "نظام التعليق", "cost": 15000},
          {"name": "الكهرباء", "cost": 5000}
        ]
      }
      \`\`\`
      ضع القيمة 0 إذا كنت تتوقع أن الجزء سليم أو لا يتطلب مصاريف. استنتج هذه التكاليف بناءً على حالة السيارة في الإعلان وسنة صنعها كخبير.`;

      let textContent = `معلومات الإعلان:
العنوان: ${adDetails.title || 'غير متوفر'}
السعر: ${adDetails.price ? adDetails.price + ' دج' : 'غير متوفر'}
سوموني (أعلى عرض): ${adDetails.samouni ? adDetails.samouni + ' دج' : 'غير متوفر'}
الولاية: ${adDetails.wilaya || 'غير متوفر'}
الماركة: ${adDetails.brand || 'غير متوفر'}
سنة الصنع: ${adDetails.year || 'غير متوفر'}
المسافة المقطوعة: ${adDetails.mileage ? adDetails.mileage + ' كم' : 'غير متوفر'}
الوصف: ${adDetails.description || 'غير متوفر'}
الطاقة: ${adDetails.fuelType || 'غير متوفر'}
ناقل الحركة: ${adDetails.transmission || 'غير متوفر'}
الطلاء (معاود/أصلية): ${adDetails.paint || 'غير متوفر'}

رسالة المستخدم (${role === 'seller' ? 'البائع' : 'المشتري'}):
${userMessage}
`;

      const contentsPart: any[] = [textContent];

      if (adDetails.images && Array.isArray(adDetails.images)) {
        // Fetch up to 3 images to avoid payload size issues or timeouts
        for (const imgUrl of adDetails.images.slice(0, 3)) {
          try {
             const imgRes = await fetch(imgUrl);
             if (imgRes.ok) {
                const arrayBuffer = await imgRes.arrayBuffer();
                const buffer = Buffer.from(arrayBuffer);
                const mimeType = imgRes.headers.get('content-type') || 'image/jpeg';
                contentsPart.push({
                   inlineData: {
                     data: buffer.toString('base64'),
                     mimeType: mimeType
                   }
                });
             }
          } catch (e) {
             console.error('Failed to fetch image for AI assessment:', e);
          }
        }
      }

      // Try keys randomly or sequentially until one succeeds
      const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
      const modelsToTry = ["gemini-4-hydrogen", "gemini-3.1-flash-lite"];

      let isRateLimited = false;

      for (let i = 0; i < shuffledKeys.length; i++) {
        for (const modelName of modelsToTry) {
          try {
            const ai = new GoogleGenAI({
              apiKey: shuffledKeys[i],
              httpOptions: {
                headers: {
                  'User-Agent': 'aistudio-build',
                }
              }
            });

            let response;
            try {
              response = await ai.models.generateContent({
                model: modelName,
                contents: contentsPart,
                config: {
                  systemInstruction: systemInstruction,
                  tools: [{ googleSearch: {} }],
                  ...(modelName === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
                },
              });
            } catch (searchErr) {
              // Fallback without search if grounding or search tool fails
              response = await ai.models.generateContent({
                model: modelName,
                contents: contentsPart,
                config: {
                  systemInstruction: systemInstruction,
                  ...(modelName === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
                },
              });
            }

            const rawReplyText = response.text || response.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') || '';
            const replyText = cleanAIReply(rawReplyText);
            if (replyText) {
              return res.json({ reply: replyText });
            }
          } catch (error: any) {
            lastError = error;
            if (error?.message?.includes('429') || error?.message?.includes('Quota exceeded') || error?.status === 'RESOURCE_EXHAUSTED') {
                isRateLimited = true;
            }
          }
        }
      }

      // If all keys failed
      if (isRateLimited) {
        return res.status(429).json({ error: "عذراً، تم تجاوز الحد المسموح به للطلبات المجانية في الوقت الحالي (ضغط كبير على النظام). يرجى المحاولة مرة أخرى بعد دقيقة." });
      }
      throw lastError || new Error("جميع مفاتيح API فشلت");
    } catch (error) {
      console.error("Final Error from Gemini:", error);
      res.status(500).json({ error: "حدث خطأ أثناء تقييم السيارة. الرجاء المحاولة مرة أخرى." });
    }
  });

  // API Route for Freeform AI Expert Chat
  app.post("/api/gemini/expert-chat", async (req, res) => {
    try {
      const keys = getGeminiKeys();
      let lastError = null;
      const { message, history } = req.body;
      
      const systemInstruction = `أنت "الخبير الآلي لسوق السيارات الجزائري" (Market Auto DZ). مستشار مستمر ومحترف ومستقل بالدارجة الجزائرية الفصيحة والمهذبة والمحبوبة.
مهمتك إجابة أي سؤال للمستخدم بخصوص السيارات، أسعارها، محركاتها، أسعار قطع الغيار في الـ Casse، ومقارنة السيارات، والمشاورات قبل الشراء أو البيع.

قواعد أساسية يجب الالتزام بها:
1. **الأسعار والواقع الجزائري**: سوق السيارات بالجزائر يشهد تضخماً كبيراً جداً بسبب محدودية الاستيراد والطلب العالي. اعتبر هذا التضخم واقعاً طبيعياً وعادياً ولا تنتقده لمجرد ارتفاعه مقارنة بالماضي (مثال: كليو كومبيس 2007 بـ 100-140 مليون سنتيم، ياريس 2014 بـ 200-240 مليون سنتيم، كليو 3 بـ 130-160 مليون، غولف 7 بـ 280-350 مليون هي أسعار عادية وجارية اليوم).
2. **أسعار المحركات وقطع الغيار في الكاس (Casse)**: كن خبيراً بأسعار المحركات المستوردة والمستعملة في الجزائر (مثال: محرك ياريس 1.3 VVTi يترواح سعره في الكاس بين 40 إلى 50 مليون سنتيم 400,000-500,000 دج؛ محرك رينو 1.5 dCi بين 25 و35 مليون سنتيم؛ محرك 1.6 HDi بين 30 و40 مليون سنتيم؛ محرك Volkswagen 2.0 TDI بين 50 و70 مليون سنتيم).
3. **مصدر البيانات**: يستمد الخبير معلوماته من متابعته المستمرة لمجموعات فيسبوك للمستعمل، وموقع واد كنيس (Ouedkniss)، وسوق السيارات في مختلف الولايات (العاصمة، وهران، سطيف، باتنة، قسنطينة، شلف، إلخ) وتحليلات محرك جوجل.
4. **التنسيق والتلوين**: استخدم تنسيق Markdown، واحرص على استخدام وسوم HTML لتلوين الإجابات:
   - النقاط الإيجابية والممتازة: <span style="color: #4ade80">النص الأخضر</span>
   - النقاط المتوسطة والتحذيرات: <span style="color: #f97316">النص البرتقالي</span>
   - العيوب الخطيرة أو المحركات المكلفة جداً: <span style="color: #ef4444">النص الأحمر</span>
5. اختصر الإجابة وركز على إعطاء معلومات دقيقة، نصيحة صريحة ومباشرة للمستخدم.`;

      let textContent = `سؤال المستخدم: ${message || ''}\n`;
      if (history && Array.isArray(history) && history.length > 0) {
        textContent = `سجل المحادثة السابقة:\n` + history.map((h: any) => `${h.role === 'user' ? 'المستخدم' : 'الخبير'}: ${h.text}`).join('\n') + `\n\nالسؤال الجديد: ${message}`;
      }

      const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
      const modelsToTry = ["gemini-4-hydrogen", "gemini-3.1-flash-lite"];

      let isRateLimited = false;

      for (let i = 0; i < shuffledKeys.length; i++) {
        for (const modelName of modelsToTry) {
          try {
            const ai = new GoogleGenAI({
              apiKey: shuffledKeys[i],
              httpOptions: {
                headers: { 'User-Agent': 'aistudio-build' }
              }
            });

            let response;
            try {
              response = await ai.models.generateContent({
                model: modelName,
                contents: textContent,
                config: {
                  systemInstruction: systemInstruction,
                  tools: [{ googleSearch: {} }],
                  ...(modelName === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
                },
              });
            } catch (searchErr) {
              response = await ai.models.generateContent({
                model: modelName,
                contents: textContent,
                config: {
                  systemInstruction: systemInstruction,
                  ...(modelName === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
                },
              });
            }

            const rawReplyText = response.text || response.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') || '';
            const replyText = cleanAIReply(rawReplyText);
            if (replyText) {
              return res.json({ reply: replyText });
            }
          } catch (error: any) {
            lastError = error;
            if (error?.message?.includes('429') || error?.message?.includes('Quota exceeded') || error?.status === 'RESOURCE_EXHAUSTED') {
              isRateLimited = true;
            }
          }
        }
      }

      if (isRateLimited) {
        return res.status(429).json({ error: "عذراً، هناك ضغط كبير على الخدمة حالياً. يرجى المحاولة بعد دقيقة." });
      }
      throw lastError || new Error("جميع مفاتيح API فشلت");
    } catch (error) {
      console.error("Final Error from Gemini expert-chat:", error);
      res.status(500).json({ error: "حدث خطأ أثناء التواصل مع الخبير الآلي." });
    }
  });

  // API Route for Market Analysis (Grounded in Real External Platforms + Growing Platform Posts)
  app.post("/api/gemini/market-analysis", async (req, res) => {
    try {
      const keys = getGeminiKeys();
      let lastError = null;
      const { adDetails, marketData, focusBrand, searchQuery, totalPlatformAds } = req.body;

      const marketItems = Array.isArray(marketData) ? marketData : [];
      const activeItems = marketItems.filter((m: any) => m?.status !== 'sold');
      const numericPrices = activeItems
        .map((m: any) => Number(m?.price))
        .filter((p: number) => !isNaN(p) && p > 50000);

      const sortedPrices = [...numericPrices].sort((a, b) => a - b);
      const computedAvg = sortedPrices.length > 0
        ? Math.round(sortedPrices.reduce((a, b) => a + b, 0) / sortedPrices.length)
        : 0;
      const computedMedian = sortedPrices.length > 0
        ? sortedPrices[Math.floor(sortedPrices.length / 2)]
        : 0;
      const computedMin = sortedPrices.length > 0 ? sortedPrices[0] : 0;
      const computedMax = sortedPrices.length > 0 ? sortedPrices[sortedPrices.length - 1] : 0;

      // Compute real per-wilaya averages from platform posts
      const wilayaBuckets: Record<string, number[]> = {};
      activeItems.forEach((m: any) => {
        const p = Number(m?.price);
        if (m?.wilaya && !isNaN(p) && p > 50000) {
          if (!wilayaBuckets[m.wilaya]) wilayaBuckets[m.wilaya] = [];
          wilayaBuckets[m.wilaya].push(p);
        }
      });
      const wilayaStats = Object.entries(wilayaBuckets)
        .map(([wilaya, prices]) => ({
          wilaya,
          count: prices.length,
          avgPrice: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length),
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 6);

      // Dynamic weight: grows as more listings are posted on the platform
      const matchingCount = activeItems.length;
      const platformWeightPercent = matchingCount === 0
        ? 0
        : Math.min(85, Math.max(15, Math.round((matchingCount / 25) * 85)));

      const subjectLabel = adDetails?.title
        ? `${adDetails.brand || ''} ${adDetails.model || ''} ${adDetails.year || ''} (${adDetails.title})`.trim()
        : [focusBrand, searchQuery].filter(Boolean).join(' ').trim() || 'سوق السيارات المستعملة في الجزائر (رينو، هيونداي، فولكسفاغن، داسيا، بيجو)';

      const systemInstruction = `أنت محلل اقتصادي جزائري دقيق ومتخصص في سوق السيارات بالجزائر (Market Auto DZ).
مهمتك تقديم تحليل سوقي دقيق ومفهوم جداً للشخص العادي (بالعربية الواضحة والدارجة الجزائرية المهذبة) يجمع بين:
- المعطيات الواقعية الحقيقية من المنصات والأسواق الجزائرية (Ouedkniss واد كنيس، Facebook Marketplace DZ، أسواق تيجلابين وعين أرنات سطيف)
- والمعطيات الفعلية المسجلة في منشورات هذه المنصة (وزن بيانات المنصة الحالية: ${platformWeightPercent}% بناءً على ${matchingCount} منشور نشط).

يجب أن يشمل التحليل:
1. السوق اليومي (dailyMarket): 6 فترات من اليوم (من الصباح حتى الليل) توضح حركة السعر والطلب خلال اليوم الواحد.
2. السوق الأسبوعي (weeklyMarket): 7 أيام الأسبوع (السبت إلى الجمعة، مع الإشارة لأسواق الجمعة والسبت مثل تيجلابين وعين أرنات سطيف) بمقارنة سعر العرض مقابل السعر العادل الفعلي ومستوى النشاط.
3. التطور الشهري وتوقعات الأشهر القادمة (monthlyForecast): 10 نقاط زمنية متصلة (4 أشهر ماضية + هذا الشهر + 5 أشهر قادمة) توضح:
   - actualPrice: السعر المسجل للأشهر الماضية والحالية (يُترك غير محدد للأشهر المستقبلية، ويُملأ في الشهر الحالي).
   - forecastPrice: السعر المتوقع (يبدأ من هذا الشهر لربط المنحنى ويمتد لـ 5 أشهر قادمة).
   - optimisticPrice: السعر في حالة نزول/فرصة شراء (للمستقبل والشهر الحالي).
   - pessimisticPrice: السعر في حالة ارتفاع/طلب قوي (للمستقبل والشهر الحالي).
   - trendColor: "green" (فرصة/انخفاض أو استقرار جيد) | "amber" (استقرار حذر) | "red" (ارتفاع متوقع).
   - simpleReason: سبب مبسط من جملة واحدة يفهمه المواطن العادي.
4. شرح مبسط جداً للمواطن العادي (simpleCitizenGuide) بدون مصطلحات معقدة، مع توضيح الأسعار بالدينار الجزائري والمليون سنتيم (1,500,000 دج = 150 مليون سنتيم).`;

      const targetDesc = adDetails?.title
        ? `معلومات الإعلان الحالي:
العنوان: ${adDetails.title}
الماركة والموديل: ${adDetails.brand || ''} ${adDetails.model || ''}
السعر المطلوب: ${adDetails.price ? adDetails.price + ' دج' : 'غير متوفر'}
الولاية: ${adDetails.wilaya || 'غير متوفر'}
سنة الصنع: ${adDetails.year || 'غير متوفر'}
المسافة: ${adDetails.mileage ? adDetails.mileage + ' كم' : 'غير متوفر'}
المحرك والطاقة: ${adDetails.engine || ''} ${adDetails.fuelType || ''}`
        : `الموضوع المطلوب تحليله في السوق الجزائري: ${subjectLabel}`;

      const statsSummary = numericPrices.length > 0
        ? `إحصائيات حقيقية من إعلانات المنصة (${numericPrices.length} منشور مطابق): المتوسط ${computedAvg} دج، الوسيط ${computedMedian} دج، الأدنى ${computedMin} دج، الأعلى ${computedMax} دج. إحصائيات الولايات من المنصة: ${JSON.stringify(wilayaStats)}`
        : `لا توجد إعلانات مطابقة كافية بعد في المنصة (0 منشور مطابق لهذا التحديد)، اعتمد على الأسعار الحقيقية في المنصات والأسواق الجزائرية الآن.`;

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          trendData: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                price: { type: Type.NUMBER },
              },
              required: ["name", "price"],
            },
          },
          dailyMarket: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                avgPrice: { type: Type.NUMBER },
                fairPrice: { type: Type.NUMBER },
                demandScore: { type: Type.NUMBER },
                note: { type: Type.STRING },
              },
              required: ["label", "avgPrice", "fairPrice", "demandScore", "note"],
            },
          },
          dailySummary: { type: Type.STRING },
          weeklyMarket: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                marketPrice: { type: Type.NUMBER },
                fairPrice: { type: Type.NUMBER },
                activityScore: { type: Type.NUMBER },
                note: { type: Type.STRING },
              },
              required: ["label", "marketPrice", "fairPrice", "activityScore", "note"],
            },
          },
          weeklySummary: { type: Type.STRING },
          monthlyForecast: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                actualPrice: { type: Type.NUMBER },
                forecastPrice: { type: Type.NUMBER },
                optimisticPrice: { type: Type.NUMBER },
                pessimisticPrice: { type: Type.NUMBER },
                isForecast: { type: Type.BOOLEAN },
                trendColor: { type: Type.STRING },
                simpleReason: { type: Type.STRING },
              },
              required: ["label", "isForecast", "trendColor", "simpleReason"],
            },
          },
          monthlySummary: { type: Type.STRING },
          simpleCitizenGuide: {
            type: Type.OBJECT,
            properties: {
              verdictTitle: { type: Type.STRING },
              simpleMeaning: { type: Type.STRING },
              buyerAdvice: { type: Type.STRING },
              sellerAdvice: { type: Type.STRING },
              expectedChangeText: { type: Type.STRING },
            },
            required: ["verdictTitle", "simpleMeaning", "buyerAdvice", "sellerAdvice", "expectedChangeText"],
          },
          marketStatus: { type: Type.STRING },
          fairPrice: { type: Type.NUMBER },
          fairPriceMin: { type: Type.NUMBER },
          fairPriceMax: { type: Type.NUMBER },
          nationalAvgPrice: { type: Type.NUMBER },
          fairPriceDefinition: { type: Type.STRING },
          supplyDemand: { type: Type.STRING },
          avgSellingTime: { type: Type.STRING },
          similarListings: { type: Type.NUMBER },
          regionalComparison: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                region: { type: Type.STRING },
                price: { type: Type.NUMBER },
                diffText: { type: Type.STRING },
              },
              required: ["region", "price", "diffText"],
            },
          },
          recommendation: { type: Type.STRING },
          bestTimeToBuy: { type: Type.STRING },
          explanation: { type: Type.STRING },
          priceFactors: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                factor: { type: Type.STRING },
                impact: { type: Type.STRING },
                value: { type: Type.STRING },
              },
              required: ["factor", "impact", "value"],
            },
          },
        },
        required: [
          "dailyMarket", "dailySummary", "weeklyMarket", "weeklySummary",
          "monthlyForecast", "monthlySummary", "simpleCitizenGuide",
          "marketStatus", "fairPrice", "fairPriceMin", "fairPriceMax",
          "nationalAvgPrice", "fairPriceDefinition", "supplyDemand",
          "avgSellingTime", "similarListings", "regionalComparison",
          "recommendation", "bestTimeToBuy", "explanation", "priceFactors"
        ],
      };

      const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
      const modelsToTry = ["gemini-4-hydrogen", "gemini-3.1-flash-lite"];

      // Step 1: Real Google Search grounding with 30-min cache + 429 cooldown circuit breaker
      const cacheKey = subjectLabel.toLowerCase();
      const cachedGrounding = groundingCache.get(cacheKey);
      let groundedBrief = cachedGrounding && cachedGrounding.expiresAt > Date.now() ? cachedGrounding.brief : '';
      let sources: { title: string; uri: string }[] = cachedGrounding && cachedGrounding.expiresAt > Date.now() ? cachedGrounding.sources : [];

      if (!groundedBrief && Date.now() > groundingCooldownUntil) {
        try {
          const groundAi = new GoogleGenAI({
            apiKey: shuffledKeys[0],
            httpOptions: {
              headers: {
                'User-Agent': 'aistudio-build',
              }
            }
          });
          const searchRes = await groundAi.models.generateContent({
            model: "gemini-3.1-flash-lite",
            contents: `ابحث في مواقع السيارات الجزائرية الحقيقية (Ouedkniss واد كنيس، Autobip، أسعار سوق السيارات في الجزائر 2025-2026) عن متوسط الأسعار الفعلية المعروضة حالياً لـ: ${subjectLabel}. أعطِ ملخصاً مختصراً بالأرقام بالدينار الجزائري والمليون سنتيم.`,
            config: {
              tools: [{ googleSearch: {} }],
            },
          });
          groundedBrief = (searchRes.text || '').trim();
          const chunks = searchRes.candidates?.[0]?.groundingMetadata?.groundingChunks;
          if (Array.isArray(chunks)) {
            const seenUris = new Set<string>();
            sources = chunks
              .map((c: any) => c?.web)
              .filter((w: any) => w?.uri && w?.title && !seenUris.has(w.uri) && seenUris.add(w.uri))
              .slice(0, 5)
              .map((w: any) => ({ title: String(w.title), uri: String(w.uri) }));
          }
          if (groundedBrief || sources.length > 0) {
            groundingCache.set(cacheKey, {
              brief: groundedBrief,
              sources,
              expiresAt: Date.now() + 30 * 60 * 1000,
            });
          }
        } catch (groundErr: any) {
          // Put Search Grounding on 5-minute cooldown if quota/rate limit is hit, and proceed seamlessly
          const errStr = String(groundErr?.message || groundErr?.status || '');
          if (errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED') || errStr.includes('Quota')) {
            groundingCooldownUntil = Date.now() + 5 * 60 * 1000;
          }
        }
      }

      let isRateLimited = false;
      for (let i = 0; i < shuffledKeys.length; i++) {
        for (const modelName of modelsToTry) {
          try {
            const ai = new GoogleGenAI({
              apiKey: shuffledKeys[i],
              httpOptions: {
                headers: {
                  'User-Agent': 'aistudio-build',
                }
              }
            });

            // Step 2: Combine real external grounded brief + real platform posts into structured JSON
            const textContent = `${targetDesc}
${statsSummary}
${groundedBrief ? `نتائج البحث الحقيقي من المنصات الجزائرية الآن:\n${groundedBrief}\n` : ''}
عينة من المنشورات الفعلية على المنصة:
${JSON.stringify(activeItems.slice(0, 15).map((m: any) => ({ title: m.title, brand: m.brand, model: m.model, year: m.year, price: m.price, wilaya: m.wilaya, mileage: m.mileage })))}`;

            const response = await ai.models.generateContent({
              model: modelName,
              contents: textContent,
              config: {
                systemInstruction,
                responseMimeType: "application/json",
                responseSchema,
                ...(modelName === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
              },
            });

            const responseText = (response.text || "").trim();
            if (!responseText) throw new Error("Empty response");
            const parsed = JSON.parse(responseText);

            return res.json({
              ...parsed,
              sources,
              platformTelemetry: {
                totalPlatformAds: Number(totalPlatformAds) || marketItems.length,
                matchingPlatformAds: matchingCount,
                platformAvgPrice: computedAvg,
                platformMinPrice: computedMin,
                platformMaxPrice: computedMax,
                platformWeightPercent,
                externalWeightPercent: 100 - platformWeightPercent,
              },
            });
          } catch (error: any) {
            lastError = error;
            if (error?.message?.includes('429') || error?.message?.includes('Quota exceeded') || error?.status === 'RESOURCE_EXHAUSTED') {
                isRateLimited = true;
            }
          }
        }
      }

      if (isRateLimited) {
        return res.status(429).json({ error: "عذراً، تم تجاوز الحد المسموح به للطلبات المجانية في الوقت الحالي." });
      }
      throw lastError || new Error("جميع مفاتيح API فشلت");

    } catch (error) {
      console.error("Final Error from Gemini in market-analysis:", error);
      res.status(500).json({ error: "حدث خطأ أثناء تحليل السوق." });
    }
  });

  // API Route for Smart AI Search & Filter Assistant
  app.post("/api/gemini/smart-search", async (req, res) => {
    try {
      const keys = getGeminiKeys();
      let lastError = null;
      const { userQuery, ads } = req.body;

      if (!userQuery || typeof userQuery !== 'string') {
        return res.status(400).json({ error: "يرجى كتابة طلب البحث أولاً." });
      }

      const compactAds = (Array.isArray(ads) ? ads : []).slice(0, 60).map((a: any) => ({
        id: a.id,
        title: a.title,
        brand: a.brand,
        model: a.model,
        year: a.year,
        price: a.price,
        mileage: a.mileage || 0,
        engine: a.engine || '',
        gearbox: a.gearbox || '',
        fuelType: a.fuelType || '',
        wilaya: a.wilaya || '',
        condition: a.condition || '',
        engineRating: a.engineRating || 10,
        bodyRating: a.bodyRating || 10,
        oilConsumption: a.oilConsumption || 'none',
        overheats: Boolean(a.overheats),
        repairsCount: Array.isArray(a.repairs) ? a.repairs.length : 0,
        status: a.status || 'active',
        isNegotiable: Boolean(a.isNegotiable),
      }));

      const systemInstruction = `أنت المساعد الذكي للبحث وفلترة السيارات في منصة Market Auto DZ الجزائرية.
مهمتك قراءة طلب المستخدم بالدارجة الجزائرية أو العربية أو الفرنسية وفهم ما يبحث عنه بدقة:
1. استخراج الفلاتر تلقائياً (extractedFilters):
   - انتبه للأسعار في الجزائر: "150 مليون" = 1500000 دج (1 مليون سنتيم = 10000 دج).
   - إذا ذكر المستخدم "قل من 180 مليون" -> maxPrice = 1800000.
   - إذا ذكر "بين 120 و 160 مليون" -> minPrice = 1200000، maxPrice = 1600000.
   - إذا ذكر ولاية (مثلاً سطيف، الجزائر، وهران، باتنة، قسنطينة...) -> ضعها في wilaya مطابقة للأسماء الرسمية العربية.
   - إذا ذكر محركاً (مثل 1.5 dCi -> "1.5" أو "DCI"، 1.6 HDi -> "1.6" أو "HDI") -> ضعه في engine، وإذا ذكر بنزين/ديزل/غاز/كهرباء -> ضعه في fuelType.
   - إذا ذكر المسافة المقطوعة (مثلاً "ماشية قل من 200 ألف") -> maxMileage = 200000.
   - إذا ذكر الماركة (Renault, Hyundai, Volkswagen, Peugeot, Dacia, Toyota, Kia...) -> ضعها بالإنجليزية في brand.
2. فحص قائمة الإعلانات الحقيقية المتوفرة (ads) واختيار أفضل الخيارات المتاحة وترتيبها من الأفضل للأقل (أقصى حد 4 خيارات) في bestMatches:
   - تجنب ترشيح الإعلانات المباعة (status === 'sold') كأولوية.
   - أعطِ كل إعلان درجة توافق (matchScore من 0 إلى 100)، وسبب واضح ومقنع بالدارجة الجزائرية (reason) يوضح لماذا هذا الإعلان هو أفضل خيار حسب السعر والمكان والمحرك والمسافة والحالة، مع نقاط القوة (pros) وأي تنبيهات (warnings مثل نقص الزيت أو السخونة أو الكيلومتراج).
   - يجب أن يكون adId مطابقاً تماماً لـ id موجود في القائمة المرسلة!
   - إذا لم يوجد تطابق 100%، اقترح أقرب البدائل الواقعية واشرح للمستخدم لماذا.
3. اكتب ملخصاً ودياً (assistantSummary) بالدارجة/العربية يوجّه المشتري نحو الخيار الأفضل.`;

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          extractedFilters: {
            type: Type.OBJECT,
            properties: {
              brand: { type: Type.STRING },
              wilaya: { type: Type.STRING },
              fuelType: { type: Type.STRING },
              engine: { type: Type.STRING },
              minPrice: { type: Type.NUMBER },
              maxPrice: { type: Type.NUMBER },
              maxMileage: { type: Type.NUMBER },
              minYear: { type: Type.NUMBER },
              maxYear: { type: Type.NUMBER },
              searchText: { type: Type.STRING },
            },
          },
          bestMatches: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                adId: { type: Type.STRING },
                matchScore: { type: Type.NUMBER },
                badgeLabel: { type: Type.STRING },
                reason: { type: Type.STRING },
                pros: { type: Type.ARRAY, items: { type: Type.STRING } },
                warnings: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ["adId", "matchScore", "badgeLabel", "reason", "pros", "warnings"],
            },
          },
          assistantSummary: { type: Type.STRING },
          suggestedRefinements: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ["extractedFilters", "bestMatches", "assistantSummary", "suggestedRefinements"],
      };

      const textContent = `طلب المستخدم:\n"${userQuery}"\n\nقائمة الإعلانات المتوفرة في المنصة (${compactAds.length} إعلان):\n${JSON.stringify(compactAds)}`;

      const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
      const modelsToTry = ["gemini-4-hydrogen", "gemini-3.1-flash-lite"];
      let isRateLimited = false;

      for (let i = 0; i < shuffledKeys.length; i++) {
        for (const modelName of modelsToTry) {
          try {
            const ai = new GoogleGenAI({
              apiKey: shuffledKeys[i],
              httpOptions: {
                headers: {
                  'User-Agent': 'aistudio-build',
                }
              }
            });

            const response = await ai.models.generateContent({
              model: modelName,
              contents: textContent,
              config: {
                systemInstruction,
                responseMimeType: "application/json",
                responseSchema,
                ...(modelName === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
              },
            });

            const text = (response.text || "").trim();
            if (!text) throw new Error("Empty response");
            return res.json(JSON.parse(text));
          } catch (error: any) {
            lastError = error;
            if (error?.message?.includes('429') || error?.message?.includes('Quota exceeded') || error?.status === 'RESOURCE_EXHAUSTED') {
              isRateLimited = true;
            }
          }
        }
      }

      if (isRateLimited) {
        return res.status(429).json({ error: "عذراً، تم تجاوز الحد المسموح به للطلبات المجانية في الوقت الحالي." });
      }
      throw lastError || new Error("جميع مفاتيح API فشلت");
    } catch (error) {
      console.error("Final Error from Gemini in smart-search:", error);
      res.status(500).json({ error: "حدث خطأ أثناء البحث الذكي." });
    }
  });

  // =========================================================================
  // AI Mechanic DZ: Real Wi-Fi ELM327 TCP Socket Bridge + Trilingual AI API
  // =========================================================================
  interface WifiObdSession {
    socket: net.Socket;
    host: string;
    port: number;
    buffer: string;
    lastActive: number;
    pendingResolve: ((value: string) => void) | null;
    pendingReject: ((err: Error) => void) | null;
    timeoutHandle: NodeJS.Timeout | null;
  }

  const wifiObdSessions = new Map<string, WifiObdSession>();

  const closeWifiSession = (sessionId: string) => {
    const sess = wifiObdSessions.get(sessionId);
    if (!sess) return;
    if (sess.timeoutHandle) clearTimeout(sess.timeoutHandle);
    try { sess.socket.destroy(); } catch {}
    wifiObdSessions.delete(sessionId);
  };

  setInterval(() => {
    const now = Date.now();
    for (const [id, sess] of wifiObdSessions.entries()) {
      if (now - sess.lastActive > 10 * 60 * 1000) {
        closeWifiSession(id);
      }
    }
  }, 60 * 1000).unref();

  app.post("/api/obd/wifi/connect", async (req, res) => {
    try {
      const host = String(req.body?.host || "192.168.0.10").trim();
      const port = Number(req.body?.port || 35000);

      if (!host || host === "169.254.169.254" || !/^[a-zA-Z0-9.\-:]+$/.test(host)) {
        return res.status(400).json({ error: "عنوان IP أو المضيف غير صالح." });
      }
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        return res.status(400).json({ error: "رقم المنفذ (Port) غير صالح." });
      }

      const isPrivateLan =
        host.startsWith("192.168.") ||
        host.startsWith("10.") ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(host);

      const sessionId = crypto.randomUUID();
      const socket = net.createConnection({ host, port });

      let settled = false;
      const connectTimer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { socket.destroy(); } catch {}
        res.status(504).json({
          error: isPrivateLan
            ? `العنوان ${host}:${port} شبكة Wi-Fi محلية داخل هاتفك، والخادم السحابي لا يرى شبكتك المحلية مباشرة. استخدم تبويب «ربط هاتف ثانٍ / جسر Wi-Fi (كود)» للاتصال الحقيقي فوراً.`
            : `تعذر الوصول إلى جهاز ELM327 Wi-Fi على ${host}:${port}.`
        });
      }, isPrivateLan ? 2200 : 4500);

      socket.on("connect", () => {
        if (settled) return;
        settled = true;
        clearTimeout(connectTimer);
        const sess: WifiObdSession = {
          socket,
          host,
          port,
          buffer: "",
          lastActive: Date.now(),
          pendingResolve: null,
          pendingReject: null,
          timeoutHandle: null,
        };
        socket.on("data", (chunk) => {
          sess.lastActive = Date.now();
          sess.buffer += chunk.toString("ascii");
          if (sess.buffer.includes(">") && sess.pendingResolve) {
            const out = sess.buffer.split(">")[0].trim();
            sess.buffer = "";
            if (sess.timeoutHandle) clearTimeout(sess.timeoutHandle);
            const resolve = sess.pendingResolve;
            sess.pendingResolve = null;
            sess.pendingReject = null;
            resolve(out);
          }
        });
        socket.on("close", () => {
          if (sess.pendingReject) sess.pendingReject(new Error("انقطع اتصال Wi-Fi ELM327."));
          wifiObdSessions.delete(sessionId);
        });
        socket.on("error", (err) => {
          if (sess.pendingReject) sess.pendingReject(err);
          closeWifiSession(sessionId);
        });
        wifiObdSessions.set(sessionId, sess);
        res.json({ sessionId, host, port, connected: true });
      });

      socket.on("error", (err: any) => {
        if (settled) return;
        settled = true;
        clearTimeout(connectTimer);
        res.status(502).json({
          error: isPrivateLan
            ? `فشل الوصول للعنوان المحلي ${host}:${port} من السحابة (${err?.code || "LAN"}). استخدم وضع «كود الربط بين جهازين / جسر Wi-Fi» المتاح في نفس الصفحة.`
            : `فشل الاتصال بـ ${host}:${port} (${err?.code || err?.message || "خطأ شبكة"}).`
        });
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "تعذر تهيئة اتصال Wi-Fi." });
    }
  });

  app.post("/api/obd/wifi/command", async (req, res) => {
    const sessionId = String(req.body?.sessionId || "");
    const command = String(req.body?.command || "").trim();
    const timeoutMs = Math.min(Math.max(Number(req.body?.timeoutMs || 4000), 500), 12000);

    const sess = wifiObdSessions.get(sessionId);
    if (!sess) {
      return res.status(404).json({ error: "جلسة Wi-Fi غير موجودة أو انتهت صلاحيتها." });
    }
    if (!command || command.length > 64) {
      return res.status(400).json({ error: "أمر OBD غير صالح." });
    }

    try {
      const reply = await new Promise<string>((resolve, reject) => {
        sess.buffer = "";
        sess.pendingResolve = resolve;
        sess.pendingReject = reject;
        sess.lastActive = Date.now();
        sess.timeoutHandle = setTimeout(() => {
          const partial = sess.buffer.trim();
          sess.pendingResolve = null;
          sess.pendingReject = null;
          sess.buffer = "";
          if (partial) {
            resolve(partial);
          } else {
            reject(new Error("انتهت مهلة انتظار استجابة وحدة التحكم ECU."));
          }
        }, timeoutMs);
        sess.socket.write(`${command}\r`, "ascii");
      });
      res.json({ raw: reply });
    } catch (err: any) {
      res.status(504).json({ error: err?.message || "فشل إرسال الأمر للجهاز." });
    }
  });

  app.post("/api/obd/wifi/disconnect", (req, res) => {
    const sessionId = String(req.body?.sessionId || "");
    closeWifiSession(sessionId);
    res.json({ disconnected: true });
  });

  // =========================================================================
  // AI Mechanic DZ: Real Cross-Device OBD2 Relay (Phone-to-Phone & Local Bridge)
  // =========================================================================
  interface RelayCommandItem {
    commandId: string;
    command: string;
    resolve: (raw: string) => void;
    reject: (err: Error) => void;
    timer: NodeJS.Timeout;
  }

  interface RelayRoom {
    code: string;
    token: string;
    label: string;
    createdAt: number;
    lastResponderSeen: number;
    queue: { commandId: string; command: string }[];
    inFlight: Map<string, RelayCommandItem>;
    pollWaiter: ((item: { commandId: string; command: string } | null) => void) | null;
    pollTimer: NodeJS.Timeout | null;
  }

  const relayRooms = new Map<string, RelayRoom>();

  const cleanupRelayRoom = (code: string) => {
    const room = relayRooms.get(code);
    if (!room) return;
    if (room.pollTimer) clearTimeout(room.pollTimer);
    if (room.pollWaiter) room.pollWaiter(null);
    for (const cmd of room.inFlight.values()) {
      clearTimeout(cmd.timer);
      cmd.reject(new Error("تم إغلاق جلسة الربط من الطرف الآخر."));
    }
    relayRooms.delete(code);
  };

  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of relayRooms.entries()) {
      if (now - room.lastResponderSeen > 10 * 60 * 1000) {
        cleanupRelayRoom(code);
      }
    }
  }, 60 * 1000).unref();

  app.post("/api/obd/relay/register", (req, res) => {
    const requestedCode = String(req.body?.code || "").replace(/\D/g, "").slice(0, 6);
    const label = String(req.body?.label || "هاتف / جسر ELM327").slice(0, 80);

    let code = requestedCode.length === 6 ? requestedCode : String(Math.floor(100000 + Math.random() * 900000));
    while (relayRooms.has(code) && !requestedCode) {
      code = String(Math.floor(100000 + Math.random() * 900000));
    }
    if (relayRooms.has(code)) {
      cleanupRelayRoom(code);
    }

    const token = crypto.randomUUID();
    const room: RelayRoom = {
      code,
      token,
      label,
      createdAt: Date.now(),
      lastResponderSeen: Date.now(),
      queue: [],
      inFlight: new Map(),
      pollWaiter: null,
      pollTimer: null,
    };
    relayRooms.set(code, room);
    res.json({ code, token, label });
  });

  app.get("/api/obd/relay/poll", (req, res) => {
    const code = String(req.query.code || "").trim();
    const token = String(req.query.token || "").trim();
    const room = relayRooms.get(code);

    if (!room || room.token !== token) {
      return res.status(404).json({ error: "رمز الربط غير موجود أو منتهي الصلاحية." });
    }

    room.lastResponderSeen = Date.now();

    if (room.queue.length > 0) {
      const next = room.queue.shift()!;
      return res.json(next);
    }

    if (room.pollWaiter) {
      if (room.pollTimer) clearTimeout(room.pollTimer);
      room.pollWaiter(null);
      room.pollWaiter = null;
    }

    let responded = false;
    room.pollWaiter = (item) => {
      if (responded) return;
      responded = true;
      if (room.pollTimer) clearTimeout(room.pollTimer);
      room.pollWaiter = null;
      room.lastResponderSeen = Date.now();
      res.json(item || { commandId: null, command: null });
    };

    room.pollTimer = setTimeout(() => {
      if (room.pollWaiter) room.pollWaiter(null);
    }, 12000);

    req.on("close", () => {
      if (!responded && room.pollTimer) clearTimeout(room.pollTimer);
      if (room.pollWaiter) room.pollWaiter = null;
    });
  });

  app.post("/api/obd/relay/respond", (req, res) => {
    const code = String(req.body?.code || "").trim();
    const token = String(req.body?.token || "").trim();
    const commandId = String(req.body?.commandId || "").trim();
    const raw = String(req.body?.raw ?? "");

    const room = relayRooms.get(code);
    if (!room || room.token !== token) {
      return res.status(404).json({ error: "رمز الربط غير صالح." });
    }
    room.lastResponderSeen = Date.now();

    const item = room.inFlight.get(commandId);
    if (item) {
      clearTimeout(item.timer);
      room.inFlight.delete(commandId);
      item.resolve(raw);
    }
    res.json({ ok: true });
  });

  app.post("/api/obd/relay/join", (req, res) => {
    const code = String(req.body?.code || "").trim();
    const room = relayRooms.get(code);
    if (!room) {
      return res.status(404).json({ error: "لم يتم العثور على جهاز بهذا الكود. افتح وضع المرسل على الهاتف الثاني أو شغّل الجسر أولاً." });
    }
    const ageMs = Date.now() - room.lastResponderSeen;
    if (ageMs > 30_000) {
      return res.status(410).json({ error: "الهاتف الثاني أو الجسر غير نشط حالياً. أعد تفعيله على الجهاز الآخر." });
    }
    res.json({ connected: true, code: room.code, label: room.label });
  });

  app.post("/api/obd/relay/command", async (req, res) => {
    const code = String(req.body?.code || "").trim();
    const command = String(req.body?.command || "").trim();
    const timeoutMs = Math.min(Math.max(Number(req.body?.timeoutMs || 5000), 800), 12000);

    const room = relayRooms.get(code);
    if (!room) {
      return res.status(404).json({ error: "انتهت جلسة الربط مع الجهاز الآخر." });
    }
    if (!command || command.length > 64) {
      return res.status(400).json({ error: "أمر OBD غير صالح." });
    }

    const commandId = crypto.randomUUID();
    try {
      const reply = await new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => {
          room.inFlight.delete(commandId);
          reject(new Error(`لم يرد الجهاز الآخر على الأمر ${command} في الوقت المحدد.`));
        }, timeoutMs);

        room.inFlight.set(commandId, { commandId, command, resolve, reject, timer });

        if (room.pollWaiter) {
          const w = room.pollWaiter;
          room.pollWaiter = null;
          w({ commandId, command });
        } else {
          room.queue.push({ commandId, command });
        }
      });
      res.json({ raw: reply });
    } catch (err: any) {
      res.status(504).json({ error: err?.message || "تعذر استلام الرد عبر الجسر." });
    }
  });

  app.post("/api/obd/relay/disconnect", (req, res) => {
    const code = String(req.body?.code || "").trim();
    cleanupRelayRoom(code);
    res.json({ disconnected: true });
  });

  // Trilingual AI Mechanic DZ Diagnostic Engine
  app.post("/api/gemini/mechanic-diagnose", async (req, res) => {
    try {
      const keys = getGeminiKeys();
      let lastError: any = null;
      const {
        vehicle,
        confirmedDtcs,
        pendingDtcs,
        permanentDtcs,
        freezeFrame,
        liveSnapshot,
        glossaryTerms,
        pricingMatches,
      } = req.body;

      const confirmedList = Array.isArray(confirmedDtcs) ? confirmedDtcs : [];
      const pendingList = Array.isArray(pendingDtcs) ? pendingDtcs : [];
      const permanentList = Array.isArray(permanentDtcs) ? permanentDtcs : [];

      if (confirmedList.length === 0 && pendingList.length === 0 && permanentList.length === 0) {
        return res.status(400).json({ error: "لا توجد أكواد أعطال لتحليلها. اقرأ الأكواد من السيارة أو أضف كوداً يدوياً أولاً." });
      }

      const systemInstruction = `أنت رئيس مهندسي تشخيص الأعطال والكهرباء الميكانيكية في منصة AI Mechanic DZ الجزائرية.
مهمتك تحليل أكواد الأعطال (المؤكدة vs المعلقة/الدائمة) وإطار التجميد Freeze Frame والبيانات الحية بدقة علمية صارمة:

قواعد إلزامية لا تقبل التنازل:
1. اللغات الثلاث لكل عطل:
   - darijaExplanation: شرح عملي بالدارجة الجزائرية الأصيلة بمصطلحات الميكانيكيين في الجزائر (مثل: كاتليزار، بابيو، ديبيمتر، لابوبين، سوند لامبدا، فان EGR، بومبو، تيرموسطا، فاب، إلخ).
   - arabicExplanation: شرح تقني واضح بالعربية الفصحى.
   - frenchExplanation: Explication technique précise en français automobile (capteurs, faisceau, calculateur ECU, valeurs de référence).
2. التمييز الصارم:
   - افصل بين الأكواد المؤكدة (Confirmed) والاحتمالات التشخيصية، ولا تدّعِ أن OBD-II يكشف الأعطال الميكانيكية البحتة غير الإلكترونية (مثل تآكل قرص الأمبرياج أو السيسبونسيو أو المكابح) إلا كاحتمال يحتاج فحصاً ميدانياً بالعين/اليد.
3. التسعير الواقعي في الجزائر (بالدينار الجزائري دج):
   - إذا وُجدت أسعار مطابقة في pricingMatches المرسلة، اعتمد عليها حرفياً مع ذكر أنها من قاعدة الأسعار.
   - إذا لم يوجد سعر مطابق في pricingMatches، لا تخترع سعراً وكأنه مؤكد: اذكر "السعر غير مسجل في قاعدة الأسعار المحلية لهذا الموديل حالياً" وقدم تقديراً تقريبياً غير ملزم في حقل partsCostText/laborCostText مع تنبيه صريح.
4. لكل عطل أعطِ:
   - severityLevel من 1 إلى 4 (1: بسيط، 2: متوسط، 3: مرتفع يتطلب فحصاً قريباً، 4: خطير قد يتلف المحرك أو يهدد السلامة).
   - driveSafety: "safe" | "caution" | "stop_immediately".
   - confidencePercent (رقم 0-100) مع توضيح أنها نسبة تقديرية غير قاطعة دون فحص ميداني.`;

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

      const promptPayload = `معلومات السيارة:
${JSON.stringify(vehicle || {})}

الأكواد المؤكدة (Confirmed DTCs - Mode 03):
${JSON.stringify(confirmedList)}

الأكواد المعلقة (Pending DTCs - Mode 07):
${JSON.stringify(pendingList)}

الأكواد الدائمة (Permanent DTCs - Mode 0A):
${JSON.stringify(permanentList)}

بيانات إطار التجميد الحقيقية (Freeze Frame - Mode 02):
${JSON.stringify(freezeFrame || null)}

آخر قراءات الحساسات الحية (Live Data غير المختلقة):
${JSON.stringify(liveSnapshot || null)}

قاموس المصطلحات الجزائرية المرجعي:
${JSON.stringify((Array.isArray(glossaryTerms) ? glossaryTerms : []).slice(0, 20))}

الأسعار المسجلة فعلياً في قاعدة الأسعار لهذه السيارة/الولاية:
${JSON.stringify((Array.isArray(pricingMatches) ? pricingMatches : []).slice(0, 15))}`;

      const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
      const modelsToTry = ["gemini-4-hydrogen", "gemini-3.1-flash-lite"];
      let isRateLimited = false;

      for (let i = 0; i < shuffledKeys.length; i++) {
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
            return res.json(JSON.parse(raw));
          } catch (error: any) {
            lastError = error;
            if (error?.message?.includes("429") || error?.message?.includes("Quota exceeded") || error?.status === "RESOURCE_EXHAUSTED") {
              isRateLimited = true;
            }
          }
        }
      }

      if (isRateLimited) {
        return res.status(429).json({ error: "عذراً، تم تجاوز الحد المسموح به للطلبات المجانية في الوقت الحالي." });
      }
      throw lastError || new Error("جميع مفاتيح API فشلت");
    } catch (error) {
      console.error("Final Error in mechanic-diagnose:", error);
      res.status(500).json({ error: "حدث خطأ أثناء تحليل الأعطال بالذكاء الاصطناعي." });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
