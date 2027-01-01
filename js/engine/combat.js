// 分段火力战斗：航空 -> 远程炮击 -> 支援火力 -> 直瞄 -> 突击，逐类装备结算
import { tally } from './review.js';
import { credit, heldCity } from './deeds.js';
import { M, TER, nbs, dist, dirTo, placeName } from './geo.js';
import { EQ, SU } from '../data/equip.js';
import { TOE } from '../data/toe.js';
import * as S from './state.js';
import { G, X, rng, at, combatAt, place, stackPts, STACK, passable, log, leaderOf, hqOf, leadRoll, cv, quality, removeUnit, setSt } from './state.js';
import { groundSupport } from './air.js';
import { capture } from './move.js';
import { prepMul, spend } from './army.js';
import { commit, LATE } from './reserve.js';

export const COST = { hasty: { foot: 4, cav: 4, mot: 6 }, delib: { foot: 8, cav: 8, mot: 15 } };
export const atkCost = (u, delib) => COST[delib ? 'delib' : 'hasty'][TOE[u.t].mob];
export const canAttack = (u, h, delib) => u.t !== 'hq' && u.st !== 2 && u.st !== 3 && !TOE[u.t].stat && dirTo(u.h, h) >= 0 && u.mp >= atkCost(u, delib) && !(u.c === 'F' && M.lat[h] < 60.25);
export function riverMul(u, h) { const r = M.riv[u.h * 6 + dirTo(u.h, h)], w = G.wx[M.zone[h]]; return !r || w === 4 || (w === 3 && r === 1) ? 1 : r === 1 ? .85 : .62; }
/** 加强炮火准备要花的军备：按参战部队的火炮和迫击炮计 */
export const barCost = us => Math.round(us.reduce((t, u) => { for (const e in u.el) if (EQ[e].r >= 2 && (EQ[e].cat === 'art' || EQ[e].cat === 'hw')) t += u.el[e] * EQ[e].c; return t; }, 0) / 4) * 10;
const wxAtk = () => 1;
/** 预估：返回双方战斗值与比率（不含随机与支援） */
export function estimate(us, h, delib) {
  const s = us[0].s, w = G.wx[M.zone[h]];
  const a = us.reduce((x, u) => x + cv(u, 'a') * riverMul(u, h), 0) * S.coord(s) * prepMul(us) * (delib ? 1 : .72) * [1, .95, .72, .95, .85][w];
  const d = Math.max(.05, S.defCV(h, 1 - s));
  return { a, d, r: a / d };
}
function side(us, atk, h) {
  const L = [];
  for (const u of us) { const q = quality(u) * (1 - .4 * u.fat / 100) * (.3 + .7 * Math.min(1, u.amm / 40)); for (const e in u.el) if (u.el[e] > 0) L.push({ u, e, E: EQ[e], n: u.el[e], n0: u.el[e], dis: 0, dead: 0, q }); }
  return L;
}
const W = E => E.cat === 'sup' ? .35 : E.cat === 'tk' || E.cat === 'ac' ? 1 : E.cat === 'art' ? .5 : 1;
function fire(A, D, rd, cover, k, atkSide, extra) {
  let sf = extra?.sf || 0, hf = extra?.hf || 0, ph = (extra?.hf || 0) * 6;
  for (const x of A) {
    const E = x.E; let m = 0;
    if (rd === 3) m = E.r === 3 ? 1 : 0; else if (rd === 2) m = E.r === 3 ? .6 : E.r === 2 ? 1 : 0; else if (rd === 1) m = E.r === 1 ? 1 : E.r === 2 ? .7 : E.r === 0 ? .3 : .25; else m = E.cat === 'inf' || E.cat === 'eng' || E.cat === 'cav' ? 1.2 : E.cat === 'tk' || E.cat === 'ac' ? .9 : E.r === 1 ? .5 : 0;
    if (!m) continue; const n = Math.max(0, x.n - x.dis);
    sf += n * E.sa * x.q * m; if (E.at) { const v = n * E.at * x.q * m; hf += v; ph += v * E.pen; }
  }
  const pen = hf ? ph / hf : 0; let ts = 0, th = 0;
  for (const x of D) { const n = Math.max(0, x.n - x.dis); if (EQ[x.e].arm > 0.5) th += n; else ts += n * W(x.E); }
  const j = rng.r(.75, 1.25);
  if (ts > 0) { const hits = ts * .5 * (1 - Math.exp(-sf * k * j / cover / ts / .5)); const f = hits / ts; for (const x of D) if (x.E.arm <= .5) { const n = Math.max(0, x.n - x.dis) * W(x.E) * f; const d = Math.min(x.n, n * (rd === 0 ? .17 : .12)); x.dead += d; x.n -= d; x.dis = Math.min(x.n, x.dis + n * .85); } }
  if (th > 0) { const f = .5 * (1 - Math.exp(-(hf * .055 + sf * .004) * j / Math.sqrt(cover) / th / .5)); for (const x of D) if (x.E.arm > .5) { const p = Math.max(.04, Math.min(.92, .5 * Math.pow(Math.max(1, pen) / x.E.arm, 1.3))); const n = Math.max(0, x.n - x.dis) * f * p; const d = Math.min(x.n, n * .42); x.dead += d; x.n -= d; x.dis = Math.min(x.n, x.dis + n * .58); } }
}
function commitSU(us, atk) {
  const s = us[0].s, o = {}, seen = new Set();
  for (const u of us) { let q = hqOf(u), n = 0; while (q && n++ < 2) { if (!seen.has(q.id) && q.su && q.h >= 0 && dist(q.h, u.h) <= S.cmdRange(q)) { seen.add(q.id); for (const k in q.su) { let c = 0; for (let i = 0; i < q.su[k]; i++) if ((o[k] || 0) + c < 3 && leadRoll(q, 'ini')) c++; if (c) { o[k] = (o[k] || 0) + c; (o._ = o._ || []).push([q, k, c]); } } } q = hqOf(q); } }
  return o;
}
const elBrief = L => { const o = {}; for (const x of L) { const t = o[x.e] || (o[x.e] = [0, 0, 0]); t[0] += x.n0; t[1] += x.dis; t[2] += x.dead; } for (const k in o) o[k] = o[k].map(v => Math.round(v)); return o; };
const tot = L => { let men = 0, gun = 0, tk = 0; for (const x of L) { men += x.dead * x.E.men + (x.E.cat === 'tk' ? 0 : 0); if (x.E.cat === 'tk') tk += x.dead; else if (x.E.cat === 'art' || x.E.cat === 'at' || x.E.cat === 'hw' && x.e !== 'mg') gun += x.dead; } return { men: Math.round(men), gun: Math.round(gun), tk: Math.round(tk) }; };
const tot0 = L => { let men = 0, gun = 0, tk = 0; for (const x of L) { men += x.n0 * x.E.men; if (x.E.cat === 'tk') tk += x.n0; else if (x.E.cat === 'art' || x.E.cat === 'at' || x.E.cat === 'hw' && x.e !== 'mg') gun += x.n0; } return { men: Math.round(men), gun: Math.round(gun), tk: Math.round(tk) }; };

