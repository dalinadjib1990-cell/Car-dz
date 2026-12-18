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

function classifyGeminiError(err: any): {
  kind: "invalid_key" | "bad_request" | "model_not_found" | "quota" | "transient" | "unknown";
  statusCode: number;
} {
  const msg = String(err?.message || "");
  if (
    msg.includes("API_KEY_INVALID") ||
    msg.includes("API key not valid") ||
    msg.includes("UNAUTHENTICATED") ||
    msg.includes("PERMISSION_DENIED") ||
    msg.includes('"code":401') ||
    msg.includes('"code":403')
  ) {
    return { kind: "invalid_key", statusCode: 403 };
  }
  if (msg.includes("NOT_FOUND") || msg.includes('"code":404')) {
    return { kind: "model_not_found", statusCode: 404 };
  }
  if (msg.includes("INVALID_ARGUMENT") || msg.includes('"code":400')) {
    return { kind: "bad_request", statusCode: 400 };
  }
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || /quota/i.test(msg)) {
    return { kind: "quota", statusCode: 429 };
  }
  if (
    msg.includes("503") ||
    msg.includes("504") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("DEADLINE_EXCEEDED") ||
    msg.includes("500") ||
    msg.includes("ETIMEDOUT") ||
    /timeout|aborted/i.test(msg)
  ) {
    return { kind: "transient", statusCode: 503 };
  }
  return { kind: "unknown", statusCode: 502 };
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
    const { message, history } = body;
    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ error: "يرجى كتابة سؤالك قبل الإرسال." });
    }

    const systemInstruction = `أنت "الخبير الآلي لسوق السيارات الجزائري" (Market Auto DZ). مستشار محترف ومستقل بالدارجة الجزائرية الواضحة والعربية الفصيحة المهذبة.
مهمتك إجابة أي سؤال للمستخدم بخصوص السيارات، أسعارها، محركاتها، أسعار قطع الغيار، ومقارنة السيارات، والمشاورات قبل الشراء أو البيع.

قواعد أساسية:
1. اعتمد على الأسعار الواقعية الحالية في السوق الجزائري بالدينار وملايين السنتيم.
2. لا تخترع أرقاماً أو نتائج فحص؛ إذا كان الأمر يتطلب فحصاً ميكانيكياً أو بصرياً ميدانياً فاذكر ذلك بوضوح.
3. استخدم تنسيق Markdown بسيط ووسوم HTML سليمة للتلوين (#4ade80 للإيجابي، #f97316 للمتوسط/التنبيه، #ef4444 للتحذير والعيوب الكبيرة).
4. اختصر الإجابة وقدم نصيحة عملية مباشرة.`;

    let textContent = `سؤال المستخدم: ${message.trim()}\n`;
    if (Array.isArray(history) && history.length > 0) {
      const recent = history
        .slice(-8)
        .map((h: any) => `${h.role === "user" ? "المستخدم" : "الخبير"}: ${String(h.text || "").slice(0, 400)}`)
        .join("\n");
      textContent = `سجل المحادثة السابقة:\n${recent}\n\nالسؤال الجديد: ${message.trim()}`;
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
                contents: textContent,
                config: {
                  systemInstruction,
                  temperature: 0.6,
                  tools: [{ googleSearch: {} }],
                },
              });
            } catch (toolErr: any) {
              const toolKind = classifyGeminiError(toolErr).kind;
              if (toolKind === "invalid_key" || toolKind === "model_not_found" || toolKind === "transient") {
                throw toolErr;
              }
              response = await ai.models.generateContent({
                model: modelName,
                contents: textContent,
                config: {
                  systemInstruction,
                  temperature: 0.6,
                },
              });
            }

            const rawReply =
              response.text ||
              response.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join("") ||
              "";
            const replyText = cleanAIReply(rawReply);
            if (replyText) {
              return res.status(200).json({ reply: replyText });
            }
            break;
          } catch (err: any) {
            const classified = classifyGeminiError(err);
            console.error(`expert-chat error (key ${i + 1}, model ${modelName}, kind ${classified.kind})`);
            if (classified.kind === "invalid_key") {
              sawInvalidKey = true;
              break;
            }
            if (classified.kind === "bad_request") {
              return res.status(400).json({ error: "تعذر معالجة صيغة السؤال، يرجى إعادة صياغته." });
            }
            if (classified.kind === "model_not_found") {
              break;
            }
            if (classified.kind === "quota") {
              sawQuota = true;
              break;
            }
            if (classified.kind === "transient") {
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
      return res.status(429).json({ error: "تم بلوغ الحد المؤقت للطلبات، يرجى الانتظار دقيقة ثم المحاولة." });
    }
    if (sawTransient) {
      return res.status(503).json({ error: "خدمة الخبير الآلي تشهد ضغطاً مؤقتاً حالياً، يرجى المحاولة بعد لحظات." });
    }
    if (sawInvalidKey) {
      return res.status(403).json({ error: "مفاتيح Gemini API الحالية غير صالحة أو تفتقد الصلاحيات." });
    }
    return res.status(502).json({ error: "تعذر الاتصال بالخبير الآلي حالياً، يرجى إعادة المحاولة." });
  } catch (error: any) {
    console.error("Final Error from Gemini expert-chat:", error?.message || "unknown");
    return res.status(500).json({ error: "حدث خطأ أثناء التواصل مع الخبير الآلي." });
  }
}
