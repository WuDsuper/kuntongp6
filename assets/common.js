/* ส่วนกลางที่ใช้ร่วมกันระหว่างหน้านักเรียนและหน้าครู */
(function () {
  var CFG = window.APP_CONFIG || {};
  var L = window.LESSON;

  /* ---------------- ข้อมูลประกอบแต่ละแผน ---------------- */
  var PLAN_META = {
    p1: {
      indiv: 'ws12', group: 'ws11', aSource: 'ws12',
      aLabel: 'เห็นคุณค่าของพัฒนาการสมัยรัตนโกสินทร์',
      aBehaviors: ['บอกความเชื่อมโยงเหตุการณ์ในอดีตกับชีวิตปัจจุบัน', 'แสดงความคิดเห็นเชิงเห็นคุณค่าอย่างมีเหตุผล', 'เสนอแนวทางรักษาความเป็นชาติไทยที่ปฏิบัติได้จริง'],
      attrs: [['1', 'รักชาติ ศาสน์ กษัตริย์'], ['4', 'ใฝ่เรียนรู้'], ['6', 'มุ่งมั่นในการทำงาน']],
      comps: [['1', 'การสื่อสาร'], ['2', 'การคิด'], ['4', 'การใช้ทักษะชีวิต']]
    },
    p2: {
      indiv: 'ws22', group: 'ws21', aSource: 'ws23',
      aLabel: 'แสดงความภาคภูมิใจในคุณูปการของบุคคลสำคัญ',
      aBehaviors: ['บอกเหตุผลที่ภาคภูมิใจสอดคล้องกับข้อเท็จจริง', 'กล่าวถึงบุคคลสำคัญด้วยถ้อยคำที่แสดงความเคารพ', 'บอกแบบอย่างที่จะนำมาปฏิบัติได้จริงอย่างน้อย 2 ข้อ'],
      attrs: [['1', 'รักชาติ ศาสน์ กษัตริย์'], ['4', 'ใฝ่เรียนรู้'], ['6', 'มุ่งมั่นในการทำงาน']],
      comps: [['1', 'การสื่อสาร'], ['2', 'การคิด'], ['5', 'การใช้เทคโนโลยี']]
    },
    p3: {
      indiv: 'ws32', group: 'ws31', aSource: 'ws32',
      aLabel: 'เห็นคุณค่าและภาคภูมิใจในภูมิปัญญาไทย',
      aBehaviors: ['บอกคุณค่าของภูมิปัญญาที่ภาคภูมิใจพร้อมเหตุผล', 'แสดงความสนใจและให้ความเคารพต่อผลงานภูมิปัญญา', 'ตั้งเป้าหมายการอนุรักษ์ที่เป็นรูปธรรม'],
      attrs: [['4', 'ใฝ่เรียนรู้'], ['6', 'มุ่งมั่นในการทำงาน'], ['7', 'รักความเป็นไทย']],
      comps: [['2', 'การคิด'], ['3', 'การแก้ปัญหา'], ['4', 'การใช้ทักษะชีวิต']]
    }
  };
  var LEVEL3 = ['ไม่ผ่าน', 'ผ่าน', 'ดี', 'ดีเยี่ยม'];

  function plan(id) { return L.plans.filter(function (p) { return p.id === id; })[0]; }
  function activity(planId, actId) { return (plan(planId).activities || []).filter(function (a) { return a.id === actId; })[0]; }
  function optLabel(listName, v) {
    var o = (L.options[listName] || []).filter(function (x) { return x.v === v; })[0];
    return o ? o.t : (v || '');
  }

  /* ---------------- เรียก API ---------------- */
  function online() { return !!(CFG.API_URL && /^https:\/\//.test(CFG.API_URL)); }

  function api(payload) {
    if (!online()) return Promise.reject(new Error('OFFLINE'));
    return fetch(CFG.API_URL, { method: 'POST', body: JSON.stringify(payload), redirect: 'follow' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }

  /* ---------------- คิวงานออฟไลน์ ---------------- */
  var QKEY = 'kt6_queue';
  function queue() { try { return JSON.parse(localStorage.getItem(QKEY) || '[]'); } catch (e) { return []; } }
  function saveQueue(q) { try { localStorage.setItem(QKEY, JSON.stringify(q)); } catch (e) { /* ไม่มีที่เก็บ */ } }
  function enqueue(rec) {
    var q = queue().filter(function (r) {
      return !(r.student.student_id === rec.student.student_id && r.plan === rec.plan && r.activity === rec.activity);
    });
    q.push(rec);
    saveQueue(q);
  }
  function exportQueue(student) {
    var q = queue().filter(function (r) { return !student || r.student.student_id === student.student_id; });
    var data = { app: 'kuntongp6', exported_at: new Date().toISOString(), student: student || null, records: q };
    // ใช้ชื่อไฟล์ภาษาอังกฤษ เพราะบางเบราว์เซอร์ตัดชื่อไฟล์ภาษาไทย ชื่อนักเรียนบันทึกอยู่ในไฟล์แล้ว
    var name = student ? ('kuntongp6_' + String(student.student_id).replace(/[^\w-]/g, '') + '.json') : 'kuntongp6_all.json';
    download(name, JSON.stringify(data, null, 1), 'application/json');
    return q.length;
  }
  function download(name, text, type) {
    var blob = new Blob([text], { type: (type || 'text/plain') + ';charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ---------------- สรุปผลรายแผน ---------------- */
  function findSub(data, planId, actId, sid, groupNo, cls) {
    var isGroup = PLAN_META[planId].group === actId;
    return (data.submissions || []).filter(function (s) {
      if (s.plan !== planId || s.activity !== actId) return false;
      if (isGroup) return Number(s.group_no) === Number(groupNo) && (!cls || s['class'] === cls);
      return s.student_id === sid;
    }).sort(function (a, b) { return new Date(b.timestamp) - new Date(a.timestamp); })[0] || null;
  }
  function getAssess(data, planId, sid, cat, item) {
    var r = (data.assessments || []).filter(function (a) {
      return a.plan === planId && a.category === cat && String(a.item) === String(item) && (!sid || a.student_id === undefined || a.student_id === sid);
    })[0];
    return r && r.score !== '' && r.score !== null ? Number(r.score) : null;
  }
  function avgLevel(vals) {
    var known = vals.filter(function (v) { return v !== null; });
    if (!known.length) return { avg: null, level: 'ยังไม่ประเมิน', pass: null };
    var avg = known.reduce(function (a, b) { return a + b; }, 0) / known.length;
    var lv = avg >= 2.5 ? 'ดีเยี่ยม' : avg >= 1.5 ? 'ดี' : avg >= 1 ? 'ผ่าน' : 'ไม่ผ่าน';
    return { avg: Math.round(avg * 100) / 100, level: lv, pass: avg >= 1.5, partial: known.length < vals.length };
  }

  function summarize(data, planId, sid, groupNo, cls) {
    var m = PLAN_META[planId];
    var test = findSub(data, planId, 'test', sid);
    var indiv = findSub(data, planId, m.indiv, sid);
    var group = groupNo ? findSub(data, planId, m.group, sid, groupNo, cls) : null;
    var aSrc = findSub(data, planId, m.aSource, sid);
    var pre = (aSrc && aSrc.auto && aSrc.auto.aPrelim) || {};
    var bs = ['b1', 'b2', 'b3'].map(function (b) {
      var t = getAssess(data, planId, sid, 'A', b);
      if (t !== null) return { v: t, by: 'teacher' };
      if (pre[b] === true) return { v: 1, by: 'auto' };
      if (pre[b] === false) return { v: 0, by: 'auto' };
      return { v: null, by: 'none' };
    });
    var aLevel = bs.reduce(function (a, b) { return a + (b.v || 0); }, 0);
    var aKnown = bs.some(function (b) { return b.v !== null; });
    var attrs = m.attrs.map(function (a) { return { id: a[0], label: a[1], score: getAssess(data, planId, sid, 'ATTR', a[0]) }; });
    var comps = m.comps.map(function (a) { return { id: a[0], label: a[1], score: getAssess(data, planId, sid, 'COMP', a[0]) }; });
    var res = {
      test: test, indiv: indiv, group: group,
      A: { behaviors: bs, level: aKnown ? aLevel : null, label: aKnown ? LEVEL3[aLevel] : 'ยังไม่ประเมิน', pass: aKnown ? aLevel >= 2 : null,
        pending: bs.some(function (b) { return b.v === null; }) },
      attrs: attrs, attrSum: avgLevel(attrs.map(function (a) { return a.score; })),
      comps: comps, compSum: avgLevel(comps.map(function (a) { return a.score; }))
    };
    var checks = [
      passOf(test, 7), passOf(indiv, passScore(planId, m.indiv)), passOf(group, passScore(planId, m.group)),
      res.A.pass, res.attrSum.pass, res.compSum.pass
    ];
    res.passCount = checks.filter(function (c) { return c === true; }).length;
    res.failCount = checks.filter(function (c) { return c === false; }).length;
    res.allPass = res.passCount === checks.length;
    return res;
  }
  function passScore(planId, actId) {
    return { 'p1.ws11': 12, 'p1.ws12': 9, 'p2.ws21': 15, 'p2.ws22': 8, 'p3.ws31': 15, 'p3.ws32': 9 }[planId + '.' + actId] || 0;
  }
  function passOf(sub, min) {
    if (!sub) return null;
    if (sub.status === 'pending') return null;
    return Number(sub.final) >= min;
  }

  /* ---------------- ฟอร์ม: อ่านและเติมค่าตาม data-path ---------------- */
  function setPath(obj, path, val) {
    var seg = path.split('.');
    var cur = obj;
    for (var i = 0; i < seg.length - 1; i++) {
      var k = seg[i], nextNum = /^\d+$/.test(seg[i + 1]);
      if (cur[k] === undefined) cur[k] = nextNum ? [] : {};
      cur = cur[k];
    }
    cur[seg[seg.length - 1]] = val;
  }
  function getPath(obj, path) {
    return path.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, obj);
  }
  function readForm(root) {
    var out = {};
    root.querySelectorAll('[data-path]').forEach(function (el) {
      if (el.type === 'radio') {
        if (el.checked) setPath(out, el.dataset.path, Number(el.value));
        else if (getPath(out, el.dataset.path) === undefined) setPath(out, el.dataset.path, null);
      } else {
        setPath(out, el.dataset.path, el.value.trim());
      }
    });
    return out;
  }
  function fillForm(root, ans) {
    if (!ans) return;
    root.querySelectorAll('[data-path]').forEach(function (el) {
      var v = getPath(ans, el.dataset.path);
      if (v === undefined || v === null) return;
      if (el.type === 'radio') el.checked = Number(el.value) === Number(v);
      else el.value = v;
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtTime(t) {
    if (!t) return '';
    var d = new Date(t);
    return isNaN(d) ? '' : d.toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' });
  }

  /** ตารางผลการประเมินรายเกณฑ์ */
  function criteriaTable(sub, editable) {
    if (!sub || !sub.auto) return '';
    var crit = sub.auto.criteria || [];
    if (!crit.length) return '';
    var rows = crit.map(function (c) {
      var t = sub.teacher && sub.teacher[c.id] !== undefined ? Number(sub.teacher[c.id]) : null;
      var val = t !== null ? t : c.auto;
      var by = t !== null ? '<span class="badge bg-primary-subtle text-primary-emphasis">ครู</span>' :
        c.auto === null ? '<span class="badge bg-warning-subtle text-warning-emphasis">รอครู</span>' :
          '<span class="badge bg-success-subtle text-success-emphasis">อัตโนมัติ</span>';
      var cell = editable
        ? '<select class="form-select form-select-sm crit-sel" data-key="' + esc(sub.key) + '" data-crit="' + esc(c.id) + '">' +
          '<option value="">อัตโนมัติ (' + (c.auto === null ? '-' : c.auto) + ')</option>' +
          range(c.max).map(function (n) { return '<option value="' + n + '"' + (t === n ? ' selected' : '') + '>' + n + '</option>'; }).join('') +
          '</select>'
        : '<b>' + (val === null ? '-' : val) + '</b> / ' + c.max;
      return '<tr><td>' + esc(c.label) + (c.note ? '<div class="small text-muted">' + esc(c.note) + '</div>' : '') + '</td><td class="text-center" style="min-width:110px">' + cell + '</td><td class="text-center">' + by + '</td></tr>';
    }).join('');
    return '<table class="table table-sm table-bordered align-middle mb-2"><thead class="table-light"><tr><th>เกณฑ์</th><th class="text-center">คะแนน</th><th class="text-center">ผู้ประเมิน</th></tr></thead><tbody>' + rows + '</tbody></table>';
  }
  function range(max) { var a = []; for (var i = (max > 4 ? 0 : 1); i <= max; i++) a.push(i); return a; }

  function levelBadge(sub) {
    if (!sub) return '<span class="badge bg-secondary-subtle text-secondary-emphasis">ยังไม่ส่ง</span>';
    if (sub.status === 'pending') return '<span class="badge bg-warning-subtle text-warning-emphasis">รอครูประเมิน (' + sub.final + '/' + sub.max + ')</span>';
    if (!sub.max) return '<span class="badge bg-info-subtle text-info-emphasis">ส่งแล้ว</span>';
    var min = sub.activity === 'test' ? 7 : passScore(sub.plan, sub.activity);
    var pass = Number(sub.final) >= min;
    return '<span class="badge ' + (pass ? 'bg-success' : 'bg-danger') + '">' + sub.final + '/' + sub.max + ' ' + esc(sub.level) + (pass ? ' ผ่าน' : ' ยังไม่ผ่าน') + '</span>';
  }
  function level3Badge(v, pending) {
    if (v === null || v === undefined) return '<span class="badge bg-secondary-subtle text-secondary-emphasis">ยังไม่ประเมิน</span>';
    var cls = v >= 2 ? 'bg-success' : v === 1 ? 'bg-warning text-dark' : 'bg-danger';
    return '<span class="badge ' + cls + '">' + LEVEL3[v] + (pending ? ' (เบื้องต้น)' : '') + '</span>';
  }
  function avgBadge(s) {
    if (s.avg === null) return '<span class="badge bg-secondary-subtle text-secondary-emphasis">ยังไม่ประเมิน</span>';
    return '<span class="badge ' + (s.pass ? 'bg-success' : 'bg-warning text-dark') + '">' + s.level + ' (' + s.avg + ')' + (s.partial ? ' บางรายการ' : '') + '</span>';
  }

  /* วัดความสูงหัวเว็บที่ตรึงไว้ เพื่อให้ส่วนที่ตรึงอื่นไม่ซ้อนทับ */
  function measureHeader() {
    var h = document.querySelector('.kt-header');
    if (h) document.documentElement.style.setProperty('--hdr-h', h.offsetHeight + 'px');
  }
  window.addEventListener('resize', measureHeader);
  document.addEventListener('DOMContentLoaded', function () {
    measureHeader();
    if (window.ResizeObserver) { var h = document.querySelector('.kt-header'); if (h) new ResizeObserver(measureHeader).observe(h); }
  });

  window.KT = {
    CFG: CFG, L: L, PLAN_META: PLAN_META, LEVEL3: LEVEL3,
    plan: plan, activity: activity, optLabel: optLabel,
    online: online, api: api, queue: queue, saveQueue: saveQueue, enqueue: enqueue, exportQueue: exportQueue, download: download,
    summarize: summarize, findSub: findSub, passScore: passScore,
    readForm: readForm, fillForm: fillForm, esc: esc, fmtTime: fmtTime,
    criteriaTable: criteriaTable, levelBadge: levelBadge, level3Badge: level3Badge, avgBadge: avgBadge
  };
})();