export function bookLoss(s, el, frac, cap) { // 记入损失账；frac 为伤员可归队比例
  let m = 0; for (const e in el) { const n = el[e]; if (n <= 0) continue; const E = EQ[e]; m += n * E.men; G.el[s][e] = (G.el[s][e] || 0) + n; if (E.cat === 'tk') G.loss[s].tk += n; else if (E.cat === 'art' || E.cat === 'at') G.loss[s].gun += n; }
  G.loss[s].men += m; if (cap) G.loss[s].cap += m; else G.pool[s].hosp += m * frac; return m;
}
/** 单位按比例损失（撤退、溃散、消耗） */
export function attrit(u, f, cap = 0, heavy = 1) { const l = {}; for (const e in u.el) { const E = EQ[e], x = Math.min(u.el[e], rng.round(u.el[e] * f * (E.cat === 'tk' || E.cat === 'art' || E.cat === 'at' ? heavy : 1))); if (x > 0) { u.el[e] -= x; l[e] = x; } } return bookLoss(u.s, l, .4, cap); }
/** 覆灭的师由残部与后送伤员在后方重建 */
export function cadre(u) { const y = S.ym(); if (G.box || u.t === 'hq' || !['G', 'S'].includes(u.c) || G.ev.gone?.[u.s]) return; if (!rng.p(u.s ? .25 : y < '4406' ? .9 : .5)) return; G.rein.push({ t: G.turn + (u.s ? 10 : 7) + rng.i(8), s: u.s, c: u.c, toe: S.upTOE(u.t, y), n: u.n, ab: u.ab, g: u.g, free: 1, re: 1 }); }
export function surrender(u, why = '投降') { cadre(u); const m = bookLoss(u.s, u.el, 0, 1); G.loss[u.s].div++; log('sur', u.s, `${u.n}${why}，损失${Math.round(m / 100) / 10}千人`, u.h); removeUnit(u, 'sur'); return m; }

