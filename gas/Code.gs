/**
 * ระบบเรียนรู้และประเมินผลออนไลน์ ประวัติศาสตร์สมัยกรุงรัตนโกสินทร์ ป.6
 * Backend: Google Apps Script + Google Sheets
 *
 * วิธีติดตั้งโดยย่อ (ดูรายละเอียดใน README.md)
 * 1. สร้าง Google Sheet ใหม่ > ส่วนขยาย > Apps Script > วางโค้ดไฟล์นี้
 * 2. เรียกฟังก์ชัน setup() หนึ่งครั้ง เพื่อสร้างชีตและค่าเริ่มต้น
 * 3. ทำให้ใช้งานได้ > การทำให้ใช้งานได้รายการใหม่ > เว็บแอป
 *    ดำเนินการในฐานะ: ฉัน  ผู้มีสิทธิ์เข้าถึง: ทุกคน
 * 4. นำ URL เว็บแอปไปใส่ใน assets/config.js
 *
 * ผู้พัฒนา: นายสรวิศ จันพุ่ม ศึกษานิเทศก์ สพป.นครศรีธรรมราช เขต 1
 */

/* ------------------------------------------------------------------ */
/* โครงสร้างชีต                                                        */
/* ------------------------------------------------------------------ */
var VERSION = '2026-11-29';

var SHEETS = {
  Settings: ['key', 'value', 'note'],
  Students: ['student_id', 'first_name', 'last_name', 'class', 'created_at', 'last_login'],
  Groups: ['key', 'class', 'plan', 'student_id', 'group_no', 'updated_at'],
  Submissions: ['key', 'timestamp', 'student_id', 'full_name', 'class', 'plan', 'activity', 'group_no',
    'answers_json', 'auto_json', 'auto_score', 'max_score', 'teacher_json', 'final_score', 'level', 'status', 'source'],
  Assessments: ['key', 'timestamp', 'student_id', 'full_name', 'class', 'plan', 'category', 'item', 'score', 'by']
};

var DEFAULT_SETTINGS = [
  ['TEACHER_PASSWORD', '1234', 'รหัสผ่านเข้าหน้าครู ควรเปลี่ยนทันที'],
  ['SCHOOL_NAME', 'โรงเรียน', 'ชื่อโรงเรียนที่แสดงบนหน้าเว็บ'],
  ['REQUIRE_ROSTER', 'FALSE', 'TRUE = เข้าเรียนได้เฉพาะรหัสที่มีในชีต Students, FALSE = รหัสที่ไม่มีในรายชื่อลงทะเบียนเองได้'],
  ['ALLOW_RESUBMIT', 'TRUE', 'TRUE = ส่งงานซ้ำได้ ระบบเก็บครั้งล่าสุด']
];

/* ------------------------------------------------------------------ */
/* เฉลยและเกณฑ์ (เก็บเฉพาะฝั่งเซิร์ฟเวอร์)                               */
/* ------------------------------------------------------------------ */
var TEST_KEYS = {
  p1: [1, 0, 2, 1, 0, 0, 2, 2, 1, 0],
  p2: [2, 1, 3, 0, 1, 2, 2, 2, 0, 1],
  p3: [1, 0, 2, 2, 1, 3, 0, 2, 1, 1]
};

var TIMELINE_KEY = {
  E1: [2325, 'P1', 'G'], E2: [2328, 'P1', 'G'], E3: [2347, 'P1', 'G'], E4: [2369, 'P1', 'E'],
  E5: [2398, 'P2', 'E'], E6: [2426, 'P2', 'S'], E7: [2435, 'P2', 'G'], E8: [2439, 'P2', 'E'],
  E9: [2448, 'P2', 'S'], E10: [2456, 'P3', 'S'], E11: [2464, 'P3', 'S'], E12: [2475, 'P3', 'G'],
  E13: [2484, 'P4', 'S'], E14: [2504, 'P4', 'E'], E15: [2517, 'P4', 'E'], E16: [2562, 'P4', 'G']
};

/** คำสำคัญของแต่ละช่วงเวลา [คำ, ด้าน] */
var PERIOD_KW = {
  P1: [['สถาปนา', 'G'], ['ย้ายราชธานี', 'G'], ['เก้าทัพ', 'G'], ['ตราสามดวง', 'G'], ['ชำระกฎหมาย', 'G'], ['สมบูรณาญาสิทธิราช', 'G'],
    ['เบอร์นีย์', 'E'], ['สำเภา', 'E'], ['ค้าขายกับจีน', 'E'], ['การค้ากับจีน', 'E'], ['เกษตรกรรม', 'E'],
    ['วรรณกรรม', 'S'], ['วัดพระแก้ว', 'S'], ['พระศรีรัตน', 'S'], ['วัดโพธิ์', 'S'], ['พระเชตุพน', 'S'], ['จารึก', 'S'], ['พระพุทธศาสนา', 'S'], ['ฟื้นฟู', 'S']],
  P2: [['กระทรวง', 'G'], ['เทศาภิบาล', 'G'], ['ปฏิรูปการปกครอง', 'G'], ['เอกราช', 'G'], ['อาณานิคม', 'G'],
    ['เบาว์ริง', 'E'], ['เบาริ่ง', 'E'], ['รถไฟ', 'E'], ['ค้าเสรี', 'E'], ['ส่งออกข้าว', 'E'],
    ['ไปรษณีย์', 'S'], ['โรงเรียน', 'S'], ['ศิริราช', 'S'], ['โรงพยาบาล', 'S'], ['เลิกทาส', 'S'], ['ทาส', 'S']],
  P3: [['ดุสิตธานี', 'G'], ['ไตรรงค์', 'G'], ['ธงชาติ', 'G'], ['2475', 'G'], ['เปลี่ยนแปลงการปกครอง', 'G'], ['รัฐธรรมนูญ', 'G'],
    ['ออมสิน', 'E'], ['เศรษฐกิจตกต่ำ', 'E'], ['ตัดทอนรายจ่าย', 'E'],
    ['นามสกุล', 'S'], ['ลูกเสือ', 'S'], ['จุฬา', 'S'], ['ประถมศึกษา', 'S'], ['การศึกษาภาคบังคับ', 'S']],
  P4: [['เลือกตั้ง', 'G'], ['ประชาธิปไตย', 'G'], ['บรมราชาภิเษก', 'G'], ['รัชกาลที่10', 'G'], ['ผู้แทน', 'G'],
    ['แผนพัฒนา', 'E'], ['พอเพียง', 'E'], ['พระราชดำริ', 'E'],
    ['ปีใหม่', 'S'], ['1มกราคม', 'S'], ['ประกันสุขภาพ', 'S'], ['ดิจิทัล', 'S'], ['การศึกษาขยาย', 'S']]
};

