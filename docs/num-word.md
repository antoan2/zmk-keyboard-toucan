# Num word

A num word turns the NUM layer on without holding a key, for one number, IP
address, port or CIDR. It turns itself off on the first key outside a list.
It uses the `&num_word` behavior of
[urob/zmk-auto-layer](https://github.com/urob/zmk-auto-layer) (`config/west.yml`,
tag `v0.3`, same as ZMK). Only the dongle firmware changes.

## Trigger

Press `D` and `K` together (both middle fingers, positions 15 and 20), like
`F` + `J` for caps word (`COMBO_KEYS_NUM_WORD` in `config/toucan.keymap`,
`combo_num_word` in `config/combos.dtsi`).

- The combo is active on the base layer and on NUM. On NUM it turns the num
  word off.
- Both keys must go down within 50 ms (`DEFAULT_TIMEOUT`).
- The combo needs 150 ms without a key press before it (`DEFAULT_REQUIRE_IDLE`).
  In a typing streak, `D` and `K` type as usual.
- On NUM, `D` is Ctrl and `K` is `5`: pressed together they still hit the
  combo and turn the num word off.

## Keys that keep the num word on

| Keys                        | Set by                                    |
|-----------------------------|-------------------------------------------|
| `0` to `9`, `*`             | `ignore-numbers` (matches the digit keys, shifted or not) |
| `.` `:` `/` `-` `,` `+` `=` | `continue-list`: `DOT COLON FSLH MINUS COMMA PLUS EQUAL` |
| Backspace, Delete           | `continue-list`: `BACKSPACE DELETE`       |
| Shift, Ctrl, Alt, GUI       | `ignore-modifiers`                        |

`COLON` is `LS(SEMI)`. An entry of the list matches when its modifiers are
pressed, so `:` continues and a bare `;` does not.

## Exit

Any other key turns NUM off, then types itself: `F1` to `F12`, `F14` (thumb
36, pedal 43), `A` (pedal 42), Enter (pedal 44). Space is not in the list.
Pedal 44 is the natural end: type the number, press Enter with the foot.

Thumb 39 keeps Space (`&trans`), so Space ends the number and types the space:
`12 apples`. Thumb 40 is `0`; thumb 41 is free.

Left hand, every symbol on the top and bottom rows (QWERTY names):
`/` W, `*` E, `:` R, `.` G, `-` X, `+` C, `=` V. A S D F hold Gui Alt Ctrl
Shift (plain modifiers, no tap). The right hand holds 7-8-9 / 4-5-6 / 1-2-3
(F1-F9 on hold) and F10, F11, F12 on the outer column.

Limit of the current NUM layer: letters, Enter, Escape and Tab cannot be typed
while NUM is on. The free left-hand keys are `&none`. The base-layer combos
(Enter, Escape, Tab, Space) are off on NUM. So the usual way out is one of:

- press Space (thumb 39);
- press `D` + `K` again;
- press pedal 44 (Enter);
- hold thumb 37 (NUM) past the tap time, then release it.

The second way leaves the behavior marked as active until the next key outside
the list. If the combo is pressed before that key, the first press only clears
the mark: press it again.

## Test

`192.168.1.1:8080`: press `D` + `K`, type the address, press `D` + `K`, type a
letter. `3+4=`: the num word stays on through `+` and `=`. The Prospector screen shows the `num` layer while the num word is on.
