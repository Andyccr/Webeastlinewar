// 新旧电脑对打：node tools/duel.mjs <剧本> <回合> <种子> <新版执哪方 0|1|-> <旧版模块路径> [权重 JSON]
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..') + '/';
const g = await import(R + 'js/engine/geo.js'); g.loadMap(JSON.parse(fs.readFileSync(R + 'assets/map.json')));
const S = await import(R + 'js/engine/state.js'), T = await import(R + 'js/engine/turn.js'), A = await import(R + 'js/engine/ai.js');
const [sid, n, seed, who, old = 'js/engine/ai.js', w] = process.argv.slice(2), O = await import(path.resolve(R, old));
if (w) { const j = JSON.parse(w); for (const s of [0, 1]) Object.assign(A.W[s], Array.isArray(j) ? j[s] : j); }
const G = S.newGame(sid, { seed: +seed, human: [false, false], mode: 'scen' }); G.T = 9999;
for (let i = 0; i < +n * 2 && !G.over; i++) { T.beginSide(); for (const _ of (String(G.side) === who ? A : O).aiTurn(G.side)); T.endSide(); }
const cv = s => S.divs(s).reduce((a, u) => a + S.cv(u, 'd'), 0), v = T.vp();
console.log(JSON.stringify({ sid, seed, who, vp: v.a / v.t, cv: [Math.round(cv(0)), Math.round(cv(1))], loss: G.loss.map(l => Math.round(l.men / 1000)), over: G.over?.r ?? null }));
