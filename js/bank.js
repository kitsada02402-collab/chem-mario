/* ============================================================
 * คลังข้อสอบ  window.Bank
 *   นำเข้าข้อสอบจาก 3 แหล่ง แล้วแปลงเป็นรูปแบบเดียวกับชุดคำถามที่มากับเกม
 *     Bank.parseTable(text)        แยกข้อความ CSV หรือ TSV (วางจาก Google Sheets/Excel) เป็นตาราง
 *     Bank.fromRows(rows, opt)     ตาราง -> { questions, sections, errors, warnings }
 *     Bank.fromWordText(text, opt) ข้อสอบปรนัยที่ก๊อปจาก Word -> เหมือนข้างบน
 *     Bank.fromJSON(text, opt)     ไฟล์ JSON
 *     Bank.toCSV(pack)             ส่งออกเป็น CSV (เปิดแก้ใน Google Sheets แล้วนำเข้าใหม่ได้)
 *     Bank.template()              CSV ตัวอย่างสำหรับดาวน์โหลด
 *     Bank.normQ(q)                จัดรูปคำถามที่อ่านกลับมาจาก Firebase (อาร์เรย์อาจกลายเป็นออบเจ็กต์)
 * opt: { prefix:'p1abc', startNo:1, sections:[{id,title}] (ของชุดเดิมเมื่อต่อท้าย) }
 * ============================================================ */
