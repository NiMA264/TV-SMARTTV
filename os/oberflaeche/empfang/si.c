/* Service Information nach ETSI EN 300 468 und ISO/IEC 13818-1. Nur lesend, jede Laenge wird geprueft. */
#include <string.h>
#include "tvs_empfang.h"

#define U16(p) ((unsigned)((p)[0] << 8 | (p)[1]))

/* ---------- Text ---------- */
typedef struct { char *z; size_t max, n; } ausgabe_t;
static void cp_aus(ausgabe_t *a, unsigned cp)
{
    char b[4];
    int k;
    if(cp < 0x80) { b[0] = (char)cp; k = 1; }
    else if(cp < 0x800) { b[0] = (char)(0xC0 | cp >> 6); b[1] = (char)(0x80 | (cp & 0x3F)); k = 2; }
    else if(cp < 0x10000) { b[0] = (char)(0xE0 | cp >> 12); b[1] = (char)(0x80 | ((cp >> 6) & 0x3F)); b[2] = (char)(0x80 | (cp & 0x3F)); k = 3; }
    else { b[0] = '?'; k = 1; }
    if(a->n + (size_t)k + 1 > a->max) return;
    memcpy(a->z + a->n, b, (size_t)k);
    a->n += (size_t)k;
    a->z[a->n] = 0;
}

/* ISO/IEC 6937 (Tabelle 00 in EN 300 468 Anhang A), obere Haelfte ohne die Akzentzeichen 0xC1..0xCF */
static const unsigned short ISO6937_A0[96] = {
    0x00A0, 0x00A1, 0x00A2, 0x00A3, 0x20AC, 0x00A5, 0x0000, 0x00A7, 0x00A4, 0x2018, 0x201C, 0x00AB, 0x2190, 0x2191, 0x2192, 0x2193,
    0x00B0, 0x00B1, 0x00B2, 0x00B3, 0x00D7, 0x00B5, 0x00B6, 0x00B7, 0x00F7, 0x2019, 0x201D, 0x00BB, 0x00BC, 0x00BD, 0x00BE, 0x00BF,
    0x0000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0x2015, 0x00B9, 0x00AE, 0x00A9, 0x2122, 0x266A, 0x00AC, 0x00A6, 0x0000, 0x0000, 0x0000, 0x0000, 0x215B, 0x215C, 0x215D, 0x215E,
    0x2126, 0x00C6, 0x0110, 0x00AA, 0x0126, 0x0000, 0x0132, 0x013F, 0x0141, 0x00D8, 0x0152, 0x00BA, 0x00DE, 0x0166, 0x014A, 0x0149,
    0x0138, 0x00E6, 0x0111, 0x00F0, 0x0127, 0x0131, 0x0133, 0x0140, 0x0142, 0x00F8, 0x0153, 0x00DF, 0x00FE, 0x0167, 0x014B, 0x00AD,
};
/* Akzent (0xC1..0xCF) + Grundbuchstabe -> vorkomponiertes Zeichen; nur der Bereich Latin-1 und einige haeufige */
static const struct { unsigned char akzent; char basis; unsigned short cp; } KOMBI[] = {
    { 0xC1, 'A', 0xC0 }, { 0xC1, 'E', 0xC8 }, { 0xC1, 'I', 0xCC }, { 0xC1, 'O', 0xD2 }, { 0xC1, 'U', 0xD9 },
    { 0xC1, 'a', 0xE0 }, { 0xC1, 'e', 0xE8 }, { 0xC1, 'i', 0xEC }, { 0xC1, 'o', 0xF2 }, { 0xC1, 'u', 0xF9 },
    { 0xC2, 'A', 0xC1 }, { 0xC2, 'E', 0xC9 }, { 0xC2, 'I', 0xCD }, { 0xC2, 'O', 0xD3 }, { 0xC2, 'U', 0xDA }, { 0xC2, 'Y', 0xDD },
    { 0xC2, 'a', 0xE1 }, { 0xC2, 'e', 0xE9 }, { 0xC2, 'i', 0xED }, { 0xC2, 'o', 0xF3 }, { 0xC2, 'u', 0xFA }, { 0xC2, 'y', 0xFD },
    { 0xC3, 'A', 0xC2 }, { 0xC3, 'E', 0xCA }, { 0xC3, 'I', 0xCE }, { 0xC3, 'O', 0xD4 }, { 0xC3, 'U', 0xDB },
    { 0xC3, 'a', 0xE2 }, { 0xC3, 'e', 0xEA }, { 0xC3, 'i', 0xEE }, { 0xC3, 'o', 0xF4 }, { 0xC3, 'u', 0xFB },
    { 0xC4, 'A', 0xC3 }, { 0xC4, 'N', 0xD1 }, { 0xC4, 'O', 0xD5 }, { 0xC4, 'a', 0xE3 }, { 0xC4, 'n', 0xF1 }, { 0xC4, 'o', 0xF5 },
    { 0xC8, 'A', 0xC4 }, { 0xC8, 'E', 0xCB }, { 0xC8, 'I', 0xCF }, { 0xC8, 'O', 0xD6 }, { 0xC8, 'U', 0xDC },
    { 0xC8, 'a', 0xE4 }, { 0xC8, 'e', 0xEB }, { 0xC8, 'i', 0xEF }, { 0xC8, 'o', 0xF6 }, { 0xC8, 'u', 0xFC }, { 0xC8, 'y', 0xFF },
    { 0xCA, 'A', 0xC5 }, { 0xCA, 'a', 0xE5 }, { 0xCB, 'C', 0xC7 }, { 0xCB, 'c', 0xE7 },
    { 0xCF, 'C', 0x10C }, { 0xCF, 'c', 0x10D }, { 0xCF, 'S', 0x160 }, { 0xCF, 's', 0x161 }, { 0xCF, 'Z', 0x17D }, { 0xCF, 'z', 0x17E },
};

