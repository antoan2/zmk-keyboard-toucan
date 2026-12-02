#!/bin/sh
# Run the self-test in a headless browser and print the result. It never opens a window.
#
# Usage: tests/run-headless.sh [width,height] [layout] [extra query]
#   tests/run-headless.sh                                  single window, 1600,1000
#   tests/run-headless.sh 5760,1680 'eDP-1:0,600,1920,1080;DP-3:1920,0,1920,1080;DP-4:3840,0,1920,1080'
#   tests/run-headless.sh 5760,1680 '<layout>' 'home=DP-3&pin=DP-4'
# Browser: $HEADLESS_SHELL, or the Playwright chrome-headless-shell if it is installed.
# Do not point it at a regular Chromium with your own profile: a running Chromium would open a tab.
set -eu
here=$(cd "$(dirname "$0")/.." && pwd)
shell=${HEADLESS_SHELL:-$(ls "$HOME"/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell 2>/dev/null | tail -1)}
if [ -z "$shell" ] || [ ! -x "$shell" ]; then
  echo "No headless shell found. Set HEADLESS_SHELL to a chrome-headless-shell binary." >&2
  exit 2
fi
profile=$(mktemp -d)
trap 'rm -rf "$profile"' EXIT
"$shell" --no-sandbox --disable-gpu --user-data-dir="$profile" --window-size="${1:-1600,1000}" \
  --virtual-time-budget=900000 --dump-dom "file://$here/index.html?selftest${2:+&layout=$2}${3:+&$3}" 2>/dev/null |
  python3 -c '
import html, json, re, sys
dom = sys.stdin.read()
m = re.search(r"<pre id=\"selftest-result\">(.*?)</pre>", dom, re.S)
if not m:
    sys.exit("No self-test result in the page.")
r = json.loads(html.unescape(m.group(1)))
for c in r["checks"]:
    print(("ok   " if c["ok"] else "FAIL ") + c["name"] + ("" if c["ok"] else "  " + json.dumps(c.get("detail"))))
for e in r["errors"]:
    print("ERROR " + e)
print("PASS" if r["pass"] else "FAIL", "-", len(r["checks"]), "checks,", len(r.get("levels", [])), "levels")
sys.exit(0 if r["pass"] else 1)
'
