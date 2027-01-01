// 征服模式：战争意志、国都失守、缴获工业、投降与议和
import { M } from './geo.js';
import { SCEN } from '../data/scen.js';
import * as S from './state.js';
import { G, X, log, ym } from './state.js';

/** 各要地占本方战争意志的比重（总和各为 100） */
export const WILL = [
  { berlin: 34, vienna: 7, ploesti: 8, kattowitz: 8, breslau: 6, prague: 5, budapest: 6, konigsberg: 5, stettin: 5, dresden: 5, danzig: 4, warsaw: 4, bucharest: 3 },
  { moscow: 24, leningrad: 13, gorky: 10, stalingrad: 9, grozny: 8, kuibyshev: 7, kiev: 5, kazan: 5, kharkov: 4, saratov: 4, rostov: 3, voronezh: 3, yaroslavl: 3, tula: 2 },
];
export const FALL = 20; // 意志降到此线并持续两周即投降
const LOSS = [6.5e6, 20e6]; // 人员损失达到此数时，厌战扣减封顶
export const conq = () => G.mode === 'conq';
const power = s => S.divs(s).reduce((a, u) => a + S.cv(u, 'd'), 0);
/** 局部剧本的防守方：开局握有多数目标分的一方。守方靠守住目标，攻方靠保住兵力 */
export function holder() { let v = 0; const g = SCEN[G.sid].goal; for (const k in g) v += G.own0[M.city[k].h] === 0 ? g[k] : -g[k]; return v > 0 ? 0 : 1; }
/** 该方要地：局部剧本用剧本目标，整个东线用 WILL */
export function keyCities(s) {
  if (!G.box) return Object.entries(WILL[s]).filter(([k]) => M.city[k]).map(([k, w]) => [M.city[k], w]);
  const own = c => G.own0[c.h] === s; if (s === holder()) { const L = Object.entries(SCEN[G.sid].goal).map(([k, w]) => [M.city[k], w]).filter(x => own(x[0])), n = L.reduce((a, x) => a + x[1], 0); return L.map(([c, w]) => [c, w / n * 85]); }
  const L = M.cities.filter(c => S.active(c.h) && own(c) && c.vp >= 1), n = L.reduce((a, c) => a + c.vp, 0); return L.map(c => [c, c.vp / Math.max(1, n) * 40]);
}
/** 占领的稳固程度：四周内逐步算足，占领军补给被切断时只算四成，防止孤军偷袭定胜负 */
export function hold(c, s) { const t = G.city[c.id].t; if (t == null) return 1; const d = X.supd?.[1 - s]?.[c.h]; return Math.min(1, (G.turn - t + 1) / 4) * (d != null && d > 1e8 ? .4 : 1); }
/** 局部战役拖过这一周以后，双方意志每周下降 2，避免无休止地僵持 */
export const tired = () => Math.round(SCEN[G.sid].cq * 1.5);
/** 战争意志 0-100 及其扣减明细 */
export function will(s) {
  const L = [], C = keyCities(s).filter(([c]) => G.own[c.h] !== s); let v = 100; const cut = (n, d, h) => { if (d < .05) return; v -= d; L.push([n, d, h]); };
  for (const [c, w] of C) { const k = hold(c, s); cut(`${c.n}失守${k < 1 ? '（尚未站稳）' : ''}`, w * k, c.h); }
  const p = power(s), q = power(1 - s);
  if (G.box) { const p0 = G.ev.p0?.[s] || p; cut('野战部队耗尽', Math.min(1, Math.max(0, 1 - p / Math.max(1, p0) - .3) / .6) * (s === holder() ? 45 : 80)); cut('战事久拖不决', 2 * Math.max(0, G.turn - tired())); }
  else {
    cut('人员损失引起的厌战', 15 * Math.min(1, G.loss[s].men / LOSS[s])); cut('野战军濒临崩溃', Math.min(1, Math.max(0, .35 - p / Math.max(1, q)) / .3) * 25);
    if (s === 0 && ym() >= '4501') { const y = ym(), m = (+y.slice(0, 2) - 45) * 12 + +y.slice(2); cut('西线盟军攻入本土', Math.min(45, m * 2.5)); }
  }
  return { v: Math.max(0, Math.min(100, v)), L: L.sort((a, b) => b[1] - a[1]) };
}
/** 意志低落与国都失守时的士气修正 */
function shake() { const o = G.ev.sh || [0, 0]; G.ev.wm = [0, 1].map(s => -Math.max(0, 60 - G.ev.w[s]) / 60 * 9 - (G.turn - o[s] < 8 && o[s] ? 5 : 0)); }
export function initConquest() { if (G.box) { G.ev.n0 = [S.divs(0).length, S.divs(1).length]; G.ev.lv = [0, 0]; } G.ev.p0 = [power(0), power(1)]; G.ev.low = [0, 0]; G.ev.sh = [0, 0]; G.ev.w = [will(0).v, will(1).v]; shake(); }
const CAP = [['berlin', '柏林陷落，德军统帅部南迁，战争仍在继续'], ['moscow', '莫斯科陷落，苏联政府迁往古比雪夫，全国总动员继续抵抗']];
/** 每周结束时结算，返回 -1 或胜负等级 */
export function conquestTick() {
  if (!G.box) for (const s of [0, 1]) { const [k, t] = CAP[s]; if (G.own[M.city[k].h] !== s && G.own0[M.city[k].h] === s && !G.ev['cap' + s]) { G.ev['cap' + s] = G.turn; G.ev.sh[s] = G.turn; G.pool[s].men += s ? 300000 : 80000; log('event', 1 - s, t, M.city[k].h); } }
  G.ev.w = [0, 1].map(s => will(s).v); shake();
  for (const s of [0, 1]) { if (G.ev.w[s] <= FALL) { G.ev.low[s]++; if (G.ev.low[s] === 1) log('event', 1 - s, `${S.sname[s]}濒临投降，若下周仍无法扭转，战争将结束`); } else G.ev.low[s] = 0; }
  const f = [0, 1].map(s => G.ev.low[s] >= 2); if (f[0] && f[1]) return 2; const slow = G.box && G.turn > SCEN[G.sid].cq; return f[0] ? slow ? 3 : 4 : f[1] ? slow ? 1 : 0 : -1;
}
/** 局部战役的统帅部预备队：战争意志低于 75 时陆续调来，总数是开局师旅数的三成半 */
export const LEVY = .35, LEVW = 75;
export const levyLeft = s => !G.box || !conq() || !G.ev.n0 ? 0 : Math.max(0, Math.round(G.ev.n0[s] * LEVY) - (G.ev.lv?.[s] || 0));
export const levyWant = s => levyLeft(s) && G.ev.w ? Math.max(0, LEVW - G.ev.w[s]) / (LEVW - FALL) * 10 : 0;
/** 议和：按双方意志差距裁定 */
export function armistice() { const d = will(0).v - will(1).v; return d > 35 ? 0 : d > 12 ? 1 : d < -35 ? 4 : d < -12 ? 3 : 2; }

/** 占领满八周的敌国工业可部分复工，按损毁折算 */
export function captured(s) { if (G.box) return 0; let a = 0; for (const c of M.cities) if (c.ind && (M.cty[c.h] === 'S') !== (s === 1) && G.own[c.h] === s) { const q = G.city[c.id]; if (G.turn - (q.t ?? -99) < 8) continue; a += c.ind * (1 - q.d / 100) * (s === 0 ? 1 - .7 * (q.ev || 0) / 100 : 1); } return a; }
/** 石油保障，影响油料送达 */
export function oil(s) { if (G.box) return 1; const o = k => G.own[M.city[k].h] === s; return s === 0 ? Math.min(1, .62 + (o('ploesti') ? .38 : 0) + (o('grozny') ? .25 : 0) + (o('maikop') ? .08 : 0)) : .7 + (o('grozny') ? .24 : 0) + (o('maikop') ? .06 : 0); }
