/* Simulierte Empfangsanlage: Transponder als TS-Dateien mit SI-Tabellen (reproduzierbar erzeugt von
 * medien/erzeuge-dvb.py), beschrieben in <ort>/anlage.conf. Die Anlage wertet den Abstimmauftrag aus wie eine echte:
 * DiSEqC-Befehl waehlt den Eingang, Spannung die Polarisation, 22-kHz-Ton das Band, ZF + LOF ergibt den Transponder.
 * Falsche Auftraege rasten nicht ein. Bild und Ton enthalten die Testdaten nicht (strom() = NULL).
 *
 * anlage.conf:
 *   name <Text>
 *   systeme dvbs dvbs2 dvbc dvbt dvbt2          (was der simulierte Tuner kann)
 *   lnb <lof_tief_khz> <lof_hoch_khz> <umschalt_khz>
 *   tp <system> <frequenz_khz> <pol|-> <eingang|-> <symbolrate> <modulation> <bandbreite_hz> <plp> <signal_%> <snr_0,1dB> <datei>
 */
#define _DEFAULT_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "tvs_empfang.h"

#define MAX_TP 64
#define MAX_PIDS 48
#define MAX_WARTEND 16

typedef struct {
    tvs_system_t system;
    uint32_t frequenz_khz, symbolrate, bandbreite_hz;
    char pol;
    int eingang;                        /* -1 = ohne DiSEqC erreichbar */
    tvs_modulation_t modulation;
    int plp, signal, snr;
    char datei[96];
} tp_t;

typedef struct {
    int pid;
    long zeiger;                        /* naechstes Paket */
    tvs_sektionssammler_t s;
    uint8_t *wartend[MAX_WARTEND];
    int laenge[MAX_WARTEND];
    int w_n, w_pos;
} pidzustand_t;

struct tvs_tuner {
    char ort[192];
    char name[64];
    unsigned systeme;
    uint32_t lof_tief, lof_hoch, umschalt;
    tp_t tp[MAX_TP];
    int tp_n;
    int aktiv;                          /* Index des eingerasteten Transponders, -1 = keiner */
    uint8_t *ts;
    long pakete;
    pidzustand_t pids[MAX_PIDS];
    int pids_n;
    long crc_fehler;
    char letzter[128];                  /* letzter Auftrag als Text (Pruefungen) */
};

static void pids_frei(tvs_tuner_t *t)
{
    for(int i = 0; i < t->pids_n; i++)
        for(int k = 0; k < t->pids[i].w_n; k++) free(t->pids[i].wartend[k]);
    t->pids_n = 0;
}

static tvs_tuner_t *oeffne(const char *ort, char *grund, size_t n)
{
    char pfad[256];
    snprintf(pfad, sizeof(pfad), "%s/anlage.conf", ort);
    FILE *f = fopen(pfad, "r");
    if(!f) { snprintf(grund, n, "empfang_testanlage_fehlt"); return NULL; }
    tvs_tuner_t *t = calloc(1, sizeof(*t));
    if(!t) { fclose(f); snprintf(grund, n, "empfang_speicher"); return NULL; }
    tvs_kopiere(t->ort, sizeof(t->ort), ort);
    snprintf(t->name, sizeof(t->name), "Testanlage");
    t->aktiv = -1;
    char z[512];
    int ok = 1;
    while(ok && fgets(z, sizeof(z), f)) {
        z[strcspn(z, "\r\n")] = 0;
        if(!z[0] || z[0] == '#') continue;
        if(!strncmp(z, "name ", 5)) { tvs_kopiere(t->name, sizeof(t->name), z + 5); continue; }
        if(!strncmp(z, "systeme ", 8)) {
            char *rest = z + 8, *w;
            while((w = strsep(&rest, " "))) { int s = tvs_system_aus_kurz(w); if(s >= 0) t->systeme |= TVS_SYS_BIT(s); }
            continue;
        }
        if(!strncmp(z, "lnb ", 4)) {
            if(sscanf(z + 4, "%u %u %u", &t->lof_tief, &t->lof_hoch, &t->umschalt) != 3) ok = 0;
            continue;
        }
        if(!strncmp(z, "tp ", 3) && t->tp_n < MAX_TP) {
            tp_t *p = &t->tp[t->tp_n];
            char sys[8], pol[4], ein[4], mod[8];
            if(sscanf(z + 3, "%7s %u %3s %3s %u %7s %u %d %d %d %95s", sys, &p->frequenz_khz, pol, ein, &p->symbolrate,
                      mod, &p->bandbreite_hz, &p->plp, &p->signal, &p->snr, p->datei) != 11) { ok = 0; break; }
            int s = tvs_system_aus_kurz(sys), m = tvs_modulation_aus_name(mod);
            if(s < 0 || m < 0) { ok = 0; break; }
            p->system = (tvs_system_t)s;
            p->modulation = (tvs_modulation_t)m;
            p->pol = pol[0] == '-' ? 0 : pol[0];
            p->eingang = ein[0] == '-' ? -1 : atoi(ein);
            t->tp_n++;
            continue;
        }
        ok = 0;
    }
    fclose(f);
    if(!ok || !t->systeme) { free(t); snprintf(grund, n, "empfang_testanlage_fehlerhaft"); return NULL; }
    return t;
}

