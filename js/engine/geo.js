// 地图几何、地形与静态路网。六角格为尖顶 odd-r 排列，相邻格心间距 25 公里。
export const TER = [
  { k: 'sea', n: '海洋', def: 1 },
  { k: 'clear', n: '开阔地', def: 1, foot: 2, mot: 2 },
  { k: 'lwood', n: '疏林', def: 1.3, foot: 2, mot: 3 },
  { k: 'hwood', n: '密林', def: 1.7, foot: 3, mot: 5 },
  { k: 'rough', n: '丘陵', def: 1.5, foot: 3, mot: 4 },
  { k: 'mount', n: '山地', def: 2.4, foot: 5, mot: 11 },
  { k: 'swamp', n: '沼泽', def: 1.7, foot: 4, mot: 9 },
  { k: 'city', n: '城市', def: 1.7, foot: 2, mot: 2 },
  { k: 'urban', n: '大城市', def: 2.6, foot: 2, mot: 3 },
  { k: 'lake', n: '湖泊', def: 1 },
];
export const COUNTRY = { G: '德国', S: '苏联', V: '斯洛伐克', H: '匈牙利', R: '罗马尼亚', B: '保加利亚', Y: '南斯拉夫', I: '意大利', W: '瑞典', F: '芬兰' };

const D2R = Math.PI / 180;
const A = 6378.137, E = 0.0818191908426;
const lccT = f => Math.tan(Math.PI / 4 - f / 2) / Math.pow((1 - E * Math.sin(f)) / (1 + E * Math.sin(f)), E / 2);
const lccM = f => Math.cos(f) / Math.sqrt(1 - E * E * Math.sin(f) ** 2);
const f1 = 46 * D2R, f2 = 58 * D2R, f0 = 52 * D2R;
const nn = (Math.log(lccM(f1)) - Math.log(lccM(f2))) / (Math.log(lccT(f1)) - Math.log(lccT(f2)));
const FF = lccM(f1) / (nn * Math.pow(lccT(f1), nn));
const rho = f => A * FF * Math.pow(lccT(f), nn);
const rho0 = rho(f0);
/** 经纬度 -> 投影公里坐标 */
export function project(lon, lat) {
  const r = rho(lat * D2R), th = nn * (lon - 32) * D2R;
  return [r * Math.sin(th), rho0 - r * Math.cos(th)];
}

export const M = {}; // 静态地图，loadMap 后填充

