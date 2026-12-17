// index.html içindeki <script> bloklarını ayrı dosyalara çıkarıp sözdizimini kontrol eder.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const src = fs.readFileSync(process.argv[2], 'utf8');
const out = path.dirname(process.argv[1]);
const re = /<script( type="module")?>([\s\S]*?)<\/script>/g; let m, i = 0, hata = 0;
while ((m = re.exec(src))) {
  const f = path.join(out, `parca${i++}${m[1] ? '.mjs' : '.js'}`);
  fs.writeFileSync(f, m[2]);
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); console.log('OK  ', path.basename(f)); }
  catch (e) { hata++; console.log('HATA', path.basename(f), String(e.stderr).slice(0, 800)); }
}
process.exit(hata ? 1 : 0);
