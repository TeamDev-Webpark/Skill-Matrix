/** ข้อมูลตัวอย่าง (โหมดสาธิต): ประเภทการฝึกและสถานะความเห็นชอบหลักสูตรจาก กพร. เพื่อให้หน้ากฎหมายมีตัวเลขแสดง
 *  เลขที่เห็นชอบทั้งหมดขึ้นต้นว่า "ตัวอย่าง" ไม่ใช่เลขจริงของกรมพัฒนาฝีมือแรงงาน */
import type { CourseLegal, LmsState } from './lmsCore';

const LEGAL: Record<string, Omit<CourseLegal, 'provider'> & { provider?: CourseLegal['provider'] }> = {
  'CRS-QC-MEASURE': { kind: 'upskill', hours: 0, dsdStatus: 'approved', dsdNo: 'ตัวอย่าง 001/2569', dsdDate: '2026-02-20' },
  'CRS-QC-NC': { kind: 'upskill', hours: 0, dsdStatus: 'approved', dsdNo: 'ตัวอย่าง 002/2569', dsdDate: '2026-03-12' },
  'CRS-5S': { kind: 'upskill', hours: 0, dsdStatus: 'applied' },
  'CRS-PM-PLANNING': { kind: 'upskill', hours: 0, dsdStatus: 'approved', dsdNo: 'ตัวอย่าง 003/2569', dsdDate: '2026-04-02' },
  'CRS-WAREHOUSE-TRACEABILITY': { kind: 'reskill', hours: 0, dsdStatus: 'approved', dsdNo: 'ตัวอย่าง 004/2569', dsdDate: '2026-04-20' },
  'CRS-OJT-DATA1': { kind: 'upskill', hours: 0, dsdStatus: 'approved', dsdNo: 'ตัวอย่าง 005/2569', dsdDate: '2026-05-05' },
  'CRS-OJT-HV': { kind: 'upskill', hours: 0, dsdStatus: 'approved', dsdNo: 'ตัวอย่าง 006/2569', dsdDate: '2026-05-05' },
  'CRS-OJT-WELD': { kind: 'upskill', hours: 0, dsdStatus: 'approved', dsdNo: 'ตัวอย่าง 007/2569', dsdDate: '2026-05-05' },
  'CRS-OJT-LOSS': { kind: 'upskill', hours: 0, dsdStatus: 'approved', dsdNo: 'ตัวอย่าง 008/2569', dsdDate: '2026-05-05' },
  'CRS-MEDIA-WELD': { kind: 'upskill', hours: 0, dsdStatus: 'none' },
  'CRS-MEDIA-HV': { kind: 'upskill', hours: 0, dsdStatus: 'none' },
};
/** เติมเฉพาะหลักสูตรที่ยังไม่มีข้อมูลตามกฎหมาย ไม่ทับที่ Admin กรอกไว้ */
export function addDemoLegal(state: LmsState): LmsState {
  return { ...state, courses: state.courses.map(c => c.legal ? c : { ...c, timeLimitMin: c.timeLimitMin ?? 0, legal: { provider: 'in-house', ...(LEGAL[c.id] ?? { kind: 'general', hours: 0, dsdStatus: 'none' }) } as CourseLegal }) };
}
export function demoExternalRecords(year = new Date().getFullYear()) {
  return Array.from({ length: 24 }, (_, i) => ({
    id: `EXT-DEMO-${String(i + 1).padStart(2, '0')}`, employeeId: `EMP${String(100 + i * 3).padStart(3, '0')}`, kind: (i % 3 === 0 ? 'knowledge-cert' : 'skill-test') as 'skill-test' | 'knowledge-cert',
    title: i % 3 === 0 ? 'การรับรองความรู้ความสามารถ (ตัวอย่าง)' : 'ทดสอบมาตรฐานฝีมือแรงงานแห่งชาติ ระดับ 1 (ตัวอย่าง)', date: `${year}-0${(i % 6) + 3}-15`, hours: 0, createdBy: 'ข้อมูลตัวอย่าง',
  }));
}