var PERSON_KEY = {
  R4: { field: 'F1', kw: ['สุริยุปราคา', 'ดาราศาสตร์', 'หว้ากอ', 'วิทยาศาสตร์', 'เบาว์ริง', 'โรงพิมพ์', 'ภาษาต่างประเทศ', 'ภาษาอังกฤษ', 'คำนวณ'] },
  R5: { field: 'F2', kw: ['เลิกทาส', 'ทาส', 'กระทรวง', 'ปฏิรูป', 'รถไฟ', 'ไปรษณีย์', 'โรงเรียน', 'เอกราช', 'ศิริราช', 'เทศาภิบาล'] },
  R9: { field: 'F3', kw: ['พอเพียง', 'ทฤษฎีใหม่', 'ฝนหลวง', 'แกล้งดิน', 'กังหันน้ำ', 'ชัยพัฒนา', 'พระราชดำริ', 'หญ้าแฝก', 'เกษตร', 'แหล่งน้ำ', 'น้ำเสีย'] },
  DAM: { field: 'F4', kw: ['มหาดไทย', 'เทศาภิบาล', 'ประวัติศาสตร์', 'การศึกษา', 'หนังสือ', 'นิพนธ์', 'ไทยรบพม่า', 'ยูเนสโก', 'เสนาบดี'] },
  SUN: { field: 'F5', kw: ['พระอภัยมณี', 'นิราศ', 'ภูเขาทอง', 'สวัสดิรักษา', 'กลอน', 'กวี', 'วรรณกรรม', 'ยูเนสโก', 'ประพันธ์'] },
  SOM: { field: 'F6', kw: ['พอสว', 'แพทย์อาสา', 'แพทย์', 'ผู้ป่วย', 'เจ็บป่วย', 'ตชด', 'ตำรวจตระเวนชายแดน', 'ดอยตุง', 'สาธารณสุข', 'ยูเนสโก', 'รักษา'] }
};

var WISDOM_KW = {
  W1: ['นวด', 'ฤๅษีดัดตน', 'ฤาษีดัดตน', 'ลูกประคบ', 'สมุนไพร', 'ตำรายา', 'วัดโพธิ์', 'พระเชตุพน', 'จารึก', 'ยาไทย', 'แพทย์แผนไทย'],
  W2: ['ข้าวแช่', 'ชาววัง', 'แกะสลัก', 'กาพย์เห่', 'ต้มยำ', 'แกง', 'อาหาร', 'ขนม', 'มัสมั่น', 'น้ำพริก'],
  W3: ['วัดพระแก้ว', 'พระศรีรัตน', 'พระบรมมหาราชวัง', 'เบญจมบพิตร', 'หินอ่อน', 'เรือนไทย', 'ใต้ถุน', 'หลังคา', 'จักรีมหาปราสาท', 'วัด'],
  W4: ['เบญจรงค์', 'ลายน้ำทอง', 'ช่างสิบหมู่', 'ผ้าไหม', 'ศิลปาชีพ', 'จักสาน', 'หัตถกรรม', 'เครื่องถ้วย'],
  W5: ['รามเกียรติ์', 'โขน', 'อิเหนา', 'สุนทรภู่', 'พระอภัยมณี', 'บทละคร', 'ละคร', 'รำ', 'นาฏศิลป์', 'วรรณคดี'],
  W6: ['ชุดไทย', 'พระราชนิยม', 'เสื้อพระราชทาน', 'ผ้าไทย', 'ราชปะแตน', 'ผ้าซิ่น', 'โจงกระเบน', 'ผ้าทอ', 'แต่งกาย']
};

/** เกณฑ์รวมของแต่ละกิจกรรม: คะแนนเต็ม เกณฑ์ผ่าน และช่วงระดับคุณภาพ */
var RUBRIC = {
  'p1.test': { max: 10, pass: 7, bands: [[9, 'ดีมาก'], [7, 'ดี'], [5, 'พอใช้'], [0, 'ปรับปรุง']] },
  'p2.test': { max: 10, pass: 7, bands: [[9, 'ดีมาก'], [7, 'ดี'], [5, 'พอใช้'], [0, 'ปรับปรุง']] },
  'p3.test': { max: 10, pass: 7, bands: [[9, 'ดีมาก'], [7, 'ดี'], [5, 'พอใช้'], [0, 'ปรับปรุง']] },
  'p1.ws11': { max: 16, pass: 12, bands: [[14, 'ดีมาก'], [12, 'ดี'], [8, 'พอใช้'], [0, 'ปรับปรุง']] },
  'p1.ws12': { max: 12, pass: 9, bands: [[11, 'ดีมาก'], [9, 'ดี'], [6, 'พอใช้'], [0, 'ปรับปรุง']] },
  'p2.ws21': { max: 20, pass: 15, bands: [[18, 'ดีมาก'], [15, 'ดี'], [10, 'พอใช้'], [0, 'ปรับปรุง']] },
  'p2.ws22': { max: 12, pass: 8, bands: [[11, 'ดีมาก'], [8, 'ดี'], [6, 'พอใช้'], [0, 'ปรับปรุง']] },
  'p2.ws23': { max: 0, pass: 0, bands: [[0, 'บันทึกแล้ว']] },
  'p3.ws31': { max: 20, pass: 15, bands: [[18, 'ดีมาก'], [15, 'ดี'], [10, 'พอใช้'], [0, 'ปรับปรุง']] },
  'p3.ws32': { max: 12, pass: 9, bands: [[11, 'ดีมาก'], [9, 'ดี'], [6, 'พอใช้'], [0, 'ปรับปรุง']] }
};

