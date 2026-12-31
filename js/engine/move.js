// 移动、控制区、铁路运输、孤立判定
import { tookCity } from './deeds.js';
import { note } from './annals.js';
import { M, TER, Heap, nbs, dist } from './geo.js';
import { TOE } from '../data/toe.js';
import * as S from './state.js';
import { G, X, at, enemyAt, stackPts, STACK, place, rng, passable, log, leadRoll, cmdRange } from './state.js';

export const BASE = { foot: 16, cav: 22, mot: 44 };
// 地面状态 0干燥 1小雨泥泞 2大泥泞 3积雪 4严寒暴雪
export const WXN = ['干燥', '潮湿', '泥泞', '积雪', '严寒'];
const WF = [1, 1.2, 1.8, 1.25, 1.55], WM = [1, 1.4, 3.1, 1.3, 1.7];
export const mob = us => us.some(u => TOE[u.t].mob === 'foot') ? 'foot' : us.some(u => TOE[u.t].mob === 'cav') ? 'cav' : 'mot';

/** 各时期的部队机动水平 */
export const era = s => { if (!s) return 1; const y = S.ym(); return y < '4108' ? .55 : y < '4110' ? .68 : y < '4203' ? .78 : y < '4211' ? .82 : y < '4307' ? .87 : y < '4406' ? .93 : 1; };
export function calcMP(u) {
  if (u.t === 'hq') { return u.lv >= 4 ? 60 : 50; }
  const T = TOE[u.t]; if (T.stat || u.st === 3) return 0;
  let b = BASE[T.mob];
  if (T.mob === 'mot') b *= .22 + .78 * Math.min(1, u.fuel / 75); else b *= .6 + .4 * Math.min(1, u.sup / 45);
  b *= 1 - .45 * u.fat / 100;
  b *= leadRoll(u, 'adm') ? 1 : leadRoll(u, 'adm') ? .92 : .82;
  b *= era(u.s);
  if (u.st === 2) b *= .6; if (u.iso) b *= u.iso > 2 ? .45 : .7;
  if (G.S1?.surprise && G.turn === 1 && u.s === 1) b *= .45; b *= S.mod(u.s, 'mp');
  return Math.max(1, Math.round(b));
}
/** 作战节奏：控制区对各时期双方的迟滞系数 */
export function tempo(s) { const y = S.ym(); return s === 0 ? (y < '4112' ? .5 : y < '4205' ? .9 : y < '4212' ? .55 : .85) : y < '4211' ? 1.1 : y < '4307' ? 1 : y < '4406' ? .85 : .5; }
/** 单步移动消耗；返回 Infinity 表示不可进入 */
export function stepCost(cl, s, a, d, b, mt = 0) {
  const T = TER[M.ter[b]], foot = cl !== 'mot'; const w = G.wx[M.zone[b]];
  let c = foot ? T.foot : T.mot; if (!c) return Infinity;
  if (mt && c > 2) c = Math.max(2, c - mt * (foot ? 2 : 3));
  c *= foot ? WF[w] : WM[w];
  const r = M.riv[a * 6 + d]; if (r) { const fz = w === 4 || (w === 3 && r === 1); c += fz ? (foot ? .5 : 1) : r === 1 ? (foot ? 1 : 3) : (foot ? 3 : 8); }
  const Z = X.zoc[1 - s], sur = G.S1?.surprise && G.turn === 1 && s === 0;
  if (G.own[b] !== s) c += sur ? 0 : foot ? .5 : 1;
  if (Z[b]) { const k = sur ? .4 : tempo(s); c += (foot ? 1 : 2) * k; if (Z[a]) c += (foot ? 2 : 4) * k; }
  return c;
}
/** 可达范围。返回 Map: 格 -> {c 消耗, p 前驱} */
export function reach(us, o = {}) {
  const u0 = us[0], s = u0.s, cl = mob(us), mp = o.mp ?? Math.min(...us.map(u => u.mp)), mt = Math.min(...us.map(u => TOE[u.t].mtn || 0));
  const from = u0.h, R = new Map([[from, { c: 0, p: -1 }]]), H = new Heap(); H.push(0, from);
  const hq = us.every(u => u.t === 'hq'), fin = us.some(u => u.c === 'F');
  while (H.size) {
    const h = H.pop(), c = H.lastK, r = R.get(h); if (c > r.c + 1e-6) continue; if (h === o.to) break;
    for (let d = 0; d < 6; d++) {
      const j = M.nb[h * 6 + d]; if (j < 0 || !passable(j)) continue;
      if (enemyAt(j, s)) continue; if ((hq || o.safe) && G.own[j] !== s) continue; if (o.safe && X.zoc[1 - s][j]) continue; if (fin && finBar(j)) continue;
      const nc = c + stepCost(cl, s, h, d, j, mt); if (nc > mp + 1e-6) continue;
      const q = R.get(j); if (!q || nc < q.c - 1e-6) { R.set(j, { c: nc, p: h }); H.push(nc, j); }
    }
  }
  return R;
}
export const finBar = h => M.lat[h] < 60.25;
export const pathTo = (R, h) => { const p = []; while (h >= 0) { p.push(h); h = R.get(h)?.p ?? -1; } return p.reverse(); };
export const canStack = (h, us) => { const inH = us.filter(u => u.h === h); return stackPts(h) - inH.reduce((a, u) => a + TOE[u.t].sz, 0) + us.reduce((a, u) => a + TOE[u.t].sz, 0) <= STACK; };

