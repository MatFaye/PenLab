/* UI strings only. Do not translate user inputs, filenames, model observations or saved records. */
(()=>{
'use strict';
const copy={

  "选择新视频时，先固定裁切范围，整段排除笔尖、影子和字迹。每次可分析 30 秒。中英文分开识别。英文支持多词、大小写与词典外拼写，中文按笔画分组。连笔和快速书写常会分错。": "For new videos, use one fixed crop to exclude the tip, shadows and ink for the full interval. Analyze up to 30 seconds at a time. Choose English for multiple words, case and literal spellings, or Chinese for stroke groups. Fast or joined strokes often split incorrectly.",
  "程序沿笔杆轴外推，结合摩擦声或停顿估计笔画。分组不准时可以填入每字笔画数。导出的笔画 JSON 仅含有序坐标，完整记录还保存逐帧位置和候选。": "The tracker projects motion along the shaft and estimates strokes from friction sounds or pauses. Edit the stroke counts if needed. Export ordered coordinates alone or include frame positions and predictions in a full record.",
  "候选顺序不代表概率。分字图分别缩放，不保留字间距离。示例与模拟挑战沿用 5.3 流程。": "Rankings are not probabilities. Glyphs are scaled independently, so the chart does not preserve spacing. The example and simulated challenge use the 5.3 pipeline.",
  "5.4 用了 4 条已知答案的公开实拍调试，其中 3 条写的是同一个词。切分方式和解码器都会影响首选。暂无未公开实拍盲测成绩。": "Version 5.4 was tuned on four public recordings with known answers. Three use the same word. Segmentation and video decoding can change the result. No scores on unseen recordings yet.",
  "先将笔杆运动还原成笔画，再用 PP-OCRv6 离线识别。另用 52 类大小写字母模型或中文笔画模型独立核对。": "PP-OCRv6 reads drawings reconstructed from shaft motion offline. A separate model checks the strokes against 52 upper- and lowercase letters or Chinese characters.",
  "英文词库来源包括 SCOWL 与 Peter Norvig 的词频表。中文笔画源自 Make Me a Hanzi，词表来自结巴分词。": "The English lexicon uses SCOWL and Peter Norvig’s word counts. Chinese strokes derive from Make Me a Hanzi, with a vocabulary from jieba.",
  "5.4 测试版内含模型和示例。安装包已核对，真机离线运行待验证。": "5.4 beta includes models and examples. Package contents were verified. Offline device tests are pending."
,
"下载应用": "Download", "笔尖被挡住，": "What did the", "写了什么？": "pen write?", "可拖入视频、JSON 或 CSV": "Drop a video, JSON or CSV here", "模拟笔迹回放": "Simulated pen · replay", "播放或暂停回放": "Play or pause trace", "回放进度": "Trace playback", "逐字首选": "Letters", "整词首选": "Top word", "外推距离实验": "Tip distance experiment", "用同一段模拟视频的跟踪点重算，观察外推距离对识别的影响。": "Change the tip distance and compare predictions from the same two tracked points.", "外推距离": "Tip distance", "单点对照": "Single point", "试算记录": "Run on trace", "下载 PenLab": "Download PenLab", "模型和示例随应用安装。断网后也能分析新视频。": "The models and examples are bundled. Analyze new videos offline.", "网站上的演示可信吗？": "What do the demos show?", "只看笔杆和手，结合书写声还原笔画，试读中文或英文。视频留在本机，结果可导出复核。": "Reconstruct strokes from the barrel, hand and writing sound. Try Chinese or English and export the results. Video stays on this device.", "字母模型逐段判断笔画形状，词库再对拼写排序。候选排名没有校准成概率。实拍会受到遮挡和拍摄角度的影响。": "The model scores each letter, then ranks words. Scores are uncalibrated. Occlusion and camera angle matter in real footage.", "首页回放来自 363 帧模拟视频。蓝线显示程序估算出的笔迹，橙色圆点是估计的笔尖位置。点击“用示例试跑”会从视频重新计算。": "The introductory replay plots the estimated path from 363 simulated frames. The orange dot marks the projected pen tip. Run the example to recompute it from video.", "第三轮测试用 40 个新词，每个词模拟 5 种条件，首选命中 180/200。四种条件来自同一位参与训练的写手。六段已知实拍中只有一段命中。模拟成绩无法预测手机实拍的表现。": "PenLab ranked 180 of 200 simulations correctly across 40 words and five conditions. Four conditions used a writer seen during training. Only one of six known camera recordings matched. The simulation score does not predict phone accuracy.",

'盲测视频':'Blind test','盲测编号':'Test clip','开始盲测':'Run blind test',
'10 段无声模拟视频，隐藏了笔尖和字迹。先从视频计算，再揭晓答案。':'10 silent simulations with the tip and ink hidden. Run the video analysis, then reveal the word.',
'无法读取答案，请重试。':'Could not load the answer. Try again.',
'揭晓答案':'Reveal word','参考词':'Reference','首选命中':'First choice correct','前五命中':'In the top five','未命中':'No match',
'复制无答案记录':'Copy without answers','无答案记录':'Record without answers',
'已移除候选、补充词、手动分段和字母数。其他人可以独立导入重算。':'Candidates, extra words, manual cuts and letter count have been removed for an independent check.',
'盲测视频来自哪里？':'How are the blind clips made?',
'视频把数位板记录的字母拼成单词，只绘制运动中的笔杆。它们是本轮 40 个新词的前 10 个，每个词按顺序轮换一种条件。结果取决于跟踪、书写速度和字母分段。实拍能力需单独验证。':'These clips combine recorded tablet letters into words and render just the moving barrel. They use the first 10 of 40 new words, cycling through the five conditions. Scores depend on tracking, timing and segmentation. Real footage requires separate testing.',
'查看 200 段结果':'Results for all 200 clips',
'短笔画增强':'Short strokes','短笔画模型 · UJI + UCI 175':'Short-stroke model · UJI + UCI 175','基础模型 · UJI':'Standard model · UJI',
'分段时长的中位数不超过 0.8 秒时，默认启用短笔画模型。它还学习了 UCI 175 中一位书写者的 400 条轨迹。关闭短笔画增强可以对照基础模型。':'The short-stroke model is enabled by default when the lower median segment duration is at most 0.8 s. Its training set includes 400 additional traces from one writer in UCI 175. Turn off Short strokes to compare with the standard model.',
'自动双点外推':'Two bands detected',
'已自动跟踪两条色带。默认笔尖到近端色带的距离等于两带间距，可在下方调整比例。':'Tracking two bands. By default the tip is one band spacing beyond the lower band. Adjust the ratio below if needed.',
'给笔杆加标记':'Mark the barrel',
'浅色笔杆可贴两圈深色胶带，让笔尖与两圈胶带等距排列。笔尖朝下时，程序会尝试自动识别这两圈。':'Add two dark bands to a light pen. Space the tip and both bands evenly. With the tip pointing down, PenLab tries to detect both bands.',
'选点方案':'Marker setup','双点 A':'Pair A','双点 B':'Pair B','双点 C':'Pair C','双点 D':'Pair D','单点对照':'Single marker','另一段 · 单字母':'Single-letter clip','试算记录':'Run test',
'复跑代码':'Test code',
'PenLab · 从视频复原笔迹':'PenLab · Handwriting from video',
'PenLab · 笔迹复原实验室':'PenLab · Handwriting Lab',
'在手机或电脑上分析新的手写视频，跟踪笔杆运动，查看轨迹与英文候选词。视频留在本机。':'Track a pen in a video, inspect the estimated path and see English word suggestions. The video stays on your device.',
'同步观看两段手写实拍、参考重画和笔杆估计，调整参数，比较不同采样下的候选排名。':'Compare estimated motion with two reference videos and see how sampling and scoring affect the results.',
'PenLab 首页':'PenLab home','页面导航':'Navigation','GitHub 仓库':'GitHub repository',
'视频分析':'Analyze','实验回放':'Replays','使用说明':'Guide','本机处理':'On device',
'从视频复原笔迹':'Handwriting from video','选一段英文书写视频，查看估算轨迹和候选词。':'Choose a video of someone writing in English to see the estimated pen path and possible words.',
'换个视频':'Change video','选择或拖入手写视频':'Choose or drop a handwriting video',
'支持浏览器可播放的 MP4、MOV、WebM':'MP4, MOV or WebM supported by your browser',
'选择视频':'Choose video','用示例试跑':'Try a sample','示例是 12 秒的模拟书写视频，也会现场计算。':'The 12-second simulation runs through the same analysis.',
'手持绿色笔':'Hand holding a green pen','手持黑色笔':'Hand holding a black pen',
'移除视频':'Remove','导入的手写视频':'Your handwriting video','点选笔尖或靠近笔尖的特征点':'Tap the tip or a nearby marker',
'估算轨迹':'Estimated path','当前视频的估算运动轨迹':'Estimated motion path for this video','等待书写动作':'Waiting for movement',
'蓝线为跟踪点的位移':'Blue shows the tracked point','导出 SVG':'Save SVG','播放视频':'Play video','暂停视频':'Pause video','视频进度':'Video position',
'准备视频':'Preparing video','取消':'Cancel','导出 CSV':'Save CSV','候选词':'Word suggestions','候选字母':'Letter suggestions',
'校准与重算':'Adjust and rerun','跟踪点没有跟着笔走时，在片段首帧重新点选。笔尖被挡住时可以选笔夹或笔杆上的标记。':'If the marker drifts, pick a point on the first frame. If the tip is hidden, use the clip or a mark on the barrel.',
'点选跟踪点':'Pick a point','添加第二点':'Add second point','恢复自动':'Reset tracking','自动定位':'Automatic tracking',
'起点（秒）':'Start (s)','终点（秒）':'End (s)','字母数':'Letter count','自动估计':'Auto','单字母':'One letter','书写方向':'Writing direction','自动校正':'Auto',
'向右':'Right','向下':'Down','向上':'Up','向左':'Left','水平镜像':'Mirror horizontally','参考摩擦声':'Use pen sounds','使用词频':'Use word frequency',
'笔尖离第一点的距离 ÷ 两个跟踪点间距':'Distance from the first point to the tip divided by the distance between points',
'补充候选词（可选）':'Add words (optional)','用空格分隔英文单词，保留原词库':'Separate additional English words with spaces',
'重新分析':'Run again','怎么录更容易识别？':'Tips for filming','固定机位':'Keep the camera still',
'让纸面保持不动，笔杆始终在画面里。尽量正对纸面拍摄。':'Keep the paper still and the pen in frame. Film from directly above when possible.',
'留一个清楚的标记':'Use a visible marker','笔尖被挡住时，在笔杆贴一小圈对比色胶带，便于稳定跟踪。':'If the tip is hidden, add a small band of contrasting tape around the barrel.',
'一次写一个词':'Write one word at a time','每个字母之间稍停一下，保留原声。长视频可以按时间段分开分析。':'Pause briefly between letters and keep the original audio. Analyze long videos in sections.',
'结果能说明什么？':'How should I read the results?',
'支持单个英文字母或 2–12 个字母的单词，忽略大小写。识别依据是笔的运动。汉字、多行文字和静态纸面照片暂不支持。一次最多分析 30 秒，可以调整起止时间继续。':'PenLab uses motion to recognize a single English letter or a word of 2–12 letters, ignoring case. Chinese characters, multiple lines and still photos are unsupported. Analyze up to 30 seconds at a time by setting the start and end.',
'单点跟踪用可见部位的位移近似笔尖运动。若能看到笔杆上两个标记，先选靠近笔尖的点，再选远端的点。程序沿两点方向外推，距离由你设置。镜头晃动、笔杆倾斜、连写和环境噪音都会影响结果。':'One tracked point approximates tip movement. For two points, select the one closer to the tip first, then the other. The estimated tip extends along that line by the distance you specify. Camera shake, pen tilt, cursive writing and background sounds can distort the result.',
'手机如何处理视频？':'How does this work on a phone?',
'网页只读取你选中的视频，无需开放整个相册、摄像头或麦克风。模型和词库从本站加载，视频、音频和识别结果都留在这台设备上。手机和电脑都按每秒 30 个时间点、最长边 576 像素取样，复用画布和跟踪缓冲区。低帧率素材会有重复画面。':'The page reads only the video you select. It needs no camera, microphone or full library access. The model and dictionary load from this site. Your video, audio and results stay on this device. Phones and computers both sample 30 times per second at up to 576 pixels on the long edge, reusing the canvas and tracking buffer. Low frame rates may produce duplicate frames.',
'请让页面保持在前台。手机较慢时，逐帧定位可能比视频本身更久。视频编码需要当前浏览器支持，推荐 H.264 编码的 MP4。音轨无法解码时，仍可用画面计算。':'Keep the page in the foreground. Slower phones may take longer than the video to decode each sample. Use a format your browser can play, preferably H.264 MP4. If sound cannot be decoded, visual analysis still works.',
'模型与数据来源':'Model and data sources',
'F. Prat 等，2008 年，UJI Pen Characters v2。把笔迹按弧长取样，使用 40 位书写者的 4,160 条英文轨迹训练支持向量机。另 20 位书写者的 2,080 条独立单字母轨迹中，首选命中 1,849 条。这个指标只覆盖已有坐标的单字母测试。':'F. Prat et al., UJI Pen Characters v2 (2008). We sampled paths by arc length and trained an SVM on 4,160 English letter traces from 40 writers. Its top prediction matched 1,849 of 2,080 isolated letter traces from 20 other writers. This test starts with known coordinates and letter boundaries.',
'英文词库收录 SCOWL 词头，并使用 Peter Norvig 词频表补充拼写、调整排名。词频影响可以关闭。试跑视频通过程序把 UJI 测试集中的四个字母转成模拟的笔杆移动，全片没有显示文字。':'The dictionary uses SCOWL headwords and additional spellings from Peter Norvig’s frequency list. You can disable frequency weighting. The example simulates pen movement from four UJI test letters without showing ink.',
'UJI 数据集':'UJI dataset','SCOWL 许可':'SCOWL license','Norvig 词频':'Norvig word counts','下载试跑视频':'Download sample video','查看参数实验':'Explore settings',
'已停止':'Stopped','无法解码该视频。请使用浏览器支持的格式，如 H.264 编码的 MP4。':'This browser could not decode the video. Try H.264 MP4.',
'视频解码超时。请让网页保持在前台，或缩短要分析的片段。':'Decoding timed out. Keep the page visible or choose a shorter interval.',
'后台计算中断，请重新分析。':'The background job stopped. Run the analysis again.','已取消':'Canceled','可以调整片段后重新分析':'Change the interval and run again.',
'请在视频范围内选择 0.21 至 30 秒的片段。':'Select 0.21–30 seconds within the video.',
'保留已算好的轨迹，只重算候选。':'Reuse the track and update the suggestions.','按当前片段和跟踪点重新计算。':'Recalculate from the selected interval and tracking points.',
'书写视频':'Handwriting video','处理期间请保持页面在前台。':'Keep this page visible while processing.','正在读取视频':'Reading video',
'无法获取有效时长或画面。请换一段可播放的视频。':'Could not read the duration or frames. Choose a playable video.',
'画面过窄，跟踪需要至少 64 像素的短边。':'Tracking requires at least 64 pixels on the shorter side.',
'已自动选取前 30 秒。修改起点和终点可以分析其他片段，每次最多 30 秒。':'Using the first 30 seconds. Adjust start and end to analyze another interval of up to 30 seconds.',
'重选第二点':'Move second point','单点跟踪':'One point','双点外推':'Two-point estimate','点选笔尖，或靠近笔尖的标记':'Tap the tip or a nearby marker','沿笔杆点选远离笔尖的第二个标记':'Tap a second marker farther up the pen',
'结束点选':'Stop picking','两点太近，请选更远的标记':'Choose a point farther away','音频超时':'Audio timed out',
'按时间轴采样':'Sampling video','逐帧定位中':'Seeking individual frames','分析期间请保持页面在前台。':'Keep this page visible while analyzing.',
'正在定位笔杆':'Locating the pen','初始化跟踪器':'Starting tracker','正在分析分段':'Finding letters','检查笔杆停顿与声音':'Checking pauses and sound',
'已提取音轨':'Audio available','未取得可用音轨，使用画面':'No usable audio. Using visual motion.','仅使用画面':'Visual motion only',
'正在匹配字母与词库':'Scoring letters and words','需要校准':'Adjust tracking','分析完成':'Analysis complete',
'拖动进度条核对笔的运动，或调整下方参数重新分析。':'Scrub through the motion or adjust the settings below and run again.',
'计算中断':'Calculation stopped','无法分析视频。请重新选择片段。':'Could not analyze this video. Choose a new interval.',
'未给出候选':'No suggestions','请点选笔尖或笔杆上的标记，再重新分析。':'Select the tip or a mark on the pen, then run again.',
'部分帧跟踪不稳，请对照橙色标记检查。':'Tracking was unstable. Check the orange marker against the video.',
'没有清晰的字母边界。指定字母数可以缩小搜索范围。':'Unclear letter boundaries. Set the letter count to narrow the search.',
'虚线表示分段间移动':'Dashes show movement between letters','蓝线为估算轨迹':'Blue shows the estimated path',
'此视频无法播放，请换用浏览器可解码的视频格式。':'This video could not play. Choose a format supported by this browser.',
'无法加载示例视频，请重试。':'Could not load the sample. Try again.','模拟书写视频':'Simulated pen',
'字母模型文件不完整，请刷新页面。':'The model file is incomplete. Reload the page.','词库文件不完整，请刷新页面。':'The dictionary is incomplete. Reload the page.',
'未能取回字母模型或词库。请检查网络后重试。':'Could not load the model or dictionary. Check your connection and retry.',
'选取的片段太短。':'The clip is too short.','跟踪点丢失过多。':'The tracker lost the point too often.','跟踪点几乎没有移动。':'The tracked point barely moved.',
'片段太短，无法按指定字母数拆分。':'Too few frames for the requested letter count.',
'分段无效。请按时间顺序输入 1–12 段，每段至少 4 个采样点，且不能超出片段范围。':'Enter 1–12 ordered intervals within the clip. Each needs at least four samples.',
'分段数和指定字母数不一致。':'The number of intervals must match the selected letter count.',
'摩擦声分段':'Pen sounds','时间分段':'Timing','位置分段':'Position','停顿分段':'Pauses','手动分段':'Manual',
'导入记录或粘贴数据':'Import or paste a record','导入记录':'Import record','关闭':'Close','记录内容':'Record contents','选择 JSON 或 CSV':'Choose JSON or CSV','导入并重算':'Import and run','复制内容':'Copy text',
'原始跟踪点':'Tracked coordinates','跟踪点回放':'Recorded movement','记录中不含原片':'Original video excluded',
'逐段核对':'Inspect letters','点选时间段可跳到对应位置。每行按分数列出五个字母。':'Select an interval to jump to its end. Each row lists five letters in score order.',
'导出 JSON':'Save JSON','复制记录':'Copy record','给 AI 核对':'Review with AI',
'JSON 保存跟踪点、声音特征、分段和参数，可导入重算。记录不含视频或原声。':'The JSON record includes coordinates, sound features, letter intervals and settings. Import it to rerun the analysis without the original media.',
'手动调整字母分段':'Edit letter intervals','按原片秒数输入每个字母的起止时间，用空格分隔。留空时自动分段。':'Enter the start and end of each letter in source seconds. Separate pairs with spaces. Leave blank for automatic segmentation.',
'字母起止时间':'Letter intervals','填入当前分段':'Use detected intervals','清空分段':'Clear intervals',
'记录无效。请选择 PenLab 导出的 JSON 或跟踪 CSV，并检查时间、坐标及数据长度。':'Invalid record. Choose a PenLab JSON or tracking CSV. Check the timestamps, coordinates and number of samples.',
'CSV 没有保存原始参数，已用默认参数重算。':'CSV does not store analysis settings. Defaults were used.',
'自动选择了笔杆标记。若轨迹变形，可手动指定两个点再外推。':'Tracking a barrel marker. If the path looks distorted, try the two-point estimate.',
'移除记录':'Remove record','已从记录恢复跟踪点，可以直接重算。':'Coordinates restored. You can rerun the analysis without the video.',
'修改分段、字母数、词频或方向后重新分析。重新选点需要导入原视频。':'Change intervals, letter count, frequency weighting or direction. To choose a new point, open the original video.',
'记录包含声音特征':'Sound features available','粘贴完整 JSON、跟踪 CSV，或直接选择文件。导入会替换当前分析。':'Paste a full JSON record or tracking CSV, or choose a file. Importing replaces the current analysis.',
'摘要包含逐段轨迹和原候选，可贴给其他 AI 核对。完整复算请用 JSON。':'Copy this summary of paths and suggestions to another AI. Use JSON to rerun the full calculation.',
'复制后可在另一台设备的 PenLab 里粘贴并重算。':'Paste this record into PenLab on another device to run the analysis again.',
'已复制。':'Copied.','已选中内容，请使用系统复制。':'Text selected. Use your device’s Copy command.',
};
function translate(s){
  if(Object.prototype.hasOwnProperty.call(copy,s))return copy[s];
  let m;
  if(s.startsWith('外推距离敏感性'))return s.replace('外推距离敏感性','Distance sensitivity');
  if(s.startsWith('选点坐标'))return s.replace('选点坐标','Markers');
  if((m=s.match(/^(\d+) 个字母$/)))return m[1]+' letters';
  if(s.startsWith('跟踪中 '))return s.replace('跟踪中','Tracking');
  if(s.includes(' 个采样点'))return s.replace(' 个采样点',' samples');
  if((m=s.match(/^(.+) · (\d+) 段$/)))return (copy[m[1]]||m[1])+' · '+m[2]+(m[2]==='1'?' segment':' segments');
  if(s.includes('轨迹旋转校正'))return s.replace('按字母模型得分排序。','Ranked by letter score.').replace('逐段首选为 ','Per-segment choices: ').replace('，上方按整词匹配得分排序。','. Suggestions are ranked by whole-word score.').replace('轨迹旋转校正 ','Rotation: ').replace('°。','°.');
  if(s.startsWith('与导入时的候选一致。'))return s.replace('与导入时的候选一致。','Matches saved suggestions.');
  if(s.startsWith('候选与导入时不同。'))return s.replace('候选与导入时不同。','Saved suggestions differ.');
  if(s.startsWith('帧 '))return s.replace('帧 ','Frame ');
  if(s.startsWith('笔段 '))return s.replace('笔段 ','Strokes ');
  if(s.includes('，第 '))return s.replace('，第 ',', frame ').replace(' 帧','');
  if(s.startsWith('第二候选'))return s.replace('第二候选　','Runner-up: ').replace('前段 ','').replace('　后段 ',' / ');
  if(s.startsWith('后段为 '))return s.replace('后段为 ','Second part: ');
  if((m=s.match(/^第一词第 (\d+)、(\d+) 位.*第二词第 (\d+) 位/)))return 'Positions '+m[1]+' and '+m[2]+' in the first word resemble position '+m[3]+' in the second. '+(s.includes('13 个')?'Repetition narrowed 3,736 phrases to 13.':'The test covered 3,736 pairs of five-letter words.');
  if(s.startsWith('前后两段分别'))return 'The search used 6,268 five-letter and 3,755 four-letter words. Removing stroke and aspect features '+(s.includes('Lacy')?'changes the second choice to Lacy.':'keeps Star first for the second part.');
  return s;
}
const memory=new WeakMap(),fields=['aria-label','aria-valuetext','alt','title','placeholder','content'];
let en=!navigator.language.toLowerCase().startsWith('zh');
try{
  const locale=new URLSearchParams(location.search).get('lang')||localStorage.getItem('penlab-locale');
  if(locale)en=locale==='en';
}catch{}
function apply(node,field){
  const old=field?node.getAttribute(field):node.nodeValue;
  if(!old)return;
  const saved=memory.get(node)||{},prior=saved[field];
  const source=prior&&prior.shown===old?prior.source:old;
  if(!/[\u3400-\u9fff]/.test(source))return;
  const core=source.trim(),shown=en?source.replace(core,()=>translate(core)):source;
  saved[field]={source,shown};memory.set(node,saved);
  if(shown!==old){if(field)node.setAttribute(field,shown);else node.nodeValue=shown}
}
function visit(el){
  if(el.nodeType===3){apply(el,'');return}
  if(el.nodeType!==1||el.matches('script,style,textarea,#locale,#name[data-filename]'))return;
  for(const attr of fields)if(el.hasAttribute(attr))apply(el,attr);
  if(el.matches('svg'))return;
  for(const node of el.childNodes)visit(node);
}
const buttons=document.querySelectorAll('#locale button');
function render(){
  document.documentElement.lang=en?'en':'zh-CN';
  for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.lang===document.documentElement.lang));
  visit(document.head);visit(document.body);
}
for(const b of buttons)b.onclick=()=>{
  en=b.dataset.lang==='en';try{localStorage.setItem('penlab-locale',b.dataset.lang)}catch{}render();
};
render();
const ob=new MutationObserver(events=>{
  if(!en)return;
  for(const e of events){
    if(e.type==='attributes'){apply(e.target,e.attributeName);continue}
    if(e.target.namespaceURI==='http://www.w3.org/2000/svg'||e.target.matches?.('textarea,#name[data-filename],script'))continue;
    if(e.type==='characterData')apply(e.target,'');
    else for(const node of e.addedNodes)visit(node);
  }
});
ob.observe(document.documentElement,{subtree:true,characterData:true,childList:true,attributes:true,attributeFilter:fields});
})();

