// 战绩簿：每局结束时在本机记一条，主菜单和结局窗口都从这里取
import { SCEN } from '../data/scen.js';
import { DIFF, sname } from '../engine/state.js';
import { entry, better, add, best } from './score.js';
import { open, on, esc, N, draw, confirmBox, closeAll } from './ui.js';

const KEY = 'sef-rec';
export const RES = ['大胜', '小胜', '平局', '小败', '大败'];
export const MODE = { scen: '剧本', camp: '完整战役', conq: '征服' };
const ok = x => x && typeof x.id === 'string' && Object.hasOwn(SCEN, x.sid) && Object.hasOwn(MODE, x.mode) && (x.s === 0 || x.s === 1) && RES[x.r] && DIFF[x.d] && Number.isFinite(x.t) && Number.isFinite(x.v);
export function load() { try { const L = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(L) ? L.filter(ok) : []; } catch { return []; } }
const store = L => { try { localStorage.setItem(KEY, JSON.stringify(L)); } catch { /* 隐私模式下不可用 */ } };
let last = null; // 刚结束的一局：{id, tx}
/** 对局结束时调用。双人轮流不记 */
export function note(G, me, v, net) {
  if (!G.over || !G.gid || !net && G.human[0] && G.human[1]) return; const e = { ...entry(G, me, v, net), at: Date.now() }; if (last?.id === e.id && last.r === e.r && last.v === e.v) return;
  const L = load(), old = best(L, x => x.id !== e.id && same(x, e)), K = add(L, e); store(K); const n = K.filter(x => x.sid === e.sid && x.mode === e.mode && x.s === e.s).length;
  last = { id: e.id, r: e.r, v: e.v, tx: e.adj ? '改过高级设置，这局记入战绩簿，但不参加最好成绩的评比。' : e.net ? '这局联机对局已经记入战绩簿。' : !old ? (n > 1 ? '' : `这是你第一次以${sname[e.s]}打完这个剧本${e.mode === 'scen' ? '' : `的${MODE[e.mode]}模式`}。`) : better(e, old) ? `刷新了你的最好成绩，以前是${say(old)}。` : `你的最好成绩是${say(old)}。` };
}
const same = (a, b) => a.sid === b.sid && a.mode === b.mode && a.s === b.s;
const say = x => `${RES[x.r]}（${DIFF[x.d][0]}难度，${x.mode === 'scen' ? `轴心国 ${x.v} 分` : `${x.t} 周`}）`;
export const verdict = G => last && last.id === `${G.gid}|${G.mode}` && last.tx ? `<p style="text-align:center;margin-top:0">${last.tx} <button class="sm" data-a="records">战绩簿</button></p>` : '';
const cls = r => r < 2 ? 'ok' : r > 2 ? 'bad' : 'am';
/** 主菜单：剧本名旁的小标记和右侧说明 */
export const tag = (L, sid) => { const b = best(L, x => x.sid === sid); return b && b.r < 3 ? `<small class="rt ${cls(b.r)}">${RES[b.r]}</small>` : ''; };
export const mine = (L, sid, mode) => { const o = [0, 1].map(s => best(L, x => x.sid === sid && x.mode === mode && x.s === s)).filter(Boolean); return o.length ? `<p class="rc">${o.map(b => `${sname[b.s]}最好成绩：<b>${RES[b.r]}</b>，${DIFF[b.d][0]}难度，${b.mode === 'scen' ? `轴心国 ${b.v} 分` : `${b.t} 周`}`).join('<br>')}</p>` : ''; };

let all = 0;
function win() {
  const L = load(); if (!L.length) return { t: '战绩簿', w: 820, h: '<p class="mu">还没有打完的战役。每打完一局，这里会记下剧本、难度和结果。</p>' };
  const w = L.filter(x => x.r < 2).length, S2 = Object.keys(SCEN).filter(k => best(L, x => x.sid === k)), cell = (k, s) => { const o = Object.keys(MODE).map(m => best(L, x => x.sid === k && x.mode === m && x.s === s)).filter(Boolean); return o.length ? o.map(b => `<div style="white-space:nowrap"><b class="${cls(b.r)}">${RES[b.r]}</b> <span class="mu">${b.mode === 'scen' ? '' : { camp: '完整，', conq: '征服，' }[b.mode]}${DIFF[b.d][0]}</span></div>`).join('') : '<span class="mu">尚无</span>'; };
  const day = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, Q = all ? L : L.slice(0, 12);
  return { t: '战绩簿', w: 820, h: `<p>打完 ${N(L.length)} 局，取胜 ${N(w)} 局。全部剧本共 ${N(Object.keys(SCEN).length)} 个，已经赢过 ${N(Object.keys(SCEN).filter(k => L.some(x => x.sid === k && x.r < 2)).length)} 个。</p>
  ${S2.length ? '<h3 class="sec">各剧本最好成绩</h3>' : ''}<table${S2.length ? '' : ' hidden'}><thead><tr><th>剧本<th>指挥轴心国<th>指挥苏联</tr></thead>${S2.map(k => `<tr><td>${esc(SCEN[k].n)}<td>${cell(k, 0)}<td>${cell(k, 1)}</tr>`).join('')}</table>
  <h3 class="sec">最近的对局</h3><table>${Q.map(x => `<tr><td class="n mu" style="white-space:nowrap">${day(x.at)}<td>${esc(SCEN[x.sid].n)}<div class="mu">${MODE[x.mode]}，${sname[x.s]}，${x.net ? '联机' : DIFF[x.d][0]}${x.adj ? '，改过高级设置' : ''}</div><td style="white-space:nowrap"><b class="${cls(x.r)}">${RES[x.r]}</b>${x.peace ? ' <span class="mu">停战</span>' : ''}<td class="r n" style="white-space:nowrap">${x.mode === 'scen' ? `${x.v} 分` : `${x.t} 周`}</tr>`).join('')}</table>
  <p class="mu">剧本模式的分数是终局时轴心国的胜利点。同一局读档重打，只留最好的一次。战绩只存在这台设备的浏览器里。</p>`, f: `${Q.length < L.length ? `<button data-a="recall">显示全部 ${L.length} 局</button>` : ''}<button data-a="recclear">清空战绩</button>` };
}
on({ records: () => { all = 0; open('records', win); }, recall: () => { all = 1; draw(); }, recclear: () => confirmBox('清空战绩', '所有战绩都会删除，不能恢复。存档不受影响。', () => { store([]); last = null; closeAll(); dispatchEvent(new Event('sef-rec')); }, '清空') });
