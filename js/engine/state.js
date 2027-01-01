// 游戏状态：建局、部署、索引、单位数值
import { M, TER, dist, hexAtLL, hexAtKm, llKm, within, nbs } from './geo.js';
import { RNG } from './rng.js';
import { EQ, SU, AIR } from '../data/equip.js';
import { TOE, NMOR } from '../data/toe.js';
import { LEADERS, SUR } from '../data/leaders.js';
import { START, SPEC } from '../data/oob.js';
import { REINF, WITHDRAW } from '../data/oob2.js';
import { SCEN } from '../data/scen.js';
import { initArmies } from './army.js';

export let G = null;
export const X = { at: new Map(), zoc: [null, null], byId: new Map(), act: null }; // 派生索引，不入存档
export const rng = new RNG(1);
const resetX = () => { for (const k of ['fdist', 'front', 'supd', 'supo', 'net0', 'net1', 'rec']) delete X[k]; }; // 清掉上一局的派生数据
export const setG = g => { G = g; resetX(); reindex(); };

export const DAY = 864e5;
export const dateOf = t => new Date(Date.parse(G.date0 + 'T00:00:00Z') + (t - 1) * 7 * DAY);
let ymD = '', ymC = []; // 电脑回合里每走一步都要问年月，算过的记下来
export const ym = (t = G.turn) => { if (ymD !== G.date0) { ymD = G.date0; ymC = []; } return ymC[t] || (ymC[t] = ymOf(t)); };
const ymOf = t => { const d = dateOf(t); return String(d.getUTCFullYear()).slice(2) + String(d.getUTCMonth() + 1).padStart(2, '0'); };
export const iso = t => dateOf(t).toISOString().slice(0, 10);
export const turnAt = s => Math.max(1, Math.ceil((Date.parse(s + 'T00:00:00Z') - Date.parse(G.date0 + 'T00:00:00Z')) / (7 * DAY)) + 1);
const ymn = s => { const y = +s.slice(0, 2), m = +s.slice(2, 4); return y * 12 + m; };
export const inYm = (a, b, c = ym()) => c >= a && (c <= b || b >= '4503'); // 1945 年 3 月以后的条目视为长期有效
export function natMor(c, t = ym()) {
  const T = NMOR[c] || NMOR.G, k = ymn(t); let v = T[0][1];
  for (let i = 0; i < T.length; i++) { const [a, x] = T[i]; if (k >= ymn(a)) { v = x; const n = T[i + 1]; if (n && k < ymn(n[0])) v = x + (n[1] - x) * (k - ymn(a)) / (ymn(n[0]) - ymn(a)); } }
  return v + (G?.ev?.wm?.[c === 'S' ? 1 : 0] || 0);
}

/** 战略抉择带来的临时增减，返回倍率 */
export const mod = (s, k) => { let m = 1; for (const x of G.ch?.m || []) if (x.s === s && x.k === k && G.turn < x.to) m += x.v; return Math.max(.2, m); };

