/* Siehe installer_logik.h. Keine LVGL-, keine Hardwareabhängigkeit: nur Textauswertung und Entscheidung. */
#include "installer_logik.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static void kopiere(char *ziel, size_t n, const char *von)
{
    if(n == 0) return;
    size_t len = strlen(von);
    if(len >= n) len = n - 1;
    memcpy(ziel, von, len);
    ziel[len] = 0;
}

/* Groß-/Kleinschreibung unerheblich: eigene Umsetzung statt strcasestr (nicht überall verfügbar). */
static int gleich_ci(const char *a, size_t alen, const char *b)
{
    if(strlen(b) != alen) return 0;
    for(size_t i = 0; i < alen; i++) {
        int ca = a[i], cb = b[i];
        if(ca >= 'A' && ca <= 'Z') ca += 32;
        if(cb >= 'A' && cb <= 'Z') cb += 32;
        if(ca != cb) return 0;
    }
    return 1;
}

static const char *enthaelt_ci(const char *heu, const char *nadel)
{
    if(!*nadel) return NULL;
    size_t nl = strlen(nadel);
    for(const char *p = heu; *p; p++)
        if(gleich_ci(p, nl, nadel)) return p;
    return NULL;
}

/* Modellnummer exakt in einer komma-getrennten Liste? */
static int modell_in(const char *csv, const char *modell)
{
    if(!modell || !*modell) return 0;
    size_t ml = strlen(modell);
    const char *p = csv;
    for(;;) {
        const char *komma = strchr(p, ',');
        size_t len = komma ? (size_t)(komma - p) : strlen(p);
        if(len == ml && gleich_ci(p, len, modell)) return 1;
        if(!komma) return 0;
        p = komma + 1;
    }
}

int tvs_kompat_lies(tvs_kompat_t *k, const char *text)
{
    memset(k, 0, sizeof(*k));
    if(!text) return -1;
    for(const char *p = text; *p;) {
        const char *nl = strchr(p, '\n');
        size_t len = nl ? (size_t)(nl - p) : strlen(p);
        char zeile[1024];
        if(len >= sizeof(zeile)) len = sizeof(zeile) - 1;
        memcpy(zeile, p, len);
        zeile[len] = 0;
        if(len && zeile[len - 1] == '\r') zeile[len - 1] = 0;

        /* Felder an Tabulatoren trennen (höchstens 9; weitere Tabs blieben im letzten Feld, kommen aber nicht vor). */
        char *f[9];
        int nf = 0;
        f[nf++] = zeile;
        for(char *c = zeile; *c && nf < 9; c++)
            if(*c == '\t') { *c = 0; f[nf++] = c + 1; }

        if(zeile[0]) {
            if(!strcmp(f[0], "schema") && nf >= 2) k->schema = atoi(f[1]);
            else if(!strcmp(f[0], "version") && nf >= 2) kopiere(k->version, sizeof(k->version), f[1]);
            else if(!strcmp(f[0], "profil_flash") && nf >= 2) k->profil_flash = atoll(f[1]);
            else if(!strcmp(f[0], "profil_ram") && nf >= 2) k->profil_ram = atoll(f[1]);
            else if(!strcmp(f[0], "profil_titel") && nf >= 2) kopiere(k->profil_titel, sizeof(k->profil_titel), f[1]);
            else if(!strcmp(f[0], "sperre_unbekannt") && nf >= 2) kopiere(k->sperre_unbekannt, sizeof(k->sperre_unbekannt), f[1]);
            else if(!strcmp(f[0], "geraet") && nf >= 9 && k->anzahl < TVS_KOMPAT_MAX) {
                tvs_kompat_geraet_t *g = &k->geraete[k->anzahl++];
                kopiere(g->id, sizeof(g->id), f[1]);
                kopiere(g->einstufung, sizeof(g->einstufung), f[2]);
                g->installierbar = atoi(f[3]) ? 1 : 0;
                kopiere(g->boot, sizeof(g->boot), f[4]);
                kopiere(g->einstufung_text, sizeof(g->einstufung_text), f[5]);
                kopiere(g->soc, sizeof(g->soc), f[6]);
                kopiere(g->modelle, sizeof(g->modelle), f[7]);
                kopiere(g->sperre, sizeof(g->sperre), f[8]);
            }
        }
        if(!nl) break;
        p = nl + 1;
    }
    return 0;
}

int tvs_kompat_finde(const tvs_kompat_t *k, const char *modell, const char *soc)
{
    for(int i = 0; i < k->anzahl; i++)
        if(modell_in(k->geraete[i].modelle, modell)) return i;
    if(soc && strlen(soc) >= 4)
        for(int i = 0; i < k->anzahl; i++) {
            const char *gs = k->geraete[i].soc;
            if(gs[0] && (enthaelt_ci(gs, soc) || enthaelt_ci(soc, gs))) return i;
        }
    return -1;
}

tvs_inst_entscheidung_t tvs_kompat_installentscheidung(const tvs_kompat_t *k, int idx,
                                                       int testumgebung, char *grund, size_t n)
{
    if(testumgebung) {
        snprintf(grund, n, "Testumgebung (Emulator): nur Simulation, kein Nachweis an echter Hardware.");
        return TVS_INST_ERLAUBT_TEST;
    }
    if(idx < 0 || idx >= k->anzahl) {
        snprintf(grund, n, "%s", k->sperre_unbekannt[0] ? k->sperre_unbekannt : "Unbekanntes Gerät: Installation gesperrt.");
        return TVS_INST_GESPERRT_UNBEKANNT;
    }
    if(!k->geraete[idx].installierbar) {
        const tvs_kompat_geraet_t *g = &k->geraete[idx];
        snprintf(grund, n, "%s", g->sperre[0] ? g->sperre : g->einstufung_text);
        return TVS_INST_GESPERRT_EINSTUFUNG;
    }
    snprintf(grund, n, "Reale Hardware ist gesperrt, bis eine separate Freigabe vorliegt.");
    return TVS_INST_GESPERRT_REAL;
}
