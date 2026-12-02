'use strict';
// Multi-screen mode. Active only with a `layout` query parameter; MB.layout stays null otherwise.
//
//   index.html?layout=<name>:<x>,<y>,<w>,<h>;<name>:...   screen rects in desktop pixels
//             &home=<name>   screen that holds the menu and the instruction bar (default: first screen)
//             &pin=<name>    run the single-screen exercises on this screen only (default: rotate)
//
// The window must cover the bounding box of the screens. MB.layout then gives:
//   screens[i] = { name, rect, usable }   rects { x, y, w, h } in client pixels; `usable` excludes the instruction bar
//   dead[]                                 rects of the window that no screen covers
//   map = { kind: 'exact' | 'offset' | 'scaled', scale, ox, oy }
//   sub(stage, i)     appends a stage element that covers the usable rect of screen i
//   pick(ex, level, trial)                 screen index for one trial of a single-screen exercise
//   walk                                   screen order in which two successive entries always differ
//   screenAt(point)   index of the screen under a client point (home screen when none)
//   record()          the value saved with each run
(function () {
  const U = MB.util;
  const HUD_H = 88; // height of the instruction bar, see .hud in style.css
  MB.layout = null;
  MB.layoutError = '';

  const query = new URLSearchParams(location.search);
  const spec = query.get('layout');
  if (!spec) return;

  const defs = [];
  for (const part of spec.split(';').filter(Boolean)) {
    const m = /^([^:;,]+):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(part.trim());
    if (!m || +m[4] < 1 || +m[5] < 1) {
      MB.layoutError = 'Invalid layout parameter near “' + part + '”. Expected name:x,y,w,h;name:x,y,w,h. The bench runs in single-window mode.';
      return;
    }
    defs.push({ name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] });
  }
  if (!defs.length) return;

  const bx = Math.min(...defs.map((d) => d.x));
  const by = Math.min(...defs.map((d) => d.y));
  const bbox = { x: bx, y: by, w: Math.max(...defs.map((d) => d.x + d.w)) - bx, h: Math.max(...defs.map((d) => d.y + d.h)) - by };
  const indexOf = (name) => defs.findIndex((d) => d.name === name);
  const home = Math.max(0, indexOf(query.get('home')));
  const pin = query.get('pin') ? indexOf(query.get('pin')) : -1;

  // Screen order for successive trials. Two neighbours always differ, also across the wrap.
  const walk = [];
  for (let k = 1; k < Math.max(2, defs.length); k++) for (let i = 0; i < defs.length; i++) walk.push((i * k) % defs.length);

  const L = (MB.layout = { spec, bbox, home, pin, walk, hudHeight: HUD_H, screens: [], dead: [], map: null, warnings: [] });

  const intersect = (a, b) => {
    const x = Math.max(a.x, b.x);
    const y = Math.max(a.y, b.y);
    return { x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, h: Math.min(a.y + a.h, b.y + b.h) - y };
  };

  // Parts of the window that no screen covers, as a few rectangles.
  function deadRects(view, rects) {
    const cuts = (lo, hi, values) => [...new Set([lo, hi, ...values.filter((v) => v > lo && v < hi)])].sort((a, b) => a - b);
    const xs = cuts(0, view.w, rects.flatMap((r) => [r.x, r.x + r.w]));
    const ys = cuts(0, view.h, rects.flatMap((r) => [r.y, r.y + r.h]));
    const covered = (x, y) => rects.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
    const out = [];
    for (let j = 0; j < ys.length - 1; j++) {
      let run = null;
      for (let i = 0; i < xs.length - 1; i++) {
        if (covered((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2)) run = null;
        else if (run) run.w = xs[i + 1] - run.x;
        else out.push((run = { x: xs[i], y: ys[j], w: xs[i + 1] - xs[i], h: ys[j + 1] - ys[j] }));
      }
    }
    // Merge bands that share the same horizontal extent.
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        if (out[j].x === out[i].x && out[j].w === out[i].w && out[j].y === out[i].y + out[i].h) {
          out[i].h += out[j].h;
          out.splice(j--, 1);
        }
      }
    }
    return out;
  }

  function compute() {
    const iw = window.innerWidth;
    const ih = window.innerHeight;
    const ow = window.outerWidth || iw;
    const oh = window.outerHeight || ih;
    const near = (a, b) => Math.abs(a - b) <= 1;
    const map = (L.map = { kind: 'exact', scale: 1, ox: 0, oy: 0 });
    L.warnings = [];
    if (!(near(iw, bbox.w) && near(ih, bbox.h))) {
      if (near(ow, bbox.w) && near(oh, bbox.h) && iw <= ow && ih <= oh) {
        // The window covers the screens but the browser shows its own bars. Assume they sit at the top.
        map.kind = 'offset';
        map.ox = -Math.round((ow - iw) / 2);
        map.oy = -(oh - ih);
        L.warnings.push('The browser bars hide the top ' + (oh - ih) + ' px of the layout. Targets avoid the hidden strip.');
      } else {
        map.kind = 'scaled';
        map.scale = Math.min(iw / bbox.w, ih / bbox.h);
        L.warnings.push('The window is ' + iw + '×' + ih + ' px but the screens cover ' + bbox.w + '×' + bbox.h + ' px. The layout is scaled by ' +
          map.scale.toFixed(3) + ': screen areas do not match the real screens. Start the bench with span.sh.');
      }
    }
    const view = { x: 0, y: 0, w: iw, h: ih };
    L.screens = defs.map((d, i) => {
      const x0 = Math.ceil((d.x - bbox.x) * map.scale + map.ox);
      const y0 = Math.ceil((d.y - bbox.y) * map.scale + map.oy);
      const x1 = Math.floor((d.x - bbox.x + d.w) * map.scale + map.ox);
      const y1 = Math.floor((d.y - bbox.y + d.h) * map.scale + map.oy);
      const rect = intersect({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, view);
      rect.w = Math.max(0, rect.w);
      rect.h = Math.max(0, rect.h);
      const bar = i === home ? Math.min(HUD_H, rect.h) : 0;
      return { name: d.name, def: d, rect, usable: { x: rect.x, y: rect.y + bar, w: rect.w, h: rect.h - bar } };
    });
    L.dead = deadRects(view, L.screens.map((s) => s.rect));
    const small = L.screens.filter((s) => s.usable.w < 480 || s.usable.h < 360).map((s) => s.name);
    if (small.length) L.warnings.push('Too small for some exercises: ' + small.join(', ') + '.');
  }

  // ---------- Drawing ----------

  const backdrop = U.el('div', { class: 'span-backdrop', 'aria-hidden': 'true' });
  const homeBox = U.el('div', { id: 'span-home' });

  function draw() {
    const px = (r) => ({ left: r.x, top: r.y, width: r.w, height: r.h });
    backdrop.replaceChildren(
      ...L.screens.map((s) => U.el('div', { class: 'span-screen', style: px(s.rect) },
        U.el('span', { class: 'span-name', text: s.name + ' · ' + s.def.w + '×' + s.def.h }))),
      ...L.dead.map((r) => U.el('div', { class: 'span-dead', style: px(r) }, U.el('span', { text: 'No screen' })))
    );
    const h = L.screens[home].rect;
    Object.assign(homeBox.style, { left: h.x + 'px', top: h.y + 'px', width: h.w + 'px', height: h.h + 'px' });
    const root = document.documentElement.style;
    root.setProperty('--home-x', h.x + 'px');
    root.setProperty('--home-y', h.y + 'px');
    root.setProperty('--home-w', h.w + 'px');
  }

  L.sub = function (stage, i) {
    const u = L.screens[i].usable;
    const sr = stage.getBoundingClientRect();
    const node = U.el('div', { class: 'stage sub', 'data-screen': L.screens[i].name,
      style: { left: u.x - sr.left, top: u.y - sr.top, width: u.w, height: u.h } });
    stage.append(node);
    return node;
  };

  L.pick = function (exercise, level, index) {
    if (pin >= 0) return pin;
    const offset = U.rng(exercise.id + '/' + level.id + '/screens').int(0, walk.length - 1);
    return walk[(index + offset) % walk.length];
  };

  L.screenAt = function (p) {
    const i = p ? L.screens.findIndex((s) => p.x >= s.rect.x && p.x < s.rect.x + s.rect.w && p.y >= s.rect.y && p.y < s.rect.y + s.rect.h) : -1;
    return i < 0 ? home : i;
  };

  L.record = () => ({
    spec,
    home: defs[home].name,
    pin: pin >= 0 ? defs[pin].name : null,
    map: L.map.kind,
    scale: +L.map.scale.toFixed(4),
  });

  compute();
  draw();
  document.body.classList.add('span');
  document.body.prepend(backdrop, homeBox);
  // The menu lives inside the home screen.
  homeBox.append(document.querySelector('.top'), document.querySelector('#view'));
  window.addEventListener('resize', () => {
    compute();
    draw();
    if (L.onchange) L.onchange();
  });
})();
