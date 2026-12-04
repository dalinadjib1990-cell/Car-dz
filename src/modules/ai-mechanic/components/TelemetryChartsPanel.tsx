import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Pause,
  Play,
  Trash2,
  Save,
  History,
  Activity,
  RotateCcw,
  Thermometer,
  Gauge,
  BatteryCharging,
  Wind,
  Flame,
} from 'lucide-react';
import { DiagnosticSession, LiveTelemetryPoint, ProtocolInfo } from '../types';
import { cn } from '../../../lib/utils';

type TimeWindowKey = '30s' | '2m' | '5m' | 'all';

interface TelemetryChartsPanelProps {
  livePoints: LiveTelemetryPoint[];
  isPolling: boolean;
  isPaused: boolean;
  onTogglePause: () => void;
  onClearTrace: () => void;
  onSaveSnapshot: () => void;
  savedSessions: DiagnosticSession[];
  activeHistorySession: DiagnosticSession | null;
  onSelectHistorySession: (session: DiagnosticSession | null) => void;
  onDeleteHistorySession: (id: string) => void;
  protocol: ProtocolInfo | null;
}

const TIME_WINDOWS: { key: TimeWindowKey; label: string; ms: number | null }[] = [
  { key: '30s', label: '30 ثانية', ms: 30_000 },
  { key: '2m', label: 'دقيقتان', ms: 120_000 },
  { key: '5m', label: '5 دقائق', ms: 300_000 },
  { key: 'all', label: 'الكل', ms: null },
];

