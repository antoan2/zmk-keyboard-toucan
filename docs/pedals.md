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
| left foot  | 42 `A`             | 43 push to talk (`F14`) | 44 `Enter`               |

| Unit       | left (inner)                 | center             | right (outer)                |
|------------|------------------------------|--------------------|------------------------------|
| right foot | 45 NAV layer, held           | 46 mouse mode, while held | 47 mouse mode, toggle |

- 42 `&kp A`.
- 43 `&kp F14`: hold to talk. Hyprland starts dictation on press and stops it
  on release.
- 44 `&kp ENTER`: push to talk (43) then Enter, with the same foot.
- 45 `&mo NAV_L`: the layer is active while the pedal is down.
- 46 `&mo M_HOLD`: the HOLD mouse mode is active while the pedal is down.
- In both mouse modes, the left pedals change: 43 holds the teleport layer,
  44 holds fast pointer speed (no push to talk in mouse mode).
- 47 `&tog M_TOG`: press to enter the TOGGLE mouse mode, press again to leave.
- SYS layer (hold both inner thumbs, SYM + NAV): inner pedals (44, 45) put
  their unit in bootloader mode, middle pedals (43, 46) reset it. Same order
  as the halves: Boot innermost, Reset next to it.

See [mouse.md](mouse.md) for both mouse modes. Pedals are transparent on the
other layers, so the pedals do the same thing everywhere except on
SYS. Pedal presses trigger the hold of a pending home-row mod (they are in
`hold-trigger-key-positions`), like a key of the other hand.

On SYS (hold both inner thumbs), the pedals reboot their own unit: inner
pedal = bootloader (UF2 drive appears), middle pedal = reset. The outer pedals
do nothing there. This needs the unit to run its pedal firmware and be connected to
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

One unit lost its bond (for example after a `settings_reset` of that unit
only): the dongle refuses it ("key missing"). Hold SYS and press `K`
(`&split_repair`), then power the unit within 30 s: the dongle deletes its old
bond and pairs again, in the same slot. The window keeps a nearby device that
spoofs the unit's public address from replacing it.

## Screen

The Prospector shows the battery levels in a 2x2 grid, in slot order:

```
left half %     right half %
left half bar   right half bar
left pedal bar  right pedal bar
left pedal %    right pedal %
```

The layout comes from our fork of the Prospector module
(`antoan2/prospector-zmk-module`, branch `toucan-display-extras`, see
`config/west.yml`).

## Risks

- Running on hardware since 2026-12-01: 4 peripherals, pedals, mouse modes.
- Keeping the halves' slots when the dongle goes from 2 to 4 peripherals is
  unverified (flashing should not erase the settings partition).
- The 2x2 screen layout is unverified on the display.
- Battery: the `nice_nano_v2` board reads VDDH inside the chip. This assumes
  the SuperMini wires `B+` to VDDH like the nice!nano v2. If the Prospector bar
  shows 0 % or nonsense, set `CONFIG_ZMK_BATTERY_REPORTING=n` in
  `config/toucan_pedal.conf`.
- Deep sleep is on, after 15 min idle (`config/toucan_pedal.conf`). Wake-up
  on a pedal press is not verified yet. The units use the internal RC clock
  (`CONFIG_CLOCK_CONTROL_NRF_K32SRC_RC`): the SuperMini's 32 kHz crystal
  caused link drops (reason 8).
