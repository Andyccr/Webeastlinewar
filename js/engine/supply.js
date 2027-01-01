// 后勤：铁路网 -> 补给站 -> 卡车 -> 部队；铁道部队修复；补员换装
import { M, Heap, nbs, dist, within } from './geo.js';
import { EQ, PROD, SUBST, SU } from '../data/equip.js';
import { TOE } from '../data/toe.js';
import * as S from './state.js';
import { G, X, rng, log, passable, ym } from './state.js';
import { stepCost, tempo } from './move.js';
import { indCap } from './air.js';
import { attrit } from './combat.js';
import { armyOf, order } from './army.js';
import { captured, oil } from './conquest.js';
import { mobMul, mobStep } from './mob.js';
import { beaches, shut } from './sea.js';
import { airFed } from './drop.js';

const AZOV = new Set(['rostov', 'taganrog', 'mariupol', 'berdyansk']);
/** 城市是否成了孤城：连着的己方土地不到 12 格 */
export function pocket(h, s) { const f = [h], k = new Set(f); for (const x of f) for (let d = 0; d < 6; d++) { const j = M.nb[x * 6 + d]; if (j < 0 || k.has(j) || !passable(j) || G.own[j] !== s || S.enemyAt(j, s)) continue; k.add(j); f.push(j); if (f.length >= 12) return false; } return true; }
/** 孤立港口靠海运维持，第五周起逐周减少，最低三成。列宁格勒另有拉多加湖航线，不受影响 */
export const seaF = (h, add = 0) => { const w = G.sg?.[M.cityAt.get(h)?.id]; return w ? Math.max(.3, 1 - .07 * Math.max(0, w + add - 4)) : 1; };
function sieges(s) { const o = { ...G.sg }; for (const c of M.cities) if (c.f.includes('p') && G.own[c.h] === s) { if (!G.box && !(s === 1 && c.id === 'leningrad') && pocket(c.h, s)) o[c.id] = (o[c.id] || 0) + 1; else delete o[c.id]; } G.sg = o; }
/** 与补给源连通的铁路格 -> 距离 */
export function network(s) {
  const o = new Map(); let f = [];
  for (const c of M.cities) if (c.f.includes('s') && G.own[c.h] === s && (M.cty[c.h] === 'S') === (s === 1) && G.rail[c.h] <= 0 && S.active(c.h) && (G.box || !pocket(c.h, s))) { o.set(c.h, 0); f.push(c.h); }
  if (G.box) for (let i = 0; i < M.N; i++) if (M.rail[i] && X.act[i] && G.own[i] === s && G.rail[i] <= 0 && !o.has(i) && nbs(i).some(j => !X.act[j] && M.rail[j] && G.own0[j] === s)) { o.set(i, 0); f.push(i); }
  const H = new Heap(); for (const x of f) H.push(0, x);
  while (H.size) { const x = H.pop(), k = H.lastK; if (k > o.get(x)) continue; for (let d = 0; d < 6; d++) if (M.rail[x] >> d & 1) { const j = M.nb[x * 6 + d]; if (!passable(j) || G.own[j] !== s || G.rail[j] >= .6 || S.enemyAt(j, s)) continue; const c = k + 1 + (G.rail[j] > 0 ? 4 : 0); if (c < (o.get(j) ?? 1e9)) { o.set(j, c); H.push(c, j); } } }
  X['net' + s] = { n: o, t: G.turn, k: G.side };
  return o;
}
/** 没有手动定过优先级的补给站，每周按需求自动调整 */
export const autoP = q => !q.m && (q.au || q.p === 2);
/** 运力不够分时的权重：手动定为高或急的补给站先拿到物资 */
export const heft = q => autoP(q) ? 1 : PRI[q.p];
export const PRI = [0, .5, 1, 1.6, 2.4];
export function depotCap(h, s, rd) { const c = M.cityAt.get(h); let b = 15000 + (c ? Math.min(12, c.pop) * 2000 : 0); if (rd === -1) b = !c ? 2600 : c.id === 'leningrad' ? 13000 : 6500; else b *= Math.max(.35, 1 - rd / 210); return b * (1 + EXP * (G.dep[s]?.[h]?.x || 0)); }
/** 扩建补给站：花行政点，两周后每级多收四成物资，最多三级；城市丢了就没了 */
export const EXP = .4, XMAX = 3, XWEEKS = 2, expCost = q => 12 + 8 * (q.x || 0);
export function expWhy(s, h) {
  const q = G.dep[s][h]; if (!q || q.rd == null || q.rd === -2 || G.own[h] !== s) return '这里没有能用的补给站'; if (q.rd < 0) return '港口靠海运，不能扩建'; if (q.xt) return '已经在扩建'; if ((q.x || 0) >= XMAX) return '已经扩建到最大'; return G.pool[s].ap < expCost(q) ? '行政点不足' : null;
}
export function expand(s, h) {
  const e = expWhy(s, h), q = G.dep[s][h]; if (e) return e; G.pool[s].ap -= expCost(q); q.xt = G.turn + XWEEKS; return null;
}
/** 电脑每周扩建一处最拥挤的前方补给站，只用抽调和组建剩下的行政点。全线战役从 1942 年 11 月才开始：更早扩建会让德军在 1942 年走得太远，长征服战失衡 */
export function aiExpand(s, keep = 20) {
  const P = G.pool[s], F = X.fdist?.[s]; if (!F) return; let b = -1, bv = 1.25; for (const k in G.dep[s]) { const q = G.dep[s][k]; if (F[k] > 12 || expWhy(s, +k) || P.ap < expCost(q) + keep) continue; const v = (q.dem || 0) / depotCap(+k, s, q.rd); if (v > bv) { bv = v; b = +k; } } if (b >= 0) expand(s, b);
}
/** 全部补给站：[h, 铁路距离|-1 海运] */
export function depots(s, net = network(s)) {
  const o = new Map();
  for (const [h, d] of net) if (M.cityAt.has(h) || G.dep[s][h]) o.set(h, d);
  for (const c of M.cities) if (c.f.includes('p') && !AZOV.has(c.id) && G.own[c.h] === s && !o.has(c.h) && S.active(c.h) && !(s === 0 && c.id === 'kronstadt') && !shut(c.h, s)) o.set(c.h, -1);
  for (const b of beaches(s)) if (!o.has(b.h) && !shut(b.h, s)) o.set(b.h, -1);
  if (s === 1 && G.own[M.city.leningrad.h] === 1 && S.active(M.city.leningrad.h) && !net.has(M.city.leningrad.h)) o.set(M.city.leningrad.h, -1);
  return o;
}
export const demand = u => u.t === 'hq' ? 40 : S.men(u) * .042 + S.tanks(u) * 3 + S.guns(u) * 1.2;
/** 从补给站出发的摩托化距离场 */
export function field(s, src) {
  // D 是单精度，下面的累加必须先用 fround 取成单精度再比较，否则同一格会被反复入队，长局里会卡死
  const D = new Float32Array(M.N).fill(1e9), O = new Int32Array(M.N).fill(-1), H = new Heap();
  for (const [h, c0] of src) { D[h] = c0; O[h] = h; H.push(c0, h); }
  const Z = X.zoc[1 - s], tk = tempo(s), leak = s === 0 && ym() < '4406' ? 1 : 0; // 1944 年夏季之前，苏军单支部队的渗透切不断补给线
  while (H.size) {
    const h = H.pop(), c = H.lastK; if (c > D[h] || c > 500) continue;
    if (Z[h] > leak && !X.zoc[s][h] && !src.has(h)) continue;
    for (let d = 0; d < 6; d++) { const j = M.nb[h * 6 + d]; if (j < 0 || !passable(j) || G.own[j] !== s) continue; if (S.enemyAt(j, s)) continue; const mr = M.rail[j] && G.rail[j] <= .6 ? .75 : 1; const n = Math.fround(c + Math.max(1, (stepCost('mot', s, h, d, j) - ((Z[j] ? 2 : 0) + (Z[j] && Z[h] ? 4 : 0)) * tk) * mr)); if (n < D[j]) { D[j] = n; O[j] = O[h]; H.push(n, j); } }
  }
  return { D, O };
}
export function supplyMap(s) { const dp = depots(s); return field(s, new Map([...dp].map(([h, d]) => [h, 0]))); }
/** 刷新是否被围，随时可以调用：新被围的记 1，已被围的不变，脱围的清零。
    u.iso 每周加 2，只在 supplyPhase 里增加：被切断后第一次行动时是 2，再过一周是 4 */
