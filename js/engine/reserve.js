// 预备队：本方回合结束时还留着一半以上机动力的后方部队，对方进攻附近格子时可能赶去增援
import { nbs } from './geo.js';
import { TOE } from '../data/toe.js';
import * as S from './state.js';
import { G, X, combatAt, leadRoll, rng } from './state.js';

/** 赶到时已在交火，只发挥这一比例的战力 */
export const LATE = .7, MAXR = 2;
const RG = { foot: 2, cav: 3, mot: 4 };
export const resRange = u => RG[TOE[u.t].mob];
/** 能否充当预备队。钉在敌军控制区里、疲惫、缺补给或已经出动过的部队都不行 */
export const ready = u => u.t !== 'hq' && u.st === 0 && !u.rt && !u.iso && !TOE[u.t].stat && u.mpm > 0 && u.mp >= u.mpm * .5 && u.sup >= 30 && u.fat < 50 && u.rv !== G.turn && !X.zoc[1 - u.s][u.h];
/** 能增援 h 的 s 方预备队 [[部队, 距离]]，近的、强的在前。沿己方控制的格子推算，被隔断的赶不到 */
export function reserves(h, s) {
  const o = [], seen = new Set([h]); let f = [h];
  for (let k = 1; k <= 4 && f.length; k++) { const n = []; for (const x of f) for (const j of nbs(x)) { if (seen.has(j)) continue; seen.add(j); if (G.own[j] !== s || !S.passable(j)) continue; n.push(j); for (const u of combatAt(j, s)) if (k <= resRange(u) && ready(u)) o.push([u, k]); } f = n; }
  return o.map(x => [...x, S.cv(x[0], 'd')]).sort((a, b) => b[2] / (b[1] + 1) - a[2] / (a[1] + 1));
}
export const CALL = .7; // 平均每支预备队按时赶到的机会
/** 预计增援的防御战力（已乘地形与工事），供电脑和险情推算 */
export const helpCV = (h, s, L = reserves(h, s)) => L.slice(0, MAXR).reduce((a, x) => a + x[2], 0) * LATE * CALL * S.defMul(h);
/** 遭到进攻：由指挥官的主动性决定谁能及时赶到。守得住或明显守不住时不动用 */
export function commit(h, s, est) {
  if (est < 1.2 || est > 9) return []; const o = [];
  for (const [u] of reserves(h, s)) { if (o.length >= MAXR) break; if (leadRoll(u, 'ini') || rng.p(.3)) o.push(u); }
  for (const u of o) u.rv = G.turn; return o;
}