var GROUP_ACTIVITIES = { 'p1.ws11': true, 'p2.ws21': true, 'p3.ws31': true };

/* ------------------------------------------------------------------ */
/* จุดเข้าเว็บแอป                                                       */
/* ------------------------------------------------------------------ */
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action) return out_(route_(p), p.callback);
  return out_({ ok: true, version: VERSION, msg: 'API ระบบเรียนรู้สมัยรัตนโกสินทร์ ป.6 พร้อมใช้งาน', time: new Date() }, p.callback);
}

function doPost(e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return out_({ ok: false, msg: 'รูปแบบข้อมูลไม่ถูกต้อง' }); }
  return out_(route_(body));
}

function route_(b) {
  try {
    ensureSheets_();
    switch (b.action) {
      case 'ping': return { ok: true, version: VERSION, time: new Date() };
      case 'config': return apiConfig_();
      case 'lookup': return apiLookup_(b);
      case 'login': return apiLogin_(b);
      case 'setGroup': return apiSetGroup_(b);
      case 'submit': return apiSubmit_(b);
      case 'mySummary': return apiMySummary_(b);
      case 'teacherLogin': return apiTeacherLogin_(b);
      case 'dashboard': return withTeacher_(b, apiDashboard_);
      case 'override': return withTeacher_(b, apiOverride_);
      case 'assess': return withTeacher_(b, apiAssess_);
      case 'importStudents': return withTeacher_(b, apiImportStudents_);
      case 'importOffline': return withTeacher_(b, apiImportOffline_);
      default: return { ok: false, msg: 'ไม่รู้จักคำสั่ง ' + b.action };
    }
  } catch (err) {
    return { ok: false, msg: String(err && err.message || err) };
  }
}

function out_(obj, callback) {
  var json = JSON.stringify(obj);
  if (callback) {
    return ContentService.createTextOutput(callback + '(' + json + ')').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

/* ------------------------------------------------------------------ */
/* ชีตและยูทิลิตี                                                       */
/* ------------------------------------------------------------------ */
function ss_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

/** เรียกครั้งแรกจากหน้าแก้ไขสคริปต์ เพื่อสร้างชีตทั้งหมด */
function setup() {
  ensureSheets_();
  return 'สร้างชีตเรียบร้อย';
}

function ensureSheets_() {
  var cache = CacheService.getScriptCache();
  if (cache.get('sheets_ok')) return;
  var ss = ss_();
  Object.keys(SHEETS).forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      sh.getRange(1, 1, 1, SHEETS[name].length).setValues([SHEETS[name]])
        .setFontWeight('bold').setBackground('#dbeafe');
      sh.setFrozenRows(1);
      if (name === 'Students') sh.getRange('A:A').setNumberFormat('@');
      if (name === 'Settings') sh.getRange(2, 1, DEFAULT_SETTINGS.length, 3).setValues(DEFAULT_SETTINGS);
    }
  });
  cache.put('sheets_ok', '1', 600);
}

function sheet_(name) { return ss_().getSheetByName(name); }

function rows_(name) {
  var sh = sheet_(name);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var head = SHEETS[name];
  return sh.getRange(2, 1, last - 1, head.length).getValues().map(function (r) {
    var o = {};
    head.forEach(function (h, i) { o[h] = r[i]; });
    return o;
  });
}

/** เพิ่มหรือแก้ไขแถวตามคีย์ในคอลัมน์แรก */
function upsert_(name, key, obj) {
  var sh = sheet_(name);
  var head = SHEETS[name];
  var row = head.map(function (h) { return obj[h] === undefined ? '' : obj[h]; });
  row[0] = key;
  var last = sh.getLastRow();
  if (last >= 2) {
    var keys = sh.getRange(2, 1, last - 1, 1).getValues();
    for (var i = 0; i < keys.length; i++) {
      if (String(keys[i][0]) === key) {
        sh.getRange(i + 2, 1, 1, head.length).setValues([row]);
        return i + 2;
      }
    }
  }
  sh.appendRow(row);
  return sh.getLastRow();
}

function settings_() {
  var s = {};
  rows_('Settings').forEach(function (r) { s[String(r.key)] = String(r.value); });
  return s;
}

function lock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function norm_(s) { return String(s == null ? '' : s).replace(/[\s\.]/g, '').toLowerCase(); }
function filled_(s, n) { return String(s == null ? '' : s).replace(/\s/g, '').length >= (n || 1); }
function findKw_(text, list) {
  var t = norm_(text);
  for (var i = 0; i < list.length; i++) {
    var k = Array.isArray(list[i]) ? list[i][0] : list[i];
    if (t.indexOf(norm_(k)) >= 0) return list[i];
  }
  return null;
}
function reasonWord_(s) { return /เพราะ|ทำให้|จึง|ส่งผล|ช่วยให้/.test(String(s || '')); }
function band4_(n, a, b, c) { return n >= a ? 4 : n >= b ? 3 : n >= c ? 2 : 1; }

