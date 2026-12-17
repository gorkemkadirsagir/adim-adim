
/* Adım Adım — Firebase bağlantısı
   Okulu yalnızca yönetici e-posta ile kurar (kurum kimliği = yöneticinin uid'i).
   Diğer telefonlar e-posta/şifre girmez: anonim oturum açar ve yöneticinin ürettiği
   tek kullanımlık katılım koduyla okula üye olur (kurumlar/{k}/uyeler/{uid}).
   Bu modül uygulamaya window.Bulut arayüzünü verir; uygulama window.AdimApp ile durum alır. */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, signInAnonymously, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentSingleTabManager, memoryLocalCache,
  collection, doc, getDoc, getDocs, setDoc, deleteDoc, writeBatch, onSnapshot, Timestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

// Kendi Firebase projenizin web yapılandırmasını buraya yazın (README › Kurulum).
const CFG = {"apiKey": "FIREBASE_API_KEY", "authDomain": "PROJE_ID.firebaseapp.com", "projectId": "PROJE_ID", "storageBucket": "PROJE_ID.firebasestorage.app", "messagingSenderId": "SENDER_ID", "appId": "APP_ID"};
const app = initializeApp(CFG);
const auth = getAuth(app);
auth.languageCode = 'tr';
let fs;
try { fs = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentSingleTabManager() }) }); }
catch (e) { fs = initializeFirestore(app, { localCache: memoryLocalCache() }); }

const KOL = ['ogretmenler', 'ogrenciler', 'oturumlar', 'cevaplar'];
const KURUM_ANAHTAR = 'adim-kurum';
const KOD_HARF = 'ABCDEFGHJKLMNPRSTUVYZ23456789';   // karışan harfler yok (0/O, 1/I)
let kid = null, gonderilen = new Map(), dinleyiciler = [], zaman = 0, yayBekliyor = null, bekleyenSil = new Set(), sonDb = null, kurumAdi = '';
const J = v => JSON.stringify(v);
const tam = v => Math.max(0, Math.floor(Number(v) || 0));
const temiz = o => { const r = {}; for (const k in o) if (o[k] !== undefined) r[k] = o[k]; return r; };
const uyg = () => window.AdimApp;
const hata = c => Object.assign(new Error(c), { code: c });
const kayitliKurum = () => { try { return localStorage.getItem(KURUM_ANAHTAR); } catch (e) { return null; } };
const kurumYaz = k => { try { k ? localStorage.setItem(KURUM_ANAHTAR, k) : localStorage.removeItem(KURUM_ANAHTAR); } catch (e) {} };
const yonetici = () => !!auth.currentUser && !auth.currentUser.isAnonymous;

/* Uygulama verisini Firestore belgelerine çevirir: anahtar = "koleksiyon/id" */
function belgeler(db) {
  const m = new Map();
  if (db.ayar && db.ayar.pin) m.set('ayar/genel', temiz({ pin: db.ayar.pin, tuz: String(db.ayar.tuz || ''), sesli: db.ayar.sesli !== false,
    acik: !!db.ayar.acik, hiz: Number(db.ayar.hiz) || 1, ses: db.ayar.ses ? String(db.ayar.ses).slice(0, 120) : undefined }));
  for (const t of db.ogretmen) m.set('ogretmenler/' + t.id, { ad: String(t.ad).slice(0, 60), pin: t.pin, t: tam(t.t) });
  for (const o of db.ogrenci) {
    const dersler = {};
    for (const k in db.ders) { const [oid, mid] = k.split(':'); if (+oid === o.id) dersler[mid] = tam(db.ders[k]); }
    m.set('ogrenciler/' + o.id, temiz({ ad: String(o.ad).slice(0, 60), tid: o.tid == null ? null : tam(o.tid), renk: Math.min(7, tam(o.renk)),
      xp: tam(o.xp), not: String(o.not || '').slice(0, 2000), t: tam(o.t), pin: o.pin,
      sesli: typeof o.sesli === 'boolean' ? o.sesli : undefined, dersler }));
  }
  for (const s of db.oturum) m.set('oturumlar/' + s.id, { o: tam(s.o), m: String(s.m), d: tam(s.d), y: tam(s.y), n: tam(s.n), xp: tam(s.xp), t: tam(s.t) });
  for (const c of db.cevap) m.set('cevaplar/' + c.id, { o: tam(c.o), m: String(c.m), q: tam(c.q), r: tam(c.r), y: (c.y || []).slice(0, 3).map(String), t: tam(c.t) });
  return m;
}

