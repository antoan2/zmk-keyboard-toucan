'use strict';
// Scrolling: bring a row or column into a band, scroll then click, and pan in two dimensions.
// Scroll metrics: scrollPathPx (distance scrolled), scrollIdealPx (shortest distance needed),
// and the overshoot (distance scrolled past the valid range).
(function () {
  const U = MB.util;
  const DWELL_MS = 500;

  // Tracks scroll travel on one axis against the valid range [lo, hi].
  function axisTracker(ctx, start, lo, hi) {
    let last = start;
    let path = 0;
    let over = 0;
    let reversals = 0;
    let dir = 0;
    const ideal = start < lo ? lo - start : start > hi ? start - hi : 0;
    return {
      update(v) {
        const d = v - last;
        if (!d) return;
        ctx.react();
        path += Math.abs(d);
        const nd = Math.sign(d);
        if (dir && nd !== dir) reversals++;
        dir = nd;
        last = v;
        if (start < lo) over = Math.max(over, v - hi);
        else if (start > hi) over = Math.max(over, lo - v);
      },
      inRange: () => last >= lo - 0.5 && last <= hi + 0.5,
      stats: () => ({ path, ideal, over, reversals }),
    };
  }

  function report(ctx, trackers) {
    const s = trackers.map((t) => t.stats());
    const path = s.reduce((a, x) => a + x.path, 0);
    const ideal = s.reduce((a, x) => a + x.ideal, 0);
    ctx.setOvershoot(Math.max(...s.map((x) => x.over)));
    ctx.note({
      scrollPathPx: Math.round(path),
      scrollIdealPx: Math.round(ideal),
      scrollRatio: ideal > 0 ? +(path / ideal).toFixed(2) : null,
      reversals: s.reduce((a, x) => a + x.reversals, 0),
    });
  }

  function frame(ctx, w, h) {
    const box = U.el('div', { class: 'scrollbox', 'data-ok': '', tabindex: '0', style: { width: w, height: h } });
    const wrap = U.el('div', { class: 'scrollwrap', style: { left: (ctx.size.w - w) / 2, top: (ctx.size.h - h) / 2, width: w, height: h } }, box);
    ctx.stage.append(wrap);
    return { box, wrap };
  }

  // Levels 1 to 4: a list on one axis.
  function list(ctx) {
    const p = ctx.params;
    const rng = ctx.rng;
    const horizontal = p.axis === 'x';
    const item = horizontal ? 96 : 34;
    const w = Math.min(horizontal ? 760 : 420, ctx.size.w - 40);
    const h = Math.min(horizontal ? 190 : 460, ctx.size.h - 40);
    const { box, wrap } = frame(ctx, w, h);
    const view = horizontal ? w : h;
    const perView = Math.floor(view / item);
    const strip = U.el('div', { class: horizontal ? 'strip-x' : 'strip-y' });
    // Start and goal are far apart, in a direction that alternates between trials.
    const down = ctx.index % 2 === 0;
    const far = rng.int(Math.floor(p.items * 0.35), Math.floor(p.items * 0.6));
    const startItem = down ? rng.int(0, 12) : p.items - perView - rng.int(0, 12);
    const goal = U.clamp(down ? startItem + far : startItem - far, 4, p.items - 5);
    let goalNode = null;
    let goalButton = null;
    for (let i = 0; i < p.items; i++) {
      const label = (horizontal ? 'Col ' : 'Row ') + String(i + 1).padStart(3, '0');
      const button = p.click ? U.el('button', { class: 'row-btn', type: 'button', text: 'Open', tabindex: '-1' }) : null;
      const node = U.el('div', { class: 'item' + (i === goal ? ' goal' : ''), style: horizontal ? { width: item } : { height: item } },
        U.el('span', { text: label }), button);
      if (button) {
        button.addEventListener('click', () => {
          if (i !== goal) return ctx.miss('wrong-row');
          report(ctx, [tracker]);
          ctx.complete();
        });
      }
      if (i === goal) {
        goalNode = node;
        goalButton = button;
      }
      strip.append(node);
    }
    box.append(strip);
    const prop = horizontal ? 'scrollLeft' : 'scrollTop';
    box[prop] = startItem * item;
    const start = box[prop];
    const goalStart = goal * item;
    // Valid scroll range: the goal item sits fully inside the band (or inside the view for click levels).
    const band = p.click ? view : Math.round(p.band * item);
    const bandStart = (view - band) / 2;
    const lo = goalStart + item - bandStart - band;
    const hi = goalStart - bandStart;
    const tracker = axisTracker(ctx, start, lo, hi);
    if (!p.click) {
      wrap.append(U.el('div', {
        class: 'band ' + (horizontal ? 'band-x' : 'band-y'),
        style: horizontal ? { left: bandStart, width: band } : { top: bandStart, height: band },
      }));
    }
    const name = (horizontal ? 'column ' : 'row ') + (goal + 1);
    ctx.hint(p.click ? 'Scroll to ' + name + ' and click its “Open” button.' : 'Scroll until ' + name + ' sits inside the dashed band, then wait.');
    ctx.note({ items: Math.abs(goal - startItem) });

    let timer = null;
    ctx.on(box, 'scroll', () => {
      tracker.update(box[prop]);
      if (p.click) return;
      if (!tracker.inRange()) {
        clearTimeout(timer);
        timer = null;
        goalNode.classList.remove('held');
      } else if (!timer) {
        goalNode.classList.add('held');
        timer = ctx.timeout(() => {
          report(ctx, [tracker]);
          ctx.complete();
        }, DWELL_MS);
      }
    });
    ctx.auto = async (sim) => {
      await sim.moveTo(box);
      box[prop] = Math.round((lo + hi) / 2);
      await sim.wait(DWELL_MS + 200);
      if (goalButton) await sim.click(goalButton);
    };
  }

  // Level 5: a large canvas, a small target, and a minimap.
  function pan(ctx) {
    const rng = ctx.rng;
    const W = 3200;
    const H = 2400;
    const size = 26;
    const w = Math.min(820, ctx.size.w - 220);
    const h = Math.min(520, ctx.size.h - 40);
    const { box, wrap } = frame(ctx, w, h);
    wrap.style.left = Math.max(10, (ctx.size.w - w - 164) / 2) + 'px'; // leave room for the minimap
    const goal = { x: rng.int(200, W - 200), y: rng.int(200, H - 200) };
    const start = { x: rng.int(0, W - w), y: rng.int(0, H - h) };
    // Keep the target out of the first view.
    if (goal.x > start.x - size && goal.x < start.x + w && goal.y > start.y - size && goal.y < start.y + h) {
      start.x = goal.x > W / 2 ? 0 : W - w;
    }
    const dot = U.el('button', { class: 'pan-goal', type: 'button', 'aria-label': 'Target', tabindex: '-1',
      style: { left: goal.x - size / 2, top: goal.y - size / 2, width: size, height: size } });
    box.append(U.el('div', { class: 'pan-canvas', style: { width: W, height: H } }, dot));
    box.scrollLeft = start.x;
    box.scrollTop = start.y;
    const scale = 150 / W;
    const viewMark = U.el('div', { class: 'mini-view', style: { width: w * scale, height: h * scale } });
    const mini = U.el('div', { class: 'minimap', style: { width: W * scale, height: H * scale, left: w + 14, top: 0 } },
      U.el('div', { class: 'mini-goal', style: { left: goal.x * scale - 3, top: goal.y * scale - 3 } }), viewMark);
    wrap.append(mini);
    const tx = axisTracker(ctx, box.scrollLeft, goal.x + size / 2 - w, goal.x - size / 2);
    const ty = axisTracker(ctx, box.scrollTop, goal.y + size / 2 - h, goal.y - size / 2);
    const sync = () => {
      viewMark.style.left = box.scrollLeft * scale + 'px';
      viewMark.style.top = box.scrollTop * scale + 'px';
    };
    sync();
    ctx.hint('Scroll in both directions to the dot shown on the minimap, then click it.');
    ctx.on(box, 'scroll', () => {
      tx.update(box.scrollLeft);
      ty.update(box.scrollTop);
      sync();
    });
    ctx.on(dot, 'click', () => {
      report(ctx, [tx, ty]);
      ctx.complete();
    });
    ctx.auto = async (sim) => {
      await sim.moveTo(box);
      box.scrollLeft = goal.x - w / 2;
      box.scrollTop = goal.y - h / 2;
      await sim.wait(100);
      await sim.click(dot);
    };
  }

  MB.register({
    id: 'scroll',
    name: 'Scrolling',
    description: 'Scroll a long list to a target, scroll sideways, scroll then click, and pan a large area.',
    levels: [
      { name: 'Vertical, wide band', trials: 5, params: { axis: 'y', items: 200, band: 5 },
        instructions: 'Scroll the list until the highlighted row is inside the dashed band. Hold it there for half a second.' },
      { name: 'Vertical, narrow band', trials: 5, params: { axis: 'y', items: 200, band: 1.5 },
        instructions: 'Scroll the list until the highlighted row is inside the narrow dashed band. Hold it there for half a second.' },
      { name: 'Horizontal', trials: 5, params: { axis: 'x', items: 120, band: 3 },
        instructions: 'Scroll sideways until the highlighted column is inside the dashed band. Use horizontal scroll, Shift+wheel, or the scrollbar.' },
      { name: 'Scroll, then click', trials: 5, params: { axis: 'y', items: 200, click: true },
        instructions: 'Scroll to the highlighted row and click its “Open” button. Another “Open” button is an error.' },
      { name: 'Pan in two dimensions, then click', trials: 4, params: { pan: true },
        instructions: 'The minimap shows the view (rectangle) and the target (dot). Scroll both ways to the target and click it.' },
    ],
    setup(ctx) {
      if (ctx.params.pan) pan(ctx);
      else list(ctx);
    },
  });
})();
