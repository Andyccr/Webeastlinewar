// 回合流程、天气、事件、增援、胜负
import { arrive, goHome } from './theater.js';
import { marchAll } from './march.js';
import { honor, pool } from './deeds.js';
import { week } from './chron.js';
import { M, TER, nbs, dist, within } from './geo.js';
import { TOE } from '../data/toe.js';
import { SU } from '../data/equip.js';
import { SCEN } from '../data/scen.js';
import { RATES } from '../data/oob2.js';
import * as S from './state.js';
import { G, X, rng, log, ym, place, setSt, removeUnit, loadRein } from './state.js';
import { calcMP, sweepControl, capture, escapeHQ } from './move.js';
import { digStep, digs } from './works.js';
import { seaStep } from './sea.js';
import { supplyPhase, railPhase, production, replacements, upgrades, network, isoCheck, depots, stocked, takeTk } from './supply.js';
import { airTurn, bindLoss } from './air.js';
import { bookLoss, attrit } from './combat.js';
import { duties } from './ai.js';
import { choiceStep } from './choice.js';
import { weekly, armyOf, order } from './army.js';
import { holder, conq, conquestTick, initConquest, armistice, levyLeft, levyWant } from './conquest.js';
bindLoss((s, E) => bookLoss(s, E, .5));

/** 到战线的格距（本方区域内） */
export function fdist(s) { const F = S.frontHexes(s), D = new Int16Array(M.N).fill(999); X.front = X.front || [[], []]; X.front[s] = F; let f = F, k = 0; for (const h of f) D[h] = 0; while (f.length) { k++; const n = []; for (const x of f) for (let d = 0; d < 6; d++) { const j = M.nb[x * 6 + d]; if (j >= 0 && D[j] === 999 && S.passable(j) && G.own[j] === s) { D[j] = k; n.push(j); } } f = n; } X.fdist = X.fdist || [null, null]; X.fdist[s] = D; return D; }

