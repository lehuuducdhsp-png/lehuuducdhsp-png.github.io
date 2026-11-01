const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const sourcePath = path.join(__dirname, '..', 'index.html');
const tuitionPosterPath = path.join(__dirname, '..', 'tuition-poster.js');
const colorPickerPath = path.join(__dirname, '..', 'student-color-picker.js');
const serviceWorkerPath = path.join(__dirname, '..', 'sw.js');
const studentSourcePath = path.join(__dirname, '..', 'student', 'index.html');
const edgeFunctionPath = path.join(__dirname, '..', 'supabase', 'functions', 'student-portal', 'index.ts');
const studentSqlPath = path.join(__dirname, '..', 'supabase', 'student_portal.sql');
const studentFeaturesSqlPath = path.join(__dirname, '..', 'supabase', 'student_features.sql');
const html = fs.readFileSync(sourcePath, 'utf8')
  .replace(/<script src="https:\/\/cdn\.jsdelivr\.net[\s\S]*?<\/script>/g, '');
const colorPickerScript = fs.readFileSync(colorPickerPath, 'utf8');

async function createApp() {
  const messages = [];
  const dom = new JSDOM(html, {
    url: 'https://lehuuducdhsp-png.github.io/?test=1',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.alert = message => messages.push(String(message));
      window.confirm = () => true;
      window.open = () => null;
      window.scrollTo = () => {};
      window.structuredClone = global.structuredClone;
      window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
      window.fetch = async () => ({ ok: false, json: async () => ({}) });
      Object.defineProperty(window.navigator, 'serviceWorker', { value: undefined });
    }
  });
  dom.window.eval(colorPickerScript);
  await new Promise(resolve => setTimeout(resolve, 80));
  return { dom, window: dom.window, messages };
}

function seed(window, { payment = true } = {}) {
  window.eval(`db={
    students:[{id:'s1',name:'BẢO AN',full:'BẢO AN',grade:9,fee:150000,status:'active',subjects:'KHTN',mode:'1:1'}],
    schedules:[{id:'sch1',student:'s1',date:'2026-07-06',weekStart:'2026-07-06',day:2,time:'15:00–16:30',subject:'Hóa học 9',mode:'Trực tiếp'}],
    attendance:[{id:'att1',scheduleId:'sch1',student:'s1',date:'2026-07-06',time:'15:00',subject:'Hóa học 9',status:'present',charged:true,unitFee:150000}],
    scores:[],assignments:[],payments:{},documents:[],
    paymentTransactions:${payment ? `[{id:'p1',student:'s1',date:'2026-07-06',periodStart:'2026-07-06',periodEnd:'2026-07-12',sessions:1,amount:150000,accountingMode:'history',locked:true,lockedSessionIds:['att1'],note:''}]` : '[]'}
  }; selectedWeekStart='2026-07-06'; renderAll();`);
}

test('điểm danh hàng loạt không sửa được buổi đã khóa học phí', async () => {
  const { dom, window } = await createApp();
  seed(window);
  window.eval('openBulkAttendanceModal()');
  const checkbox = window.document.querySelector('.bulk-attendance-check');
  const status = window.document.querySelector('[data-schedule="sch1"]');
  assert.equal(checkbox.disabled, true);
  assert.equal(status.disabled, true);
  checkbox.checked = true;
  status.value = 'excused';
  window.eval('submitBulkAttendance({preventDefault(){}})');
  assert.equal(window.eval('db.attendance[0].status'), 'present');
  dom.window.close();
});

test('đơn giá buổi cũ không đổi khi sửa học phí hiện tại', async () => {
  const { dom, window } = await createApp();
  seed(window, { payment: false });
  assert.equal(window.eval('feeRows()[0].accrued'), 150000);
  window.eval('db.students[0].fee=200000');
  assert.equal(window.eval('feeRows()[0].accrued'), 150000);
  dom.window.close();
});

test('kiểm tra toàn bộ cấu trúc khoản thu và tài liệu khi nhập JSON', async () => {
  const { dom, window } = await createApp();
  const malformed = { students: [], schedules: [], attendance: [], scores: [], assignments: [], paymentTransactions: {}, documents: 'sai' };
  assert.equal(window.eval(`validClassroomData(${JSON.stringify(malformed)})`), false);
  dom.window.close();
});

