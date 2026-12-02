'use strict';
// Trial engine: runs the trials of one level and measures every trial the same way.
//
// An exercise implements setup(ctx). The context gives it:
//   ctx.stage, ctx.size {w, h}, ctx.params, ctx.index, ctx.count, ctx.rng
//   ctx.on(target, type, fn, opts)  listener removed at the end of the trial
//   ctx.cleanup(fn), ctx.timeout(fn, ms)
//   ctx.setTarget(elementOrClientRect)  starts a new "leg" for path and overshoot metrics
//   ctx.miss(reason)                counts an error
//   ctx.note(object)                adds exercise-specific values to the trial
//   ctx.setOvershoot(px)            replaces the pointer overshoot (used by scroll tasks)
//   ctx.hint(text)                  shows the per-trial instruction
//   ctx.react()                     marks the first user action (the engine sees pointer, wheel and keys)
//   ctx.complete()                  ends the trial as completed
//   ctx.auto = async (sim) => {}    optional solver used only by tests/selftest.js
// Multi-screen mode (js/layout.js): ctx.stage covers one screen, chosen per trial; ctx.screen names it.
// An exercise registered with `span: true` gets the whole window as ctx.stage, and
//   ctx.screens = [{ name, x, y, w, h }]   usable screen rects in stage coordinates
// A pointer press outside an element marked `data-ok` counts as a misclick.
(function () {
  const U = MB.util;
  const MIN_IDEAL_PX = 20; // below this distance the path ratio is not meaningful

  MB.pointer = null; // last known pointer position in client coordinates
  let hook = null;
  const track = (e) => {
    const p = { x: e.clientX, y: e.clientY };
    if (hook) hook(p, MB.pointer, e);
    MB.pointer = p;
  };
  window.addEventListener('pointermove', track, true);
  window.addEventListener('pointerdown', track, true);

  function rectOf(target) {
    if (target instanceof Element) {
      const r = target.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    }
    return target;
  }

  MB.Runner = class {
    // options: exercise, level, stage, mode, gapMs, onTrial(i, n), onHint(text)
    constructor(options) {
      Object.assign(this, { gapMs: 450 }, options);
      this.trials = [];
      this.aborted = false;
      this.ctx = null;
      this._finish = null;
    }

    async run() {
      const n = this.level.trials;
      const startedAt = new Date().toISOString();
      for (let i = 0; i < n && !this.aborted; i++) {
        if (this.onTrial) this.onTrial(i, n);
        const result = await this.trial(i, n);
        if (result.status === 'aborted') break;
        this.trials.push(result);
        await this.feedback(result);
      }
      this.stage.replaceChildren();
      const sr = this.stage.getBoundingClientRect();
      const run = {
        id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        mode: this.mode,
        exercise: this.exercise.id,
        exerciseName: this.exercise.name,
        level: this.level.id,
        levelName: this.level.name,
        startedAt,
        finishedAt: new Date().toISOString(),
        aborted: this.aborted,
        viewport: { w: window.innerWidth, h: window.innerHeight },
        stage: { w: Math.round(sr.width), h: Math.round(sr.height) },
        dpr: window.devicePixelRatio || 1,
        trials: this.trials,
      };
      if (MB.layout) run.layout = MB.layout.record();
      return run;
    }

    skip() {
      if (this._finish) this._finish('skipped');
    }

    abort() {
      this.aborted = true;
      if (this._finish) this._finish('aborted');
    }

    async feedback(result) {
      const ok = result.status === 'completed';
      const text = ok ? '✓ ' + U.fmtMs(result.timeMs) : result.status;
      const L = MB.layout;
      this.stage.replaceChildren();
      // Multi-screen mode: show the feedback on the screen under the pointer.
      const host = L ? L.sub(this.stage, L.screenAt(MB.pointer)) : this.stage;
      host.replaceChildren(U.el('div', { class: 'feedback ' + (ok ? 'ok' : 'ko'), text }));
      await U.sleep(this.gapMs);
    }

    trial(index, count) {
      return new Promise((resolve) => {
        const outer = this.stage; // receives the presses; the whole window in multi-screen mode
        const level = this.level;
        outer.replaceChildren();
        outer.className = 'stage';
        const L = MB.layout;
        let stage = outer;
        let screen = null;
        let screens = null;
        if (L) {
          const or = outer.getBoundingClientRect();
          screens = L.screens.map((s) => ({ name: s.name, x: s.usable.x - or.left, y: s.usable.y - or.top, w: s.usable.w, h: s.usable.h }));
          if (!this.exercise.span) {
            const k = L.pick(this.exercise, level, index);
            screen = screens[k];
            stage = L.sub(outer, k);
          }
        }
        if (this.onHint) this.onHint('');

        const cleanups = [];
        const t = {
          start: 0,
          reactionMs: null,
          misses: [],
          presses: 0,
          pathPx: 0,
          idealPx: 0,
          overshootPx: 0,
          overshootOverride: null,
          reentries: 0,
          extra: screen ? { screen: screen.name } : {},
        };
        let leg = null;
        let done = false;

        const startLeg = (from) => {
          const r = rectOf(leg.target);
          const c = U.center(r);
          const d = U.dist(from, c);
          leg.from = from;
          leg.ideal = U.distToRect(from, r);
          leg.inside = U.inRect(from, r);
          leg.entries = leg.inside ? 1 : 0;
          if (d > 1) {
            const ux = (c.x - from.x) / d;
            const uy = (c.y - from.y) / d;
            // Distance from the target centre to its border along the approach axis.
            const extent = Math.min(
              Math.abs(ux) > 1e-6 ? r.width / 2 / Math.abs(ux) : Infinity,
              Math.abs(uy) > 1e-6 ? r.height / 2 / Math.abs(uy) : Infinity
            );
            leg.axis = { ux, uy, limit: d + extent };
          }
        };
        const closeLeg = () => {
          if (!leg) return;
          if (leg.from) {
            t.idealPx += leg.ideal;
            t.overshootPx = Math.max(t.overshootPx, leg.maxOver);
            t.reentries += Math.max(0, leg.entries - 1);
          }
          leg = null;
        };
        const react = () => {
          if (t.reactionMs == null && t.start) t.reactionMs = performance.now() - t.start;
        };

        const finish = (status) => {
          if (done) return;
          done = true;
          const timeMs = performance.now() - t.start;
          closeLeg();
          hook = null;
          this._finish = null;
          this.ctx = null;
          for (const fn of cleanups.splice(0).reverse()) {
            try {
              fn();
            } catch (err) {
              console.error(err);
            }
          }
          resolve({
            index,
            status,
            timeMs: Math.round(timeMs),
            reactionMs: t.reactionMs == null ? null : Math.round(t.reactionMs),
            misclicks: t.misses.length,
            presses: t.presses,
            pathPx: Math.round(t.pathPx),
            idealPx: Math.round(t.idealPx),
            pathRatio: t.idealPx >= MIN_IDEAL_PX ? +(t.pathPx / t.idealPx).toFixed(3) : null,
            overshootPx: Math.round(t.overshootOverride != null ? t.overshootOverride : t.overshootPx),
            reentries: t.reentries,
            misses: t.misses,
            extra: t.extra,
          });
        };
        this._finish = finish;

        const ctx = {
          stage,
          params: level.params,
          index,
          count,
          rng: U.rng(this.exercise.id + '/' + level.id + '/' + index),
          size: { w: stage.clientWidth, h: stage.clientHeight },
          screen,
          screens,
          auto: null,
          on(target, type, fn, opts) {
            target.addEventListener(type, fn, opts);
            cleanups.push(() => target.removeEventListener(type, fn, opts));
          },
          cleanup: (fn) => cleanups.push(fn),
          timeout(fn, ms) {
            const id = setTimeout(fn, ms);
            cleanups.push(() => clearTimeout(id));
            return id;
          },
          pointer: () => MB.pointer,
          setTarget(target) {
            closeLeg();
            if (!target) return;
            leg = { target, from: null, ideal: 0, maxOver: 0, inside: false, entries: 0, axis: null };
            if (MB.pointer) startLeg(MB.pointer);
          },
          miss(reason) {
            if (!done) t.misses.push(reason || 'error');
          },
          note: (values) => Object.assign(t.extra, values),
          setOvershoot(px) {
            t.overshootOverride = px;
          },
          hint: (text) => this.onHint && this.onHint(text),
          react, // marks the first user action, for inputs the engine cannot see (scroll)
          complete: () => finish('completed'),
        };
        this.ctx = ctx;

        hook = (p, prev) => {
          if (prev) {
            const step = U.dist(prev, p);
            if (step > 0) {
              t.pathPx += step;
              react();
            }
          }
          if (!leg) return;
          if (!leg.from) {
            startLeg(p);
            return;
          }
          if (leg.axis) {
            const proj = (p.x - leg.from.x) * leg.axis.ux + (p.y - leg.from.y) * leg.axis.uy;
            leg.maxOver = Math.max(leg.maxOver, proj - leg.axis.limit);
          }
          const inside = U.inRect(p, rectOf(leg.target));
          if (inside && !leg.inside) leg.entries++;
          leg.inside = inside;
        };

        ctx.on(
          outer,
          'pointerdown',
          (e) => {
            react();
            t.presses++;
            if (!e.target.closest('[data-ok]')) ctx.miss('off-target');
          },
          true
        );
        ctx.on(outer, 'contextmenu', (e) => e.preventDefault());
        // Stop middle-button autoscroll and primary-selection paste side effects.
        ctx.on(outer, 'mousedown', (e) => {
          if (e.button === 1) e.preventDefault();
        });
        ctx.on(outer, 'wheel', react, { passive: true });
        ctx.on(window, 'keydown', react, true);

        try {
          this.exercise.setup(ctx);
        } catch (err) {
          console.error(err);
          t.extra.error = String(err && err.message ? err.message : err);
          t.start = performance.now();
          finish('error');
          return;
        }
        t.start = performance.now();
        ctx.timeout(() => finish('timeout'), level.timeoutMs || 60000);
      });
    }
  };
})();