/* Sunucu belgelerinden uygulama verisini kurar */
function dbKur(ayar, kol) {
  const db = { ayar: { pin: null, tuz: '', sesli: true, acik: false }, ogretmen: [], ogrenci: [], oturum: [], cevap: [], ders: {} };
  if (ayar) Object.assign(db.ayar, ayar);
  for (const [id, d] of kol.ogretmenler) db.ogretmen.push({ id: +id, ad: d.ad, pin: d.pin, t: d.t });
  for (const [id, d] of kol.ogrenciler) {
    db.ogrenci.push(temiz({ id: +id, ad: d.ad, tid: d.tid, renk: d.renk, xp: d.xp, not: d.not || '', t: d.t, pin: d.pin, sesli: d.sesli }));
    for (const mid in (d.dersler || {})) db.ders[id + ':' + mid] = d.dersler[mid];
  }
  for (const [id, d] of kol.oturumlar) db.oturum.push({ id: +id, ...d });
  for (const [id, d] of kol.cevaplar) db.cevap.push({ id: +id, ...d });
  const ad = (a, b) => String(a.ad).localeCompare(String(b.ad), 'tr');
  db.ogretmen.sort(ad); db.ogrenci.sort(ad);
  return db;
}

const kok = () => doc(fs, 'kurumlar', kid);
const ref = anahtar => { const [k, id] = anahtar.split('/'); return doc(kok(), k, id); };

async function yukle() {
  const kurum = await getDoc(kok());
  if (!kurum.exists()) {
    if (!yonetici()) throw hata('permission-denied');
    await setDoc(kok(), { ad: kurumAdi || (auth.currentUser.email || 'Okul').split('@')[0].slice(0, 80), olusturma: Date.now(), surum: 1 });
  }
  kurumAdi = kurum.exists() ? kurum.data().ad : kurumAdi;
  const ayar = await getDoc(doc(kok(), 'ayar', 'genel'));
  const kol = {};
  for (const k of KOL) { const s = await getDocs(collection(kok(), k)); kol[k] = new Map(s.docs.map(d => [d.id, d.data()])); }
  const db = dbKur(ayar.exists() ? ayar.data() : null, kol);
  gonderilen = new Map([...belgeler(db)].map(([k, v]) => [k, J(v)]));
  sonDb = db;
  return db;
}

/* Diğer telefonlardaki değişiklikleri canlı alır */
function dinle() {
  const durum = { ayar: null, kol: Object.fromEntries(KOL.map(k => [k, new Map()])), hazir: new Set() };
  const yay = () => {
    if (durum.hazir.size < KOL.length + 1) return;
    // Bu telefonda gönderilmeyi bekleyen değişiklik varken gelen güncelleme ertelenir; gonder() sonra uygular.
    if (zaman) { yayBekliyor = yay; return; }
    yayBekliyor = null;
    const db = dbKur(durum.ayar, durum.kol);
    const yeni = new Map([...belgeler(db)].map(([k, v]) => [k, J(v)]));
    let fark = yeni.size !== gonderilen.size; if (!fark) for (const [k, v] of yeni) if (gonderilen.get(k) !== v) { fark = true; break; }
    if (!fark) return;
    gonderilen = yeni; sonDb = db;
    if (uyg()) uyg().guncelle(db);
  };
  const reddedildi = e => { if (e && e.code === 'permission-denied') erisimKalkti(); };
  dinleyiciler.push(onSnapshot(doc(kok(), 'ayar', 'genel'), s => {
    durum.ayar = s.exists() ? s.data() : null; durum.hazir.add('ayar'); yay();
  }, reddedildi));
  for (const k of KOL) dinleyiciler.push(onSnapshot(collection(kok(), k), s => {
    durum.kol[k] = new Map(s.docs.map(d => [d.id, d.data()])); durum.hazir.add(k); yay();
  }, reddedildi));
  if (!yonetici()) dinleyiciler.push(onSnapshot(doc(kok(), 'uyeler', auth.currentUser.uid), s => { if (!s.exists() && !s.metadata.fromCache) erisimKalkti(); }, reddedildi));
}
function dinlemeyiBirak() { dinleyiciler.forEach(f => { try { f(); } catch (e) {} }); dinleyiciler = []; yayBekliyor = null; }

/* Yönetici bu telefonu okuldan çıkarırsa */
let kalkti = false;
async function erisimKalkti() {
  if (kalkti) return; kalkti = true;
  dinlemeyiBirak(); kurumYaz(null); kid = null; sonDb = null;
  if (uyg()) uyg().durum('erisimKalkti');
  setTimeout(() => { kalkti = false; }, 1500);
}

