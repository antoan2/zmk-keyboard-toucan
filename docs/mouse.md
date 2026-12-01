# Mouse modes

The left hand drives the pointer, the right hand only clicks, the feet only
hold or toggle. Two modes exist side by side so they can be compared. Each one
is a separate implementation: own layers, own behaviors, own tuning. Remove
either one without touching the other.

| Pedal              | Binding       | Effect                                   |
|--------------------|---------------|------------------------------------------|
| 47 (f, right outer) | `&tog M_TOG` | TOGGLE mode: on, press again for off     |
| 44 (c, left inner)  | `&kp F14`    | push to talk: hold to talk               |
| 45 (d, right inner) | `&mo M_HOLD` | HOLD mode: on while the pedal is held    |

Pedals 43 (b) and 46 (e) hold the NUM and NAV layers; 42 (a) types `A`.

## Keys, both modes

```
 Q  -     W  -      E  up     R  -       T  wheel up    |  right hand unchanged,
 A  -     S  left   D  down   F  right   G  wheel down  |  except J K L =
 Z  -     X  -      C  -      V  -       B  -           |  left, middle, right click
          36 slow   37 teleport   38 (see mode)         |  39 unchanged  40 Ctrl  41 Shift
```

- Hold thumb 36 to slow the pointer (divider `*_PREC_DIV`).
- Hold thumb 37 for the teleport layer (see below).
- Drag: hold `J`, move with `E S D F`.
- Ctrl-click and Shift-click: right thumbs 40 and 41.
- The other left-hand keys do nothing (`&none`), so no letter or home-row mod
  fires by accident. Combos are limited to the base layer: they are off in both
  modes, so `S D F` pressed together do not send Tab or Enter.
- Push to talk (pedal 44) works on every layer except SYS, where the pedals
  reboot their unit.

### Teleport layer (thumb 37 held)

```
 Q  screen 1   W E R T   row 1 of the grid
 A  screen 2   S D F G   row 2
 Z  screen 3   X C V B   row 3        (T G B = 4th column, used by 4x3 grids)
```

The keyboard only sends a shortcut; the PC script `zone` moves the cursor.
`J K L` still click while thumb 37 is held.

## TOGGLE mode (pedal 47)

- Files: `config/mouse_tog.dtsi` (tuning, behaviors `&mmv_tog` `&msc_tog`,
  input listeners), `config/mouse_tog_layers.dtsi` (layers).
- Layers: `M_TOG` 9 "mouse", `M_TOG_TELE` 10 "mouse tele", `M_TOG_PREC` 11
  "mouse slow". The Prospector shows the name.
- Exit: pedal 47 again, or thumb 38.
- Teleport keys send Hyper + `F1` `F2` `F3` (screens), `1`-`9` (3x3 cells, left
  to right then top to bottom), `F4` `F5` `F6` (4th column). PC profile: `tog`.
- Pedal 45 held while this mode is on: HOLD mode takes over until release.

## HOLD mode (pedal 45)

- Files: `config/mouse_hold.dtsi` (tuning, behaviors `&mmv_hold` `&msc_hold`,
  input listeners), `config/mouse_hold_layers.dtsi` (layers).
- Layers: `M_HOLD` 12 "hold", `M_HOLD_TELE` 13 "hold tele", `M_HOLD_PREC` 14
  "hold slow".
- Exit: release the pedal. Thumb 38 does nothing.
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
| `TOG_MOVE`            | 1200    | top speed, counts per second                        |
| `TOG_TIME_TO_MAX_MS`  | 300     | time to reach top speed                             |
| `TOG_ACCEL_EXP`       | 1       | 0 constant speed, 1 linear ramp, 2 slower start     |
| `TOG_PREC_DIV`        | 4       | speed divider while thumb 36 is held                |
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
| `mode: grid`, 4x3               | adds the `T G B` column                                              | finer on wide screens, same single press                |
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

- Not run on hardware. Verified: firmware builds, keymap drawing, dry runs of
  the script, Hyprland accepts the bind file (`Hyprland --verify-config`).
- Hyper + `F1`-`F6` (TOGGLE mode): Ctrl+Alt+F-key alone switches the virtual
  terminal. With Shift also held, xkb resolves the key to the plain F-key
  (`types/pc`, type `CTRL+ALT`), so no switch is expected. Check `F1` first; if
  the screen switches to a console, come back with Ctrl+Alt+F1 or F2 and move
  this mode to letters like HOLD mode.
- Pointer speed values are ZMK defaults doubled (`1200`); tune on the device.
- `wiggle` moves the cursor for about `marker.ms`: a click during that time
  lands up to `marker.px` off target.
