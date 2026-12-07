import { useState } from 'react';
import type { ReactNode } from 'react';
import { AlertTriangle, CalendarClock, CheckCircle2, Download, FileText, Plus, Scale, Trash2 } from 'lucide-react';
import { bangkokYear, employeesForYear } from '../../data/phase1Core';
import { useSkillState } from '../../data/phase1Store';
import { useLms } from '../../data/lmsStore';
import { bkkDate, courseHours, DSD_STATUS, TRAINING_KINDS } from '../../data/lmsCore';
import { EXTERNAL_KINDS, lmsConfigActions, useLmsConfig } from '../../data/lmsSettings';
import type { ExternalRecord } from '../../data/lmsSettings';
import { complianceReport, courseCountable } from '../../data/lmsCompliance';
import { downloadCsv } from '../../lib/phase1Export';
import { Avatar } from '../../components/Avatar';
import { Can } from '../../components/Permission';
import { Paged } from '../../components/Paged';
import { buttonClass, EmptyState, Field, inputClass, panelClass } from '../../components/Phase1Shared';
import { RolePageIntro } from '../../components/RolePageIntro';
import { formatThaiDate, Pill } from '../../components/lms/LmsShared';

const th = 'px-3 py-2.5 text-left text-xs font-semibold text-slate-500';
const td = 'px-3 py-3';
const baht = (n: number) => n.toLocaleString('th-TH', { maximumFractionDigits: 2 });
const daysUntil = (date: string, today: string) => Math.round((new Date(`${date}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / 86400000);

function Panel({ title, note, children, action }: { title: string; note?: string; children: ReactNode; action?: ReactNode }) {
  return <section className={`${panelClass} min-w-0 p-5`}><header className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-bold text-slate-900">{title}</h2>{note && <p className="mt-1 text-xs leading-5 text-slate-500">{note}</p>}</div>{action}</header>{children}</section>;
}

function ExternalForm({ year, people, onDone }: { year: number; people: { id: string; name: string }[]; onDone: () => void }) {
  const [form, setForm] = useState({ who: '', kind: 'skill-test' as ExternalRecord['kind'], title: '', date: `${year}-${bkkDate().slice(5)}`, hours: 0, dsdNo: '', note: '' });
  const [error, setError] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    try {
      const employeeId = form.who.trim().split(/\s/)[0];
      if (!people.some(p => p.id === employeeId)) throw new Error('เลือกพนักงานจากรายการ (พิมพ์รหัสหรือชื่อ)');
      lmsConfigActions.addExternal({ employeeId, kind: form.kind, title: form.title, date: form.date, hours: form.hours, dsdNo: form.dsdNo.trim() || undefined, note: form.note.trim() || undefined, createdBy: 'ผู้ดูแลระบบ' });
      onDone();
    } catch (x) { setError((x as Error).message); }
  };
  return <form onSubmit={submit} className="grid gap-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4 md:grid-cols-3" aria-label="บันทึกผลฝึกนอกระบบ">
    <Field label="พนักงาน"><input list="ext-people" className={inputClass} value={form.who} onChange={e => setForm({ ...form, who: e.target.value })} placeholder="พิมพ์รหัสหรือชื่อ"/><datalist id="ext-people">{people.map(p => <option key={p.id} value={`${p.id} · ${p.name}`}/>)}</datalist></Field>
    <Field label="ประเภท"><select className={inputClass} value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value as ExternalRecord['kind'] })}>{(Object.keys(EXTERNAL_KINDS) as ExternalRecord['kind'][]).map(k => <option key={k} value={k}>{EXTERNAL_KINDS[k]}</option>)}</select></Field>
    <Field label="ชื่อหลักสูตร / สาขาที่ทดสอบ"><input className={inputClass} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })}/></Field>
    <Field label="วันที่ผ่าน"><input type="date" className={inputClass} value={form.date} onChange={e => setForm({ ...form, date: e.target.value })}/></Field>
    <Field label="ชั่วโมง"><input type="number" min={0} step={0.5} className={inputClass} value={form.hours} onChange={e => setForm({ ...form, hours: Number(e.target.value) })}/></Field>
    <Field label="เลขที่หนังสือเห็นชอบ / เลขที่ใบรับรอง"><input className={inputClass} value={form.dsdNo} onChange={e => setForm({ ...form, dsdNo: e.target.value })}/></Field>
    {error && <p role="alert" className="text-sm text-red-700 md:col-span-3">{error}</p>}
    <div className="flex gap-2 md:col-span-3"><button className={buttonClass}>บันทึก</button><button type="button" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700" onClick={onDone}>ยกเลิก</button></div>
  </form>;
}

export default function LmsCompliancePage({ canManage = false, onNavigate }: { canManage?: boolean; onNavigate?: (page: string) => void }) {
  const skill = useSkillState(); const lms = useLms(); const config = useLmsConfig();
  const today = bkkDate(); const [year, setYear] = useState(bangkokYear()); const [adding, setAdding] = useState(false); const [query, setQuery] = useState('');
  const employees = employeesForYear(skill, bangkokYear()).filter(e => e.id !== 'EMP999').map(e => ({ id: e.id, name: e.name, department: e.department }));
  const r = complianceReport({ year, today, employees, lms, external: config.external, settings: config.settings });
  const settings = config.settings; const names = new Map(employees.map(e => [e.id, e.name]));
  const approvalDays = daysUntil(r.approvalDeadline, today); const payDays = daysUntil(r.payDeadline, today);
  const gaps = r.notCounted.filter(e => !query.trim() || `${e.id} ${e.name} ${e.department}`.toLowerCase().includes(query.trim().toLowerCase()));
  const courseRows = lms.courses.filter(c => c.status !== 'draft' || c.legal?.kind !== 'general').map(c => ({ c, v: courseCountable(c, settings), done: lms.enrollments.filter(e => e.courseId === c.id && e.status === 'certified' && e.certifiedAt?.startsWith(String(year))).length }));

  function exportCsv() {
    downloadCsv(`lms-dsd-${year}.csv`, [
      ['รายงานผู้ผ่านการพัฒนาฝีมือแรงงาน (ตัวช่วยเบื้องต้น ไม่ใช่แบบยื่นทางการ)', year], ['จำนวนลูกจ้างเฉลี่ย', r.average], ['ต้องพัฒนาไม่น้อยกว่า (คน)', r.required], ['ผ่านแล้ว (คน)', r.trained], ['ขาด (คน)', r.shortfall], ['เงินสมทบโดยประมาณ (บาท)', r.contribution], [],
      ['รหัสพนักงาน', 'ชื่อ', 'แผนก', 'ชั่วโมงรวม', 'หลักสูตร / ผลทดสอบ', 'เลขที่เห็นชอบ'],
      ...r.counted.map(p => [p.employee.id, p.employee.name, p.employee.department, p.hours, p.titles.join(' ; '), p.sources.map(s => s.kind === 'lms' ? lms.courses.find(c => c.id === s.courseId)?.legal?.dsdNo ?? '' : config.external.find(x => x.id === s.recordId)?.dsdNo ?? '').filter(Boolean).join(' ; ')]),
    ]);
  }

  const status = !r.inScope ? { tone: 'bg-slate-700', title: r.exempt ? 'กิจการได้รับยกเว้น' : !settings.law.enabled ? 'ปิดการติดตามตามกฎหมาย' : `ยังไม่อยู่ในข่ายบังคับ (ลูกจ้างไม่ถึง ${settings.law.minHeadcount} คน)`, detail: 'ไม่ต้องส่งเงินสมทบตามเงื่อนไขที่ตั้งไว้ ปรับเกณฑ์ได้ในหน้าตั้งค่า' }
    : r.met ? { tone: 'bg-emerald-700', title: 'ครบตามสัดส่วนที่กฎหมายกำหนดแล้ว', detail: `ไม่ต้องส่งเงินสมทบประจำปี ${year} ตามข้อมูลที่บันทึก` }
    : { tone: 'bg-blue-900', title: `ยังต้องพัฒนาอีก ${r.shortfall} คน`, detail: `ถ้าสิ้นปีไม่ครบ ประมาณการเงินสมทบ ${baht(r.contribution)} บาท` };

  return <div className="space-y-5">
    <Can id="header"><RolePageIntro title="การปฏิบัติตามกฎหมายพัฒนาฝีมือแรงงาน" description="ติดตามสัดส่วนลูกจ้างที่ผ่านการฝึกเทียบกับเกณฑ์ของ พ.ร.บ.ส่งเสริมการพัฒนาฝีมือแรงงาน พ.ศ. 2545 (ฉบับที่ 2) พ.ศ. 2557 พร้อมประมาณการเงินสมทบ ตัวช่วยคำนวณเบื้องต้น ไม่ใช่แบบยื่นอย่างเป็นทางการ"/></Can>
    <Can id="filters"><div className="flex flex-wrap items-end justify-between gap-3">
      <div className="w-40"><Field label="ปีปฏิทิน"><select className={inputClass} value={year} onChange={e => setYear(Number(e.target.value))}>{Array.from({ length: 4 }, (_, i) => bangkokYear() - i).map(y => <option key={y}>{y}</option>)}</select></Field></div>
      <Can id="export"><button type="button" className={buttonClass} onClick={exportCsv} disabled={!r.counted.length}><Download size={16}/>ส่งออกรายชื่อผู้ผ่านการฝึก</button></Can></div></Can>

    <Can id="summary"><section className="grid overflow-hidden rounded-xl text-white lg:grid-cols-12" aria-label="สรุปการปฏิบัติตามกฎหมาย">
      <div className={`${status.tone} p-6 lg:col-span-5`}><p className="flex items-center gap-2 text-sm text-white/80"><Scale size={16}/>ปี {year}</p><p className="mt-2 text-2xl font-bold leading-snug">{status.title}</p><p className="mt-2 text-sm leading-6 text-white/80">{status.detail}</p>
        {r.inScope && <div className="mt-5"><div className="mb-1.5 flex justify-between text-xs text-white/80"><span>ผ่านแล้ว {r.trained} จาก {r.required} คน</span><span className="font-semibold text-white">{r.ratio}%</span></div><div role="progressbar" aria-label="ความคืบหน้าตามเกณฑ์กฎหมาย" aria-valuenow={r.ratio} aria-valuemin={0} aria-valuemax={100} className="h-2.5 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-white" style={{ width: `${r.ratio}%` }}/></div></div>}</div>
      <dl className="grid grid-cols-2 gap-px bg-slate-200 text-slate-900 sm:grid-cols-4 lg:col-span-7">{[['ลูกจ้างเฉลี่ย', `${r.average}`, `${r.monthsCounted} เดือนที่อยู่ในข่าย`], ['ต้องพัฒนา', `${r.required}`, `${settings.law.thresholdPct}% ของเฉลี่ย`], ['ผ่านแล้ว', `${r.trained}`, `ชั่วโมงเฉลี่ย ${r.avgHours}`], ['ขาดอีก', `${r.shortfall}`, r.shortfall ? `เงินสมทบ ${baht(r.contribution)} บาท` : 'ครบแล้ว']].map(([label, value, note]) => <div key={label} className="bg-white p-5"><dt className="text-sm text-slate-500">{label}</dt><dd className="mt-1 text-3xl font-bold tabular-nums">{value}</dd><dd className="mt-1 text-xs text-slate-500">{note}</dd></div>)}</dl>
    </section></Can>

    <div className="grid gap-5 xl:grid-cols-12">
      <div className="xl:col-span-5"><Can id="deadlines"><Panel title="กำหนดการสำคัญ" note="ตามคู่มือ กพร. ส่วนที่ 5">
        <ol className="space-y-3">{[
          { icon: CalendarClock, title: 'ยื่นหลักสูตรและค่าใช้จ่ายขอความเห็นชอบ', detail: 'ภายใน 60 วันนับจากฝึกเสร็จ ถ้าฝึกเสร็จ 18 พ.ย. ถึง 31 ธ.ค. ไม่เกิน 15 ม.ค. ของปีถัดไป', date: r.approvalDeadline, days: approvalDays },
          { icon: AlertTriangle, title: 'ส่งเงินสมทบพร้อมแบบ สท.2', detail: 'ภายในเดือนมีนาคมของปีถัดไป ล่าช้าเสียเงินเพิ่มเดือนละ ' + settings.law.surchargePct + '%', date: r.payDeadline, days: payDays },
        ].map(i => <li key={i.title} className="flex gap-3"><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${i.days < 0 ? 'bg-red-50 text-red-700' : i.days <= 30 ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-700'}`}><i.icon size={17} aria-hidden="true"/></span>
          <div className="min-w-0"><p className="text-sm font-semibold text-slate-800">{i.title}</p><p className="text-xs leading-5 text-slate-500">{i.detail}</p><p className="mt-1 text-xs font-semibold text-slate-700">{formatThaiDate(i.date)} · {i.days < 0 ? `เลยมาแล้ว ${-i.days} วัน` : i.days === 0 ? 'ครบกำหนดวันนี้' : `อีก ${i.days} วัน`}</p></div></li>)}</ol>
        {r.late > 0 && r.shortfall > 0 && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">เลยกำหนดส่งเงินสมทบ {r.late} เดือน เงินเพิ่มโดยประมาณ {baht(r.surcharge)} บาท รวม {baht(r.total)} บาท</p>}
      </Panel></Can></div>
      <div className="xl:col-span-7"><Can id="calc"><Panel title="วิธีคำนวณจากข้อมูลจริง" note="แสดงตัวเลขที่ใช้ เพื่อตรวจสอบกับ กพร. ได้">
        <dl className="divide-y divide-slate-100 text-sm">{[
          ['ลูกจ้างสิ้นเดือน (นับจากเดือนที่ถึง ' + settings.law.minHeadcount + ' คน)', r.inScope ? r.headcounts.slice(12 - r.monthsCounted).join(' + ') : '-'],
          ['ค่าเฉลี่ย (เศษปัดทิ้ง)', r.inScope ? `${r.average} คน` : '-'],
          [`ต้องพัฒนา = ${r.average} × ${settings.law.thresholdPct}% (เศษปัดทิ้ง)`, `${r.required} คน`],
          ['ผ่านการฝึกและนับได้ (ไม่นับซ้ำคน)', `${r.trained} คน`],
          [`ฐานค่าจ้าง = ${settings.law.minWagePerDay} × 30 วัน`, `${baht(r.base)} บาท`],
          [`เงินสมทบ = ${baht(r.base)} × ${r.shortfall} คน × ${r.monthsCounted} เดือน × ${settings.law.contributionPct} ÷ 100`, `${baht(r.contribution)} บาท`],
        ].map(([k, v]) => <div key={k} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5"><dt className="min-w-0 text-slate-600">{k}</dt><dd className="font-semibold tabular-nums text-slate-900">{v}</dd></div>)}</dl>
        <p className="mt-3 text-xs leading-5 text-slate-500">ค่าจ้างขั้นต่ำที่ตั้งไว้ {settings.law.minWagePerDay} บาทต่อวัน ต้องตรวจกับ กพร. ว่าตรงกับอัตราที่ใช้บังคับ (ตั้งค่าได้ที่หน้าตั้งค่าระบบเรียนออนไลน์)</p>
      </Panel></Can></div>
    </div>

    <div className="grid gap-5 xl:grid-cols-12">
      <div className="xl:col-span-5"><Can id="departments"><Panel title="ความคืบหน้ารายแผนก">
        <ul className="space-y-3">{r.departments.map(d => { const share = d.headcount ? Math.round(d.trained / d.headcount * 100) : 0;
          return <li key={d.department}><div className="mb-1 flex items-baseline justify-between text-sm"><span className="text-slate-700">{d.department}</span><span className="tabular-nums"><strong className="text-slate-900">{d.trained}</strong><span className="text-xs text-slate-500"> / {d.headcount} คน · {share}%</span></span></div><div className="h-2 rounded bg-slate-100"><div className="h-full rounded bg-blue-600" style={{ width: `${share}%` }}/></div></li>; })}</ul>
      </Panel></Can></div>
      <div className="xl:col-span-7"><Can id="courses"><Panel title="หลักสูตรกับเงื่อนไขตามกฎหมาย" note="หลักสูตรที่ยังไม่ผ่านเงื่อนไขจะไม่ถูกนับเป็นผู้ผ่านการฝึก">
        <Paged items={courseRows} unit="หลักสูตร">{({ rows, bar }) => <div className="overflow-hidden rounded-lg border border-slate-200"><div className="overflow-x-auto"><table className="w-full min-w-[40rem] text-sm"><thead className="bg-slate-50"><tr><th className={th}>หลักสูตร</th><th className={th}>ประเภท</th><th className={`${th} text-right`}>ชม.</th><th className={th}>กพร.</th><th className={`${th} text-right`}>ผ่านปี {year}</th><th className={th}>นับได้</th></tr></thead>
          <tbody>{rows.map(({ c, v, done }) => <tr key={c.id} className="border-t border-slate-100"><td className={td}><p className="font-semibold text-slate-800">{c.title}</p><p className="text-xs text-slate-500">{c.code}{c.legal?.dsdNo ? ` · ${c.legal.dsdNo}` : ''}</p></td><td className={`${td} text-xs text-slate-600`}>{TRAINING_KINDS[c.legal?.kind ?? 'general']}</td><td className={`${td} text-right tabular-nums`}>{courseHours(c)}</td><td className={`${td} text-xs text-slate-600`}>{DSD_STATUS[c.legal?.dsdStatus ?? 'none']}</td><td className={`${td} text-right tabular-nums`}>{done}</td><td className={td}>{v.ok ? <Pill tone="green">นับได้</Pill> : <span title={v.reason}><Pill tone="amber">ไม่นับ</Pill></span>}</td></tr>)}</tbody></table></div>{bar}</div>}</Paged>
        {canManage && onNavigate && <button type="button" className="mt-3 text-sm font-semibold text-blue-700 hover:underline" onClick={() => onNavigate('admin-lms-courses')}>แก้ข้อมูลตามกฎหมายของหลักสูตร</button>}
      </Panel></Can></div>
    </div>

    <Can id="roster"><Panel title={`ผู้ผ่านการฝึกที่นับได้ปี ${year} (${r.trained} คน)`} note="นับ 1 คนต่อ 1 ครั้ง แม้ผ่านหลายหลักสูตร ตามคู่มือ กพร.">
      {!r.counted.length ? <EmptyState>ยังไม่มีผู้ผ่านการฝึกที่นับได้ในปีนี้</EmptyState> : <Paged items={r.counted} unit="คน" resetKey={String(year)}>{({ rows, bar }) => <div className="overflow-hidden rounded-lg border border-slate-200"><div className="overflow-x-auto"><table className="w-full min-w-[40rem] text-sm"><thead className="bg-slate-50"><tr><th className={th}>พนักงาน</th><th className={th}>แผนก</th><th className={`${th} text-right`}>ชั่วโมงรวม</th><th className={th}>หลักสูตร / ผลทดสอบ</th></tr></thead>
        <tbody>{rows.map(p => <tr key={p.employee.id} className="border-t border-slate-100"><td className={td}><div className="flex items-center gap-3"><Avatar name={p.employee.name} size="sm"/><div><p className="font-semibold text-slate-800">{p.employee.name}</p><p className="text-xs text-slate-500">{p.employee.id}</p></div></div></td><td className={`${td} text-slate-600`}>{p.employee.department}</td><td className={`${td} text-right tabular-nums`}>{p.hours}</td><td className={`${td} text-xs text-slate-600`}>{p.titles.join(' · ')}</td></tr>)}</tbody></table></div>{bar}</div>}</Paged>}
    </Panel></Can>

    <Can id="gaps"><Panel title={`ยังไม่นับเป็นผู้ผ่านการฝึก (${r.notCounted.length} คน)`} note="รายชื่อสำหรับวางแผนอบรมให้ครบสัดส่วน" action={<input type="search" aria-label="ค้นหาพนักงานที่ยังไม่ผ่าน" className={`${inputClass} w-56`} placeholder="ค้นหาชื่อ รหัส แผนก" value={query} onChange={e => setQuery(e.target.value)}/>}>
      <Paged items={gaps} unit="คน" resetKey={`${year}|${query}`}>{({ rows, bar }) => <div className="overflow-hidden rounded-lg border border-slate-200"><div className="overflow-x-auto"><table className="w-full min-w-[32rem] text-sm"><thead className="bg-slate-50"><tr><th className={th}>รหัส</th><th className={th}>ชื่อ</th><th className={th}>แผนก</th></tr></thead><tbody>{rows.map(e => <tr key={e.id} className="border-t border-slate-100"><td className={`${td} font-mono text-xs text-slate-500`}>{e.id}</td><td className={`${td} font-semibold text-slate-800`}>{e.name}</td><td className={`${td} text-slate-600`}>{e.department}</td></tr>)}</tbody></table></div>{bar}</div>}</Paged>
    </Panel></Can>

    {r.excluded.length > 0 && <Can id="excluded"><Panel title={`รายการที่ยังไม่นับ (${r.excluded.length})`} note="ผ่านการเรียนแล้วแต่ยังไม่เข้าเงื่อนไขตามกฎหมาย แก้ข้อมูลหลักสูตรแล้วจะนับให้อัตโนมัติ">
      <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto text-sm">{r.excluded.slice(0, 50).map((x, i) => <li key={i} className="flex flex-wrap justify-between gap-2 py-2"><span className="text-slate-700">{x.employee} · {x.title}</span><span className="text-xs text-amber-800">{x.reason}</span></li>)}</ul>
    </Panel></Can>}

    <Can id="external"><Panel title="บันทึกผลฝึกนอกระบบและผลทดสอบ" note="ผลฝึกอบรมภายนอก ผลทดสอบมาตรฐานฝีมือแห่งชาติ หรือผลการรับรองความรู้ความสามารถ ที่ไม่ได้เรียนผ่านระบบนี้" action={canManage && !adding ? <Can id="external" action="create"><button type="button" className={buttonClass} onClick={() => setAdding(true)}><Plus size={15}/>เพิ่มรายการ</button></Can> : undefined}>
      {adding && <div className="mb-4"><ExternalForm year={year} people={employees} onDone={() => setAdding(false)}/></div>}
      {!config.external.filter(x => x.date.startsWith(String(year))).length ? <p className="rounded-lg bg-slate-50 p-5 text-center text-sm text-slate-500">ยังไม่มีรายการของปี {year}</p> : <ul className="divide-y divide-slate-100">{config.external.filter(x => x.date.startsWith(String(year))).map(x => <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm"><FileText size={15} className="text-slate-400" aria-hidden="true"/><span className="min-w-0 flex-1 basis-56"><strong className="text-slate-800">{names.get(x.employeeId) ?? x.employeeId}</strong> · {x.title}<span className="block text-xs text-slate-500">{EXTERNAL_KINDS[x.kind]} · {formatThaiDate(x.date)}{x.hours ? ` · ${x.hours} ชม.` : ''}{x.dsdNo ? ` · เลขที่ ${x.dsdNo}` : ''}</span></span>
        {x.kind === 'external-training' && settings.law.requireDsdApproval && !x.dsdNo && <Pill tone="amber">ยังไม่นับ: ไม่มีเลขเห็นชอบ</Pill>}
        {canManage && <Can id="external" action="delete"><button type="button" aria-label={`ลบรายการ ${x.title}`} className="rounded-lg border border-slate-200 p-2 text-red-700 hover:bg-red-50" onClick={() => { if (window.confirm('ลบรายการนี้?')) lmsConfigActions.removeExternal(x.id); }}><Trash2 size={14}/></button></Can>}</li>)}</ul>}
    </Panel></Can>

    <p className="flex items-start gap-2 text-xs leading-5 text-slate-500"><CheckCircle2 size={14} className="mt-0.5 shrink-0"/>ที่มา: คู่มือ กพร. "แนวปฏิบัติการยื่นแบบแสดงการจ่ายเงินสมทบกองทุนพัฒนาฝีมือแรงงาน" และ พ.ร.บ.ส่งเสริมการพัฒนาฝีมือแรงงาน พ.ศ. 2545 มาตรา 29 ถึง 31 · ตรวจเงื่อนไขล่าสุดกับกรมพัฒนาฝีมือแรงงานก่อนยื่นจริงเสมอ</p>
  </div>;
}
