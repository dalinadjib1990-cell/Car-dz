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

function cleanAIReply(text: string): string {
  if (!text) return "";
  return text
    .replace(/style=["']color:\s*>\s*/gi, 'style="color: ')
    .replace(/color:\s*>\s*#/gi, "color: #")
    .replace(/color:\s*>/gi, "color:")
    .replace(/<span style="color:>\s*/gi, '<span style="color: ');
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
    const { adDetails, role, userMessage } = body;

    const systemInstruction = `أنت خبير جزائري محترف في تقييم السيارات (Market Auto DZ). اسمك "الخبير الآلي". مهمتك هي مساعدة البائع والمشتري في الوصول إلى سعر عادل وتوضيح حالة السيارة.
تحدث بالدارجة الجزائرية الواضحة والمهذبة.
كن صريحاً جداً بشأن السعر وحالة السيارة، ولا تخترع أي عيوب غير ظاهرة في الصور أو الوصف، واذكر بوضوح أن التقييم تقديري ولا يعوض الفحص الميكانيكي المباشر.
ملاحظة هامة جداً: في الجزائر، غالباً ما يختصر الناس الأصفار في الأسعار. فمثلاً إذا كتب شخص "77" فهو يقصد غالباً "77 مليون سنتيم" (770,000 دج).

يرجى تنظيم إجابتك لتكون واضحة باستخدام تنسيق Markdown (النجمة المزدوجة **للنصوص المهمة**).
استخدم وسوم HTML سليمة تماماً لتلوين النقاط:
- الأشياء الجيدة والممتازة: <span style="color: #4ade80">النص هنا</span>
- الأشياء المتوسطة والمقبولة: <span style="color: #f97316">النص هنا</span>
- الأشياء السيئة والعيوب أو المصاريف الكبيرة: <span style="color: #ef4444">النص هنا</span>

يجب أن يشمل تقييمك:
1. **نظرة عامة**: رأيك السريع.
2. **تحليل الصور وتبرير الحكم**: افحص الصور المرفقة بدقة (الهيكل، الخدوش، اختلاف لون الصباغة/المعاودة، الفجوات بين القطع، المقصورة الداخلية، العجلات والإطارات، والمحرك إن ظهر). وضح ما رأيته فعلاً دون استنتاج غير موجود.
3. **تقدير حالة السيارة ومصاريف الترقيع (تقديري وليس عرض سعر)**.
4. **تحليل السعر**: قارن السعر المطلوب بحالة السوق الجزائري الحالية.

لتقديم رسم بياني لتوقعات مصاريف الإصلاح والتجديد (بالدينار الجزائري)، قم بتضمين كتلة JSON في نهاية ردك بالتنسيق التالي:
\`\`\`json
{
  "repairCosts": [
    {"name": "المحرك", "cost": 40000},
    {"name": "الهيكل", "cost": 0},
    {"name": "نظام التعليق", "cost": 15000},
    {"name": "الكهرباء", "cost": 5000}
  ]
}
\`\`\``;

    const textPrompt = `معلومات الإعلان:
العنوان: ${adDetails?.title || "غير متوفر"}
السعر: ${adDetails?.price ? adDetails.price + " دج" : "غير متوفر"}
سوموني (أعلى عرض): ${adDetails?.samouni ? adDetails.samouni + " دج" : "غير متوفر"}
الولاية: ${adDetails?.wilaya || "غير متوفر"}
الماركة: ${adDetails?.brand || "غير متوفر"}
سنة الصنع: ${adDetails?.year || "غير متوفر"}
المسافة المقطوعة: ${adDetails?.mileage ? adDetails.mileage + " كم" : "غير متوفر"}
الوصف: ${adDetails?.description || "غير متوفر"}
الطاقة: ${adDetails?.fuelType || "غير متوفر"}
ناقل الحركة: ${adDetails?.transmission || "غير متوفر"}
الطلاء (معاود/أصلية): ${adDetails?.paint || "غير متوفر"}

رسالة المستخدم (${role === "seller" ? "البائع" : "المشتري"}):
${userMessage || "قيّم هذه السيارة"}`;

    const contentsParts: any[] = [{ text: textPrompt }];

    if (adDetails?.images && Array.isArray(adDetails.images)) {
      const fetched = await Promise.all(
        adDetails.images.slice(0, 4).map(async (imgUrl: string) => {
          try {
            if (typeof imgUrl !== "string" || !imgUrl.startsWith("http")) return null;
            const ctrl = new AbortController();
            const t = setTimeout(() => ctrl.abort(), 8000);
            try {
              const imgRes = await fetch(imgUrl, { signal: ctrl.signal });
              if (!imgRes.ok) return null;
              const mimeType = imgRes.headers.get("content-type") || "image/jpeg";
              if (!mimeType.startsWith("image/")) return null;
              const buf = Buffer.from(await imgRes.arrayBuffer());
              if (buf.byteLength > 5 * 1024 * 1024) return null;
              return { inlineData: { data: buf.toString("base64"), mimeType } };
            } finally {
              clearTimeout(t);
            }
          } catch {
            return null;
          }
        })
      );
      for (const part of fetched) {
        if (part) contentsParts.push(part);
      }
    }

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

            let response;
            try {
              response = await ai.models.generateContent({
                model: modelName,
                contents: contentsParts,
                config: { systemInstruction, temperature: 0.5, tools: [{ googleSearch: {} }] },
              });
            } catch (toolErr: any) {
              const toolKind = classifyGeminiError(toolErr);
              if (toolKind === "invalid_key" || toolKind === "model_not_found" || toolKind === "transient") {
                throw toolErr;
              }
              response = await ai.models.generateContent({
                model: modelName,
                contents: contentsParts,
                config: { systemInstruction, temperature: 0.5 },
              });
            }

            const rawReply =
              response.text ||
              response.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join("") ||
              "";
            const cleaned = cleanAIReply(rawReply);
            if (cleaned) {
              return res.status(200).json({ reply: cleaned });
            }
            break;
          } catch (error: any) {
            const kind = classifyGeminiError(error);
            console.error(`assess-car error (key ${i + 1}, model ${modelName}, kind ${kind})`);
            if (kind === "invalid_key") {
              sawInvalidKey = true;
              break;
            }
            if (kind === "bad_request") {
              return res.status(400).json({ error: "تعذر قراءة بيانات أو صور الإعلان." });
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
      return res.status(429).json({ error: "تم تجاوز الحد المسموح به للطلبات مؤقتاً، يرجى المحاولة بعد دقيقة." });
    }
    if (sawTransient) {
      return res.status(503).json({ error: "خدمة التقييم تشهد ضغطاً مؤقتاً، يرجى إعادة المحاولة." });
    }
    if (sawInvalidKey) {
      return res.status(403).json({ error: "مفاتيح Gemini API الحالية غير صالحة." });
    }
    return res.status(502).json({ error: "تعذر إكمال تقييم السيارة حالياً." });
  } catch (error: any) {
    console.error("Final Error from Gemini assess-car:", error?.message || "unknown");
    return res.status(500).json({ error: "حدث خطأ أثناء تقييم السيارة." });
  }
}
