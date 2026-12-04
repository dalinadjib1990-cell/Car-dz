import { Capacitor } from '@capacitor/core';

const API_BASE_STORAGE_KEY = 'car_dz_vercel_api_base_url';

export function getConfiguredApiBaseUrl(): string {
  try {
    const saved = localStorage.getItem(API_BASE_STORAGE_KEY);
    if (saved && /^https?:\/\//i.test(saved.trim())) {
      return saved.trim().replace(/\/+$/, '');
    }
  } catch {}

  const envUrl = (import.meta as any)?.env?.VITE_API_BASE_URL;
  if (typeof envUrl === 'string' && /^https?:\/\//i.test(envUrl.trim())) {
    return envUrl.trim().replace(/\/+$/, '');
  }

  return '';
}

export function setConfiguredApiBaseUrl(url: string): void {
  const cleaned = url.trim().replace(/\/+$/, '');
  try {
    if (!cleaned) {
      localStorage.removeItem(API_BASE_STORAGE_KEY);
    } else {
      localStorage.setItem(API_BASE_STORAGE_KEY, cleaned);
    }
  } catch {}
}

/**
 * Resolves API endpoints cleanly in both environments:
 * - Vercel / Web Browser: relative `/api/...`
 * - Capacitor Native APK: configured Vercel HTTPS URL + `/api/...`
 */
export function resolveApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (Capacitor.isNativePlatform()) {
    const base = getConfiguredApiBaseUrl();
    if (base) {
      return `${base}${normalizedPath}`;
    }
  }
  return normalizedPath;
}
