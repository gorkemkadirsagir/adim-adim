// Adım Adım — gerçek Firebase bağlantısıyla uçtan uca test (telefondaki WebView üzerinde).
// Yalnızca adı "(silinecek)" ile biten test kayıtları oluşturur/okur/siler; gerçek kayıtların içeriğini yazdırmaz.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ADB = process.env.LOCALAPPDATA + '\\Android\\Sdk\\platform-tools\\adb.exe';
const SER = process.env.ADB_SERIAL;
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), 'firebase');
fs.mkdirSync(OUT, { recursive: true });
const adb = (...a) => execFileSync(ADB, ['-s', SER, ...a], { encoding: 'buffer', maxBuffer: 64 << 20 });
const bekle = ms => new Promise(r => setTimeout(r, ms));
const pin4 = () => String(1000 + Math.floor(Math.random() * 9000));
const T_AD = 'Test Öğretmen (silinecek)', O_AD = 'Test Öğrenci (silinecek)', S_AD = 'Test Silme (silinecek)';
const TP = pin4(); let SP = '', SP2 = pin4();

const pid = adb('shell', 'pidof', 'com.adimadim.yasam').toString().trim();
if (!pid) { console.log('Uygulama çalışmıyor'); process.exit(1); }
adb('forward', 'tcp:9333', 'localabstract:webview_devtools_remote_' + pid);
const hedef = (await (await fetch('http://127.0.0.1:9333/json')).json())[0];
const ws = new WebSocket(hedef.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let sira = 0; const bekleyen = new Map(); const sayfaHatalari = [];
ws.onmessage = m => { const d = JSON.parse(m.data);
  if (d.id && bekleyen.has(d.id)) { bekleyen.get(d.id)(d); bekleyen.delete(d.id); }
  else if (d.method === 'Runtime.exceptionThrown') sayfaHatalari.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).split('\n')[0]);
  else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') sayfaHatalari.push('console.error: ' + d.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 300));
};
const cdp = (method, params = {}) => new Promise(r => { const id = ++sira; bekleyen.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
await cdp('Runtime.enable');
const ev = async expr => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description?.split('\n')[0] || r.result.exceptionDetails.text);
  return r.result.result.value; };
const T = kod => ev(`(async () => { const T = window.__T, S = window.__S; ${kod} })()`);
const shot = async ad => { await bekle(700); fs.writeFileSync(path.join(OUT, ad + '.png'), adb('exec-out', 'screencap', '-p')); };

const sonuc = []; let gecen = 0, kalan = 0;
const kontrol = (ad, kosul, ayrinti = '') => { (kosul ? gecen++ : kalan++); sonuc.push(`${kosul ? 'GEÇTİ ' : 'KALDI '} ${ad}${ayrinti ? '  — ' + ayrinti : ''}`); };
const adim = async (ad, f) => { try { await f(); } catch (e) { kalan++; sonuc.push(`HATA   ${ad} — ${e.message}`); } };

// Sayfaya yardımcılar: ekran işlemleri (__T) + sunucudan doğrudan okuma (__S, uygulamanın kendi Firebase örneği)
const kur = () => ev(`(async () => {
  window.__olay = window.__olay || [];
  if (!Bulut.__sarili) { const o = Bulut.esitle; Bulut.esitle = function (db, s) { window.__db = db; return o.call(this, db, s); }; Bulut.__sarili = true; }
  if (!AdimApp.__sarili) { const o = AdimApp.durum; AdimApp.durum = function (t, b) { window.__olay.push(t + (b ? ':' + b : '')); return o.call(this, t, b); }; AdimApp.__sarili = true; }
  window.__T = {
    q: s => document.querySelector(s),
    c(s) { const e = document.querySelector(s); if (!e) throw new Error('bulunamadı: ' + s); if (e.disabled) throw new Error('pasif: ' + s); e.click(); return true; },
    metinli(sec, metin) { const e = [...document.querySelectorAll(sec)].find(b => b.textContent.includes(metin)); if (!e) throw new Error('bulunamadı: ' + sec + ' / ' + metin); e.click(); },
    h() { const e = document.querySelector('#app h1, #app h2'); return e ? e.textContent.trim() : ''; },
    txt: () => document.getElementById('app').innerText,
    modal() { const m = document.querySelector('.modal'); return m ? m.innerText : ''; },
    tost() { const t = document.getElementById('tost'); return t && !t.hidden ? t.textContent : ''; },
    pin(p) { for (const ch of p) this.c('[data-a=pin][data-x="' + ch + '"]'); },
    set(id, v) { document.getElementById(id).value = v; },
    giris() { for (let k = 0; k < 10 && this.h() !== 'Adım Adım'; k++) this.c('[data-a=geri]'); }
  };
  const V = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const F = await import(V + 'firebase-firestore.js'), A = await import(V + 'firebase-app.js'), U = await import(V + 'firebase-auth.js');
  const fs = F.getFirestore(A.getApp()), kid = U.getAuth().currentUser.uid;
  window.__S = { F, fs, kid,
    bekle: () => F.waitForPendingWrites(fs),
    async kol(k) { const s = await F.getDocsFromServer(F.collection(fs, 'kurumlar', kid, k)); return s.docs.map(d => ({ id: d.id, ...d.data() })); },
    async belge(...p) { const s = await F.getDocFromServer(F.doc(fs, ...p)); return s.exists() ? s.data() : null; } };
  return true; })()`);

