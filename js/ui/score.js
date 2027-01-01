// 战绩的比较与归并，不依赖界面
const MAX = 400;
/** 一条战绩：r 从玩家角度看，0 大胜到 4 大败；v 为轴心国胜利点；t 为周数 */
export function entry(G, me, v, net = 0) {
  return { id: `${G.gid}|${G.mode}`, sid: G.sid, mode: G.mode || 'scen', s: me, d: Math.min(G.diff, G.dlo ?? 9), ...(G.adj || G.adjd ? { adj: 1 } : {}), ...(net ? { net: 1 } : {}), ...(G.over.how === 'peace' ? { peace: 1 } : {}), r: me ? 4 - G.over.r : G.over.r, v: Math.round(v), t: G.over.t };
}
/** a 是否好过 b：先看结果，再看难度，再看分数（剧本）或快慢（征服、完整战役；输了则是撑得越久越好） */
export function better(a, b) {
  if (a.r !== b.r) return a.r < b.r; if (a.d !== b.d) return a.d > b.d; if (a.mode !== b.mode) return false;
  if (a.mode === 'scen') return a.s === b.s && (a.s ? a.v < b.v : a.v > b.v); return a.r > 2 ? a.t > b.t : a.t < b.t;
}
/** 记入一条。同一局读档重打只留最好的一次 */
export function add(L, e) { const i = L.findIndex(x => x.id === e.id); if (i < 0) return [e, ...L].slice(0, MAX); if (!better(e, L[i])) return L; const o = L.slice(); o.splice(i, 1); return [e, ...o]; }
/** 符合条件的最好成绩。改过高级设置的和联机的不参加评比 */
export const best = (L, f) => L.filter(x => !x.adj && !x.net && f(x)).reduce((a, x) => !a || better(x, a) ? x : a, null);
