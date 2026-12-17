// index.html içindeki VERI, HAT ve DUNYA tablolarının tutarlılığını kontrol eder.
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const lines = src.split(/\r?\n/);
const veriLine = lines.find(l => l.startsWith('const VERI = '));
const VERI = JSON.parse(veriLine.slice('const VERI = '.length).replace(/;\s*$/, ''));
const grab = (name) => { const s = src.indexOf('const ' + name + ' = {'); const e = src.indexOf('\n};', s); return eval('(' + src.slice(s + ('const ' + name + ' = ').length, e + 2) + ')'); };
const DUNYA = grab('DUNYA'), HAT = grab('HAT');
const sorun = [];
const ids = new Set();
console.log('Seviye sayısı:', VERI.S.length, 'Ders sayısı:', VERI.M.length);
const esikler = VERI.S.map(s => s[2]);
if (esikler[0] !== 0) sorun.push('İlk seviye eşiği 0 değil: ' + esikler[0]);
for (let i = 1; i < esikler.length; i++) if (esikler[i] <= esikler[i-1]) sorun.push('Seviye eşikleri artan değil: ' + esikler);
for (const m of VERI.M) {
  const p = `[${m.id}]`;
  if (ids.has(m.id)) sorun.push(p + ' tekrar eden id'); ids.add(m.id);
  for (const k of ['id','ad','kisa','em','dunya','acilis','adim','soru']) if (m[k] === undefined) sorun.push(p + ' eksik alan: ' + k);
  if (!DUNYA[m.dunya]) sorun.push(p + ' bilinmeyen dunya: ' + m.dunya);
  if (!HAT[m.id]) sorun.push(p + ' HAT tablosunda yok');
  if (!(m.acilis >= 1 && m.acilis <= VERI.S.length)) sorun.push(p + ' acilis aralık dışı: ' + m.acilis);
  (m.adim || []).forEach((a, i) => { if (!Array.isArray(a) || a.length < 3 || !a[0] || !a[1] || !a[2]) sorun.push(p + ` adim[${i}] bozuk: ` + JSON.stringify(a).slice(0, 80)); });
  if (!m.adim || m.adim.length < 2) sorun.push(p + ' çok az adım');
  (m.soru || []).forEach((s, i) => {
    if (!Array.isArray(s) || s.length < 4) return sorun.push(p + ` soru[${i}] alan eksik`);
    if (!Array.isArray(s[2]) || s[2].length < 2 || s[2].length > 3) sorun.push(p + ` soru[${i}] seçenek sayısı ${s[2] && s[2].length}`);
    if (new Set(s[2]).size !== s[2].length) sorun.push(p + ` soru[${i}] aynı seçenek iki kez`);
    if (!s[3]) sorun.push(p + ` soru[${i}] ipucu yok`);
    if (/[<>]/.test(s[0] + s[3] + s[2].join(''))) sorun.push(p + ` soru[${i}] HTML karakteri içeriyor`);
  });
  if (!m.soru || !m.soru.length) sorun.push(p + ' soru yok');
}
for (const k of Object.keys(HAT)) if (!ids.has(k)) sorun.push('HAT içinde fazladan ders: ' + k);
const dunyaSay = {}; VERI.M.forEach(m => dunyaSay[m.dunya] = (dunyaSay[m.dunya] || 0) + 1);
console.log('Mekâna göre ders:', JSON.stringify(dunyaSay));
console.log('Seviye 1 açık ders:', VERI.M.filter(m => m.acilis === 1).length);
console.log(sorun.length ? 'SORUNLAR:\n' + sorun.join('\n') : 'Veri tutarlı, sorun yok.');
