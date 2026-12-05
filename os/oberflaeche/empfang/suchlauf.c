/* Sendersuchlauf: automatisch (Frequenzplan), manuell (eine Abstimmung) und Netzsuche (Transponder aus der NIT).
 * Unabhaengig vom Adapter: dieselbe Logik laeuft gegen die simulierte Anlage und gegen Linux-DVB. */
#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include "tvs_empfang.h"

#define PID_PAT 0x00
#define PID_NIT 0x10
#define PID_SDT 0x11
#define PID_EIT 0x12
#define PID_TDT 0x14

unsigned long tvs_empfang_ms(void)
{
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return (unsigned long)t.tv_sec * 1000ul + (unsigned long)(t.tv_nsec / 1000000);
}
#define jetzt_ms tvs_empfang_ms

long long tvs_epg_uhr(const tvs_epg_t *g)
{
    if(g && g->zeit_strom > 0) return g->zeit_strom + (long long)((tvs_empfang_ms() - g->zeit_lokal_ms) / 1000);
    return (long long)time(NULL);
}

/* ---------- Frequenzplaene ---------- */
static int dazu(tvs_abstimmung_t *z, int max, int k, tvs_system_t s, uint32_t f, uint32_t sr, uint32_t bb)
{
    if(k >= max) return k;
    memset(&z[k], 0, sizeof(z[k]));
    z[k].system = s;
    z[k].frequenz_khz = f;
    z[k].symbolrate = sr;
    z[k].bandbreite_hz = bb;
    z[k].modulation = TVS_MOD_AUTO;
    z[k].plp = -1;
    return k + 1;
}

int tvs_suchlauf_plan(tvs_weg_t w, unsigned systeme, tvs_abstimmung_t *z, int max)
{
    int k = 0;
    if(w == TVS_WEG_ANTENNE) {
        /* Europa: VHF Band III Kanal 5..12 (7 MHz), UHF Kanal 21..69 (8 MHz). Je Frequenz zuerst DVB-T2, dann DVB-T. */
        for(int pass = 0; pass < 2; pass++) {
            int von = pass ? 21 : 5, bis = pass ? 69 : 12;
            for(int ch = von; ch <= bis; ch++) {
                uint32_t f = pass ? 474000u + 8000u * (uint32_t)(ch - 21) : 177500u + 7000u * (uint32_t)(ch - 5);
                uint32_t bb = pass ? 8000000u : 7000000u;
                if(systeme & TVS_SYS_BIT(TVS_SYS_DVBT2)) k = dazu(z, max, k, TVS_SYS_DVBT2, f, 0, bb);
                if(systeme & TVS_SYS_BIT(TVS_SYS_DVBT)) k = dazu(z, max, k, TVS_SYS_DVBT, f, 0, bb);
            }
        }
    } else if(w == TVS_WEG_KABEL && (systeme & TVS_SYS_BIT(TVS_SYS_DVBC))) {
        /* 114..858 MHz im 8-MHz-Raster, die beiden ueblichen Symbolraten, Modulation automatisch */
        for(uint32_t f = 114000; f <= 858000; f += 8000) {
            k = dazu(z, max, k, TVS_SYS_DVBC, f, 6900000, 0);
            k = dazu(z, max, k, TVS_SYS_DVBC, f, 6875000, 0);
        }
    }
    /* Satellit: ohne Blindsuche (nicht Teil der Linux-DVB-API) nur Netzsuche ab einem Starttransponder.
     * DAB: keine Treiberschnittstelle umgesetzt, daher kein Plan. */
    return k;
}

/* ---------- Sektionen vollstaendig einsammeln ---------- */
typedef struct { uint8_t tid; uint16_t ext; uint8_t nr; uint8_t ver; } schluessel_t;
#define MAX_SCHLUESSEL 768
typedef struct {
    schluessel_t k[MAX_SCHLUESSEL];
    int n;
    struct { uint8_t tid; uint16_t ext; uint8_t letzte; uint16_t gesehen; } teil[256];
    int teile;
} sammlung_t;

