// 海运与登陆：港口之间运兵、从海上撤出孤军，以及在敌方海岸抢滩
import { M, TER, nbs, dist, within, placeName } from './geo.js';
import { TOE } from '../data/toe.js';
import * as S from './state.js';
import { G, X, log, place, rng, ym } from './state.js';
import { canStack, capture, railCost } from './move.js';
import { attrit } from './combat.js';
import { pocket } from './supply.js';
import { tookCity } from './deeds.js';

export const SEAS = ['波罗的海', '黑海'];
/** 登陆：每个单位的行政点、最远航程（格）、两次之间的周数、滩头能靠海运维持的周数、一次最多的堆叠点 */
export const LAP = 12, LR = 8, LCD = 4, BEACH = 6, LMAXP = 4;
let sm = null, smN = null;
/** 每个海洋格属于哪片海：0 不通航，1 波罗的海，2 黑海 */
function waters() {
  if (sm && smN === M.ter) return sm; sm = new Uint8Array(M.N); smN = M.ter; const near = (id, k) => { const f = [within(M.city[id].h, 2).find(j => M.ter[j] === 0)]; if (f[0] == null) return; sm[f[0]] = k; for (const x of f) for (const j of nbs(x)) if (M.ter[j] === 0 && !sm[j]) { sm[j] = k; f.push(j); } }; near('memel', 1); near('constanta', 2); return sm;
}
/** 港口通向哪片海，没有就是 0。河口港离海两格以内也算 */
export function portSea(h) { const c = M.cityAt.get(h); if (!c || !c.f.includes('p')) return 0; const W = waters(); for (const j of within(h, 2)) if (W[j]) return W[j]; return 0; }
const coast = h => { const W = waters(); for (const j of nbs(h)) if (W[j]) return W[j]; return 0; };
/** 1941 年 10 月起，到芬兰退出战争为止，苏联船队出不了芬兰湾：列宁格勒 200 公里以外的波罗的海港口既不能进也不能出 */
export const shut = (h, s) => s === 1 && !G.ev.fin && ym() >= '4110' && dist(h, M.city.leningrad.h) > LR && (portSea(h) || coast(h)) === 1;
/** 从 h 出海到各海洋格的航程 */
function sail(h, s, lim) {
  const W = waters(), k = portSea(h) || coast(h), D = new Map(); if (shut(h, s)) return D; if (k === 1 && s === 1 && !G.ev.fin) lim = Math.min(lim, 8); let f = within(h, 2).filter(j => W[j] === k); f.forEach(j => D.set(j, 1));
  for (let n = 2; n <= lim && f.length; n++) { const g = []; for (const x of f) for (const j of nbs(x)) if (W[j] === k && !D.has(j)) { D.set(j, n); g.push(j); } f = g; } return D;
}
/** 能上船的地方：通海的港口，或还在接收海运的滩头 */
export const dock = (h, s) => portSea(h) || (beaches(s).some(b => b.h === h) ? coast(h) : 0);
/** 每周运力（与铁路运力同一单位，一个满员步兵师约 15） */
export const seaCap = (s, k) => { const y = ym(); return k === 2 ? s ? 34 : y < '4404' ? 26 : 40 : s ? y < '4410' ? 16 : 32 : 48; };
const fleet = s => ((G.fl ||= [{}, {}])[s]);
export const seaLeft = (s, k) => { const q = fleet(s); return seaCap(s, k) - (q.t === G.turn ? q['u' + k] || 0 : 0); };
const use = (s, k, n) => { const q = fleet(s); if (q.t !== G.turn) { q.t = G.turn; delete q.u1; delete q.u2; } q['u' + k] = (q['u' + k] || 0) + n; };
/** 还要几周才能再次登陆 */
export const landWait = (s, k) => Math.max(0, (fleet(s)['l' + k] || 0) - G.turn);
const iced = h => M.zone[h] === 1 && G.wx[1] === 4;
const mobile = u => u.t !== 'hq' && TOE[u.t].mob !== 'mot';
/** 这些部队现在不能上船的原因，可以时返回 null */
export function boardWhy(us) {
  if (G.box) return '局部战役没有海运'; const s = us[0]?.s, h = us[0]?.h; if (!us.length || us.some(u => u.h !== h)) return '请选同一格的部队'; const k = dock(h, s); if (!k) return '只能从通海的港口或滩头上船'; if (shut(h, s)) return '芬兰退出战争以前，船队被封锁在芬兰湾里，到不了这里';
  if (us.some(u => u.st === 3 || TOE[u.t]?.stat)) return '这支部队不能上船'; if (iced(h)) return '海面封冻，船队无法出港'; if (us.some(u => u.t !== 'hq' && u.mp < u.mpm * .5)) return '剩余机动力不足一半，来不及装船'; if (seaLeft(s, k) < us.reduce((a, u) => a + railCost(u), 0)) return `${SEAS[k - 1]}船队本周运力不足（需 ${us.reduce((a, u) => a + railCost(u), 0)}，余 ${Math.floor(seaLeft(s, k))}）`; return null;
}
/** 能登陆的原因检查，不含目标 */
export function landWhy(us) {
  const e = boardWhy(us); if (e) return e; const s = us[0].s, k = portSea(us[0].h); if (!k) return '登陆要从港口出发'; if (us.some(u => !mobile(u))) return '只有步兵、骑兵一类的部队能抢滩'; if (us.reduce((a, u) => a + TOE[u.t].sz, 0) > LMAXP) return '一次最多两个师登陆'; if (us.some(u => u.sup < 40)) return '部队补给不足四成，不宜登陆';
  if (landWait(s, k)) return `船队正在整补，${landWait(s, k)} 周后才能再次登陆`; if (G.pool[s].ap < LAP * us.length) return `行政点不足，登陆需要 ${LAP * us.length} 点`; if (G.wx[M.zone[us[0].h]] === 4) return '风浪太大，本周不能登陆'; return null;
}
/** 能到的地方：格 -> {k: 'port' 运到港口 | 'land' 登陆, d 航程} */
export function seaReach(us) {
  const o = new Map(); if (boardWhy(us)) return o; const s = us[0].s, h0 = us[0].h, D = sail(h0, s, 60), can = !landWhy(us), W = waters();
  for (const c of M.cities) if (c.h !== h0 && G.own[c.h] === s && c.f.includes('p') && portSea(c.h) === dock(h0, s) && !iced(c.h) && canStack(c.h, us)) { const d = Math.min(...within(c.h, 2).map(j => D.get(j) ?? 99)); if (d < 99) o.set(c.h, { k: 'port', d }); }
  if (can) for (const [x, d] of D) if (d <= LR) for (const j of nbs(x)) if (S.passable(j) && G.own[j] !== s && !o.has(j) && !W[j] && canLand(s, j)) o.set(j, { k: 'land', d }); return o;
}
/** 大港有岸炮和守备队，不能从正面登陆；严重封冻的海岸也不行 */
const canLand = (s, h) => !((M.cityAt.get(h)?.pop || 0) >= 2) && !iced(h);
/** 登陆预计损失比例：基础、岸边敌军、工事和天气 */
export function landLoss(s, h, sees = () => true) {
  let n = 0; for (const j of nbs(h)) if (sees(j)) n += S.combatAt(j, 1 - s).length; return Math.min(.35, .04 + .035 * Math.min(5, n) + .02 * G.fort[h] + (M.cityAt.has(h) ? .03 : 0) + [0, .01, .03, .02, .05][G.wx[M.zone[h]]]);
}
/** 海运或登陆。返回 {err} 或 {k, from, cost, men} */
export function seaMove(us, h) {
  const e = boardWhy(us); if (e) return { err: e }; const s = us[0].s, k = dock(us[0].h, s), from = us[0].h, R = seaReach(us), t = R.get(h), cost = us.reduce((a, u) => a + railCost(u), 0);
  if (!t) return { err: G.own[h] === s ? '只能运到同一片海上的己方港口' : landWhy(us) || `登陆点要在海边、离港口 ${LR * 25} 公里航程以内，而且没有大港守备` };
  const hurt = f => { let m = 0; for (const u of us) { const a = S.men(u); attrit(u, f, 0, 1.5); m += a - S.men(u); u.fat = Math.min(100, u.fat + 12); u.moved = 1; } return m; };
  use(s, k, cost);
  if (t.k === 'port') { const m = hurt(X.zoc[1 - s][from] ? .03 : .006); for (const u of us) { place(u, h); u.mp = Math.floor(u.mp * .2); } return { k: 'port', from, cost, men: m }; }
  G.pool[s].ap -= LAP * us.length; fleet(s)['l' + k] = G.turn + LCD; const pl = placeName(h);
  if (S.enemyAt(h, s)) { const m = hurt(.18); for (const u of us) { u.mp = 0; u.mor = Math.max(20, u.mor - 5); } log('event', s, `${us[0].n}在${pl}登陆遇到敌军据守，退回港口，损失 ${Math.round(m / 100) / 10} 千人`, h); return { k: 'fail', from, cost, men: m }; }
  const m = hurt(landLoss(s, h) * rng.r(.7, 1.3)); capture(h, s); tookCity(us, h); for (const u of us) { place(u, h); u.mp = Math.floor(u.mp * .3); u.fat = Math.min(100, u.fat + 15); }
  if (!portSea(h)) (G.bh ||= []).push({ h, s, to: G.turn + BEACH }); log('event', s, `${us[0].n}${us.length > 1 ? `等 ${us.length} 个单位` : ''}在${pl}登陆，损失 ${Math.round(m / 100) / 10} 千人`, h); return { k: 'land', from, cost, men: m };
}
/** 仍能接收海运的滩头 */
export const beaches = s => (G.bh || []).filter(b => b.s === s && b.to >= G.turn && G.own[b.h] === s && !iced(b.h));
/** 每周清理：过期、丢失的滩头除名；即将停止时提醒 */
export function seaStep(s) {
  if (!G.bh?.length) return; for (const b of beaches(s)) if (b.to - G.turn === 1) log('event', s, `${placeName(b.h)}滩头的海运只能再维持 1 周，尽快夺取港口或与主力会合`, b.h);
  G.bh = G.bh.filter(b => b.to >= G.turn && G.own[b.h] === b.s); if (!G.bh.length) delete G.bh;
}

