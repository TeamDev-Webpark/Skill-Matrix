import { useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Save, Scale, Trash2, Undo2 } from 'lucide-react';
import { TRAINING_KINDS } from '../../data/lmsCore';
import type { TrainingKind } from '../../data/lmsCore';
import { defaultSettings, lmsConfigActions, REVIEW_MODES, useLmsConfig, validateSettings } from '../../data/lmsSettings';
import type { LmsSettings, ReviewMode } from '../../data/lmsSettings';
import { bangkokYear } from '../../data/phase1Core';
import { monthlyHeadcounts } from '../../data/lmsCompliance';
import { Can } from '../../components/Permission';
import { buttonClass, Field, inputClass, panelClass } from '../../components/Phase1Shared';
import { RolePageIntro } from '../../components/RolePageIntro';

const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const ghost = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40';

function Card({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return <section id={id} className={`${panelClass} scroll-mt-4 space-y-4 p-5`} aria-labelledby={`${id}-h`}>
    <header><h2 id={`${id}-h`} className="font-bold text-slate-900">{title}</h2>{note && <p className="mt-1 text-xs leading-5 text-slate-500">{note}</p>}</header>{children}
  </section>;
}
function Num({ label, value, onChange, min, max, step = 1, suffix, hint }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; suffix?: string; hint?: string }) {
  return <div><Field label={suffix ? `${label} (${suffix})` : label}><input type="number" min={min} max={max} step={step} className={inputClass} value={Number.isFinite(value) ? value : ''} onChange={e => onChange(e.target.value === '' ? NaN : Number(e.target.value))}/></Field>{hint && <p className="mt-1 text-xs leading-5 text-slate-500">{hint}</p>}</div>;
}
function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return <div className="flex items-start gap-3"><button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-blue-600' : 'bg-slate-300'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[1.4rem]' : 'left-0.5'}`}/></button><div><p className="text-sm font-medium text-slate-800">{label}</p>{hint && <p className="text-xs leading-5 text-slate-500">{hint}</p>}</div></div>;
}

export default function LmsSettingsPage() {
  const { settings: saved } = useLmsConfig();
  const [draft, setDraft] = useState<LmsSettings>(() => structuredClone(saved));
  const [year, setYear] = useState(bangkokYear()); const [error, setError] = useState(''); const [message, setMessage] = useState('');
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const problems = validateSettings(draft);
  const set = <K extends keyof LmsSettings>(key: K, patch: Partial<LmsSettings[K]>) => { setDraft(d => ({ ...d, [key]: { ...(d[key] as object), ...patch } as LmsSettings[K] })); setMessage(''); };
  const edit = (fn: (d: LmsSettings) => LmsSettings) => { setDraft(fn); setMessage(''); };
  function save() { setError(''); try { lmsConfigActions.saveSettings({ ...draft, categories: draft.categories.map(c => c.trim()).filter(Boolean) }); setMessage('บันทึกการตั้งค่าแล้ว มีผลทันทีกับหลักสูตรใหม่และผู้เรียนที่เปิดหน้าเรียนครั้งถัดไป'); } catch (e) { setError((e as Error).message); } }
  const counts = monthlyHeadcounts(draft, year, NaN);
  const yearList = draft.law.monthlyHeadcount[String(year)] ?? Array<number | null>(12).fill(null);
  const nav = [['org', 'องค์กรและใบรับรอง'], ['defaults', 'ค่าเริ่มต้นหลักสูตร'], ['rules', 'กติกาการเรียนและสอบ'], ['categories', 'หมวดหมู่'], ['law', 'กฎหมายพัฒนาฝีมือแรงงาน'], ['headcount', 'จำนวนลูกจ้างรายเดือน']];

  return <div className="space-y-5">
    <Can id="header"><RolePageIntro title="ตั้งค่าระบบเรียนออนไลน์" description="กำหนดค่าเริ่มต้น กติกาการเรียน การสอบ ใบรับรอง และเกณฑ์ตามกฎหมายพัฒนาฝีมือแรงงานให้ตรงกับนโยบายของบริษัท"/></Can>
    <div className="grid items-start gap-5 xl:grid-cols-[14rem_minmax(0,1fr)]">
      <nav aria-label="หัวข้อการตั้งค่า" className={`${panelClass} p-2 xl:sticky xl:top-4`}><ul>{nav.map(([id, label]) => <li key={id}><a href={`#${id}`} onClick={e => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-blue-50 hover:text-blue-800">{label}</a></li>)}</ul></nav>
      <div className="min-w-0 space-y-5">
        <Can id="org"><Card id="org" title="องค์กรและใบรับรอง" note="ข้อมูลที่พิมพ์บนใบรับรองผลการเรียน">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="ชื่อสถานประกอบการ"><input className={inputClass} value={draft.org.name} onChange={e => set('org', { name: e.target.value })} placeholder="ชื่อบริษัทตามทะเบียน"/></Field>
            <Field label="เลขทะเบียนกองทุนพัฒนาฝีมือแรงงาน (สท.1)"><input className={inputClass} value={draft.org.branchNo} onChange={e => set('org', { branchNo: e.target.value })} placeholder="ถ้ามี"/></Field>
            <Field label="ผู้ลงนามในใบรับรอง"><input className={inputClass} value={draft.org.certificateSigner} onChange={e => set('org', { certificateSigner: e.target.value })} placeholder="เว้นว่าง = ใช้ชื่อหัวหน้างานผู้รับรอง"/></Field>
            <Field label="ตำแหน่งผู้ลงนาม"><input className={inputClass} value={draft.org.certificateSignerTitle} onChange={e => set('org', { certificateSignerTitle: e.target.value })}/></Field>
            <Field label="อักษรนำหน้าเลขที่ใบรับรอง"><input className={inputClass} maxLength={10} value={draft.org.docPrefix} onChange={e => set('org', { docPrefix: e.target.value.toUpperCase() })}/><p className="mt-1 text-xs font-normal text-slate-500">ตัวอย่าง: {draft.org.docPrefix || 'CERT'}-{bangkokYear()}-0001</p></Field>
          </div></Card></Can>

        <Can id="defaults"><Card id="defaults" title="ค่าเริ่มต้นเมื่อสร้างหลักสูตรใหม่" note="Admin ยังแก้เป็นรายหลักสูตรได้ ค่าเหล่านี้ช่วยให้ทุกหลักสูตรเริ่มต้นตามมาตรฐานเดียวกัน">
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="หมวดหมู่"><select className={inputClass} value={draft.defaults.category} onChange={e => set('defaults', { category: e.target.value })}>{draft.categories.filter(c => c.trim()).map(c => <option key={c}>{c}</option>)}</select></Field>
            <Num label="เกณฑ์ผ่าน" suffix="%" min={1} max={100} value={draft.defaults.passScore} onChange={v => set('defaults', { passScore: v })}/>
            <Num label="สอบได้สูงสุด" suffix="ครั้ง" min={1} max={10} value={draft.defaults.maxAttempts} onChange={v => set('defaults', { maxAttempts: v })}/>
            <Num label="อายุใบรับรอง" suffix="เดือน" min={0} value={draft.defaults.validityMonths} onChange={v => set('defaults', { validityMonths: v })} hint="0 = ไม่หมดอายุ"/>
            <Num label="เวลาทำข้อสอบ" suffix="นาที" min={0} max={600} value={draft.defaults.timeLimitMin} onChange={v => set('defaults', { timeLimitMin: v })} hint="0 = ไม่จำกัดเวลา"/>
            <Field label="ประเภทการฝึกตามกฎหมาย"><select className={inputClass} value={draft.defaults.legalKind} onChange={e => set('defaults', { legalKind: e.target.value as TrainingKind })}>{(Object.keys(TRAINING_KINDS) as TrainingKind[]).map(k => <option key={k} value={k}>{TRAINING_KINDS[k]}</option>)}</select></Field>
          </div>
          <Switch checked={draft.defaults.sequential} onChange={v => set('defaults', { sequential: v })} label="บังคับเรียนตามลำดับบทเรียน" hint="ต้องจบบทก่อนหน้าจึงเปิดบทถัดไป"/></Card></Can>

        <Can id="rules"><Card id="rules" title="กติกาการเรียนและการสอบ" note="ใช้กับผู้เรียนทุกคนและทุกหลักสูตร">
          <div className="grid gap-4 md:grid-cols-3">
            <Num label="รอก่อนสอบซ้ำ (หลังสอบไม่ผ่าน)" suffix="นาที" min={0} value={draft.rules.retakeCooldownMin} onChange={v => set('rules', { retakeCooldownMin: v })} hint="0 = สอบซ้ำได้ทันที"/>
            <Num label="ถือว่าหยุดเรียนเมื่อไม่มีการใช้งาน" suffix="วินาที" min={15} value={draft.rules.idleSeconds} onChange={v => set('rules', { idleSeconds: v })} hint="ตัวจับเวลาอ่านบทความจะหยุดนับ ป้องกันเปิดหน้าทิ้งไว้"/>
            <Num label="เตือนก่อนหมดเวลาสอบ" suffix="นาที" min={0} max={60} value={draft.rules.examWarnMin} onChange={v => set('rules', { examWarnMin: v })} hint="0 = ไม่เตือน"/>
            <Num label="แจ้งเตือนใบรับรองใกล้หมดอายุ" suffix="วัน" min={1} max={365} value={draft.rules.expiringDays} onChange={v => set('rules', { expiringDays: v })}/>
            <Num label="แจ้งเตือนก่อนครบกำหนดเรียน" suffix="วัน" min={0} max={90} value={draft.rules.dueReminderDays} onChange={v => set('rules', { dueReminderDays: v })}/>
            <Field label="การแสดงเฉลยหลังสอบ"><select className={inputClass} value={draft.rules.reviewAnswers} onChange={e => set('rules', { reviewAnswers: e.target.value as ReviewMode })}>{(Object.keys(REVIEW_MODES) as ReviewMode[]).map(k => <option key={k} value={k}>{REVIEW_MODES[k]}</option>)}</select></Field>
          </div>
          <Switch checked={draft.rules.showTimers} onChange={v => set('rules', { showTimers: v })} label="แสดงตัวจับเวลาในห้องเรียน" hint="เวลาที่เรียนในบทนี้ เวลาที่เหลือของข้อสอบ และเวลาเรียนสะสม"/></Card></Can>

        <Can id="categories"><Card id="categories" title="หมวดหมู่หลักสูตร" note="เปลี่ยนชื่อหมวดไม่ย้ายหลักสูตรที่มีอยู่ หลักสูตรเดิมยังใช้ชื่อเดิมต่อไป">
          <ul className="space-y-2">{draft.categories.map((c, i) => <li key={i} className="flex items-center gap-2">
            <input aria-label={`ชื่อหมวดหมู่ ${i + 1}`} className={inputClass} value={c} onChange={e => edit(d => ({ ...d, categories: d.categories.map((x, k) => k === i ? e.target.value : x) }))}/>
            <button type="button" className={ghost} aria-label={`เลื่อนหมวด ${i + 1} ขึ้น`} disabled={i === 0} onClick={() => edit(d => { const l = [...d.categories]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; return { ...d, categories: l }; })}><ArrowUp size={14}/></button>
            <button type="button" className={ghost} aria-label={`เลื่อนหมวด ${i + 1} ลง`} disabled={i === draft.categories.length - 1} onClick={() => edit(d => { const l = [...d.categories]; [l[i + 1], l[i]] = [l[i], l[i + 1]]; return { ...d, categories: l }; })}><ArrowDown size={14}/></button>
            <button type="button" className={`${ghost} text-red-700`} aria-label={`ลบหมวด ${i + 1}`} disabled={draft.categories.length <= 1} onClick={() => edit(d => ({ ...d, categories: d.categories.filter((_, k) => k !== i) }))}><Trash2 size={14}/></button></li>)}</ul>
          <button type="button" className={ghost} onClick={() => edit(d => ({ ...d, categories: [...d.categories, ''] }))}><Plus size={14}/>เพิ่มหมวดหมู่</button></Card></Can>

        <Can id="law"><Card id="law" title="กฎหมายส่งเสริมการพัฒนาฝีมือแรงงาน" note="สถานประกอบการที่มีลูกจ้างตั้งแต่ 100 คนขึ้นไปต้องจัดให้ลูกจ้างผ่านการฝึกยกระดับฝีมือหรือเปลี่ยนสาขาอาชีพ ผ่านทดสอบมาตรฐานฝีมือ หรือผ่านการรับรองความรู้ความสามารถ รวมไม่น้อยกว่า 50% ต่อปี ไม่เช่นนั้นต้องส่งเงินสมทบ (ดู LMS-LAW.md)">
          <div className="space-y-3"><Switch checked={draft.law.enabled} onChange={v => set('law', { enabled: v })} label="เปิดการติดตามตามกฎหมาย" hint="ปิดแล้วหน้ารายงานตามกฎหมายจะไม่คำนวณ"/>
            <Switch checked={draft.law.exempt} onChange={v => set('law', { exempt: v })} label="กิจการได้รับยกเว้น" hint="เช่น โรงเรียนเอกชน สถาบันอุดมศึกษา มูลนิธิ หรือองค์กรที่ไม่แสวงหากำไร"/>
            <Switch checked={draft.law.requireDsdApproval} onChange={v => set('law', { requireDsdApproval: v })} label="นับเฉพาะหลักสูตรที่ กพร. เห็นชอบแล้ว" hint="ตามคู่มือ กพร. ต้องเป็นหลักสูตรที่กรมฯ ให้ความเห็นชอบ ปิดได้เพื่อทดลองดูตัวเลข"/></div>
          <div className="grid gap-4 md:grid-cols-3">
            <Num label="เกณฑ์ลูกจ้างที่อยู่ในข่ายบังคับ" suffix="คน" min={1} value={draft.law.minHeadcount} onChange={v => set('law', { minHeadcount: v })} hint="กฎหมายกำหนด 100 คน"/>
            <Num label="สัดส่วนที่ต้องพัฒนา" suffix="%" min={1} max={100} value={draft.law.thresholdPct} onChange={v => set('law', { thresholdPct: v })} hint="กฎหมายกำหนด 50%"/>
            <Num label="ค่าจ้างขั้นต่ำต่อวัน (ฐานคำนวณเงินสมทบ)" suffix="บาท" min={0} value={draft.law.minWagePerDay} onChange={v => set('law', { minWagePerDay: v })} hint="ค่าเริ่มต้น 300 บาท คือตัวอย่างในคู่มือ กพร. ปี 2558 ต้องแก้เป็นอัตราที่ใช้จริงตามที่ กพร. กำหนด"/>
            <Num label="อัตราเงินสมทบ" suffix="%" step={0.1} min={0} value={draft.law.contributionPct} onChange={v => set('law', { contributionPct: v })} hint="คู่มือ กพร. ระบุร้อยละ 1"/>
            <Num label="เงินเพิ่มกรณีล่าช้า (ต่อเดือน)" suffix="%" step={0.1} min={0} value={draft.law.surchargePct} onChange={v => set('law', { surchargePct: v })} hint="มาตรา 31 กำหนดร้อยละ 1.5"/>
          </div></Card></Can>

        <Can id="headcount"><Card id="headcount" title="จำนวนลูกจ้างสิ้นเดือน" note="ใช้คำนวณจำนวนที่ต้องพัฒนา เว้นว่างเดือนใดระบบใช้จำนวนพนักงานปัจจุบันในระบบ">
          <div className="flex flex-wrap items-end gap-3"><Field label="ปี"><select className={`${inputClass} w-32`} value={year} onChange={e => setYear(Number(e.target.value))}>{Array.from({ length: 4 }, (_, i) => bangkokYear() - 2 + i).map(y => <option key={y}>{y}</option>)}</select></Field>
            <button type="button" className={ghost} onClick={() => edit(d => { const m = { ...d.law.monthlyHeadcount }; delete m[String(year)]; return { ...d, law: { ...d.law, monthlyHeadcount: m } }; })}>ล้างค่าของปีนี้</button></div>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">{MONTHS.map((m, i) => <label key={m} className="text-xs font-medium text-slate-600">{m}<input type="number" min={0} aria-label={`จำนวนลูกจ้างสิ้นเดือน ${m} ปี ${year}`} className={`${inputClass} mt-1`} placeholder="ปัจจุบัน" value={yearList[i] ?? ''} onChange={e => edit(d => { const list = [...(d.law.monthlyHeadcount[String(year)] ?? Array<number | null>(12).fill(null))]; list[i] = e.target.value === '' ? null : Number(e.target.value); return { ...d, law: { ...d.law, monthlyHeadcount: { ...d.law.monthlyHeadcount, [String(year)]: list } } }; })}/></label>)}</div>
          {counts.some(Number.isFinite) && <p className="flex items-center gap-2 text-xs text-slate-500"><Scale size={13}/>กรอกแล้ว {yearList.filter(v => v !== null).length} จาก 12 เดือน</p>}</Card></Can>
      </div>
    </div>
    <Can id="save" action="edit"><div className={`${panelClass} sticky bottom-3 z-10 flex flex-wrap items-center gap-3 p-3 shadow-lg`} role="region" aria-label="บันทึกการตั้งค่า">
      <button type="button" className={buttonClass} disabled={!dirty || problems.length > 0} onClick={save}><Save size={15}/>บันทึกการตั้งค่า</button>
      <button type="button" className={ghost} disabled={!dirty} onClick={() => { setDraft(structuredClone(saved)); setError(''); setMessage(''); }}><Undo2 size={15}/>ยกเลิกการแก้ไข</button>
      <button type="button" className={ghost} onClick={() => { if (window.confirm('คืนค่าการตั้งค่าทั้งหมดเป็นค่าเริ่มต้นของระบบ?')) { setDraft(defaultSettings()); setMessage('โหลดค่าเริ่มต้นแล้ว กดบันทึกเพื่อใช้งาน'); } }}><RotateCcw size={15}/>ค่าเริ่มต้นของระบบ</button>
      <span className="text-xs text-slate-500" role="status">{dirty ? (problems[0] ?? 'มีการแก้ไขที่ยังไม่บันทึก') : 'ไม่มีการแก้ไข'}</span>
      {error && <span role="alert" className="text-xs font-semibold text-red-700">{error}</span>}{message && <span className="text-xs font-semibold text-emerald-700">{message}</span>}
    </div></Can>
  </div>;
}
