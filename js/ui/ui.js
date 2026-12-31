// 界面工具：窗口、提示、事件委托、格式化
import { G } from '../engine/state.js';
export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const nf = x => Math.round(x).toLocaleString('en-US');
/** 人数：万为单位 */
export const wan = x => x >= 1e8 ? (x / 1e8).toFixed(2) + '亿' : x >= 1e4 ? (x / 1e4).toFixed(x >= 1e6 ? 0 : 1) + '万' : nf(x);
export const pc = x => Math.round(x * 100) + '%';
export const N = (x, c = '') => `<span class="n ${c}">${x}</span>`;
export const D = d => { const [y, m, z] = d.toISOString().slice(0, 10).split('-').map(Number); return `${y}年${m}月${z}日`; };
export const act = {}; // 名称 -> 处理函数(参数数组, 元素, 事件)
export const on = o => Object.assign(act, o);
document.addEventListener('click', e => { const t = e.target.closest('[data-a]'); if (!t || t.disabled) return; const [k, ...p] = t.dataset.a.split(':'); if (act[k]) act[k](p, t, e); });
document.addEventListener('change', e => { const t = e.target.closest('[data-c]'); if (!t) return; const [k, ...p] = t.dataset.c.split(':'); act[k]?.(p, t, e); });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role=button][data-a]')) { e.preventDefault(); e.target.click(); } });

