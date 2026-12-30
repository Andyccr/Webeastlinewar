// 集团军：任务、战役准备度、编组。集团军即二级司令部（lv 2），下属军部的部队也算在内
import { M, dist, within, placeName } from './geo.js';
import { TOE } from '../data/toe.js';
import * as S from './state.js';
import { G, X, log, place } from './state.js';

/** 任务。free 由玩家亲自指挥，其余可交给参谋部执行 */
export const ORD = {
  free: { n: '自主', d: '没有固定任务，由你亲自调度' },
  att: { n: '进攻', d: '向目标突破。进攻加成来自战役准备，每次战斗都会消耗准备', t: 1 },
  def: { n: '防御', d: '守住当前战线，不主动出击。筑垒加快三成' },
  hold: { n: '死守', d: '守住当前战线，任何情况下都不后撤。筑垒加快三成' },
  mov: { n: '机动', d: '全军转移到目标附近，优先使用铁路', t: 1 },
  res: { n: '休整', d: '撤到二线整补。补员加快三成半，战役准备积累最快' },
};
export const isArmy = q => q?.t === 'hq' && q.lv === 2 && !q.dead;
export const armies = s => G.u.filter(q => isArmy(q) && q.s === s && q.h >= 0);
/** 单位所属的集团军，直属方面军或统帅部时返回 null */
export function armyOf(u) { let q = u, n = 0; while (q && n++ < 5) { if (isArmy(q)) return q; q = S.hqOf(q); } return null; }
/** 集团军 id -> 作战单位 */
export function rosters(s) { const o = new Map(); for (const u of S.divs(s)) { const q = armyOf(u); if (q) (o.get(q.id) || o.set(q.id, []).get(q.id)).push(u); } return o; }
export const troops = q => S.divs(q.s).filter(u => armyOf(u) === q);
export const order = q => q?.ao?.o || 'free';
export const prep = q => q?.prep || 0;

/** 战役准备带来的进攻倍率：最多加两成二，非进攻任务只发挥一半 */
/** 超出上级指挥范围的部队，以及附近合适的新上级：[[部队, 司令部]]。ok 限定可以调动的单位 */
export function strays(s, ok = () => true) {
  const Q = G.u.filter(q => q.t === 'hq' && q.s === s && !q.dead && q.h >= 0 && ok(q)), n = new Map(), o = []; for (const u of S.divs(s)) n.set(u.hq, (n.get(u.hq) || 0) + 1);
  for (const u of S.divs(s)) {
    const q = S.hqOf(u); if (q && !q.dead && q.h >= 0 && dist(q.h, u.h) <= S.cmdRange(q) || !ok(u)) continue; const lv = q?.lv || (s ? 2 : 1); let b = null, bs = 1e9;
    for (const x of Q) { if (x === q || x.lv !== lv || !(x.c === u.c || u.c !== 'F' && x.c === 'G')) continue; const d = dist(x.h, u.h); if (d > S.cmdRange(x)) continue; const v = d + (n.get(x.id) || 0) * .5; if (v < bs) { bs = v; b = x; } }
    if (b) { o.push([u, b]); n.set(b.id, (n.get(b.id) || 0) + 1); n.set(u.hq, (n.get(u.hq) || 1) - 1); }
  } return o;
}
export function prepMul(us) { let t = 0; for (const u of us) { const q = armyOf(u); if (q) t += prep(q) * (order(q) === 'att' ? 1 : .5); } return 1 + .22 * t / Math.max(1, us.length) / 100; }
export function spend(us, delib) { for (const q of new Set(us.map(armyOf))) if (q) q.prep = Math.max(0, prep(q) - (delib ? 5 : 3)); }
const GAIN = { free: 7, att: 8, def: 7, hold: 6, mov: 3, res: 15 };
/** 每周开始时积累准备：取决于补给、指挥官行政能力和任务 */
export function weekly(s) {
  for (const [id, L] of rosters(s)) { const q = S.U(id); const f = L.reduce((a, u) => a + (u.f ?? 1), 0) / L.length, st = L.reduce((a, u) => a + Math.min(1, S.pct(u)), 0) / L.length; q.prep = Math.min(100, prep(q) + GAIN[order(q)] * (.2 + .8 * f) * (.4 + .6 * st) * (S.leadRoll(q, 'adm') ? 1.25 : .85)); }
}
/** 剧本开局的准备度：[轴心, 苏联] */
export const START_PREP = { barb: [95, 10], typh: [70, 20], blau: [85, 25], uran: [25, 90], zita: [60, 60], bagr: [20, 100], vist: [20, 100] };
export function initArmies(start) { const p = START_PREP[start] || [40, 40]; for (const s of [0, 1]) for (const q of armies(s)) q.prep = p[s]; }

