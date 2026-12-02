'use strict';
// Mouse buttons: double-click, triple-click, right-click with a context menu, middle-click.
(function () {
  const U = MB.util;
  const MENU_ITEMS = ['Open', 'Copy', 'Rename', 'Delete', 'Properties'];
  const LABELS = { left: '1×', double: '2×', triple: '3×', right: 'R', middle: 'M' };
  const HINTS = {
    left: 'Left-click the disc once.',
    double: 'Double-click the disc.',
    triple: 'Triple-click the disc.',
    middle: 'Middle-click the disc.',
  };

  MB.register({
    id: 'buttons',
    name: 'Mouse buttons',
    description: 'Double-click, triple-click, right-click with a context menu, and middle-click.',
    levels: [
      { name: 'Double-click, large', trials: 6, params: { action: 'double', w: 64 },
        instructions: 'Double-click the disc. Two slow clicks count as an error.' },
      { name: 'Double-click, small', trials: 6, params: { action: 'double', w: 22 },
        instructions: 'Double-click the small disc without leaving it.' },
      { name: 'Triple-click', trials: 6, params: { action: 'triple', w: 40 },
        instructions: 'Triple-click the disc.' },
      { name: 'Right-click and context menu', trials: 6, params: { action: 'right', w: 40 },
        instructions: 'Right-click the disc, then left-click the menu item named in the instruction.' },
      { name: 'Middle-click', trials: 6, params: { action: 'middle', w: 32 },
        instructions: 'Middle-click the disc.' },
      { name: 'Mixed buttons, small', trials: 10, params: { action: 'mixed', w: 24 },
        instructions: 'Read the instruction for each disc: 1× left, 2× double, 3× triple, R right, M middle.' },
    ],
    setup(ctx) {
      const p = ctx.params;
      const action = p.action === 'mixed' ? ctx.rng.pick(['left', 'double', 'triple', 'right', 'middle']) : p.action;
      const at = U.pos(ctx, ctx.rng, p.w, 60);
      const target = U.target(ctx, { x: at.x, y: at.y, size: p.w, label: p.w >= 32 ? LABELS[action] : '' });
      const item = ctx.rng.pick(MENU_ITEMS);
      ctx.hint(action === 'right' ? 'Right-click the disc, then choose “' + item + '”.' : HINTS[action]);
      ctx.note({ action });
      ctx.setTarget(target);

      let menu = null;
      let started = false;
      ctx.on(target, 'click', (e) => {
        if (e.button !== 0) return;
        if (action === 'right' || action === 'middle') return ctx.miss('wrong-button');
        const need = action === 'triple' ? 3 : action === 'double' ? 2 : 1;
        if (e.detail >= need) return ctx.complete();
        // A click that restarts the count means the previous multi-click was too slow.
        if (e.detail === 1 && started) ctx.miss('too-slow');
        started = true;
      });
      ctx.on(target, 'auxclick', (e) => {
        if (e.button !== 1) return;
        if (action === 'middle') ctx.complete();
        else ctx.miss('wrong-button');
      });
      ctx.on(target, 'contextmenu', (e) => {
        if (action !== 'right') return ctx.miss('wrong-button');
        if (menu) menu.close();
        menu = MB.widgets.contextMenu(ctx, e.clientX, e.clientY, MENU_ITEMS, (picked) => {
          if (picked === item) ctx.complete();
          else {
            ctx.miss('wrong-item');
            ctx.setTarget(target);
          }
        });
        ctx.setTarget(menu.el.querySelector('[data-item="' + item + '"]'));
      });

      ctx.auto = async (sim) => {
        if (action === 'right') {
          await sim.click(target, { button: 2 });
          await sim.click(ctx.stage.querySelector('.ctxmenu [data-item="' + item + '"]'));
        } else if (action === 'middle') await sim.click(target, { button: 1 });
        else await sim.click(target, { detail: action === 'triple' ? 3 : action === 'double' ? 2 : 1 });
      };
    },
  });
})();