export function capture(h, s) {
  if (G.own[h] === s) return false;
  G.own[h] = s; G.fort[h] = 0;
  if (M.rail[h]) G.rail[h] = 1;
  const c = M.cityAt.get(h);
  if (c) { const v = note(c.id, s, G.city[c.id].t); G.city[c.id].o = s; G.city[c.id].t = G.turn; if (c.vp >= 3 || c.pop >= 2) log('city', s, `${S.sname[s]}占领${c.n}${v && '，' + v}`, h); if (c.pop) G.city[c.id].d = Math.min(100, G.city[c.id].d + 15 + rng.i(25)); delete G.dep[1 - s][h]; for (const L of listeners) L('city', { h, s, c }); }
  // 俘获仓库
  const dp = G.dep[1 - s][h]; if (dp) { delete G.dep[1 - s][h]; }
  // 越过空虚的司令部与机场
  for (const u of at(h).slice()) if (u.s !== s && u.t === 'hq') displace(u);
  for (const a of G.air) if (a.h === h && a.s !== s) airEvac(a);
  return true;
}
export const listeners = [];
/** 该格与补给源相连；还没算过补给时一律当作相连 */
const linked = (h, s) => { const D = X.supd?.[s]; return !D || D[h] < 1e8; };
/** 离 h 最近、与补给源相连、不挨着敌军的己方格。免得司令部躲进孤岛或包围圈 */
export function refuge(s, h, max = 99, ok = () => true) {
  let b = -1, bs = max + 1e-6; for (let j = 0; j < M.N; j++) { if (G.own[j] !== s || !linked(j, s) || !passable(j) || X.zoc[1 - s][j] || enemyAt(j, s) || !ok(j)) continue; const d = dist(j, h) + ((X.fdist?.[s]?.[j] ?? 9) < 3 ? 6 : 0); if (d < bs) { bs = d; b = j; } } return b;
}
/** 身边没有友军、与后方断绝两周以上的司令部设法撤回下属或上级附近 */
export function escapeHQ(s) {
  const D = S.divs(s); for (const q of S.live(s)) { if (q.t !== 'hq' || q.iso < 4 || D.some(u => dist(u.h, q.h) <= 4)) continue; const L = S.subs(q.id).filter(u => u.h >= 0 && !u.iso), up = S.hqOf(q), to = L[0]?.h ?? (up && !up.iso ? up.h : q.h), h = refuge(s, to, 99, q.c === 'F' ? j => M.lat[j] >= 60.25 : undefined); if (h < 0) continue; place(q, h); q.iso = 0; log('hq', s, `${q.n}司令部从被切断的地区撤出`, h); }
}
function displace(u) {
  let best = -1, bs = -1e9; const f = rearHex(u.h, u.s, 4, 12);
  best = f >= 0 && linked(f, u.s) ? f : refuge(u.s, u.h, 30); if (best < 0) best = f >= 0 ? f : S.findSpot(u.h, u.s, 0, 30);
  if (best >= 0) { place(u, best); log('hq', u.s, `${u.n}司令部仓促转移`, best); } else { S.removeUnit(u, 'hq'); log('hq', u.s, `${u.n}司令部覆灭`, u.h); G.u.forEach(v => { if (v.hq === u.id) v.hq = u.hq; }); }
}
function airEvac(a) { const t = a.w.reduce((x, w) => x + w.n, 0); let lost = 0; for (const w of a.w) { const k = Math.round(w.dam * .7 + w.n * .06); w.n -= Math.min(w.n, k); w.dam = 0; lost += k; } G.loss[a.s].air += lost; const f = rearHex(a.h, a.s, 5, 14); if (f >= 0 && linked(f, a.s)) a.h = f; else { let g = refuge(a.s, a.h, 60); if (g < 0) g = f >= 0 ? f : S.findSpot(a.h, a.s, 0, 60); if (g >= 0) a.h = g; } log('air', a.s, `${a.n}机场失守，放弃飞机${lost}架`, a.h); }
/** 沿本方控制区向后方找 min..max 距离内、离敌最远的格，优先城市 */
export function rearHex(h, s, min, max) {
  let f = [h]; const seen = new Set(f); let b = -1, bs = -1e9;
  for (let k = 1; k <= max; k++) { const n = []; for (const x of f) for (const j of nbs(x)) if (!seen.has(j) && passable(j)) { seen.add(j); if (G.own[j] !== s || enemyAt(j, s)) continue; n.push(j); if (k >= min && !X.zoc[1 - s][j]) { const c = M.cityAt.get(j); const sc = (s ? 1 : -1) * M.cx[j] / 25 + (c ? 3 : 0) + (M.rail[j] ? 1 : 0) - Math.abs(k - (min + max) / 2) * .6; if (sc > bs) { bs = sc; b = j; } } } f = n; if (!f.length) break; }
  return b;
}
/** 沿路径移动；遇未知敌军即停 */
export function moveStack(us, to, R = reach(us)) {
  const r = R.get(to); if (!r || !canStack(to, us)) return null;
  const path = pathTo(R, to), s = us[0].s; let took = 0;
  const mot = us.some(u => TOE[u.t].mob === 'mot');
  for (let i = 1; i < path.length; i++) { const h = path[i]; if (us.some(u => u.t !== 'hq')) if (capture(h, s)) { took++; tookCity(us, h); } }
  for (const u of us) { place(u, to); u.mp = Math.max(0, u.mp - r.c); if (u.t !== 'hq') { if (TOE[u.t].mob === 'mot') u.fuel = Math.max(0, u.fuel - r.c * 1.25); u.fat = Math.min(100, u.fat + r.c * (mot ? .22 : .55)); u.moved = 1; } }
  return { path, took, cost: r.c };
}
// ---------- 铁路运输 ----------
export function railNet(s) {
  const c = X['net' + s]; if (c && c.t === G.turn && c.k === G.side) return c.n; return new Map();
}
/** 从 h 出发沿完好本方铁路可达的格 */
export function railReach(h, s) {
  const o = new Map([[h, 0]]); if (!M.rail[h] || G.own[h] !== s || G.rail[h] > 0) return new Map(); let f = [h], k = 0;
  while (f.length) { k++; const n = []; for (const x of f) for (let d = 0; d < 6; d++) if (M.rail[x] >> d & 1) { const j = M.nb[x * 6 + d]; if (o.has(j) || !passable(j) || G.own[j] !== s || G.rail[j] > 0 || (X.zoc[1 - s][j] && !S.combatAt(j, s).length)) continue; o.set(j, k); n.push(j); } f = n; }
  return o;
}
export const railCost = u => u.t === 'hq' ? 4 : Math.round(S.men(u) / 1000 + S.tanks(u) * .06 + 2);
export function railMove(us, to) {
  const s = us[0].s, R = railReach(us[0].h, s), cost = us.reduce((a, u) => a + railCost(u), 0), P = G.pool[s];
  if (!R.has(to)) return { err: '目的地不在连通的铁路网上' }; if (P.railcap < cost) return { err: `铁路运力不足（需 ${cost}，余 ${Math.floor(P.railcap)}）` };
  if (us.some(u => u.mp < u.mpm * .5 && u.mpm > 0)) return { err: '剩余机动力不足一半，无法装车' }; if (!canStack(to, us)) return { err: '目的地堆叠已满' }; if (X.zoc[1 - s][us[0].h]) return { err: '处于敌方控制区，无法装车' };
  P.railcap -= cost; for (const u of us) { place(u, to); u.mp = Math.floor(u.mp * .2); u.moved = 1; u.fuel = Math.min(100, u.fuel + 10); }
  return { ok: 1, cost };
}
/** 回合初归属收拢：被本方控制区覆盖且无敌军及敌控制区的敌占格转为本方 */
export function sweepControl(s) {
  let n = 0; const l = [];
  for (let i = 0; i < M.N; i++) if (G.own[i] !== s && M.land[i] && X.zoc[s][i] >= 2 && !X.zoc[1 - s][i] && !enemyAt(i, s) && !at(i).some(u => u.s !== s) && !(M.cityAt.get(i)?.pop >= 2)) l.push(i);
  for (const i of l) { if (capture(i, s)) n++; } return n;
}
export { at, dist };
