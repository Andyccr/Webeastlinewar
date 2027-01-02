import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { loadMap, M, dist, nbs, within } from '../js/engine/geo.js';
loadMap(JSON.parse(fs.readFileSync(new URL('../assets/map.json', import.meta.url))));
const S = await import('../js/engine/state.js'), T = await import('../js/engine/turn.js'), Sup = await import('../js/engine/supply.js'), A = await import('../js/engine/ai.js'), V = await import('../js/engine/move.js'), C = await import('../js/engine/combat.js'), Save = await import('../js/ui/save.js');
const { SCEN } = await import('../js/data/scen.js'), { TOE, BUILD } = await import('../js/data/toe.js'), { EQ, AIR } = await import('../js/data/equip.js');
const X = S.X; const start = (sid, o = {}) => { S.newGame(sid, { seed: 7, human: [false, false], ...o }); T.beginSide(); return S.G; };
const side = () => { for (const _ of A.aiTurn(S.G.side)); T.endSide(); if (!S.G.over) T.beginSide(); };
/** 每个状态都必须满足的约束 */
function sane(w) {
  const G = S.G; for (const u of S.live()) {
    assert.ok(M.land[u.h], `${w} ${u.n} 在陆地上`); for (const e in u.el) assert.ok(Number.isFinite(u.el[e]) && u.el[e] >= 0, `${w} ${u.n} ${e}`); for (const k of ['sup', 'fuel', 'amm', 'fat', 'mor', 'exp', 'mp']) assert.ok(Number.isFinite(u[k]) && u[k] >= 0, `${w} ${u.n} ${k}=${u[k]}`);
    if (u.hq) assert.ok(S.U(u.hq), `${w} ${u.n} 上级存在`);
  }
  for (const [h, L] of X.at) { assert.ok(new Set(L.map(u => u.s)).size === 1, `${w} ${h} 双方不同格`); assert.ok(S.stackPts(h) <= S.STACK, `${w} ${h} 堆叠`); }
  const z = [new Uint8Array(M.N), new Uint8Array(M.N)]; for (const u of S.live()) if (S.zocs(u)) for (const j of nbs(u.h)) z[u.s][j]++; for (const s of [0, 1]) assert.deepEqual(X.zoc[s], z[s], `${w} 控制区索引`);
  for (const s of [0, 1]) for (const k of ['men', 'arm', 'ap', 'trucks']) assert.ok(G.pool[s][k] >= 0, `${w} 储备 ${k}`);
}
test('地图：邻接对称、城市都在陆地', () => { for (let i = 0; i < M.N; i++) for (let d = 0; d < 6; d++) { const j = M.nb[i * 6 + d]; if (j >= 0) { assert.equal(M.nb[j * 6 + (d + 3) % 6], i); assert.equal(dist(i, j), 1); assert.equal(M.riv[i * 6 + d], M.riv[j * 6 + (d + 3) % 6]); } } for (const c of M.cities) assert.ok(M.land[c.h], c.n); assert.equal(within(5000, 2).length, 19); });
test('数据：编制引用的装备与升级都存在', () => { for (const k in TOE) { for (const e in TOE[k].el) assert.ok(EQ[e], `${k}:${e}`); if (TOE[k].up) assert.ok(TOE[TOE[k].up[0]]); if (k !== 'hq') assert.ok(TOE[k].raw > 0, k); } for (const L of BUILD) for (const b of L) assert.ok(TOE[b[0]], b[0]); });
for (const sid in SCEN) test(`剧本 ${SCEN[sid].n}：开局合法并能推进两周`, () => { start(sid); sane('开局'); assert.ok(S.divs(0).length > 10 && S.divs(1).length > 10); for (let i = 0; i < 4 && !S.G.over; i++) side(); sane('两周后'); });
test('同一种子结果一致', () => { const run = () => { start('road'); for (let i = 0; i < 4; i++) side(); return Save.pack(); }; assert.equal(run(), run()); });
test('存档往返后继续推进，结果一致', () => { start('road'); side(); side(); const t = Save.pack(); side(); side(); const a = S.divs().map(u => [u.id, u.h, S.men(u)]); Save.restore(t); assert.equal(Save.pack(), t); side(); side(); sane('读档'); assert.ok(a.length && S.divs().length); });
test('移动：扣除机动力、占领土地、不超过堆叠', () => { start('road'); const u = S.divs(0).filter(u => S.toe(u).sym === 'arm').sort((a, b) => V.reach([b]).size - V.reach([a]).size)[0], R = V.reach([u]); const h = [...R.keys()].filter(h => S.G.own[h] === 1 && V.canStack(h, [u]))[0]; assert.ok(h); const mp = u.mp, c = R.get(h).c; const r = V.moveStack([u], h, R); assert.equal(r.path.at(-1), h); assert.equal(S.G.own[h], 0); assert.ok(Math.abs(u.mp - (mp - c)) < 1e-6); });
test('战斗：双方都有损失，弹药与机动力下降', () => { start('barb'); let n = 0; for (const u of S.divs(0)) { const h = nbs(u.h).find(j => S.combatAt(j, 1).length); if (h == null || !C.canAttack(u, h, true)) continue; const m0 = S.men(u), a0 = u.amm; const r = C.attack([u], h); assert.ok(r.a0.men > 0 && r.d0.men > 0); assert.ok(S.men(u) <= m0 && u.amm < a0); assert.equal(r.win, r.r >= 2 || r.r === 2); if (++n > 25) break; } assert.ok(n > 5); sane('战斗后'); });
test('被围部队得不到补给', () => { start('uran'); for (let i = 0; i < 12 && !S.divs().some(u => u.iso > 2 && S.supF(u) < 1); i++) side(); const L = S.divs().filter(u => u.iso > 2); assert.ok(L.length); assert.ok(L.some(u => S.supF(u) < 1)); });
test('番号不重复：各剧本开局、组建之后都没有同名的部队', () => { const dup = () => { const n = S.live().map(u => u.s + u.n); return n.filter((x, i) => n.indexOf(x) !== i); }; for (const k in SCEN) { S.newGame(k, { seed: 3 }); assert.deepEqual(dup(), [], k); } start('zita'); S.G.pool[1].ap = 900; for (let i = 0; i < 40; i++) T.buildUnit(1, 'tb42', 7); const n = S.G.rein.filter(r => r.n).map(r => r.n); assert.equal(new Set(n).size, n.length); });
test('补给：到货少但后路通着的部队停在相称的水平，不会掉到零', () => { let a = 100, b = 0; for (let i = 0; i < 30; i++) { a = Sup.drift(a, .4); b = Sup.drift(b, .4); } assert.ok(Math.abs(a - 30) < 1 && Math.abs(b - 30) < 1); assert.equal(Sup.drift(60, 0), 23); assert.ok(Sup.drift(50, .8) > 70); for (let f = 0; f < 1; f += .05) for (let v = 0; v <= 100; v += 5) assert.ok(Sup.drift(v, f + .05) >= Sup.drift(v, f) - 1e-9, v + ' ' + f); });
test('组建与换将扣除行政点', () => { start('barb'); const P = S.G.pool[0]; P.ap = 30; assert.equal(T.buildUnit(0, 'gs', 10), null); assert.equal(P.ap, 20); const q = S.G.u.find(u => u.t === 'hq' && u.lv === 2 && u.s === 0), l = S.mkLeader(0, null, 3); assert.equal(T.changeLeader(q, l), null); assert.equal(q.ld, l.id); assert.ok(P.ap < 20); });
test('库存战车够用时组建更省行政点、到达即满装；库存不够时照旧', () => {
  start('zita'); const P = S.G.pool[1], q = S.G.u.find(u => u.t === 'hq' && u.lv === 2 && u.s === 1); P.men = 2e5; P.ap = 100; for (const e in P.eq) P.eq[e] = 0; assert.equal(Sup.buildCost(1, 'tc43', 22), 22);
  P.eq.t34 = 200; P.eq.t70 = 50; P.eq.su76 = 20; assert.equal(Sup.buildCost(1, 'tc43', 22), 17); assert.equal(Sup.buildCost(1, 'sr43', 9), 9); assert.equal(T.buildUnit(1, 'tc43', 17), null); assert.deepEqual([P.eq.t34, P.eq.t70, P.eq.su76], [40, 0, 0]);
  const r = S.G.rein.at(-1); for (let i = 0; i < 9 && !S.G.u.some(u => u.n === r.n); i++) side(); const u = S.G.u.find(u => u.n === r.n); assert.ok(u && u.el.t34 >= 150, '到达时战车满编'); assert.ok(q);
});
test('空军：停产机型换装、同型合并，多余的备用飞机转走，前线规模不超上限', () => {
  start('zita'); const G = S.G, a = G.air.find(a => a.s === 1 && a.w.some(w => AIR[w.m].role === 'f')), P = G.pool[1]; a.w.push({ m: 'mig3', n: 60, dam: 0, exp: 40, fat: 0, full: 60 }); P.air.la5 = 5000; P.air.yak9 = 5000; for (let i = 0; i < 4; i++) side();
  assert.ok(!a.w.some(w => w.m === 'mig3'), '米格-3 已换装'); for (const q of G.air) assert.equal(new Set(q.w.map(w => w.m)).size, q.w.length, q.n); assert.ok(P.air.yak9 < 5000 && P.air.la5 < 5000); for (const q of G.air) for (const w of q.w) assert.ok(w.n >= 0 && w.dam >= 0 && w.dam <= w.n, q.n);
});
test('加强炮火准备：扣军备、只限准备进攻、军备不够就不打', () => {
  start('zita'); while (S.G.side !== 1) side(); const P = S.G.pool[1], L = []; for (const u of S.divs(1)) for (const h of nbs(u.h)) if (S.combatAt(h, 0).length && C.canAttack(u, h, true)) { L.push([u, h]); break; } assert.ok(L.length > 3);
  const go = (i, o) => { const [u, h] = L[i], a = P.arm, c = C.barCost([u]), r = C.attack([u], h, o); return [a - P.arm, c, r]; }; let [d, c, r] = go(0, { delib: true, bar: true }); assert.ok(c > 0 && d === c && r.bar === c && r.mods.includes('加强炮火准备')); const ok = L.slice(1).findIndex(([u, h]) => !u.dead && C.canAttack(u, h, true) && S.combatAt(h, 0).length) + 1; assert.ok(ok > 0); P.arm = 5; [d, c, r] = go(ok, { delib: true, bar: true }); assert.ok(d === 0 && !r.bar);
});
test('短剧本能打到结局', () => { start('road'); for (let i = 0; i < 40 && !S.G.over; i++) side(); assert.ok(S.G.over && S.G.over.r >= 0 && S.G.over.r <= 4); });
const Q = await import('../js/engine/conquest.js');
test('征服模式：要地比重合计 100，且城市都存在', () => { for (const w of Q.WILL) { assert.equal(Object.values(w).reduce((a, b) => a + b, 0), 100); for (const k in w) assert.ok(M.city[k], k); } });
test('征服模式：首都失守不结束战争，意志降到底并持续两周才投降', () => {
  start('bagr', { mode: 'conq' }); const G = S.G; assert.equal(G.mode, 'conq'); assert.ok(Q.will(0).v > 50 && Q.will(1).v > 80);
  G.own[M.city.berlin.h] = 1; assert.equal(Q.conquestTick(), -1); assert.ok(G.ev.cap0 && G.ev.wm[0] < 0);
  for (const k in Q.WILL[0]) { G.own[M.city[k].h] = 1; G.city[k].t = G.turn; } const part = Q.will(0).v; for (const k in Q.WILL[0]) G.city[k].t = G.turn - 9; S.X.supd = null; assert.ok(Q.will(0).v < part); assert.ok(Q.will(0).v <= Q.FALL); assert.equal(Q.conquestTick(), -1); assert.equal(Q.conquestTick(), 4);
  for (const k in Q.WILL[0]) G.own[M.city[k].h] = 0; assert.equal(Q.conquestTick(), -1); assert.equal(G.ev.low[0], 0);
});
test('普通剧本结束后可以继续征服，停战后也可以', () => {
  start('vist'); const G = S.G; G.T = 1; side(); side(); assert.ok(G.over); const t = G.turn; assert.equal(T.continueConquest(), true); assert.equal(G.over, null); assert.equal(G.side, 0); assert.equal(G.turn, t + 1); T.beginSide(); sane('继续'); side(); side(); assert.ok(G.over || G.turn === t + 2);
  G.over = null; T.makePeace(); assert.equal(G.over.how, 'peace'); assert.ok(T.continueConquest()); assert.equal(G.over, null);
});
test('征服模式越过 1945 年仍能生产与推进', () => { start('vist', { mode: 'conq' }); S.G.turn = 90; T.beginSide(); assert.ok(S.ym() > '4509'); sane('1946'); side(); assert.ok(S.G.pool[1].armW > 0 && S.G.pool[1].menW > 0); side(); sane('1946 后'); });
test('征服模式存档往返一致', () => { start('road', { mode: 'conq' }); side(); side(); const t = Save.pack(); Save.restore(t); assert.equal(Save.pack(), t); assert.ok(Q.conq()); });
test('局部剧本的征服模式能分出胜负', () => { start('road', { mode: 'conq' }); for (let i = 0; i < 120 && !S.G.over; i++) side(); assert.ok(S.G.over); });

