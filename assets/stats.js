/*
 * ฟังก์ชันสถิติสำหรับการวัดและประเมินผล
 * - สถิติพื้นฐาน: ค่าเฉลี่ย ส่วนเบี่ยงเบนมาตรฐาน (n-1) มัธยฐาน ฐานนิยม พิสัย สัมประสิทธิ์การกระจาย ความเบ้
 * - ความเชื่อมั่นแบบทดสอบ: KR-20 (Kuder-Richardson) ใช้ความแปรปรวนของคะแนนรวมแบบประชากร
 * - วิเคราะห์ข้อสอบรายข้อ: ค่าความยาก (p) ค่าอำนาจจำแนก (r) แบบกลุ่มสูงกลุ่มต่ำ 27% และวิเคราะห์ตัวลวง
 * - ประสิทธิภาพกระบวนการต่อผลลัพธ์ E1/E2
 */
(function () {
  function sum(a) { return a.reduce(function (s, x) { return s + x; }, 0); }
  function round(x, d) { if (x === null || x === undefined || isNaN(x)) return null; var m = Math.pow(10, d == null ? 2 : d); return Math.round(x * m) / m; }

  /** สถิติพื้นฐาน */
  function describe(arr, fullMark) {
    var x = arr.filter(function (v) { return typeof v === 'number' && !isNaN(v); });
    var n = x.length;
    if (!n) return { n: 0 };
    var mean = sum(x) / n;
    var ss = sum(x.map(function (v) { return (v - mean) * (v - mean); }));
    var sd = n > 1 ? Math.sqrt(ss / (n - 1)) : 0;
    var varPop = ss / n;
    var s = x.slice().sort(function (a, b) { return a - b; });
    var median = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
    var cnt = {}, maxC = 0;
    x.forEach(function (v) { cnt[v] = (cnt[v] || 0) + 1; if (cnt[v] > maxC) maxC = cnt[v]; });
    var modes = Object.keys(cnt).filter(function (k) { return cnt[k] === maxC; }).map(Number).sort(function (a, b) { return a - b; });
    if (maxC === 1 && n > 1) modes = [];
    var skew = null;
    if (n >= 3 && sd > 0) {
      skew = (n / ((n - 1) * (n - 2))) * sum(x.map(function (v) { return Math.pow((v - mean) / sd, 3); }));
    }
    return {
      n: n, mean: mean, sd: sd, varPop: varPop, se: n > 0 ? sd / Math.sqrt(n) : null,
      median: median, modes: modes, min: s[0], max: s[n - 1], range: s[n - 1] - s[0],
      cv: mean ? sd / mean * 100 : null, skew: skew,
      pctMean: fullMark ? mean / fullMark * 100 : null
    };
  }

  /** การแจกแจงความถี่ของคะแนนเต็มหน่วย */
  function frequency(arr, min, max) {
    var out = [];
    var n = arr.length;
    var cum = 0;
    for (var v = min; v <= max; v++) {
      var f = arr.filter(function (x) { return x === v; }).length;
      cum += f;
      out.push({ score: v, f: f, pct: n ? f / n * 100 : 0, cf: cum, cpct: n ? cum / n * 100 : 0 });
    }
    return out;
  }

  /**
   * KR-20 สำหรับแบบทดสอบให้คะแนน 0/1
   * rows = [{ items: [true,false,...] }] , k = จำนวนข้อ
   */
  function kr20(rows, k) {
    var n = rows.length;
    if (n < 2 || k < 2) return null;
    var totals = rows.map(function (r) { return r.items.filter(Boolean).length; });
    var mean = sum(totals) / n;
    var varPop = sum(totals.map(function (t) { return (t - mean) * (t - mean); })) / n;
    if (varPop === 0) return null;
    var spq = 0;
    for (var i = 0; i < k; i++) {
      var p = rows.filter(function (r) { return r.items[i]; }).length / n;
      spq += p * (1 - p);
    }
    return (k / (k - 1)) * (1 - spq / varPop);
  }

  /**
   * วิเคราะห์ข้อสอบรายข้อ
   * rows = [{ items: [bool], choices: [index|null] }]
   * คืนค่า p r และสัดส่วนการเลือกแต่ละตัวเลือกในกลุ่มสูง กลุ่มต่ำ
   */
  function itemAnalysis(rows, k, nChoice) {
    var n = rows.length;
    if (!n) return { n: 0, items: [] };
    var sorted = rows.map(function (r) { return { r: r, t: r.items.filter(Boolean).length }; })
      .sort(function (a, b) { return b.t - a.t; });
    // กลุ่มสูงกลุ่มต่ำ 27% ถ้านักเรียนน้อยกว่า 20 คน ใช้แบ่งครึ่ง
    var method = n >= 20 ? '27%' : '50%';
    var g = n >= 20 ? Math.max(1, Math.round(n * 0.27)) : Math.max(1, Math.floor(n / 2));
    var upper = sorted.slice(0, g).map(function (x) { return x.r; });
    var lower = sorted.slice(n - g).map(function (x) { return x.r; });
    var items = [];
    for (var i = 0; i < k; i++) {
      var p = rows.filter(function (r) { return r.items[i]; }).length / n;
      var ru = upper.filter(function (r) { return r.items[i]; }).length;
      var rl = lower.filter(function (r) { return r.items[i]; }).length;
      var rDisc = n >= 2 ? (ru - rl) / g : null;
      var correctIdx = null;
      rows.forEach(function (r) { if (r.items[i] && r.choices && r.choices[i] !== null && r.choices[i] !== undefined) correctIdx = Number(r.choices[i]); });
      var opts = [];
      for (var c = 0; c < nChoice; c++) {
        var all = rows.filter(function (r) { return r.choices && Number(r.choices[i]) === c && r.choices[i] !== null; }).length;
        var cu = upper.filter(function (r) { return r.choices && Number(r.choices[i]) === c && r.choices[i] !== null; }).length;
        var cl = lower.filter(function (r) { return r.choices && Number(r.choices[i]) === c && r.choices[i] !== null; }).length;
        var isKey = c === correctIdx;
        opts.push({
          idx: c, pct: all / n * 100, pU: cu / g, pL: cl / g, key: isKey,
          // ตัวลวงที่ดี: มีผู้เลือกอย่างน้อย 5% และกลุ่มต่ำเลือกมากกว่าหรือเท่ากับกลุ่มสูง
          ok: isKey ? null : (all / n >= 0.05 && cl >= cu)
        });
      }
      var omit = rows.filter(function (r) { return !r.choices || r.choices[i] === null || r.choices[i] === undefined || r.choices[i] === ''; }).length;
      items.push({ no: i + 1, p: p, r: rDisc, ru: ru, rl: rl, key: correctIdx, options: opts, omit: omit,
        pText: pLabel(p), rText: rLabel(rDisc), quality: quality(p, rDisc) });
    }
    return { n: n, g: g, method: method, items: items };
  }

  function pLabel(p) {
    if (p === null) return '-';
    return p > 0.80 ? 'ง่ายมาก' : p >= 0.61 ? 'ค่อนข้างง่าย' : p >= 0.40 ? 'ปานกลาง' : p >= 0.20 ? 'ค่อนข้างยาก' : 'ยากมาก';
  }
  function rLabel(r) {
    if (r === null) return '-';
    return r >= 0.40 ? 'ดีมาก' : r >= 0.30 ? 'ดี' : r >= 0.20 ? 'พอใช้' : r >= 0 ? 'ต่ำ ควรปรับปรุง' : 'ติดลบ ต้องแก้ไข';
  }
  /** เกณฑ์คัดเลือกข้อสอบ p 0.20-0.80 และ r 0.20 ขึ้นไป */
  function quality(p, r) {
    if (p === null || r === null) return '-';
    var pOk = p >= 0.20 && p <= 0.80, rOk = r >= 0.20;
    if (pOk && rOk) return 'ใช้ได้';
    if (r < 0) return 'ต้องแก้ไข';
    return 'ควรปรับปรุง';
  }
  function krLabel(v) {
    if (v === null || v === undefined) return 'คำนวณไม่ได้';
    return v >= 0.80 ? 'สูง' : v >= 0.70 ? 'ยอมรับได้' : v >= 0.50 ? 'ปานกลาง' : 'ต่ำ';
  }
  /** แปลความหมายค่าเฉลี่ยระดับคุณภาพ 0-3 ตามหลักสูตร 2551 */
  function level3Label(mean) {
    if (mean === null || mean === undefined) return '-';
    return mean >= 2.5 ? 'ดีเยี่ยม' : mean >= 1.5 ? 'ดี' : mean >= 1 ? 'ผ่าน' : 'ไม่ผ่าน';
  }
  /** แปลความหมายร้อยละของคะแนนเฉลี่ย */
  function pctLabel(p) {
    if (p === null || p === undefined) return '-';
    return p >= 80 ? 'ดีมาก' : p >= 70 ? 'ดี' : p >= 60 ? 'พอใช้' : p >= 50 ? 'ผ่าน' : 'ต้องปรับปรุง';
  }

  window.STATS = {
    describe: describe, frequency: frequency, kr20: kr20, itemAnalysis: itemAnalysis,
    pLabel: pLabel, rLabel: rLabel, krLabel: krLabel, level3Label: level3Label, pctLabel: pctLabel, round: round, sum: sum
  };
})();
