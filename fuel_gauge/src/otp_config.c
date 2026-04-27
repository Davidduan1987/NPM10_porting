/*
 * Copyright (c) 2026 Nordic Semiconductor ASA
 * SPDX-License-Identifier: LicenseRef-Nordic-5-Clause
 *
 * nPM10xx OTP (User One-Time Programmable memory) programming shell commands.
 *
 * Programs the UICR via the OTP sequence described in datasheet section 4.2.12.
 *
 * Target configuration:
 *   BOOTMON   = Enabled  → UICR bit 85  (RESET.CONFIG register bit 0, value 1)
 *   TPWRDN    = 350 ms   → UICR bits [87:86] = 0b00 (factory default — no burn needed)
 *
 * TPWRDN note: 350 ms is encoded as 0b00 in RESET.CONFIG[2:1].  OTP can only
 * transition bits 0→1, so 350 ms is already the default when no TPWRDN bits
 * are burned.  Only BOOTMON (bit 85) requires an OTP write.
 *
 * !!! CAUTION: OTP is PERMANENT.  Bits can only be programmed 0 → 1, once. !!!
 *
 * Shell commands exposed:
 *   npm10xx otp read     — read and display current RESET.CONFIG from OTP shadow
 *   npm10xx otp program  — execute the full UICR programming sequence
 *
 * Prerequisites (enforced at run time):
 *   1.  VBUS must be connected (VUICRPROG = 4.75 V – 5.5 V).
 *   2.  Die temperature must be within TUICRPROG = −40 °C to +40 °C.
 *   3.  VBUS input current limit is set to maximum (300 mA) before programming.
 */

#include <zephyr/device.h>
#include <zephyr/drivers/i2c.h>
#include <zephyr/drivers/charger.h>
#include <zephyr/kernel.h>
#include <zephyr/logging/log.h>
#include <zephyr/shell/shell.h>
#include <zephyr/sys/byteorder.h>
#include <stdlib.h>

LOG_MODULE_REGISTER(otp_config, CONFIG_LOG_DEFAULT_LEVEL);

/* ── I2C device spec derived from the PMIC DT node ──────────────────────── */
static const struct i2c_dt_spec pmic_i2c = I2C_DT_SPEC_GET(DT_NODELABEL(npm1012));

/* ── Register addresses (nPM10xx I2C offsets) ───────────────────────────── */

/* SYSREG – System regulator */
#define REG_SYSREG_VBUSILIM         0x28U   /* VBUS input current limit          */
#define VBUSILIM_300MA              0x03U   /* Maximum: 300 mA                   */

/* ADC */
#define REG_ADC_TASKS               0xADU   /* ADC measurement task              */
#define ADC_TASKS_DIETEMP           BIT(2)  /* Start die-temperature measurement */
#define REG_ADC_READTEMP_MSB        0xB4U   /* Die temperature result MSBs       */
#define REG_ADC_READLSBS0           0xB6U   /* LSBs: VBAT[1:0], DIETEMP[3:2],
                                              *        NTC[5:4]                  */
#define ADC_DIETEMP_LSB_MSK         (BIT_MASK(2) << 2)

/* RESET */
#define REG_RESET_CONFIG            0xDFU   /* Boot monitor + power cycle delay  */
#define RESET_CONFIG_BOOTMON        BIT(0)  /* Boot monitor enable               */
#define RESET_CONFIG_TPWRDN_MSK     (BIT_MASK(2) << 1)
#define RESET_CONFIG_TPWRDN_350MS   (0U << 1)   /* 350 ms (default/desired)     */
#define RESET_CONFIG_TPWRDN_250MS   (1U << 1)
#define RESET_CONFIG_TPWRDN_150MS   (2U << 1)
#define RESET_CONFIG_TPWRDN_50MS    (3U << 1)

/* OTP – User OTP program (section 5.13) */
#define REG_OTP_TASKS               0xECU   /* Trigger 1-bit UICR program        */
#define OTP_TASKS_PROG              BIT(0)
#define REG_OTP_EVENTS_SET          0xEDU   /* UICR event set (read)             */
#define REG_OTP_EVENTS_CLR          0xEEU   /* UICR event clear (write 1 to clr) */
#define OTP_EVENT_READCOMPT         BIT(0)
#define OTP_EVENT_USERPROGMODE      BIT(1)
#define OTP_EVENT_USERLOCKERR       BIT(2)
#define OTP_EVENT_USERADDRERR       BIT(3)
#define OTP_EVENT_USERPROGSUCC      BIT(4)
#define OTP_EVENTS_ALL              0x1FU
#define REG_OTP_PROGMODE            0xF1U   /* Read OTP program mode status       */
#define OTP_PROGMODE_ACTIVE         BIT(0)
#define REG_OTP_LOCK                0xF2U   /* Configure USER OTP lock (write)    */
#define REG_OTP_READLOCK            0xF3U   /* Read USER OTP status (read-only)   */
#define OTP_LOCK_STATE              BIT(0)
#define REG_OTP_REQUEST             0xF4U   /* Request OTP user program mode      */
#define OTP_REQUEST_USERPROGMODE    BIT(0)
#define REG_OTP_ADDR0               0xF5U   /* OTP address LSB (all bits ≤ 255)   */
#define REG_OTP_ADDR1               0xF6U   /* OTP address MSB                    */

