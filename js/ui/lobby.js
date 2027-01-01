// 多人联机：建房、加入、等候室、房间面板与聊天
import { SCEN } from '../data/scen.js';
import * as S from '../engine/state.js';
import { G } from '../engine/state.js';
import * as Net from '../net/room.js';
import { supported } from '../net/link.js';
import { V } from './view.js';
import { $, act, on, open, draw, close, isOpen, esc, toast, confirmBox } from './ui.js';
import { sfx } from './sound.js';
import { adjBtn, adjText, adjStore } from './adjust.js';

const L = { busy: '', err: '', inv: '', ans: '', wait: '', unread: 0, code: '', cfg: null };
const NK = 'sef-name', getName = () => { try { return localStorage.getItem(NK) || ''; } catch { return ''; } }, name = () => { const n = ($('[data-keep=name]')?.value ?? getName()).trim().slice(0, 12); try { localStorage.setItem(NK, n); } catch { /* 隐私模式 */ } return n || '指挥官'; };
const sd = (s, t) => `<span class="${s ? 'so' : 'ax'}">${t ?? S.sname[s]}</span>`;
export const prefill = c => { L.code = c; };
export function setDefaults(c) { L.cfg = { timer: 0, ...L.cfg, ...c }; }
const link = c => `${location.origin}${location.pathname}?room=${c}`;
async function copy(t) { try { await navigator.clipboard.writeText(t); } catch { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); try { document.execCommand('copy'); } finally { a.remove(); } } toast('已复制'); }