export function retreatHex(u, from, atkH, avoid = new Set()) {
  const s = u.s; let b = -1, bs = -1e9; const mt = TOE[u.t].mob === 'mot';
  for (let d = 0; d < 6; d++) {
    const j = M.nb[u.h * 6 + d]; if (j < 0 || !passable(j) || avoid.has(j) || S.enemyAt(j, s) || stackPts(j) + TOE[u.t].sz > STACK) continue;
    if (TER[M.ter[j]].foot === undefined) continue;
    const z = X.zoc[1 - s][j], fr = combatAt(j, s).length;
    let sc = (G.own[j] === s ? 6 : 0) - (z && !fr ? 9 : z ? 2 : 0) + Math.min(...atkH.map(a => dist(a, j))) * 4 + (s ? 1 : -1) * (M.cx[j] - M.cx[u.h]) / 25 * 1.5 - (M.riv[u.h * 6 + d] === 2 ? 2 : 0) - (mt ? TER[M.ter[j]].mot * .3 : 0);
    // 倾向补给来源方向
    const dm = X.supd?.[s]; if (dm) sc += Math.max(-6, Math.min(6, ((dm[u.h] ?? 99) - (dm[j] ?? 99)) * .5));
    if (sc > bs) { bs = sc; b = j; }
  }
  return b < 0 ? null : { h: b, bad: X.zoc[1 - s][b] && !combatAt(b, s).length };
}

/** 把“战前估计”到“最终战力比”的变化拆成各因素的倍数（对进攻方而言），全部相乘等于总变化 */
function reasons({ a, d }, x, all) {
  const o = [], q = (p, r) => p > 0 && r > 0 ? p / r : 1, c = (i, j) => [q(a[i], a[j]), q(d[i], d[j])], add = (k, v) => { if (Math.abs(v - 1) > .004) o.push([k, +v.toFixed(3)]); }; let [u, v] = c(1, 0); add('ab', u); add('db', 1 / v); [u, v] = c(2, 1); add('al', u); add('dl', 1 / v); [u, v] = c(3, 2); add('as', u); v = d[6] ? q(d[2] + d[6], d[2]) : 1; add('rv', 1 / v); add('ds', 1 / q(d[3], d[2] * v)); [u, v] = c(4, 3); add('ld', u / v); [u, v] = c(5, 4); add('lk', u / v); for (const k in x) add(k, x[k]);
  add('oth', all / o.reduce((p, z) => p * z[1], 1)); return o;
}

