#!/usr/bin/env bash
# zone - teleport the cursor on Hyprland.
#
# The keyboard's mouse mode sends Hyper chords (Ctrl+Alt+Shift+Super + key);
# Hyprland binds them to this script (see zone-binds.conf and docs/mouse.md).
#
#   zone [options] screen <n>        focus monitor n and centre the cursor on it
#   zone [options] cell <col> <row>  move the cursor to the centre of a grid cell
#   zone [options] reset             forget the pending refinement step
#   zone [options] show              print the effective settings of the profile
#
# Options:
#   -n, --dry-run        print the hyprctl commands instead of running them
#   -p, --profile NAME   settings profile from the config file (default: its
#                        "default_profile")
#   -c, --config FILE    config file (default: $ZONE_CONFIG, else
#                        ~/.config/zone/config.json; built-in defaults if absent)
#   --monitors FILE      read `hyprctl monitors -j` output from FILE (tests)
#   --cursor X,Y         use this cursor position instead of `hyprctl cursorpos`
#   --window FILE        read `hyprctl activewindow -j` output from FILE (tests)
#
# Dependencies: bash, jq, hyprctl.
set -euo pipefail

PROG=zone
DRY_RUN=0
PROFILE=""
CONFIG="${ZONE_CONFIG:-${XDG_CONFIG_HOME:-$HOME/.config}/zone/config.json}"
MONITORS_FILE=""
WINDOW_FILE=""
CURSOR=""

# Defaults of one profile. A profile in the config file overrides them key by key.
PROFILE_DEFAULTS='{
  "mode": "grid",
  "area": "cursor-monitor",
  "grid": {"cols": 3, "rows": 3},
  "refine": {"cols": 3, "rows": 3, "levels": 2, "timeout_ms": 1500},
  "exclude_reserved": true,
  "margin": 0,
  "offset": {"x": 0, "y": 0},
  "marker": {"type": "none", "ms": 500, "px": 14}
}'

die() {
    printf '%s: %s\n' "$PROG" "$*" >&2
    exit 1
}

usage() {
    sed -n '2,/^# Dependencies/s/^# \{0,1\}//p' "$0"
}

# Run hyprctl, or print the command in dry-run mode.
hypr() {
    if [ "$DRY_RUN" -eq 1 ]; then
        local arg line=hyprctl
        for arg in "$@"; do
            case "$arg" in
                *[!A-Za-z0-9_.:=,/-]*) line="$line \"$arg\"" ;;
                *) line="$line $arg" ;;
            esac
        done
        printf '%s\n' "$line"
    else
        hyprctl "$@" >/dev/null
    fi
}

is_uint() {
    case "$1" in
        '' | *[!0-9]*) return 1 ;;
        *) return 0 ;;
    esac
}

while [ $# -gt 0 ]; do
    case "$1" in
        -n | --dry-run) DRY_RUN=1 ;;
        -p | --profile) PROFILE="${2:?missing profile name}"; shift ;;
        -c | --config) CONFIG="${2:?missing config path}"; shift ;;
        --monitors) MONITORS_FILE="${2:?missing file}"; shift ;;
        --window) WINDOW_FILE="${2:?missing file}"; shift ;;
        --cursor) CURSOR="${2:?missing X,Y}"; shift ;;
        -h | --help) usage; exit 0 ;;
        -*) die "unknown option: $1" ;;
        *) break ;;
    esac
    shift
done

ACTION="${1:-}"
[ -n "$ACTION" ] || { usage >&2; exit 2; }
shift
A=0
B=0
case "$ACTION" in
    screen)
        [ $# -eq 1 ] && is_uint "$1" && [ "$1" -ge 1 ] || die "usage: $PROG screen <n>"
        A=$1
        ;;
    cell)
        [ $# -eq 2 ] && is_uint "$1" && is_uint "$2" && [ "$1" -ge 1 ] && [ "$2" -ge 1 ] ||
            die "usage: $PROG cell <col> <row>"
        A=$1
        B=$2
        ;;
    reset | show)
        [ $# -eq 0 ] || die "usage: $PROG $ACTION"
        ;;
    *) die "unknown command: $ACTION" ;;
esac

command -v jq >/dev/null || die "jq is required"

# ---- Config ----------------------------------------------------------------
if [ -r "$CONFIG" ]; then
    CONFIG_JSON=$(jq -c . "$CONFIG") || die "invalid JSON in $CONFIG"
else
    CONFIG_JSON='{}'
fi

