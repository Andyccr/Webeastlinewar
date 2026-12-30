// 推算：部队停在某一格时，下周大约能拿到多少补给，后路是否安全
import { M, nbs } from './geo.js';
import * as S from './state.js';
import { G, X, ym } from './state.js';
import { depots, field, neck, depotCap, PRI, autoP, heft, seaF } from './supply.js';

/** 当前局面下各格到补给站的路程与归属 */
export const lines = s => field(s, new Map([...depots(s)].map(([h, rd]) => [h, rd < 0 ? 3 : 0])));
/** 停在 h 的部队下周的补给满足率，-1 为后路断绝。与 supply.js 的分配公式一致，只是不含将领的随机影响 */
export function rate(s, h, { D, O }) {
  if (D[h] > 1e8) return -1; const q = G.dep[s][O[h]], w = G.wx[M.zone[h]], d = D[h] / [1, 1.2, 2, 1.2, 1.45][w], y = ym();
  const P = G.pool[s], cap = q && q.rd !== -2 ? depotCap(O[h], s, q.rd ?? 0) : 0, pr = q ? PRI[autoP(q) ? (q.dem || 0) > cap * 2.2 ? 3 : 2 : q.p] : 1, full = q ? Math.max(0, Math.min(cap * Math.max(.5, pr), (q.dem || 0) * 1.05 + (cap * pr * .8 - q.st) * .35)) : 0;
  const [k1, k2] = P.fk || [1e3, 1], nd = q ? Math.min(full, Math.max(0, (q.dem || 0) * 1.05 - q.st) * (pr ? 1 : 0)) : 0, got = nd * (q ? Math.min(1, k1 * heft(q)) : 1) + (full - nd) * k2, r = q ? q.dem > 0 ? Math.min(1, (q.st + got) / q.dem) * (q.rd < 0 ? seaF(O[h], 1) : 1) : 1 : .8;
  return Math.min(1, r * (d <= 8 ? 1 : Math.max(.2, 1 - (d - 8) / (y < '4211' ? 60 : 28))) * (.4 + .6 * (G.pool[s].truckF ?? 1)) * [1, .97, .75, .93, .84][w] * (s === 0 && y >= '4112' && y <= '4202' && w === 4 ? .85 : 1));
}
/** 假设 us 沿 path 走到终点后的情形。只在计算期间改动控制区，结束时原样恢复，联机时客方也可以调用 */
export function landing(us, path) {
  const s = us[0].s, h = path.at(-1), z = X.zoc[s], o = us[0].h, n = us.filter(u => S.zocs(u)).length, net = X['net' + s], own = path.map(i => G.own[i]), men = us.some(u => u.t !== 'hq');
  const shift = k => { if (n && o !== h) { for (const j of nbs(o)) z[j] -= n * k; for (const j of nbs(h)) z[j] += n * k; } };
  shift(1); if (men) for (const i of path) G.own[i] = s;
  try { const f = rate(s, h, lines(s)); return { f, neck: f >= 0 && G.turn > 1 && X.fdist?.[s] ? neck(s)[h] : 0 }; } finally { path.forEach((i, k) => { G.own[i] = own[k]; }); shift(-1); X['net' + s] = net; }
}
/** 满足率低于此值时，补给储备会逐周下降 */
export const BREAK = .46;
