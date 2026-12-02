'use strict';
// Shared namespace, DOM helpers, seeded random numbers, geometry and small widgets.
(function () {
  const MB = (window.MB = { exercises: [], byId: {}, widgets: {} });

  // Register an exercise. Level ids are 1-based positions in `levels`.
  MB.register = function (def) {
    def.levels.forEach((level, i) => {
      level.id = i + 1;
      level.params = level.params || {};
    });
    MB.exercises.push(def);
    MB.byId[def.id] = def;
  };

  const U = (MB.util = {});

  U.el = function (tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'style' && typeof v === 'object') {
        for (const [p, val] of Object.entries(v)) {
          node.style[p] = typeof val === 'number' ? val + 'px' : val;
        }
      } else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat(Infinity)) if (c != null && c !== false) node.append(c);
    return node;
  };

  U.svg = function (tag, attrs) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
    return node;
  };

  // Deterministic random numbers: the same seed gives the same trial layout for every mode.
  U.rng = function (seed) {
    let h = 1779033703 ^ seed.length;
    for (let i = 0; i < seed.length; i++) {
      h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    let a = h >>> 0;
    const next = function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next();
    next();
    next.int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
    next.pick = (arr) => arr[Math.floor(next() * arr.length)];
    next.shuffle = (arr) => {
      const out = arr.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    };
    return next;
  };

  U.clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  U.dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  U.center = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  U.inRect = (p, r) => p.x >= r.left && p.x <= r.left + r.width && p.y >= r.top && p.y <= r.top + r.height;
  U.distToRect = function (p, r) {
    const dx = Math.max(r.left - p.x, 0, p.x - (r.left + r.width));
    const dy = Math.max(r.top - p.y, 0, p.y - (r.top + r.height));
    return Math.hypot(dx, dy);
  };
  U.sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  U.mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
  U.median = function (xs) {
    if (!xs.length) return null;
    const s = xs.slice().sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };

  U.fmtMs = function (ms) {
    if (ms == null) return '–';
    return ms < 1000 ? Math.round(ms) + ' ms' : (ms / 1000).toFixed(2) + ' s';
  };
  U.fmtNum = (v, digits) => (v == null || Number.isNaN(v) ? '–' : Number(v).toFixed(digits == null ? 2 : digits));

  // A random centre point for a `size` px element inside the stage.
  U.pos = function (ctx, rng, size, margin) {
    const m = (margin == null ? 24 : margin) + size / 2;
    return {
      x: m + rng() * Math.max(0, ctx.size.w - 2 * m),
      y: m + rng() * Math.max(0, ctx.size.h - 2 * m),
    };
  };

  // A round or square target centred on (x, y) in stage coordinates.
  U.target = function (ctx, o) {
    const node = U.el(
      'div',
      {
        class: 'tgt ' + (o.cls || ''),
        'data-ok': o.ok === false ? null : '',
        style: { left: o.x - o.size / 2, top: o.y - o.size / 2, width: o.size, height: o.size },
      },
      o.label ? U.el('span', { class: 'tgt-label', text: o.label }) : null
    );
    ctx.stage.append(node);
    return node;
  };

  // Pointer drag with the primary button. Callbacks: start(e), move(dx, dy, e), end(dx, dy, e).
  U.drag = function (ctx, handle, cb) {
    handle.style.touchAction = 'none';
    let off = null;
    ctx.on(handle, 'pointerdown', (e) => {
      if (e.button !== 0 || off) return;
      e.preventDefault();
      const sx = e.clientX;
      const sy = e.clientY;
      try {
        handle.setPointerCapture(e.pointerId);
      } catch (err) {
        /* synthetic events have no active pointer */
      }
      if (cb.start) cb.start(e);
      const move = (ev) => cb.move && cb.move(ev.clientX - sx, ev.clientY - sy, ev);
      const up = (ev) => {
        off();
        if (cb.end) cb.end(ev.clientX - sx, ev.clientY - sy, ev);
      };
      off = () => {
        window.removeEventListener('pointermove', move, true);
        window.removeEventListener('pointerup', up, true);
        window.removeEventListener('pointercancel', up, true);
        off = null;
      };
      window.addEventListener('pointermove', move, true);
      window.addEventListener('pointerup', up, true);
      window.addEventListener('pointercancel', up, true);
    });
    ctx.cleanup(() => off && off());
  };

  // Context menu shown at client coordinates. Calls onPick(item) on a left click.
  MB.widgets.contextMenu = function (ctx, clientX, clientY, items, onPick) {
    const sr = ctx.stage.getBoundingClientRect();
    const menu = U.el('ul', { class: 'ctxmenu', 'data-ok': '', role: 'menu' });
    const close = () => menu.remove();
    for (const item of items) {
      menu.append(
        U.el('li', {
          role: 'menuitem',
          text: item,
          'data-item': item,
          onclick: (e) => {
            if (e.button !== 0) return;
            close();
            onPick(item);
          },
        })
      );
    }
    ctx.stage.append(menu);
    const x = U.clamp(clientX - sr.left, 0, sr.width - menu.offsetWidth - 2);
    const y = U.clamp(clientY - sr.top, 0, sr.height - menu.offsetHeight - 2);
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    ctx.on(ctx.stage, 'pointerdown', (e) => {
      if (menu.isConnected && !menu.contains(e.target)) close();
    });
    return { el: menu, close };
  };

  // Horizontal slider with integer values 0..max. Options: x, y, width, max, value, handle,
  // onStart(), onRelease(value).
  MB.widgets.slider = function (ctx, o) {
    const hs = o.handle || 22;
    const track = U.el('div', { class: 'sl-track' });
    const handle = U.el('div', { class: 'sl-handle', 'data-ok': '', style: { width: hs, height: hs } });
    const out = U.el('div', { class: 'sl-value', 'aria-live': 'off' });
    const wrap = U.el('div', { class: 'sl', style: { left: o.x, top: o.y, width: o.width } }, track, handle, out);
    let value = 0;
    const api = {
      el: wrap,
      handle,
      get value() {
        return value;
      },
      set(v) {
        value = U.clamp(Math.round(v), 0, o.max);
        handle.style.left = (value / o.max) * o.width + 'px';
        out.textContent = String(value);
      },
      // Client rectangle of the handle position for value v.
      rectFor(v) {
        const r = track.getBoundingClientRect();
        return { left: r.left + (v / o.max) * r.width - 3, top: r.top + r.height / 2 - 12, width: 6, height: 24 };
      },
    };
    api.set(o.value);
    let grab = 0;
    U.drag(ctx, handle, {
      start(e) {
        const r = handle.getBoundingClientRect();
        grab = e.clientX - (r.left + r.width / 2);
        if (o.onStart) o.onStart();
      },
      move(dx, dy, e) {
        const r = track.getBoundingClientRect();
        api.set(((e.clientX - grab - r.left) / r.width) * o.max);
      },
      end() {
        if (o.onRelease) o.onRelease(value);
      },
    });
    return api;
  };
})();
