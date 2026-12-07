const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {load}=require('./test-source-loader.cjs');
global.window={addEventListener(){}};
const storage=new Map();
global.localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)};
const core=load(path.resolve('src/data/lmsCore.ts'));
const {lmsSeed}=load(path.resolve('src/data/lmsSeed.ts'));
const {addDemoHistory}=load(path.resolve('src/data/lmsDemoHistory.ts'));
const {addDemoCourses}=load(path.resolve('src/data/lmsDemoCourses.ts'));
const {addDemoPractical}=load(path.resolve('src/data/lmsDemoPractical.ts'));
const {lmsAnalytics}=load(path.resolve('src/data/lmsAnalytics.ts'));
const now=new Date('2026-10-14T04:00:00Z');
const staff={id:'EMP001',name:'นายสมชาย ใจดี',department:'QC Section'};
const chief={name:'หัวหน้า',reportIds:['EMP001']};
const fresh=()=>({courses:lmsSeed(now).courses,enrollments:[]});
function learnAll(s,id){const e=s.enrollments.find(x=>x.id===id);const c=s.courses.find(x=>x.id===e.courseId);for(const l of c.lessons)s=core.completeLesson(s,id,l.id,{},now);return s;}
function answerAll(s,id,right){const e=s.enrollments.find(x=>x.id===id);const c=s.courses.find(x=>x.id===e.courseId);const exam=core.buildExam(c,e);return Object.fromEntries(exam.map(q=>[q.id,right?q.correct[0]:[...q.choices.keys()].find(k=>!q.correct.includes(k))]));}

