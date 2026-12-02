# Local behaviors, built into the ZMK app (this repo is a Zephyr module, see
# zephyr/module.yml). Each source is empty unless the keymap uses its compatible.
target_sources(app PRIVATE src/behaviors/behavior_central_reset.c)
target_sources(app PRIVATE src/behaviors/behavior_split_repair.c)

# Split central only: re-pair a peripheral that lost its keys.
if(CONFIG_ZMK_SPLIT_ROLE_CENTRAL)
  target_sources(app PRIVATE src/split_repair.c)
endif()