/* ISO 8859-5 (kyrillisch), obere Haelfte */
static unsigned iso8859_5(unsigned c)
{
    if(c == 0xAD) return 0xAD;
    if(c == 0xF0) return 0x2116;
    if(c == 0xFD) return 0xA7;
    return 0x0400 + (c - 0xA0);         /* 0xA0 -> U+0400 ... 0xFF -> U+045F (bis auf die drei Ausnahmen) */
}

void tvs_dvb_text(const uint8_t *d, int n, char *ziel, size_t max)
{
    ausgabe_t a = { ziel, max, 0 };
    if(!max) return;
    ziel[0] = 0;
    if(n <= 0) return;
    int tabelle = 0;                    /* 0 = ISO 6937, sonst Teil von ISO 8859 (1..15), 100 = UTF-8, 101 = UCS-2 */
    int i = 0;
    if(d[0] < 0x20) {
        if(d[0] >= 0x01 && d[0] <= 0x0B) { tabelle = d[0] + 4; i = 1; }
        else if(d[0] == 0x10 && n >= 3) { tabelle = d[2]; i = 3; }
        else if(d[0] == 0x11) { tabelle = 101; i = 1; }
        else if(d[0] == 0x15) { tabelle = 100; i = 1; }
        else { tabelle = -1; i = 1; }   /* nicht unterstuetzte Kodierung */
    }
    if(tabelle == 100) {                /* UTF-8: Steuerzeichen 0xC2 0x8A (Zeilenumbruch) und 0x86/0x87 */
        for(; i < n && a.n + 1 < max; i++) {
            if(d[i] == 0xC2 && i + 1 < n && d[i + 1] >= 0x80 && d[i + 1] <= 0x9F) {
                if(d[i + 1] == 0x8A) cp_aus(&a, '\n');
                i++;
                continue;
            }
            ziel[a.n++] = (char)d[i];
            ziel[a.n] = 0;
        }
        return;
    }
    if(tabelle == 101) {
        for(; i + 1 < n; i += 2) {
            unsigned cp = (unsigned)(d[i] << 8 | d[i + 1]);
            if(cp == 0xE08A) cp_aus(&a, '\n');
            else if(cp >= 0x20 && !(cp >= 0xE080 && cp <= 0xE09F) && !(cp >= 0xD800 && cp <= 0xDFFF)) cp_aus(&a, cp);
        }
        return;
    }
    for(; i < n; i++) {
        unsigned c = d[i];
        if(c < 0x20) continue;
        if(c >= 0x80 && c <= 0x9F) {    /* Steuerzeichen in allen Einbyte-Tabellen */
            if(c == 0x8A) cp_aus(&a, '\n');
            continue;
        }
        if(c < 0x7F) { cp_aus(&a, c); continue; }
        if(c == 0x7F) continue;
        if(tabelle == 0) {
            if(c >= 0xC1 && c <= 0xCF) {
                unsigned cp = 0;
                if(i + 1 < n) {
                    for(size_t k = 0; k < sizeof(KOMBI) / sizeof(KOMBI[0]); k++)
                        if(KOMBI[k].akzent == c && (unsigned char)KOMBI[k].basis == d[i + 1]) { cp = KOMBI[k].cp; break; }
                    if(!cp && d[i + 1] >= 0x20 && d[i + 1] < 0x7F) cp = d[i + 1];   /* Akzent unbekannt: Grundbuchstabe */
                    i++;
                }
                if(cp) cp_aus(&a, cp);
                continue;
            }
            unsigned cp = ISO6937_A0[c - 0xA0];
            cp_aus(&a, cp ? cp : '?');
        } else if(tabelle == 5) {
            cp_aus(&a, iso8859_5(c));
        } else if(tabelle == 1 || tabelle == 9 || tabelle == 15) {
            /* Latin-1; 8859-9 und -15 weichen an wenigen Stellen ab, die haeufigste: Euro bei 8859-15 */
            cp_aus(&a, tabelle == 15 && c == 0xA4 ? 0x20AC : c);
        } else {
            cp_aus(&a, '?');            /* Griechisch, Arabisch, Hebraeisch u. a.: noch nicht umgesetzt */
        }
    }
}

