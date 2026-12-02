import React from 'react';
import {
  Printer,
  Share2,
  Download,
  X,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  FileText,
} from 'lucide-react';
import { DiagnosticSession } from '../types';
import { toast } from 'sonner';

interface PrintableReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: DiagnosticSession;
}

const SEVERITY_TEXT: Record<number, string> = {
  1: 'درجة 1/4 — بسيط (توصية بالمتابعة)',
  2: 'درجة 2/4 — متوسط (فحص قريب)',
  3: 'درجة 3/4 — مرتفع (إصلاح عاجل)',
  4: 'درجة 4/4 — حرج (توقف عن القيادة)',
};

const DRIVE_SAFETY_TEXT: Record<string, string> = {
  safe: 'يمكن مواصلة القيادة بحذر حتى الورشة',
  caution: 'قيادة محدودة بحذر — تجنب السرعة والضغط',
  stop_immediately: 'يجب التوقف فوراً وعدم مواصلة السير',
};

export default function PrintableReportModal({
  isOpen,
  onClose,
  session,
}: PrintableReportModalProps) {
  if (!isOpen) return null;

  const handlePrintPdf = () => {
    window.print();
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(session, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ai-mechanic-dz-${session.vehicle.brand || 'vehicle'}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('تم تحميل ملف التقرير بصيغة JSON');
  };

  const buildPlainTextSummary = () => {
    const lines: string[] = [
      '=== تقرير تشخيص AI Mechanic DZ ===',
      `التاريخ: ${new Date(session.createdAt).toLocaleString('ar-DZ')}`,
      `السيارة: ${session.vehicle.brand} ${session.vehicle.model} ${session.vehicle.year} (${session.vehicle.engine})`,
      `VIN: ${session.vehicle.vin || 'غير متوفر'}`,
      `الأكواد المؤكدة: ${session.confirmedDtcs.map(d => d.code).join(', ') || 'لا يوجد'}`,
      `الأكواد المعلقة: ${session.pendingDtcs.map(d => d.code).join(', ') || 'لا يوجد'}`,
      `الأكواد الدائمة: ${session.permanentDtcs.map(d => d.code).join(', ') || 'لا يوجد'}`,
    ];

    if (session.aiReport) {
      lines.push('', `الخلاصة (بالدارجة): ${session.aiReport.overallVerdictDarija}`);
      session.aiReport.diagnoses.forEach(diag => {
        lines.push(
          '',
          `• [${diag.code}] ${diag.faultName}`,
          `  - الدارجة: ${diag.darijaExplanation}`,
          `  - الخطورة: ${diag.severityLevel}/4 | ${DRIVE_SAFETY_TEXT[diag.driveSafety] || diag.driveSafetyNote}`,
          `  - القطع: ${diag.partsCostText} | الأجرة: ${diag.laborCostText}`
        );
      });
    }
    return lines.join('\n');
  };

  const handleShare = async () => {
    const summary = buildPlainTextSummary();
    if (navigator.share) {
      try {
        await navigator.share({
          title: `تقرير فحص ${session.vehicle.brand} ${session.vehicle.model}`,
          text: summary,
        });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(summary);
      toast.success('تم نسخ ملخص التقرير جاهزاً للمشاركة في واتساب أو ماسنجر');
    } catch {
      toast.error('تعذر نسخ الملخص تلقائياً');
    }
  };

  const latestTelemetry =
    session.telemetryHistory.length > 0
      ? session.telemetryHistory[session.telemetryHistory.length - 1]
      : null;

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:static print:p-0 print:bg-white print:block"
      dir="rtl"
    >
      <div className="bg-white text-slate-900 w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col print:max-h-none print:shadow-none print:rounded-none">
        {/* Top Modal Controls (hidden on print) */}
        <div className="bg-slate-900 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2 text-sm font-black">
            <FileText size={18} className="text-emerald-400" />
            <span>معاينة التقرير الفني القابل للطباعة والحفظ PDF</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5"
            >
              <Printer size={15} />
              حفظ كـ PDF / طباعة
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Share2 size={15} />
              مشاركة / نسخ
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Download size={15} />
              JSON
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-rose-500/30 text-white"
              aria-label="إغلاق"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div
          id="ai-mechanic-print-report"
          className="print-report-sheet p-5 sm:p-8 overflow-y-auto space-y-6 text-slate-900 bg-white print:overflow-visible"
        >
          {/* Report Header */}
          <div className="border-b-2 border-slate-900 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-black text-slate-900">
                AI Mechanic DZ — تقرير التشخيص الذكي للسيارة
              </h1>
              <p className="text-xs text-slate-600 font-bold mt-1">
                تقرير فني ثلاثي اللغات (دارجة جزائرية · عربية فصحى · فرنسية تقنية)
              </p>
            </div>
            <div className="text-xs text-slate-700 font-bold tabular-nums sm:text-left">
              <p>التاريخ: {new Date(session.createdAt).toLocaleString('ar-DZ')}</p>
              <p>البروتوكول: {session.protocol?.protocolName || 'فحص يدوي / بيانات مدخلة'}</p>
            </div>
          </div>

          {/* Vehicle Identification */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
            <div>
              <span className="text-slate-500 block">السيارة والموديل</span>
              <strong className="text-slate-900">
                {session.vehicle.brand || '--'} {session.vehicle.model || ''} ({session.vehicle.year || '--'})
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">المحرك والوقود</span>
              <strong className="text-slate-900">
                {session.vehicle.engine || '--'} · {session.vehicle.fuelType || '--'}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">رقم الشاسيه (VIN)</span>
              <strong className="text-slate-900 font-mono" dir="ltr">
                {session.vehicle.vin || 'غير متوفر من ECU'}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">الولاية / العداد</span>
              <strong className="text-slate-900 tabular-nums">
                {session.vehicle.wilaya || '--'} · {session.vehicle.mileage ? `${session.vehicle.mileage} كم` : '--'}
              </strong>
            </div>
          </div>

          {/* Separated DTC Categories */}
          <div className="space-y-3">
            <h2 className="text-base font-black text-slate-900">1. تصنيف أكواد الأعطال المقروءة (DTCs)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="border border-rose-200 bg-rose-50 rounded-xl p-3">
                <p className="font-black text-rose-800 mb-1.5">أكواد مؤكدة (Mode 03 / يدوي)</p>
                {session.confirmedDtcs.length > 0 ? (
                  <ul className="space-y-1">
                    {session.confirmedDtcs.map(d => (
                      <li key={`conf_${d.code}`} className="font-bold text-slate-800">
                        <span className="font-mono text-rose-700">{d.code}</span>: {d.definition.titleDarija}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-500">لا توجد أكواد مؤكدة</p>
                )}
              </div>

              <div className="border border-amber-200 bg-amber-50 rounded-xl p-3">
                <p className="font-black text-amber-800 mb-1.5">أكواد معلقة (Pending Mode 07)</p>
                {session.pendingDtcs.length > 0 ? (
                  <ul className="space-y-1">
                    {session.pendingDtcs.map(d => (
                      <li key={`pend_${d.code}`} className="font-bold text-slate-800">
                        <span className="font-mono text-amber-700">{d.code}</span>: {d.definition.titleDarija}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-500">لا توجد أكواد معلقة</p>
                )}
              </div>

              <div className="border border-slate-200 bg-slate-50 rounded-xl p-3">
                <p className="font-black text-slate-800 mb-1.5">أكواد دائمة (Permanent Mode 0A)</p>
                {session.permanentDtcs.length > 0 ? (
                  <ul className="space-y-1">
                    {session.permanentDtcs.map(d => (
                      <li key={`perm_${d.code}`} className="font-bold text-slate-800">
                        <span className="font-mono text-slate-700">{d.code}</span>: {d.definition.titleDarija}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-500">لا توجد أكواد دائمة</p>
                )}
              </div>
            </div>
          </div>

          {/* Freeze Frame & Live Snapshot */}
          {(session.freezeFrame || latestTelemetry) && (
            <div className="space-y-2">
              <h2 className="text-base font-black text-slate-900">2. لقطة لحظة العطل (Freeze Frame) وآخر القراءات</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200 tabular-nums">
                <div>حرارة التبريد: <strong>{latestTelemetry?.coolantTempC ?? session.freezeFrame?.coolantTempC ?? 'غير متوفر'} °C</strong></div>
                <div>RPM: <strong>{latestTelemetry?.rpm ?? session.freezeFrame?.rpm ?? 'غير متوفر'}</strong></div>
                <div>السرعة: <strong>{latestTelemetry?.speedKmh ?? session.freezeFrame?.speedKmh ?? 'غير متوفر'} كم/س</strong></div>
                <div>البطارية: <strong>{latestTelemetry?.batteryV ? `${latestTelemetry.batteryV.toFixed(2)} V` : 'غير متوفر'}</strong></div>
                <div>MAF: <strong>{latestTelemetry?.mafGs ?? session.freezeFrame?.mafGs ?? 'غير متوفر'} g/s</strong></div>
                <div>MAP: <strong>{latestTelemetry?.mapKpa ?? session.freezeFrame?.mapKpa ?? 'غير متوفر'} kPa</strong></div>
                <div>STFT: <strong>{latestTelemetry?.stftPct ?? session.freezeFrame?.stftPct ?? 'غير متوفر'} %</strong></div>
                <div>LTFT: <strong>{latestTelemetry?.ltftPct ?? session.freezeFrame?.ltftPct ?? 'غير متوفر'} %</strong></div>
              </div>
            </div>
          )}

          {/* AI Trilingual Diagnosis Report */}
          {session.aiReport && (
            <div className="space-y-4">
              <h2 className="text-base font-black text-slate-900">3. التحليل الذكي ثلاثي اللغات وخطة الإصلاح</h2>

              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2 text-xs">
                <p><strong className="text-emerald-900">الخلاصة بالدارجة:</strong> {session.aiReport.overallVerdictDarija}</p>
                <p><strong className="text-emerald-900">الفصحى:</strong> {session.aiReport.overallVerdictArabic}</p>
                <p dir="ltr" className="font-mono text-slate-700"><strong>FR:</strong> {session.aiReport.overallVerdictFrench}</p>
              </div>

              {session.aiReport.diagnoses.map((diag, index) => (
                <div key={`${diag.code}_${index}`} className="border border-slate-300 rounded-xl p-4 space-y-3 break-inside-avoid">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-2">
                    <div>
                      <span className="font-mono text-sm font-black text-slate-900">{diag.code}</span>
                      <span className="text-xs font-bold text-slate-500 mr-2">({diag.codeCategory})</span>
                      <h3 className="text-base font-black text-slate-900">{diag.faultName}</h3>
                    </div>
                    <div className="text-xs font-bold text-left tabular-nums">
                      <p className="text-slate-900">{SEVERITY_TEXT[diag.severityLevel] || `درجة ${diag.severityLevel}/4`}</p>
                      <p className="text-emerald-800">{DRIVE_SAFETY_TEXT[diag.driveSafety] || diag.driveSafetyNote}</p>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs leading-relaxed">
                    <p><strong>بالدارجة:</strong> {diag.darijaExplanation}</p>
                    <p><strong>بالعربية الفصحى:</strong> {diag.arabicExplanation}</p>
                    <p dir="ltr" className="text-slate-700"><strong>Français technique:</strong> {diag.frenchExplanation}</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-lg">
                    <div>
                      <strong className="block mb-1 text-slate-900">الأسباب المحتملة (احتمالات مرتبة):</strong>
                      <ul className="list-disc pr-4 space-y-0.5 text-slate-700">
                        {diag.probableCauses.map((c, idx) => (
                          <li key={idx}>
                            {c.cause} <span className="font-mono font-bold">({c.probability}%)</span> — {c.note}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-1.5">
                      <div>
                        <strong className="block text-slate-900">القطع التي يجب فحصها:</strong>
                        <p className="text-slate-700">{diag.partsToCheck.join(' · ')}</p>
                      </div>
                      <div>
                        <strong className="block text-slate-900">الاختبارات المؤكدة / المستبعدة للعطل:</strong>
                        <ul className="list-disc pr-4 text-slate-700">
                          {diag.confirmationTests.map((t, i) => <li key={i}>{t}</li>)}
                        </ul>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-200 tabular-nums">
                    <div>
                      <strong>الحل المقترح:</strong> {diag.proposedFix}
                    </div>
                    <div className="space-y-0.5">
                      <p><strong>تكلفة قطع الغيار (دج):</strong> {diag.partsCostText}</p>
                      <p><strong>أجرة الميكانيكي (دج):</strong> {diag.laborCostText}</p>
                      <p><strong>المدة التقريبية:</strong> {diag.repairDuration} · <strong>الثقة:</strong> {diag.confidencePercent}% (تقديرية)</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Mandatory Safety & Scope Disclaimers */}
          <div className="border border-amber-300 bg-amber-50 rounded-xl p-4 space-y-1.5 text-xs text-slate-800">
            <p className="font-black text-amber-900 flex items-center gap-1.5">
              <AlertTriangle size={15} />
              تنبيهات تقنية وقانونية هامة:
            </p>
            <p>
              • {session.aiReport?.confirmedVsProbabilitiesNote || 'الأكواد المقروءة من الذاكرة حقائق إلكترونية مؤكدة، بينما الأسباب والتكاليف واحتمالات الخلل هي فرضيات تشخيصية تقديرية تتطلب التحقق بالقياس الميداني قبل شراء أي قطعة.'}
            </p>
            <p>
              • {session.aiReport?.mechanicalLimitationsNote || 'فحص OBD-II لا يشخص الأعطال الميكانيكية البحتة غير المزودة بحساسات إلكترونية مثل تآكل ديسك وبلاطو الأمبرياج، أصوات السيسبونسيو، تآكل المكابح، أو الخلل الداخلي الميكانيكي للمحرك.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
