[![PenLab · 根据笔杆运动复原笔迹。动画取自 363 帧模拟视频的估计轨迹。](artwork/penlab.svg)](https://matfaye.github.io/PenLab/)

<p align="center"><strong>笔尖被手挡住了，只看笔杆，还能认出写了什么吗？</strong></p>
<p align="center">
  <a href="https://matfaye.github.io/PenLab/"><b>打开 PenLab</b></a> &nbsp; · &nbsp;
  <a href="https://matfaye.github.io/PenLab/#bench">挑战盲测</a> &nbsp; · &nbsp;
  <a href="https://github.com/MatFaye/PenLab/raw/refs/heads/main/downloads/PenLab-Windows-x64.zip">Windows x64</a> &nbsp; · &nbsp;
  <a href="https://github.com/MatFaye/PenLab/raw/refs/heads/main/downloads/PenLab-Android.apk">Android</a> &nbsp; · &nbsp;
  <a href="README.md">English</a>
</p>

PenLab 从视频里追踪笔杆，估计笔尖走过的路径，再给出可能的英文单词。每个字母是怎么分出来的、哪一笔跟丢了、词库改了什么，都可以回放检查。视频、声音和候选词留在本机。

## 先让它猜一次

点 **用示例试跑**。[这段约 12 秒的模拟视频](docs/assets/barrel.mp4) 只拍到有两条色带的笔杆，全程看不到笔尖和字迹。上方动画回放的是估计轨迹，试跑时程序会从视频重新计算。

| 观察到的信息 | 实际输出 |
| --- | --- |
| 363 帧，无声 | 切出 4 个字母区间 |
| 每段各取最高分 | `m` &nbsp; `a` &nbsp; `t` &nbsp; `k` |
| 用词库做整词排序 | **math** · mark · mask · meta · hath |

末笔单独看更像 **k**，组合成词时 **math** 排到了第一。可以关闭词频先验、检查各段的备选字母，看这个结果有多依赖语言信息。

再试试 [盲测第 08 段](https://matfaye.github.io/PenLab/#bench)。先数一数它划分了几个字母，再点 **揭晓答案**。这次错误从分段就开始了。

## 现在有多准

| 自动识别 | 首选命中 | 测了什么 |
| --- | ---: | --- |
| [模拟视频](research/round3-results.csv) | **180 / 200** | 40 个词库内单词，每个词以 5 种条件重复渲染 |
| [真实录像](research/camera.csv) | **1 / 6** | 6 段已知答案的样例，3 段写的是同一个词。最初两段原帖均未命中 |

**实拍识别仍处于实验阶段。** 模拟画面有两条清晰色带，没有手、阴影或相机抖动。实拍样本太少、内容重复，无法据此估计新录像的命中率。候选分值只用于排序，未经概率校准。

在 200 段模拟视频里，逐字母拼接命中 102 段，整词排序后首选命中 180 段，前五命中 187 段。和 5.2 相比，5.3 改对 37 段、改错 1 段。主要改进来自识别带弧度的抬笔动作。[查看逐段数据与复现实验 →](research/README.md)

## 用自己的视频

1. **拍摄**一个英文字母或一个不超过 12 个字母的英文单词。固定机位，让笔杆上两个对比清晰的标记保持可见。每次选取最长 30 秒，建议用 H.264 MP4。
2. **检查跟踪点**。如果标记漂移，先点靠近笔尖的 A，再点同一笔杆上较远的 B。笔尖位置按 `A + r(A − B)` 估计，其中 `r` 是笔尖到 A 的距离与 A 到 B 的距离之比。透视变化和笔杆翻转都会引入误差。
3. **检查分段**。有可用摩擦声时程序会参考音轨，无声时依靠运动。调整方向、字母数或分界，比较前后结果。
4. **复核**。完整 JSON 能从已跟踪的点重新计算，CSV 保存时间序列，SVG 保存轨迹。也可复制去掉答案的记录交给其他人或 AI 独立判断。轨迹本身可能泄露书写内容，请只分析获得授权的录像。

## 下载 5.3.0

| 平台 | 运行方法 |
| --- | --- |
| [网页](https://matfaye.github.io/PenLab/) | 在较新的浏览器中打开，页首可以切换中文和英文。 |
| [Windows x64 · ZIP](https://github.com/MatFaye/PenLab/raw/refs/heads/main/downloads/PenLab-Windows-x64.zip) | **完整解压**后打开 `PenLab.exe`。面向 Windows 10/11，依赖 .NET Framework 4.8 和 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。EXE 未做发行商签名。 |
| [Android · APK](https://github.com/MatFaye/PenLab/raw/refs/heads/main/downloads/PenLab-Android.apk) | Android 8 及以上，建议更新系统 WebView。项目自行签名，未申请联网、相机或麦克风权限。 |

两个安装包与网页共用识别程序、模型和样例。装好系统运行环境即可离线分析。本次已验证浏览器流程和包内文件一致性，尚未在两种系统的真机上试装。[校验值](downloads/SHA256SUMS) · [构建方法](native/README.md)

## 本地运行

安装 Python 3 后，在项目根目录执行下方命令，再打开 [localhost:8000](http://localhost:8000/)。

```bash
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

[跟踪与分类](docs/engine.js)、[视频处理](docs/analyze.js) 和 [复核记录](docs/records.js) 都在本机运行，无需 API 密钥或推理服务器。

训练数据来自 UJI Pen Characters 和 Character Trajectories。词库使用 SCOWL 和 Peter Norvig 的词频资料。[数据来源、处理与署名](docs/NOTICE.txt) · [SCOWL 许可](docs/model/SCOWL-license.txt)
