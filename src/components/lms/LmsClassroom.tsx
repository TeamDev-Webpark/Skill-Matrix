import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, Award, BookOpenCheck, Check, CheckCircle2, ClipboardCheck, Clock, FileText, Hourglass, ListChecks, Lock, PlayCircle, Repeat, ShieldCheck, Timer as TimerIcon, XCircle } from 'lucide-react';
import { allLessonsDone, attemptsUsed, buildExam, cooldownLeftMin, courseHours, examDeadline, gradeQuestion, isAnswered, lessonUnlocked, lessonsDone, progressPercent, studySecondsTotal } from '../../data/lmsCore';
import { useLmsConfig } from '../../data/lmsSettings';
import { clock, ExamClock, LessonTimer, Ring, useActiveTimer, useCountdown } from './Timers';
import type { Answer, Attempt, Course, Enrollment, Lesson, PracticalStage, Question } from '../../data/lmsCore';
import { MediaImage } from './useMedia';
import RichText from './RichText';
import { AttachmentViewer } from './Attachments';
import { buttonClass } from '../Phase1Shared';
import LmsCertificate from './LmsCertificate';
import { EnrollmentBadge, EventTimeline, SkillGoal } from './LmsShared';
import VideoPlayer from './VideoPlayer';

type View = { type: 'lesson'; index: number } | { type: 'exam' } | { type: 'status' };
type Info = { checkpointCorrect?: number; checkpointTotal?: number; watchedPct?: number; studySeconds?: number };
type Props = {
  course: Course; enrollment: Enrollment; onBack: () => void; preview?: boolean; currentLevel?: number; skillStage?: PracticalStage;
  onLessonDone: (lessonId: string, info?: Info) => void;
  /** เริ่มจับเวลาสอบ (บันทึกเวลาเริ่มในข้อมูล) */
  onStartExam?: () => void;
  onSubmitExam: (answers: Record<string, Answer>, opts?: { timedOut?: boolean }) => Attempt;
};
const card = 'rounded-2xl border border-slate-200 bg-white shadow-sm';
const ghostBtn = 'inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40';
const LETTERS = ['ก', 'ข', 'ค', 'ง', 'จ', 'ฉ'];

