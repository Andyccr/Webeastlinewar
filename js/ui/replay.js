// 战史回放：把每周的战线连成一段动画
import { M, hexAtKm } from '../engine/geo.js';
import * as S from '../engine/state.js';
import { G, X } from '../engine/state.js';
import { frames } from '../engine/chron.js';
import { conq } from '../engine/conquest.js';
import { lowMap, boxKm } from './map.js';
import { V } from './view.js';
import { $, on, open, wan, N, D } from './ui.js';

const HEXKM2 = 541; // 一格约 541 平方公里
let F = [], at = 0, play = false, timer = 0, spd = 1, px = null, key = '', area = [0, 0, 1, 1];
export const replayBtn = () => G.hist.some(x => x.d) ? '<button data-a="replay">战史回放</button>' : '';
const day = t => D(S.dateOf(t + 1));
const inside = h => M.land[h] && (!G.box || X.act[h]);

/** 画面只取战线到过的地方，四周留 200 公里，南北狭长时向两侧加宽 */
function region() {
  const [a, b, c, d] = G.box ? boxKm() : [0, 0, M.wkm, M.hkm]; let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0; const put = i => { x0 = Math.min(x0, M.cx[i]); x1 = Math.max(x1, M.cx[i]); y0 = Math.min(y0, M.cy[i]); y1 = Math.max(y1, M.cy[i]); };
  const O = F[0].own; for (let i = 0; i < M.N; i++) if (inside(i)) for (let e = 0; e < 6; e++) { const j = M.nb[i * 6 + e]; if (j >= 0 && inside(j) && O[j] !== O[i]) { put(i); break; } } for (const f of F) for (const i of f.d) if (inside(i)) put(i);
  if (!x1) return [a, b, c, d]; y0 = Math.max(b, y0 - 200); y1 = Math.min(d, y1 + 200); const w = Math.min(c - a, Math.max(x1 - x0 + 400, (y1 - y0) * 1.35)); x0 = Math.max(a, Math.min(c - w, (x0 + x1 - w) / 2)); return [x0, y0, x0 + w, y1];
}
/** 画布每个像素属于哪一格，只在尺寸变化时重算 */
function pixels(w) {
  const [x0, y0, x1, y1] = area, h = Math.round(w * (y1 - y0) / (x1 - x0)), k = w / (x1 - x0), z = [w, x0, y0, x1, y1].join(); if (key === z) return px;
  const i = new Int32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) i[y * w + x] = hexAtKm(Math.min(M.wkm - 14, Math.max(13, x0 + (x + .5) / k)), Math.min(M.hkm - 16, Math.max(15, y0 + (y + .5) / k)));
  const c = document.createElement('canvas'); c.width = w; c.height = h; key = z; return px = { w, h, k, x0, y0, x1, y1, i, c, D: c.getContext('2d').createImageData(w, h) };
}
const names = f => { const o = [[], []]; for (const h of f.d) { const c = M.cityAt.get(h); if (c && inside(h) && c.vp > 0) o[f.own[h]].push(c); } return o.map(L => L.sort((a, b) => b.vp - a.vp)); };
function paint() {
  const cv = $('#rpc'), f = F[at]; if (!cv || !f) return; const dpr = Math.min(2, devicePixelRatio || 1), cw = cv.parentElement.clientWidth, [x0, y0, x1, y1] = area, mh = innerWidth > 700 ? Math.max(150, Math.min(innerHeight * .62, innerHeight - 215)) : innerHeight * .5, W = Math.max(120, Math.floor(Math.min(cw, mh * (x1 - x0) / (y1 - y0)))), P = pixels(Math.round(W * dpr)), c = cv.getContext('2d');
  if (cv.width !== P.w || cv.height !== P.h) { cv.width = P.w; cv.height = P.h; } cv.style.width = W + 'px'; const { w, h, k, i, D: I } = P, m = lowMap(f.x && f.x.wx[2] >= 3), sc = m.width / M.wkm; c.drawImage(m, P.x0 * sc, P.y0 * sc, (P.x1 - P.x0) * sc, (P.y1 - P.y0) * sc, 0, 0, w, h);
  const O = f.own, d = I.data, fresh = new Uint8Array(M.N), r = Math.max(1, Math.round(dpr)); if (!f.late) for (const x of f.d) fresh[x] = 1;
  for (let y = 0, n = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, n++, p += 4) {
    const q = i[n]; if (q < 0 || !M.land[q]) { d[p + 3] = 0; continue; } if (G.box && !X.act[q]) { d[p] = 12; d[p + 1] = 14; d[p + 2] = 10; d[p + 3] = 170; continue; } const s = O[q]; let e = false;
    for (const j of [x + r < w ? i[n + r] : -1, x >= r ? i[n - r] : -1, y + r < h ? i[n + r * w] : -1, y >= r ? i[n - r * w] : -1]) if (j >= 0 && O[j] !== s && inside(j)) { e = true; break; }
    if (e) { d[p] = 255; d[p + 1] = 226; d[p + 2] = 140; d[p + 3] = 235; } else if (s) { d[p] = 190; d[p + 1] = 56; d[p + 2] = 34; d[p + 3] = fresh[q] ? 215 : 120; } else { d[p] = 44; d[p + 1] = 66; d[p + 2] = 74; d[p + 3] = fresh[q] ? 225 : 150; }
  }
  P.c.getContext('2d').putImageData(I, 0, 0); c.drawImage(P.c, 0, 0);
  const X_ = h => (M.cx[h] - P.x0) * k, Y_ = h => (M.cy[h] - P.y0) * k; c.lineWidth = 1.6 * dpr; c.strokeStyle = '#fff3cf'; for (const b of f.f) { const x = X_(b), y = Y_(b), a = 3.2 * dpr; c.beginPath(); c.moveTo(x - a, y - a); c.lineTo(x + a, y + a); c.moveTo(x + a, y - a); c.lineTo(x - a, y + a); c.stroke(); }
  const fs = 12 * dpr, hit = new Set(f.d), C = M.cities.filter(q => inside(q.h) && q.vp > 0 && M.cx[q.h] > P.x0 && M.cx[q.h] < P.x1 && M.cy[q.h] > P.y0 && M.cy[q.h] < P.y1).sort((a, b) => hit.has(b.h) - hit.has(a.h) || b.vp - a.vp).slice(0, 60), B = []; c.font = `600 ${fs}px "PingFang SC","Microsoft YaHei",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'top'; let n = 0;
  for (const q of C) { const x = X_(q.h), y = Y_(q.h), t = c.measureText(q.n).width / 2, b = [Math.max(t + 2, Math.min(w - t - 2, x)) - t, y + 3 * dpr, t * 2, fs * 1.2]; if (b[1] + b[3] > h || n > 24 || B.some(z => b[0] < z[0] + z[2] && z[0] < b[0] + b[2] && b[1] < z[1] + z[3] && z[1] < b[1] + b[3])) continue; B.push(b); n++; c.fillStyle = O[q.h] ? '#ffb39c' : '#dfe8e4'; c.beginPath(); c.arc(x, y, 2.6 * dpr, 0, 7); c.fill(); c.lineWidth = 3 * dpr; c.strokeStyle = 'rgba(16,18,12,.85)'; c.lineJoin = 'round'; c.strokeText(q.n, b[0] + t, b[1]); c.fillStyle = hit.has(q.h) && !f.late ? '#ffd76a' : '#f6efd9'; c.fillText(q.n, b[0] + t, b[1]); }
  $('#rpd').textContent = at ? `第 ${f.t} 周末，${day(f.t)}` : `开局，${D(S.dateOf(1))}`; $('#rpi').innerHTML = info(f); $('#rps').value = at; const pb = $('#rpp'); pb.textContent = play ? '暂停' : '播放'; pb.classList.toggle('pri', !play);
}
function info(f) {
  if (!f.x) return '<p class="mu">开局时的战线。十字是交战地点，颜色更浓的地块是当周易手的。</p>'; const g = [0, 0], T = names(f), H = G.hist, p = H[H.indexOf(f.x) - 1], x = f.x, L = s => x['ab'[s]].loss - (p ? p['ab'[s]].loss : 0); for (const h of f.d) if (inside(h)) g[f.own[h]]++;
  const see = s => s === V.me || G.over || !G.fow, line = s => `<p><b class="${s ? 'so' : 'ax'}">${S.sname[s]}</b>　${f.late ? '' : `夺得 ${N(wan(g[s] * HEXKM2))} 平方公里，损失${see(s) ? '' : '约'} ${N(wan(L(s) * (see(s) ? 1 : 1.1)))} 人`}${T[s].length ? `${f.late ? '' : '，'}占领${T[s].slice(0, 6).map(c => c.n).join('、')}${T[s].length > 6 ? `等 ${T[s].length} 城` : ''}` : ''}</p>`;
  return `${f.late ? '<p class="mu">这份存档来自旧版本，此前几周没有逐周记录，已合并成一步。</p>' : ''}${line(0)}${line(1)}<p class="mu">${conq() && x.w ? `战争意志：轴心国 ${N(x.w[0])}，苏联 ${N(x.w[1])}` : `轴心国胜利点 ${N(x.v)}`}，交战 ${N(f.f.length)} 处</p>`;
}
const stop = () => { play = false; clearTimeout(timer); };
function tick() { clearTimeout(timer); if (!play) return; if (!$('#rpc')) return stop(); if (at >= F.length - 1) { stop(); return paint(); } at++; paint(); if (at >= F.length - 1) { stop(); return paint(); } timer = setTimeout(tick, Math.max(90, Math.min(700, 24000 / F.length)) / spd); }
const seek = i => { stop(); at = Math.max(0, Math.min(F.length - 1, i)); paint(); };
function win() {
  requestAnimationFrame(paint);
  return { t: '战史回放', w: 1060, h: `<div class="rp"><div><div class="rpv"><canvas id="rpc" role="img" aria-label="战线地图"></canvas></div><div class="rpb"><button id="rpp" class="pri" data-a="rpplay">播放</button><button data-a="rpstep:-1" aria-label="上一周">−1 周</button><button data-a="rpstep:1" aria-label="下一周">+1 周</button><input type="range" id="rps" min="0" max="${F.length - 1}" value="${at}" aria-label="时间"><button data-a="rpspd" id="rpx">${spd} 倍速</button></div></div><div><h3 class="sec" id="rpd"></h3><div id="rpi"></div></div></div>`, f: '<button data-a="close">关闭</button>' };
}
on({
  replay: () => { F = frames(); area = region(); at = 0; play = true; open('replay', win, { onClose: stop }); clearTimeout(timer); timer = setTimeout(tick, 900); },
  rpplay: () => { if (play) { stop(); return paint(); } if (at >= F.length - 1) at = 0; play = true; paint(); timer = setTimeout(tick, 300); },
  rpstep: ([d]) => seek(at + +d), rpspd: () => { spd = spd === 1 ? 2 : spd === 2 ? 4 : spd === 4 ? .5 : 1; $('#rpx').textContent = spd + ' 倍速'; },
});
document.addEventListener('input', e => { if (e.target.id === 'rps') seek(+e.target.value); });
addEventListener('resize', () => { if ($('#rpc')) paint(); });
