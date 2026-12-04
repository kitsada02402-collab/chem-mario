/* ============================================================
 * ชั้นเชื่อมต่อฐานข้อมูล  window.DB
 *  - ถ้าใส่ค่า Firebase ใน js/firebase-config.js ครบ -> ใช้ Firebase Realtime Database จริง
 *  - ถ้ายังไม่ใส่ -> ใช้ "โหมดทดลองในเครื่อง" (localStorage + BroadcastChannel)
 *    เปิดหลายแท็บในเบราว์เซอร์เดียวกันเพื่อลองเล่นได้ แต่ไม่ข้ามเครื่อง
 * พาธทั้งหมดอยู่ใต้โหนด  mario/  ในฐานข้อมูล (แยกจากเกมบันไดงู)
 * ============================================================ */
(function () {
  'use strict';
  var ROOT = 'mario';
  var cfg = window.FIREBASE_CONFIG || {};
  var hasCfg = !!(cfg.apiKey && cfg.databaseURL && String(cfg.apiKey).indexOf('วาง') < 0);
  var useFirebase = hasCfg && typeof window.firebase !== 'undefined' && !!(window.firebase.auth && window.firebase.database);

  function cleanV(v) {   // Firebase ไม่รับค่า undefined
    if (v === undefined) return null;
    if (Array.isArray(v)) return v.map(cleanV);
    if (v && typeof v === 'object') { var o = {}; Object.keys(v).forEach(function (k) { if (v[k] !== undefined) o[k] = cleanV(v[k]); }); return o; }
    return v;
  }

  /* ---------- Firebase จริง ---------- */
  function makeFirebase() {
    // ?auth=mem : ใช้บัญชีนิรนามชั่วคราวเฉพาะหน้านี้ (ไม่จำข้ามแท็บ) สำหรับทดสอบหลายผู้เล่นในเบราว์เซอร์เดียว
    var mem = /[?&]auth=mem(&|$)/.test(location.search);
    var app = mem ? firebase.initializeApp(cfg, 'mem') : (firebase.apps.length ? firebase.app() : firebase.initializeApp(cfg));
    var db = app.database(), auth = app.auth();
    var pre = mem ? auth.setPersistence(firebase.auth.Auth.Persistence.NONE).catch(function () { }) : Promise.resolve();
    // ล็อกอินแบบไม่ระบุตัวตน (เหมือนเกมบันไดงู) กฎฐานข้อมูลใช้ auth.uid ตรวจสิทธิ์
    var ready = new Promise(function (res, rej) {
      var off = auth.onAuthStateChanged(function (u) {
        if (u) { off(); api.uid = u.uid; res(u.uid); }
      });
      pre.then(function () { if (!auth.currentUser) auth.signInAnonymously().catch(function (e) { off(); rej(e); }); });
    });
    var offset = 0;
    db.ref('.info/serverTimeOffset').on('value', function (s) { offset = s.val() || 0; });
    function R(p) { return db.ref(ROOT + (p ? '/' + p : '')); }
    var api = {
      mode: 'firebase', ready: ready, uid: null,
      // ครู: ใช้รหัสครูเดียวกับเกมบันไดงู (config/teacherPass) กฎฝั่งเซิร์ฟเวอร์เป็นผู้ตรวจ
      claimAdmin: function (pass) {
        var ref = db.ref('admins/' + api.uid);
        return ref.set(String(pass)).then(function () { return true; }, function () {
          if (/^\d+$/.test(String(pass))) return ref.set(Number(pass)).then(function () { return true; }, function () { return false; });
          return false;
        });
      },
      isTeacher: function () { return R('roomIndex').once('value').then(function () { return true; }, function () { return false; }); },
      dropAdmin: function () { return db.ref('admins/' + api.uid).remove().catch(function () { }); },
      now: function () { return Date.now() + offset; },
      get: function (p) { return R(p).once('value').then(function (s) { return s.val(); }); },
      set: function (p, v) { return R(p).set(cleanV(v)); },
      update: function (p, o) { return R(p).update(cleanV(o)); },
      remove: function (p) { return R(p).remove(); },
      push: function (p, v) { var r = R(p).push(); if (v !== undefined) r.set(v); return r.key; },
      transaction: function (p, fn) { return R(p).transaction(fn).then(function (r) { return r.snapshot.val(); }); },
      on: function (p, cb) {
        var r = R(p);
        var h = r.on('value', function (s) { cb(s.val()); }, function (e) { console.warn('DB.on', p, e && e.code); });
        return function () { r.off('value', h); };
      },
      onChild: function (p, h) {
        var r = R(p), hs = [];
        if (h.added) hs.push(['child_added', r.on('child_added', function (s) { h.added(s.key, s.val()); })]);
        if (h.changed) hs.push(['child_changed', r.on('child_changed', function (s) { h.changed(s.key, s.val()); })]);
        if (h.removed) hs.push(['child_removed', r.on('child_removed', function (s) { h.removed(s.key); })]);
        return function () { hs.forEach(function (x) { r.off(x[0], x[1]); }); };
      },
      onDisconnect: function (p, v) { R(p).onDisconnect().set(v); },
      cancelDisconnect: function (p) { R(p).onDisconnect().cancel(); }
    };
    return api;
  }

  /* ---------- โหมดทดลองในเครื่อง ---------- */
  function makeLocal() {
    var KEY = 'mario_local_db_v1';
    var bc = ('BroadcastChannel' in window) ? new BroadcastChannel('mario_local_db') : null;
    var subs = [];
    var discs = [];
    function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
    function save(t) { localStorage.setItem(KEY, JSON.stringify(t)); }
    function clean(v) {
      if (Array.isArray(v)) return v.length ? v.map(function (x) { return x === undefined ? null : x; }) : null;
      if (v && typeof v === 'object') {
        var o = {}, n = 0;
        Object.keys(v).forEach(function (k) { var c = clean(v[k]); if (c !== null && c !== undefined) { o[k] = c; n++; } });
        return n ? o : null;
      }
      return v === undefined ? null : v;
    }
    function getIn(t, p) {
      var cur = t;
      if (p) { var ks = p.split('/'); for (var i = 0; i < ks.length; i++) { if (cur == null || typeof cur !== 'object') return null; cur = cur[ks[i]]; } }
      return clean(cur === undefined ? null : cur);
    }
    function setIn(t, p, v) {
      var ks = p.split('/'), cur = t;
      for (var i = 0; i < ks.length - 1; i++) { if (cur[ks[i]] == null || typeof cur[ks[i]] !== 'object') cur[ks[i]] = {}; cur = cur[ks[i]]; }
      var last = ks[ks.length - 1];
      if (v === null || v === undefined) delete cur[last]; else cur[last] = JSON.parse(JSON.stringify(v));
    }
    function notify() {
      var t = load();
      subs.slice().forEach(function (s) {
        var v = getIn(t, s.path);
        if (s.type === 'value') {
          var j = JSON.stringify(v);
          if (j !== s.last) { s.last = j; s.cb(v === null ? null : JSON.parse(j)); }
        } else {
          var cur = v || {}, prev = s.last || {};
          Object.keys(cur).forEach(function (k) {
            var cj = JSON.stringify(cur[k]);
            if (!(k in prev)) { s.h.added && s.h.added(k, JSON.parse(cj)); }
            else if (prev[k] !== cj) { s.h.changed && s.h.changed(k, JSON.parse(cj)); }
          });
          Object.keys(prev).forEach(function (k) { if (!(k in cur)) s.h.removed && s.h.removed(k); });
          var nx = {}; Object.keys(cur).forEach(function (k) { nx[k] = JSON.stringify(cur[k]); });
          s.last = nx;
        }
      });
    }
    function bump() { notify(); if (bc) bc.postMessage(1); }
    if (bc) bc.onmessage = function () { notify(); };
    window.addEventListener('storage', function (e) { if (e.key === KEY) notify(); });
    window.addEventListener('pagehide', function () {
      var t = load();
      discs.forEach(function (d) { setIn(t, d.p, d.v); });
      save(t); if (bc) bc.postMessage(1);
    });
    function mutate(fn) { var t = load(); fn(t); save(t); bump(); }
    return {
      mode: 'local', ready: Promise.resolve(null), uid: null,
      now: function () { return Date.now(); },
      get: function (p) { return Promise.resolve(getIn(load(), p)); },
      set: function (p, v) { mutate(function (t) { setIn(t, p, v); }); return Promise.resolve(); },
      update: function (p, o) {
        mutate(function (t) { Object.keys(o).forEach(function (k) { setIn(t, (p ? p + '/' : '') + k, o[k]); }); });
        return Promise.resolve();
      },
      remove: function (p) { mutate(function (t) { setIn(t, p, null); }); return Promise.resolve(); },
      push: function (p, v) {
        var k = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        mutate(function (t) { setIn(t, p + '/' + k, v === undefined ? true : v); });
        return k;
      },
      transaction: function (p, fn) {
        var out;
        mutate(function (t) { out = fn(getIn(t, p)); setIn(t, p, out); });
        return Promise.resolve(out);
      },
      on: function (p, cb) {
        var s = { type: 'value', path: p, cb: cb, last: undefined };
        subs.push(s);
        setTimeout(function () { var v = getIn(load(), p); s.last = JSON.stringify(v); cb(v); }, 0);
        return function () { subs = subs.filter(function (x) { return x !== s; }); };
      },
      onChild: function (p, h) {
        var s = { type: 'child', path: p, h: h, last: {} };
        subs.push(s);
        setTimeout(function () {
          var v = getIn(load(), p) || {}, nx = {};
          Object.keys(v).forEach(function (k) { nx[k] = JSON.stringify(v[k]); h.added && h.added(k, v[k]); });
          s.last = nx;
        }, 0);
        return function () { subs = subs.filter(function (x) { return x !== s; }); };
      },
      onDisconnect: function (p, v) { discs = discs.filter(function (d) { return d.p !== p; }); discs.push({ p: p, v: v }); },
      cancelDisconnect: function (p) { discs = discs.filter(function (d) { return d.p !== p; }); }
    };
  }

  window.DB = useFirebase ? makeFirebase() : makeLocal();
  window.DB.hasConfig = hasCfg;
})();