/** 执行进攻，返回战报 */
export function attack(us, h, { delib = true, airOn = true, bar = false } = {}) {
  const s = us[0].s, ds = 1 - s, df = combatAt(h, ds); us = us.filter(u => canAttack(u, h, delib)); if (!us.length || !df.length) return null;
  const cap0 = G.loss[ds].cap, est = estimate(us, h, delib), w = G.wx[M.zone[h]];
  const rv = commit(h, ds, est.r), A = side(us, 1, h), D = side([...df, ...rv], 0, h);
  const cover = TER[M.ter[h]].def * (1 + G.fort[h] * .4), mods = [];
  const suA = commitSU(us, 1), suD = commitSU(df, 0);
  const addSU = (L, su) => { for (const k in su) if (k !== '_') { const T = SU[k], el = T.up && S.ym() >= T.up[1] ? { [T.up[0]]: 21 } : T.el; for (const e in el) L.push({ u: null, e, E: EQ[e], n: el[e] * su[k] * .85, n0: el[e] * su[k] * .85, dis: 0, dead: 0, q: s === 0 ? .9 : .65 }); } };
  addSU(A, suA); addSU(D, suD);
  let ga = null, gd = null;
  if (airOn && w !== 4) { [ga, gd] = groundSupport(s, h, us.length); }
  const a0 = tot0(A), d0 = tot0(D);
  if (ga?.bomb) fire([], D, 9, Math.sqrt(cover), .05, 1, { sf: ga.bomb * 1.9, hf: ga.bomb * .22 });
  if (gd?.bomb) fire([], A, 9, 1, .05, 0, { sf: gd.bomb * 1.7, hf: gd.bomb * .2 });
  for (const L of [A, D]) for (const x of L) x.nb = x.n - x.dis; // 轰炸后、交火前
  const bc = bar && delib ? barCost(us) : 0; bar = bc > 0 && G.pool[s].arm >= bc; if (bar) { G.pool[s].arm -= bc; mods.push('加强炮火准备'); }
  const K = delib ? .05 : .036, xa = 1.12;
  const eng = (suA.pio || 0) + (suA.sap || 0); const cv2 = Math.max(1, cover * (1 - Math.min(.25, eng * .08)));
  if (bar) for (const rd of [3, 2, 3, 2]) fire(A, D, rd, Math.max(1, cv2 * .7), K, 1); // 多打几轮远程和支援炮火，集中射击也更容易摧毁掩体
  for (const rd of delib ? [3, 2, 1, 0] : [2, 1, 0]) { fire(D, A, rd, xa, K * 16, 0); fire(A, D, rd, cv2, K, 1); }
  if (s === 1) { const k = S.ym() < '4406' ? 1.9 : 1.4; for (const x of A) { const d = Math.min(x.n, x.dead * (k - 1)); x.dead += d; x.n -= d; } } // 苏军强攻代价
  // 结算战斗值
  const fm = (L, k) => L.reduce((x, u) => x + S.frost(u, k), 0) / L.length, fz = { a: fm(us, 'a'), d: fm(df, 'd') }; // 支援部队和所支援的师旅一样受冻
  const why = { a: null, d: null }, eff = (L, k) => { const by = new Map(), b0 = new Map(), b1 = new Map(), c = [0, 0, 0, 0, 0, 0, 0]; for (const x of L) { const E = x.E, m = k === 'a' ? (E.cat === 'tk' ? 1.2 : E.cat === 'at' ? .5 : E.cat === 'inf' ? .9 : 1) : (E.cat === 'tk' ? .8 : E.cat === 'at' ? 1.4 : 1.05); by.set(x.u, (by.get(x.u) || 0) + Math.max(0, x.n - x.dis) * E.cv * m); b0.set(x.u, (b0.get(x.u) || 0) + x.n0 * E.cv * m); b1.set(x.u, (b1.get(x.u) || 0) + Math.max(0, x.nb) * E.cv * m); } let t = 0; for (const [u, v] of by) { const base = u ? quality(u) * (1 - .5 * u.fat / 100) * S.supF(u) : .7 * S.adj(k === 'a' ? s : ds, 'cv'); let q = v / S.CVK * base; if (u && k === 'a') { q *= riverMul(u, h); if (TOE[u.t].mob === 'mot') q *= .6 + .4 * Math.min(1, u.fuel / 40); } if (u && u.st === 2) q *= .3; q *= u ? S.frost(u, k) : fz[k]; const f = v > 0 ? q / v : 0; if (rv.includes(u)) { q *= LATE; c[6] += q; } else if (u) { c[0] += b0.get(u) * f; c[1] += b1.get(u) * f; c[2] += q; } c[3] += q; if (u) { const sk = TOE[u.t].mob === 'mot' ? 'mech' : 'inf'; if (leadRoll(u, sk)) q *= 1.2; if (leadRoll(u, 'ini')) q *= 1.1; } const z = q * rng.r(.85, 1.15); c[4] += q; c[5] += z; t += z; } why[k] = c; return t; };
  const pm = prepMul(us); spend(us, delib); let ca = eff(A, 'a') * S.coord(s) * pm * (delib ? 1 : .8) * [1, .95, .72, .95, .85][w], cd = eff(D, 'd') * S.terMul(h) * Math.max(1, S.fortMul(G.fort[h] - eng * .25));
  // 协同惩罚：跨集团军
  const arm = new Set(us.map(u => { let q = hqOf(u); while (q && q.lv < 2) q = hqOf(q); return q?.id; })); if (arm.size > 1) { ca *= s ? .85 : .93; mods.push('多集团军协同 ×' + (s ? .85 : .93)); }
  if (pm > 1.02) mods.push('战役准备 ×' + pm.toFixed(2));
  if (us.some(u => riverMul(u, h) < 1)) mods.push('强渡江河'); if (G.fort[h] >= 1) mods.push(`${Math.floor(G.fort[h])}级工事`); if (M.ter[h] > 1) mods.push(TER[M.ter[h]].n + '防御'); if (w) mods.push(['', '潮湿', '泥泞', '积雪', '严寒'][w]); { const f = us.reduce((x, u) => Math.min(x, S.frost(u, 'a')), 1), e = df.reduce((x, u) => Math.min(x, S.frost(u, 'd')), 1); if (f < 1) mods.push('首个冬季 攻方×' + f.toFixed(2)); if (e < 1) mods.push('首个冬季 守方×' + e.toFixed(2)); } if (G.S1?.surprise && G.turn === 1 && s === 0) { cd *= .6; mods.push('战略突然性 守方×0.6'); }
  if (df.every(u => u.iso)) { cd *= .75; mods.push('守军被围'); }
  const ex = arm.size > 1 ? s ? .85 : .93 : 1, ed = (G.S1?.surprise && G.turn === 1 && s === 0 ? .6 : 1) * (df.every(u => u.iso) ? .75 : 1);
  const ratio = ca / Math.max(.02, cd), win = ratio >= 2;
  const facts = reasons(why, { arm: ex, spec: 1 / ed, eng: S.fortMul(G.fort[h]) / Math.max(1, S.fortMul(G.fort[h] - eng * .25)), hasty: delib ? 1 : .8 / .72 }, ratio / Math.max(.01, est.r));
  // 写回损失
  const apply = (L, s) => { const by = new Map(); for (const x of L) if (x.u) { const l = by.get(x.u) || by.set(x.u, {}).get(x.u); const d = Math.min(x.u.el[x.e], rng.round(x.dead)); x.u.el[x.e] -= d; if (d) l[x.e] = d; } for (const [u, l] of by) bookLoss(s, l, .5); };
  apply(A, s); apply(D, ds);
  for (const [su, L] of [[suA, A], [suD, D]]) for (const [q, k, c] of su._ || []) for (let i = 0; i < c; i++) if (rng.p(.05)) { q.su[k]--; if (!q.su[k]) delete q.su[k]; }
  const rep = { id: G.nid++, t: G.turn, s, h, pl: placeName(h), delib, ...(bar ? { bar: bc } : {}), est: est.r, why: facts, ca: +ca.toFixed(1), cd: +cd.toFixed(1), r: +ratio.toFixed(2), win, mods, au: us.map(u => [u.id, u.n]), du: df.map(u => [u.id, u.n]), ...(rv.length ? { rv: rv.map(u => [u.id, u.n]) } : {}), aEl: elBrief(A), dEl: elBrief(D), a0, d0, aL: tot(A), dL: tot(D), suA: Object.entries(suA).filter(x => x[0] !== '_'), suD: Object.entries(suD).filter(x => x[0] !== '_'), ga, gd, ret: [], from: [...new Set(us.map(u => u.h))] };
  for (const u of us) { u.mp = Math.max(0, u.mp - atkCost(u, delib)); u.amm = Math.max(0, u.amm - (delib ? 16 : 9)); if (TOE[u.t].mob === 'mot') u.fuel = Math.max(0, u.fuel - 6); u.fat = Math.min(100, u.fat + (delib ? 10 : 7) * (s && S.ym() < '4406' ? 1.35 : 1)); u.moved = 1; }
  for (const u of [...df, ...rv]) { u.amm = Math.max(0, u.amm - 9); u.fat = Math.min(100, u.fat + 6); u.fought = G.turn; }
  for (const u of rv) { u.mp = Math.floor(u.mp * .4); u.fat = Math.min(100, u.fat + 4); if (win) u.l++; else u.w++; }
  G.fort[h] = Math.max(0, G.fort[h] - (delib ? bar ? .7 : .35 : .15));
  const atkH = rep.from;
  if (win) {
    const L = df.slice().sort((a, b) => cv(b, 'd') - cv(a, 'd'));
    for (const u of L) {
      const m0 = S.men(u); const add = (r, m) => { rep.ret.push([u.id, u.n, r]); rep.dL.men += Math.round(m); };
      const R = TOE[u.t].stat ? null : retreatHex(u, h, atkH);
      const hold = Math.max(0, (u.mor - 45) * .012 + (u.exp - 45) * .006), sur = !R ? (u.iso >= 2 ? .5 : .2) + .08 * u.iso - hold : u.iso >= 1 ? (R.bad ? .3 : .08) + .1 * (u.iso - 1) - hold : 0;
      if (sur > 0 && rng.p(Math.max(.05, sur)) || (!R && S.pct(u) < .22)) { add('投降', surrender(u, u.iso ? '在包围圈中投降' : '无路可退，投降')); continue; }
      if (!R) { add('死守', attrit(u, rng.r(.1, .2), 0, 1.4)); continue; }
      const c = Math.min(1, ratio / 10); const tk0 = S.tanks(u);
      let f = rng.r(.03, .06) + .04 * c + (R.bad ? .08 : 0) + (u.mor < 48 ? .035 : 0); f *= Math.max(.4, 1.5 - (u.mor + u.exp) / 145); let m = attrit(u, f, 1, 2.2);
      const p = S.pct(u);
      if (p < .16 || (p < .3 && rng.p(.35) && ratio > 4)) { add('溃灭', m + bookLoss(ds, u.el, .25, 1)); G.loss[ds].div++; cadre(u); log('sur', ds, `${u.n}被击溃瓦解`, h); removeUnit(u, 'shat'); continue; }
      if (u.mor < 60 || ratio > 6) S.setRt(u, 1); place(u, R.h); u.mp = 0; if (G.own[R.h] !== u.s) capture(R.h, u.s);
      const rout = rng.p(Math.max(0, (ratio - 3) * .09 + (50 - u.mor) * .008));
      if (rout) { m += attrit(u, rng.r(.04, .1), 1, 1.5); setSt(u, 2); const t = routTo(u); if (t >= 0) place(u, t); add('溃退', m); u.mor = Math.max(15, u.mor - 4); }
      else { let j = R.h; if (rng.p(.35) && (R.bad || ratio > 5)) { const R2 = retreatHex(u, R.h, atkH, new Set([h])); if (R2) { place(u, R2.h); if (G.own[R2.h] !== u.s) capture(R2.h, u.s); } } add('撤退', m); u.mor = Math.max(15, u.mor - (rng.p(.6) ? 1 : 0)); }
      rep.dL.tk += Math.max(0, tk0 - S.tanks(u) - 0 * 1); u.l++;
    }
    for (const u of us) { u.w++; if (u.mor < S.natMor(u.c) + (u.g ? 16 : 10)) u.mor += rng.p(.5) ? 1 : 0; const l = leaderOf(hqOf(u) || {}); if (l) l.win++; }
    if (!combatAt(h, ds).length) for (const q of at(h).slice()) if (q.t === 'hq' && q.s === ds) { G.own[h] = ds; }
  } else { for (const u of us) { u.l++; if (rng.p(.3)) u.mor = Math.max(15, u.mor - 1); const l = leaderOf(hqOf(u) || {}); if (l) l.lose++; } for (const u of df) { u.w++; if (u.mor < S.natMor(u.c) + 10 && rng.p(.35)) u.mor++; } }
  const cap = s => s ? (S.ym() < '4301' ? 62 : 80) : 88;
  for (const u of [...us, ...df, ...rv]) if (!u.dead && u.exp < cap(u.s)) u.exp = Math.min(cap(u.s), u.exp + rng.r(.2, 1.1));
  credit(us, rep.dL.men, rep.dL.tk, rep.ret.filter(x => x[2] === '投降' || x[2] === '溃灭').length); credit([...df, ...rv], rep.aL.men, rep.aL.tk); if (!win) heldCity(df, h);
  tally(rep, G.loss[ds].cap - cap0); G.battles.push(rep); if (G.battles.length > 400) G.battles.splice(0, 100);
  const hs = G.stats['b' + s] = G.stats['b' + s] || [0, 0]; hs[win ? 0 : 1]++;
  return rep;
}
function routTo(u) { let b = -1, bd = 1e9; for (const c of M.cities) if (G.own[c.h] === u.s && S.active(c.h)) { const d = dist(c.h, u.h); if (d >= 4 && d < bd && stackPts(c.h) + TOE[u.t].sz <= STACK && !X.zoc[1 - u.s][c.h]) { bd = d; b = c.h; } } return bd < 16 ? b : -1; }
