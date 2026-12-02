'use strict';
// User interface: exercise menu, run screen, results, comparison between modes, help.
(function () {
  const U = MB.util;
  const el = U.el;
  const store = MB.store;
  const $ = (sel) => document.querySelector(sel);
  const MODE_KEY = 'mouse-bench.mode';
  const THEME_KEY = 'mouse-bench.theme';

  const METRICS = [
    { id: 'medianTimeMs', label: 'Median time (ms)', better: 'low', fmt: (v) => U.fmtNum(v, 0) },
    { id: 'misclicksPerTrial', label: 'Misclicks per trial', better: 'low', fmt: (v) => U.fmtNum(v, 2) },
    { id: 'completionRate', label: 'Completion (%)', better: 'high', fmt: (v) => (v == null ? '–' : Math.round(v * 100) + ' %') },
    { id: 'pathRatio', label: 'Path ratio (travel ÷ straight line)', better: 'low', fmt: (v) => U.fmtNum(v, 2) },
    { id: 'overshootPx', label: 'Overshoot (px)', better: 'low', fmt: (v) => U.fmtNum(v, 0) },
    { id: 'reactionMs', label: 'Reaction time (ms)', better: 'low', fmt: (v) => U.fmtNum(v, 0) },
  ];

  const pref = {
    get(key) {
      try {
        return localStorage.getItem(key);
      } catch (err) {
        return null;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, value);
      } catch (err) {
        /* storage not available */
      }
    },
  };

  const app = (MB.app = {
    view: 'exercises',
    mode: pref.get(MODE_KEY) || '',
    queue: [],
    qi: 0,
    runner: null,
    after: null, // what to do when the current runner stops: 'restart' or 'quit'
    gapMs: 450,
    compare: { metric: 'medianTimeMs', latestOnly: false, modes: null },
    resultsFilter: '',
  });

  // ---------- Theme and fullscreen ----------

  function applyTheme() {
    const theme = pref.get(THEME_KEY) || 'auto';
    if (theme === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', theme);
    $('#theme-toggle').textContent = 'Theme: ' + theme;
  }
  $('#theme-toggle').addEventListener('click', () => {
    const order = ['auto', 'light', 'dark'];
    pref.set(THEME_KEY, order[(order.indexOf(pref.get(THEME_KEY) || 'auto') + 1) % 3]);
    applyTheme();
  });
  $('#fullscreen-toggle').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  });

  // ---------- Views ----------

  function setView(name) {
    app.view = name;
    document.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-current', t.dataset.view === name ? 'page' : 'false'));
    const view = $('#view');
    view.replaceChildren(VIEWS[name]());
    if (!store.persistent) {
      view.prepend(el('p', { class: 'notice warn', text: 'Browser storage is not available. Results stay in memory until this tab closes: export them before you leave.' }));
    }
    const notes = MB.layout ? MB.layout.warnings : MB.layoutError ? [MB.layoutError] : [];
    for (const text of notes) view.prepend(el('p', { class: 'notice warn', text }));
    if (MB.layout && name === 'exercises') {
      const L = MB.layout;
      view.prepend(el('p', { class: 'notice', text: 'Multi-screen mode: ' + L.screens.map((s) => s.name).join(', ') + '. ' +
        (L.pin >= 0 ? 'Single-screen exercises run on ' + L.screens[L.pin].name + '.' : 'Single-screen exercises move to another screen on every trial.') }));
    }
  }
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => setView(t.dataset.view)));

  function table(head, rows, cls) {
    return el('div', { class: 'table-wrap' },
      el('table', { class: cls || '' },
        el('thead', null, el('tr', null, head.map((h) => el('th', { scope: 'col' }, h)))),
        el('tbody', null, rows)));
  }

  const VIEWS = {
    exercises() {
      const groups = store.groups(false);
      // Median time of the current mode on each level button. Updated in place while the user types.
      const fillStats = (root) => root.querySelectorAll('.level-stat').forEach((node) => {
        const g = app.mode && groups.get(app.mode + '|' + node.dataset.key);
        node.textContent = g ? U.fmtMs(store.summarize(g.trials).medianTimeMs) : '';
        node.title = g ? g.runs + ' run(s) in this mode' : '';
      });
      const modeInput = el('input', {
        type: 'text', id: 'mode', list: 'mode-list', value: app.mode, autocomplete: 'off', maxlength: '80',
        placeholder: 'for example: trackpad, mouse-mode 3x3 grid',
        oninput: (e) => {
          app.mode = e.target.value.trim();
          pref.set(MODE_KEY, app.mode);
          e.target.classList.remove('invalid');
          e.target.removeAttribute('aria-invalid');
          fillStats(document);
        },
      });
      const all = MB.exercises.flatMap((ex) => ex.levels.map((level) => ({ ex, level })));
      const session = el('section', { class: 'panel session' },
        el('div', { class: 'field' },
          el('label', { for: 'mode', text: 'Mode name' }),
          modeInput,
          el('datalist', { id: 'mode-list' }, store.modes().map((m) => el('option', { value: m }))),
          el('p', { class: 'muted', text: 'Name the pointer method you test now. Results are grouped and compared by this name.' })),
        el('div', { class: 'session-actions' },
          el('button', { type: 'button', class: 'btn primary', text: 'Run full suite (' + all.length + ' levels)', onclick: () => app.start(all) }),
          el('p', { class: 'muted', text: 'Or pick one exercise or one level below.' })));

      const cards = MB.exercises.map((ex) =>
        el('section', { class: 'panel exercise' },
          el('h2', { text: ex.name }),
          el('p', { class: 'muted', text: ex.description }),
          el('ol', { class: 'levels' }, ex.levels.map((level) =>
            el('li', null,
              el('button', { type: 'button', class: 'level-btn', onclick: () => app.start([{ ex, level }]) },
                el('span', { class: 'level-num', text: String(level.id) }),
                el('span', { class: 'level-name', text: level.name }),
                el('span', { class: 'level-stat', 'data-key': ex.id + '|' + level.id }))))),
          el('button', { type: 'button', class: 'btn', text: 'Run all ' + ex.levels.length + ' levels',
            onclick: () => app.start(ex.levels.map((level) => ({ ex, level }))) })));
      const root = el('div', null, session, el('div', { class: 'grid' }, cards));
      fillStats(root);
      return root;
    },

    results() {
      const runs = store.runs().slice().reverse();
      const modes = store.modes();
      const shown = app.resultsFilter ? runs.filter((r) => r.mode === app.resultsFilter) : runs;
      const file = el('input', { type: 'file', accept: '.json,.csv,application/json,text/csv', hidden: true,
        onchange: async (e) => {
          const f = e.target.files[0];
          if (!f) return;
          app.importText(f.name, await f.text());
        } });
      const stamp = new Date().toISOString().slice(0, 10);
      const bar = el('div', { class: 'toolbar-row' },
        el('button', { type: 'button', class: 'btn', id: 'export-json', text: 'Export JSON', disabled: !runs.length,
          onclick: () => store.download('mouse-bench-' + stamp + '.json', store.toJSON(), 'application/json') }),
        el('button', { type: 'button', class: 'btn', id: 'export-csv', text: 'Export CSV', disabled: !runs.length,
          onclick: () => store.download('mouse-bench-' + stamp + '.csv', store.toCSV(), 'text/csv') }),
        el('button', { type: 'button', class: 'btn', text: 'Import JSON or CSV', onclick: () => file.click() }),
        file,
        el('label', { class: 'inline' }, 'Mode ',
          el('select', { onchange: (e) => { app.resultsFilter = e.target.value; setView('results'); } },
            el('option', { value: '', text: 'All modes' }),
            modes.map((m) => el('option', { value: m, text: m, selected: m === app.resultsFilter })))),
        el('button', { type: 'button', class: 'btn danger', text: 'Delete all results', disabled: !runs.length,
          onclick: () => {
            if (window.confirm('Delete all ' + runs.length + ' runs? Export first if you want to keep them.')) {
              store.clear();
              setView('results');
            }
          } }));
      const msg = el('p', { id: 'import-status', class: 'notice', 'aria-live': 'polite', hidden: !app.importMessage, text: app.importMessage || '' });
      app.importMessage = '';
      if (!runs.length) {
        return el('div', null, bar, msg, el('p', { class: 'empty', text: 'No results yet. Run an exercise first.' }));
      }
      const rows = shown.map((run) => {
        const s = store.summarize(run.trials);
        return el('tr', null,
          el('td', { text: String(run.startedAt).replace('T', ' ').slice(0, 16) }),
          el('td', { text: run.mode }),
          el('td', { text: run.exerciseName + ' · ' + run.level + ' ' + run.levelName }),
          el('td', { class: 'num', text: s.completed + '/' + s.n }),
          el('td', { class: 'num', text: U.fmtMs(s.medianTimeMs) }),
          el('td', { class: 'num', text: String(s.misclicks) }),
          el('td', { class: 'num', text: U.fmtNum(s.pathRatio, 2) }),
          el('td', { class: 'num', text: U.fmtNum(s.overshootPx, 0) }),
          el('td', { class: 'num', title: run.layout ? run.layout.spec + (run.layout.pin ? ' · pinned on ' + run.layout.pin : '') : null,
            text: (run.viewport && run.viewport.w ? run.viewport.w + '×' + run.viewport.h : '–') +
              (run.layout ? ' · ' + run.layout.spec.split(';').length + ' screens' + (run.layout.map === 'exact' ? '' : ' (' + run.layout.map + ')') : '') }),
          el('td', null, el('button', { type: 'button', class: 'btn ghost small', text: 'Delete', 'aria-label': 'Delete this run',
            onclick: () => { store.deleteRun(run.id); setView('results'); } })));
      });
      return el('div', null, bar, msg,
        el('p', { class: 'muted', text: shown.length + ' run(s). One run is one level in one mode. Time is the median of completed trials.' }),
        table(['Date', 'Mode', 'Exercise and level', 'Done', 'Median time', 'Misclicks', 'Path ratio', 'Overshoot px', 'Window', ''], rows));
    },

    compare() {
      const modes = store.modes();
      if (modes.length === 0) return el('p', { class: 'empty', text: 'No results yet. Run the same levels in two modes, then compare them here.' });
      const c = app.compare;
      const chosen = (c.modes || modes).filter((m) => modes.includes(m));
      const metric = METRICS.find((m) => m.id === c.metric);
      const groups = store.groups(c.latestOnly);
      const controls = el('div', { class: 'toolbar-row' },
        el('label', { class: 'inline' }, 'Metric ',
          el('select', { id: 'compare-metric', onchange: (e) => { c.metric = e.target.value; setView('compare'); } },
            METRICS.map((m) => el('option', { value: m.id, text: m.label, selected: m.id === c.metric })))),
        el('label', { class: 'inline' }, 'Runs ',
          el('select', { onchange: (e) => { c.latestOnly = e.target.value === 'latest'; setView('compare'); } },
            el('option', { value: 'all', text: 'All runs pooled', selected: !c.latestOnly }),
            el('option', { value: 'latest', text: 'Latest run only', selected: c.latestOnly }))),
        el('fieldset', { class: 'mode-pick' }, el('legend', { text: 'Modes' }),
          modes.map((m) => el('label', { class: 'inline' },
            el('input', { type: 'checkbox', checked: chosen.includes(m),
              onchange: (e) => {
                c.modes = e.target.checked ? chosen.concat(m) : chosen.filter((x) => x !== m);
                setView('compare');
              } }), ' ' + m))));

      const wins = Object.fromEntries(chosen.map((m) => [m, 0]));
      const ratios = Object.fromEntries(chosen.map((m) => [m, []]));
      const rows = [];
      const cell = (value, best, n) => el('td', {
        class: 'num' + (value != null && value === best && chosen.length > 1 ? ' best' : ''),
        title: n ? n + ' trial(s)' : 'No data',
        text: metric.fmt(value),
      });
      const pickBest = (values) => {
        const present = values.filter((v) => v != null);
        if (!present.length) return null;
        return metric.better === 'low' ? Math.min(...present) : Math.max(...present);
      };
      for (const ex of MB.exercises) {
        const exTrials = Object.fromEntries(chosen.map((m) => [m, []]));
        const levelRows = [];
        for (const level of ex.levels) {
          const gs = chosen.map((m) => groups.get(m + '|' + ex.id + '|' + level.id));
          if (!gs.some(Boolean)) continue;
          const values = gs.map((g) => (g ? store.summarize(g.trials)[metric.id] : null));
          const best = pickBest(values);
          chosen.forEach((m, i) => {
            if (gs[i]) exTrials[m].push(...gs[i].trials);
            if (values[i] != null && values[i] === best && values.filter((v) => v != null).length > 1) wins[m]++;
          });
          if (metric.better === 'low' && best > 0 && values.every((v) => v != null)) {
            chosen.forEach((m, i) => ratios[m].push(values[i] / best));
          }
          levelRows.push(el('tr', null,
            el('th', { scope: 'row', class: 'level-cell', text: level.id + '  ' + level.name }),
            values.map((v, i) => cell(v, best, gs[i] ? gs[i].trials.length : 0))));
        }
        if (!levelRows.length) continue;
        const values = chosen.map((m) => (exTrials[m].length ? store.summarize(exTrials[m])[metric.id] : null));
        rows.push(el('tr', { class: 'group' },
          el('th', { scope: 'row', text: ex.name + ' (all levels)' }),
          values.map((v, i) => cell(v, pickBest(values), exTrials[chosen[i]].length))), levelRows);
      }
      const geo = (xs) => (xs.length ? Math.exp(xs.reduce((s, x) => s + Math.log(x), 0) / xs.length) : null);
      const overall = table(['', ...chosen], [
        el('tr', null, el('th', { scope: 'row', text: 'Levels won' }), chosen.map((m) => el('td', { class: 'num', text: String(wins[m]) }))),
        el('tr', null, el('th', { scope: 'row', text: 'Mean ratio to the best mode' }),
          chosen.map((m) => el('td', { class: 'num', text: ratios[m].length ? '× ' + U.fmtNum(geo(ratios[m]), 2) : '–' }))),
      ], 'overall');
      return el('div', null, controls,
        el('h2', { text: 'Overall: ' + metric.label }),
        overall,
        el('p', { class: 'muted', text: 'A level is won by the mode with the best value, when at least two modes have data. The ratio is the geometric mean of (value ÷ best value) over the levels that every selected mode has run: × 1.00 is the best, × 1.50 is 50 % worse. ' +
          (metric.better === 'low' ? 'Lower is better.' : 'Higher is better. No ratio for this metric.') }),
        el('h2', { text: 'Per exercise and level' }),
        rows.length ? table(['Exercise and level', ...chosen], rows, 'compare') : el('p', { class: 'empty', text: 'The selected modes have no results.' }),
        el('p', { class: 'muted', text: 'The best value in each row is highlighted. Hover a cell to see its number of trials. Compare modes at the same window size: target distances scale with the stage.' }));
    },

    help() {
      const dl = (pairs) => el('dl', null, pairs.map(([t, d]) => [el('dt', { text: t }), el('dd', { text: d })]));
      return el('div', { class: 'help' },
        el('section', { class: 'panel' },
          el('h2', { text: 'How to use' }),
          el('ol', null,
            el('li', { text: 'Type a mode name on the Exercises tab, for example “trackpad” or “mouse-mode 3x3 grid”.' }),
            el('li', { text: 'Run levels. Each level shows its instructions first. The timer starts when a trial appears.' }),
            el('li', { text: 'Change the pointer method, change the mode name, and run the same levels again.' }),
            el('li', { text: 'Open the Compare tab. Keep the same window size between modes.' }))),
        el('section', { class: 'panel' },
          el('h2', { text: 'Controls' }),
          dl([
            ['Escape', 'During a trial: skip the trial. On an instruction or summary screen: go back to the menu.'],
            ['Shift+Escape', 'Quit the level. An unfinished level is not saved.'],
            ['Enter or Space', 'Press the focused button (Start, Next level).'],
            ['Fullscreen', 'In browser fullscreen, the first Escape leaves fullscreen. Use the Skip button, or make the window fullscreen from the window manager instead.'],
          ]),
          el('p', { class: 'muted', text: 'No single-letter shortcut exists, so keyboard mouse-mode keys never trigger an action here.' })),
        el('section', { class: 'panel' },
          el('h2', { text: 'Metrics' }),
          dl([
            ['Time', 'From the moment the trial appears to its completion. Summaries use the median of completed trials.'],
            ['Reaction time', 'From the moment the trial appears to the first pointer movement, press, wheel step or key.'],
            ['Misclicks', 'Presses outside a valid element, plus task errors: wrong button, wrong item, wrong drop, wrong selection, early release.'],
            ['Path ratio', 'Pointer travel divided by the shortest path to the successive targets. 1.00 is a straight line. A grid teleport counts each jump as a straight line.'],
            ['Overshoot', 'Largest distance the pointer went past the far side of a target, along the approach line. For scrolling: distance scrolled past the valid range.'],
            ['Re-entries', 'Number of times the pointer entered the target again after the first entry (export only).'],
            ['Completion', 'Share of trials completed. A trial ends as skipped (Escape) or timeout (60 s) otherwise.'],
          ])),
        el('section', { class: 'panel' },
          el('h2', { text: 'Data' }),
          el('p', { text: 'Results stay in this browser (localStorage). Export them as JSON (complete) or CSV (one row per trial) on the Results tab. Import merges runs and skips runs that already exist.' })));
    },
  };

  app.importText = function (name, text) {
    try {
      const r = /\.csv$/i.test(name) ? store.fromCSV(text) : store.fromJSON(text);
      app.importMessage = 'Imported ' + r.added + ' run(s) from ' + name + '. Skipped ' + r.skipped + ' duplicate or invalid run(s).';
    } catch (err) {
      app.importMessage = 'Import failed: ' + err.message;
    }
    setView('results');
  };

  // ---------- Run flow ----------

  const stage = $('#stage');

  function setRunning(on) {
    document.body.classList.toggle('running', on);
    $('#run').hidden = !on;
    $('#view').hidden = on;
    document.querySelector('.top').hidden = on;
  }

  function hud(item, progress, instructions) {
    $('#hud-name').textContent = item.ex.name + ' · level ' + item.level.id + ': ' + item.level.name;
    $('#hud-progress').textContent = progress;
    $('#hud-instructions').textContent = instructions;
    $('#hud-hint').textContent = '';
  }

  function panel(...children) {
    stage.className = 'stage';
    stage.replaceChildren();
    // Multi-screen mode: the panel sits on the home screen.
    const host = MB.layout ? MB.layout.sub(stage, MB.layout.home) : stage;
    host.replaceChildren(el('div', { class: 'stage-panel', 'data-ok': '' }, children));
  }

  app.start = function (queue) {
    if (!app.mode) {
      const input = $('#mode');
      if (input) {
        input.focus();
        input.classList.add('invalid');
        input.setAttribute('aria-invalid', 'true');
        input.placeholder = 'Type a mode name first';
      }
      return;
    }
    app.queue = queue;
    app.qi = 0;
    setRunning(true);
    app.intro();
  };

  app.intro = function () {
    const item = app.queue[app.qi];
    const left = app.queue.length - app.qi - 1;
    hud(item, 'Ready', '');
    const startBtn = el('button', { type: 'button', class: 'btn primary big', 'data-action': 'start-level', text: 'Start', onclick: () => app.begin() });
    panel(
      el('p', { class: 'eyebrow', text: 'Mode: ' + app.mode }),
      el('h2', { text: item.ex.name + ' · level ' + item.level.id }),
      el('p', { class: 'lead', text: item.level.name }),
      el('p', { text: item.level.instructions }),
      el('p', { class: 'muted', text: item.level.trials + ' trials. The timer starts when each trial appears.' + (left ? ' ' + left + ' more level(s) queued.' : '') }),
      el('div', { class: 'panel-actions' }, startBtn,
        el('button', { type: 'button', class: 'btn', text: 'Back to menu', onclick: () => app.exit() })));
    startBtn.focus();
  };

  app.begin = async function () {
    const item = app.queue[app.qi];
    app.after = null;
    hud(item, '', item.level.instructions);
    const runner = (app.runner = new MB.Runner({
      exercise: item.ex,
      level: item.level,
      stage,
      mode: app.mode,
      gapMs: app.gapMs,
      onTrial: (i, n) => ($('#hud-progress').textContent = 'Trial ' + (i + 1) + ' of ' + n),
      onHint: (text) => ($('#hud-hint').textContent = text),
    }));
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    const run = await runner.run();
    app.runner = null;
    if (app.after === 'restart') return app.intro();
    if (app.after === 'quit' || run.aborted) return app.exit();
    store.addRun(run);
    app.summary(run);
  };

  app.summary = function (run) {
    const item = app.queue[app.qi];
    const s = store.summarize(run.trials);
    const more = app.qi < app.queue.length - 1;
    hud(item, 'Done', '');
    const stat = (label, value) => el('div', { class: 'stat' }, el('div', { class: 'stat-value', text: value }), el('div', { class: 'stat-label', text: label }));
    const next = more
      ? el('button', { type: 'button', class: 'btn primary', 'data-action': 'next-level', text: 'Next level', onclick: () => { app.qi++; app.intro(); } })
      : el('button', { type: 'button', class: 'btn primary', 'data-action': 'finish', text: 'Back to menu', onclick: () => app.exit() });
    panel(
      el('p', { class: 'eyebrow', text: 'Mode: ' + app.mode + ' · saved' }),
      el('h2', { text: item.ex.name + ' · level ' + item.level.id + ': ' + item.level.name }),
      el('div', { class: 'stats' },
        stat('Completed', s.completed + ' / ' + s.n),
        stat('Median time', U.fmtMs(s.medianTimeMs)),
        stat('Misclicks', String(s.misclicks)),
        stat('Path ratio', U.fmtNum(s.pathRatio, 2)),
        stat('Overshoot', s.overshootPx == null ? '–' : Math.round(s.overshootPx) + ' px')),
      table(['Trial', 'Status', 'Time', 'Misclicks', 'Path ratio', 'Overshoot px'], run.trials.map((t) =>
        el('tr', null,
          el('td', { class: 'num', text: String(t.index + 1) }),
          el('td', { text: t.status }),
          el('td', { class: 'num', text: U.fmtMs(t.timeMs) }),
          el('td', { class: 'num', text: String(t.misclicks) }),
          el('td', { class: 'num', text: U.fmtNum(t.pathRatio, 2) }),
          el('td', { class: 'num', text: String(t.overshootPx) })))),
      el('div', { class: 'panel-actions' }, next,
        el('button', { type: 'button', class: 'btn', text: 'Run this level again', onclick: () => app.intro() }),
        more ? el('button', { type: 'button', class: 'btn', text: 'Back to menu', onclick: () => app.exit() }) : null));
    next.focus();
  };

  app.exit = function () {
    app.queue = [];
    stage.replaceChildren();
    setRunning(false);
    setView('exercises');
  };

  function stop(after) {
    if (app.runner) {
      app.after = after;
      app.runner.abort();
    } else if (after === 'restart') app.intro();
    else app.exit();
  }
  $('#hud-skip').addEventListener('click', () => app.runner && app.runner.skip());
  $('#hud-restart').addEventListener('click', () => stop('restart'));
  $('#hud-quit').addEventListener('click', () => stop('quit'));

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || $('#run').hidden) return;
    e.preventDefault();
    if (app.runner && !e.shiftKey) app.runner.skip();
    else stop('quit');
  });

  applyTheme();
  setView('exercises');
  // Multi-screen mode: show a new warning when the window size changes.
  if (MB.layout) MB.layout.onchange = () => $('#run').hidden && setView(app.view);

  // Headless self-test: index.html?selftest, or index.html?shot=<exercise>.<level> for a screenshot.
  const query = new URLSearchParams(location.search);
  if (query.has('selftest') || query.has('shot')) {
    document.body.append(el('script', { src: 'tests/selftest.js' }));
  }
})();
