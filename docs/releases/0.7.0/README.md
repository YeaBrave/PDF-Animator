# 0.7.0

状态：本地已构建并通过自动测试，等待人工验收后推送与发布。

## 产物

| 平台 | 文件 |
|---|---|
| Windows x64 | `PDF-Animator-Windows-x64-Setup-0.7.0.exe`（NSIS 安装程序）、便携版 zip |
| macOS Apple 芯片 | `PDF-Animator-macOS-Apple-Silicon-0.7.0.dmg` + 自更新用 `.zip` |
| macOS Intel | `PDF-Animator-macOS-Intel-0.7.0.dmg` + 自更新用 `.zip` |
| Web | 仓库源码，`打开本地Web.command` |

`latest.json` 由 `scripts/write-release-manifest.mjs` 从上述文件生成，含 sha256 与大小。

## 验证

- `npm test`：通过；`vue-tsc` 无错；Vite 构建通过。
- 九至十五页：前 8 页零位移（原生 412 个图层逐一比对），延展层 358 个图层就位。
- macOS 两种架构编译通过，Apple 芯片包启动正常。
- Windows 交叉编译通过，PE 内含 0.7.0。

## 未验证

- 触控板手感、Windows 实机、更新器的下载与替换（需要一次真实发布）。