function cleanStudent_(s) {
  s = s || {};
  return {
    student_id: String(s.student_id || '').trim(),
    first_name: String(s.first_name || '').trim(),
    last_name: String(s.last_name || '').trim(),
    class: String(s['class'] || '').trim()
  };
}
function fullName_(s) { return (s.first_name + ' ' + s.last_name).trim(); }

/* ------------------------------------------------------------------ */
/* API นักเรียน                                                        */
/* ------------------------------------------------------------------ */
function apiConfig_() {
  var s = settings_();
  return { ok: true, version: VERSION, school: s.SCHOOL_NAME || '', requireRoster: s.REQUIRE_ROSTER === 'TRUE' };
}

/** ค้นหารายชื่อจากรหัสนักเรียน เพื่อแสดงชื่อให้นักเรียนยืนยันก่อนเข้าเรียน */
function apiLookup_(b) {
  var id = String(b.student_id || '').trim();
  if (!id) return { ok: false, msg: 'กรุณากรอกรหัสนักเรียน' };
  var s = settings_();
  var found = findStudentRow_(id);
  if (found && (found.first_name || found.last_name)) {
    return { ok: true, found: true, student: { student_id: String(found.student_id), first_name: String(found.first_name), last_name: String(found.last_name), 'class': String(found['class']) } };
  }
  return { ok: true, found: false, allowRegister: s.REQUIRE_ROSTER !== 'TRUE' };
}

function apiLogin_(b) {
  var st = cleanStudent_(b.student);
  if (!st.student_id) return { ok: false, msg: 'กรุณากรอกรหัสนักเรียน' };
  var s = settings_();
  return lock_(function () {
    var found = findStudentRow_(st.student_id);
    if (found && (found.first_name || found.last_name)) {
      // มีรายชื่อแล้ว ใช้ข้อมูลจากชีต Students เป็นหลัก
      st.student_id = String(found.student_id);
      st.first_name = String(found.first_name || st.first_name);
      st.last_name = String(found.last_name || st.last_name);
      st['class'] = String(found['class'] || st['class']);
    } else {
      if (s.REQUIRE_ROSTER === 'TRUE') return { ok: false, msg: 'ไม่พบรหัสนักเรียนนี้ในรายชื่อ กรุณาติดต่อครู' };
      if (!st.first_name || !st.last_name || !st['class']) {
        return { ok: false, needRegister: true, msg: 'ไม่พบรหัสนักเรียนนี้ในรายชื่อ กรุณากรอกชื่อ สกุล และชั้น' };
      }
    }
    var now = new Date();
    upsert_('Students', st.student_id, {
      first_name: st.first_name, last_name: st.last_name, 'class': st['class'],
      created_at: found ? found.created_at : now, last_login: now
    });
    return { ok: true, student: st, summary: summaryFor_(st) };
  });
}

function apiSetGroup_(b) {
  var st = cleanStudent_(b.student);
  var plan = String(b.plan || '');
  var g = parseInt(b.group_no, 10);
  if (!st.student_id || !plan || !(g > 0)) return { ok: false, msg: 'ข้อมูลกลุ่มไม่ครบ' };
  return lock_(function () {
    upsert_('Groups', plan + '|' + st.student_id, {
      'class': st['class'], plan: plan, student_id: st.student_id, group_no: g, updated_at: new Date()
    });
    return { ok: true, summary: summaryFor_(st) };
  });
}

function apiSubmit_(b) {
  var st = cleanStudent_(b.student);
  if (!st.student_id) return { ok: false, msg: 'กรุณาลงชื่อเข้าใช้ก่อนส่งงาน' };
  var res = lock_(function () { return saveSubmission_(st, b.plan, b.activity, b.answers, b.group_no, b.source || 'online', b.ts); });
  if (!res.ok) return res;
  res.summary = summaryFor_(st);
  return res;
}

function saveSubmission_(st, plan, activity, answers, groupNo, source, ts) {
  var id = plan + '.' + activity;
  var rub = RUBRIC[id];
  if (!rub) return { ok: false, msg: 'ไม่พบกิจกรรม ' + id };
  var isGroup = !!GROUP_ACTIVITIES[id];
  var g = parseInt(groupNo, 10) || '';
  if (isGroup && !g) return { ok: false, msg: 'กรุณาระบุกลุ่มก่อนส่งงานกลุ่ม' };
  var key = isGroup ? [plan, activity, st['class'], 'G' + g].join('|') : [plan, activity, st.student_id].join('|');

  var settings = settings_();
  var existing = findSubmission_(key);
  if (existing && settings.ALLOW_RESUBMIT !== 'TRUE') return { ok: false, msg: 'ส่งงานนี้แล้ว ระบบไม่อนุญาตให้ส่งซ้ำ' };

  var auto = scoreActivity_(id, answers || {});
  // คะแนนที่ครูปรับไว้เดิมยังคงอยู่ เว้นแต่เกณฑ์ที่คำนวณอัตโนมัติได้ใหม่
  var teacher = existing ? safeJson_(existing.teacher_json, {}) : {};
  auto.criteria.forEach(function (c) { if (c.auto !== null && teacher[c.id] !== undefined && !c.manualOnly) delete teacher[c.id]; });
  var calc = finalize_(id, auto, teacher);

  var row = {
    timestamp: ts ? new Date(ts) : new Date(),
    student_id: isGroup ? '' : st.student_id,
    full_name: isGroup ? ('ส่งโดย ' + fullName_(st) + ' (' + st.student_id + ')') : fullName_(st),
    'class': st['class'], plan: plan, activity: activity, group_no: g,
    answers_json: JSON.stringify(answers || {}), auto_json: JSON.stringify(auto),
    auto_score: calc.autoScore, max_score: rub.max, teacher_json: JSON.stringify(teacher),
    final_score: calc.final, level: calc.level, status: calc.status, source: source
  };
  upsert_('Submissions', key, row);
  if (isGroup) {
    upsert_('Groups', plan + '|' + st.student_id, { 'class': st['class'], plan: plan, student_id: st.student_id, group_no: g, updated_at: new Date() });
  }
  return { ok: true, key: key, result: { auto: auto, final: calc.final, max: rub.max, level: calc.level, status: calc.status, pass: calc.pass } };
}

