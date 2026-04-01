/*
 * Copyright (c) 2026 Nordic Semiconductor ASA
 * SPDX-License-Identifier: LicenseRef-Nordic-5-Clause
 */

#include <zephyr/device.h>
#include <zephyr/drivers/charger.h>
#include <zephyr/drivers/mfd/npm10xx.h>
#include <zephyr/drivers/sensor.h>
#include <zephyr/logging/log.h>
#include "fuel_gauge.h"

LOG_MODULE_REGISTER(main, CONFIG_LOG_DEFAULT_LEVEL);

#define SLEEP_TIME_MS 1000

static const struct device *pmic = DEVICE_DT_GET_ONE(nordic_npm10xx);
static const struct device *charger = DEVICE_DT_GET_ONE(nordic_npm10xx_charger);
static const struct device *adc = DEVICE_DT_GET_ONE(nordic_npm10xx_adc);
static bool vbus_connected;

static void event_handler(const struct device *mfd, struct mfd_npm10xx_event_callback *cb,
			  uint64_t events)
{
	if (events & NPM10XX_EVENT_VBUSPRESENTPE) {
		LOG_INF("Vbus connected");
		vbus_connected = true;
	}

	if (events & NPM10XX_EVENT_VBUSPRESENTNE) {
		LOG_INF("Vbus removed");
		vbus_connected = false;
	}
}

int main(void)
{
	int err;
	union charger_propval chgr_prop;
	struct sensor_value current_lim = { .val2 = CONFIG_APP_BATTERY_CURRENT_FULL_SCALE_MA * 1000 };

	if (!device_is_ready(pmic)) {
		LOG_ERR("Pmic device not ready");
		return -ENODEV;
	}

	if (!device_is_ready(charger)) {
		LOG_ERR("Charger device not ready");
		return -ENODEV;
	}

	if (!device_is_ready(adc)) {
		LOG_ERR("ADC device not ready");
		return -ENODEV;
	}

	err = fuel_gauge_init(adc, charger);
	if (err < 0) {
		LOG_ERR("Could not initialise fuel gauge (err %d)", err);
		return err;
	}

	static struct mfd_npm10xx_event_callback event_cb = {
		.event_mask = NPM10XX_EVENT_VBUSPRESENTPE | NPM10XX_EVENT_VBUSPRESENTNE,
		.handler = event_handler,
	};

	err = mfd_npm10xx_manage_callback(pmic, &event_cb, true);
	if (err) {
		LOG_ERR("Failed to add pmic callback (err %d)", err);
		return err;
	}

	err = sensor_attr_set(adc, SENSOR_CHAN_GAUGE_AVG_CURRENT, SENSOR_ATTR_FULL_SCALE,
			      &current_lim);
	if (err) {
		LOG_ERR("Failed to change current full scale (err %d)", err);
		return err;
	}

	err = charger_get_prop(charger, CHARGER_PROP_ONLINE, &chgr_prop);
	if (err) {
		LOG_ERR("Failed to get VBUS status (err %d)", err);
		return err;
	}

	vbus_connected = chgr_prop.online == CHARGER_ONLINE_FIXED;

	LOG_INF("PMIC device ok");

	while (1) {
		fuel_gauge_update(adc, charger, vbus_connected);
		k_msleep(SLEEP_TIME_MS);
	}
}
