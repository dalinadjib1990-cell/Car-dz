import { Elm327Transport } from './elm327Transports';
import {
  cleanElmResponse,
  isElmConnectionError,
  decodeSupportedPidsBitmap,
  parseDtcResponse,
  parseVinResponse,
  parseMode01PidNumber,
  parseElmVoltage,
  parseFreezeFrameDtc,
  parseMode02FreezePid,
} from './elm327Parser';
import { resolveDtcDefinition } from '../data/dtcDatabase';
import {
  ProtocolInfo,
  ScannedDtc,
  FreezeFrameData,
  LiveTelemetryPoint,
} from '../types';

export async function initializeElm327Adapter(transport: Elm327Transport): Promise<ProtocolInfo> {
  const atzRaw = cleanElmResponse(await transport.sendCommand('ATZ', 5000));
  await transport.sendCommand('ATE0', 2500);
  await transport.sendCommand('ATL0', 2500);
  await transport.sendCommand('ATS0', 2500);
  await transport.sendCommand('ATH0', 2500);
  await transport.sendCommand('ATSP0', 3000);

  const voltRaw = await transport.sendCommand('ATRV', 2500).catch(() => '');
  const voltageStr = voltRaw ? cleanElmResponse(voltRaw) : undefined;

  // Trigger auto protocol detection and read supported PIDs [01..20]
  const pid00Raw = await transport.sendCommand('0100', 7000);
  const errMsg = isElmConnectionError(pid00Raw);
  const ecuResponding = !errMsg && /41\s*00/i.test(pid00Raw.replace(/\s+/g, ' '));

  if (errMsg && errMsg !== 'NO_DATA') {
    throw new Error(errMsg);
  }
  if (!ecuResponding) {
    throw new Error('تم الاتصال بقطعة ELM327، لكن وحدة التحكم في السيارة (ECU) لم تستجب. تأكد من فتح السويتش (Contact ON) وتوافق البروتوكول.');
  }

  let supportedPids: Record<string, boolean> = decodeSupportedPidsBitmap(pid00Raw, 0x00);

  if (supportedPids['0120']) {
    try {
      const pid20Raw = await transport.sendCommand('0120', 4000);
      supportedPids = { ...supportedPids, ...decodeSupportedPidsBitmap(pid20Raw, 0x20) };
    } catch {}
  }

  if (supportedPids['0140']) {
    try {
      const pid40Raw = await transport.sendCommand('0140', 4000);
      supportedPids = { ...supportedPids, ...decodeSupportedPidsBitmap(pid40Raw, 0x40) };
    } catch {}
  }

  const dpRaw = cleanElmResponse(await transport.sendCommand('ATDP', 2500).catch(() => 'Auto'));

  return {
    protocolName: dpRaw || 'ISO 15765-4 CAN (Auto)',
    adapterVersion: atzRaw.split('\n')[0] || 'ELM327 Compatible',
    ecuResponding,
    supportedPidsCount: Object.keys(supportedPids).length,
    supportedPids,
    voltageStr,
  };
}

export async function readVinFromEcu(transport: Elm327Transport) {
  try {
    const raw = await transport.sendCommand('0902', 5500);
    return parseVinResponse(raw);
  } catch {
    return { vin: '' };
  }
}

export async function scanAllDtcCategories(transport: Elm327Transport): Promise<{
  confirmed: ScannedDtc[];
  pending: ScannedDtc[];
  permanent: ScannedDtc[];
}> {
  const confirmedRaw = await transport.sendCommand('03', 5000).catch(() => 'NO DATA');
  const pendingRaw = await transport.sendCommand('07', 5000).catch(() => 'NO DATA');
  const permanentRaw = await transport.sendCommand('0A', 5000).catch(() => 'NO DATA');

  const toScanned = (codes: string[], category: 'confirmed' | 'pending' | 'permanent'): ScannedDtc[] =>
    codes.map(code => ({
      code,
      category,
      source: 'obd',
      definition: resolveDtcDefinition(code),
    }));

  return {
    confirmed: toScanned(parseDtcResponse(confirmedRaw, '43'), 'confirmed'),
    pending: toScanned(parseDtcResponse(pendingRaw, '47'), 'pending'),
    permanent: toScanned(parseDtcResponse(permanentRaw, '4A'), 'permanent'),
  };
}