/* ---------- Zeit ---------- */
static int bcd(uint8_t b) { return ((b >> 4) > 9 || (b & 0x0F) > 9) ? -1 : (b >> 4) * 10 + (b & 0x0F); }

int tvs_dvb_dauer(const uint8_t *d3)
{
    int h = bcd(d3[0]), m = bcd(d3[1]), s = bcd(d3[2]);
    if(h < 0 || m < 0 || s < 0 || m > 59 || s > 59) return -1;
    return h * 3600 + m * 60 + s;
}

long long tvs_dvb_zeit(const uint8_t *d5)
{
    unsigned mjd = U16(d5);
    if(mjd == 0xFFFF) return -1;
    int h = bcd(d5[2]), m = bcd(d5[3]), s = bcd(d5[4]);
    if(h < 0 || m < 0 || s < 0 || h > 23 || m > 59 || s > 60) return -1;
    return ((long long)mjd - 40587) * 86400 + h * 3600 + m * 60 + s;   /* MJD 40587 = 1970-01-01 */
}

/* ---------- Gemeinsamer Kopf langer Sektionen ---------- */
/* Prueft Tabellennummer und Laenge; liefert Beginn der Nutzdaten (nach Byte 8) und deren Laenge ohne CRC. */
static const uint8_t *nutzdaten(const uint8_t *s, int n, int tabelle_min, int tabelle_max, int *laenge)
{
    if(n < 12 || s[0] < tabelle_min || s[0] > tabelle_max || !(s[1] & 0x80)) return NULL;
    if(3 + (((s[1] & 0x0F) << 8) | s[2]) != n) return NULL;
    if(!(s[5] & 1)) return NULL;        /* current_next_indicator = 0: noch nicht gueltig */
    *laenge = n - 8 - 4;
    return s + 8;
}

