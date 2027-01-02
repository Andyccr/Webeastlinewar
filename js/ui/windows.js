// 各指挥窗口
import { swings, losses } from '../engine/review.js';
import { ratio, risks, holes, peril, sure, grade, pct, foeRes, hits, force, chances } from './odds.js';
import { heroes, honorText } from '../engine/deeds.js';
import { M, TER, dist, nbs, placeName, dirTo } from '../engine/geo.js';
import { TOE, BUILD } from '../data/toe.js';
import { EQ, CATN, AIR, ROLEN, SU } from '../data/equip.js';
import { SCEN } from '../data/scen.js';
import * as S from '../engine/state.js';
import { G, X } from '../engine/state.js';
import { estimate, canAttack, atkCost, riverMul, barCost } from '../engine/combat.js';
import { digs, digLeft, DIG, DNUM } from '../engine/works.js';
import { depotCap, prodRates, popCap, neck, stocked, flush, MANY, buildCost, takeTk, suEl } from '../engine/supply.js';
import { total, indCap, dirText } from '../engine/air.js';
import { vp, LVN, leaderCost, outlook, campEnd } from '../engine/turn.js';
import { exposed } from '../engine/sea.js';
import { conq, will, keyCities, oil, captured, FALL, LEVW, levyLeft, tired } from '../engine/conquest.js';
import { compare, diffText, events } from '../engine/annals.js';
import { NOTE } from '../data/history.js';
import { WXN } from '../engine/move.js';
import { cands } from '../engine/cmd.js';
import { armyOf, armies, prepMul, orderText } from '../engine/army.js';
import { armyWin } from './armies.js';
import { DUTY, dutyOk } from '../engine/ai.js';
import { pending, daysLeft, byKey, fxText, histOf } from '../engine/choice.js';
import { FOC, mobOn, mobMul, needs } from '../engine/mob.js';
import { offers, leaving, delayCost, FROM, DELAY, MAXD } from '../engine/theater.js';
import { strays } from '../engine/army.js';
import { may } from '../engine/cmd.js';
import { V, det, selUnits, blur, saveOpt } from './view.js';
import { badge } from './counter.js';
import { act, on, open, draw, esc, nf, wan, pc, N, D, bar, col, chart, toast, topWin, close } from './ui.js';
import { games } from './save.js';
import { adjBtn, adjText } from './adjust.js';
import { verdict } from './records.js';
import { replayBtn } from './replay.js';
import { TABS, page, SY } from './help.js';
import { logVis, STN, I, priBtns, expBtn } from './panels.js';

const st = {}; // 各窗口的临时选项
const tabs = (id, L, cur) => `<div class="tabs">${L.map(([k, n]) => `<button class="${cur === k ? 'on' : ''}" data-a="tab:${id}:${k}">${n}</button>`).join('')}</div>`;
on({ tab: ([id, k]) => { st[id] = k; draw(); const b = document.querySelector('#wins .bd'); if (b) b.scrollTop = 0; } });
const kv = L => `<div class="kv${L.length === 6 ? ' k6' : ''}">${L.map(([n, v, c]) => `<div>${N(v, c)}${n}</div>`).join('')}</div>`;
const th = (id, L) => `<thead><tr>${L.map(([k, n, r]) => k ? `<th class="${r ? 'r' : ''}" data-a="sort:${id}:${k}">${n}${st[id + 's'] === k ? (st[id + 'd'] ? ' ↑' : ' ↓') : ''}</th>` : `<th class="${r ? 'r' : ''}">${n}</th>`).join('')}</tr></thead>`;
on({ sort: ([id, k]) => { st[id + 'd'] = st[id + 's'] === k ? !st[id + 'd'] : false; st[id + 's'] = k; draw(); } });
const sorted = (id, L, get, def) => { const k = st[id + 's'] || (st[id + 's'] = def), d = st[id + 'd'] ? 1 : -1; return L.map(a => [get(a, k), a]).sort(([x], [y]) => (typeof x === 'string' ? x.localeCompare(y, 'zh') : x - y) * d).map(x => x[1]); };
const me = () => V.me;

