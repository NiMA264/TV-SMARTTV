/* TS-Pakete zu Sektionen (ISO/IEC 13818-1, 2.4.4) und gemeinsame Namen der Empfangsschicht. */
#include <string.h>
#include <strings.h>
#include "tvs_empfang.h"

/* ---------- Namen ---------- */
static const char *const SYS_NAME[TVS_SYS_ANZAHL] = { "DVB-S", "DVB-S2", "DVB-C", "DVB-T", "DVB-T2", "DAB/DAB+" };
static const char *const SYS_KURZ[TVS_SYS_ANZAHL] = { "dvbs", "dvbs2", "dvbc", "dvbt", "dvbt2", "dab" };
static const char *const WEG_KURZ[TVS_WEG_ANZAHL] = { "satellit", "kabel", "antenne", "dab" };
static const char *const MOD_NAME[TVS_MOD_ANZAHL] = { "auto", "qpsk", "8psk", "qam16", "qam32", "qam64", "qam128", "qam256" };

const char *tvs_system_name(tvs_system_t s) { return s < TVS_SYS_ANZAHL ? SYS_NAME[s] : "?"; }
const char *tvs_system_kurz(tvs_system_t s) { return s < TVS_SYS_ANZAHL ? SYS_KURZ[s] : "?"; }
int tvs_system_aus_kurz(const char *k)
{
    for(int i = 0; k && i < TVS_SYS_ANZAHL; i++) if(!strcasecmp(k, SYS_KURZ[i])) return i;
    return -1;
}
tvs_weg_t tvs_system_weg(tvs_system_t s)
{
    switch(s) {
        case TVS_SYS_DVBS: case TVS_SYS_DVBS2: return TVS_WEG_SATELLIT;
        case TVS_SYS_DVBC: return TVS_WEG_KABEL;
        case TVS_SYS_DVBT: case TVS_SYS_DVBT2: return TVS_WEG_ANTENNE;
        default: return TVS_WEG_DAB;
    }
}
const char *tvs_weg_kurz(tvs_weg_t w) { return w < TVS_WEG_ANZAHL ? WEG_KURZ[w] : "?"; }
const char *tvs_modulation_name(tvs_modulation_t m) { return m < TVS_MOD_ANZAHL ? MOD_NAME[m] : "?"; }
int tvs_modulation_aus_name(const char *n)
{
    for(int i = 0; n && i < TVS_MOD_ANZAHL; i++) if(!strcasecmp(n, MOD_NAME[i])) return i;
    return -1;
}

void tvs_kopiere(char *ziel, size_t n, const char *quelle)
{
    if(!n) return;
    size_t k = quelle ? strlen(quelle) : 0;
    if(k >= n) {
        k = n - 1;
        while(k > 0 && ((unsigned char)quelle[k] & 0xC0) == 0x80) k--;   /* nicht mitten in einem UTF-8-Zeichen */
    }
    if(k) memcpy(ziel, quelle, k);
    ziel[k] = 0;
}

/* ---------- CRC-32/MPEG-2: Polynom 0x04C11DB7, Start 0xFFFFFFFF, ohne Spiegelung und Endumkehr ---------- */
uint32_t tvs_crc32_mpeg(const uint8_t *d, size_t n)
{
    uint32_t c = 0xFFFFFFFFu;
    for(size_t i = 0; i < n; i++) {
        c ^= (uint32_t)d[i] << 24;
        for(int k = 0; k < 8; k++) c = (c & 0x80000000u) ? (c << 1) ^ 0x04C11DB7u : c << 1;
    }
    return c;
}

int tvs_sektion_gueltig(const uint8_t *sek, int n)
{
    if(n < 3) return 0;
    int laenge = 3 + (((sek[1] & 0x0F) << 8) | sek[2]);
    if(laenge != n) return 0;
    if(!(sek[1] & 0x80)) return 1;      /* kurze Sektion (TDT) ohne CRC */
    if(n < 12) return 0;                /* Kopf 8 + CRC 4 */
    return tvs_crc32_mpeg(sek, (size_t)n) == 0;   /* CRC ueber alles einschliesslich CRC ergibt 0 */
}

/* ---------- Sammler ---------- */
void tvs_sammler_start(tvs_sektionssammler_t *s, int pid)
{
    memset(s, 0, sizeof(*s));
    s->pid = pid;
    s->zaehler = -1;
}

static void verwerfe(tvs_sektionssammler_t *s) { s->laenge = 0; s->soll = 0; }

/* Haengt Daten an; darf_beginnen = 1, wenn an dieser Stelle eine neue Sektion anfangen darf. */
static void anhaengen(tvs_sektionssammler_t *s, const uint8_t *d, int n, int darf_beginnen,
                      void (*f)(const uint8_t *, int, void *), void *ctx)
{
    while(n > 0) {
        if(s->laenge == 0) {
            if(!darf_beginnen || d[0] == 0xFF) return;   /* Fuellbytes bis Paketende */
        }
        if(s->laenge < 3) {
            int k = 3 - s->laenge;
            if(k > n) k = n;
            memcpy(s->puf + s->laenge, d, (size_t)k);
            s->laenge += k; d += k; n -= k;
            if(s->laenge == 3) {
                s->soll = 3 + (((s->puf[1] & 0x0F) << 8) | s->puf[2]);
                if(s->soll > (int)sizeof(s->puf)) { verwerfe(s); return; }
            }
            continue;
        }
        int k = s->soll - s->laenge;
        if(k > n) k = n;
        memcpy(s->puf + s->laenge, d, (size_t)k);
        s->laenge += k; d += k; n -= k;
        if(s->laenge == s->soll) {
            if(f) f(s->puf, s->soll, ctx);
            verwerfe(s);
            darf_beginnen = 1;          /* im selben Paket darf direkt die naechste beginnen */
        }
    }
}

int tvs_sammler_paket(tvs_sektionssammler_t *s, const uint8_t *p, void (*f)(const uint8_t *, int, void *), void *ctx)
{
    if(p[0] != 0x47) return -1;
    int pid = ((p[1] & 0x1F) << 8) | p[2];
    if(pid != s->pid) return 0;
    if(p[1] & 0x80) { verwerfe(s); s->zaehler = -1; return -1; }   /* transport_error_indicator */
    int afc = (p[3] >> 4) & 3, cc = p[3] & 0x0F;
    if(!(afc & 1)) return 0;            /* keine Nutzdaten */
    if(s->zaehler >= 0) {
        if(cc == s->zaehler) return 0;  /* doppeltes Paket */
        if(cc != ((s->zaehler + 1) & 0x0F)) verwerfe(s);   /* Luecke: angefangene Sektion verwerfen */
    }
    s->zaehler = cc;
    int i = 4;
    if(afc & 2) i += 1 + p[4];
    if(i >= 188) return 0;
    const uint8_t *d = p + i;
    int n = 188 - i;
    if(p[1] & 0x40) {                   /* payload_unit_start_indicator: pointer_field */
        int zeiger = d[0];
        d++; n--;
        if(zeiger > n) { verwerfe(s); return -1; }
        if(s->laenge > 0) {
            anhaengen(s, d, zeiger, 0, f, ctx);
            if(s->laenge > 0) verwerfe(s);   /* Rest passte nicht zur angekuendigten Laenge */
        }
        verwerfe(s);
        anhaengen(s, d + zeiger, n - zeiger, 1, f, ctx);
    } else if(s->laenge > 0) {
        anhaengen(s, d, n, 0, f, ctx);
    }
    return 0;
}
