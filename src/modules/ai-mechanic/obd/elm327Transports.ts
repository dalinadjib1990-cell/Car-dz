import { ObdConnectionType } from '../types';

export interface Elm327Transport {
  readonly type: ObdConnectionType;
  readonly deviceLabel: string;
  connect(): Promise<void>;
  sendCommand(cmd: string, timeoutMs?: number): Promise<string>;
  disconnect(): Promise<void>;
  isConnected(): boolean;
}

export function getBrowserTransportCapabilities() {
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : {};
  const isSecure = typeof window !== 'undefined' ? window.isSecureContext : false;
  let isInIframe = false;
  try {
    isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    isInIframe = true;
  }
  return {
    isSecureContext: isSecure,
    isInIframe,
    bleSupported: Boolean(nav.bluetooth && typeof nav.bluetooth.requestDevice === 'function'),
    serialSupported: Boolean(nav.serial && typeof nav.serial.requestPort === 'function'),
    wifiBridgeAvailable: true,
  };
}

/**
 * BLE ELM327 Transport using Web Bluetooth API (vLinker MC+, Viecar BLE, OBDLink CX, Vgate iCar BLE)
 */
export class WebBluetoothElm327Transport implements Elm327Transport {
  readonly type: ObdConnectionType = 'ble';
  deviceLabel = 'جهاز ELM327 BLE';

  private device: any = null;
  private writeChar: any = null;
  private notifyChar: any = null;
  private connected = false;
  private rxBuffer = '';
  private pendingResolve: ((v: string) => void) | null = null;
  private pendingReject: ((e: Error) => void) | null = null;
  private pendingTimer: ReturnType<typeof setTimeout> | null = null;
  private commandQueue: Promise<any> = Promise.resolve();

  private readonly candidateServices = [
    '0000fff0-0000-1000-8000-00805f9b34fb',
    '0000ffe0-0000-1000-8000-00805f9b34fb',
    '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic UART (vLinker / OBDLink)
    '000018f0-0000-1000-8000-00805f9b34fb',
    'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  ];

  async connect(): Promise<void> {
    const nav = navigator as any;
    if (!nav?.bluetooth) {
      throw new Error('متصفحك لا يدعم Web Bluetooth (BLE). استخدم Chrome أو Edge على Android/Windows/macOS، أو استخدم Wi-Fi / USB Serial.');
    }

    try {
      this.device = await nav.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: this.candidateServices,
      });
    } catch (err: any) {
      if (err?.name === 'NotFoundError') {
        throw new Error('تم إلغاء اختيار جهاز البلوتوث من طرف المستخدم.');
      }
      if (String(err?.message || '').toLowerCase().includes('permissions policy')) {
        throw new Error('النافذة المدمجة (iFrame) أو إعدادات الموقع تمنع Web Bluetooth هنا. افتح التطبيق في نافذة مستقلة أو استخدم Wi-Fi / الإدخال اليدوي.');
      }
      throw new Error(`تعذر الوصول للبلوتوث BLE: ${err?.message || 'غير مدعوم'}`);
    }

    this.deviceLabel = this.device?.name || 'ELM327 BLE Adapter';
    this.device.addEventListener('gattserverdisconnected', () => {
      this.connected = false;
      if (this.pendingReject) {
        this.pendingReject(new Error('انقطع اتصال البلوتوث BLE مع الجهاز.'));
      }
    });

    const server = await this.device.gatt.connect();
    const services = await server.getPrimaryServices();

    let foundWrite: any = null;
    let foundNotify: any = null;

    for (const service of services) {
      try {
        const chars = await service.getCharacteristics();
        for (const ch of chars) {
          const props = ch.properties || {};
          if (!foundNotify && (props.notify || props.indicate)) {
            foundNotify = ch;
          }
          if (!foundWrite && (props.write || props.writeWithoutResponse)) {
            foundWrite = ch;
          }
        }
        if (foundWrite && foundNotify) break;
      } catch {}
    }

    if (!foundWrite || !foundNotify) {
      await this.disconnect();
      throw new Error('تم الاتصال بالجهاز لكن لم يتم العثور على قنوات UART/GATT المتوافقة مع ELM327 BLE.');
    }

    this.writeChar = foundWrite;
    this.notifyChar = foundNotify;

