/* Einheitstests der Empfangsschicht (os/oberflaeche/empfang) gegen die simulierte Anlage.
 * Aufruf: empfang_test TESTDATENORDNER ARBEITSORDNER   (Testdaten von medien/erzeuge-dvb.py)
 * Erwartungswerte stammen aus den Normen (CRC-Pruefwert, MJD-Beispiel aus EN 300 468 Anhang C, DiSEqC 1.0) und
 * aus der Beschreibung der Testnetze, nicht aus dem C-Leser selbst. */
#define _DEFAULT_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include "empfang/tvs_empfang.h"

const char *tvs_tuner_sim_letzter(tvs_tuner_t *t);

static int nr, fehler;
static void ok(int bedingung, const char *name)
{
    nr++;
    printf("%sok %d - %s\n", bedingung ? "" : "not ", nr, name);
    if(!bedingung) fehler = 1;
}

static const char *daten, *arbeit;
static tvs_senderliste_t liste, liste_b;
static tvs_epg_t epg;

static const tvs_sender_t *suche(const tvs_senderliste_t *l, const char *name)
{
    for(int i = 0; i < l->n; i++) if(!strcmp(l->s[i].name, name)) return &l->s[i];
    return NULL;
}

static tvs_suchauftrag_t auftrag(tvs_weg_t w, tvs_suchart_t art)
{
    tvs_suchauftrag_t a;
    memset(&a, 0, sizeof(a));
    a.weg = w;
    a.art = art;
    a.warte_sperre_ms = 200;
    a.warte_tabelle_ms = 500;
    a.mit_epg = 1;
    tvs_lnb_universal(&a.lnb, -1);
    return a;
}

static int suchlauf(tvs_tuner_t *t, const tvs_suchauftrag_t *a, tvs_suchstand_t *st, tvs_senderliste_t *l)
{
    memset(st, 0, sizeof(*st));
    tvs_liste_leer(l);
    return tvs_suchlauf(&tvs_tuner_sim, t, a, st, l, &epg);
}

static void test_grundlagen(void)
{
    printf("# Grundlagen\n");
    ok(tvs_crc32_mpeg((const uint8_t *)"123456789", 9) == 0x0376E6E7u, "CRC-32/MPEG-2 Pruefwert");
    char z[128];
    const uint8_t t6937[] = { 'G', 'r', 0xC8, 'u', 0xFB, 'e', ' ', 0xC2, 'e', 0x8A, 'x' };
    tvs_dvb_text(t6937, sizeof(t6937), z, sizeof(z));
    ok(!strcmp(z, "Grüße é\nx"), "ISO 6937: Akzent + Buchstabe, sz, Zeilenumbruch");
    const uint8_t tutf[] = { 0x15, 'C', 'a', 'f', 0xC3, 0xA9 };
    tvs_dvb_text(tutf, sizeof(tutf), z, sizeof(z));
    ok(!strcmp(z, "Café"), "UTF-8 (0x15)");
    const uint8_t tlat[] = { 0x10, 0x00, 0x01, 0xD6, 'l' };
    tvs_dvb_text(tlat, sizeof(tlat), z, sizeof(z));
    ok(!strcmp(z, "Öl"), "ISO 8859-1 (0x10 0x00 0x01)");
    const uint8_t tkyr[] = { 0x01, 0xB0, 0xD1 };
    tvs_dvb_text(tkyr, sizeof(tkyr), z, sizeof(z));
    ok(!strcmp(z, "Аб"), "ISO 8859-5 (0x01)");
    const uint8_t tklein[] = { 0x15, 'a', 'b', 'c', 'd', 'e', 'f' };
    tvs_dvb_text(tklein, sizeof(tklein), z, 4);
    ok(!strcmp(z, "abc"), "Text wird am Pufferende abgeschnitten");
    /* EN 300 468 Anhang C: 1993-10-13 12:45:00 = MJD 0xC079, BCD 12 45 00 */
    const uint8_t mjd[] = { 0xC0, 0x79, 0x12, 0x45, 0x00 };
    ok(tvs_dvb_zeit(mjd) == 750516300LL, "MJD und BCD nach UTC");
    const uint8_t mjd_falsch[] = { 0xC0, 0x79, 0x12, 0x4A, 0x00 };
    ok(tvs_dvb_zeit(mjd_falsch) == -1, "ungueltige BCD-Zeit abgewiesen");
    const uint8_t dauer[] = { 0x01, 0x30, 0x00 };
    ok(tvs_dvb_dauer(dauer) == 5400, "Dauer BCD");
}