function findSubmission_(key) {
  var list = rows_('Submissions');
  for (var i = 0; i < list.length; i++) if (String(list[i].key) === key) return list[i];
  return null;
}

function safeJson_(s, d) { try { return s ? JSON.parse(s) : d; } catch (e) { return d; } }

/** รวมคะแนนอัตโนมัติกับคะแนนที่ครูปรับ แล้วหาระดับคุณภาพ */
function finalize_(id, auto, teacher) {
  var rub = RUBRIC[id];
  var autoScore = 0, final = 0, pending = false;
  auto.criteria.forEach(function (c) {
    if (c.auto !== null) autoScore += c.auto;
    var v = teacher[c.id] !== undefined ? Number(teacher[c.id]) : c.auto;
    if (v === null || v === undefined || isNaN(v)) pending = true; else final += v;
  });
  var level = '';
  for (var i = 0; i < rub.bands.length; i++) { if (final >= rub.bands[i][0]) { level = rub.bands[i][1]; break; } }
  return {
    autoScore: autoScore, final: final,
    level: pending ? 'รอครูประเมิน' : level,
    status: pending ? 'pending' : 'complete',
    pass: pending ? null : (rub.max === 0 ? true : final >= rub.pass)
  };
}

/* ------------------------------------------------------------------ */
/* การให้คะแนนอัตโนมัติ                                                 */
/* ------------------------------------------------------------------ */
function scoreActivity_(id, a) {
  switch (id) {
    case 'p1.test': case 'p2.test': case 'p3.test': return scoreTest_(id.split('.')[0], a);
    case 'p1.ws11': return scoreTimeline_(a);
    case 'p1.ws12': return scorePeriodSummary_(a);
    case 'p2.ws21': return scoreDossier_(a);
    case 'p2.ws22': return scoreGallery_(a);
    case 'p2.ws23': return scoreHero_(a);
    case 'p3.ws31': return scoreExhibit_(a);
    case 'p3.ws32': return scoreConserve_(a);
  }
  return { criteria: [] };
}

function scoreTest_(plan, a) {
  var key = TEST_KEYS[plan];
  var ans = a.answers || [];
  var correct = 0, items = [];
  for (var i = 0; i < key.length; i++) {
    var ok = Number(ans[i]) === key[i] && ans[i] !== null && ans[i] !== '' && ans[i] !== undefined;
    if (ok) correct++;
    items.push(ok);
  }
  return { criteria: [{ id: 'score', label: 'คะแนนแบบทดสอบ', max: 10, auto: correct }], items: items };
}

function scoreTimeline_(a) {
  var ev = a.events || {};
  var c1 = 0, c2 = 0, detail = {};
  Object.keys(TIMELINE_KEY).forEach(function (id) {
    var k = TIMELINE_KEY[id], v = ev[id] || {};
    var yearOk = parseInt(v.year, 10) === k[0];
    var perOk = v.period === k[1];
    var domOk = v.domain === k[2];
    if (yearOk && perOk) c1++;
    if (domOk) c2++;
    detail[id] = { year: yearOk, period: perOk, domain: domOk };
  });
  var s = a.summaries || {}, f = 0, m = 0;
  ['P1', 'P2', 'P3', 'P4'].forEach(function (p) {
    if (filled_(s[p], 10)) { f++; if (findKw_(s[p], PERIOD_KW[p])) m++; }
  });
  var c3 = (f === 4 && m === 4) ? 4 : (f === 4 && m >= 2) ? 3 : f >= 2 ? 2 : 1;
  return {
    criteria: [
      { id: 'c1', label: 'ความถูกต้องของลำดับและปี พ.ศ.', max: 4, auto: band4_(c1, 15, 12, 8), note: 'ถูก ' + c1 + ' จาก 16 เหตุการณ์' },
      { id: 'c2', label: 'การจำแนกด้าน', max: 4, auto: band4_(c2, 15, 12, 8), note: 'ถูก ' + c2 + ' จาก 16 เหตุการณ์' },
      { id: 'c3', label: 'ข้อสรุปพัฒนาการแต่ละช่วง', max: 4, auto: c3, note: 'ประเมินเบื้องต้น ครูปรับได้' },
      { id: 'c4', label: 'ความชัดเจนและการนำเสนอ', max: 4, auto: null, manualOnly: true, note: 'ครูประเมินจากการนำเสนอ' }
    ],
    detail: detail
  };
}

