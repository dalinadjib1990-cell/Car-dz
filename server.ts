import fs from 'fs';
import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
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
      const modelsToTry = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.5-pro"];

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
                  temperature: 0.7,
                  tools: [{ googleSearch: {} }]
                },
              });
            } catch (searchErr) {
              // Fallback without search if grounding or search tool fails
              response = await ai.models.generateContent({
                model: modelName,
                contents: contentsPart,
                config: {
                  systemInstruction: systemInstruction,
                  temperature: 0.7,
                },
              });
            }

            const rawReplyText = response.text || response.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') || '';
            const replyText = cleanAIReply(rawReplyText);
            if (replyText) {
              return res.json({ reply: replyText });
            }
          } catch (error: any) {
            console.error(`Error with key index ${i} using model ${modelName}:`, error.message);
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

  // API Route for Deep Forensic Visual Inspection of Car & Engine Photos (with Bounding Boxes)
  app.post("/api/gemini/inspect-car-photos", async (req, res) => {
    try {
      const keys = getGeminiKeys();
      const { images = [], adContext = {} } = req.body || {};
      if (!Array.isArray(images) || images.length === 0) {
        return res.status(400).json({ error: "يرجى إرفاق صورة واحدة على الأقل لفحصها." });
      }

      const targetImages = images.slice(0, 8);
      const contentsParts: any[] = [];
      let validImageCount = 0;

      for (let idx = 0; idx < targetImages.length; idx++) {
        const item = targetImages[idx];
        let base64Data = "";
        let mimeType = "image/jpeg";

        if (typeof item === "string") {
          if (item.startsWith("data:")) {
            const match = item.match(/^data:([^;]+);base64,(.+)$/);
            if (match) {
              mimeType = match[1];
              base64Data = match[2];
            }
          } else if (item.startsWith("http")) {
            try {
              const imgRes = await fetch(item);
              if (imgRes.ok) {
                const arrBuf = await imgRes.arrayBuffer();
                base64Data = Buffer.from(arrBuf).toString("base64");
                mimeType = imgRes.headers.get("content-type") || "image/jpeg";
              }
            } catch (e) {
              console.warn(`Failed to fetch image ${idx}:`, e);
            }
          }
        } else if (item && typeof item === "object") {
          if (item.base64) {
            if (String(item.base64).startsWith("data:")) {
              const match = String(item.base64).match(/^data:([^;]+);base64,(.+)$/);
              if (match) {
                mimeType = match[1];
                base64Data = match[2];
              }
            } else {
              base64Data = String(item.base64);
              mimeType = item.mimeType || "image/jpeg";
            }
          } else if (item.url && String(item.url).startsWith("http")) {
            try {
              const imgRes = await fetch(item.url);
              if (imgRes.ok) {
                const arrBuf = await imgRes.arrayBuffer();
                base64Data = Buffer.from(arrBuf).toString("base64");
                mimeType = imgRes.headers.get("content-type") || "image/jpeg";
              }
            } catch (e) {
              console.warn(`Failed to fetch object image ${idx}:`, e);
            }
          }
        }

        if (base64Data) {
          contentsParts.push({
            text: `--- الصورة رقم ${idx} (imageIndex = ${idx}) ---`,
          });
          contentsParts.push({
            inlineData: {
              data: base64Data,
              mimeType,
            },
          });
          validImageCount++;
        }
      }

      if (validImageCount === 0) {
        return res.status(400).json({ error: "تعذر تحميل الصور المرفقة للفحص. تأكد من صلاحية الصور." });
      }

      const inspectionSchema = {
        type: Type.OBJECT,
        properties: {
          overallConditionScore: { type: Type.INTEGER },
          overallTrustLevel: { type: Type.STRING },
          executiveSummary: { type: Type.STRING },
          paintAndBodyAnalysis: { type: Type.STRING },
          findings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                imageIndex: { type: Type.INTEGER },
                box_2d: { type: Type.ARRAY, items: { type: Type.INTEGER } },
                category: { type: Type.STRING },
                severity: { type: Type.STRING },
                title: { type: Type.STRING },
                confidence: { type: Type.INTEGER },
                evidence: { type: Type.STRING },
                possibilities: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      scenario: { type: Type.STRING },
                      likelihood: { type: Type.INTEGER },
                    },
                    required: ["scenario", "likelihood"],
                  },
                },
                remanufacturedOrRepaintedLikelihood: { type: Type.INTEGER },
                inspectionTip: { type: Type.STRING },
              },
              required: [
                "id",
                "imageIndex",
                "box_2d",
                "category",
                "severity",
                "title",
                "confidence",
                "evidence",
                "possibilities",
                "remanufacturedOrRepaintedLikelihood",
                "inspectionTip",
              ],
            },
          },
          remanufacturedOrRepaintedZones: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                zoneName: { type: Type.STRING },
                status: { type: Type.STRING },
                confidence: { type: Type.INTEGER },
                evidence: { type: Type.STRING },
                probabilities: { type: Type.ARRAY, items: { type: Type.STRING } },
                imageIndex: { type: Type.INTEGER },
              },
              required: ["zoneName", "status", "confidence", "evidence", "probabilities"],
            },
          },
          engineInspection: {
            type: Type.OBJECT,
            properties: {
              engineDetected: { type: Type.BOOLEAN },
              overallStatus: { type: Type.STRING },
              summary: { type: Type.STRING },
              missingParts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    details: { type: Type.STRING },
                    severity: { type: Type.STRING },
                    imageIndex: { type: Type.INTEGER },
                  },
                  required: ["name", "details", "severity"],
                },
              },
              damagedOrFaultyParts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    details: { type: Type.STRING },
                    severity: { type: Type.STRING },
                    imageIndex: { type: Type.INTEGER },
                  },
                  required: ["name", "details", "severity"],
                },
              },
              replacedOrNonOriginalParts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    details: { type: Type.STRING },
                    likelihood: { type: Type.STRING },
                    imageIndex: { type: Type.INTEGER },
                  },
                  required: ["name", "details", "likelihood"],
                },
              },
              fluidAndLeakSigns: { type: Type.ARRAY, items: { type: Type.STRING } },
              estimatedEngineRepairDzd: { type: Type.INTEGER },
            },
            required: [
              "engineDetected",
              "overallStatus",
              "summary",
              "missingParts",
              "damagedOrFaultyParts",
              "replacedOrNonOriginalParts",
              "fluidAndLeakSigns",
              "estimatedEngineRepairDzd",
            ],
          },
          missingOrDamagedGeneralItems: { type: Type.ARRAY, items: { type: Type.STRING } },
          allPossibleScenariosSummary: { type: Type.ARRAY, items: { type: Type.STRING } },
          buyerFieldChecklist: { type: Type.ARRAY, items: { type: Type.STRING } },
          estimatedTotalCosmeticAndMechanicalFixDzd: { type: Type.INTEGER },
          imageNotes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                imageIndex: { type: Type.INTEGER },
                viewType: { type: Type.STRING },
                qualityNote: { type: Type.STRING },
              },
              required: ["imageIndex", "viewType", "qualityNote"],
            },
          },
        },
        required: [
          "overallConditionScore",
          "overallTrustLevel",
          "executiveSummary",
          "paintAndBodyAnalysis",
          "findings",
          "remanufacturedOrRepaintedZones",
          "engineInspection",
          "missingOrDamagedGeneralItems",
          "allPossibleScenariosSummary",
          "buyerFieldChecklist",
          "estimatedTotalCosmeticAndMechanicalFixDzd",
          "imageNotes",
        ],
      };

      const systemInstruction = `أنت "كبير خبراء الفحص الجنائي والميكانيكي للسيارات في الجزائر" (Market Auto DZ Forensic Visual Expert).
مهمتك تحليل جميع صور السيارة المرفقة بدقة مجهرية متناهية واستخراج كل التفاصيل القابلة للملاحظة بموضوعية، مع وضع كل احتمال ممكن:
1. ضع إطاراً دقيقاً box_2d بصيغة [ymin, xmin, ymax, xmax] (من 0 إلى 1000) لكل خدش، ضربة، منطقة مشكوك فيها أو مصبوغة/معاودة، عدم تناسق فواصل، صدأ، قطعة ناقصة، أو عطل/تعديل/تسريب في المحرك.
2. category المسموحة فقط: scratch | dent_impact | repainted_refinished | panel_gap_misalignment | rust_corrosion | engine_issue | missing_part | replaced_modified | wear_tear
3. severity المسموحة: critical | warning | info | good
4. اذكر لكل منطقة جميع الاحتمالات الممكنة مع النسبة المئوية (possibilities) واحتمال الصباغة/إعادة التصنيع (remanufacturedOrRepaintedLikelihood).
5. إذا توفرت صورة للمحرك (engineDetected = true)، افحص بدقة: الأشياء الناقصة (أغطية، مثبتات، كليبس)، الأشياء المعطلة/التالفة (تسريب زيت، ديريت مشقوقة، صدأ، أقطاب، أسلاك)، والأشياء المستبدلة أو غير الأصلية (سيليكون، رادياتور غير أصلي، كوليات، براغي مفكوكة).
6. إذا لم تتوفر صورة للمحرك فاجعل engineDetected = false واذكر ذلك بوضوح.
7. اكتب بالعربية الواضحة ومصطلحات السوق الجزائري الدقيقة (معاودة، فوال، ماستيك، كاس، جوان، ديريت) وقدّر التكاليف بالدينار الجزائري (دج).`;

      const contextText = `معلومات السيارة في الإعلان (إن توفرت):
العنوان: ${adContext?.title || "غير محدد"}
الماركة والموديل: ${adContext?.brand || ""} ${adContext?.model || ""}
السنة: ${adContext?.year || "غير محدد"}
الممشى المعلن: ${adContext?.mileage ? adContext.mileage + " كم" : "غير محدد"}
المحرك والوقود: ${adContext?.engine || ""} ${adContext?.fuelType || ""}
تصريح الطلاء: ${adContext?.paint || "غير مذكور"}
الوصف: ${adContext?.description || "لا يوجد"}
عدد الصور المرفقة: ${validImageCount} صورة (من 0 إلى ${validImageCount - 1}).`;

      contentsParts.unshift({ text: contextText });

      const clampBox = (box: any): [number, number, number, number] => {
        if (!Array.isArray(box) || box.length < 4) return [150, 150, 850, 850];
        const ymin = Math.max(0, Math.min(990, Number(box[0]) || 0));
        const xmin = Math.max(0, Math.min(990, Number(box[1]) || 0));
        const ymax = Math.max(ymin + 15, Math.min(1000, Number(box[2]) || ymin + 120));
        const xmax = Math.max(xmin + 15, Math.min(1000, Number(box[3]) || xmin + 120));
        return [Math.round(ymin), Math.round(xmin), Math.round(ymax), Math.round(xmax)];
      };

      const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
      const modelsToTry = ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"];
      let lastError: any = null;

      for (let i = 0; i < shuffledKeys.length; i++) {
        for (const modelName of modelsToTry) {
          try {
            const ai = new GoogleGenAI({
              apiKey: shuffledKeys[i],
              httpOptions: { headers: { "User-Agent": "aistudio-build" } },
            });

            const response = await ai.models.generateContent({
              model: modelName,
              contents: contentsParts,
              config: {
                systemInstruction,
                temperature: 0.2,
                responseMimeType: "application/json",
                responseSchema: inspectionSchema,
              },
            });

            let rawText = response.text || "";
            const jsonMatch = rawText.match(/\{[\s\S]*\}/);
            if (jsonMatch) rawText = jsonMatch[0];
            const parsed = JSON.parse(rawText);

            const normalizedFindings = (Array.isArray(parsed.findings) ? parsed.findings : [])
              .filter((f: any) => f && Number(f.imageIndex) >= 0 && Number(f.imageIndex) < validImageCount)
              .map((f: any, idx: number) => ({
                ...f,
                id: f.id || `finding_${idx + 1}`,
                imageIndex: Number(f.imageIndex) || 0,
                box_2d: clampBox(f.box_2d),
                confidence: Math.max(10, Math.min(100, Number(f.confidence) || 75)),
                remanufacturedOrRepaintedLikelihood: Math.max(
                  0,
                  Math.min(100, Number(f.remanufacturedOrRepaintedLikelihood) || 0)
                ),
                possibilities: Array.isArray(f.possibilities) ? f.possibilities : [],
              }));

            return res.json({
              ...parsed,
              findings: normalizedFindings,
              analyzedImagesCount: validImageCount,
            });
          } catch (err: any) {
            console.error(`Error in inspect-car-photos (key ${i}, model ${modelName}):`, err?.message);
            lastError = err;
          }
        }
      }

      throw lastError || new Error("جميع مفاتيح API فشلت");
    } catch (error: any) {
      console.error("Final Error in inspect-car-photos:", error);
      res.status(500).json({ error: error?.message || "حدث خطأ أثناء الفحص البصري للصور." });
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
      const modelsToTry = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.5-pro"];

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
                  temperature: 0.7,
                  tools: [{ googleSearch: {} }]
                },
              });
            } catch (searchErr) {
              response = await ai.models.generateContent({
                model: modelName,
                contents: textContent,
                config: {
                  systemInstruction: systemInstruction,
                  temperature: 0.7,
                },
              });
            }

            const rawReplyText = response.text || response.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') || '';
            const replyText = cleanAIReply(rawReplyText);
            if (replyText) {
              return res.json({ reply: replyText });
            }
          } catch (error: any) {
            console.error(`Error with key index ${i} using model ${modelName} in expert-chat:`, error.message);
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

  // API Route for Market Analysis
  app.post("/api/gemini/market-analysis", async (req, res) => {
    try {
      const keys = getGeminiKeys();
      let lastError = null;
      const { adDetails, marketData, platformStats } = req.body || {};

      const systemInstruction = `أنت كبير الخبراء الاقتصاديين المتخصصين في سوق السيارات بالجزائر (Market Auto DZ).
مهم جداً: اكتب كل التحليلات والتوقعات **بكلمات بسيطة وسهلة الفهم جداً حتى لعامة الناس والمواطن البسيط** بدون عبارات مالية معقدة، مع توضيح الأرقام بالدينار وملايين السنتيم.
تعتمد في تحليلك على:
- أخبار السوق المتداولة في وسائل التواصل الاجتماعي (مجموعات فيسبوك لبيع السيارات، مقاطع أسواق السيارات على تيك توك ويوتيوب، وآراء المشترين والسماسرة اليوم).
- المعطيات الحقيقية للمنشورات الموجودة في منصة Market Auto DZ (كلما كبرت المنصة نعتمد على أسعارها الحقيقية بشكل أكبر).
- الأسواق الأسبوعية الحية (تيجلابين السبت، عين أرنات سطيف الثلاثاء، شلغوم العيد الأربعاء، باتنة الخميس) ومستجدات الوكلاء والاستيراد والمصانع (فيات وهران، شيري، جيلي).

يجب أن ترد بصيغة JSON فقط وفقاً للهيكل التالي:
{
  "simpleSummary": "خلاصة السوق اليوم في 3 أسطر بكلمات بسيطة وواضحة يفهمها كل مواطن.",
  "trendData": [
    {"name": "قبل 6 أشهر", "price": 2150000},
    {"name": "قبل 3 أشهر", "price": 2080000},
    {"name": "الشهر الماضي", "price": 2030000},
    {"name": "هذا الشهر", "price": 2000000}
  ],
  "marketPinpoints": [
    {
      "title": "عنوان النقطة الدقيقة",
      "source": "سوشيال ميديا (فيسبوك وتيك توك)" | "الأسواق الأسبوعية" | "بيانات المنصة الحية" | "الوكلاء والمصانع",
      "signal": "positive" | "neutral" | "warning",
      "detail": "شرح واضح وبسيط يفهمه المواطن العادي حول سبب حركة الأسعار اليوم."
    }
  ],
  "dailyVolatilityData": [
    {"day": "السبت (تيجلابين)", "date": "سوق بومرداس", "priceIndex": 2020000, "fluctuation": "+0.8%", "marketActivity": "Peak", "notes": "حركة قوية وعروض كثيرة لسيارات المازوت النظيفة"},
    {"day": "الأحد", "date": "تداول رقمي", "priceIndex": 2015000, "fluctuation": "-0.2%", "marketActivity": "Medium", "notes": "استقرار في البيع المباشر بين المواطنين"},
    {"day": "الإثنين", "date": "عبر الولايات", "priceIndex": 2010000, "fluctuation": "-0.3%", "marketActivity": "Medium", "notes": "تفاوض هادئ على الأسعار في الإعلانات"},
    {"day": "الثلاثاء (سطيف)", "date": "عين أرنات", "priceIndex": 1985000, "fluctuation": "-1.2%", "marketActivity": "Peak", "notes": "الأسعار في سطيف فيها مرونة مليحة في المفاوضة"},
    {"day": "الأربعاء (ميلة)", "date": "شلغوم العيد", "priceIndex": 1990000, "fluctuation": "+0.3%", "marketActivity": "High", "notes": "طلب على السيارات الاقتصادية والنفعية"},
    {"day": "الخميس (باتنة)", "date": "الأوراس", "priceIndex": 1980000, "fluctuation": "-0.5%", "marketActivity": "High", "notes": "فرص مليحة للشراء المباشر"},
    {"day": "الجمعة", "date": "هدوء", "priceIndex": 1980000, "fluctuation": "0.0%", "marketActivity": "Low", "notes": "فترة راحة وتثبيت قبل أسواق السبت"}
  ],
  "forecasts": {
    "nextWeek": {
      "trend": "Stable",
      "expectedChangePercent": "-0.5% إلى -1.5%",
      "expectedPrice": 1980000,
      "summary": "كلام بسيط وواضح عن توقعات الأسبوع القادم.",
      "keyDrivers": ["حركة أسواق السبت والثلاثاء", "رغبة البائعين في البيع مع التفاوض"]
    },
    "nextMonth": {
      "trend": "Falling",
      "expectedChangePercent": "-2.0% إلى -4.0%",
      "expectedPrice": 1940000,
      "summary": "كلام بسيط وواضح عن توقعات الشهر القادم.",
      "keyDrivers": ["توزيع سيارات جديدة من الوكلاء", "هدوء الطلب على الأسعار الغالية"]
    },
    "upcomingMonths": {
      "timeframe": "خلال 3 إلى 6 أشهر القادمة",
      "trend": "Falling",
      "expectedChangePercent": "-5.0% إلى -8.0%",
      "expectedPrice": 1880000,
      "summary": "كلام بسيط عن المسار خلال الأشهر القادمة.",
      "keyDrivers": ["زيادة إنتاج مصنع وهران", "دخول خيارات جديدة للسوق"]
    }
  },
  "forecastTrajectoryData": [
    {"name": "قبل 3 أشهر", "price": 2080000, "type": "past"},
    {"name": "الشهر الماضي", "price": 2030000, "type": "past"},
    {"name": "اليوم", "price": 2000000, "type": "current"},
    {"name": "الأسبوع القادم", "price": 1980000, "type": "forecast", "minExpected": 1960000, "maxExpected": 2000000},
    {"name": "الشهر القادم", "price": 1940000, "type": "forecast", "minExpected": 1900000, "maxExpected": 1970000},
    {"name": "بعد 3 أشهر", "price": 1880000, "type": "forecast", "minExpected": 1830000, "maxExpected": 1920000},
    {"name": "بعد 6 أشهر", "price": 1820000, "type": "forecast", "minExpected": 1750000, "maxExpected": 1880000}
  ],
  "marketNewsRadar": {
    "importAndLaws": {"title": "أخبار الاستيراد والوكلاء", "status": "مستمر", "impact": "يخفف الضغط على المستعمل", "details": "شرح بسيط واضح"},
    "factoriesAndLocalAssembly": {"title": "المصانع المحلية", "status": "إنتاج متواصل", "impact": "يوفر سيارات جديدة بسعر مضبوط", "details": "شرح بسيط واضح"},
    "socialMediaSentiment": {"title": "ماذا يقول الناس في فيسبوك وتيك توك", "sentiment": "حذر وتفاوض", "buzzTopic": "موضوع الساعة عند الناس", "buyerAttitude": "كيف يتصرف الشاري اليوم"},
    "weeklyMarketsInsights": {"title": "ملخص الأسواق الأسبوعية", "highlights": "ملخص بسيط لتيجلابين وسطيف وباتنة"}
  },
  "marketStatus": "Rising" | "Stable" | "Falling",
  "fairPrice": 2000000,
  "fairPriceMin": 1850000,
  "fairPriceMax": 2150000,
  "nationalAvgPrice": 1980000,
  "fairPriceDefinition": "السعر العادل هو السعر المعقول الذي يناسب حالة السيارة الحقيقية بدون مبالغة.",
  "supplyDemand": "High" | "Medium" | "Low",
  "avgSellingTime": "12",
  "similarListings": 15,
  "regionalComparison": [
    {"region": "الجزائر العاصمة", "price": 2050000, "diffText": "+2.5% طلب ثابت"},
    {"region": "سطيف (سوق عين أرنات)", "price": 1940000, "diffText": "-3.0% مناسب للتفاوض"},
    {"region": "وهران", "price": 2000000, "diffText": "السعر المتوسط"},
    {"region": "قسنطينة", "price": 1970000, "diffText": "-1.5% حركة نشطة"},
    {"region": "باتنة", "price": 1930000, "diffText": "-3.5% أنسب للشراء"}
  ],
  "recommendation": "Negotiate" | "Buy Now" | "Wait" | "Avoid",
  "bestTimeToBuy": "نصيحة بسيطة وواضحة للشاري والبايع.",
  "explanation": "توضيح إجمالي بلغة سهلة يفهمها المواطن البسيط.",
  "citizenAdvice": {
    "verdict": "اشترِ الآن" | "تفاوض بقوة" | "انتظر ولا تتسرع" | "تجنب هذا السعر",
    "decisionTone": "buy" | "negotiate" | "wait" | "avoid",
    "headline": "جملة صريحة ومباشرة للمواطن البسيط هل يشتري الآن أم ينتظر",
    "simpleExplanation": "شرح واضح بلغة يومية يفهمها المواطن العادي يبين سبب نصيحة الشراء أو الانتظار.",
    "targetOfferDzd": 1880000,
    "actionTips": [
      "افحص المحرك والعلبة بالسكانير قبل الاتفاق",
      "تأكد من الوثائق والصباغة الأصلية ولا تدفع سعر سيارة نظيفة لسيارة معاودة",
      "فاوض بهدوء في حدود 10 إلى 15 مليون تحت السعر المطلوب"
    ]
  },
  "priceFactors": [
    {"factor": "سنة التصنيع والكيلومتراج", "impact": "المحدد الأساسي", "value": "السيارة الأقل مشياً سعرها أعلى"},
    {"factor": "نظافة الطلاء (بدون معاودة)", "impact": "فارق 5 إلى 20 مليون", "value": "الصباغة الأصلية مطلوبة جداً"}
  ]
}
جميع المبالغ بالدينار الجزائري (دج) كاملة (مثال: 200 مليون = 2000000 دج).`;

      let textContent = `إحصائيات المنصة الحية الحالية (${platformStats?.totalAds || 0} إعلان حقيقي):
${JSON.stringify(platformStats || {})}

` + (adDetails?.title ? `معلومات الإعلان المراد تحليله:
العنوان: ${adDetails.title || 'غير متوفر'}
السعر المطلوب: ${adDetails.price ? adDetails.price + ' دج' : 'غير متوفر'}
الولاية: ${adDetails.wilaya || 'غير متوفر'}
الماركة والموديل: ${adDetails.brand || 'غير متوفر'}
سنة الصنع: ${adDetails.year || 'غير متوفر'}
الكيلومتراج: ${adDetails.mileage ? adDetails.mileage + ' كم' : 'غير متوفر'}

بيانات السوق المتاحة على المنصة:
${JSON.stringify((marketData || []).slice(0, 20))}` : `طلب تحليل عام وشامل لسوق السيارات في الجزائر بناء على أخبار وسائل التواصل الاجتماعي وبيانات المنصة الحية:
${JSON.stringify((marketData || []).slice(0, 20))}`);

      const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
      const modelsToTry = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash-8b"];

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
                contents: textContent,
                config: {
                  systemInstruction: systemInstruction,
                  temperature: 0.4,
                  tools: [{ googleSearch: {} }]
                },
              });
            } catch (searchErr) {
              response = await ai.models.generateContent({
                model: modelName,
                contents: textContent,
                config: {
                  systemInstruction: systemInstruction,
                  temperature: 0.4,
                },
              });
            }

            let responseText = response.text || response.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') || '';
            if (!responseText) {
              const fallbackRes = await ai.models.generateContent({
                model: modelName,
                contents: textContent,
                config: {
                  systemInstruction: systemInstruction,
                  temperature: 0.4,
                },
              });
              responseText = fallbackRes.text || fallbackRes.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') || '';
            }

            if (!responseText) throw new Error("Empty response");
            const jsonMatch = responseText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
              responseText = jsonMatch[0];
            } else {
              responseText = responseText.replace(/\`\`\`(json)?/g, '').trim();
            }
            
            if (!responseText) throw new Error("Empty response");
            
            try {
              const parsed = JSON.parse(responseText);
              return res.json(parsed);
            } catch (e) {
              throw new Error("Invalid JSON: " + responseText.substring(0, 100));
            }

          } catch (error: any) {
            console.error(`Error with key index ${i} using model ${modelName} in market-analysis:`, error.message);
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

  // API Route for Smart AI Search & Filtering
  app.post("/api/gemini/smart-search", async (req, res) => {
    try {
      const keys = getGeminiKeys();
      const { query = "", adsSummary = [] } = req.body || {};
      if (!query || typeof query !== "string" || !query.trim()) {
        return res.status(400).json({ error: "يرجى كتابة ما تبحث عنه." });
      }

      const systemInstruction = `أنت المساعد الذكي للبحث والفلترة الدقيقة في سوق السيارات الجزائري (Market Auto DZ).
مهمتك:
1) تحليل طلب المستخدم (بالعربية أو الدارجة الجزائرية أو الفرنسية) بدقة واستخراج فلاتر البحث:
   - brand (الماركة بالإنجليزية مثل Renault, Volkswagen, Hyundai, Peugeot, Dacia, Toyota, Kia, Seat, Fiat, Chery, Geely, Skoda, Citroen)
   - model (الموديل مثل Clio 4, Symbol, Golf 7, Accent, Stepway, 208, Picanto)
   - wilaya (الولاية بالعربية مثل الجزائر، سطيف، وهران، باتنة، قسنطينة...)
   - originCountry (بلد التصنيع من القائمة: فرنسا، ألمانيا، كوريا الجنوبية، اليابان، الصين، إيطاليا، رومانيا، إسبانيا، التشيك، أمريكا، أخرى)
   - fuelType (واحد من: بنزين، ديزل، غاز، كهرباء)
   - engine (مثل 1.2، 1.4، 1.5، 1.6، 1.9، 2.0، HDI، DCI، TDI)
   - gearbox (واحد من: يدوي (Manuelle)، أوتوماتيكي (Automatique))
   - minYear / maxYear (أرقام مثل 2015)
   - minPrice / maxPrice (بالدينار الجزائري! تذكر: 1 مليون سنتيم = 10,000 دج)
   - minMileage / maxMileage (بالكيلومتر)
   - keywords (كلمات مفتاحية إضافية أو اتركها فارغة)
2) اختيار أفضل خيار (bestAdId) من الإعلانات المتوفرة adsSummary مع شرح سبب الاختيار بكلمات بسيطة ومفهومة لعامة الناس في bestMatchReason.

