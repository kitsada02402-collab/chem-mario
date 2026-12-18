/* ============================================================
 * วัดพื้นที่จอที่ "มองเห็นจริง" แล้วเก็บเป็นตัวแปร CSS
 *   --app-w / --app-h  ขนาดพื้นที่ที่ใช้ได้ (px)
 *   --app-t / --app-l  ตำแหน่งมุมซ้ายบนของพื้นที่นั้น (px)
 * เหตุผล: บน iPhone (Chrome/Safari) ค่า 100vh / inset:0 / innerHeight
 *   มักสูงกว่าพื้นที่ที่เห็นจริง (แถบเครื่องมือ/แถบที่อยู่บังด้านล่าง)
 *   และ event 'resize' ตอนหมุนจอมาช้าหรือมาด้วยค่าเก่า
 *   จึงวัดซ้ำหลายทาง + วัดเป็นระยะ แล้วส่ง event 'vpchange' ให้เกมปรับขนาดตาม
 * ============================================================ */
(function () {
  'use strict';
  var root = document.documentElement, last = '';

  function pos(n) { return typeof n === 'number' && isFinite(n) && n > 50; }

  function measure() {
    var vv = window.visualViewport;
    var w = window.innerWidth, h = window.innerHeight, t = 0, l = 0;
    // ถ้ามี visualViewport (และไม่ได้ซูม) ให้ใช้ค่าที่เล็กกว่า = พื้นที่ที่เห็นจริง
    if (vv && Math.abs((vv.scale || 1) - 1) < 0.02) {
      if (pos(vv.width)) w = Math.min(pos(w) ? w : vv.width, vv.width);
      if (pos(vv.height)) h = Math.min(pos(h) ? h : vv.height, vv.height);
      t = vv.offsetTop || 0; l = vv.offsetLeft || 0;
    }
    if (!pos(w)) w = root.clientWidth || 320;
    if (!pos(h)) h = root.clientHeight || 240;
    w = Math.round(w); h = Math.round(h); t = Math.round(t); l = Math.round(l);

    var key = w + 'x' + h + '@' + l + ',' + t;
    if (key !== last) {
      last = key;
      var s = root.style;
      s.setProperty('--app-w', w + 'px'); s.setProperty('--app-h', h + 'px');
      s.setProperty('--app-t', t + 'px'); s.setProperty('--app-l', l + 'px');
      try { window.dispatchEvent(new Event('vpchange')); } catch (e) { }
    }
    // ระหว่างเล่น ห้ามหน้าเว็บเลื่อน (iOS ชอบดันหน้าขึ้นจนปุ่มหลุดจอ)
    if (root.classList.contains('ingame') && (window.pageYOffset || window.pageXOffset)) window.scrollTo(0, 0);
  }

  // วัดซ้ำหลายจังหวะ เพราะ iOS รายงานขนาดใหม่ช้ากว่า event
  function settle() { measure(); [60, 200, 450, 900, 1800].forEach(function (ms) { setTimeout(measure, ms); }); }

  window.addEventListener('resize', settle);
  window.addEventListener('orientationchange', settle);
  window.addEventListener('pageshow', settle);
  window.addEventListener('scroll', measure, { passive: true });
  document.addEventListener('visibilitychange', settle);
  document.addEventListener('focusin', settle);
  document.addEventListener('focusout', settle);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', measure);
    window.visualViewport.addEventListener('scroll', measure);
  }
  setInterval(measure, 400);
  measure();

  window.Viewport = { measure: measure, settle: settle };
})();
