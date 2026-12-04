/* ============================================================
 * ภาพพิกเซลทั้งหมดวาดด้วยโค้ด (ไม่ต้องใช้ไฟล์รูป) ตัวละครเป็นหลอดทดลอง/ขวดแก้วที่ออกแบบเอง
 *   Sprites.player(color, hat) -> {idle:[R,L], walk1:[R,L], walk2:[R,L], jump:[R,L], ask:[R,L]}
 *   Sprites.tiles()            -> ภาพช่องตารางต่าง ๆ
 *   Sprites.enemy(kind)        -> {w1, w2, flat}
 *   Sprites.avatarCanvas(color, hat, size) -> canvas สำหรับแสดงในหน้าเมนู
 * ============================================================ */
(function () {
  'use strict';
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function fr(ctx, x, y, w, h, col) { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); }
  function drawMatrix(ctx, rows, pal, ox, oy, s) {
    for (var y = 0; y < rows.length; y++) {
      for (var x = 0; x < rows[y].length; x++) {
        var ch = rows[y][x];
        if (ch !== '.' && pal[ch]) { ctx.fillStyle = pal[ch]; ctx.fillRect(ox + x * s, oy + y * s, s, s); }
      }
    }
  }
  function flip(c) {
    var o = mk(c.width, c.height), x = o.getContext('2d');
    x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0);
    return o;
  }
  var COLORS = ['#ff5d73', '#ffb020', '#35c56b', '#2fb8ff', '#8b6bff', '#ff7ad9', '#00c2a8', '#ff8a3d', '#a0d911', '#d9dde3'];
  var HATS = 7;

  /* ---------- ผู้เล่น: ขวดทดลอง ---------- */
  var FLASK = [
    '....OOOO....',
    '...OGGGGO...',
    '....OGGO....',
    '....OGGO....',
    '....OGGO....',
    '...OGGGGO...',
    '..OGGGGGGO..',
    '.OLLLLLLLLO.',
    '.OLWKLLWKLO.',
    '.OLWKLLWKLO.',
    '.OLLLLLLLLO.',
    '..OLLLLLLO..',
    '..OOOOOOOO..',
    null // เท้า
  ];
  var FEET = { idle: '..FF....FF..', walk1: '..FF...FF...', walk2: '...FFFFFF...', jump: '.FFF....FFF.', ask: '..FF....FF..' };
  var HAT_H = 8; // พื้นที่เหนือขวดสำหรับหมวก

  function lighten(hex, amt) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    function f(v) { return Math.max(0, Math.min(255, Math.round(v + (amt > 0 ? (255 - v) * amt : v * amt)))); }
    return '#' + [f(r), f(g), f(b)].map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
  }

  function drawHat(ctx, hat, color) {
    var dk = lighten(color, -0.3);
    if (hat === 1) { fr(ctx, 7, 3, 10, 5, dk); fr(ctx, 6, 7, 13, 2, dk); fr(ctx, 9, 4, 3, 1, lighten(color, 0.5)); }
    else if (hat === 2) { fr(ctx, 11, 1, 2, 8, '#555'); ctx.fillStyle = '#ff4d4d'; ctx.beginPath(); ctx.arc(12, 2, 3, 0, 6.3); ctx.fill(); }
    else if (hat === 3) { fr(ctx, 7, 5, 10, 4, '#ffcf33'); fr(ctx, 7, 2, 2, 3, '#ffcf33'); fr(ctx, 11, 1, 2, 4, '#ffcf33'); fr(ctx, 15, 2, 2, 3, '#ffcf33'); fr(ctx, 11, 6, 2, 2, '#e8456b'); }
    else if (hat === 4) { ctx.fillStyle = '#ff7ad9'; ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(7, 8); ctx.lineTo(17, 8); ctx.fill(); fr(ctx, 9, 4, 6, 1, '#fff'); fr(ctx, 11, 0, 2, 2, '#ffe066'); }
    else if (hat === 5) { ctx.fillStyle = '#ff5d9e'; ctx.beginPath(); ctx.moveTo(12, 6); ctx.lineTo(5, 2); ctx.lineTo(5, 8); ctx.fill(); ctx.beginPath(); ctx.moveTo(12, 6); ctx.lineTo(19, 2); ctx.lineTo(19, 8); ctx.fill(); fr(ctx, 10, 5, 4, 3, '#c2185b'); }
    else if (hat === 6) { fr(ctx, 11, 3, 2, 6, '#3f9b3f'); ctx.fillStyle = '#5ac15a'; ctx.beginPath(); ctx.ellipse(8, 3, 4, 2, -0.5, 0, 6.3); ctx.fill(); ctx.beginPath(); ctx.ellipse(16, 2, 4, 2, 0.5, 0, 6.3); ctx.fill(); }
  }

  var pcache = {};
  function player(color, hat) {
    color = color || COLORS[0]; hat = hat || 0;
    var key = color + '|' + hat;
    if (pcache[key]) return pcache[key];
    var out = {};
    Object.keys(FEET).forEach(function (name) {
      var c = mk(24, HAT_H + 28), x = c.getContext('2d');
      var rows = FLASK.slice(); rows[13] = FEET[name];
      var pal = { O: '#2a2d3e', G: '#e6f7ff', L: color, W: '#ffffff', K: '#1a1a2e', F: '#2a2d3e' };
      drawMatrix(x, rows, pal, 0, HAT_H, 2);
      // ไฮไลต์น้ำยา
      fr(x, 6, HAT_H + 16, 2, 4, lighten(color, 0.45));
      if (name === 'ask') { // ลูกตามองบน + ฟองคิด
        fr(x, 8, HAT_H + 16, 2, 2, '#ffffff'); fr(x, 14, HAT_H + 16, 2, 2, '#ffffff');
      }
      drawHat(x, hat, color);
      out[name] = [c, flip(c)];
    });
    pcache[key] = out;
    return out;
  }
  function avatarCanvas(color, hat, size) {
    var f = player(color, hat).idle[0];
    var c = mk(size, size), x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    var s = Math.floor(size / f.height * 0.95) || 1;
    var w = f.width * s, h = f.height * s;
    x.drawImage(f, Math.round((size - w) / 2), Math.round((size - h) / 2), w, h);
    return c;
  }

  /* ---------- ศัตรู: “จุดไข่ปลา” ---------- */
  var BLOB = [
    '....OOOO....',
    '..OOBBBBOO..',
    '.OBBBBBBBBO.',
    '.OBDBDBDBBO.',
    'OBBBBBBBBBBO',
    'OBWWBBBBWWBO',
    'OBWKBBBBKWBO',
    'OBBBBBBBBBBO',
    '.OOBBBBBBOO.',
    null
  ];
  var ecache = {};
  function enemy(kind) {
    if (ecache[kind]) return ecache[kind];
    var body = kind === 1 ? '#a06bff' : '#f08c3c';
    var pal = { O: '#3a2230', B: body, D: '#4a1f0a', W: '#ffffff', K: '#1a1a2e', F: '#3a2230' };
    function frame(feet) {
      var c = mk(24, 20), x = c.getContext('2d');
      var rows = BLOB.slice(); rows[9] = feet;
      drawMatrix(x, rows, pal, 0, 0, 2);
      return c;
    }
    var flat = mk(24, 20), fx = flat.getContext('2d');
    fx.drawImage(frame('..FF....FF..'), 0, 0, 24, 20, 0, 12, 24, 8);
    ecache[kind] = { w1: frame('..FF....FF..'), w2: frame('...FF..FF...'), flat: flat };
    return ecache[kind];
  }

  /* ---------- ช่องตาราง ---------- */
  var tcache = null;
  function rnd(seed) { var a = seed; return function () { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
  function tiles() {
    if (tcache) return tcache;
    var S = 24, t = {};
    var r = rnd(7);
    // ดินและหญ้า
    function dirt(x) {
      fr(x, 0, 0, S, S, '#b8793a');
      for (var i = 0; i < 9; i++) fr(x, Math.floor(r() * 7) * 3, Math.floor(r() * 7) * 3, 3, 3, '#8f5a26');
      for (i = 0; i < 4; i++) fr(x, Math.floor(r() * 7) * 3, Math.floor(r() * 7) * 3, 3, 3, '#d49a58');
    }
    t.dirt = mk(S, S); dirt(t.dirt.getContext('2d'));
    t.grass = mk(S, S); (function () {
      var x = t.grass.getContext('2d'); dirt(x);
      fr(x, 0, 0, S, 7, '#5cc23a'); fr(x, 0, 7, S, 2, '#3e9a28');
      for (var i = 0; i < 6; i++) fr(x, i * 4 + 1, 7 + (i % 2) * 2, 3, 3, '#3e9a28');
      fr(x, 3, 1, 3, 2, '#8fe85f'); fr(x, 12, 2, 3, 2, '#8fe85f'); fr(x, 19, 1, 3, 2, '#8fe85f');
    })();
    t.brick = mk(S, S); (function () {
      var x = t.brick.getContext('2d');
      fr(x, 0, 0, S, S, '#c4742e');
      fr(x, 0, 0, S, 2, '#e29a54'); fr(x, 0, 11, S, 2, '#6e3410'); fr(x, 0, 22, S, 2, '#6e3410');
      fr(x, 11, 0, 2, 11, '#6e3410'); fr(x, 5, 12, 2, 10, '#6e3410'); fr(x, 17, 12, 2, 10, '#6e3410');
      fr(x, 0, 0, 2, S, '#a85d22');
    })();
    t.q = [];
    var QM = ['.###.', '#...#', '....#', '..##.', '..#..', '.....', '..#..'];
    [0, 1].forEach(function (f) {
      var c = mk(S, S), x = c.getContext('2d');
      fr(x, 0, 0, S, S, f ? '#ffd23f' : '#f2b600');
      fr(x, 0, 0, S, 2, '#fff0a0'); fr(x, 0, 0, 2, S, '#fff0a0');
      fr(x, 0, S - 2, S, 2, '#a86f00'); fr(x, S - 2, 0, 2, S, '#a86f00');
      fr(x, 2, 2, 2, 2, '#a86f00'); fr(x, S - 4, 2, 2, 2, '#a86f00'); fr(x, 2, S - 4, 2, 2, '#a86f00'); fr(x, S - 4, S - 4, 2, 2, '#a86f00');
      drawMatrix(x, QM, { '#': '#7a4a00' }, 8, 6, 2);
      drawMatrix(x, QM, { '#': '#fff6d0' }, 7, 5, 2);
      t.q.push(c);
    });
    t.used = mk(S, S); (function () {
      var x = t.used.getContext('2d');
      fr(x, 0, 0, S, S, '#8a5a2b'); fr(x, 0, 0, S, 2, '#a87642'); fr(x, 0, S - 2, S, 2, '#5c3a18'); fr(x, S - 2, 0, 2, S, '#5c3a18');
      fr(x, 3, 3, 2, 2, '#5c3a18'); fr(x, S - 5, 3, 2, 2, '#5c3a18'); fr(x, 3, S - 5, 2, 2, '#5c3a18'); fr(x, S - 5, S - 5, 2, 2, '#5c3a18');
    })();
    t.stone = mk(S, S); (function () {
      var x = t.stone.getContext('2d');
      fr(x, 0, 0, S, S, '#9aa3b2'); fr(x, 0, 0, S, 3, '#d0d6e0'); fr(x, 0, 0, 3, S, '#d0d6e0');
      fr(x, 0, S - 3, S, 3, '#5f6878'); fr(x, S - 3, 0, 3, S, '#5f6878'); fr(x, 9, 9, 6, 6, '#8a93a3');
    })();
    t.wall = mk(S, S); (function () {
      var x = t.wall.getContext('2d');
      fr(x, 0, 0, S, S, '#7b5a3c'); fr(x, 0, 0, S, 2, '#9a7452'); fr(x, 0, 11, S, 2, '#5d4129');
      fr(x, 0, S - 2, S, 2, '#5d4129'); fr(x, 6, 3, 2, 2, '#5d4129'); fr(x, 15, 14, 2, 2, '#5d4129');
    })();
    // ท่อทดลอง (กำแพง)
    function pipe(kind) {
      var c = mk(S, S), x = c.getContext('2d');
      var base = '#2aa5a0', dk = '#146560', lt = '#8ff0e6';
      if (kind === 'tl' || kind === 'tr') {
        fr(x, 0, 0, S, S, base); fr(x, 0, 0, S, 3, lt); fr(x, 0, S - 3, S, 3, dk);
        if (kind === 'tl') { fr(x, 0, 0, 3, S, dk); fr(x, 5, 3, 4, S - 6, lt); } else { fr(x, S - 3, 0, 3, S, dk); fr(x, 8, 5, 6, 3, '#ffffff55'); }
        fr(x, 0, 0, S, 1, dk);
      } else {
        fr(x, 0, 0, S, S, base);
        if (kind === 'bl') { fr(x, 0, 0, 3, S, dk); fr(x, 7, 0, 4, S, lt); } else { fr(x, S - 3, 0, 3, S, dk); fr(x, 3, 0, 6, S, '#1f8b86'); }
      }
      return c;
    }
    t.pipe = { tl: pipe('tl'), tr: pipe('tr'), bl: pipe('bl'), br: pipe('br') };
    // เหรียญ 4 เฟรม
    t.coin = [];
    [14, 10, 4, 10].forEach(function (w) {
      var c = mk(16, 16), x = c.getContext('2d');
      x.fillStyle = '#b87900'; x.beginPath(); x.ellipse(8, 8, w / 2 + 1, 8, 0, 0, 6.3); x.fill();
      x.fillStyle = '#ffcf26'; x.beginPath(); x.ellipse(8, 8, w / 2, 7, 0, 0, 6.3); x.fill();
      if (w > 6) { x.fillStyle = '#fff2a8'; x.beginPath(); x.ellipse(8 - w / 6, 6, Math.max(1, w / 6), 3, 0, 0, 6.3); x.fill(); fr(x, 7, 5, 2, 6, '#c68a00'); }
      t.coin.push(c);
    });
    tcache = t;
    return t;
  }

  window.Sprites = { player: player, tiles: tiles, enemy: enemy, avatarCanvas: avatarCanvas, COLORS: COLORS, HATS: HATS, HAT_H: HAT_H, lighten: lighten };
})();
