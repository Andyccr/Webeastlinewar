// 空降：从后方机场城市把空降兵投到敌后。散布大、损失高，要靠地面部队赶来会合
import { M, TER, nbs, dist, within, placeName } from './geo.js';
import { TOE } from '../data/toe.js';
import { AIR } from '../data/equip.js';
import * as S from './state.js';
import { G, X, log, place, rng } from './state.js';
import { canStack, capture } from './move.js';
import { attrit } from './combat.js';
import { tookCity } from './deeds.js';

/** 每次行政点、航程（格）、两次之间的周数、空投补给能维持的周数、散布到邻格的机会 */
export const DAP = 15, DR = 10, DCD = 3, DSUP = 3, DRIFT = .4;
export const isPara = u => TOE[u.t]?.sym === 'abn';
/** 还要几周运输机才能再次出动 */
export const dropWait = s => Math.max(0, (G.dp?.[s] || 0) - G.turn);
/** 不能出动的原因，可以时返回 null */
export function dropWhy(us) {
  const u = us[0]; if (us.length !== 1 || !isPara(u)) return '一次只能投送一个空降兵单位'; const s = u.s;
  if (u.st >= 2) return '这支部队现在不能出动'; if (!M.cityAt.has(u.h) || G.own[u.h] !== s) return '要从己方城市的机场起飞'; if (X.zoc[1 - s][u.h] || u.iso) return '机场受到敌军威胁，运输机无法集结';
  if (u.mp < u.mpm * .9) return '本周已经行动过，下周才能登机'; if (u.sup < 50) return '部队补给不足五成'; if (S.pct(u) < .35) return '部队满员不到三成五'; if (dropWait(s)) return `运输机正在整修，${dropWait(s)} 周后才能再次出动`; if (G.pool[s].ap < DAP) return `行政点不足，需要 ${DAP} 点`; if (G.wx[M.zone[u.h]] === 2) return '机场泥泞，运输机无法起飞'; return null;
}
const ok = (s, h) => S.passable(h) && G.own[h] !== s && !((M.cityAt.get(h)?.pop || 0) >= 2) && !(M.cty[h] === 'F' && s === 1);
/** 能投到的格子。人口两级以上的城市有高射炮和守备队，不能直接投 */
export function dropReach(us) { const o = new Set(); if (dropWhy(us)) return o; for (const h of within(us[0].h, DR)) if (ok(us[0].s, h)) o.add(h); return o; }
/** 预计损失比例：着陆、天气、地形、旁边的敌军和敌方战斗机 */
export function dropLoss(s, h, sees = () => true) {
  let n = 0, f = 0; for (const j of within(h, 1)) if (sees(j)) n += S.combatAt(j, 1 - s).length; for (const a of G.air) if (a.s !== s) for (const w of a.w) if (AIR[w.m].role === 'f' && dist(a.h, h) <= AIR[w.m].rg) f += w.n - w.dam;
  return Math.min(.45, .08 + .035 * Math.min(6, n) + Math.min(.08, f / 4000) + [0, .01, .03, .02, .06][G.wx[M.zone[h]]] + (TER[M.ter[h]].def - 1) * .04);
}
/** 执行空降。返回 {err} 或 {k: 'drop', h 实际落点, off 是否偏离, men} */
export function drop(us, h) {
  const e = dropWhy(us); if (e) return { err: e }; const u = us[0], s = u.s, from = u.h; if (dist(from, h) > DR) return { err: `超出航程，最远 ${DR * 25} 公里` }; if (!ok(s, h)) return { err: '要投在敌占区，而且不能是有守备的大城市' };
  const P = G.pool[s]; P.ap -= DAP; (G.dp ||= [0, 0])[s] = G.turn + DCD; const pl = placeName(h), w = G.wx[M.zone[h]]; let at = h, hot = S.enemyAt(h, s);
  const N = nbs(h).filter(j => ok(s, j) && !S.enemyAt(j, s) && canStack(j, us)); if ((hot || rng.p(DRIFT + (w >= 2 ? .15 : 0))) && N.length) at = rng.pick(N); if (S.enemyAt(at, s)) at = -1;
  const lose = f => { const a = S.men(u); attrit(u, f, .3, 1.5); return a - S.men(u); };
  if (at < 0) { const m = lose(.35); u.mp = 0; u.moved = 1; u.mor = Math.max(15, u.mor - 8); log('event', s, `${u.n}在${pl}上空发现敌军密集，投送中止，损失 ${Math.round(m / 100) / 10} 千人`, h); return { k: 'fail', h: from, from, men: m }; }
  const m = lose(Math.min(.6, dropLoss(s, at) * rng.r(.7, 1.35) + (hot ? .12 : 0))); capture(at, s); tookCity(us, at); place(u, at); u.mp = Math.floor(u.mp * .3); u.moved = 1; u.fat = Math.min(100, u.fat + 20); u.sup = Math.min(u.sup, 85); u.ad = G.turn + DSUP;
  log('event', s, `${u.n}在${placeName(at)}空降${at !== h ? '，偏离了预定地点' : ''}，损失 ${Math.round(m / 100) / 10} 千人`, at); return { k: 'drop', h: at, off: at !== h, from, men: m };
}
/** 空投能送到的补给满足率：落地后头几周、被围时有效 */
export const airFed = u => u.ad >= G.turn ? .34 * [1, .95, .7, .85, .6][G.wx[M.zone[u.h]]] : 0;