test('staff self-enrolls without a request and cannot duplicate or join other departments',()=>{
  let s=core.enroll(fresh(),staff,'CRS-SAFETY',{role:'staff',name:staff.name},{},now);
  assert.equal(s.enrollments[0].source,'self');assert.equal(s.enrollments[0].status,'in-progress');
  assert.throws(()=>core.enroll(s,staff,'CRS-SAFETY',{role:'staff',name:staff.name},{},now),/ลงทะเบียน/);
  assert.throws(()=>core.enroll(fresh(),staff,'CRS-5S',{role:'staff',name:staff.name},{},now),/แผนก/);
  assert.throws(()=>core.enroll(fresh(),staff,'CRS-DOC',{role:'staff',name:staff.name},{},now),/ยังไม่เปิด/);
});
test('lessons must be completed in order, exam needs all lessons, pass sends to chief',()=>{
  let s=core.enroll(fresh(),staff,'CRS-SAFETY',{role:'staff',name:staff.name},{},now);const id=s.enrollments[0].id;
  assert.throws(()=>core.completeLesson(s,id,'L-SAF-2',{},now),/บทก่อนหน้า/);
  assert.throws(()=>core.submitExam(s,id,{},now),/เรียนครบ/);
  s=learnAll(s,id);
  assert.throws(()=>core.submitExam(s,id,{},now),/ตอบให้ครบ/);
  const r=core.submitExam(s,id,answerAll(s,id,true),now);
  assert.equal(r.attempt.score,100);assert.equal(r.state.enrollments[0].status,'pending-chief');
});
test('failing three times locks the attempt; chief or admin unlock requires reason and restarts lessons',()=>{
  let s=core.enroll(fresh(),staff,'CRS-SAFETY',{role:'staff',name:staff.name},{},now);const id=s.enrollments[0].id;s=learnAll(s,id);
  for(let i=0;i<3;i++)s=core.submitExam(s,id,answerAll(s,id,false),now).state;
  assert.equal(s.enrollments[0].status,'locked');
  assert.throws(()=>core.submitExam(s,id,answerAll(s,id,true),now),/สอบ/);
  assert.throws(()=>core.unlockAttempts(s,'staff',chief,id,'x',now),/เฉพาะ/);
  assert.throws(()=>core.unlockAttempts(s,'chief',chief,id,' ',now),/เหตุผล/);
  s=core.unlockAttempts(s,'chief',chief,id,'อบรมซ้ำแล้ว',now);
  assert.equal(s.enrollments[0].status,'returned');assert.equal(core.attemptsUsed(s.enrollments[0]),0);assert.deepEqual(s.enrollments[0].lessonDone,{});
});
test('only the direct chief certifies; return needs reason; certify issues numbered certificate with expiry',()=>{
  let s=core.enroll(fresh(),staff,'CRS-SAFETY',{role:'staff',name:staff.name},{},now);const id=s.enrollments[0].id;s=learnAll(s,id);s=core.submitExam(s,id,answerAll(s,id,true),now).state;
  assert.throws(()=>core.certifyResult(s,'manager',chief,id,true,'',now),/หัวหน้า/);
  assert.throws(()=>core.certifyResult(s,'chief',{name:'x',reportIds:['EMP999']},id,true,'',now),/ลูกทีมตรง/);
  assert.throws(()=>core.certifyResult(s,'chief',chief,id,false,'',now),/เหตุผล/);
  const ok=core.certifyResult(s,'chief',chief,id,true,'ผ่าน',now).enrollments[0];
  assert.equal(ok.status,'certified');assert.equal(ok.certificateNo,'CERT-2026-0001');assert.equal(ok.expiryDate,'2027-10-14');
  const back=core.certifyResult(s,'chief',chief,id,false,'ทบทวนอีกครั้ง',now).enrollments[0];
  assert.equal(back.status,'returned');assert.deepEqual(back.lessonDone,{});
  assert.throws(()=>core.certifyResult(core.certifyResult(s,'chief',chief,id,true,'',now),'chief',chief,id,true,'',now),/ไม่พบ/);
  const expired=core.isExpired(ok,'2027-10-15');assert.equal(expired,true);
});
test('admin course management validates, versions published edits, protects history',()=>{
  let s=fresh();
  assert.throws(()=>core.saveCourse(s,'staff','x',core.emptyCourse(now),false,now),/เฉพาะผู้ดูแลระบบ/);
  const c=core.emptyCourse(now);c.code='LMS-099';c.title='ทดสอบ';
  assert.throws(()=>core.saveCourse(s,'admin','a',c,true,now),/บทเรียน/);
  const l=core.emptyLesson('article');l.title='บท 1';l.body='เนื้อหา';const q=core.emptyQuestion();q.text='ถาม';q.choices=['ก','ข','',''];q.correct=[0];
  const full={...c,lessons:[l],questions:[q]};
  s=core.saveCourse(s,'admin','a',full,true,now);const saved=s.courses.find(x=>x.id===c.id);assert.equal(saved.status,'published');assert.equal(saved.version,1);
  s=core.saveCourse(s,'admin','a',{...saved,lessons:[{...l,body:'แก้ไข'}]},false,now);assert.equal(s.courses.find(x=>x.id===c.id).version,2);
  assert.throws(()=>core.saveCourse(s,'admin','a',{...saved,code:'LMS-001'},false,now),/ซ้ำ/);
  const dup=core.duplicateCourse(s,'admin','a',c.id,now);assert.equal(dup.courses.length,s.courses.length+1);assert.equal(dup.courses.at(-1).status,'draft');
  s=core.enroll(s,staff,c.id,{role:'staff',name:'s'},{},now);
  assert.throws(()=>core.deleteCourse(s,'admin',c.id),/ประวัติ/);
  assert.throws(()=>core.removeEnrollment(core.certifyResult({...s,enrollments:[{...s.enrollments[0],status:'certified'}]},'chief',chief,'x',true,''),'admin','x'),/ไม่พบ/);
});
test('prerequisites, sequential flag and stats',()=>{
  const base=lmsSeed(now);
  const doc=base.courses.find(c=>c.id==='CRS-DOC');
  assert.equal(core.prerequisitesMet(base,doc,'EMP001'),false);
  const certified=base.enrollments.find(e=>e.status==='certified');
  assert.equal(core.prerequisitesMet(base,doc,certified.employeeId),true);
  const st=core.courseStats(base,'CRS-SAFETY','2026-10-14');
  assert.ok(st.enrolled>=3&&st.certified>=1&&st.locked>=1);
});
test('skill target: fit by current level, publish requires valid skill goal',()=>{
  const c={skillFromLevel:1,skillToLevel:2};
  assert.equal(core.skillFit(c,0),'too-early');assert.equal(core.skillFit(c,1),'recommended');assert.equal(core.skillFit(c,2),'reached');assert.equal(core.skillFit({skillFromLevel:0,skillToLevel:0},0),'none');
  const qc=lmsSeed(now).courses.find(x=>x.id==='CRS-QC-MEASURE');
  assert.equal(core.skillKey(qc),'QCW002-001_C');
  assert.ok(core.validateCourse({...qc,skillToLevel:1,skillFromLevel:1},[qc],true).some(e=>e.includes('สกิลเป้าหมาย')));
  assert.deepEqual(core.validateCourse(qc,[qc],true),[]);
});

