// 编制表：sz 堆叠点(师=2,上限6)  mob foot/mot/cav  sym 兵种符号  lv 级别 XX/X/XXX  up [升级编制, 起始年月]
import { EQ } from './equip.js';
const P = s => Object.fromEntries(s.split(' ').map(x => { const m = x.match(/^([a-z]+\d*[a-z]?):(\d+)$/); return [m[1], +m[2]]; }));
const D = (n, s, sym, lv, mob, sz, el, o = {}) => ({ n, s, sym, lv, mob, sz, el: P(el), ...o });
export const TOE = {
  gi41: D('41型步兵师', 0, 'inf', 'XX', 'foot', 2, 'rif:324 mg:112 mor8:54 pio:36 at37:66 ig75:26 h105:36 h150:12 sup:860', { up: ['gi43', '4304'] }),
  gi43: D('44型步兵师', 0, 'inf', 'XX', 'foot', 2, 'rif:216 mg:100 mor8:48 mor12:24 pio:30 at50:12 at75:26 ig75:20 h105:36 h150:12 stugg:10 sup:640', { up: ['vg44', '4409'] }),
  vg44: D('国民掷弹兵师', 0, 'inf', 'XX', 'foot', 2, 'rif:126 smg:90 mg:70 mor8:42 mor12:24 pio:18 at75:14 ig75:30 h105:24 h150:12 hetz:14 sup:460'),
  gm41: D('摩托化步兵师', 0, 'mot', 'XX', 'mot', 2, 'rif:216 mg:90 mor8:42 pio:36 ac:30 at37:60 ig75:20 h105:24 h150:12 at88:4 sup:800', { up: ['gpg43', '4303'] }),
  gpg43: D('装甲掷弹兵师', 0, 'mech', 'XX', 'mot', 2, 'rif:150 pzg:30 mg:90 mor8:36 mor12:16 pio:30 ac:30 stugg:42 at75:30 ig75:16 h105:30 h150:12 at88:8 sup:760'),
  gp41: D('41型装甲师', 0, 'arm', 'XX', 'mot', 2, 'rif:108 pzg:18 mg:70 mor8:30 pio:36 ac:48 pz2:42 pz3:86 pz4:22 at37:48 ig75:18 h105:24 h150:12 at88:4 sup:780', { up: ['gp42', '4205'] }),
  gpc41: D('41型装甲师（38t）', 0, 'arm', 'XX', 'mot', 2, 'rif:108 pzg:9 mg:70 mor8:30 pio:36 ac:48 pz2:46 pz38:112 pz4:30 at37:48 ig75:18 h105:24 h150:12 at88:4 sup:780', { up: ['gp42', '4205'] }),
  gp42: D('42型装甲师', 0, 'arm', 'XX', 'mot', 2, 'rif:108 pzg:27 mg:80 mor8:30 pio:36 ac:40 pz2:20 pz3l:95 pz4g:36 at50:36 mard:14 ig75:16 h105:24 h150:16 at88:8 sup:780', { up: ['gp43', '4304'] }),
  gp43: D('43型装甲师', 0, 'arm', 'XX', 'mot', 2, 'rif:81 pzg:36 mg:90 mor8:28 mor12:16 pio:30 ac:36 pz4g:86 pz5:20 stugg:14 mard:20 at75:18 ig75:12 h105:30 h150:14 at88:8 sup:760', { up: ['gp44', '4401'] }),
  gp44: D('44型装甲师', 0, 'arm', 'XX', 'mot', 2, 'rif:81 pzg:45 mg:100 mor8:28 mor12:16 pio:30 ac:30 pz4g:78 pz5:74 hetz:18 at75:12 ig75:10 h105:30 h150:14 at88:8 sup:740'),
  gmt: D('山地师', 0, 'mtn', 'XX', 'foot', 2, 'rif:216 mg:84 mor8:48 mor12:12 pio:36 at37:39 ig75:40 h105:12 h150:4 sup:640', { mtn: 1 }),
  gj: D('猎兵师', 0, 'lt', 'XX', 'foot', 2, 'rif:216 mg:80 mor8:42 pio:27 at37:40 ig75:18 h105:30 h150:6 sup:600', { mtn: .5 }),
  gs: D('保安师', 0, 'sec', 'XX', 'foot', 2, 'rif:162 mg:40 mor8:18 at37:14 h105:12 sup:380'),
  gl: D('空军野战师', 0, 'inf', 'XX', 'foot', 2, 'rif:140 mg:70 mor8:30 at75:16 ig75:12 h105:16 at88:8 sup:420'),
  gc: D('骑兵师', 0, 'cav', 'XX', 'cav', 2, 'cav:180 mg:64 mor8:18 pio:18 ac:12 at37:30 ig75:12 h105:24 sup:560'),
  gt: D('重装甲营', 0, 'arm', 'II', 'mot', 1, 'pz6:45 pzg:6 pio:9 sup:60', { up: ['gtb', '4408'] }),
  gtb: D('重装甲营（虎王）', 0, 'arm', 'II', 'mot', 1, 'pz6b:45 pzg:6 pio:9 sup:60'),
  gsb: D('突击炮旅', 0, 'arm', 'X', 'mot', 1, 'stugg:45 rif:9 mg:10 sup:70'),
  gpb: D('装甲旅', 0, 'arm', 'X', 'mot', 1, 'pz4g:33 pz5:36 pzg:36 mg:24 mor8:12 pio:9 ac:12 sup:140'),
  gmb: D('摩托化旅', 0, 'mot', 'X', 'mot', 1, 'rif:108 mg:40 mor8:21 pio:12 ac:12 at37:24 ig75:12 h105:18 sup:360'),
  ai: D('盟国步兵师', 0, 'inf', 'XX', 'foot', 2, 'rif:270 mg:90 mor8:30 pio:18 at37:30 ig75:36 h105:16 sup:640'),
  ab: D('盟国轻型旅', 0, 'inf', 'X', 'foot', 1, 'rif:135 mg:45 mor8:18 pio:9 at37:12 ig75:18 h105:6 sup:300'),
  amt: D('盟国山地师', 0, 'mtn', 'XX', 'foot', 2, 'rif:200 mg:70 mor8:30 pio:27 at37:18 ig75:36 h105:8 sup:520', { mtn: .7 }),
  ac: D('盟国骑兵旅', 0, 'cav', 'X', 'cav', 1, 'cav:110 mg:36 mor8:12 at37:12 ig75:12 ac:6 sup:260'),
  aa: D('盟国装甲师', 0, 'arm', 'XX', 'mot', 2, 'rif:100 mg:45 mor8:18 pio:12 r2:110 pz4:10 at37:24 h105:24 sup:480'),
  am: D('盟国快速师', 0, 'mot', 'XX', 'mot', 2, 'rif:150 mg:60 mor8:24 pio:18 r2:24 ac:10 at37:24 ig75:12 h105:18 sup:480'),
  fi: D('芬兰步兵师', 0, 'inf', 'XX', 'foot', 2, 'rif:300 mg:90 mor8:36 pio:18 at37:24 ig75:18 h105:18 h150:6 sup:600'),

  sr41: D('41年4月型步兵师', 1, 'inf', 'XX', 'foot', 2, 'rif:324 mg:166 mor8:54 mor12:12 pio:36 at37:54 g76:34 h122:32 h150:12 sup:680', { up: ['sr41b', '4107'] }),
  sr41b: D('41年7月型步兵师', 1, 'inf', 'XX', 'foot', 2, 'rif:243 mg:108 mor8:54 mor12:6 pio:27 at37:18 g76:28 h122:8 sup:480', { up: ['sr42', '4204'] }),
  sr42: D('42型步兵师', 1, 'inf', 'XX', 'foot', 2, 'rif:216 smg:36 mg:112 mor8:76 mor12:18 pio:27 atr:120 at37:30 g76:32 h122:12 sup:480', { up: ['sr43', '4301'] }),
  sr43: D('43型步兵师', 1, 'inf', 'XX', 'foot', 2, 'rif:162 smg:54 mg:111 mor8:80 mor12:21 pio:24 atr:110 at37:42 at75:6 g76:32 h122:12 sup:400'),
  sg43: D('近卫步兵师', 1, 'inf', 'XX', 'foot', 2, 'rif:180 smg:75 mg:150 mor8:85 mor12:24 pio:30 atr:100 at37:36 at75:12 g76:36 h122:20 sup:440', { g: 1 }),
  rc43: D('步兵军', 1, 'inf', 'XXX', 'foot', 3, 'rif:460 smg:170 mg:320 mor8:230 mor12:66 pio:80 atr:260 at37:120 at75:24 g76:100 h122:42 su76:10 sup:1250'),
  gc43: D('近卫步兵军', 1, 'inf', 'XXX', 'foot', 3, 'rif:500 smg:230 mg:400 mor8:240 mor12:76 pio:96 atr:240 at37:100 at75:44 g76:110 h122:64 su76:20 sup:1350', { g: 1 }),
  sm41: D('摩托化步兵师', 1, 'mot', 'XX', 'mot', 2, 'rif:200 mg:70 mor8:36 pio:30 ac:40 t26:60 bt7:120 at37:30 g76:16 h122:16 sup:560', { up: ['sr41b', '4109'] }),
  st41: D('坦克师', 1, 'arm', 'XX', 'mot', 2, 'rif:80 mg:40 mor8:18 pio:30 ac:60 t26:90 bt7:95 t28:8 kv1:24 t34:60 at37:12 h122:12 h150:12 sup:540', { up: ['tb41', '4109'] }),
  tb41: D('坦克旅', 1, 'arm', 'X', 'mot', 1, 'smg:27 rif:10 mg:16 mor8:6 kv1:6 t34:20 t60:22 at37:8 sup:90', { up: ['tb42', '4212'] }),
  tb42: D('独立坦克旅', 1, 'arm', 'X', 'mot', 1, 'smg:45 rif:10 mg:20 mor8:6 t34:42 t70:14 at37:4 sup:90', { up: ['tb44', '4404'] }),
  tb44: D('独立坦克旅', 1, 'arm', 'X', 'mot', 1, 'smg:54 rif:10 mg:20 mor8:6 t3485:65 sup:90'),
  spb: D('自行火炮旅', 1, 'arm', 'X', 'mot', 1, 'su85:65 smg:40 mg:16 ac:6 sup:90'),
  tc42: D('42型坦克军', 1, 'arm', 'XXX', 'mot', 2, 'rif:70 smg:90 mg:80 mor8:36 pio:18 ac:30 kv1:18 t34:85 t60:60 t70:10 at37:20 g76:16 rkt:8 sup:300', { up: ['tc43', '4302'] }),
  tc43: D('43型坦克军', 1, 'arm', 'XXX', 'mot', 2, 'rif:81 smg:135 mg:110 mor8:52 mor12:36 pio:27 ac:30 t34:160 t70:50 su76:20 at37:24 at75:16 rkt:8 sup:400', { up: ['tc44', '4403'] }),
  tc44: D('44型坦克军', 1, 'arm', 'XXX', 'mot', 2, 'rif:81 smg:150 mg:120 mor8:52 mor12:42 pio:30 ac:30 t3485:205 is2:10 su76:21 su85:21 isu:10 at75:16 rkt:8 sup:440'),
  mc42: D('机械化军', 1, 'mech', 'XXX', 'mot', 2, 'rif:190 smg:110 mg:150 mor8:80 mor12:24 pio:30 ac:50 t34:110 t70:60 at37:50 at75:12 g76:36 rkt:8 sup:560', { up: ['mc44', '4403'] }),
  mc44: D('44型机械化军', 1, 'mech', 'XXX', 'mot', 2, 'rif:190 smg:130 mg:170 mor8:80 mor12:54 pio:36 ac:50 t3485:180 su76:21 su85:21 isu:10 at37:20 at75:36 g76:36 rkt:8 sup:600'),
  sc41: D('骑兵师', 1, 'cav', 'XX', 'cav', 1, 'cav:150 mg:36 mor8:24 pio:6 at37:12 g76:12 t26:8 sup:180'),
  cc43: D('近卫骑兵军', 1, 'cav', 'XXX', 'cav', 2, 'cav:360 smg:40 mg:110 mor8:60 mor12:24 pio:24 t34:60 su76:14 at37:36 at75:12 g76:36 rkt:8 sup:520', { g: 1 }),
  sb41: D('步兵旅', 1, 'inf', 'X', 'foot', 1, 'rif:108 smg:18 mg:48 mor8:36 mor12:8 pio:9 atr:48 at37:12 g76:12 sup:190', { up: ['sr43', '4306'] }),
  sk41: D('滑雪旅', 1, 'lt', 'X', 'foot', 1, 'rif:90 smg:36 mg:30 mor8:30 atr:20 sup:120', { mtn: .5 }),
  smt: D('山地步兵师', 1, 'mtn', 'XX', 'foot', 2, 'rif:240 mg:90 mor8:48 mor12:12 pio:27 at37:16 g76:32 h122:12 sup:480', { mtn: 1 }),
  sfr: D('筑垒地域', 1, 'fort', 'X', 'foot', 1, 'rif:36 mg:120 mor8:36 atr:60 at37:36 g76:24 sup:120', { stat: 1 }),
  sab: D('空降兵师', 1, 'abn', 'XX', 'foot', 2, 'rif:150 smg:90 mg:80 mor8:60 pio:18 atr:60 at37:30 g76:16 sup:260'),
  sad: D('突破炮兵师', 1, 'art', 'XX', 'mot', 2, 'mor12:108 g76:72 h122:84 h150:44 rkt:36 mg:30 sup:480'),
  hq: { n: '司令部', s: -1, sym: 'hq', lv: '', mob: 'mot', sz: 0, el: {} },
};
for (const k in TOE) { const t = TOE[k]; t.id = k; t.men = Object.entries(t.el).reduce((a, [e, n]) => a + EQ[e].men * n, 0); t.raw = Object.entries(t.el).reduce((a, [e, n]) => a + EQ[e].cv * n, 0); t.tk = Object.entries(t.el).reduce((a, [e, n]) => a + (EQ[e].cat === 'tk' ? n : 0), 0); }
/** 可手动组建的单位：[toe, 行政点, 起, 止] */
export const BUILD = [
  [['gi41', 22, '4201', '4303'], ['gi43', 22, '4304', '4408'], ['vg44', 16, '4409', '4505'], ['gs', 10, '4106', '4406'], ['gt', 24, '4212', '4505'], ['gsb', 10, '4210', '4505'], ['gpb', 14, '4407', '4505']],
  [['sr41b', 10, '4107', '4203'], ['sr42', 10, '4204', '4212'], ['sr43', 9, '4301', '4505'], ['sb41', 5, '4109', '4305'], ['tb41', 7, '4109', '4211'], ['tb42', 7, '4212', '4403'], ['tb44', 8, '4404', '4505'], ['spb', 8, '4401', '4505'], ['sc41', 5, '4107', '4306'], ['tc42', 22, '4204', '4301'], ['tc43', 22, '4302', '4402'], ['tc44', 22, '4403', '4505'], ['mc42', 24, '4209', '4402'], ['mc44', 24, '4403', '4505'], ['sad', 20, '4211', '4505'], ['sfr', 4, '4106', '4505'], ['sab', 10, '4108', '4408']],
];
/** 国家士气 [年月, 值] 线性插值 */
export const NMOR = {
  G: [['4106', 82], ['4112', 78], ['4206', 78], ['4301', 74], ['4307', 72], ['4406', 65], ['4501', 60], ['4505', 50]],
  S: [['4106', 46], ['4109', 42], ['4112', 46], ['4206', 45], ['4211', 50], ['4307', 54], ['4401', 58], ['4406', 62], ['4505', 66]],
  R: [['4106', 50], ['4212', 44], ['4408', 40]], H: [['4106', 52], ['4212', 45], ['4505', 45]], I: [['4106', 48], ['4212', 40]], V: [['4106', 50], ['4212', 40]], F: [['4106', 74], ['4409', 68]],
};