/* ── UICR bit addresses (Table 33 – UICR memory mapping) ───────────────── */
/*
 * RESET.CONFIG register (TWI offset 0xDF):
 *   bit 0 (BOOTMON)     → UICR bit 85
 *   bits [2:1] (TPWRDN) → UICR bits [87:86]  (both 0 = 350 ms, not burned)
 */
#define UICR_BIT_BOOTMON            85U     /* programs RESET.CONFIG[0] = 1      */
#define UICR_BIT_OTP_LOCK           92U     /* programs OTP.LOCK.STATE — prevents further UICR programming */

/* ── Die temperature formula (from ADC driver) ──────────────────────────── */
/* DIE_TEMP_MC(raw) → temperature in milli-°C */
#define DIE_TEMP_MC(raw)  (390490 - 796 * (int32_t)(raw))
/* OTP programming temperature limits (TUICRPROG): -40 °C to +40 °C */
#define OTP_TEMP_MIN_MC   (-40000)
#define OTP_TEMP_MAX_MC   ( 40000)

/* ── Poll helper ────────────────────────────────────────────────────────── */
#define POLL_TRIES    50
#define POLL_DELAY_MS  5

static int poll_register_bit(const struct i2c_dt_spec *i2c, uint8_t reg,
			     uint8_t mask, uint8_t expected,
			     const char *name)
{
	for (int i = 0; i < POLL_TRIES; i++) {
		uint8_t val;
		int err = i2c_reg_read_byte_dt(i2c, reg, &val);

		if (err < 0) {
			return err;
		}
		if ((val & mask) == expected) {
			return 0;
		}
		k_msleep(POLL_DELAY_MS);
	}
	LOG_ERR("Timeout polling %s (reg 0x%02X)", name, reg);
	return -ETIMEDOUT;
}

/* ── Read die temperature via direct I2C ───────────────────────────────── */
static int read_die_temp_mC(int32_t *temp_mC)
{
	uint8_t msb, lsb;
	int err;

	/* Trigger die temperature ADC measurement */
	err = i2c_reg_write_byte_dt(&pmic_i2c, REG_ADC_TASKS, ADC_TASKS_DIETEMP);
	if (err < 0) {
		return err;
	}

	/* Wait for conversion (datasheet: ~2 ms typical) */
	k_msleep(10);

	err = i2c_reg_read_byte_dt(&pmic_i2c, REG_ADC_READTEMP_MSB, &msb);
	if (err < 0) {
		return err;
	}
	err = i2c_reg_read_byte_dt(&pmic_i2c, REG_ADC_READLSBS0, &lsb);
	if (err < 0) {
		return err;
	}

	/* 10-bit result: MSB[9:2] | LSB_field[1:0] */
	uint16_t raw = ((uint16_t)msb << 2) |
		       ((lsb & ADC_DIETEMP_LSB_MSK) >> 2);

	*temp_mC = DIE_TEMP_MC(raw);
	return 0;
}