test('question types: single, multiple (all-or-nothing / partial), true-false, short answer, per-question points',()=>{
  const mk=(o)=>({...core.emptyQuestion(o.type||'single'),text:'q',points:2,...o});
  const single=mk({choices:['a','b','c'],correct:[1]});
  assert.equal(core.gradeQuestion(single,1),2);assert.equal(core.gradeQuestion(single,0),0);assert.equal(core.gradeQuestion(single,undefined),0);
  const multi=mk({type:'multiple',choices:['a','b','c','d'],correct:[0,2]});
  assert.equal(core.gradeQuestion(multi,[0,2]),2);assert.equal(core.gradeQuestion(multi,[0]),0);assert.equal(core.gradeQuestion(multi,[0,1,2]),0);
  const part={...multi,partial:true};
  assert.equal(core.gradeQuestion(part,[0]),1);assert.equal(core.gradeQuestion(part,[0,1]),0);assert.equal(core.gradeQuestion(part,[0,2]),2);
  const tf=mk({type:'truefalse',choices:['ถูก','ผิด'],correct:[1]});assert.equal(core.gradeQuestion(tf,1),2);assert.equal(core.gradeQuestion(tf,0),0);
  const short=mk({type:'short',choices:[],correct:[],accepted:['  Calibration ','สอบเทียบ']});
  assert.equal(core.gradeQuestion(short,'calibration'),2);assert.equal(core.gradeQuestion(short,'สอบเทียบ '),2);assert.equal(core.gradeQuestion(short,'x'),0);
  const g=core.gradeExam([single,multi,tf,short],{[single.id]:1,[multi.id]:[0],[tf.id]:1,[short.id]:'x'});
  assert.equal(g.totalPoints,8);assert.equal(g.points,4);assert.equal(g.score,50);assert.equal(g.correct,2);
});
test('shuffled exam keeps the right answers mapped; legacy answerIndex questions are normalized; image-only choices count',()=>{
  const q=core.normalizeQuestion({id:'Q1',text:'x',choices:['a','b','c','d'],answerIndex:2,explanation:''});
  assert.deepEqual(q.correct,[2]);assert.equal(q.points,1);
  const c={...core.emptyCourse(now),questions:[{...q,shuffle:true,choices:['a','b','c','d'],choiceImages:['','','idb:x','']}],questionsPerExam:0};
  for(const id of ['A','B','C','D','E']){const e={id,attempts:[]};const [qq]=core.buildExam(c,e);assert.equal(qq.choices[qq.correct[0]],'c');assert.equal(qq.choiceImages[qq.correct[0]],'idb:x');}
  const imgOnly={...core.emptyQuestion(),text:'',image:'https://x/y.png',choices:['','',' ',''],choiceImages:['https://x/1.png','https://x/2.png','',''],correct:[1]};
  assert.deepEqual(core.validateCourse({...core.emptyCourse(now),code:'Z',title:'Z',questions:[imgOnly]},[],false),[]);
  assert.ok(core.validateCourse({...core.emptyCourse(now),code:'Z',title:'Z',questions:[{...imgOnly,correct:[3]}]},[],false).some(e=>e.includes('คำตอบที่ถูก')));
  assert.ok(core.validateCourse({...core.emptyCourse(now),code:'Z',title:'Z',questions:[{...imgOnly,type:'short',accepted:[' ']}]},[],false).some(e=>e.includes('คำตอบที่ยอมรับ')));
});
test('media refs collect from lessons and question/choice images; video source parser knows uploaded files',()=>{
  const media=load(path.resolve('src/data/lmsMedia.ts'));
  const c={...core.emptyCourse(now),lessons:[{...core.emptyLesson('video'),videoUrl:'idb:v1'}],questions:[{...core.emptyQuestion(),image:'idb:i1',choiceImages:['','idb:i2','https://x']}]};
  assert.deepEqual([...media.collectMediaRefs([c])].sort(),['idb:i1','idb:i2','idb:v1']);
  const vs=load(path.resolve('src/components/lms/videoSource.ts'));
  assert.equal(vs.parseVideoSource('idb:v1').kind,'file');assert.equal(vs.parseVideoSource('https://youtu.be/dQw4w9WgXcQ').kind,'youtube');assert.equal(vs.parseVideoSource('https://x.com/a.mp4').kind,'direct');
});