// ---------- 入口 ----------
function entry() {
  if (Net.R) return Net.R.started ? room() : lobby();
  const no = !supported(), d = L.busy || no ? 'disabled' : '';
  return { t: '多人联机', w: 760, h: `${no ? '<p class="bad">这个浏览器不支持点对点连接，请换用新版 Chrome、Edge、Safari 或 Firefox。</p>' : ''}<p class="mu" style="margin-top:0">两到八人同场。可以分成两方对战，也可以几个人在同一方各带几个集团军，另一方交给电脑。</p>
  <label class="fld">你的名字<input data-keep="name" maxlength="12" value="${esc(getName())}" placeholder="指挥官" autocomplete="nickname"></label>
  <div class="two" style="margin-top:14px"><section><h3 class="sec" style="margin-top:0">创建房间</h3><p class="mu">你的浏览器负责运行战局，全程需要保持打开。</p><div class="row"><button class="pri" data-a="mphost" ${d}>创建房间</button><button data-a="mpsaves" ${d}>用存档开房</button></div></section>
  <section><h3 class="sec" style="margin-top:0">加入房间</h3><div class="row"><input data-keep="code" class="code" maxlength="8" value="${esc(L.code)}" placeholder="房间号" autocapitalize="off" autocomplete="off" spellcheck="false"><button class="pri" data-a="mpjoin" ${d}>加入</button></div></section></div>
  ${L.busy ? `<p class="am">${L.busy}</p>` : L.err ? `<p class="bad">${esc(L.err)}</p>` : ''}
  <details ${L.ans || L.wait ? 'open' : ''}><summary class="mu" style="cursor:pointer;padding:12px 0 6px">连不上房间服务器？用邀请码加入</summary><p class="mu">请房主在等候室生成邀请码发给你，粘贴到下面，再把得到的应答码发回给房主。</p><textarea data-keep="inv" rows="3" placeholder="粘贴邀请码"></textarea><div class="row" style="margin-top:6px"><button data-a="mpans" ${d}>生成应答码</button></div>${L.ans ? `<textarea readonly rows="3">${L.ans}</textarea><div class="row"><button data-a="mpcopy:ans">复制应答码</button><span class="mu">${L.wait}</span></div>` : ''}</details>` };
}
// ---------- 等候室 ----------
const seg = (k, v, o, dis) => `<div class="row" style="gap:3px">${o.map(([x, n]) => `<button class="sm ${v === x ? 'on' : ''}" data-a="mpcfg:${k}:${x}" ${dis ? 'disabled' : ''}>${n}</button>`).join('')}</div>`;
const players = () => { const R = Net.R; return `<table><tbody>${R.players.map(p => `<tr><td><b>${esc(p.n)}</b>${p.p === 0 ? ' <span class="am">房主</span>' : ''}${p.p === R.me ? ' <span class="mu">你</span>' : ''}${p.on ? '' : ' <span class="bad">离线</span>'}<td>${!R.started && (R.host || p.p === R.me) ? [0, 1].map(s => `<button class="sm ${p.s === s ? 'on' : ''}" data-a="mpside:${p.p}:${s}">${S.sname[s]}</button>`).join(' ') : sd(p.s)}${R.started && R.ph?.k === 'play' && R.ph.s === p.s ? ` <span class="${p.done ? 'ok' : 'mu'}">${p.done ? '已完成本周' : '部署中'}</span>` : ''}<td class="r">${R.host && p.p ? `<button class="sm" data-a="mpkick:${p.p}">移出</button>` : ''}</tr>`).join('')}</tbody></table>`; };
const chat = () => `<h3 class="sec">聊天</h3><div class="chat">${Net.R.chat.slice(-60).map(line).join('') || '<p class="mu">还没有消息。</p>'}</div><form class="row" data-f="mpsay" style="flex-wrap:nowrap;margin-top:6px"><input data-keep="chat" maxlength="200" placeholder="说点什么" style="flex:1" autocomplete="off">${Net.R.started && Net.mates(V.me).length > 1 ? '<label class="row"><input type="checkbox" data-c="mpteam" ' + (L.team ? 'checked' : '') + '>仅己方</label>' : ''}<button>发送</button></form>`;
const line = o => o.p < 0 ? `<p class="mu">${esc(o.m)}</p>` : `<p><b class="${o.s ? 'so' : 'ax'}">${esc(o.n)}</b>${o.team ? '<small class="mu">（己方）</small>' : ''}　${esc(o.m)}</p>`;
const share = () => { const R = Net.R; return `${R.lan === false ? `<p class="bad">连不上房间服务器，房间号暂时不能用。可以改用下面的邀请码。</p>` : R.code ? `<div class="rcode"><span class="mu">房间号</span><b class="n">${esc(R.code)}</b><button class="sm" data-a="mpcopy:link">复制邀请链接</button></div>` : ''}${R.host ? `<details ${R.lan === false || L.inv ? 'open' : ''}><summary class="mu" style="cursor:pointer;padding:6px 0">用邀请码拉人（不经过服务器）</summary><p class="mu">每个邀请码只能给一个人用。生成后发给对方，再把对方回传的应答码粘贴进来。</p><div class="row"><button data-a="mpinv">生成邀请码</button>${L.inv ? '<button data-a="mpcopy:inv">复制邀请码</button>' : ''}</div>${L.inv ? `<textarea readonly rows="2">${L.inv}</textarea><textarea data-keep="ans" rows="2" placeholder="粘贴对方的应答码"></textarea><div class="row"><button class="pri" data-a="mpfin">连接</button></div>` : ''}${L.err ? `<p class="bad">${esc(L.err)}</p>` : ''}</details>` : ''}`; };
function lobby() {
  if (!Net.R.cfg.sid || !Net.me()) return { t: '等候室', w: 900, h: '<p class="mu">正在进入房间……</p>' };
  const R = Net.R, c = R.cfg, s = SCEN[c.sid], h = R.host, n = [0, 1].map(z => Net.mates(z).length), emp = n[0] ? n[1] ? -1 : 1 : 0;
  return { t: '等候室', w: 900, modal: true, h: `${share()}<div class="two" style="margin-top:10px"><div><h3 class="sec" style="margin-top:0">玩家 ${R.players.length} / ${Net.MAX}</h3>${players()}${emp >= 0 ? `<p class="mu">${sd(emp)}没有玩家，由电脑指挥。</p>` : ''}${chat()}</div><div><h3 class="sec" style="margin-top:0">战役</h3>
  ${h ? `<select data-c="mpsid" class="wide">${Object.entries(SCEN).map(([k, v]) => `<option value="${k}" ${k === c.sid ? 'selected' : ''}>${v.n}，${v.yr}</option>`).join('')}</select>` : `<b style="font:700 20px var(--serif)">${s.n}</b><span class="mu">　${s.yr}开始</span>`}<p class="mu">${s.d}</p>
  <h5>模式</h5>${seg('mode', c.mode, [['scen', '剧本'], ...(s.full ? [['camp', '完整战役']] : []), ['conq', '征服']], !h)}${emp >= 0 ? `<h5>电脑难度</h5>${seg('diff', c.diff, [[0, '从容'], [1, '标准'], [2, '严峻']], !h)}` : ''}<h5>每周限时</h5>${seg('timer', c.timer, [[0, '不限'], [5, '5 分'], [10, '10 分'], [20, '20 分'], [40, '40 分']], !h)}<h5>战争迷雾</h5>${seg('fow', c.fow ? 1 : 0, [[1, '开启'], [0, '关闭']], !h)}<h5>高级设置</h5>${h ? adjBtn('room') : ''}<p class="mu" style="margin:6px 0 0">${adjText(c.adj) || '双方都是标准条件。'}</p></div></div>`, f: `<button data-a="mpleave">离开房间</button>${h ? '<button class="pri" data-a="mpstart">开始战役</button>' : '<span class="mu">等待房主开始</span>'}` };
}
// ---------- 对局中的房间面板 ----------
function room() { const R = Net.R; L.unread = 0; return { t: '房间', w: 720, h: `${share()}<h3 class="sec">玩家</h3>${players()}${chat()}`, f: `${R.host && R.ph?.k === 'play' ? `<button data-a="mpforce">立即结束${S.sname[G.side]}本周</button>` : ''}<button data-a="mpleave">离开房间</button><button class="pri" data-a="close">关闭</button>` }; }
/** 地图右上角的房间条 */
export function drawRoom() {
  const el = $('#room'), R = Net.R; el.hidden = !R?.started; if (!R?.started) return; const left = R.ph?.k === 'play' && R.ph.end ? Math.max(0, Math.ceil((R.ph.end - Date.now()) / 1000)) : -1, play = R.ph?.k === 'play';
  const h = `<button data-a="mproom" aria-label="打开房间面板"><span class="dots">${R.players.map(p => `<i class="s${p.s} ${p.on ? '' : 'off'} ${play && p.s === R.ph.s && p.done ? 'dn' : ''}" title="${esc(p.n)}">${esc([...p.n][0])}</i>`).join('')}</span>${left >= 0 ? `<b class="n ${left < 60 ? 'bad' : ''}">${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</b>` : ''}<span>聊天${L.unread ? ` <b class="un">${L.unread}</b>` : ''}</span></button>`; if (el.innerHTML !== h) el.innerHTML = h;
}
setInterval(() => { if (Net.R?.started && Net.R.ph?.end) drawRoom(); }, 1000);

adjStore.room = [() => Net.R?.cfg.adj, v => { const R = Net.R; if (!R?.host || R.started) return; R.cfg.adj = v; Net.sync(); }];
const up = () => { if (isOpen('mp')) draw(); drawRoom(); };
Net.H.lobby = () => { up(); act.netlobby?.(); };
Net.H.chat = o => { if (isOpen('mp')) { draw(); const c = $('.chat'); if (c) c.scrollTop = 1e6; } else { if (o.p >= 0) { L.unread++; if (o.p !== Net.R.me) { toast(`${o.n}：${o.m}`); sfx('pick'); } } else if (Net.R.started) toast(o.m); drawRoom(); } };
const show = () => { open('mp', entry); };
const job = async (t, f) => { if (L.busy) return; L.busy = t; L.err = ''; draw(); try { await f(); } catch (e) { L.err = e.message || '连接失败'; } L.busy = ''; if (isOpen('mp')) draw(); };
/** 用已有存档重新开房 */
export function hostSaved(cfg, old) { return job('正在恢复房间……', async () => { await Net.create(name(), cfg, old); await act.netstart(true); }); }
on({
  mp: ([c]) => { if (c) L.code = c; L.err = ''; show(); }, mproom: () => { L.unread = 0; show(); const c = $('.chat'); if (c) c.scrollTop = 1e6; drawRoom(); },
  mphost: () => { const n = name(); job('正在创建房间……', async () => { L.inv = ''; await Net.create(n, { ...L.cfg }); }); },
  mpjoin: () => { const n = name(), c = ($('[data-keep=code]').value || '').trim().toLowerCase(); if (!/^[a-z0-9]{4,8}$/.test(c)) { L.err = '请输入六位房间号'; return draw(); } L.code = c; job('正在连接房主……', () => Net.join(c, n)); },
  mpcfg: ([k, v]) => { const R = Net.R; if (!R?.host || R.started) return; R.cfg[k] = k === 'mode' ? v : k === 'fow' ? v === '1' : +v; Net.sync(); },
  mpsid: (p, t) => { const R = Net.R; R.cfg.sid = t.value; if (R.cfg.mode === 'camp' && !SCEN[t.value].full) R.cfg.mode = 'scen'; Net.sync(); }, mpside: ([p, s]) => Net.setSide(+p, +s), mpkick: ([p]) => Net.kick(+p),
  mpsay: () => { const i = $('[data-keep=chat]'), t = i.value.trim(); i.value = ''; if (t) Net.say(t, Net.R.me, !!L.team); }, mpteam: (p, t) => { L.team = t.checked; },
  mpcopy: ([k]) => copy(k === 'link' ? link(Net.R.code) : L[k]), mpleave: () => { const go = () => { Net.leave(); L.inv = L.ans = ''; act.netleft?.(); }; Net.R?.started ? confirmBox('离开房间', Net.R.host ? '你是房主，离开后所有人的对局都会中断。战局已自动存档，之后可以用存档重新开房。' : '离开后可以用同一个房间号回来，你的位置会保留。', go, '离开') : (go(), close('mp')); },
  mpinv: () => { L.err = ''; Net.invite().then(c => { L.inv = c; draw(); }, e => { L.err = e.message; draw(); }); }, mpfin: () => { const t = $('[data-keep=ans]').value; L.err = ''; Net.finishInvite(t).then(() => { L.inv = ''; draw(); }, () => { L.err = '应答码无效，或无法建立直连。请重新生成邀请码再试。'; draw(); }); },
  mpans: () => { const t = $('[data-keep=inv]').value, n = name(); job('正在生成应答码……', async () => { let r; try { r = await Net.answerInvite(t, n); } catch { throw new Error('邀请码无效，请让房主重新生成'); } L.ans = r.code; L.wait = '把它发给房主，对方确认后会自动进入房间'; r.go.catch(() => { L.wait = '连接失败，请重新要一个邀请码'; if (isOpen('mp')) draw(); }); }); },
  mpstart: () => act.netstart(false),
});
document.addEventListener('submit', e => { const f = e.target.closest('[data-f]'); if (f) { e.preventDefault(); act[f.dataset.f]?.([], f, e); } });
export { L as lobbyState };
