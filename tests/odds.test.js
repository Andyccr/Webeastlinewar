// 攻克把握与图例
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadMap, M } from '../js/engine/geo.js';
import * as S from '../js/engine/state.js';
import * as T from '../js/engine/turn.js';
import { ease } from '../js/engine/threat.js';
import { gaps } from '../js/engine/gap.js';
import { aiTurn } from '../js/engine/ai.js';
import { pack } from '../js/ui/save.js';
import { V } from '../js/ui/view.js';
import { chances } from '../js/ui/odds.js';
import { legend, TINT } from '../js/ui/tint.js';
loadMap(JSON.parse(fs.readFileSync(new URL('../assets/map.json', import.meta.url))));

test('攻克把握随对方全军的支援部队多少变化', () => {
  const run = k => {
    S.newGame('zita', { seed: 5, human: [true, false] }); T.beginSide(); V.me = 0;
    for (const q of S.G.u) if (q.s === 1 && q.su) for (const e in q.su) q.su[e] *= k;
    return [...chances().values()].reduce((a, p) => a + p, 0);
  };
  assert.ok(run(0) > run(1) * 1.2);
});
test('各图层都有图例，险情配色与四档对应', () => {
  for (const k of ['sup', 'fort', 'wx', 'ter', 'cv', 'det', 'vp', 'army', 'chg', 'odd', 'dan']) for (const s of [0, 1]) { const L = legend(k, s); assert.ok(L.length, k); for (const [, n] of L) assert.ok(n, k); }
  assert.deepEqual(legend('dan', 0).slice(0, 4).map(x => x[0]), TINT.dan); assert.equal(legend('', 0).length, 0);
});
test('险情分档按守方和年代修正', () => {
  assert.ok(ease(0, '4407') > ease(0, '4307') && ease(0, '4307') > ease(0, '4107')); assert.ok(ease(1, '4307') < ease(1, '4107'));
  assert.equal(ease(0, '4107'), .75 + .35 / 6); assert.equal(ease(1, '4505'), .9);
});
test('敌军远离铁路时防线缺口变少，推算不改动状态', () => {
  const run = cut => {
    let n = 0; for (const seed of [3, 4, 5]) {
      const G = S.newGame('bagr', { seed, human: [false, false] }); for (let i = 0; i < 5; i++) { T.beginSide(); for (const _ of aiTurn(G.side)); T.endSide(); } T.beginSide(); T.fdist(0); T.fdist(1);
      if (cut) for (let h = 0; h < M.N; h++) if (G.own[h] === 1 && G.rail[h] <= 0) G.rail[h] = 1;
      const net = S.X.net1, a = pack(); n += gaps(0, () => true, () => 1, 99).reduce((x, z) => x + z.d, 0); assert.equal(S.X.net1, net); assert.equal(pack(), a);
    } return n;
  };
  const a = run(false), b = run(true); assert.ok(a > 0 && b < a * .8, `${a} ${b}`);
});
