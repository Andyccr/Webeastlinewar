// 防线缺口：替一方推演对手的机动部队，不打仗能从哪里钻进来、走多深
import { M, Heap, within, dist } from './geo.js';
import { TOE } from '../data/toe.js';
import * as S from './state.js';
import { G, X, combatAt, passable } from './state.js';
import { stepCost, era } from './move.js';
import { lines } from './forecast.js';
import { thin } from './supply.js';

/** 补给充足的摩托化部队一周的机动力，按对局实测取值 */
const PACE = 44;
const isM = u => TOE[u.t].mob === 'mot';
/** 敌方机动部队附近的出发格 */
export function sources(s, ok = u => u.fuel > 25) {
  const es = 1 - s, src = new Set(); for (const u of S.divs(es)) if (isM(u) && !u.iso && ok(u)) for (const h of within(u.h, 3)) if (G.own[h] === es && M.land[h]) src.add(h); return src;
}
/** 从出发格往 s 方控制区推演，机动力上限 mp。all 时出发格可在敌方纵深，路上的消耗照算；lag(h) 是从 h 出发的部队已经损失的机动力。返回 Map：格 → [消耗, 前驱] */
export function flow(s, src, mp, all, lag = () => 0) {
  const es = 1 - s, C = new Map(), H = new Heap(); if (all) for (const h of src) { const c = lag(h); C.set(h, [c, -1]); H.push(c, h); } else for (const h of src) if (!combatAt(h, s).length && M.nb.subarray(h * 6, h * 6 + 6).some(j => j >= 0 && G.own[j] === s)) { C.set(h, [0, -1]); H.push(0, h); }
  while (H.size) { const h = H.pop(), c = H.lastK; if (c > C.get(h)[0] + 1e-6) continue; for (let d = 0; d < 6; d++) { const j = M.nb[h * 6 + d]; if (j < 0 || !passable(j) || !all && G.own[j] !== s || combatAt(j, s).length) continue; const n = c + stepCost('mot', es, h, d, j); if (n > mp) continue; const q = C.get(j); if (!q || n < q[0] - 1e-6) { C.set(j, [n, h]); H.push(n, j); } } }
  return C;
}
/** 离补给站越远的部队缺油越多，走不满一周的路 */
function lagOf(e) { const net = X['net' + e], { D } = lines(e), y = S.ym(), full = PACE * era(e); X['net' + e] = net; /* 只是推算，不留下对方的铁路缓存 */ return h => full * .4 * Math.max(0, 1 - (D[h] > 1e8 ? .2 : thin(D[h], e, y)) / .8); }
/** s 方防线上的缺口，最要紧的在前。see(u) 为真的敌军才算数；val(c) 是城市的分量。每项 { at 最该堵的格, path 路线, to 最要紧的去处, d 纵深格数, c 会丢的城市, v } */
export function gaps(s, see, val, max = 8) {
  const D = X.fdist?.[s]; if (!D) return []; const C = flow(s, new Set(S.divs(1 - s).filter(u => isM(u) && !u.iso && see(u)).map(u => u.h)), PACE * era(1 - s), true, lagOf(1 - s)), load = new Map(), deep = []; const back = h => { const p = []; for (let x = h; x >= 0; x = C.get(x)[1]) p.push(x); return p.reverse(); };
  for (const [h] of C) if (G.own[h] === s && D[h] >= 4 && D[h] < 900) { const c = M.cityAt.get(h), p = back(h); deep.push([D[h] + (c ? 2 + val(c) : 0) + (M.rail[h] ? .5 : 0), h, p, c]); for (const x of p) if (G.own[x] === s && D[x] <= 4) load.set(x, (load.get(x) || 0) + 1); }
  const o = []; for (const [v, h, p, c] of deep.sort((a, b) => b[0] - a[0])) {
    const q = p.find(x => G.own[x] === s), e = o.find(z => dist(z.in, q) <= 3); if (e) { e.d = Math.max(e.d, D[h]); if (c && !e.c.includes(c)) e.c.push(c); continue; } if (o.length >= max) continue;
    const at = p.filter(x => G.own[x] === s && D[x] <= 2).reduce((a, x) => (load.get(x) || 0) > (load.get(a) || 0) ? x : a, q); o.push({ at, in: q, path: p, to: h, d: D[h], c: c ? [c] : [], v });
  } return o;
}
