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

| Unit       | left (outer)       | center                | right (inner)              |
|------------|--------------------|-----------------------|----------------------------|
| left foot  | 42 `A`             | 43 NUM layer, held    | 44 push to talk (`F14`)    |

| Unit       | left (inner)                 | center             | right (outer)                |
|------------|------------------------------|--------------------|------------------------------|
| right foot | 45 mouse mode, while held    | 46 NAV layer, held | 47 mouse mode, toggle        |

- 42 `&kp A`: test letter.
- 43 `&mo NUM_L`, 46 `&mo NAV_L`: the layer is active while the pedal is down.
- 44 `&kp F14`: hold to talk. Hyprland starts dictation on press and stops it
  on release.
- 45 `&mo M_HOLD`: the HOLD mouse mode is active while the pedal is down.
- 47 `&tog M_TOG`: press to enter the TOGGLE mouse mode, press again to leave.
- SYS layer (hold both inner thumbs, SYM + NAV): outer pedals (42, 47) reset
  their unit, middle pedals (43, 46) put it in bootloader mode.

See [mouse.md](mouse.md) for both mouse modes. Pedals are transparent on the
other layers, so the pedals do the same thing everywhere except on
SYS. Pedal presses trigger the hold of a pending home-row mod (they are in
`hold-trigger-key-positions`), like a key of the other hand.

On SYS (hold both inner thumbs), the pedals reboot their own unit: middle
pedal = bootloader (UF2 drive appears), outer pedal = reset. The inner pedals do
nothing there. This needs the unit to run its pedal firmware and be connected to
the dongle; otherwise use the double reset (`RST` to `GND` twice).

The pedal units use the dongle's matrix map
(`boards/shields/toucan_dongle/toucan_matrix.h`). The right unit shifts its
columns by 3 (`col-offset`).

## Flash, test and pairing

Flash order matters only once: the dongle stores each peripheral's address in
a numbered slot, in the order they first connect, and keeps it until a
`settings_reset`. The halves already hold slots 0 and 1.

1. Flash the dongle with this branch's `toucan_dongle prospector_adapter`
   (4 peripherals instead of 2). Wait for both halves to reconnect.
2. Left-foot unit alone on USB, right-foot unit unpowered, no battery yet:
   double-reset (`RST` to `GND` twice), flash `settings_reset`, double-reset
   again, flash `toucan_pedal_left`. It pairs as soon as it boots: slot 2.
3. Test it before soldering the switches: touch `031`, `029` or `002` to `GND`
   with tweezers. Never connect `B+`, `RAW` or `VCC` to `GND`.
4. Same for the right-foot unit with `toucan_pedal_right`: slot 3.
5. Solder the switches with USB unplugged, test again on USB.
6. Solder the battery last, USB unplugged. Check its polarity first.

If the halves no longer connect: `settings_reset` on every board, then pair
left half, right half, left-foot unit, right-foot unit.

## Screen

The Prospector shows the battery levels in a 2x2 grid, in slot order:

```
left half %     right half %
left half bar   right half bar
left pedal bar  right pedal bar
left pedal %    right pedal %
```

The layout comes from our fork of the Prospector module
(`antoan2/prospector-zmk-module`, branch `toucan-battery-grid`, see
`config/west.yml`).

## Risks

- Not run on hardware yet; verified by local builds only.
- Keeping the halves' slots when the dongle goes from 2 to 4 peripherals is
  unverified (flashing should not erase the settings partition).
- The 2x2 screen layout is unverified on the display.
- Battery: the `nice_nano_v2` board reads VDDH inside the chip. This assumes
  the SuperMini wires `B+` to VDDH like the nice!nano v2. If the Prospector bar
  shows 0 % or nonsense, set `CONFIG_ZMK_BATTERY_REPORTING=n` in
  `config/toucan_pedal.conf`.
- Deep sleep is off (`CONFIG_ZMK_SLEEP=n`): a unit did not wake from it on a
  pedal press. The battery drains faster; re-enable once wake-up is verified.
