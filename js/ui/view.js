// 界面共享状态与战争迷雾
import { M } from '../engine/geo.js';
import * as S from '../engine/state.js';
import { G, X } from '../engine/state.js';

export const V = {
  me: 0, sel: [], hex: -1, hover: -1, mode: 'move', layer: '', reach: null, path: null, rail: null, air: null, mis: 'recon', busy: false, tgt: null,
  do: null, // 执行命令，由主程序提供
  opt: { grid: 1, names: 1, rails: 1, rivers: 1, ctrl: 1, units: 1, sound: 1, speed: 1, report: 1, front: 1, hqline: 1, plan: 1, style: 1 },
};
try { Object.assign(V.opt, JSON.parse(localStorage.getItem('sef-opt') || '{}')); } catch { /* 忽略损坏的本地设置 */ }
export const saveOpt = () => { try { localStorage.setItem('sef-opt', JSON.stringify(V.opt)); } catch { /* 隐私模式下不可用 */ } };

let reveal = new Set();
export const setReveal = h => reveal.add(h);
export const clearReveal = () => { reveal = new Set(); };
/** 对敌情等级：0 未知 1 有动静 2 判明兵种 3 估计兵力 4 完全掌握 */
export function det(h, me = V.me) {
  if (!G.fow || G.own[h] === undefined) return 4;
  let d = G.rec[me][h] || 0;
  if (X.zoc[me][h]) d = Math.max(d, 3);
  if (reveal.has(h)) d = Math.max(d, 4);
  if (d < 1) { const f = X.fdist?.[1 - me]?.[h]; if (f != null && f <= 1) d = 1; }
  return Math.min(4, d);
}
export const seen = (u, me = V.me) => u.s === me || det(u.h, me) >= 1;
export const selUnits = () => V.sel.map(S.U).filter(u => u && !u.dead && u.h >= 0);
export const zoneWx = h => G.wx[M.zone[h]];
/** 对模糊情报做稳定的估计误差 */
export function blur(v, u, d) { if (d >= 4) return v; const k = ((u.id * 7919 + G.turn * 31) % 100) / 100; const e = d >= 3 ? .18 : .4; return v * (1 - e + 2 * e * k); }