/* Liefert 1, wenn die Sektion neu ist. */
static int merke(sammlung_t *s, const uint8_t *sek, int n)
{
    if(n < 8 || !(sek[1] & 0x80)) return 1;
    schluessel_t k = { sek[0], (uint16_t)(sek[3] << 8 | sek[4]), sek[6], (uint8_t)((sek[5] >> 1) & 0x1F) };
    for(int i = 0; i < s->n; i++)
        if(s->k[i].tid == k.tid && s->k[i].ext == k.ext && s->k[i].nr == k.nr && s->k[i].ver == k.ver) return 0;
    if(s->n < MAX_SCHLUESSEL) s->k[s->n++] = k;
    int t = 0;
    for(; t < s->teile; t++) if(s->teil[t].tid == k.tid && s->teil[t].ext == k.ext) break;
    if(t == s->teile && s->teile < 256) {
        s->teil[t].tid = k.tid; s->teil[t].ext = k.ext; s->teil[t].gesehen = 0;
        s->teile++;
    }
    if(t < 256) { s->teil[t].letzte = sek[7]; s->teil[t].gesehen++; }
    return 1;
}

static int vollstaendig(const sammlung_t *s)
{
    if(!s->teile) return 0;
    for(int t = 0; t < s->teile; t++) if(s->teil[t].gesehen < s->teil[t].letzte + 1) return 0;
    return 1;
}

/* Sammelt alle Sektionen einer Tabelle (ext >= 0: nur dieser Teiltabelle). einzeln = 1: fertig, sobald alle
 * Sektionen da sind; sonst erst, wenn eine Sektion wiederkommt (Karussell einmal durchlaufen). Liefert die Zahl
 * der neuen Sektionen, -1 bei Lesefehler. */
static int sammle(const tvs_tuner_adapter_t *ad, tvs_tuner_t *t, int pid, int tid, int maske, int ext, int einzeln,
                  int warte_ms, void (*f)(const uint8_t *, int, void *), void *ctx)
{
    sammlung_t *s = calloc(1, sizeof(*s));
    uint8_t *puf = malloc(4096 + 3);
    if(!s || !puf) { free(s); free(puf); return -1; }
    unsigned long ende = jetzt_ms() + (unsigned long)warte_ms;
    int neu = 0, wiederholt = 0;
    for(;;) {
        long rest = (long)(ende - jetzt_ms());
        if(rest <= 0) break;
        int n = ad->sektion(t, pid, tid, maske, puf, 4096 + 3, (int)rest);
        if(n < 0) { neu = neu ? neu : -1; break; }
        if(n == 0) break;
        if(ext >= 0 && n >= 5 && (puf[3] << 8 | puf[4]) != ext) continue;
        if(merke(s, puf, n)) {
            neu++;
            if(f) f(puf, n, ctx);
        } else {
            wiederholt++;
        }
        if(vollstaendig(s) && (einzeln || wiederholt)) break;
    }
    free(s);
    free(puf);
    return neu;
}

/* ---------- Ein Transponder ---------- */
typedef struct {
    tvs_pat_eintrag_t pat[256];
    int pat_n;
    uint16_t tsid;
    tvs_sender_t sdt[256];
    int sdt_n;
    tvs_nit_ts_t nit[128];
    int nit_n;
    tvs_lcn_t lcn[512];
    int lcn_n;
    char netzname[64];
    tvs_epg_t *epg;
    tvs_sender_t *pmt_ziel;
    int pmt_ok;
} transponder_t;

static void bei_pat(const uint8_t *s, int n, void *c)
{
    transponder_t *x = c;
    int k = tvs_si_pat(s, n, &x->tsid, x->pat + x->pat_n, 256 - x->pat_n);
    if(k > 0) x->pat_n += k;
}
static void bei_sdt(const uint8_t *s, int n, void *c)
{
    transponder_t *x = c;
    int k = tvs_si_sdt(s, n, x->sdt + x->sdt_n, 256 - x->sdt_n);
    if(k > 0) x->sdt_n += k;
}
static void bei_nit(const uint8_t *s, int n, void *c)
{
    transponder_t *x = c;
    tvs_si_nit(s, n, x->netzname, sizeof(x->netzname), x->nit, &x->nit_n, 128, x->lcn, &x->lcn_n, 512);
}
static void bei_pmt(const uint8_t *s, int n, void *c)
{
    transponder_t *x = c;
    if(tvs_si_pmt(s, n, x->pmt_ziel) == 0) x->pmt_ok = 1;
}
static void bei_eit(const uint8_t *s, int n, void *c)
{
    tvs_epg_t *g = c;
    tvs_epg_ereignis_t e[64];
    int k = tvs_si_eit(s, n, e, 64);
    for(int i = 0; i < k; i++) tvs_epg_neu(g, &e[i]);
}
static void bei_tdt(const uint8_t *s, int n, void *c)
{
    tvs_epg_t *g = c;
    long long z = tvs_si_zeit(s, n);
    if(z > 0) { g->zeit_strom = z; g->zeit_lokal_ms = jetzt_ms(); }
}