export default function TelemetryChartsPanel({
  livePoints,
  isPolling,
  isPaused,
  onTogglePause,
  onClearTrace,
  onSaveSnapshot,
  savedSessions,
  activeHistorySession,
  onSelectHistorySession,
  onDeleteHistorySession,
  protocol,
}: TelemetryChartsPanelProps) {
  const [windowKey, setWindowKey] = useState<TimeWindowKey>('2m');

  const sourcePoints = activeHistorySession
    ? activeHistorySession.telemetryHistory || []
    : livePoints;

  const filteredPoints = useMemo(() => {
    if (sourcePoints.length === 0) return [];
    const selected = TIME_WINDOWS.find(w => w.key === windowKey);
    if (!selected?.ms) return sourcePoints;
    const latestTs = sourcePoints[sourcePoints.length - 1].timestamp;
    return sourcePoints.filter(p => latestTs - p.timestamp <= selected.ms!);
  }, [sourcePoints, windowKey]);

  const latest = sourcePoints.length > 0 ? sourcePoints[sourcePoints.length - 1] : null;

  const formatMetric = (val: number | null | undefined, unit: string, digits = 0) => {
    if (val === null || val === undefined || Number.isNaN(val)) {
      return 'غير متوفر';
    }
    return `${digits > 0 ? val.toFixed(digits) : Math.round(val)} ${unit}`;
  };

  const hasAnyNumeric = (key: keyof LiveTelemetryPoint) =>
    filteredPoints.some(p => typeof p[key] === 'number' && !Number.isNaN(p[key] as number));

  const renderUnavailableChart = (msg: string) => (
    <div className="h-52 flex flex-col items-center justify-center text-center px-4 rounded-xl bg-black/25 border border-white/5 text-slate-400 text-xs">
      <Activity size={20} className="mb-2 text-slate-500" />
      <p className="font-bold text-slate-300">{msg}</p>
      <p className="text-[11px] text-slate-500 mt-1">
        لا يتم توليد أو تخمين أي بيانات غير مقروءة مباشرة من وحدة التحكم (ECU).
      </p>
    </div>
  );

  const tooltipStyle = {
    backgroundColor: '#0b1220',
    border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: '12px',
    fontSize: '12px',
    color: '#f8fafc',
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Control Toolbar */}
      <div className="glass-card p-4 border border-white/10 bg-[#0b111c]/85 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm font-black text-white">
            <Activity size={18} className="text-cyan-400" />
            <span>
              {activeHistorySession
                ? `مراجعة جلسة محفوظة: ${activeHistorySession.vehicle.brand || 'سيارة'} ${activeHistorySession.vehicle.model || ''}`
                : 'البيانات الحية والرسوم البيانية (Live OBD2 Telemetry)'}
            </span>
          </div>
          {!activeHistorySession && (
            <span className="text-xs font-bold text-slate-300 tabular-nums">
              {isPolling
                ? isPaused
                  ? '· متوقف مؤقتاً'
                  : '· قراءة حية متصلة'
                : '· بانتظار اتصال OBD2'}
              {protocol?.protocolName ? ` · ${protocol.protocolName}` : ''}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Time Window Filter */}
          <div className="inline-flex rounded-xl bg-white/5 p-1 border border-white/10">
            {TIME_WINDOWS.map(w => (
              <button
                key={w.key}
                type="button"
                onClick={() => setWindowKey(w.key)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-bold transition-colors',
                  windowKey === w.key
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-300 hover:text-white'
                )}
              >
                {w.label}
              </button>
            ))}
          </div>

          {activeHistorySession ? (
            <button
              type="button"
              onClick={() => onSelectHistorySession(null)}
              className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5"
            >
              <RotateCcw size={14} />
              العودة للبيانات الحية
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onTogglePause}
                disabled={!isPolling}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 text-slate-200 border border-white/10 text-xs font-bold flex items-center gap-1.5"
              >
                {isPaused ? <Play size={14} className="text-emerald-400" /> : <Pause size={14} className="text-amber-400" />}
                {isPaused ? 'استئناف التسجيل' : 'إيقاف مؤقت'}
              </button>

              <button
                type="button"
                onClick={onSaveSnapshot}
                disabled={livePoints.length === 0}
                className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5"
              >
                <Save size={14} />
                حفظ الجلسة بالسجل
              </button>

              <button
                type="button"
                onClick={onClearTrace}
                disabled={livePoints.length === 0}
                className="px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-40 text-rose-300 border border-rose-500/25 text-xs font-bold flex items-center gap-1.5"
              >
                <Trash2 size={14} />
                مسح المنحنى
              </button>
            </>
          )}
        </div>
      </div>

      {/* Numeric KPI Strip (Strictly null-aware, tabular-nums) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className="glass-card p-3.5 border border-white/10 bg-[#0d1422]/80">
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold mb-1">
            <span>حرارة التبريد (0105)</span>
            <Thermometer size={14} className="text-rose-400" />
          </div>
          <p className="text-lg font-black text-white tabular-nums">
            {formatMetric(latest?.coolantTempC, '°C')}
          </p>
        </div>

        <div className="glass-card p-3.5 border border-white/10 bg-[#0d1422]/80">
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold mb-1">
            <span>دورات المحرك (010C)</span>
            <Gauge size={14} className="text-cyan-400" />
          </div>
          <p className="text-lg font-black text-white tabular-nums">
            {formatMetric(latest?.rpm, 'RPM')}
          </p>
        </div>

        <div className="glass-card p-3.5 border border-white/10 bg-[#0d1422]/80">
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold mb-1">
            <span>السرعة (010D)</span>
            <Activity size={14} className="text-emerald-400" />
          </div>
          <p className="text-lg font-black text-white tabular-nums">
            {formatMetric(latest?.speedKmh, 'كم/س')}
          </p>
        </div>

        <div className="glass-card p-3.5 border border-white/10 bg-[#0d1422]/80">
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold mb-1">
            <span>البطارية (0142/ATRV)</span>
            <BatteryCharging size={14} className="text-amber-400" />
          </div>
          <p className="text-lg font-black text-white tabular-nums">
            {formatMetric(latest?.batteryV, 'V', 2)}
          </p>
        </div>

        <div className="glass-card p-3.5 border border-white/10 bg-[#0d1422]/80">
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold mb-1">
            <span>تدفق الهواء / MAP</span>
            <Wind size={14} className="text-indigo-400" />
          </div>
          <p className="text-sm font-black text-white tabular-nums">
            {latest?.mafGs !== null && latest?.mafGs !== undefined
              ? `${latest.mafGs.toFixed(1)} g/s`
              : latest?.mapKpa !== null && latest?.mapKpa !== undefined
              ? `${Math.round(latest.mapKpa)} kPa`
              : 'غير متوفر'}
          </p>
        </div>

        <div className="glass-card p-3.5 border border-white/10 bg-[#0d1422]/80">
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold mb-1">
            <span>حمل المحرك (0104)</span>
            <Gauge size={14} className="text-cyan-300" />
          </div>
          <p className="text-sm font-black text-white tabular-nums">
            {formatMetric(latest?.engineLoadPct, '%')}
          </p>
        </div>

        <div className="glass-card p-3.5 border border-white/10 bg-[#0d1422]/80">
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold mb-1">
            <span>تعديل الوقود STFT / LTFT</span>
            <Flame size={14} className="text-orange-400" />
          </div>
          <p className="text-sm font-black text-white tabular-nums">
            {latest?.stftPct !== null && latest?.stftPct !== undefined
              ? `${latest.stftPct.toFixed(1)}% / ${latest.ltftPct !== null && latest.ltftPct !== undefined ? `${latest.ltftPct.toFixed(1)}%` : '--'}`
              : 'غير متوفر'}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Chart 1: RPM & Speed */}
        <div className="glass-card p-4 border border-white/10 bg-[#0b111c]/85 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-white">دورات المحرك (RPM) والسرعة (كم/س)</h3>
            <span className="text-[11px] text-slate-400 font-mono">PID 010C · 010D</span>
          </div>
          {hasAnyNumeric('rpm') || hasAnyNumeric('speedKmh') ? (
            <div className="h-52 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={filteredPoints}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={10} />
                  <YAxis yAxisId="left" stroke="#22d3ee" fontSize={10} />
                  <YAxis yAxisId="right" orientation="right" stroke="#10b981" fontSize={10} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Area yAxisId="left" type="monotone" dataKey="rpm" name="RPM" stroke="#22d3ee" fill="#22d3ee" fillOpacity={0.14} strokeWidth={2} connectNulls={false} />
                  <Line yAxisId="right" type="monotone" dataKey="speedKmh" name="كم/س" stroke="#10b981" strokeWidth={2} dot={false} connectNulls={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            renderUnavailableChart('لم تُسجل قراءات لدورات المحرك أو السرعة بعد')
          )}
        </div>

        {/* Chart 2: Coolant Temp & Throttle */}
        <div className="glass-card p-4 border border-white/10 bg-[#0b111c]/85 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-white">حرارة التبريد (°C) وفتحة البابييو (%)</h3>
            <span className="text-[11px] text-slate-400 font-mono">PID 0105 · 0111</span>
          </div>
          {hasAnyNumeric('coolantTempC') || hasAnyNumeric('throttlePct') ? (
            <div className="h-52 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={filteredPoints}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={10} />
                  <YAxis stroke="#94a3b8" fontSize={10} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line type="monotone" dataKey="coolantTempC" name="الحرارة °C" stroke="#fb7185" strokeWidth={2.2} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="throttlePct" name="البابييو %" stroke="#f59e0b" strokeWidth={2} dot={false} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            renderUnavailableChart('حساس الحرارة أو البابييو غير مقروء أو غير مدعوم')
          )}
        </div>

        {/* Chart 3: MAF & MAP */}
        <div className="glass-card p-4 border border-white/10 bg-[#0b111c]/85 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-white">تدفق الهواء (MAF) وضغط المجمع (MAP)</h3>
            <span className="text-[11px] text-slate-400 font-mono">PID 0110 · 010B</span>
          </div>
          {hasAnyNumeric('mafGs') || hasAnyNumeric('mapKpa') ? (
            <div className="h-52 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={filteredPoints}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={10} />
                  <YAxis yAxisId="left" stroke="#818cf8" fontSize={10} />
                  <YAxis yAxisId="right" orientation="right" stroke="#38bdf8" fontSize={10} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line yAxisId="left" type="monotone" dataKey="mafGs" name="MAF (g/s)" stroke="#818cf8" strokeWidth={2} dot={false} connectNulls={false} />
                  <Line yAxisId="right" type="monotone" dataKey="mapKpa" name="MAP (kPa)" stroke="#38bdf8" strokeWidth={2} dot={false} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            renderUnavailableChart('بيانات MAF / MAP غير متوفرة في هذه الجلسة')
          )}
        </div>

        {/* Chart 4: Fuel Trim STFT / LTFT & Battery */}
        <div className="glass-card p-4 border border-white/10 bg-[#0b111c]/85 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-white">تعديل الوقود (STFT / LTFT %) وجهد البطارية (V)</h3>
            <span className="text-[11px] text-slate-400 font-mono">PID 0106 · 0107 · ATRV</span>
          </div>
          {hasAnyNumeric('stftPct') || hasAnyNumeric('ltftPct') || hasAnyNumeric('batteryV') ? (
            <div className="h-52 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={filteredPoints}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={10} />
                  <YAxis yAxisId="left" stroke="#fb923c" fontSize={10} />
                  <YAxis yAxisId="right" orientation="right" domain={[10, 16]} stroke="#facc15" fontSize={10} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line yAxisId="left" type="monotone" dataKey="stftPct" name="STFT %" stroke="#fb923c" strokeWidth={2} dot={false} connectNulls={false} />
                  <Line yAxisId="left" type="monotone" dataKey="ltftPct" name="LTFT %" stroke="#f43f5e" strokeWidth={2} dot={false} connectNulls={false} />
                  <Line yAxisId="right" type="monotone" dataKey="batteryV" name="البطارية V" stroke="#facc15" strokeWidth={2} dot={false} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            renderUnavailableChart('بيانات Fuel Trim والبطارية غير متوفرة في هذه الجلسة')
          )}
        </div>

        {/* Chart 5: O2 Sensors */}
        <div className="glass-card p-4 border border-white/10 bg-[#0b111c]/85 space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-white">حساسات الأكسجين (سوند لامبدا B1S1 و B1S2 بالفولت)</h3>
            <span className="text-[11px] text-slate-400 font-mono">PID 0114 · 0115</span>
          </div>
          {hasAnyNumeric('o2B1S1V') || hasAnyNumeric('o2B1S2V') ? (
            <div className="h-48 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={filteredPoints}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="timeLabel" stroke="#64748b" fontSize={10} />
                  <YAxis domain={[0, 1.2]} stroke="#94a3b8" fontSize={10} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line type="monotone" dataKey="o2B1S1V" name="لامبدا الأمامي B1S1 (V)" stroke="#34d399" strokeWidth={2} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="o2B1S2V" name="لامبدا الخلفي B1S2 (V)" stroke="#a78bfa" strokeWidth={2} dot={false} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            renderUnavailableChart('قراءات حساسات الأكسجين (0114/0115) غير متوفرة أو غير مدعومة في هذا المحرك')
          )}
        </div>
      </div>

      {/* Saved Sessions History Panel */}
      <div className="glass-card p-5 border border-white/10 bg-[#0b111c]/85 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History size={18} className="text-emerald-400" />
            <h3 className="text-sm font-black text-white">سجل الجلسات المحفوظة ومراجعة التاريخ ({savedSessions.length})</h3>
          </div>
          <span className="text-xs text-slate-400">تُحفظ محلياً للمقارنة والمراجعة لاحقاً</span>
        </div>

        {savedSessions.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            لا توجد جلسات محفوظة بعد. بعد الفحص اضغط «حفظ الجلسة بالسجل» لعرضها ومقارنة منحنياتها لاحقاً.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {savedSessions.map(sess => {
              const isSelected = activeHistorySession?.id === sess.id;
              const totalDtcs =
                sess.confirmedDtcs.length + sess.pendingDtcs.length + sess.permanentDtcs.length;

              return (
                <div
                  key={sess.id}
                  className={cn(
                    'rounded-xl border p-3.5 transition-colors flex flex-col justify-between gap-3',
                    isSelected
                      ? 'bg-cyan-500/10 border-cyan-500/40'
                      : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.05]'
                  )}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-white truncate">
                        {sess.vehicle.brand || 'سيارة'} {sess.vehicle.model} {sess.vehicle.year}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {new Date(sess.createdAt).toLocaleDateString('ar-DZ')}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 tabular-nums">
                      الأكواد: {totalDtcs} · القراءات: {sess.telemetryHistory?.length || 0} نقطة
                      {sess.vehicle.vin ? ` · VIN: ${sess.vehicle.vin}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectHistorySession(isSelected ? null : sess)}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-white/5 hover:bg-cyan-500/20 text-cyan-300 text-xs font-bold border border-white/10"
                    >
                      {isSelected ? 'إغلاق المعاينة' : 'عرض المنحنيات والتقرير'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteHistorySession(sess.id)}
                      className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20"
                      title="حذف من السجل"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
