/* ============================================================
 * เอนจินเกมแพลตฟอร์ม  window.Game
 *   Game.start({canvas, cfg, level, hooks, me:{uid,name,color,hat}, restore})
 *   cfg  : { startAt, endAt, lives, penalty, share }   (เวลาเป็นมิลลิวินาทีตามนาฬิกาเซิร์ฟเวอร์)
 *   hooks: { now(), onAsk(idx), onStats(obj), onPos(str), onFinish(info), onTimeUp(), onToast(msg) }
 * ============================================================ */
(function () {
  'use strict';
  var L = window.Level, TS = L.TS, H = L.H, VH = H * TS, GY = L.GY, T = L.T, DOOR_X = L.DOOR_X;

  // ค่าฟิสิกส์ (พิกเซล/วินาที)
  var MAXV = 150, ACC = 1100, FRIC = 1500, GRAV = 1500, JV = 520, MAXFALL = 640;
  var POS_SOLO = 1.2;        // โหมดเล่นแยก: ส่งตำแหน่งให้ครูดูสดเท่านั้น จึงส่งห่างขึ้น
  var POS_WATCH = 0.083;     // ครูกำลังดูคนนี้อยู่: ส่งตำแหน่ง+สถานะด่านจริง ~12 ครั้ง/วินาที ให้จอครูลื่น
  var watched = false;
  var POS_INTERVAL = 0.3;    // วินาที ระหว่างการส่งตำแหน่ง (เพิ่มค่านี้ให้ประหยัดข้อมูล เช่น 0.4)

  var cv, ctx, dpr = 1, scale = 1, viewW = 640;
  var lv, cfg, hooks, P, qmap, me;
  var running = false, raf = 0, lastT = 0, acc = 0, gtime = 0;
  var keys = { left: false, right: false, jump: false }, prevJump = false;
  var camX = 0, ghosts = {}, parts = [], bumpT = {};
  var doorOpen = false, doorAnim = 0, timeUpFired = false;
  var statsT = 0, posT = 0, lastPos = '', statsDirty = true;
  var audio = null, muted = false;

  /* ---------- เสียง ---------- */
  function sfx(name) {
    if (muted) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      var now = audio.currentTime;
      function beep(f0, f1, dur, type, vol) {
        var o = audio.createOscillator(), g = audio.createGain();
        o.type = type || 'square'; o.frequency.setValueAtTime(f0, now);
        if (f1) o.frequency.exponentialRampToValueAtTime(f1, now + dur);
        g.gain.setValueAtTime(vol || 0.05, now); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        o.connect(g); g.connect(audio.destination); o.start(now); o.stop(now + dur);
      }
      if (name === 'jump') beep(380, 760, 0.14);
      else if (name === 'coin') { beep(988, 988, 0.07); setTimeout(function () { try { now = audio.currentTime; beep(1319, 1319, 0.18); } catch (e) { } }, 70); }
      else if (name === 'stomp') beep(300, 90, 0.12);
      else if (name === 'hurt') beep(260, 80, 0.3, 'sawtooth', 0.06);
      else if (name === 'bump') beep(160, 120, 0.08);
      else if (name === 'ok') { beep(523, 523, 0.1); setTimeout(function () { try { now = audio.currentTime; beep(659, 659, 0.1); } catch (e) { } }, 100); setTimeout(function () { try { now = audio.currentTime; beep(784, 784, 0.2); } catch (e) { } }, 200); }
      else if (name === 'no') { beep(220, 110, 0.35, 'triangle', 0.08); }
      else if (name === 'fin') { [523, 659, 784, 1047].forEach(function (f, i) { setTimeout(function () { try { now = audio.currentTime; beep(f, f, 0.18); } catch (e) { } }, i * 120); }); }
    } catch (e) { }
  }

  /* ---------- เริ่ม/หยุด ---------- */
  function start(o) {
    stop();
    cv = o.canvas; ctx = cv.getContext('2d');
    cfg = o.cfg; hooks = o.hooks; lv = o.level; me = o.me;
    Render.init();
    qmap = {};
    lv.qblocks.forEach(function (q, i) { qmap[q.ty * lv.rowW + q.tx] = i; });
    var rs = o.restore || {};
    var spawnTx = 2 + (L.hashStr(me.uid) % 11);
    P = {
      x: spawnTx * TS, y: GY * TS - 22, w: 16, h: 22, vx: 0, vy: 0, face: 1, onGround: false, coyote: 0, jbuf: 0, invuln: 0,
      state: 'lobby', anim: 'idle', animT: 0, cp: rs.cp !== undefined ? rs.cp : -1, maxProg: rs.prog || 0,
      lives: rs.lives || cfg.lives, score: rs.score || 0, coins: rs.coins || 0, correct: rs.correct || 0, wrong: rs.wrong || 0,
      deaths: rs.deaths || 0, finished: !!rs.finished, finishedAt: rs.finishedAt || 0, asking: -1, pendingZero: false
    };
    (rs.usedIdx || []).forEach(function (i) {
      var q = lv.qblocks[i]; if (q) { q.used = true; lv.tiles[q.ty * lv.rowW + q.tx] = T.USED; }
    });
    doorOpen = false; doorAnim = 0; timeUpFired = false; parts = []; bumpT = {}; ghosts = {};
    // ถ้าเริ่มไปแล้ว (เข้าช้า/รีเฟรช) ให้ประตูเปิดทันที
    var now = hooks.now();
    if (cfg.startAt && now >= cfg.startAt + 1500) { openDoor(true); P.state = 'play'; respawn(true); }
    if (P.finished) { openDoor(true); P.state = 'done'; P.x = lv.castleX + 22; P.y = GY * TS - P.h - 1; P.maxProg = 1; }
    keys.left = keys.right = keys.jump = false; prevJump = false; watched = false;
    running = true; statsDirty = true; statsT = 0; posT = 0; lastPos = '';
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resizeSoon);
    window.addEventListener('vpchange', resize);
    resizeSoon();
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    lastT = performance.now(); acc = 0;
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    window.removeEventListener('orientationchange', resizeSoon);
    window.removeEventListener('vpchange', resize);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('keyup', onKey, true);
  }

  var rsW = 0, rsH = 0, rsChk = 0;
  // iOS ส่ง resize มาช้า/ด้วยค่าเก่า จึงวัดซ้ำหลายจังหวะหลังหมุนจอ
  function resizeSoon() { [80, 250, 600, 1200].forEach(function (ms) { setTimeout(resize, ms); }); }
  function resize() {
    if (!cv) return;
    var pn = cv.parentNode, r = pn.getBoundingClientRect();
    var w = Math.max(200, pn.clientWidth || r.width), h = Math.max(120, pn.clientHeight || r.height);
    rsW = w; rsH = h;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    scale = h / VH;
    viewW = w / scale;
  }

  function onKey(e) {
    if (window.Quiz && Quiz.isOpen()) return;
    var t = e.target && e.target.tagName;
    if (t === 'INPUT' || t === 'TEXTAREA') return;
    var down = e.type === 'keydown', k = e.key, used = true;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = down;
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = down;
    else if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') keys.jump = down;
    else used = false;
    if (used) e.preventDefault();
  }
  function setKey(name, v) { keys[name] = !!v; }

  /* ---------- ลูป ---------- */
  function loop(t) {
    if (!running) return;
    var dt = Math.max(0, Math.min(0.1, (t - lastT) / 1000)); lastT = t; acc += dt;
    var guard = 0;
    while (acc >= 1 / 60 && guard++ < 8) { step(1 / 60); acc -= 1 / 60; }
    // ตรวจเป็นระยะว่ากรอบเกมเปลี่ยนขนาดโดยไม่มี event หรือไม่ (กันจอค้างขนาดเก่าบน iOS)
    if ((++rsChk & 15) === 0 && cv) { var pn = cv.parentNode; if (Math.abs(pn.clientWidth - rsW) > 1 || Math.abs(pn.clientHeight - rsH) > 1) resize(); }
    render(dt);
    raf = requestAnimationFrame(loop);
  }

  function tileAt(tx, ty) {
    if (ty < 0) return T.EMPTY;
    if (ty >= H) return T.EMPTY;
    if (tx < 0) return T.WALL;
    if (tx >= lv.W) return T.WALL;
    return lv.tiles[ty * lv.rowW + tx];
  }
  function isSolid(t) { return t === T.GROUND || t === T.BRICK || t === T.QBLOCK || t === T.USED || t === T.PIPE || t === T.STONE || t === T.WALL || t === T.DOOR; }

  function openDoor(instant) {
    doorOpen = true; doorAnim = instant ? 1 : 0;
    if (instant) clearDoor();
  }
  function clearDoor() { for (var y = GY - 3; y < GY; y++) if (lv.tiles[y * lv.rowW + DOOR_X] === T.DOOR) lv.tiles[y * lv.rowW + DOOR_X] = T.EMPTY; }

  function respawn(snap) {
    var cp = P.cp >= 0 ? lv.checkpoints[P.cp] : null;
    P.x = cp ? cp.x : (DOOR_X + 2) * TS; P.y = GY * TS - P.h - 1;
    P.vx = P.vy = 0; P.invuln = 2.2; P.onGround = false;
    camX = Math.max(0, P.x - viewW * 0.42);
  }

  function zeroLives() {
    P.lives = cfg.lives; P.deaths++;
    var before = P.score;
    P.score = Math.max(0, P.score - (cfg.penalty || 0));
    hooks.onToast && hooks.onToast('ชีวิตหมด! เกิดใหม่ที่จุดเช็คพอยต์ (หัก ' + (before - P.score) + ' คะแนน)');
    popup('−' + (before - P.score), P.x, P.y - 10, '#ff5d73');
    respawn(); statsDirty = true; emitStats(true);
  }
  function loseLife(reason) {
    sfx('hurt');
    P.lives--;
    statsDirty = true;
    if (P.lives <= 0) { zeroLives(); return; }
    if (reason === 'pit') respawn();
    else { P.invuln = 1.8; P.vy = -250; P.vx = -P.face * 150; }
    emitStats(true);
  }

  function popup(text, x, y, color) { parts.push({ k: 't', text: text, x: x, y: y, vy: -34, life: 1.0, color: color || '#fff' }); }

  /* ---------- อัปเดต ---------- */
  function step(dt) {
    gtime += dt;
    var now = hooks.now();
    if (!doorOpen && cfg.startAt && now >= cfg.startAt) openDoor(false);
    if (doorOpen && doorAnim < 1) {
      doorAnim = Math.min(1, doorAnim + dt / 0.8);
      if (doorAnim >= 0.75) clearDoor();
    }
    if (doorOpen && doorAnim >= 0.75 && P.state === 'lobby') P.state = 'play';
    if (cfg.endAt && now >= cfg.endAt && !timeUpFired) {
      timeUpFired = true;
      if (P.state !== 'done') P.state = 'timeup';
      hooks.onTimeUp && hooks.onTimeUp();
    }
    updatePlayer(dt, now);
    updateEnemies(dt);
    if (P.invuln > 0) P.invuln -= dt;
    Object.keys(bumpT).forEach(function (k) { bumpT[k] -= dt; if (bumpT[k] <= 0) delete bumpT[k]; });
    parts = parts.filter(function (p) { p.life -= dt; if (p.k === 'c') { p.vy += 700 * dt; } p.y += p.vy * dt; if (p.vx) p.x += p.vx * dt; return p.life > 0; });
    // กล้อง
    var worldW = lv.W * TS;
    var target = P.x + P.w / 2 - viewW * 0.42;
    target = Math.max(0, Math.min(Math.max(0, worldW - viewW), target));
    camX += (target - camX) * Math.min(1, dt * 7);
    // ส่งข้อมูล
    statsT -= dt; posT -= dt;
    if (statsT <= 0) { statsT = 1.5; emitStats(false); }
    if (posT <= 0) { posT = watched ? POS_WATCH : (cfg.share ? POS_INTERVAL : POS_SOLO); emitPos(); if (watched) emitView(); }
  }

  function updatePlayer(dt, now) {
    var st = P.state;
    var frozen = (st === 'ask' || st === 'timeup' || st === 'done');
    var dir = 0;
    if (st === 'finishing') dir = 1;
    else if (!frozen) dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);

    if (frozen) { P.vx = 0; }
    else {
      var target = dir * (st === 'finishing' ? 90 : MAXV);
      if (dir !== 0) {
        P.face = dir;
        P.vx += (target > P.vx ? 1 : -1) * ACC * dt;
        if ((dir > 0 && P.vx > target) || (dir < 0 && P.vx < target)) P.vx = target;
      } else {
        var f = FRIC * dt;
        if (Math.abs(P.vx) <= f) P.vx = 0; else P.vx -= (P.vx > 0 ? 1 : -1) * f;
      }
      var edge = keys.jump && !prevJump; prevJump = keys.jump;
      if (st !== 'finishing') {
        P.jbuf = edge ? 0.12 : Math.max(0, P.jbuf - dt);
        P.coyote = P.onGround ? 0.1 : Math.max(0, P.coyote - dt);
        if (P.jbuf > 0 && P.coyote > 0) { P.vy = -JV; P.jbuf = 0; P.coyote = 0; P.onGround = false; sfx('jump'); }
        if (!keys.jump && P.vy < -JV * 0.45) P.vy = -JV * 0.45;
      }
    }
    if (st === 'ask') P.vy = 0; else P.vy = Math.min(MAXFALL, P.vy + GRAV * dt);

    if (st !== 'ask') {
      moveX(P.vx * dt);
      moveY(P.vy * dt);
    }

    // หลุมพราง
    if (P.y > VH + 40 && (st === 'play' || st === 'lobby')) {
      if (st === 'lobby') { P.x = 3 * TS; P.y = GY * TS - P.h - 1; P.vy = 0; }
      else loseLife('pit');
    }
    if (st !== 'play') {
      if (st === 'finishing' && P.x >= lv.castleX + 22) { P.state = 'done'; statsDirty = true; emitStats(true); }
    }
    if (P.state === 'play') {
      // จุดเช็คพอยต์
      for (var i = P.cp + 1; i < lv.checkpoints.length; i++) {
        if (P.x >= lv.checkpoints[i].x - 4) { P.cp = i; statsDirty = true; popup('จุดเช็คพอยต์', P.x, P.y - 14, '#35c56b'); } else break;
      }
      var startX = (DOOR_X + 1) * TS;
      var prog = Math.max(0, Math.min(1, (P.x - startX) / (lv.finishX - startX)));
      if (prog > P.maxProg + 0.002) { P.maxProg = prog; statsDirty = true; }
      // เหรียญ
      for (i = 0; i < lv.coins.length; i++) {
        var c = lv.coins[i];
        if (c.got) continue;
        if (Math.abs(c.x - (P.x + P.w / 2)) < 14 && Math.abs(c.y - (P.y + P.h / 2)) < 16) {
          c.got = true; P.coins++; P.score += 10; statsDirty = true; sfx('coin'); popup('+10', c.x, c.y - 6, '#ffd23f');
        }
      }
      // ศัตรู
      for (i = 0; i < lv.enemies.length; i++) {
        var e = lv.enemies[i];
        if (e.dead) continue;
        if (P.x < e.x + e.w && P.x + P.w > e.x && P.y < e.y + e.h && P.y + P.h > e.y) {
          if (P.vy > 40 && (P.y + P.h) - e.y < 13) {
            e.dead = 0.001; P.vy = -300; P.score += 20; statsDirty = true; sfx('stomp'); popup('+20', e.x, e.y - 6, '#fff');
          } else if (P.invuln <= 0) {
            loseLife('enemy');
            if (P.state !== 'play') break;
          }
        }
      }
      // เส้นชัย
      if (P.x + P.w / 2 >= lv.finishX) finishRun(now);
    }

    // ท่าทาง
    P.animT += dt;
    if (P.state === 'ask') P.anim = 'ask';
    else if (!P.onGround) P.anim = 'jump';
    else if (Math.abs(P.vx) > 12) P.anim = (Math.floor(P.animT / 0.11) % 2) ? 'walk1' : 'walk2';
    else P.anim = 'idle';
  }

  function finishRun(now) {
    if (P.finished) return;
    P.finished = true; P.finishedAt = now; P.state = 'finishing';
    var remain = cfg.endAt ? Math.max(0, (cfg.endAt - now) / 1000) : 0;
    var bonus = 200 + Math.min(200, Math.round(remain / 3));
    P.score += bonus; P.maxProg = 1; statsDirty = true;
    sfx('fin');
    for (var i = 0; i < 40; i++) parts.push({ k: 'c', x: lv.finishX, y: GY * TS - 120, vx: (Math.random() - 0.5) * 240, vy: -Math.random() * 260, life: 1.4, color: ['#ffd23f', '#ff5d73', '#35c56b', '#2fb8ff'][i % 4] });
    popup('เส้นชัย! +' + bonus, P.x, P.y - 20, '#ffd23f');
    emitStats(true);
    hooks.onFinish && hooks.onFinish({ bonus: bonus, score: P.score, at: now });
  }

  function moveX(dx) {
    if (!dx) return;
    P.x += dx;
    var t0 = Math.floor(P.y / TS), t1 = Math.floor((P.y + P.h - 0.01) / TS);
    var tx = dx > 0 ? Math.floor((P.x + P.w) / TS) : Math.floor(P.x / TS);
    for (var ty = t0; ty <= t1; ty++) {
      if (isSolid(tileAt(tx, ty))) {
        if (dx > 0) P.x = tx * TS - P.w; else P.x = (tx + 1) * TS;
        P.vx = 0; return;
      }
    }
  }
  function moveY(dy) {
    P.y += dy; P.onGround = false;
    var l = Math.floor(P.x / TS), r = Math.floor((P.x + P.w - 0.01) / TS);
    if (dy >= 0) {
      var ty = Math.floor((P.y + P.h) / TS);
      for (var tx = l; tx <= r; tx++) {
        if (isSolid(tileAt(tx, ty))) { P.y = ty * TS - P.h; P.vy = 0; P.onGround = true; return; }
      }
    } else {
      var ty2 = Math.floor(P.y / TS);
      var best = -1, bestOv = -1;
      for (var tx2 = l; tx2 <= r; tx2++) {
        if (isSolid(tileAt(tx2, ty2))) {
          var ov = Math.min(P.x + P.w, (tx2 + 1) * TS) - Math.max(P.x, tx2 * TS);
          if (ov > bestOv) { bestOv = ov; best = tx2; }
        }
      }
      if (best >= 0) { P.y = (ty2 + 1) * TS; P.vy = 0; headHit(best, ty2); }
    }
  }
  function headHit(tx, ty) {
    var t = tileAt(tx, ty), key = ty * lv.rowW + tx;
    if (t === T.QBLOCK && P.state === 'play') {
      var idx = qmap[key];
      if (idx === undefined) return;
      lv.tiles[key] = T.USED; lv.qblocks[idx].used = true;
      bumpT[key] = 0.16; sfx('bump');
      P.state = 'ask'; P.asking = idx; P.vx = 0;
      keys.left = keys.right = keys.jump = false; prevJump = false;
      parts.push({ k: 'c', x: tx * TS + 12, y: ty * TS, vx: 0, vy: -240, life: 0.55, color: '#ffd23f' });
      emitPos(true);
      hooks.onAsk && hooks.onAsk(idx);
    } else if (t === T.BRICK || t === T.USED || t === T.QBLOCK) {
      bumpT[key] = 0.12; sfx('bump');
    }
  }

  function updateEnemies(dt) {
    for (var i = 0; i < lv.enemies.length; i++) {
      var e = lv.enemies[i];
      if (e.dead) { e.dead += dt; continue; }
      e.x += e.dir * e.spd * dt;
      if (e.x < e.minx) { e.x = e.minx; e.dir = 1; }
      if (e.x > e.maxx) { e.x = e.maxx; e.dir = -1; }
    }
  }

  /* ---------- ผลคำตอบ (เรียกจากหน้าเมนูคำถาม) ---------- */
  function applyAnswer(res) {
    var out = {};
    if (res.correct) {
      var pts = 100 + Math.round(50 * (res.frac || 0));
      P.score += pts; P.correct++; out.points = pts; sfx('ok');
      popup('+' + pts, P.x, P.y - 18, '#7CFC8A');
    } else {
      P.wrong++; P.lives--; out.lifeLost = true; sfx('no');
      if (P.lives <= 0) { P.pendingZero = true; out.note = 'ชีวิตหมด! เกิดใหม่และหักคะแนน ' + (cfg.penalty || 0); }
    }
    statsDirty = true;
    return out;
  }
  function endAsk() {
    if (P.state !== 'ask') return;
    P.state = P.finished ? 'done' : 'play';
    P.asking = -1;
    if (P.pendingZero) { P.pendingZero = false; zeroLives(); }
    else { P.invuln = Math.max(P.invuln, 0.8); }
    if (timeUpFired && P.state !== 'done') P.state = 'timeup';
    emitStats(true); emitPos(true);
  }

  /* ---------- ส่งข้อมูลออก ---------- */
  function emitStats(force) {
    if (!statsDirty && !force) return;
    statsDirty = false;
    hooks.onStats && hooks.onStats({
      score: P.score, lives: P.lives, coins: P.coins, correct: P.correct, wrong: P.wrong, prog: Math.round(P.maxProg * 1000) / 10,
      deaths: P.deaths, cp: P.cp, fin: P.finished ? (P.finishedAt || 1) : 0, st: P.state
    });
  }
  function animCode() { return { idle: 0, walk1: 1, walk2: 1, jump: 2, ask: 3 }[P.anim] || 0; }
  function emitPos(force) {
    if (!hooks.onPos) return;
    // x,y,ทิศ,ท่า,ความเร็วแนวนอน,ความเร็วแนวตั้ง (ไม่เกิน 40 ตัวอักษรตามกฎฐานข้อมูล)
    var s = Math.round(P.x) + ',' + Math.round(P.y) + ',' + P.face + ',' + (P.state === 'done' ? 4 : animCode()) + ',' + Math.round(P.vx) + ',' + Math.round(P.vy);
    if (s !== lastPos || force) { lastPos = s; hooks.onPos(s); }
  }

  // สถานะด่านจริงของคนที่ครูกำลังดู: ศัตรู(ตำแหน่ง, x=ถูกเหยียบ) | เหรียญที่เก็บแล้ว(hex) | กล่องคำถามที่ใช้แล้ว(0/1)
  function emitView() {
    if (!hooks.onView || !lv) return;
    var en = [], i;
    for (i = 0; i < lv.enemies.length; i++) { var e = lv.enemies[i]; en.push(Math.round(e.x) + (e.dead ? 'x' : '')); }
    var hex = '';
    for (i = 0; i < lv.coins.length; i += 4) {
      hex += ((lv.coins[i].got ? 1 : 0) | ((lv.coins[i + 1] && lv.coins[i + 1].got) ? 2 : 0) | ((lv.coins[i + 2] && lv.coins[i + 2].got) ? 4 : 0) | ((lv.coins[i + 3] && lv.coins[i + 3].got) ? 8 : 0)).toString(16);
    }
    var used = lv.qblocks.map(function (q) { return q.used ? 1 : 0; }).join('');
    hooks.onView(en.join(',') + '|' + hex + '|' + used);
  }
  function setWatched(b) {
    b = !!b; if (b === watched) return;
    watched = b; posT = 0;
    if (b && running) { emitPos(true); emitView(); }
  }

  /* ---------- ผู้เล่นคนอื่น (โปร่งใส) ---------- */
  function setGhost(uid, info) {
    var g = ghosts[uid] || (ghosts[uid] = { x: 0, y: 0, tx: 0, ty: 0, f: 1, a: 0, init: false });
    if (info) { g.name = info.name; g.color = info.color; g.hat = info.hat; }
  }
  function moveGhost(uid, str) {
    if (!str || uid === me.uid) return;
    var g = ghosts[uid]; if (!g) g = ghosts[uid] = { x: 0, y: 0, tx: 0, ty: 0, f: 1, a: 0, init: false };
    var p = String(str).split(',');
    g.tx = +p[0]; g.ty = +p[1]; g.f = +p[2] || 1; g.a = +p[3] || 0;
    if (!g.init) { g.x = g.tx; g.y = g.ty; g.init = true; }
  }
  function removeGhost(uid) { delete ghosts[uid]; }

  /* ---------- วาด (ใช้ตัววาดร่วมใน render.js) ---------- */
  function msgRoom() { return P && P.state === 'lobby' ? (cfg.startAt ? 'เตรียมตัว…' : 'รอครูกดเริ่มเกม…') : 'ไปกันเลย!'; }

  function drawGhosts(dt) {
    var ids = Object.keys(ghosts), shown = 0;
    for (var i = 0; i < ids.length; i++) {
      var g = ghosts[ids[i]];
      if (!g.init) continue;
      var k = Math.min(1, dt * 9);
      g.x += (g.tx - g.x) * k; g.y += (g.ty - g.y) * k;
      if (g.x < camX - 40 || g.x > camX + viewW + 40) continue;
      if (g.a === 4) continue; // เข้าปราสาทแล้ว
      var anim = g.a === 2 ? 'jump' : g.a === 3 ? 'ask' : g.a === 1 ? (Math.floor(gtime / 0.11) % 2 ? 'walk1' : 'walk2') : 'idle';
      Render.playerSprite(ctx, null, g.color, g.hat, g.x, g.y, 16, 22, g.f, anim, 0.5);
      shown++;
      if (g.a === 3) Render.bubble(ctx, g.x + 8, g.y - 28);
      if (shown <= 60) Render.label(ctx, g.name || '', g.x + 8, g.y - 12, 8, false);
    }
  }

  function render(dt) {
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    var time = gtime;
    Render.background(ctx, camX, viewW, time);
    ctx.save();
    ctx.translate(-Math.round(camX * 2) / 2, 0);
    Render.room(ctx, camX, msgRoom(), time);
    Render.tiles(ctx, lv, camX, viewW, time, bumpT);
    Render.door(ctx, doorAnim);
    Render.flags(ctx, lv, camX, viewW, time, P.cp, P.finished);
    Render.coins(ctx, lv, camX, viewW, time);
    Render.enemies(ctx, lv, camX, viewW, time);
    drawGhosts(dt);
    // ผู้เล่น (ตัวเอง)
    var hidden = P.state === 'done' && P.finished;
    if (!hidden && !(P.invuln > 0 && Math.floor(P.invuln * 12) % 2 === 0)) {
      Render.playerSprite(ctx, lv, me.color, me.hat, P.x, P.y, P.w, P.h, P.face, P.anim, 1);
    }
    if (!hidden) {
      Render.label(ctx, me.name || 'ฉัน', P.x + P.w / 2, P.y - 16, 9, true);
      if (P.state === 'ask') Render.bubble(ctx, P.x + 8, P.y - 32);
    }
    Render.particles(ctx, parts);
    ctx.restore();
  }

  function getState() { return P; }
  function getCamX() { return camX; }

  window.Game = {
    start: start, stop: stop, setKey: setKey, applyAnswer: applyAnswer, endAsk: endAsk,
    setGhost: setGhost, moveGhost: moveGhost, removeGhost: removeGhost, getState: getState,
    setCfg: function (p) { Object.keys(p).forEach(function (k) { cfg[k] = p[k]; }); },
    setMuted: function (m) { muted = m; }, isMuted: function () { return muted; },
    sfx: sfx, resize: resize, ghostIds: function () { return Object.keys(ghosts); },
    flushStats: function () { statsDirty = true; emitStats(true); },
    setWatched: setWatched
  };
})();
