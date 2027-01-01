// 战局差量同步：房主比对上次发送的内容，只发变化；队友与对手据此更新本地副本
import { G, setG, reindex, X } from '../engine/state.js';
import { derive, pack, unpack } from '../ui/save.js';

const ARR = ['own', 'fort', 'rail'], IDS = ['u', 'lead'], APP = ['log', 'hist', 'battles'], SKIP = new Set([...ARR, ...IDS, ...APP, 'own0', 'human']);
let last = null;
const r2 = x => Math.round(x * 100) / 100;
const mark = () => ({ g: G, arr: Object.fromEntries(ARR.map(k => [k, Array.from(G[k], r2)])), ids: Object.fromEntries(IDS.map(k => [k, new Map(G[k].map(o => [o.id, JSON.stringify(o)]))])), app: Object.fromEntries(APP.map(k => [k, new WeakSet(G[k])])), key: Object.fromEntries(Object.keys(G).filter(k => !SKIP.has(k)).map(k => [k, JSON.stringify(G[k])])) });
/** 全量状态，并以此为新的比对基准 */
export function full() { last = mark(); return pack(); }
/** 自上次以来的变化；没有变化时返回 null */
export function diff() {
  if (!last || last.g !== G) return { full: full() }; const o = {}; let n = 0;
  for (const k of ARR) { const c = [], L = last.arr[k], A = G[k]; for (let i = 0; i < A.length; i++) { const v = r2(A[i]); if (v !== L[i]) { c.push(i, v); L[i] = v; } } if (c.length) { (o.a = o.a || {})[k] = c; n++; } }
  for (const k of IDS) { const c = [], L = last.ids[k]; for (const x of G[k]) { const j = JSON.stringify(x); if (L.get(x.id) !== j) { c.push(x); L.set(x.id, j); } } if (c.length) { (o.i = o.i || {})[k] = c; n++; } }
  for (const k of APP) { const c = G[k].filter(x => !last.app[k].has(x)); if (c.length) { for (const x of c) last.app[k].add(x); (o.p = o.p || {})[k] = c; n++; } }
  const ks = Object.keys(G).filter(k => !SKIP.has(k)); for (const k of ks) { const j = JSON.stringify(G[k]); if (last.key[k] !== j) { (o.k = o.k || {})[k] = j === undefined ? null : G[k]; last.key[k] = j; n++; } }
  for (const k in last.key) if (!(k in G)) { (o.x = o.x || []).push(k); delete last.key[k]; n++; } // 整项删掉的，例如用完的滩头
  return n ? o : null;
}
export function load(t) { setG(unpack(t)); derive(); }
/** 应用差量。undefined 字段不会出现在 JSON 里，所以单位整体替换字段 */
export function apply(o) {
  if (o.full) return load(o.full);
  for (const k in o.a || {}) { const c = o.a[k]; for (let i = 0; i < c.length; i += 2) G[k][c[i]] = c[i + 1]; }
  for (const k in o.i || {}) { const by = new Map(G[k].map(x => [x.id, x])); for (const x of o.i[k]) { const y = by.get(x.id); if (y) { for (const f in y) if (!(f in x)) delete y[f]; Object.assign(y, x); } else G[k].push(x); } }
  for (const k in o.p || {}) { G[k].push(...o.p[k]); const m = { log: 1500, battles: 400 }[k]; if (m && G[k].length > m) G[k].splice(0, G[k].length - m); }
  for (const k in o.k || {}) G[k] = o.k[k]; for (const k of o.x || []) delete G[k];
  reindex(); derive(); return X;
}
