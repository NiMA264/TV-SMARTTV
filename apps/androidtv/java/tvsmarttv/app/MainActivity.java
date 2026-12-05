package tvsmarttv.app;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.util.Log;
import android.view.KeyEvent;
import android.view.ViewGroup;

/** Wählt die Oberfläche und reicht die Fernbedienung durch. */
public final class MainActivity extends Activity implements WebOberflaeche.Ausfall {

    /** "nativ" erzwingt den Rückfall, damit er testbar ist. Kann nichts anderes auslösen. */
    static final String OBERFLAECHE = "oberflaeche";

    private SharedPreferences speicher;
    private Oberflaeche ui;

    @Override
    protected void onCreate(Bundle zustand) {
        super.onCreate(zustand);
        speicher = getSharedPreferences("runtime", MODE_PRIVATE);
        waehle(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent.hasExtra(OBERFLAECHE)) {
            waehle(intent);
        }
    }

    private void waehle(Intent intent) {
        Oberflaeche alt = ui;
        ui = null;
        if (!"nativ".equals(intent.getStringExtra(OBERFLAECHE)) && webGeeignet()) {
            try {
                ui = new WebOberflaeche(this, speicher, this);
            } catch (RuntimeException | LinkageError fehler) {
                // Fehlendes oder defektes WebView-Paket meldet sich erst beim Erzeugen.
                Log.w("TVSMARTTV", "WebView nicht nutzbar, native Oberfläche", fehler);
            }
        }
        if (ui == null) {
            ui = new NativeOberflaeche(this, speicher);
        }
        Log.i("TVSMARTTV", "Oberflaeche: " + ui.getClass().getSimpleName());
        setContentView(ui.ansicht(), new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        if (alt != null) {
            alt.schliesse();
        }
    }

    private boolean webGeeignet() {
        ActivityManager am = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
        // Auf speicherarmen Geräten kostet der WebView zu viel.
        if (am != null && am.isLowRamDevice()) {
            return false;
        }
        return getPackageManager().hasSystemFeature(PackageManager.FEATURE_WEBVIEW);
    }

    @Override
    public void webAusgefallen() {
        waehle(new Intent().putExtra(OBERFLAECHE, "nativ"));
    }

    @Override
    protected void onResume() {
        super.onResume();
        ui.aktualisiere();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] rechte, int[] ergebnisse) {
        super.onRequestPermissionsResult(code, rechte, ergebnisse);
        ui.aktualisiere();
    }

    @Override
    protected void onDestroy() {
        ui.schliesse();
        super.onDestroy();
    }

    private static String taste(int code) {
        switch (code) {
            case KeyEvent.KEYCODE_DPAD_LEFT:
                return "links";
            case KeyEvent.KEYCODE_DPAD_RIGHT:
                return "rechts";
            case KeyEvent.KEYCODE_DPAD_UP:
                return "hoch";
            case KeyEvent.KEYCODE_DPAD_DOWN:
                return "runter";
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER:
            case KeyEvent.KEYCODE_BUTTON_A:
                return "ok";
            case KeyEvent.KEYCODE_BACK:
            case KeyEvent.KEYCODE_BUTTON_B:
                return "zurueck";
            case KeyEvent.KEYCODE_CHANNEL_DOWN:
            case KeyEvent.KEYCODE_PAGE_DOWN:
                return "seite_vor";
            case KeyEvent.KEYCODE_CHANNEL_UP:
            case KeyEvent.KEYCODE_PAGE_UP:
                return "seite_zurueck";
            default:
                return null;
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        String t = taste(e.getKeyCode());
        if (t == null) {
            return super.dispatchKeyEvent(e);
        }
        if (e.getAction() == KeyEvent.ACTION_DOWN) {
            boolean einmalig = "ok".equals(t) || "zurueck".equals(t);
            if (e.getRepeatCount() == 0) {
                letzteWiederholung = -1;
                ui.druecke(t);
            } else if (!einmalig) {
                // Gehaltene Pfeiltaste: höchstens eine Wiederholung je 100 ms nach Erzeugungszeit (B2).
                long jetzt = e.getEventTime();
                if (letzteWiederholung < 0 || jetzt - letzteWiederholung >= WIEDERHOLUNG_MS) {
                    letzteWiederholung = jetzt;
                    ui.druecke(t);
                }
            }
        }
        return true;
    }

    static final long WIEDERHOLUNG_MS = 100;
    private long letzteWiederholung = -1;
}