// ---------- 天气 [区][月] -> 各状态概率(干,潮,泥,雪,严寒) ----------
const WT = {
  0: { 1: [1, 1, 2, 5, 1], 2: [1, 1, 3, 4, 1], 3: [3, 4, 3, 1, 0], 4: [7, 3, 1, 0, 0], 5: [9, 1, 0, 0, 0], 6: [9, 1, 0, 0, 0], 7: [9, 1, 0, 0, 0], 8: [9, 1, 0, 0, 0], 9: [8, 2, 0, 0, 0], 10: [5, 4, 2, 0, 0], 11: [2, 4, 4, 1, 0], 12: [1, 2, 3, 4, 0] },
  1: { 1: [0, 0, 0, 5, 5], 2: [0, 0, 0, 6, 4], 3: [0, 0, 1, 8, 1], 4: [0, 2, 7, 2, 0], 5: [5, 4, 1, 0, 0], 6: [8, 2, 0, 0, 0], 7: [8, 2, 0, 0, 0], 8: [7, 3, 0, 0, 0], 9: [5, 5, 1, 0, 0], 10: [1, 3, 6, 1, 0], 11: [0, 0, 3, 7, 1], 12: [0, 0, 0, 6, 4] },
  2: { 1: [0, 0, 0, 5, 5], 2: [0, 0, 0, 6, 4], 3: [0, 0, 2, 7, 0], 4: [1, 2, 7, 0, 0], 5: [6, 3, 1, 0, 0], 6: [8, 2, 0, 0, 0], 7: [9, 1, 0, 0, 0], 8: [9, 1, 0, 0, 0], 9: [7, 3, 0, 0, 0], 10: [1, 2, 7, 0, 0], 11: [0, 1, 4, 5, 0], 12: [0, 0, 0, 6, 4] },
  3: { 1: [0, 0, 1, 6, 3], 2: [0, 0, 2, 6, 2], 3: [1, 2, 7, 1, 0], 4: [4, 4, 2, 0, 0], 5: [8, 2, 0, 0, 0], 6: [9, 1, 0, 0, 0], 7: [9, 1, 0, 0, 0], 8: [9, 1, 0, 0, 0], 9: [8, 2, 0, 0, 0], 10: [3, 4, 4, 0, 0], 11: [1, 3, 5, 2, 0], 12: [0, 1, 2, 6, 2] },
  4: { 1: [1, 2, 4, 3, 0], 2: [1, 2, 4, 3, 0], 3: [2, 4, 4, 0, 0], 4: [6, 3, 1, 0, 0], 5: [9, 1, 0, 0, 0], 6: [9, 1, 0, 0, 0], 7: [9, 1, 0, 0, 0], 8: [9, 1, 0, 0, 0], 9: [9, 1, 0, 0, 0], 10: [6, 3, 1, 0, 0], 11: [3, 4, 3, 0, 0], 12: [1, 3, 4, 2, 0] },
};
/** z 区第 t 周各种天气的权重 */
function climate(z, t) {
  const D = S.dateOf(t), m = D.getUTCMonth() + 1, d = D.getUTCDate(), y = ym(t); let p = WT[z][m]; if (y === '4110' && z && z < 4) p = d < 8 ? [6, 3, 1, 0, 0] : [0, 2, 8, 0, 0]; if (y === '4111' && z && z < 4) p = d < 10 ? [0, 1, 8, 1, 0] : [0, 0, 1, 9, 0]; if (y === '4112' && z && z < 4) p = [0, 0, 0, z === 3 ? 6 : 3, z === 3 ? 4 : 7]; if (y === '4201' && z && z < 4) p = [0, 0, 0, 3, 7]; return p;
}
export function weather() {
  for (let z = 0; z < 5; z++) {
    const p = climate(z, G.turn); let t = rng.f() * p.reduce((a, b) => a + b, 0), k = 0; while (k < 4 && (t -= p[k]) > 0) k++; if (rng.p(.35) && p[G.wx[z]] > 0) k = G.wx[z]; G.wx[z] = k;
  }
}
/** 天气预报：n 周后 z 区各种天气的概率，与 weather 的抽取方式一致（有三成半的可能维持上周天气） */
export function outlook(z, n = 1) {
  let v = [0, 0, 0, 0, 0]; v[G.wx[z]] = 1;
  for (let i = 1; i <= n; i++) { const p = climate(z, G.turn + i), sum = p.reduce((a, b) => a + b, 0), keep = v.map((x, k) => p[k] > 0 ? x * .35 : 0), kt = keep.reduce((a, b) => a + b, 0); v = p.map((x, k) => x / sum * (1 - kt) + keep[k]); } return v;
}
// ---------- 工事 ----------
function forts(s) {
  const seen = new Set(), Q = digs(s);
  for (const u of S.divs(s)) if (!seen.has(u.h)) {
    seen.add(u.h); const L = S.combatAt(u.h, s), still = L.filter(v => !v.moved && v.st !== 2); const f = G.fort[u.h]; if (!still.length) continue; const D = X.fdist[s][u.h]; if (D > 4) continue;
    const c = M.cityAt.get(u.h), cap = c?.pop >= 5 ? 4 : L.some(v => TOE[v.t].sym === 'fort') ? 4 : D <= 1 ? 3 : 2; if (f >= cap) continue;
    const pw = still.reduce((a, v) => a + TOE[v.t].sz / 2 * (.4 + .6 * S.pct(v)) * (v.sup > 30 ? 1 : .4), 0); const od = order(armyOf(L[0])), eng = od === 'def' || od === 'hold' || od === 'ret' ? 1.3 : 1; let g = .42 * Math.min(1.8, pw) * eng / (1 + f * 1.15) * (G.wx[M.zone[u.h]] >= 3 ? .6 : 1); G.fort[u.h] = Math.min(cap, f + g);
  }
  for (let i = 0; i < M.N; i++) if (G.own[i] === s && G.fort[i] > 0 && !seen.has(i) && Q[i] == null && X.fdist[s][i] > 3 && !M.cityAt.get(i)?.f.includes('f')) G.fort[i] = Math.max(0, G.fort[i] - .06);
}
// ---------- 增援 ----------
function railTown(s, want) {
  const net = network(s), D = X.fdist[s]; let b = -1, bs = -1e9;
  for (const [h, d] of net) { const c = M.cityAt.get(h); if (!c || S.stackPts(h) + 2 > S.STACK) continue; const fd = D[h]; if (fd < 4) continue; const sc = -(want >= 0 ? dist(h, want) : fd) - (fd < 6 ? 4 : 0) + rng.f() * 3; if (sc > bs) { bs = sc; b = h; } }
  if (b < 0) { for (const c of M.cities) if (G.own[c.h] === s && S.active(c.h) && D[c.h] >= 5 && S.stackPts(c.h) < 5) return c.h; }
  return b;
}
export function neediestHQ(s, c) { // 选下级最少的集团军
  const L = G.u.filter(u => u.t === 'hq' && u.s === s && !u.dead && u.lv === 2 && u.h >= 0 && (c === 'G' || c === 'S' ? u.c === c : true) && !/后方|守军|后备|东南/.test(u.n)); if (!L.length) return null;
  const n = new Map(L.map(q => [q.id, 0])); for (const u of S.divs(s)) { let q = S.hqOf(u); while (q && q.lv < 2) q = S.hqOf(q); if (q && n.has(q.id)) n.set(q.id, n.get(q.id) + S.cv(u)); }
  const D = X.fdist[s]; const thr = q => { let e = 0; for (const h of X.front[s]) if (dist(h, q.h) <= 6) for (const j of nbs(h)) if (G.own[j] !== s) e += S.combatAt(j, 1 - s).length; return e; };
  return L.map(q => [n.get(q.id) / (6 + thr(q)) + rng.f() * .25 + 4 * Math.max(0, (q.nd || 0) / S.cmdCap(q) - .8), q]).sort((a, b) => a[0] - b[0])[0][1];
}
/** 就地组建的守备师编入最近、还带得动的集团军 */
const nearHQ = (s, h) => G.u.filter(u => u.t === 'hq' && u.s === s && !u.dead && u.lv === 2 && u.h >= 0 && u.c === (s ? 'S' : 'G')).map(q => [dist(q.h, h) + 6 * Math.max(0, (q.nd || 0) + 1 - S.cmdCap(q)), q]).sort((a, b) => a[0] - b[0])[0]?.[1];
function spawn(s, tok, str, hint) {
  const used = new Set(G.used); for (const u of G.u) if (!u.dead) { used.add(u.s + u.n); } const p = S.parseTok(tok, s, used, ym());
  if (G.u.some(u => !u.dead && u.s === s && u.n === p.n)) return null;
  const q = neediestHQ(s, p.c); const h = railTown(s, hint ?? q?.h ?? -1); if (h < 0) return null;
  const y = ym(), ex = s ? (y < '4201' ? 27 : y < '4301' ? 35 : y < '4401' ? 46 : 54) : p.c === 'G' ? (y < '4301' ? 70 : y < '4401' ? 60 : 48) : 42;
  const u = S.mkUnit(p, s, 0, str, ex); let hq = q; if (hq && s === 0) { const C = S.subs(q.id).filter(v => v.t === 'hq'); if (C.length) hq = C.map(c => [S.subs(c.id).length, c]).sort((a, b) => a[0] - b[0])[0][1]; } u.hq = hq?.id || 0;
  G.u.push(u); X.byId.set(u.id, u); place(u, h); u.arr = G.turn; return u;
}
export { spawn };
/** 局部战役的征服模式：处境不利的一方得到统帅部预备队 */
function levy(s) {
  const w = levyWant(s); if (!w) return []; const k = Math.min(levyLeft(s), rng.round(w)), y = ym(), o = [];
  for (let i = 0; i < k; i++) { const p = rng.f(), u = spawn(s, s ? p < .25 ? y < '4109' ? 'c' : 'tb' : p < .35 && y >= '4209' ? 'mc' : 'r' : p < .15 && y >= '4209' ? 'p' : 'i', s ? .7 : .8); if (u) { o.push(u); G.ev.lv[s]++; } }
  if (o.length) log('event', s, `统帅部调来 ${o.length} 个师旅的预备队`, o[0].h); return o;
}
function reinforce(s) {
  const names = []; const now = G.rein.filter(r => r.s === s && r.t <= G.turn); G.rein = G.rein.filter(r => !now.includes(r));
  for (const r of now) { if (!r.free && ((r.c === 'R' && G.ev.rom) || (r.c === 'I' && G.ev.ita) || (r.c === 'H' && G.ev.hun))) continue; const u = r.toe ? buildArrive(r) : spawn(s, r.k, r.str); if (u && r.th) arrive(u, r); if (u) names.push(u.n); else if (r.tries < 4 || !r.tries) { r.tries = (r.tries || 0) + 1; r.t = G.turn + 1; G.rein.push(r); } }
  if (!G.box || conq()) for (const [a, b, sd, k, n, str] of RATES) if (sd === s && S.inYm(a, b)) { const lim = s ? (ym() < '4301' ? 440 : 330) : 230; const f = (G.human[s] ? [1.15, 1, .9][G.diff] : [.9, 1, 1.1][G.diff]) * S.adj(s, 'men') * Math.max(0, Math.min(1, (lim - S.divs(s).length) / 80)); const c = rng.round(n * f * (G.box ? .3 : 1)); for (let i = 0; i < c; i++) { const u = spawn(s, k, str); if (u) names.push(u.n); } }
  for (const u of levy(s)) names.push(u.n);
  if (names.length) log('rein', s, `增援到达 ${names.length} 个单位：${names.slice(0, 6).join('、')}${names.length > 6 ? ' 等' : ''}`);
  for (const w of G.wd || []) if (w.t === G.turn && s === 0) for (const k of w.l) { const a = G.air.find(x => x.k === k); if (a) { G.air.splice(G.air.indexOf(a), 1); log('rein', 0, `${a.n}调往地中海战区`); continue; } const p = S.parseTok(k, 0, new Set(), ym()); const u = G.u.find(x => !x.dead && x.s === 0 && x.n === p.n); if (u && !u.iso) { log('rein', 0, `${u.n}调往西线`, u.h); removeUnit(u, 'wd'); } }
  goHome(s, removeUnit);
}
/** 要地告急：敌军逼近时就地组建守备部队（每城一次） */
const ALARM = { berlin: [0, 'vg44', 'vg44', 'vg44'], konigsberg: [0, 'vg44', 'vg44'], breslau: [0, 'vg44', 'vg44'], budapest: [0, 'vg44'], moscow: [1, 'sr41b', 'sr41b', 'sr41b'], leningrad: [1, 'sr41b', 'sr41b'], stalingrad: [1, 'sr41b', 'sr41b'], kiev: [1, 'sr41b'], odessa: [1, 'sr41b'] };
function alarm(s) {
  for (const k in ALARM) {
    const [sd, ...L] = ALARM[k], c = M.city[k]; if (sd !== s || !c || G.ev['al_' + k] || G.own[c.h] !== s || !S.active(c.h) || X.fdist[s][c.h] > 7 || (s === 1 ? ym() > '4212' : ym() < '4306')) continue;
    G.ev['al_' + k] = G.turn; let n = 0;
    for (const t of L) { const h = S.findSpot(c.h, s, TOE[t].sz, 3); if (h < 0) break; const no = 700 + rng.i(280); const u = S.mkUnit({ t, c: s ? 'S' : 'G', n: s ? `${c.n}民兵第${++n}师` : `${c.n}要塞第${++n}师`, ab: String(no), g: 0 }, s, nearHQ(s, c.h)?.id || 0, .8, s ? 24 : 38); G.u.push(u); X.byId.set(u.id, u); place(u, h); }
    G.fort[c.h] = Math.min(4, G.fort[c.h] + 1.5); if (n) log('event', s, `${c.n}告急，就地组建${n}个守备师，城防得到加强`, c.h);
  }
}
function buildArrive(r) { const T = TOE[r.toe]; if (r.re && G.u.some(u => !u.dead && u.s === r.s && u.n === r.n)) return null; const p = { t: r.toe, c: r.c, n: r.n, ab: r.ab, g: r.g || 0 }; const u = S.mkUnit(p, r.s, 0, .3, r.s ? 28 : 50, r.eq ? 0 : .15); if (r.eq) for (const e in r.eq) u.el[e] = r.eq[e]; const h = railTown(r.s, r.at ?? -1); if (h < 0) return null; const q = neediestHQ(r.s, r.c); u.hq = q?.id || 0; u.st = 1; G.u.push(u); X.byId.set(u.id, u); place(u, h); return u; }

