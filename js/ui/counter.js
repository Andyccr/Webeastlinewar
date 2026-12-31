// 兵牌绘制：北约兵种符号，带缓存
import { TOE } from '../data/toe.js';
import * as S from '../engine/state.js';

export const NAT = {
  G: ['#8b9787', '#1b211a'], S: ['#b5543f', '#fff4e4'], R: ['#c9ab62', '#2a2110'], H: ['#7f8b5c', '#15190c'], I: ['#7fa49a', '#10211d'], V: ['#9aa7b8', '#161d28'], F: ['#c6d0d6', '#1d2b3a'],
};
export const LVX = { XX: 'XX', X: 'X', XXX: 'XXX', II: 'II' };
export const HQX = ['', 'XXX', 'XXXX', 'XXXXX', 'XXXXXX'];
const cache = new Map(); let px = 0;
/** 缓存按像素数封顶（约 32 MB），满了先丢最早画的，免得手机放大后越玩越占内存 */
function keep(k, s) { cache.set(k, s); px += s.width * s.height; if (px > 8e6) for (const [a, b] of cache) { cache.delete(a); px -= b.width * b.height; b.width = b.height = 0; if (px < 6e6) break; } }

/** 兵种符号，画在 (x,y,w,h) 框内 */
export function symbol(c, k, x, y, w, h, col, lv) {
  c.save(); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = Math.max(1, w * .055); c.lineJoin = 'round';
  c.strokeRect(x, y, w, h); c.beginPath(); c.rect(x, y, w, h); c.clip();
  const cx = x + w / 2, cy = y + h / 2; c.beginPath();
  const cross = () => { c.moveTo(x, y); c.lineTo(x + w, y + h); c.moveTo(x + w, y); c.lineTo(x, y + h); };
  const oval = () => { c.moveTo(cx + w * .32, cy); c.ellipse(cx, cy, w * .32, h * .27, 0, 0, 7); };
  if (k === 'inf') cross();
  else if (k === 'arm') oval();
  else if (k === 'mech') { cross(); oval(); }
  else if (k === 'mot') { cross(); c.moveTo(cx, y); c.lineTo(cx, y + h); }
  else if (k === 'cav') { c.moveTo(x, y + h); c.lineTo(x + w, y); }
  else if (k === 'mtn') { cross(); c.stroke(); c.beginPath(); c.moveTo(cx - w * .16, y + h); c.lineTo(cx, y + h * .58); c.lineTo(cx + w * .16, y + h); c.fill(); }
  else if (k === 'art') { c.arc(cx, cy, h * .2, 0, 7); c.fill(); c.beginPath(); }
  else if (k === 'fort') { const s = w / 5; c.moveTo(x, cy + h * .15); for (let i = 0; i < 5; i++) { const a = x + i * s, t = i % 2 ? cy - h * .15 : cy + h * .15; c.lineTo(a, t); c.lineTo(a + s, t); } }
  else if (k === 'abn') { cross(); c.moveTo(cx - w * .16, y + h); c.arc(cx - w * .08, y + h, w * .08, Math.PI, 0); c.arc(cx + w * .08, y + h, w * .08, Math.PI, 0); }
  else if (k === 'lt') { cross(); c.moveTo(x, cy); c.lineTo(x + w * .2, cy); c.moveTo(x + w * .8, cy); c.lineTo(x + w, cy); }
  else if (k === 'sec') { c.moveTo(x, y + h); c.lineTo(x + w, y); c.moveTo(x, y + h * .55); c.lineTo(x + w * .45, y); }
  else if (k === 'hq') { c.font = `600 ${h * .8}px "Barlow Condensed",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(lv >= 4 ? '★' : 'HQ', cx, cy + h * .06); }
  c.stroke(); c.restore();
}
/** 取得边长 z 像素的兵牌图像（按设备像素） */
export function sprite(u, z, o = {}) {
  const T = u.t === 'hq' ? null : TOE[u.t], d = o.det ?? 4;
  const a = o.a, df = o.d, mp = o.mp; const flags = (u.st || 0) + (u.iso && d >= 3 ? 'i' : '') + (o.own && u.sup < 35 ? 'l' : '') + (o.done ? 'D' : '') + (o.sel ? 'S' : '');
  const key = d < 2 ? `?${u.s}|${z}|${flags}` : [u.c, u.g, u.t, u.lv, z, a, df, mp, flags, d >= 3 ? u.ab : ''].join('|');
  let s = cache.get(key); if (s) return s;
  s = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(z + 4, z + 4) : Object.assign(document.createElement('canvas'), { width: z + 4, height: z + 4 });
  const c = s.getContext('2d'), [bg, fg] = d < 2 ? (u.s ? NAT.S : NAT.G) : NAT[u.c] || NAT.G; const r = Math.max(1, z * .06);
  c.fillStyle = 'rgba(0,0,0,.45)'; rr(c, 2.5, 3, z, z, r); c.fill();
  const g = c.createLinearGradient(0, 0, 0, z); g.addColorStop(0, tint(bg, 18)); g.addColorStop(1, tint(bg, -14)); c.fillStyle = g; rr(c, .5, .5, z, z, r); c.fill();
  c.strokeStyle = o.sel ? '#ffd76a' : 'rgba(12,14,10,.85)'; c.lineWidth = o.sel ? Math.max(2, z * .06) : 1; c.stroke();
  if (u.g && d >= 2 && z > 18) { c.fillStyle = u.s ? '#f3c74e' : '#20241d'; c.fillRect(1, 1.5, Math.max(2, z * .07), z - 1.5); }
  if (z < 17) { if (T && d >= 2 && (T.sym === 'arm' || T.sym === 'mech')) { c.fillStyle = fg; c.beginPath(); c.ellipse(z / 2, z / 2, z * .3, z * .18, 0, 0, 7); c.fill(); } else if (!T && d >= 2) { c.fillStyle = fg; c.fillRect(z * .25, z * .35, z * .5, z * .3); } keep(key, s); return s; }
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
  if (d < 2) { c.font = `600 ${z * .6}px "Barlow Condensed",sans-serif`; c.fillText('?', z / 2, z * .54); keep(key, s); return s; }
  const sw = z * .52, sh = z * .33, sx = (z - sw) / 2, sy = z * .235;
  c.font = `600 ${z * .17}px "Barlow Condensed",sans-serif`; c.fillText(T ? T.lv : HQX[u.lv], z / 2, z * .135);
  symbol(c, T ? T.sym : 'hq', sx, sy, sw, sh, fg, u.lv);
  if (z >= 34 && d >= 3 && u.ab) { c.save(); c.translate(z * .9, z * .4); c.rotate(-Math.PI / 2); c.font = `500 ${z * .16}px "Barlow Condensed",sans-serif`; c.fillText(String(u.ab).slice(0, 5), 0, 0); c.restore(); }
  c.font = `600 ${z * .3}px "Barlow Condensed",sans-serif`;
  if (T) { if (d >= 3 && df != null) c.fillText(a != null ? `${a}·${df}` : `${df}`, z / 2, z * .79); } else if (mp != null) c.fillText(mp, z / 2, z * .79);
  if (T && mp != null && z >= 34) { c.font = `500 ${z * .16}px "Barlow Condensed",sans-serif`; c.fillText(mp, z * .12, z * .4); }
  // 状态角标
  if (u.iso && d >= 3) { c.fillStyle = '#e8462c'; c.beginPath(); c.arc(z - z * .1, z * .1, z * .09, 0, 7); c.fill(); }
  else if (o.own && T && u.sup < 35) { c.fillStyle = '#f0a62e'; c.beginPath(); c.arc(z - z * .1, z * .1, z * .08, 0, 7); c.fill(); }
  if (u.st === 1) bar(c, z, '#4f86c6'); else if (u.st === 2) bar(c, z, '#e8462c'); else if (u.st === 3) bar(c, z, '#d8dde0');
  if (o.done) { c.fillStyle = 'rgba(10,12,8,.34)'; rr(c, .5, .5, z, z, r); c.fill(); }
  keep(key, s); return s;
}
export const clearSprites = () => { cache.clear(); px = 0; };
const bar = (c, z, k) => { c.fillStyle = k; c.fillRect(1, z - z * .06, z - 1, z * .06); };
export function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
export function tint(hex, k) { const n = parseInt(hex.slice(1), 16); const f = v => Math.max(0, Math.min(255, v + k)); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; }
const url = new Map();
/** HTML 中使用的兵牌小图 */
export function badge(u, z = 34, d = 4) {
  const k = [u.c, u.g, u.t, u.lv, z, d >= 3 ? u.ab : '', d < 2 ? u.s : ''].join('|'), r = url.get(k); if (r) return tag(z, `src="${r}"`); if (!now) setTimeout(() => { now = 0; }); if (now++ < 24) return tag(z, `src="${make(k, u, z, d)}"`);
  let id = ids.get(k); if (id == null) ids.set(k, id = ids.size); if (!todo.size) requestAnimationFrame(fill); todo.set(id, [k, u, z, d]); return tag(z, `data-bk="${id}"`);
}
// 长名单里的小图很多：一次先画 24 个，其余在窗口打开之后分批补上
let now = 0, bc = null; const ids = new Map(), todo = new Map(), tag = (z, a) => `<img class="bdg" width="${z}" height="${z}" alt="" ${a}>`;
function make(k, u, z, d) { const s = sprite({ ...u, st: 0, iso: 0, sup: 99 }, z * 2, { det: d }); bc = bc || document.createElement('canvas'); bc.width = bc.height = z * 2 + 4; bc.getContext('2d').drawImage(s, 0, 0); const r = bc.toDataURL(); url.set(k, r); return r; }
function fill() { const t = performance.now(); for (const [id, a] of todo) { if (performance.now() - t > 10) break; todo.delete(id); const L = document.querySelectorAll(`img[data-bk="${id}"]`); if (!L.length) continue; const r = url.get(a[0]) || make(...a); for (const e of L) { e.src = r; delete e.dataset.bk; } } if (todo.size) requestAnimationFrame(fill); }
export const cvs = (u, me, blur) => { const f = x => x < 1 && x > 0 ? '1' : String(Math.round(x)); return [f(blur(S.cv(u, 'a'))), f(blur(S.cv(u, 'd')))]; };
