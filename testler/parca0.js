
/* Android uygulamasında sesli okuma telefonun kendi Türkçe sesiyle yapılır */
window.SS = () => window.speechSynthesis;
window.UTT = window.SpeechSynthesisUtterance;
if (window.AndroidTTS) {
  window.UTT = function (t) { this.text = t; this.rate = 1; this.lang = 'tr-TR'; };
  const telSes = {name: 'Telefonun Türkçe sesi', lang: 'tr-TR', localService: true};
  const poly = { getVoices: () => { try { return AndroidTTS.hazir() ? [telSes] : []; } catch (e) { return []; } }, speak: u => AndroidTTS.speak(String(u.text), Number(u.rate) || 1), cancel: () => AndroidTTS.stop(), onvoiceschanged: null };
  window.SS = () => poly;
}