// ---------- 事件 ----------
function quitNation(c, msg) { for (const u of G.u) if (!u.dead && u.c === c && u.s === 0) removeUnit(u, 'quit'); // 玩家可能把德军部队编在盟军司令部下面，司令部退出后转给还在的上级
  for (const u of G.u) if (!u.dead && u.s === 0 && u.hq) { let q = S.U(u.hq), n = 0; if (!q?.dead) continue; while (q?.dead && n++ < 6) q = q.hq ? S.U(q.hq) : null; if (!q || q.dead) q = u.t === 'hq' ? null : neediestHQ(0, u.c); u.hq = q?.id || 0; } S.countSubs(); log('event', 1, msg); }
function events() {
  const y = ym(), own = k => G.own[M.city[k].h];
  if (G.box) return;
  if (!G.ev.rom && y >= '4303' && (own('bucharest') === 1 || (own('iasi') === 1 && own('kishinev') === 1 && (own('galati') === 1 || y >= '4408')))) {
    G.ev.rom = G.turn; quitNation('R', '罗马尼亚倒戈，退出轴心国阵营'); const i = G.air.findIndex(a => a.k === 'RAF'); if (i >= 0) G.air.splice(i, 1);
    for (let h = 0; h < M.N; h++) if ((M.cty[h] === 'R' || M.cty[h] === 'B') && G.own[h] === 0 && !S.at(h).length && !X.zoc[0][h] && rng.p(M.cty[h] === 'B' ? 1 : .6)) { G.own[h] = 1; if (M.rail[h]) G.rail[h] = Math.max(G.rail[h], .5); }
  }
  if (!G.ev.fin && ((y >= '4409' && own('vyborg') === 1) || (y >= '4403' && own('narva') === 1 && own('vyborg') === 1) || (y >= '4409' && own('tallinn') === 1) || (y >= '4410' && own('leningrad') === 1))) { G.ev.fin = G.turn; quitNation('F', '芬兰与苏联签订停战协定'); for (let h = 0; h < M.N; h++) if (M.cty[h] === 'F' && !S.at(h).some(u => u.s === 0)) G.own[h] = 1; }
  if (!G.ev.ita && (y >= '4309')) { G.ev.ita = G.turn; if (S.live(0).some(u => u.c === 'I')) quitNation('I', '意大利投降，剩余意军撤出东线'); }
  if (!G.ev.ita2 && y === '4303') { G.ev.ita2 = 1; if (S.live(0).some(u => u.c === 'I')) { quitNation('I', '意大利第8集团军残部撤回本土'); } }
  if (G.ev.finOn == null && G.date0 === '1941-06-22' && G.turn >= 2) { G.ev.finOn = 1; for (const u of G.u) if (u.c === 'F' && u.st === 3) setSt(u, 0); if (!G.box) log('event', 0, '芬兰参战，卡累利阿地峡爆发战斗'); }
  if (G.date0 <= '1941-10' && y === '4110' && !G.ev.lnf) { G.ev.lnf = 1; const q = G.u.find(u => u.k === 'NF' && !u.dead); if (q) q.n = '列宁格勒方面军'; }
}
export function evacuate(id, s = 1) { const c = M.city[id], q = G.city[id], P = G.pool[s]; if (G.own[c.h] !== s || q.ev >= 100 || q.evT === G.turn) return '无法疏散'; const cost = Math.ceil(c.ind * 2.2); if (P.railcap < cost) return '铁路运力不足'; if (!network(s).has(c.h)) return '城市已与铁路网断开'; P.railcap -= cost; q.evT = G.turn; q.ev = Math.min(100, (q.ev || 0) + 34); return null; }

