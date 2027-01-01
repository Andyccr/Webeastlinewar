// 动员重点：把工厂和劳力往一个方向集中。每周转移一成二，八周左右见全效；其他方向相应减产
import { EQ, SUBST, PROD } from '../data/equip.js';
import { TOE } from '../data/toe.js';
import * as S from './state.js';
import { G } from './state.js';
import { conq } from './conquest.js';

/** up 本方向全力时的增幅，dn 别的方向全力时本方向的减幅 */
export const FOC = {
  truck: { n: '卡车', up: .5, dn: .1, d: '卡车补充' }, rail: { n: '铁路运力', up: .12, dn: .03, d: '铁路货运' }, men: { n: '兵员与军备', up: .2, dn: .06, d: '新增人力和军备' },
  tk: { n: '战车', up: .4, dn: .25, d: '战车和自行火炮产量' }, air: { n: '飞机', up: .4, dn: .25, d: '飞机产量' },
};
const STEP = .125, MIN = 8; // 参谋部至少隔八周才改主意
/** 局部剧本太短，看不到效果，只在征服模式里开放 */
export const mobOn = () => !G.box || conq();
/** 某一方向当前的产量倍数 */
export function mobMul(s, k) { const W = G.pool[s].mob || {}; let m = 1; for (const x in W) m += x === k ? FOC[k].up * W[x] : -FOC[k].dn * W[x]; return m * S.mod(s, k) * S.adj(s, k === 'rail' ? 'sup' : k === 'men' ? 'men' : 'ind'); }
/** 各方向的紧缺程度，数值越大越急 */
export function needs(s) {
  const P = G.pool[s], o = { truck: 1 - (P.truckF ?? 1), rail: (P.railGap || 0) * .7, men: Math.max(P.men < (P.menW || 0) * 1.5 ? .2 : 0, P.arm < (P.armW || 0) * 1.5 ? .15 : 0), tk: 0, air: 0 };
  let need = 0, gap = 0; const left = { ...P.eq }, y = S.ym(), made = new Set(PROD[s].filter(p => S.inYm(p[1], p[2], y)).map(p => p[0])); // 只算还在生产的型号，停产的加班也补不上
  for (const u of S.divs(s)) { const T = TOE[u.t].el; for (const e in T) if (EQ[e].cat === 'tk') { need += T[e]; let g = T[e] - (u.el[e] || 0); if (g <= 0) continue; for (const a of SUBST[e] || [e]) { const x = Math.min(g, Math.max(0, left[a] || 0)); left[a] -= x; g -= x; if (g <= 0) break; } if ((SUBST[e] || [e]).some(a => made.has(a))) gap += g; } }
  if (need) o.tk = gap / need * .6;
  let f = 0, h = 0; for (const a of G.air) if (a.s === s) for (const w of a.w) { const m = Math.max(w.full || w.n, 30); f += m; h += Math.max(0, m - w.n - (P.air[w.m] || 0)); } if (f) o.air = h / f * .5;
  return o;
}
/** 参谋部的建议：最急的方向；都不缺时维持原样 */
export function advise(s) { const o = needs(s), P = G.pool[s], c = P.mobK, b = Object.keys(o).sort((x, y) => o[y] - o[x])[0]; return o[b] < .06 ? c || null : c && o[b] < (o[c] || 0) + .05 ? c : b; }
/** 每周推进一步 */
export function mobStep(s) {
  if (!mobOn()) return; const P = G.pool[s], W = P.mob ||= {};
  if (P.foc) P.mobK = P.foc === 'bal' ? null : P.foc; else if (P.mobT == null || G.turn - P.mobT >= MIN) { const k = advise(s); if (k !== (P.mobK ?? null)) { P.mobK = k; P.mobT = G.turn; } }
  for (const x in W) if (x !== P.mobK && !(W[x] = Math.max(0, W[x] - STEP))) delete W[x];
  if (P.mobK) W[P.mobK] = Math.min(1, (W[P.mobK] || 0) + STEP);
}
/** 设定重点：null 交给参谋部，'bal' 均衡，或某一方向 */
export function setFoc(s, k) { const P = G.pool[s]; if (k) P.foc = k; else { delete P.foc; delete P.mobT; } P.mobK = k ? k === 'bal' ? null : k : advise(s); }
