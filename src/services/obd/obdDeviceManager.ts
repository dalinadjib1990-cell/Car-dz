import type { PluginListenerHandle } from '@capacitor/core';
import {
  ObdNative,
  ObdConnectionStateEvent,
  ObdConnectionStatus,
  BluetoothClassicDevice,
  isCapacitorNativeAndroid,
} from './nativeBridge';
import type { Elm327Transport } from '../../modules/ai-mechanic/obd/elm327Transports';
import type { ObdConnectionType } from '../../modules/ai-mechanic/types';

export interface TransportMetricsSnapshot {
  lastLatencyMs: number | null;
  avgBytesPerSec: number | null;
  commandsCount: number;
  reconnectCount: number;
}

export interface NativeAwareElm327Transport extends Elm327Transport {
  getMetrics(): TransportMetricsSnapshot;
  reconnect?(): Promise<void>;
  getNativeStatus?(): Promise<ObdConnectionStatus>;
}

const WEB_SPP_RESTRICTION_MSG =
  'متصفح Android Chrome وصفحة Vercel لا تدعمان Bluetooth Classic SPP (RFCOMM) نهائياً، ولا يُستخدم Web Bluetooth كبديل لأن قطع ELM327 الكلاسيكية تعمل ببروتوكول SPP وليس BLE. لتشغيل الاتصال الحقيقي عبر البلوتوث، افتح تطبيق Car DZ بصيغة Android APK المبني عبر Capacitor.';

const WEB_WIFI_RESTRICTION_MSG =
  'لا يمكن لصفحة الويب على Vercel أو متصفح الهاتف فتح TCP Socket مباشر إلى 192.168.0.10:35000 بسبب قيود المتصفح وعزل الشبكة المحلية. لتشغيل اتصال Wi-Fi ELM327 الحقيقي، استخدم تطبيق Car DZ Android APK المجهز بجسر Capacitor Native TCP Socket.';

/**
 * Decoupled Native Android Bluetooth Classic SPP (RFCOMM) Transport.
 * Strictly routes commands through Capacitor ObdNativePlugin (no Web Bluetooth).
 */
export class NativeBluetoothSppTransport implements NativeAwareElm327Transport {
  readonly type: ObdConnectionType = 'bluetooth_spp';
  deviceLabel: string;

  private address: string;
  private autoReconnect: boolean;
  private connected = false;
  private metrics: TransportMetricsSnapshot = {
    lastLatencyMs: null,
    avgBytesPerSec: null,
    commandsCount: 0,
    reconnectCount: 0,
  };
  private totalBpsSamples = 0;
  private bpsSum = 0;
  private listenerHandle: PluginListenerHandle | null = null;
  private onDisconnectCallback?: (reason: string) => void;
  private commandQueue: Promise<any> = Promise.resolve();

  constructor(
    address: string,
    label?: string,
    options?: { autoReconnect?: boolean; onDisconnect?: (reason: string) => void }
  ) {
    this.address = address.trim();
    this.deviceLabel = label ? `${label} (Bluetooth SPP)` : `Bluetooth SPP (${this.address})`;
    this.autoReconnect = options?.autoReconnect ?? true;
    this.onDisconnectCallback = options?.onDisconnect;
  }

  async connect(): Promise<void> {
    if (!isCapacitorNativeAndroid()) {
      throw new Error(WEB_SPP_RESTRICTION_MSG);
    }
    if (!this.address) {
      throw new Error('يرجى اختيار جهاز ELM327 مقترن أولاً.');
    }

    const perms = await ObdNative.requestObdPermissions();
    if (!perms.granted) {
      throw new Error(
        perms.message || 'يرجى منح صلاحيات البلوتوث (BLUETOOTH_CONNECT / BLUETOOTH_SCAN) للمتابعة.'
      );
    }

    await this.attachStateListener();

    const res = await ObdNative.connectBluetoothSpp({
      address: this.address,
      autoReconnect: this.autoReconnect,
    });

    this.connected = Boolean(res.connected);
    this.deviceLabel = res.deviceName ? `${res.deviceName} (${res.address})` : this.deviceLabel;
    this.metrics.lastLatencyMs = res.latencyMs ?? null;
  }

