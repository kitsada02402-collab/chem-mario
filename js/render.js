/* ============================================================
 * ตัววาดฉากร่วม (ใช้ทั้งในเกมของนักเรียนและจอดูสดของครู)  window.Render
 * โทนพาสเทล เน้นความนูนแบบ 3 มิติ: ไล่เฉด เงา ไฮไลต์
 * ============================================================ */
(function () {
  'use strict';
  var L = window.Level, TS = L.TS, H = L.H, VH = H * TS, GY = L.GY, T = L.T, DOOR_X = L.DOOR_X;
  var FONT = "Prompt,Sarabun,'Noto Sans Thai',Loma,Tahoma,sans-serif";
  var K = Sprites.K;
  var spr = null, dec = null, floorTile = null;

  function init() {
    if (spr) return;
    spr = Sprites.tiles(); dec = Sprites.deco();
    floorTile = document.createElement('canvas'); floorTile.width = floorTile.height = TS * K; floorTile.lw = floorTile.lh = TS;
    var x = floorTile.getContext('2d'); x.scale(K, K);
    var g = x.createLinearGradient(0, 0, 0, TS); g.addColorStop(0, '#fbe3c8'); g.addColorStop(1, '#efc9a2');
    x.fillStyle = g; x.fillRect(0, 0, TS, TS);
    x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(0, 0, TS, 1.5);
    x.fillStyle = 'rgba(170,110,70,.28)'; x.fillRect(0, 11.5, TS, 1); x.fillRect(11.5, 0, 1, 11.5); x.fillRect(5.5, 12.5, 1, 11.5); x.fillRect(17.5, 12.5, 1, 11.5);
    x.fillStyle = 'rgba(170,110,70,.1)'; x.fillRect(0, TS - 4, TS, 4);
  }
  function txt(ctx, s, x, y, size, color, align, stroke) {
    ctx.font = '700 ' + size + 'px ' + FONT;
    ctx.textAlign = align || 'center';
    if (stroke) { ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = stroke; ctx.strokeText(s, x, y); }
    ctx.fillStyle = color; ctx.fillText(s, x, y);
  }
  function rr(ctx, X, Y, W, Hh, r) {
    ctx.beginPath(); ctx.moveTo(X + r, Y); ctx.arcTo(X + W, Y, X + W, Y + Hh, r); ctx.arcTo(X + W, Y + Hh, X, Y + Hh, r);
    ctx.arcTo(X, Y + Hh, X, Y, r); ctx.arcTo(X, Y, X + W, Y, r); ctx.closePath();
  }
  function vgrad(ctx, y0, y1, stops) { var g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); return g; }
  function ihash(n) { n = Math.imul(n ^ (n >>> 16), 2246822507); n = Math.imul(n ^ (n >>> 13), 3266489909); return (n ^ (n >>> 16)) >>> 0; }

  /* ---------- ท้องฟ้าและพื้นหลังเลื่อนช้า ---------- */
  function background(ctx, camX, viewW, time) {
    init();
    ctx.fillStyle = vgrad(ctx, 0, VH, [[0, '#a9defd'], [0.5, '#d9eeff'], [0.8, '#fde7f3'], [1, '#fff3de']]);
    ctx.fillRect(0, 0, viewW, VH);
    // ดวงอาทิตย์อ่อน ๆ
    var sx = viewW * 0.84, sy = 58;
    var rg = ctx.createRadialGradient(sx, sy, 4, sx, sy, 80);
    rg.addColorStop(0, 'rgba(255,250,210,.95)'); rg.addColorStop(0.35, 'rgba(255,244,200,.55)'); rg.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = rg; ctx.fillRect(sx - 90, sy - 90, 180, 180);
    ctx.fillStyle = '#fffbe0'; ctx.beginPath(); ctx.arc(sx, sy, 17, 0, 6.2832); ctx.fill();
    // โมเลกุลลอย
    ctx.globalAlpha = 0.32;
    for (var i = 0; i < 6; i++) {
      var mx = (((i * 430 + 90 - camX * 0.1) % 2580) + 2580) % 2580 - 150, my = 24 + (i * 53) % 96 + Math.sin(time * 0.6 + i) * 4;
      var m = dec.mol[i % 3]; ctx.drawImage(m, mx, my, m.lw, m.lh);
    }
    ctx.globalAlpha = 1;
    // เมฆ
    for (i = 0; i < 8; i++) {
      var cx = (((i * 340 + (i * 97) % 120 - camX * 0.2) % 2720) + 2720) % 2720 - 150, cy = 22 + (i * 41) % 74;
      var c = dec.cloud[i % 3]; ctx.drawImage(c, cx + Math.sin(time * 0.15 + i) * 6, cy, c.lw, c.lh);
    }
    // เนิน 3 ชั้น
    function hills(f, base, amp, c0, c1, ph) {
      ctx.beginPath(); ctx.moveTo(0, VH);
      for (var px = 0; px <= viewW + 8; px += 8) {
        var wx = px + camX * f;
        ctx.lineTo(px, base + Math.sin(wx / 110 + ph) * amp + Math.sin(wx / 37 + ph * 2) * (amp / 4));
      }
      ctx.lineTo(viewW + 8, VH); ctx.closePath();
      ctx.fillStyle = vgrad(ctx, base - amp, VH, [[0, c0], [1, c1]]); ctx.fill();
    }
    hills(0.16, 208, 30, '#dcd6ff', '#efeaff', 0);
    hills(0.32, 238, 22, '#bfeccb', '#dcf8df', 2);
    hills(0.52, 268, 13, '#9fe0aa', '#c4f3c4', 4);
  }

  /* ---------- ห้องเรียนเริ่มต้น ---------- */
  function room(ctx, camX, msg, time) {
    init();
    var rw = DOOR_X * TS;
    if (camX > rw + 40) return;
    ctx.fillStyle = vgrad(ctx, TS, GY * TS, [[0, '#fff9ec'], [1, '#ffeedd']]); ctx.fillRect(TS, TS, rw - TS, GY * TS - TS);
    // ผนังล่างสีมิ้นต์
    var wy = (GY - 3) * TS;
    ctx.fillStyle = vgrad(ctx, wy, GY * TS, [[0, '#d6f2e6'], [1, '#bfe6d4']]); ctx.fillRect(TS, wy, rw - TS, 3 * TS);
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(TS, wy, rw - TS, 2.5);
    ctx.fillStyle = 'rgba(120,170,150,.35)'; ctx.fillRect(TS, wy + 2.5, rw - TS, 1.5);
    // ธงราว
    ctx.strokeStyle = '#b8b0d8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(TS, TS + 4); ctx.quadraticCurveTo(rw / 2, TS + 20, rw, TS + 4); ctx.stroke();
    var cols = ['#ff9fbd', '#ffd57e', '#9fe3b6', '#9fd4ff', '#c2aeff'];
    for (var i = 0; i < 13; i++) {
      var u = (i + 0.5) / 13, bx = TS + u * (rw - TS), by = TS + 4 + 16 * 4 * u * (1 - u) * 0.75 + Math.sin(time * 1.6 + i) * 0.6;
      ctx.fillStyle = cols[i % 5]; ctx.beginPath(); ctx.moveTo(bx - 6, by); ctx.lineTo(bx + 6, by); ctx.lineTo(bx, by + 12); ctx.closePath(); ctx.fill();
    }
    // กระดานดำ
    rr(ctx, 2 * TS - 6, 2 * TS + 4, 7 * TS + 12, 4 * TS + 14, 7); ctx.fillStyle = vgrad(ctx, 2 * TS, 6.7 * TS, [[0, '#e9c8a0'], [1, '#cfa070']]); ctx.fill();
    rr(ctx, 2 * TS, 2 * TS + 9, 7 * TS, 4 * TS, 4); ctx.fillStyle = vgrad(ctx, 2 * TS + 9, 6 * TS + 9, [[0, '#5aa093'], [1, '#3f8077']]); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(2 * TS + 8, 2 * TS + 14, 7 * TS * 0.6, 3);
    rr(ctx, 2 * TS + 6, 6 * TS + 10, 7 * TS - 12, 5, 2.5); ctx.fillStyle = '#e9d7be'; ctx.fill();
    txt(ctx, 'ห้องเรียนเคมี', 5.5 * TS, 3.75 * TS, 15, '#ffffff', 'center');
    txt(ctx, msg || '', 5.5 * TS, 4.95 * TS, 12, '#fff1a0', 'center');
    txt(ctx, 'H₂O   CO₂   NaCl', 5.5 * TS, 5.7 * TS, 9, '#cdeee2', 'center');
    // หน้าต่าง
    for (var w = 0; w < 2; w++) {
      var wx = (10 + w * 2.3) * TS;
      rr(ctx, wx - 4, 3 * TS - 4, 2 * TS + 8, 3 * TS + 8, 6); ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.strokeStyle = '#e7dfd0'; ctx.lineWidth = 1; ctx.stroke();
      rr(ctx, wx, 3 * TS, 2 * TS, 3 * TS, 3); ctx.fillStyle = vgrad(ctx, 3 * TS, 6 * TS, [[0, '#a9dcff'], [1, '#e1f3ff']]); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.ellipse(wx + 14, 3.8 * TS, 11, 4.5, 0, 0, 6.2832); ctx.fill(); ctx.beginPath(); ctx.ellipse(wx + 24, 3.55 * TS, 8, 3.5, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(wx + TS - 1.5, 3 * TS, 3, 3 * TS); ctx.fillRect(wx, 4.5 * TS - 1.5, 2 * TS, 3);
    }
    // กระถางต้นไม้
    var px = 1.25 * TS, py = GY * TS;
    ctx.fillStyle = 'rgba(0,0,0,.08)'; ctx.beginPath(); ctx.ellipse(px + 9, py - 1, 12, 3, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#7ed49a'; for (var l = -1; l <= 1; l++) { ctx.beginPath(); ctx.ellipse(px + 9 + l * 7, py - 24 - (l === 0 ? 6 : 0), 4.5, 11, l * 0.5, 0, 6.2832); ctx.fill(); }
    ctx.fillStyle = '#a8ecbc'; ctx.beginPath(); ctx.ellipse(px + 7, py - 32, 2, 6, -0.2, 0, 6.2832); ctx.fill();
    rr(ctx, px, py - 17, 18, 16, 4); ctx.fillStyle = vgrad(ctx, py - 17, py, [[0, '#ffc7a6'], [1, '#f2a07d']]); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(px + 2, py - 16, 14, 2);
  }

  function door(ctx, anim) {
    init();
    var x = DOOR_X * TS, y0 = (GY - 3) * TS, hh = 3 * TS;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y0, TS, hh); ctx.clip();
    var oy = -hh * anim;
    ctx.fillStyle = vgrad(ctx, y0 + oy, y0 + oy + hh, [[0, '#f0c99a'], [1, '#d9a56f']]); ctx.fillRect(x, y0 + oy, TS, hh);
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(x, y0 + oy, 2, hh);
    ctx.fillStyle = 'rgba(120,70,30,.28)'; ctx.fillRect(x + TS - 3, y0 + oy, 3, hh); ctx.fillRect(x, y0 + oy + hh - 2, TS, 2);
    rr(ctx, x + 4, y0 + oy + 6, TS - 8, 22, 3); ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fill(); ctx.strokeStyle = 'rgba(140,90,40,.35)'; ctx.lineWidth = 1; ctx.stroke();
    rr(ctx, x + 4, y0 + oy + 34, TS - 8, 32, 3); ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(x + 6.5, y0 + oy + 46, 2.4, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(x + 5.8, y0 + oy + 45.2, 0.8, 0, 6.2832); ctx.fill();
    ctx.restore();
  }

  /* ---------- กระเบื้อง ---------- */
  function tiles(ctx, lv, camX, viewW, time, bumpT) {
    init();
    var tx0 = Math.max(0, Math.floor(camX / TS) - 1), tx1 = Math.min(lv.W - 1, Math.ceil((camX + viewW) / TS) + 1);
    var frameQ = Math.floor(time * 2.2) % 2, rw = lv.rowW, tl = lv.tiles;
    // ของตกแต่งบนพื้นหญ้า (วาดก่อน เพื่อให้ท่อและบล็อกบังได้)
    for (var tx = Math.max(tx0, DOOR_X + 3); tx <= tx1; tx++) {
      if (tl[GY * rw + tx] !== T.GROUND || tl[(GY - 1) * rw + tx] !== T.EMPTY) continue;
      var hsh = ihash(tx * 7919 + lv.seed), m = hsh % 31;
      var okSide = tl[(GY - 1) * rw + tx - 1] === T.EMPTY && tl[(GY - 1) * rw + tx + 1] === T.EMPTY && tl[GY * rw + tx + 1] === T.GROUND && tl[GY * rw + tx - 1] === T.GROUND;
      if (!okSide) continue;
      if (m === 0 || m === 1) ctx.drawImage(dec.bush, tx * TS - 7, GY * TS - 19, dec.bush.lw, dec.bush.lh);
      else if (m === 5 || m === 6 || m === 7) { var f = dec.flower[hsh % 3]; ctx.drawImage(f, tx * TS + 4, GY * TS - 17, f.lw, f.lh); }
      else if (m === 12) ctx.drawImage(dec.mush, tx * TS + 5, GY * TS - 11, dec.mush.lw, dec.mush.lh);
    }
    for (var ty = 0; ty < H; ty++) {
      for (tx = tx0; tx <= tx1; tx++) {
        var t = tl[ty * rw + tx];
        if (!t || t === T.DOOR) continue;
        var key = ty * rw + tx, x = tx * TS, y = ty * TS, img = null;
        if (bumpT && bumpT[key]) y -= Math.sin(Math.min(1, bumpT[key] / 0.16) * Math.PI) * 6;
        var v = (tx * 7 + ty * 3) % 3;
        if (t === T.GROUND) img = tx <= DOOR_X ? floorTile : (ty === GY ? spr.grass[v] : spr.dirt[v]);
        else if (t === T.BRICK) img = spr.brick;
        else if (t === T.QBLOCK) img = spr.q[frameQ];
        else if (t === T.USED) img = spr.used;
        else if (t === T.STONE) img = spr.stone;
        else if (t === T.WALL) img = spr.wall;
        else if (t === T.PIPE) {
          var top = tl[(ty - 1) * rw + tx] !== T.PIPE, left = tl[ty * rw + tx - 1] !== T.PIPE;
          img = spr.pipe[(top ? 't' : 'b') + (left ? 'l' : 'r')];
        }
        if (img) ctx.drawImage(img, x, y, TS, TS);
      }
    }
  }

  /* ---------- ธง เส้นชัย ปราสาท ---------- */
  function flags(ctx, lv, camX, viewW, time, cpReached, finished) {
    var i;
    for (i = 0; i < lv.checkpoints.length; i++) {
      var cp = lv.checkpoints[i], x = cp.tx * TS + 4;
      if (x < camX - 30 || x > camX + viewW + 30) continue;
      var on = cpReached >= i, gy = GY * TS;
      ctx.fillStyle = '#d7dcef'; rr(ctx, x, gy - 40, 3, 40, 1.5); ctx.fill();
      ctx.fillStyle = on ? '#8fe3ad' : '#d4d9ea';
      ctx.beginPath(); ctx.moveTo(x + 3, gy - 40); ctx.quadraticCurveTo(x + 12, gy - 38 + Math.sin(time * 5) * (on ? 2 : 0), x + 21, gy - 33 + Math.sin(time * 5) * (on ? 1.5 : 0)); ctx.lineTo(x + 3, gy - 26); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = on ? '#58b97c' : '#b6bdd6'; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x + 1.5, gy - 41, 3, 0, 6.2832); ctx.fill(); ctx.stroke();
    }
    var fx = lv.finishX;
    if (fx > camX - 120 && fx < camX + viewW + 200) {
      var gy2 = GY * TS;
      ctx.fillStyle = vgrad(ctx, gy2 - 7 * TS, gy2, [[0, '#ffffff'], [1, '#dde2f2']]); rr(ctx, fx, gy2 - 7 * TS, 4, 7 * TS, 2); ctx.fill();
      ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.arc(fx + 2, gy2 - 7 * TS, 5.5, 0, 6.2832); ctx.fill(); ctx.strokeStyle = '#e2b53a'; ctx.lineWidth = 1; ctx.stroke();
      var fy = finished ? gy2 - 40 : gy2 - 7 * TS + 8;
      ctx.fillStyle = vgrad(ctx, fy, fy + 24, [[0, '#ffb0cb'], [1, '#ff82ac']]);
      ctx.beginPath(); ctx.moveTo(fx + 4, fy); ctx.quadraticCurveTo(fx + 20, fy + 4 + Math.sin(time * 4) * 2, fx + 36, fy + 12); ctx.quadraticCurveTo(fx + 20, fy + 20 + Math.sin(time * 4 + 1) * 2, fx + 4, fy + 24); ctx.closePath(); ctx.fill();
      // ปราสาท
      var cx = lv.castleX, cy = gy2 - 4 * TS;
      ctx.fillStyle = 'rgba(0,0,0,.07)'; ctx.beginPath(); ctx.ellipse(cx + 2 * TS, gy2, 3 * TS, 4, 0, 0, 6.2832); ctx.fill();
      rr(ctx, cx, cy, 4 * TS, 4 * TS, 4); ctx.fillStyle = vgrad(ctx, cy, gy2, [[0, '#ffe2ef'], [1, '#f6c4dc']]); ctx.fill(); ctx.strokeStyle = '#e09ac0'; ctx.lineWidth = 1; ctx.stroke();
      for (var k = 0; k < 4; k++) { rr(ctx, cx + k * TS + 3, cy - 11, 17, 13, 3); ctx.fillStyle = vgrad(ctx, cy - 11, cy, [[0, '#fff0f7'], [1, '#f6c4dc']]); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = '#c9b5ff'; ctx.beginPath(); ctx.moveTo(cx + 2 * TS - 14, cy - 11); ctx.lineTo(cx + 2 * TS, cy - 38); ctx.lineTo(cx + 2 * TS + 14, cy - 11); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#a58be8'; ctx.stroke();
      ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(cx + 2 * TS, cy - 40, 3, 0, 6.2832); ctx.fill();
      ctx.fillStyle = vgrad(ctx, cy + 2.2 * TS, gy2, [[0, '#8e7cc8'], [1, '#6f5fb0']]); ctx.fillRect(cx + 1.5 * TS, cy + 2.2 * TS, TS, 1.8 * TS); ctx.beginPath(); ctx.arc(cx + 2 * TS, cy + 2.2 * TS, TS / 2, Math.PI, 0); ctx.fill();
      txt(ctx, 'จบด่าน', cx + 2 * TS, cy + 1.25 * TS, 12, '#ffffff', 'center', 'rgba(190,110,160,.9)');
    }
  }

  function coins(ctx, lv, camX, viewW, time, gotAll) {
    for (var i = 0; i < lv.coins.length; i++) {
      var c = lv.coins[i];
      if ((c.got && !gotAll) || c.x < camX - 16 || c.x > camX + viewW + 16) continue;
      var im = spr.coin[(Math.floor(time * 7 + i) % 4 + 4) % 4];
      ctx.drawImage(im, c.x - 8, c.y - 8 + Math.sin(time * 3 + i) * 1.6, 16, 16);
    }
  }
  function enemies(ctx, lv, camX, viewW, time) {
    for (var i = 0; i < lv.enemies.length; i++) {
      var e = lv.enemies[i];
      if (e.x < camX - 30 || e.x > camX + viewW + 30) continue;
      var s = Sprites.enemy(e.kind);
      if (e.dead) { if (e.dead < 0.6) ctx.drawImage(s.flat, e.x - 2, e.y, 24, 20); continue; }
      var bob = Math.sin(time * 8 + i) * 0.6;
      ctx.fillStyle = 'rgba(80,60,130,.12)'; ctx.beginPath(); ctx.ellipse(e.x + 10, e.y + 20, 10, 2.4, 0, 0, 6.2832); ctx.fill();
      ctx.drawImage(Math.floor(time * 4 + i) % 2 ? s.w1 : s.w2, e.x - 2, e.y + bob, 24, 20);
    }
  }

  /* ---------- ตัวละคร ---------- */
  function groundBelow(lv, cx, y) {
    var tx = Math.floor(cx / TS), ty = Math.max(0, Math.floor(y / TS));
    if (tx < 0 || tx >= lv.W) return -1;
    for (; ty < H; ty++) {
      var t = lv.tiles[ty * lv.rowW + tx];
      if (t === T.GROUND || t === T.BRICK || t === T.QBLOCK || t === T.USED || t === T.PIPE || t === T.STONE) return ty * TS;
    }
    return -1;
  }
  function playerSprite(ctx, lv, av, x, y, w, h, face, anim, alpha) {
    var fr = Sprites.player(av), set = fr[anim] || fr.idle, img = set[face < 0 ? 1 : 0];
    if (lv) {
      var gy = groundBelow(lv, x + w / 2, y + h - 2);
      if (gy >= 0) {
        var hgt = Math.max(0, gy - (y + h)), sc = Math.max(0.35, 1 - hgt / 120);
        ctx.globalAlpha = (alpha === undefined ? 1 : alpha) * 0.16 * sc;
        ctx.fillStyle = '#4b3f8f'; ctx.beginPath(); ctx.ellipse(x + w / 2, gy + 0.5, 9 * sc, 2.6 * sc, 0, 0, 6.2832); ctx.fill();
      }
    }
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.drawImage(img, Math.round(x + w / 2 - 12), Math.round(y + h - 36), 24, 36);
    ctx.globalAlpha = 1;
  }
  function bubble(ctx, x, y) {
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#c9b5ff'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(x, y, 8, 0, 6.2832); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(x - 6, y + 10, 2.6, 0, 6.2832); ctx.fill(); ctx.stroke();
    txt(ctx, '?', x, y + 4, 12, '#ff6f9f', 'center');
  }
  function label(ctx, name, x, y, size, strong) {
    txt(ctx, name, x, y, size || 8, strong ? '#fff7b0' : '#ffffff', 'center', 'rgba(80,70,150,.85)');
  }
  function particles(ctx, parts) {
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.k === 't') { ctx.globalAlpha = Math.min(1, p.life * 1.6); txt(ctx, p.text, p.x, p.y, 11, p.color, 'center', 'rgba(70,60,130,.7)'); ctx.globalAlpha = 1; }
      else if (p.k === 'r') fx(ctx, p, p.x, p.y, 1);
      else { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, 6.2832); ctx.fill(); }
    }
  }

  /* ---------- ป้ายและเอฟเฟกต์บนชั้นตัวหนังสือของฉาก 3 มิติ (พิกัดเป็นพิกเซลจอ) ---------- */
  var bank = {}, bankN = 0;
  function stamp(key, k, w, h, fn) {
    var o = bank[key]; if (o) return o; if (bankN > 160) { bank = {}; bankN = 0; }
    var c = document.createElement('canvas'), x; c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); x = c.getContext('2d'); x.scale(k, k); fn(x); bankN++; return (bank[key] = { c: c, w: c.width / k, h: c.height / k });
  }
  function tag(ctx, name, x, y, size, strong) {
    if (!name) return; var k = ctx.getTransform ? ctx.getTransform().a : 1, id = name + '|' + size + '|' + (strong ? 1 : 0) + '|' + k, o = bank[id];
    if (!o) { ctx.font = '600 ' + size + 'px ' + FONT; var tw = ctx.measureText(name).width + size * 1.1; o = stamp(id, k, tw + 2, size * 1.5 + 2, function (g) { tagRaw(g, name, tw / 2 + 1, size * 1.5 + 1, size, strong); }); }
    ctx.drawImage(o.c, x - o.w / 2, y - size * 1.5 - 1, o.w, o.h);
  }
  function think(ctx, x, y) {
    var k = ctx.getTransform ? ctx.getTransform().a : 1, o = stamp('?|' + k, k, 44, 46, function (g) { thinkRaw(g, 22, 20); }); ctx.drawImage(o.c, x - 22, y - 20, o.w, o.h);
  }
  function tagRaw(ctx, name, x, y, size, strong) {
    ctx.font = '600 ' + size + 'px ' + FONT; ctx.textAlign = 'center'; var w = ctx.measureText(name).width + size * 1.1, h = size * 1.5;
    ctx.fillStyle = strong ? 'rgba(12,28,20,.78)' : 'rgba(12,28,20,.50)'; rr(ctx, x - w / 2, y - h, w, h, h / 2); ctx.fill();
    ctx.fillStyle = strong ? '#ffe08a' : '#ffffff'; ctx.fillText(name, x, y - h * 0.29);
  }
  function thinkRaw(ctx, x, y) {
    ctx.fillStyle = 'rgba(255,255,255,.96)'; ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
    ctx.beginPath(); ctx.arc(x, y, 12, 0, 6.2832); ctx.fill(); ctx.shadowColor = 'transparent'; ctx.beginPath(); ctx.arc(x - 9, y + 13, 3.4, 0, 6.2832); ctx.fill();
    ctx.font = '800 16px ' + FONT; ctx.textAlign = 'center'; ctx.fillStyle = '#c2571a'; ctx.fillText('?', x, y + 6);
  }
  function fx(ctx, p, x, y, s) {
    if (p.k === 't') { ctx.globalAlpha = Math.min(1, p.life * 1.6); ctx.font = '700 ' + Math.round(9 * s + 5) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,24,16,.75)'; ctx.strokeText(p.text, x, y); ctx.fillStyle = p.color; ctx.fillText(p.text, x, y); ctx.globalAlpha = 1; return; }
    if (p.k === 'r') { var u = 1 - p.life / 0.32; ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * (1 - u)).toFixed(2) + ')'; ctx.lineWidth = 3.5 * (1 - u) + 1; ctx.beginPath(); ctx.ellipse(x, y, (6 + 16 * u) * s, (2 + 5 * u) * s, 0, 0, 6.2832); ctx.stroke(); return; }
    var a = p.life * 9 + p.x; ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(1, Math.abs(Math.cos(a * 1.3)) * 0.8 + 0.2); ctx.fillStyle = p.color; ctx.fillRect(-3 * s, -2 * s, 6 * s, 4 * s); ctx.restore();
  }

  window.Render = {
    tag: tag, think: think, fx: fx,
    background: background, room: room, door: door, tiles: tiles, flags: flags, coins: coins, enemies: enemies,
    playerSprite: playerSprite, bubble: bubble, label: label, particles: particles, txt: txt, rr: rr, init: init, FONT: FONT
  };
})();