test('lưu cục bộ đánh dấu bền trạng thái chưa đồng bộ', async () => {
  const { dom, window } = await createApp();
  seed(window, { payment: false });
  window.eval('save()');
  assert.equal(window.localStorage.getItem('ducCloudPending'), '1');
  assert.ok(window.localStorage.getItem('ducCloudPendingAt'));
  dom.window.close();
});

test('lịch tương lai của học sinh đã nghỉ không xuất hiện trên tổng quan', async () => {
  const { dom, window } = await createApp();
  seed(window, { payment: false });
  window.eval(`db.students[0].status='inactive'; db.attendance=[]; db.schedules[0].date=addDaysISO(vietnamNow().date,1); db.schedules[0].weekStart=mondayISO(db.schedules[0].date); renderDashboard()`);
  assert.equal(window.document.querySelector('#todaySchedule').textContent.includes('BẢO AN'), false);
  dom.window.close();
});

test('lịch học nhiều tuần có cột STT tự động', async () => {
  const { dom, window } = await createApp();
  seed(window, { payment: false });
  window.eval('renderSchedule()');
  const headers = [...window.document.querySelectorAll('#schedule thead th')].map(item => item.textContent.trim());
  const firstCell = window.document.querySelector('#scheduleTable tr td:nth-child(2)');
  assert.equal(headers[1], 'STT');
  assert.equal(firstCell.textContent.trim(), '1');
  dom.window.close();
});

test('bảng điểm có chú thích rõ mức đạt và chưa đạt', async () => {
  const { dom, window } = await createApp();
  window.eval('openScoreGuide()');
  const button = window.document.querySelector('[aria-label="Xem mức đánh giá bảng điểm"]');
  const modalText = window.document.querySelector('#modalBody').textContent;
  assert.ok(button);
  assert.match(modalText, /8,00 – 10,00/);
  assert.match(modalText, /5,00 – 6,49/);
  assert.match(modalText, /Dưới 5,00/);
  assert.match(modalText, /Chưa đạt/);
  assert.match(modalText, /điểm 0 vẫn được đưa vào phép tính/i);
  dom.window.close();
});

test('trang quản trị có khu vực quản lý tài khoản học sinh an toàn', () => {
  const source = fs.readFileSync(sourcePath, 'utf8');
  assert.match(source, /id="studentAccounts"/);
  assert.match(source, /Cấp lại mật khẩu/);
  assert.match(source, /hệ thống không lưu và không hiển thị lại mật khẩu cũ/);
  assert.doesNotMatch(source, /SUPABASE_SERVICE_ROLE_KEY\s*=/);
});

test('cổng học sinh không hiển thị học phí hoặc khóa quản trị', () => {
  const source = fs.readFileSync(studentSourcePath, 'utf8');
  assert.match(source, /Cổng thông tin dành riêng cho học sinh/);
  assert.match(source, /storageKey:'duc-student-auth'/);
  assert.doesNotMatch(source, /unitFee|paymentTransactions|Học phí|service_role/i);
});

test('cổng học sinh ghép đúng điểm danh cũ chưa có scheduleId', async () => {
  const studentHtml = fs.readFileSync(studentSourcePath, 'utf8')
    .replace(/<script src="https:\/\/cdn\.jsdelivr\.net[\s\S]*?<\/script>/g, '');
  const dom = new JSDOM(studentHtml, {
    url: 'https://lehuuducdhsp-png.github.io/student/?teacher-preview=1',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.scrollTo = () => {};
      window.open = () => null;
    }
  });
  dom.window.eval(`data={
    profile:{id:'s1',name:'BẢO AN',full:'BẢO AN',grade:9,subjects:'KHTN'},
    schedules:[{id:'sch-old',date:'2026-07-05',time:'18:30–20:00',subject:'Hóa học 9',mode:'Trực tiếp'}],
    attendance:[{id:'att-old',date:'2026-07-05',time:'18:30',subject:'Hóa học 9',status:'present'}],
    scores:[],assignments:[]
  }; account={username:'bao.an'}; renderAll();`);
  const rowText = dom.window.document.querySelector('#scheduleRows').textContent;
  assert.match(rowText, /Có mặt/);
  assert.doesNotMatch(rowText, /Chưa điểm danh|Chưa ghi/);
  dom.window.close();
});

