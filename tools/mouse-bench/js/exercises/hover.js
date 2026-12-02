'use strict';
// Hover: steady dwell on a target, a tooltip that needs a steady hover, and nested hover menus.
(function () {
  const U = MB.util;
  const CLOSE_DELAY_MS = 350;
  const MENU = [
    ['File', [
      ['New', [['Document'], ['Spreadsheet'], ['Folder']]],
      ['Open recent', [['notes.txt'], ['budget.ods'], ['plan.md']]],
      ['Export', [['PDF'], ['PNG'], ['CSV']]],
      ['Print'],
      ['Close'],
    ]],
    ['Edit', [
      ['Undo'],
      ['Find', [['Find next'], ['Find previous'], ['Replace']]],
      ['Paste special', [['Plain text'], ['Values only'], ['Link']]],
      ['Select all'],
      ['Preferences'],
    ]],
    ['View', [
      ['Zoom', [['75%'], ['100%'], ['150%']]],
      ['Sidebar', [['Left'], ['Right'], ['Hidden']]],
      ['Theme', [['Light'], ['Dark'], ['System']]],
      ['Full width'],
      ['Status bar'],
    ]],
  ];

  function leafPaths(items, prefix, out) {
    for (const [label, children] of items) {
      const path = prefix.concat(label);
      if (children) leafPaths(children, path, out);
      else out.push(path);
    }
    return out;
  }
  const PATHS = leafPaths(MENU, [], []);

  function dwell(ctx) {
    const p = ctx.params;
    const at = U.pos(ctx, ctx.rng, p.w, 40);
    const target = U.target(ctx, { x: at.x, y: at.y, size: p.w, cls: 'dwell' });
    const fill = U.el('div', { class: 'dwell-fill' });
    target.append(fill);
    ctx.setTarget(target);
    let timer = null;
    let since = 0;
    const enter = () => {
      if (timer) return;
      since = performance.now();
      fill.style.transition = 'transform ' + p.ms + 'ms linear';
      fill.style.transform = 'scale(1)';
      timer = ctx.timeout(() => ctx.complete(), p.ms);
    };
    const leave = () => {
      if (!timer) return;
      clearTimeout(timer);
      timer = null;
      fill.style.transition = 'none';
      fill.style.transform = 'scale(0)';
      if (performance.now() - since > 150) ctx.miss('left-early');
    };
    ctx.on(target, 'pointerenter', enter);
    ctx.on(target, 'pointermove', enter);
    ctx.on(target, 'pointerleave', leave);
    ctx.auto = async (sim) => {
      await sim.enter(target);
      await sim.wait(p.ms + 100);
    };
  }

  function tooltip(ctx) {
    const p = ctx.params;
    const rng = ctx.rng;
    const codes = rng.shuffle([17, 24, 38, 46, 52, 63, 71, 85, 94]).slice(0, 4);
    const code = codes[0];
    const at = U.pos(ctx, rng, p.w, 120);
    const icon = U.target(ctx, { x: at.x, y: at.y, size: p.w, cls: 'info', label: 'i' });
    const tip = U.el('div', { class: 'tooltip', role: 'tooltip', hidden: true, text: 'Code ' + code,
      style: { left: at.x + p.w / 2 + 8, top: at.y - 16 } });
    ctx.stage.append(tip);
    // The answer buttons sit away from the icon, so the tooltip is hidden while the user answers.
    const bx = at.x > ctx.size.w / 2 ? ctx.size.w * 0.12 : ctx.size.w * 0.6;
    const by = at.y > ctx.size.h / 2 ? ctx.size.h * 0.15 : ctx.size.h * 0.7;
    const row = U.el('div', { class: 'choices', 'data-ok': '', style: { left: bx, top: by } });
    const buttons = {};
    for (const c of rng.shuffle(codes)) {
      buttons[c] = U.el('button', { type: 'button', class: 'choice', text: String(c), tabindex: '-1',
        onclick: () => (c === code ? ctx.complete() : ctx.miss('wrong-choice')) });
      row.append(buttons[c]);
    }
    ctx.stage.append(row);
    ctx.hint('Hold the pointer on the “i” icon until its tooltip shows a code, then click that code.');
    ctx.setTarget(icon);
    let timer = null;
    const show = () => {
      if (timer || !tip.hidden) return;
      timer = ctx.timeout(() => {
        tip.hidden = false;
        ctx.setTarget(buttons[code]);
      }, p.ms);
    };
    ctx.on(icon, 'pointerenter', show);
    ctx.on(icon, 'pointermove', show);
    ctx.on(icon, 'pointerleave', () => {
      clearTimeout(timer);
      timer = null;
      tip.hidden = true;
    });
    ctx.auto = async (sim) => {
      await sim.enter(icon);
      await sim.wait(p.ms + 50);
      await sim.click(buttons[code]);
    };
  }

  function menu(ctx) {
    const p = ctx.params;
    const rng = ctx.rng;
    const path = rng.pick(PATHS.filter((q) => q.length === p.depth));
    const pathEls = [];
    let step = 0;
    let closeTimer = null;
    const root = U.el('ul', { class: 'menubar' + (p.compact ? ' compact' : ''), 'data-ok': '', role: 'menubar' });
    const closeAll = () => root.querySelectorAll('.open').forEach((n) => n.classList.remove('open'));
    const open = (li) => {
      clearTimeout(closeTimer);
      for (const sib of li.parentNode.children) {
        if (sib === li) continue;
        sib.classList.remove('open');
        sib.querySelectorAll('.open').forEach((n) => n.classList.remove('open'));
      }
      if (li.classList.contains('parent')) li.classList.add('open');
      if (li === pathEls[step] && step < pathEls.length - 1) {
        step++;
        ctx.setTarget(pathEls[step]);
      }
    };
    const build = (items, parent, prefix) => {
      for (const [label, children] of items) {
        const here = prefix.concat(label);
        const li = U.el('li', { class: children ? 'parent' : 'leaf', role: 'menuitem' }, U.el('span', { class: 'mi', text: label }));
        if (here.every((s, i) => path[i] === s)) pathEls[here.length - 1] = li;
        li.addEventListener('pointerenter', () => open(li));
        li.addEventListener('click', (e) => {
          e.stopPropagation();
          if (children) return open(li);
          if (li === pathEls[pathEls.length - 1]) return ctx.complete();
          ctx.miss('wrong-item');
          closeAll();
          step = 0;
          ctx.setTarget(pathEls[0]);
        });
        if (children) {
          const sub = U.el('ul', { class: 'submenu', role: 'menu' });
          build(children, sub, here);
          li.append(sub);
        }
        parent.append(li);
      }
    };
    build(MENU, root, []);
    root.style.left = Math.max(10, Math.min(ctx.size.w - 620, 20 + rng() * ctx.size.w * 0.4)) + 'px';
    root.style.top = 20 + rng() * ctx.size.h * 0.3 + 'px';
    ctx.stage.append(root);
    // Like a real menu: it closes a short time after the pointer leaves it.
    ctx.on(root, 'pointerleave', () => {
      closeTimer = ctx.timeout(() => {
        closeAll();
        step = 0;
        ctx.setTarget(pathEls[0]);
      }, CLOSE_DELAY_MS);
    });
    ctx.on(root, 'pointerenter', () => clearTimeout(closeTimer));
    ctx.hint('Open the menu and click: ' + path.join(' → '));
    ctx.note({ path: path.join(' > ') });
    ctx.setTarget(pathEls[0]);
    ctx.auto = async (sim) => {
      for (const li of pathEls.slice(0, -1)) await sim.enter(li);
      await sim.click(pathEls[pathEls.length - 1]);
    };
  }

  MB.register({
    id: 'hover',
    name: 'Hover',
    description: 'Hold the pointer still on a target, read a tooltip, and walk through nested hover menus.',
    levels: [
      { name: 'Steady hover, large', trials: 6, params: { kind: 'dwell', w: 72, ms: 1000 },
        instructions: 'Move onto the disc and stay on it for 1 second, without clicking. Leaving early is an error.' },
      { name: 'Steady hover, small', trials: 6, params: { kind: 'dwell', w: 22, ms: 1500 },
        instructions: 'Move onto the small disc and stay on it for 1.5 seconds, without clicking.' },
      { name: 'Tooltip, then click', trials: 5, params: { kind: 'tooltip', w: 26, ms: 700 },
        instructions: 'Hover the “i” icon until its tooltip shows a code. Then click the button with that code.' },
      { name: 'Menu, two levels', trials: 5, params: { kind: 'menu', depth: 2 },
        instructions: 'Hover the menu bar to open a menu, then click the item named in the instruction. The menu closes when the pointer leaves it.' },
      { name: 'Nested menu, three levels', trials: 5, params: { kind: 'menu', depth: 3 },
        instructions: 'Hover through the menu and its submenu, then click the last item. The menu closes when the pointer leaves it.' },
      { name: 'Nested menu, compact items', trials: 5, params: { kind: 'menu', depth: 3, compact: true },
        instructions: 'Same task with 22 px high items: hover through the submenu and click the last item.' },
    ],
    setup(ctx) {
      const kind = ctx.params.kind;
      if (kind === 'dwell') dwell(ctx);
      else if (kind === 'tooltip') tooltip(ctx);
      else menu(ctx);
    },
  });
})();
