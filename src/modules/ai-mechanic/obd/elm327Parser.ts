import { FreezeFrameData } from '../types';

export function cleanElmResponse(raw: string): string {
  return raw
    .replace(/\r/g, '\n')
    .replace(/>/g, '')
    .split('\n')
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('SEARCHING') && !l.startsWith('BUS INIT'))
    .join('\n')
    .trim();
}

export function isElmConnectionError(raw: string): string | null {
  const upper = raw.toUpperCase();
  if (upper.includes('UNABLE TO CONNECT')) return 'تعذر الاتصال بوحدة التحكم (UNABLE TO CONNECT). تأكد أن السويتش (Contact) مفتوح والمحرك جاهز.';
  if (upper.includes('BUS INIT') && upper.includes('ERROR')) return 'فشل تهيئة ناقل الاتصال (BUS INIT ERROR). قد لا يدعم هذا الموديل هذا البروتوكول.';
  if (upper.includes('CAN ERROR')) return 'خطأ في شبكة الاتصال CAN بالسيارة (CAN ERROR). افحص توصيل فيشة OBD2.';
  if (upper.includes('DATA ERROR')) return 'خطأ في استلام البيانات من السيارة (DATA ERROR).';
  if (upper.includes('NO DATA')) return 'NO_DATA';
  return null;
}

/**
 * Extracts clean hex bytes from single-line or ISO-TP multi-frame ELM responses.
 * E.g. "0: 49 02 01 56 46 31\n1: 52 ..." -> ["49", "02", "01", "56", "46", "31", "52", ...]
 */
export function extractHexBytes(raw: string): string[] {
  const cleaned = cleanElmResponse(raw);
  const lines = cleaned.split('\n');
  const bytes: string[] = [];

  for (const line of lines) {
    // Strip ISO-TP frame index like "0:" or "1:"
    const noPrefix = line.replace(/^[0-9A-Fa-f]{1,2}:\s*/, '').trim();
    // If spaces exist between bytes
    if (noPrefix.includes(' ')) {
      const tokens = noPrefix.split(/\s+/);
      for (const tok of tokens) {
        if (/^[0-9A-Fa-f]{2}$/.test(tok)) {
          bytes.push(tok.toUpperCase());
        } else if (/^[0-9A-Fa-f]{4,}$/.test(tok) && tok.length % 2 === 0) {
          for (let i = 0; i < tok.length; i += 2) {
            bytes.push(tok.slice(i, i + 2).toUpperCase());
          }
        }
      }
    } else if (/^[0-9A-Fa-f]{4,}$/.test(noPrefix) && noPrefix.length % 2 === 0) {
      for (let i = 0; i < noPrefix.length; i += 2) {
        bytes.push(noPrefix.slice(i, i + 2).toUpperCase());
      }
    }
  }
  return bytes;
}

function findServicePayload(bytes: string[], expectedServiceByte: string, expectedPid?: string): string[] | null {
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === expectedServiceByte) {
      if (!expectedPid) {
        return bytes.slice(i + 1);
      }
      if (bytes[i + 1] === expectedPid) {
        return bytes.slice(i + 2);
      }
    }
  }
  return null;
}

export function decodeSupportedPidsBitmap(raw: string, basePid: number): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  const pidHex = basePid.toString(16).padStart(2, '0').toUpperCase();
  const bytes = extractHexBytes(raw);
  const data = findServicePayload(bytes, '41', pidHex);
  if (!data || data.length < 4) return result;

  const val =
    ((parseInt(data[0], 16) << 24) >>> 0) |
    (parseInt(data[1], 16) << 16) |
    (parseInt(data[2], 16) << 8) |
    parseInt(data[3], 16);

  for (let bit = 0; bit < 32; bit++) {
    const mask = (1 << (31 - bit)) >>> 0;
    if ((val & mask) !== 0) {
      const pidNum = basePid + bit + 1;
      const key = `01${pidNum.toString(16).padStart(2, '0').toUpperCase()}`;
      result[key] = true;
    }
  }
  return result;
}

