/*
 * บันทึกผลหลังการจัดกิจกรรมการเรียนรู้
 * สร้างข้อความจากผลประเมินจริง ให้ครูแก้ไข แล้วดาวน์โหลดเป็น Word (.docx) ฟอนต์ TH SarabunPSK ขนาด 16
 */
(function () {
  var K = window.KT, L = K.L, esc = K.esc;
  var RKEY = 'kt6_report_head';
  var $ = function (s, r) { return (r || document).querySelector(s); };

  function f2(x, d) { var v = window.STATS.round(x, d == null ? 2 : d); return v === null ? '-' : v.toFixed(d == null ? 2 : d); }
  function pct(a, b) { return b ? a * 100 / b : null; }
  function obj(text) { return String(text || '').replace(/\s*\((K|P|A)\)\s*$/, '').trim(); }
  function many(p) { return p >= 80 ? 'นักเรียนส่วนใหญ่' : p >= 50 ? 'นักเรียนมากกว่าครึ่งหนึ่ง' : 'นักเรียนบางส่วน'; }
  function head() {
    var d = (K.CFG.REPORT || {});
    try { var saved = JSON.parse(localStorage.getItem(RKEY) || '{}'); Object.keys(saved).forEach(function (k) { d[k] = saved[k]; }); } catch (e) { /* ใช้ค่าเริ่มต้น */ }
    return d;
  }
  function critValue(sub, c) { return sub.teacher && sub.teacher[c.id] !== undefined ? Number(sub.teacher[c.id]) : c.auto; }

  /** ค่าเฉลี่ยรายเกณฑ์ของงานชุดหนึ่ง เรียงจากมากไปน้อยตามร้อยละ */
  function criteriaRank(subs) {
    var crit = (subs[0] && subs[0].auto && subs[0].auto.criteria) || [];
    return crit.map(function (c) {
      var vals = subs.map(function (x) {
        var cc = (x.auto.criteria || []).filter(function (y) { return y.id === c.id; })[0];
        return cc ? critValue(x, cc) : null;
      }).filter(function (v) { return v !== null && v !== undefined; });
      var m = vals.length ? window.STATS.sum(vals) / vals.length : null;
      return { label: c.label, max: c.max, mean: m, pct: m === null ? null : m / c.max * 100 };
    }).filter(function (c) { return c.pct !== null; }).sort(function (a, b) { return b.pct - a.pct; });
  }

  /* ---------------- สร้างข้อความจากข้อมูล ---------------- */
  function compose() {
    var T = window.KTT, st = T.state, pid = st.plan, p = K.plan(pid);
    var ps = T.planStats(pid), m = ps.m, d = ps.test, n = ps.list.length;

    // ความครบถ้วนของงาน
    var complete = ps.sums.filter(function (s) {
      var aSrc = K.findSub(T.dataFor(s.st.student_id), pid, m.aSource, s.st.student_id);
      return s.test && s.indiv && s.indiv.status !== 'pending' && s.group && s.group.status !== 'pending' && aSrc;
    });
    var incomplete = ps.sums.filter(function (s) { return complete.indexOf(s) < 0; });

    var passN = ps.testScores.filter(function (x) { return x >= 7; }).length;
    var passP = pct(passN, d.n);
    var indivDone = ps.indivSubs.filter(function (x) { return x.status !== 'pending'; });
    var indivPass = indivDone.filter(function (x) { return Number(x.final) >= K.passScore(pid, m.indiv); }).length;
    var groupsDone = ps.groupSubs.filter(function (x) { return x.status !== 'pending'; });
    var groupPass = groupsDone.filter(function (x) { return Number(x.final) >= K.passScore(pid, m.group); }).length;
    var gDesc = window.STATS.describe(groupsDone.map(function (x) { return Number(x.final); }), groupsDone[0] ? groupsDone[0].max : null);
    var gRank = criteriaRank(ps.groupSubs), iRank = criteriaRank(ps.indivSubs);
    var actI = K.activity(pid, m.indiv), actG = K.activity(pid, m.group);
    var cnt = ps.cnt;

    // ด้านความรู้
    var k = d.n
      ? many(passP) + ' (ประมาณร้อยละ ' + f2(passP, 0) + ') สามารถ' + obj(p.objectives[0]) +
        ' โดยมีคะแนนแบบทดสอบเฉลี่ย ' + f2(d.mean) + ' จากคะแนนเต็ม 10 คะแนน (S.D. = ' + f2(d.sd) + ') คิดเป็นร้อยละ ' + f2(d.pctMean) +
        ' ผ่านเกณฑ์ร้อยละ 70 จำนวน ' + passN + ' คน จาก ' + d.n + ' คน' +
        (indivDone.length ? ' และผลการทำ' + actI.title.replace(/^ใบงานที่ [\d.]+ /, 'ใบงาน').replace(/ \(รายบุคคล\)$/, '') + ' ผ่านเกณฑ์ระดับดีขึ้นไป ' + indivPass + ' คน คิดเป็นร้อยละ ' + f2(pct(indivPass, indivDone.length), 0) : '')
      : 'ยังไม่มีผลการทดสอบของนักเรียน';

    // ด้านทักษะกระบวนการ
    var compTxt = m.comps.map(function (c, i) {
      var vals = ps.sums.map(function (s) { return s.comps[i].score; }).filter(function (v) { return v !== null; });
      return vals.length ? 'ความสามารถใน' + c[1] + ' ระดับดีขึ้นไปร้อยละ ' + f2(pct(vals.filter(function (v) { return v >= 2; }).length, vals.length), 0) : '';
    }).filter(Boolean);
    var pTxt = obj(p.objectives[1]) +
      (groupsDone.length ? ' โดยผลงาน' + actG.title.replace(/^ใบงานที่ [\d.]+ /, '').replace(/ \(งานกลุ่ม\)$/, '') + ' ทั้ง ' + groupsDone.length + ' กลุ่ม มีคะแนนเฉลี่ย ' + f2(gDesc.mean) + ' จาก ' + groupsDone[0].max +
        ' คะแนน (ร้อยละ ' + f2(gDesc.pctMean, 0) + ') ผ่านเกณฑ์ระดับดีขึ้นไป ' + groupPass + ' กลุ่ม' : '') +
      (gRank.length > 1 ? ' เกณฑ์ที่ทำได้ดีที่สุดคือ' + gRank[0].label + ' (ร้อยละ ' + f2(gRank[0].pct, 0) + ') เกณฑ์ที่ควรพัฒนาคือ' + gRank[gRank.length - 1].label + ' (ร้อยละ ' + f2(gRank[gRank.length - 1].pct, 0) + ')' : '') +
      (compTxt.length ? ' ด้านสมรรถนะสำคัญ นักเรียนมี' + compTxt.join(' ') : '');
    var pFull = (groupsDone.length && pct(groupPass, groupsDone.length) < 50 ? 'นักเรียนบางกลุ่มยังไม่สามารถ' : 'นักเรียนสามารถ') + pTxt;

    // ด้านคุณลักษณะ
    var attrTxt = m.attrs.map(function (a, i) {
      var vals = ps.sums.map(function (s) { return s.attrs[i].score; }).filter(function (v) { return v !== null; });
      return vals.length ? a[1] + ' ร้อยละ ' + f2(pct(vals.filter(function (v) { return v >= 2; }).length, vals.length), 0) : '';
    }).filter(Boolean);
    var aTxt = (cnt.A[1] ? 'นักเรียน' + obj(p.objectives[2]) + ' อยู่ในระดับดีขึ้นไป ' + cnt.A[0] + ' คน จาก ' + cnt.A[1] + ' คน คิดเป็นร้อยละ ' + f2(pct(cnt.A[0], cnt.A[1]), 0) : 'นักเรียน' + obj(p.objectives[2])) +
      (attrTxt.length ? ' ส่วนคุณลักษณะอันพึงประสงค์ที่อยู่ในระดับดีขึ้นไป ได้แก่ ' + attrTxt.join(' ') : '');

    // ปัญหาด้านผู้เรียน
    var hard = ps.items.items.filter(function (it) { return it.p < 0.5; });
    var failTest = ps.sums.filter(function (s) { return s.test && Number(s.test.final) < 7; });
    var probL = [];
    if (failTest.length) probL.push('นักเรียน ' + failTest.length + ' คน (ร้อยละ ' + f2(pct(failTest.length, d.n), 0) + ') ยังไม่ผ่านเกณฑ์แบบทดสอบ');
    if (hard.length) probL.push('ข้อที่นักเรียนตอบถูกไม่ถึงครึ่ง ได้แก่ ' + hard.map(function (it) { return 'ข้อ ' + it.no + ' (' + short(p.test[it.no - 1].q) + ' ตอบถูกร้อยละ ' + f2(it.p * 100, 0) + ')'; }).join(' '));
    if (iRank.length > 1 && iRank[iRank.length - 1].pct < 75) probL.push('ในใบงานรายบุคคล เกณฑ์' + iRank[iRank.length - 1].label + ' ได้คะแนนเฉลี่ยต่ำสุด (ร้อยละ ' + f2(iRank[iRank.length - 1].pct, 0) + ')');
    if (incomplete.length) probL.push('นักเรียน ' + incomplete.length + ' คน ส่งงานไม่ครบทุกชิ้น');
    var probLearner = probL.length ? probL.join(' ') : 'นักเรียนส่วนใหญ่บรรลุจุดประสงค์การเรียนรู้ ไม่พบปัญหาสำคัญด้านผู้เรียน';

    // ปัญหาด้านสื่อ อุปกรณ์ เวลา
    var subsPlan = (st.data.submissions || []).filter(function (x) { return x.plan === pid && (!st.cls || x['class'] === st.cls); });
    var offline = subsPlan.filter(function (x) { return x.source === 'import' || x.source === 'sync'; }).length;
    var probM = [];
    if (offline) probM.push('มีงาน ' + offline + ' ชิ้นที่บันทึกแบบออฟไลน์แล้วส่งเข้าระบบภายหลัง เนื่องจากการเชื่อมต่ออินเทอร์เน็ตไม่ต่อเนื่อง');
    if (incomplete.length) probM.push('เวลา 60 นาทีอาจไม่เพียงพอสำหรับนักเรียนบางคนในการทำงานให้ครบทุกชิ้น');
    var probMedia = probM.length ? probM.join(' ') : 'สื่อ ใบความรู้ ใบงาน และระบบออนไลน์ใช้งานได้ดี เวลาเพียงพอต่อการจัดกิจกรรม';

    // แนวทางแก้ไข
    var nm = function (arr) { return arr.map(function (s) { return s.st.first_name + ' ' + s.st.last_name; }).join(' '); };
    var failIndiv = ps.sums.filter(function (s) { return s.indiv && s.indiv.status !== 'pending' && Number(s.indiv.final) < K.passScore(pid, m.indiv); });
    var failGroups = groupsDone.filter(function (x) { return Number(x.final) < K.passScore(pid, m.group); });
    var failAttr = ps.sums.filter(function (s) { return s.A.pass === false || s.attrSum.pass === false || s.compSum.pass === false; });
    var fix = [];
    if (failTest.length) fix.push('จัดสอนซ่อมเสริมนักเรียนที่ยังไม่ผ่านแบบทดสอบ ' + failTest.length + ' คน ได้แก่ ' + nm(failTest) + ' โดยให้ศึกษาใบความรู้ซ้ำ ทำแบบฝึกเพิ่มเติม แล้วทดสอบซ้ำ');
    if (failIndiv.length) fix.push('ให้นักเรียน ' + failIndiv.length + ' คน ปรับปรุงใบงานรายบุคคลตามข้อมูลย้อนกลับรายเกณฑ์ ได้แก่ ' + nm(failIndiv));
    if (failGroups.length) fix.push('ให้' + failGroups.map(function (x) { return (st.cls ? '' : x['class'] + ' ') + 'กลุ่มที่ ' + x.group_no; }).join(' ') + ' ปรับปรุงผลงานกลุ่มตามรูบริคและนำเสนอใหม่');
    if (failAttr.length) fix.push('ติดตามและส่งเสริมคุณลักษณะและสมรรถนะของนักเรียน ' + failAttr.length + ' คน ได้แก่ ' + nm(failAttr) + ' ด้วยการมอบหมายบทบาทในกลุ่มและเสริมแรงทางบวก');
    if (hard.length) fix.push('ทบทวนเนื้อหาที่เกี่ยวข้องกับข้อ ' + hard.map(function (it) { return it.no; }).join(' ') + ' ด้วยคำถามกระตุ้นการคิดและตัวอย่างเพิ่มเติมก่อนเริ่มแผนถัดไป');
    if (gRank.length > 1 && gRank[gRank.length - 1].pct < 75) fix.push('เสริมทักษะด้าน' + gRank[gRank.length - 1].label + ' โดยให้แบบอย่างงานที่ดีและให้ข้อมูลย้อนกลับก่อนส่งงาน');
    if (incomplete.length) fix.push('ติดตามนักเรียนที่ส่งงานไม่ครบ ' + incomplete.length + ' คน ให้ส่งงานผ่านระบบ และปรับการบริหารเวลาในแต่ละขั้นของกิจกรรม');
    var fixTxt = fix.length ? fix.join(' ') : 'คงรูปแบบการจัดกิจกรรมไว้ และเพิ่มกิจกรรมท้าทายสำหรับนักเรียนที่เรียนรู้ได้เร็ว';

    // ข้อเสนอแนะ
    var e1 = window.STATS.describe(ps.e1e2.map(function (x) { return x.e1; })), e2 = window.STATS.describe(ps.e1e2.map(function (x) { return x.e2; }));
    var sug = [];
    if (ps.kr20 !== null) sug.push('แบบทดสอบมีค่าความเชื่อมั่น (KR-20) เท่ากับ ' + f2(ps.kr20) + ' อยู่ในระดับ' + window.STATS.krLabel(ps.kr20));
    var weak = ps.items.items.filter(function (it) { return it.quality !== 'ใช้ได้' && it.quality !== '-'; }).map(function (it) { return it.no; });
    if (ps.items.n >= 10 && weak.length) sug.push('ควรปรับปรุงข้อสอบข้อ ' + weak.join(' ') + ' ซึ่งค่าความยากหรืออำนาจจำแนกยังไม่อยู่ในเกณฑ์');
    if (e1.n) sug.push('ประสิทธิภาพของกิจกรรม E1/E2 เท่ากับ ' + f2(e1.mean) + '/' + f2(e2.mean) + (e1.mean >= 80 && e2.mean >= 80 ? ' เป็นไปตามเกณฑ์ 80/80' : ' ยังไม่ถึงเกณฑ์ 80/80'));
    var next = L.plans.filter(function (x) { return x.no === p.no + 1; })[0];
    sug.push(next ? 'นำผลการเรียนรู้ครั้งนี้เชื่อมโยงสู่แผนที่ ' + next.no + ' เรื่อง' + next.title : 'นำผลการเรียนรู้ทั้ง 3 แผนไปสรุปผลสัมฤทธิ์ของหน่วยการเรียนรู้');

    return {
      plan: p, n: n, complete: complete.length, incomplete: incomplete,
      fields: { k: k, p: pFull, a: aTxt, probLearner: probLearner, probMedia: probMedia, fix: fixTxt, suggest: sug.join(' '), director: '' }
    };
  }
  function short(q) { q = String(q || ''); return q.length > 45 ? q.slice(0, 45) + '...' : q; }

  /* ---------------- หน้าต่างแก้ไข ---------------- */
  function ensureModal() {
    if ($('#mReport')) return;
    var div = document.createElement('div');
    div.innerHTML = '<div class="modal fade" id="mReport" tabindex="-1"><div class="modal-dialog modal-xl modal-dialog-scrollable"><div class="modal-content">' +
      '<div class="modal-header"><h5 class="modal-title">บันทึกผลหลังการจัดกิจกรรมการเรียนรู้</h5><button class="btn-close" data-bs-dismiss="modal"></button></div>' +
      '<div class="modal-body" id="rBody"></div>' +
      '<div class="modal-footer"><button class="btn btn-outline-secondary" id="rRegen">สร้างข้อความใหม่จากข้อมูลล่าสุด</button>' +
      '<button class="btn btn-success" id="rDocx">ดาวน์โหลด Word (.docx)</button></div></div></div></div>';
    document.body.appendChild(div.firstChild);
    $('#rRegen').addEventListener('click', function () { fill(true); });
    $('#rDocx').addEventListener('click', download);
  }

  var LABELS = [
    ['k', '1. ด้านความรู้ (K)'], ['p', '1. ด้านทักษะกระบวนการ (P)'], ['a', '1. ด้านคุณลักษณะอันพึงประสงค์ / เจตคติ (A)'],
    ['probLearner', '2. ปัญหาและอุปสรรค ด้านผู้เรียน'], ['probMedia', '2. ปัญหาและอุปสรรค ด้านสื่อ/อุปกรณ์/เวลา'],
    ['fix', '3. แนวทางแก้ไข / การปรับปรุงในครั้งถัดไป'], ['suggest', '4. ข้อเสนอแนะเพิ่มเติม'], ['director', 'ความคิดเห็นของผู้บริหาร (เว้นว่างไว้ให้ผู้บริหารเขียน)']
  ];
  var HEADF = [['unitNo', 'หน่วยการเรียนรู้ที่'], ['unitName', 'ชื่อหน่วย'], ['subjectGroup', 'กลุ่มสาระการเรียนรู้'], ['subject', 'รายวิชา'], ['subjectCode', 'รหัสวิชา'],
    ['teacherName', 'ชื่อผู้สอน'], ['teacherPosition', 'ตำแหน่งผู้สอน'], ['directorName', 'ชื่อผู้บริหาร'], ['directorPosition', 'ตำแหน่งผู้บริหาร']];

  var current = null;
  function open() {
    if (!window.KTT || !window.KTT.state.data) return;
    ensureModal();
    fill(false);
    bootstrap.Modal.getOrCreateInstance($('#mReport')).show();
  }

  function fill() {
    current = compose();
    var st = window.KTT.state, h = head(), c = current;
    var ready = c.n && c.complete === c.n;
    var html = '<div class="alert ' + (ready ? 'alert-success' : 'alert-warning') + ' small">' +
      (ready ? 'นักเรียนทำงานครบทุกชิ้นแล้ว ' + c.n + ' คน ข้อความด้านล่างสร้างจากผลประเมินจริง ตรวจทานแล้วดาวน์โหลดได้ทันที'
        : 'นักเรียนทำงานครบทุกชิ้น ' + c.complete + ' จาก ' + c.n + ' คน' + (c.incomplete.length ? ' ยังไม่ครบ ได้แก่ ' + esc(c.incomplete.slice(0, 15).map(function (s) { return s.st.first_name + ' ' + s.st.last_name; }).join(', ')) + (c.incomplete.length > 15 ? ' และอีก ' + (c.incomplete.length - 15) + ' คน' : '') : '') +
          ' สร้างบันทึกได้ แต่ควรรอให้นักเรียนส่งงานและครูให้คะแนนงานกลุ่มครบก่อน') + '</div>' +
      '<div class="small text-muted mb-2">แผนที่ ' + c.plan.no + ' ' + esc(c.plan.title) + ' ' + (st.cls ? 'ชั้น ' + esc(st.cls) : 'ทุกชั้น') + ' จำนวนนักเรียน ' + c.n + ' คน (เลือกชั้นที่แถบด้านบนก่อนสร้างบันทึก)</div>' +
      '<div class="row g-2 mb-3">' + HEADF.map(function (f) {
        return '<div class="col-md-4"><label class="form-label small mb-0">' + f[1] + '</label><input class="form-control form-control-sm r-head" data-k="' + f[0] + '" value="' + esc(h[f[0]] || '') + '"></div>';
      }).join('') + '</div>' +
      LABELS.map(function (f) {
        return '<div class="mb-3"><label class="form-label fw-semibold mb-1">' + f[1] + '</label><textarea class="form-control r-text" rows="' + (f[0] === 'director' ? 2 : 4) + '" data-k="' + f[0] + '">' + esc(c.fields[f[0]]) + '</textarea></div>';
      }).join('');
    $('#rBody').innerHTML = html;
    $('#rBody').querySelectorAll('.r-head').forEach(function (el) {
      el.addEventListener('change', function () {
        var saved = {}; try { saved = JSON.parse(localStorage.getItem(RKEY) || '{}'); } catch (e) { saved = {}; }
        saved[el.dataset.k] = el.value; localStorage.setItem(RKEY, JSON.stringify(saved));
      });
    });
  }

  function collect() {
    var h = {}, t = {};
    $('#rBody').querySelectorAll('.r-head').forEach(function (el) { h[el.dataset.k] = el.value.trim(); });
    $('#rBody').querySelectorAll('.r-text').forEach(function (el) { t[el.dataset.k] = el.value.trim(); });
    return { h: h, t: t };
  }

  /* ---------------- สร้างไฟล์ Word ---------------- */
  var FONT = 'TH SarabunPSK', SIZE = 32; // ขนาด 16 พอยต์ = 32 ครึ่งพอยต์
  function x(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function run(text, bold) {
    return '<w:r><w:rPr><w:rFonts w:ascii="' + FONT + '" w:hAnsi="' + FONT + '" w:eastAsia="' + FONT + '" w:cs="' + FONT + '"/>' +
      (bold ? '<w:b/><w:bCs/>' : '') + '<w:sz w:val="' + SIZE + '"/><w:szCs w:val="' + SIZE + '"/><w:lang w:val="th-TH" w:bidi="th-TH"/></w:rPr>' +
      '<w:t xml:space="preserve">' + x(text) + '</w:t></w:r>';
  }
  /** runs = [[ข้อความ, ตัวหนา], ...] */
  function para(runs, o) {
    o = o || {};
    var ppr = '<w:pPr><w:spacing w:before="0" w:after="' + (o.after == null ? 0 : o.after) + '" w:line="240" w:lineRule="auto"/>' +
      (o.align ? '<w:jc w:val="' + o.align + '"/>' : '') +
      (o.left || o.first || o.hanging ? '<w:ind w:left="' + (o.left || 0) + '"' + (o.first ? ' w:firstLine="' + o.first + '"' : '') + (o.hanging ? ' w:hanging="' + o.hanging + '"' : '') + '/>' : '') +
      '</w:pPr>';
    return '<w:p>' + ppr + runs.map(function (r) { return run(r[0], r[1]); }).join('') + '</w:p>';
  }
  function dots(n) { return new Array(n + 1).join('.'); }
  function val(v, n) { return v ? v : dots(n || 12); }

  function documentXml(h, t, meta) {
    var IND = 720, SIGN = 4300; // เยื้องรายการ 0.5 นิ้ว ลายเซ็นชิดขวา
    var item = function (label, text) { return para([['', false]].concat(label ? [[label + ' ', true]] : []).concat([[text || dots(70), false]]), { left: IND, hanging: 0, align: 'thaiDistribute' }); };
    var body = [
      para([['บันทึกผลหลังการจัดกิจกรรมการเรียนรู้', true]], { align: 'center', after: 120 }),
      para([['หน่วยการเรียนรู้ที่ ', true], [val(h.unitNo, 8) + '  ', false], ['เรื่อง ', true], [(h.unitName || '') + ' แผนการจัดการเรียนรู้ที่ ' + meta.plan.no + ' ' + meta.plan.title, false]], { align: 'thaiDistribute' }),
      para([['กลุ่มสาระการเรียนรู้ ', true], [val(h.subjectGroup, 20) + '  ', false], ['รายวิชา ', true], [val(h.subject, 16) + '  ', false], ['รหัสวิชา ', true], [val(h.subjectCode, 10), false]]),
      para([['ชั้น ', true], [val(meta.cls, 10) + '  ', false], ['จำนวนนักเรียน ', true], [meta.n + ' คน', false]], { after: 120 }),
      para([['1. ผลการจัดกิจกรรมการเรียนรู้', true]]),
      item('ด้านความรู้ (K):', t.k),
      item('ด้านทักษะกระบวนการ (P):', t.p),
      item('ด้านคุณลักษณะอันพึงประสงค์ / เจตคติ (A):', t.a),
      para([['2. ปัญหาและอุปสรรค', true]], { }),
      item('ด้านผู้เรียน:', t.probLearner),
      item('ด้านสื่อ/อุปกรณ์/เวลา:', t.probMedia),
      para([['3. แนวทางแก้ไข / การปรับปรุงในครั้งถัดไป', true]]),
      item('', t.fix),
      para([['4. ข้อเสนอแนะเพิ่มเติม', true]]),
      item('', t.suggest),
      para([['', false]]),
      para([['ลงชื่อ ' + dots(45) + ' ผู้สอน', false]], { left: SIGN, align: 'center' }),
      para([['( ' + (h.teacherName || dots(30)) + ' )', false]], { left: SIGN, align: 'center' }),
      para([['ตำแหน่ง ' + (h.teacherPosition || dots(30)), false]], { left: SIGN, align: 'center', after: 240 }),
      para([['ความคิดเห็นของผู้บริหาร', true]])
    ];
    if (t.director) body.push(para([[t.director, false]], { left: IND, align: 'thaiDistribute' }));
    else { body.push(para([[dots(110), false]], { left: IND })); body.push(para([[dots(110), false]], { left: IND })); }
    body.push(para([['', false]]));
    body.push(para([['ลงชื่อ ' + dots(45), false]], { left: SIGN, align: 'center' }));
    body.push(para([['( ' + (h.directorName || dots(30)) + ' )', false]], { left: SIGN, align: 'center' }));
    body.push(para([['ตำแหน่ง ' + (h.directorPosition || dots(30)), false]], { left: SIGN, align: 'center' }));
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>' +
      body.join('') +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1134" w:bottom="1134" w:left="1701" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr>' +
      '</w:body></w:document>';
  }

  function stylesXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr>' +
      '<w:rFonts w:ascii="' + FONT + '" w:hAnsi="' + FONT + '" w:eastAsia="' + FONT + '" w:cs="' + FONT + '"/><w:sz w:val="' + SIZE + '"/><w:szCs w:val="' + SIZE + '"/><w:lang w:val="th-TH" w:eastAsia="en-US" w:bidi="th-TH"/>' +
      '</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>';
  }

  function buildDocx(h, t, meta) {
    var zip = new JSZip();
    zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>');
    zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
    zip.file('docProps/core.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>บันทึกผลหลังการจัดกิจกรรมการเรียนรู้ แผนที่ ' + meta.plan.no + '</dc:title><dc:creator>' + x(h.teacherName || '') + '</dc:creator>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + new Date().toISOString().replace(/\.\d+Z$/, 'Z') + '</dcterms:created></cp:coreProperties>');
    zip.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
    zip.file('word/styles.xml', stylesXml());
    zip.file('word/document.xml', documentXml(h, t, meta));
    return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  function download() {
    var v = collect(), st = window.KTT.state;
    var saved = {}; Object.keys(v.h).forEach(function (k) { saved[k] = v.h[k]; });
    localStorage.setItem(RKEY, JSON.stringify(saved));
    var meta = { plan: current.plan, n: current.n, cls: st.cls || 'ทุกชั้น' };
    buildDocx(v.h, v.t, meta).then(function (blob) {
      var clsTag = st.cls ? '_class' + st.cls.replace(/[^\d]+/g, '-').replace(/^-|-$/g, '') : '_all';
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'kuntongp6_after_teaching_plan' + meta.plan.no + clsTag + '.docx';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    }).catch(function (err) { window.KTT.toast('error', 'สร้างไฟล์ไม่สำเร็จ', err.message); });
  }

  window.KT_REPORT = { open: open, compose: compose, buildDocx: buildDocx, documentXml: documentXml };
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.getElementById('btnReport');
    if (b) b.addEventListener('click', open);
  });
})();