static void test_lnb(void)
{
    printf("# LNB und DiSEqC (Universal-LNB 9750/10600, Umschaltung 11700 MHz)\n");
    tvs_lnb_t l;
    tvs_auftrag_t a;
    char g[48];
    tvs_abstimmung_t ab = { TVS_SYS_DVBS2, 11494000, 22000000, 'H', TVS_MOD_8PSK, 0, -1 };
    tvs_lnb_universal(&l, 0);
    ok(tvs_auftrag_bilde(&ab, &l, &a, g, sizeof(g)) == 0 && a.frequenz_khz == 1744000 && a.spannung == 18 && !a.ton22 &&
       a.diseqc_n == 4 && a.diseqc[0] == 0xE0 && a.diseqc[1] == 0x10 && a.diseqc[2] == 0x38 && a.diseqc[3] == 0xF2,
       "11494 H unteres Band: ZF 1744 MHz, 18 V, Ton aus, DiSEqC E0 10 38 F2");
    ab.frequenz_khz = 12188000;
    ok(tvs_auftrag_bilde(&ab, &l, &a, g, sizeof(g)) == 0 && a.frequenz_khz == 1588000 && a.ton22 && a.diseqc[3] == 0xF3,
       "12188 H oberes Band: ZF 1588 MHz, Ton an, F3");
    tvs_lnb_universal(&l, 1);
    ab.frequenz_khz = 11700000; ab.polarisation = 'V';
    ok(tvs_auftrag_bilde(&ab, &l, &a, g, sizeof(g)) == 0 && a.frequenz_khz == 1100000 && a.spannung == 13 && a.ton22 &&
       a.diseqc[3] == 0xF5, "11700 V genau an der Grenze: oberes Band, Eingang 2 (B): F5");
    tvs_lnb_universal(&l, -1);
    ab.frequenz_khz = 10729000;
    ok(tvs_auftrag_bilde(&ab, &l, &a, g, sizeof(g)) == 0 && a.frequenz_khz == 979000 && a.diseqc_n == 0,
       "ohne DiSEqC kein Befehl");
    ab.frequenz_khz = 9000000;
    ok(tvs_auftrag_bilde(&ab, &l, &a, g, sizeof(g)) != 0 && !strcmp(g, "empfang_frequenz_bereich"), "Frequenz ausserhalb abgewiesen");
    ab.frequenz_khz = 11494000; ab.polarisation = 0;
    ok(tvs_auftrag_bilde(&ab, &l, &a, g, sizeof(g)) != 0 && !strcmp(g, "empfang_polarisation_fehlt"), "Polarisation fehlt");
    ab.polarisation = 'H';
    ok(tvs_auftrag_bilde(&ab, NULL, &a, g, sizeof(g)) != 0 && !strcmp(g, "empfang_lnb_fehlt"), "Satellit ohne LNB-Angabe");
    tvs_abstimmung_t c = { TVS_SYS_DVBC, 2000000, 6900000, 0, TVS_MOD_AUTO, 0, -1 };
    ok(tvs_auftrag_bilde(&c, NULL, &a, g, sizeof(g)) != 0, "Kabel 2 GHz abgewiesen");
}

static void fang(const uint8_t *sek, int n, void *ctx) { (void)sek; ((int *)ctx)[0]++; ((int *)ctx)[1] = n; }

