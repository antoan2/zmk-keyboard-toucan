'use strict';
// Drag and drop: card into a slot, slider to an exact value, ball along a corridor.
(function () {
  const U = MB.util;
  const PATHS = {
    3: [[0.12, 0.28], [0.5, 0.28], [0.5, 0.72], [0.88, 0.72]],
    5: [[0.1, 0.2], [0.38, 0.2], [0.38, 0.78], [0.64, 0.78], [0.64, 0.36], [0.9, 0.36]],
  };

  function distToSegment(p, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? U.clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0, 1) : 0;
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  }

  function card(ctx) {
    const p = ctx.params;
    const rng = ctx.rng;
    const cw = 96;
    const ch = 56;
    const sw = cw + 2 * p.margin;
    const sh = ch + 2 * p.margin;
    // Card starts in the left third. Slots sit in the right two thirds, one per row band.
    const start = {
      x: 30 + rng() * Math.max(0, ctx.size.w * 0.3 - cw - 30),
      y: 30 + rng() * Math.max(0, ctx.size.h - ch - 60),
    };
    const bands = rng.shuffle([0, 1, 2]).slice(0, p.slots);
    const slots = bands.map((band, i) => {
      const x = ctx.size.w * 0.4 + rng() * Math.max(0, ctx.size.w * 0.6 - sw - 30);
      const y = (ctx.size.h / 3) * band + rng() * Math.max(0, ctx.size.h / 3 - sh - 10) + 5;
      const node = U.el('div', {
        class: 'slot' + (i === 0 ? ' goal' : ''),
        style: { left: x, top: y, width: sw, height: sh },
        text: i === 0 ? 'Drop here' : '',
      });
      ctx.stage.append(node);
      return node;
    });
    const node = U.el('div', {
      class: 'card', 'data-ok': '', text: 'Drag me',
      style: { left: start.x, top: start.y, width: cw, height: ch },
    });
    ctx.stage.append(node);
    ctx.setTarget(node);
    let origin = start;
    const within = (slot, strict) => {
      const c = node.getBoundingClientRect();
      const s = slot.getBoundingClientRect();
      if (!strict) return U.inRect(U.center(c), s);
      return c.left >= s.left && c.top >= s.top && c.right <= s.right && c.bottom <= s.bottom;
    };
    U.drag(ctx, node, {
      start() {
        origin = { x: node.offsetLeft, y: node.offsetTop };
        node.classList.add('dragging');
        ctx.setTarget(slots[0]);
      },
      move(dx, dy) {
        node.style.left = origin.x + dx + 'px';
        node.style.top = origin.y + dy + 'px';
      },
      end() {
        node.classList.remove('dragging');
        if (within(slots[0], p.strict)) return ctx.complete();
        ctx.miss(slots.slice(1).some((s) => within(s, false)) ? 'wrong-slot' : 'dropped-outside');
        ctx.setTarget(node);
      },
    });
    ctx.auto = async (sim) => {
      const c = U.center(slots[0].getBoundingClientRect());
      await sim.drag(node, c.x, c.y);
    };
  }

  function slider(ctx) {
    const p = ctx.params;
    const rng = ctx.rng;
    const width = Math.min(p.width, ctx.size.w - 80);
    const goal = rng.int(0, p.max);
    let initial = rng.int(0, p.max);
    if (Math.abs(initial - goal) < p.max * 0.2) initial = goal > p.max / 2 ? goal - Math.ceil(p.max * 0.4) : goal + Math.ceil(p.max * 0.4);
    const x = 40 + rng() * Math.max(0, ctx.size.w - width - 80);
    const y = 80 + rng() * Math.max(0, ctx.size.h - 200);
    const sl = MB.widgets.slider(ctx, {
      x, y, width, max: p.max, value: initial, handle: p.handle,
      onStart: () => ctx.setTarget(sl.rectFor(goal)),
      onRelease(value) {
        if (value === goal) return ctx.complete();
        ctx.miss('wrong-value');
        ctx.setTarget(sl.handle);
      },
    });
    ctx.stage.append(sl.el);
    ctx.hint('Drag the handle to ' + goal + ' (range 0 to ' + p.max + '), then release.');
    ctx.note({ goal, initial, pxPerStep: +(width / p.max).toFixed(1) });
    ctx.setTarget(sl.handle);
    ctx.auto = async (sim) => {
      const r = sl.rectFor(goal);
      await sim.drag(sl.handle, r.left + 3, r.top + 12);
    };
  }

  function corridor(ctx) {
    const p = ctx.params;
    const flipX = ctx.index % 2 === 1;
    const flipY = (ctx.index >> 1) % 2 === 1;
    const pts = PATHS[p.segments].map(([nx, ny]) => ({
      x: (flipX ? 1 - nx : nx) * ctx.size.w,
      y: (flipY ? 1 - ny : ny) * ctx.size.h,
    }));
    const half = p.corridor / 2;
    const svg = U.svg('svg', { class: 'corridor', width: ctx.size.w, height: ctx.size.h });
    const line = pts.map((q) => q.x + ',' + q.y).join(' ');
    svg.append(
      U.svg('polyline', { points: line, class: 'corridor-band', 'stroke-width': p.corridor }),
      U.svg('polyline', { points: line, class: 'corridor-axis' })
    );
    const last = pts[pts.length - 1];
    svg.append(U.svg('circle', { cx: last.x, cy: last.y, r: half, class: 'corridor-end' }));
    const size = Math.max(14, Math.min(28, p.corridor - 8));
    const ball = U.target(ctx, { x: pts[0].x, y: pts[0].y, size, cls: 'ball' });
    ctx.stage.prepend(svg);
    ctx.setTarget(ball);

    const sr = () => ctx.stage.getBoundingClientRect();
    const pointRect = (q) => {
      const r = sr();
      return { left: r.left + q.x - half, top: r.top + q.y - half, width: p.corridor, height: p.corridor };
    };
    let next = 1; // index of the next vertex to reach
    let outside = false;
    let excursions = 0;
    let grab = { x: 0, y: 0 };
    const place = (q) => {
      ball.style.left = q.x - size / 2 + 'px';
      ball.style.top = q.y - size / 2 + 'px';
    };
    U.drag(ctx, ball, {
      start(e) {
        const r = sr();
        grab = { x: e.clientX - r.left - (ball.offsetLeft + size / 2), y: e.clientY - r.top - (ball.offsetTop + size / 2) };
        ctx.setTarget(pointRect(pts[next]));
      },
      move(dx, dy, e) {
        const r = sr();
        const q = { x: e.clientX - r.left - grab.x, y: e.clientY - r.top - grab.y };
        place(q);
        let d = Infinity;
        for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, distToSegment(q, pts[i], pts[i + 1]));
        const out = d > half;
        if (out && !outside) {
          excursions++;
          ctx.miss('left-corridor');
        }
        outside = out;
        ball.classList.toggle('bad', out);
        if (next < pts.length - 1 && U.dist(q, pts[next]) <= half) {
          next++;
          ctx.setTarget(pointRect(pts[next]));
        }
      },
      end(dx, dy, e) {
        const r = sr();
        const q = { x: e.clientX - r.left - grab.x, y: e.clientY - r.top - grab.y };
        if (next === pts.length - 1 && U.dist(q, last) <= half) {
          ctx.note({ excursions });
          return ctx.complete();
        }
        ctx.miss('released-early');
        next = 1;
        outside = false;
        ball.classList.remove('bad');
        place(pts[0]);
        ctx.setTarget(ball);
      },
    });
    ctx.auto = async (sim) => {
      const r = sr();
      await sim.drag(ball, pts.slice(1).map((q) => ({ x: r.left + q.x, y: r.top + q.y })));
    };
  }

  MB.register({
    id: 'drag',
    name: 'Drag and drop',
    description: 'Press, move and release: a card into a slot, a slider to an exact value, a ball along a path.',
    levels: [
      { name: 'Card into a large slot', trials: 6, params: { kind: 'card', margin: 34, slots: 1, strict: false },
        instructions: 'Drag the card and release it over the slot.' },
      { name: 'Card into a tight slot, with decoys', trials: 6, params: { kind: 'card', margin: 7, slots: 3, strict: true },
        instructions: 'Drag the card fully inside the slot marked “Drop here”. Other slots are decoys.' },
      { name: 'Slider, coarse steps', trials: 6, params: { kind: 'slider', max: 20, width: 480, handle: 24 },
        instructions: 'Drag the slider handle to the requested value and release. A release on another value is an error.' },
      { name: 'Slider, fine steps', trials: 6, params: { kind: 'slider', max: 100, width: 400, handle: 18 },
        instructions: 'Drag the slider handle to the exact value (4 px per step) and release.' },
      { name: 'Path, wide corridor', trials: 4, params: { kind: 'path', segments: 3, corridor: 56 },
        instructions: 'Drag the ball along the corridor to the ringed end and release. Each exit from the corridor is an error.' },
      { name: 'Path, narrow corridor', trials: 4, params: { kind: 'path', segments: 5, corridor: 26 },
        instructions: 'Drag the ball along the narrow corridor to the ringed end and release. Each exit from the corridor is an error.' },
    ],
    setup(ctx) {
      if (ctx.params.kind === 'card') card(ctx);
      else if (ctx.params.kind === 'slider') slider(ctx);
      else corridor(ctx);
    },
  });
})();