// ---------- 索引 ----------
export function reindex() {
  X.at = new Map(); X.byId = new Map(); X.zoc = [new Uint8Array(M.N), new Uint8Array(M.N)]; X.lead = new Map(); X.hqm = null;
  for (const u of G.u) { X.byId.set(u.id, u); if (u.h >= 0) { put(u); } }
  for (const l of G.lead) X.lead.set(l.id, l);
  X.act = null;
  if (G.box) { const [w, s, e, n] = G.box; X.act = new Uint8Array(M.N); const a = llKm(w, n), b = llKm(e, n), c = llKm(w, s), d = llKm(e, s); const x0 = Math.min(a[0], c[0]), x1 = Math.max(b[0], d[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(c[1], d[1]); for (let i = 0; i < M.N; i++) X.act[i] = M.cx[i] >= x0 && M.cx[i] <= x1 && M.cy[i] >= y0 && M.cy[i] <= y1 ? 1 : 0; }
}
export const active = h => !X.act || X.act[h] === 1;
export const passable = h => h >= 0 && M.land[h] === 1 && active(h);
export const zocs = u => u.t !== 'hq' && u.st !== 2 && !u.rt;
function put(u) { let a = X.at.get(u.h); if (!a) X.at.set(u.h, a = []); a.push(u); if (zocs(u)) for (let d = 0; d < 6; d++) { const j = M.nb[u.h * 6 + d]; if (j >= 0) X.zoc[u.s][j]++; } }
function take(u) { const a = X.at.get(u.h); if (!a) return; const i = a.indexOf(u); if (i >= 0) a.splice(i, 1); if (!a.length) X.at.delete(u.h); if (u._z ?? zocs(u)) for (let d = 0; d < 6; d++) { const j = M.nb[u.h * 6 + d]; if (j >= 0) X.zoc[u.s][j]--; } }
export function place(u, h) { if (u.h >= 0) take(u); u.h = h; if (h >= 0) put(u); }
export function setSt(u, st) { const h = u.h; if (h >= 0) take(u); u.st = st; if (h >= 0) put(u); }
/** 败退混乱：到本方下一回合开始前失去控制区 */
export function setRt(u, v) { if (!!u.rt === !!v) return; const h = u.h; if (h >= 0) take(u); if (v) u.rt = 1; else delete u.rt; if (h >= 0) put(u); }
const NONE = Object.freeze([]);
export const at = h => X.at.get(h) || NONE;
export const combatAt = (h, s) => { const A = X.at.get(h), o = []; if (A) for (let i = 0; i < A.length; i++) { const u = A[i]; if (u.t !== 'hq' && (s == null || u.s === s)) o.push(u); } return o; };
export const enemyAt = (h, s) => { const A = X.at.get(h); if (A) for (let i = 0; i < A.length; i++) if (A[i].s !== s && A[i].t !== 'hq') return true; return false; };
export const stackPts = h => { const A = X.at.get(h); let n = 0; if (A) for (let i = 0; i < A.length; i++) n += TOE[A[i].t].sz; return n; };
export const STACK = 6;
export const U = id => X.byId.get(id);
export const nb = h => nbs(h);
export function removeUnit(u, why) { place(u, -1); u.dead = why || 1; u.dt = G.turn; gone++; }
/** 覆灭六周以上的部队只保留战史需要的内容，长局存档能小四分之一左右 */
const KEEP = new Set(['id', 'n', 'ab', 's', 'c', 't', 'g', 'lv', 'h', 'hq', 'w', 'l', 'ks', 'hon', 'dead', 'dt', 'mor', 'exp', 'el', 'th', 'nd']);
export function trimDead() { for (const u of G.u) if (u.dead && u.sup != null && u.dt <= G.turn - 6) { for (const k in u) if (!KEEP.has(k)) delete u[k]; u.el = {}; u.mor = Math.round(u.mor || 0); u.exp = Math.round(u.exp || 0); } }
// 长局里覆灭的单位占大半，存活名单只在有单位增减时重建
let gone = 0, al = { u: null, n: 0, g: 0, L: [] };
const alive = () => { const U = G.u; if (al.u !== U || al.n !== U.length || al.g !== gone) al = { u: U, n: U.length, g: gone, L: U.filter(u => !u.dead) }; return al.L; };
export const live = s => { const A = alive(), o = []; for (let i = 0; i < A.length; i++) { const u = A[i]; if (u.h >= 0 && (s == null || u.s === s)) o.push(u); } return o; };
export const divs = s => { const A = alive(), o = []; for (let i = 0; i < A.length; i++) { const u = A[i]; if (u.h >= 0 && u.t !== 'hq' && (s == null || u.s === s)) o.push(u); } return o; };

// ---------- 单位数值 ----------
export const toe = u => TOE[u.t];
export function rawCV(u) { let r = 0; for (const e in u.el) r += u.el[e] * EQ[e].cv; return r; }
export const pct = u => u.t === 'hq' ? 1 : Math.min(1.2, rawCV(u) / TOE[u.t].raw);
export const men = u => { let m = 0; for (const e in u.el) m += u.el[e] * EQ[e].men; return Math.round(m); };
export const tanks = u => { let m = 0; for (const e in u.el) if (EQ[e].cat === 'tk') m += u.el[e]; return Math.round(m); };
export const guns = u => { let m = 0; for (const e in u.el) if (EQ[e].cat === 'art' || EQ[e].cat === 'at' || e[0] === 'm' && e !== 'mg' && e !== 'mard') m += u.el[e]; return Math.round(m); };
/** 难度：玩家对电脑时，玩家部队的战斗素质增减。双方都是玩家或都是电脑时不变 */
export const EDGE = [1.25, 1, .85];
export const DIFF = [['从容', '你的部队战斗力高四分之一，补充也更快，适合熟悉玩法'], ['标准', '双方条件相同'], ['严峻', '你的部队战斗力低一成半，电脑补充更快，也更敢反击']];
const edge = s => G.human[s] && !G.human[1 - s] ? EDGE[G.diff] ?? 1 : 1;
/** 高级设置：双方各项的百分比，G.adj = { cv: [轴心国, 苏联], … }，全是 100 时为 null */
export const ADJ = [['cv', '战斗力', '所有部队进攻和防守的战斗力'], ['sup', '补给', '铁路货运量和送到部队手里的补给'], ['men', '兵员与军备', '每周新增的人力、军备和增援部队'], ['ind', '坦克、飞机和卡车', '每周的产量，打得越久越明显']];
export const ADJR = [50, 150, 10];
export const adj = (s, k) => (G.adj?.[k]?.[s] ?? 100) / 100;
/** 只留下有效的数值；没有任何改动时返回 null */
export function cleanAdj(o) { const r = {}; let n = 0; for (const [k] of ADJ) { const v = [0, 1].map(s => { const x = Math.round(+o?.[k]?.[s] / ADJR[2]) * ADJR[2]; return x >= ADJR[0] && x <= ADJR[1] ? x : 100; }); if (v[0] !== 100 || v[1] !== 100) { r[k] = v; n++; } } return n ? r : null; }
export const quality = u => (.35 + .9 * u.exp / 100) * (.2 + u.mor / 100) * edge(u.s) * adj(u.s, 'cv');
export const supF = u => (.35 + .65 * Math.min(1, u.sup / 60)) * (.55 + .45 * Math.min(1, u.amm / 50));
export const CVK = 120;
/** 战斗值：k 'a' 进攻 / 'd' 防御（不含地形工事） */
export function cv(u, k = 'a') {
  if (u.t === 'hq' || u.sup == null) return 0;
  let r = 0;
  for (const e in u.el) { const q = EQ[e], n = u.el[e]; r += n * q.cv * (k === 'a' ? (q.cat === 'tk' ? 1.2 : q.cat === 'at' ? .5 : q.cat === 'inf' ? .9 : 1) : (q.cat === 'tk' ? .8 : q.cat === 'at' ? 1.4 : 1.05)); }
  r = r / CVK * quality(u) * (1 - .5 * u.fat / 100) * supF(u);
  if (u.st === 2) r *= .3;
  if (toe(u).mob === 'mot' && k === 'a') r *= .6 + .4 * Math.min(1, u.fuel / 40);
  const w = G.wx[M.zone[u.h < 0 ? 0 : u.h]] ;
  r *= frost(u, k, w);
  return r;
}
/** 1941 年 12 月到次年 2 月：苏军冬季反攻 */
export const first = () => { const y = ym(); return y >= '4112' && y <= '4202'; };
/** 首个冬季：德军和仆从军缺冬装，战斗力下降，进攻受的影响更大；芬兰军例外。先运冬装的抉择能减轻一半 */
export function frost(u, k, w = G.wx[M.zone[u.h]]) { if (u.s !== 0 || u.c === 'F' || w < 3 || ym() > '4203') return 1; return 1 - (1 - (first() ? (k === 'a' ? .5 : .8) : 1) * (w === 4 ? .85 : 1)) * Math.min(1, mod(0, 'cold')); }
export const fortMul = f => 1 + f * .32;
export const terMul = h => 1 + (TER[M.ter[h]].def - 1) * .75;
export const defMul = h => terMul(h) * fortMul(G.fort[h]);
export const defCV = (h, s) => combatAt(h, s).reduce((a, u) => a + cv(u, 'd'), 0) * defMul(h);

/** 进攻协同：苏军早期各兵种协同薄弱 */
export const coord = s => { const y = ym(); return s === 0 ? (y < '4401' ? 1 : .95) : y < '4111' ? .72 : first() ? .84 : y < '4211' ? .74 : y < '4307' ? .71 : y < '4406' ? .77 : y < '4501' ? .93 : 1; };
export const leaderOf = u => X.lead.get(u.ld);
export const hqOf = u => X.byId.get(u.hq);
export function chain(u) { const o = []; let q = hqOf(u), n = 0; while (q && n++ < 6) { o.push(q); q = hqOf(q); } return o; }
export function subs(id) { return G.u.filter(u => u.hq === id && !u.dead); }
/** 指挥检定：沿指挥链逐级尝试，返回成功次数的系数 */
export function leadRoll(u, k, R = rng) {
  let q = u.t === 'hq' ? u : hqOf(u), p = 1, n = 0;
  while (q && n < 4) { const l = leaderOf(q); if (l) { const far = q.h < 0 || u.h < 0 ? 0 : dist(u.h, q.h); const pen = (far > cmdRange(q) ? .5 : 1) * loadPen(q); if (R.p(l[k] / 10 * p * pen)) return true; } p *= .5; n++; q = hqOf(q); }
  return false;
}
/** 一个司令部最多能顺畅指挥几个直属师旅：军 6 个，轴心国集团军 12 个，苏军集团军 14 个 */
export const cmdCap = q => q.lv === 1 ? 6 : q.lv === 2 ? q.s ? 14 : 12 : 999;
/** 各司令部直属师旅数记在 q.nd，每周开始和改隶时更新 */
export function countSubs() { for (const u of G.u) if (u.t === 'hq') u.nd = 0; for (const u of G.u) if (u.t !== 'hq' && !u.dead && u.h >= 0) { const q = hqOf(u); if (q) q.nd = (q.nd || 0) + 1; } }
/** 超出指挥能力后，指挥官的各项检定按比例变难 */
export const loadPen = q => Math.min(1, cmdCap(q) / (q.nd || 1));
export const cmdRange = q => [0, 5, 9, 24, 99][q.lv];
export const sname = ['轴心国', '苏联'];

// ---------- 名称 ----------
const LAB = { i: 'gi41', p: 'gp41', pc: 'gpc41', m: 'gm41', mg: 'gpg43', mb: 'gmb', mt: 'gmt', j: 'gj', s: 'gs', L: 'gl', hc: 'gc', T: 'gt', vg: 'vg44' };
const MIN = { R: '罗马尼亚', H: '匈牙利', I: '意大利', V: '斯洛伐克', F: '芬兰' };
const MINT = { i: 'ai', mb: 'ab', mt: 'amt', c: 'ac', a: 'aa', m: 'am', v: 'amt' };
const MINN = { i: '步兵师', mb: '山地旅', mt: '山地师', c: '骑兵旅', a: '装甲师', m: '快速师', v: '山地师' };
const SOVT = { r: ['sr41', '步兵师'], rn: ['sg43', '近卫步兵师'], rc: ['rc43', '步兵军'], rg: ['gc43', '近卫步兵军'], rb: ['sb41', '步兵旅'], t: ['st41', '坦克师'], md: ['sm41', '摩托化师'], tb: ['tb41', '坦克旅'], tc: ['tc42', '坦克军'], mc: ['mc42', '机械化军'], c: ['sc41', '骑兵师'], cc: ['cc43', '近卫骑兵军'], mr: ['smt', '山地步兵师'], fr: ['sfr', '筑垒地域'], ab: ['sab', '空降兵师'], ad: ['sad', '突破炮兵师'], sk: ['sk41', '滑雪旅'] };
const NUMR = { r: [52, 420], rn: [3, 128], rc: [3, 135], rg: [2, 40], rb: [8, 260], t: [101, 112], md: [101, 110], tb: [2, 260], tc: [1, 31], mc: [1, 9], c: [19, 115], cc: [1, 19], fr: [1, 160], ad: [1, 31], sk: [1, 60], ab: [1, 10], i: [327, 399], L: [1, 22], vg: [560, 599], T: [501, 510] };
export function upTOE(t, y) { for (let n = 0; n < 6; n++) { const q = TOE[t].up; if (q && y >= q[1]) t = q[0]; else break; } return t; }
/** 解析单位记号，返回 {t,c,n,ab,g} */
export function parseTok(tok, side, used, y) {
  let t, c, n, ab, g = 0;
  if (side === 0) {
    const mm = tok.match(/^([RHIVF])(mb|mt|[icamv])(\d+)/);
    if (mm) { c = mm[1]; t = c === 'F' ? 'fi' : MINT[mm[2]]; if (c === 'V' && mm[2] === 'i') t = 'gs'; n = `${MIN[c]}第${mm[3]}${c === 'I' && mm[2] === 'm' ? '快速师' : MINN[mm[2]]}`; ab = mm[3]; }
    else {
      c = 'G';
      const sp = tok.match(/^(mgx?|mb|m|i|hc)(SS[A-Z]|GD|HG|FHH)(\w*)$/);
      if (sp && SPEC[sp[2]]) { const v = SPEC[sp[2]]; t = LAB[sp[1]]; if (sp[1] === 'mg') { t = y >= '4310' ? 'gp43' : 'gpg43'; if (y < '4310' && ['SSL', 'SSR', 'SST', 'GD'].includes(sp[2])) t = 'gp43'; } if (sp[1] === 'm' && y >= '4211') t = 'gpg43'; n = v[0]; ab = v[1]; g = 1; }
      else {
        const q = tok.match(/^(pc|p|mg|mb|mt|m|i|j|s|L|hc|T|vg|gl)\*?(\d*)(\w*)$/) || ['', 'i', '', ''];
        t = q[1] === 'gl' ? 'gl' : LAB[q[1]] || 'gi41'; let num = q[2] || String(freeNum(q[1], used, side)); if (/j/.test(q[3] || '') && q[1] === 'i') t = 'gj'; if (/m/.test(q[3] || '') && q[1] === 'i') t = 'gm41';
        const nm = { gi41: '步兵师', gp41: '装甲师', gpc41: '装甲师', gm41: '摩托化步兵师', gpg43: '装甲掷弹兵师', gmb: '摩托化旅', gmt: '山地师', gj: '猎兵师', gs: '保安师', gl: '空军野战师', gc: '骑兵师', gt: '重装甲营', vg44: '国民掷弹兵师' }[t];
        n = `第${num}${nm}`; ab = num;
      }
    }
  } else {
    c = 'S';
    const q = tok.match(/^([a-z]+)(?:\*\d+|(\d+))?(\w*)$/); let k = q[1];
    let num = q[2] || String(freeNum(k, used, side)); const gd = /g/.test(q[3] || '');
    t = SOVT[k][0]; n = (gd ? '近卫' : '') + (SOVT[k][1].startsWith('近卫') ? '近卫第' + num + SOVT[k][1].slice(2) : '第' + num + SOVT[k][1]); ab = num; g = gd || ['rn', 'rg', 'cc'].includes(k) ? 1 : 0;
    if (k === 't' && y >= '4109') t = 'st41'; if (k === 'ab') { if (y < '4211') n = `第${num}空降军`; else { n = `近卫第${num}空降兵师`; g = 1; } }
  }
  t = t === 'st41' && y < '4201' ? t : upTOE(t, y);
  used.add(side + tok.replace(/\*.*/, '') + ':' + ab);
  used.add(side + n);
  return { t, c, n, ab, g };
}
/** 番号是否已被现役部队或途中的增援占用 */
export const taken = (s, n) => G.u.some(u => u.s === s && u.n === n && !u.dead) || G.rein.some(r => r.s === s && r.n === n);
/** 编制表里同一番号出现两次时，后一个改用空闲番号 */
function uniq(p, tok, side, seen, used) {
  if (seen.has(p.n)) { const k = tok.match(/^[a-z]+/i)[0], [a, b] = NUMR[k] || [400, 999]; for (let n = b; n >= a; n--) { const m = p.n.replace(p.ab, n); if (seen.has(m) || used.has(side + k + '#' + n)) continue; p.n = m; p.ab = String(n); used.add(side + k + '#' + n); break; } }
  seen.add(p.n);
}
function freeNum(k, used, side) { const [a, b] = NUMR[k] || [400, 999]; for (let i = 0; i < 400; i++) { const n = rng.i(b - a + 1) + a; const nm = side ? '第' + n + SOVT[k][1] : null; if (!used.has(side + k + '#' + n) && !(nm && (used.has(side + nm) || used.has(side + '近卫' + nm)))) { used.add(side + k + '#' + n); return n; } } return b + rng.i(500); }

export function mkUnit(p, side, hq, str, exp, tk = str) {
  const T = TOE[p.t], el = {};
  for (const e in T.el) { const f = EQ[e].cat === 'tk' ? tk : str; el[e] = Math.max(0, Math.round(T.el[e] * Math.min(1, f * rng.r(.92, 1.08)))); }
  const nm = natMor(p.c) + (p.g ? 9 : 0) + (T.sym === 'arm' && side === 0 ? 5 : 0);
  return { id: G.nid++, n: p.n, ab: p.ab, s: side, c: p.c, t: p.t, g: p.g || 0, h: -1, hq, el, mor: Math.round(nm + rng.r(-4, 4)), exp: Math.round(exp + (p.g ? 10 : 0) + rng.r(-6, 6)), fat: 5, sup: 90, fuel: 95, amm: 95, mp: 0, mpm: 0, st: 0, iso: 0, w: 0, l: 0 };
}
export function mkLeader(side, spec, r) {
  const base = LEADERS.find(l => l.s === side && l.n === spec);
  const R = (a, b) => Math.round(rng.r(a, b)); const sv = side === 1 ? -0.7 : 0.4;
  const l = base ? { ...base } : { n: spec || SUR[side][rng.i(SUR[side].length)], s: side, r: r >= 3 ? 3 : r, pol: R(3, 7), mor: Math.max(2, R(4 + sv, 7 + sv)), ini: Math.max(2, R(4 + sv, 7 + sv)), adm: Math.max(2, R(4 + sv, 7 + sv)), mech: Math.max(2, R(3 + sv, 6 + sv)), inf: Math.max(2, R(4 + sv, 7 + sv)), air: 3 };
  l.id = G.nid++; l.hq = 0; l.win = 0; l.lose = 0; G.lead.push(l); X.lead?.set(l.id, l); return l;
}

/** 在 h 附近寻找本方可堆叠格 */
export function findSpot(h, s, sz, maxr = 14, avoidZ = false) {
  if (h < 0) return -1;
  let f = [h]; const seen = new Set(f);
  for (let k = 0; k <= maxr; k++) {
    const n = [];
    for (const x of f) { if (passable(x) && G.own[x] === s && !enemyAt(x, s) && stackPts(x) + sz <= STACK && !(avoidZ && X.zoc[1 - s][x])) return x; }
    for (const x of f) for (let d = 0; d < 6; d++) { const j = M.nb[x * 6 + d]; if (j >= 0 && !seen.has(j)) { seen.add(j); n.push(j); } }
    f = n;
  }
  return -1;
}
const inPoly = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };

// ---------- 开局 ----------
export function newGame(sid, opt = {}) {
  const S = SCEN[sid], B = START[S.start], want = opt.mode || (opt.full ? 'camp' : 'scen'), mode = want === 'camp' && !S.full ? 'scen' : want;
  G = {
    v: 2, sid, name: S.n, date0: B.date, turn: 1, T: mode === 'conq' ? 9999 : mode === 'camp' ? S.full : S.T, mode, full: mode === 'camp', side: 0, nid: 1, rs: opt.seed || (Date.now() & 0xffffffff) >>> 0, human: opt.human || [true, false], diff: opt.diff ?? 1, fow: opt.fow ?? true,
    own: new Uint8Array(M.N), own0: null, fort: new Float32Array(M.N), rail: new Float32Array(M.N), box: S.box || null,
    u: [], lead: [], air: [], pool: [{}, {}], city: {}, wx: [0, 0, 0, 0, 0], wa: 0, dep: [{}, {}], rr: [], rein: [], loss: [nl(), nl()], el: [{}, {}], hist: [], log: [], rec: [{}, {}], ev: {}, battles: [], stats: {}, over: null, S1: { surprise: B.surprise ? 1 : 0 },
  };
  const aj = cleanAdj(opt.adj); if (aj) G.adj = aj;
  resetX(); rng.s = G.rs; X.at = new Map(); X.byId = new Map(); X.lead = new Map(); X.zoc = [new Uint8Array(M.N), new Uint8Array(M.N)]; reindex();
  // 控制区
  const poly = l => l.map(p => llKm(...p));
  if (!B.line) for (let i = 0; i < M.N; i++) G.own[i] = M.cty[i] === 'S' ? 1 : 0;
  else {
    const L = poly(B.line), W = [[-500, -500], [L[0][0], -500], ...L, [L[L.length - 1][0], M.hkm + 500], [-500, M.hkm + 500]];
    const F = B.finn && [[-500, -500], ...poly(B.finn), [poly(B.finn).at(-1)[0] + 10, -500]];
    for (let i = 0; i < M.N; i++) {
      let o = inPoly(M.cx[i], M.cy[i], W) ? 0 : 1;
      if (B.finn && M.lat[i] > 59.9) o = inPoly(M.cx[i], M.cy[i], F) || (M.cty[i] === 'F' && M.cx[i] <= F[1][0]) ? 0 : 1; // 战线以西的芬兰本土始终归芬兰
      G.own[i] = o;
    }
    for (const [s, p] of B.pocketPoly || []) { const q = poly(p); for (let i = 0; i < M.N; i++) if (inPoly(M.cx[i], M.cy[i], q)) G.own[i] = s; }
    for (const [s, lo, la, r] of B.pocket || []) for (const h of within(hexAtLL(lo, la), r)) if (M.land[h]) G.own[h] = s;
  }
  G.own0 = G.own.slice();
  const y = ym(1), used = new Set(), seen = new Set();
  // 预登记全部固定番号，避免自动编号重复
  for (const q of B.hq) for (const k of (q.u || '').split(' ')) if (k && !k.includes('*')) used.add((q.s || 0) + k.replace(/^([a-z]+)(\d+).*/i, '$1#$2'));
  const hqs = {}, inBox = h => !G.box || X.act[h];
  for (const q of B.hq) {
    const s = q.s || 0; let h0;
    const toks = []; for (const k of (q.u || '').split(' ')) { if (!k) continue; const m = k.match(/\*(\d+)$/); if (m) for (let i = 0; i < +m[1]; i++) toks.push(k); else toks.push(k); }
    const c0 = q.c || (s ? 'S' : 'G');
    const seg = q.seg && [llKm(q.seg[0], q.seg[1]), llKm(q.seg[2], q.seg[3])];
    h0 = q.at ? M.city[q.at].h : hexAtKm((seg[0][0] + seg[1][0]) / 2 + (s ? 60 : -60), (seg[0][1] + seg[1][1]) / 2);
    if (h0 < 0) h0 = hexAtLL((q.seg[0] + q.seg[2]) / 2, (q.seg[1] + q.seg[3]) / 2);
    if (q.lv === 2 && !inBox(h0) && !(seg && toks.length && inBox(hexAtKm(...seg[0])))) continue;
    const H = mkHQ(s, q.n, c0, q.lv, hqs[q.up]?.id || 0, q.ld); hqs[q.id] = H; H.k = q.id;
    if (q.lv >= 3) H.at0 = h0;
    H.su = {}; const su = q.su || (q.lv === 2 && toks.length > 3 ? defSU(s, y) : '');
    for (const e of su.split(' ')) if (e) { const [a0, n] = e.split(':'), a = a0 === 'stugg' ? 'stug' : a0; if (!SU[a].from || SU[a].from <= y) H.su[a] = +n; }
    // 军部
    const cs = (q.corps || '').split(' ').filter(Boolean).map((k, i) => {
      const n = k.replace(/\D/g, ''), a = k.replace(/\d/g, ''); const nm = a === 'm' ? `第${n}装甲军` : a === 'g' ? `第${n}山地军` : a === 'S' ? `党卫军第${n}装甲军` : `第${n}军`;
      const C = mkHQ(0, y < '4206' && a === 'm' ? `第${n}摩托化军` : nm, 'G', 1, H.id, (q.cl || '').split(' ')[i]); C.su = rng.p(.6) ? { pio: 1 } : { hart: 1 }; return C;
    });
    const N = toks.length, fr = B.fort || 0;
    const ord = toks.map((k, i) => {
      const p = parseTok(k, s, used, y), T = TOE[p.t]; uniq(p, k, s, seen, used); let sf = B.str[s], tf = B.tank[s];
      if (s === 0 && p.c !== 'G') sf = Math.min(.95, sf + .05);
      if (sid !== 'barb' && T.sym === 'fort') sf = .9;
      const own = cs.length ? cs[Math.min(cs.length - 1, Math.floor(i * cs.length / N))].id : H.id;
      const u = mkUnit(p, s, own, sf, B.exp[p.c] ?? 45, tf); G.u.push(u); X.byId.set(u.id, u);
      let tx, ty, dep = 0;
      if (seg) { const f = N === 1 ? .5 : ((i * (cs.length ? 1 : 1)) % N + .5) / N; tx = seg[0][0] + (seg[1][0] - seg[0][0]) * f; ty = seg[0][1] + (seg[1][1] - seg[0][1]) * f; if (q.d && s) { dep = (T.mob === 'mot' ? .45 + .55 * rng.f() : rng.f()) * q.d; if (i % 2 === 0 && T.mob !== 'mot') dep = 0; } if (dep) tx += (s ? 1 : -1) * dep * 25; }
      let h = seg ? hexAtKm(tx, ty) : h0; if (h < 0) h = h0;
      h = findSpot(h, s, T.sz, 26);
      if (h >= 0 && inBox(h)) { place(u, h); if (s && T.sym === 'fort') G.fort[h] = Math.max(G.fort[h], 3); } else removeUnit(u, 'x');
      return u;
    });
    const alive = ord.filter(u => u.h >= 0);
    // 司令部位置：本方纵深
    const back = (list, r) => { if (!list.length) return h0; let x = 0, yy = 0; for (const u of list) { x += M.cx[u.h]; yy += M.cy[u.h]; } x = x / list.length + (s ? 1 : -1) * 25 * r; yy /= list.length; const h = hexAtKm(Math.max(20, Math.min(M.wkm - 30, x)), yy); return h < 0 ? list[0].h : h; };
    for (const C of cs) { const L = alive.filter(u => u.hq === C.id); if (!L.length) { removeUnit(C, 'x'); continue; } const h = findSpot(back(L, 1), s, 0, 20); if (h >= 0) place(C, h); }
    if (q.lv === 2) { if (!alive.length) { removeUnit(H, 'x'); } else place(H, findSpot(q.at ? h0 : back(alive, cs.length ? 3 : 2), s, 0, 20)); }
    else { const h = findSpot(h0, s, 0, 30); if (h >= 0) place(H, h); }
  }
  G.u = G.u.filter(u => u.dead !== 'x'); for (const u of G.u) if (u.t !== 'hq' && X.byId.get(u.hq)?.dead) u.hq = 0;
  // 空军
  for (const [k, n, ld, base, ws] of B.air) {
    const w = ws.split(' ').map(z => { const [m, c] = z.split(':'); return { m, n: +c, dam: Math.round(c * .12), exp: Math.round((AIR[m].s ? (y < '4207' ? 42 : y < '4401' ? 52 : 62) : (y < '4301' ? 78 : y < '4401' ? 70 : 58)) + rng.r(-5, 5)), fat: 0 }; });
    const s = AIR[w[0].m].s, h = M.city[base].h; if (!inBox(h) && G.box) { if (!S.air?.includes(k)) continue; }
    let H = G.own[h] === s && inBox(h) ? h : findSpot(h, s, 0, 60); if (H < 0) continue;
    const l = mkLeader(s, ld, 3); if (!LEADERS.some(z => z.n === ld)) l.air = Math.round(rng.r(4, s ? 6 : 7)); const a = { id: G.nid++, k, n, s, h: H, w, ld: l.id, gs: 1, auto: 1, mv: 0 }; G.air.push(a);
  }
  if (B.tight) for (const s of [0, 1]) spread(s);
  // 工事
  const front = new Set(); for (let i = 0; i < M.N; i++) if (M.land[i]) for (const j of nb(i)) if (M.land[j] && G.own[j] !== G.own[i]) { front.add(i); break; }
  for (const c of M.cities) if (c.f.includes('f')) G.fort[c.h] = Math.max(G.fort[c.h], ['sevastopol', 'leningrad', 'kronstadt'].includes(c.id) ? 4 : 2);
  if (B.line) for (const i of front) { if (combatAt(i).length) G.fort[i] = Math.max(G.fort[i], B.fort || 1.5); for (const j of nb(i)) if (B.fort && G.own[j] === G.own[i]) G.fort[j] = Math.max(G.fort[j], B.fort * .6); }
  // 资源
  for (const s of [0, 1]) G.pool[s] = { eq: {}, men: B.manp[s] * 1000 * (G.box ? .25 : 1), arm: B.arm[s] * 1000 * (G.box ? .3 : 1), hosp: 0, ap: s ? 40 : 50, trucks: s ? (y < '4301' ? 160000 : 320000) : y < '4301' ? 230000 : 170000, air: {}, railcap: 0 };
  for (const e in B.pool) G.pool[LEFT.has(e) ? 0 : 1].eq[e] = B.pool[e];
  for (const c of M.cities) G.city[c.id] = { d: 0, ev: 0, o: G.own[c.h] };
  // 铁道部队
  for (const [s, n, p] of [[0, '第1野战铁道部', 4], [0, '第2野战铁道部', 4], [0, '第3野战铁道部', 4], [0, '第4野战铁道部', 4], [1, '第1铁道兵旅', 4], [1, '第6铁道兵旅', 4], [1, '第13铁道兵旅', 4], [1, '第23铁道兵旅', 4]]) G.rr.push({ s, n, p, to: null });
  // 增援
  loadRein(0);
  G.wd = G.box ? [] : WITHDRAW.filter(w => w[0] > B.date).map(([d, l]) => ({ t: turnAt(d), l: l.split(' ') }));
  if (S.start === 'barb') { for (const u of G.u) if (u.c === 'F') u.st = 3; for (const u of G.u) if (u.s === 1 && u.t !== 'hq') { u.sup = 70; u.fuel = 55; u.amm = 60; } }
  if (sid === 'uran' || S.start === 'uran') for (const u of G.u) if (u.s === 0 && u.h >= 0 && M.cx[u.h] - 0 > 2050) { u.sup = 62; u.fuel = 45; u.amm = 65; }
  G.used = [...used];
  reindex(); initArmies(S.start);
  return G;
}
/** 展开：把同一集团军里堆叠或待在第二线的步兵师挪到前线的空格，免得开局就有缺口 */
function spread(s) {
  const top = u => { let q = U(u.hq); while (q && q.lv < 2) q = U(q.hq); return q; }, line = h => nb(h).some(j => M.land[j] && G.own[j] === 1 - s), cnt = h => combatAt(h).length;
  const D = divs(s).filter(u => u.h >= 0 && TOE[u.t].mob === 'foot' && u.c !== 'F' && top(u)), E = []; for (let h = 0; h < M.N; h++) if (M.land[h] && G.own[h] === s && (!G.box || X.act[h]) && !cnt(h) && line(h)) E.push(h);
  const open = h => nb(h).filter(j => cnt(j) && G.own[j] === s).length;
  while (E.length) {
    E.sort((a, b) => open(a) - open(b) || a - b); const h = E.shift(); let b = null, bs = 1e9;
    for (const u of D) { const d = dist(u.h, h), f = line(u.h), n = cnt(u.h); if (d > 5 || f && n < 2) continue; const v = d + (f ? 4 - n : 0) + (nb(h).some(j => at(j).some(x => x.hq === u.hq)) ? 0 : .5); if (v < bs) bs = v, b = u; }
    if (b) place(b, h);
  }
}
const LEFT = new Set(['pz2', 'pz38', 'pz3', 'pz3l', 'pz4', 'pz4g', 'pz5', 'pz6', 'pz6b', 'stug', 'stugg', 'mard', 'hetz', 'r2']);
/** 载入第 after 周之后、终局之前的历史增援 */
export function loadRein(after) {
  if (G.box) return; const have = new Set(G.u.filter(u => !u.dead).map(u => u.n)), L = [];
  for (const [d, s, c, list, str] of REINF) if (d > G.date0) { const t = turnAt(d); if (t > after && t <= G.T) for (const k of list.split(' ')) L.push({ t, s, c, k, str }); }
  G.rein.push(...L.filter(r => !have.has(parseTok(r.k, r.s, new Set(), ym(r.t)).n)));
}
export const nl = () => ({ men: 0, cap: 0, tk: 0, gun: 0, air: 0, div: 0 });
const defSU = (s, y) => s ? (y < '4111' ? 'sap:1 gun:1' : y < '4301' ? 'sap:1 gun:1 kat:1 iptap:1' : 'sap:2 gun:2 kat:2 iptap:1') : 'pio:2 hart:1';
export function mkHQ(s, n, c, lv, up, ld) {
  const l = mkLeader(s, ld, lv >= 3 ? 4 : lv === 2 ? 3 : 2);
  const u = { id: G.nid++, n, ab: '', s, c, t: 'hq', lv, h: -1, hq: up, el: {}, su: {}, mor: 70, exp: 70, fat: 0, sup: 100, fuel: 100, amm: 100, mp: 0, mpm: 0, st: 0, iso: 0, ld: l.id, nd: 0 };
  l.hq = u.id; G.u.push(u); X.byId.set(u.id, u); return u;
}
export function log(k, s, m, h = -1) { G.log.push({ t: G.turn, sd: G.side, k, s, m, h }); if (G.log.length > 1500) G.log.splice(0, 300); }
/** 战线格：本方控制、与敌控陆地相邻 */
export function frontHexes(s) { const o = []; for (let i = 0; i < M.N; i++) if (G.own[i] === s && passable(i)) for (let d = 0; d < 6; d++) { const j = M.nb[i * 6 + d]; if (j >= 0 && passable(j) && G.own[j] !== s) { o.push(i); break; } } return o; }
