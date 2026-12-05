package tvsmarttv.app;

import java.util.ArrayList;
import java.util.List;

/**
 * Native Umsetzung von runtime/kern.js, ohne Android-Abhängigkeit.
 * Ein Test vergleicht beide mit identischen Tastenfolgen. Texte und Bereiche erzeugt der Bau aus kern.js.
 */
public final class Kern {

    public static final class Eintrag {
        public final String id;
        public final String titel;
        public final String detail;

        public Eintrag(String id, String titel) {
            this(id, titel, "");
        }

        public Eintrag(String id, String titel, String detail) {
            this.id = id;
            this.titel = titel;
            this.detail = detail;
        }
    }

    public interface Host {
        /** null heißt: auf diesem Gerät nicht verfügbar. */
        List<Eintrag> liste(String seite) throws Exception;

        void starte(String seite, Eintrag eintrag) throws Exception;

        void beende() throws Exception;
    }

    public String seite = "start";
    public int fokus;
    public String sprache;
    public boolean gross;
    public String meldung = "";
    public final List<Eintrag> eintraege = new ArrayList<Eintrag>();

    private final Host host;
    private int merker;

    public Kern(Host host, String sprache, boolean gross) {
        this.host = host;
        this.sprache = index(sprache) >= 0 ? sprache : "en";
        this.gross = gross;
        lade();
    }

    public String text(String key) {
        return Texte.text(sprache, key);
    }

    private static int index(String sprache) {
        for (int i = 0; i < Texte.SPRACHEN.length; i++) {
            if (Texte.SPRACHEN[i].equals(sprache)) {
                return i;
            }
        }
        return -1;
    }

    private void lade() {
        eintraege.clear();
        meldung = "";
        if ("start".equals(seite)) {
            for (String b : Texte.BEREICHE) {
                eintraege.add(new Eintrag(b, text(b), text(b + "_info")));
            }
        } else if ("einstellungen".equals(seite)) {
            eintraege.add(new Eintrag("sprache", text("sprache")));
            eintraege.add(new Eintrag("schrift", text(gross ? "gross" : "normal")));
            eintraege.add(new Eintrag("systemart", text("systemart"), text("systemart_info")));
            eintraege.add(new Eintrag("impressum", text("impressum"), text("impressum_info")));
            eintraege.add(new Eintrag("datenschutz", text("datenschutz"), text("datenschutz_info")));
        } else {
            try {
                List<Eintrag> liste = host.liste(seite);
                if (liste == null) {
                    meldung = text("fehlt");
                } else {
                    eintraege.addAll(liste);
                    if (eintraege.isEmpty()) {
                        meldung = text("leer");
                    }
                }
            } catch (Exception e) {
                eintraege.clear();
                meldung = text("fehler");
            }
        }
    }

    /** Liste neu lesen, etwa nach der Rückkehr aus einer anderen App. */
    public void aktualisiere() {
        lade();
        if (fokus >= eintraege.size()) {
            fokus = Math.max(0, eintraege.size() - 1);
        }
    }

    private void oeffne(String ziel, int neuerFokus) {
        seite = ziel;
        fokus = neuerFokus;
        lade();
    }

    private void waehle() {
        if (fokus < 0 || fokus >= eintraege.size()) {
            return;
        }
        Eintrag e = eintraege.get(fokus);
        if ("start".equals(seite)) {
            merker = fokus;
            oeffne(e.id, 0);
        } else if ("einstellungen".equals(seite)) {
            if ("sprache".equals(e.id)) {
                sprache = Texte.SPRACHEN[(index(sprache) + 1) % Texte.SPRACHEN.length];
            } else if ("schrift".equals(e.id)) {
                gross = !gross;
            } else {
                return; // systemart, impressum und datenschutz sind Auskünfte, keine Schaltflächen
            }
            lade();
        } else {
            try {
                host.starte(seite, e);
            } catch (Exception fehler) {
                meldung = text("fehler");
            }
        }
    }

    private void zurueck() {
        if (!"start".equals(seite)) {
            oeffne("start", merker);
            return;
        }
        try {
            host.beende();
        } catch (Exception fehler) {
            meldung = text("fehler");
        }
    }

    private void bewege(String taste) {
        int schritt;
        if ("links".equals(taste)) {
            schritt = -1;
        } else if ("rechts".equals(taste)) {
            schritt = 1;
        } else if ("hoch".equals(taste)) {
            schritt = -Texte.SPALTEN;
        } else if ("runter".equals(taste)) {
            schritt = Texte.SPALTEN;
        } else if ("seite_vor".equals(taste) || "seite_zurueck".equals(taste)) {
            blaettere("seite_vor".equals(taste) ? 1 : -1);
            return;
        } else {
            return;
        }
        int n = eintraege.size();
        int ziel = fokus + schritt;
        if (ziel >= 0 && ziel < n) {
            fokus = ziel;
        } else if ("runter".equals(taste) && n > 0 && fokus / Texte.SPALTEN < (n - 1) / Texte.SPALTEN) {
            fokus = n - 1;
        }
    }

    /** Programmtasten blättern um ein Blatt, die Stelle im Blatt bleibt. */
    private void blaettere(int richtung) {
        int n = eintraege.size();
        int je = Texte.SPALTEN * Texte.SPALTEN;
        int blatt = fokus / je + richtung;
        if (n == 0 || blatt < 0 || blatt > (n - 1) / je) {
            return;
        }
        fokus = Math.min(n - 1, blatt * je + fokus % je);
    }

    public void druecke(String taste) {
        if ("ok".equals(taste)) {
            waehle();
        } else if ("zurueck".equals(taste)) {
            zurueck();
        } else {
            bewege(taste);
        }
    }

    public void fokussiere(int i) {
        if (i >= 0 && i < eintraege.size()) {
            fokus = i;
        }
    }
}
