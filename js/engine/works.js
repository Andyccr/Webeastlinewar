// 防线工程：花行政点在后方预先修工事，部队退下来就有现成阵地
import { M, TER, nbs, dist, Heap } from './geo.js';
import * as S from './state.js';
import { G, X, log } from './state.js';

/** 每格行政点、目标等级、离前线最远多少格、同时施工的格数 */
export const DIG = 3, DLV = 2, DMAX = 12, DNUM = 24, DSTEP = .5;
export const digs = s => G.dig?.[s] || {};
/** 不能在 h 施工的原因，能施工时返回 null */
export function digWhy(s, h) {
  if (!S.passable(h) || G.own[h] !== s) return '只能在己方控制的陆地上修'; if (digs(s)[h] != null) return '这里已经在修'; if (G.fort[h] >= DLV) return '这里已经有 2 级工事';
  if (X.zoc[1 - s][h]) return '紧挨敌军，只能靠部队自己挖'; if ((X.fdist?.[s]?.[h] ?? 999) > DMAX) return `离前线太远，要在 ${DMAX * 25} 公里以内`; return null;
}
/** 从 a 到 b 的防线：尽量走江河、森林和城市，绕路不多。返回经过的格子，连不上时为空 */
export function trace(s, a, b) {
  if (a === b) return [a]; const D = new Map([[a, 0]]), P = new Map(), H = new Heap(); H.push(0, a); const lim = dist(a, b) + 4;
  while (H.size) {
    const h = H.pop(), c = H.lastK; if (h === b) break; if (c > D.get(h) + 1e-6) continue;
    for (const j of nbs(h)) { if (!S.passable(j) || G.own[j] !== s || X.zoc[1 - s][j] || dist(a, j) + dist(j, b) > lim) continue; let rv = 0; for (let d = 0; d < 6; d++) rv = Math.max(rv, M.riv[j * 6 + d]); const n = c + 1.3 - Math.min(.45, (TER[M.ter[j]].def - 1) * .35 + rv * .12); if (n < (D.get(j) ?? 1e9) - 1e-6) { D.set(j, n); P.set(j, h); H.push(n, j); } }
  }
  if (!P.has(b)) return []; const o = [b]; while (o.at(-1) !== a) o.push(P.get(o.at(-1))); return o.reverse();
}
/** 一段防线里真正要动工的格子 */
export const plan = (s, a, b) => trace(s, a, b).filter(h => !digWhy(s, h));
export function dig(s, L) {
  L = [...new Set(L)].filter(h => !digWhy(s, h)); if (!L.length) return '这一段没有可以动工的地方'; const P = G.pool[s]; if (P.ap < L.length * DIG) return `行政点不足，需要 ${L.length * DIG} 点`; if (Object.keys(digs(s)).length + L.length > DNUM) return `同时最多修 ${DNUM} 格`;
  P.ap -= L.length * DIG; G.dig = G.dig || [{}, {}]; for (const h of L) G.dig[s][h] = G.turn; return null;
}
/** 停工。当周刚下令的退回行政点 */
export function undig(s, L) { let n = 0; for (const h of L) { const t = digs(s)[h]; if (t == null) continue; if (t === G.turn) G.pool[s].ap = Math.min(300, G.pool[s].ap + DIG); delete G.dig[s][h]; n++; } return n ? null : '这里没有工程'; }
/** 还要几周修好 */
export const digLeft = h => Math.ceil(Math.max(0, DLV - G.fort[h]) / (DSTEP * (G.wx[M.zone[h]] >= 3 ? .6 : 1) * S.mod(G.own[h], 'dig')) - 1e-6);
/** 每周施工。敌军贴近时停工，丢了就作废 */
export function digStep(s) {
  const Q = digs(s), done = []; for (const k in Q) { const h = +k; if (G.own[h] !== s) { delete Q[k]; continue; } if (X.zoc[1 - s][h]) continue; G.fort[h] = Math.min(DLV, G.fort[h] + DSTEP * S.mod(s, 'dig') * (G.wx[M.zone[h]] >= 3 ? .6 : 1)); if (G.fort[h] >= DLV - 1e-3) { G.fort[h] = Math.max(G.fort[h], DLV); delete Q[k]; done.push(h); } }
  if (done.length) { const c = done.map(h => [h, M.cityAt.get(h)]).find(x => x[1]); log('event', s, `后方工事完工 ${done.length} 格${c ? `，包括${c[1].n}` : ''}`, c ? c[0] : done[done.length >> 1]); }
}
