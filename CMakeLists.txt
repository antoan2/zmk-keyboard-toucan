# Local behaviors, built into the ZMK app (this repo is a Zephyr module, see
# zephyr/module.yml). Each source is empty unless the keymap uses its compatible.
target_sources(app PRIVATE src/behaviors/behavior_central_reset.c)