function scorePeriodSummary_(a) {
  var rows = a.rows || {}, f = 0, correct = 0, matched = 0;
  ['P1', 'P2', 'P3', 'P4'].forEach(function (p) {
    var r = rows[p] || {};
    if (!filled_(r.text, 5)) return;
    f++;
    var kw = findKw_(r.text, PERIOD_KW[p]);
    if (kw) { matched++; if (r.domain === kw[1]) correct++; }
  });
  var errors = f - correct;
  var c2 = f === 0 ? 1 : errors === 0 ? 4 : errors === 1 ? 3 : errors === 2 ? 2 : 1;
  var refl = String(a.reflect || '');
  var allKw = [].concat(PERIOD_KW.P1, PERIOD_KW.P2, PERIOD_KW.P3, PERIOD_KW.P4);
  var hasKw = !!findKw_(refl, allKw);
  var len = refl.replace(/\s/g, '').length;
  var c3 = (len >= 40 && reasonWord_(refl) && hasKw) ? 4 : (len >= 25 && reasonWord_(refl)) ? 3 : len >= 10 ? 2 : 1;
  return {
    criteria: [
      { id: 'c1', label: 'ความครบถ้วนของพัฒนาการ', max: 4, auto: band4_(f, 4, 3, 2), note: 'อธิบาย ' + f + ' จาก 4 ช่วง' },
      { id: 'c2', label: 'ความถูกต้องของข้อมูลและการระบุด้าน', max: 4, auto: c2, note: 'ถูกต้อง ' + correct + ' ช่วง' },
      { id: 'c3', label: 'การเชื่อมโยงคุณค่าสู่ปัจจุบัน', max: 4, auto: c3, note: 'ประเมินเบื้องต้น ครูปรับได้' }
    ],
    aPrelim: { b1: hasKw, b2: len >= 25 && reasonWord_(refl), b3: filled_(a.action, 10) }
  };
}

function scoreDossier_(a) {
  var pk = PERSON_KEY[a.person];
  var works = (a.works || []).filter(function (w) { return filled_(w, 3); });
  var refs = (a.refs || []).filter(function (w) { return filled_(w, 3); });
  var heads = [filled_(a.nameTime, 3), filled_(a.field, 1), works.length > 0, filled_(a.benefit, 5), filled_(a.model, 5), refs.length > 0]
    .filter(Boolean).length;
  var m = 0;
  if (pk) works.forEach(function (w) { if (findKw_(w, pk.kw)) m++; });
  var timeOk = /รัชกาล|พ\.ศ|พศ|สมัย/.test(String(a.nameTime || ''));
  var c2 = (m >= 3 && timeOk) ? 4 : m >= 3 ? 3 : m === 2 ? 2 : 1;
  if (pk && a.field && a.field !== pk.field && c2 > 1) c2--;
  var bl = String(a.benefit || '').replace(/\s/g, '').length;
  var c3 = bl >= 40 ? 4 : bl >= 20 ? 3 : bl >= 8 ? 2 : 1;
  var trusted = refs.some(function (r) { return /go\.th|ac\.th|or\.th|dltv|พิพิธภัณฑ์|หนังสือเรียน|กรม|มหาวิทยาลัย|สำนัก/.test(r); });
  var c4 = (refs.length >= 2 && trusted) ? 4 : refs.length >= 2 ? 3 : refs.length === 1 ? 2 : 1;
  return {
    criteria: [
      { id: 'c1', label: 'ความครบถ้วนของหัวข้อ', max: 4, auto: heads >= 6 ? 4 : heads === 5 ? 3 : heads >= 3 ? 2 : 1, note: 'ครบ ' + heads + ' จาก 6 หัวข้อ' },
      { id: 'c2', label: 'ความถูกต้องของผลงาน', max: 4, auto: c2, note: 'ผลงานถูกต้อง ' + m + ' ประการ' },
      { id: 'c3', label: 'การเชื่อมโยงประโยชน์ต่อปัจจุบัน', max: 4, auto: c3, note: 'ประเมินเบื้องต้น ครูปรับได้' },
      { id: 'c4', label: 'การสืบค้นและอ้างอิงแหล่งข้อมูล', max: 4, auto: c4, note: 'อ้างอิง ' + refs.length + ' แหล่ง' },
      { id: 'c5', label: 'การนำเสนอและการบรรยาย', max: 4, auto: null, manualOnly: true, note: 'ครูประเมินจากการบรรยาย' }
    ]
  };
}

function scoreGallery_(a) {
  var seen = {}, fieldPts = 0, workPts = 0, detail = [];
  (a.rows || []).forEach(function (r) {
    var pk = PERSON_KEY[r.person];
    if (!pk || seen[r.person]) { detail.push(null); return; }
    seen[r.person] = true;
    var fOk = r.field === pk.field;
    var wOk = !!findKw_(r.work, pk.kw);
    if (fOk) fieldPts++;
    if (wOk) workPts++;
    detail.push({ field: fOk, work: wOk });
  });
  return {
    criteria: [
      { id: 'field', label: 'ระบุด้านถูกต้อง (ท่านละ 1 คะแนน)', max: 6, auto: fieldPts },
      { id: 'work', label: 'ผลงานถูกต้อง (ท่านละ 1 คะแนน)', max: 6, auto: workPts }
    ],
    detail: detail
  };
}

function scoreHero_(a) {
  var pk = PERSON_KEY[a.person];
  var text = [a.proud].concat(a.works || []).join(' ');
  var b1 = !!(pk && filled_(a.proud, 10) && findKw_(text, pk.kw));
  var b2 = /ทรง|พระองค์|ท่าน|พระราช/.test(String(a.proud || '') + (a.works || []).join(''));
  var pr = (a.practices || []).filter(function (p) { return filled_(p, 8); }).length;
  return { criteria: [], aPrelim: { b1: b1, b2: b2, b3: pr >= 2 } };
}