static void test_sammler(void)
{
    printf("# TS-Pakete zu Sektionen\n");
    /* Eine 400-Byte-Sektion (Tabelle 0x50) ueber drei Pakete, gueltige CRC */
    uint8_t s[400];
    memset(s, 0x33, sizeof(s));
    s[0] = 0x50; s[1] = 0xF0 | ((400 - 3) >> 8); s[2] = (400 - 3) & 0xFF;
    s[3] = 0; s[4] = 1; s[5] = 0xC1; s[6] = 0; s[7] = 0;
    uint32_t c = tvs_crc32_mpeg(s, 396);
    s[396] = c >> 24; s[397] = c >> 16; s[398] = c >> 8; s[399] = c;
    ok(tvs_sektion_gueltig(s, 400), "eigene Sektion gueltig");
    uint8_t p[3][188];
    int pos = 0;
    for(int i = 0; i < 3; i++) {
        memset(p[i], 0xFF, 188);
        p[i][0] = 0x47; p[i][1] = (i == 0 ? 0x40 : 0) | 0x00; p[i][2] = 0x12; p[i][3] = 0x10 | i;
        int off = 4;
        if(i == 0) p[i][off++] = 0;
        int n = 188 - off;
        if(n > 400 - pos) n = 400 - pos;
        memcpy(p[i] + off, s + pos, (size_t)n);
        pos += n;
    }
    struct { int anzahl, laenge; } z = { 0, 0 };
    tvs_sektionssammler_t sm;
    tvs_sammler_start(&sm, 0x12);
    for(int i = 0; i < 3; i++) tvs_sammler_paket(&sm, p[i], fang, &z);
    ok(z.anzahl == 1 && z.laenge == 400, "Sektion ueber drei Pakete zusammengesetzt");
    z.anzahl = 0;
    tvs_sammler_start(&sm, 0x12);
    tvs_sammler_paket(&sm, p[0], fang, &z);
    tvs_sammler_paket(&sm, p[0], fang, &z);   /* doppeltes Paket */
    tvs_sammler_paket(&sm, p[1], fang, &z);
    tvs_sammler_paket(&sm, p[2], fang, &z);
    ok(z.anzahl == 1, "doppeltes Paket (gleicher Zaehler) ignoriert");
    z.anzahl = 0;
    tvs_sammler_start(&sm, 0x12);
    tvs_sammler_paket(&sm, p[0], fang, &z);
    tvs_sammler_paket(&sm, p[2], fang, &z);   /* Luecke */
    ok(z.anzahl == 0, "Zaehlerluecke: angefangene Sektion verworfen");
    uint8_t q[188];
    memcpy(q, p[1], 188);
    q[1] |= 0x80;                             /* transport_error_indicator */
    z.anzahl = 0;
    tvs_sammler_start(&sm, 0x12);
    tvs_sammler_paket(&sm, p[0], fang, &z);
    tvs_sammler_paket(&sm, q, fang, &z);
    tvs_sammler_paket(&sm, p[2], fang, &z);
    ok(z.anzahl == 0, "Paket mit Fehlerkennung verwirft die Sektion");
    s[100] ^= 1;
    ok(!tvs_sektion_gueltig(s, 400), "CRC-Fehler erkannt");
}

static void test_antenne(tvs_tuner_t *t)
{
    printf("# Antenne DVB-T/T2, automatischer Suchlauf\n");
    tvs_suchauftrag_t a = auftrag(TVS_WEG_ANTENNE, TVS_SUCHE_AUTOMATISCH);
    tvs_suchstand_t st;
    tvs_epg_leer(&epg);
    int r = suchlauf(t, &a, &st, &liste);
    ok(r == 0 && st.tv == 5 && st.radio == 1, "5 TV- und 1 Radiosender gefunden");
    ok(st.transponder == 3, "3 Transponder eingerastet (474 T2, 538 T2, 177,5 T)");
    ok(st.schritte == 2 * (8 + 49), "Plan: VHF 5-12 und UHF 21-69, je T2 und T");
    ok(liste.n == 6 && !strcmp(liste.s[0].name, "TVS Antenne Eins HD") && liste.s[0].lcn == 1 &&
       !strcmp(liste.s[4].name, "TVS VHF Test") && liste.s[5].lcn == 101, "Reihenfolge nach logischer Kanalnummer");
    const tvs_sender_t *e = suche(&liste, "TVS Antenne Eins HD");
    ok(e && e->abstimmung.system == TVS_SYS_DVBT2 && e->abstimmung.frequenz_khz == 474000 && !strcmp(e->video_codec, "hevc") &&
       e->ton_n == 2 && !strcmp(e->ton[0].codec, "eac3") && e->ut_n == 1 && !strcmp(e->ut[0].codec, "dvbsub"),
       "Eins HD: DVB-T2 474 MHz, HEVC, 2 Tonspuren, DVB-Untertitel");
    const tvs_sender_t *v = suche(&liste, "TVS VHF Test");
    ok(v && v->abstimmung.system == TVS_SYS_DVBT && v->abstimmung.frequenz_khz == 177500 && v->abstimmung.bandbreite_hz == 7000000,
       "VHF: DVB-T 177,5 MHz, 7 MHz");
    ok(!suche(&liste, "TVS Defekt"), "kein Sender aus fremdem Netz");
}

