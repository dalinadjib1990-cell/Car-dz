import React, { useEffect, useRef, useState } from 'react';
import {
  Smartphone,
  Copy,
  Check,
  Radio,
  Power,
  Terminal,
  Plus,
  Trash2,
  Wifi,
  AlertTriangle,
} from 'lucide-react';
import { VirtualEcuState, processElm327Command } from '../obd/elm327Responder';
import { toast } from 'sonner';
import { cn } from '../../../lib/utils';
import { getConfiguredApiBaseUrl, resolveApiUrl } from '../../../utils/apiUrl';

interface SecondPhoneLinkPanelProps {
  onClose?: () => void;
}

export default function SecondPhoneLinkPanel({ onClose }: SecondPhoneLinkPanelProps) {
  const [subMode, setSubMode] = useState<'phone-ecu' | 'termux-wifi'>('phone-ecu');
  const [pairingCode, setPairingCode] = useState<string>('');
  const [hostToken, setHostToken] = useState<string>('');
  const [isHosting, setIsHosting] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  const [commandLogs, setCommandLogs] = useState<{ dir: string; ts: string }[]>([]);
  const [newDtc, setNewDtc] = useState('');

  const [ecuState, setEcuState] = useState<VirtualEcuState>({
    ignitionOn: true,
    vin: 'VF15R040H57123456',
    rpm: 850,
    speedKmh: 0,
    coolantTempC: 88,
    batteryV: 14.1,
    mafGs: 3.4,
    mapKpa: 34,
    stftPct: 1.5,
    ltftPct: 2.3,
    throttlePct: 12,
    o2B1S1V: 0.48,
    o2B1S2V: 0.62,
    confirmedDtcs: ['P0420', 'P0301'],
    pendingDtcs: ['P0128'],
    permanentDtcs: [],
  });

  const ecuStateRef = useRef<VirtualEcuState>(ecuState);
  ecuStateRef.current = ecuState;
  const hostingRef = useRef(false);
  hostingRef.current = isHosting;

  const stopHosting = async () => {
    hostingRef.current = false;
    setIsHosting(false);
    if (pairingCode) {
      await fetch(resolveApiUrl('/api/obd/relay/disconnect'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: pairingCode }),
      }).catch(() => {});
    }
    setPairingCode('');
    setHostToken('');
  };

  useEffect(() => {
    return () => {
      hostingRef.current = false;
    };
  }, []);

  const startHostingPhoneEcu = async () => {
    setIsRegistering(true);
    try {
      const res = await fetch(resolveApiUrl('/api/obd/relay/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: 'هاتف ثانٍ (جهاز ELM327 / ECU)' }),
      });
      const data = await res.json();
      if (!res.ok || !data.code || !data.token) {
        throw new Error(data.error || 'تعذر إنشاء رمز الربط');
      }

      setPairingCode(data.code);
      setHostToken(data.token);
      setIsHosting(true);
      hostingRef.current = true;
      setCommandLogs([{ dir: `تم تفعيل وضع المرسل بالكود: ${data.code}`, ts: new Date().toLocaleTimeString('ar-DZ') }]);
      toast.success(`جاهز للربط! أدخل الكود ${data.code} على الهاتف الأول`);

      // Continuous long-poll loop responding with real hex frames
      const loop = async (code: string, token: string) => {
        while (hostingRef.current) {
          try {
            const pRes = await fetch(
              resolveApiUrl(`/api/obd/relay/poll?code=${encodeURIComponent(code)}&token=${encodeURIComponent(token)}`)
            );
            if (!pRes.ok) {
              if (pRes.status === 404) {
                toast.error('انتهت جلسة الربط على الخادم');
                setIsHosting(false);
                hostingRef.current = false;
                break;
              }
              await new Promise(r => setTimeout(r, 1000));
              continue;
            }
            const item = await pRes.json();
            if (item?.commandId && item?.command) {
              const rawReply = processElm327Command(item.command, ecuStateRef.current, () => {
                setEcuState(prev => ({
                  ...prev,
                  confirmedDtcs: [],
                  pendingDtcs: [],
                }));
              });

              await fetch(resolveApiUrl('/api/obd/relay/respond'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  code,
                  token,
                  commandId: item.commandId,
                  raw: rawReply,
                }),
              });

              setCommandLogs(prev => [
                { dir: `RX: ${item.command}  →  TX: ${rawReply.replace(/\n/g, ' | ')}`, ts: new Date().toLocaleTimeString('ar-DZ') },
                ...prev.slice(0, 29),
              ]);
            }
          } catch {
            await new Promise(r => setTimeout(r, 1200));
          }
        }
      };

      loop(data.code, data.token);
    } catch (err: any) {
      toast.error(err?.message || 'تعذر بدء وضع المرسل');
    } finally {
      setIsRegistering(false);
    }
  };

  const handleCopyCode = async () => {
    if (!pairingCode) return;
    try {
      await navigator.clipboard.writeText(pairingCode);
      setCopiedCode(true);
      toast.success('تم نسخ رمز الربط');
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {}
  };

  const addDtcToEcu = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newDtc.trim().toUpperCase();
    if (!/^[PCBU][0-9A-F]{4}$/.test(cleaned)) {
      toast.error('أدخل كوداً صحيحاً مثل P0401');
      return;
    }
    setEcuState(prev => ({
      ...prev,
      confirmedDtcs: prev.confirmedDtcs.includes(cleaned)
        ? prev.confirmedDtcs
        : [cleaned, ...prev.confirmedDtcs],
    }));
    setNewDtc('');
  };

  const configuredBase = getConfiguredApiBaseUrl();
  const appOrigin = configuredBase || (typeof window !== 'undefined' && !window.location.origin.includes('localhost')
    ? window.location.origin
    : 'https://your-car-dz-app.vercel.app');
  const nodeBridgeSnippet = `// احفظ الملف باسم obd-wifi-bridge.mjs وشغّله عبر Termux أو Node.js:
// node obd-wifi-bridge.mjs
import net from 'node:net';
const APP = '${appOrigin}';
const ELM_HOST = '192.168.0.10'; // IP جهاز ELM327 Wi-Fi
const ELM_PORT = 35000;

const sock = net.createConnection({ host: ELM_HOST, port: ELM_PORT });
let buf = '', pending = null;
sock.on('data', d => {
  buf += d.toString('ascii');
  if (buf.includes('>') && pending) { pending(buf.split('>')[0].trim()); buf = ''; pending = null; }
});
sock.on('connect', async () => {
  const reg = await fetch(APP + '/api/obd/relay/register', {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ label: 'Wi-Fi ELM327 (' + ELM_HOST + ')' })
  }).then(r => r.json());
  console.log('==> رمز الربط داخل التطبيق:', reg.code);
  while (true) {
    const q = await fetch(APP + '/api/obd/relay/poll?code=' + reg.code + '&token=' + reg.token).then(r => r.json());
    if (q.commandId) {
      const raw = await new Promise(res => { pending = res; buf = ''; sock.write(q.command + '\\r'); setTimeout(() => pending && res(buf.trim() || 'NO DATA'), 4500); });
      await fetch(APP + '/api/obd/relay/respond', {
        method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ code: reg.code, token: reg.token, commandId: q.commandId, raw })
      });
    }
  }
});`;

  return (
    <div className="glass-card border border-cyan-500/35 bg-[#0a1320]/95 p-5 sm:p-6 space-y-5" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2.5">
          <Smartphone size={20} className="text-cyan-400" />
          <div>
            <h3 className="text-base sm:text-lg font-black text-white">
              تشغيل هذا الهاتف كمرسل ELM327 / أو ربط Wi-Fi المحلي
            </h3>
            <p className="text-xs text-slate-300">
              لتجربة اتصال حقيقي بين هاتفين (قبل شراء قطعة OBD2) أو لتمرير قطعة Wi-Fi محلية عبر جسر Termux.
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300"
          >
            إغلاق
          </button>
        )}
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubMode('phone-ecu')}
          className={cn(
            'px-4 py-2 rounded-xl text-xs font-black border flex items-center gap-2',
            subMode === 'phone-ecu'
              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
              : 'bg-white/5 text-slate-300 border-white/10'
          )}
        >
          <Radio size={15} />
          الهاتف الثاني كمرسل ECU / ELM327 للاختبار الحي
        </button>
        <button
          type="button"
          onClick={() => setSubMode('termux-wifi')}
          className={cn(
            'px-4 py-2 rounded-xl text-xs font-black border flex items-center gap-2',
            subMode === 'termux-wifi'
              ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
              : 'bg-white/5 text-slate-300 border-white/10'
          )}
        >
          <Wifi size={15} />
          جسر Wi-Fi ELM327 (Termux / حاسوب)
        </button>
      </div>

      {subMode === 'phone-ecu' && (
        <div className="space-y-5">
          {!isHosting ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-4">
              <div className="text-xs sm:text-sm text-slate-200 space-y-1.5 leading-relaxed">
                <p>
                  <strong>كيف تختبر بين هاتفين الآن؟</strong>
                </p>
                <p>1. افتح نفس صفحة التطبيق هذه على <strong>الهاتف الثاني</strong>، واضغط على الزر أدناه لتوليد رمز ربط من 6 أرقام.</p>
                <p>2. على <strong>الهاتف الأول</strong>، أدخل رمز الربط في خانة «الربط الحقيقي عبر رمز من 6 أرقام» واضغط اتصال.</p>
                <p>3. سيبدأ تبادل أوامر <code className="font-mono text-cyan-300">ATZ / 0100 / 010C / 03 / 0902</code> بالبروتوكول الحقيقي بين الهاتفين مباشرة!</p>
              </div>
              <button
                type="button"
                onClick={startHostingPhoneEcu}
                disabled={isRegistering}
                className="px-6 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-sm font-black flex items-center gap-2"
              >
                <Radio size={17} />
                {isRegistering ? 'جاري إنشاء رمز الربط...' : 'تفعيل وضع المرسل (إنشاء كود من 6 أرقام)'}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Active Pairing Code Box */}
              <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/25 p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-bold text-emerald-300 block">أدخل هذا الرمز في الهاتف الأول للاتصال:</span>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-4xl font-mono font-black tracking-[0.2em] text-white tabular-nums" dir="ltr">
                      {pairingCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1"
                    >
                      {copiedCode ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                      نسخ
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={stopHosting}
                  className="px-4 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/35 text-xs font-black flex items-center gap-1.5"
                >
                  <Power size={15} />
                  إيقاف البث
                </button>
              </div>

              {/* Interactive Vehicle State Sliders */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <strong className="text-sm text-white">حالة المحرك والحساسات المرسَلة</strong>
                    <button
                      type="button"
                      onClick={() => setEcuState(s => ({ ...s, ignitionOn: !s.ignitionOn }))}
                      className={cn(
                        'px-3 py-1 rounded-lg font-black border',
                        ecuState.ignitionOn
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                      )}
                    >
                      {ecuState.ignitionOn ? 'السويتش ON' : 'السويتش OFF'}
                    </button>
                  </div>

                  <div className="space-y-2 tabular-nums">
                    <label className="block">
                      <span className="flex justify-between text-slate-300">
                        <span>دورات المحرك (RPM)</span>
                        <strong className="text-cyan-300">{ecuState.rpm} RPM</strong>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={5500}
                        step={50}
                        value={ecuState.rpm}
                        onChange={e => setEcuState(s => ({ ...s, rpm: Number(e.target.value) }))}
                        className="w-full accent-cyan-400"
                      />
                    </label>

                    <label className="block">
                      <span className="flex justify-between text-slate-300">
                        <span>حرارة سائل التبريد (°C)</span>
                        <strong className="text-rose-300">{ecuState.coolantTempC} °C</strong>
                      </span>
                      <input
                        type="range"
                        min={20}
                        max={120}
                        value={ecuState.coolantTempC}
                        onChange={e => setEcuState(s => ({ ...s, coolantTempC: Number(e.target.value) }))}
                        className="w-full accent-rose-400"
                      />
                    </label>

                    <label className="block">
                      <span className="flex justify-between text-slate-300">
                        <span>السرعة (كم/س)</span>
                        <strong className="text-emerald-300">{ecuState.speedKmh} km/h</strong>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={160}
                        value={ecuState.speedKmh}
                        onChange={e => setEcuState(s => ({ ...s, speedKmh: Number(e.target.value) }))}
                        className="w-full accent-emerald-400"
                      />
                    </label>

                    <label className="block">
                      <span className="flex justify-between text-slate-300">
                        <span>جهد البطارية (V)</span>
                        <strong className="text-amber-300">{ecuState.batteryV.toFixed(1)} V</strong>
                      </span>
                      <input
                        type="range"
                        min={11.0}
                        max={15.0}
                        step={0.1}
                        value={ecuState.batteryV}
                        onChange={e => setEcuState(s => ({ ...s, batteryV: Number(e.target.value) }))}
                        className="w-full accent-amber-400"
                      />
                    </label>
                  </div>

                  {/* Active Faults on Host Phone */}
                  <div className="pt-2 border-t border-white/10 space-y-2">
                    <span className="font-bold text-slate-300 block">أكواد الأعطال المخزنة على هذا الهاتف:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {ecuState.confirmedDtcs.map(c => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setEcuState(s => ({ ...s, confirmedDtcs: s.confirmedDtcs.filter(x => x !== c) }))}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/35 text-rose-200 font-mono font-bold flex items-center gap-1"
                        >
                          {c} <Trash2 size={11} />
                        </button>
                      ))}
                    </div>
                    <form onSubmit={addDtcToEcu} className="flex gap-2">
                      <input
                        type="text"
                        value={newDtc}
                        onChange={e => setNewDtc(e.target.value.toUpperCase())}
                        placeholder="أضف كوداً (مثال P0401)"
                        className="flex-1 bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 font-mono text-white"
                        dir="ltr"
                      />
                      <button type="submit" className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-black flex items-center gap-1">
                        <Plus size={13} /> أضف
                      </button>
                    </form>
                  </div>
                </div>

                {/* Live Hex Command Log */}
                <div className="rounded-2xl border border-white/10 bg-black/45 p-4 flex flex-col justify-between">
                  <div className="flex items-center gap-2 text-xs font-black text-cyan-300 mb-2">
                    <Terminal size={15} />
                    <span>سجل أوامر ELM327 المتبادلة بالزمن الحقيقي</span>
                  </div>
                  <div className="h-60 overflow-y-auto space-y-1 font-mono text-[11px] text-slate-300" dir="ltr">
                    {commandLogs.map((l, idx) => (
                      <p key={idx} className="border-b border-white/5 pb-1">
                        <span className="text-slate-500">[{l.ts}]</span> {l.dir}
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {subMode === 'termux-wifi' && (
        <div className="space-y-3 text-xs">
          <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3.5 text-amber-200 flex items-start gap-2">
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            <span>
              عند شراء قطعة <strong>ELM327 Wi-Fi</strong> (`192.168.0.10:35000`) مستقبلاً: لأن المتصفح السحابي لا يفتح TCP Socket محلي مباشرة، شغّل هذا السكربت البسيط بـ <strong>Node.js / Termux</strong> على جهاز متصل بواي فاي القطعة وسيعطيك رمز ربط من 6 أرقام يعمل فوراً مع التطبيق!
            </span>
          </div>
          <div className="relative">
            <pre className="bg-black/60 border border-white/10 rounded-xl p-4 overflow-x-auto text-[11px] text-emerald-300 font-mono" dir="ltr">
              {nodeBridgeSnippet}
            </pre>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(nodeBridgeSnippet);
                setCopiedScript(true);
                toast.success('تم نسخ سكربت الجسر');
                setTimeout(() => setCopiedScript(false), 2000);
              }}
              className="absolute top-3 right-3 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1"
            >
              {copiedScript ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              نسخ السكربت
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
