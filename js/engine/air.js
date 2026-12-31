// 空军：航空队/空军集团军下辖机群，执行对地支援、侦察、压制机场、遮断铁路、轰炸、空运
import { M, dist, placeName, within } from './geo.js';
import { AIR, AIRPROD, ROLEN } from '../data/equip.js';
import * as S from './state.js';
import { G, X, rng, log } from './state.js';
import { mobMul } from './mob.js';
import { armyOf, isArmy } from './army.js';

export const airWx = z => [1, .85, .6, .7, .35][G.wx[z]];
const str = w => Math.max(0, w.n - w.dam) * (.4 + .6 * w.exp / 70) * Math.max(.1, 1 - w.fat / 100);
export const total = a => a.w.reduce((x, w) => x + w.n, 0);
const leadAir = a => { const l = X.lead.get(a.ld); return .85 + (l?.air || 4) * .04; };
export const MISSION = {
  recon: { n: '侦察', d: '提高目标周围 4 格内的敌情等级', r: ['r', 'f', 'b'] }, unit: { n: '打击部队', d: '杀伤并疲惫目标格内的敌军', r: ['t', 'b'] }, field: { n: '压制机场', d: '在地面摧毁敌机', r: ['b', 't', 'f'] },
  rail: { n: '遮断铁路', d: '破坏目标格铁路，切断补给', r: ['b', 't'] }, city: { n: '轰炸城市', d: '降低城市工业产出', r: ['b'] }, lift: { n: '空运补给', d: '向被围部队空投补给', r: ['x', 'b'] },
};
/** 长期任务 a.dir：{k:'army', id} 专门支援某个集团军；或 {k: 任务, h} 每周对 h 附近重复执行 */
const armyU = id => S.live(S.U(id)?.s ?? 0).filter(u => u.t !== 'hq' && armyOf(u)?.id === id);
export const STAND = ['rail', 'city', 'field', 'unit', 'lift'];
export function dirText(a) { const d = a.dir; if (!d) return ''; if (d.k === 'army') return `支援${S.U(d.id)?.n || '集团军'}`; return { rail: '遮断铁路', city: '轰炸城市', field: '压制机场', unit: '打击防线', lift: '空运补给' }[d.k] + `，${placeName(d.h)}`; }
/** 设定长期任务，返回错误说明或 null。r 为最远航程 */
export function setDir(a, d) {
  if (!d) { delete a.dir; return null; }
  if (d.k === 'army') { const q = S.U(d.id); if (!isArmy(q) || q.dead || q.s !== a.s) return '无效的集团军'; a.dir = { k: 'army', id: q.id }; a.auto = 1; a.gs = 1; return null; }
  if (!STAND.includes(d.k)) return '这种任务不能长期执行'; const h = d.h, W = a.w.filter(w => MISSION[d.k].r.includes(AIR[w.m].role)); if (!W.length) return '没有能执行这种任务的飞机'; if (dist(a.h, h) > Math.max(...W.map(w => AIR[w.m].rg))) return '目标超出航程';
  if (d.k === 'lift') { if (!S.combatAt(h, a.s).some(u => u.iso)) return '长期空运要选被围的友军'; } else if ('rail city'.includes(d.k) ? !dirT(a, { k: d.k, h }).length : G.own[h] === a.s) return { rail: '附近没有敌方铁路', city: '那里没有敌方工业城市' }[d.k] || '请选敌方控制区'; // 敌军和机场在不在，要飞过去才知道
  a.dir = { k: d.k, h }; a.auto = 1; return null;
}
/** 长期任务当前可打的目标，按优先顺序 */
function dirT(a, d) {
  const s = a.s, es = 1 - s, N = (r, f) => within(d.h, r).filter(f).sort((x, y) => dist(x, d.h) - dist(y, d.h));
  if (d.k === 'rail') return N(3, h => M.rail[h] && G.own[h] === es).sort((x, y) => (G.rail[x] > 0) - (G.rail[y] > 0));
  if (d.k === 'city') { const c = M.cityAt.get(d.h); return c?.ind && G.own[d.h] === es ? [d.h] : []; }
  if (d.k === 'field') return N(5, h => G.own[h] === es && G.air.some(b => b.s === es && b.h === h && total(b) > 0));
  if (d.k === 'unit') return N(3, h => S.combatAt(h, es).length).sort((x, y) => S.defCV(y, es) / (2 + dist(y, d.h)) - S.defCV(x, es) / (2 + dist(x, d.h)));
  return S.combatAt(d.h, s).some(u => u.iso) ? [d.h] : [];
}
/** 执行一支航空队的长期任务；目标消失时转回自主并返回 null */
function runDir(a, out) {
  const d = a.dir, end = why => { delete a.dir; log('air', a.s, `${a.n}的长期任务结束：${why}，已转回自主`, d.h ?? a.h); G.log.at(-1).keep = 1; return false; }, go = (k, h) => { const r = mission(a, k, h); if (!r.err) out.push(r); return !r.err; };
  if (d.k === 'army') { if (!S.U(d.id) || S.U(d.id).dead || !armyU(d.id).length) return end('支援的集团军已不存在'); return false; }
  const T = dirT(a, d); if (!T.length) return end(d.k === 'lift' ? '目标已经解围或失守' : '目标区已没有可打的目标');
  if (d.k !== 'lift') go('recon', T[0]); const cold = () => a.w.some(w => 'tb'.includes(AIR[w.m].role) && w.fat < 45);
  for (let i = 0; i < 2 && (d.k === 'lift' ? !i : cold()); i++) go(d.k, T[Math.min(i, T.length - 1)]); return true;
}
/** 截击：返回 {k 突防率, la, ld} */
function intercept(s, h, atkW, a) {
  const ds = 1 - s; let F = 0, E = 0; const L = [];
  for (const b of G.air) if (b.s === ds) for (const w of b.w) if (AIR[w.m].role === 'f' && dist(b.h, h) <= AIR[w.m].rg && w.fat < 80) { const n = str(w) * .4 * leadAir(b) * (1 - dist(b.h, h) / AIR[w.m].rg * .4); if (n > 1) { L.push([w, n]); F += n * AIR[w.m].a; } }
  for (const a2 of G.air) if (a2.s === s) for (const w of a2.w) if (AIR[w.m].role === 'f' && dist(a2.h, h) <= AIR[w.m].rg && w.fat < 80) { E += str(w) * .35 * AIR[w.m].a * leadAir(a2) * (a2 === a ? 1.3 : .6); }
  const tot = atkW.reduce((x, [w, n]) => x + n, 0) || 1; const cap = Math.min(F, tot * 7); const Ec = Math.min(E, F * 2.5 + 60);
  const r = cap / (Ec + tot * 2.2 + 1); let la = Math.min(tot * .22, cap * .011 * Math.min(1.6, r + .25) * rng.r(.7, 1.3)), ld = Math.min(F * .03, (Math.min(Ec, F * 1.5) * .010 + tot * .006) * rng.r(.7, 1.3));
  const lose = (W, k) => { let out = 0; const t = W.reduce((x, [w, n]) => x + n, 0) || 1; for (const [w, n] of W) { const x = Math.min(w.n, rng.round(k * n / t)); w.n -= x; w.dam = Math.min(w.n, w.dam + rng.round(x * .7)); out += x; } return out; };
  la = lose(atkW, la); if (!F) ld = 0; ld = lose(L, ld); for (const [w] of L) w.fat = Math.min(100, w.fat + 2.5);
  G.loss[s].air += la; G.loss[ds].air += ld; for (const a2 of G.air) if (a2.s === s) for (const w of a2.w) if (AIR[w.m].role === 'f' && dist(a2.h, h) <= AIR[w.m].rg) w.fat = Math.min(100, w.fat + (a2 === a ? 3 : 1));
  return { k: Math.max(.35, 1 - Math.min(.6, r * .4)), la, ld };
}
function pickW(a, h, roles, maxFat = 70) { const o = []; for (const w of a.w) { const T = AIR[w.m]; if (roles.includes(T.role) && dist(a.h, h) <= T.rg && w.fat < maxFat && w.n - w.dam > 3) o.push([w, str(w) * leadAir(a)]); } return o; }