// ---------- 目标与敌情 ----------
/** 本局目标：照现在的战果算什么结果、离更好的结果差多少、最近的目标在哪里 */
export function goals(s = me()) {
  if (conq() || G.full) return null; const v = vp(), lv = SCEN[G.sid].lv, i = lv.findIndex(x => v.a >= x), r = i < 0 ? 4 : i, left = G.T - G.turn + 1, F = X.fdist?.[s];
  const best = s === 0 ? r === 0 : r === 4, front = X.front?.[s] || [], far = c => front.length ? Math.min(...front.map(h => dist(h, c.h))) : 99;
  const L = v.L.filter(x => x[2] !== s).map(([c, w]) => ({ c, w, d: far(c) })).filter(x => x.d <= (best ? 3 : 24)).sort((a, b) => b.w / (b.d + 4) - a.w / (a.d + 4)).slice(0, 5);
  const D = v.L.filter(x => x[2] === s && F && F[x[0].h] <= 8).map(([c, w]) => ({ c, w, d: F[c.h] })).sort((a, b) => b.w / (b.d + 4) - a.w / (a.d + 4)).slice(0, 5);
  const near = v.L.filter(x => x[2] !== s && x[1] >= 3 && x[1] <= 20).map(([c, w]) => ({ c, w, d: far(c) })).filter(x => x.d <= 6).sort((a, b) => b.w / (b.d + 4) - a.w / (a.d + 4)).slice(0, 3);
  return { r, left, a: v.a, n: v.n, b: v.b, L, D, near, best };
}
const lossTxt = v => !SCEN[G.sid].los ? `城市 ${N(v.n)}` : `城市 ${N(v.n)}，战损${v.b < 0 ? `扣 ${N(-v.b)}` : `加 ${N(v.b)}`}`;
const fallTxt = () => SCEN[G.sid].fall && !G.full ? `苏军在第 ${N(SCEN[G.sid].fall[0])} 周或更早攻克柏林并守住一周是决定性胜利，第 ${N(SCEN[G.sid].fall[1])} 周或更早是小胜，再晚是平局。` : '';
/** 最后四周提醒：敌军会抢城，列出够得着又没有驻军的己方城市 */
const open4 = (g, s) => { if (g.left > 4) return ''; const L = g.D.filter(x => !S.combatAt(x.c.h, s).length); return `<p>最后几周敌军会全力抢占有分的城市。${L.length ? `<span class="mu">无人驻守</span>${L.map(x => `<button class="sm" data-a="goto:${x.c.h}">${x.c.n} ${N(x.w)}</button>`).join('')}` : ''}</p>`; };
/** 完整战役：攻下柏林的早晚对应的结果 */
const weekEnd = t => `<span style="white-space:nowrap">${S.iso(t + 1)}</span>`;
const campTable = () => { const [a, b] = SCEN[G.sid].ff; return `<table><thead><tr><th>什么时候攻下柏林<th class="r">结果</tr></thead><tbody>${[[`${weekEnd(a)} 之前`, '苏联大胜'], [`${weekEnd(b)} 之前`, '苏联小胜'], ['更晚，史实是 1945-05-02', '平局'], ['到最后没有攻下，但苏军离柏林不到 100 公里', '平局'], ['到最后没有攻下', '轴心小胜'], ['到最后没有攻下，战线还在 550 公里以外', '轴心大胜']].map(([x, y]) => `<tr><td>${x}<td class="r">${y}</tr>`).join('')}</tbody></table>`; };
function campBox() {
  const [a, b] = SCEN[G.sid].ff, d = campEnd().d, left = Math.max(0, G.T - G.turn + 1), n = b - G.turn, tx = G.own[M.city.berlin.h] === 1 ? '苏军已经进入柏林，守住一周战役就结束。' : n >= 0 ? `苏军在 ${N(weekEnd(b))} 之前攻下柏林是小胜（${N(weekEnd(a))} 之前是大胜），再晚是平局。` : '苏军现在攻下柏林是平局，轴心国守到最后就能取胜。';
  return `<h3 class="sec" style="margin-top:0">本局目标</h3><div class="goal"><p>还剩 ${N(left)} 周，苏军战线离柏林约 ${N(d * 25)} 公里。${tx}</p></div>`;
}
function goalBox(s = me()) {
  if (G.full && !conq()) return campBox();
  const g = goals(s); if (!g) return ''; const btn = L => L.map(x => `<button class="sm" data-a="goto:${x.c.h}">${x.c.n} ${N(x.w)}</button>`).join('');
  const lv = SCEN[G.sid].lv, nm = s ? ['', '小败', '平局', '小胜', '决定性胜利'] : ['决定性胜利', '小胜', '平局', '小败', ''];
  const bar = s ? [`低于 ${N(lv[3])} 分是决定性胜利`, `低于 ${N(lv[2])} 分是小胜`, `低于 ${N(lv[1])} 分是平局`] : [`${N(lv[0])} 分以上是决定性胜利`, `${N(lv[1])} 分是小胜`, `${N(lv[2])} 分是平局`];
  const line = g.best ? g.left > 4 ? `离终局还早，对方会反攻，关键是撑到最后：终局时 ${bar.join('，')}。` : s === 0 ? `已经是最好的结果，跌破 ${N(lv[0])} 分就会降级。` : `已经是最好的结果，轴心国到 ${N(lv[3])} 分就会降级。` : s === 0 ? `达到 ${[3, 2, 1, 0].filter(i => lv[i] > g.a).map(i => `${N(lv[i])} 分为${nm[i]}`).join('，')}。` : `压到 ${[1, 2, 3, 4].filter(i => lv[i - 1] <= g.a).map(i => `${N(lv[i - 1])} 分以下为${nm[i]}`).join('，')}。`;
  return `<h3 class="sec" style="margin-top:0">本局目标</h3><div class="goal"><p>还剩 ${N(g.left)} 周，终局时按轴心国的胜利点判定，现在是 ${N(g.a)} 分（${lossTxt(g)}）。若此刻结束：<b>${LVN[g.r]}</b>。${line}${fallTxt()}</p>${g.L.length ? `<p><span class="mu">${g.best ? '可以顺手夺回' : s === 0 || g.a ? '值得争夺' : ''}</span>${btn(g.L)}</p>` : ''}${s === 1 || g.D.length ? `<p><span class="mu">需要守住</span>${btn(g.D) || '暂无受威胁的目标'}</p>` : ''}${open4(g, s)}</div>`;
}
/** 结束本周前还没处理的急事，最多三条 */
export const urgent = () => { const L = brief().filter(x => x[0] === 3).slice(0, 3); return L.length ? `<span class="am">这些急事还没处理，点一下可以去看：</span><div class="brf" style="margin:6px 0 10px">${L.map(([p, t, x, a]) => `<span><button class="p${p}" data-a="${a || `goto:${x}`}">${esc(t)}</button></span>`).join('')}</div>` : ''; };
/** 敌方最近一次行动中发起的进攻 */
export function raids(s = me()) { const t = s === 0 ? G.turn - 1 : G.turn; return G.battles.filter(b => b.s !== s && b.t === t); }
function raidBox(s = me()) {
  const B = raids(s); if (!B.length) return ''; const lost = B.filter(b => b.win).length, L = B.slice().sort((a, b) => b.win - a.win || b.dL.men - a.dL.men).slice(0, 6);
  return `<h3 class="sec">敌方上周的进攻</h3><p style="margin:0 0 6px">共 ${N(B.length)} 次，我方守住 ${N(B.length - lost)} 次，被迫后撤 ${N(lost)} 次。</p><div class="brf">${L.map(b => `<span><button class="p${b.win ? 3 : 0}" data-a="goto:${b.h}">${esc(b.pl)}：${b.win ? '失守' : '守住'}，我方损失 ${wan(b.dL.men)}人，敌方约 ${wan(b.aL.men)}人</button><button data-a="batrep:${b.id}">战报</button></span>`).join('')}</div>`;
}
// ---------- 天气 ----------
const ZN = ['中欧', '北方', '中央', '南方', '黑海与高加索'];
function wxWin() {
  const n = Math.min(4, Math.max(1, G.T - G.turn)), day = i => { const d = S.dateOf(G.turn + i); return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`; };
  return { t: '天气预报', w: 760, h: `<p class="wxl">${WXN.map((w, i) => `<span><i class="w${i}"></i>${w}</span>`).join('')}</p>${ZN.map((z, i) => `<h3 class="sec">${z}　<span class="mu" style="font:13px var(--sans)">本周${WXN[G.wx[i]]}</span></h3>${Array.from({ length: n }, (_, k) => { const p = outlook(i, k + 1), b = p.indexOf(Math.max(...p)); return `<div class="wxr"><span>${N(day(k + 1))}</span><div class="wxb" aria-hidden="true">${p.map((x, j) => x >= .005 ? `<i class="w${j}" style="width:${x * 100}%"></i>` : '').join('')}</div><span>${WXN[b]} ${N(Math.round(p[b] * 100) + '%')}</span></div>`; }).join('')}`).join('')}<p class="mu">泥泞时摩托化部队移动消耗增至 3.1 倍，进攻战力打七二折；严寒时江河封冻，飞机几乎停飞。</p>` };
}
// ---------- 参谋要点 ----------
/** 本周最值得处理的事，每条可点击定位 */
export function brief(s = me()) {
  const o = [], es = 1 - s, F = X.fdist?.[s], own = S.divs(s), grp = L => { const g = []; for (const u of L) { const q = g.find(z => dist(z[0].h, u.h) <= 4); q ? q.push(u) : g.push([u]); } return g.sort((a, b) => b.length - a.length); };
  for (const g of grp(own.filter(u => u.iso)).slice(0, 3)) o.push([3, `${placeName(g[0].h)}附近 ${g.length} 个单位被围${Math.max(...g.map(u => u.iso)) > 2 ? '，已接近断粮' : ''}`, g[0].h, '', g.map(u => u.id)]);
  if (F && G.turn > 1) { const E = neck(s); for (const g of grp(own.filter(u => !u.iso && E[u.h] >= 7)).filter(g => g.length > 1).slice(0, 2)) { const u = g.reduce((a, b) => E[b.h] > E[a.h] ? b : a); o.push([2, `${placeName(u.h)}附近 ${g.length} 个单位后路很窄，随时可能被切断`, u.h]); } }
  for (const g of grp(S.divs(es).filter(u => u.iso && det(u.h) >= 2)).slice(0, 2)) if (g.length > 1) o.push([2, `${placeName(g[0].h)}附近的 ${g.length} 个敌军单位已被切断，可以围歼`, g[0].h]);
  const K = conq() ? keyCities(s).sort((a, b) => b[1] - a[1]) : vp().L.filter(x => x[2] === s).map(x => [x[0], x[1]]).sort((a, b) => b[1] - a[1]);
  let n = 0; for (const [c, w] of K.slice(0, 24)) if (n < 3 && G.own[c.h] === s && F && F[c.h] <= 3 && S.active(c.h)) { const d = S.combatAt(c.h, s).length; if (d < 2) { n++; o.push([d ? 1 : 3, `${c.n}距前线 ${Math.max(1, F[c.h]) * 25} 公里，${d ? '只有一个单位' : '没有部队'}驻守`, c.h]); } }
  if (s === me() && G.turn > 1) { const Z = holes(); if (Z.length) { const z = Z.find(z => z.c.length) || Z[0], c = z.c[0]; o.push([c ? 3 : 2, `防线有 ${Z.length} 处缺口，敌军机动部队可能钻进来，${c ? `威胁${c.n}` : `${placeName(z.at)}附近最要紧`}`, z.at, `risk:${z.at}`]); } }
  else { const hole = (X.front?.[s] || []).filter(h => !S.combatAt(h, s).length && !X.zoc[s][h] && nbs(h).some(j => S.combatAt(j, es).length && det(j) >= 1)); if (hole.length) o.push([2, `战线有 ${hole.length} 处无人防守的缺口与敌军相接`, hole[0]]); }
  if (s === me() && G.turn > 1) { const R = [...risks()].filter(x => peril(x[1]) > 2).sort((a, b) => b[1] - a[1]); if (R.length) o.push([2, `防线有 ${R.length} 处很危险，${placeName(R[0][0])}附近最严重`, R[0][0], `risk:${R[0][0]}`]); }
  if (s === me() && G.turn > 1 && mine()) { const n = [...chances().values()].filter(p => p >= .85).length; if (n) o.push([2, `有 ${n} 处敌军阵地，周围部队一起进攻有八成五以上把握`, -1, 'hitnext', null, 0, 1]); }
  const low = own.filter(u => !u.iso && u.sup < 25); if (low.length > 4) { const g = grp(low)[0]; o.push([1, `${low.length} 个单位严重缺补给，${placeName(g[0].h)}附近最集中`, g[0].h]); }
  const weak = own.filter(u => S.pct(u) < .35 && u.st === 0 && F && F[u.h] <= 1); if (weak.length > 2) o.push([1, `${weak.length} 个一线单位满员不到三成五，宜后撤整补`, weak[0].h]);
  if (s === me() && !G.over) { const L = strays(s, u => may(u, V.who())); if (L.length >= 5) o.push([1, `${L.length} 个单位离上级太远，或者上级指挥的单位过多，建议改隶`, L[0][0].h, '', null, L.length]); }
  if (s === me() && !G.over && G.turn < G.T) { const N = [0, 0, 0, 0, 0]; for (const h of F ? X.front[s] : []) N[M.zone[h]]++; const z = N.map((n, i) => [n, i, outlook(i)[2]]).filter(x => x[0] > 8 && G.wx[x[1]] !== 2 && x[2] >= .5).sort((a, b) => b[0] - a[0])[0]; if (z) o.push([2, `${ZN[z[1]]}地区下周有${Math.round(z[2] * 10)}成可能转为泥泞，摩托化部队要抓紧行动`, -1, 'win:wx']); }
  const sea = exposed(s); if (sea.length) o.push([1, `${sea[0].n}${sea.length > 1 ? `等 ${sea.length} 座海边城市` : ''}没有守军，敌军可能从海上登陆`, sea[0].h]);
  const P = G.pool[s], ap = Math.floor(P.ap), go = leaving(s).filter(x => x.t <= G.turn + 2); if (go.length) o.push([1, `${go[0].n}${go.length > 1 ? `等 ${go.length} 支部队` : ''}${go[0].t <= G.turn + 1 ? '下周' : '两周后'}调离东线，注意接防`, -1, 'win:rein']);
  if (P.foc && mobOn() && G.turn > 1) { const q = needs(s), [k, v] = Object.entries(q).sort((a, b) => b[1] - a[1])[0]; if (v >= .15 && k !== P.foc && v > (q[P.foc] || 0) + .1) o.push([1, `${NEED[k](P)}，动员重点现在是${P.foc === 'bal' ? '均衡' : FOC[P.foc].n}`, -1, 'win:prod']); }
  const tkb = G.box ? null : BUILD[s].filter(b => S.inYm(b[2], b[3]) && stocked(s, b[0]) && buildCost(s, b[0], b[1]) <= ap && G.pool[s].men > TOE[b[0]].men * 2).sort((a, b) => TOE[b[0]].tk - TOE[a[0]].tk)[0];
  if (tkb) o.push([ap >= 250 ? 1 : 0, `仓库里的战车够装备一支${TOE[tkb[0]].n}，组建只要 ${buildCost(s, tkb[0], tkb[1])} 行政点（现有 ${ap}）`, -1, 'win:rein']);
  else if (ap >= 60) { const th = offers(s).some(x => x.open && x.left > 0 && x.ap <= ap); o.push([ap >= 250 ? 1 : 0, ap >= 250 ? `行政点有 ${ap}，超过 300 就会浪费${th ? `，可以从${FROM[s]}抽调部队` : ''}` : `有 ${ap} 行政点未使用，可以${th ? `从${FROM[s]}抽调、` : ''}换将或组建部队`, -1, 'win:rein']); }
  const adm = x => x[6] || /^win:(rein|prod)/.test(x[3] || ''), by = L => L.sort((a, b) => b[0] - a[0]); return [...by(o.filter(x => !adm(x))).slice(0, 7), ...by(o.filter(adm)).slice(0, 2)]; // 后方事务单独留位置，免得被前线消息挤掉
}
// ---------- 参谋部执行结果 ----------
/** 执行前的底数 */
export const snap = () => { const s = V.me; return { b: new Set(G.battles.filter(b => b.t === G.turn).map(b => b.id)), c: new Map(M.cities.map(c => [c.id, G.own[c.h]])), iso: new Set(S.divs(1 - s).filter(u => u.iso).map(u => u.id)) }; };
export function did(p, t) {
  const s = V.me, B = G.battles.filter(b => b.t === G.turn && b.s === s && !p.b.has(b.id)), win = B.filter(b => b.win).length, sum = k => B.reduce((a, b) => a + b[k].men, 0);
  const C = M.cities.filter(c => p.c.get(c.id) !== s && G.own[c.h] === s && S.active(c.h) && (c.vp >= 2 || c.pop >= 1)).sort((a, b) => b.vp - a.vp), I = S.divs(1 - s).filter(u => u.iso && !p.iso.has(u.id) && det(u.h) >= 1), O = S.divs(s).filter(u => u.iso);
  const W0 = B.slice().sort((a, b) => a.win - b.win || b.aL.men - a.aL.men).slice(0, 4), g = (n, L, k) => L.length ? `<p><span class="${k}">${n}</span>　${L}</p>` : '', btn = (h, x) => `<button class="sm" data-a="goto:${h}">${esc(x)}</button>`;
  open('did', () => ({ t, w: 640, h: `${kv([['发起进攻', B.length], ['攻克', win], ['我方损失', B.length ? wan(sum('aL')) : '无', 'bad'], ['敌方损失约', B.length ? wan(sum('dL')) : '无', 'ok']])}${g('占领', C.slice(0, 8).map(c => btn(c.h, c.n)).join(' '), 'ok')}${g(`新切断敌军 ${I.length} 个单位`, I.length ? btn(I[0].h, '查看') : '', 'ok')}${g(`我方还有 ${O.length} 个单位被围`, O.length ? btn(O[0].h, '查看') : '', 'bad')}
  ${B.length ? `<h3 class="sec">最值得看的战斗</h3><div class="brf">${W0.map(b => `<span><button class="p${b.win ? 1 : 3}" data-a="goto:${b.h}">${esc(b.pl)}：${b.win ? '攻克' : '没有攻下'}，我方损失 ${wan(b.aL.men)}人</button><button data-a="batrep:${b.id}">战报</button></span>`).join('')}</div>` : '<p class="mu">没有发起进攻，部队只作了调动和布防。</p>'}`, f: '<button data-a="end">结束本周</button><button class="pri" data-a="close">检查部署</button>' }));
}
// ---------- 战略抉择 ----------
const fxs = F => F.length ? F.map(f => { const [t, ok] = fxText(f); return `<span class="${ok ? 'ok' : 'bad'}">${t}</span>`; }).join('') : '<span class="mu">维持原计划，没有额外影响</span>';
const left = c => { const n = daysLeft(c); return n > 1 ? `${n} 周内决定` : '本周必须决定'; };
/** 周报里的提醒 */
function choiceBox(s = me()) {
  if (G.over || s !== V.me) return ''; const L = pending(s); return L.map(c => `<div class="goal"><p><b>等你决定：${c.n}</b>　<span class="mu">${left(c)}，逾期由参谋部按史实办理</span></p><p>${c.d}</p><p style="margin-bottom:0"><button class="pri" data-a="win:choice">查看选项</button></p></div>`).join('');
}
function choice() {
  const s = me(), Q = pending(s), D0 = (G.ch?.d || []).filter(d => d.s === s).reverse(), A = (G.ch?.m || []).filter(x => x.s === s && x.to > G.turn), dis = V.busy || G.over || G.side !== V.me || s !== V.me ? 'disabled' : '';
  const card = c => `<h3 class="sec" style="margin-top:0">${c.n}　<span class="mu" style="font:13px var(--sans)">${left(c)}，定了就不能更改</span></h3><p>${c.d}</p><div class="chs">${c.o.map((o, i) => `<div><b>${o.n}${o.hist ? ' <small class="mu">史实</small>' : ''}</b><p>${o.d}</p><p class="fx">${fxs(o.fx)}</p><button data-a="choose:${c.k}:${i}" ${dis}>选这个</button></div>`).join('')}</div>`;
  return { t: '战略抉择', w: 900, h: `${Q.map(card).join('') || `<p class="mu">${G.box ? '局部剧本里没有战略抉择。' : '现在没有需要决定的事。战争的关键时刻会在周报里提出来。'}</p>`}
  ${A.length ? `<h3 class="sec">正在生效</h3><p class="fx">${A.map(x => { const [t, ok] = fxText(['mod', x.k, x.v, x.to - G.turn]); return `<span class="${ok ? 'ok' : 'bad'}">${t.replace('，', '，还剩 ')}</span>`; }).join('')}</p>` : ''}
  ${D0.length ? `<h3 class="sec">以往的决定</h3><table>${D0.map(d => { const c = byKey(d.k); return `<tr><td class="n" style="white-space:nowrap">${S.iso(d.t)}<td>${c.n}<td><b>${c.o[d.i].n}</b>${d.i === histOf(c) ? ' <span class="mu">史实</span>' : ''}${d.au === 1 ? ' <span class="mu">逾期代定</span>' : ''}</tr>`; }).join('')}</table>` : ''}` };
}
// ---------- 周报 ----------
function rep() {
  const s = me(), R = G.rpt?.[s] || {}, h = G.hist, a = h.at(-1), b = h.at(-2), k = s ? 'b' : 'a', o = s ? 'a' : 'b'; const P = G.pool[s]; const L = G.log.filter(l => l.t >= G.turn - 1 && logVis(l)).slice(-80).reverse();
  const tb = st.rep || 'key', nr = raids(s).length, foot = `${replayBtn()}<button class="pri" data-a="close">开始部署</button>`, bar3 = tabs('rep', [['key', '要点'], ['foe', `敌方进攻 ${nr}`], ['log', '后勤与大事']], tb), title = `${D(S.dateOf(G.turn))}　周报`;
  if (tb === 'foe') return { t: title, w: 860, h: bar3 + (raidBox(s) || '<p class="mu">上周敌方没有进攻。</p>'), f: foot };
  const loss = (x, k) => x ? x[k].loss : 0; const w = R.L0 ? [s, 1 - s].map(i => R.L1[i] - R.L0[i]) : [loss(a, k) - loss(b, k), loss(a, o) - loss(b, o)]; const cur = S.divs(s);
  if (tb === 'key') return { t: title, w: 860, h: `${bar3}${kv([['在编师旅', cur.length], ['兵力', wan(cur.reduce((x, u) => x + S.men(u), 0))], ['坦克', nf(cur.reduce((x, u) => x + S.tanks(u), 0))], ['飞机', nf(G.air.filter(x => x.s === s).reduce((x, y) => x + total(y), 0))], ['上周损失', w[0] > 0 ? wan(w[0]) : '无', 'bad'], ['敌方损失约', w[1] > 0 ? wan(w[1] * (G.fow ? 1.1 : 1)) : '无', 'ok']])}
  ${conq() && G.ev.w ? `<div class="two" style="margin-bottom:12px">${[0, 1].map(z => { const p = h.at(-2)?.w?.[z], d = p == null ? 0 : Math.round(G.ev.w[z]) - p; return `<div class="${z ? 'so' : 'ax'}"><b>${S.sname[z]}战争意志 ${N(Math.round(G.ev.w[z]))}</b>${d ? ` <span class="${d < 0 ? 'bad' : 'ok'}">${d > 0 ? '+' : ''}${d}</span>` : ''}<div class="wbar s${z}"><i style="width:${G.ev.w[z]}%"></i><em style="left:${FALL}%"></em></div></div>`; }).join('')}</div>` : ''}
  ${choiceBox()}${goalBox()}${(B => B.length ? `<h3 class="sec" style="margin-top:0">参谋要点</h3><div class="brf">${B.map(([p, t, x, a, out, far]) => `<span><button class="p${p}" data-a="${a || `goto:${x}`}">${esc(t)}</button>${out ? `<button class="pri" data-a="breakout:${out.join(':')}">合力突围</button>` : ''}${far ? '<button data-a="tidy">就近改隶</button>' : ''}</span>`).join('')}</div>` : '')(brief())}`, f: foot };
  return { t: title, w: 860, h: `${bar3}
  <div class="two"><div><h3 class="sec" style="margin-top:0">后勤</h3><table><tbody>
  <tr><td>送达补给<td class="r n">${R.sup ? pc(R.sup.del / Math.max(1, R.sup.dem)) : '满额'}</tr><tr><td>补给不足的部队<td class="r n ${R.sup?.low ? 'bad' : ''}">${R.sup?.low || 0}</tr><tr><td>被围的部队<td class="r n ${R.sup?.iso ? 'bad' : ''}">${cur.filter(u => u.iso).length}</tr><tr><td>修复铁路<td class="r n">${(R.rail || 0) * 25} 公里</tr><tr><td>补充兵员<td class="r n">${wan(R.rep?.men || 0)}</tr><tr><td>人力储备<td class="r n">${wan(P.men)}</tr></tbody></table></div>
  <div><h3 class="sec" style="margin-top:0">天气</h3><table><tbody>${ZN.map((z, i) => `<tr><td>${z}<td class="r">${WXN[G.wx[i]]}</tr>`).join('')}</tbody></table><button class="sm" data-a="win:wx" style="margin-top:8px">看天气预报</button></div></div>
  ${(H => H.length ? `<h3 class="sec">史实同期</h3><p>${[0, 1].map(z => [z, H.filter(x => x.s === z).map(x => x.c.n)]).filter(x => x[1].length).map(([z, L]) => `<b class="${z ? 'so' : 'ax'}">${S.sname[z]}</b>占领${L.join('、')}。`).join('')}</p>` : '')(events(G.turn - 1, G.turn - 1))}<h3 class="sec">大事记</h3><div class="logbox" style="padding:0">${L.map(l => `<p class="l${l.s}" ${l.h >= 0 ? `role="button" tabindex="0" data-a="goto:${l.h}"` : ''}>${esc(l.m)}</p>`).join('') || '<p class="mu">上周平静。</p>'}</div>`, f: foot };
}
// ---------- 部队总表 ----------
const flt = { all: ['全部', () => 1], arm: ['装甲机械化', u => ['arm', 'mech', 'mot'].includes(TOE[u.t].sym)], inf: ['步兵', u => ['inf', 'lt', 'mtn', 'abn', 'sec'].includes(TOE[u.t].sym)], idle: ['未行动', u => !u.moved && u.mp >= 4], low: ['缺补给', u => u.sup < 35], iso: ['被围', u => u.iso], weak: ['满员低于一半', u => S.pct(u) < .5], ref: ['整补中', u => u.st === 1], mar: ['行军中', u => u.mt != null], hold: ['待命', u => u.hd] };
const ug = (u, k) => ({ n: u.n, a: S.cv(u, 'a'), d: S.cv(u, 'd'), p: S.pct(u), m: S.men(u), t: S.tanks(u), mp: u.mp, sup: u.sup, fat: u.fat, mor: u.mor, exp: u.exp, h: X.fdist?.[me()]?.[u.h] ?? 0 })[k];
function unit() {
  const f = st.unit || 'all', A = S.divs(me()), L = sorted('u', A.filter(flt[f][1]), ug, 'a'), T = L.slice(0, 420);
  const row = u => `<tr data-a="gounit:${u.id}"><td style="width:38px">${badge(u, 28)}<td>${esc(u.n)}${u.iso ? ' <span class="bad">被围</span>' : ''}${u.st ? ` <span class="am">${STN[u.st]}</span>` : ''}${[S.cv(u, 'a').toFixed(1), S.cv(u, 'd').toFixed(1), pc(S.pct(u)), nf(S.men(u)), nf(S.tanks(u)), Math.floor(u.mp)].map(x => `<td class="r n">${x}`).join('')}<td class="r n" style="color:${col(u.sup)}">${Math.round(u.sup)}<td class="r n">${Math.round(u.fat)}<td class="r n">${Math.round(u.mor)}<td class="r n">${Math.round(u.exp)}<td class="r n">${(X.fdist?.[me()]?.[u.h] ?? 0) * 25}</tr>`;
  return { t: `部队总表　<span class="mu" style="font:14px var(--sans)">${L.length} 个单位</span>`, w: 1080, h: `${tabs('unit', Object.entries(flt).map(([k, v]) => [k, `${v[0]} ${A.filter(v[1]).length}`]), f)}<table class="wide pin2">${th('u', [[0, ''], ['n', '番号'], ['a', '攻', 1], ['d', '防', 1], ['p', '满员', 1], ['m', '兵力', 1], ['t', '坦克', 1], ['mp', '机动', 1], ['sup', '补给', 1], ['fat', '疲劳', 1], ['mor', '士气', 1], ['exp', '经验', 1], ['h', '离前线', 1]])}<tbody>${T.slice(0, 40).map(row).join('')}<!--more--></tbody></table>`, more: T.slice(40).map(u => () => row(u)) };
}
// ---------- 战斗序列 ----------
function oob() {
  const s = me(), kids = new Map(); for (const u of G.u) if (u.s === s && !u.dead) (kids.get(u.hq) || kids.set(u.hq, []).get(u.hq)).push(u);
  const sum = q => { let n = 0, v = 0, m = 0; for (const u of kids.get(q.id) || []) { if (u.t === 'hq') { const r = sum(u); n += r[0]; v += r[1]; m += r[2]; } else if (u.h >= 0) { n++; v += S.cv(u); m += S.men(u); } } return [n, v, m]; };
  const node = (u, dep) => { if (u.t !== 'hq') return `<div class="lf" role="button" tabindex="0" data-a="gounit:${u.id}">${badge(u, 22)}<span>${esc(u.n)}</span><span class="r n">${S.cv(u, 'a').toFixed(1)} / ${S.cv(u, 'd').toFixed(1)}</span></div>`; const [n, v, m] = sum(u), l = S.leaderOf(u); return `<details ${dep < 2 ? 'open' : ''}><summary>${badge(u, 24)}<b>${esc(u.n)}</b><span class="mu">${esc(l?.n || '')}</span><span class="r n">${n} 师旅　${wan(m)}人　战力 ${Math.round(v)}</span><button class="sm" data-a="dossier:${u.id}">详情</button></summary>${(kids.get(u.id) || []).sort((a, b) => (a.t === 'hq') - (b.t === 'hq') || b.lv - a.lv).map(x => node(x, dep + 1)).join('')}</details>`; };
  const top = G.u.filter(u => u.s === s && !u.dead && u.t === 'hq' && !S.hqOf(u)).sort((a, b) => b.lv - a.lv), orphan = (kids.get(0) || []).filter(u => u.t !== 'hq');
  return { t: '战斗序列', w: 860, h: `<div class="tree">${top.map(u => node(u, 0)).join('')}${orphan.length ? `<details><summary><b>无隶属部队</b><span class="r n">${orphan.length}</span></summary>${orphan.map(u => node(u, 9)).join('')}</details>` : ''}</div>` };
}
// ---------- 后勤 ----------
const SWHY = { r: ['铁路货运已经用满，补给站分不到足够的物资', '把次要方向的补给站调成“低”，让主攻方向优先'], q: ['部队过于集中，附近补给站的吞吐量不够', '把最挤的补给站扩建，或者把部队分散到几个补给站附近'], d: ['不少部队离补给站太远', '让铁道部队朝主攻方向抢修铁路，或者停下来等补给跟上'], t: ['卡车不够', '部队离补给站越近，占用的卡车越少。也可以在“生产”窗口把动员重点放在卡车上'], a: ['开局的高级设置降低了补给', '这是这一局的规则，单人对局可以在“系统”里调整'], w: ['天气拖慢了运输', '天气好转后会恢复，坏天气里少安排进攻'] };
/** 上周送不够的主要原因和办法 */
function supWhy(R) {
  if (!R?.why) return ''; const L = Object.entries(R.why), t = L.reduce((a, x) => a + x[1], 0); if (t < R.dem * .15) return '<p>上周补给基本送到了位。</p>';
  return L.map(([k, v]) => [k, v / t]).filter(x => x[1] >= .2).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v], i) => `<p style="margin:6px 0">${i ? '其次是' : '补给不足主要是因为'}${SWHY[k][0]}（占缺口的 ${N(pc(v))}）。<span class="mu">${SWHY[k][1]}。</span></p>`).join('');
}
/** 防线工程：把相邻的在修格子合成一段列出 */
function digBox(s) {
  const Q = digs(s), left = new Set(Object.keys(Q).map(Number)), R = []; for (const a of left) { const L = [a]; left.delete(a); for (const x of L) for (const j of S.nb(x)) if (left.has(j)) { left.delete(j); L.push(j); } R.push(L); } const n = Object.keys(Q).length;
  return `<div class="row" style="margin:4px 0 10px;flex-wrap:wrap"><button class="pri" data-a="digmode:">在地图上划一段防线</button>${n ? `<button data-a="undig:all">全部停工</button>` : ''}<span class="mu">在修 ${N(n)} 格，最多 ${DNUM} 格。每格 ${DIG} 行政点，现有 ${N(Math.floor(G.pool[s].ap))} 点</span></div>${R.length ? `<table class="wide"><thead><tr><th>位置<th class="r">格数<th class="r">还要几周<th class="r">离前线</tr></thead><tbody>${R.sort((a, b) => b.length - a.length).map(L => `<tr><td><button class="sm" data-a="goto:${L[0]}">${esc(placeName(L[0]))}</button><td class="r n">${L.length}<td class="r n">${Math.max(...L.map(digLeft))}<td class="r n">${Math.min(...L.map(h => X.fdist?.[s]?.[h] ?? 0)) * 25}</tr>`).join('')}</tbody></table>` : '<p class="mu">现在没有在修的防线。提前在江河、森林和城市一线修好 2 级工事，前线守不住时部队退到那里就能站住脚。</p>'}`;
}
function sup() {
  const s = me(), P = G.pool[s], R = G.rpt?.[s]?.sup, k = st.sup || 'dep'; let h = kv([['铁路货运（吨/周）', nf(P.freight || 0)], ['其中已使用', P.freight ? pc(P.freightUse / P.freight) : '0%'], ['卡车', wan(P.trucks)], ['卡车保障率', pc(P.truckF ?? 1), (P.truckF ?? 1) < .7 ? 'bad' : ''], ['送达率', R ? pc(R.del / Math.max(1, R.dem)) : '满额']]) + supWhy(R) + tabs('sup', [['dep', '补给站'], ['rr', '铁道部队'], ['dig', '防线工程']], k);
  if (k === 'dep') { const L = sorted('d', Object.entries(G.dep[s]).map(([h, q]) => ({ h: +h, ...q })), (q, k) => k === 'n' ? placeName(q.h) : k === 'fd' ? X.fdist?.[s]?.[q.h] ?? 999 : q[k] || 0, 'dem'); h += `<table class="wide">${th('d', [['n', '位置'], ['st', '库存', 1], ['in', '到货', 1], ['dem', '需求', 1], ['rd', '铁路里程', 1], ['fd', '离前线', 1], ['p', '优先级'], ['x', '扩建']])}<tbody>${L.map(q => `<tr><td><button class="sm" data-a="goto:${q.h}">${esc(placeName(q.h))}</button><td class="r n">${nf(q.st)}<td class="r n">${nf(q.in || 0)}<td class="r n ${q.dem > (q.in || 0) + q.st ? 'bad' : ''}">${nf(q.dem || 0)}<td class="r n">${q.rd === -2 ? '<span class="bad">断绝</span>' : q.rd < 0 ? '海运' : Math.round(q.rd) * 25}<td class="r n">${(X.fdist?.[s]?.[q.h] ?? 0) * 25}<td><span class="row" style="gap:2px;flex-wrap:nowrap">${priBtns(q, q.h)}</span><td style="white-space:nowrap">${q.x ? `<b>${q.x}</b> 级　` : ''}${q.rd < 0 || q.xt || q.dem > depotCap(q.h, s, q.rd) * .8 ? expBtn(q, q.h, s) : '<span class="mu">够用</span>'}</tr>`).join('')}</tbody></table>`; }
  else if (k === 'dig') h += digBox(s);
  else h += `<table class="wide"><thead><tr><th>部队<th class="r">每周能力<th>当前目标<th class="r">上周修复<th></tr></thead>${G.rr.map((r, i) => r.s !== s ? '' : `<tr><td>${esc(r.n)}<td class="r n">${r.p * 25} 公里<td>${r.to >= 0 && r.to != null ? `<button class="sm" data-a="goto:${r.to}">${esc(placeName(r.to))}</button>` : '自行选择'}<td class="r n">${(r.done || 0) * 25} 公里<td class="r"><button class="sm" data-a="rrset:${i}">在地图上指定</button> <button class="sm" data-a="rrauto:${i}">自动</button></tr>`).join('')}</table><p class="mu">此外，每周还有零散的抢修队在铁路网边缘作业。</p>`;
  return { t: '后勤', w: 960, h };
}
// ---------- 空军 ----------
function air() {
  const L = G.air.filter(a => a.s === me()), P = G.pool[me()], AR = armies(me()); const rd = a => a.w.reduce((x, w) => x + w.n - w.dam, 0), role = (a, r) => a.w.filter(w => r.includes(AIR[w.m].role)).reduce((x, w) => x + w.n, 0);
  return { t: '空军', w: 1020, h: `${kv([['飞机总数', nf(L.reduce((x, a) => x + total(a), 0))], ['可出动', nf(L.reduce((x, a) => x + rd(a), 0))], ['战斗机', nf(L.reduce((x, a) => x + role(a, 'f'), 0))], ['轰炸与攻击机', nf(L.reduce((x, a) => x + role(a, 'bt'), 0))], ['累计损失', nf(G.loss[me()].air), 'bad']])}<div class="row" style="margin-bottom:8px"><button data-a="airall:1">全部委托参谋部</button><button data-a="airall:0">全部亲自指挥</button></div><p class="mu" style="margin:0 0 8px">展开一支航空队，可以指定它专门支援某个集团军。要每周轰炸同一个地区，点“下达任务”，打开“每周重复”再选目标。</p>
  ${L.map(a => { const l = X.lead.get(a.ld); return `<details class="tree" ${st.air === a.id ? 'open' : ''} style="border-top:1px solid #2f3428;padding:7px 0"><summary style="flex-wrap:wrap"><b style="min-width:150px">${esc(a.n)}</b><span class="mu">${esc(l?.n || '')}　${esc(placeName(a.h))}${a.dir ? `　<span class="am">${esc(dirText(a))}</span>` : ''}</span><span class="r n">${total(a)} 架　可用 ${rd(a)}</span><label class="row"><input type="checkbox" data-c="airopt:${a.id}:auto" ${a.auto ? 'checked' : ''}>委托</label><label class="row"><input type="checkbox" data-c="airopt:${a.id}:gs" ${a.gs ? 'checked' : ''}>对地支援</label><button class="sm" data-a="airgo:${a.id}">下达任务</button></summary><div class="row" style="margin:6px 0;flex-wrap:wrap"><span class="mu">长期任务</span><select data-c="airarmy:${a.id}"><option value="">${a.dir && a.dir.k !== 'army' ? esc(dirText(a)) : '由参谋部安排'}</option>${AR.map(q => `<option value="${q.id}" ${a.dir?.id === q.id ? 'selected' : ''}>支援${esc(q.n)}</option>`).join('')}</select>${a.dir ? `<button class="sm" data-a="airfree:${a.id}">取消</button>` : ''}</div><table><thead><tr><th>机型<th>用途<th class="r">架数<th class="r">待修<th class="r">经验<th class="r">疲劳</tr></thead>${a.w.map(w => `<tr><td>${AIR[w.m].n}<td>${ROLEN[AIR[w.m].role]}<td class="r n">${w.n}<td class="r n">${w.dam}<td class="r n">${Math.round(w.exp)}<td class="r n" style="color:${col(100 - w.fat * 1.3)}">${Math.round(w.fat)}</tr>`).join('')}</table></details>`; }).join('')}
  <h3 class="sec">备用飞机</h3><p class="mu">${Object.entries(P.air).filter(x => x[1] >= 1).map(([m, n]) => `${AIR[m].n} ${nf(n)}`).join('，') || '没有备用飞机'}</p><p class="mu">备用飞机每周自动补给各航空队，充足时增建机群；积压过多的会转给训练部队。</p>` };
}
// ---------- 生产 ----------
const NEED = { truck: P => `卡车只能满足 ${pc(P.truckF ?? 1)} 的需要`, rail: P => `铁路运力不足，少送了 ${pc(P.railGap || 0)} 的补给`, men: P => P.men < (P.menW || 0) * 1.5 ? '人力储备快用完了' : '军备储备快用完了', tk: () => '战车库存补不上前线的缺口', air: () => '备用飞机补不上航空队的缺口' };
/** 动员重点：现状、选择和代价 */
function focus(s, P) {
  const W = P.mob || {}, k = P.foc || '', o = needs(s), top = Object.keys(o).filter(x => o[x] >= .06).sort((a, b) => o[b] - o[a]).slice(0, 2), sg = m => (m = Math.round(m * 100 - 100), m > 0 ? `<span class="ok">+${m}%</span>` : m < 0 ? `<span class="bad">−${-m}%</span>` : '不变');
  const B = (v, n) => `<button class="${k === v ? 'on' : ''}" data-a="focus:${v}">${n}</button>`, F = FOC[P.mobK], full = P.mobK && (W[P.mobK] || 0) >= 1;
  return `<h3 class="sec">动员重点</h3><div class="row focus" style="gap:5px">${B('', '参谋部决定')}${Object.entries(FOC).map(([x, f]) => B(x, f.n)).join('')}${B('bal', '均衡')}</div>
  <p style="margin:8px 0 4px">${k ? '' : F ? `参谋部现在的重点是${F.n}。` : '参谋部现在保持均衡。'}${top.length ? `眼下${top.map(x => NEED[x](P)).join('，')}。` : '眼下没有明显的短缺。'}${F && !full ? W[P.mobK] ? `工厂和劳力正在转移，已完成 ${pc(W[P.mobK])}。` : '下周开始转移。' : ''}</p>
  ${Object.keys(W).length ? `<p class="mu" style="margin:0">本周与均衡时相比：${Object.keys(FOC).map(x => `<span style="white-space:nowrap">${FOC[x].n} ${sg(mobMul(s, x) / S.adj(s, x === 'rail' ? 'sup' : x === 'men' ? 'men' : 'ind'))}</span>`).join('　')}</p>` : ''}<p class="mu" style="margin:2px 0 0">${F ? `全力生产${F.n}时，${F.d}增加 ${pc(F.up)}，其他方向减少 3% 到 25%。` : ''}转移大约要八周。</p>`;
}
/** 库存战车能装备哪些新部队 */
function spare(s) { const L = G.box ? [] : BUILD[s].filter(b => S.inYm(b[2], b[3]) && stocked(s, b[0])); return L.length ? `<p class="mu">库存够装备${L.slice(0, 3).map(b => TOE[b[0]].n).join('、')}${L.length > 3 ? '等' : ''}，现在组建行政点打七五折。<button class="sm" data-a="win:rein">去组建</button></p>` : ''; }
function prod() {
  const s = me(), P = G.pool[s], R = prodRates(s); const E = [...new Set([...Object.keys(R), ...Object.keys(P.eq).filter(e => P.eq[e] >= 1)])];
  let h = kv([['人力储备', wan(P.men)], ['本周新增人力', wan(P.menW || 0)], ['军备储备', wan(P.arm)], ['本周新增军备', wan(P.armW || 0)], ['住院伤员', wan(P.hosp)], ['工业完好', pc(indCap(s))], ['人口控制', pc(popCap(s))], ...(G.box ? [] : [['石油保障', pc(oil(s)), oil(s) < .85 ? 'bad' : ''], ['缴获工业', nf(captured(s))]])]);
  if (mobOn()) h += focus(s, P); if (G.ch?.m.some(x => x.s === s && x.to > G.turn)) h += '<p style="margin:8px 0 0"><button class="sm" data-a="win:choice">战略抉择正在影响产量和运力</button></p>';
  h += `<div class="two"><div><h3 class="sec">战车与专用装备</h3><table><thead><tr><th>型号<th class="r">每周<th class="r">库存</tr></thead>${E.sort((a, b) => (R[b] || 0) - (R[a] || 0)).map(e => `<tr><td>${EQ[e].n}<td class="r n">${(R[e] || 0) >= 1 ? nf(R[e]) : '停产'}<td class="r n">${nf(P.eq[e] || 0)}</tr>`).join('')}</table>${spare(s)}</div><div><h3 class="sec">工业城市</h3><table><thead><tr><th>城市<th class="r">工业<th class="r">损毁${s && !G.box ? '<th class="r">已疏散<th>' : ''}</tr></thead>${M.cities.filter(c => c.ind && (M.cty[c.h] === 'S') === !!s && S.active(c.h)).sort((a, b) => b.ind - a.ind).map(c => { const q = G.city[c.id], o = G.own[c.h] === s; return `<tr><td><button class="sm" data-a="goto:${c.h}">${c.n}</button>${o ? '' : ' <span class="bad">失守</span>'}<td class="r n">${c.ind}<td class="r n">${Math.round(q.d)}%${s && !G.box ? `<td class="r n">${Math.round(q.ev || 0)}%<td>${o && (q.ev || 0) < 100 && S.ym() < '4301' ? `<button class="sm" data-a="evac:${c.id}" ${q.evT === G.turn ? 'disabled' : ''}>疏散</button>` : ''}` : ''}</tr>`; }).join('')}</table></div></div>`;
  return { t: '生产与人力', w: 960, h, f: dutyBtn() };
}
// ---------- 增援与组建 ----------
function theater(s, P) {
  const O = offers(s).filter(o => o.left > 0 || o.open), L = leaving(s), F = FROM[s], w = O.find(o => o.back)?.back;
  return `${O.length ? `<h3 class="sec">从${F}抽调</h3><table><thead><tr><th>部队<th class="r">还可抽调<th class="r">行政点<th></tr></thead>${O.map(o => `<tr><td>${o.t}<td class="r n">${o.left}<td class="r n">${o.ap}<td class="r"><button class="sm" data-a="call:${o.k}" ${!o.open || !o.left || P.ap < o.ap ? 'disabled' : ''}>抽调</button></tr>`).join('')}</table><p class="mu">四周后到达，接近满员，也比新组建的部队有经验。${s ? '远东部队不必归还，但抽走一支就少一支。' : `到达 ${w || 26} 周后要归还西线。活着回去以后可以再次抽调，损失掉的就没有了。`}</p>` : ''}
  ${L.length ? `<h3 class="sec">预定调离东线</h3><table>${L.map(x => `<tr><td class="n" style="white-space:nowrap">${S.iso(x.t)}<td>${x.u ? `<button class="sm" data-a="gounit:${x.u.id}">${esc(x.n)}</button>` : esc(x.n)}${x.home ? ' <span class="mu">归还</span>' : ''}<td class="r"><button class="sm" data-a="delay:${x.key}" ${x.d >= MAXD || P.ap < delayCost(x) ? 'disabled' : ''}>${x.d >= MAXD ? '不能再推迟' : `推迟 ${DELAY} 周（${delayCost(x)} 点）`}</button></tr>`).join('')}</table>` : ''}`;
}
function rein() {
  const s = me(), P = G.pool[s], y = S.ym(); const L = G.rein.filter(r => r.s === s).sort((a, b) => a.t - b.t), by = new Map(); const nm = r => { if (r.n) return r.n; try { return S.parseTok(r.k, r.s, new Set(), S.ym(r.t)).n; } catch { return r.k; } };
  for (const r of L) (by.get(r.t) || by.set(r.t, []).get(r.t)).push(r.k?.includes('*') ? S.parseTok(r.k, r.s, new Set(), S.ym(r.t)).n.replace(/第\d+/, '新编') : nm(r));
  const B = BUILD[s].filter(b => S.inYm(b[2], b[3], y));
  return { t: '增援与组建', w: 900, h: `${G.box ? `<p class="mu">${conq() ? '局部剧本的征服模式会持续获得少量补充部队，但不能自行组建。' : '局部剧本没有增援，也不能组建新部队。'}</p>` : `<h3 class="sec" style="margin-top:0">组建新部队　<span class="mu" style="font:13px var(--sans)">现有 ${N(Math.floor(P.ap))} 行政点，三周后到达，需要时间整补</span></h3><table><thead><tr><th>编制<th>兵种<th class="r">编制人数<th class="r">行政点<th></tr></thead>${B.map(b => { const c = buildCost(s, b[0], b[1]); return `<tr><td>${TOE[b[0]].n}${stocked(s, b[0]) ? ' <span class="ok" style="white-space:nowrap">战车现成</span>' : flush(s, b[0]) ? ' <span class="ok" style="white-space:nowrap">兵员充足</span>' : ''}<td class="mu">${SY[TOE[b[0]].sym]}<td class="r n">${nf(TOE[b[0]].men)}<td class="r n ${c < b[1] ? 'ok' : ''}">${c}<td class="r"><button class="sm" data-a="build:${b[0]}" ${P.ap < c ? 'disabled' : ''}>组建</button></tr>`; }).join('')}</table>${B.some(b => stocked(s, b[0])) ? '<p class="mu">标着“战车现成”的编制，库存里的坦克和自行火炮够直接装备：行政点打七五折，到达时战车满编，只需补充人员。</p>' : ''}${B.some(b => flush(s, b[0])) ? `<p class="mu">储备兵员超过 ${N(MANY / 1e4)} 万，步兵师旅的组建行政点打六折。</p>` : ''}${theater(s, P)}
  <h3 class="sec">预定到达</h3><table>${[...by].slice(0, 40).map(([t, l]) => `<tr><td class="n" style="white-space:nowrap;vertical-align:top">${S.iso(t)}<td>${l.map(esc).join('、')}</tr>`).join('') || '<tr><td class="mu">没有预定的增援。</tr>'}</table>`}`, f: dutyBtn() };
}
// ---------- 损失 ----------
function loss() {
  const s = me(), k = st.loss || 'sum', L = G.loss, H = G.hist; let h = tabs('loss', [['sum', '总账'], ['eq', '装备明细'], ['cur', '兵力曲线']], k); const est = (x, i) => i === s || !G.fow ? nf(x) : '约 ' + wan(x);
  if (k === 'sum') h += `<table><thead><tr><th><th class="r"><span class="ax">轴心国</span><th class="r"><span class="so">苏联</span></tr></thead>${[['人员损失', 'men'], ['其中被俘失踪', 'cap'], ['坦克与自行火炮', 'tk'], ['火炮', 'gun'], ['飞机', 'air'], ['覆灭的师旅', 'div']].map(([n, q]) => `<tr><td>${n}${[0, 1].map(i => `<td class="r n" style="font-size:18px">${est(L[i][q], i)}`).join('')}</tr>`).join('')}<tr><td>进攻次数与获胜${[0, 1].map(i => { const b = G.stats['b' + i] || [0, 0]; return `<td class="r n" style="font-size:18px">${b[0] + b[1]} / ${b[0]}`; }).join('')}</tr></table>`;
  else if (k === 'eq') h += `<div class="two">${[0, 1].map(i => `<div><h3 class="sec ${i ? 'so' : 'ax'}">${S.sname[i]}</h3><table>${Object.entries(G.el[i]).filter(x => x[0] !== 'sup').sort((a, b) => b[1] * EQ[b[0]].cv - a[1] * EQ[a[0]].cv).map(([e, n]) => `<tr><td>${EQ[e].n}<td class="mu">${CATN[EQ[e].cat]}<td class="r n">${nf(n)}</tr>`).join('') || '<tr><td class="mu">暂无</tr>'}</table></div>`).join('')}</div>`;
  else if (H.length) { const lb = tick(H); const c = ['#93a39f', '#d9694d']; h += [['在编兵力', 'men'], ['坦克', 'tk'], ['飞机', 'air'], ['累计人员损失', 'loss']].map(([n, q]) => `<h3 class="sec">${n}</h3>${chart([{ n: '轴心国', c: c[0], v: H.map(x => x.a[q]) }, { n: '苏联', c: c[1], v: H.map(x => x.b[q]) }], lb, 170)}`).join(''); } else h += '<p class="mu">打完第一周后这里会出现曲线。</p>';
  return { t: '损失与兵力', w: 900, h };
}
// ---------- 战斗记录与战报 ----------
const heroRow = u => `<tr ${u.dead ? '' : `data-a="dossier:${u.id}"`}><td style="width:38px">${badge(u, 28)}<td>${esc(u.n)}${u.dead ? ' <span class="bad">已覆灭</span>' : ''}${u.hon ? `<br><small class="mu">${[...new Set(u.hon.filter(x => x[1] !== 'g' || u.g).reverse().map(x => esc(honorText(x))))].slice(0, 3).join('、')}</small>` : ''}<td class="r n">${u.w} / ${u.l}<td class="r n">${wan(u.ks?.[0] || 0)}<td class="r n">${nf(u.ks?.[1] || 0)}<td class="r n">${u.ks?.[2] || 0}</tr>`;
const heroTab = L => `<table class="wide"><thead><tr><th><th>番号<th class="r">胜 / 负<th class="r">毙伤俘<th class="r">击毁坦克<th class="r">参与歼灭</tr></thead><tbody>${L.map(u => heroRow(u)).join('')}</tbody></table>`;
/** 终局画面：双方的功勋部队与规模最大的战斗 */
function epilogue() {
  if (!G.over) return ''; const big = G.battles.slice().sort((a, b) => b.aL.men + b.dL.men - a.aL.men - a.dL.men)[0];
  return `<h3 class="sec">功勋部队</h3>${[0, 1].map(s => { const L = heroes(s, 5); return L.length ? `<b class="${s ? 'so' : 'ax'}">${S.sname[s]}</b>${heroTab(L)}` : ''; }).join('')}${big ? `<p>近期损失最重的一仗：<button class="sm" data-a="batrep:${big.id}">${esc(big.pl)}之战</button>，${D(S.dateOf(big.t))}，双方共损失 ${N(wan(big.aL.men + big.dL.men))} 人。</p>` : ''}`;
}
function bat() {
  const tb = tabs('bat', [['hit', '进攻机会'], ['log', '战斗记录'], ['hero', '功勋部队']], st.bat || (mine() ? 'hit' : 'log')); if ((st.bat || (mine() ? 'hit' : 'log')) === 'hit') return { t: '战斗', w: 940, h: tb + hitTab() }; if (st.bat === 'hero') { const H = heroes(me()); return { t: '战斗', w: 940, h: tb + (H.length ? `<p class="mu">按歼敌、占领和守住要地的功绩排列。一场战斗的战果由参战部队平分。</p>${heroTab(H)}` : '<p class="mu">还没有部队立下功绩。</p>') }; }
  const L = G.battles.slice(-150).reverse(); return { t: '战斗', w: 940, h: tb + (L.length ? `<table class="wide batl"><thead><tr><th>日期<th>地点<th><span class="wo">进</span>攻方<th class="wo">方式<th>结果<th class="r">战力比<th class="r">攻方损失<th class="r">守方损失</tr></thead>${L.map(r => `<tr data-a="batrep:${r.id}"><td class="n"><span class="wo">${S.iso(r.t).slice(2, 5)}</span>${S.iso(r.t).slice(5)}<td>${esc(r.pl)}<td class="${r.s ? 'so' : 'ax'}">${S.sname[r.s].slice(0, 2)}<span class="wo">${S.sname[r.s].slice(2)}</span><td class="wo">${r.delib ? '准备进攻' : '仓促进攻'}<td>${r.win ? '攻克' : '守住'}<td class="r n">${ratio(r.r)}<td class="r n">${nf(r.aL.men)}<td class="r n">${nf(r.dL.men)}</tr>`).join('')}</table>` : '<p class="mu">还没有发生战斗。</p>') };
}
const mine = () => G.side === me() && !G.over && !V.busy;
function hitTab() {
  if (!mine()) return '<p class="mu">轮到我方行动时，这里会列出把握较大的目标。</p>'; const L = hits(); if (!L.length) return '<p class="mu">眼下没有把握在六成以上的目标。可以先调集部队、切断守军补给，或者派飞机侦察和轰炸。</p>';
  return `<p class="mu">把握在六成以上的目标共 ${N(L.length)} 处，要地和被围的敌军排在前面。已经替你挑好够用的部队，点“进攻”后还可以增减。打完一处，其余的把握会跟着变。</p><div class="hits">${L.slice(0, 40).map(x => { const d = det(x.h); return `<div><button class="lk" data-a="goto:${x.h}" title="在地图上查看">${esc(placeName(x.h))}</button><span class="mu">${[d >= 2 ? `守军 ${x.F.length} 个单位` : '守军番号不明', x.iso ? '<span class="ok">已被围</span>' : '', x.c?.vp >= 2 ? '要地' : ''].filter(Boolean).join('，')}<br>我方 ${x.us.length} 个单位，${x.delib ? '准备进攻' : '仓促进攻'}</span><b class="${x.p >= .85 ? 'ok' : 'am'}">${pct(x.p)}</b><button class="war" data-a="hit:${x.h}">进攻</button></div>`; }).join('')}</div>`;
}
const WHY = { ab: '进攻方遭到轰炸', db: '守军遭到轰炸', al: '进攻方伤亡和被压制', dl: '守军伤亡和被压制', as: '进攻方的配属支援部队', ds: '守军的配属支援部队', ld: '双方指挥官的发挥', lk: '战场偶然因素', arm: '几个集团军协同作战', eng: '工兵削弱工事', hasty: '仓促进攻，战前按保守估计', rv: '守方预备队赶来增援' };
/** 战前估计为什么变成最后的战力比：列出影响最大的因素；己方进攻受阻时给一条建议 */
function reasons(r) {
  if (!r.why) return ''; const W = r.why.filter(x => x[0] !== 'oth').sort((a, b) => Math.abs(Math.log(b[1])) - Math.abs(Math.log(a[1]))), L = W.filter(x => Math.abs(Math.log(x[1])) > .04).slice(0, 6), own = r.s === me(), nm = x => x[0] === 'spec' ? r.mods.includes('守军被围') ? '守军被围' : '战略突然性' : WHY[x[0]];
  const w = W.find(x => x[1] < 1), tip = !own || r.win ? '' : r.est < 2 ? '战前估计就没有达到攻克所需的 2 : 1，需要投入更多部队，或者先切断守军补给再打。' : !w ? '' : { al: '进攻中的伤亡和压制抵消了优势，战前估计到 3 : 1 以上再打会稳妥得多。给所属司令部配属工兵和炮兵也能提高胜算。', ds: '守军得到了上级配属部队的支援。留出更大的兵力优势再打。', rv: '守军的预备队及时赶到。先轰炸附近的敌军后备部队，或者先打旁边一处把他们引走，每支预备队每周只能出动一次。', arm: '参战部队分属几个集团军。改由同一个集团军进攻，就没有协同损失。', ab: '敌机轰炸了进攻部队。把战斗机转场到附近，可以拦截。', ld: '这次主要是指挥发挥不佳。换上能力更强的指挥官，或者留出更大的兵力优势。', lk: '这次主要是运气不好，条件不变时可以再攻一次。' }[w[0]] || '';
  return `<h3 class="sec">胜负原因</h3><p style="margin:0 0 6px">最后的战力比${r.win ? '达到了' : '没有达到'}攻克所需的 ${N('2&nbsp;:&nbsp;1')}。下面是它和战前估计不同的主要原因。</p>${L.length ? `<div class="why">${L.map(x => { const k = Math.min(1, Math.abs(Math.log(x[1])) / 1.1) * 50, up = x[1] > 1; return `<span>${nm(x)}</span><i class="${up === own ? 'g' : 'b'}"><u style="${up ? 'left:50%' : 'right:50%'};width:${k.toFixed(1)}%"></u></i><b class="n ${up === own ? 'ok' : 'bad'}">×${x[1].toFixed(2)}</b>`; }).join('')}</div>` : ''}${tip ? `<p>${tip}</p>` : ''}`;
}
export function batrep(r) {
  const ds = 1 - r.s, fog = G.fow; const ls = (o, L0, i) => `<table>${[['人员', L0.men, o.men], ['火炮', L0.gun, o.gun], ['坦克', L0.tk, o.tk]].map(([n, a, b]) => a ? `<tr><td>${n}<td class="r n">${nf(a)}<td class="r n bad">−${nf(b)}</tr>` : '').join('')}</table>`;
  const el = o => Object.entries(o).filter(([e, v]) => e !== 'sup' && v[0] > 0).sort((a, b) => b[1][0] * EQ[b[0]].cv - a[1][0] * EQ[a[0]].cv).map(([e, v]) => `<tr><td>${EQ[e].n}<td class="r n">${nf(v[0])}<td class="r n am">${nf(v[1])}<td class="r n bad">${nf(v[2])}</tr>`).join(''); const su = L => L.length ? `<p class="mu" style="margin:6px 0">配属：${L.map(([k, n]) => `${SU[k].n}×${n}`).join('，')}</p>` : ''; const ar = g => g ? `<p class="mu" style="margin:6px 0">航空：出动 ${g.n} 架次，损失 ${g.la} 架</p>` : '';
  return { t: `${esc(r.pl)}之战`, w: 860, h: `<div class="verd ${r.win ? (r.s === me() ? 'ok' : 'bad') : (r.s === me() ? 'bad' : 'ok')}">${r.win ? S.sname[r.s] + '攻克阵地' : S.sname[ds] + '守住阵地'}</div><div class="odds"><div class="sd"><h3 class="${r.s ? 'so' : 'ax'}">${S.sname[r.s]}进攻</h3><b>${r.ca}</b><span class="mu">最终战力</span></div><div class="big">${ratio(r.r)}<small class="mu">战前估计 ${ratio(r.est)}</small></div><div class="sd"><h3 class="${ds ? 'so' : 'ax'}">${S.sname[ds]}防守</h3><b>${r.cd}</b><span class="mu">最终战力</span></div></div><div class="mods">${[r.delib ? '准备进攻' : '仓促进攻', ...r.mods].map(x => `<span>${esc(x)}</span>`).join('')}</div>${reasons(r)}
  <div class="two"><div>${ls(r.aL, r.a0)}${su(r.suA)}${ar(r.ga)}<p>${r.au.map(u => esc(u[1])).join('、')}</p></div><div>${ls(r.dL, r.d0)}${su(r.suD)}${ar(r.gd)}<p>${r.du.map(u => { const x = r.ret.find(z => z[0] === u[0]); return esc(u[1]) + (x ? ` <span class="bad">${x[2]}</span>` : ''); }).join('、')}</p>${r.rv ? `<p><span class="ok">预备队增援</span>：${r.rv.map(u => esc(u[1])).join('、')}</p>` : ''}</div></div>
  <details><summary style="cursor:pointer;padding:6px 0" class="mu">逐类装备结算</summary><div class="two">${[r.aEl, r.dEl].map(o => `<table><thead><tr><th>装备<th class="r">投入<th class="r">压制<th class="r">损毁</tr></thead>${el(o)}</table>`).join('')}</div></details>${fog && ds !== me() ? '<p class="mu">敌方数字来自战后清点。</p>' : ''}`, f: `<button data-a="goto:${r.h}">在地图上查看</button>${r.s === me() && r.t === G.turn && mine() ? '<button data-a="hitnext">其他进攻机会</button>' : ''}<button class="pri" data-a="close">关闭</button>` };
}
// ---------- 胜负 ----------
const vicTabs = () => tabs('vic', [['now', G.over ? '战果' : '态势'], ...(G.hist.length > 1 ? [['rev', '复盘']] : []), ['hist', '与史实对比']], st.vic || 'now');
/** 复盘：分数在哪几周变了、损失花在哪里、哪几仗最划算和最亏、下一局怎么改 */
function review() {
  const s = me(), sg = s ? -1 : 1, W = swings(), r = G.tly?.[s], Q = losses(s), sc = !conq() && !G.full, cb = L => L.slice().sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c, w]) => `<button class="sm" data-a="goto:${c.h}" style="margin:1px">${c.n} ${N(w)}</button>`).join('') + (L.length > 6 ? ` 等 ${N(L.length)} 座` : ''), pm = x => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x)}`;
  const T = W.filter(x => x.dv).sort((a, b) => Math.abs(b.dv) - Math.abs(a.dv)).slice(0, 5).sort((a, b) => a.t - b.t);
  let h = `<h3 class="sec" style="margin-top:0">分数变化最大的几周</h3>${T.length ? `<table class="rev"><thead><tr><th>周次<th class="r">对你<th>原因</tr></thead>${T.map(x => { const got = s ? x.down : x.up, gone = s ? x.up : x.down; return `<tr><td class="n" style="white-space:nowrap">第 ${x.t} 周<br><span class="mu">${S.iso(x.t).slice(2)}</span><td class="r n ${x.dv * sg > 0 ? 'ok' : 'bad'}">${pm(x.dv * sg)}<td style="line-height:2">${[got.length ? `占领 ${cb(got)}` : '', gone.length ? `失去 ${cb(gone)}` : '', x.db ? `战损分 ${N(pm(x.db * sg))}` : ''].filter(Boolean).join('<br>')}</tr>`; }).join('')}</table>` : '<p class="mu">城市和战损分都还没有变化。</p>'}`;
  if (!r) return h + '<p class="mu">这一局开始于旧版本，没有逐仗统计。</p>';
  const p = (a, b) => b ? Math.round(a / b * 100) + '%' : '无', bar = [['进攻中伤亡', Q.att], ['防守中伤亡', Q.def], ['投降和溃灭', Q.cap], ['其他原因', Q.oth]];
  h += `<h3 class="sec">你的进攻和防守</h3>${kv([['进攻次数', nf(r.a[0])], ['攻克', p(r.a[1], r.a[0])], ['进攻中己方每损失 1 人，敌方损失', r.a[2] ? (r.a[3] / r.a[2]).toFixed(1) : '无'], ['遭到进攻', nf(r.d[0])], ['守住', p(r.d[1], r.d[0])], ['防守中己方每损失 1 人，敌方损失', r.d[2] ? (r.d[3] / r.d[2]).toFixed(1) : '无']])}
  <h3 class="sec">人员损失花在哪里</h3><div class="spend">${bar.map(([n, v]) => `<span>${n}</span><i><u style="width:${(v / Math.max(1, Q.all) * 100).toFixed(1)}%"></u></i><b class="n">${wan(v)}</b>`).join('')}</div><p class="mu" style="margin:6px 0 0">其他原因包括轰炸、严寒、断粮和行军掉队。${G.tly.t ? `这一局中途换过版本，逐仗统计从第 ${G.tly.t} 周开始。` : ''}</p>`;
  const bt = (t, L, none) => `<div><h3 class="sec">${t}</h3>${L.length ? `<table>${L.map(x => `<tr data-a="${G.battles.some(b => b.id === x.id) ? 'batrep:' + x.id : 'goto:' + x.h}"><td>${esc(x.pl)}<br><span class="mu n">${S.iso(x.t).slice(2)}</span><td class="r">己方 ${N(nf(x.own))}<br>敌方 ${N(nf(x.foe))}</tr>`).join('')}</table>` : `<p class="mu">${none}</p>`}</div>`;
  h += `<div class="two">${bt('最划算的进攻', r.top, '还没有攻克过阵地。')}${bt('最亏的进攻', r.low, '还没有失败的进攻。')}</div>`;
  const K = tips(s, r, Q, sc); return h + (K.length ? `<h3 class="sec">${G.over ? '下一局可以试试' : '接下来可以注意'}</h3><ul>${K.map(x => `<li>${x}</li>`).join('')}</ul>` : '');
}
/** 复盘建议，只说数字能支持的话，最多三条 */
function tips(s, r, Q, sc) {
  const K = [], g = sc ? goals(s) : null, lv = SCEN[G.sid].lv;
  if (g && !g.best && !(SCEN[G.sid].fall && G.own[M.city.berlin.h] === 1)) { const i = s ? g.r : g.r - 1, gap = s ? g.a - lv[i] + 1 : lv[i] - g.a, C = g.near; if (gap > 0 && gap <= (lv[0] - lv[3]) * .3) K.push(`离更好的结果只差 ${N(gap)} 分。${C.length ? `战线附近就有${C.map(x => `${x.c.n}（${N(x.w)}）`).join('、')}，值得集中兵力去拿。` : ''}`); }
  if (r.a[0] >= 10 && r.a[1] / r.a[0] < .5) K.push(`进攻有 ${N(Math.round((1 - r.a[1] / r.a[0]) * 100) + '%')} 没有攻克。少打几处，多挑把握在 50% 以上的目标，“胜算”图层会标出来。`);
  if (Q.cap > 2e4 && Q.cap > Q.all * .25) K.push(`${N(Math.round(Q.cap / Q.all * 100) + '%')} 的损失来自投降和溃灭的部队。每周看一眼“险情”图层，后路变窄就先撤，已经被围的用“合力突围”。`);
  if (Q.oth > 2e4 && Q.oth > Q.all * .35) K.push('战斗以外的损失偏多。看看“补给”图层，别让大批部队长时间停在补给差的地方。');
  if (g?.b < 0 && K.length < 3) K.push(`战损分${s ? '给你加' : '扣'}了 ${N(-g.b)} 分。${s ? '保持这样的交换比，就能抵掉丢掉的城市。' : '少打亏本的进攻，多围歼，能把这些分赢回来。'}`);
  if (g?.b > 0 && s && K.length < 3) K.push(`战损分让轴心国多了 ${N(g.b)} 分。少打亏本的进攻，多围歼，能把这些分压下去。`);
  if (G.pool[s].ap >= 150 && K.length < 3) K.push(`还有 ${N(Math.floor(G.pool[s].ap))} 行政点没有用。可以换掉能力差的将领，或者理顺隶属关系。`);
  return K.slice(0, 3);
}
/** 你的战局与同一时间的史实并排比较 */
function annals() {
  const { rows, more, hist, game } = compare(), sg = s => `<b class="${s ? 'so' : 'ax'}">${S.sname[s]}</b>`, cb = c => `<button class="sm" data-a="goto:${c.h}" style="margin:1px">${c.n}</button>`, d = game[0] - hist[0], next = G.over ? [] : events(G.turn, G.turn + 3).slice(0, 12);
  const sd = x => x.d ? (x.ap ? '约 ' : '') + new Date(x.d).toISOString().slice(0, 10) : '没有易手', diff = x => x.t == null ? x.held ? '一直在手' : '本局没有发生' : x.w == null ? '史实中没有' : `<span class="${x.t === x.w ? '' : (x.t < x.w) === (x.s === me()) ? 'ok' : 'bad'}">${x.t === x.w ? '同一周' : diffText(x.t - x.w).slice(3)}</span>`, k = st.annAll ? rows.length : 40;
  return `<p>${d ? `和同一时间的史实相比，${sg(d > 0 ? 0 : 1)}多控制 ${N(Math.abs(d))} 座主要城市。` : '双方控制的主要城市数量和同一时间的史实相同。'}</p><table><thead><tr><th>控制的主要城市<th class="r">本局<th class="r">史实</tr></thead>${[0, 1].map(s => `<tr><td>${sg(s)}<td class="r n">${game[s]}<td class="r n">${hist[s]}</tr>`).join('')}</table>
  ${more[0].length + more[1].length ? `<div class="two">${[0, 1].map(s => `<div><h3 class="sec">${S.sname[s]}比史实多控制的</h3><p style="line-height:2">${more[s].map(cb).join('') || '<span class="mu">没有</span>'}</p></div>`).join('')}</div>` : ''}
  ${next.length ? `<h3 class="sec">史实中接下来四周</h3>${[0, 1].map(z => [z, next.filter(x => x.s === z)]).filter(x => x[1].length).map(([z, L]) => `<p style="line-height:2;margin:4px 0">${sg(z)}占领 ${L.map(x => `<button class="sm" data-a="goto:${x.c.h}" style="margin:1px">${x.c.n} ${x.ap ? '约 ' : ''}${N(D(new Date(x.d)).slice(5))}</button>`).join('')}</p>`).join('')}` : ''}
  <h3 class="sec">易手对照</h3>${rows.length ? `<table class="wide"><thead><tr><th>城市<th>占领方<th>史实<th>本局<th class="r">相差</tr></thead>${rows.slice(0, k).map(x => `<tr data-a="goto:${x.c.h}"><td>${x.c.n}<td class="${x.s ? 'so' : 'ax'}">${S.sname[x.s]}<td class="n">${sd(x)}<td class="n">${x.t == null ? '' : S.iso(x.t)}<td class="r">${diff(x)}</tr>`).join('')}</table>${rows.length > k ? `<p><button data-a="annall">显示全部 ${rows.length} 条</button></p>` : ''}` : '<p class="mu">还没有主要城市易手。</p>'}
  <p class="mu">本局日期是占领那一周的第一天，相差按周计算。${rows.some(x => NOTE[x.c.id]) ? Object.entries(NOTE).map(([k, v]) => `${M.city[k].n}：${v}。`).join('') : ''}日期以主要城区易手为准，不同资料可能相差几天，标“约”的没有找到可靠来源核对。</p>`;
}
on({ risk: ([h]) => { act.flay(['dan']); act.goto([h]); }, annall: () => { st.annAll = 1; draw(); } });
function vicConq() {
  const W2 = [will(0), will(1)], H = G.hist.filter(x => x.w), o = G.over, side = s => { const { v, L } = W2[s], K = keyCities(s), held = K.filter(([c]) => G.own[c.h] === s).sort((a, b) => b[1] - a[1]); return `<div><h3 class="sec ${s ? 'so' : 'ax'}" style="margin-top:0">${S.sname[s]}</h3><div class="willbig"><b class="n">${Math.round(v)}</b><div class="wbar s${s}"><i style="width:${v}%"></i><em style="left:${FALL}%"></em></div></div>${!o && G.ev.w && Math.round(G.ev.w[s]) !== Math.round(v) ? `<p class="mu" style="margin:2px 0 6px">这是眼下的数字，顶栏显示的是上次结算时的 ${N(Math.round(G.ev.w[s]))}</p>` : ''}
  ${L.length ? `<table>${L.slice(0, 12).map(([n, d, h]) => `<tr><td>${h != null ? `<button class="sm" data-a="goto:${h}">${n}</button>` : n}<td class="r n bad">−${d.toFixed(1)}</tr>`).join('')}</table>` : '<p class="mu">意志完好，尚无扣减。</p>'}<p class="mu" style="margin:10px 0 4px">仍在坚守的要地</p><p style="line-height:2">${held.map(([c, w]) => `<button class="sm" data-a="goto:${c.h}" style="margin:1px">${c.n} ${N(w.toFixed(w < 3 ? 1 : 0))}</button>`).join('') || '无'}</p></div>`; };
  const foot = o ? `<button data-a="tomenu">返回主菜单</button>${replayBtn()}${o.how === 'peace' ? '<button data-a="goconq">撕毁停战，继续征服</button>' : ''}<button class="pri" data-a="close">查看地图</button>` : `${replayBtn()}<button data-a="peace">提议停战</button>`, t = o ? '战争结局' : '战争意志'; if (st.vic === 'hist') return { t, w: 900, h: vicTabs() + annals(), f: foot }; if (st.vic === 'rev') return { t, w: 900, h: vicTabs() + review(), f: foot };
  let h = vicTabs(); if (o) { const win = o.r < 2 ? 0 : o.r > 2 ? 1 : -1, tx = o.how === 'peace' ? ['轴心国主导的停战', '有利于轴心国的停战', '僵持停战', '有利于苏联的停战', '苏联主导的停战'][o.r] : o.how === 'both' ? '两败俱伤' : o.r > 2 ? '轴心国投降' : '苏联投降'; h += `<div class="verd ${win === me() ? 'ok' : win < 0 ? 'am' : 'bad'}" style="font-size:36px;margin:8px 0 2px">${tx}</div><p style="text-align:center" class="mu">${esc(G.name)}，战至 ${D(S.dateOf(o.t))}，历时 ${o.t} 周${G.box && o.how === 'fall' ? `，${LVN[o.r]}` : ''}</p>${verdict(G)}`; }
  h += `<p>没有周数限制。战争意志降到 ${FALL} 以下并持续两周，该方投降。下面的数字是每项失利造成的扣减，收复城市可以挽回。</p>${G.box && !o ? `<p>第 ${N(SCEN[G.sid].cq)} 周结束前迫使对方投降是决定性胜利，再晚是小胜；拖过第 ${N(tired())} 周，双方意志都会每周下降。意志低于 ${LEVW} 的一方会陆续得到统帅部预备队：轴心国还有 ${N(levyLeft(0))} 个师旅，苏联还有 ${N(levyLeft(1))} 个。</p>` : ''}<div class="two">${side(0)}${side(1)}</div>`;
  if (H.length > 1) h += '<h3 class="sec">意志变化</h3>' + chart([{ n: '轴心国', c: '#93a39f', v: H.map(x => x.w[0]) }, { n: '苏联', c: '#d9694d', v: H.map(x => x.w[1]) }], tick(H), 170);
  h += kv([['轴心国人员损失', wan(G.loss[0].men)], ['苏联人员损失', wan(G.loss[1].men)], ['轴心国坦克损失', nf(G.loss[0].tk)], ['苏联坦克损失', nf(G.loss[1].tk)]]);
  h += epilogue();
  return { t, w: 900, h, f: foot };
}
/** 曲线的日期：局面短时写到日，长局写到月 */
const tick = H => H.map(x => H.length > 24 ? S.iso(x.t).slice(2, 7) : S.iso(x.t).slice(5));
function vic() {
  if (conq()) return vicConq();
  const v = vp(), c = SCEN[G.sid], H = G.hist, own = G.over; const names = ['轴心大胜', '轴心小胜', '平局', '苏联小胜'];
  const foot = own ? `<button data-a="tomenu">返回主菜单</button>${replayBtn()}<button data-a="goconq">继续征服</button><button class="pri" data-a="close">查看地图</button>` : replayBtn(), t = own ? '战役结局' : '胜负态势'; if (st.vic === 'hist') return { t, w: 880, h: vicTabs() + annals(), f: foot }; if (st.vic === 'rev') return { t, w: 880, h: vicTabs() + review(), f: foot };
  const L = v.L.sort((a, b) => b[1] - a[1]); let h = vicTabs(); if (own) { const R = LVN[own.r], win = own.r < 2 ? 0 : own.r > 2 ? 1 : -1; h += `<div class="verd ${win === me() ? 'ok' : win < 0 ? 'am' : 'bad'}" style="font-size:36px;margin:8px 0 2px">${R}</div><p style="text-align:center" class="mu">${esc(G.name)}，战至 ${D(S.dateOf(own.t))}</p>${verdict(G)}`; }
  h += kv([['轴心国胜利点', v.a, 'ax'], ['苏联胜利点', v.s, 'so'], ['轴心国人员损失', wan(G.loss[0].men)], ['苏联人员损失', wan(G.loss[1].men)], ['剩余周数', own ? 0 : Math.max(0, G.T - G.turn + 1)]]);
  h += G.full ? '<p>完整战役打到 1945 年 6 月，看苏军多早攻下柏林并守住一周。轴心国同时占领莫斯科、列宁格勒和斯大林格勒，立即大胜。</p>' + campTable() : `<table><thead><tr>${names.map(n => `<th>${n}`).join('')}<th>苏联大胜</tr></thead><tr>${c.lv.map((x, i) => `<td class="n" style="font-size:17px">${i ? '' : '≥ '}${i ? `${x} 至 ${c.lv[i - 1] - 1}` : x}`).join('')}<td class="n" style="font-size:17px">&lt; ${c.lv[3]}</tr></table><p class="mu">按终局时轴心国的胜利点判定，现在是${lossTxt(v)}。${c.los ? `战损分看双方人员损失之比：这个剧本通常是轴心国每损失 1 人，苏联损失 ${N((c.los[1] / c.los[0]).toFixed(1))} 人，比这更好就加分，更差就扣分，最多 ${N(Math.round((c.lv[0] - c.lv[3]) / 2))} 分。` : ''}${fallTxt()}${G.box ? '进攻一方提前夺下几乎全部目标时，战役立即结束。' : '占领柏林，或同时占领莫斯科、列宁格勒、斯大林格勒，战役会提前结束。'}</p>`;
  if (H.length) h += chart([{ n: '轴心国胜利点', c: '#e5ad43', v: H.map(x => x.v) }], tick(H), 190, G.full ? null : c.lv.map((x, i) => [x, ['轴心大胜', '轴心小胜', '平局', '苏联小胜'][i] + '线']));
  h += `<h3 class="sec">目标城市</h3><div class="two">${[0, 1].map(s => `<div><b class="${s ? 'so' : 'ax'}">${S.sname[s]}控制</b><p style="line-height:2">${L.filter(x => x[2] === s).map(x => `<button class="sm" data-a="goto:${x[0].h}" style="margin:1px">${x[0].n} ${N(x[1])}</button>`).join('')}</p></div>`).join('')}</div>`;
  h += epilogue();
  return { t, w: 880, h, f: foot };
}
// ---------- 手册、系统 ----------
function help() { const k = st.help || 'start'; return { t: '作战手册', w: 1000, h: tabs('help', TABS, k) + page(k) }; }
/** 日常事务代管 */
function duty() {
  const s = me(), K = G.duty?.[s] || {}, dis = V.busy || G.over || G.side !== V.me ? 'disabled' : '';
  return { t: '日常事务代管', w: 640, h: `<p class="mu" style="margin-top:0">勾选的事每周由参谋部办理：你点“结束本周”以后，用剩下的行政点去做，结果写在下一周的“后勤与大事”里。现有 ${N(Math.floor(G.pool[s].ap))} 行政点。</p>${Object.entries(DUTY).filter(([k]) => dutyOk(s, k)).map(([k, o]) => `<label class="row" style="padding:6px 0;align-items:flex-start;flex-wrap:nowrap"><input type="checkbox" data-c="duty:${k}" ${K[k] ? 'checked' : ''} ${dis}><span><b>${o.n}</b><br><span class="mu">${o.d}</span></span></label>`).join('')}` };
}
const dutyBtn = () => { const n = Object.values(G.duty?.[me()] || {}).filter(Boolean).length; return `<button data-a="win:duty">日常事务代管${n ? `（${n} 项）` : ''}</button>`; };
function sys() {
  const o = V.opt, c = (k, n) => `<label class="row" style="padding:4px 0"><input type="checkbox" data-c="opt:${k}" ${o[k] ? 'checked' : ''}>${n}</label>`;
  return { t: '系统', w: 760, h: `<div class="two"><div><h3 class="sec" style="margin-top:0">地图显示</h3>${c('grid', '六角格')}${c('names', '地名')}${c('rails', '铁路')}${c('rivers', '江河障碍')}${c('front', '战线')}${c('ctrl', '控制区着色')}${c('units', '兵牌')}${c('hqline', '指挥关系线')}${c('plan', '集团军任务箭头')}</div><div><h3 class="sec" style="margin-top:0">播放</h3>${c('sound', '音效')}${c('report', '每次进攻后显示战报')}<p style="margin:10px 0 4px" class="mu">对方行动的演示速度</p><div class="row">${['跳过', '较快', '完整'].map((n, i) => `<button class="${o.speed === i ? 'on' : ''}" data-a="speed:${i}">${n}</button>`).join('')}</div></div></div>${G.human[0] !== G.human[1] && !V.who().p ? `<h3 class="sec">难度</h3><div class="row">${S.DIFF.map((x, i) => `<button class="${G.diff === i ? 'on' : ''}" data-a="diff:${i}">${x[0]}</button>`).join('')}</div><p class="mu" style="margin:6px 0 0">${S.DIFF[G.diff][1]}。随时可以调整，立即生效。</p>` : ''}${!V.who().p || G.adj ? `<h3 class="sec">高级设置</h3><p class="mu" style="margin:0 0 6px">${adjText(G.adj) || '双方都是标准条件。'}</p>${V.who().p ? '' : adjBtn('game')}` : ''}<h3 class="sec">存档</h3><div class="row"><button class="pri" data-a="savenew">保存当前进度</button><button data-a="export">导出存档文件</button><button data-a="import">导入存档文件</button><button data-a="tomenu">返回主菜单</button></div><div id="slots" style="margin-top:12px">${st.slots ? slotTable(st.slots) : ''}</div>` };
}
on({ diff: ([i]) => V.do('diff', [+i]), opt: ([k], t) => { V.opt[k] = t.checked ? 1 : 0; saveOpt(); act.redraw(); }, speed: ([i]) => { V.opt.speed = +i; saveOpt(); draw(); } });
const when = t => new Date(t).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }), KIND = { week: '自动', mid: '周中自动', man: '手动' };
/** 存档按对局归类：每局显示最近一份，更早的可以展开 */
export function slotTable(L, menu) {
  if (!L.length) return `<p class="mu">${menu ? '还没有存档。' : '还没有存档。每周开始时会自动保存一次。'}</p>`; const wk = x => `${x.date}${x.t ? `<small class="mu">　第 ${x.t} 周</small>` : ''}`;
  return `<div class="sv">${games(L).map(g => { const x = g[0], id = x.gid || x.k, on = st.sv === id; return `<div class="svg"><div class="svr"><span><b>${esc(x.name)}</b> <small class="mu">${esc(x.side)}</small></span><span class="n">${wk(x)}</span><small class="mu">${KIND[x.kind] || (x.k === 'auto' || x.k === 'net' ? '自动' : '手动')}，${when(x.at)}</small><span class="row"><button class="sm pri" data-a="load:${x.k}">继续</button>${g.length > 1 ? `<button class="sm" data-a="svx:${id}" aria-expanded="${on}">更早 ${g.length - 1}</button>` : ''}<button class="sm" data-a="${g.length > 1 ? 'delgame' : 'delsave'}:${g.length > 1 ? id : x.k}">删除</button></span></div>${on ? g.slice(1).map(y => `<div class="svr old"><span></span><span class="n">${wk(y)}</span><small class="mu">${KIND[y.kind] || '手动'}，${when(y.at)}</small><span class="row"><button class="sm" data-a="load:${y.k}">读取</button><button class="sm" data-a="delsave:${y.k}">删除</button></span></div>`).join('') : ''}</div>`; }).join('')}</div>`;
}
on({ airarmy: ([id], t) => { st.air = +id; V.do('airdir', [+id, t.value ? { k: 'army', id: +t.value } : null]); } });
on({ svx: ([id]) => { st.sv = st.sv === id ? '' : id; draw(); } });
export const setSlots = L => { st.slots = L; }; export const slotList = () => st.slots || [];

