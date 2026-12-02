'use strict';
// Resize: drag the corner handle of a box until the box matches the dashed outline.
(function () {
  const U = MB.util;
  const MIN = 60;

  MB.register({
    id: 'resize',
    name: 'Resize',
    description: 'Drag the bottom-right corner of a box to a target size, with shrinking tolerance.',
    levels: [
      { name: 'Coarse (±14 px)', trials: 5, params: { tol: 14, handle: 22 },
        instructions: 'Drag the corner handle until the box matches the dashed outline, then release. The border turns green when the size is right.' },
      { name: 'Medium (±6 px)', trials: 5, params: { tol: 6, handle: 16 },
        instructions: 'Drag the corner handle until the box matches the dashed outline, then release.' },
      { name: 'Fine (±3 px)', trials: 5, params: { tol: 3, handle: 12 },
        instructions: 'Drag the small corner handle to the dashed outline, within 3 px, then release.' },
      { name: 'Pixel (±1 px)', trials: 5, params: { tol: 1, handle: 10 },
        instructions: 'Drag the small corner handle to the dashed outline, within 1 px, then release.' },
    ],
    setup(ctx) {
      const p = ctx.params;
      const rng = ctx.rng;
      const maxW = Math.max(MIN + 80, Math.min(640, ctx.size.w - 80));
      const maxH = Math.max(MIN + 80, Math.min(420, ctx.size.h - 80));
      const pickSize = () => ({ w: rng.int(MIN + 20, maxW), h: rng.int(MIN + 20, maxH) });
      let size = pickSize();
      let goal = pickSize();
      // Make sure the change is large enough to need a real movement.
      if (Math.abs(goal.w - size.w) < 60) goal.w = size.w > (MIN + maxW) / 2 ? size.w - 90 : size.w + 90;
      if (Math.abs(goal.h - size.h) < 40) goal.h = size.h > (MIN + maxH) / 2 ? size.h - 70 : size.h + 70;
      const left = Math.max(10, (ctx.size.w - maxW) / 2);
      const top = Math.max(10, (ctx.size.h - maxH) / 2);
      const ghost = U.el('div', { class: 'rz-goal', style: { left, top, width: goal.w, height: goal.h } });
      const read = U.el('div', { class: 'rz-read' });
      const handle = U.el('div', { class: 'rz-handle', 'data-ok': '', style: { width: p.handle, height: p.handle } });
      const box = U.el('div', { class: 'rz-box', style: { left, top } }, read, handle);
      ctx.stage.append(ghost, box);
      const ok = () => Math.abs(size.w - goal.w) <= p.tol && Math.abs(size.h - goal.h) <= p.tol;
      const render = () => {
        box.style.width = size.w + 'px';
        box.style.height = size.h + 'px';
        read.textContent = size.w + ' × ' + size.h + '  →  ' + goal.w + ' × ' + goal.h;
        box.classList.toggle('good', ok());
      };
      render();
      const corner = () => {
        const r = ctx.stage.getBoundingClientRect();
        return { left: r.left + left + goal.w - p.tol, top: r.top + top + goal.h - p.tol, width: 2 * p.tol, height: 2 * p.tol };
      };
      ctx.note({ tol: p.tol, deltaW: goal.w - size.w, deltaH: goal.h - size.h });
      ctx.setTarget(handle);
      let from = size;
      U.drag(ctx, handle, {
        start() {
          from = { w: size.w, h: size.h };
          ctx.setTarget(corner());
        },
        move(dx, dy) {
          size = { w: Math.max(MIN, Math.round(from.w + dx)), h: Math.max(MIN, Math.round(from.h + dy)) };
          render();
        },
        end() {
          if (ok()) return ctx.complete();
          ctx.miss('wrong-size');
          ctx.setTarget(handle);
        },
      });
      ctx.auto = async (sim) => {
        const h = U.center(handle.getBoundingClientRect());
        await sim.drag(handle, h.x + goal.w - size.w, h.y + goal.h - size.h);
      };
    },
  });
})();
