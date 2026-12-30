// 与史实对照：城市在历史上何时易手，本局比它早还是晚
import { M } from './geo.js';
import * as S from './state.js';
import { G } from './state.js';
import { SU, AX } from '../data/history.js';

const DAY = 864e5, at = s => Date.UTC(1900 + +s.slice(0, 2), s.slice(2, 4) - 1, +s.slice(4, 6)), F = {};
for (const [T, f] of [[SU, 0], [AX, 1]]) for (const id in T) F[id] = T[id].split(' ').map((d, i) => ({ d: at(d), s: (f + i) % 2, ap: d.length > 6 }));
/** 某城的易手记录 [{d 时刻, s 占领方, ap 日期只是大约}]，没有易手的城市为空 */
export const flips = id => F[id] || [];
/** 某时刻落在本局第几周，开局之前为 0 或负数 */
export const weekOf = d => Math.floor((d - S.dateOf(1)) / DAY / 7) + 1;
/** 第 t 周开始时史实中由谁控制，没有资料的城市返回 -1 */
export function holder(id, t) { const L = F[id]; if (!L) return -1; let s = 1 - L[0].s; for (const x of L) if (weekOf(x.d) < t) s = x.s; return s; }
/** s 方在本周占领该城时附加的一句对比。prev 是该城上一次易手的周次；夺回刚丢掉的城市不作比较 */
export function note(id, s, prev) {
  const L = F[id], c = M.city[id]; if (prev && G.turn - prev < 8) return ''; if (!L) return c.vp >= 3 && id !== 'helsinki' && G.own0[c.h] !== s ? '史实中从未失守' : ''; const past = L.filter(x => weekOf(x.d) <= G.turn), last = past.at(-1), next = L.find(x => x.s === s && weekOf(x.d) > G.turn);
  if (last && last.s === s) { const w = weekOf(last.d); return w < 1 || (prev && prev >= w) ? '' : diffText(G.turn - w); }
  return next ? diffText(G.turn - weekOf(next.d)) : '';
}
export const diffText = n => n ? `比史实${n < 0 ? '早' : '晚'} ${Math.abs(n)} 周` : '与史实同一周';

/** 本局各城的易手记录 id → [[周次, 占领方]]。旧存档没有逐周记录时，只有最近一次 */
export function gameFlips() {
  const R = {}, own = {}, C = M.cities.filter(c => S.active(c.h)), put = (c, t, s) => { (R[c.id] ||= []).push([t, s]); own[c.id] = s; }; for (const c of C) own[c.id] = G.own0[c.h];
  let gap = false; for (const x of G.hist) { if (!x.d) { gap = true; continue; } const D = new Set(x.d); for (const c of C) if (D.has(c.h)) { const s = 1 - own[c.id], t = G.city[c.id].t; put(c, gap && t && t < x.t && G.own[c.h] === s ? t : x.t, s); } gap = false; }
  for (const c of C) if (own[c.id] !== G.own[c.h]) put(c, G.city[c.id].t || G.turn, G.own[c.h]); return R;
}
/** 对照表：史实到目前为止的易手，加上本局提前发生的易手 */
export function compare() {
  const now = G.turn, E = gameFlips(), rows = [], near = (L, w) => L.reduce((a, b) => !a || Math.abs(b[0] - w) < Math.abs(a[0] - w) ? b : a, null);
  const C = M.cities.filter(c => (F[c.id] || c.vp >= 3) && c.id !== 'helsinki' && S.active(c.h)); for (const c of C) {
    const H = flips(c.id).map(x => ({ ...x, w: weekOf(x.d) })).filter(x => x.w > 0), G0 = (E[c.id] || []).map(([t, s], i, L) => ({ t, s, re: i && t - L[i - 1][0] < 8 })), used = new Set();
    for (const x of H) { const e = near(G0.filter(e => e.s === x.s && !used.has(e)).map(e => [e.t, e]), x.w)?.[1]; if (x.w >= now && !(e && !e.re && G.own[c.h] === x.s)) continue; if (e) used.add(e); rows.push({ c, s: x.s, ap: x.ap, d: x.d, w: x.w, t: e?.t ?? null, held: G.own[c.h] === x.s }); }
    const last = G0.at(-1), old = last && flips(c.id).findLast(x => x.s === last.s); if (last && !used.has(last) && !H.some(x => x.s === last.s) && last.s !== G.own0[c.h]) rows.push({ c, s: last.s, ap: old?.ap, d: old?.d ?? null, w: old ? weekOf(old.d) : null, t: last.t, held: true });
  }
  const cities = C.filter(c => c.vp >= 3), base = c => { const s = holder(c.id, now); return s < 0 ? G.own0[c.h] : s; };
  return { rows: rows.sort((a, b) => Math.max(b.t || 0, b.w < now ? b.w : 0) - Math.max(a.t || 0, a.w < now ? a.w : 0) || b.c.vp - a.c.vp), more: [0, 1].map(s => cities.filter(c => G.own[c.h] === s && base(c) !== s).sort((a, b) => b.vp - a.vp)), hist: [0, 1].map(s => cities.filter(c => base(c) === s).length), game: [0, 1].map(s => cities.filter(c => G.own[c.h] === s).length) };
}
/** 史实中第 a 到 b 周易手的城市 */
export const events = (a, b) => M.cities.filter(c => c.vp >= 3 && S.active(c.h)).flatMap(c => flips(c.id).map(x => ({ c, s: x.s, ap: x.ap, d: x.d, w: weekOf(x.d) }))).filter(x => x.w >= a && x.w <= b && x.w > 0).sort((x, y) => x.d - y.d);