int tvs_si_pat(const uint8_t *s, int n, uint16_t *tsid, tvs_pat_eintrag_t *e, int max)
{
    int l;
    const uint8_t *p = nutzdaten(s, n, 0x00, 0x00, &l);
    if(!p || l % 4) return -1;
    if(tsid) *tsid = (uint16_t)U16(s + 3);
    int k = 0;
    for(int i = 0; i + 4 <= l; i += 4) {
        unsigned prog = U16(p + i), pid = U16(p + i + 2) & 0x1FFF;
        if(prog == 0) continue;         /* NIT-PID */
        if(k < max) { e[k].sid = (uint16_t)prog; e[k].pmt_pid = (int)pid; k++; }
    }
    return k;
}

static void sprache(char *z, const uint8_t *d)
{
    for(int i = 0; i < 3; i++) z[i] = (d[i] >= 'a' && d[i] <= 'z') || (d[i] >= 'A' && d[i] <= 'Z') ? (char)(d[i] | 0x20) : '?';
    z[3] = 0;
}

static void ut_neu(tvs_sender_t *z, int pid, const uint8_t *lang, const char *codec)
{
    if(z->ut_n >= TVS_MAX_UT) return;
    tvs_spur_t *u = &z->ut[z->ut_n++];
    u->pid = pid;
    sprache(u->sprache, lang);
    strncpy(u->codec, codec, sizeof(u->codec) - 1);
    u->codec[sizeof(u->codec) - 1] = 0;
}

int tvs_si_pmt(const uint8_t *s, int n, tvs_sender_t *z)
{
    int l;
    const uint8_t *p = nutzdaten(s, n, 0x02, 0x02, &l);
    if(!p || l < 4) return -1;
    z->sid = (uint16_t)U16(s + 3);
    z->pcr_pid = (int)(U16(p) & 0x1FFF);
    int info = (int)(U16(p + 2) & 0x0FFF);
    int i = 4 + info;
    if(i > l) return -1;
    z->video_pid = 0;
    z->video_codec[0] = 0;
    z->ton_n = z->ut_n = 0;
    while(i + 5 <= l) {
        int typ = p[i], pid = (int)(U16(p + i + 1) & 0x1FFF), es = (int)(U16(p + i + 3) & 0x0FFF);
        const uint8_t *d = p + i + 5;
        if(i + 5 + es > l) return -1;
        char lang[4] = "";
        const char *ton = NULL;
        int ut = 0;
        for(int k = 0; k + 2 <= es;) {
            int tag = d[k], dl = d[k + 1];
            const uint8_t *dd = d + k + 2;
            if(k + 2 + dl > es) break;
            if(tag == 0x0A && dl >= 3) sprache(lang, dd);
            else if(tag == 0x6A) ton = "ac3";
            else if(tag == 0x7A) ton = "eac3";
            else if(tag == 0x7C) ton = "aac";
            else if(tag == 0x59) {      /* subtitling_descriptor: je 8 Byte */
                for(int m = 0; m + 8 <= dl; m += 8) ut_neu(z, pid, dd + m, "dvbsub");
                ut = 1;
            } else if(tag == 0x56) {    /* teletext_descriptor: je 5 Byte, nur Untertitelseiten (Typ 2 und 5) */
                for(int m = 0; m + 5 <= dl; m += 5) {
                    int tt = dd[m + 3] >> 3;
                    if(tt == 2 || tt == 5) ut_neu(z, pid, dd + m, "teletext");
                }
                ut = 1;
            }
            k += 2 + dl;
        }
        const char *video = typ == 0x01 || typ == 0x02 ? "mpeg2" : typ == 0x1B ? "h264" : typ == 0x24 ? "hevc" : NULL;
        if(!ton) ton = typ == 0x03 || typ == 0x04 ? "mpeg-audio" : typ == 0x0F || typ == 0x11 ? "aac" : typ == 0x81 ? "ac3" : NULL;
        if(typ != 0x06 && typ != 0x03 && typ != 0x04 && typ != 0x0F && typ != 0x11 && typ != 0x81) ton = NULL;
        if(video && !z->video_pid) {
            z->video_pid = pid;
            strcpy(z->video_codec, video);
        } else if(ton && !ut && z->ton_n < TVS_MAX_TON) {
            tvs_spur_t *t = &z->ton[z->ton_n++];
            t->pid = pid;
            strcpy(t->sprache, lang[0] ? lang : "und");
            strncpy(t->codec, ton, sizeof(t->codec) - 1);
            t->codec[sizeof(t->codec) - 1] = 0;
        }
        i += 5 + es;
    }
    if(z->ton_wahl >= z->ton_n) z->ton_wahl = 0;
    if(z->ut_wahl >= z->ut_n) z->ut_wahl = -1;
    return 0;
}