test('chief actions are limited to direct reports; demo chief queue only holds direct reports',()=>{
  const by={role:'chief',name:'c',reportIds:['EMP001']};
  assert.equal(core.enroll(fresh(),staff,'CRS-SAFETY',by,{},now).enrollments.length,1);
  assert.throws(()=>core.enroll(fresh(),{...staff,id:'EMP999'},'CRS-SAFETY',by,{},now),/ลูกทีมตรง/);
  let s=core.enroll(fresh(),staff,'CRS-SAFETY',by,{},now);const id=s.enrollments[0].id;
  assert.throws(()=>core.setDueDate(s,'chief','c',id,'2026-12-01',now,['EMP999']),/ลูกทีมตรง/);
  s=learnAll(s,id);for(let i=0;i<3;i++)s=core.submitExam(s,id,answerAll(s,id,false),now).state;
  assert.throws(()=>core.unlockAttempts(s,'chief',{name:'c',reportIds:[]},id,'x',now),/ลูกทีมตรง/);
  const {isChiefReport}=load(path.resolve('src/data/teamScope.ts'));
  const people=load(path.resolve('src/data/phase1Core.ts')).initialState().snapshots[0].employees;
  const waiting=lmsSeed(now).enrollments.filter(e=>['pending-chief','locked'].includes(e.status));
  assert.ok(waiting.length>=3);
  for(const e of waiting)assert.ok(isChiefReport(people.find(p=>p.id===e.employeeId)),e.employeeId);
});
test('exam alone cannot raise a skill: certify -> practical evaluation -> propose -> manager confirms',()=>{
  let s=core.enroll(fresh(),staff,'CRS-QC-MEASURE',{role:'staff',name:'s'},{},now);const id=s.enrollments[0].id;s=learnAll(s,id);s=core.submitExam(s,id,answerAll(s,id,true),now).state;
  const input={score:85,note:'ปฏิบัติครบตาม W/I',observedOn:'2026-10-14'};
  assert.throws(()=>core.recordPractical(s,'chief',chief,id,input,now),/หลังรับรองผลสอบ/);
  s=core.certifyResult(s,'chief',chief,id,true,'',now);
  const course=s.courses.find(c=>c.id==='CRS-QC-MEASURE');const stage=(st,level,adj)=>core.practicalStage(course,st.enrollments[0],level,adj);
  assert.equal(stage(s,1),'evaluate');assert.equal(stage(s,2),'done');
  assert.throws(()=>core.markProposed(s,'chief',chief,id,{adjustmentId:'a',level:2},now),/ประเมินหน้างาน/);
  assert.throws(()=>core.recordPractical(s,'manager',chief,id,input,now),/เฉพาะ/);
  assert.throws(()=>core.recordPractical(s,'chief',{name:'x',reportIds:[]},id,input,now),/ลูกทีมตรง/);
  assert.throws(()=>core.recordPractical(s,'chief',chief,id,{...input,score:101},now),/0–100/);
  assert.throws(()=>core.recordPractical(s,'chief',chief,id,{...input,observedOn:'2026-10-15'},now),/ไม่เกินวันนี้/);
  assert.throws(()=>core.recordPractical(s,'chief',chief,id,{...input,observedOn:'2026-10-13'},now),/ไม่ก่อน/);
  assert.throws(()=>core.recordPractical(s,'chief',chief,id,{...input,note:' '},now),/หลักฐาน/);
  const failed=core.recordPractical(s,'chief',chief,id,{...input,score:79},now);assert.equal(stage(failed,1),'failed');
  s=core.recordPractical(failed,'chief',chief,id,input,now);assert.equal(stage(s,1),'propose');
  s=core.markProposed(s,'chief',chief,id,{adjustmentId:'SK-1',level:2},now);
  assert.equal(stage(s,1,'pending'),'waiting-manager');assert.equal(stage(s,1,'rejected'),'rejected');assert.equal(stage(s,2,'approved'),'done');
  assert.equal(core.recordPractical(s,'chief',chief,id,input,now).enrollments[0].proposal,undefined);
});

