// 常驻界面：顶栏、窗口栏、图层、模式栏、右侧信息栏
import { M, TER, COUNTRY, placeName, dist } from '../engine/geo.js';
import { TOE } from '../data/toe.js';
import { AIR, ROLEN } from '../data/equip.js';
import * as S from '../engine/state.js';
import { G, X } from '../engine/state.js';
import { WXN, railCost, railReach } from '../engine/move.js';
import { digs, digWhy, digLeft } from '../engine/works.js';
import { depotCap, PRI, autoP, seaF, expWhy, expCost, XMAX } from '../engine/supply.js';
import { MISSION, STAND, dirText, total } from '../engine/air.js';
import { vp } from '../engine/turn.js';
import { conq, FALL } from '../engine/conquest.js';
import { landing, BREAK } from '../engine/forecast.js';
import { legend } from './tint.js';
import { V, det, selUnits, blur } from './view.js';
import { badge } from './counter.js';
import { armyOf, isArmy, orderText, prep } from '../engine/army.js';
import { SEAS, shut, portSea, dock, boardWhy, landWhy, seaLeft, beaches, landLoss } from '../engine/sea.js';
import { isPara, dropWhy, dropLoss, airFed, DR } from '../engine/drop.js';
import * as Net from '../net/room.js';
import { ready, resRange, reserves } from '../engine/reserve.js';
import { ease } from '../engine/threat.js';
import { targets, ratio, pct, risks, holes, gapTxt, peril } from './odds.js';
import { $, esc, wan, nf, pc, N, bar, col } from './ui.js';

const I = {
  army: 'M3 5h10v6H3zM5 11v9M3 5l10 6M13 5L3 11M15 16h6M18 13l3 3-3 3',
  rep: 'M5 3h9l4 4v14H5zM14 3v4h4M8 12h7M8 16h7', unit: 'M3 6h18v12H3zM3 6l18 12M21 6L3 18', oob: 'M9 3h6v4H9zM3 17h6v4H3zM15 17h6v4h-6zM12 7v5M6 17v-5h12v5', sup: 'M2 7h11v9H2zM13 10h5l3 3v3h-8M6 19a2 2 0 100-4 2 2 0 000 4M17 19a2 2 0 100-4 2 2 0 000 4', air: 'M12 2l1.500 7L22 13v2l-8.500-2-.5 5 3 2v1.500L12 21l-4 .5V20l3-2-.5-5L2 15v-2l8.500-4z', prod: 'M3 21V10l6 4v-4l6 4V4h5v17zM7 18h2M12 18h2', rein: 'M4 12h12M11 6l6 6-6 6M20 4v16', loss: 'M12 3a7 7 0 00-4 12.500V19h8v-3.500A7 7 0 0012 3M9.500 10.500h.01M14.500 10.500h.01M10.500 19v2M13.500 19v2', bat: 'M4 4l12 12M20 4L8 16M4 20l4-4M20 20l-4-4M3 15l6 6M21 15l-6 6', vic: 'M6 3h12v6a6 6 0 01-12 0zM6 5H3v2a3 3 0 003 3M18 5h3v2a3 3 0 01-3 3M12 15v4M8 21h8', help: 'M4 4h7a2 2 0 012 2v15a2 2 0 00-2-2H4zM20 4h-5a2 2 0 00-2 2v15a2 2 0 012-2h5z', sys: 'M4 7h10M18 7h2M4 12h3M11 12h9M4 17h10M18 17h2M14 5v4M7 10v4M14 15v4',
};
export const WINS = [['rep', '周报'], ['army', '集团军'], ['unit', '部队'], ['oob', '序列'], ['sup', '后勤'], ['air', '空军'], ['prod', '生产'], ['rein', '增援'], ['loss', '损失'], ['bat', '战斗'], ['vic', '胜负'], ['help', '手册'], ['sys', '系统']];
export const LAY = [['', '地形图'], ['sup', '补给'], ['fort', '工事'], ['wx', '天气'], ['ter', '地形'], ['cv', '战力'], ['det', '敌情'], ['vp', '胜利点'], ['army', '集团军'], ['chg', '战线变化'], ['odd', '胜算'], ['dan', '险情']];
const LMAIN = ['', 'sup', 'odd', 'dan', 'chg', 'det', 'vp']; // 常用图层，其余收在“更多”里
const FI = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13ZM15.5 15.5 21 21"/></svg>';
export function drawRail() { $('#rail').innerHTML = WINS.map(([k, n]) => `<button data-a="win:${k}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}"/></svg>${n}</button>`).join('') + `<button class="mf" data-a="find">${FI}查找</button>`; }
export function drawLayers() { $('#layers').classList.toggle('all', !!V.opt.lay); $('#layers').innerHTML = `<button data-a="laytog" class="lt ${V.layer ? 'on' : ''}">图层${V.layer ? '：' + LAY.find(x => x[0] === V.layer)[1] : ''}</button>` + LAY.map(([k, n], i) => `<button data-a="layer:${k}" class="${V.layer === k ? 'on' : ''}${LMAIN.includes(k) ? '' : ' ex'}" ${i < 10 ? `title="快捷键 ${(i + 1) % 10}"` : k === 'odd' ? 'title="快捷键 O"' : k === 'dan' ? 'title="快捷键 X"' : ''}>${n}</button>`).join('') + '<button data-a="laymore" class="mo"></button>'; drawLeg(); }

