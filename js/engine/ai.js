// 电脑指挥官：态势评估 -> 突破 -> 纵深穿插与合围 -> 布线防御/后撤 -> 司令部与行政
import { ready, resRange, helpCV } from './reserve.js';
import { DIG, dig, digWhy } from './works.js';
import { M, TER, nbs, dist, within, dirTo } from './geo.js';
import { aiTheater } from './theater.js';
import { TOE, BUILD } from '../data/toe.js';
import { SCEN } from '../data/scen.js';
import * as S from './state.js';
import { log, G, X, rng, ym, at, combatAt, stackPts, STACK, cv, passable, place } from './state.js';
import { reach, moveStack, canStack, railReach, railMove, railCost, rearHex, mob } from './move.js';
import { flow, sources } from './gap.js';
import { aiSea } from './sea.js';
import { aiDrop, kept } from './drop.js';
import { attack, atkCost, canAttack, estimate, riverMul, barCost } from './combat.js';
import { flush, buildCost, stocked, aiExpand, depots, field, network, supplyMap, isoCheck } from './supply.js';
import { autoAir, relocate } from './air.js';
import { conq, WILL } from './conquest.js';
import { stiff, rosters, order, prep, center, troops, strays, regroup, makeArmy } from './army.js';
import { route } from './march.js';
import { fdist, evacuate, buildUnit, mergeCorps, changeLeader, leaderCost } from './turn.js';

/** 姿态受年代限制；严峻难度下，苏军在 1941、1942 年也会穿插反击 */
/** 可调权重，由新旧版本自动对打筛选得出：[轴心, 苏联] */
const BASE = { att: 1, ex: 1.4, wd: 1, pull: 6, risk: 1, cut: .9, dep: 1, en: .1, zone: .9, off: 1.1, zs: 3, share: 1, rv: .5, rel: 1, lim: 1, mop: .9, trap: .6, hunt: 0, hm: 1, rsv: 0, bo: 0, pc: .35, pm: .6, rq: .1, rh: 1, end: 1, sea: 4, evac: 1.3, para: 3, hf: .5, plug: 30, pmp: 38, gz: 3, sm: 1, back: 3, deep: .8 };
// 苏军不计工事（hf 0）：计入后 1941、1942 年守得过稳，征服长局平均提早三十周结束
export const W = [{ ...BASE, ex: 1, wd: .75, lim: .85, risk: 1.6, cut: 1.2, hunt: 15, dig: 4, hm: .9, rsv: 1, bo: 2 }, { ...BASE, hf: 0, ex: 2, att: .9, wd: 1.5, cut: 1.2, risk: .6, lim: .85, pull: 10, dig: 4 }];
let ONLY = null, FORCE = null, GOAL = -1, ZN = null; // 参谋代行：只动用这些部队、强制姿态、指定目标；ZN 为主攻地段
/** 城市在本剧本里值多少胜利点 */
const pts = c => { const g = SCEN[G.sid].goal; return g ? g[c.id] || 0 : c.vp; };
/** 剧本终局意识：最后四周逐步加重眼前的城市，剧本外为 0 */
const LAST = [1, .8, .5, .25];
export const endgame = s => conq() || G.full || !W[s].end ? 0 : (LAST[G.T - G.turn] || 0) * W[s].end;
const prize = (h, s, E) => { if (!E) return 0; const c = M.cityAt.get(h); return c && G.own[h] !== s && S.active(h) ? E * Math.min(25, pts(c)) : 0; };
const mine = s => { const L = S.divs(s); return ONLY ? L.filter(u => ONLY.has(u.id)) : L; };
export function posture(s) { if (FORCE) return FORCE; const p = posture0(s), w = W[s]; const early = p.ex < .2 && (G.diff !== 2 || G.human[s]); return { att: p.att * w.att, ex: early ? p.ex : p.ex * (p.ex < .2 ? Math.min(w.ex, 1.3) : w.ex), wd: p.wd * w.wd }; }
function posture0(s) {
  const y = ym(), w = G.wx[2]; let p;
  if (s === 0) p = y <= '4111' ? { att: 1.8, ex: 1.4, wd: 9 } : y <= '4203' ? { att: 2.6, ex: .15, wd: 3 } : y <= '4204' ? { att: 2.4, ex: .3, wd: 4 } : y <= '4210' ? { att: 1.85, ex: 1, wd: 6 } : y <= '4306' ? { att: 2.2, ex: .3, wd: 3 } : y <= '4308' ? { att: 2, ex: .3, wd: 2.6 } : { att: 2.3, ex: .15, wd: 2.2 };
  else p = y <= '4109' ? { att: 3.4, ex: .15, wd: 7 } : y <= '4111' ? { att: 3.2, ex: .15, wd: 3 } : y >= '4112' && y <= '4202' ? { att: 2.3, ex: y < '4201' ? .22 : .18, wd: 6 } : y <= '4203' ? { att: 2.7, ex: .15, wd: 5 } : y <= '4205' ? { att: 2.9, ex: .15, wd: 2.6 } : y <= '4210' ? { att: 2.9, ex: .15, wd: 2.2 } : y <= '4212' ? { att: 2.4, ex: .24, wd: 4 } : y <= '4308' ? { att: 2.9, ex: .2, wd: 5 } : y <= '4405' ? { att: 2.7, ex: .22, wd: 5 } : y <= '4412' ? { att: 2.5, ex: .5, wd: 5 } : { att: 2.2, ex: .6, wd: 5 };
  // 兵力对比明显不利时转入弹性防御，占优时更积极
  const q = balance(s); if (s === 0 && y > '4111') { if (q < .5) p = { ...p, att: 3, ex: .15, wd: 1.6 }; else if (q < .75) p = { ...p, att: Math.max(p.att, 2.8), ex: Math.min(p.ex, .19), wd: Math.min(p.wd, 1.9) }; else if (q < 1) p = { ...p, att: Math.max(p.att, 2.4), ex: Math.min(p.ex, .6), wd: Math.min(p.wd, 3.5) }; else if (q > 1.35 && y > '4210') p = { ...p, att: Math.min(p.att, 2), ex: Math.max(p.ex, .8), wd: 5 }; }
  if (s === 1 && y > '4405' && q > 2.4) p = { ...p, att: Math.min(p.att, 2.4), ex: Math.max(p.ex, .5) };
  if (w === 2) { p = { ...p, att: p.att + .7, ex: p.ex * .4 }; }
  return p;
}
/** 双方野战部队战斗值之比 */
export function balance(s) { const k = G.turn * 2 + G.side; if (rb.k !== k || rb.g !== G) { const f = z => S.divs(z).reduce((a, u) => a + cv(u, 'd'), 0) * S.coord(z); rb.k = k; rb.g = G; rb.r = f(0) / Math.max(1, f(1)); } return s ? 1 / rb.r : rb.r; }
const rb = { k: -1, g: null, r: 1 };
function influence(s, k, r) { const a = new Float32Array(M.N); for (const u of S.divs(s)) { const v = cv(u, k), m = TOE[u.t].mob === 'mot' ? r + 1 : r; for (const h of within(u.h, m)) a[h] += v * (1 - dist(h, u.h) / (m + 1.5)); } return a; }
const influence1 = s => { const a = new Float32Array(M.N); for (const u of S.divs(s)) if (isM(u) && u.mp > 14 && u.fuel > 25) for (const h of within(u.h, 4)) a[h] += .5; return a; };
function objectives(s) {
  if (GOAL >= 0) return [{ h: GOAL, v: 26, c: M.cityAt.get(GOAL) || { id: '' } }];
  const g = SCEN[G.sid].goal, y = ym(), o = [], KW = conq() && !G.box ? WILL[1 - s] : null;
  for (const c of M.cities) { if (!S.active(c.h) || G.own[c.h] === s) continue; let v = (g ? (g[c.id] || 0) * 1.1 : c.vp) + c.pop * .15; if (KW) v = v * .6 + (KW[c.id] || 0) * 1.3; if (v < 2) continue; if (s === 0 && !g) { if (y >= '4205' && y <= '4212') v *= ['grozny', 'maikop', 'stalingrad', 'rostov', 'voronezh', 'krasnodar', 'astrakhan'].includes(c.id) ? 2.2 : .55; } if (M.cty[c.h] === 'F') v *= .2; o.push({ h: c.h, v, c }); }
  return o;
}
/** 目标引力场：越大越值得占 */
function pull(s) {
  const F = new Float32Array(M.N), O = objectives(s); for (let i = 0; i < M.N; i++) { if (!M.land[i]) continue; let b = 0; for (const o of O) { const d = dist(i, o.h); const v = o.v / (3 + d); b = Math.max(b, v) ; } F[i] = b; } return F;
}
/** 若 s 占据 extra 中的格，敌方有多少战斗值被切断 */
let ck = null, z2 = null, qu = null; // 一个电脑回合要算上百次，缓冲区反复使用
function cutValue(s, extra, dp) {
  const es = 1 - s, N = M.N, nb = M.nb, Z = X.zoc[s], Ze = X.zoc[es]; if (!ck || ck.length !== N) { ck = new Uint8Array(N); z2 = new Uint8Array(N); qu = new Int32Array(N); } else { ck.fill(0); z2.fill(0); }
  // ck：1 连通，2 被 extra 挡住；z2：1 受 extra 控制，2 补给站
  for (const h of extra) { ck[h] = 2; for (let d = 0; d < 6; d++) { const j = nb[h * 6 + d]; if (j >= 0) z2[j] = 1; } }
  let n = 0; for (const h of dp) { z2[h] |= 2; if (ck[h] !== 2) { if (!ck[h]) qu[n++] = h; ck[h] = 1; } }
  for (let i = 0; i < n; i++) { const x = qu[i]; if ((Z[x] || z2[x] & 1) && !Ze[x] && !(z2[x] & 2)) continue; for (let d = 0; d < 6; d++) { const j = nb[x * 6 + d]; if (j < 0 || ck[j] || !M.land[j] || G.own[j] !== es) continue; const A = X.at.get(j); let own = false; if (A) for (let k = 0; k < A.length; k++) if (A[k].s === s) { own = true; break; } if (!own) { ck[j] = 1; qu[n++] = j; } } }
  let v = 0; for (const u of S.divs(es)) if (ck[u.h] !== 1 && !u.iso) v += 1 + cv(u, 'd'); return v;
}
const good = u => u.t !== 'hq' && u.st < 2 && u.mp > 2 && !u.sl && !u.dl && (ONLY || !kept(u)) && !TOE[u.t].stat;
/** 军备富余，舍得加强炮火准备 */
const rich = us => { const P = G.pool[us[0].s]; return P.arm - barCost(us) > Math.max(100000, 12 * (P.armW || 0)); };
const isM = u => TOE[u.t].mob === 'mot';