const Ar = await import('../js/engine/army.js'), Cmd = await import('../js/engine/cmd.js');
const w0 = { s: 0, p: null };
test('集团军：准备度提高进攻、战斗消耗、每周积累', () => { start('barb'); const q = Ar.armies(0).find(q => Ar.troops(q).length > 4), us = Ar.troops(q).slice(0, 2); q.prep = 100; Ar.setOrder(q, 'att', M.city.minsk.h); assert.ok(Math.abs(Ar.prepMul(us) - 1.22) < 1e-9); Ar.setOrder(q, 'def'); assert.ok(Math.abs(Ar.prepMul(us) - 1.11) < 1e-9); Ar.spend(us, true); assert.equal(q.prep, 95); q.prep = 20; Ar.weekly(0); assert.ok(q.prep > 20 && q.prep <= 100); assert.ok(Ar.setOrder(q, 'att', -1)); assert.ok(Ar.setOrder(q, 'constructor')); });
test('集团军：组建、调入、合并扣除行政点并保持隶属', () => { start('barb'); const P = S.G.pool[0]; P.ap = 40; const us = S.divs(0).filter(u => Ar.armyOf(u)).slice(0, 3), r = Cmd.run('mkarmy', [us.map(u => u.id)], w0); assert.ok(!r.err, r.err); assert.equal(P.ap, 28); const q = S.U(r.id); assert.equal(Ar.troops(q).length, 3); const o = Ar.armies(0).find(x => x !== q); assert.ok(!Cmd.run('unite', [q.id, o.id], w0).err); assert.ok(q.dead); assert.ok(us.every(u => Ar.armyOf(u) === o)); sane('合并后'); });
test('集团军：参谋部执行任务后状态合法，进攻方会发起战斗', () => { start('barb', { human: [true, false] }); const r = Cmd.run('suggest', [], w0); assert.ok(r.n > 5); let n = 0; for (const e of A.runArmies(0, Ar.armies(0), { rest: true })) if (e.k === 'battle') n++; assert.ok(n > 10); sane('执行后'); const Q = Ar.armies(0).filter(q => Ar.troops(q).length); Ar.setOrder(Q[0], 'res'); Ar.setOrder(Q[1], 'mov', M.city.warsaw.h); for (const _ of A.runArmies(0, Q.slice(0, 2))); sane('休整与机动'); });
test('命令：拒绝越权、越界和非法参数', () => { start('barb'); const u = S.divs(0).find(u => Ar.armyOf(u)), e = S.divs(1)[0], q = Ar.armyOf(u); q.pl = 2; assert.ok(Cmd.run('move', [[u.id], u.h + 1], { s: 0, p: 1 }).err); assert.ok(Cmd.run('order', [q.id, 'def'], { s: 0, p: 1 }).err); assert.ok(!Cmd.run('order', [q.id, 'def'], { s: 0, p: 2 }).err); assert.ok(Cmd.run('move', [[e.id], e.h], { s: 0, p: null }).err); assert.ok(Cmd.run('move', [[u.id], u.h], { s: 1, p: null }).err); assert.ok(Cmd.run('move', [[u.id], M.N - 1], w0).err); for (const [k, a] of [['constructor', []], ['dpri', ['__proto__', 1]], ['evac', ['constructor']], ['addsu', [q.id, 'constructor']], ['air', [1, 'toString', 5]], ['move', [null, 1]], ['attack', [[], 5]], ['rr', [999, 1]]]) assert.ok(Cmd.run(k, a, w0).err, k); });
test('联机同步：差量还原后与房主一致', async () => {
  globalThis.location ??= { search: '' }; const Sy = await import('../js/net/sync.js'); start('road'); const f0 = Sy.full(); let host = S.G; const D = []; for (let i = 0; i < 5; i++) { for (const _ of A.aiTurn(S.G.side)) if (S.rng.f() < .05) { const d = Sy.diff(); if (d) D.push(JSON.stringify(d)); } T.endSide(); T.beginSide(); D.push(JSON.stringify(Sy.diff())); } assert.equal(Sy.diff(), null);
  const strip = t => { const o = JSON.parse(t); delete o.rs; return o; }, a = strip(Save.pack()); Sy.load(f0); for (const d of D) Sy.apply(JSON.parse(d)); assert.notEqual(S.G, host); assert.deepEqual(strip(Save.pack()), a); sane('客人'); });
