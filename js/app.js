/* ============================================================
 * ตัวควบคุมแอป: หน้าจอ ห้อง นักเรียน ครู
 * โครงสร้างข้อมูล (ใต้ mario/ ในฐานข้อมูล)
 *   (Firebase) ครูใช้รหัสเดียวกับเกมบันไดงู: admins/{uid} = config/teacherPass ตรวจโดยกฎฐานข้อมูล
 *   (โหมดทดลองในเครื่อง) config/teacherHash  แฮชรหัสผ่านครู
 *   roomIndex/{code}                         รายการห้องสำหรับหน้าครู
 *   rooms/{code}/meta                        ตั้งค่าห้อง (โหมด เวลา ข้อสอบ seed สถานะ startAt endAt)
 *   rooms/{code}/players/{uid}               ข้อมูลผู้เล่นเต็ม (หน้าครูฟังโหนดนี้)
 *   rooms/{code}/prof/{uid}                  ชื่อ ห้อง สีจุด ชุดที่แต่ง av (เขียนครั้งเดียว นักเรียนฟังโหนดนี้)
 *   rooms/{code}/live/{uid}                  "คะแนน,ความคืบหน้า%,เวลาเข้าเส้นชัย" (สั้น ๆ ประหยัดข้อมูล)
 *   rooms/{code}/pos/{uid}                   ตำแหน่งในด่าน "x,y,ทิศ,ท่า" (โหมดเล่นรวมกัน)
 *   rooms/{code}/answers/{uid}/{qid}         ผลตอบรายข้อ {c:1|0, ms}
 * ============================================================ */
