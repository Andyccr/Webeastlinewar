// 剧本：start 开局数据, T 回合数, full 延续到 1945.6 的回合数, box 局部地图 [西,南,东,北]
// vp: [轴心大胜, 轴心小胜, 平局, 苏军小胜]：按轴心控制胜利点计
export const SCEN = {
  road: { n: '通往斯摩棱斯克', yr: '1941年夏', start: 'barb', T: 9, box: [20.6, 51.3, 35.2, 56.4], air: ['LF2', 'VW', 'VDA'], size: '小型', d: '中央集团军群的装甲钳形攻势。地图只含白俄罗斯与斯摩棱斯克方向，九个回合，适合入门。', goal: { minsk: 12, vitebsk: 8, orsha: 6, mogilev: 6, smolensk: 20, bobruisk: 4, gomel: 6, roslavl: 6, yelnya: 4, vyazma: 8, bryansk: 8 }, lv: [84, 77, 60, 44], los: [199, 1026] },
  dvina: { n: '波罗的海闪击', yr: '1941年夏', start: 'barb', T: 12, box: [19.8, 54.0, 33.8, 60.7], air: ['LF1', 'VNW', 'VNF'], size: '小型', d: '北方集团军群从东普鲁士奔向列宁格勒。苏军要用道加瓦河与卢加河争取时间。', goal: { kaunas: 4, siauliai: 3, riga: 10, daugavpils: 6, pskov: 8, tartu: 3, tallinn: 6, narva: 6, luga: 5, novgorod: 6, chudovo: 5, gatchina: 8, schlusselburg: 8, leningrad: 60 }, lv: [92, 62, 32, 16], los: [136, 564] },
  dnepr: { n: '第聂伯河之门', yr: '1941年夏', start: 'barb', T: 10, box: [21.4, 44.6, 36.6, 52.0], air: ['LF4', 'RAF', 'VSW', 'VS'], size: '中型', d: '南方集团军群面对苏军最强的机械化集群，目标是基辅与第聂伯河弯。', goal: { lvov: 6, rovno: 3, zhitomir: 5, vinnitsa: 5, uman: 4, kiev: 24, kishinev: 5, odessa: 12, kremenchug: 6, cherkassy: 4, dnepropetrovsk: 14, zaporozhye: 10, krivoi: 6, nikolaev: 8, kherson: 5, poltava: 6, chernigov: 5 }, lv: [112, 100, 72, 40], los: [165, 801] },
  barb: { n: '巴巴罗萨', yr: '1941.6.22', start: 'barb', T: 28, full: 207, size: '战役', d: '全线战争从边境打响。短剧本打到1941年底，也可以一直打到1945年6月。', lv: [535, 500, 440, 380], los: [1270, 4035] },
  typh: { n: '台风行动', yr: '1941.9.30', start: 'typh', T: 18, full: 193, size: '大型', d: '泥泞和严寒到来之前的最后一次豪赌：合围维亚济马与布良斯克，直取莫斯科。', lv: [680, 642, 585, 520], los: [555, 1345] },
  blau: { n: '蓝色方案', yr: '1942.6.28', start: 'blau', T: 21, full: 154, size: '大型', d: '奔向顿河、伏尔加河与高加索油田。战线会越拉越长。', lv: [780, 715, 605, 525], los: [1017, 2374] },
  uran: { n: '天王星行动', yr: '1942.11.19', start: 'uran', T: 20, full: 133, size: '大型', d: '苏军从顿河桥头堡与斯大林格勒以南同时出击，罗马尼亚军的防线首当其冲。', lv: [710, 650, 545, 450], los: [1370, 1628] },
  zita: { n: '堡垒行动', yr: '1943.7.4', start: 'zita', T: 14, full: 100, size: '大型', d: '库尔斯克突出部的钢铁对决，以及随后苏军奔向第聂伯河的大反攻。', lv: [515, 465, 370, 290], los: [1375, 1475] },
  bagr: { n: '巴格拉季昂', yr: '1944.6.22', start: 'bagr', T: 14, full: 50, size: '大型', d: '白俄罗斯的四条轴线同时突破。德军能否守住维斯瓦河？', lv: [180, 120, 55, 30], los: [1298, 871] },
  vist: { n: '决战维斯瓦河', yr: '1945.1.12', start: 'vist', T: 18, full: 22, size: '大型', d: '苏军在维斯瓦河桥头堡集结了压倒性的兵力，目标：柏林。', lv: [90, 40, 18, 9], fall: [8, 11] },
};
