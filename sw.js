// 离线缓存。原则：有网时总能拿到最新版；带指纹的文件内容不会变，直接用缓存；新版本全部载入成功后才替换旧版本
const C = 'sef-1', HOME = new URL('./', self.location).href, NEXT = HOME + '__next', own = u => u.startsWith(HOME) && !u.startsWith(HOME + 'sw.js');
const IV = { ignoreVary: true };
const put = async (k, r) => { try { await (await caches.open(C)).put(k, r); } catch { /* 空间不足时照常联网玩 */ } };
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('sef-') && k !== C) await caches.delete(k); await self.clients.claim(); })()));

/** 首页：先联网，4 秒没有回应或断网时用上次能正常进入的版本 */
async function page(e) {
  const c = await caches.open(C), old = await c.match(HOME, IV); const net = fetch(e.request).then(r => { if (r.ok && r.type === 'basic') e.waitUntil(put(NEXT, r.clone())); return r; });
  if (!old) return net; net.catch(() => 0); return Promise.race([net.then(r => r.status >= 500 ? old : r, () => old), new Promise(ok => setTimeout(() => ok(old), 4000))]);
}
async function file(e) {
  const c = await caches.open(C), q = e.request, fixed = new URL(q.url).searchParams.has('v'), hit = await c.match(q.url, IV);
  const get = () => fetch(q).then(r => { if (r.ok && r.type === 'basic') e.waitUntil(put(q.url, r.clone())); return r; });
  if (!hit) return get(); if (!fixed) e.waitUntil(get().catch(() => 0)); return hit; // 没有指纹的图片先用缓存，后台更新
}
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET' || !own(q.url)) return; if (q.mode === 'navigate') { const u = new URL(q.url); if (u.origin + u.pathname === HOME || u.pathname.endsWith('/index.html')) e.respondWith(page(e)); return; }
  if (q.cache === 'no-store' || q.cache === 'reload' || q.cache === 'no-cache' || q.headers.has('range')) { if (q.cache === 'reload') e.respondWith(fetch(q).then(r => { if (r.ok && new URL(q.url).searchParams.has('v')) e.waitUntil(put(q.url, r.clone())); return r; })); return; }
  if (/\/(js|css|assets)\//.test(q.url)) e.respondWith(file(e));
});
/** 游戏进入主菜单后通知一声：把这一版补齐，再清掉旧版本的文件 */
self.addEventListener('message', e => { if (e.data?.k === 'ok') e.waitUntil(keep(e.data.b)); });
async function keep(b) {
  const c = await caches.open(C); let r = await c.match(NEXT, IV), t = r && await r.text(); const good = x => x && x.includes(`name="sef-build" content="${b}"`);
  if (!good(t)) { const h = await c.match(HOME, IV); if (h && good(await h.text())) return; r = await fetch(HOME, { cache: 'no-cache' }); t = await r.text(); if (!good(t)) return; }
  const css = t.match(/css\/app\.css\?v=\w+/)?.[0], L = new Set([...t.matchAll(/(?:href|src)="((?:js|css|assets)\/[^"]+)"/g)].map(x => new URL(x[1], HOME).href)); L.add(HOME + 'assets/map/w_low.webp');
  if (css) { const x = await fetch(new URL(css, HOME)); for (const f of (await x.clone().text()).matchAll(/url\(["']?([^"')]+)/g)) if (!f[1].startsWith('data:')) L.add(new URL(f[1], HOME + 'css/').href); }
  for (const u of L) if (!await c.match(u, IV)) { const x = await fetch(u); if (!x.ok) return; await c.put(u, x); }
  await c.put(HOME, new Response(t, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })); await c.delete(NEXT);
  for (const q of await c.keys()) if (new URL(q.url).searchParams.has('v') && !L.has(q.url)) await c.delete(q);
}
