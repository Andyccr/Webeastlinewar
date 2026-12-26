// 合成音效，无外部素材
import { V } from './view.js';
let A = null, noise = null;
const ctx = () => { if (!V.opt.sound) return null; try { A = A || new AudioContext(); if (A.state === 'suspended') A.resume(); if (!noise) { noise = A.createBuffer(1, A.sampleRate * 1.5, A.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } } catch { return null; } return A; };
function burst(t, dur, f, v, q = .8) { const s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(); s.buffer = noise; b.type = 'lowpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(40, f * .18), t + dur); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(b).connect(g).connect(A.destination); s.start(t, Math.random()); s.stop(t + dur); }
function tone(t, f, dur, v, type = 'triangle') { const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g).connect(A.destination); o.start(t); o.stop(t + dur); }
export function sfx(k) {
  if (!ctx()) return; const t = A.currentTime;
  if (k === 'battle') { for (let i = 0; i < 5; i++) burst(t + i * .1 + Math.random() * .05, .5, 420 + Math.random() * 400, .26); }
  else if (k === 'move') { burst(t, .16, 900, .05); burst(t + .12, .16, 700, .045); }
  else if (k === 'pick') tone(t, 520, .06, .035);
  else if (k === 'air') { tone(t, 96, 1, .05, 'sawtooth'); tone(t, 101, 1, .05, 'sawtooth'); }
  else if (k === 'turn') { tone(t, 196, .5, .09); tone(t + .16, 262, .7, .09); }
  else if (k === 'no') tone(t, 140, .16, .06, 'square');
}
