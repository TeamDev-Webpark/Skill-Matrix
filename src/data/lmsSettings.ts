/** การตั้งค่าระบบเรียนออนไลน์ (Admin ปรับได้) และบันทึกผลฝึกนอกระบบ เก็บในเบราว์เซอร์ในโหมดสาธิต */
import { useSyncExternalStore } from 'react';
import type { TrainingKind } from './lmsCore';
import { demoExternalRecords } from './lmsDemoLegal';

export type ReviewMode = 'always' | 'after-pass' | 'never';
export const REVIEW_MODES: Record<ReviewMode, string> = { always: 'แสดงเฉลยทุกครั้งหลังสอบ', 'after-pass': 'แสดงเฉลยเมื่อสอบผ่านหรือใช้สิทธิ์ครบแล้ว', never: 'ไม่แสดงเฉลย' };

export interface LmsSettings {
  org: { name: string; branchNo: string; certificateSigner: string; certificateSignerTitle: string; docPrefix: string };
  law: {
    enabled: boolean;                 // เปิดโมดูลติดตามตามกฎหมายพัฒนาฝีมือแรงงาน
    exempt: boolean;                  // กิจการที่ได้รับยกเว้น (เช่น โรงเรียนเอกชน มูลนิธิ)
    minHeadcount: number;             // เกณฑ์ลูกจ้างที่อยู่ในข่ายบังคับ (กฎหมาย 100 คน)
    thresholdPct: number;             // สัดส่วนที่ต้องพัฒนา (กฎหมาย 50%)
    requireDsdApproval: boolean;      // นับเฉพาะหลักสูตรที่ กพร. เห็นชอบแล้ว
    minWagePerDay: number;            // ค่าจ้างขั้นต่ำต่อวันที่ใช้เป็นฐาน (ต้องตรวจกับ กพร. ทุกปี)
    contributionPct: number;          // อัตราเงินสมทบ (กฎหมาย 1%)
    surchargePct: number;             // เงินเพิ่มต่อเดือนเมื่อจ่ายล่าช้า (กฎหมาย 1.5%)
    monthlyHeadcount: Record<string, (number | null)[]>;   // ปี -> จำนวนลูกจ้างสิ้นเดือน 12 ช่อง (null = ใช้จำนวนพนักงานปัจจุบัน)
  };
  defaults: { category: string; passScore: number; maxAttempts: number; validityMonths: number; sequential: boolean; timeLimitMin: number; legalKind: TrainingKind };
  rules: { retakeCooldownMin: number; idleSeconds: number; showTimers: boolean; examWarnMin: number; reviewAnswers: ReviewMode; expiringDays: number; dueReminderDays: number };
  categories: string[];
}
export interface ExternalRecord {
  id: string; employeeId: string; kind: 'external-training' | 'skill-test' | 'knowledge-cert';
  title: string; date: string; hours: number; dsdNo?: string; note?: string; createdBy: string;
}
export const EXTERNAL_KINDS: Record<ExternalRecord['kind'], string> = { 'external-training': 'ฝึกอบรมนอกระบบ (ภายนอก/จ้างจัด)', 'skill-test': 'ผ่านการทดสอบมาตรฐานฝีมือแห่งชาติ', 'knowledge-cert': 'ผ่านการรับรองความรู้ความสามารถ' };
export interface LmsConfig { settings: LmsSettings; external: ExternalRecord[] }

export const defaultSettings = (): LmsSettings => ({
  org: { name: '', branchNo: '', certificateSigner: '', certificateSignerTitle: 'ผู้จัดการฝ่ายทรัพยากรบุคคล', docPrefix: 'CERT' },
  law: { enabled: true, exempt: false, minHeadcount: 100, thresholdPct: 50, requireDsdApproval: true, minWagePerDay: 300, contributionPct: 1, surchargePct: 1.5, monthlyHeadcount: {} },
  defaults: { category: 'คุณภาพ', passScore: 80, maxAttempts: 3, validityMonths: 12, sequential: true, timeLimitMin: 0, legalKind: 'general' },
  rules: { retakeCooldownMin: 0, idleSeconds: 90, showTimers: true, examWarnMin: 5, reviewAnswers: 'always', expiringDays: 60, dueReminderDays: 7 },
  categories: ['ความปลอดภัย', 'คุณภาพ', 'เทคนิคการผลิต', 'ระบบและเอกสาร', 'ทักษะทั่วไป'],
});