function LessonFooter({ quiet = false, hasPrev, isLast, done, remaining, total, onPrev, onComplete, onNext, showComplete, blocked = false }: { quiet?: boolean; blocked?: boolean; hasPrev: boolean; isLast: boolean; done: boolean; remaining: number; total: number; onPrev: () => void; onComplete?: () => void; onNext: () => void; showComplete: boolean }) {
  const pct = total > 0 ? Math.min(100, Math.round(((total - remaining) / total) * 100)) : 100;
  return <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
    <button className={ghostBtn} disabled={!hasPrev} onClick={onPrev}><ArrowLeft size={16}/>บทก่อนหน้า</button>
    <div className="flex items-center gap-4">
      {showComplete && !quiet && !done && remaining > 0 && <div className="flex items-center gap-2 text-xs text-slate-500" role="status"><Clock size={14}/>อ่านต่ออีก {remaining} วินาที<span className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200"><span className="block h-full rounded-full bg-blue-600 transition-all" style={{ width: `${pct}%` }}/></span></div>}
      {showComplete && !done && <button className={buttonClass} disabled={remaining > 0 || blocked} onClick={onComplete}><Check size={16}/>อ่านจบแล้ว · {isLast ? 'ไปทำแบบทดสอบ' : 'ไปบทถัดไป'}</button>}
      {done && <button className={buttonClass} onClick={onNext}>{isLast ? 'ไปทำแบบทดสอบ' : 'บทถัดไป'}<ArrowRight size={16}/></button>}
    </div></div>;
}

/** ครอบทุกบทเรียน: ตัวจับเวลาเรียนจริง (หยุดนับเมื่อไม่มีการใช้งาน) แสดงเหนือเนื้อหา */
function LessonShell({ lesson, done, idleSeconds, showTimer, children }: { lesson: Lesson; done: boolean; idleSeconds: number; showTimer: boolean; children: (t: { seconds: number }) => ReactNode }) {
  const timer = useActiveTimer(idleSeconds);
  return <>{showTimer && <div className="mb-6"><LessonTimer seconds={timer.seconds} idle={timer.idle} required={lesson.type === 'article' ? lesson.minSeconds : 0} done={done}/></div>}{children(timer)}</>;
}
function ArticleLesson({ quiet, lesson, done, hasPrev, isLast, seconds, onPrev, onComplete, onNext }: { quiet: boolean; lesson: Lesson; done: boolean; hasPrev: boolean; isLast: boolean; seconds: number; onPrev: () => void; onComplete: () => void; onNext: () => void }) {
  const [opened, setOpened] = useState<string[]>([]);
  const unread = lesson.requireOpen && !done ? (lesson.attachments ?? []).filter(a => a.kind === 'pdf' && !opened.includes(a.id)).length : 0;
  return <>{lesson.body.trim() && <RichText text={lesson.body}/>}
    {!!lesson.attachments?.length && <AttachmentViewer files={lesson.attachments} opened={opened} onOpened={id => setOpened(list => list.includes(id) ? list : [...list, id])}/>}
    {unread > 0 && <p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">ต้องเปิดอ่านเอกสาร PDF ให้ครบก่อน เหลืออีก {unread} ไฟล์</p>}
    <LessonFooter quiet={quiet} hasPrev={hasPrev} isLast={isLast} done={done} remaining={Math.max(0, lesson.minSeconds - seconds)} total={lesson.minSeconds} blocked={unread > 0} onPrev={onPrev} onComplete={onComplete} onNext={onNext} showComplete/></>;
}

const hasChoiceAt = (q: Question, i: number) => !!(q.choices[i]?.trim() || q.choiceImages?.[i]);
function ChoiceBody({ q, i }: { q: Question; i: number }) {
  return <span className="min-w-0 flex-1 space-y-2">{q.choices[i]?.trim() && <span className="block leading-6">{q.choices[i]}</span>}{q.choiceImages?.[i] && <MediaImage src={q.choiceImages[i]} alt={`ภาพตัวเลือก ${LETTERS[i]}`} className="max-h-48"/>}</span>;
}
function QuestionInput({ q, value, onChange }: { q: Question; value: Answer | undefined; onChange: (v: Answer) => void }) {
  if (q.type === 'short') return <input className="mt-3 w-full rounded-xl border-2 border-slate-200 px-4 py-3 text-sm focus:border-blue-600 focus:outline-none" aria-label="คำตอบของคุณ" placeholder="พิมพ์คำตอบของคุณ" value={typeof value === 'string' ? value : ''} onChange={e => onChange(e.target.value)}/>;
  if (q.type === 'truefalse') return <div className="mt-3 grid max-w-md grid-cols-2 gap-3" role="radiogroup">{['ถูก', 'ผิด'].map((label, i) => <button key={label} type="button" role="radio" aria-checked={value === i} onClick={() => onChange(i)} className={`rounded-xl border-2 px-4 py-3 text-sm font-semibold ${value === i ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-slate-200 text-slate-700 hover:border-blue-300 hover:bg-slate-50'}`}>{label}</button>)}</div>;
  const multi = q.type === 'multiple'; const picked = Array.isArray(value) ? value : [];
  return <div className="mt-3 grid gap-2" role={multi ? 'group' : 'radiogroup'}>{q.choices.map((_, i) => hasChoiceAt(q, i) && { i }).filter(Boolean).map(x => { const i = (x as { i: number }).i; const on = multi ? picked.includes(i) : value === i;
    return <label key={i} className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 px-4 py-3 text-sm transition-colors ${on ? 'border-blue-600 bg-blue-50 text-blue-950' : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'}`}>
      <input type={multi ? 'checkbox' : 'radio'} className="sr-only" name={q.id} checked={on} onChange={() => onChange(multi ? (on ? picked.filter(k => k !== i) : [...picked, i].sort((a, b) => a - b)) : i)}/>
      <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center text-xs font-bold ${multi ? 'rounded-md' : 'rounded-full'} ${on ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{on && multi ? <Check size={14}/> : LETTERS[i]}</span><ChoiceBody q={q} i={i}/></label>; })}</div>;
}
function answerText(q: Question, a: Answer | undefined) {
  if (a === undefined) return '-';
  if (q.type === 'short') return String(a) || '-';
  if (q.type === 'truefalse') return typeof a === 'number' ? q.choices[a] ?? '-' : '-';
  const list = Array.isArray(a) ? a : [a as number]; return list.map(i => q.choices[i]?.trim() || `ตัวเลือก ${LETTERS[i]} (รูปภาพ)`).join(', ') || '-';
}
function correctText(q: Question) { return q.type === 'short' ? (q.accepted ?? []).filter(x => x.trim()).join(' / ') : q.correct.map(i => q.choices[i]?.trim() || `ตัวเลือก ${LETTERS[i]} (รูปภาพ)`).join(', '); }

function ScoreRing({ score, pass }: { score: number; pass: boolean }) {
  const r = 44; const c = 2 * Math.PI * r;
  return <div className="relative h-28 w-28 shrink-0"><svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden><circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" className="stroke-slate-200"/><circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} className={pass ? 'stroke-emerald-500' : 'stroke-red-500'}/></svg>
    <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-2xl font-bold text-slate-900">{score}%</span><span className={`text-xs font-semibold ${pass ? 'text-emerald-700' : 'text-red-700'}`}>{pass ? 'ผ่าน' : 'ไม่ผ่าน'}</span></div></div>;
}

/* ตัวติดตามสถานะหลังสอบ: สอบผ่าน → Chief รับรอง → (หลักสูตรผูกสกิล) ประเมินหน้างาน → Manager ยืนยันระดับ */
function CertifyTracker({ e, skill, stage }: { e: Enrollment; skill: boolean; stage?: PracticalStage }) {
  const certified = e.status === 'certified';
  const steps: [string, boolean][] = [['สอบผ่าน', e.attempts.some(a => a.passed) || e.status === 'pending-chief' || certified], ['Chief รับรองผลสอบ', certified],
    ...(skill ? [['ประเมินหน้างาน', certified && (!!e.practical?.passed || stage === 'done')], ['Manager ยืนยันระดับสกิล', stage === 'done']] as [string, boolean][] : [])];
  const current = steps.findIndex(([, d]) => !d);
  const note = !skill || !certified ? '' : stage === 'failed' ? `ประเมินหน้างานยังไม่ผ่าน (${e.practical?.score}%) หัวหน้าจะประเมินอีกครั้ง` : stage === 'rejected' ? 'Manager ยังไม่ยืนยันการปรับระดับ หัวหน้าจะพิจารณาอีกครั้ง' : stage === 'waiting-manager' ? 'หัวหน้าเสนอปรับระดับแล้ว รอ Manager ยืนยัน' : stage === 'propose' ? 'ผ่านประเมินหน้างานแล้ว รอหัวหน้าเสนอปรับระดับ' : stage === 'evaluate' ? 'รอหัวหน้าสังเกตการปฏิบัติงานจริง' : '';
  return <div className="space-y-2 print:hidden"><ol className={`grid gap-3 sm:grid-cols-2 ${skill ? 'xl:grid-cols-4' : 'xl:grid-cols-2'}`} aria-label="ขั้นตอนการรับรอง">{steps.map(([label, d], i) => <li key={label} className={`flex items-center gap-3 rounded-xl border p-3 ${d ? 'border-emerald-200 bg-emerald-50' : i === current ? 'border-blue-300 bg-blue-50' : 'border-slate-200 bg-slate-50'}`}>
    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${d ? 'bg-emerald-600 text-white' : i === current ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-500'}`}>{d ? <Check size={16}/> : i + 1}</span>
    <span className="text-sm font-semibold text-slate-800">{label}<span className="block text-xs font-normal text-slate-500">{d ? 'เสร็จแล้ว' : i === current ? 'กำลังดำเนินการ' : 'รอขั้นก่อนหน้า'}</span></span></li>)}</ol>
    {note && <p role="status" className="text-sm text-slate-600">{note}</p>}</div>;
}

export default function LmsClassroom({ course, enrollment, onBack, onLessonDone, onStartExam, onSubmitExam, preview = false, skillStage, currentLevel }: Props) {
  const { settings } = useLmsConfig(); const rules = settings.rules;
  const firstOpen = course.lessons.findIndex(l => !enrollment.lessonDone[l.id]);
  const initial: View = ['pending-chief', 'certified', 'locked'].includes(enrollment.status) ? { type: 'status' } : enrollment.examStartedAt || firstOpen < 0 ? { type: 'exam' } : { type: 'lesson', index: firstOpen };
  const [view, setView] = useState<View>(initial);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [review, setReview] = useState<{ attempt: Attempt; exam: Question[]; answers: Record<string, Answer> } | null>(null);
  const [error, setError] = useState('');
  const exam = useMemo(() => buildExam(course, enrollment), [course, enrollment]);
  const lessonsComplete = allLessonsDone(course, enrollment);
  const learning = ['in-progress', 'returned'].includes(enrollment.status);
  const canExam = learning && lessonsComplete && attemptsUsed(enrollment) < course.maxAttempts;
  const topRef = useRef<HTMLDivElement>(null);
  useEffect(() => { topRef.current?.scrollIntoView?.({ block: 'start' }); }, [view]);
  const pct = progressPercent(course, enrollment);
  const totalMin = course.lessons.reduce((n, l) => n + l.durationMin, 0);

  const go = (index: number) => setView(index >= 0 && index < course.lessons.length ? { type: 'lesson', index } : { type: 'exam' });
  function doneLesson(index: number, info?: Info) {
    setError('');
    try { onLessonDone(course.lessons[index].id, info); go(index + 1); } catch (e) { setError((e as Error).message); }
  }
  const answersRef = useRef(answers); useEffect(() => { answersRef.current = answers; });
  function submit(timedOut = false) {
    setError('');
    try { const snapshot = exam; const given = answersRef.current; const attempt = onSubmitExam(given, timedOut ? { timedOut: true } : undefined); setReview({ attempt, exam: snapshot, answers: given }); setAnswers({}); setView({ type: 'status' }); }
    catch (e) { setError((e as Error).message); }
  }
  function startExam() { setError(''); try { onStartExam?.(); } catch (e) { setError((e as Error).message); } }
  // เวลาสอบ: เริ่มจากเวลาที่บันทึกไว้ในข้อมูล รีเฟรชหน้าแล้วนับต่อ ครบเวลาส่งอัตโนมัติ
  const examRunning = !!enrollment.examStartedAt && learning;
  const deadline = examRunning ? examDeadline(course, enrollment) : undefined;
  const limitSeconds = (course.timeLimitMin ?? 0) * 60;
  const left = useCountdown(deadline, () => submit(true));
  const [tick, setTick] = useState(0); useEffect(() => { if (!examRunning) return; const t = window.setInterval(() => setTick(x => x + 1), 1000); return () => window.clearInterval(t); }, [examRunning]);
  const elapsed = examRunning ? Math.max(0, Math.round((Date.now() - new Date(enrollment.examStartedAt!).getTime()) / 1000)) + 0 * tick : 0;
  const cooldown = cooldownLeftMin(enrollment, rules.retakeCooldownMin);
  const reviewVisible = !!review && (rules.reviewAnswers === 'always' || (rules.reviewAnswers === 'after-pass' && (review.attempt.passed || enrollment.status === 'locked')));
  const remainingMin = course.lessons.filter(l => !enrollment.lessonDone[l.id]).reduce((n, l) => n + l.durationMin, 0);
  const nextLesson = course.lessons.findIndex(l => !enrollment.lessonDone[l.id]);

  type Step = { key: string; title: string; meta: string; icon: React.ReactNode; done: boolean; locked: boolean; current: boolean; onClick: () => void };
  const steps: Step[] = [
    ...course.lessons.map((l, i): Step => {
      const done = !!enrollment.lessonDone[l.id]; const locked = !done && !(learning && lessonUnlocked(course, enrollment, i));
      return { key: l.id, title: l.title.replace(/^บทที่\s*\d+\s*[:：]\s*/, ''), meta: `${l.type === 'video' ? 'วิดีโอ' : 'บทความ'} · ${enrollment.lessonDone[l.id]?.studySeconds ? `เรียน ${Math.max(1, Math.round(enrollment.lessonDone[l.id].studySeconds! / 60))} นาที` : `${l.durationMin} นาที`}`, icon: l.type === 'video' ? <PlayCircle size={12}/> : <FileText size={12}/>, done, locked, current: view.type === 'lesson' && view.index === i, onClick: () => setView({ type: 'lesson', index: i }) };
    }),
    { key: 'exam', title: 'แบบทดสอบท้ายหลักสูตร', meta: `ผ่านที่ ${course.passScore}% · ${course.timeLimitMin ? `${course.timeLimitMin} นาที · ` : ''}สอบได้ ${course.maxAttempts} ครั้ง`, icon: <ClipboardCheck size={12}/>, done: enrollment.attempts.slice(enrollment.attemptsResetAt).some(a => a.passed), locked: !canExam && view.type !== 'exam', current: view.type === 'exam', onClick: () => { setReview(null); setView({ type: 'exam' }); } },
    { key: 'status', title: 'ผลและการรับรอง', meta: 'ใบรับรองจาก Chief', icon: <Award size={12}/>, done: enrollment.status === 'certified', locked: false, current: view.type === 'status', onClick: () => setView({ type: 'status' }) },
  ];
  const cur = view.type === 'lesson' ? course.lessons[view.index] : null;
  const lastAttempt = review?.attempt;

  return <div className="space-y-5 pb-10" ref={topRef}>
    {/* hero */}
    <header className="overflow-hidden rounded-2xl bg-gradient-to-br from-blue-950 via-blue-900 to-blue-700 p-6 text-white shadow-md print:hidden md:p-8">
      <button onClick={onBack} className="mb-5 inline-flex items-center gap-1.5 text-sm text-blue-100 hover:text-white"><ArrowLeft size={15}/>{preview ? 'ออกจากโหมดทดลอง' : 'กลับ'}</button>
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs"><span className="rounded-full bg-white/15 px-2.5 py-1 font-semibold">{course.category}</span><span className="text-blue-200">{course.code} · เวอร์ชัน {enrollment.courseVersion}</span>{course.mandatory && <span className="rounded-full bg-amber-400 px-2.5 py-1 font-bold text-amber-950">หลักสูตรบังคับ</span>}</div>
          <h1 className="mt-3 text-2xl font-bold leading-tight md:text-3xl">{course.title}</h1>
          {course.description && <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-100">{course.description}</p>}
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-blue-100"><li className="flex items-center gap-1.5"><FileText size={13}/>{course.lessons.length} บทเรียน</li><li className="flex items-center gap-1.5"><Clock size={13}/>ประมาณ {totalMin} นาที</li><li className="flex items-center gap-1.5"><ShieldCheck size={13}/>เกณฑ์ผ่าน {course.passScore}%</li><li className="flex items-center gap-1.5"><Repeat size={13}/>สอบได้ {course.maxAttempts} ครั้ง</li>{course.instructor && <li>ผู้สอน {course.instructor}</li>}</ul>
        </div>
        <SkillGoal course={course} current={currentLevel} tone="dark"/>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4 border-t border-white/15 pt-5">
        <Ring value={pct / 100} size={72} stroke={8} tone="white"><span className="text-base font-bold">{pct}%</span></Ring>
        <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-2 text-xs text-blue-100 sm:grid-cols-4">
          <div><dt>เรียนแล้ว</dt><dd className="mt-0.5 text-base font-bold text-white">{lessonsDone(course, enrollment)}/{course.lessons.length} บท</dd></div>
          <div><dt>เวลาเรียนสะสม</dt><dd className="mt-0.5 text-base font-bold tabular-nums text-white">{studySecondsTotal(enrollment) ? clock(studySecondsTotal(enrollment)) : '0:00'}</dd></div>
          <div><dt>ที่เหลือโดยประมาณ</dt><dd className="mt-0.5 text-base font-bold text-white">{enrollment.status === 'certified' ? 'จบแล้ว' : `${remainingMin} นาที`}</dd></div>
          <div><dt>ชั่วโมงอบรม</dt><dd className="mt-0.5 text-base font-bold text-white">{courseHours(course)} ชม.</dd></div></dl>
        <div className="flex flex-wrap items-center gap-3"><EnrollmentBadge e={enrollment}/>
          {learning && !examRunning && <button type="button" className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-white px-4 py-2 text-sm font-bold text-blue-900 hover:bg-blue-50" onClick={() => nextLesson >= 0 ? setView({ type: 'lesson', index: nextLesson }) : setView({ type: 'exam' })}>{nextLesson >= 0 ? <><PlayCircle size={16}/>{lessonsDone(course, enrollment) ? 'เรียนต่อ' : 'เริ่มเรียน'}</> : <><ClipboardCheck size={16}/>ไปทำแบบทดสอบ</>}</button>}</div>
      </div>
    </header>
    {preview && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 print:hidden">โหมดทดลองเรียนสำหรับผู้ดูแลระบบ · ผลทั้งหมดอยู่ชั่วคราวและไม่ถูกบันทึกลงระบบ</p>}
    {enrollment.status === 'returned' && enrollment.chiefRemark && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900 print:hidden"><strong>หัวหน้าส่งกลับให้ทบทวน ({enrollment.chiefName}):</strong> {enrollment.chiefRemark} · เรียนบทเรียนใหม่แล้วสอบได้อีก {course.maxAttempts} ครั้ง</p>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 print:hidden">{error}</p>}

    <div className="grid items-start gap-5 lg:grid-cols-[19rem_minmax(0,1fr)]">
      {/* stepper */}
      <nav aria-label="สารบัญหลักสูตร" className={`${card} p-4 print:hidden lg:sticky lg:top-4`}>
        <p className="mb-3 px-1 text-xs font-semibold text-slate-500">เรียนแล้ว {lessonsDone(course, enrollment)}/{course.lessons.length} บท</p>
        <ol className="relative space-y-1">
          <span className="absolute bottom-6 left-[1.45rem] top-6 w-px bg-slate-200" aria-hidden/>
          {steps.map((s, i) => <li key={s.key} className="relative"><button disabled={s.locked} onClick={s.onClick} aria-current={s.current ? 'step' : undefined}
            className={`relative flex w-full items-start gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${s.current ? 'bg-blue-50 ring-1 ring-blue-200' : 'hover:bg-slate-50'}`}>
            <span className={`z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${s.done ? 'border-emerald-500 bg-emerald-500 text-white' : s.current ? 'border-blue-600 bg-white text-blue-700' : s.locked ? 'border-slate-200 bg-slate-50 text-slate-400' : 'border-slate-300 bg-white text-slate-600'}`}>{s.done ? <Check size={14}/> : s.locked ? <Lock size={12}/> : i + 1}</span>
            <span className="min-w-0"><span className={`block text-sm leading-5 ${s.current ? 'font-semibold text-blue-900' : 'text-slate-800'}`}>{s.title}</span><span className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">{s.icon}{s.meta}</span></span></button></li>)}
        </ol>
      </nav>

      {/* content */}
      <section className={`${card} min-w-0 p-6 print:border-0 print:p-0 print:shadow-none md:p-8`} aria-live="polite">
        {cur && view.type === 'lesson' && <article>
          <div className="mb-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-blue-700"><span>บทที่ {view.index + 1} จาก {course.lessons.length}</span><span className="text-slate-300">•</span><span className="flex items-center gap-1 text-slate-500">{cur.type === 'video' ? <PlayCircle size={13}/> : <FileText size={13}/>}{cur.type === 'video' ? 'วิดีโอ' : 'บทความ'} · ประมาณ {cur.durationMin} นาที</span></div>
          <h2 className="text-2xl font-bold leading-snug text-slate-900">{cur.title.replace(/^บทที่\s*\d+\s*[:：]\s*/, '')}</h2>
          {cur.objectives.length > 0 && <section className="mb-7 mt-5 rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50 to-white p-5" aria-label="วัตถุประสงค์"><h3 className="mb-2 text-sm font-bold text-blue-900">เมื่อจบบทนี้ คุณจะสามารถ</h3><ul className="space-y-1.5">{cur.objectives.map((o, i) => <li key={i} className="flex gap-2.5 text-sm leading-6 text-slate-700"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-blue-600"/>{o}</li>)}</ul></section>}
          {!cur.objectives.length && <div className="mb-6"/>}
          {cur.type === 'video'
            ? <LessonShell key={cur.id} lesson={cur} done={!!enrollment.lessonDone[cur.id]} idleSeconds={Math.max(rules.idleSeconds, 300)} showTimer={rules.showTimers}>{t => <div className="space-y-6"><VideoPlayer key={cur.id} lesson={cur} done={!!enrollment.lessonDone[cur.id]} progressKey={preview ? undefined : `${enrollment.id}:${enrollment.attemptsResetAt ? `r${enrollment.attemptsResetAt}:` : ''}${cur.id}`} onComplete={info => doneLesson(view.index, { ...info, studySeconds: t.seconds })}/>{cur.body.trim() && <RichText text={cur.body}/>}{!!cur.attachments?.length && <AttachmentViewer files={cur.attachments} opened={[]} onOpened={() => {}}/>}
                <LessonFooter hasPrev={view.index > 0} isLast={view.index === course.lessons.length - 1} done={!!enrollment.lessonDone[cur.id]} remaining={0} total={0} showComplete={false} onPrev={() => go(view.index - 1)} onNext={() => go(view.index + 1)}/></div>}</LessonShell>
            : <LessonShell key={cur.id} lesson={cur} done={!!enrollment.lessonDone[cur.id]} idleSeconds={rules.idleSeconds} showTimer={rules.showTimers}>{t => <ArticleLesson quiet={rules.showTimers} lesson={cur} done={!!enrollment.lessonDone[cur.id]} hasPrev={view.index > 0} isLast={view.index === course.lessons.length - 1} seconds={t.seconds} onPrev={() => go(view.index - 1)} onComplete={() => doneLesson(view.index, { studySeconds: t.seconds })} onNext={() => go(view.index + 1)}/>}</LessonShell>}
        </article>}

        {view.type === 'exam' && <section>
          <p className="text-xs font-semibold text-blue-700">แบบทดสอบท้ายหลักสูตร</p><h2 className="text-2xl font-bold text-slate-900">ทดสอบความเข้าใจ</h2>
          {!lessonsComplete ? <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">เรียนให้ครบทุกบทเรียนก่อน จึงจะทำแบบทดสอบได้</p>
            : !canExam ? <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">ตอนนี้ยังทำแบบทดสอบไม่ได้ ดูรายละเอียดที่ขั้น "ผลและการรับรอง"</p>
            : !examRunning ? <div className="mt-5 space-y-5">
              <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[
                { icon: ListChecks, label: 'จำนวนข้อ', value: `${exam.length} ข้อ`, note: `${exam.reduce((n, q) => n + q.points, 0)} คะแนน` },
                { icon: ShieldCheck, label: 'เกณฑ์ผ่าน', value: `${course.passScore}%`, note: 'ตอบถูกตามคะแนนรวม' },
                { icon: Hourglass, label: 'เวลาทำข้อสอบ', value: course.timeLimitMin ? `${course.timeLimitMin} นาที` : 'ไม่จำกัด', note: course.timeLimitMin ? 'หมดเวลาระบบส่งให้อัตโนมัติ' : 'ระบบบันทึกเวลาที่ใช้' },
                { icon: Repeat, label: 'สิทธิ์สอบคงเหลือ', value: `${course.maxAttempts - attemptsUsed(enrollment)} ครั้ง`, note: `ใช้ไปแล้ว ${attemptsUsed(enrollment)}/${course.maxAttempts}` }].map(i => <div key={i.label} className="rounded-xl border border-slate-200 p-4"><dt className="flex items-center gap-2 text-xs text-slate-500"><i.icon size={15} className="text-blue-600" aria-hidden="true"/>{i.label}</dt><dd className="mt-1 text-xl font-bold text-slate-900">{i.value}</dd><dd className="text-xs text-slate-500">{i.note}</dd></div>)}</dl>
              <ul className="space-y-1.5 rounded-xl bg-blue-50/60 p-4 text-sm leading-6 text-slate-700"><li className="flex gap-2"><BookOpenCheck size={16} className="mt-1 shrink-0 text-blue-600"/>เมื่อกดเริ่ม ระบบบันทึกเวลาเริ่มไว้ในข้อมูล รีเฟรชหน้าแล้วเวลายังนับต่อ</li><li className="flex gap-2"><AlertTriangle size={16} className="mt-1 shrink-0 text-amber-600"/>เมื่อส่งคำตอบแล้วจะนับเป็น 1 ครั้งของสิทธิ์สอบ{course.timeLimitMin ? ' และข้อที่ยังไม่ได้ตอบเมื่อหมดเวลาจะนับเป็นผิด' : ''}</li></ul>
              {cooldown > 0 && <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">ต้องรออีก {cooldown} นาทีจึงสอบซ้ำได้ (กติกาของบริษัท)</p>}
              <button type="button" className={buttonClass} disabled={cooldown > 0} onClick={startExam}><TimerIcon size={16}/>เริ่มทำแบบทดสอบ</button></div>
            : <form onSubmit={e => { e.preventDefault(); submit(); }}>
              <div className="sticky top-0 z-20 -mx-2 mt-4 space-y-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-sm backdrop-blur">
                <div className="flex flex-wrap items-center justify-between gap-3"><ExamClock left={deadline ? left : undefined} limitSeconds={limitSeconds} elapsed={elapsed} warnSeconds={rules.examWarnMin * 60}/><span className="text-sm text-slate-600">ตอบแล้ว <strong className="text-slate-900">{exam.filter(qn => isAnswered(qn, answers[qn.id])).length}/{exam.length}</strong> ข้อ</span></div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="ไปยังข้อ">{exam.map((qn, i) => <a key={qn.id} href={`#q-${qn.id}`} onClick={ev => { ev.preventDefault(); document.getElementById(`q-${qn.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }} aria-label={`ข้อ ${i + 1} ${isAnswered(qn, answers[qn.id]) ? 'ตอบแล้ว' : 'ยังไม่ได้ตอบ'}`} className={`flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-bold ${isAnswered(qn, answers[qn.id]) ? 'bg-blue-600 text-white' : 'border border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}>{i + 1}</a>)}</div></div>
              <div className="mt-4 space-y-5">{exam.map((qn, i) => <fieldset id={`q-${qn.id}`} key={qn.id} className="scroll-mt-40 rounded-2xl border border-slate-200 p-5"><legend className="sr-only">ข้อที่ {i + 1}</legend>
                <div className="flex gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">{i + 1}</span><div className="min-w-0 flex-1 space-y-3"><p className="font-semibold leading-7 text-slate-900">{qn.text}</p>{qn.image && <MediaImage src={qn.image} alt={`ภาพประกอบข้อ ${i + 1}`} className="max-h-72"/>}<p className="flex flex-wrap gap-2 text-xs text-slate-500"><span>{qn.points} คะแนน</span>{qn.type === 'multiple' && <span className="font-semibold text-blue-700">เลือกได้หลายคำตอบ</span>}</p></div></div>
                <QuestionInput q={qn} value={answers[qn.id]} onChange={v => setAnswers(a => ({ ...a, [qn.id]: v }))}/></fieldset>)}</div>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5"><p className="text-xs text-slate-500">ตรวจคำตอบก่อนส่ง · เมื่อส่งแล้วจะนับเป็น 1 ครั้งของสิทธิ์สอบ</p><button className={buttonClass} disabled={exam.some(qn => !isAnswered(qn, answers[qn.id]))}>ส่งคำตอบ ({exam.filter(qn => isAnswered(qn, answers[qn.id])).length}/{exam.length})</button></div></form>}
        </section>}

        {view.type === 'status' && <section className="space-y-7">
          <div><p className="text-xs font-semibold text-blue-700">ผลและการรับรอง</p><h2 className="text-2xl font-bold text-slate-900">{enrollment.status === 'certified' ? 'ใบรับรองผลการเรียน' : 'สถานะของคุณ'}</h2></div>
          {lastAttempt && <div className={`flex flex-wrap items-center gap-6 rounded-2xl border p-5 ${lastAttempt.passed ? 'border-emerald-200 bg-emerald-50/60' : 'border-red-200 bg-red-50/60'}`}>
            <ScoreRing score={lastAttempt.score} pass={lastAttempt.passed}/>
            <div className="min-w-0 flex-1"><p className="text-lg font-bold text-slate-900">{lastAttempt.passed ? 'ยินดีด้วย คุณสอบผ่านแล้ว' : 'ยังไม่ผ่านเกณฑ์ในครั้งนี้'}</p>
              <p className="mt-1 text-sm leading-6 text-slate-600">{lastAttempt.timedOut && <strong className="mr-1 text-red-700">หมดเวลา</strong>}ตอบถูก {lastAttempt.correct} จาก {lastAttempt.total} ข้อ{lastAttempt.durationSec !== undefined && ` · ใช้เวลา ${clock(lastAttempt.durationSec)}`} · เกณฑ์ผ่าน {course.passScore}% · {lastAttempt.passed ? 'ผลถูกส่งให้ Chief รับรองแล้ว' : enrollment.status === 'locked' ? 'ใช้สิทธิ์สอบครบแล้ว ติดต่อ Chief เพื่อปลดล็อก' : `เหลือสิทธิ์สอบอีก ${course.maxAttempts - attemptsUsed(enrollment)} ครั้ง`}</p>
              {canExam && <button className={`${buttonClass} mt-3`} onClick={() => { setReview(null); setView({ type: 'exam' }); }}><Repeat size={16}/>สอบอีกครั้ง</button>}</div></div>}
          {(enrollment.status === 'pending-chief' || enrollment.status === 'certified' || lastAttempt?.passed) && <CertifyTracker e={enrollment} skill={course.skillToLevel > 0 && !!course.wiCode} stage={skillStage}/>}
          {enrollment.status === 'pending-chief' && <p className="rounded-xl bg-blue-50 p-4 text-sm leading-6 text-blue-900">Chief จะตรวจผลและรับรองให้ เมื่อรับรองแล้วใบรับรองจะแสดงที่หน้านี้และเมนู "ใบรับรองของฉัน" ทันที</p>}
          {enrollment.status === 'locked' && <p className="rounded-xl bg-red-50 p-4 text-sm leading-6 text-red-800">ใช้สิทธิ์สอบครบ {course.maxAttempts} ครั้งแล้ว ติดต่อ Chief เพื่อปลดล็อกสิทธิ์ และทบทวนบทเรียนอีกครั้ง</p>}
          {learning && !lastAttempt && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">{canExam ? 'เรียนครบแล้ว พร้อมทำแบบทดสอบท้ายหลักสูตร' : `เรียนแล้ว ${lessonsDone(course, enrollment)}/${course.lessons.length} บท`}</p>}
          {enrollment.status === 'certified' && <LmsCertificate course={course} enrollment={enrollment}/>}
          {studySecondsTotal(enrollment) > 0 && <dl className="grid gap-3 sm:grid-cols-3 print:hidden">{[['เวลาเรียนจริงรวม', clock(studySecondsTotal(enrollment))], ['ชั่วโมงอบรมของหลักสูตร', `${courseHours(course)} ชม.`], ['สอบแล้ว', `${attemptsUsed(enrollment)}/${course.maxAttempts} ครั้ง`]].map(([k, v]) => <div key={k} className="rounded-xl border border-slate-200 p-4"><dt className="text-xs text-slate-500">{k}</dt><dd className="mt-1 text-xl font-bold tabular-nums text-slate-900">{v}</dd></div>)}</dl>}
          {review && !reviewVisible && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600 print:hidden">บริษัทตั้งค่าไม่แสดงเฉลยในขั้นนี้</p>}
          {reviewVisible && review && <div className="print:hidden"><h3 className="mb-3 text-sm font-bold text-slate-800">เฉลยและคำอธิบาย</h3><ol className="space-y-2">{review.exam.map((qn, i) => { const earned = gradeQuestion(qn, review.answers[qn.id]); const full = earned === qn.points; return <li key={qn.id}><details className="group rounded-xl border border-slate-200 bg-white open:shadow-sm" open={!full}><summary className="flex cursor-pointer list-none items-start gap-3 p-3.5 text-sm">{full ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600"/> : earned > 0 ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-amber-500"/> : <XCircle size={18} className="mt-0.5 shrink-0 text-red-600"/>}<span className="flex-1 font-medium text-slate-800">{i + 1}. {qn.text || '(คำถามเป็นรูปภาพ)'}</span><span className="shrink-0 text-xs font-semibold text-slate-500">{earned}/{qn.points}</span></summary>
            <div className="space-y-2 border-t border-slate-100 px-4 py-3 text-sm leading-6">{qn.image && <MediaImage src={qn.image} alt="" className="max-h-40"/>}<p className={full ? 'text-emerald-700' : 'text-red-700'}>คุณตอบ: {answerText(qn, review.answers[qn.id])}</p>{!full && <p className="text-emerald-700">เฉลย: {correctText(qn)}</p>}{qn.explanation && <p className="text-slate-500">{qn.explanation}</p>}</div></details></li>; })}</ol></div>}
          <details className="rounded-xl border border-slate-200 print:hidden"><summary className="cursor-pointer p-3.5 text-sm font-semibold text-slate-700">ประวัติการสอบและบันทึกการดำเนินการ</summary><div className="space-y-5 border-t border-slate-100 p-4">
            {enrollment.attempts.length ? <table className="w-full text-sm"><thead className="text-left text-xs text-slate-500"><tr><th className="py-1">ครั้งที่</th><th>คะแนน</th><th>เวลาที่ใช้</th><th>ผล</th></tr></thead><tbody>{enrollment.attempts.map((a, i) => <tr key={i} className="border-t border-slate-100"><td className="py-1.5">{i + 1}</td><td>{a.score}% ({a.correct}/{a.total})</td><td className="tabular-nums">{a.durationSec !== undefined ? clock(a.durationSec) : '-'}</td><td className={a.passed ? 'text-emerald-700' : 'text-red-700'}>{a.passed ? 'ผ่าน' : a.timedOut ? 'หมดเวลา' : 'ไม่ผ่าน'}</td></tr>)}</tbody></table> : <p className="text-sm text-slate-500">ยังไม่เคยสอบ</p>}
            <EventTimeline events={enrollment.events}/></div></details>
        </section>}
      </section>
    </div>
  </div>;
}
