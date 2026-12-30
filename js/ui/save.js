// 存档：IndexedDB 槽位 + 文件导入导出
import { G, setG, rng } from '../engine/state.js';
import { fdist } from '../engine/turn.js';
import { network, supplyMap } from '../engine/supply.js';
import { X, countSubs } from '../engine/state.js';

export function pack(g = G) { return JSON.stringify({ ...g, rs: rng.s, own: [...g.own].join(''), own0: [...g.own0].join(''), fort: [...g.fort].map(r2), rail: [...g.rail].map(r2) }); }
const r2 = x => Math.round(x * 100) / 100;
export function unpack(t) {
  const g = JSON.parse(t); if (g.v !== 2 || !g.sid || !Array.isArray(g.u)) throw new Error('存档格式不符');
  g.own = Uint8Array.from(g.own, Number); g.own0 = Uint8Array.from(g.own0, Number); g.fort = Float32Array.from(g.fort); g.rail = Float32Array.from(g.rail); return g;
}
/** 装入状态并重建派生数据 */
export function restore(t) { const g = typeof t === 'string' ? unpack(t) : t; setG(g); rng.s = g.rs; derive(); }
export function derive() { if (G.u.some(u => u.t === 'hq' && u.nd == null)) countSubs(); fdist(0); fdist(1); X.supd = [null, null]; for (const s of [0, 1]) { network(s); X.supd[s] = supplyMap(s).D; } }

// s 存进度，m 存摘要，列存档时不必读出全部进度
let con = null; // 保持连接，关闭网页的瞬间才来得及写入
const open = () => new Promise((ok, no) => { const r = indexedDB.open('storm-eastern-front', 2); r.onupgradeneeded = () => { for (const n of ['s', 'm']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('存档正被另一个页面使用')); });
const db = async () => { const d = await open(); d.onversionchange = () => { d.close(); con = null; }; d.onclose = () => { con = null; }; return con = d; };
const tx = async (m, f) => { let d = con || await db(), t; try { t = d.transaction(['s', 'm'], m); } catch { d = await db(); t = d.transaction(['s', 'm'], m); } return await new Promise((ok, no) => { const r = f(t.objectStore('s'), t.objectStore('m')); t.oncomplete = () => ok(r?.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error); }); };
const write = (k, meta, d) => tx('readwrite', (s, m) => { m.put(meta, k); s.put({ meta, d }, k); });
export const put = (k, meta) => write(k, { ...meta, at: Date.now() }, pack());
export const get = k => tx('readonly', s => s.get(k));
export const del = k => tx('readwrite', (s, m) => { for (const x of [].concat(k)) { s.delete(x); m.delete(x); } });
export async function list() {
  const o = []; try {
    const k = await tx('readonly', (s, m) => m.getAllKeys()), v = await tx('readonly', (s, m) => m.getAll()), all = await tx('readonly', s => s.getAllKeys()); k.forEach((x, i) => o.push({ k: x, ...v[i] }));
    for (const x of all) if (!k.includes(x)) { const r = await get(x); if (r?.meta) { o.push({ k: x, ...r.meta }); await tx('readwrite', (s, m) => m.put(r.meta, x)); } } // 旧版存档补上摘要
  } catch { /* 浏览器禁用了本地存储 */ } return o.sort((a, b) => b.at - a.at);
}
/** 自动存档各局分开：保留最近 4 周，另加每 13 周一份、最多 3 份；周中进度单独一份 */
export function stale(L, id) { const W = L.filter(x => x.gid === id && x.kind === 'week').sort((a, b) => b.at - a.at); let n = 0; return W.slice(4).filter(x => !(x.t % 13 === 0 && n++ < 3)).map(x => x.k); }
export async function auto(meta, mid) {
  const id = meta.gid, k = mid ? `w_${id}` : `a_${id}_${meta.t}.${G.side}`, x = { ...meta, kind: mid ? 'mid' : 'week', at: Date.now() }, d = pack();
  try { await write(k, x, d); } catch (e) { if (e?.name !== 'QuotaExceededError') throw e; const seen = new Set(), D = []; for (const y of await list()) if (y.kind === 'week') { if (seen.has(y.gid)) D.push(y.k); seen.add(y.gid); } await del(D); await write(k, x, d); }
  if (!mid) await del([`w_${id}`, ...stale(await list(), id)]);
}
/** 按对局归类，每局最近的在前 */
export function games(L) { const o = new Map(); for (const x of L) { const id = x.gid || x.k; (o.get(id) || o.set(id, []).get(id)).push(x); } return [...o.values()]; }
export function download(name) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([pack()], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
