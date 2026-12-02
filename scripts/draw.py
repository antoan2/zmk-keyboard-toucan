#!/usr/bin/env python3
from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

TARGET_BOARDS = ("toucan",)

BOARD_LAYOUTS = {
    "toucan": {
        "qmk_info_json": "keymap-drawer/toucan_5col.json",
        "layout_name": "Default Layout",
    }
}
# The board has 6 columns per half, but this unit has no switches on the outer
# columns. Their key positions are dropped from the drawing, and the remaining
# positions are renumbered to match the 36-key layout above. The 6 pedal keys
# (firmware positions 42-47) follow as a seventh row.
DROPPED_KEY_POSITIONS = {
    "toucan": {0, 11, 12, 23, 24, 35},
}
# Keys held to reach each layer, by firmware key position, labelled with the
# layer they hold. keymap-drawer only detects some of them on its own: it misses
# the NUM and SYM thumbs (custom hold-taps whose tap is not &kp) and the second
# key of a conditional layer such as SYS.
HELD_KEYS = {
    "toucan": {
        "nav": {39: "NAV", 45: "NAV"},
        "sym": {38: "SYM"},
        "num": {37: "NUM"},
        "sys": {38: "SYM", 39: "NAV"},
        # Mouse modes: "mouse" is toggled (pedal 47), "hold" is held (pedal 46).
        "mouse tele": {43: "TELE"},
        "hold": {46: "HOLD"},
        "hold tele": {43: "TELE", 46: "HOLD"},
        "mouse win": {42: "WIN"},
    },
}
# Layers left out of the drawing: trackpad speed layers and the phantom
# "prec" layers of the mouse modes. They hold no key worth reading.
HIDDEN_LAYERS = {"touch", "prec", "ultra", "mouse prec", "hold prec"}
# Separately drawn combos shown first, in this order (the rest keep theirs).
FIRST_COMBOS = ["CAPS", "NUM WORD"]
# Opinionated combo display layout:
# - key = virtual layer name
# - value = list of combo labels (the combo "k" value in generated YAML)
# Any combo not listed here is kept on the base layer (i.e. no forced virtual layer).
COMBOS_BY_DISPLAY_LAYER = {
    "Combos/Symbols": [
        "~",
        "@",
        "#",
        "$",
        "%",
        "^",
        "&",
        "*",
        "?",
        "!",
        "_",
        "+",
        "-",
        "=",
        "(",
        ")",
        "[",
        "}",
        "{",
        "]",
        "()",
        "[]",
        "{}",
        "'",
        '"',
        "`",
        "<",
        ">",
        "->",
        "|",
        "\\",
        "/",
        ":",
        ";",
    ],
    "Combos/Edit": [
        "↹",
        "␣",
        "ENTER",
        "Ctl+ENTER",
        "Sft+ENTER",
        "Esc",
        "Cut",
        "Copy",
        "Paste",
        "Plain Paste",
        ":w",
        ":wq",
    ],
}


def ensure_pyyaml():
    try:
        import yaml  # type: ignore
    except Exception as exc:  # pragma: no cover
        raise SystemExit(
            "PyYAML is required. Install with: pip install pyyaml"
        ) from exc
    return yaml


def run(
    cmd: list[str], *, capture: bool = False, cwd: Path | None = None
) -> str | None:
    try:
        if capture:
            result = subprocess.run(
                cmd,
                check=True,
                text=True,
                capture_output=True,
                cwd=str(cwd) if cwd else None,
            )
            return result.stdout
        subprocess.run(cmd, check=True, cwd=str(cwd) if cwd else None)
        return None
    except subprocess.CalledProcessError as exc:
        print("[ERROR] Command failed:")
        print(f"  {' '.join(cmd)}")
        if exc.stdout:
            print("[ERROR] stdout:")
            print(exc.stdout.rstrip())
        if exc.stderr:
            print("[ERROR] stderr:")
            print(exc.stderr.rstrip())
        raise SystemExit(exc.returncode)


def build_combo_lookup() -> dict[str, str]:
    lookup: dict[str, str] = {}
    duplicates: set[str] = set()
    for layer_name, combo_labels in COMBOS_BY_DISPLAY_LAYER.items():
        for label in combo_labels:
            norm = str(label).strip()
            if norm in lookup and lookup[norm] != layer_name:
                duplicates.add(norm)
            lookup[norm] = layer_name

    if duplicates:
        print("[WARN] Duplicate combo labels assigned to multiple virtual layers:")
        for label in sorted(duplicates):
            print(f"  - {label}")
    return lookup


def find_keymap_cli() -> list[str]:
    env_keymap = Path(sys.executable).parent / "keymap"
    if env_keymap.exists():
        print(f"[INFO] Using keymap CLI from Python env: {env_keymap}")
        return [str(env_keymap)]

    keymap_bin = shutil.which("keymap")
    if keymap_bin:
        return [keymap_bin]

    raise SystemExit(
        "[ERROR] 'keymap' command not found in PATH.\n"
        "Install keymap-drawer in the active environment, then retry."
    )


