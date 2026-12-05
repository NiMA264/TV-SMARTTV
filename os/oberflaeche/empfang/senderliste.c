/* Senderliste: Sender aus dem Suchlauf, Favoriten und Spurwahl des Benutzers, Textformat fuer die Datenpartition.
 * Format: Kopfzeile "tvs-senderliste 1", je Sender eine Zeile mit Tabulatoren, Schlusszeile "ende N CRC" (CRC-32
 * ueber alles davor). Eine beschaedigte Datei wird abgewiesen, nicht teilweise uebernommen. */
#define _DEFAULT_SOURCE                 /* strsep */
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include "tvs_empfang.h"

void tvs_liste_leer(tvs_senderliste_t *l) { l->n = 0; }

static int gleich(const tvs_sender_t *a, const tvs_sender_t *b)
{
    return a->onid == b->onid && a->tsid == b->tsid && a->sid == b->sid &&
           tvs_system_weg(a->abstimmung.system) == tvs_system_weg(b->abstimmung.system);
}

int tvs_liste_neu(tvs_senderliste_t *l, const tvs_sender_t *s)
{
    for(int i = 0; i < l->n; i++) {
        if(!gleich(&l->s[i], s)) continue;
        int fav = l->s[i].favorit, tw = l->s[i].ton_wahl, uw = l->s[i].ut_wahl;
        l->s[i] = *s;
        l->s[i].favorit = fav;
        l->s[i].ton_wahl = tw < s->ton_n ? tw : 0;
        l->s[i].ut_wahl = uw < s->ut_n ? uw : -1;
        return i;
    }
    if(l->n >= TVS_SENDER_MAX) return -1;
    l->s[l->n] = *s;
    return l->n++;
}

void tvs_liste_entferne_weg(tvs_senderliste_t *l, tvs_weg_t w)
{
    int k = 0;
    for(int i = 0; i < l->n; i++)
        if(tvs_system_weg(l->s[i].abstimmung.system) != w) l->s[k++] = l->s[i];
    l->n = k;
}

static int vergleich(const void *x, const void *y)
{
    const tvs_sender_t *a = x, *b = y;
    int wa = tvs_system_weg(a->abstimmung.system), wb = tvs_system_weg(b->abstimmung.system);
    if(wa != wb) return wa - wb;
    int la = a->lcn > 0 ? a->lcn : 100000, lb = b->lcn > 0 ? b->lcn : 100000;
    if(la != lb) return la - lb;
    int c = strcasecmp(a->name, b->name);
    if(c) return c;
    if(a->onid != b->onid) return a->onid - b->onid;
    if(a->tsid != b->tsid) return a->tsid - b->tsid;
    return a->sid - b->sid;
}

void tvs_liste_sortiere(tvs_senderliste_t *l) { qsort(l->s, (size_t)l->n, sizeof(l->s[0]), vergleich); }

int tvs_liste_filter(const tvs_senderliste_t *l, int art, int nur_favoriten, int *idx, int max)
{
    int k = 0;
    for(int i = 0; i < l->n && k < max; i++) {
        const tvs_sender_t *s = &l->s[i];
        if(s->art == TVS_DIENST_SONST) continue;
        if(art >= 0 && (int)s->art != art) continue;
        if(nur_favoriten && !s->favorit) continue;
        idx[k++] = i;
    }
    return k;
}

/* ---------- Textformat ---------- */
typedef struct { char *z; size_t max, n; int voll; } puffer_t;
static void schreib(puffer_t *p, const char *fmt, ...) __attribute__((format(printf, 2, 3)));
static void schreib(puffer_t *p, const char *fmt, ...)
{
    va_list v;
    va_start(v, fmt);
    size_t rest = p->n < p->max ? p->max - p->n : 0;
    int k = vsnprintf(rest ? p->z + p->n : NULL, rest, fmt, v);
    va_end(v);
    if(k < 0) { p->voll = 1; return; }
    if((size_t)k >= rest) p->voll = 1;
    p->n += (size_t)k;
}

/* Name ohne Tabulator, Zeilenumbruch und '|' (Trennzeichen der Spurlisten) */
static const char *sauber(const char *t, char *z, size_t n)
{
    size_t k = 0;
    for(; *t && k + 1 < n; t++) z[k++] = (*t == '\t' || *t == '\n' || *t == '\r') ? ' ' : *t;
    z[k] = 0;
    return k ? z : "-";
}

static void spuren(puffer_t *p, const tvs_spur_t *s, int n)
{
    if(!n) { schreib(p, "-"); return; }
    for(int i = 0; i < n; i++) schreib(p, "%s%d:%s:%s", i ? "," : "", s[i].pid, s[i].sprache, s[i].codec);
}

