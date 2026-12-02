# Mouse modes

The left hand drives and clicks, the feet hold layers, the right hand is free.
Two modes exist side by side so they can be compared. Each one is a separate
implementation: own layers, own behaviors, own tuning. Remove either one
without touching the other. Only the window grid layer is shared.

| Pedal              | Binding       | Effect                                   |
|--------------------|---------------|------------------------------------------|
| 47 (f, right outer) | `&tog M_TOG` | TOGGLE mode: on, press again for off     |
| 46 (e, right middle) | `&mo M_HOLD` | HOLD mode: on while the pedal is held   |

Outside the mouse modes: 42 (a) types `A`, 43 (b) is push to talk, 44 (c)
types Enter, 45 (d) holds the NAV layer.

## Keys, both modes

```
 Q  -       W  wheel↑  E  up     R  wheel↓  T  -        |  right hand unchanged,
 A  wheel←  S  left    D  down   F  right   G  wheel→   |  except J K L = left,
 Z  Super   X  Alt     C  Ctrl   V  Shift   B  -        |  middle, right click
           36 right click  37 left click  38 middle     |  39 40 41: Space, Enter
 Left pedals: 42 window grid   43 teleport   44 precision
```

- The pointer is fast by default (`*_MOVE`). Hold left pedal 44 (inner) for
  precision (speed / `*_PREC_DIV`).
- Clicks: left thumbs 36 (right), 37 (left), 38 (middle). Drag: hold thumb
  37, move with `E S D F` or teleport, release.
- Z X C V hold Super, Alt, Ctrl, Shift (same order as NUM): Ctrl-click =
  hold `C`, thumb 37. Super + drag moves a window in Hyprland.
- Hold left pedal 43 (middle) for the teleport layer, 42 (outer) for the
  window grid (see below).
- The right thumbs fall through to the base layer (Space, Enter).
- The other left-hand keys do nothing (`&none`), so no letter or home-row mod
  fires by accident. Combos are limited to the base layer: they are off in both
  modes, so `S D F` pressed together do not send Tab or Enter.
- No push to talk and no `A` in the mouse modes: pedals 42-44 hold layers.

### Teleport layer (left pedal 43 held)

```
 Q  screen 1   W E R T   row 1 of the 4x3 grid on the screen
 A  screen 2   S D F G   row 2
 Z  screen 3   X C V B   row 3
```

### Window grid layer (left pedal 42 held, both modes)

`W E R T / S D F G / X C V B`: the same 4x3 grid on the active window. It
sends Hyper + `F1`-`F12`, PC profile `win` (`area: window`).

The keyboard only sends a shortcut; the PC script `zone` moves the cursor.
Thumbs and `J K L` still click while a teleport pedal is held.

## TOGGLE mode (pedal 47)

- Files: `config/mouse_tog.dtsi` (tuning, behaviors `&mmv_tog` `&msc_tog`,
  input listeners), `config/mouse_tog_layers.dtsi` (layers).
- Layers: `M_TOG` 9 "mouse", `M_TOG_TELE` 10 "mouse tele", `M_TOG_PREC` 11
  "mouse prec". The Prospector shows the name.
- Exit: pedal 47 again (no thumb exit).
- Teleport keys send Hyper + `U` `I` `O` (screens), `1`-`9` (first 3 columns, left
  to right then top to bottom), `J` `K` `L` (4th column). These codes are
  invisible to the user: the fingers press the same keys as in HOLD mode.
  PC profile: `tog`.
- Pedal 46 held while this mode is on: HOLD mode takes over until release.

## HOLD mode (pedal 46)

- Files: `config/mouse_hold.dtsi` (tuning, behaviors `&mmv_hold` `&msc_hold`,
  input listeners), `config/mouse_hold_layers.dtsi` (layers).
- Layers: `M_HOLD` 12 "hold", `M_HOLD_TELE` 13 "hold tele", `M_HOLD_PREC` 14
  "hold prec"; shared `M_WIN` 15 "mouse win".
- Exit: release the pedal.
- Teleport keys send Hyper + their own letter (`Q` `A` `Z` screens, `W E R T`,
  `S D F G`, `X C V B` cells). PC profile: `hold`.

The two modes send different shortcuts on purpose: each one gets its own PC
profile, so you can run for example a plain 3x3 grid on one and the two-step
grid on the other.

## Firmware tuning

Each mode has its own block at the top of its `.dtsi` file. `TOG_` values are
shown; `HOLD_` values work the same way.

| Knob                  | Default | Effect                                              |
|-----------------------|---------|-----------------------------------------------------|
| `TOG_MOVE`            | 2400    | top speed (default, fast), counts per second        |
| `TOG_TIME_TO_MAX_MS`  | 400     | time to reach top speed                             |
| `TOG_ACCEL_EXP`       | 2       | 0 constant speed, 1 linear ramp, 2 slower start     |
| `TOG_PREC_DIV`        | 6       | speed divider while pedal 44 is held (precision)    |
| `TOG_SCRL`            | 10      | wheel speed                                         |

