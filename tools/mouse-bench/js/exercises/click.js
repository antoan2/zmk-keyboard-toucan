'use strict';
// Click targets: Fitts-style pointing with varying size and distance, plus edges and corners.
(function () {
  const U = MB.util;
  const RANDOM_SIZES = [14, 20, 32, 56, 80];
  // Normalised positions (0..1) for the edges level: corners, edge centres and the stage centre.
  const EDGE_SEQUENCE = [
    [0, 0], [0.5, 0.5], [1, 1], [0.5, 0], [0, 1], [1, 0.5],
    [1, 0], [0.5, 0.5], [0.5, 1], [0, 0.5], [1, 1], [0, 0],
  ];

  function ringPoint(ctx, k, n, radius) {
    // ISO 9241-9 order: each target is roughly opposite the previous one.
    const slot = (k * Math.ceil(n / 2)) % n;
    const a = (slot / n) * 2 * Math.PI - Math.PI / 2;
    return { x: ctx.size.w / 2 + radius * Math.cos(a), y: ctx.size.h / 2 + radius * Math.sin(a) };
  }

  MB.register({
    id: 'click',
    name: 'Click targets',
    description: 'Point and left-click. Targets shrink and move apart, then sit on edges and corners.',
    levels: [
      { name: 'Large, near', trials: 9, params: { layout: 'ring', w: 96, d: 0.4 },
        instructions: 'Click the highlighted disc. The next disc lights up on the opposite side.' },
      { name: 'Medium, mid distance', trials: 9, params: { layout: 'ring', w: 48, d: 0.65 },
        instructions: 'Click the highlighted disc. Grey discs are not targets.' },
      { name: 'Small, far', trials: 9, params: { layout: 'ring', w: 24, d: 0.92 },
        instructions: 'Click the highlighted disc. Grey discs are not targets.' },
      { name: 'Tiny, far', trials: 9, params: { layout: 'ring', w: 12, d: 0.92 },
        instructions: 'Click the highlighted 12 px disc. Grey discs are not targets.' },
      { name: 'Edges and corners', trials: 12, params: { layout: 'edges', w: 28 },
        instructions: 'Click the highlighted square. Squares touch the edges and corners of the stage. Use fullscreen so that the stage edges are the screen edges.' },
      { name: 'Random sizes and distances', trials: 12, params: { layout: 'random' },
        instructions: 'Click the disc. Size and position change on every trial.' },
    ],
    setup(ctx) {
      const p = ctx.params;
      let w = p.w;
      let at;
      let cls = '';
      if (p.layout === 'ring') {
        const radius = Math.max(w, (p.d * Math.min(ctx.size.w, ctx.size.h) - w) / 2);
        for (let k = 0; k < ctx.count; k++) {
          if (k === ctx.index) continue;
          const g = ringPoint(ctx, k, ctx.count, radius);
          U.target(ctx, { x: g.x, y: g.y, size: w, cls: 'ghost', ok: false });
        }
        at = ringPoint(ctx, ctx.index, ctx.count, radius);
      } else if (p.layout === 'edges') {
        const [nx, ny] = EDGE_SEQUENCE[ctx.index % EDGE_SEQUENCE.length];
        at = { x: w / 2 + nx * (ctx.size.w - w), y: w / 2 + ny * (ctx.size.h - w) };
        cls = 'square';
      } else {
        w = ctx.rng.pick(RANDOM_SIZES);
        at = U.pos(ctx, ctx.rng, w, 8);
      }
      const target = U.target(ctx, { x: at.x, y: at.y, size: w, cls });
      ctx.setTarget(target);
      const from = ctx.pointer();
      if (from) {
        const d = U.dist(from, U.center(target.getBoundingClientRect()));
        ctx.note({ w, d: Math.round(d), fittsId: +Math.log2(d / w + 1).toFixed(2) });
      } else ctx.note({ w });
      ctx.on(target, 'click', (e) => {
        if (e.button === 0) ctx.complete();
      });
      ctx.auto = (sim) => sim.click(target);
    },
  });
})();