export function decodeDtcWord(highHex: string, lowHex: string): string | null {
  if (!highHex || !lowHex) return null;
  if (highHex === '00' && lowHex === '00') return null;

  const firstByte = parseInt(highHex, 16);
  if (isNaN(firstByte)) return null;

  const typeBits = (firstByte & 0xc0) >> 6;
  const secondDigit = (firstByte & 0x30) >> 4;
  const thirdDigit = (firstByte & 0x0f).toString(16).toUpperCase();

  const prefixMap = ['P', 'C', 'B', 'U'];
  const prefix = prefixMap[typeBits] || 'P';

  return `${prefix}${secondDigit}${thirdDigit}${lowHex.toUpperCase()}`;
}

export function parseDtcResponse(raw: string, expectedResponseByte: '43' | '47' | '4A'): string[] {
  const upper = raw.toUpperCase();
  if (upper.includes('NO DATA')) return [];

  const bytes = extractHexBytes(raw);
  const codes: string[] = [];

  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] !== expectedResponseByte) continue;
    let payload = bytes.slice(i + 1);
    if (payload.length === 0) break;

    // CAN ISO 15765 includes DTC count byte when total remaining length is odd (or count=00)
    if (payload.length === 1 && payload[0] === '00') return [];
    if (payload.length % 2 === 1) {
      payload = payload.slice(1);
    }

    for (let j = 0; j + 1 < payload.length; j += 2) {
      const code = decodeDtcWord(payload[j], payload[j + 1]);
      if (code && !codes.includes(code)) {
        codes.push(code);
      }
    }
    break;
  }

  return codes;
}

export function parseVinResponse(raw: string): { vin: string; decodedNote?: string; detectedBrand?: string; detectedYear?: string } {
  if (!raw || raw.toUpperCase().includes('NO DATA')) {
    return { vin: '' };
  }
  const bytes = extractHexBytes(raw);
  const payload = findServicePayload(bytes, '49', '02');
  const sourceBytes = payload || bytes;

  let ascii = '';
  for (const hex of sourceBytes) {
    const code = parseInt(hex, 16);
    if ((code >= 48 && code <= 57) || (code >= 65 && code <= 90)) {
      ascii += String.fromCharCode(code);
    }
  }

  // Extract first valid 17-char VIN sequence (ignoring I, O, Q when matching)
  const vinMatch = ascii.match(/[A-HJ-NPR-Z0-9]{17}/);
  const vin = vinMatch ? vinMatch[0] : (ascii.length >= 11 ? ascii.slice(0, 17) : '');
  if (!vin) return { vin: '' };

  const wmiMap: Record<string, string> = {
    VF1: 'Renault',
    UU1: 'Dacia',
    VF3: 'Peugeot',
    VF7: 'Citroën',
    VR3: 'Peugeot',
    VR7: 'Citroën',
    WVW: 'Volkswagen',
    WV1: 'Volkswagen',
    WAU: 'Audi',
    VSS: 'Seat',
    TMB: 'Skoda',
    KMH: 'Hyundai',
    KNA: 'Kia',
    KNC: 'Kia',
    ZFA: 'Fiat',
    JTD: 'Toyota',
    SB1: 'Toyota',
    NM0: 'Ford',
    WF0: 'Ford',
    W0L: 'Opel',
    KL1: 'Chevrolet',
  };

  const wmi = vin.slice(0, 3);
  const detectedBrand = wmiMap[wmi] || '';

  const yearCodeMap: Record<string, string> = {
    A: '2010', B: '2011', C: '2012', D: '2013', E: '2014', F: '2015', G: '2016',
    H: '2017', J: '2018', K: '2019', L: '2020', M: '2021', N: '2022', P: '2023',
    R: '2024', S: '2025', T: '2026', '7': '2007', '8': '2008', '9': '2009',
  };
  const detectedYear = vin.length >= 10 ? (yearCodeMap[vin[9]] || '') : '';

  const decodedNote = [
    detectedBrand ? `الماركة المكتشفة من VIN: ${detectedBrand}` : '',
    detectedYear ? `سنة الصنع التقديرية: ${detectedYear}` : '',
  ].filter(Boolean).join(' · ');

  return { vin, decodedNote, detectedBrand, detectedYear };
}

