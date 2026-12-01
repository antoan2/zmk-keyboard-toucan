'use strict';
// Mixed tasks: short realistic workflows that chain several pointer skills.
(function () {
  const U = MB.util;
  const ICONS = ['B', 'I', 'U', '¶', '≡', '⊞', '∑', '↶', '↷', '⌫', '§', '%'];
  const WORD_TEXT = 'The weekly report lists every booking that changed status since Monday. Copy the client name into the filter to narrow the table, then compare the totals with the dashboard before the review.';
  const LANGUAGES = ['English', 'French', 'German', 'Dutch', 'Spanish', 'Italian', 'Danish'];
  const FOLDERS = ['Reports', 'Archive', 'Photos'];
  const FILES = ['q1.csv', 'q2.csv', 'q3.csv', 'notes.txt', 'draft.md', 'budget.ods'];

  // Click small toolbar icons in a given order.
  function toolbar(ctx) {
    const p = ctx.params;
    const rng = ctx.rng;
    const order = rng.shuffle(ICONS).slice(0, p.steps);
    const bar = U.el('div', { class: 'toolbar', 'data-ok': '', role: 'toolbar', style: { gap: p.gap } });
    const buttons = {};
    const chips = order.map((icon) => U.el('span', { class: 'seq-chip', text: icon }));
    let step = 0;
    for (const icon of ICONS) {
      buttons[icon] = U.el('button', {
        type: 'button', class: 'tool', text: icon, tabindex: '-1', 'aria-label': 'Tool ' + icon,
        style: { width: p.w, height: p.w, fontSize: Math.max(10, Math.round(p.w * 0.55)) },
        onclick: () => {
          if (icon !== order[step]) return ctx.miss('wrong-tool');
          chips[step].classList.add('done');
          step++;
          if (step === order.length) return ctx.complete();
          ctx.setTarget(buttons[order[step]]);
        },
      });
      bar.append(buttons[icon]);
    }
    const barWidth = ICONS.length * (p.w + p.gap) + 16;
    bar.style.left = 20 + rng() * Math.max(0, ctx.size.w - barWidth - 40) + 'px';
    bar.style.top = 110 + rng() * Math.max(0, ctx.size.h - 190) + 'px';
    const seq = U.el('div', { class: 'seq' }, U.el('span', { text: 'Click in this order:' }), chips);
    ctx.stage.append(seq, bar);
    ctx.setTarget(buttons[order[0]]);
    ctx.auto = async (sim) => {
      for (const icon of order) await sim.click(buttons[icon]);
    };
  }

  // Select a word in a paragraph and put it into a text field.
  function wordToField(ctx) {
    const words = WORD_TEXT.split(' ');
    const plain = words.filter((w) => /^[A-Za-z]{5,}$/.test(w) && words.indexOf(w) === words.lastIndexOf(w));
    const word = ctx.rng.pick(plain);
    const i = words.indexOf(word);
    const span = U.el('span', { class: 'sel-goal', text: word });
    const para = U.el('p', { class: 'sel-text', style: { fontSize: 16, maxWidth: 520 } },
      words.slice(0, i).join(' ') + ' ', span, ' ' + words.slice(i + 1).join(' '));
    const input = U.el('input', { class: 'sel-input', type: 'text', placeholder: 'Put the word here', spellcheck: 'false',
      autocomplete: 'off', 'aria-label': 'Destination field', style: { width: 240, fontSize: 16 } });
    const below = ctx.index % 2 === 0;
    const box = U.el('div', { class: 'sel-box word-task', 'data-ok': '' }, below ? [para, input] : [input, para]);
    ctx.stage.classList.add('selectable');
    ctx.stage.append(box);
    getSelection().removeAllRanges();
    ctx.hint('Select “' + word + '”, then drag it into the field. Copy and paste, or middle-click paste, also count.');
    ctx.setTarget(span);
    const done = () => input.value.trim() === word;
    ctx.on(input, 'input', () => {
      if (done()) ctx.complete();
    });
    // A drop or paste with the wrong text is an error. The field is emptied so the user can retry.
    const verify = () => ctx.timeout(() => {
      if (done()) return ctx.complete();
      ctx.miss('wrong-text');
      input.value = '';
    }, 30);
    ctx.on(input, 'drop', verify);
    ctx.on(input, 'paste', verify);
    ctx.on(document, 'pointerup', () => {
      if (getSelection().toString().trim() === word) ctx.setTarget(input);
    });
    ctx.cleanup(() => getSelection().removeAllRanges());
    ctx.auto = async (sim) => {
      await sim.moveTo(span);
      await sim.moveTo(input);
      input.value = word;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
  }

  // Fill a small form with native controls, then save.
  function form(ctx) {
    const rng = ctx.rng;
    const lang = rng.pick(LANGUAGES.slice(1));
    const volume = rng.int(1, 9);
    const check = U.el('input', { type: 'checkbox', id: 'mx-notify' });
    const select = U.el('select', { id: 'mx-lang' }, LANGUAGES.map((l) => U.el('option', { value: l, text: l })));
    const range = U.el('input', { type: 'range', id: 'mx-vol', min: '0', max: '10', step: '1', value: volume > 5 ? '1' : '9' });
    const out = U.el('output', { for: 'mx-vol', text: range.value });
    range.addEventListener('input', () => (out.textContent = range.value));
    const save = U.el('button', { type: 'button', class: 'btn primary', text: 'Save' });
    const status = U.el('div', { class: 'form-status', 'aria-live': 'polite' });
    const box = U.el('div', { class: 'form', 'data-ok': '' },
      U.el('div', { class: 'form-row' }, check, U.el('label', { for: 'mx-notify', text: 'Notifications' })),
      U.el('div', { class: 'form-row' }, U.el('label', { for: 'mx-lang', text: 'Language' }), select),
      U.el('div', { class: 'form-row' }, U.el('label', { for: 'mx-vol', text: 'Volume' }), range, out),
      U.el('div', { class: 'form-row' }, save, status));
    box.style.left = 30 + rng() * Math.max(0, ctx.size.w - 420) + 'px';
    box.style.top = 30 + rng() * Math.max(0, ctx.size.h - 300) + 'px';
    ctx.stage.append(box);
    ctx.hint('Tick “Notifications”, set Language to ' + lang + ', set Volume to ' + volume + ', then click Save.');
    ctx.setTarget(check);
    ctx.on(check, 'change', () => ctx.setTarget(select));
    ctx.on(select, 'change', () => ctx.setTarget(range));
    ctx.on(range, 'change', () => ctx.setTarget(save));
    ctx.on(save, 'click', () => {
      const wrong = [];
      if (!check.checked) wrong.push('Notifications');
      if (select.value !== lang) wrong.push('Language');
      if (Number(range.value) !== volume) wrong.push('Volume');
      if (!wrong.length) return ctx.complete();
      ctx.miss('wrong-form');
      status.textContent = 'Fix: ' + wrong.join(', ');
    });
    ctx.auto = async (sim) => {
      await sim.click(check);
      check.checked = true;
      select.value = lang;
      range.value = String(volume);
      await sim.click(save);
    };
  }

  // File manager: open a folder, drag a file onto another folder, delete a file from its context menu.
  function files(ctx) {
    const rng = ctx.rng;
    const [moved, deleted] = rng.shuffle(FILES);
    const folderEls = {};
    const fileEls = {};
    const side = U.el('div', { class: 'fm-side' });
    const main = U.el('div', { class: 'fm-main' }, U.el('p', { class: 'fm-empty', text: 'Double-click “Reports” to open it.' }));
    const steps = [
      'Double-click the folder “Reports”.',
      'Drag “' + moved + '” onto the folder “Archive”.',
      'Right-click “' + deleted + '” and choose Delete.',
    ];
    let step = 0;
    let menu = null;
    const show = () => ctx.hint('Step ' + (step + 1) + ' of 3: ' + steps[step]);
    const advance = (target) => {
      step++;
      show();
      ctx.setTarget(target);
    };
    for (const name of FOLDERS) {
      const node = U.el('div', { class: 'fm-item folder', text: name });
      node.addEventListener('click', (e) => {
        if (e.button !== 0 || e.detail < 2) return;
        if (step !== 0 || name !== 'Reports') return ctx.miss('wrong-folder');
        node.classList.add('opened');
        main.replaceChildren(...rng.shuffle(FILES).map((f) => fileEls[f]));
        advance(fileEls[moved]);
      });
      folderEls[name] = node;
      side.append(node);
    }
    for (const name of FILES) {
      const node = U.el('div', { class: 'fm-item file', text: name });
      let dragged = false;
      U.drag(ctx, node, {
        start: () => {
          dragged = false;
          if (step === 1 && name === moved) ctx.setTarget(folderEls.Archive);
        },
        move(dx, dy) {
          if (Math.hypot(dx, dy) < 5 && !dragged) return;
          dragged = true;
          node.classList.add('dragging');
          node.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        },
        end(dx, dy, e) {
          node.classList.remove('dragging');
          node.style.transform = '';
          if (!dragged) return;
          const p = { x: e.clientX, y: e.clientY };
          const onto = FOLDERS.find((f) => U.inRect(p, folderEls[f].getBoundingClientRect()));
          if (step === 1 && name === moved && onto === 'Archive') {
            node.remove();
            return advance(fileEls[deleted]);
          }
          ctx.miss(onto ? 'wrong-drop' : 'dropped-outside');
          if (step === 1) ctx.setTarget(fileEls[moved]);
        },
      });
      node.addEventListener('contextmenu', (e) => {
        if (menu) menu.close();
        menu = MB.widgets.contextMenu(ctx, e.clientX, e.clientY, ['Open', 'Rename', 'Delete'], (picked) => {
          if (step === 2 && name === deleted && picked === 'Delete') return ctx.complete();
          ctx.miss('wrong-menu-action');
        });
        if (step === 2 && name === deleted) ctx.setTarget(menu.el.querySelector('[data-item="Delete"]'));
      });
      fileEls[name] = node;
    }
    const win = U.el('div', { class: 'fm', 'data-ok': '' }, side, main);
    win.style.left = Math.max(10, (ctx.size.w - 620) / 2) + 'px';
    win.style.top = Math.max(10, (ctx.size.h - 340) / 2) + 'px';
    ctx.stage.append(win);
    show();
    ctx.setTarget(folderEls.Reports);
    ctx.auto = async (sim) => {
      await sim.click(folderEls.Reports, { detail: 2 });
      const c = U.center(folderEls.Archive.getBoundingClientRect());
      await sim.drag(fileEls[moved], c.x, c.y);
      await sim.click(fileEls[deleted], { button: 2 });
      await sim.click(ctx.stage.querySelector('.ctxmenu [data-item="Delete"]'));
    };
  }

  MB.register({
    id: 'mixed',
    name: 'Mixed tasks',
    description: 'Mini workflows: toolbar sequences, move a word into a field, fill a form, manage files.',
    levels: [
      { name: 'Toolbar sequence', trials: 5, params: { kind: 'toolbar', w: 28, gap: 6, steps: 3 },
        instructions: 'Click the three toolbar icons in the order shown above the toolbar.' },
      { name: 'Small toolbar, long sequence', trials: 5, params: { kind: 'toolbar', w: 18, gap: 2, steps: 5 },
        instructions: 'Click the five small toolbar icons in the order shown above the toolbar.' },
      { name: 'Move a word into a field', trials: 4, params: { kind: 'word' },
        instructions: 'Select the highlighted word and drag it into the text field. Copy and paste, or middle-click paste, also count.' },
      { name: 'Fill a form', trials: 4, params: { kind: 'form' },
        instructions: 'Set the checkbox, the list and the slider as requested, then click Save. A save with a wrong value is an error.' },
      { name: 'File manager workflow', trials: 3, params: { kind: 'files' },
        instructions: 'Three steps: double-click a folder, drag a file onto another folder, then delete a file from its right-click menu.' },
    ],
    setup(ctx) {
      const kind = ctx.params.kind;
      if (kind === 'toolbar') toolbar(ctx);
      else if (kind === 'word') wordToField(ctx);
      else if (kind === 'form') form(ctx);
      else files(ctx);
    },
  });
})();