static void test_kabel(tvs_tuner_t *t)
{
    printf("# Kabel DVB-C, automatischer und manueller Suchlauf\n");
    tvs_suchauftrag_t a = auftrag(TVS_WEG_KABEL, TVS_SUCHE_AUTOMATISCH);
    tvs_suchstand_t st;
    int r = suchlauf(t, &a, &st, &liste);
    ok(r == 0 && st.tv == 4 && st.radio == 1, "4 TV- und 1 Radiosender gefunden");
    ok(st.datenfehler == 1, "450 MHz: eingerastet, Daten unbrauchbar (Datenfehler gezaehlt)");
    tvs_sender_t defekt;
    memset(&defekt, 0, sizeof(defekt));
    defekt.abstimmung = (tvs_abstimmung_t){ TVS_SYS_DVBC, 450000, 6900000, 0, TVS_MOD_AUTO, 0, -1 };
    defekt.position = -1;
    tvs_empfangsstatus_t des;
    uint8_t sek[4096 + 3];
    int sperre = tvs_empfang_stimme_sender(&tvs_tuner_sim, t, &defekt, NULL, 200, &des, NULL) == 0 && des.sperre;
    int pat = tvs_tuner_sim.sektion(t, 0x00, 0x00, 0xFF, sek, (int)sizeof(sek), 200);
    ok(sperre && pat == 0 && tvs_tuner_sim.crc_fehler(t) > 0, "450 MHz direkt: Sperre, PAT mit falscher CRC verworfen und gezaehlt");
    ok(!suche(&liste, "TVS Defekt"), "Sender mit fehlerhaften Tabellen nicht uebernommen");
    const tvs_sender_t *k4 = suche(&liste, "TVS Kabel 4");
    ok(k4 && k4->abstimmung.symbolrate == 6875000 && k4->abstimmung.frequenz_khz == 602000, "602 MHz mit Symbolrate 6875");
    tvs_suchauftrag_t m = auftrag(TVS_WEG_KABEL, TVS_SUCHE_MANUELL);
    m.manuell = (tvs_abstimmung_t){ TVS_SYS_DVBC, 346000, 6900000, 0, TVS_MOD_QAM64, 0, -1 };
    r = suchlauf(t, &m, &st, &liste);
    ok(r == 0 && st.tv == 1 && st.radio == 1 && suche(&liste, "TVS Kabel Radio"), "manuell 346 MHz QAM64: 1 TV, 1 Radio");
    m.manuell.symbolrate = 6875000;
    r = suchlauf(t, &m, &st, &liste);
    ok(r == 0 && st.tv == 0 && st.ohne_signal == 1, "manuell mit falscher Symbolrate: kein Empfang");
    m.manuell.symbolrate = 6900000;
    m.manuell.modulation = TVS_MOD_QAM256;
    r = suchlauf(t, &m, &st, &liste);
    ok(st.ohne_signal == 1, "manuell mit falscher Modulation: kein Empfang");
    tvs_suchauftrag_t netz = auftrag(TVS_WEG_KABEL, TVS_SUCHE_NETZ);
    netz.manuell = (tvs_abstimmung_t){ TVS_SYS_DVBC, 330000, 6900000, 0, TVS_MOD_AUTO, 0, -1 };
    r = suchlauf(t, &netz, &st, &liste);
    ok(r == 0 && st.transponder == 3 && st.tv == 4 && st.schritte == 3, "Netzsuche ab 330 MHz: 3 Transponder aus der NIT");
}

