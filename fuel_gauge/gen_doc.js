const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  Header, Footer, AlignmentType, HeadingLevel, BorderStyle, WidthType,
  ShadingType, VerticalAlign, PageNumber, LevelFormat, TableOfContents,
  PageBreak, ExternalHyperlink
} = require('docx');
const fs = require('fs');

// ─── Color palette ─────────────────────────────────────────────
const C_BLUE_DARK  = "1F4E79";
const C_BLUE_MID   = "2E75B6";
const C_BLUE_LIGHT = "D6E4F0";
const C_GREY_CELL  = "F2F2F2";
const C_GREY_BORDER= "AAAAAA";
const C_WHITE      = "FFFFFF";

// ─── Helpers ───────────────────────────────────────────────────
function heading1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    children: [new TextRun({ text, bold: true, font: "Arial", size: 28, color: C_WHITE })],
    shading: { fill: C_BLUE_DARK, type: ShadingType.CLEAR },
    spacing: { before: 240, after: 120 },
    indent: { left: 240 },
  });
}

function heading2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    children: [new TextRun({ text, bold: true, font: "Arial", size: 24, color: C_BLUE_DARK })],
    border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: C_BLUE_MID, space: 1 } },
    spacing: { before: 300, after: 120 },
  });
}

function heading3(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    children: [new TextRun({ text, bold: true, font: "Arial", size: 22, color: C_BLUE_MID })],
    spacing: { before: 200, after: 80 },
  });
}

function para(text, opts = {}) {
  return new Paragraph({
    spacing: { before: 80, after: 80 },
    children: [new TextRun({ text, font: "Arial", size: 20, ...opts })],
  });
}

function bullet(text) {
  return new Paragraph({
    numbering: { reference: "bullets", level: 0 },
    children: [new TextRun({ text, font: "Arial", size: 20 })],
    spacing: { before: 40, after: 40 },
  });
}

function note(text) {
  return new Paragraph({
    spacing: { before: 80, after: 80 },
    children: [
      new TextRun({ text: "注意: ", bold: true, font: "Arial", size: 20, color: "C00000" }),
      new TextRun({ text, font: "Arial", size: 20, italics: true }),
    ],
    shading: { fill: "FFF2CC", type: ShadingType.CLEAR },
    indent: { left: 240, right: 240 },
    border: {
      left: { style: BorderStyle.SINGLE, size: 8, color: "FFC000", space: 4 },
    },
  });
}

function codeBlock(lines) {
  return lines.map(line =>
    new Paragraph({
      children: [new TextRun({ text: line, font: "Courier New", size: 18, color: "000000" })],
      shading: { fill: "F0F0F0", type: ShadingType.CLEAR },
      indent: { left: 360, right: 360 },
      spacing: { before: 20, after: 20 },
    })
  );
}

const border = { style: BorderStyle.SINGLE, size: 4, color: C_GREY_BORDER };
const borders = { top: border, bottom: border, left: border, right: border };

function headerRow(cells, widths) {
  return new TableRow({
    tableHeader: true,
    children: cells.map((text, i) =>
      new TableCell({
        borders,
        width: { size: widths[i], type: WidthType.DXA },
        shading: { fill: C_BLUE_MID, type: ShadingType.CLEAR },
        verticalAlign: VerticalAlign.CENTER,
        margins: { top: 80, bottom: 80, left: 120, right: 120 },
        children: [new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text, bold: true, color: C_WHITE, font: "Arial", size: 18 })],
        })],
      })
    ),
  });
}

function dataRow(cells, widths, shade = C_WHITE) {
  return new TableRow({
    children: cells.map((text, i) =>
      new TableCell({
        borders,
        width: { size: widths[i], type: WidthType.DXA },
        shading: { fill: shade, type: ShadingType.CLEAR },
        margins: { top: 80, bottom: 80, left: 120, right: 120 },
        children: [new Paragraph({
          children: [new TextRun({ text, font: "Arial", size: 18 })],
        })],
      })
    ),
  });
}

function pageBreak() {
  return new Paragraph({ children: [new PageBreak()] });
}

