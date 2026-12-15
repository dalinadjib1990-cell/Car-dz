export interface AngleSpec {
  angleDeg: 0 | 45 | 90 | 135 | 180 | 225 | 270 | 315;
  labelAr: string;
  shortLabelAr: string;
}

export const CAR_360_ANGLES: AngleSpec[] = [
  { angleDeg: 0, labelAr: 'أمامية (0°)', shortLabelAr: 'أمام' },
  { angleDeg: 45, labelAr: 'أمامية يمين (45°)', shortLabelAr: 'أمام يمين' },
  { angleDeg: 90, labelAr: 'جانبية يمين (90°)', shortLabelAr: 'يمين' },
  { angleDeg: 135, labelAr: 'خلفية يمين (135°)', shortLabelAr: 'خلف يمين' },
  { angleDeg: 180, labelAr: 'خلفية (180°)', shortLabelAr: 'خلف' },
  { angleDeg: 225, labelAr: 'خلفية يسار (225°)', shortLabelAr: 'خلف يسار' },
  { angleDeg: 270, labelAr: 'جانبية يسار (270°)', shortLabelAr: 'يسار' },
  { angleDeg: 315, labelAr: 'أمامية يسار (315°)', shortLabelAr: 'أمام يسار' },
];

/**
 * Wraps frame index cleanly around [0 .. totalFrames - 1]
 */
export function stepFrameIndex(currentIndex: number, deltaSteps: number, totalFrames: number): number {
  if (totalFrames <= 0) return 0;
  const mod = (currentIndex + deltaSteps) % totalFrames;
  return mod < 0 ? mod + totalFrames : mod;
}

/**
 * Maps horizontal pointer/touch drag pixels into rotation frame steps.
 * Returns { steps, consumedPx } so callers can accumulate fractional drag cleanly.
 */
export function computeDragSteps(
  accumulatedDeltaX: number,
  stageWidthPx: number
): { steps: number; remainingPx: number } {
  // ~1 full 360 rotation across ~1.25x stage width on mobile/desktop (min 26px per step)
  const pxPerStep = Math.max(26, Math.min(60, (stageWidthPx || 320) / 8));
  if (Math.abs(accumulatedDeltaX) < pxPerStep) {
    return { steps: 0, remainingPx: accumulatedDeltaX };
  }
  const steps = accumulatedDeltaX > 0
    ? Math.floor(accumulatedDeltaX / pxPerStep)
    : Math.ceil(accumulatedDeltaX / pxPerStep);
  return {
    steps,
    remainingPx: accumulatedDeltaX - steps * pxPerStep,
  };
}

/**
 * Converts a raw base64 string (with or without data: prefix) to a browser File for Cloudinary upload.
 */
export function base64ToFile(base64Input: string, mimeType = 'image/jpeg', filename = 'car-360.jpg'): File {
  const cleanBase64 = base64Input.includes(',') ? base64Input.split(',')[1] : base64Input;
  const byteChars = atob(cleanBase64);
  const byteNumbers = new Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    byteNumbers[i] = byteChars.charCodeAt(i);
  }
  const byteArray = new Uint8Array(byteNumbers);
  const blob = new Blob([byteArray], { type: mimeType });
  return new File([blob], filename, { type: mimeType });
}

export function compressImageFileToDataUrl(file: File, maxDim = 960, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('تعذر قراءة ملف الصورة'));
    };
    img.src = objectUrl;
  });
}

/**
 * Extracts evenly-spaced compressed JPEG DataURL frames from a walk-around car video locally in the browser.
 */
export function extractFramesFromVideoFile(
  file: File,
  targetFrames = 10,
  maxDim = 760,
  quality = 0.72
): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const videoUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.src = videoUrl;

    const cleanup = () => {
      try {
        URL.revokeObjectURL(videoUrl);
      } catch {
        // ignore
      }
    };

    video.onerror = () => {
      cleanup();
      reject(new Error('تعذر قراءة ملف الفيديو على هذا المتصفح.'));
    };

    video.onloadedmetadata = async () => {
      try {
        const duration = Number(video.duration);
        if (!Number.isFinite(duration) || duration <= 0.2) {
          cleanup();
          reject(new Error('مدة الفيديو قصيرة جداً أو غير صالحة.'));
          return;
        }

        const vw = video.videoWidth || 720;
        const vh = video.videoHeight || 540;
        const ratio = Math.min(1, maxDim / Math.max(vw, vh));
        const cw = Math.max(160, Math.round(vw * ratio));
        const ch = Math.max(120, Math.round(vh * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          reject(new Error('Canvas unavailable'));
          return;
        }

        const count = Math.max(4, Math.min(12, targetFrames));
        const frames: string[] = [];
        const startT = Math.min(0.15, duration * 0.04);
        const endT = Math.max(startT + 0.1, duration - Math.min(0.15, duration * 0.04));

        for (let i = 0; i < count; i++) {
          const t = count === 1 ? startT : startT + ((endT - startT) * i) / (count - 1);
          await new Promise<void>((resSeek, rejSeek) => {
            const onSeeked = () => {
              video.removeEventListener('seeked', onSeeked);
              resSeek();
            };
            const timer = window.setTimeout(() => {
              video.removeEventListener('seeked', onSeeked);
              resSeek();
            }, 2500);
            video.addEventListener('seeked', () => {
              window.clearTimeout(timer);
              onSeeked();
            }, { once: true });
            try {
              video.currentTime = t;
            } catch (e) {
              window.clearTimeout(timer);
              rejSeek(e);
            }
          });
          ctx.drawImage(video, 0, 0, cw, ch);
          frames.push(canvas.toDataURL('image/jpeg', quality));
        }

        cleanup();
        resolve(frames);
      } catch (err) {
        cleanup();
        reject(err);
      }
    };
  });
}

