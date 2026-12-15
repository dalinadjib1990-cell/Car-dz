import { getGeminiApiKeys, inspectCarPhotosIndependently } from "../_lib/carPhotoInspectorCore";

export const maxDuration = 60;

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const keys = getGeminiApiKeys();
    if (keys.length === 0) {
      return res.status(500).json({
        error: "لم يتم العثور على مفاتيح Gemini API في إعدادات السيرفر.",
      });
    }

    const { images = [], adContext = {} } = req.body || {};
    if (!Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: "يرجى إرفاق صورة واحدة على الأقل لفحصها." });
    }

    const report = await inspectCarPhotosIndependently(images, adContext, keys);
    return res.status(200).json(report);
  } catch (error: any) {
    console.error("Final error in inspect-car-photos:", error);
    return res.status(500).json({
      error: error?.message || "حدث خطأ أثناء تحليل صور السيارة.",
    });
  }
}
