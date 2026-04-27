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

## OTP 编程（BOOTMON / TPWRDN）

nPM1012 内置一次性可编程存储器（User OTP / UICR），用于永久写入上电行为：

| 功能 | RESET.CONFIG 位 | UICR 位 | 目标值 |
|------|----------------|---------|--------|
| BOOTMON（Boot Monitor） | bit 0 | 85 | 1 = 使能 |
| TPWRDN（Power-down 延迟） | bits [2:1] | [87:86] | `0b00` = 350 ms（出厂默认，**无需烧写**） |

> **⚠️ 警告：OTP 是永久性的。写入后无法撤销。**

### 前提条件

在执行 OTP 编程之前，必须满足以下条件，程序会在运行时自动核查：

1. **VBUS 已连接**：编程电压 VUICRPROG 需要 4.75 V – 5.5 V（须接 USB/VBUS，仅靠电池无法编程）。
2. **芯片结温 ≤ 40 °C**：TUICRPROG 允许范围为 −40 °C 至 +40 °C。
3. 工程编译时须包含 `CONFIG_SHELL=y`（已在 `prj.conf` 中启用）。

### 连接串口终端

编译烧录后，通过串口终端（115200 8N1）连接开发板，例如：

```
# nRF Connect for VS Code 终端，或
screen /dev/ttyACM0 115200
```

### Shell 命令

本工程在 Zephyr Shell 中注册了 `npm10xx` 命令组，包含以下子命令：

#### 1. 读取当前 OTP 状态

```
npm10xx otp read
```

输出示例：

```
RESET.CONFIG (0xDF) = 0x01
  BOOTMON  [bit 0]   : Enabled
  TPWRDN   [bits 2:1]: 350 ms
OTP.LOCK (0xF2)     = 0x00  (STATE=Not burned)
```

#### 2. 执行 OTP 编程

```
npm10xx otp program
```

命令执行流程如下：

```
=== nPM10xx OTP Programming ===
Target: BOOTMON=Enabled, TPWRDN=350ms
!!! This operation is PERMANENT and cannot be undone !!!

[OK] VBUS connected.
[OK] SYSREG.VBUSILIM set to 300 mA.
[INFO] Die temperature: 25.123 °C
[OK] Die temperature within OTP programming range.
[OK] OTP programming mode active.
[...] Programming UICR bit 85 (BOOTMON=Enabled)...
[OK] UICR bit 85 programmed successfully.
[OK] TPWRDN=350ms is the default (UICR bits 87:86 = 0b00, no burn needed).

=== OTP Programming Complete ===
>>> Action required: Remove VBUS, then power-cycle the board.
    After power-on, RESET.CONFIG will reflect the programmed values:
      BOOTMON  = Enabled
      TPWRDN   = 350 ms
```

若编程失败（温度超限、VBUS 断开等），命令会打印错误原因并中止，不作任何写入。

#### 3. 编程后验证

重新上电后再次执行读取命令确认结果：

```
npm10xx otp read
```

`BOOTMON` 应显示 `Enabled`，`TPWRDN` 应显示 `350 ms`。

### OTP 编程内部流程（参考 datasheet 4.2.12 节）

1. 检查 BOOTMON 是否已写入（避免重复操作）
2. 设置 `SYSREG.VBUSILIM` = 0x03（300 mA）
3. 触发 ADC 芯片温度测量并读取结果
4. 写 `OTP.REQUEST` bit 0 = 1，进入用户编程模式
5. 轮询 `OTP.PROGMODE` bit 0 = 1（模式激活确认）
6. 清除全部 OTP 事件（写 0x1F 到 `OTP.EVENTS_UICR_CLR`）
7. 写 UICR 位地址：`OTP.ADDR0` = 0x55 (85)，`OTP.ADDR1` = 0x00
8. 触发编程：写 `OTP.TASKS` bit 0 = 1
9. 轮询 `OTP.EVENTS_UICR_SET` bit 4（USERPROGSUCC）确认成功
10. 写 `OTP.REQUEST` bit 0 = 0，退出编程模式
11. 轮询 `OTP.PROGMODE` bit 0 = 0（模式退出确认）
12. 重新上电，新配置生效

---

## Notes

- nPM1012 I2C address: `0x6A`
- The npm10xx module is auto-discovered via `ZEPHYR_EXTRA_MODULES` — no changes to
  NCS/Zephyr core files are needed.
- `nrf_fuel_gauge` library is provided by the existing `nrfxlib` in NCS v3.3.0.
