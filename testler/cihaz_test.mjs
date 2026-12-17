// Adım Adım — telefondaki gerçek WebView üzerinde uçtan uca test.
// Firebase'e yazılmaz: window.Bulut.esitle yerine bellek içi kayıt tutan bir sahte konur.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ADB = process.env.LOCALAPPDATA + '\\Android\\Sdk\\platform-tools\\adb.exe';
const SER = process.env.ADB_SERIAL;
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), 'test');
fs.mkdirSync(OUT, { recursive: true });
const adb = (...a) => execFileSync(ADB, ['-s', SER, ...a], { encoding: 'buffer', maxBuffer: 64 << 20 });
const bekle = ms => new Promise(r => setTimeout(r, ms));

const pid = adb('shell', 'pidof', 'com.adimadim.yasam').toString().trim();
if (!pid) throw new Error('Uygulama çalışmıyor');
adb('forward', 'tcp:9333', 'localabstract:webview_devtools_remote_' + pid);
const hedef = (await (await fetch('http://127.0.0.1:9333/json')).json())[0];
const ws = new WebSocket(hedef.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let sira = 0; const bekleyen = new Map(); const sayfaHatalari = [];
ws.onmessage = m => { const d = JSON.parse(m.data);
  if (d.id && bekleyen.has(d.id)) { bekleyen.get(d.id)(d); bekleyen.delete(d.id); }
  else if (d.method === 'Runtime.exceptionThrown') sayfaHatalari.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).split('\n')[0]);
  else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') sayfaHatalari.push('console.error: ' + d.params.args.map(a => a.value ?? a.description).join(' '));
};
const cdp = (method, params = {}) => new Promise(r => { const id = ++sira; bekleyen.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
await cdp('Runtime.enable');
const ev = async expr => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description?.split('\n')[0] || r.result.exceptionDetails.text);
  return r.result.result.value; };
const shot = async ad => { await bekle(700); fs.writeFileSync(path.join(OUT, ad + '.png'), adb('exec-out', 'screencap', '-p')); };

const sonuc = []; let gecen = 0, kalan = 0;
const kontrol = (ad, kosul, ayrinti = '') => { (kosul ? gecen++ : kalan++); sonuc.push(`${kosul ? 'GEÇTİ ' : 'KALDI '} ${ad}${ayrinti ? '  — ' + ayrinti : ''}`); };
const adim = async (ad, f) => { try { await f(); } catch (e) { kalan++; sonuc.push(`HATA   ${ad} — ${e.message}`); } };

// ---- sayfaya yardımcılar ----
await ev(`(() => {
  window.__yaz = 0; window.__konus = [];
  window.Bulut = Object.assign(Object.create(null), { esitle(db) { window.__db = db; window.__yaz++; }, get yonetici() { return false; }, get eposta() { return ''; },
    kodUret: async () => { throw Object.assign(new Error('test'), { code: 'test' }); }, uyeler: async () => [], cikis: async () => {} });
  const p = SS(); if (!p.__sarili) { const o = p.speak; p.speak = u => { window.__konus.push(u.text); return o(u); }; p.__sarili = true; }
  window.__T = {
    q: s => document.querySelector(s),
    c(s) { const e = document.querySelector(s); if (!e) throw new Error('bulunamadı: ' + s); if (e.disabled) throw new Error('pasif: ' + s); e.click(); return true; },
    h() { const e = document.querySelector('#app h1, #app h2'); return e ? e.textContent.trim() : ''; },
    txt: () => document.getElementById('app').innerText,
    modal() { const m = document.querySelector('.modal'); return m ? m.innerText : ''; },
    tost() { const t = document.getElementById('tost'); return t && !t.hidden ? t.textContent : ''; },
    pin(p) { for (const ch of p) this.c('[data-a=pin][data-x="' + ch + '"]'); },
    set(id, v) { document.getElementById(id).value = v; },
    giris() { for (let k = 0; k < 10 && this.h() !== 'Adım Adım'; k++) this.c('[data-a=geri]'); }
  };
  try { localStorage.removeItem('adim-kilit'); } catch (e) {}
  return true; })()`);
const T = (kod) => ev(`(() => { const T = window.__T; ${kod} })()`);

