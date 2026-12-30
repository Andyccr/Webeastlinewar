// 给网页引用的文件标上内容指纹，避免浏览器把新旧版本混着用。改动 js、css、字体或 map.json 后运行：node tools/stamp.mjs
// 加 --check 只检查，不写文件
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { fileURLToPath } from 'url';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = f => fs.readFileSync(path.join(R, f), 'utf8'), h8 = x => crypto.createHash('sha1').update(x).digest('hex').slice(0, 8), hf = f => h8(fs.readFileSync(path.join(R, f)));
const js = fs.readdirSync(path.join(R, 'js')).flatMap(d => fs.readdirSync(path.join(R, 'js', d)).map(f => `js/${d}/${f}`)).filter(f => f.endsWith('.js')).sort(); const v = Object.fromEntries(js.map(f => [f, hf(f)]));
export function build() {
  const css = rd('css/app.css').replace(/(\.\.\/assets\/fonts\/([\w-]+\.woff2))(\?v=\w+)?/g, (a, u, f) => `${u}?v=${hf('assets/fonts/' + f)}`), map = hf('assets/map.json'), font = hf('assets/fonts/sef-serif.woff2');
  // 联机双方只要规则、数据、地图和同步代码一致即可，界面不同不影响
  const net = h8(js.filter(f => /^js\/(engine|data|net)\//.test(f)).map(f => v[f]).join() + map), all = h8(Object.values(v).join() + h8(css) + map);
  const head = `<!--stamp-->
<meta name="sef-build" content="${all}">
<script>window.SEF_BUILD={all:"${all}",net:"${net}",map:"${map}"}</script>
<script type="importmap">${JSON.stringify({ imports: Object.fromEntries(js.map(f => ['./' + f, `./${f}?v=${v[f]}`])) })}</script>
<link rel="preload" href="assets/fonts/sef-serif.woff2?v=${font}" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="assets/map.json?v=${map}" as="fetch" crossorigin>
<link rel="stylesheet" href="css/app.css?v=${h8(css)}">
${js.map(f => `<link rel="modulepreload" href="${f}?v=${v[f]}">`).join('\n')}
<!--/stamp-->`;
  const html = rd('index.html').replace(/<!--stamp-->[\s\S]*<!--\/stamp-->/, () => head).replace(/js\/ui\/main\.js(\?v=\w+)?"><\/script>/, `js/ui/main.js?v=${v['js/ui/main.js']}"></script>`); return { 'index.html': html, 'css/app.css': css };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const o = build(); let n = 0; for (const f in o) if (rd(f) !== o[f]) { n++; if (!process.argv.includes('--check')) fs.writeFileSync(path.join(R, f), o[f]); } console.log(n ? process.argv.includes('--check') ? '指纹过期，请运行 node tools/stamp.mjs' : '指纹已更新' : '指纹是最新的'); if (n && process.argv.includes('--check')) process.exit(1); }