static tvs_dienstart_t dienstart(uint8_t t)
{
    switch(t) {
        case 0x01: case 0x11: case 0x16: case 0x19: case 0x1F: return TVS_DIENST_TV;
        case 0x02: case 0x0A: return TVS_DIENST_RADIO;
        default: return TVS_DIENST_SONST;
    }
}

int tvs_si_sdt(const uint8_t *s, int n, tvs_sender_t *z, int max)
{
    int l;
    const uint8_t *p = nutzdaten(s, n, 0x42, 0x42, &l);
    if(!p || l < 3) return -1;
    unsigned tsid = U16(s + 3), onid = U16(p);
    int k = 0;
    for(int i = 3; i + 5 <= l;) {
        unsigned sid = U16(p + i);
        int ca = (p[i + 3] >> 4) & 1, dl = (int)(U16(p + i + 3) & 0x0FFF);
        const uint8_t *d = p + i + 5;
        if(i + 5 + dl > l) return -1;
        if(k < max) {
            tvs_sender_t *e = &z[k];
            memset(e, 0, sizeof(*e));
            e->onid = (uint16_t)onid; e->tsid = (uint16_t)tsid; e->sid = (uint16_t)sid;
            e->verschluesselt = ca;
            e->ut_wahl = -1;
            e->position = -1;
            e->art = TVS_DIENST_SONST;
            for(int m = 0; m + 2 <= dl;) {
                int tag = d[m], ml = d[m + 1];
                const uint8_t *dd = d + m + 2;
                if(m + 2 + ml > dl) break;
                if(tag == 0x48 && ml >= 3) {
                    e->dienst_typ = dd[0];
                    e->art = dienstart(dd[0]);
                    int al = dd[1];
                    if(2 + al + 1 <= ml) {
                        tvs_dvb_text(dd + 2, al, e->anbieter, sizeof(e->anbieter));
                        int nl = dd[2 + al];
                        if(3 + al + nl <= ml) tvs_dvb_text(dd + 3 + al, nl, e->name, sizeof(e->name));
                    }
                }
                m += 2 + ml;
            }
            k++;
        }
        i += 5 + dl;
    }
    return k;
}

static uint32_t bcd_zahl(const uint8_t *d, int ziffern)
{
    uint32_t v = 0;
    for(int i = 0; i < ziffern; i++) {
        int z = (i & 1) ? d[i / 2] & 0x0F : d[i / 2] >> 4;
        if(z > 9) return 0;
        v = v * 10 + (uint32_t)z;
    }
    return v;
}

static const tvs_modulation_t KABEL_MOD[] = { TVS_MOD_AUTO, TVS_MOD_QAM16, TVS_MOD_QAM32, TVS_MOD_QAM64, TVS_MOD_QAM128, TVS_MOD_QAM256 };
static const uint32_t T_BANDBREITE[] = { 8000000, 7000000, 6000000, 5000000 };