export function* aiTurn(s, opt = {}) {
  rc.v = -1; rc.m.clear();
  const P = posture(s), es = 1 - s; const D0 = fdist(s); fdist(es);
  if (opt.air !== false) { for (const a of G.air) if (a.s === s) a.auto = 1; const r = autoAir(s); if (r.length) yield { k: 'air', r }; }
  for (const u of mine(s)) { const p = S.pct(u); if (u.st === 0 && (p < .42 || (s === 0 && p < .5 && D0[u.h] > 2))) u.st = 1; else if (u.st === 1 && p > .72) u.st = 0; if (u.mp <= 0 && u.st !== 2) continue; }
  const E = endgame(s), pf = pull(s); ZN = plan(s, P, pf); const enD = influence(es, 'a', 3); let n = 0;
  // ---- 1. 突破 ----
  const assault = function* (from, to, minR) { for (let pass = from; pass < to; pass++) {
    const T = targets(s, pf); let any = 0;
    for (const t of T) {
      const pl = planAttack(s, t.h, t.deep > 0 ? minR * W[s].hm : minR, pass, null, prize(t.h, s, E)); if (!pl) continue;
      for (const [u, h, R] of pl.moves) if (u.h !== h) { const R2 = reachA(u); if (R2.has(h) && canStack(h, [u])) { const f = u.h; const mv = moveStack([u], h, R2); if (mv) yield { k: 'move', u, f, path: mv.path }; } }
      const us = pl.moves.map(m => m[0]).filter(u => dirTo(u.h, t.h) >= 0 && canAttack(u, t.h, pl.delib)); if (!us.length || !combatAt(t.h, es).length) continue;
      const e = estimate(us, t.h, pl.delib); if (e.r < (W[s].pc ? needR(s, t.h, e.d, dare(W[s].pc, prize(t.h, s, E)), pl.delib) * .93 * (W[s].rh ? 1 + helpCV(t.h, es) / e.d : 1) : minR * .85)) continue;
      const rep = attack(us, t.h, { delib: pl.delib, bar: pl.delib && e.r < 6 && rich(us) }); any++; n++; if (rep) yield { k: 'battle', rep };
      if (rep?.win && !combatAt(t.h, es).length) { // 前出占领
        const mv = us.filter(u => u.mp > 3 && !u.dead).sort((a, b) => b.mp - a.mp || cv(b, 'd') - cv(a, 'd')).slice(0, 2); for (const u of mv) { const R2 = reachA(u); if (R2.has(t.h) && canStack(t.h, [u]) && (isM(u) || enD[t.h] < 8 * cv(u, 'd') + 6)) { const f = u.h, r = moveStack([u], t.h, R2); if (r) yield { k: 'move', u, f, path: r.path }; if (!isM(u)) break; } }
      }
    }
    if (!any) break;
  } };
  if (!ONLY && W[s].sea) yield* aiSea(s, { good, pts, foeA: enD, W: W[s], rail: (u, h) => u.mp >= u.mpm * .5 && railReach(u.h, s).has(h) && canStack(h, [u]) && !!railMove([u], h).ok });
  if (!ONLY && W[s].para) { const dp = new Set(depots(es).keys()); yield* aiDrop(s, { min: W[s].para, pts, own: influence(s, 'a', 3), foe: enD, cut: L => cutValue(s, L, dp), rail: (u, h) => u.mp >= u.mpm * .5 && railReach(u.h, s).has(h) && canStack(h, [u]) && !!railMove([u], h).ok }); }
  yield* assault(0, 4, P.att);
  // ---- 2. 装甲穿插 ----
  if (E >= .8) yield* grab(s, E);
  if (P.ex >= .2) yield* exploit(s, P, pf, D0);
  yield* breakout(s);
  if (P.ex >= .2) yield* advance(s, P, pf);
  // 穿插之后再打一轮：追击已被切断或侧翼暴露的守军
  if (W[s].mop) yield* assault(2, 5, P.att * W[s].mop);
  if (E >= .8) yield* grab(s, E);
  // ---- 3. 布线 ----
  yield* line(s, P, pf); if (W[s].plug) yield* plug(s); if (W[s].rq) yield* stage(s);
  // ---- 4. 后勤行政 ----
  if (!ONLY) { hqMoves(s); admin(s); }
  return n;
}
/** 参谋部执行集团军任务。qs 为集团军列表；rest 时顺带安排没有固定任务的部队 */
/** 参谋部的进攻风格：谨慎、标准、大胆。pc 为至少要有的攻克把握 */
export const STYLE = [{ pc: .7, pm: .8 }, null, { pc: .15, pm: .5 }];
export function* runArmies(s, qs, { rest = false, ok = () => true, style = 1 } = {}) {
  const P0 = posture0(s), done = new Set(), w0 = { pc: W[s].pc, pm: W[s].pm }; Object.assign(W[s], STYLE[style] || {});
  try {
    for (const q of qs) {
      const o = order(q), L = troops(q).filter(ok); if (o === 'free' || !L.length) continue; for (const u of L) done.add(u.id); ONLY = new Set(L.map(u => u.id)); GOAL = -1;
      if (o === 'ret' && !pressed(s, q.ao.L)) { yield* retire(s, L, q.ao.L); continue; }
      if (o === 'mov') { yield* march(s, L, q.ao.h); continue; } if (o === 'res') { yield* rest2(s, L); continue; }
      if (o === 'att') { GOAL = q.ao.h; FORCE = { att: Math.min(2.1, P0.att), ex: stiff(s) ? P0.ex : Math.max(.6, P0.ex), wd: 5 }; if (G.wx[2] === 2) FORCE.att += .5; } else FORCE = { att: 99, ex: 0, wd: o === 'hold' ? 99 : P0.wd };
      yield* aiTurn(s, { air: false });
    }
    FORCE = null; GOAL = -1; if (rest) { const L = S.divs(s).filter(u => !done.has(u.id) && ok(u)); if (L.length) { ONLY = new Set(L.map(u => u.id)); ONLY.rest = 1; yield* aiTurn(s, { air: false }); } }
  } finally { ONLY = FORCE = null; GOAL = -1; Object.assign(W[s], w0); }
  hqMoves(s, false); isoCheck(1 - s); isoCheck(s); // 让结果窗口和地图马上反映包围情况
}
/** 机动：先上铁路，其余行军，避开敌军控制区 */
function* march(s, L, to) {
  const es = 1 - s; fdist(s); const spots = within(to, 3).filter(h => passable(h) && G.own[h] === s); if (!spots.length) return; const D = X.fdist[s];
  for (const u of L.slice().sort((a, b) => dist(a.h, to) - dist(b.h, to))) {
    if (!good(u) || dist(u.h, to) <= 2) continue; const f = u.h, d = dist(f, to);
    if (d > 6 && u.mp >= u.mpm * .5 && G.pool[s].railcap >= railCost(u)) { let b = -1, bd = d - 3; for (const h of railReach(f, s).keys()) { const q = dist(h, to); if (q < bd && D[h] >= 1 && canStack(h, [u])) { bd = q; b = h; } } if (b >= 0 && railMove([u], b).ok) { yield { k: 'rail', u, f, to: b }; continue; } }
    const R = reachA(u), net = network(s); let b = -1, bs = d; for (const [h, r] of R) { if (!canStack(h, [u]) || G.own[h] !== s) continue; const q = dist(h, to) + (X.zoc[es][h] ? 2 : 0) + r.c * .01 - (d > 12 && net.has(h) ? 3 : 0); if (q < bs) { bs = q; b = h; } }
    if (b >= 0 && b !== f) { const r = moveStack([u], b, R); if (r) yield { k: 'move', u, f, path: r.path }; }
  }
}
/** 敌军已经压到防线上或突破了一部分，改按防御处理：补缺口、压力过大时继续后撤 */
const pressed = (s, L) => L.filter(h => G.own[h] !== s || X.zoc[1 - s][h]).length >= L.length * .3;
/** 退守：全军撤到划定的防线，按长度和敌情分配，富余的机动部队留在线后作预备队 */
function* retire(s, L, line) {
  const es = 1 - s, D = fdist(s), P = line.filter(h => passable(h) && G.own[h] === s); if (!P.length) return; fdist(es); rc.v = -1; rc.m.clear();
  const eA = influence(es, 'a', 3), ids = new Set(L.map(u => u.id)), have = new Map(), put = (h, v) => have.set(h, (have.get(h) || 0) + v), val = u => Math.max(.7, Math.min(4.5, cv(u, 'd') * (s ? .75 : .42)));
  for (const u of S.divs(s)) if (!ids.has(u.id) || !good(u)) put(u.h, val(u)); const cover = h => { let v = have.get(h) || 0; for (const j of nbs(h)) v += (have.get(j) || 0) * .4; return v; };
  const w = new Map(P.map(h => [h, 1 + Math.min(3, eA[h] * .1) + (M.cityAt.has(h) ? .5 : 0)])), far = u => { let d = 1e9; for (const h of P) d = Math.min(d, dist(h, u.h)); return d; };
  // 步兵先占位置，机动部队走得快，补在后面
  for (const u of L.filter(good).sort((a, b) => isM(a) - isM(b) || far(a) - far(b))) {
    const k = isM(u) ? .05 : .11, v = val(u); let t = -1, ts = -1e9; for (const h of P) { if (h !== u.h && !canStack(h, [u])) continue; const c = (w.get(h) - cover(h)) * 2.2 - dist(h, u.h) * k + (h === u.h ? .7 : 0); if (c > ts) { ts = c; t = h; } } if (t < 0) continue;
    if (isM(u) && w.get(t) - cover(t) < -.2) { let b = -1, bs = -1e9; for (const h of within(t, 2)) if (G.own[h] === s && D[h] > D[t] && !X.zoc[es][h] && canStack(h, [u]) && !w.has(h)) { const c = -(have.get(h) || 0) - dist(h, u.h) * .05 + (M.rail[h] ? .1 : 0); if (c > bs) { bs = c; b = h; } } if (b >= 0) t = b; }
    put(t, v); if (t === u.h) continue; const f = u.h, d = dist(f, t);
    if (d > 8 && u.mp >= u.mpm * .5 && !X.zoc[es][f] && G.pool[s].railcap >= railCost(u)) { let b = -1, bd = d - 6; for (const h of railReach(f, s).keys()) { const q = dist(h, t); if (q < bd && D[h] >= 2 && canStack(h, [u])) { bd = q; b = h; } } if (b >= 0 && railMove([u], b).ok) { yield { k: 'rail', u, f, to: b }; continue; } }
    const R = reachA(u); let b = -1; if (R.has(t)) b = t; else { const r = route([u], t); if (r) for (let i = r.path.length - 1; i > 0 && b < 0; i--) if (R.has(r.path[i]) && canStack(r.path[i], [u])) b = r.path[i]; }
    if (b < 0) { let bs = d + (X.zoc[es][f] ? 2 : 0); for (const [h, r] of R) if (G.own[h] === s && canStack(h, [u])) { const q = dist(h, t) + (X.zoc[es][h] ? 2 : 0) + r.c * .01; if (q < bs) { bs = q; b = h; } } }
    if (b >= 0 && b !== f) { const r = moveStack([u], b, R); if (r) yield { k: 'move', u, f, path: r.path }; }
  }
}
/** 休整：离开前线并转入整补；身后无人接防的部队原地坚守 */
function* rest2(s, L) {
  const D = fdist(s), ids = new Set(L.map(u => u.id));
  for (const u of L) {
    if (!good(u)) continue; if (D[u.h] >= 4) { S.setSt(u, 1); continue; } if (X.zoc[1 - s][u.h] && !combatAt(u.h, s).some(v => !ids.has(v.id)) && !nbs(u.h).some(j => combatAt(j, s).some(v => !ids.has(v.id)))) continue;
    const f = u.h, R = reachA(u); let b = -1, bs = D[f]; for (const [h, r] of R) if (G.own[h] === s && canStack(h, [u]) && !X.zoc[1 - s][h]) { const q = Math.min(6, D[h]) - r.c * .01 + (M.rail[h] ? .3 : 0); if (q > bs) { bs = q; b = h; } } S.setSt(u, 1); if (b >= 0) { const r = moveStack([u], b, R); if (r) yield { k: 'move', u, f, path: r.path }; }
  }
}
/** 战役计划：挑选主攻集团军，其余转入防御积累准备。返回主攻地段图 */
function plan(s, P, pf, ok) {
  const Z = new Uint8Array(M.N); if (ONLY) return Z; const es = 1 - s, R = rosters(s), O = objectives(s), D = X.fdist[s], human = G.human[s] && !ok, L = [], used = new Map();
  for (const [id, U] of R) {
    const q = S.U(id); if (q.h < 0 || ok && !ok(q)) continue; const c = center(U), was = order(q) === 'att'; if (human) { if (was) mark(Z, U, q.ao.h); continue; }
    const fr = U.filter(u => D[u.h] <= 3).length, fill = U.reduce((a, u) => a + S.pct(u), 0) / U.length; if (!fr || U.length < 2) { q.ao = { o: fill < .6 ? 'res' : 'def' }; continue; }
    let own = 0, en = 0; for (const u of U) own += cv(u, 'a'); for (const h of within(c, 5)) for (const e of combatAt(h, es)) en += cv(e, 'd') * S.terMul(h);
    let t = -1, tv = 0; for (const o of O) { const v = 3 * o.v / (4 + dist(c, o.h)) ** 1.5 / (1 + .5 * (used.get(o.h) || 0)); if (v > tv) { tv = v; t = o.h; } } used.set(t, (used.get(t) || 0) + 1); if (t < 0) { q.ao = { o: 'def' }; continue; }
    const mot = U.filter(isM).length / U.length, iso = U.filter(u => u.iso).length / U.length; L.push({ q, U, t, was, ok: iso < .4 && prep(q) >= (was ? 6 : 30), sc: Math.min(3, own / (en + 4)) * 1.6 + prep(q) / 35 + tv * 3 + mot * (P.ex > .5 ? 2.5 : .8) + (was ? .8 : 0) - iso * 4 + Math.min(1.5, U.length / 8) });
  }
  L.sort((a, b) => b.sc - a.sc); let k = Math.ceil(L.length * Math.min(1, (P.ex > 1 ? .75 : P.ex >= .4 ? .45 : .28) * W[s].share));
  for (const x of L) { if (k > 0 && x.ok) { k--; x.q.ao = { o: 'att', h: x.t }; mark(Z, x.U, x.t); } else x.q.ao = { o: 'def' }; } return Z;
}
/** 参谋部为玩家拟定各集团军任务，返回涉及的集团军数 */
export function suggest(s, ok) { fdist(s); fdist(1 - s); const L = [...rosters(s).keys()].map(S.U).filter(q => q.h >= 0 && order(q) !== 'ret' && ok(q)); plan(s, posture(s), pull(s), q => order(q) !== 'ret' && ok(q)); return L.length; }
/** 依托江河：面向敌占区的河边占比，大河加倍 */
function river(h, s) { let v = 0, n = 0; for (let d = 0; d < 6; d++) { const j = M.nb[h * 6 + d]; if (j < 0 || !M.land[j] || G.own[j] === s) continue; n++; v += M.riv[h * 6 + d]; } return n ? v / n : 0; }
/** 把部队当面、朝向目标的六角格标为主攻地段 */
function mark(Z, U, t) { for (const u of U) { const d = dist(u.h, t); for (const h of within(u.h, 3)) if (dist(h, t) <= d + 1) Z[h] = 1; } }
function targets(s, pf) {
  const E = endgame(s);
  const es = 1 - s, o = [], seen = new Set(), mo = influence1(s), rel = new Uint8Array(M.N); for (const u of S.divs(s)) if (u.iso) for (const h of within(u.h, 2)) rel[h] = Math.min(9, rel[h] + 2);
  for (const u of S.divs(es)) { if (seen.has(u.h) || !S.active(u.h)) continue; seen.add(u.h); let own = 0; for (const j of nbs(u.h)) if (passable(j) && (G.own[j] === s || at(j).some(v => v.s === s) || X.zoc[s][j])) own++; if (!own) continue; if (ONLY && !within(u.h, 2).some(j => combatAt(j, s).some(v => ONLY.has(v.id)))) continue; const d = S.defCV(u.h, es); const c = M.cityAt.get(u.h); const iso = combatAt(u.h, es).every(v => v.iso); const deep = Math.max(0, salient(u.h, es) - .6); o.push({ h: u.h, deep, sc: deep * W[s].hunt + pf[u.h] * W[s].pull + ZN[u.h] * W[s].zs + (c ? c.vp * .5 : 0) + (iso ? 3 : 0) + rel[u.h] * W[s].rel + own * W[s].trap + combatAt(u.h, es).length * .7 + Math.min(6, mo[u.h] * 1.6) - d * .12 + rng.f() + prize(u.h, s, E) }); }
  return o.sort((a, b) => b.sc - a.sc);
}
const rc = { v: -1, m: new Map() };
function reachC(u) { const k = u.id + '|' + u.h + '|' + Math.round(u.mp * 4); if (rc.v !== G.turn * 2 + G.side) { rc.v = G.turn * 2 + G.side; rc.m.clear(); } let r = rc.m.get(k); if (!r) { r = reachA(u); rc.m.set(k, r); } return r; }
/** 电脑指挥的芬兰军只在本土和边境两格以内活动：战线拉得太长，七个师守不住，会被一支绕到背后的苏军全部切断 */
let finZ = null; function nearFin(h) { if (!finZ) { finZ = new Uint8Array(M.N); for (let i = 0; i < M.N; i++) if (M.cty[i] === 'F') for (const j of within(i, 2)) finZ[j] = 1; } return finZ[h]; }
function reachA(u) { const r = reach([u]); if (u.c === 'F') for (const h of r.keys()) if (h !== u.h && !nearFin(h)) r.delete(h); return r; }
/** 要有 p 的把握攻克 h，战前战力比至少要多少（由攻克把握的统计模型反推，见 js/ui/odds.js） */
function needR(s, h, d, p, delib) { const y = ym(), late = Math.max(0, Math.min(1, ((y.slice(0, 2) - 41) * 12 + +y.slice(2) - 16) / 18)); return Math.exp((Math.log(p / (1 - p)) + 7.04 - .47 * Math.log(Math.max(.3, d * 2.5)) + (delib ? 1.25 : 0) - s * .28 - (combatAt(h, 1 - s).every(u => u.iso) ? 1.46 : 0) + .44 * (TER[M.ter[h]].def - 1) - .23 * G.fort[h] - late * (s ? .41 : -2.38)) / 6.88) * (s === 0 && G.turn === 1 && G.S1?.surprise ? .6 : 1); }
/** 终局争夺城市时，愿意接受更低的把握 */
const dare = (p, z) => z ? Math.max(.15, p * (1 - Math.min(.5, z / 16))) : p;
function planAttack(s, h, minR, pass, grp, z = 0) {
  const es = 1 - s, P0 = posture(s), N = nbs(h).filter(j => passable(j) && !S.enemyAt(j, s)); if (!N.length) return null;
  const w = G.wx[M.zone[h]]; const d = Math.max(.05, S.defCV(h, es)) * (combatAt(h, es).every(u => u.iso) ? .8 : 1); const wf = [1, .95, .72, .95, .85][w];
  minR *= (ZN[h] ? W[s].zone : P0.ex > 1 ? 1 : W[s].off) * (1 - Math.min(.4, z / 20));
  const free = new Map(N.map(j => [j, STACK - stackPts(j)])); const C = [];
  for (const u of mine(s)) {
    if (dist(u.h, h) > 9 || !good(u) || (grp ? !grp.has(u.id) || u.fat > 80 : u.fat > (s ? 42 : 58) + Math.min(20, z * 2) || u.sup < 25) || (isM(u) && u.fuel < 12) || (u.c === 'F' && M.lat[h] < 60.25) || (u.st === 1 && dist(u.h, h) > 1) || dist(u.h, h) * 2 > u.mp + 2) continue;
    const dl = u.mp >= atkCost(u, true); let best = -1, bc = 1e9;
    if (dirTo(u.h, h) >= 0 && u.mp >= atkCost(u, false)) { best = u.h; bc = 0; } else { if (!grp && X.zoc[es][u.h] && combatAt(u.h, s).length === 1 && !nbs(u.h).some(x => N.includes(x) && combatAt(x, s).length)) { let e = 0; for (const x of nbs(u.h)) e += S.combatAt(x, es).length; if (e > (P0.ex > 1 ? 2 : 0)) continue; } const R = reachC(u); for (const j of N) { const r = R.get(j); if (!r || free.get(j) < TOE[u.t].sz) continue; const rem = u.mp - r.c; if (rem < atkCost(u, false)) continue; const c = r.c + (riverPen(j, h) - 1) * -14; if (c < bc) { bc = c; best = j; } } }
    if (best < 0) continue; const rem = u.mp - (best === u.h ? 0 : reachC(u).get(best).c); C.push({ u, m: isM(u) ? 1 : 0, j: best, v: cv(u, 'a') * riverMul({ h: best }, h), del: rem >= atkCost(u, true), c: bc });
  }
  if (!C.length) return null; const pc = grp ? 0 : dare(W[s].pc, z), d1 = S.defCV(h, es), goal0 = d * minR / wf;
  for (const [delib, mg] of P0.ex > .7 ? [[false, 1.2], [true, 1], [false, 1]] : [[true, 1], [false, 1]]) {
    const goal = pc ? Math.max(goal0 * W[s].pm, (W[s].rh ? d1 + helpCV(h, es) : d1) * needR(s, h, d1, pc, delib) / wf / S.coord(s)) : goal0;
    const pr = c => c.v - c.c * .08 + (c.c ? 0 : 1.2) - (c.m && P0.ex > .5 && pass < 2 ? 7 : 0); const L = C.filter(c => !delib || c.del).sort((a, b) => pr(b) - pr(a)); let v = 0; const mv = [], fr = new Map(free); const k = delib ? 1 : .72;
    for (const c of L) { if (c.j !== c.u.h) { const z = TOE[c.u.t].sz; if (fr.get(c.j) < z) continue; fr.set(c.j, fr.get(c.j) - z); } mv.push([c.u, c.j]); v += c.v * k; if (v >= goal * 1.25 * W[s].lim * mg || mv.length >= 9) break; }
    if (v >= goal * mg) return { moves: mv, delib };
  }
  return null;
}
const riverPen = (j, h) => riverMul({ h: j }, h);

