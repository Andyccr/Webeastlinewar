// 高级设置：分别调整双方的战斗力、补给、兵员和产量，用于主菜单、联机等候室和单人对局
import * as S from '../engine/state.js';
import { on, open, draw } from './ui.js';

/** 使用这个窗口的地方各自提供 [读取, 写入] */
export const adjStore = {};
const val = (o, k, s) => o?.[k]?.[s] ?? 100;
/** 一句话说明改了什么；没有改动时为空 */
export const adjText = o => [0, 1].map(s => { const L = S.ADJ.filter(([k]) => val(o, k, s) !== 100).map(([k, n]) => `${n} ${val(o, k, s)}%`); return L.length ? `${S.sname[s]}：${L.join('，')}` : ''; }).filter(Boolean).join('。　');
export const adjBtn = w => `<button class="sm" data-a="adv:${w}">高级设置…</button>`;
const win = w => () => {
  const o = adjStore[w][0](), cell = (k, s) => { const v = val(o, k, s); return `<td class="r"><span class="step"><button class="sm" data-a="advset:${w}:${k}:${s}:-1" aria-label="降低" ${v <= S.ADJR[0] ? 'disabled' : ''}>−</button><b class="n ${v > 100 ? 'ok' : v < 100 ? 'bad' : ''}">${v}%</b><button class="sm" data-a="advset:${w}:${k}:${s}:1" aria-label="提高" ${v >= S.ADJR[1] ? 'disabled' : ''}>＋</button></span></td>`; };
  return { t: '高级设置', w: 620, h: `<p class="mu" style="margin-top:0">两个人水平不一样，或者想换一种打法时，可以单独调整某一方。全部 100% 就是标准条件，胜负线也按标准条件定。</p><table><thead><tr><th>项目<th class="r ax">轴心国<th class="r so">苏联</tr></thead><tbody>${S.ADJ.map(([k, n, d]) => `<tr><td><b>${n}</b><br><span class="mu">${d}</span></td>${cell(k, 0)}${cell(k, 1)}</tr>`).join('')}</tbody></table>${w === 'game' ? '<p class="mu">立即生效，补给和产量从下一周开始变化。</p>' : ''}`, f: `<button data-a="advclr:${w}" ${o ? '' : 'disabled'}>全部恢复 100%</button><button class="pri" data-a="close">完成</button>` };
};
on({
  adv: ([w]) => open('adv', win(w)),
  advset: async ([w, k, s, d]) => { const [get, set] = adjStore[w], o = structuredClone(get() || {}); const a = o[k] ||= [100, 100]; a[+s] += d * S.ADJR[2]; await set(S.cleanAdj(o)); draw(); },
  advclr: async ([w]) => { await adjStore[w][1](null); draw(); },
});