test('manager dashboard counts mandatory compliance, follow-ups and skill gaps',()=>{
  const course={...lmsSeed(now).courses.find(c=>c.id==='CRS-SAFETY')};
  const qc={...lmsSeed(now).courses.find(c=>c.id==='CRS-QC-MEASURE')};
  const row=(id,courseId,extra)=>({id:courseId+id,courseId,employeeId:id,employeeName:id,department:'QC Section',enrolledAt:'2026-09-01T03:00:00Z',status:'in-progress',lessonDone:{},attempts:[],attemptsResetAt:0,events:[],...extra});
  const lms={courses:[course,qc],enrollments:[
    row('A','CRS-SAFETY',{status:'certified',certifiedAt:'2026-10-01T03:00:00Z',expiryDate:'2027-10-01'}),
    row('B','CRS-SAFETY',{status:'certified',certifiedAt:'2025-09-01T03:00:00Z',expiryDate:'2026-09-01'}),
    row('C','CRS-SAFETY',{dueDate:'2026-10-01'})]};
  const people=['A','B','C','D'].map(id=>({id,name:id,department:'QC Section',scores:{[core.skillKey(qc)]:id==='A'?3:0}}));
  const wis=[{code:qc.wiCode,name:'w',department:'QC Section',types:[{code:qc.skillType,label:'t'},{code:'Z',label:'z'}]}];
  const d=lmsAnalytics(lms,people,[],wis,{department:'ALL',category:'ALL'},now);
  assert.deepEqual(d.compliance,{required:4,done:1,rate:25});          // ใบที่หมดอายุไม่นับ
  assert.equal(d.followUp.overdue.length,1);assert.equal(d.followUp.expiry.length,1);
  assert.equal(d.gaps.find(g=>g.type===qc.skillType).below,3);assert.equal(d.gapsWithoutCourse,1);
});
test('demo history keeps existing rows, skips demo chief reports and keeps certificate numbers unique',()=>{
  const base=lmsSeed(now);const next=addDemoHistory(base,now);
  assert.deepEqual(next.enrollments.slice(0,base.enrollments.length),base.enrollments);
  assert.ok(next.enrollments.length>100);
  const added=next.enrollments.slice(base.enrollments.length);
  assert.ok(!added.some(e=>['EMP001','EMP004','EMP011'].includes(e.employeeId)));
  assert.equal(new Set(next.enrollments.map(e=>e.id)).size,next.enrollments.length);
  const numbers=next.enrollments.map(e=>e.certificateNo).filter(Boolean);
  assert.equal(new Set(numbers).size,numbers.length);
  assert.equal(addDemoHistory(next,now).enrollments.length,next.enrollments.length);
});

test('additional courses contain complete editor-compatible lessons, exams and valid skill targets', () => {
  const state = lmsSeed(now);
  const added = state.courses.slice(4);
  const { SKILL_WIS } = load(path.resolve('src/data/phase1Core.ts'));
  assert.equal(added.length, 8);
  assert.equal(added.filter(c => c.status === 'published').length, 6);
  assert.equal(added.filter(c => c.status === 'draft').length, 2);
  assert.equal(added.flatMap(c => c.lessons).length, 24);
  assert.equal(added.flatMap(c => c.questions).length, 48);
  for (const c of added) {
    assert.deepEqual(core.validateCourse(c, state.courses, true), [], c.code);
    assert.ok(c.description.length > 80 && c.instructor && c.updatedBy, c.code);
    assert.ok(c.createdAt < c.updatedAt && c.version === 1, c.code);
    assert.ok(c.lessons.every(l => l.objectives.length >= 2 && l.body.length > 200 && l.minSeconds >= 30), c.code);
    assert.ok(c.questions.every(q => q.explanation && q.points > 0), c.code);
    assert.ok(c.prerequisiteIds.every(id => state.courses.some(p => p.id === id)), c.code);
    if (c.wiCode) {
      const wi = SKILL_WIS.find(w => w.code === c.wiCode);
      assert.equal(wi.department, c.department);
      assert.ok(wi.types.some(t => t.code === c.skillType));
    }
  }
  const ids = added.flatMap(c => [c.id, ...c.lessons.map(l => l.id), ...c.questions.map(q => q.id)]);
  assert.equal(new Set(ids).size, ids.length);
});

