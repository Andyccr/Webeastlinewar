// 存档：IndexedDB 槽位 + 文件导入导出
import { G, setG, rng } from '../engine/state.js';
import { fdist } from '../engine/turn.js';
import { network, supplyMap } from '../engine/supply.js';
import { X } from '../engine/state.js';

export function pack(g = G) { return JSON.stringify({ ...g, rs: rng.s, own: [...g.own].join(''), own0: [...g.own0].join(''), fort: [...g.fort].map(r2), rail: [...g.rail].map(r2) }); }
const r2 = x => Math.round(x * 100) / 100;
export function unpack(t) {
  const g = JSON.parse(t); if (g.v !== 2 || !g.sid || !Array.isArray(g.u)) throw new Error('存档格式不符');
  g.own = Uint8Array.from(g.own, Number); g.own0 = Uint8Array.from(g.own0, Number); g.fort = Float32Array.from(g.fort); g.rail = Float32Array.from(g.rail); return g;
}
/** 装入状态并重建派生数据 */
export function restore(t) { const g = typeof t === 'string' ? unpack(t) : t; setG(g); rng.s = g.rs; derive(); }
export function derive() { fdist(0); fdist(1); X.supd = [null, null]; for (const s of [0, 1]) { network(s); X.supd[s] = supplyMap(s).D; } }

const db = () => new Promise((ok, no) => { const r = indexedDB.open('storm-eastern-front', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (m, f) => { const d = await db(); try { return await new Promise((ok, no) => { const t = d.transaction('s', m), r = f(t.objectStore('s')); t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error); }); } finally { d.close(); } };
export const put = (k, meta) => tx('readwrite', s => s.put({ meta: { ...meta, at: Date.now() }, d: pack() }, k));
export const get = k => tx('readonly', s => s.get(k));
export const del = k => tx('readwrite', s => s.delete(k));
export async function list() { const o = []; try { const k = await tx('readonly', s => s.getAllKeys()), v = await tx('readonly', s => s.getAll()); k.forEach((x, i) => o.push({ k: x, ...v[i].meta })); } catch { /* 浏览器禁用了本地存储 */ } return o.sort((a, b) => b.at - a.at); }
export function download(name) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([pack()], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