int tvs_si_nit(const uint8_t *s, int n, char *netzname, size_t nn, tvs_nit_ts_t *ts, int *ts_n, int ts_max,
               tvs_lcn_t *lcn, int *lcn_n, int lcn_max)
{
    int l;
    const uint8_t *p = nutzdaten(s, n, 0x40, 0x40, &l);
    if(!p || l < 4) return -1;
    int nd = (int)(U16(p) & 0x0FFF);
    if(2 + nd + 2 > l) return -1;
    for(int m = 0; m + 2 <= nd;) {
        int tag = p[2 + m], ml = p[3 + m];
        if(m + 2 + ml > nd) break;
        if(tag == 0x40 && netzname) tvs_dvb_text(p + 4 + m, ml, netzname, nn);
        m += 2 + ml;
    }
    int i = 2 + nd;
    int tl = (int)(U16(p + i) & 0x0FFF);
    i += 2;
    if(i + tl > l) return -1;
    int ende = i + tl;
    while(i + 6 <= ende) {
        unsigned tsid = U16(p + i), onid = U16(p + i + 2);
        int dl = (int)(U16(p + i + 4) & 0x0FFF);
        const uint8_t *d = p + i + 6;
        if(i + 6 + dl > ende) return -1;
        tvs_nit_ts_t e;
        memset(&e, 0, sizeof(e));
        e.onid = (uint16_t)onid; e.tsid = (uint16_t)tsid;
        e.abstimmung.plp = -1;
        for(int m = 0; m + 2 <= dl;) {
            int tag = d[m], ml = d[m + 1];
            const uint8_t *dd = d + m + 2;
            if(m + 2 + ml > dl) break;
            tvs_abstimmung_t *a = &e.abstimmung;
            if(tag == 0x43 && ml >= 11) {           /* satellite_delivery_system_descriptor */
                a->frequenz_khz = bcd_zahl(dd, 8) * 10;           /* Einheit 10 kHz */
                int pol = (dd[6] >> 5) & 3;
                a->polarisation = "HVLR"[pol];
                int s2 = (dd[6] >> 2) & 1, mod = dd[6] & 3;
                a->system = s2 ? TVS_SYS_DVBS2 : TVS_SYS_DVBS;
                a->modulation = mod == 1 ? TVS_MOD_QPSK : mod == 2 ? TVS_MOD_8PSK : mod == 3 ? TVS_MOD_QAM16 : TVS_MOD_AUTO;
                a->symbolrate = bcd_zahl(dd + 7, 7) * 100;         /* Einheit 100 Symbole/s */
                e.gueltig = a->frequenz_khz && a->symbolrate;
            } else if(tag == 0x44 && ml >= 11) {    /* cable_delivery_system_descriptor */
                a->system = TVS_SYS_DVBC;
                a->frequenz_khz = bcd_zahl(dd, 8) / 10;            /* Einheit 100 Hz */
                int mod = dd[6];
                a->modulation = mod < 6 ? KABEL_MOD[mod] : TVS_MOD_AUTO;
                a->symbolrate = bcd_zahl(dd + 7, 7) * 100;
                e.gueltig = a->frequenz_khz && a->symbolrate;
            } else if(tag == 0x5A && ml >= 11) {    /* terrestrial_delivery_system_descriptor */
                a->system = TVS_SYS_DVBT;
                uint32_t f10 = (uint32_t)dd[0] << 24 | (uint32_t)dd[1] << 16 | (uint32_t)dd[2] << 8 | dd[3];
                a->frequenz_khz = f10 / 100;                       /* Einheit 10 Hz */
                int bb = (dd[4] >> 5) & 7;
                a->bandbreite_hz = bb < 4 ? T_BANDBREITE[bb] : 0;
                a->modulation = TVS_MOD_AUTO;
                e.gueltig = a->frequenz_khz > 0;
            } else if(tag == 0x7F && ml >= 4 && dd[0] == 0x04) {  /* T2_delivery_system_descriptor */
                a->system = TVS_SYS_DVBT2;
                a->plp = dd[1];
                if(ml >= 6) {
                    static const uint32_t T2_BB[] = { 8000000, 7000000, 6000000, 5000000, 10000000, 1712000 };
                    int bb = (dd[4] >> 2) & 0x0F;
                    a->bandbreite_hz = bb < 6 ? T2_BB[bb] : 0;
                    int tfs = dd[5] & 1;
                    if(!tfs && ml >= 6 + 2 + 4) {
                        const uint8_t *z = dd + 6 + 2;
                        a->frequenz_khz = ((uint32_t)z[0] << 24 | (uint32_t)z[1] << 16 | (uint32_t)z[2] << 8 | z[3]) / 100;
                    }
                }
                a->modulation = TVS_MOD_AUTO;
                e.gueltig = a->frequenz_khz > 0;
            } else if(tag == 0x83 && lcn && lcn_n) {   /* logical_channel_descriptor (EACEM/EICTA) */
                for(int k = 0; k + 4 <= ml && *lcn_n < lcn_max; k += 4) {
                    tvs_lcn_t *c = &lcn[(*lcn_n)++];
                    c->onid = (uint16_t)onid; c->tsid = (uint16_t)tsid; c->sid = (uint16_t)U16(dd + k);
                    c->lcn = (int)(U16(dd + k + 2) & 0x03FF);
                }
            }
            m += 2 + ml;
        }
        if(ts && ts_n && *ts_n < ts_max) ts[(*ts_n)++] = e;
        i += 6 + dl;
    }
    return 0;
}