// ================= 0. Durum =================
const durum = await ev(`({ yon: !!(window.Bulut && Bulut.yonetici), h: (document.querySelector('#app h1, #app h2') || {}).textContent })`);
if (!durum.yon || durum.h !== 'Yönetim dosyası') { console.log('Hazır değil:', JSON.stringify(durum)); process.exit(2); }
await kur();
kontrol('Yönetici hesabıyla oturum açık, Yönetim ekranı hazır', true);
const once = { ogr: (await T('return (await S.kol("ogrenciler")).length')), ogrt: (await T('return (await S.kol("ogretmenler")).length')) };

// ================= 1. Ekleme =================
let tid, sid, silId;
await adim('ekleme', async () => {
  await T(`T.c('[data-a=tab][data-x="1"]'); T.c('[data-a=ogrtekle]'); T.set('tad', ${JSON.stringify(T_AD)}); T.set('tpin', '${TP}'); T.c('[data-a=ogrtKaydet]')`);
  await T(`T.c('[data-a=tab][data-x="2"]'); T.c('[data-a=ogrekle]'); T.set('mad', ${JSON.stringify(O_AD)}); T.metinli('[data-a=secT]', ${JSON.stringify(T_AD)})`);
  SP = await T(`return T.q('#mpin').value`);
  await T(`T.c('[data-a=ogrKaydet]'); T.c('[data-a=kapat]')`);
  await T(`T.c('[data-a=ogrekle]'); T.set('mad', ${JSON.stringify(S_AD)}); T.c('[data-a=ogrKaydet]'); T.c('[data-a=kapat]')`);
  ({ tid, sid, silId } = await ev(`({ tid: __db.ogretmen.find(t => t.ad === ${JSON.stringify(T_AD)}).id, sid: __db.ogrenci.find(o => o.ad === ${JSON.stringify(O_AD)}).id, silId: __db.ogrenci.find(o => o.ad === ${JSON.stringify(S_AD)}).id })`));
  await T('await S.bekle()');
  const t = await T(`return await S.belge('kurumlar', S.kid, 'ogretmenler', '${tid}')`);
  const o = await T(`return await S.belge('kurumlar', S.kid, 'ogrenciler', '${sid}')`);
  kontrol('Öğretmen sunucuya yazıldı (kurallar kabul etti)', t && t.ad === T_AD && /^[0-9a-f]{64}$/.test(t.pin));
  kontrol('Öğrenci sunucuya yazıldı, öğretmene bağlı', o && o.ad === O_AD && o.tid === tid && o.xp === 0 && /^[0-9a-f]{64}$/.test(o.pin));
  kontrol('Şifreler sunucuda düz metin değil', t && o && t.pin !== TP && o.pin !== SP);
  await shot('01-eklendi');
});
await adim('silme (uygulama arayüzünden)', async () => {
  kontrol('Silinecek öğrenci önce sunucuda var', !!(await T(`await S.bekle(); return await S.belge('kurumlar', S.kid, 'ogrenciler', '${silId}')`)));
  await T(`T.c('[data-a=ogrSil][data-x="${silId}"]'); T.c('[data-a=onayla]')`);
  await bekle(1000); await T('await S.bekle()');
  kontrol('Arayüzden silinen öğrenci sunucudan da silindi', (await T(`return await S.belge('kurumlar', S.kid, 'ogrenciler', '${silId}')`)) === null);
});
await adim('şifre değiştirme', async () => {
  const eski = (await T(`return (await S.belge('kurumlar', S.kid, 'ogrenciler', '${sid}')).pin`));
  await T(`T.c('[data-a=ogrPinDeg][data-x="${sid}"]'); T.set('opin', '${SP2}'); T.c('[data-a=ogrPinKaydet]')`);
  kontrol('Yeni şifre bir kez gösterilir', (await T('return T.modal()')).includes(SP2));
  await T(`T.c('[data-a=kapat]')`); await bekle(800); await T('await S.bekle()');
  kontrol('Yeni şifre sunucuya yazıldı', (await T(`return (await S.belge('kurumlar', S.kid, 'ogrenciler', '${sid}')).pin`)) !== eski);
});
let kod = '';
await adim('katılım kodu ve bağlı telefonlar', async () => {
  await T(`T.c('[data-a=tab][data-x="3"]')`); await bekle(2500);
  kontrol('Bağlı telefonlar listesi sunucudan yüklenir', !(await T('return T.txt()')).includes('Liste alınamadı') && !(await T('return T.txt()')).includes('Yükleniyor…'));
  await T(`T.c('[data-a=kodUret]')`); await bekle(2500);
  const m = (await T('return T.modal()')).match(/([A-Z0-9]{4})-([A-Z0-9]{4})/);
  kontrol('Katılım kodu üretilir ve ekranda gösterilir', !!m, m ? '(kod üretildi)' : await T('return T.tost()'));
  if (m) { kod = m[1] + m[2]; const k = await T(`return await S.belge('kodlar', '${kod}')`);
    kontrol('Kod sunucuda bu okula bağlı ve 15 dk geçerli', k && k.k === (await T('return S.kid')) && k.son && (k.son.seconds * 1000 - Date.now()) > 13 * 60e3 && (k.son.seconds * 1000 - Date.now()) <= 15 * 60e3); }
  await shot('02-katilim-kodu');
  await T(`T.c('[data-a=kodKapat]')`);
});

