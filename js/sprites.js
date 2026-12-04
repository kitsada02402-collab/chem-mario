/* ============================================================
 * ภาพทั้งหมดวาดด้วยโค้ด (ไม่ใช้ไฟล์รูป) สไตล์ 3 มิติโทนพาสเทล
 * วาดที่ความละเอียด K เท่า แล้วย่อลงตอนแสดง จึงคมและมีไล่เฉดสี
 *   Sprites.player(color, hat) -> {idle:[R,L], walk1:[R,L], walk2:[R,L], jump:[R,L], ask:[R,L]}  (24×36)
 *   Sprites.tiles()            -> ช่องตารางและเหรียญ (24×24 / 16×16)
 *   Sprites.enemy(kind)        -> {w1, w2, flat}  (24×20)
 *   Sprites.deco()             -> {cloud:[], mol:[], bush, flower:[], mush}
 *   Sprites.avatarCanvas(color, hat, size) -> canvas สำหรับหน้าเมนู
 *   Sprites.blit(ctx, img, x, y) -> วาดภาพด้วยขนาดตามหน่วยของเกม
 * ============================================================ */
(function () {
  'use strict';
  var K = 3;
  function mk(w, h) {
    var c = document.createElement('canvas'); c.width = Math.round(w * K); c.height = Math.round(h * K);
    c.lw = w; c.lh = h;
    var x = c.getContext('2d'); x.scale(K, K); x.lineJoin = 'round'; x.lineCap = 'round';
    return c;
  }
  function G(c) { return c.getContext('2d'); }
  function flip(c) {
    var o = document.createElement('canvas'); o.width = c.width; o.height = c.height; o.lw = c.lw; o.lh = c.lh;
    var x = o.getContext('2d'); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0);
    return o;
  }
  function blit(ctx, img, x, y) { ctx.drawImage(img, x, y, img.lw, img.lh); }

  /* ---------- สี ---------- */
  var COLORS = ['#ff8fa8', '#ffc66e', '#7fdca0', '#7cc8ff', '#b4a0ff', '#ffa8e6', '#6fe3d0', '#ffb18a', '#c6e86f', '#d3d9ea'];
  var HATS = 7;
  function parse(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function hx(v) { return ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2); }
  function lighten(hex, amt) {
    var c = parse(hex);
    return '#' + c.map(function (v) { return hx(amt > 0 ? v + (255 - v) * amt : v * (1 + amt)); }).join('');
  }
  function mix(a, b, t) { var p = parse(a), q = parse(b); return '#' + p.map(function (v, i) { return hx(v + (q[i] - v) * t); }).join(''); }

  /* ---------- ตัวช่วยวาด ---------- */
  function rr(x, X, Y, W, H, r) {
    x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r);
    x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath();
  }
  function vg(x, y0, y1, a, b, mid) {
    var g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); if (mid) g.addColorStop(0.5, mid); g.addColorStop(1, b); return g;
  }
  function hg(x, x0, x1, stops) {
    var g = x.createLinearGradient(x0, 0, x1, 0); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); return g;
  }
  function circ(x, cx, cy, r, fill) { x.beginPath(); x.arc(cx, cy, r, 0, 6.2832); if (fill) { x.fillStyle = fill; x.fill(); } }
  function ell(x, cx, cy, rx, ry, rot, fill) { x.beginPath(); x.ellipse(cx, cy, rx, ry, rot || 0, 0, 6.2832); if (fill) { x.fillStyle = fill; x.fill(); } }
  function rnd(seed) { var a = seed; return function () { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

  /* ============================================================
   *  ผู้เล่น: ขวดทดลองสีพาสเทล (24×36 ช่อง ส่วนหมวดอยู่สูง 10 ช่องบนสุด)
   * ============================================================ */
  var HAT_H = 10;
  function flaskPath(x) {
    x.beginPath();
    x.moveTo(9, 12); x.lineTo(9, 17.5);
    x.bezierCurveTo(9, 21, 2.8, 22.8, 2.8, 28);
    x.bezierCurveTo(2.8, 31.6, 5.4, 32.8, 8, 32.8);
    x.lineTo(16, 32.8);
    x.bezierCurveTo(18.6, 32.8, 21.2, 31.6, 21.2, 28);
    x.bezierCurveTo(21.2, 22.8, 15, 21, 15, 17.5);
    x.lineTo(15, 12); x.closePath();
  }
  function drawHat(x, hat, color) {
    var c1 = mix(color, '#ffffff', 0.15), c0 = lighten(color, -0.18);
    if (hat === 1) {            // หมวกไหมพรม
      x.beginPath(); x.moveTo(7.6, 10.4); x.bezierCurveTo(7.6, 3.6, 16.4, 3.6, 16.4, 10.4); x.closePath();
      x.fillStyle = vg(x, 4, 10.4, c1, c0); x.fill(); x.strokeStyle = lighten(color, -0.35); x.lineWidth = 0.7; x.stroke();
      rr(x, 7, 8.4, 10, 2.8, 1.4); x.fillStyle = '#ffffff'; x.fill(); x.stroke();
      circ(x, 12, 4.1, 2.1, '#ffffff'); x.stroke(); circ(x, 11.3, 3.5, 0.7, 'rgba(255,200,220,.9)');
    } else if (hat === 2) {     // เสาอากาศ
      x.strokeStyle = '#8c93c9'; x.lineWidth = 1.1; x.beginPath(); x.moveTo(12, 11); x.lineTo(12, 4.4); x.stroke();
      circ(x, 12, 3.2, 2.6, vg(x, 0.6, 5.8, '#ffc0d0', '#ff7f9f')); x.strokeStyle = '#d65f82'; x.lineWidth = 0.7; x.stroke();
      circ(x, 11.1, 2.3, 0.8, 'rgba(255,255,255,.9)');
    } else if (hat === 3) {     // มงกุฎ
      x.beginPath(); x.moveTo(7.4, 10.6); x.lineTo(7, 4.6); x.lineTo(9.8, 7.2); x.lineTo(12, 3.4); x.lineTo(14.2, 7.2); x.lineTo(17, 4.6); x.lineTo(16.6, 10.6); x.closePath();
      x.fillStyle = vg(x, 3, 10.6, '#fff0a0', '#ffc83d'); x.fill(); x.strokeStyle = '#d99a12'; x.lineWidth = 0.7; x.stroke();
      circ(x, 12, 8.4, 1, '#ff8fb0'); circ(x, 9.2, 9, 0.7, '#8fd8ff'); circ(x, 14.8, 9, 0.7, '#9fe8b0');
    } else if (hat === 4) {     // หมวกปาร์ตี้
      x.beginPath(); x.moveTo(12, 0.8); x.lineTo(7.6, 10.6); x.lineTo(16.4, 10.6); x.closePath();
      x.fillStyle = hg(x, 7, 17, [[0, '#ffc2ec'], [0.5, '#ff9fd8'], [1, '#e87cbf']]); x.fill(); x.strokeStyle = '#c95fa3'; x.lineWidth = 0.7; x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1; x.beginPath(); x.moveTo(9.4, 6.8); x.lineTo(14.6, 6.8); x.moveTo(8.5, 9); x.lineTo(15.5, 9); x.stroke();
      circ(x, 12, 1.2, 1.5, '#fff1a8');
    } else if (hat === 5) {     // โบว์
      x.fillStyle = vg(x, 5, 11, '#ffb0cf', '#ff7fae'); x.strokeStyle = '#d65f92'; x.lineWidth = 0.7;
      x.beginPath(); x.moveTo(12, 8.2); x.lineTo(5.6, 4.6); x.lineTo(5.6, 11); x.closePath(); x.fill(); x.stroke();
      x.beginPath(); x.moveTo(12, 8.2); x.lineTo(18.4, 4.6); x.lineTo(18.4, 11); x.closePath(); x.fill(); x.stroke();
      circ(x, 12, 8.2, 1.9, '#ff8fb8'); x.stroke(); circ(x, 11.5, 7.6, 0.6, 'rgba(255,255,255,.9)');
    } else if (hat === 6) {     // ต้นอ่อน
      x.strokeStyle = '#5fb86a'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(12, 11); x.quadraticCurveTo(12, 6, 12, 4.6); x.stroke();
      ell(x, 8.4, 4.4, 3.6, 1.9, -0.5, vg(x, 2, 7, '#bff5b0', '#6fcf7a')); ell(x, 15.6, 3.6, 3.6, 1.9, 0.5, vg(x, 1.5, 6, '#bff5b0', '#6fcf7a'));
    }
  }
  var FEETY = { idle: [0, 0], walk1: [-1.8, 0.3], walk2: [0.3, -1.8], jump: [-2.4, -2.4], ask: [0, 0] };
  var pcache = {};
  function player(color, hat) {
    color = color || COLORS[0]; hat = hat || 0;
    var key = color + '|' + hat;
    if (pcache[key]) return pcache[key];
    var out = {};
    var light = lighten(color, 0.5), mid = color, dark = lighten(color, -0.2);
    Object.keys(FEETY).forEach(function (name) {
      var c = mk(24, 36), x = G(c);
      // เท้า
      [[8.8, FEETY[name][0]], [15.2, FEETY[name][1]]].forEach(function (f) {
        rr(x, f[0] - 3, 32 + f[1], 6, 3.8, 1.9); x.fillStyle = vg(x, 32, 36, '#a9b0e6', '#7b82c0'); x.fill();
        x.strokeStyle = '#656ca8'; x.lineWidth = 0.6; x.stroke();
        ell(x, f[0] - 0.8, 33.1 + f[1], 1.5, 0.6, 0, 'rgba(255,255,255,.65)');
      });
      // ตัวขวด
      flaskPath(x); x.fillStyle = vg(x, 12, 33, 'rgba(250,253,255,.95)', 'rgba(214,232,247,.95)'); x.fill();
      // น้ำยา
      x.save(); flaskPath(x); x.clip();
      x.fillStyle = vg(x, 21, 33, light, dark, mid); x.fillRect(0, 21.5, 24, 13);
      ell(x, 12, 21.8, 9.4, 1.5, 0, mix(color, '#ffffff', 0.65));
      circ(x, 6.2, 29.4, 1, 'rgba(255,255,255,.55)'); circ(x, 18.2, 26.6, 0.8, 'rgba(255,255,255,.5)'); circ(x, 17, 30, 0.55, 'rgba(255,255,255,.5)');
      x.fillStyle = 'rgba(0,0,0,.07)'; ell(x, 12, 33.6, 10, 2.6, 0, 'rgba(0,0,0,.07)');
      x.restore();
      // เส้นขอบแก้ว
      flaskPath(x); x.strokeStyle = 'rgba(96,108,166,.95)'; x.lineWidth = 1.1; x.stroke();
      // ขอบปากขวด
      rr(x, 8, 10.4, 8, 3, 1.5); x.fillStyle = vg(x, 10.4, 13.4, '#ffffff', '#dfeaf7'); x.fill(); x.strokeStyle = 'rgba(96,108,166,.95)'; x.lineWidth = 0.8; x.stroke();
      // ไฮไลต์แก้ว
      x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(10.4, 14); x.lineTo(10.4, 17); x.stroke();
      x.lineWidth = 1.3; x.beginPath(); x.moveTo(4.7, 26.4); x.quadraticCurveTo(4.6, 29.6, 6.6, 30.8); x.stroke();
      // ใบหน้า
      var up = name === 'ask' ? -0.7 : 0, big = name === 'jump' ? 0.3 : 0;
      ell(x, 8.9, 26.2, 1.9 + big, 2.4 + big, 0, '#33385c'); ell(x, 15.1, 26.2, 1.9 + big, 2.4 + big, 0, '#33385c');
      circ(x, 8.3, 25.2 + up, 0.85, '#ffffff'); circ(x, 14.5, 25.2 + up, 0.85, '#ffffff'); circ(x, 9.5, 27.1, 0.4, 'rgba(255,255,255,.8)'); circ(x, 15.7, 27.1, 0.4, 'rgba(255,255,255,.8)');
      ell(x, 5.8, 28.6, 1.7, 1.1, 0, 'rgba(255,125,160,.55)'); ell(x, 18.2, 28.6, 1.7, 1.1, 0, 'rgba(255,125,160,.55)');
      x.strokeStyle = '#33385c'; x.lineWidth = 0.9;
      if (name === 'jump' || name === 'ask') { ell(x, 12, 29.4, 1.3, name === 'jump' ? 1.5 : 1, 0, '#33385c'); ell(x, 12, 30, 0.8, 0.6, 0, '#ff9fb4'); }
      else { x.beginPath(); x.arc(12, 28.4, 1.8, 0.2, Math.PI - 0.2); x.stroke(); }
      drawHat(x, hat, color);
      out[name] = [c, flip(c)];
    });
    pcache[key] = out;
    return out;
  }
  function avatarCanvas(color, hat, size) {
    var f = player(color, hat).idle[0];
    var c = document.createElement('canvas'); c.width = c.height = size * 2; c.style.width = c.style.height = size + 'px';
    var x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    var s = (size * 2) / f.height * 0.94, w = f.width * s, h = f.height * s;
    x.fillStyle = 'rgba(120,110,190,.18)'; x.beginPath(); x.ellipse(size, size * 2 - 5, w * 0.36, 5, 0, 0, 6.2832); x.fill();
    x.drawImage(f, (size * 2 - w) / 2, (size * 2 - h) / 2 - 2, w, h);
    return c;
  }

  /* ============================================================
   *  ศัตรู: เจลลี่พาสเทล
   * ============================================================ */
  var ecache = {};
  function enemy(kind) {
    if (ecache[kind]) return ecache[kind];
    var base = kind === 1 ? '#c1aaff' : '#ffb594', hi = lighten(base, 0.55), lo = lighten(base, -0.22), line = lighten(base, -0.5);
    function frame(foot) {
      var c = mk(24, 20), x = G(c);
      // เท้า
      [[7, foot ? 0 : -1.4], [17, foot ? -1.4 : 0]].forEach(function (f) { ell(x, f[0], 18.4 + f[1], 3, 1.7, 0, lo); });
      x.beginPath(); x.moveTo(1.6, 18.4); x.bezierCurveTo(0.8, 7.5, 6, 1.4, 12, 1.4); x.bezierCurveTo(18, 1.4, 23.2, 7.5, 22.4, 18.4); x.closePath();
      x.fillStyle = vg(x, 1.4, 18.4, hi, lo, base); x.fill(); x.strokeStyle = line; x.lineWidth = 0.9; x.stroke();
      ell(x, 7.6, 6.3, 3.4, 1.9, -0.55, 'rgba(255,255,255,.65)'); ell(x, 5.4, 10.4, 1.1, 0.7, -0.4, 'rgba(255,255,255,.5)');
      ell(x, 17.6, 14.4, 1.6, 1.1, 0, 'rgba(255,255,255,.28)'); ell(x, 14.5, 4.8, 1.2, 0.8, 0, 'rgba(255,255,255,.28)');
      // ตา
      ell(x, 8.6, 11.2, 2.7, 3.1, 0, '#ffffff'); ell(x, 15.4, 11.2, 2.7, 3.1, 0, '#ffffff');
      circ(x, 9.2, 11.8, 1.4, '#3a2f55'); circ(x, 14.8, 11.8, 1.4, '#3a2f55'); circ(x, 9.6, 11.2, 0.5, '#ffffff'); circ(x, 15.2, 11.2, 0.5, '#ffffff');
      x.strokeStyle = line; x.lineWidth = 1.1;
      x.beginPath(); x.moveTo(5.4, 7); x.lineTo(10.6, 8.7); x.moveTo(18.6, 7); x.lineTo(13.4, 8.7); x.stroke();
      ell(x, 5.2, 14.6, 1.5, 1, 0, 'rgba(255,110,140,.4)'); ell(x, 18.8, 14.6, 1.5, 1, 0, 'rgba(255,110,140,.4)');
      return c;
    }
    var flat = mk(24, 20), fx = G(flat);
    ell(fx, 12, 17, 11, 3.2, 0, vg(fx, 13.8, 20, hi, lo)); fx.strokeStyle = line; fx.lineWidth = 0.8; fx.stroke();
    fx.strokeStyle = '#3a2f55'; fx.lineWidth = 0.9; fx.beginPath(); fx.moveTo(7, 15.4); fx.lineTo(10, 17.2); fx.moveTo(10, 15.4); fx.lineTo(7, 17.2); fx.moveTo(14, 15.4); fx.lineTo(17, 17.2); fx.moveTo(17, 15.4); fx.lineTo(14, 17.2); fx.stroke();
    ecache[kind] = { w1: frame(true), w2: frame(false), flat: flat };
    return ecache[kind];
  }

  /* ============================================================
   *  ช่องตาราง (24×24)
   * ============================================================ */
  var tcache = null;
  var S = 24;
  // บล็อกนูน: ฐานเข้ม (ความหนา) + หน้าบน ไล่เฉด + แสงขอบบน
  function block(x, top, bot, edge, thick, rad) {
    rr(x, 0.4, thick, S - 0.8, S - thick - 0.4, rad); x.fillStyle = edge; x.fill();
    rr(x, 0.4, 0.4, S - 0.8, S - thick - 0.8, rad); x.fillStyle = vg(x, 0, S - thick, top, bot); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1; x.beginPath(); x.moveTo(rad + 0.6, 1.3); x.lineTo(S - rad - 0.6, 1.3); x.stroke();
    x.strokeStyle = 'rgba(0,0,0,.14)'; x.lineWidth = 0.7; rr(x, 0.4, 0.4, S - 0.8, S - 0.8, rad); x.stroke();
  }
  function tiles() {
    if (tcache) return tcache;
    var t = {}, i;
    // ---- ดิน (3 แบบ) ----
    function dirtFace(x, v) {
      x.fillStyle = vg(x, 0, S, '#f7d8b8', '#e6b48c'); x.fillRect(0, 0, S, S);
      var rg = rnd(40 + v * 13);
      for (var i = 0; i < 6; i++) { circ(x, 2 + rg() * 20, 3 + rg() * 19, 0.9 + rg() * 1.2, 'rgba(196,128,86,.45)'); }
      for (i = 0; i < 4; i++) { circ(x, 2 + rg() * 20, 3 + rg() * 19, 0.7 + rg(), 'rgba(255,240,220,.55)'); }
      x.fillStyle = 'rgba(160,100,70,.10)'; x.fillRect(0, S - 5, S, 5);
    }
    t.dirt = []; t.grass = [];
    for (var v = 0; v < 3; v++) {
      var d = mk(S, S); dirtFace(G(d), v); t.dirt.push(d);
      var g = mk(S, S), x = G(g); dirtFace(x, v);
      // หญ้าด้านบน ขอบล่างเป็นคลื่น (วนซ้ำพอดีกับกระเบื้องถัดไป)
      x.beginPath(); x.moveTo(0, 0); x.lineTo(S, 0); x.lineTo(S, 8);
      for (var px = S; px >= 0; px -= 1) x.lineTo(px, 8 + Math.sin((px / S) * 6.2832 * 2 + v) * 1.5 + Math.cos((px / S) * 6.2832 * 3 + v * 2) * 0.6);
      x.closePath();
      x.fillStyle = vg(x, 0, 10, '#c4f5b0', '#79d17a'); x.fill();
      x.strokeStyle = 'rgba(70,150,90,.55)'; x.lineWidth = 0.8; x.stroke();
      x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(0, 0, S, 1.6);
      var rg2 = rnd(77 + v * 5);
      for (i = 0; i < 4; i++) { var bx = 2 + rg2() * 20; x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 0.9; x.beginPath(); x.moveTo(bx, 6.4); x.lineTo(bx + 0.8, 3.2); x.stroke(); }
      t.grass.push(g);
    }
    // ---- อิฐ ----
    t.brick = mk(S, S); (function () {
      var x = G(t.brick);
      rr(x, 0.3, 0.3, S - 0.6, S - 0.6, 3); x.fillStyle = '#d7826a'; x.fill();
      function b(X, Y, W, Hh) { rr(x, X, Y, W, Hh, 1.8); x.fillStyle = vg(x, Y, Y + Hh, '#ffcdb4', '#f4a186'); x.fill(); x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(X + 1.2, Y + 0.6, W - 2.4, 1); }
      b(1, 1, 10.5, 10); b(12.5, 1, 10.5, 10); b(1, 12.5, 4.8, 10.5); b(6.8, 12.5, 10.4, 10.5); b(18.7, 12.5, 4.3, 10.5);
      x.strokeStyle = 'rgba(120,50,40,.25)'; x.lineWidth = 0.7; rr(x, 0.3, 0.3, S - 0.6, S - 0.6, 3); x.stroke();
    })();
    // ---- กล่องคำถาม ----
    t.q = [];
    [0, 1].forEach(function (f) {
      var c = mk(S, S), x = G(c);
      block(x, f ? '#fff3bd' : '#ffe9a0', f ? '#ffd35c' : '#ffc94a', '#e3a024', 3, 5);
      ell(x, 8.5, 4.2, 5, 1.5, 0, 'rgba(255,255,255,.55)');
      [[3.4, 3.4], [S - 3.4, 3.4], [3.4, S - 6.4], [S - 3.4, S - 6.4]].forEach(function (p) { circ(x, p[0], p[1], 0.9, 'rgba(214,150,30,.75)'); });
      x.font = '900 15px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = 'rgba(190,120,10,.9)'; x.fillText('?', S / 2 + 0.5, 11.9);
      x.fillStyle = '#ffffff'; x.fillText('?', S / 2, 10.9);
      t.q.push(c);
    });
    t.used = mk(S, S); (function () {
      var x = G(t.used); block(x, '#e8dfd2', '#d3c5b2', '#b5a58e', 3, 5);
      [[3.4, 3.4], [S - 3.4, 3.4], [3.4, S - 6.4], [S - 3.4, S - 6.4]].forEach(function (p) { circ(x, p[0], p[1], 0.9, 'rgba(150,130,105,.6)'); });
    })();
    t.stone = mk(S, S); (function () {
      var x = G(t.stone); block(x, '#e1e5fb', '#b9c1e6', '#8f99c6', 3, 4);
      rr(x, 7, 6, 10, 8, 2.5); x.fillStyle = 'rgba(255,255,255,.28)'; x.fill();
    })();
    t.wall = mk(S, S); (function () {
      var x = G(t.wall);
      x.fillStyle = vg(x, 0, S, '#ecd3b2', '#d9b88f'); x.fillRect(0, 0, S, S);
      x.fillStyle = 'rgba(255,255,255,.4)'; x.fillRect(0, 0, S, 1.4);
      x.fillStyle = 'rgba(140,100,70,.28)'; x.fillRect(0, 11.5, S, 1.1); x.fillRect(0, S - 1.2, S, 1.2);
      circ(x, 5, 6, 0.8, 'rgba(140,100,70,.4)'); circ(x, 17, 18, 0.8, 'rgba(140,100,70,.4)');
    })();
    // ---- ท่อทดลอง ----
    function pipe(kind) {
      var c = mk(S, S), x = G(c), left = kind[1] === 'l', cap = kind[0] === 't';
      var X0 = left ? 0 : -S, X1 = left ? 2 * S : S;
      var grd = hg(x, X0, X1, [[0, '#4cb3a9'], [0.1, '#79d8cb'], [0.28, '#c8fbf1'], [0.4, '#a2eee0'], [0.72, '#78d6c8'], [1, '#3fa399']]);
      if (cap) {
        rr(x, left ? 0.4 : -3, 0.4, left ? S + 3 : S + 2.6, 10.6, 3.4); x.fillStyle = grd; x.fill();
        x.save(); x.beginPath(); x.rect(0, 0, S, S); x.clip();
        x.strokeStyle = 'rgba(30,110,105,.55)'; x.lineWidth = 0.9; rr(x, left ? 0.4 : -3, 0.4, left ? S + 3 : S + 2.6, 10.6, 3.4); x.stroke();
        x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(0, 1, S, 1.3);
        x.fillStyle = 'rgba(20,90,90,.22)'; x.fillRect(0, 9.4, S, 1.6);
        x.fillStyle = grd; x.fillRect(left ? 1.6 : 0, 11, S - 1.6, S - 11);
        x.fillStyle = 'rgba(20,90,90,.28)'; x.fillRect(0, 11, S, 1.6);
        x.restore();
      } else {
        x.fillStyle = grd; x.fillRect(0, 0, S, S);
      }
      x.strokeStyle = 'rgba(30,110,105,.55)'; x.lineWidth = 0.9;
      var sx = cap ? 1.6 : 0.45;
      x.beginPath(); if (left) { x.moveTo(sx, cap ? 11 : 0); x.lineTo(sx, S); } else { x.moveTo(S - sx, cap ? 11 : 0); x.lineTo(S - sx, S); } x.stroke();
      if (!cap) circ(x, left ? 8 : 6, 8, 1.1, 'rgba(255,255,255,.5)');
      return c;
    }
    t.pipe = { tl: pipe('tl'), tr: pipe('tr'), bl: pipe('bl'), br: pipe('br') };
    // ---- เหรียญ ----
    t.coin = [];
    [13, 9, 3.4, 9].forEach(function (w) {
      var c = mk(16, 16), x = G(c), hw = w / 2;
      ell(x, 8, 8.6, hw + 0.6, 7.4, 0, 'rgba(120,80,0,.18)');
      ell(x, 8, 8, hw + 0.9, 7.6, 0, '#e5a41a');
      ell(x, 8, 8, hw, 6.8, 0, vg(x, 1, 15, '#fff6b8', '#ffc92e', '#ffe36a'));
      if (w > 6) { ell(x, 8, 8, hw * 0.62, 4.6, 0, null); x.strokeStyle = 'rgba(214,150,20,.7)'; x.lineWidth = 0.8; x.stroke(); ell(x, 8 - hw * 0.28, 5.2, Math.max(0.8, hw * 0.2), 1.9, 0, 'rgba(255,255,255,.85)'); }
      t.coin.push(c);
    });
    tcache = t;
    return t;
  }

  /* ============================================================
   *  ของตกแต่ง: เมฆ โมเลกุล พุ่มไม้ ดอกไม้
   * ============================================================ */
  var dcache = null;
  function deco() {
    if (dcache) return dcache;
    var d = { cloud: [], mol: [], flower: [] };
    [[96, 40, [[22, 28, 12], [40, 20, 16], [62, 24, 14], [78, 30, 10], [50, 31, 13]]], [70, 32, [[16, 22, 9], [32, 15, 13], [50, 20, 11], [38, 24, 10]]], [120, 44, [[24, 32, 13], [46, 22, 17], [72, 18, 16], [96, 28, 13], [64, 33, 14]]]].forEach(function (cfg) {
      var c = mk(cfg[0], cfg[1]), x = G(c);
      cfg[2].forEach(function (p) { circ(x, p[0], p[1], p[2], null); });
      var path = new Path2D();
      cfg[2].forEach(function (p) { path.moveTo(p[0] + p[2], p[1]); path.arc(p[0], p[1], p[2], 0, 6.2832); });
      x.fillStyle = vg(x, 0, cfg[1], '#ffffff', '#e9ecff'); x.fill(path);
      x.save(); x.clip(path); x.fillStyle = 'rgba(190,175,255,.16)'; x.fillRect(0, cfg[1] * 0.62, cfg[0], cfg[1]); x.restore();
      d.cloud.push(c);
    });
    // โมเลกุลจาง ๆ ในท้องฟ้า
    var m0 = mk(54, 50), x0 = G(m0);   // เบนซีน
    x0.strokeStyle = '#ffffff'; x0.lineWidth = 3.4;
    x0.beginPath(); for (var i = 0; i < 6; i++) { var a = i * Math.PI / 3 - Math.PI / 2; x0[i ? 'lineTo' : 'moveTo'](27 + Math.cos(a) * 19, 25 + Math.sin(a) * 19); } x0.closePath(); x0.stroke();
    x0.lineWidth = 2.2; x0.beginPath(); x0.arc(27, 25, 10, 0, 6.2832); x0.stroke();
    var m1 = mk(54, 40), x1 = G(m1);   // น้ำ
    x1.strokeStyle = '#ffffff'; x1.lineWidth = 3; x1.beginPath(); x1.moveTo(27, 12); x1.lineTo(10, 30); x1.moveTo(27, 12); x1.lineTo(44, 30); x1.stroke();
    circ(x1, 27, 12, 9, '#ffffff'); circ(x1, 10, 30, 5.5, '#ffffff'); circ(x1, 44, 30, 5.5, '#ffffff');
    var m2 = mk(50, 50), x2 = G(m2);   // อะตอม
    x2.strokeStyle = '#ffffff'; x2.lineWidth = 2.4;
    [0, 1.05, 2.1].forEach(function (rot) { x2.beginPath(); x2.ellipse(25, 25, 21, 8, rot, 0, 6.2832); x2.stroke(); });
    circ(x2, 25, 25, 5, '#ffffff');
    d.mol = [m0, m1, m2];
    // พุ่มไม้
    d.bush = mk(38, 20); (function () {
      var x = G(d.bush);
      [[10, 12, 8], [19, 9, 9.5], [28, 12.5, 7.5]].forEach(function (p) {
        circ(x, p[0], p[1], p[2], vg(x, p[1] - p[2], p[1] + p[2], '#c9f7b7', '#79d47f')); x.strokeStyle = 'rgba(70,150,90,.5)'; x.lineWidth = 0.8; x.stroke();
      });
      circ(x, 15.5, 6.5, 1.8, 'rgba(255,255,255,.6)'); circ(x, 7.5, 9.5, 1.2, 'rgba(255,255,255,.55)');
      circ(x, 24, 8, 1.1, '#ffb0cc'); circ(x, 12, 14, 1, '#ffb0cc');
    })();
    ['#ff9ec1', '#ffd36e', '#b9a5ff'].forEach(function (col) {
      var c = mk(14, 18), x = G(c);
      x.strokeStyle = '#6fcf7a'; x.lineWidth = 1.3; x.beginPath(); x.moveTo(7, 17.5); x.quadraticCurveTo(6, 12, 7, 7.5); x.stroke();
      ell(x, 4.6, 13.6, 2.4, 1.1, -0.6, '#8fe39a');
      for (var k = 0; k < 5; k++) { var a = k * 1.2566; ell(x, 7 + Math.cos(a) * 3.1, 5.6 + Math.sin(a) * 3.1, 2.1, 2.1, 0, col); }
      circ(x, 7, 5.6, 1.8, '#fff3a8');
      d.flower.push(c);
    });
    d.mush = mk(14, 13); (function () {
      var x = G(d.mush);
      rr(x, 5, 7, 4, 5.4, 1.8); x.fillStyle = '#fff2e2'; x.fill();
      x.beginPath(); x.moveTo(1, 8); x.bezierCurveTo(1, 0.6, 13, 0.6, 13, 8); x.closePath(); x.fillStyle = vg(x, 1, 8, '#ffc0d4', '#ff94b4'); x.fill();
      circ(x, 4.6, 4.6, 1, '#ffffff'); circ(x, 9, 3.8, 1.2, '#ffffff'); circ(x, 7, 6.4, 0.8, '#ffffff');
    })();
    dcache = d;
    return d;
  }

  window.Sprites = { player: player, tiles: tiles, enemy: enemy, deco: deco, avatarCanvas: avatarCanvas, blit: blit, K: K, COLORS: COLORS, HATS: HATS, HAT_H: HAT_H, lighten: lighten, mix: mix };
})();
