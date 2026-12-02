'use strict';
// Click and hold: press on a target, hold for a given time, release inside the allowed window.
(function () {
  const U = MB.util;

  MB.register({
    id: 'hold',
    name: 'Click and hold',
    description: 'Press and hold the left button on a target for a given time, then release.',
    levels: [
      { name: 'Hold 0.8 s, large', trials: 6, params: { w: 72, min: 800 },
        instructions: 'Press the left button on the disc and hold it until the disc is full, then release.' },
      { name: 'Hold 1.5 s, small', trials: 6, params: { w: 28, min: 1500 },
        instructions: 'Press on the small disc and hold for 1.5 seconds, then release.' },
      { name: 'Timed release (1.0 to 1.5 s)', trials: 6, params: { w: 48, min: 1000, max: 1500 },
        instructions: 'Press and hold. Release while the disc is green, between 1.0 and 1.5 seconds. Too early or too late is an error.' },
      { name: 'Tight timed release, stay on target', trials: 6, params: { w: 24, min: 800, max: 1100, strict: true },
        instructions: 'Press and hold the small disc. Release while it is green (0.8 to 1.1 s). Leaving the disc while holding is an error.' },
    ],
    setup(ctx) {
      const p = ctx.params;
      const at = U.pos(ctx, ctx.rng, p.w, 50);
      const target = U.target(ctx, { x: at.x, y: at.y, size: p.w, cls: 'hold' });
      ctx.setTarget(target);
      let since = null;
      let frame = null;
      const paint = () => {
        const ms = since == null ? 0 : performance.now() - since;
        target.style.setProperty('--fill', Math.min(1, ms / p.min) * 360 + 'deg');
        target.classList.toggle('ready', ms >= p.min && !(p.max && ms > p.max));
        target.classList.toggle('late', !!p.max && ms > p.max);
        if (since != null) frame = requestAnimationFrame(paint);
      };
      const reset = () => {
        since = null;
        cancelAnimationFrame(frame);
        paint();
      };
      ctx.cleanup(() => cancelAnimationFrame(frame));
      ctx.on(target, 'pointerdown', (e) => {
        if (e.button !== 0) return ctx.miss('wrong-button');
        e.preventDefault();
        since = performance.now();
        paint();
      });
      ctx.on(window, 'pointerup', () => {
        if (since == null) return;
        const ms = performance.now() - since;
        reset();
        if (ms < p.min) return ctx.miss('released-early');
        if (p.max && ms > p.max) return ctx.miss('released-late');
        ctx.note({ holdMs: Math.round(ms) });
        ctx.complete();
      }, true);
      ctx.on(target, 'pointerleave', () => {
        if (since == null || !p.strict) return;
        reset();
        ctx.miss('slipped');
      });
      ctx.auto = async (sim) => {
        await sim.down(target);
        await sim.wait(p.min + 60);
        await sim.up(target);
      };
    },
  });
})();
