/*
 * Split central: when a peripheral answers "key missing" (it lost its bond,
 * e.g. after a settings_reset of that unit only), delete the central's own
 * bond for it. The next connection then pairs from scratch instead of
 * failing encryption forever. Peripheral slots (ble/peripheral_addresses)
 * are separate settings and stay unchanged, so the slot order is kept.
 *
 * Only inside a 30 s window opened by &split_repair (SYS layer). A peripheral's
 * address is public: without the window, any nearby device could spoof it,
 * refuse encryption, make the dongle forget the real bond and pair instead.
 */
#include <zephyr/kernel.h>
#include <zephyr/bluetooth/bluetooth.h>
#include <zephyr/bluetooth/conn.h>
#include <zephyr/logging/log.h>

#include "split_repair.h"

LOG_MODULE_REGISTER(toucan_split_repair, LOG_LEVEL_INF);

#define REPAIR_WINDOW_MS 30000

static bt_addr_le_t stale_addr;
static int64_t window_end; /* k_uptime_get() deadline; 0 = closed */

void toucan_split_repair_open(void) {
    window_end = k_uptime_get() + REPAIR_WINDOW_MS;
    LOG_WRN("Re-pair window open for %d s", REPAIR_WINDOW_MS / 1000);
}

static void unpair_work_fn(struct k_work *work) {
    char addr_str[BT_ADDR_LE_STR_LEN];
    bt_addr_le_to_str(&stale_addr, addr_str, sizeof(addr_str));
    int err = bt_unpair(BT_ID_DEFAULT, &stale_addr);
    LOG_WRN("Peripheral %s lost its keys: deleted our bond (err %d)", addr_str, err);
}

static K_WORK_DEFINE(unpair_work, unpair_work_fn);

static void security_changed(struct bt_conn *conn, bt_security_t level,
                             enum bt_security_err err) {
    struct bt_conn_info info;

    if (err != BT_SECURITY_ERR_PIN_OR_KEY_MISSING || bt_conn_get_info(conn, &info) ||
        info.role != BT_CONN_ROLE_CENTRAL) {
        return;
    }
    if (k_uptime_get() >= window_end) {
        LOG_WRN("Peripheral lost its keys; re-pair refused (window closed: SYS + K)");
        return;
    }
    // Not from the BT callback: bt_unpair disconnects the link.
    bt_addr_le_copy(&stale_addr, bt_conn_get_dst(conn));
    k_work_submit(&unpair_work);
}

BT_CONN_CB_DEFINE(split_repair_conn_cb) = {
    .security_changed = security_changed,
};
