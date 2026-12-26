// 启动、主菜单、回合流程与输入
import { M, loadMap, dist, placeName } from '../engine/geo.js';
import { TOE } from '../data/toe.js';
import { AIR } from '../data/equip.js';
import { SCEN } from '../data/scen.js';
import * as S from '../engine/state.js';
import { G, X, rng } from '../engine/state.js';
import { reach, moveStack, pathTo, canStack, railReach, railMove } from '../engine/move.js';
import { attack, canAttack } from '../engine/combat.js';
import { mission, autoAir } from '../engine/air.js';
import { network, isoCheck } from '../engine/supply.js';
import { beginSide, endSide, fdist, evacuate, mergeCorps, continueConquest, makePeace } from '../engine/turn.js';
import { aiTurn } from '../engine/ai.js';
import { V, det, selUnits, setReveal, clearReveal, saveOpt } from './view.js';
import * as Map2 from './map.js';
import { clearSprites } from './counter.js';
import { $, act, on, open, close, closeAll, isOpen, draw, toast, confirmBox, esc, N, D } from './ui.js';
import { drawRail, drawLayers, drawTop, drawMode, drawSide, tipHtml, LAY } from './panels.js';
import * as W from './windows.js';
import { COACH } from './help.js';
import * as Save from './save.js';
import { sfx } from './sound.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
let run = 0; // 对局编号，离开对局时使后台流程失效

