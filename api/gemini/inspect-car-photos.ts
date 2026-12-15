import { GoogleGenAI, Type } from "@google/genai";

export const maxDuration = 60;

const INSPECTION_SCHEMA = {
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
          box_2d: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
          },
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
          probabilities: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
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
        fluidAndLeakSigns: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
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
    missingOrDamagedGeneralItems: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    allPossibleScenariosSummary: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    buyerFieldChecklist: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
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

function getKeys(): string[] {
  let keys: string[] = [];
  const keysString =
    process.env.GEMINI_API_KEYS ||
    process.env.GEMINI_API_KEY ||
    process.env.VITE_GEMINI_API_KEYS ||
    process.env.VITE_GEMINI_API_KEY ||
    "";
  if (keysString) {
    keys = keys.concat(
      keysString
        .split(",")
        .map((k) => k.trim())
        .filter((k) => k.length > 0)
    );
  }
  for (const [key, value] of Object.entries(process.env)) {
    if (key.startsWith("GEMINI_API_KEY_") && typeof value === "string") {
      keys.push(value.trim());
    }
  }
  return [...new Set(keys)].filter((k) => k.length > 0);
}

function clampBox(box: any): [number, number, number, number] {
  if (!Array.isArray(box) || box.length < 4) return [150, 150, 850, 850];
  let ymin = Math.max(0, Math.min(990, Number(box[0]) || 0));
  let xmin = Math.max(0, Math.min(990, Number(box[1]) || 0));
  let ymax = Math.max(ymin + 15, Math.min(1000, Number(box[2]) || ymin + 120));
  let xmax = Math.max(xmin + 15, Math.min(1000, Number(box[3]) || xmin + 120));
  return [Math.round(ymin), Math.round(xmin), Math.round(ymax), Math.round(xmax)];
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const keys = getKeys();
    if (keys.length === 0) {
      return res.status(500).json({
        error: "لم يتم العثور على مفاتيح API للخبير البصري.",
      });
    }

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

    const systemInstruction = `أنت "كبير خبراء الفحص الجنائي والميكانيكي للسيارات في الجزائر" (Market Auto DZ Forensic Visual Expert).
مهمتك تحليل جميع صور السيارة المرفقة بدقة مجهرية متناهية واستخراج كل التفاصيل الحقيقية القابلة للملاحظة دون تخمين عشوائي، مع وضع كل احتمال ممكن بصدق وشفافية:

1. **التحديد الإحداثي الدقيق بالإطارات (Bounding Boxes - box_2d)**:
   - لكل خدش (scratch)، احتكاك (scrape)، ضربة أو طعجة (dent_impact)، اختلاف لون أو صباغة أو معاودة أو قشرة برتقال أو معجون (repainted_refinished)، عدم تناسق الفواصل بين الأبواب/الكابو/البارشوك أو آثار فك براغي أو قطعة مبدلة (panel_gap_misalignment)، صدأ/رطوبة (rust_corrosion)، تآكل إطارات/مصابيح/صالون (wear_tear)، قطعة ناقصة (missing_part)، خلل محرك/تسريب (engine_issue)، أو قطعة مستبدلة/معاد تصنيعها (replaced_modified):
   - حدد imageIndex بدقة (0 للصورة الأولى، 1 للثانية...) وbox_2d بصيغة [ymin, xmin, ymax, xmax] على مقياس من 0 إلى 1000 بحيث يحيط الإطار بدقة بالمنطقة المشكوك فيها أو الخدش أو القطعة داخل تلك الصورة تحديداً.
   - category المسموحة فقط هي:
     scratch | dent_impact | repainted_refinished | panel_gap_misalignment | rust_corrosion | engine_issue | missing_part | replaced_modified | wear_tear
   - severity المسموحة: critical | warning | info | good

2. **كشف الصباغة وإعادة التصنيع والاحتمالات الممكنة**:
   - راقب انعكاس الضوء والظلال على الهيكل (تموجات الماستيك/المعجون، خشونة قشرة البرتقال، فرق الدرجة اللونية بين البارشوك والرفرف والأبواب، الفواصل غير المتساوية، بقع الرش على البلاستيك أو الجوانات).
   - لكل منطقة مشكوك فيها، اذكر **جميع الاحتمالات الممكنة مع نسبة مئوية لكل احتمال** (مثلاً: احتمال صباغة تجميلية 60%، احتمال تبديل الرفرف بعد صدمة 25%، احتمال انعكاس إضاءة فقط 15%)، وقدّر remanufacturedOrRepaintedLikelihood (0..100).

3. **فحص المحرك إن وُجدت صورة للمحرك (Engine Bay Forensics)**:
   - حدد engineDetected: true إذا أظهرت أي صورة حجرة المحرك، وإلا false مع توضيح أن صور الإعلان لم تشمل المحرك واقتراح رفع صورة للمحرك.
   - عند وجود صورة للمحرك، افحص بدقة بالغة:
     * **الأشياء الناقصة (missingParts)**: غطاء المحرك البلاستيكي، غطاء البطارية، مثبت البطارية، غطاء علبة الفيوزات، أنبوب هواء ناقص، أغطية السوائل أو الفلتر، كليبس أو براغي ناقصة...
     * **الأشياء المعطلة أو المتضررة (damagedOrFaultyParts)**: خراطيم/ديريت مشقوقة، تسريب زيت أو ماء تبريد، تآكل أقطاب البطارية، صدأ، أسلاك مكشوفة أو متآكلة، تآكل السيور، تشققات...
     * **الأشياء المستبدلة أو غير الأصلية / المعاد تصنيعها (replacedOrNonOriginalParts)**: رادياتور غير أصلي، سيليكون أحمر/أسود بدل الجوان، كوليات حديدية عادية أو خيوط بلاستيكية (Colliers Rilsan)، براغي مختلفة على الرفرف أو الدوم، علبة هواء معدلة، محرك مبدل/كاس...
     * إذا كان المحرك يبدو سليماً ونظيفاً ولا توجد نواقص ظاهرة، صرّح بذلك بوضوح في summary.

4. **الأشياء الناقصة أو المكسورة خارج المحرك (missingOrDamagedGeneralItems)**:
   - أغطية سحب أمامي/خلفي (Cache remorquage)، أغطية الجانت/العجلات، حساس ركن مكسور، رشاش ماء، شعار ناقص، بلاستيك مفقود، ماسحة زجاج متضررة، مصباح مكسور أو باهت.

5. **الأسلوب واللغة**:
   - اكتب بالعربية الواضحة المفهومة لكل الجزائريين مع مصطلحات السوق الجزائري الدقيقة (معاودة، فوال، ماستيك، كاس، جوان، ديريت، بارشوك، دوم، كابو) مع الحفاظ على الاحترافية والموضوعية التامة وتقدير التكاليف بالدينار الجزائري (دج).`;

    const contextText = `معلومات السيارة في الإعلان (إن توفرت):
العنوان: ${adContext?.title || "غير محدد"}
الماركة والموديل: ${adContext?.brand || ""} ${adContext?.model || ""}
السنة: ${adContext?.year || "غير محدد"}
الممشى المعلن: ${adContext?.mileage ? adContext.mileage + " كم" : "غير محدد"}
نوع المحرك والوقود: ${adContext?.engine || ""} ${adContext?.fuelType || ""}
تصريح البائع حول الطلاء: ${adContext?.paint || "غير مذكور"}
الوصف: ${adContext?.description || "لا يوجد وصف إضافي"}
عدد الصور المرفقة للفحص: ${validImageCount} صورة (مرقمة من 0 إلى ${validImageCount - 1}).

حلّل كل صورة بدقة وضع إطارات box_2d لكل خدش أو منطقة مشكوك فيها أو عطل أو قطعة ناقصة/مستبدلة، وأرجع النتيجة بصيغة JSON مطابقة تماماً للمخطط.`;

    contentsParts.unshift({ text: contextText });

    const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
    const maxTries = Math.min(shuffledKeys.length, 3);
    const modelsToTry = ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"];
    let lastError: any = null;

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
            contents: contentsParts,
            config: {
              systemInstruction,
              temperature: 0.2,
              responseMimeType: "application/json",
              responseSchema: INSPECTION_SCHEMA,
            },
          });

          let rawText = response.text || "";
          const jsonMatch = rawText.match(/\{[\s\S]*\}/);
          if (jsonMatch) rawText = jsonMatch[0];
          const parsed = JSON.parse(rawText);

          // Normalize findings and clamp box_2d safely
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

          return res.status(200).json({
            ...parsed,
            findings: normalizedFindings,
            analyzedImagesCount: validImageCount,
          });
        } catch (err: any) {
          console.error(`inspect-car-photos error (key ${i}, model ${modelName}):`, err?.message);
          lastError = err;
        }
      }
    }

    return res.status(500).json({
      error: `تعذر إكمال الفحص البصري للصور حالياً: ${lastError?.message || "خطأ غير متوقع"}`,
    });
  } catch (error: any) {
    console.error("Final error in inspect-car-photos:", error);
    return res.status(500).json({
      error: `حدث خطأ أثناء تحليل الصور: ${error?.message || "خطأ داخلي"}`,
    });
  }
}
