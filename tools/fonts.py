"""按源码中出现的汉字裁剪标题字体。用法：python3 tools/fonts.py <NotoSerifSC-Bold.otf>"""
import glob, subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
t = ''.join(open(f, encoding='utf8').read() for f in glob.glob(str(R / 'js/**/*.js'), recursive=True) + [str(R / 'index.html'), str(R / 'assets/map.json')])
s = ''.join(sorted({c for c in t if ord(c) > 0x2000} | {chr(i) for i in range(32, 127)}))
p = pathlib.Path('/tmp/sef-chars.txt'); p.write_text(s, encoding='utf8')
subprocess.run(['pyftsubset', sys.argv[1], f'--text-file={p}', '--flavor=woff2', '--layout-features=', f"--output-file={R / 'assets/fonts/sef-serif.woff2'}"], check=True)
print(len(s), '字')