export function parseEcuNameResponse(raw: string): string {
  if (!raw || raw.toUpperCase().includes('NO DATA') || raw.includes('?')) {
    return '';
  }
  const bytes = extractHexBytes(raw);
  const payload = findServicePayload(bytes, '49', '0A');
  const sourceBytes = payload || bytes;

  let ascii = '';
  for (const hex of sourceBytes) {
    const code = parseInt(hex, 16);
    if (code >= 32 && code <= 126) {
      ascii += String.fromCharCode(code);
    }
  }
  return ascii.replace(/\s+/g, ' ').trim();
}

export function parseMode01PidNumber(raw: string, pidHex: string): number | null {
  if (!raw || raw.toUpperCase().includes('NO DATA') || raw.includes('?')) return null;
  const bytes = extractHexBytes(raw);
  const data = findServicePayload(bytes, '41', pidHex.toUpperCase());
  if (!data || data.length === 0) return null;

  const A = parseInt(data[0], 16);
  const B = data[1] !== undefined ? parseInt(data[1], 16) : 0;

  switch (pidHex.toUpperCase()) {
    case '04': // Calculated engine load %
      return Math.round((A * 100) / 255);
    case '05': // Coolant temp °C
      return A - 40;
    case '06': // STFT B1 %
    case '07': // LTFT B1 %
      return Number((((A - 128) * 100) / 128).toFixed(1));
    case '0B': // MAP kPa
      return A;
    case '0C': // RPM
      if (data.length < 2) return null;
      return Math.round((256 * A + B) / 4);
    case '0D': // Speed km/h
      return A;
    case '10': // MAF g/s
      if (data.length < 2) return null;
      return Number(((256 * A + B) / 100).toFixed(2));
    case '11': // Throttle position %
      return Math.round((A * 100) / 255);
    case '14': // O2 B1S1 voltage
    case '15': // O2 B1S2 voltage
      return Number((A / 200).toFixed(3));
    case '42': // Control module voltage V
      if (data.length < 2) return null;
      return Number(((256 * A + B) / 1000).toFixed(2));
    default:
      return null;
  }
}

export function parseElmVoltage(raw: string): number | null {
  const match = raw.match(/(\d+(?:\.\d+)?)\s*V/i);
  if (!match) return null;
  const v = parseFloat(match[1]);
  return isNaN(v) ? null : Number(v.toFixed(2));
}

export function parseMode02FreezePid(raw: string, pidHex: string): number | null {
  if (!raw || raw.toUpperCase().includes('NO DATA')) return null;
  const bytes = extractHexBytes(raw);
  // Mode 02 response: 42 <PID> <frame 00> <data...>
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === '42' && bytes[i + 1] === pidHex.toUpperCase()) {
      // bytes[i+2] is frame number (00)
      const data = bytes.slice(i + 3);
      if (data.length === 0) return null;
      const A = parseInt(data[0], 16);
      const B = data[1] !== undefined ? parseInt(data[1], 16) : 0;
      switch (pidHex.toUpperCase()) {
        case '04': return Math.round((A * 100) / 255);
        case '05': return A - 40;
        case '06':
        case '07': return Number((((A - 128) * 100) / 128).toFixed(1));
        case '0B': return A;
        case '0C': return data.length >= 2 ? Math.round((256 * A + B) / 4) : null;
        case '0D': return A;
        case '10': return data.length >= 2 ? Number(((256 * A + B) / 100).toFixed(2)) : null;
        case '11': return Math.round((A * 100) / 255);
        default: return null;
      }
    }
  }
  return null;
}

export function parseFreezeFrameDtc(raw: string): string | null {
  if (!raw || raw.toUpperCase().includes('NO DATA')) return null;
  const bytes = extractHexBytes(raw);
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === '42' && bytes[i + 1] === '02') {
      // bytes[i+2] = frame 00, bytes[i+3], bytes[i+4] = DTC bytes
      return decodeDtcWord(bytes[i + 3], bytes[i + 4]);
    }
  }
  return null;
}

export function buildEmptyFreezeFrame(dtcCode: string | null): FreezeFrameData {
  return {
    dtcCode,
    coolantTempC: null,
    rpm: null,
    speedKmh: null,
    engineLoadPct: null,
    stftPct: null,
    ltftPct: null,
    mapKpa: null,
    mafGs: null,
    throttlePct: null,
    capturedAt: new Date().toISOString(),
  };
}
