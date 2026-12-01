'use strict';
// Cross-screen tasks, registered only in multi-screen mode with two screens or more (js/layout.js). Successive targets, the two
// ends of a drag, or the two ends of a selection sit on different screens.
// Every element is placed inside one screen of ctx.screens, never across a screen edge.
(function () {
  if (!MB.layout || MB.layout.screens.length < 2) return; // needs two screens
  const U = MB.util;
  const L = MB.layout;
  // [side, nx, ny]: side 0 is the first screen of the farthest pair, side 1 the second.
  // Starts with: bottom-right corner of the last screen, then bottom-left corner of the first screen.
  const FAR_CORNERS = [
    [1, 1, 1], [0, 0, 1], [1, 1, 0], [0, 0, 0], [1, 1, 1],
    [0, 0, 0], [1, 0, 1], [0, 1, 0], [1, 1, 0], [0, 0, 1],
  ];
  // Positions on the screen edges: middles and quarter points, on all four sides.
  const EDGE_POINTS = [
    [0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5], [0.25, 1], [1, 0.75],
    [0.75, 0], [0, 0.25], [1, 0.25], [0.25, 0], [0, 0.75], [0.75, 1],
  ];
  const TEXT_A = [
    'A grid teleport jumps the pointer to any cell of any screen. The selection starts here and continues on',
    'Three screens make a long way for a relative pointer. Press the button on this side and carry it over to',
    'Keyboard pointers pay for distance with key presses. This range begins on one screen and it ends on',
  ];
  const TEXT_B = [
    'the other screen, in the middle of this sentence. The words after the highlight are not part of the goal.',
    'the far side of the desk, then release it here. Everything after the highlighted part stays unselected.',
    'another display, right after these words. A good method reaches both ends without a long detour.',
  ];
  const strip = (s) => s.replace(/\s+/g, '');

  // The two screens whose centres are the farthest apart, the leftmost (then topmost) first.
  function farPair(screens) {
    let best = [0, 0];
    let far = -1;
    screens.forEach((a, i) => screens.forEach((b, j) => {
      const d = Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2);
      if (j > i && d > far) {
        far = d;
        best = a.x < b.x || (a.x === b.x && a.y <= b.y) ? [i, j] : [j, i];
      }
    }));
    return best;
  }
  // Top-left corner of a w×h element inside screen s. nx, ny in 0..1; margin keeps it off the screen edges.
  const place = (s, nx, ny, w, h, margin) => ({
    x: s.x + margin + nx * Math.max(0, s.w - w - 2 * margin),
    y: s.y + margin + ny * Math.max(0, s.h - h - 2 * margin),
  });
  const screenOf = (ctx, i) => ctx.screens[L.walk[i % L.walk.length]];

  function click(ctx) {
    const p = ctx.params;
    const w = p.w;
    let s;
    let at;
    if (p.layout === 'corners') {
      const [side, nx, ny] = FAR_CORNERS[ctx.index % FAR_CORNERS.length];
      s = ctx.screens[farPair(ctx.screens)[side]];
      at = place(s, nx, ny, w, w, 0);
    } else if (p.layout === 'edges') {
      const [nx, ny] = EDGE_POINTS[ctx.index % EDGE_POINTS.length];
      s = screenOf(ctx, ctx.index);
      at = place(s, nx, ny, w, w, 0);
    } else {
      s = screenOf(ctx, ctx.index);
      at = place(s, ctx.rng(), ctx.rng(), w, w, 24);
    }
    const target = U.target(ctx, { x: at.x + w / 2, y: at.y + w / 2, size: w, cls: p.layout === 'hop' ? '' : 'square' });
    ctx.setTarget(target);
    const from = ctx.pointer();
    const d = from ? U.dist(from, U.center(target.getBoundingClientRect())) : null;
    ctx.note({ screen: s.name, w, d: d == null ? null : Math.round(d), fittsId: d == null ? null : +Math.log2(d / w + 1).toFixed(2) });
    ctx.on(target, 'click', (e) => {
      if (e.button === 0) ctx.complete();
    });
    ctx.auto = (sim) => sim.click(target);
  }

  function drag(ctx) {
    const p = ctx.params;
    const rng = ctx.rng;
    const cw = 96;
    const ch = 56;
    const sw = cw + 2 * p.margin;
    const sh = ch + 2 * p.margin;
    let from;
    let to;
    let a;
    let b;
    if (p.far) {
      // Opposite corners of the two farthest screens, in both directions.
      const pair = farPair(ctx.screens);
      const flip = ctx.index % 2 === 1;
      const low = (ctx.index >> 1) % 2 === 0; // bottom corner of the source first
      from = ctx.screens[pair[flip ? 0 : 1]];
      to = ctx.screens[pair[flip ? 1 : 0]];
      a = place(from, flip ? 0 : 1, low ? 1 : 0, cw, ch, 30);
      b = place(to, flip ? 1 : 0, low ? 0 : 1, sw, sh, 30);
    } else {
      from = screenOf(ctx, ctx.index);
      to = screenOf(ctx, ctx.index + 1);
      a = place(from, rng(), rng(), cw, ch, 30);
      b = place(to, rng(), rng(), sw, sh, 30);
    }
    const slot = U.el('div', { class: 'slot goal', text: 'Drop here', style: { left: b.x, top: b.y, width: sw, height: sh } });
    const node = U.el('div', { class: 'card', 'data-ok': '', text: 'Drag me', style: { left: a.x, top: a.y, width: cw, height: ch } });
    ctx.stage.append(slot, node);
    ctx.setTarget(node);
    ctx.note({ from: from.name, to: to.name, d: Math.round(Math.hypot(b.x + sw / 2 - a.x - cw / 2, b.y + sh / 2 - a.y - ch / 2)) });
    let origin = a;
    const inside = () => {
      const c = node.getBoundingClientRect();
      const r = slot.getBoundingClientRect();
      if (!p.strict) return U.inRect(U.center(c), r);
      return c.left >= r.left && c.top >= r.top && c.right <= r.right && c.bottom <= r.bottom;
    };
    U.drag(ctx, node, {
      start() {
        origin = { x: node.offsetLeft, y: node.offsetTop };
        node.classList.add('dragging');
        ctx.setTarget(slot);
      },
      move(dx, dy) {
        node.style.left = origin.x + dx + 'px';
        node.style.top = origin.y + dy + 'px';
      },
      end() {
        node.classList.remove('dragging');
        if (inside()) return ctx.complete();
        ctx.miss('dropped-outside');
        ctx.setTarget(node);
      },
    });
    ctx.auto = async (sim) => {
      const c = U.center(slot.getBoundingClientRect());
      await sim.drag(node, c.x, c.y);
    };
  }

  function select(ctx) {
    const rng = ctx.rng;
    const width = 420;
    const wordsA = TEXT_A[ctx.index % TEXT_A.length].split(' ');
    const wordsB = TEXT_B[ctx.index % TEXT_B.length].split(' ');
    const ka = rng.int(3, 6); // words selected at the end of the first block
    const kb = rng.int(3, 6); // words selected at the start of the second block
    const tail = wordsA.slice(-ka).join(' ');
    const head = wordsB.slice(0, kb).join(' ');
    const goalA = U.el('span', { class: 'sel-goal', text: tail });
    const goalB = U.el('span', { class: 'sel-goal', text: head });
    const style = { position: 'absolute', width, fontSize: 16 };
    const blockA = U.el('p', { class: 'sel-text', 'data-ok': '', style }, wordsA.slice(0, -ka).join(' ') + ' ', goalA);
    const blockB = U.el('p', { class: 'sel-text', 'data-ok': '', style }, goalB, ' ' + wordsB.slice(kb).join(' '));
    const from = screenOf(ctx, ctx.index);
    const to = screenOf(ctx, ctx.index + 1);
    ctx.stage.classList.add('selectable');
    ctx.stage.append(blockA, blockB); // document order: the selection runs from block A to block B
    for (const [block, s] of [[blockA, from], [blockB, to]]) {
      const at = place(s, rng(), rng(), width, block.offsetHeight, 40);
      block.style.left = at.x + 'px';
      block.style.top = at.y + 'px';
    }
    getSelection().removeAllRanges();
    ctx.setTarget(goalA);
    ctx.note({ from: from.name, to: to.name, chars: (tail + ' ' + head).length });
    let firstUp = true;
    const check = (e) => {
      const sel = getSelection();
      if (!sel.rangeCount || sel.isCollapsed) return;
      const range = sel.getRangeAt(0);
      if (strip(sel.toString()) === strip(tail + head) && range.intersectsNode(goalA) && range.intersectsNode(goalB)) ctx.complete();
      else if (e.type === 'pointerup') ctx.miss('wrong-selection');
    };
    ctx.on(document, 'pointerdown', () => {
      if (firstUp) ctx.setTarget(goalB);
      firstUp = false;
    }, true);
    ctx.on(document, 'pointerup', (e) => ctx.timeout(() => check(e), 10));
    ctx.on(document, 'keyup', (e) => ctx.timeout(() => check(e), 10));
    ctx.cleanup(() => getSelection().removeAllRanges());
    ctx.auto = async (sim) => {
      await sim.moveTo(goalA);
      await sim.down(blockA);
      await sim.moveTo(goalB);
      const range = document.createRange();
      range.setStart(goalA.firstChild, 0);
      range.setEnd(goalB.firstChild, head.length);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      await sim.up(goalB, { shiftKey: true });
      await sim.wait(30);
    };
  }

  MB.register({
    id: 'span',
    name: 'Cross-screen',
    span: true,
    description: 'Jump from one screen to another: successive targets, drags and selections that start and end on different screens.',
    levels: [
      { name: 'Screen hop, large', trials: 12, params: { kind: 'click', layout: 'hop', w: 64 },
        instructions: 'Click the disc. The next disc appears on another screen.' },
      { name: 'Screen hop, small', trials: 12, params: { kind: 'click', layout: 'hop', w: 20 },
        instructions: 'Click the small disc. The next disc appears on another screen.' },
      { name: 'Far corners', trials: 10, params: { kind: 'click', layout: 'corners', w: 28 },
        instructions: 'Click the square. Squares sit in opposite corners of the two farthest screens.' },
      { name: 'Screen edges', trials: 12, params: { kind: 'click', layout: 'edges', w: 24 },
        instructions: 'Click the square. Squares touch a screen edge, also where two screens meet. The next square is on another screen.' },
      { name: 'Drag to another screen', trials: 6, params: { kind: 'drag', margin: 34, strict: false },
        instructions: 'Drag the card to the slot on the other screen and release it over the slot.' },
      { name: 'Drag across the far corners, tight slot', trials: 6, params: { kind: 'drag', margin: 7, strict: true, far: true },
        instructions: 'Drag the card fully inside the slot. The card and the slot sit near opposite corners of the two farthest screens.' },
      { name: 'Select across two screens', trials: 6, params: { kind: 'select' },
        instructions: 'Select the highlighted text: it starts in one block and ends in a block on another screen. Click before the first highlighted word, then Shift+click after the last one, or drag.' },
    ],
    setup(ctx) {
      if (ctx.params.kind === 'click') click(ctx);
      else if (ctx.params.kind === 'drag') drag(ctx);
      else select(ctx);
    },
  });
})();
