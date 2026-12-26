// 无界面 AI 对战：node tools/sim.mjs <剧本> <回合> [种子]，用于平衡性检查
import fs from 'fs'; import { fileURLToPath } from 'url'; import path from 'path';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..') + '/';
const g = await import(R + 'js/engine/geo.js'); g.loadMap(JSON.parse(fs.readFileSync(R + 'assets/map.json')));
const S = await import(R + 'js/engine/state.js'), T = await import(R + 'js/engine/turn.js'), A = await import(R + 'js/engine/ai.js');
const [sid = 'barb', n = '10', seed = '1', full] = process.argv.slice(2);
const G = S.newGame(sid, { seed: +seed, human: [false, false], mode: full === 'conq' ? 'conq' : full ? 'camp' : 'scen' }); const K = ['minsk', 'smolensk', 'kiev', 'riga', 'leningrad', 'odessa', 'kharkov', 'moscow', 'rostov', 'stalingrad', 'kursk', 'warsaw', 'bucharest', 'berlin'];
const k = x => Math.round(x / 1000); let pl = [0, 0], snap = null;
for (let i = 0; i < +n && !G.over; i++) {
  const st = []; if (sid === 'barb' && G.turn === 15) snap = G.own.slice();
  for (let s = 0; s < 2; s++) { const t0 = Date.now(); T.beginSide(); let mv = 0, b = 0, w = 0; for (const e of A.aiTurn(s)) { if (e.k === 'battle') { b++; if (e.rep.win) w++; } else mv++; } st.push(`${w}/${b}战 ${mv}动 ${Date.now() - t0}ms`); T.endSide(); if (G.over) break; }
  const h = G.hist.at(-1); if (!h) continue; const l = [h.a.loss - pl[0], h.b.loss - pl[1]]; pl = [h.a.loss, h.b.loss];
  const iso = S.divs().filter(u => u.iso).map(u => u.s); const R0 = G.rpt[0]?.sup, R1 = G.rpt[1]?.sup;
  console.log(`${h.t} ${S.iso(h.t)} 天气${h.wx.join('')} VP${h.v} | 德 ${h.a.n}u ${k(h.a.men)}k ${h.a.tk}tk cv${h.a.cv} 损${k(l[0])}k 空${h.a.air} | 苏 ${h.b.n}u ${k(h.b.men)}k ${h.b.tk}tk cv${h.b.cv} 损${k(l[1])}k 空${h.b.air} | ${st.join(' ; ')} | 围 ${iso.filter(x => !x).length}/${iso.filter(x => x).length}${G.ev.w ? ' 意志' + G.ev.w.map(Math.round).join('/') : ''} 低供 ${R0?.low}/${R1?.low} | ${K.filter(c => G.own[g.M.city[c].h] !== G.own0[g.M.city[c].h]).join(' ')}`);
}
if (sid === 'barb' && G.turn >= 15) { const o = G.own.slice(), at = snap || o; const H = S.newGame('typh', { seed: 1 }); let a = 0, b = 0, c = 0; for (let i = 0; i < g.M.N; i++) if (g.M.land[i] && g.M.cty[i] === 'S') { if (H.own[i] === 0) { a++; if (at[i] === 0) b++; } else if (at[i] === 0) c++; } console.log(`9月底对照史实占领区：覆盖 ${(b / a * 100).toFixed(0)}%，超出 ${(c / a * 100).toFixed(0)}%`); S.setG(G); }
console.log('结束', G.over, '人力池', k(G.pool[0].men), k(G.pool[1].men), '军备', k(G.pool[0].arm), k(G.pool[1].arm), 'VP', T.vp().a, '累计损失', k(G.loss[0].men), k(G.loss[1].men), '坦克', Math.round(G.loss[0].tk), Math.round(G.loss[1].tk), '机', G.loss[0].air, G.loss[1].air, '俘', k(G.loss[1].cap));
