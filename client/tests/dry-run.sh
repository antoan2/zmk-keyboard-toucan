#!/usr/bin/env bash
# Dry-run tests for zone.sh on fixture monitors. Nothing touches the screen:
# every call uses --dry-run and fixture files, so hyprctl is never executed.
#
#   LEFT   1920x1080 at 0,0     scale 1, 30 px bar on top, focused
#   HIDPI  3840x2160 at 1920,0  scale 2  (1920x1080 in layout pixels)
#   TALL   1920x1200 at 3840,0  rotated  (1200x1920 in layout pixels)
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ZONE="$HERE/../zone.sh"
XDG_RUNTIME_DIR=$(mktemp -d)
export XDG_RUNTIME_DIR
trap 'rm -rf "$XDG_RUNTIME_DIR"' EXIT
FAILED=0

# check <description> <expected last hyprctl line> <zone arguments...>
check() {
    local desc=$1 want=$2 got
    shift 2
    got=$("$ZONE" --dry-run --config "$HERE/config.json" --monitors "$HERE/monitors.json" "$@" 2>&1 |
        grep -v '^#' | tail -n 1 || true)
    if [ "$got" = "$want" ]; then
        printf 'ok    %s\n' "$desc"
    else
        printf 'FAIL  %s\n      want: %s\n      got:  %s\n' "$desc" "$want" "$got"
        FAILED=1
    fi
}

check "3x3 centre, bar excluded" \
    "hyprctl dispatch movecursor 960 555" --cursor 10,10 cell 2 2
check "3x3 top-left" \
    "hyprctl dispatch movecursor 320 205" --cursor 10,10 cell 1 1
check "grid follows the monitor under the cursor (scale 2)" \
    "hyprctl dispatch movecursor 3520 900" --cursor 2000,500 cell 3 3
check "rotated monitor uses swapped size" \
    "hyprctl dispatch movecursor 4440 960" --cursor 3900,100 cell 2 2
check "screen 1 follows monitor_order" \
    'hyprctl --batch "dispatch focusmonitor TALL ; dispatch movecursor 4440 960"' screen 1
check "screen 2 is the leftmost remaining monitor" \
    'hyprctl --batch "dispatch focusmonitor LEFT ; dispatch movecursor 960 555"' screen 2
check "screen out of range does nothing" \
    "zone: no screen 4: 3 monitor(s)" screen 4
check "4x3 grid reaches column 4" \
    "hyprctl dispatch movecursor 1680 180" -p wide --cursor 10,10 cell 4 1
check "column 4 is ignored on a 3x3 grid" \
    "zone: cell 4,1 is outside the 3x3 grid" --cursor 10,10 cell 4 1
check "window area" \
    "hyprctl dispatch movecursor 250 300" -p window --window "$HERE/window.json" --cursor 10,10 cell 1 1
check "margin and offset" \
    'hyprctl notify 1 300 "rgb(156FFB)" "zone: LEFT level 1: cell 1,1 of 3x3"' -p tuned --cursor 10,10 cell 1 1

"$ZONE" --dry-run --config "$HERE/config.json" -p refine reset
check "refine, first press: the cell" \
    "hyprctl dispatch movecursor 960 540" -p refine --cursor 10,10 cell 2 2
check "refine, second press: sub-cell of that cell" \
    "hyprctl dispatch movecursor 747 420" -p refine --cursor 10,10 cell 1 1
check "refine, third press starts over" \
    "hyprctl dispatch movecursor 1600 900" -p refine --cursor 10,10 cell 3 3

if [ "$FAILED" -eq 0 ]; then
    printf 'all dry-run tests passed\n'
fi
exit "$FAILED"