test('被围头一周还有大半机动力，之后减半以上；电脑会带被围部队突围', () => {
  start('uran'); const avg = (u, k) => { u.iso = k; let t = 0; for (let i = 0; i < 60; i++) t += V.calcMP(u); return t / 60; };
  const u = S.divs(0).find(u => S.toe(u).mob === 'foot' && u.sup > 60), a = avg(u, 0), b = avg(u, 2), c = avg(u, 3); u.iso = 0; assert.ok(b > a * .6 && b < a * .8, `${a} ${b}`); assert.ok(c < a * .55, `${a} ${c}`);
  /* 单局突围率在两成到五成五之间波动，三局合计才稳定 */
  let out = 0, seen = 0; for (const seed of [7, 8, 9]) { start('uran', { seed }); for (let i = 0; i < 24 && !S.G.over; i++) { const w = S.G.side === 0 ? S.divs(0).filter(u => u.iso === 2).map(u => [u, u.h]) : []; side(); for (const [u, h] of w) { seen++; if (!u.dead && u.h !== h) out++; } } } assert.ok(seen > 0 && out > seen * .25, `${out}/${seen}`);
});
test('合力突围：只动点名的被围部队，读档后也有效；后路预警数值合理', () => {
  start('barb'); let g = []; for (let i = 0; i < 12 && g.length < 6; i++) { side(); if (S.G.side === 1) g = S.divs(1).filter(u => u.iso && u.mp > 4); } assert.ok(g.length > 5); Save.restore(Save.pack()); X.supd = null;
  const ids = g.map(u => u.id), was = new Map(S.divs(1).map(u => [u.id, u.h])); let n = 0; for (const _ of A.breakoutBy(1, ids)) n++; assert.ok(n > 0); for (const u of S.divs(1)) if (!ids.includes(u.id)) assert.equal(u.h, was.get(u.id)); sane('突围');
  T.fdist(0); const E = Sup.neck(0); assert.ok(S.divs(0).some(u => E[u.h] >= 0) && E.every((v, h) => v < 0 || S.G.own[h] === 0));
});
test('被围周数：玩家回合中途刷新不会多算', () => { start('barb'); for (let i = 0; i < 3; i++) side(); while (S.G.side !== 1) side(); const L = S.divs(1).filter(u => u.iso); assert.ok(L.length); const a = L.map(u => u.iso); Sup.isoCheck(1, 1); Sup.isoCheck(1, 1); assert.deepEqual(L.map(u => u.iso), a); });
test('剧本开局：芬兰参战期间，芬兰本土和赫尔辛基归轴心国', () => { for (const sid of ['barb', 'typh', 'blau', 'uran', 'zita', 'bagr']) { start(sid); assert.equal(S.G.own[M.city.helsinki.h], 0, sid); } });
test('合力突围：读档后电脑还没行动过也能执行', async () => {
  start('barb'); let g = []; for (let i = 0; i < 12 && g.length < 6; i++) { side(); if (S.G.side === 1) g = S.divs(1).filter(u => u.iso && u.mp > 4); }
  const t = Save.pack(), ids = g.map(u => u.id), { execFileSync } = await import('node:child_process'), f = new URL('./.tmp-save.json', import.meta.url); fs.writeFileSync(f, t);
  try { const code = `import fs from 'node:fs'; const g = await import('./js/engine/geo.js'); g.loadMap(JSON.parse(fs.readFileSync('assets/map.json'))); const Save = await import('./js/ui/save.js'), A = await import('./js/engine/ai.js'); Save.restore(fs.readFileSync('tests/.tmp-save.json', 'utf8')); let n = 0; for (const _ of A.breakoutBy(1, ${JSON.stringify(ids)})) n++; console.log(n);`; assert.ok(+execFileSync(process.execPath, ['--input-type=module', '-e', code], { cwd: new URL('..', import.meta.url) }) > 0); } finally { fs.unlinkSync(f); }
});
test('战史：逐周记录能还原每周战线，旧存档缺记录也不出错', async () => {
  const H = await import('../js/engine/chron.js'); start('road'); const O = [S.G.own.slice()]; for (let i = 0; i < 8 && !S.G.over; i++) { side(); if (S.G.hist.length === O.length) O.push(S.G.own.slice()); }
  const F = H.frames(); assert.equal(F.length, O.length); assert.ok(F.length >= 4); assert.deepEqual(F.at(-1).own, O.at(-1)); assert.ok(F.some(f => f.d.length > 20 && f.f.length)); assert.deepEqual(H.weekAgo(), F.at(-2).own);
  Save.restore(Save.pack()); assert.deepEqual(H.frames(), F); for (const x of S.G.hist) { delete x.d; delete x.f; } assert.equal(H.weekAgo(), null); assert.equal(H.frames().length, 1); side(); side(); const L = H.frames(); assert.equal(L.length, 2); assert.ok(L[1].late); assert.deepEqual(L[1].own, S.G.own); assert.deepEqual(H.weekAgo(), S.G.own);
});
test('部队战绩：战果按参战部队平分，占领守住要地留名，合编后不丢', async () => {
  const D = await import('../js/engine/deeds.js'); start('barb'); let cut = 0; for (let i = 0; i < 6; i++) { const n = S.G.battles.length; side(); if (S.G.battles.length < n) cut = 1; }
  const sum = s => S.G.u.filter(u => u.s === s).reduce((a, u) => a + (u.ks?.[0] || 0), 0), hit = s => S.G.battles.reduce((a, b) => a + (b.s === s ? b.dL.men : b.aL.men), 0); if (!cut) for (const s of [0, 1]) assert.ok(Math.abs(sum(s) - hit(s)) < S.G.battles.length * 5 + 1);
  assert.ok(sum(0) > 1e4); const H = D.heroes(0); assert.ok(H.length === 20 && D.merit(H[0]) >= D.merit(H[19])); assert.ok(S.G.u.some(u => u.hon?.some(x => x[1] === 'c'))); for (const u of S.G.u) for (const x of u.hon || []) { assert.ok(u.hon.length <= 10); assert.ok(!/undefined/.test(D.honorText(x))); }
  const a = { w: 2, l: 1, ks: [10, 1, 0], hon: [[3, 'c', 5, 1]] }, b = { w: 1, l: 0 }, q = {}; D.pool(q, [a, b]); assert.deepEqual([q.w, q.l, q.ks, q.hon.length], [3, 1, [10, 1, 0], 1]);
});
test('远程行军每周自动前进并到达，待命遇袭恢复', async () => {
  start('barb', { human: [true, false] }); const w = { s: 0, p: null }, F = S.X.fdist[0], u = S.divs(0).find(x => x.c === 'G' && F[x.h] <= 2 && !S.X.zoc[1][x.h] && TOE[x.t].mob === 'foot'), to = M.city.warsaw?.h ?? S.divs(0).find(x => F[x.h] > 8).h;
  const all = M.cities.filter(c => S.G.own[c.h] === 0 && S.active(c.h) && F[c.h] > 12 && dist(c.h, u.h) > 14).sort((a, b) => dist(a.h, u.h) - dist(b.h, u.h)); let r, t = -1; for (const c of all) { r = Cmd.run ? Cmd.run('march', [[u.id], c.h], w) : null; if (r && !r.err) { t = c.h; break; } }
  assert.ok(t >= 0, r?.err); assert.equal(u.mt, t); let d = dist(u.h, t); for (let i = 0; i < 12 && u.mt != null; i++) { T.endSide(); T.beginSide(); side(); const e = dist(u.h, t); assert.ok(e < d || u.mt == null, '没有前进'); d = e; assert.equal(S.G.own[u.h], 0); } assert.ok(d <= 2); void to;
  const v = S.divs(0).find(x => x !== u && x.st === 0); v.hd = 1; v.fought = S.G.turn; const Mr = await import('../js/engine/march.js'); Mr.marchAll(0); assert.equal(v.hd, undefined); sane('行军后');
});
const An = await import('../js/engine/annals.js'), Hd = await import('../js/data/history.js');
test('史实日期：城市存在、先后有序，并与各剧本开局一致', () => {
  for (const T of [Hd.SU, Hd.AX]) for (const id in T) { assert.ok(M.city[id], id); assert.match(T[id], /^\d{6}~?( \d{6}~?)*$/, id); const L = An.flips(id); for (let i = 0; i < L.length; i++) assert.ok(Number.isFinite(L[i].d) && (!i || L[i].d > L[i - 1].d), id); }
  const bad = []; for (const sid in SCEN) { S.newGame(sid, { seed: 1 }); for (const c of M.cities) if (c.vp >= 3 && S.active(c.h)) { const s = An.holder(c.id, 1); if (s >= 0 ? s !== S.G.own[c.h] : S.G.own[c.h] !== (M.cty[c.h] === 'S' ? 1 : 0)) bad.push(`${sid}:${c.id}`); } }
  // 开局战线是几天内的近似，或城市当时一分为二
  assert.deepEqual(bad.sort(), ['typh:melitopol', 'typh:zaporozhye', 'uran:voronezh', 'vist:helsinki', 'vist:memel']);
});
test('与史实对照：早晚周数、刚夺回的城市不比较、旧存档也能列出', () => {
  start('barb'); const G = S.G, h = M.city.kiev.h, last = () => S.G.log.at(-1).m; const w = An.weekOf(Date.UTC(1941, 8, 19)); assert.equal(w, 13);
  G.turn = w - 3; V.capture(h, 0); assert.match(last(), /比史实早 3 周/); G.turn++; V.capture(h, 1); assert.doesNotMatch(last(), /史实/); G.turn = w + 9; V.capture(h, 0); assert.match(last(), /比史实晚 9 周/);
  V.capture(M.city.moscow.h, 0); assert.doesNotMatch(last(), /史实/); const R = An.compare(), r = R.rows.find(x => x.c.id === 'kiev'); assert.equal(r.w, w); assert.equal(r.t, w + 9); assert.ok(R.rows.some(x => x.c.id === 'moscow' && x.w === null)); assert.ok(R.more[0].some(c => c.id === 'moscow'));
});
test('查找评分：番号按整段数字匹配', async () => { const src = fs.readFileSync(new URL('../js/ui/finder.js', import.meta.url), 'utf8'), f = new Function(src.match(/export (function score[\s\S]*?\n})/)[1] + ';return score')(); assert.equal(f('基辅', '基辅'), 100); assert.ok(f('第16装甲师', '16装甲') > f('第116装甲师', '16装甲')); assert.ok(f('第16装甲师', '16师') > 0); assert.equal(f('第116装甲师', '16师'), 0); assert.equal(f('基辅', '明斯克'), 0); });
test('补给预计：推算后局面原样恢复，深入敌后显示断绝', async () => { const F = await import('../js/engine/forecast.js'); start('barb'); const us = [S.divs(0).filter(u => S.toe(u).sym === 'arm').sort((a, b) => V.reach([b]).size - V.reach([a]).size)[0]], R = V.reach(us), key = () => JSON.stringify([[...X.zoc[0]], [...X.zoc[1]], [...S.G.own], us[0].h]), k = key(); for (const h of [...R.keys()].slice(0, 30)) { const r = F.landing(us, V.pathTo(R, h)); assert.ok(r.f === -1 || (r.f >= 0 && r.f <= 1)); } assert.equal(key(), k); assert.equal(F.landing(us, [us[0].h, M.city.moscow.h]).f, -1); });
test('险情：看不见的敌军不计入，撤走守军后风险上升', async () => { const H = await import('../js/engine/threat.js'); start('uran'); T.fdist(0); const e = v => v, all = H.dangers(0, () => 4, e); assert.ok(all.size > 20); for (const [h, r] of all) assert.ok(Number.isFinite(r) && r > 0 && S.G.own[h] === 0); assert.equal(H.dangers(0, () => 0, e).size, 0); const h = [...all.keys()].find(h => S.combatAt(h, 0).length > 1), u = S.combatAt(h, 0)[0]; S.place(u, S.G.u.find(q => q.t === 'hq' && q.s === 0 && q.h >= 0 && X.fdist[0][q.h] > 4).h); assert.ok(H.dangers(0, () => 4, e).get(h) > all.get(h)); });
test('网页指纹与文件内容一致（不一致时运行 node tools/stamp.mjs）', async () => { const o = (await import('../tools/stamp.mjs')).build(); for (const f in o) assert.equal(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), o[f], f); });
test('自动存档：最近四周加每季度一份，各局互不影响', () => { const L = []; for (let t = 1; t <= 60; t++) L.push({ k: 'x' + t, gid: 'x', kind: 'week', t, at: t }); L.push({ k: 'y1', gid: 'y', kind: 'week', t: 1, at: 1 }, { k: 'm', gid: 'x', kind: 'man', t: 2, at: 2 }); const D = new Set(Save.stale(L, 'x')), keep = L.filter(x => !D.has(x.k)).map(x => x.k); assert.deepEqual(keep, ['x26', 'x39', 'x52', 'x57', 'x58', 'x59', 'x60', 'y1', 'm']); assert.equal(Save.games(L).length, 2); });
test('战报：各因素倍数相乘等于战前估计到最终结果的变化', () => { start('uran'); for (let i = 0; i < 4; i++) side(); const L = S.G.battles; assert.ok(L.length > 20); for (const b of L) { const p = b.why.reduce((x, y) => x * y[1], 1); assert.ok(b.why.every(x => x[1] > 0 && Number.isFinite(x[1]))); if (b.est > .1 && b.r > .1) assert.ok(Math.abs(Math.log(p * b.est / b.r)) < .06, `${p} ${b.est} ${b.r}`); } });
test('围城：孤城不再是补给源，孤立港口海运逐周减少；补给站手动优先级不被自动调整覆盖', () => { start('vist'); const b = M.city.berlin.h; assert.ok(Sup.network(0).has(b)); for (const h of within(b, 2)) if (h !== b) { S.G.own[h] = 1; for (const u of S.at(h).slice()) if (u.s === 0) S.removeUnit(u); } assert.ok(Sup.pocket(b, 0)); assert.ok(!Sup.depots(0).has(b)); S.G.sg = { danzig: 3 }; assert.equal(Sup.seaF(M.city.danzig.h), 1); S.G.sg.danzig = 30; assert.equal(Sup.seaF(M.city.danzig.h), .3); const h = +Object.keys(S.G.dep[1])[0] || [...Sup.depots(1).keys()][0]; S.G.dep[1][h] ||= { st: 1500, p: 2 }; const q = S.G.dep[1][h]; Object.assign(q, { p: 1, m: 1 }); Sup.supplyPhase(1); assert.equal(q.p, 1); delete q.m; q.au = 1; q.dem = 1e6; assert.ok(Sup.autoP(q)); });
test('参谋部进攻风格：执行后恢复默认设置，中途停止也一样', () => { start('barb'); const w = { ...A.W[0] }; for (const _ of A.runArmies(0, Ar.armies(0), { rest: true, style: 2 })) break; assert.deepEqual({ ...A.W[0] }, w); for (const _ of A.runArmies(0, Ar.armies(0).slice(0, 2), { style: 0 })); assert.deepEqual({ ...A.W[0] }, w); });
test('执行集团军任务：1942 年 11 月以前的苏军只做正面突破，不纵深穿插，之后不受限制', () => {
  const deep = (sid, n) => { start(sid, { human: [false, true] }); let m = 0; while (S.G.turn <= n) { if (S.G.side === 0) { side(); continue; } const own = Uint8Array.from(S.G.own); A.suggest(1, () => true); for (const e of A.runArmies(1, Ar.armies(1))) if (e.k === 'move') for (const h of e.path) if (own[h] === 0) { let d = 1; while (d < 9 && !within(h, d).some(j => own[j] === 1)) d++; m = Math.max(m, d); } T.endSide(); T.beginSide(); } return m; };
  const a = deep('blau', 3), b = deep('uran', 2); assert.ok(a <= 2, `蓝色方案最深 ${a}`); assert.ok(b > 2, `天王星最深 ${b}`);
});
test('补给分配：运力不足时手动优先的补给站分得更多，总量不超过运力', () => { start('zita'); for (let i = 0; i < 3; i++) side(); const run = p => { const t = Save.pack(); const L = Object.entries(S.G.dep[1]).filter(([, q]) => q.dem > 6000).sort((a, b) => b[1].dem - a[1].dem); const q0 = L[0][1]; if (p != null) { q0.p = p; q0.m = 1; delete q0.au; } const h = L[0][0]; T.fdist(1); Sup.supplyPhase(1); const q = S.G.dep[1][h], r = q.in / q.dem, P = S.G.pool[1]; assert.ok(P.freightUse <= P.freight * 1.001); const full = P.fk[0] >= 1e3; Save.restore(t); return [r, full]; }; const [a, full] = run(null), [hi] = run(4), [lo] = run(1); assert.ok(!full); assert.ok(hi > a * 1.2 && lo < a * .8, `${lo} ${a} ${hi}`); });
test('就近改隶：只处理超出指挥范围的部队，或给将要超载的司令部减负，改隶后都在新上级范围内，扣行政点；点数不够时做到用完为止', () => { start('road'); for (let i = 0; i < 6; i++) { T.beginSide(); if (S.G.side === 0) { for (const _ of A.runArmies(0, Ar.armies(0), { rest: true })); } else for (const _ of A.aiTurn(1)); T.endSide(); } const L = Ar.strays(0); assert.ok(L.length > 3, L.length); const P = S.G.pool[0], w = { s: 0, p: null }; for (const [u, q] of L) { { const o = S.hqOf(u); assert.ok(dist(o.h, u.h) > S.cmdRange(o) || o.nd + L.filter(z => z[1] === o).length > S.cmdCap(o), u.n); } assert.ok(dist(q.h, u.h) <= S.cmdRange(q)); assert.equal(q.s, 0); } P.ap = 2; assert.equal(Cmd.run('tidy', [], w).n, 2); assert.equal(P.ap, 0); P.ap = 500; const n = Ar.strays(0).length; assert.equal(Cmd.run('tidy', [], w).n, n); assert.equal(P.ap, 500 - n); assert.equal(Ar.strays(0).length, 0); assert.ok(Cmd.run('tidy', [], w).err); });
test('预备队：机动力留足才出动，每周一次，战报列出并计入因素；钉在敌军旁边或用掉机动力的不算', async () => { const R = await import('../js/engine/reserve.js'); start('bagr'); for (let i = 0; i < 4; i++) side(); for (const _ of A.aiTurn(S.G.side)); const s = S.G.side, all = S.divs(s).filter(R.ready); assert.ok(all.length > 1, all.length); for (const u of all) assert.ok(!X.zoc[1 - s][u.h] && u.mp >= u.mpm / 2 && u.st === 0); const u = all[0], mp = u.mp; u.mp = u.mpm * .4; assert.ok(!R.ready(u)); u.mp = mp; assert.ok(R.reserves(u.h, s).every(([q, k]) => k <= R.resRange(q) && q.h !== u.h)); T.endSide(); T.beginSide(); const n0 = S.G.battles.length; for (const _ of A.aiTurn(S.G.side)); const L = S.G.battles.slice(n0).filter(b => b.rv); assert.ok(L.length > 0); const ids = L.flatMap(b => b.rv.map(x => x[0])); assert.equal(new Set(ids).size, ids.length); for (const b of L) { assert.ok(b.rv.length <= R.MAXR); assert.ok((b.why.find(x => x[0] === 'rv')?.[1] ?? 1) <= 1); assert.ok(!b.du.some(x => b.rv.some(y => y[0] === x[0]))); } });
test('指挥能力：超出上限时检定变难；就近改隶给超载的司令部减负，不会让别的司令部超载', () => { start('blau'); const D = S.divs(1).filter(u => S.hqOf(u)?.lv === 2), q = S.hqOf(D[0]), c = q.h, L = D.sort((a, b) => dist(a.h, c) - dist(b.h, c)).slice(0, 28); for (const u of L) u.hq = q.id; S.countSubs(); assert.ok(q.nd >= 28); assert.ok(Math.abs(S.loadPen(q) - S.cmdCap(q) / q.nd) < 1e-9); const P = S.G.pool[1]; P.ap = 500; const plan = Ar.strays(1); assert.ok(plan.length > 0); const n = Ar.regroup(1, plan); assert.equal(n, plan.length); assert.equal(P.ap, 500 - n); assert.ok(q.nd < 28); for (const x of new Set(plan.map(p => p[1]))) assert.ok(x.nd <= S.cmdCap(x), `${x.n} ${x.nd}`); });
test('动员重点：逐周转移、有增有减，参谋部至少隔八周改主意，局部剧本不开放', async () => {
  const B = await import('../js/engine/mob.js'), w = { s: 1, p: null }; start('barb', { human: [false, true] }); T.endSide(); T.beginSide(); assert.equal(S.G.side, 1); const P = S.G.pool[1];
  assert.ok(Cmd.run('focus', ['constructor'], w).err); assert.ok(!Cmd.run('focus', ['truck'], w).err); P.mob = {}; for (let i = 1; i <= 8; i++) { B.mobStep(1); assert.equal(P.mob.truck, i / 8); }
  B.mobStep(1); assert.equal(B.mobMul(1, 'truck'), 1.5); assert.equal(B.mobMul(1, 'tk'), .75); Cmd.run('focus', ['bal'], w); for (let i = 0; i < 8; i++) B.mobStep(1); assert.deepEqual(P.mob, {}); assert.equal(B.mobMul(1, 'tk'), 1);
  Cmd.run('focus', [null], w); assert.equal(P.foc, undefined); P.mobK = 'air'; P.mobT = S.G.turn; P.truckF = .3; B.mobStep(1); assert.equal(P.mobK, 'air'); S.G.turn += 8; B.mobStep(1); assert.equal(P.mobK, 'truck');
  start('road', { human: [true, false] }); assert.ok(Cmd.run('focus', ['truck'], { s: 0, p: null }).err);
});
test('空军长期任务：每周执行，专门支援的航空队只参加该集团军附近的战斗，目标消失后转回自主', async () => {
  const Ai = await import('../js/engine/air.js'); start('uran', { human: [false, false] }); side(); side(); const w = { s: S.G.side, p: null }, s = w.s, a = S.G.air.filter(x => x.s === s && x.gs).sort((x, y) => Ai.total(y) - Ai.total(x))[0];
  T.beginSide(); const R = M.cities.length && [...Array(M.N).keys()].filter(h => M.rail[h] && S.G.own[h] === 1 - s && dist(h, a.h) <= 14)[0]; assert.ok(R >= 0); assert.ok(Cmd.run('airdir', [a.id, { k: 'army', id: -1 }], w).err); assert.ok(Cmd.run('airdir', [a.id, { k: 'recon', h: R }], w).err);
  assert.ok(!Cmd.run('airdir', [a.id, { k: 'rail', h: R }], w).err); const o = Ai.autoAir(s).filter(r => r.by === a.n); assert.ok(o.some(r => r.type === 'rail' && dist(r.h, R) <= 3)); assert.ok(!o.some(r => ['unit', 'field'].includes(r.type)));
  for (const h of within(R, 3)) if (S.G.own[h] === 1 - s) S.G.own[h] = s; Ai.autoAir(s); assert.equal(a.dir, undefined); assert.match(S.G.log.filter(l => l.keep).at(-1).m, /长期任务结束/);
  for (const x of S.G.air) for (const y of x.w) y.fat = 0; const q = Ar.armies(s).map(q => [q, S.divs(s).filter(u => Ar.armyOf(u)?.id === q.id)]).filter(x => x[1].length), at = L => Math.min(...L.map(u => dist(u.h, a.h))), near = q.filter(x => at(x[1]) <= 20)[0]; Cmd.run('airdir', [a.id, { k: 'army', id: near[0].id }], w);
  const h = near[1].sort((x, y) => dist(x.h, a.h) - dist(y.h, a.h))[0].h; assert.ok(Ai.groundSupport(s, h)[0]?.by.includes(a.n)); const far = [...Array(M.N).keys()].find(j => M.land[j] && dist(j, a.h) <= 12 && near[1].every(u => dist(u.h, j) > 4)); if (far != null) assert.ok(!Ai.groundSupport(s, far)[0]?.by.includes(a.n));
});
test('战区调动：扣行政点和名额，四周后到达，到期归还，推迟最多两次；局部剧本不开放', async () => {
  const H = await import('../js/engine/theater.js'), w = { s: 0, p: null }, step = () => { T.endSide(); T.beginSide(); T.endSide(); T.beginSide(); S.G.pool[0].ap = 300; S.G.pool[0].men = 5e5; }; start('blau'); const G = S.G, P = G.pool[0], n = H.stock(0).i; P.ap = 10; assert.ok(Cmd.run('call', ['i'], w).err); assert.ok(Cmd.run('call', ['constructor'], w).err); P.ap = 100;
  assert.ok(!Cmd.run('call', ['i'], w).err); assert.equal(P.ap, 75); assert.equal(H.stock(0).i, n - 1); for (let i = 0; i < 5; i++) step(); const u = G.u.find(x => x.th === 'i'); assert.ok(u && !u.dead && S.men(u) > 8000); const t = u.bk;
  assert.ok(!Cmd.run('delay', [u.id], w).err); assert.equal(u.bk, t + 8); assert.ok(!Cmd.run('delay', [u.id], w).err); assert.ok(Cmd.run('delay', [u.id], w).err);
  u.bk = G.turn + 1; u.iso = 0; step(); if (!u.dead) step(); assert.equal(u.dead, 'wd'); assert.equal(H.stock(0).i, n);
  const L = H.leaving(0).filter(x => !x.home); if (L.length) { const x = L[0]; P.ap = 300; assert.ok(!Cmd.run('delay', [x.key], w).err); assert.equal(H.leaving(0).find(y => y.key === x.key).t, x.t + 8); }
  start('road'); assert.ok(Cmd.run('call', ['i'], w).err);
});
test('覆灭已久的部队瘦身后，存档变小，功勋名单和后续回合不变', async () => {
  const De = await import('../js/engine/deeds.js'); start('barb'); for (let i = 0; i < 14; i++) side(); const L = S.G.u.filter(u => u.dead); assert.ok(L.length > 20); S.G.turn += 9; const h = De.heroes(1, 50).map(u => [u.id, De.merit(u)]), n = Save.pack().length; S.trimDead(); assert.ok(Save.pack().length < n); assert.deepEqual(De.heroes(1, 50).map(u => [u.id, De.merit(u)]), h); assert.ok(L.every(u => u.mp === undefined && Number.isFinite(S.cv(u, 'a')))); Save.restore(Save.pack()); side(); side();
});
test('难度：只改变对电脑的玩家部队，双人或双电脑不变；可中途调整', () => {
  const q = (h, d) => { start('road', { human: h, diff: d }); return [0, 1].map(s => S.cv(S.divs(s)[0])); }, b = q([false, false], 1), near = (a, c) => assert.ok(Math.abs(a - c) < 1e-9);
  const e = q([true, false], 0); near(e[0], b[0] * S.EDGE[0]); near(e[1], b[1]); const o = q([false, true], 2); near(o[0], b[0]); near(o[1], b[1] * S.EDGE[2]); assert.deepEqual(q([true, true], 2), b); assert.deepEqual(q([false, false], 0), b);
  start('road', { human: [true, false], diff: 1 }); assert.ok(Cmd.run('diff', [3], { s: 0, p: null }).err); assert.ok(Cmd.run('diff', [2], { s: 0, p: 1 }).err); assert.ok(!Cmd.run('diff', [2], { s: 0, p: null }).err); assert.equal(S.G.diff, 2);
});
test('战损分：打得划算加分、不划算扣分，有上限，征服和完整战役不计', () => {
  start('uran'); const c = SCEN.uran, G = S.G, [a, s] = c.los, cap = Math.round((c.lv[0] - c.lv[3]) / 2), set = (x, y) => { G.loss[0].men = x * 1e3; G.loss[1].men = y * 1e3; return T.vp(); };
  const v = set(a, s); assert.equal(v.b, 0); assert.equal(v.a, v.n); assert.equal(set(a, s * 9).b, cap); assert.equal(T.vp().a, v.n + cap); assert.ok(Math.abs(set(a * 9, s).b + cap) <= 1); assert.ok(set(a, s * 1.4).b > 0 && T.vp().b < cap); assert.equal(T.vp().a + T.vp().s, T.vp().t);
  assert.ok(Math.abs(set(a / 1e3, s / 1e3 * 3).b) < 5); G.full = true; assert.equal(set(a, s * 9).b, 0); G.full = false; G.mode = 'conq'; assert.equal(T.vp().b, 0);
  start('vist'); S.G.loss[1].men = 9e6; assert.equal(T.vp().b, 0);
});
test('终局意识：只在剧本最后四周生效，最后一周会占下无人把守的城市', () => {
  start('road'); const G = S.G; assert.equal(A.endgame(0), 0); G.turn = G.T; assert.equal(A.endgame(0), 1); G.turn = G.T - 3; assert.ok(A.endgame(1) > 0 && A.endgame(1) < 1); G.mode = 'conq'; assert.equal(A.endgame(0), 0); G.mode = 'scen';
  const c = M.city.minsk; for (const u of S.live().filter(x => x.s === 1 && x.h >= 0)) if (dist(u.h, c.h) <= 30) { S.place(u, -1); u.dead = 't'; } const u = S.divs(0).find(x => TOE[x.t].mob === 'mot'), h = within(c.h, 2).find(j => dist(j, c.h) === 2 && S.passable(j) && !S.at(j).length);
  S.place(u, h); G.own[h] = 0; Object.assign(u, { mp: 12, fuel: 90, sup: 90, st: 0 }); G.turn = G.T; for (const _ of A.aiTurn(0)); assert.equal(G.own[c.h], 0);
});
test('复盘：逐仗累计与总损失对得上，逐周分数变化加起来等于总变化', async () => {
  const R = await import('../js/engine/review.js'); start('road'); const g = SCEN.road.goal, n0 = M.cities.reduce((a, c) => a + (S.G.own0[c.h] === 0 ? g[c.id] || 0 : 0), 0); while (!S.G.over) side(); const G = S.G, v = T.vp();
  assert.equal(R.swings().reduce((a, x) => a + x.dv, 0), G.hist.at(-1).v - n0); assert.equal(G.hist.at(-1).v, v.a); assert.equal(R.swings().reduce((a, x) => a + x.dn, 0), v.n - n0);
  assert.equal(G.tly[0].a[0], G.tly[1].d[0]); assert.equal(G.tly[0].a[2], G.tly[1].d[3]); assert.ok(G.tly[0].a[0] > 20);
  for (const s of [0, 1]) { const q = R.losses(s); assert.ok(q.att + q.def + q.cap <= q.all * 1.03, `${s} ${JSON.stringify(q)}`); assert.ok(G.tly[s].top.every(x => x.win) && G.tly[s].low.every(x => !x.win)); }
  const t = Save.pack(); Save.restore(t); assert.deepEqual(S.G.tly, G.tly);
});
test('局部战役：目标城市都在图内，防守方开局不会直接获胜，丢光目标时提前结束', () => {
  for (const sid in SCEN) if (SCEN[sid].box) { start(sid); const g = SCEN[sid].goal; for (const k in g) assert.ok(M.city[k] && S.active(M.city[k].h), `${sid}:${k}`); assert.equal(T.verdict(false), -1, sid); }
  start('minsk'); for (const k in SCEN.minsk.goal) S.G.own[M.city[k].h] = 1; assert.equal(T.verdict(false), 4); start('road'); for (const k in SCEN.road.goal) S.G.own[M.city[k].h] = 0; assert.equal(T.verdict(false), 0);
});
test('征服模式的局部战役：守方按守住的目标计意志，开局双方意志都完好', () => {
  for (const sid in SCEN) if (SCEN[sid].box) { start(sid, { mode: 'conq' }); assert.ok(S.G.ev.w[0] > 95 && S.G.ev.w[1] > 95, sid + S.G.ev.w); }
});
test('扩建补给站：扣行政点，两周后每级多收四成，最多三级，城市丢了就没有', () => {
  start('bagr'); side(); const G = S.G, P = G.pool[1], h = +Object.keys(G.dep[1]).find(h => G.dep[1][h].rd >= 0), q = G.dep[1][h], w = { s: 1, p: null }, c = Sup.depotCap(h, 1, 0);
  P.ap = 11; assert.ok(Cmd.run('dexp', [h], w).err); P.ap = 100; assert.ok(!Cmd.run('dexp', [h], w).err); assert.equal(P.ap, 88); assert.ok(Cmd.run('dexp', [h], w).err); assert.equal(Sup.depotCap(h, 1, 0), c);
  G.turn += 2; Sup.supplyPhase(1); assert.equal(q.x, 1); assert.ok(Math.abs(Sup.depotCap(h, 1, 0) / c - 1.4) < 1e-9);
  q.x = 3; P.ap = 100; assert.ok(Cmd.run('dexp', [h], w).err); assert.ok(Cmd.run('dexp', [-1], w).err); assert.ok(Cmd.run('dexp', [h], { s: 0, p: null }).err);
  G.own[h] = 0; Sup.supplyPhase(1); assert.ok(!G.dep[1][h]?.x);
});
test('防线工程：扣行政点、按周施工到 2 级、当周停工退点、失地作废', async () => {
  const W = await import('../js/engine/works.js'); start('zita'); side(); const G = S.G, P = G.pool[1], w = { s: 1, p: null }; P.ap = 200;
  const own = [...Array(M.N).keys()].filter(h => !W.digWhy(1, h) && X.fdist[1][h] === 5), a = own[0], b = own.find(h => dist(h, a) === 4 && W.plan(1, a, h).length), n = W.plan(1, a, b).length;
  assert.equal(Cmd.run('dig', [a, b], w).n, n); assert.equal(P.ap, 200 - n * W.DIG); assert.ok(Cmd.run('dig', [a, -1], w).err); assert.ok(Cmd.run('dig', [a, b], { s: 0, p: null }).err);
  assert.ok(!Cmd.run('undig', [[a]], w).err); assert.equal(P.ap, 200 - (n - 1) * W.DIG); assert.ok(!Cmd.run('dig', [a, a], w).err);
  G.own[b] = 0; for (let i = 0; i < 8; i++) W.digStep(1); assert.equal(G.fort[a], 2); assert.equal(W.digs(1)[a], undefined); assert.equal(W.digs(1)[b], undefined); assert.ok(G.fort[b] < 2);
  P.ap = 2; assert.ok(Cmd.run('dig', [own[9], own[9]], w).err);
});
test('退守：划线、撤到线上、敌军未到时不往前走', async () => {
  const Ar = await import('../js/engine/army.js'), AI = await import('../js/engine/ai.js'); start('uran'); const G = S.G, w = { s: 0, p: null }, D = X.fdist[0];
  const [id, L] = [...Ar.rosters(0)].filter(([, L]) => L.filter(u => D[u.h] <= 2).length >= 6 && L.every(u => !u.iso)).sort((a, b) => a[1].length - b[1].length)[0], c = Ar.center(L), q = S.U(id);
  const own = [...Array(M.N).keys()].filter(h => G.own[h] === 0 && D[h] >= 5 && D[h] <= 7 && dist(h, c) <= 9 && !X.zoc[1][h] && S.passable(h)); let a = -1, b = -1; for (const x of own) for (const y of own) if (a < 0 && dist(x, y) === 5 && !Cmd.run('order', [id, 'ret', x, y], w).err) { a = x; b = y; }
  assert.ok(a >= 0); assert.equal(q.ao.L[0], a); assert.equal(q.ao.L.at(-1), b); assert.ok(Cmd.run('order', [id, 'ret', a], w).err);
  const d0 = L.reduce((n, u) => n + dist(u.h, q.ao.h), 0); for (const _ of AI.runArmies(0, [q])); const V = L.filter(u => !u.dead); assert.ok(V.reduce((n, u) => n + dist(u.h, q.ao.h), 0) < d0); assert.ok(Ar.onLine(q) > 0);
  const at = V.filter(u => q.ao.L.includes(u.h)); for (const u of V) u.mp = u.mpm; for (const _ of AI.runArmies(0, [q])); assert.ok(at.every(u => q.ao.L.some(h => dist(h, u.h) <= 2)));
});
test('战略抉择：提出、选定生效、逾期按史实、电脑自己决定', async () => {
  const Ch = await import('../js/engine/choice.js'), { CHOICES } = await import('../js/data/choices.js'), T = await import('../js/engine/turn.js');
  for (const c of CHOICES) { assert.equal(c.o.filter(o => o.hist).length, 1, c.k); assert.ok(c.o.length >= 2 && c.from <= c.to); for (const o of c.o) for (const f of o.fx) { const [t, ok] = Ch.fxText(f); assert.ok(!/undefined|NaN/.test(t) && typeof ok === 'boolean', t); } }
  S.newGame('blau', { seed: 5, human: [true, false] }); T.beginSide(); const w = { s: 0, p: null }; assert.deepEqual(Ch.pending(0).map(c => c.k), ['blau']);
  assert.ok(Cmd.run('choose', ['blau', 9], w).err); assert.ok(!Cmd.run('choose', ['blau', 2], w).err); assert.ok(Cmd.run('choose', ['blau', 1], w).err); assert.ok(Math.abs(S.mod(0, 'men') - 1.12) < 1e-9); S.G.turn += 20; assert.equal(S.mod(0, 'men'), 1);
  S.newGame('blau', { seed: 5, human: [true, false] }); T.beginSide(); S.G.turn += Ch.WAIT; Ch.choiceStep(0); assert.equal(Ch.pending(0).length, 0); assert.equal(S.G.ch.d[0].au, 1); assert.equal(S.G.ch.d[0].i, Ch.histOf(Ch.byKey('blau')));
  S.G.side = 1; S.G.turn = 3; Ch.choiceStep(1); assert.equal(Ch.pending(1).length, 0); assert.ok(S.G.ch.d.some(d => d.k === 'step' && d.au === 2));
});
test('被围：同一周先查过一次，之后才合围的敌军也立即算被围，且不重复计周', async () => {
  const T = await import('../js/engine/turn.js'), AI = await import('../js/engine/ai.js'), Su = await import('../js/engine/supply.js');
  S.newGame('typh', { seed: 3, human: [true, false] }); T.beginSide(); Su.isoCheck(1); for (const _ of AI.aiTurn(0)); T.endSide(); const cut = S.live(1).filter(u => X.supd[1][u.h] > 1e8); assert.ok(cut.length > 0); assert.ok(cut.every(u => u.iso === 1)); Su.isoCheck(1); assert.ok(cut.every(u => u.iso === 1));
});
test('日常事务代管：只做勾选的事，不勾不动，局部剧本不给全线事务', async () => {
  const T = await import('../js/engine/turn.js'); const w = { s: 1, p: null }, go = () => { S.newGame('barb', { seed: 4, human: [false, true] }); T.beginSide(); T.endSide(); T.beginSide(); assert.equal(S.G.side, 1); S.G.pool[1].ap = 200; }; go(); let G = S.G;
  const c = M.cities.find(c => c.ind && G.own[c.h] === 1 && X.fdist[1][c.h] <= 11 && M.cty[c.h] === 'S'), ap = 200; assert.ok(c);
  T.endSide(); assert.equal(G.city[c.id].ev || 0, 0); assert.equal(G.pool[1].ap, ap); go(); const g = S.G;
  assert.ok(!Cmd.run('duty', ['ev', 1], w).err); assert.ok(Cmd.run('duty', ['zz', 1], w).err); T.endSide(); assert.ok(M.cities.some(c => g.city[c.id].ev > 0)); assert.equal(g.pool[1].ap, 200); assert.ok(g.log.some(l => l.s === 1 && /参谋部代管/.test(l.m)));
  S.newGame('kursk', { seed: 4, human: [true, false] }); T.beginSide(); assert.ok(Cmd.run('duty', ['bd', 1], { s: 0, p: null }).err); assert.ok(!Cmd.run('duty', ['dig', 1], { s: 0, p: null }).err);
});
test('海运与登陆：装船条件、运到港口、抢滩、滩头补给与到期', async () => {
  const T = await import('../js/engine/turn.js'), Sea = await import('../js/engine/sea.js'), Su = await import('../js/engine/supply.js'); S.newGame('blau', { seed: 6, human: [true, true] }); T.beginSide(); T.endSide(); T.beginSide(); const G = S.G, w = { s: 1, p: null }; assert.equal(G.side, 1);
  assert.equal(Sea.portSea(M.city.memel.h), 1); assert.equal(Sea.portSea(M.city.novorossiysk.h), 2); assert.equal(Sea.portSea(M.city.moscow.h), 0); assert.equal(Sea.portSea(M.city.taganrog.h), 0);
  const P = M.city.novorossiysk.h, Q = M.city.tuapse.h, inf = S.divs(1).filter(u => u.t === 'sr42' && S.pct(u) > .5 && !u.iso); for (const u of S.at(P).slice()) S.place(u, inf[9].h === P ? inf[8].h : inf[9].h); for (const u of S.at(Q).slice()) S.place(u, M.city.moscow.h);
  const u = inf[0], v = inf[1]; for (const x of [u, v]) { S.place(x, P); x.mp = x.mpm; x.sup = 100; } G.wx.fill(0); G.pool[1].ap = 100; const m0 = S.men(v);
  assert.ok(!Cmd.run('sea', [[v.id], Q], w).err); assert.equal(v.h, Q); assert.ok(S.men(v) > m0 * .97); assert.ok(Cmd.run('sea', [[v.id], P], w).err, '机动力不够不能马上再装船'); assert.equal(G.pool[1].ap, 100);
  const R = Sea.seaReach([u]), L = [...R].filter(x => x[1].k === 'land').map(x => x[0]); assert.ok(L.length); assert.ok(L.every(h => G.own[h] === 0 && S.nb(h).some(j => M.ter[j] === 0))); assert.ok(!L.includes(M.city.sevastopol.h) || M.city.sevastopol.pop < 2);
  const t = L.find(h => !S.enemyAt(h, 1) && !M.cityAt.has(h)), a = S.men(u); assert.ok(!Cmd.run('sea', [[u.id], t], w).err); assert.equal(u.h, t); assert.equal(G.own[t], 1); assert.ok(S.men(u) < a); assert.equal(G.pool[1].ap, 100 - Sea.LAP); assert.equal(Sea.landWait(1, 2), Sea.LCD); assert.equal(u.iso, 0);
  assert.equal(Su.depots(1).get(t), -1); G.turn += Sea.BEACH + 1; assert.equal(Sea.beaches(1).length, 0); Su.isoCheck(1); assert.ok(u.iso >= 1); Sea.seaStep(1); assert.ok(!G.bh); assert.ok(Cmd.run('sea', [[u.id], Q], w).err);
  S.newGame('kursk', { seed: 1 }); assert.ok(Sea.boardWhy(S.divs(0).slice(0, 1)));
});
test('天气预报：概率与实际抽取一致', async () => {
  const T = await import('../js/engine/turn.js'); S.newGame('typh', { seed: 8 }); const G = S.G; G.turn = 3; const w0 = G.wx.slice(), P = [1, 2].map(n => [0, 1, 2, 3, 4].map(z => T.outlook(z, n))), n = 6000, C = P.map(p => p.map(() => [0, 0, 0, 0, 0]));
  for (let i = 0; i < n; i++) { G.wx = w0.slice(); G.turn = 3; for (const k of [0, 1]) { G.turn++; T.weather(); G.wx.forEach((w, z) => C[k][z][w]++); } }
  P.forEach((p, k) => p.forEach((v, z) => { assert.ok(Math.abs(v.reduce((a, b) => a + b, 0) - 1) < 1e-9); v.forEach((x, w) => assert.ok(Math.abs(x - C[k][z][w] / n) < .03, `${k} ${z} ${w} ${x} ${C[k][z][w] / n}`)); }));
});
test('空降：出动条件、落点、损失、空投补给与电脑留作预备队', async () => {
  const T = await import('../js/engine/turn.js'), Dr = await import('../js/engine/drop.js'); S.newGame('zita', { seed: 6, human: [true, true] }); T.beginSide(); T.endSide(); T.beginSide(); const G = S.G, w = { s: 1, p: null }, u = S.divs(1).find(Dr.isPara), v = S.divs(1).find(x => x.t === 'rc43' || x.t === 'gc43'); assert.ok(u && v); assert.match(u.n, /空降兵师/);
  const c = M.cities.find(c => G.own[c.h] === 1 && X.fdist[1][c.h] >= 2 && X.fdist[1][c.h] <= 4 && S.stackPts(c.h) < 5); S.place(u, c.h); u.mp = u.mpm = 14; u.sup = 100; G.wx.fill(0); G.pool[1].ap = 60; assert.ok(Dr.dropWhy([v])); assert.equal(Dr.dropWhy([u]), null); G.wx.fill(2); assert.ok(Dr.dropWhy([u])); G.wx.fill(0);
  const R = [...Dr.dropReach([u])]; assert.ok(R.length > 5); assert.ok(R.every(h => G.own[h] === 0 && dist(h, c.h) <= Dr.DR && (M.cityAt.get(h)?.pop || 0) < 2)); const t = R.find(h => within(h, 1).every(j => !S.enemyAt(j, 1))), a = S.men(u), r = Cmd.run('drop', [[u.id], t], w); assert.ok(!r.err, r.err); assert.equal(r.k, 'drop'); assert.ok(dist(u.h, t) <= 1); assert.equal(G.own[u.h], 1); assert.ok(S.men(u) < a && S.men(u) > a * .7);
  assert.equal(G.pool[1].ap, 60 - Dr.DAP); assert.equal(Dr.dropWait(1), Dr.DCD); assert.ok(Dr.airFed(u) > 0); G.turn += Dr.DSUP + 1; assert.equal(Dr.airFed(u), 0); assert.ok(Cmd.run('drop', [[u.id], t], w).err);
});
test('堡垒行动开局：双方防线连贯，不打仗就穿不过去；有工事的地段电脑第一周不会整段放弃', async () => {
  const { reach } = await import('../js/engine/move.js');
  const deep = p => S.divs(p).filter(u => [...reach([u]).keys()].some(h => S.G.own[h] === 1 - p && !within(h, 2).some(j => M.land[j] && own[j] === p))).length; let own;
  start('zita'); own = S.G.own.slice(); assert.equal(deep(0), 0); T.endSide(); T.beginSide(); own = S.G.own.slice(); assert.equal(deep(1), 0);
  start('zita'); for (const _ of A.aiTurn(0)); T.endSide(); T.beginSide(); own = S.G.own.slice(); assert.ok(deep(1) < 40, deep(1));
});
test('电脑权重两侧齐全；布防后堵漏：对手能不战深入的部队比不堵时少', async () => {
  assert.deepEqual(Object.keys(A.W[0]).sort(), Object.keys(A.W[1]).sort()); for (const w of A.W) for (const k in w) assert.equal(typeof w[k], 'number', k);
  const { reach } = await import('../js/engine/move.js'), W0 = { ...A.W[0] };
  const run = o => { let n = 0; for (const seed of [3, 4, 5]) { Object.assign(A.W[0], W0); start('zita', { seed }); for (let i = 0; i < 3; i++) { for (const _ of A.aiTurn(S.G.side)); T.endSide(); T.beginSide(); } if (S.G.side) { for (const _ of A.aiTurn(1)); T.endSide(); T.beginSide(); } Object.assign(A.W[0], o); for (const _ of A.aiTurn(0)); T.endSide(); T.beginSide(); n += S.divs(1).filter(u => [...reach([u]).keys()].some(h => S.G.own[h] === 0 && !within(h, 3).some(j => M.land[j] && S.G.own[j] === 1))).length; } return n; };
  try { const a = run({}), b = run({ plug: 0, gz: 0, sm: 0 }); assert.ok(a < b, `${a} ${b}`); } finally { Object.assign(A.W[0], W0); }
});
test('缺口提示：堵上标出的格子后，那条路线不再通；看不到的敌军不算', async () => {
  const { gaps } = await import('../js/engine/gap.js'); start('uran'); for (let i = 0; i < 4; i++) { for (const _ of A.aiTurn(S.G.side)); T.endSide(); T.beginSide(); } T.fdist(0); T.fdist(1);
  const val = c => c.vp, L = gaps(0, () => true, val); assert.ok(L.length > 0); assert.equal(gaps(0, () => false, val).length, 0);
  let ok = 0; for (const z of L) { assert.ok(z.d >= 4 && z.path.includes(z.at) && S.G.own[z.at] === 0 && !S.combatAt(z.at).length); const u = S.divs(0).filter(u => S.combatAt(u.h, 0).length > 1)[0], f = u.h; S.place(u, z.at); T.fdist(0); if (!gaps(0, () => true, val, 99).some(q => q.to === z.to && q.path.join() === z.path.join())) ok++; S.place(u, f); T.fdist(0); } assert.equal(ok, L.length);
});
test('周报损失：从上次周报算到现在，苏军第一份周报也包含德军刚发起的进攻', () => {
  start('blau'); for (const _ of A.aiTurn(0)); T.endSide(); T.beginSide(); const R = S.G.rpt[1]; assert.deepEqual(R.L0, [0, 0]); assert.ok(R.L1[1] > 0 && R.L1[1] === Math.round(S.G.loss[1].men)); const m = R.L1;
  for (const _ of A.aiTurn(1)); T.endSide(); T.beginSide(); assert.deepEqual(S.G.rpt[0].L0.length, 2); T.endSide(); T.beginSide(); assert.deepEqual(S.G.rpt[1].L0, m);
});
test('长途补给：全线征服和完整战役里，苏军到 1944 年夏季才追上轴心国，剧本不变', () => { for (const [mode, k] of [['scen', 1], ['conq', 0], ['camp', 0]]) { S.newGame('uran', { seed: 3, mode }); assert.equal(Sup.thin(20, 1, '4305') === Sup.thin(20, 0, '4305'), !!k, mode); assert.equal(Sup.thin(20, 1, '4406'), Sup.thin(20, 0, '4406')); assert.equal(Sup.thin(20, 1, '4207'), Sup.thin(20, 0, '4207')); assert.equal(Sup.thin(8, 1, '4305'), 1); } });
test('补给路线：同一格不会以同样的路程重复入队（重复入队会成倍放大，长局里卡死）', async () => {
  const { Heap } = await import('../js/engine/geo.js'), push = Heap.prototype.push; let n = 0, dup = 0, seen = new Set(); Heap.prototype.push = function (k, v) { n++; const q = Math.fround(k) + ':' + v; if (seen.has(q)) dup++; seen.add(q); return push.call(this, k, v); };
  try { for (const sid of ['barb', 'blau', 'uran', 'zita', 'vist']) { start(sid); side(); side(); for (const s of [0, 1]) { const src = new Map([...Sup.depots(s)].map(([h]) => [h, 0])); seen = new Set(); n = dup = 0; const { D } = Sup.field(s, src); assert.equal(dup, 0, `${sid} ${s} 重复 ${dup}`); assert.ok(n > 200 && D.some(x => x > 5 && x < 500)); } } } finally { Heap.prototype.push = push; }
});
test('司令部：被切断又没有友军时撤回后方，不会留在孤岛上', async () => {
  start('zita'); const V2 = await import('../js/engine/move.js'), G = S.G, q = G.u.find(u => u.t === 'hq' && u.s === 0 && u.lv === 1 && S.subs(u.id).some(v => v.h >= 0)), D = Sup.isoCheck(0), div = S.divs(0), isl = [...Array(M.N).keys()].find(h => S.passable(h) && G.own[h] === 0 && D[h] > 1e8 && !S.at(h).length && !div.some(u => dist(u.h, h) <= 4)); assert.ok(isl >= 0);
  S.place(q, isl); q.iso = 2; V2.escapeHQ(0); assert.equal(q.h, isl, '刚被切断时先不动'); q.iso = 4; V2.escapeHQ(0); assert.ok(q.h !== isl && D[q.h] < 1e8 && G.own[q.h] === 0 && !q.iso); sane('撤出');
});
test('芬兰军：电脑只在本土和边境附近作战，五个月后仍然守住', () => { start('barb', { seed: 4 }); const id = new Map(); for (let i = 0; i < 48; i++) { const s = S.G.side, F = S.divs(0).filter(u => u.c === 'F'); for (const u of F) id.set(u.id, u.h); for (const _ of A.aiTurn(s)); if (s === 0) for (const u of S.divs(0)) if (u.c === 'F' && u.h !== id.get(u.id)) assert.ok(within(u.h, 3).some(h => M.cty[h] === 'F'), u.n + ' 走得太远'); T.endSide(); if (!S.G.over) T.beginSide(); } const F = S.divs(0).filter(u => u.c === 'F'); assert.ok(F.length >= 6, '还剩 ' + F.length); assert.equal(S.G.own[M.city.helsinki.h], 0); });
test('首个冬季：只削弱雪地里的德军和仆从军，进攻更受影响；芬兰军、苏军和来年不受影响', () => {
  start('typh'); const G = S.G, at = y => { G.turn = 1; while (S.ym() < y) G.turn++; }, u = S.divs(0).find(x => x.c === 'G'), f = S.divs(0).find(x => x.c === 'F'), r = S.divs(1)[0]; G.ch = null;
  at('4112'); assert.equal(S.ym(), '4112'); assert.equal(S.frost(u, 'a', 3), .5); assert.equal(S.frost(u, 'd', 3), .8); assert.ok(S.frost(u, 'a', 4) < .5); assert.equal(S.frost(u, 'a', 1), 1); assert.equal(S.frost(f, 'a', 4), 1); assert.equal(S.frost(r, 'a', 4), 1);
  const c = S.coord(1); G.ch = { m: [{ s: 0, k: 'cold', v: -.5, to: 999 }] }; assert.equal(S.frost(u, 'a', 3), .75); at('4204'); assert.equal(S.frost(u, 'a', 4), 1); assert.ok(S.coord(1) < c);
});
test('首个冬季：电脑苏军 12 月会反攻', () => { start('barb', { seed: 3, mode: 'conq' }); let n = 0; while (S.ym() < '4201') { const w = S.ym() === '4112' && S.G.side === 1, o = w ? S.G.own.slice() : null; for (const _ of A.aiTurn(S.G.side)); if (w) for (let h = 0; h < M.N; h++) if (M.land[h] && o[h] === 0 && S.G.own[h] === 1) n++; T.endSide(); T.beginSide(); } assert.ok(n > 120, '只夺回 ' + n); });
test('联机同步：房主整项删掉的数据，对方也会删掉', async () => {
  globalThis.location ??= { search: '' }; const Sy = await import('../js/net/sync.js'); start('road'); const G = S.G; G.bh = [{ h: 1, s: 1, to: 3 }]; const f = Sy.full(); delete G.bh; const d = JSON.stringify(Sy.diff()); assert.equal(Sy.diff(), null); Sy.load(f); assert.ok(S.G.bh); Sy.apply(JSON.parse(d)); assert.ok(!('bh' in S.G));
});
test('高级设置：数值会校正，默认等于没有设置，各项真的起作用，存档后保留', async () => {
  assert.equal(S.cleanAdj(null), null); assert.equal(S.cleanAdj({ cv: [100, 100], x: [1, 2] }), null); assert.deepEqual(S.cleanAdj({ cv: [123, 999], sup: 'x', men: [50] }), { cv: [120, 100], men: [50, 100] });
  const run = adj => { start('uran', { adj }); const P = S.G.pool[1], m = S.divs(1).reduce((a, u) => a + S.cv(u), 0); S.G.side = 1; Sup.supplyPhase(1); const f = S.divs(1).filter(u => !u.iso).reduce((a, u) => a + u.f, 0), fr = P.freight, t0 = P.eq.t34 || 0, n0 = P.men; Sup.production(1); return { m, f, fr, tk: (P.eq.t34 || 0) - t0, mn: P.menW, adj: S.G.adj }; };
  const a = run(null), b = run({ cv: [100, 100] }), c = run({ cv: [100, 150], sup: [100, 50], men: [100, 150], ind: [100, 50] }); assert.ok(!('adj' in S.G) || S.G.adj); assert.equal(b.adj, undefined); assert.equal(a.m, b.m); assert.equal(a.fr, b.fr);
  assert.ok(Math.abs(c.m / a.m - 1.5) < .01); assert.ok(c.f < a.f * .65); assert.ok(Math.abs(c.fr / a.fr - .5) < .01); assert.ok(c.mn > a.mn * 1.2); assert.ok(Math.abs(c.tk / a.tk - .5) < .02);
  Save.restore(Save.pack()); assert.deepEqual(S.G.adj.sup, [100, 50]);
});
test('完整战役：越早攻下柏林苏联的结果越好，守到最后按战线远近判定', () => {
  for (const [sid, c] of Object.entries(SCEN).filter(x => x[1].full)) {
    S.newGame(sid, { seed: 1, mode: 'camp' }); const G = S.G, b = M.city.berlin.h; G.side = 1; assert.ok(c.ff[0] < c.ff[1] && c.ff[1] < c.full, sid); G.own[b] = 1;
    for (const [t, r] of [[c.ff[0], 4], [c.ff[1], 3], [c.ff[1] + 1, 2], [c.full, 2]]) { G.city.berlin.t = t; G.turn = t + 1; assert.equal(T.verdict(false), -1); G.turn = t + 2; assert.equal(T.verdict(false), r, sid + t); assert.equal(T.verdict(true), r); }
    G.own[b] = 0; G.turn = c.full; T.fdist(0); T.fdist(1); const e = T.verdict(true); assert.equal(e, T.campEnd().r); assert.ok(e <= 2);
  }
});
test('局部战役的征服模式：弱势方得到有限的预备队，迫降越快结果越好，久拖双方意志下降', async () => {
  const Q = await import('../js/engine/conquest.js'); for (const [sid, c] of Object.entries(SCEN)) assert.equal(!!c.box, !!c.cq, sid);
  start('kursk', { mode: 'conq' }); const G = S.G, lim = Math.round(S.divs(0).length * Q.LEVY); assert.equal(Q.levyLeft(0), lim); assert.equal(Q.levyWant(0), 0); G.ev.w[0] = 30; assert.ok(Q.levyWant(0) > 5); G.ev.lv[0] = lim; assert.equal(Q.levyWant(0), 0); G.ev.lv[0] = 0; G.ev.w[0] = 100;
  let m = 0; while (!G.over && G.turn < 60) { side(); m = Math.max(m, G.ev.lv[0]); } assert.ok(G.over); assert.ok(m > 0 && m <= lim, '预备队 ' + m); sane('局部征服');
  start('kursk', { mode: 'conq' }); const g = S.G, cq = SCEN.kursk.cq; for (const k in SCEN.kursk.goal) { const c = M.city[k]; if (g.own0[c.h] === 0) { g.own[c.h] = 1; g.city[k].t = -9; } } for (const u of S.divs(0)) if (S.rng.f() < .9) S.removeUnit(u, 'x'); S.X.supd = null;
  g.turn = cq; g.ev.low = [1, 0]; assert.equal(Q.conquestTick(), 4); g.turn = cq + 1; g.ev.low = [1, 0]; assert.equal(Q.conquestTick(), 3);
  const a = Q.will(1).v; g.turn = Q.tired() + 10; assert.ok(Math.abs(a - Q.will(1).v - 20) < 1.5);
});
test('波罗的海封锁：1941 年 10 月到芬兰退出战争期间，苏军不能从海上给芬兰湾以外的港口补给或运兵，黑海和轴心国不受影响', async () => {
  const Sea = await import('../js/engine/sea.js'); start('blau'); const G = S.G, R = M.city.riga.h, K = M.city.sevastopol.h; G.own[R] = G.own[K] = 1;
  assert.ok(Sea.shut(R, 1)); assert.ok(!Sea.shut(R, 0)); assert.ok(!Sea.shut(K, 1)); assert.ok(!Sea.shut(M.city.leningrad.h, 1)); assert.ok(!Sup.depots(1, new Map()).has(R)); assert.ok(Sup.depots(1, new Map()).has(K));
  G.ev.fin = G.turn; assert.ok(!Sea.shut(R, 1)); assert.equal(Sup.depots(1, new Map()).get(R), -1); start('barb'); S.G.own[R] = 1; assert.ok(!Sea.shut(R, 1), '1941 年夏天还能运');
});
test('征服模式：后方被捅穿时，电脑从别处抽调更多部队回防', () => {
  let tr = 0; for (const seed of [7, 8]) { S.newGame('uran', { seed, mode: 'conq', human: [false, false] }); T.beginSide(); side(); const G = S.G, w = M.city.warsaw.h, L = S.divs(1).filter(u => !X.zoc[0][u.h]).slice(0, 12); assert.equal(G.side, 1);
    for (const h of within(w, 7)) if (M.land[h] && !S.at(h).length) G.own[h] = 1; const P = within(w, 6).filter(h => S.passable(h) && !S.at(h).length); L.forEach((u, i) => S.place(u, P[i * 7 % P.length])); T.endSide(); T.beginSide();
    for (const _ of A.aiTurn(0)); tr += S.divs(0).filter(u => u.tr && dist(u.tr.h, w) < 14).length; } assert.ok(tr >= 26, `调往华沙方向 ${tr}`);
});
test('后方被捅穿的判断：敌军逼近柏林而主力远在东面才算，南翼靠近罗马尼亚不算', () => {
  assert.ok(A.pierced([26, 25, 27, 50], 55)); assert.ok(!A.pierced([38, 39, 40, 41], 62), '南翼'); assert.ok(!A.pierced([20, 21, 22], 30), '全线都已后退'); assert.ok(!A.pierced([25, 26], 55), '零星渗透');
});
test('战绩簿：好坏比较、同局只留最好一次、改过高级设置和联机的不评比、中途调低难度按低的算', async () => {
  const R = await import('../js/ui/score.js'), e = (o = {}) => ({ id: 'a', sid: 'road', mode: 'scen', s: 0, d: 1, r: 1, v: 50, t: 9, ...o });
  assert.ok(R.better(e({ r: 0 }), e({ d: 2 }))); assert.ok(R.better(e({ d: 2 }), e())); assert.ok(R.better(e({ v: 60 }), e())); assert.ok(R.better(e({ s: 1, v: 40 }), e({ s: 1 }))); assert.ok(R.better(e({ mode: 'conq', t: 8 }), e({ mode: 'conq' }))); assert.ok(R.better(e({ mode: 'conq', r: 4, t: 20 }), e({ mode: 'conq', r: 4 })));
  let L = R.add([], e()); L = R.add(L, e({ r: 3 })); assert.equal(L.length, 1); assert.equal(L[0].r, 1); L = R.add(L, e({ r: 0 })); assert.equal(L[0].r, 0); L = R.add(L, e({ id: 'b', d: 2, r: 0, adj: 1 })); L = R.add(L, e({ id: 'c', d: 2, r: 0, net: 1 })); assert.equal(L.length, 3); assert.equal(R.best(L, () => 1).id, 'a');
  start('road', { human: [true, false] }); const w = { s: 0, p: null }; assert.ok(!Cmd.run('diff', [0], w).err); assert.ok(!Cmd.run('diff', [2], w).err); S.G.gid = 'x'; S.G.over = { r: 4, t: 9 }; const q = R.entry(S.G, 1, 33.4); assert.deepEqual([q.r, q.d, q.v, q.s], [0, 0, 33, 1]); assert.equal(R.entry(S.G, 0, 33).r, 4);
});
test('兵员充足：储备兵员超过 30 万时步兵师旅组建打六折，其他兵种不变，电脑会用掉闲置兵员', () => {
  start('zita'); const P = S.G.pool[1]; P.men = Sup.MANY - 1; assert.equal(Sup.buildCost(1, 'sr43', 9), 9); P.men = Sup.MANY; assert.equal(Sup.buildCost(1, 'sr43', 9), 6); assert.equal(Sup.buildCost(0, 'gi43', 22), S.G.pool[0].men >= Sup.MANY ? 14 : 22); assert.ok(!Sup.flush(1, 'tc43')); assert.ok(!Sup.flush(1, 'spb'));
  let n = 0; for (const seed of [7, 8, 9]) { S.newGame('zita', { seed, human: [false, false] }); T.beginSide(); side(); S.G.pool[1].men = 9e5; S.G.pool[1].ap = 150; const k = S.G.rein.length; for (const _ of A.aiTurn(1)); n += S.G.rein.slice(k).filter(r => r.toe && TOE[r.toe].sym === 'inf').length; } assert.ok(n >= 6, `组建步兵 ${n}`);
});
test('征服模式：靠近本土的地段有人守但敌众我寡时，电脑也会成批调兵增援', () => {
  let tr = 0; for (const seed of [7, 8, 9]) { S.newGame('uran', { seed, mode: 'conq', human: [false, false] }); T.beginSide(); side(); const G = S.G, w = M.city.konigsberg.h, L = S.divs(1).filter(u => !X.zoc[0][u.h] && S.toe(u).sz <= 2).slice(0, 30), E = S.divs(0).filter(u => X.fdist[0][u.h] > 1).slice(0, 14);
    const put = (L, P, k) => L.forEach((u, i) => S.place(u, P[i * k % P.length])), free = h => S.passable(h) && !S.at(h).length; for (const h of within(w, 5)) if (M.land[h] && !S.at(h).length) G.own[h] = 1; put(L, within(w, 4).filter(free), 7); put(E, within(w, 6).filter(h => dist(h, w) === 6 && free(h) && G.own[h] === 0), 5);
    T.endSide(); T.beginSide(); for (const _ of A.aiTurn(0)); tr += S.divs(0).filter(u => u.tr && dist(u.tr.h, w) < 14).length; } assert.ok(tr >= 15, `调往柯尼斯堡方向 ${tr}`);
});
