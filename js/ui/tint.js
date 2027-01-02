// 图层配色与图例：地图和图例共用同一份颜色
import { TER } from '../engine/geo.js';
import { WXN } from '../engine/move.js';
export const heat = t => `hsla(${Math.max(0, 120 - 120 * t)},62%,42%,.46)`;
export const TINT = {
  odd: ['rgba(206,44,24,.5)', 'rgba(240,180,40,.62)', 'rgba(120,190,60,.68)', 'rgba(40,190,90,.78)'],
  dan: ['rgba(60,170,90,.5)', 'rgba(240,190,50,.62)', 'rgba(232,110,30,.7)', 'rgba(205,25,20,.8)'],
  chg: ['rgba(255,205,70,.62)', 'rgba(214,40,24,.66)'],
  cut: 'rgba(20,16,30,.62)',
  wx: ['rgba(214,180,80,.28)', 'rgba(110,140,90,.36)', 'rgba(96,62,30,.55)', 'rgba(200,220,235,.42)', 'rgba(120,160,215,.58)'],
  ter: [null, 'rgba(226,206,140,.6)', 'rgba(150,176,96,.65)', 'rgba(52,96,52,.72)', 'rgba(164,130,86,.66)', 'rgba(108,84,70,.8)', 'rgba(84,140,136,.68)', 'rgba(180,90,70,.7)', 'rgba(150,50,40,.8)', null],
  det: ['rgba(10,12,10,.6)', 'rgba(20,24,20,.4)', 'rgba(40,60,60,.24)', 'rgba(80,120,120,.14)', null],
  fort: f => `rgba(196,120,30,${(.18 + Math.floor(f) * .15).toFixed(2)})`,
  cv: (s, t) => s ? `rgba(196,50,30,${(.2 + .6 * t).toFixed(1)})` : `rgba(30,70,96,${(.2 + .6 * t).toFixed(1)})`
};
/** 某图层的图例：[颜色, 文字, 样式]，样式 o 是空心框，l 是虚线，b 是带边的方块；没有颜色的只显示文字 */
export function legend(k, me) {
  const T = TINT;
  if (k === 'sup') return [[heat(0), '补给顺畅'], [heat(.5), '较远'], [heat(1), '很困难'], [T.cut, '送不到'], ['#e0a63a', '补给站存量', 'b']];
  if (k === 'odd') return [[T.odd[3], '85% 以上'], [T.odd[2], '60% 以上'], [T.odd[1], '25% 以上'], [T.odd[0], '不到 25%']];
  if (k === 'dan') return [[T.dan[0], '稳固'], [T.dan[1], '需留意'], [T.dan[2], '危险'], [T.dan[3], '很危险'], ['#7fe39a', '预备队', 'o'], ['#ff6ad5', '缺口', 'l']];
  if (k === 'chg') return [[T.chg[0], '本周夺得'], [T.chg[1], '本周丢失']];
  if (k === 'det') return [[T.det[0], '没有情报'], [T.det[1], '粗略'], [T.det[2], '较清楚'], ['transparent', '很清楚']];
  if (k === 'fort') return [1, 2, 3, 4, 5].map(f => [T.fort(f), f + ' 级']);
  if (k === 'cv') return [[T.cv(me, .25), '我方较弱'], [T.cv(me, 1), '我方较强'], [T.cv(1 - me, .25), '敌方较弱'], [T.cv(1 - me, 1), '敌方较强']];
  if (k === 'wx') return WXN.map((n, i) => [T.wx[i], n]);
  if (k === 'ter') return T.ter.map((c, i) => c && [c, TER[i].n]).filter(Boolean);
  if (k === 'army') return [[null, '同色的部队属于同一集团军']];
  if (k === 'vp') return [[null, '数字是每城的胜利点']];
  return [];
}