// ---------- 启动 ----------
async function boot() {
  try {
    const [j] = await Promise.all([fetch('assets/map.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }), document.fonts.load('700 20px "Sef Serif"', '东').catch(() => 0), document.fonts.load('600 20px "Barlow Condensed"', '1').catch(() => 0)]);
    loadMap(j); await Map2.initMap($('#map'), $('#mini')); drawRail(); drawLayers(); bindInput(); await menu(); $('#boot').remove();
  } catch (e) { console.error(e); $('#boot').innerHTML = '<b>无法载入地图</b><span>请检查网络后刷新页面。</span>'; }
}
const m = { sid: 'road', side: 0, diff: 1, fow: true, mode: 'scen', hot: false };
async function menu() {
  const saves = await Save.list(); m.saves = saves; $('#menu').hidden = false; $('#game').hidden = true; drawMenu();
}
function drawMenu() {
  const s = SCEN[m.sid], L = m.saves || [], seg = (k, o) => `<div class="seg">${o.map(([v, n]) => `<button class="${m[k] === v ? 'on' : ''}" data-a="mset:${k}:${JSON.stringify(v)}">${n}</button>`).join('')}</div>`; const md = m.mode === 'camp' && !s.full ? 'scen' : m.mode, T = md === 'camp' ? `${s.full} 周` : md === 'conq' ? '不限周数' : `${s.T} 周`;
  $('#menu').innerHTML = `<div class="bg"></div><div class="in"><div class="hd"><div><h1>东线风云</h1><div class="en">Storm on the Eastern Front, 1941 to 1945</div></div><div class="row">${L.length ? `<button class="pri" data-a="load:${L[0].k}">继续：${esc(L[0].name)}，${L[0].date}</button>` : ''}<button data-a="saves">存档</button><button data-a="win:help">作战手册</button></div></div>
  <div class="scl">${Object.entries(SCEN).map(([k, v]) => `<button class="${k === m.sid ? 'on' : ''}" data-a="mset:sid:${JSON.stringify(k).replace(/"/g, '&quot;')}"><span class="n">${v.yr}</span><span><b>${v.n}</b></span><span class="mu sz">${v.size}，${v.T} 周</span></button>`).join('')}</div>
  <div class="brief"><h2>${s.n}</h2><span class="mu">${s.yr}开始，${T}</span><p>${s.d}</p>
  <fieldset><legend>指挥</legend>${seg('side', [[0, '轴心国'], [1, '苏联'], [2, '双人轮流']])}</fieldset>
  <fieldset><legend>难度</legend>${seg('diff', [[0, '从容'], [1, '标准'], [2, '严峻']])}</fieldset>
  <fieldset><legend>模式</legend><div class="seg">${[['scen', '剧本'], ...(s.full ? [['camp', '完整战役']] : []), ['conq', '征服']].map(([v, n]) => `<button class="${md === v ? 'on' : ''}" data-a="mset:mode:&quot;${v}&quot;">${n}</button>`).join('')}</div><p class="mu mdn">${{ scen: `打 ${s.T} 周，按控制的胜利点判定胜负。`, camp: '一直打到 1945 年 6 月，看谁更接近柏林或莫斯科。', conq: s.box ? '没有周数限制。摧毁对方的野战军、夺下全部要地，直到一方投降。' : '没有周数限制。首都失守也不会结束战争，要把对方的战争意志打垮才算征服。' }[md]}</p></fieldset>
  <label><input type="checkbox" data-c="mfow" ${m.fow ? 'checked' : ''}>战争迷雾（敌情需要侦察）</label><button class="go" data-a="start">开始战役</button></div></div>`;
}
on({
  mset: ([k, ...v]) => { m[k] = JSON.parse(v.join(':')); const y = $('#menu').scrollTop; drawMenu(); $('#menu').scrollTop = y; }, mfow: (p, t) => { m.fow = t.checked; },
  start: () => { const human = m.side === 2 ? [true, true] : [m.side === 0, m.side === 1]; S.newGame(m.sid, { human, diff: m.diff, fow: m.fow, mode: m.mode }); enter(true); },
  saves: () => { open('saves', () => ({ t: '存档', w: 720, h: W.slotTable(m.saves || [], 1) + '<div class="row" style="margin-top:12px"><button data-a="import">导入存档文件</button></div>' })); },
  tomenu: () => { const go = () => { run++; V.busy = false; closeAll(); $('#coach').hidden = true; $('#banner').hidden = true; menu(); }; G.over ? go() : confirmBox('返回主菜单', '本周已做的部署只有手动保存后才会保留。', go, '返回主菜单'); },
});

// ---------- 进入对局 ----------
function reset() { Object.assign(V, { sel: [], hex: -1, hover: -1, mode: 'move', reach: null, path: null, rail: null, air: null, busy: false, undo: [], marks: null }); clearReveal(); clearSprites(); Map2.clearFx(); }
async function enter(fresh) {
  const id = ++run; closeAll(); reset(); $('#menu').hidden = true; $('#game').hidden = false; const hum = G.human; V.me = hum[0] && hum[1] ? G.side : hum[0] ? 0 : 1; Map2.resize(); Map2.fit();
  if (fresh) { beginSide(); if (hum[G.side]) await humanStart(id, true); else { fdist(0); fdist(1); refresh(); await aiPlay(id); } }
  else { refresh(); if (hum[G.side]) { if (G.over) W.show('vic'); } else await aiPlay(id); }
}
async function humanStart(id, first) {
  V.me = G.side; V.busy = false; V.undo = []; clearReveal(); if (G.human[0] && G.human[1]) await curtain(); if (id !== run) return;
  staffAir(); isoCheck(V.me); after(); refresh(); if (first && (G.sid !== 'road' || !G.box)) focusFront();
  if (first && G.box) Map2.fit(); if (!first) sfx('turn');
  autosave(); if (first && G.sid === 'road' && V.me === 0 && !V.opt.coached) coach(0); else W.show('rep');
}
/** 参谋部代管的航空任务，合并成一条消息 */
function staffAir() {
  const s = V.me; if (!G.air.some(a => a.s === s && a.auto)) return; const L0 = [G.loss[s].air, G.loss[1 - s].air], n = G.log.length, r = autoAir(s); if (!r.length) return; G.log.length = Math.min(G.log.length, n);
  const k = t => r.filter(x => x.type === t).length, p = [['recon', '侦察'], ['unit', '打击部队'], ['field', '压制机场'], ['lift', '空运补给']].filter(x => k(x[0])).map(x => `${x[1]} ${k(x[0])} 次`); S.log('air', s, `航空兵本周${p.join('，')}。损失 ${G.loss[s].air - L0[0]} 架，击毁敌机 ${G.loss[1 - s].air - L0[1]} 架`);
}
const curtain = () => new Promise(ok => { const c = document.createElement('div'); c.className = 'curtain'; c.innerHTML = `<h2 class="${G.side ? 'so' : 'ax'}">轮到${S.sname[G.side]}</h2><div class="mu">${D(S.dateOf(G.turn))}</div><button class="pri" style="font-size:17px">开始本周</button>`; document.body.append(c); const b = $('button', c); b.focus(); b.onclick = () => { c.remove(); ok(); }; });
function focusFront() { const F = X.front[V.me]; if (!F.length) return; let x = 0, y = 0; for (const h of F) { x += M.cx[h]; y += M.cy[h]; } x /= F.length; y /= F.length; let b = F[0], d = 1e9; for (const h of F) { const q = Math.hypot(M.cx[h] - x, M.cy[h] - y); if (q < d) { d = q; b = h; } } Map2.center(b, 1.7); }
const meta = () => ({ name: G.name + ({ camp: '（完整战役）', conq: '（征服）' }[G.mode] || (G.full ? '（完整战役）' : '')), date: S.iso(G.turn), side: G.human[0] && G.human[1] ? '双人' : S.sname[G.human[0] ? 0 : 1] });
const autosave = () => Save.put('auto', meta()).catch(() => { if (!V.noSave) { V.noSave = 1; toast('浏览器不允许本地存储，进度无法自动保存', 1); } });

// ---------- 刷新 ----------
function after() { fdist(0); fdist(1); network(V.me); }
function refresh(light) {
  V.sel = V.sel.filter(i => { const u = S.U(i); return u && !u.dead && u.h >= 0 && u.s === V.me; }); const us = selUnits(); V.reach = V.rail = null; V.path = null;
  if (us.length && us.every(u => u.h === us[0].h) && !V.busy && G.side === V.me && !G.over) { if (V.mode === 'rail') V.rail = railReach(us[0].h, V.me); else if (V.mode === 'move' && !us.some(u => u.st === 3 || TOE[u.t]?.stat)) V.reach = reach(us); }
  light ? Map2.dirty(true) : Map2.invalidate(); drawTop(); drawMode(); drawSide();
}
act.redraw = () => refresh();
/** 选中格子；own 时默认选全部作战单位 */
function pickHex(h, all = true) { V.hex = h; const L = S.at(h).filter(u => u.s === V.me && u.st !== 3); const d = L.filter(u => u.t !== 'hq'); V.sel = all ? (d.length ? d : L.slice(0, 1)).map(u => u.id) : []; if (V.mode === 'repair') V.mode = 'move'; refresh(true); if (V.sel.length) sfx('pick'); }

// ---------- 命令 ----------
const snap = () => { V.undo = V.undo || []; V.undo.push({ d: Save.pack(), sel: V.sel.slice(), hex: V.hex }); if (V.undo.length > 12) V.undo.shift(); };
const knownFoes = () => { let k = ''; for (const [h, A] of X.at) if (A[0].s !== V.me && det(h) >= 1) k += h + ','; return k; };
const guard = () => !V.busy && !G.over && G.side === V.me;
async function moveTo(h) {
  if (!guard()) return; const us = selUnits(); if (!us.length || !V.reach) return; const r = V.reach.get(h); if (!r) return fail('机动力不足，到不了那里'); if (us[0].h === h) return; if (!canStack(h, us)) return fail('目的地堆叠超过 6 点，放不下'); if (us.some(u => u.t === 'hq') && G.own[h] !== V.me) return fail('司令部不能进入敌占区');
  snap(); const know = knownFoes(), R = moveStack(us, h, V.reach); if (!R) { V.undo.pop(); return; } sfx('move'); V.reach = null; V.path = null; after(); V.hex = h; const id = run; if (R.path.length > 1) await Map2.play({ k: 'move', u: us.slice().sort((a, b) => S.cv(b) - S.cv(a))[0], path: R.path, d: 4, dur: Math.min(420, 70 * R.path.length) }); if (id !== run) return; if (G.fow && knownFoes() !== know) V.undo = []; if (R.took >= 1 && us.some(u => u.t !== 'hq')) sweepIso(); refresh();
}
const sweepIso = () => { /* 占领可能切断敌军，重新核对对方补给 */ const o = new Map(S.divs(1 - V.me).map(u => [u.id, u.iso])); isoCheck(1 - V.me); const n = S.divs(1 - V.me).filter(u => u.iso && !o.get(u.id) && det(u.h) >= 1); if (n.length >= 2) toast(`${placeName(n[0].h)}附近 ${n.length} 个敌军单位被切断补给`); };
const fail = t => { toast(t, 1); sfx('no'); };
async function railTo(h) { if (!guard()) return; const us = selUnits(); if (!us.length) return; snap(); const r = railMove(us, h); if (r.err) { V.undo.pop(); return fail(r.err); } sfx('move'); toast(`铁路运抵${placeName(h)}，用去运力 ${r.cost}`); V.hex = h; after(); refresh(); }
function strike(h) { if (!guard()) return; const C = W.candidates(h); if (!C.length) return fail('周围没有能进攻的我方部队'); if (!S.combatAt(h, 1 - V.me).length) return; W.planAttack(h); }
on({
  assault: async () => {
    const h = W.plan.h, us = W.joiners(); if (!us.length || !guard()) return; const id = run; close('attack'); V.undo = []; sfx('battle'); const from = [...new Set(us.map(u => u.h))]; const r = attack(us, h, { delib: W.plan.delib, airOn: W.plan.air }); if (!r) return; setReveal(h);
    if (r.ga && r.ga.n) { const a = G.air.find(x => x.s === V.me && r.ga.by.includes(x.n)); if (a) Map2.play({ k: 'air', a: a.h, b: h, s: V.me, dur: 900 }); }
    V.reach = null; V.busy = true; refresh(true); await Map2.play({ k: 'boom', h, from, s: V.me, dur: 1000, txt: `${W.ratio(r.r)} ${r.win ? '攻克' : '受阻'}` }); if (id !== run) return; V.busy = false;
    if (r.win && W.plan.adv && !S.combatAt(h, 1 - V.me).length) { const L = us.filter(u => !u.dead && u.mp > 0).sort((a, b) => b.mp - a.mp); for (const u of L) { const R = reach([u]); if (R.has(h) && canStack(h, [u])) { const p = moveStack([u], h, R); if (p) { await Map2.play({ k: 'move', u, path: p.path, d: 4, dur: 240 }); break; } } } }
    if (id !== run) return; after(); sweepIso(); V.sel = us.filter(u => !u.dead && u.h === (selUnits()[0]?.h ?? us[0].h)).map(u => u.id); V.hex = S.U(V.sel[0])?.h ?? h; refresh(); if (V.opt.report) open('batrep', () => W.batrep(r)); else toast(`${r.pl}：${r.win ? '攻克阵地' : '未能突破'}，我军损失 ${r.aL.men}，敌军 ${r.dL.men}`);
  },
  win: ([k]) => W.show(k), layer: ([k]) => setLayer(k), mode: ([k]) => setMode(k), next: () => next(), undo: () => undo(),
  pick: ([id], t, e) => { const i = +id, u = S.U(i); if (!u) return; if (V.sel.includes(i)) V.sel = V.sel.filter(x => x !== i); else { const h = selUnits()[0]?.h; if (h !== u.h || (u.t === 'hq') || S.U(V.sel[0])?.t === 'hq') V.sel = []; V.sel.push(i); } V.hex = u.h; refresh(true); },
  selall: () => { V.sel = S.combatAt(V.hex, V.me).filter(u => u.st !== 3).map(u => u.id); refresh(true); },
  refit: () => { const L = selUnits().filter(u => u.t !== 'hq' && u.st < 2), all = L.every(u => u.st === 1); for (const u of L) S.setSt(u, all ? 0 : 1); refresh(); },
  ref1: ([id]) => { const u = S.U(+id); if (u && u.st < 2) S.setSt(u, u.st === 1 ? 0 : 1); draw(); refresh(); },
  merge: () => { const r = mergeCorps(selUnits()); if (typeof r === 'string') return fail(r); V.undo = []; V.sel = [r.id]; toast(`合编为${r.n}`); refresh(); },
  evac: ([id]) => { if (!guard()) return; const e = evacuate(id); if (e) fail(e); else { V.undo = []; toast(`${M.city[id].n}开始疏散工业`); } if (isOpen()) draw(); refresh(); },
  dpri: ([h, p]) => { G.dep[V.me][h].p = +p; if (isOpen()) draw(); drawSide(); },
  goto: ([h]) => { closeAll(); V.hex = +h; Map2.center(+h, 1.8); refresh(true); },
  gounit: ([id]) => { const u = S.U(+id); if (!u || u.h < 0) return; closeAll(); V.hex = u.h; V.sel = [u.id]; Map2.center(u.h, 1.9); refresh(true); },
  airsel: ([id]) => { const a = G.air.find(x => x.id === +id); if (a?.s === V.me && guard()) { V.air = a.id; V.mode = 'air'; refresh(true); } },
  airgo: ([id], t, e) => { e.preventDefault(); closeAll(); const a = G.air.find(x => x.id === +id); V.air = a.id; V.mode = 'air'; V.hex = a.h; Map2.center(a.h, .9); refresh(true); },
  airopt: ([id, k], t) => { const a = G.air.find(x => x.id === +id); a[k] = t.checked ? 1 : 0; }, airall: ([v]) => { for (const a of G.air) if (a.s === V.me) a.auto = +v; draw(); },
  mis: ([k]) => { V.mis = k; drawMode(); },
  rrset: ([i]) => { V.rr = +i; closeAll(); V.mode = 'repair'; V.sel = []; refresh(); }, rrauto: ([i]) => { G.rr[+i].to = null; draw(); },
  deleg: () => deleg(),
  goconq: () => { if (!continueConquest()) return; const id = ++run; closeAll(); reset(); toast('征服模式：战争继续，直到一方投降'); beginSide(); after(); G.human[G.side] ? humanStart(id) : aiPlay(id); },
  peace: () => { if (!guard()) return; confirmBox('结束战争', '以目前的战局停战，按双方战争意志的差距判定胜负。停战后仍可选择继续征服。', () => { closeAll(); makePeace(); finish(); }, '停战'); },
  end: () => endTurn(), savenew: async () => { try { await Save.put('m' + Date.now(), meta()); toast('进度已保存'); slots(); } catch { toast('保存失败，请改用导出存档文件', 1); } },
  export: () => Save.download(`东线风云-${G.name}-${S.iso(G.turn)}.json`),
  import: () => { const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json'; f.onchange = async () => { try { Save.restore(await f.files[0].text()); enter(false); } catch (e) { console.warn(e); toast('这个文件不是有效的存档', 1); } }; f.click(); },
  load: async ([k]) => { try { const r = await Save.get(k); Save.restore(r.d); enter(false); } catch (e) { console.warn(e); toast('存档无法读取', 1); } },
  delsave: async ([k]) => { await Save.del(k); m.saves = await Save.list(); if (isOpen('saves')) { draw(); drawMenu(); } else slots(); },
  coach: ([i]) => coach(+i), coachx: () => { $('#coach').hidden = true; V.opt.coached = 1; saveOpt(); },
});
const showSys = act.win; act.win = p => { if (p[0] === 'sys') slots(); showSys(p); };
async function slots() { W.setSlots(W.slotTable(await Save.list())); if (isOpen('sys')) draw(); }
function setLayer(k) { V.layer = V.layer === k ? '' : k; drawLayers(); Map2.invalidate(); }
function setMode(k) { if (!guard()) return; V.mode = V.mode === k && k !== 'move' ? 'move' : k; if (V.mode === 'air' && !V.air) { const a = G.air.filter(x => x.s === V.me).sort((a, b) => dist(a.h, V.hex < 0 ? a.h : V.hex) - dist(b.h, V.hex < 0 ? b.h : V.hex))[0]; V.air = a?.id || null; } refresh(true); }
function undo() { const u = V.undo?.pop(); if (!u || !guard()) return; Save.restore(u.d); V.sel = u.sel; V.hex = u.hex; clearSprites(); refresh(); }
let nx = 0; function next() { if (!guard()) return; const L = S.divs(V.me).filter(u => u.mp >= 4 && !u.moved && u.st === 0 && !TOE[u.t].stat).sort((a, b) => (X.fdist[V.me][a.h] > 1) - (X.fdist[V.me][b.h] > 1) || M.cy[a.h] - M.cy[b.h] || a.id - b.id); if (!L.length) return toast('所有部队都已行动'); nx = nx % L.length; const u = L[nx++]; V.mode = 'move'; pickHex(u.h); if (!Map2.inView(u.h) || Map2.view.z < 1) Map2.center(u.h, 1.6); }
function airOrder(h) {
  const a = G.air.find(x => x.id === V.air), here = G.air.find(x => x.h === h && x.s === V.me); if (here && here !== a) { V.air = here.id; refresh(true); return; } if (!a) return fail('先点选一个航空队的机场');
  if (V.mis === 'base') { if (a.mv) return fail('本周已经转场'); if (!M.cityAt.has(h) || G.own[h] !== V.me) return fail('只能转场到我方控制的城市'); if (X.fdist[V.me][h] < 2) return fail('离前线太近'); if (dist(a.h, h) > 40) return fail('转场距离过远（上限 1000 公里）'); a.h = h; a.mv = 1; a.auto = 0; V.undo = []; toast(`${a.n}转场至${placeName(h)}，已改为亲自指挥`); return refresh(); }
  const rg = Math.max(...a.w.map(w => AIR[w.m].rg)); if (dist(a.h, h) > rg) return fail('目标超出航程'); const r = mission(a, V.mis, h); if (r.err) return fail(r.err); V.undo = []; sfx('air'); Map2.play({ k: 'air', a: a.h, b: h, s: V.me, dur: 900 }).then(() => refresh()); toast(`${r.n}${r.pl}：${r.tx}${r.la + r.ld ? `。我方损失 ${r.la} 架，击落 ${r.ld} 架` : ''}`); V.hex = h; refresh();
}

// ---------- 点击地图 ----------
function click(h, right) {
  if (h < 0 || V.busy) return; if (G.over) { V.hex = h; return refresh(true); } const mine = S.at(h).some(u => u.s === V.me), foe = S.combatAt(h, 1 - V.me).length && det(h) >= 1;
  if (V.mode === 'repair') { const r = G.rr[V.rr]; if (!M.rail[h] || G.own[h] !== V.me) return fail('请选我方控制区内有铁路的格子'); r.to = h; V.mode = 'move'; toast(`${r.n}将修向${placeName(h)}`); return refresh(true); }
  if (V.mode === 'air') return airOrder(h);
  if (V.mode === 'rail' && V.sel.length && h !== selUnits()[0]?.h && (V.rail?.has(h) || right)) return railTo(h);
  if (foe && V.mode === 'move' && (right || (V.sel.length && selUnits().some(u => u.t !== 'hq' && dist(u.h, h) === 1)))) { V.hex = h; return strike(h); }
  if (V.sel.length && V.mode === 'move' && h !== selUnits()[0]?.h && (right || (!mine && V.reach?.has(h)))) return moveTo(h); if (right) return; if (V.hex === h && mine && V.sel.length) { V.sel = []; return refresh(true); }
  pickHex(h);
}
function hover(h, x, y) {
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
    const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') return endTurn(); if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); return undo(); } if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === ' ' && e.target.matches?.('button,[role=button]')) return;
    const pn = { arrowleft: [90, 0], arrowright: [-90, 0], arrowup: [0, 90], arrowdown: [0, -90], w: [0, 90], s: [0, -90], d: [-90, 0] }[k]; if (pn) { e.preventDefault(); return Map2.pan(...pn); }
    if (k === ' ') { e.preventDefault(); next(); } else if (k === 'm') setMode('move'); else if (k === 'r') setMode('rail'); else if (k === 'a') setMode('air'); else if (k === 'z') undo(); else if (k === 't') deleg(); else if (k === 'f') Map2.fit(); else if (k === 'g') { V.opt.grid ^= 1; saveOpt(); Map2.invalidate(); } else if (k === 'n') { V.opt.names ^= 1; saveOpt(); Map2.invalidate(); } else if (k === '+' || k === '=') Map2.zoomAt(c.clientWidth / 2, c.clientHeight / 2, 1.25); else if (k === '-') Map2.zoomAt(c.clientWidth / 2, c.clientHeight / 2, .8); else if (k >= '1' && k <= '8') setLayer(LAY[+k - 1][0]);
    else if (k === 'escape') { if (V.mode !== 'move') { V.mode = 'move'; refresh(true); } else { V.sel = []; V.hex = -1; refresh(true); } }
  });
}

// ---------- 回合推进 ----------
function endTurn() {
  if (!guard()) return; const n = S.divs(V.me).filter(u => u.mp >= 8 && !u.moved && u.st === 0 && !TOE[u.t].stat && X.fdist[V.me][u.h] <= 1).length; const go = () => { closeAll(); finishSide(run); };
  confirmBox('结束本周', n ? `前线还有 ${n} 个单位没有行动。没有移动的部队会构筑工事、恢复疲劳。确定把主动权交给对方吗？` : '确定把主动权交给对方吗？', go, '结束本周');
}
async function finishSide(id) {
  V.sel = []; V.mode = 'move'; V.undo = []; V.busy = true; endSide(); if (G.over) return finish(); beginSide(); after();
  if (G.human[G.side]) await humanStart(id); else await aiPlay(id);
}
function finish() { V.busy = false; after(); refresh(); Save.put('auto', meta()).catch(() => 0); W.show('vic'); sfx('turn'); }
/** 参谋代行：电脑替玩家安排本周剩余行动，之后仍可调整 */
function deleg() { if (!guard()) return; confirmBox('参谋代行', '参谋部会按当前战局安排其余部队的进攻、机动和布防，已经用掉机动力的部队不受影响。完成后你仍可调整，但不能撤销。', async () => {
  closeAll(); const id = run, s = V.me; V.undo = []; await playAI(id, s, { air: false }, '参谋部代行中'); if (id !== run) return; V.busy = false; $('#banner').hidden = true; after(); refresh(); toast('参谋部已安排完毕，请检查后结束本周');
}, '交给参谋部'); }
async function aiPlay(id) {
  await playAI(id, G.side, {}, `${S.sname[G.side]}行动中`); if (id !== run) return;
  $('#banner').hidden = true; endSide(); if (G.over) return finish(); beginSide(); after(); if (G.human[G.side]) await humanStart(id); else await aiPlay(id);
}
async function playAI(id, s, opt, who) {
  V.busy = true; V.sel = []; clearReveal(); refresh(); const b = $('#banner'); b.className = 's' + s; b.hidden = false; let nb = 0, nw = 0; const say = t => { b.innerHTML = `${who} <span>${t}</span>`; }; say('正在研究战场'); await wait(60); if (id !== run) return;
  let t0 = performance.now(), key = 0; const it = aiTurn(s, opt);
  for (;;) {
    let r; try { r = it.next(); } catch (e) { console.error('电脑回合出错', e); break; } if (r.done) break; const e = r.value, sp = V.opt.speed;
    if (e.k === 'battle') { nb++; if (e.rep.win) nw++; setReveal(e.rep.h); say(`进攻 ${nb} 次，突破 ${nw} 次`); if (sp > 0) { const big = sp === 2 || e.rep.win; if (big && !Map2.inView(e.rep.h) && sp === 2) { Map2.center(e.rep.h); await wait(260); } if (big && Map2.inView(e.rep.h)) { if (key++ % 3 === 0) sfx('battle'); Map2.invalidate(); await Map2.play({ k: 'boom', h: e.rep.h, from: e.rep.from, s, dur: sp === 2 ? 620 : 260, txt: `${W.ratio(e.rep.r)} ${e.rep.win ? '失守' : '守住'}` }); } } }
    else if (e.k === 'move' && sp === 2 && e.path.length > 1 && Map2.inView(e.path.at(-1)) && det(e.path.at(-1)) >= 2) { await Map2.play({ k: 'move', u: e.u, path: e.path, d: det(e.path.at(-1)), dur: 150 }); }
    if (id !== run) return; if (performance.now() - t0 > 40) { Map2.invalidate(); await wait(0); if (id !== run) return; t0 = performance.now(); }
  }
}

// ---------- 引导 ----------
function coach(i) { const c = $('#coach'), [t, x] = COACH[i], L = COACH.length; c.hidden = false; c.innerHTML = `<h3>${t}</h3><p>${x}</p><div class="row"><span class="mu">${i + 1} / ${L}</span><span class="row">${i ? `<button class="sm" data-a="coach:${i - 1}">上一步</button>` : '<button class="sm" data-a="coachx">跳过</button>'}${i < L - 1 ? `<button class="sm pri" data-a="coach:${i + 1}">下一步</button>` : '<button class="sm pri" data-a="coachx">开始指挥</button>'}</span></div>`; }

Object.assign(window, { SEF: { M, get G() { return G; }, V, X, S, Map2, W, Save, rng, act, canAttack, N, click } });
boot();
