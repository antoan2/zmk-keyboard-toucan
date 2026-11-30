# Prospector dongle

The Prospector dongle is the ZMK central, on USB to the laptop. Both Toucan
halves are BLE split peripherals of it.

| Build (`build.yaml`)                                                    | Role       | Hardware                             |
|-------------------------------------------------------------------------|------------|--------------------------------------|
| `seeeduino_xiao_ble` `toucan_dongle prospector_adapter`                 | central    | Prospector (XIAO nRF52840 + screen)  |
| `seeeduino_xiao_ble` `toucan_left_peripheral rgbled_adapter nice_view`  | peripheral | left half                            |
| `seeeduino_xiao_ble` `toucan_right rgbled_adapter`                      | peripheral | right half + TPS43 trackpad          |
| `seeeduino_xiao_ble` `settings_reset`                                   | -          | clears bonds                         |

Prospector module: `carrefinho/prospector-zmk-module`, branch `main` (targets
ZMK v0.3). Do not use `feat/new-status-screens`: it needs ZMK main.

The keymap already has 48 positions: 42 keyboard keys and a pedal row (42-47),
transparent on every layer until pedal units exist. `toucan_matrix.h` holds the
matrix map.

## Flash order

1. Power one board at a time. Flash `settings_reset` on the dongle, the left
   half and the right half. The left half was the central: its bonds must go.
2. Flash the dongle, then the left half, then the right half.

## Pairing order

With the dongle on USB, power the left half, then the right half. The
Prospector battery bar orders peripherals by pairing order: left, then right.

## Screens and trackpad

- The left half keeps its nice!view, with ZMK's stock `nice_view` shield instead
  of `nice_view_gem`: `nice_view_gem` uses central-only widgets and does not
  compile on a peripheral. The stock screen shows battery and connection. The
  layer name moves to the Prospector (`display-name` of each layer).
- The left half builds with a local shield, `toucan_left_peripheral`. It
  includes upstream's `toucan_left.overlay`. Upstream's `toucan_left` cannot be a
  peripheral without editing `boards/shields/toucan/`: its `Kconfig.defconfig`
  forces the central battery proxy on, and the proxy does not compile on a
  peripheral.
- The TPS43 trackpad stays on the right half, which forwards its events
  through `trackpad_split`. The dongle runs the same `trackpad_listener` chain
  (scaler, zoom, touch layer, swipes) with the overrides of `config/toucan.keymap`.

## Rollback

Flash `settings_reset` on every board, then the UF2 files of the last
`toucan2-migration` build (left half central, no dongle).

## Risks

- Verified by local builds only.
- `CONFIG_PROSPECTOR_USE_AMBIENT_LIGHT_SENSOR=n` follows Beekeeb's reference
  config. Set it to `y` if the unit has the sensor.
- SYS `&bootloader`/`&sys_reset` should act on the half where the key is
  pressed. The dongle itself enters its bootloader with a double tap on its
  reset button.
