import { resolveApiUrl } from './apiUrl';

export class ApiClientError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
  }
}

export async function postJsonWithHandling<T = any>(
  path: string,
  payload: unknown,
  options?: { timeoutMs?: number }
): Promise<T> {
  const url = resolveApiUrl(path);
  const timeoutMs = options?.timeoutMs ?? 55000;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err: any) {
    window.clearTimeout(timer);
    if (err?.name === 'AbortError') {
      throw new ApiClientError('انتهت مهلة الاتصال بالخادم، يرجى المحاولة مرة أخرى.', 408);
    }
    throw new ApiClientError('تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت وحاول مرة أخرى.', 0);
  } finally {
    window.clearTimeout(timer);
  }

  const rawText = await response.text();
  let parsed: any = null;
  try {
    parsed = rawText ? JSON.parse(rawText) : null;
  } catch {
    if (response.status === 413) {
      throw new ApiClientError('حجم الملفات المرسلة كبير جداً على الخادم، يرجى تقليل حجم أو عدد الصور.', 413);
    }
    if (response.status >= 500) {
      throw new ApiClientError('حدث خطأ مؤقت في الخادم أثناء معالجة الطلب، يرجى إعادة المحاولة.', response.status);
    }
    throw new ApiClientError('استجابة غير متوقعة من الخادم.', response.status);
  }

  if (!response.ok) {
    const serverMsg =
      (parsed && typeof parsed.error === 'string' && parsed.error.trim()) ||
      (response.status === 429
        ? 'تم تجاوز الحد المؤقت للطلبات، يرجى الانتظار قليلاً والمحاولة.'
        : response.status === 503
          ? 'الخدمة تشهد ضغطاً مؤقتاً حالياً، يرجى إعادة المحاولة بعد لحظات.'
          : response.status === 400
            ? 'البيانات المرسلة غير مكتملة أو غير صالحة.'
            : 'تعذر إكمال الطلب عبر الخادم.');
    throw new ApiClientError(serverMsg, response.status);
  }

  return parsed as T;
}
