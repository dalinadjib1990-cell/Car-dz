import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bluetooth,
  Wifi,
  Usb,
  Keyboard,
  Car,
  Scan,
  Bot,
  FileText,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  Loader2,
  Trash2,
  Plus,
  Wrench,
  Clock,
  Coins,
  Gauge,
  Save,
  Unplug,
  ArrowLeft,
  ArrowRight,
  LineChart as LineChartIcon,
  Database,
  Play,
  ExternalLink,
  Copy,
  Radio,
  Smartphone,
  RefreshCw,
} from 'lucide-react';
import {
  AiDiagnosticReport,
  DiagnosticSession,
  DtcCategory,
  FreezeFrameData,
  LiveTelemetryPoint,
  ObdConnectionTestReport,
  ObdConnectionType,
  ProtocolInfo,
  ScannedDtc,
  VehicleInfo,
} from './types';
import {
  Elm327Transport,
  NativeBluetoothSppTransport,
  NativeWifiTcpTransport,
  WebSerialElm327Transport,
  RelayElm327Transport,
  getBrowserTransportCapabilities,
  getNativePairedBluetoothDevices,
} from './obd/elm327Transports';
import type { BluetoothClassicDevice } from '../../services/obd/nativeBridge';
import type { NativeAwareElm327Transport } from '../../services/obd/obdDeviceManager';
import {
  initializeElm327Adapter,
  readVinFromEcu,
  scanAllDtcCategories,
  readFreezeFrameSnapshot,
  pollLiveTelemetryTick,
  clearDtcCodesConfirmed,
  runObdConnectionDiagnostics,
} from './obd/elm327Session';
import { resolveDtcDefinition } from './data/dtcDatabase';
import { loadGlossary } from './data/glossaryDatabase';
import { findMatchingPrices } from './data/pricingDatabase';
import {
  loadSavedDiagnosticSessions,
  saveDiagnosticSession,
  deleteDiagnosticSession,
} from './data/sessionHistory';
import TelemetryChartsPanel from './components/TelemetryChartsPanel';
import DatabasesPanel from './components/DatabasesPanel';
import PrintableReportModal from './components/PrintableReportModal';
import SecondPhoneLinkPanel from './components/SecondPhoneLinkPanel';
import ConnectionTestPanel from './components/ConnectionTestPanel';
import {
  resolveApiUrl,
  getConfiguredApiBaseUrl,
  setConfiguredApiBaseUrl,
} from '../../utils/apiUrl';
import { BRANDS, WILAYAS } from '../../constants/data';
import { toast } from 'sonner';
import { cn } from '../../lib/utils';

type WorkspaceTab = 'wizard' | 'connection_test' | 'telemetry' | 'databases';
type WizardStep = 1 | 2 | 3 | 4 | 5 | 6;

const STEP_LABELS: { step: WizardStep; title: string }[] = [
  { step: 1, title: 'الاتصال بـ OBD2' },
  { step: 2, title: 'بيانات السيارة / VIN' },
  { step: 3, title: 'فحص البروتوكول والأعطال' },
  { step: 4, title: 'عرض النتائج والأكواد' },
  { step: 5, title: 'تحليل AI ثلاثي اللغات' },
  { step: 6, title: 'الحفظ والتقرير PDF' },
];