test('course expansion preserves existing edits and enrollments, skips code conflicts and adds only once', () => {
  const seeded = lmsSeed(now);
  const original = { ...seeded.courses[0], title: 'ชื่อที่ผู้ใช้แก้ไว้', status: 'archived' };
  const conflict = { ...seeded.courses[4], id: 'USER-COURSE', code: ' lms-005 ', title: 'หลักสูตรที่ผู้ใช้สร้างเอง' };
  const legacy = { courses: [original, ...seeded.courses.slice(1, 4), conflict], enrollments: seeded.enrollments };
  const before = structuredClone(legacy);
  const expanded = addDemoCourses(legacy);
  assert.deepEqual(legacy, before);
  assert.deepEqual(expanded.courses.slice(0, legacy.courses.length), legacy.courses);
  assert.strictEqual(expanded.enrollments, legacy.enrollments);
  assert.equal(expanded.courses.length, 12);
  assert.ok(!expanded.courses.some(c => c.id === seeded.courses[4].id));
  assert.strictEqual(addDemoCourses(expanded), expanded);
  const missingPrerequisite = addDemoCourses({ courses: [], enrollments: [] });
  for (const c of missingPrerequisite.courses) {
    assert.ok(c.prerequisiteIds.every(id => missingPrerequisite.courses.some(p => p.id === id)));
  }
});

test('every added course can be published, edited, enrolled, completed and passed through normal actions', () => {
  const seeded = lmsSeed(now);
  for (const course of seeded.courses.slice(4)) {
    let state = { courses: seeded.courses, enrollments: [] };
    state = core.saveCourse(state, 'admin', 'ผู้ดูแล', { ...course, description: `${course.description}\nทบทวนเนื้อหาแล้ว` }, true, now);
    const learner = { id: 'LEARNER', name: 'ผู้เข้าอบรม', department: course.department === 'ALL' ? 'QC Section' : course.department };
    function certifyPrerequisites(courseId) {
      const current = state.courses.find(c => c.id === courseId);
      for (const prerequisiteId of current.prerequisiteIds) {
        certifyPrerequisites(prerequisiteId);
        if (!core.activeEnrollment(state, learner.id, prerequisiteId)) {
          state = core.enroll(state, learner, prerequisiteId, { role: 'admin', name: 'ผู้ดูแล' }, {}, now);
          state.enrollments.at(-1).status = 'certified';
        }
      }
    }
    certifyPrerequisites(course.id);
    state = core.enroll(state, learner, course.id, { role: 'staff', name: learner.name }, {}, now);
    const id = state.enrollments.at(-1).id;
    state = learnAll(state, id);
    const answers = Object.fromEntries(core.buildExam(course, state.enrollments.at(-1)).map(q => [q.id,
      q.type === 'short' ? q.accepted[0] : q.type === 'multiple' ? q.correct : q.correct[0]]));
    const result = core.submitExam(state, id, answers, now);
    assert.equal(result.attempt.score, 100, course.code);
    assert.equal(result.state.enrollments.at(-1).status, 'pending-chief', course.code);
  }
});

test('practical demo data covers each stage for the demo chief reports and is added once',()=>{
  const next=addDemoPractical(lmsSeed(now),now);
  const demo=next.enrollments.filter(e=>e.id.startsWith('ENR-DEMO-'));
  assert.equal(demo.length,6);
  const stage=e=>core.practicalStage(next.courses.find(c=>c.id===e.courseId),e,0);
  assert.deepEqual([...new Set(demo.map(stage))].sort(),['evaluate','failed','propose']);
  for(const c of next.courses.filter(c=>c.id.startsWith('CRS-OJT-')))assert.deepEqual(core.validateCourse(c,next.courses,true),[]);
  assert.equal(addDemoPractical(next,now).enrollments.length,next.enrollments.length);
});

