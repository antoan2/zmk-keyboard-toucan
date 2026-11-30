# Prospector dongle and foot pedals

The Prospector dongle is the ZMK central, on USB to the laptop. Four BLE split
peripherals connect to it: the two Toucan halves and two pedal units.

| Build (`build.yaml`)                               | Role       | Hardware                         |
|----------------------------------------------------|------------|----------------------------------|
| `seeeduino_xiao_ble` `toucan_dongle prospector_adapter` | central    | Prospector (XIAO nRF52840 + screen) |
| `seeeduino_xiao_ble` `toucan_left_peripheral rgbled_adapter nice_view` | peripheral | left half                        |
| `seeeduino_xiao_ble` `toucan_right rgbled_adapter` | peripheral | right half + TPS43 trackpad      |
| `nice_nano_v2` `toucan_pedal_left`                 | peripheral | left-foot pedal unit             |
| `nice_nano_v2` `toucan_pedal_right`                | peripheral | right-foot pedal unit            |
| `seeeduino_xiao_ble` / `nice_nano_v2` `settings_reset` | -      | clears bonds                     |

Prospector module: `carrefinho/prospector-zmk-module`, branch `main`. Its README
states that `main` targets ZMK v0.3 (Zephyr 3.5); `feat/new-status-screens`
needs ZMK main (Zephyr 4.1) and the `xiao_ble//zmk` board name.

## Pedal wiring

Each pedal unit is a PCsensor FS2020U1 with mechanical microswitches, wired to an
nRF52840 SuperMini (a nice!nano v2 clone, built as `nice_nano_v2`), as in
[rittme/bt-pedal](https://github.com/rittme/bt-pedal). Each switch sits between
its GPIO and GND (COM + NO). The firmware enables the internal pull-up; the input
is active low. No resistor and no 3.3 V wire. Grounds may be shared.

Both units are wired identically:

| Physical pedal | GPIO  | Left-foot unit       | Right-foot unit       |
|----------------|-------|----------------------|-----------------------|
| left           | P0.31 | outer, position 42   | inner, position 45    |
| center         | P0.29 | middle, position 43  | middle, position 46   |
| right          | P0.02 | inner, position 44   | outer, position 47    |

Positions 0-41 are the keyboard (42-key matrix, the outer columns are unused on
this unit). Every keymap layer ends with a pedal row in the order 42..47: left
foot outer, middle, inner, then right foot inner, middle, outer.

The pedal units share the dongle's matrix map (`boards/shields/toucan_dongle/toucan_matrix.h`):
a peripheral computes key positions with its own transform, so both must agree.

## Flash order

1. Flash `settings_reset` on every board (dongle, both halves, both pedal units).
   The left half was the central until now: its bonds must go.
2. Flash the dongle (`toucan_dongle prospector_adapter`).
3. Flash the left half, then the right half.
4. Flash the left-foot pedal unit, then the right-foot pedal unit.

The SuperMini's UF2 bootloader entry (double reset) is unverified: bt-pedal does
not confirm that the nice!nano steps apply.

## Pairing order

Power the peripherals one at a time, with the dongle on, in this order:

1. left half
2. right half
3. left-foot pedal unit
4. right-foot pedal unit

The Prospector battery bar orders peripherals by pairing order, so this order
draws them left to right.

## Screens and trackpad

- The left half keeps its nice!view, but with ZMK's stock `nice_view` shield
  instead of `nice_view_gem`. `nice_view_gem` builds its screen from
  central-only widgets (`screen.c`, `output_arc.c`): on a peripheral it fails to
  compile (`status_state` has no `selected_endpoint`). The stock peripheral
  screen shows battery and connection status. The layer name moves to the
  Prospector. `CONFIG_TOUCAN_STATUS_SCREEN` (from upstream's `toucan_left.conf`)
  no longer applies to the left half.
- The TPS43 trackpad stays on the right half. `toucan_right` forwards its events
  through `trackpad_split` (input-split reg 0). The dongle overlay enables the
  same `trackpad_listener` chain as before (scaler, zoom, touch layer, swipes);
  the overrides in `config/toucan.keymap` apply to it unchanged.
- The left half builds with a local shield, `toucan_left_peripheral`. It
  includes upstream's `toucan_left.overlay` and disables the trackpad split
  nodes. Upstream's `toucan_left` cannot be a peripheral without editing
  `boards/shields/toucan/`: its `Kconfig.defconfig` gives the central battery
  proxy a `default y` that no `.conf` or `cmake-args` can turn off, and the
  proxy does not compile on a peripheral.
- ZMK picks `config/toucan.keymap` and `config/toucan.conf` for the dongle and
  both halves (`config/toucan_right.keymap` for the right). The pedal units use
  `boards/shields/toucan_pedal/toucan_pedal.keymap` (unused on a peripheral) and
  `config/toucan_pedal.conf`.

## Keymap (branch `pedals-mods`)

The feet hold the modifiers, so the default base has plain letters.

| Pedal       | Left foot            | Right foot      |
|-------------|----------------------|-----------------|
| outer       | `&kp F14` (dictation push-to-talk) | `&kp LALT` |
| middle      | `&mo SYM_L`          | `&kp LSHIFT`    |
| inner       | `&mo NAV_L`          | `&kp LCTRL`     |

- Left outer thumb: `&kp LGUI` (was `&kp F14`, now on the left outer pedal).
- `TOUCH_L` (raised while a finger rests on the trackpad): the right-foot pedals
  click, inner `LCLK`, middle `RCLK`, outer `MCLK`. Pedals are `&trans` on every
  other layer.
- Nomad mode, for the laptop without pedals: the `qp` combo (positions 1 + 10)
  toggles `NOMAD_L`, the former base with home-row mods on A S D F / J K L and
  `F14` back on the left outer thumb. `NOMAD_L` is layer 1, right above
  `BASE_L`, so held layers (`NAV_L`, `SYM_L`...) still win over it. All combos
  list `BASE_L NOMAD_L` (`TYPING_LAYERS`): ZMK matches a combo against the
  highest active layer only.
- Layer indices: `BASE_L 0`, `NOMAD_L 1`, `NAV_L 2`, `SYM_L 3`, `NUM_L 4`,
  `SPE_L 5`, `TOUCH_L 6`, `PREC_L 7`, `ULTRA_L 8`. Everything refers to them by
  name (input processors, combos), so the shift is transparent.
- Thumb hold-taps are unchanged.

## Open risks

- Nothing has run on hardware yet: the dongle, the pedals, and the left half as
  a peripheral are verified by local builds only.
- Pedal battery: the `nice_nano_v2` board reads VDDH inside the chip, with no
  divider. This assumes the SuperMini wires B+ to VDDH like the nice!nano v2.
  If the Prospector bar shows 0 % or nonsense for a pedal unit, set
  `CONFIG_ZMK_BATTERY_REPORTING=n` in `config/toucan_pedal.conf`.
- Pedal current draw and wake-up from deep sleep (`CONFIG_ZMK_SLEEP`, 1 h) are
  unmeasured. The first press after deep sleep wakes the unit and may be lost.
- `CONFIG_PROSPECTOR_USE_AMBIENT_LIGHT_SENSOR=n` follows Beekeeb's reference
  config. Set it to `y` if the unit has the sensor.
- Five BLE links on one central (4 peripherals + host) add latency; the dongle
  uses USB to the host to keep one radio link fewer.