  private async attachStateListener() {
    if (this.listenerHandle) {
      await this.listenerHandle.remove().catch(() => {});
      this.listenerHandle = null;
    }
    this.listenerHandle = await ObdNative.addListener(
      'connectionStateChanged',
      (evt: ObdConnectionStateEvent) => {
        if (evt.transportType !== 'bluetooth_spp') return;
        this.metrics.reconnectCount = evt.reconnectCount ?? this.metrics.reconnectCount;
        if (evt.state === 'connected') {
          this.connected = true;
          this.metrics.lastLatencyMs = evt.latencyMs ?? this.metrics.lastLatencyMs;
        } else if (evt.state === 'disconnected' || evt.state === 'error') {
          this.connected = false;
          if (evt.message && this.onDisconnectCallback) {
            this.onDisconnectCallback(evt.message);
          }
        }
      }
    );
  }

  sendCommand(cmd: string, timeoutMs = 4500): Promise<string> {
    const run = async () => {
      if (!isCapacitorNativeAndroid()) {
        throw new Error(WEB_SPP_RESTRICTION_MSG);
      }
      if (!this.connected) {
        throw new Error('اتصال Bluetooth Classic SPP غير نشط.');
      }
      const res = await ObdNative.sendCommand({ command: cmd.trim(), timeoutMs });
      this.metrics.lastLatencyMs = res.latencyMs;
      this.metrics.commandsCount += 1;
      if (res.bytesPerSec > 0) {
        this.totalBpsSamples += 1;
        this.bpsSum += res.bytesPerSec;
        this.metrics.avgBytesPerSec = Math.round(this.bpsSum / this.totalBpsSamples);
      }
      return res.raw;
    };

    const next = this.commandQueue.then(run, run);
    this.commandQueue = next.catch(() => {});
    return next;
  }

  async reconnect(): Promise<void> {
    if (!isCapacitorNativeAndroid()) throw new Error(WEB_SPP_RESTRICTION_MSG);
    const res = await ObdNative.reconnect();
    this.connected = Boolean(res.connected);
    this.metrics.reconnectCount = res.reconnectCount ?? this.metrics.reconnectCount;
  }

  async getNativeStatus(): Promise<ObdConnectionStatus> {
    return ObdNative.getConnectionStatus();
  }

  getMetrics(): TransportMetricsSnapshot {
    return { ...this.metrics };
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    if (this.listenerHandle) {
      await this.listenerHandle.remove().catch(() => {});
      this.listenerHandle = null;
    }
    if (isCapacitorNativeAndroid()) {
      await ObdNative.disconnect().catch(() => {});
    }
  }

  isConnected(): boolean {
    return this.connected;
  }
}

/**
 * Decoupled Native Android Wi-Fi ELM327 TCP Socket Transport (e.g. 192.168.0.10:35000).
 * Strictly executes inside Android Capacitor APK via java.net.Socket bound to Wi-Fi network.
 */
export class NativeWifiTcpTransport implements NativeAwareElm327Transport {
  readonly type: ObdConnectionType = 'wifi';
  deviceLabel: string;

  private host: string;
  private port: number;
  private autoReconnect: boolean;
  private connected = false;
  private metrics: TransportMetricsSnapshot = {
    lastLatencyMs: null,
    avgBytesPerSec: null,
    commandsCount: 0,
    reconnectCount: 0,
  };
  private totalBpsSamples = 0;
  private bpsSum = 0;
  private listenerHandle: PluginListenerHandle | null = null;
  private onDisconnectCallback?: (reason: string) => void;
  private commandQueue: Promise<any> = Promise.resolve();

  constructor(
    host = '192.168.0.10',
    port = 35000,
    options?: { autoReconnect?: boolean; onDisconnect?: (reason: string) => void }
  ) {
    this.host = host.trim() || '192.168.0.10';
    this.port = Number(port) || 35000;
    this.deviceLabel = `Wi-Fi ELM327 (${this.host}:${this.port})`;
    this.autoReconnect = options?.autoReconnect ?? true;
    this.onDisconnectCallback = options?.onDisconnect;
  }