test('article parser and bulk question import',()=>{
  const {parseArticle,parseQuestionText,articleImages,safeImageSrc}=load(path.resolve('src/data/lmsContent.ts'));
  const blocks=parseArticle('## หัว\nย่อหน้า\n- ก\n- ข\n1. หนึ่ง\n2. สอง\n> เตือน\n![รูป](/demo-lms/a.png)');
  assert.deepEqual(blocks.map(b=>b.type),['heading','paragraph','bullets','numbers','callout','image']);
  assert.deepEqual(articleImages('![x](idb:abc)'),['idb:abc']);
  assert.ok(safeImageSrc('/demo-lms/a.png'));assert.ok(!safeImageSrc('javascript:alert(1)'));assert.ok(!safeImageSrc('//evil.example/a.png'));
  const r=parseQuestionText('1. คำถามเดียว\na) ผิด\n*b) ถูกต้อง\nอธิบาย: เพราะ\n\nหลายข้อ\n*ก) หนึ่ง\n*ข) สอง\nค) สาม\nคะแนน: 2\n\nเติมคำ\nตอบ: 500 | ห้าร้อย\n\nจริงไหม\n- ถูก\n*- ผิด');
  assert.deepEqual(r.errors,[]);
  assert.deepEqual(r.questions.map(q=>q.type),['single','multiple','short','truefalse']);
  assert.deepEqual(r.questions[0].correct,[1]);assert.equal(r.questions[0].text,'คำถามเดียว');assert.equal(r.questions[1].points,2);
  assert.equal(parseQuestionText('ไม่มีเฉลย\na) 1\nb) 2').errors.length,1);
});
test('media demo courses are publishable, reference files that exist and survive media cleanup',()=>{
  const fs=require('node:fs');
  const {addDemoMediaCourses}=load(path.resolve('src/data/lmsDemoMedia.ts'));
  const {collectMediaRefs}=load(path.resolve('src/data/lmsMedia.ts'));
  const {parseVideoSource}=load(path.resolve('src/components/lms/videoSource.ts'));
  const next=addDemoMediaCourses(lmsSeed(now));
  const media=next.courses.filter(c=>c.id.startsWith('CRS-MEDIA-'));assert.equal(media.length,2);
  for(const c of media){
    assert.deepEqual(core.validateCourse(c,next.courses,true),[]);
    for(const ref of JSON.stringify(c).match(/\/demo-lms\/[\w.-]+/g))assert.ok(fs.existsSync(path.resolve('public'+ref)),ref);
    for(const l of c.lessons)if(l.type==='video')assert.equal(parseVideoSource(l.videoUrl).kind,'direct');
  }
  const refs=collectMediaRefs([{...media[0],questions:[],lessons:[{videoUrl:'idb:v',body:'![a](idb:img)',attachments:[{ref:'idb:pdf'}],checkpoints:[]}]}]);
  assert.deepEqual([...refs].sort(),['idb:img','idb:pdf','idb:v']);
  assert.equal(addDemoMediaCourses(next).courses.length,next.courses.length);
});

