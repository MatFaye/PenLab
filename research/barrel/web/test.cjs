/* 在本机核对网页版：node test.cjs 原片 宽 高 x y [python版.edges.json] [通用跟踪.barrel.json] 起-止 ...
   视频只在本机解码，不上传。barrel.json 是 ../track.py 对同一片的输出，用来演示自检后换跟踪器。 */
const { spawn, execFileSync } = require('node:child_process'), fs = require('node:fs');
const PenEdges = require('./edges.js'), PenRetry = require('./retry.js');
const a = process.argv.slice(2), V = a.shift(), [W, H, X, Y] = a.splice(0, 4).map(Number), files = a.filter(x => x.endsWith('.json')), spans = a.filter(x => /^[\d.]+-[\d.]+$/.test(x)).map(x => x.split('-').map(Number));
const ts = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'frame=best_effort_timestamp_time', '-of', 'csv=p=0', V], { maxBuffer: 1 << 26 }).toString().trim().split(/\s+/).map(parseFloat).filter(Number.isFinite);   // 关键帧后会多一个空行
const PASS = execFileSync('ffmpeg', ['-hide_banner', '-h', 'long'], { maxBuffer: 1 << 26 }).includes('fps_mode') ? '-fps_mode' : '-vsync';   // 旧版 ffmpeg 没有 fps_mode
(async () => {
  const T = new PenEdges.Tracker(W, H, X, Y), p = spawn('ffmpeg', ['-v', 'error', '-i', V, '-vf', `crop=${W}:${H}:${X}:${Y}`, PASS, 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { stdio: ['ignore', 'pipe', 'inherit'] }), f = Buffer.alloc(W * H * 4), rows = []; let k = 0, ms = 0;
  for await (const d of p.stdout) for (let i = 0; i < d.length;) { const n = Math.min(d.length - i, f.length - k); d.copy(f, k, i, i + n); i += n; k += n; if (k === f.length) { const s = performance.now(); rows.push(T.feed(f, ts[rows.length])); ms += performance.now() - s; k = 0; } }
  console.log('帧', rows.length, '量到', rows.filter(r => r.ok).length, '每帧', (ms / rows.length).toFixed(1), 'ms');
  const py = files.find(x => x.includes('edges')), tr = files.find(x => x.includes('barrel'));
  if (py) { const P = JSON.parse(fs.readFileSync(py)), D = [[], [], []]; let both = 0, only = 0; P.forEach((q, i) => { const r = rows[i]; if (q.ok && r?.ok) { both++; D[0].push(Math.hypot(q.cap[0] - r.cap[0], q.cap[1] - r.cap[1])); D[1].push(Math.abs(Math.atan2(q.axis[1], q.axis[0]) - Math.atan2(r.axis[1], r.axis[0])) * 180 / Math.PI); D[2].push(Math.abs(q.w - r.w)); } else if (q.ok !== r?.ok) only++; }); console.log('与 Python 同时量到', both, '只有一方', only, '｜笔帽差 px 中位/95%', PenEdges.median(D[0]).toFixed(3), PenEdges.pct(D[0], 95).toFixed(3), '｜角度差° ', PenEdges.median(D[1]).toFixed(4), PenEdges.pct(D[1], 95).toFixed(4), '｜宽度差 px', PenEdges.median(D[2]).toFixed(3)); }
  if (spans.length) { const L = []; if (tr) { const b = JSON.parse(fs.readFileSync(tr)); L.push({ name: '通用光流', rows: b.t.map((t, i) => ({ t, ok: !!b.axis[i], cap: b.point[i], axis: b.axis[i] })) }); } L.push({ name: '边线拟合', rows }); const r = PenRetry.pick(L, spans); for (const x of r.report) console.log(x.name, x.pass ? '通过' : '不合格：' + x.why.join('、'), '覆盖', (100 * x.cover).toFixed(0) + '%', '最长丢失', x.longest.toFixed(2) + 's', '方向乱跳', (x.jump * 180 / Math.PI).toFixed(2) + '°'); console.log('选用', r.choice || '都不合格，应提示重拍'); }
})();
