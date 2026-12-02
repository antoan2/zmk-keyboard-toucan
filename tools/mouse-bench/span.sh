#!/bin/sh
# Open the mouse bench as one window that covers every screen (Hyprland).
#
# Usage: ./span.sh [--dry-run] [--browser chromium|firefox|<path>] [--home <monitor>] [--pin <monitor>]
#   --dry-run   print the URL and the commands; start nothing and change nothing
#   --browser   default: chromium (app window, no browser bars)
#   --home      monitor that shows the menu and the instruction bar (default: the focused monitor)
#   --pin       run the single-screen exercises on this monitor only (default: another screen on every trial)
#
# The script reads the monitors with `hyprctl monitors -j`, adds a runtime window rule for its own
# window class (Hyprland >= 0.53 syntax; hyprland.conf is not edited), starts the browser with its own
# profile, then moves and resizes the window to the bounding box of the monitors.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
class=mouse-bench-span
dry=0
browser=chromium
home=
pin=
while [ $# -gt 0 ]; do
  case $1 in
    --dry-run) dry=1 ;;
    --browser) browser=$2; shift ;;
    --home) home=$2; shift ;;
    --pin) pin=$2; shift ;;
    -h|--help) sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done

# Prints: <x> <y> <w> <h> <focused monitor> <layout> <url-encoded bench path>
facts=$(hyprctl monitors -j | python3 -c '
import json, sys, urllib.parse
rects, focused = [], ""
for m in json.load(sys.stdin):
    if m.get("disabled") or m.get("mirrorOf", "none") != "none":
        continue
    w, h = m["width"] / m["scale"], m["height"] / m["scale"]
    if m.get("transform", 0) % 2:
        w, h = h, w
    rects.append((m["name"], m["x"], m["y"], round(w), round(h)))
    if m.get("focused"):
        focused = m["name"]
if not rects:
    sys.exit("No active monitor.")
rects.sort(key=lambda r: (r[1], r[2]))
x0, y0 = min(r[1] for r in rects), min(r[2] for r in rects)
x1, y1 = max(r[1] + r[3] for r in rects), max(r[2] + r[4] for r in rects)
layout = ";".join("%s:%d,%d,%d,%d" % r for r in rects)
print(x0, y0, x1 - x0, y1 - y0, focused or rects[0][0], layout, urllib.parse.quote(sys.argv[1]))
' "$here/index.html")
set -- $facts
bx=$1 by=$2 bw=$3 bh=$4 focused=$5 layout=$6 path=$7
url="file://$path?layout=$layout&home=${home:-$focused}${pin:+&pin=$pin}"

# Hyprland 0.53 rule syntax: "match:<prop> <regex>, <effect> <value>, ...".
# The rule has no `move`: rule coordinates are relative to a monitor. The dispatchers below use desktop coordinates.
rule="match:class ^($class)\$, float on, size $bw $bh, border_size 0, rounding 0, no_shadow on, no_blur on, no_anim on, decorate off, no_max_size on, suppress_event fullscreen maximize"

snap_profile() { # a snap browser can only write below ~/snap/<name>/common
  if [ -d "$HOME/snap/$1/common" ]; then echo "$HOME/snap/$1/common/$class"; else echo "${XDG_CACHE_HOME:-$HOME/.cache}/$class/$1"; fi
}
case $browser in
  chromium|*/chromium|*/chromium-browser)
    [ "$browser" = chromium ] && browser=$(command -v chromium-browser || command -v chromium || true)
    profile=$(snap_profile chromium)
    set -- "$browser" "--class=$class" "--user-data-dir=$profile" --no-first-run --no-default-browser-check "--app=$url" ;;
  firefox|*/firefox)
    [ "$browser" = firefox ] && browser=$(command -v firefox || true)
    profile=$(snap_profile firefox)
    set -- "$browser" --new-instance --profile "$profile" --name "$class" --class "$class" --new-window "$url" ;;
  *) echo "Unknown browser: $browser. Use chromium, firefox, or a path that ends with one of them." >&2; exit 2 ;;
esac
[ -n "$browser" ] || { echo "Browser not found." >&2; exit 2; }

place() { # $1 = window address
  hyprctl dispatch setfloating "address:$1"
  hyprctl dispatch resizewindowpixel "exact $bw $bh,address:$1"
  hyprctl dispatch movewindowpixel "exact $bx $by,address:$1"
}

if [ "$dry" = 1 ]; then
  cat <<TXT
Monitors:     $layout
Bounding box: ${bw}x${bh} at ($bx,$by)
URL:          $url
Commands:
  hyprctl keyword windowrule '$rule'
  mkdir -p '$profile'
  $(printf "'%s' " "$@")
  # then, with the address of the new window from \`hyprctl clients -j\`:
  hyprctl dispatch setfloating address:<address>
  hyprctl dispatch resizewindowpixel 'exact $bw $bh,address:<address>'
  hyprctl dispatch movewindowpixel 'exact $bx $by,address:<address>'
TXT
  exit 0
fi

clients() { # prints "<address> <x> <y> <w> <h>" of the bench window, if it exists
  hyprctl clients -j | python3 -c '
import json, sys
for c in json.load(sys.stdin):
    if sys.argv[1] in (c.get("class"), c.get("initialClass")) or (c["address"] not in sys.argv[2:] and "Mouse bench" in c.get("title", "")):
        print(c["address"], *c["at"], *c["size"])
        break
' "$class" $before
}

before=$(hyprctl clients -j | python3 -c 'import json, sys; print(" ".join(c["address"] for c in json.load(sys.stdin)))')
hyprctl keyword windowrule "$rule" >/dev/null
mkdir -p "$profile"
nohup "$@" >/dev/null 2>&1 &

win=
i=0
while [ $i -lt 60 ] && [ -z "$win" ]; do
  sleep 0.25
  win=$(clients)
  i=$((i + 1))
done
if [ -z "$win" ]; then
  echo "The bench window did not appear within 15 s. Nothing was moved." >&2
  exit 1
fi
place "${win%% *}" >/dev/null
sleep 0.5
set -- $(clients)
if [ "$2 $3 $4 $5" = "$bx $by $bw $bh" ]; then
  echo "Bench window $1: ${bw}x${bh} at ($bx,$by)."
else
  echo "Warning: the window is ${4}x${5} at ($2,$3), expected ${bw}x${bh} at ($bx,$by). The page shows a warning and scales the layout." >&2
  exit 1
fi
