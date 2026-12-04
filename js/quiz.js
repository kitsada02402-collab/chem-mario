/* ============================================================
 * หน้าต่างคำถามในเกม  window.Quiz
 *   Quiz.prepare(q, rng)  -> สร้างชุดข้อสอบที่สลับตัวเลือกแล้ว
 *   Quiz.show(pq, { seconds, onAnswer(res)->{points,lifeLost,note}, onClose() })
 * ============================================================ */
(function () {
  'use strict';
  var ov, card, timerId = null, current = null;

  function $(id) { return document.getElementById(id); }
  function h(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }
  function shuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor((rng ? rng() : Math.random()) * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  var TH_DIGITS = '๐๑๒๓๔๕๖๗๘๙';
  function norm(s) {
    s = String(s == null ? '' : s).toLowerCase().trim();
    s = s.replace(/[๐-๙]/g, function (d) { return String(TH_DIGITS.indexOf(d)); });
    s = s.replace(/[\s​%,;:!?'"“”‘’()\[\]{}]/g, '');
    s = s.replace(/[–—−~]/g, '-');
    s = s.replace(/\.$/, '');
    return s;
  }
  var TYPE_LABEL = { mcq: 'ปรนัย', match: 'จับคู่', order: 'เรียงลำดับ', text: 'พิมพ์ตอบ' };
  var TYPE_HINT = {
    mcq: 'แตะคำตอบที่ถูกต้อง',
    match: 'แตะข้อทางซ้าย แล้วแตะคู่ทางขวา',
    order: 'แตะตามลำดับที่ถูกต้อง (แตะซ้ำเพื่อยกเลิก)',
    text: 'พิมพ์คำตอบสั้น ๆ แล้วกดส่ง'
  };

  /* ---------- เตรียมข้อ ---------- */
  function prepare(q, rng) {
    var p = { q: q, id: q.id, type: q.type };
    if (q.type === 'mcq') {
      var arr = q.opts.map(function (t, i) { return { t: t, ok: i === q.a }; });
      p.opts = q.keep ? arr : shuffle(arr, rng);   // keep: ตัวเลือกผูกกับภาพ (A B C D) ห้ามสลับ
    } else if (q.type === 'match') {
      p.left = q.pairs.map(function (pr, i) { return { t: pr[0], i: i }; });
      var rb = q.pairs.map(function (pr, i) { return { t: pr[1], i: i }; });
      for (var tr = 0; tr < 6; tr++) {                    // ไม่ให้ฝั่งขวาตรงคู่กับฝั่งซ้ายทุกแถว
        p.right = shuffle(rb, rng);
        if (p.right.some(function (it, k) { return it.i !== k; })) break;
      }
    } else if (q.type === 'order') {
      var base = q.items.map(function (t, i) { return { t: t, i: i }; });
      for (var tries = 0; tries < 6; tries++) {           // ไม่ให้ขึ้นมาเรียงถูกอยู่แล้ว
        p.items = shuffle(base, rng);
        if (p.items.some(function (it, k) { return it.i !== k; })) break;
      }
    }
    return p;
  }

  function answerText(pq) {
    var q = pq.q;
    if (q.type === 'mcq') return q.opts[q.a];
    if (q.type === 'text') return q.show || q.answers[0];
    if (q.type === 'order') return q.items.map(function (t, i) { return (i + 1) + '. ' + t; }).join('\n');
    if (q.type === 'match') return q.pairs.map(function (pr) { return pr[0] + '  →  ' + pr[1]; }).join('\n');
    return '';
  }

  /* ---------- แสดงข้อ ---------- */
  function show(pq, opts) {
    ov = ov || $('quizOv');
    card = card || $('quizCard');
    current = { pq: pq, opts: opts, done: false, t0: performance.now(), total: opts.seconds * 1000 };
    card.innerHTML = '';
    card.className = 'qcard type-' + pq.type;

    var head = h('div', 'qhead');
    head.appendChild(h('span', 'qbadge', TYPE_LABEL[pq.type] || ''));
    head.appendChild(h('span', 'qhint', TYPE_HINT[pq.type] || ''));
    var tm = h('span', 'qtime', Math.ceil(opts.seconds) + ' วิ');
    tm.id = 'qTimeTxt';
    head.appendChild(tm);
    card.appendChild(head);

    var bar = h('div', 'qbar'); var fill = h('div', 'qfill'); fill.id = 'qFill'; bar.appendChild(fill);
    card.appendChild(bar);

    var body = h('div', 'qbody'); body.id = 'qBody';
    var left = h('div', 'qleft');
    left.appendChild(h('div', 'qtext', pq.q.q));
    if (pq.q.svg) { var im = h('div', 'qimg'); im.innerHTML = pq.q.svg; left.appendChild(im); }
    if (pq.q.imgUrl) { var im2 = h('div', 'qimg'); var pic = document.createElement('img'); pic.src = pq.q.imgUrl; pic.alt = ''; im2.appendChild(pic); left.appendChild(im2); }
    var right = h('div', 'qright'); right.id = 'qRight';
    body.appendChild(left); body.appendChild(right);
    card.appendChild(body);

    if (pq.type === 'mcq') buildMcq(pq, right);
    else if (pq.type === 'match') buildMatch(pq, right);
    else if (pq.type === 'order') buildOrder(pq, right);
    else buildText(pq, right);

    ov.classList.remove('hidden');
    tick();
    clearInterval(timerId);
    timerId = setInterval(tick, 100);
  }

  function tick() {
    if (!current || current.done) return;
    var left = current.total - (performance.now() - current.t0);
    var f = $('qFill'), t = $('qTimeTxt');
    var frac = Math.max(0, left / current.total);
    if (f) { f.style.width = (frac * 100) + '%'; f.className = 'qfill' + (frac < 0.25 ? ' low' : ''); }
    if (t) t.textContent = Math.max(0, Math.ceil(left / 1000)) + ' วิ';
    if (left <= 0) finish(false, true);
  }

  function finish(correct, timedOut) {
    if (!current || current.done) return;
    current.done = true;
    clearInterval(timerId);
    var ms = Math.min(current.total, performance.now() - current.t0);
    var res = { correct: !!correct, timedOut: !!timedOut, ms: Math.round(ms), frac: Math.max(0, 1 - ms / current.total) };
    var extra = (current.opts.onAnswer && current.opts.onAnswer(res)) || {};
    renderFeedback(res, extra);
  }

  function renderFeedback(res, extra) {
    var pq = current.pq, q = pq.q;
    var right = $('qRight');
    right.innerHTML = '';
    var box = h('div', 'qfb ' + (res.correct ? 'ok' : 'no'));
    box.appendChild(h('div', 'qverdict', res.correct ? '✅ ถูกต้อง!' : (res.timedOut ? '⏰ หมดเวลา' : '❌ ยังไม่ถูก')));
    if (!res.correct) {
      box.appendChild(h('div', 'qlabel', 'คำตอบที่ถูก'));
      box.appendChild(h('div', 'qans', answerText(pq)));
    }
    box.appendChild(h('div', 'qexp', q.exp || ''));
    if (q.ref) box.appendChild(h('div', 'qref', 'อ้างอิง: เล่ม ' + q.ref));
    var chips = h('div', 'qchips');
    if (extra.points) chips.appendChild(h('span', 'chip good', '+' + extra.points + ' คะแนน'));
    if (extra.lifeLost) chips.appendChild(h('span', 'chip bad', '−1 ชีวิต'));
    if (extra.note) chips.appendChild(h('span', 'chip', extra.note));
    box.appendChild(chips);
    var btn = h('button', 'btn primary big', 'เล่นต่อ ▶');
    btn.id = 'qNext';
    btn.onclick = close;
    box.appendChild(btn);
    right.appendChild(box);
    setTimeout(function () { btn.focus(); }, 50);
  }

  function close() {
    if (!current) return;
    var cb = current.opts.onClose;
    current = null;
    clearInterval(timerId);
    ov.classList.add('hidden');
    cb && cb();
  }
  function abort() { current = null; clearInterval(timerId); ov && ov.classList.add('hidden'); }

  /* ---------- ปรนัย ---------- */
  function buildMcq(pq, root) {
    var list = h('div', 'opts');
    pq.opts.forEach(function (o, i) {
      var b = h('button', 'opt');
      b.appendChild(h('span', 'optk', String.fromCharCode(65 + i)));
      b.appendChild(h('span', 'optt', o.t));
      b.onclick = function () {
        if (current.done) return;
        b.classList.add('picked');
        finish(o.ok, false);
      };
      list.appendChild(b);
    });
    root.appendChild(list);
  }

  /* ---------- จับคู่ ---------- */
  function buildMatch(pq, root) {
    var wrap = h('div', 'match');
    var colL = h('div', 'mcol'), colR = h('div', 'mcol');
    var pairs = {};           // leftIndex -> rightIndex
    var sel = null;           // left index ที่เลือกอยู่
    var COLORS = ['#ff7fa0', '#4fc383', '#ffb04a', '#6aa6ff'];
    var lb = [], rb = [];
    var btn = h('button', 'btn primary big', 'ตรวจคำตอบ ✔');
    btn.disabled = true;

    function usedRight(ri) { for (var k in pairs) if (pairs[k] === ri) return +k; return -1; }
    function paint() {
      lb.forEach(function (b, i) {
        b.style.borderColor = ''; b.style.background = '';
        b.classList.toggle('sel', sel === i);
        if (pairs[i] !== undefined) { b.style.borderColor = COLORS[i % 4]; b.style.background = COLORS[i % 4] + '22'; }
      });
      rb.forEach(function (b, ri) {
        b.style.borderColor = ''; b.style.background = '';
        // หาซ้ายที่จับกับขวาตำแหน่ง ri
        var owner = -1; for (var k in pairs) if (pairs[k] === ri) owner = +k;
        if (owner >= 0) { b.style.borderColor = COLORS[owner % 4]; b.style.background = COLORS[owner % 4] + '22'; }
      });
      btn.disabled = Object.keys(pairs).length !== pq.left.length;
    }
    pq.left.forEach(function (it, i) {
      var b = h('button', 'mitem', it.t);
      b.onclick = function () {
        if (current.done) return;
        if (pairs[i] !== undefined) { delete pairs[i]; sel = i; }
        else sel = (sel === i ? null : i);
        paint();
      };
      lb.push(b); colL.appendChild(b);
    });
    pq.right.forEach(function (it, ri) {
      var b = h('button', 'mitem', it.t);
      b.onclick = function () {
        if (current.done) return;
        var owner = -1; for (var k in pairs) if (pairs[k] === ri) owner = +k;
        if (owner >= 0) { delete pairs[owner]; sel = owner; paint(); return; }
        if (sel === null) {
          // ถ้ายังไม่ได้เลือกซ้าย ให้เลือกข้อซ้ายที่ยังว่างข้อแรกอัตโนมัติ
          for (var i = 0; i < pq.left.length; i++) if (pairs[i] === undefined) { sel = i; break; }
        }
        if (sel === null) return;
        pairs[sel] = ri;
        sel = null;
        for (var j = 0; j < pq.left.length; j++) if (pairs[j] === undefined) { sel = j; break; }
        paint();
      };
      rb.push(b); colR.appendChild(b);
    });
    wrap.appendChild(colL); wrap.appendChild(colR);
    root.appendChild(wrap);
    btn.onclick = function () {
      if (current.done) return;
      var ok = true;
      pq.left.forEach(function (it, i) { if (pq.right[pairs[i]].i !== it.i) ok = false; });
      finish(ok, false);
    };
    root.appendChild(btn);
    sel = 0; paint();
  }

  /* ---------- เรียงลำดับ ---------- */
  function buildOrder(pq, root) {
    var seq = [];
    var list = h('div', 'ordl');
    var btn = h('button', 'btn primary big', 'ตรวจคำตอบ ✔');
    var reset = h('button', 'btn ghost', 'ล้างใหม่');
    var chips = [];
    function paint() {
      chips.forEach(function (c, idx) {
        var pos = seq.indexOf(idx);
        c.classList.toggle('sel', pos >= 0);
        c.firstChild.textContent = pos >= 0 ? (pos + 1) : '';
      });
      btn.disabled = seq.length !== pq.items.length;
    }
    pq.items.forEach(function (it, idx) {
      var c = h('button', 'ordi');
      c.appendChild(h('span', 'ordn', ''));
      c.appendChild(h('span', 'ordt', it.t));
      c.onclick = function () {
        if (current.done) return;
        var pos = seq.indexOf(idx);
        if (pos >= 0) seq.splice(pos, 1); else seq.push(idx);
        paint();
      };
      chips.push(c); list.appendChild(c);
    });
    root.appendChild(list);
    var row = h('div', 'qrow'); row.appendChild(reset); row.appendChild(btn); root.appendChild(row);
    reset.onclick = function () { if (!current.done) { seq = []; paint(); } };
    btn.onclick = function () {
      if (current.done) return;
      var ok = seq.every(function (idx, pos) { return pq.items[idx].i === pos; });
      finish(ok, false);
    };
    paint();
  }

  /* ---------- พิมพ์ตอบ ---------- */
  function buildText(pq, root) {
    var inp = h('input', 'tin'); inp.type = 'text'; inp.autocomplete = 'off'; inp.placeholder = 'พิมพ์คำตอบที่นี่';
    var btn = h('button', 'btn primary big', 'ส่งคำตอบ ✔');
    function submit() {
      if (current.done) return;
      var v = norm(inp.value);
      if (!v) return;
      var ok = pq.q.answers.some(function (a) { return norm(a) === v; });
      finish(ok, false);
    }
    btn.onclick = submit;
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    root.appendChild(inp); root.appendChild(btn);
    setTimeout(function () { inp.focus(); }, 80);
  }

  window.Quiz = { prepare: prepare, show: show, abort: abort, norm: norm, shuffle: shuffle, answerText: answerText,
    isOpen: function () { return !!current; } };
})();