// ---------- 部队与司令部档案 ----------
export function dossier(id) {
  const u = S.U(id); if (!u) return { t: '部队', h: '<p class="mu">该部队已不存在。</p>' }; const own = u.s === me(), d = own ? 4 : det(u.h); if (u.t === 'hq') return hqd(u, own);
  const T = TOE[u.t], b = v => blur(v, u, d), q = S.hqOf(u), E = Object.keys({ ...T.el, ...u.el }).filter(e => (T.el[e] || u.el[e]) && e !== 'sup');
  let h = `<div class="row" style="align-items:flex-start;gap:16px;flex-wrap:nowrap;margin-bottom:12px">${badge(u, 74, d)}<div style="flex:1">${kv([['进攻战力', b(S.cv(u, 'a')).toFixed(1)], ['防御战力', b(S.cv(u, 'd')).toFixed(1)], ['人员', nf(b(S.men(u)))], ['坦克', nf(b(S.tanks(u)))], ['火炮', nf(b(S.guns(u)))], ...(own ? [['士气', Math.round(u.mor)], ['经验', Math.round(u.exp)], ['机动力', `${Math.floor(u.mp)}/${u.mpm}`]] : [])])}</div></div>`;
  if (own) { h += `<div class="two"><table>${[['满员率', S.pct(u) * 100], ['补给', u.sup], ['油料', u.fuel], ['弹药', u.amm]].map(([n, v]) => `<tr><td>${n}<td>${bar(v, col(v))}${N(Math.round(v))}</tr>`).join('')}</table><table><tr><td>疲劳<td>${bar(u.fat, col(100 - u.fat * 1.3))}${N(Math.round(u.fat))}</tr><tr><td>战绩<td class="n">${u.w} 胜 ${u.l} 负</tr><tr><td>状态<td>${STN[u.st] || '正常'}${u.iso ? `，<span class="bad">已被围 ${u.iso} 周</span>` : ''}${u.bk ? `，${S.iso(Math.max(u.bk, G.turn))} 归还西线` : ''}</tr><tr><td>上级<td>${q ? `<button class="sm" data-a="dossier:${q.id}">${esc(q.n)}</button>` : '无'} ${st.re === u.id ? '' : `<button class="sm" data-a="rehq:${u.id}">改隶</button>`}</tr></table></div>`;
    if (st.re === u.id) { const L = G.u.filter(x => x.t === 'hq' && x.s === u.s && !x.dead && x.h >= 0 && x.lv <= 2 && x.id !== u.hq).map(x => [dist(x.h, u.h), x]).sort((a, b) => a[0] - b[0]).slice(0, 8); h += `<h3 class="sec">改隶（1 行政点）</h3><table>${L.map(([k, x]) => `<tr><td>${esc(x.n)}<td class="mu">${esc(S.leaderOf(x)?.n || '')}<td class="r n ${k > S.cmdRange(x) ? 'bad' : ''}">${k * 25} 公里<td class="r"><button class="sm" data-a="doRe:${u.id}:${x.id}">改隶</button></tr>`).join('')}</table>`; } }
  if (d >= 3) h += `<h3 class="sec">${T.n}编制</h3><table class="toe"><thead><tr><th>装备<th>类别<th class="r">现有<th class="r">编制<th></tr></thead>${E.sort((a, b) => EQ[a].cat < EQ[b].cat ? -1 : 1).map(e => { const n = b(u.el[e] || 0), t = T.el[e] || 0; return `<tr><td>${EQ[e].n}<td class="mu">${CATN[EQ[e].cat]}<td class="r n">${nf(n)}<td class="r n">${t || '代用'}<td>${bar(t ? n / t * 100 : 100, t ? col(n / t * 100) : '#4f86c6')}</tr>`; }).join('')}</table>`;
  if (own) {
    const k = u.ks || [0, 0, 0], B = G.battles.filter(b => b.au.some(x => x[0] === u.id) || b.du.some(x => x[0] === u.id) || b.rv?.some(x => x[0] === u.id)).slice(-6).reverse();
    h += `<h3 class="sec">战史</h3>${u.w + u.l ? `<p>参战 ${N(u.w + u.l)} 次，毙伤俘 ${N(wan(k[0]))} 人，击毁坦克 ${N(nf(k[1]))} 辆，参与歼灭 ${N(k[2])} 个单位。</p>` : '<p class="mu">还没有参加过战斗。</p>'}${u.hon?.length ? `<div class="mods" style="justify-content:flex-start">${u.hon.slice().reverse().map(x => `<span>${S.iso(x[0]).slice(2)}　${esc(honorText(x))}</span>`).join('')}</div>` : ''}${B.length ? `<table>${B.map(b => { const at = b.au.some(x => x[0] === u.id), ok = at === b.win; return `<tr data-a="batrep:${b.id}"><td class="n">${S.iso(b.t).slice(2)}<td>${at ? '进攻' : '防守'}${esc(b.pl)}<td class="r ${ok ? 'ok' : 'bad'}">${at ? b.win ? '攻克' : '受阻' : b.win ? '失守' : '守住'}<td class="r n">${ratio(b.r)}</tr>`; }).join('')}</table>` : ''}`;
  }
  return { t: esc(d >= 3 ? u.n : '敌军部队'), w: 800, h, f: own ? `<button data-a="ref1:${u.id}">${u.st === 1 ? '停止整补' : '开始整补'}</button><button class="pri" data-a="gounit:${u.id}">在地图上选中</button>` : '' };
}
const RT = [['ini', '主动'], ['adm', '行政'], ['mech', '机械化'], ['inf', '步兵'], ['mor', '士气'], ['pol', '政治']];
function hqd(u, own) {
  const l = S.leaderOf(u), q = S.hqOf(u), K = S.subs(u.id).filter(x => x.h >= 0), P = G.pool[u.s]; let h = `<div class="row" style="align-items:flex-start;gap:16px;flex-wrap:nowrap">${badge(u, 74)}<div style="flex:1"><h3 class="sec" style="margin:0 0 6px;font-size:22px">${esc(l?.n || '职位空缺')}</h3>${l && own ? kv(RT.map(([k, n]) => [n, l[k], l[k] >= 7 ? 'ok' : l[k] <= 4 ? 'bad' : ''])) : ''}${l && own ? `<p class="mu" style="margin:0 0 10px">任内 ${l.win} 胜 ${l.lose} 负　指挥范围 ${S.cmdRange(u) * 25} 公里${u.lv < 3 ? `　直属 <span class="${u.nd > S.cmdCap(u) ? 'bad' : ''}">${u.nd || 0}/${S.cmdCap(u)}</span>` : ''}${q ? `　上级 <button class="sm" data-a="dossier:${q.id}">${esc(q.n)}</button>` : ''}</p>` : ''}</div></div>`; if (!own) return { t: esc(u.n), w: 720, h };
  const k = st.hq || 'sub'; h += tabs('hq', [['sub', `下属 ${K.length}`], ['su', '支援部队'], ['ld', '更换指挥官']], k);
  if (k === 'sub') h += `<table>${K.map(x => { const far = dist(x.h, u.h) > S.cmdRange(u); return `<tr data-a="${x.t === 'hq' ? 'dossier' : 'gounit'}:${x.id}"><td style="width:38px">${badge(x, 28)}<td>${esc(x.n)}<td class="mu">${x.t === 'hq' ? esc(S.leaderOf(x)?.n || '') : `满员 ${pc(S.pct(x))}`}<td class="r n">${x.t === 'hq' ? '' : `${S.cv(x, 'a').toFixed(1)} / ${S.cv(x, 'd').toFixed(1)}`}<td class="r n ${far ? 'bad' : ''}">${dist(x.h, u.h) * 25} 公里</tr>`; }).join('') || '<tr><td class="mu">没有直接下属。</tr>'}</table>`;
  else if (k === 'su') { const y = S.ym(), tot = Object.values(u.su || {}).reduce((a, b) => a + b, 0); h += `<p class="mu">支援营团会在指挥范围内的战斗中自动投入，坦克和自行火炮营团要从战车库存里拨车。上限 12 个，每种最多 4 个。现有 ${N(Math.floor(P.ap))} 行政点，军备 ${N(wan(P.arm))}。</p><table><thead><tr><th>部队<th class="r">现有<th class="r">军备<th></tr></thead>${Object.entries(SU).filter(([, v]) => v.s === u.s && (!v.from || v.from <= y)).map(([e, v]) => `<tr><td>${v.n}<td class="r n">${u.su?.[e] || 0}<td class="r n">${v.c * 10}<td class="r"><button class="sm" data-a="addsu:${u.id}:${e}" ${tot >= 12 || (u.su?.[e] || 0) >= 4 || P.ap < 2 || P.arm < v.c * 10 || !takeTk(u.s, suEl(e), 1) ? 'disabled' : ''}>配属（2 行政点）</button></tr>`).join('')}</table>`; }
  else { const L = cands(u).slice(0, 60); h += `<table class="wide"><thead><tr><th>姓名${RT.map(x => `<th class="r">${x[1]}`).join('')}<th class="r">行政点<th></tr></thead>${L.map((x, i) => `<tr><td>${esc(x.n)}${RT.map(([k]) => `<td class="r n ${x[k] >= 7 ? 'ok' : ''}">${x[k]}`).join('')}<td class="r n">${leaderCost(u, x)}<td class="r"><button class="sm" data-a="doLd:${u.id}:${i}" ${P.ap < leaderCost(u, x) ? 'disabled' : ''}>任命</button></tr>`).join('') || '<tr><td class="mu">没有合适的人选。</tr>'}</table>`; }
  return { t: esc(u.n), w: 820, h, f: `<button class="pri" data-a="gounit:${u.id}">在地图上选中</button>` };
}
on({
  rehq: ([id]) => { st.re = +id; draw(); }, doRe: async ([a, b]) => { st.re = 0; if (!(await V.do('reassign', [+a, +b])).err) toast('改隶完成'); },
  doLd: async ([id, i]) => { const u = S.U(+id), r = await V.do('leader', [+id, cands(u)[+i]?.n]); if (!r.err) toast(`${r.n}就任${u.n}`); },
  addsu: async ([id, k]) => { if (!(await V.do('addsu', [+id, k])).err) toast(`${SU[k].n}配属${S.U(+id).n}`); },
  call: async ([k]) => { if (!(await V.do('call', [k])).err) toast('命令已发出，四周后到达'); }, delay: async ([k]) => { if (!(await V.do('delay', [/^\d+$/.test(k) ? +k : k])).err) toast(`调离推迟 ${DELAY} 周`); },
  build: async ([t]) => { if (!(await V.do('build', [t])).err) toast(`${TOE[t].n}开始组建，三周后到达`); },
  batrep: ([id]) => { const r = G.battles.find(x => x.id === +id); if (r) open('batrep', () => batrep(r)); },
  dossier: ([id], t, e) => { e?.preventDefault(); open('dos', () => dossier(+id)); },
});

