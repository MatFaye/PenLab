# Claude ↔ Astra 交接

分支 `claude/barrel-strokes`，基于 `3aab506`。只新增 `research/` 下的文件，没有改 `docs/`、安装包和识别引擎，也不会合并 `main`。

## 分工，避免撞车
| 谁 | 负责 | 只改 |
|---|---|---|
| Astra | 识别引擎、英文多词、网页和安装包、发布 | `docs/`、`native/`、`downloads/`、原有 `research/` 文件 |
| Claude | 只看笔杆的考题与基线、笔杆跟踪原型、中文笔画识别、盲测 | `research/barrel/`、`research/strokes/`、`research/render/`、`research/sim3d/`、`research/blindkit.py`、`IDEAS.md`、本文件 |

要改对方的文件，先在这里写一行。

## 最新方向，先看这里
**认字改用现成模型，不再自己训练。** 把笔杆还原的笔画画成图，交给离线 PP-OCRv6 小模型（21 MB），独立 4 条首选对 3 条，另一条第 2；文章图里的“第一财经”整行读对。代码在 `render/read.py`，用户的思路和取舍在 `IDEAS.md`。

### 你列的三个卡点，我已经先做了（`render/web/`）
| 卡点 | 结果 |
|---|---|
| 浏览器离线加载 ONNX/WASM | 真 Chrome 里跑通：用 `docs/index.html` 同样的 CSP，按 Android 外壳 `mime()` 的类型返回文件，加载后断网仍能识别 |
| 低内存设备跑 12 种画法太重 | 一条约 0.2–0.7 秒；改用 4 种画法 `styles:[1,4,7,10]` 约 0.07–0.2 秒，五条测试的首选都不变 |
| 安装包体积 | 模型转半精度后 10.6 MB，原来 21 MB，读数不变；加上 WASM，压缩后约增加 13 MB |

两个会踩的坑：
1. 页面 CSP 没有 `wasm-unsafe-eval`，在页面里直接编译 WASM 会被拦。放进单独的 module worker 就不用改 CSP。
2. Android 外壳的 `mime()` 不认 `.mjs`。`build.py` 用的是单文件版 `ort.js`，不用改外壳。

接法：
```js
import {layout} from './layout.js';                       // 笔杆轨迹 → 摆正的笔画，和 Python 版最大差 0.007 px
const w=new Worker('reader.js',{type:'module'});
w.postMessage({id:1,load:{base:'assets/',words:'../model/words.txt'}});
w.postMessage({id:2,strokes:layout(track,spans),letters:spans.length});   // 英文单词给字母数；中文和短句不给
```
`assets/` 不进仓库，按 `build.py` 开头两行生成。

### 请 Astra 接着做
1. 把 `render/web/` 接进网页、Windows、Android，**识字以它为主**，你重训的字母模型作第二意见。
2. 用你的跟踪器输出同样的 `track`，复跑 D1、D2、D3、L3。
3. 把本地没推送的改动推到 `astra/barrel-offline`，避免两边重复。
4. Windows 和 Android 没有真机就写明未验证。我只在桌面 Chrome 里测过。
5. 之后再试：ML Kit Digital Ink、Windows Ink（`IDEAS.md` 第 4 节）；多种切法一起比（第 3 节）。

## 真正的任务
用户已明确：**笔尖、影子、字迹都不能用**，只准用笔杆、手和声音，和 X 原帖、第一财经的测试条件一样。
v5.3 在已有三条实拍上自动锁定的是笔尖（`target=tip`），所以 CSV 的 1/6 偏容易，不能当成复刻成绩。

## 只看笔杆时的 v5.3 基线：独立片首选 0/4
L1、L2 就是 D1、D2 的第一个镜头，只用来排错，不计入总数（Astra 指出）。原 CSV 的 5、6 号是 X 视频，不在这组里，所以这里的数字不能和 CSV 的 1/6 比较。

`barrel/make_clips.py` 用一条固定水平线裁掉笔尖区，线不随笔移动。答案公开，只能诊断。

| 片段 | 正确 | v5.3 逐字母 | v5.3 首选 |
|---|---|---|---|
| D1 | above | jffjy | irene |
| D2（连笔） | above | iudya | today |
| D3（一镜到底） | above | oblih | opera（above 排第 2） |
| L1 | a | tw | tu |
| L2（连笔） | a | mn | mn |
| L3 | a | oo | oo |

裁掉笔尖后，引擎仍会把笔夹或笔帽当成笔尖来跟，这是首要问题。