/* ── Program a single UICR bit ─────────────────────────────────────────── */
static int otp_program_uicr_bit(const struct shell *sh, uint16_t uicr_bit)
{
	int err;
	uint8_t events;

	/* Step a: clear all events */
	err = i2c_reg_write_byte_dt(&pmic_i2c, REG_OTP_EVENTS_CLR, OTP_EVENTS_ALL);
	if (err < 0) {
		shell_error(sh, "Failed to clear OTP events: %d", err);
		return err;
	}

	/* Step b: set target UICR bit address */
	err = i2c_reg_write_byte_dt(&pmic_i2c, REG_OTP_ADDR0, (uint8_t)(uicr_bit & 0xFF));
	if (err < 0) {
		shell_error(sh, "Failed to set OTP ADDR0: %d", err);
		return err;
	}
	err = i2c_reg_write_byte_dt(&pmic_i2c, REG_OTP_ADDR1, (uint8_t)(uicr_bit >> 8));
	if (err < 0) {
		shell_error(sh, "Failed to set OTP ADDR1: %d", err);
		return err;
	}

	/* Step c: trigger programming */
	err = i2c_reg_write_byte_dt(&pmic_i2c, REG_OTP_TASKS, OTP_TASKS_PROG);
	if (err < 0) {
		shell_error(sh, "Failed to trigger OTP PROG task: %d", err);
		return err;
	}

	/* Step d: poll for success (EVENTS_UICR_SET bit 4 = USERPROGSUCC) */
	for (int i = 0; i < POLL_TRIES; i++) {
		err = i2c_reg_read_byte_dt(&pmic_i2c, REG_OTP_EVENTS_SET, &events);
		if (err < 0) {
			shell_error(sh, "Failed to read OTP events: %d", err);
			return err;
		}

		if (events & OTP_EVENT_USERLOCKERR) {
			shell_error(sh, "OTP program FAILED: lock error (already locked or not read)");
			return -EACCES;
		}
		if (events & OTP_EVENT_USERADDRERR) {
			shell_error(sh, "OTP program FAILED: address error (UICR bit %u out of range)",
				    uicr_bit);
			return -EINVAL;
		}
		if (events & OTP_EVENT_USERPROGSUCC) {
			return 0;  /* success */
		}
		k_msleep(POLL_DELAY_MS);
	}

	shell_error(sh, "OTP program TIMEOUT waiting for USERPROGSUCC on UICR bit %u", uicr_bit);
	return -ETIMEDOUT;
}

/* ════════════════════════════════════════════════════════════════════════ */
/*  Shell command: npm10xx otp read                                         */
/* ════════════════════════════════════════════════════════════════════════ */
static int cmd_otp_read(const struct shell *sh, size_t argc, char **argv)
{
	ARG_UNUSED(argc);
	ARG_UNUSED(argv);

	if (!device_is_ready(pmic_i2c.bus)) {
		shell_error(sh, "I2C bus not ready");
		return -ENODEV;
	}

	uint8_t config;
	int err = i2c_reg_read_byte_dt(&pmic_i2c, REG_RESET_CONFIG, &config);

	if (err < 0) {
		shell_error(sh, "Failed to read RESET.CONFIG: %d", err);
		return err;
	}

	shell_print(sh, "RESET.CONFIG (0x%02X) = 0x%02X", REG_RESET_CONFIG, config);
	shell_print(sh, "  BOOTMON  [bit 0]   : %s",
		    (config & RESET_CONFIG_BOOTMON) ? "Enabled" : "Disabled");

	uint8_t tpwrdn = (config & RESET_CONFIG_TPWRDN_MSK) >> 1;
	const char *tpwrdn_str[] = {"350 ms", "250 ms", "150 ms", "50 ms"};

	shell_print(sh, "  TPWRDN   [bits 2:1]: %s", tpwrdn_str[tpwrdn & 0x03]);

	/* Show OTP lock state via READLOCK (0xF3) — read-only status register */
	uint8_t lock;

	err = i2c_reg_read_byte_dt(&pmic_i2c, REG_OTP_READLOCK, &lock);
	if (err == 0) {
		shell_print(sh, "OTP.READLOCK (0x%02X) = 0x%02X  (STATE=%s)",
			    REG_OTP_READLOCK, lock,
			    (lock & OTP_LOCK_STATE) ? "Burned (locked)" : "Not burned");
	}

	return 0;
}

