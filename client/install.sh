#!/usr/bin/env bash
# Install the zone client for the current user. No sudo, no package install.
#
#   ./install.sh [--dry-run] [--force]
#
#   --dry-run   print what would be copied, change nothing
#   --force     overwrite an existing config.json and zone-binds.conf
#
# It never edits ~/.config/hypr: it prints the line to add there.
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
BIN_DIR="$HOME/.local/bin"
CONF_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/zone"
DRY_RUN=0
FORCE=0

for ARG in "$@"; do
    case "$ARG" in
        --dry-run) DRY_RUN=1 ;;
        --force) FORCE=1 ;;
        -h | --help) sed -n '2,/^# It never/s/^# \{0,1\}//p' "$0"; exit 0 ;;
        *) printf 'unknown option: %s\n' "$ARG" >&2; exit 2 ;;
    esac
done

run() {
    if [ "$DRY_RUN" -eq 1 ]; then
        printf 'would run: %s\n' "$*"
    else
        "$@"
    fi
}

DONE=wrote
[ "$DRY_RUN" -eq 1 ] && DONE="would write"

# Copy a file, keeping an existing destination unless --force is given.
copy_keep() {
    local src=$1 dst=$2
    if [ -e "$dst" ] && [ "$FORCE" -eq 0 ]; then
        printf 'kept     %s (use --force to replace it)\n' "$dst"
    else
        run install -m 644 "$src" "$dst"
        printf '%s    %s\n' "$DONE" "$dst"
    fi
}

for TOOL in jq hyprctl; do
    command -v "$TOOL" >/dev/null || printf 'warning: %s not found; zone needs it\n' "$TOOL" >&2
done

run mkdir -p "$BIN_DIR" "$CONF_DIR"
run install -m 755 "$HERE/zone.sh" "$BIN_DIR/zone"
printf '%s    %s\n' "$DONE" "$BIN_DIR/zone"
copy_keep "$HERE/config.json" "$CONF_DIR/config.json"
copy_keep "$HERE/zone-binds.conf" "$CONF_DIR/zone-binds.conf"

cat <<MSG

Next steps:
  1. Add this line to ~/.config/hypr/hyprland.conf, then run: hyprctl reload
       source = $CONF_DIR/zone-binds.conf
  2. Check without moving the cursor:
       $BIN_DIR/zone --dry-run -p tog cell 2 2
  3. Tune: open $HERE/config-ui/index.html in a browser, then save the
     exported file as $CONF_DIR/config.json
MSG