test('Edge Function lọc dữ liệu theo đúng student_id và không trả tiền học phí', () => {
  const source = fs.readFileSync(edgeFunctionPath, 'utf8');
  assert.match(source, /item\?\.student === studentId/);
  assert.match(source, /user\.app_metadata\?\.role !== 'student'/);
  assert.match(source, /\['id', 'scheduleId', 'date', 'time', 'subject', 'status'/);
  assert.doesNotMatch(source, /fields\(item, \[[^\]]*unitFee/);
});

test('bảng tài khoản bật RLS và không cấp quyền trực tiếp cho trình duyệt', () => {
  const sql = fs.readFileSync(studentSqlPath, 'utf8');
  assert.match(sql, /student_accounts enable row level security/i);
  assert.match(sql, /revoke all on table public\.student_accounts from anon, authenticated/i);
  assert.match(sql, /grant select, insert, update, delete on table public\.student_accounts to service_role/i);
  assert.match(sql, /grant usage, select on sequence public\.student_account_audit_id_seq to service_role/i);
  assert.match(sql, /grant select on table public\.classroom_state to service_role/i);
  assert.doesNotMatch(sql, /password\s+(text|varchar)/i);
});

test('giáo viên xem như học sinh mà không cần hoặc thay đổi mật khẩu', () => {
  const teacher = fs.readFileSync(sourcePath, 'utf8');
  const student = fs.readFileSync(studentSourcePath, 'utf8');
  const edge = fs.readFileSync(edgeFunctionPath, 'utf8');
  assert.match(teacher, /Xem như học sinh/);
  assert.match(teacher, /action:'preview_student'/);
  assert.match(student, /TEACHER_PREVIEW/);
  assert.match(student, /duc-teacher-preview-data/);
  assert.match(edge, /action === 'preview_student'/);
  assert.match(edge, /teacher_preview_student/);
  assert.doesNotMatch(edge.match(/if \(action === 'preview_student'\)[\s\S]*?\n  }/)?.[0] || '', /updateUserById|password/);
});

function addSecondStudent(window) {
  window.eval(`
    db.students.push({id:'s2',name:'NGỌC TRÂM',full:'NGỌC TRÂM',grade:6,fee:150000,status:'active',subjects:'KHTN',mode:'1:1'});
    db.schedules.push({id:'sch2',student:'s2',date:'2026-07-07',weekStart:'2026-07-06',day:3,time:'17:30–19:00',subject:'Vật lý 6',mode:'Trực tiếp'});
    db.attendance.push({id:'att2',scheduleId:'sch2',student:'s2',date:'2026-07-07',time:'17:30',subject:'Vật lý 6',status:'present',charged:true,unitFee:150000});
    db.scores.push({id:'score1',student:'s1',type:'BTVN',subject:'Hóa học 9',date:'2026-07-06',score:8,weight:1},{id:'score2',student:'s2',type:'BTVN',subject:'Vật lý 6',date:'2026-07-07',score:9,weight:1});
    db.assignments.push({id:'as1',student:'s1',subject:'Hóa học 9',title:'Bài của An',note:'',due:'2026-07-10',status:'new'},{id:'as2',student:'s2',subject:'Vật lý 6',title:'Bài của Trâm',note:'',due:'2026-07-11',status:'new'});
    renderAll();
  `);
}

test('điểm danh có STT và thanh chọn học sinh thay cho danh sách nút dài', async () => {
  const { dom, window } = await createApp();
  seed(window, { payment: false });
  addSecondStudent(window);
  const headers = [...window.document.querySelectorAll('#attendance thead th')].map(item => item.textContent.trim());
  assert.equal(headers[1], 'STT');
  assert.equal(window.document.querySelector('#attendanceTable tr td:nth-child(2)').textContent.trim(), '1');
  assert.equal(window.document.querySelectorAll('#attendanceStudentFilterSelect option').length, 3);
  window.eval("setAttendanceFilter('s2')");
  assert.match(window.document.querySelector('#attendanceTable').textContent, /NGỌC TRÂM/);
  assert.doesNotMatch(window.document.querySelector('#attendanceTable').textContent, /BẢO AN/);
  dom.window.close();
});

test('bảng điểm và bài tập lọc được theo một học sinh', async () => {
  const { dom, window } = await createApp();
  seed(window, { payment: false });
  addSecondStudent(window);
  window.eval("setSectionStudentFilter('scores','s2')");
  assert.match(window.document.querySelector('#scoreTable').textContent, /NGỌC TRÂM/);
  assert.doesNotMatch(window.document.querySelector('#scoreTable').textContent, /BẢO AN/);
  assert.match(window.document.querySelector('#scoreSummary').textContent, /NGỌC TRÂM/);
  window.eval("setSectionStudentFilter('assignments','s2')");
  assert.match(window.document.querySelector('#assignmentGrid').textContent, /Bài của Trâm/);
  assert.doesNotMatch(window.document.querySelector('#assignmentGrid').textContent, /Bài của An/);
  dom.window.close();
});

test('công nợ lọc được theo học sinh nhưng tổng toàn lớp vẫn giữ nguyên', async () => {
  const { dom, window } = await createApp();
  seed(window, { payment: false });
  addSecondStudent(window);
  const totalBefore = window.document.querySelector('#feeTotal').textContent;
  window.eval("setSectionStudentFilter('tuition','s2')");
  assert.match(window.document.querySelector('#tuitionTable').textContent, /NGỌC TRÂM/);
  assert.doesNotMatch(window.document.querySelector('#tuitionTable').textContent, /BẢO AN/);
  assert.equal(window.document.querySelector('#feeTotal').textContent, totalBefore);
  dom.window.close();
});

test('đồng bộ nhiều trình duyệt có Realtime và cơ chế kiểm tra lại 20 giây', () => {
  const source = fs.readFileSync(sourcePath, 'utf8');
  assert.match(source, /postgres_changes/);
  assert.match(source, /startCloudRealtime\(\)/);
  assert.match(source, /loadCloudState\(\{force:true\}\)/);
  assert.match(source, /},20000\);/);
});

