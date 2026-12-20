/* ════════════════════════════════════════════════════════════════════
   以下是讓畫面動起來的程式，平常不需要改
   ════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ---------- 小工具 ---------- */
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[(Math.random() * a.length) | 0];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const pad = (n, w) => String(Math.round(n)).padStart(w, '0');
  const elSVG = (tag, attrs, parent) => {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k) && attrs[k] != null) {
          node.setAttribute(k, String(attrs[k]));
        }
      }
    }
    if (parent) parent.appendChild(node);
    return node;
  };
  const TAU = Math.PI * 2, D2R = Math.PI / 180;
  const root = document.documentElement;
  let calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let surge = 0;

  /* ---------- 出錯時在頁面頂端說清楚 ---------- */
  const warns = [];
  const showWarns = () => {
    const o = $('#oops');
    if (!o || !warns.length) return;
    o.hidden = false;
    o.textContent = warns.map(w => '⚠ ' + w).join('\n');
  };
  const warn = m => {
    if (warns.indexOf(m) < 0) { warns.push(m); showWarns(); }
  };
  const safe = (name, fn) => {
    try { fn(); } catch (e) {
      warn('「' + name + '」這一塊出錯：' + (e && e.message ? e.message : e));
      if (window.console) console.error(e);
    }
  };

  /* ---------- 讀數據區 (/js/config.js) ---------- */
  let C = null;
  try { C = (typeof CONFIG === 'object' && CONFIG) ? CONFIG : null; } catch (e) { C = null; }
  if (!C) {
    const fe = window.__firstErr;
    warn('數據區（/js/config.js）讀不到，多半是打字錯誤' +
      (fe && fe.line ? '：問題大約在第 ' + fe.line + ' 行（' + fe.msg + '）' : '') +
      '。請檢查是不是少了逗號、引號或括號，或用到全形符號。');
    C = {};
  }

  function parseDate(s) {
    const m = String(s == null ? '' : s).trim().match(/^(\d{4})\D+(\d{1,2})(?:\D+(\d{1,2}))?/);
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = m[3] ? +m[3] : 1;
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return { t: Date.UTC(y, mo - 1, d), label: String(y).slice(2) + '.' + pad(mo, 2) + (m[3] ? '.' + pad(d, 2) : '') };
  }
  function readLog(rows, cols, tag) {
    const out = [];
    if (rows == null) return out;
    if (!Array.isArray(rows)) { warn(tag + ' 的格式不對：最外層要用 [ ] 包起來'); return out; }
    rows.forEach((row, i) => {
      if (!Array.isArray(row)) {
        warn(tag + ' 第 ' + (i + 1) + ' 筆讀不到：多半是這一行的結尾少了逗號（會連下一行一起不見），或沒有用 [ ] 包起來');
        return;
      }
      const d = parseDate(row[0]), v = [];
      let ok = !!d;
      for (let k = 1; k <= cols; k++) {
        const x = Number(row[k]);
        if (row[k] === '' || row[k] == null || !isFinite(x)) ok = false;
        v.push(clamp(x, 0, 100));
      }
      if (!ok) {
        warn(tag + ' 第 ' + (i + 1) + ' 筆看不懂：' + JSON.stringify(row) + ' → 日期要像 \'2026-11-17\' 這樣用引號包起來，後面放 ' + cols + ' 個數字');
        return;
      }
      out.push({ t: d.t, label: d.label, v: v });
    });
    return out.sort((a, b) => a.t - b.t);
  }
  const eyeLog = readLog(C.eyeLog, 1, '★C');
  const triLog = readLog(C.triLog, 3, '★D');
  const eyeRaw = Number(C.eyeNow);
  const eyeOK = C.eyeNow !== '' && C.eyeNow != null && isFinite(eyeRaw);
  if (!eyeOK && C.eyeNow !== undefined) warn('★B 要填 0 到 100 的數字');
  const eyeNow = eyeOK ? clamp(eyeRaw, 0, 100) : 0;

  /* ---------- 眼睛的形狀（e = 睜開的程度，0~1） ---------- */
  const eyeD = e => {
    const U = 205 * e, D = 150 * e;
    return 'M-260 8C-140 ' + (8 - U).toFixed(1) + ' 120 ' + (-6 - U).toFixed(1) + ' 260 -6C130 ' + (-6 + D).toFixed(1) + ' -130 ' + (8 + D).toFixed(1) + ' -260 8Z';
  };
  const upD = (e, lift) => {
    const U = 205 * e + (lift || 0);
    return 'M-260 8C-140 ' + (8 - U).toFixed(1) + ' 120 ' + (-6 - U).toFixed(1) + ' 260 -6';
  };
  function upPt(e, t) {
    const U = 205 * e, m = 1 - t;
    const x0 = -260, y0 = 8, x1 = -140, y1 = 8 - U, x2 = 120, y2 = -6 - U, x3 = 260, y3 = -6;
    const x = m * m * m * x0 + 3 * m * m * t * x1 + 3 * m * t * t * x2 + t * t * t * x3;
    const y = m * m * m * y0 + 3 * m * m * t * y1 + 3 * m * t * t * y2 + t * t * t * y3;
    let dx = 3 * m * m * (x1 - x0) + 6 * m * t * (x2 - x1) + 3 * t * t * (x3 - x2);
    let dy = 3 * m * m * (y1 - y0) + 6 * m * t * (y2 - y1) + 3 * t * t * (y3 - y2);
    const L = Math.hypot(dx, dy) || 1;
    dx /= L; dy /= L;
    return { x: x, y: y, nx: dy, ny: -dx, tx: dx, ty: dy };
  }
  const mkLashes = n => Array.from({ length: n }, (_, i) => ({
    t: clamp(.06 + .88 * (i + rnd(-.3, .3)) / (n - 1), .03, .97),
    len: rnd(22, 78),
    lean: rnd(-14, 14) + (i / (n - 1) - .5) * 50
  }));
  function lashD(e, seeds) {
    const k = .35 + .65 * e;
    let d = '';
    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i], p = upPt(e, s.t);
      d += 'M' + p.x.toFixed(1) + ' ' + p.y.toFixed(1) + 'L' + (p.x + p.nx * s.len * k + p.tx * s.lean).toFixed(1) + ' ' + (p.y + p.ny * s.len * k + p.ty * s.lean).toFixed(1);
    }
    return d;
  }
  function veins() {
    let d = '';
    for (let i = 0; i < 9; i++) {
      const side = i % 2 ? 1 : -1;
      let x = side * rnd(215, 258), y = rnd(-50, 50);
      d += 'M' + x.toFixed(0) + ' ' + y.toFixed(0);
      const n = 3 + ((Math.random() * 4) | 0);
      for (let k = 0; k < n; k++) {
        x -= side * rnd(14, 34);
        y += rnd(-16, 16);
        d += 'L' + x.toFixed(0) + ' ' + y.toFixed(0);
      }
    }
    return d;
  }
  function stria(n, r1, r2) {
    let d = '';
    for (let i = 0; i < n; i++) {
      const a = TAU * i / n + rnd(-.03, .03), ra = r1 + rnd(-6, 10), rb = r2 - rnd(0, 26);
      d += 'M' + (Math.cos(a) * ra).toFixed(1) + ' ' + (Math.sin(a) * ra).toFixed(1) + 'L' + (Math.cos(a) * rb).toFixed(1) + ' ' + (Math.sin(a) * rb).toFixed(1);
    }
    return d;
  }

  /* ---------- 直排的那行字、大字的殘影 ---------- */
  safe('直排字', () => {
    const el = $('#stamp');
    if (!el) return;
    if (C.stamp != null && String(C.stamp).trim()) el.textContent = String(C.stamp);
    else el.parentNode.hidden = true;
  });
  $$('.g, .ttl').forEach(el => { el.dataset.t = el.textContent.trim(); });

  /* ---------- 連結：每次載入都換一種歪法 ---------- */
  const SCR = '!<>-_\\/[]{}=+*^?#@$%&XZ0123456789';
  const linkEls = [];
  function scramble(a, sc, name) {
    if (calm || a._busy) return;
    a._busy = true;
    const ch = Array.from(name), speed = Math.max(1, ch.length / 12);
    let f = 0;
    a.classList.add('scr');
    const id = setInterval(() => {
      f++;
      const keep = Math.floor(f / 2 * speed);
      sc.textContent = ch.map((c, i) => (i < keep || c === ' ') ? c : pick(SCR)).join('');
      if (keep >= ch.length) {
        clearInterval(id);
        a.classList.remove('scr');
        sc.textContent = '';
        setTimeout(() => { a._busy = false; }, 500);
      }
    }, 30);
  }
  safe('連結', () => {
    const nav = $('#exits');
    if (!nav) return;
    const small = window.innerWidth < 600;
    const order = ['v0', 'v1', 'v2', 'v3', 'v4', 'v5'].sort(() => Math.random() - .5);
    $$('a', nav).forEach((a, i) => {
      const name = (a.textContent || '').replace(/\s+/g, ' ').trim();
      if (!name) return;
      a.setAttribute('aria-label', name);
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.classList.add(order[i % order.length]);
      a.style.setProperty('--r', ((i % 2 ? 1 : -1) * rnd(1.5, 7)).toFixed(2) + 'deg');
      a.style.setProperty('--fs', (small ? rnd(.86, 1.06) : rnd(.8, 1.25)).toFixed(2));
      a.style.setProperty('--by', rnd(5, 16).toFixed(1) + 'px');
      a.style.setProperty('--dur', rnd(3.2, 7.5).toFixed(2) + 's');
      a.style.setProperty('--dly', (-rnd(0, 7)).toFixed(2) + 's');
      a.style.marginTop = rnd(0, small ? 10 : 30).toFixed(0) + 'px';
      const lb = document.createElement('span'), sc = document.createElement('span');
      lb.className = 'lb';
      lb.textContent = name;
      sc.className = 'sc';
      sc.setAttribute('aria-hidden', 'true');
      a.textContent = '';
      a.appendChild(lb);
      a.appendChild(sc);
      const go = () => scramble(a, sc, name);
      a.addEventListener('pointerenter', go);
      a.addEventListener('focus', go);
      a.addEventListener('animationend', e => { if (e.animationName === 'fit') a.classList.remove('fit'); });
      linkEls.push(a);
    });
  });

  /* ---------- 字帶：把文字接成一圈 ---------- */
  safe('字帶', () => {
    $$('.trk').forEach(trk => {
      const unit = trk.textContent.replace(/\s+/g, ' ').trim();
      if (!unit) return;
      const need = Math.max(window.innerWidth, (window.screen && screen.width) || 0, 900) * 1.5;
      let s = unit + '\u00A0', guard = 0;
      trk.textContent = s;
      while (trk.offsetWidth < need && guard++ < 60) { s += unit + '\u00A0'; trk.textContent = s; }
      trk.textContent = s + s;
    });
  });

  /* ---------- 大眼睛（純 SVG DOM 建構） ---------- */
  const E = { ok: false };
  safe('大眼睛', () => {
    const host = $('#instr');
    if (!host) return;
    const lit = eyeOK ? Math.round(eyeNow) : 0;
    let on = '', off = '';
    for (let i = 0; i < 100; i++) {
      const a = (-90 + i * 3.6) * D2R, c = Math.cos(a), s = Math.sin(a), r2 = i < lit ? 340 : 318;
      const seg = 'M' + (c * 300).toFixed(1) + ' ' + (s * 300).toFixed(1) + 'L' + (c * r2).toFixed(1) + ' ' + (s * r2).toFixed(1);
      if (i < lit) on += seg; else off += seg;
    }
    const ring = (host.dataset.ring || '').replace(/\s+/g, ' ').trim();

    host.textContent = '';
    const svg = elSVG('svg', { viewBox: '-400 -400 800 800', role: 'img', 'aria-label': '一隻眼睛' });
    const defs = elSVG('defs', null, svg);
    const eyeClip = elSVG('clipPath', { id: 'eyeClip' }, defs);
    const clipP = elSVG('path', { id: 'eyeClipP', d: '' }, eyeClip);
    elSVG('path', { id: 'ringP', d: 'M0 -352A352 352 0 1 1 -0.2 -352' }, defs);

    elSVG('circle', { r: 394, class: 'i-out' }, svg);
    elSVG('circle', { r: 298, class: 'i-disc' }, svg);
    const spinG = elSVG('g', { class: 'i-spin' }, svg);
    const ringText = elSVG('text', { class: 'i-ring' }, spinG);
    const tp = elSVG('textPath', { href: '#ringP' }, ringText);

    elSVG('circle', { r: 286, class: 'i-dash' }, svg);
    elSVG('path', { class: 'i-off', d: off }, svg);
    elSVG('path', { class: 'i-glow', d: on }, svg);
    elSVG('path', { class: 'i-on', d: on }, svg);

    const eyeG = elSVG('g', { id: 'eyeG' }, svg);
    const lash = elSVG('path', { id: 'lash', class: 'e-lash', d: '' }, eyeG);
    const crease = elSVG('path', { id: 'crease', class: 'e-crease', d: '' }, eyeG);

    const clippedG = elSVG('g', { 'clip-path': 'url(#eyeClip)' }, eyeG);
    elSVG('rect', { x: -290, y: -200, width: 580, height: 400, fill: 'url(#gSclera)' }, clippedG);
    elSVG('path', { class: 'e-vein', d: veins() }, clippedG);

    const iris = elSVG('g', { id: 'irisG' }, clippedG);
    elSVG('circle', { r: 120, fill: 'url(#gIris)' }, iris);
    elSVG('path', { class: 'e-st1', d: stria(46, 50, 118) }, iris);
    elSVG('path', { class: 'e-st2', d: stria(30, 54, 118) }, iris);
    elSVG('circle', { r: 120, class: 'e-limb' }, iris);
    const pupil = elSVG('circle', { id: 'pupil', r: 46, fill: '#000' }, iris);
    elSVG('circle', { cx: -34, cy: -40, r: 15, fill: '#fff', opacity: '.95' }, iris);
    elSVG('circle', { cx: 30, cy: 34, r: 6, fill: '#fff', opacity: '.55' }, iris);

    const shade = elSVG('path', { id: 'lidShade', class: 'e-shade', d: '' }, clippedG);
    const lid = elSVG('path', { id: 'lidLine', class: 'e-lid', d: '' }, eyeG);

    const numText = elSVG('text', { class: 'i-num', y: 262 }, svg);
    numText.textContent = eyeOK ? pad(eyeNow, 3) : '';
    host.appendChild(svg);

    // 把環上的字繞滿一圈（掛載進 DOM 後再量測長度）
    const circ = TAU * 352;
    if (ring && tp) {
      const unit = ring + ' ';
      let s = unit, guard = 0;
      tp.textContent = s;
      while (tp.getComputedTextLength() < circ && guard++ < 14) { s += unit; tp.textContent = s; }
      if (s.length > unit.length) { s = s.slice(0, s.length - unit.length); tp.textContent = s; }
      tp.setAttribute('textLength', (circ - 6).toFixed(0));
    }

    const alert = eyeNow / 100;
    Object.assign(E, {
      base: eyeOK ? .08 + .92 * alert : .02, eff: -1,
      px: 0, py: 0, tx: 0, ty: 0, mx: 0, my: 0, lastPtr: -1e9,
      blinking: false, b0: 0, bd: [0, 0, 0], nextBlink: rnd(900, 3000), nextLook: 0,
      rect: svg.getBoundingClientRect(), rectAt: 0, lashes: mkLashes(24)
    });
    E.blink = (t, fast) => {
      E.blinking = true;
      E.b0 = t;
      E.bd = fast ? [45, 240, 170] : [lerp(260, 70, alert), lerp(280, 20, alert) * rnd(.4, 1.6), lerp(520, 110, alert)];
    };
    E.draw = eff => {
      if (Math.abs(eff - E.eff) < .003) return;
      E.eff = eff;
      const d = eyeD(eff);
      clipP.setAttribute('d', d);
      lid.setAttribute('d', d);
      shade.setAttribute('d', upD(eff));
      crease.setAttribute('d', upD(eff, 24 + 22 * eff));
      lash.setAttribute('d', lashD(eff, E.lashes));
    };
    E.step = t => {
      let b = 0;
      if (!E.blinking && t > E.nextBlink) E.blink(t);
      if (E.blinking) {
        const dt = t - E.b0, c = E.bd[0], h = E.bd[1], o = E.bd[2];
        if (dt < c) b = dt / c;
        else if (dt < c + h) b = 1;
        else if (dt < c + h + o) b = 1 - (dt - c - h) / o;
        else { E.blinking = false; E.nextBlink = t + lerp(2200, 6500, alert) * rnd(.5, 1.5); }
        b = b * b * (3 - 2 * b);
      }
      if (E.t0 == null) E.t0 = t;
      const wake = 1 - Math.pow(1 - clamp((t - E.t0) / 1400, 0, 1), 3);
      const droop = (1 - alert) * .22 * (.5 + .5 * Math.sin(t / 1900));
      const trem = alert > .7 ? rnd(-.012, .012) : 0;
      const eff = clamp(E.base * wake * (1 - droop) * (1 - b) + trem, .012, 1);
      if (t - E.rectAt > 400) { E.rect = svg.getBoundingClientRect(); E.rectAt = t; }
      const R = E.rect;
      let near = 0;
      if (t - E.lastPtr < 2600 && R.width) {
        const dx = E.mx - (R.left + R.width / 2), dy = E.my - (R.top + R.height / 2);
        E.tx = clamp(dx / (R.width * .7), -1, 1) * 98;
        E.ty = clamp(dy / (R.height * .7), -1, 1) * 72;
        near = clamp(1 - Math.hypot(dx, dy) / (R.width * .9), 0, 1);
      } else if (t > E.nextLook) {
        E.tx = rnd(-92, 92);
        E.ty = rnd(-46, 46);
        E.nextLook = t + rnd(500, 2600) * lerp(1.7, .6, alert);
      }
      const k = lerp(.05, .2, alert), lim = 74 * eff + 4;
      E.px += (E.tx - E.px) * k;
      E.py += (clamp(E.ty, -lim, lim) - E.py) * k;
      E.draw(eff);
      const jx = alert > .7 ? rnd(-1.4, 1.4) : 0;
      iris.setAttribute('transform', 'translate(' + (E.px + jx).toFixed(1) + ' ' + E.py.toFixed(1) + ')');
      pupil.setAttribute('r', (45 + 6 * Math.sin(t / 800) - 12 * near).toFixed(1));
    };
    E.draw(calm ? E.base : .02);
    E.t0 = null;
    eyeG.addEventListener('pointerdown', () => {
      if (!calm) { E.blink(performance.now(), true); glitch(true); }
    });
    E.ok = true;
  });

  /* ---------- 瞳：一格一隻小眼睛（純 DOM / SVG 建構） ---------- */
  safe('瞳', () => {
    const host = $('#sheet');
    if (!host) return;
    const n = eyeLog.length;
    if (!n) { const sec = host.closest('section'); if (sec) sec.hidden = true; return; }

    host.textContent = '';
    const frag = document.createDocumentFragment();
    eyeLog.forEach((r, i) => {
      const e = .08 + .92 * r.v[0] / 100, id = 'mc' + i;
      const px = rnd(-70, 70).toFixed(0), py = (rnd(-34, 34) * e).toFixed(0);
      const ed = eyeD(e);

      const fig = document.createElement('figure');
      fig.className = i === n - 1 ? 'fr now' : 'fr';
      fig.style.setProperty('--r', rnd(-3.5, 3.5).toFixed(1) + 'deg');
      fig.style.setProperty('--y', rnd(-8, 8).toFixed(0) + 'px');
      fig.style.setProperty('--i', String(i));

      const svg = elSVG('svg', { viewBox: '-290 -195 580 390', 'aria-hidden': 'true' }, fig);
      const defs = elSVG('defs', null, svg);
      const cp = elSVG('clipPath', { id: id }, defs);
      elSVG('path', { d: ed }, cp);

      const ball = elSVG('g', { class: 'ball' }, svg);
      elSVG('path', { class: 'e-lash', d: lashD(e, mkLashes(12)) }, ball);
      const clipped = elSVG('g', { 'clip-path': 'url(#' + id + ')' }, ball);
      elSVG('rect', { x: -290, y: -200, width: 580, height: 400, fill: 'url(#gSclera)' }, clipped);
      const ig = elSVG('g', { transform: 'translate(' + px + ' ' + py + ')' }, clipped);
      elSVG('circle', { r: 120, fill: 'url(#gIris)' }, ig);
      elSVG('circle', { r: 120, class: 'e-limb' }, ig);
      elSVG('circle', { r: 48, fill: '#000' }, ig);
      elSVG('circle', { cx: -34, cy: -40, r: 16, fill: '#fff' }, ig);
      elSVG('path', { class: 'e-shade', d: upD(e) }, clipped);
      elSVG('path', { class: 'e-lid', d: ed }, ball);

      const cap = document.createElement('figcaption');
      cap.className = 'cp';
      const s1 = document.createElement('span');
      s1.textContent = r.label;
      const s2 = document.createElement('span');
      s2.textContent = pad(r.v[0], 3);
      cap.appendChild(s1);
      cap.appendChild(s2);
      fig.appendChild(cap);
      frag.appendChild(fig);
    });
    host.appendChild(frag);
  });

  /* ---------- 三相：三條繞圈的電（純 SVG DOM 建構） ---------- */
  const T = { ok: false };
  safe('三相', () => {
    const host = $('#tri');
    if (!host) return;
    const rows = triLog, n = rows.length;
    if (!n) { const sec = host.closest('section'); if (sec) sec.hidden = true; return; }
    const dflt = ['#efe3ff', '#ff2bd6', '#9a4dff'];
    const probe = document.createElement('span').style;
    const col = [0, 1, 2].map(i => {
      const v = Array.isArray(C.triColors) ? String(C.triColors[i] == null ? '' : C.triColors[i]).trim() : '';
      probe.color = '';
      probe.color = v;
      return (v && probe.color) ? v : dflt[i];
    });
    const R0 = 150, R1 = 440, A0 = -90 * D2R, SPAN = 318 * D2R;
    const t0 = rows[0].t, t1 = rows[n - 1].t;
    const ang = rows.map((r, i) => A0 + SPAN * (t1 > t0 ? (r.t - t0) / (t1 - t0) : (n > 1 ? i / (n - 1) : 0)));
    const rad = v => R0 + (R1 - R0) * v / 100;
    const P = (a, r) => (Math.cos(a) * r).toFixed(1) + ' ' + (Math.sin(a) * r).toFixed(1);
    const addMark = (parent, s, x, y, r, cls) => {
      if (s === 0) {
        return elSVG('path', {
          d: 'M' + x.toFixed(1) + ' ' + (y - r).toFixed(1) +
            'L' + (x + .87 * r).toFixed(1) + ' ' + (y + .5 * r).toFixed(1) +
            'L' + (x - .87 * r).toFixed(1) + ' ' + (y + .5 * r).toFixed(1) + 'Z',
          fill: col[s],
          class: cls
        }, parent);
      }
      if (s === 1) {
        return elSVG('rect', {
          x: (x - .78 * r).toFixed(1),
          y: (y - .78 * r).toFixed(1),
          width: (1.56 * r).toFixed(1),
          height: (1.56 * r).toFixed(1),
          fill: col[s],
          class: cls
        }, parent);
      }
      return elSVG('circle', {
        cx: x.toFixed(1),
        cy: y.toFixed(1),
        r: (.86 * r).toFixed(1),
        fill: col[s],
        class: cls
      }, parent);
    };
    const back = s => {
      let d = 'M' + P(ang[0], rad(rows[0].v[s]));
      for (let i = 1; i < n; i++) {
        const a1 = ang[i - 1], a2 = ang[i], r1 = rad(rows[i - 1].v[s]), r2 = rad(rows[i].v[s]);
        const st = Math.max(1, Math.ceil((a2 - a1) / (2.5 * D2R)));
        for (let k = 1; k <= st; k++) {
          const u = k / st;
          d += 'L' + P(a1 + (a2 - a1) * u, r1 + (r2 - r1) * u);
        }
      }
      return d;
    };

    const minGap = (window.innerWidth < 600 ? 17 : 12.5) * D2R;
    let ticks = '', lastLab = -99;
    const labelItems = [];
    rows.forEach((r, i) => {
      const a = ang[i];
      ticks += 'M' + P(a, R0 - 14) + 'L' + P(a, R1 + 14);
      if (a - lastLab >= minGap) {
        labelItems.push({
          transform: 'rotate(' + (a / D2R).toFixed(2) + ') translate(473 0) rotate(' + (Math.sin(a) > 0 ? -90 : 90) + ')',
          label: r.label
        });
        lastLab = a;
      }
    });

    host.textContent = '';
    const svg = elSVG('svg', { viewBox: '-500 -500 1000 1000', role: 'img', 'aria-label': '三個環' });
    elSVG('circle', { r: 480, class: 't-aura' }, svg);
    [0, 25, 50, 75, 100].forEach((v, i) => {
      elSVG('circle', { r: rad(v), class: 't-g t-g' + i }, svg);
    });
    elSVG('circle', { r: 494, class: 't-out' }, svg);
    elSVG('path', { class: 't-tick', d: ticks }, svg);
    labelItems.forEach(item => {
      const tEl = elSVG('text', { class: 't-d', transform: item.transform }, svg);
      tEl.textContent = item.label;
    });
    for (let s = 0; s < 3; s++) {
      elSVG('path', { class: 't-glow', stroke: col[s], d: back(s) }, svg);
    }
    const cores = [0, 1, 2].map(s => elSVG('path', { class: 't-core', id: 'tc' + s, stroke: col[s], d: '' }, svg));
    rows.forEach((r, i) => {
      for (let s = 0; s < 3; s++) {
        const rr = rad(r.v[s]), last = i === n - 1;
        addMark(svg, s, Math.cos(ang[i]) * rr, Math.sin(ang[i]) * rr, last ? 13 : 6.5, last ? 't-n t-last' : 't-n');
      }
    });
    const needle = elSVG('path', { id: 'needle', class: 't-needle', d: '' }, svg);
    elSVG('circle', { r: 126, class: 't-hub' }, svg);
    const roD = elSVG('text', { id: 'roD', class: 't-rod', y: -70 }, svg);
    const ro = [0, 1, 2].map(s => {
      addMark(svg, s, -58, -26 + s * 50, 15, 't-n');
      return elSVG('text', { id: 'ro' + s, class: 't-rov', x: -28, y: -11 + s * 50 }, svg);
    });
    host.appendChild(svg);

    const show = i => {
      roD.textContent = rows[i].label;
      for (let s = 0; s < 3; s++) ro[s].textContent = pad(rows[i].v[s], 2);
      needle.setAttribute('d', 'M' + P(ang[i], 128) + 'L' + P(ang[i], R1 + 16));
    };
    const at = e => {
      const b = svg.getBoundingClientRect();
      if (!b.width) return;
      const x = (e.clientX - b.left) / b.width * 1000 - 500, y = (e.clientY - b.top) / b.height * 1000 - 500;
      const d = Math.hypot(x, y);
      if (d < 40 || d > 500) { show(n - 1); return; }
      const a = Math.atan2(y, x);
      let best = 0, bd = 9;
      for (let i = 0; i < n; i++) {
        let da = Math.abs(a - ang[i]) % TAU;
        if (da > Math.PI) da = TAU - da;
        if (da < bd) { bd = da; best = i; }
      }
      show(best);
    };
    svg.addEventListener('pointermove', at);
    svg.addEventListener('pointerdown', at);
    svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') show(n - 1); });
    show(n - 1);

    T.crack = t => {
      const amp = 7 + 20 * surge;
      for (let s = 0; s < 3; s++) {
        let d = 'M' + P(ang[0], rad(rows[0].v[s])), hold = 0;
        for (let i = 1; i < n; i++) {
          const a1 = ang[i - 1], a2 = ang[i], r1 = rad(rows[i - 1].v[s]), r2 = rad(rows[i].v[s]);
          const st = Math.max(2, Math.ceil((a2 - a1) / (1.7 * D2R)));
          for (let k = 1; k <= st; k++) {
            const u = k / st, env = Math.sin(Math.PI * u);
            let j;
            if (s === 0) j = Math.random() * 2 - 1;
            else if (s === 1) { if (k % 3 === 1) hold = (Math.random() < .5 ? -1 : 1) * rnd(.35, 1); j = hold; }
            else j = Math.sin(k * 1.05 + t * .012 + i * 2.3);
            d += 'L' + P(a1 + (a2 - a1) * u, r1 + (r2 - r1) * u + env * j * amp);
          }
        }
        if (n > 1) for (let q = 0; q < 2; q++) if (Math.random() < .5) {
          const i = 1 + ((Math.random() * (n - 1)) | 0), u = Math.random(), dir = Math.random() < .5 ? -1 : 1;
          let a = ang[i - 1] + (ang[i] - ang[i - 1]) * u, r = rad(rows[i - 1].v[s] + (rows[i].v[s] - rows[i - 1].v[s]) * u);
          d += 'M' + P(a, r);
          for (let z = 0; z < 3; z++) { a += rnd(-.02, .02); r += dir * rnd(7, 20); d += 'L' + P(a, r); }
        }
        cores[s].setAttribute('d', d);
      }
    };
    T.crack(0);
    T.ok = true;
  });

  /* ---------- 顆粒雜訊 ---------- */
  safe('雜訊', () => {
    const el = $('#grain');
    if (!el) return;
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    const g = c.getContext('2d'), im = g.createImageData(160, 160);
    for (let i = 0; i < im.data.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      im.data[i] = v;
      im.data[i + 1] = (v * .7) | 0;
      im.data[i + 2] = 255;
      im.data[i + 3] = (Math.random() * 110) | 0;
    }
    g.putImageData(im, 0, 0);
    el.style.backgroundImage = 'url(' + c.toDataURL() + ')';
  });

  /* ---------- 背景：順著看不見的風走的光點 ---------- */
  let stepBG = () => {}, spark = () => {};
  safe('背景', () => {
    const cv = $('#void');
    if (!cv || !cv.getContext) return;
    const g = cv.getContext('2d', { alpha: false });
    let W = 0, H = 0, DPR = 1, parts = [], sparks = [], ph1 = rnd(0, 9), ph2 = rnd(0, 9), nextLurch = 4000;
    const mk = () => ({ x: Math.random() * W, y: Math.random() * H, h: rnd(262, 322), l: rnd(42, 74), s: rnd(.5, 1.9), life: rnd(60, 320), w: Math.random() < .08 ? 2.4 : 1, a: .55 });
    const move = (p, t, boost) => {
      const X = p.x / DPR, Y = p.y / DPR;
      const a = Math.sin(X * .0031 + t * .00023 + ph1) * Math.cos(Y * .0043 - t * .00017) * 3.6 + Math.sin((X + Y) * .0017 + t * .00011 + ph2) * 2.2;
      const sp = p.s * DPR * boost, nx = p.x + Math.cos(a) * sp, ny = p.y + Math.sin(a) * sp;
      g.strokeStyle = 'hsla(' + (p.h | 0) + ',100%,' + (p.l | 0) + '%,' + p.a + ')';
      g.lineWidth = p.w * DPR;
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(nx, ny);
      g.stroke();
      p.x = nx; p.y = ny; p.life--;
    };
    stepBG = t => {
      g.fillStyle = 'rgba(0,0,0,.07)';
      g.fillRect(0, 0, W, H);
      g.lineCap = 'round';
      if (t > nextLurch) { ph1 += rnd(1, 3); ph2 -= rnd(1, 3); surge = Math.max(surge, .8); nextLurch = t + rnd(5000, 12000); }
      const boost = 1.3 + surge * 6;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        move(p, t, boost);
        if (p.life < 0 || p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20) parts[i] = mk();
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        move(sparks[i], t, 2.2);
        if (sparks[i].life < 0) sparks.splice(i, 1);
      }
    };
    spark = (x, y) => {
      if (sparks.length > 140) return;
      for (let i = 0; i < 2; i++) sparks.push({ x: (x + rnd(-6, 6)) * DPR, y: (y + rnd(-6, 6)) * DPR, h: rnd(290, 325), l: rnd(70, 88), s: rnd(1.4, 3), life: rnd(18, 46), w: rnd(1.2, 2.6), a: .9 });
    };
    const size = force => {
      const w = cv.clientWidth, h = cv.clientHeight;
      if (!force && Math.abs(w * DPR - W) < 2 && Math.abs(h * DPR - H) < 140 * DPR) return;
      DPR = Math.min(window.devicePixelRatio || 1, 1.5);
      W = cv.width = Math.max(1, Math.round(w * DPR));
      H = cv.height = Math.max(1, Math.round(h * DPR));
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      parts = Array.from({ length: Math.round(clamp(w * h / 6500, 90, 320)) }, mk);
      for (let i = 0; i < 45; i++) stepBG(i * 16);
    };
    size(true);
    window.addEventListener('resize', () => size(false));
  });

  /* ---------- 隨機冒出來的句子 ---------- */
  const wl = $('#whispers');
  function whisper() {
    const list = Array.isArray(C.whispers) ? C.whispers.filter(x => typeof x === 'string' && x.trim()) : [];
    if (!wl || !list.length || calm || document.hidden || wl.childElementCount > 4) return;
    const el = document.createElement('span');
    el.className = 'w w' + ((Math.random() * 4) | 0);
    el.textContent = pick(list);
    el.style.left = rnd(2, 70).toFixed(1) + 'vw';
    el.style.top = rnd(4, 88).toFixed(1) + 'vh';
    el.style.setProperty('--fz', rnd(13, Math.max(20, Math.min(64, window.innerWidth / 9))).toFixed(0) + 'px');
    el.style.setProperty('--rot', rnd(-24, 24).toFixed(1) + 'deg');
    el.style.setProperty('--life', rnd(2.6, 5.2).toFixed(2) + 's');
    wl.appendChild(el);
  }
  if (wl) wl.addEventListener('animationend', e => e.target.remove());
  (function wloop() { setTimeout(() => { safe('句子', whisper); wloop(); }, rnd(700, 2400)); })();

  /* ---------- 突然的故障 ---------- */
  const gbs = $$('.gb'), mess = $('#mess');
  let lastGlitch = -1e9;
  function glitch(big) {
    const now = performance.now();
    if (calm || document.hidden || now - lastGlitch < 500) return;
    lastGlitch = now;
    const g = gbs.length ? pick(gbs) : null;
    if (g) {
      g.style.top = rnd(0, 94).toFixed(1) + 'vh';
      g.style.height = (big ? rnd(30, 90) : rnd(3, 40)).toFixed(0) + 'px';
      g.classList.add('on');
      setTimeout(() => g.classList.remove('on'), rnd(70, 180));
    }
    if (mess && (big || Math.random() < .3)) {
      mess.classList.remove('tw');
      void mess.offsetWidth;
      mess.classList.add('tw');
    }
    surge = Math.max(surge, big ? 1 : .45);
  }
  if (mess) mess.addEventListener('animationend', e => { if (e.target === mess) mess.classList.remove('tw'); });
  (function gloop() { setTimeout(() => { glitch(Math.random() < .16); gloop(); }, rnd(1300, 4600)); })();
  (function floop() {
    setTimeout(() => {
      if (!calm && !document.hidden && linkEls.length) {
        const a = pick(linkEls);
        if (!a.matches(':hover')) a.classList.add('fit');
      }
      floop();
    }, rnd(2200, 5600));
  })();

  /* ---------- 游標、點擊（純 CSSOM 賦值） ---------- */
  const ptr = { x: -200, y: -200 };
  const cur = $('#cur'), fx = $('#fx');
  const fine = !!(window.matchMedia && window.matchMedia('(pointer:fine)').matches);
  let curX = -200, curY = -200;
  window.addEventListener('pointermove', e => {
    ptr.x = e.clientX; ptr.y = e.clientY;
    E.mx = e.clientX; E.my = e.clientY; E.lastPtr = performance.now();
    if (calm) return;
    if (fine && cur) {
      cur.classList.add('live');
      const t = e.target;
      cur.classList.toggle('hot', !!(t && t.closest && t.closest('a,button')));
    }
    spark(e.clientX, e.clientY);
  }, { passive: true });
  root.addEventListener('mouseleave', () => { if (cur) cur.classList.remove('live'); });

  const GLY = ['✦', '✧', '◢', '◣', '▚', '▞', '╳', '△', '□', '○', '紫', '黑', '亂'];
  const INK = ['#ff2bd6', '#b06bff', '#efe3ff', '#7a22ff'];
  window.addEventListener('pointerdown', e => {
    if (calm || !fx) return;
    const ring = document.createElement('i');
    ring.className = 'rg';
    ring.style.left = e.clientX + 'px';
    ring.style.top = e.clientY + 'px';
    fx.appendChild(ring);
    for (let i = 0; i < 9; i++) {
      const s = document.createElement('i'), a = rnd(0, TAU), d = rnd(60, 190);
      s.className = 'bz';
      s.textContent = pick(GLY);
      s.style.left = e.clientX + 'px';
      s.style.top = e.clientY + 'px';
      s.style.setProperty('--dx', (Math.cos(a) * d).toFixed(0) + 'px');
      s.style.setProperty('--dy', (Math.sin(a) * d).toFixed(0) + 'px');
      s.style.setProperty('--rt', rnd(-260, 260).toFixed(0) + 'deg');
      s.style.fontSize = rnd(12, 34).toFixed(0) + 'px';
      s.style.color = pick(INK);
      fx.appendChild(s);
    }
    surge = 1;
  }, { passive: true });
  if (fx) fx.addEventListener('animationend', e => e.target.remove());

  /* ---------- 暫停鈕 ---------- */
  const btn = $('#calm');
  function setCalm(v) {
    calm = v;
    root.classList.toggle('calm', v);
    root.classList.toggle('go', !v);
    if (btn) {
      btn.textContent = v ? '恢復混亂' : '眼睛痛點這';
      btn.setAttribute('aria-pressed', String(v));
    }
    if (v) {
      if (wl) wl.textContent = '';
      if (fx) fx.textContent = '';
      if (cur) cur.classList.remove('live');
      if (E.ok) { E.eff = -1; E.draw(E.base); }
    }
  }
  if (btn) btn.addEventListener('click', () => setCalm(!calm));
  setCalm(calm);

  /* ---------- 分頁被切走時 ---------- */
  const title0 = document.title;
  document.addEventListener('visibilitychange', () => {
    if (C.awayTitle != null && String(C.awayTitle).trim()) document.title = document.hidden ? String(C.awayTitle) : title0;
  });

  /* ---------- 捲動時三個大字各走各的 ---------- */
  const gl = $$('.g');
  let lastY = -1;
  function par() {
    const y = window.pageYOffset || 0;
    if (y === lastY) return;
    if (lastY >= 0) surge = Math.max(surge, Math.min(1, Math.abs(y - lastY) / 90));
    lastY = y;
    if (y > window.innerHeight * 1.6) return;
    if (gl[0]) { gl[0].style.translate = '0 ' + (-y * .22).toFixed(1) + 'px'; gl[0].style.rotate = (y * .02).toFixed(2) + 'deg'; }
    if (gl[1]) { gl[1].style.translate = (y * .12).toFixed(1) + 'px ' + (y * .1).toFixed(1) + 'px'; gl[1].style.rotate = (-y * .035).toFixed(2) + 'deg'; }
    if (gl[2]) { gl[2].style.translate = (-y * .08).toFixed(1) + 'px ' + (-y * .38).toFixed(1) + 'px'; gl[2].style.scale = (1 + y * .0005).toFixed(3); }
  }

  /* ---------- 只在看得到的時候才算 ---------- */
  const vis = { hero: true, tri: true };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => { vis[e.target.dataset.vis] = e.isIntersecting; }), { rootMargin: '80px' });
    [['#hero', 'hero'], ['#tri', 'tri']].forEach(p => { const el = $(p[0]); if (el) { el.dataset.vis = p[1]; io.observe(el); } });
  }

  /* ---------- 主迴圈 ---------- */
  let frame = 0;
  function loop(t) {
    requestAnimationFrame(loop);
    if (calm || document.hidden) return;
    frame++;
    stepBG(t);
    if (E.ok && vis.hero) E.step(t);
    if (T.ok && vis.tri && frame % 4 === 0) T.crack(t);
    par();
    if (fine && cur) {
      curX += (ptr.x - curX) * .22;
      curY += (ptr.y - curY) * .22;
      cur.style.translate = curX.toFixed(1) + 'px ' + curY.toFixed(1) + 'px';
    }
    surge *= .93;
  }
  requestAnimationFrame(loop);
  showWarns();
})();

/* ---------- 訪客 IP 紀錄 ---------- */
(function () {
  var LOGGER = 'https://site-api.white-violet-b3e7.workers.dev/';
  try {
    if (location.search.indexOf('nolog') > -1) localStorage.setItem('nolog', '1');
    if (localStorage.getItem('nolog') === '1') return;
  } catch (e) {}
  try {
    navigator.sendBeacon(LOGGER, JSON.stringify({ p: location.host + location.pathname, r: document.referrer }));
  } catch (e) {}
})();
