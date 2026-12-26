// 可存档的确定性随机数（mulberry32）
export class RNG {
  constructor(s = 1) { this.s = s >>> 0; }
  f() { let t = this.s = (this.s + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  r(a, b) { return a + (b - a) * this.f(); }
  i(n) { return Math.floor(this.f() * n); }
  p(x) { return this.f() < x; }
  /** 概率取整 */
  round(x) { const f = Math.floor(x); return f + (this.f() < x - f ? 1 : 0); }
  pick(a) { return a[this.i(a.length)]; }
}