const stack = []; // 已打开的窗口
const box = () => $('#wins');
/** 打开窗口。render 返回 {t 标题, h 正文, f 底栏, w 宽度, more 长表其余各行的生成函数，窗口打开后分批补进 tbody} */
export function open(id, render, { modal = false, onClose } = {}) { const i = stack.findIndex(x => x.id === id); if (i >= 0) stack.splice(i, 1); stack.push({ id, render, modal, onClose, back: document.activeElement, top: 0 }); draw(true); }
export function draw(fresh) {
  const w = stack.at(-1), b = box(); if (!w) { b.innerHTML = ''; return; }
  const old = $('.bd', b); const keep = fresh ? w.top : old?.scrollTop || 0; const f0 = document.activeElement?.dataset?.a; const r = w.render(); let mo = r.more || [], n0 = keep > 0 ? mo.length : 0; if (n0) { r.h = r.h.replace('<!--more-->', () => mo.map(f => f()).join('')); mo = []; }
  const kept = new Map([...b.querySelectorAll('[data-keep]')].map(i => [i.dataset.keep, [i.value, i === document.activeElement, i.selectionStart]]));
  b.innerHTML = `<div class="scrim" ${w.modal ? '' : 'data-a="scrim"'}><section class="win${r.w < 500 ? ' ask' : ''}" role="dialog" aria-modal="true" aria-label="${esc(r.t)}" style="--w:${r.w || 880}px"><header><h2>${r.t}</h2>${w.modal ? '' : '<button class="x" data-a="close" aria-label="关闭">✕</button>'}</header><div class="bd" tabindex="-1">${r.h}</div>${r.f ? `<footer>${r.f}</footer>` : ''}</section></div>`;
  const n = $('.bd', b); if (mo.length) { const tb = $('tbody', n); let i = 0; const add = () => { if (!tb.isConnected) return; const t0 = performance.now(); let s = ''; do s += mo[i++](); while (i < mo.length && (i % 40 || performance.now() - t0 < 4)); tb.insertAdjacentHTML('beforeend', s); if (i < mo.length) requestAnimationFrame(add); }; requestAnimationFrame(add); }
  n.scrollTop = keep; (f0 && b.querySelector(`[data-a="${CSS.escape(f0)}"]`) || $('footer .pri,footer .war', b) || n).focus({ preventScroll: true });
  for (const i of b.querySelectorAll('[data-keep]')) { const k = kept.get(i.dataset.keep); if (k) { i.value = k[0]; if (k[1]) { i.focus({ preventScroll: true }); try { i.setSelectionRange(k[2], k[2]); } catch { /* 非文本框 */ } } } }
}
export const isOpen = id => id ? stack.some(x => x.id === id) : stack.length > 0;
export const topWin = () => stack.at(-1);
export function close(id) { const i = id ? stack.findIndex(x => x.id === id) : stack.length - 1; if (i < 0) return; const [w] = stack.splice(i, 1); w.onClose?.(); draw(true); if (!stack.length && w.back?.isConnected) w.back.focus({ preventScroll: true }); }
export function closeAll() { while (stack.length) { const w = stack.pop(); w.onClose?.(); } draw(); }
on({ close: () => close(), scrim: (p, t, e) => { if (e.target === t && !topWin().modal) close(); } });
export function toast(m, err) { const d = document.createElement('div'); d.textContent = m; if (err) d.className = 'err'; $('#toasts').append(d); while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove(); setTimeout(() => d.remove(), err ? 4200 : 3200); }
export const confirmBox = (t, h, ok, yes = '确定', cls = 'pri', alt) => { act._yes = () => { close('ask'); ok(); }; act._alt = () => { close('ask'); alt[1](); }; open('ask', () => ({ t, h: `<p style="margin:4px 0 6px;line-height:1.75">${h}</p>`, w: 460, f: `<button data-a="close">取消</button>${alt ? `<button data-a="_alt">${alt[0]}</button>` : ''}<button class="${cls}" data-a="_yes">${yes}</button>` })); };
export const bar = (v, c) => `<span class="mb"><i style="width:${Math.max(0, Math.min(100, v))}%;${c ? `background:${c}` : ''}"></i></span>`;
export const col = v => v > 60 ? 'var(--ok)' : v > 32 ? 'var(--am)' : 'var(--bad)';
/** 折线图：series [{n,c,v:[]}] */
/** ref：参考线 [数值, 名称]；给出时纵轴只取数据和相邻参考线的范围，不从 0 开始 */
export function chart(series, labels, h = 210, ref = null) {
  const small = innerWidth < 620, W = small ? 420 : 820, L = small ? 40 : 52, B = 24, V = series.flatMap(s => s.v), lo = Math.min(...V), hi = Math.max(...V), up = ref ? Math.min(...ref.map(r => r[0]).filter(x => x > hi)) : 0, dn = ref ? Math.max(...ref.map(r => r[0]).filter(x => x < lo)) : 0, a = isFinite(dn) ? dn : lo, b = isFinite(up) ? up : hi, pad = Math.max(4, (b - a) * .12), m0 = ref ? Math.max(0, a - pad) : 0, mx = ref ? b + pad : Math.max(1, hi) * 1.08, n = Math.max(2, labels.length), X = i => L + (W - L - 12) * i / (n - 1), Y = v => h - B - (h - B - 12) * (v - m0) / (mx - m0); const st = nice((mx - m0) / 4); let g = '', tl = '';
  let py = 1e9; if (ref) for (const [v, t] of ref.slice().sort((a, b) => a[0] - b[0])) { if (v < m0 || v > mx) continue; const lb = py - Y(v) > 15; if (lb) py = Y(v); tl += lb ? `<text x="${L + 6}" y="${Y(v) - 5}" style="paint-order:stroke;stroke:#22251d;stroke-width:4px">${t}</text>` : ''; g += `<line x1="${L}" x2="${W - 12}" y1="${Y(v)}" y2="${Y(v)}" stroke="#8a8468" stroke-dasharray="5 4"/>${lb ? `<text x="${L - 7}" y="${Y(v) + 4}" text-anchor="end">${v}</text>` : ''}`; }
  else for (let v = 0; v <= mx; v += st) g += `<line x1="${L}" x2="${W - 12}" y1="${Y(v)}" y2="${Y(v)}" stroke="#3a4032"/><text x="${L - 7}" y="${Y(v) + 4}" text-anchor="end">${v >= 1e4 ? v / 1e4 + '万' : v}</text>`;
  const k = Math.max(1, Math.ceil(n / (small ? 4 : 8))); labels.forEach((t, i) => { if (i % k === 0) g += `<text x="${X(i)}" y="${h - 6}" text-anchor="middle">${t}</text>`; });
  return `<div class="row" style="gap:18px;font-size:13px">${series.map(s => `<span><i style="display:inline-block;width:14px;height:3px;background:${s.c};vertical-align:middle;margin-right:6px"></i>${s.n}</span>`).join('')}</div><svg viewBox="0 0 ${W} ${h}" style="width:100%;font:12px var(--num);fill:#a9a992">${g}${series.map(s => `<polyline points="${s.v.map((v, i) => X(i) + ',' + Y(v)).join(' ')}" fill="none" stroke="${s.c}" stroke-width="2.4" stroke-linejoin="round"/>${s.v.length === 1 ? `<circle cx="${X(0)}" cy="${Y(s.v[0])}" r="3" fill="${s.c}"/>` : ''}`).join('')}${tl}</svg>`;
}
const nice = x => { const p = 10 ** Math.floor(Math.log10(x)); const f = x / p; return Math.max(1, (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p); };
export { G };