function scoreExhibit_(a) {
  var kw = WISDOM_KW[a.domain] || [];
  var text = String(a.nameReign || '') + ' ' + String(a.feature || '');
  var match = !!findKw_(text, kw);
  var reign = /รัชกาล|สมัย|พ\.ศ|พศ/.test(text);
  var feat = filled_(a.feature, 10);
  var c1 = (match && reign && feat) ? 4 : (match && feat) ? 3 : (match || feat) ? 2 : 1;
  var reasons = (a.reasons || []).filter(function (r) { return filled_(r, 5); });
  var factual = reasons.some(function (r) { return /ยูเนสโก|มรดก|โลก|พ\.ศ|ชื่อเสียง|รายได้|เอกลักษณ์|ทะเบียน/.test(r); });
  var c2 = (reasons.length >= 2 && factual) ? 4 : reasons.length >= 2 ? 3 : reasons.length === 1 ? 2 : 1;
  var causes = (a.causes || []).filter(function (r) { return filled_(r, 5); }).length;
  var c3 = causes >= 2 ? 4 : causes === 1 ? 3 : 1;
  var pr = (a.practices || []).filter(function (r) { return filled_(r, 5); });
  var detailed = pr.length === 3 && pr.every(function (r) { return r.replace(/\s/g, '').length >= 20; });
  var c4 = detailed ? 4 : pr.length === 3 ? 3 : pr.length >= 1 ? 2 : 1;
  return {
    criteria: [
      { id: 'c1', label: 'ความถูกต้องของเนื้อหาและลักษณะเด่น', max: 4, auto: c1, note: 'ประเมินเบื้องต้น ครูปรับได้' },
      { id: 'c2', label: 'เหตุผลที่น่าภาคภูมิใจ', max: 4, auto: c2, note: reasons.length + ' เหตุผล' },
      { id: 'c3', label: 'การวิเคราะห์สาเหตุที่อาจสูญหาย', max: 4, auto: c3, note: causes + ' สาเหตุ' },
      { id: 'c4', label: 'แนวทางอนุรักษ์', max: 4, auto: c4, note: pr.length + ' แนวทาง' },
      { id: 'c5', label: 'ความคิดสร้างสรรค์และการนำเสนอ', max: 4, auto: null, manualOnly: true, note: 'ครูประเมินจากป้ายและการนำเสนอ' }
    ]
  };
}

function scoreConserve_(a) {
  var rows = (a.rows || []).filter(function (r) { return r && filled_(r.wisdom, 3); });
  var domains = {}, errors = 0, reasons = 0, allClear = true;
  rows.forEach(function (r) {
    if (r.domain) domains[r.domain] = true;
    if (!r.domain || !findKw_(r.wisdom, WISDOM_KW[r.domain] || [])) errors++;
    if (filled_(r.reason, 10)) reasons++;
    if (!filled_(r.wisdom, 5)) allClear = false;
  });
  var d = Object.keys(domains).length;
  var c1 = (d >= 3 && allClear) ? 4 : d >= 3 ? 3 : d === 2 ? 2 : 1;
  var c2 = rows.length === 0 ? 1 : errors === 0 ? 4 : errors === 1 ? 3 : errors === 2 ? 2 : 1;
  var c3 = band4_(reasons, 3, 2, 1);
  return {
    criteria: [
      { id: 'c1', label: 'จำนวนด้านที่อธิบาย', max: 4, auto: c1, note: d + ' ด้านไม่ซ้ำกัน' },
      { id: 'c2', label: 'ความถูกต้องของภูมิปัญญาและลักษณะเด่น', max: 4, auto: c2, note: 'ไม่ตรงด้าน ' + errors + ' แห่ง' },
      { id: 'c3', label: 'เหตุผลที่น่าภาคภูมิใจ', max: 4, auto: c3, note: reasons + ' ด้านมีเหตุผล' }
    ],
    aPrelim: {
      b1: filled_(a.proud, 2) && filled_(a.proudWhy, 8),
      b2: null,
      b3: filled_(a.action, 5) && filled_(a.where, 2) && filled_(a.freq, 2)
    }
  };
}

/* ------------------------------------------------------------------ */
/* สรุปผลรายบุคคล                                                       */
/* ------------------------------------------------------------------ */
function summaryFor_(st) {
  var groups = {};
  rows_('Groups').forEach(function (g) {
    if (String(g.student_id) === st.student_id) groups[g.plan] = Number(g.group_no);
  });
  var subs = rows_('Submissions').filter(function (r) {
    if (String(r.student_id) === st.student_id) return true;
    var id = r.plan + '.' + r.activity;
    return GROUP_ACTIVITIES[id] && String(r['class']) === st['class'] && groups[r.plan] && Number(r.group_no) === groups[r.plan];
  }).map(publicSubmission_);
  var assess = rows_('Assessments').filter(function (r) { return String(r.student_id) === st.student_id; })
    .map(function (r) { return { plan: r.plan, category: r.category, item: r.item, score: r.score }; });
  return { groups: groups, submissions: subs, assessments: assess, at: new Date() };
}

function publicSubmission_(r) {
  return {
    key: r.key, timestamp: r.timestamp, student_id: String(r.student_id), full_name: r.full_name, 'class': String(r['class']),
    plan: r.plan, activity: r.activity, group_no: r.group_no,
    answers: safeJson_(r.answers_json, {}), auto: safeJson_(r.auto_json, {}), teacher: safeJson_(r.teacher_json, {}),
    final: Number(r.final_score), max: Number(r.max_score), level: r.level, status: r.status, source: r.source
  };
}

function apiMySummary_(b) {
  var st = cleanStudent_(b.student);
  if (!st.student_id) return { ok: false, msg: 'ไม่พบข้อมูลนักเรียน' };
  return { ok: true, summary: summaryFor_(st) };
}

/* ------------------------------------------------------------------ */
/* API ครู                                                             */
/* ------------------------------------------------------------------ */
function apiTeacherLogin_(b) {
  var s = settings_();
  if (String(b.password || '') !== String(s.TEACHER_PASSWORD || '')) return { ok: false, msg: 'รหัสผ่านไม่ถูกต้อง' };
  var token = Utilities.getUuid();
  CacheService.getScriptCache().put('t_' + token, '1', 21600);
  return { ok: true, token: token, school: s.SCHOOL_NAME || '' };
}

function withTeacher_(b, fn) {
  if (!b.token || !CacheService.getScriptCache().get('t_' + b.token)) {
    return { ok: false, auth: false, msg: 'หมดเวลาการเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่' };
  }
  return fn(b);
}

