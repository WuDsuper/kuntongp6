/* หน้านักเรียน */
(function () {
  var K = window.KT, L = K.L, CFG = K.CFG, esc = K.esc;
  var SKEY = 'kt6_student';
  var state = { student: null, data: { submissions: [], assessments: [], groups: {} }, plan: 'p1', lastSig: '' };
  var $ = function (s, r) { return (r || document).querySelector(s); };

  function toast(icon, title, text) {
    if (window.Swal) return Swal.fire({ icon: icon, title: title, text: text || '', confirmButtonText: 'ตกลง' });
    alert(title + (text ? '\n' + text : ''));
  }

  /* ---------------- เริ่มต้น ---------------- */
  function init() {
    $('#classList').innerHTML = (CFG.CLASSES || []).map(function (c) { return '<option value="' + esc(c) + '">'; }).join('');
    if (!K.online()) $('#offlineBar').classList.remove('d-none');
    else K.api({ action: 'config' }).then(function (r) {
      if (r.ok) $('#schoolName').textContent = r.school || '';
      if (r.ok && !r.version) oldBackend();
    }).catch(function () {});

    $('#loginForm').addEventListener('submit', onLogin);
    setupLookup();
    $('#btnLogout').addEventListener('click', logout);
    $('#btnRefresh').addEventListener('click', function () { refresh(true); });
    $('#btnExport').addEventListener('click', function () {
      var n = K.exportQueue(state.student);
      if (!n) toast('info', 'ไม่มีงานค้างในเครื่อง', K.online() ? 'งานทั้งหมดส่งเข้าระบบแล้ว' : 'ยังไม่ได้บันทึกงานใด');
    });

    try { state.student = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { state.student = null; }
    if (state.student) enterApp(true);
  }

  /* ---------------- ค้นหาชื่อจากรหัสนักเรียน ---------------- */
  var lk = { seq: 0, timer: null, found: null, register: false };

  function setupLookup() {
    var inp = $('#inpSid');
    if (!K.online()) { showRegister('โหมดออฟไลน์ กรอกชื่อ สกุล และชั้นด้วยตนเอง'); return; }
    inp.addEventListener('input', function () {
      clearTimeout(lk.timer);
      resetLookup();
      if (inp.value.trim().length >= 3) lk.timer = setTimeout(lookup, 700);
    });
    $('#btnFind').addEventListener('click', lookup);
  }

  function resetLookup() {
    lk.found = null;
    $('#foundCard').classList.add('d-none');
    if (!lk.register) $('#btnEnter').disabled = true;
    setMsg('พิมพ์รหัสนักเรียน ระบบจะแสดงชื่อให้อัตโนมัติ', 'text-muted');
  }

  function setMsg(t, cls) { var m = $('#lookupMsg'); m.className = 'small mb-2 ' + (cls || 'text-muted'); m.textContent = t; }

  function showRegister(msg) {
    lk.register = true;
    $('#regFields').classList.remove('d-none');
    $('#btnEnter').disabled = false;
    if (msg) setMsg(msg, 'text-warning-emphasis');
  }

  function lookup() {
    var id = $('#inpSid').value.trim();
    if (!id) return;
    var my = ++lk.seq;
    setMsg('กำลังค้นหา...', 'text-muted');
    K.api({ action: 'lookup', student_id: id }).then(function (r) {
      if (my !== lk.seq) return;
      if (!r.ok) {
        // เว็บแอปเวอร์ชันเก่ายังไม่มีคำสั่งค้นหา ให้กรอกชื่อเองไปก่อน
        if (/ไม่รู้จักคำสั่ง/.test(r.msg || '')) return oldBackend();
        return setMsg(r.msg, 'text-danger');
      }
      if (r.found) {
        lk.found = r.student;
        lk.register = false;
        $('#regFields').classList.add('d-none');
        $('#fName').textContent = r.student.first_name + ' ' + r.student.last_name;
        $('#fClass').textContent = 'รหัส ' + r.student.student_id + (r.student['class'] ? ' ชั้น ' + r.student['class'] : '');
        $('#foundCard').classList.remove('d-none');
        setMsg('ถ้าเป็นชื่อของนักเรียน กดปุ่มเข้าเรียนได้เลย', 'text-success');
        $('#btnEnter').disabled = false;
        $('#btnEnter').focus();
      } else if (r.allowRegister) {
        // ยังไม่แสดงช่องลงทะเบียนทันที เพราะนักเรียนอาจพิมพ์รหัสยังไม่ครบ
        $('#regFields').classList.add('d-none');
        lk.register = false;
        $('#btnEnter').disabled = true;
        var m = $('#lookupMsg');
        m.className = 'small mb-2 text-danger';
        m.innerHTML = 'ไม่พบรหัส ' + esc(id) + ' ในรายชื่อ ตรวจสอบรหัสอีกครั้ง หรือ <a href="#" id="lnkReg">ลงทะเบียนเป็นนักเรียนใหม่</a>';
        $('#lnkReg').addEventListener('click', function (ev) { ev.preventDefault(); showRegister('กรอกชื่อ สกุล และชั้น แล้วกดเข้าเรียน'); });
      } else {
        lk.register = false;
        $('#regFields').classList.add('d-none');
        $('#btnEnter').disabled = true;
        setMsg('ไม่พบรหัสนักเรียนนี้ในรายชื่อ กรุณาตรวจสอบรหัสหรือติดต่อครู', 'text-danger');
      }
    }).catch(function () {
      if (my !== lk.seq) return;
      showRegister('เชื่อมต่อระบบไม่ได้ กรอกชื่อ สกุล และชั้น งานจะบันทึกไว้ในเครื่องก่อน');
    });
  }

  /** เว็บแอป Apps Script ยังเป็นเวอร์ชันเก่าที่ยังไม่มีคำสั่งค้นหาชื่อ */
  function oldBackend() {
    if (window.console) console.warn('Apps Script ยังเป็นเวอร์ชันเก่า ต้องเผยแพร่ Code.gs เวอร์ชันใหม่');
    showRegister('ระบบยังดึงชื่ออัตโนมัติไม่ได้ เพราะ Apps Script ยังเป็นเวอร์ชันเก่า (แจ้งครู) ระหว่างนี้กรอกชื่อ สกุล และชั้น แล้วกดเข้าเรียน');
  }

  function onLogin(e) {
    e.preventDefault();
    var f = new FormData(e.target);
    var id = String(f.get('student_id') || '').trim();
    if (!id) return toast('warning', 'กรุณากรอกรหัสนักเรียน');
    // กดเข้าเรียนก่อนระบบค้นหาเสร็จ ให้ค้นหาก่อน
    if (K.online() && !lk.found && !lk.register) { clearTimeout(lk.timer); return lookup(); }
    var st = lk.found ? {
      student_id: id, first_name: lk.found.first_name, last_name: lk.found.last_name, 'class': lk.found['class']
    } : {
      student_id: id,
      first_name: String(f.get('first_name') || '').trim(),
      last_name: String(f.get('last_name') || '').trim(),
      'class': String(f.get('class') || '').trim()
    };
    if (!lk.found && (!st.first_name || !st.last_name || !st['class'])) return toast('warning', 'กรุณากรอกชื่อ สกุล และชั้นให้ครบ');
    if (!K.online()) {
      state.student = st;
      localStorage.setItem(SKEY, JSON.stringify(st));
      return enterApp();
    }
    var btn = $('#btnEnter');
    btn.disabled = true; btn.textContent = 'กำลังเข้าสู่บทเรียน...';
    K.api({ action: 'login', student: st }).then(function (r) {
      if (!r.ok) {
        if (r.needRegister) { showRegister(r.msg); return; }
        throw new Error(r.msg);
      }
      state.student = r.student;
      localStorage.setItem(SKEY, JSON.stringify(r.student));
      applySummary(r.summary);
      enterApp();
    }).catch(function (err) {
      if (err.message === 'OFFLINE' || /fetch|network|HTTP/i.test(err.message)) {
        if (!st.first_name) return toast('error', 'เชื่อมต่อระบบไม่ได้', 'กรุณาลองใหม่อีกครั้ง');
        state.student = st;
        localStorage.setItem(SKEY, JSON.stringify(st));
        toast('warning', 'เชื่อมต่อระบบไม่ได้', 'จะบันทึกงานไว้ในเครื่องก่อน และส่งอัตโนมัติเมื่อเชื่อมต่อได้');
        enterApp();
      } else toast('error', 'เข้าเรียนไม่สำเร็จ', err.message);
    }).finally(function () { btn.disabled = false; btn.textContent = 'เข้าเรียน'; });
  }

  function logout() {
    localStorage.removeItem(SKEY);
    state.student = null;
    location.reload();
  }

  function enterApp(restore) {
    var st = state.student;
    $('#loginView').classList.add('d-none');
    $('#appView').classList.remove('d-none');
    $('#userBox').classList.remove('d-none');
    $('#uName').textContent = st.first_name + ' ' + st.last_name;
    $('#uMeta').textContent = 'รหัส ' + st.student_id + ' ชั้น ' + st['class'];
    renderPills();
    renderPlan(state.plan);
    if (restore || !state.lastSig) refresh(false);
    else renderSummary();
    syncQueue();
    setInterval(function () { if (document.visibilityState === 'visible') { refresh(false); syncQueue(); } }, (CFG.STUDENT_REFRESH_SEC || 20) * 1000);
  }

  /* ---------------- ข้อมูลผลประเมิน ---------------- */
  function applySummary(sum) {
    if (!sum) return;
    state.data = { submissions: sum.submissions || [], assessments: sum.assessments || [], groups: sum.groups || {} };
    $('#sumTime').textContent = 'อัปเดต ' + K.fmtTime(sum.at || new Date());
  }

  function refresh(manual) {
    if (!K.online()) { setSync(false, 'โหมดออฟไลน์ บันทึกในเครื่อง'); renderSummary(); renderResults(); return; }
    K.api({ action: 'mySummary', student: state.student }).then(function (r) {
      if (!r.ok) throw new Error(r.msg);
      var sig = JSON.stringify([r.summary.submissions.map(function (s) { return [s.key, s.final, s.status, s.teacher]; }), r.summary.assessments, r.summary.groups]);
      applySummary(r.summary);
      setSync(true, 'เชื่อมต่อแล้ว ผลประเมินอัปเดตอัตโนมัติ');
      if (sig !== state.lastSig) {
        var first = !state.lastSig;
        state.lastSig = sig;
        renderSummary();
        renderResults();
        if (first) prefillForms();
        else if (!manual) flashSummary();
      } else if (manual) renderSummary();
    }).catch(function () { setSync(false, 'เชื่อมต่อไม่ได้ชั่วคราว งานจะเก็บไว้ในเครื่อง'); renderSummary(); });
  }

  function setSync(on, text) {
    $('#syncDot').className = 'status-dot ' + (on ? 'on' : 'off');
    $('#syncText').textContent = text;
  }
  function flashSummary() {
    var box = $('#mySummary');
    box.style.transition = 'background .6s'; box.style.background = '#fef9c3';
    setTimeout(function () { box.style.background = ''; }, 900);
  }

  /* ---------------- แท็บแผน ---------------- */
  function renderPills() {
    $('#planPills').innerHTML = L.plans.map(function (p) {
      return '<div class="col-md-4"><div class="card kt-card plan-pill p-3 h-100' + (p.id === state.plan ? ' active' : '') + '" data-plan="' + p.id + '">' +
        '<div class="d-flex gap-3 align-items-center"><span class="plan-no">' + p.no + '</span>' +
        '<div><div class="small text-muted">แผนที่ ' + p.no + '</div><div class="fw-semibold">' + esc(p.title) + '</div></div></div></div></div>';
    }).join('');
    document.querySelectorAll('.plan-pill').forEach(function (el) {
      el.addEventListener('click', function () { state.plan = el.dataset.plan; renderPills(); renderPlan(state.plan); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    });
  }

  function renderPlan(pid) {
    var p = K.plan(pid);
    var g = state.data.groups[pid] || localGroup(pid) || '';
    var html = '<div class="card kt-card mb-4"><div class="card-body">' +
      '<h4 class="mb-1">แผนที่ ' + p.no + ' ' + esc(p.title) + '</h4><div class="text-muted mb-2">ตัวชี้วัด ' + esc(p.indicator) + '</div>' +
      '<div class="fw-semibold">เป้าหมายการเรียนรู้ของฉัน</div><ol class="mb-3">' + p.objectives.map(function (o) { return '<li>' + esc(o) + '</li>'; }).join('') + '</ol>' +
      '<div class="row g-2 align-items-end no-print"><div class="col-auto"><label class="form-label mb-0 small">กลุ่มของฉันในแผนนี้</label>' +
      '<select class="form-select" id="groupSel">' + '<option value="">เลือกกลุ่ม</option>' +
      [1, 2, 3, 4, 5, 6, 7, 8].map(function (n) { return '<option value="' + n + '"' + (Number(g) === n ? ' selected' : '') + '>กลุ่มที่ ' + n + '</option>'; }).join('') +
      '</select></div><div class="col small text-muted">เลือกกลุ่มก่อนทำงานกลุ่ม เพื่อให้คะแนนงานกลุ่มแสดงในผลประเมินของทุกคนในกลุ่ม</div></div>' +
      '</div></div>';

    html += '<div class="card kt-card mb-4"><div class="card-header">ใบความรู้</div><div class="card-body"><div class="accordion" id="accK">' +
      p.knowledge.map(function (k, i) {
        return '<div class="accordion-item"><h2 class="accordion-header"><button class="accordion-button' + (i ? ' collapsed' : '') + '" type="button" data-bs-toggle="collapse" data-bs-target="#k' + i + '">' + esc(k.title) + '</button></h2>' +
          '<div id="k' + i + '" class="accordion-collapse collapse' + (i ? '' : ' show') + '" data-bs-parent="#accK"><div class="accordion-body">' + knowledgeBody(k) + '</div></div></div>';
      }).join('') + '</div></div></div>';

    html += p.activities.map(function (a) {
      return '<div class="card kt-card mb-4" id="card-' + a.id + '"><div class="card-header d-flex justify-content-between align-items-center"><span>' + esc(a.title) + '</span>' +
        (a.group ? '<span class="badge bg-primary">งานกลุ่ม</span>' : '<span class="badge bg-info text-dark">รายบุคคล</span>') + '</div>' +
        '<div class="card-body"><form class="act-form" data-act="' + a.id + '" data-group="' + (a.group ? 1 : 0) + '">' +
        (a.intro ? '<p class="text-muted">' + esc(a.intro) + '</p>' : '') + buildForm(p, a) +
        '<div class="d-flex gap-2 mt-3 no-print"><button class="btn btn-primary" type="submit">ส่งงานและดูผลประเมิน</button></div></form>' +
        '<div class="result-box p-3 mt-3 d-none" id="res-' + a.id + '"></div></div></div>';
    }).join('');

    $('#planContent').innerHTML = html;
    $('#groupSel').addEventListener('change', onGroupChange);
    document.querySelectorAll('.act-form').forEach(function (f) { f.addEventListener('submit', onSubmit); });
    prefillForms();
    renderResults();
  }

  function knowledgeBody(k) {
    var h = k.html || '';
    if (k.rows) h += '<table class="table table-bordered k-table"><tbody>' + k.rows.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td></tr>'; }).join('') + '</tbody></table>';
    if (k.table) {
      h += '<div class="table-responsive"><table class="table table-bordered table-sm"><thead class="table-warning"><tr>' + k.table.head.map(function (x) { return '<th>' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        k.table.rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td' + (i === 0 ? ' class="fw-semibold"' : '') + '>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
    }
    if (k.question) h += '<div class="alert alert-info mb-0">คำถามนำทาง ' + esc(k.question) + '</div>';
    return h;
  }

  /* ---------------- ตัวสร้างฟอร์ม ---------------- */
  function sel(path, list, ph) {
    return '<select class="form-select" data-path="' + path + '"><option value="">' + (ph || 'เลือก') + '</option>' +
      L.options[list].map(function (o) { return '<option value="' + o.v + '">' + esc(o.t) + '</option>'; }).join('') + '</select>';
  }
  function inp(path, ph, type) { return '<input class="form-control" type="' + (type || 'text') + '" data-path="' + path + '" placeholder="' + esc(ph || '') + '">'; }
  function ta(path, ph) { return '<textarea class="form-control" data-path="' + path + '" placeholder="' + esc(ph || '') + '"></textarea>'; }
  function field(label, control) { return '<div class="mb-3"><label class="form-label fw-semibold">' + label + '</label>' + control + '</div>'; }

  function buildForm(p, a) {
    switch (a.type) {
      case 'test':
        return p.test.map(function (q, i) {
          return '<div class="q-card p-3 mb-2" id="q-' + p.id + '-' + i + '"><div class="fw-semibold mb-2">' + (i + 1) + '. ' + esc(q.q) + '</div>' +
            q.c.map(function (c, j) {
              var id = 'r' + p.id + i + '_' + j;
              return '<div class="form-check"><input class="form-check-input" type="radio" name="q' + p.id + i + '" id="' + id + '" value="' + j + '" data-path="answers.' + i + '">' +
                '<label class="form-check-label" for="' + id + '">' + 'กขคง'[j] + '. ' + esc(c) + '</label></div>';
            }).join('') + '</div>';
        }).join('');

      case 'timeline':
        // จัดเป็นแถวที่ยืดหยุ่น อ่านค่าที่เลือกได้ชัดทั้งบนมือถือและคอมพิวเตอร์
        return a.events.map(function (e, i) {
            return '<div class="ev-row py-2 border-bottom" data-ev="' + e.id + '"><div class="fw-semibold mb-1">' + (i + 1) + '. ' + esc(e.t) + '</div>' +
              '<div class="row g-2"><div class="col-4 col-md-2" data-c="year">' + inp('events.' + e.id + '.year', 'ปี พ.ศ.', 'number') + '</div>' +
              '<div class="col-8 col-md-5" data-c="period">' + sel('events.' + e.id + '.period', 'periods', 'เลือกช่วงเวลา') + '</div>' +
              '<div class="col-12 col-md-5" data-c="domain">' + sel('events.' + e.id + '.domain', 'domains', 'เลือกด้าน') + '</div></div></div>';
          }).join('') +
          '<div class="fw-semibold mt-3 mb-2">ข้อสรุปพัฒนาการแต่ละช่วง 1 ประโยค</div>' +
          L.options.periods.map(function (o) { return field(esc(o.t), ta('summaries.' + o.v, 'สรุปพัฒนาการเด่นของช่วงนี้')); }).join('');

      case 'periodSummary':
        return '<div class="fw-semibold mb-2">ตอนที่ 1 พัฒนาการสำคัญของแต่ละช่วง</div>' +
          L.options.periods.map(function (o) {
            return '<div class="row g-2 mb-2"><div class="col-md-3 fw-semibold pt-2">' + esc(o.t) + '</div><div class="col-md-6">' + ta('rows.' + o.v + '.text', 'พัฒนาการสำคัญ') + '</div><div class="col-md-3">' + sel('rows.' + o.v + '.domain', 'domains', 'ด้าน') + '</div></div>';
          }).join('') +
          '<div class="fw-semibold mt-3 mb-2">ตอนที่ 2 สะท้อนคุณค่า</div>' + field(esc(a.reflection), ta('reflect', 'ตอบพร้อมเหตุผล')) + field(esc(a.action), ta('action', 'สิ่งที่นักเรียนทำได้จริง'));

      case 'dossier':
        return field('บุคคลที่กลุ่มศึกษา', sel('person', 'persons')) +
          field('1. ชื่อและช่วงเวลา', inp('nameTime', 'พระนามหรือชื่อเต็ม และสมัยหรือรัชกาลที่มีบทบาท')) +
          field('2. ด้านของผลงาน', sel('field', 'personFields')) +
          field('3. ผลงานสำคัญ 3 ประการ', [0, 1, 2].map(function (i) { return '<div class="mb-1">' + inp('works.' + i, 'ผลงานประการที่ ' + (i + 1)) + '</div>'; }).join('')) +
          field('4. ประโยชน์ต่อปัจจุบัน', ta('benefit', 'ผลงานช่วยคนไทยในปัจจุบันอย่างไร ยกตัวอย่าง 2 ตัวอย่าง')) +
          field('5. แบบอย่างที่ควรเจริญรอย', ta('model', 'คุณสมบัติหรือการกระทำที่นักเรียนนำมาปฏิบัติได้')) +
          field('6. แหล่งอ้างอิง', [0, 1].map(function (i) { return '<div class="mb-1">' + inp('refs.' + i, 'แหล่งที่ ' + (i + 1) + ' เช่น ใบความรู้ 2.1 หรือชื่อเว็บไซต์') + '</div>'; }).join(''));

      case 'gallery':
        var rows = '';
        for (var i = 0; i < (a.rows || 6); i++) {
          rows += '<div class="py-2 border-bottom"><div class="fw-semibold mb-1">ท่านที่ ' + (i + 1) + '</div><div class="row g-2">' +
            '<div class="col-12 col-md-5">' + sel('rows.' + i + '.person', 'persons', 'เลือกบุคคลสำคัญ') + '</div>' +
            '<div class="col-12 col-md-3">' + sel('rows.' + i + '.field', 'personFields', 'เลือกด้าน') + '</div>' +
            '<div class="col-12 col-md-4">' + inp('rows.' + i + '.work', 'ผลงานที่น่าสนใจ') + '</div></div></div>';
        }
        return rows;

      case 'hero':
        return field('1. บุคคลสำคัญที่ฉันเลือก', sel('person', 'persons')) + field('ผลงานด้าน', sel('field', 'personFields')) +
          field('2. ผลงานสำคัญ 2 ประการ', inp('works.0', 'ผลงานประการที่ 1') + '<div class="mt-1">' + inp('works.1', 'ผลงานประการที่ 2') + '</div>') +
          field('3. ฉันภาคภูมิใจในผลงานนี้เพราะ', ta('proud', 'เหตุผลที่ภาคภูมิใจ')) +
          field('4. สิ่งที่ฉันจะนำมาปฏิบัติตามแบบอย่าง 2 ข้อ (ทำได้จริงในชีวิตประจำวัน)', inp('practices.0', 'ข้อที่ 1') + '<div class="mt-1">' + inp('practices.1', 'ข้อที่ 2') + '</div>');

      case 'exhibit':
        return field('ด้านที่กลุ่มได้รับ', sel('domain', 'wisdoms')) +
          field('1. ชื่อภูมิปัญญาและสมัยที่เกิดขึ้นหรือรุ่งเรือง', inp('nameReign', 'เช่น จารึกวัดโพธิ์ สมัยรัชกาลที่ 3')) +
          field('2. ลักษณะเด่น', ta('feature', 'ภูมิปัญญานี้คืออะไร ใช้ทำอะไร')) +
          field('3. เหตุผลที่น่าภาคภูมิใจ 2 เหตุผล', inp('reasons.0', 'เหตุผลที่ 1') + '<div class="mt-1">' + inp('reasons.1', 'เหตุผลที่ 2') + '</div>') +
          field('4. สาเหตุที่อาจสูญหาย', inp('causes.0', 'สาเหตุที่ 1') + '<div class="mt-1">' + inp('causes.1', 'สาเหตุที่ 2') + '</div>') +
          field('5. แนวทางอนุรักษ์ที่นักเรียน ป.6 ทำได้จริง 3 ข้อ (ทำอะไร ที่ไหน เมื่อไร)', [0, 1, 2].map(function (i) { return '<div class="mb-1">' + inp('practices.' + i, 'แนวทางที่ ' + (i + 1)) + '</div>'; }).join(''));

      case 'conserve':
        var r3 = '';
        for (var j = 0; j < 3; j++) {
          r3 += '<div class="row g-2 mb-2"><div class="col-md-3">' + sel('rows.' + j + '.domain', 'wisdoms', 'ด้าน') + '</div><div class="col-md-5">' + ta('rows.' + j + '.wisdom', 'ภูมิปัญญาและลักษณะเด่น') + '</div><div class="col-md-4">' + ta('rows.' + j + '.reason', 'เหตุผลที่น่าภาคภูมิใจ') + '</div></div>';
        }
        return '<div class="fw-semibold mb-2">ตอนที่ 1 ภูมิปัญญาไทย 3 ด้านที่ได้เรียนรู้</div>' + r3 +
          '<div class="fw-semibold mt-3 mb-2">ตอนที่ 2 เป้าหมายการอนุรักษ์ของฉันใน 1 เดือน</div>' +
          '<div class="row g-2"><div class="col-md-5">' + field('ภูมิปัญญาที่ฉันภาคภูมิใจที่สุด', inp('proud')) + '</div><div class="col-md-7">' + field('เพราะ', inp('proudWhy')) + '</div></div>' +
          field('สิ่งที่ฉันจะทำเพื่ออนุรักษ์', inp('action')) +
          '<div class="row g-2"><div class="col-md-6">' + field('ทำที่', inp('where')) + '</div><div class="col-md-6">' + field('ทำบ่อยแค่ไหน', inp('freq')) + '</div></div>' +
          field('ฉันจะรู้ได้อย่างไรว่าทำสำเร็จ', inp('success'));
    }
    return '';
  }

  /* ---------------- เติมคำตอบเดิมและแสดงผล ---------------- */
  function latest(pid, act) {
    var m = K.PLAN_META[pid];
    var isGroup = m.group === act;
    var g = state.data.groups[pid] || localGroup(pid);
    var sub = K.findSub(state.data, pid, act, state.student.student_id, g, state.student['class']);
    if (sub) return sub;
    var q = K.queue().filter(function (r) {
      return r.student.student_id === state.student.student_id && r.plan === pid && r.activity === act && (!isGroup || Number(r.group_no) === Number(g));
    })[0];
    return q ? { offline: true, answers: q.answers, timestamp: q.ts } : null;
  }

  function prefillForms() {
    document.querySelectorAll('.act-form').forEach(function (f) {
      var sub = latest(state.plan, f.dataset.act);
      if (sub && sub.answers) K.fillForm(f, sub.answers);
    });
  }

  function renderResults() {
    if (!state.student) return;
    var p = K.plan(state.plan);
    p.activities.forEach(function (a) {
      var box = document.getElementById('res-' + a.id);
      if (!box) return;
      var sub = latest(p.id, a.id);
      if (!sub) { box.classList.add('d-none'); return; }
      box.classList.remove('d-none');
      box.innerHTML = resultHtml(p, a, sub);
      markDetail(p, a, sub);
    });
  }

  function resultHtml(p, a, sub) {
    if (sub.offline) {
      return '<div class="fw-semibold">บันทึกในเครื่องแล้ว ' + K.fmtTime(sub.timestamp) + '</div><div class="small text-muted">ยังไม่ได้ส่งเข้าระบบ ระบบจะส่งอัตโนมัติเมื่อเชื่อมต่อได้ หรือกดส่งออกไฟล์ผลงานให้ครู</div>';
    }
    var h = '<div class="d-flex flex-wrap justify-content-between align-items-center mb-2"><div class="fw-semibold">ผลการประเมิน</div><div>' + K.levelBadge(sub) + '</div></div>';
    h += K.criteriaTable(sub, false);
    if (sub.auto && sub.auto.aPrelim) {
      var m = K.PLAN_META[p.id];
      if (m.aSource === a.id) {
        var s = K.summarize(state.data, p.id, state.student.student_id);
        h += '<div class="small"><b>ด้านคุณลักษณะ ' + esc(m.aLabel) + '</b> ' + K.level3Badge(s.A.level, s.A.pending) +
          '<ul class="mb-0 mt-1">' + m.aBehaviors.map(function (t, i) {
            var b = s.A.behaviors[i];
            return '<li>' + esc(t) + ' ' + (b.v === 1 ? 'ผ่าน' : b.v === 0 ? 'ยังไม่พบ' : 'รอครูสังเกต') + (b.by === 'teacher' ? ' (ครู)' : '') + '</li>';
          }).join('') + '</ul></div>';
      }
    }
    h += '<div class="small text-muted mt-2">ส่งล่าสุด ' + K.fmtTime(sub.timestamp) + (sub.group_no ? ' กลุ่มที่ ' + sub.group_no : '') + ' ผลจะอัปเดตทันทีเมื่อครูประเมินเพิ่ม</div>';
    return h;
  }

  function markDetail(p, a, sub) {
    if (!sub.auto) return;
    if (a.type === 'test' && sub.auto.items) {
      sub.auto.items.forEach(function (ok, i) {
        var el = document.getElementById('q-' + p.id + '-' + i);
        if (el) { el.classList.remove('right', 'wrong'); el.classList.add(ok ? 'right' : 'wrong'); }
      });
    }
    if (a.type === 'timeline' && sub.auto.detail) {
      Object.keys(sub.auto.detail).forEach(function (id) {
        var d = sub.auto.detail[id];
        var row = document.querySelector('.ev-row[data-ev="' + id + '"]');
        if (!row) return;
        ['year', 'period', 'domain'].forEach(function (k) {
          var el = row.querySelector('[data-c="' + k + '"] .form-control, [data-c="' + k + '"] .form-select');
          if (!el) return;
          el.classList.remove('ev-ok', 'ev-bad');
          el.classList.add(d[k] ? 'ev-ok' : 'ev-bad');
        });
      });
    }
  }

  /* ---------------- ส่งงาน ---------------- */
  function localGroup(pid) { try { return Number(localStorage.getItem('kt6_group_' + state.student.student_id + '_' + pid)) || ''; } catch (e) { return ''; } }

  function onGroupChange(e) {
    var g = e.target.value;
    localStorage.setItem('kt6_group_' + state.student.student_id + '_' + state.plan, g);
    state.data.groups[state.plan] = Number(g) || undefined;
    if (K.online() && g) {
      K.api({ action: 'setGroup', student: state.student, plan: state.plan, group_no: g }).then(function (r) {
        if (r.ok) { applySummary(r.summary); renderSummary(); prefillForms(); renderResults(); }
      }).catch(function () {});
    } else { renderSummary(); renderResults(); }
  }

  function onSubmit(e) {
    e.preventDefault();
    var form = e.target, act = form.dataset.act, isGroup = form.dataset.group === '1';
    var answers = K.readForm(form);
    var g = $('#groupSel').value;
    if (isGroup && !g) return toast('warning', 'กรุณาเลือกกลุ่มก่อนส่งงานกลุ่ม');
    if (act === 'test') {
      var blank = (answers.answers || []).filter(function (x) { return x === null || x === undefined; }).length;
      if (blank) {
        return Swal.fire({ icon: 'question', title: 'ยังไม่ได้ตอบ ' + blank + ' ข้อ', text: 'ต้องการส่งเลยหรือไม่', showCancelButton: true, confirmButtonText: 'ส่ง', cancelButtonText: 'กลับไปตอบ' })
          .then(function (r) { if (r.isConfirmed) send(form, act, answers, g); });
      }
    }
    send(form, act, answers, g);
  }

  function send(form, act, answers, g) {
    var rec = { student: state.student, plan: state.plan, activity: act, answers: answers, group_no: g || '', ts: new Date().toISOString() };
    var btn = form.querySelector('button[type=submit]');
    if (!K.online()) {
      K.enqueue(rec);
      renderResults(); renderSummary();
      return toast('success', 'บันทึกในเครื่องแล้ว', 'เมื่อทำครบทุกกิจกรรม ให้กดส่งออกไฟล์ผลงานแล้วส่งให้ครู');
    }
    btn.disabled = true; btn.textContent = 'กำลังส่งและประเมินผล...';
    K.api({ action: 'submit', student: state.student, plan: rec.plan, activity: act, answers: answers, group_no: rec.group_no }).then(function (r) {
      if (!r.ok) throw new Error(r.msg);
      applySummary(r.summary);
      state.lastSig = '';
      renderSummary(); renderResults();
      var res = r.result;
      var msg = res.status === 'pending' ? 'ได้ ' + res.final + ' คะแนน จากเกณฑ์ที่ประเมินอัตโนมัติ รอครูประเมินเกณฑ์ที่เหลือ' :
        res.max ? 'ได้ ' + res.final + '/' + res.max + ' คะแนน ระดับ ' + res.level : 'บันทึกเรียบร้อย';
      toast(res.pass === false ? 'info' : 'success', 'ส่งงานแล้ว', msg);
      document.getElementById('res-' + act).scrollIntoView({ behavior: 'smooth', block: 'center' });
    }).catch(function (err) {
      if (/fetch|network|HTTP|OFFLINE/i.test(err.message)) {
        K.enqueue(rec);
        renderResults();
        toast('warning', 'เชื่อมต่อไม่ได้', 'บันทึกงานไว้ในเครื่องแล้ว ระบบจะส่งให้อัตโนมัติเมื่อเชื่อมต่อได้');
      } else toast('error', 'ส่งงานไม่สำเร็จ', err.message);
    }).finally(function () { btn.disabled = false; btn.textContent = 'ส่งงานและดูผลประเมิน'; });
  }

  /** ส่งงานที่ค้างในเครื่องเมื่อกลับมาออนไลน์ */
  var syncing = false;
  function syncQueue() {
    if (!K.online() || syncing || !state.student) return;
    var mine = K.queue().filter(function (r) { return r.student.student_id === state.student.student_id; });
    if (!mine.length) return;
    syncing = true;
    var chain = Promise.resolve(), done = [];
    mine.forEach(function (rec) {
      chain = chain.then(function () {
        return K.api({ action: 'submit', student: rec.student, plan: rec.plan, activity: rec.activity, answers: rec.answers, group_no: rec.group_no, ts: rec.ts, source: 'sync' })
          .then(function (r) { if (r.ok) { done.push(rec); applySummary(r.summary); } });
      });
    });
    chain.catch(function () {}).then(function () {
      var rest = K.queue().filter(function (r) { return done.indexOf(r) < 0 && !done.some(function (d) { return d.ts === r.ts && d.activity === r.activity && d.plan === r.plan && d.student.student_id === r.student.student_id; }); });
      K.saveQueue(rest);
      syncing = false;
      if (done.length) { state.lastSig = ''; renderSummary(); renderResults(); toast('success', 'ส่งงานที่ค้างในเครื่องแล้ว ' + done.length + ' รายการ'); }
    });
  }

  /* ---------------- สรุปผลของฉัน ---------------- */
  function renderSummary() {
    if (!state.student) return;
    var sid = state.student.student_id;
    var html = L.plans.map(function (p) {
      var m = K.PLAN_META[p.id];
      var g = state.data.groups[p.id] || localGroup(p.id);
      var s = K.summarize(state.data, p.id, sid, g, state.student['class']);
      var q = K.queue().filter(function (r) { return r.student.student_id === sid && r.plan === p.id; }).length;
      var row = function (label, badge) { return '<tr><td class="small">' + label + '</td><td class="text-end">' + badge + '</td></tr>'; };
      return '<div class="mb-3"><div class="fw-semibold mb-1">แผนที่ ' + p.no + ' ' + esc(p.title) + '</div>' +
        '<table class="table table-sm mb-1"><tbody>' +
        row('แบบทดสอบ (K)', K.levelBadge(s.test)) +
        row('ใบงานรายบุคคล (K)', K.levelBadge(s.indiv)) +
        row('งานกลุ่ม (P)' + (g ? ' กลุ่มที่ ' + g : ''), g ? K.levelBadge(s.group) : '<span class="badge bg-light text-dark">ยังไม่เลือกกลุ่ม</span>') +
        row('คุณลักษณะประจำวิชา (A)', K.level3Badge(s.A.level, s.A.pending)) +
        row('คุณลักษณะอันพึงประสงค์', K.avgBadge(s.attrSum)) +
        row('สมรรถนะสำคัญ', K.avgBadge(s.compSum)) +
        '</tbody></table>' + (q ? '<div class="small text-warning-emphasis">มีงานบันทึกในเครื่อง ' + q + ' รายการ</div>' : '') + '</div>';
    }).join('');
    $('#mySummary').innerHTML = html;
  }

  document.addEventListener('DOMContentLoaded', init);
})();
