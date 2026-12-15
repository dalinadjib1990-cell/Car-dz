export interface BoundingBoxNormalized {
  x_min: number; // 0..1000
  y_min: number; // 0..1000
  x_max: number; // 0..1000
  y_max: number; // 0..1000
}

export interface SvgRectCoords {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Strictly validates Gemini's 0..1000 relative bounding box coordinates.
 * Never fabricates default/random fallback boxes if coordinates are invalid.
 */
export function validateBoundingBox(raw: any): BoundingBoxNormalized | null {
  if (!raw || typeof raw !== 'object') return null;

  const x_min = Number(raw.x_min);
  const y_min = Number(raw.y_min);
  const x_max = Number(raw.x_max);
  const y_max = Number(raw.y_max);

  if (![x_min, y_min, x_max, y_max].every((v) => Number.isFinite(v))) {
    return null;
  }

  if (x_min < 0 || y_min < 0 || x_max > 1000 || y_max > 1000) {
    return null;
  }

  const width = x_max - x_min;
  const height = y_max - y_min;

  // Reject inverted, zero-area, or microscopic (<0.8%) boxes
  if (width < 8 || height < 8) {
    return null;
  }

  // Reject nonsensical full-image boxes covering virtually 100% of both axes
  if (width > 985 && height > 985) {
    return null;
  }

  return {
    x_min: Math.round(x_min),
    y_min: Math.round(y_min),
    x_max: Math.round(x_max),
    y_max: Math.round(y_max),
  };
}

/**
 * Maps normalized 0..1000 bounding box into SVG user coordinates matching natural image dimensions.
 */
export function mapBoxToSvgCoords(
  box: BoundingBoxNormalized,
  naturalWidth: number,
  naturalHeight: number
): SvgRectCoords {
  const safeW = naturalWidth > 0 ? naturalWidth : 1000;
  const safeH = naturalHeight > 0 ? naturalHeight : 1000;
  const x = (box.x_min / 1000) * safeW;
  const y = (box.y_min / 1000) * safeH;
  const width = ((box.x_max - box.x_min) / 1000) * safeW;
  const height = ((box.y_max - box.y_min) / 1000) * safeH;
  return { x, y, width, height };
}

/**
 * Computes initial zoom scale and pan offset (%) to frame a bounding box squarely inside the zoom stage.
 */
export function computeInitialZoomForBox(box: BoundingBoxNormalized): {
  scale: number;
  centerXPercent: number;
  centerYPercent: number;
} {
  const boxWFrac = Math.max(0.04, (box.x_max - box.x_min) / 1000);
  const boxHFrac = Math.max(0.04, (box.y_max - box.y_min) / 1000);
  // Target box occupying ~55% of zoomed viewport
  const targetScale = Math.min(5.0, Math.max(1.6, 0.55 / Math.max(boxWFrac, boxHFrac)));
  const centerXPercent = (box.x_min + box.x_max) / 20; // 0..100
  const centerYPercent = (box.y_min + box.y_max) / 20; // 0..100
  return {
    scale: Number(targetScale.toFixed(2)),
    centerXPercent,
    centerYPercent,
  };
}

export function clampZoomScale(scale: number, min = 1, max = 6): number {
  if (!Number.isFinite(scale)) return min;
  return Math.max(min, Math.min(max, Number(scale.toFixed(2))));
}
