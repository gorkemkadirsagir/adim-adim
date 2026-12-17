package com.adimadim.yasam;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Bundle;
import android.content.pm.ApplicationInfo;
import android.speech.tts.TextToSpeech;
import android.util.Log;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/**
 * Adım Adım uygulamasını (assets/index.html) telefonda çalıştırır.
 * Veriler telefonda saklanır; sesli okuma telefonun Türkçe sesiyle yapılır.
 */
public class MainActivity extends Activity implements TextToSpeech.OnInitListener {

    private static final String TAG = "AdimAdim";

    private WebView web;
    private TextToSpeech tts;
    private volatile boolean hazir = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        tts = new TextToSpeech(this, this);

        // Debug derlemede chrome://inspect ile sayfa incelenebilsin.
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        // İnternet yoksa önbellekteki Firebase kütüphanesiyle açılır; veriler cihazdaki Firestore önbelleğinden gelir.
        s.setCacheMode(cevrimici() ? WebSettings.LOAD_DEFAULT : WebSettings.LOAD_CACHE_ELSE_NETWORK);
        web.addJavascriptInterface(new Kopru(), "AndroidTTS");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if ("adimadim.app".equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }

            // adimadim.app gerçek bir alan adı değil (yalnızca sayfanın kökeni). Ona giden istekler
            // (ör. tarayıcının kendiliğinden istediği favicon.ico) ağa çıkmadan assets'ten yanıtlanır.
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (!"adimadim.app".equals(u.getHost())) return null;
                String yol = u.getPath() == null ? "" : u.getPath().replaceFirst("^/+", "");
                if (!yol.isEmpty() && !yol.contains("..")) {
                    try {
                        InputStream in = getAssets().open(yol);
                        return new WebResourceResponse(java.net.URLConnection.guessContentTypeFromName(yol), null, in);
                    } catch (Exception ignored) { }
                }
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                Log.w(TAG, "Yükleme hatası " + err.getErrorCode() + " " + err.getDescription() + " → " + req.getUrl());
            }
        });
        // Sayfadaki console.log / hata mesajlarını logcat'e "AdimAdim" etiketiyle yazar.
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                String satir = m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")";
                switch (m.messageLevel()) {
                    case ERROR: Log.e(TAG, satir); break;
                    case WARNING: Log.w(TAG, satir); break;
                    default: Log.i(TAG, satir);
                }
                return true;
            }
        });
        // Sayfa her zaman baştan yüklenir: loadDataWithBaseURL ile açılan içerik restoreState ile
        // geri gelmez (boş/hata sayfası kalır). Uygulama verisi zaten Firestore'da ve önbellekte.
        yukle();
        setContentView(web);
    }

    private boolean cevrimici() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            NetworkCapabilities nc = cm.getNetworkCapabilities(cm.getActiveNetwork());
            return nc != null && nc.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (Exception e) {
            return true;
        }
    }

    private void yukle() {
        web.getSettings().setCacheMode(cevrimici() ? WebSettings.LOAD_DEFAULT : WebSettings.LOAD_CACHE_ELSE_NETWORK);
        web.loadDataWithBaseURL("https://adimadim.app/", oku("index.html"), "text/html", "utf-8", null);
    }

    private String oku(String ad) {
        try (InputStream in = getAssets().open(ad)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            int n;
            while ((n = in.read(b)) > 0) out.write(b, 0, n);
            return out.toString(StandardCharsets.UTF_8.name());
        } catch (Exception e) {
            return "<h1>Uygulama dosyası okunamadı</h1>";
        }
    }

    @Override
    public void onInit(int status) {
        if (status == TextToSpeech.SUCCESS) {
            int r = tts.setLanguage(new Locale("tr", "TR"));
            hazir = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED;
        }
    }

    /** Sayfadaki sesli okuma isteklerini telefonun Türkçe sesine iletir. */
    private class Kopru {
        @JavascriptInterface
        public void yenile() {
            runOnUiThread(MainActivity.this::yukle);
        }

        @JavascriptInterface
        public void speak(String metin, float hiz) {
            if (tts == null || !hazir) return;
            tts.setSpeechRate(Math.max(0.6f, Math.min(1.4f, hiz)));
            tts.speak(metin, TextToSpeech.QUEUE_ADD, null, "adim" + System.nanoTime());
        }

        @JavascriptInterface
        public void stop() {
            if (tts != null) tts.stop();
        }

        @JavascriptInterface
        public boolean hazir() {
            return hazir;
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.adimGeri ? window.adimGeri() : false", sonuc -> {
            if (!"true".equals(sonuc)) MainActivity.super.onBackPressed();
        });
    }

    @Override
    protected void onPause() {
        if (tts != null) tts.stop();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (tts != null) tts.shutdown();
        web.destroy();
        super.onDestroy();
    }
}
