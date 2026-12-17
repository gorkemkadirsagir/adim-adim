// Uygulamanın gönderdiği biçimde bir test öğretmen belgesi yazar, sunucudan okur ve siler.
import { execFileSync } from 'node:child_process';
const ADB = process.env.LOCALAPPDATA + '\\Android\\Sdk\\platform-tools\\adb.exe';
const adb = (...a) => execFileSync(ADB, ['-s', process.env.ADB_SERIAL, ...a], { encoding: 'utf8' });
const pid = adb('shell', 'pidof', 'com.adimadim.yasam').trim();
adb('forward', 'tcp:9333', 'localabstract:webview_devtools_remote_' + pid);
const t = (await (await fetch('http://127.0.0.1:9333/json')).json())[0];
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
const r = await new Promise(res => { ws.onmessage = m => res(JSON.parse(m.data)); ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { awaitPromise: true, returnByValue: true,
  expression: `(async () => { const V = 'https://www.gstatic.com/firebasejs/10.12.2/';
    const F = await import(V + 'firebase-firestore.js'), A = await import(V + 'firebase-app.js'), U = await import(V + 'firebase-auth.js');
    const fs = F.getFirestore(A.getApp()), kid = U.getAuth().currentUser.uid, id = String(Date.now() * 100 + 7);
    const ref = F.doc(fs, 'kurumlar', kid, 'ogretmenler', id);
    const sonuc = {};
    try { await F.setDoc(ref, { ad: 'Test Öğretmen (silinecek)', pin: 'a'.repeat(64), t: Date.now() }); sonuc.yazma = 'kabul'; } catch (e) { sonuc.yazma = 'RED: ' + e.code; }
    const s = await F.getDocFromServer(ref); sonuc.sunucudaVar = s.exists();
    await F.deleteDoc(ref); sonuc.silindi = !(await F.getDocFromServer(ref)).exists();
    try { await F.setDoc(F.doc(fs, 'kurumlar', kid, 'ogretmenler', id + '1'), { ad: 'Test (silinecek)', pin: '1234', t: Date.now() }); sonuc.duzSifre = 'KABUL (beklenmiyordu)'; await F.deleteDoc(F.doc(fs, 'kurumlar', kid, 'ogretmenler', id + '1')); }
    catch (e) { sonuc.duzSifre = 'reddedildi (' + e.code + ')'; }
    return sonuc; })()` } })); });
console.log(JSON.stringify(r.result.result.value ?? r.result, null, 1));
ws.close(); adb('forward', '--remove', 'tcp:9333');