test('lịch học lọc theo học sinh và xóa hàng loạt đúng các dòng đang hiển thị', async () => {
  const { dom, window } = await createApp();
  seed(window, { payment: false });
  addSecondStudent(window);
  assert.equal(window.document.querySelectorAll('#scheduleStudentFilterSelect option').length, 3);
  window.eval("setScheduleStudentFilter('s2')");
  const tableText = window.document.querySelector('#scheduleTable').textContent;
  assert.match(tableText, /NGỌC TRÂM/);
  assert.doesNotMatch(tableText, /BẢO AN/);
  window.eval("toggleAllItems('schedules',true); deleteSelectedItems('schedules')");
  assert.equal(window.eval("db.schedules.some(item=>item.id==='sch2')"), false);
  assert.equal(window.eval("db.attendance.some(item=>item.id==='att2')"), false);
  assert.equal(window.eval("db.schedules.some(item=>item.id==='sch1')"), true);
  assert.equal(window.eval("db.attendance.some(item=>item.id==='att1')"), true);
  dom.window.close();
});

test('Cài đặt cho phép sửa thông tin, đổi ảnh giáo viên và đổi logo', async () => {
  const { dom, window } = await createApp();
  const form = window.document.querySelector('#brandingSettingsForm');
  assert.ok(form);
  assert.equal(form.elements.teacherName.readOnly, false);
  assert.equal(form.elements.slogan.readOnly, false);
  assert.ok(window.document.querySelector('#teacherAvatarFile'));
  assert.ok(window.document.querySelector('#brandLogoFile'));
  form.elements.brandName.value = 'LỚP HỌC MỚI';
  form.elements.teacherName.value = 'LÊ HỮU ĐỨC';
  form.elements.teacherTitle.value = 'Giáo viên KHTN';
  form.elements.fanpage.value = 'Trang lớp học';
  form.elements.slogan.value = 'Học chắc mỗi ngày';
  form.elements.privacyText.value = 'Dữ liệu được bảo vệ';
  await window.eval(`saveBrandingSettings({preventDefault(){},currentTarget:document.querySelector('#brandingSettingsForm')})`);
  assert.equal(window.eval('db.settings.brandName'), 'LỚP HỌC MỚI');
  assert.equal(window.document.querySelector('#sidebarBrandName').textContent, 'LỚP HỌC MỚI');
  assert.equal(window.document.querySelector('#sidebarBrandSlogan').textContent, 'Học chắc mỗi ngày');
  dom.window.close();
});

