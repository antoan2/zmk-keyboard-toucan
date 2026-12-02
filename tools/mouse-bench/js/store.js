'use strict';
// Results storage (localStorage), summaries, and JSON/CSV export and import.
(function () {
  const U = MB.util;
  let KEY = 'mouse-bench.v1';
  const FORMAT = 'mouse-bench';

  const CSV_COLUMNS = [
    'run_id', 'mode', 'exercise', 'exercise_name', 'level', 'level_name', 'started_at', 'finished_at',
    'viewport_w', 'viewport_h', 'stage_w', 'stage_h', 'dpr',
    'trial', 'status', 'time_ms', 'reaction_ms', 'misclicks', 'presses', 'path_px', 'ideal_px',
    'path_ratio', 'overshoot_px', 'reentries', 'misses', 'extra',
  ];

  let memory = null; // fallback when localStorage is not available
  let persistent = true;

  function load() {
    if (memory) return memory;
    try {
      const raw = localStorage.getItem(KEY);
      const data = raw ? JSON.parse(raw) : null;
      if (data && Array.isArray(data.runs)) return data;
    } catch (err) {
      persistent = false;
    }
    return { format: FORMAT, version: 1, runs: [] };
  }

  function save(data) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (err) {
      persistent = false;
      memory = data;
    }
  }

  function validRun(run) {
    return run && typeof run.id === 'string' && typeof run.mode === 'string' && typeof run.exercise === 'string' &&
      Array.isArray(run.trials);
  }

  function merge(runs) {
    const data = load();
    const known = new Set(data.runs.map((r) => r.id));
    let added = 0;
    let skipped = 0;
    for (const run of runs) {
      if (!validRun(run) || known.has(run.id)) {
        skipped++;
        continue;
      }
      known.add(run.id);
      data.runs.push(run);
      added++;
    }
    data.runs.sort((a, b) => String(a.startedAt).localeCompare(String(b.startedAt)));
    save(data);
    return { added, skipped };
  }

  function csvCell(v) {
    if (v == null) return '';
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function parseCSV(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"' && text[i + 1] === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') quoted = false;
        else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ',') {
        row.push(cell);
        cell = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell);
        cell = '';
        rows.push(row);
        row = [];
      } else cell += ch;
    }
    if (cell !== '' || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows.filter((r) => r.length > 1 || r[0] !== '');
  }

  const num = (s) => (s === '' || s == null ? null : Number(s));
  const json = (s, fallback) => {
    try {
      return s ? JSON.parse(s) : fallback;
    } catch (err) {
      return fallback;
    }
  };

  const store = (MB.store = {
    get persistent() {
      load();
      return persistent;
    },
    // Switch to another storage key. The self-test uses it to leave real results untouched.
    useKey(key) {
      KEY = key;
      memory = null;
    },
    runs: () => load().runs,
    addRun(run) {
      const data = load();
      data.runs.push(run);
      save(data);
    },
    deleteRun(id) {
      const data = load();
      data.runs = data.runs.filter((r) => r.id !== id);
      save(data);
    },
    clear() {
      save({ format: FORMAT, version: 1, runs: [] });
    },
    modes() {
      return [...new Set(load().runs.map((r) => r.mode))].sort((a, b) => a.localeCompare(b));
    },

    // Summary of a list of trials. Time, path and overshoot use completed trials only.
    summarize(trials) {
      const done = trials.filter((t) => t.status === 'completed');
      const vals = (key) => done.map((t) => t[key]).filter((v) => v != null);
      const misclicks = trials.reduce((s, t) => s + (t.misclicks || 0), 0);
      return {
        n: trials.length,
        completed: done.length,
        completionRate: trials.length ? done.length / trials.length : null,
        medianTimeMs: U.median(vals('timeMs')),
        meanTimeMs: U.mean(vals('timeMs')),
        reactionMs: U.median(vals('reactionMs')),
        misclicks,
        misclicksPerTrial: trials.length ? misclicks / trials.length : null,
        errorTrialRate: trials.length ? trials.filter((t) => t.misclicks > 0).length / trials.length : null,
        pathRatio: U.mean(vals('pathRatio')),
        overshootPx: U.mean(vals('overshootPx')),
        reentries: U.mean(vals('reentries')),
      };
    },

    // Trials grouped by "mode|exercise|level". latestOnly keeps the most recent run of each group.
    groups(latestOnly) {
      const out = new Map();
      const runs = load().runs.slice().sort((a, b) => String(a.startedAt).localeCompare(String(b.startedAt)));
      for (const run of runs) {
        const key = run.mode + '|' + run.exercise + '|' + run.level;
        if (latestOnly || !out.has(key)) out.set(key, { runs: 0, trials: [] });
        const g = out.get(key);
        g.runs++;
        g.trials.push(...run.trials);
      }
      return out;
    },

    toJSON() {
      return JSON.stringify(
        { format: FORMAT, version: 1, exportedAt: new Date().toISOString(), runs: load().runs },
        null,
        2
      );
    },
    fromJSON(text) {
      const data = JSON.parse(text);
      const runs = Array.isArray(data) ? data : data && data.runs;
      if (!Array.isArray(runs)) throw new Error('No "runs" array in this JSON file.');
      return merge(runs);
    },

    // One row per trial.
    toCSV() {
      // The layout column exists only when a run was recorded in multi-screen mode.
      const withLayout = load().runs.some((run) => run.layout);
      const lines = [CSV_COLUMNS.concat(withLayout ? ['layout'] : []).join(',')];
      for (const run of load().runs) {
        for (const t of run.trials) {
          const row = [
            run.id, run.mode, run.exercise, run.exerciseName, run.level, run.levelName, run.startedAt, run.finishedAt,
            run.viewport && run.viewport.w, run.viewport && run.viewport.h, run.stage && run.stage.w,
            run.stage && run.stage.h, run.dpr,
            t.index + 1, t.status, t.timeMs, t.reactionMs, t.misclicks, t.presses, t.pathPx, t.idealPx,
            t.pathRatio, t.overshootPx, t.reentries, (t.misses || []).join(' '), t.extra || {},
          ];
          if (withLayout) row.push(run.layout || '');
          lines.push(row.map(csvCell).join(','));
        }
      }
      return lines.join('\n') + '\n';
    },
    fromCSV(text) {
      const rows = parseCSV(text);
      if (!rows.length) throw new Error('Empty CSV file.');
      const header = rows[0].map((h) => h.trim());
      for (const col of ['run_id', 'mode', 'exercise', 'level', 'trial', 'status']) {
        if (!header.includes(col)) throw new Error('Missing CSV column: ' + col);
      }
      const runs = new Map();
      for (const cells of rows.slice(1)) {
        const r = {};
        header.forEach((h, i) => (r[h] = cells[i] == null ? '' : cells[i]));
        if (!runs.has(r.run_id)) {
          runs.set(r.run_id, {
            id: r.run_id,
            mode: r.mode,
            exercise: r.exercise,
            exerciseName: r.exercise_name || r.exercise,
            level: Number(r.level),
            levelName: r.level_name || '',
            startedAt: r.started_at || '',
            finishedAt: r.finished_at || '',
            aborted: false,
            viewport: { w: num(r.viewport_w), h: num(r.viewport_h) },
            stage: { w: num(r.stage_w), h: num(r.stage_h) },
            dpr: num(r.dpr),
            trials: [],
          });
          const layout = r.layout ? json(r.layout, null) : null;
          if (layout) runs.get(r.run_id).layout = layout;
        }
        runs.get(r.run_id).trials.push({
          index: Number(r.trial) - 1,
          status: r.status,
          timeMs: num(r.time_ms),
          reactionMs: num(r.reaction_ms),
          misclicks: num(r.misclicks) || 0,
          presses: num(r.presses) || 0,
          pathPx: num(r.path_px),
          idealPx: num(r.ideal_px),
          pathRatio: num(r.path_ratio),
          overshootPx: num(r.overshoot_px),
          reentries: num(r.reentries),
          misses: r.misses ? r.misses.split(' ') : [],
          extra: json(r.extra, {}),
        });
      }
      return merge([...runs.values()]);
    },

    download(filename, text, mime) {
      const url = URL.createObjectURL(new Blob([text], { type: mime }));
      const a = U.el('a', { href: url, download: filename });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });
  void store;
})();
