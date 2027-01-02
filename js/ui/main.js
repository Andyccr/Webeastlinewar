// 启动、主菜单、回合流程与输入
import { M, loadMap, dist, nbs, placeName } from '../engine/geo.js';
import { TOE } from '../data/toe.js';
import { SCEN } from '../data/scen.js';
import { conq } from '../engine/conquest.js';
import { vp } from '../engine/turn.js';
import { risks } from './odds.js';
import * as S from '../engine/state.js';
import { G, X, rng } from '../engine/state.js';
import { reach, pathTo, railReach } from '../engine/move.js';
import { canAttack, estimate } from '../engine/combat.js';
import { autoAir, STAND, dirText } from '../engine/air.js';
import { network, isoCheck } from '../engine/supply.js';
import { beginSide, endSide, fdist, continueConquest, makePeace } from '../engine/turn.js';
import { aiTurn, runArmies, breakoutBy } from '../engine/ai.js';
import { may } from '../engine/cmd.js';
import { pending, daysLeft } from '../engine/choice.js';
import { digs, digWhy, digLeft, plan as planDig, trace, DIG } from '../engine/works.js';
import { armies, order, rosters, strays, LMAX } from '../engine/army.js';
import { seaReach, landLoss, portSea, LAP, LCD, BEACH } from '../engine/sea.js';
import { dropReach, dropLoss, DAP, DCD, DSUP, DRIFT } from '../engine/drop.js';
import * as Net from '../net/room.js';
import { send as send0 } from '../net/room.js';
import * as Lobby from './lobby.js';
import { V, det, selUnits, setReveal, clearReveal, saveOpt } from './view.js';
import * as Map2 from './map.js';
import { clearSprites } from './counter.js';
import { $, act, on, open, close, closeAll, isOpen, draw, toast, confirmBox, esc, N, D } from './ui.js';
import { drawRail, drawLayers, drawTop, drawMode, drawSide, tipHtml, LAY } from './panels.js';
import * as W from './windows.js';
import { COACH } from './help.js';
import * as Save from './save.js';
import { sfx } from './sound.js';
import { adjBtn, adjText, adjStore } from './adjust.js';
import { finder, resetFind } from './finder.js';
import * as Rec from './records.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
let run = 0; // 对局编号，离开对局时使后台流程失效

