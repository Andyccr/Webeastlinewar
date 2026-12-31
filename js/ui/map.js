// 地图渲染：卫星底图、天气、路网、战线、兵牌、覆盖层与动画
import { weekAgo } from '../engine/chron.js';
import { dirAt } from '../engine/air.js';
import { M, dist, hexAtKm, llKm } from '../engine/geo.js';
import { AIR } from '../data/equip.js';
import { SCEN } from '../data/scen.js';
import * as S from '../engine/state.js';
import { G, X } from '../engine/state.js';
import { supplyMap, depotCap } from '../engine/supply.js';
import { vp } from '../engine/turn.js';
import { armies, armyOf, rosters, order, center as mid, prep, ORD } from '../engine/army.js';
import { V, det, selUnits, blur } from './view.js';
import { sprite, cvs } from './counter.js';
import { beaches } from '../engine/sea.js';
import { ready, resRange } from '../engine/reserve.js';
import { targets, chances, grade, GCOL, rt, risks, holes, peril, PNAME } from './odds.js';

const FONT = '"Sef Serif","Songti SC","Noto Serif CJK SC","SimSun",serif', NUM = '"Barlow Condensed","Arial Narrow",sans-serif';
let cv, cx, base, bx, mini, mx, dpr = 1, W = 0, H = 0; const tiles = {}; let low = {}, fx = [], raf = 0, dB = true, dA = true, zonePix, snowC, mudC, wxKey = '', supC = null, chgC = null, oddC = null;
/** 全图缩略底图，供战史回放使用 */
export const lowMap = snow => lowOf(snow ? 'w' : 's');
/** 冬季缩略图用到时才下载，没到之前先用夏季的 */
let lowW = 0; function lowOf(k) { if (k === 'w' && !low.w && !lowW) { lowW = 1; img('assets/map/w_low.webp').then(i => { low.w = i; gver++; invalidate(); }, () => { setTimeout(() => { lowW = 0; }, 4000); }); } return low[k] || low.s; }
export const view = { x: 1300, y: 1000, z: .6 };
const TW = 871, TH = 852, KP = 2; // 底图每公里像素
const RAD = Math.PI / 180, COR = [...Array(6)].map((_, i) => [Math.cos((30 + 60 * i) * RAD), Math.sin((30 + 60 * i) * RAD)]);
// 方向 d 的边：角点下标（E NE NW W SW SE）
const EDGE = [[5, 0], [4, 5], [3, 4], [2, 3], [1, 2], [0, 1]];

const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
export async function initMap(canvas, minimap) {
  cv = canvas; cx = cv.getContext('2d', { alpha: false }); base = document.createElement('canvas'); bx = base.getContext('2d', { alpha: false }); mini = minimap; mx = mini.getContext('2d');
  low.s = await img('assets/map/s_low.webp');
  const w = Math.ceil(M.wkm / 12.5), h = Math.ceil(M.hkm / 12.5); zonePix = { w, h, z: new Int8Array(w * h).fill(-1), i: new Int32Array(w * h) };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let i = hexAtKm(Math.min(M.wkm - 14, Math.max(13, x * 12.5 + 6)), Math.min(M.hkm - 16, Math.max(15, y * 12.5 + 6))); zonePix.z[y * w + x] = i < 0 ? 2 : M.zone[i]; zonePix.i[y * w + x] = i; }
  addEventListener('resize', resize); resize();
}
function tile(k, x, y) { const n = `${k}${x}_${y}`; let t = tiles[n]; if (t) return t.ok ? t.i : null; t = tiles[n] = { ok: 0 }; img(`assets/map/${n}.webp`).then(i => { t.i = i; t.ok = 1; gver++; farOk = near.ok = false; dirty(); }, () => { setTimeout(() => delete tiles[n], 4000); }); return null; }
export function resize() { dpr = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; for (const c of [cv, base]) { c.width = W * dpr; c.height = H * dpr; } farOk = near.ok = false; near.gk = ''; clamp(); dirty(); }
export const minZ = () => Math.max(.18, Math.min(W / M.wkm, H / M.hkm) * .94);
export function clamp() {
  view.z = Math.max(minZ(), Math.min(5.2, view.z)); const hw = W / 2 / view.z, hh = H / 2 / view.z; let [x0, y0, x1, y1] = [0, 0, M.wkm, M.hkm]; if (G?.box) { const b = boxKm(); x0 = b[0] - 160; y0 = b[1] - 160; x1 = b[2] + 160; y1 = b[3] + 160; } const pad = 140 / view.z;
  view.x = x1 - x0 + pad * 2 < hw * 2 ? (x0 + x1) / 2 : Math.max(x0 + hw - pad, Math.min(x1 - hw + pad, view.x)); view.y = y1 - y0 + pad < hh * 2 ? (y0 + y1) / 2 : Math.max(y0 + hh - pad / 2, Math.min(y1 - hh + pad / 2, view.y));
}
export function boxKm() { const [w, s, e, n] = G.box; const p = [llKm(w, n), llKm(e, n), llKm(w, s), llKm(e, s)]; return [Math.max(0, Math.min(p[0][0], p[2][0])), Math.max(0, Math.min(p[0][1], p[1][1])), Math.min(M.wkm, Math.max(p[1][0], p[3][0])), Math.min(M.hkm, Math.max(p[2][1], p[3][1]))]; }
export function fit() { if (G.box) { const b = boxKm(); view.x = (b[0] + b[2]) / 2; view.y = (b[1] + b[3]) / 2; view.z = Math.min(W / (b[2] - b[0]), H / (b[3] - b[1])) * .95; } else { view.x = M.wkm / 2; view.y = M.hkm / 2; view.z = minZ(); } clamp(); dirty(); }
export const sx = k => (k - view.x) * view.z + W / 2, sy = k => (k - view.y) * view.z + H / 2;
export const hexAt = (px, py) => hexAtKm((px - W / 2) / view.z + view.x, (py - H / 2) / view.z + view.y);
export function zoomAt(px, py, f) { const kx = (px - W / 2) / view.z + view.x, ky = (py - H / 2) / view.z + view.y; view.z *= f; clamp(); zoomed(); view.x = kx - (px - W / 2) / view.z; view.y = ky - (py - H / 2) / view.z; clamp(); dirty(); }
export function pan(dx, dy) { view.x -= dx / view.z; view.y -= dy / view.z; clamp(); dirty(); }
let fly = 0;
export function center(h, z) { const x0 = view.x, y0 = view.y, z0 = view.z, x1 = M.cx[h], y1 = M.cy[h], z1 = z ? Math.max(view.z, z) : view.z, t0 = performance.now(), id = ++fly; if (matchMedia('(prefers-reduced-motion: reduce)').matches) { view.x = x1; view.y = y1; view.z = z1; clamp(); return dirty(); } const st = () => { if (id !== fly) return; const k = Math.min(1, (performance.now() - t0) / 320), e = 1 - (1 - k) ** 3; view.z = z0 + (z1 - z0) * e; view.x = x0 + (x1 - x0) * e; view.y = y0 + (y1 - y0) * e; clamp(); if (z1 !== z0) zoomed(); dirty(); if (k < 1) requestAnimationFrame(st); }; st(); }
export const inView = h => { const x = sx(M.cx[h]), y = sy(M.cy[h]); return x > 60 && x < W - 60 && y > 80 && y < H - 60; };
/** 重绘：a 仅兵牌与覆盖层 */
export function dirty(light) { if (!light) dB = true; dA = true; if (!raf) raf = requestAnimationFrame(frame); }
export function invalidate() { V.odds = V.risk = V.gaps = null; oddC = null; supC = null; chgC = null; miniC = null; farOk = near.ok = false; dirty(); }

