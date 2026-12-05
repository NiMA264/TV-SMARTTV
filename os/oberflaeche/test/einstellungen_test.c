/* Einheitstests der Einstellungsdatei: Format, Pruefsumme, Sicherung, Rueckfall, Uebernahme aus 0.7.0.
 * Uebersetzung auf dem Bauhost: siehe test/einheit.sh. Ausgabe im TAP-Stil (ok / not ok). */
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "../app/app.h"

/* ---------- Speicher im Arbeitsspeicher ---------- */
#define DATEIEN 8
static struct { char name[64]; char *inhalt; } fs[DATEIEN];

static int f_index(const char *n, int anlegen)
{
    for(int i = 0; i < DATEIEN; i++) if(fs[i].inhalt && !strcmp(fs[i].name, n)) return i;
    if(!anlegen) return -1;
    for(int i = 0; i < DATEIEN; i++) if(!fs[i].inhalt) { snprintf(fs[i].name, sizeof(fs[i].name), "%s", n); return i; }
    return -1;
}
static int f_schreibe(const char *n, const char *t) { int i = f_index(n, 1); free(fs[i].inhalt); fs[i].inhalt = strdup(t); return 0; }
static char *f_lies(const char *n) { int i = f_index(n, 0); return i < 0 ? NULL : strdup(fs[i].inhalt); }
static int f_entferne(const char *n) { int i = f_index(n, 0); if(i >= 0) { free(fs[i].inhalt); fs[i].inhalt = NULL; } return 0; }
static const char *f_pfad(void) { return "/tmp"; }
static int f_bestaendig(void) { return 1; }
static void f_leeren(void) { for(int i = 0; i < DATEIEN; i++) { free(fs[i].inhalt); fs[i].inhalt = NULL; } }
static const tvs_speicher_t SP = { "test", NULL, f_pfad, f_bestaendig, f_schreibe, f_lies, f_entferne, NULL };

void tvs_ereignis(const char *name, const char *f, ...) { (void)name; (void)f; }
const char *tvs_json(const char *t) { return t; }

static int nr, fehler;
static void pruefe(int ok, const char *name)
{
    nr++;
    printf("%s %d - %s\n", ok ? "ok" : "not ok", nr, name);
    if(!ok) fehler++;
}

static void beispiel(tvs_einstellungen_t *e)
{
    tvs_einstellungen_vorgabe(e);
    e->sprache = TVS_SPRACHE_EN;
    e->schrift_gross = 1;
    e->lautstaerke = 40;
    e->darstellung = 2;
    e->gemessen = 1;
    e->gemessen_p95 = 87;
    e->netz.statisch = 1;
    snprintf(e->netz.ipv4, 16, "10.0.2.50");
    e->netz.praefix = 24;
    snprintf(e->netz.gateway, 16, "10.0.2.2");
    snprintf(e->netz.dns, 16, "10.0.2.3");
}

static int gleich(const tvs_einstellungen_t *a, const tvs_einstellungen_t *b)
{
    return a->sprache == b->sprache && a->schrift_gross == b->schrift_gross && a->lautstaerke == b->lautstaerke &&
           a->darstellung == b->darstellung && a->gemessen == b->gemessen && a->gemessen_p95 == b->gemessen_p95 &&
           a->netz.statisch == b->netz.statisch && !strcmp(a->netz.ipv4, b->netz.ipv4) && a->netz.praefix == b->netz.praefix &&
           !strcmp(a->netz.gateway, b->netz.gateway) && !strcmp(a->netz.dns, b->netz.dns);
}