// ================= 1. Kurulum ve yönetici =================
await adim('kurulum', async () => {
  await ev(`AdimApp.veriYuklendi({ayar:{pin:null,tuz:'',sesli:true,acik:false}, ogretmen:[], ogrenci:[], cevap:[], oturum:[], ders:{}})`);
  kontrol('Boş veride kurulum ekranı açılıyor', (await T('return T.txt()')).includes('Kuruluma hoş geldiniz'));
  await T(`T.pin('1234')`);
  kontrol('İlk şifre sonrası tekrar istenir', (await T('return T.txt()')).includes('Şifreyi tekrar girin'));
  await T(`T.pin('9999')`);
  kontrol('Uyuşmayan şifre reddedilir', (await T('return T.txt()')).includes('Şifreler aynı değil'));
  await T(`T.pin('1234'); T.pin('1234')`);
  kontrol('Kurulum biter, yönetim paneli açılır', (await T('return T.h()')) === 'Yönetim dosyası');
  const db = await ev('({pin: __db.ayar.pin, tuz: __db.ayar.tuz})');
  kontrol('Yönetici şifresi düz değil, tuzlu SHA-256 saklanır', /^[0-9a-f]{64}$/.test(db.pin) && db.pin !== '1234' && db.tuz.length === 32);
});
await adim('öğretmen ekleme', async () => {
  await T(`T.c('[data-a=ogrtekle]'); T.set('tad','Ayşe Test Öğretmen'); T.set('tpin','12'); T.c('[data-a=ogrtKaydet]')`);
  kontrol('Hatalı öğretmen şifresi uyarı verir', (await T('return T.modal()')).includes('4 rakamlı'));
  await T(`T.set('tpin','5678'); T.c('[data-a=ogrtKaydet]')`);
  kontrol('Öğretmen listeye eklenir', (await T('return T.txt()')).includes('Ayşe Test Öğretmen') && !(await T('return T.modal()')));
});
let ogrPin = '';
await adim('öğrenci ekleme', async () => {
  await T(`T.c('[data-a=tab][data-x="2"]'); T.c('[data-a=ogrekle]')`);
  ogrPin = await T(`return T.q('#mpin').value`);
  kontrol('Yeni öğrenciye 4 haneli şifre önerilir', /^\d{4}$/.test(ogrPin), ogrPin);
  await T(`T.set('mad','Ali Test'); T.c('[data-a=renk][data-x="3"]'); document.querySelectorAll('[data-a=secT]')[1].click()`);
  kontrol('Renk/öğretmen seçerken yazılan ad korunur', (await T(`return T.q('#mad').value`)) === 'Ali Test');
  await T(`T.c('[data-a=ogrKaydet]')`);
  kontrol('Kayıt sonrası şifre bir kez gösterilir', (await T('return T.modal()')).includes(ogrPin));
  await T(`T.c('[data-a=kapat]')`);
  const o = await ev('__db.ogrenci[0]');
  kontrol('Öğrenci doğru öğretmene ve renge atanır', o.ad === 'Ali Test' && o.renk === 3 && o.tid === (await ev('__db.ogretmen[0].id')));
  await shot('01-yonetim-ogrenciler');
});
await adim('yönetici ayarları', async () => {
  await T(`T.c('[data-a=tab][data-x="3"]')`);
  kontrol('Ayarlar: telefonun Türkçe sesi listelenir', (await T('return T.txt()')).includes('Telefonun Türkçe sesi'));
  await T(`T.set('ypin','12'); T.c('[data-a=yonpin]')`);
  kontrol('Hatalı yönetici şifresinde uyarı çıkar', (await T('return T.tost()')).includes('4 rakam'));
  const n = await ev('__konus.length'); await T(`T.c('[data-a=sesDene]')`); await bekle(600);
  kontrol('"Sesi dinle" telefonun TTS sesine metin gönderir', (await ev('__konus.length')) > n);
  await T(`T.c('[data-a=kodUret]')`); await bekle(300);
  kontrol('Kod üretme hatası kullanıcıya bildirilir', (await T('return T.tost()')).includes('Kod üretilemedi'));
  await shot('02-yonetim-ayarlar');
  await T(`T.c('[data-a=geri]')`);
  kontrol('Yönetimden çıkış giriş ekranına döner', (await T('return T.h()')) === 'Adım Adım');
});

