'use strict';
// Headless self-test, loaded by index.html?selftest. It drives every level with synthetic DOM events
// inside the page (no real pointer or keyboard input), then checks storage, export and import.
// The result is written to <pre id="selftest-result"> and to the document title.
(async function () {
  const U = MB.util;
  const app = MB.app;
  const store = MB.store;
  const $ = (sel) => document.querySelector(sel);
  const errors = [];
  const checks = [];
  const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail == null ? undefined : detail });
  window.addEventListener('error', (e) => errors.push(String(e.message)));
  window.addEventListener('unhandledrejection', (e) => errors.push('rejection: ' + ((e.reason && e.reason.stack) || e.reason)));

  let pos = { x: 4, y: 4 };
  const fire = (target, type, Ctor, init) =>
    target.dispatchEvent(new Ctor(type, Object.assign({
      bubbles: true, cancelable: true, composed: true, view: window, clientX: pos.x, clientY: pos.y,
      pointerId: 1, isPrimary: true, pointerType: 'mouse',
    }, init)));
  const under = () => document.elementFromPoint(pos.x, pos.y) || document.body;

  // Multi-screen mode: every visible element of the stage must lie inside the usable area of one screen.
  const L = MB.layout;
  const audit = { checked: 0, bad: [], minMargin: Infinity, level: '', seen: new WeakSet() };
  function auditStage() {
    if (!L || !app.runner) return;
    const stage = $('#stage');
    for (const node of stage.querySelectorAll('*')) {
      if (audit.seen.has(node)) continue;
      const b = node.getBoundingClientRect();
      let r = { x0: b.left, y0: b.top, x1: b.right, y1: b.bottom };
      if (r.x1 - r.x0 <= 0 || r.y1 - r.y0 <= 0) continue;
      // Keep the part that scrolling containers leave visible. The stages themselves do not count:
      // an element cut by a screen edge is a fault.
      for (let a = node.parentElement; a && a !== stage; a = a.parentElement) {
        if (a.classList.contains('sub') || getComputedStyle(a).overflow === 'visible') continue;
        const c = a.getBoundingClientRect();
        r = { x0: Math.max(r.x0, c.left), y0: Math.max(r.y0, c.top), x1: Math.min(r.x1, c.right), y1: Math.min(r.y1, c.bottom) };
      }
      if (r.x1 - r.x0 <= 0 || r.y1 - r.y0 <= 0) continue;
      audit.seen.add(node);
      audit.checked++;
      const margins = L.screens.map((s) => Math.min(r.x0 - s.usable.x, r.y0 - s.usable.y, s.usable.x + s.usable.w - r.x1, s.usable.y + s.usable.h - r.y1));
      const best = Math.max(...margins);
      audit.minMargin = Math.min(audit.minMargin, best);
      if (best < -0.5 && audit.bad.length < 40) {
        audit.bad.push(audit.level + ' ' + (node.className && node.className.baseVal == null ? node.className : node.tagName) + ' [' +
          [r.x0, r.y0, r.x1, r.y1].map(Math.round).join(',') + '] ' + Math.round(best));
      }
    }
  }
  const sim = {
    wait: U.sleep,
    async move(x, y, buttons) {
      const from = pos;
      for (let i = 1; i <= 4; i++) {
        pos = { x: from.x + ((x - from.x) * i) / 4, y: from.y + ((y - from.y) * i) / 4 };
        fire(under(), 'pointermove', PointerEvent, { buttons: buttons || 0 });
      }
    },
    async moveTo(node) {
      const c = U.center(node.getBoundingClientRect());
      await sim.move(c.x, c.y);
    },
    async enter(node) {
      await sim.moveTo(node);
      fire(node, 'pointerenter', PointerEvent, { bubbles: false });
      fire(node, 'pointermove', PointerEvent);
      auditStage();
    },
    async down(node, o) {
      await sim.moveTo(node);
      const button = (o && o.button) || 0;
      fire(node, 'pointerdown', PointerEvent, { button, buttons: 1 });
      fire(node, 'mousedown', MouseEvent, { button, buttons: 1 });
      auditStage();
    },
    async up(node, o) {
      fire(node, 'pointerup', PointerEvent, o);
      fire(node, 'mouseup', MouseEvent, o);
    },
    async click(node, o) {
      const button = (o && o.button) || 0;
      const detail = (o && o.detail) || 1;
      await sim.down(node, { button });
      await sim.up(node, { button });
      if (button === 0) for (let d = 1; d <= detail; d++) fire(node, 'click', MouseEvent, { button, detail: d });
      else {
        if (button === 2) fire(node, 'contextmenu', MouseEvent, { button });
        fire(node, 'auxclick', MouseEvent, { button });
      }
      auditStage();
    },
    // drag(node, x, y) or drag(node, [{x, y}, ...]) in client coordinates
    async drag(node, x, y) {
      const points = Array.isArray(x) ? x : [{ x, y }];
      await sim.down(node);
      for (const p of points) await sim.move(p.x, p.y, 1);
      await sim.up(under());
    },
  };

  // Runs a queue through the real app flow. `tamper(ctx, runner)` may act before the solver.
  async function drive(queue, tamper) {
    app.start(queue);
    const deadline = Date.now() + 10 * 60 * 1000;
    while (!$('#run').hidden) {
      if (Date.now() > deadline) throw new Error('drive: timeout');
      const start = $('[data-action="start-level"]');
      const next = $('[data-action="next-level"]') || $('[data-action="finish"]');
      const ctx = app.runner && app.runner.ctx;
      if (start || next) auditStage(); // instruction and summary panels
      if (start) start.click();
      else if (next) next.click();
      else if (ctx && ctx.ran) auditStage();
      else if (ctx && !ctx.ran) {
        ctx.ran = true;
        audit.level = app.runner.exercise.id + '/' + app.runner.level.id + '#' + (ctx.index + 1);
        auditStage();
        if (tamper && (await tamper(ctx, app.runner))) continue;
        if (!ctx.auto) errors.push('no solver: ' + app.runner.exercise.id + '/' + app.runner.level.id);
        else await ctx.auto(sim);
      }
      await sim.wait(5);
    }
  }

  // Screenshot helper: ?shot=<exercise>.<level>[&theme=dark][&view=compare] shows one trial and stops.
  const query = new URLSearchParams(location.search);
  if (query.has('shot')) {
    store.useKey('mouse-bench.selftest');
    if (query.get('theme')) document.documentElement.setAttribute('data-theme', query.get('theme'));
    const [exId, levelId] = query.get('shot').split('.');
    app.mode = 'trackpad';
    if (MB.byId[exId]) {
      app.start([{ ex: MB.byId[exId], level: MB.byId[exId].levels[Number(levelId) - 1] }]);
      if (!query.has('intro')) $('[data-action="start-level"]').click();
    } else $('.tab[data-view="' + (query.get('view') || 'exercises') + '"]').click();
    return;
  }

  const result = { pass: false, checks, errors };
  try {
    store.useKey('mouse-bench.selftest');
    store.clear();
    app.gapMs = 0;
    const all = MB.exercises.flatMap((ex) => ex.levels.map((level) => ({ ex, level })));
    const trialCount = all.reduce((s, q) => s + q.level.trials, 0);

    // 1. Every level of every exercise, in mode A.
    app.mode = 'selftest A';
    await drive(all);
    const runsA = store.runs();
    check('one run saved per level', runsA.length === all.length, runsA.length + ' / ' + all.length);
    const bad = [];
    let trials = 0;
    for (const run of runsA) {
      for (const t of run.trials) {
        trials++;
        if (t.status !== 'completed' || t.misclicks !== 0) bad.push(run.exercise + '/' + run.level + '#' + (t.index + 1) + ':' + t.status + ':' + t.misses.join('+'));
      }
    }
    check('every trial completed without error', trials === trialCount && bad.length === 0, bad.length ? bad : trials + ' trials');
    const noPath = runsA.flatMap((r) => r.trials.filter((t) => !(t.timeMs >= 0 && (t.pathPx > 0 || r.exercise === 'scroll') && t.reactionMs != null)).map((t) => r.exercise + '/' + r.level + '#' + (t.index + 1)));
    check('time, reaction and path recorded', noPath.length === 0, noPath);
    const low = runsA.flatMap((r) => r.trials.filter((t) => t.pathRatio != null && t.pathRatio < 0.99).map((t) => r.exercise + '/' + r.level + '#' + (t.index + 1) + '=' + t.pathRatio));
    const ratios = runsA.flatMap((r) => r.trials.map((t) => t.pathRatio)).filter((v) => v != null);
    check('path ratio recorded and >= 1', ratios.length > trialCount / 2 && ratios.every((v) => v >= 0.99), low.length ? low : ratios.length + ' ratios, min ' + Math.min(...ratios));
    result.levels = runsA.map((r) => r.exercise + '/' + r.level + ' ' + r.trials.filter((t) => t.status === 'completed').length + '/' + r.trials.length);

    // 1b. Multi-screen mode.
    if (L) {
      const hud = $('#run .hud');
      $('#run').hidden = false;
      const h = hud.getBoundingClientRect();
      $('#run').hidden = true;
      const hs = L.screens[L.home].rect;
      check('layout: window matches the screens', L.map.kind === 'exact', L.map.kind + ' ' + window.innerWidth + 'x' + window.innerHeight);
      check('layout: instruction bar inside the home screen', h.width > 0 && h.left >= hs.x && h.top >= hs.y && h.right <= hs.x + hs.w && h.bottom <= hs.y + L.hudHeight + 0.5,
        [h.left, h.top, h.right, h.bottom].map(Math.round));
      const m = $('#span-home').getBoundingClientRect();
      check('layout: menu inside the home screen', m.left === hs.x && m.top === hs.y && m.width === hs.w && m.height === hs.h);
      const area = (r) => r.w * r.h;
      const total = L.screens.reduce((s, sc) => s + area(sc.rect), 0) + L.dead.reduce((s, r) => s + area(r), 0);
      check('layout: screens and dead zones cover the window', total === window.innerWidth * window.innerHeight,
        L.screens.length + ' screens, ' + L.dead.length + ' dead zones: ' + L.dead.map((r) => [r.x, r.y, r.w, r.h].join(',')).join(' | '));
      const usableHit = L.dead.some((d) => L.screens.some((s) => d.x < s.rect.x + s.rect.w && s.rect.x < d.x + d.w && d.y < s.rect.y + s.rect.h && s.rect.y < d.y + d.h));
      check('layout: dead zones do not overlap a screen', !usableHit);
      check('layout: no element crosses a screen edge or a dead zone', audit.checked > trialCount && audit.bad.length === 0,
        audit.bad.length ? audit.bad : audit.checked + ' elements, smallest margin ' + Math.round(audit.minMargin) + ' px');
      check('layout: recorded with every run', runsA.every((r) => r.layout && r.layout.spec === L.spec && r.layout.map === L.map.kind), runsA[0] && runsA[0].layout);
      const single = runsA.filter((r) => r.exercise !== 'span');
      const oneScreen = single.filter((r) => new Set(r.trials.map((t) => t.extra.screen)).size < Math.min(L.pin >= 0 ? 1 : L.screens.length, r.trials.length))
        .map((r) => r.exercise + '/' + r.level);
      check('layout: single-screen exercises ' + (L.pin >= 0 ? 'stay on the pinned screen' : 'visit every screen'),
        oneScreen.length === 0 && single.every((r) => r.trials.every((t) => L.screens.some((s) => s.name === t.extra.screen)) &&
          (L.pin < 0 || r.trials.every((t) => t.extra.screen === L.screens[L.pin].name))), oneScreen);
      const cross = runsA.filter((r) => r.exercise === 'span');
      const hops = cross.filter((r) => r.trials[0].extra.w).map((r) => r.trials.filter((t, i) => i > 0 && t.extra.screen !== r.trials[i - 1].extra.screen).length + '/' + (r.trials.length - 1));
      const pairs = cross.filter((r) => r.trials[0].extra.from).map((r) => r.trials.filter((t) => t.extra.from !== t.extra.to).length + '/' + r.trials.length);
      const allCross = (xs) => xs.length > 0 && xs.every((x) => x.split('/')[0] === x.split('/')[1]);
      if (L.screens.length > 1) {
        check('layout: successive cross-screen targets change screen', allCross(hops), hops);
        check('layout: drags and selections end on another screen', allCross(pairs), pairs);
        const far = Math.max(...cross.flatMap((r) => r.trials.map((t) => t.extra.d || 0)));
        check('layout: far jumps span most of the window', far > 0.8 * Math.max(window.innerWidth, window.innerHeight), far);
      }
    }

    // 2. Mode B on two levels: a misclick and an overshoot on the first trial, then a skipped trial.
    app.mode = 'selftest B';
    const click = MB.byId.click;
    await drive([{ ex: click, level: click.levels[0] }, { ex: click, level: click.levels[1] }], async (ctx, runner) => {
      if (runner.level.id === 1 && ctx.index === 0) {
        const target = ctx.stage.querySelector('.tgt:not(.ghost)');
        const c = U.center(target.getBoundingClientRect());
        await sim.move(c.x, c.y + 200); // start below the target
        ctx.setTarget(target);
        await sim.move(c.x, c.y - 150); // go past it
        fire(ctx.stage, 'pointerdown', PointerEvent, { button: 0 }); // press on empty stage
      }
      if (runner.level.id === 2 && ctx.index === 0) {
        runner.skip();
        return true;
      }
      return false;
    });
    const runsB = store.runs().filter((r) => r.mode === 'selftest B');
    const first = runsB[0] && runsB[0].trials[0];
    check('misclick counted', first && first.misclicks === 1 && first.misses[0] === 'off-target', first && first.misses);
    // The pointer starts farther away in multi-screen mode: the same detour gives a smaller ratio.
    check('overshoot, re-entry and path ratio measured', first && first.overshootPx > 50 && first.reentries === 1 && first.pathRatio > (L ? 1.02 : 1.5), first && [first.overshootPx, first.reentries, first.pathRatio]);
    check('skipped trial recorded', runsB[1] && runsB[1].trials[0].status === 'skipped' && store.summarize(runsB[1].trials).completed === runsB[1].trials.length - 1);

    // 3. Quit does not save.
    const before = store.runs().length;
    await drive([{ ex: click, level: click.levels[2] }], async (ctx) => {
      if (ctx.index === 2) {
        $('#hud-quit').click();
        return true;
      }
      return false;
    });
    check('unfinished level not saved', store.runs().length === before);

    // 4. Views render.
    for (const view of ['exercises', 'results', 'compare', 'help']) {
      $('.tab[data-view="' + view + '"]').click();
      check('view renders: ' + view, $('#view').children.length > 0 && !$('#view').hidden);
    }
    $('.tab[data-view="compare"]').click();
    check('compare table has both modes', $('table.compare') && $('table.compare thead').textContent.includes('selftest A') && $('table.compare thead').textContent.includes('selftest B'));
    check('compare highlights a best value', document.querySelectorAll('table.compare td.best').length > 0);
    const metric = $('#compare-metric');
    metric.value = 'pathRatio';
    metric.dispatchEvent(new Event('change', { bubbles: true }));
    check('compare metric switch', $('#view h2').textContent.includes('Path ratio'));

    // 5. Export buttons produce files.
    const files = [];
    const realCreate = URL.createObjectURL;
    const realClick = HTMLAnchorElement.prototype.click;
    let lastBlob = null;
    URL.createObjectURL = (blob) => {
      lastBlob = blob;
      return realCreate.call(URL, blob);
    };
    HTMLAnchorElement.prototype.click = function () {
      files.push({ name: this.download, blob: lastBlob });
    };
    $('.tab[data-view="results"]').click();
    $('#export-json').click();
    $('#export-csv').click();
    URL.createObjectURL = realCreate;
    HTMLAnchorElement.prototype.click = realClick;
    const jsonText = files[0] ? await files[0].blob.text() : '';
    const csvText = files[1] ? await files[1].blob.text() : '';
    check('export JSON file', files[0] && /\.json$/.test(files[0].name) && JSON.parse(jsonText).runs.length === store.runs().length, files[0] && files[0].name);
    const total = store.runs().reduce((s, r) => s + r.trials.length, 0);
    check('export CSV file, one row per trial', files[1] && /\.csv$/.test(files[1].name) && csvText.trim().split('\n').length === total + 1, files[1] && files[1].name);

    // 6. Import round trips.
    const snapshot = (runs) => JSON.stringify(runs.map((r) => [r.id, r.mode, r.exercise, r.level, store.summarize(r.trials)]));
    const original = snapshot(store.runs());
    const n = store.runs().length;
    check('import skips duplicates', store.fromJSON(jsonText).added === 0);
    store.clear();
    const j = store.fromJSON(jsonText);
    check('JSON round trip', j.added === n && snapshot(store.runs()) === original);
    store.clear();
    const c = store.fromCSV(csvText);
    check('CSV round trip', c.added === n && snapshot(store.runs()) === original);
    const extraOk = store.runs().some((r) => r.trials.some((t) => t.extra && t.extra.fittsId > 0));
    check('CSV keeps exercise-specific values', extraOk);
    app.importText('x.json', '{broken');
    check('bad import reports an error', /Import failed/.test($('#import-status').textContent));
    store.clear();
    if (L) check('CSV keeps the layout', store.runs().every((r) => r.layout && r.layout.spec === L.spec) && csvText.split('\n')[0].endsWith(',layout'));
    else check('CSV has no layout column', !csvText.split('\n')[0].includes('layout'));
    store.clear();
    check('selftest storage left empty', store.runs().length === 0);
  } catch (err) {
    errors.push('selftest crashed: ' + (err.stack || err));
  }
  result.pass = errors.length === 0 && checks.length > 0 && checks.every((c) => c.ok);
  document.title = result.pass ? 'SELFTEST PASS' : 'SELFTEST FAIL';
  document.body.append(U.el('pre', { id: 'selftest-result', text: JSON.stringify(result, null, 1) }));
})();