// ---------- 电脑 ----------
/** 1941 年底以后，电脑把不在前线的空降兵留作统帅部预备队，等待空降 */
export const kept = u => isPara(u) && S.ym() >= '4112' && X.fdist?.[u.s]?.[u.h] >= 2;
/** 找一个敌后要点：切得断敌军退路或铁路，又有自己的主力能赶来会合 */
function target(s, from, { cut, own, foe, pts }) {
  const C = []; const D = new Map(), F = X.front[s]; for (const h of within(from, DR)) {
    if (!ok(s, h) || S.enemyAt(h, s) || G.wx[M.zone[h]] === 4) continue; let n = 0; for (const j of nbs(h)) n += S.combatAt(j, 1 - s).length; if (n > 1) continue;
    let fd = 99; for (const f of F) { fd = Math.min(fd, dist(f, h)); if (fd < 2) break; } if (fd < 2 || fd > 4 || foe[h] > 9) continue; D.set(h, fd);
    let a = 0; for (const j of within(h, 4)) a = Math.max(a, own[j]); if (a < 6) continue; const c = M.cityAt.get(h); C.push([(M.rail[h] ? 1.2 : 0) + (c ? 1 + Math.min(4, pts(c)) * .5 : 0) - foe[h] * .25 - fd * .3 + Math.min(2, a * .06) - (TER[M.ter[h]].def - 1), h]);
  }
  C.sort((a, b) => b[0] - a[0]); let b = null; const base = cut([]); for (const [v, h] of C.slice(0, 14)) { const t = v + Math.min(6, (cut([h]) - base) * .5); if (!b || t > b[0]) b = [t, h]; } return b;
}
/** 电脑每周考虑一次：有空降兵在机场就投，没有就先把部队运到机场 */
export function* aiDrop(s, o) {
  const U = S.divs(s).filter(u => isPara(u) && u.st < 2 && !u.iso); for (const u of U) if (u.dl && u.dl.t < G.turn - 1) delete u.dl; if (!U.length || G.turn < 2 || dropWait(s) || G.pool[s].ap < DAP + 15) return;
  for (const u of U) if (u.dl) { delete u.dl; if (dropWhy([u])) continue; const t = target(s, u.h, o); if (!t || t[0] < o.min - 1.5) continue; const f = u.h, r = drop([u], t[1]); if (r.k === 'drop') yield { k: 'drop', u, f, to: r.h }; return; }
  if (!rng.p(.5)) return; const L = U.filter(u => S.pct(u) > .55 && u.sup >= 60 && u.fat < 45 && (X.fdist[s][u.h] >= 2 || S.combatAt(u.h, s).length > 1)); if (!L.length) return;
  let b = null; for (const c of M.cities) { const d = X.fdist[s][c.h]; if (G.own[c.h] !== s || d < 2 || d > 6 || G.wx[M.zone[c.h]] === 2 || X.zoc[1 - s][c.h]) continue; const t = target(s, c.h, o); if (t && (!b || t[0] > b[0])) b = [t[0], c.h]; } if (!b || b[0] < o.min) return;
  for (const u of L.sort((x, y) => dist(x.h, b[1]) - dist(y.h, b[1]))) { const f = u.h; if (f !== b[1]) { if (!o.rail(u, b[1])) continue; yield { k: 'rail', u, f, to: b[1] }; } u.dl = { t: G.turn }; return; }
}