// ================= 2. Öğrenci: gerçek dokunuşla giriş, ders, test =================
await adim('öğrenci girişi (gerçek dokunuş)', async () => {
  const k = await ev(`(() => { const r = document.querySelector('[data-x=ogrsec]').getBoundingClientRect(); return {x: r.x + r.width/2, y: r.y + r.height/2, dpr: devicePixelRatio, ih: innerHeight}; })()`);
  const ust = 1506 - Math.round(k.ih * k.dpr);           // WebView'in ekrandaki üst kenarı
  adb('shell', 'input', 'tap', String(Math.round(k.x * k.dpr)), String(Math.round(k.y * k.dpr) + ust));
  await bekle(800);
  kontrol('Dokunmatik: "Öğrenciyim" düğmesi çalışır', (await T('return T.h()')) === 'Ben kimim?');
  await T(`T.c('[data-a=ana]')`);
  await T(`T.pin('0000')`);
  kontrol('Yanlış öğrenci şifresi reddedilir', (await T('return T.txt()')).includes('Şifre yanlış'));
  await T(`T.pin('${ogrPin}')`); await bekle(500);
  kontrol('Doğru şifreyle öğrenci ana ekranı açılır', (await T('return T.h()')).includes('Ali Test'));
  kontrol('Öğrenci sesli karşılanır', (await ev('__konus.join("|")')).includes('Merhaba Ali Test'));
  await shot('03-ogrenci-ana');
});
let soruSay = 0, ilkDogru = 0, ipucuDogru = 0;
await adim('ders ve test', async () => {
  const dersAd = await T(`const b = T.q('.kp[data-a=ders]'); const ad = b.querySelector('strong').textContent; b.click(); return ad;`);
  kontrol('Açık bir ders başlar', (await T('return T.h()')) === dersAd, dersAd);
  await bekle(500);
  kontrol('Ders adımı sesli okunur', (await ev('__konus.length')) > 1);
  await shot('04-ders-adim');
  let i = 0; while (await T(`return !!T.q('[data-a=adim][data-x="1"]')`) && i++ < 30) await T(`T.c('[data-a=adim][data-x="1"]')`);
  kontrol('Ders sonunda test ekranına geçilir', (await T('return T.txt()')).includes('Dersi bitirdin'));
  kontrol('Dersi bitirmek +5 puan verir', (await ev('__db.ogrenci[0].xp')) === 5);
  await T(`T.c('[data-a=basla]')`); await shot('05-test-soru');
  for (let q = 0; q < 20; q++) {
    if (!(await T(`return !!T.q('[data-a=sec]')`))) break;
    soruSay++; let deneme = 0;
    while (!(await T(`return !!T.q('[data-a=sonraki]')`)) && deneme < 4) { await T(`document.querySelector('[data-a=sec]:not([disabled])').click()`); deneme++; }
    const not = await T('return T.txt()');
    if (deneme === 1) ilkDogru++; else if (not.includes('puan') && !not.includes('Doğru cevap:')) ipucuDogru++;
    if (q === 0) await shot('06-test-cevap');
    await T(`T.c('[data-a=sonraki]')`);
  }
  const s = await ev(`({xp: __db.ogrenci[0].xp, ot: __db.oturum, cv: __db.cevap.length})`);
  const beklenen = 5 + ilkDogru * 10 + ipucuDogru * 5 + (ilkDogru === soruSay ? 10 : 0);
  kontrol('Test sonuç ekranı açılır', /Test bitti|Yeni pul/.test(await T('return T.h()')));
  kontrol('Puan kurallara göre doğru hesaplanır', s.xp === beklenen, `${soruSay} soru, ${ilkDogru} ilk denemede, ${ipucuDogru} ipucuyla → ${s.xp} puan (beklenen ${beklenen})`);
  kontrol('Test kaydı (oturum) oluşur', s.ot.length === 1 && s.ot[0].n === soruSay && s.ot[0].d === ilkDogru);
  kontrol('Her soru için cevap kaydı oluşur', s.cv === soruSay);
  await shot('07-test-sonuc');
  await T(`T.c('[data-a=odul2]')`);
  kontrol('Pul albümü açılır', (await T('return T.h()')) === 'Pul albümüm');
  await shot('08-pul-albumu');
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await bekle(800);
  kontrol('Telefonun geri tuşu uygulama içinde geri gider (uygulamadan çıkmaz)', (await T('return T.h()')).includes('Ali Test'));
  await T(`T.giris()`);
});

