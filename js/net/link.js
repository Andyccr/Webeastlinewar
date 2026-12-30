// 点对点连接（WebRTC 数据通道）。信令走公共 PeerJS 中转，或由玩家自己复制邀请码
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }];
const q = new URLSearchParams(location.search), BROKER = q.get('broker') || 'wss://0.peerjs.com/peerjs', local = /^wss?:\/\/(localhost|127\.)/.test(BROKER);
export const rid = (n, A = 'abcdefghjkmnpqrstuvwxyz23456789') => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => A[x % A.length]).join('');
export const supported = () => typeof RTCPeerConnection === 'function' && typeof WebSocket === 'function';

const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const gz = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
const through = async (u, T) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(T)).arrayBuffer());
const SZ = 16000;

/** 一条可靠有序的连接：send(对象)、onmsg、onclose。大消息压缩后分片 */
export class Link {
  constructor() {
    this.pc = new RTCPeerConnection({ iceServers: local ? [] : ICE }); this.out = Promise.resolve(); this.in = Promise.resolve(); this.buf = []; this.dead = false; this.seen = Date.now();
    this.ready = new Promise((ok, no) => { this._ok = ok; this._no = no; }); this.ready.catch(() => 0);
    this.pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(this.pc.connectionState)) this.close('连接中断'); }; this.pc.ondatachannel = e => this._ch(e.channel);
  }
  _ch(c) { this.dc = c; c.binaryType = 'arraybuffer'; c.onopen = () => { this._ok(); this.beat = setInterval(() => { if (Date.now() - this.seen > 25000) this.close('对方没有响应'); else this.send({ t: 'hb' }); }, 6000); }; c.onclose = () => this.close('连接已断开'); c.onmessage = e => this._rx(new Uint8Array(e.data)); if (c.readyState === 'open') c.onopen(); }
  _rx(u) { this.seen = Date.now(); this.buf.push(u.subarray(1)); if (this.buf.length > 4000) return this.close('数据异常'); if (!(u[0] & 1)) return; const z = u[0] & 2, p = this.buf; this.buf = []; this.in = this.in.then(async () => { let b = new Uint8Array(p.reduce((a, x) => a + x.length, 0)), o = 0; for (const x of p) { b.set(x, o); o += x.length; } if (z) b = await through(b, new DecompressionStream('gzip')); const m = JSON.parse(new TextDecoder().decode(b)); if (m.t !== 'hb' && !this.dead) this.onmsg?.(m); }).catch(e => console.error('消息处理失败', e)); }
  send(m) { this.out = this.out.then(async () => { if (this.dead || this.dc?.readyState !== 'open') return; let b = new TextEncoder().encode(JSON.stringify(m)), z = 0; if (gz && b.length > 3000) { b = await through(b, new CompressionStream('gzip')); z = 2; } for (let i = 0; i < b.length || i === 0; i += SZ) { const s = b.subarray(i, i + SZ), u = new Uint8Array(s.length + 1); u[0] = z | (i + SZ >= b.length ? 1 : 0); u.set(s, 1); while (this.dc.bufferedAmount > 1e6 && !this.dead) await new Promise(r => setTimeout(r, 20)); if (this.dead) return; this.dc.send(u); } }).catch(() => 0); return this.out; }
  close(why) { if (this.dead) return; this.dead = true; clearInterval(this.beat); this._no(new Error(why || '连接已关闭')); try { this.dc?.close(); this.pc.close(); } catch { /* 已关闭 */ } this.onclose?.(why); }
  async _sdp() { const pc = this.pc; if (pc.iceGatheringState !== 'complete') await new Promise(r => { const t = setTimeout(r, 3000); pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } }; }); return { type: pc.localDescription.type, sdp: pc.localDescription.sdp }; }
  async offer() { this._ch(this.pc.createDataChannel('sef', { ordered: true })); await this.pc.setLocalDescription(await this.pc.createOffer()); return this._sdp(); }
  async answer(o) { await this.pc.setRemoteDescription(o); await this.pc.setLocalDescription(await this.pc.createAnswer()); return this._sdp(); }
  accept(a) { return this.pc.setRemoteDescription(a); }
}
/** 邀请码：压缩后的连接描述 */
export async function code(d) { const u = new TextEncoder().encode(JSON.stringify(d)); return gz ? 'Z' + b64(await through(u, new CompressionStream('gzip'))) : 'P' + b64(u); }
export async function decode(s) { s = s.replace(/\s/g, ''); let u = un64(s.slice(1)); if (s[0] === 'Z') u = await through(u, new DecompressionStream('gzip')); return JSON.parse(new TextDecoder().decode(u)); }

