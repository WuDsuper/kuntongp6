/* หน้าครู */
(function () {
  var K = window.KT, L = K.L, CFG = K.CFG, esc = K.esc;
  var TKEY = 'kt6_teacher_token';
  var state = { token: sessionStorage.getItem(TKEY) || '', data: null, cls: '', plan: 'p1', timer: null, editing: false };
  var $ = function (s, r) { return (r || document).querySelector(s); };

  function toast(icon, title, text) { return Swal.fire({ icon: icon, title: title, text: text || '', confirmButtonText: 'ตกลง' }); }
  function mini(title) { Swal.fire({ toast: true, position: 'top-end', timer: 1500, showConfirmButton: false, icon: 'success', title: title }); }

  function call(payload) {
    payload.token = state.token;
    return K.api(payload).then(function (r) {
      if (r.auth === false) { logout(); throw new Error(r.msg); }
      if (!r.ok) throw new Error(r.msg);
      return r;
    });
  }

  /* ---------------- เริ่มต้น ---------------- */
  function init() {
    if (!K.online()) $('#offlineBar').classList.remove('d-none');
    $('#selPlan').innerHTML = L.plans.map(function (p) { return '<option value="' + p.id + '">แผนที่ ' + p.no + ' ' + esc(p.title) + '</option>'; }).join('');
    $('#loginForm').addEventListener('submit', onLogin);
    $('#btnLogout').addEventListener('click', logout);
    $('#btnReload').addEventListener('click', function () { load(true); });
    $('#selClass').addEventListener('change', function (e) { state.cls = e.target.value; load(true); });
    $('#selPlan').addEventListener('change', function (e) { state.plan = e.target.value; render(); });
    $('#autoRef').addEventListener('change', schedule);
    $('#btnRoster').addEventListener('click', importRoster);
    $('#fileRoster').addEventListener('change', function (e) {
      var f = e.target.files[0]; if (!f) return;
      var rd = new FileReader(); rd.onload = function () { $('#txtRoster').value = String(rd.result).replace(/^﻿/, ''); }; rd.readAsText(f, 'utf-8');
    });
    $('#fileOffline').addEventListener('change', importOffline);
    $('#btnCsv').addEventListener('click', exportCsv);
    $('#btnBulk').addEventListener('click', bulkDefault);
    $('#btnSaveCrit').addEventListener('click', saveCriteria);
    $('#mDetail').addEventListener('show.bs.modal', function () { state.editing = true; });
    $('#mDetail').addEventListener('hidden.bs.modal', function () { state.editing = false; });
    if (state.token) enter();
  }

  function onLogin(e) {
    e.preventDefault();
    var pw = new FormData(e.target).get('password');
    K.api({ action: 'teacherLogin', password: pw }).then(function (r) {
      if (!r.ok) throw new Error(r.msg);
      state.token = r.token;
      sessionStorage.setItem(TKEY, r.token);
      $('#schoolName').textContent = r.school || '';
      enter();
    }).catch(function (err) { toast('error', 'เข้าสู่ระบบไม่สำเร็จ', err.message === 'OFFLINE' ? 'ยังไม่ได้ตั้งค่า API_URL' : err.message); });
  }

  function logout() { sessionStorage.removeItem(TKEY); state.token = ''; location.reload(); }

  function enter() {
    K.api({ action: 'config' }).then(function (r) {
      if (r.ok && !r.version) {
        var bar = $('#offlineBar');
        bar.innerHTML = '<b>Apps Script ยังเป็นเวอร์ชันเก่า</b> นักเรียนจะพิมพ์รหัสแล้วไม่เห็นชื่ออัตโนมัติ ให้วางโค้ด gas/Code.gs ล่าสุดใน Apps Script แล้วกด ทำให้ใช้งานได้ > จัดการการทำให้ใช้งานได้ > แก้ไข (ไอคอนดินสอ) > เวอร์ชัน: เวอร์ชันใหม่ > ทำให้ใช้งานได้ (อย่าสร้างรายการใหม่ เพราะจะได้ URL ใหม่)';
        bar.classList.remove('d-none');
      }
    }).catch(function () {});
    $('#loginView').classList.add('d-none');
    $('#appView').classList.remove('d-none');
    $('#tBox').classList.remove('d-none');
    load(true);
    schedule();
  }

  function schedule() {
    clearInterval(state.timer);
    if ($('#autoRef').checked) {
      state.timer = setInterval(function () {
        if (document.visibilityState === 'visible' && !state.editing && !Swal.isVisible()) load(false);
      }, (CFG.TEACHER_REFRESH_SEC || 15) * 1000);
    }
  }

  function load(showErr) {
    return call({ action: 'dashboard', 'class': state.cls }).then(function (r) {
      var sig = JSON.stringify([r.submissions.map(function (s) { return [s.key, s.final, s.status, s.timestamp]; }), r.assessments, r.groups, r.students.length]);
      var changed = !state.data || sig !== state.sig;
      state.sig = sig;
      state.data = r;
      renderClasses(r.classes);
      $('#lastAt').textContent = 'อัปเดต ' + K.fmtTime(r.at);
      if (changed) render();
    }).catch(function (err) { if (showErr) toast('error', 'โหลดข้อมูลไม่สำเร็จ', err.message); });
  }

  function renderClasses(list) {
    var opts = '<option value="">ทุกชั้น</option>' + list.map(function (c) { return '<option' + (c === state.cls ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('');
    if ($('#selClass').innerHTML !== opts) $('#selClass').innerHTML = opts;
  }

  /* ---------------- ข้อมูลรายนักเรียน ---------------- */
  function groupOf(sid, plan) {
    var g = (state.data.groups || []).filter(function (x) { return x.student_id === sid && x.plan === plan; })[0];
    return g ? g.group_no : '';
  }
  function studentList() {
    var map = {};
    (state.data.students || []).forEach(function (s) { map[s.student_id] = s; });
    (state.data.submissions || []).forEach(function (s) {
      if (s.student_id && !map[s.student_id]) {
        var n = String(s.full_name || '').split(' ');
        map[s.student_id] = { student_id: s.student_id, first_name: n[0] || '', last_name: n.slice(1).join(' '), 'class': s['class'] };
      }
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) {
      return String(a['class']).localeCompare(String(b['class']), 'th') || String(a.student_id).localeCompare(String(b.student_id), 'th', { numeric: true });
    });
  }
  function dataFor(sid) {
    return {
      submissions: state.data.submissions,
      assessments: (state.data.assessments || []).filter(function (a) { return a.student_id === sid; })
    };
  }

  /* ---------------- ตารางรายบุคคล ---------------- */
  function render() {
    if (!state.data) return;
    renderIndiv();
    renderGroups();
    renderStats();
  }

  function renderIndiv() {
    var pid = state.plan, m = K.PLAN_META[pid];
    var head = '<thead><tr><th rowspan="2">ที่</th><th rowspan="2">รหัส</th><th rowspan="2">ชื่อ สกุล</th><th rowspan="2">ชั้น</th><th rowspan="2">กลุ่ม</th>' +
      '<th rowspan="2">แบบทดสอบ</th><th rowspan="2">ใบงานรายบุคคล</th><th rowspan="2">งานกลุ่ม</th>' +
      '<th colspan="4" class="text-center">ด้าน A ' + esc(m.aLabel) + '</th>' +
      '<th colspan="3" class="text-center">คุณลักษณะอันพึงประสงค์</th><th colspan="3" class="text-center">สมรรถนะสำคัญ</th><th rowspan="2">สรุป</th></tr><tr>' +
      m.aBehaviors.map(function (b, i) { return '<th title="' + esc(b) + '">พฤติกรรม ' + (i + 1) + '</th>'; }).join('') + '<th>ระดับ</th>' +
      m.attrs.map(function (a) { return '<th>' + esc(a[1]) + '</th>'; }).join('') +
      m.comps.map(function (a) { return '<th>' + esc(a[1]) + '</th>'; }).join('') + '</tr></thead>';

    var list = studentList();
    var body = list.map(function (st, idx) {
      var sid = st.student_id, g = groupOf(sid, pid);
      var s = K.summarize(dataFor(sid), pid, sid, g, st['class']);
      var cell = function (sub) { return sub ? '<a href="#" class="open-sub" data-key="' + esc(sub.key) + '">' + K.levelBadge(sub) + '</a>' : K.levelBadge(null); };
      var aCells = s.A.behaviors.map(function (b, i) {
        var style = b.by === 'auto' ? ' style="opacity:.45"' : '';
        return '<td class="text-center"><input type="checkbox" class="form-check-input a-chk"' + style + ' data-sid="' + esc(sid) + '" data-item="b' + (i + 1) + '"' + (b.v === 1 ? ' checked' : '') + ' title="' + (b.by === 'auto' ? 'ผลเบื้องต้นจากระบบ' : b.by === 'teacher' ? 'ครูยืนยันแล้ว' : 'ยังไม่ประเมิน') + '"></td>';
      }).join('');
      var selCell = function (cat, item, v) {
        return '<td><select class="form-select form-select-sm as-sel" data-sid="' + esc(sid) + '" data-cat="' + cat + '" data-item="' + item + '">' +
          '<option value="">-</option>' + [3, 2, 1, 0].map(function (n) { return '<option value="' + n + '"' + (v === n ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></td>';
      };
      return '<tr><td>' + (idx + 1) + '</td><td>' + esc(sid) + '</td><td class="text-nowrap">' + esc(st.first_name + ' ' + st.last_name) + '</td><td>' + esc(st['class']) + '</td><td class="text-center">' + (g || '-') + '</td>' +
        '<td>' + cell(s.test) + '</td><td>' + cell(s.indiv) + '</td><td>' + (s.group ? cell(s.group) : (g ? K.levelBadge(null) : '<span class="text-muted small">ไม่ระบุกลุ่ม</span>')) + '</td>' +
        aCells + '<td>' + K.level3Badge(s.A.level, s.A.behaviors.some(function (b) { return b.by !== 'teacher'; })) + '</td>' +
        s.attrs.map(function (a) { return selCell('ATTR', a.id, a.score); }).join('') +
        s.comps.map(function (a) { return selCell('COMP', a.id, a.score); }).join('') +
        '<td class="text-nowrap">' + (s.allPass ? '<span class="badge bg-success">ผ่านทุกด้าน</span>' : '<span class="badge bg-light text-dark">ผ่าน ' + s.passCount + '/6</span>' + (s.failCount ? ' <span class="badge bg-danger">ต้องซ่อมเสริม ' + s.failCount + '</span>' : '')) + '</td></tr>';
    }).join('');
    if (!list.length) body = '<tr><td colspan="20" class="text-center text-muted py-4">ยังไม่มีนักเรียน นำเข้ารายชื่อหรือให้นักเรียนลงชื่อเข้าเรียน</td></tr>';
    $('#tblIndiv').innerHTML = head + '<tbody>' + body + '</tbody>';

    document.querySelectorAll('.open-sub').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); openDetail(a.dataset.key); }); });
    document.querySelectorAll('.a-chk').forEach(function (c) {
      c.addEventListener('change', function () {
        c.style.opacity = 1;
        saveAssess([{ student_id: c.dataset.sid, plan: state.plan, category: 'A', item: c.dataset.item, score: c.checked ? 1 : 0 }]);
      });
    });
    document.querySelectorAll('.as-sel').forEach(function (s) {
      s.addEventListener('change', function () {
        saveAssess([{ student_id: s.dataset.sid, plan: state.plan, category: s.dataset.cat, item: s.dataset.item, score: s.value === '' ? '' : Number(s.value) }]);
      });
    });
  }

  function saveAssess(items) {
    // ปรับข้อมูลในเครื่องทันทีเพื่อให้ตารางตอบสนองไว
    items.forEach(function (it) {
      var arr = state.data.assessments;
      var ex = arr.filter(function (a) { return a.student_id === it.student_id && a.plan === it.plan && a.category === it.category && String(a.item) === String(it.item); })[0];
      if (ex) ex.score = it.score; else arr.push({ student_id: it.student_id, plan: it.plan, category: it.category, item: it.item, score: it.score });
    });
    renderIndiv();
    renderStats();
    return call({ action: 'assess', items: items }).then(function () { mini('บันทึกแล้ว'); }).catch(function (err) { toast('error', 'บันทึกไม่สำเร็จ', err.message); });
  }

  function bulkDefault() {
    var pid = state.plan, m = K.PLAN_META[pid], items = [];
    studentList().forEach(function (st) {
      var d = dataFor(st.student_id);
      m.attrs.forEach(function (a) { if (!has(d, pid, 'ATTR', a[0])) items.push({ student_id: st.student_id, plan: pid, category: 'ATTR', item: a[0], score: 2 }); });
      m.comps.forEach(function (a) { if (!has(d, pid, 'COMP', a[0])) items.push({ student_id: st.student_id, plan: pid, category: 'COMP', item: a[0], score: 2 }); });
    });
    if (!items.length) return toast('info', 'ประเมินครบทุกคนแล้ว');
    Swal.fire({ icon: 'question', title: 'กำหนดระดับดี ' + items.length + ' รายการ', text: 'เฉพาะรายการที่ยังว่าง ครูปรับรายคนภายหลังได้', showCancelButton: true, confirmButtonText: 'ยืนยัน', cancelButtonText: 'ยกเลิก' })
      .then(function (r) { if (r.isConfirmed) saveAssess(items); });
  }
  function has(d, pid, cat, item) {
    return d.assessments.some(function (a) { return a.plan === pid && a.category === cat && String(a.item) === String(item) && a.score !== '' && a.score !== null; });
  }

  /* ---------------- รายละเอียดงานและการปรับคะแนน ---------------- */
  function subByKey(key) { return (state.data.submissions || []).filter(function (s) { return s.key === key; })[0]; }

  function openDetail(key) {
    var sub = subByKey(key);
    if (!sub) return;
    var act = K.activity(sub.plan, sub.activity);
    $('#dTitle').textContent = act.title + ' ' + (sub.student_id ? sub.full_name + ' (' + sub.student_id + ')' : 'กลุ่มที่ ' + sub.group_no + ' ' + sub['class']);
    $('#dBody').innerHTML = detailHtml(sub, act);
    $('#btnSaveCrit').dataset.key = key;
    bootstrap.Modal.getOrCreateInstance($('#mDetail')).show();
  }

  function detailHtml(sub, act) {
    return '<div class="row g-3"><div class="col-lg-7"><div class="fw-semibold mb-2">คำตอบของนักเรียน</div>' + answersHtml(sub, act) + '</div>' +
      '<div class="col-lg-5"><div class="fw-semibold mb-2">ผลประเมินตามเกณฑ์ ' + K.levelBadge(sub) + '</div>' +
      (sub.auto && sub.auto.criteria && sub.auto.criteria.length ? K.criteriaTable(sub, true) + '<div class="small text-muted">เลือกคะแนนเพื่อปรับแทนผลอัตโนมัติ เลือก อัตโนมัติ เพื่อกลับไปใช้ผลของระบบ</div>' : '<div class="text-muted">กิจกรรมนี้ใช้เป็นหลักฐานด้าน A ประเมินที่ตารางสรุปรายบุคคล</div>') +
      '<div class="small text-muted mt-2">ส่งเมื่อ ' + K.fmtTime(sub.timestamp) + ' ช่องทาง ' + esc(sub.source) + '</div></div></div>';
  }

  function kv(label, val) { return '<tr><th class="table-light" style="width:35%">' + esc(label) + '</th><td>' + esc(val == null ? '' : val) + '</td></tr>'; }
  function list(arr) { return (arr || []).filter(Boolean).map(function (x, i) { return (i + 1) + ') ' + x; }).join('  '); }

  function answersHtml(sub, act) {
    var a = sub.answers || {}, p = K.plan(sub.plan), o = K.optLabel;
    var t = '<table class="table table-sm table-bordered"><tbody>';
    switch (act.type) {
      case 'test':
        return '<table class="table table-sm table-bordered"><thead class="table-light"><tr><th>ข้อ</th><th>คำตอบ</th><th>ผล</th></tr></thead><tbody>' +
          p.test.map(function (q, i) {
            var v = (a.answers || [])[i], ok = sub.auto && sub.auto.items ? sub.auto.items[i] : null;
            return '<tr class="' + (ok ? 'ev-ok' : 'ev-bad') + '"><td>' + (i + 1) + '</td><td>' + (v === null || v === undefined ? '-' : 'กขคง'[v] + '. ' + esc(q.c[v])) + '</td><td>' + (ok ? 'ถูก' : 'ผิด') + '</td></tr>';
          }).join('') + '</tbody></table>';
      case 'timeline':
        var d = (sub.auto && sub.auto.detail) || {};
        return '<table class="table table-sm table-bordered"><thead class="table-light"><tr><th>เหตุการณ์</th><th>ปี</th><th>ช่วง</th><th>ด้าน</th></tr></thead><tbody>' +
          act.events.map(function (e) {
            var v = (a.events || {})[e.id] || {}, x = d[e.id] || {};
            var c = function (ok, txt) { return '<td class="' + (ok ? 'ev-ok' : 'ev-bad') + '">' + esc(txt || '-') + '</td>'; };
            return '<tr><td>' + esc(e.t) + '</td>' + c(x.year, v.year) + c(x.period, o('periods', v.period)) + c(x.domain, o('domains', v.domain)) + '</tr>';
          }).join('') + '</tbody></table>' + t +
          L.options.periods.map(function (pp) { return kv('สรุป ' + pp.t, (a.summaries || {})[pp.v]); }).join('') + '</tbody></table>';
      case 'periodSummary':
        return t + L.options.periods.map(function (pp) { var r = (a.rows || {})[pp.v] || {}; return kv(pp.t, (r.text || '') + (r.domain ? '  [' + o('domains', r.domain) + ']' : '')); }).join('') +
          kv('สะท้อนคุณค่า', a.reflect) + kv('แนวทางรักษาความเป็นชาติไทย', a.action) + '</tbody></table>';
      case 'dossier':
        return t + kv('บุคคล', o('persons', a.person)) + kv('ชื่อและช่วงเวลา', a.nameTime) + kv('ด้าน', o('personFields', a.field)) +
          kv('ผลงาน 3 ประการ', list(a.works)) + kv('ประโยชน์ต่อปัจจุบัน', a.benefit) + kv('แบบอย่าง', a.model) + kv('แหล่งอ้างอิง', list(a.refs)) + '</tbody></table>';
      case 'gallery':
        var gd = (sub.auto && sub.auto.detail) || [];
        return '<table class="table table-sm table-bordered"><thead class="table-light"><tr><th>บุคคล</th><th>ด้าน</th><th>ผลงาน</th></tr></thead><tbody>' +
          (a.rows || []).map(function (r, i) {
            if (!r || !r.person) return '';
            var x = gd[i] || {};
            return '<tr><td>' + esc(o('persons', r.person)) + '</td><td class="' + (x.field ? 'ev-ok' : 'ev-bad') + '">' + esc(o('personFields', r.field)) + '</td><td class="' + (x.work ? 'ev-ok' : 'ev-bad') + '">' + esc(r.work) + '</td></tr>';
          }).join('') + '</tbody></table>';
      case 'hero':
        return t + kv('บุคคล', o('persons', a.person)) + kv('ด้าน', o('personFields', a.field)) + kv('ผลงาน', list(a.works)) +
          kv('ภาคภูมิใจเพราะ', a.proud) + kv('สิ่งที่จะปฏิบัติตาม', list(a.practices)) + '</tbody></table>';
      case 'exhibit':
        return t + kv('ด้าน', o('wisdoms', a.domain)) + kv('ชื่อภูมิปัญญาและสมัย', a.nameReign) + kv('ลักษณะเด่น', a.feature) +
          kv('เหตุผลที่น่าภาคภูมิใจ', list(a.reasons)) + kv('สาเหตุที่อาจสูญหาย', list(a.causes)) + kv('แนวทางอนุรักษ์', list(a.practices)) + '</tbody></table>';
      case 'conserve':
        return t + (a.rows || []).map(function (r, i) { r = r || {}; return kv('ด้านที่ ' + (i + 1) + ' ' + o('wisdoms', r.domain), (r.wisdom || '') + (r.reason ? '  เหตุผล: ' + r.reason : '')); }).join('') +
          kv('ภูมิใจที่สุด', (a.proud || '') + (a.proudWhy ? ' เพราะ ' + a.proudWhy : '')) + kv('สิ่งที่จะทำ', a.action) + kv('ที่', a.where) + kv('ความถี่', a.freq) + kv('ตัวชี้ความสำเร็จ', a.success) + '</tbody></table>';
    }
    return '<pre>' + esc(JSON.stringify(a, null, 2)) + '</pre>';
  }

  function saveCriteria(e) {
    var key = e.target.dataset.key;
    var scores = [];
    $('#dBody').querySelectorAll('.crit-sel').forEach(function (s) { scores.push({ criterion: s.dataset.crit, value: s.value === '' ? null : Number(s.value) }); });
    e.target.disabled = true;
    call({ action: 'override', key: key, scores: scores }).then(function (r) {
      var arr = state.data.submissions;
      for (var i = 0; i < arr.length; i++) if (arr[i].key === key) arr[i] = r.submission;
      $('#dBody').innerHTML = detailHtml(r.submission, K.activity(r.submission.plan, r.submission.activity));
      render();
      mini('บันทึกคะแนนแล้ว');
    }).catch(function (err) { toast('error', 'บันทึกไม่สำเร็จ', err.message); }).finally(function () { e.target.disabled = false; });
  }

  /* ---------------- งานกลุ่ม ---------------- */
  function renderGroups() {
    var pid = state.plan, m = K.PLAN_META[pid];
    var subs = (state.data.submissions || []).filter(function (s) { return s.plan === pid && s.activity === m.group; })
      .sort(function (a, b) { return String(a['class']).localeCompare(String(b['class'])) || a.group_no - b.group_no; });
    var students = {};
    studentList().forEach(function (s) { students[s.student_id] = s; });
    $('#groupList').innerHTML = subs.length ? subs.map(function (s) {
      var members = (state.data.groups || []).filter(function (g) { return g.plan === pid && g['class'] === s['class'] && Number(g.group_no) === Number(s.group_no); })
        .map(function (g) { var st = students[g.student_id]; return st ? st.first_name + ' ' + st.last_name : g.student_id; });
      return '<div class="col-lg-6"><div class="card kt-card h-100"><div class="card-header d-flex justify-content-between"><span>' + esc(s['class']) + ' กลุ่มที่ ' + s.group_no + '</span>' + K.levelBadge(s) + '</div>' +
        '<div class="card-body"><div class="small text-muted mb-2">สมาชิก ' + esc(members.join(', ') || '-') + '<br>' + esc(s.full_name) + ' ' + K.fmtTime(s.timestamp) + '</div>' +
        K.criteriaTable(s, false) + '<button class="btn btn-sm btn-primary open-sub" data-key="' + esc(s.key) + '">ดูผลงานและให้คะแนน</button></div></div></div>';
    }).join('') : '<div class="col-12 text-muted">ยังไม่มีกลุ่มส่งงานในแผนนี้</div>';
    $('#groupList').querySelectorAll('.open-sub').forEach(function (b) { b.addEventListener('click', function () { openDetail(b.dataset.key); }); });
  }

  /* ---------------- แดชบอร์ดสถิติเชิงวิชาการ ---------------- */
  var charts = {};
  function tally(c, v) { if (v === null || v === undefined) return; c[1]++; if (v) c[0]++; }
  function f2(x, d) { var v = window.STATS.round(x, d == null ? 2 : d); return v === null ? '-' : v.toFixed(d == null ? 2 : d); }
  function pct(a, b) { return b ? (a * 100 / b) : null; }
  function target() { var v = Number(localStorage.getItem('kt6_target') || 70); return v > 0 && v <= 100 ? v : 70; }
  function critValue(sub, c) { return sub.teacher && sub.teacher[c.id] !== undefined ? Number(sub.teacher[c.id]) : c.auto; }

  /** รวบรวมข้อมูลสถิติของแผนหนึ่ง */
  function planStats(pid) {
    var S = window.STATS, m = K.PLAN_META[pid];
    var list = studentList();
    var testRows = [], testScores = [], e1e2 = [], sums = [];
    var cnt = { test: [0, 0], indiv: [0, 0], group: [0, 0], A: [0, 0], attr: [0, 0], comp: [0, 0] };
    var groupSeen = {}, groupSubs = [];
    list.forEach(function (st) {
      var g = groupOf(st.student_id, pid);
      var s = K.summarize(dataFor(st.student_id), pid, st.student_id, g, st['class']);
      s.st = st;
      sums.push(s);
      if (s.test) {
        testScores.push(Number(s.test.final));
        testRows.push({ sid: st.student_id, items: (s.test.auto && s.test.auto.items) || [], choices: (s.test.answers && s.test.answers.answers) || [] });
      }
      tally(cnt.test, s.test ? Number(s.test.final) >= 7 : null);
      tally(cnt.indiv, s.indiv && s.indiv.status !== 'pending' ? Number(s.indiv.final) >= K.passScore(pid, m.indiv) : null);
      tally(cnt.group, s.group && s.group.status !== 'pending' ? Number(s.group.final) >= K.passScore(pid, m.group) : null);
      tally(cnt.A, s.A.pass); tally(cnt.attr, s.attrSum.pass); tally(cnt.comp, s.compSum.pass);
      if (s.group && !groupSeen[s.group.key]) { groupSeen[s.group.key] = 1; groupSubs.push(s.group); }
      // E1 คะแนนระหว่างเรียน (ใบงานรายบุคคล + งานกลุ่มที่ประเมินครบ) E2 คะแนนแบบทดสอบ
      var proc = 0, procMax = 0;
      [s.indiv, s.group].forEach(function (x) { if (x && x.status !== 'pending' && x.max) { proc += Number(x.final); procMax += Number(x.max); } });
      if (s.test && procMax) e1e2.push({ e1: proc / procMax * 100, e2: Number(s.test.final) / 10 * 100 });
    });
    // งานกลุ่มที่ส่งแต่ไม่มีสมาชิกในรายชื่อ ก็นับด้วย
    (state.data.submissions || []).forEach(function (x) {
      if (x.plan === pid && x.activity === m.group && !groupSeen[x.key]) { groupSeen[x.key] = 1; groupSubs.push(x); }
    });
    var indivSubs = sums.map(function (s) { return s.indiv; }).filter(Boolean);
    return {
      pid: pid, m: m, list: list, sums: sums, cnt: cnt,
      test: S.describe(testScores, 10), testScores: testScores, testRows: testRows,
      freq: S.frequency(testScores, 0, 10),
      kr20: S.kr20(testRows.filter(function (r) { return r.items.length === 10; }), 10),
      items: S.itemAnalysis(testRows.filter(function (r) { return r.items.length === 10; }), 10, 4),
      indivSubs: indivSubs, groupSubs: groupSubs, e1e2: e1e2
    };
  }

  function rubricBlock(title, subs, max) {
    var S = window.STATS;
    var done = subs.filter(function (x) { return x.status !== 'pending'; });
    var d = S.describe(done.map(function (x) { return Number(x.final); }), max);
    var lv = ['ดีมาก', 'ดี', 'พอใช้', 'ปรับปรุง'];
    var lvCount = lv.map(function (l) { return done.filter(function (x) { return x.level === l; }).length; });
    var crit = (subs[0] && subs[0].auto && subs[0].auto.criteria) || [];
    var critRows = crit.map(function (c) {
      var vals = subs.map(function (x) {
        var cc = (x.auto.criteria || []).filter(function (y) { return y.id === c.id; })[0];
        return cc ? critValue(x, cc) : null;
      }).filter(function (v) { return v !== null && v !== undefined; });
      var dd = S.describe(vals, c.max);
      return '<tr><td class="text-start">' + esc(c.label) + '</td><td>' + c.max + '</td><td>' + dd.n + '</td><td>' + f2(dd.mean) + '</td><td>' + f2(dd.sd) + '</td><td>' + (dd.n ? f2(dd.pctMean, 1) : '-') + '</td><td>' + (dd.n ? S.pctLabel(dd.pctMean) : '-') + '</td></tr>';
    }).join('');
    return '<div class="col-lg-6"><div class="stat-sec h-100"><h6>' + esc(title) + '</h6>' +
      '<div class="small mb-2">ประเมินครบ ' + done.length + ' จากที่ส่ง ' + subs.length + ' ชิ้น คะแนนเต็ม ' + max +
      (d.n ? ' ค่าเฉลี่ย ' + f2(d.mean) + ' (S.D. ' + f2(d.sd) + ') ร้อยละ ' + f2(d.pctMean, 1) + ' ระดับ' + S.pctLabel(d.pctMean) : '') + '</div>' +
      '<table class="table table-sm table-bordered t-num mb-2"><thead class="table-light"><tr>' + lv.map(function (l) { return '<th>' + l + '</th>'; }).join('') + '</tr></thead><tbody><tr>' +
      lvCount.map(function (c) { return '<td>' + c + (done.length ? ' (' + f2(pct(c, done.length), 1) + '%)' : '') + '</td>'; }).join('') + '</tr></tbody></table>' +
      (critRows ? '<table class="table table-sm table-bordered t-num mb-0"><thead class="table-light"><tr><th class="text-start">เกณฑ์</th><th>เต็ม</th><th>n</th><th>X̄</th><th>S.D.</th><th>ร้อยละ</th><th>แปลผล</th></tr></thead><tbody>' + critRows + '</tbody></table>' : '') +
      '</div></div>';
  }

  function levelDistRow(label, vals) {
    var S = window.STATS;
    var known = vals.filter(function (v) { return v !== null && v !== undefined && v !== ''; }).map(Number);
    var d = S.describe(known);
    return '<tr><td class="text-start">' + esc(label) + '</td><td>' + known.length + '</td>' +
      [3, 2, 1, 0].map(function (lv) { var c = known.filter(function (v) { return v === lv; }).length; return '<td>' + c + (known.length ? ' (' + f2(pct(c, known.length), 1) + '%)' : '') + '</td>'; }).join('') +
      '<td>' + f2(d.mean) + '</td><td>' + f2(d.sd) + '</td><td>' + (d.n ? S.level3Label(d.mean) : '-') + '</td><td>' + (d.n ? f2(pct(known.filter(function (v) { return v >= 2; }).length, known.length), 1) + '%' : '-') + '</td></tr>';
  }

  function renderStats() {
    var S = window.STATS;
    var pid = state.plan, ps = planStats(pid), p = K.plan(pid), m = ps.m, d = ps.test, tg = target();
    var n = ps.list.length;
    var passN = ps.testScores.filter(function (x) { return x >= 7; }).length;
    var passPct = pct(passN, ps.testScores.length);
    var meetTarget = passPct !== null && passPct >= tg;
    var e1 = S.describe(ps.e1e2.map(function (x) { return x.e1; })), e2 = S.describe(ps.e1e2.map(function (x) { return x.e2; }));
    var kpi = function (label, val, sub, cls) { return '<div class="col-6 col-md-4 col-xl-2"><div class="kpi ' + (cls || '') + '"><div class="l">' + label + '</div><div class="v">' + val + '</div><div class="l">' + (sub || '') + '</div></div></div>'; };

    var h = '<div class="d-flex flex-wrap align-items-center gap-2 mb-3"><h5 class="mb-0">แผนที่ ' + p.no + ' ' + esc(p.title) + ' ' + (state.cls ? 'ชั้น ' + esc(state.cls) : 'ทุกชั้น') + '</h5>' +
      '<div class="ms-auto d-flex align-items-center gap-2 no-print"><label class="small">เป้าหมายร้อยละนักเรียนที่ผ่านเกณฑ์</label><input type="number" min="1" max="100" class="form-control form-control-sm" style="width:80px" id="inpTarget" value="' + tg + '">' +
      '<button class="btn btn-sm btn-outline-success" id="btnItemCsv">ส่งออกผลวิเคราะห์ข้อสอบ CSV</button></div></div>';

    h += '<div class="row g-3 mb-3">' +
      kpi('นักเรียนทั้งหมด', n, 'ทำแบบทดสอบ ' + d.n + ' คน') +
      kpi('ค่าเฉลี่ย (X̄)', d.n ? f2(d.mean) : '-', 'S.D. ' + (d.n ? f2(d.sd) : '-') + ' จาก 10') +
      kpi('ร้อยละของค่าเฉลี่ย', d.n ? f2(d.pctMean, 1) : '-', d.n ? 'ระดับ' + S.pctLabel(d.pctMean) : '') +
      kpi('ผ่านเกณฑ์ร้อยละ 70', d.n ? passN + ' คน' : '-', d.n ? 'ร้อยละ ' + f2(passPct, 1) + (meetTarget ? ' บรรลุเป้าหมาย ' : ' ต่ำกว่าเป้าหมาย ') + tg + '%' : '', d.n ? (meetTarget ? 'ok' : 'warn') : '') +
      kpi('ค่าความเชื่อมั่น KR-20', ps.kr20 === null ? '-' : f2(ps.kr20), S.krLabel(ps.kr20), ps.kr20 !== null ? (ps.kr20 >= 0.7 ? 'ok' : 'warn') : '') +
      kpi('ประสิทธิภาพ E1/E2', e1.n ? f2(e1.mean, 1) + '/' + f2(e2.mean, 1) : '-', e1.n ? 'เกณฑ์ 80/80 ' + (e1.mean >= 80 && e2.mean >= 80 ? 'ผ่าน' : 'ยังไม่ผ่าน') + ' (n=' + e1.n + ')' : 'ต้องมีคะแนนระหว่างเรียนที่ประเมินครบ', e1.n ? (e1.mean >= 80 && e2.mean >= 80 ? 'ok' : 'warn') : '') +
      '</div>';

    h += '<div class="stat-sec"><h6>สรุปผลการวิเคราะห์</h6><div id="statSummary">' + summaryText(ps, passN, passPct, tg, e1, e2) + '</div></div>';

    // สถิติพื้นฐานและการแจกแจงความถี่
    h += '<div class="row g-3 mb-0"><div class="col-lg-5"><div class="stat-sec h-100"><h6>1. สถิติพื้นฐานของคะแนนแบบทดสอบ</h6>' +
      '<table class="table table-sm table-bordered mb-2"><tbody>' +
      [['จำนวนผู้เข้าสอบ (N)', d.n || 0], ['คะแนนเต็ม', 10], ['ค่าเฉลี่ย (X̄)', f2(d.mean)], ['ส่วนเบี่ยงเบนมาตรฐาน (S.D.)', f2(d.sd)],
        ['ความคลาดเคลื่อนมาตรฐานของค่าเฉลี่ย (S.E.)', f2(d.se)], ['มัธยฐาน (Mdn)', f2(d.median)], ['ฐานนิยม (Mo)', d.n ? (d.modes.length ? d.modes.join(', ') : 'ไม่มี') : '-'],
        ['คะแนนต่ำสุด สูงสุด', d.n ? d.min + ' ถึง ' + d.max : '-'], ['พิสัย', d.n ? d.range : '-'], ['สัมประสิทธิ์การกระจาย (C.V.)', d.n && d.cv !== null ? f2(d.cv, 1) + '%' : '-'],
        ['ความเบ้ (Sk)', d.skew === null || d.skew === undefined ? '-' : f2(d.skew) + ' ' + skewText(d.skew)], ['ร้อยละของค่าเฉลี่ย', d.n ? f2(d.pctMean, 1) + ' (' + S.pctLabel(d.pctMean) + ')' : '-']]
        .map(function (r) { return '<tr><th class="table-light fw-normal">' + r[0] + '</th><td class="text-center">' + r[1] + '</td></tr>'; }).join('') +
      '</tbody></table><div class="stat-note">S.D. คำนวณแบบกลุ่มตัวอย่าง (หารด้วย n-1) ความเบ้ใช้สูตร G1 ค่าบวกแสดงว่านักเรียนส่วนใหญ่ได้คะแนนต่ำ ค่าลบแสดงว่าส่วนใหญ่ได้คะแนนสูง</div></div></div>' +
      '<div class="col-lg-7"><div class="stat-sec h-100"><h6>2. การแจกแจงความถี่ของคะแนน</h6><div class="chart-box"><canvas id="chHist"></canvas></div>' +
      '<details class="mt-2"><summary class="small">ตารางแจกแจงความถี่</summary><table class="table table-sm table-bordered t-num mt-2"><thead class="table-light"><tr><th>คะแนน</th><th>ความถี่ (f)</th><th>ร้อยละ</th><th>ความถี่สะสม (cf)</th><th>ร้อยละสะสม</th></tr></thead><tbody>' +
      ps.freq.slice().reverse().map(function (r) { return '<tr><td>' + r.score + '</td><td>' + r.f + '</td><td>' + f2(r.pct, 1) + '</td><td>' + r.cf + '</td><td>' + f2(r.cpct, 1) + '</td></tr>'; }).join('') +
      '</tbody></table></details></div></div></div>';

    // ผลตามจุดประสงค์
    var row = function (label, c) {
      var pp = c[1] ? Math.round(c[0] * 100 / c[1]) : 0;
      return '<tr><td class="text-start">' + label + '</td><td>' + c[1] + '/' + n + '</td><td>' + c[0] + '</td><td>' + (c[1] - c[0]) + '</td><td style="width:28%"><div class="bar"><span style="width:' + pp + '%"></span></div></td><td class="fw-semibold">' + (c[1] ? pp + '%' : '-') + '</td><td>' + (c[1] ? (pp >= tg ? '<span class="badge bg-success">บรรลุ</span>' : '<span class="badge bg-warning text-dark">ต่ำกว่าเป้า</span>') : '-') + '</td></tr>';
    };
    h += '<div class="stat-sec mt-3"><h6>3. ผลการประเมินตามจุดประสงค์การเรียนรู้ (อิงเกณฑ์)</h6><table class="table table-sm align-middle t-num"><thead class="table-light"><tr><th class="text-start">จุดประสงค์และสิ่งที่วัด</th><th>ได้รับการประเมิน</th><th>ผ่าน</th><th>ไม่ผ่าน</th><th></th><th>ร้อยละที่ผ่าน</th><th>เทียบเป้าหมาย ' + tg + '%</th></tr></thead><tbody>' +
      row('K แบบทดสอบ (7 จาก 10 คะแนน)', ps.cnt.test) + row('K ใบงานรายบุคคล (ระดับดีขึ้นไป)', ps.cnt.indiv) + row('P งานกลุ่ม (ระดับดีขึ้นไป)', ps.cnt.group) +
      row('A ' + esc(m.aLabel) + ' (ระดับดีขึ้นไป)', ps.cnt.A) + row('คุณลักษณะอันพึงประสงค์ (เฉลี่ยระดับดีขึ้นไป)', ps.cnt.attr) + row('สมรรถนะสำคัญ (เฉลี่ยระดับดีขึ้นไป)', ps.cnt.comp) +
      '</tbody></table></div>';

    // รูบริค
    var actI = K.activity(pid, m.indiv), actG = K.activity(pid, m.group);
    h += '<div class="row g-3 mb-3">' + rubricBlock('4. ' + actI.title, ps.indivSubs, K.passScore(pid, m.indiv) && ps.indivSubs[0] ? ps.indivSubs[0].max : 12) +
      rubricBlock('5. ' + actG.title, ps.groupSubs, ps.groupSubs[0] ? ps.groupSubs[0].max : 16) + '</div>';

    // A คุณลักษณะ สมรรถนะ
    h += '<div class="stat-sec"><h6>6. ผลการประเมินคุณลักษณะประจำวิชา คุณลักษณะอันพึงประสงค์ และสมรรถนะสำคัญ</h6><div class="table-responsive"><table class="table table-sm table-bordered t-num"><thead class="table-light"><tr><th class="text-start">รายการ</th><th>n</th><th>ดีเยี่ยม (3)</th><th>ดี (2)</th><th>ผ่าน (1)</th><th>ไม่ผ่าน (0)</th><th>X̄</th><th>S.D.</th><th>แปลผล</th><th>ระดับดีขึ้นไป</th></tr></thead><tbody>' +
      levelDistRow('A ' + m.aLabel, ps.sums.map(function (s) { return s.A.level; })) +
      m.attrs.map(function (a, i) { return levelDistRow('คุณลักษณะ ' + a[1], ps.sums.map(function (s) { return s.attrs[i].score; })); }).join('') +
      m.comps.map(function (a, i) { return levelDistRow('สมรรถนะ ' + a[1], ps.sums.map(function (s) { return s.comps[i].score; })); }).join('') +
      '</tbody></table></div><div class="stat-note">เกณฑ์แปลผลค่าเฉลี่ย 2.50 ถึง 3.00 ดีเยี่ยม 1.50 ถึง 2.49 ดี 1.00 ถึง 1.49 ผ่าน ต่ำกว่า 1.00 ไม่ผ่าน ด้าน A รวมผลเบื้องต้นจากระบบหากครูยังไม่ยืนยัน</div></div>';

    // วิเคราะห์ข้อสอบ
    var ia = ps.items;
    h += '<div class="stat-sec"><h6>7. การวิเคราะห์ข้อสอบรายข้อ</h6>' +
      (ia.n ? '<div class="small mb-2">ผู้สอบ ' + ia.n + ' คน แบ่งกลุ่มสูงกลุ่มต่ำ ' + (ia.method === '27%' ? '27%' : 'ครึ่งหนึ่ง (ผู้สอบน้อยกว่า 20 คน)') + ' กลุ่มละ ' + ia.g + ' คน' +
        (ia.n < 30 ? ' <span class="text-warning-emphasis">จำนวนผู้สอบน้อย ค่าที่ได้ใช้ประกอบการพิจารณาเบื้องต้น</span>' : '') + '</div>' +
        '<div class="chart-box mb-3"><canvas id="chItem"></canvas></div>' +
        '<div class="table-responsive"><table class="table table-sm table-bordered t-num align-middle"><thead class="table-light"><tr><th>ข้อ</th><th>ค่าความยาก (p)</th><th>แปลผล</th><th>R<sub>U</sub></th><th>R<sub>L</sub></th><th>อำนาจจำแนก (r)</th><th>แปลผล</th><th>ก</th><th>ข</th><th>ค</th><th>ง</th><th>ไม่ตอบ</th><th>สรุป</th></tr></thead><tbody>' +
        ia.items.map(function (it) {
          return '<tr><td>' + it.no + '</td><td>' + f2(it.p) + '</td><td>' + it.pText + '</td><td>' + it.ru + '</td><td>' + it.rl + '</td><td>' + f2(it.r) + '</td><td>' + it.rText + '</td>' +
            it.options.map(function (o) {
              var cls = o.key ? 'table-success fw-semibold' : (o.ok === false ? 'table-warning' : '');
              return '<td class="' + cls + '" title="กลุ่มสูง ' + f2(o.pU) + ' กลุ่มต่ำ ' + f2(o.pL) + '">' + f2(o.pct, 0) + '%' + (o.key ? ' *' : '') + '</td>';
            }).join('') + '<td>' + it.omit + '</td><td>' + badgeQ(it.quality) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="stat-note">* คือตัวเลือกที่ถูก ช่องสีเหลืองคือตัวลวงที่ยังไม่ทำหน้าที่ (มีผู้เลือกน้อยกว่า 5% หรือกลุ่มสูงเลือกมากกว่ากลุ่มต่ำ) ' +
        'เกณฑ์ค่าความยาก 0.81 ถึง 1.00 ง่ายมาก 0.61 ถึง 0.80 ค่อนข้างง่าย 0.40 ถึง 0.60 ปานกลาง 0.20 ถึง 0.39 ค่อนข้างยาก ต่ำกว่า 0.20 ยากมาก ' +
        'เกณฑ์อำนาจจำแนก 0.40 ขึ้นไป ดีมาก 0.30 ถึง 0.39 ดี 0.20 ถึง 0.29 พอใช้ ต่ำกว่า 0.20 ควรปรับปรุง ข้อสอบที่ใช้ได้มีค่า p 0.20 ถึง 0.80 และ r ตั้งแต่ 0.20 ขึ้นไป ' +
        'ค่า KR-20 ' + (ps.kr20 === null ? 'คำนวณไม่ได้' : f2(ps.kr20) + ' (' + S.krLabel(ps.kr20) + ')') + ' แบบทดสอบในชั้นเรียนควรมีค่าตั้งแต่ 0.70 ขึ้นไป</div>'
        : '<div class="text-muted">ยังไม่มีผลแบบทดสอบ</div>') + '</div>';

    // E1/E2
    h += '<div class="stat-sec"><h6>8. ประสิทธิภาพของกระบวนการและผลลัพธ์ (E1/E2)</h6>' +
      (e1.n ? '<table class="table table-sm table-bordered t-num" style="max-width:640px"><thead class="table-light"><tr><th class="text-start">รายการ</th><th>n</th><th>ร้อยละเฉลี่ย</th><th>S.D.</th></tr></thead><tbody>' +
        '<tr><td class="text-start">E1 คะแนนระหว่างเรียน (ใบงานรายบุคคลและงานกลุ่ม)</td><td>' + e1.n + '</td><td>' + f2(e1.mean) + '</td><td>' + f2(e1.sd) + '</td></tr>' +
        '<tr><td class="text-start">E2 คะแนนแบบทดสอบหลังเรียน</td><td>' + e2.n + '</td><td>' + f2(e2.mean) + '</td><td>' + f2(e2.sd) + '</td></tr></tbody></table>' +
        '<div class="small">E1/E2 = ' + f2(e1.mean) + '/' + f2(e2.mean) + ' ' + (e1.mean >= 80 && e2.mean >= 80 ? 'เป็นไปตามเกณฑ์ 80/80' : 'ยังไม่ถึงเกณฑ์ 80/80') + '</div>'
        : '<div class="text-muted small">ต้องมีนักเรียนที่มีทั้งคะแนนแบบทดสอบและคะแนนระหว่างเรียนที่ประเมินครบทุกเกณฑ์</div>') +
      '<div class="stat-note mt-1">E1 = ค่าเฉลี่ยของร้อยละคะแนนระหว่างเรียนรายบุคคล E2 = ค่าเฉลี่ยของร้อยละคะแนนแบบทดสอบ ใช้เกณฑ์ 80/80 ตามแนวทางการหาประสิทธิภาพสื่อและกิจกรรมการเรียนรู้ ปรับเป็น 75/75 ได้ตามบริบท</div></div>';

    // เปรียบเทียบ 3 แผน
    var cmp = L.plans.map(function (pl) { var x = planStats(pl.id); return { pl: pl, x: x }; });
    h += '<div class="stat-sec"><h6>9. เปรียบเทียบผลทั้ง 3 แผน</h6><div class="row g-3"><div class="col-lg-6"><div class="chart-box"><canvas id="chCmp"></canvas></div></div><div class="col-lg-6"><div class="table-responsive"><table class="table table-sm table-bordered t-num"><thead class="table-light"><tr><th>แผน</th><th>N</th><th>X̄</th><th>S.D.</th><th>ร้อยละ X̄</th><th>KR-20</th><th>ผ่านแบบทดสอบ</th><th>ผ่านใบงาน</th><th>ผ่านงานกลุ่ม</th></tr></thead><tbody>' +
      cmp.map(function (c) {
        var t = c.x.test, cc = c.x.cnt;
        var pp = function (a) { return a[1] ? f2(pct(a[0], a[1]), 1) + '%' : '-'; };
        return '<tr><td>' + c.pl.no + '</td><td>' + (t.n || 0) + '</td><td>' + f2(t.mean) + '</td><td>' + f2(t.sd) + '</td><td>' + (t.n ? f2(t.pctMean, 1) : '-') + '</td><td>' + (c.x.kr20 === null ? '-' : f2(c.x.kr20)) + '</td><td>' + pp(cc.test) + '</td><td>' + pp(cc.indiv) + '</td><td>' + pp(cc.group) + '</td></tr>';
      }).join('') + '</tbody></table></div></div></div></div>';

    // นักเรียนที่ต้องซ่อมเสริม
    var remed = ps.sums.filter(function (s) { return s.failCount > 0; });
    h += '<div class="stat-sec"><h6>10. นักเรียนที่ต้องซ่อมเสริม (' + remed.length + ' คน)</h6>' +
      (remed.length ? '<table class="table table-sm table-bordered"><thead class="table-light"><tr><th>รหัส</th><th>ชื่อ สกุล</th><th>ชั้น</th><th>ด้านที่ยังไม่ผ่าน</th></tr></thead><tbody>' +
        remed.map(function (s) {
          var miss = [];
          if (s.test && Number(s.test.final) < 7) miss.push('แบบทดสอบ ' + s.test.final + '/10');
          if (s.indiv && s.indiv.status !== 'pending' && Number(s.indiv.final) < K.passScore(pid, m.indiv)) miss.push('ใบงานรายบุคคล ' + s.indiv.final + '/' + s.indiv.max);
          if (s.group && s.group.status !== 'pending' && Number(s.group.final) < K.passScore(pid, m.group)) miss.push('งานกลุ่ม ' + s.group.final + '/' + s.group.max);
          if (s.A.pass === false) miss.push('ด้าน A');
          if (s.attrSum.pass === false) miss.push('คุณลักษณะ');
          if (s.compSum.pass === false) miss.push('สมรรถนะ');
          return '<tr><td>' + esc(s.st.student_id) + '</td><td>' + esc(s.st.first_name + ' ' + s.st.last_name) + '</td><td>' + esc(s.st['class']) + '</td><td>' + esc(miss.join(', ')) + '</td></tr>';
        }).join('') + '</tbody></table>' : '<div class="text-muted small">ไม่มีนักเรียนที่ต้องซ่อมเสริมจากข้อมูลที่ประเมินแล้ว</div>') + '</div>';

    $('#statBox').innerHTML = h;
    $('#inpTarget').addEventListener('change', function (e) { localStorage.setItem('kt6_target', e.target.value); renderStats(); });
    $('#btnItemCsv').addEventListener('click', function () { exportItemCsv(ps); });
    drawCharts(ps, cmp);
  }

  function skewText(s) { return Math.abs(s) < 0.5 ? '(ใกล้สมมาตร)' : s > 0 ? '(เบ้ขวา)' : '(เบ้ซ้าย)'; }
  function badgeQ(q) { return q === 'ใช้ได้' ? '<span class="badge bg-success">ใช้ได้</span>' : q === '-' ? '-' : '<span class="badge ' + (q === 'ต้องแก้ไข' ? 'bg-danger' : 'bg-warning text-dark') + '">' + q + '</span>'; }

  /** ข้อความสรุปสำหรับบันทึกหลังการจัดการเรียนรู้ */
  function summaryText(ps, passN, passPct, tg, e1, e2) {
    var S = window.STATS, d = ps.test;
    if (!d.n) return '<p class="text-muted mb-0">ยังไม่มีข้อมูลแบบทดสอบในแผนนี้</p>';
    var t = '<p class="mb-2">นักเรียนทำแบบทดสอบ ' + d.n + ' คน มีคะแนนเฉลี่ย ' + f2(d.mean) + ' คะแนน จากคะแนนเต็ม 10 คะแนน (S.D. = ' + f2(d.sd) + ') คิดเป็นร้อยละ ' + f2(d.pctMean) +
      ' อยู่ในระดับ' + S.pctLabel(d.pctMean) + ' มีนักเรียนผ่านเกณฑ์ร้อยละ 70 จำนวน ' + passN + ' คน คิดเป็นร้อยละ ' + f2(passPct) +
      (passPct >= tg ? ' ซึ่งบรรลุเป้าหมายที่กำหนดไว้ร้อยละ ' + tg : ' ซึ่งต่ำกว่าเป้าหมายที่กำหนดไว้ร้อยละ ' + tg) + '</p>';
    var hard = ps.items.items.filter(function (it) { return it.p < 0.5; }).map(function (it) { return it.no; });
    var weak = ps.items.items.filter(function (it) { return it.quality !== 'ใช้ได้' && it.quality !== '-'; }).map(function (it) { return it.no; });
    if (hard.length) t += '<p class="mb-2">ข้อที่นักเรียนตอบถูกไม่ถึงครึ่ง ได้แก่ ข้อ ' + hard.join(', ') + ' ควรทบทวนเนื้อหาที่เกี่ยวข้องและจัดกิจกรรมซ่อมเสริม</p>';
    if (ps.items.n >= 10 && weak.length) t += '<p class="mb-2">ข้อสอบที่ค่าความยากหรืออำนาจจำแนกยังไม่อยู่ในเกณฑ์ ได้แก่ ข้อ ' + weak.join(', ') + ' ควรพิจารณาปรับปรุงก่อนนำไปใช้ครั้งต่อไป</p>';
    if (ps.kr20 !== null) t += '<p class="mb-2">แบบทดสอบมีค่าความเชื่อมั่น (KR-20) เท่ากับ ' + f2(ps.kr20) + ' อยู่ในระดับ' + S.krLabel(ps.kr20) + '</p>';
    if (e1.n) t += '<p class="mb-0">ประสิทธิภาพของกระบวนการต่อผลลัพธ์ E1/E2 เท่ากับ ' + f2(e1.mean) + '/' + f2(e2.mean) + (e1.mean >= 80 && e2.mean >= 80 ? ' เป็นไปตามเกณฑ์ 80/80' : ' ยังไม่ถึงเกณฑ์ 80/80') + '</p>';
    return t;
  }

  function drawCharts(ps, cmp) {
    if (!window.Chart) return;
    Object.keys(charts).forEach(function (k) { if (charts[k]) charts[k].destroy(); });
    charts = {};
    var font = { family: 'Sarabun' };
    Chart.defaults.font.family = 'Sarabun';
    var el = document.getElementById('chHist');
    if (el) {
      charts.hist = new Chart(el, {
        type: 'bar',
        data: { labels: ps.freq.map(function (r) { return r.score; }), datasets: [{ label: 'จำนวนนักเรียน', data: ps.freq.map(function (r) { return r.f; }),
          backgroundColor: ps.freq.map(function (r) { return r.score >= 7 ? 'rgba(34,197,94,.7)' : 'rgba(96,165,250,.7)'; }) }] },
        options: { maintainAspectRatio: false, plugins: { legend: { display: false }, title: { display: true, text: 'คะแนนแบบทดสอบ (สีเขียว = ผ่านเกณฑ์ 7 คะแนน)', font: font } },
          scales: { x: { title: { display: true, text: 'คะแนน' } }, y: { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: 'จำนวนนักเรียน (คน)' } } } }
      });
    }
    el = document.getElementById('chItem');
    if (el && ps.items.n) {
      charts.item = new Chart(el, {
        type: 'bar',
        data: { labels: ps.items.items.map(function (i) { return 'ข้อ ' + i.no; }), datasets: [
          { label: 'ค่าความยาก (p)', data: ps.items.items.map(function (i) { return window.STATS.round(i.p); }), backgroundColor: 'rgba(59,130,246,.75)' },
          { label: 'อำนาจจำแนก (r)', data: ps.items.items.map(function (i) { return window.STATS.round(i.r); }), backgroundColor: 'rgba(245,197,66,.85)' }] },
        options: { maintainAspectRatio: false, plugins: { title: { display: true, text: 'ค่าความยากและอำนาจจำแนกรายข้อ (เกณฑ์ p 0.20 ถึง 0.80, r ตั้งแต่ 0.20)', font: font } },
          scales: { y: { min: -0.2, max: 1, title: { display: true, text: 'ค่าดัชนี' } } } }
      });
    }
    el = document.getElementById('chCmp');
    if (el) {
      charts.cmp = new Chart(el, {
        type: 'bar',
        data: { labels: cmp.map(function (c) { return 'แผนที่ ' + c.pl.no; }), datasets: [
          { label: 'ร้อยละของค่าเฉลี่ยแบบทดสอบ', data: cmp.map(function (c) { return c.x.test.n ? window.STATS.round(c.x.test.pctMean, 1) : null; }), backgroundColor: 'rgba(59,130,246,.75)' },
          { label: 'ร้อยละนักเรียนที่ผ่านเกณฑ์', data: cmp.map(function (c) { return c.x.cnt.test[1] ? window.STATS.round(pct(c.x.cnt.test[0], c.x.cnt.test[1]), 1) : null; }), backgroundColor: 'rgba(34,197,94,.75)' }] },
        options: { maintainAspectRatio: false, plugins: { title: { display: true, text: 'เปรียบเทียบผลแบบทดสอบ 3 แผน', font: font } }, scales: { y: { beginAtZero: true, max: 100, title: { display: true, text: 'ร้อยละ' } } } }
      });
    }
  }

  function exportItemCsv(ps) {
    var head = ['ข้อ', 'ค่าความยาก p', 'แปลผล p', 'RU', 'RL', 'อำนาจจำแนก r', 'แปลผล r', 'ร้อยละเลือก ก', 'ร้อยละเลือก ข', 'ร้อยละเลือก ค', 'ร้อยละเลือก ง', 'ตัวเลือกที่ถูก', 'ไม่ตอบ', 'สรุป'];
    var rows = ps.items.items.map(function (it) {
      return [it.no, f2(it.p), it.pText, it.ru, it.rl, f2(it.r), it.rText].concat(it.options.map(function (o) { return f2(o.pct, 1); }))
        .concat([it.key === null ? '' : 'กขคง'[it.key], it.omit, it.quality]);
    });
    rows.push([]);
    rows.push(['N', ps.items.n, 'กลุ่มสูงกลุ่มต่ำ', ps.items.method, 'กลุ่มละ', ps.items.g]);
    rows.push(['ค่าเฉลี่ย', f2(ps.test.mean), 'S.D.', f2(ps.test.sd), 'KR-20', ps.kr20 === null ? '' : f2(ps.kr20)]);
    var csv = '﻿' + [head].concat(rows).map(function (r) { return r.map(function (c) { c = String(c == null ? '' : c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\r\n');
    var clsTag = state.cls ? '_class' + state.cls.replace(/[^\d]+/g, '-').replace(/^-|-$/g, '') : '_all';
    K.download('kuntongp6_item_analysis_plan' + K.plan(state.plan).no + clsTag + '.csv', csv, 'text/csv');
  }

  /* ---------------- นำเข้าและส่งออก ---------------- */
  function importRoster() {
    var txt = $('#txtRoster').value.trim();
    if (!txt) return toast('warning', 'ยังไม่มีข้อมูลรายชื่อ');
    var rows = txt.split(/\r?\n/).map(function (line) {
      var cols = line.indexOf('\t') >= 0 ? line.split('\t') : line.split(',');
      return cols.map(function (c) { return c.replace(/^"|"$/g, '').trim(); });
    }).filter(function (r) { return r[0]; });
    call({ action: 'importStudents', rows: rows }).then(function (r) {
      bootstrap.Modal.getOrCreateInstance($('#mRoster')).hide();
      toast('success', 'นำเข้ารายชื่อแล้ว', 'เพิ่มใหม่ ' + r.added + ' คน ปรับปรุง ' + r.updated + ' คน');
      load(true);
    }).catch(function (err) { toast('error', 'นำเข้าไม่สำเร็จ', err.message); });
  }

  function importOffline(e) {
    var files = Array.prototype.slice.call(e.target.files || []);
    if (!files.length) return;
    Promise.all(files.map(function (f) {
      return new Promise(function (res) {
        var rd = new FileReader();
        rd.onload = function () { try { res(JSON.parse(rd.result)); } catch (err) { res(null); } };
        rd.readAsText(f, 'utf-8');
      });
    })).then(function (arr) {
      var records = [];
      arr.forEach(function (d) { if (d && d.records) records = records.concat(d.records); });
      if (!records.length) throw new Error('ไม่พบข้อมูลผลงานในไฟล์ที่เลือก');
      return call({ action: 'importOffline', records: records });
    }).then(function (r) {
      var bad = r.results.filter(function (x) { return !x.ok; });
      toast(bad.length ? 'warning' : 'success', 'นำเข้าและประเมินผลแล้ว ' + r.imported + ' รายการ', bad.length ? 'ไม่สำเร็จ ' + bad.length + ' รายการ: ' + bad.map(function (b) { return b.student_id + ' ' + b.msg; }).join(', ') : '');
      load(true);
    }).catch(function (err) { toast('error', 'นำเข้าไม่สำเร็จ', err.message); })
      .finally(function () { e.target.value = ''; });
  }

  function exportCsv() {
    var pid = state.plan, m = K.PLAN_META[pid], p = K.plan(pid);
    var head = ['รหัสนักเรียน', 'ชื่อ', 'สกุล', 'ชั้น', 'กลุ่ม', 'แบบทดสอบ (10)', 'ผลแบบทดสอบ', 'ใบงานรายบุคคล', 'ระดับใบงาน', 'งานกลุ่ม', 'ระดับงานกลุ่ม',
      'A พฤติกรรม 1', 'A พฤติกรรม 2', 'A พฤติกรรม 3', 'ระดับ A']
      .concat(m.attrs.map(function (a) { return 'คุณลักษณะ ' + a[1]; })).concat(['ระดับคุณลักษณะ'])
      .concat(m.comps.map(function (a) { return 'สมรรถนะ ' + a[1]; })).concat(['ระดับสมรรถนะ', 'ผ่าน (จาก 6 ด้าน)']);
    var rows = studentList().map(function (st) {
      var g = groupOf(st.student_id, pid);
      var s = K.summarize(dataFor(st.student_id), pid, st.student_id, g, st['class']);
      var sc = function (x) { return x ? x.final + '/' + x.max : ''; };
      return [st.student_id, st.first_name, st.last_name, st['class'], g,
        s.test ? s.test.final : '', s.test ? (Number(s.test.final) >= 7 ? 'ผ่าน' : 'ไม่ผ่าน') : '',
        sc(s.indiv), s.indiv ? s.indiv.level : '', sc(s.group), s.group ? s.group.level : '']
        .concat(s.A.behaviors.map(function (b) { return b.v === null ? '' : b.v; })).concat([s.A.label])
        .concat(s.attrs.map(function (a) { return a.score === null ? '' : a.score; })).concat([s.attrSum.level])
        .concat(s.comps.map(function (a) { return a.score === null ? '' : a.score; })).concat([s.compSum.level, s.passCount]);
    });
    var csv = '﻿' + [head].concat(rows).map(function (r) {
      return r.map(function (c) { c = String(c == null ? '' : c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(',');
    }).join('\r\n');
    var clsTag = state.cls ? '_class' + state.cls.replace(/[^\d]+/g, '-').replace(/^-|-$/g, '') : '_all';
    K.download('kuntongp6_plan' + p.no + clsTag + '.csv', csv, 'text/csv');
  }

  // เปิดให้โมดูลบันทึกหลังสอนใช้ข้อมูลชุดเดียวกัน
  window.KTT = { state: state, planStats: planStats, studentList: studentList, groupOf: groupOf, dataFor: dataFor, toast: toast };

  document.addEventListener('DOMContentLoaded', init);
})();