test('compliance: DSD guide examples (required headcount, contribution, late surcharge months)',()=>{
  const {complianceReport,monthsLate}=load(path.resolve('src/data/lmsCompliance.ts'));
  const {defaultSettings}=load(path.resolve('src/data/lmsSettings.ts'));
  const s=defaultSettings();
  // ตัวอย่างที่ 1 ในคู่มือ: 100,105,112,95,102,95,98,109,110,110,97,113 -> 1,246/12=103 -> x50% = 51
  s.law.monthlyHeadcount['2015']=[100,105,112,95,102,95,98,109,110,110,97,113];
  const people=Array.from({length:113},(_,i)=>({id:'E'+i,name:'n'+i,department:'QC'}));
  const r=complianceReport({year:2015,today:'2016-01-10',employees:people,lms:{courses:[],enrollments:[]},external:[],settings:s});
  assert.equal(r.average,103);assert.equal(r.required,51);assert.equal(r.monthsCounted,12);
  // ไม่ได้ฝึกเลย: 9,000 x 51 x 12 / 100 = 55,080
  assert.equal(r.base,9000);assert.equal(r.contribution,55080);
  // ตัวอย่างที่ 2: ถึง 100 คนตั้งแต่ มิ.ย. (7 เดือน) 743/7=106 -> 53
  s.law.monthlyHeadcount['2015']=[75,74,76,75,87,101,95,120,118,99,111,99].map((v,i)=>i<5?v:[101,95,120,118,99,111,99][i-5]);
  const r2=complianceReport({year:2015,today:'2016-01-10',employees:people,lms:{courses:[],enrollments:[]},external:[],settings:s});
  assert.equal(r2.monthsCounted,7);assert.equal(r2.required,53);
  // ขาด 28 คน 7 เดือน = 9,000 x 28 x 7 / 100 = 17,640
  const part=complianceReport({year:2015,today:'2016-01-10',employees:people,lms:{courses:[],enrollments:[]},external:Array.from({length:25},(_,i)=>({id:'X'+i,employeeId:'E'+i,kind:'skill-test',title:'t',date:'2015-05-01',hours:0,createdBy:''})),settings:s});
  assert.equal(part.trained,25);assert.equal(part.shortfall,28);assert.equal(part.contribution,17640);
  // เงินเพิ่มล่าช้า (ตัวอย่างในคู่มือ): 14 เม.ย. ไม่ถึง 15 วัน = 0 · 15 เม.ย. = 1 · 14 พ.ค. = 1 · 15 พ.ค. = 2
  assert.deepEqual(['2016-03-31','2016-04-14','2016-04-15','2016-05-14','2016-05-15'].map(d=>monthsLate('2016-03-31',d)),[0,0,1,1,2]);
});
test('compliance: counts each employee once, requires DSD approval, skips exempt employers',()=>{
  const {complianceReport,courseCountable}=load(path.resolve('src/data/lmsCompliance.ts'));
  const {defaultSettings}=load(path.resolve('src/data/lmsSettings.ts'));
  const s=defaultSettings();const people=Array.from({length:120},(_,i)=>({id:'E'+i,name:'n'+i,department:'QC'}));
  const course=(id,legal)=>({id,title:id,lessons:[{durationMin:90}],legal});
  const enr=(id,courseId)=>({id,courseId,employeeId:'E1',employeeName:'n1',status:'certified',certifiedAt:'2026-05-01T03:00:00Z'});
  const lms={courses:[course('A',{kind:'upskill',hours:0,dsdStatus:'approved',dsdNo:'1/2569'}),course('B',{kind:'reskill',hours:4,dsdStatus:'approved',dsdNo:'2/2569'}),course('C',{kind:'upskill',hours:2,dsdStatus:'none'}),course('D',{kind:'general',hours:2,dsdStatus:'approved',dsdNo:'x'})],enrollments:[enr('1','A'),enr('2','B'),enr('3','C'),enr('4','D')]};
  const r=complianceReport({year:2026,today:'2026-06-01',employees:people,lms,external:[],settings:s});
  assert.equal(r.trained,1);assert.equal(r.counted[0].hours,5.5);                 // 1.5 + 4 ชั่วโมง นับ 1 คน
  assert.equal(r.excluded.length,1);assert.match(r.excluded[0].reason,/ยังไม่ได้ยื่น/);
  assert.equal(r.required,60);assert.equal(r.shortfall,59);
  s.law.requireDsdApproval=false;assert.equal(complianceReport({year:2026,today:'2026-06-01',employees:people,lms,external:[],settings:s}).trained,1);assert.ok(courseCountable(lms.courses[2],s).ok);
  s.law.exempt=true;const ex=complianceReport({year:2026,today:'2026-06-01',employees:people,lms,external:[],settings:s});assert.equal(ex.required,0);assert.equal(ex.contribution,0);
  s.law.exempt=false;assert.equal(complianceReport({year:2026,today:'2026-06-01',employees:people.slice(0,99),lms,external:[],settings:s}).inScope,false);   // ต่ำกว่า 100 คน
});
test('exam timer: start is persisted, time limit marks late submissions, cooldown blocks retakes',()=>{
  const c={...lmsSeed(now).courses.find(x=>x.id==='CRS-SAFETY'),timeLimitMin:10};
  let s={courses:[c],enrollments:[]};
  s=core.enroll(s,staff,'CRS-SAFETY',{role:'staff',name:staff.name},{},now);const id=s.enrollments[0].id;s=learnAll(s,id);
  s=core.startExam(s,id,now);assert.equal(s.enrollments[0].examStartedAt,now.toISOString());
  assert.equal(core.startExam(s,id,new Date(now.getTime()+60000)).enrollments[0].examStartedAt,now.toISOString(),'เริ่มซ้ำไม่รีเซ็ตเวลา');
  const late=new Date(now.getTime()+12*60000);
  const r=core.submitExam(s,id,{},late);                                            // ไม่ตอบเลยและเกินเวลา = ส่งได้แต่เป็นหมดเวลา
  assert.equal(r.attempt.timedOut,true);assert.equal(r.attempt.score,0);assert.equal(r.attempt.durationSec,600);assert.equal(r.state.enrollments[0].examStartedAt,undefined);
  assert.throws(()=>core.submitExam(s,id,{},new Date(now.getTime()+5*60000)),/ตอบให้ครบ/,'ยังไม่หมดเวลาต้องตอบครบ');
  assert.throws(()=>core.startExam(r.state,id,new Date(late.getTime()+60000),{cooldownMin:30}),/ต้องรออีก/);
  assert.doesNotThrow(()=>core.startExam(r.state,id,new Date(late.getTime()+31*60000),{cooldownMin:30}));
});