static unsigned systeme(tvs_tuner_t *t) { return t->systeme; }
static const char *name(tvs_tuner_t *t) { return t->name; }

static long absl(long x) { return x < 0 ? -x : x; }

static int passt(const tvs_tuner_t *t, const tp_t *p, const tvs_auftrag_t *a)
{
    if(p->system != a->system) return 0;
    if(!(t->systeme & TVS_SYS_BIT(a->system))) return 0;
    tvs_weg_t w = tvs_system_weg(a->system);
    if(w == TVS_WEG_SATELLIT) {
        /* Was die Anlage aus dem Auftrag macht: Eingang aus DiSEqC, Polarisation aus der Spannung, Band aus dem Ton */
        int eingang = -1;
        if(a->diseqc_n == 4 && a->diseqc[0] == 0xE0 && a->diseqc[1] == 0x10 && a->diseqc[2] == 0x38) {
            eingang = (a->diseqc[3] >> 2) & 3;
            /* Schaltmatrix nach DiSEqC: Band und Polarisation muessen zu Ton und Spannung passen */
            if(((a->diseqc[3] >> 1) & 1) != (a->spannung == 18) || (a->diseqc[3] & 1) != (a->ton22 != 0)) return 0;
        }
        if(p->eingang >= 0 && p->eingang != eingang) return 0;
        if(p->eingang < 0 && eingang > 0) return 0;
        int horizontal = p->pol == 'H' || p->pol == 'L';
        if((a->spannung == 18) != horizontal || (a->spannung != 13 && a->spannung != 18)) return 0;
        /* Universal-LNB: der Ton waehlt den Oszillator; empfangen wird, was im ZF-Fenster 950..2150 MHz liegt */
        uint32_t lof = a->ton22 ? t->lof_hoch : t->lof_tief;
        if(!lof || a->frequenz_khz < 950000 || a->frequenz_khz > 2150000) return 0;
        long f = (long)a->frequenz_khz + (long)lof;
        if(absl(f - (long)p->frequenz_khz) > 2000) return 0;
        if(absl((long)a->symbolrate - (long)p->symbolrate) > (long)p->symbolrate / 100) return 0;
        return a->modulation == TVS_MOD_AUTO || a->modulation == p->modulation;
    }
    if(absl((long)a->frequenz_khz - (long)p->frequenz_khz) > 100) return 0;
    if(w == TVS_WEG_KABEL) {
        /* Demodulatoren fangen nur kleine Abweichungen (hier 0,1 %); 6900 statt 6875 kSym/s rastet nicht ein */
        if(absl((long)a->symbolrate - (long)p->symbolrate) > (long)p->symbolrate / 1000) return 0;
        return a->modulation == TVS_MOD_AUTO || a->modulation == p->modulation;
    }
    if(a->bandbreite_hz && p->bandbreite_hz && a->bandbreite_hz != p->bandbreite_hz) return 0;
    if(a->plp >= 0 && p->plp >= 0 && a->plp != p->plp) return 0;
    return 1;
}

