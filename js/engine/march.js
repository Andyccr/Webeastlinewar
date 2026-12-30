// 远程行军（u.mt 目的地）与原地待命（u.hd）：只走己方控制、没有敌军威胁的路，每周自动前进一段
import { dist, placeName } from './geo.js';
import * as S from './state.js';
import { G } from './state.js';
import { reach, pathTo, canStack, moveStack } from './move.js';

/** 安全路线。返回 {path, cost}，走不通返回 null */
export function route(us, to) { const R = reach(us, { mp: 1e4, safe: 1, to }); return R.has(to) ? { path: pathTo(R, to), cost: R.get(to).c } : null; }
/** 沿路线走到本周机动力的极限。返回 {st: 'go' 继续 | 'done' 到达 | 'stop' 走不通, path} */
export function advance(us) {
  const to = us[0].mt, end = st => { if (st !== 'go') for (const u of us) delete u.mt; return st; }; if (us[0].h === to) return { st: end('done') };
  const L = route(us, to); if (!L) return { st: end('stop') }; const R = reach(us, { safe: 1 }); let i = L.path.length - 1; while (i > 0 && !(R.has(L.path[i]) && canStack(L.path[i], us))) i--;
  let path = null; if (i > 0) { const r = moveStack(us, L.path[i], R); path = r && r.path; }
  const near = i < L.path.length - 1 && dist(us[0].h, to) <= 2 && !canStack(to, us); return { st: end(us[0].h === to || near ? 'done' : 'go'), path };
}
/** 每周开始时：行军的部队继续赶路，待命的部队若遭到进攻或被围就恢复 */
export function marchAll(s) {
  const B = new Map(), o = { go: 0, done: [], stop: [] };
  for (const u of S.live(s)) { if (u.hd && (u.iso || u.fought >= G.turn - 1)) delete u.hd; if (u.mt == null) continue; if (u.iso || u.st >= 2) { delete u.mt; o.stop.push(u); continue; } const k = u.h + '|' + u.mt; (B.get(k) || B.set(k, []).get(k)).push(u); }
  for (const us of B.values()) { const { st } = advance(us); if (st === 'go') o.go += us.length; else o[st].push(...us); }
  const say = (L, t) => { if (L.length) S.log('rein', s, `${L[0].n}${L.length > 1 ? `等 ${L.length} 个单位` : ''}${t}`, L[0].h); };
  say(o.done, o.done.length > 1 ? '行军到达' : `行军到达${placeName(o.done[0]?.h ?? 0)}`); say(o.stop, '停止行军，前路已被敌军威胁'); return o;
}
export const clearPlan = us => { for (const u of us) { delete u.mt; delete u.hd; } };
