export interface VirtualEcuState {
  ignitionOn: boolean;
  vin: string;
  rpm: number;
  speedKmh: number;
  coolantTempC: number;
  batteryV: number;
  mafGs: number;
  mapKpa: number;
  stftPct: number;
  ltftPct: number;
  throttlePct: number;
  o2B1S1V: number;
  o2B1S2V: number;
  confirmedDtcs: string[];
  pendingDtcs: string[];
  permanentDtcs: string[];
}

function toHex(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .toUpperCase()
    .padStart(2, '0');
}

function encodeDtcBytes(code: string): [string, string] | null {
  const c = code.trim().toUpperCase();
  if (!/^[PCBU][0-9A-F]{4}$/.test(c)) return null;
  const sysBits: Record<string, number> = { P: 0, C: 1, B: 2, U: 3 };
  const d0 = sysBits[c[0]] ?? 0;
  const d1 = parseInt(c[1], 16) & 0x3;
  const d2 = parseInt(c[2], 16) & 0xf;
  const b1 = (d0 << 6) | (d1 << 4) | d2;
  const b2 = parseInt(c.slice(3, 5), 16) & 0xff;
  return [toHex(b1), toHex(b2)];
}

function encodeDtcModeResponse(modeReply: string, codes: string[]): string {
  if (!codes.length) return `${modeReply} 00`;
  const bytes: string[] = [modeReply, toHex(codes.length)];
  for (const code of codes) {
    const pair = encodeDtcBytes(code);
    if (pair) bytes.push(pair[0], pair[1]);
  }
  return bytes.join(' ');
}

function encodeVinIso15765(vinRaw: string): string {
  const vin = (vinRaw || 'VF15R040H57123456')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .padEnd(17, '0')
    .slice(0, 17);

  const hexChars = Array.from(vin).map(ch => toHex(ch.charCodeAt(0)));
  // Multi-frame ISO 15765 response lines: 014 header + 49 02 01 + 17 ASCII bytes
  const l0 = `0: 49 02 01 ${hexChars.slice(0, 3).join(' ')}`;
  const l1 = `1: ${hexChars.slice(3, 10).join(' ')}`;
  const l2 = `2: ${hexChars.slice(10, 17).join(' ')}`;
  return `${l0}\n${l1}\n${l2}`;
}

/**
 * Processes an incoming AT or SAE J1979 OBD-II command and returns genuine
 * ELM327 hex/ASCII responses based on the responder's live ECU state.
 */
export function processElm327Command(
  rawCmd: string,
  state: VirtualEcuState,
  onClearDtcs?: () => void
): string {
  const cmd = rawCmd.trim().toUpperCase().replace(/\s+/g, '');

  if (cmd === 'ATZ') return 'ELM327 v1.5 (Cross-Device Link)';
  if (cmd === 'ATE0' || cmd === 'ATL0' || cmd === 'ATS0' || cmd === 'ATH0' || cmd === 'ATSP0') {
    return 'OK';
  }
  if (cmd === 'ATDP') return 'AUTO, ISO 15765-4 (CAN 11/500)';
  if (cmd === 'ATRV') return `${state.batteryV.toFixed(1)}V`;

  if (!state.ignitionOn) {
    return 'UNABLE TO CONNECT';
  }

  // Supported PID bitmaps
  // 0100: supports 04,05,06,07,0B,0C,0D,10,11,14,15,20
  if (cmd === '0100') return '41 00 1E 3B B0 11';
  // 0120: bit 1 -> 0140 enabled
  if (cmd === '0120') return '41 20 00 00 00 01';
  // 0140: bit 2 -> 0142 (Control module voltage) enabled
  if (cmd === '0140') return '41 40 40 00 00 00';

  if (cmd === '0104') return `41 04 ${toHex((35 * 255) / 100)}`;
  if (cmd === '0105') return `41 05 ${toHex(state.coolantTempC + 40)}`;
  if (cmd === '0106') return `41 06 ${toHex(((state.stftPct + 100) * 128) / 100)}`;
  if (cmd === '0107') return `41 07 ${toHex(((state.ltftPct + 100) * 128) / 100)}`;
  if (cmd === '010B') return `41 0B ${toHex(state.mapKpa)}`;
  if (cmd === '010C') {
    const val = Math.round(state.rpm * 4);
    return `41 0C ${toHex((val >> 8) & 0xff)} ${toHex(val & 0xff)}`;
  }
  if (cmd === '010D') return `41 0D ${toHex(state.speedKmh)}`;
  if (cmd === '0110') {
    const val = Math.round(state.mafGs * 100);
    return `41 10 ${toHex((val >> 8) & 0xff)} ${toHex(val & 0xff)}`;
  }
  if (cmd === '0111') return `41 11 ${toHex((state.throttlePct * 255) / 100)}`;
  if (cmd === '0114') return `41 14 ${toHex(state.o2B1S1V / 0.005)} 80`;
  if (cmd === '0115') return `41 15 ${toHex(state.o2B1S2V / 0.005)} 80`;
  if (cmd === '0142') {
    const mv = Math.round(state.batteryV * 1000);
    return `41 42 ${toHex((mv >> 8) & 0xff)} ${toHex(mv & 0xff)}`;
  }

  // DTC Modes
  if (cmd === '03') return encodeDtcModeResponse('43', state.confirmedDtcs);
  if (cmd === '07') return encodeDtcModeResponse('47', state.pendingDtcs);
  if (cmd === '0A') return encodeDtcModeResponse('4A', state.permanentDtcs);

  if (cmd === '04') {
    onClearDtcs?.();
    return '44';
  }

  // VIN
  if (cmd === '0902') {
    return encodeVinIso15765(state.vin);
  }

  // Freeze Frame Mode 02
  if (cmd.startsWith('02')) {
    const firstCode = state.confirmedDtcs[0] || state.pendingDtcs[0];
    if (!firstCode) return 'NO DATA';
    if (cmd === '020200') {
      const pair = encodeDtcBytes(firstCode);
      return pair ? `42 02 00 ${pair[0]} ${pair[1]}` : 'NO DATA';
    }
    if (cmd === '020500') return `42 05 00 ${toHex(state.coolantTempC + 40)}`;
    if (cmd === '020C00') {
      const val = Math.round(state.rpm * 4);
      return `42 0C 00 ${toHex((val >> 8) & 0xff)} ${toHex(val & 0xff)}`;
    }
    if (cmd === '020D00') return `42 0D 00 ${toHex(state.speedKmh)}`;
    if (cmd === '020400') return `42 04 00 ${toHex((35 * 255) / 100)}`;
    if (cmd === '020600') return `42 06 00 ${toHex(((state.stftPct + 100) * 128) / 100)}`;
    if (cmd === '020700') return `42 07 00 ${toHex(((state.ltftPct + 100) * 128) / 100)}`;
    if (cmd === '020B00') return `42 0B 00 ${toHex(state.mapKpa)}`;
    if (cmd === '021000') {
      const val = Math.round(state.mafGs * 100);
      return `42 10 00 ${toHex((val >> 8) & 0xff)} ${toHex(val & 0xff)}`;
    }
    if (cmd === '021100') return `42 11 00 ${toHex((state.throttlePct * 255) / 100)}`;
    return 'NO DATA';
  }

  return 'NO DATA';
}
