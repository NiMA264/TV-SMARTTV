package tvsmarttv.app;

import android.Manifest;
import android.app.Activity;
import android.content.ContentUris;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.provider.Settings;

import java.text.Collator;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/** Was Android der Runtime bereitstellt, für Web- und native Oberfläche dasselbe. */
final class AndroidHost implements Kern.Host {

    interface Sprache {
        String aktuell();
    }

    private static final int MAX_JE_ART = 300;
    private static final int ANFRAGE_MEDIEN = 7;

    private final Activity activity;
    private final Sprache sprache;

    AndroidHost(Activity activity, Sprache sprache) {
        this.activity = activity;
        this.sprache = sprache;
    }

    private String text(String key) {
        return Texte.text(sprache.aktuell(), key);
    }

    @Override
    public List<Kern.Eintrag> liste(String seite) throws Exception {
        if ("apps".equals(seite)) {
            return apps();
        }
        if ("medien".equals(seite)) {
            return medien();
        }
        if ("netzwerk".equals(seite)) {
            return netzwerk();
        }
        if ("updates".equals(seite)) {
            return updates();
        }
        return null;
    }

    private List<Kern.Eintrag> apps() {
        PackageManager pm = activity.getPackageManager();
        Intent filter = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LEANBACK_LAUNCHER);
        List<Kern.Eintrag> liste = new ArrayList<Kern.Eintrag>();
        for (ResolveInfo r : pm.queryIntentActivities(filter, 0)) {
            if (activity.getPackageName().equals(r.activityInfo.packageName)) {
                continue;
            }
            liste.add(new Kern.Eintrag(
                    r.activityInfo.packageName + "/" + r.activityInfo.name,
                    String.valueOf(r.loadLabel(pm))));
        }
        final Collator vergleich = Collator.getInstance();
        Collections.sort(liste, new Comparator<Kern.Eintrag>() {
            @Override
            public int compare(Kern.Eintrag a, Kern.Eintrag b) {
                return vergleich.compare(a.titel, b.titel);
            }
        });
        return liste;
    }

    private static String[] rechte() {
        if (Build.VERSION.SDK_INT >= 33) {
            return new String[] {
                Manifest.permission.READ_MEDIA_VIDEO,
                Manifest.permission.READ_MEDIA_AUDIO,
                Manifest.permission.READ_MEDIA_IMAGES
            };
        }
        return new String[] {Manifest.permission.READ_EXTERNAL_STORAGE};
    }

    private boolean darf(String recht) {
        return Build.VERSION.SDK_INT < 23 || activity.checkSelfPermission(recht) == PackageManager.PERMISSION_GRANTED;
    }

    private List<Kern.Eintrag> medien() {
        String[] rechte = rechte();
        List<Kern.Eintrag> liste = new ArrayList<Kern.Eintrag>();
        boolean fehlt = false;
        String[] arten = {"video", "musik", "bild"};
        for (int i = 0; i < arten.length; i++) {
            if (darf(rechte[Math.min(i, rechte.length - 1)])) {
                lies(arten[i], liste);
            } else {
                fehlt = true;
            }
        }
        if (fehlt) {
            liste.add(new Kern.Eintrag("zugriff", text("zugriff")));
        }
        return liste;
    }

    private static Uri quelle(String art) {
        if ("video".equals(art)) {
            return MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
        }
        if ("musik".equals(art)) {
            return MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
        }
        return MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
    }

    private void lies(String art, List<Kern.Eintrag> liste) {
        String[] felder = {MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME};
        Cursor c = activity.getContentResolver().query(
                quelle(art), felder, null, null, MediaStore.MediaColumns.DATE_MODIFIED + " DESC");
        if (c == null) {
            return;
        }
        try {
            for (int n = 0; n < MAX_JE_ART && c.moveToNext(); n++) {
                String name = c.getString(1);
                liste.add(new Kern.Eintrag(art + ":" + c.getLong(0), name == null ? text(art) : name, text(art)));
            }
        } finally {
            c.close();
        }
    }

    @SuppressWarnings("deprecation") // NetworkInfo ist der einzige Weg, der ab API 21 überall gleich geht.
    private NetworkInfo netz() {
        ConnectivityManager cm = (ConnectivityManager) activity.getSystemService(Activity.CONNECTIVITY_SERVICE);
        return cm == null ? null : cm.getActiveNetworkInfo();
    }

    @SuppressWarnings("deprecation")
    String verbindung() {
        NetworkInfo info = netz();
        return info != null && info.isConnected() ? "verbunden" : "getrennt";
    }

    @SuppressWarnings("deprecation")
    private List<Kern.Eintrag> netzwerk() {
        NetworkInfo info = netz();
        String zustand = info != null && info.isConnected()
                ? text("verbunden") + ": " + info.getTypeName()
                : text("getrennt");
        List<Kern.Eintrag> liste = new ArrayList<Kern.Eintrag>();
        liste.add(new Kern.Eintrag("status", zustand));
        liste.add(new Kern.Eintrag("einstellungen", text("netz_einrichten")));
        return liste;
    }

    private List<Kern.Eintrag> updates() throws Exception {
        String version = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionName;
        List<Kern.Eintrag> liste = new ArrayList<Kern.Eintrag>();
        liste.add(new Kern.Eintrag("version", "TV-SMARTTV " + version));
        liste.add(new Kern.Eintrag("android", "Android " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + ")"));
        liste.add(new Kern.Eintrag("weg", text("installer_updates")));
        return liste;
    }

    @Override
    public void starte(String seite, Kern.Eintrag e) throws Exception {
        starte(seite, e.id);
    }

    void starte(String seite, String id) throws Exception {
        if ("apps".equals(seite)) {
            int trenner = id.indexOf('/');
            activity.startActivity(new Intent(Intent.ACTION_MAIN)
                    .addCategory(Intent.CATEGORY_LEANBACK_LAUNCHER)
                    .setClassName(id.substring(0, trenner), id.substring(trenner + 1))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } else if ("medien".equals(seite)) {
            if ("zugriff".equals(id)) {
                if (Build.VERSION.SDK_INT >= 23) {
                    activity.runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            activity.requestPermissions(rechte(), ANFRAGE_MEDIEN);
                        }
                    });
                }
                return;
            }
            int trenner = id.indexOf(':');
            String art = id.substring(0, trenner);
            Uri uri = ContentUris.withAppendedId(quelle(art), Long.parseLong(id.substring(trenner + 1)));
            activity.startActivity(new Intent(activity, SpielerActivity.class)
                    .setData(uri)
                    .putExtra(SpielerActivity.ART, art));
        } else if ("netzwerk".equals(seite) && "einstellungen".equals(id)) {
            try {
                activity.startActivity(new Intent(Settings.ACTION_WIFI_SETTINGS));
            } catch (android.content.ActivityNotFoundException ohneWlan) {
                activity.startActivity(new Intent(Settings.ACTION_SETTINGS));
            }
        }
    }

    /**
     * Beenden der Web-Oberfläche: in den Hintergrund statt zerstören. Ein zweiter WebView im selben Prozess
     * liefert Android oft einen leeren Barrierefreiheitsbaum (Android 14: 6 bis 10 von 16 Wiederöffnungen).
     */
    void legeWeg() {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (!activity.moveTaskToBack(true)) {
                    activity.finish();
                }
            }
        });
    }

    @Override
    public void beende() {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                activity.finish();
            }
        });
    }
}