(function () {
  'use strict';
  var TEACHER_HASH_PATH = 'config/teacherHash';   // ใช้เฉพาะโหมดทดลองในเครื่อง
  var PACKS = window.QPACKS || [];
  var Q_BY_ID = {};
  PACKS.forEach(function (p) { p.questions.forEach(function (q) { Q_BY_ID[q.id] = q; }); });
  var TYPE_MULT = { mcq: 1, text: 1.5, match: 2, order: 2 };
  var SEC_TITLE = {};
  PACKS.forEach(function (p) { p.sections.forEach(function (s) { SEC_TITLE[s.id] = s.title; }); });
  function registerPack(p) {   // ชุดข้อสอบของครูที่โหลดจากฐานข้อมูล
    var st = {}; p.sections.forEach(function (s) { st[s.id] = s.title; });
    p.questions.forEach(function (q) { q.secTitle = st[q.sec] || q.secTitle || ''; Q_BY_ID[q.id] = q; });
  }
  function registerQbank(qb) {   // สำเนาข้อสอบที่เก็บไว้ในห้อง (ชุดของครู)
    Object.keys(qb || {}).forEach(function (k) { var q = Bank.normQ(qb[k]); if (q && q.id) { var old = Q_BY_ID[q.id]; if (!q.secTitle && old && old.secTitle) q.secTitle = old.secTitle; Q_BY_ID[q.id] = q; } });
  }

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toArr(v) { return Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.keys(v).map(function (k) { return v[k]; }) : []); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rint(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function mmss(ms) { ms = Math.max(0, Math.round(ms / 1000)); return Math.floor(ms / 60) + ':' + ('0' + (ms % 60)).slice(-2); }
  function show(id) {
    ['scrHome', 'scrJoin', 'scrDress', 'scrTLogin', 'scrTHome', 'scrBank', 'scrTRoom', 'scrGame', 'scrResult'].forEach(function (s) { $(s).classList.toggle('hidden', s !== id); });
    var full = id === 'scrGame' || id === 'scrDress';
    document.body.classList.toggle('ingame', full);
    document.documentElement.classList.toggle('ingame', full);
    homeScene(id === 'scrHome');
    if (window.Viewport) Viewport.settle();
  }
  // ฉากหลังหน้าแรก: ตัวละครสามมิติในชุดต่าง ๆ (สุ่มจากชุดสำเร็จ)
  var homeOn = false;
  function homeScene(on) {
    if (on === homeOn || !(window.World3D && World3D.supported())) return;
    homeOn = on;
    if (!on) { World3D.stageStop(); return; }
    var idx = Avatar.PRESETS.map(function (_, i) { return i; }).sort(function () { return Math.random() - 0.5; }), wide = window.innerWidth > window.innerHeight, sx = [[], []];
    idx.forEach(function (i) { sx[+Avatar.PRESETS[i][1].charAt(0)].push(i); }); idx = idx.map(function (_, k) { return sx[k % 2][k >> 1]; });   // สลับหญิง-ชายในหน้าแรก
    World3D.stage($('homeStage'), { list: idx.slice(0, wide ? 4 : 3).map(function (i) { return Avatar.PRESETS[i][1]; }), dx: wide ? 0.95 : 0.78, mode: 'home', vh: wide ? 2.95 : 2.5, fy: wide ? 0.41 : -0.05, ox: wide ? 0.17 : 0 });
  }
  function modal(html, btns) {
    $('modalBody').innerHTML = html;
    var b = $('modalBtns'); b.innerHTML = '';
    (btns || [{ label: 'ตกลง' }]).forEach(function (x) {
      var el = document.createElement('button'); el.className = 'btn ' + (x.cls || 'ghost'); el.textContent = x.label;
      el.onclick = function () { $('modal').classList.add('hidden'); x.fn && x.fn(); };
      b.appendChild(el);
    });
    $('modal').classList.remove('hidden');
  }
  function toast(msg, ms) {
    var t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.add('hidden'); }, ms || 3200);
  }
  function sha(str) {
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode('mario|' + str)).then(function (b) {
        return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      });
    }
    var h = 5381; for (var i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return Promise.resolve('d' + h);
  }
  function enterFull() {
    try {
      var el = document.documentElement;
      var p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : null;
      if (p && p.then) p.then(function () { return screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); }).catch(function () { });
    } catch (e) { }
  }
  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen && document.exitFullscreen(); else enterFull();
  }
  function ranked(players) {
    return Object.keys(players || {}).map(function (uid) { var o = Object.assign({}, players[uid]); o.uid = uid; return o; })
      .sort(function (a, b) {
        return (b.score || 0) - (a.score || 0) || ((b.fin ? 1 : 0) - (a.fin ? 1 : 0)) || ((a.fin && b.fin) ? a.fin - b.fin : 0) || (b.correct || 0) - (a.correct || 0);
      });
  }
  function liveStr(o) { return (o.score || 0) + ',' + (o.prog || 0) + ',' + (o.fin || 0); }
  function plainQ(q) { return q ? q.q : '(ข้อที่ถูกลบ)'; }

  /* ============================================================
   *  หน้าแรก / นักเรียนเข้าห้อง
   * ============================================================ */
  var J = { code: null, meta: null, av: null };

  function initHome() {
    if (DB.mode === 'local') $('modeNote').textContent = DB.hasConfig
      ? '⚠ เชื่อมต่อ Firebase ไม่ได้ (ตรวจอินเทอร์เน็ต หรือเครือข่ายโรงเรียนอาจบล็อก gstatic.com) ตอนนี้เป็นโหมดทดลองในเครื่อง เล่นข้ามเครื่องไม่ได้'
      : '⚠ โหมดทดลองในเครื่อง: ยังไม่ได้ใส่ค่า Firebase ใช้ได้เฉพาะในเบราว์เซอร์นี้ (เปิดหลายแท็บเพื่อลองเล่นได้)';
    var r = new URLSearchParams(location.search).get('room');
    if (r) { $('inRoom').value = r; goJoin(); }
    else if (new URLSearchParams(location.search).has('teacher')) goTeacher();
    else show('scrHome');
  }

  function goJoin() {
    var code = $('inRoom').value.replace(/\D/g, '');
    if (code.length < 4) { toast('กรุณาใส่รหัสห้อง 4–6 หลัก'); show('scrHome'); return; }
    DB.get('rooms/' + code + '/meta').then(function (meta) {
      if (!meta) { toast('ไม่พบห้องรหัส ' + code); show('scrHome'); return; }
      if (meta.status === 'ended') { toast('ห้องนี้จบเกมแล้ว'); show('scrHome'); return; }
      J.code = code; J.meta = meta;
      $('joinCode').textContent = code;
      $('joinInfo').textContent = (meta.title ? meta.title + ' · ' : '') + (meta.mode === 'solo' ? 'เล่นแยก' : 'เล่นรวมกัน') + ' · ' + meta.nq + ' ข้อ · ' + meta.dur + ' นาที';
      var prof = {}; try { prof = JSON.parse(localStorage.getItem('mario_profile') || '{}'); } catch (e) { }
      $('inName').value = prof.name || ''; $('inCls').value = prof.cls || ''; $('inNo').value = prof.no || '';
      $('joinErr').classList.add('hidden');
      show('scrJoin');
    });
  }

  function doJoin() {
    var name = $('inName').value.trim(), cls = $('inCls').value.trim(), no = $('inNo').value.trim();
    var err = $('joinErr');
    if (!name) { err.textContent = 'กรุณาใส่ชื่อเล่น'; err.classList.remove('hidden'); return; }
    if (!cls) { err.textContent = 'กรุณาใส่ห้อง เช่น 6/7'; err.classList.remove('hidden'); return; }
    err.classList.add('hidden');
    localStorage.setItem('mario_profile', JSON.stringify({ name: name, cls: cls, no: no }));
    var code = J.code, key = 'mario_uid_' + code;
    var uid = DB.uid || localStorage.getItem(key);   // Firebase: ใช้ uid จากการล็อกอินแบบไม่ระบุตัวตน (กฎฐานข้อมูลบังคับ)
    if (!uid) { uid = 'u' + Math.random().toString(36).slice(2, 10); localStorage.setItem(key, uid); }
    if (!J.av) {   // เลือกเครื่องแต่งกายก่อน แล้วค่อยเข้าห้อง
      $('dressName').textContent = name;
      show('scrDress');
      Dress.open({ av: Dress.saved(), onBack: function () { show('scrJoin'); }, onDone: function (av) { J.av = av; doJoin(); J.av = null; } });
      return;
    }
    var av = J.av, color = Avatar.dotColor(av);
    enterFull();
    DB.get('rooms/' + code + '/meta').then(function (meta) {
      if (!meta || meta.status === 'ended') { toast('ห้องนี้จบเกมแล้ว'); show('scrHome'); return; }
      DB.get('rooms/' + code + '/players/' + uid).then(function (old) {
        var rec;
        if (old) {
          rec = old; rec.name = name; rec.cls = cls; rec.no = no; rec.on = 1;
          rec.av = av; rec.color = color; delete rec.hat;
        } else {
          rec = { name: name, cls: cls, no: no, color: color, av: av, joinedAt: DB.now(), score: 0, lives: meta.lives, coins: 0, correct: 0, wrong: 0, prog: 0, fin: 0, deaths: 0, cp: -1, st: 'lobby', on: 1 };
        }
        if (meta.mode === 'solo' && !rec.t0) rec.t0 = DB.now() + 4000;
        DB.set('rooms/' + code + '/prof/' + uid, { name: rec.name, cls: rec.cls, color: rec.color, av: rec.av });
        DB.set('rooms/' + code + '/live/' + uid, liveStr(rec));
        DB.set('rooms/' + code + '/players/' + uid, rec).then(function () {
          DB.onDisconnect('rooms/' + code + '/players/' + uid + '/on', 0);
          enterGame(code, uid, rec, meta);
        });
      });
    });
  }

  /* ============================================================
   *  เกม (ฝั่งนักเรียน)
   * ============================================================ */
  var S = null;   // สถานะเซสชันเกม

  function enterGame(code, uid, rec, meta) {
    leaveGame(true);
    S = { code: code, uid: uid, rec: rec, meta: meta, players: {}, unsub: [], results: [], ended: false, shownRes: false, finishShown: false };
    var base = 'rooms/' + code + '/';
    show('scrGame');
    $('hudRace').querySelectorAll('.tdot').forEach(function (e) { e.remove(); });
    $('waitBanner').classList.add('hidden'); $('countdown').classList.add('hidden');

    // ด่าน + ลำดับคำถามของแต่ละคน
    var lv = Level.build(meta.seed, meta.nq);
    var rng = Level.rngFrom(Level.hashStr(uid + '|' + meta.seed));
    var order = Quiz.shuffle(toArr(meta.qids), rng).slice(0, meta.nq);
    S.order = order;

    var pre = meta.custom ? DB.get(base + 'qbank').then(registerQbank) : Promise.resolve();
    pre.then(function () { return DB.get(base + 'answers/' + uid); }).then(function (ans) {
      ans = ans || {};
      var used = [];
      order.forEach(function (qid, i) { if (ans[qid]) used.push(i); });
      var restore = { score: rec.score || 0, lives: rec.lives || meta.lives, coins: rec.coins || 0, correct: rec.correct || 0, wrong: rec.wrong || 0,
        prog: (rec.prog || 0) / 100, cp: rec.cp !== undefined ? rec.cp : -1, deaths: rec.deaths || 0, finished: !!rec.fin, finishedAt: rec.fin || 0, usedIdx: used };
      Object.keys(ans).forEach(function (qid) { S.results.push({ qid: qid, ok: !!ans[qid].c }); });

      var together = meta.mode !== 'solo';
      S.cfg = { startAt: together ? meta.startAt : rec.t0, endAt: together ? meta.endAt : (rec.t0 + meta.dur * 60000), lives: meta.lives, penalty: meta.penalty, share: together };

      Game.start({
        canvas: $('cv'), cfg: S.cfg, level: lv, me: { uid: uid, name: rec.name, color: rec.color, av: rec.av }, restore: restore,
        hooks: {
          now: function () { return DB.now(); },
          onAsk: function (idx) { onAsk(idx); },
          onStats: function (o) {
            DB.update(base + 'players/' + uid, { score: o.score, lives: o.lives, coins: o.coins, correct: o.correct, wrong: o.wrong, prog: o.prog, deaths: o.deaths, cp: o.cp, fin: o.fin, st: o.st, on: 1 });
            var ls = liveStr(o); if (ls !== S.lastLive) { S.lastLive = ls; DB.set(base + 'live/' + uid, ls); }
          },
          onPos: function (str) { DB.set(base + 'pos/' + uid, str); },
          onView: function (str) { var r = DB.set(base + 'view/' + uid, str); if (r && r.catch) r.catch(function () { }); },
          onFinish: function () { onFinish(); },
          onTimeUp: function () { setTimeout(function () { Quiz.abort(); showResults(); }, 600); },
          onToast: function (m) { toast(m, 4200); }
        }
      });

      // ฟังข้อมูลห้อง
      S.unsub.push(DB.on(base + 'meta', function (m) {
        if (!m || !S) return;
        S.meta = m;
        if (m.mode !== 'solo') { Game.setCfg({ startAt: m.startAt, endAt: m.endAt }); S.cfg.startAt = m.startAt; S.cfg.endAt = m.endAt; }
        Game.setWatched(!S.ended && m.status !== 'ended' && String(m.watch || '').split(',').indexOf(S.uid) >= 0);   // ครูกำลังดูเราอยู่ → ส่งตำแหน่งถี่ขึ้น
        if (m.status === 'ended' && !S.ended) { S.ended = true; S.resDirty = true; Quiz.abort(); showResults(); }
      }));
      // นักเรียนไม่ฟัง players ทั้งก้อน (ข้อมูลเปลี่ยนบ่อย 50 คน × 50 เครื่อง = เปลืองโควตา) ฟังเฉพาะโหนดย่อที่จำเป็น
      S.unsub.push(DB.onChild(base + 'prof', {
        added: onProf, changed: onProf,
        removed: function (k) { delete S.players[k]; Game.removeGhost(k); S.resDirty = true; }
      }));
      S.unsub.push(DB.onChild(base + 'live', { added: onLive, changed: onLive, removed: function () { } }));
      if (rec.fin) { S.finishShown = true; setTimeout(showResults, 400); }   // รีเฟรชหลังเข้าเส้นชัยแล้ว
      if (together) {
        S.unsub.push(DB.onChild(base + 'pos', {
          added: function (k, v) { Game.moveGhost(k, v); },
          changed: function (k, v) { Game.moveGhost(k, v); },
          removed: function (k) { Game.removeGhost(k); }
        }));
      }
      S.tick = setInterval(hudTick, 200);
      S.race = setInterval(raceTick, 600);
      hudTick(); raceTick();
    });
  }

  function pl(k) { return S.players[k] || (S.players[k] = { score: 0, prog: 0, fin: 0 }); }
  function onProf(k, v) {
    if (!S || !v) return;
    var p = pl(k); p.name = v.name; p.cls = v.cls; p.color = v.color; p.av = v.av;
    if (k !== S.uid && S.cfg && S.cfg.share) Game.setGhost(k, { name: v.name, color: v.color, av: v.av });
    S.resDirty = true;
  }
  function onLive(k, v) {
    if (!S) return;
    var a = String(v || '').split(','), p = pl(k);
    p.score = +a[0] || 0; p.prog = +a[1] || 0; p.fin = +a[2] || 0;
    S.resDirty = true;
  }
  function syncMe(st) {   // ใช้คะแนนสดของตัวเองแทนค่าที่รอส่งขึ้นฐานข้อมูล
    var p = S.players[S.uid]; if (!p || !st) return;
    p.score = st.score; p.prog = Math.round(st.maxProg * 1000) / 10; if (st.finished) p.fin = p.fin || 1;
  }

  function onAsk(idx) {
    ['left', 'right', 'jump'].forEach(function (k) { Game.setKey(k, false); });
    ['btnL', 'btnR', 'btnJ'].forEach(function (id) { $(id).classList.remove('on'); });
    var qid = S.order[idx], q = Q_BY_ID[qid];
    if (!q) { Game.endAsk(); return; }
    var pq = Quiz.prepare(q, Math.random);
    var secs = clamp(Math.round(S.meta.ans * (TYPE_MULT[q.type] || 1)), 8, 150);
    Quiz.show(pq, {
      seconds: secs,
      onAnswer: function (res) {
        var out = Game.applyAnswer(res);
        S.results.push({ qid: qid, ok: res.correct });
        DB.set('rooms/' + S.code + '/answers/' + S.uid + '/' + qid, { c: res.correct ? 1 : 0, ms: res.ms, to: res.timedOut ? 1 : 0 });
        return out;
      },
      onClose: function () { Game.endAsk(); }
    });
  }

  function onFinish() {
    if (S.finishShown) return; S.finishShown = true;
    var st = Game.getState();
    var b = $('waitBanner');
    b.dataset.k = '';
    b.innerHTML = '🏁 ถึงเส้นชัยแล้ว!<small>คะแนนของคุณ ' + st.score + ' · กำลังไปหน้าอันดับ</small>';
    b.classList.remove('hidden');
    setTimeout(function () { b.classList.add('hidden'); showResults(); }, 3800);
  }

  var shown = {};
  function put(id, v, html) { v = String(v); var e = $(id); if (shown[id] === v && e.dataset.k === '1') return; shown[id] = v; e.dataset.k = '1'; if (html) e.innerHTML = v; else e.textContent = v; }   // แตะหน้าจอเฉพาะเมื่อค่าเปลี่ยน กันภาพสะดุด
  function hudTick() {
    if (!S) return;
    var st = Game.getState(); if (!st) return;
    syncMe(st);
    var now = DB.now(), m = S.meta, cfg = S.cfg;
    put('hLives', '❤️ ' + st.lives);
    put('hCoins', '🪙 ' + st.coins);
    put('hScore', st.score);
    // เวลา
    if (cfg.endAt && cfg.startAt && now >= cfg.startAt) put('hTime', '⏱ ' + mmss(cfg.endAt - now));
    else put('hTime', '⏱ ' + m.dur + ':00');
    // อันดับ
    var rk = ranked(S.players).filter(function (p) { return p.name; }), pos = 0;
    rk.forEach(function (p, i) { if (p.uid === S.uid) pos = i + 1; });
    put('hRank', 'อันดับ ' + (pos || '-') + '/' + rk.length);
    var mb = '';
    rk.slice(0, 3).forEach(function (p, i) { mb += '<div class="' + (p.uid === S.uid ? 'me' : '') + '"><span>' + (i + 1) + '. ' + esc(p.name) + '</span><b>' + (p.score || 0) + '</b></div>'; });
    if (pos > 3) mb += '<div class="me"><span>' + pos + '. ' + esc(S.rec.name) + '</span><b>' + st.score + '</b></div>';
    put('miniBoard', mb, 1);
    // นับถอยหลัง / แบนเนอร์รอ
    var cd = $('countdown'), wb = $('waitBanner');
    if (cfg.startAt && now < cfg.startAt) {
      var sec = Math.ceil((cfg.startAt - now) / 1000);
      wb.classList.add('hidden');
      if (sec <= 5) setCount(String(sec)); else cd.classList.add('hidden');
    } else if (cfg.startAt && now - cfg.startAt < 1300) setCount('ไป!');
    else cd.classList.add('hidden');
    if (!cfg.startAt && st.state === 'lobby') {
      var n = Object.keys(S.players).length;
      put('waitBanner', '🏫 ห้องเรียนเตรียมพร้อม<small>รอครูกดเริ่มเกม · มี ' + n + ' คนอยู่ในห้อง · เดินเล่นรอได้เลย</small>', 1);
      wb.classList.remove('hidden');
    } else if (!S.finishShown) wb.classList.add('hidden');
    if (S.shownRes && S.resDirty) { S.resDirty = false; renderResults(); }
  }
  function setCount(t) {
    var cd = $('countdown');
    if (cd.dataset.t !== t || cd.classList.contains('hidden')) {
      cd.dataset.t = t; cd.textContent = t; cd.classList.remove('hidden', 'pop'); void cd.offsetWidth; cd.classList.add('pop');
      if (t !== 'ไป!') Game.sfx('bump');
    }
  }
  function raceTick() {
    if (!S) return;
    var tr = $('raceTrack'), tw = tr.clientWidth, ps = S.players, ids = Object.keys(ps);
    var have = {};
    tr.querySelectorAll('.tdot').forEach(function (e) { have[e.dataset.u] = e; });
    ids.forEach(function (uid) {
      var p = ps[uid], el = have[uid];
      if (!el) { el = document.createElement('div'); el.className = 'tdot' + (uid === S.uid ? ' me' : ''); el.dataset.u = uid; tr.appendChild(el); }
      var bg = p.color || '#999'; if (el.dataset.c !== bg) { el.dataset.c = bg; el.style.background = bg; }
      var px = Math.round((clamp(uid === S.uid ? (Game.getState().maxProg * 100) : (p.prog || 0), 0, 100) * 0.0093 + .02) * tw); if (el.dataset.x !== String(px)) { el.dataset.x = px; el.style.transform = 'translateX(' + px + 'px)'; }
      delete have[uid];
    });
    Object.keys(have).forEach(function (u) { have[u].remove(); });
  }

  function showResults() {
    if (!S) return;
    S.shownRes = true;
    show('scrResult');
    renderResults();
  }
  function renderResults() {
    if (!S) return;
    syncMe(Game.getState());
    var rk = ranked(S.players).filter(function (p) { return p.name; }), pos = 0, me = null;
    rk.forEach(function (p, i) { if (p.uid === S.uid) { pos = i + 1; me = p; } });
    var st = Game.getState() || {};
    me = me || {};
    var live = !S.ended;
    $('resTitle').textContent = live ? '🏁 อันดับตอนนี้ (อัปเดตสด)' : '🏆 สรุปผลการแข่งขัน';
    $('resMe').innerHTML = '<b>' + esc(S.rec.name) + '</b> อันดับ <b>' + (pos || '-') + '</b> จาก ' + rk.length + ' คน · คะแนน <b>' + (st.score != null ? st.score : (me.score || 0)) + '</b><br>' +
      '<small>ตอบถูก ' + (st.correct != null ? st.correct : (me.correct || 0)) + ' · พลาด ' + (st.wrong != null ? st.wrong : (me.wrong || 0)) + ' · เหรียญ ' + (st.coins != null ? st.coins : (me.coins || 0)) + ' · ไปได้ ' + Math.round(((st.maxProg != null ? st.maxProg * 100 : me.prog) || 0)) + '% ของด่าน' + (st.finished ? ' · ถึงเส้นชัย 🏁' : '') + '</small>';
    var html = '';
    rk.slice(0, 15).forEach(function (p, i) {
      html += '<div class="rrow' + (p.uid === S.uid ? ' me' : '') + '"><span class="rk">' + (i < 3 ? ['🥇', '🥈', '🥉'][i] : (i + 1)) + '</span><span class="dot" style="background:' + esc(p.color) + '"></span><span class="nm">' + esc(p.name) + ' <small style="color:#6b7794">' + esc(p.cls || '') + '</small></span><b>' + (p.score || 0) + '</b></div>';
    });
    if (pos > 15) html += '<div class="rrow me"><span class="rk">' + pos + '</span><span class="nm">' + esc(S.rec.name) + '</span><b>' + (me.score || 0) + '</b></div>';
    $('resRank').innerHTML = html;
    var rev = '';
    S.results.filter(function (r) { return !r.ok; }).forEach(function (r) {
      var q = Q_BY_ID[r.qid]; if (!q) return;
      rev += '<div class="rev"><b>' + esc(q.q) + '</b><div class="note">คำตอบที่ถูก: ' + esc(Quiz.answerText({ q: q })).replace(/\n/g, '<br>') + '</div><div class="note">' + esc(q.exp || '') + '</div></div>';
    });
    $('resReview').innerHTML = rev || '<div class="note">ยังไม่มีข้อที่ตอบพลาด 🎉</div>';
  }

  function leaveGame(silent) {
    if (S) {
      S.unsub.forEach(function (u) { try { u(); } catch (e) { } });
      clearInterval(S.tick); clearInterval(S.race);
      try { DB.update('rooms/' + S.code + '/players/' + S.uid, { on: 0 }); } catch (e) { }
    }
    Game.stop(); Quiz.abort();
    S = null;
    if (!silent) { try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) { } history.replaceState(null, '', location.pathname); show('scrHome'); }
  }

  /* ============================================================
   *  ปุ่มควบคุมบนจอสัมผัส
   * ============================================================ */
  // อ่านจากนิ้วทุกนิ้วที่แตะอยู่จริงทุกครั้งที่มีการเปลี่ยนแปลง (ไม่ผูกกับขอบปุ่ม)
  //   ครึ่งซ้ายของจอ = เดิน (ใกล้ปุ่มไหนนับเป็นปุ่มนั้น เลื่อนนิ้วสลับซ้าย/ขวาได้โดยไม่ต้องยก)  ครึ่งขวา = กระโดด
  //   กดสองข้างพร้อมกันได้เสมอ และนิ้วเลื่อนออกนอกวงกลมปุ่มแล้วไม่หลุด
  function bindPad(box) {
    var held = {}, IDS = { left: 'btnL', right: 'btnR', jump: 'btnJ' };
    function zone(x, y) {
      var r = box.getBoundingClientRect(), hud = $('btnFull').getBoundingClientRect(), top = Math.max(r.top + r.height * 0.24, (hud.bottom || r.top + 40) + 6);
      if (y < top) return null;
      if (x > r.left + r.width * 0.5) return 'jump';
      var a = $('btnL').getBoundingClientRect(), b = $('btnR').getBoundingClientRect();
      return x < (a.right + b.left) / 2 ? 'left' : 'right';
    }
    function apply(z) { Object.keys(IDS).forEach(function (k) { Game.setKey(k, !!z[k]); $(IDS[k]).classList.toggle('on', !!z[k]); }); }
    function sync(e) {
      if (e.target && e.target.closest && e.target.closest('.hbtn')) return;   // ปุ่มเสียง/เต็มจอ กดได้ตามปกติ
      if (e.cancelable) e.preventDefault();
      var z = {}, now = {}, i, t;
      for (i = 0; i < e.touches.length; i++) {
        t = e.touches[i]; var k = held[t.identifier];
        if (k === undefined) k = zone(t.clientX, t.clientY);
        else if (k === 'left' || k === 'right') { var k2 = zone(t.clientX, t.clientY); if (k2 === 'left' || k2 === 'right') k = k2; }   // นิ้วเดินเลื่อนสลับข้างได้ แต่ไม่กลายเป็นกระโดด
        now[t.identifier] = k; if (k) z[k] = 1;
      }
      // แตะกระโดดซ้ำด้วยอีกนิ้วทั้งที่นิ้วแรกยังไม่ยก ก็นับเป็นกระโดดอีกครั้ง
      if (e.type === 'touchstart' && held._j) for (i = 0; i < e.changedTouches.length; i++) if (now[e.changedTouches[i].identifier] === 'jump') Game.pressJump();
      held = now; held._j = z.jump; apply(z);
    }
    ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (n) { box.addEventListener(n, sync, { passive: false }); });
    // เมาส์ (คอมพิวเตอร์)
    var mk = null;
    Object.keys(IDS).forEach(function (k) { $(IDS[k]).addEventListener('mousedown', function (e) { e.preventDefault(); mk = k; var z = {}; z[k] = 1; apply(z); }); });
    window.addEventListener('mouseup', function () { if (mk) { mk = null; apply({}); } });
    window.addEventListener('blur', function () { held = {}; apply({}); });
    box.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  /* ============================================================
   *  ครู
   * ============================================================ */
  function goTeacher() {
    $('inPass').value = ''; $('tLoginErr').classList.add('hidden');
    if (DB.mode === 'firebase') {
      DB.isTeacher().then(function (ok) {
        if (ok) { openTHome(); return; }
        $('tLoginNote').textContent = 'ใส่รหัสครู (รหัสเดียวกับเกมบันไดงู) เพื่อสร้างและจัดการห้อง';
        $('btnTLogin').textContent = 'เข้าสู่ระบบ';
        show('scrTLogin');
      });
      return;
    }
    if (sessionStorage.getItem('mario_t') === '1') { openTHome(); return; }
    DB.get(TEACHER_HASH_PATH).then(function (h) {
      $('tLoginNote').textContent = h ? 'ใส่รหัสผ่านครูเพื่อสร้างและจัดการห้อง' : 'ยังไม่มีรหัสผ่านครู — ตั้งรหัสผ่านใหม่ด้านล่าง (จะถูกบันทึกในฐานข้อมูล)';
      $('btnTLogin').textContent = h ? 'เข้าสู่ระบบ' : 'ตั้งรหัสผ่านและเข้าสู่ระบบ';
      show('scrTLogin');
    });
  }
  function doTLogin() {
    var pw = $('inPass').value.trim(), err = $('tLoginErr');
    if (DB.mode === 'firebase') {
      if (!pw) { err.textContent = 'กรุณาใส่รหัสครู'; err.classList.remove('hidden'); return; }
      $('btnTLogin').disabled = true;
      DB.claimAdmin(pw).then(function (ok) { return ok ? DB.isTeacher() : false; }).then(function (ok) {
        $('btnTLogin').disabled = false;
        if (ok) openTHome(); else { err.textContent = 'รหัสครูไม่ถูกต้อง'; err.classList.remove('hidden'); }
      });
      return;
    }
    if (!pw || pw.length < 4) { err.textContent = 'รหัสผ่านอย่างน้อย 4 ตัวอักษร'; err.classList.remove('hidden'); return; }
    Promise.all([sha(pw), DB.get(TEACHER_HASH_PATH)]).then(function (r) {
      var hash = r[0], cur = r[1];
      if (!cur) { DB.set(TEACHER_HASH_PATH, hash).then(function () { sessionStorage.setItem('mario_t', '1'); openTHome(); }); }
      else if (cur === hash) { sessionStorage.setItem('mario_t', '1'); openTHome(); }
      else { err.textContent = 'รหัสผ่านไม่ถูกต้อง'; err.classList.remove('hidden'); }
    });
  }

  /* ----- สร้างห้อง ----- */
  var TH = { pack: null, excluded: {}, unsub: null };
  var BK = { list: [], byId: {}, unsub: null, edit: null, imp: 'file', fileText: '' };

  function loadExcluded(pid) { try { return JSON.parse(localStorage.getItem('mario_ex_' + pid) || '{}'); } catch (e) { return {}; } }
  function saveExcluded() { localStorage.setItem('mario_ex_' + TH.pack.id, JSON.stringify(TH.excluded)); }
  function allPacks() { return PACKS.concat(BK.list); }
  function findPack(id) { return BK.byId[id] || PACKS.filter(function (p) { return p.id === id; })[0]; }

  function openTHome() {
    show('scrTHome');
    if (BK.unsub) BK.unsub();
    fillPackSelect();
    BK.unsub = DB.on('packs', onPacks);
    if (TH.unsub) TH.unsub();
    TH.unsub = DB.on('roomIndex', renderRoomList);
  }
  function onPacks(v) {
    var list = Object.keys(v || {}).map(function (id) { var raw = v[id]; if (!raw || typeof raw !== 'object') return null; raw.id = id; return Bank.normPack(raw); }).filter(Boolean);
    list.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    BK.list = list; BK.byId = {};
    list.forEach(function (p) { BK.byId[p.id] = p; registerPack(p); });
    fillPackSelect();
    if (!$('scrBank').classList.contains('hidden')) renderBankList();
  }
  function fillPackSelect() {
    var sel = $('selPack'), cur = TH.pack ? TH.pack.id : null; sel.innerHTML = '';
    var groups = {}, order = [];
    allPacks().forEach(function (p) { var g = p.subject || 'เคมี'; if (!groups[g]) { groups[g] = []; order.push(g); } groups[g].push(p); });
    order.forEach(function (g) {
      var og = document.createElement('optgroup'); og.label = g;
      groups[g].forEach(function (p) {
        var o = document.createElement('option'); o.value = p.id;
        o.textContent = p.title + (p.level ? ' (' + p.level + ')' : '') + ' · ' + p.questions.length + ' ข้อ'; og.appendChild(o);
      });
      sel.appendChild(og);
    });
    var id = cur && findPack(cur) ? cur : allPacks()[0].id;
    sel.value = id;
    var p = findPack(id);
    if (!TH.pack || TH.pack.id !== id || TH.pack.questions.length !== p.questions.length || TH.pack.sections.length !== p.sections.length) setPackById(id, TH.pack && TH.pack.id === id);
    else TH.pack = p;
  }
  function setPackById(id, keep) {
    var p = findPack(id); if (!p) return;
    var prev = {};
    if (keep) $('secList').querySelectorAll('input').forEach(function (c) { prev[c.value] = c.checked; });
    TH.pack = p; TH.excluded = loadExcluded(p.id);
    var box = $('secList'); box.innerHTML = '';
    p.sections.forEach(function (s) {
      var n = p.questions.filter(function (q) { return q.sec === s.id; }).length;
      var on = keep && prev[s.id] !== undefined ? prev[s.id] : s.main !== false;
      var l = document.createElement('label');
      l.innerHTML = '<input type="checkbox" value="' + esc(s.id) + '"' + (on ? ' checked' : '') + '><span>' + esc(s.title) + '</span><span class="cnt">' + n + ' ข้อ</span>';
      l.querySelector('input').onchange = refreshPool;
      box.appendChild(l);
    });
    $('packInfo').textContent = (p.subject ? p.subject + ' · ' : '') + (p.level ? p.level + ' · ' : '') + p.questions.length + ' ข้อ · ' + (p.custom ? 'ชุดของครู' : 'ชุดในตัวเกม');
    refreshPool();
  }

  /* ----- วิชาและคลังข้อสอบ ----- */
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { a.remove(); URL.revokeObjectURL(a.href); }, 600);
  }
  var TYPE_TH = { mcq: 'ปรนัย', match: 'จับคู่', order: 'เรียงลำดับ', text: 'พิมพ์ตอบ' };
  function typeCounts(qs) { var c = { mcq: 0, match: 0, order: 0, text: 0 }; qs.forEach(function (q) { if (c[q.type] !== undefined) c[q.type]++; }); return c; }
  function typeSummary(c) { return ['mcq', 'match', 'order', 'text'].filter(function (k) { return c[k]; }).map(function (k) { return TYPE_TH[k] + ' ' + c[k]; }).join(' · '); }

  function openBank() {
    show('scrBank'); $('bankEd').classList.add('hidden'); renderBankList();
  }
  function renderBankList() {
    var box = $('bankList'); box.innerHTML = '';
    var subs = {};
    allPacks().forEach(function (p) {
      if (p.subject) subs[p.subject] = 1;
      var c = typeCounts(p.questions), d = document.createElement('div'); d.className = 'card pk';
      d.innerHTML = '<h4>' + esc(p.title) + '</h4><div class="sub">' + esc(p.subject || '(ไม่ระบุวิชา)') + (p.level ? ' · ' + esc(p.level) : '') + '</div>' +
        '<div class="tags"><span class="badge ' + (p.custom ? 'g' : 'b') + '">' + (p.custom ? 'ชุดของครู' : 'ชุดในตัวเกม') + '</span><span class="badge y">' + p.questions.length + ' ข้อ</span><span class="badge b">' + p.sections.length + ' หัวข้อ</span></div>' +
        '<div class="note">' + esc(typeSummary(c)) + '</div>';
      var acts = document.createElement('div'); acts.className = 'acts';
      function btn(label, cls, fn) { var b = document.createElement('button'); b.className = 'btn small ' + cls; b.textContent = label; b.onclick = fn; acts.appendChild(b); }
      btn('👀 ดูข้อสอบ', 'ghost', function () { previewQuestions(p, true); });
      if (p.custom) {
        btn('➕ เพิ่ม/แก้ไข', 'primary', function () { openBankEd(p); });
      }
      btn('⬇ CSV', 'ghost', function () { download((p.title || 'ข้อสอบ').replace(/[\\/:*?"<>|]/g, '') + '.csv', Bank.toCSV(p)); });
      if (p.custom) btn('🗑 ลบ', 'danger', function () {
        modal('ลบชุดข้อสอบ <b>' + esc(p.title) + '</b> ? (ห้องที่สร้างไปแล้วยังเล่นต่อได้ เพราะเก็บสำเนาข้อสอบไว้ในห้อง)', [{ label: 'ยกเลิก' }, { label: 'ลบ', cls: 'danger', fn: function () { DB.remove('packs/' + p.id); } }]);
      });
      d.appendChild(acts); box.appendChild(d);
    });
    if (!BK.list.length) {
      var h = document.createElement('div'); h.className = 'card pk';
      h.innerHTML = '<h4>ยังไม่มีชุดข้อสอบของครู</h4><div class="note">กด “➕ สร้างวิชา / ชุดข้อสอบใหม่” ด้านบน แล้วอัปโหลดไฟล์ CSV วางจาก Google Sheets หรือวางข้อสอบจาก Word ได้เลย</div>';
      box.appendChild(h);
    }
    var dl = $('subjList'); dl.innerHTML = '';
    Object.keys(subs).forEach(function (k) { var o = document.createElement('option'); o.value = k; dl.appendChild(o); });
  }
  function setImpTab(t) {
    BK.imp = t;
    document.querySelectorAll('#impTabs .tab').forEach(function (x) { x.classList.toggle('on', x.dataset.imp === t); });
    $('impFile').classList.toggle('hidden', t !== 'file'); $('impSheet').classList.toggle('hidden', t !== 'sheet'); $('impWord').classList.toggle('hidden', t !== 'word');
  }
  function openBankEd(pack) {
    show('scrBank');
    BK.edit = { id: pack ? pack.id : null, newId: 'p' + Date.now().toString(36), parsed: null, mode: 'new' };
    $('bedTitle').textContent = pack ? 'เพิ่ม/แก้ไข: ' + pack.title : 'สร้างวิชา / ชุดข้อสอบใหม่';
    $('bedName').value = pack ? pack.title : ''; $('bedSubject').value = pack ? (pack.subject || '') : '';
    var lv = $('bedLevel'); lv.value = pack && pack.level ? pack.level : 'ม.6'; if (pack && pack.level && lv.value !== pack.level) lv.value = 'อื่น ๆ';
    $('bedModeRow').classList.toggle('hidden', !pack);
    document.querySelector('input[name=bedMode][value=append]').checked = true;
    $('bedFile').value = ''; $('bedPaste').value = ''; $('bedWord').value = ''; BK.fileText = '';
    $('bedReport').innerHTML = pack ? '<div class="note">ถ้าไม่นำเข้าข้อสอบใหม่ จะบันทึกเฉพาะชื่อ วิชา และระดับชั้น</div>' : '';
    setImpTab('file');
    $('bankEd').classList.remove('hidden');
    $('bankEd').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  // ย่อภาพที่ฝังมาในไฟล์ JSON (data:image/...;base64) ให้กว้างไม่เกิน 900 px แล้วเก็บเป็น JPEG เพื่อลดขนาดฐานข้อมูลและเวลาโหลดบนมือถือ
  function shrinkDataUrl(u, cb) {
    var im = new Image();
    im.onload = function () {
      try {
        var w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, 900 / w);
        var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        var o = c.toDataURL('image/jpeg', 0.82);
        cb(o.length < u.length ? o : u);
      } catch (e) { cb(u); }
    };
    im.onerror = function () { cb(u); };
    im.src = u;
  }
  function shrinkJsonImages(text, done) {
    var data; try { data = JSON.parse(text); } catch (e) { done(text); return; }
    var refs = [], before = 0;
    (function walk(o) {
      if (!o || typeof o !== 'object') return;
      Object.keys(o).forEach(function (k) {
        var v = o[k];
        if (typeof v === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(v)) { refs.push([o, k]); before += v.length; }
        else if (v && typeof v === 'object') walk(v);
      });
    })(data);
    if (!refs.length) { done(text); return; }
    var i = 0, after = 0;
    (function next() {
      if (i >= refs.length) {
        done(JSON.stringify(data), 'ย่อภาพ ' + refs.length + ' ภาพ: ' + Math.round(before / 1024) + ' KB → ' + Math.round(after / 1024) + ' KB');
        return;
      }
      var r = refs[i++];
      shrinkDataUrl(r[0][r[1]], function (o) { r[0][r[1]] = o; after += o.length; next(); });
    })();
  }
  function bedSource() { return BK.imp === 'file' ? BK.fileText : BK.imp === 'sheet' ? $('bedPaste').value : $('bedWord').value; }
  function bedMode() { var e = BK.edit && BK.edit.id ? BK.byId[BK.edit.id] : null; return e ? document.querySelector('input[name=bedMode]:checked').value : 'new'; }
  function analyze() {
    var ed = BK.edit, text = bedSource(), exist = ed.id ? BK.byId[ed.id] : null, mode = bedMode();
    var opt = { prefix: ed.id || ed.newId };
    if (exist && mode === 'append') {
      opt.sections = exist.sections; var mx = 0;
      exist.questions.forEach(function (q) { var n = +String(q.id).split('_').pop(); if (n > mx) mx = n; });
      opt.startNo = mx + 1;
    }
    if (!String(text).trim()) { ed.parsed = null; $('bedReport').innerHTML = '<div class="rep bad">ยังไม่มีข้อมูลให้ตรวจ — เลือกไฟล์ หรือวางข้อความก่อน</div>'; return null; }
    var r;
    try {
      r = BK.imp === 'word' ? Bank.fromWordText(text, opt) : (/^\s*[\[{]/.test(text) ? Bank.fromJSON(text, opt) : Bank.fromRows(Bank.parseTable(text), opt));
    } catch (e) { r = { questions: [], sections: [], errors: ['อ่านข้อมูลไม่ได้: ' + e.message], warnings: [] }; }
    if (/�/.test(text)) r.warnings.unshift('พบอักขระอ่านไม่ออก (�) ไฟล์อาจไม่ได้บันทึกเป็น UTF-8 — ให้บันทึกเป็น CSV UTF-8 แล้วลองใหม่');
    ed.parsed = r; ed.mode = mode;
    renderReport(r);
    return r;
  }
  function renderReport(r) {
    var n = r.questions.length, c = typeCounts(r.questions), html = '';
    html += '<div class="rep ' + (n ? 'ok' : 'bad') + '">' + (n ? '✅ พบข้อสอบที่ใช้ได้ ' + n + ' ข้อ (' + esc(typeSummary(c)) + ')' : '❌ ยังไม่พบข้อสอบที่ใช้ได้') + '</div>';
    if (r.errors.length) html += '<div class="rep bad">มี ' + r.errors.length + ' รายการที่อ่านไม่ได้ (จะถูกข้าม)<ul class="replist">' + r.errors.slice(0, 40).map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul></div>';
    if (r.warnings.length) html += '<div class="rep" style="background:#fff3cf;color:#7a5200">ข้อสังเกต<ul class="replist warn">' + r.warnings.slice(0, 20).map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul></div>';
    if (n) {
      var st = {}; r.sections.forEach(function (x) { st[x.id] = x.title; });
      html += '<div class="note">ตรวจเฉลยทุกข้อก่อนบันทึก (แสดง ' + Math.min(n, 60) + ' จาก ' + n + ' ข้อ)</div><div class="prevq">';
      r.questions.slice(0, 60).forEach(function (q) {
        html += '<div class="qprev"><span class="badge y">' + TYPE_TH[q.type] + '</span> <span class="badge b">' + esc(st[q.sec] || '') + '</span> <span class="qt">' + esc(q.q) + '</span>' +
          (q.imgUrl ? '<img src="' + esc(q.imgUrl) + '" alt="">' : '') + '<div class="qa">เฉลย: ' + esc(Quiz.answerText({ q: q })) + '</div>' + (q.exp ? '<div class="note">' + esc(q.exp) + '</div>' : '') + '</div>';
      });
      html += '</div>';
    }
    $('bedReport').innerHTML = html;
  }
  function saveBank() {
    var ed = BK.edit, name = $('bedName').value.trim(), rep = $('bedReport');
    if (!name) { rep.innerHTML = '<div class="rep bad">กรุณาใส่ชื่อชุดข้อสอบ</div>'; $('bedName').focus(); return; }
    var exist = ed.id ? BK.byId[ed.id] : null, mode = bedMode(), parsed = null;
    if (String(bedSource()).trim()) parsed = analyze(); else ed.parsed = null;
    var hasNew = parsed && parsed.questions.length;
    if (!exist && !hasNew) { if (!parsed) rep.innerHTML = '<div class="rep bad">ยังไม่มีข้อสอบ — เลือกไฟล์หรือวางข้อความ แล้วกด “ตรวจข้อสอบ” ก่อนบันทึก</div>'; return; }
    var qs = {}, secs;
    if (exist && (mode === 'append' || !hasNew)) { exist.questions.forEach(function (q) { qs[q.id] = stripQ(q); }); secs = exist.sections; }
    else secs = [];
    if (hasNew) { parsed.questions.forEach(function (q) { qs[q.id] = stripQ(q); }); secs = parsed.sections; }
    var n = Object.keys(qs).length;
    var rec = {
      title: name, subject: $('bedSubject').value.trim(), level: $('bedLevel').value,
      createdAt: exist ? (exist.createdAt || DB.now()) : DB.now(), updatedAt: DB.now(),
      sections: secs.map(function (x) { return { id: x.id, title: x.title, main: true }; }), questions: qs, n: n
    };
    $('btnBedSave').disabled = true;
    DB.set('packs/' + (ed.id || ed.newId), rec).then(function () {
      $('btnBedSave').disabled = false;
      $('bankEd').classList.add('hidden');
      modal('บันทึกชุดข้อสอบ <b>' + esc(name) + '</b> แล้ว ✅<br>ตอนนี้มี ' + n + ' ข้อ — เลือกชุดนี้ได้ที่หน้า “สร้างห้องเกม”', [{ label: 'ตกลง', cls: 'primary' }]);
    }, function (e) {
      $('btnBedSave').disabled = false;
      rep.innerHTML = '<div class="rep bad">บันทึกไม่สำเร็จ: ' + esc(e && (e.code || e.message) || e) + '<br>ถ้าเป็น permission_denied ให้ตรวจว่าวางกฎ packs ใน Firebase แล้ว (ดูไฟล์ RULES)</div>';
    });
  }
  function stripQ(q) { var o = {}; Object.keys(q).forEach(function (k) { if (k !== 'secTitle' && q[k] !== undefined && q[k] !== '') o[k] = q[k]; }); return o; }

  function selectedQids() {
    var secs = {}; $('secList').querySelectorAll('input:checked').forEach(function (c) { secs[c.value] = 1; });
    return TH.pack.questions.filter(function (q) { return secs[q.sec] && !TH.excluded[q.id]; }).map(function (q) { return q.id; });
  }
  function autoNq(pool) {
    var dur = clamp(+$('inDur').value || 20, 3, 30), ans = clamp(+$('inAns').value || 20, 8, 90);
    return clamp(Math.round(dur * 60 * 0.7 / (ans * 0.5 + 22)), 5, Math.max(5, pool));
  }
  function refreshPool() {
    var pool = selectedQids().length;
    $('poolInfo').textContent = 'ข้อที่พร้อมใช้ ' + pool + ' ข้อ' + (Object.keys(TH.excluded).length ? ' (ยกเว้นที่ครูเลือกไว้ ' + Object.keys(TH.excluded).length + ' ข้อ)' : '');
    var manual = +$('inNq').value, n = manual ? Math.min(manual, pool) : Math.min(autoNq(pool), pool);
    var dur = clamp(+$('inDur').value || 20, 3, 30);
    $('nqInfo').textContent = pool < 3 ? '⚠ เลือกหัวข้อให้มีคำถามอย่างน้อย 3 ข้อ' : 'ด่านจะมีกล่องคำถาม ' + n + ' กล่อง (นักเรียนแต่ละคนได้ข้อเรียงต่างกัน) · ผู้เล่นที่เล่นคล่องใช้เวลาราว ' + Math.max(3, Math.round(n * (clamp(+$('inAns').value || 20, 8, 90) * 0.5 + 22) / 60)) + ' นาที จากเวลาที่ตั้ง ' + dur + ' นาที' + (manual && manual > pool ? ' (ลดให้เท่าจำนวนข้อที่มี)' : '');
  }

  function previewQuestions(pk, readonly) {
    var pack = pk || TH.pack, html = '<h3 style="margin-top:0">คำถามและเฉลย — ' + esc(pack.title) + '</h3>' + (readonly ? '<div class="note">เฉลยทั้งหมดควรให้ครูตรวจก่อนใช้งานจริง</div>' : '<div class="note">ติ๊กออกเพื่อไม่ใช้ข้อนั้น (บันทึกในเบราว์เซอร์นี้) · เฉลยทั้งหมดควรให้ครูตรวจก่อนใช้งานจริง</div>');
    pack.sections.forEach(function (s) {
      html += '<h3>' + esc(s.title) + '</h3>';
      pack.questions.filter(function (q) { return q.sec === s.id; }).forEach(function (q) {
        html += '<div class="qprev"><label>' + (readonly ? '' : '<input type="checkbox" data-q="' + esc(q.id) + '"' + (TH.excluded[q.id] ? '' : ' checked') + '>') + '<span><span class="badge y">' + TYPE_TH[q.type] + '</span> <span class="qt">' + esc(q.q) + '</span></span></label>' +
          (q.svg ? q.svg : '') + (q.imgUrl ? '<img src="' + esc(q.imgUrl) + '" alt="">' : '') + '<div class="qa">เฉลย: ' + esc(Quiz.answerText({ q: q })) + '</div><div class="note">' + esc(q.exp || '') + (q.ref ? ' [เล่ม ' + esc(q.ref) + ']' : '') + '</div></div>';
      });
    });
    modal('<div style="max-height:70vh;overflow:auto">' + html + '</div>', readonly ? [{ label: 'ปิด', cls: 'primary' }] : [{ label: 'บันทึก', cls: 'primary', fn: function () {
      var ex = {}; $('modalBody').querySelectorAll('input[data-q]').forEach(function (c) { if (!c.checked) ex[c.dataset.q] = 1; });
      TH.excluded = ex; saveExcluded(); refreshPool();
    } }, { label: 'ปิด' }]);
    $('modal').querySelector('.mcard').style.width = 'min(760px,100%)';
  }

  function createRoom() {
    var err = $('createErr'); err.classList.add('hidden');
    var qids = selectedQids();
    if (qids.length < 3) { err.textContent = 'ต้องมีคำถามอย่างน้อย 3 ข้อ'; err.classList.remove('hidden'); return; }
    var dur = clamp(+$('inDur').value || 20, 3, 30), ans = clamp(+$('inAns').value || 20, 8, 90);
    var lives = clamp(+$('inLives').value || 3, 1, 9), pen = clamp(+$('inPen').value || 0, 0, 1000);
    var manual = +$('inNq').value, nq = clamp(manual || autoNq(qids.length), 3, qids.length);
    var mode = document.querySelector('input[name=mode]:checked').value;
    function tryCode(n) {
      var code = String(rint(1000, 9999));
      return DB.get('rooms/' + code + '/meta').then(function (m) { return (m && n < 20) ? tryCode(n + 1) : code; });
    }
    tryCode(0).then(function (code) {
      var meta = { title: $('inTitle').value.trim(), pack: TH.pack.id, packTitle: TH.pack.title, custom: TH.pack.custom ? 1 : 0, qids: qids, nq: nq, mode: mode, dur: dur, ans: ans, lives: lives, penalty: pen,
        status: mode === 'solo' ? 'running' : 'lobby', createdAt: DB.now(), seed: rint(1, 2147483000), startAt: null, endAt: null };
      var pre = Promise.resolve();
      if (meta.custom) {   // ชุดของครู: เก็บสำเนาข้อสอบไว้ในห้อง นักเรียนอ่านจากห้องนี้ (แก้ชุดทีหลังไม่กระทบห้องที่เปิดอยู่)
        var qb = {}; qids.forEach(function (id) { var q0 = Q_BY_ID[id]; if (q0) { qb[id] = stripQ(q0); if (q0.secTitle) qb[id].secTitle = q0.secTitle; } });
        pre = DB.set('rooms/' + code + '/qbank', qb);
      }
      return pre.then(function () { return DB.set('rooms/' + code + '/meta', meta); }).then(function () {
        return DB.set('roomIndex/' + code, { title: meta.title, createdAt: meta.createdAt, mode: mode, status: meta.status, nq: nq, pack: TH.pack.title });
      }).then(function () { openTRoom(code); }, function (e) { err.textContent = 'สร้างห้องไม่สำเร็จ: ' + (e && (e.code || e.message)); err.classList.remove('hidden'); });
    });
  }

  function renderRoomList(idx) {
    var box = $('roomList'); box.innerHTML = '';
    var codes = Object.keys(idx || {}).sort(function (a, b) { return (idx[b].createdAt || 0) - (idx[a].createdAt || 0); });
    if (!codes.length) { box.innerHTML = '<div class="note">ยังไม่มีห้อง</div>'; return; }
    codes.slice(0, 12).forEach(function (c) {
      var r = idx[c], row = document.createElement('div'); row.className = 'roomrow';
      var d = new Date(r.createdAt || 0);
      row.innerHTML = '<b>' + c + '</b><span class="meta">' + esc(r.title || '(ไม่มีชื่อ)') + ' · ' + (r.mode === 'solo' ? 'เล่นแยก' : 'เล่นรวม') + ' · ' + r.nq + ' ข้อ · ' + d.toLocaleDateString('th-TH') + ' ' + d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + '</span>';
      var b1 = document.createElement('button'); b1.className = 'btn primary small'; b1.textContent = 'เปิด'; b1.onclick = function () { openTRoom(c); };
      var b2 = document.createElement('button'); b2.className = 'btn danger small'; b2.textContent = 'ลบ';
      b2.onclick = function () {
        modal('ลบห้อง <b>' + c + '</b> และข้อมูลผู้เล่นทั้งหมดของห้องนี้? (ย้อนกลับไม่ได้)', [{ label: 'ยกเลิก' }, { label: 'ลบ', cls: 'danger', fn: function () { DB.remove('rooms/' + c); DB.remove('roomIndex/' + c); } }]);
      };
      row.appendChild(b1); row.appendChild(b2); box.appendChild(row);
    });
  }

  /* ----- แดชบอร์ดห้อง ----- */
  var TR = null;

  function openTRoom(code) {
    closeTRoom();
    TR = { code: code, meta: null, players: {}, answers: {}, unsub: [], tab: 'live', dirty: true, t0: Date.now(), posBuf: {}, feedN: 0 };
    show('scrTRoom');
    var base = 'rooms/' + code + '/';
    $('trCode').textContent = code;
    var link = location.origin + location.pathname + '?room=' + code;
    if (location.protocol === 'file:') link = location.href.split('?')[0] + '?room=' + code;
    $('trLink').textContent = link; TR.link = link;
    drawQR(link);
    $('liveFeed').innerHTML = ''; $('liveInfo').innerHTML = ''; $('liveBoard').innerHTML = '';
    TR.unsub.push(DB.on(base + 'meta', function (m) {
      TR.meta = m; TR.dirty = true;
      if (m && m.custom && !TR.qbLoaded) { TR.qbLoaded = true; DB.get(base + 'qbank').then(function (qb) { registerQbank(qb); TR.dirty = true; }); }
      if (TR.tab === 'live') ensureSpec();
    }));
    TR.unsub.push(DB.onChild(base + 'players', {
      added: function (k, v) { playerEvent(k, v); TR.players[k] = v; TR.dirty = true; },
      changed: function (k, v) { playerEvent(k, v); TR.players[k] = v; TR.dirty = true; },
      removed: function (k) { delete TR.players[k]; TR.dirty = true; }
    }));
    TR.unsub.push(DB.onChild(base + 'answers', {
      added: function (k, v) { TR.answers[k] = v; TR.dirty = true; }, changed: function (k, v) { TR.answers[k] = v; TR.dirty = true; },
      removed: function (k) { delete TR.answers[k]; TR.dirty = true; }
    }));
    TR.timer = setInterval(function () { if (TR && TR.dirty) { TR.dirty = false; renderTRoom(); } }, 700);
    setTab('live');
  }
  function closeTRoom() {
    if (!TR) return;
    liveOff();
    TR.unsub.forEach(function (u) { try { u(); } catch (e) { } }); clearInterval(TR.timer); TR = null;
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) { }
  }

  /* ----- จอดูสด ----- */
  function setTab(t) {
    if (!TR) return;
    TR.tab = t;
    document.querySelectorAll('#scrTRoom .tab').forEach(function (x) { x.classList.toggle('on', x.dataset.tab === t); });
    $('tabLive').classList.toggle('hidden', t !== 'live'); $('tabRank').classList.toggle('hidden', t !== 'rank');
    $('tabQs').classList.toggle('hidden', t !== 'qs'); $('tabWho').classList.toggle('hidden', t !== 'who');
    $('trRace').classList.toggle('hidden', t === 'live');
    if (t === 'live') liveOn(); else liveOff();
    TR.dirty = true;
  }
  // บอกนักเรียนที่ครูกำลังดูอยู่ (meta.watch) ให้ส่งตำแหน่งถี่ขึ้น
  function pushWatch(clear) {
    if (!TR) return;
    var uid = (!clear && TR.spec && TR.meta && TR.meta.status !== 'ended') ? ((Spectate.getInfo() || {}).uid || '') : '';
    if (uid === (TR.lastWatch || '')) return;
    TR.lastWatch = uid;
    var r = DB.update('rooms/' + TR.code + '/meta', { watch: uid || null }); if (r && r.catch) r.catch(function () { });
  }
  function liveOn() {
    if (!TR || TR.liveOn) return;
    TR.liveOn = true; TR.posBuf = {};
    var base = 'rooms/' + TR.code + '/';
    function got(k, v) { TR.posBuf[k] = v; if (TR.spec) Spectate.pos(k, v); }
    TR.unsubPos = DB.onChild(base + 'pos', { added: got, changed: got, removed: function (k) { delete TR.posBuf[k]; if (TR.spec) Spectate.remove(k); } });
    function gotV(k, v) { if (TR.spec) Spectate.view(k, v); }
    TR.unsubView = DB.onChild(base + 'view', { added: gotV, changed: gotV, removed: function () { } });
    TR.liveTimer = setInterval(updateLive, 500);
    ensureSpec();
  }
  function liveOff() {
    if (!TR || !TR.liveOn) return;
    TR.liveOn = false;
    try { TR.unsubPos && TR.unsubPos(); } catch (e) { }
    try { TR.unsubView && TR.unsubView(); } catch (e) { }
    clearInterval(TR.liveTimer);
    pushWatch(true);
    if (TR.spec) { Spectate.stop(); TR.spec = false; }
  }
  function ensureSpec() {
    if (!TR || TR.spec || !TR.meta || !TR.liveOn) return;
    if ($('liveWrap').getBoundingClientRect().width < 10) return;
    TR.spec = true;
    Spectate.start({ canvas: $('liveCv'), getMeta: function () { return TR && TR.meta; }, getPlayers: function () { return TR ? TR.players : {}; }, now: function () { return DB.now(); } });
    Spectate.onPick = function (uid) { var sel = $('liveSel'); sel.value = uid; document.querySelectorAll('.fbtn').forEach(function (b) { b.classList.remove('on'); }); };
    Object.keys(TR.posBuf).forEach(function (k) { Spectate.pos(k, TR.posBuf[k]); });
  }
  function feed(text) {
    if (!TR) return;
    var box = $('liveFeed'), d = document.createElement('div'); d.className = 'glass'; d.textContent = text;
    box.appendChild(d);
    while (box.children.length > 5) box.removeChild(box.firstChild);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 12000);
  }
  function playerEvent(k, nv) {
    if (!TR || !nv || Date.now() - TR.t0 < 2500) return;
    var old = TR.players[k];
    if (!old) { feed('👋 ' + nv.name + ' เข้าห้อง'); return; }
    if (!old.fin && nv.fin) feed('🏁 ' + nv.name + ' ถึงเส้นชัย! (' + (nv.score || 0) + ' คะแนน)');
    else if ((nv.deaths || 0) > (old.deaths || 0)) feed('💥 ' + nv.name + ' ชีวิตหมด เกิดใหม่ที่เช็คพอยต์');
  }
  function updateLive() {
    if (!TR || !TR.liveOn) return;
    if (!TR.spec) ensureSpec();
    pushWatch();
    var m = TR.meta || {}, pl = TR.players, rk = ranked(pl), info = TR.spec ? Spectate.getInfo() : {};
    // ผู้เล่นที่กำลังตาม
    var u = info.uid, p = u && pl[u];
    if (p) {
      var role = u === info.leader ? '👑 ผู้นำ' : (u === info.last ? '🐢 ท้ายแถว' : '');
      $('liveInfo').innerHTML = '<b>' + esc(p.name) + '</b> ' + role + '<br><small>' + esc(p.cls || '') + (p.no ? ' / ' + esc(p.no) : '') + '</small><br>คะแนน <b>' + (p.score || 0) + '</b> · ❤️ ' + (p.lives != null ? p.lives : '-') + ' · ✓' + (p.correct || 0) + ' ✗' + (p.wrong || 0) + '<div class="bar"><i style="width:' + clamp(p.prog || 0, 0, 100) + '%"></i></div>';
    } else {
      $('liveInfo').innerHTML = m.status === 'ended' ? '🏁 จบเกมแล้ว' : '🏫 ' + (rk.length ? 'มี ' + rk.length + ' คนในห้องเรียน' : 'รอนักเรียนเข้าห้อง…') + '<br><small>' + (m.mode === 'solo' ? 'เล่นแยก — ตัวละครจะปรากฏเมื่อนักเรียนเริ่มเล่น' : 'กดเริ่มเกมเมื่อพร้อม') + '</small>';
    }
    // ตารางคะแนนย่อ
    var left = m.status === 'running' && m.endAt ? '⏱ ' + mmss(m.endAt - DB.now()) : (m.status === 'ended' ? 'จบแล้ว' : 'รอเริ่ม');
    var online = rk.filter(function (x) { return x.on; }).length;
    var b = '<h5><span>🏆 อันดับ</span><span>' + left + '</span></h5>';
    rk.slice(0, 5).forEach(function (x, i) { b += '<div class="row"><span>' + (['🥇', '🥈', '🥉'][i] || (i + 1) + '.') + ' ' + esc(x.name) + '</span><b>' + (x.score || 0) + '</b></div>'; });
    b += '<div class="row" style="color:#85809f"><span>ออนไลน์</span><span>' + online + '/' + rk.length + '</span></div>';
    $('liveBoard').innerHTML = b;
    // รายชื่อในช่องเลือก
    var sig = rk.map(function (x) { return x.uid + x.name; }).sort().join('|');
    var sel = $('liveSel');
    if (sig !== TR.selSig && document.activeElement !== sel) {
      TR.selSig = sig; var keep = sel.value;
      sel.innerHTML = '<option value="">เลือกนักเรียน…</option>' + rk.slice().sort(function (a, b2) { return String(a.name).localeCompare(String(b2.name), 'th'); }).map(function (x) { return '<option value="' + esc(x.uid) + '">' + esc(x.name) + (x.cls ? ' (' + esc(x.cls) + ')' : '') + '</option>'; }).join('');
      sel.value = keep;
    }
  }

  function drawQR(text) {
    var cv = $('qrCv'), ctx = cv.getContext('2d');
    try {
      var qr = qrcode(0, 'M'); qr.addData(text); qr.make();
      var n = qr.getModuleCount(), cell = Math.floor(cv.width / (n + 2));
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      var off = Math.floor((cv.width - cell * n) / 2);
      ctx.fillStyle = '#111';
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(off + c * cell, off + r * cell, cell, cell);
    } catch (e) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.fillStyle = '#c00'; ctx.fillText('สร้าง QR ไม่ได้', 40, 90); }
  }

  function renderTRoom() {
    var m = TR.meta; if (!m) return;
    $('trTitle').textContent = 'ห้อง ' + TR.code + (m.title ? ' · ' + m.title : '');
    var stTxt = { lobby: 'รอเริ่ม', running: 'กำลังเล่น', ended: 'จบแล้ว' }[m.status] || m.status;
    $('trStatus').textContent = stTxt;
    $('trSummary').innerHTML = (m.mode === 'solo' ? 'เล่นแยก' : 'เล่นรวมกัน') + ' · ' + m.nq + ' ข้อ · ' + m.dur + ' นาที · ตอบข้อละ ' + m.ans + ' วิ · ชีวิต ' + m.lives + ' · หักเมื่อชีวิตหมด ' + m.penalty;
    $('btnStart').classList.toggle('hidden', !(m.mode !== 'solo' && m.status === 'lobby'));
    $('btnEnd').classList.toggle('hidden', m.status === 'ended');
    var rk = ranked(TR.players), online = rk.filter(function (p) { return p.on; }).length;
    $('trCount').textContent = 'ผู้เล่นทั้งหมด ' + rk.length + ' คน · ออนไลน์ ' + online + ' คน' + (m.status === 'running' && m.endAt ? ' · เหลือเวลา ' + mmss(m.endAt - DB.now()) : '');

    // แทร็กแข่ง
    var rc = '<div class="lane"></div><div class="goal">🏁</div>';
    rk.slice(0, 80).forEach(function (p) {
      rc += '<div class="rdot" title="' + esc(p.name) + '" style="background:' + esc(p.color || '#999') + ';left:calc(10px + (100% - 44px) * ' + clamp((p.prog || 0) / 100, 0, 1) + ');top:calc(50% + ' + ((Level.hashStr(p.uid) % 3) - 1) * 7 + 'px)"></div>';
    });
    $('trRace').innerHTML = rc;

    if (TR.tab === 'live') { /* วาดโดย Spectate */ }
    else if (TR.tab === 'rank') {
      var t = '<table class="tb"><tr><th>#</th><th>ผู้เล่น</th><th>ห้อง/เลขที่</th><th>คะแนน</th><th>ความคืบหน้า</th><th>ชีวิต</th><th>✓</th><th>✗</th><th></th></tr>';
      rk.forEach(function (p, i) {
        t += '<tr><td>' + (i + 1) + '</td><td><span class="dot" style="background:' + esc(p.color) + '"></span>' + esc(p.name) + '</td><td>' + esc(p.cls || '') + (p.no ? ' / ' + esc(p.no) : '') + '</td><td><b>' + (p.score || 0) + '</b></td>' +
          '<td><div class="bar"><i style="width:' + clamp(p.prog || 0, 0, 100) + '%"></i></div></td><td>' + (p.lives != null ? p.lives : '') + '</td><td>' + (p.correct || 0) + '</td><td>' + (p.wrong || 0) + '</td>' +
          '<td>' + (p.fin ? '<span class="badge g">เข้าเส้นชัย</span>' : (p.on ? '<span class="badge g">ออนไลน์</span>' : '<span class="badge y">ออฟไลน์</span>')) + '</td></tr>';
      });
      $('tabRank').innerHTML = t + '</table>' + (rk.length ? '' : '<div class="note">ยังไม่มีนักเรียนเข้าห้อง — ให้สแกน QR หรือใส่รหัสห้อง</div>');
    } else if (TR.tab === 'qs') renderQStats();
    else renderWho();
  }

  function aggregate() {
    var per = {};   // qid -> {n, ok}
    Object.keys(TR.answers).forEach(function (uid) {
      var a = TR.answers[uid] || {};
      Object.keys(a).forEach(function (qid) { var o = per[qid] || (per[qid] = { n: 0, ok: 0 }); o.n++; if (a[qid].c) o.ok++; });
    });
    return per;
  }
  function renderQStats() {
    var per = aggregate(), rows = Object.keys(per).map(function (qid) { return { qid: qid, n: per[qid].n, ok: per[qid].ok, p: per[qid].ok / per[qid].n }; })
      .sort(function (a, b) { return a.p - b.p || b.n - a.n; });
    var t = '<div class="note">เรียงจากข้อที่ตอบถูกน้อยที่สุด (ควรทบทวนก่อน)</div><table class="tb"><tr><th>ข้อ</th><th>หัวข้อ</th><th>ตอบแล้ว</th><th>ถูก</th><th></th></tr>';
    rows.forEach(function (r) {
      var q = Q_BY_ID[r.qid], pct = Math.round(r.p * 100);
      t += '<tr><td>' + esc(plainQ(q)).slice(0, 90) + '</td><td>' + esc(q ? (q.secTitle || SEC_TITLE[q.sec] || q.sec) : '') + '</td><td>' + r.n + '</td><td><span class="badge ' + (pct < 50 ? 'r' : pct < 75 ? 'y' : 'g') + '">' + pct + '%</span></td><td><div class="bar"><i style="width:' + pct + '%"></i></div></td></tr>';
    });
    $('tabQs').innerHTML = t + '</table>' + (rows.length ? '' : '<div class="note">ยังไม่มีข้อมูลการตอบ</div>');
  }
  function renderWho() {
    var rk = ranked(TR.players), t = '';
    rk.forEach(function (p) {
      var a = TR.answers[p.uid] || {}, wrong = Object.keys(a).filter(function (q) { return !a[q].c; });
      t += '<details class="qprev"><summary><span class="dot" style="background:' + esc(p.color) + '"></span><b>' + esc(p.name) + '</b> ' + esc(p.cls || '') + (p.no ? '/' + esc(p.no) : '') + ' — ตอบ ' + Object.keys(a).length + ' ข้อ ผิด ' + wrong.length + ' ข้อ</summary>';
      wrong.forEach(function (qid) { var q = Q_BY_ID[qid]; t += '<div class="note">✗ ' + esc(plainQ(q)) + '<br>→ ' + esc(q ? Quiz.answerText({ q: q }) : '').replace(/\n/g, ' | ') + '</div>'; });
      t += '</details>';
    });
    $('tabWho').innerHTML = t || '<div class="note">ยังไม่มีผู้เล่น</div>';
  }

  function startGameTeacher() {
    var m = TR.meta, now = DB.now();
    var startAt = now + 6000, endAt = startAt + m.dur * 60000;
    DB.update('rooms/' + TR.code + '/meta', { status: 'running', startAt: startAt, endAt: endAt });
    DB.update('roomIndex/' + TR.code, { status: 'running' });
  }
  function endGameTeacher() {
    modal('จบเกมของห้องนี้ตอนนี้? นักเรียนทุกคนจะเห็นหน้าสรุปผลทันที', [{ label: 'ยกเลิก' }, { label: 'จบเกม', cls: 'danger', fn: function () {
      DB.update('rooms/' + TR.code + '/meta', { status: 'ended', endedAt: DB.now() });
      DB.update('roomIndex/' + TR.code, { status: 'ended' });
    } }]);
  }
  function exportCsv() {
    var rk = ranked(TR.players);
    function c(v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    var lines = [['อันดับ', 'ชื่อ', 'ห้อง', 'เลขที่', 'คะแนน', 'ตอบถูก', 'ตอบผิด', 'เหรียญ', 'ความคืบหน้า%', 'เข้าเส้นชัย'].join(',')];
    rk.forEach(function (p, i) { lines.push([i + 1, p.name, p.cls, p.no, p.score || 0, p.correct || 0, p.wrong || 0, p.coins || 0, p.prog || 0, p.fin ? 'ใช่' : ''].map(c).join(',')); });
    lines.push(''); lines.push(['ชื่อ', 'ห้อง', 'เลขที่', 'รหัสข้อ', 'ผล', 'เวลาที่ใช้(วินาที)', 'โจทย์'].join(','));
    rk.forEach(function (p) {
      var a = TR.answers[p.uid] || {};
      Object.keys(a).forEach(function (qid) { lines.push([p.name, p.cls, p.no, qid, a[qid].c ? 'ถูก' : 'ผิด', Math.round((a[qid].ms || 0) / 100) / 10, plainQ(Q_BY_ID[qid])].map(c).join(',')); });
    });
    var blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'mario-room-' + TR.code + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 500);
  }

  /* ============================================================
   *  เริ่มต้น
   * ============================================================ */
  function init() {
    $('btnGoJoin').onclick = goJoin;
    $('inRoom').addEventListener('keydown', function (e) { if (e.key === 'Enter') goJoin(); });
    $('btnTeacher').onclick = goTeacher;
    $('btnJoin').onclick = doJoin;
    $('btnJoinBack').onclick = function () { show('scrHome'); };
    $('btnTLogin').onclick = doTLogin;
    $('inPass').addEventListener('keydown', function (e) { if (e.key === 'Enter') doTLogin(); });
    $('btnTLoginBack').onclick = function () { show('scrHome'); };
    $('btnTOut').onclick = function () { sessionStorage.removeItem('mario_t'); if (DB.dropAdmin) DB.dropAdmin(); if (TH.unsub) TH.unsub(); if (BK.unsub) BK.unsub(); show('scrHome'); };
    $('selPack').onchange = function () { setPackById(this.value); };
    ['inDur', 'inAns', 'inNq'].forEach(function (id) { $(id).addEventListener('input', refreshPool); });
    $('btnPreviewQ').onclick = function () { previewQuestions(); };
    $('btnCreate').onclick = createRoom;
    $('btnTBack').onclick = function () { closeTRoom(); openTHome(); };
    $('btnStart').onclick = startGameTeacher;
    $('btnEnd').onclick = endGameTeacher;
    $('btnCsv').onclick = exportCsv;
    $('btnCopy').onclick = function () { try { navigator.clipboard.writeText(TR.link); toast('คัดลอกลิงก์แล้ว'); } catch (e) { toast(TR.link); } };
    function liveFull() { setTab('live'); var w = $('liveWrap'); if (w.requestFullscreen) w.requestFullscreen().catch(function () { }); }
    $('btnProj').onclick = liveFull; $('btnLiveFull').onclick = liveFull;
    document.addEventListener('fullscreenchange', function () { setTimeout(function () { if (TR && TR.spec) Spectate.resize(); }, 150); });
    document.querySelectorAll('#scrTRoom .tab').forEach(function (t) { t.onclick = function () { setTab(t.dataset.tab); }; });
    document.querySelectorAll('.fbtn').forEach(function (b) {
      b.onclick = function () {
        document.querySelectorAll('.fbtn').forEach(function (x) { x.classList.toggle('on', x === b); });
        $('liveSel').value = ''; Spectate.setFollow(b.dataset.follow);
      };
    });
    $('liveSel').onchange = function () {
      if (!this.value) return;
      document.querySelectorAll('.fbtn').forEach(function (x) { x.classList.remove('on'); });
      Spectate.setFollow(this.value);
    };
    // วิชาและคลังข้อสอบ
    $('btnBank').onclick = openBank;
    $('btnBank2').onclick = function () { openBank(); openBankEd(); };
    $('btnBankBack').onclick = function () { $('bankEd').classList.add('hidden'); show('scrTHome'); };
    $('btnBankNew').onclick = function () { openBankEd(); };
    $('btnBedCancel').onclick = function () { $('bankEd').classList.add('hidden'); BK.edit = null; };
    $('btnBedCheck').onclick = analyze;
    $('btnBedSave').onclick = saveBank;
    $('btnTpl').onclick = $('btnTpl2').onclick = function () { download('ตัวอย่างข้อสอบ.csv', Bank.template()); };
    document.querySelectorAll('#impTabs .tab').forEach(function (t) { t.onclick = function () { setImpTab(t.dataset.imp); if (BK.edit && String(bedSource()).trim()) analyze(); }; });
    document.querySelectorAll('input[name=bedMode]').forEach(function (r) { r.onchange = function () { if (BK.edit && String(bedSource()).trim()) analyze(); }; });
    $('bedFile').onchange = function () {
      var f = this.files && this.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var txt = String(rd.result || '').replace(/^\uFEFF/, '');
        if (/^\s*[\[{]/.test(txt) && txt.indexOf('data:image/') >= 0) {
          $('bedReport').innerHTML = '<div class="rep">⏳ กำลังย่อภาพในไฟล์ให้เล็กลง (ช่วยให้มือถือนักเรียนโหลดเร็ว)…</div>';
          shrinkJsonImages(txt, function (out, info) { BK.fileText = out; analyze(); if (info) { var el = document.createElement('div'); el.className = 'note'; el.textContent = info; $('bedReport').insertBefore(el, $('bedReport').firstChild); } });
        } else { BK.fileText = txt; analyze(); }
      };
      rd.readAsText(f, 'utf-8');
    };
    $('btnResHome').onclick = function () { leaveGame(false); };
    $('btnMute').onclick = function () { var m = !Game.isMuted(); Game.setMuted(m); this.textContent = m ? '🔇' : '🔊'; };
    $('btnFull').onclick = toggleFull;
    // iPhone (Chrome/Safari) ไม่รองรับโหมดเต็มจอของหน้าเว็บ → ซ่อนปุ่มที่กดแล้วไม่เกิดอะไร
    if (!document.documentElement.requestFullscreen) $('btnFull').classList.add('hidden');
    bindPad($('scrGame'));
    window.addEventListener('beforeunload', function () { if (S) { try { DB.update('rooms/' + S.code + '/players/' + S.uid, { on: 0 }); } catch (e) { } } });
    DB.ready.then(initHome, function (e) {
      show('scrHome');
      modal('เชื่อมต่อฐานข้อมูลไม่สำเร็จ (' + esc(e && (e.code || e.message)) + ')<br>ตรวจว่าเปิดการล็อกอินแบบ Anonymous ใน Firebase แล้ว และลองโหลดหน้าใหม่');
    });
  }
  window.addEventListener('DOMContentLoaded', init);

  // ใช้ทดสอบ/ดีบัก
  window.__app = { get S() { return S; }, get TR() { return TR; }, get BK() { return BK; }, show: show };
})();