static void test_satellit(tvs_tuner_t *t)
{
    printf("# Satellit DVB-S/S2 mit DiSEqC, Netzsuche\n");
    tvs_suchauftrag_t a = auftrag(TVS_WEG_SATELLIT, TVS_SUCHE_AUTOMATISCH);
    tvs_lnb_universal(&a.lnb, 0);
    a.manuell = (tvs_abstimmung_t){ TVS_SYS_DVBS2, 11494000, 22000000, 'H', TVS_MOD_AUTO, 0, -1 };
    tvs_suchstand_t st;
    tvs_epg_leer(&epg);
    int r = suchlauf(t, &a, &st, &liste);
    ok(r == 0 && st.transponder == 3 && st.tv == 6 && st.radio == 3 && st.sonst == 1, "Position A: 3 Transponder, 6 TV, 3 Radio, 1 Datendienst nicht gelistet");
    ok(!strcmp(st.netzname, "TVS Testsatellit A"), "Netzname aus der NIT");
    ok(strstr(tvs_tuner_sim_letzter(t), "diseqc=E0 10 38 F") != NULL, "Abstimmung mit DiSEqC-Befehl");
    ok(suche(&liste, "Grüße aus Köln") && suche(&liste, "Café Ñandú") && suche(&liste, "Radio Österreich-Test"),
       "Namen in ISO 6937, UTF-8 und ISO 8859-1 richtig gelesen");
    const tvs_sender_t *p = suche(&liste, "TVS Pay");
    ok(p && p->verschluesselt, "verschluesselter Sender gekennzeichnet");
    const tvs_sender_t *e = suche(&liste, "TVS Eins HD");
    ok(e && e->ton_n == 2 && !strcmp(e->ton[0].sprache, "deu") && !strcmp(e->ton[1].sprache, "eng") &&
       !strcmp(e->ton[1].codec, "ac3") && e->position == 0 && e->abstimmung.system == TVS_SYS_DVBS2, "Eins HD: Deutsch MPEG, Englisch AC-3, Position A");
    const tvs_sender_t *g = suche(&liste, "Grüße aus Köln");
    ok(g && g->ut_n == 1 && !strcmp(g->ut[0].codec, "teletext"), "Videotext-Untertitel erkannt");
    const tvs_sender_t *c = suche(&liste, "Café Ñandú");
    ok(c && !strcmp(c->video_codec, "hevc") && c->ton_n == 1 && !strcmp(c->ton[0].codec, "eac3"), "HEVC und E-AC-3");
    const tvs_sender_t *rk = suche(&liste, "TVS Radio Klassik");
    ok(rk && rk->art == TVS_DIENST_RADIO && rk->video_pid == 0, "Radiosender ohne Bild");

    printf("# Programmfuehrer aus EIT und TDT\n");
    struct tm basis = { .tm_year = 126, .tm_mon = 11, .tm_mday = 1, .tm_hour = 18 };
    long long b = (long long)timegm(&basis);
    ok(epg.zeit_strom == b + 20 * 60, "Uhrzeit aus der TDT (18:20 UTC)");
    const tvs_epg_ereignis_t *j = tvs_epg_jetzt(&epg, e, epg.zeit_strom), *d = tvs_epg_danach(&epg, e, epg.zeit_strom);
    ok(j && !strcmp(j->titel, "Nachrichten") && j->beginn == b && j->dauer == 2700, "jetzt: Nachrichten 18:00, 45 min");
    ok(j && !strcmp(j->text, "Aktuelle Meldungen und Wetter für morgen."), "Beschreibung mit Umlaut");
    ok(d && !strcmp(d->titel, "Reportage") && d->beginn == b + 2700, "danach: Reportage 18:45");
    const tvs_epg_ereignis_t *liste_e[16];
    int n = tvs_epg_liste(&epg, e, epg.zeit_strom, liste_e, 16);
    ok(n == 5 && !strcmp(liste_e[4]->titel, "Spätausgabe"), "Zeitplan ab jetzt: 5 Sendungen, zeitlich sortiert");
    const tvs_epg_ereignis_t *cj = tvs_epg_jetzt(&epg, c, epg.zeit_strom);
    ok(cj && !strcmp(cj->titel, "Nachrichten – Café Ñandú"), "EPG-Titel in UTF-8 (Gedankenstrich, nicht in ISO 6937)");

    printf("# Position B (DiSEqC-Eingang 2)\n");
    tvs_suchauftrag_t bpos = auftrag(TVS_WEG_SATELLIT, TVS_SUCHE_NETZ);
    tvs_lnb_universal(&bpos.lnb, 1);
    bpos.manuell = (tvs_abstimmung_t){ TVS_SYS_DVBS2, 11700000, 27500000, 'V', TVS_MOD_AUTO, 0, -1 };
    r = suchlauf(t, &bpos, &st, &liste);
    const tvs_sender_t *bs = suche(&liste, "TVS B Sport");
    ok(r == 0 && st.tv == 2 && st.radio == 1 && bs && bs->position == 1 && bs->abstimmung.frequenz_khz == 10950000,
       "B: 11700 V (oberes Band) und 10950 H aus der NIT, Position 1");
    ok(bs && bs->ton_n == 2, "B Sport: zwei Tonspuren");
    liste_b = liste;
    tvs_lnb_universal(&bpos.lnb, 0);
    r = suchlauf(t, &bpos, &st, &liste);
    ok(st.tv == 0 && st.ohne_signal == 1, "falscher DiSEqC-Eingang: kein Empfang");
    tvs_suchauftrag_t ein = auftrag(TVS_WEG_SATELLIT, TVS_SUCHE_MANUELL);
    tvs_lnb_universal(&ein.lnb, 0);
    ein.lnb.lof_hoch_khz = 0;           /* Einband-LNB 9750 MHz: 12188 MHz ergaebe ZF 2438 MHz */
    ein.manuell = (tvs_abstimmung_t){ TVS_SYS_DVBS, 12188000, 27500000, 'H', TVS_MOD_AUTO, 0, -1 };
    r = suchlauf(t, &ein, &st, &liste);
    ok(st.tv == 0 && !strcmp(st.grund, "empfang_zf_bereich"), "Einband-LNB: Transponder ausserhalb des ZF-Fensters abgewiesen");
}