// ─── Document ──────────────────────────────────────────────────
const doc = new Document({
  numbering: {
    config: [
      {
        reference: "bullets",
        levels: [{
          level: 0, format: LevelFormat.BULLET, text: "\u25CF",
          alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 720, hanging: 360 } } },
        }],
      },
    ],
  },
  styles: {
    default: {
      document: { run: { font: "Arial", size: 20 } },
    },
    paragraphStyles: [
      {
        id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 28, bold: true, font: "Arial", color: C_WHITE },
        paragraph: { spacing: { before: 240, after: 120 }, outlineLevel: 0 },
      },
      {
        id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 24, bold: true, font: "Arial", color: C_BLUE_DARK },
        paragraph: { spacing: { before: 300, after: 120 }, outlineLevel: 1 },
      },
      {
        id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 22, bold: true, font: "Arial", color: C_BLUE_MID },
        paragraph: { spacing: { before: 200, after: 80 }, outlineLevel: 2 },
      },
    ],
  },
  sections: [
    // ════════════════════════════════════════════════════════
    // SECTION 1 — Title page
    // ════════════════════════════════════════════════════════
    {
      properties: {
        page: {
          size: { width: 11906, height: 16838 }, // A4
          margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
        },
      },
      children: [
        new Paragraph({ spacing: { before: 2400 } }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          shading: { fill: C_BLUE_DARK, type: ShadingType.CLEAR },
          spacing: { before: 0, after: 0 },
          indent: { left: 360, right: 360 },
          children: [new TextRun({ text: " ", size: 8 })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          shading: { fill: C_BLUE_DARK, type: ShadingType.CLEAR },
          indent: { left: 360, right: 360 },
          spacing: { before: 200, after: 200 },
          children: [
            new TextRun({ text: "nPM10xx PMIC 驱动移植指南", bold: true, font: "Arial", size: 52, color: C_WHITE }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          shading: { fill: C_BLUE_MID, type: ShadingType.CLEAR },
          indent: { left: 360, right: 360 },
          spacing: { before: 0, after: 0 },
          children: [
            new TextRun({ text: "Nordic Semiconductor nRF Connect SDK v3.3.0", font: "Arial", size: 26, color: C_WHITE }),
          ],
        }),
        new Paragraph({ spacing: { before: 600 } }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: "Even Realities — 内部技术文档", font: "Arial", size: 22, color: C_BLUE_DARK, bold: true })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: "版本: 1.1     |     日期: 2026-04-27", font: "Arial", size: 20, color: "666666" })],
          spacing: { before: 160 },
        }),
        pageBreak(),

        // ── Table of Contents ──────────────────────────────
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          children: [new TextRun({ text: "目录", font: "Arial", size: 28, bold: true, color: C_WHITE })],
          shading: { fill: C_BLUE_DARK, type: ShadingType.CLEAR },
          spacing: { before: 0, after: 120 },
          indent: { left: 240 },
        }),
        new TableOfContents("目录", {
          hyperlink: true,
          headingStyleRange: "1-3",
        }),
        pageBreak(),
      ],
    },

    // ════════════════════════════════════════════════════════
    // SECTION 2 — Main content
    // ════════════════════════════════════════════════════════
    {
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 1134, right: 1134, bottom: 1700, left: 1134 },
        },
      },
      headers: {
        default: new Header({
          children: [
            new Paragraph({
              children: [
                new TextRun({ text: "nPM10xx PMIC 驱动移植指南  |  NCS v3.3.0", font: "Arial", size: 16, color: "888888" }),
              ],
              border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: C_BLUE_MID, space: 4 } },
            }),
          ],
        }),
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              border: { top: { style: BorderStyle.SINGLE, size: 4, color: C_BLUE_MID, space: 4 } },
              children: [
                new TextRun({ text: "Even Realities  |  第 ", font: "Arial", size: 16, color: "888888" }),
                new TextRun({ children: [PageNumber.CURRENT], font: "Arial", size: 16, color: "888888" }),
                new TextRun({ text: " 页", font: "Arial", size: 16, color: "888888" }),
              ],
            }),
          ],
        }),
      },
      children: [

        // ██ 1. 概述 ██████████████████████████████████████████
        heading1("1. 概述"),
        para("本文档描述如何将 nPM10xx 系列 PMIC（Power Management IC）驱动从独立的 npm10xx-zephyr 仓库移植到 Nordic nRF Connect SDK (NCS) v3.3.0 工作环境中，并提供可独立编译运行的 Fuel Gauge 示例工程。"),
        para("移植完成后，开发者可以在 NCS v3.3.0 下直接开发基于 nPM1012 的工程，无需修改任何 NCS 核心文件。"),
        para(""),

        heading2("1.1 术语与缩写"),
        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [2000, 7026],
          rows: [
            headerRow(["缩写 / 术语", "说明"], [2000, 7026]),
            dataRow(["NCS", "nRF Connect SDK — Nordic 官方嵌入式开发框架"], [2000, 7026]),
            dataRow(["PMIC", "Power Management IC — 电源管理芯片"], [2000, 7026], C_GREY_CELL),
            dataRow(["MFD", "Multi-Function Device — 多功能设备驱动框架（Zephyr）"], [2000, 7026]),
            dataRow(["DTS / DTSi", "Device Tree Source / Include — 设备树源文件"], [2000, 7026], C_GREY_CELL),
            dataRow(["Overlay", "DTS overlay — 在板级 DTS 基础上叠加的配置片段"], [2000, 7026]),
            dataRow(["Kconfig", "Zephyr 内核配置系统，控制功能开关"], [2000, 7026], C_GREY_CELL),
            dataRow(["nrfxlib", "Nordic 私有库集合，包含 nrf_fuel_gauge"], [2000, 7026]),
          ],
        }),

        pageBreak(),

        // ██ 2. 移植前提条件 ████████████████████████████████
        heading1("2. 移植前提条件"),

        heading2("2.1 软件环境"),
        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [3000, 3000, 3026],
          rows: [
            headerRow(["组件", "版本要求", "备注"], [3000, 3000, 3026]),
            dataRow(["nRF Connect SDK", "v3.3.0", "本文基准版本"], [3000, 3000, 3026]),
            dataRow(["Zephyr (内含)", "4.3.99 (基于 v4.3.0)", "与驱动源码 API 兼容"], [3000, 3000, 3026], C_GREY_CELL),
            dataRow(["nrfxlib (内含)", "NCS v3.3.0 自带", "包含 nrf_fuel_gauge 库，无需单独安装"], [3000, 3000, 3026]),
            dataRow(["west", "≥ 1.4.0", "NCS 工作区管理工具"], [3000, 3000, 3026], C_GREY_CELL),
            dataRow(["nRF Connect VS Code 插件", "任意新版本", "推荐用于构建与配置"], [3000, 3000, 3026]),
          ],
        }),

        para(""),
        heading2("2.2 源文件来源"),
        para("驱动源文件来自以下路径（Even Realities 内部项目仓库）："),
        ...codeBlock([
          "C:\\work\\project_file\\EVEN\\npm10\\",
          "  Even_Realities_nPM1012_Risk_Sampling_March_2026\\npm10xx-zephyr\\",
        ]),
        para(""),
        note("该仓库原始 SDK 依赖 Zephyr v4.3.0 + nrfxlib v3.2.4 (west workspace)。移植到 NCS v3.3.0 后，直接复用 NCS 内置的 Zephyr 和 nrfxlib，不再需要原仓库的 west/workspace 子目录。"),

        pageBreak(),

        // ██ 3. 移植目标结构 ████████████████████████████████
        heading1("3. 移植目标结构"),
        para("移植后在 NCS v3.3.0 工作区新增两个目录，均独立于 NCS 核心目录，可随时删除："),

        heading2("3.1 目录总览"),
        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [3800, 5226],
          rows: [
            headerRow(["路径", "说明"], [3800, 5226]),
            dataRow(["C:\\ncs\\v3.3.0\\npm10xx\\", "nPM10xx Zephyr 模块（驱动 + 头文件 + DTS bindings）"], [3800, 5226]),
            dataRow(["C:\\ncs\\v3.3.0\\prj\\npm10xx_fuel_gauge\\", "Fuel Gauge 示例应用工程"], [3800, 5226], C_GREY_CELL),
          ],
        }),

        para(""),
        heading2("3.2 npm10xx 模块文件树"),
        ...codeBlock([
          "npm10xx/",
          "├── CMakeLists.txt          # zephyr_include_directories + add_subdirectory(drivers)",
          "├── Kconfig                 # rsource drivers/Kconfig",
          "├── zephyr/",
          "│   └── module.yml          # Zephyr 模块注册文件（cmake/kconfig/dts_root）",
          "├── drivers/",
          "│   ├── CMakeLists.txt",
          "│   ├── Kconfig",
          "│   ├── charger/            # charger_npm10xx.c + CMakeLists + Kconfig",
          "│   ├── mfd/                # mfd_npm10xx.c + CMakeLists + Kconfig",
          "│   ├── regulator/          # regulator_npm10xx.c + CMakeLists + Kconfig",
          "│   └── sensor/nordic/npm10xx_adc/  # npm10xx_adc.c + CMakeLists + Kconfig",
          "├── dts/bindings/",
          "│   ├── charger/nordic,npm10xx-charger.yaml",
          "│   ├── mfd/nordic,npm10xx.yaml",
          "│   ├── regulator/nordic,npm10xx-regulator.yaml",
          "│   └── sensor/nordic,npm10xx-adc.yaml",
          "└── include/zephyr/",
          "    ├── drivers/charger/npm10xx.h",
          "    ├── drivers/mfd/npm10xx.h",
          "    ├── drivers/sensor/npm10xx.h",
          "    └── dt-bindings/regulator/npm10xx.h",
        ]),

        para(""),
        heading2("3.3 fuel_gauge 示例工程文件树"),
        ...codeBlock([
          "npm10xx_fuel_gauge/",
          "├── CMakeLists.txt",
          "├── Kconfig",
          "├── prj.conf",
          "├── app.overlay             # PMIC DTS 配置（I2C + 充电参数）",
          "├── i2c_config.dtsi         # I2C 引脚与实例配置（需按硬件修改）",
          "├── pmic_interrupt.dtsi     # PMIC IRQ GPIO 配置（需按硬件修改）",
          "└── src/",
          "    ├── CMakeLists.txt",
          "    ├── main.c",
          "    ├── fuel_gauge.c",
          "    ├── fuel_gauge.h",
          "    ├── battery_model.inc        # 通用 3 温度电池模型",
          "    └── battery_model_20mAh.inc  # LP18l917 20mAh 专用模型",
        ]),

        pageBreak(),

        // ██ 4. 移植步骤 ████████████████████████████████████
        heading1("4. 移植步骤"),

        heading2("4.1 创建 npm10xx 模块目录结构"),
        para("在 C:\\ncs\\v3.3.0\\ 下创建 npm10xx 目录，并创建所有子目录（可通过文件管理器或命令行）："),
        ...codeBlock([
          "mkdir C:\\ncs\\v3.3.0\\npm10xx\\drivers\\charger",
          "mkdir C:\\ncs\\v3.3.0\\npm10xx\\drivers\\mfd",
          "mkdir C:\\ncs\\v3.3.0\\npm10xx\\drivers\\regulator",
          "mkdir C:\\ncs\\v3.3.0\\npm10xx\\drivers\\sensor\\nordic\\npm10xx_adc",
          "mkdir C:\\ncs\\v3.3.0\\npm10xx\\dts\\bindings\\charger",
          "mkdir C:\\ncs\\v3.3.0\\npm10xx\\dts\\bindings\\mfd",
          "mkdir C:\\ncs\\v3.3.0\\npm10xx\\dts\\bindings\\regulator",
          "mkdir C:\\ncs\\v3.3.0\\npm10xx\\dts\\bindings\\sensor",
          "mkdir C:\\ncs\\v3.3.0\\npm10xx\\include\\zephyr\\drivers\\charger",
          "mkdir C:\\ncs\\v3.3.0\\npm10xx\\include\\zephyr\\drivers\\mfd",
          "mkdir C:\\ncs\\v3.3.0\\npm10xx\\include\\zephyr\\drivers\\sensor",
          "mkdir C:\\ncs\\v3.3.0\\npm10xx\\include\\zephyr\\dt-bindings\\regulator",
          "mkdir C:\\ncs\\v3.3.0\\npm10xx\\zephyr",
        ]),

        para(""),
        heading2("4.2 复制驱动源文件"),
        para("将以下文件从源仓库复制到 npm10xx 模块对应路径："),
        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [4213, 4813],
          rows: [
            headerRow(["源文件（相对 npm10xx-zephyr/）", "目标路径（相对 npm10xx/）"], [4213, 4813]),
            dataRow(["drivers/charger/charger_npm10xx.c", "drivers/charger/charger_npm10xx.c"], [4213, 4813]),
            dataRow(["drivers/mfd/mfd_npm10xx.c", "drivers/mfd/mfd_npm10xx.c"], [4213, 4813], C_GREY_CELL),
            dataRow(["drivers/regulator/regulator_npm10xx.c", "drivers/regulator/regulator_npm10xx.c"], [4213, 4813]),
            dataRow(["drivers/sensor/nordic/npm10xx_adc/npm10xx_adc.c", "drivers/sensor/nordic/npm10xx_adc/npm10xx_adc.c"], [4213, 4813], C_GREY_CELL),
            dataRow(["dts/bindings/charger/nordic,npm10xx-charger.yaml", "dts/bindings/charger/nordic,npm10xx-charger.yaml"], [4213, 4813]),
            dataRow(["dts/bindings/mfd/nordic,npm10xx.yaml", "dts/bindings/mfd/nordic,npm10xx.yaml"], [4213, 4813], C_GREY_CELL),
            dataRow(["dts/bindings/regulator/nordic,npm10xx-regulator.yaml", "dts/bindings/regulator/nordic,npm10xx-regulator.yaml"], [4213, 4813]),
            dataRow(["dts/bindings/sensor/nordic,npm10xx-adc.yaml", "dts/bindings/sensor/nordic,npm10xx-adc.yaml"], [4213, 4813], C_GREY_CELL),
            dataRow(["include/zephyr/drivers/charger/npm10xx.h", "include/zephyr/drivers/charger/npm10xx.h"], [4213, 4813]),
            dataRow(["include/zephyr/drivers/mfd/npm10xx.h", "include/zephyr/drivers/mfd/npm10xx.h"], [4213, 4813], C_GREY_CELL),
            dataRow(["include/zephyr/drivers/sensor/npm10xx.h", "include/zephyr/drivers/sensor/npm10xx.h"], [4213, 4813]),
            dataRow(["include/zephyr/dt-bindings/regulator/npm10xx.h", "include/zephyr/dt-bindings/regulator/npm10xx.h"], [4213, 4813], C_GREY_CELL),
          ],
        }),

        para(""),
        heading2("4.3 创建模块 CMake/Kconfig 文件"),
        para("需要手动创建以下构建系统文件（不在源仓库中，且与 v4.3.0 独立 west workspace 不同）："),

        heading3("4.3.1 npm10xx/zephyr/module.yml"),
        note("cmake 键的值必须是包含 CMakeLists.txt 的目录路径（用 \".\"），不能写 \"CMakeLists.txt\" 文件名，否则 CMake 报错。"),
        ...codeBlock([
          "build:",
          "  kconfig: Kconfig",
          "  cmake: .",
          "  settings:",
          "    dts_root: .",
        ]),

        para(""),
        heading3("4.3.2 npm10xx/CMakeLists.txt"),
        ...codeBlock([
          "zephyr_include_directories(include)",
          "add_subdirectory(drivers)",
        ]),

        para(""),
        heading3("4.3.3 npm10xx/Kconfig"),
        ...codeBlock([
          "rsource \"drivers/Kconfig\"",
        ]),

        para(""),
        heading3("4.3.4 npm10xx/drivers/CMakeLists.txt"),
        ...codeBlock([
          "add_subdirectory_ifdef(CONFIG_CHARGER charger)",
          "add_subdirectory_ifdef(CONFIG_REGULATOR regulator)",
          "add_subdirectory_ifdef(CONFIG_SENSOR sensor)",
          "add_subdirectory_ifdef(CONFIG_MFD mfd)",
        ]),

        para(""),
        heading3("4.3.5 各驱动子目录"),
        para("每个驱动子目录（charger、mfd、regulator、sensor/nordic/npm10xx_adc）均需："),
        bullet("CMakeLists.txt：zephyr_library() + zephyr_library_sources_ifdef(CONFIG_XXX xxx.c)"),
        bullet("Kconfig：if XXX / rsource \"Kconfig.npm10xx\" / endif"),
        bullet("Kconfig.npm10xx：定义 CONFIG_ 符号，设置 depends on DT_HAS_NORDIC_NPM10XX_XXX_ENABLED"),

        pageBreak(),

        // ██ 5. 创建示例工程 ████████████████████████████████
        heading1("5. 创建 fuel_gauge 示例工程"),

        heading2("5.1 工程目录：C:\\ncs\\v3.3.0\\prj\\npm10xx_fuel_gauge\\"),
        para(""),

        heading3("5.1.1 CMakeLists.txt"),
        note("ZEPHYR_EXTRA_MODULES 必须在 find_package(Zephyr) 之前设置。EXTRA_DTC_OVERLAY_FILE 在 sysbuild 模式下必须显式设置，否则 app.overlay 可能被跳过。"),
        ...codeBlock([
          "cmake_minimum_required(VERSION 3.20.0)",
          "",
          "# 注册 npm10xx 为 Zephyr 额外模块",
          "list(APPEND ZEPHYR_EXTRA_MODULES \"C:/ncs/v3.3.0/npm10xx\")",
          "",
          "# sysbuild 模式下显式注册 overlay（避免 zephyr_get SYSBUILD LOCAL 屏蔽自动检测）",
          "set(EXTRA_DTC_OVERLAY_FILE \"${CMAKE_CURRENT_SOURCE_DIR}/app.overlay\")",
          "",
          "find_package(Zephyr REQUIRED HINTS $ENV{ZEPHYR_BASE})",
          "project(npm10xx_fuel_gauge)",
          "add_subdirectory(src)",
        ]),

        para(""),
        heading3("5.1.2 prj.conf"),
        ...codeBlock([
          "CONFIG_LOG=y",
          "CONFIG_SHELL=y",
          "CONFIG_LOG_CMDS=y",
          "CONFIG_I2C_SHELL=y",
          "CONFIG_CHARGER=y",
          "CONFIG_MFD=y",
          "CONFIG_SENSOR=y",
          "CONFIG_NRF_FUEL_GAUGE=y",
          "CONFIG_NRF_FUEL_GAUGE_VARIANT_SECONDARY_CELL=y",
          "CONFIG_REQUIRES_FLOAT_PRINTF=y",
          "CONFIG_MAIN_STACK_SIZE=1536",
        ]),

        para(""),
        heading3("5.1.3 app.overlay"),
        note("必须在 app.overlay 顶部 #include <zephyr/dt-bindings/gpio/gpio.h>，否则 GPIO_ACTIVE_LOW 等宏未定义，dtc 预处理器报错。"),
        ...codeBlock([
          "#include <zephyr/dt-bindings/gpio/gpio.h>",
          "#include \"i2c_config.dtsi\"",
          "",
          "&pmic_i2c {",
          "    npm1012: pmic@6a {",
          "        reg = <0x6a>;",
          "        compatible = \"nordic,npm10xx\";",
          "        #include \"pmic_interrupt.dtsi\"",
          "        charger {",
          "            compatible = \"nordic,npm10xx-charger\";",
          "            charging-enable;",
          "            term-voltage-microvolt = <4200000>;",
          "            charge-current-microamp = <10000>;",
          "            term-current-percent = \"6.25%\";",
          "        };",
          "        adc {",
          "            compatible = \"nordic,npm10xx-adc\";",
          "            thermistor-beta = <3434>;",
          "        };",
          "    };",
          "};",
        ]),

        pageBreak(),

        // ██ 6. 硬件适配 ████████████████████████████████████
        heading1("6. 硬件适配"),

        para("移植完成后，在编译前需根据实际硬件修改以下配置文件中的参数。"),
        para(""),
        heading2("6.1 I2C 配置（i2c_config.dtsi）"),
        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [2200, 2400, 4426],
          rows: [
            headerRow(["参数", "默认值", "说明"], [2200, 2400, 4426]),
            dataRow(["I2C 实例", "&i2c21", "改为目标芯片上连接 PMIC 的 I2C 实例，如 &i2c20、&i2c1 等"], [2200, 2400, 4426]),
            dataRow(["SDA 引脚", "NRF_PSEL(TWIM_SDA, 1, 11)", "P1.11 — 改为实际硬件连接的 GPIO 端口和引脚编号"], [2200, 2400, 4426], C_GREY_CELL),
            dataRow(["SCL 引脚", "NRF_PSEL(TWIM_SCL, 1, 12)", "P1.12 — 同上"], [2200, 2400, 4426]),
          ],
        }),

        para(""),
        heading2("6.2 PMIC 中断配置（pmic_interrupt.dtsi）"),
        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [2800, 3000, 3226],
          rows: [
            headerRow(["参数", "默认值", "说明"], [2800, 3000, 3226]),
            dataRow(["pmic-int-gpio-config", "<2 (GPIO_ACTIVE_LOW | GPIO_OPEN_DRAIN)>", "PMIC 侧 GPIO 编号（0-2）和电气特性"], [2800, 3000, 3226]),
            dataRow(["host-int-gpios", "<&gpio0 4 (GPIO_ACTIVE_LOW | GPIO_PULL_UP)>", "主机侧连接 PMIC IRQ 输出的 GPIO 引脚"], [2800, 3000, 3226], C_GREY_CELL),
          ],
        }),

        para(""),
        heading2("6.3 充电参数（app.overlay）"),
        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [3000, 2400, 3626],
          rows: [
            headerRow(["DTS 属性", "默认值", "说明"], [3000, 2400, 3626]),
            dataRow(["term-voltage-microvolt", "4200000 (4.2V)", "充电截止电压，按电池规格设置"], [3000, 2400, 3626]),
            dataRow(["charge-current-microamp", "10000 (10mA)", "快充电流，按电池容量/规格设置"], [3000, 2400, 3626], C_GREY_CELL),
            dataRow(["term-current-percent", "\"6.25%\"", "截止电流百分比（相对快充电流）"], [3000, 2400, 3626]),
            dataRow(["thermistor-beta", "3434", "NTC 热敏电阻 Beta 值，查电池/NTC 规格书"], [3000, 2400, 3626], C_GREY_CELL),
          ],
        }),

        para(""),
        heading2("6.4 电池模型与量程"),
        bullet("编辑 prj.conf 修改电池模型文件：CONFIG_APP_BATTERY_MODEL_FILENAME=\"battery_model_20mAh.inc\""),
        bullet("修改 IBAT 量程（默认 32mA）：CONFIG_APP_BATTERY_CURRENT_FULL_SCALE_MA=32  可选值：256 / 128 / 64 / 32"),

        pageBreak(),

        // ██ 7. 驱动 API 说明 ██████████████████████████████
        heading1("7. 驱动 API 说明"),

        heading2("7.1 驱动组件"),
        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [1800, 2800, 2000, 2426],
          rows: [
            headerRow(["驱动", "Kconfig 符号", "DT compatible", "头文件"], [1800, 2800, 2000, 2426]),
            dataRow(["MFD（父设备）", "CONFIG_MFD_NPM10XX", "nordic,npm10xx", "drivers/mfd/npm10xx.h"], [1800, 2800, 2000, 2426]),
            dataRow(["充电器", "CONFIG_CHARGER_NPM10XX", "nordic,npm10xx-charger", "drivers/charger/npm10xx.h"], [1800, 2800, 2000, 2426], C_GREY_CELL),
            dataRow(["稳压器", "CONFIG_REGULATOR_NPM10XX", "nordic,npm10xx-regulator", "dt-bindings/regulator/npm10xx.h"], [1800, 2800, 2000, 2426]),
            dataRow(["ADC 传感器", "CONFIG_NPM10XX_ADC", "nordic,npm10xx-adc", "drivers/sensor/npm10xx.h"], [1800, 2800, 2000, 2426], C_GREY_CELL),
          ],
        }),

        para(""),
        heading2("7.2 MFD 公共 API"),
        para("头文件：#include <zephyr/drivers/mfd/npm10xx.h>"),
        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [3800, 5226],
          rows: [
            headerRow(["函数", "说明"], [3800, 5226]),
            dataRow(["mfd_npm10xx_reset(dev)", "触发 PMIC 复位"], [3800, 5226]),
            dataRow(["mfd_npm10xx_get_reset_reason(dev, reason)", "读取上次复位原因（npm10xx_rstreas_t）"], [3800, 5226], C_GREY_CELL),
            dataRow(["mfd_npm10xx_hibernate(dev, mode)", "进入 Hibernate 模式（VBAT/VBUS_WAIT/VBUS_NOWAIT）"], [3800, 5226]),
            dataRow(["mfd_npm10xx_standby(dev, op)", "进入 / 退出 Standby1 / Standby2 模式"], [3800, 5226], C_GREY_CELL),
            dataRow(["mfd_npm10xx_manage_callback(dev, cb, enable)", "注册 / 注销 PMIC 事件回调（中断驱动）"], [3800, 5226]),
          ],
        }),

        para(""),
        heading2("7.3 重要事件宏（npm10xx_event_t / uint64_t）"),
        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [3600, 5426],
          rows: [
            headerRow(["宏", "含义"], [3600, 5426]),
            dataRow(["NPM10XX_EVENT_VBUSPRESENTPE", "VBUS 接入（上升沿）"], [3600, 5426]),
            dataRow(["NPM10XX_EVENT_VBUSPRESENTNE", "VBUS 移除（下降沿）"], [3600, 5426], C_GREY_CELL),
            dataRow(["NPM10XX_EVENT_CHGCOMPLETED", "充电完成"], [3600, 5426]),
            dataRow(["NPM10XX_EVENT_CHGERROR", "充电器错误"], [3600, 5426], C_GREY_CELL),
            dataRow(["NPM10XX_EVENT_SENSORBATDETECTEDPE", "检测到电池接入"], [3600, 5426]),
            dataRow(["NPM10XX_EVENT_SENSORBATDETECTEDNE", "检测到电池移除"], [3600, 5426], C_GREY_CELL),
          ],
        }),

        pageBreak(),

        // ██ 8. 构建与验证 ██████████████████████████████████
        heading1("8. 构建与验证"),

        heading2("8.1 使用 nRF Connect VS Code 插件"),
        bullet("在 Applications 面板点击 Add Build Configuration"),
        bullet("选择目标板卡（如 nrf54lm20dk/nrf54lm20b/cpuapp）"),
        bullet("Application 路径选 C:/ncs/v3.3.0/prj/npm10xx_fuel_gauge"),
        bullet("点击 Build 开始编译"),

        para(""),
        heading2("8.2 使用 west 命令行"),
        ...codeBlock([
          "# 激活 NCS 虚拟环境",
          ".venv\\Scripts\\Activate.ps1",
          "",
          "# 编译（以 nRF54LM20B DK 为例）",
          "west build -b nrf54lm20dk/nrf54lm20b/cpuapp ^",
          "           C:/ncs/v3.3.0/prj/npm10xx_fuel_gauge",
          "",
          "# 烧录",
          "west flash",
        ]),

        para(""),
        heading2("8.3 预期串口输出"),
        ...codeBlock([
          "[00:00:00.123,000] <inf> main: PMIC device ok",
          "[00:00:01.456,000] <inf> fuel_gauge: Charger idle",
          "[00:00:01.457,000] <inf> fuel_gauge: nRF Fuel Gauge version: x.x.x",
          "[00:00:02.457,000] <inf> fuel_gauge: V: 3.842, I: -0.005, T: 25.00, SoC: 68.34, TTE: 3600, TTF: -1",
        ]),
        note("电流符号约定：Zephyr sensor API 中放电为负值；nrf_fuel_gauge 库中充电为负值。代码中已做符号转换（parameters.i0 = -parameters.i0）。"),

        pageBreak(),

        // ██ 9. 常见问题与解决 ████████████████████████████
        heading1("9. 常见问题与解决（Troubleshooting）"),

        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [3400, 5626],
          rows: [
            headerRow(["错误信息", "原因与解决方法"], [3400, 5626]),
            dataRow([
              "cmake key has folder value \"CMakeLists.txt\" which does not contain a CMakeLists.txt file",
              "module.yml 中 cmake: 填写了文件名而不是目录路径。改为 cmake: .",
            ], [3400, 5626]),
            dataRow([
              "DEVICE_DT_GET_ONE 编译报错：size of unnamed array is negative",
              "app.overlay 未被加载，DTS 中没有对应 compatible 节点。在 CMakeLists.txt 中显式添加 set(EXTRA_DTC_OVERLAY_FILE ...app.overlay)。",
            ], [3400, 5626], C_GREY_CELL),
            dataRow([
              "dtc: GPIO_ACTIVE_LOW undeclared / GPIO macros 未定义",
              "app.overlay 或 pmic_interrupt.dtsi 中使用了 GPIO 宏，但未 include GPIO dt-bindings 头文件。在 app.overlay 顶部添加 #include <zephyr/dt-bindings/gpio/gpio.h>。",
            ], [3400, 5626]),
            dataRow([
              "PMIC device not ready",
              "I2C 地址或引脚配置错误，或 I2C 实例未 status = \"okay\"。检查 i2c_config.dtsi 中的实例和引脚。",
            ], [3400, 5626], C_GREY_CELL),
            dataRow([
              "Could not initialise fuel gauge (err -xxx)",
              "nrf_fuel_gauge 初始化失败，通常是 ADC 读取失败（I2C 通信问题）或电池模型格式不匹配。验证硬件连接，确认 CONFIG_APP_BATTERY_MODEL_FILENAME 对应文件存在。",
            ], [3400, 5626]),
          ],
        }),

        pageBreak(),

        // ██ 10. 回滚 ████████████████████████████████████
        heading1("10. 回滚说明"),

        para("本移植方案不修改任何 NCS 核心文件。如需回滚，只需删除两个目录："),
        ...codeBlock([
          "# 删除 npm10xx 模块",
          "Remove-Item -Recurse -Force C:\\ncs\\v3.3.0\\npm10xx",
          "",
          "# 删除示例工程",
          "Remove-Item -Recurse -Force C:\\ncs\\v3.3.0\\prj\\npm10xx_fuel_gauge",
        ]),
        para("删除后 NCS v3.3.0 恢复至原始状态，不影响其他工程。"),

        para(""),
        heading2("10.1 迁移到其他 NCS 版本"),
        para("迁移到不同 NCS 版本时，需重点验证以下 API 的兼容性："),
        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [2800, 6226],
          rows: [
            headerRow(["验证点", "说明"], [2800, 6226]),
            dataRow(["charger_prop_t API", "charger_get_prop / charger_set_prop 函数签名，CHARGER_PROP_* 枚举值"], [2800, 6226]),
            dataRow(["sensor_value API", "sensor_value_to_float / sensor_value_to_micro 宏是否仍存在"], [2800, 6226], C_GREY_CELL),
            dataRow(["mfd callback API", "mfd_npm10xx_event_callback 结构体成员是否有变动"], [2800, 6226]),
            dataRow(["nrf_fuel_gauge API", "nrf_fuel_gauge_init / _process / _ext_state_update 签名与结构体"], [2800, 6226], C_GREY_CELL),
            dataRow(["DTS bindings 格式", "nordic,npm10xx*.yaml 属性是否与新版 Zephyr binding schema 兼容"], [2800, 6226]),
          ],
        }),

        pageBreak(),

        // ██ 11. 附录 ████████████████████████████████████
        heading1("11. 附录"),

        heading2("11.1 nRF54LM20B 可用 I2C 实例"),
        para("以下为 nRF54LM20B SoC 上可用于连接外设的 I2C 实例（参考 nrf54lm20_a_b.dtsi）："),
        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [1600, 2000, 2000, 3426],
          rows: [
            headerRow(["标签", "寄存器基址", "中断号", "备注"], [1600, 2000, 2000, 3426]),
            dataRow(["i2c20", "0xC6000", "198", "与 spi20 / uart20 共享资源，uart20 默认启用"], [1600, 2000, 2000, 3426]),
            dataRow(["i2c21", "0xC7000", "199", "默认示例使用此实例（uart21 默认未启用）"], [1600, 2000, 2000, 3426], C_GREY_CELL),
            dataRow(["i2c22", "0xC8000", "200", "与 spi22 共享资源，spi22 被 Nordic 扩展 SPI 使用"], [1600, 2000, 2000, 3426]),
          ],
        }),

        para(""),
        heading2("11.2 关键路径速查"),
        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [3000, 6026],
          rows: [
            headerRow(["描述", "路径"], [3000, 6026]),
            dataRow(["npm10xx 模块根目录", "C:\\ncs\\v3.3.0\\npm10xx\\"], [3000, 6026]),
            dataRow(["Fuel Gauge 示例工程", "C:\\ncs\\v3.3.0\\prj\\npm10xx_fuel_gauge\\"], [3000, 6026], C_GREY_CELL),
            dataRow(["nrfxlib fuel gauge 库（NCS 内置）", "C:\\ncs\\v3.3.0\\nrfxlib\\nrf_fuel_gauge\\"], [3000, 6026]),
            dataRow(["nRF54LM20B 板级 DTS", "C:\\ncs\\v3.3.0\\zephyr\\boards\\nordic\\nrf54lm20dk\\"], [3000, 6026], C_GREY_CELL),
            dataRow(["nRF54LM20 SoC vendor DTS", "C:\\ncs\\v3.3.0\\zephyr\\dts\\vendor\\nordic\\nrf54lm20_a_b.dtsi"], [3000, 6026]),
            dataRow(["源仓库（原始驱动文件）", "C:\\work\\project_file\\EVEN\\npm10\\Even_Realities_nPM1012_Risk_Sampling_March_2026\\npm10xx-zephyr\\"], [3000, 6026], C_GREY_CELL),
          ],
        }),

        pageBreak(),

        // ██ 12. v3.3.0 新增内容与 OTP 操作模式 ███████████████████
        heading1("12. v3.3.0 新增内容与 OTP 操作模式"),

        heading2("12.1 本次新增内容概览"),
        bullet("新增 `src/otp_config.c`，实现 nPM10xx User OTP 的 shell 操作入口。"),
        bullet("新增 `npm10xx otp read` 命令，用于读取 RESET.CONFIG、BOOTMON、TPWRDN 以及 OTP lock 状态。"),
        bullet("新增 `npm10xx otp program` 命令，用于执行完整 OTP 编程序列，烧写 BOOTMON=Enabled。"),
        bullet("新增可选参数 `lock`，支持在配置完成后继续烧写 OTP 锁位，永久禁止后续 UICR 编程。"),
        bullet("更新 README，补充 OTP 模式用途、前提条件、使用方法和编程完成后的上电要求。"),

        para("TPWRDN=350 ms 在 nPM10 系列中对应 RESET.CONFIG[2:1] = 0b00，为出厂默认值。由于 OTP 仅支持 bit 从 0 写为 1，因此该目标值无需额外烧写，真正需要写入的只有 BOOTMON 对应的 UICR bit 85。"),
        note("OTP 为永久性操作。任何 bit 一旦烧写即不可恢复；若进一步烧写 OTP lock，则后续所有 UICR 编程都将被永久禁止。"),

        heading2("12.2 OTP 相关寄存器"),
        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [2300, 1200, 1800, 3726],
          rows: [
            headerRow(["寄存器", "地址", "关键字段", "说明"], [2300, 1200, 1800, 3726]),
            dataRow(["RESET.CONFIG", "0xDF", "BOOTMON / TPWRDN", "目标配置寄存器；BOOTMON 对应 UICR bit 85，TPWRDN[1:0] 对应 UICR[87:86]"], [2300, 1200, 1800, 3726]),
            dataRow(["OTP.TASKS", "0xEC", "PROG", "触发单 bit UICR 编程"], [2300, 1200, 1800, 3726], C_GREY_CELL),
            dataRow(["OTP.EVENTS_UICR_SET", "0xED", "USERPROGSUCC", "编程成功事件；bit4=1 表示本次烧写成功"], [2300, 1200, 1800, 3726]),
            dataRow(["OTP.PROGMODE", "0xF1", "STATUS", "OTP 用户编程模式状态，Active=1"], [2300, 1200, 1800, 3726], C_GREY_CELL),
            dataRow(["OTP.LOCK", "0xF2", "STATE", "配置 USER OTP lock，用于烧写锁 bit（UICR bit 92）"], [2300, 1200, 1800, 3726]),
            dataRow(["OTP.READLOCK", "0xF3", "STATE", "只读锁状态寄存器，用于查询是否已锁定"], [2300, 1200, 1800, 3726], C_GREY_CELL),
            dataRow(["OTP.REQUEST", "0xF4", "USERPROGMODE", "进入/退出 OTP 用户编程模式"], [2300, 1200, 1800, 3726]),
            dataRow(["OTP.ADDR0/ADDR1", "0xF5/0xF6", "LSB/MSB", "配置将要烧写的 UICR bit 地址"], [2300, 1200, 1800, 3726], C_GREY_CELL),
          ],
        }),

        heading2("12.3 OTP Shell 使用方法"),
        para("编译并烧录固件后，通过串口终端进入 Zephyr Shell，使用以下命令操作 OTP："),
        ...codeBlock([
          "# 读取当前 OTP/RESET 配置状态",
          "npm10xx otp read",
          "",
          "# 编程 BOOTMON=Enabled（TPWRDN=350ms 为默认值，无需烧写）",
          "npm10xx otp program",
          "",
          "# 编程 BOOTMON 后同时烧写 OTP lock bit",
          "npm10xx otp program lock",
        ]),

        heading3("12.3.1 npm10xx otp read"),
        para("该命令读取 RESET.CONFIG 寄存器和 OTP.READLOCK 状态寄存器，输出当前 BOOTMON、TPWRDN 和 OTP 是否已锁定。"),
        ...codeBlock([
          "RESET.CONFIG (0xDF) = 0x01",
          "  BOOTMON  [bit 0]   : Enabled",
          "  TPWRDN   [bits 2:1]: 350 ms",
          "OTP.READLOCK (0xF3) = 0x00  (STATE=Not burned)",
        ]),

        heading3("12.3.2 npm10xx otp program"),
        para("该命令实现数据手册 4.2.12 中的 UICR programming sequence：检查 VBUS、设置最大 VBUSILIM、读取结温、进入 OTP 编程模式、烧写 UICR bit 85、退出编程模式。"),
        bullet("需要外部 VBUS 供电，电压需满足 VUICRPROG 规格。"),
        bullet("结温必须处于 -40 °C 到 +40 °C 之间。"),
        bullet("执行完成后必须移除 VBUS 并重新上电，新的 UICR 配置才会生效。"),

        heading3("12.3.3 npm10xx otp program lock"),
        para("若用户希望在配置完成后彻底防止后续 UICR 被再次编程，可追加 `lock` 参数。程序会在 BOOTMON 烧写完成后继续执行数据手册 sequence 的第 11 步，烧写 OTP.LOCK.STATE（UICR bit 92）。"),
        note("一旦执行 `npm10xx otp program lock` 成功，后续所有 UICR 配置将永久不可修改。仅当量产配置已确认最终版本时才建议使用。"),

        heading2("12.4 OTP 编程序列与实现对应"),
        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [1000, 5200, 2826],
          rows: [
            headerRow(["步骤", "数据手册要求", "工程实现"], [1000, 5200, 2826]),
            dataRow(["1-3", "连接 VBUS，设置最大 SYSREG 输入限流并检查结温", "`cmd_otp_program()` 中使用 charger API 判断 VBUS，并写 `REG_SYSREG_VBUSILIM=0x03`，随后调用 `read_die_temp_mC()`"], [1000, 5200, 2826]),
            dataRow(["4-5", "写 `OTP.REQUEST.USERPROGMODE=1` 并轮询 `OTP.PROGMODE.STATUS=1`", "通过 `poll_register_bit()` 等待 OTP 编程模式激活"], [1000, 5200, 2826], C_GREY_CELL),
            dataRow(["6-10", "清事件、写地址、触发 `OTP.TASKS.PROG`、检查 `OTP.EVENTS_UICR_SET`", "封装为 `otp_program_uicr_bit()`，用于烧写 BOOTMON bit 85"], [1000, 5200, 2826]),
            dataRow(["11", "可选烧写 `OTP.LOCK.STATE` 防止后续编程", "`npm10xx otp program lock` 时再次调用 `otp_program_uicr_bit()` 烧写 UICR bit 92"], [1000, 5200, 2826], C_GREY_CELL),
            dataRow(["12-15", "退出编程模式、移除 VBUS、重新上电", "命令结束时提示用户 Remove VBUS + power-cycle"], [1000, 5200, 2826]),
          ],
        }),

        para(""),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 600 },
          children: [
            new TextRun({ text: "— 文档结束 —", font: "Arial", size: 18, color: "999999", italics: true }),
          ],
        }),
      ],
    },
  ],
});

Packer.toBuffer(doc).then(buffer => {
  fs.writeFileSync("C:/ncs/v3.3.0/prj/npm10xx_fuel_gauge/npm10xx_porting_guide.docx", buffer);
  console.log("Document created: npm10xx_porting_guide.docx");
}).catch(err => {
  console.error("Error:", err);
  process.exit(1);
});