static int lade(tvs_tuner_t *t, const char *datei)
{
    char pfad[320];
    if(datei[0] == '/') tvs_kopiere(pfad, sizeof(pfad), datei);   /* Varianten der Anlage in Pruefungen */
    else snprintf(pfad, sizeof(pfad), "%s/%s", t->ort, datei);
    FILE *f = fopen(pfad, "rb");
    if(!f) return -1;
    fseek(f, 0, SEEK_END);
    long n = ftell(f);
    fseek(f, 0, SEEK_SET);
    if(n <= 0 || n % 188 || n > 64L * 1024 * 1024) { fclose(f); return -1; }
    free(t->ts);
    t->ts = malloc((size_t)n);
    if(!t->ts || fread(t->ts, 1, (size_t)n, f) != (size_t)n) { fclose(f); free(t->ts); t->ts = NULL; return -1; }
    fclose(f);
    t->pakete = n / 188;
    return 0;
}

static int stimme(tvs_tuner_t *t, const tvs_auftrag_t *a)
{
    snprintf(t->letzter, sizeof(t->letzter), "%s %u kHz %dV ton=%d diseqc=%s%02X sr=%u mod=%s plp=%d",
             tvs_system_kurz(a->system), a->frequenz_khz, a->spannung, a->ton22, a->diseqc_n ? "E0 10 38 " : "-",
             a->diseqc_n ? a->diseqc[3] : 0, a->symbolrate, tvs_modulation_name(a->modulation), a->plp);
    pids_frei(t);
    t->aktiv = -1;
    t->crc_fehler = 0;                  /* Zaehler gelten je Abstimmung, wie bei echten Empfaengern */
    for(int i = 0; i < t->tp_n; i++) {
        if(!passt(t, &t->tp[i], a)) continue;
        t->aktiv = i;
        break;
    }
    if(t->aktiv >= 0 && t->tp[t->aktiv].signal >= 30) {
        if(lade(t, t->tp[t->aktiv].datei) != 0) t->aktiv = -1;
    }
    return 0;                           /* angenommen; ob es einrastet, zeigt status() */
}

static int eingerastet(const tvs_tuner_t *t) { return t->aktiv >= 0 && t->tp[t->aktiv].signal >= 30 && t->ts; }

static int status(tvs_tuner_t *t, tvs_empfangsstatus_t *s)
{
    if(t->aktiv < 0) {
        s->sperre = 0; s->signal_prozent = 0; s->snr_zehntel_db = 0; s->ber = -1; s->fehlerbloecke = -1;
        return 0;
    }
    const tp_t *p = &t->tp[t->aktiv];
    s->sperre = eingerastet(t);
    s->signal_prozent = p->signal;
    s->snr_zehntel_db = p->snr;
    s->ber = s->sperre ? (p->snr >= 100 ? 0 : 120) : -1;
    s->fehlerbloecke = s->sperre ? t->crc_fehler : -1;
    return 0;
}

typedef struct { pidzustand_t *z; tvs_tuner_t *t; } fang_t;
static void fange(const uint8_t *sek, int n, void *ctx)
{
    fang_t *f = ctx;
    if(!tvs_sektion_gueltig(sek, n)) { f->t->crc_fehler++; return; }
    if(f->z->w_n >= MAX_WARTEND) return;
    uint8_t *k = malloc((size_t)n);
    if(!k) return;
    memcpy(k, sek, (size_t)n);
    f->z->wartend[f->z->w_n] = k;
    f->z->laenge[f->z->w_n] = n;
    f->z->w_n++;
}

static pidzustand_t *zustand(tvs_tuner_t *t, int pid)
{
    for(int i = 0; i < t->pids_n; i++) if(t->pids[i].pid == pid) return &t->pids[i];
    if(t->pids_n >= MAX_PIDS) return NULL;
    pidzustand_t *z = &t->pids[t->pids_n++];
    memset(z, 0, sizeof(*z));
    z->pid = pid;
    tvs_sammler_start(&z->s, pid);
    return z;
}