// ================= 2. Öğrenci ve öğretmen =================
let soruSay = 0, ilk = 0, ipucu = 0;
await adim('öğrenci dersi ve testi', async () => {
  await T(`T.giris(); T.c('[data-x=ogrsec]'); T.c('[data-a=ana][data-x="${sid}"]'); T.pin('${SP2}')`);
  kontrol('Öğrenci yeni şifreyle girer', (await T('return T.h()')).includes('Test Öğrenci'));
  const ders = await T(`const b = T.q('.kp[data-a=ders]'); const id = b.dataset.x; b.click(); return id;`);
  let i = 0; while (await T(`return !!T.q('[data-a=adim][data-x="1"]')`) && i++ < 30) await T(`T.c('[data-a=adim][data-x="1"]')`);
  await T(`T.c('[data-a=basla]')`);
  for (let q = 0; q < 20; q++) {
    if (!(await T(`return !!T.q('[data-a=sec]')`))) break;
    soruSay++; let d = 0;
    while (!(await T(`return !!T.q('[data-a=sonraki]')`)) && d < 4) { await T(`document.querySelector('[data-a=sec]:not([disabled])').click()`); d++; }
    const t = await T('return T.txt()'); if (d === 1) ilk++; else if (!t.includes('Doğru cevap:')) ipucu++;
    await T(`T.c('[data-a=sonraki]')`);
  }
  await shot('03-test-sonuc');
  await bekle(800); await T('await S.bekle()');
  const xp = 5 + ilk * 10 + ipucu * 5 + (ilk === soruSay ? 10 : 0);
  const o = await T(`return await S.belge('kurumlar', S.kid, 'ogrenciler', '${sid}')`);
  const ot = (await T(`return (await S.kol('oturumlar')).filter(x => x.o === ${sid})`));
  const cv = (await T(`return (await S.kol('cevaplar')).filter(x => x.o === ${sid})`));
  kontrol('Puan sunucuya doğru yazıldı', o.xp === xp, `${soruSay} soru, ${ilk} ilk, ${ipucu} ipucu → sunucuda ${o.xp}, beklenen ${xp}`);
  kontrol('Bitirilen ders sunucuya yazıldı', !!(o.dersler && o.dersler[ders]));
  kontrol('Test kaydı (oturumlar) sunucuya yazıldı', ot.length === 1 && ot[0].n === soruSay && ot[0].d === ilk && ot[0].m === ders);
  kontrol('Cevap kayıtları (cevaplar) sunucuya yazıldı', cv.length === soruSay);
  await T('T.giris()');
});
await adim('öğretmen paneli ve not', async () => {
  await T(`T.c('[data-x=ogrgiris]'); T.c('[data-a=ogrsecT][data-x="${tid}"]'); T.pin('${TP}')`);
  kontrol('Test öğretmeni kendi şifresiyle girer, öğrencisini görür', (await T('return T.h()')) === 'Sınıf defteri' && (await T('return T.txt()')).includes('Test Öğrenci'));
  await T(`T.c('[data-a=detay][data-x="${sid}"]'); T.set('notalan', 'Firebase test notu'); T.c('[data-a=notkaydet]')`);
  await bekle(800); await T('await S.bekle()');
  kontrol('Öğretmen notu sunucuya yazıldı', (await T(`return (await S.belge('kurumlar', S.kid, 'ogrenciler', '${sid}')).not`)) === 'Firebase test notu');
  await shot('04-karne');
  await T('T.giris()');
});

