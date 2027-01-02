// 攻克把握与图例
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadMap } from '../js/engine/geo.js';
import * as S from '../js/engine/state.js';
import * as T from '../js/engine/turn.js';
import { ease } from '../js/engine/threat.js';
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