static int warte_sperre(const tvs_tuner_adapter_t *ad, tvs_tuner_t *t, int warte_ms, tvs_empfangsstatus_t *st)
{
    unsigned long ende = jetzt_ms() + (unsigned long)warte_ms;
    for(;;) {
        memset(st, 0, sizeof(*st));
        if(ad->status(t, st) == 0 && st->sperre) return 1;
        if((long)(ende - jetzt_ms()) <= 0) return 0;
        usleep(20000);
    }
}

static void lies_epg(const tvs_tuner_adapter_t *ad, tvs_tuner_t *t, tvs_epg_t *g, int warte_ms)
{
    sammle(ad, t, PID_TDT, 0x70, 0xFF, -1, 1, warte_ms, bei_tdt, g);
    sammle(ad, t, PID_EIT, 0x4E, 0xFF, -1, 0, warte_ms, bei_eit, g);
    sammle(ad, t, PID_EIT, 0x50, 0xF0, -1, 0, warte_ms * 3, bei_eit, g);
}

int tvs_empfang_stimme_sender(const tvs_tuner_adapter_t *ad, tvs_tuner_t *t, const tvs_sender_t *s,
                              const tvs_lnb_t *lnb, int warte_ms, tvs_empfangsstatus_t *st, tvs_epg_t *epg)
{
    tvs_auftrag_t a;
    tvs_lnb_t l = lnb ? *lnb : (tvs_lnb_t){ 0 };
    if(lnb) l.diseqc = s->position;
    if(tvs_auftrag_bilde(&s->abstimmung, lnb ? &l : NULL, &a, NULL, 0) != 0) return -1;
    if(ad->stimme(t, &a) != 0) return -1;
    if(!warte_sperre(ad, t, warte_ms, st)) return -1;
    if(epg) lies_epg(ad, t, epg, warte_ms);
    return 0;
}

static int gleiche_abstimmung(const tvs_abstimmung_t *x, const tvs_abstimmung_t *y)
{
    long d = (long)x->frequenz_khz - (long)y->frequenz_khz;
    if(d < 0) d = -d;
    long toleranz = tvs_system_weg(x->system) == TVS_WEG_SATELLIT ? 3000 : 1000;
    return tvs_system_weg(x->system) == tvs_system_weg(y->system) && d <= toleranz &&
           (tvs_system_weg(x->system) != TVS_WEG_SATELLIT || x->polarisation == y->polarisation);
}

