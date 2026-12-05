/* Host-Einheitstest der Installer-Abgleichlogik (os/oberflaeche/app/installer_logik.c), ohne LVGL/Hardware.
 * Gebaut mit dem Compiler des Bauhosts in einheit.sh. TAP-artige Ausgabe, Exitcode != 0 bei Fehler. */
#include <stdio.h>
#include <string.h>
#include "app/installer_logik.h"

static int n, fehler;
#define PRUEFE(bed, name) do { \
    n++; \
    if(bed) printf("ok %d - %s\n", n, name); \
    else { printf("not ok %d - %s\n", n, name); fehler = 1; } \
} while(0)

/* Zwei Geräte: eines ungeprüft (wie echte DB-Einträge), eines künstlich "installierbar" nur zum Prüfen
 * der Realgeräte-Sperre. Kein echtes Gerät der Datenbank ist installierbar. */
static const char TABELLE[] =
    "schema\t1\n"
    "version\t9.9.9\n"
    "profil_flash\t248912192\n"
    "profil_ram\t121000000\n"
    "profil_titel\tTestprofil\n"
    "sperre_unbekannt\tUnbekanntes Gerät: keine nachgewiesene Kompatibilität. Installation gesperrt.\n"
    "geraet\tpruef-ungeprueft\tungeprueft\t0\tschutz_ungeprueft\tUngeprüft\tMediaTek MT1234\tMODELL-A,MODELL-B\tUngeprüft. Kein Nachweis eines Installationsweges.\n"
    "geraet\tpruef-frei\tkompatibel\t1\tusb_start_nachgewiesen\tTechnisch nachgewiesen kompatibel\tSoC-XY\tFREI-1\t\n";

int main(void)
{
    tvs_kompat_t k;
    char grund[200];

    PRUEFE(tvs_kompat_lies(&k, TABELLE) == 0, "Tabelle gelesen");
    PRUEFE(k.schema == 1, "schema erkannt");
    PRUEFE(k.anzahl == 2, "zwei Geräte eingelesen");
    PRUEFE(k.profil_flash == 248912192LL, "Flash-Bedarf übernommen");
    PRUEFE(k.profil_ram == 121000000LL, "RAM-Bedarf übernommen");
    PRUEFE(strstr(k.sperre_unbekannt, "gesperrt") != NULL, "Sperrtext für Unbekannte vorhanden");

    int iu = tvs_kompat_finde(&k, "MODELL-B", "");
    PRUEFE(iu >= 0 && strcmp(k.geraete[iu].id, "pruef-ungeprueft") == 0, "Fund per Modellnummer (exakt)");
    PRUEFE(tvs_kompat_finde(&k, "modell-a", "") == iu, "Modellnummer groß/klein egal");
    PRUEFE(tvs_kompat_finde(&k, "UNBEKANNT-99", "") < 0, "unbekannte Modellnummer: kein Fund");
    PRUEFE(tvs_kompat_finde(&k, "", "MT1234") == iu, "Fund per SoC-Teilzeichenkette");

    int ifrei = tvs_kompat_finde(&k, "FREI-1", "");
    PRUEFE(ifrei >= 0 && k.geraete[ifrei].installierbar == 1, "künstliches freigegebenes Gerät gefunden");

    /* Entscheidungen bei realer Hardware (testumgebung = 0) */
    tvs_inst_entscheidung_t e;
    e = tvs_kompat_installentscheidung(&k, -1, 0, grund, sizeof(grund));
    PRUEFE(e == TVS_INST_GESPERRT_UNBEKANNT && strcmp(grund, k.sperre_unbekannt) == 0, "Unbekannt: gesperrt mit Unbekannt-Text");

    e = tvs_kompat_installentscheidung(&k, iu, 0, grund, sizeof(grund));
    PRUEFE(e == TVS_INST_GESPERRT_EINSTUFUNG && strstr(grund, "Kein Nachweis") != NULL, "Ungeprüft: gesperrt mit Sperrgrund");

    e = tvs_kompat_installentscheidung(&k, ifrei, 0, grund, sizeof(grund));
    PRUEFE(e == TVS_INST_GESPERRT_REAL, "Freigegeben, aber reale Hardware bleibt gesperrt");

    /* Nur Emulator/Testumgebung erlaubt die Simulation */
    e = tvs_kompat_installentscheidung(&k, iu, 1, grund, sizeof(grund));
    PRUEFE(e == TVS_INST_ERLAUBT_TEST, "Testumgebung: Simulation erlaubt");

    printf("1..%d\n", n);
    return fehler;
}
