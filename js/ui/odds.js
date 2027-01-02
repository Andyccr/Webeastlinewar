// 进攻胜算预估：地图标签、“胜算”图层与进攻窗口共用同一算法
import { M, TER, nbs, dist, placeName } from '../engine/geo.js';
import { gaps } from '../engine/gap.js';
import { SCEN } from '../data/scen.js';
import * as S from '../engine/state.js';
import { G, X } from '../engine/state.js';
import { estimate, canAttack, barCost } from '../engine/combat.js';
import { dangers, ease } from '../engine/threat.js';
import { reserves, helpCV } from '../engine/reserve.js';
import { V, det, selUnits, blur } from './view.js';

/** 侦察到的、可能赶来增援 h 的敌方预备队 */
export const foeRes = h => reserves(h, 1 - V.me).filter(x => det(x[0].h) >= 2);
/** 这些预备队平均能增加多少防御战力 */
export const foeHelp = (h, L = foeRes(h)) => helpCV(h, 1 - V.me, L.map(x => [x[0], x[1], blur(x[2], x[0], det(x[0].h))]));
/** 某些部队进攻 h 的战力比（按己方掌握的敌情）。能准备进攻就按准备进攻算；谁都打不了返回 null */
export function odds(us, h) {
  const delib = us.some(u => canAttack(u, h, true)), J = us.filter(u => canAttack(u, h, delib)), F = S.combatAt(h, 1 - V.me); if (!J.length || !F.length) return null;
  const e = estimate(J, h, delib), k = blur(1, F[0], det(h)); const r = e.a / (e.d * k); return { r, p: chance(J, h, delib, e.a / (e.d * k + foeHelp(h)), e.a), delib, n: J.length };
}
const bk = [];
/** 平均每支作战部队分到多少支援部队。轮到对方行动时才会补充，所以每个行动阶段算一次 */
function backing(s) {
  const c = bk[s]; if (c && c.G === G && c.t === G.turn && c.a === G.side) return c.v; let n = 0; for (const q of G.u) if (q.s === s && q.t === 'hq' && q.su && q.h >= 0) for (const k in q.su) n += Math.min(3, q.su[k]);
  const v = n / Math.max(1, S.divs(s).length); bk[s] = { G, t: G.turn, a: G.side, v }; return v;
}
/** 攻克的把握（0 到 1）。系数由上万次模拟进攻拟合，再用没参与拟合的对局核对；只用玩家看得到的情况，守军后方的支援部队按对方全军的平均水平计 */
export function chance(us, h, delib, r, a, bar) {
  const s = us[0].s, y = S.ym(), late = Math.max(0, Math.min(1, ((y.slice(0, 2) - 41) * 12 + +y.slice(2) - 16) / 18)), /* 1942 年春到 1943 年秋逐渐加到苏军进攻上 */ Q = new Set(), A = new Set(); let su = 0, mot = 0; if (s === 0 && G.turn === 1 && G.S1?.surprise) r /= .6;
  for (const u of us) { if (S.toe(u).mob === 'mot') mot++; let q = S.hqOf(u), n = 0, m = q; while (q && n++ < 2) { if (!Q.has(q.id) && q.su && q.h >= 0 && dist(q.h, u.h) <= S.cmdRange(q)) { Q.add(q.id); for (const k in q.su) su += Math.min(3, q.su[k]); } q = S.hqOf(q); } while (m && m.lv < 2) m = S.hqOf(m); A.add(m?.id); }
  const z = -7.04 + 6.88 * Math.log(Math.max(.05, r)) + .47 * Math.log(Math.max(.3, a)) + (delib ? -1.25 : 0) + s * .28 - (A.size > 1 ? .07 : 0) + (S.combatAt(h, 1 - s).every(u => u.iso) ? 1.46 : 0) + 1.73 * Math.log1p(su) / Math.sqrt(Math.max(1, a)) - .44 * (TER[M.ter[h]].def - 1) + (det(h) >= 2 ? .23 * G.fort[h] : 0) + .76 * mot / us.length + (s ? late * .41 : .96 - 4.32 * Math.log1p(backing(1 - s))) + (bar && delib ? 1.5 * Math.log1p(barCost(us) / 250 / Math.max(1, a)) : 0);
  return 1 / (1 + Math.exp(-z));
}
export const around = h => nbs(h).flatMap(j => S.combatAt(j, V.me));
/** 选中部队周围的目标：h → {sel 选中部队的胜算, all 周围全部部队的胜算} */
export function targets() {
  if (V.odds) return V.odds; const o = V.odds = new Map(), us = selUnits().filter(u => u.t !== 'hq'); if (V.busy || V.mode !== 'move' || !us.length || G.over || G.side !== V.me) return o;
  for (const u of us) for (const h of nbs(u.h)) if (!o.has(h) && S.combatAt(h, 1 - V.me).length) o.set(h, { sel: odds(us, h), all: odds(around(h), h) }); return o;
}
/** 全线战机：每个接敌的敌方格，周围还能进攻的部队合力攻克的把握 */
export function chances() {
  const o = new Map(); if (G.over || G.side !== V.me) return o; const seen = new Set();
  for (const u of S.divs(V.me)) for (const h of nbs(u.h)) { if (seen.has(h)) continue; seen.add(h); if (S.combatAt(h, 1 - V.me).length && S.active(h)) { const r = odds(around(h), h); if (r) o.set(h, r.p); } } return o;
}
/** 我方防线各格的险情：h → 敌我战力比乘以时期系数，按侦察到的敌情推算 */
export const risks = () => V.risk ||= G.over ? new Map() : new Map([...dangers(V.me, h => det(h), blur)].map(([h, r]) => [h, r * ease(V.me)]));
/** 我方防线的缺口：侦察到的敌军机动部队不打仗可能钻进来的地方 */
export const holes = () => V.gaps ||= G.over || G.full && !X.fdist ? [] : gaps(V.me, u => det(u.h) >= 2, c => { const g = SCEN[G.sid].goal; return Math.min(10, g ? g[c.id] || 0 : c.vp); });
/** 缺口的说明文字 */
export const gapTxt = z => `敌军机动部队可能从这里钻进来，最深到${placeName(z.to)}`;
/** 分档经电脑对局核对：下周被攻破的大约各占 3%、20%、45%、75%，双方和各年份都接近 */
export const peril = r => r < 1.5 ? 0 : r < 2.6 ? 1 : r < 5 ? 2 : 3;
export const PNAME = ['稳固', '需留意', '危险', '很危险'];
/** 与进攻窗口的文字分档一致 */
export const grade = p => p < .25 ? 0 : p < .6 ? 1 : p < .85 ? 2 : 3;
export const GCOL = ['#ff8a6b', '#ffd05e', '#b6e07c', '#7fe39a'];
export const pct = p => p < .05 ? '不到 5%' : p > .95 ? '95% 以上' : `约 ${Math.round(p * 20) * 5}%`;
/** 地图上的短标签 */
export const rt = p => p < .05 ? '<5%' : p > .95 ? '>95%' : `${Math.round(p * 20) * 5}%`;
export const ratio = r => r >= 1 ? `${Math.min(99, r).toFixed(1)} : 1` : `1 : ${Math.min(99, 1 / Math.max(.01, r)).toFixed(1)}`;
