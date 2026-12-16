# PenLab 5.4 beta ｜识别结果与复现方法

2026-12-16 · [分支](https://github.com/MatFaye/PenLab/tree/astra/barrel-offline) · [D3 图解与反查](case-d3/) · [原始结果表](barrel-results.csv) · [可重算记录](replays/) · [安装包](../downloads/)

**四段有声公开录像在这次浏览器全流程测试中首选命中 4 段，改用 FFmpeg 解码后命中 3 段。两个无声的 X 示例都未读出整句。** 这些影像的答案已知，并且参与了调试。四条录像中只有两种不同文本，不能据此估算未见实拍的准确率。

## 从视频到候选

1. 用户先检查整段视频，设置固定裁切，排除笔尖、影子和字迹。跟踪器只接收保留区，先按原尺寸裁切，再缩小。程序不能自动证明遮挡完整。单段最长 30 秒，30 Hz，长边最多 576 像素。
2. [笔杆跟踪](../docs/rod.js) 以平行边缘定位杆轴，对邻帧做金字塔双向光流和约束仿射拟合，降低皮肤及离群点的影响。导出的是轴上锚点和轴向变化。前端没有用笔夹末端替代笔尖，检测失败会提示重新标记或换片。镜头切换后重新初始化。
3. [分段](../docs/strict.js) 按声音或运动提取接触区间，尝试合并补点和横划，按行进间距和时间分词，允许手动设置每字笔画数和每词字母数。中文用整行识别，分组也供独立笔画模型使用。
4. [重画与比较](../docs/ocr/motion.js) 默认用 12 种画法处理主图，其他视图每组 4 种。最多 9 个视图，每个词最多 44 次前向计算。在切换、短片或重复几何下可能少于 9 个。快速预览是显式选项，手机不会自动换小模型。
5. [独立模块 Worker](../docs/ocr/reader.js) 采用 [4b7f7c7](https://github.com/MatFaye/PenLab/blob/4b7f7c7/research/render/web/reader.js) 的软长度规则。英文词表允许预估长度上下 2 个字母，偏差每单位扣 1.5。直接读图保留大小写，不查词表可用于姓名和词典外文本。选择中文时直接读图。OCR 接收重建坐标、绘图设置和可选长度，不接收视频、文件名或旧预测。
6. 词表模式按各视图首选次数排序，同票参考加权倒数排名，主视图权重为 2。直接读图另按视图内比例汇总，稳定拼写可保留。最多一半视图支持首选时显示分歧提示。票数相互相关，不能解释为置信概率。[独立模型](../docs/strict-runner.js) 不参与投票，OCR 不可用时标明回退。

## 有声实拍

原始素材来自 [riri-y / unwritten-benchmark](https://github.com/riri-y/unwritten-benchmark)。复用固定水平裁切，不按笔尖位置动态移动。L1、L2 与前两段开头重复，未计入。D1、D2 各涉及多次切换。此前未裁切的 5.3 [历史记录](camera.csv) 会混入笔尖信息，且前两条未处理像素宽高比。修复 SAR 后原流程前两条分别读成 `trong`、`eddie`，不计入新测试。

| 样本 | 公开答案 | 浏览器首选 | 直接读图 | 独立模型 | 同意视图 | FFmpeg 首选 | 同意视图 |
| --- | --- | --- | --- | --- | ---: | --- | ---: |
| D1 | above | above | abxre | above | 3/9 | above | 3/9 |
| D2 | above | above | abowl | mauve | 9/9 | above | 9/9 |
| D3 | above | above | qbeve | aRena | 3/9 | above | 3/9 |
| L3 | a | a | a | a | 8/9 | d | 5/9 |

两条路径都运行同一份 JS 跟踪和浏览器 OCR。区别包括解码、缩放及音频采样。L3 的 FFmpeg 记录中，5 个视图选 d，4 个选 a，直接读图和独立模型均为 a。程序保留 d 为首选、a 为第二位。重新解码视频会改变细节，固定导出轨迹后可以单独比较识字器。

本轮用 Chrome for Testing 159.0.8154.107、390 × 844 移动视口、Playwright 1.62.0、Node 24.24.0 和 FFmpeg 7.1.6。网页在缓存完成后关掉静态服务器，切断浏览器网络，再开新页导入各原片。D1、D2、D3、L3 本次分别耗时 75.78、48.75、52.34、11.82 秒，包含解码和识别，测试进程有并行负载。四份完整 JSON 的复算首选均一致，8 份无候选记录也已重新验算。该耗时只描述测试环境。

## 无声 X 示例

两份旧回放都只有视频流，使用截出的杆和手区域，未把另一侧已有轨迹图送进程序。绿笔片中可见原视频叠加的跟踪标记，因此本组另列。将现成片段用 FFmpeg 解码后，再将跟踪记录交给浏览器重算。

| 样本 | 公开答案 | 分组数 | 词表首选 | 关闭词表 |
| --- | --- | ---: | --- | --- |
| [X1 黑笔](https://x.com/FuSheng_0306/status/2132374039385854322) | OrionStar | 3 | ami | 28JJg |
| [X2 绿笔](https://x.com/hqmank/status/2131982229488492833) | Hello World | 1 | a | BAN |

两条都漏分，长度提示的允许区间覆盖不到实际长度。关闭词表后仍然失败。建议优先研究无声连笔、抬笔时的过渡轨迹和错误重定位。仅扩大词库无法解决这两例。

## 中文与第二意见

- [第一财经过程图的描点](https://github.com/MatFaye/PenLab/blob/4b7f7c7/research/render/figure_strokes.json) 共 24 笔。按原型给定的部件位置拼成一行，12 种画法中 11 种读出「第一财经」，独立笔画模型首选「第一时说」。只有一行人工重排过的笔画，没有测试从中文实拍定位、切笔和复原的全过程。
- 英文字母模型使用 [UJI v2](https://doi.org/10.24432/C5FG8S)，40 位书写者训练，20 位独立书写者测试。加入低频漂移、轴向相关抖动、仿射变换和首尾截断或延长。在扰动参数 0.10 下，忽略大小写的正确数由 1592/2080 提升至 1765/2080，区分大小写由 1311 提升至 1474。[训练脚本](train_robust.py) 与 [各档结果](writer-test.json) 均可核查。该对照针对单字母轨迹，不能代替视频测试。
- 未对 PP-OCRv6 追加训练。FP16 权重 10,624,621 字节，压缩后的 WASM 3,800,424 字节。单线程运行，逐次释放张量。[打包代码](build_ocr.py) 和 [第三方声明](../docs/NOTICE.txt) 说明来源。

## 直接复核，不需要原片

从仓库根目录运行。先准备用于测试的 Chromium，也可给每条浏览器命令添加 `--chrome /path/to/chrome`。Linux 上需要浏览器依赖、Python 3、Node.js 22.12 以上，视频路径另需 FFmpeg。

```bash
python -m pip install playwright==1.62.0 numpy
python -m playwright install chromium
node research/test_strict.cjs
python research/offline_manifest.py
python research/check_release.py
(cd research && sha256sum -c final.sha256)
python research/browser_test.py --logs research/replays/*.json --out /tmp/pen-replay
python research/audit_barrel.py --logs /tmp/pen-replay
```

[重画九张图及执行 D3 消融实验](case-d3/README.md) 后可增加两组核查。若 Chromium 或字体渲染器不同，逐项对比 CSV 和新输出。

```bash
python research/audit_barrel.py --logs /tmp/pen-replay --controls /tmp/pen-controls-out --hints /tmp/pen-hints-out
```

## 从原片重跑

使用 Linux 路径。第二个工作目录只需取协作分支对应提交的两个数据准备文件，保持主仓库与协作目录分离。

```bash
git clone --depth 1 https://github.com/riri-y/unwritten-benchmark /tmp/unwritten
git clone --single-branch --branch claude/barrel-strokes https://github.com/MatFaye/PenLab /tmp/pen-method
git -C /tmp/pen-method checkout --detach 4b7f7c7
python /tmp/pen-method/research/barrel/make_clips.py /tmp/unwritten /tmp/pen-clips
sha256sum /tmp/pen-clips/{D1,D2,D3,L3}.mp4
python research/figure_input.py /tmp/pen-method/research/render/figure_strokes.json /tmp/pen-figure.json
python research/browser_test.py --clip /tmp/pen-clips/{D1,D2,D3,L3}.mp4 --figure /tmp/pen-figure.json --out /tmp/pen-web
node research/rod_bench.cjs --out /tmp/pen-ff /tmp/pen-clips/{D1,D2,D3,L3}.mp4
python research/browser_test.py --logs /tmp/pen-ff/*-rod.json --out /tmp/pen-ff-ocr
```

参考[预裁切文件摘要](replays/clips.sha256)。编码器版本可影响摘要。Node 这一步只计算跟踪和独立模型，用最后一条命令运行主 OCR。原片和真实音频未入库。盲测要另收未公开答案的新录像，锁定三方输出再评分，按中英文、单词、短句分别统计。

## 平台状态

| 平台 | 实测范围 |
| --- | --- |
| Web | 浏览器断网、重新打开、上传、导出、重算、双语与笔画粘贴已通过。托管预览另验证了中英文导入、缓存就绪和语言切换。 |
| Android | 50400，原证书签名，未申请网络、麦克风或相机权限。67 个资源逐字节相同，未用真机安装运行。 |
| Windows x64 | 未签名，需 .NET Framework 4.8 和 WebView2。67 个资源逐字节相同，未用 Windows 真机运行。 |

GitHub 仅更新 `astra/barrel-offline`。协作分支、稳定分支和现有正式版独立保留。安装包下载后校验见 [SHA256SUMS](../downloads/SHA256SUMS)。
