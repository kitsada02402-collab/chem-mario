/* ============================================================
 * โลก 3 มิติ (WebGL)   window.World3D
 * ใช้ร่วมกันทั้งหน้าเกมของนักเรียน จอดูสดของครู หน้าแรก และห้องแต่งตัว (WebGL context เดียว)
 * หน่วย: 1 ช่องตาราง (24 px ของเกม) = 1 หน่วย   พื้นดินบนสุด y = 0   ผู้เล่นอยู่ระนาบ z = 0
 * สร้างด่านเป็นท่อน ๆ รอบกล้องเท่านั้น จึงใช้กับด่านยาวได้
 * ============================================================ */
(function () {
  'use strict';
  var T3 = window.THREE, L = window.Level, TS = L.TS, H = L.H, GY = L.GY, T = L.T, DOOR_X = L.DOOR_X, CH = 20;
  var VIEW_H = 8.3;                 // ความสูงของภาพ (ช่อง) ที่ระนาบผู้เล่น
  var FOV = 27, SCALE = .93;         // ขนาดคนเทียบช่องตาราง (สูง ~1.55 ช่อง)
  var R = null, canvas = null, scene = null, cam = null, sun = null, hemi = null, env = null, tex = {}, mat = {}, geo = {}, ok = null, host = null;
  var W = 640, Hh = 360, dpr = 1, Q = 3, qLock = false, uT = { value: 0 }, IMG = window.IMG_BASE || 'img/';
  var lv = null, chunks = {}, world = null, back = null, roomG = null, castleG = null, doorM = null, boardTex = null, boardMsg = null, coinMesh = null, enemyM = [], avs = {}, flags = [], shadowBlob = null, camS = { x: 0, y: 0, init: false };
  var lamp = null, tmpM = new T3.Matrix4(), tmpQ = new T3.Quaternion(), tmpV = new T3.Vector3(), tmpS = new T3.Vector3(), tmpE = new T3.Euler(), UP = new T3.Vector3(0, 1, 0);

  function hash(a, b) { var n = Math.imul((a | 0) * 374761393 + (b | 0) * 668265263, 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
  function supported() {
    if (ok !== null) return ok;
    try { var c = document.createElement('canvas'), g = c.getContext('webgl2'); ok = !!g && !!window.Avatar && !!window.HUMAN && !/[?&]2d\b/.test(location.search); var x = g && g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) { ok = false; }
    return ok;
  }

  /* ---------- เริ่มระบบวาด ---------- */
  function init() {
    if (R) return true; if (!supported()) return false;
    canvas = document.createElement('canvas'); canvas.className = 'gl3d';
    try { R = new T3.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { ok = false; R = null; return false; }
    var mob = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
    lvl = base = mob ? 1 : 0; try { var sv = JSON.parse(localStorage.getItem('mario_q6') || 'null'); if (sv && Date.now() - sv.t < 2592e5) { mem = sv; mem.f = mem.f || {}; lvl = Math.max(base, Math.min(LV.length - 1, +sv.l || 0)); } } catch (e) { }   // จำระดับที่ลื่นของเครื่องนี้ไว้ 3 วัน
    var fq = /[?&]q=(\d)/.exec(location.search); if (fq) { lvl = [5, 4, 1, 0][+fq[1]] || 0; qLock = true; } Q = LV[lvl][0]; playLvl = lvl;
    R.outputColorSpace = T3.SRGBColorSpace; R.toneMapping = T3.ACESFilmicToneMapping; R.toneMappingExposure = 1.12;
    R.shadowMap.enabled = true; R.shadowMap.type = T3.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); });
    scene = new T3.Scene(); scene.fog = new T3.Fog(0xb4d2e8, 45, 330);
    cam = new T3.PerspectiveCamera(FOV, 16 / 9, 1, 420);
    lamp = new T3.AmbientLight(0xffe2b0, 0); scene.add(lamp); sun = new T3.DirectionalLight(0xfff0d8, 3.1); sun.castShadow = Q > 1; sun.shadow.normalBias = .03; sun.shadow.bias = -.0004; sun.shadow.radius = 3; scene.add(sun); scene.add(sun.target);
    hemi = new T3.HemisphereLight(0xcfe6ff, 0x7d7a52, 1.05); scene.add(hemi);
    makeEnv(); makeMats(); makeBack(); applyQ();
    return true;
  }
  /* ---------- ระดับคุณภาพ [แสงเงา, ความละเอียดสูงสุด] ลดความละเอียดก่อน ปิดเงาเป็นลำดับท้าย ---------- */
  var LV = [[3, 2], [2, 1.75], [2, 1.4], [2, 1.15], [1, 1.15], [0, .9]], lvl = 0, playLvl = 0, shQ = -1;
  function applyQ() {
    Q = LV[lvl][0]; dpr = Math.min(LV[lvl][1], window.devicePixelRatio || 1); var s = Q === 3 ? 2048 : 1024; sun.castShadow = Q > 1;
    if (shQ !== s) { shQ = s; sun.shadow.mapSize.set(s, s); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    if (host) size(W, Hh);
  }
  function setLvl(n) { lvl = n; applyQ(); shNow = 3; }
  // ลดหนึ่งขั้น (ข้ามขั้นที่เครื่องนี้ไม่ต่างจากเดิม)
  function lower() {
    var pr = window.devicePixelRatio || 1, n = lvl; while (n < LV.length - 1) { n++; if (LV[n][0] !== LV[lvl][0] || Math.min(LV[n][1], pr) < Math.min(LV[lvl][1], pr) - .01) break; } if (n === lvl) return false;
    if (Q > 1 && LV[n][0] < 2) { if (!cmp) { cmp = { n: n, t: performance.now() }; sun.castShadow = false; if (kit && world) world.add(kit); R.compile(scene, cam); if (kit) world && world.remove(kit); sun.castShadow = true; } return true; }   // ปิดเงาต้องใช้ชุดคำสั่งใหม่: ให้การ์ดจอเตรียมเบื้องหลังก่อน แล้วค่อยสลับ
    setLvl(n); return true;
  }
  var ftB = [], pfL = 0, pfS = 0, slow = 0, cmp = null, capTry = null, shNow = 3, base = 0, goodN = 0, mem = { l: 0, t: 0, f: {}, g: 0 };
  /* เฝ้าดูจังหวะเฟรมทุก ~1.2 วิ: ถ้าเฟรมมาช้ากว่ากำหนดบ่อย ลดความละเอียดทันทีก่อนที่ผู้เล่นจะรู้สึกสะดุด */
  function perf(play, skip) {
    var n = performance.now(), d = n - pfL; pfL = n;
    if (cmp) { var rdy = (R.info.programs || []).every(function (p) { return !p.isReady || p.isReady(); }); if (rdy || n - cmp.t > 3000) { var c = cmp.n; cmp = null; setLvl(c); if (play) keepLvl(); pfS = n + 1200; ftB.length = 0; } return; }
    if (qLock || skip || d > 250 || document.hidden || (document.hasFocus && !document.hasFocus())) { ftB.length = 0; if (d > 250) pfS = n + 1500; return; } if (n < pfS) return;
    ftB.push(d); ftB.sum = (ftB.length === 1 ? 0 : ftB.sum) + d; if (ftB.sum < 1200) return;
    var a = ftB.slice().sort(function (x, y) { return x - y; }), p10 = a[a.length * .1 | 0], med = a[a.length >> 1], late = a.filter(function (x) { return x > 25; }).length / a.length; ftB.length = 0;
    var bad = late > .10 || med > 19.5; slow = bad ? slow + 1 : 0;
    if (play) { goodN = !bad && late < .03 ? goodN + 1 : 0; if (goodN === 12 && lvl > base) { mem.g = 1; keepLvl(); } }   // ลื่นต่อเนื่อง ~15 วิ: รอบหน้าลองขยับคุณภาพขึ้นหนึ่งขั้น
    if (!bad && capTry) { if (play) { mem.f[capTry.l] = (mem.f[capTry.l] || 0) + 1; mem.g = 0; } capTry = null; if (play) keepLvl(); }
    if (slow < 2) return; slow = 0;
    if (p10 > 27) {   // นิ่งที่ ~30 ภาพ/วิ: อาจเป็นโหมดประหยัดพลังงานที่ล็อกไว้ ลองลด 2 ขั้น ถ้าไม่ดีขึ้นให้คืนภาพคมเดิม
      if (!capTry) capTry = { l: lvl, k: 0 }; if (capTry.k++ >= 2) { setLvl(capTry.l); capTry = null; qLock = true; return; }
      if (!lower()) capTry = null; pfS = n + 800; return;
    }
    if (play) { mem.f[lvl] = (mem.f[lvl] || 0) + 1; mem.g = 0; } if (lower() && play && !cmp) keepLvl(); pfS = n + 800;
  }
  function keepLvl() { playLvl = lvl; mem.l = lvl; mem.t = Date.now(); try { localStorage.setItem('mario_q6', JSON.stringify(mem)); } catch (e) { } }
  // ขยับขึ้นเฉพาะตอนเปิดด่านใหม่ (ไม่ทำกลางเกม) และไม่กลับไปขั้นที่เคยสะดุดมาแล้ว 2 ครั้ง
  function raise() {
    if (qLock || !mem.g || playLvl <= base) return; var pr = window.devicePixelRatio || 1, n = playLvl; while (n > base) { n--; if (LV[n][0] !== LV[playLvl][0] || Math.min(LV[n][1], pr) > Math.min(LV[playLvl][1], pr) + .01) break; }
    if ((mem.f[n] || 0) < 2) { playLvl = mem.l = n; mem.g = 0; goodN = 0; try { localStorage.setItem('mario_q6', JSON.stringify(mem)); } catch (e) { } }
  }
  function makeEnv() {   // แสงสะท้อนรอบทิศจากท้องฟ้าจำลอง
    var s = new T3.Scene(), g = new T3.SphereGeometry(10, 24, 16), m = new T3.ShaderMaterial({ side: T3.BackSide, vertexShader: 'varying vec3 p; void main(){p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 p; void main(){ vec3 d=normalize(p); vec3 c=mix(vec3(.85,.93,1.),vec3(.28,.50,.86),smoothstep(0.,.8,d.y)); c=mix(c,vec3(.30,.31,.18),smoothstep(.02,-.12,d.y)); float s=max(dot(d,normalize(vec3(-.45,.75,.5))),0.); c+=vec3(1.,.9,.7)*(pow(s,400.)*40.+pow(s,12.)*.7); gl_FragColor=vec4(c,1.); }' });
    s.add(new T3.Mesh(g, m)); var pm = new T3.PMREMGenerator(R); env = pm.fromScene(s, .02).texture; pm.dispose(); scene.environment = env; scene.environmentIntensity = .42;
  }
  function load(n, rep, srgb) {
    var k = n; if (tex[k]) return tex[k];
    var t = new T3.TextureLoader().load(IMG + n); if (rep) { t.wrapS = t.wrapT = T3.RepeatWrapping; } if (srgb) t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 4; tex[k] = t; return t;
  }
  function std(n, o) { var p = { map: load(n + '.jpg', 1, 1), roughness: .92, metalness: 0 }; if (o.nm !== 0) { p.normalMap = load(n + '_n.jpg', 1); p.normalScale = new T3.Vector2(o.nm || 1, o.nm || 1); } delete o.nm; for (var k in o) p[k] = o[k]; return new T3.MeshStandardMaterial(p); }
  function windy(m, amp) {   // ใบไม้/หญ้าไหวตามลม
    m.onBeforeCompile = function (s) { s.uniforms.uT = uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n vec3 ip=vec3(instanceMatrix[3]);\n#else\n vec3 ip=vec3(0.);\n#endif\n float wk=' + amp + '; transformed.x+=(sin(uT*1.7+ip.x*.8+ip.z*.6+position.y*.7)+.45*sin(uT*4.1+ip.x*2.3+position.x*1.5))*wk;'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', T3.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); };
    m.customProgramCacheKey = function () { return 'w' + amp; }; return m;
  }
  function makeMats() {
    mat.grass = std('grass', { nm: .9, color: 0xe2e8d0 }); mat.soil = std('soil', { nm: 1.1 }); mat.brick = std('brick', { nm: 1.1, roughness: .88 }); mat.stone = std('stone', { nm: 1.1 }); mat.wood = std('wood', { nm: .8, roughness: .62 });
    mat.castle = std('castle', { nm: 1.1 }); mat.roof = std('roof', { nm: 1 }); mat.bark = std('bark', { nm: 0 });
    mat.path = new T3.MeshStandardMaterial({ map: load('path.jpg', 1, 1), roughness: 1, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false, vertexColors: true });
    mat.leaf = windy(new T3.MeshStandardMaterial({ map: load('leaf.png', 0, 1), alphaTest: .45, side: T3.DoubleSide, roughness: .8 }), '.035*max(position.y,0.)');
    mat.blade = windy(new T3.MeshStandardMaterial({ map: load('blade.png', 0, 1), alphaTest: .4, side: T3.DoubleSide, roughness: .9 }), '.10*position.y*position.y');
    mat.flower = windy(new T3.MeshStandardMaterial({ map: load('flower.png', 0, 1), alphaTest: .4, side: T3.DoubleSide, roughness: .9 }), '.10*position.y*position.y');
    mat.pipe = new T3.MeshStandardMaterial({ color: 0x6d8796, roughness: .36, metalness: .7 }); mat.bolt = new T3.MeshStandardMaterial({ color: 0xb8c0c4, roughness: .3, metalness: 1 }); mat.dark = new T3.MeshStandardMaterial({ color: 0x0a0d0e, roughness: 1 });
    mat.gold = new T3.MeshStandardMaterial({ color: 0xffcb45, roughness: .22, metalness: .9, envMapIntensity: 2.2, emissive: 0x9a5c00, emissiveIntensity: .6 }); mat.brass = new T3.MeshStandardMaterial({ color: 0xc8963c, roughness: .3, metalness: 1 }); mat.steel = new T3.MeshStandardMaterial({ color: 0xc9ced3, roughness: .32, metalness: .9 });
    mat.plaster = new T3.MeshStandardMaterial({ color: 0xefe6d6, roughness: .95 }); mat.white = new T3.MeshStandardMaterial({ color: 0xf7f5ef, roughness: .6 }); mat.wain = new T3.MeshStandardMaterial({ color: 0x9fb9a6, roughness: .8 });
    mat.glow = new T3.MeshBasicMaterial({ color: new T3.Color(1.5, 1.35, 1.05) });
    var c = document.createElement('canvas'); c.width = c.height = 256; var x = c.getContext('2d');
    var g = x.createRadialGradient(128, 120, 10, 128, 128, 170); g.addColorStop(0, '#ffe9a6'); g.addColorStop(.55, '#ffbf45'); g.addColorStop(1, '#d9861a'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = 'rgba(120,60,0,.35)'; x.lineWidth = 10; x.strokeRect(5, 5, 246, 246); x.font = '900 190px Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#8a4a08'; x.fillText('?', 131, 141); x.fillStyle = '#fffdf2'; x.fillText('?', 126, 134);
    var qt = new T3.CanvasTexture(c); qt.colorSpace = T3.SRGBColorSpace; mat.q = new T3.MeshStandardMaterial({ map: qt, emissive: 0xffffff, emissiveMap: qt, emissiveIntensity: .55, roughness: .22 });
    mat.used = new T3.MeshStandardMaterial({ color: 0x6f6a62, roughness: .85, metalness: .25 });
    mat.water = new T3.ShaderMaterial({ transparent: true, uniforms: { uT: uT, fogC: { value: new T3.Color(0xbfd9ea) } }, vertexShader: 'varying vec3 w; varying vec3 v; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; v=cameraPosition-p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: 'uniform float uT; varying vec3 w; varying vec3 v; float h(vec2 p){return sin(p.x*2.1+uT*1.3)*.5+sin(p.x*3.7-p.y*2.9-uT*1.7)*.3+sin(p.y*5.1+uT*2.1+p.x*1.3)*.2;} void main(){ vec2 e=vec2(.05,0.); vec3 n=normalize(vec3(-(h(w.xz+e.xy)-h(w.xz-e.xy))*1.3,1.,-(h(w.xz+e.yx)-h(w.xz-e.yx))*1.3)); vec3 V=normalize(v); float f=.04+.96*pow(1.-max(dot(n,V),0.),4.); vec3 r=reflect(-V,n); vec3 sky=mix(vec3(.72,.85,.95),vec3(.25,.48,.80),clamp(r.y*1.3,0.,1.)); float s=pow(max(dot(r,normalize(vec3(-.45,.75,.5))),0.),120.); vec3 c=mix(vec3(.03,.20,.22),sky,f)+vec3(1.,.93,.8)*s*1.6; gl_FragColor=vec4(c,.90); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' });
    var bc = document.createElement('canvas'); bc.width = bc.height = 64; var bx = bc.getContext('2d'), bg = bx.createRadialGradient(32, 32, 2, 32, 32, 31); bg.addColorStop(0, 'rgba(0,0,0,.55)'); bg.addColorStop(.6, 'rgba(0,0,0,.25)'); bg.addColorStop(1, 'rgba(0,0,0,0)'); bx.fillStyle = bg; bx.fillRect(0, 0, 64, 64);
    mat.blob = new T3.MeshBasicMaterial({ map: new T3.CanvasTexture(bc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    // รูปทรงที่ใช้ซ้ำ
    geo.block = rbox(1, 1, 1.7, .045, 1); geo.block.translate(0, 0, -.35); geo.stone = rbox(1, 1, 2.6, .05, 1); geo.stone.translate(0, 0, -.35);
    geo.q = rbox(.90, .90, .90, .06, 1); geo.qf = frame(1.0, .10); geo.coin = coinGeo(); geo.tuft = cross(1, 1); geo.tree = treeGeo(); geo.bush = bushGeo();
    geo.blob = new T3.PlaneGeometry(1, 1); geo.blob.rotateX(-Math.PI / 2); geo.rock = rockGeo();
  }

  /* ---------- รูปทรง ---------- */
  function rbox(w, h, d, r, uv) {   // กล่องลบมุม
    var s = 3, g = new T3.BoxGeometry(w, h, d, s, s, s), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, hw = w / 2, hh = h / 2, hd = d / 2, v = new T3.Vector3(), c = new T3.Vector3();
    for (var i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); var f = [v.x / hw, v.y / hh, v.z / hd].map(function (a) { return Math.abs(a) > .99 ? Math.sign(a) : Math.abs(a) < .5 ? Math.sign(a) * -1 : a; });   // แถวในดันไปชิดขอบ
      var nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      v.x = Math.abs(v.x) > hw * .9 ? v.x : Math.sign(v.x) * (hw - r); v.y = Math.abs(v.y) > hh * .9 ? v.y : Math.sign(v.y) * (hh - r); v.z = Math.abs(v.z) > hd * .9 ? v.z : Math.sign(v.z) * (hd - r);
      c.set(Math.max(-hw + r, Math.min(hw - r, v.x)), Math.max(-hh + r, Math.min(hh - r, v.y)), Math.max(-hd + r, Math.min(hd - r, v.z)));
      var d3 = v.clone().sub(c); if (d3.length() > 1e-5) { d3.normalize(); v.copy(c).addScaledVector(d3, r); n.setXYZ(i, d3.x, d3.y, d3.z); } p.setXYZ(i, v.x, v.y, v.z);
      if (uv) { if (Math.abs(nz) > .5) u.setXY(i, v.x + .5, v.y + .5); else if (Math.abs(nx) > .5) u.setXY(i, v.z, v.y + .5); else u.setXY(i, v.x + .5, v.z); }
    }
    return g;
  }
  function frame(s, t) {   // โครงขอบลูกบาศก์ 12 เส้น
    var a = []; [-1, 1].forEach(function (i) { [-1, 1].forEach(function (j) { [[s, t, t, 0, i, j], [t, s, t, i, 0, j], [t, t, s, i, j, 0]].forEach(function (q) { var b = new T3.BoxGeometry(q[0], q[1], q[2]); b.translate(q[3] * (s - t) / 2, q[4] * (s - t) / 2, q[5] * (s - t) / 2); a.push(b); }); }); }); return T3.mergeGeometries(a);
  }
  function coinGeo() {
    var pts = [[0, .035], [.20, .035], [.215, .055], [.235, .06], [.27, .06], [.29, .035], [.29, -.035], [.27, -.06], [.235, -.06], [.215, -.055], [.20, -.035], [0, -.035]].map(function (p) { return new T3.Vector2(p[0], p[1]); }).reverse();
    var g = new T3.LatheGeometry(pts, 28); g = g.toNonIndexed(); g.computeVertexNormals(); g.rotateX(Math.PI / 2);
    var st = new T3.Shape(); for (var i = 0; i < 10; i++) { var a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? .062 : .145; st[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    var e = new T3.ExtrudeGeometry(st, { depth: .10, bevelEnabled: false }); e.translate(0, 0, -.05); g.deleteAttribute('uv'); e.deleteAttribute('uv'); return T3.mergeGeometries([g, e]);
  }
  function cross(w, h) { var a = []; for (var i = 0; i < 2; i++) { var g = new T3.PlaneGeometry(w, h); g.translate(0, h / 2, 0); g.rotateY(i * Math.PI / 2 + .5); var n = g.attributes.normal; for (var j = 0; j < n.count; j++) n.setXYZ(j, 0, 1, .25); a.push(g); } return T3.mergeGeometries(a); }
  function foliage(n, cx, cy, cz, rx, ry, rz, s, seed) {
    var a = [], m = new T3.Matrix4(), e = new T3.Euler(), q = new T3.Quaternion();
    for (var i = 0; i < n; i++) {
      var y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), t = i * 2.39996 + seed, k = .62 + .38 * hash(i, seed), px = Math.cos(t) * r * k, py = y * k, pz = Math.sin(t) * r * k;
      var g = new T3.PlaneGeometry(s, s); e.set(hash(i, seed + 1) * 1.4 - .7, t, hash(i, seed + 2) * 6.28); q.setFromEuler(e); m.compose(new T3.Vector3(cx + px * rx, cy + py * ry, cz + pz * rz), q, new T3.Vector3(1, 1, 1)); g.applyMatrix4(m);
      var no = g.attributes.normal, po = g.attributes.position; for (var j = 0; j < 4; j++) { var v = new T3.Vector3((po.getX(j) - cx) / rx, (po.getY(j) - cy) / ry + .25, (po.getZ(j) - cz) / rz).normalize(); no.setXYZ(j, v.x, v.y, v.z); } a.push(g);
    } return a;
  }
  function treeGeo() {
    return [0, 1, 2].map(function (k) {
      var pine = k === 2, tr = [], hgt = pine ? 1.4 : 2.5 + k * .5, t = new T3.CylinderGeometry(.13, .26, hgt + 1, 9, 5), p = t.attributes.position; t.translate(0, hgt / 2 + .5, 0);
      for (var i = 0; i < p.count; i++) { var y = p.getY(i), b = Math.max(0, .5 - y) * .35; p.setX(i, p.getX(i) * (1 + b) + Math.sin(y * 1.1 + k) * .10); p.setZ(i, p.getZ(i) * (1 + b)); } t.computeVertexNormals(); tr.push(t);
      if (!pine) [[.9, .55, .3], [-.8, .7, -.2], [.2, .8, -.7]].forEach(function (d, i) { var b = new T3.CylinderGeometry(.05, .10, 1.5, 6); b.translate(0, .7, 0); b.rotateZ(-d[0] * .9); b.rotateX(d[2] * .8); b.translate(0, hgt * .72, 0); tr.push(b); });
      var f = [];
      if (pine) { f = f.concat(foliage(34, 0, 3.0, 0, 1.05, 1.9, 1.05, 1.15, 5)); }
      else { f = f.concat(foliage(30, 0, hgt + 1.15, 0, 1.45, 1.05, 1.35, 1.35, 11 + k), foliage(18, 1.0, hgt + .55, .2, .95, .70, .95, 1.15, 21 + k), foliage(18, -1.05, hgt + .65, -.1, .95, .72, .95, 1.15, 31 + k)); }
      return { trunk: T3.mergeGeometries(tr), leaf: T3.mergeGeometries(f) };
    });
  }
  function bushGeo() { return T3.mergeGeometries(foliage(20, 0, .38, 0, .62, .42, .5, .72, 41)); }
  function rockGeo() { var g = new T3.IcosahedronGeometry(1, 2), p = g.attributes.position, v = new T3.Vector3(); for (var i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); var k = 1 + .22 * Math.sin(v.x * 3.1 + v.y * 1.7) * Math.cos(v.z * 2.7 + v.y * 2.2) + .10 * Math.sin(v.x * 7 + v.z * 5); p.setXYZ(i, v.x * k, v.y * k * .68, v.z * k); } g.computeVertexNormals(); return g; }

  /* ---------- ฉากไกล: ท้องฟ้า เมฆ ภูเขา ทุ่งหญ้า ---------- */
  var clouds = [], mounts = [];
  function makeBack() {
    back = new T3.Group(); scene.add(back);
    var sky = new T3.Mesh(new T3.SphereGeometry(380, 32, 20), new T3.ShaderMaterial({ side: T3.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 p; void main(){p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 p; void main(){ vec3 d=normalize(p); float h=d.y; vec3 c=mix(vec3(.55,.76,.92),vec3(.20,.47,.84),smoothstep(-.01,.16,h)); c=mix(c,vec3(.06,.23,.62),smoothstep(.15,.7,h)); vec3 S=normalize(vec3(.28,.20,-1.)); float s=max(dot(d,S),0.); c+=vec3(1.,.86,.62)*(pow(s,900.)*4.+pow(s,60.)*.20+pow(s,8.)*.05); gl_FragColor=vec4(c,1.); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' }));
    sky.renderOrder = -10; back.add(sky);
    for (var i = 0; i < 13; i++) { var m = new T3.MeshBasicMaterial({ map: load('cloud' + (i % 2) + '.png', 0, 1), transparent: true, depthWrite: false, fog: false, toneMapped: false, opacity: .96 }), s = 34 + hash(i, 3) * 40, c = new T3.Mesh(new T3.PlaneGeometry(s, s * .5), m); c.userData = { x: i * 36 + hash(i, 1) * 18, y: 15 + hash(i, 2) * 34, w: 468, f: .035 + .02 * hash(i, 4) }; c.position.z = -230 - i * 3; c.renderOrder = -9; clouds.push(c); back.add(c); }
    // ภูเขาหินทรายสามชั้น (เลื่อนช้ากว่ากล้อง)
    [[-175, 26, 0x8fb0c8, .10, 7], [-120, 17, 0x7ba088, .22, 13], [-74, 8.5, 0x6f9a55, .40, 29]].forEach(function (d, li) {
      var n = 220, wd = 480, a = [], ix = [], col = [], C = new T3.Color(d[2]), C2 = new T3.Color(li === 0 ? 0xc3d3df : li === 1 ? 0xb8b392 : 0x9dbb68);
      function hf(u) { var x = u * 6.28318, v = Math.sin(x * 3 + d[4]) * .35 + Math.sin(x * 7 + d[4] * 2) * .28 + Math.sin(x * 13 + d[4]) * .16 + Math.sin(x * 29) * .06 + Math.sin(x * 61 + d[4]) * .03, k = li < 2 ? Math.max(-.1, Math.min(.55, v * 1.9)) : v * .55; return .5 + k * .5; }
      for (var i = 0; i <= n; i++) { var u = i / n, h = hf(u) * d[1]; for (var j = 0; j < 5; j++) { var t = j / 4; a.push((u - .5) * wd, -6 + (h + 6) * t, d[0] + (1 - t) * (li < 2 ? 14 : 18) + Math.sin(u * 200 + j) * .8); var cc = C.clone().lerp(C2, Math.pow(t, 2) * (.5 + .5 * Math.sin(u * 150 + j * 2)) * .9); col.push(cc.r, cc.g, cc.b); } }
      for (i = 0; i < n; i++) for (j = 0; j < 4; j++) { var q = i * 5 + j; ix.push(q, q + 5, q + 1, q + 1, q + 5, q + 6); }
      var g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(new Float32Array(a), 3)); g.setAttribute('color', new T3.BufferAttribute(new Float32Array(col), 3)); g.setIndex(ix); g.computeVertexNormals();
      var mm = new T3.MeshStandardMaterial({ vertexColors: true, roughness: 1, fog: true }); for (var k = 0; k < 2; k++) { var me = new T3.Mesh(g, mm); me.userData = { f: d[3], w: wd, k: k }; me.frustumCulled = false; mounts.push(me); back.add(me); }
    });
  }
  function moveBack(cx) {
    back.position.x = cx; clouds.forEach(function (c) { var u = c.userData, x = (u.x - cx * u.f + uT.value * .35) % u.w; if (x < 0) x += u.w; c.position.x = x - u.w / 2; c.position.y = u.y; });
    mounts.forEach(function (m) { var u = m.userData, x = -(cx * u.f) % u.w; if (x < 0) x += u.w; m.position.x = x - u.w * (u.k ? 1 : 0); });
  }

  /* ---------- ท่อนด่าน ---------- */
  function tl(x, y) { return x < 0 || x >= lv.W || y < 0 || y >= H ? 0 : lv.tiles[y * lv.rowW + x]; }
  function inst(g, m, list, sh, rc) {   // list: [x,y,z,sx,sy,sz,ry]
    if (!list.length) return null; var im = new T3.InstancedMesh(g, m, list.length), box = new T3.Box3();
    list.forEach(function (a, i) { tmpQ.setFromAxisAngle(UP, a[6] || 0); tmpM.compose(tmpV.set(a[0], a[1], a[2]), tmpQ, tmpS.set(a[3] || 1, a[4] || a[3] || 1, a[5] || a[3] || 1)); im.setMatrixAt(i, tmpM); });
    im.castShadow = !!sh; im.receiveShadow = rc !== false; im.computeBoundingSphere(); im.userData.own = 1; return im;
  }
  function buf(p, u, ix, c) { var g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new T3.BufferAttribute(new Float32Array(u), 2)); if (c) g.setAttribute('color', new T3.BufferAttribute(new Float32Array(c), 4)); g.setIndex(ix); g.computeVertexNormals(); g.userData = { own: 1 }; return g; }
  var ZB = -3.4, ZF = 1.5;
  function edgeN(x, s) { return Math.sin(x * 2.1 + s) * .06 + Math.sin(x * 5.3 + s * 2) * .035 + Math.sin(x * 11.7 + s) * .018; }
  function groundRun(G, x0, x1, cap0, cap1) {   // พื้นช่วง x0..x1 (หน่วยช่อง)
    var n = Math.max(1, Math.round((x1 - x0) * 3)), p = [], u = [], ix = [], sp = [], su = [], si = [], lp = [], lu = [], li = [], pp = [], pu = [], pi = [], pc = [], i, j, x, Zs = [ZB, -2.2, -1.1, -.5, .3, .9, 1.3, ZF], zn = Zs.length;
    function top(x, z) { var e = Math.min(cap0 ? x - x0 : 9, cap1 ? x1 - x : 9); return (Math.abs(z) > .9 ? .05 * Math.sin(x * 1.3 + z * 2) + .03 * Math.sin(x * 3.1 - z) : 0) * Math.min(1, e * 2) - (z >= ZF - .01 ? .07 : 0) - (e < .06 ? .06 : 0); }
    for (i = 0; i <= n; i++) {
      x = x0 + (x1 - x0) * i / n; var fz = ZF + edgeN(x, 1);
      for (j = 0; j < zn; j++) { var z = j === zn - 1 ? fz : Zs[j]; p.push(x, top(x, Zs[j]), z); u.push(x * .30, -z * .30); }
      // หน้าตัดดินด้านหน้า
      for (j = 0; j < 5; j++) { var y = (j ? -.05 : -.15) - j * .85; sp.push(x, y, fz - (j ? .06 : .09) + (j ? .05 * Math.sin(x * 1.7 + j * 2.1) + .04 * Math.sin(x * 4.3 + j) - j * .03 : 0)); su.push(x * .34, y * .34); }
      // ขอบหญ้าห้อย
      var dl = .20 + .10 * Math.abs(Math.sin(x * 3.3)) + .09 * Math.abs(Math.sin(x * 7.9 + 1)) + (i % 2 ? .07 : 0); lp.push(x, -.050, fz - .10, x, -.10 - dl * .4, fz + .045, x, -.06 - dl, fz + .005); lu.push(x * .30, .02, x * .30, -.10, x * .30, -.22);
      var w0 = -.62 + edgeN(x, 4) * 1.6, w1 = .72 + edgeN(x, 9) * 1.6, en = Math.min(cap0 ? (x - x0) * 1.4 : 1, cap1 ? (x1 - x) * 1.4 : 1, 1); [[w0 - .28, 0], [w0, .9], [w1, .9], [w1 + .24, 0]].forEach(function (q) { pp.push(x, .012, q[0]); pu.push(x * .24, q[0] * .24); pc.push(1, 1, 1, q[1] * en); });
    }
    for (i = 0; i < n; i++) { for (j = 0; j < zn - 1; j++) { var a = i * zn + j; ix.push(a, a + 1, a + zn, a + zn, a + 1, a + zn + 1); } for (j = 0; j < 4; j++) { a = i * 5 + j; si.push(a, a + 1, a + 5, a + 5, a + 1, a + 6); } for (j = 0; j < 2; j++) { a = i * 3 + j; li.push(a, a + 1, a + 3, a + 3, a + 1, a + 4); } for (j = 0; j < 3; j++) { a = i * 4 + j; pi.push(a, a + 1, a + 4, a + 4, a + 1, a + 5); } }
    // ผนังด้านข้างของหลุม
    [[x0, cap0, 1], [x1, cap1, 0]].forEach(function (c) { if (!c[1]) return; var b = sp.length / 3, m = 6; for (var k = 0; k <= m; k++) { var z = ZB + (ZF + edgeN(c[0], 1) - .06 - ZB) * k / m; for (var y = 0; y < 4; y++) { sp.push(c[0] + (c[2] ? -1 : 1) * (y ? .05 * Math.sin(z * 3 + y * 2) + y * .05 : .02), -.05 - y * 1.1, z); su.push(z * .34 + .3, -y * 1.1 * .34); } } for (k = 0; k < m; k++) for (y = 0; y < 3; y++) { var a = b + k * 4 + y; if (c[2]) si.push(a, a + 1, a + 4, a + 4, a + 1, a + 5); else si.push(a, a + 4, a + 1, a + 4, a + 5, a + 1); } });
    function add(g, m, cs) { var me = new T3.Mesh(g, m); me.receiveShadow = true; me.castShadow = !!cs; G.add(me); return me; }
    add(buf(p, u, ix), mat.grass); add(buf(sp, su, si), mat.soil); add(buf(lp, lu, li), mat.grass); add(buf(pp, pu, pi, pc), mat.path).renderOrder = 1;
  }
  function buildChunk(ci) {
    var G = new T3.Group(), x0 = ci * CH, x1 = Math.max(x0, Math.min(lv.W, x0 + CH)), C = { g: G, q: [], bricks: null, blocks: {} }, x, y, L_ = { brick: [], stone: [], tuft: [], flower: [], bush: [], rock: [], used: [], qb: [], tree: [[], [], []] }, sd = lv.seed | 0;
    // พื้น
    var s = null; for (x = Math.max(x0, DOOR_X + 1); x <= x1; x++) { var gr = x < x1 && tl(x, GY) === T.GROUND; if (gr && s === null) s = x; if (!gr && s !== null) { groundRun(G, s, x, s > DOOR_X + 1 && tl(s - 1, GY) !== T.GROUND, x < lv.W && tl(x, GY) !== T.GROUND); s = null; } }
    if (ci < 0) groundRun(G, x0, x0 + CH, false, false); else if (x0 + CH > lv.W) groundRun(G, Math.max(x0, lv.W), x0 + CH, false, false);
    // น้ำในหลุม และทุ่งด้านหลัง
    G.add(meadow(x0)); G.add(bank(x0));
    for (x = Math.max(x0, DOOR_X + 1); x < x1; x++) if (tl(x, GY) !== T.GROUND) { if (!geo.water) { var w1 = new T3.PlaneGeometry(1, 4.5).rotateX(-Math.PI / 2), w2 = new T3.PlaneGeometry(1, 3); w1.translate(0, 0, -.95); w2.translate(0, -1.5, 1.3); geo.water = T3.mergeGeometries([w1, w2]); } var wa = new T3.Mesh(geo.water, mat.water); wa.position.set(x + .5, -1.5, 0); G.add(wa); }
    for (x = x0; x < x1; x++) for (y = 0; y < H; y++) {
      var t = tl(x, y); if (!t || x <= DOOR_X) continue; var cx = x + .5, cy = GY - y - .5;
      if (t === T.BRICK) { C.blocks[y * lv.rowW + x] = ['brick', L_.brick.length, cx, cy]; L_.brick.push([cx, cy, 0]); }
      else if (t === T.STONE) L_.stone.push([cx, cy, 0, 1, 1, 1, 0]);
      else if (t === T.QBLOCK || t === T.USED) C.q.push({ key: y * lv.rowW + x, x: cx, y: cy, tx: x, ty: y });
      else if (t === T.PIPE && tl(x - 1, y) !== T.PIPE && tl(x, y - 1) !== T.PIPE) { var h = 0; while (tl(x, y + h) === T.PIPE) h++; pipe(G, x + 1, h); }
    }
    for (x = Math.max(x0, DOOR_X + 1); x < x1; x++) {
      if (tl(x, GY) !== T.GROUND) continue; var ed = tl(x + 1, GY) !== T.GROUND || tl(x - 1, GY) !== T.GROUND, free = tl(x, GY - 1) === T.EMPTY;
      for (var k = 0; k < 7; k++) { var r = hash(x * 13 + k, sd), r2 = hash(x * 17 + k, sd + 5), z = k < 5 ? -1.0 - r * 2.3 : 1.12 + r * .30, sc = k < 5 ? .38 + r2 * .42 : .20 + r2 * .14; if (ed && r2 < .4) continue; L_.tuft.push([x + r2, -.04, z, sc * 1.2, sc, sc, r * 6]); }
      var m = hash(x * 7919, sd); if (m < .24 && !ed) L_.flower.push([x + .5, -.03, -1.35 - m * 4, .55, .55, .55, m * 40]); if (m > .90 && !ed) L_.bush.push([x + .5, -.05, -2.2 - (m - .9) * 5, .95 + m * .35, 0, 0, m * 60]); if (m > .47 && m < .52 && !ed) L_.rock.push([x + .4, .02, -1.9, .22 + (m - .47) * 5, 0, 0, m * 90]);
      if (m > .60 && m < .66 && !ed && free) L_.flower.push([x + .3, -.05, 1.22, .32, .32, .32, m * 30]);
    }
    // ต้นไม้ด้านหลัง
    for (x = x0; x < x0 + CH; x += 2) { var a = hash(x * 31, sd + 1), b = hash(x * 37, sd + 2), c = hash(x * 41, sd + 3), zz = -8 - b * 34; if (x < DOOR_X + 2 && zz > -9) zz -= 6; if (a < .72) { var ti = Math.floor(c * 2.99), sz = .95 + c * .75; L_.tree[ti].push([x + a * 2, mh(x + a * 2, zz) - .15, zz, sz, sz * (1 + .25 * b), sz, c * 20]); } if (a > .55) L_.bush.push([x + b * 2, mh(x + b * 2, -5.6 - c * 5) - .05, -5.6 - c * 5, 1.3 + c, 0, 0, c * 9]); if (a < .3 && Q > 0) for (var w = 0; w < 5; w++) { var wx = x + hash(x + w, 7) * 2, wz = -5 - hash(x + w, 9) * 5; L_.tuft.push([wx, mh(wx, wz) - .04, wz, .9, .7, .9, w * 2]); } }
    [inst(geo.stone, mat.stone, L_.stone, 1), inst(geo.tuft, mat.blade, Q ? L_.tuft : L_.tuft.filter(function (_, i) { return i % 2; }), 0), inst(geo.tuft, mat.flower, L_.flower, 0), inst(geo.bush, mat.leaf, L_.bush, 1), inst(geo.rock, mat.stone, L_.rock, 1)].forEach(function (m) { if (m) G.add(m); });
    [0, 1, 2].forEach(function (i) { var a = inst(geo.tree[i].trunk, mat.bark, L_.tree[i], 1), b = inst(geo.tree[i].leaf, mat.leaf, L_.tree[i], 1); if (a) G.add(a, b); });
    C.bricks = inst(geo.block, mat.brick, L_.brick, 1); if (C.bricks) G.add(C.bricks);
    C.q.forEach(function (q) { var g = new T3.Group(), a = new T3.Mesh(geo.q, mat.q), f = new T3.Mesh(geo.qf, mat.brass); a.castShadow = f.castShadow = true; g.add(a, f); g.position.set(q.x, q.y, 0); q.g = g; q.box = a; q.fr = f; q.used = null; G.add(g); });
    // เช็คพอยต์
    lv.checkpoints.forEach(function (cp, i) { if (cp.tx >= x0 && cp.tx < x0 + CH) G.add(flagPole(cp.tx + .3, -.9, 1.9, .95, .55, i)); });
    var fx = lv.finishX / TS; if (fx >= x0 && fx < x0 + CH) G.add(flagPole(fx + .1, -.35, 7, 1.9, 1.15, -1));
    var ca = lv.castleX / TS; if (ca >= x0 && ca < x0 + CH) G.add(castle(ca + 2));
    G.traverse(function (m) { if (m !== G && !m.isGroup) { m.updateMatrix(); m.matrixAutoUpdate = false; } }); flags.forEach(function (f) { f.f.matrixAutoUpdate = true; }); C.on = false; chunks[ci] = C; cold.push(C); return C;
  }
  function mh(x, z) { var d = -z - 3.4; return -.55 + Math.min(1, d / 8) * .5 + d * .055 + Math.sin(x * .13 + z * .2) * .35 * Math.min(1, d / 5) + Math.sin(x * .31 - z * .11) * .18 * Math.min(1, d / 5); }
  function meadow(x0) { var nx = 10, nz = 12, p = [], u = [], ix = []; for (var i = 0; i <= nx; i++) for (var j = 0; j <= nz; j++) { var x = x0 + CH * i / nx, t = j / nz, z = -3.0 - t * t * 58; p.push(x, mh(x, z), z); u.push(x * .22, -z * .22); } for (i = 0; i < nx; i++) for (j = 0; j < nz; j++) { var a = i * (nz + 1) + j; ix.push(a, a + nz + 1, a + 1, a + nz + 1, a + nz + 2, a + 1); } var g = buf(p, u, ix), n = g.attributes.normal; for (i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); var m = new T3.Mesh(g, mat.grass); m.receiveShadow = true; return m; }
  function bank(x0) { var p = [], u = [], ix = []; for (var i = 0; i <= 10; i++) { var x = x0 + CH * i / 10; [[mh(x, -3) + .02, -3.0], [-1.2, -3.0 + .1 * Math.sin(x * 2)], [-4, -2.8]].forEach(function (q) { p.push(x, q[0], q[1]); u.push(x * .34, q[0] * .34); }); } for (i = 0; i < 10; i++) for (var j = 0; j < 2; j++) { var a = i * 3 + j; ix.push(a, a + 1, a + 3, a + 3, a + 1, a + 4); } var m = new T3.Mesh(buf(p, u, ix), mat.soil); m.receiveShadow = true; return m; }
  function pipe(G, cx, h) {
    if (!geo.pipeB) { geo.pipeB = new T3.CylinderGeometry(.84, .84, 1, 36, 1, true); geo.pipeT = new T3.LatheGeometry([[.70, -.42], [.98, -.42], [1.0, -.38], [1.0, -.05], [.96, 0], [.80, 0], [.76, -.05], [.76, -.9]].map(function (q) { return new T3.Vector2(q[0], q[1]); }), 40); geo.pipeD = new T3.CircleGeometry(.77, 24).rotateX(-Math.PI / 2); geo.bolt = new T3.SphereGeometry(.052, 10, 6); }
    var g = new T3.Group(), b = new T3.Mesh(geo.pipeB, mat.pipe), t = new T3.Mesh(geo.pipeT, mat.pipe), d = new T3.Mesh(geo.pipeD, mat.dark); b.scale.y = h; b.position.y = h / 2 - .1; t.position.y = h; d.position.y = h - .8; [b, t].forEach(function (m) { m.castShadow = m.receiveShadow = true; });
    g.add(b, t, d); var bl = []; for (var i = 0; i < 14; i++) { var a = i / 14 * 6.2832; bl.push([Math.cos(a) * 1.0, h - .22, Math.sin(a) * 1.0]); } g.add(inst(geo.bolt, mat.bolt, bl)); g.position.set(cx, 0, -.15); G.add(g);
  }
  function cloth(w, h, color, txt) {
    var c = document.createElement('canvas'); c.width = 128; c.height = 80; var x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 128, 80); if (txt) { x.font = '900 44px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(txt, 64, 42); } else { for (var i = 0; i < 8; i++) for (var j = 0; j < 5; j++) if ((i + j) % 2) { x.fillStyle = '#14171c'; x.fillRect(i * 16, j * 16, 16, 16); } }
    var t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; var m = new T3.MeshStandardMaterial({ map: t, side: T3.DoubleSide, roughness: .85 });
    m.onBeforeCompile = function (s) { s.uniforms.uT = uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <beginnormal_vertex>', 'float fx=position.x/' + w.toFixed(2) + '; float ph=fx*6.-uT*6.; vec3 objectNormal=normalize(vec3(-cos(ph)*.55*fx,0.,1.));').replace('#include <begin_vertex>', 'vec3 transformed=position; transformed.z+=sin(ph+position.y*1.5)*.13*fx; transformed.y-=fx*fx*.08;'); }; m.customProgramCacheKey = function () { return 'cl' + w; };
    var g = new T3.PlaneGeometry(w, h, 14, 4); g.translate(w / 2, 0, 0); var me = new T3.Mesh(g, m); me.castShadow = true; return me;
  }
  function flagPole(x, z, h, w, fh, idx) {
    var g = new T3.Group(), p = new T3.Mesh(new T3.CylinderGeometry(.045, .06, h, 12), mat.steel), b = new T3.Mesh(new T3.SphereGeometry(idx < 0 ? .16 : .09, 18, 12), mat.gold), s = new T3.Mesh(new T3.CylinderGeometry(.2, .26, .18, 16), mat.stone), f = cloth(w, fh, idx < 0 ? '#f4f4f0' : '#8b939c', idx < 0 ? '' : String(idx + 1));
    p.position.y = h / 2; b.position.y = h + .05; s.position.y = .06; f.position.set(.04, h - fh * .62, 0); [p, b, s].forEach(function (m) { m.castShadow = true; }); g.add(p, b, s, f); g.position.set(x, 0, z); flags.push({ i: idx, f: f, top: h - fh * .62, on: null }); return g;
  }
  function sign(txt, w, h, bg, fg) { var c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); var x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 512, c.height); x.font = '700 ' + Math.round(c.height * .56) + 'px ' + (window.Render ? Render.FONT : 'sans-serif'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = fg; x.fillText(txt, 256, c.height * .53); var t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; return new T3.Mesh(new T3.PlaneGeometry(w, h), new T3.MeshStandardMaterial({ map: t, roughness: .8 })); }
  function castle(cx) {
    var g = new T3.Group(); function add(geo_, m, x, y, z, rp) { var me = new T3.Mesh(geo_, m); me.position.set(x, y, z); me.castShadow = me.receiveShadow = true; g.add(me); return me; }
    function uvs(gm, sx, sy) { var u = gm.attributes.uv; for (var i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * sx, u.getY(i) * sy); return gm; }
    add(uvs(new T3.BoxGeometry(5, 4.4, 3), 2.2, 2), mat.castle, 0, 2.2, -2.6);
    for (var i = 0; i < 6; i++) add(uvs(new T3.BoxGeometry(.52, .6, .5), .3, .3), mat.castle, -2.2 + i * .88, 4.65, -1.3);
    [[-2.6, 6.2, -1.7, 1.0], [2.6, 6.2, -1.7, 1.0], [0, 7.8, -3.6, 1.25]].forEach(function (t, k) { add(uvs(new T3.CylinderGeometry(t[3], t[3] * 1.08, t[1], 28), 3, t[1] / 2.2), mat.castle, t[0], t[1] / 2, t[2]); add(uvs(new T3.CylinderGeometry(t[3] * 1.18, t[3], .5, 28), 3, .3), mat.castle, t[0], t[1] + .2, t[2]); add(uvs(new T3.ConeGeometry(t[3] * 1.42, 2.3, 28), 5, 2), mat.roof, t[0], t[1] + 1.55, t[2]); var p = add(new T3.CylinderGeometry(.03, .03, .9, 6), mat.steel, t[0], t[1] + 3.0, t[2]), f = cloth(.8, .42, ['#b3262e', '#1e4fa0', '#e0a92a'][k], ' '); f.position.set(t[0] + .03, t[1] + 3.2, t[2]); g.add(f); var w = add(new T3.BoxGeometry(.28, .7, .1), mat.dark, t[0], t[1] * .72, t[2] + t[3] * 1.01); });
    var sh = new T3.Shape(); sh.moveTo(-.85, 0); sh.lineTo(-.85, 1.7); sh.absarc(0, 1.7, .85, Math.PI, 0, true); sh.lineTo(.85, 0); var gt = new T3.ExtrudeGeometry(sh, { depth: .12, bevelEnabled: false, curveSegments: 18 }); add(gt, mat.dark, 0, 0, -1.12);
    var rg = new T3.TorusGeometry(.95, .14, 10, 26, Math.PI); add(rg, mat.stone, 0, 1.7, -1.05); add(new T3.BoxGeometry(.28, 1.7, .28), mat.stone, -.95, .85, -1.05); add(new T3.BoxGeometry(.28, 1.7, .28), mat.stone, .95, .85, -1.05);
    [-.42, .42].forEach(function (x) { var d = add(new T3.BoxGeometry(.8, 1.9, .08), mat.wood, x + Math.sign(x) * .78, .95, -.72); d.rotation.y = Math.sign(x) * -1.15; });
    var s = sign('จบด่าน', 2.6, .62, '#4a2c18', '#ffe9b8'); s.position.set(0, 3.35, -1.06); g.add(s); g.position.set(cx, 0, 0); return g;
  }

  /* ---------- ห้องเรียนเริ่มต้น ---------- */
  function room() {
    var g = new T3.Group(), D = DOOR_X; function add(gm, m, x, y, z, sh) { var me = new T3.Mesh(gm, m); me.position.set(x, y, z); me.receiveShadow = true; me.castShadow = sh !== false; g.add(me); return me; }
    function uvb(w, h, d, s) { var gm = new T3.BoxGeometry(w, h, d), u = gm.attributes.uv, n = gm.attributes.normal, p = gm.attributes.position; for (var i = 0; i < u.count; i++) { if (Math.abs(n.getZ(i)) > .5) u.setXY(i, p.getX(i) * s, p.getY(i) * s); else if (Math.abs(n.getY(i)) > .5) u.setXY(i, p.getZ(i) * s, p.getX(i) * s); else u.setXY(i, p.getZ(i) * s, p.getY(i) * s); } return gm; }
    add(uvb(D + 1.04, .5, 5.4, .33), mat.wood, D / 2 + .5, -.25, -1.1); add(uvb(D + 1.0, 3.4, 5.1, .33), mat.castle, D / 2 + .5, -2.2, -1.1);
    add(new T3.BoxGeometry(D + .8, 13, .3), mat.plaster, D / 2 + .5, 6.4, -3.75); add(new T3.BoxGeometry(D + .1, 2.6, .12), mat.wain, D / 2 + .5, 1.3, -3.56); add(new T3.BoxGeometry(D + .1, .14, .22), mat.wood, D / 2 + .5, 2.65, -3.52); add(new T3.BoxGeometry(D + .1, .22, .2), mat.wood, D / 2 + .5, .11, -3.52);
    add(uvb(1, 13, 5, .4), mat.brick, .5, 6.4, -1.2); add(uvb(1, 10, 3.1, .4), mat.brick, D + .5, 8, -1.95); add(uvb(1, 10, 1.3, .4), mat.brick, D + .5, 8, .2); add(uvb(1, 3, 1.1, .4), mat.brick, D + .5, 1.5, -2.95);
    add(new T3.BoxGeometry(D + 1.8, .4, 5.6), mat.wood, D / 2 + .5, 12.7, -1.1);
    // กระดาน
    var bc = document.createElement('canvas'); bc.width = 1024; bc.height = 512; boardTex = new T3.CanvasTexture(bc); boardTex.colorSpace = T3.SRGBColorSpace; boardTex.anisotropy = 4; boardMsg = null;
    add(new T3.BoxGeometry(6.6, 3.5, .14), mat.wood, 5.4, 5.0, -3.53); var bd = add(new T3.PlaneGeometry(6.2, 3.1), new T3.MeshStandardMaterial({ map: boardTex, roughness: .9 }), 5.4, 5.0, -3.45, false); add(new T3.BoxGeometry(6.2, .09, .28), mat.wood, 5.4, 3.27, -3.36);
    [0, 1, 2].forEach(function (i) { var c = add(new T3.CylinderGeometry(.035, .035, .26, 8), new T3.MeshStandardMaterial({ color: [0xffffff, 0xffd46a, 0xff9a9a][i] }), 4 + i * .5, 3.35, -3.3); c.rotation.z = Math.PI / 2; });
    // หน้าต่างมองเห็นท้องฟ้า
    [10.2, 13].forEach(function (x) { add(new T3.BoxGeometry(2.3, 3.2, .2), mat.white, x, 5.1, -3.55); add(new T3.PlaneGeometry(2.0, 2.9), new T3.MeshBasicMaterial({ map: skyPic(), toneMapped: false }), x, 5.1, -3.44, false); add(new T3.BoxGeometry(.07, 2.9, .06), mat.white, x, 5.1, -3.42); add(new T3.BoxGeometry(2.0, .07, .06), mat.white, x, 5.1, -3.42); add(new T3.BoxGeometry(2.5, .1, .42), mat.white, x, 3.46, -3.4); });
    // โต๊ะ เก้าอี้ แนวหลัง
    [2.4, 4.6, 6.8, 9, 11.2, 13.2].forEach(function (x, i) { var dz = -2.55; add(uvb(1.25, .07, .62, .8), mat.wood, x, 1.05, dz); [[-.55, -.24], [.55, -.24], [-.55, .24], [.55, .24]].forEach(function (q) { add(new T3.CylinderGeometry(.022, .022, 1.03, 8), mat.steel, x + q[0], .51, dz + q[1]); }); add(uvb(.5, .05, .46, .8), mat.wood, x, .6, dz - .55); add(uvb(.5, .42, .05, .8), mat.wood, x, 1.05, dz - .78); if (i % 2) { var bk = add(new T3.BoxGeometry(.34, .07, .25), new T3.MeshStandardMaterial({ color: [0xb3262e, 0x2a5fa8, 0x1f6b4f][i % 3], roughness: .7 }), x - .2, 1.12, dz); bk.rotation.y = .4; } });
    // โคมไฟ
    [4, 8.5, 12.5].forEach(function (x) { add(new T3.CylinderGeometry(.012, .012, 3.6, 6), mat.dark, x, 10.7, -1.4); add(new T3.ConeGeometry(.52, .42, 26, 1, true), new T3.MeshStandardMaterial({ color: 0x24483f, roughness: .4, metalness: .4, side: T3.DoubleSide }), x, 8.8, -1.4); add(new T3.SphereGeometry(.17, 14, 10), mat.glow, x, 8.66, -1.4, false); });
    // กระถางต้นไม้
    var pt = add(new T3.CylinderGeometry(.3, .21, .5, 20), new T3.MeshStandardMaterial({ color: 0xb5633c, roughness: .85 }), 1.5, .25, -2.7); var bu = new T3.Mesh(geo.bush, mat.leaf); bu.position.set(1.5, .4, -2.7); bu.scale.setScalar(1.05); bu.castShadow = true; g.add(bu);
    doorM = new T3.Group(); var dw = new T3.Mesh(uvb(.22, 3, 2.1, .5), mat.wood); dw.castShadow = true; doorM.add(dw); [-.62, .62].forEach(function (y) { var p = new T3.Mesh(new T3.BoxGeometry(.28, 1, 1.5), mat.wood); p.position.y = y; doorM.add(p); }); var kn = new T3.Mesh(new T3.SphereGeometry(.09, 14, 10), mat.gold); kn.position.set(-.17, -.1, .85); doorM.add(kn); doorM.position.set(D + .5, 1.5, -.4); g.add(doorM);
    return g;
  }
  var skyP = null;
  function skyPic() { if (skyP) return skyP; var c = document.createElement('canvas'); c.width = 128; c.height = 192; var x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 192); g.addColorStop(0, '#5fa3e6'); g.addColorStop(.7, '#cfe8f7'); g.addColorStop(.72, '#7fa65a'); g.addColorStop(1, '#5d8a3c'); x.fillStyle = g; x.fillRect(0, 0, 128, 192); x.filter = 'blur(5px)'; x.fillStyle = 'rgba(255,255,255,.9)';[[30, 60, 22], [52, 54, 26], [74, 62, 20], [100, 96, 18], [84, 98, 14]].forEach(function (p) { x.beginPath(); x.arc(p[0], p[1], p[2], 0, 7); x.fill(); }); skyP = new T3.CanvasTexture(c); skyP.colorSpace = T3.SRGBColorSpace; return skyP; }
  function board(msg) {
    if (msg === boardMsg || !boardTex) return; boardMsg = msg; var c = boardTex.image, x = c.getContext('2d'), F = window.Render ? Render.FONT : 'sans-serif', g = x.createLinearGradient(0, 0, 1024, 512); g.addColorStop(0, '#1f4a3d'); g.addColorStop(1, '#173a30'); x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
    x.globalAlpha = .07; x.fillStyle = '#fff'; for (var i = 0; i < 26; i++) { x.save(); x.translate(hash(i, 1) * 1024, hash(i, 2) * 512); x.rotate(hash(i, 3) - .5); x.fillRect(-140, -14, 280, 28); x.restore(); } x.globalAlpha = 1;
    x.textAlign = 'center'; x.fillStyle = '#f5f7f2'; x.font = '700 92px ' + F; x.fillText('ห้องเรียนเคมี', 512, 170); x.fillStyle = '#ffe79a'; x.font = '700 72px ' + F; x.fillText(msg || '', 512, 305); x.fillStyle = '#bfe3d4'; x.font = '600 52px ' + F; x.fillText('H₂O      CO₂      NaCl', 512, 430); boardTex.needsUpdate = true;
  }

  /* ---------- เปิด/ปิดด่าน ---------- */
  function own(o) { o.traverse(function (m) { if (m.isInstancedMesh) m.dispose(); if (m.geometry && m.geometry.userData && m.geometry.userData.own) m.geometry.dispose(); }); }
  function open(level) {
    if (!init()) return false; closeLevel(); lv = level; world = new T3.Group(); scene.add(world); flags = []; roomG = room(); world.add(roomG); camS.init = false;
    coinMesh = new T3.InstancedMesh(geo.coin, mat.gold, 60); coinMesh.frustumCulled = false; coinMesh.castShadow = true; coinMesh.count = 0; world.add(coinMesh);
    if (!geo.slime) { geo.slime = slimeGeo(); mat.slime = [0xd9571f, 0x7a35b8, 0x2f9a48].map(function (c) { var m = new T3.MeshStandardMaterial({ vertexColors: true, color: 0xffffff, roughness: .13, metalness: 0 }); m.userData.c = c; var C = new T3.Color(c); m.onBeforeCompile = function (s) { s.uniforms.uC = { value: C }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uC;').replace('#include <color_fragment>', 'float isB=step(vColor.r,.001); diffuseColor.rgb=mix(vColor.rgb,uC,isB);').replace('#include <emissivemap_fragment>', 'float fr=1.-abs(dot(normalize(vViewPosition),normal)); totalEmissiveRadiance+=uC*isB*(pow(fr,2.2)*.95+.10);'); }; return m; }); }
    enemyM = []; raise(); if (lvl !== playLvl && !qLock) setLvl(playLvl); makeKit();
    // สร้างฉากทั้งด่านไว้ตั้งแต่ก่อนออกวิ่ง (จำกัดเวลาโหลด ที่เหลือทยอยทำ) จะได้ไม่สะดุดกลางทาง
    var t0 = performance.now(), n = Math.floor((lv.W + 20) / CH); for (var i = -1; i <= n && i < KEEP && performance.now() - t0 < 700; i++) buildChunk(i); last = n; shNow = 3; return true;
  }
  var cold = [], KEEP = 60, last = 0, kit = null, warmCam = null, fno = 0;
  // ชุดวัตถุที่จะเจอระหว่างทาง วาดจิ๋วไว้หนึ่งครั้งตอนเริ่ม ให้การ์ดจอเตรียมคำสั่งครบก่อน
  function makeKit() {
    kit = new T3.Group(); function a(g, m) { var o = new T3.Mesh(g, m); o.castShadow = true; kit.add(o); }
    mat.slime.forEach(function (m) { a(geo.slime, m); }); a(geo.q, mat.used); a(geo.q, mat.q); a(geo.qf, mat.brass); a(geo.blob, mat.blob); var co = new T3.InstancedMesh(geo.coin, mat.gold, 1); co.setMatrixAt(0, new T3.Matrix4()); co.castShadow = true; kit.add(co);
    kit.traverse(function (o) { o.frustumCulled = false; }); kit.scale.setScalar(.0005); kit.userData.fresh = true;
  }
  // ส่งข้อมูลฉากใหม่เข้าการ์ดจอล่วงหน้า โดยวาดลงจุดเดียวแล้วล้างทิ้ง
  function warm() {
    var L_ = cold.length > 3 && fno > 2 ? cold.splice(0, 1) : cold.splice(0, cold.length), hid = [], F = [];
    world.children.forEach(function (o) { if (o.visible) { hid.push(o); o.visible = false; } });
    L_.forEach(function (C) { C.g.visible = true; world.add(C.g); C.g.traverse(function (o) { if (o.frustumCulled) { o.frustumCulled = false; F.push(o); } }); });
    R.shadowMap.needsUpdate = false; R.setViewport(0, 0, 1, 1); R.render(scene, cam); R.setViewport(0, 0, W, Hh);
    F.forEach(function (o) { o.frustumCulled = true; }); L_.forEach(function (C) { if (!C.on) world.remove(C.g); }); hid.forEach(function (o) { o.visible = true; });
  }
  function slimeGeo() {
    var col = { a: [0, 0, 0], b: [.95, .94, .90], c: [.012, .009, .012], d: [3, 3, 3], e: [.10, .03, .02] }, a = Avatar.loPart('x_slime').map(function (s) { var p = new Float32Array(s.n * 3), n = new Float32Array(s.n * 3), c = new Float32Array(s.n * 3), ix = new Uint16Array(s.m), mt = s.m / 3, i; for (i = 0; i < s.n; i++) { p[i * 3] = s.p[i] / 65535 * 2 - 1; p[i * 3 + 1] = s.p[s.n + i] / 65535 * 2 - .1; p[i * 3 + 2] = s.p[2 * s.n + i] / 65535 * 2 - 1; n[i * 3] = s.no[i] / 127; n[i * 3 + 1] = s.no[s.n + i] / 127; n[i * 3 + 2] = s.no[2 * s.n + i] / 127; c.set(col[s.zone], i * 3); } for (i = 0; i < mt; i++) { ix[i * 3] = s.ix[i]; ix[i * 3 + 1] = s.ix[mt + i]; ix[i * 3 + 2] = s.ix[2 * mt + i]; } var g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(p, 3)); g.setAttribute('normal', new T3.BufferAttribute(n, 3)); g.setAttribute('color', new T3.BufferAttribute(c, 3)); g.setIndex(new T3.BufferAttribute(ix, 1)); return g; });
    return T3.mergeGeometries(a);
  }
  function closeLevel() {
    Object.keys(avs).forEach(dropAv); Object.keys(chunks).forEach(function (k) { own(chunks[k].g); }); chunks = {}; cold = []; kit = null; fno = 0; cmp = null; if (sun) sun.castShadow = Q > 1; if (coinMesh) { coinMesh.dispose(); coinMesh = null; } if (world) { own(world); scene.remove(world); } world = null; lv = null; doorM = null; enemyM = []; flags = [];
  }
  function dropChunk(n) { var G = chunks[n].g; own(G); world.remove(G); cold = cold.filter(function (C) { return C !== chunks[n]; }); flags = flags.filter(function (f) { var p = f.f; while (p) { if (p === G) return false; p = p.parent; } return true; }); delete chunks[n]; }
  function dropAv(k) { if (avs[k]) { avs[k].a.dispose(); if (avs[k].b) world && world.remove(avs[k].b); delete avs[k]; } }
  function attach(h) { if (!init()) return false; host = h; if (canvas.parentNode !== h) h.insertBefore(canvas, h.firstChild); return true; }
  var szK = '';
  function size(w, h) { W = w; Hh = h; if (!R) return; var k = w + '|' + h + '|' + dpr; if (k !== szK) { szK = k; R.setPixelRatio(dpr); R.setSize(w, h, true); } cam.aspect = w / h; cam.updateProjectionMatrix(); }

  /* ---------- วาดหนึ่งเฟรม ----------
   * o: { cx: กึ่งกลางภาพ (px เกม), fy: ความสูงเท้าคนที่ตาม (px เกม), dt, time, door, msg, cp, finished, bump, players:[{id,x,y,h,f,a,vx,vy,av,hi,z,hide,blink}] } */
  function draw(o) {
    if (!lv) return; var dt = o.dt; uT.value = o.time; perf(true, o.slow); fno++;
    var cx = o.cx / TS, foot = Math.max(0, (GY * TS - o.fy) / TS), ty = Math.max(0, foot - 3.2) * .78, k = camS.init ? 1 - Math.exp(-dt * 4) : 1; if (foot > 20) ty = 0; camS.y += (ty - camS.y) * k; camS.init = true; camS.x = cx;
    var D = VIEW_H / 2 / Math.tan(FOV * Math.PI / 360), by = VIEW_H / 2 - 2.05 + camS.y; cam.position.set(cx, by + 2.5, D * .985); cam.lookAt(cx, by, 0); cam.updateMatrixWorld();
    moveBack(cx); var hw = VIEW_H * cam.aspect / 2;
    // แสงอาทิตย์ตามกล้อง (ปัดตำแหน่งให้ตรงพิกเซลเงา กันเงาสั่น)
    var sc = sun.shadow.camera, half = Math.min(16, hw + 3), px = 2 * half / sun.shadow.mapSize.x, sx = Math.round(cx / px) * px; if (sc.right !== half) { sc.left = -half; sc.right = half; sc.top = 13; sc.bottom = -9; sc.near = 1; sc.far = 70; sc.updateProjectionMatrix(); }
    sun.target.position.set(sx, 2, -2); sun.position.set(sx - 13, 27, 17);
    // ท่อนด่าน: สร้างทีละท่อนต่อเฟรม (ท่อนที่เห็นอยู่สร้างทันที)
    var c0 = Math.floor((cx - hw - 6) / CH), c1 = Math.floor((cx + hw + 9) / CH), v0 = Math.floor((cx - hw - 1) / CH), v1 = Math.floor((cx + hw + 1) / CH), made = 0, i;
    for (i = v0; i <= v1; i++) if (!chunks[i]) buildChunk(i); for (i = c0; i <= c1 && !made; i++) if (!chunks[i]) { buildChunk(i); made = 1; }
    if (!made && (fno % (o.door < 1 ? 3 : 45)) === 0) for (i = c1 + 1; i <= Math.min(last, c1 + KEEP - 8); i++) if (!chunks[i]) { buildChunk(i); break; }
    for (var ck in chunks) {
      var Ck = chunks[ck], near = ck >= c0 - 1 && ck <= c1 + 1; if (near !== Ck.on) { Ck.on = near; if (near) world.add(Ck.g); else world.remove(Ck.g); }
      if (!near && (ck < c0 - 12 || ck > c1 + KEEP)) { dropChunk(ck); }
    }
    if (cold.length) warm();
    lamp.intensity = .7 * Math.max(0, Math.min(1, (DOOR_X + 5 - cx) / 5));   // แสงไฟในห้องเรียน หรี่ลงเมื่อเดินออก (ไม่เปิดปิดดวงไฟ เพราะการ์ดจอต้องเตรียมคำสั่งใหม่ทั้งฉากจนสะดุด)
    roomG.visible = cx - hw < DOOR_X + 6; if (roomG.visible) { board(o.msg); if (doorM) doorM.position.y = 1.5 + 3.05 * (o.door || 0); }
    // กล่องคำถามและอิฐที่ถูกชน
    for (var n in chunks) {
      var C = chunks[n]; if (!C.on) continue; for (i = 0; i < C.q.length; i++) { var q = C.q[i], us = lv.tiles[q.key] === T.USED, bp = o.bump && o.bump[q.key]; if (us !== q.used) { q.used = us; q.box.material = us ? mat.used : mat.q; q.fr.material = us ? mat.used : mat.brass; } q.g.position.y = q.y + (bp ? Math.sin(Math.min(1, bp / .16) * Math.PI) * .28 : us ? 0 : Math.sin(o.time * 2.2 + q.x) * .045); q.g.rotation.y = us ? 0 : Math.sin(o.time * 1.1 + q.x) * .20; }
      if (C.bricks && (o.bump || C.dirty)) { var any = false; if (o.bump) for (var bk in o.bump) { var b = C.blocks[bk]; if (b) { any = true; tmpM.makeTranslation(b[2], b[3] + Math.sin(Math.min(1, o.bump[bk] / .12) * Math.PI) * .2, 0); C.bricks.setMatrixAt(b[1], tmpM); } } if (any || C.dirty) { if (!any) for (bk in C.blocks) { b = C.blocks[bk]; tmpM.makeTranslation(b[2], b[3], 0); C.bricks.setMatrixAt(b[1], tmpM); } C.bricks.instanceMatrix.needsUpdate = true; C.dirty = any; } }
    }
    // เหรียญ
    var m = 0; for (i = 0; i < lv.coins.length && m < 60; i++) { var co = lv.coins[i], x = co.x / TS; if (co.got || Math.abs(x - cx) > hw + 1) continue; tmpQ.setFromAxisAngle(UP, o.time * 2.6 + i * .5); tmpM.compose(tmpV.set(x, GY - co.y / TS + Math.sin(o.time * 3 + i) * .05, 0), tmpQ, tmpS.set(1.12, 1.12, 1.12)); coinMesh.setMatrixAt(m++, tmpM); } coinMesh.count = m; coinMesh.instanceMatrix.needsUpdate = true;
    // ศัตรู
    for (i = 0; i < lv.enemies.length; i++) {
      var e = lv.enemies[i], ex = (e.x + e.w / 2) / TS, vis = Math.abs(ex - cx) < hw + 1.5 && !(e.dead > .6), M = enemyM[i]; if (!vis) { if (M) M.visible = false; continue; }
      if (!M) { M = enemyM[i] = new T3.Mesh(geo.slime, mat.slime[i % 3]); M.castShadow = true; M.userData.px = ex; M.userData.r = 0; world.add(M); } M.visible = true;
      var ph = o.time * 6 + i, sq = e.dead ? .16 : 1 + Math.sin(ph) * .085, tg = ex < M.userData.px - 1e-5 ? -.95 : ex > M.userData.px + 1e-5 ? .95 : M.userData.r; M.userData.px = ex; M.userData.r += (tg - M.userData.r) * Math.min(1, dt * 7); M.rotation.y = M.userData.r; M.scale.set(1.12 / Math.sqrt(sq), 1.12 * sq, 1.12 / Math.sqrt(sq)); M.position.set(ex, 0, 0);
    }
    // ธง
    flags.forEach(function (f) { if (f.i >= 0) { var on = o.cp >= f.i; if (on !== f.on) { f.on = on; var cv2 = f.f.material.map.image, x = cv2.getContext('2d'); x.fillStyle = on ? '#1f8a4c' : '#8b939c'; x.fillRect(0, 0, 128, 80); x.fillStyle = '#fff'; x.fillText(String(f.i + 1), 64, 42); f.f.material.map.needsUpdate = true; } } else { var y = o.finished ? 1.7 : f.top; f.f.position.y += (y - f.f.position.y) * Math.min(1, dt * 1.6); } });
    // คน
    var seen = {}, born = 0, crowd = o.players.length > 12 && Q < 3; o.players.forEach(function (p, pi) {
      var x = p.x / TS + 1 / 3, on = !p.hide && Math.abs(x - cx) < hw + 1.5; if (!on) { var Z = avs[p.id]; if (Z) { if (Z.a.root.parent) { world.remove(Z.a.root); world.remove(Z.b); } seen[p.id] = 1; return; } if (p.hide || born || fno % 6) return; }   // นอกจอ: ถอดออกจากฉาก  คนใหม่: สร้างเตรียมไว้ทีละคน
      var A = avs[p.id], key = (Avatar.valid(p.av) ? p.av : Avatar.fallback(p.id)); if (A && (A.key !== key || A.hi !== !!p.hi)) { dropAv(p.id); A = null; }
      if (!A) { if (born && p.id !== o.players[o.players.length - 1].id && !p.hi) return; born = 1; A = avs[p.id] = { key: key, hi: !!p.hi, a: Avatar.create(key, { hi: p.hi && Q > 2 }), r: p.f < 0 ? -1 : 1, z: p.z || 0, dt: 0 }; A.a.root.scale.setScalar(SCALE); A.b = new T3.Mesh(geo.blob, mat.blob); A.b.renderOrder = 2; if (!p.hi) A.a.mesh.castShadow = Q === 3; }
      if (!on) { seen[p.id] = 1; return; } if (!A.a.root.parent) { world.add(A.a.root); world.add(A.b); }
      seen[p.id] = 1; A.a.root.visible = !(p.blink); var y = (GY * TS - p.y - (p.h || 36)) / TS, pose = p.a === 'walk' ? 'run' : p.a === 'jump' ? 'jump' : p.a === 'ask' ? 'think' : p.a === 'hurt' ? 'hurt' : p.a === 'cheer' ? 'cheer' : 'idle', front = pose === 'think' || pose === 'cheer';
      var want = front ? .35 * p.f : p.f * (Math.PI / 2 - (pose === 'idle' ? .62 : .30)); A.r += (want - A.r) * Math.min(1, dt * 13); A.a.root.rotation.set(0, A.r, 0, 'YXZ'); A.a.root.position.set(x, y, A.z);
      if (p.flip) { var th = 6.28318 * (1 - Math.pow(1 - p.flip, 1.7)), hc = .85 * SCALE; A.a.root.rotation.x = th; A.a.root.position.set(x - Math.sin(A.r) * Math.sin(th) * hc, y + hc * (1 - Math.cos(th)), A.z - Math.cos(A.r) * Math.sin(th) * hc); }
      A.dt += dt; if (!crowd || p.hi || (pi + fno) & 1) { A.a.update(A.dt, pose, { speed: Math.abs(p.vx === undefined ? 120 : p.vx) / TS / 1.9, vy: (p.vy || 0) / 420 }); A.dt = 0; }
      if (A.b) { var gy = groundY(x, y); A.b.visible = gy !== null && !p.blink && (Q < 2 || !p.hi); if (gy !== null) { var hh = Math.max(0, y - gy), s = Math.max(.25, 1 - hh / 5) * 1.05; A.b.position.set(x, gy + .02, A.z); A.b.scale.set(s, 1, s * .7); } }
    });
    Object.keys(avs).forEach(function (k) { if (!seen[k]) dropAv(k); });
    // เงา: เครื่องแรงคำนวณทุกเฟรม มือถือเฟรมเว้นเฟรม (ฉากไม่ขยับ ตามองไม่ออก)
    if (shNow > 0) shNow--; R.shadowMap.needsUpdate = Q > 2 || shNow > 0 || (fno & 1) === 0; if (kit && kit.userData.fresh) { kit.position.set(cx, 1, 0); world.add(kit); }
    R.render(scene, cam); if (kit && kit.userData.fresh) { kit.userData.fresh = false; world.remove(kit); }
  }
  function groundY(x, y) { var tx = Math.floor(x), ty = Math.max(0, Math.floor(GY - y - .05)); for (; ty < H; ty++) { var t = tl(tx, ty); if (t && t !== T.DOOR && t !== T.WALL) return GY - ty; } return null; }
  function project(px, py, z) { tmpV.set(px / TS, (GY * TS - py) / TS, z || 0).project(cam); return { x: (tmpV.x + 1) / 2 * W, y: (1 - tmpV.y) / 2 * Hh }; }
  function unproject(sx, sy) { var v = new T3.Vector3(sx / W * 2 - 1, 1 - sy / Hh * 2, .5).unproject(cam), d = v.sub(cam.position), t = -cam.position.z / d.z; return { x: (cam.position.x + d.x * t) * TS, y: GY * TS - (cam.position.y + d.y * t) * TS }; }

  /* ---------- เวทีโชว์ตัวละคร (หน้าแรก / ห้องแต่งตัว) ---------- */
  var st = null;
  function stage(h, o) {   // o: {list:[av], dx, mode:'home'|'dress'}
    stageStop(); if (!attach(h)) return null; closeLevel();
    var S = st = { h: h, o: o, g: new T3.Group(), avs: [], yaw: o.mode === 'dress' ? .25 : 0, tyaw: .25, t: 0, last: performance.now(), raf: 0, zoom: 0, tz: 0, focusY: .86, ftY: .86 };
    var gr = new T3.Mesh(new T3.CircleGeometry(60, 48).rotateX(-Math.PI / 2), mat.grass.clone()); gr.material.map = tex['grass.jpg']; var u = gr.geometry.attributes.uv; for (var i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 40, u.getY(i) * 40); gr.receiveShadow = true;
    if (o.mode === 'dress') { var pl = new T3.Mesh(new T3.CylinderGeometry(1.05, 1.15, .16, 56), mat.stone); pl.position.y = -.08; pl.receiveShadow = pl.castShadow = true; var rg = new T3.Mesh(new T3.TorusGeometry(1.06, .03, 10, 64).rotateX(Math.PI / 2), mat.brass); rg.position.y = -.01; S.g.add(pl, rg); gr.position.y = -.14; }
    S.g.add(gr); var tr = [[], [], []], bs = [], tf = [], fl = []; for (i = 0; i < 26; i++) { var a = hash(i, 71), b = hash(i, 72); tr[i % 3].push([(a - .5) * 46, -.2, -9 - b * 24, 1 + b * .7, 1.1 + a * .6, 1 + b * .7, a * 9]); } for (i = 0; i < 16; i++) bs.push([(hash(i, 81) - .5) * 26, -.15, -5.5 - hash(i, 82) * 5, 1.2 + hash(i, 83), 0, 0, i]); for (i = 0; i < 150; i++) { var tx = (hash(i, 91) - .5) * 17, tz = -5.5 + hash(i, 92) * 7.2; if (Math.abs(tx) < (o.mode === 'dress' ? 1.4 : 3.2) && tz > -1.1) continue; (i % 7 ? tf : fl).push([tx, -.16, tz, .42, .34 + hash(i, 93) * .25, .42, i]); }
    [0, 1, 2].forEach(function (k) { S.g.add(inst(geo.tree[k].trunk, mat.bark, tr[k], 1), inst(geo.tree[k].leaf, mat.leaf, tr[k], 1)); }); S.g.add(inst(geo.bush, mat.leaf, bs, 1), inst(geo.tuft, mat.blade, tf), inst(geo.tuft, mat.flower, fl)); scene.add(S.g);
    back.position.x = 0; moveBack(0); o.list.forEach(function (s, i) { setStage(i, s); });
    function loop(t) { if (st !== S) return; var dt = Math.min(.1, (t - S.last) / 1000); S.last = t; S.t += dt; stageFrame(S, dt); S.raf = requestAnimationFrame(loop); } S.raf = requestAnimationFrame(loop); return S;
  }
  function setStage(i, s) { if (!st) return; var S = st, old = S.avs[i]; if (old && old.str === s) return; var n = S.o.list.length, a = Avatar.create(s, { hi: true, onReady: function () { if (old) old.dispose(); if (S.pend && S.pend[i] !== a) return; a.root.visible = true; } }); S.pend = S.pend || {}; if (S.pend[i] && S.pend[i] !== old) S.pend[i].dispose(); S.pend[i] = a; if (old) { a.root.visible = false; a.t = old.t; a.cur = old.cur; } a.root.position.set((i - (n - 1) / 2) * (S.o.dx || .9), 0, (i % 2 ? -.45 : 0)); S.avs[i] = a; S.g.add(a.root); }
  var HP = ['wave', 'model', 'idle', 'cheer', 'model', 'wave'];
  function stageFrame(S, dt) {
    var w = S.h.clientWidth, h = S.h.clientHeight; if (w < 2 || h < 2) return; if (w !== W || h !== Hh || S.dp !== dpr) { S.dp = dpr; size(w, h); } uT.value = S.t; perf(false); lamp.intensity = 0; R.shadowMap.needsUpdate = true;
    var d = S.o.mode === 'dress', as = w / h; S.zoom += (S.tz - S.zoom) * Math.min(1, dt * 6); S.focusY += (S.ftY - S.focusY) * Math.min(1, dt * 6); if (d) { S.yaw += (S.tyaw - S.yaw) * Math.min(1, dt * 9); }
    var vh = d ? 2.15 - 1.42 * S.zoom : Math.max(S.o.vh || 2.5, (S.o.list.length * (S.o.dx || .9) + .5) / as), rs = d ? Math.min(.3, 62 / h) : 0; vh /= 1 - rs * .85; var ds = vh / 2 / Math.tan(FOV * Math.PI / 360), fy = d ? S.focusY - vh * rs * .42 : vh * (S.o.fy || .34); var ox = d ? 0 : vh * as * (S.o.ox || 0); cam.position.set(ox, fy + (d ? .16 : .35), ds); cam.lookAt(ox, fy, 0); cam.updateMatrixWorld();
    var sc = sun.shadow.camera; if (sc.right !== 4) { sc.left = -4; sc.right = 4; sc.top = 4; sc.bottom = -4; sc.near = 1; sc.far = 40; sc.updateProjectionMatrix(); } sun.target.position.set(0, .8, 0); sun.position.set(-5, 11, 9);
    S.avs.forEach(function (a, i) { if (!a) return; a.root.rotation.y = d ? S.yaw : (i - (S.avs.length - 1) / 2) * -.12 + .1; a.update(dt, d ? (S.pose && S.t < S.poseT ? S.pose : 'model') : HP[i % HP.length], { speed: 3 }); }); R.render(scene, cam);
  }
  function stageStop() { if (!st) return; var S = st; st = null; cancelAnimationFrame(S.raf); S.avs.forEach(function (a) { if (a) a.dispose(); }); own(S.g); scene.remove(S.g); }
  // ภาพนิ่งตัวละคร (ใช้ทำรูปปุ่มชุดสำเร็จ) -> dataURL
  function portraits(list, w, h, cb) {
    if (!init()) return; var out = [], i = 0, sc2 = new T3.Scene(), c2 = new T3.PerspectiveCamera(20, w / h, .1, 30), rt = new T3.WebGLRenderTarget(w * 2, h * 2, { samples: 4 }), cv = document.createElement('canvas'); cv.width = w * 2; cv.height = h * 2; rt.texture.colorSpace = T3.SRGBColorSpace; sc2.environment = env; sc2.environmentIntensity = .6;
    var s = new T3.DirectionalLight(0xfff2e0, 2.6); s.position.set(-2, 4, 4); sc2.add(s, new T3.HemisphereLight(0xdcebff, 0x9a8770, 1)); c2.position.set(0, 1.02, 5.15); c2.lookAt(0, .87, 0); var px = new Uint8Array(w * h * 16);
    (function next() { if (i >= list.length) { rt.dispose(); return; } var a = Avatar.create(list[i], { hi: false }); a.root.rotation.y = .3; a.t = 1; a.update(.001, 'model', { snap: true }); sc2.add(a.root); var oc = R.getClearAlpha(); R.setClearColor(0, 0); R.setRenderTarget(rt); R.clear(); R.render(sc2, c2); R.readRenderTargetPixels(rt, 0, 0, w * 2, h * 2, px); R.setRenderTarget(null); R.setClearColor(0, oc); a.dispose();
      var x = cv.getContext('2d'), im = x.createImageData(w * 2, h * 2), rw = w * 8; for (var y = 0; y < h * 2; y++) im.data.set(px.subarray((h * 2 - 1 - y) * rw, (h * 2 - y) * rw), y * rw); for (var j = 0, D = im.data; j < D.length; j += 4) for (var q = 0; q < 3; q++) { var v = D[j + q] / 255; D[j + q] = 255 * Math.min(1, Math.pow(v, S_G)); } x.putImageData(im, 0, 0); cb(i, cv.toDataURL('image/png')); i++; setTimeout(next, 0); })();
  }
  var S_G = 1 / 1.05;

  window.World3D = { supported: supported, init: init, attach: attach, size: size, open: open, close: closeLevel, draw: draw, project: project, unproject: unproject, VIEW_H: VIEW_H, stage: stage, stageStop: stageStop, setStage: setStage, stageState: function () { return st; }, portraits: portraits,
    quality: function () { return Q; }, level: function () { return lvl; }, info: function () { return R && R.info.render; }, canvas: function () { return canvas; }, stats: function () { return { avatars: Object.keys(avs).length, chunks: Object.keys(chunks).length }; } };
})();
