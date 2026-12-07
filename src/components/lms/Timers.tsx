import { useEffect, useRef, useState } from 'react';
import { Hourglass, PauseCircle, Timer, TimerReset } from 'lucide-react';

/** mm:ss (หรือ h:mm:ss เมื่อเกิน 1 ชั่วโมง) */
export function clock(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds)); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`;
}

/** นับเฉพาะวินาทีที่ผู้เรียนใช้งานจริง: หน้าต่างต้องแสดงอยู่ และมีการเลื่อน คลิก หรือพิมพ์ภายใน idleSeconds */
export function useActiveTimer(idleSeconds: number, startAt = 0) {
  const [seconds, setSeconds] = useState(startAt); const [idle, setIdle] = useState(false);
  const last = useRef(Date.now());
  useEffect(() => {
    const touch = () => { last.current = Date.now(); };
    const events: (keyof WindowEventMap)[] = ['mousemove', 'keydown', 'scroll', 'touchstart', 'click', 'pointerdown'];
    events.forEach(e => window.addEventListener(e, touch, { passive: true }));
    const tick = window.setInterval(() => {
      const quiet = (Date.now() - last.current) / 1000 > idleSeconds;
      const away = typeof document !== 'undefined' && document.visibilityState === 'hidden';
      setIdle(quiet || away);
      if (!quiet && !away) setSeconds(s => s + 1);
    }, 1000);
    return () => { events.forEach(e => window.removeEventListener(e, touch)); window.clearInterval(tick); };
  }, [idleSeconds]);
  return { seconds, idle };
}

/** นับถอยหลังถึงเวลาที่กำหนด (อิงนาฬิกาจริง รีเฟรชหน้าแล้วไม่หลุด) เรียก onExpire ครั้งเดียว */
export function useCountdown(deadline: number | undefined, onExpire: () => void) {
  const [now, setNow] = useState(() => Date.now()); const fired = useRef(false); const expire = useRef(onExpire);
  useEffect(() => { expire.current = onExpire; });
  useEffect(() => { fired.current = false; }, [deadline]);
  useEffect(() => {
    if (deadline === undefined) return;
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [deadline]);
  const left = deadline === undefined ? undefined : Math.max(0, Math.ceil((deadline - now) / 1000));
  useEffect(() => { if (left === 0 && !fired.current) { fired.current = true; expire.current(); } }, [left]);
  return left;
}

export function Ring({ value, size = 64, stroke = 7, tone = 'blue', children }: { value: number; size?: number; stroke?: number; tone?: 'blue' | 'amber' | 'red' | 'green' | 'white'; children?: React.ReactNode }) {
  const r = (size - stroke) / 2; const c = 2 * Math.PI * r; const v = Math.min(1, Math.max(0, value));
  const color = { blue: 'stroke-blue-600', amber: 'stroke-amber-500', red: 'stroke-red-500', green: 'stroke-emerald-500', white: 'stroke-white' }[tone];
  return <div className="relative shrink-0" style={{ width: size, height: size }}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true"><circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className={tone === 'white' ? 'stroke-white/25' : 'stroke-slate-200'}/><circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} className={`${color} transition-[stroke-dashoffset] duration-700`}/></svg>
    <div className="absolute inset-0 flex items-center justify-center text-center">{children}</div></div>;
}

/** แถบเวลาของบทเรียน: วงแหวนนับถอยหลังเวลาอ่านขั้นต่ำ + เวลาเรียนจริงของบทนี้ */
export function LessonTimer({ seconds, idle, required, done }: { seconds: number; idle: boolean; required: number; done: boolean }) {
  const left = Math.max(0, required - seconds); const ready = done || left === 0;
  return <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 print:hidden" role="timer" aria-label="ตัวจับเวลาการเรียน">
    <Ring value={required > 0 ? Math.min(1, seconds / required) : 1} tone={ready ? 'green' : idle ? 'amber' : 'blue'}>
      <span className="text-[11px] font-bold leading-tight text-slate-800">{ready ? '✓' : clock(left)}</span></Ring>
    <div className="min-w-0 flex-1">
      <p className="text-sm font-semibold text-slate-900">{done ? 'บทนี้เรียนจบแล้ว' : ready ? 'ครบเวลาขั้นต่ำแล้ว กดจบบทเรียนได้' : `อ่านอีก ${clock(left)} จึงกดจบได้`}</p>
      <p className="text-xs text-slate-500">เวลาเรียนจริงในบทนี้ {clock(seconds)}{required > 0 ? ` · ขั้นต่ำ ${clock(required)}` : ''}</p></div>
    {!done && <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${idle ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
      {idle ? <><PauseCircle size={13}/>หยุดนับ ไม่มีการใช้งาน</> : <><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500"/>กำลังนับเวลา</>}</span>}
  </div>;
}

/** แถบเวลาสอบแบบติดหัวหน้า: นับถอยหลังเมื่อมีกำหนดเวลา ไม่เช่นนั้นแสดงเวลาที่ใช้ไป */
export function ExamClock({ left, limitSeconds, elapsed, warnSeconds }: { left?: number; limitSeconds?: number; elapsed: number; warnSeconds: number }) {
  if (left === undefined || !limitSeconds) return <div className="flex items-center gap-2 text-sm text-slate-600" role="timer" aria-label="เวลาที่ใช้ทำข้อสอบ"><Timer size={16}/>ใช้เวลา <strong className="tabular-nums text-slate-900">{clock(elapsed)}</strong><span className="text-xs text-slate-400">ไม่จำกัดเวลา</span></div>;
  const danger = left <= 60; const warn = warnSeconds > 0 && left <= warnSeconds;
  return <div className={`flex items-center gap-3 rounded-xl px-3 py-2 ${danger ? 'bg-red-50 text-red-800' : warn ? 'bg-amber-50 text-amber-900' : 'bg-blue-50 text-blue-900'}`} role="timer" aria-label="เวลาที่เหลือของข้อสอบ" aria-live={warn ? 'polite' : 'off'}>
    {danger ? <TimerReset size={18} className="animate-pulse"/> : <Hourglass size={18}/>}
    <div><p className="text-[11px] leading-none opacity-70">เวลาที่เหลือ</p><p className="text-xl font-bold leading-tight tabular-nums">{clock(left)}</p></div>
    <div className="hidden h-1.5 w-28 overflow-hidden rounded-full bg-white/70 sm:block"><div className={`h-full rounded-full transition-all ${danger ? 'bg-red-500' : warn ? 'bg-amber-500' : 'bg-blue-600'}`} style={{ width: `${Math.min(100, left / limitSeconds * 100)}%` }}/></div>
  </div>;
}