function* exploit(s, P, pf, D0) {
  const es = 1 - s, E = endgame(s), dp = new Set(depots(es).keys()); const Lm = mine(s).filter(u => isM(u) && good(u) && !u.iso && u.mp >= 7 && u.fuel > 18 && u.st === 0 && S.pct(u) > .3).sort((a, b) => b.mp - a.mp);
  const spear = []; const eA = influence(es, 'a', 2); let base = cutValue(s, [], dp); let budget = 170;
  const rounds = P.ex > .7 ? 3 : 1; for (let rd = 0; rd < rounds; rd++) for (const u of Lm) {
    if (u.dead || u.mp < 7 || (rd && !u.go)) continue; u.go = 0;
    if (combatAt(u.h, s).length === 1 && G.own[u.h] === s && X.zoc[es][u.h] && P.ex < .5) continue;
    const R = reachA(u); const C = []; const my = cv(u, 'd');
    for (const [h, r] of R) {
      if (!canStack(h, [u])) continue; const dep = depth(h, D0, s); if (dep > Math.min(P.ex > 1 ? 9 : 7, 1 + 11 * P.ex)) continue;
      let sc = pf[h] * 5 + dep * (P.ex > 1 ? 1.5 : .55 * P.ex); const c = M.cityAt.get(h); if (c && G.own[h] === es) sc += Math.min(8, c.vp) * .9 + 1; sc += prize(h, s, E); if (M.rail[h] && G.own[h] === es) sc += 1.2;
      sc -= Math.max(0, eA[h] - my * 1.6) * (P.ex > 1 ? .1 : .35) * W[s].risk; if (dep > 2) { let sup = 99; for (const x of spear) sup = Math.min(sup, dist(x, h)); sc -= Math.min(sup, dist(h, u.h)) > 4 ? 1.5 : 0; if (spear.some(x => dist(x, h) <= 3 && dist(x, h) >= 2)) sc += 1.4; }
      sc += (M.ter[h] === 7 ? .5 : 0) - (combatAt(h, s).length) * .9; C.push([sc, h]);
    }
    if (!C.length) continue; C.sort((a, b) => b[0] - a[0]);
    // 对前若干候选检验合围价值
    let best = C[0], bv = C[0][0]; const cand = C.slice(0, 5); for (let i = 0; i < 3 && C.length > 12; i++) cand.push(C[5 + rng.i(Math.min(60, C.length - 5))]);
    if (budget > 0) for (const c of cand) { budget--; const v = cutValue(s, [...spear, c[1]], dp) - base; const t = c[0] + Math.min(26, v * W[s].cut); if (t > bv) { bv = t; best = c; } }
    if (best[1] === u.h) { spear.push(u.h); if (rounds > 1) yield* jab(u, P, es, pf); continue; }
    const f = u.h; const lone = combatAt(f, s).length === 1; if (lone && P.ex < .9 && eA[f] > 4 && best[0] < 6) continue;
    const r = moveStack([u], best[1], R); if (r) { spear.push(u.h); base = cutValue(s, [], dp); yield { k: 'move', u, f, path: r.path }; }
    yield* jab(u, P, es, pf);
  }
}
/** 行进间攻击：打开缺口后下一轮继续前出 */
function* jab(u, P, es, pf) {
  if (u.mp < 7 || u.dead) return; let b = -1, bs = 0; for (const j of nbs(u.h)) if (combatAt(j, es).length) { const us = combatAt(u.h, u.s).filter(v => canAttack(v, j, false) && isM(v)); if (!us.length) continue; const e = estimate(us, j, false).r; if (e > P.att * 1.15) { const sc = pf[j] * 5 + Math.min(6, e) * .3 + 1; if (sc > bs) { bs = sc; b = j; } } }
  if (b < 0) return; const us = combatAt(u.h, u.s).filter(v => canAttack(v, b, false) && isM(v)); const rep = attack(us, b, { delib: false }); if (rep) { for (const v of us) v.go = rep.win ? 1 : 0; yield { k: 'battle', rep }; }
}
/** 玩家点名让一个包围圈里的部队突围 */
export function* breakoutBy(s, ids, ok = () => true) {
  ZN = new Float32Array(M.N); // 不带主攻方向；本页电脑还没行动过时它是空的
  fdist(s); fdist(1 - s); rc.v = -1; rc.m.clear(); (X.supd = X.supd || [null, null])[s] = supplyMap(s).D; // 读档后可能还没有算过补给
  try { ONLY = new Set(S.divs(s).filter(u => u.iso && ids.includes(u.id) && ok(u)).map(u => u.id)); if (ONLY.size) yield* breakout(s, 1); } finally { ONLY = null; }
  isoCheck(s); // 由执行方更新被围状态，联机时随差量发给队友
}
/** 被围部队向最近的有补给地带突围 */
function* breakout(s, ask = 0) {
  const es = 1 - s, sd = X.supd?.[s]; const L = mine(s).filter(u => u.iso && good(u)); if (!L.length || !sd) return;
  const T = new Float32Array(M.N).fill(1e9); const Q = field(s, new Map([...depots(s)].map(([h]) => [h, 0]))).D; let f = [], k = 0; for (let i = 0; i < M.N; i++) if (Q[i] < 60) { T[i] = 0; f.push(i); }
  while (f.length) { k++; const n = []; for (const x of f) for (let d = 0; d < 6; d++) { const j = M.nb[x * 6 + d]; if (j >= 0 && T[j] > 1e8 && passable(j)) { T[j] = k; n.push(j); } } f = n; }
  const bo = W[s].bo || (ask ? 2 : 0); if (bo) yield* punch(s, L, T, bo);
  const big = c => { const x = M.cityAt.get(c); return x && x.vp >= 8; };
  for (const u of L.sort((a, b) => T[a.h] - T[b.h])) {
    if (T[u.h] > (bo ? 60 : 12) || (!ask && big(u.h) && combatAt(u.h, s).length < 3)) continue;
    // 先打开缺口
    const tg = nbs(u.h).filter(j => combatAt(j, es).length && T[j] < T[u.h]); for (const j of tg) { const us = combatAt(u.h, s).filter(v => canAttack(v, j, false)); if (us.length && estimate(us, j, false).r > 1.7) { const rep = attack(us, j, { delib: false }); if (rep) yield { k: 'battle', rep }; break; } }
    if (u.dead || u.h < 0) continue; const R = reachA(u); let b = -1, bs = T[u.h]; for (const [h, r] of R) if (canStack(h, [u]) && T[h] + r.c * .01 < bs) { bs = T[h] + r.c * .01; b = h; } if (b >= 0 && b !== u.h) { const f0 = u.h, r = moveStack([u], b, R); if (r) yield { k: 'move', u, f: f0, path: r.path }; }
  }
}
/** 一个包围圈里的部队合力在离友军最近的方向上打开缺口 */
function* punch(s, L, T, bo) {
  const es = 1 - s, left = new Set(L);
  while (left.size) {
    const g = [left.values().next().value]; left.delete(g[0]); for (const a of g) for (const b of left) if (dist(a.h, b.h) <= 3) { left.delete(b); g.push(b); }
    const ids = new Set(g.map(u => u.id));
    for (let k = 0; k < 5; k++) {
      const c = new Set(); for (const u of g) if (!u.dead && u.h >= 0) for (const j of nbs(u.h)) if (combatAt(j, es).length && T[j] <= T[u.h]) c.add(j);
      let hit = 0; for (const h of [...c].map(h => [T[h] * 1.5 + S.defCV(h, es) * .15, h]).sort((a, b) => a[0] - b[0]).slice(0, 8).map(x => x[1])) {
        const pl = planAttack(s, h, bo, 9, ids); if (!pl) continue;
        for (const [u, j] of pl.moves) if (u.h !== j) { const R = reachA(u); if (R.has(j) && canStack(j, [u])) { const f = u.h, r = moveStack([u], j, R); if (r) yield { k: 'move', u, f, path: r.path }; } }
        const us = pl.moves.map(m => m[0]).filter(u => dirTo(u.h, h) >= 0 && canAttack(u, h, pl.delib)); if (!us.length || !combatAt(h, es).length || estimate(us, h, pl.delib).r < bo * .85) continue;
        const rep = attack(us, h, { delib: pl.delib, bar: pl.delib && rich(us) }); if (!rep) continue; hit = 1; yield { k: 'battle', rep };
        if (rep.win && !combatAt(h, es).length) for (const u of us.filter(u => !u.dead && u.mp > 2).sort((a, b) => b.mp - a.mp).slice(0, 2)) { const R = reachA(u); if (R.has(h) && canStack(h, [u])) { const f = u.h, r = moveStack([u], h, R); if (r) yield { k: 'move', u, f, path: r.path }; } }
        break;
      }
      if (!hit) break;
    }
  }
}
/** 最后两周：能走到的无人把守的敌方城市，派人占下，分数高的先占 */
function* grab(s, E) {
  const L = M.cities.filter(c => prize(c.h, s, E) && !combatAt(c.h, 1 - s).length).sort((a, b) => pts(b) - pts(a)), eA = influence(1 - s, 'a', 2);
  for (const c of L) {
    let b = null, bs = -1e9; for (const u of mine(s)) { if (u.t === 'hq' || TOE[u.t].stat || u.mp <= 0 || dist(u.h, c.h) * 1.5 > u.mp + 2) continue; const own = M.cityAt.get(u.h); if (own && pts(own) >= pts(c) && combatAt(u.h, s).length === 1 && eA[u.h] > 1) continue; const r = reachC(u).get(c.h); if (!r || !canStack(c.h, [u])) continue; const sc = Math.min(8, cv(u, 'd')) - r.c * .1 - (combatAt(u.h, s).length === 1 && X.zoc[1 - s][u.h] ? 3 : 0); if (sc > bs) { bs = sc; b = u; } }
    if (!b) continue; const f = b.h, R = reach([b]); if (!R.has(c.h)) continue; const r = moveStack([b], c.h, R); if (r) yield { k: 'move', u: b, f, path: r.path };
  }
}

