cmake_minimum_required(VERSION 3.20.0)

# Register npm10xx as a Zephyr extra module.
# Path is relative to this file: ../npm10xx when used from the repo root.
# If you place this project elsewhere, adjust the path accordingly.
list(APPEND ZEPHYR_EXTRA_MODULES "${CMAKE_CURRENT_SOURCE_DIR}/../npm10xx")

# Explicitly register DTS overlay - required in sysbuild mode where DTC_OVERLAY_FILE
# detected via zephyr_get(SYSBUILD LOCAL) may block app.overlay auto-detection
set(EXTRA_DTC_OVERLAY_FILE "${CMAKE_CURRENT_SOURCE_DIR}/app.overlay")

find_package(Zephyr REQUIRED HINTS $ENV{ZEPHYR_BASE})
project(npm10xx_fuel_gauge)

add_subdirectory(src)
