// 快速查找：城市、部队、将领、窗口、图层与手册，输入几个字即可跳转
import { M, placeName } from '../engine/geo.js';
import { TOE } from '../data/toe.js';
import * as S from '../engine/state.js';
import { G } from '../engine/state.js';
import { V, det } from './view.js';
import { badge } from './counter.js';
import { $, act, on, open, isOpen, closeAll, esc } from './ui.js';
import { WINS, LAY } from './panels.js';
import { TABS, page } from './help.js';
import { helpAt } from './windows.js';

const MAX = 24; let q = '', at = 0, L = [], recent = [], heads = null;
/** 手册各节标题，只在第一次查找时整理 */
const topics = () => heads ||= TABS.flatMap(([k, n]) => [{ n: `手册：${n}`, a: `fhelp:${k}`, k: '手册' }, ...[...page(k).matchAll(/<h3[^>]*>([^<]+)<\/h3>/g)].map((m, i) => ({ n: m[1], sub: n, a: `fhelp:${k}:${i}`, k: '手册' }))]);
/** 当前能查到的全部条目。敌军只列已判明番号的 */
export function items() {
  const o = []; for (const c of M.cities) if (S.active(c.h)) o.push({ n: c.n, alt: c.id, sub: `${S.sname[G.own[c.h]]}控制`, a: `goto:${c.h}`, k: '城市', w: 1 + Math.min(1, (c.vp || 0) / 20) });
  for (const u of G.u) {
    if (u.dead || u.h < 0) continue; const own = u.s === V.me; if (!own && det(u.h) < 3) continue; const l = u.t === 'hq' ? S.leaderOf(u) : null;
    o.push({ n: u.n, sub: `${own ? '' : '敌军，'}${placeName(u.h)}附近`, a: own ? `gounit:${u.id}` : `goto:${u.h}`, k: own ? u.t === 'hq' ? '司令部' : '部队' : '敌军', u, w: own ? u.t === 'hq' ? .8 : .6 : .2 });
    if (l?.n && own) o.push({ n: l.n, sub: u.n, a: `gounit:${u.id}`, k: '将领', w: .9 });
  }
  for (const a of G.air) if (a.s === V.me && a.h >= 0) o.push({ n: a.n, sub: `${placeName(a.h)}附近`, a: `goto:${a.h}`, k: '航空队', w: .7 });
  for (const [k, n] of [...WINS, ['choice', '战略抉择'], ['duty', '日常事务代管'], ['wx', '天气预报']]) o.push({ n, sub: '打开窗口', a: `fwin:${k}`, k: '窗口', w: 1.5 }); for (const [k, n] of LAY) o.push({ n, sub: '切换图层', a: `flay:${k}`, k: '图层', w: 1.2 }); return o.concat(topics());
}
/** 匹配程度：完全相同、开头、连续出现、依次出现。数字必须整段相同，避免“16”找出“116” */
export function score(n, s) {
  n = n.toLowerCase(); if (n === s) return 100; const i = n.indexOf(s), D = /\d/, cut = (i, e) => (D.test(s[0]) && D.test(n[i - 1] || '')) || (D.test(s.at(-1)) && D.test(n[e] || ''));
  if (i >= 0) return (cut(i, i + s.length) ? 30 : i ? 70 : 85) - Math.min(10, (n.length - s.length) * .5);
  let p = 0; for (const t of s.match(/\d+|\D/g)) { let j = n.indexOf(t, p); while (j >= 0 && D.test(t) && (D.test(n[j - 1] || '') || D.test(n[j + t.length] || ''))) j = n.indexOf(t, j + 1); if (j < 0) return 0; p = j + t.length; } return 50 - Math.min(15, n.length - s.length);
}
export function find(text) {
  const s = text.toLowerCase().replace(/\s+/g, ''); if (!s) return []; const R = []; for (const x of items()) { const v = Math.max(score(x.n, s), x.alt && s.length > 1 ? score(x.alt, s) * (x.alt.startsWith(s) ? 1 : 0) : 0); if (v > 0) R.push([v + (x.w || 0) * 6, x]); }
  return R.sort((a, b) => b[0] - a[0]).slice(0, MAX).map(x => x[1]);
}
const alive = x => !x.u || (!x.u.dead && x.u.h >= 0 && S.U(x.u.id) === x.u && (x.u.s === V.me || det(x.u.h) >= 3));
function list() {
  L = q.trim() ? find(q) : recent.filter(alive); at = Math.max(0, Math.min(at, L.length - 1));
  if (!L.length) return `<p class="mu">${q.trim() ? '没有找到。敌军要侦察到番号后才能查到。' : '可以输入城市、部队番号、将领、窗口或手册里的词，例如“基辅”“16装甲”“补给”。城市也认英文名。'}</p>`;
  return (q.trim() ? '' : '<p class="mu" style="margin:0 0 4px">最近查找</p>') + L.map((x, i) => `<button class="fr${i === at ? ' on' : ''}" data-a="fgo:${i}">${x.u ? badge(x.u, 26) : '<i></i>'}<b>${esc(x.n)}</b><span class="mu">${esc(x.sub || '')}</span><em>${x.k}</em></button>`).join('');
}
const redraw = () => { const e = $('#fl'); if (!e) return; e.innerHTML = list(); $('.fr.on', e)?.scrollIntoView({ block: 'nearest' }); };
const win = () => ({ t: '查找', w: 620, h: `<input id="fq" class="fq" type="search" data-keep="fq" value="${esc(q)}" placeholder="城市、番号、将领、窗口" aria-label="查找" autocomplete="off" spellcheck="false" enterkeyhint="go"><div id="fl">${list()}</div>` });
export function finder() { q = ''; at = 0; open('find', win); $('#fq')?.focus({ preventScroll: true }); }
document.addEventListener('input', e => { if (e.target.id === 'fq') { q = e.target.value; at = 0; redraw(); } });
document.addEventListener('keydown', e => {
  if (e.target.id !== 'fq' || e.isComposing || e.keyCode === 229) return; const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (d) { e.preventDefault(); if (L.length) at = (at + d + L.length) % L.length; redraw(); } else if (e.key === 'Enter') { e.preventDefault(); if (L[at]) act.fgo([at]); }
});
on({
  find: () => { if (!isOpen('find')) finder(); },
  fgo: ([i]) => { const x = L[+i]; if (!x) return; recent = [x, ...recent.filter(y => y.a !== x.a || y.n !== x.n)].slice(0, 8); const [k, ...p] = x.a.split(':'); act[k](p); },
  fwin: ([k]) => { closeAll(); act.win([k]); }, flay: ([k]) => { closeAll(); if (V.layer !== k) act.layer([k]); },
  fhelp: ([k, i]) => { closeAll(); helpAt(k); if (i != null) document.querySelectorAll('#wins .help h3')[+i]?.scrollIntoView({ block: 'start' }); },
});
export const resetFind = () => { recent = []; };
