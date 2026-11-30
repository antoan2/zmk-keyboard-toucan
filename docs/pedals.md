# Foot pedals

Two pedal units are BLE split peripherals of the Prospector dongle (see
[dongle.md](dongle.md)). Each one is a PCsensor FS2020U1 (3 microswitches) wired
to an nRF52840 SuperMini, built as `nice_nano_v2`, as in
[rittme/bt-pedal](https://github.com/rittme/bt-pedal).

| Build (`build.yaml`)                  | Hardware              |
|---------------------------------------|-----------------------|
| `nice_nano_v2` `toucan_pedal_left`    | left-foot pedal unit  |
| `nice_nano_v2` `toucan_pedal_right`   | right-foot pedal unit |
| `nice_nano_v2` `settings_reset`       | clears bonds          |

## Wiring

Both units are wired the same way. Each switch goes between its GPIO and GND,
on the COM and NO terminals. The firmware enables the internal pull-up (active
low): no resistor, no 3.3 V wire. The three grounds can join on one GND pin.

| Pedal (seen from the front) | Pin   |
|-----------------------------|-------|
| left                        | `031` |
| center                      | `029` |
| right                       | `002` |

Battery: red on `B+`, black on `B-`. Leave `RAW` and `VCC` free. An optional
push button between `RST` and `GND` gives access to the bootloader (double
press) with the case closed.

## Mapping

Positions 42-47 are the last row of every layer, from left to right:

| Unit       | left       | center     | right      |
|------------|------------|------------|------------|
| left foot  | 42 `A`     | 43 `B`     | 44 `F14` (push to talk) |
| right foot | 45 `C`     | 46 `D`     | 47 `E`     |

The letters are a first test mapping. Pedals are transparent on the other
layers. Pedal presses trigger the hold of a pending home-row mod (they are in
`hold-trigger-key-positions`), like a key of the other hand.

The pedal units use the dongle's matrix map
(`boards/shields/toucan_dongle/toucan_matrix.h`). The right unit shifts its
columns by 3 (`col-offset`).

## Flash and pairing

1. On each pedal unit, with the battery and USB-C connected: double-reset
   (`RST` to `GND` twice), flash `settings_reset`, double-reset again, flash
   `toucan_pedal_left` or `toucan_pedal_right`.
2. Flash the dongle with this branch's `toucan_dongle prospector_adapter`
   (4 peripherals instead of 2).
3. Power the left-foot unit, then the right-foot unit. The Prospector battery
   bar orders peripherals by pairing order.

If the halves no longer connect: `settings_reset` on every board, then pair
left half, right half, left-foot unit, right-foot unit.

## Risks

- Not run on hardware yet; verified by local builds only.
- Keeping the halves' bonds when the dongle goes from 2 to 4 peripherals is
  unverified.
- Battery: the `nice_nano_v2` board reads VDDH inside the chip. This assumes
  the SuperMini wires `B+` to VDDH like the nice!nano v2. If the Prospector bar
  shows 0 % or nonsense, set `CONFIG_ZMK_BATTERY_REPORTING=n` in
  `config/toucan_pedal.conf`.
- Deep sleep after 1 h (`CONFIG_ZMK_SLEEP`): the first press wakes the unit and
  may be lost.