    await this.notifyChar.startNotifications();
    this.notifyChar.addEventListener('characteristicvaluechanged', this.handleIncomingChunk);
    this.connected = true;
  }

  private handleIncomingChunk = (event: any) => {
    const view: DataView | undefined = event?.target?.value;
    if (!view) return;
    const decoder = new TextDecoder('ascii');
    this.rxBuffer += decoder.decode(view);

    if (this.rxBuffer.includes('>') && this.pendingResolve) {
      const response = this.rxBuffer.split('>')[0].trim();
      this.rxBuffer = '';
      if (this.pendingTimer) clearTimeout(this.pendingTimer);
      const resolve = this.pendingResolve;
      this.pendingResolve = null;
      this.pendingReject = null;
      resolve(response);
    }
  };

  sendCommand(cmd: string, timeoutMs = 4500): Promise<string> {
    const run = async () => {
      if (!this.connected || !this.writeChar) {
        throw new Error('جهاز BLE غير متصل حالياً.');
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
          const payload = new TextEncoder().encode(`${cmd.trim()}\r`);
          if (this.writeChar.properties?.writeWithoutResponse && this.writeChar.writeValueWithoutResponse) {
            await this.writeChar.writeValueWithoutResponse(payload);
          } else {
            await this.writeChar.writeValue(payload);
          }
        } catch (err: any) {
          if (this.pendingTimer) clearTimeout(this.pendingTimer);
          this.pendingResolve = null;
          this.pendingReject = null;
          reject(new Error(`فشل إرسال الأمر عبر BLE: ${err?.message || ''}`));
        }
      });
    };

    const next = this.commandQueue.then(run, run);
    this.commandQueue = next.catch(() => {});
    return next;
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    try {
      if (this.notifyChar) {
        this.notifyChar.removeEventListener('characteristicvaluechanged', this.handleIncomingChunk);
        await this.notifyChar.stopNotifications().catch(() => {});
      }
    } catch {}
    try {
      if (this.device?.gatt?.connected) {
        this.device.gatt.disconnect();
      }
    } catch {}
    this.device = null;
    this.writeChar = null;
    this.notifyChar = null;
  }

  isConnected(): boolean {
    return this.connected && Boolean(this.device?.gatt?.connected);
  }
}

/**
 * Bluetooth Classic SPP / USB ELM327 Transport using Web Serial API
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
      throw new Error('متصفحك لا يدعم Web Serial. استخدم Chrome أو Edge على الكمبيوتر للاتصال بمنفذ USB أو Bluetooth SPP.');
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
    this.deviceLabel = info.usbVendorId ? `USB OBD2 (${info.usbVendorId.toString(16)})` : `Bluetooth/Serial (${this.baudRate})`;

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
 * Wi-Fi ELM327 Transport via Express TCP Bridge (/api/obd/wifi/*)
 */
export class WifiElm327Transport implements Elm327Transport {
  readonly type: ObdConnectionType = 'wifi';
  deviceLabel: string;

  private host: string;
  private port: number;
  private sessionId: string | null = null;
  private commandQueue: Promise<any> = Promise.resolve();

  constructor(host = '192.168.0.10', port = 35000) {
    this.host = host;
    this.port = port;
    this.deviceLabel = `Wi-Fi ELM327 (${host}:${port})`;
  }

  async connect(): Promise<void> {
    const res = await fetch('/api/obd/wifi/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ host: this.host, port: this.port }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.sessionId) {
      throw new Error(data.error || `تعذر الاتصال بجهاز Wi-Fi ELM327 (${this.host}:${this.port}).`);
    }
    this.sessionId = data.sessionId;
  }

  sendCommand(cmd: string, timeoutMs = 4500): Promise<string> {
    const run = async () => {
      if (!this.sessionId) {
        throw new Error('جهاز Wi-Fi ELM327 غير متصل حالياً.');
      }
      const res = await fetch('/api/obd/wifi/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: this.sessionId, command: cmd.trim(), timeoutMs }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `فشل إرسال الأمر ${cmd}`);
      }
      return String(data.raw || '');
    };

    const next = this.commandQueue.then(run, run);
    this.commandQueue = next.catch(() => {});
    return next;
  }

  async disconnect(): Promise<void> {
    if (this.sessionId) {
      await fetch('/api/obd/wifi/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: this.sessionId }),
      }).catch(() => {});
      this.sessionId = null;
    }
  }

  isConnected(): boolean {
    return Boolean(this.sessionId);
  }
}

/**
 * Cross-Device Relay ELM327 Transport (/api/obd/relay/*)
 * Enables real ELM327 communication between:
 *  - Phone A (Scanner) <-> Phone B (Live ELM327 / ECU Transmitter over the network)
 *  - Cloud App <-> Local Wi-Fi ELM327 (192.168.0.10:35000) via Termux / PC Node bridge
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
      throw new Error('أدخل رمز الربط المكون من 6 أرقام من الهاتف الثاني أو من الجسر.');
    }
    const res = await fetch('/api/obd/relay/join', {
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
      const res = await fetch('/api/obd/relay/command', {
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