const SEVERITY_CONFIG: Record<number, { label: string; cls: string }> = {
  1: { label: 'درجة 1/4 · بسيط', cls: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35' },
  2: { label: 'درجة 2/4 · متوسط', cls: 'text-amber-300 bg-amber-500/15 border-amber-500/35' },
  3: { label: 'درجة 3/4 · مرتفع', cls: 'text-orange-300 bg-orange-500/15 border-orange-500/35' },
  4: { label: 'درجة 4/4 · خطير / توقف', cls: 'text-rose-300 bg-rose-500/20 border-rose-500/45' },
};

const DRIVE_SAFETY_BADGES: Record<string, { label: string; cls: string }> = {
  safe: { label: 'يمكن مواصلة القيادة حتى الورشة', cls: 'text-emerald-300' },
  caution: { label: 'قيادة محدودة بحذر شديد', cls: 'text-amber-300' },
  stop_immediately: { label: 'توقف عن القيادة فوراً', cls: 'text-rose-300' },
};

export default function AiMechanicPage() {
  const wizardTopRef = useRef<HTMLDivElement>(null);
  const transportRef = useRef<Elm327Transport | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);

  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('wizard');
  const [step, setStep] = useState<WizardStep>(1);

  // Connection State
  const [connectionType, setConnectionType] = useState<ObdConnectionType>('manual');
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [deviceLabel, setDeviceLabel] = useState<string>('');
  const [pairedBtDevices, setPairedBtDevices] = useState<BluetoothClassicDevice[]>([]);
  const [selectedBtAddress, setSelectedBtAddress] = useState<string>('');
  const [loadingPairedBt, setLoadingPairedBt] = useState(false);
  const [wifiHost, setWifiHost] = useState('192.168.0.10');
  const [wifiPort, setWifiPort] = useState('35000');
  const [relayCodeInput, setRelayCodeInput] = useState('');
  const [showSecondPhoneHost, setShowSecondPhoneHost] = useState(false);
  const [serialBaud, setSerialBaud] = useState<number>(38400);
  const [protocol, setProtocol] = useState<ProtocolInfo | null>(null);
  const [connectionTestReport, setConnectionTestReport] = useState<ObdConnectionTestReport | null>(null);
  const [isRunningConnectionTest, setIsRunningConnectionTest] = useState(false);
  const [apkBackendUrl, setApkBackendUrl] = useState<string>(() => getConfiguredApiBaseUrl());

  // Vehicle State
  const [vehicle, setVehicle] = useState<VehicleInfo>({
    vin: '',
    brand: 'Renault',
    model: 'Clio 4',
    year: '2017',
    engine: '1.5 dCi',
    fuelType: 'ديزل',
    mileage: '165000',
    wilaya: 'الجزائر العاصمة',
    vinDecodedNote: '',
  });
  const [readingVin, setReadingVin] = useState(false);

  // Scan & Results State
  const [isScanning, setIsScanning] = useState(false);
  const [scanLog, setScanLog] = useState<string[]>([]);
  const [confirmedDtcs, setConfirmedDtcs] = useState<ScannedDtc[]>([]);
  const [pendingDtcs, setPendingDtcs] = useState<ScannedDtc[]>([]);
  const [permanentDtcs, setPermanentDtcs] = useState<ScannedDtc[]>([]);
  const [freezeFrame, setFreezeFrame] = useState<FreezeFrameData | null>(null);
  const [manualDtcInput, setManualDtcInput] = useState('');
  const [manualDtcCategory, setManualDtcCategory] = useState<DtcCategory>('confirmed');

  // Clear DTCs Safety Modal State
  const [showClearModal, setShowClearModal] = useState(false);
  const [clearAckChecked, setClearAckChecked] = useState(false);
  const [isClearingDtcs, setIsClearingDtcs] = useState(false);

  // Live Telemetry State
  const [livePoints, setLivePoints] = useState<LiveTelemetryPoint[]>([]);
  const [isPolling, setIsPolling] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const isPausedRef = useRef(false);
  isPausedRef.current = isPaused;

  // AI Diagnosis State
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiReport, setAiReport] = useState<AiDiagnosticReport | null>(null);

  // History & PDF Modal State
  const [savedSessions, setSavedSessions] = useState<DiagnosticSession[]>(() =>
    loadSavedDiagnosticSessions()
  );
  const [activeHistorySession, setActiveHistorySession] = useState<DiagnosticSession | null>(null);
  const [showPrintModal, setShowPrintModal] = useState(false);

  const capabilities = useMemo(() => getBrowserTransportCapabilities(), []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
      transportRef.current?.disconnect().catch(() => {});
    };
  }, []);

  const stopPollingLoop = () => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    setIsPolling(false);
  };

  const startPollingLoop = (transport: Elm327Transport, proto: ProtocolInfo) => {
    stopPollingLoop();
    if (!proto.ecuResponding) return;
    setIsPolling(true);

    const tick = async () => {
      if (!isMountedRef.current || !transport.isConnected()) {
        setIsPolling(false);
        return;
      }
      if (!isPausedRef.current) {
        try {
          const point = await pollLiveTelemetryTick(transport, proto.supportedPids);
          if (isMountedRef.current) {
            setLivePoints(prev => [...prev.slice(-240), point]);
          }
        } catch {}
      }
      if (isMountedRef.current && transport.isConnected()) {
        pollTimerRef.current = setTimeout(tick, 1800);
      }
    };

    pollTimerRef.current = setTimeout(tick, 600);
  };

  const handleDisconnect = async () => {
    stopPollingLoop();
    try {
      await transportRef.current?.disconnect();
    } catch {}
    transportRef.current = null;
    setIsConnected(false);
    setProtocol(null);
    setDeviceLabel('');
    toast.info('تم قطع الاتصال بجهاز OBD2');
  };

  const handleUnexpectedHardwareDisconnect = (reason: string) => {
    if (!isMountedRef.current) return;
    stopPollingLoop();
    setIsConnected(false);
    setConnectionError(reason);
    setConnectionTestReport(prev =>
      prev ? { ...prev, connectionState: 'disconnected', errorMessage: reason } : prev
    );
    toast.error(reason);
  };

  const executeConnectionTest = async (transport: Elm327Transport) => {
    setIsRunningConnectionTest(true);
    try {
      const getMetrics =
        typeof (transport as NativeAwareElm327Transport).getMetrics === 'function'
          ? () => (transport as NativeAwareElm327Transport).getMetrics()
          : undefined;
      const result = await runObdConnectionDiagnostics(transport, getMetrics);
      setConnectionTestReport(result.report);
      if (result.protocol) setProtocol(result.protocol);
      if (result.dtcs) {
        setConfirmedDtcs(result.dtcs.confirmed);
        setPendingDtcs(result.dtcs.pending);
        setPermanentDtcs(result.dtcs.permanent);
      }
      if (result.snapshot) {
        setLivePoints(prev => [...prev.slice(-240), result.snapshot!]);
      }
      if (result.vinInfo.vin) {
        setVehicle(prev => ({
          ...prev,
          vin: result.vinInfo.vin,
          brand: result.vinInfo.detectedBrand || prev.brand,
          year: result.vinInfo.detectedYear || prev.year,
          vinDecodedNote:
            result.vinInfo.decodedNote ||
            (result.vinInfo.detectedBrand
              ? `تم التعرف تلقائياً عبر VIN (${result.vinInfo.detectedBrand}${result.vinInfo.detectedYear ? ` · ${result.vinInfo.detectedYear}` : ''})`
              : 'تمت قراءة VIN من وحدة التحكم'),
        }));
      }
      return result;
    } finally {
      setIsRunningConnectionTest(false);
    }
  };

  const connectWithTransport = async (transport: Elm327Transport) => {
    setIsConnecting(true);
    setConnectionError(null);
    try {
      if (transportRef.current) {
        await handleDisconnect();
      }
      await transport.connect();
      transportRef.current = transport;
      setConnectionType(transport.type);
      setDeviceLabel(transport.deviceLabel);
      setIsConnected(true);

      const diag = await executeConnectionTest(transport);
      if (!diag.report.ecuReadSuccess || !diag.protocol) {
        throw new Error(
          diag.report.errorMessage ||
            'تم فتح الاتصال بالقطعة لكن فشلت قراءة وحدة التحكم ECU. تأكد من فتح السويتش (Contact ON).'
        );
      }

      toast.success(`تم الاتصال الحقيقي بنجاح: ${diag.protocol.protocolName}`);
      startPollingLoop(transport, diag.protocol);
      setWorkspaceTab('connection_test');
    } catch (err: any) {
      const msg = err?.message || 'تعذر الاتصال بقطعة OBD2 أو بوحدة التحكم.';
      setConnectionError(msg);
      setIsConnected(false);
      setConnectionTestReport(prev =>
        prev
          ? { ...prev, connectionState: 'failed', errorMessage: msg }
          : {
              deviceTypeLabel: transport.type === 'bluetooth_spp' ? 'Bluetooth Classic SPP (RFCOMM)' : transport.type === 'wifi' ? 'Wi-Fi ELM327 (TCP Socket)' : transport.type,
              deviceName: transport.deviceLabel,
              connectionState: 'failed',
              latencyMs: null,
              transferSpeedBps: null,
              elmInitialized: false,
              elmVersion: 'غير متصل',
              ecuReadSuccess: false,
              ecuSummary: 'تعذر الوصول لوحدة التحكم ECU',
              protocolName: 'غير متاح',
              supportedPidsCount: 0,
              vinDetected: '',
              dtcReadSuccess: false,
              dtcCounts: { confirmed: 0, pending: 0, permanent: 0 },
              liveSnapshot: null,
              errorMessage: msg,
              testedAt: new Date().toISOString(),
            }
      );
      toast.error(msg);
      await transport.disconnect().catch(() => {});
      transportRef.current = null;
    } finally {
      setIsConnecting(false);
    }
  };

  const handleLoadPairedBluetooth = async () => {
    setLoadingPairedBt(true);
    setConnectionError(null);
    try {
      const list = await getNativePairedBluetoothDevices();
      setPairedBtDevices(list);
      if (list.length > 0 && !selectedBtAddress) {
        const preferred = list.find(d => d.isLikelyObd) || list[0];
        setSelectedBtAddress(preferred.address);
      }
      if (list.length === 0) {
        toast.info('لا توجد أجهزة مقترنة. اقترن بجهاز OBDII في إعدادات البلوتوث بالهاتف أولاً.');
      }
    } catch (err: any) {
      const msg = err?.message || 'تعذر جلب أجهزة Bluetooth Classic المقترنة.';
      setConnectionError(msg);
      toast.error(msg);
    } finally {
      setLoadingPairedBt(false);
    }
  };

  const handleConnectBluetoothSpp = () => {
    const dev = pairedBtDevices.find(d => d.address === selectedBtAddress);
    return connectWithTransport(
      new NativeBluetoothSppTransport(selectedBtAddress, dev?.name, {
        autoReconnect: true,
        onDisconnect: handleUnexpectedHardwareDisconnect,
      })
    );
  };

  const handleConnectSerial = () => connectWithTransport(new WebSerialElm327Transport(serialBaud));

  const handleConnectWifi = () => {
    const portNum = Number(wifiPort) || 35000;
    return connectWithTransport(
      new NativeWifiTcpTransport(wifiHost.trim(), portNum, {
        autoReconnect: true,
        onDisconnect: handleUnexpectedHardwareDisconnect,
      })
    );
  };

  const handleConnectRelay = () => connectWithTransport(new RelayElm327Transport(relayCodeInput));

  const handleReconnectActive = async () => {
    const t = transportRef.current as NativeAwareElm327Transport | null;
    if (t?.reconnect) {
      setIsRunningConnectionTest(true);
      try {
        await t.reconnect();
        setIsConnected(true);
        setConnectionError(null);
        await executeConnectionTest(t);
        toast.success('تمت إعادة الاتصال بالجهاز بنجاح');
      } catch (err: any) {
        toast.error(err?.message || 'فشلت إعادة الاتصال');
      } finally {
        setIsRunningConnectionTest(false);
      }
    } else if (connectionType === 'bluetooth_spp' && selectedBtAddress) {
      await handleConnectBluetoothSpp();
    } else if (connectionType === 'wifi') {
      await handleConnectWifi();
    }
  };

  const handleUseManualMode = () => {
    setConnectionType('manual');
    setIsConnected(false);
    setProtocol(null);
    setConnectionError(null);
    setStep(2);
  };

  const handleReadVinButton = async () => {
    if (!transportRef.current?.isConnected()) {
      toast.error('اتصل بقطعة OBD2 أولاً لقراءة رقم VIN مباشرة من ECU');
      return;
    }
    setReadingVin(true);
    try {
      const info = await readVinFromEcu(transportRef.current);
      if (!info.vin) {
        toast.info('وحدة التحكم في هذه السيارة لم ترجع رقم VIN عبر Mode 09 02 — أدخله أو اختر السيارة يدوياً.');
      } else {
        setVehicle(prev => ({
          ...prev,
          vin: info.vin,
          brand: info.detectedBrand || prev.brand,
          year: info.detectedYear || prev.year,
          vinDecodedNote:
            info.decodedNote ||
            (info.detectedBrand
              ? `تم فك VIN: ${info.detectedBrand} ${info.detectedYear || ''}`
              : 'تمت قراءة VIN'),
        }));
        toast.success(`تمت قراءة VIN: ${info.vin}`);
      }
    } finally {
      setReadingVin(false);
    }
  };

  const handleRunFullScan = async () => {
    setIsScanning(true);
    setScanLog([]);
    const appendLog = (msg: string) => setScanLog(prev => [...prev, msg]);

    try {
      if (transportRef.current?.isConnected()) {
        // Pause background polling cleanly while running diagnostic modes
        const prevPaused = isPausedRef.current;
        isPausedRef.current = true;

        appendLog('1/4 · التحقق من البروتوكول والاتصال بوحدة التحكم (ECU)...');
        const proto = await initializeElm327Adapter(transportRef.current);
        setProtocol(proto);
        appendLog(`✓ البروتوكول: ${proto.protocolName} (${proto.supportedPidsCount} PID مدعوم)`);

        appendLog('2/4 · قراءة أكواد الأعطال المؤكدة (03)، المعلقة (07)، والدائمة (0A)...');
        const dtcResult = await scanAllDtcCategories(transportRef.current);
        setConfirmedDtcs(dtcResult.confirmed);
        setPendingDtcs(dtcResult.pending);
        setPermanentDtcs(dtcResult.permanent);
        appendLog(
          `✓ تم الفحص: ${dtcResult.confirmed.length} مؤكد · ${dtcResult.pending.length} معلق · ${dtcResult.permanent.length} دائم`
        );

        appendLog('3/4 · فحص إطار التجميد Freeze Frame (Mode 02)...');
        const ff = await readFreezeFrameSnapshot(transportRef.current);
        setFreezeFrame(ff);
        appendLog(ff ? `✓ تم حفظ Freeze Frame للكود ${ff.dtcCode}` : '• لا يوجد Freeze Frame مسجل حالياً');

        appendLog('4/4 · التقاط عينة حية من حساسات المحرك...');
        const tick = await pollLiveTelemetryTick(transportRef.current, proto.supportedPids);
        setLivePoints(prev => [...prev.slice(-240), tick]);

        isPausedRef.current = prevPaused;
        toast.success('اكتمل الفحص الإلكتروني الشامل بنجاح');
        setStep(4);
      } else {
        appendLog('وضع الفحص اليدوي مفعّل (بدون جهاز OBD2 متصل).');
        appendLog('أضف أكواد الأعطال المقروءة مسبقاً في الخطوة 4 ثم شغّل الذكاء الاصطناعي.');
        setStep(4);
      }
    } catch (err: any) {
      toast.error(err?.message || 'حدث خطأ أثناء الفحص');
      appendLog(`✕ خطأ: ${err?.message || 'فشل الفحص'}`);
    } finally {
      setIsScanning(false);
    }
  };

  const handleAddManualDtc = (e?: React.FormEvent, overrideCode?: string) => {
    if (e) e.preventDefault();
    const raw = (overrideCode ?? manualDtcInput).trim().toUpperCase();
    if (!/^[PCBU][0-9A-F]{4}$/.test(raw)) {
      toast.error('صيغة الكود غير صحيحة. مثال صحيح: P0420 أو P0301 أو U0100');
      return;
    }

    const newItem: ScannedDtc = {
      code: raw,
      category: manualDtcCategory,
      source: 'manual',
      definition: resolveDtcDefinition(raw),
    };

    const addUnique = (arr: ScannedDtc[]) =>
      arr.some(x => x.code === raw) ? arr : [newItem, ...arr];

    if (manualDtcCategory === 'confirmed') setConfirmedDtcs(addUnique);
    else if (manualDtcCategory === 'pending') setPendingDtcs(addUnique);
    else setPermanentDtcs(addUnique);

    if (!overrideCode) setManualDtcInput('');
    toast.success(`تمت إضافة الكود ${raw}`);
  };

  const removeDtc = (code: string, category: DtcCategory) => {
    if (category === 'confirmed') setConfirmedDtcs(prev => prev.filter(d => d.code !== code));
    else if (category === 'pending') setPendingDtcs(prev => prev.filter(d => d.code !== code));
    else setPermanentDtcs(prev => prev.filter(d => d.code !== code));
  };

  const handleConfirmClearDtcs = async () => {
    if (!clearAckChecked) return;
    if (!transportRef.current?.isConnected()) {
      toast.error('يجب أن يكون جهاز OBD2 متصلاً بالسيارة لمسح الذاكرة (Mode 04)');
      return;
    }
    setIsClearingDtcs(true);
    try {
      await clearDtcCodesConfirmed(transportRef.current);
      setConfirmedDtcs([]);
      setPendingDtcs([]);
      setFreezeFrame(null);
      setShowClearModal(false);
      setClearAckChecked(false);
      toast.success('تم إرسال أمر المسح (Mode 04). قد تبقى الأكواد الدائمة (0A) حتى تكتمل دورة القيادة.');
    } catch (err: any) {
      toast.error(err?.message || 'تعذر مسح الأكواد');
    } finally {
      setIsClearingDtcs(false);
    }
  };

  const handleRunAiDiagnosis = async () => {
    const totalCount = confirmedDtcs.length + pendingDtcs.length + permanentDtcs.length;
    const latestPoint = livePoints.length > 0 ? livePoints[livePoints.length - 1] : null;
    const hasRealEcuData = Boolean(protocol?.ecuResponding && latestPoint);

    if (totalCount === 0 && !hasRealEcuData) {
      toast.error('لا توجد أكواد أعطال أو بيانات ECU حقيقية لتحليلها. اتصل بالسيارة أو أضف كوداً يدوياً أولاً.');
      return;
    }

    setAiLoading(true);
    setAiError(null);
    setWorkspaceTab('wizard');
    setStep(5);

    try {
      const glossaryTerms = loadGlossary();
      const pricingMatches = findMatchingPrices(
        vehicle.brand,
        vehicle.model,
        vehicle.engine,
        vehicle.wilaya
      );

      const response = await fetch(resolveApiUrl('/api/gemini/mechanic-diagnose'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicle,
          protocolInfo: protocol,
          confirmedDtcs: confirmedDtcs.map(d => ({
            code: d.code,
            titleDarija: d.definition.titleDarija,
            titleAr: d.definition.titleAr,
            system: d.definition.system,
          })),
          pendingDtcs: pendingDtcs.map(d => ({
            code: d.code,
            titleDarija: d.definition.titleDarija,
            system: d.definition.system,
          })),
          permanentDtcs: permanentDtcs.map(d => ({
            code: d.code,
            titleDarija: d.definition.titleDarija,
            system: d.definition.system,
          })),
          freezeFrame,
          liveSnapshot: latestPoint,
          glossaryTerms,
          pricingMatches,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const msg = data.error || 'تعذر إتمام التحليل الذكي حالياً.';
        setAiError(msg);
        toast.error(msg);
        return;
      }

      setAiReport(data);
      toast.success('اكتمل التقرير الذكي ثلاثي اللغات بناءً على البيانات الحقيقية');
    } catch {
      const msg = 'تعذر الاتصال بخادم التحليل الذكي. تأكد من الإنترنت وحاول مجدداً.';
      setAiError(msg);
      toast.error(msg);
    } finally {
      setAiLoading(false);
    }
  };

  const buildCurrentSessionObject = (): DiagnosticSession => ({
    id: `diag_${Date.now()}`,
    createdAt: new Date().toISOString(),
    connectionType,
    protocol,
    vehicle,
    confirmedDtcs,
    pendingDtcs,
    permanentDtcs,
    freezeFrame,
    telemetryHistory: livePoints,
    aiReport,
  });

  const handleSaveCurrentSession = () => {
    const sess = buildCurrentSessionObject();
    const updated = saveDiagnosticSession(sess);
    setSavedSessions(updated);
    toast.success('تم حفظ جلسة التشخيص والمنحنيات في السجل بنجاح');
  };

  const currentSessionForReport = activeHistorySession || buildCurrentSessionObject();

  const totalDtcsCount = confirmedDtcs.length + pendingDtcs.length + permanentDtcs.length;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 sm:py-10 space-y-6" dir="rtl">
      {/* Module Hero Header */}
      <div className="glass-card border border-cyan-500/25 bg-gradient-to-l from-[#0a1322]/95 via-[#0b1826]/95 to-[#08121b]/95 p-6 sm:p-8 shadow-2xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-black text-cyan-300">
              <Activity size={16} />
              <span>AI MECHANIC DZ</span>
              <span className="text-white/30">·</span>
              <span className="text-emerald-300">تشخيص OBD-II ذكي بثلاث لغات (دارجة · فصحى · فرنسية)</span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
              نظام التشخيص الذكي للسيارات
            </h1>

            <p className="text-sm text-slate-300 leading-relaxed">
              اتصل مباشرة بأجهزة <strong className="text-white">ELM327</strong> الحقيقية عبر تطبيق Android الهجين (Capacitor Native) باستخدام <strong className="text-white">Bluetooth Classic SPP (RFCOMM)</strong> أو <strong className="text-white">Wi-Fi TCP Socket</strong>، وافحص وحدة التحكم ECU والحساسات والأكواد ثم مرّر البيانات الحقيقية إلى التحليل الذكي في Car DZ.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setWorkspaceTab('wizard');
                setStep(1);
                wizardTopRef.current?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="px-7 py-4 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-base shadow-[0_0_25px_rgba(34,211,238,0.3)] transition-all active:scale-95 flex items-center justify-center gap-2.5 whitespace-nowrap"
            >
              <Play size={18} fill="currentColor" />
              ابدأ فحص سيارتك
            </button>

            <div className="text-xs font-bold text-slate-300 text-center tabular-nums">
              {isConnected ? (
                <span className="text-emerald-300">متصل: {deviceLabel}</span>
              ) : (
                <span>
                  {capabilities.isNativeAndroid
                    ? 'بيئة Android APK الأصلية مفعلة (RFCOMM + TCP)'
                    : 'واجهة الويب Vercel · للاتصال المباشر استخدم Capacitor APK'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Workspace Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setWorkspaceTab('wizard')}
              className={cn(
                'px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 border transition-colors',
                workspaceTab === 'wizard'
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                  : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
              )}
            >
              <Scan size={16} />
              الفحص الموجه (6 خطوات)
            </button>

            <button
              type="button"
              onClick={() => setWorkspaceTab('connection_test')}
              className={cn(
                'px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 border transition-colors',
                workspaceTab === 'connection_test'
                  ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                  : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
              )}
            >
              <Activity size={16} />
              اختبار الاتصال {connectionTestReport?.ecuReadSuccess ? '✓' : ''}
            </button>

            <button
              type="button"
              onClick={() => setWorkspaceTab('telemetry')}
              className={cn(
                'px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 border transition-colors',
                workspaceTab === 'telemetry'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
              )}
            >
              <LineChartIcon size={16} />
              البيانات الحية والسجل ({livePoints.length})
            </button>

            <button
              type="button"
              onClick={() => setWorkspaceTab('databases')}
              className={cn(
                'px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 border transition-colors',
                workspaceTab === 'databases'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
              )}
            >
              <Database size={16} />
              الأكواد والقاموس والأسعار
            </button>
          </div>

          {isConnected && (
            <button
              type="button"
              onClick={handleDisconnect}
              className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold flex items-center gap-1.5"
            >
              <Unplug size={15} />
              قطع الاتصال بـ OBD2
            </button>
          )}
        </div>
      </div>

      {/* === TAB 1: 6-STEP GUIDED WIZARD === */}
      {workspaceTab === 'wizard' && (
        <div ref={wizardTopRef} className="space-y-6">
          {/* Stepper Bar */}
          <div className="glass-card p-3 sm:p-4 border border-white/10 bg-[#0b111c]/85 overflow-x-auto no-scrollbar">
            <div className="flex items-center justify-between gap-2 min-w-[680px]">
              {STEP_LABELS.map(item => {
                const isActive = step === item.step;
                const isDone = step > item.step;
                return (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => setStep(item.step)}
                    className={cn(
                      'flex-1 flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-black transition-all',
                      isActive
                        ? 'bg-cyan-500/20 border-cyan-500/45 text-cyan-300'
                        : isDone
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                    )}
                  >
                    <span
                      className={cn(
                        'w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-black shrink-0 tabular-nums',
                        isActive
                          ? 'bg-cyan-400 text-slate-950'
                          : isDone
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-white/10 text-slate-300'
                      )}
                    >
                      {item.step}
                    </span>
                    <span className="truncate">{item.title}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 1: OBD2 CONNECTION */}
          {step === 1 && (
            <div className="glass-card p-6 border border-white/10 bg-[#0b111c]/90 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-xl font-black text-white">الخطوة 1: الاتصال بجهاز OBD2 (ELM327)</h2>
                  <p className="text-xs sm:text-sm text-slate-300">
                    {capabilities.isNativeAndroid
                      ? 'أنت تعمل الآن داخل تطبيق Android APK الهجين (Capacitor) — يمكنك الاتصال مباشرة عبر Bluetooth Classic SPP (RFCOMM) أو Wi-Fi ELM327 (192.168.0.10:35000).'
                      : 'في متصفح الويب (Vercel)، لا يمكن فتح Bluetooth Classic SPP أو TCP Socket محلي نحو 192.168.0.10:35000. للاتصال المباشر بالقطعة استخدم تطبيق Android APK المبني عبر Capacitor، أو استخدم الإدخال اليدوي / كود الربط.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSecondPhoneHost(s => !s)}
                  className="px-4 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/35 text-xs font-black flex items-center gap-2 self-start sm:self-auto"
                >
                  <Smartphone size={16} />
                  {showSecondPhoneHost ? 'إخفاء وضع الهاتف الثاني' : 'تشغيل هذا الجهاز كمرسل (هاتف 2 للاختبار)'}
                </button>
              </div>

              {/* Honest Architecture Notice on Vercel Web Browser */}
              {!capabilities.isNativeAndroid && (
                <div className="rounded-2xl border border-amber-500/40 bg-amber-950/25 p-4 space-y-2">
                  <div className="flex items-start gap-2.5 text-xs sm:text-sm text-amber-100">
                    <AlertTriangle size={18} className="shrink-0 mt-0.5 text-amber-400" />
                    <div className="space-y-1">
                      <p className="font-black text-amber-300">
                        توضيح تقني مهم لمستخدمي متصفح Android Chrome و Vercel
                      </p>
                      <p className="text-xs text-slate-200 leading-relaxed">
                        متصفح Android Chrome لا يدعم <strong>Bluetooth Classic SPP (RFCOMM)</strong>، كما أن صفحة الويب المنشورة على <strong>Vercel</strong> لا يمكنها فتح <strong>TCP Socket</strong> نحو العنوان المحلي <code className="font-mono text-amber-300">192.168.0.10:35000</code>. لذلك تم فصل طبقة الاتصال في بنية هجينة باستخدام <strong>Capacitor + Native Android Plugin</strong> (<code className="font-mono text-amber-300">ObdNativePlugin</code>) لتنفيذ الاتصال الحقيقي عند التشغيل بصيغة Android APK.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Optional Vercel Backend URL Config inside Android APK */}
              {capabilities.isCapacitorNative && (
                <div className="rounded-2xl border border-cyan-500/30 bg-cyan-950/20 p-4 space-y-2">
                  <p className="text-xs font-black text-cyan-300">
                    رابط خادم Car DZ على Vercel (لتمرير البيانات الحقيقية للذكاء الاصطناعي من داخل APK)
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2" dir="ltr">
                    <input
                      type="url"
                      value={apkBackendUrl}
                      onChange={e => setApkBackendUrl(e.target.value)}
                      placeholder="https://your-car-dz-app.vercel.app"
                      className="flex-1 bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white font-mono outline-none focus:border-cyan-400"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setConfiguredApiBaseUrl(apkBackendUrl);
                        toast.success('تم حفظ رابط خادم Vercel بنجاح');
                      }}
                      className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black whitespace-nowrap"
                    >
                      حفظ الرابط
                    </button>
                  </div>
                </div>
              )}

              {showSecondPhoneHost && (
                <SecondPhoneLinkPanel onClose={() => setShowSecondPhoneHost(false)} />
              )}

              {connectionError && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-950/35 p-4 text-xs sm:text-sm text-rose-200 font-bold flex items-start gap-2.5">
                  <AlertTriangle size={18} className="shrink-0 mt-0.5 text-rose-400" />
                  <span>{connectionError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* 1. Native Android Bluetooth Classic SPP (RFCOMM) */}
                <div className="rounded-2xl border border-cyan-500/35 bg-white/[0.03] p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center text-cyan-300">
                        <Bluetooth size={20} />
                      </div>
                      <span
                        className={cn(
                          'text-[10px] font-black px-2 py-0.5 rounded-full border',
                          capabilities.bluetoothSppSupported
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                        )}
                      >
                        {capabilities.bluetoothSppSupported ? 'Android APK Native RFCOMM' : 'يتطلب Android APK'}
                      </span>
                    </div>
                    <h3 className="text-base font-black text-white">Bluetooth Classic SPP (RFCOMM)</h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      اتصال RFCOMM أصلي عبر <code className="font-mono text-cyan-300">ObdNativePlugin</code> لقطع ELM327 v1.5 / v2.1 المقترنة في Android (لا يستخدم Web Bluetooth).
                    </p>

                    {capabilities.bluetoothSppSupported ? (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={handleLoadPairedBluetooth}
                          disabled={loadingPairedBt}
                          className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-cyan-200 flex items-center justify-center gap-1.5"
                        >
                          {loadingPairedBt ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                          جلب الأجهزة المقترنة (Android)
                        </button>
                        <select
                          value={selectedBtAddress}
                          onChange={e => setSelectedBtAddress(e.target.value)}
                          className="w-full bg-black/40 border border-white/15 rounded-xl px-2.5 py-2 text-xs text-white"
                          dir="ltr"
                        >
                          <option value="">-- اختر جهاز OBD2 مقترن --</option>
                          {pairedBtDevices.map(dev => (
                            <option key={dev.address} value={dev.address} className="bg-[#0a0a0a]">
                              {dev.isLikelyObd ? '★ ' : ''}{dev.name} ({dev.address})
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <p className="text-[11px] text-amber-300 font-bold">
                        غير متاح في المتصفح — شغّل حزمة Capacitor Android APK للاتصال بجهاز Bluetooth Classic SPP.
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleConnectBluetoothSpp}
                    disabled={isConnecting || (capabilities.bluetoothSppSupported && !selectedBtAddress)}
                    className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 text-xs font-black flex items-center justify-center gap-2"
                  >
                    {isConnecting ? <Loader2 size={15} className="animate-spin" /> : <Bluetooth size={15} />}
                    اتصال Bluetooth Classic SPP
                  </button>
                </div>

                {/* 2. Native Android Wi-Fi ELM327 TCP Socket */}
                <div className="rounded-2xl border border-indigo-500/35 bg-white/[0.03] p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/35 flex items-center justify-center text-indigo-300">
                        <Wifi size={20} />
                      </div>
                      <span
                        className={cn(
                          'text-[10px] font-black px-2 py-0.5 rounded-full border',
                          capabilities.wifiTcpSupported
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                        )}
                      >
                        {capabilities.wifiTcpSupported ? 'Native TCP Socket' : 'يتطلب Android APK'}
                      </span>
                    </div>
                    <h3 className="text-base font-black text-white">Wi-Fi ELM327 (TCP Socket)</h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      مقبس TCP أصلي مربوط بشبكة Wi-Fi على Android للاتصال المباشر بـ <code className="font-mono text-indigo-300">192.168.0.10:35000</code> دون إعاقة من بيانات 4G.
                    </p>
                    <div className="grid grid-cols-3 gap-1.5" dir="ltr">
                      <input
                        type="text"
                        value={wifiHost}
                        onChange={e => setWifiHost(e.target.value)}
                        placeholder="192.168.0.10"
                        className="col-span-2 bg-black/40 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white font-mono"
                      />
                      <input
                        type="text"
                        value={wifiPort}
                        onChange={e => setWifiPort(e.target.value)}
                        placeholder="35000"
                        className="bg-black/40 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white font-mono"
                      />
                    </div>
                    {!capabilities.wifiTcpSupported && (
                      <p className="text-[11px] text-amber-300 font-bold">
                        متصفح الويب على Vercel لا يفتح TCP Socket نحو 192.168.0.10:35000 — استخدم Android APK.
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleConnectWifi}
                    disabled={isConnecting}
                    className="w-full py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-2"
                  >
                    {isConnecting ? <Loader2 size={15} className="animate-spin" /> : <Wifi size={15} />}
                    اتصال Wi-Fi TCP الحقيقي
                  </button>
                </div>

                {/* 3. Cross-Device Live Relay */}
                <div className="rounded-2xl border border-cyan-500/25 bg-cyan-950/15 p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300">
                        <Radio size={20} />
                      </div>
                      <span className="text-[11px] font-black text-emerald-300">ربط شبكي بكود</span>
                    </div>
                    <h3 className="text-base font-black text-white">ربط هاتف ثانٍ أو جسر Wi-Fi (كود)</h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      افتح وضع المرسل على هاتف آخر أو جسر Termux وأدخل الرمز من 6 أرقام لتمرير أوامر ELM327 عبر الخادم.
                    </p>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={relayCodeInput}
                      onChange={e => setRelayCodeInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="أدخل رمز الربط (6 أرقام)"
                      className="w-full bg-black/40 border border-cyan-500/30 rounded-xl px-3 py-2 text-sm text-center text-white font-mono tracking-widest"
                      dir="ltr"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleConnectRelay}
                    disabled={isConnecting || relayCodeInput.length !== 6}
                    className="w-full py-2.5 rounded-xl bg-cyan-500/90 hover:bg-cyan-400 disabled:opacity-45 text-slate-950 text-xs font-black flex items-center justify-center gap-2"
                  >
                    {isConnecting ? <Loader2 size={15} className="animate-spin" /> : <Radio size={15} />}
                    اتصال عبر الكود
                  </button>
                </div>

                {/* 4. USB Serial (Desktop Only) */}
                <div className="rounded-2xl border border-emerald-500/25 bg-white/[0.03] p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-300">
                      <Usb size={20} />
                    </div>
                    <h3 className="text-base font-black text-white">USB Serial (الحاسوب فقط)</h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      لكابل USB ELM327 عند فتح المنصة على متصفح Chrome/Edge في الحاسوب الشخصي.
                    </p>
                    <select
                      value={serialBaud}
                      onChange={e => setSerialBaud(Number(e.target.value))}
                      className="w-full bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white tabular-nums"
                    >
                      <option value={38400} className="bg-[#0a0a0a]">38400 baud (قياسي ELM327)</option>
                      <option value={115200} className="bg-[#0a0a0a]">115200 baud (vLinker/سريع)</option>
                      <option value={9600} className="bg-[#0a0a0a]">9600 baud (قديم)</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={handleConnectSerial}
                    disabled={isConnecting}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-black flex items-center justify-center gap-2"
                  >
                    {isConnecting ? <Loader2 size={15} className="animate-spin" /> : <Usb size={15} />}
                    اختيار منفذ USB
                  </button>
                </div>

                {/* 5. Manual Mode (No Hardware) */}
                <div className="rounded-2xl border border-amber-500/25 bg-white/[0.03] p-5 flex flex-col justify-between gap-4 md:col-span-2">
                  <div className="space-y-2">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300">
                      <Keyboard size={20} />
                    </div>
                    <h3 className="text-base font-black text-white">بدون قطعة (إدخال الأكواد يدوياً)</h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      لديك كود عطل من سكانير آخر (مثل P0420 أو P1351) وتريد تشخيصه وتقدير تكلفته بالذكاء الاصطناعي بالدارجة والفصحى والفرنسية فوراً.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleUseManualMode}
                    className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center justify-center gap-2"
                  >
                    <Keyboard size={15} />
                    متابعة بالوضع اليدوي
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: VEHICLE INFO & VIN */}
          {step === 2 && (
            <div className="glass-card p-6 border border-white/10 bg-[#0b111c]/90 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-black text-white">الخطوة 2: معلومات السيارة ورقم VIN</h2>
                  <p className="text-xs sm:text-sm text-slate-300">
                    تحديد نوع المحرك والولاية يرفع دقة التشخيص وأسعار قطع الغيار الجزائرية.
                  </p>
                </div>
                {isConnected && (
                  <button
                    type="button"
                    onClick={handleReadVinButton}
                    disabled={readingVin}
                    className="px-4 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 text-xs font-black flex items-center gap-2 whitespace-nowrap"
                  >
                    {readingVin ? <Loader2 size={15} className="animate-spin" /> : <Car size={15} />}
                    قراءة VIN تلقائياً من ECU
                  </button>
                )}
              </div>

              {vehicle.vinDecodedNote && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-300">
                  {vehicle.vinDecodedNote}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">رقم الشاسيه (VIN - اختياري)</label>
                  <input
                    type="text"
                    value={vehicle.vin}
                    onChange={e => setVehicle(v => ({ ...v, vin: e.target.value.toUpperCase() }))}
                    placeholder="VF1..."
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs sm:text-sm text-white font-mono"
                    dir="ltr"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">الماركة</label>
                  <select
                    value={vehicle.brand}
                    onChange={e => setVehicle(v => ({ ...v, brand: e.target.value }))}
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs sm:text-sm text-white"
                  >
                    {BRANDS.map(b => (
                      <option key={b} value={b} className="bg-[#0a0a0a]">{b}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">الموديل</label>
                  <input
                    type="text"
                    value={vehicle.model}
                    onChange={e => setVehicle(v => ({ ...v, model: e.target.value }))}
                    placeholder="مثال: Clio 4 / Symbol / Accent"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs sm:text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">سنة الصنع</label>
                  <input
                    type="text"
                    value={vehicle.year}
                    onChange={e => setVehicle(v => ({ ...v, year: e.target.value }))}
                    placeholder="2017"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs sm:text-sm text-white tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">المحرك</label>
                  <input
                    type="text"
                    value={vehicle.engine}
                    onChange={e => setVehicle(v => ({ ...v, engine: e.target.value }))}
                    placeholder="مثال: 1.5 dCi / 1.2 16V / 1.6 HDi"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs sm:text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">نوع الوقود</label>
                  <select
                    value={vehicle.fuelType}
                    onChange={e => setVehicle(v => ({ ...v, fuelType: e.target.value }))}
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs sm:text-sm text-white"
                  >
                    <option value="بنزين" className="bg-[#0a0a0a]">بنزين (Essence)</option>
                    <option value="ديزل" className="bg-[#0a0a0a]">ديزل (Diesel)</option>
                    <option value="GPL" className="bg-[#0a0a0a]">بنزين + GPL (سيرغاز)</option>
                    <option value="هجين" className="bg-[#0a0a0a]">هجين (Hybride)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">المسافة المقطوعة (كم)</label>
                  <input
                    type="text"
                    value={vehicle.mileage}
                    onChange={e => setVehicle(v => ({ ...v, mileage: e.target.value }))}
                    placeholder="165000"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs sm:text-sm text-white tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">الولاية (لتقدير الأسعار)</label>
                  <select
                    value={vehicle.wilaya}
                    onChange={e => setVehicle(v => ({ ...v, wilaya: e.target.value }))}
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs sm:text-sm text-white"
                  >
                    {WILAYAS.map(w => (
                      <option key={w} value={w} className="bg-[#0a0a0a]">{w}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold flex items-center gap-1.5"
                >
                  <ArrowRight size={15} />
                  السابق
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="px-6 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs sm:text-sm font-black flex items-center gap-2"
                >
                  متابعة لبدء الفحص
                  <ArrowLeft size={16} />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: RUN PROTOCOL CHECK & OBD SCAN */}
          {step === 3 && (
            <div className="glass-card p-6 border border-white/10 bg-[#0b111c]/90 space-y-6">
              <div className="space-y-1">
                <h2 className="text-xl font-black text-white">الخطوة 3: فحص البروتوكول وقراءة وحدة التحكم (ECU)</h2>
                <p className="text-xs sm:text-sm text-slate-300">
                  {isConnected
                    ? `جاهز لفحص ${vehicle.brand} ${vehicle.model} عبر ${deviceLabel}. سيتم التحقق من البروتوكول وقراءة الأكواد المؤكدة والمعلقة والدائمة وFreeze Frame.`
                    : 'الوضع اليدوي مفعّل: يمكنك الانتقال مباشرة للخطوة 4 لإدخال أكواد الأعطال التي ظهرت في جهاز السكانير.'}
                </p>
              </div>

              {protocol && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white/[0.03] border border-white/10 rounded-xl p-4 text-xs tabular-nums">
                  <div>
                    <span className="text-slate-400 block">البروتوكول النشط</span>
                    <strong className="text-emerald-300">{protocol.protocolName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">القطعة</span>
                    <strong className="text-white">{protocol.adapterVersion}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">حساسات PID مدعومة</span>
                    <strong className="text-cyan-300">{protocol.supportedPidsCount} PID</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">جهد البطارية عند البدء</span>
                    <strong className="text-amber-300">{protocol.voltageStr || 'غير متوفر'}</strong>
                  </div>
                </div>
              )}

              {scanLog.length > 0 && (
                <div className="bg-black/40 border border-white/10 rounded-xl p-4 space-y-1.5 text-xs font-mono text-slate-200">
                  {scanLog.map((line, idx) => (
                    <p key={idx}>{line}</p>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold flex items-center gap-1.5"
                >
                  <ArrowRight size={15} />
                  السابق
                </button>

                <button
                  type="button"
                  onClick={handleRunFullScan}
                  disabled={isScanning}
                  className="px-7 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-sm font-black flex items-center gap-2 shadow-lg"
                >
                  {isScanning ? (
                    <>
                      <Loader2 size={17} className="animate-spin" />
                      جاري فحص ECU والأكواد...
                    </>
                  ) : (
                    <>
                      <Scan size={17} />
                      {isConnected ? 'تشغيل الفحص الكامل للسيارة' : 'الانتقال لإدخال الأكواد وعرض النتائج'}
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: RESULTS (CONFIRMED vs PENDING vs PERMANENT + FREEZE FRAME + MANUAL ENTRY) */}
          {step === 4 && (
            <div className="space-y-5">
              <div className="glass-card p-6 border border-white/10 bg-[#0b111c]/90 space-y-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-black text-white">الخطوة 4: نتائج الفحص وأكواد الأعطال</h2>
                    <p className="text-xs text-slate-300 mt-0.5">
                      نفصل بين الأكواد المؤكدة (03) والمعلقة (07) والدائمة (0A). يمكنك أيضاً إضافة أي كود يدوياً لتحليله.
                    </p>
                  </div>

                  {isConnected && (
                    <button
                      type="button"
                      onClick={() => {
                        setClearAckChecked(false);
                        setShowClearModal(true);
                      }}
                      className="px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/35 text-xs font-black flex items-center gap-1.5 self-start md:self-auto"
                    >
                      <Trash2 size={14} />
                      مسح الأكواد (Mode 04)
                    </button>
                  )}
                </div>

                {/* Add Manual Code Bar */}
                <form
                  onSubmit={e => handleAddManualDtc(e)}
                  className="bg-white/[0.03] border border-white/10 rounded-xl p-3.5 flex flex-col sm:flex-row gap-2.5"
                >
                  <input
                    type="text"
                    value={manualDtcInput}
                    onChange={e => setManualDtcInput(e.target.value.toUpperCase())}
                    placeholder="أضف كود عطل يدوياً (مثال: P0420, P0301, P1351, U0100)..."
                    className="flex-1 bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white font-mono outline-none focus:border-cyan-500/40"
                    dir="ltr"
                  />
                  <select
                    value={manualDtcCategory}
                    onChange={e => setManualDtcCategory(e.target.value as DtcCategory)}
                    className="bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-xs font-bold text-white"
                  >
                    <option value="confirmed" className="bg-[#0a0a0a]">مؤكد (Confirmed)</option>
                    <option value="pending" className="bg-[#0a0a0a]">معلق (Pending)</option>
                    <option value="permanent" className="bg-[#0a0a0a]">دائم (Permanent)</option>
                  </select>
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus size={15} />
                    إضافة الكود
                  </button>
                </form>

                {/* Quick Example Common Codes */}
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span className="font-bold">أمثلة شائعة في الجزائر للتجربة السريعة:</span>
                  {['P0420', 'P0300', 'P0401', 'P0299', 'P1351', 'P0128'].map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => handleAddManualDtc(undefined, c)}
                      className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-cyan-500/20 border border-white/10 text-cyan-300 font-mono text-[11px] font-bold"
                    >
                      + {c}
                    </button>
                  ))}
                </div>

                {/* Healthy / Empty Notice */}
                {totalDtcsCount === 0 && (
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 flex items-start gap-3">
                    <CheckCircle2 size={22} className="text-emerald-400 shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs sm:text-sm">
                      <p className="font-black text-emerald-300">
                        {isConnected
                          ? 'وحدة التحكم (ECU) سليمة حالياً — لا توجد أكواد أعطال مسجلة'
                          : 'لم يتم إضافة أو قراءة أي كود عطل بعد'}
                      </p>
                      <p className="text-slate-300">
                        تذكير مهم: غياب أكواد OBD لا ينفي الأعطال الميكانيكية البحتة (مثل تآكل الأمبرياج أو السيسبونسيو أو الفرامل). أضف كوداً أعلاه لتشغيل التحليل بالذكاء الاصطناعي.
                      </p>
                    </div>
                  </div>
                )}

                {/* 3 Separated Columns for Confirmed / Pending / Permanent */}
                {totalDtcsCount > 0 && (
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    {[
                      { title: 'أكواد مؤكدة (Mode 03)', list: confirmedDtcs, cat: 'confirmed' as DtcCategory, accent: 'border-rose-500/35 bg-rose-950/15', codeCls: 'text-rose-300' },
                      { title: 'أكواد معلقة (Mode 07)', list: pendingDtcs, cat: 'pending' as DtcCategory, accent: 'border-amber-500/35 bg-amber-950/15', codeCls: 'text-amber-300' },
                      { title: 'أكواد دائمة (Mode 0A)', list: permanentDtcs, cat: 'permanent' as DtcCategory, accent: 'border-white/15 bg-white/[0.03]', codeCls: 'text-slate-200' },
                    ].map(group => (
                      <div key={group.cat} className={cn('rounded-2xl border p-4 space-y-3', group.accent)}>
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-black text-white">{group.title}</h3>
                          <span className="text-xs font-mono font-black text-slate-300 tabular-nums">
                            {group.list.length}
                          </span>
                        </div>

                        {group.list.length === 0 ? (
                          <p className="text-xs text-slate-400">لا توجد أكواد في هذه الفئة.</p>
                        ) : (
                          <div className="space-y-2.5">
                            {group.list.map(dtc => (
                              <div
                                key={`${group.cat}_${dtc.code}`}
                                className="rounded-xl bg-black/35 border border-white/10 p-3 space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className={cn('font-mono text-sm font-black', group.codeCls)}>
                                    {dtc.code}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => removeDtc(dtc.code, group.cat)}
                                    className="text-slate-400 hover:text-rose-300 p-1"
                                    title="حذف من القائمة"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                                <p className="text-xs font-black text-white">{dtc.definition.titleDarija}</p>
                                <p className="text-[11px] text-slate-300">{dtc.definition.titleAr}</p>
                                <p className="text-[11px] text-slate-400 font-mono" dir="ltr">
                                  {dtc.definition.titleFr}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Freeze Frame Snapshot */}
                {freezeFrame && (
                  <div className="rounded-2xl border border-cyan-500/25 bg-cyan-950/15 p-4 space-y-2">
                    <h3 className="text-sm font-black text-cyan-300">
                      لقطة لحظة تسجيل العطل (Freeze Frame — {freezeFrame.dtcCode})
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                      <div>حرارة التبريد: <strong className="text-white">{freezeFrame.coolantTempC ?? 'غير متوفر'} °C</strong></div>
                      <div>RPM: <strong className="text-white">{freezeFrame.rpm ?? 'غير متوفر'}</strong></div>
                      <div>السرعة: <strong className="text-white">{freezeFrame.speedKmh ?? 'غير متوفر'} كم/س</strong></div>
                      <div>الحمل: <strong className="text-white">{freezeFrame.engineLoadPct ?? 'غير متوفر'} %</strong></div>
                      <div>STFT: <strong className="text-white">{freezeFrame.stftPct ?? 'غير متوفر'} %</strong></div>
                      <div>LTFT: <strong className="text-white">{freezeFrame.ltftPct ?? 'غير متوفر'} %</strong></div>
                      <div>MAP: <strong className="text-white">{freezeFrame.mapKpa ?? 'غير متوفر'} kPa</strong></div>
                      <div>MAF: <strong className="text-white">{freezeFrame.mafGs ?? 'غير متوفر'} g/s</strong></div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold flex items-center gap-1.5"
                  >
                    <ArrowRight size={15} />
                    السابق
                  </button>

                  <button
                    type="button"
                    onClick={handleRunAiDiagnosis}
                    disabled={(totalDtcsCount === 0 && !(protocol?.ecuResponding && livePoints.length > 0)) || aiLoading}
                    className="px-7 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-slate-950 text-sm font-black flex items-center gap-2 shadow-lg"
                  >
                    {aiLoading ? <Loader2 size={17} className="animate-spin" /> : <Bot size={18} />}
                    تشغيل تحليل AI Mechanic DZ ثلاثي اللغات
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: AI TRILINGUAL DIAGNOSIS REPORT */}
          {step === 5 && (
            <div className="space-y-5">
              {aiLoading && (
                <div className="glass-card p-10 border border-cyan-500/30 bg-[#0b111c]/90 text-center space-y-3">
                  <Loader2 size={36} className="animate-spin text-cyan-400 mx-auto" />
                  <h3 className="text-lg font-black text-white">جاري تحليل الأعطال بالذكاء الاصطناعي...</h3>
                  <p className="text-xs sm:text-sm text-slate-300">
                    يتم ربط الأكواد بقاموس الميكانيك الجزائري وقراءة Freeze Frame وأسعار السوق المحلي بالدينار.
                  </p>
                </div>
              )}

              {aiError && !aiLoading && (
                <div className="glass-card p-6 border border-rose-500/40 bg-rose-950/30 space-y-3 text-center">
                  <p className="text-sm font-black text-rose-200">{aiError}</p>
                  <button
                    type="button"
                    onClick={handleRunAiDiagnosis}
                    className="px-5 py-2.5 rounded-xl bg-rose-500 text-white text-xs font-black"
                  >
                    إعادة المحاولة
                  </button>
                </div>
              )}

              {aiReport && !aiLoading && (
                <div className="space-y-5">
                  {/* Overall Verdict */}
                  <div className="glass-card p-6 border border-emerald-500/35 bg-[#0b1620]/95 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Bot size={22} className="text-emerald-400" />
                        <h2 className="text-xl font-black text-white">الخطوة 5: تقرير AI Mechanic DZ ثلاثي اللغات</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStep(6)}
                        className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black flex items-center gap-1.5 self-start sm:self-auto"
                      >
                        متابعة للحفظ وتصدير PDF
                        <ArrowLeft size={15} />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs leading-relaxed">
                      <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3.5 space-y-1">
                        <span className="font-black text-emerald-300 block">الخلاصة بالدارجة الجزائرية</span>
                        <p className="text-white">{aiReport.overallVerdictDarija}</p>
                      </div>
                      <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3.5 space-y-1">
                        <span className="font-black text-cyan-300 block">الملخص بالعربية الفصحى</span>
                        <p className="text-slate-200">{aiReport.overallVerdictArabic}</p>
                      </div>
                      <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3.5 space-y-1" dir="ltr">
                        <span className="font-black text-indigo-300 block">Synthèse Technique (FR)</span>
                        <p className="text-slate-200">{aiReport.overallVerdictFrench}</p>
                      </div>
                    </div>

                    {/* Safety & Limits Disclaimers */}
                    <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3.5 space-y-1 text-xs text-amber-200">
                      <p>• <strong>توضيح الحقيقة والفرضيات:</strong> {aiReport.confirmedVsProbabilitiesNote}</p>
                      <p>• <strong>حدود فحص OBD2:</strong> {aiReport.mechanicalLimitationsNote}</p>
                    </div>
                  </div>

                  {/* Individual Fault Cards */}
                  {aiReport.diagnoses.map((diag, idx) => {
                    const sev = SEVERITY_CONFIG[diag.severityLevel] || SEVERITY_CONFIG[2];
                    const safety = DRIVE_SAFETY_BADGES[diag.driveSafety] || {
                      label: diag.driveSafetyNote,
                      cls: 'text-amber-300',
                    };

                    return (
                      <div
                        key={`${diag.code}_${idx}`}
                        className="glass-card p-6 border border-white/15 bg-[#0b111c]/95 space-y-5"
                      >
                        {/* Header */}
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-white/10 pb-4">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                              <span className="font-mono text-base font-black text-cyan-300">{diag.code}</span>
                              <span className="text-slate-400">· {diag.codeCategory}</span>
                              <span className="text-slate-400 tabular-nums">
                                · نسبة الثقة: {diag.confidencePercent}% (تقديرية)
                              </span>
                            </div>
                            <h3 className="text-xl font-black text-white mt-1">{diag.faultName}</h3>
                          </div>

                          <div className="flex flex-col sm:items-end gap-1.5">
                            <span className={cn('px-3 py-1 rounded-lg border text-xs font-black', sev.cls)}>
                              {sev.label}
                            </span>
                            <span className={cn('text-xs font-black', safety.cls)}>
                              {safety.label}
                            </span>
                          </div>
                        </div>

                        {/* Trilingual Explanations */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs leading-relaxed">
                          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-3.5 space-y-1">
                            <strong className="text-emerald-300 block">بالدارجة الجزائرية</strong>
                            <p className="text-slate-100">{diag.darijaExplanation}</p>
                          </div>
                          <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3.5 space-y-1">
                            <strong className="text-cyan-300 block">بالعربية الفصحى</strong>
                            <p className="text-slate-200">{diag.arabicExplanation}</p>
                          </div>
                          <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3.5 space-y-1" dir="ltr">
                            <strong className="text-indigo-300 block">Français Technique</strong>
                            <p className="text-slate-200">{diag.frenchExplanation}</p>
                          </div>
                        </div>

                        {/* Causes, Parts, Tests */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                          <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-2.5">
                            <h4 className="text-sm font-black text-white">الأسباب المحتملة (مرتبة حسب الاحتمال)</h4>
                            <div className="space-y-2">
                              {diag.probableCauses.map((c, cIdx) => (
                                <div key={cIdx} className="space-y-1">
                                  <div className="flex items-center justify-between font-bold">
                                    <span className="text-slate-100">{c.cause}</span>
                                    <span className="text-cyan-300 font-mono tabular-nums">{c.probability}%</span>
                                  </div>
                                  <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-cyan-400 rounded-full"
                                      style={{ width: `${Math.min(100, Math.max(5, c.probability))}%` }}
                                    />
                                  </div>
                                  <p className="text-[11px] text-slate-400">{c.note}</p>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-3">
                            <div>
                              <h4 className="text-sm font-black text-white mb-1">القطع التي ينبغي فحصها</h4>
                              <p className="text-slate-200">{diag.partsToCheck.join(' · ')}</p>
                            </div>
                            <div className="pt-2 border-t border-white/10">
                              <h4 className="text-sm font-black text-white mb-1">الاختبارات التي تؤكد أو تستبعد العطل</h4>
                              <ul className="list-disc pr-4 space-y-1 text-slate-300">
                                {diag.confirmationTests.map((t, tIdx) => (
                                  <li key={tIdx}>{t}</li>
                                ))}
                              </ul>
                            </div>
                            <div className="pt-2 border-t border-white/10">
                              <h4 className="text-sm font-black text-emerald-300 mb-1">الحل المقترح</h4>
                              <p className="text-slate-100">{diag.proposedFix}</p>
                            </div>
                          </div>
                        </div>

                        {/* Costs, Labor, Duration, Confidence Disclaimer */}
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-black/35 border border-white/10 rounded-xl p-4 text-xs tabular-nums">
                          <div>
                            <span className="text-slate-400 flex items-center gap-1 mb-0.5">
                              <Coins size={13} className="text-amber-400" />
                              تكلفة قطع الغيار (دج)
                            </span>
                            <strong className="text-amber-300">{diag.partsCostText}</strong>
                          </div>
                          <div>
                            <span className="text-slate-400 flex items-center gap-1 mb-0.5">
                              <Wrench size={13} className="text-cyan-400" />
                              أجرة الميكانيكي (دج)
                            </span>
                            <strong className="text-cyan-300">{diag.laborCostText}</strong>
                          </div>
                          <div>
                            <span className="text-slate-400 flex items-center gap-1 mb-0.5">
                              <Clock size={13} className="text-emerald-400" />
                              مدة الإصلاح التقريبية
                            </span>
                            <strong className="text-white">{diag.repairDuration}</strong>
                          </div>
                          <div>
                            <span className="text-slate-400 flex items-center gap-1 mb-0.5">
                              <Gauge size={13} className="text-indigo-400" />
                              تنبيه التسعير والثقة
                            </span>
                            <span className="text-slate-300">{diag.pricingNote}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setStep(4)}
                      className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold flex items-center gap-1.5"
                    >
                      <ArrowRight size={15} />
                      العودة للأكواد
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(6)}
                      className="px-7 py-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-sm font-black flex items-center gap-2"
                    >
                      الخطوة 6: حفظ ومشاركة التقرير PDF
                      <ArrowLeft size={16} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 6: SAVE & SHARE PDF REPORT */}
          {step === 6 && (
            <div className="glass-card p-6 sm:p-8 border border-cyan-500/30 bg-[#0b111c]/95 space-y-6">
              <div className="space-y-1">
                <h2 className="text-xl font-black text-white">الخطوة 6: حفظ الجلسة وتصدير التقرير النهائي (PDF / مشاركة)</h2>
                <p className="text-xs sm:text-sm text-slate-300">
                  احفظ هذا التشخيص في سجل تطبيقك أو افتح التقرير الجاهز لحفظه بصيغة PDF ومشاركته مع الميكانيكي أو عند شراء سيارة.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={handleSaveCurrentSession}
                  className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 p-5 text-right space-y-2 transition-colors"
                >
                  <Save size={22} className="text-emerald-400" />
                  <h3 className="text-base font-black text-white">حفظ في سجل الفحوصات</h3>
                  <p className="text-xs text-slate-300">
                    يحفظ الأكواد، Freeze Frame، القراءات الحية، وتحليل الذكاء الاصطناعي للمراجعة لاحقاً.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveHistorySession(null);
                    setShowPrintModal(true);
                  }}
                  className="rounded-2xl border border-cyan-500/35 bg-cyan-500/10 hover:bg-cyan-500/20 p-5 text-right space-y-2 transition-colors"
                >
                  <FileText size={22} className="text-cyan-400" />
                  <h3 className="text-base font-black text-white">فتح التقرير وحفظ PDF / مشاركة</h3>
                  <p className="text-xs text-slate-300">
                    تقرير مرتب ثلاثي اللغات قابل للطباعة أو الحفظ PDF والنسخ للمشاركة.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setWorkspaceTab('telemetry')}
                  className="rounded-2xl border border-white/15 bg-white/[0.03] hover:bg-white/[0.06] p-5 text-right space-y-2 transition-colors"
                >
                  <LineChartIcon size={22} className="text-indigo-400" />
                  <h3 className="text-base font-black text-white">مراجعة المنحنيات التاريخية</h3>
                  <p className="text-xs text-slate-300">
                    استعراض منحنيات الحرارة، RPM، الوقود، والبطارية ومقارنتها بجلسات سابقة.
                  </p>
                </button>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(5)}
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold flex items-center gap-1.5"
                >
                  <ArrowRight size={15} />
                  الرجوع لتقرير الذكاء الاصطناعي
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* === TAB 2: REAL CONNECTION TEST SCREEN === */}
      {workspaceTab === 'connection_test' && (
        <ConnectionTestPanel
          report={connectionTestReport}
          isTesting={isRunningConnectionTest}
          isConnected={isConnected}
          isNativeAndroid={capabilities.isNativeAndroid}
          connectionError={connectionError}
          onRunTest={() => {
            if (transportRef.current) {
              executeConnectionTest(transportRef.current);
            }
          }}
          onReconnect={handleReconnectActive}
          onSendRealDataToAi={handleRunAiDiagnosis}
          aiLoading={aiLoading}
        />
      )}

      {/* === TAB 3: LIVE & HISTORICAL TELEMETRY CHARTS === */}
      {workspaceTab === 'telemetry' && (
        <div className="space-y-4">
          {activeHistorySession && (
            <div className="glass-card p-4 border border-cyan-500/35 bg-cyan-950/20 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs sm:text-sm font-bold text-cyan-200">
                تعرض الآن السجل المحفوظ لسيارة {activeHistorySession.vehicle.brand} {activeHistorySession.vehicle.model} بتاريخ{' '}
                {new Date(activeHistorySession.createdAt).toLocaleString('ar-DZ')}
              </div>
              <button
                type="button"
                onClick={() => setShowPrintModal(true)}
                className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black flex items-center gap-1.5"
              >
                <FileText size={15} />
                فتح التقرير الكامل وطباعة PDF لهذه الجلسة
              </button>
            </div>
          )}

          <TelemetryChartsPanel
            livePoints={livePoints}
            isPolling={isPolling}
            isPaused={isPaused}
            onTogglePause={() => setIsPaused(p => !p)}
            onClearTrace={() => setLivePoints([])}
            onSaveSnapshot={handleSaveCurrentSession}
            savedSessions={savedSessions}
            activeHistorySession={activeHistorySession}
            onSelectHistorySession={sess => setActiveHistorySession(sess)}
            onDeleteHistorySession={id => {
              const updated = deleteDiagnosticSession(id);
              setSavedSessions(updated);
              if (activeHistorySession?.id === id) setActiveHistorySession(null);
            }}
            protocol={protocol}
          />
        </div>
      )}

      {/* === TAB 3: EXTENSIBLE DATABASES (DTCS, GLOSSARY, PRICING) === */}
      {workspaceTab === 'databases' && (
        <DatabasesPanel
          onUseDtcInScan={code => {
            handleAddManualDtc(undefined, code);
            setWorkspaceTab('wizard');
            setStep(4);
          }}
        />
      )}

      {/* === EXPLICIT CONFIRMATION MODAL FOR CLEARING DTCS (MODE 04) === */}
      {showClearModal && (
        <div className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" dir="rtl">
          <div className="glass-card border border-rose-500/40 bg-[#140c10] max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2.5 text-rose-300">
              <ShieldAlert size={22} />
              <h3 className="text-lg font-black">تأكيد مسح أكواد الأعطال (Mode 04)</h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              مسح الأكواد يطفئ لمبة <strong className="text-white">Check Engine</strong> ويمسح بيانات <strong className="text-white">Freeze Frame</strong> وعدادات الجاهزية مؤقتاً، لكنه <strong className="text-rose-300">لا يصلح العطل الحقيقي</strong>. تأكد أنك حفظت أو قرأت التقرير أولاً.
            </p>
            <label className="flex items-start gap-2.5 text-xs text-slate-200 cursor-pointer bg-white/5 p-3 rounded-xl border border-white/10">
              <input
                type="checkbox"
                checked={clearAckChecked}
                onChange={e => setClearAckChecked(e.target.checked)}
                className="mt-0.5 accent-rose-500"
              />
              <span>أوافق وأتحمل مسؤولية مسح ذاكرة الأعطال الآن بعد مراجعتها.</span>
            </label>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowClearModal(false)}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmClearDtcs}
                disabled={!clearAckChecked || isClearingDtcs}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-xs font-black flex items-center gap-1.5"
              >
                {isClearingDtcs ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                تأكيد المسح النهائي
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === PRINTABLE PDF / SHARE REPORT MODAL === */}
      <PrintableReportModal
        isOpen={showPrintModal}
        onClose={() => setShowPrintModal(false)}
        session={currentSessionForReport}
      />
    </div>
  );
}