export function isoCheck(s) {
  const { D } = supplyMap(s); X.supd = X.supd || [null, null]; X.supd[s] = D;
  for (const u of S.live(s)) u.iso = D[u.h] > 1e8 ? u.iso || 1 : 0;
  return D;
}
/** 后路狭窄程度：从与补给站相连的安全纵深出发，沿己方控制区要走多少格。突出部的瓶颈越窄、陷得越深，数值越大；-1 为不相连 */
export function neck(s) {
  const D = X.fdist[s], E = new Int16Array(M.N).fill(-1); let f = [];
  const own = j => j >= 0 && E[j] < 0 && G.own[j] === s && passable(j);
  const dp = [...depots(s)].filter(([h, d]) => d >= 0 && D[h] >= 3 && D[h] < 999); if (!dp.length) return E;
  // 只认离补给源近的后方，免得把突出部里的补给站当成安全地带
  const lim = Math.max(...dp.map(x => D[x[0]])) >= 8 ? 8 : 4; for (const [h] of dp) if (D[h] >= lim) { E[h] = 0; f.push(h); }
  const all = f.slice(); while (f.length) { const n = []; for (const x of f) for (let d = 0; d < 6; d++) { const j = M.nb[x * 6 + d]; if (own(j) && D[j] >= 3) { E[j] = 0; n.push(j); all.push(j); } } f = n; }
  f = all; let k = 0; while (f.length) { k++; const n = []; for (const x of f) for (let d = 0; d < 6; d++) { const j = M.nb[x * 6 + d]; if (own(j)) { E[j] = k; n.push(j); } } f = n; }
  return E;
}
/** 离补给站越远送到越少。1942 年 11 月起长途追击更吃力；征服和完整战役里，苏军要到 1944 年夏季才有足够的卡车，在那之前更明显（剧本另有校准，不受影响） */
export const thin = (d, s, y) => d <= 8 ? 1 : Math.max(.2, 1 - (d - 8) / (y < '4211' ? 60 : s && y < '4406' && !G.box && (G.mode === 'conq' || G.mode === 'camp') ? 14 : 28));
/** 部队存粮的每周变化。后路通着、只是到货少的部队，存粮停在与到货相称的水平（到货四成约停在 30），不会一直掉到零 */
export const FLOOR = 75; export const drift = (v, f) => { const n = v - 37 + 80 * f, k = FLOOR * f; return cl(n >= k ? n : v >= k ? k : Math.min(k, Math.max(n, v + 12))); };
/** 每回合补给分配 */
export function supplyPhase(s) {
  sieges(s);
  const net = network(s), dp = depots(s, net), P = G.pool[s], y = ym(), rep = { dep: 0, del: 0, dem: 0, iso: 0, low: 0, trucks: 0, why: { r: 0, q: 0, d: 0, t: 0, w: 0 } }; // why：各原因造成的缺口（吨）
  const AJ = S.adj(s, 'sup');
  // 总运量
  const base = (s ? (y < '4201' ? 150e3 : y < '4301' ? 175e3 : y < '4401' ? 218e3 : 280e3) : (y < '4201' ? 185e3 : y < '4301' ? 200e3 : y < '4401' ? 200e3 : 180e3)) * (G.box ? .5 : 1) * (.55 + .45 * indCap(s)) * mobMul(s, 'rail');
  // 需求：每个单位由最近（卡车路程）的补给站负责
  for (const [h, rd] of dp) { const q = G.dep[s][h] || (G.dep[s][h] = { st: rd < 0 ? 2000 : 1500, p: 2 }); q.rd = rd; q.dem = 0; }
  for (const h in G.dep[s]) { const q = G.dep[s][h]; if (G.own[h] !== s) { delete q.x; delete q.xt; } else if (q.xt && dp.has(+h) && G.turn >= q.xt) { q.x = (q.x || 0) + 1; delete q.xt; } }
  for (const h in G.dep[s]) if (!dp.has(+h)) { const q = G.dep[s][h]; q.rd = -2; q.dem = 0; q.in = 0; q.st *= .5; if (q.st < 80) delete G.dep[s][h]; }
  const src = new Map([...dp].map(([h, rd]) => [h, rd < 0 ? 3 : 0])); const { D, O } = field(s, src);
  X.supd = X.supd || [null, null]; X.supd[s] = D; X.supo = X.supo || [null, null]; X.supo[s] = O;
  const L = S.live(s), by = new Map(); let ton = 0;
  for (const u of L) { u.dem = demand(u) * (1 + (u.st === 1 ? .2 : 0)); const d = D[u.h]; if (d > 1e8) { u.f = airFed(u); u.iso = !u.iso ? 1 : u.iso < 2 ? 2 : u.iso + 2; if (u.t !== 'hq') rep.iso++; continue; } u.iso = 0; const o = O[u.h]; (by.get(o) || by.set(o, []).get(o)).push(u); G.dep[s][o].dem += u.dem; ton += u.dem * (1 + d / 12); rep.dem += u.dem; }
  let want = 0, need1 = 0; const inn = [];
  for (const [h, rd] of dp) { const q = G.dep[s][h], cap = depotCap(h, s, rd); if (autoP(q)) { q.p = q.dem > cap * 2.2 ? 3 : 2; q.au = 1; } const near = (X.fdist?.[s]?.[h] ?? 5) <= 14 ? 1 : .2; const w = Math.max(0, Math.min(cap * Math.max(.5, PRI[q.p]), q.dem * 1.05 + (cap * PRI[q.p] * .8 * near - q.st) * .35)); const w1 = Math.min(w, Math.max(0, q.dem * 1.05 - q.st) * (q.p ? 1 : 0)); inn.push([q, w, w1]); want += w; need1 += w1; }
  // 运力先满足当周需求，剩下的才用来囤积
  let k1 = base / Math.max(1, need1); if (k1 < 1) { let a = 0, b = 20; for (let i = 0; i < 24; i++) { k1 = (a + b) / 2; let t = 0; for (const [q, , w1] of inn) t += w1 * Math.min(1, k1 * heft(q)); if (t > base) b = k1; else a = k1; } k1 = a; } else k1 = 1e3;
  const k2 = Math.min(1, Math.max(0, base - need1) / Math.max(1, want - need1)); for (const [q, w, w1] of inn) { q.in = w1 * Math.min(1, k1 * heft(q)) + (w - w1) * k2; q.st += q.in; rep.dep += q.in; }
  P.freight = base; P.freightUse = rep.dep; P.fk = [k1, k2];
  const tn = ton * .55; const tf = Math.min(1, Math.pow(P.trucks / Math.max(1, tn), .5)); rep.trucks = tf; P.truckF = tf;
  for (const [o, us] of by) {
    const q = G.dep[s][o]; const need = us.reduce((a, u) => a + u.dem, 0); let r = Math.min(1, q.st / need);
    if (r < .95) { // 从邻近补给站调剂
      const alt = [...src.keys()].filter(h => h !== o && dist(h, o) <= 7 && G.dep[s][h].st > 400).sort((a, b) => dist(a, o) - dist(b, o)).slice(0, 3);
      for (const h of alt) { const q2 = G.dep[s][h], own = (by.get(h) || []).reduce((a, u) => a + u.dem, 0); const sp = Math.max(0, q2.st - own) * .8; const t = Math.min(sp, need * (1 - r)); q2.st -= t; r += t / need * .85; if (r >= 1) break; }
    }
    q.st = Math.max(0, q.st - need * Math.min(1, r)); if (q.rd < 0) r = Math.min(1, r) * seaF(+o);
    for (const u of us) {
      const w = G.wx[M.zone[u.h]], d = D[u.h] / [1, 1.2, 2, 1.2, 1.45][w]; let f = r * (thin(d, s, y)) * (.4 + .6 * tf) * [1, .97, .75, .93, .84][w];
      if (u.t !== 'hq') { const a = Math.min(1, r), b = thin(d, s, y), d1 = thin(D[u.h], s, y), t = .4 + .6 * tf, W = rep.why; W[k1 < 1e3 ? 'r' : 'q'] += u.dem * (1 - a); W.d += u.dem * a * (1 - d1); W.t += u.dem * a * d1 * (1 - t); W.w += Math.max(0, u.dem * (a * d1 * t - a * b * t * [1, .97, .75, .93, .84][w])); }
      if (AJ !== 1) { const g = Math.min(1, f * AJ); if (u.t !== 'hq' && g < f) rep.why.a = (rep.why.a || 0) + u.dem * (f - g); f = g; } f *= S.leadRoll(u, 'adm') ? 1.06 : .94; if (s === 0 && y >= '4112' && y <= '4202' && w === 4) f *= .85; u.f = Math.min(1, f); rep.del += u.dem * u.f; if (u.f < .45 && u.t !== 'hq') rep.low++;
    }
  }
  P.railGap = rep.why.r / Math.max(1, rep.dem);
  const ol = P.oil = oil(s);
  for (const u of L) {
    if (u.t === 'hq') continue; const f = u.f || 0; u.sup = u.iso ? cl(u.sup - 37 + 80 * f) : drift(u.sup, f); u.amm = cl(u.amm - 4 + 58 * f); u.fuel = cl(u.fuel + 72 * f * ol - 2);
    if (u.iso >= 1) { const c = M.cityAt.get(u.h); if (c?.pop >= 5) { const k = 3 * Math.max(0, u.iso - 6); u.sup = Math.max(u.sup, 32 - k); u.amm = Math.max(u.amm, 25 - k); } }
    if (u.sup < 15) { attrit(u, u.iso ? Math.min(.11, .02 + .02 * u.iso) : .007, 0, u.iso ? 1.6 : 1); u.mor = Math.max(15, u.mor - (u.iso ? 2 : 0)); }
  }
  // 卡车损耗与补充
  P.trucks = Math.max(20000, P.trucks * .985 + (s ? (y < '4201' ? 1400 : y < '4301' ? 2600 : 4200) : y < '4401' ? 2600 : 2000) * (G.box ? .4 : 1) * mobMul(s, 'truck'));
  P.railcap = (s ? (y < '4201' ? 150 : y < '4301' ? 170 : 210) : y < '4201' ? 110 : 140) * (G.box ? .6 : 1);
  return rep;
}
const cl = x => Math.max(0, Math.min(100, x));

