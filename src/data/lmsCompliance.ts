/** คำนวณการปฏิบัติตามกฎหมายส่งเสริมการพัฒนาฝีมือแรงงาน (ฉบับที่ 2) พ.ศ. 2557 มาตรา 29 ถึง 31
 *  อ้างอิงคู่มือ กพร. ส่วนที่ 5 (ดู LMS-LAW.md) ตัวช่วยคำนวณเบื้องต้น ไม่ใช่แบบยื่นอย่างเป็นทางการ */
import { courseHours } from './lmsCore';
import type { Course, LmsState } from './lmsCore';
import type { ExternalRecord, LmsSettings } from './lmsSettings';

export interface ComplianceEmployee { id: string; name: string; department: string }
export type CountSource = { kind: 'lms'; courseId: string } | { kind: 'external'; recordId: string; type: ExternalRecord['kind'] };
export interface CountedPerson { employee: ComplianceEmployee; hours: number; titles: string[]; sources: CountSource[] }

/** หลักสูตรนี้นับเป็นการฝึกตามกฎหมายได้หรือไม่ (ฝึกยกระดับ/เปลี่ยนสาขา และ กพร. เห็นชอบถ้ากำหนดไว้) */
export function courseCountable(c: Course, s: LmsSettings): { ok: boolean; reason?: string } {
  const legal = c.legal;
  if (!legal || (legal.kind !== 'upskill' && legal.kind !== 'reskill')) return { ok: false, reason: 'ไม่ใช่ฝึกยกระดับฝีมือหรือเปลี่ยนสาขาอาชีพ' };
  if (s.law.requireDsdApproval && legal.dsdStatus !== 'approved') return { ok: false, reason: legal.dsdStatus === 'applied' ? 'รอ กพร. เห็นชอบหลักสูตร' : 'ยังไม่ได้ยื่นขอความเห็นชอบหลักสูตร' };
  return { ok: true };
}
export const externalCountable = (r: ExternalRecord, s: LmsSettings) => r.kind !== 'external-training' || !s.law.requireDsdApproval || !!r.dsdNo?.trim();

/** บวกเดือนแบบไม่ล้นเดือน (31 มี.ค. + 1 เดือน = 30 เม.ย.) */
function addMonthsClamped(date: Date, months: number) {
  const y = date.getUTCFullYear(); const m = date.getUTCMonth() + months;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(date.getUTCDate(), last)));
}
/** จำนวนเดือนล่าช้าตามคู่มือ กพร.: เศษเดือนตั้งแต่ 15 วันนับเป็น 1 เดือน น้อยกว่านั้นตัดทิ้ง */
export function monthsLate(deadline: string, today: string) {
  if (today <= deadline) return 0;
  const start = new Date(`${deadline}T00:00:00Z`); const now = new Date(`${today}T00:00:00Z`);
  let full = 0;
  while (addMonthsClamped(start, full + 1) <= now) full += 1;
  const rest = Math.floor((now.getTime() - addMonthsClamped(start, full).getTime()) / 86400000);
  return full + (rest >= 15 ? 1 : 0);
}

export function monthlyHeadcounts(settings: LmsSettings, year: number, current: number) {
  const saved = settings.law.monthlyHeadcount[String(year)];
  return Array.from({ length: 12 }, (_, i) => saved?.[i] ?? current);
}

export function complianceReport(input: {
  year: number; today: string; employees: ComplianceEmployee[]; lms: LmsState; external: ExternalRecord[]; settings: LmsSettings;
}) {
  const { year, today, employees, lms, external, settings } = input;
  const headcounts = monthlyHeadcounts(settings, year, employees.length);
  const first = headcounts.findIndex(n => n >= settings.law.minHeadcount);
  const inScope = settings.law.enabled && !settings.law.exempt && first >= 0;
  const monthsCounted = first < 0 ? 0 : 12 - first;
  const sum = first < 0 ? 0 : headcounts.slice(first).reduce((n, v) => n + v, 0);
  const average = monthsCounted ? Math.floor(sum / monthsCounted) : 0;
  const required = inScope ? Math.floor(average * settings.law.thresholdPct / 100) : 0;

  const byId = new Map(employees.map(e => [e.id, e]));
  const counted = new Map<string, CountedPerson>();
  const add = (employeeId: string, hours: number, title: string, source: CountSource) => {
    const employee = byId.get(employeeId); if (!employee) return;
    const row = counted.get(employeeId) ?? { employee, hours: 0, titles: [], sources: [] };
    row.hours = Math.round((row.hours + hours) * 10) / 10; row.titles.push(title); row.sources.push(source); counted.set(employeeId, row);
  };
  const excluded: { title: string; employee: string; reason: string }[] = [];
  for (const e of lms.enrollments) {
    if (e.status !== 'certified' || !e.certifiedAt || Number(e.certifiedAt.slice(0, 4)) !== year) continue;
    const c = lms.courses.find(x => x.id === e.courseId); if (!c) continue;
    const verdict = courseCountable(c, settings);
    if (verdict.ok) add(e.employeeId, courseHours(c), c.title, { kind: 'lms', courseId: c.id });
    else if (c.legal && c.legal.kind !== 'general') excluded.push({ title: c.title, employee: e.employeeName, reason: verdict.reason! });
  }
  for (const r of external) {
    if (Number(r.date.slice(0, 4)) !== year) continue;
    if (externalCountable(r, settings)) add(r.employeeId, r.hours, r.title, { kind: 'external', recordId: r.id, type: r.kind });
    else excluded.push({ title: r.title, employee: byId.get(r.employeeId)?.name ?? r.employeeId, reason: 'ฝึกนอกระบบที่ยังไม่มีเลขความเห็นชอบ' });
  }

  const trained = counted.size; const shortfall = Math.max(0, required - trained);
  const base = settings.law.minWagePerDay * 30;
  const contribution = Math.round(base * shortfall * monthsCounted * settings.law.contributionPct) / 100;
  const payDeadline = `${year + 1}-03-31`;
  const late = monthsLate(payDeadline, today);
  const surcharge = Math.round(contribution * settings.law.surchargePct / 100 * late * 100) / 100;
  const departments = [...new Set(employees.map(e => e.department))].map(d => ({
    department: d, headcount: employees.filter(e => e.department === d).length, trained: [...counted.values()].filter(c => c.employee.department === d).length,
  })).sort((a, b) => b.headcount - a.headcount);
  const hoursTotal = Math.round([...counted.values()].reduce((n, c) => n + c.hours, 0) * 10) / 10;
  return {
    year, inScope, exempt: settings.law.exempt, headcounts, monthsCounted, average, required,
    trained, shortfall, met: inScope && shortfall === 0, ratio: required ? Math.min(100, Math.round(trained / required * 100)) : 100,
    base, contribution, payDeadline, late, surcharge, total: Math.round((contribution + surcharge) * 100) / 100,
    approvalDeadline: `${year + 1}-01-15`,
    counted: [...counted.values()].sort((a, b) => a.employee.name.localeCompare(b.employee.name, 'th')),
    notCounted: employees.filter(e => !counted.has(e.id)), excluded, departments, hoursTotal,
    avgHours: trained ? Math.round(hoursTotal / trained * 10) / 10 : 0,
  };
}
