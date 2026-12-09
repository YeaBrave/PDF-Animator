<div align="center">
  <img src="assets/brand.svg" alt="PDF Animator" width="760">
  <h1>PDF Animator · 文献动效工作台</h1>
  <p><strong>把文献里的重点，变成观众看得懂的镜头。</strong></p>
  <p>本地网页版 · macOS 原生 · Windows 原生</p>
  <p><a href="../README.md">English</a> · 简体中文 · <a href="README.ja.md">日本語</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a></p>
</div>

PDF Animator 面向研究解读、课程、报告和文档演示：导入原件、标出重点、编排镜头，再导出视频。不必为每段内容重新搭建关键帧。

## 0.7.1 更新

- **9–15 页不再打乱前 8 页。** 加第 9 页时，前面已排好的八张纹丝不动；多出来的纸按预设自己的节奏在堆后张开，四种画幅都成立。
- **触控板手势。** 成片画布与标注画布支持双指平移、捏合缩放；网页版支持 ⌘/Ctrl+滚轮缩放与缩放后双指平移；双击回到适配。
- **定位即播放。** 一个开关：镜头直接落在标注上，不再先飞一段再画。
- **版本栏固定。** 版本号是静态标签，「检查更新」是独立按钮。
- **macOS 应用内更新。** 读发布清单、校验 SHA-256，退出后由助手替换应用包；替换失败自动恢复旧版本。
- **15 页上限。** 单个预设最多编排 15 页，旧草稿在载入时自动截断，不再报错。
- **检查更新有回话。** 手动检查后，结果（已是最新 / 发现新版本 / 暂时无法检查）直接显示在版本号旁边。