أجب بصيغة JSON فقط:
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

      const prompt = `طلب المستخدم:\n"${query.trim()}"\n\nالإعلانات المتوفرة (${Array.isArray(adsSummary) ? adsSummary.length : 0}):\n${JSON.stringify(Array.isArray(adsSummary) ? adsSummary.slice(0, 45) : [])}`;
      const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
      const modelsToTry = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash-8b"];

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
                temperature: 0.2,
                responseMimeType: "application/json",
              },
            });
            let responseText = response.text || "";
            const jsonMatch = responseText.match(/\{[\s\S]*\}/);
            if (jsonMatch) responseText = jsonMatch[0];
            return res.json(JSON.parse(responseText));
          } catch (err: any) {
            console.error(`smart-search error key ${i} model ${modelName}:`, err?.message);
          }
        }
      }

      return res.status(429).json({ error: "تم تفعيل الفلترة الذكية المحلية بسبب ضغط الطلبات." });
    } catch (error: any) {
      console.error("Final Error in smart-search:", error);
      return res.status(500).json({ error: "حدث خطأ أثناء البحث الذكي." });
    }
  });

  // API Route for Spare Parts AI Smart Search (Strict Grounded Retrieval)
  app.post("/api/gemini/parts-smart-search", async (req, res) => {
    try {
      const keys = getGeminiKeys();
      const { query = "", partsSummary = [] } = req.body || {};
      if (!query || typeof query !== "string" || !query.trim()) {
        return res.status(400).json({ error: "يرجى كتابة القطعة التي تبحث عنها." });
      }

      const systemInstruction = `أنت المساعد الذكي المتخصص في سوق قطع غيار السيارات بالجزائر (MARKET AUTO DZ).
مهمتك الصارمة:
1) تحليل طلب المستخدم (بالعربية أو الدارجة الجزائرية أو الفرنسية) وتحويله إلى فلاتر بحث دقيقة:
   - categoryId (واحد من: engines, gearbox_clutch, brakes, suspension_steering, electrical_sensors, cooling_ac, body_doors_glass, lighting, wheels_tires, filters_oils_belts, interior_accessories, small_misc، أو فارغ)
   - partKeywords (اسم القطعة المستخلص مثل محرك، موتور، بواط فيتاس، توربو، بلاكات، رادياتور، فار، كابتور...)
   - brand (الماركة بالإنجليزية مثل Renault, Peugeot, Volkswagen, Hyundai, Dacia, Toyota, Kia, Seat, Fiat, Citroen, Skoda, Chery, Geely)
   - model (الموديل مثل Clio 4, Symbol, Golf 7, 208, Accent, Stepway...)
   - year (رقم السنة أو null)
   - engineType (مثل 1.5 dCi, 1.6 HDi, 2.0 TDI, 1.2 Essence)
   - oemNumber (رقم القطعة OEM إن ذكر)
   - condition (واحد من: جديد أصلي، جديد بديل، مستعمل، مجدد أو فارغ)
   - originType (واحد من: أصلي، بديل أو فارغ)
   - maxPrice (بالدينار الجزائري! تذكر: 18 مليون سنتيم = 1800000 دج)
   - minPrice (بالدينار الجزائري أو null)
   - wilaya (الولاية بالعربية مثل سوق أهراس، سطيف، الجزائر، وهران، قسنطينة...)
   - nearWilaya (إذا قال المستخدم قريب من ولاية معينة ضعها هنا)
2) البحث فقط في قائمة الإعلانات الحقيقية المرسلة لك (partsSummary).
   - يمنع منعاً باتاً اختراع أي إعلان أو سعر أو رقم هاتف أو معلومة غير موجودة في partsSummary!
   - رتب معرفات الإعلانات المطابقة في rankedIds حسب مدى المطابقة والسعر والموقع والجودة.

أجب بصيغة JSON فقط:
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
  "matchSummary": "ملخص واضح للفلاتر المستخرجة",
  "explainReason": "شرح مختصر مبني فقط على الإعلانات الحقيقية الموجودة"
}`;

      const safeSummary = Array.isArray(partsSummary) ? partsSummary.slice(0, 60) : [];
      const prompt = `طلب المستخدم:\n"${query.trim()}"\n\nالإعلانات الحقيقية المتوفرة (${safeSummary.length}):\n${JSON.stringify(safeSummary)}`;
      const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
      const modelsToTry = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash-8b"];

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
            const validIds = new Set(safeSummary.map((p: any) => p.id));
            parsed.rankedIds = Array.isArray(parsed.rankedIds)
              ? parsed.rankedIds.filter((id: string) => validIds.has(id))
              : [];
            return res.json(parsed);
          } catch (err: any) {
            console.error(`parts-smart-search error key ${i} model ${modelName}:`, err?.message);
          }
        }
      }

      return res.status(429).json({ error: "تم تفعيل البحث الذكي المحلي." });
    } catch (error: any) {
      console.error("Final Error in parts-smart-search:", error);
      return res.status(500).json({ error: "حدث خطأ أثناء البحث الذكي عن قطع الغيار." });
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