/** 步兵跟进：填占敌方撤空的地带，保持正面连贯 */
function* advance(s, P, pf) {
  const es = 1 - s, eA = influence(es, 'a', 2); let D = fdist(s);
  const E = endgame(s), L = mine(s).filter(u => good(u) && !u.iso && u.mp >= 3 && u.st === 0 && D[u.h] <= 4 && u.sup > 20).sort((a, b) => D[a.h] - D[b.h] || b.mp - a.mp);
  const occ = influence(s, 'd', 1), cap = isM; let n = 0;
  for (const u of L) {
    const R = reachA(u); const v = cv(u, 'd'); let b = -1, bs = cap(u) ? 2.5 : 1.2; const mx = cap(u) ? 7 : 5;
    for (const [h, r] of R) {
      if (G.own[h] === s && D[h] === 0 && h === u.h) continue; if (G.own[h] === s || !canStack(h, [u])) continue;
      const dep = depth(h, D, s); if (dep > mx * (.4 + .6 * P.ex)) continue; let on = 0, fr = 0; for (const j of nbs(h)) { if (G.own[j] === s) on++; if (combatAt(j, s).length) fr++; }
      const c = M.cityAt.get(h); const sc = pf[h] * 4 + dep * .75 * W[s].dep + on * .25 + fr * .5 + (c ? Math.min(6, c.vp) * .7 : 0) + prize(h, s, E) + (M.rail[h] ? .4 : 0) - Math.max(0, eA[h] - v * 2 - occ[h] * .7) * .4 - occ[h] * .12 - r.c * .03;
      if (sc > bs) { bs = sc; b = h; }
    }
    if (b < 0) continue; const f = u.h; if (combatAt(f, s).length === 1 && X.zoc[es][f] && eA[f] > 6 * v) continue;
    const r = moveStack([u], b, R); if (r) { for (const h of within(b, 1)) occ[h] += v * (1 - dist(h, b) / 2.5); if (++n % 12 === 0) D = fdist(s); yield { k: 'move', u, f, path: r.path }; }
  }
}
const depth = (h, D0, s) => { if (D0[h] < 900) return 0; let k = 1, f = [h]; const seen = new Set(f); while (k < 16) { const n = []; for (const x of f) for (let d = 0; d < 6; d++) { const j = M.nb[x * 6 + d]; if (j < 0 || seen.has(j)) continue; if (D0[j] < 900) return k; seen.add(j); n.push(j); } f = n; k++; } return k; };