  async connect(): Promise<void> {
    if (!isCapacitorNativeAndroid()) {
      throw new Error(WEB_WIFI_RESTRICTION_MSG);
    }

    await this.attachStateListener();

    const res = await ObdNative.connectWifiTcp({
      host: this.host,
      port: this.port,
      timeoutMs: 5000,
      autoReconnect: this.autoReconnect,
    });

    this.connected = Boolean(res.connected);
    this.metrics.lastLatencyMs = res.latencyMs ?? null;
  }

  private async attachStateListener() {
    if (this.listenerHandle) {
      await this.listenerHandle.remove().catch(() => {});
      this.listenerHandle = null;
    }
    this.listenerHandle = await ObdNative.addListener(
      'connectionStateChanged',
      (evt: ObdConnectionStateEvent) => {
        if (evt.transportType !== 'wifi_tcp') return;
        this.metrics.reconnectCount = evt.reconnectCount ?? this.metrics.reconnectCount;
        if (evt.state === 'connected') {
          this.connected = true;
          this.metrics.lastLatencyMs = evt.latencyMs ?? this.metrics.lastLatencyMs;
        } else if (evt.state === 'disconnected' || evt.state === 'error') {
          this.connected = false;
          if (evt.message && this.onDisconnectCallback) {
            this.onDisconnectCallback(evt.message);
          }
        }
      }
    );
  }

  sendCommand(cmd: string, timeoutMs = 4500): Promise<string> {
    const run = async () => {
      if (!isCapacitorNativeAndroid()) {
        throw new Error(WEB_WIFI_RESTRICTION_MSG);
      }
      if (!this.connected) {
        throw new Error('اتصال Wi-Fi TCP غير نشط.');
      }
      const res = await ObdNative.sendCommand({ command: cmd.trim(), timeoutMs });
      this.metrics.lastLatencyMs = res.latencyMs;
      this.metrics.commandsCount += 1;
      if (res.bytesPerSec > 0) {
        this.totalBpsSamples += 1;
        this.bpsSum += res.bytesPerSec;
        this.metrics.avgBytesPerSec = Math.round(this.bpsSum / this.totalBpsSamples);
      }
      return res.raw;
    };

    const next = this.commandQueue.then(run, run);
    this.commandQueue = next.catch(() => {});
    return next;
  }

  async reconnect(): Promise<void> {
    if (!isCapacitorNativeAndroid()) throw new Error(WEB_WIFI_RESTRICTION_MSG);
    const res = await ObdNative.reconnect();
    this.connected = Boolean(res.connected);
    this.metrics.reconnectCount = res.reconnectCount ?? this.metrics.reconnectCount;
  }

  async getNativeStatus(): Promise<ObdConnectionStatus> {
    return ObdNative.getConnectionStatus();
  }

  getMetrics(): TransportMetricsSnapshot {
    return { ...this.metrics };
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    if (this.listenerHandle) {
      await this.listenerHandle.remove().catch(() => {});
      this.listenerHandle = null;
    }
    if (isCapacitorNativeAndroid()) {
      await ObdNative.disconnect().catch(() => {});
    }
  }

  isConnected(): boolean {
    return this.connected;
  }
}

/**
 * Helper to fetch paired Android Bluetooth Classic devices via Native Plugin
 */
export async function getNativePairedBluetoothDevices(): Promise<BluetoothClassicDevice[]> {
  if (!isCapacitorNativeAndroid()) {
    throw new Error(WEB_SPP_RESTRICTION_MSG);
  }
  const perms = await ObdNative.requestObdPermissions();
  if (!perms.granted) {
    throw new Error(perms.message || 'صلاحية البلوتوث مطلوبة لقراءة الأجهزة المقترنة.');
  }
  const res = await ObdNative.listPairedBluetoothDevices();
  return Array.isArray(res.devices) ? res.devices : [];
}