// ---------- 启动 ----------
async function boot() {
  try {
    const [j] = await Promise.all([fetch('assets/map.json' + (window.SEF_BUILD ? '?v=' + SEF_BUILD.map : '')).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }), document.fonts.load('700 20px "Sef Serif"', '东').catch(() => 0), document.fonts.load('600 20px "Barlow Condensed"', '1').catch(() => 0)]);
    loadMap(j); await Map2.initMap($('#map'), $('#mini')); drawRail(); drawLayers(); bindInput(); await menu(); $('#boot').remove(); window.SEF_BOOT?.ok(); offline(); const rm = new URLSearchParams(location.search).get('room'); if (rm) { history.replaceState(null, '', location.pathname); act.mp([rm.slice(0, 8)]); }
  } catch (e) { console.error(e); window.SEF_BOOT?.fail('地图没有载入，请检查网络。'); }
}
const m = { sid: 'road', side: 0, diff: 1, fow: true, mode: 'scen', hot: false };
addEventListener('sef-rec', () => { if (!$('#menu').hidden) drawMenu(); });
adjStore.menu = [() => m.adj, v => { m.adj = v; const y = $('#menu').scrollTop; drawMenu(); $('#menu').scrollTop = y; }];
adjStore.game = [() => G.adj, v => V.do('adj', [v])];
async function menu() {
  const saves = await Save.list(); m.saves = saves; $('#menu').hidden = false; $('#game').hidden = true; drawMenu(); fresh();
}
/** 离线缓存：本机调试时不启用，加 ?sw=1 可以强制打开 */
function offline() {
  if (!window.SEF_BUILD || !navigator.serviceWorker || /^(localhost|127\.)/.test(location.hostname) && !location.search.includes('sw=1')) return;
  const go = () => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => r.active?.postMessage({ k: 'ok', b: SEF_BUILD.all })).catch(() => { /* 隐私模式或空间不足 */ }); setTimeout(go, 1500);
}
/** 页面开着期间网站更新了，就在主菜单提示 */
let seenAt = Date.now();
async function fresh() {
  if (!window.SEF_BUILD || Date.now() - seenAt < 6e5) return; seenAt = Date.now();
  try { const t = await (await fetch(location.pathname, { cache: 'no-store' })).text(), b = t.match(/name="sef-build" content="(\w+)"/)?.[1]; if (b && b !== SEF_BUILD.all && !$('#menu').hidden) { const e = document.createElement('button'); e.className = 'pri'; e.textContent = '有新版本，点此更新'; e.onclick = () => SEF_BOOT.fix(); $('#menu .hd .row')?.prepend(e); } } catch { /* 离线时不提示 */ }
}
function drawMenu() {
  const s = SCEN[m.sid], L = m.saves || [], RL = Rec.load(), seg = (k, o) => `<div class="seg">${o.map(([v, n]) => `<button class="${m[k] === v ? 'on' : ''}" data-a="mset:${k}:${JSON.stringify(v)}">${n}</button>`).join('')}</div>`; const md = m.mode === 'camp' && !s.full ? 'scen' : m.mode, T = md === 'camp' ? `${s.full} 周` : md === 'conq' ? '不限周数' : `${s.T} 周`;
  $('#menu').innerHTML = `<div class="bg"></div><div class="in"><div class="hd"><div><h1>东线风云</h1><div class="en">Storm on the Eastern Front, 1941 to 1945</div></div><div class="row">${L.length ? `<button class="pri" data-a="load:${L[0].k}">继续：${esc(L[0].name)}，${L[0].date}</button>` : ''}<button data-a="mpopen">多人联机</button><button data-a="saves">存档</button>${RL.length ? '<button data-a="records">战绩簿</button>' : ''}<button data-a="win:help">作战手册</button></div></div>
  <div class="scl"><div class="seg scg">${[[1, '局部战役'], [0, '全线战役']].map(([g, n]) => { const L = Object.entries(SCEN).filter(x => !!x[1].box === !!g); return `<button class="${!!s.box === !!g ? 'on' : ''}" data-a="mset:sid:&quot;${!!s.box === !!g ? m.sid : L[0][0]}&quot;">${n} ${L.length}</button>`; }).join('')}</div>${Object.entries(SCEN).filter(x => !!x[1].box === !!s.box).map(([k, v]) => `<button class="${k === m.sid ? 'on' : ''}" data-a="mset:sid:${JSON.stringify(k).replace(/"/g, '&quot;')}"><span class="n">${v.yr}</span><span><b>${v.n}</b>${Rec.tag(RL, k)}</span><span class="mu sz">${v.size}，${v.T} 周</span></button>`).join('')}</div>
  <div class="brief"><h2>${s.n}</h2><span class="mu">${s.yr}开始，${T}</span><p>${s.d}</p>${Rec.mine(RL, m.sid, md)}
  <fieldset><legend>指挥</legend>${seg('side', [[0, '轴心国'], [1, '苏联'], [2, '双人轮流']])}</fieldset>
  <fieldset><legend>难度</legend>${m.side === 2 ? '<p class="mu mdn">双人轮流没有电脑参战，不分难度。</p>' : seg('diff', S.DIFF.map((x, i) => [i, x[0]])) + `<p class="mu mdn">${S.DIFF[m.diff][1]}。</p>`}</fieldset>
  <fieldset><legend>模式</legend><div class="seg">${[['scen', '剧本'], ...(s.full ? [['camp', '完整战役']] : []), ['conq', '征服']].map(([v, n]) => `<button class="${md === v ? 'on' : ''}" data-a="mset:mode:&quot;${v}&quot;">${n}</button>`).join('')}</div><p class="mu mdn">${{ scen: `打 ${s.T} 周，按占领的城市和双方战损判定胜负。`, camp: '一直打到 1945 年 6 月，看苏军多早攻下柏林，或者能不能守住柏林。', conq: s.box ? '没有周数限制。摧毁对方的野战军、夺下全部要地，直到一方投降；越快越好。处境不利的一方会得到预备队。' : '没有周数限制。首都失守也不会结束战争，要把对方的战争意志打垮才算征服。' }[md]}</p></fieldset>
  <label><input type="checkbox" data-c="mfow" ${m.fow ? 'checked' : ''}>战争迷雾（敌情需要侦察）</label><div class="adv">${adjBtn('menu')}<span class="mu">${adjText(m.adj)}</span></div><button class="go" data-a="start">开始战役</button></div></div>`;
}
on({
  mset: ([k, ...v]) => { m[k] = JSON.parse(v.join(':')); const y = $('#menu').scrollTop; drawMenu(); $('#menu').scrollTop = y; if (k === 'sid' && innerWidth <= 860 && innerHeight > innerWidth) $('#menu .go').scrollIntoView({ behavior: 'smooth', block: 'end' }); }, mfow: (p, t) => { m.fow = t.checked; },
  start: () => { const human = m.side === 2 ? [true, true] : [m.side === 0, m.side === 1]; S.newGame(m.sid, { human, diff: m.diff, fow: m.fow, mode: m.mode, adj: m.adj }); enter(true); },
  mpopen: () => { Lobby.setDefaults({ sid: m.sid, mode: m.mode === 'camp' && !SCEN[m.sid].full ? 'scen' : m.mode, diff: m.diff, fow: m.fow, adj: m.adj }); act.mp([]); }, mpsaves: () => { const L = (m.saves || []).filter(x => x.net); open('saves', () => ({ t: '用存档开房', w: 720, h: L.length ? W.slotTable(L, 1) : '<p class="mu">还没有联机存档。你当房主的对局每周会自动保存一次。</p>' })); },
  saves: () => { open('saves', () => ({ t: '存档', w: 720, h: W.slotTable(m.saves || [], 1) + '<div class="row" style="margin-top:12px"><button data-a="import">导入存档文件</button></div>' })); },
  tomenu: () => { const go = async () => { await flush(); run++; V.busy = false; closeAll(); $('#coach').hidden = true; $('#banner').hidden = true; if (Net.R) Net.leave(); Lobby.drawRoom(); menu(); }; if (Net.R) return act.mpleave(); G.over ? go() : confirmBox('返回主菜单', '进度已经自动保存，之后可以在主菜单点“继续”接着打。', go, '返回主菜单'); },
});

// ---------- 进入对局 ----------
function reset() { Object.assign(V, { sel: [], hex: -1, hover: -1, mode: 'move', reach: null, path: null, rail: null, air: null, busy: false, undo: [], marks: null, tgt: null }); clearReveal(); clearSprites(); Map2.clearFx(); resetFind(); }
async function enter(fresh) {
  const id = ++run; closeAll(); reset(); $('#menu').hidden = true; $('#game').hidden = false; const hum = G.human; V.me = hum[0] && hum[1] ? G.side : hum[0] ? 0 : 1; Map2.resize(); Map2.fit();
  if (Net.R) return netEnter(id, fresh); if (fresh) { beginSide(); if (hum[G.side]) await humanStart(id, true); else { fdist(0); fdist(1); refresh(); await aiPlay(id); } }
  else { refresh(); if (hum[G.side]) { if (G.over) { record(); W.show('vic'); } } else await aiPlay(id); }
}
async function humanStart(id, first) {
  V.me = G.side; V.busy = false; V.undo = []; clearReveal(); if (G.human[0] && G.human[1]) await curtain(); if (id !== run) return;
  staffAir(V.me); isoCheck(V.me); after(); refresh(); if (!G.box && (first || G.turn === 1)) focusFront();
  const intro = G.turn === 1 && (first || V.me === 1) && G.box && !conq() && !V.opt[COK()]; const wide = G.box && G.sid !== 'road'; if (wide && intro) focusFront(); else if (first && G.box || intro) Map2.fit(); if (!first) sfx('turn');
  autosave(); if (intro) coach(0); else W.show('rep');
}
/** 参谋部代管的航空任务，合并成一条消息 */
function staffAir(s) {
  if (!G.air.some(a => a.s === s && a.auto)) return; const L0 = [G.loss[s].air, G.loss[1 - s].air], n = G.log.length, r = autoAir(s); const kp = G.log.slice(n).filter(l => l.keep); G.log.length = Math.min(G.log.length, n); for (const l of kp) { delete l.keep; G.log.push(l); } if (!r.length) return;
  const k = t => r.filter(x => x.type === t).length, p = [['recon', '侦察'], ['unit', '打击部队'], ['field', '压制机场'], ['rail', '遮断铁路'], ['city', '轰炸城市'], ['lift', '空运补给']].filter(x => k(x[0])).map(x => `${x[1]} ${k(x[0])} 次`); S.log('air', s, `航空兵本周${p.join('，')}。损失 ${G.loss[s].air - L0[0]} 架，击毁敌机 ${G.loss[1 - s].air - L0[1]} 架`);
}
const curtain = () => new Promise(ok => { const c = document.createElement('div'); c.className = 'curtain'; c.innerHTML = `<h2 class="${G.side ? 'so' : 'ax'}">轮到${S.sname[G.side]}</h2><div class="mu">${D(S.dateOf(G.turn))}</div><button class="pri" style="font-size:17px">开始本周</button>`; document.body.append(c); const b = $('button', c); b.focus(); b.onclick = () => { c.remove(); ok(); }; });
function focusFront() { const F = X.front[V.me]; if (!F.length) return; let x = 0, y = 0; for (const h of F) { x += M.cx[h]; y += M.cy[h]; } x /= F.length; y /= F.length; let b = F[0], d = 1e9; for (const h of F) { const q = Math.hypot(M.cx[h] - x, M.cy[h] - y); if (q < d) { d = q; b = h; } } Map2.center(b, 1.7); }
const gid = () => G.gid ||= Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const meta = () => ({ gid: gid(), t: G.turn, name: G.name + ({ camp: '（完整战役）', conq: '（征服）' }[G.mode] || (G.full ? '（完整战役）' : '')), date: S.iso(G.turn), ...(Net.R ? { net: Net.saved() } : {}), side: Net.R ? '联机' : G.human[0] && G.human[1] ? '双人' : S.sname[G.human[0] ? 0 : 1] });
const autosave = mid => (mid || clearTimeout(midT), Save.auto(meta(), mid).catch(() => { if (!V.noSave) { V.noSave = 1; toast('浏览器不允许本地存储，进度无法自动保存', 1); } }));

// ---------- 刷新 ----------
function after() { fdist(0); fdist(1); network(V.me); }
function refresh(light) {
  V.sel = V.sel.filter(i => { const u = S.U(i); return u && !u.dead && u.h >= 0 && u.s === V.me; }); const us = selUnits(); V.reach = V.rail = V.sea = V.drop = null; V.path = null;
  if (us.length && us.every(u => u.h === us[0].h) && !V.busy && G.side === V.me && !G.over) { if (V.mode === 'rail') V.rail = railReach(us[0].h, V.me); else if (V.mode === 'drop') V.drop = new Set([...dropReach(us)].filter(h => !(S.enemyAt(h, V.me) && det(h) >= 1))); else if (V.mode === 'sea') V.sea = new Map([...seaReach(us)].filter(([h, t]) => t.k === 'port' || !(S.enemyAt(h, V.me) && det(h) >= 1))); else if (V.mode === 'move' && !us.some(u => u.st === 3 || TOE[u.t]?.stat)) V.reach = reach(us); }
  V.odds = V.risk = V.gaps = null; light ? Map2.dirty(true) : Map2.invalidate(); drawTop(); drawMode(); drawSide(); coachTick();
}
act.redraw = () => refresh();
/** 选中格子；own 时默认选全部作战单位 */
function pickHex(h, all = true) { V.hex = h; const L = S.at(h).filter(u => u.s === V.me && u.st !== 3); const d = L.filter(u => u.t !== 'hq'); V.sel = all ? (d.length ? d : L.slice(0, 1)).map(u => u.id) : []; if (V.mode === 'repair' || V.mode === 'sea' || V.mode === 'drop') V.mode = 'move'; refresh(true); if (V.sel.length) sfx('pick'); }

// 周中进度：下完命令几秒后存一次，切走或关闭网页时立即存
let midT = 0;
const canMid = () => !V.busy && !V.wait && G && !G.over && !$('#game').hidden && G.side === V.me && !(Net.R && !Net.R.host);
const touch = () => { clearTimeout(midT); midT = setTimeout(() => { if (V.wait) return touch(); midT = 0; if (canMid()) autosave(1); }, 1500); };
const flush = () => { if (!midT) return; clearTimeout(midT); midT = 0; if (canMid()) return autosave(1); };
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); }); addEventListener('pagehide', () => flush());
const send = async (...a) => { const r = await send0(...a); if (!r.err) touch(); return r; };

// ---------- 命令 ----------
const snap = () => { V.undo = V.undo || []; V.undo.push({ d: Save.pack(), sel: V.sel.slice(), hex: V.hex }); if (V.undo.length > 12) V.undo.shift(); };
const knownFoes = () => { let k = ''; for (const [h, A] of X.at) if (A[0].s !== V.me && det(h) >= 1) k += h + ','; return k; };
const guard = () => !V.busy && !G.over && G.side === V.me && !V.wait;
const fail = t => { toast(t, 1); sfx('no'); };
/** 执行一条命令并刷新界面；不可撤销的命令会清空撤销记录 */
V.do = async (k, a) => { if (!guard()) { const err = '现在不能下达命令'; fail(err); return { err }; } const id = run, r = await send(k, a); if (id !== run) return { err: '对局已结束' }; if (r.err) fail(r.err); else V.undo = []; if (isOpen()) draw(); refresh(); return r; };
const cutOff = () => new Set(S.divs(1 - V.me).filter(u => u.iso).map(u => u.id));
const tellCut = o => { const L = S.divs(1 - V.me).filter(u => u.iso && !o.has(u.id) && det(u.h) >= 1); if (L.length >= 2) toast(`${placeName(L[0].h)}附近 ${L.length} 个敌军单位被切断补给`); };
async function moveTo(h) {
  if (!guard()) return; const us = selUnits(); if (!us.length || !V.reach || us[0].h === h) return; if (!V.reach.has(h)) return fail('机动力不足，到不了那里');
  const id = run, solo = !Net.R, know = knownFoes(), iso = cutOff(), lead = us.slice().sort((a, b) => S.cv(b) - S.cv(a))[0]; if (solo) snap(); V.wait = 1; const r = await send('move', [us.map(u => u.id), h]); V.wait = 0; if (id !== run) return; if (r.err) { if (solo) V.undo.pop(); fail(r.err); return refresh(); }
  sfx('move'); V.reach = null; V.path = null; after(); V.hex = h; if (r.path.length > 1) await Map2.play({ k: 'move', u: lead, path: r.path, d: 4, dur: Math.min(420, 70 * r.path.length) }); if (id !== run) return; if (G.fow && knownFoes() !== know) V.undo = []; if (r.took) tellCut(iso); refresh();
}
/** 远程行军：设定目的地，本周先走一段，以后每周自动前进 */
/** 划防线：先点一端再点另一端，确认后动工 */
/** 退守：点选防线两端 */
function retTo(h) {
  if (G.own[h] !== V.me || X.zoc[1 - V.me][h] || !S.passable(h)) return fail('防线要划在己方后方，不能紧挨敌军'); if (V.dig < 0) { V.dig = h; return refresh(true); }
  const t = V.tgt, a = V.dig, L = trace(V.me, a, h).length; V.do('order', [t.id, t.o, a, h]).then(r => { if (r.err) return; const q = S.U(t.id), n = rosters(q.s).get(q.id)?.length || 0; V.mode = 'move'; V.digL = null; V.tgt = null; toast(`${q.n}将退守${placeName(a)}到${placeName(h)}，防线 ${L} 格${L > n * 2 ? `，只有 ${n} 个师旅，可能守不严` : ''}`); refresh(true); act.army([q.id]); });
}
function digTo(h) {
  if (V.dig < 0) { const e = digWhy(V.me, h); if (e && !/已经/.test(e)) return fail(e); V.dig = h; return refresh(true); }
  const a = V.dig, L = planDig(V.me, a, h), n = L.length; if (!n) return fail(digWhy(V.me, h) || '这一段没有可以动工的地方'); V.digL = L; Map2.dirty(true); const w = Math.max(...L.map(digLeft)), ap = G.pool[V.me].ap;
  confirmBox('修筑防线', `从${esc(placeName(a))}到${esc(placeName(h))}，动工 ${n} 格，花费 ${n * DIG} 行政点（现有 ${Math.floor(ap)}）。大约 ${w} 周后全部达到 2 级工事，敌军贴近的地段会停工。${n * DIG > ap ? '<br><span class="bad">行政点不够，请划短一些。</span>' : ''}`, () => { V.digL = null; V.do('dig', [a, h]).then(r => { if (r.err) return; V.mode = 'move'; toast(`${r.n} 格工事已动工`); refresh(true); }); }, '动工');
}
async function marchTo(h) {
  if (!guard()) return; const us = selUnits(); if (!us.length || us[0].h === h) return; const id = run, solo = !Net.R, lead = us[0]; if (solo) snap(); V.wait = 1; const r = await send('march', [us.map(u => u.id), h]); V.wait = 0; if (id !== run) return; if (r.err) { if (solo) V.undo.pop(); return fail(r.err); }
  V.mode = 'move'; V.reach = V.path = null; after(); V.hex = us[0].h; if (r.path?.length > 1) { sfx('move'); await Map2.play({ k: 'move', u: lead, path: r.path, d: 4, dur: Math.min(420, 70 * r.path.length) }); if (id !== run) return; } toast(r.st === 'done' ? `已到达${placeName(us[0].h)}` : `向${placeName(h)}行军，约 ${r.wk} 周后到达`); refresh();
}
async function railTo(h) { if (!guard()) return; const us = selUnits(); if (!us.length) return; const id = run, solo = !Net.R; if (solo) snap(); const r = await send('rail', [us.map(u => u.id), h]); if (id !== run) return; if (r.err) { if (solo) V.undo.pop(); return fail(r.err); } sfx('move'); toast(`铁路运抵${placeName(h)}，用去运力 ${r.cost}`); V.hex = h; after(); refresh(); }
/** 海运到港口直接执行，登陆先说明代价 */
function seaTo(h) {
  const us = selUnits(), t = V.sea?.get(h); if (!t) return S.at(h).some(u => u.s === V.me) ? pickHex(h) : fail('只能点选标出的港口或海岸');
  const go = async () => {
    if (!guard()) return; const id = run, solo = !Net.R && t.k === 'port'; if (solo) snap(); V.wait = 1; const r = await send('sea', [us.map(u => u.id), h]); V.wait = 0; if (id !== run) return; if (r.err) { if (solo) V.undo.pop(); return fail(r.err); }
    const m = `损失 ${Math.round(r.men / 100) / 10} 千人`; if (!solo) V.undo = []; V.mode = 'move'; sfx(r.k === 'land' ? 'battle' : 'move'); toast(r.k === 'port' ? `运抵${placeName(h)}，用去船队运力 ${r.cost}${r.men > 200 ? `，途中${m}` : ''}` : r.k === 'land' ? `已在${placeName(h)}登陆，${m}` : `${placeName(h)}有敌军据守，部队退回港口，${m}`, r.k === 'fail'); V.hex = r.k === 'fail' ? r.from : h; after(); refresh();
  };
  if (t.k === 'port') return go(); const n = Math.round(landLoss(V.me, h, j => det(j) >= 1) * 100);
  confirmBox('登陆作战', `${us.length > 1 ? `${us.length} 个单位` : esc(us[0].n)}在${esc(placeName(h))}登陆，花费 ${LAP * us.length} 行政点，预计损失约 ${n}%。${det(h) >= 1 ? '' : '<br><span class="am">那里敌情不明，遇到守军会被击退。</span>'}<br>${portSea(h) ? '拿下这座港口后，补给可以从海上送来。' : `滩头靠海运维持 ${BEACH} 周，之后要靠港口或陆路补给。`}船队 ${LCD} 周后才能再次登陆。`, go, '登陆');
}
/** 空降：先说明代价再执行 */
function dropTo(h) {
  const us = selUnits(), s = V.me; if (!V.drop?.has(h)) return S.at(h).some(u => u.s === s) ? pickHex(h) : fail('只能点选橙色范围内的敌占区'); const n = Math.round(dropLoss(s, h, j => det(j) >= 1) * 100), wx = G.wx[M.zone[h]];
  confirmBox('空降作战', `${esc(us[0].n)}在${esc(placeName(h))}空降，花费 ${DAP} 行政点，预计损失约 ${n}%。约有${Math.round((DRIFT + (wx >= 2 ? .15 : 0)) * 10)}成可能偏到旁边的格子。${det(h) >= 1 ? '' : '<br><span class="am">那里敌情不明，敌军密集时会损失惨重。</span>'}<br>落地后空投补给维持 ${DSUP} 周，要靠地面部队赶来会合。运输机 ${DCD} 周后才能再次出动。`, async () => {
    if (!guard()) return; const id = run; V.wait = 1; const r = await send('drop', [us.map(u => u.id), h]); V.wait = 0; if (id !== run) return; if (r.err) return fail(r.err);
    V.undo = []; V.mode = 'move'; sfx('air'); const m = `损失 ${Math.round(r.men / 100) / 10} 千人`; toast(r.k === 'drop' ? `已在${placeName(r.h)}空降${r.off ? '，偏离了预定地点' : ''}，${m}` : `${placeName(h)}敌军密集，投送中止，${m}`, r.k === 'fail'); V.hex = r.h; Map2.play({ k: 'air', a: r.from, b: h, s, dur: 900 }).then(() => id === run && refresh()); after(); refresh();
  }, '空降');
}
function strike(h) { if (!guard()) return; const C = W.candidates(h); if (!C.length) return fail('周围没有能进攻的我方部队'); if (!S.combatAt(h, 1 - V.me).length) return; W.planAttack(h); }
on({
  assault: async () => {
    const h = W.plan.h, us = W.joiners(); if (!us.length || !guard()) return; const id = run, iso = cutOff(); close('attack'); sfx('battle'); V.wait = 1; const q = await send('attack', [us.map(u => u.id), h, W.plan.delib, W.plan.air, W.plan.adv, W.plan.bar]); V.wait = 0; if (id !== run) return; if (q.err) { fail(q.err); return refresh(); }
    const r = q.rep; V.undo = []; setReveal(h); if (r.ga && r.ga.n) { const a = G.air.find(x => x.s === V.me && r.ga.by.includes(x.n)); if (a) Map2.play({ k: 'air', a: a.h, b: h, s: V.me, dur: 900 }); }
    V.reach = null; V.wait = 1; refresh(true); await Map2.play({ k: 'boom', h, from: q.from, s: V.me, dur: 1000, txt: `${W.ratio(r.r)} ${r.win ? '攻克' : '受阻'}` }); V.wait = 0; if (id !== run) return;
    if (q.go && S.U(q.go.id)) { await Map2.play({ k: 'move', u: S.U(q.go.id), path: q.go.path, d: 4, dur: 240 }); if (id !== run) return; }
    after(); tellCut(iso); const L = q.sel.map(S.U).filter(u => u && !u.dead && u.h >= 0), h0 = S.U(q.go?.id)?.h ?? L[0]?.h; V.sel = L.filter(u => u.h === h0).map(u => u.id); V.hex = h0 ?? h; refresh(); if (V.opt.report) open('batrep', () => W.batrep(r)); else toast(`${r.pl}：${r.win ? '攻克阵地' : '未能突破'}，我军损失 ${r.aL.men}，敌军 ${r.dL.men}`);
  },
  hit: ([h]) => { if (!guard()) return; closeAll(); V.sel = []; V.hex = +h; Map2.center(+h, 1.8); refresh(true); W.planHit(+h); }, hitnext: () => { closeAll(); W.showHits(); },
  win: ([k]) => W.show(k), layer: ([k]) => { setLayer(k); coachTick(); }, mode: ([k]) => setMode(k), next: () => next(), undo: () => undo(),
  pick: ([id], t, e) => { const i = +id, u = S.U(i); if (!u) return; if (V.sel.includes(i)) V.sel = V.sel.filter(x => x !== i); else { const h = selUnits()[0]?.h; if (h !== u.h || (u.t === 'hq') || S.U(V.sel[0])?.t === 'hq') V.sel = []; V.sel.push(i); } V.hex = u.h; refresh(true); },
  selall: () => { V.sel = S.combatAt(V.hex, V.me).filter(u => u.st !== 3).map(u => u.id); refresh(true); },
  march: () => { if (!guard() || !V.sel.length) return; V.mode = V.mode === 'march' ? 'move' : 'march'; refresh(true); },
  unmarch: () => V.do('march', [V.sel.slice(), null]), hold: () => { const L = selUnits().filter(u => u.t !== 'hq'), on = !L.every(u => u.hd); V.do('hold', [L.map(u => u.id), on ? 1 : 0]).then(r => { if (!r.err && on) toast('原地待命，遭到进攻或被围时恢复'); }); },
  refit: () => { const L = selUnits().filter(u => u.t !== 'hq' && u.st < 2); V.do('refit', [L.map(u => u.id), L.every(u => u.st === 1) ? 0 : 1]); },
  ref1: ([id]) => { const u = S.U(+id); if (u && u.st < 2) V.do('refit', [[u.id], u.st === 1 ? 0 : 1]); },
  merge: async () => { const r = await V.do('merge', [V.sel.slice()]); if (!r.err) { V.sel = [r.id]; toast(`合编为${r.n}`); refresh(); } },
  evac: async ([id]) => { if (!(await V.do('evac', [id])).err) toast(`${M.city[id].n}开始疏散工业`); },
  dpri: ([h, p]) => V.do('dpri', [+h, +p]), dexp: ([h]) => V.do('dexp', [+h]), layerarmy: () => { closeAll(); if (V.layer !== 'army') setLayer('army'); },
  goto: ([h]) => { closeAll(); V.hex = +h; Map2.center(+h, 1.8); refresh(true); },
  gounit: ([id]) => { const u = S.U(+id); if (!u || u.h < 0) return; closeAll(); V.hex = u.h; V.sel = [u.id]; Map2.center(u.h, 1.9); refresh(true); },
  airsel: ([id]) => { const a = G.air.find(x => x.id === +id); if (a?.s === V.me && guard()) { V.air = a.id; V.mode = 'air'; refresh(true); } },
  airgo: ([id], t, e) => { e.preventDefault(); closeAll(); const a = G.air.find(x => x.id === +id); V.air = a.id; V.mode = 'air'; V.hex = a.h; Map2.center(a.h, .9); refresh(true); },
  airopt: ([id, k], t) => V.do('airopt', [+id, k, t.checked ? 1 : 0]), airall: ([v]) => V.do('airall', [+v]), focus: ([k]) => V.do('focus', [k || null]), duty: ([k], t) => V.do('duty', [k, t.checked ? 1 : 0]), choose: async ([k, i]) => { const r = await V.do('choose', [k, +i]); if (!r.err) toast('命令已下达'); },
  laymore: () => { V.opt.lay ^= 1; saveOpt(); $('#layers').classList.toggle('all', !!V.opt.lay); }, actmore: () => { V.more = !V.more; refresh(true); },
  laytog: () => $('#layers').classList.toggle('open'), modex: () => { V.mode = 'move'; V.tgt = null; V.digL = null; refresh(true); },
  mis: ([k]) => { V.mis = k; if (!STAND.includes(k)) V.rep = 0; drawMode(); }, misrep: () => { V.rep = V.rep ? 0 : 1; if (V.rep && !STAND.includes(V.mis)) V.mis = 'rail'; drawMode(); },
  airfree: async ([id]) => { if (!(await V.do('airdir', [+id, null])).err) toast('已取消长期任务，由参谋部安排'); refresh(true); },
  digmode: ([h]) => { if (!guard()) return; closeAll(); V.mode = 'dig'; V.dig = h == null || h === '' ? -1 : +h; V.sel = []; V.path = null; refresh(true); }, undig: ([h]) => V.do('undig', [h === 'all' ? Object.keys(digs(V.me)).map(Number) : [+h]]),
  rrset: ([i]) => { V.rr = +i; closeAll(); V.mode = 'repair'; V.sel = []; refresh(); }, rrauto: ([i]) => V.do('rr', [+i, null]),
  deleg: () => deleg(), runarmy: id => runArmy(id), breakout: L => breakOut(L), undone: () => { Net.done(false); netPhase(); },
  goconq: () => { if (Net.R && !Net.R.host) return toast('由房主决定是否继续', 1); if (!continueConquest()) return; const id = ++run; closeAll(); reset(); toast('征服模式：战争继续，直到一方投降'); beginSide(); after(); if (Net.R) return netStage(id); G.human[G.side] ? humanStart(id) : aiPlay(id); },
  peace: () => { if (!guard()) return; if (Net.R) return toast('联机对局不能单方面停战。双方商定后，请房主结束房间', 1); confirmBox('结束战争', '以目前的战局停战，按双方战争意志的差距判定胜负。停战后仍可选择继续征服。', () => { closeAll(); makePeace(); finish(); }, '停战'); },
  duties: () => { closeAll(); W.show('duty'); }, end: () => endTurn(), savenew: async () => { try { await Save.put('m' + Date.now(), { ...meta(), kind: 'man' }); toast('进度已保存'); slots(); } catch { toast('保存失败，请改用导出存档文件', 1); } },
  export: () => Save.download(`东线风云-${G.name}-${S.iso(G.turn)}.json`),
  import: () => { const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json'; f.onchange = async () => { try { const t = await f.files[0].text(); if (Net.R) Net.leave(); Save.restore(t); enter(false); } catch (e) { console.warn(e); toast('这个文件不是有效的存档', 1); } }; f.click(); },
  load: async ([k]) => { try { const r = await Save.get(k); if (Net.R) Net.leave(); Save.restore(r.d); if (r.meta.net) { act.mp([]); await Lobby.hostSaved(r.meta.net.cfg, r.meta.net); } else enter(false); } catch (e) { console.warn(e); toast('存档无法读取', 1); } },
  delgame: ([k]) => { const L = Save.games(isOpen('saves') ? m.saves : W.slotList()).find(g => (g[0].gid || g[0].k) === k) || []; confirmBox('删除存档', `“${esc(L[0]?.name || '')}”的 ${L.length} 个存档都会删除，不能恢复。`, () => act.delsave(L.map(x => x.k)), '删除', 'war'); },
  delsave: async L => { await Save.del(L); m.saves = await Save.list(); if (isOpen('saves')) { draw(); drawMenu(); } else slots(); },
  coach: ([i]) => { coach.up = cs && +i < cs.i; coach(+i); }, coachshow: () => coachShow(), coachmin: () => { if (NARROW.matches) $('#coach').classList.toggle('min'); }, coachx: () => { $('#coach').hidden = true; V.opt[COK()] = 1; saveOpt(); },
});
const showSys = act.win; act.win = p => { if (p[0] === 'sys') slots(); showSys(p); };
async function slots() { W.setSlots(await Save.list()); if (isOpen('sys')) draw(); }
function setLayer(k) { V.layer = V.layer === k ? '' : k; $('#layers').classList.remove('open'); drawLayers(); Map2.invalidate(); }
function setMode(k) { if (!guard()) return; V.rep = 0; V.mode = V.mode === k && k !== 'move' ? 'move' : k; if (V.mode === 'air' && !V.air) { const a = G.air.filter(x => x.s === V.me).sort((a, b) => dist(a.h, V.hex < 0 ? a.h : V.hex) - dist(b.h, V.hex < 0 ? b.h : V.hex))[0]; V.air = a?.id || null; } refresh(true); }
function undo() { const u = V.undo?.pop(); if (!u || !guard()) return; Save.restore(u.d); touch(); V.sel = u.sel; V.hex = u.hex; clearSprites(); refresh(); }
let nv = { k: '', s: new Set() };
/** 下一个还没行动的单位：先前线后二线，从当前位置就近往下找，全看过一遍再从头来 */
function next() {
  if (!guard()) return; const L = S.divs(V.me).filter(u => u.mp >= 4 && !u.moved && !u.hd && u.mt == null && u.st === 0 && !TOE[u.t].stat); if (!L.length) return toast('所有部队都已行动');
  const k = run + '|' + G.turn + '|' + G.side; if (nv.k !== k) nv = { k, s: new Set() }; let R = L.filter(u => !nv.s.has(u.h)); if (!R.length) { nv.s.clear(); R = L; }
  const x = V.hex >= 0 ? M.cx[V.hex] : Map2.view.x, y = V.hex >= 0 ? M.cy[V.hex] : Map2.view.y, sc = u => (X.fdist[V.me][u.h] > 1 ? 1e5 : 0) + Math.hypot(M.cx[u.h] - x, M.cy[u.h] - y); const u = R.reduce((a, b) => sc(b) < sc(a) ? b : a);
  nv.s.add(u.h); V.mode = 'move'; pickHex(u.h); if (!Map2.inView(u.h) || Map2.view.z < 1) Map2.center(u.h, 1.6);
}
function airOrder(h) {
  const a = G.air.find(x => x.id === V.air), here = G.air.find(x => x.h === h && x.s === V.me); if (here && here !== a) { V.air = here.id; refresh(true); return; } if (!a) return fail('先点选一个航空队的机场'); if (here && !['lift', 'base'].includes(V.mis)) return toast(`${a.n}就驻在这里，请点选目标格`);
  if (V.rep && STAND.includes(V.mis)) return V.do('airdir', [a.id, { k: V.mis, h }]).then(q => { if (q.err) return; V.rep = 0; toast(`${a.n}：${dirText(a)}。从下周开始每周执行`); refresh(true); });
  const id = run, mis = V.mis; send('air', [a.id, mis, h]).then(q => {
    if (id !== run) return; if (q.err) return fail(q.err); V.undo = []; if (q.base) { toast(`${q.n}转场至${q.pl}，已改为亲自指挥`); return refresh(); }
    const r = q.r; sfx('air'); Map2.play({ k: 'air', a: q.a, b: h, s: V.me, dur: 900 }).then(() => refresh()); toast(`${r.n}${r.pl}：${r.tx}${r.la + r.ld ? `。我方损失 ${r.la} 架，击落 ${r.ld} 架` : ''}`); V.hex = h; refresh();
  });
}

// ---------- 点击地图 ----------
function click(h, right) {
  if (h < 0 || V.busy && !Net.R && !PB.pause) return; if (V.busy) { V.hex = h; V.sel = []; return refresh(true); } if (G.over) { V.hex = h; return refresh(true); } const mine = S.at(h).some(u => u.s === V.me), foe = S.combatAt(h, 1 - V.me).length && det(h) >= 1;
  if (V.mode === 'repair') { const r = G.rr[V.rr]; V.do('rr', [V.rr, h]).then(q => { if (!q.err) { V.mode = 'move'; toast(`${r.n}将修向${placeName(h)}`); refresh(true); } }); return; }
  if (V.mode === 'target') { const t = V.tgt; V.do('order', [t.id, t.o, h]).then(q => { if (!q.err) { V.mode = 'move'; toast(`${S.U(t.id).n}的目标定为${placeName(h)}`); refresh(true); act.army([t.id]); } }); return; }
  if (V.mode === 'air') return airOrder(h);
  if (V.mode === 'march') return marchTo(h); if (V.mode === 'sea') return seaTo(h); if (V.mode === 'drop') return dropTo(h);
  if (V.mode === 'dig') return digTo(h); if (V.mode === 'ret') return retTo(h);
  if (V.mode === 'rail' && V.sel.length && h !== selUnits()[0]?.h && (V.rail?.has(h) || right)) return railTo(h);
  if (foe && V.mode === 'move' && (right || (V.sel.length && selUnits().some(u => u.t !== 'hq' && dist(u.h, h) === 1)))) { V.hex = h; return strike(h); }
  if (right && V.sel.length && V.mode === 'move' && h !== selUnits()[0]?.h && V.reach && !V.reach.has(h) && G.own[h] === V.me) return marchTo(h);
  if (V.sel.length && V.mode === 'move' && h !== selUnits()[0]?.h && (right || (!mine && V.reach?.has(h)))) return moveTo(h); if (right) return; if (V.hex === h && mine && V.sel.length) { V.sel = []; return refresh(true); }
  pickHex(h);
}
function hover(h, x, y) {
  if (h !== V.hover && (V.mode === 'dig' || V.mode === 'ret')) { V.hover = h; V.digL = h >= 0 && V.dig >= 0 ? V.mode === 'ret' ? trace(V.me, V.dig, h).slice(0, LMAX) : planDig(V.me, V.dig, h) : null; Map2.dirty(true); }
  if (h !== V.hover) { V.hover = h; const R = V.reach, us = selUnits(); if (h >= 0 && V.mode === 'move' && R?.has(h) && us.length && h !== us[0].h) { V.path = pathTo(R, h); V.pathC = `余 ${Math.max(0, Math.floor(Math.min(...us.map(u => u.mp)) - R.get(h).c))}`; } else V.path = null; Map2.dirty(true); }
  const t = $('#tip'), s = h >= 0 && !isOpen() ? tipHtml(h) : ''; if (!s) { t.hidden = true; return; } t.innerHTML = s; t.hidden = false; const w = t.offsetWidth, k = t.offsetHeight; t.style.left = Math.min(innerWidth - w - 8, x + 18) + 'px'; t.style.top = (y + 20 + k > innerHeight ? y - k - 12 : y + 20) + 'px';
}
function bindInput() {
  const c = $('#map'), P = new Map(); let sx0 = 0, sy0 = 0, moved = false, pinch = 0, lp = 0, wasLong = false, pt = 'mouse', multi = false; const loc = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); c.focus({ preventScroll: true }); P.set(e.pointerId, [e.clientX, e.clientY]); pt = e.pointerType; if (P.size === 1) { sx0 = e.clientX; sy0 = e.clientY; moved = false; wasLong = false; multi = false; if (pt !== 'mouse') lp = setTimeout(() => { if (!moved && P.size === 1) { wasLong = true; click(Map2.hexAt(...loc(e)), true); } }, 520); } else { multi = true; clearTimeout(lp); pinch = 0; } });
  c.addEventListener('pointermove', e => {
    const p = P.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') hover(Map2.hexAt(...loc(e)), e.clientX, e.clientY); return; }
    if (P.size === 2) { const [a, b] = [...P.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); p[0] = e.clientX; p[1] = e.clientY; const [a2, b2] = [...P.values()], d = Math.hypot(a2[0] - b2[0], a2[1] - b2[1]), r = c.getBoundingClientRect(); if (d0 > 0) Map2.zoomAt((a2[0] + b2[0]) / 2 - r.left, (a2[1] + b2[1]) / 2 - r.top, d / d0); return; }
    if (!moved && Math.hypot(e.clientX - sx0, e.clientY - sy0) > (pt === 'mouse' ? 5 : 10)) { moved = true; clearTimeout(lp); $('#tip').hidden = true; } if (moved) { Map2.pan(e.clientX - p[0], e.clientY - p[1]); p[0] = e.clientX; p[1] = e.clientY; }
  });
  const up = e => { if (!P.has(e.pointerId)) return; P.delete(e.pointerId); clearTimeout(lp); if (P.size || multi || moved || wasLong || e.type === 'pointercancel') return; click(Map2.hexAt(...loc(e)), e.button === 2); }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('contextmenu', e => e.preventDefault()); c.addEventListener('pointerleave', () => { $('#tip').hidden = true; if (V.hover >= 0) { V.hover = -1; V.path = null; Map2.dirty(true); } });
  c.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = loc(e); Map2.zoomAt(x, y, Math.exp(-Math.max(-120, Math.min(120, e.deltaMode ? e.deltaY * 30 : e.deltaY)) * .0016)); }, { passive: false });
  const mi = $('#mini'); let md = false; mi.addEventListener('pointerdown', e => { md = true; mi.setPointerCapture(e.pointerId); Map2.miniAt(e.clientX, e.clientY); }); mi.addEventListener('pointermove', e => md && Map2.miniAt(e.clientX, e.clientY)); mi.addEventListener('pointerup', () => { md = false; });
  addEventListener('keydown', e => {
    if (e.key === 'F1') { e.preventDefault(); return W.show('help'); } if (isOpen()) { if (e.key === 'Escape' && !W.topWin().modal) close(); return; } if ($('#game').hidden || e.target.matches?.('input,select,textarea') || $('.curtain')) return;
    if (PB.on && V.opt.speed && !PB.skip && !e.ctrlKey && !e.metaKey && (e.key === ' ' || e.key === 'Escape')) { e.preventDefault(); return act[e.key === ' ' ? 'pbpause' : 'pbskip'](); }
    const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') return endTurn(); if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); return undo(); } if ((e.ctrlKey || e.metaKey) && k === 'k') { e.preventDefault(); return finder(); } if (e.ctrlKey || e.metaKey || e.altKey) return; if (k === '/' || k === '、') { e.preventDefault(); return finder(); } if (e.key === ' ' && e.target.matches?.('button,[role=button]')) return;
    const pn = { arrowleft: [90, 0], arrowright: [-90, 0], arrowup: [0, 90], arrowdown: [0, -90], w: [0, 90], s: [0, -90], d: [-90, 0] }[k]; if (pn) { e.preventDefault(); return Map2.pan(...pn); }
    if (k === 'j') act.win(['army']); else if (k === 'o') setLayer('odd'); else if (k === 'x') setLayer('dan'); else if (k === ' ') { e.preventDefault(); next(); } else if (k === 'm') setMode('move'); else if (k === 'r') setMode('rail'); else if (k === 'a') setMode('air'); else if (k === 'z') undo(); else if (k === 't') deleg(); else if (k === 'f') Map2.fit(); else if (k === 'g') { V.opt.grid ^= 1; saveOpt(); Map2.invalidate(); } else if (k === 'n') { V.opt.names ^= 1; saveOpt(); Map2.invalidate(); } else if (k === '+' || k === '=') Map2.zoomAt(c.clientWidth / 2, c.clientHeight / 2, 1.25); else if (k === '-') Map2.zoomAt(c.clientWidth / 2, c.clientHeight / 2, .8); else if (k >= '0' && k <= '9') setLayer(LAY[(+k + 9) % 10][0]);
    else if (k === 'escape') { if (V.mode !== 'move') { V.mode = 'move'; refresh(true); } else { V.sel = []; V.hex = -1; refresh(true); } }
  });
}

// ---------- 回合推进 ----------
function endTurn() {
  if (!guard()) return; const w = who(), D = S.divs(V.me).filter(u => may(u, w)), n = D.filter(u => u.mp >= 8 && !u.moved && !u.hd && u.mt == null && u.st === 0 && !TOE[u.t].stat && X.fdist[V.me][u.h] <= 1).length, R = rosters(V.me), q = armies(V.me).filter(q => may(q, w) && order(q) !== 'free' && (R.get(q.id) || []).some(u => !u.moved && u.mp >= 8 && u.st < 2)).length; const go = () => { closeAll(); if (Net.R) { V.sel = []; Net.done(true); netPhase(); } else finishSide(run); }, team = Net.R && Net.mates(V.me).filter(x => x.on).length > 1;
  const sd = V.staffed === G.turn + '|' + G.side, ch = pending(V.me).filter(c => daysLeft(c) <= 1);
  confirmBox('结束本周', W.urgent() + (ch.length ? `<span class="am">“${ch[0].n}”还没有决定，过了本周就按史实办理。</span><br>` : '') + (q ? `有 ${q} 个集团军的任务还没有执行完。` : n && !sd ? `前线还有 ${n} 个单位没有行动。` : '') + (team ? '等己方所有玩家都完成后，主动权才会交给对方。' : '没有移动的部队会构筑工事、恢复疲劳。确定把主动权交给对方吗？'), go, '结束本周', 'pri', q ? ['先执行任务', async () => { if (await staff({ ids: null }, '参谋部执行任务中')) go(); }] : n >= 10 && !sd ? ['先交给参谋部', async () => { closeAll(); if (await staff({ ids: null, rest: 1 }, '参谋部代行中')) staffDone('参谋部行动结果', '参谋部已安排完毕，请检查后结束本周'); }] : null);
}
const who = V.who = () => ({ s: V.me, p: Net.R ? Net.R.me : null });
async function finishSide(id) { $('#toasts').replaceChildren();
  V.sel = []; V.mode = 'move'; V.undo = []; V.busy = true; endSide(); if (G.over) return finish(); beginSide(); after();
  if (Net.R) return netStage(id); if (G.human[G.side]) await humanStart(id); else await aiPlay(id);
}
const record = () => Rec.note(G, V.me, vp().a, Net.R ? 1 : 0);
function finish() { V.busy = false; after(); refresh(); autosave(); if (Net.R) { Net.phase({ k: 'over', t: G.turn, s: G.side }); return netPhase(); } record(); W.show('vic'); sfx('turn'); }
/** 让参谋部代为行动。ids 为集团军编号，null 表示全部有任务的集团军；rest 时连同其余部队 */
async function staff(o, label) {
  if (!guard()) return false; const p0 = W.snap(), t0 = G.turn, rest = o.rest; try { return await staff0(o, label); } finally { if (G.turn === t0 && rest) V.staffed = t0 + '|' + G.side; V.snap = p0; }
}
/** 交给参谋部后报告结果；新手引导期间只提示一句 */
function staffDone(t, m) { $('#coach').hidden ? W.did(V.snap, t) : toast(m); }
async function staff0(o, label) { o = { ...o, style: V.opt.style }; const id = run, s = V.me; V.undo = []; V.sel = [];
  if (Net.R && !Net.R.host) { V.wait = 1; Net.ask({ t: 'exec', ...o }); const t0 = Date.now(); while (id === run && V.wait && Date.now() - t0 < 180000) await wait(100); V.wait = 0; return id === run; }
  if (Net.R) await netExec(Net.me(), o); else { await playAI(id, s, staffGen(s, who(), o), label); if (id !== run) return false; V.busy = false; $('#banner').hidden = true; } if (id !== run) return false; after(); refresh(); touch(); return true;
}
const staffGen = (s, w, o) => o.out ? breakoutBy(s, o.out, u => may(u, w)) : runArmies(s, armies(s).filter(q => may(q, w) && (!o.ids || o.ids.includes(q.id))), { rest: !!o.rest, style: [0, 1, 2].includes(o.style) ? o.style : 1, ok: u => may(u, w) && u.mt == null && !u.hd });
async function runArmy(id) { closeAll(); if (await staff({ ids: id ? [id] : null }, '参谋部执行任务中')) staffDone('任务执行结果', id ? `${S.U(id)?.n || '集团军'}的任务已执行` : '集团军任务已执行'); }
/** 包围圈里的部队合力突围。不点名时取选中部队所在的整个包围圈 */
function breakOut(L) {
  if (!guard()) return; let ids = [].concat(L ?? []).map(Number).filter(Boolean);
  const g = S.divs(V.me).filter(u => u.iso && (ids.length ? ids.includes(u.id) : selUnits().includes(u))), all = S.divs(V.me).filter(u => u.iso && !g.includes(u)); if (!g.length) return toast('没有被围的部队');
  for (const a of g) for (const b of all) if (!g.includes(b) && dist(a.h, b.h) <= 3) g.push(b); ids = g.map(u => u.id);
  confirmBox('合力突围', `${g.length} 个被围单位会集中到离友军最近的一侧，合力打开缺口后撤出。沿途的阵地和城市会放弃，也不能撤销。`, async () => { closeAll(); if (!await staff({ out: ids }, '被围部队突围中')) return; const live = ids.map(S.U).filter(u => u && !u.dead), n = live.filter(u => !u.iso).length; if (cs) { cs.tried = 1; coachTick(); } toast(n ? `${n} 个单位已突出包围${live.length > n ? `，还有 ${live.length - n} 个在圈内` : ''}` : '缺口没能打开，部队仍在圈内'); }, '开始突围');
}
/** 参谋代行：先执行集团军任务，再安排其余部队，之后仍可调整 */
const STYLES = [['谨慎', '只打很有把握的仗，损失最少。'], ['标准', '有一定把握就进攻。'], ['大胆', '把握不大也会进攻，打得更多，损失也更大。']];
const stylePick = () => `进攻风格 ${STYLES.map((x, i) => `<button class="sm ${V.opt.style === i ? 'on' : ''}" data-a="style:${i}">${x[0]}</button>`).join(' ')}<br><span class="mu">${STYLES[V.opt.style]?.[1] || ''}</span>`;
on({ style: ([i]) => { V.opt.style = +i; saveOpt(); const e = document.querySelector('#stylepick'); if (e) e.innerHTML = stylePick(); } });
/** 把超出指挥范围的部队改隶到附近的司令部 */
act.tidy = () => {
  if (!guard()) return; const L = strays(V.me, u => may(u, who())), ap = Math.floor(G.pool[V.me].ap), n = Math.min(L.length, ap); if (!L.length) return toast('没有需要改隶的部队'); if (!n) return toast('行政点不足', 1);
  confirmBox('就近改隶', `${L.length} 个单位离上级司令部太远，或者上级指挥的单位过多，指挥官照顾不过来。把${n < L.length ? `其中 ${n} 个` : '它们'}改隶到附近有余力的司令部，共用 ${n} 行政点（现有 ${ap}）。空闲的司令部会移到前线接手，集团军的编组会随之变化。`, async () => { closeAll(); const r = await V.do('tidy', []); if (!r.err) toast(`${r.n} 个单位已改隶`); }, '改隶');
};
function deleg() { if (!guard()) return; confirmBox('参谋代行', '参谋部会先执行各集团军的任务，再安排其余部队的进攻、机动和布防。已经用掉机动力的部队不受影响。完成后你仍可调整，但不能撤销。<br><span id="stylepick" style="display:block;margin-top:10px">' + stylePick() + '</span><span style="display:block;margin-top:12px">疏散工厂、换将、组建这类日常事务也可以长期交给参谋部。 <button class="sm" data-a="duties">设置代管</button></span>', async () => { closeAll(); if (await staff({ ids: null, rest: 1 }, '参谋部代行中')) staffDone('参谋部行动结果', '参谋部已安排完毕，请检查后结束本周'); }, '交给参谋部'); }
async function aiPlay(id) {
  await playAI(id, G.side, aiTurn(G.side), `${S.sname[G.side]}行动中`); if (id !== run) return;
  $('#banner').hidden = true; endSide(); if (G.over) return finish(); beginSide(); after(); if (Net.R) return netStage(id); if (G.human[G.side]) await humanStart(id); else await aiPlay(id);
}
// 观看对方行动：暂停、换速度、跳过。只影响演示，不影响战局
const PB = { on: false, pause: false, skip: false, i: 0 };
function pbDraw() { const el = $('#pbc'); if (!el) return; const sp = V.opt.speed; el.innerHTML = PB.skip ? '' : `${Net.R ? '' : `<button data-a="pbpause">${PB.pause ? '继续' : '暂停'}</button>`}${sp ? `<button data-a="pbspd">${sp === 2 ? '加快' : '放慢'}</button>` : ''}<button data-a="pbskip">跳过</button>`; }
on({
  pbpause: () => { if (!PB.on || Net.R) return; PB.pause = !PB.pause; if (!PB.pause) { V.hex = -1; V.sel = []; refresh(true); } pbDraw(); },
  pbspd: () => { V.opt.speed = V.opt.speed === 2 ? 1 : 2; saveOpt(); PB.pause = false; Map2.endFx(); pbDraw(); }, pbskip: () => { if (!PB.on) return; PB.skip = true; PB.pause = false; Map2.endFx(); pbDraw(); },
});
async function playAI(id, s, it, who) {
  const me = ++PB.i; PB.on = true; PB.pause = PB.skip = false; try { await playSide(id, s, it, who); } finally { if (me === PB.i) { PB.on = PB.pause = false; } }
}
async function playSide(id, s, it, who) {
  V.busy = true; V.sel = []; clearReveal(); refresh(); const b = $('#banner'); b.className = 's' + s; b.hidden = false; let nb = 0, nw = 0; b.innerHTML = `${who} <span id="pbt"></span><span id="pbc" class="pbc"></span>`; const say = t => { const e = $('#pbt'); if (e) e.textContent = t; }; if (V.opt.speed) pbDraw(); say('正在研究战场'); await wait(60); if (id !== run) return;
  let t0 = performance.now(), tf = t0, td = t0, key = 0; // 每 40 毫秒让出一次主线程，地图重画要贵得多，间隔更长
  const net = !!Net.R;
  for (;;) {
    let r; try { r = it.next(); } catch (e) { console.error('电脑回合出错', e); break; } if (r.done) break; const e = r.value, sp = PB.skip ? 0 : net ? Math.min(1, V.opt.speed) : V.opt.speed;
    if (e.k === 'battle') { nb++; if (net) { if (performance.now() - tf > 250) { Net.flush(); tf = performance.now(); } Net.cast({ k: 'battle', h: e.rep.h, from: e.rep.from, s, r: e.rep.r, win: e.rep.win }); } if (e.rep.win) nw++; setReveal(e.rep.h); say(`进攻 ${nb} 次，突破 ${nw} 次`); if (sp > 0) { const big = sp === 2 || e.rep.win; if (big && !Map2.inView(e.rep.h) && sp === 2) { Map2.center(e.rep.h); await wait(260); } if (big && Map2.inView(e.rep.h)) { if (key++ % 3 === 0) sfx('battle'); Map2.invalidate(); await Map2.play({ k: 'boom', h: e.rep.h, from: e.rep.from, s, dur: sp === 2 ? 620 : 260, txt: `${W.ratio(e.rep.r)} ${e.rep.win ? '失守' : '守住'}` }); } } }
    else if (e.k === 'move' && sp === 2 && e.path.length > 1 && Map2.inView(e.path.at(-1)) && det(e.path.at(-1)) >= 2) { await Map2.play({ k: 'move', u: e.u, path: e.path, d: det(e.path.at(-1)), dur: 150 }); }
    if (PB.pause) { Map2.invalidate(); while (PB.pause && id === run) await wait(60); }
    if (id !== run) return; if (performance.now() - t0 > 40) { if (performance.now() - td > Math.max(sp ? 220 : 700, Map2.cost * (sp ? 3 : 8))) { Map2.invalidate(); td = performance.now(); } if (net && performance.now() - tf > 350) { Net.flush(); tf = performance.now(); } await wait(0); if (id !== run) return; t0 = performance.now(); }
  }
}

// ---------- 联机 ----------
let lastPh = '', pt = 0;
/** 房主开局或从存档恢复 */
act.netstart = async resumed => {
  const c = Net.R.cfg, hum = [0, 1].map(s => Net.mates(s).length > 0); if (resumed) G.human = hum; else { S.newGame(c.sid, { human: hum, diff: c.diff, fow: c.fow, mode: c.mode, adj: c.adj }); Net.deal(0); Net.deal(1); } await enter(!resumed);
};
async function netEnter(id, fresh) { V.me = Net.me().s; lastPh = ''; if (Net.R.host) { if (fresh) beginSide(); after(); Net.begin(); Lobby.drawRoom(); refresh(); if (G.over) return finish(); await netStage(id, !fresh); } }
/** 房主：新的一方开始行动 */
async function netStage(id, resumed) {
  if (id !== run) return; Net.newTurn(); const s = G.side; if (!resumed && G.human[s]) { staffAir(s); isoCheck(s); } after(); autosave(); clearTimeout(pt); if (!Net.mates(s).length) { Net.phase({ k: 'ai', s, t: G.turn }); netPhase(); return aiPlay(id); }
  const lim = Net.R.cfg.timer * 6e4; Net.phase({ k: 'play', s, t: G.turn, end: lim ? Date.now() + lim : 0 }); netPhase(); if (lim) { const t = G.turn; const f = () => { if (id !== run || !Net.R || G.turn !== t || G.side !== s) return; if (Net.R.lock) pt = setTimeout(f, 1000); else { Net.say('本周时间到'); netNext(); } }; pt = setTimeout(f, lim); }
}
const netNext = () => { if (Net.R?.host && Net.R.ph?.k === 'play' && !Net.R.lock && !G.over) { clearTimeout(pt); finishSide(run); } };
/** 房主代为执行某位玩家的参谋请求 */
async function netExec(x, o) {
  const id = run, R = Net.R, ph = R.ph; if (R.lock && x.p !== R.me) { (R.q = R.q || []).push([x, o]); return; } if (R.lock || G.over || G.side !== x.s || ph.k !== 'play') return x.link?.send({ t: 'ev', e: { k: 'execdone' } }); R.lock = 1; const ids = Array.isArray(o.ids) ? o.ids.filter(Number.isInteger).slice(0, 80) : null;
  Net.phase({ ...ph, k: 'exec', n: x.n }); netPhase(); try { await playAI(id, x.s, staffGen(x.s, { s: x.s, p: x.p }, { ids, rest: o.rest, style: o.style, out: Array.isArray(o.out) ? o.out.filter(Number.isInteger).slice(0, 200) : null }), '参谋部行动中'); } finally { R.lock = 0; } if (id !== run) return; after(); Net.phase(ph); netPhase(); x.link?.send({ t: 'ev', e: { k: 'execdone' } }); const nx = R.q?.shift(); if (nx) netExec(...nx); else Net.check();
}
/** 按当前阶段更新界面：轮到谁、是否可以操作、横幅 */
function netPhase() {
  const R = Net.R, p = R?.ph; if (!p || !G || $('#game').hidden) return; V.me = Net.me().s; const mine = p.s === V.me, key = p.t + '|' + p.s + '|' + (p.k === 'over'), fresh = p.k !== 'exec' && key !== lastPh, first = !lastPh; if (fresh) lastPh = key;
  V.busy = p.k !== 'over' && (p.k !== 'play' || !mine || !!Net.me().done); const b = $('#banner'), off = R.host && p.k === 'play' && !Net.mates(p.s).some(x => x.on), L = Net.mates(p.s).filter(x => x.on && !x.done).map(x => x.n);
  const tx = p.k === 'over' ? '' : p.k === 'ai' ? [`${S.sname[p.s]}行动中`, '由电脑指挥'] : p.k === 'exec' ? ['参谋部行动中', `${p.n}的部队`] : off ? [`${S.sname[p.s]}玩家离线`, '等他们回来，或者'] : mine && !Net.me().done ? '' : [mine ? '你已完成本周' : `${S.sname[p.s]}部署中`, `等待${L.join('、')}`];
  b.hidden = !tx; if (tx) { b.className = 's' + p.s; b.innerHTML = `${esc(tx[0])} <span>${esc(tx[1])}</span>${off ? '<button class="sm" data-a="netai">让电脑代打本周</button>' : ''}`; }
  if (fresh) { V.sel = []; V.mode = 'move'; V.undo = []; if (p.k === 'over') { closeAll(); refresh(); record(); W.show('vic'); sfx('turn'); } else { if (!isOpen('mp') || first) closeAll(); if (first) { if (G.box) Map2.fit(); else focusFront(); } if (p.k === 'play' && mine) { clearReveal(); refresh(); sfx('turn'); if (!isOpen()) W.show('rep'); } } }
  refresh(true); Lobby.drawRoom();
}
let rt = 0; const soon = () => { if (rt) return; rt = setTimeout(() => { rt = 0; if (G && !$('#game').hidden) { if (Net.R?.host) after(); refresh(); if (isOpen('army') || isOpen('unit')) draw(); } }, 90); };
Object.assign(Net.H, {
  patch: soon, turn: netNext, exec: netExec,
  state: () => { const id = ++run; void id; const again = !$('#game').hidden && lastPh; if (!again) closeAll(); reset(); $('#menu').hidden = true; $('#game').hidden = false; V.me = Net.me().s; Map2.resize(); V.wait = 0; refresh(); Lobby.drawRoom(); },
  phase: resend => { if (resend === true && Net.R?.host && Net.R.ph) Net.phase(Net.R.ph); netPhase(); },
  ev: e => { if (e.k === 'execdone') { V.wait = 0; return; } if (e.k !== 'battle') return; setReveal(e.h); if (V.opt.speed && Map2.inView(e.h)) { sfx('battle'); Map2.play({ k: 'boom', h: e.h, from: e.from, s: e.s, dur: 700, txt: `${W.ratio(e.r)} ${e.s === V.me ? (e.win ? '攻克' : '受阻') : e.win ? '失守' : '守住'}` }); } },
  drop: d => { V.wait = 0; if (d) { V.busy = true; const b = $('#banner'); b.className = ''; b.hidden = false; b.innerHTML = '与房主的连接断了 <span>正在重新连接</span>'; } else netPhase(); refresh(true); },
  closed: why => { const inGame = !$('#game').hidden; run++; lastPh = ''; V.busy = false; V.wait = 0; closeAll(); $('#banner').hidden = true; Lobby.drawRoom(); if (inGame) menu(); toast(why || '房间已关闭', 1); },
});
act.netlobby = () => { if (Net.R?.started) netPhase(); };
act.netleft = () => { clearTimeout(pt); lastPh = ''; if ($('#game').hidden) return; run++; V.busy = false; closeAll(); $('#banner').hidden = true; Lobby.drawRoom(); menu(); };
on({ netai: () => { const id = run, s = G.side; if (!Net.R?.host || V.busy && Net.mates(s).some(x => x.on)) return; clearTimeout(pt); Net.phase({ k: 'ai', s, t: G.turn }); netPhase(); aiPlay(id); }, mpforce: () => confirmBox('结束本周', `${S.sname[G.side]}还没完成的部署会被跳过。`, () => { closeAll(); netNext(); }, '立即结束') });

// ---------- 引导 ----------
const NARROW = matchMedia('(max-width: 860px), (max-height: 500px) and (orientation: landscape)');
let cs = null; // 新手引导进度：{ i 第几步, b 开始时的战斗编号, t 回合, ok 已完成 }
/** 两方各有一套引导，分别记住是否看过 */
const steps = () => COACH[V.me], COK = () => V.me ? 'coached1' : 'coached';
function fillIn(t) { const L = vp().L, F = X.front[0], d = c => Math.min(...F.map(h => dist(h, c.h))), far = L.filter(x => x[2] === 1).sort((a, b) => d(a[0]) - d(b[0]))[0] || L[0], big = L.slice().sort((a, b) => b[1] - a[1])[0]; if (matchMedia('(pointer: coarse)').matches) t = t.replace('滚轮缩放', '双指缩放'); return t.replace('{T}', SCEN[G.sid].T).replace('{A}', far[0].n).replace('{B}', big[0].n); }
const enemyLand = u => G.own0[u.h] !== V.me && TOE[u.t].mob === 'mot';
const DID = {
  sel: () => selUnits().some(u => u.t !== 'hq'), atk: () => G.battles.some(b => b.s === V.me && (b.id > cs.b || b.t === cs.t)), deep: () => S.divs(V.me).filter(enemyLand).length > cs.d,
  cut: () => S.divs(1 - V.me).some(u => u.iso), sup: () => V.layer === 'sup', dan: () => V.layer === 'dan', bo: () => cs.tried || S.divs(V.me).filter(u => u.iso).length < cs.iso || S.divs(V.me).some(u => u.iso && u.moved), back: () => S.divs(V.me).some(u => u.moved && !u.iso && cs.at.has(u.id) && cs.at.get(u.id) !== u.h && X.fdist[V.me][u.h] > 1), end: () => G.turn > cs.t,
};
function coach(i) {
  const c = $('#coach'), [t, x0, k, show] = steps()[i], x = fillIn(x0), L = steps().length, last = i === L - 1; if (cs?.i !== i) cs = { i, b: Math.max(0, ...G.battles.map(b => b.id)), t: G.turn, d: S.divs(V.me).filter(enemyLand).length, iso: S.divs(V.me).filter(u => u.iso).length, at: new Map(S.divs(V.me).map(u => [u.id, u.h])) };
  if (k === 'bo' && !cs.iso) return coach(i + (coach.up ? -1 : 1));
  c.hidden = false; c.classList.toggle('ok', !!cs.ok); c.classList.remove('min'); cs.s0 = V.sel.join();
  c.innerHTML = `<h3 data-a="coachmin">${t}</h3><p>${cs.ok ? '<b>做到了。</b>' : ''}${x}</p><div class="row"><span class="mu">${i + 1} / ${L}</span><span class="row">${i ? `<button class="sm" data-a="coach:${i - 1}">上一步</button>` : '<button class="sm" data-a="coachx">跳过引导</button>'}${show && !cs.ok ? `<button class="sm" data-a="coachshow">${show}</button>` : ''}${last ? '<button class="sm pri" data-a="coachx">开始指挥</button>' : `<button class="sm ${k && !cs.ok ? '' : 'pri'}" data-a="coach:${i + 1}">${k && !cs.ok ? '先跳过' : '下一步'}</button>`}</span></div>`;
}
/** 每次界面刷新时检查玩家是否做完了当前这一步 */
function coachTick() {
  if (!cs || $('#coach').hidden || cs.ok || Net.R) return; const k = steps()[cs.i][2]; if (!k || !DID[k]()) { if (V.sel.length && V.sel.join() !== cs.s0) { cs.s0 = V.sel.join(); if (NARROW.matches) $('#coach').classList.add('min'); } return; } // 手机上选中部队后收起引导，让出部队面板
  cs.ok = 1; if (k === 'end') { act.coachx(); return; } coach(cs.i); sfx('turn');
  const i = cs.i; setTimeout(() => { if (cs?.i === i && cs.ok && !$('#coach').hidden && !isOpen()) coach(i + 1); }, 1600);
}
/** 在地图上指出适合当前步骤的地方 */
function coachShow() {
  const k = steps()[cs.i][2], F = X.fdist[V.me], mine = S.divs(V.me).filter(u => u.mp >= 6 && !TOE[u.t].stat); let h = -1, b = -1e9;
  if (k === 'atk') { const T = new Map(); for (const u of mine) for (const j of nbs(u.h)) if (S.combatAt(j, 1 - V.me).length && canAttack(u, j, true)) (T.get(j) || T.set(j, []).get(j)).push(u); for (const [j, L] of T) { const r = estimate(L, j, true).r; if (Math.min(r, 8) + L.length * .1 > b) { b = Math.min(r, 8) + L.length * .1; h = j; } } }
  else if (k === 'bo') for (const u of S.divs(V.me)) { const sc = u.iso ? u.mp + S.cv(u) : -1e9; if (sc > b) { b = sc; h = u.h; } }
  else if (k === 'back') { const R = risks(); for (const u of S.divs(V.me)) { const sc = !u.iso && u.mp >= 3 && !TOE[u.t].stat && R.has(u.h) ? Math.min(20, R.get(u.h)) + u.mp : -1e9; if (sc > b) { b = sc; h = u.h; } } }
  else for (const u of mine) if (F[u.h] <= (k === 'deep' ? 3 : 1)) { const sc = k === 'deep' ? (TOE[u.t].sym === 'arm' ? 5 : -50) + u.mp * .2 - F[u.h] : S.combatAt(u.h, V.me).length + S.cv(u) * .2; if (sc > b) { b = sc; h = u.h; } }
  if (h < 0) return toast('现在没有合适的例子，可以先跳过这一步'); Map2.center(h, 1.9); V.marks = [[h, k === 'atk' ? '打这里' : '点这里']]; Map2.dirty(true); setTimeout(() => { V.marks = null; Map2.dirty(true); }, 6000);
}

Object.assign(window, { SEF: { Net, M, get G() { return G; }, V, X, S, Map2, W, Save, rng, act, canAttack, N, click } });
boot();