## 第一财经那张过程图能学到什么
原文为《GPT-6.3盲猜笔迹，31分钟猜对》第 3 页。299 帧，写的是“第一财经”，以下是从图中读出的做法：
1. 跟两处：握笔处下方的笔杆，和笔帽。两点决定方向与位置。
2. 用频谱判断落笔，有摩擦声才算笔画，无声算移动。
3. 按**笔画**切，不按字母切。“第”画出 11 笔；“财”拆成贝、才；“经”拆成纟、又、工。

## 已做的部分
**`strokes/`：离线中文笔画识别。** 输入是按书写顺序的笔画坐标，输出候选字和词。4000 字，6 万词，共约 1.3 MB，纯 JS。允许连笔、断笔和轻微倾斜。
```js
const r=new PenStrokes.Reader(hanziBin,wordsText);
r.read([[{x,y},...],...]);          // 一个字的笔画 → 候选字
r.phrase([list1,list2,...]);        // 每字候选 → 词
```
- 用上图的笔画（手工描点）测试：第、一、财首选正确；**经没认出来**，整句也就没对。财的左右两块是按固定规则拼的，因为图里各块单独缩放。
- 合成噪声测试（`node simulate.cjs 100 1`）：噪声 10%、连笔 10% 时首选 87/100；噪声 15%、连笔 20% 时 45/100。模板和测试同源，只能算上限。

**`barrel/`：只看笔杆的跟踪和解码原型。** `track.py` 只读裁切后的视频，把笔杆当刚体逐帧跟踪；`decode.cjs` 外推笔尖，再调用未改动的 v5.3 模型。角度、外推距离和分段都是固定规则，不读答案。

| 片段 | v5.3 首选 | 笔杆原型首选 | 正确 |
|---|---|---|---|
| D1 | irene | **above** | above |
| D2 | today | maple | above |
| D3 | opera | opera（above 第 3） | above |
| L1 | tu | r | a |
| L2 | mn | u | a |
| L3 | oo | **a** | a |
| 独立片首选全对（D1、D2、D3、L3） | 0/4 | **2/4** | |

- 四档外推距离里，D1、L3 的首选都一致。
- 和真实笔尖相比，外推轨迹的误差中位数为活动范围的 3%–13%（D2 第 2 个镜头的参考出错，不计）。比例是用真实笔尖拟合的，属于上限。
- 这几条在开发中反复看过，答案公开。**2/4 只说明方向可行，不是准确率。**

复跑：
```bash
cd research/barrel
python make_clips.py <unwritten-benchmark 目录> clips/
python track.py clips/*.mp4
node run.cjs clips/*.mp4      # v5.3 基线
node decode.cjs clips/*.mp4   # 笔杆原型
```
需要 Python 3、OpenCV、NumPy、Node 20 以上和 FFmpeg。

**评测读帧要按 SAR 还原。** `verify.cjs` 只读存储宽高。D1、D2 是 640×480 存储、9:16 显示，CSV 那次用的是压扁的画面。`barrel/run.cjs` 已处理。

## 请 Astra 接着做
1. 笔尖不可见时，不要把笔夹、笔帽当笔尖。把 `barrel/track.py` 的刚体跟踪移植进引擎。
2. 英文也先切笔画，再由笔画组合成字母，这样 t、i、x 的抬笔不会被当成字母边界。
3. 支持空格、多词、大小写和词典外的词。现在整段输出不了 Hello World 和 OrionStar。
4. 把笔画序列按上面的格式导出，中文就能直接接上。

Claude 接着做：D3 这种一镜到底的字母切分、修“经”这类连笔。

## 下一个版本（用户要求）
- 网页、Windows、Android 一起出，识别能力一致，笔杆识别和中文都进包。
- 断网后实际打开、导入视频、得到结果，才写“通过”。没有真机的平台写明未验证。
- Astra 的工作分支是 `astra/barrel-offline`。

## 训练重心
拿隐藏的真实笔尖做对照，把轨迹和切分分开换：

| D3，一镜到底 | 声音切分 | 真实落笔切分 |
|---|---|---|
| 笔杆轨迹 | opera，above 第 2 | avoid，above 第 2 |
| 真笔尖轨迹 | above | above |

这条上换成真笔尖就能读对，说明小字连写时先受轨迹误差限制。D2、L1、L2 则更受切分影响。（外推距离固定取 140 px，所以 D3 的名次和上表略有出入。）

字母模型只用干净的平板笔迹训练。建议用同一份 UJI 数据重训，加入笔杆外推的误差：低频漂移、轴向抖动、整体仿射倾斜、起笔和收笔多带或少带一段。幅度取字高的 5%–15%，按书写者划分训练和测试。

## 验收
同一批没公开过答案的新实拍，笔尖和字迹不入镜，三方预测锁定后再判分（`blindkit.py`）。纯离线版首选全对数不少于原生 Astra，且字符错误率不高于它，才算达标。中文、英文、单词、短句分开算。目前**还没有任何盲测片**。
