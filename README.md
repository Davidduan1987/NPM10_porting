# nPM10xx Driver Porting to NCS v3.3.0

This repository contains the nPM10xx PMIC driver ported from the standalone
`npm10xx-zephyr` codebase into an NCS v3.3.0 environment, together with a working
Fuel Gauge sample application for `nrf54lm20dk/nrf54lm20b/cpuapp`.

The branch requested for this upload is:

```bash
npm10_porting_v3_3_0
```

## Repository Structure

```text
NPM10_porting/
├── npm10xx/                     # Zephyr extra module for nPM10xx
├── fuel_gauge/                  # Sample application
└── npm10xx_porting_guide.docx   # Word porting guide, updated with OTP content
```

## New In `npm10_porting_v3_3_0`

Compared with the earlier `npm10_porting` branch, this branch adds the following:

1. Complete synchronization of the current `fuel_gauge` application updates.
2. A new OTP operation implementation in `fuel_gauge/src/otp_config.c`.
3. Shell commands for OTP status reading and OTP programming.
4. Optional OTP lock programming after the target UICR fields are configured.
5. Updated README documentation describing the OTP workflow and usage method.
6. Updated `npm10xx_porting_guide.docx` with a dedicated OTP section.

## OTP Mode Added In This Branch

This branch adds a full User OTP workflow for nPM10xx.

Implemented target behavior:

| Item | Register / UICR | Result |
|------|------------------|--------|
| `BOOTMON` | `RESET.CONFIG[0]` -> UICR bit 85 | Programmed to `Enabled` |
| `TPWRDN` | `RESET.CONFIG[2:1]` -> UICR bits `[87:86]` | `350 ms`, which is already the default `0b00`, so no burn is required |
| `OTP lock` | `OTP.LOCK.STATE` -> UICR bit 92 | Optional, controlled by user |

Important constraints from the datasheet:

1. OTP is permanent and only supports bit transitions from `0 -> 1`.
2. VBUS must be present for OTP programming.
3. Junction temperature must stay within the OTP programming range.
4. If OTP lock is burned, no further UICR programming is possible.

## OTP Usage

After flashing the firmware, enter the Zephyr shell over UART and use:

```bash
# Read current RESET.CONFIG and OTP lock status
npm10xx otp read

# Program BOOTMON=Enabled
npm10xx otp program

# Program BOOTMON=Enabled and then burn OTP lock
npm10xx otp program lock
```

Behavior summary:

1. `npm10xx otp read` reads `RESET.CONFIG` and `OTP.READLOCK`.
2. `npm10xx otp program` performs the full UICR programming sequence for BOOTMON.
3. `npm10xx otp program lock` additionally executes datasheet step 11 and burns the OTP lock bit.
4. After successful OTP programming, remove VBUS and power-cycle the chip so the new UICR values take effect.

## Word Guide

The file below is included in this branch and uploaded together with the project:

```text
npm10xx_porting_guide.docx
```

The guide now includes:

1. The overall porting method for NCS v3.3.0.
2. The added OTP operation mode.
3. The OTP register map and programming sequence.
4. The shell usage method for `npm10xx otp read`, `npm10xx otp program`, and `npm10xx otp program lock`.
5. The optional OTP lock flow and its irreversible consequence.

## Build Notes

The sample application is under `fuel_gauge/` and uses the sibling `npm10xx/` folder
through `ZEPHYR_EXTRA_MODULES`.

For Windows + NCS v3.3.0, the tested build path is:

```powershell
nrfutil toolchain-manager launch --install-dir c:\ncs -- west build -b nrf54lm20dk/nrf54lm20b/cpuapp fuel_gauge
```

## License

Driver source code originated from the `npm10xx-zephyr` repository by Even Realities /
Nordic Semiconductor. See source file headers for license details.
