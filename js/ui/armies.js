// 集团军窗口：任务、战役准备、编组与分工
import { M, dist, placeName } from '../engine/geo.js';
import * as S from '../engine/state.js';
import { G } from '../engine/state.js';
import { stiff, ORD, COST, armies, armyOf, rosters, order, prep, orderText, summary, center, onLine } from '../engine/army.js';
import { V, selUnits } from './view.js';
import { badge } from './counter.js';
import * as Net from '../net/room.js';
import { act, on, open, draw, close, closeAll, esc, wan, nf, pc, N, bar, col, toast } from './ui.js';

const st = { cur: 0, merge: 0 };
/** 从北到南排列的集团军汇总 */
function list(s) { const R = rosters(s); return armies(s).map(q => { const x = summary(q, R.get(q.id) || []); x.c = x.n ? center(x.L) : q.h; x.fill = x.L.reduce((a, u) => a + S.pct(u), 0) / Math.max(1, x.n); x.idle = x.L.filter(u => !u.moved && u.mp >= 4 && u.st < 2).length; return x; }).sort((a, b) => !a.n - !b.n || M.cy[a.c] - M.cy[b.c]); }
const own = q => !Net.R || q.pl == null || q.pl === Net.R.me;
const over = q => (q.nd || 0) > S.cmdCap(q);
const can = () => !V.busy && !G.over && G.side === V.me;
export function armyWin() {
  const s = V.me, L = list(s), dis = can() ? '' : 'disabled', team = Net.R && Net.mates(s).length > 1, x = L.find(z => z.q.id === st.cur), ord = L.filter(z => order(z.q) !== 'free' && z.n && own(z.q)).length;
  const row = z => { const q = z.q, o = order(q); return `<div class="arm ${q.id === st.cur ? 'on' : ''}"><button class="hd" data-a="armsel:${q.id}" aria-expanded="${q.id === st.cur}">${badge(q, 34)}<span><b>${esc(q.n)}</b><small class="mu">${esc(S.leaderOf(q)?.n || '职位空缺')}${z.n ? `，${esc(placeName(z.c))}` : ''}${team && q.pl != null ? `，<span class="am">${esc(Net.nameOf(q.pl))}指挥</span>` : ''}</small></span><span class="o o-${o}">${esc(orderText(q))}</span><span class="pr">${bar(prep(q), col(prep(q) + 20))}${N(Math.round(prep(q)))}<small class="mu">准备</small></span><span class="r" ${over(q) ? `title="直属 ${q.nd} 个，最多能顺畅指挥 ${S.cmdCap(q)} 个"` : ''}>${N(z.n, over(q) ? 'bad' : '')}<small class="mu">师旅</small></span><span class="r">${N(Math.round(z.a))}<small class="mu">进攻</small></span><span class="r">${N(Math.round(z.d))}<small class="mu">防御</small></span><span class="r w">${N(Math.round(z.sup), z.sup < 40 ? 'bad' : '')}<small class="mu">补给</small></span></button>${q.id === st.cur ? detail(z, dis, team) : ''}</div>`; };
  return { t: '集团军', w: 1000, h: `<p class="mu" style="margin:0 0 10px">给集团军下达任务后，可以让参谋部执行，也可以自己动手。准备度越高，进攻加成越大，最多加 22%；任务不是“进攻”时只发挥一半。</p><div class="row" style="margin-bottom:12px"><button data-a="armsug" ${dis}>请参谋部拟定任务</button><button class="pri" data-a="armrun" ${dis || (ord ? '' : 'disabled')}>执行全部任务${ord ? `（${ord}）` : ''}</button><button data-a="armfree" ${dis || (ord ? '' : 'disabled')}>全部改为自主</button><button data-a="tidy" ${dis}>就近改隶</button><button data-a="layerarmy">在地图上显示分界</button></div>${L.map(row).join('') || '<p class="mu">没有集团军。选中两个以上师旅，在右侧点“组建集团军”。</p>'}` };
}
function detail(z, dis, team) {
  const q = z.q, o = order(q), mine = own(q), d = dis || (mine ? '' : 'disabled');
  return `<div class="det"><div class="ords">${Object.entries(ORD).map(([k, v]) => `<button class="${o === k ? 'on' : ''}" data-a="armord:${q.id}:${k}" ${d} title="${v.d}">${v.n}</button>`).join('')}</div><p class="mu">${ORD[o].d}。${o === 'att' && stiff(q.s) ? '1942 年 11 月以前，苏军参谋部只做正面突破，纵深穿插要你亲自指挥。' : ''}${mine ? '' : `现由${esc(Net.nameOf(q.pl))}指挥，你不能更改。`}</p>
  <div class="kv">${[['兵力', wan(z.men)], ['坦克', nf(z.tk)], ['平均满员', pc(z.fill), z.fill < .6 ? 'bad' : ''], ['一线单位', z.front], ['当面敌军战力', z.en ? '约 ' + Math.round(z.en / 5) * 5 : '无'], ['被围', z.iso, z.iso ? 'bad' : ''], ['超出指挥范围', z.far, z.far ? 'bad' : ''], ['直属 / 上限', `${q.nd || 0}/${S.cmdCap(q)}`, over(q) ? 'bad' : ''], ['未行动', z.idle], ...q.ao?.L ? [['已到防线', `${onLine(q, z.L)}/${z.n}`]] : []].map(([n, v, c]) => `<div>${N(v, c)}${n}</div>`).join('')}</div>
  <div class="row"><button class="pri" data-a="armrun:${q.id}" ${d || (o === 'free' || !z.n ? 'disabled' : '')}>执行任务</button><button data-a="goto:${z.c}" ${z.n ? '' : 'disabled'}>在地图上查看</button>${q.ao?.h >= 0 ? `<button data-a="goto:${q.ao.h}">${o === 'ret' ? '查看防线' : '查看目标'}</button>` : ''}<button data-a="dossier:${q.id}">司令部与换将</button><button data-a="armmrg:${q.id}" ${d}>并入其他集团军</button>${team ? `<label class="row">指挥 <select data-c="armgive:${q.id}" ${dis}><option value="">共同指挥</option>${Net.mates(V.me).map(p => `<option value="${p.p}" ${q.pl === p.p ? 'selected' : ''}>${esc(p.n)}</option>`).join('')}</select></label>` : ''}</div>
  ${st.merge === q.id ? `<h3 class="sec">并入哪个集团军（${COST.merge} 行政点，${esc(q.n)}随后撤销）</h3><div class="row">${near(q.s, z.c, q).map(p => `<button class="sm" data-a="armmrg2:${q.id}:${p.id}">${esc(p.n)}</button>`).join('')}</div>` : ''}
  <details><summary class="mu" style="cursor:pointer;padding:8px 0 4px">下辖部队</summary><table>${z.L.sort((a, b) => S.cv(b) - S.cv(a)).map(u => `<tr data-a="gounit:${u.id}"><td style="width:36px">${badge(u, 26)}<td>${esc(u.n)}${u.iso ? ' <span class="bad">被围</span>' : ''}<td class="r n">${S.cv(u, 'a').toFixed(1)} / ${S.cv(u, 'd').toFixed(1)}<td class="r n">满员 ${pc(S.pct(u))}<td class="r n">机动 ${Math.floor(u.mp)}</tr>`).join('')}</table></details></div>`;
}
const near = (s, h, not) => armies(s).filter(p => p !== not && own(p)).sort((a, b) => dist(a.h, h) - dist(b.h, h)).slice(0, 10);
function joinWin() { const us = selUnits().filter(u => u.t !== 'hq'); if (!us.length) return { t: '调入集团军', h: '<p class="mu">没有选中的部队。</p>' }; const c = Math.ceil(us.length / 3); return { t: '调入集团军', w: 560, h: `<p>${us.map(u => esc(u.n)).join('、')}将改由新的集团军直接指挥，需要 ${c} 行政点，现有 ${N(Math.floor(G.pool[V.me].ap))}。</p><table>${near(V.me, us[0].h).map(q => `<tr><td style="width:36px">${badge(q, 28)}<td><b>${esc(q.n)}</b><td class="mu">${esc(orderText(q))}<td class="r n">${dist(q.h, us[0].h) * 25} 公里<td class="r"><button class="sm" data-a="joindo:${q.id}" ${us.every(u => armyOf(u) === q) ? 'disabled' : ''}>调入</button></tr>`).join('')}</table>` }; }