export function loadMap(j) {
  const { cols, rows } = j, N = cols * rows;
  Object.assign(M, { cols, rows, N, hx: j.hx, R: j.hx / Math.sqrt(3), rs: j.hx * Math.sqrt(3) / 2, x0: j.x0, y1: j.y1, wkm: j.wkm, hkm: j.hkm, lat: j.lat });
  M.ter = Uint8Array.from(j.ter, Number);
  M.cty = j.cty;
  M.nb = new Int32Array(N * 6).fill(-1);
  M.cx = new Float32Array(N); M.cy = new Float32Array(N); // 以地图左上角为原点的公里坐标，y 向下
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const i = r * cols + q, o = r & 1;
    M.cx[i] = j.hx / 2 + q * j.hx + (o ? j.hx / 2 : 0); M.cy[i] = M.R + r * M.rs;
    [[1, 0], [o, -1], [o - 1, -1], [-1, 0], [o - 1, 1], [o, 1]].forEach(([dq, dr], d) => {
      const a = q + dq, b = r + dr;
      if (a >= 0 && a < cols && b >= 0 && b < rows) M.nb[i * 6 + d] = b * cols + a;
    });
  }
  M.riv = new Uint8Array(N * 6);
  for (const [i, d, l] of j.riv) { M.riv[i * 6 + d] = l; const k = M.nb[i * 6 + d]; if (k >= 0) M.riv[k * 6 + (d + 3) % 6] = l; }
  M.rail = new Uint8Array(N); // 位掩码：该方向有铁路
  M.railE = j.rail;
  for (const [a, b] of j.rail) for (let d = 0; d < 6; d++) {
    if (M.nb[a * 6 + d] === b) { M.rail[a] |= 1 << d; M.rail[b] |= 1 << ((d + 3) % 6); }
  }
  M.cities = j.cities; M.city = {}; M.cityAt = new Map();
  for (const c of j.cities) { M.city[c.id] = c; M.cityAt.set(c.h, c); }
  M.land = new Uint8Array(N);
  for (let i = 0; i < N; i++) M.land[i] = M.ter[i] !== 0 && M.ter[i] !== 9 && !'WI'.includes(M.cty[i]) ? 1 : 0;
  // 天气区 0 中欧 1 北方 2 中央 3 南方 4 克里木与高加索
  M.zone = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const x = M.cx[i] + j.x0, la = M.lat[i];
    M.zone[i] = x < -640 || (x < -450 && la < 49) ? 0 : la > 56.3 ? 1 : la > 51.6 ? 2 : la > 46.2 ? 3 : 4;
  }
  return M;
}
export function dist(a, b) {
  const c = M.cols, r1 = (a / c) | 0, r2 = (b / c) | 0, q1 = a % c - ((r1 - (r1 & 1)) >> 1), q2 = b % c - ((r2 - (r2 & 1)) >> 1);
  const dq = q1 - q2, dr = r1 - r2;
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
}
export function hexAtKm(x, y) { // 左上原点公里坐标
  const r0 = Math.floor((y - M.R) / M.rs); let b = -1, bd = 1e9;
  for (let r = r0; r <= r0 + 1; r++) {
    if (r < 0 || r >= M.rows) continue;
    const q = Math.round((x - M.hx / 2 - (r & 1 ? M.hx / 2 : 0)) / M.hx);
    if (q < 0 || q >= M.cols) continue;
    const i = r * M.cols + q, d = (M.cx[i] - x) ** 2 + (M.cy[i] - y) ** 2;
    if (d < bd) { bd = d; b = i; }
  }
  return bd < M.R * M.R * 1.1 ? b : -1;
}
export function llKm(lon, lat) { const [x, y] = project(lon, lat); return [x - M.x0, M.y1 - y]; }
export function hexAtLL(lon, lat) {
  const [x, y] = llKm(lon, lat);
  return hexAtKm(Math.min(M.wkm - 26, Math.max(14, x)), Math.min(M.hkm - 16, Math.max(16, y)));
}
export const nbs = h => { const o = []; for (let d = 0; d < 6; d++) { const j = M.nb[h * 6 + d]; if (j >= 0) o.push(j); } return o; };
export function dirTo(a, b) { for (let d = 0; d < 6; d++) if (M.nb[a * 6 + d] === b) return d; return -1; }
const wn = new Map();
/** h 周围 r 格以内的全部格子，由近及远。结果会重复使用，调用方不能改动 */
export function within(h, r) { const k = h * 32 + r; let o = wn.get(k); if (!o) { if (wn.size > 4e4) wn.clear(); wn.set(k, o = disc(h, r)); } return o; }
function disc(h, r) {
  const o = [h], seen = new Set(o); let f = o.slice();
  for (let k = 0; k < r; k++) { const n = []; for (const x of f) for (let d = 0; d < 6; d++) { const j = M.nb[x * 6 + d]; if (j >= 0 && !seen.has(j)) { seen.add(j); n.push(j); o.push(j); } } f = n; }
  return o;
}
export function nearCity(h, minPop = 0) {
  let b = null, bd = 1e9;
  for (const c of M.cities) { if (c.pop < minPop) continue; const d = dist(c.h, h); if (d < bd) { bd = d; b = c; } }
  return b;
}
export function placeName(h) {
  const c = nearCity(h); const d = dist(c.h, h);
  if (!d) return c.n;
  const dx = M.cx[h] - M.cx[c.h], dy = M.cy[h] - M.cy[c.h], a = (Math.atan2(-dy, dx) / D2R + 360) % 360;
  return c.n + ['东', '东北', '北', '西北', '西', '西南', '南', '东南'][Math.round(a / 45) % 8] + (d * 25) + '公里';
}
/** 二叉堆（小顶） */
export class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(k, v) { const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v); while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; }
  pop() { const K = this.k, V = this.v, rk = K[0], rv = V[0], k = K.pop(), v = V.pop(), n = K.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; } this.lastK = rk; return rv; }
}
