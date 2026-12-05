/* Programmfuehrer: Ereignisse aus der EIT (jetzt/danach und Zeitplan), Zeitbezug aus der TDT des Senders. */
#include <string.h>
#include "tvs_empfang.h"

void tvs_epg_leer(tvs_epg_t *g) { g->n = 0; g->zeit_strom = 0; g->zeit_lokal_ms = 0; }

static int gehoert(const tvs_epg_ereignis_t *e, const tvs_sender_t *s)
{
    return e->onid == s->onid && e->tsid == s->tsid && e->sid == s->sid;
}

void tvs_epg_neu(tvs_epg_t *g, const tvs_epg_ereignis_t *e)
{
    for(int i = 0; i < g->n; i++) {
        tvs_epg_ereignis_t *a = &g->e[i];
        if(a->onid == e->onid && a->tsid == e->tsid && a->sid == e->sid &&
           (a->ereignis == e->ereignis || a->beginn == e->beginn)) {
            *a = *e;
            return;
        }
    }
    if(g->n < TVS_EPG_MAX) { g->e[g->n++] = *e; return; }
    /* voll: das am fruehesten endende Ereignis ersetzen */
    int alt = 0;
    for(int i = 1; i < g->n; i++)
        if(g->e[i].beginn + g->e[i].dauer < g->e[alt].beginn + g->e[alt].dauer) alt = i;
    g->e[alt] = *e;
}

const tvs_epg_ereignis_t *tvs_epg_jetzt(const tvs_epg_t *g, const tvs_sender_t *s, long long t)
{
    for(int i = 0; i < g->n; i++) {
        const tvs_epg_ereignis_t *e = &g->e[i];
        if(gehoert(e, s) && e->beginn <= t && t < e->beginn + e->dauer) return e;
    }
    return NULL;
}

const tvs_epg_ereignis_t *tvs_epg_danach(const tvs_epg_t *g, const tvs_sender_t *s, long long t)
{
    const tvs_epg_ereignis_t *jetzt = tvs_epg_jetzt(g, s, t), *best = NULL;
    long long ab = jetzt ? jetzt->beginn + jetzt->dauer : t;
    for(int i = 0; i < g->n; i++) {
        const tvs_epg_ereignis_t *e = &g->e[i];
        if(gehoert(e, s) && e->beginn >= ab && (!best || e->beginn < best->beginn)) best = e;
    }
    return best;
}

int tvs_epg_liste(const tvs_epg_t *g, const tvs_sender_t *s, long long ab, const tvs_epg_ereignis_t **z, int max)
{
    /* Einfuegesortierung nach Beginn; sind es mehr als max, bleiben die fruehesten */
    int k = 0;
    if(max <= 0) return 0;
    for(int i = 0; i < g->n; i++) {
        const tvs_epg_ereignis_t *e = &g->e[i];
        if(!gehoert(e, s) || e->beginn + e->dauer <= ab) continue;
        if(k == max && e->beginn >= z[max - 1]->beginn) continue;
        int p = k < max ? k++ : max - 1;
        while(p > 0 && z[p - 1]->beginn > e->beginn) { z[p] = z[p - 1]; p--; }
        z[p] = e;
    }
    return k;
}