const PART = new Set(TER.map((t, i) => ['lwood', 'hwood', 'swamp'].includes(t.k) ? i : -1).filter(i => i >= 0));
/** 游击队破坏敌后铁路；附近有驻军（尤其保安师）时多半失败 */
function partisans() {
  const y = ym(), k = (y < '4110' ? .4 : y < '4205' ? .9 : y < '4301' ? 1.8 : 3) * (G.box ? .3 : 1), D = X.fdist[0]; if (!D) return;
  const L = []; for (let i = 0; i < M.N; i++) if (M.rail[i] && G.own[i] === 0 && M.cty[i] === 'S' && G.rail[i] <= 0 && D[i] > 5 && D[i] < 900 && PART.has(M.ter[i]) && !M.cityAt.has(i)) L.push(i);
  if (L.length < 12) return; let hit = 0, foil = 0, h = -1;
  for (let i = rng.round(k); i > 0; i--) { const x = rng.pick(L); let g = 0; for (const j of within(x, 4)) for (const u of S.combatAt(j, 0)) g = Math.max(g, TOE[u.t].sym === 'sec' ? .85 : dist(j, x) <= 2 ? .5 : 0); if (rng.p(g)) { foil++; continue; } G.rail[x] = .9; hit++; h = x; }
  G.ev.pt = (G.ev.pt || 0) + hit; if (hit) log('event', 1, `游击队在敌后炸毁铁路 ${hit} 处${foil ? `，另有 ${foil} 处被驻军挫败` : ''}`, h);
}
/** 从已结束的战役继续打征服模式 */
export function continueConquest() {
  if (!G.over || (conq() && G.over.how !== 'peace')) return false; const T0 = G.T, s = G.side; G.mode = 'conq'; G.full = false; G.T = 9999; G.over = null; if (T0 < 9999) loadRein(Math.max(T0, G.turn)); if (!G.ev.p0) initConquest(); else G.ev.low = [0, 0];
  if (s === 1) { G.turn++; G.side = 0; if (G.S1) G.S1.surprise = 0; } else G.side = 1; return true;
}
export function makePeace() { G.over = { r: armistice(), t: G.turn, how: 'peace' }; }