/** 战斗中自动对地支援：返回 [攻方, 守方] {bomb, n, la, by} */
export function groundSupport(s, h, big = 1) {
  const out = [];
  for (const q of [s, 1 - s]) {
    let bomb = 0, n = 0, la = 0, ld = 0, by = [];
    // 专门支援某集团军的航空队只管它附近 3 格内的战斗，但会优先到场
    const near = a => a.dir?.k !== 'army' ? 0 : S.combatAt(h, q).some(u => armyOf(u)?.id === a.dir.id) || within(h, 3).some(j => S.combatAt(j, q).some(u => armyOf(u)?.id === a.dir.id)) ? 1 : -1;
    const L0 = G.air.filter(a => a.s === q && a.gs && S.active(a.h)).map(a => [a, dist(a.h, h)]).filter(x => x[1] <= 24 && (x[2] = near(x[0])) >= 0).sort((a, b) => b[2] - a[2] || a[1] - b[1]); const own = L0.filter(x => x[2]).length, L = L0.slice(0, own ? 3 : 2);
    for (const [a] of L) {
      const W = pickW(a, h, ['t', 'b'], 60).map(([w, v]) => [w, v * (q === s ? .22 : .12) * Math.min(1.4, .7 + big * .1)]); if (!W.length) continue;
      const I = intercept(q, h, W, a); la += I.la; ld += I.ld; for (const [w, v] of W) { bomb += v * AIR[w.m].b * I.k; n += v; w.fat = Math.min(100, w.fat + (q === s ? 5 : 3)); w.exp = Math.min(90, w.exp + .05); } by.push(a.n);
    }
    bomb *= airWx(M.zone[h]); bomb = Math.min(bomb, 420); out.push(n > 0 ? { bomb: Math.round(bomb), n: Math.round(n), la, ld, by } : null);
  }
  return out;
}
export function mission(a, type, h) {
  const MS = MISSION[type], W = pickW(a, h, MS.r, 75); if (!W.length) return { err: '没有可出动的机群（航程不足、疲劳过高或无此类飞机）' };
  if (type === 'recon') { const f = W.some(([w]) => AIR[w.m].role === 'r'); if (f) { for (let i = W.length - 1; i >= 0; i--) if (AIR[W[i][0].m].role !== 'r') W.splice(i, 1); } }
  if (type === 'field' && W.some(([w]) => AIR[w.m].role !== 'f')) for (let i = W.length - 1; i >= 0; i--) if (AIR[W[i][0].m].role === 'f') W.splice(i, 1);
  if (type === 'lift' && W.some(([w]) => AIR[w.m].role === 'x')) for (let i = W.length - 1; i >= 0; i--) if (AIR[W[i][0].m].role !== 'x') W.splice(i, 1);
  const s = a.s; for (const w of W) w[1] *= type === 'recon' ? .5 : .75;
  const sur = G.S1?.surprise && G.turn === 1 && s === 0;
  const I = sur ? { k: 1, la: rng.i(3), ld: rng.i(8) } : intercept(s, h, W, a); if (sur) { G.loss[0].air += I.la; W[0][0].n -= Math.min(W[0][0].n, I.la); }
  const n = W.reduce((x, y) => x + y[1], 0), bomb = W.reduce((x, [w, v]) => x + v * AIR[w.m].b, 0) * I.k * airWx(M.zone[h]);
  for (const [w] of W) { w.fat = Math.min(100, w.fat + (type === 'recon' ? 10 : 16)); w.exp = Math.min(90, w.exp + .2); }
  const R = { type, n: MS.n, by: a.n, h, pl: placeName(h), sorties: Math.round(n), la: I.la, ld: I.ld, tx: '' };
  if (type === 'recon') { const p = Math.min(1, .45 + n / 60); X.rec = X.rec || [{}, {}]; let c = 0; for (const j of within(h, 4)) if (rng.p(p)) { G.rec[s][j] = Math.max(G.rec[s][j] || 0, 2 + rng.i(3)); if (S.combatAt(j, 1 - s).length) c++; } R.tx = `侦察到 ${c} 处敌军集结`; }
  else if (type === 'unit') { const T = S.combatAt(h, 1 - s); let m = 0; for (const u of T) { const f = Math.min(.05, bomb / Math.max(1, T.length) * .00011 / (1 + G.fort[h] * .3)); for (const e in u.el) { const x = Math.min(u.el[e], rng.round(u.el[e] * f)); if (x) { u.el[e] -= x; const E = { [e]: x }; m += lossRef(u.s, E); } } u.fat = Math.min(100, u.fat + Math.min(22, bomb / T.length * .05)); u.mp = Math.max(0, u.mp - 2); } R.tx = T.length ? `杀伤约 ${Math.round(m / 10) * 10} 人，目标疲劳上升` : '目标格没有敌军'; }
  else if (type === 'field') { let k = 0, dm = 0; for (const b of G.air) if (b.s !== s && b.h === h) { const t = total(b); for (const w of b.w) { const p = Math.min(sur ? .32 : .05, bomb / Math.max(60, t) * (sur ? .085 : .012)); const x = Math.min(w.n, rng.round(w.n * p * rng.r(.7, 1.3))); w.n -= x; k += x; const y = Math.min(w.n - w.dam, rng.round(x * .9)); if (y > 0) { w.dam += y; dm += y; } w.fat = Math.min(100, w.fat + 8); } } G.loss[1 - s].air += k; R.kill = k; R.tx = k || dm ? `地面击毁 ${k} 架，击伤 ${dm} 架` : '目标没有敌机场'; }
  else if (type === 'rail') { if (M.rail[h] && G.own[h] !== s) { const p = Math.min(.9, bomb / 260); let k = 0; for (const j of [h, ...within(h, 1)]) if (M.rail[j] && G.own[j] !== s && rng.p(j === h ? p : p * .35)) { G.rail[j] = Math.max(G.rail[j], .35 + rng.f() * .4); k++; } R.tx = k ? `炸断 ${k} 段铁路` : '铁路受轻伤，很快修复'; } else R.tx = '目标没有敌方铁路'; }
  else if (type === 'city') { const c = M.cityAt.get(h); if (c && c.ind) { const x = Math.min(12, bomb / 90 * rng.r(.6, 1.4)); G.city[c.id].d = Math.min(100, G.city[c.id].d + x); R.tx = `${c.n}工业受损 ${x.toFixed(1)}%`; } else R.tx = '目标没有工业'; }
  else if (type === 'lift') { const T = S.combatAt(h, s); const each = T.length ? Math.min(14, bomb / T.length * .30) : 0; // 空投只够勉强维持
    for (const u of T) { u.sup = Math.min(100, u.sup + each); u.fuel = Math.min(100, u.fuel + each); u.amm = Math.min(100, u.amm + each); } R.tx = T.length ? `向 ${T.length} 个单位空投补给（各 +${Math.round(each)}%）` : '目标格没有友军'; }
  if (a.s === s) log('air', s, `${a.n}${MS.n}${R.pl}：${R.tx}${I.la + I.ld ? `；空战损失 ${I.la}，击落 ${I.ld}` : ''}`, h);
  return R;
}
let lossRef = () => 0; export const bindLoss = f => { lossRef = f; };
/** 自动航空任务（AI 或玩家委托） */
export function autoAir(s, maxPer = 2) {
  const out = []; const front = X.front?.[s] || S.frontHexes(s); if (!front.length) return out;
  const sur = G.S1?.surprise && G.turn === 1 && s === 0;
  for (const a of G.air) {
    if (a.s !== s || !a.auto) continue;
    if (sur) { for (let i = 0; i < 4; i++) { const T = G.air.filter(b => b.s !== s && dist(a.h, b.h) <= 26).sort((x, y) => total(y) / (1 + dist(a.h, y.h) * .04) - total(x) / (1 + dist(a.h, x.h) * .04))[i % 2]; if (!T) break; for (const w of a.w) w.fat *= .55; const r = mission(a, 'field', T.h); if (!r.err) out.push(r); } for (const w of a.w) w.fat *= .4; continue; }
    if (a.dir && runDir(a, out)) continue;
    let k = 0;
    const iso = S.divs(s).filter(u => u.iso && dist(u.h, a.h) <= 34).sort((x, y) => S.cv(y, 'd') - S.cv(x, 'd'))[0]; if (iso) { const r = mission(a, 'lift', iso.h); if (!r.err) out.push(r); }
    const mineU = a.dir ? new Set(armyU(a.dir.id).flatMap(u => [u.h, ...within(u.h, 2)])) : null; let near = front.map(h => [h, dist(h, a.h)]).filter(x => x[1] <= 20); if (mineU) near = near.filter(x => mineU.has(x[0])); if (!near.length) continue;
    const c = near[rng.i(near.length)][0]; const rr = mission(a, 'recon', c); if (!rr.err) { out.push(rr); }
    const bom = a.w.filter(w => 'tb'.includes(AIR[w.m].role) && w.fat < 25).reduce((x, w) => x + w.n - w.dam, 0); if (bom < 40 || k >= maxPer) continue;
    const t = []; for (const [h] of near) for (let d = 0; d < 6; d++) { const j = M.nb[h * 6 + d]; if (j >= 0 && G.own[j] !== s) { const v = S.defCV(j, 1 - s); if (v > 2) { let at = 0; for (let q = 0; q < 6; q++) { const o = M.nb[j * 6 + q]; if (o >= 0) for (const u of S.combatAt(o, s)) at += S.cv(u, 'a') * (u.fat < 45 ? 1 : .4); } t.push([Math.min(v, 12) + Math.min(14, at * .8) + (M.cityAt.has(j) ? 2 : 0) + rng.f() * 3, j]); } } // 优先打击我军正要进攻的地段
      } t.sort((x, y) => y[0] - x[0]);
    const T = G.air.find(b => b.s !== s && dist(a.h, b.h) <= 18 && total(b) > 80);
    const rl = rng.p(.16) ? near.flatMap(([h]) => within(h, 5)).filter(j => M.rail[j] && G.own[j] !== s && G.rail[j] <= 0 && (X.fdist?.[1 - s]?.[j] ?? 0) >= 2 && dist(a.h, j) <= 22) : [];
    const r = T && rng.p(.35) ? mission(a, 'field', T.h) : rl.length ? mission(a, 'rail', rng.pick(rl)) : t.length ? mission(a, 'unit', t[0][1]) : null; if (r && !r.err) out.push(r);
  }
  return out;
}
/** 前线航空兵的规模上限：逐年扩充 */
const LIMIT = [y => 3800, y => y < '4301' ? 8000 : y < '4401' ? 9500 : y < '4501' ? 11000 : 12500], SPARE = 600;
/** 每周的飞行事故与机体损耗：新手多的部队损耗大，雨雪天飞得少 */
const wear = w => .05 * (1 - w.exp / 100);
const making = (s, m, y) => AIRPROD[s].some(z => z[0] === m && S.inYm(z[1], z[2], y));
/** 基地转场与每回合恢复、补充 */
export function airTurn(s, distF) {
  const y = S.ym(), P = G.pool[s], cap = indCap(s);
  for (const [m, a, b, r, ] of AIRPROD[s]) if (S.inYm(a, b, y)) P.air[m] = (P.air[m] || 0) + r * 7 / 30.4 * cap * mobMul(s, 'air') * (G.box ? .3 : 1);
  const best = {}; for (const [m, a, b, r] of AIRPROD[s]) if (S.inYm(a, b, y) && (P.air[m] || 0) > 25) { const q = AIR[m].role; if (!best[q] || AIR[m].a + AIR[m].b > AIR[best[q]].a + AIR[best[q]].b) best[q] = m; }
  for (const a of G.air) {
    if (a.s !== s) continue; a.mv = 0;
    for (const w of a.w) {
      const T = AIR[w.m]; w.fat = Math.max(0, w.fat * .45 - 4); const fx = rng.round(w.dam * .5); w.dam -= fx;
      if (!G.box && G.turn > 1) { const x = Math.min(w.n, rng.round(w.n * wear(w))); w.n -= x; w.dam = Math.min(w.dam, w.n); G.loss[s].air += x; }
      w.full = Math.max(w.full || w.n, 30); let need = Math.round((w.full - w.n) * .22);
      if (need > 0) { const x = Math.min(need, Math.floor(P.air[w.m] || 0)); w.n += x; P.air[w.m] = (P.air[w.m] || 0) - x; if (x) w.exp = (w.exp * (w.n - x) + (s ? 38 : y < '4301' ? 62 : 48) * x) / w.n; }
      const bm = best[T.role]; if (bm && bm !== w.m && AIR[bm].a + AIR[bm].b > T.a + T.b + .4 && !making(s, w.m, y) && P.air[bm] > 30 && (w.n < w.full * .8 || P.air[bm] >= w.full)) { P.air[w.m] = (P.air[w.m] || 0) + w.n; const n = Math.min(w.full, Math.floor(P.air[bm])); w.m = bm; w.n = n; w.dam = 0; P.air[bm] -= n; }
    }
    for (let i = a.w.length - 1; i > 0; i--) { const w = a.w[i], q = a.w.findIndex(z => z.m === w.m); if (q < i) { const z = a.w[q], n = z.n + w.n; if (n) { z.exp = (z.exp * z.n + w.exp * w.n) / n; z.fat = (z.fat * z.n + w.fat * w.n) / n; } z.n = n; z.dam += w.dam; z.full = (z.full || z.n) + (w.full || w.n); a.w.splice(i, 1); } } // 换装后机型相同的机群合并
    if (a.auto) relocate(a, distF);
  }
  // 富余飞机补建机群
  if (S.ym() > '4108' && !G.box && G.air.reduce((n, a) => n + (a.s === s ? total(a) : 0), 0) < LIMIT[s](y)) for (const m in P.air) if (P.air[m] > 90 && AIR[m] && (!s || making(s, m, y))) { const c = G.air.filter(a => a.s === s && (a.w.length < 9 || a.w.some(z => z.m === m)) && total(a) < 1500 && !['RAF', 'VPV'].includes(a.k)).sort((a, b) => total(a) - total(b))[0]; if (c) { const w = c.w.find(z => z.m === m); if (w) { w.n += 40; w.full = Math.max(w.full || 0, w.n); } else c.w.push({ m, n: 40, dam: 0, exp: s ? 40 : 58, fat: 0, full: 60 }); P.air[m] -= 40; } }
  // 备用飞机太多时，多出来的转给训练和后方部队
  if (!G.box) for (const m in P.air) if (P.air[m] > SPARE) P.air[m] -= (P.air[m] - SPARE) * (making(s, m, y) ? .06 : .15);
}
/** 集团军的中心位置 */
function center(id) { const L = armyU(id); if (!L.length) return -1; let b = -1, bs = 1e9; for (const u of L) { let t = 0; for (const v of L) t += dist(u.h, v.h); if (t < bs) { bs = t; b = u.h; } } return b; }
/** 长期任务的地点，没有则为 -1 */
export const dirAt = a => a.dir ? a.dir.h ?? center(a.dir.id) : -1;
export function relocate(a, df) {
  const s = a.s, D = df || X.fdist?.[s]; if (!D) return; const d = D[a.h];
  const c0 = dirAt(a); if (c0 >= 0) { if (d >= 3 && dist(a.h, c0) <= 9) return; }
  else if (a.k === 'VDA') { if (d >= 8) return; } else if (a.k === 'VPV' && d > 2) return; else if (d >= 3 && d <= 7) return;
  let b = -1, bs = -1e9; for (const c of M.cities) if (G.own[c.h] === s && S.active(c.h)) { const e = D[c.h]; if (e < 3 || e > 200) continue; const sc = -Math.abs(e - (a.k === 'VDA' ? 14 : 5)) * 1.5 - (c0 >= 0 ? dist(c.h, c0) * 2 : dist(c.h, a.h) * .5) + c.pop * .1 - G.air.filter(x => x !== a && x.h === c.h).length * 4; if (sc > bs) { bs = sc; b = c.h; } }
  if (b >= 0 && b !== a.h) { a.h = b; a.mv = 1; }
}
export function indCap(s) { // 工业完好度：被占城市只保留已疏散部分
  let a = 0, b = 0;
  for (const c of M.cities) { if (!c.ind || (M.cty[c.h] === 'S') !== (s === 1)) continue; b += c.ind; const q = G.city[c.id]; a += c.ind * (G.own[c.h] === s ? 1 - q.d / 100 : (q.ev || 0) / 100); }
  return b ? Math.min(1.1, .35 + .68 * a / b) : 1;
}
export { ROLEN };