// ---------- 铁路修复 ----------
export function railPhase(s) {
  const net = network(s); let n = 0;
  // 自动选择目标：未设定时朝前线推进
  for (const r of G.rr) {
    if (r.s !== s) continue; if (r.to != null && r.to >= 0 && (G.own[r.to] !== s || net.has(r.to))) { if (net.has(r.to)) r.to = null; }
    let p = r.p * (G.box ? 1 : 1) + (rng.p(.5) ? 1 : 0); const w = G.wx[2]; if (w === 2 || w === 4) p = Math.max(2, p - 1);
    const path = repairPath(s, net, r.to, r); r.path = path; r.done = 0; if (!path) continue;
    for (const h of path) { if (p <= 0) break; if (G.rail[h] > 0) { p -= 1; G.rail[h] = 0; n++; r.done++; net.set(h, 0); r.h = h; } }
  }
  // 零散修复：铁路网边缘
  const L = []; for (let i = 0; i < M.N; i++) if (G.rail[i] > 0 && G.own[i] === s && !X.zoc[1 - s][i]) { if (G.rail[i] < .95) { G.rail[i] = Math.max(0, G.rail[i] - .35); continue; } if (nbs(i).some(j => net.has(j) && linked(i, j))) L.push(i); }
  let k = (s ? 6 : 5) * (G.box ? .6 : 1) * (ym() > '4205' ? 1.4 : 1); L.sort((a, b) => (X.fdist?.[s]?.[a] ?? 99) - (X.fdist?.[s]?.[b] ?? 99)); for (const i of L) { if (k-- <= 0) break; if (rng.p(.6)) { G.rail[i] = 0; n++; } }
  return n;
}
const linked = (a, b) => { for (let d = 0; d < 6; d++) if ((M.rail[a] >> d & 1) && M.nb[a * 6 + d] === b) return true; return false; };
export function repairPath(s, net, to, me) {
  const H = new Heap(), D = new Map(), P = new Map(); for (const h of net.keys()) { D.set(h, 0); H.push(0, h); }
  const others = G.rr.filter(r => r !== me && r.s === s && r.to != null).map(r => r.to); let best = null, bs = -1e9;
  while (H.size) {
    const x = H.pop(), c = H.lastK; if (c > D.get(x)) continue;
    if (to != null && x === to) { best = x; break; }
    if (to == null && c > 0) { const ct = M.cityAt.get(x); const fd = X.fdist?.[s]?.[x] ?? 20; const sc = -c * .7 - Math.abs(fd - 4) * 1.1 + (ct ? 3 + Math.min(4, ct.pop * .4) : 0) - others.filter(o => dist(o, x) < 9).length * 7 + load(s, x); if (ct && sc > bs) { bs = sc; best = x; } }
    if (c > 40) break;
    for (let d = 0; d < 6; d++) if (M.rail[x] >> d & 1) { const j = M.nb[x * 6 + d]; if (!passable(j) || G.own[j] !== s || X.zoc[1 - s][j] && !S.combatAt(j, s).length) continue; const n = c + (G.rail[j] > 0 ? 1 : .05); if (n < (D.get(j) ?? 1e9)) { D.set(j, n); P.set(j, x); H.push(n, j); } }
  }
  if (best == null) return null; if (to == null && me) me.to = best;
  const p = []; let x = best; while (x != null) { p.push(x); x = P.get(x); } return p.reverse();
}
function load(s, x) { let n = 0; for (const h of within(x, 4)) n += S.combatAt(h, s).length; return Math.min(12, n * .7); }