(function (root) {
  'use strict';

  var TH_DIGITS = '๐๑๒๓๔๕๖๗๘๙';
  function thDigits(s) { return String(s).replace(/[๐-๙]/g, function (d) { return String(TH_DIGITS.indexOf(d)); }); }
  function clean(s) { return String(s == null ? '' : s).replace(/​/g, '').replace(/\r/g, '').trim(); }
  function toArr(v) { return Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.keys(v).sort(function (a, b) { return +a - +b; }).map(function (k) { return v[k]; }) : []); }

  /* ---------- CSV / TSV ---------- */
  function parseTable(text) {
    text = String(text || '').replace(/^﻿/, '');
    var first = text.split('\n')[0] || '';
    var tabs = (first.match(/\t/g) || []).length, commas = (first.match(/,/g) || []).length, semis = (first.match(/;/g) || []).length;
    var d = tabs > 0 && tabs >= commas ? '\t' : (semis > commas ? ';' : ',');
    var rows = [], row = [], cell = '', q = false, i = 0, c;
    while (i < text.length) {
      c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i += 2; continue; } q = false; i++; continue; }
        cell += c; i++; continue;
      }
      if (c === '"' && cell === '') { q = true; i++; continue; }
      if (c === d) { row.push(cell); cell = ''; i++; continue; }
      if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = ''; rows.push(row); row = []; i++; continue;
      }
      cell += c; i++;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return clean(x) !== ''; }); });
  }

  /* ---------- หัวคอลัมน์ ---------- */
  var HEAD = [
    ['type', /^(ประเภท|ชนิด|รูปแบบ|type|kind)$/],
    ['sec', /^(หัวข้อ|หมวด|หมวดหมู่|บท|เรื่อง|section|topic|chapter)$/],
    ['q', /^(โจทย์|คำถาม|ข้อสอบ|question|q)$/],
    ['ans', /^(เฉลย|คำตอบ|answer|ans|key)$/],
    ['exp', /^(คำอธิบาย|อธิบาย|เหตุผล|เฉลยละเอียด|explanation|exp)$/],
    ['ref', /^(อ้างอิง|ที่มา|ref|source)$/],
    ['imgd', /^(imagedata|imgdata|imagebase64|base64|ภาพข้อมูล|ข้อมูลภาพ)$/],
    ['img', /^(ภาพ|รูป|รูปภาพ|ภาพประกอบ|image|img|url)$/],
    ['keep', /^(ไม่สลับ|ห้ามสลับ|keep)$/]
  ];
  var DEFAULT_COLS = ['type', 'sec', 'q', 'o1', 'o2', 'o3', 'o4', 'o5', 'o6', 'ans', 'exp', 'ref', 'img'];
  var LETTER = { 'ก': 0, 'ข': 1, 'ค': 2, 'ง': 3, 'จ': 4, 'ฉ': 5, 'a': 0, 'b': 1, 'c': 2, 'd': 3, 'e': 4, 'f': 5 };

  function mapHeader(cells) {
    var map = [], hit = 0;
    cells.forEach(function (raw, ci) {
      var h = clean(raw).toLowerCase().replace(/[\s\._\-]/g, '');
      var key = null;
      HEAD.forEach(function (p) { if (!key && p[1].test(h)) key = p[0]; });
      if (!key) {
        var m = h.match(/^(?:ตัวเลือก|ตัวเลือกที่|choice|option|opt|ข้อมูล|ข้อมูลที่|รายการ|ลำดับ|คู่|pair|item)?(\d{1,2})$/);
        if (m && +m[1] >= 1 && +m[1] <= 8) key = 'o' + m[1];
        else if (/^(?:ตัวเลือก)?([กขคงจฉ]|[a-f])$/.test(h)) key = 'o' + (LETTER[RegExp.$1] + 1);
      }
      if (key) hit++;
      map[ci] = key;
    });
    return hit >= 2 && map.indexOf('q') >= 0 ? map : null;
  }

  function typeOf(s) {
    s = clean(s).toLowerCase();
    if (!s) return '';
    if (/ปรนัย|เลือก|mcq|choice|multiple/.test(s)) return 'mcq';
    if (/จับคู่|match|pair/.test(s)) return 'match';
    if (/เรียง|order|sort|sequence/.test(s)) return 'order';
    if (/พิมพ์|เติม|ตอบสั้น|อัตนัย|text|short|fill|blank/.test(s)) return 'text';
    return '?';
  }
  function letterIdx(s) {
    s = thDigits(clean(s).replace(/[\.\)\(]/g, '')).toLowerCase();
    if (s in LETTER && s.length === 1) return LETTER[s];
    if (/^[1-6]$/.test(s)) return +s - 1;
    return -1;
  }
  function splitPair(s) {
    var m = String(s).match(/^(.*?)\s*(=>|->|→|⇒|::|\|)\s*(.*)$/);
    return m && clean(m[1]) && clean(m[3]) ? [clean(m[1]), clean(m[3])] : null;
  }
  function safeUrl(u) { u = clean(u); return /^(https?:\/\/|\.{0,2}\/?[\w\-\/\.]+\.(png|jpe?g|gif|webp|svg))/i.test(u) ? u : ''; }

  /* ---------- ตาราง -> คำถาม ---------- */
  function fromRows(rows, opt) {
    opt = opt || {};
    var res = { questions: [], sections: (opt.sections || []).map(function (s) { return { id: s.id, title: s.title, main: true }; }), errors: [], warnings: [] };
    if (!rows || !rows.length) { res.errors.push('ไม่พบข้อมูล'); return res; }
    var map = mapHeader(rows[0]), start = 1;
    if (!map) { map = DEFAULT_COLS; start = 0; res.warnings.push('ไม่พบแถวหัวคอลัมน์ ใช้ลำดับคอลัมน์มาตรฐาน: ' + DEFAULT_COLS.slice(0, 4).join(', ') + ' …'); }
    var secByTitle = {}, secN = 0;
    res.sections.forEach(function (s) { secByTitle[s.title] = s.id; var n = +String(s.id).replace(/\D/g, ''); if (n > secN) secN = n; });
    var no = opt.startNo || 1, prefix = opt.prefix || 'q';

    for (var r = start; r < rows.length; r++) {
      var row = rows[r], f = {}, opts = [], lineNo = r + 1;
      map.forEach(function (k, ci) {
        if (!k) return;
        var v = clean(row[ci]);
        if (/^o\d$/.test(k)) { if (v) opts[+k.slice(1) - 1] = v; } else f[k] = v;
      });
      opts = opts.filter(function (x) { return x !== undefined && x !== ''; });
      if (!f.q && !opts.length && !f.ans) continue;
      function bad(msg) { res.errors.push('แถว ' + lineNo + ': ' + msg + (f.q ? '  («' + f.q.slice(0, 28) + (f.q.length > 28 ? '…' : '') + '»)' : '')); }
      if (!f.q) { bad('ไม่มีโจทย์'); continue; }

      var t = typeOf(f.type);
      if (t === '?') { bad('ประเภท "' + f.type + '" ไม่รู้จัก (ใช้ ปรนัย / จับคู่ / เรียงลำดับ / พิมพ์ตอบ)'); continue; }
      if (!t) {   // เดาประเภท
        if (opts.length >= 2 && opts.every(function (o) { return splitPair(o); })) t = 'match';
        else if (opts.length >= 2 && letterIdx(f.ans) >= 0) t = 'mcq';
        else if (opts.length >= 2 && opts.indexOf(f.ans) >= 0) t = 'mcq';
        else if (!opts.length && f.ans) t = 'text';
        else if (opts.length >= 3 && !f.ans) t = 'order';
        else { bad('เดาประเภทข้อไม่ได้ กรุณาระบุคอลัมน์ "ประเภท"'); continue; }
      }

      var q = { type: t, q: f.q };
      if (t === 'mcq') {
        if (opts.length < 2) { bad('ปรนัยต้องมีตัวเลือกอย่างน้อย 2 ข้อ'); continue; }
        if (opts.length > 6) opts = opts.slice(0, 6);
        var a = letterIdx(f.ans);
        if (a < 0 || a >= opts.length) a = opts.indexOf(f.ans);
        if (a < 0) { bad('เฉลยไม่ถูกต้อง (ใส่ ก/ข/ค/ง หรือ A/B/C/D หรือ 1–' + opts.length + ')'); continue; }
        if (opts.length !== 4) res.warnings.push('แถว ' + lineNo + ': ปรนัยมี ' + opts.length + ' ตัวเลือก (ปกติ 4)');
        q.opts = opts; q.a = a;
      } else if (t === 'match') {
        var pairs = opts.map(splitPair);
        if (pairs.length < 2 || pairs.some(function (p) { return !p; })) { bad('จับคู่ต้องมี 2–6 คู่ เขียนเป็น "ซ้าย => ขวา" ในแต่ละช่องตัวเลือก'); continue; }
        if (pairs.length > 6) pairs = pairs.slice(0, 6);
        q.pairs = pairs;
      } else if (t === 'order') {
        if (opts.length < 3) { bad('เรียงลำดับต้องมีอย่างน้อย 3 รายการ (ใส่ตามลำดับที่ถูกต้อง)'); continue; }
        q.items = opts.slice(0, 7);
      } else {
        var answers = String(f.ans || '').split(/\s*[|;]\s*/).concat(opts).map(clean).filter(Boolean);
        if (!answers.length) { bad('พิมพ์ตอบต้องมีคำตอบในคอลัมน์ "เฉลย" (หลายคำตอบใช้ | คั่น)'); continue; }
        q.answers = answers; q.show = answers[0];
      }
      if (f.exp) q.exp = f.exp;
      if (f.ref) q.ref = f.ref;
      var u = f.img ? safeUrl(f.img) : '';
      if (f.imgd && /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(f.imgd)) { q.imgUrl = f.imgd; u = ''; }
      else if (f.img && !u) res.warnings.push('แถว ' + lineNo + ': ลิงก์ภาพใช้ไม่ได้ (ต้องขึ้นต้น http:// หรือ https:// หรือฝังภาพมาในช่อง imageData)');
      if (u) q.imgUrl = u;
      if (/^(1|y|yes|ใช่|จริง|true)$/i.test(f.keep || '')) q.keep = true;

      var st = f.sec || 'ทั่วไป';
      if (!secByTitle[st]) { secN++; var sid = 's' + secN; secByTitle[st] = sid; res.sections.push({ id: sid, title: st, main: true }); }
      q.sec = secByTitle[st];
      q.id = prefix + '_' + ('00' + no).slice(-3); no++;
      res.questions.push(q);
    }
    if (!res.questions.length && !res.errors.length) res.errors.push('ไม่พบคำถามที่ใช้ได้');
    return res;
  }

  /* ---------- ข้อสอบปรนัยจาก Word ---------- */
  var RE_Q = /^\s*(?:ข้อ\s*)?(\d{1,3})\s*[\.\)\-:：]\s*(\S.*)$/;
  var RE_OPT = /^\s*[\(\[]?([กขคงจ]|[A-Fa-f])\s*[\.\)\]:：]\s*(\S.*)$/;
  var RE_ANS = /^\s*(?:เฉลย|ตอบ|คำตอบ|ans(?:wer)?)\s*(?:ข้อ\s*\d+)?\s*[:：\-=]?\s*[\(\[]?\s*([กขคงจ]|[A-Fa-f]|[1-6])\s*[\)\]\.]?\s*(.*)$/i;
  var RE_EXP = /^\s*(?:อธิบาย|คำอธิบาย|เหตุผล|เฉลยละเอียด|exp(?:lanation)?)\s*[:：\-]\s*(.+)$/i;
  var RE_SEC = /^\s*(?:#+|หมวด(?:ที่)?\s*\d*\s*[:：]?|หัวข้อ\s*[:：]|ตอนที่\s*\d+\s*[:：]?)\s*(\S.*)$/;
  var RE_KEYHEAD = /^\s*(?:เฉลย|คำตอบ|answers?|key)\s*(?:ข้อสอบ|ทั้งหมด)?\s*[:：]?\s*$/i;

  function splitInlineOptions(line) {
    // "ก. xxx  ข. yyy  ค. zzz  ง. www" ในบรรทัดเดียว
    var re = /(?:^|\s)[\(\[]?([กขคงจ]|[A-Fa-f])[\.\)\]]\s+/g, idx = [], m;
    while ((m = re.exec(line))) idx.push({ k: m[1], at: m.index + (m[0].length - m[0].replace(/^\s+/, '').length), end: re.lastIndex });
    if (idx.length < 2) return null;
    var out = [];
    for (var i = 0; i < idx.length; i++) out.push({ k: idx[i].k, t: clean(line.slice(idx[i].end, i + 1 < idx.length ? idx[i + 1].at : line.length)) });
    return out;
  }

  function fromWordText(text, opt) {
    var lines = String(text || '').replace(/\r/g, '').split('\n');
    var blocks = [], cur = null, curSec = '', keyMode = false, key = {}, errors = [], warnings = [], last = null;
    function flush() { if (cur) blocks.push(cur); cur = null; last = null; }
    for (var i = 0; i < lines.length; i++) {
      var line = thDigits(lines[i]).replace(/​/g, '');
      if (!clean(line)) continue;
      if (RE_KEYHEAD.test(line)) { flush(); keyMode = true; continue; }
      var pairs = line.match(/(\d{1,3})\s*[\.\)\-:]?\s*([กขคงจ]|[A-Fa-f])(?![ก-๙A-Za-z])/g);
      if (keyMode || (pairs && pairs.length >= 3 && !RE_Q.test(line) && /^\s*(เฉลย|ตอบ|คำตอบ|ans|key)/i.test(line))) {
        var rg = /(\d{1,3})\s*[\.\)\-:]?\s*([กขคงจ]|[A-Fa-f])(?![ก-๙A-Za-z])/g, mm;
        while ((mm = rg.exec(line))) key[+mm[1]] = mm[2];
        keyMode = true; continue;
      }
      var ms = line.match(RE_SEC);
      if (ms && !RE_Q.test(line)) { flush(); curSec = clean(ms[1]); continue; }
      var mq = line.match(RE_Q);
      var mo = line.match(RE_OPT);
      var ma = line.match(RE_ANS);
      var me = line.match(RE_EXP);
      if (cur && ma) { cur.ans = ma[1]; if (clean(ma[2])) cur.exp = (cur.exp ? cur.exp + ' ' : '') + clean(ma[2]).replace(/^[:：\-]\s*/, ''); last = 'exp'; continue; }
      if (cur && me) { cur.exp = clean(me[1]); last = 'exp'; continue; }
      if (cur && cur.qDone !== false) {
        var inl = splitInlineOptions(line);
        if (inl && (mo || cur.opts.length === 0 || inl.length >= 3)) { inl.forEach(function (o) { cur.opts.push({ k: o.k, t: o.t }); }); last = 'opt'; continue; }
      }
      if (mo && cur && (cur.opts.length || !mq || /^[กขคง]$/.test(mo[1]) || /^[A-Fa-f]$/.test(mo[1]))) {
        if (!(mq && !cur.opts.length && !/^[กขคงจA-Fa-f]$/.test(mo[1]))) { cur.opts.push({ k: mo[1], t: clean(mo[2]) }); last = 'opt'; continue; }
      }
      if (mq) {
        flush();
        cur = { no: +mq[1], q: clean(mq[2]), opts: [], sec: curSec, line: i + 1 };
        last = 'q'; continue;
      }
      // บรรทัดต่อเนื่องของข้อเดิม
      if (cur) {
        if (last === 'opt' && cur.opts.length) cur.opts[cur.opts.length - 1].t += ' ' + clean(line);
        else if (last === 'exp') cur.exp += ' ' + clean(line);
        else cur.q += ' ' + clean(line);
      }
    }
    flush();
    // แปลงเป็นแถวตาราง แล้วใช้ fromRows
    var rows = [['ประเภท', 'หัวข้อ', 'โจทย์', 'ตัวเลือก1', 'ตัวเลือก2', 'ตัวเลือก3', 'ตัวเลือก4', 'ตัวเลือก5', 'ตัวเลือก6', 'เฉลย', 'คำอธิบาย']];
    blocks.forEach(function (b) {
      var ans = b.ans || key[b.no];
      if (b.opts.length < 2) { errors.push('ข้อ ' + b.no + ': ไม่พบตัวเลือก ก. ข. ค. ง. («' + b.q.slice(0, 24) + '…»)'); return; }
      if (!ans) { errors.push('ข้อ ' + b.no + ': ไม่พบเฉลย (เขียน "เฉลย: ข" ท้ายข้อ หรือรวมไว้ท้ายไฟล์)'); return; }
      var row = ['ปรนัย', b.sec, b.q];
      b.opts.slice(0, 6).forEach(function (o) { row.push(o.t); });
      while (row.length < 9) row.push('');
      row.push(ans); row.push(b.exp || '');
      rows.push(row);
    });
    var res = fromRows(rows, opt);
    res.errors = errors.concat(res.errors.map(function (e) { return e.replace(/^แถว \d+: /, ''); }));
    res.warnings = warnings.concat(res.warnings);
    if (!blocks.length) res.errors = ['ไม่พบข้อสอบ — ให้เขียนเป็น "1. โจทย์" ตามด้วย ก. ข. ค. ง. และ "เฉลย: ข" (หรือรวมเฉลยไว้ท้ายไฟล์)'];
    else if (errors.length) res.errors = res.errors.filter(function (e) { return e !== 'ไม่พบคำถามที่ใช้ได้'; });
    return res;
  }

  /* ---------- JSON ---------- */
  function fromJSON(text, opt) {
    var data;
    try { data = JSON.parse(text); } catch (e) { return { questions: [], sections: [], errors: ['ไฟล์ JSON อ่านไม่ได้: ' + e.message], warnings: [] }; }
    var list = Array.isArray(data) ? data : (data.questions || data.items || data.rows || data.data || []);
    // JSON ที่ใช้หัวคอลัมน์เป็นชื่อฟิลด์ (เช่น ประเภท, โจทย์, ตัวเลือก1, เฉลย, imageData) -> แปลงเป็นตาราง
    var objs = list.filter(function (x) { return x && typeof x === 'object' && !Array.isArray(x); });
    if (objs.length) {
      var keys = [], seen = {};
      objs.forEach(function (o) { Object.keys(o).forEach(function (k) { if (!seen[k]) { seen[k] = 1; keys.push(k); } }); });
      var mp = mapHeader(keys);
      if (mp && mp.indexOf('q') >= 0) {
        var trows = [keys];
        objs.forEach(function (o) { trows.push(keys.map(function (k) { var v = o[k]; return v == null ? '' : (typeof v === 'object' ? toArr(v).join(' | ') : String(v)); })); });
        return fromRows(trows, opt);
      }
    }
    var rows = [['ประเภท', 'หัวข้อ', 'โจทย์', 'ตัวเลือก1', 'ตัวเลือก2', 'ตัวเลือก3', 'ตัวเลือก4', 'ตัวเลือก5', 'ตัวเลือก6', 'เฉลย', 'คำอธิบาย', 'อ้างอิง', 'ภาพ']];
    list.forEach(function (q) {
      var t = q.type || 'mcq', o = [], a = '';
      if (t === 'mcq') { o = toArr(q.opts || q.options || q.choices); a = typeof q.a === 'number' ? 'กขคงจฉ'[q.a] : (q.a || q.answer || ''); }
      else if (t === 'match') o = toArr(q.pairs).map(function (p) { p = toArr(p); return p[0] + ' => ' + p[1]; });
      else if (t === 'order') o = toArr(q.items);
      else a = toArr(q.answers || q.answer).join(' | ');
      rows.push([t, q.section || q.sec || '', q.q || q.question || '', o[0] || '', o[1] || '', o[2] || '', o[3] || '', o[4] || '', o[5] || '', a, q.exp || q.explanation || '', q.ref || '', q.imgUrl || q.img || '']);
    });
    return fromRows(rows, opt);
  }

  /* ---------- ส่งออก / ตัวอย่าง ---------- */
  function csvCell(v) { v = String(v == null ? '' : v); return /[",\n\t]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function toCSV(pack) {
    var secT = {}; toArr(pack.sections).forEach(function (s) { secT[s.id] = s.title; });
    var lines = [['ประเภท', 'หัวข้อ', 'โจทย์', 'ตัวเลือก1', 'ตัวเลือก2', 'ตัวเลือก3', 'ตัวเลือก4', 'ตัวเลือก5', 'ตัวเลือก6', 'เฉลย', 'คำอธิบาย', 'อ้างอิง', 'ภาพ'].join(',')];
    var tn = { mcq: 'ปรนัย', match: 'จับคู่', order: 'เรียงลำดับ', text: 'พิมพ์ตอบ' };
    toArr(pack.questions).forEach(function (q0) {
      var q = normQ(q0), o = [], a = '';
      if (q.type === 'mcq') { o = q.opts; a = 'กขคงจฉ'[q.a]; }
      else if (q.type === 'match') o = q.pairs.map(function (p) { return p[0] + ' => ' + p[1]; });
      else if (q.type === 'order') o = q.items;
      else a = q.answers.join(' | ');
      var row = [tn[q.type], secT[q.sec] || q.secTitle || '', q.q];
      for (var i = 0; i < 6; i++) row.push(o[i] || '');
      row.push(a, q.exp || '', q.ref || '', q.imgUrl || '');
      lines.push(row.map(csvCell).join(','));
    });
    return '﻿' + lines.join('\n');
  }
  function template() {
    var rows = [
      ['ประเภท', 'หัวข้อ', 'โจทย์', 'ตัวเลือก1', 'ตัวเลือก2', 'ตัวเลือก3', 'ตัวเลือก4', 'ตัวเลือก5', 'ตัวเลือก6', 'เฉลย', 'คำอธิบาย', 'อ้างอิง', 'ภาพ'],
      ['ปรนัย', 'อัตราการเกิดปฏิกิริยา', 'ข้อใดทำให้อัตราการเกิดปฏิกิริยาเพิ่มขึ้น', 'ลดอุณหภูมิ', 'เพิ่มความเข้มข้นของสารตั้งต้น', 'เอาตัวเร่งปฏิกิริยาออก', 'ลดพื้นที่ผิวของสาร', '', '', 'ข', 'เพิ่มความเข้มข้นทำให้อนุภาคชนกันบ่อยขึ้น', '', ''],
      ['ปรนัย', 'อัตราการเกิดปฏิกิริยา', 'ตัวเร่งปฏิกิริยามีผลอย่างไร', 'เพิ่มพลังงานก่อกัมมันต์', 'ลดพลังงานก่อกัมมันต์', 'เปลี่ยนค่า ΔH', 'เปลี่ยนสมดุล', '', '', 'B', '', 'หน้า 12', ''],
      ['จับคู่', 'เคมีอินทรีย์', 'จับคู่หมู่ฟังก์ชันกับชื่อสารประกอบ', '-OH => แอลกอฮอล์', '-COOH => กรดคาร์บอกซิลิก', '-CHO => แอลดีไฮด์', '-NH2 => เอมีน', '', '', '', 'หมู่ฟังก์ชันกำหนดสมบัติของสาร', '', ''],
      ['เรียงลำดับ', 'การทดลอง', 'เรียงขั้นตอนการไทเทรตให้ถูกต้อง', 'ล้างบิวเรตต์ด้วยสารละลายมาตรฐาน', 'บรรจุสารละลายมาตรฐานลงบิวเรตต์', 'ปล่อยสารลงขวดรูปกรวยทีละน้อย', 'หยุดเมื่อสีเปลี่ยนถาวร', '', '', '', '', '', ''],
      ['พิมพ์ตอบ', 'สูตรเคมี', 'สูตรเคมีของน้ำคือข้อใด (พิมพ์เป็นภาษาอังกฤษ)', '', '', '', '', '', '', 'H2O | h2o | H₂O', 'น้ำประกอบด้วย H 2 อะตอม และ O 1 อะตอม', '', '']
    ];
    return '﻿' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\n');
  }

  /* ---------- จัดรูปหลังอ่านจากฐานข้อมูล ---------- */
  function normQ(q) {
    if (!q) return q;
    var o = {}; Object.keys(q).forEach(function (k) { o[k] = q[k]; });
    if (o.type === 'mcq') o.opts = toArr(o.opts).map(String);
    else if (o.type === 'match') o.pairs = toArr(o.pairs).map(function (p) { return toArr(p).map(String); });
    else if (o.type === 'order') o.items = toArr(o.items).map(String);
    else if (o.type === 'text') o.answers = toArr(o.answers).map(String);
    return o;
  }
  function normPack(p) {
    if (!p) return p;
    var o = { id: p.id, title: p.title, level: p.level || '', subject: p.subject || '', desc: p.desc || '', custom: true,
      createdAt: p.createdAt || 0, updatedAt: p.updatedAt || 0 };
    o.sections = toArr(p.sections).map(function (s) { return { id: s.id, title: s.title, main: s.main !== false }; });
    var qs = p.questions || {};
    o.questions = toArr(qs).map(normQ).filter(function (q) { return q && q.id; })
      .sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });
    return o;
  }

  var Bank = { parseTable: parseTable, fromRows: fromRows, fromWordText: fromWordText, fromJSON: fromJSON, toCSV: toCSV, template: template, normQ: normQ, normPack: normPack, toArr: toArr };
  if (typeof module !== 'undefined' && module.exports) module.exports = Bank;
  else root.Bank = Bank;
})(typeof window !== 'undefined' ? window : this);