int main(void)
{
    tvs_einstellungen_t e, v, b;
    char text[1024];
    int format;

    f_leeren();
    pruefe(tvs_einstellungen_lade(&SP, &e) == TVS_EINST_KEINE, "ohne Datei: Vorgaben");
    tvs_einstellungen_vorgabe(&v);
    pruefe(gleich(&e, &v) && e.darstellung == TVS_DARSTELLUNG_AUTO && e.gemessen == -1 && e.lautstaerke == 70, "Vorgabewerte");

    beispiel(&b);
    pruefe(tvs_einstellungen_speichere(&SP, &b) == 0, "speichern");
    pruefe(tvs_einstellungen_lade(&SP, &e) == TVS_EINST_DATEI && gleich(&e, &b), "alle Werte ueberstehen Speichern und Laden");
    char *roh = f_lies("einstellungen.conf");
    pruefe(roh && strstr(roh, "format=2\n") && strstr(roh, "\npruefsumme=") && roh[strlen(roh) - 1] == '\n', "Datei mit Format und Pruefsumme");
    free(roh);
    pruefe(f_lies("einstellungen.alt") == NULL, "erste Speicherung legt keine Sicherung an");

    /* Zweite Fassung: die erste wird Sicherung. */
    tvs_einstellungen_t b2 = b;
    b2.lautstaerke = 90;
    tvs_einstellungen_speichere(&SP, &b2);
    pruefe(tvs_einstellungen_lade(&SP, &e) == TVS_EINST_DATEI && e.lautstaerke == 90, "neue Fassung gilt");
    char *alt = f_lies("einstellungen.alt");
    pruefe(alt && tvs_einstellungen_lies_text(alt, &e, &format) == 0 && e.lautstaerke == 40, "vorige Fassung als Sicherung");
    free(alt);

    /* Ein gekipptes Zeichen: Pruefsumme passt nicht, Sicherung greift. */
    roh = f_lies("einstellungen.conf");
    char *w = strstr(roh, "lautstaerke=90");
    w[12] = '1';
    f_schreibe("einstellungen.conf", roh);
    free(roh);
    pruefe(tvs_einstellungen_lade(&SP, &e) == TVS_EINST_SICHERUNG && e.lautstaerke == 40 && e.netz.statisch == 1,
           "beschaedigte Datei: letzte gueltige Fassung");

    /* Beide beschaedigt: Vorgaben. */
    f_schreibe("einstellungen.alt", "sprache=xx\n");
    pruefe(tvs_einstellungen_lade(&SP, &e) == TVS_EINST_FEHLER && gleich(&e, &v), "Datei und Sicherung beschaedigt: Vorgaben");

    /* Nach dem Rueckfall auf Vorgaben wird eine beschaedigte Datei nicht als Sicherung uebernommen. */
    tvs_einstellungen_speichere(&SP, &v);
    alt = f_lies("einstellungen.alt");
    pruefe(alt && !strcmp(alt, "sprache=xx\n"), "beschaedigte Fassung wird nie zur Sicherung");
    free(alt);

    /* Datei aus 0.7.0 */
    f_leeren();
    f_schreibe("einstellungen.conf", "sprache=en\nschrift=gross\nlautstaerke=60\n");
    pruefe(tvs_einstellungen_lade(&SP, &e) == TVS_EINST_FORMAT1 && e.sprache == TVS_SPRACHE_EN && e.schrift_gross && e.lautstaerke == 60 &&
           e.darstellung == TVS_DARSTELLUNG_AUTO, "Datei aus 0.7.0 wird uebernommen");
    pruefe(tvs_einstellungen_lies_text("sprache=en\ndarstellung=glas\n", &e, &format) != 0, "Format 1 mit neuem Schluessel gilt als fehlerhaft");
    pruefe(tvs_einstellungen_lies_text("sprache=en\nlautstaerke=101\n", &e, &format) != 0, "Format 1 mit Wert ausserhalb des Bereichs");

    /* Inhaltliche Pruefungen im Format 2 */
    beispiel(&b);
    tvs_einstellungen_text(&b, text, sizeof(text));
    pruefe(tvs_einstellungen_lies_text(text, &e, &format) == 0 && format == 2 && gleich(&e, &b), "Text hin und zurueck");
    char halb[1024];
    snprintf(halb, strlen(text) / 2 + 1, "%s", text);
    pruefe(tvs_einstellungen_lies_text(halb, &e, &format) != 0 && gleich(&e, &v), "halb geschriebene Datei gilt als fehlerhaft");
    pruefe(tvs_einstellungen_lies_text("", &e, &format) != 0, "leere Datei gilt als fehlerhaft");

    /* Eigene Pruefsumme ueber geaenderten Inhalt: Bereichs- und Formatpruefung greifen trotzdem. */
    struct { const char *ersetze, *durch, *name; int gueltig; } F[] = {
        { "lautstaerke=40", "lautstaerke=140", "Lautstaerke ueber 100", 0 },
        { "darstellung=milchglas", "darstellung=funkeln", "unbekannte Darstellung", 0 },
        { "netz.adresse=10.0.2.50", "netz.adresse=10.0.2.500", "ungueltige IPv4-Adresse", 0 },
        { "netz.adresse=10.0.2.50", "netz.adresse=", "statisch ohne Adresse", 0 },
        { "format=2", "format=3", "unbekanntes Format", 0 },
        { "lautstaerke=40", "lautstaerke=40\nkuenftig=1", "unbekannter Schluessel einer neueren Fassung wird ueberlesen", 1 },
    };
    for(size_t i = 0; i < sizeof(F) / sizeof(F[0]); i++) {
        char t[1024], neu[1100];
        tvs_einstellungen_text(&b, t, sizeof(t));
        *strstr(t, "pruefsumme=") = 0;
        char *s = strstr(t, F[i].ersetze);
        snprintf(neu, sizeof(neu), "%.*s%s%s", (int)(s - t), t, F[i].durch, s + strlen(F[i].ersetze));
        /* Pruefsumme neu berechnen wie das Programm */
        unsigned long c = 0xFFFFFFFFUL;
        for(size_t k = 0; neu[k]; k++) { c ^= (unsigned char)neu[k]; for(int j = 0; j < 8; j++) c = (c >> 1) ^ (0xEDB88320UL & (0UL - (c & 1))); }
        size_t l = strlen(neu);
        snprintf(neu + l, sizeof(neu) - l, "pruefsumme=%08lx\n", c ^ 0xFFFFFFFFUL);
        int r = tvs_einstellungen_lies_text(neu, &e, &format);
        pruefe(F[i].gueltig ? r == 0 : (r != 0 && gleich(&e, &v)), F[i].name);
    }
    tvs_einstellungen_text(&b, text, sizeof(text));
    strcat(text, "sprache=de\n");
    pruefe(tvs_einstellungen_lies_text(text, &e, &format) != 0, "Zeilen nach der Pruefsumme gelten als fehlerhaft");

    pruefe(tvs_ipv4_gueltig("192.168.1.10") && tvs_ipv4_gueltig("0.0.0.0") && !tvs_ipv4_gueltig("256.1.1.1") && !tvs_ipv4_gueltig("1.2.3") &&
           !tvs_ipv4_gueltig("1.2.3.4.5") && !tvs_ipv4_gueltig("1..2.3") && !tvs_ipv4_gueltig("1.2.3.") && !tvs_ipv4_gueltig("a.b.c.d") &&
           !tvs_ipv4_gueltig("1234.1.1.1"), "IPv4-Pruefung");

    printf("1..%d\n# %d Pruefungen, %d fehlgeschlagen\n", nr, nr, fehler);
    f_leeren();
    return fehler ? 1 : 0;
}