on({
  army: ([id]) => { st.cur = +id; st.merge = 0; open('army', armyWin); document.querySelector('.arm.on')?.scrollIntoView({ block: 'nearest' }); }, armsel: ([id]) => { st.cur = st.cur === +id ? 0 : +id; st.merge = 0; draw(); },
  armord: ([id, o]) => { if (ORD[o].t) { const q = S.U(+id), x = rosters(q.s).get(q.id); closeAll(); const m = ORD[o].t > 1 ? 'ret' : 'target'; V.tgt = { id: +id, o }; V.dig = -1; V.digL = null; V.mode = m; V.sel = []; if (x) act.goto([center(x)]); V.mode = m; act.redraw(); } else V.do('order', [+id, o]); },
  armsug: async () => { const r = await V.do('suggest', []); if (!r.err) toast(`已为 ${r.n} 个集团军拟定任务，可以逐个修改`); },
  armfree: async () => { for (const q of armies(V.me)) if (own(q) && order(q) !== 'free') { const r = await V.do('order', [q.id, 'free']); if (r.err) break; } },
  armrun: ([id]) => act.runarmy(id ? +id : 0), armmrg: ([id]) => { st.merge = st.merge === +id ? 0 : +id; draw(); },
  armmrg2: async ([a, b]) => { const n = S.U(+a).n, r = await V.do('unite', [+a, +b]); if (!r.err) { st.cur = +b; st.merge = 0; toast(`${n}已撤销`); draw(); } },
  armgive: ([id], t) => V.do('give', [+id, t.value === '' ? null : +t.value]),
  mkarmy: async () => { const r = await V.do('mkarmy', [selUnits().filter(u => u.t !== 'hq').map(u => u.id)]); if (!r.err) { toast(`${r.n}组建完成`); act.army([r.id]); } },
  joinpick: () => open('join', joinWin), joindo: async ([id]) => { const r = await V.do('join', [+id, selUnits().filter(u => u.t !== 'hq').map(u => u.id)]); if (!r.err) { close('join'); toast(`已调入${S.U(+id).n}`); } },
});