/** 公共中转只接受完整的 PeerJS 消息格式，缺字段会直接断开 */
const offerOf = sdp => { const c = 'dc_' + rid(10); return { sdp, type: 'data', connectionId: c, label: c, serialization: 'json', reliable: true }; }, answerOf = (sdp, c) => ({ sdp, type: 'data', connectionId: c });
/** 信令中转。只转发建立连接用的描述，不经手战局数据 */
export class Broker {
  constructor(id) { this.id = id; this.token = rid(10); this.dead = false; }
  open() {
    return new Promise((ok, no) => {
      const w = this.ws = new WebSocket(`${BROKER}?key=peerjs&id=${this.id}&token=${this.token}&version=1.5.4`), t = setTimeout(() => { no(new Error('连不上房间服务器')); w.close(); }, 9000);
      w.onmessage = e => { const m = JSON.parse(e.data); if (m.type === 'OPEN') { clearTimeout(t); this.hb = setInterval(() => { if (w.readyState === 1) w.send('{"type":"HEARTBEAT"}'); }, 5000); ok(this); } else if (m.type === 'ID-TAKEN') { clearTimeout(t); no(Object.assign(new Error('房间号已被占用'), { taken: 1 })); } else this.onmsg?.(m); };
      w.onerror = () => { clearTimeout(t); no(new Error('连不上房间服务器')); }; w.onclose = () => { clearTimeout(t); clearInterval(this.hb); if (!this.dead) this.ondrop?.(); };
    });
  }
  send(type, dst, payload) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ type, dst, payload })); }
  close() { this.dead = true; clearInterval(this.hb); this.ws?.close(); }
}
/** 加入房间：发出连接请求，等待房主应答 */
export async function dial(room) {
  const b = new Broker('sef-g-' + rid(12)), l = new Link(); try {
    const [o] = await Promise.all([l.offer(), b.open()]); await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('房主没有应答')), 15000); b.onmsg = m => { if (m.type === 'ANSWER') l.accept(m.payload.sdp).then(ok, no).finally(() => clearTimeout(t)); else if (m.type === 'EXPIRE' || m.type === 'LEAVE') { clearTimeout(t); no(new Error('找不到这个房间，请核对房间号')); } }; b.send('OFFER', 'sef-r-' + room, offerOf(o)); });
    await Promise.race([l.ready, new Promise((_, no) => setTimeout(() => no(new Error('无法建立直连，请换个网络或改用邀请码')), 15000))]); return l;
  } catch (e) { l.close(); throw e; } finally { b.close(); }
}
/** 开房：保持在线等人加入。断线后自动重连，onstate(是否在线, 错误) 报告状态 */
export function listen(room, onlink, onstate) {
  let b, off = false, n = 0;
  const offer = async m => { if (m.type !== 'OFFER' || !m.payload?.sdp) return; const l = new Link(); try { b.send('ANSWER', m.src, answerOf(await l.answer(m.payload.sdp), m.payload.connectionId)); await Promise.race([l.ready, new Promise((_, no) => setTimeout(no, 20000))]); onlink(l); } catch { l.close(); } };
  const start = async () => { if (off) return; b = new Broker('sef-r-' + room); b.onmsg = offer; try { await b.open(); if (off) return b.close(); n = 0; b.ondrop = () => { onstate(false); again(); }; onstate(true); } catch (e) { onstate(false, e); again(); } };
  const again = () => { if (!off) setTimeout(start, Math.min(60000, 4000 * 2 ** n++)); };
  start(); return { close() { off = true; b?.close(); } };
}
