/* ============================================================
 * จอดูสดสำหรับครู  window.Spectate
 * แสดงด่านเดียวกับที่นักเรียนเล่น (สร้างจาก seed เดียวกัน) พร้อมตัวละครทุกคนตามตำแหน่งจริงที่ส่งเข้ามา
 * กล้องตามผู้นำ / คนท้ายแถว / นักเรียนที่เลือก  และมีแถบแผนที่ทั้งด่านด้านล่าง
 * หมายเหตุ: เหรียญและศัตรูแสดงเป็นภาพประกอบ (แต่ละเครื่องของนักเรียนเล่นแยกกัน) ตำแหน่งตัวละคร สถานะ (วิ่ง กระโดด กำลังตอบ) เป็นข้อมูลจริง
 *   Spectate.start({canvas, getMeta, getPlayers, now})   Spectate.stop()
 *   Spectate.pos(uid, str)   Spectate.remove(uid)
 *   Spectate.setFollow('leader'|'last'|uid)   Spectate.getInfo()
 * ============================================================ */
(function () {
  'use strict';
  var L = window.Level, TS = L.TS, H = L.H, VH = H * TS, GY = L.GY, T = L.T, DOOR_X = L.DOOR_X;
  var cv, ctx, dpr = 1, scale = 1, viewW = 640, cssW = 640, cssH = 360;
  var lv, meta, getMeta, getPlayers, nowFn, raf = 0, running = false, lastT = 0, time = 0;
  var camX = 0, pos = {}, follow = 'leader', info = { uid: null, leader: null, last: null, count: 0 };
  var doorAnim = 0, dots = [], enemyBase = [], mapH = 40, reserve = 64;
  var use3d = false, lobbyNow = false, views = {}, mirror = false, deadAt = [], rateN = 0, rateT = 0, rateVal = 0;
  function nowS() { return performance.now() / 1000; }

  function start(o) {
    stop();
    cv = o.canvas; ctx = cv.getContext('2d'); getMeta = o.getMeta; meta = getMeta(); getPlayers = o.getPlayers; nowFn = o.now || Date.now;
    lv = Level.build(meta.seed, meta.nq);
    use3d = !!(window.World3D && World3D.supported() && World3D.attach(cv.parentNode) && World3D.open(lv));
    if (!use3d) Render.init();
    enemyBase = lv.enemies.map(function (e, i) { return { minx: e.minx, range: Math.max(8, e.maxx - e.minx), spd: e.spd, off: (i * 37) % 200 }; });
    pos = {}; views = {}; mirror = false; deadAt = []; camX = 0; time = 0; doorAnim = 0; running = true;
    cv.addEventListener('click', onClick);
    resize();
    window.addEventListener('resize', resize);
    lastT = performance.now(); raf = requestAnimationFrame(loop);
  }
  function stop() {
    if (running && use3d) World3D.close();
    running = false; cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    if (cv) cv.removeEventListener('click', onClick);
  }
  function resize() {
    if (!cv) return;
    var r = cv.parentNode.getBoundingClientRect();
    cssW = Math.max(240, r.width); cssH = Math.max(140, r.height);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    mapH = Math.max(36, Math.min(48, cssH * 0.13)); reserve = mapH + 24;
    scale = (cssH - reserve) / (use3d ? World3D.VIEW_H * TS : VH); viewW = cssW / scale;
    if (use3d) World3D.size(cssW, cssH - reserve);
  }
  // รับตำแหน่ง "x,y,ทิศ,ท่า,vx,vy" เก็บเป็นตัวอย่างพร้อมเวลาที่ได้รับ แล้วให้ตอนวาดไล่ตามด้วยการ interpolate (ไม่กระโดดตามช่วงที่ข้อมูลมา)
  function setPos(uid, str) {
    if (!str) return;
    var p = String(str).split(','), g = pos[uid] || (pos[uid] = { x: 0, y: 0, init: false, buf: [], gap: 0.3, last: 0, delay: 0.3 });
    var t = nowS(), sm = { t: t, x: +p[0], y: +p[1], f: +p[2] || 1, a: +p[3] || 0, vx: +p[4] || 0, vy: +p[5] || 0 };
    if (g.last) { var gp = t - g.last; if (gp > 0.015) g.gap = g.gap * 0.75 + Math.min(gp, 0.6) * 0.25; }
    g.last = t;
    g.buf.push(sm); if (g.buf.length > 60) g.buf.shift();
    g.tx = sm.x; g.ty = sm.y; g.f = sm.f; g.a = sm.a;
    if (!g.init) { g.x = sm.x; g.y = sm.y; g.init = true; }
    g.delay = Math.max(0.1, Math.min(0.55, g.gap * 1.5));
    rateN++;
  }
  // สถานะด่านจริงของคนที่กำลังดู
  function setView(uid, str) {
    if (!str) return;
    var seg = String(str).split('|'), en = seg[0] ? seg[0].split(',') : [];
    var v = views[uid] || (views[uid] = { buf: [], last: 0 });
    v.buf.push({ t: nowS(), ex: en.map(function (x) { return parseInt(x, 10) || 0; }), dead: en.map(function (x) { return /x$/.test(x); }), coins: seg[1] || '', used: seg[2] || '' });
    if (v.buf.length > 40) v.buf.shift();
    v.last = nowS();
  }
  // ตำแหน่ง ณ เวลา rt จากตัวอย่างที่เก็บไว้
  function sample(g, rt) {
    var b = g.buf, n = b.length, i;
    while (n > 3 && b[1].t < rt - 1) { b.shift(); n--; }
    var o = { x: b[0].x, y: b[0].y, f: b[0].f, a: b[0].a };
    if (n === 1 || rt <= b[0].t) return o;
    var last = b[n - 1];
    if (rt >= last.t) {   // ข้อมูลล่าสุดยังมาไม่ถึง: เดินต่อตามความเร็วอีกนิด
      var ex = Math.min(rt - last.t, 0.14);
      return { x: last.x + (last.a === 4 ? 0 : last.vx * ex), y: last.y, f: last.f, a: last.a };
    }
    for (i = 0; i < n - 1; i++) if (b[i + 1].t > rt) break;
    var A = b[i], B = b[i + 1], u = (rt - A.t) / Math.max(0.001, B.t - A.t);
    if (Math.abs(B.x - A.x) > 150 || Math.abs(B.y - A.y) > 160) return { x: A.x, y: A.y, f: A.f, a: A.a };   // เกิดใหม่/วาร์ป ไม่ต้องไถ
    return { x: A.x + (B.x - A.x) * u, y: A.y + (B.y - A.y) * u, f: u < 0.5 ? A.f : B.f, a: u < 0.5 ? A.a : B.a };
  }
  function removePos(uid) { delete pos[uid]; delete views[uid]; }
  function setFollow(v) { follow = v || 'leader'; }

  function loop(t) {
    if (!running) return;
    var dt = Math.max(0, Math.min(0.1, (t - lastT) / 1000)); lastT = t; time += dt;
    if (cv.parentNode.clientWidth > 2) frame(dt);
    raf = requestAnimationFrame(loop);
  }

  function pickTargets(players) {
    // ผู้เล่นที่มีตำแหน่งและยังไม่เข้าปราสาท
    var ids = Object.keys(pos).filter(function (u) { return pos[u].init && players[u] && players[u].name; });
    var act = ids.filter(function (u) { return pos[u].a !== 4 && !(players[u].fin); });
    var pool = act.length ? act : ids;
    var leader = null, last = null;
    pool.forEach(function (u) {
      if (!leader || pos[u].x > pos[leader].x) leader = u;
      if (!last || pos[u].x < pos[last].x) last = u;
    });
    return { ids: ids, leader: leader, last: last };
  }

  function frame(dt) {
    var players = getPlayers() || {};
    meta = getMeta() || meta;
    var now = nowFn();
    var started = meta.startAt && now >= meta.startAt;
    var lobby = !started; lobbyNow = lobby;
    // ประตู
    if (started) doorAnim = Math.min(1, doorAnim + dt / 0.8); else doorAnim = Math.max(0, doorAnim - dt);
    // ตัวละครเคลื่อนนุ่มนวล
    var tnow = nowS();
    Object.keys(pos).forEach(function (u) { var g = pos[u]; if (!g.buf.length) return; var r = sample(g, tnow - g.delay); g.x = r.x; g.y = r.y; g.f = r.f; g.a = r.a; });
    if (tnow - rateT >= 1) { rateVal = rateN / (tnow - rateT); rateN = 0; rateT = tnow; }
    var tg = pickTargets(players);
    var fu = follow === 'leader' ? tg.leader : follow === 'last' ? tg.last : (pos[follow] ? follow : tg.leader);
    info = { uid: fu, leader: tg.leader, last: tg.last, count: tg.ids.length, lobby: lobby };
    var worldW = lv.W * TS, target;
    if (lobby && !tg.ids.some(function (u) { return pos[u].x > DOOR_X * TS + 20; })) target = -1e6;
    else if (fu) target = pos[fu].x + 8 - viewW * (use3d ? 0.38 : 0.42);
    else target = camX;
    var lo = use3d ? Math.min(0, ((DOOR_X + 1) * TS - viewW) / 2) : 0;
    target = Math.max(lo, Math.min(Math.max(lo, worldW - viewW + (use3d ? 3 * TS : 0)), target));
    if (Math.abs(target - camX) > viewW * 2.5) camX = target;   // เปลี่ยนคนที่ตามซึ่งอยู่ไกล: ตัดภาพไปเลย
    camX += (target - camX) * Math.min(1, dt * 10);

    // ศัตรู เหรียญ กล่องคำถาม: ถ้าครูกำลังดูคนที่ส่งสถานะด่านจริงมา ใช้ของจริง ไม่งั้นแสดงเป็นภาพประกอบ
    var vw = fu && views[fu], realView = false, i;
    if (vw && vw.buf.length && tnow - vw.last < 1.5 && pos[fu]) {
      realView = true;
      var rt = tnow - pos[fu].delay, vb = vw.buf, vn = vb.length, ia = 0;
      while (vn > 3 && vb[1].t < rt - 1) { vb.shift(); vn--; }
      for (ia = 0; ia < vn - 1; ia++) if (vb[ia + 1].t > rt) break;
      var VA = vb[Math.min(ia, vn - 1)], VB = vb[Math.min(ia + 1, vn - 1)], uu = (vn > 1 && VB.t > VA.t) ? Math.max(0, Math.min(1, (rt - VA.t) / (VB.t - VA.t))) : 0;
      var VL = vb[vn - 1], late = rt >= VL.t;
      for (i = 0; i < lv.enemies.length; i++) {
        var e = lv.enemies[i], a0 = VA.ex[i], b0 = VB.ex[i], dd = (late ? VL.dead[i] : VB.dead[i]);
        if (a0 == null || b0 == null) continue;
        e.x = late ? VL.ex[i] : (Math.abs(b0 - a0) > 120 ? a0 : a0 + (b0 - a0) * uu);
        if (dd) { if (deadAt[i] == null) deadAt[i] = time; e.dead = Math.max(0.001, time - deadAt[i]); } else { deadAt[i] = null; e.dead = 0; }
      }
      var cs = (late ? VL : VB).coins;
      for (i = 0; i < lv.coins.length; i++) lv.coins[i].got = !!(parseInt(cs.charAt(i >> 2) || '0', 16) & (1 << (i & 3)));
      var us = (late ? VL : VB).used;
      for (i = 0; i < lv.qblocks.length; i++) {
        var q = lv.qblocks[i], isU = us.charAt(i) === '1';
        if (isU !== !!q.used) { q.used = isU; lv.tiles[q.ty * lv.rowW + q.tx] = isU ? T.USED : T.QBLOCK; }
      }
    }
    if (!realView) {
      if (mirror) { for (i = 0; i < lv.qblocks.length; i++) { var q2 = lv.qblocks[i]; if (q2.used) { q2.used = false; lv.tiles[q2.ty * lv.rowW + q2.tx] = T.QBLOCK; } } deadAt = []; }
      for (i = 0; i < lv.enemies.length; i++) {
        var e2 = lv.enemies[i], b = enemyBase[i], ph = (time * b.spd + b.off) % (2 * b.range);
        e2.x = b.minx + (ph < b.range ? ph : 2 * b.range - ph); e2.dead = 0;
      }
      var refX = fu ? pos[fu].x : 0;
      for (i = 0; i < lv.coins.length; i++) lv.coins[i].got = lv.coins[i].x < refX - 14;
    }
    mirror = realView;
    info.real = realView; info.rate = rateVal;

    // ---- วาด ----
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.fillStyle = '#dfe8e2'; ctx.fillRect(0, cssH - reserve, cssW, reserve);
    var msg = meta.status === 'ended' ? 'จบเกมแล้ว' : lobby ? (meta.startAt ? 'เตรียมตัว…' : 'รอครูกดเริ่มเกม…') : 'ไปกันเลย!';
    var cpIdx = fu && players[fu] && players[fu].cp !== undefined ? players[fu].cp : -1;
    if (use3d) { draw3d(dt, players, fu, tg, msg, cpIdx); drawMini(players, fu, tg); drawLive(fu); return; }
    camX = Math.max(0, camX); ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    Render.background(ctx, camX, viewW, time);
    ctx.save();
    ctx.translate(-Math.round(camX * 2) / 2, 0);
    Render.room(ctx, camX, msg, time);
    Render.tiles(ctx, lv, camX, viewW, time, null);
    Render.door(ctx, doorAnim);
    Render.flags(ctx, lv, camX, viewW, time, cpIdx, false);
    Render.coins(ctx, lv, camX, viewW, time);
    Render.enemies(ctx, lv, camX, viewW, time);
    drawPlayers(players, fu, tg);
    ctx.restore();
    drawMini(players, fu, tg);
    drawLive(fu);
  }
  // ป้ายสถานะมุมซ้ายบน: ● สด = กำลังได้ข้อมูลถี่ + เห็นด่านจริง
  function drawLive(fu) {
    if (!fu || lobbyNow) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var txt = (mirror ? '● สด · ด่านจริง' : '● สด (ประมาณ)') + ' · ' + Math.round(rateVal) + '/วิ';
    ctx.font = '700 11px ' + Render.FONT; ctx.textAlign = 'left';
    var w = ctx.measureText(txt).width + 16;
    var py = cssH - reserve - 26;
    ctx.fillStyle = 'rgba(255,255,255,.85)'; Render.rr(ctx, 8, py, w, 20, 10); ctx.fill();
    ctx.fillStyle = mirror ? '#e0405f' : '#5a6b62'; ctx.fillText(txt, 16, py + 14);
  }

  function animName(a) { return a === 2 ? 'jump' : a === 3 ? 'ask' : a === 1 ? (Math.floor(time / 0.11) % 2 ? 'walk1' : 'walk2') : 'idle'; }

  function avOf(av, id) { return Avatar.valid(av) ? av : Avatar.fallback(id); }
  var NET = ['idle', 'walk', 'jump', 'ask', 'idle'];
  function draw3d(dt, players, fu, tg, msg, cpIdx) {
    var list = [], lab = [];
    tg.ids.forEach(function (u) {
      var g = pos[u]; if (g.a === 4) return; var sp = dt > 0 ? Math.abs(g.x - (g.ox === undefined ? g.x : g.ox)) / dt : 0; g.ox = g.x; g.sp = (g.sp || 0) + (Math.min(400, sp) - (g.sp || 0)) * Math.min(1, dt * 8);
      var vy = dt > 0 ? (g.y - (g.oy === undefined ? g.y : g.oy)) / dt : 0; g.oy = g.y; g.svy = (g.svy || 0) + (Math.max(-600, Math.min(600, vy)) - (g.svy || 0)) * Math.min(1, dt * 12);
      var z = u === fu ? 0 : -0.45 - (Level.hashStr(u) % 7) * 0.13, a = NET[g.a] || 'idle'; if (a === 'idle' && g.sp > 40) a = 'walk';
      list.push({ id: u, x: g.x, y: g.y, h: 22, f: g.f, a: a, vx: Math.max(60, g.sp), vy: g.svy, av: players[u].av, hi: u === fu, z: z });
      if (g.x > camX - 40 && g.x < camX + viewW + 40) lab.push([u, g, z]);
    });
    World3D.draw({ cx: camX + viewW / 2, fy: fu && !lobbyNow ? pos[fu].y + 22 : GY * TS, dt: dt, time: time, door: doorAnim, msg: msg, cp: cpIdx, finished: false, bump: null, players: list });
    var many = lab.length > 14; lab.sort(function (a, b) { return (a[0] === fu ? 1 : 0) - (b[0] === fu ? 1 : 0); });
    lab.forEach(function (l) {
      var u = l[0], g = l[1], q = World3D.project(g.x + 8, g.y + 22 - 41, l[2]), strong = u === fu;
      if (!many || strong || u === tg.leader) Render.tag(ctx, (u === tg.leader ? '⭐ ' : '') + players[u].name, q.x, q.y - 4, strong ? 15 : 12, strong);
      if (g.a === 3) Render.think(ctx, q.x + 20, q.y - 30);
    });
  }

  function drawPlayers(players, fu, tg) {
    var vis = tg.ids.filter(function (u) { var g = pos[u]; return g.a !== 4 && g.x > camX - 40 && g.x < camX + viewW + 40; });
    var many = vis.length > 14;
    vis.sort(function (a, b) { return (a === fu ? 1 : 0) - (b === fu ? 1 : 0) || pos[a].y - pos[b].y; });
    vis.forEach(function (u) {
      var g = pos[u], p = players[u];
      Render.playerSprite(ctx, lv, avOf(p.av, u), g.x, g.y, 16, 22, g.f, animName(g.a), 1);
      if (g.a === 3) Render.bubble(ctx, g.x + 8, g.y - 30);
      var strong = u === fu;
      if (!many || strong || u === tg.leader) Render.label(ctx, (u === tg.leader ? '⭐ ' : '') + p.name, g.x + 8, g.y - 14, strong ? 9 : 8, strong);
      if (strong) {   // ลูกศรชี้ตัวที่ตาม
        ctx.fillStyle = '#ff7fae'; ctx.beginPath(); var ax = g.x + 8, ay = g.y - 27 - Math.sin(time * 5) * 1.5;
        ctx.moveTo(ax - 4, ay - 5); ctx.lineTo(ax + 4, ay - 5); ctx.lineTo(ax, ay); ctx.closePath(); ctx.fill();
      }
    });
  }

  /* ---------- แผนที่ทั้งด่านด้านล่าง ---------- */
  function drawMini(players, fu, tg) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var mx = 14, mw = cssW - 28, mh = mapH, my = cssH - mh - 10;
    var ww = lv.W * TS, sx = mw / ww;
    ctx.fillStyle = 'rgba(255,255,255,.9)'; Render.rr(ctx, mx - 8, my - 8, mw + 16, mh + 16, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(40,80,58,.25)'; ctx.lineWidth = 1; ctx.stroke();
    var laneY = my + mh * 0.62, laneH = Math.max(7, mh * 0.16);
    // เส้นทาง (หลุมเป็นช่องว่าง)
    for (var px = 0; px < mw; px += 2) {
      var tx = Math.floor((px / sx) / TS), g = lv.tiles[GY * lv.rowW + tx];
      if (tx > DOOR_X + 1 && g !== T.GROUND) continue;
      ctx.fillStyle = tx <= DOOR_X ? '#d9c3a0' : '#8fc49f'; ctx.fillRect(mx + px, laneY, 2.2, laneH);
    }
    ctx.fillStyle = 'rgba(0,0,0,.06)'; ctx.fillRect(mx, laneY + laneH - 2, mw, 2);
    // กล่องคำถาม
    lv.qblocks.forEach(function (q) { ctx.fillStyle = '#ffcf4a'; ctx.fillRect(mx + q.tx * TS * sx - 1.5, laneY - 6, 3, 4); });
    // ธงเช็คพอยต์
    lv.checkpoints.forEach(function (c) { ctx.fillStyle = '#8fa99a'; ctx.fillRect(mx + c.tx * TS * sx, laneY - 9, 1.2, 9); });
    ctx.font = '700 12px ' + Render.FONT; ctx.textAlign = 'center';
    ctx.fillText('🏰', mx + lv.castleX * sx, laneY + 2); ctx.fillText('🏫', mx + 10, laneY + 2);
    // กรอบมุมมองกล้อง
    ctx.strokeStyle = '#1f7a4c'; ctx.lineWidth = 1.6; Render.rr(ctx, mx + camX * sx, laneY - 14, Math.max(8, viewW * sx), laneH + 22, 3); ctx.stroke();
    // ผู้เล่น
    dots = [];
    tg.ids.forEach(function (u) {
      var g = pos[u], p = players[u], lane = Level.hashStr(u) % 3;
      var dx = mx + Math.max(0, Math.min(ww, g.x)) * sx, dy = laneY - 11 - lane * 5 + (g.a === 4 ? 0 : 0);
      var isF = u === fu, r = isF ? 6 : 4;
      ctx.fillStyle = p.color || '#999'; ctx.beginPath(); ctx.arc(dx, dy, r, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = isF ? '#ff7fae' : '#ffffff'; ctx.lineWidth = isF ? 2.2 : 1.4; ctx.stroke();
      dots.push({ uid: u, x: dx, y: dy, r: r + 4 });
    });
    if (tg.leader && pos[tg.leader]) {
      var lx = mx + pos[tg.leader].x * sx;
      ctx.font = '700 11px ' + Render.FONT; ctx.fillStyle = '#2c3f35'; ctx.textAlign = 'center';
      ctx.fillText('👑', lx, laneY - 31);
    }
  }

  function onClick(e) {
    var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, best = null, bd = 14 * 14;
    dots.forEach(function (d) { var dd = (d.x - x) * (d.x - x) + (d.y - y) * (d.y - y); if (dd < bd) { bd = dd; best = d.uid; } });
    if (!best) {   // คลิกที่ตัวละครในฉาก
      var w3 = use3d ? World3D.unproject(x, y) : null, wx = w3 ? w3.x : x / scale + camX, wy = w3 ? w3.y : y / scale;
      Object.keys(pos).forEach(function (u) { var g = pos[u]; var dd = (g.x + 8 - wx) * (g.x + 8 - wx) + (g.y + 4 - wy) * (g.y + 4 - wy); if (dd < 26 * 26 && dd < bd) { bd = dd; best = u; } });
    }
    if (best) { follow = best; if (Spectate.onPick) Spectate.onPick(best); }
  }

  var Spectate = {
    start: start, stop: stop, pos: setPos, view: setView, remove: removePos, setFollow: setFollow, resize: resize,
    getLv: function () { return lv; }, getPos: function (u) { return pos[u]; }, getInfo: function () { return info; }, getFollow: function () { return follow; }, onPick: null
  };
  window.Spectate = Spectate;
})();
