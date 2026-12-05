package tvsmarttv.app;

import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.Locale;

/** Rückfall ohne WebView: gleiche Bedienlogik, gleiche Farben, gleiche Seitengröße. */
final class NativeOberflaeche implements Oberflaeche {

    private static final int GRUND = Color.parseColor("#07111C");
    private static final int KACHEL = Color.parseColor("#132436");
    private static final int AKZENT = Color.parseColor("#F0B84B");
    private static final int TEXT = Color.parseColor("#F2F5F7");
    private static final int JE_SEITE = 9;

    private final Activity activity;
    private final SharedPreferences speicher;
    private final Kern kern;
    private final LinearLayout rahmen;
    private final TextView titel;
    private final TextView meldung;
    private final LinearLayout liste;
    private String sprache = "en";

    NativeOberflaeche(Activity activity, SharedPreferences speicher) {
        this.activity = activity;
        this.speicher = speicher;
        String start = speicher.getString("sprache", Locale.getDefault().getLanguage());
        sprache = start;
        AndroidHost host = new AndroidHost(activity, new AndroidHost.Sprache() {
            @Override
            public String aktuell() {
                return kernSprache();
            }
        });
        kern = new Kern(host, start, speicher.getBoolean("gross", false));
        sprache = kern.sprache;

        rahmen = new LinearLayout(activity);
        rahmen.setOrientation(LinearLayout.VERTICAL);
        rahmen.setBackgroundColor(GRUND);
        // 48 x 27 dp hält den Rand frei, den ältere Fernseher abschneiden.
        rahmen.setPadding(dp(48), dp(27), dp(48), dp(27));

        TextView marke = text(16, AKZENT);
        marke.setText("TV-SMARTTV");
        marke.setLetterSpacing(0.12f);
        rahmen.addView(marke);

        titel = text(36, TEXT);
        titel.setPadding(0, dp(8), 0, dp(16));
        rahmen.addView(titel);

        meldung = text(20, AKZENT);
        rahmen.addView(meldung);

        liste = new LinearLayout(activity);
        liste.setOrientation(LinearLayout.VERTICAL);
        rahmen.addView(liste);
        zeichne();
    }

    private String kernSprache() {
        return kern == null ? sprache : kern.sprache;
    }

    @Override
    public View ansicht() {
        return rahmen;
    }

    @Override
    public void aktualisiere() {
        kern.aktualisiere();
        zeichne();
    }

    @Override
    public void schliesse() {
        liste.removeAllViews();
    }

    @Override
    public void druecke(String taste) {
        String vorher = kern.sprache;
        boolean gross = kern.gross;
        kern.druecke(taste);
        if (!vorher.equals(kern.sprache) || gross != kern.gross) {
            speicher.edit().putString("sprache", kern.sprache).putBoolean("gross", kern.gross).apply();
        }
        if (!activity.isFinishing()) {
            zeichne();
        }
    }

    private void zeichne() {
        titel.setText(kern.text(kern.seite));
        meldung.setText(kern.meldung);
        meldung.setVisibility(kern.meldung.length() == 0 ? View.GONE : View.VISIBLE);
        liste.removeAllViews();

        int ab = kern.fokus / JE_SEITE * JE_SEITE;
        int bis = Math.min(kern.eintraege.size(), ab + JE_SEITE);
        LinearLayout zeile = null;
        for (int i = ab; i < bis; i++) {
            if ((i - ab) % Texte.SPALTEN == 0) {
                zeile = new LinearLayout(activity);
                zeile.setWeightSum(Texte.SPALTEN);
                liste.addView(zeile, new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
            }
            zeile.addView(kachel(i, i == kern.fokus), masse());
        }
        // Unvollständige Zeilen auffüllen, sonst werden deren Kacheln um den fehlenden Abstand breiter.
        int belegt = (bis - ab) % Texte.SPALTEN;
        if (zeile != null && belegt != 0) {
            for (int i = belegt; i < Texte.SPALTEN; i++) {
                View leer = new View(activity);
                leer.setVisibility(View.INVISIBLE);
                zeile.addView(leer, masse());
            }
        }
    }

    private LinearLayout.LayoutParams masse() {
        LinearLayout.LayoutParams m = new LinearLayout.LayoutParams(0, dp(104), 1f);
        m.setMargins(0, 0, dp(14), dp(12));
        return m;
    }

    private TextView kachel(final int index, boolean fokus) {
        TextView k = text(kern.gross ? 25 : 20, fokus ? GRUND : TEXT);
        k.setText(kern.eintraege.get(index).titel);
        k.setGravity(Gravity.CENTER);
        k.setMaxLines(2);
        k.setEllipsize(TextUtils.TruncateAt.END);
        k.setPadding(dp(8), dp(4), dp(8), dp(4));
        k.setSelected(fokus);
        GradientDrawable form = new GradientDrawable();
        form.setCornerRadius(dp(8));
        form.setColor(fokus ? AKZENT : KACHEL);
        form.setStroke(dp(3), fokus ? Color.WHITE : KACHEL);
        k.setBackground(form);
        k.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                kern.fokussiere(index);
                druecke("ok");
            }
        });
        // Die Markierung führt Kern, nicht das Fokussystem von Android.
        k.setFocusable(false);
        return k;
    }

    private TextView text(int sp, int farbe) {
        TextView v = new TextView(activity);
        v.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        v.setTextColor(farbe);
        return v;
    }

    private int dp(int wert) {
        return Math.round(wert * activity.getResources().getDisplayMetrics().density);
    }
}
