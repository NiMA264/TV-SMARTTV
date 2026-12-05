/* Abgleich- und Entscheidungslogik des USB-Installationsmenüs, bewusst OHNE LVGL und ohne Hardwarezugriff.
 *
 * Diese Einheit liest die vom Projekt erzeugte Kompatibilitätstabelle (flaches, tabulatorgetrenntes Format aus
 * src/nachruestung/export.js) und entscheidet, ob auf einem erkannten Gerät installiert werden darf. Die
 * Bewertung selbst stammt aus der JS-Datenbank (eine Quelle der Wahrheit); hier wird nichts nachgebaut außer
 * dem Abgleich erkannte Hardware gegen Tabelle. So ist die Logik auf dem Bauhost eigenständig testbar
 * (os/oberflaeche/test/installer_test.c), unabhängig von der grafischen Oberfläche.
 */
#ifndef TVS_INSTALLER_LOGIK_H
#define TVS_INSTALLER_LOGIK_H

#include <stddef.h>

#define TVS_KOMPAT_MAX 32

typedef struct {
    char id[48];
    char einstufung[16];        /* kompatibel | ungeprueft | ungeeignet */
    char einstufung_text[64];
    int installierbar;          /* echte Freigabe (A+B+C). Für reale Geräte derzeit nie. */
    char boot[32];              /* Bootstand-Schlüssel */
    char soc[96];
    char modelle[512];          /* komma-getrennt */
    char sperre[200];           /* sichtbarer Sperrgrund */
} tvs_kompat_geraet_t;

typedef struct {
    int schema;
    char version[16];
    long long profil_flash;     /* Bytes */
    long long profil_ram;       /* Bytes */
    char profil_titel[96];
    char sperre_unbekannt[200];
    tvs_kompat_geraet_t geraete[TVS_KOMPAT_MAX];
    int anzahl;
} tvs_kompat_t;

/* Flaches Format aus `text` einlesen. `text` wird nicht verändert. Liefert 0, auch wenn die Tabelle leer ist. */
int tvs_kompat_lies(tvs_kompat_t *k, const char *text);

/* Gerät anhand exakter Modellnummer, sonst anhand des SoC (Teilzeichenkette, groß/klein egal) finden.
 * Liefert den Index in k->geraete oder -1, wenn nichts passt. */
int tvs_kompat_finde(const tvs_kompat_t *k, const char *modell, const char *soc);

typedef enum {
    TVS_INST_GESPERRT_UNBEKANNT = 0,  /* Gerät nicht in der Datenbank */
    TVS_INST_GESPERRT_EINSTUFUNG,     /* bekannt, aber keine Freigabe (ungeprüft/ungeeignet) */
    TVS_INST_GESPERRT_REAL,           /* selbst mit Freigabe bleibt reale Hardware gesperrt */
    TVS_INST_ERLAUBT_TEST             /* nur Emulator/Testumgebung: Simulation, kein echter Nachweis */
} tvs_inst_entscheidung_t;

/* Installationsentscheidung. `testumgebung` ist 1 nur im Emulatorprofil (eigener Profilschlüssel, den reale
 * Medien nie tragen). Reale Geräte sind immer gesperrt. `grund` erhält den anzeigbaren Text. */
tvs_inst_entscheidung_t tvs_kompat_installentscheidung(const tvs_kompat_t *k, int idx,
                                                       int testumgebung, char *grund, size_t n);

#endif