Speed follows ZMK's formula: `top speed x (time / time to max) ^ exponent`.
The config page draws the curve and writes the block for you. After a change:
rebuild and flash the dongle only.

## Remove one mode

For TOGGLE (HOLD is symmetric):

1. `config/toucan.keymap`: delete the `M_TOG*` defines, both
   `mouse_tog*.dtsi` includes, and replace `&tog M_TOG` on pedal 47.
2. Renumber the remaining mode's layers so they follow `SYS_L` (9, 10, 11).
3. Delete `config/mouse_tog.dtsi` and `config/mouse_tog_layers.dtsi`.
4. Optional: remove the `TOG_*` labels in `keymap-drawer/config.yaml` and the
   `mouse*` entries of `HELD_KEYS` in `scripts/draw.py`.

## PC client: `zone`

Files in `client/`: `zone.sh` (the script), `config.json` (settings),
`zone-binds.conf` (Hyprland binds), `install.sh`, `config-ui/index.html`
(settings page), `tests/dry-run.sh`. Needs `bash`, `jq`, `hyprctl`.

### Install

```sh
client/install.sh --dry-run   # shows what it will copy
client/install.sh             # copies to ~/.local/bin/zone and ~/.config/zone/
```

Then add this line to `~/.config/hypr/hyprland.conf` and run `hyprctl reload`:

```
source = ~/.config/zone/zone-binds.conf
```

The installer never edits the Hyprland config and keeps an existing
`config.json` unless you pass `--force`.

### How the shortcut arrives

`&kp LS(LC(LA(LG(N5))))` sends Ctrl, Alt, Shift, Super and `5` in one USB
report. Hyprland sees one key press with four modifiers and matches
`bind = CTRL ALT SHIFT SUPER, code:14, exec, zone -p tog cell 2 2`. Binds use
keycodes (`code:` = evdev code + 8), so they work on the `us`, `us intl` and
`fr` layouts alike. No application uses this modifier set.

### Commands

```sh
zone -p tog screen 2      # focus monitor 2, cursor at its centre
zone -p tog cell 3 1      # cursor to the centre of column 3, row 1
zone -n -p hold cell 2 2  # --dry-run: print the hyprctl commands, move nothing
zone -p hold show         # print the effective settings
```

### Behaviours to compare

| Setting                         | What it does                                                         | Why test it                                             |
|---------------------------------|----------------------------------------------------------------------|---------------------------------------------------------|
| `mode: grid`, 3x3               | one press, one of 9 cells                                            | the baseline; keys match `W E R / S D F / X C V`        |
| `mode: refine`                  | first press picks a cell, the next one within `timeout_ms` picks a sub-cell | 81 targets with two presses, fewer arrow moves after |
| `area: cursor-monitor`          | grid on the monitor that holds the cursor                            | predictable: nothing depends on focus                   |
| `area: focused-monitor`         | grid on the focused monitor                                          | useful if you switch screens with Hyprland binds        |
| `area: window`                  | grid over the focused window                                         | small targets inside one window                         |
| `marker: wiggle` / `notify`     | the cursor draws a small square / a Hyprland notification            | find the cursor after a jump; no overlay window         |

A 4x4 grid is not offered: the keyboard has three rows per hand.

### `config.json`

| Key                              | Values                                         |
|----------------------------------|------------------------------------------------|
| `default_profile`                | profile used without `-p`                      |
| `monitor_order`                  | monitor names for screens 1, 2, 3; empty = left to right |
| `profiles.<name>.mode`           | `grid`, `refine`                               |
| `profiles.<name>.area`           | `cursor-monitor`, `focused-monitor`, `window`  |
| `profiles.<name>.grid`           | `cols` (1-4), `rows` (1-3)                     |
| `profiles.<name>.refine`         | `cols`, `rows`, `levels`, `timeout_ms`         |
| `profiles.<name>.exclude_reserved` | `true` keeps the grid off the bars           |
| `profiles.<name>.margin`         | pixels removed on each side of the area        |
| `profiles.<name>.offset`         | `x`, `y` pixels added to every target          |
| `profiles.<name>.marker`         | `type` (`none`, `wiggle`, `notify`), `ms`, `px` |
| `zmk_tuning`                     | written by the config page; `zone` ignores it  |

The script reads the file on every key press: no restart after a change.

### Config page

Open `client/config-ui/index.html` in a browser (no server, no network). Paste
the output of `hyprctl monitors -j`, pick a mode and a preset, click cells to
see the target and the exact `hyprctl` command. Export `config.json`, the bind
file and the firmware tuning block.

### Tests

```sh
client/tests/dry-run.sh
```

It runs `zone --dry-run` on fixture monitors (scaled, rotated, with a bar) and
compares the printed commands. It never calls `hyprctl`.

## Risks

- Both modes, teleport and `zone` run on hardware since 2026-12-01. The
  left-thumb clicks, horizontal wheel and window grid (2026-12-02) are not
  tested yet.
- Pointer speeds (`2400` fast, `400` precision) are first guesses; tune on the device.
- `wiggle` moves the cursor for about `marker.ms`: a click during that time
  lands up to `marker.px` off target.
