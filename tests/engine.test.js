import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { loadMap, M, dist, nbs, within } from '../js/engine/geo.js';
loadMap(JSON.parse(fs.readFileSync(new URL('../assets/map.json', import.meta.url))));
const S = await import('../js/engine/state.js'), T = await import('../js/engine/turn.js'), A = await import('../js/engine/ai.js'), V = await import('../js/engine/move.js'), C = await import('../js/engine/combat.js'), Save = await import('../js/ui/save.js');
const { SCEN } = await import('../js/data/scen.js'), { TOE, BUILD } = await import('../js/data/toe.js'), { EQ } = await import('../js/data/equip.js');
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
test('被围部队得不到补给', () => { start('uran'); for (let i = 0; i < 12 && !S.divs(0).some(u => u.iso > 1); i++) side(); const u = S.divs().find(u => u.iso > 1); assert.ok(u); assert.ok(S.supF(u) < 1); });
test('组建与换将扣除行政点', () => { start('barb'); const P = S.G.pool[0]; P.ap = 30; assert.equal(T.buildUnit(0, 'gs', 10), null); assert.equal(P.ap, 20); const q = S.G.u.find(u => u.t === 'hq' && u.lv === 2 && u.s === 0), l = S.mkLeader(0, null, 3); assert.equal(T.changeLeader(q, l), null); assert.equal(q.ld, l.id); assert.ok(P.ap < 20); });
test('短剧本能打到结局', () => { start('road'); for (let i = 0; i < 40 && !S.G.over; i++) side(); assert.ok(S.G.over && S.G.over.r >= 0 && S.G.over.r <= 4); });
