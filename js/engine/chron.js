// 战史：每周只记下易手的六角格（G.hist[i].d），需要时从开局逐周还原
import { G } from './state.js';

const flip = (o, d) => { for (const h of d) o[h] ^= 1; return o; };
/** 本周结束时的记录：易手的六角格与交战地点。旧存档缺前几周时，第一条会把之前的变化一并记下 */
export function week() {
  const o = G.own0.slice(), d = []; for (const x of G.hist) if (x.d) flip(o, x.d); for (let i = 0; i < o.length; i++) if (o[i] !== G.own[i]) d.push(i);
  return { d, f: [...new Set(G.battles.filter(b => b.t === G.turn).map(b => b.h))] };
}
/** 逐周画面。x 是对应的周报数据（开局为 null），late 表示此前几周没有记录 */
export function frames() {
  const o = G.own0.slice(), L = [{ t: 0, own: o.slice(), x: null, d: [], f: [] }]; let miss = false;
  for (const x of G.hist) { if (!x.d) { miss = true; continue; } flip(o, x.d); L.push({ t: x.t, own: o.slice(), x, d: x.d, f: x.f || [], late: miss }); miss = false; } return L;
}
/** 上一周开始时的控制区。旧存档还没有记录时返回 null */
export function weekAgo() {
  const H = G.hist, n = H.length; if (!n) return G.own0; if (!H[n - 1].d) return null; const o = G.own0.slice(), skip = n < 2 || H[n - 2].d ? n - 1 : n; for (let i = 0; i < skip; i++) if (H[i].d) flip(o, H[i].d); return o;
}
