// 玩家命令：所有会改变战局的操作都从这里走。单机直接执行，联机时由房主执行
import { route, advance, clearPlan } from './march.js';
import { M, dist, placeName } from './geo.js';
import { TOE, BUILD } from '../data/toe.js';
import { AIR, SU } from '../data/equip.js';
import { LEADERS } from '../data/leaders.js';
import * as S from './state.js';
import { G, X } from './state.js';
import { reach, moveStack, canStack, railMove } from './move.js';
import { attack, canAttack } from './combat.js';
import { mission, MISSION, setDir } from './air.js';
import { isoCheck, expand, buildCost, takeTk, suEl } from './supply.js';
import { fdist, evacuate, mergeCorps, changeLeader, leaderCost, reassign, buildUnit } from './turn.js';
import { suggest, dutyOk } from './ai.js';
import { plan, dig, undig } from './works.js';
import { pick } from './choice.js';
import { seaMove } from './sea.js';
import { drop } from './drop.js';
import { request, delay } from './theater.js';
import { FOC, mobOn, setFoc } from './mob.js';
import { armyOf, isArmy, setOrder, makeArmy, joinArmy, mergeArmy, strays, regroup } from './army.js';

/** w = {s 阵营, p 玩家编号；单机为 null}。集团军分给某位队友后，只有他能指挥 */
export const may = (u, w) => { if (!u || u.dead || u.s !== w.s) return false; if (w.p == null) return true; const q = u.t === 'hq' && u.lv > 2 ? null : armyOf(u); return !q || q.pl == null || q.pl === w.p; };
const E = err => ({ err }), int = x => Number.isInteger(x), hx = h => int(h) && h >= 0 && h < M.N;
const units = (ids, w) => Array.isArray(ids) ? ids.slice(0, 40).map(S.U).filter(u => u && u.h >= 0 && may(u, w)) : [];
/** 可任命的指挥官 */
export function cands(u) { const nm = new Set(G.lead.map(l => l.n)), R = [[], [2, 3], [3, 2], [4, 3], [4]][u.lv] || [3], sc = l => l.ini + l.adm + Math.max(l.mech, l.inf) + l.mor; return [...G.lead.filter(l => l.s === u.s && !l.hq && !G.air.some(a => a.ld === l.id)), ...LEADERS.filter(l => l.s === u.s && !nm.has(l.n))].filter(l => R.includes(l.r)).sort((a, b) => sc(b) - sc(a)); }
const NOT = '这支部队由其他队友指挥';
const C = {
  move([ids, h], w) {
    const us = units(ids, w); if (!us.length || us.length !== ids.length) return E(NOT); if (!hx(h) || us.some(u => u.h !== us[0].h || u.st === 3 || TOE[u.t]?.stat)) return E('无法移动'); if (us.some(u => u.t === 'hq') && G.own[h] !== w.s) return E('司令部不能进入敌占区');
    const R = reach(us); if (!R.has(h)) return E('机动力不足，到不了那里'); if (!canStack(h, us)) return E('目的地堆叠超过 6 点，放不下'); const from = us[0].h, r = moveStack(us, h, R); if (!r) return E('无法移动'); clearPlan(us); if (r.took && us.some(u => u.t !== 'hq')) isoCheck(1 - w.s); return { path: r.path, took: r.took, from };
  },
  rail([ids, h], w) { const us = units(ids, w); if (!us.length || us.length !== ids.length) return E(NOT); if (us.some(u => u.h !== us[0].h || u.st === 3)) return E('无法装车'); const r = railMove(us, h); if (!r.err) clearPlan(us); return r; },
  sea([ids, h], w) { const us = units(ids, w); if (!us.length || us.length !== ids.length) return E(NOT); if (!hx(h)) return E('无效目标'); const r = seaMove(us, h); if (!r.err) { clearPlan(us); isoCheck(1 - w.s); isoCheck(w.s); } return r; },
  drop([ids, h], w) { const us = units(ids, w); if (!us.length || us.length !== ids.length) return E(NOT); if (!hx(h)) return E('无效目标'); const r = drop(us, h); if (!r.err) { clearPlan(us); isoCheck(1 - w.s); isoCheck(w.s); } return r; },
  march([ids, h], w) {
    const us = units(ids, w); if (!us.length || us.length !== ids.length) return E(NOT); if (h == null) { for (const u of us) delete u.mt; return {}; } if (!hx(h) || us.some(u => u.h !== us[0].h || u.st >= 2 || TOE[u.t]?.stat)) return E('这支部队不能行军'); if (us[0].h === h) return E('已经在那里了');
    if (G.own[h] !== w.s || X.zoc[1 - w.s][h]) return E('行军目的地要选己方后方，不能紧挨敌军'); const L = route(us, h); if (!L) return E('没有安全的路线通到那里'); const mp = Math.max(1, Math.min(...us.map(u => u.mpm))), left = Math.min(...us.map(u => u.mp)); clearPlan(us); for (const u of us) u.mt = h; const from = us[0].h, r = advance(us);
    return { st: r.st, path: r.path, from, wk: Math.max(1, Math.ceil((L.cost - left) / mp)) };
  },
  hold([ids, v], w) { for (const u of units(ids, w)) if (v) { u.hd = 1; delete u.mt; } else delete u.hd; return {}; },
  attack([ids, h, delib, air, adv, bar], w) {
    const us = units(ids, w).filter(u => canAttack(u, h, !!delib)); if (!us.length) return E('没有能参战的部队'); if (!S.combatAt(h, 1 - w.s).length) return E('那里已经没有敌军'); const from = [...new Set(us.map(u => u.h))], rep = attack(us, h, { delib: !!delib, airOn: !!air, bar: !!bar }); if (!rep) return E('进攻无法发起'); clearPlan(us); let go = null;
    if (rep.win && adv && !S.combatAt(h, 1 - w.s).length) for (const u of us.filter(u => !u.dead && u.mp > 0).sort((a, b) => b.mp - a.mp)) { const R = reach([u]); if (R.has(h) && canStack(h, [u])) { const p = moveStack([u], h, R); if (p) { go = { id: u.id, path: p.path }; break; } } }
    isoCheck(1 - w.s); return { rep, from, go, sel: us.filter(u => !u.dead).map(u => u.id) };
  },
  refit([ids, v], w) { for (const u of units(ids, w)) if (u.t !== 'hq' && u.st < 2) S.setSt(u, v ? 1 : 0); return {}; },
  merge([ids], w) { const r = mergeCorps(units(ids, w)); return typeof r === 'string' ? E(r) : { id: r.id, n: r.n }; },
  evac([id], w) { if (!Object.hasOwn(M.city, id)) return E('无效城市'); const e = evacuate(id, w.s); return e ? E(e) : {}; },
  dexp([h], w) { const e = int(h) ? expand(w.s, h) : '无效的补给站'; return e ? E(e) : {}; },
  dig([a, b], w) { if (!hx(a) || !hx(b)) return E('请在地图上选一段'); const L = plan(w.s, a, b), e = dig(w.s, L); return e ? E(e) : { n: L.length }; },
  undig([ids], w) { const e = undig(w.s, Array.isArray(ids) ? ids.slice(0, 40).filter(hx) : []); return e ? E(e) : {}; },
  dpri([h, p], w) { const q = int(h) && G.dep[w.s][h]; if (!q || !(p >= -1 && p <= 4)) return E('无效的补给站'); if (p < 0) { delete q.m; q.au = 1; } else { q.p = p; q.m = 1; delete q.au; } return {}; },
  air([id, k, h], w) {
    const a = G.air.find(x => x.id === id && x.s === w.s); if (!a || !hx(h)) return E('无效的航空队');
    if (k === 'base') { if (a.mv) return E('本周已经转场'); if (!M.cityAt.has(h) || G.own[h] !== w.s) return E('只能转场到我方控制的城市'); if (X.fdist[w.s][h] < 2) return E('离前线太近'); if (dist(a.h, h) > 40) return E('转场距离过远（上限 1000 公里）'); a.h = h; a.mv = 1; a.auto = 0; return { base: 1, n: a.n, pl: placeName(h) }; }
    if (!Object.hasOwn(MISSION, k)) return E('无效任务'); if (dist(a.h, h) > Math.max(...a.w.map(x => AIR[x.m].rg))) return E('目标超出航程'); const r = mission(a, k, h); return r.err ? r : { r, a: a.h };
  },
  airdir([id, d], w) { const a = G.air.find(x => x.id === id && x.s === w.s); if (!a) return E('无效的航空队'); if (d && d.k !== 'army' && !hx(d.h)) return E('无效目标'); const e = setDir(a, d); return e ? E(e) : {}; },
  airopt([id, k, v], w) { const a = G.air.find(x => x.id === id && x.s === w.s); if (!a || !['auto', 'gs'].includes(k)) return E('无效的航空队'); a[k] = v ? 1 : 0; return {}; },
  airall([v], w) { for (const a of G.air) if (a.s === w.s) a.auto = v ? 1 : 0; return {}; },
  rr([i, h], w) { const r = G.rr[i]; if (!r || r.s !== w.s) return E('无效的铁道部队'); if (h != null && (!hx(h) || !M.rail[h] || G.own[h] !== w.s)) return E('请选我方控制区内有铁路的格子'); r.to = h ?? null; return { n: r.n }; },
  reassign([a, b], w) { const u = S.U(a), q = S.U(b); if (!may(u, w)) return E(NOT); if (!q || q.t !== 'hq' || q.dead || q.s !== w.s) return E('无效的司令部'); const e = reassign(u, q); return e ? E(e) : {}; },
  tidy(_, w) { const n = regroup(w.s, strays(w.s, x => may(x, w))); return n ? { n } : E('没有需要改隶的部队，或者行政点不足'); },
  leader([id, n], w) { const u = S.U(id); if (!may(u, w) || u.t !== 'hq') return E(NOT); const c = cands(u).find(l => l.n === n); if (!c) return E('人选已不可用'); if (G.pool[w.s].ap < leaderCost(u, c)) return E('行政点不足'); const l = c.id ? c : S.mkLeader(u.s, c.n, c.r), e = changeLeader(u, l); return e ? E(e) : { n: l.n }; },
  addsu([id, k], w) { const u = S.U(id), P = G.pool[w.s], T = Object.hasOwn(SU, k) ? SU[k] : null; if (!may(u, w) || u.t !== 'hq' || !T || T.s !== w.s) return E(NOT); const tot = Object.values(u.su || {}).reduce((a, b) => a + b, 0); if (tot >= 12 || (u.su?.[k] || 0) >= 4 || P.ap < 2 || P.arm < T.c * 10) return E('行政点、军备或名额不足'); if (!takeTk(w.s, suEl(k))) return E('库存战车不足'); P.ap -= 2; P.arm -= T.c * 10; u.su = u.su || {}; u.su[k] = (u.su[k] || 0) + 1; return {}; },
  build([t], w) { const b = BUILD[w.s].find(x => x[0] === t && S.inYm(x[2], x[3])); if (!b || G.box) return E('现在不能组建这种部队'); const e = buildUnit(w.s, t, buildCost(w.s, t, b[1])); return e ? E(e) : {}; },
  call([k], w) { const e = typeof k === 'string' ? request(w.s, k) : '无效的部队'; return e ? E(e) : {}; },
  delay([k], w) { const e = delay(w.s, k); return e ? E(e) : {}; },
  diff([k], w) { if (w.p != null) return E('联机时不能中途改难度'); if (![0, 1, 2].includes(k)) return E('无效的难度'); G.dlo = Math.min(G.dlo ?? G.diff, k); G.diff = k; return {}; },
  adj([o], w) { if (w.p != null) return E('联机时不能中途改高级设置'); const a = S.cleanAdj(o); if (a) { G.adj = a; G.adjd = 1; } else delete G.adj; return {}; },
  choose([k, i], w) { const e = pick(w.s, k, i); return e ? E(e) : {}; },
  duty([k, v], w) { if (!dutyOk(w.s, k)) return E('这件事不能代管'); ((G.duty ||= [{}, {}])[w.s])[k] = v ? 1 : 0; return {}; },
  focus([k], w) { if (!mobOn()) return E('局部剧本不能调整动员重点'); if (k !== null && k !== 'bal' && !Object.hasOwn(FOC, k)) return E('无效的动员重点'); setFoc(w.s, k); return {}; },
  order([id, o, h, b], w) { const q = S.U(id); if (!may(q, w)) return E(NOT); const e = setOrder(q, o, h ?? -1, hx(b) ? b : -1); return e ? E(e) : {}; },
  suggest(a, w) { const n = suggest(w.s, q => may(q, w)); return n ? { n } : E('没有可以安排任务的集团军'); },
  mkarmy([ids], w) { const r = makeArmy(w.s, units(ids, w)); if (r.err) return r; if (w.p != null) r.q.pl = w.p; return { id: r.q.id, n: r.q.n }; },
  join([id, ids], w) { const q = S.U(id); if (!isArmy(q) || q.s !== w.s) return E('无效的集团军'); const us = units(ids, w); const e = joinArmy(q, us); return e ? E(e) : {}; },
  unite([a, b], w) { const p = S.U(a), q = S.U(b); if (!may(p, w) || !may(q, w)) return E(NOT); const e = mergeArmy(p, q); return e ? E(e) : {}; },
  give([id, p], w) { const q = S.U(id); if (!isArmy(q) || q.s !== w.s) return E('无效的集团军'); if (w.p != null && q.pl != null && q.pl !== w.p && !w.host) return E('只有现任指挥或房主能转交'); if (p == null) delete q.pl; else q.pl = p; return {}; },
};
export function run(k, a, w) {
  if (G.over) return E('战役已经结束'); if (G.side !== w.s) return E('还没轮到你行动'); if (!Object.hasOwn(C, k) || !Array.isArray(a)) return E('未知命令');
  const r = C[k](a, w); if (!r.err) { fdist(0); fdist(1); } return r;
}
