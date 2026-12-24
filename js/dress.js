/* ============================================================
 * ห้องแต่งตัว: เลือกเครื่องแต่งกายก่อนเข้าเกม   window.Dress
 *   Dress.open({ av, onDone(av), onBack() })   Dress.close()
 *   รายการเสื้อผ้าอยู่ใน avatar.js (Avatar.CAT / PRESETS)  รูปย่ออยู่ใน img/wear.webp และ img/sets.webp
 * ============================================================ */
(function () {
  'use strict';
  var A = window.Avatar, cur = null, cb = null, tab = 'set', el = {}, use3d = false, built = false, turned = 0;
  var TABS = [['set', 'ชุดสำเร็จ'], ['body', 'สีผิว'], ['hair', 'ทรงผม'], ['top', 'เสื้อ'], ['bot', 'กางเกง/กระโปรง'], ['shoe', 'รองเท้า'], ['hat', 'หมวก'], ['face', 'แว่น'], ['acc', 'ของติดตัว']];
  var FOCUS = { set: [0, .86], body: [0, .86], hair: [.92, 1.50], top: [.55, 1.12], bot: [.50, .52], shoe: [.88, .20], hat: [.88, 1.52], face: [1, 1.50], acc: [.45, 1.10] };
  var OFF = {}, n = 0; ['hair', 'top', 'bot', 'shoe', 'hat', 'face', 'acc'].forEach(function (k) { OFF[k] = n; n += A.CAT[k].length; });
  var COLS = 10, ROWS = Math.ceil(n / COLS);
  function $(id) { return document.getElementById(id); }
  function save() { try { localStorage.setItem('mario_av', A.encode(cur)); } catch (e) { } }
  function saved() { var s = null; try { s = localStorage.getItem('mario_av'); } catch (e) { } return A.valid(s) ? A.encode(A.decode(s)) : A.random(); }

  function build() {
    if (built) return; built = true;
    el.tabs = $('dressTabs'); el.grid = $('dressGrid'); el.cols = $('dressColors'); el.stage = $('dressStage');
    TABS.forEach(function (t) { var b = document.createElement('button'); b.type = 'button'; b.className = 'dtab'; b.dataset.t = t[0]; b.textContent = t[1]; b.onclick = function () { setTab(t[0]); }; el.tabs.appendChild(b); });
    $('btnDressRandom').onclick = function () { cur = A.decode(A.random(cur.g)); apply('wave'); render(); };
    [['btnMale', 0], ['btnFemale', 1]].forEach(function (b) { $(b[0]).onclick = function () { if (cur.g === b[1]) return; A.setGender(cur, b[1]); apply('wave'); render(); }; });
    $('btnDressBack').onclick = function () { var f = cb && cb.onBack; close(); if (f) f(); };
    $('btnDressGo').onclick = function () { save(); var f = cb && cb.onDone, s = A.encode(cur); close(); if (f) f(s); };
    // ลากเพื่อหมุนดูรอบตัว
    var sx = 0, dn = false; el.stage.addEventListener('pointerdown', function (e) { dn = true; sx = e.clientX; try { el.stage.setPointerCapture(e.pointerId); } catch (x) { } });
    el.stage.addEventListener('pointermove', function (e) { var S = use3d && World3D.stageState(); if (!dn || !S) return; S.tyaw += (e.clientX - sx) * .012; sx = e.clientX; if (!turned) { turned = 1; $('dressHint').classList.add('hidden'); } });
    ['pointerup', 'pointercancel'].forEach(function (n) { el.stage.addEventListener(n, function () { dn = false; }); });
  }
  function setTab(t) {
    tab = t; var S = use3d && World3D.stageState(), f = FOCUS[t]; if (S) { S.tz = f[0]; S.ftY = f[1]; if (t === 'acc' && cur.acc === 1) S.tyaw = 2.6; else if (Math.abs(((S.tyaw % 6.283) + 6.283) % 6.283 - .3) > 1.2) S.tyaw = Math.round(S.tyaw / 6.283) * 6.283 + .3; }
    render(); var on = el.tabs.querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); el.grid.scrollTop = 0;
  }
  function apply(pose) {
    var s = A.encode(cur); if (use3d) { World3D.setStage(0, s); var S = World3D.stageState(); if (S && pose) { S.pose = pose; S.poseT = S.t + 1.5; } }
    else { el.stage.innerHTML = ''; var im = Sprites.player(s).idle[0], c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); c.className = 'flat'; el.stage.appendChild(c); }
    save();
  }
  function thumb(i) { return 'background-image:url(' + (window.IMG_BASE || 'img/') + 'wear.webp?v=3d4);background-size:' + COLS * 100 + '% ' + ROWS * 100 + '%;background-position:' + (i % COLS) / (COLS - 1) * 100 + '% ' + Math.floor(i / COLS) / (ROWS - 1) * 100 + '%'; }
  function item(html, on, fn, cls) { var b = document.createElement('button'); b.type = 'button'; b.className = 'ditem ' + (cls || '') + (on ? ' on' : ''); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.innerHTML = html; b.onclick = fn; el.grid.appendChild(b); return b; }
  function render() {
    el.tabs.querySelectorAll('.dtab').forEach(function (b) { b.classList.toggle('on', b.dataset.t === tab); });
    el.grid.innerHTML = ''; el.cols.innerHTML = ''; el.grid.className = 'dgrid ' + tab; var code = A.encode(cur);
    $('btnMale').classList.toggle('on', !cur.g); $('btnFemale').classList.toggle('on', !!cur.g); $('btnMale').setAttribute('aria-pressed', !cur.g); $('btnFemale').setAttribute('aria-pressed', !!cur.g);
    if (tab === 'set') {
      A.PRESETS.forEach(function (p, i) { if (A.decode(p[1]).g !== cur.g) return; item('<i class="tall" style="background-image:url(' + (window.IMG_BASE || 'img/') + 'sets.webp?v=3d4);background-size:800% 300%;background-position:' + (i % 8) / 7 * 100 + '% ' + (i >> 3) / 2 * 100 + '%"></i><span>' + p[0] + '</span>', code === p[1], function () { cur = A.decode(p[1]); apply('wave'); render(); }); });
      return;
    }
    if (tab === 'body') {
      A.SKIN.forEach(function (h, i) { item('<i style="background:' + h + '"></i>', cur.skin === i, function () { cur.skin = i; apply(); render(); }); });
      return;
    }
    var list = A.CAT[tab].map(function (c, i) { return i; }); if (tab === 'hair') list.sort(function (a, b) { return ((a > 5) === !!cur.g ? 0 : 1) - ((b > 5) === !!cur.g ? 0 : 1) || a - b; });   // ทรงของเพศที่เลือกขึ้นก่อน
    list.forEach(function (i) {
      var c = A.CAT[tab][i];
      item((c[1] || tab === 'hair' ? '<i style="' + thumb(OFF[tab] + i) + '"></i>' : '<i class="none">✕</i>') + '<span>' + c[0] + '</span>', cur[tab] === i, function () {
        cur[tab] = i; if (tab !== 'hair' && tab !== 'face' && c[3] !== undefined) cur[tab + 'C'] = c[3];
        if (tab === 'bot' && A.CAT.top[cur.top][5] === 'dress') { cur.top = 0; cur.topC = 0; }   // ใส่เดรสอยู่แล้วเลือกท่อนล่าง: เปลี่ยนเสื้อให้เห็นท่อนล่าง
        if (tab === 'acc') { var S = use3d && World3D.stageState(); if (S) S.tyaw = Math.round(S.tyaw / 6.283) * 6.283 + (i === 1 ? 2.6 : .3); }
        apply(); render();
      });
    });
    if (tab === 'hair') swatches('สีผม', A.HAIRC, 'hairC'); else if (tab !== 'face' && A.CAT[tab][cur[tab]][1]) swatches('สี', A.CLOTH, tab + 'C');
  }
  function swatches(label, list, key) {
    var l = document.createElement('span'); l.className = 'dlab'; l.textContent = label; el.cols.appendChild(l);
    list.forEach(function (h, i) { var b = document.createElement('button'); b.type = 'button'; b.className = 'dsw' + (cur[key] === i ? ' on' : ''); b.style.background = h; b.setAttribute('aria-label', label + ' ' + (i + 1)); b.onclick = function () { cur[key] = i; apply(); render(); }; el.cols.appendChild(b); });
  }
  function open(o) {
    build(); cb = o; cur = A.decode(o.av || saved()); use3d = !!(window.World3D && World3D.supported()); tab = 'set';
    if (use3d) { el.stage.querySelectorAll('.flat').forEach(function (c) { c.remove(); }); World3D.stage(el.stage, { list: [A.encode(cur)], mode: 'dress' }); $('dressHint').classList.remove('hidden'); turned = 0; } else { $('dressHint').classList.add('hidden'); apply(); }
    setTab('set');
  }
  function close() { if (use3d) World3D.stageStop(); }
  window.Dress = { open: open, close: close, saved: saved };
})();