[完整更新日志](../CHANGELOG.md) · [全部发布](https://github.com/YeaBrave/PDF-Animator/releases)

## 下载并开始使用

按设备选择即可。**桌面安装包已包含运行组件，无需另外安装 Node.js、Python、浏览器或 FFmpeg。**

| 你的设备 | 直接下载 | 如何打开 |
|---|---|---|
| **Windows 10/11 · 64 位** | **[下载 Windows 安装程序（.exe）](https://github.com/YeaBrave/PDF-Animator/releases/download/v0.7.1/PDF-Animator-Windows-x64-Setup-0.7.1.exe)** | 运行安装程序，再从开始菜单打开 PDF Animator。 |
| **Mac · Apple 芯片（M1 / M2 / M3 / M4 / M5…）** | **[下载 Apple 芯片版（.dmg）](https://github.com/YeaBrave/PDF-Animator/releases/download/v0.7.1/PDF-Animator-macOS-Apple-Silicon-0.7.1.dmg)** | 打开磁盘映像，拖入 Applications，然后打开应用。 |
| **Mac · Intel 芯片** | **[下载 Intel 芯片版（.dmg）](https://github.com/YeaBrave/PDF-Animator/releases/download/v0.7.1/PDF-Animator-macOS-Intel-0.7.1.dmg)** | 打开磁盘映像，拖入 Applications，然后打开应用。 |
| **Web · 在本机浏览器运行** | **[网页版安装说明](INSTALL.md#web)** | 首次安装一次，也可交给智能体完成。 |

不知道 Mac 芯片？点击 **苹果菜单 → 关于本机**：“芯片 Apple M…”选 Apple 版，“处理器 Intel…”选 Intel 版。 [安装详情](INSTALL.md) · [全部发布下载](https://github.com/YeaBrave/PDF-Animator/releases/latest)

觉得好用的话，欢迎 [点个 Star ⭐ 支持项目](https://github.com/YeaBrave/PDF-Animator/stargazers)。

[![产品动效预览](assets/product-overview.gif)](assets/product-demo.mp4)

[观看完整产品混剪 · 64 秒](assets/product-demo.mp4)

### 动效演示

| 运镜演示 | 重点标注 | 文献编排 |
|---|---|---|
| ![运镜演示](assets/demo-camera.gif) | ![重点标注](assets/demo-highlight.gif) | ![文献编排](assets/demo-layout.gif) |

### 完整工作台

**English 界面**

![English 界面](assets/workbench.png)

**简体中文界面**

![简体中文界面](assets/workbench-zh.png)

在软件顶部切换语言；导入的文献内容保持原语言。

## 核心能力

- **混合导入**：PDF、JPEG、PNG、独立静态 SVG 可一起导入、追加；源文件不改写。图片不设固定源像素门槛，但仍受内存、文件大小和输出时长约束。
- **13 种运镜预设**：标注锚定原页内容，预览和输出使用相同工程参数。
- **七种标注**：高亮、下划线、选框、箭头、文字、聚光灯、圆形序号。可直接拖动，调颜色、不透明度、粗细、字号、描边和羽化。
- **磁性时间轴**：拖片段本体重排、拖边缘调整完整镜头时长，后续自动贴合，不裁剪文献内容。
- **多处联动**：顶栏属性、画布、右侧标注列表和时间轴共用选择、删除、撤销。
- **真实视频输出**：1080/4K、四画幅、60fps；深浅底 H.264 MP4，透明底 ProRes 4444 MOV。
- **本地优先**：网页服务只监听回环地址；原生端不套 WebView，不依赖安装 Node.js 或浏览器。
- **六语言**：英文、简体中文、日文、德文、法文、西班牙文，新安装默认英文，可保存语言偏好。

### 透明通道：接到你的画面里

| 纸张堆叠 | 资料墙 |
|---|---|
| ![纸张堆叠](assets/alpha-stack.gif) | ![资料墙](assets/alpha-wall.gif) |
| **期刊编排** | **竖屏构图** |
| ![期刊编排](assets/alpha-journal.gif) | ![竖屏构图](assets/alpha-portrait.gif) |

这些 GIF 使用真实导出的透明通道叠在不同背景上，不是绿幕抠像，也不是把棋盘格烘进视频。网页动图仅用于预览；软件透明导出为 **ProRes 4444 MOV**。

演示使用软件自带的示例 PDF，来自真实运行界面。示例图表只用于展示功能，不代表研究结论。

## 本地网页版安装（可选）

桌面用户直接下载上方安装包即可，无需以下构建步骤。下列说明仅适用于本地运行 Web 版。

准备 Node.js 22.22.3（22.x）、Chrome/Edge、FFmpeg 和 ffprobe。macOS 可安装 brew install node@22 ffmpeg；Windows 使用对应安装程序或包管理器，并确保 ffmpeg/ffprobe 位于 PATH。

进入解压或克隆后的源码目录：

~~~sh
npm ci
npm run prepare:assets
npm run build:runtime
npm run build
npm start
~~~

打开 **http://127.0.0.1:5201/**。开发界面可在准备资源后运行 npm run dev，默认端口 5198。

### 让智能体帮你安装

把源码目录交给智能体，并复制：

~~~text
请安装并运行当前目录的 PDF Animator。
先读 README.md、docs/BUILD.md 和 THIRD_PARTY_NOTICES.md。
检查 Node.js 22.22.3（22.x）、Chrome/Edge、ffmpeg、ffprobe。
依次执行 npm ci、npm run prepare:assets、npm run build:runtime、
npm run build、npm start，并打开程序输出的本地地址。
服务只监听127.0.0.1，不要公开端口。
不要删除、移动或复制现有用户草稿与 .literature-final-data。
缺依赖时先说明具体安装步骤；结束报告真实地址和执行结果。
~~~

## 做出第一条文献动效

1. 用单一导入按钮选择 PDF 或图片，勾选需要的页。
2. 拖动左侧卡片设定堆叠入场顺序。
3. 点击页卡或工具进入原页；滚轮缩放，中键拖动平移。
4. 对真实文字添加标注；拖动已有标注定位，Shift 可在已有标注上绘制。
5. 从时间轴或右侧列表选镜头，在顶部修改属性。
6. 拖边缘调时长、拖本体换镜头顺序。镜头顺序与卡片入场顺序独立。
7. 预览，选画幅与质量，先选保存路径，再执行导出。

Delete/Backspace 删除选中标注；Cmd/Ctrl+Z 撤销，Cmd+Shift+Z、Ctrl+Shift+Z 或 Ctrl+Y 重做。文本框内保留系统文字编辑。一次拖动或滑块编辑对应一步撤销；网页导入/追加素材后开启新历史。

聚光灯覆盖整个成片画布，当前页的孔随原页姿态投影；第二个孔不会让第一个孔重新变暗。换页和退场时遮罩淡出。透明 MOV 的纸外区域保留真实半透明遮罩，退出后恢复透明。

## 输出规格

| 画幅 | 1080 | 4K |
|---|---|---|
| 16:9 | 1920 × 1080 | 3840 × 2160 |
| 9:16 | 1080 × 1920 | 2160 × 3840 |
| 4:3 | 1440 × 1080 | 2880 × 2160 |
| 3:4 | 1080 × 1440 | 2160 × 2880 |

全部60fps。透明 ProRes 文件较大；不需要透明时选 MP4。项目最长五分钟，无音频时间轴。

## 从源码构建（开发者）

普通用户直接下载 [发布页安装包](https://github.com/YeaBrave/PDF-Animator/releases/latest)。以下命令只用于自行编译。

<details>
<summary>展开原生端构建命令</summary>

在安装 Xcode Command Line Tools 的 Mac 上：

~~~sh
bash desktop-native/tools/build-macos.sh ./release/mac-arm64 arm64
bash desktop-native/tools/build-macos.sh ./release/mac-intel x86_64
bash desktop-native/windows/build.sh ./release/windows
~~~

Windows 命令是 macOS 上的固定交叉构建方案，不是 PowerShell 命令。详细依赖和包装见 [BUILD.md](BUILD.md)。

macOS 使用原生 Metal 和 AVFoundation/VideoToolbox；Windows 使用 D3D11/Direct2D、PDFium/WIC/LunaSVG，并在驱动支持时优先硬件 H.264。无需安装 CUDA Toolkit；透明 ProRes 压缩仍由 CPU 完成。具体硬件速度以实际设备为准。

</details>

## 说明、贡献与鸣谢

- [完整使用教程](USER_GUIDE.md) · [源码构建](BUILD.md) · [参与贡献](../CONTRIBUTING.md)
- 用户数据、开发记录、临时输出、依赖缓存和构建结果不在这份公开源码中。
- 相机运行数据是正常产品源码的一部分，保留以确保原生运镜完整。
- 原生包默认本地签名，不是 Apple 公证发行；Intel 实机和 Windows 独立显卡需按设备核验。

项目自有源码采用 **[MIT](../LICENSE)**。第三方依赖保留原许可；特别是 **Remotion 使用其独立的 Free/Company 许可，不是 MIT**。请阅读 [第三方许可](../THIRD_PARTY_NOTICES.md)。

感谢 PDF.js、Remotion、Astryx、React Timeline Editor、PDFium、LunaSVG、FFmpeg、OpenH264、CapCap 等项目。完整角色、来源和许可见 [鸣谢](ACKNOWLEDGMENTS.md)。

维护者：[YeaBrave](https://github.com/YeaBrave)。