// ---------- 进攻计划 ----------
export const plan = { h: -1, ids: new Set(), delib: true, air: true, adv: true, bar: false };
export function candidates(h) { const o = []; for (const j of nbs(h)) for (const u of S.combatAt(j, me())) o.push(u); return o; }
export function planAttack(h) {
  plan.h = h; const C = candidates(h), sel = selUnits().filter(u => u.t !== 'hq' && dirTo(u.h, h) >= 0); const base = sel.length ? sel : C; plan.delib = true; if (!base.some(u => canAttack(u, h, true))) plan.delib = false; plan.ids = new Set(base.map(u => u.id)); plan.top = new Set(base.map(u => u.h)); plan.adv = true; open('attack', attackWin);
}
/** 从进攻机会里点开：带上挑好的部队 */
export function planHit(h) { planAttack(h); const f = force(h); if (f) { plan.ids = new Set(f.us.map(u => u.id)); plan.top = new Set(f.us.map(u => u.h)); plan.delib = f.delib; draw(); } }
export const showHits = () => { st.bat = 'hit'; show('bat'); };
export const joiners = () => candidates(plan.h).filter(u => plan.ids.has(u.id) && canAttack(u, plan.h, plan.delib));
function why(u) { if (canAttack(u, plan.h, plan.delib)) return ''; if (u.st === 2) return '溃退中'; if (u.st === 3) return '未参战'; if (TOE[u.t].stat) return '不能进攻'; if (u.c === 'F' && M.lat[plan.h] < 60.25) return '芬军不越旧边界'; return `机动力不足（需 ${atkCost(u, plan.delib)}）`; }
function attackWin() {
  const h = plan.h, d = det(h), F = S.combatAt(h, 1 - me()), J = joiners(), C = candidates(h), w = G.wx[M.zone[h]]; const e = J.length ? estimate(J, h, plan.delib) : { a: 0, d: S.defCV(h, 1 - me()), r: 0 }; const k = F[0] ? blur(1, F[0], d) : 1, dd = e.d * k, r = e.a / dd, bc = barCost(J), ar = G.pool[me()].arm, bok = plan.delib && bc > 0 && ar >= bc;
  const fr = d < 1 ? [] : foeRes(h), cp = J.length ? sure(J, h, plan.delib, e.a, dd, plan.bar && bok, fr) : 0, out = J.length ? [`攻克把握${pct(cp)}`, ['bad', 'am', 'ok', 'ok'][grade(cp)]] : ['尚未选定部队', 'mu']; const by = new Map(); for (const u of C) (by.get(u.h) || by.set(u.h, []).get(u.h)).push(u);
  const can = C.filter(u => canAttack(u, h, plan.delib)), row = [...by].sort((a, b) => plan.top.has(b[0]) - plan.top.has(a[0])), pick = (k, L) => { const A = L.filter(u => can.includes(u)); return A.length < 2 ? '' : `<button class="sm" data-a="plh:${k}">${A.every(u => plan.ids.has(u.id)) ? '全不选' : '全选'}</button>`; }; // 已选部队所在的格子排在前面
  const md = [`${TER[M.ter[h]].n} ×${S.terMul(h).toFixed(2)}`, G.fort[h] >= .5 && d >= 2 ? `工事 ${G.fort[h].toFixed(1)} 级 ×${S.fortMul(G.fort[h]).toFixed(2)}` : '', w ? `天气${WXN[w]}` : '', F.every(u => u.iso) && F.length ? '守军被围 ×0.75' : '', G.S1?.surprise && G.turn === 1 && me() === 0 ? '战略突然性 守方×0.6' : ''].filter(Boolean); const arm = new Set(J.map(u => { let q = S.hqOf(u); while (q && q.lv < 2) q = S.hqOf(q); return q?.id; })); const pm = J.length ? prepMul(J) : 1; if (pm > 1.005) md.push(`战役准备 ×${pm.toFixed(2)}`); if (arm.size > 1) md.push(`${arm.size} 个集团军协同 ×${me() ? .85 : .93}`);
  return { t: `进攻${esc(placeName(h))}`, w: 800, h: `<div class="odds"><div class="sd"><h3 class="${me() ? 'so' : 'ax'}">我方</h3><b>${e.a.toFixed(1)}</b><span class="mu">${J.length} 个单位，${wan(J.reduce((a, u) => a + S.men(u), 0))}人</span></div><div class="big">${J.length ? ratio(r) : '无'}<small class="${out[1]}">${out[0]}</small></div><div class="sd"><h3 class="${me() ? 'ax' : 'so'}">守军</h3><b>${d >= 4 ? '' : '约 '}${dd.toFixed(1)}</b><span class="mu">${d >= 2 ? `${F.length} 个单位` : '番号不明'}</span></div></div><div class="obar"><i class="s${me()}" style="width:${e.a / (e.a + dd) * 100}%"></i><i class="s${1 - me()}" style="flex:1"></i></div><div class="mods">${md.map(x => `<span>${x}</span>`).join('')}</div>
  <div class="row" style="margin:10px 0"><button class="${plan.delib ? 'on' : ''}" data-a="pl:delib:1">准备进攻</button><button class="${plan.delib ? '' : 'on'}" data-a="pl:delib:0">仓促进攻</button><label class="row" style="margin-left:14px"><input type="checkbox" data-c="pl:air" ${plan.air ? 'checked' : ''}>航空支援</label><label class="row"><input type="checkbox" data-c="pl:adv" ${plan.adv ? 'checked' : ''}>获胜后进占</label><label class="row ${bok ? '' : 'mu'}" title="多打几轮炮火，压制守军、摧毁工事"><input type="checkbox" data-c="pl:bar" ${plan.bar && bok ? 'checked' : ''} ${bok ? '' : 'disabled'}>加强炮火准备<span class="mu">${plan.delib ? J.length ? `军备 ${nf(bc)}，现有 ${wan(ar)}` : '' : '限准备进攻'}</span></label></div>
  <div class="two"><div class="ulist">${by.size > 1 && can.length > 2 ? `<div class="jn"><span>参战 ${N(J.length)} / ${N(can.length)} 支</span><span class="row"><button class="sm" data-a="plf" title="从最强的部队开始挑，把握到九成就停">挑够用的</button>${pick('all', C)}</span></div>` : ''}${row.map(([j, L]) => `<h5><span>${esc(placeName(j))}${riverMul({ h: j }, h) < 1 ? `，渡河 ×${riverMul({ h: j }, h)}` : ''}</span>${pick(j, L)}</h5>${L.map(u => { const y = why(u); return `<label class="${y ? 'no' : ''}"><input type="checkbox" data-c="plu:${u.id}" ${plan.ids.has(u.id) && !y ? 'checked' : ''} ${y ? 'disabled' : ''}>${badge(u, 32)}<span>${esc(u.n)}${y ? `<br><small class="bad">${y}</small>` : `<br><small class="mu">疲劳 ${Math.round(u.fat)}，弹药 ${Math.round(u.amm)}</small>`}</span>${N(S.cv(u, 'a').toFixed(1))}</label>`; }).join('')}`).join('')}</div><div><h5 style="margin:10px 0 3px;font-weight:500;font-size:13px" class="mu">敌情</h5>${fr.length ? `<p class="am" style="margin:0 0 6px">附近有 ${N(fr.length)} 支敌军预备队，最多两支会赶来增援，把握里已经算进去</p>` : ''}${d < 2 ? '<p>只知道这里有敌军活动，建议先派飞机侦察。</p>' : F.map(u => `<div class="row" style="padding:5px 0;border-top:1px solid #2f3428;flex-wrap:nowrap">${badge(u, 32, d)}<span style="flex:1">${esc(d >= 3 ? u.n : TOE[u.t].n)}<br><small class="mu">约 ${wan(blur(S.men(u), u, d))}人${u.iso ? '，被围' : ''}</small></span>${N(blur(S.cv(u, 'd'), u, d).toFixed(1))}</div>`).join('')}</div></div>`, f: `<button data-a="close">取消</button><button class="war" data-a="assault" ${J.length ? '' : 'disabled'}>发起进攻</button>` };
}
on({ pl: ([k, v], t) => { plan[k] = v == null ? t.checked : v === '1'; draw(); }, plu: ([id], t) => { t.checked ? plan.ids.add(+id) : plan.ids.delete(+id); draw(); }, plf: () => { const f = force(plan.h); if (f) { plan.ids = new Set(f.us.map(u => u.id)); plan.delib = f.delib; } draw(); }, plh: ([k]) => { const L = candidates(plan.h).filter(u => (k === 'all' || u.h === +k) && canAttack(u, plan.h, plan.delib)), a = L.every(u => plan.ids.has(u.id)); for (const u of L) a ? plan.ids.delete(u.id) : plan.ids.add(u.id); draw(); } });

const W = { rep, army: armyWin, unit, oob, sup, air, prod, rein, loss, bat, vic, help, sys, choice, duty, wx: wxWin };
export const show = k => { if (k === 'rep') st.rep = 'key'; if (k === 'vic') { st.vic = 'now'; st.annAll = 0; } open(k, W[k]); };
export const helpAt = k => { st.help = k; show('help'); };
export { topWin, close, I, depotCap, ratio };