/** 敌军舰队够得着、附近又没有守军的己方海边城市 */
export function exposed(s) {
  if (G.box) return []; const es = 1 - s, W = waters(), hit = new Set(); for (const c of M.cities) if (G.own[c.h] === es && portSea(c.h) && !iced(c.h)) for (const [x, d] of sail(c.h, es, LR)) if (d <= LR) for (const j of nbs(x)) if (!W[j] && S.passable(j) && G.own[j] === s && canLand(es, j)) hit.add(j);
  return hit.size ? M.cities.filter(c => G.own[c.h] === s && portSea(c.h) && (c.vp >= 2 || c.pop >= 1) && within(c.h, 1).some(j => hit.has(j)) && !within(c.h, 1).some(j => S.combatAt(j, s).length)).sort((a, b) => b.vp - a.vp) : [];
}

// ---------- 电脑 ----------
const SOFT = u => mobile(u) && !TOE[u.t].stat && u.st < 2 && !u.iso && S.pct(u) > .6 && u.sup >= 50;
/** 值得登陆的海岸：敌后港口附近守备空虚、离我方战线不远。返回 [分数, 格] */
function coastTargets(s, k, from, pts) {
  const es = 1 - s, o = [], seen = new Set(), F = X.front[s];
  for (const [x, d] of sail(from, s, LR)) for (const h of nbs(x)) {
    if (seen.has(h) || !S.passable(h) || G.own[h] === s || S.enemyAt(h, s) || !canLand(s, h) || M.cty[h] === 'F') continue; seen.add(h);
    let foe = 0; for (const j of within(h, 3)) for (const u of S.combatAt(j, es)) foe += S.cv(u, 'a') / (1 + dist(j, h)); if (foe > 4) continue; let fd = 99; for (const f of F) { fd = Math.min(fd, dist(f, h)); if (fd < 3) break; } if (fd < 3 || fd > 9) continue;
    let v = 0; for (const j of within(h, 2)) { const c = M.cityAt.get(j); if (c && G.own[j] !== s) v += (c.f.includes('p') ? 3 : 0) + Math.min(8, pts(c)) * .6; if (M.rail[j] && G.own[j] !== s) v += .3; } o.push([v - foe * 1.2 - d * .1 - (fd - 3) * .3 - TER[M.ter[h]].def * .3, h]);
  }
  return o.sort((a, b) => b[0] - a[0]);
}
/** 电脑每周考虑：把上周备好的部队送上岸；准备下一次；从守不住的孤港撤兵 */
export function* aiSea(s, { good, pts, foeA, rail, W }) {
  if (G.box || G.turn < 3) return; const P = G.pool[s];
  for (const u of S.divs(s)) if (u.sl && (u.sl.t < G.turn - 1 || !portSea(u.h))) delete u.sl;
  for (const k of [2, 1]) {
    const U = S.divs(s).filter(u => u.sl?.k === k); if (U.length) { const us = U.filter(u => u.h === U[0].h); for (const u of U) delete u.sl; while (us.length > 1 && landWhy(us)) us.pop(); if (landWhy(us)) continue; const t = coastTargets(s, k, us[0].h, pts)[0]; if (!t || t[0] < W.sea) continue; const f = us[0].h, r = seaMove(us, t[1]); if (r.k === 'land') yield { k: 'sea', u: us[0], f, to: t[1] }; continue; }
    if (landWait(s, k) || P.ap < LAP * 2 + 25 || G.wx[k === 1 ? 1 : 4] === 2 || G.wx[k === 1 ? 1 : 4] === 4 || !rng.p(.35)) continue; let b = null;
    for (const c of M.cities) if (G.own[c.h] === s && portSea(c.h) === k && !iced(c.h) && !X.zoc[1 - s][c.h]) { const t = coastTargets(s, k, c.h, pts)[0]; if (t && t[0] >= W.sea && (!b || t[0] > b[0])) b = [t[0], c.h]; } if (!b) continue;
    const L = S.divs(s).filter(u => SOFT(u) && good(u) && u.fat < 45 && TOE[u.t].sz === 2 && (X.fdist[s][u.h] >= 2 || S.combatAt(u.h, s).length > 1)).sort((a, c) => dist(a.h, b[1]) - dist(c.h, b[1]) - (S.cv(a, 'a') - S.cv(c, 'a')) * 2); let n = 0;
    for (const u of L.slice(0, 12)) { if (n >= 2) break; const f = u.h; if (f !== b[1]) { if (!rail(u, b[1])) continue; yield { k: 'rail', u, f, to: b[1] }; } u.sl = { k, t: G.turn }; n++; }
  }
  if (!W.evac) return;
  const home = function* (u) { const R = seaReach([u]); let b = -1, bv = -1e9; for (const [h, q] of R) if (q.k === 'port' && !G.sg?.[M.cityAt.get(h).id] && X.fdist[s][h] >= 2) { const v = -q.d - X.fdist[s][h] * .1; if (v > bv) { bv = v; b = h; } } const f = u.h; if (b >= 0 && !seaMove([u], b).err) yield { k: 'sea', u, f, to: b }; };
  // 滩头快断供了还没拿到港口：撤回来
  for (const b of beaches(s)) if (b.to - G.turn <= 1 && pocket(b.h, s)) for (const u of S.combatAt(b.h, s).slice()) yield* home(u);
  for (const c of M.cities) {
    const k = G.own[c.h] === s && (G.sg?.[c.id] || 0) >= 2 ? portSea(c.h) : 0; if (!k || iced(c.h) || pts(c) >= 8) continue; const L = S.combatAt(c.h, s).filter(u => u.st < 2 && !TOE[u.t].stat && !u.sl).sort((a, b) => S.cv(b) - S.cv(a)); if (L.length < 2 || foeA[c.h] < W.evac * S.defCV(c.h, s)) continue;
    for (const u of L.slice(0, -1)) yield* home(u);
  }
}
