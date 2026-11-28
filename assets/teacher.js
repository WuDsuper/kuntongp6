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
    var head = '<thead class="sticky-top-2"><tr><th rowspan="2">ที่</th><th rowspan="2">รหัส</th><th rowspan="2">ชื่อ สกุล</th><th rowspan="2">ชั้น</th><th rowspan="2">กลุ่ม</th>' +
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

  /* ---------------- สถิติ ---------------- */
  function renderStats() {
    var pid = state.plan, m = K.PLAN_META[pid];
    var list = studentList();
    var n = list.length;
    var cnt = { test: [0, 0], indiv: [0, 0], group: [0, 0], A: [0, 0], attr: [0, 0], comp: [0, 0] };
    var testSum = 0, testN = 0;
    list.forEach(function (st) {
      var s = K.summarize(dataFor(st.student_id), pid, st.student_id, groupOf(st.student_id, pid), st['class']);
      tally(cnt.test, s.test ? Number(s.test.final) >= 7 : null);
      if (s.test) { testSum += Number(s.test.final); testN++; }
      tally(cnt.indiv, s.indiv && s.indiv.status !== 'pending' ? Number(s.indiv.final) >= K.passScore(pid, m.indiv) : null);
      tally(cnt.group, s.group && s.group.status !== 'pending' ? Number(s.group.final) >= K.passScore(pid, m.group) : null);
      tally(cnt.A, s.A.pass);
      tally(cnt.attr, s.attrSum.pass);
      tally(cnt.comp, s.compSum.pass);
    });
    var row = function (label, c) {
      var pct = c[1] ? Math.round(c[0] * 100 / c[1]) : 0;
      return '<tr><td>' + label + '</td><td class="text-center">' + c[1] + '/' + n + '</td><td class="text-center">' + c[0] + '</td><td style="width:35%"><div class="bar"><span style="width:' + pct + '%"></span></div></td><td class="text-center fw-semibold">' + (c[1] ? pct + '%' : '-') + '</td></tr>';
    };
    $('#statBox').innerHTML = '<h5>แผนที่ ' + K.plan(pid).no + ' ' + esc(K.plan(pid).title) + (state.cls ? ' ชั้น ' + esc(state.cls) : ' ทุกชั้น') + '</h5>' +
      '<p class="mb-2">นักเรียนทั้งหมด ' + n + ' คน คะแนนแบบทดสอบเฉลี่ย ' + (testN ? (testSum / testN).toFixed(2) : '-') + ' จาก 10</p>' +
      '<table class="table table-sm align-middle"><thead class="table-light"><tr><th>จุดประสงค์และสิ่งที่วัด</th><th class="text-center">ได้รับการประเมิน</th><th class="text-center">ผ่านเกณฑ์</th><th></th><th class="text-center">ร้อยละที่ผ่าน</th></tr></thead><tbody>' +
      row('K แบบทดสอบ (ร้อยละ 70)', cnt.test) + row('K ใบงานรายบุคคล', cnt.indiv) + row('P งานกลุ่ม (ระดับดีขึ้นไป)', cnt.group) +
      row('A ' + esc(m.aLabel), cnt.A) + row('คุณลักษณะอันพึงประสงค์ (ระดับดีขึ้นไป)', cnt.attr) + row('สมรรถนะสำคัญ (ระดับดีขึ้นไป)', cnt.comp) +
      '</tbody></table><div class="small text-muted">ใช้ข้อมูลนี้ประกอบบันทึกหลังการจัดการเรียนรู้ และวางแผนซ่อมเสริมผู้เรียนที่ยังไม่ผ่านเกณฑ์</div>';
  }
  function tally(c, v) { if (v === null || v === undefined) return; c[1]++; if (v) c[0]++; }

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

  document.addEventListener('DOMContentLoaded', init);
})();
