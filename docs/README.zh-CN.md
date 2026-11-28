<div align="center">
  <img src="assets/brand.svg" alt="PDF Animator" width="760">
  <h1>PDF Animator · 文献动效工作台</h1>
  <p><strong>把文献里的重点，变成观众看得懂的镜头。</strong></p>
  <p>本地网页版 · macOS 原生 · Windows 原生</p>
  <p><a href="../README.md">English</a> · 简体中文 · <a href="README.ja.md">日本語</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a></p>
</div>

[![产品混剪](assets/product-demo-poster.jpg)](assets/product-demo.mp4)

[观看产品混剪 · 约64秒](assets/product-demo.mp4)

![真实工作台](assets/workbench.png)

PDF Animator 面向研究解读、课程、报告和文档演示：导入原件、标出重点、编排镜头，再导出视频。不必为每段内容重新搭建关键帧。

## 核心能力

- **混合导入**：PDF、JPEG、PNG、独立静态 SVG 可一起导入、追加；源文件不改写。图片不设固定源像素门槛，但仍受内存、文件大小和输出时长约束。
- **13 种运镜预设**：标注锚定原页内容，预览和输出使用相同工程参数。
- **七种标注**：高亮、下划线、选框、箭头、文字、聚光灯、圆形序号。可直接拖动，调颜色、不透明度、粗细、字号、描边和羽化。
- **磁性时间轴**：拖片段本体重排、拖边缘调整完整镜头时长，后续自动贴合，不裁剪文献内容。
- **多处联动**：顶栏属性、画布、右侧标注列表和时间轴共用选择、删除、撤销。
- **真实视频输出**：1080/4K、四画幅、60fps；深浅底 H.264 MP4，透明底 ProRes 4444 MOV。
- **本地优先**：网页服务只监听回环地址；原生端不套 WebView，不依赖安装 Node.js 或浏览器。
- **六语言**：英文、简体中文、日文、德文、法文、西班牙文，新安装默认英文，可保存语言偏好。

![真实操作](assets/workflow.gif)

演示使用软件自带的示例 PDF，来自真实运行界面。示例图表只用于展示功能，不代表研究结论。

## 网页版快速安装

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

## 原生端编译

在安装 Xcode Command Line Tools 的 Mac 上：

~~~sh
bash desktop-native/tools/build-macos.sh ./release/mac-arm64 arm64
bash desktop-native/tools/build-macos.sh ./release/mac-intel x86_64
bash desktop-native/windows/build.sh ./release/windows
~~~

Windows 命令是 macOS 上的固定交叉构建方案，不是 PowerShell 命令。详细依赖和包装见 [BUILD.md](BUILD.md)。

macOS 使用原生 Metal 和 AVFoundation/VideoToolbox；Windows 使用 D3D11/Direct2D、PDFium/WIC/LunaSVG，并在驱动支持时优先硬件 H.264。无需安装 CUDA Toolkit；透明 ProRes 压缩仍由 CPU 完成。具体硬件速度以实际设备为准。

## 说明、贡献与鸣谢

- [完整使用教程](USER_GUIDE.md) · [源码构建](BUILD.md) · [参与贡献](../CONTRIBUTING.md)
- 用户数据、开发记录、临时输出、依赖缓存和构建结果不在这份公开源码中。
- 相机运行数据是正常产品源码的一部分，保留以确保原生运镜完整。
- 原生包默认本地签名，不是 Apple 公证发行；Intel 实机和 Windows 独立显卡需按设备核验。

项目自有源码采用 **[MIT](../LICENSE)**。第三方依赖保留原许可；特别是 **Remotion 使用其独立的 Free/Company 许可，不是 MIT**。请阅读 [第三方许可](../THIRD_PARTY_NOTICES.md)。

感谢 PDF.js、Remotion、Astryx、React Timeline Editor、PDFium、LunaSVG、FFmpeg、OpenH264、CapCap 等项目。完整角色、来源和许可见 [鸣谢](ACKNOWLEDGMENTS.md)。

维护者：[YeaBrave](https://github.com/YeaBrave)。