static void test_liste(void)
{
    printf("# Senderliste: Favoriten, Filter, Speicherformat\n");
    tvs_senderliste_t *l = calloc(1, sizeof(*l)), *m = calloc(1, sizeof(*m));
    char *text = malloc(1 << 20);
    *l = liste_b;                       /* Ergebnis Position B */
    for(int i = 0; i < l->n; i++) if(!strcmp(l->s[i].name, "TVS B Radio")) l->s[i].favorit = 1;
    int idx[64];
    ok(tvs_liste_filter(l, TVS_DIENST_TV, 0, idx, 64) == 2 && tvs_liste_filter(l, TVS_DIENST_RADIO, 0, idx, 64) == 1 &&
       tvs_liste_filter(l, -1, 1, idx, 64) == 1, "Filter Fernsehen, Radio, Favoriten");
    int n = tvs_liste_text(l, text, 1 << 20);
    ok(n > 0 && tvs_liste_lies(m, text) == 0 && m->n == l->n, "Text schreiben und lesen");
    int gleich = m->n == l->n;
    for(int i = 0; gleich && i < l->n; i++)
        gleich = !strcmp(m->s[i].name, l->s[i].name) && m->s[i].sid == l->s[i].sid && m->s[i].favorit == l->s[i].favorit &&
                 m->s[i].abstimmung.frequenz_khz == l->s[i].abstimmung.frequenz_khz && m->s[i].position == l->s[i].position &&
                 m->s[i].ton_n == l->s[i].ton_n && m->s[i].abstimmung.polarisation == l->s[i].abstimmung.polarisation;
    ok(gleich, "alle Felder nach dem Lesen gleich");
    char *p = strstr(text, "TVS B Sport");
    if(p) p[4] = 'X';
    tvs_senderliste_t vorher = *m;
    ok(tvs_liste_lies(m, text) != 0 && m->n == vorher.n, "veraenderte Datei abgewiesen, Liste unveraendert");
    ok(tvs_liste_lies(m, "tvs-senderliste 1\nende 0 00000000\n") != 0, "falsche Pruefsumme abgewiesen");
    /* Erneuter Suchlauf behaelt Favorit und Spurwahl */
    tvs_sender_t neu = l->s[0];
    for(int i = 0; i < l->n; i++) if(l->s[i].favorit) neu = l->s[i];
    neu.favorit = 0;
    tvs_liste_neu(l, &neu);
    int fav = 0;
    for(int i = 0; i < l->n; i++) fav += l->s[i].favorit;
    ok(fav == 1 && l->n == vorher.n, "Suchlauf ersetzt Sender, Favorit bleibt");
    tvs_liste_entferne_weg(l, TVS_WEG_SATELLIT);
    ok(l->n == 0, "Sender eines Empfangswegs entfernen");
    free(l); free(m); free(text);
}

static void test_varianten(const char *ordner)
{
    printf("# Tuner ohne DVB-T2, DAB, fehlende Anlage\n");
    char pfad[512], z[1024];
    snprintf(pfad, sizeof(pfad), "%s/nur-t", arbeit);
    snprintf(z, sizeof(z), "mkdir -p %s", pfad);
    if(system(z) != 0) { ok(0, "Arbeitsordner"); return; }
    snprintf(z, sizeof(z), "sed -e 's/^systeme .*/systeme dvbt/' -e 's#\\(^tp .* \\)\\([a-z].*\\.ts\\)$#\\1%s/\\2#' %s/anlage.conf > %s/anlage.conf",
             ordner, ordner, pfad);
    if(system(z) != 0) { ok(0, "Variante anlegen"); return; }
    char grund[48];
    tvs_tuner_t *t = tvs_tuner_sim.oeffne(pfad, grund, sizeof(grund));
    ok(t && tvs_tuner_sim.systeme(t) == TVS_SYS_BIT(TVS_SYS_DVBT), "Tuner meldet nur DVB-T");
    if(t) {
        tvs_suchauftrag_t a = auftrag(TVS_WEG_ANTENNE, TVS_SUCHE_AUTOMATISCH);
        tvs_suchstand_t st;
        int r = suchlauf(t, &a, &st, &liste);
        ok(r == 0 && st.tv == 1 && suche(&liste, "TVS VHF Test") && st.schritte == 8 + 49, "nur DVB-T: Plan ohne T2, nur VHF-Sender");
        tvs_suchauftrag_t d = auftrag(TVS_WEG_DAB, TVS_SUCHE_AUTOMATISCH);
        r = suchlauf(t, &d, &st, &liste);
        ok(r != 0 && !strcmp(st.grund, "empfang_dab_nicht_umgesetzt") && liste.n == 0, "DAB: ehrlich nicht umgesetzt, keine Sender");
        tvs_suchauftrag_t k = auftrag(TVS_WEG_KABEL, TVS_SUCHE_AUTOMATISCH);
        r = suchlauf(t, &k, &st, &liste);
        ok(r != 0 && !strcmp(st.grund, "empfang_kein_plan"), "Kabel ohne DVB-C-Tuner: kein Plan");
        tvs_tuner_sim.schliesse(t);
    }
    ok(!tvs_tuner_sim.oeffne("/nicht/vorhanden", grund, sizeof(grund)) && !strcmp(grund, "empfang_testanlage_fehlt"),
       "fehlende Anlage gemeldet");
}

