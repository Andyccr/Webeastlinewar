// 战略抉择：到日子提出，逾期按史实办理。G.ch = {q: {抉择: 提出的周次}, d: [{k, i, s, t, au}] 已定, m: [{s, k, v, to}] 生效中的增减}
import { M } from './geo.js';
import { CHOICES } from '../data/choices.js';
import * as S from './state.js';
import { G, log, rng, ym } from './state.js';
import { rosters, center } from './army.js';
import { request } from './theater.js';

/** 逾期几周后自动决定；电脑按史实行事的机会 */
export const WAIT = 3, HIST = .6;
export const chOn = () => !G.box;
export const byKey = k => CHOICES.find(c => c.k === k);
/** 等待本方决定的抉择 */
export const pending = s => CHOICES.filter(c => c.s === s && G.ch?.q[c.k] != null);
export const histOf = c => Math.max(0, c.o.findIndex(o => o.hist));
export const daysLeft = c => G.ch.q[c.k] + WAIT - G.turn;
const ZN = { N: '北部', C: '中部', S: '南部', A: '全部' }, sg = (v, u = '') => `${v > 0 ? '+' : '−'}${Math.abs(v)}${u}`;
/** 所在地段：以列宁格勒以南和库尔斯克一线为界 */
const zone = h => M.lat[h] > 56.8 ? 'N' : M.lat[h] > 51.6 ? 'C' : 'S';
const MN = { rail: '铁路货运', truck: '卡车补充', men: '新增兵员和军备', tk: '战车产量', air: '飞机产量', mp: '部队机动力', cold: '严冬冻伤和疲劳', dig: '防线工程进度' };
/** 效果的文字：[说明, 是否有利] */
export function fxText([t, a, b, c]) {
  if (t === 'mod') return [`${MN[a]} ${sg(Math.round(b * 100), '%')}，${c} 周`, a === 'cold' ? b < 0 : b > 0]; if (t === 'ap') return [`行政点 ${sg(a)}`, a > 0]; if (t === 'men') return [`人力储备 ${sg(a, ' 千')}`, a > 0];
  if (t === 'rein') return [`四周后到达 ${b} 个步兵师，不花行政点`, true]; const z = `${ZN[a]}${t === 'prep' ? '集团军' : '部队'}`; return [`${z}${{ prep: '战役准备', fat: '疲劳', mor: '士气' }[t]} ${sg(b)}`, t === 'fat' ? b < 0 : b > 0];
}
function apply(s, [t, a, b, c]) {
  if (t === 'mod') G.ch.m.push({ s, k: a, v: b, to: G.turn + c }); else if (t === 'ap') G.pool[s].ap = Math.min(300, G.pool[s].ap + a); else if (t === 'men') G.pool[s].men += a * 1e3; else if (t === 'rein') { for (let i = 0; i < b; i++) if (request(s, a, 1)) break; }
  else if (t === 'prep') { for (const [id, L] of rosters(s)) if (a === 'A' || zone(center(L)) === a) { const q = S.U(id); q.prep = Math.max(0, Math.min(100, (q.prep || 0) + b)); } }
  else for (const u of S.divs(s)) if (a === 'A' || zone(u.h) === a) { if (t === 'fat') u.fat = Math.max(0, Math.min(100, u.fat + b)); else u.mor = Math.max(15, u.mor + b); }
}
/** 作出决定。返回错误文本或 null */
export function pick(s, k, i, au = 0) {
  const c = byKey(k); if (!c || c.s !== s || G.ch?.q[k] == null) return '这件事已经决定了'; const o = Number.isInteger(i) && c.o[i]; if (!o) return '没有这个选项';
  delete G.ch.q[k]; G.ch.d.push({ k, i, s, t: G.turn, au }); for (const f of o.fx) apply(s, f); log('hq', s, `${c.n}：${au === 1 ? '逾期未定，参谋部决定' : '统帅部决定'}${o.n}`); return null;
}
/** 每周开始：清掉过期的影响，提出新的抉择，电脑当场决定 */
export function choiceStep(s) {
  if (!chOn()) return; const Q = G.ch ||= { q: {}, d: [], m: [] }, y = ym(); Q.m = Q.m.filter(x => x.to > G.turn);
  for (const c of CHOICES) if (c.s === s && Q.q[c.k] == null && y >= c.from && y <= c.to && !Q.d.some(d => d.k === c.k)) Q.q[c.k] = G.turn;
  for (const c of pending(s)) if (!G.human[s]) { const h = histOf(c), n = c.o.length; pick(s, c.k, rng.p(HIST) ? h : (h + 1 + rng.i(n - 1)) % n, 2); } else if (daysLeft(c) <= 0) pick(s, c.k, histOf(c), 1);
}