/** ตรวจค่าที่ตั้ง คืนรายการข้อผิดพลาดเป็นภาษาไทย (ว่าง = ใช้ได้) */
export function validateSettings(s: LmsSettings): string[] {
  const e: string[] = []; const num = (v: number, min: number, max: number) => Number.isFinite(v) && v >= min && v <= max;
  if (!num(s.law.minHeadcount, 1, 100000)) e.push('จำนวนลูกจ้างที่อยู่ในข่ายบังคับต้องอยู่ระหว่าง 1 ถึง 100,000');
  if (!num(s.law.thresholdPct, 1, 100)) e.push('สัดส่วนที่ต้องพัฒนาต้องอยู่ระหว่าง 1 ถึง 100%');
  if (!num(s.law.minWagePerDay, 0, 100000)) e.push('ค่าจ้างขั้นต่ำต่อวันต้องเป็นตัวเลขไม่ติดลบ');
  if (!num(s.law.contributionPct, 0, 100)) e.push('อัตราเงินสมทบต้องอยู่ระหว่าง 0 ถึง 100%');
  if (!num(s.law.surchargePct, 0, 100)) e.push('อัตราเงินเพิ่มต้องอยู่ระหว่าง 0 ถึง 100%');
  for (const [year, list] of Object.entries(s.law.monthlyHeadcount)) if (list.length !== 12 || list.some(v => v !== null && !num(v, 0, 1000000))) e.push(`จำนวนลูกจ้างรายเดือนปี ${year} ไม่ถูกต้อง`);
  if (!num(s.defaults.passScore, 1, 100)) e.push('เกณฑ์ผ่านเริ่มต้นต้องอยู่ระหว่าง 1 ถึง 100');
  if (!Number.isInteger(s.defaults.maxAttempts) || s.defaults.maxAttempts < 1 || s.defaults.maxAttempts > 10) e.push('จำนวนครั้งที่สอบได้เริ่มต้นต้องอยู่ระหว่าง 1 ถึง 10');
  if (!Number.isInteger(s.defaults.validityMonths) || s.defaults.validityMonths < 0) e.push('อายุใบรับรองเริ่มต้นต้องไม่ติดลบ');
  if (!num(s.defaults.timeLimitMin, 0, 600)) e.push('เวลาทำข้อสอบเริ่มต้นต้องอยู่ระหว่าง 0 ถึง 600 นาที');
  if (!num(s.rules.retakeCooldownMin, 0, 10080)) e.push('เวลารอสอบซ้ำต้องอยู่ระหว่าง 0 ถึง 10,080 นาที');
  if (!num(s.rules.idleSeconds, 15, 3600)) e.push('เวลาที่ถือว่าหยุดเรียนต้องอยู่ระหว่าง 15 ถึง 3,600 วินาที');
  if (!num(s.rules.examWarnMin, 0, 60)) e.push('เตือนก่อนหมดเวลาต้องอยู่ระหว่าง 0 ถึง 60 นาที');
  if (!num(s.rules.expiringDays, 1, 365)) e.push('แจ้งเตือนใบรับรองใกล้หมดอายุต้องอยู่ระหว่าง 1 ถึง 365 วัน');
  if (!num(s.rules.dueReminderDays, 0, 90)) e.push('แจ้งเตือนก่อนครบกำหนดเรียนต้องอยู่ระหว่าง 0 ถึง 90 วัน');
  const cats = s.categories.map(c => c.trim()).filter(Boolean);
  if (!cats.length) e.push('ต้องมีหมวดหมู่หลักสูตรอย่างน้อย 1 หมวด');
  if (new Set(cats.map(c => c.toLowerCase())).size !== cats.length) e.push('ชื่อหมวดหมู่ซ้ำกัน');
  if (!cats.includes(s.defaults.category)) e.push('หมวดหมู่เริ่มต้นต้องอยู่ในรายการหมวดหมู่');
  return e;
}
/** รวมค่าที่เก็บไว้กับค่าเริ่มต้น เพื่อให้ตัวเลือกที่เพิ่มใหม่มีค่าเสมอ */
export function mergeSettings(saved: unknown): LmsSettings {
  const base = defaultSettings(); const s = (saved && typeof saved === 'object' ? saved : {}) as Partial<LmsSettings>;
  return { org: { ...base.org, ...s.org }, law: { ...base.law, ...s.law, monthlyHeadcount: { ...(s.law?.monthlyHeadcount ?? {}) } }, defaults: { ...base.defaults, ...s.defaults }, rules: { ...base.rules, ...s.rules }, categories: Array.isArray(s.categories) && s.categories.length ? s.categories : base.categories };
}

/* ---------- store ---------- */
const KEY = 'skillmatrix.lms.settings.v1';
const listeners = new Set<() => void>();
function load(): LmsConfig {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!data) return { settings: defaultSettings(), external: demoExternalRecords() };
    return { settings: mergeSettings(data?.settings), external: Array.isArray(data?.external) ? data.external : [] };
  } catch { return { settings: defaultSettings(), external: [] }; }
}
let config = typeof localStorage === 'undefined' ? { settings: defaultSettings(), external: [] } : load();
function commit(next: LmsConfig) {
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { throw new Error('บันทึกการตั้งค่าไม่สำเร็จ กรุณาตรวจสอบพื้นที่จัดเก็บของเบราว์เซอร์'); }
  config = next; listeners.forEach(l => l());
}
if (typeof window !== 'undefined') window.addEventListener?.('storage', event => { if (event.key === KEY || event.key === null) { config = load(); listeners.forEach(l => l()); } });
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useLmsConfig = () => useSyncExternalStore(subscribe, () => config, () => config);
export const getLmsSettings = () => config.settings;
export const lmsConfigActions = {
  saveSettings: (settings: LmsSettings) => { const errors = validateSettings(settings); if (errors.length) throw new Error(errors[0]); commit({ ...config, settings: structuredClone(settings) }); },
  resetSettings: () => commit({ ...config, settings: defaultSettings() }),
  addExternal: (record: Omit<ExternalRecord, 'id'>) => {
    if (!record.employeeId) throw new Error('เลือกพนักงาน');
    if (!record.title.trim()) throw new Error('ระบุชื่อหลักสูตรหรือผลการทดสอบ');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(record.date)) throw new Error('ระบุวันที่');
    if (!(record.hours >= 0 && record.hours <= 1000)) throw new Error('ชั่วโมงอบรมต้องอยู่ระหว่าง 0 ถึง 1000');
    commit({ ...config, external: [...config.external, { ...record, title: record.title.trim(), id: `EXT-${crypto.randomUUID().slice(0, 8)}` }] });
  },
  removeExternal: (id: string) => commit({ ...config, external: config.external.filter(r => r.id !== id) }),
};