test('giao bài chọn được buổi học tiếp theo đúng môn và vẫn giữ lịch ngày', async () => {
  const { dom, window } = await createApp();
  seed(window, { payment: false });
  window.eval(`db.schedules.push(
    {id:'sch-toan',student:'s1',date:'2026-07-08',weekStart:'2026-07-06',day:4,time:'09:00–10:30',subject:'Toán số 9',mode:'Trực tiếp'},
    {id:'sch-next',student:'s1',date:'2026-07-13',weekStart:'2026-07-13',day:2,time:'15:00–16:30',subject:'Hóa học 9',mode:'Trực tiếp'}
  ); openAssignmentModal('s1','att1')`);
  const form = window.document.querySelector('#assignmentForm');
  assert.equal(form.elements.due.type, 'date');
  window.eval(`pickNextAssignmentLesson(document.querySelector('#assignmentForm'))`);
  assert.equal(form.elements.due.value, '2026-07-13');
  assert.equal(form.elements.dueScheduleId.value, 'sch-next');
  form.elements.title.value = 'Bài tập Hóa học';
  form.elements.note.value = 'Hoàn thành trước buổi sau';
  window.eval(`submitAssignment({preventDefault(){},target:document.querySelector('#assignmentForm')},'')`);
  assert.equal(window.eval('db.assignments[0].dueScheduleId'), 'sch-next');
  window.eval(`db.schedules.find(item=>item.id==='sch-next').date='2026-07-14'; save()`);
  assert.equal(window.eval('db.assignments[0].due'), '2026-07-14');
  dom.window.close();
});

test('Bài tập sắp xếp được theo ngày giao và hạn hoàn thành', async () => {
  const { dom, window } = await createApp();
  seed(window, { payment: false });
  window.eval(`db.assignments=[
    {id:'a1',student:'s1',assignedDate:'2026-07-10',subject:'Hóa học 9',due:'2026-07-20',dueScheduleId:'',title:'Giao mới',status:'new',note:''},
    {id:'a2',student:'s1',assignedDate:'2026-07-01',subject:'Hóa học 9',due:'2026-07-12',dueScheduleId:'',title:'Hạn gần',status:'new',note:''}
  ]; renderAssignments()`);
  assert.equal(window.document.querySelector('.assignment h3').textContent, 'Giao mới');
  window.document.querySelector('#assignmentSort').value = 'due-asc';
  window.eval('renderAssignments()');
  assert.equal(window.document.querySelector('.assignment h3').textContent, 'Hạn gần');
  dom.window.close();
});