def drop_key_positions(data: dict, dropped: set[int]) -> None:
    for name, rows in (data.get("layers") or {}).items():
        flat = [key for row in rows for key in row] if rows and isinstance(rows[0], list) else rows
        data["layers"][name] = [key for i, key in enumerate(flat) if i not in dropped]

    for combo in data.get("combos", []) or []:
        combo["p"] = [p - sum(d < p for d in dropped) for p in combo["p"] if p not in dropped]


def mark_held_keys(data: dict, held: dict[str, dict[int, str]]) -> None:
    layers = data.get("layers") or {}
    for name, keys in held.items():
        rows = layers.get(name)
        if not rows:
            continue
        flat = [key for row in rows for key in row] if isinstance(rows[0], list) else rows
        for pos, label in keys.items():
            flat[pos] = {"t": label, "type": "held"}
        layers[name] = flat


def transform_yaml(
    yaml_path: Path,
    yaml_module,
    combo_lookup: dict[str, str],
    layout: dict[str, str] | None = None,
    dropped: set[int] | None = None,
    held: dict[str, dict[int, str]] | None = None,
) -> None:
    data = yaml_module.safe_load(yaml_path.read_text(encoding="utf-8")) or {}
    combos = data.get("combos", []) or []
    if not isinstance(combos, list):
        combos = []

    if layout:
        data["layout"] = layout

    # Firmware positions: mark held keys before dropping the unused columns.
    if held:
        mark_held_keys(data, held)

    if dropped:
        drop_key_positions(data, dropped)

    for name in HIDDEN_LAYERS:
        (data.get("layers") or {}).pop(name, None)

    rank = {label: i for i, label in enumerate(FIRST_COMBOS)}
    combos.sort(key=lambda c: rank.get(str(c.get("k", "")).strip(), len(rank)))
    data["combos"] = combos

    unmatched: list[str] = []
    matched_count = 0

    for combo in combos:
        if not isinstance(combo, dict):
            continue

        label = str(combo.get("k", "")).strip()
        layer_name = combo_lookup.get(label)
        if layer_name:
            combo["l"] = [layer_name]
            matched_count += 1
        else:
            combo.pop("l", None)
            if label:
                unmatched.append(label)

    yaml_path.write_text(
        yaml_module.safe_dump(data, sort_keys=False, allow_unicode=True),
        encoding="utf-8",
    )

    unique_unmatched = sorted(set(unmatched))
    print(
        f"[INFO] {yaml_path.name}: {matched_count}/{len(combos)} combos mapped to virtual layers"
    )
    if unique_unmatched:
        print(f"[WARN] {yaml_path.name}: combos left on base layer (not matched):")
        for label in unique_unmatched:
            print(f"  - {label}")


def draw_one(
    root: Path,
    board: str,
    yaml_module,
    combo_lookup: dict[str, str],
    keymap_cli: list[str],
) -> None:
    config_file = root / "keymap-drawer" / "config.yaml"
    out_dir = root / "keymap-drawer"
    keymap_file = root / "config" / f"{board}.keymap"
    yaml_file = out_dir / f"{board}.yaml"
    svg_file = out_dir / f"{board}.svg"
    layout = BOARD_LAYOUTS.get(board)

    if not keymap_file.exists():
        print(f"Skipping {board}: {keymap_file} not found")
        return

    virtual_layers = list(COMBOS_BY_DISPLAY_LAYER.keys())
    print(f"[INFO] Parsing {board} with virtual layers: {', '.join(virtual_layers)}")

    parse_cmd = keymap_cli + [
        "-c",
        str(config_file),
        "parse",
    ]

    parsed = run(
        parse_cmd
        + [
            "-c",
            "10",
            "-z",
            str(keymap_file),
            "--virtual-layers",
        ]
        + virtual_layers,
        capture=True,
        cwd=root,
    )
    yaml_file.write_text(parsed or "", encoding="utf-8")

    transform_yaml(
        yaml_file,
        yaml_module,
        combo_lookup,
        layout,
        DROPPED_KEY_POSITIONS.get(board),
        HELD_KEYS.get(board),
    )

    drawn = run(
        keymap_cli
        + [
            "-c",
            str(config_file),
            "draw",
            str(yaml_file),
        ],
        capture=True,
        cwd=root,
    )
    svg_file.write_text(drawn or "", encoding="utf-8")
    print(f"[OK] Generated {svg_file}")


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    config_file = root / "keymap-drawer" / "config.yaml"
    if not config_file.exists():
        print(f"Missing keymap drawer config: {config_file}", file=sys.stderr)
        return 1

    yaml_module = ensure_pyyaml()
    combo_lookup = build_combo_lookup()
    keymap_cli = find_keymap_cli()

    print(
        "[INFO] Running opinionated draw (no args): all boards, grouped virtual layers"
    )
    for board in TARGET_BOARDS:
        draw_one(root, board, yaml_module, combo_lookup, keymap_cli)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