int tvs_liste_text(const tvs_senderliste_t *l, char *ziel, size_t n)
{
    puffer_t p = { ziel, n, 0, 0 };
    schreib(&p, "tvs-senderliste 1\n");
    for(int i = 0; i < l->n; i++) {
        const tvs_sender_t *s = &l->s[i];
        const tvs_abstimmung_t *a = &s->abstimmung;
        char nm[64], an[64];
        schreib(&p, "S\t%u\t%u\t%u\t%d\t%u\t%s\t%u\t%u\t%c\t%s\t%u\t%d\t%d\t%d\t%d\t%d\t%d\t%d\t%d\t%d\t%d\t%s\t%s\t%s\t",
                s->onid, s->tsid, s->sid, (int)s->art, s->dienst_typ, tvs_system_kurz(a->system), a->frequenz_khz,
                a->symbolrate, a->polarisation ? a->polarisation : '-', tvs_modulation_name(a->modulation),
                a->bandbreite_hz, a->plp, s->position, s->lcn, s->verschluesselt, s->favorit, s->ton_wahl, s->ut_wahl,
                s->pmt_pid, s->pcr_pid, s->video_pid, s->video_codec[0] ? s->video_codec : "-",
                sauber(s->name, nm, sizeof(nm)), sauber(s->anbieter, an, sizeof(an)));
        spuren(&p, s->ton, s->ton_n);
        schreib(&p, "\t");
        spuren(&p, s->ut, s->ut_n);
        schreib(&p, "\n");
    }
    if(p.voll) return -1;
    uint32_t crc = tvs_crc32_mpeg((const uint8_t *)ziel, p.n);
    schreib(&p, "ende %d %08x\n", l->n, crc);
    return p.voll ? -1 : (int)p.n;
}

static int lies_spuren(char *t, tvs_spur_t *s, int max)
{
    if(!strcmp(t, "-")) return 0;
    int k = 0;
    char *rest = t, *e;
    while((e = strsep(&rest, ",")) && k < max) {
        char *teil[3] = { 0 };
        for(int i = 0; i < 3; i++) teil[i] = strsep(&e, ":");
        if(!teil[0] || !teil[1] || !teil[2]) return -1;
        s[k].pid = atoi(teil[0]);
        tvs_kopiere(s[k].sprache, sizeof(s[k].sprache), teil[1]);
        tvs_kopiere(s[k].codec, sizeof(s[k].codec), teil[2]);
        k++;
    }
    return k;
}

int tvs_liste_lies(tvs_senderliste_t *l, const char *text)
{
    const char *ende = strstr(text, "\nende ");
    if(strncmp(text, "tvs-senderliste 1\n", 18) || !ende) return -1;
    int anzahl;
    unsigned crc;
    if(sscanf(ende + 1, "ende %d %8x", &anzahl, &crc) != 2) return -1;
    if(tvs_crc32_mpeg((const uint8_t *)text, (size_t)(ende + 1 - text)) != crc) return -1;
    size_t laenge = (size_t)(ende + 1 - text);
    char *kopie = malloc(laenge + 1);
    if(!kopie) return -1;
    memcpy(kopie, text, laenge);
    kopie[laenge] = 0;
    tvs_senderliste_t *neu = calloc(1, sizeof(*neu));
    if(!neu) { free(kopie); return -1; }
    char *rest = kopie + 18, *zeile;
    int ok = 1;
    while(ok && (zeile = strsep(&rest, "\n"))) {
        if(!*zeile) continue;
        char *f[28];
        int k = 0;
        char *z = zeile;
        while(k < 28 && (f[k] = strsep(&z, "\t"))) k++;
        if(k != 27 || strcmp(f[0], "S") || neu->n >= TVS_SENDER_MAX) { ok = 0; break; }
        tvs_sender_t *s = &neu->s[neu->n];
        memset(s, 0, sizeof(*s));
        s->onid = (uint16_t)atoi(f[1]); s->tsid = (uint16_t)atoi(f[2]); s->sid = (uint16_t)atoi(f[3]);
        s->art = (tvs_dienstart_t)atoi(f[4]);
        s->dienst_typ = (uint8_t)atoi(f[5]);
        int sys = tvs_system_aus_kurz(f[6]), mod = tvs_modulation_aus_name(f[10]);
        if(sys < 0 || mod < 0 || s->art > TVS_DIENST_SONST) { ok = 0; break; }
        tvs_abstimmung_t *a = &s->abstimmung;
        a->system = (tvs_system_t)sys;
        a->frequenz_khz = (uint32_t)strtoul(f[7], NULL, 10);
        a->symbolrate = (uint32_t)strtoul(f[8], NULL, 10);
        a->polarisation = f[9][0] == '-' ? 0 : f[9][0];
        a->modulation = (tvs_modulation_t)mod;
        a->bandbreite_hz = (uint32_t)strtoul(f[11], NULL, 10);
        a->plp = atoi(f[12]);
        s->position = atoi(f[13]);
        s->lcn = atoi(f[14]);
        s->verschluesselt = atoi(f[15]);
        s->favorit = atoi(f[16]);
        s->ton_wahl = atoi(f[17]);
        s->ut_wahl = atoi(f[18]);
        s->pmt_pid = atoi(f[19]); s->pcr_pid = atoi(f[20]); s->video_pid = atoi(f[21]);
        tvs_kopiere(s->video_codec, sizeof(s->video_codec), strcmp(f[22], "-") ? f[22] : "");
        tvs_kopiere(s->name, sizeof(s->name), strcmp(f[23], "-") ? f[23] : "");
        tvs_kopiere(s->anbieter, sizeof(s->anbieter), strcmp(f[24], "-") ? f[24] : "");
        s->ton_n = lies_spuren(f[25], s->ton, TVS_MAX_TON);
        s->ut_n = lies_spuren(f[26], s->ut, TVS_MAX_UT);
        if(s->ton_n < 0 || s->ut_n < 0) { ok = 0; break; }
        if(s->ton_wahl < 0 || s->ton_wahl >= (s->ton_n ? s->ton_n : 1)) s->ton_wahl = 0;
        if(s->ut_wahl >= s->ut_n) s->ut_wahl = -1;
        neu->n++;
    }
    if(ok && neu->n == anzahl) memcpy(l, neu, sizeof(*l));
    else ok = 0;
    free(neu);
    free(kopie);
    return ok ? 0 : -1;
}
