// 险情：按己方掌握的敌情，推算每段防线下周被攻破的风险
import { M, nbs, dist, within } from './geo.js';
import { TOE } from '../data/toe.js';
import * as S from './state.js';
import { G, X } from './state.js';
import { riverMul } from './combat.js';
import { helpCV } from './reserve.js';

/** 同样的战力比，不同时期的攻方打下来的难易不同：[1941 年 1 月起的月数, 系数]，由电脑对局统计得出 */
const EASE = [[[6, .75], [12, 1.1], [30, 1.3], [40, 1.3], [42, 2]], [[6, 1.3], [12, .95], [24, .6], [41, .65], [44, .9]]];
export function ease(s, y = S.ym()) {
  const L = EASE[s], m = (y.slice(0, 2) - 41) * 12 + +y.slice(2); if (m <= L[0][0]) return L[0][1];
  for (let i = 1; i < L.length; i++) if (m <= L[i][0]) { const [a, p] = L[i - 1], [b, q] = L[i]; return p + (q - p) * (m - a) / (b - a); } return L.at(-1)[1];
}
const MOB = new Set(['arm', 'mech', 'mot', 'cav']);
/** h → 敌我战力比。see(h) 是敌情等级，est(v, u, d) 给出对敌方数值的估计；只知道有动静的敌军按普通部队计 */
export function dangers(s, see, est) {
  const e = 1 - s, o = new Map(), F = X.fdist?.[s]; if (!F) return o; const co = S.coord(e), w0 = [1, .95, .72, .95, .85], C = new Map(); let sum = 0, n = 0;
  for (const [h, A] of X.at) { if (A[0].s !== e) continue; const d = see(h); if (d < 1) continue; const L = A.filter(u => u.t !== 'hq' && u.st !== 2); if (L.length) C.set(h, d < 2 ? null : L.map(u => { const v = est(S.cv(u, 'a'), u, d); sum += v; n++; return [v, MOB.has(TOE[u.t].sym) ? 4 : 2, u]; })); }
  if (!C.size) return o; const avg = n ? sum / n : 3;
  for (const h of X.front[s]) {
    if (!S.active(h) || !S.combatAt(h, s).length) continue; const L = [];
    for (const j of within(h, 4)) { if (!C.has(j)) continue; const k = dist(h, j), A = C.get(j); if (!A) { if (k <= 2) L.push(avg * (k === 1 ? 1 : .45)); continue; } for (const [v, r, u] of A) if (k <= r) L.push(v * (k === 1 ? riverMul(u, h) : k === 2 ? .55 : .3)); }
    if (!L.length || !nbs(h).some(j => G.own[j] === e)) continue; const a = L.sort((x, y) => y - x).slice(0, 9).reduce((x, y) => x + y, 0); o.set(h, a * co * .86 * w0[G.wx[M.zone[h]]] / Math.max(.05, S.defCV(h, s) + helpCV(h, s)));
  } return o;
}