// ---------- 生产与补员 ----------
const ARMW = [{ 41: 4600, 42: 6000, 43: 9000, 44: 11000, 45: 7000 }, { 41: 11000, 42: 17000, 43: 22000, 44: 26000, 45: 27000 }];
const MENW = [{ 41: 19000, 42: 32000, 43: 40000, 44: 30000, 45: 15000 }, { 41: 100000, 42: 78000, 43: 66000, 44: 52000, 45: 42000 }];
export function popCap(s) { if (!s) return 1; let a = 0, b = 0; for (const c of M.cities) if (M.cty[c.h] === 'S') { b += c.pop; if (G.own[c.h] === 1) a += c.pop; } return .55 + .45 * a / b; }
export function prodRates(s, y = ym()) {
  const cap = indCap(s), o = {}, tk = mobMul(s, 'tk'); for (const [e, a, b, r, f] of PROD[s]) if (S.inYm(a, b, y)) { let k = 1; if (f) { const c = M.city[f], q = G.city[f]; k = G.own[c.h] === s ? 1 - q.d / 100 : .35 + .5 * (q.ev || 0) / 100; } else k = cap; o[e] = (o[e] || 0) + r * k * 7 / 30.4 * (EQ[e].cat === 'tk' ? tk : 1); } return o;
}
export function production(s) {
  mobStep(s); const mm = mobMul(s, 'men');
  const P = G.pool[s], y = ym(), yr = Math.min(45, +y.slice(0, 2)), sc = G.box ? .25 : 1; const df = [1, 1][s] * (G.human[s] ? [1.2, 1, .9][G.diff] : [.85, 1, 1.15][G.diff]);
  const R = prodRates(s, y); for (const e in R) P.eq[e] = (P.eq[e] || 0) + R[e] * sc * df;
  P.cap = captured(s); const arm = (ARMW[s][yr] * indCap(s) * sc + P.cap * 30) * df * mm, mn = MENW[s][yr] * popCap(s) * sc * df * mm; P.arm += arm; P.men += mn; const back = P.hosp * .07; P.hosp -= back; P.men += back * .75;
  P.armW = arm; P.menW = mn + back * .75; P.ap = Math.min(300, P.ap + (s ? 26 : 22) * (G.box ? .6 : 1));
  for (const c of M.cities) { const q = G.city[c.id]; if (q.d > 0) q.d = Math.max(0, q.d - 1.2); }
  if (y > '4112' && s === 1) for (const c of M.cities) if (c.ind && M.cty[c.h] === 'S' && G.own[c.h] === 0) { const q = G.city[c.id]; if (q.ev && q.ev < 100) q.ev = Math.min(100, q.ev + 1); }
}
/** 从战车库存里凑齐 el 要的坦克和自行火炮（型号可以替代），凑到八成五就算够；返回取走的型号和数量，不够返回 null */
export function takeTk(s, el, dry) {
  const P = G.pool[s], o = {}; let need = 0, got = 0;
  for (const e in el) if (EQ[e].cat === 'tk') { let n = el[e]; need += n; for (const a of SUBST[e] || [e]) { const x = Math.min(n, Math.max(0, Math.floor(P.eq[a] || 0) - (o[a] || 0))); if (x > 0) { o[a] = (o[a] || 0) + x; n -= x; got += x; } if (n <= 0) break; } }
  if (got < need * .85) return null; if (!dry) for (const a in o) P.eq[a] -= o[a]; return o;
}
const TKU = 40, CUT = .75;
/** 库存战车够装备这种部队（只对战车部队而言） */
export const stocked = (s, t) => TOE[t].tk >= TKU && !!takeTk(s, TOE[t].el, 1);
/** 储备兵员超过 MANY 人时，步兵师旅的组建打六折，免得兵员闲置 */
export const MANY = 300000; const MCUT = .6;
export const flush = (s, t) => TOE[t].sym === 'inf' && TOE[t].men >= 4000 && G.pool[s].men >= MANY;
/** 组建需要的行政点：现成战车够用时打七五折，兵员充足时步兵打六折 */
export const buildCost = (s, t, ap) => Math.ceil(ap * (stocked(s, t) ? CUT : flush(s, t) ? MCUT : 1));
/** 支援营团当前的装备 */
export const suEl = k => { const T = SU[k]; return T.up && ym() >= T.up[1] ? { [T.up[0]]: 21 } : T.el; };
export function replacements(s) {
  const P = G.pool[s], D = X.fdist?.[s], out = { men: 0, tk: 0 }; const y = ym();
  const L = S.divs(s).filter(u => !u.iso && u.st !== 3 && (u.f ?? 1) > .3).map(u => { const p = S.pct(u); const d = D ? D[u.h] : 5; const rf = u.st === 1 && d >= 3; const T = TOE[u.t]; let r = rf ? .34 : u.st === 1 ? .16 : d >= 3 ? .13 : u.fought >= G.turn - 1 ? .07 : .10; if (p < .4 && !rf) r *= .8; if (order(armyOf(u)) === 'res') r *= 1.35; return { u, p, r: r * (.5 + .5 * (u.f ?? 1)), k: (rf ? -1 : 0) + p + (T.sym === 'arm' || T.sym === 'mech' ? -.15 : 0) - (u.g ? .1 : 0) }; }).sort((a, b) => a.k - b.k);
  for (const { u, p, r } of L) {
    const T = TOE[u.t], m0 = S.men(u); let nm = 0;
    for (const e in T.el) {
      const E = EQ[e], have = u.el[e] || 0; let need = T.el[e] - have; if (need <= 0) continue; need = Math.min(need, Math.max(1, rng.round(T.el[e] * r)));
      if (E.sp) {
        for (const a of SUBST[e] || [e]) { const s0 = Math.floor(P.eq[a] || 0); if (s0 <= 0) continue; const x = Math.min(need, s0, Math.floor(P.men / Math.max(1, E.men))); if (x <= 0) continue; P.eq[a] -= x; u.el[a] = (u.el[a] || 0) + x; P.men -= x * E.men; nm += x * E.men; out.tk += x; need -= x; if (need <= 0) break; }
      } else { const x = Math.min(need, Math.floor(P.men / E.men), Math.floor(P.arm / E.c)); if (x <= 0) continue; P.men -= x * E.men; P.arm -= x * E.c; u.el[e] = have + x; nm += x * E.men; }
    }
    // 回收替代/过时装备
    for (const e in u.el) if (!T.el[e] && EQ[e].cat === 'tk') { const same = Object.keys(T.el).filter(k => SUBST[k]?.includes(e)); const full = same.length && same.every(k => (u.el[k] || 0) >= T.el[k]); if (!same.length || full) { const x = Math.min(u.el[e], Math.max(1, Math.round(T.tk * .15))); u.el[e] -= x; if (!u.el[e]) delete u.el[e]; P.eq[e] = (P.eq[e] || 0) + x; } }
    if (nm > 0) { out.men += nm; const rx = s ? (y < '4201' ? 26 : y < '4301' ? 32 : 38) : y < '4301' ? 55 : y < '4401' ? 45 : 36; const w = nm / Math.max(m0 + nm, 1); u.exp = u.exp * (1 - w) + Math.max(rx, Math.min(u.exp, rx)) * w; }
  }
  // 直属支援部队补充
  for (const q of G.u) if (q.t === 'hq' && q.s === s && !q.dead && q.lv === 2 && q.su && rng.p(.08) && P.arm > 6000) { const o = Object.keys(SU).filter(k => SU[k].s === s && (!SU[k].from || SU[k].from <= y) && (q.su[k] || 0) < 3 && k !== 'tig' && takeTk(s, suEl(k), 1)); const k = rng.pick(o); const n = Object.values(q.su).reduce((a, b) => a + b, 0); if (k && n < 10) { takeTk(s, suEl(k)); q.su[k] = (q.su[k] || 0) + 1; P.arm -= SU[k].c * 10; } }
  return out;
}
/** 编制升级 */
export function upgrades(s) { const y = ym(); for (const u of S.divs(s)) { const q = TOE[u.t].up; if (!q || y < q[1] || u.iso || (X.fdist?.[s]?.[u.h] ?? 5) < 1) continue; if (!rng.p(u.st === 1 ? .5 : .14) || S.stackPts(u.h) - TOE[u.t].sz + TOE[q[0]].sz > S.STACK) continue; const o = TOE[q[0]].el; for (const e in u.el) if (!(e in o) && EQ[e].cat !== 'tk') { const n = u.el[e]; const P = G.pool[s]; P.men += n * EQ[e].men; P.arm += n * EQ[e].c; delete u.el[e]; } for (const e in o) if (u.el[e] > o[e]) { const x = u.el[e] - o[e]; G.pool[s].men += x * EQ[e].men; if (EQ[e].sp) G.pool[s].eq[e] = (G.pool[s].eq[e] || 0) + x; else G.pool[s].arm += x * EQ[e].c; u.el[e] = o[e]; } u.t = q[0]; if (q[0] === 'tb41') { const o = u.n; u.n = ''; let n = o.replace('坦克师', '坦克旅'); while (S.taken(s, n)) n = n.replace(/\d+/, x => +x + 1); u.n = n; u.ab = n.match(/\d+/)?.[0] ?? u.ab; } S.reindex(); } }