test('hồ sơ, ảnh đại diện và bài nộp học sinh dùng kho riêng tư', () => {
  const student = fs.readFileSync(studentSourcePath, 'utf8');
  const edge = fs.readFileSync(edgeFunctionPath, 'utf8');
  const sql = fs.readFileSync(studentFeaturesSqlPath, 'utf8');
  assert.match(student, /id="studentProfileForm"/);
  assert.match(student, /uploadStudentAvatar/);
  assert.match(student, /save_assignment_submission/);
  assert.match(student, /Nộp bài cho thầy/);
  assert.match(edge, /createSignedUploadUrl/);
  assert.match(edge, /Bài tập không thuộc tài khoản này/);
  assert.match(edge, /studentId.*assignments/s);
  assert.match(sql, /create table if not exists public\.student_profiles/i);
  assert.match(sql, /create table if not exists public\.assignment_submissions/i);
  assert.match(sql, /values \('student-work', 'student-work', false/i);
  assert.match(sql, /student_work_teacher_select/);
  assert.doesNotMatch(sql, /student_work_student_select/);
});

test('bảng màu tự cấp màu khác nhau cho cả học sinh cũ và trên 32 học sinh', async () => {
  const { dom, window } = await createApp();
  window.eval(`db.students=Array.from({length:45},(_,i)=>({id:'s'+i,name:'Học sinh '+i,full:'Học sinh '+i,grade:9,fee:150000,status:'active',subjects:'KHTN'})); normalizeStudentColors()`);
  const colors = window.eval('db.students.map(s=>s.color)');
  assert.equal(new Set(colors).size, 45);
  assert.ok(colors.every(color => /^#[0-9A-F]{6}$/.test(color)));
  assert.equal(window.eval('normalizeStudentColors()'), false);
  dom.window.close();
});

test('bảng màu từ chối chọn màu đã có người dùng và lưu màu không đụng dữ liệu học phí', async () => {
  const { dom, window, messages } = await createApp();
  seed(window);
  window.eval(`db.students.push({id:'s2',name:'NGỌC TRÂM',full:'NGỌC TRÂM',grade:9,fee:180000,status:'active',subjects:'KHTN'}); normalizeStudentColors(); openStudentColorBoard('s1')`);
  const chosen = window.document.querySelector('#studentBoardChosen');
  const original = chosen.value;
  const usedBySecondStudent = window.eval('db.students[1].color');
  const before = window.eval('JSON.stringify({schedules:db.schedules,attendance:db.attendance,paymentTransactions:db.paymentTransactions})');
  window.eval(`chooseStudentBoardColor('${usedBySecondStudent}')`);
  assert.notEqual(chosen.value, original);
  assert.equal(chosen.value, usedBySecondStudent);
  assert.equal(window.document.querySelector('#studentBoardSave').disabled, true);
  assert.ok(messages.length === 0);
  assert.ok(window.document.querySelector('#advancedBoardPicker .picker-preset:disabled'));
  window.eval(`chooseStudentBoardColor('#112233'); saveStudentBoardColor()`);
  assert.equal(window.eval('db.students[0].color'), '#112233');
  assert.equal(window.eval('JSON.stringify({schedules:db.schedules,attendance:db.attendance,paymentTransactions:db.paymentTransactions})'), before);
  assert.match(window.document.querySelector('#timetableBody .lesson-chip').getAttribute('style'), /#112233/i);
  assert.match(window.document.querySelector('.mobile-lesson').getAttribute('style'), /#112233/i);
  assert.equal(window.eval('validClassroomData(db)'), true);
  dom.window.close();
});

test('hồ sơ học sinh mới có bảng chọn màu riêng và tự ngăn màu trùng', async () => {
  const { dom, window } = await createApp();
  seed(window, { payment: false });
  window.eval('normalizeStudentColors(); openStudentModal()');
  const form = window.document.querySelector('#modalBody form');
  assert.ok(form.elements.color.value);
  assert.equal(form.querySelectorAll('.picker-preset').length, 32);
  assert.ok(form.querySelector('.picker-preset:disabled'));
  assert.equal(window.eval('validClassroomData({...db,students:db.students.map(({color,...rest})=>rest)})'), true);
  dom.window.close();
});

test('bộ chọn nâng cao có ô sắc độ, thanh hue, HEX, eyedropper và gradient hai điểm màu', async () => {
  const { dom, window } = await createApp();
  seed(window, { payment: false });
  window.eval(`normalizeStudentColors(); openStudentColorBoard('s1')`);
  const doc = window.document;
  assert.ok(doc.querySelector('.picker-sv'));
  assert.ok(doc.querySelector('.picker-hue'));
  assert.ok(doc.querySelector('.picker-hex'));
  assert.equal(doc.querySelector('.picker-eyedropper').disabled, true);
  doc.querySelector('[data-mode="gradient"]').click();
  assert.equal(doc.querySelector('.picker-gradient-tools').hidden, false);
  doc.querySelector('[data-stop="secondary"]').click();
  const hex = doc.querySelector('.picker-hex');
  hex.value = '#FF00CC';
  hex.dispatchEvent(new window.Event('change', { bubbles: true }));
  const angle = doc.querySelector('.picker-angle');
  angle.value = '45';
  angle.dispatchEvent(new window.Event('input', { bubbles: true }));
  doc.querySelector('#studentBoardSave').click();
  assert.equal(window.eval('db.students[0].colorMode'), 'gradient');
  assert.equal(window.eval('db.students[0].color2'), '#FF00CC');
  assert.equal(window.eval('db.students[0].colorAngle'), 45);
  assert.match(doc.querySelector('#timetableBody .lesson-chip').getAttribute('style'), /linear-gradient\(45deg/i);
  assert.match(doc.querySelector('.mobile-lesson').getAttribute('style'), /linear-gradient\(45deg/i);
  assert.equal(window.eval('validClassroomData(db)'), true);
  dom.window.close();
});

test('thanh sắc màu và nhập HEX thay được màu chính nhưng không cho chọn trùng', async () => {
  const { dom, window } = await createApp();
  seed(window, { payment: false });
  window.eval(`db.students.push({id:'s2',name:'Học sinh 02',full:'Học sinh 02',grade:9,fee:150000,status:'active',subjects:'KHTN'}); normalizeStudentColors(); openStudentColorBoard('s1')`);
  const hue = window.document.querySelector('.picker-hue');
  hue.value = '180';
  hue.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.notEqual(window.document.querySelector('#studentBoardChosen').value, '#0F766E');
  const hex=window.document.querySelector('.picker-hex');
  const taken=window.eval('db.students[1].color');
  hex.value=taken;
  hex.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.equal(window.document.querySelector('#studentBoardSave').disabled, true);
  hex.value='#112233';
  hex.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.equal(window.document.querySelector('#studentBoardSave').disabled, false);
  dom.window.close();
});