/** 是否被捅穿：至少三格受威胁的前线离本土核心不到 30 格，而且比战线中位数 dm 近 14 格以上。只看相对距离会把靠近罗马尼亚的南翼误判成突破口 */
export const pierced = (d, dm) => d.filter(x => x < Math.min(30, dm - 14)).length >= 3;
function* line(s, P, pf) {
  const es = 1 - s, D = fdist(s), F = X.front[s]; if (!F.length) return; const eA = influence(es, 'a', 3), oD = influence(s, 'd', 2); const Y = ym();
  // 各地段后撤深度（工事越厚越守得住，hf 为每级工事的分量）
  const back = new Map(); const g = SCEN[G.sid].goal, E = endgame(s);
  for (const h of F) { const r = eA[h] / Math.max(.6, oD[h]) / (1 + G.fort[h] * W[s].hf); let k = 0, deep = false; if (r > P.wd && eA[h] > 6) k = r > P.wd * 2.2 ? 3 : 2; if (s === 0 && Y > '4306' && k) k++; if (P.ex < .7 && Y > '4111' && r > .9) { const sh = salient(h, s); if (sh > .68) { k = Math.max(k, r > 1.6 ? 4 : 3); deep = sh > .74 || r > 1.6; } else if (sh > .61 && r > 1.3) k = Math.max(k, 2); } const c = within(h, 2).map(j => M.cityAt.get(j)).find(c => c && G.own[c.h] === s && (g ? g[c.id] || 0 : c.vp) >= (E ? 3 : 8)); if (c && k && E >= .8) k = 0; else if (c && k && !deep) k = r > P.wd * 2.5 ? 1 : 0; if (s === 1 && Y === '4106' && k > 2) k = 2; back.set(h, k); }
  // 一翼被捅穿、敌军离柏林不到 750 公里，而主力还远在东面：离本土最远的一半战线全线收缩
  if (W[s].back && s === 0 && !G.box && (conq() || G.full) && Y > '4111') { const H = M.city.berlin.h, d = F.map(h => dist(h, H)).sort((a, b) => a - b), dm = d[d.length >> 1]; if (pierced(F.filter(h => eA[h] > 3).map(h => dist(h, H)), dm)) for (const h of F) if (dist(h, H) > dm - 4) back.set(h, Math.max(back.get(h), W[s].back)); }
  // 相邻地段的后撤深度每格最多差 1，防线才接得上
  if (W[s].sm) for (const h of F.slice().sort((a, b) => back.get(a) - back.get(b))) { const k = back.get(h); for (const j of within(h, 3)) if (back.get(j) > k + dist(h, j)) back.set(j, k + dist(h, j)); }
  // 每格对应最近前线格的后撤深度，得到目标防线
  const near = new Int32Array(M.N).fill(-1); { let f = F.slice(); for (const h of f) near[h] = h; while (f.length) { const n = []; for (const x of f) for (let d = 0; d < 6; d++) { const j = M.nb[x * 6 + d]; if (j >= 0 && near[j] < 0 && passable(j) && G.own[j] === s) { near[j] = near[x]; n.push(j); } } f = n; } }
  const need = new Map(); const obj = SCEN[G.sid].goal;
  for (let h = 0; h < M.N; h++) { if (near[h] < 0) continue; const k = back.get(near[h]); if (D[h] !== k) continue; const c = M.cityAt.get(h); let w = 1.0 + Math.min(5, eA[near[h]] * W[s].en) + ZN[near[h]] * .5 + (c ? Math.min(7, (obj ? obj[c.id] || 0 : c.vp) * .35) + E * Math.min(6, pts(c) * .5) : 0) + (S.terMul(h) - 1) * .8 + river(h, s) * W[s].rv + G.fort[h] * .35 + pf[near[h]] * (P.ex > .5 ? 1.5 : .4); if (M.cty[h] === 'F' && s === 1) w *= .5; let en = 0; for (const j of within(near[h], 4)) if (combatAt(j, es).length) { en = 1; break; } if (!en) w *= .3; need.set(h, w); }
  for (const c of M.cities) if (G.own[c.h] === s && S.active(c.h) && D[c.h] <= 3 && !need.has(c.h)) { const v = obj ? obj[c.id] || 0 : c.vp; if (v >= (E ? 3 : 6)) need.set(c.h, 1 + v * (.25 + E * .25)); }
  const have = new Map(); const cover = h => { let v = have.get(h) || 0; for (const j of nbs(h)) v += (have.get(j) || 0) * .22; return v; };
  const U = S.divs(s).filter(u => u.st !== 3); const fixed = U.filter(u => !good(u) || TOE[u.t].stat || (ONLY && !ONLY.has(u.id))); for (const u of fixed) have.set(u.h, (have.get(u.h) || 0) + Math.max(.6, cv(u, 'd') * .5));
  const val = u => Math.max(.7, Math.min(4.5, cv(u, 'd') * (s ? .75 : .42)));
  const reserve = (u) => isM(u) && (P.ex > .5 || W[s].rsv) && TOE[u.t].sym !== 'mot';
  const mv = U.filter(u => !fixed.includes(u)).sort((a, b) => (D[a.h] - D[b.h]) || (a.mp - b.mp)); const far = []; if (!ONLY || ONLY.rest) transfer(s, mv, need, eA, oD, D);
  for (const u of mv) {
    if (u.tr) { far.push(u); continue; }
    if (u.st === 1 && S.pct(u) < .5 && D[u.h] <= 3 && F.length < mv.length * 1.2) { const h = rearHex(u.h, s, 3, 7); const R = reachC(u); if (h >= 0 && R.has(h) && canStack(h, [u])) { const f = u.h; if (combatAt(f, s).length > 1 || eA[f] < 3) { const r = moveStack([u], h, reachA(u)); if (r) yield { k: 'move', u, f, path: r.path }; continue; } } }
    if (u.st === 1 && S.pct(u) < .5 && D[u.h] >= 3) continue;
    const R = reachA(u); let b = -1, bs = -1e9; const v = val(u), rs = reserve(u);
    for (const [h, r] of R) { const w = need.get(h); if (w == null || !canStack(h, [u])) continue; const c = cover(h); let sc = (w - c) * 2.2 - (have.get(h) || 0) * .5 + (c === 0 && w > .8 ? W[s].gz : 0) - r.c / Math.max(8, u.mpm) * .9 + (h === u.h ? .7 : 0) + (rs ? -1.2 : 0) - (X.zoc[es][h] ? .15 : 0); if (sc > bs) { bs = sc; b = h; } }
    if (b < 0) { far.push(u); continue; }
    if (!X.zoc[es][u.h] && D[u.h] >= 1 && have.get(b) > 0 && (need.get(b) - cover(b)) < -.3 && !rs) { far.push(u); continue; }
    if (rs && bs < 0 && D[u.h] <= 5 && D[u.h] >= 1) { continue; }
    have.set(b, (have.get(b) || 0) + v); if (b !== u.h) { const f = u.h, r = moveStack([u], b, R); if (r) yield { k: 'move', u, f, path: r.path }; }
  }
  // 远处部队：铁路机动或行军
  if (ONLY && far.length) { const c = center(far); for (const h of need.keys()) if (dist(h, c) > 12) need.delete(h); }
  const gaps = [...need].map(([h, w]) => [w - cover(h) + (rng.f() * .4), h]).sort((a, b) => b[0] - a[0]);
  const net = network(s); let rr = 0; for (const u of far.sort((a, b) => (b.tr ? 1 : 0) - (a.tr ? 1 : 0))) {
    if (!gaps.length) break; let bi = 0, bs = -1e9; for (let i = 0; i < Math.min(gaps.length, 60); i++) { const sc = gaps[i][0] * 6 - dist(gaps[i][1], u.h) * (isM(u) ? .25 : .5); if (sc > bs) { bs = sc; bi = i; } } if (u.tr) { let q = 1e9; for (let i = 0; i < gaps.length; i++) { const z = dist(gaps[i][1], u.tr.h) - gaps[i][0] * .8; if (z < q) { q = z; bi = i; } } } const tg = gaps[bi][1]; gaps[bi][0] -= val(u); const d = dist(tg, u.h);
    if (d > 9 && rr < 60 && G.pool[s].railcap > railCost(u) && u.mp >= u.mpm * .5) { const net = railReach(u.h, s); if (net.size > 5) { let b = -1, bd = d - 5; for (const h of net.keys()) { const q = dist(h, tg); if (q < bd && D[h] >= 2 && canStack(h, [u])) { bd = q; b = h; } } if (b >= 0) { const f = u.h; const r = railMove([u], b); if (r.ok) { rr++; yield { k: 'rail', u, f, to: b }; continue; } } } }
    /* 已经在铁路边却没排上车：走路去，不在原地等 */ const onRail = net.has(u.h), R = reachA(u); let b = -1, bd = d; for (const [h, r] of R) { if (!canStack(h, [u])) continue; const q = (d > 14 && !onRail && net.has(h) ? Math.min(dist(h, tg), 5) : dist(h, tg)) + (X.zoc[es][h] ? 1 : 0) + r.c * .01 + (D[h] < 1 && !need.has(h) ? 2 : 0); if (q < bd) { bd = q; b = h; } } if (b >= 0 && b !== u.h) { const f = u.h, r = moveStack([u], b, R); if (r) yield { k: 'move', u, f, path: r.path }; }
  }
}
/** 堵漏：替对方推演机动部队不打仗能从哪里深入，再抽叠放或二线的部队堵住走得最多的口子 */
function* plug(s) {
  const es = 1 - s, src = sources(s), eA = influence(es, 'a', 3), dud = new Set();
  if (!src.size) return; let left = W[s].plug;
  for (let k = 0; k < W[s].plug * 2 && left > 0; k++) {
    const D = fdist(s), C = flow(s, src, W[s].pmp), load = new Map();
    for (const [h] of C) if (G.own[h] === s && D[h] >= 4 && D[h] < 900) { const c = M.cityAt.get(h), v = 1 + (M.rail[h] ? 1 : 0) + (c ? 2 + Math.min(10, pts(c)) : 0); for (let x = h; x >= 0 && G.own[x] === s; x = C.get(x)[1]) if (D[x] <= 4) load.set(x, (load.get(x) || 0) + v); }
    const T = [...load].filter(([h, v]) => v >= 4 && !dud.has(h)).sort((a, b) => b[1] - a[1] || D[a[0]] - D[b[0]]).slice(0, 6); if (!T.length) return; let done = 0;
    for (const [t] of T) {
      let b = null, bs = 1e9; for (const u of mine(s)) {
        if (!good(u) || TOE[u.t].stat || u.st !== 0 && u.st !== 1 || S.pct(u) < .35 || dist(u.h, t) > 7) continue; const L = combatAt(u.h, s), on = X.zoc[es][u.h]; if (on && L.length < 2) continue; if (D[u.h] <= 1 && L.length < 2) continue;
        if (on && S.defCV(u.h, s) - cv(u, 'd') * S.defMul(u.h) < eA[u.h] * .35) continue; const r = reachA(u).get(t); if (!r || !canStack(t, [u])) continue; const v = r.c / Math.max(8, u.mpm) * 3 + (isM(u) ? 1.5 : 0) + (on ? .8 : 0) - Math.min(1.5, cv(u, 'd') * .2); if (v < bs) { bs = v; b = u; }
      }
      if (!b) { dud.add(t); continue; } const f = b.h, m = moveStack([b], t, reach([b])); dud.add(t); if (m) { left--; done = 1; yield { k: 'move', u: b, f, path: m.path }; break; }
    }
  }
}
/** 留预备队：从叠放的部队里抽出一支，退到紧挨前线的后方，机动力留足一半以上 */
function* stage(s) {
  const es = 1 - s, D = fdist(s), eA = influence(es, 'a', 3), F = X.front[s], gain = new Map(); let n = S.divs(s).filter(ready).length; const lim = Math.ceil(F.length * W[s].rq); if (n >= lim) return;
  const cov = new Map(), add = (h, r) => { for (const j of within(h, r)) cov.set(j, (cov.get(j) || 0) + 1); }; for (const u of S.divs(s)) if (ready(u)) add(u.h, resRange(u));
  const thr = new Map(); for (const h of F) if (combatAt(h, s).length && eA[h] > 3) thr.set(h, Math.min(12, eA[h]) + (M.cityAt.has(h) ? 3 : 0));
  const val = (h, r) => { if (!gain.has(h * 8 + r)) { let v = 0; for (const j of within(h, r)) if (thr.has(j)) v += thr.get(j) / (1 + 2 * (cov.get(j) || 0)); gain.set(h * 8 + r, v); } return gain.get(h * 8 + r); };
  const C = mine(s).filter(u => good(u) && !TOE[u.t].stat && u.st === 0 && !u.iso && u.sup >= 30 && u.fat < 45 && S.pct(u) > .45 && u.mp > u.mpm * .55 && D[u.h] <= 3 && !ready(u) && (combatAt(u.h, s).length > 1 || !X.zoc[es][u.h])).sort((a, b) => cv(b, 'd') * resRange(b) - cv(a, 'd') * resRange(a));
  for (const u of C) {
    if (n >= lim) break; const L = combatAt(u.h, s); if (X.zoc[es][u.h]) { if (L.length < 2) continue; const rest = (S.defCV(u.h, s) - cv(u, 'd') * S.defMul(u.h)); if (rest < eA[u.h] * .35) continue; }
    const R = reachA(u), r = resRange(u); let b = -1, bs = 8; for (const [h, q] of R) { if (h === u.h || G.own[h] !== s || X.zoc[es][h] || u.mp - q.c < u.mpm * .5 || !canStack(h, [u])) continue; const v = val(h, r) - q.c * .3; if (v > bs) { bs = v; b = h; } }
    if (b < 0) continue; const f = u.h, m = moveStack([u], b, R); if (m) { n++; add(b, r); gain.clear(); yield { k: 'move', u, f, path: m.path }; }
  }
}
const NEAR = 36; // 900 公里
/** 战略调动：战线出现大缺口时，从压力小的地段抽调部队，途中数周保持目标 */
function transfer(s, mv, need, eA, oD, D) {
  for (const u of mv) if (u.tr && (G.turn > u.tr.t + 5 || dist(u.h, u.tr.h) <= 5 || u.iso)) delete u.tr;
  const net = network(s), hole = []; for (const [h, w] of need) if (oD[h] < .9) { let k = 0; for (const x of hole) if (dist(x[1], h) < 3) k++; if (k < 1) hole.push([w + Math.min(4, eA[h] * .2) + (M.cityAt.get(h) ? 1 : 0), h]); }
  // 首都外围出现敌军而守备单薄时，优先回防
  if (!G.box) { const c = M.city[s ? 'moscow' : 'berlin'].h; if (G.own[c] === s && D[c] <= 14 && oD[c] < 7) { need.set(c, 9); hole.push([20, c]); for (const j of within(c, 2)) if (j !== c && G.own[j] === s && passable(j) && hole.length < 40) { need.set(j, 4); hole.push([12, j]); if (hole.filter(x => x[0] === 12).length >= 3) break; } } }
  // 后方被捅穿：比战线中位数更靠近本土的缺口优先，抽调更多部队
  let deep = 0; if (!G.box && (conq() || G.full) && W[s].deep && ym() > '4111') { const H = M.city[s ? 'moscow' : 'berlin'].h, d = X.front[s].map(h => dist(h, H)).sort((a, b) => a - b), dm = d[d.length >> 1]; const near = Math.min(NEAR, dm - 10);
    // 敌军已在本土 900 公里内而且兵力明显占优：有人守也算缺口，差得越多派得越多
    for (const [h, w] of need) { const a = eA[h]; if (oD[h] < .9 || a < 4 || a < 1.3 * oD[h] || dist(h, H) >= near || hole.some(x => dist(x[1], h) < 3)) continue; hole.push([w + Math.min(3, a / oD[h]), h]); }
    for (const x of hole) { const k = dm - dist(x[1], H) - 10; if (k > 0 && eA[x[1]] > 0) { x[0] += Math.min(12, k * W[s].deep); deep++; } }
    if (deep) for (const x of hole.slice()) if (dist(x[1], H) < near && eA[x[1]] > 4) { const k = Math.min(2, Math.round(eA[x[1]] / Math.max(2, oD[x[1]]))); for (let i = 1; i <= k; i++) hole.push([x[0] - i * 2, x[1]]); } }
  if (hole.length < 3) return; for (const u of mv) if (u.tr) { let b = -1, bd = 7; hole.forEach((x, i) => { const d = dist(x[1], u.tr.h); if (d < bd) { bd = d; b = i; } }); if (b >= 0) hole.splice(b, 1); }
  hole.sort((a, b) => b[0] - a[0]); const lim = Math.min(hole.length, Math.ceil(mv.length * (deep > 2 ? .15 : .06))), used = new Set();
  const C = mv.filter(u => !u.tr && u.c !== 'F' && !u.iso && u.st === 0 && u.mp > 3 && (combatAt(u.h, s).length > 1 || nbs(u.h).some(j => combatAt(j, s).length > 1) || D[u.h] > 1)).map(u => [oD[u.h] / (2 + eA[u.h]) + (D[u.h] > 1 ? 1 : 0) + (net.has(u.h) ? .15 : 0), u]).sort((a, b) => b[0] - a[0]);
  let n = 0; for (const [q, u] of C) { if (n >= lim || q < (deep > 2 ? .3 : .4)) break; if (used.has(u.h)) continue; const t = hole.map(x => [x[0] - dist(x[1], u.h) * .06, x]).sort((a, b) => b[0] - a[0])[0]; if (!t) break; if (dist(t[1][1], u.h) < 5) continue; hole.splice(hole.indexOf(t[1]), 1); u.tr = { h: t[1][1], t: G.turn }; used.add(u.h); for (const j of nbs(u.h)) used.add(j); n++; }
}
/** 突出部程度：半径 6 格内敌控陆地的比例，平直战线约 .5 */
function salient(h, s) { let e = 0, n = 0; for (const j of within(h, 6)) if (passable(j)) { n++; if (G.own[j] !== s) e++; } return n > 40 ? e / n : .5; }
export function hqMoves(s, tidy = true) {
  const D = fdist(s); for (const q of G.u.filter(u => u.t === 'hq' && u.s === s && !u.dead && u.h >= 0).sort((a, b) => a.lv - b.lv)) {
    if (q.lv >= 4) { if (D[q.h] < 8) { const h = rearHex(q.h, s, 8, 20); if (h >= 0) place(q, h); } continue; }
    const L = S.subs(q.id).filter(u => u.h >= 0); if (!L.length) { if (q.lv <= 2 && D[q.h] < 3) { const h = rearHex(q.h, s, 3, 8); if (h >= 0) place(q, h); } continue; }
    let x = 0, y = 0; for (const u of L) { x += M.cx[u.h]; y += M.cy[u.h]; } x /= L.length; y /= L.length; const wd = [0, 1, 3, 8][q.lv]; const R = reach([q], { mp: 60 }); let b = q.h, bs = 1e9;
    for (const h of R.keys()) { if (X.zoc[1 - s][h]) continue; const d = Math.hypot(M.cx[h] - x, M.cy[h] - y) / 25; const c = M.cityAt.get(h); const sc = d + Math.abs(Math.min(D[h], 20) - wd) * 1.4 + (D[h] < Math.min(2, wd) ? 5 : 0) - (c ? .8 : 0) - (M.rail[h] ? .3 : 0); if (sc < bs) { bs = sc; b = h; } } if (b !== q.h) place(q, b);
  }
  if (!tidy) return;
  // 理顺隶属；还是有集团军不堪重负时，组建新的集团军
  regroup(s, strays(s, undefined, 1.3), .5); if (G.box) return;
  for (let k = 0; k < 2; k++) { const q = G.u.filter(q => q.t === 'hq' && q.s === s && !q.dead && q.lv === 2 && q.nd > S.cmdCap(q) * 1.4).sort((a, b) => b.nd - a.nd)[0]; if (!q || G.pool[s].ap < 14) break; const L = S.divs(s).filter(u => u.hq === q.id), far = L.reduce((a, u) => dist(u.h, q.h) > dist(a.h, q.h) ? u : a); if (makeArmy(s, L.sort((a, b) => dist(a.h, far.h) - dist(b.h, far.h)).slice(0, Math.min(10, q.nd - S.cmdCap(q)))).err) break; }
}
/** 可以长期交给参谋部的日常事务。sd 只限某一方，full 只在全线地图有意义 */
export const DUTY = {
  ev: { n: '疏散工厂', d: '敌军靠近时把工厂东迁，占用铁路运力', sd: 1, full: 1 }, rf: { n: '整补完成后归队', d: '满员到九成的部队自动结束整补' }, tidy: { n: '就近改隶', d: '离司令部太远的部队改归附近的司令部，每个 1 行政点' },
  mg: { n: '合编步兵军', d: '1942 年 11 月起，把同格的三个步兵师合编成军', sd: 1 }, ld: { n: '撤换庸将', d: '每周最多换一位能力太差的集团军或军一级指挥官' }, ex: { n: '扩建补给站', d: '扩建最拥挤的补给站' }, dig: { n: '修后方防线', d: '在受威胁的地段后面修工事' },
  th: { n: '抽调与留用部队', d: '行政点充裕时向其他战区要兵，推迟调离东线的部队', full: 1 }, bd: { n: '组建新部队', d: '人力和军备充足时组建新部队', full: 1 },
};
export const dutyOk = (s, k) => { const o = DUTY[k]; return !!o && (o.sd == null || o.sd === s) && !(o.full && G.box); };
/** 玩家一方结束本周时，用剩下的行政点办理代管的事务 */
export function duties(s) {
  const K = G.duty?.[s]; if (!K || !Object.values(K).some(Boolean)) return; const P = G.pool[s], on = k => !!K[k] && dutyOk(s, k), ap = Math.floor(P.ap), o = [], ev = () => M.cities.reduce((a, c) => a + (G.city[c.id].ev || 0), 0), dn = () => Object.keys(G.dig?.[s] || {}).length, ld = () => G.u.filter(u => u.t === 'hq' && u.s === s && !u.dead).map(u => [u, u.ld]);
  fdist(s); fdist(1 - s); const n0 = S.divs(s).length, e0 = ev(), r0 = G.rein.length, w0 = JSON.stringify(G.wdn || 0) + S.divs(s).reduce((a, u) => a + (u.bd || 0), 0), d0 = dn(), l0 = ld(), x0 = Object.values(G.dep[s]).filter(q => q.xt).length;
  if (on('rf')) { const L = S.divs(s).filter(u => u.st === 1 && S.pct(u) >= .9); for (const u of L) S.setSt(u, 0); if (L.length) o.push(`${L.length} 个单位整补完毕归队`); }
  if (on('tidy')) { const n = regroup(s, strays(s)); if (n) o.push(`${n} 个单位就近改隶`); }
  admin(s, on);
  if (ev() > e0) o.push('疏散工厂'); const m = n0 - S.divs(s).length; if (m > 0) o.push(`合编 ${m / 2} 个步兵军`); const c = l0.find(([u, l]) => !u.dead && u.ld !== l); if (c) o.push(`${c[0].n}换将为${S.leaderOf(c[0])?.n || '新任指挥官'}`);
  if (G.rein.length > r0) o.push(`组建或抽调 ${G.rein.length - r0} 支部队`); if (JSON.stringify(G.wdn || 0) + S.divs(s).reduce((a, u) => a + (u.bd || 0), 0) !== w0) o.push('推迟部队调离'); if (Object.values(G.dep[s]).filter(q => q.xt).length > x0) o.push('扩建补给站'); if (dn() > d0) o.push(`${dn() - d0} 格防线动工`);
  const u = ap - Math.floor(P.ap); if (o.length) log('hq', s, `参谋部代管：${o.join('，')}${u > 0 ? `。用去 ${u} 行政点` : ''}`);
}
function admin(s, on = () => true) {
  const P = G.pool[s], y = ym(), D = X.fdist[s];
  if (on('ev') && s === 1 && y <= '4210') for (const c of M.cities.filter(c => c.ind && M.cty[c.h] === 'S' && G.own[c.h] === 1 && D[c.h] <= 11).sort((a, b) => D[a.h] - D[b.h])) if ((G.city[c.id].ev || 0) < 100 && P.railcap > 25) evacuate(c.id);
  if (on('mg') && s === 1 && y >= '4211') { const by = new Map(); for (const u of S.divs(1)) if (['sr42', 'sr43', 'sg43'].includes(u.t) && (D[u.h] >= 1)) (by.get(u.h) || by.set(u.h, []).get(u.h)).push(u); for (const l of by.values()) if (l.length >= 3) mergeCorps(l.slice(0, 3)); }
  // 撤换庸将
  if (on('ld') && P.ap > 40) { const q = G.u.filter(u => u.t === 'hq' && u.s === s && !u.dead && u.lv >= 2 && u.lv < 4).map(u => [u, S.leaderOf(u)]).filter(x => x[1]).sort((a, b) => sc(a[1]) - sc(b[1]))[0]; if (q && sc(q[1]) < 20) { const L = { ...q[1] }; const n = S.mkLeader(s, null, q[1].r); for (const k of ['ini', 'adm', 'inf', 'mech', 'mor']) n[k] = Math.min(8, Math.max(n[k], L[k] + 1)); if (P.ap >= leaderCost(q[0], n)) changeLeader(q[0], n); } }
  if (on('th')) aiTheater(s);
  // 组建
  if (on('bd') && !G.box) for (let i = 0; i < 4; i++) { const o = BUILD[s].filter(b => S.inYm(b[2], b[3], y) && buildCost(s, b[0], b[1]) <= P.ap - 25 && !['sfr', 'gs', 'sk41', 'sc41', 'sab'].includes(b[0])), K = o.filter(b => stocked(s, b[0])); if (!o.length || P.men < 120000 || P.arm < 40000 || S.divs(s).length > (s ? 420 : 260)) break; const F = o.filter(b => flush(s, b[0])), b = rng.pick(F.length && (!K.length || rng.p(.7)) ? F : K.length ? K : o); buildUnit(s, b[0], buildCost(s, b[0], b[1])); }
  if (on('ex') && (G.box || y >= '4211' || G.human[s])) aiExpand(s, G.box ? 20 : 60);
  if (on('dig') && W[s].dig) aiDig(s, W[s].dig, D);
}
/** 压力大的地段，在身后两三格的好地形上预先修工事 */
function aiDig(s, n, D) {
  const P = G.pool[s], es = 1 - s, keep = G.box ? 10 : 45; n = Math.min(n, Math.floor((P.ap - keep) / DIG)); if (n < 1 || posture(s).ex > .7) return;
  const eA = influence(es, 'a', 3), oD = influence(s, 'd', 2), Q = new Map(), g = SCEN[G.sid].goal;
  for (const f of X.front[s]) { const r = eA[f] / Math.max(.6, oD[f]); if (r < 1 || eA[f] < 6) continue; for (const h of within(f, 3)) { if (D[h] < 1 || D[h] > 3 || digWhy(s, h)) continue; const c = M.cityAt.get(h), v = Math.min(3, r) + (S.terMul(h) - 1) * 1.5 + river(h, s) * .8 + (c ? Math.min(3, (g ? g[c.id] || 0 : c.vp) * .15) : 0) + G.fort[h] * .3 - Math.abs(D[h] - 2) * .3; if (v > (Q.get(h) || 0)) Q.set(h, v); } }
  dig(s, [...Q].sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]));
}
const sc = l => l.ini + l.adm + Math.max(l.inf, l.mech) + l.mor;
export { network, field, combatAt, relocate };
