#ifndef TVS_APP_H
#define TVS_APP_H

#include "../hal/tvs_hal.h"

#ifndef TVS_VERSION
#define TVS_VERSION "0.0.0"
#endif

/* Protokoll: jede Zeile "TVS:<ereignis> <json>" geht auf die Konsole und in <daten>/protokoll/oberflaeche.log. */
void tvs_protokoll_start(const tvs_speicher_t *speicher);
void tvs_ereignis(const char *name, const char *json_format, ...) __attribute__((format(printf, 2, 3)));
/* Maskiert einen Text fuer JSON. Nutzt einen von vier umlaufenden Puffern. */
const char *tvs_json(const char *text);
unsigned long tvs_uptime_ms(void);
/* Stillstandsmelder (main.c): Taetigkeit der Hauptschleife und laufende Wiedergabe fuer die Fehlersuche.
 * art und name muessen dauerhaft gueltig sein (statische Texte); NULL = keine besondere Taetigkeit. */
void tvs_taetigkeit(const char *art, const char *name);
int tvs_eingriff_hat(const char *liste, const char *name);
/* Lebenszeichen fuer den Watchdog (main.c), hoechstens einmal je Sekunde wirksam. */
void tvs_puls(void);
void tvs_stillstand_wiedergabe(const tvs_video_t *v, tvs_wiedergabe_t *w);
long tvs_rss_kb(void);

/* Texte */
typedef enum { TVS_SPRACHE_DE, TVS_SPRACHE_EN, TVS_SPRACHE_ANZAHL } tvs_sprache_t;
const char *tx(const char *schluessel);
void tvs_texte_sprache(tvs_sprache_t s);
const char *tvs_sprache_kuerzel(tvs_sprache_t s);
const char *tvs_sprache_name(tvs_sprache_t s);
tvs_sprache_t tvs_sprache_aus_kuerzel(const char *k);

/* Einstellungen: versionierte Datei mit Pruefsumme, atomar geschrieben, vorige gueltige Fassung als Sicherung. */
#define TVS_DARSTELLUNG_AUTO (-1)
typedef struct {
    tvs_sprache_t sprache;
    int schrift_gross;
    int lautstaerke;
    int darstellung;                    /* TVS_DARSTELLUNG_AUTO oder feste Stufe 0..3 */
    int gemessen;                       /* zuletzt gemessene Stufe 0..3, -1 = noch nicht gemessen */
    int gemessen_p95;                   /* ms, Taste bis Bild bei der Messung */
    tvs_netzkonfig_t netz;
} tvs_einstellungen_t;

typedef enum {
    TVS_EINST_DATEI = 0,                /* Hauptdatei gueltig */
    TVS_EINST_KEINE = 1,                /* keine Datei, Vorgaben */
    TVS_EINST_SICHERUNG = 2,            /* Hauptdatei fehlerhaft, Sicherung gueltig */
    TVS_EINST_FORMAT1 = 3,              /* Datei aus 0.7.0 ohne Pruefsumme, uebernommen */
    TVS_EINST_FEHLER = -1,              /* Datei und Sicherung fehlerhaft, Vorgaben */
} tvs_einst_quelle_t;

void tvs_einstellungen_vorgabe(tvs_einstellungen_t *e);
tvs_einst_quelle_t tvs_einstellungen_lade(const tvs_speicher_t *s, tvs_einstellungen_t *e);
int tvs_einstellungen_speichere(const tvs_speicher_t *s, const tvs_einstellungen_t *e);
void tvs_einstellungen_json(const tvs_einstellungen_t *e, char *ziel, size_t n);
const char *tvs_einstellungen_quelle(tvs_einst_quelle_t q);
/* Text in Werte; 0 = gueltig (Pruefsumme, Format, alle Werte). Fuer Laden und Einheitstests. */
int tvs_einstellungen_lies_text(const char *text, tvs_einstellungen_t *e, int *format);
void tvs_einstellungen_text(const tvs_einstellungen_t *e, char *ziel, size_t n);
/* Testeingriff: naechstes Speichern bricht nach halbem Schreiben ab (simuliert Stromausfall). */
void tvs_einstellungen_testabbruch(int an);
int tvs_ipv4_gueltig(const char *s);
extern const char *const TVS_DARSTELLUNG_NAMEN[4];

/* Oberflaeche */
void tvs_oberflaeche_start(tvs_hal_t *hal, tvs_einstellungen_t *e);
void tvs_oberflaeche_taste(tvs_taste_t t);
void tvs_oberflaeche_takt(void);

#endif
