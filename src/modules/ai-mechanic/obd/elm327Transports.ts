import { ObdConnectionType } from '../types';
import { getObdRuntimeCapabilities } from '../../../services/obd/nativeBridge';
import {
  NativeBluetoothSppTransport,
  NativeWifiTcpTransport,
  getNativePairedBluetoothDevices,
} from '../../../services/obd/obdDeviceManager';
import { resolveApiUrl } from '../../../utils/apiUrl';

export interface Elm327Transport {
  readonly type: ObdConnectionType;
  readonly deviceLabel: string;
  connect(): Promise<void>;
  sendCommand(cmd: string, timeoutMs?: number): Promise<string>;
  disconnect(): Promise<void>;
  isConnected(): boolean;
}

export {
  NativeBluetoothSppTransport,
  NativeWifiTcpTransport,
  getNativePairedBluetoothDevices,
};

export function getBrowserTransportCapabilities() {
  return getObdRuntimeCapabilities();
}

/**
 * USB Serial ELM327 Transport (Desktop Chrome/Edge only)
 */
export class WebSerialElm327Transport implements Elm327Transport {
  readonly type: ObdConnectionType = 'serial';
  deviceLabel = 'منفذ Serial / USB ELM327';

  private port: any = null;
  private reader: any = null;
  private writer: any = null;
  private baudRate: number;
  private connected = false;
  private rxBuffer = '';
  private pendingResolve: ((v: string) => void) | null = null;
  private pendingReject: ((e: Error) => void) | null = null;
  private pendingTimer: ReturnType<typeof setTimeout> | null = null;
  private commandQueue: Promise<any> = Promise.resolve();

  constructor(baudRate = 38400) {
    this.baudRate = baudRate;
  }

  async connect(): Promise<void> {
    const nav = navigator as any;
    if (!nav?.serial) {
      throw new Error(
        'متصفحك لا يدعم Web Serial. هذه الميزة متاحة فقط على متصفح Chrome/Edge في الحاسوب عبر كابل USB.'
      );
    }

    try {
      this.port = await nav.serial.requestPort();
      await this.port.open({ baudRate: this.baudRate });
    } catch (err: any) {
      if (err?.name === 'NotFoundError') {
        throw new Error('تم إلغاء اختيار المنفذ التسلسلي من طرف المستخدم.');
      }
      throw new Error(`تعذر فتح المنفذ التسلسلي (${this.baudRate} baud): ${err?.message || ''}`);
    }

    const info = this.port.getInfo?.() || {};
    this.deviceLabel = info.usbVendorId
      ? `USB OBD2 (${info.usbVendorId.toString(16)})`
      : `USB Serial (${this.baudRate})`;

    this.writer = this.port.writable.getWriter();
    this.connected = true;
    this.startReadLoop();
  }

  private async startReadLoop() {
    const decoder = new TextDecoder('ascii');
    try {
      this.reader = this.port.readable.getReader();
      while (this.connected) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (value) {
          this.rxBuffer += decoder.decode(value);
          if (this.rxBuffer.includes('>') && this.pendingResolve) {
            const response = this.rxBuffer.split('>')[0].trim();
            this.rxBuffer = '';
            if (this.pendingTimer) clearTimeout(this.pendingTimer);
            const resolve = this.pendingResolve;
            this.pendingResolve = null;
            this.pendingReject = null;
            resolve(response);
          }
        }
      }
    } catch (err: any) {
      if (this.connected && this.pendingReject) {
        this.pendingReject(new Error(`انقطع المنفذ التسلسلي: ${err?.message || ''}`));
      }
    }
  }

  sendCommand(cmd: string, timeoutMs = 4500): Promise<string> {
    const run = async () => {
      if (!this.connected || !this.writer) {
        throw new Error('المنفذ التسلسلي غير متصل حالياً.');
      }
      this.rxBuffer = '';
      return new Promise<string>(async (resolve, reject) => {
        this.pendingResolve = resolve;
        this.pendingReject = reject;
        this.pendingTimer = setTimeout(() => {
          const partial = this.rxBuffer.trim();
          this.rxBuffer = '';
          this.pendingResolve = null;
          this.pendingReject = null;
          if (partial) {
            resolve(partial);
          } else {
            reject(new Error(`انتهت مهلة انتظار الرد للأمر ${cmd}`));
          }
        }, timeoutMs);

        try {
          await this.writer.write(new TextEncoder().encode(`${cmd.trim()}\r`));
        } catch (err: any) {
          if (this.pendingTimer) clearTimeout(this.pendingTimer);
          this.pendingResolve = null;
          this.pendingReject = null;
          reject(new Error(`فشل إرسال الأمر عبر المنفذ: ${err?.message || ''}`));
        }
      });
    };

    const next = this.commandQueue.then(run, run);
    this.commandQueue = next.catch(() => {});
    return next;
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    try { await this.reader?.cancel(); } catch {}
    try { this.reader?.releaseLock(); } catch {}
    try { this.writer?.releaseLock(); } catch {}
    try { await this.port?.close(); } catch {}
    this.port = null;
    this.reader = null;
    this.writer = null;
  }

  isConnected(): boolean {
    return this.connected;
  }
}

/**
 * Cross-Device Relay ELM327 Transport (/api/obd/relay/*)
 */
export class RelayElm327Transport implements Elm327Transport {
  readonly type: ObdConnectionType = 'relay';
  deviceLabel: string;

  private code: string;
  private connected = false;
  private commandQueue: Promise<any> = Promise.resolve();

  constructor(code: string) {
    this.code = code.trim();
    this.deviceLabel = `ربط عبر الكود (${this.code})`;
  }

  async connect(): Promise<void> {
    if (!/^\d{6}$/.test(this.code)) {
      throw new Error('أدخل رمز الربط المكون من 6 أرقام.');
    }
    const res = await fetch(resolveApiUrl('/api/obd/relay/join'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: this.code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.connected) {
      throw new Error(data.error || `تعذر الربط بالرمز ${this.code}.`);
    }
    this.deviceLabel = data.label ? `${data.label} (${this.code})` : `ربط حي (${this.code})`;
    this.connected = true;
  }

  sendCommand(cmd: string, timeoutMs = 5500): Promise<string> {
    const run = async () => {
      if (!this.connected) {
        throw new Error('الربط غير متصل حالياً.');
      }
      const res = await fetch(resolveApiUrl('/api/obd/relay/command'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: this.code, command: cmd.trim(), timeoutMs }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 404 || res.status === 410) {
          this.connected = false;
        }
        throw new Error(data.error || `فشل إرسال الأمر ${cmd}`);
      }
      return String(data.raw || '');
    };

    const next = this.commandQueue.then(run, run);
    this.commandQueue = next.catch(() => {});
    return next;
  }

  async disconnect(): Promise<void> {
    this.connected = false;
  }

  isConnected(): boolean {
    return this.connected;
  }
}