// ---------- 胜利点 ----------
/** 战损加减分：双方人员损失之比与该剧本的通常水平相比，好一倍约加胜负线跨度的一半；开局样本少时影响小 */
export function lossVP() {
  const c = SCEN[G.sid]; if (conq() || G.full || !c.los) return 0; const [a, s] = c.los, k = .15, q = (G.loss[1].men / 1e3 + s * k) / (G.loss[0].men / 1e3 + a * k) / (s / a), w = c.lv[0] - c.lv[3];
  return Math.round(Math.max(-.5, Math.min(.5, Math.log2(q) * .5)) * w);
}
export function vp() { const g = SCEN[G.sid].goal; let a = 0, t = 0, L = []; for (const c of M.cities) { const v = g ? g[c.id] || 0 : c.vp; if (!v) continue; t += v; const o = G.own[c.h]; if (o === 0) a += v; L.push([c, v, o]); } const n = a, b = lossVP(); a = Math.max(0, Math.min(t, a + b)); return { a, s: t - a, t, L, n, b }; }
export const LVN = ['轴心国决定性胜利', '轴心国小胜', '平局', '苏联小胜', '苏联决定性胜利'];
/** 柏林陷落的结果；1945 年的剧本还要看攻克得多快 */
const byFall = c => { const t = G.city.berlin.t || G.turn, L = G.full ? c.ff : c.fall; return !L || t <= L[0] ? 4 : t <= L[1] ? 3 : 2; };
/** 完整战役打到最后、柏林仍在轴心国手里：苏军逼近到 100 公里内算平局，战线还在 550 公里外算轴心大胜 */
export const campEnd = () => { const b = M.city.berlin.h, d = X.front[1].reduce((a, h) => Math.min(a, dist(h, b)), 999); return { d, r: vp().a > 330 || d > 22 ? 0 : d > 4 ? 1 : 2 }; };
export function verdict(final) {
  if (conq()) return -1; const v = vp(), c = SCEN[G.sid];
  if (!final) { if (!G.box) { if (G.own[M.city.berlin.h] === 1 && G.turn > (G.city.berlin.t || 0) + 1 && (G.side === 1)) return byFall(c); if (G.own[M.city.moscow.h] === 0 && G.own[M.city.leningrad.h] === 0 && G.own[M.city.stalingrad.h] === 0) return 0; } if (G.box && c.goal) { const def = holder() === 0; if (!def && v.n >= v.t * .98) return 0; if (def && v.n <= v.t * .02) return 4; } return -1; }
  if (G.full) return G.own[M.city.berlin.h] === 1 ? byFall(c) : campEnd().r;
  if (c.fall && G.own[M.city.berlin.h] === 1) return byFall(c); for (let i = 0; i < 4; i++) if (v.a >= c.lv[i]) return i; return 4;
}
function snapshot() { const v = vp(); const g = s => { const d = S.divs(s); return { n: d.length, men: d.reduce((a, u) => a + S.men(u), 0), tk: d.reduce((a, u) => a + S.tanks(u), 0), cv: Math.round(d.reduce((a, u) => a + S.cv(u), 0)), air: G.air.filter(a => a.s === s).reduce((a, x) => a + x.w.reduce((p, w) => p + w.n, 0), 0), loss: Math.round(G.loss[s].men), ltk: Math.round(G.loss[s].tk) }; }; G.hist.push({ t: G.turn, v: v.a, ...(conq() ? { w: G.ev.w.map(Math.round) } : {}), wx: G.wx.slice(), a: g(0), b: g(1), ...week() }); }