/* Değişen belgeleri gönderir (yalnızca farklar) */
async function gonder() {
  zaman = 0;
  if (!kid || !sonDb) return;
  const hedef = belgeler(sonDb), isler = [];
  for (const [k, v] of hedef) { const s = J(v); if (gonderilen.get(k) !== s) { isler.push(['set', k, v]); gonderilen.set(k, s); } }
  for (const k of bekleyenSil) { if (!hedef.has(k)) { isler.push(['sil', k]); gonderilen.delete(k); } }
  bekleyenSil.clear();
  // Yazılacak bir şey yoksa yerel anlık görüntü tetiklenmez: ertelenen uzak güncellemeyi şimdi uygula.
  if (!isler.length && yayBekliyor) { const f = yayBekliyor; yayBekliyor = null; f(); }
  for (let i = 0; i < isler.length; i += 400) {
    const b = writeBatch(fs);
    for (const [tur, k, v] of isler.slice(i, i + 400)) tur === 'set' ? b.set(ref(k), v) : b.delete(ref(k));
    b.commit().catch(e => { if (e && e.code === 'permission-denied' && !yonetici()) return erisimKalkti(); if (uyg()) uyg().durum('yazmaHatasi', e.code || e.message); });
  }
}

async function ac() {
  dinlemeyiBirak(); gonderilen = new Map(); sonDb = null; clearTimeout(zaman); zaman = 0;
  if (uyg()) uyg().durum('yukleniyor');
  try { const db = await yukle(); if (uyg()) uyg().veriYuklendi(db); dinle(); }
  catch (e) {
    if (e.code === 'permission-denied' && !yonetici()) return erisimKalkti();
    if (uyg()) uyg().durum('hata', e.code || e.message);
  }
}

window.Bulut = {
  get eposta() { return yonetici() ? auth.currentUser.email : ''; },
  get yonetici() { return yonetici(); },
  get kurumAdi() { return kurumAdi; },
  esitle(db, sil) { sonDb = db; (sil || []).forEach(k => bekleyenSil.add(k)); clearTimeout(zaman); zaman = setTimeout(gonder, 400); },
  async girisYap(ep, sf) { kurumYaz(null); await signInWithEmailAndPassword(auth, ep, sf); },
  async kayitOl(ep, sf, ad) { kurumYaz(null); kurumAdi = String(ad || '').trim().slice(0, 80); await createUserWithEmailAndPassword(auth, ep, sf); },
  async sifreSifirla(ep) { await sendPasswordResetEmail(auth, ep); },

  /* Katılım kodu: 8 karakter, 15 dakika geçerli, tek kullanımlık */
  async kodUret() {
    const a = new Uint32Array(8); crypto.getRandomValues(a);
    const kod = [...a].map(x => KOD_HARF[x % KOD_HARF.length]).join('');
    const son = Date.now() + 15 * 60 * 1000;
    await setDoc(doc(fs, 'kodlar', kod), { k: kid, son: Timestamp.fromMillis(son) });
    return { kod, son };
  },
  async katil(kodHam, cihazAd) {
    const kod = String(kodHam || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (kod.length !== 8) throw hata('kod/gecersiz');
    if (!auth.currentUser) await signInAnonymously(auth);
    else if (!auth.currentUser.isAnonymous) throw hata('kod/yonetici');
    let s;
    try { s = await getDoc(doc(fs, 'kodlar', kod)); } catch (e) { throw hata(e.code === 'permission-denied' ? 'kod/gecersiz' : e.code); }
    if (!s.exists() || s.data().son.toMillis() < Date.now()) throw hata('kod/gecersiz');
    const k = s.data().k, uid = auth.currentUser.uid;
    const b = writeBatch(fs);
    b.set(doc(fs, 'kurumlar', k, 'uyeler', uid), { ad: String(cihazAd || 'Telefon').trim().slice(0, 40) || 'Telefon', kod, t: Date.now() });
    b.delete(doc(fs, 'kodlar', kod));
    try { await b.commit(); } catch (e) { throw hata(e.code === 'permission-denied' ? 'kod/gecersiz' : e.code); }
    kurumYaz(k); kid = k; kurumAdi = '';
    await ac();
  },
  async uyeler() {
    const s = await getDocs(collection(kok(), 'uyeler'));
    return s.docs.map(d => ({ uid: d.id, ad: d.data().ad, t: d.data().t, ben: auth.currentUser && d.id === auth.currentUser.uid }))
      .sort((a, b) => b.t - a.t);
  },
  async uyeSil(uid) { await deleteDoc(doc(kok(), 'uyeler', uid)); },

  async cikis() {
    clearTimeout(zaman); await gonder(); dinlemeyiBirak();
    if (auth.currentUser && auth.currentUser.isAnonymous && kid) { try { await deleteDoc(doc(kok(), 'uyeler', auth.currentUser.uid)); } catch (e) {} }
    kurumYaz(null); kid = null;
    await signOut(auth);
  }
};

onAuthStateChanged(auth, async u => {
  dinlemeyiBirak(); gonderilen = new Map(); sonDb = null; clearTimeout(zaman); zaman = 0;
  if (!u) { kid = null; if (uyg()) uyg().durum('kurum'); return; }
  if (u.isAnonymous) {
    const k = kayitliKurum();
    if (!k) { kid = null; if (uyg()) uyg().durum('kurum'); return; }   // katil() kendisi açar
    kid = k;
  } else kid = u.uid;
  await ac();
});
