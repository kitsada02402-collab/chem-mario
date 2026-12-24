/* ============================================================
 * ตัวสร้างด่าน (ได้ผลเหมือนกันทุกเครื่องเมื่อใช้ seed และจำนวนข้อเท่ากัน)
 *   Level.build(seed, nQuestions) -> level
 * พิกัดเป็น "ช่องตาราง" ขนาด TS พิกเซล  แถวพื้นดิน = GY
 * ============================================================ */
(function () {
  'use strict';
  var TS = 24, H = 15, GY = 13;
  var T = { EMPTY: 0, GROUND: 1, BRICK: 2, QBLOCK: 3, USED: 4, PIPE: 5, STONE: 6, DOOR: 7, WALL: 8 };
  var ROOM_W = 15;          // ห้องเริ่มต้น กว้าง 15 ช่อง (ช่อง 0–14), ประตูอยู่ช่อง 15
  var DOOR_X = 15;

  function rngFrom(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function build(seed, nq) {
    var rnd = rngFrom(seed);
    function ri(a, b) { return a + Math.floor(rnd() * (b - a + 1)); }
    var segs = [];
    // ความยาวรวมโดยประมาณ: ห้อง + นำ 6 + nq*~30 + ท้าย 20
    var W = ROOM_W + 1 + 6 + nq * 46 + 30;
    var tiles = new Uint8Array(W * H);
    var level = { TS: TS, H: H, GY: GY, W: W, tiles: tiles, qblocks: [], coins: [], enemies: [], checkpoints: [], T: T,
      doorX: DOOR_X, roomW: ROOM_W };
    function set(x, y, t) { if (x >= 0 && x < W && y >= 0 && y < H) tiles[y * W + x] = t; }
    function ground(x0, x1) { for (var x = x0; x < x1; x++) { set(x, GY, T.GROUND); set(x, GY + 1, T.GROUND); } }
    function coin(x, y) { level.coins.push({ x: x * TS + TS / 2, y: y * TS + TS / 2, got: false }); }
    function walker(x, min, max, kind) {
      level.enemies.push({ x: x * TS, y: GY * TS - 20, w: 20, h: 20, minx: min * TS, maxx: max * TS, dir: rnd() < 0.5 ? -1 : 1,
        kind: kind || 0, dead: 0, spd: 28 + Math.floor(rnd() * 14) });
    }
    function qblock(x, y) { set(x, y, T.QBLOCK); level.qblocks.push({ tx: x, ty: y, used: false, bump: 0 }); }
    function pipe(x, hgt) { for (var i = 0; i < hgt; i++) { set(x, GY - 1 - i, T.PIPE); set(x + 1, GY - 1 - i, T.PIPE); } }
    function coinArc(x0, n, yBase) { for (var i = 0; i < n; i++) { var u = n > 1 ? i / (n - 1) : 0.5; coin(x0 + i, yBase - Math.round(Math.sin(u * Math.PI) * 1.4)); } }

    /* ----- ห้องเรียนเริ่มต้น ----- */
    ground(0, 16);
    for (var y = 0; y < GY; y++) { set(0, y, T.WALL); }              // ผนังซ้าย
    for (var x = 0; x <= DOOR_X; x++) { set(x, 0, T.WALL); }          // เพดาน
    for (y = 0; y < GY; y++) { set(DOOR_X, y, y >= GY - 3 ? T.DOOR : T.WALL); } // ผนังขวา + ประตู 3 ช่อง
    var x = DOOR_X + 1;
    ground(x, x + 6); x += 6;

    /* ----- ท่อนด่าน ----- */
    var kinds = ['plain', 'pit', 'pipes', 'stairs', 'twin', 'gauntlet', 'pitplat'];
    var last = '';
    function pick() {
      var k; do { k = kinds[Math.floor(rnd() * kinds.length)]; } while (k === last);
      last = k; return k;
    }
    for (var s = 0; s < nq; s++) {
      var kind = pick();
      var sx = x;                                   // จุดเริ่มท่อน
      level.checkpoints.push({ x: sx * TS + 6, tx: sx, seg: s });
      if (kind === 'plain') {
        ground(x, x + 30);
        walker(x + 6, x + 3, x + 12); walker(x + 22, x + 18, x + 27);
        // แพลตฟอร์มอิฐ + กล่องคำถามตรงกลาง
        for (var i = 0; i < 5; i++) set(x + 12 + i, GY - 3, T.BRICK);
        qblock(x + 14, GY - 3);
        coinArc(x + 11, 7, GY - 5);
        for (i = 0; i < 4; i++) coin(x + 4 + i, GY - 1);
        x += 30;
      } else if (kind === 'pit') {
        ground(x, x + 8); var pw = ri(2, 3); x += 8 + pw; ground(x, x + 22);
        coinArc(sx + 8, pw + 2, GY - 3);
        walker(x + 14, x + 10, x + 19);
        for (i = 0; i < 3; i++) set(x + 7 + i, GY - 3, T.BRICK);
        qblock(x + 8, GY - 3);
        x += 22;
      } else if (kind === 'pipes') {
        ground(x, x + 32);
        pipe(x + 6, 2); pipe(x + 20, 2);
        walker(x + 13, x + 9, x + 18);
        qblock(x + 14, GY - 4 + 1);   // สูงกว่าพื้น 3 ช่อง
        for (i = 0; i < 6; i++) coin(x + 10 + i, GY - 6);
        coin(x + 7, GY - 4); coin(x + 21, GY - 4);
        walker(x + 27, x + 24, x + 30);
        x += 32;
      } else if (kind === 'stairs') {
        ground(x, x + 32);
        for (i = 0; i < 3; i++) for (var j = 0; j <= i; j++) set(x + 5 + i, GY - 1 - j, T.STONE);
        for (i = 0; i < 4; i++) for (j = 0; j < 3; j++) set(x + 8 + i, GY - 1 - j, T.STONE); // ยอดบันได
        for (i = 0; i < 3; i++) for (j = 0; j <= 2 - i; j++) set(x + 12 + i, GY - 1 - j, T.STONE);
        qblock(x + 9, GY - 6);
        for (i = 0; i < 4; i++) coin(x + 8 + i, GY - 4);
        walker(x + 22, x + 17, x + 29);
        coin(x + 18, GY - 1); coin(x + 19, GY - 1); coin(x + 20, GY - 1);
        x += 32;
      } else if (kind === 'twin') {
        ground(x, x + 30);
        for (i = 0; i < 4; i++) set(x + 6 + i, GY - 3, T.BRICK);      // ขั้นบันไดเตี้ย
        for (i = 0; i < 5; i++) set(x + 12 + i, GY - 4, T.BRICK);     // แพลตฟอร์มสูง (ปีนจากขั้นเตี้ย)
        qblock(x + 14, GY - 4);
        for (i = 0; i < 4; i++) coin(x + 6 + i, GY - 4);
        for (i = 0; i < 5; i++) coin(x + 12 + i, GY - 6);
        walker(x + 21, x + 18, x + 27); walker(x + 4, x + 2, x + 5);
        x += 30;
      } else if (kind === 'gauntlet') {
        ground(x, x + 32);
        walker(x + 6, x + 4, x + 10); walker(x + 13, x + 11, x + 16); walker(x + 20, x + 17, x + 24);
        for (i = 0; i < 5; i++) set(x + 24 + i, GY - 3, T.BRICK);
        qblock(x + 26, GY - 3);
        for (i = 0; i < 12; i++) coin(x + 4 + i * 2, GY - 1);
        x += 32;
      } else { // pitplat
        // หลุมต่อเนื่อง: พื้น 5 ช่อง คั่นด้วยหลุมกว้าง 2 ช่อง (กระโดดสั้นบนมือถือก็ข้ามได้)
        ground(x, x + 6);
        var gap = 2; x += 6;
        var cnt = 2;
        for (i = 0; i < cnt; i++) {
          x += gap;
          ground(x, x + 5);
          x += 5;
        }
        x += gap; ground(x, x + 22);
        coinArc(sx + 5, 4, GY - 3); coinArc(sx + 12, 4, GY - 3); coinArc(sx + 19, 4, GY - 3);
        walker(x + 13, x + 9, x + 19);
        for (i = 0; i < 3; i++) set(x + 7 + i, GY - 3, T.BRICK);
        qblock(x + 8, GY - 3);
        x += 22;
      }
    }

    /* ----- ท้ายด่าน ----- */
    var fx = x;
    ground(fx, fx + 22);
    for (i = 0; i < 6; i++) for (j = 0; j <= Math.min(i, 5); j++) set(fx + 2 + i, GY - 1 - j, T.STONE);
    level.finishX = (fx + 14) * TS;           // เสาธง
    level.castleX = (fx + 17) * TS;
    level.W = Math.min(W, fx + 22);
    level.endX = level.W * TS;
    // ตัดช่วงเกินของ tiles ไม่ต้องทำ (ใช้ W เดิมเป็นความกว้างแถว) แต่ปรับ W ที่ใช้คำนวณโลก
    level.rowW = W;
    level.seed = seed; level.nq = nq;
    return level;
  }

  /* ---------- ไล่ตำแหน่งผู้เล่นคนอื่นให้ลื่น ----------
   * push: เก็บตัวอย่างที่ได้รับ พร้อมเกลี่ยเวลาที่เน็ตส่งมาไม่สม่ำเสมอ   sample: ตำแหน่ง ณ เวลาย้อนหลังเล็กน้อย ลากเป็นเส้นโค้งตามความเร็วจริง */
  function trackPush(g, s, now) {
    var b = g.buf || (g.buf = []), l = b[b.length - 1]; if (!g.gap) { g.gap = 0.3; g.delay = 0.45; }
    s.r = s.t = now;
    if (l) {
      var raw = now - l.r; if (raw > 0.015 && raw < 0.7) g.gap = g.gap * 0.8 + raw * 0.2;
      var pred = l.t + g.gap; if (Math.abs(now - pred) < g.gap * 0.8) s.t = pred + (now - pred) * 0.3;
      if (s.t < l.t + 0.01) s.t = l.t + 0.01;
      if (s.t - l.t > Math.max(0.5, g.gap * 2)) b.push({ t: s.t - Math.min(0.3, g.gap), r: now, x: l.x, y: l.y, f: l.f, a: l.a, vx: 0, vy: 0 });   // ยืนนิ่งอยู่นาน แล้วเพิ่งออกเดิน
    }
    b.push(s); if (b.length > 60) b.shift();
    g.delay += (Math.max(0.1, Math.min(0.55, g.gap * 1.5)) - g.delay) * 0.15;
  }
  function trackSample(g, rt) {
    var b = g.buf, n = b.length, i; while (n > 3 && b[1].t < rt - 1) { b.shift(); n--; }
    var A = b[0], Z = b[n - 1]; if (n === 1 || rt <= A.t) return A;
    if (rt >= Z.t) { var ex = Math.min(rt - Z.t, 0.14); return { x: Z.x + (Z.a === 4 ? 0 : Z.vx * ex), y: Z.y, f: Z.f, a: Z.a, vx: Z.vx, vy: Z.vy }; }
    for (i = 0; i < n - 1; i++) if (b[i + 1].t > rt) break;
    A = b[i]; var B = b[i + 1], h = Math.max(0.001, B.t - A.t), u = (rt - A.t) / h, near = u < 0.5 ? A : B;
    if (Math.abs(B.x - A.x) > 150 || Math.abs(B.y - A.y) > 160) return A;   // เกิดใหม่/วาร์ป ไม่ต้องไถ
    function cur(p, q, v, w) { var u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * h * v + (3 * u2 - 2 * u3) * q + (u3 - u2) * h * w; }
    var x = cur(A.x, B.x, A.vx, B.vx), y = A.a === 2 || B.a === 2 ? cur(A.y, B.y, A.vy, B.vy) : A.y + (B.y - A.y) * u;
    x = Math.max(Math.min(A.x, B.x) - 3, Math.min(Math.max(A.x, B.x) + 3, x)); y = Math.max(Math.min(A.y, B.y) - 70, Math.min(Math.max(A.y, B.y), y));
    return { x: x, y: y, f: near.f, a: near.a, vx: A.vx + (B.vx - A.vx) * u, vy: A.vy + (B.vy - A.vy) * u };
  }

  window.Level = { trackPush: trackPush, trackSample: trackSample, build: build, TS: TS, H: H, GY: GY, T: T, ROOM_W: ROOM_W, DOOR_X: DOOR_X, rngFrom: rngFrom, hashStr: hashStr };
})();
