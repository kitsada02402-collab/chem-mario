/* ============================================================
 * ตัวละครคน 3 มิติ + เครื่องแต่งกาย   window.Avatar
 *   Avatar.CAT                      รายการเครื่องแต่งกายทั้งหมด (หมวด → ชิ้น)
 *   Avatar.encode(o) / decode(str)  ชุดที่เลือก <-> ข้อความสั้น (เก็บในฐานข้อมูล ช่อง av)
 *   Avatar.create(str, {hi})        -> {root, update(dt, pose), setLod, dispose}
 * รูปทรงสร้างไว้ล่วงหน้า: js/human-data.js (หยาบ ใช้กับเพื่อนในด่าน) และ models/*.json (ละเอียด โหลดเมื่อใช้)
 * ============================================================ */
(function () {
  'use strict';
  var T3 = window.THREE;
  var BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'eyes'];
  var PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 4];
  var JP = { hips: [0, .86, 0], spine: [0, .98, 0], chest: [0, 1.12, 0], neck: [0, 1.345, -.012], head: [0, 1.42, -.004], armL: [.155, 1.292, -.012], foreL: [.292, 1.083, -.012], handL: [.413, .9, .006],
    thighL: [.082, .835, 0], shinL: [.092, .455, .008], footL: [.098, .085, -.012], eyes: [0, 1.5175, .0705] };
  ['arm', 'fore', 'hand', 'thigh', 'shin', 'foot'].forEach(function (n) { var a = JP[n + 'L']; JP[n + 'R'] = [-a[0], a[1], a[2]]; });
  var ZONES = ['skin', 'lip', 'eye', 'brow', 'hair', 'a', 'b', 'c', 'd', 'e', 'metal', 'sole', 'glass', 'sock', 'card'];

  /* ---------- สี ---------- */
  var SKIN = ['#f4cbb0', '#ecbd9c', '#dfa67f', '#c98c63', '#a86d48', '#7d4c32'];
  var HAIRC = ['#17130f', '#33221a', '#5a3a24', '#8a5a34', '#c79a5c', '#a2402b', '#8d8f98', '#3f5a9a', '#b3608e'];
  var BROW = [0, 26, 60, 92, 150, 120, 110, 10, 40];   // ความอ่อนของสีคิ้วตามสีผม (0 = ดำ)
  var CLOTH = ['#f4f3ee', '#1f2228', '#7d8794', '#c8ab7d', '#7a4a2c', '#b3262e', '#e07a2f', '#e9b93a', '#5d7a3a', '#1f6b4f', '#2f8f9d', '#2a5fa8', '#1e2c55', '#6a4a9c', '#c95585', '#f0b9c4'];
  var P = { plain: 0, stripe: 1, plaid: 2, denim: 3, mudmee: 4, dots: 5, knit: 6, hibiscus: 7, camo: 8, straw: 9, leather: 10, pakama: 11, quilt: 12, silk: 13, sport: 14, floral: 15 };
  // แต่ละชิ้น: [ชื่อ, ส่วนโมเดล, ลาย, สีหลักที่แนะนำ(ลำดับใน CLOTH), สีรองแบบคงที่ (หรือ null = คำนวณ), ตัวเลือก]
  var CAT = {
    hair: [['สั้น', 'h_short'], ['แสกข้าง', 'h_side'], ['เซ็ตเสย', 'h_quiff'], ['สไปกี้', 'h_spiky'], ['หยิก', 'h_curly'], ['สกินเฮด', 'h_buzz'], ['บ๊อบหน้าม้า', 'h_bob'], ['ยาวตรง', 'h_long'], ['ยาวลอน', 'h_wavy'], ['หางม้า', 'h_pony'], ['แกละ', 'h_twin'], ['ถักเปีย', 'h_braid'], ['มวยผม', 'h_bun']],
    top: [
      ['เสื้อยืด', 't_tee', 'plain', 10, null, 'sh'], ['เสื้อยืดลายทาง', 't_tee', 'stripe', 0, '#1e2c55', 'sh'], ['เชิ้ตนักเรียน', 't_shirtin', 'plain', 0, null, 'sh'],
      ['เชิ้ตลายสก๊อต', 't_long', 'plaid', 5, '#1f2228', 'lo'], ['เชิ้ตฮาวาย', 't_shirt', 'hibiscus', 11, '#f6e7c8', 'sh'], ['ฮู้ดดี้', 't_hoodie', 'plain', 6, null, 'lo'],
      ['แจ็กเก็ตยีนส์', 't_jacket', 'denim', 11, '#f4f3ee', 'lo'], ['แจ็กเก็ตหนัง', 't_jacket', 'leather', 1, '#d9d9d6', 'lo'], ['เสื้อกันหนาวนวม', 't_puffer', 'quilt', 7, null, 'lo'],
      ['เสื้อไหมพรม', 't_sweater', 'knit', 3, null, 'lo'], ['สูทผูกไท', 't_blazer', 'plain', 12, '#f7f7f4', 'lo'], ['เสื้อบาส', 't_tank', 'sport', 5, '#f4f3ee', 'nk'],
      ['เสื้อฟุตบอล', 't_tee', 'sport', 9, '#f4f3ee', 'sh'], ['หม้อห้อม', 't_mohom', 'denim', 12, null, 'sh'], ['สไบไหมไทย', 't_sabai', 'silk', 14, '#e2b45a', 'nk'],
      ['เดรสลายดอก', 't_dress', 'floral', 15, '#ffffff', 'dress']],
    bot: [
      ['ยีนส์', 'b_slim', 'denim', 11, null, 'long'], ['สแล็ก', 'b_trouser', 'plain', 1, null, 'long'], ['จ็อกเกอร์', 'b_jogger', 'plain', 2, null, 'long'], ['ขาสั้นนักเรียน', 'b_shorts', 'plain', 12, null, 'leg'],
      ['ขาสั้นกีฬา', 'b_sport', 'sport', 1, '#f4f3ee', 'leg'], ['ลายพราง', 'b_trouser', 'camo', 8, '#3d4a28', 'long'], ['กระโปรงพลีท', 'b_pleat', 'plain', 12, null, 'leg'], ['กระโปรงสก๊อต', 'b_pleat', 'plaid', 5, '#1e2c55', 'leg'],
      ['กระโปรงบาน', 'b_aline', 'floral', 14, '#ffffff', 'leg'], ['ผ้าซิ่นมัดหมี่', 'b_sinh', 'mudmee', 13, '#e2b45a', 'long2'], ['โจงกระเบน', 'b_jong', 'silk', 9, '#e2b45a', 'leg']],
    shoe: [['ผ้าใบ', 's_sneaker', 'plain', 0, '#f2f1ec'], ['หุ้มข้อ', 's_hitop', 'plain', 5, '#f2f1ec'], ['นักเรียน', 's_schoolsock', 'leather', 1, '#17181b'], ['โลฟเฟอร์', 's_loafer', 'leather', 4, '#2a1a10'], ['บูต', 's_boot', 'leather', 4, '#1d1510'], ['สตั๊ด+ถุงยาว', 's_football', 'plain', 1, '#e8e8e8'], ['รองเท้าแตะ', 's_sandal', 'leather', 4, '#4a3120']],
    hat: [['ไม่ใส่'], ['หมวกแก๊ป', 'k_cap', 'plain', 11], ['หมวกบักเก็ต', 'k_bucket', 'plain', 3], ['หมวกไหมพรม', 'k_beanie', 'knit', 5], ['หมวกฟาง', 'k_straw', 'straw', 3], ['งอบ', 'k_ngob', 'straw', 3], ['มงกุฎดอกไม้', 'k_flower', 'plain', 14, '#4d7a3c'], ['หูฟัง', 'k_phones', 'leather', 1], ['คาดศีรษะ', 'k_band', 'knit', 5], ['ฮิญาบ', 'k_hijab', 'plain', 0]],
    face: [['ไม่ใส่'], ['แว่นกลม', 'g_round'], ['แว่นเหลี่ยม', 'g_square'], ['แว่นกันแดด', 'g_sun']],
    acc: [['ไม่ใส่'], ['เป้สะพาย', 'a_backpack', 'plain', 9], ['ผ้าพันคอ', 'a_scarf', 'knit', 5], ['ผ้าขาวม้า', 'a_pakama', 'pakama', 5, '#f4f3ee'], ['กระเป๋าสะพายข้าง', 'a_bag', 'leather', 4], ['เนกไท', 'a_tie', 'stripe', 12, '#b3262e'], ['โบ', 'a_bow', 'plain', 12]]
  };
  var KEYS = ['g', 'skin', 'hair', 'hairC', 'top', 'topC', 'bot', 'botC', 'shoe', 'shoeC', 'hat', 'hatC', 'face', 'acc', 'accC'];
  var LIM = { g: 2, skin: SKIN.length, hair: CAT.hair.length, hairC: HAIRC.length, top: CAT.top.length, topC: 16, bot: CAT.bot.length, botC: 16, shoe: CAT.shoe.length, shoeC: 16, hat: CAT.hat.length, hatC: 16, face: CAT.face.length, acc: CAT.acc.length, accC: 16 };
  // ชุดสำเร็จ: ชาย 12 แบบ แล้วตามด้วยหญิง 12 แบบ (ลำดับตรงกับรูปย่อ img/sets.webp)
  var PRESETS = [
    ['นักเรียนชาย', '0,1,0,0,2,0,3,12,2,1,0,0,0,0,0'], ['ฮู้ดดี้สตรีท', '0,1,2,1,5,6,2,1,1,0,0,0,0,1,1'], ['หม้อห้อมผ้าขาวม้า', '0,3,1,0,13,12,1,12,6,4,4,3,0,3,5'], ['ไทยโจงกระเบน', '0,2,0,0,13,0,10,5,6,4,0,0,0,3,7'],
    ['นักฟุตบอล', '0,2,3,0,12,9,4,0,5,1,8,0,0,0,0'], ['นักบาส', '0,4,4,0,11,5,4,5,1,0,8,0,0,0,0'], ['สูททำงาน', '0,0,1,1,10,12,1,12,3,1,0,0,2,0,0'], ['เที่ยวทะเล', '0,2,2,1,4,11,4,3,6,4,4,3,3,0,0'],
    ['ร็อกเกอร์', '0,1,3,5,7,1,0,1,4,1,0,0,3,0,0'], ['ยีนส์วันหยุด', '0,1,4,1,6,11,1,3,0,0,1,1,0,0,0'], ['ลุยป่า', '0,3,5,0,0,8,5,8,4,4,2,8,0,1,4'], ['สายหนาวชาย', '0,0,1,2,9,3,0,12,4,4,3,12,1,2,5'],
    ['นักเรียนหญิง', '1,0,9,0,2,0,6,12,2,1,0,0,0,0,0'], ['ยีนส์วันหยุด', '1,1,8,2,6,11,0,1,0,0,0,0,1,0,0'], ['ผ้าไหมอีสาน', '1,2,12,0,14,14,9,13,6,4,0,0,0,0,0'], ['สไบโจงกระเบน', '1,1,12,0,14,9,10,5,6,4,0,0,0,0,0'],
    ['เดรสดอกไม้', '1,0,7,1,15,15,8,15,0,0,6,14,0,0,0'], ['สายหนาวหญิง', '1,1,6,2,8,7,0,12,4,4,3,5,0,2,5'], ['ฮิญาบสุภาพ', '1,2,7,0,9,3,9,12,3,4,9,15,0,4,4'], ['คาเฟ่ฮอปเปอร์', '1,1,10,3,1,0,7,5,1,0,2,3,1,0,0'],
    ['สูทกระโปรง', '1,0,6,0,10,2,6,1,3,1,0,0,2,0,0'], ['นักฟุตบอลหญิง', '1,3,9,0,12,5,4,0,5,1,8,0,0,0,0'], ['ฮู้ดดี้หวาน', '1,0,10,4,5,15,8,13,0,0,7,0,0,0,0'], ['หม้อห้อมผ้าซิ่น', '1,2,11,0,13,12,9,5,6,4,5,3,0,0,0']];

  function encode(o) { return KEYS.map(function (k) { return o[k] | 0; }).join(','); }
  function decode(s) {
    var a = String(s || '').split(','), o = {};
    KEYS.forEach(function (k, i) { var v = parseInt(a[i], 10); o[k] = v >= 0 && v < LIM[k] ? v : 0; });
    return o;
  }
  // ผู้เล่นรุ่นเก่าที่ไม่มีช่อง av (หรือค่าผิด) -> เลือกชุดจากชื่อ/uid ให้คงที่
  function fallback(seed) { var h = 0; seed = String(seed || 'x'); for (var i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0; return PRESETS[h % PRESETS.length][1]; }
  function valid(s) { return typeof s === 'string' && s.split(',').length === KEYS.length; }
  function rint(n) { return Math.floor(Math.random() * n); }
  function random(g) {
    if (g !== 0 && g !== 1) g = rint(2); var o = decode(PRESETS[rint(PRESETS.length)][1]);
    o.g = g; o.skin = rint(5); o.hair = g ? 6 + rint(7) : rint(6); o.hairC = Math.random() < .7 ? rint(3) : rint(HAIRC.length);
    do { o.top = rint(CAT.top.length); } while (!g && o.top >= 14); o.topC = Math.random() < .5 ? CAT.top[o.top][3] : rint(16);
    do { o.bot = rint(CAT.bot.length); } while (!g && o.bot >= 6 && o.bot <= 9); o.botC = Math.random() < .5 ? CAT.bot[o.bot][3] : rint(16);
    o.shoe = rint(CAT.shoe.length); o.shoeC = CAT.shoe[o.shoe][3];
    o.hat = Math.random() < .5 ? 0 : 1 + rint(8); if (!g && o.hat === 6) o.hat = 1; o.hatC = rint(16); o.face = Math.random() < .65 ? 0 : 1 + rint(3); o.acc = Math.random() < .5 ? 0 : 1 + rint(6); o.accC = rint(16);
    if (o.top === 10 && o.acc === 5) o.acc = 0;
    return encode(o);
  }
  // สลับเพศ: ปรับเฉพาะทรงผมและชุดที่เป็นของอีกเพศให้เป็นแบบใกล้เคียงกัน (เลือกเปลี่ยนเองภายหลังได้)
  function setGender(o, g) {
    if (o.g === g) return o; o.g = g;
    if (g && o.hair < 6) o.hair = [9, 8, 7, 10, 8, 6][o.hair]; else if (!g && o.hair > 5) o.hair = [0, 1, 2, 3, 4, 1, 0][o.hair - 6];
    if (!g) { if (o.hat === 9 || o.hat === 6) o.hat = 0; if (o.top === 15) { o.top = 0; } if (o.top === 14) { o.top = 13; o.topC = 0; } if (o.bot >= 6 && o.bot <= 9) o.bot = o.bot === 9 ? 10 : o.bot === 6 && o.top === 2 ? 3 : 1; if (o.bot === 1 && o.botC > 13) o.botC = 1; }
    else if (o.top === 2 && o.bot === 3) o.bot = 6;
    return o;
  }
  // สีจุดบนแผนที่/อันดับ = สีเสื้อ (ขาวจัดหรือดำจัดให้ใช้สีท่อนล่าง/หมวกแทน เพื่อให้มองเห็น)
  function dotColor(s) { var o = decode(s), c = o.topC; if (c < 2) c = o.botC; if (c < 2) c = o.accC || o.hatC || 11; return CLOTH[c < 2 ? 11 : c]; }

  /* ---------- ข้อมูลรูปทรง ---------- */
  var loBuf = null, hiCache = {}, hiWait = {};
  function readSub(buf, base, s) {
    var n = s[1], m = s[2];
    return { zone: ZONES[s[0]], n: n, m: m, p: new Uint16Array(buf, base + s[3], n * 3), no: new Int8Array(buf, base + s[4], n * 3), si: new Uint8Array(buf, base + s[5], n * 3), sw: new Uint8Array(buf, base + s[6], n * 3), ix: new Uint16Array(buf, base + s[7], m), tg: s[8] === undefined ? null : new Uint8Array(buf, base + s[8], n * 3), uv: s[9] === undefined ? null : new Uint8Array(buf, base + s[9], n * 3) };
  }
  function loPart(name) {
    if (!loBuf) { var b = atob(HUMAN.b64), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); loBuf = u.buffer; HUMAN.b64 = ''; HUMAN.c = {}; }
    return HUMAN.c[name] || (HUMAN.c[name] = (HUMAN.lo[name] || []).map(function (s) { return readSub(loBuf, 0, s); }));
  }
  function loadHi(name) {
    if (hiCache[name]) return Promise.resolve(hiCache[name]);
    return hiWait[name] || (hiWait[name] = fetch((window.MODEL_BASE || 'models/') + name + '.json?v=3d3').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (o) {
      var b = atob(o.b), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
      return (hiCache[name] = o.h.map(function (s) { return readSub(u.buffer, 0, s); }));
    }).catch(function (e) { delete hiWait[name]; throw e; }));
  }

  /* ---------- เลือกชิ้นส่วนและสีของแต่ละโซน ---------- */
  function hexv(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function shade(h, k) { var c = hexv(h); return '#' + c.map(function (v) { v = k < 0 ? v * (1 + k) : v + (255 - v) * k; return ('0' + Math.round(v).toString(16)).slice(-2); }).join(''); }
  function lum(h) { var c = hexv(h); return (c[0] * .3 + c[1] * .59 + c[2] * .11) / 255; }
  function Z(c, c2, pat, rough, metal) { return { c: c, c2: c2 || c, pat: P[pat] || 0, r: rough === undefined ? .85 : rough, m: metal || 0 }; }
  function recipe(o) {
    var L = [], skin = SKIN[o.skin], hc = HAIRC[o.hairC], top = CAT.top[o.top], bot = CAT.bot[o.bot], shoe = CAT.shoe[o.shoe], hat = CAT.hat[o.hat], face = CAT.face[o.face], acc = CAT.acc[o.acc];
    var body = { skin: Z(skin, mixc(skin, '#b3403f', o.g ? .62 : .34), null, .52), eye: Z('#3a2416', '#fbf8f4', null, .06), brow: Z(shade(hc, -.25), null, null, .8) };
    body.skin.kind = o.g ? 23 : 20; body.eye.kind = 21; body.lip = body.skin; body.skin.w = BROW[o.hairC];
    function add(part, z, opt) { L.push({ part: part, z: z, opt: opt || {} }); }
    add(o.g ? 'head_f' : 'head_m', body);
    var hijab = o.hat === 9, tk = top[5];
    if (!hijab) { var hz = Z(hc, shade(hc, .16), null, .42); hz.kind = o.hair === 5 ? 24 : 22; var cz = Z(hc, null, null, .5); cz.kind = 25; add(CAT.hair[o.hair][1], { hair: hz, card: cz, c: Z(CLOTH[o.accC > 1 ? o.accC : 5], null, null, .7) }, { hat: o.hat }); }
    // แขน/มือ/ลำตัว
    if (tk === 'lo') add('hand', body, { cutArm: 0 }); else { add('arm', body); add('hand', body); }
    if (tk === 'nk') add('torso', body);
    var tc = CLOTH[o.topC], dk = lum(tc) < .16, tc2 = top[4] || shade(tc, dk ? .16 : -.16), silk = top[2] === 'silk', lea = top[2] === 'leather';
    var tz = { a: Z(tc, top[4] || shade(tc, dk ? .25 : -.35), top[2], silk ? .38 : lea ? .36 : top[2] === 'quilt' ? .5 : .88), b: Z(tc2, null, null, .86), c: Z(shade(tc, dk ? .5 : -.45), null, null, .5), d: Z(shade(tc, dk ? .10 : -.18), null, null, .7), metal: Z('#c9a24a', null, null, .28, 1) };
    var p = top[1];
    if (p === 't_shirt' || p === 't_shirtin' || p === 't_long') { tz.b = Z(tc, tz.a.c2, top[2], .86); tz.c = Z(lum(tc) > .7 ? '#e9e4d8' : '#2b2b2e', null, null, .35); }
    if (p === 't_tee' && top[2] === 'plain') tz.b = Z(shade(tc, dk ? .08 : -.08), null, 'knit', .9);
    if (p === 't_jacket') { tz.c = lea ? Z('#26262a', null, 'knit', .9) : Z(tc, shade(tc, -.35), 'denim', .9); }
    if (p === 't_hoodie') { tz.b = Z(shade(tc, dk ? .06 : -.10), null, 'knit', .95); tz.c = Z('#f0eee8', null, null, .8); }
    if (p === 't_sweater') tz.b = Z(tc, shade(tc, -.3), 'knit', .95);
    if (p === 't_blazer') tz.c = Z(o.topC === 5 ? '#1e2c55' : '#9c2230', '#e8d9b0', 'stripe', .5);
    if (p === 't_sabai') { tz.b = Z(shade(tc, -.12), '#e2b45a', 'silk', .4); tz.a.c2 = '#e2b45a'; }
    if (p === 't_mohom') { tz.b = Z(shade(tc, -.12), null, 'denim', .9); tz.c = Z('#e8e2d2', null, null, .8); }
    if (p === 't_dress') { tz.b = Z(shade(tc, -.3), null, null, .6); tz.a = Z(tc, '#ffffff', 'floral', .8); }
    if (p === 't_puffer') { tz.metal = Z('#8d9299', null, null, .3, 1); }
    if (p === 't_puffer' || p === 't_jacket') tz.metal.pat = 0;
    add(p, tz);
    var dressOn = tk === 'dress';
    if (!dressOn) {
      var bc = CLOTH[o.botC], bd = lum(bc) < .16;
      add(bot[1], { a: Z(bc, bot[4] || shade(bc, bd ? .22 : -.35), bot[2], bot[2] === 'silk' || bot[2] === 'mudmee' ? .42 : .88), b: bot[1] === 'b_trouser' || bot[1] === 'b_shorts' ? Z('#1c1714', null, 'leather', .4) : Z(shade(bc, bd ? .08 : -.12), null, bot[2] === 'denim' ? 'denim' : 'knit', .85), metal: Z('#b9bcc2', null, null, .25, 1) });
    }
    var bk = dressOn ? 'leg' : bot[5], tall = shoe[1] === 's_boot' ? .24 : shoe[1] === 's_football' ? .36 : .07;
    if (bk === 'leg') add('leg', body, { minY: shoe[1] === 's_sandal' ? .15 : tall, maxY: dressOn ? .58 : ({ b_shorts: .62, b_sport: .68, b_pleat: .58, b_aline: .60, b_jong: .50 }[bot[1]] || .4) });
    if (bk === 'long2') add('leg', body, { minY: .07, maxY: .34 });
    if (shoe[1] === 's_sandal') { add('foot', body); }
    var sc = CLOTH[o.shoeC];
    add(shoe[1], { a: Z(sc, shade(sc, -.3), shoe[2] === 'leather' ? 'leather' : null, shoe[2] === 'leather' ? .33 : .7), b: Z(shoe[4], null, null, .75), c: Z(lum(sc) > .6 ? '#2a5fa8' : '#f4f3ee', null, null, .75), sock: Z(shoe[1] === 's_football' ? CLOTH[o.topC] : '#f3f2ee', shoe[1] === 's_football' ? null : null, shoe[1] === 's_football' ? null : 'knit', .95) });
    if (hat[1]) {
      var kc = CLOTH[o.hatC], straw = hat[2] === 'straw'; if (straw) kc = mixc('#d9b878', kc, .12);
      add(hat[1], { a: Z(kc, shade(kc, -.35), hat[2], hat[2] === 'leather' ? .4 : .88), b: Z(hat[4] || (straw ? CLOTH[o.hatC === 3 ? 4 : o.hatC] : shade(kc, lum(kc) < .2 ? .22 : -.22)), null, hat[2] === 'knit' ? 'knit' : null, .85) });
    }
    if (face[1]) add(face[1], { a: Z(o.face === 1 ? '#6b4a1e' : '#17181a', null, null, .22, o.face === 1 ? .8 : 0), glass: Z('#0c1014', null, null, .05, .2) });
    if (acc[1]) {
      var ac = CLOTH[o.accC];
      add(acc[1], { a: Z(ac, acc[4] || shade(ac, lum(ac) < .16 ? .25 : -.35), acc[2], acc[2] === 'leather' ? .4 : .88), b: Z(shade(ac, -.3), null, null, .8), metal: Z('#aeb2b8', null, null, .3, 1) }, { push: acc[1] === 'a_pakama' || acc[1] === 'a_backpack' || acc[1] === 'a_bag' ? (tk === 'lo' ? .012 : 0) : 0, fz: acc[1] === 'a_scarf' ? (p === 't_puffer' ? .045 : tk === 'lo' ? .022 : 0) : 0 });
    }
    return L;
  }
  function mixc(a, b, t) { var p = hexv(a), q = hexv(b); return '#' + p.map(function (v, i) { return ('0' + Math.round(v + (q[i] - v) * t).toString(16)).slice(-2); }).join(''); }

  /* ---------- รูปร่างชาย/หญิง: ปรับจุดยอดและข้อต่อด้วยฟังก์ชันเดียวกัน ---------- */
  function ss(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  // แขนผู้หญิงเรียวลง (หดเข้าหาแกนแขนก่อนปรับรูปร่าง)
  var AP = [JP.armL, JP.foreL, JP.handL, [.472, .806, .018]];
  function slimArm(p) {
    var sg = p[0] < 0 ? -1 : 1, x = p[0] * sg, b = 9, cx = 0, cy = 0, cz = 0; if (x < .16) return;
    for (var i = 0; i < 3; i++) { var a = AP[i], c = AP[i + 1], dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2], h = Math.max(0, Math.min(1, ((x - a[0]) * dx + (p[1] - a[1]) * dy + (p[2] - a[2]) * dz) / (dx * dx + dy * dy + dz * dz))), qx = a[0] + dx * h, qy = a[1] + dy * h, qz = a[2] + dz * h, d = (x - qx) * (x - qx) + (p[1] - qy) * (p[1] - qy) + (p[2] - qz) * (p[2] - qz); if (d < b) { b = d; cx = qx; cy = qy; cz = qz; } }
    var k = .87 + .13 * (1 - ss(.16, .22, x)); p[0] = sg * (cx + (x - cx) * k); p[1] = cy + (p[1] - cy) * k; p[2] = cz + (p[2] - cz) * k;
  }
  function bodyShape(g, p) {
    var x = p[0], y = p[1], z = p[2];
    if (g) {
      var arm = ss(.14, .20, Math.abs(x)) * ss(.86, .90, y) ;
      var sx = 1 - .15 * ss(1.10, 1.26, y) * (1 - ss(1.30, 1.36, y)) - .13 * Math.exp(-Math.pow((y - 1.06) / .075, 2)) + .05 * Math.exp(-Math.pow((y - .86) / .09, 2)) * (Math.abs(x) < .24 ? 1 : 0);
      if (y > 1.36) sx = 1;
      if (arm > 0) { var ax = Math.sign(x); x = x * sx * (1 - arm) + arm * (ax * .155 * .80 + (x - ax * .155)); } else x *= sx;
      if (y > 1.12 && y < 1.30 && z > 0 && Math.abs(x) < .16) { var b = Math.exp(-Math.pow((y - 1.205) / .042, 2)) * Math.exp(-Math.pow((Math.abs(x) - .058) / .046, 2)); z += .020 * b * Math.min(1, z / .05); }
      if (y > .9 && y < 1.2) z *= 1 - .06 * Math.exp(-Math.pow((y - 1.06) / .07, 2));
    } else {
      if (y > .5 && y < 1.06 && Math.abs(x) < .26) x *= 1 - .05 * ss(.5, .8, y) * (1 - ss(.96, 1.06, y));
      if (y > 1.10 && y < 1.36) { var k = ss(1.10, 1.24, y) * (1 - ss(1.315, 1.36, y)) * -.03; if (Math.abs(x) < .2) x *= 1 + k; } if (Math.abs(x) >= .2 && y > .75) x -= Math.sign(x) * .006;
    }
    p[0] = x; p[2] = z; return p;
  }

  /* ---------- วัสดุ: สีและลายผ้าคำนวณในเชดเดอร์จากพิกัดท่าพัก ---------- */
  var mats = {};
  function material(hi) {
    var key = hi ? 'hi' : 'lo'; if (mats[key]) return mats[key];
    var m = new T3.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: hi ? T3.DoubleSide : T3.FrontSide }); if (hi) { m.alphaToCoverage = true; m.shadowSide = T3.FrontSide; }
    m.onBeforeCompile = function (s) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aA; attribute vec3 aB; attribute vec4 aM; varying vec3 vA; varying vec3 vB; varying vec4 vM; varying vec3 vR; varying vec3 vT;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvT=aB*2.-1.;\n#ifdef USE_SKINNING\n vT=vec3(skinMatrix*vec4(vT,0.));\n#endif\nvT=normalMatrix*vT; vA=aA*aA; vB=aB*aB; vM=vec4(aM.x*255.,aM.y,aM.z,aM.w); vR=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vA; varying vec3 vB; varying vec4 vM; varying vec3 vR; varying vec3 vT;\n' + (hi ? '#define HI 1\n' : '') + PAT)
        .replace('#include <color_fragment>', 'float pid=floor(vM.x+.5); float gR=vM.y, gM=vM.z, gH=0.; vec3 gE=vec3(0.); gA=1.; vec3 col=cloth(pid,vA,vB,vR,gR,gM,gH,gE); diffuseColor.rgb=col; if(pid>23.5){ diffuseColor.a=gA; if(gA<.08) discard; }')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
        .replace('#include <normal_fragment_maps>', hi ? 'vec3 dpx=dFdx(-vViewPosition), dpy=dFdy(-vViewPosition); float hx=dFdx(gH), hy=dFdy(gH); vec3 r1=cross(dpy,normal), r2=cross(normal,dpx); float dt_=dot(dpx,r1); vec3 gr=sign(dt_)*(hx*r1+hy*r2); normal=normalize(abs(dt_)*normal-gr);' : '')
        .replace('#include <emissivemap_fragment>', [
          'totalEmissiveRadiance+=gE; { vec3 V=normalize(vViewPosition); float fr=pow(1.-abs(dot(V,normal)),3.);',
          'bool sk=(pid>19.5&&pid<20.5)||(pid>22.5&&pid<23.5), hr=(pid>21.5&&pid<22.5)||pid>24.5;',
          '#if NUM_DIR_LIGHTS > 0',
          ' vec3 Ld=directionalLights[0].direction, Lc=directionalLights[0].color;',
          // ผิว: แสงซึมใต้ผิวบริเวณรอยต่อเงา
          ' if(sk){ float nl=dot(normal,Ld); totalEmissiveRadiance+=col*vec3(1.,.30,.16)*Lc*.055*exp(-pow((nl-.02)/.26,2.)); }',
          // ผม: ประกายตามแนวเส้น (Kajiya-Kay) สองชั้น
          ' if(hr){ vec3 T_=normalize(vT-normal*dot(vT,normal)+vec3(1e-3,2e-3,0.)+normal*(gH*45.-.05)); vec3 Hv=normalize(Ld+V); float th=dot(T_,Hv), sn=sqrt(max(0.,1.-th*th)); float th2=dot(normalize(T_+normal*.16),Hv), sn2=sqrt(max(0.,1.-th2*th2)); float w=smoothstep(-.25,.55,dot(normal,Ld)); totalEmissiveRadiance+=Lc*w*(vec3(.022)*pow(sn,110.)+(vA*1.1+.010)*.20*pow(sn2,22.)); }',
          '#endif',
          ' if(sk) totalEmissiveRadiance+=col*vec3(.30,.10,.06)*(fr*.8+.08); else if(pid<19.5&&gR>.6) totalEmissiveRadiance+=vA*fr*.10; }'].join('\n'));
    };
    m.customProgramCacheKey = function () { return 'av16' + key; };
    mats[key] = m; return m;
  }
  var PAT = [
    'float gA=1.;',
    'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}',
    'float bd(float x,float w){float a=abs(fract(x)-.5);float e=fwidth(x)*.75;return 1.-smoothstep(w*.5-e,w*.5+e,a);}',
    'vec3 cloth(float id,vec3 A,vec3 B,vec3 r,inout float R,inout float M,inout float H,inout vec3 E){',
    ' vec3 B1=sqrt(max(B,0.))*2.; float ax=abs(r.x); bool arm=ax>.185&&r.y>.85; vec2 u=arm?vec2(atan(r.z+.012,(ax-.155)*.82+(r.y-1.292)*.57)*.045,((ax-.155)*.57-(r.y-1.292)*.82)):vec2(atan(r.x,r.z)*.125,r.y); vec3 c=A;',
    // ผิวหน้า: แก้ม ริมฝีปาก คิ้วเป็นเส้น ไรผม ไรเครา รอยพับตา (F=1 หญิง)
    ' if((id>19.5&&id<20.5)||(id>22.5&&id<23.5)){ float F=step(22.5,id); vec3 q=vec3(abs(r.x),r.y,r.z);',
    '  if(r.y>1.36){',
    '   vec3 e1=(q-vec3(.046,1.484,.060))/vec3(.024,.018,.05); float ck=exp(-dot(e1,e1)); vec3 e2=(q-vec3(0.,1.484,.112))/vec3(.013,.011,.02); float ns=exp(-dot(e2,e2)); vec3 e3=(q-vec3(.082,1.508,-.014))/vec3(.012,.030,.02); float er=exp(-dot(e3,e3));',
    '   c*=mix(vec3(1.),vec3(1.03,.74,.69),ck*mix(.26,.52,F)+ns*.20+er*.40);',
    '   c*=1.+.035*(vn(r.xy*70.)-.5)+.03*(vn(r.xy*240.+9.)-.5);',
    // เบ้าตาและรอยพับ
    '   if(r.z>.03){ vec2 ed=vec2(q.x-.0325,r.y-1.5175); float x=ed.x; float up=mix(.0066-25.*x*x+.075*x,.0079-27.*x*x+.10*x,F), lo=mix(-.0052+17.*x*x+.06*x,-.0060+19.*x*x+.085*x,F);',
    '    float so=exp(-dot(ed/vec2(.024,.0135),ed/vec2(.024,.0135))); c*=mix(vec3(1.),vec3(.86,.76,.73),so*.55); float in_=smoothstep(.0205,.0165,abs(x));',
    '    float cr=ed.y-up-mix(.0030,.0036,F); c*=1.-.42*exp(-pow(cr/.0009,2.))*in_; float ln=ed.y-up; c*=1.-mix(.35,.72,F)*exp(-pow(max(ln,0.)/.0009,2.))*step(-.0004,ln)*in_; float ll=lo-ed.y; c*=1.-.22*exp(-pow(max(ll,0.)/.0010,2.))*step(0.,ll)*in_;',
    // คิ้ว: เส้นขนเฉียงขึ้นด้านนอก
    '    float bx=(q.x-.0125)/.0425; if(bx>-.1&&bx<1.1){ float by=mix(1.5372+.0105*bx-.0105*bx*bx,1.5405+.0150*bx-.0165*bx*bx,F); float bh=mix(.0046,.0032,F)*(1.-.62*smoothstep(.35,1.,bx))*smoothstep(-.08,.10,bx); float dy=(r.y-by)/bh; float st=vn(vec2((q.x*.75-(r.y-by)*1.15)*1500.,(q.x*.6+r.y)*190.)); float m=smoothstep(1.15,.35,abs(dy)+.55*(st-.45))*smoothstep(1.06,.88,bx); vec3 bc=mix(vec3(.011,.008,.006),vec3(.20,.105,.045),vM.w); c=mix(c,bc,m*mix(.90,.84,F)); }',
    '   }',
    // ริมฝีปาก
    '   { float lx=q.x, ft=1.-lx*lx/(.0222*.0222); if(ft>0.&&r.z>.06){ float s=sqrt(ft), md=1.4522+4.2*lx*lx; float up=md+mix(.0052,.0068,F)*s-.0016*exp(-lx*lx/.000010); float lo=md-mix(.0060,.0080,F)*s; float w=.0010; float lm=smoothstep(up+w,up-w,r.y)*smoothstep(lo-w,lo+w,r.y); vec3 lc=B*(.90+.20*vn(vec2(r.x*900.,r.y*60.))); c=mix(c,lc,lm*mix(.72,.92,F)); c*=1.-.70*exp(-pow((r.y-md)/.0008,2.))*smoothstep(0.,.18,ft); R=mix(R,mix(.42,.30,F),lm); } }',
    // รูจมูก ใต้คาง
    '   { vec3 n1=(q-vec3(.0055,1.4748,.1005))/vec3(.0040,.0026,.007); c*=1.-.62*exp(-dot(n1,n1)); }',
    // ไรเคราจาง ๆ (ชาย)
    '   if(F<.5){ float bd1=smoothstep(1.478,1.455,r.y)*smoothstep(1.395,1.425,r.y)*smoothstep(-.005,.03,r.z)*(1.-smoothstep(.015,.0,abs(r.y-1.452)+max(0.,q.x-.018)*2.)*.7); float ms=exp(-pow((r.y-1.4655)/.0050,2.))*smoothstep(.026,.016,q.x)*step(.07,r.z); float g=vn(r.xy*1100.)*.6+.4; c=mix(c,c*vec3(.72,.74,.76),clamp(bd1*.42+ms*.42,0.,.6)*g); }',
    // ไรผม: หนังศีรษะเข้มขึ้นนุ่ม ๆ ใต้แนวผม
    '   { vec3 hv=(r-vec3(0.,1.485,.105))/vec3(.080,.108,.118); float v=length(hv); float hm=smoothstep(1.00,1.13,v)*max(smoothstep(1.548,1.566,r.y),smoothstep(-.030,-.045,r.z)*smoothstep(1.44,1.47,r.y)); vec3 bc=mix(vec3(.014,.010,.008),vec3(.17,.10,.05),vM.w); c=mix(c,bc,hm*(.62+.25*vn(vec2(atan(r.x,r.z)*160.,r.y*240.)))); }',
    '  }',
    '  float kn=0.; if(r.y<.86&&ax>.42) kn=smoothstep(.86,.83,r.y); c=mix(c,c*vec3(1.03,.80,.74),kn*.6);',
    '  #ifdef HI\n  H=(vn(r.xy*1300.)+vn(r.zy*1300.))*.000016; R+=.08*vn(r.xy*160.)-.04;\n  #endif\n  return c; }',
    // ตา: ม่านตามีลายรัศมี ขอบเข้ม เงาเปลือกตา เส้นเลือดฝอยจาง
    ' if(id>20.5&&id<21.5){ vec2 d=vec2(abs(r.x)-.0322,r.y-1.5172); float l=length(d); float w=fwidth(l)*.8+.00015; float an=atan(d.y,d.x); float fb=vn(vec2(an*11.,l*260.))*.6+vn(vec2(an*26.,l*120.))*.4; vec3 iris=A*(1.1+2.6*smoothstep(.0028,.0070,l))*(.55+.95*fb); iris=mix(iris,iris*vec3(1.7,1.35,1.),smoothstep(.0050,.0033,l)*.6); iris=mix(iris,A*.16,smoothstep(.0066,.0082,l));',
    '  vec3 wh=B*(.86-.26*smoothstep(.009,.0165,l)); wh=mix(wh,wh*vec3(1.,.80,.76),smoothstep(.010,.0165,abs(d.x))*.55); c=mix(iris,wh,smoothstep(.0080-w,.0083+w,l)); c=mix(vec3(.004),c,smoothstep(.0033-w,.0035+w,l)); vec2 k=vec2(r.x-sign(r.x)*.0322+.0024,r.y-1.5202); float g=1.-smoothstep(.0013-w,.0013+w,length(k)); float g2=1.-smoothstep(.0007-w,.0007+w,length(k-vec2(.0046,-.0062))); float sh=smoothstep(1.5262,1.5185,r.y); c*=.42+.58*sh; E=vec3(g*.95+g2*.28); return c; }',
    // ผม: เส้นตามแนวช่อจริง (vT = ทิศเส้น)
    ' if(id>23.5&&id<24.5){ float n=vn(r.xy*900.)*.5+vn(r.zy*900.)*.5; c=A*(.62+.55*n); R=.92; H=n*.00025; vec3 hv=(r-vec3(0.,1.485,.105))/vec3(.080,.1004,.118); gA=r.z>-.03?smoothstep(1.02,1.12,length(hv)+(n-.5)*.10):1.; return c; }',
    // แผ่นเส้นผม: vM.y = ขวาง vM.z = ตามยาว vM.w = สุ่มต่อแผ่น  ปลายและขอบแตกเป็นเส้น
    ' if(id>24.5){ float cu=vM.y, cv=vM.z, rd=vM.w; float e=1.-abs(cu*2.-1.); float k=cu*13.+rd*197.; float far=smoothstep(.55,1.8,fwidth(k)); float s1=vn(vec2(k,cv*2.2+rd*31.)), s2=vn(vec2(k*2.9+7.,cv*3.5)); float s=mix(s1*.62+s2*.38,.5,far); float th=max(max(smoothstep(.42,.0,e)*.80,smoothstep(.50,1.02,cv)*.86),smoothstep(.10,.0,cv)*.85); float w=mix(.09,.35,far); gA=smoothstep(th-w,th+w,s+.10);',
    '  c=A*(.42+.95*s)*(.80+.40*rd)*(1.+.18*cv); R=.50+.15*s; H=0.; float ao=smoothstep(1.38,1.58,r.y); c*=.80+.20*ao; return c; }',
    ' if(id>21.5){ vec3 T_=normalize(B1-1.); vec3 C_=r-vec3(0.,1.553,-.014); vec3 N_=normalize(vec3(C_.x,min(C_.y,.09)*.8,C_.z)+1e-5); vec3 S_=normalize(cross(N_,T_)+1e-5); float a=dot(C_,S_), b=dot(C_,T_); float fq=1./max(fwidth(a),1e-5); float s=vn(vec2(a*900.,b*16.))*smoothstep(700.,2200.,fq)*.5+vn(vec2(a*330.,b*9.))*.5+.25*(1.-smoothstep(700.,2200.,fq)); c=A*(.40+.62*s); H=s*.00040; R=.46+.18*s; float ao=smoothstep(1.40,1.60,r.y); c*=.78+.22*ao; return c; }',
    ' float fw=fwidth(u.x)+fwidth(u.y); float near=1.-smoothstep(.0004,.0011,fw);',
    ' if(id<.5){}',
    ' else if(id<1.5){ c=mix(A,B,bd(u.y*(arm?26.:26.),.42)); }',
    ' else if(id<2.5){ float a=bd(u.x*13.,.46),b=bd(u.y*13.,.46),l1=bd(u.x*13.+.5,.07),l2=bd(u.y*13.+.5,.07); c=mix(A,B,(a+b)*.5); c=mix(c,vec3(.85,.80,.62),max(l1,l2)*.75); }',
    ' else if(id<3.5){ float n=vn(u*vec2(900.,900.)); float t=sin((u.x+u.y)*2600.)*near; c=mix(A,A*.72+.02,.35*n); float fade=arm?.25:exp(-pow((r.y-.62)/.13,2.))+.5*exp(-pow((r.y-1.12)/.09,2.)); c=mix(c,A*1.45+.05,fade*.42*(.6+.4*vn(u*30.))); c*=.93+.07*t; H=t*.00006; }',
    ' else if(id<4.5){ vec2 g=vec2(u.x*22.,u.y*22.); vec2 f=abs(fract(g)-.5); float d=f.x+f.y; float z=bd(d*3.2,.42); c=mix(A,B,z*.72); c=mix(c,vec3(.80,.18,.16),step(d,.13)*.9); float bnd=smoothstep(.275,.270,r.y); vec3 hb=mix(B,A*.6,bd(u.x*40.+floor(r.y*60.)*.5,.5)); hb=mix(hb,vec3(.55,.08,.10),bd(r.y*24.,.3)); c=mix(c,hb,bnd); float wb=smoothstep(.835,.838,r.y); c=mix(c,A*.45,wb); M=.12;  }',
    ' else if(id<5.5){ vec2 g=u*26.; vec2 f=fract(g)-.5; c=mix(A,B,1.-smoothstep(.20,.24,length(f))); }',
    ' else if(id<6.5){ float k=u.x*210.; float rib=sin(k*3.1416*.55); c=A*(.86+.14*rib); H=rib*.0007+sin(u.y*900.+abs(sin(k))*2.)*.00025; }',
    ' else if(id<7.5){ c=A; for(int i=0;i<2;i++){ vec2 g=u*(i==0?11.:15.)+float(i)*.37; vec2 ic=floor(g), f=fract(g)-.5-(vec2(h21(ic),h21(ic+3.))-.5)*.35; float an=atan(f.y,f.x)+h21(ic+7.)*6.28; float l=length(f); float pt=.27+.09*cos(an*5.); float w=fwidth(l)+.004; vec3 fc=i==0?B:mix(vec3(.85,.16,.18),vec3(.95,.55,.12),h21(ic+1.)); if(i==1&&h21(ic+9.)<.45) continue; c=mix(c,fc*(.75+.5*l/.3),1.-smoothstep(pt-w,pt+w,l)); c=mix(c,vec3(.95,.72,.15),1.-smoothstep(.05,.06+w,l)); } }',
    ' else if(id<8.5){ float a=vn(u*22.)+.5*vn(u*50.),b=vn(u*20.+7.)+.5*vn(u*46.+3.); c=mix(A,B,smoothstep(.80,.84,a)); c=mix(c,vec3(.22,.15,.08),smoothstep(.92,.96,b)); c=mix(c,A*1.7+.03,smoothstep(.42,.38,b)); }',
    ' else if(id<9.5){ float an=atan(r.x,r.z+.012), l=length(r.xz+vec2(0.,.012)); float a=sin(an*90.+floor(l*230.+r.y*160.)*3.14159), b=sin((l*230.+r.y*160.)*6.2832); c=A*(.80+.13*a+.13*b); c=mix(c,B,.15*vn(vec2(an*20.,l*90.))); H=(a*.5+b)*.0004; R=.72; }',
    ' else if(id<10.5){ float n=vn(u*260.)*.6+vn(u*520.)*.4; c=A*(.86+.22*n); H=n*.0005; R+=.18*n; }',
    ' else if(id<11.5){ float a=bd(u.x*24.,.5),b=bd(u.y*24.,.5); c=mix(B,A,(a+b)*.5); c=mix(c,vec3(.03,.05,.14),max(bd(u.x*24.+.5,.12),bd(u.y*24.+.5,.12))*.7); }',
    ' else if(id<12.5){ c=A*(.94+.08*vn(u*60.)); H=vn(u*vec2(60.,90.))*.0012; }',
    ' else if(id<13.5){ vec2 g=vec2(u.x*17.,u.y*17.); vec2 f=abs(fract(g)-.5); float d=f.x+f.y; float di=smoothstep(.15,.13,d)+bd(d*2.6,.13); c=mix(A,B,clamp(di,0.,1.)*.62); M=.18; R=.36+.12*vn(u*vec2(40.,600.)); c*=.92+.12*vn(vec2(u.x*700.,u.y*30.));  }',
    ' else if(id<14.5){ float side=smoothstep(.0008,.0,abs(ax-(r.y>.95?.128:.150))-.011); if(!arm&&ax>.09&&abs(r.z+.004)<.075) c=mix(c,B,side); if(arm) c=mix(c,B,bd((u.y-.085)*18.+.5,.32)*step(.07,u.y)*step(u.y,.13)); vec2 g=u*420.; H=(sin(g.x)*sin(g.y))*.00018*near; if(r.y>1.02&&r.y<1.2&&abs(r.x)<.075){ vec2 d=vec2(r.x*(r.z>0.?1.:-1.),r.y-1.115); float s=0.; vec2 q=vec2(abs(d.x),d.y); float w=.0105; float one=step(abs(d.x+.026),w)*step(abs(d.y),.058)+step(abs(d.x+.036),.014)*step(abs(d.y-.044-(d.x+.036)*.5),.010); vec2 e=(d-vec2(.026,0.))/vec2(.030,.058); float o=length(e); one+=step(o,1.)*step(.58,length((d-vec2(.026,0.))/vec2(.030,.058)*vec2(1.12,1.))); c=mix(c,B,clamp(one,0.,1.)); } }',
    ' else { c=A; for(int i=0;i<2;i++){ vec2 g=u*(i==0?17.:27.)+float(i)*.53; vec2 ic=floor(g), f=fract(g)-.5-(vec2(h21(ic),h21(ic+3.))-.5)*.5; float an=atan(f.y,f.x)+h21(ic+7.)*6.28; float l=length(f); float pt=(i==0?.19:.15)+.06*cos(an*5.); float w=fwidth(l)+.004; if(h21(ic+9.)<.25) continue; vec3 fc=mix(B,vec3(.78,.15,.24),step(.6,h21(ic+2.))); c=mix(c,fc,1.-smoothstep(pt-w,pt+w,l)); c=mix(c,vec3(.95,.70,.15),1.-smoothstep(.045,.05+w,l)); } }',
    ' #ifdef HI\n if(M<.5&&id!=9.&&id!=10.&&R>.45){ c*=.95+.10*vn(u*380.)*near+.05*(1.-near); H+=vn(u*260.)*.00010*near; }\n #endif',
    ' float ao=1.; if(r.y>1.15&&r.y<1.36){ ao=mix(1.,.80,smoothstep(.05,.0,abs(ax-.19))*smoothstep(1.24,1.16,r.y)); } if(vM.w>.5&&r.y>.3&&r.y<.84&&ax<.05) ao*=mix(1.,.62,smoothstep(.045,.0,ax)*smoothstep(.62,.80,r.y)); c*=ao;',
    ' return c; }'
  ].join('\n');

  /* ---------- รวมชิ้นส่วนเป็นเรขาคณิตเดียว (วาดครั้งเดียวต่อคน) ---------- */
  function buildGeometry(o, get) {
    var L = recipe(o), boots = CAT.shoe[o.shoe][1] === 's_boot', untuck = CAT.top[o.top][1] !== 't_shirtin' && CAT.top[o.top][1] !== 't_sabai', subs = [], nv = 0, ni = 0;
    L.forEach(function (it) { (get(it.part) || []).forEach(function (s) { var z = it.z[s.zone]; if (!z || (untuck && it.part.charAt(0) === 'b' && it.part !== 'b_jogger' && s.zone !== 'a')) return; subs.push({ s: s, z: z, opt: it.opt, part: it.part }); nv += s.n; ni += s.m; }); });
    var pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), A = new Uint8Array(nv * 3), B = new Uint8Array(nv * 3), M = new Uint8Array(nv * 4), ix = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    var vo = 0, io = 0, t = [0, 0, 0];
    function rt(h) { return hexv(h).map(function (v) { v /= 255; v = v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); return Math.round(Math.sqrt(v) * 255); }); }
    subs.forEach(function (e) {
      var s = e.s, n = s.n, a = rt(e.z.c), b = rt(e.z.c2), id = e.z.kind || e.z.pat, r = Math.round(e.z.r * 255), m = Math.round(e.z.m * 255), isHair = e.z.kind === 22 || e.z.kind >= 24, hatId = e.opt.hat || 0, pants = /^b_(slim|trouser|jogger|shorts|sport|jong)/.test(e.part);
      for (var i = 0; i < n; i++) {
        t[0] = s.p[i] / 65535 * 2 - 1; t[1] = s.p[n + i] / 65535 * 2 - .1; t[2] = s.p[2 * n + i] / 65535 * 2 - 1;
        var nx = s.no[i], ny = s.no[n + i], nz = s.no[2 * n + i];
        if (isHair && hatId) {   // ผมใต้หมวก: กดให้แนบศีรษะ ไม่ทะลุหมวก
          var lim = hatId === 1 ? 1.570 : hatId === 2 || hatId === 4 ? 1.585 : hatId === 3 ? 1.565 : hatId === 5 ? 1.565 : 9;
          if (t[1] > lim - .02) { var k = ss(lim - .02, lim + .012, t[1]), dx = t[0] / .0885, dy = (t[1] - 1.558) / .1035, dz = (t[2] + .012) / .1065, l = Math.sqrt(dx * dx + dy * dy + dz * dz); if (l > 1) { var f = 1 + (1 / l - 1) * k; t[0] = dx * f * .0885; t[1] = 1.558 + dy * f * .1035; t[2] = dz * f * .1065 - .012; } }
        }
        if (isHair && hatId === 8) { var kb = 1 - ss(.010, .034, Math.abs(t[1] - 1.592)), bx = t[0] / .0872, bz = (t[2] + .012) / .1052, bl = Math.sqrt(bx * bx + bz * bz); if (kb > 0 && bl > 1) { bl = 1 + (1 / bl - 1) * kb; t[0] *= bl; t[2] = (t[2] + .012) * bl - .012; } }   // รัดผมใต้ผ้าคาด
        if (e.opt.push) { t[0] += nx / 127 * e.opt.push; t[2] += nz / 127 * e.opt.push; }
        if (e.opt.fz) { if (t[1] > 1.28) { t[0] *= 1 + e.opt.fz * 6; t[2] = -.012 + (t[2] + .012) * (1 + e.opt.fz * 6); t[1] += e.opt.fz * .35; } else if (t[2] > .04) t[2] += e.opt.fz; }
        if (boots && t[1] < .33 && /b_(slim|trouser|jogger)/.test(e.part)) { var bi = 1 - .34 * ss(.33, .26, t[1]), axx = t[0] > 0 ? .095 : -.095; t[0] = axx + (t[0] - axx) * bi; t[2] = -.006 + (t[2] + .006) * bi; }
        if (untuck && e.part.charAt(0) === 'b' && t[1] > .74) { var ti = 1 - .13 * ss(.74, .82, t[1]); t[0] *= ti; t[2] *= ti; }
        bodyShape(o.g, t);
        if (o.g && (e.part === 'arm' || e.part === 'hand')) slimArm(t);
        var q = vo + i, p3 = q * 3, p4 = q * 4;
        pos[p3] = t[0]; pos[p3 + 1] = t[1]; pos[p3 + 2] = t[2];
        nor[p4] = nx; nor[p4 + 1] = ny; nor[p4 + 2] = nz;
        si[p4] = s.si[i]; si[p4 + 1] = s.si[n + i]; si[p4 + 2] = s.si[2 * n + i]; sw[p4] = s.sw[i]; sw[p4 + 1] = s.sw[n + i]; sw[p4 + 2] = s.sw[2 * n + i];
        A[p3] = a[0]; A[p3 + 1] = a[1]; A[p3 + 2] = a[2]; B[p3] = b[0]; B[p3 + 1] = b[1]; B[p3 + 2] = b[2];
        M[p4] = id; M[p4 + 1] = r; M[p4 + 2] = m; M[p4 + 3] = e.z.w !== undefined ? e.z.w : pants ? 255 : 0; if (isHair && s.tg) { B[p3] = s.tg[i]; B[p3 + 1] = s.tg[n + i]; B[p3 + 2] = s.tg[2 * n + i]; if (s.uv) { M[p4 + 1] = s.uv[i]; M[p4 + 2] = s.uv[n + i]; M[p4 + 3] = s.uv[2 * n + i]; } }
      }
      var mt = s.m / 3, my = e.opt.minY;
      for (i = 0; i < mt; i++) {
        var i0 = s.ix[i], i1 = s.ix[mt + i], i2 = s.ix[2 * mt + i];
        if (my && s.p[n + i0] / 65535 * 2 - .1 < my && s.p[n + i1] / 65535 * 2 - .1 < my) continue;
        if (e.opt.maxY && s.p[n + i0] / 65535 * 2 - .1 > e.opt.maxY && s.p[n + i1] / 65535 * 2 - .1 > e.opt.maxY) continue;
        ix[io++] = vo + i0; ix[io++] = vo + i1; ix[io++] = vo + i2;
      }
      vo += n;
    });
    var g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.BufferAttribute(pos, 3)); g.setAttribute('normal', new T3.BufferAttribute(nor, 4, true));
    g.setAttribute('skinIndex', new T3.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T3.BufferAttribute(sw, 4, true));
    g.setAttribute('aA', new T3.BufferAttribute(A, 3, true)); g.setAttribute('aB', new T3.BufferAttribute(B, 3, true)); g.setAttribute('aM', new T3.BufferAttribute(M, 4, true));
    g.setIndex(new T3.BufferAttribute(ix.subarray(0, io), 1)); g.boundingSphere = new T3.Sphere(new T3.Vector3(0, .85, 0), 1.2);
    return g;
  }
  var geoCache = {}, geoOrder = [];
  function loGeometry(str) {
    if (geoCache[str]) return geoCache[str];
    var g = buildGeometry(decode(str), loPart); geoCache[str] = g; geoOrder.push(str); return g;
  }
  function hiGeometry(str) {
    var o = decode(str), names = {}; recipe(o).forEach(function (r) { names[r.part] = 1; });
    return Promise.all(Object.keys(names).map(loadHi)).then(function () { return buildGeometry(o, function (n) { return hiCache[n]; }); });
  }

  /* ---------- สร้างตัวละคร ---------- */
  var ZAX = new T3.Vector3(0, 0, 1), QT = new T3.Quaternion(), EU = new T3.Euler();
  function create(str, opt) {
    opt = opt || {}; if (!valid(str)) str = fallback(str);
    var o = decode(str), bones = [], root = new T3.Group();
    BONES.forEach(function (n, i) {
      var b = new T3.Bone(); b.name = n; var p = bodyShape(o.g, JP[n].slice()), pp = PARENT[i] < 0 ? [0, 0, 0] : bodyShape(o.g, JP[BONES[PARENT[i]]].slice());
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]); b.userData.p0 = b.position.clone(); bones.push(b); if (PARENT[i] >= 0) bones[PARENT[i]].add(b);
    });
    var mesh = new T3.SkinnedMesh(loGeometry(str), material(false));
    mesh.add(bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new T3.Skeleton(bones)); mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = !!opt.hi;
    root.add(mesh);
    var av = { root: root, mesh: mesh, bones: bones, str: str, o: o, t: Math.random() * 10, ph: 0, cur: {}, blink: 2, hiGeo: null, dead: false, narrow: CAT.bot[o.bot][1] === 'b_sinh' && o.top !== 15 ? .5 : 0 };
    if (opt.hi) hiGeometry(str).then(function (g) { if (av.dead) { g.dispose(); return; } av.hiGeo = g; mesh.geometry = g; mesh.material = material(true); if (opt.onReady) opt.onReady(); }).catch(function () { if (opt.onReady) opt.onReady(); });
    av.update = function (dt, pose, k) { animate(av, dt, pose, k); };
    av.dispose = function () { av.dead = true; if (av.hiGeo) av.hiGeo.dispose(); mesh.skeleton.dispose(); if (root.parent) root.parent.remove(root); };
    animate(av, 0, 'idle', { snap: true });
    return av;
  }

  /* ---------- ท่าทาง (คำนวณจากเฟสการก้าว ไม่ใช้ไฟล์อนิเมชัน) ---------- */
  var AX = { L: new T3.Vector3(-.836, -.548, 0).normalize(), R: new T3.Vector3(-.836, .548, 0).normalize() };
  // k: { speed: ความเร็ว (หน่วยตัวละคร/วินาที), vy, snap, look }
  function animate(av, dt, pose, k) {
    k = k || {}; av.t += dt; var t = av.t, c = av.cur, sp = k.speed || 0, b = av.bones;
    var R = { hy: 0, hrx: 0, hry: 0, hrz: 0, sx: .02, sy: 0, sz: 0, cx: -.02, cy: 0, nx: .02, ny: 0, nz: 0, aLx: .04, aLz: -.50, aRx: .04, aRz: .50, eL: .28, eR: .28, tLx: 0, tRx: 0, tLz: .02, tRz: -.02, kL: .03, kR: .03, fL: 0, fR: 0, wL: 0, wR: 0 };
    var br = Math.sin(t * 1.9), rate = 12, lk = av.narrow;
    if (pose === 'run') {
      var ru = Math.min(1, sp / 3.2); av.ph += dt * (5.2 + 5.6 * ru); var p = av.ph, s = Math.sin(p), co = Math.cos(p), am = .55 + .45 * ru; rate = 30;
      R.tLx = -s * .82 * am - .16 * ru; R.tRx = s * .82 * am - .16 * ru;
      R.kL = .18 + (.95 * am) * Math.max(0, Math.cos(p + .35)) * 1.15; R.kR = .18 + (.95 * am) * Math.max(0, -Math.cos(p + .35)) * 1.15;
      R.fL = .25 * Math.max(0, -s) + .1; R.fR = .25 * Math.max(0, s) + .1;
      R.aLx = s * .85 * am; R.aRx = -s * .85 * am; R.aLz = -.36; R.aRz = .36; R.eL = 1.15 + .3 * s; R.eR = 1.15 - .3 * s;
      R.hy = Math.abs(co) * .045 * am - .035; R.hry = s * .12; R.sy = -s * .10; R.cy = -s * .16; R.ny = s * .13; R.hrz = co * .035; R.sx = .10 + .10 * ru; R.nx = -.10 * ru;
    } else if (pose === 'jump') {
      var up = Math.max(-1, Math.min(1, (k.vy || 0))); rate = 18;   // -1 = ขึ้น, 1 = ลง
      R.tLx = -.95 + .25 * up; R.kL = 1.25 - .35 * up; R.tRx = .28 - .25 * up; R.kR = .55 + .25 * up; R.fL = .35; R.fR = .5; R.sx = .06 - .05 * up; R.nx = -.12 + .18 * up;
      R.aLx = -.5 - .6 * up; R.aLz = .55 + .45 * up; R.aRx = -2.2 + 1.5 * up; R.aRz = .10 - .75 * Math.max(0, up); R.eL = .55; R.eR = .45; R.cy = .12;
    } else if (pose === 'think') {
      R.aRx = -.72; R.aRz = .62; R.eR = 2.35; R.aLx = -.34; R.aLz = -.16; R.eL = 1.62; R.nx = .06 + .02 * br; R.nz = .10 + .03 * Math.sin(t * .9); R.ny = .16; R.hrz = .04; R.tRz = -.07; R.kR = .12; R.tRx = -.08;
    } else if (pose === 'cheer') {
      var j = Math.abs(Math.sin(t * 5.2)); R.hy = j * .10; R.aLz = 2.02; R.aRz = -2.02; R.aLx = -.25 + .15 * Math.sin(t * 10); R.aRx = -.25 - .15 * Math.sin(t * 10); R.eL = .45 + .3 * j; R.eR = .45 + .3 * j; R.kL = R.kR = .5 * (1 - j); R.tLx = R.tRx = -.25 * (1 - j); R.nx = -.12;
    } else if (pose === 'wave') {
      R.aRz = -1.55; R.aRx = -.2; R.eR = 1.0 + .38 * Math.sin(t * 8); R.nz = -.09; R.hrz = -.035; R.tLz = .06; R.sz = .04;
    } else if (pose === 'hurt') {
      rate = 22; R.sx = -.30; R.nx = -.25; R.aLx = -.9; R.aRx = -.9; R.aLz = .55; R.aRz = -.55; R.eL = R.eR = .8; R.tLx = -.55; R.kL = .5; R.tRx = .2; R.kR = .4;
    } else if (pose === 'model') {   // ยืนในห้องแต่งตัว
      R.aRx = .02; R.aRz = .46; R.eR = .50; R.aLz = -.50 + .02 * br; R.eL = .32; R.hrz = .055; R.sz = -.05; R.nz = .035 * Math.sin(t * .7); R.ny = .10 * Math.sin(t * .55); R.tLz = .085; R.tRz = -.03; R.kR = .10; R.tRx = -.06; R.hry = -.06;
    } else { R.nz = .02 * Math.sin(t * .8); R.ny = .10 * Math.sin(t * .6 + av.ph); R.aLz += .015 * br; R.aRz -= .015 * br; }
    if (pose !== 'run' && pose !== 'jump') { R.cx += .014 * br; R.hy += .002 * br; }
    if (k.lookY) R.ny += k.lookY; if (k.lookX) R.nx += k.lookX;
    if (pose === 'run' || pose === 'jump') { var fl = Math.sin(t * 9) * .02; R.nz += fl; }
    if (lk) { R.tLx *= lk; R.tRx *= lk; R.kL *= .5 + lk * .5; R.kR *= .5 + lk * .5; }
    var a = k.snap || dt > .25 ? 1 : 1 - Math.exp(-dt * rate); for (var n in R) c[n] = c[n] === undefined ? R[n] : c[n] + (R[n] - c[n]) * a;
    // เท้าไม่จม: ย่อตัวเมื่อขางอทั้งคู่
    b[0].position.y = b[0].userData.p0.y + c.hy; b[0].rotation.set(c.hrx, c.hry, c.hrz); b[1].rotation.set(c.sx, c.sy, c.sz); b[2].rotation.set(c.cx, c.cy, 0); b[3].rotation.set(c.nx * .5, c.ny * .4, c.nz * .5); b[4].rotation.set(c.nx * .5, c.ny * .6, c.nz * .5);
    b[5].rotation.set(c.aLx, 0, c.aLz); b[8].rotation.set(c.aRx, 0, c.aRz); b[6].quaternion.setFromAxisAngle(AX.L, c.eL); b[9].quaternion.setFromAxisAngle(AX.R, c.eR);
    b[11].rotation.set(c.tLx, 0, c.tLz); b[14].rotation.set(c.tRx, 0, c.tRz); b[12].rotation.x = c.kL; b[15].rotation.x = c.kR; b[13].rotation.x = c.fL - (pose === 'idle' || pose === 'model' ? c.kL + c.tLx : 0); b[16].rotation.x = c.fR - (pose === 'idle' || pose === 'model' ? c.kR + c.tRx : 0);
    av.blink -= dt; var e = 1; if (av.blink < .13) { e = Math.abs(av.blink - .065) / .065; if (av.blink < 0) av.blink = 1.6 + Math.random() * 3.4; } b[17].rotation.x = (1 - Math.max(0, Math.min(1, e))) * .87;
  }

  window.Avatar = { loPart: loPart, CAT: CAT, SKIN: SKIN, HAIRC: HAIRC, CLOTH: CLOTH, PRESETS: PRESETS, KEYS: KEYS, encode: encode, decode: decode, random: random, setGender: setGender, fallback: fallback, valid: valid, dotColor: dotColor, create: create, preload: loadHi, recipe: recipe };
})();