static int sektion(tvs_tuner_t *t, int pid, int tabelle, int maske, uint8_t *puf, int max, int warte_ms)
{
    (void)warte_ms;
    if(!eingerastet(t)) return -1;
    pidzustand_t *z = zustand(t, pid);
    if(!z) return -1;
    fang_t f = { z, t };
    for(long gelesen = 0; gelesen <= t->pakete + 1;) {
        while(z->w_pos < z->w_n) {
            uint8_t *s = z->wartend[z->w_pos];
            int n = z->laenge[z->w_pos];
            z->w_pos++;
            int treffer = (s[0] & maske) == (tabelle & maske) && n <= max;
            if(treffer) memcpy(puf, s, (size_t)n);
            if(z->w_pos == z->w_n) {
                for(int k = 0; k < z->w_n; k++) free(z->wartend[k]);
                z->w_n = z->w_pos = 0;
            }
            if(treffer) return n;
        }
        if(z->zeiger >= t->pakete) {   /* Karussell: von vorn, Zaehlerluecke an der Naht nicht werten */
            z->zeiger = 0;
            tvs_sammler_start(&z->s, pid);
        }
        tvs_sammler_paket(&z->s, t->ts + z->zeiger * 188, fange, &f);
        z->zeiger++;
        gelesen++;
    }
    return 0;                           /* eine volle Runde ohne passende Sektion: Zeitablauf */
}

static int gewaehlt(const int *pids, int n, int pid)
{
    for(int i = 0; i < n; i++) if(pids[i] == pid) return 1;
    return 0;
}

static int verschluesselt(tvs_tuner_t *t, const int *pids, int n)
{
    if(!eingerastet(t)) return -1;
    for(long i = 0; i < t->pakete; i++) {
        const uint8_t *p = t->ts + i * 188;
        if((p[3] & 0xC0) && gewaehlt(pids, n, ((p[1] & 0x1F) << 8) | p[2])) return 1;
    }
    return 0;
}

/* Wie dvr0 mit PES-Filtern: nur die gewaehlten PIDs, in der Reihenfolge des Transponders, als Datei in TVS_STROM
 * (Vorgabe /tmp). Enthaelt der Transponder kein Bild und keinen Ton fuer diese PIDs, gibt es keinen Strom. */
static const char *strom(tvs_tuner_t *t, const int *pids, int n)
{
    static char pfad[256];
    if(!eingerastet(t) || n <= 0 || verschluesselt(t, pids, n) == 1) return NULL;
    const char *ordner = getenv("TVS_STROM");
    snprintf(pfad, sizeof(pfad), "%s/tvs-strom.ts", ordner && *ordner ? ordner : "/tmp");
    FILE *f = fopen(pfad, "wb");
    if(!f) return NULL;
    long es = 0;                        /* Anfaenge von PES-Paketen (Bild, Ton, Untertitel), keine Tabellen */
    for(long i = 0; i < t->pakete; i++) {
        const uint8_t *p = t->ts + i * 188;
        int pid = ((p[1] & 0x1F) << 8) | p[2];
        if(!gewaehlt(pids, n, pid)) continue;
        if(fwrite(p, 1, 188, f) != 188) { fclose(f); return NULL; }
        int off = 4 + ((p[3] & 0x20) ? 1 + p[4] : 0);
        if((p[1] & 0x40) && off + 3 <= 188 && p[off] == 0 && p[off + 1] == 0 && p[off + 2] == 1) es++;
    }
    if(fclose(f) != 0 || !es) return NULL;
    return pfad;
}
static long crc_fehler(tvs_tuner_t *t) { return t->crc_fehler; }

static void schliesse(tvs_tuner_t *t)
{
    if(!t) return;
    pids_frei(t);
    free(t->ts);
    free(t);
}

/* Fuer Pruefungen: letzter Auftrag als Text */
const char *tvs_tuner_sim_letzter(tvs_tuner_t *t) { return t ? t->letzter : ""; }

const tvs_tuner_adapter_t tvs_tuner_sim = {
    "simuliert", oeffne, systeme, name, stimme, status, sektion, strom, verschluesselt, crc_fehler, schliesse,
};
