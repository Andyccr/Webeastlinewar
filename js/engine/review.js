// 战后复盘：逐仗累计、分数转折、损失构成
import { M } from './geo.js';
import { G } from './state.js';
import { SCEN } from '../data/scen.js';
import { frames } from './chron.js';

/** a 进攻、d 防守：[次数, 得手, 己方损失, 敌方损失]；cb 战斗中投降和溃灭的人数；top 最划算的进攻，low 最亏的进攻 */
const blank = l => ({ m0: l?.men || 0, c0: l?.cap || 0, a: [0, 0, 0, 0], d: [0, 0, 0, 0], cb: 0, top: [], low: [] }), KEPT = 3;
const put = (L, x, f) => { L.push(x); L.sort((a, b) => f(b) - f(a)); if (L.length > KEPT) L.length = KEPT; };
/** 每次战斗后累计。cap 是守方在这一仗里投降和溃灭的人数 */
export function tally(r, cap) {
  if (!G.tly) { const old = G.battles.length > 0; G.tly = { t: old ? G.turn : 0, 0: blank(old && G.loss[0]), 1: blank(old && G.loss[1]) }; } // 旧存档从这时起统计
  const A = G.tly[r.s], D = G.tly[1 - r.s], own = Math.round(r.aL.men), foe = Math.round(r.dL.men), x = { id: r.id, t: r.t, h: r.h, pl: r.pl, own, foe, win: r.win };
  A.a[0]++; A.a[1] += r.win ? 1 : 0; A.a[2] += own; A.a[3] += foe; D.d[0]++; D.d[1] += r.win ? 0 : 1; D.d[2] += foe; D.d[3] += own; D.cb += Math.round(cap);
  if (r.win) put(A.top, x, y => y.foe - y.own); else put(A.low, x, y => y.own - y.foe);
}
/** 从 rec 与总损失拆出损失构成：进攻、防守、投降和溃灭、其他 */
export function losses(s) {
  const r = G.tly?.[s], T = G.loss[s]; if (!r) return null; const def = Math.max(0, r.d[2] - r.cb), o = { all: T.men - r.m0, att: r.a[2], def, cap: T.cap - r.c0 }; o.oth = Math.max(0, T.men - o.att - o.def - o.cap); return o;
}
/** 逐周分数变化（轴心国的分）：dn 来自城市，db 来自战损；up、down 为轴心国得到和失去的城市 */
export function swings() {
  const g = SCEN[G.sid].goal, C = M.cities.map(c => [c, g ? g[c.id] || 0 : c.vp]).filter(x => x[1]), sum = o => C.reduce((a, [c, w]) => a + (o[c.h] === 0 ? w : 0), 0), F = frames(), L = [];
  for (let i = 1; i < F.length; i++) { const p = F[i - 1], q = F[i]; if (q.late) continue; const n0 = sum(p.own), n1 = sum(q.own), b0 = p.x ? p.x.v - n0 : 0, b1 = q.x.v - n1; L.push({ t: q.t, dn: n1 - n0, db: b1 - b0, dv: n1 - n0 + b1 - b0, up: C.filter(([c]) => p.own[c.h] !== 0 && q.own[c.h] === 0), down: C.filter(([c]) => p.own[c.h] === 0 && q.own[c.h] !== 0) }); }
  return L;
}
