# nPM10xx Driver Porting to NCS v3.3.0-preview3

This repository contains the **nPM10xx PMIC driver** ported from the standalone
`npm10xx-zephyr` SDK to **Nordic nRF Connect SDK (NCS) v3.3.0-preview3** (Zephyr 4.3.99),
along with a working **Fuel Gauge sample application** tested on the
`nrf54lm20dk/nrf54lm20b/cpuapp` board.

> **Status:** Tested and building successfully on NCS v3.3.0-preview3.

---

## Repository Structure

```
NPM10_porting/
├── npm10xx/            # nPM10xx Zephyr extra module (drivers + DTS bindings + headers)
│   ├── drivers/
│   │   ├── charger/    # Charger driver (nordic,npm10xx-charger)
│   │   ├── mfd/        # MFD parent driver (nordic,npm10xx)
│   │   ├── regulator/  # Regulator driver (nordic,npm10xx-regulator)
│   │   └── sensor/nordic/npm10xx_adc/  # ADC sensor driver (nordic,npm10xx-adc)
│   ├── dts/bindings/   # DTS binding YAML files for all sub-devices
│   ├── include/        # Public API headers
│   └── zephyr/
│       └── module.yml  # Zephyr module registration
└── fuel_gauge/         # Fuel Gauge sample application
    ├── CMakeLists.txt
    ├── prj.conf
    ├── app.overlay     # PMIC DTS configuration (I2C + charger parameters)
    ├── i2c_config.dtsi # I2C instance and pin assignment (adapt to your hardware)
    ├── pmic_interrupt.dtsi  # PMIC IRQ GPIO configuration (adapt to your hardware)
    └── src/
        ├── main.c
        ├── fuel_gauge.c / .h
        ├── battery_model.inc        # Generic 3-temperature battery model
        └── battery_model_20mAh.inc  # LP18l917 20 mAh specific model
```

---

## Prerequisites

| Component | Version |
|-----------|---------|
| nRF Connect SDK | v3.3.0-preview3 |
| Zephyr (bundled) | 4.3.99 |
| nrfxlib (bundled) | NCS v3.3.0 built-in — includes `nrf_fuel_gauge` |
| west | ≥ 1.4.0 |

---

## Getting Started

### 1. Clone this repository

```bash
git clone https://github.com/Davidduan1987/NPM10_porting.git
cd NPM10_porting
git checkout npm10_porting
```

### 2. Adapt hardware configuration

Edit the following files in `fuel_gauge/` before building:

**`i2c_config.dtsi`** — I2C instance and pins:
```dts
/* Change i2c21 to your board's I2C instance */
pmic_i2c: &i2c21 {
    pinctrl-0 = <&i2c21_default>;
    /* Update TWIM_SDA / TWIM_SCL to your GPIO port/pin */
};
```

**`pmic_interrupt.dtsi`** — PMIC IRQ GPIO:
```dts
/* Update gpio0 pin 4 to the GPIO connected to PMIC IRQ output */
host-int-gpios = <&gpio0 4 (GPIO_ACTIVE_LOW | GPIO_PULL_UP)>;
```

**`app.overlay`** — charge parameters:
```dts
term-voltage-microvolt = <4200000>;     /* battery termination voltage */
charge-current-microamp = <10000>;      /* charge current */
thermistor-beta = <3434>;               /* NTC beta value */
```

### 3. Build

Using the nRF Connect VS Code extension:
- Add a new build configuration, select target board
- Set Application path to `fuel_gauge/`
- Click **Build**

Using `west` on the command line:
```bash
# Activate the NCS virtual environment first
source .venv/bin/activate   # Linux/macOS
# or on Windows PowerShell:
.\.venv\Scripts\Activate.ps1

west build -b nrf54lm20dk/nrf54lm20b/cpuapp fuel_gauge
west flash
```

---

## How It Works

The `npm10xx/` directory is a **Zephyr extra module** — it adds drivers, DTS bindings,
and headers without modifying any NCS core files. The `fuel_gauge/CMakeLists.txt`
registers it automatically via `ZEPHYR_EXTRA_MODULES` using a relative path:

```cmake
list(APPEND ZEPHYR_EXTRA_MODULES "${CMAKE_CURRENT_SOURCE_DIR}/../npm10xx")
```

This means you can clone this repo anywhere on your machine; as long as NCS v3.3.0
is installed and `ZEPHYR_BASE` is set, the build will find everything it needs.

---

## Driver Components

| Driver | Kconfig symbol | DT compatible | Header |
|--------|---------------|---------------|--------|
| MFD (parent) | `CONFIG_MFD_NPM10XX` | `nordic,npm10xx` | `drivers/mfd/npm10xx.h` |
| Charger | `CONFIG_CHARGER_NPM10XX` | `nordic,npm10xx-charger` | `drivers/charger/npm10xx.h` |
| Regulator | `CONFIG_REGULATOR_NPM10XX` | `nordic,npm10xx-regulator` | `dt-bindings/regulator/npm10xx.h` |
| ADC sensor | `CONFIG_NPM10XX_ADC` | `nordic,npm10xx-adc` | `drivers/sensor/npm10xx.h` |

---

## Known Porting Notes

1. **`zephyr/module.yml` — `cmake: .`** (not `cmake: CMakeLists.txt`)  
   The `cmake` key must point to a *directory*, not a filename.

2. **`EXTRA_DTC_OVERLAY_FILE` in sysbuild mode**  
   When building with sysbuild, `app.overlay` is not auto-detected. The `CMakeLists.txt`
   explicitly sets `EXTRA_DTC_OVERLAY_FILE` to work around this.

3. **GPIO dt-bindings include in overlay**  
   `app.overlay` must include `<zephyr/dt-bindings/gpio/gpio.h>` at the top, otherwise
   `GPIO_ACTIVE_LOW` / `GPIO_PULL_UP` macros are undefined during DTS preprocessing.

---

## Rollback

This porting adds no files to NCS itself. To remove it, simply delete this repo clone.
No NCS core files were modified.

---

## License

Driver source code originated from the `npm10xx-zephyr` repository by Even Realities /
Nordic Semiconductor. See individual source files for license headers.
