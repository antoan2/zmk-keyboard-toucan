# Local behaviors, built into the ZMK app (this repo is a Zephyr module, see
# zephyr/module.yml). Each source is empty unless the keymap uses its compatible.
target_sources(app PRIVATE src/behaviors/behavior_central_reset.c)

# Maintenance: -DTOUCAN_UNPAIR_ADDR=<address> builds src/unpair_once.c.
if(DEFINED TOUCAN_UNPAIR_ADDR)
  target_sources(app PRIVATE src/unpair_once.c)
  target_compile_definitions(app PRIVATE TOUCAN_UNPAIR_ADDR="${TOUCAN_UNPAIR_ADDR}")
endif()
