# Copyright (c) 2025 Nordic Semiconductor
# SPDX-License-Identifier: LicenseRef-Nordic-5-Clause

zephyr_library()
zephyr_library_sources_ifdef(CONFIG_MFD_NPM10XX mfd_npm10xx.c)
