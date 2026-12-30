// 部队战绩：u.ks = [毙伤俘人数, 击毁坦克, 参与歼灭的单位数]；u.hon = [[周, 类别, 六角格, 次数]]
import { M } from './geo.js';
import { G } from './state.js';

/** 把一场战斗里敌方的损失平分给参战部队 */
export function credit(us, men, tk, kd = 0) { const n = us.length || 1; for (const u of us) { const k = u.ks || (u.ks = [0, 0, 0]); k[0] += Math.round(men / n); k[1] += Math.round(tk / n); k[2] += kd; } }
/** 记一笔功绩：c 占领要地，h 守住要地，g 授予近卫。同一地点同一类只更新时间与次数，最多留 10 条 */
export function honor(u, k, h) {
  if (u.t === 'hq') return; const L = u.hon || (u.hon = []), i = L.findIndex(x => x[1] === k && x[2] === h), n = i < 0 ? 1 : L.splice(i, 1)[0][3] + 1; L.push([G.turn, k, h, n]); if (L.length > 10) L.shift();
}
const key = h => { const c = M.cityAt.get(h); return c && c.vp >= 3 ? c : null; };
export const tookCity = (us, h) => { if (key(h)) for (const u of us) honor(u, 'c', h); };
export const heldCity = (us, h) => { if (key(h)) for (const u of us) honor(u, 'h', h); };
/** 合编时合并战绩 */
export function pool(u, us) { u.w = us.reduce((a, v) => a + v.w, 0); u.l = us.reduce((a, v) => a + v.l, 0); u.ks = [0, 1, 2].map(i => us.reduce((a, v) => a + (v.ks?.[i] || 0), 0)); u.hon = us.flatMap(v => v.hon || []).map(x => x.slice()).sort((a, b) => a[0] - b[0]).slice(-10); }
export const merit = u => (u.ks ? u.ks[0] / 1000 + u.ks[1] / 12 + u.ks[2] * 1.5 : 0) + (u.hon || []).reduce((a, x) => a + (x[1] === 'c' ? 3 + (M.cityAt.get(x[2])?.vp || 0) / 5 : x[1] === 'h' ? 2 + Math.min(4, x[3]) : 3), 0) + u.w * .3;
/** 功勋部队，含已覆灭的；合编掉的旧番号不算 */
export const heroes = (s, n = 20) => G.u.filter(u => u.s === s && u.t !== 'hq' && u.dead !== 'merge' && merit(u) > 1).sort((a, b) => merit(b) - merit(a)).slice(0, n);
export const honorText = ([, k, h, n]) => { const c = M.cityAt.get(h)?.n || ''; return k === 'c' ? `占领${c}` : k === 'h' ? `守住${c}${n > 1 ? ` ${n} 次` : ''}` : '获授近卫称号'; };
