# Mouse bench

A local web app that runs pointer exercises and measures them. Use it to compare pointer methods
("modes"): trackpad, keyboard mouse mode, grid teleport, foot pedals.

No build step, no network access, no dependency. Results stay in the browser.

## Open it

Open `index.html` in Firefox or Chromium:

```sh
xdg-open tools/mouse-bench/index.html
```

Make the window fullscreen from the window manager, or with the "Fullscreen" button.

## Open it on several screens (Hyprland)

```sh
tools/mouse-bench/span.sh --dry-run   # print the URL and the commands, start nothing
tools/mouse-bench/span.sh             # open one window that covers every monitor
```

Use this mode to test jumps from one screen to another.

`span.sh` does this:

1. It reads the monitors with `hyprctl monitors -j` and computes their bounding box.
2. It adds a runtime window rule for the class `mouse-bench-span`: floating, no border, no rounding, no shadow, no animation. It does not edit `hyprland.conf`. `hyprctl reload` removes the rule.
3. It starts Chromium as an app window with its own profile, and passes the screen rectangles in the URL.
4. It moves and resizes the window to the bounding box, then checks the result.

Options:

| Option | Effect |
|---|---|
| `--home <monitor>` | Monitor that shows the menu and the instruction bar. Default: the focused monitor. |
| `--pin <monitor>` | Run the single-screen exercises on this monitor only. |
| `--browser firefox` | Use Firefox. Its toolbar hides the top of the layout: prefer Chromium. |

What changes in this mode:

- The page draws each screen with its name. Areas that no monitor covers are hatched and marked "No screen".
- Every element sits inside one screen, never across a screen edge and never in a hatched area.
- The menu and the instruction bar sit on the home screen.
- Single-screen exercises (the 9 exercises below) run inside one screen per trial. The screen changes on every trial, in a fixed order. The pointer then crosses screens between trials. Each trial records its screen (`extra.screen`).
- A tenth exercise, "Cross-screen", appears. It has 7 levels: screen hop (64 px and 20 px discs), far corners of the two farthest screens, screen edges, drag to another screen, drag across the far corners into a tight slot, and a text selection that starts on one screen and ends on another.
- Each run records the layout (`layout` in JSON, a `layout` column in CSV). The Results tab shows the number of screens.

Compare modes only between runs with the same layout, the same home screen and the same `--pin` value.

The URL format, if you start the browser yourself: `index.html?layout=<name>:<x>,<y>,<w>,<h>;<name>:...&home=<name>&pin=<name>`. The window must cover the bounding box exactly. If it does not, the page shows a warning and scales the layout.

## Run a comparison

1. Type a mode name, for example `trackpad`.
2. Run levels: one level, all levels of one exercise, or the full suite (49 levels, 292 trials; 56 levels, 356 trials in multi-screen mode).
3. Switch to the next pointer method. Change the mode name. Run the same levels.
4. Open the "Compare" tab.

Rules for a fair comparison:

- Keep the same window size between modes. Target distances scale with the stage. The Results tab shows the window size of each run.
- Every mode gets the same trials: layouts come from a fixed seed per exercise, level and trial.
- Run each level more than once. "All runs pooled" uses every trial; "Latest run only" removes the learning phase.

## Exercises

Each exercise has levels from easy to hard.

