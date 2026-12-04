import React from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  Gauge,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Thermometer,
  Wifi,
  Bluetooth,
  Zap,
} from 'lucide-react';
import { ObdConnectionTestReport } from '../types';
import { cn } from '../../../lib/utils';

interface ConnectionTestPanelProps {
  report: ObdConnectionTestReport | null;
  isTesting: boolean;
  isConnected: boolean;
  isNativeAndroid: boolean;
  connectionError: string | null;
  onRunTest: () => void;
  onReconnect?: () => void;
  onSendRealDataToAi: () => void;
  aiLoading: boolean;
}

export default function ConnectionTestPanel({
  report,
  isTesting,
  isConnected,
  isNativeAndroid,
  connectionError,
  onRunTest,
  onReconnect,
  onSendRealDataToAi,
  aiLoading,
}: ConnectionTestPanelProps) {
  const fmt = (val: number | null | undefined, unit: string, digits = 0) => {
    if (val === null || val === undefined || Number.isNaN(val)) return 'غير متوفر';
    return `${digits > 0 ? val.toFixed(digits) : Math.round(val)} ${unit}`;
  };

  const stateBadge = (() => {
    const st = report?.connectionState || (isConnected ? 'connected' : 'disconnected');
    if (st === 'connected') {
      return {
        text: 'متصل بنجاح (بيانات حقيقية)',
        cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
      };
    }
    if (st === 'reconnecting') {
      return {
        text: 'جاري إعادة الاتصال...',
        cls: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
      };
    }
    if (st === 'failed') {
      return {
        text: 'فشل الاتصال',
        cls: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
      };
    }
    return {
      text: 'غير متصل',
      cls: 'bg-slate-800 text-slate-300 border-white/15',
    };
  })();

  return (
    <div className="glass-card p-6 border border-cyan-500/30 bg-[#0b111c]/95 space-y-6" dir="rtl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-black text-cyan-300">
            <Activity size={16} />
            <span>شاشة اختبار وفحص اتصال OBD2 الحقيقي</span>
          </div>
          <h2 className="text-xl font-black text-white">
            التحقق المباشر من العتاد وبروتوكول ELM327 ووحدة التحكم ECU
          </h2>
          <p className="text-xs text-slate-300">
            تعرض هذه الشاشة نتائج الاتصال الحقيقية فقط من جهاز ELM327 دون أي قيم افتراضية أو محاكاة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onReconnect && !isConnected && report && (
            <button
              type="button"
              onClick={onReconnect}
              disabled={isTesting}
              className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-black flex items-center gap-1.5"
            >
              <RefreshCw size={15} />
              إعادة الاتصال
            </button>
          )}
          <button
            type="button"
            onClick={onRunTest}
            disabled={isTesting || !isConnected}
            className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-45 text-slate-950 text-xs font-black flex items-center gap-1.5"
          >
            {isTesting ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
            تشغيل اختبار الاتصال الآن
          </button>
        </div>
      </div>

      {/* Honest platform notice when running on Vercel browser instead of Capacitor Android APK */}
      {!isNativeAndroid && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-950/25 p-4 flex items-start gap-3 text-xs text-amber-100 leading-relaxed">
          <ShieldAlert size={18} className="text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-black text-amber-300">
              وضع متصفح الويب (Vercel) — القيود البرمجية الفعلية
            </p>
            <p>
              المتصفح لا يستطيع فتح قناة <strong>Bluetooth Classic SPP (RFCOMM)</strong> ولا فتح <strong>TCP Socket مباشر نحو 192.168.0.10:35000</strong>. لتنفيذ الاتصال الحقيقي عبر هاتف Android، ثبّت حزمة <strong>Car DZ Android APK</strong> المبنية عبر Capacitor والمزودة بالجسر البرمجي الأصلي <code className="font-mono text-amber-300">ObdNativePlugin</code>.
            </p>
          </div>
        </div>
      )}

      {/* Explicit real error banner */}
      {(connectionError || report?.errorMessage) && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/35 p-4 flex items-start gap-3 text-xs sm:text-sm text-rose-100">
          <AlertTriangle size={19} className="text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-black text-rose-300">تفاصيل فشل الاتصال الحقيقي:</p>
            <p>{report?.errorMessage || connectionError}</p>
          </div>
        </div>
      )}

      {/* 5 Mandatory Diagnostic Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {/* 1. Device Type */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
            <span>نوع الجهاز</span>
            {report?.deviceTypeLabel?.includes('Wi-Fi') ? (
              <Wifi size={15} className="text-indigo-400" />
            ) : (
              <Bluetooth size={15} className="text-cyan-400" />
            )}
          </div>
          <p className="text-xs sm:text-sm font-black text-white">
            {report?.deviceTypeLabel || 'لم يُحدد جهاز بعد'}
          </p>
          <p className="text-[11px] text-slate-400 truncate" dir="ltr">
            {report?.deviceName || '---'}
          </p>
        </div>

        {/* 2. Connection Status */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
            <span>حالة الاتصال</span>
            <Activity size={15} className="text-emerald-400" />
          </div>
          <span className={cn('inline-block px-2.5 py-1 rounded-lg border text-[11px] font-black', stateBadge.cls)}>
            {stateBadge.text}
          </span>
          <p className="text-[11px] text-slate-400">
            {report?.elmVersion ? `ELM: ${report.elmVersion}` : 'بانتظار التهيئة ATZ'}
          </p>
        </div>

        {/* 3. Data Transfer Speed */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5 tabular-nums">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
            <span>سرعة نقل البيانات</span>
            <Zap size={15} className="text-amber-400" />
          </div>
          <p className="text-sm font-black text-white">
            {report?.transferSpeedBps ? `${report.transferSpeedBps.toLocaleString()} B/s` : 'غير مقاس'}
          </p>
          <p className="text-[11px] text-slate-300">
            زمن الاستجابة: {report?.latencyMs !== null && report?.latencyMs !== undefined ? `${report.latencyMs} ms` : '---'}
          </p>
        </div>

        {/* 4. ECU Read Success */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
            <span>نجاح قراءة ECU</span>
            <Cpu size={15} className={report?.ecuReadSuccess ? 'text-emerald-400' : 'text-slate-500'} />
          </div>
          <p className={cn('text-sm font-black', report?.ecuReadSuccess ? 'text-emerald-300' : 'text-slate-300')}>
            {report ? (report.ecuReadSuccess ? 'ناجح ✓' : 'فشل ✕') : 'غير مختبر'}
          </p>
          <p className="text-[11px] text-slate-400 truncate">
            {report?.protocolName || 'لم يُكتشف البروتوكول'}
          </p>
        </div>

        {/* 5. DTC Read Success */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5 tabular-nums">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
            <span>نجاح قراءة الأعطال</span>
            <CheckCircle2 size={15} className={report?.dtcReadSuccess ? 'text-emerald-400' : 'text-slate-500'} />
          </div>
          <p className={cn('text-sm font-black', report?.dtcReadSuccess ? 'text-emerald-300' : 'text-slate-300')}>
            {report ? (report.dtcReadSuccess ? 'ناجح ✓' : 'فشل ✕') : 'غير مختبر'}
          </p>
          <p className="text-[11px] text-slate-400">
            {report?.dtcReadSuccess
              ? `مؤكد: ${report.dtcCounts.confirmed} · معلق: ${report.dtcCounts.pending} · دائم: ${report.dtcCounts.permanent}`
              : 'Mode 03 / 07 / 0A'}
          </p>
        </div>
      </div>

      {/* Real ECU Info & Live Sensor Snapshot */}
      {report && report.ecuReadSuccess && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/15 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-emerald-300">
                بيانات وحدة التحكم والحساسات الحقيقية المقروءة من السيارة
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                {report.ecuSummary}
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
              {new Date(report.testedAt).toLocaleTimeString('ar-DZ')}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 tabular-nums">
            <div className="rounded-xl bg-black/35 border border-white/10 p-3">
              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                <Gauge size={13} className="text-cyan-400" /> RPM
              </span>
              <strong className="text-sm text-white block mt-1">
                {fmt(report.liveSnapshot?.rpm, 'د/د')}
              </strong>
            </div>

            <div className="rounded-xl bg-black/35 border border-white/10 p-3">
              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                <Activity size={13} className="text-emerald-400" /> السرعة
              </span>
              <strong className="text-sm text-white block mt-1">
                {fmt(report.liveSnapshot?.speedKmh, 'كم/س')}
              </strong>
            </div>

            <div className="rounded-xl bg-black/35 border border-white/10 p-3">
              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                <Thermometer size={13} className="text-rose-400" /> حرارة المحرك
              </span>
              <strong className="text-sm text-white block mt-1">
                {fmt(report.liveSnapshot?.coolantTempC, '°C')}
              </strong>
            </div>

            <div className="rounded-xl bg-black/35 border border-white/10 p-3">
              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                <Cpu size={13} className="text-amber-400" /> حمل المحرك (0104)
              </span>
              <strong className="text-sm text-white block mt-1">
                {fmt(report.liveSnapshot?.engineLoadPct, '%')}
              </strong>
            </div>

            <div className="rounded-xl bg-black/35 border border-white/10 p-3">
              <span className="text-[11px] text-slate-400 block">البطارية</span>
              <strong className="text-sm text-white block mt-1">
                {fmt(report.liveSnapshot?.batteryV, 'V', 2)}
              </strong>
            </div>

            <div className="rounded-xl bg-black/35 border border-white/10 p-3">
              <span className="text-[11px] text-slate-400 block">الحساسات المدعومة</span>
              <strong className="text-sm text-cyan-300 block mt-1">
                {report.supportedPidsCount} PID
              </strong>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <p className="text-xs text-slate-300">
              يمكنك الآن تمرير هذه القراءات الحقيقية والأكواد مباشرة إلى محرك التحليل الذكي في Car DZ.
            </p>
            <button
              type="button"
              onClick={onSendRealDataToAi}
              disabled={aiLoading}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-black flex items-center gap-2 shadow-lg"
            >
              {aiLoading ? <Loader2 size={15} className="animate-spin" /> : <Bot size={16} />}
              تمرير البيانات الحقيقية للتحليل بالذكاء الاصطناعي
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
