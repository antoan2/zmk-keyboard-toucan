/*
 * Matrix map shared by the dongle (central) and the pedal units (peripherals).
 *
 * Rows 0-3 are the Toucan halves, identical to upstream's default_transform
 * (positions 0-41). Row 4 holds the six pedals (positions 42-47), left to right:
 *
 *   42 left foot outer   43 left foot middle   44 left foot inner
 *   45 right foot inner  46 right foot middle  47 right foot outer
 *
 * A peripheral reports key positions computed with its own transform, so every
 * pedal unit must use this exact map, shifted with row-offset/col-offset.
 */
#pragma once

#include <dt-bindings/zmk/matrix_transform.h>

#define TOUCAN_MATRIX_ROWS 5
#define TOUCAN_MATRIX_COLUMNS 12

#define TOUCAN_MATRIX_MAP                                                                          \
    RC(0,0) RC(0,1) RC(0,2) RC(0,3) RC(0,4) RC(0,5)  RC(0,6) RC(0,7) RC(0,8) RC(0,9) RC(0,10) RC(0,11) \
    RC(1,0) RC(1,1) RC(1,2) RC(1,3) RC(1,4) RC(1,5)  RC(1,6) RC(1,7) RC(1,8) RC(1,9) RC(1,10) RC(1,11) \
    RC(2,0) RC(2,1) RC(2,2) RC(2,3) RC(2,4) RC(2,5)  RC(2,6) RC(2,7) RC(2,8) RC(2,9) RC(2,10) RC(2,11) \
                            RC(3,3) RC(3,4) RC(3,5)  RC(3,6) RC(3,7) RC(3,8)                           \
    RC(4,0) RC(4,1) RC(4,2)                          RC(4,3) RC(4,4) RC(4,5)