export function center(L) { let x = 0, y = 0; for (const u of L) { x += M.cx[u.h]; y += M.cy[u.h]; } x /= L.length; y /= L.length; let b = L[0]?.h ?? -1, d = 1e9; for (const u of L) { const k = Math.hypot(M.cx[u.h] - x, M.cy[u.h] - y); if (k < d) { d = k; b = u.h; } } return b; }
/** 下达任务。返回错误文本或 null */
export function setOrder(q, o, h = -1) {
  if (!isArmy(q) || !Object.hasOwn(ORD, o)) return '不是有效的集团军'; if (ORD[o].t && !(h >= 0 && S.passable(h))) return '请在地图上指定目标';
  if (o === 'free') { delete q.ao; return null; } q.ao = ORD[o].t ? { o, h } : { o }; return null;
}
export const orderText = q => { const a = q.ao; return a ? ORD[a.o].n + (a.h >= 0 ? `：${placeName(a.h)}` : '') : ORD.free.n; };
export const COST = { make: 12, merge: 6 };
/** 用选中的师旅新建集团军 */
export function makeArmy(s, us) {
  us = us.filter(u => u.s === s && u.t !== 'hq' && !u.dead && u.h >= 0); if (us.length < 2) return { err: '至少选两个师旅' }; const P = G.pool[s]; if (P.ap < COST.make) return { err: `行政点不足（需 ${COST.make}）` };
  const used = new Set(G.u.filter(u => u.s === s && u.t === 'hq').map(u => u.n)); let k = s ? 70 : 20; while (used.has(`第${k}集团军`)) k++; const old = armyOf(us[0]), up = old ? old.hq : G.u.find(u => u.t === 'hq' && u.s === s && !u.dead && u.lv >= 3)?.id || 0;
  P.ap -= COST.make; const q = S.mkHQ(s, `第${k}集团军`, s ? 'S' : 'G', 2, up, null); q.prep = 0; const c = center(us), h = S.findSpot(c, s, 0, 12); place(q, h >= 0 ? h : c); for (const u of us) u.hq = q.id; log('hq', s, `${q.n}组建，下辖 ${us.length} 个师旅`, q.h); return { q };
}
/** 把师旅整批调入另一个集团军，每三个单位 1 行政点 */
export function joinArmy(q, us) { us = us.filter(u => u.s === q.s && u.t !== 'hq' && armyOf(u) !== q); if (!us.length) return '没有需要调动的部队'; const c = Math.ceil(us.length / 3), P = G.pool[q.s]; if (P.ap < c) return `行政点不足（需 ${c}）`; P.ap -= c; for (const u of us) u.hq = q.id; return null; }
/** 撤销集团军，部队与军部并入另一个集团军 */
export function mergeArmy(a, b) { if (!isArmy(a) || !isArmy(b) || a === b || a.s !== b.s) return '请选择另一个集团军'; const P = G.pool[a.s]; if (P.ap < COST.merge) return `行政点不足（需 ${COST.merge}）`; P.ap -= COST.merge; for (const u of S.subs(a.id)) u.hq = b.id; for (const k in a.su || {}) b.su[k] = Math.min(4, (b.su[k] || 0) + a.su[k]); const l = X.lead.get(a.ld); if (l) l.hq = 0; S.removeUnit(a, 'merge'); log('hq', b.s, `${a.n}撤销，部队并入${b.n}`, b.h); return null; }
/** 汇总，供窗口与电脑使用 */
export function summary(q, L = troops(q)) {
  const D = X.fdist?.[q.s]; let en = 0; const seen = new Set(); for (const u of L) for (const h of within(u.h, 2)) if (!seen.has(h)) { seen.add(h); for (const e of S.combatAt(h, 1 - q.s)) en += S.cv(e, 'd'); }
  return { q, L, n: L.length, men: L.reduce((a, u) => a + S.men(u), 0), tk: L.reduce((a, u) => a + S.tanks(u), 0), a: L.reduce((a, u) => a + S.cv(u, 'a'), 0), d: L.reduce((a, u) => a + S.cv(u, 'd'), 0), en, sup: L.reduce((a, u) => a + u.sup, 0) / Math.max(1, L.length), iso: L.filter(u => u.iso).length, front: L.filter(u => (D?.[u.h] ?? 9) <= 1).length, far: L.filter(u => dist(u.h, q.h) > S.cmdRange(q) + 5).length, mot: L.filter(u => TOE[u.t].mob === 'mot').length };
}