// ---------- 回合 ----------
export function beginSide() {
  const s = G.side, R = { t: G.turn, s };
  if (s === 0) { weather(); }
  if (conq() && !G.ev.p0) initConquest();
  if (s === 0 || G.turn === 1) events();
  for (const u of S.live(s)) S.setRt(u, 0);
  S.countSubs(); if (G.turn > 1) weekly(s);
  fdist(0); fdist(1);
  const m0 = G.loss[s].men;
  if (!(G.turn === 1)) {
    if (s === 0) partisans(); production(s); R.rail = railPhase(s); reinforce(s); alarm(s); upgrades(s); R.sup = supplyPhase(s); escapeHQ(s); R.rep = replacements(s); airTurn(s, null); fdist(s);
  } else { network(s); if (s === 1) { R.sup = supplyPhase(s); R.rep = { men: 0, tk: 0 }; if (G.date0 === '1941-06-22') reinforce(s); } else { isoCheck(0); G.pool[0].railcap = 110; for (const [h, rd] of depots(0)) G.dep[0][h] = { st: 1500, p: 2, rd, in: 0, dem: 0 }; } }
  seaStep(s); choiceStep(s); forts(s); digStep(s); G.rec[s] = Object.fromEntries(Object.entries(G.rec[s]).map(([h, v]) => [h, v - 1]).filter(x => x[1] > 0));
  const w = G.wx;
  for (const u of S.live(s)) {
    if (u.t === 'hq') { u.mpm = u.mp = calcMP(u); continue; }
    const z = w[M.zone[u.h]], D = X.fdist[s][u.h];
    u.fat = Math.max(0, u.fat - (u.moved ? 14 : 24) * (.4 + .6 * (u.f ?? 1)) - (u.st === 1 ? 10 : 0));
    if (z === 4) { u.fat = Math.min(100, u.fat + (u.s === 0 && u.c !== 'F' && ym() <= '4203' ? 13 * S.mod(0, 'cold') : 5)); if (u.s === 0 && u.c !== 'F' && ym() <= '4203' && G.turn > 1) attrit(u, (M.cityAt.get(u.h)?.pop ? .004 : .009) * S.mod(0, 'cold'), 0, 1.4); }
    const nm = S.natMor(u.c) + (u.g ? 9 : 0) + (TOE[u.t].sym === 'arm' && s === 0 ? 5 : 0); if (u.mor < nm && u.sup > 30) u.mor = Math.min(nm, u.mor + (u.st === 1 || D > 2 ? 2 : .7)); else if (u.mor > nm + 8 && rng.p(.25)) u.mor--;
    const tr = s ? (ym() < '4301' ? 42 : 52) : 66; if (u.exp < tr && !u.moved) u.exp += u.st === 1 ? 1.4 : .6;
    if (u.st === 2) { if (S.leadRoll(u, 'mor') || rng.p(.35)) { setSt(u, 1); } }
    else if (u.st === 1 && !G.human[s] && S.pct(u) > .78) u.st = 0;
    if (s === 1 && u.w >= 9 && !u.g && ym() >= '4109' && ['sr41b', 'sr42', 'sr43'].includes(u.t) && rng.p(.25)) { u.g = 1; const n = 1 + G.u.reduce((a, v) => Math.max(a, v.s === 1 ? +(/^近卫第(\d+)步兵师$/.exec(v.n)?.[1] || 0) : 0), 0); const o = u.n; u.n = `近卫第${n}步兵师`; u.ab = String(n); u.mor += 8; honor(u, 'g', u.h); log('event', 1, `${o}获授近卫称号，改编为${u.n}`, u.h); }
    // 前线对峙消耗：炮击、狙击、巡逻与疾病
    if (X.zoc[1 - s][u.h] && G.turn > 1) attrit(u, (s ? (ym() < '4301' ? .015 : .014) : .0045) * (z === 4 ? 1.3 : 1) * (1 - .1 * Math.min(4, G.fort[u.h])), 0, .5);
    u.mpm = u.mp = calcMP(u); u.moved = 0;
  }
  if (G.human[s]) R.march = marchAll(s).go;
  R.lossAtt = Math.round(G.loss[s].men - m0); G.rpt = G.rpt || [null, null]; /* 双方累计损失：上次周报时与现在 */ R.L1 = G.loss.map(x => Math.round(x.men)); R.L0 = G.rpt[s] ? G.rpt[s].L1 : [0, 0]; G.rpt[s] = R;
  G.rs = rng.s;
  return R;
}
export function endSide() {
  const s = G.side; if (G.human[s]) duties(s); sweepControl(s); for (const u of S.live(s)) if (u.t !== 'hq') { const e = G.own[u.h]; if (e !== s) capture(u.h, s); }
  isoCheck(1 - s);
  const mid = verdict(false);
  if (s === 1 && conq()) { const r = conquestTick(); snapshot(); if (r >= 0) { G.over = { r, t: G.turn, how: r === 2 ? 'both' : 'fall' }; return; } }
  else if (s === 1) snapshot();
  if (s === 1) { if (mid >= 0) { G.over = { r: mid, t: G.turn }; return; } if (G.turn >= G.T) { fdist(1); G.over = { r: verdict(true), t: G.turn }; return; } G.turn++; S.trimDead(); G.side = 0; if (G.S1) G.S1.surprise = 0; } else { if (mid >= 0) { snapshot(); G.over = { r: mid, t: G.turn }; return; } G.side = 1; }
}
// ---------- 行政操作 ----------
export function buildUnit(s, toe, cost, at) { const P = G.pool[s]; if (P.ap < cost) return '行政点不足'; const T = TOE[toe]; let n = 400 + rng.i(500); if (T.sz !== 2 || T.lv === 'XXX' || T.lv === 'X' || T.lv === 'II') n = 100 + rng.i(180); P.ap -= cost; const eq = stocked(s, toe) ? takeTk(s, T.el) : undefined; const kind = T.n.replace(/^\d+(年\d+月)?型/, '').replace(/（.*?）/, ''); while (S.taken(s, `第${n}${kind}`)) n++; const name = `第${n}${kind}`; G.rein.push({ t: G.turn + 3, s, c: s ? 'S' : 'G', toe, n: name, ab: String(n), at, free: 1, ...(eq && { eq }) }); return null; }
export function changeLeader(hq, l) { const P = G.pool[hq.s], c = leaderCost(hq, l); if (P.ap < c) return '行政点不足'; P.ap -= c; const o = X.lead.get(hq.ld); if (o) o.hq = 0; if (l.hq) { const q = X.byId.get(l.hq); if (q) { q.ld = o?.id || 0; if (o) o.hq = q.id; } } hq.ld = l.id; l.hq = hq.id; return null; }
export const leaderCost = (hq, l) => { const o = X.lead.get(hq.ld); return Math.max(2, (o?.pol || 4) + hq.lv * 2 - 2 + (l.hq ? 4 : 0)); };
export function reassign(u, hq) { const P = G.pool[u.s], c = u.t === 'hq' ? 4 : 1; if (P.ap < c) return '行政点不足'; if (u.id === hq.id || S.chain(hq).includes(u)) return '不能隶属于自己的下级'; if (u.t === 'hq' && hq.lv <= u.lv) return '上级司令部级别过低'; P.ap -= c; u.hq = hq.id; S.countSubs(); return null; }
export function mergeCorps(us) { // 三个苏军步兵师合编为步兵军
  const [a] = us; if (us.length !== 3 || !us.every(u => u.s === 1 && ['sr42', 'sr43', 'sg43'].includes(u.t) && u.h === a.h)) return '需要同一格内三个步兵师'; if (ym() < '4211') return '1942年11月后才能合编步兵军'; const gd = us.filter(u => u.g).length >= 2; let n = 1 + rng.i(130); const nm = k => `${gd ? '近卫' : ''}第${k}步兵军`, has = new Set(G.u.filter(v => !v.dead && v.s === 1).map(v => v.n)); for (let i = 0; i < 200 && has.has(nm(n)); i++) n = n % 200 + 1; const u = { ...a, id: G.nid++, n: `${gd ? '近卫' : ''}第${n}步兵军`, ab: String(n), t: gd ? 'gc43' : 'rc43', g: gd ? 1 : 0, el: {} }; for (const v of us) for (const e in v.el) u.el[e] = (u.el[e] || 0) + v.el[e]; for (const k of ['mor', 'exp', 'fat', 'sup', 'fuel', 'amm']) u[k] = us.reduce((x, v) => x + v[k], 0) / 3; u.mp = Math.min(...us.map(v => v.mp)); const h = a.h; pool(u, us); us.forEach(v => removeUnit(v, 'merge')); u.h = -1; G.u.push(u); X.byId.set(u.id, u); place(u, h); return u;
}
export { SU, dist };
