// 进攻胜算预估：地图标签、“胜算”图层与进攻窗口共用同一算法
import { nbs } from '../engine/geo.js';
import * as S from '../engine/state.js';
import { G } from '../engine/state.js';
import { estimate, canAttack } from '../engine/combat.js';
import { dangers } from '../engine/threat.js';
import { V, det, selUnits, blur } from './view.js';

/** 某些部队进攻 h 的战力比（按己方掌握的敌情）。能准备进攻就按准备进攻算；谁都打不了返回 null */
export function odds(us, h) {
  const delib = us.some(u => canAttack(u, h, true)), J = us.filter(u => canAttack(u, h, delib)), F = S.combatAt(h, 1 - V.me); if (!J.length || !F.length) return null;
  const e = estimate(J, h, delib), k = blur(1, F[0], det(h)); return { r: e.a / (e.d * k), delib, n: J.length };
}
export const around = h => nbs(h).flatMap(j => S.combatAt(j, V.me));
/** 选中部队周围的目标：h → {sel 选中部队的胜算, all 周围全部部队的胜算} */
export function targets() {
  if (V.odds) return V.odds; const o = V.odds = new Map(), us = selUnits().filter(u => u.t !== 'hq'); if (V.busy || V.mode !== 'move' || !us.length || G.over || G.side !== V.me) return o;
  for (const u of us) for (const h of nbs(u.h)) if (!o.has(h) && S.combatAt(h, 1 - V.me).length) o.set(h, { sel: odds(us, h), all: odds(around(h), h) }); return o;
}
/** 全线战机：每个接敌的敌方格，周围还能进攻的部队合力的胜算 */
export function chances() {
  const o = new Map(); if (G.over || G.side !== V.me) return o; const seen = new Set();
  for (const u of S.divs(V.me)) for (const h of nbs(u.h)) { if (seen.has(h)) continue; seen.add(h); if (S.combatAt(h, 1 - V.me).length && S.active(h)) { const r = odds(around(h), h); if (r) o.set(h, r.r); } } return o;
}
/** 我方防线各格的险情：h → 敌我战力比，按侦察到的敌情推算 */
export const risks = () => V.risk ||= G.over ? new Map() : dangers(V.me, h => det(h), blur);
/** 分档经电脑对局核对：下周被攻破的大约各占 2%、18%、42%、68% */
export const peril = r => r < 1.5 ? 0 : r < 2.6 ? 1 : r < 5 ? 2 : 3;
export const PNAME = ['稳固', '需留意', '危险', '很危险'];
/** 与进攻窗口的文字分档一致 */
export const grade = r => r < 1.9 ? 0 : r < 2.6 ? 1 : r < 4 ? 2 : 3;
export const GCOL = ['#ff8a6b', '#ffd05e', '#b6e07c', '#7fe39a'];
export const rt = r => r >= 10 ? '10+' : r >= .95 ? r.toFixed(1) : '<1';
export const ratio = r => r >= 1 ? `${Math.min(99, r).toFixed(1)} : 1` : `1 : ${Math.min(99, 1 / Math.max(.01, r)).toFixed(1)}`;
