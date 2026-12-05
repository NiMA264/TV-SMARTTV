/* Liest das Hardwareprofil: Zeilen schluessel=wert, # leitet Kommentare ein. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "tvs_hal.h"

#define MAX_EINTRAEGE 128

struct tvs_profil {
    int anzahl;
    char *schluessel[MAX_EINTRAEGE];
    char *wert[MAX_EINTRAEGE];
};

static char *trimme(char *s)
{
    while(*s == ' ' || *s == '\t') s++;
    size_t n = strlen(s);
    while(n && (s[n - 1] == ' ' || s[n - 1] == '\t' || s[n - 1] == '\r' || s[n - 1] == '\n')) s[--n] = 0;
    return s;
}

tvs_profil_t *tvs_profil_lade(const char *pfad)
{
    FILE *f = fopen(pfad, "r");
    if(!f) return NULL;
    tvs_profil_t *p = calloc(1, sizeof(*p));
    char zeile[512];
    while(p && fgets(zeile, sizeof(zeile), f)) {
        char *z = trimme(zeile);
        if(!*z || *z == '#') continue;
        char *gleich = strchr(z, '=');
        if(!gleich || p->anzahl >= MAX_EINTRAEGE) continue;
        *gleich = 0;
        p->schluessel[p->anzahl] = strdup(trimme(z));
        p->wert[p->anzahl] = strdup(trimme(gleich + 1));
        p->anzahl++;
    }
    fclose(f);
    return p;
}

const char *tvs_profil_wert(const tvs_profil_t *p, const char *schluessel, const char *vorgabe)
{
    if(p)
        for(int i = 0; i < p->anzahl; i++)
            if(strcmp(p->schluessel[i], schluessel) == 0) return p->wert[i];
    return vorgabe;
}

int tvs_profil_zahl(const tvs_profil_t *p, const char *schluessel, int vorgabe)
{
    const char *w = tvs_profil_wert(p, schluessel, NULL);
    if(!w || !*w) return vorgabe;
    char *ende;
    long v = strtol(w, &ende, 10);
    return *ende ? vorgabe : (int)v;
}

void tvs_profil_je(const tvs_profil_t *p, const char *praefix,
                   void (*f)(const char *schluessel, const char *wert, void *ctx), void *ctx)
{
    size_t n = strlen(praefix);
    if(p)
        for(int i = 0; i < p->anzahl; i++)
            if(strncmp(p->schluessel[i], praefix, n) == 0) f(p->schluessel[i], p->wert[i], ctx);
}

static const char *const TASTEN[TVS_TASTE_ANZAHL] = {
    "keine", "hoch", "runter", "links", "rechts", "ok", "zurueck", "start", "seite_vor", "seite_zurueck", "menue",
    "wiedergabe", "stopp",
};

const char *tvs_taste_name(tvs_taste_t t)
{
    return (t >= 0 && t < TVS_TASTE_ANZAHL) ? TASTEN[t] : "unbekannt";
}

tvs_taste_t tvs_taste_aus_name(const char *name)
{
    for(int i = 1; i < TVS_TASTE_ANZAHL; i++)
        if(strcmp(TASTEN[i], name) == 0) return (tvs_taste_t)i;
    return TVS_TASTE_KEINE;
}