/** 当前图层的图例 */
export function drawLeg() {
  const L = V.layer ? legend(V.layer, V.me) : [], e = $('#leg'), t = L.map(([c, n, s]) => `<span>${c ? `<i class="${s || ''}" style="--c:${c}"></i>` : ''}${n}</span>`).join(''); e.hidden = !t; if (e.innerHTML !== t) e.innerHTML = t;
}
export function drawTop() {
  drawLeg();
  const d = S.dateOf(G.turn), e = new Date(+d + 6 * S.DAY), v = vp(), P = G.pool[V.me], ztxt = ['中欧', '北方', '中央', '南方', '黑海'];
  $('#top').innerHTML = `<div class="ttl">东线风云</div>
  <div class="cell date">${N(`${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日至${e.getUTCMonth() === d.getUTCMonth() ? '' : e.getUTCMonth() + 1 + '月'}${e.getUTCDate()}日`)}<small>${esc(G.name)}，第 ${G.turn} 周${conq() ? '，征服模式' : `，共 ${G.T} 周`}</small></div>
  <div class="cell wx hide1" role="button" tabindex="0" data-a="win:wx" title="天气预报" style="cursor:pointer">${ztxt.map((z, i) => `<span>${z}<b>${WXN[G.wx[i]]}</b></span>`).join('')}</div>
  <div class="cell" role="button" tabindex="0" data-a="win:vic" style="cursor:pointer">${conq() && G.ev.w ? `<div class="wills">${[0, 1].map(s => `<span class="${s ? 'so' : 'ax'}">${s ? '苏联' : '轴心'}<i><b style="width:${G.ev.w[s]}%"></b><em style="left:${FALL}%"></em></i>${N(Math.round(G.ev.w[s]), G.ev.w[s] < 40 ? 'bad' : '')}</span>`).join('')}</div>` : `<small><span class="ax">轴心 ${N(v.a)}</span>　<span class="so">苏联 ${N(v.s)}</span></small><div class="vpbar"><i style="width:${v.a / Math.max(1, v.t) * 100}%"></i></div><small>胜利点</small>`}</div>
  <div class="cell hide2" title="用于改隶、换将、组建部队">${N(Math.floor(P.ap))}<small>行政点</small></div>
  <div class="cell hide2" title="本周剩余的铁路输送能力">${N(Math.floor(P.railcap || 0))}<small>铁路运力</small></div>
  <div class="cell hide2" title="卡车满足率，影响补给送达">${N(pc(P.truckF ?? 1))}<small>卡车保障</small></div>
  <div class="sp"></div>
  <button class="tf" data-a="find" title="查找城市、部队、将领（快捷键 /）" aria-label="查找">${FI}</button>
  ${endBtn()}`;
}
function endBtn() {
  if (Net.R && !G.over && Net.R.ph?.k === 'play' && Net.R.ph.s === V.me && Net.me()?.done) return '<button class="end" data-a="undone">继续部署</button>';
  return `<button class="end pri" data-a="end" ${V.busy || G.over || G.side !== V.me ? 'disabled' : ''}>${G.over ? '战役结束' : V.busy ? (G.side === V.me ? '参谋部行动中' : '对方行动中') : Net.R && Net.mates(V.me).length > 1 ? '完成本周' : '结束本周'}</button>`;
}
/** 海运模式的提示：能去哪，不能登陆时说明原因 */
function seaHint() {
  const us = selUnits(), e = boardWhy(us); if (e) return e; const L = [...(V.sea || [])].map(x => x[1].k), p = L.includes('port'), l = L.includes('land'), k = dock(us[0].h, V.me), w = landWhy(us);
  return `${[p && '蓝色港口可以运到', l && '橙色海岸可以登陆'].filter(Boolean).join('，') || '没有能去的地方'}${l ? '' : w ? `。${w}` : '。附近没有能登陆的海岸'}。${SEAS[k - 1]}船队余 ${Math.floor(seaLeft(V.me, k))}`;
}
export function drawMode() {
  const el = $('#modebar'); if (V.busy || G.over) { el.innerHTML = G.over ? '<button class="pri" data-a="win:vic">查看战役结局</button>' : ''; el.hidden = !G.over; return; } el.hidden = false;
  const B = (k, n, key) => `<button data-a="mode:${k}" class="${V.mode === k ? 'on' : ''}">${n}<kbd>${key}</kbd></button>`; let h = B('move', '移动<u>与进攻</u>', 'M') + B('rail', '铁路<u>运输</u>', 'R') + B('air', '航空<u>任务</u>', 'A'), hint = '';
  if (['target', 'repair', 'march', 'dig', 'ret', 'sea', 'drop'].includes(V.mode)) { el.innerHTML = `<span class="hint show">${V.mode === 'drop' ? dropWhy(selUnits()) || (V.drop?.size ? `空降：点选橙色范围内的敌后目标，最远 ${DR * 25} 公里` : '航程内没有能空降的敌占区') : V.mode === 'sea' ? seaHint() : V.mode === 'ret' ? `${esc(S.U(V.tgt?.id)?.n || '')}退守：${V.dig < 0 ? '点选防线一端' : `从${esc(placeName(V.dig))}开始，点选另一端`}` : V.mode === 'dig' ? V.dig < 0 ? '修防线：点选一端' : `从${esc(placeName(V.dig))}开始，点选另一端` : V.mode === 'march' ? '行军：在己方后方点选目的地' : V.mode === 'target' ? `${esc(S.U(V.tgt?.id)?.n || '')}：在地图上点选目标` : '点选要修通的铁路目标格'}</span><button data-a="modex">取消</button>`; return; }
  if (V.mode === 'air') { const a = G.air.find(x => x.id === V.air); h += '<i class="sep"></i>' + Object.entries(MISSION).map(([k, m]) => `<button data-a="mis:${k}" class="${V.mis === k ? 'on' : ''}" title="${m.d}">${m.n}</button>`).join('') + `<button data-a="mis:base" class="${V.mis === 'base' ? 'on' : ''}">转场</button><i class="sep"></i><button data-a="misrep" class="${V.rep ? 'on' : ''}" title="把这个任务定为长期任务，每周自动对目标附近执行">每周重复</button>`; hint = a ? V.rep && STAND.includes(V.mis) ? `${a.n}：点选每周${MISSION[V.mis].n}的地区` : `${a.n}：${a.dir ? `长期任务是${dirText(a)}。` : ''}点选目标格` : '点选一个航空队的机场'; }
  else if (V.mode === 'rail') { const us = selUnits(); hint = us.length ? (V.rail?.size > 1 ? `需运力 ${us.reduce((a, u) => a + railCost(u), 0)}，点选蓝色范围内的目的地` : '该部队不在连通的铁路上') : '先选中要装车的部队'; }
  else { const n = S.divs(V.me).filter(u => u.mp >= 4 && !u.moved && !u.hd && u.mt == null && u.st !== 3).length; hint = V.sel.length ? '点黄色范围移动，点红色格进攻' : `尚有 ${n} 个单位未行动`; }
  h += V.mode === 'air' ? `<span class="hint show">${hint}</span>` : `<i class="sep"></i><button data-a="next">下一个<u>单位</u><kbd>空格</kbd></button>${Net.R ? '' : `<button data-a="undo" ${V.undo?.length ? '' : 'disabled'}>撤销<u>移动</u><kbd>Z</kbd></button>`}<button data-a="deleg" title="由参谋部安排其余部队的行动"><u>参谋</u>代行<kbd>T</kbd></button><span class="hint ${V.mode === 'move' ? '' : 'show'}">${hint}</span>`; el.innerHTML = h;
}
const meter = (n, v) => `<span style="--v:${Math.max(0, Math.min(100, v))}%;--c:${col(n === '疲劳' ? 100 - v * 1.3 : v)}">${n} ${Math.round(v)}<i></i></span>`;
export const STN = ['', '整补中', '溃退', '未参战'];
const ar = (u, q) => { const a = armyOf(u); return a ? `　<button class="sm" data-a="army:${a.id}">${a === q ? '' : esc(a.n) + '，'}${esc(orderText(a))}</button>` : ''; };
export function unitCard(u, d = 4) {
  const own = u.s === V.me, on = V.sel.includes(u.id), T = TOE[u.t], b = v => blur(v, u, d);
  if (d < 2) return `<div class="uc">${badge(u, 38, 1)}<h4>不明部队</h4><span></span><span class="sub">需要侦察或接触才能判明</span></div>`;
  const q = S.hqOf(u), l = S.leaderOf(u);
  if (u.t === 'hq') return `<div class="uc ${on ? 'on' : ''}" role="button" tabindex="0" data-a="${own ? 'pick' : 'dossier'}:${u.id}">${badge(u, 38, d)}<h4>${esc(u.n)}</h4><span class="cv">${own ? `<small>机动 ${Math.floor(u.mp)}</small>` : ''}</span><span class="sub">${l ? `${esc(l.n)}　指挥范围 ${S.cmdRange(u) * 25} 公里${u.lv < 3 ? `　直属 <span class="${u.nd > S.cmdCap(u) ? 'bad' : ''}">${N(`${u.nd || 0}/${S.cmdCap(u)}`)}</span>` : ''}` : ''}</span>${own ? `<span class="sub">${isArmy(u) ? `${esc(orderText(u))}，准备 ${N(Math.round(prep(u)))}　<button class="sm" data-a="army:${u.id}">集团军任务</button> ` : ''}<button class="sm" data-a="dossier:${u.id}">司令部详情</button></span>` : ''}</div>`;
  const [a, df] = [b(S.cv(u, 'a')), b(S.cv(u, 'd'))].map(x => x.toFixed(x < 10 ? 1 : 0)); const far = q && u.h >= 0 && dist(q.h, u.h) > S.cmdRange(q);
  return `<div class="uc ${on ? 'on' : ''}" role="button" tabindex="0" data-a="${own ? 'pick' : 'dossier'}:${u.id}">${badge(u, 38, d)}<h4>${esc(d >= 3 ? u.n : T.n)} <small class="mu">${u.st ? `<span class="${u.st === 2 ? 'bad' : 'am'}">${STN[u.st]}</span>` : ''}${u.iso ? ' <span class="bad">被围</span>' : ''}${own && u.hd ? ' 待命' : ''}${own && u.mt != null ? ` <span class="am">行军至${esc(placeName(u.mt))}</span>` : ''}</small></h4><span class="cv">${d >= 3 ? `${a}<small> 攻 </small>${df}<small> 防</small>` : ''}</span>
  <span class="sub">${d >= 3 ? `${d >= 4 ? '' : '约 '}${wan(b(S.men(u)))}人${S.tanks(u) ? `，坦克 ${nf(b(S.tanks(u)))}` : ''}，火炮 ${nf(b(S.guns(u)))}` : '兵力不详'}</span>
  ${own ? `<span class="sub">${q ? `<span class="${far ? 'bad' : ''}">${esc(q.n)}${far ? '（超出指挥范围）' : ''}</span>${ar(u, q)}` : '无上级'}　<span style="white-space:nowrap">机动 ${N(Math.floor(u.mp))}/${u.mpm}</span>　<button class="sm" data-a="dossier:${u.id}">详情</button></span><div class="meters">${meter('满员', S.pct(u) * 100)}${meter('补给', u.sup)}${meter('油料', u.fuel)}${meter('弹药', u.amm)}${meter('疲劳', u.fat)}</div>` : ''}</div>`;
}
export function drawSide() {
  const el = $('#side'), h = V.hex; const top = el.scrollTop, same = el.dataset.h === String(h); el.dataset.h = h;
  if (h < 0 || h == null) { el.innerHTML = `<div class="empty"><h3>战场态势</h3>点选地图上的格子，这里会显示地形、城市和驻军。</div>${recentLog(14)}`; return; }
  const c = M.cityAt.get(h), T = TER[M.ter[h]], own = G.own[h], d = det(h), mine = S.at(h).filter(u => u.s === V.me), foe = S.at(h).filter(u => u.s !== V.me), land = M.land[h];
  let s = `<div class="hexh"><h2>${esc(land ? placeName(h) : T.n)}</h2><div class="tags"><span>${T.n}，防御 <b>×${S.terMul(h).toFixed(2)}</b></span>${land ? `<span class="${own ? 'so' : 'ax'}">${S.sname[own]}控制</span><span>${COUNTRY[M.cty[h]] || ''}</span><span>${WXN[G.wx[M.zone[h]]]}</span>` : ''}${G.fort[h] >= .5 && (own === V.me || d >= 2) ? `<span>工事 <b>${G.fort[h].toFixed(1)}</b> 级</span>` : ''}${M.rail[h] ? `<span>${G.rail[h] > 0 ? '<span class="bad">铁路毁坏</span>' : '铁路完好'}</span>` : ''}${mine.length ? `<span>堆叠 <b>${S.stackPts(h)}</b>/6</span>` : ''}</div></div>`;
  let ct = ''; // 城市与补给站：格内有我方部队时排在部队后面，手机上不用翻过去才看到部队
  if (c) { const q = G.city[c.id]; ct += `<div class="city"><div>${N(c.pop * 10 >= 1 ? wan(c.pop * 1e5) : '少量')}人口</div><div>${N(c.ind || 0)}工业</div><div>${N(vp().L.find(x => x[0].id === c.id)?.[1] || 0)}胜利点</div><div>${N(Math.round(q.d) + '%', q.d > 40 ? 'bad' : '')}损毁</div></div>`; }
  const dp = G.dep[V.me][h]; if (dp && own === V.me) ct += `<div class="acts" style="display:block;font-size:13px;color:var(--mu)">补给站　库存 ${N(nf(dp.st))} 吨　本周到货 ${N(nf(dp.in || 0))}　需求 ${N(nf(dp.dem || 0))}<div class="row" style="margin-top:5px;gap:3px">优先级 ${priBtns(dp, h)}</div>${dp.rd >= 0 ? `<div class="row" style="margin-top:5px">每周最多接收 ${N(nf(depotCap(h, V.me, dp.rd)))} 吨　${expBtn(dp, h)}</div>` : ''}${seaF(h) < 1 || G.sg?.[M.cityAt.get(h)?.id] ? `<div style="margin-top:5px" class="${seaF(h) < 1 ? 'bad' : 'am'}">孤立港口第 ${N(G.sg[M.cityAt.get(h).id])} 周，海运只能送到正常的 ${N(Math.round(seaF(h) * 100) + '%')}</div>` : ''}</div>`;
  if (!dp && own === V.me && !G.box && portSea(h) && shut(h, V.me)) ct += '<div class="acts"><span class="am">船队被封锁在芬兰湾里，到芬兰退出战争为止，这座港口得不到海运补给，要靠铁路。</span></div>';
  if (!mine.length) s += ct;
  if (mine.length && !V.busy) {
    const us = selUnits().filter(u => u.h === h), dv = us.filter(u => u.t !== 'hq'); let b = `<button data-a="selall">全选</button>`;
    if (us.length) b += us.some(u => u.mt != null) ? '<button class="on" data-a="unmarch">取消行军</button>' : `<button data-a="march" title="选一个远处的目的地，每周自动赶路">行军</button>`;
    if (dv.length) { b += `<button data-a="hold" class="${dv.every(u => u.hd) ? 'on' : ''}" title="不再出现在“下一个单位”里，参谋部也不调动">待命</button>`; b += `<button data-a="refit" class="${dv.every(u => u.st === 1) ? 'on' : ''}" title="优先补员，进攻力不变但不宜出击">整补</button>`; if (dv.some(u => u.iso)) b += '<button class="pri" data-a="breakout" title="附近被围的部队集中到离友军最近的一侧，合力打开缺口">合力突围</button>'; let x = ''; if (M.rail[h]) x += `<button data-a="mode:rail">铁路运输</button>`; if (c && dv.some(isPara)) b += `<button data-a="mode:drop" class="${V.mode === 'drop' ? 'on' : ''}" title="从己方城市起飞，投到敌后">空降</button>`; if (!G.box && dock(h, V.me)) b += `<button data-a="mode:sea" class="${V.mode === 'sea' ? 'on' : ''}" title="运到同一片海上的己方港口，或在附近的敌方海岸登陆">海运</button>`; if (dv.length >= 2) x += '<button data-a="mkarmy" title="用选中的部队新建集团军，12 行政点">组建集团军</button>'; x += '<button data-a="joinpick" title="把选中的部队调入另一个集团军">调入集团军</button>'; if (dv.length === 3 && dv.every(u => ['sr42', 'sr43', 'sg43'].includes(u.t)) && S.ym() >= '4211') x += '<button data-a="merge">合编步兵军</button>'; b += `<button data-a="actmore" class="${V.more ? 'on' : ''}" aria-expanded="${!!V.more}">${V.more ? '收起' : '更多'}</button>`; if (V.more) b += x; }
    if (c && V.me === 1 && c.ind && M.cty[h] === 'S' && !G.box && (G.city[c.id].ev || 0) < 100) b += `<button data-a="evac:${c.id}">疏散工业 ${Math.round(G.city[c.id].ev || 0)}%</button>`; s += `<div class="acts">${b}</div>`; const rk = risks().get(h); if (rk != null) s += `<div class="fcst">防线${['<span class="ok">稳固', '<span class="am">需留意', '<span class="bad">危险', '<span class="bad">很危险'][peril(rk)]}</span>，敌我战力约 ${ratio(rk / ease(V.me))}${(n => n ? `，身后有 ${N(n)} 支预备队可来增援` : '')(reserves(h, V.me).length)}</div>`; else if (dv.length) s += resTxt(dv); if (dv.length && !dv.some(u => u.iso && airFed(u))) s += `<div class="fcst">${landTxt(dv, [h])}</div>`;
  } else if (c && own === V.me && V.me === 1 && c.ind && M.cty[h] === 'S' && !G.box && (G.city[c.id].ev || 0) < 100) s += `<div class="acts"><button data-a="evac:${c.id}">疏散工业 ${Math.round(G.city[c.id].ev || 0)}%</button></div>`;
  const bc = beaches(V.me).find(b => b.h === h); if (bc) s += `<div class="acts"><span class="am">滩头阵地，${bc.to > G.turn ? `海运还能维持 ${N(bc.to - G.turn)} 周` : '本周之后海运停止'}。要尽快夺取港口或与主力会合。</span></div>`;
  const fd = mine.find(u => u.iso && airFed(u)); if (fd) s += `<div class="acts"><span class="am">${fd.ad > G.turn ? `空投补给还能维持 ${N(fd.ad - G.turn)} 周` : '空投补给已经停止'}，要尽快与地面部队会合。</span></div>`;
  const ord = L => L.slice().sort((a, b) => (a.t === 'hq') - (b.t === 'hq') || S.cv(b, 'd') - S.cv(a, 'd')); s += ord(mine).map(u => unitCard(u)).join(''); if (mine.length) s += ct;
  if (foe.length) s += d < 1 ? '' : ord(d < 2 ? foe.slice(0, 1) : foe).map(u => unitCard(u, d)).join('');
  for (const a of G.air) if (a.h === h && (a.s === V.me || d >= 2)) s += `<div class="uc" role="button" tabindex="0" data-a="airsel:${a.id}"><svg viewBox="0 0 24 24" width="38" height="38" style="grid-row:1/4;fill:${a.s ? '#d9694d' : '#93a39f'}"><path d="${I.air}"/></svg><h4>${esc(a.n)}</h4><span class="cv">${a.s === V.me ? total(a) : '约' + Math.round(total(a) / 50) * 50}<small> 架</small></span><span class="sub">${a.s === V.me ? a.w.map(w => `${AIR[w.m].n} ${w.n}`).join('，') : Object.entries(a.w.reduce((o, w) => (o[ROLEN[AIR[w.m].role]] = 1, o), {})).map(x => x[0]).join('、')}</span></div>`;
  if (land && own === V.me && !G.over) { const Q = digs(V.me); if (Q[h] != null) s += `<div class="acts"><span class="mu">正在修工事，约 ${N(digLeft(h))} 周后完工${X.zoc[1 - V.me][h] ? '（敌军贴近，已停工）' : ''}</span> <button data-a="undig:${h}">停工</button></div>`; else if (!V.busy && !mine.length && !digWhy(V.me, h)) s += `<div class="acts"><button data-a="digmode:${h}" title="花行政点提前修一段工事，部队退下来就能用">从这里修防线</button></div>`; }
  if (!V.busy && own === V.me) { const z = holes().find(z => z.at === h); if (z) s += `<div class="fcst am">${gapTxt(z)}。先派一支部队守在这里，再看箭头有没有消失。</div>`; }
  if (land && !mine.length && !foe.length) s += `<div class="empty">此格没有${own === V.me ? '' : '发现'}部队。</div>`; if (foe.length && d < 1) s += '<div class="empty">敌情不明。</div>';
  el.innerHTML = s; el.scrollTop = same ? top : 0;
}
export const logVis = l => l.s === V.me || ['city', 'event', 'sur'].includes(l.k) || (l.k !== 'air' && l.h >= 0 && det(l.h) >= 2);
export function recentLog(n) { const L = G.log.filter(l => l.t >= G.turn - 1 && logVis(l)).slice(-n).reverse(); return `<div class="logbox"><h3>近况</h3>${L.map(l => `<p class="l${l.s}" ${l.h >= 0 ? `role="button" tabindex="0" data-a="goto:${l.h}"` : ''}>${esc(l.m)}</p>`).join('') || '<p class="mu">暂无消息。</p>'}</div>`; }
/** 后方部队能否充当预备队 */
function resTxt(us) {
  const D = X.fdist?.[V.me], n = us.filter(ready); us = us.filter(u => !TOE[u.t].stat && u.st < 2); if (!us.length || !D || D[us[0].h] > Math.max(...us.map(resRange))) return '';
  if (n.length) return `<div class="fcst"><span class="ok">预备队</span>：对方进攻 ${Math.max(...n.map(resRange)) * 25} 公里内的友军时，会赶去增援</div>`;
  const u = us[0], y = u.st === 1 ? '正在整补' : u.iso ? '已被围' : u.mp < u.mpm * .5 ? '剩余机动力不足一半' : u.fat >= 50 ? '过于疲惫' : u.sup < 30 ? '补给不足' : X.zoc[1 - V.me][u.h] ? '正与敌军对峙' : '本周已经出动过'; return `<div class="fcst">不能充当预备队：${y}</div>`;
}
/** 停在某格后的补给与后路预计 */
function landTxt(us, path) {
  us = us.filter(u => u.t !== 'hq'); if (!us.length || G.over) return ''; const { f, neck } = landing(us, path), n = '约 ' + N(Math.round(f * 20) * 5 + '%');
  return (f < 0 ? '<span class="bad">预计下周后路断绝，得不到补给</span>' : f < BREAK ? `<span class="bad">预计下周补给 ${n}，不够消耗</span>` : f < .65 ? `<span class="am">预计下周补给 ${n}，偏紧</span>` : `<span class="ok">预计下周补给 ${n}，够用</span>`) + (neck >= 7 ? `<br><span class="${neck >= 10 ? 'bad' : 'am'}">后路很窄，${neck >= 10 ? '很可能' : '有可能'}被切断</span>` : '');
}
/** 补给站优先级按钮 */
/** 扩建按钮：在建、已满、海运港口只显示状态 */
export const expBtn = (q, h, s = V.me) => q.rd < 0 || q.rd == null ? '' : q.xt ? `<span class="mu">${Math.max(1, q.xt - G.turn)} 周后建成</span>` : (q.x || 0) >= XMAX ? '<span class="mu">已扩到最大</span>' : `<button class="sm" data-a="dexp:${h}" ${expWhy(s, h) ? 'disabled' : ''} title="花行政点扩建，每周能多收四成物资，两周后建成">扩建（${expCost(q)} 点）</button>`;
export const priBtns = (q, h) => [['自动', -1], ['停', 0], ['低', 1], ['中', 2], ['高', 3], ['急', 4]].map(([n, i]) => `<button class="sm ${(autoP(q) ? -1 : q.p) === i ? 'on' : ''}" data-a="dpri:${h}:${i}">${n}</button>`).join('');
export function tipHtml(h) {
  const d = det(h), A = S.at(h), own = G.own[h] === V.me, T = TER[M.ter[h]]; if (!M.land[h]) return ''; let s = `<h4>${esc(placeName(h))}</h4><span class="mu">${T.n}，${WXN[G.wx[M.zone[h]]]}${G.fort[h] >= 1 && (own || d >= 2) ? `，工事 ${Math.floor(G.fort[h])} 级` : ''}</span>`;
  const L = A.filter(u => u.s === V.me || d >= 1); if (L.length) { const e = L[0].s !== V.me; if (e && d < 2) s += '<br>发现敌军活动'; else s += '<br>' + L.filter(u => u.t !== 'hq').slice(0, 5).map(u => `<span class="${u.s ? 'so' : 'ax'}">${esc(e && d < 3 ? TOE[u.t].n : u.n)}</span>${!e || d >= 3 ? ` ${N(blur(S.cv(u, 'd'), u, e ? d : 4).toFixed(1))}` : ''}`).join('<br>') + (L.some(u => u.t === 'hq') ? '<br>' + L.filter(u => u.t === 'hq').map(u => esc(u.n)).join('、') : ''); }
  const o = targets().get(h); if (o) s += `<br><span class="am">${o.sel ? `选中部队 ${ratio(o.sel.r)}，攻克把握${pct(o.sel.p)}` : '选中部队机动不足'}${o.all && o.all.n > (o.sel?.n || 0) ? `，周围 ${o.all.n} 个单位合力 ${ratio(o.all.r)}，把握${pct(o.all.p)}` : ''}</span>`;
  const st = V.mode === 'sea' && V.sea?.get(h); if (st) s += st.k === 'port' ? '<br><span class="am">海运到这里</span>' : `<br><span class="am">可以登陆，预计损失约 ${Math.round(landLoss(V.me, h, j => det(j) >= 1) * 100)}%</span>`;
  if (V.mode === 'drop' && V.drop?.has(h)) s += `<br><span class="am">可以空降，预计损失约 ${Math.round(dropLoss(V.me, h, j => det(j) >= 1) * 100)}%</span>`;
  if (V.mode === 'move' && V.path?.length > 1 && V.path.at(-1) === h) s += `<br>${landTxt(selUnits(), V.path)}`;
  return s;
}
export { I, bar, depotCap, PRI, railReach, X };
