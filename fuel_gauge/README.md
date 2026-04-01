# nPM10xx Fuel Gauge Sample (NCS v3.3.0)

This sample demonstrates the nPM10xx PMIC driver running on NCS v3.3.0 (Zephyr 4.3.x).

## Project structure

```
prj/npm10xx_fuel_gauge/     <- This application
C:\ncs\v3.3.0\npm10xx\     <- npm10xx Zephyr module (drivers + headers + DTS bindings)
```

## Building

Use the nRF Connect SDK toolchain (west build):

```bash
west build -b <your_board> C:\ncs\v3.3.0\prj\npm10xx_fuel_gauge
```

The `ZEPHYR_EXTRA_MODULES` is set automatically in `CMakeLists.txt` to load the npm10xx
module from `C:/ncs/v3.3.0/npm10xx`.

## Hardware configuration

Before building, edit the following files to match your hardware:

### `i2c_config.dtsi`
- Change `i2c21` to the correct I2C instance on your SoC
- Update `TWIM_SDA` / `TWIM_SCL` pin assignments

### `pmic_interrupt.dtsi`
- `pmic-int-gpio-config`: PMIC GPIO index (0–2) and flags
- `host-int-gpios`: host MCU GPIO pin connected to PMIC IRQ output

### `app.overlay`
- `term-voltage-microvolt`: battery termination voltage
- `charge-current-microamp`: charge current
- `thermistor-beta`: NTC thermistor beta value (default 3434)
- Optionally add `vbus-limit-microamp` / `vbusdpm-microvolt`

## Battery model

Two battery models are included:

| File | Description |
|------|-------------|
| `src/battery_model.inc` | Generic 3-temperature example model |
| `src/battery_model_20mAh.inc` | LP18l917 20 mAh specific model |

Select via `CONFIG_APP_BATTERY_MODEL_FILENAME` in `prj.conf` or menuconfig:
```
CONFIG_APP_BATTERY_MODEL_FILENAME="battery_model_20mAh.inc"
```

## npm10xx Module API

The npm10xx module provides the following drivers:

| Driver | Kconfig | DT compatible |
|--------|---------|---------------|
| MFD (parent) | `CONFIG_MFD_NPM10XX` | `nordic,npm10xx` |
| Charger | `CONFIG_CHARGER_NPM10XX` | `nordic,npm10xx-charger` |
| Regulator (BUCK/LDO/LDSW) | `CONFIG_REGULATOR_NPM10XX` | `nordic,npm10xx-regulator` |
| ADC/Sensor | `CONFIG_NPM10XX_ADC` | `nordic,npm10xx-adc` |

Public headers are in `C:\ncs\v3.3.0\npm10xx\include\zephyr\drivers\`.

## Notes

- nPM1012 I2C address: `0x6A`
- The npm10xx module is auto-discovered via `ZEPHYR_EXTRA_MODULES` — no changes to
  NCS/Zephyr core files are needed.
- `nrf_fuel_gauge` library is provided by the existing `nrfxlib` in NCS v3.3.0.