static void test_abbruch_und_sender(tvs_tuner_t *t)
{
    printf("# Abbruch, Sender abstimmen, schwaches Signal\n");
    tvs_suchauftrag_t a = auftrag(TVS_WEG_ANTENNE, TVS_SUCHE_AUTOMATISCH);
    tvs_suchstand_t st;
    memset(&st, 0, sizeof(st));
    st.abbrechen = 1;
    tvs_liste_leer(&liste);
    int r = tvs_suchlauf(&tvs_tuner_sim, t, &a, &st, &liste, NULL);
    ok(r != 0 && !strcmp(st.grund, "empfang_abgebrochen") && !st.laeuft, "Abbruch beendet den Suchlauf");
    tvs_suchauftrag_t m = auftrag(TVS_WEG_ANTENNE, TVS_SUCHE_MANUELL);
    m.manuell = (tvs_abstimmung_t){ TVS_SYS_DVBT2, 690000, 0, 0, TVS_MOD_AUTO, 8000000, -1 };
    r = suchlauf(t, &m, &st, &liste);
    ok(st.ohne_signal == 1 && st.signal_prozent == 15, "690 MHz: Signal 15 %, keine Sperre");
    tvs_suchauftrag_t s = auftrag(TVS_WEG_SATELLIT, TVS_SUCHE_NETZ);
    tvs_lnb_universal(&s.lnb, 0);
    s.manuell = (tvs_abstimmung_t){ TVS_SYS_DVBS2, 11494000, 22000000, 'H', TVS_MOD_AUTO, 0, -1 };
    suchlauf(t, &s, &st, &liste);
    const tvs_sender_t *e = suche(&liste, "TVS Musikradio");
    tvs_empfangsstatus_t es;
    tvs_epg_leer(&epg);
    tvs_lnb_t lnb;
    tvs_lnb_universal(&lnb, 0);
    ok(e && tvs_empfang_stimme_sender(&tvs_tuner_sim, t, e, &lnb, 200, &es, &epg) == 0 && es.sperre && es.signal_prozent == 74 &&
       es.snr_zehntel_db == 104, "Sender abstimmen: Sperre, Signal 74 %, SNR 10,4 dB");
    ok(e && tvs_epg_jetzt(&epg, e, epg.zeit_strom) != NULL, "beim Abstimmen EPG des Transponders gelesen");
    ok(tvs_tuner_sim.strom(t, NULL, 0) == NULL, "Simulation liefert kein Bild (ehrlich)");
}

