// 房间：玩家名单、阵营与分工、命令转发、回合交接。房主的浏览器运行规则引擎
import { G } from '../engine/state.js';
import * as S from '../engine/state.js';
import { run } from '../engine/cmd.js';
import { armies, rosters } from '../engine/army.js';
import { M } from '../engine/geo.js';
import * as Sync from './sync.js';
import { Link, listen, dial, rid, code, decode } from './link.js';

export const VER = globalThis.SEF_BUILD?.net || 'dev', MAX = 8;
/** 当前房间；null 为单机。players: {p 编号, n 名字, s 阵营, on 在线, done 本周完成} */
export let R = null;
export const H = {}; // 界面回调：lobby, state, patch, phase, ev, chat, drop, closed
const clean = (t, n) => String(t ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const TK = 'sef-token', token = () => { try { let t = localStorage.getItem(TK); if (!t) localStorage.setItem(TK, t = rid(16)); return t; } catch { return rid(16); } };
export const online = () => !!R, isHost = () => !!R?.host, me = () => R?.players.find(x => x.p === R.me);
export const mates = s => R ? R.players.filter(x => x.s === s) : [];
export const nameOf = p => R?.players.find(x => x.p === p)?.n || '队友';
const pub = () => ({ t: 'lobby', code: R.code, players: R.players.map(({ p, n, s, on, done }) => ({ p, n, s, on, done })), cfg: R.cfg, started: R.started });
const all = m => { for (const x of R.players) x.link?.send(m); };
export function sync() { if (!R?.host) return; all(pub()); H.lobby?.(); }

// ---------- 房主 ----------
export async function create(name, cfg, old) {
  R = { host: true, code: old?.code || rid(6), me: 0, players: old?.players?.map(x => ({ ...x, on: x.p === 0, link: null })) || [{ p: 0, n: clean(name, 12) || '房主', s: 0, on: true, done: false, token: token() }], cfg, started: !!old, chat: [], pend: [] };
  const r = R; await new Promise(ok => { r.srv = listen(r.code, l => admit(l), (on, e) => { if (R !== r) return ok(); if (e?.taken && !r.started && !r.lan) r.taken = 1; r.lan = on; H.lobby?.(); ok(); }); });
  if (r.taken && R === r && !old) { r.srv.close(); return create(name, cfg); } return r;
}
function admit(l) {
  if (!R?.host) return l.close(); let x = null; const t = setTimeout(() => { if (!x) l.close(); }, 12000);
  l.onmsg = m => {
    if (!R?.host) return; if (!x) {
      if (m.t !== 'hello') return; clearTimeout(t); if (m.v !== VER) { l.send({ t: 'no', m: '双方的游戏版本不同，请都刷新页面后再试' }); return setTimeout(() => l.close(), 800); }
      x = R.players.find(y => y.token === m.token && y.p); if (x) { const o = x.link; x.link = null; o?.close(); } else { if (R.players.length >= MAX) { l.send({ t: 'no', m: '房间已满' }); return setTimeout(() => l.close(), 800); } const n = [0, 1].map(s => mates(s).length), one = R.started && !n[0] !== !n[1] ? (n[1] ? 1 : 0) : -1; x = { p: Math.max(...R.players.map(y => y.p)) + 1, token: String(m.token).slice(0, 40), s: one >= 0 ? one : n[1] <= n[0] ? 1 : 0, done: false }; R.players.push(x); }
      x.n = clean(m.n, 12) || `玩家${x.p + 1}`; x.on = true; x.link = l; l.send({ t: 'hi', p: x.p }); l.send(pub()); if (R.started && G) l.send({ t: 'state', g: snap(), human: G.human }); say(`${x.n}${R.started ? '回到' : '进入'}房间`); sync(); if (R.started) H.phase?.(true); return;
    } try { serve(x, m); } catch (e) { console.error('命令处理失败', e); }
  };
  l.onclose = () => { clearTimeout(t); if (!x || !R?.host || x.link !== l) return; x.on = false; x.link = null; if (!R.started) R.players = R.players.filter(y => y !== x); say(`${x.n}离开了房间`); sync(); H.phase?.(true); check(); };
}
/** 给单个新连接的全量状态：先把差量发给其他人，再重设基准 */
function snap() { flush(); return Sync.full(); }
function serve(x, m) {
  if (m.t === 'side' && !R.started && (m.s === 0 || m.s === 1)) { x.s = m.s; sync(); }
  else if (m.t === 'chat') say(clean(m.m, 200), x.p, !!m.team);
  else if (!R.started) return;
  else if (m.t === 'cmd') { const r = R.lock ? { err: '参谋部正在执行命令，请稍候' } : R.ph?.k !== 'play' ? { err: '现在不能下达命令' } : run(m.k, m.a, { s: x.s, p: x.p }); flush(); x.link?.send({ t: 'ack', i: m.i, r }); if (!r.err) { if (m.k === 'attack') cast({ k: 'battle', h: r.rep.h, from: r.from, s: x.s, r: r.rep.r, win: r.rep.win }, x); H.patch?.(x); } }
  else if (m.t === 'exec') H.exec?.(x, m); else if (m.t === 'done') { x.done = !!m.v; sync(); check(); }
}
/** 广播战斗等演示事件 */
export function cast(e, but) { for (const x of R.players) if (x !== but) x.link?.send({ t: 'ev', e }); if (but && but.p !== R.me) H.ev?.(e); }
export function flush() { if (!R?.host || !G || !R.players.some(x => x.link)) return; const d = Sync.diff(); if (d) all({ t: 'patch', d }); }
export function phase(o) { R.ph = o; flush(); all({ t: 'phase', o: { ...o, left: o.end ? Math.max(0, o.end - Date.now()) : 0 } }); }
export function begin() { R.started = true; for (const x of R.players) x.done = false; const g = Sync.full(); for (const x of R.players) x.link?.send({ t: 'state', g, human: G.human }); sync(); }
export const newTurn = () => { for (const x of R.players) x.done = false; sync(); };
/** 当前行动方的在线玩家全部完成后交接 */
export function check() { if (!R?.host || !R.started || G?.over || R.lock || R.ph?.k !== 'play') return; const L = mates(G.side).filter(x => x.on); if (L.length && L.every(x => x.done)) H.turn?.(); }
/** 从北到南把集团军分给同阵营玩家 */
export function deal(s) {
  const P = mates(s), A = armies(s), Q = rosters(s); if (P.length < 2) { for (const q of A) delete q.pl; return; }
  const L = A.map(q => { const U = Q.get(q.id) || []; return [U.length ? U.reduce((a, u) => a + M.cy[u.h], 0) / U.length : M.cy[q.h], U.length, q]; }).sort((a, b) => a[0] - b[0]), tot = L.reduce((a, x) => a + x[1], 0) || 1; let n = 0; for (const [, k, q] of L) { q.pl = P[Math.min(P.length - 1, Math.floor(n / tot * P.length))].p; n += k; }
}
export function kick(p) { const x = R.players.find(y => y.p === p); if (!x || !p) return; x.link?.send({ t: 'no', m: '你已被移出房间' }); const l = x.link; x.link = null; setTimeout(() => l?.close(), 500); R.players = R.players.filter(y => y !== x); if (G && R.started) for (const q of armies(x.s)) if (q.pl === p) delete q.pl; sync(); check(); }
export const setSide = (p, s) => { if (R.host && !R.started) { const x = R.players.find(y => y.p === p); if (x) x.s = s; sync(); } else if (p === R.me && !R.started) R.link?.send({ t: 'side', s }); };

// ---------- 聊天 ----------
export function say(m, p = -1, team = false) { if (!m) return; if (R.host) { const x = R.players.find(y => y.p === p), o = { t: 'chat', m, p, n: x?.n || '', s: x?.s ?? -1, team }; for (const y of R.players) if (!team || y.s === x?.s) y.p === R.me ? recv(o) : y.link?.send(o); } else R.link?.send({ t: 'chat', m, team }); }
function recv(o) { R.chat.push(o); if (R.chat.length > 200) R.chat.shift(); H.chat?.(o); }

// ---------- 客人 ----------
export async function join(cd, name, link) { const l = link || await dial(cd); R = { host: false, code: cd, me: -1, players: [], cfg: {}, started: false, chat: R?.chat || [], ack: new Map(), n: 0, link: l, name }; wire(l); l.send({ t: 'hello', v: VER, n: name, token: token() }); }
function wire(l) {
  const r = R; l.onmsg = m => {
    if (R !== r) return; if (m.t === 'hi') r.me = m.p; else if (m.t === 'lobby') { r.players = m.players; r.cfg = m.cfg; r.code = m.code; r.started = m.started; H.lobby?.(); }
    else if (m.t === 'state') { r.started = true; Sync.load(m.g); G.human = m.human; H.state?.(); } else if (m.t === 'patch') { if (G) { Sync.apply(m.d); H.patch?.(); } }
    else if (m.t === 'ack') { r.ack.get(m.i)?.(m.r); r.ack.delete(m.i); } else if (m.t === 'phase') { r.ph = { ...m.o, end: m.o.left ? Date.now() + m.o.left : 0 }; H.phase?.(); } else if (m.t === 'ev') H.ev?.(m.e); else if (m.t === 'chat') recv(m); else if (m.t === 'no') { r.no = m.m; }
  };
  l.onclose = why => { if (R !== r) return; for (const f of r.ack.values()) f({ err: '连接中断，命令没有执行' }); r.ack.clear(); if (r.no || !r.started || r.manual) { const m = r.no || why; R = null; H.closed?.(m); } else retry(r); };
}
async function retry(r) { H.drop?.(true); for (let i = 0; i < 40 && R === r; i++) { await new Promise(z => setTimeout(z, i < 3 ? 1500 : 6000)); if (R !== r) return; try { const l = await dial(r.code); if (R !== r) return l.close(); r.link = l; wire(l); l.send({ t: 'hello', v: VER, n: r.name, token: token() }); H.drop?.(false); return; } catch { /* 继续重试 */ } } if (R === r) { R = null; H.closed?.('长时间连不上房主'); } }

// ---------- 命令入口 ----------
/** 执行命令。单机与房主立即得到结果，客人等待房主回执 */
export async function send(k, a) {
  const w = { s: R ? me().s : G.side, p: null };
  if (!R) return run(k, a, w); if (R.host) { if (R.lock) return { err: '参谋部正在执行命令，请稍候' }; const r = run(k, a, { ...w, p: R.me, host: true }); flush(); if (!r.err && k === 'attack') cast({ k: 'battle', h: r.rep.h, from: r.from, s: w.s, r: r.rep.r, win: r.rep.win }, me()); return r; }
  const i = ++R.n, r = R; return new Promise(ok => { r.ack.set(i, ok); r.link.send({ t: 'cmd', i, k, a }); setTimeout(() => { if (r.ack.delete(i)) ok({ err: '房主没有回应，请稍后再试' }); }, 15000); });
}
export function done(v) { const x = me(); if (R.host) { x.done = v; sync(); check(); } else { x.done = v; R.link.send({ t: 'done', v }); } }
export const ask = m => R.link.send(m);
export function leave() { const r = R; if (!r) return; R = null; if (r.host) { r.srv?.close(); for (const x of r.players) { x.link?.send({ t: 'no', m: '房主关闭了房间' }); const l = x.link; setTimeout(() => l?.close(), 400); } } else r.link?.close(); }
export const saved = () => R?.host ? { code: R.code, cfg: R.cfg, players: R.players.map(({ p, n, s, token }) => ({ p, n, s, token })) } : null;

// ---------- 邀请码（不经过任何服务器） ----------
export async function invite() { const l = new Link(); R.pend.push(l); return code(await l.offer()); }
export async function finishInvite(t) { const d = await decode(t), l = R.pend.pop(); if (!l) throw new Error('请先生成邀请码'); await l.accept(d); await Promise.race([l.ready, new Promise((_, no) => setTimeout(() => no(new Error('无法建立直连')), 20000))]); admit(l); }
export async function answerInvite(t, name) { const l = new Link(), c = await code(await l.answer(await decode(t))); return { code: c, go: l.ready.then(() => join('', name, l)).then(() => { R.manual = true; }) }; }