// ================= 3. Kalıcılık =================
await adim('yeniden yükleme', async () => {
  await ev('AndroidTTS.yenile(), true'); await bekle(10000);
  const h = await ev(`(document.querySelector('#app h1, #app h2') || {}).textContent`);
  kontrol('Yeniden açılışta oturum korunur, okul verisi yüklenir', h === 'Adım Adım' && await ev('!!(window.Bulut && Bulut.yonetici)'), h);
  await kur();
  await T(`T.c('[data-x=ogrsec]')`);
  kontrol('Test öğrencisi yeniden yüklemeden sonra da listede', (await T('return T.txt()')).includes('Test Öğrenci'));
  await T('T.giris()');
});

// ================= 4. Temizlik =================
await adim('temizlik', async () => {
  const sil = await T(`const { F, fs, kid } = S; const b = F.writeBatch(fs); let n = 0;
    for (const x of (await S.kol('oturumlar')).filter(x => x.o === ${sid})) { b.delete(F.doc(fs, 'kurumlar', kid, 'oturumlar', x.id)); n++; }
    for (const x of (await S.kol('cevaplar')).filter(x => x.o === ${sid})) { b.delete(F.doc(fs, 'kurumlar', kid, 'cevaplar', x.id)); n++; }
    b.delete(F.doc(fs, 'kurumlar', kid, 'ogrenciler', '${sid}')); b.delete(F.doc(fs, 'kurumlar', kid, 'ogretmenler', '${tid}')); n += 2;
    ${kod ? `b.delete(F.doc(fs, 'kodlar', '${kod}')); n++;` : ''}
    await b.commit(); return n;`);
  await bekle(1500);
  const kalanTest = await T(`const a = await S.kol('ogrenciler'), b = await S.kol('ogretmenler'), c = (await S.kol('oturumlar')).filter(x => x.o === ${sid} || x.o === ${silId}), d = (await S.kol('cevaplar')).filter(x => x.o === ${sid} || x.o === ${silId});
    return a.filter(x => String(x.ad).includes('(silinecek)')).length + b.filter(x => String(x.ad).includes('(silinecek)')).length + c.length + d.length + ${kod ? `((await S.belge('kodlar', '${kod}')) ? 1 : 0)` : 0};`);
  kontrol('Tüm test kayıtları sunucudan silindi', kalanTest === 0, `${sil} belge silindi`);
  const sonra = { ogr: (await T('return (await S.kol("ogrenciler")).length')), ogrt: (await T('return (await S.kol("ogretmenler")).length')) };
  kontrol('Gerçek öğrenci/öğretmen sayısı testten önceki ile aynı', sonra.ogr === once.ogr && sonra.ogrt === once.ogrt, `öğrenci ${once.ogr}→${sonra.ogr}, öğretmen ${once.ogrt}→${sonra.ogrt}`);
  await T(`T.c('[data-x=ogrsec]')`);
  kontrol('Sunucudaki silme uygulamaya canlı yansıdı (liste güncellendi)', !(await T('return T.txt()')).includes('Test Öğrenci'));
  await T('T.giris()');
});

const olay = await ev('window.__olay || []').catch(() => []);
const yazmaHatasi = olay.filter(x => x.startsWith('yazmaHatasi') || x.startsWith('hata'));
kontrol('Hiç yazma/yükleme hatası bildirilmedi', yazmaHatasi.length === 0, yazmaHatasi.join(', '));
console.log(sonuc.join('\n'));
console.log(`\nToplam: ${gecen} geçti, ${kalan} kaldı/hata`);
console.log('Sayfa hataları (JS istisnaları):', sayfaHatalari.length ? '\n  ' + sayfaHatalari.join('\n  ') : 'yok');
console.log('Ekran görüntüleri:', OUT);
ws.close(); adb('forward', '--remove', 'tcp:9333');