/* ════════════════════════════════════════════════════════════════════════ */
/*  Shell command: npm10xx otp program                                      */
/* ════════════════════════════════════════════════════════════════════════ */
static int cmd_otp_program(const struct shell *sh, size_t argc, char **argv)
{
	bool do_lock = (argc >= 2 && strcmp(argv[1], "lock") == 0);

	int err;
	uint8_t val;

	if (!device_is_ready(pmic_i2c.bus)) {
		shell_error(sh, "I2C bus not ready");
		return -ENODEV;
	}

	shell_print(sh, "=== nPM10xx OTP Programming ===");
	shell_print(sh, "Target: BOOTMON=Enabled, TPWRDN=350ms");
	shell_print(sh, "!!! This operation is PERMANENT and cannot be undone !!!");
	shell_print(sh, "");

	/* ── Step 0: Check if already programmed ─────────────────────────── */
	err = i2c_reg_read_byte_dt(&pmic_i2c, REG_RESET_CONFIG, &val);
	if (err < 0) {
		shell_error(sh, "Failed to read RESET.CONFIG: %d", err);
		return err;
	}

	if (val & RESET_CONFIG_BOOTMON) {
		shell_print(sh, "[OK] BOOTMON is already enabled (RESET.CONFIG = 0x%02X).", val);
		shell_print(sh, "     No OTP programming required.");
		return 0;
	}

	shell_print(sh, "[INFO] Current RESET.CONFIG = 0x%02X  (BOOTMON=Disabled)", val);

	/* ── Step 1: Verify VBUS is connected ─────────────────────────────── */
	/* Re-read VBUS present status from charger register (quick poll) */
	/* SYSREG.EVENTS_SYSREG_SET bit 4 = VBUSPRESENTPE is an event.
	 * Simpler: check CHARGER status online property via a direct register read.
	 * We use the RESET.VBUSSTATUS register (0xEB, bit 1 = STANDBY; bit 0 = HIBERNATE).
	 * For presence, check SYSREG VBUS status bit directly.
	 * Use existing charger device API instead.
	 */
	const struct device *charger_dev = DEVICE_DT_GET_ONE(nordic_npm10xx_charger);

	if (!device_is_ready(charger_dev)) {
		shell_error(sh, "Charger device not ready (needed for VBUS check)");
		return -ENODEV;
	}

	union charger_propval online;

	err = charger_get_prop(charger_dev, CHARGER_PROP_ONLINE, &online);
	if (err < 0) {
		shell_error(sh, "Failed to get VBUS status: %d", err);
		return err;
	}

	if (online.online == CHARGER_ONLINE_OFFLINE) {
		shell_error(sh,
			    "VBUS not connected.  OTP programming requires VBUS 4.75V-5.5V.");
		shell_error(sh, "Connect USB/VBUS and retry.");
		return -ENODEV;
	}
	shell_print(sh, "[OK] VBUS connected.");

	/* ── Step 2: Set SYSREG.VBUSILIM to maximum (300 mA) ─────────────── */
	err = i2c_reg_write_byte_dt(&pmic_i2c, REG_SYSREG_VBUSILIM, VBUSILIM_300MA);
	if (err < 0) {
		shell_error(sh, "Failed to set VBUSILIM: %d", err);
		return err;
	}
	shell_print(sh, "[OK] SYSREG.VBUSILIM set to 300 mA.");

	/* ── Step 3: Read and verify die temperature ──────────────────────── */
	int32_t die_mC;

	err = read_die_temp_mC(&die_mC);
	if (err < 0) {
		shell_error(sh, "Failed to read die temperature: %d", err);
		return err;
	}

	shell_print(sh, "[INFO] Die temperature: %d.%03d °C",
		    die_mC / 1000, abs(die_mC % 1000));

	if (die_mC < OTP_TEMP_MIN_MC || die_mC > OTP_TEMP_MAX_MC) {
		shell_error(sh,
			    "Die temperature out of OTP programming range (-40 to +40 °C).");
		shell_error(sh, "Programming aborted.");
		return -ERANGE;
	}
	shell_print(sh, "[OK] Die temperature within OTP programming range.");

	/* ── Step 4: Enter OTP user programming mode ──────────────────────── */
	err = i2c_reg_write_byte_dt(&pmic_i2c, REG_OTP_REQUEST, OTP_REQUEST_USERPROGMODE);
	if (err < 0) {
		shell_error(sh, "Failed to request OTP program mode: %d", err);
		return err;
	}

	/* ── Step 5: Poll OTP.PROGMODE until STATUS = 1 ───────────────────── */
	err = poll_register_bit(&pmic_i2c, REG_OTP_PROGMODE,
				OTP_PROGMODE_ACTIVE, OTP_PROGMODE_ACTIVE,
				"OTP.PROGMODE active");
	if (err < 0) {
		shell_error(sh, "OTP program mode did not become active: %d", err);
		goto exit_progmode;
	}
	shell_print(sh, "[OK] OTP programming mode active.");

	/* ── Steps 6-9: Program UICR bit 85 (BOOTMON=Enabled) ────────────── */
	shell_print(sh, "[...] Programming UICR bit %u (BOOTMON=Enabled)...", UICR_BIT_BOOTMON);
	err = otp_program_uicr_bit(sh, UICR_BIT_BOOTMON);
	if (err < 0) {
		/* Error already printed inside helper */
		goto exit_progmode;
	}
	shell_print(sh, "[OK] UICR bit %u programmed successfully.", UICR_BIT_BOOTMON);

	/*
	 * TPWRDN=350ms note:
	 * UICR bits [87:86] encode TPWRDN.  350ms = 0b00 (both bits = 0).
	 * Since OTP only writes 0→1 and the default (unburned) state is 0b00,
	 * TPWRDN is already 350ms without burning any bits.
	 */
	shell_print(sh, "[OK] TPWRDN=350ms is the default (UICR bits 87:86 = 0b00,"
		    " no burn needed).");

	/* ── Step 11 (optional): Lock OTP to prevent any further UICR programming ── */
	if (do_lock) {
		uint8_t readlock_val;
		int rl_err = i2c_reg_read_byte_dt(&pmic_i2c, REG_OTP_READLOCK, &readlock_val);

		if (rl_err == 0 && (readlock_val & OTP_LOCK_STATE)) {
			shell_print(sh, "[OK] OTP is already locked (READLOCK=0x%02X). Skipping.",
				    readlock_val);
		} else {
			shell_warn(sh, "[LOCK] Programming OTP lock bit (UICR bit %u)...",
				   UICR_BIT_OTP_LOCK);
			shell_warn(sh, "       !!! After this, NO further UICR programming is possible !!!");
			err = otp_program_uicr_bit(sh, UICR_BIT_OTP_LOCK);
			if (err < 0) {
				shell_error(sh, "OTP lock bit programming failed (%d).", err);
				goto exit_progmode;
			}
			shell_print(sh, "[OK] OTP permanently locked. No further UICR programming possible.");
		}
	} else {
		shell_print(sh, "[INFO] OTP not locked. Run 'npm10xx otp program lock' to lock.");
	}

exit_progmode:
	/* ── Step 10: Exit OTP user programming mode ─────────────────────── */
	{
		int exit_err = i2c_reg_write_byte_dt(&pmic_i2c, REG_OTP_REQUEST, 0x00);

		if (exit_err < 0) {
			shell_error(sh, "Failed to exit OTP program mode: %d", exit_err);
			if (err == 0) {
				err = exit_err;
			}
		}
	}

	if (err < 0) {
		shell_error(sh, "OTP programming FAILED (err %d). No changes may have taken"
			    " effect.", err);
		return err;
	}

	/* ── Step 11: Poll OTP.PROGMODE until STATUS = 0 ──────────────────── */
	(void)poll_register_bit(&pmic_i2c, REG_OTP_PROGMODE,
				OTP_PROGMODE_ACTIVE, 0,
				"OTP.PROGMODE idle");

	/* ── Step 12: Verify by reading back RESET.CONFIG ──────────────────── */
	err = i2c_reg_read_byte_dt(&pmic_i2c, REG_RESET_CONFIG, &val);
	if (err == 0) {
		shell_print(sh, "[INFO] RESET.CONFIG after programming = 0x%02X", val);
		if (val & RESET_CONFIG_BOOTMON) {
			shell_print(sh, "[OK] BOOTMON readback confirms: Enabled.");
		} else {
			shell_warn(sh, "[WARN] BOOTMON not yet visible in RESET.CONFIG shadow.");
			shell_warn(sh, "       The UICR takes effect after a power cycle.");
		}
	}

	shell_print(sh, "");
	shell_print(sh, "=== OTP Programming Complete ===");
	shell_print(sh, ">>> Action required: Remove VBUS, then power-cycle the board.");
	shell_print(sh, "    After power-on, RESET.CONFIG will reflect the programmed values:");
	shell_print(sh, "      BOOTMON  = Enabled");
	shell_print(sh, "      TPWRDN   = 350 ms");
	if (do_lock) {
		shell_print(sh, "      OTP LOCK = Burned (no further UICR programming possible)");
	}

	return 0;
}

/* ════════════════════════════════════════════════════════════════════════ */
/*  Shell registration                                                       */
/* ════════════════════════════════════════════════════════════════════════ */
SHELL_STATIC_SUBCMD_SET_CREATE(sub_npm10xx_otp,
	SHELL_CMD(read,    NULL,
		  "Read and display current RESET.CONFIG + OTP lock state",
		  cmd_otp_read),
	SHELL_CMD_ARG(program, NULL,
		      "Program OTP: BOOTMON=Enabled, TPWRDN=350ms (PERMANENT, requires VBUS)\n"
		      "  Optional arg 'lock': also burn OTP lock bit (prevents ALL future UICR writes)",
		      cmd_otp_program, 1, 1),
	SHELL_SUBCMD_SET_END
);

SHELL_STATIC_SUBCMD_SET_CREATE(sub_npm10xx,
	SHELL_CMD(otp, &sub_npm10xx_otp, "OTP (one-time programmable) commands", NULL),
	SHELL_SUBCMD_SET_END
);

SHELL_CMD_REGISTER(npm10xx, &sub_npm10xx, "nPM10xx PMIC commands", NULL);