| Exercise | Levels |
|---|---|
| Click targets | 6: disc size 96 → 12 px on a ring of growing diameter (Fitts's law), edges and corners, random sizes |
| Mouse buttons | 6: double-click large and small, triple-click, right-click with a context menu, middle-click, mixed |
| Drag and drop | 6: card into a large slot, card into a tight slot with decoys, slider coarse and fine, path wide and narrow |
| Select text | 7: word (large, small), sentence, range across lines, Shift+click, word in a field, exact characters in a field |
| Scrolling | 5: vertical to a wide band, to a narrow band, horizontal, scroll then click, pan in two dimensions then click |
| Hover | 6: steady hover large and small, tooltip then click, menu with two levels, nested menu, compact nested menu |
| Resize | 4: corner drag to a target size within ±14, ±6, ±3, ±1 px |
| Click and hold | 4: hold 0.8 s, hold 1.5 s on a small disc, timed release, tight timed release without leaving the disc |
| Mixed tasks | 5: toolbar sequences (28 px and 18 px icons), move a word into a field, fill a form, file manager workflow |

## Controls

| Key | Action |
|---|---|
| Escape | During a trial: skip the trial. On an instruction or summary screen: back to the menu. |
| Shift+Escape | Quit the level. An unfinished level is not saved. |
| Enter or Space | Press the focused button (Start, Next level). |

The app has no single-letter shortcut, so mouse-mode keys do not trigger actions.
In browser fullscreen, the first Escape leaves fullscreen: use the "Skip trial" button, or use window-manager fullscreen.

## Metrics

Recorded for every trial:

| Metric | Definition |
|---|---|
| Time | From the moment the trial appears to its completion. |
| Reaction time | From the moment the trial appears to the first movement, press, wheel step, scroll or key. |
| Misclicks | Presses outside a valid element, plus task errors (wrong button, wrong item, wrong drop, wrong selection, early release, corridor exit). |
| Path | Pointer travel in px, and the shortest path to the successive targets. Path ratio = travel ÷ shortest path. |
| Overshoot | Largest distance past the far side of a target, along the approach line. For scrolling: distance scrolled past the valid range. |
| Re-entries | Times the pointer entered the target again after the first entry. |
| Completion | `completed`, `skipped` (Escape), or `timeout` (60 s). |

Each exercise adds its own values (`extra` in the exports): Fitts index of difficulty, scroll distance, hold time, corridor exits.

Summaries use completed trials for time, path and overshoot. Time is a median.
Compare path ratios between modes on the same level, not between exercises.

## Results and comparison

- Results tab: one line per run (one level in one mode). Export JSON (complete) or CSV (one row per trial). Import merges runs and skips existing run ids.
- Compare tab: one column per mode, one row per level, best value marked. Pick the metric. The "Overall" table counts the levels each mode wins and gives the mean ratio to the best mode (× 1.00 is best).
- Storage: `localStorage`, key `mouse-bench.v1`. Firefox and Chromium keep separate storage: export and import to move results.

## Code layout

```
index.html
css/style.css            design tokens, light and dark themes
js/core.js               namespace, DOM helpers, seeded random, drag helper, slider and context-menu widgets
js/layout.js             multi-screen mode: screen rectangles, hatched areas, one stage per screen
js/engine.js             trial runner and metrics (shared by all exercises)
js/store.js              localStorage, summaries, JSON and CSV export and import
js/app.js                menu, run screen, results, comparison, help
js/exercises/<name>.js   one file per exercise: MB.register({ id, name, levels, setup(ctx) })
tests/selftest.js        self-test, loaded only by index.html?selftest
tests/run-headless.sh    runs the self-test in a headless browser
span.sh                  opens the bench over every monitor (Hyprland)
```

To add an exercise: create `js/exercises/<name>.js`, call `MB.register`, and add the script tag to `index.html`.
The header of `js/engine.js` lists the `ctx` API.

## Self-test

```sh
tests/run-headless.sh            # default window 1600,1000
tests/run-headless.sh 900,600
# multi-screen mode: window size, then the layout, then optional extra parameters
tests/run-headless.sh 5760,1680 'eDP-1:0,600,1920,1080;DP-3:1920,0,1920,1080;DP-4:3840,0,1920,1080'
tests/run-headless.sh 5760,1680 'eDP-1:0,600,1920,1080;DP-3:1920,0,1920,1080;DP-4:3840,0,1920,1080' 'home=DP-3&pin=DP-4'
```

With a layout, the self-test also checks every element of every trial: each one must lie inside the usable area of one screen. It checks that cross-screen trials change screen and that runs record the layout.

The self-test solves every trial of every level with synthetic DOM events inside the page, then checks metrics, storage, export and import. It uses its own storage key and never sends input to the desktop.

## Limits

- The self-test uses synthetic events. It does not prove that native gestures work with a real device: text selection by drag, text drag and drop, the native list and slider of the form level.
- The pointer path stops during a native text drag and inside the native list popup: the browser sends no pointer movement there.
- The top edge of the stage sits under the instruction bar. Only the left, right and bottom edges can be real screen edges.
- Times include reading the per-trial instruction where one exists (mouse buttons, sliders, menus, mixed tasks).

Multi-screen mode:

- `span.sh` was tested with `--dry-run` only, and the page in a headless browser only. The window rule was parsed by Hyprland 0.53.3 without error. The first real run checks the window placement: `span.sh` prints a warning if the window is not on the bounding box.
- `span.sh` needs Hyprland 0.53 or later (new window rule syntax) and `python3`.
- The browser profile of `span.sh` is separate (`~/snap/chromium/common/mouse-bench-span`). Its results are separate too: export and import to merge them.
- The instruction bar takes the top 88 px of the home screen. Targets never sit on the top edge of that screen. Use `--home` to move the bar.
- The shortest path is a straight line, also across a hatched area. A relative pointer cannot cross a hatched area, so its path ratio is higher there.
- A real pointer stops only on the outer edges of the monitors. Targets on an edge shared by two monitors have no such stop.
- The page does not follow a monitor change. Close the window and run `span.sh` again.
- With scaled monitors (scale other than 1), the layout uses logical pixels. This case is not tested.
- The cross-screen selection relies on native selection across two text blocks. The self-test sets the selection with a script.
