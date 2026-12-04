/* ============================================================
 * เอนจินเกมแพลตฟอร์ม  window.Game
 *   Game.start({canvas, cfg, level, hooks, me:{uid,name,color,hat}, restore})
 *   cfg  : { startAt, endAt, lives, penalty, share }   (เวลาเป็นมิลลิวินาทีตามนาฬิกาเซิร์ฟเวอร์)
 *   hooks: { now(), onAsk(idx), onStats(obj), onPos(str), onFinish(info), onTimeUp(), onToast(msg) }
 * ============================================================ */
(function () {
  'use strict';
  var L = window.Level, TS = L.TS, H = L.H, VH = H * TS, GY = L.GY, T = L.T, DOOR_X = L.DOOR_X;
  var FONT = "Sarabun,'Noto Sans Thai',Loma,Tahoma,sans-serif";

  // ค่าฟิสิกส์ (พิกเซล/วินาที)
  var MAXV = 150, ACC = 1100, FRIC = 1500, GRAV = 1500, JV = 520, MAXFALL = 640;
  var POS_INTERVAL = 0.3;    // วินาที ระหว่างการส่งตำแหน่ง (เพิ่มค่านี้ให้ประหยัดข้อมูล เช่น 0.4)

  var cv, ctx, dpr = 1, scale = 1, viewW = 640;
  var lv, cfg, hooks, P, spr, qmap, me;
  var running = false, raf = 0, lastT = 0, acc = 0, gtime = 0;
  var keys = { left: false, right: false, jump: false }, prevJump = false;
  var camX = 0, ghosts = {}, parts = [], bumpT = {};
  var doorOpen = false, doorAnim = 0, timeUpFired = false;
  var statsT = 0, posT = 0, lastPos = '', statsDirty = true, floorTile = null, skyGrad = null;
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
    spr = Sprites.tiles();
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
    keys.left = keys.right = keys.jump = false; prevJump = false;
    running = true; statsDirty = true; statsT = 0; posT = 0; lastPos = '';
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    lastT = performance.now(); acc = 0;
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('keyup', onKey, true);
  }

  function resize() {
    if (!cv) return;
    var r = cv.parentNode.getBoundingClientRect();
    var w = Math.max(200, r.width), h = Math.max(120, r.height);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    scale = h / VH;
    viewW = w / scale;
    skyGrad = null;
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
    var dt = Math.min(0.1, (t - lastT) / 1000); lastT = t; acc += dt;
    var guard = 0;
    while (acc >= 1 / 60 && guard++ < 8) { step(1 / 60); acc -= 1 / 60; }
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
    if (posT <= 0) { posT = POS_INTERVAL; emitPos(); }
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
    if (!cfg.share || !hooks.onPos) return;
    var s = Math.round(P.x) + ',' + Math.round(P.y) + ',' + P.face + ',' + (P.state === 'done' ? 4 : animCode());
    if (s !== lastPos || force) { lastPos = s; hooks.onPos(s); }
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

  /* ---------- วาด ---------- */
  function txt(s, x, y, size, color, align, stroke) {
    ctx.font = 'bold ' + size + 'px ' + FONT;
    ctx.textAlign = align || 'center';
    if (stroke) { ctx.lineWidth = 3; ctx.strokeStyle = stroke; ctx.strokeText(s, x, y); }
    ctx.fillStyle = color; ctx.fillText(s, x, y);
  }
  function mkFloor() {
    var c = document.createElement('canvas'); c.width = c.height = TS; var x = c.getContext('2d');
    x.fillStyle = '#b98a5a'; x.fillRect(0, 0, TS, TS);
    x.fillStyle = '#9c7143'; x.fillRect(0, 0, TS, 2); x.fillRect(0, 12, TS, 1); x.fillRect(8, 0, 1, 12); x.fillRect(17, 13, 1, 11);
    x.fillStyle = '#cfa070'; x.fillRect(0, 2, TS, 1);
    return c;
  }

  function drawBackground() {
    if (!skyGrad) { skyGrad = ctx.createLinearGradient(0, 0, 0, VH); skyGrad.addColorStop(0, '#7fd0ff'); skyGrad.addColorStop(0.7, '#cdf1ff'); skyGrad.addColorStop(1, '#eaffdf'); }
    ctx.fillStyle = skyGrad; ctx.fillRect(0, 0, viewW, VH);
    // เมฆ
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (var i = 0; i < 12; i++) {
      var cx = ((i * 230 + (i * 53) % 90 - camX * 0.22) % 2760 + 2760) % 2760 - 200;
      var cy = 30 + (i * 37) % 70;
      ctx.fillRect(cx, cy + 10, 60, 14); ctx.fillRect(cx + 10, cy, 40, 14); ctx.fillRect(cx + 40, cy + 6, 36, 14); ctx.fillRect(cx - 12, cy + 14, 30, 10);
    }
    // เนินเขา 2 ชั้น
    function hills(f, base, amp, col) {
      ctx.fillStyle = col;
      for (var sx = 0; sx < viewW + 6; sx += 6) {
        var wx = sx + camX * f;
        var y = base + Math.sin(wx / 95) * amp + Math.sin(wx / 31) * (amp / 4);
        ctx.fillRect(sx, y, 6, VH - y);
      }
    }
    hills(0.35, 235, 26, '#9bdc8a');
    hills(0.6, 268, 16, '#6fc77a');
  }

  function drawRoom() {
    var rw = DOOR_X * TS;
    if (camX > rw + 40) return;
    // ผนังห้อง
    ctx.fillStyle = '#f6ecd2'; ctx.fillRect(TS, TS, rw - TS, GY * TS - TS);
    ctx.fillStyle = '#e5d4a8'; ctx.fillRect(TS, (GY - 3) * TS, rw - TS, 3 * TS);
    ctx.fillStyle = '#cdb888'; ctx.fillRect(TS, (GY - 3) * TS, rw - TS, 3);
    // กระดานดำ
    ctx.fillStyle = '#7b5a3c'; ctx.fillRect(2 * TS - 4, 2 * TS + 4, 7 * TS + 8, 4 * TS + 8);
    ctx.fillStyle = '#2f5d50'; ctx.fillRect(2 * TS, 2 * TS + 8, 7 * TS, 4 * TS);
    ctx.fillStyle = '#9a7452'; ctx.fillRect(2 * TS, 6 * TS + 10, 7 * TS, 5);
    txt('ห้องเรียนเคมี', 5.5 * TS, 3.7 * TS, 15, '#ffffff', 'center');
    var msg = P && P.state === 'lobby' ? (cfg.startAt ? 'เตรียมตัว…' : 'รอครูกดเริ่มเกม…') : 'ไปกันเลย!';
    txt(msg, 5.5 * TS, 4.9 * TS, 12, '#ffe066', 'center');
    txt('H₂O  CO₂  NaCl', 5.5 * TS, 5.7 * TS, 9, '#bfe6d8', 'center');
    // หน้าต่าง
    for (var w = 0; w < 2; w++) {
      var wx = (10 + w * 2.3) * TS;
      ctx.fillStyle = '#8c6a47'; ctx.fillRect(wx - 3, 3 * TS - 3, 2 * TS + 6, 3 * TS + 6);
      ctx.fillStyle = '#9fdcff'; ctx.fillRect(wx, 3 * TS, 2 * TS, 3 * TS);
      ctx.fillStyle = '#8c6a47'; ctx.fillRect(wx + TS - 1, 3 * TS, 2, 3 * TS); ctx.fillRect(wx, 4.5 * TS - 1, 2 * TS, 2);
    }
  }

  function drawDoor() {
    var x = DOOR_X * TS, y0 = (GY - 3) * TS, hh = 3 * TS;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y0, TS, hh); ctx.clip();
    var oy = -hh * doorAnim;
    ctx.fillStyle = '#5d3a17'; ctx.fillRect(x, y0 + oy, TS, hh);
    ctx.fillStyle = '#a0662f'; ctx.fillRect(x + 2, y0 + oy + 2, TS - 4, hh - 2);
    ctx.fillStyle = '#c28a50'; ctx.fillRect(x + 4, y0 + oy + 6, TS - 8, 18);
    ctx.fillStyle = '#8a5524'; ctx.fillRect(x + 4, y0 + oy + 30, TS - 8, 34);
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(x + 4, y0 + oy + 44, 4, 4);
    ctx.restore();
  }

  function drawTiles(time) {
    var tx0 = Math.max(0, Math.floor(camX / TS)), tx1 = Math.min(lv.W - 1, Math.ceil((camX + viewW) / TS));
    var frameQ = Math.floor(time * 3) % 2;
    if (!floorTile) floorTile = mkFloor();
    for (var ty = 0; ty < H; ty++) {
      for (var tx = tx0; tx <= tx1; tx++) {
        var t = lv.tiles[ty * lv.rowW + tx];
        if (!t || t === T.DOOR) continue;
        var key = ty * lv.rowW + tx, x = tx * TS, y = ty * TS, img = null;
        if (bumpT[key]) y -= Math.sin(Math.min(1, bumpT[key] / 0.16) * Math.PI) * 6;
        if (t === T.GROUND) img = tx <= DOOR_X ? floorTile : (ty === GY ? spr.grass : spr.dirt);
        else if (t === T.BRICK) img = spr.brick;
        else if (t === T.QBLOCK) img = spr.q[frameQ];
        else if (t === T.USED) img = spr.used;
        else if (t === T.STONE) img = spr.stone;
        else if (t === T.WALL) img = spr.wall;
        else if (t === T.PIPE) {
          var top = lv.tiles[(ty - 1) * lv.rowW + tx] !== T.PIPE;
          var left = lv.tiles[ty * lv.rowW + tx - 1] !== T.PIPE;
          img = spr.pipe[(top ? 't' : 'b') + (left ? 'l' : 'r')];
        }
        if (img) ctx.drawImage(img, x, y);
      }
    }
  }

  function drawFlags(time) {
    for (var i = 0; i < lv.checkpoints.length; i++) {
      var cp = lv.checkpoints[i], x = cp.tx * TS + 4;
      if (x < camX - 30 || x > camX + viewW + 30) continue;
      var on = P.cp >= i;
      ctx.fillStyle = '#6b7380'; ctx.fillRect(x, GY * TS - 40, 3, 40);
      ctx.fillStyle = on ? '#35c56b' : '#9aa3b2';
      ctx.beginPath(); ctx.moveTo(x + 3, GY * TS - 40); ctx.lineTo(x + 20, GY * TS - 33 + Math.sin(time * 5) * (on ? 1.5 : 0)); ctx.lineTo(x + 3, GY * TS - 26); ctx.fill();
    }
    // เส้นชัย
    var fx = lv.finishX;
    if (fx > camX - 80 && fx < camX + viewW + 160) {
      ctx.fillStyle = '#c9ced8'; ctx.fillRect(fx, GY * TS - 7 * TS, 4, 7 * TS);
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(fx + 2, GY * TS - 7 * TS, 5, 0, 6.3); ctx.fill();
      var fy = P.finished ? GY * TS - 40 : GY * TS - 7 * TS + 8;
      ctx.fillStyle = '#e8456b'; ctx.beginPath(); ctx.moveTo(fx + 4, fy); ctx.lineTo(fx + 36, fy + 12); ctx.lineTo(fx + 4, fy + 24); ctx.fill();
      // ปราสาท
      var cx = lv.castleX, cy = GY * TS - 4 * TS;
      ctx.fillStyle = '#9aa3b2'; ctx.fillRect(cx, cy, 4 * TS, 4 * TS);
      ctx.fillStyle = '#7d8696'; for (var k = 0; k < 4; k++) ctx.fillRect(cx + k * TS + 4, cy - 10, 14, 10);
      ctx.fillStyle = '#3b2f2f'; ctx.fillRect(cx + 1.5 * TS, cy + 2.2 * TS, TS, 1.8 * TS); ctx.beginPath(); ctx.arc(cx + 2 * TS, cy + 2.2 * TS, TS / 2, Math.PI, 0); ctx.fill();
      txt('จบด่าน', cx + 2 * TS, cy + 1.2 * TS, 12, '#ffffff', 'center');
    }
  }

  function drawCoins(time) {
    for (var i = 0; i < lv.coins.length; i++) {
      var c = lv.coins[i];
      if (c.got || c.x < camX - 16 || c.x > camX + viewW + 16) continue;
      ctx.drawImage(spr.coin[Math.floor(time * 8 + i) % 4], c.x - 8, c.y - 8 + Math.sin(time * 3 + i) * 1.5);
    }
  }
  function drawEnemies(time) {
    for (var i = 0; i < lv.enemies.length; i++) {
      var e = lv.enemies[i];
      if (e.x < camX - 30 || e.x > camX + viewW + 30) continue;
      var s = Sprites.enemy(e.kind);
      if (e.dead) { if (e.dead < 0.6) ctx.drawImage(s.flat, e.x - 2, e.y); continue; }
      ctx.drawImage(Math.floor(time * 4 + i) % 2 ? s.w1 : s.w2, e.x - 2, e.y);
    }
  }

  function drawPlayerSprite(color, hat, x, y, w, h, face, anim, alpha) {
    var fr = Sprites.player(color, hat)[anim] || Sprites.player(color, hat).idle;
    var img = fr[face < 0 ? 1 : 0];
    if (alpha !== 1) ctx.globalAlpha = alpha;
    ctx.drawImage(img, Math.round(x + w / 2 - 12), Math.round(y + h - img.height));
    if (alpha !== 1) ctx.globalAlpha = 1;
  }
  function bubble(x, y) {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 7, 0, 6.3); ctx.fill();
    ctx.beginPath(); ctx.arc(x - 6, y + 9, 2.5, 0, 6.3); ctx.fill();
    txt('?', x, y + 4, 11, '#e8456b', 'center');
  }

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
      drawPlayerSprite(g.color, g.hat, g.x, g.y, 16, 22, g.f, anim, 0.55);
      shown++;
      if (g.a === 3) bubble(g.x + 8, g.y - 28);
      if (shown <= 60) txt(g.name || '', g.x + 8, g.y - 8 - (g.a === 3 ? 0 : 0) - 6, 8, 'rgba(255,255,255,0.95)', 'center', 'rgba(20,30,50,0.75)');
    }
  }

  function drawParts() {
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.k === 't') { ctx.globalAlpha = Math.min(1, p.life * 1.6); txt(p.text, p.x, p.y, 11, p.color, 'center', 'rgba(0,0,0,0.55)'); ctx.globalAlpha = 1; }
      else { ctx.fillStyle = p.color; ctx.fillRect(p.x - 3, p.y - 3, 6, 6); }
    }
  }

  function render(dt) {
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    var time = gtime;
    drawBackground();
    ctx.save();
    ctx.translate(-Math.round(camX), 0);
    drawRoom();
    drawTiles(time);
    drawDoor();
    drawFlags(time);
    drawCoins(time);
    drawEnemies(time);
    drawGhosts(dt);
    // ผู้เล่น (ตัวเอง)
    var hidden = P.state === 'done' && P.finished;
    if (!hidden && !(P.invuln > 0 && Math.floor(P.invuln * 12) % 2 === 0)) {
      drawPlayerSprite(me.color, me.hat, P.x, P.y, P.w, P.h, P.face, P.anim, 1);
    }
    if (!hidden) {
      txt(me.name || 'ฉัน', P.x + P.w / 2, P.y - 14, 9, '#fff6a8', 'center', 'rgba(20,30,50,0.85)');
      if (P.state === 'ask') bubble(P.x + 8, P.y - 30);
    }
    drawParts();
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
    flushStats: function () { statsDirty = true; emitStats(true); }
  };
})();
