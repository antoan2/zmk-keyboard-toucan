/*
 * Maintenance build only (see build.yaml, toucan_dongle_unpair): 3 s after
 * boot, delete the bond of one peripheral so it pairs again from scratch.
 * Use it when a peripheral lost its keys (settings_reset) but the dongle kept
 * its own: encryption then fails with "key missing" (err 2) forever.
 * Flash the normal dongle firmware afterwards.
 */
#include <zephyr/init.h>
#include <zephyr/kernel.h>
#include <zephyr/bluetooth/bluetooth.h>
#include <zephyr/bluetooth/addr.h>
#include <zephyr/logging/log.h>

LOG_MODULE_REGISTER(toucan_unpair, LOG_LEVEL_INF);

static void unpair_work_fn(struct k_work *work) {
    bt_addr_le_t addr;
    int err = bt_addr_le_from_str(TOUCAN_UNPAIR_ADDR, "random", &addr);
    if (err) {
        LOG_ERR("Bad address %s (%d)", TOUCAN_UNPAIR_ADDR, err);
        return;
    }
    err = bt_unpair(BT_ID_DEFAULT, &addr);
    LOG_WRN("Unpaired %s (err %d)", TOUCAN_UNPAIR_ADDR, err);
}

static K_WORK_DELAYABLE_DEFINE(unpair_work, unpair_work_fn);

static int unpair_init(void) {
    k_work_schedule(&unpair_work, K_SECONDS(3));
    return 0;
}

SYS_INIT(unpair_init, APPLICATION, 99);
