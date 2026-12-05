package tvsmarttv.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayDeque;
import java.util.List;

/**
 * Zeigt die gemeinsame Web-Runtime aus den App-Assets.
 * Die App hat kein INTERNET-Recht und der WebView verlässt die mitgelieferte Seite nicht.
 */
final class WebOberflaeche implements Oberflaeche {

    interface Ausfall {
        void webAusgefallen();
    }

    private static final String SEITE = "file:///android_asset/index.html";

    /** Tasten, die vor dem Ende des Seitenladens kommen, werden gepuffert statt verworfen (B2). */
    static final int PUFFER = 20;

    private final WebView web;
    private final ArrayDeque<String> wartend = new ArrayDeque<String>();
    private boolean bereit;
    private boolean zu;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    WebOberflaeche(Activity activity, SharedPreferences speicher, final Ausfall ausfall) {
        web = new WebView(activity);
        web.setBackgroundColor(Color.parseColor("#07111C"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setUseWideViewPort(true);
        s.setTextZoom(100);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setWebViewClient(new WebViewClient() {
            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                return true;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return true;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                bereit = true;
                v.requestFocus();
                // Gepufferte Tasten in ihrer Reihenfolge nachreichen.
                while (!wartend.isEmpty() && !zu) {
                    sende(wartend.poll());
                }
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                ausfall.webAusgefallen();
                return true;
            }
        });
        web.addJavascriptInterface(new Bruecke(activity, speicher), "TVS_ANDROID");
        web.loadUrl(SEITE);
    }

    @Override
    public View ansicht() {
        return web;
    }

    @Override
    public void druecke(String taste) {
        if (zu) {
            return;
        }
        if (!bereit) {
            // Begrenzt: wer beim Laden die Taste festhält, soll danach nicht minutenlang nachlaufen.
            if (wartend.size() < PUFFER) {
                wartend.add(taste);
            }
            return;
        }
        sende(taste);
    }

    private void sende(String taste) {
        // taste stammt aus der festen Liste in MainActivity.
        web.evaluateJavascript("window.TVS_DRUECKE && TVS_DRUECKE('" + taste + "')", null);
    }

    @Override
    public void aktualisiere() {
        if (bereit && !zu) {
            web.evaluateJavascript("window.TVS_OBERFLAECHE && TVS_OBERFLAECHE.aktualisiere()", null);
        }
    }

    @Override
    public void schliesse() {
        if (!zu) {
            zu = true;
            web.destroy();
        }
    }

    /** Läuft im JavaBridge-Thread. Aufrufen kann sie nur die mitgelieferte Seite. */
    static final class Bruecke {
        private final SharedPreferences speicher;
        private final AndroidHost host;
        private volatile String sprache = "en";

        Bruecke(Activity activity, SharedPreferences speicher) {
            this.speicher = speicher;
            this.host = new AndroidHost(activity, new AndroidHost.Sprache() {
                @Override
                public String aktuell() {
                    return sprache;
                }
            });
        }

        /** Leerer Text heißt Fehler. */
        @JavascriptInterface
        public String liste(String seite, String gewaehlt) {
            sprache = gewaehlt;
            try {
                List<Kern.Eintrag> eintraege = host.liste(seite);
                if (eintraege == null) {
                    return "";
                }
                JSONArray aus = new JSONArray();
                for (Kern.Eintrag e : eintraege) {
                    aus.put(new JSONObject().put("id", e.id).put("titel", e.titel).put("detail", e.detail));
                }
                return aus.toString();
            } catch (Exception fehler) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean starte(String seite, String id) {
            try {
                host.starte(seite, id);
                return true;
            } catch (Exception fehler) {
                return false;
            }
        }

        @JavascriptInterface
        public String verbindung() {
            return host.verbindung();
        }

        @JavascriptInterface
        public void beende() {
            host.legeWeg();
        }

        // Dieselben Schlüssel wie 0.4, damit Einstellungen ein Update überleben.
        @JavascriptInterface
        public String lies(String key) {
            if ("gross".equals(key)) {
                return speicher.getBoolean("gross", false) ? "1" : "0";
            }
            return textSchluessel(key) ? speicher.getString(key, "") : "";
        }

        @JavascriptInterface
        public void schreibe(String key, String wert) {
            if ("gross".equals(key)) {
                speicher.edit().putBoolean("gross", "1".equals(wert)).apply();
            } else if (textSchluessel(key) && wert != null && wert.length() <= 512) {
                speicher.edit().putString(key, wert).apply();
            }
        }

        /** Feste Liste; "stufe" und "stufe_fest" seit 0.8.0 (Darstellungsstufe, B3). */
        private static boolean textSchluessel(String key) {
            return "sprache".equals(key) || "stufe".equals(key) || "stufe_fest".equals(key);
        }
    }
}