int tvs_si_eit(const uint8_t *s, int n, tvs_epg_ereignis_t *e, int max)
{
    int l;
    const uint8_t *p = nutzdaten(s, n, 0x4E, 0x6F, &l);
    if(!p || l < 6) return -1;
    unsigned sid = U16(s + 3), tsid = U16(p), onid = U16(p + 2);
    int k = 0;
    for(int i = 6; i + 12 <= l;) {
        int dl = (int)(U16(p + i + 10) & 0x0FFF);
        if(i + 12 + dl > l) return -1;
        if(k < max) {
            tvs_epg_ereignis_t *z = &e[k];
            memset(z, 0, sizeof(*z));
            z->onid = (uint16_t)onid; z->tsid = (uint16_t)tsid; z->sid = (uint16_t)sid;
            z->ereignis = (uint16_t)U16(p + i);
            z->beginn = tvs_dvb_zeit(p + i + 2);
            z->dauer = tvs_dvb_dauer(p + i + 7);
            const uint8_t *d = p + i + 12;
            for(int m = 0; m + 2 <= dl;) {
                int tag = d[m], ml = d[m + 1];
                const uint8_t *dd = d + m + 2;
                if(m + 2 + ml > dl) break;
                if(tag == 0x4D && ml >= 5 && !z->titel[0]) {   /* short_event_descriptor */
                    sprache(z->sprache, dd);
                    int tl = dd[3];
                    if(4 + tl + 1 <= ml) {
                        tvs_dvb_text(dd + 4, tl, z->titel, sizeof(z->titel));
                        int xl = dd[4 + tl];
                        if(5 + tl + xl <= ml) tvs_dvb_text(dd + 5 + tl, xl, z->text, sizeof(z->text));
                    }
                }
                m += 2 + ml;
            }
            if(z->beginn >= 0 && z->dauer >= 0) k++;
        }
        i += 12 + dl;
    }
    return k;
}

long long tvs_si_zeit(const uint8_t *s, int n)
{
    if(n < 8 || (s[0] != 0x70 && s[0] != 0x73)) return -1;
    if(3 + (((s[1] & 0x0F) << 8) | s[2]) != n) return -1;
    return tvs_dvb_zeit(s + 3);
}