export async function readFreezeFrameSnapshot(transport: Elm327Transport): Promise<FreezeFrameData | null> {
  try {
    const dtcRaw = await transport.sendCommand('020200', 4000);
    const dtcCode = parseFreezeFrameDtc(dtcRaw);
    if (!dtcCode) return null;

    const readFreezePid = async (pid: string): Promise<number | null> => {
      try {
        const raw = await transport.sendCommand(`02${pid}00`, 3000);
        return parseMode02FreezePid(raw, pid);
      } catch {
        return null;
      }
    };

    const [coolantTempC, rpm, speedKmh, engineLoadPct, stftPct, ltftPct, mapKpa, mafGs, throttlePct] =
      await Promise.all([
        readFreezePid('05'),
        readFreezePid('0C'),
        readFreezePid('0D'),
        readFreezePid('04'),
        readFreezePid('06'),
        readFreezePid('07'),
        readFreezePid('0B'),
        readFreezePid('10'),
        readFreezePid('11'),
      ]);

    return {
      dtcCode,
      coolantTempC,
      rpm,
      speedKmh,
      engineLoadPct,
      stftPct,
      ltftPct,
      mapKpa,
      mafGs,
      throttlePct,
      capturedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

/**
 * Reads ONLY PIDs genuinely supported by the connected ECU.
 * Never fabricates missing sensors: unsupported fields remain strictly null.
 */
export async function pollLiveTelemetryTick(
  transport: Elm327Transport,
  supportedPids: Record<string, boolean>
): Promise<LiveTelemetryPoint> {
  const safeReadPid = async (pid: string): Promise<number | null> => {
    if (!supportedPids[`01${pid.toUpperCase()}`]) return null;
    try {
      const raw = await transport.sendCommand(`01${pid}`, 2500);
      return parseMode01PidNumber(raw, pid);
    } catch {
      return null;
    }
  };

  const coolantTempC = await safeReadPid('05');
  const rpm = await safeReadPid('0C');
  const speedKmh = await safeReadPid('0D');
  const mapKpa = await safeReadPid('0B');
  const mafGs = await safeReadPid('10');
  const stftPct = await safeReadPid('06');
  const ltftPct = await safeReadPid('07');
  const o2B1S1V = await safeReadPid('14');
  const o2B1S2V = await safeReadPid('15');
  const throttlePct = await safeReadPid('11');

  let batteryV = await safeReadPid('42');
  if (batteryV === null) {
    try {
      const atrvRaw = await transport.sendCommand('ATRV', 2000);
      batteryV = parseElmVoltage(atrvRaw);
    } catch {}
  }

  const now = new Date();
  return {
    timestamp: now.getTime(),
    timeLabel: now.toLocaleTimeString('ar-DZ', { hour12: false, minute: '2-digit', second: '2-digit' }),
    coolantTempC,
    rpm,
    speedKmh,
    mafGs,
    mapKpa,
    stftPct,
    ltftPct,
    o2B1S1V,
    o2B1S2V,
    batteryV,
    throttlePct,
  };
}

export async function clearDtcCodesConfirmed(transport: Elm327Transport): Promise<boolean> {
  const raw = await transport.sendCommand('04', 5000);
  const cleaned = cleanElmResponse(raw).toUpperCase();
  if (cleaned.includes('ERROR') || cleaned.includes('UNABLE')) {
    throw new Error('تعذر مسح الأكواد من وحدة التحكم.');
  }
  return cleaned.includes('44') || cleaned.includes('OK') || !cleaned.includes('?');
}
