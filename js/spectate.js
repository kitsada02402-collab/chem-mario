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

  function start(o) {
    stop();
    cv = o.canvas; ctx = cv.getContext('2d'); getMeta = o.getMeta; meta = getMeta(); getPlayers = o.getPlayers; nowFn = o.now || Date.now;
    Render.init();
    lv = Level.build(meta.seed, meta.nq);
    enemyBase = lv.enemies.map(function (e, i) { return { minx: e.minx, range: Math.max(8, e.maxx - e.minx), spd: e.spd, off: (i * 37) % 200 }; });
    pos = {}; camX = 0; time = 0; doorAnim = 0; running = true;
    cv.addEventListener('click', onClick);
    resize();
    window.addEventListener('resize', resize);
    lastT = performance.now(); raf = requestAnimationFrame(loop);
  }
  function stop() {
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
    scale = (cssH - reserve) / VH; viewW = cssW / scale;
  }
  function setPos(uid, str) {
    if (!str) return;
    var p = String(str).split(','), g = pos[uid] || (pos[uid] = { x: 0, y: 0, init: false });
    g.tx = +p[0]; g.ty = +p[1]; g.f = +p[2] || 1; g.a = +p[3] || 0;
    if (!g.init) { g.x = g.tx; g.y = g.ty; g.init = true; }
  }
  function removePos(uid) { delete pos[uid]; }
  function setFollow(v) { follow = v || 'leader'; }

  function loop(t) {
    if (!running) return;
    var dt = Math.max(0, Math.min(0.1, (t - lastT) / 1000)); lastT = t; time += dt;
    frame(dt);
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
    var lobby = !started;
    // ประตู
    if (started) doorAnim = Math.min(1, doorAnim + dt / 0.8); else doorAnim = Math.max(0, doorAnim - dt);
    // ตัวละครเคลื่อนนุ่มนวล
    Object.keys(pos).forEach(function (u) { var g = pos[u]; var k = Math.min(1, dt * 8); g.x += (g.tx - g.x) * k; g.y += (g.ty - g.y) * k; });
    var tg = pickTargets(players);
    var fu = follow === 'leader' ? tg.leader : follow === 'last' ? tg.last : (pos[follow] ? follow : tg.leader);
    info = { uid: fu, leader: tg.leader, last: tg.last, count: tg.ids.length, lobby: lobby };
    var worldW = lv.W * TS, target;
    if (lobby && !tg.ids.some(function (u) { return pos[u].x > DOOR_X * TS + 20; })) target = 0;
    else if (fu) target = pos[fu].x + 8 - viewW * 0.42;
    else target = camX;
    target = Math.max(0, Math.min(Math.max(0, worldW - viewW), target));
    camX += (target - camX) * Math.min(1, dt * 4.5);

    // ศัตรูเดินวนเป็นภาพประกอบ
    for (var i = 0; i < lv.enemies.length; i++) {
      var e = lv.enemies[i], b = enemyBase[i], ph = (time * b.spd + b.off) % (2 * b.range);
      e.x = b.minx + (ph < b.range ? ph : 2 * b.range - ph); e.dead = 0;
    }
    // เหรียญที่อยู่หลังตัวที่ตามอยู่ถือว่าเก็บไปแล้ว
    var refX = fu ? pos[fu].x : 0;
    for (i = 0; i < lv.coins.length; i++) lv.coins[i].got = lv.coins[i].x < refX - 14;

    // ---- วาด ----
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#efeaff'; ctx.fillRect(0, cssH - reserve, cssW, reserve);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    Render.background(ctx, camX, viewW, time);
    ctx.save();
    ctx.translate(-Math.round(camX * 2) / 2, 0);
    var msg = meta.status === 'ended' ? 'จบเกมแล้ว' : lobby ? (meta.startAt ? 'เตรียมตัว…' : 'รอครูกดเริ่มเกม…') : 'ไปกันเลย!';
    Render.room(ctx, camX, msg, time);
    Render.tiles(ctx, lv, camX, viewW, time, null);
    Render.door(ctx, doorAnim);
    var cpIdx = fu && players[fu] && players[fu].cp !== undefined ? players[fu].cp : -1;
    Render.flags(ctx, lv, camX, viewW, time, cpIdx, false);
    Render.coins(ctx, lv, camX, viewW, time);
    Render.enemies(ctx, lv, camX, viewW, time);
    drawPlayers(players, fu, tg);
    ctx.restore();
    drawMini(players, fu, tg);
  }

  function animName(a) { return a === 2 ? 'jump' : a === 3 ? 'ask' : a === 1 ? (Math.floor(time / 0.11) % 2 ? 'walk1' : 'walk2') : 'idle'; }

  function drawPlayers(players, fu, tg) {
    var vis = tg.ids.filter(function (u) { var g = pos[u]; return g.a !== 4 && g.x > camX - 40 && g.x < camX + viewW + 40; });
    var many = vis.length > 14;
    vis.sort(function (a, b) { return (a === fu ? 1 : 0) - (b === fu ? 1 : 0) || pos[a].y - pos[b].y; });
    vis.forEach(function (u) {
      var g = pos[u], p = players[u];
      Render.playerSprite(ctx, lv, p.color, p.hat, g.x, g.y, 16, 22, g.f, animName(g.a), 1);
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
    ctx.strokeStyle = 'rgba(160,150,220,.5)'; ctx.lineWidth = 1; ctx.stroke();
    var laneY = my + mh * 0.62, laneH = Math.max(7, mh * 0.16);
    // เส้นทาง (หลุมเป็นช่องว่าง)
    for (var px = 0; px < mw; px += 2) {
      var tx = Math.floor((px / sx) / TS), g = lv.tiles[GY * lv.rowW + tx];
      if (tx > DOOR_X + 1 && g !== T.GROUND) continue;
      ctx.fillStyle = tx <= DOOR_X ? '#ffe7c9' : '#bfeccb'; ctx.fillRect(mx + px, laneY, 2.2, laneH);
    }
    ctx.fillStyle = 'rgba(0,0,0,.06)'; ctx.fillRect(mx, laneY + laneH - 2, mw, 2);
    // กล่องคำถาม
    lv.qblocks.forEach(function (q) { ctx.fillStyle = '#ffcf4a'; ctx.fillRect(mx + q.tx * TS * sx - 1.5, laneY - 6, 3, 4); });
    // ธงเช็คพอยต์
    lv.checkpoints.forEach(function (c) { ctx.fillStyle = '#c3b6f5'; ctx.fillRect(mx + c.tx * TS * sx, laneY - 9, 1.2, 9); });
    ctx.font = '700 12px ' + Render.FONT; ctx.textAlign = 'center';
    ctx.fillText('🏰', mx + lv.castleX * sx, laneY + 2); ctx.fillText('🏫', mx + 10, laneY + 2);
    // กรอบมุมมองกล้อง
    ctx.strokeStyle = '#8a7ce0'; ctx.lineWidth = 1.6; Render.rr(ctx, mx + camX * sx, laneY - 14, Math.max(8, viewW * sx), laneH + 22, 3); ctx.stroke();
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
      ctx.font = '700 11px ' + Render.FONT; ctx.fillStyle = '#6b5fc0'; ctx.textAlign = 'center';
      ctx.fillText('👑', lx, laneY - 31);
    }
  }

  function onClick(e) {
    var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, best = null, bd = 14 * 14;
    dots.forEach(function (d) { var dd = (d.x - x) * (d.x - x) + (d.y - y) * (d.y - y); if (dd < bd) { bd = dd; best = d.uid; } });
    if (!best) {   // คลิกที่ตัวละครในฉาก
      var wx = x / scale + camX, wy = y / scale;
      Object.keys(pos).forEach(function (u) { var g = pos[u]; var dd = (g.x + 8 - wx) * (g.x + 8 - wx) + (g.y + 10 - wy) * (g.y + 10 - wy); if (dd < 22 * 22 && dd < bd) { bd = dd; best = u; } });
    }
    if (best) { follow = best; if (Spectate.onPick) Spectate.onPick(best); }
  }

  var Spectate = {
    start: start, stop: stop, pos: setPos, remove: removePos, setFollow: setFollow, resize: resize,
    getInfo: function () { return info; }, getFollow: function () { return follow; }, onPick: null
  };
  window.Spectate = Spectate;
})();