int tvs_suchlauf(const tvs_tuner_adapter_t *ad, tvs_tuner_t *t, const tvs_suchauftrag_t *a, tvs_suchstand_t *st,
                 tvs_senderliste_t *ergebnis, tvs_epg_t *epg)
{
    st->laeuft = 1;
    st->tv = st->radio = st->sonst = st->transponder = st->ohne_signal = st->datenfehler = 0;
    st->grund[0] = 0;
    st->netzname[0] = 0;
    unsigned systeme = ad->systeme(t);
    enum { PLAN_MAX = 512 };
    tvs_abstimmung_t *plan = calloc(PLAN_MAX, sizeof(*plan));
    transponder_t *x = calloc(1, sizeof(*x));
    if(!plan || !x) { free(plan); free(x); snprintf(st->grund, sizeof(st->grund), "empfang_speicher"); st->laeuft = 0; return -1; }
    int n = 0;
    tvs_suchart_t art = a->art;
    if(a->weg == TVS_WEG_DAB) {
        snprintf(st->grund, sizeof(st->grund), "empfang_dab_nicht_umgesetzt");
    } else if(art == TVS_SUCHE_AUTOMATISCH && a->weg != TVS_WEG_SATELLIT) {
        n = tvs_suchlauf_plan(a->weg, systeme, plan, PLAN_MAX);
    } else {
        plan[0] = a->manuell;
        n = 1;
        if(art == TVS_SUCHE_AUTOMATISCH) art = TVS_SUCHE_NETZ;   /* Satellit: ab Starttransponder ueber die NIT */
    }
    if(!st->grund[0] && n > 0 && !(systeme & TVS_SYS_BIT(plan[0].system)))
        snprintf(st->grund, sizeof(st->grund), "empfang_system_nicht_vom_tuner");
    if(!st->grund[0] && n == 0) snprintf(st->grund, sizeof(st->grund), "empfang_kein_plan");

    tvs_lnb_t lnb = a->lnb;
    uint32_t gesperrt_khz = 0;
    for(int i = 0; i < n && !st->grund[0]; i++) {
        if(st->abbrechen) { snprintf(st->grund, sizeof(st->grund), "empfang_abgebrochen"); break; }
        st->schritt = i + 1;
        st->schritte = n;
        st->frequenz_khz = plan[i].frequenz_khz;
        st->signal_prozent = -1;
        st->sperre = 0;
        /* Gleiche Frequenz schon eingerastet (anderes System, andere Symbolrate): ueberspringen */
        if(gesperrt_khz && plan[i].frequenz_khz == gesperrt_khz && art == TVS_SUCHE_AUTOMATISCH) continue;
        if(!(systeme & TVS_SYS_BIT(plan[i].system))) continue;
        tvs_auftrag_t auftrag;
        char g[48];
        if(tvs_auftrag_bilde(&plan[i], &lnb, &auftrag, g, sizeof(g)) != 0) {
            if(art == TVS_SUCHE_MANUELL || i == 0) tvs_kopiere(st->grund, sizeof(st->grund), g);
            continue;
        }
        tvs_empfangsstatus_t es = { 0, -1, -1, -1, -1 };
        if(ad->stimme(t, &auftrag) != 0 || !warte_sperre(ad, t, a->warte_sperre_ms, &es)) {
            st->signal_prozent = es.signal_prozent;
            st->ohne_signal++;
            continue;
        }
        st->sperre = 1;
        st->signal_prozent = es.signal_prozent;
        gesperrt_khz = plan[i].frequenz_khz;

        memset(x, 0, sizeof(*x));
        int w = a->warte_tabelle_ms;
        sammle(ad, t, PID_PAT, 0x00, 0xFF, -1, 1, w, bei_pat, x);
        sammle(ad, t, PID_SDT, 0x42, 0xFF, -1, 1, w, bei_sdt, x);
        sammle(ad, t, PID_NIT, 0x40, 0xFF, -1, 1, w, bei_nit, x);
        if(!x->pat_n || !x->sdt_n) {
            st->datenfehler++;
            continue;
        }
        st->transponder++;
        if(x->netzname[0]) tvs_kopiere(st->netzname, sizeof(st->netzname), x->netzname);
        for(int k = 0; k < x->sdt_n; k++) {
            tvs_sender_t *s = &x->sdt[k];
            if(s->art == TVS_DIENST_SONST) { st->sonst++; continue; }
            int pmt = -1;
            for(int p = 0; p < x->pat_n; p++) if(x->pat[p].sid == s->sid) pmt = x->pat[p].pmt_pid;
            if(pmt < 0) continue;       /* in der SDT, aber nicht ausgestrahlt */
            s->pmt_pid = pmt;
            x->pmt_ziel = s;
            x->pmt_ok = 0;
            sammle(ad, t, pmt, 0x02, 0xFF, s->sid, 1, w, bei_pmt, x);
            if(!x->pmt_ok) { st->datenfehler++; continue; }
            s->abstimmung = plan[i];
            s->position = tvs_system_weg(plan[i].system) == TVS_WEG_SATELLIT ? lnb.diseqc : -1;
            for(int c = 0; c < x->lcn_n; c++)
                if(x->lcn[c].sid == s->sid && x->lcn[c].tsid == s->tsid && x->lcn[c].onid == s->onid) s->lcn = x->lcn[c].lcn;
            if(tvs_liste_neu(ergebnis, s) < 0) { snprintf(st->grund, sizeof(st->grund), "empfang_liste_voll"); break; }
            if(s->art == TVS_DIENST_TV) st->tv++; else st->radio++;
        }
        if(epg && a->mit_epg) lies_epg(ad, t, epg, w);
        /* Netzsuche: weitere Transponder desselben Empfangswegs aus der NIT in den Plan */
        if(art == TVS_SUCHE_NETZ) {
            for(int k = 0; k < x->nit_n; k++) {
                tvs_nit_ts_t *e = &x->nit[k];
                if(!e->gueltig || tvs_system_weg(e->abstimmung.system) != a->weg) continue;
                int schon = 0;
                for(int p = 0; p < n; p++) if(gleiche_abstimmung(&plan[p], &e->abstimmung)) schon = 1;
                if(!schon && n < PLAN_MAX) plan[n++] = e->abstimmung;
            }
        }
    }
    free(plan);
    free(x);
    tvs_liste_sortiere(ergebnis);
    st->laeuft = 0;
    return st->grund[0] ? -1 : 0;
}