/* Datenstrom fuer die Wiedergabe (Testdaten mit Bild und Ton aus erzeuge-dvb-av.sh) */
static void test_strom(const char *av)
{
    printf("# Datenstrom fuer die Wiedergabe (Testanlage mit Bild, Ton und Untertiteln)\n");
    char grund[48];
    tvs_tuner_t *t = tvs_tuner_sim.oeffne(av, grund, sizeof(grund));
    ok(t != NULL, "Testanlage mit Bild und Ton geoeffnet");
    if(!t) return;
    tvs_suchauftrag_t a = auftrag(TVS_WEG_SATELLIT, TVS_SUCHE_NETZ);
    tvs_lnb_universal(&a.lnb, 0);
    a.manuell = (tvs_abstimmung_t){ TVS_SYS_DVBS2, 11494000, 22000000, 'H', TVS_MOD_AUTO, 0, -1 };
    tvs_suchstand_t st;
    tvs_epg_leer(&epg);
    suchlauf(t, &a, &st, &liste);
    const tvs_sender_t *e = suche(&liste, "TVS Eins HD");
    ok(e && !strcmp(e->video_codec, "mpeg2") && e->ton_n == 2 && e->ut_n == 1, "Eins HD: MPEG-2, zwei Tonspuren, DVB-Untertitel");
    tvs_lnb_t lnb;
    tvs_lnb_universal(&lnb, 0);
    tvs_empfangsstatus_t es;
    if(!e || tvs_empfang_stimme_sender(&tvs_tuner_sim, t, e, &lnb, 200, &es, NULL) != 0) { ok(0, "Eins HD abgestimmt"); tvs_tuner_sim.schliesse(t); return; }
    int pids[] = { 0, e->pmt_pid, e->video_pid, e->ton[1].pid, e->ut[0].pid };
    char pfad[64];
    snprintf(pfad, sizeof(pfad), "%s/strom", arbeit);
    setenv("TVS_STROM", arbeit, 1);
    const char *p = tvs_tuner_sim.strom(t, pids, 5);
    ok(p != NULL, "Strom fuer Programm, Bild, englische Tonspur und Untertitel");
    long gezaehlt[8192] = { 0 }, pakete = 0;
    FILE *f = p ? fopen(p, "rb") : NULL;
    uint8_t pk[188];
    while(f && fread(pk, 1, 188, f) == 188) { gezaehlt[((pk[1] & 0x1F) << 8) | pk[2]]++; pakete++; }
    if(f) fclose(f);
    int fremd = 0;
    for(int pid = 0; pid < 8192; pid++)
        if(gezaehlt[pid] && pid != 0 && pid != e->pmt_pid && pid != e->video_pid && pid != e->ton[1].pid && pid != e->ut[0].pid) fremd++;
    ok(pakete > 1000 && !fremd && gezaehlt[e->video_pid] > 0 && gezaehlt[e->ton[1].pid] > 0 && !gezaehlt[e->ton[0].pid] && gezaehlt[e->ut[0].pid] > 0,
       "nur die gewaehlten PIDs: deutsche Tonspur und andere Programme nicht enthalten");
    ok(tvs_tuner_sim.verschluesselt(t, pids, 5) == 0, "Eins HD unverschluesselt");
    tvs_suchauftrag_t b = auftrag(TVS_WEG_SATELLIT, TVS_SUCHE_MANUELL);
    tvs_lnb_universal(&b.lnb, 0);
    b.manuell = (tvs_abstimmung_t){ TVS_SYS_DVBS, 10729000, 22000000, 'V', TVS_MOD_AUTO, 0, -1 };
    tvs_senderliste_t *l2 = calloc(1, sizeof(*l2));
    memset(&st, 0, sizeof(st));
    tvs_suchlauf(&tvs_tuner_sim, t, &b, &st, l2, NULL);
    const tvs_sender_t *pay = suche(l2, "TVS Pay"), *nach = suche(l2, "TVS Nachrichten");
    int ppids[] = { 0, pay ? pay->pmt_pid : 0, pay ? pay->video_pid : 0, pay && pay->ton_n ? pay->ton[0].pid : 0 };
    ok(pay && pay->verschluesselt && tvs_tuner_sim.verschluesselt(t, ppids, 4) == 1 && tvs_tuner_sim.strom(t, ppids, 4) == NULL,
       "TVS Pay: SDT und Pakete verschluesselt, kein Strom");
    int npids[] = { 0, nach ? nach->pmt_pid : 0, nach ? nach->video_pid : 0 };
    ok(nach && tvs_tuner_sim.strom(t, npids, 3) == NULL, "Sender ohne Bild- und Tondaten in der Testanlage: kein Strom");
    free(l2);
    tvs_tuner_sim.schliesse(t);
}

int main(int argc, char **argv)
{
    if(argc != 3 && argc != 4) { fprintf(stderr, "Aufruf: empfang_test TESTDATEN ARBEITSORDNER [TESTDATEN_MIT_BILD]\n"); return 2; }
    daten = argv[1];
    arbeit = argv[2];
    test_grundlagen();
    test_lnb();
    test_sammler();
    char grund[48];
    tvs_tuner_t *t = tvs_tuner_sim.oeffne(daten, grund, sizeof(grund));
    ok(t != NULL, "Testanlage geoeffnet");
    if(!t) { printf("# Grund: %s\n", grund); return 1; }
    ok(tvs_tuner_sim.systeme(t) == (TVS_SYS_BIT(TVS_SYS_DVBS) | TVS_SYS_BIT(TVS_SYS_DVBS2) | TVS_SYS_BIT(TVS_SYS_DVBC) |
                                    TVS_SYS_BIT(TVS_SYS_DVBT) | TVS_SYS_BIT(TVS_SYS_DVBT2)), "Testanlage: S, S2, C, T, T2, kein DAB");
    test_antenne(t);
    test_kabel(t);
    test_satellit(t);
    test_liste();
    test_abbruch_und_sender(t);
    tvs_tuner_sim.schliesse(t);
    test_varianten(daten);
    if(argc == 4) test_strom(argv[3]);
    else printf("# Datenstrom: uebersprungen (keine Testdaten mit Bild, FFmpeg des Zielsystems fehlt)\n");
    printf("1..%d\n", nr);
    return fehler;
}
