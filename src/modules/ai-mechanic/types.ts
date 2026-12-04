export type ObdConnectionType = 'bluetooth_spp' | 'ble' | 'serial' | 'wifi' | 'relay' | 'manual';

export interface ProtocolInfo {
  protocolName: string;
  adapterVersion: string;
  adapterDescription?: string;
  ecuName?: string;
  ecuResponding: boolean;
  supportedPidsCount: number;
  supportedPids: Record<string, boolean>;
  voltageStr?: string;
}

export interface VehicleInfo {
  vin: string;
  brand: string;
  model: string;
  year: string;
  engine: string;
  fuelType: string;
  mileage: string;
  wilaya: string;
  vinDecodedNote?: string;
}

export type DtcCategory = 'confirmed' | 'pending' | 'permanent';

export interface DtcDefinition {
  code: string;
  titleAr: string;
  titleDarija: string;
  titleFr: string;
  system: string;
  manufacturer?: string;
  severityDefault: 1 | 2 | 3 | 4;
  commonCauses: string[];
  relatedParts: string[];
  notes?: string;
  isCustom?: boolean;
}

export interface ScannedDtc {
  code: string;
  category: DtcCategory;
  source: 'obd' | 'manual';
  definition: DtcDefinition;
}

export interface FreezeFrameData {
  dtcCode: string | null;
  coolantTempC: number | null;
  rpm: number | null;
  speedKmh: number | null;
  engineLoadPct: number | null;
  stftPct: number | null;
  ltftPct: number | null;
  mapKpa: number | null;
  mafGs: number | null;
  throttlePct: number | null;
  capturedAt: string;
}

export interface LiveTelemetryPoint {
  timestamp: number;
  timeLabel: string;
  coolantTempC: number | null;
  rpm: number | null;
  speedKmh: number | null;
  engineLoadPct: number | null;
  mafGs: number | null;
  mapKpa: number | null;
  stftPct: number | null;
  ltftPct: number | null;
  o2B1S1V: number | null;
  o2B1S2V: number | null;
  batteryV: number | null;
  throttlePct: number | null;
}

export interface ObdConnectionTestReport {
  deviceTypeLabel: string;
  deviceName: string;
  connectionState: 'connected' | 'reconnecting' | 'disconnected' | 'failed';
  latencyMs: number | null;
  transferSpeedBps: number | null;
  elmInitialized: boolean;
  elmVersion: string;
  ecuReadSuccess: boolean;
  ecuSummary: string;
  protocolName: string;
  supportedPidsCount: number;
  vinDetected: string;
  dtcReadSuccess: boolean;
  dtcCounts: {
    confirmed: number;
    pending: number;
    permanent: number;
  };
  liveSnapshot: LiveTelemetryPoint | null;
  errorMessage?: string;
  testedAt: string;
}

export interface GlossaryTerm {
  id: string;
  darija: string;
  arabicName: string;
  frenchTechnical: string;
  wilayaVariants: Record<string, string>;
  relatedSystems: string[];
  obdPids: string[];
  notes: string;
  isCustom?: boolean;
}

export type PartQuality = 'original' | 'aftermarket' | 'casse';

export interface PartPriceEntry {
  id: string;
  make: string;
  model: string;
  yearRange: string;
  engine: string;
  partNameAr: string;
  partNameDarija: string;
  partNameFr: string;
  quality: PartQuality;
  wilaya: string;
  minPriceDzd: number;
  maxPriceDzd: number;
  avgPriceDzd: number;
  laborMinDzd: number;
  laborMaxDzd: number;
  updatedAt: string;
  isCustom?: boolean;
}

export interface ProbableCause {
  cause: string;
  probability: number;
  note: string;
}

export interface AiDtcDiagnosis {
  code: string;
  codeCategory: string;
  faultName: string;
  darijaExplanation: string;
  arabicExplanation: string;
  frenchExplanation: string;
  probableCauses: ProbableCause[];
  partsToCheck: string[];
  confirmationTests: string[];
  proposedFix: string;
  severityLevel: 1 | 2 | 3 | 4;
  driveSafety: 'safe' | 'caution' | 'stop_immediately' | string;
  driveSafetyNote: string;
  partsCostText: string;
  laborCostText: string;
  repairDuration: string;
  confidencePercent: number;
  confidenceDisclaimer: string;
  pricingNote: string;
}

export interface AiDiagnosticReport {
  overallVerdictDarija: string;
  overallVerdictArabic: string;
  overallVerdictFrench: string;
  confirmedVsProbabilitiesNote: string;
  mechanicalLimitationsNote: string;
  diagnoses: AiDtcDiagnosis[];
}

export interface DiagnosticSession {
  id: string;
  createdAt: string;
  connectionType: ObdConnectionType;
  protocol: ProtocolInfo | null;
  vehicle: VehicleInfo;
  confirmedDtcs: ScannedDtc[];
  pendingDtcs: ScannedDtc[];
  permanentDtcs: ScannedDtc[];
  freezeFrame: FreezeFrameData | null;
  telemetryHistory: LiveTelemetryPoint[];
  aiReport: AiDiagnosticReport | null;
}
