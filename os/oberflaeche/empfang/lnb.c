/* Abstimmauftrag: aus Senderangaben die Werte fuer den Treiber bilden. Satellit: Universal-LNB (Ku-Band) oder
 * Einband-LNB, Zwischenfrequenz 950..2150 MHz, Spannung fuer die Polarisation, 22-kHz-Ton fuer das obere Band und
 * DiSEqC 1.0 ("committed switch", EN 50494 nicht). Gleich fuer alle Adapter, damit die Simulation dieselben
 * Rechenwege prueft wie echter Empfang. */
#include <stdio.h>
#include <string.h>
#include "tvs_empfang.h"

void tvs_lnb_universal(tvs_lnb_t *l, int diseqc)
{
    l->lof_tief_khz = 9750000;
    l->lof_hoch_khz = 10600000;
    l->umschalt_khz = 11700000;
    l->diseqc = diseqc;
}

int tvs_frequenz_gueltig(tvs_weg_t w, uint32_t khz)
{
    switch(w) {
        case TVS_WEG_SATELLIT: return (khz >= 10700000 && khz <= 12750000) || (khz >= 3400000 && khz <= 4200000);
        case TVS_WEG_KABEL: return khz >= 47000 && khz <= 1002000;
        case TVS_WEG_ANTENNE: return (khz >= 174000 && khz <= 230000) || (khz >= 470000 && khz <= 862000);
        case TVS_WEG_DAB: return khz >= 174000 && khz <= 240000;
        default: return 0;
    }
}

static int fehler(char *grund, size_t n, const char *t)
{
    if(grund && n) tvs_kopiere(grund, n, t);
    return -1;
}

int tvs_auftrag_bilde(const tvs_abstimmung_t *a, const tvs_lnb_t *lnb, tvs_auftrag_t *z, char *grund, size_t n)
{
    memset(z, 0, sizeof(*z));
    if(a->system >= TVS_SYS_ANZAHL) return fehler(grund, n, "empfang_system_unbekannt");
    tvs_weg_t w = tvs_system_weg(a->system);
    if(!tvs_frequenz_gueltig(w, a->frequenz_khz)) return fehler(grund, n, "empfang_frequenz_bereich");
    z->system = a->system;
    z->symbolrate = a->symbolrate;
    z->modulation = a->modulation;
    z->bandbreite_hz = a->bandbreite_hz;
    z->plp = a->plp;
    z->frequenz_khz = a->frequenz_khz;
    if(w != TVS_WEG_SATELLIT) return 0;

    if(!lnb || !lnb->lof_tief_khz) return fehler(grund, n, "empfang_lnb_fehlt");
    if(a->symbolrate < 1000000 || a->symbolrate > 45000000) return fehler(grund, n, "empfang_symbolrate_bereich");
    char pol = a->polarisation;
    if(pol != 'H' && pol != 'V' && pol != 'L' && pol != 'R') return fehler(grund, n, "empfang_polarisation_fehlt");
    int hoch = lnb->lof_hoch_khz && a->frequenz_khz >= lnb->umschalt_khz;
    uint32_t lof = hoch ? lnb->lof_hoch_khz : lnb->lof_tief_khz;
    /* Ku-Band: ZF = f - LOF; C-Band-LNB (LOF ueber der Frequenz, z. B. 5150 MHz): ZF = LOF - f */
    uint32_t zf = a->frequenz_khz >= lof ? a->frequenz_khz - lof : lof - a->frequenz_khz;
    if(zf < 950000 || zf > 2150000) return fehler(grund, n, "empfang_zf_bereich");
    int horizontal = pol == 'H' || pol == 'L';
    z->frequenz_khz = zf;
    z->spannung = horizontal ? 18 : 13;
    z->ton22 = hoch;
    if(lnb->diseqc >= 0) {
        if(lnb->diseqc > 3) return fehler(grund, n, "empfang_diseqc_bereich");
        /* Rahmen E0 (Master, ohne Antwort), Adresse 10 (alle LNB/Schalter), Befehl 38 (Write N0),
         * Daten F0 | Eingang<<2 | Polarisation horizontal<<1 | oberes Band */
        z->diseqc[0] = 0xE0;
        z->diseqc[1] = 0x10;
        z->diseqc[2] = 0x38;
        z->diseqc[3] = (uint8_t)(0xF0 | (lnb->diseqc << 2) | (horizontal ? 2 : 0) | (hoch ? 1 : 0));
        z->diseqc_n = 4;
    }
    return 0;
}