SETTINGS=$(jq -c -n \
    --argjson file "$CONFIG_JSON" \
    --argjson defaults "$PROFILE_DEFAULTS" \
    --arg profile "$PROFILE" '
    ($profile | if . == "" then ($file.default_profile // "default") else . end) as $name
    | if ($profile != "") and (($file.profiles // {}) | has($name) | not) then
        error("no profile \"\($name)\" in the config file")
      else . end
    | ($defaults * (($file.profiles // {})[$name] // {})) as $p
    | if (["grid", "refine"] | index($p.mode)) == null then
        error("mode must be grid or refine, got \($p.mode)")
      elif (["cursor-monitor", "focused-monitor", "window"] | index($p.area)) == null then
        error("area must be cursor-monitor, focused-monitor or window, got \($p.area)")
      elif (["none", "wiggle", "notify"] | index($p.marker.type)) == null then
        error("marker.type must be none, wiggle or notify, got \($p.marker.type)")
      elif ([$p.grid.cols, $p.grid.rows, $p.refine.cols, $p.refine.rows, $p.refine.levels]
            | all(. >= 1)) | not then
        error("grid and refine sizes must be >= 1")
      else . end
    | $p + {profile: $name, monitor_order: ($file.monitor_order // [])}
    ') || die "bad configuration ($CONFIG)"

PROFILE=$(jq -r .profile <<<"$SETTINGS")

STATE_DIR="${XDG_RUNTIME_DIR:-/tmp}/zone"
STATE_FILE="$STATE_DIR/state-$PROFILE.json"
# Dry runs keep their own state, so they never disturb a real refinement.
[ "$DRY_RUN" -eq 1 ] && STATE_FILE="$STATE_FILE.dry"

case "$ACTION" in
    show)
        jq . <<<"$SETTINGS"
        exit 0
        ;;
    reset)
        rm -f "$STATE_FILE"
        exit 0
        ;;
esac

# ---- Read-only Hyprland state ------------------------------------------------
if [ -n "$MONITORS_FILE" ]; then
    MONITORS=$(jq -c . "$MONITORS_FILE") || die "invalid JSON in $MONITORS_FILE"
else
    MONITORS=$(hyprctl monitors -j) || die "hyprctl monitors failed (is Hyprland running?)"
fi

if [ -z "$CURSOR" ]; then
    if [ -n "$MONITORS_FILE" ]; then
        CURSOR="0,0"
    else
        CURSOR=$(hyprctl cursorpos) || die "hyprctl cursorpos failed"
    fi
fi
CURSOR_X=${CURSOR%%,*}
CURSOR_Y=${CURSOR##*,}
CURSOR_X=${CURSOR_X// /}
CURSOR_Y=${CURSOR_Y// /}
case "$CURSOR_X$CURSOR_Y" in
    *[!0-9-]* | '') die "bad cursor position: $CURSOR" ;;
esac

WINDOW='null'
if [ "$ACTION" = cell ] && [ "$(jq -r .area <<<"$SETTINGS")" = window ]; then
    if [ -n "$WINDOW_FILE" ]; then
        WINDOW=$(jq -c . "$WINDOW_FILE") || die "invalid JSON in $WINDOW_FILE"
    elif [ -z "$MONITORS_FILE" ]; then
        WINDOW=$(hyprctl activewindow -j) || WINDOW='null'
    fi
fi

STATE='null'
if [ -r "$STATE_FILE" ]; then
    STATE=$(jq -c . "$STATE_FILE" 2>/dev/null) || STATE='null'
fi

NOW=$(date +%s%3N)

# ---- Geometry ------------------------------------------------------------------
# Output: one TSV line "status x y focus description", then the new state (JSON).
RESULT=$(jq -r -n \
    --argjson s "$SETTINGS" \
    --argjson mons "$MONITORS" \
    --argjson win "$WINDOW" \
    --argjson state "$STATE" \
    --argjson now "$NOW" \
    --argjson cx "$CURSOR_X" \
    --argjson cy "$CURSOR_Y" \
    --arg action "$ACTION" \
    --argjson a "$A" \
    --argjson b "$B" '
    # Monitor rectangle in layout (logical) pixels: size / scale, swapped
    # when the output is rotated by 90 or 270 degrees.
    def logical:
        . as $m
        | (if (($m.transform // 0) % 2) == 1 then [$m.height, $m.width]
           else [$m.width, $m.height] end) as $size
        | {name: $m.name, x: $m.x, y: $m.y,
           w: ($size[0] / ($m.scale // 1)), h: ($size[1] / ($m.scale // 1)),
           reserved: ($m.reserved // [0, 0, 0, 0]), focused: ($m.focused // false)};
    # reserved = [left, top, right, bottom], the space taken by bars.
    def usable:
        if $s.exclude_reserved then
            {name, x: (.x + .reserved[0]), y: (.y + .reserved[1]),
             w: (.w - .reserved[0] - .reserved[2]), h: (.h - .reserved[1] - .reserved[3])}
        else {name, x, y, w, h} end;
    def shrink:
        ($s.margin // 0) as $m
        | {name, x: (.x + $m), y: (.y + $m),
           w: ([.w - 2 * $m, 1] | max), h: ([.h - 2 * $m, 1] | max)};
    def contains($x; $y): $x >= .x and $x < (.x + .w) and $y >= .y and $y < (.y + .h);
    def out($status; $x; $y; $focus; $desc; $newstate):
        ([$status, ($x | round), ($y | round), $focus, $desc] | @tsv), ($newstate | tojson);

    ($mons | map(select((.disabled // false) | not) | logical)) as $all
    | if ($all | length) == 0 then error("no active monitor") else . end
    # Screen numbers: monitor_order first, then the others left to right.
    | ([$s.monitor_order[] as $n | $all[] | select(.name == $n)]) as $named
    | ($named + ($all | map(select(.name as $n | ($s.monitor_order | index($n)) == null))
                 | sort_by(.x, .y))) as $ordered
    | ([$all[] | select(contains($cx; $cy))][0]
       // [$all[] | select(.focused)][0]
       // $all[0]) as $under_cursor
    | ([$all[] | select(.focused)][0] // $under_cursor) as $focused

    | if $action == "screen" then
        if $a > ($ordered | length) then
            out("skip"; 0; 0; "-"; "no screen \($a): \($ordered | length) monitor(s)"; null)
        else
            ($ordered[$a - 1] | usable) as $r
            | out("ok"; $r.x + $r.w / 2 + $s.offset.x; $r.y + $r.h / 2 + $s.offset.y;
                  $r.name; "screen \($a) = \($r.name)"; null)
        end
      else
        ($s.mode == "refine" and $state != null
         and (($now - ($state.t // 0)) <= $s.refine.timeout_ms)
         and (($state.level // 99) < $s.refine.levels)) as $refining
        | (if $refining then
               {rect: $state.rect, cols: $s.refine.cols, rows: $s.refine.rows,
                level: ($state.level + 1), where: ($state.where // "cell")}
           else
               (if $s.area == "window" and ($win | type) == "object" and ($win.size // null) != null
                then {name: "window", x: $win.at[0], y: $win.at[1], w: $win.size[0], h: $win.size[1]}
                elif $s.area == "focused-monitor" then ($focused | usable)
                else ($under_cursor | usable) end
                | shrink) as $base
               | {rect: $base, cols: $s.grid.cols, rows: $s.grid.rows, level: 1, where: $base.name}
           end) as $g
        | if $a > $g.cols or $b > $g.rows then
            out("skip"; 0; 0; "-";
                "cell \($a),\($b) is outside the \($g.cols)x\($g.rows) grid"; $state)
          else
            ($g.rect.w / $g.cols) as $cw
            | ($g.rect.h / $g.rows) as $ch
            | {x: ($g.rect.x + ($a - 1) * $cw), y: ($g.rect.y + ($b - 1) * $ch), w: $cw, h: $ch} as $cell
            | out("ok"; $cell.x + $cw / 2 + $s.offset.x; $cell.y + $ch / 2 + $s.offset.y; "-";
                  "\($g.where) level \($g.level): cell \($a),\($b) of \($g.cols)x\($g.rows)";
                  (if $s.mode == "refine"
                   then {t: $now, level: $g.level, rect: $cell, where: $g.where}
                   else null end))
          end
      end
    ') || die "could not compute the target"

{
    IFS=$'\t' read -r STATUS X Y FOCUS DESC
    read -r NEW_STATE
} <<<"$RESULT"

if [ "$STATUS" != ok ]; then
    printf '%s: %s\n' "$PROG" "$DESC" >&2
    exit 0
fi
[ "$DRY_RUN" -eq 1 ] && printf '# %s [%s] -> %s,%s\n' "$DESC" "$PROFILE" "$X" "$Y"

# ---- Act -----------------------------------------------------------------------
if [ "$FOCUS" != "-" ]; then
    hypr --batch "dispatch focusmonitor $FOCUS ; dispatch movecursor $X $Y"
else
    hypr dispatch movecursor "$X" "$Y"
fi

if [ "$NEW_STATE" = null ]; then
    rm -f "$STATE_FILE"
else
    mkdir -p "$STATE_DIR"
    printf '%s\n' "$NEW_STATE" >"$STATE_FILE"
fi

# ---- Optional marker -------------------------------------------------------------
read -r MARKER MARKER_MS MARKER_PX < <(jq -r '.marker | "\(.type) \(.ms) \(.px)"' <<<"$SETTINGS")
case "$MARKER" in
    wiggle)
        # Draw a small square around the target with the cursor itself, then
        # come back: no window, no overlay.
        STEP=$(awk -v ms="$MARKER_MS" 'BEGIN { printf "%.3f", ms / 9000 }')
        for D in "1 0" "1 1" "0 1" "-1 1" "-1 0" "-1 -1" "0 -1" "1 -1" "0 0"; do
            read -r DX DY <<<"$D"
            hypr dispatch movecursor "$((X + DX * MARKER_PX))" "$((Y + DY * MARKER_PX))"
            if [ "$DRY_RUN" -eq 1 ]; then
                printf 'sleep %s\n' "$STEP"
            else
                sleep "$STEP"
            fi
        done
        ;;
    notify)
        hypr notify 1 "$MARKER_MS" "rgb(156FFB)" "zone: $DESC"
        ;;
esac