// ================= 3. Öğretmen =================
await adim('öğretmen paneli', async () => {
  await T(`T.c('[data-x=ogrgiris]'); T.c('[data-a=ogrsecT]'); T.pin('5678')`);
  kontrol('Öğretmen şifresiyle sınıf defteri açılır', (await T('return T.h()')) === 'Sınıf defteri');
  kontrol('Öğretmen kendi öğrencisini görür', (await T('return T.txt()')).includes('Ali Test'));
  await shot('09-sinif-defteri');
  await T(`T.c('[data-a=detay]')`);
  const t = await T('return T.txt()');
  kontrol('Karne açılır, test ve grafik görünür', t.includes('Ali Test · karne') && !!(await T(`return !!T.q('svg[aria-label="Başarı grafiği"]')`)));
  kontrol('Öğretmen şifreyi göremez/değiştiremez', t.includes('Şifre güvenlik için gizli') && !(await T(`return !!T.q('[data-a=ogrPinDeg]')`)));
  await T(`T.set('notalan','Test notu'); T.c('[data-a=notkaydet]')`);
  kontrol('Öğretmen notu kaydedilir', (await ev('__db.ogrenci[0].not')) === 'Test notu');
  await shot('10-karne');
  await T(`T.giris()`);
});

// ================= 4. Kenar durumlar =================
await adim('yönetici öğrenci şifresini değiştirir', async () => {
  await T(`T.c('[data-x=yongiris]'); T.pin('1234'); T.c('[data-a=tab][data-x="2"]'); T.c('[data-a=ogrPinDeg]'); T.set('opin','4321'); T.c('[data-a=ogrPinKaydet]')`);
  kontrol('Yeni öğrenci şifresi gösterilir', (await T('return T.modal()')).includes('4321'));
  await T(`T.c('[data-a=kapat]'); T.c('[data-a=geri]'); T.c('[data-x=ogrsec]'); T.c('[data-a=ana]'); T.pin('4321')`);
  kontrol('Öğrenci yeni şifreyle girebilir', (await T('return T.h()')).includes('Ali Test'));
});
await adim('ders sırasında öğrenci başka telefondan silinir', async () => {
  await T(`T.c('.kp[data-a=ders]')`);
  await ev(`(() => { const y = structuredClone(__db); y.ogrenci = []; AdimApp.guncelle(y); })()`);
  let i = 0; while (await T(`return !!T.q('[data-a=adim][data-x="1"]')`) && i++ < 30) await T(`T.c('[data-a=adim][data-x="1"]')`);
  kontrol('Uygulama çökmez, uyarı verip girişe döner', (await T('return T.tost()')).includes('başka bir telefondan silinmiş') && (await T('return T.h()')) === 'Adım Adım');
  await shot('11-silinen-ogrenci');
});
await adim('öğretmen şifre ekranındayken öğretmen silinir', async () => {
  await T(`T.c('[data-x=ogrgiris]'); T.c('[data-a=ogrsecT]')`);
  await ev(`(() => { const y = structuredClone(__db); y.ogretmen = []; AdimApp.guncelle(y); })()`);
  await T(`T.c('[data-a=pin][data-x="1"]')`);
  kontrol('Çökmeden öğretmen listesine döner', (await T('return T.h()')) === 'Öğretmen girişi');
  await T(`T.giris()`);
});
await adim('deneme kilidi', async () => {
  await T(`T.c('[data-x=yongiris]'); for (let k = 0; k < 5; k++) T.pin('0000')`);
  kontrol('5 yanlış denemeden sonra giriş kilitlenir', (await T('return T.txt()')).includes('Çok fazla yanlış deneme'));
  await T(`T.pin('1234')`);
  kontrol('Kilit sürerken doğru şifre de kabul edilmez', (await T('return T.h()')) === 'Yönetici girişi');
});

console.log(sonuc.join('\n'));
console.log(`\nToplam: ${gecen} geçti, ${kalan} kaldı/hata`);
console.log('Sayfa hataları (JS istisnaları):', sayfaHatalari.length ? '\n  ' + sayfaHatalari.join('\n  ') : 'yok');
console.log('Ekran görüntüleri:', OUT);

// temizlik: kilidi kaldır ve sayfayı gerçek haline yeniden yükle (bellek içi test verisi silinir)
await ev(`(() => { try { localStorage.removeItem('adim-kilit'); } catch (e) {} AndroidTTS.yenile(); return true; })()`).catch(() => {});
ws.close(); adb('forward', '--remove', 'tcp:9333');