/** 最近一次重画花了多少毫秒，观看对方行动时据此放慢重画 */
export let cost = 0;
function frame() {
  raf = 0; if (!G || !W) return; const t0 = performance.now(); if (dB) { drawBase(); dB = false; }
  if (dA || fx.length) { dA = false; cx.setTransform(1, 0, 0, 1, 0, 0); cx.drawImage(base, 0, 0); cx.setTransform(dpr, 0, 0, dpr, 0, 0); drawOver(); drawUnits(); drawNames(); drawTop(); drawFx(); drawMini(); }
  cost = performance.now() - t0; if (fx.length && !raf) raf = requestAnimationFrame(frame);
}
function range() { const hw = W / 2 / view.z + 30, hh = H / 2 / view.z + 30; return [Math.max(0, Math.floor((view.x - hw) / 25)), Math.min(M.cols - 1, Math.ceil((view.x + hw) / 25)), Math.max(0, Math.floor((view.y - hh) / M.rs)), Math.min(M.rows - 1, Math.ceil((view.y + hh) / M.rs))]; }
export function* vis() { const [a, b, c, d] = range(); for (let r = c; r <= d; r++) for (let q = a; q <= b; q++) yield r * M.cols + q; }
function hexPath(c, i, k = 1) { const x = sx(M.cx[i]), y = sy(M.cy[i]), R = M.R * view.z * k; c.moveTo(x + COR[0][0] * R, y + COR[0][1] * R); for (let j = 1; j < 8; j++) { const q = COR[j % 6]; c.lineTo(x + q[0] * R, y + q[1] * R); } } // 不用 closePath：上万个子路径时它特别慢
function edge(c, i, d, k = 1) { const x = sx(M.cx[i]), y = sy(M.cy[i]), R = M.R * view.z * k, [a, b] = EDGE[d]; c.moveTo(x + COR[a][0] * R, y + COR[a][1] * R); c.lineTo(x + COR[b][0] * R, y + COR[b][1] * R); }
function drawTiles(c, k) {
  const z = view.z, X0 = sx(0), Y0 = sy(0);
  if (z * dpr < .62) { c.drawImage(lowOf(k), X0, Y0, M.wkm * z, M.hkm * z); return; }
  for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) { const w = TW / KP * z, h = TH / KP * z, a = X0 + x * w, b = Y0 + y * h; if (a > W || b > H || a + w < 0 || b + h < 0) continue; const t = tile(k, x, y); if (t) c.drawImage(t, a, b, w + .6, h + .6); else { const L = lowOf(k); c.drawImage(L, x * L.width / 6, y * L.height / 5, L.width / 6, L.height / 5, a, b, w + .6, h + .6); } }
}
let wc, wcx;
/** 一维滑动平均，做三遍接近高斯模糊。Safari 的画布没有 filter，所以自己算 */
function soft(A, len, rows, step, stride, r = 2) { const o = new Float32Array(len); for (let k = 0; k < rows; k++) { const b = k * stride, g = i => A[b + Math.max(0, Math.min(len - 1, i)) * step]; let s = 0; for (let i = -r; i <= r; i++) s += g(i); for (let i = 0; i < len; i++) { o[i] = s / (r * 2 + 1); s += g(i + r + 1) - g(i - r); } for (let i = 0; i < len; i++) A[b + i * step] = o[i]; } }
function masks() {
  const k = G.wx.join(''); if (k === wxKey && snowC != null) return; wxKey = k; const mk = f => { const c = document.createElement('canvas'); c.width = zonePix.w; c.height = zonePix.h; const x = c.getContext('2d'), D = x.createImageData(c.width, c.height), A = new Float32Array(zonePix.z.length); for (let i = 0; i < zonePix.z.length; i++) { A[i] = f(G.wx[zonePix.z[i]]); } for (let n = 0; n < 3; n++) { soft(A, c.width, c.height, 1, c.width); soft(A, c.height, c.width, c.width, 1); } A.forEach((v, i) => { D.data[i * 4 + 3] = v; }); x.putImageData(D, 0, 0); return c; };
  snowC = G.wx.some(w => w >= 3) ? mk(w => w >= 3 ? 255 : 0) : null; mudC = G.wx.some(w => w === 1 || w === 2) ? mk(w => w === 2 ? 255 : w === 1 ? 90 : 0) : null; if (!snowC) snowC = false;
}
const FAR = .58; let far = null, farOk = false; 
/** 近景缓存：g 是地面（卫星图、积雪、泥泞），c 是地面加战线等内容。gk 记录地面对应的缩放和天气，ok 表示 c 的内容是最新的 */
const near = { c: null, g: null, gk: '', ok: false, x: 0, y: 0, z: 0, w: 0, h: 0 };
/** 远景：整张地图预先画成一幅，平移缩放时只需贴图 */
function drawBase() {
  masks(); if (view.z >= FAR) { drawNear(); drawCities(bx, [...vis()], 25 * view.z); return; }
  if (!farOk || !inFar() || wantFd() !== fd) paintFar();
  bx.setTransform(dpr, 0, 0, dpr, 0, 0); bx.fillStyle = '#1d2a30'; bx.fillRect(0, 0, W, H); bx.imageSmoothingQuality = 'medium'; bx.drawImage(far, sx(0), sy(0), M.wkm * view.z, M.hkm * view.z); drawCities(bx, [...vis()], 25 * view.z);
}
/** 视野落在远景图上的像素范围，四周多留一些 */
let fr = [0, 0, 0, 0], fd = 1; const FM = { x: 0, y: 0, z: FAR };
/** 看全图时远景缓存用一半的分辨率就够清楚，省四分之三的像素。缩放手势进行中不换 */
const wantFd = () => zooming() && far ? fd : view.z <= FAR / 2 ? dpr / 2 : dpr;
function farView() { const fw = Math.ceil(M.wkm * FAR) * fd, fh = Math.ceil(M.hkm * FAR) * fd, k = FAR * fd, a = (x, hi) => Math.max(0, Math.min(hi, Math.round(x))), hw = W / 2 / view.z, hh = H / 2 / view.z; return [a((view.x - hw) * k, fw), a((view.y - hh) * k, fh), a((view.x + hw) * k, fw), a((view.y + hh) * k, fh)]; }
/** 重画远景里看得见的部分。地面只随天气变，存成一幅；战线和图层变化时只重画看得见的范围，拖到外面再补 */
function paintFar() { const d0 = dpr, d = wantFd(); if (d !== fd) farOk = false; dpr = fd = d; try { paintFar1(farView()); } finally { dpr = d0; } }
function paintFar1(q) {
  const fw = Math.ceil(M.wkm * FAR), fh = Math.ceil(M.hkm * FAR), pw = Math.floor(fw * dpr), ph = Math.floor(fh * dpr), key = [dpr, wxKey, gver].join(); FM.x = M.wkm / 2; FM.y = M.hkm / 2;
  for (const k of ['far', 'gd']) { const c = k === 'far' ? far = far || document.createElement('canvas') : gd.c = gd.c || document.createElement('canvas'); if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; gd.k = ''; farOk = false; } }
  if (gd.k !== key) { withView(FM.x, FM.y, fw, fh, () => withZ(FAR, () => { const x = c2(gd.c); x.setTransform(dpr, 0, 0, dpr, 0, 0); ground(x, gd.c); })); gd.k = [dpr, wxKey, gver].join(); farOk = false; for (const c of [wc, wt]) if (c) c.width = c.height = 0; }
  const mx = Math.round((q[2] - q[0]) * .12), my = Math.round((q[3] - q[1]) * .12), R = [Math.max(0, q[0] - mx), Math.max(0, q[1] - my), Math.min(pw, q[2] + mx), Math.min(ph, q[3] + my)]; const L = [], [a, b, c, d] = fr;
  if (farOk) { R[0] = Math.min(R[0], a); R[1] = Math.min(R[1], b); R[2] = Math.max(R[2], c); R[3] = Math.max(R[3], d); L.push([R[0], R[1], a - R[0], R[3] - R[1]], [c, R[1], R[2] - c, R[3] - R[1]], [a, R[1], c - a, b - R[1]], [a, d, c - a, R[3] - d]); } else L.push([R[0], R[1], R[2] - R[0], R[3] - R[1]]); // 内容没变时只补画新露出的边
  withZ(FAR, () => { for (const q of L) strip(far, q, overlay, gd.c, FM); }); fr = R; farOk = true;
}
function withZ(z, f) { const z0 = view.z; view.z = z; try { f(); } finally { view.z = z0; } }
/** 近景：比屏幕多画一圈。平移时只贴图，移出这一圈后把旧画面挪过来，只补画新露出的边；内容变化时地面不重画；缩放手势进行中先拉伸旧画面，停下来再画清楚 */
function drawNear() {
  const n = near, z = view.z, key = [z, W, H, dpr, wxKey, gver].join(), dx = (n.x - view.x) * z, dy = (n.y - view.y) * z, same = n.gk === key;
  if (same && Math.abs(dx) * 2 <= n.w - W && Math.abs(dy) * 2 <= n.h - H) { if (!n.ok) { blit(n.c, n.g, 0, 0); paintIn(n.c, overlay); n.ok = true; } return blitNear(dx, dy); }
  if (!same && zooming() && stretch()) return;
  if (same) { // 旧画面平移整数个像素，新露出的横条和竖条单独补画
    const kx = Math.round(dx * dpr), ky = Math.round(dy * dpr), pw = n.c.width, ph = n.c.height; if (Math.abs(kx) < pw * .6 && Math.abs(ky) < ph * .6) {
      n.x -= kx / (z * dpr); n.y -= ky / (z * dpr); const R = []; if (kx) R.push([kx > 0 ? 0 : pw + kx, 0, Math.abs(kx), ph]); if (ky) R.push([kx > 0 ? kx : 0, ky > 0 ? 0 : ph + ky, pw - Math.abs(kx), Math.abs(ky)]);
      shift('g', kx, ky); for (const q of R) strip(n.g, q, ground); if (n.ok) { shift('c', kx, ky); for (const q of R) strip(n.c, q, overlay, n.g); } else { blit(n.c, n.g, 0, 0); paintIn(n.c, overlay); n.ok = true; }
      return blitNear((n.x - view.x) * z, (n.y - view.y) * z);
    }
  }
  const m = W * H * dpr * dpr > 7e6 ? .1 : .3; n.w = W + Math.round(W * m / 2) * 2; n.h = H + Math.round(H * m / 2) * 2; const pw = Math.round(n.w * dpr), ph = Math.round(n.h * dpr);
  for (const k of ['g', 'c']) { if (!n[k]) n[k] = document.createElement('canvas'); if (n[k].width !== pw || n[k].height !== ph) { n[k].width = pw; n[k].height = ph; } }
  n.x = view.x; n.y = view.y; n.z = z; paintIn(n.g, ground); for (const q of [wc, wt]) if (q) q.width = q.height = 0; n.gk = [z, W, H, dpr, wxKey, gver].join(); blit(n.c, n.g, 0, 0); paintIn(n.c, overlay); n.ok = true; blitNear(0, 0);
}
/** 以 (x, y) 为中心、w×h 大小临时替换视野，画完还原 */
function withView(x, y, w, h, f) { const x0 = view.x, y0 = view.y, w0 = W, h0 = H; view.x = x; view.y = y; W = w; H = h; try { f(); } finally { view.x = x0; view.y = y0; W = w0; H = h0; } }
const paintIn = (c, f) => withView(near.x, near.y, near.w, near.h, () => { const x = c2(c); x.setTransform(dpr, 0, 0, dpr, 0, 0); f(x, c); });
const c2 = c => c.getContext('2d', { alpha: false });
const blit = (to, from, x, y) => { const c = c2(to); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.drawImage(from, x, y); };
let tmp = null;
/** 整幅平移：画到备用画布上，再和原来的对调 */
function shift(k, kx, ky) { const c = near[k]; if (!tmp) tmp = document.createElement('canvas'); if (tmp.width !== c.width || tmp.height !== c.height) { tmp.width = c.width; tmp.height = c.height; } blit(tmp, c, kx, ky); near[k] = tmp; tmp = c; }
let st = null;
/** 只画 c 上的一块：地面先画在小画布上再贴过去；其余内容在 under 之上直接画，用裁剪挡住块外 */
function strip(c, [x, y, w, h], f, under, n = near) {
  if (w <= 0 || h <= 0) return; const z = n.z, cx = n.x + ((x + w / 2) - c.width / 2) / (z * dpr), cy = n.y + ((y + h / 2) - c.height / 2) / (z * dpr);
  if (under) { const k = c2(c); k.save(); k.setTransform(1, 0, 0, 1, 0, 0); k.globalAlpha = 1; k.beginPath(); k.rect(x, y, w, h); k.clip(); k.drawImage(under, x, y, w, h, x, y, w, h); k.setTransform(dpr, 0, 0, dpr, x, y); withView(cx, cy, w / dpr, h / dpr, () => f(k, c)); k.restore(); return; }
  if (!st) st = document.createElement('canvas'); st.width = w; st.height = h; const k = c2(st); withView(cx, cy, w / dpr, h / dpr, () => { k.setTransform(dpr, 0, 0, dpr, 0, 0); f(k, st); }); blit(c, st, x, y);
}
// 缩放手势：最近 140 毫秒内缩放过就算还在进行
let zAt = -1e9, zT = 0; const zooming = () => performance.now() - zAt < 140;
function zoomed() { zAt = performance.now(); clearTimeout(zT); zT = setTimeout(() => dirty(), 160); }
const inFar = () => { const q = farView(); return q[0] >= fr[0] && q[1] >= fr[1] && q[2] <= fr[2] && q[3] <= fr[3]; };
/** 手势中的过渡画面：远景或缩略图垫底，上面拉伸近景缓存。差得太多就返回 false，重新画 */
function stretch() {
  const n = near, z = view.z, r = n.ok ? z / n.z : 0, hit = r > .6 && r < 2.2, wide = farOk && z < FAR * 2.2 && inFar(); if (!hit && !wide) return false; const c = bx; c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const x = sx(n.x) - n.w * r / 2, y = sy(n.y) - n.h * r / 2, full = hit && x <= 0 && y <= 0 && x + n.w * r >= W && y + n.h * r >= H; c.imageSmoothingQuality = 'low';
  if (!full) { c.fillStyle = '#1d2a30'; c.fillRect(0, 0, W, H); c.drawImage(farOk && inFar() ? far : lowOf(snowC ? 'w' : 's'), sx(0), sy(0), M.wkm * z, M.hkm * z); } if (hit) c.drawImage(n.c, x, y, n.w * r, n.h * r); return true;
}
function blitNear(dx, dy) { bx.setTransform(1, 0, 0, 1, 0, 0); bx.drawImage(near.c, Math.round((dx - (near.w - W) / 2) * dpr), Math.round((dy - (near.h - H) / 2) * dpr)); bx.setTransform(dpr, 0, 0, dpr, 0, 0); }
const gd = { c: null, k: '' }; let gver = 0; // 远景的地面
function ground(c, base) {
  const z = view.z; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = '#1d2a30'; c.fillRect(0, 0, W, H);
  c.imageSmoothingQuality = 'high'; drawTiles(c, 's');
  if (snowC) { if (!wc) { wc = document.createElement('canvas'); wcx = wc.getContext('2d'); } if (wc.width !== base.width || wc.height !== base.height) { wc.width = base.width; wc.height = base.height; } wcx.setTransform(dpr, 0, 0, dpr, 0, 0); wcx.globalCompositeOperation = 'copy'; wcx.drawImage(snowC, sx(0), sy(0), M.wkm * z, M.hkm * z); wcx.globalCompositeOperation = 'source-in'; drawTilesAtop(wcx, base); c.drawImage(wc, 0, 0, W, H); }
  if (mudC) { if (!wc) { wc = document.createElement('canvas'); wcx = wc.getContext('2d'); } if (wc.width !== base.width || wc.height !== base.height) { wc.width = base.width; wc.height = base.height; } wcx.setTransform(dpr, 0, 0, dpr, 0, 0); wcx.globalCompositeOperation = 'copy'; wcx.drawImage(mudC, sx(0), sy(0), M.wkm * z, M.hkm * z); wcx.globalCompositeOperation = 'source-in'; wcx.fillStyle = '#4a3a22'; wcx.fillRect(0, 0, W, H); c.globalAlpha = .34; c.drawImage(wc, 0, 0, W, H); c.globalAlpha = 1; }
}
function overlay(c) {
  const z = view.z, hw = 25 * z, L = [...vis()], me = V.me;
  // 控制区着色
  if (V.opt.ctrl) { const al = .14; for (const s of [0, 1]) { c.beginPath(); for (const i of L) if (M.land[i] && G.own[i] === s) hexPath(c, i, 1.01); c.fillStyle = s ? `rgba(176,58,38,${al})` : `rgba(52,74,82,${al + .06})`; c.fill(); } }
  drawLayer(c, L, me);
  if (V.opt.grid && hw > 15) { c.beginPath(); for (const i of L) if (M.ter[i]) for (const d of [0, 1, 5]) edge(c, i, d); c.strokeStyle = `rgba(20,22,14,${Math.min(.3, (hw - 12) / 130)})`; c.lineWidth = 1; c.stroke(); }
  // 江河
  if (V.opt.rivers && hw > 12) { c.lineCap = 'round'; for (const l of [1, 2]) { c.beginPath(); for (const i of L) for (const d of [0, 1, 5]) if (M.riv[i * 6 + d] === l) edge(c, i, d); const w = l === 1 ? Math.max(1, hw * .035) : Math.max(1.8, hw * .075); c.strokeStyle = 'rgba(14,40,56,.55)'; c.lineWidth = w + 1.6; c.stroke(); c.strokeStyle = l === 1 ? '#5f93ab' : '#4d8bab'; c.lineWidth = w; c.stroke(); } }
  // 国界
  c.beginPath(); for (const i of L) if (M.ter[i]) for (const d of [0, 1, 5]) { const j = M.nb[i * 6 + d]; if (j >= 0 && M.ter[j] && M.cty[i] !== M.cty[j]) edge(c, i, d); } c.setLineDash([Math.max(3, hw * .22), Math.max(2, hw * .12)]); c.strokeStyle = 'rgba(40,26,40,.6)'; c.lineWidth = Math.max(1, hw * .04); c.stroke(); c.setLineDash([]);
  // 铁路
  if (V.opt.rails && hw > 9) {
    const seg = (f, st, w, dash) => { c.beginPath(); for (const i of L) for (const d of [0, 1, 5]) if (M.rail[i] >> d & 1) { const j = M.nb[i * 6 + d]; if (f(i, j)) { c.moveTo(sx(M.cx[i]), sy(M.cy[i])); c.lineTo(sx(M.cx[j]), sy(M.cy[j])); } } c.setLineDash(dash || []); c.strokeStyle = st; c.lineWidth = w; c.stroke(); c.setLineDash([]); };
    c.lineCap = 'butt'; const ok = (i, j) => !(G.rail[i] > 0 || G.rail[j] > 0), w = Math.max(1, hw * .035); seg(ok, `rgba(24,22,18,${hw > 26 ? .78 : .42})`, hw > 26 ? w * 1.7 : 1.2); if (hw > 26) seg(ok, 'rgba(238,230,206,.75)', w * .7, [hw * .11, hw * .11]); seg((i, j) => !ok(i, j), 'rgba(150,38,22,.8)', w * 1.2, [hw * .06, hw * .1]);
  }
  // 局部剧本之外变暗
  if (X.act) { c.beginPath(); for (const i of L) if (!X.act[i]) hexPath(c, i, 1.02); c.fillStyle = 'rgba(14,16,12,.66)'; c.fill(); }
  // 工事
  if (hw > 26 && V.layer !== 'fort') for (const i of L) { const f = Math.floor(G.fort[i]); if (f >= 1 && (G.own[i] === me || det(i) >= 2)) fort(c, i, f, hw); }
  // 战线
  if (V.opt.front) { c.lineCap = 'round'; c.lineJoin = 'round'; for (const [s, col] of [[0, '#2c3a40'], [1, '#c23a22']]) { c.beginPath(); for (const i of L) if (G.own[i] === s && S.passable(i)) for (let d = 0; d < 6; d++) { const j = M.nb[i * 6 + d]; if (j >= 0 && S.passable(j) && G.own[j] !== s) edge(c, i, d, .93); } c.strokeStyle = 'rgba(245,240,220,.55)'; c.lineWidth = Math.max(2.6, hw * .11); c.stroke(); c.strokeStyle = col; c.lineWidth = Math.max(1.6, hw * .07); c.stroke(); } }
}
function drawTilesAtop(c, base) { // 冬季底图只落在积雪蒙版内
  const g = c.globalCompositeOperation; if (!wt) { wt = document.createElement('canvas'); wtx = wt.getContext('2d'); } if (wt.width !== base.width || wt.height !== base.height) { wt.width = base.width; wt.height = base.height; } wtx.setTransform(dpr, 0, 0, dpr, 0, 0); drawTiles(wtx, 'w'); c.globalCompositeOperation = g; c.drawImage(wt, 0, 0, W, H);
}
let wt, wtx;
function fort(c, i, f, hw) { const x = sx(M.cx[i]), y = sy(M.cy[i]) - hw * .44; c.strokeStyle = 'rgba(30,26,18,.9)'; c.fillStyle = '#e9dfbd'; c.lineWidth = 1; const n = Math.min(5, f), w = hw * .09; for (let k = 0; k < n; k++) { const a = x + (k - (n - 1) / 2) * w * 1.35 - w / 2; c.fillRect(a, y, w, w); c.strokeRect(a, y, w, w); } }
const heat = t => `hsla(${Math.max(0, 120 - 120 * t)},62%,42%,.46)`;
function drawLayer(c, L, me) {
  const k = V.layer, fill = (f) => { const B = new Map(); for (const i of L) { const q = f(i); if (q) (B.get(q) || B.set(q, []).get(q)).push(i); } for (const [q, l] of B) { c.beginPath(); for (const i of l) hexPath(c, i, 1.01); c.fillStyle = q; c.fill(); } };
  if (k === 'army') { const A = new Map(); for (const u of S.divs(me)) { const q = armyOf(u); if (q) A.set(u.h, `hsla(${q.id * 137.5 % 360},62%,58%,.5)`); } fill(i => A.get(i)); }
  else if (k === 'sup') { supC = supC || supplyMap(me).D; fill(i => !M.land[i] || G.own[i] !== me ? null : supC[i] > 1e8 ? 'rgba(20,16,30,.62)' : heat(Math.round(Math.min(1, supC[i] / 46) * 10) / 10)); }
  else if (k === 'chg') { chgC = chgC || [weekAgo()]; const o = chgC[0]; if (o) fill(i => !M.land[i] || o[i] === G.own[i] ? null : G.own[i] === me ? 'rgba(255,205,70,.62)' : 'rgba(214,40,24,.66)'); }
  else if (k === 'odd') { oddC = oddC || chances(); fill(i => { const r = oddC.get(i); return r == null ? null : ['rgba(206,44,24,.5)', 'rgba(240,180,40,.62)', 'rgba(120,190,60,.68)', 'rgba(40,190,90,.78)'][grade(r)]; }); }
  else if (k === 'dan') { const R = risks(); fill(i => { const r = R.get(i); return r == null ? null : ['rgba(60,170,90,.5)', 'rgba(240,190,50,.62)', 'rgba(232,110,30,.7)', 'rgba(205,25,20,.8)'][peril(r)]; }); }
  else if (k === 'wx') fill(i => M.land[i] ? ['rgba(214,180,80,.28)', 'rgba(110,140,90,.36)', 'rgba(96,62,30,.55)', 'rgba(200,220,235,.42)', 'rgba(120,160,215,.58)'][G.wx[M.zone[i]]] : null);
  else if (k === 'fort') fill(i => G.fort[i] >= 1 && (G.own[i] === me || det(i) >= 2) ? `rgba(196,120,30,${(.18 + Math.floor(G.fort[i]) * .15).toFixed(2)})` : null);
  else if (k === 'ter') fill(i => [null, 'rgba(226,206,140,.6)', 'rgba(150,176,96,.65)', 'rgba(52,96,52,.72)', 'rgba(164,130,86,.66)', 'rgba(108,84,70,.8)', 'rgba(84,140,136,.68)', 'rgba(180,90,70,.7)', 'rgba(150,50,40,.8)', null][M.ter[i]]);
  else if (k === 'det') fill(i => !M.land[i] || G.own[i] === me ? null : ['rgba(10,12,10,.6)', 'rgba(20,24,20,.4)', 'rgba(40,60,60,.24)', 'rgba(80,120,120,.14)', null][det(i)]);
  else if (k === 'cv') { const A = new Map(); for (const u of S.divs()) if (u.s === me || det(u.h) >= 2) A.set(u.h, (A.get(u.h) || 0) + S.cv(u, 'd') * S.defMul(u.h)); fill(i => { const v = A.get(i); if (!v) return null; const t = Math.min(1, v / 40); return G.own[i] ? `rgba(196,50,30,${(.2 + .6 * t).toFixed(1)})` : `rgba(30,70,96,${(.2 + .6 * t).toFixed(1)})`; }); }
}
function drawCities(c, L, hw) {
  const Q = []; for (const i of L) { const t = M.cityAt.get(i); if (t) Q.push(t); } names = []; const V0 = V.layer === 'vp' ? new Map(vp().L.map(x => [x[0].id, x[1]])) : null, GL = SCEN[G.sid]?.goal, top = GL ? Math.max(...Object.values(GL)) : 0; Q.sort((a, b) => imp(b) + (GL?.[b.id] || 0) - imp(a) - (GL?.[a.id] || 0)); c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const t of Q) {
    const x = sx(M.cx[t.h]), y = sy(M.cy[t.h]), gl = GL?.[t.id] || 0, v = imp(t) + (gl ? 5 + 14 * gl / top : 0); if (X.act && !X.act[t.h]) continue; const need = hw > 60 ? 0 : hw > 36 ? 2 : hw > 24 ? 5 : hw > 14 ? 9 : 16; const big = M.ter[t.h] === 8, own = G.own[t.h];
    if (v < need && !(V0?.get(t.id))) { if (hw > 14) { c.fillStyle = '#26221a'; c.beginPath(); c.arc(x, y, Math.max(1.2, hw * .05), 0, 7); c.fill(); } continue; }
    const r = Math.max(2.4, Math.min(hw * .3, hw * (.08 + Math.min(.16, t.pop * .014)))); c.fillStyle = own ? '#a5301c' : '#33454c'; c.strokeStyle = '#f4ecd2'; c.lineWidth = Math.max(1, r * .22);
    if (hw > 34 && t.pop >= 2) { const n = big ? 3 : 2, s = r * 2 / n; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { if ((a * 7 + b * 3 + t.h) % 5 === 0) continue; c.fillRect(x - r + a * s + 1, y - r + b * s + 1, s - 1.6, s - 1.6); } c.strokeRect(x - r - 1, y - r - 1, r * 2 + 2, r * 2 + 2); }
    else { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke(); }
    if (gl && !V0) { c.beginPath(); c.arc(x, y, r + Math.max(2.2, hw * .07), 0, 7); c.lineWidth = Math.max(1.6, hw * .045); c.strokeStyle = '#8a5a10'; c.stroke(); c.lineWidth *= .55; c.strokeStyle = '#ffc93c'; c.stroke(); }
    if (V0?.get(t.id)) { const n = V0.get(t.id), R = Math.max(9, Math.min(20, hw * .34)); c.beginPath(); c.arc(x, y, R, 0, 7); c.fillStyle = own ? '#a5301c' : '#33454c'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#e8b64a'; c.stroke(); c.fillStyle = '#fff3d0'; c.font = `600 ${R * 1.1}px ${NUM}`; c.fillText(n, x, y + 1); }
    names.push([t, V0?.get(t.id) ? Math.max(r, 9, Math.min(20, hw * .34)) : r]);
  }
}
/** 地名画在兵牌之上，避让已有文字 */
function drawNames() {
  if (!V.opt.names) return; const c = cx, hw = 25 * view.z, boxes = []; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  for (const [t, r] of names) {
    const x = sx(M.cx[t.h]), y = sy(M.cy[t.h]), big = M.ter[t.h] === 8, own = G.own[t.h]; const fs = Math.max(11, Math.min(big ? 20 : 16, (big ? 10 : 8.5) + hw * .09 + Math.min(3, t.pop * .2))); c.font = `700 ${fs}px ${FONT}`; const w = c.measureText(t.n).width, ty = y + (hw > 34 ? hw * .45 : r + fs * .72); const B = [x - w / 2 - 1, ty - fs * .52, x + w / 2 + 1, ty + fs * .52]; if (boxes.some(b => B[0] < b[2] && B[2] > b[0] && B[1] < b[3] && B[3] > b[1])) continue; boxes.push(B);
    c.strokeStyle = 'rgba(250,244,222,.9)'; c.lineWidth = Math.max(2.6, fs * .24); c.strokeText(t.n, x, ty); c.fillStyle = own ? '#4b150c' : '#152127'; c.fillText(t.n, x, ty);
  }
}
let names = [];
const imp = t => t.pop + t.vp * .8 + (t.f.includes('s') ? 2 : 0);
/** 兵牌尺寸 */
const csz = () => { const hw = 25 * view.z; return Math.round(Math.max(7, Math.min(74, hw * (hw < 34 ? .74 : .64)))); };
let hidden = new Set(); // 正在播放动画的单位
function drawUnits() {
  if (!V.opt.units) return; const c = cx, z = csz(), hw = 25 * view.z, me = V.me, sel = new Set(V.sel), Z = Math.round(z * dpr); const [q0, q1, r0, r1] = range();
  for (let r = r0; r <= r1; r++) for (let q = q0; q <= q1; q++) {
    const i = r * M.cols + q; const A = X.at.get(i); if (!A) continue; let L = A.filter(u => !hidden.has(u.id)); if (!L.length) continue; const d = L[0].s === me ? 4 : det(i); if (d < 1) continue;
    if (hw < 13) L = L.filter(u => u.t !== 'hq'); if (d < 2) L = L.slice(0, 1); if (!L.length) continue;
    L = L.slice().sort((a, b) => (b.t === 'hq') - (a.t === 'hq') || S.cv(a, 'd') - S.cv(b, 'd')); if (L.some(u => sel.has(u.id))) L.sort((a, b) => sel.has(a.id) - sel.has(b.id));
    const x = sx(M.cx[i]), y = sy(M.cy[i]), n = Math.min(4, L.length), off = hw < 22 ? 1.5 : z * .075; const L2 = L.slice(-n);
    L2.forEach((u, k) => { const e = (k - (n - 1) / 2) * off; drawOne(c, u, x - e, y - e, z, Z, d, sel.has(u.id), k < n - 1); });
    if (L.length > 1 && z >= 26 && d >= 2) { const px = x + z / 2 + (n - 1) / 2 * off, py = y + z / 2 - 1; c.fillStyle = '#171a14'; c.beginPath(); c.arc(px, py, z * .13, 0, 7); c.fill(); c.fillStyle = '#f3e9cc'; c.font = `600 ${z * .2}px ${NUM}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(L.length, px, py + .5); }
  }
  if (hw > 12) for (const a of G.air) { if (hidden.has(a.id)) continue; const own = a.s === me; if (!own && det(a.h) < 2) continue; const x = sx(M.cx[a.h]) - hw * .34, y = sy(M.cy[a.h]) + hw * .3; if (x < -30 || x > W + 30 || y < -30 || y > H + 30) continue; plane(c, x, y, Math.max(5, hw * .15), a.s ? '#a5301c' : '#2e4148', V.air === a.id); }
}
function drawOne(c, u, x, y, z, Z, d, sel, under) {
  const own = u.s === V.me; let o; if (z < 17 || under && z < 40) o = { det: d, sel, own }; else { const f = own ? v => v : v => blur(v, u, d); const [a, b] = cvs(u, V.me, f); o = { det: d, a: own || d >= 4 ? a : null, d: b, mp: own ? Math.floor(u.mp) : null, sel, own, done: own && G.side === V.me && u.mp < 2 && u.t !== 'hq' && !V.busy }; }
  c.drawImage(sprite(u, Z, o), x - z / 2, y - z / 2, z + 4 / dpr, z + 4 / dpr);
}
export function plane(c, x, y, r, col, on) { c.save(); c.translate(x, y); c.fillStyle = on ? '#e8b64a' : '#f3ebd2'; c.beginPath(); c.arc(0, 0, r * 1.25, 0, 7); c.fill(); c.strokeStyle = col; c.lineWidth = Math.max(1, r * .16); c.stroke(); c.fillStyle = col; c.beginPath(); c.moveTo(0, -r); c.lineTo(r * .16, -r * .2); c.lineTo(r, r * .18); c.lineTo(r, r * .38); c.lineTo(r * .16, r * .2); c.lineTo(r * .1, r * .66); c.lineTo(r * .36, r * .86); c.lineTo(-r * .36, r * .86); c.lineTo(-r * .1, r * .66); c.lineTo(-r * .16, r * .2); c.lineTo(-r, r * .38); c.lineTo(-r, r * .18); c.lineTo(-r * .16, -r * .2); c.closePath(); c.fill(); c.restore(); }
function drawOver() { // 兵牌之下：可达范围、补给站
  const c = cx, hw = 25 * view.z, R = V.mode === 'rail' ? V.rail : V.mode === 'sea' || V.mode === 'drop' ? null : V.reach;
  if (V.mode === 'sea' && V.sea && !V.busy) for (const [k, f, st] of [['land', 'rgba(224,120,40,.38)', '#e8862e'], ['port', 'rgba(92,170,214,.4)', '#2f7fae']]) { c.beginPath(); for (const [i, t] of V.sea) if (t.k === k) hexPath(c, i, .95); c.fillStyle = f; c.fill(); c.strokeStyle = st; c.lineWidth = Math.max(1.6, hw * .05); c.stroke(); }
  if (V.mode === 'drop' && V.drop && !V.busy) { c.beginPath(); for (const i of V.drop) hexPath(c, i, .95); c.fillStyle = 'rgba(224,120,40,.3)'; c.fill(); c.strokeStyle = 'rgba(232,134,46,.75)'; c.lineWidth = Math.max(1, hw * .03); c.stroke(); }
  if (hw > 6) { const B = beaches(V.me); if (B.length) { c.beginPath(); for (const b of B) hexPath(c, b.h, .84); c.strokeStyle = '#6fc3ea'; c.lineWidth = Math.max(2, hw * .07); c.stroke(); } }
  if (R && !V.busy) { const set = new Set(R.keys()); c.beginPath(); for (const i of set) hexPath(c, i, 1.01); c.fillStyle = V.mode === 'rail' ? 'rgba(92,170,214,.26)' : 'rgba(255,212,96,.24)'; c.fill(); c.beginPath(); for (const i of set) for (let d = 0; d < 6; d++) if (!set.has(M.nb[i * 6 + d])) edge(c, i, d); c.lineCap = 'round'; c.strokeStyle = V.mode === 'rail' ? 'rgba(40,110,150,.95)' : 'rgba(188,120,14,.95)'; c.lineWidth = Math.max(1.4, hw * .04); c.stroke(); }
  if (V.mode === 'move' && !V.busy && V.sel.length) { const us = selUnits().filter(u => u.t !== 'hq'); if (us.length) { const E = new Set(); for (const u of us) for (const j of S.nb(u.h)) if (S.enemyAt(j, V.me)) E.add(j); c.beginPath(); for (const i of E) hexPath(c, i, .94); c.fillStyle = 'rgba(214,50,28,.26)'; c.fill(); c.strokeStyle = '#d63a20'; c.lineWidth = Math.max(1.6, hw * .05); c.stroke(); } }
  // 在修的工事画虚线框，正在划的一段画实一些
  if (hw > 6 && !V.busy) { const P = V.mode === 'dig' || V.mode === 'ret' ? V.digL || (V.dig >= 0 ? [V.dig] : []) : []; c.lineJoin = 'round'; if (P.length) { c.beginPath(); for (const i of P) hexPath(c, i, .86); c.fillStyle = 'rgba(255,212,96,.34)'; c.fill(); c.strokeStyle = '#ffd76a'; c.lineWidth = Math.max(1.8, hw * .05); c.stroke(); } const Q = G.dig?.[V.me]; if (Q) { c.beginPath(); for (const h in Q) hexPath(c, +h, .8); c.setLineDash([Math.max(3, hw * .14), Math.max(2, hw * .09)]); c.strokeStyle = 'rgba(20,18,10,.7)'; c.lineWidth = Math.max(3, hw * .08); c.stroke(); c.strokeStyle = '#ffe9a8'; c.lineWidth = Math.max(1.6, hw * .045); c.stroke(); c.setLineDash([]); } }
  if (V.layer === 'sup') { for (const h in G.dep[V.me]) { const q = G.dep[V.me][h], x = sx(M.cx[h]), y = sy(M.cy[h]), r = Math.max(4, hw * .2), f = Math.min(1, q.st / Math.max(1, depotCap(+h, V.me, q.rd ?? 0) * 1.5)); c.fillStyle = '#1b1e17'; c.fillRect(x - r, y - r, r * 2, r * 2); c.fillStyle = q.rd === -2 ? '#8b3b2a' : '#e0a63a'; c.fillRect(x - r + 1, y + r - 1 - (r * 2 - 2) * f, r * 2 - 2, (r * 2 - 2) * f); c.strokeStyle = '#f4ecd2'; c.lineWidth = 1.4; c.strokeRect(x - r, y - r, r * 2, r * 2); } }
}
function drawTop() {
  const c = cx, hw = 25 * view.z, me = V.me;
  if (V.hex >= 0) { c.beginPath(); hexPath(c, V.hex, .98); c.strokeStyle = '#fff4cf'; c.lineWidth = Math.max(2, hw * .05); c.stroke(); }
  if (V.hover >= 0 && V.hover !== V.hex) { c.beginPath(); hexPath(c, V.hover, .96); c.strokeStyle = 'rgba(255,248,220,.6)'; c.lineWidth = 1.2; c.stroke(); }
  // 指挥关系
  const us = selUnits(); if (us.length && V.opt.hqline && hw > 12 && !V.busy) { const u = us[0]; c.setLineDash([6, 4]); c.lineWidth = 1.6; let a = u; for (const q of S.chain(u).slice(0, 2)) { if (q.h < 0 || q.lv >= 4) break; c.strokeStyle = dist(a.h, q.h) > S.cmdRange(q) ? '#d63a20' : '#f0c04e'; c.beginPath(); c.moveTo(sx(M.cx[a.h]), sy(M.cy[a.h])); c.lineTo(sx(M.cx[q.h]), sy(M.cy[q.h])); c.stroke(); a = q; } if (u.t === 'hq') { c.strokeStyle = 'rgba(240,192,78,.75)'; c.beginPath(); for (const v of S.subs(u.id)) if (v.h >= 0) { c.moveTo(sx(M.cx[u.h]), sy(M.cy[u.h])); c.lineTo(sx(M.cx[v.h]), sy(M.cy[v.h])); } c.stroke(); } c.setLineDash([]); }
  drawArmies(c, hw);
  // 路径预览
  if (V.path?.length > 1 && !V.busy) { c.beginPath(); V.path.forEach((h, i) => i ? c.lineTo(sx(M.cx[h]), sy(M.cy[h])) : c.moveTo(sx(M.cx[h]), sy(M.cy[h]))); c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = 'rgba(20,18,10,.75)'; c.lineWidth = Math.max(4, hw * .13); c.stroke(); c.strokeStyle = '#ffd76a'; c.lineWidth = Math.max(2, hw * .065); c.stroke(); const e = V.path.at(-1); if (V.pathC != null) chip(c, sx(M.cx[e]), sy(M.cy[e]) - Math.max(16, hw * .55), V.pathC); }
  if (V.mode === 'air' && V.air) { const a = G.air.find(x => x.id === V.air); if (a) { const rg = Math.max(...a.w.map(w => AIR[w.m].rg)); c.beginPath(); c.arc(sx(M.cx[a.h]), sy(M.cy[a.h]), rg * 25 * view.z, 0, 7); c.strokeStyle = 'rgba(255,215,106,.9)'; c.setLineDash([9, 6]); c.lineWidth = 2; c.stroke(); c.setLineDash([]); c.fillStyle = 'rgba(255,215,106,.05)'; c.fill(); const t = dirAt(a); if (t >= 0 && t !== a.h) arrow(c, sx(M.cx[a.h]), sy(M.cy[a.h]), sx(M.cx[t]), sy(M.cy[t]), Math.max(3, Math.min(12, hw * .16)), 'rgba(255,215,106,.85)'); } }
  // 行军路线：选中的部队画实一些，其余很淡
  if (!V.busy && hw > 6) { const D = new Set(); for (const u of S.live(me)) if (u.mt != null) { const on = V.sel.includes(u.id), k = u.h + '|' + u.mt; if (!on && (!V.opt.plan || D.has(k))) continue; D.add(k); c.globalAlpha = on ? 1 : .45; c.setLineDash([7, 5]); c.lineWidth = on ? 3 : 2; c.strokeStyle = '#ffe08a'; const x = sx(M.cx[u.mt]), y = sy(M.cy[u.mt]); c.beginPath(); c.moveTo(sx(M.cx[u.h]), sy(M.cy[u.h])); c.lineTo(x, y); c.stroke(); c.setLineDash([]); c.fillStyle = '#ffe08a'; c.strokeStyle = '#1b1e17'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, Math.max(3.5, hw * .12), 0, 7); c.fill(); c.stroke(); c.globalAlpha = 1; } }
  // 胜算标签
  if (hw > 17 && !V.busy && V.mode === 'move') { const T = targets(); if (V.layer === 'odd') for (const [h, r] of oddC = oddC || chances()) if (!T.has(h)) oddTag(c, h, hw, [[rt(r), GCOL[grade(r)]]]);
    for (const [h, o] of T) { const L = [], a = o.sel, b = o.all; if (a) L.push([rt(a.p), GCOL[grade(a.p)]]); else L.push(['机动不足', '#c9c4b0']); if (b && hw > 30 && (!a || b.n > a.n && b.p > a.p + .07)) L.push(['合力 ' + rt(b.p), GCOL[grade(b.p)]]); oddTag(c, h, hw, L); } }
  if (V.layer === 'dan' && !V.busy) { c.beginPath(); const H = new Set(); for (const u of S.divs(me)) if (!H.has(u.h) && ready(u) && X.fdist?.[me]?.[u.h] <= resRange(u)) { H.add(u.h); hexPath(c, u.h, .9); } c.strokeStyle = '#7fe39a'; c.lineWidth = Math.max(1.6, hw * .06); c.stroke(); }
  if (V.layer === 'dan' && hw <= 24 && !V.busy) for (const p of [2, 3]) { c.beginPath(); for (const [h, r] of risks()) if (peril(r) === p) hexPath(c, h, .95); c.strokeStyle = p > 2 ? '#ff3b1f' : '#ff9d2e'; c.lineWidth = Math.max(2, hw * .14); c.stroke(); }
  if (V.layer === 'dan' && hw > 24 && !V.busy) for (const [h, r] of risks()) if (peril(r) > 1) oddTag(c, h, hw, [[PNAME[peril(r)], peril(r) > 2 ? '#ff8a6b' : '#ffb45e']]);
  if (V.layer === 'dan' && !V.busy) { // 缺口：敌军可能钻进来的路线
    const Z = holes(), w = Math.max(2, hw * .09); c.lineCap = 'round'; c.lineJoin = 'round';
    for (const z of Z) { const p = z.path.slice(Math.max(0, z.path.indexOf(z.in) - 1)), n = p.length - 1; for (const [col, lw] of [['rgba(20,18,10,.8)', w * 2.1], ['#ff6ad5', w]]) { c.beginPath(); p.forEach((h, i) => c[i ? 'lineTo' : 'moveTo'](sx(M.cx[h]), sy(M.cy[h]))); c.strokeStyle = col; c.lineWidth = lw; c.setLineDash(col[0] === '#' ? [w * 3, w * 2.4] : []); c.stroke(); } c.setLineDash([]);
      const x = sx(M.cx[p[n]]), y = sy(M.cy[p[n]]), a = Math.atan2(y - sy(M.cy[p[n - 1]]), x - sx(M.cx[p[n - 1]])), r = Math.max(7, hw * .3); c.beginPath(); c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); for (const k of [2.5, -2.5]) c.lineTo(x + Math.cos(a + k) * r, y + Math.sin(a + k) * r); c.closePath(); c.fillStyle = '#ff6ad5'; c.fill(); c.strokeStyle = 'rgba(20,18,10,.8)'; c.lineWidth = 1.2; c.stroke(); }
    if (hw > 14) for (const z of Z) oddTag(c, z.at, hw, [['缺口', '#ff9be3']]);
  }
  if (V.marks) for (const [h, t] of V.marks) chip(c, sx(M.cx[h]), sy(M.cy[h]) - hw * .5, t);
}
/** 集团军：任务箭头、所选部队的集团军范围、分界图层的名牌 */
function drawArmies(c, hw) {
  if (G.over) return; const u0 = selUnits()[0], cur = V.mode === 'target' || V.mode === 'ret' ? S.U(V.tgt?.id) : u0 && armyOf(u0), lay = V.layer === 'army'; if (!lay && !V.opt.plan && !cur) return; const R = rosters(V.me);
  if (cur) { const H = new Set((R.get(cur.id) || []).map(u => u.h)); c.beginPath(); for (const i of H) for (let d = 0; d < 6; d++) if (!H.has(M.nb[i * 6 + d])) edge(c, i, d, .97); c.lineCap = 'round'; c.strokeStyle = 'rgba(255,221,130,.95)'; c.lineWidth = Math.max(1.6, hw * .05); c.stroke(); }
  const tags = []; for (const q of armies(V.me)) {
    const L = R.get(q.id); if (!L) continue; const o = order(q), a = mid(L), t = q === cur && V.mode === 'target' ? V.hover : q.ao?.h ?? -1; if (V.opt.plan || q === cur) if (t >= 0 && t !== a) arrow(c, sx(M.cx[a]), sy(M.cy[a]), sx(M.cx[t]), sy(M.cy[t]), Math.max(3, Math.min(16, hw * .2)), o === 'mov' || o === 'ret' ? '#4f8fb8' : V.me ? '#c23a22' : '#46606a', q === cur ? .95 : .6);
    if (q.ao?.L && (V.opt.plan || q === cur || lay)) { c.beginPath(); q.ao.L.forEach((h, i) => c[i ? 'lineTo' : 'moveTo'](sx(M.cx[h]), sy(M.cy[h]))); c.lineCap = c.lineJoin = 'round'; for (const [k, w] of [['rgba(248,240,214,.9)', .2], ['#3f7f8f', .12]]) { c.strokeStyle = k; c.lineWidth = Math.max(w * 22, hw * w); c.stroke(); } }
    if (lay || q === cur && hw > 10 && !targets().size) tags.push([a, `${q.n} ${ORD[o].n} ${Math.round(prep(q))}`]);
  }
  const B = [...targets().keys()].map(h => [sx(M.cx[h]), sy(M.cy[h]) + hw * .2]); for (const [h, t] of tags) { const x = sx(M.cx[h]); let y = sy(M.cy[h]) - Math.max(14, hw * .6); for (let n = 0; n < 8 && B.some(b => Math.abs(b[0] - x) < 130 && Math.abs(b[1] - y) < 21 + (b.length > 2 ? 0 : 8)); n++) y -= 22; B.push([x, y, 1]); chip(c, x, y, t); }
}
function arrow(c, x0, y0, x1, y1, w, col, al) {
  const L = Math.hypot(x1 - x0, y1 - y0); if (L < 8) return; const ux = (x1 - x0) / L, uy = (y1 - y0) / L, mx = (x0 + x1) / 2 - uy * L * .1, my = (y0 + y1) / 2 + ux * L * .1, tx = x1 - mx, ty = y1 - my, T = Math.hypot(tx, ty), ax = tx / T, ay = ty / T, hl = Math.min(L * .4, w * 2.6), bx0 = x1 - ax * hl, by0 = y1 - ay * hl;
  c.globalAlpha = al; c.beginPath(); c.moveTo(x0 - uy * w * .75, y0 + ux * w * .75); c.quadraticCurveTo(mx - uy * w * .5, my + ux * w * .5, bx0 - ay * w * .4, by0 + ax * w * .4); c.lineTo(bx0 - ay * w * 1.15, by0 + ax * w * 1.15); c.lineTo(x1, y1); c.lineTo(bx0 + ay * w * 1.15, by0 - ax * w * 1.15); c.lineTo(bx0 + ay * w * .4, by0 - ax * w * .4); c.quadraticCurveTo(mx + uy * w * .5, my - ux * w * .5, x0 + uy * w * .75, y0 - ux * w * .75); c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = 'rgba(248,240,214,.9)'; c.lineWidth = 1.3; c.stroke(); c.globalAlpha = 1;
}
/** 敌格下缘的胜算标签，合力胜算另起一行 */
function oddTag(c, h, hw, L) {
  const fs = Math.max(11, Math.min(15, hw * .3)), x = sx(M.cx[h]); let y = sy(M.cy[h]) + hw * .42 - (L.length - 1) * fs * 1.25; if (x < -60 || x > W + 60 || y < -40 || y > H + 40) return; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const [t, col] of L) { c.font = `600 ${fs}px ${NUM},"PingFang SC","Microsoft YaHei",sans-serif`; const w = c.measureText(t).width + 9, g = fs * 1.25; c.fillStyle = 'rgba(18,20,14,.92)'; c.fillRect(x - w / 2, y - g / 2, w, g); c.fillStyle = col; c.fillText(t, x, y + 1); y += g; }
}
function chip(c, x, y, t) { c.font = `600 14px ${NUM},"PingFang SC","Microsoft YaHei",sans-serif`; const w = c.measureText(t).width + 12; c.fillStyle = 'rgba(20,22,16,.92)'; c.fillRect(x - w / 2, y - 10, w, 20); c.fillStyle = '#ffd76a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y + 1); }

// ---------- 动画 ----------
function drawFx() {
  const now = performance.now(), c = cx, hw = 25 * view.z; fx = fx.filter(f => { const k = (now - f.t0) / f.dur; if (k >= 1) { f.end?.(); return false; } return true; });
  for (const f of fx) {
    const k = Math.max(0, (now - f.t0) / f.dur);
    if (f.k === 'move') { const p = f.path, t = k * (p.length - 1), i = Math.min(p.length - 2, Math.floor(t)), e = t - i, z = csz(); const x = M.cx[p[i]] + (M.cx[p[i + 1]] - M.cx[p[i]]) * e, y = M.cy[p[i]] + (M.cy[p[i + 1]] - M.cy[p[i]]) * e; drawOne(c, f.u, sx(x), sy(y), z, Math.round(z * dpr), f.d, false); }
    else if (f.k === 'boom') { const x = sx(M.cx[f.h]), y = sy(M.cy[f.h]), R = Math.max(14, hw * .75); for (let i = 0; i < 3; i++) { const q = k * 1.5 - i * .25; if (q <= 0 || q >= 1) continue; c.beginPath(); c.arc(x + Math.cos(f.r + i * 2.1) * R * .3, y + Math.sin(f.r + i * 2.1) * R * .3, R * (.15 + q * .55), 0, 7); c.fillStyle = `rgba(${q < .35 ? '255,226,150' : q < .65 ? '232,120,50' : '60,50,42'},${(1 - q) * .85})`; c.fill(); } for (const a of f.from || []) { const ax = sx(M.cx[a]), ay = sy(M.cy[a]), q = Math.min(1, k * 2.2); c.strokeStyle = f.s ? '#c23a22' : '#2c3a40'; c.globalAlpha = 1 - k; c.lineWidth = Math.max(3, hw * .14); c.lineCap = 'round'; c.beginPath(); c.moveTo(ax + (x - ax) * .3, ay + (y - ay) * .3); c.lineTo(ax + (x - ax) * (.3 + .5 * q), ay + (y - ay) * (.3 + .5 * q)); c.stroke(); c.globalAlpha = 1; } if (f.txt) { c.globalAlpha = Math.min(1, (1 - k) * 3); chip(c, x, y - R - 8 - k * 12, f.txt); c.globalAlpha = 1; } }
    else if (f.k === 'air') { const a = f.a, b = f.b, q = k < .5 ? k * 2 : 2 - k * 2, x = M.cx[a] + (M.cx[b] - M.cx[a]) * q, y = M.cy[a] + (M.cy[b] - M.cy[a]) * q; plane(c, sx(x), sy(y), Math.max(7, hw * .2), f.s ? '#a5301c' : '#2e4148'); }
  }
}
export const play = f => new Promise(ok => { f.t0 = performance.now(); f.end = () => { if (f.k === 'move') hidden.delete(f.u.id); ok(); }; if (f.k === 'move') hidden.add(f.u.id); f.r = Math.random() * 6; fx.push(f); dirty(true); setTimeout(() => { if (fx.includes(f)) { fx.splice(fx.indexOf(f), 1); f.end(); } }, f.dur + 400); });
/** 立即结束正在播放的动画，等它的代码照常继续 */
export const endFx = () => { const L = fx; fx = []; for (const f of L) f.end?.(); dirty(true); };
export const clearFx = () => { fx = []; hidden = new Set(); };

// ---------- 缩略图 ----------
let miniC = null;
function drawMini() {
  const w = mini.width, h = mini.height, k = w / M.wkm; if (!miniC || miniC.w !== wxKey) {
    const o = document.createElement('canvas'); o.width = w; o.height = h; const c = o.getContext('2d'); c.drawImage(lowOf(G.wx[2] >= 3 ? 'w' : 's'), 0, 0, w, h); const q = document.createElement('canvas'); q.width = zonePix.w; q.height = zonePix.h; const qx = q.getContext('2d'), D = qx.createImageData(q.width, q.height); zonePix.i.forEach((i, n) => { if (i < 0 || !M.land[i]) return; D.data.set(X.act && !X.act[i] ? [12, 14, 10, 180] : G.own[i] ? [190, 56, 34, 128] : [44, 66, 74, 140], n * 4); }); qx.putImageData(D, 0, 0); c.drawImage(q, 0, 0, w, h);
    for (const u of S.divs()) { if (u.s !== V.me && det(u.h) < 1) continue; c.fillStyle = u.s ? '#ffb39c' : '#dfe8e4'; const r = Math.max(1.6, w / 190); c.fillRect(M.cx[u.h] * k - r / 2, M.cy[u.h] * k - r / 2, r, r); } o.w = wxKey; miniC = o;
  }
  mx.drawImage(miniC, 0, 0); mx.strokeStyle = '#ffd76a'; mx.lineWidth = Math.max(1.5, w / 200); mx.strokeRect((view.x - W / 2 / view.z) * k, (view.y - H / 2 / view.z) * k, W / view.z * k, H / view.z * k);
}
export const miniAt = (px, py) => { const r = mini.getBoundingClientRect(); view.x = (px - r.left) / r.width * M.wkm; view.y = (py - r.top) / r.height * M.hkm; clamp(); dirty(); };
