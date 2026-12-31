// 战区调动：向西线或远东要兵、归还，推迟调离东线的部队
import * as S from './state.js';
import { G, log, rng, ym } from './state.js';

/** k 抽调的番号类型，n 开局时可抽调数，ap 行政点，exp 经验，back 几周后归还（0 为不必归还），from/to 开放年月 */
const TH = [
  { i: { n: 5, ap: 25, exp: 62, str: .9, back: 26, from: '4109', to: '4405', t: '步兵师' }, p: { n: 2, ap: 60, exp: 70, str: .85, back: 26, from: '4109', to: '4405', t: '装甲师' } },
  { r: { n: 6, ap: 25, exp: 46, str: .92, back: 0, from: '4108', to: '4312', t: '步兵师' }, tb: { n: 3, ap: 20, exp: 44, str: .95, back: 0, from: '4109', to: '4312', t: '坦克旅' } },
];
/** 西线部队用固定番号，挑一个还没在东线出现的 */
const NUMS = { i: [304, 319, 320, 326, 335, 337, 343, 344, 346, 348, 165, 182, 191, 306, 327], p: [21, 26, 116, 155, 130, 27] };
function token(s, k) {
  if (s) return k; const has = new Set([...G.u.filter(u => u.s === s && !u.dead).map(u => u.n), ...G.rein.filter(r => r.s === s && r.k).map(r => S.parseTok(r.k, s, new Set(), ym(r.t)).n)]);
  const n = NUMS[k].find(n => !has.has(S.parseTok(k + n, s, new Set(), ym()).n)); return n ? k + n : k;
}
export const FROM = ['西线', '远东'], DELAY = 8, MAXD = 2;
export const thOn = () => !G.box;
/** 还能抽调的数目；中途开局的剧本按已经过去的时间打折 */
const first = s => { const y = G.date0.slice(2, 4) + G.date0.slice(5, 7), f = y < '4204' ? 1 : y < '4307' ? .6 : .4; return Object.fromEntries(Object.entries(TH[s]).map(([k, o]) => [k, Math.round(o.n * f)])); };
export const stock = s => G.th?.[s] || first(s); // 界面也会读取，不能在这里改动局面
const add = (s, k, n) => { G.th ||= [first(0), first(1)]; G.th[s][k] += n; };
/** 可选项目 */
export const offers = s => thOn() ? Object.entries(TH[s]).map(([k, o]) => ({ k, ...o, left: stock(s)[k], open: S.inYm(o.from || '4106', o.to, ym()) })) : [];
export function request(s, k, free = 0) {
  const o = offers(s).find(x => x.k === k), P = G.pool[s]; if (!o) return '现在不能抽调部队'; if (!o.open) return `${FROM[s]}现在抽不出部队`; if (o.left <= 0) return `${FROM[s]}已经没有这种部队可抽`; if (!free && P.ap < o.ap) return `行政点不足（需 ${o.ap}）`;
  if (!free) P.ap -= o.ap; add(s, k, -1); G.rein.push({ t: G.turn + 4, s, c: s ? 'S' : 'G', k: token(s, k), str: o.str, th: k, free: 1 }); return null;
}
/** 抽调来的部队到达时登记 */
export function arrive(u, r) { const o = TH[u.s][r.th]; u.exp = o.exp + rng.i(7) - 3; u.th = r.th; if (o.back) u.bk = G.turn + o.back; }
/** 即将离开东线的部队：[{t 周次, key, n 名称, d 已推迟次数, u 单位, home}] */
export function leaving(s) {
  if (!thOn()) return []; const o = [];
  if (s === 0) for (const w of G.wd || []) if (w.t >= G.turn) for (const k of w.l) { const a = G.air.find(x => x.k === k); if (a) { o.push({ t: w.t, key: k, n: a.n, d: G.wdn?.[k] || 0, air: 1 }); continue; } const n = S.parseTok(k, 0, new Set(), ym()).n, u = G.u.find(x => !x.dead && x.s === 0 && x.n === n); if (u) o.push({ t: w.t, key: k, n, d: G.wdn?.[k] || 0, u }); }
  for (const u of S.divs(s)) if (u.bk) o.push({ t: Math.max(G.turn, u.bk), key: u.id, n: u.n, d: u.bd || 0, u, home: 1 });
  const see = new Set(); return o.sort((a, b) => a.t - b.t).filter(x => !see.has(x.n) && see.add(x.n)); // 同一支部队先后几次调离，只列最近一次
}
export const delayCost = x => (x.air ? 60 : x.u && S.toe(x.u).sym === 'inf' ? 20 : 35) * (1 + x.d);
export function delay(s, key) {
  const x = leaving(s).find(x => x.key === key), P = G.pool[s]; if (!x) return '这支部队没有调离命令'; if (x.d >= MAXD) return '已经推迟两次，不能再拖'; const c = delayCost(x); if (P.ap < c) return `行政点不足（需 ${c}）`; P.ap -= c;
  if (x.home) { x.u.bk = x.t + DELAY; x.u.bd = x.d + 1; return null; }
  const w = G.wd.find(w => w.t === x.t && w.l.includes(key)); w.l = w.l.filter(k => k !== key); G.wd.push({ t: x.t + DELAY, l: [key] }); (G.wdn ||= {})[key] = x.d + 1; return null;
}
/** 到期归还：被围的部队等脱险再走。活着回去才能再次抽调 */
export function goHome(s, remove) {
  if (!thOn()) return; for (const u of S.divs(s)) if (u.bk && u.bk <= G.turn && !u.iso) { log('rein', s, `${u.n}归还${FROM[s]}`, u.h); add(s, u.th, 1); remove(u, 'wd'); }
  const L = leaving(s).filter(x => x.t === G.turn + 2); if (L.length) log('rein', s, `两周后调离东线：${L.map(x => x.n).join('、')}`, L[0].u?.h ?? -1);
}
/** 电脑：行政点富余时抽调，用不完时推迟调离 */
export function aiTheater(s) {
  const P = G.pool[s], n = S.divs(s).length; if (!thOn()) return;
  if (n < (s ? 420 : 230)) for (const o of offers(s).sort((a, b) => b.ap - a.ap)) if (o.open && o.left > 0 && P.ap >= o.ap + 60) { request(s, o.k); break; }
  for (const x of leaving(s)) if (x.t <= G.turn + 1 && x.d < MAXD && P.ap >= delayCost(x) + 60) delay(s, x.key);
}
