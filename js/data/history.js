// 主要城市在史实中易手的日期（年月日）。巷战持续数日的，以主要城区易手为准。
// 日期后带 ~ 的没有找到可靠来源核对，游戏里标作“约”。其余依据苏军最高统帅命令和各战役资料
/** 1941 年 6 月属苏方的城市：先失守，再收复，依次交替 */
export const SU = {
  minsk: '410628 440703', kiev: '410919 431106', kharkov: '411024 430216 430315 430823', rostov: '411121 411129 420724~ 430214', odessa: '411016 440410', sevastopol: '420704 440509',
  dnepropetrovsk: '410825 431025', riga: '410701 441013', smolensk: '410716 430925', voronezh: '420707~ 430125', stalino: '411020 430908', lvov: '410630 440727', maikop: '420809 430129',
  stalingrad: '420914~ 430202', tallinn: '410828 440922', kalinin: '411014 411216', kursk: '411102 430208', zaporozhye: '411004 431014', vilnius: '410624 440713', vitebsk: '410711 440626',
  bryansk: '411006~ 430917', orel: '411003 430805', voroshilovgrad: '420717 430214', nikolaev: '410816 440328', novorossiysk: '420907~ 430916', krasnodar: '420809~ 430212', tikhvin: '411108 411209',
  pskov: '410709 440723', kaunas: '410624 440801', gomel: '410819~ 431126', rzhev: '411014 430303', mariupol: '411008~ 430910', krivoi: '410814 440222', kishinev: '410716~ 440824', simferopol: '411101 440413',
  novgorod: '410816 440120', narva: '410817 440726', daugavpils: '410626 440727', bialystok: '410627~ 440727', brest: '410622 440728', mogilev: '410726~ 440628', velikiye: '410719 410721~ 410825 430117',
  vyazma: '411007 430312', kaluga: '411012 411230~', belgorod: '411024 430209~ 430318 430805', poltava: '410918 430923', taganrog: '411017 430830', zhitomir: '410709 431112 431119 431231',
  vinnitsa: '410719~ 440320', kremenchug: '410909~ 430929', nikopol: '410817~ 440208', melitopol: '411006~ 431023', kherson: '410819 440313', chernovtsy: '410705~ 440329', drohobych: '410701~ 440806', kerch: '411116 411230 420515~ 440411',
};
/** 1941 年 6 月属轴心国的城市 */
export const AX = {
  berlin: '450502', ploesti: '440830', warsaw: '450117', budapest: '450213', bucharest: '440831', vienna: '450413', konigsberg: '450409', kattowitz: '450127', danzig: '450330', breslau: '450506', prague: '450509',
  stettin: '450426', posen: '450223', dresden: '450508', krakow: '450119', lodz: '450119', belgrade: '441020', sofia: '440915', frankfurtoder: '450423~', brunn: '450426', constanta: '440829', iasi: '440821',
  kustrin: '450330~', lublin: '440724', memel: '450128', debrecen: '441020', pressburg: '450404', galati: '440827',
};
export const NOTE = { stalingrad: '德军攻入市区，但始终没有占领全城' };
