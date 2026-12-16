[![PenLab · 根据笔杆运动复原笔迹。动画取自 363 帧模拟视频的估计轨迹。](artwork/penlab.svg)](research/ASTRA.md)

<p align="center"><strong>笔尖被手挡住了，只看笔杆，还能认出写了什么吗？</strong></p>
<p align="center">
  <a href="research/ASTRA.md"><b>5.4 测试报告</b></a> &nbsp; · &nbsp;
  <a href="research/case-d3/">看九张对照图</a> &nbsp; · &nbsp;
  <a href="https://github.com/MatFaye/PenLab/raw/refs/heads/astra/barrel-offline/downloads/PenLab-Windows-x64.zip">Windows x64</a> &nbsp; · &nbsp;
  <a href="https://github.com/MatFaye/PenLab/raw/refs/heads/astra/barrel-offline/downloads/PenLab-Android.apk">Android</a> &nbsp; · &nbsp;
  <a href="README.md">English</a>
</p>

**5.4 测试版** 从用户选定的画面里跟踪笔杆，用书写声估计落笔区间，把运动轨迹画成字，再由 PP-OCRv6 在本机试读中英文。它会同时给出不查词表的拼写和独立轨迹模型的答案。

## 用同一段录像做九次对照

[下载 D3 复算记录](https://github.com/MatFaye/PenLab/raw/refs/heads/astra/barrel-offline/research/replays/browser-D3.json)，打开 5.4，选择「导入记录或粘贴数据」并开始识别。记录不含原视频、原声或候选词。点开「查看不同切法的结果」，比较下图第一格和第六格。

[![同一条笔杆轨迹的九种重画结果。橙点表示段落起点。](research/case-d3/views.svg)](research/case-d3/)

**多留一帧，首选从 `above` 变成了 `there`。** 如果完全去掉声音，程序只分出两组，首选是 `der`。[查看声音时间轴、对照实验与重跑脚本](research/case-d3/)。

## 用自己的视频

1. 选择一段不超过 30 秒的书写。固定机位，尽量保留摩擦声。拖动分界线并检查全程，确保笔尖、影子、字迹和答案字幕在保留区外。请先获得书写者许可。
2. 选择中文或英文，确认裁切后开始识别。需要时在首帧从下往上标记笔杆的两个位置。选姓名或自造词时可以关闭英文词表。
3. 比较直接读图、词表候选和独立模型。调整每字笔画数、空格、方向或外推距离，观察哪些读数稳定。手机默认用完整模型，快速预览可手动开启。
4. **导出笔画 JSON** 可交换按时间排列的坐标。**完整记录** 另存杆姿态、音量特征、设置和候选。**复制给 AI** 只带笔画和分组。轨迹也能透露内容，请审阅后分享。

## 实际能读出什么

| 输入 | 5.4 首选 | 证据范围 |
| --- | --- | --- |
| 4 段裁切后的公开实拍 | 浏览器 4/4，FFmpeg 解码 3/4 | 3 段写同一个词。L3 在两条路径分别为 a 和 d |
| 两段 X 原帖的无声回放 | 0/2 | OrionStar、Hello World 均漏分 |
| 第一财经过程图的手工描点 | 第一财经 | 12 种画法中 11 种整行一致，仅 1 份输入 |

这些样本的答案已知，尚无未公开实拍盲测。[5.4 测试记录](research/ASTRA.md) · [逐条 CSV](research/barrel-results.csv) · [5.3 旧流程的模拟挑战](research/README.md)

## 下载 5.4 测试版

| 平台 | 运行方法 |
| --- | --- |
| [网页源码](docs/) | 在下方启动本地网页，待显示「可离线使用」。[GitHub Pages](https://matfaye.github.io/PenLab/) 仍是 5.3 稳定版。 |
| [Windows x64 · ZIP](https://github.com/MatFaye/PenLab/raw/refs/heads/astra/barrel-offline/downloads/PenLab-Windows-x64.zip) | **完整解压**后打开 `PenLab.exe`。面向 Windows 10/11，依赖 .NET Framework 4.8 和 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。EXE 未做发行商签名。 |
| [Android · APK](https://github.com/MatFaye/PenLab/raw/refs/heads/astra/barrel-offline/downloads/PenLab-Android.apk) | Android 8 及以上，建议更新系统 WebView。项目自行签名，未申请联网、相机或麦克风权限。 |

两个包中 67 个网页文件均与本分支一致。已通过桌面 Chrome 断网测试，Windows 和 Android 的真机启动、选片、识别和保存仍待验证。[校验值](downloads/SHA256SUMS) · [构建说明](native/README.md)

## 本地运行

安装 Python 3 后，在项目根目录执行下方命令，再打开 [localhost:8000](http://localhost:8000/)。

```bash
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

无需 API 密钥或推理服务器。网页首次加载需要获取约 20.5 MB 资源。[跟踪器](docs/rod.js) · [重画与识字](docs/ocr/motion.js) · [数据和模型许可](docs/NOTICE.txt)
