'use strict';
// Text selection: a word, a sentence, a range across lines, Shift+click, and inside an input field.
// Selection uses the browser's native behaviour, so any method counts unless the level says otherwise.
(function () {
  const U = MB.util;
  const TEXTS = [
    'Pointing devices trade speed for precision. A trackpad lets the hand rest close to the keys, while a mouse offers a larger surface and finer control. Keyboard driven pointers remove the reach entirely, but every movement becomes a small sequence of key presses. Measuring each option under the same tasks shows which one costs the least effort.',
    'Foot pedals can take over the buttons that strain the fingers. One pedal holds the left button during a drag, another sends a right click, and a third switches the keyboard into pointer mode. The hands then only steer, which reduces grip force and lets the wrist stay neutral through long sessions.',
    'A grid teleport splits the screen into nine cells and jumps the pointer to the chosen cell. Repeating the choice inside the cell narrows the position quickly, so three key presses reach almost any button. Fine corrections still need slow relative movement, and small targets near the screen edge remain the hardest case.',
  ];
  const FIELDS = [
    ['quarterly revenue forecast draft', 'revenue'],
    ['meeting moved to thursday afternoon', 'thursday'],
    ['left pedal toggles pointer mode', 'pedal'],
    ['export selected rows as spreadsheet', 'rows'],
    ['restart the dispatch worker tonight', 'dispatch'],
    ['archive old tickets before friday', 'tickets'],
  ];
  const PRECISE = [
    ['report_final_v3.xlsx', 'final'],
    ['INV-2026-4821-FR', '4821'],
    ['user.name@example.org', 'name'],
    ['/home/data/exports/2026/q3.csv', 'exports'],
    ['padam_dispatch_booking_id', 'booking'],
    ['v12.40.7-rc2+build.918', '40.7'],
  ];
  const norm = (s) => s.replace(/\s+/g, ' ').trim();

  function inText(ctx) {
    const p = ctx.params;
    const rng = ctx.rng;
    const text = TEXTS[ctx.index % TEXTS.length];
    const words = text.split(' ');
    let a;
    let b;
    if (p.unit === 'word') {
      const plain = words.map((w, i) => i).filter((i) => /^[A-Za-z]{5,}$/.test(words[i]) && words.indexOf(words[i]) === words.lastIndexOf(words[i]));
      a = b = rng.pick(plain);
    } else if (p.unit === 'sentence') {
      const ends = words.map((w, i) => i).filter((i) => words[i].endsWith('.'));
      const k = rng.int(0, ends.length - 1);
      a = k === 0 ? 0 : ends[k - 1] + 1;
      b = ends[k];
    } else {
      a = rng.int(3, 12);
      b = Math.min(words.length - 3, a + rng.int(18, 28));
    }
    const want = words.slice(a, b + 1).join(' ');
    const span = U.el('span', { class: 'sel-goal', text: want });
    const para = U.el(
      'p',
      { class: 'sel-text', 'data-ok': '', style: { fontSize: p.font, maxWidth: p.width || 620 } },
      a > 0 ? words.slice(0, a).join(' ') + ' ' : null,
      span,
      b < words.length - 1 ? ' ' + words.slice(b + 1).join(' ') : null
    );
    const box = U.el('div', { class: 'sel-box' }, para);
    ctx.stage.classList.add('selectable');
    ctx.stage.append(box);
    getSelection().removeAllRanges();
    ctx.setTarget(span);
    ctx.note({ chars: want.length });

    const check = (e) => {
      const sel = getSelection();
      if (!sel.rangeCount || sel.isCollapsed) return;
      const ok = norm(sel.toString()) === want && sel.getRangeAt(0).intersectsNode(span);
      if (ok && p.shift && !(e && e.shiftKey)) {
        ctx.miss('no-shift');
        ctx.hint('Use Shift+click: click before the first highlighted word, then Shift+click after the last.');
        sel.removeAllRanges();
      } else if (ok) ctx.complete();
      else if (e && e.type === 'pointerup') ctx.miss('wrong-selection');
    };
    ctx.on(document, 'pointerup', (e) => ctx.timeout(() => check(e), 10));
    ctx.on(document, 'keyup', (e) => ctx.timeout(() => check(e), 10));
    ctx.cleanup(() => getSelection().removeAllRanges());
    ctx.auto = async (sim) => {
      await sim.moveTo(span);
      const range = document.createRange();
      range.selectNodeContents(span);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      await sim.up(span, { shiftKey: !!p.shift });
      await sim.wait(30);
    };
  }

  function inField(ctx) {
    const p = ctx.params;
    const [value, want] = (p.precise ? PRECISE : FIELDS)[ctx.index % FIELDS.length];
    const input = U.el('input', {
      class: 'sel-input', type: 'text', value, readonly: true, spellcheck: 'false', 'aria-label': 'Text to select from',
      style: { fontSize: p.font, width: Math.round(value.length * p.font * 0.68) + 40 },
    });
    const at = U.pos(ctx, ctx.rng, 0, 140);
    const box = U.el('div', { class: 'sel-field', 'data-ok': '', style: { left: U.clamp(at.x - 150, 10, Math.max(10, ctx.size.w - 420)), top: at.y } },
      U.el('div', { class: 'sel-want' }, 'Select exactly: ', U.el('strong', { text: want })),
      input);
    ctx.stage.classList.add('selectable');
    ctx.stage.append(box);
    ctx.hint('Select exactly “' + want + '” inside the field.');
    ctx.setTarget(input);
    ctx.note({ chars: want.length });
    const check = (e) => {
      const got = input.value.slice(input.selectionStart, input.selectionEnd);
      if (!got) return;
      if (got.trim() === want) ctx.complete();
      else if (e.type === 'pointerup') ctx.miss('wrong-selection');
    };
    ctx.on(document, 'pointerup', (e) => ctx.timeout(() => check(e), 10));
    ctx.on(document, 'keyup', (e) => ctx.timeout(() => check(e), 10));
    ctx.auto = async (sim) => {
      const i = value.indexOf(want);
      await sim.moveTo(input);
      input.focus();
      input.setSelectionRange(i, i + want.length);
      await sim.up(input);
      await sim.wait(30);
    };
  }

  MB.register({
    id: 'select',
    name: 'Select text',
    description: 'Select a word, a sentence, or a range across lines; extend with Shift+click; select inside a field.',
    levels: [
      { name: 'A word, large text', trials: 6, params: { unit: 'word', font: 22, width: 760 },
        instructions: 'Select the highlighted word, and only that word. A double-click or a drag both work.' },
      { name: 'A word, small text', trials: 6, params: { unit: 'word', font: 13, width: 460 },
        instructions: 'Select the highlighted word, and only that word.' },
      { name: 'A sentence', trials: 5, params: { unit: 'sentence', font: 16, width: 560 },
        instructions: 'Select the highlighted sentence, from its first letter to its final period.' },
      { name: 'A range across lines', trials: 5, params: { unit: 'range', font: 15, width: 420 },
        instructions: 'Select the highlighted range exactly. It spans several lines.' },
      { name: 'Shift+click to extend', trials: 5, params: { unit: 'range', font: 15, width: 420, shift: true },
        instructions: 'Click just before the first highlighted word, then Shift+click just after the last. A plain drag is not accepted.' },
      { name: 'Inside an input field', trials: 6, params: { field: true, font: 18 },
        instructions: 'Select the requested word inside the text field.' },
      { name: 'Inside an input field, exact characters', trials: 6, params: { field: true, precise: true, font: 14 },
        instructions: 'Select exactly the requested characters inside the field. A double-click often selects too much.' },
    ],
    setup(ctx) {
      if (ctx.params.field) inField(ctx);
      else inText(ctx);
    },
  });
})();
