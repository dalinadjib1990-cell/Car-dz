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
