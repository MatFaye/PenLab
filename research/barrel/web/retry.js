/* 试一种 → 自检 → 不合格换下一种 → 都不合格就弃答。检查只看测量，不看“像不像词”，免得把错的挑成对的。
   PenRetry.pick([{name, rows:[{t,ok,cap:[x,y],axis:[x,y],sg?:[左,右]}]}...], [[起,止]...])
   → {choice|null, report:[{name,pass,cover,longest,jump,edge,why}]}；choice 为 null 时应提示重拍。
   门限来自少量片子，属于暂定值。 */
(function (root) {
'use strict';
const LIMIT = { cover: .9, gap: .2, jump: .02, edge: 1.2 };
const med = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : NaN; };
function check(rows, spans, lim = LIMIT) {
  let n = 0, ok = 0, gap = 0; const J = [], E = [];
  for (const [a, z] of spans) {
    const R = rows.filter(r => r.t >= a && r.t <= z); let last = a; n += R.length;
    const G = R.filter(r => r.ok); ok += G.length;
    for (const r of G) { gap = Math.max(gap, r.t - last); last = r.t; if (r.sg) E.push(Math.max(...r.sg)); } gap = Math.max(gap, z - last);
    for (let i = 2; i < G.length; i++) if (G[i].t - G[i - 2].t < .1) { const h = k => Math.atan2(G[k].axis[1], G[k].axis[0]); J.push(Math.abs(h(i) - 2 * h(i - 1) + h(i - 2))); }   // 真实的手不会让笔杆方向逐帧乱跳
  }
  const r = { cover: n ? ok / n : 0, longest: gap, jump: med(J), edge: E.length ? med(E) : null, why: [] };
  if (!(r.cover >= lim.cover)) r.why.push('跟丢太多'); if (!(r.longest <= lim.gap)) r.why.push('连续丢失太久'); if (!(r.jump <= lim.jump)) r.why.push('方向逐帧乱跳'); if (r.edge !== null && r.edge > lim.edge) r.why.push('边线不准');
  r.pass = !r.why.length; return r;
}
function pick(list, spans, lim) {
  const report = list.map(c => ({ name: c.name, ...check(c.rows, spans, lim) })), good = report.filter(r => r.pass);
  return { choice: good.length ? good.reduce((a, b) => b.jump < a.jump ? b : a).name : null, report };
}
root.PenRetry = { check, pick, LIMIT };
})(typeof self !== 'undefined' ? self : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.PenRetry;