function apiDashboard_(b) {
  var cls = String(b['class'] || '');
  var students = rows_('Students').map(function (r) {
    return { student_id: String(r.student_id), first_name: r.first_name, last_name: r.last_name, 'class': String(r['class']), last_login: r.last_login };
  });
  var classes = {};
  students.forEach(function (s) { if (s['class']) classes[s['class']] = true; });
  var inClass = function (r) { return !cls || String(r['class']) === cls; };
  return {
    ok: true,
    classes: Object.keys(classes).sort(),
    students: students.filter(inClass),
    groups: rows_('Groups').filter(inClass).map(function (g) { return { plan: g.plan, student_id: String(g.student_id), group_no: Number(g.group_no), 'class': String(g['class']) }; }),
    submissions: rows_('Submissions').filter(inClass).map(publicSubmission_),
    assessments: rows_('Assessments').filter(inClass).map(function (r) {
      return { student_id: String(r.student_id), plan: r.plan, category: r.category, item: r.item, score: r.score };
    }),
    at: new Date()
  };
}

function apiOverride_(b) {
  return lock_(function () {
    var sub = findSubmission_(String(b.key));
    if (!sub) return { ok: false, msg: 'ไม่พบงานที่ต้องการปรับคะแนน' };
    var id = sub.plan + '.' + sub.activity;
    var auto = safeJson_(sub.auto_json, { criteria: [] });
    var teacher = safeJson_(sub.teacher_json, {});
    (b.scores || []).forEach(function (s) {
      if (s.value === null || s.value === '' || s.value === undefined) delete teacher[s.criterion];
      else teacher[s.criterion] = Number(s.value);
    });
    var calc = finalize_(id, auto, teacher);
    sub.teacher_json = JSON.stringify(teacher);
    sub.final_score = calc.final;
    sub.level = calc.level;
    sub.status = calc.status;
    upsert_('Submissions', sub.key, sub);
    return { ok: true, submission: publicSubmission_(sub) };
  });
}

function apiAssess_(b) {
  return lock_(function () {
    var students = {};
    rows_('Students').forEach(function (r) { students[String(r.student_id)] = r; });
    (b.items || []).forEach(function (it) {
      var sid = String(it.student_id);
      var s = students[sid] || {};
      var key = [it.plan, it.category, it.item, sid].join('|');
      upsert_('Assessments', key, {
        timestamp: new Date(), student_id: sid, full_name: ((s.first_name || '') + ' ' + (s.last_name || '')).trim(),
        'class': String(s['class'] || it['class'] || ''), plan: it.plan, category: it.category, item: it.item,
        score: it.score === null || it.score === '' ? '' : Number(it.score), by: 'teacher'
      });
    });
    return { ok: true, saved: (b.items || []).length };
  });
}

/** นำเข้ารายชื่อ: rows = [[รหัส, ชื่อ, สกุล, ชั้น], ...] */
function apiImportStudents_(b) {
  return lock_(function () {
    var sh = sheet_('Students');
    var list = rows_('Students');
    var index = {};
    list.forEach(function (r, i) { index[String(r.student_id)] = i + 2; });
    var added = 0, updated = 0, now = new Date();
    (b.rows || []).forEach(function (r) {
      var id = String(r[0] || '').trim();
      if (!id || id === 'รหัส' || id === 'student_id' || id === 'รหัสนักเรียน') return;
      var row = [id, String(r[1] || '').trim(), String(r[2] || '').trim(), String(r[3] || '').trim(), now, ''];
      if (index[id]) {
        sh.getRange(index[id], 1, 1, 4).setValues([row.slice(0, 4)]);
        updated++;
      } else {
        sh.appendRow(row);
        index[id] = sh.getLastRow();
        added++;
      }
    });
    return { ok: true, added: added, updated: updated };
  });
}

/** นำเข้างานที่นักเรียนทำแบบออฟไลน์ (ไฟล์ JSON ที่ส่งออกจากหน้านักเรียน) */
function apiImportOffline_(b) {
  var results = [];
  lock_(function () {
    (b.records || []).forEach(function (rec) {
      var st = cleanStudent_(rec.student);
      if (!st.student_id) { results.push({ ok: false, msg: 'ไม่มีรหัสนักเรียน' }); return; }
      if (!findStudentRow_(st.student_id)) {
        upsert_('Students', st.student_id, { first_name: st.first_name, last_name: st.last_name, 'class': st['class'], created_at: new Date(), last_login: '' });
      }
      if (rec.plan && rec.group_no) {
        upsert_('Groups', rec.plan + '|' + st.student_id, { 'class': st['class'], plan: rec.plan, student_id: st.student_id, group_no: rec.group_no, updated_at: new Date() });
      }
      var r = saveSubmission_(st, rec.plan, rec.activity, rec.answers, rec.group_no, 'import', rec.ts);
      results.push({ ok: r.ok, msg: r.msg || '', student_id: st.student_id, activity: rec.plan + '.' + rec.activity });
    });
  });
  return { ok: true, imported: results.filter(function (r) { return r.ok; }).length, results: results };
}

/** ปรับรหัสนักเรียนให้เทียบกันได้ ตัดช่องว่าง แปลงเลขไทย และไม่สนใจเลข 0 นำหน้า */
function normId_(v) {
  var t = String(v == null ? '' : v).replace(/[\s\u200b]/g, '').replace(/[๐-๙]/g, function (d) { return String('๐๑๒๓๔๕๖๗๘๙'.indexOf(d)); });
  return /^\d+$/.test(t) ? String(Number(t)) : t.toLowerCase();
}

function findStudentRow_(id) {
  var key = normId_(id);
  var list = rows_('Students');
  for (var i = 0; i < list.length; i++) if (normId_(list[i].student_id) === key) return list[i];
  return null;
}
