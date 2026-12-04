export type MarketChannel = 'cars' | 'parts';

export interface NotificationPrefs {
  carsSoundEnabled: boolean;
  partsSoundEnabled: boolean;
  backgroundNotificationsEnabled: boolean;
}

const PREFS_KEY = 'market_auto_dz_notification_prefs';

const DEFAULT_PREFS: NotificationPrefs = {
  carsSoundEnabled: true,
  partsSoundEnabled: true,
  backgroundNotificationsEnabled: true,
};

let sharedAudioCtx: AudioContext | null = null;
let audioUnlocked = false;
let swRegistration: ServiceWorkerRegistration | null = null;

export function getNotificationPrefs(): NotificationPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return {
      carsSoundEnabled: parsed.carsSoundEnabled !== false,
      partsSoundEnabled: parsed.partsSoundEnabled !== false,
      backgroundNotificationsEnabled: parsed.backgroundNotificationsEnabled !== false,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveNotificationPrefs(next: Partial<NotificationPrefs>): NotificationPrefs {
  const merged = { ...getNotificationPrefs(), ...next };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(merged));
    window.dispatchEvent(new CustomEvent('notification_prefs_updated', { detail: merged }));
  } catch {}
  return merged;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as any).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function initAudioUnlockListener() {
  if (typeof window === 'undefined' || audioUnlocked) return;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    audioUnlocked = true;
  };
  window.addEventListener('pointerdown', unlock, { once: true, passive: true });
  window.addEventListener('keydown', unlock, { once: true, passive: true });
}

/**
 * Distinct warm dual-tone chime for Car Market messages
 */
export function playCarsMessageSound(force = false) {
  const prefs = getNotificationPrefs();
  if (!force && !prefs.carsSoundEnabled) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [
    { freq: 587.33, start: 0, duration: 0.16 }, // D5
    { freq: 880.0, start: 0.14, duration: 0.28 }, // A5
  ];

  notes.forEach(({ freq, start, duration }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + start);

    gain.gain.setValueAtTime(0.001, now + start);
    gain.gain.exponentialRampToValueAtTime(0.24, now + start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + duration + 0.02);
  });
}

/**
 * Distinct crisp triple-tone chime for Spare Parts Sub-Market messages
 * Clearly different rhythm & timbre from the Car Market chime
 */
export function playPartsMessageSound(force = false) {
  const prefs = getNotificationPrefs();
  if (!force && !prefs.partsSoundEnabled) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [
    { freq: 523.25, start: 0, duration: 0.1 }, // C5
    { freq: 659.25, start: 0.09, duration: 0.1 }, // E5
    { freq: 987.77, start: 0.18, duration: 0.26 }, // B5
  ];

  notes.forEach(({ freq, start, duration }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + start);

    gain.gain.setValueAtTime(0.001, now + start);
    gain.gain.exponentialRampToValueAtTime(0.26, now + start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + duration + 0.02);
  });
}

export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    if (swRegistration) return swRegistration;
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    swRegistration = reg;
    return reg;
  } catch (err) {
    console.warn('Service worker registration notice:', err);
    return null;
  }
}

export function getSystemNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestSystemNotificationsPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  await registerNotificationServiceWorker();
  const res = await Notification.requestPermission();
  if (res === 'granted') {
    saveNotificationPrefs({ backgroundNotificationsEnabled: true });
  }
  return res;
}

export async function showSystemNotification(params: {
  market: MarketChannel;
  title: string;
  body: string;
  url?: string;
  tag?: string;
  force?: boolean;
}) {
  const prefs = getNotificationPrefs();
  if (!params.force && !prefs.backgroundNotificationsEnabled) return;
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const url = params.url || (params.market === 'parts' ? '/parts/messages' : '/messages');
  const tag = params.tag || `market-auto-dz-${params.market}-${Date.now()}`;

  try {
    const reg = await registerNotificationServiceWorker();
    if (reg && reg.active) {
      reg.active.postMessage({
        type: 'SHOW_NOTIFICATION',
        market: params.market,
        title: params.title,
        body: params.body,
        url,
        tag,
      });
      return;
    }
    if (reg && reg.showNotification) {
      await reg.showNotification(params.title, {
        body: params.body,
        tag,
        silent: false,
        data: { url },
      });
      return;
    }
    new Notification(params.title, {
      body: params.body,
      tag,
      silent: false,
    });
  } catch (err) {
    console.warn('System notification fallback notice:', err);
  }
}

export async function notifyIncomingMessage(params: {
  market: MarketChannel;
  title: string;
  body: string;
  url?: string;
  tag?: string;
}) {
  const prefs = getNotificationPrefs();
  const isHidden = typeof document !== 'undefined' && document.visibilityState !== 'visible';

  // Play distinct chime for each market if enabled
  if (params.market === 'parts') {
    if (prefs.partsSoundEnabled) playPartsMessageSound();
  } else {
    if (prefs.carsSoundEnabled) playCarsMessageSound();
  }

  // Trigger OS / Service Worker notification when backgrounded/minimized or enabled
  if (prefs.backgroundNotificationsEnabled && (isHidden || getSystemNotificationPermission() === 'granted')) {
    if (isHidden) {
      await showSystemNotification(params);
    }
  }
}
