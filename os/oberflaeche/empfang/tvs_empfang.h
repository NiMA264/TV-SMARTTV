/* Empfangsschicht von TV-SMARTTV: herstellerneutral, ohne LVGL.
 *
 * Aufbau:
 *   Tuner-Adapter (tuner_linuxdvb.c: Linux-DVB-API, tuner_sim.c: simulierte Empfangsanlage mit Testdaten)
 *   -> Abstimmauftrag (lnb.c: Zwischenfrequenz, LNB-Spannung, 22-kHz-Ton, DiSEqC 1.0, gemeinsam fuer alle Adapter)
 *   -> Sektionen (ts.c: Zusammensetzen aus TS-Paketen) -> SI-Tabellen (si.c: PAT, PMT, SDT, NIT, EIT, TDT)
 *   -> Suchlauf (suchlauf.c), Senderliste (senderliste.c), Programmfuehrer (epg.c).
 *
 * Geraetespezifisches gehoert in einen Adapter, nie in diese Schicht. Kein Adapter meldet eine Faehigkeit, die er
 * nicht vom Treiber erfragt hat (Linux-DVB) oder die die Testanlage nicht beschreibt (Simulation).
 */
#ifndef TVS_EMPFANG_H
#define TVS_EMPFANG_H

#include <stddef.h>
#include <stdint.h>

/* ---------- Empfangswege ---------- */
typedef enum {
    TVS_SYS_DVBS, TVS_SYS_DVBS2, TVS_SYS_DVBC, TVS_SYS_DVBT, TVS_SYS_DVBT2, TVS_SYS_DAB, TVS_SYS_ANZAHL
} tvs_system_t;
#define TVS_SYS_BIT(s) (1u << (s))

/* Gruppen fuer Suchlauf und Oberflaeche */
typedef enum { TVS_WEG_SATELLIT, TVS_WEG_KABEL, TVS_WEG_ANTENNE, TVS_WEG_DAB, TVS_WEG_ANZAHL } tvs_weg_t;

typedef enum {
    TVS_MOD_AUTO, TVS_MOD_QPSK, TVS_MOD_8PSK, TVS_MOD_QAM16, TVS_MOD_QAM32, TVS_MOD_QAM64, TVS_MOD_QAM128,
    TVS_MOD_QAM256, TVS_MOD_ANZAHL
} tvs_modulation_t;

const char *tvs_system_name(tvs_system_t s);         /* "DVB-S2" */
const char *tvs_system_kurz(tvs_system_t s);         /* "dvbs2" (Dateien, Ereignisse) */
int tvs_system_aus_kurz(const char *k);              /* -1 unbekannt */
tvs_weg_t tvs_system_weg(tvs_system_t s);
const char *tvs_weg_kurz(tvs_weg_t w);               /* "satellit", "kabel", "antenne", "dab" */
const char *tvs_modulation_name(tvs_modulation_t m);
int tvs_modulation_aus_name(const char *n);

/* ---------- Abstimmung ---------- */
/* Was der Benutzer bzw. eine Senderliste angibt. Satellit: Transponderfrequenz (nicht ZF). */
typedef struct {
    tvs_system_t system;
    uint32_t frequenz_khz;
    uint32_t symbolrate;                /* Symbole/s, Satellit und Kabel */
    char polarisation;                  /* 'H', 'V', 'L', 'R', 0 = keine */
    tvs_modulation_t modulation;
    uint32_t bandbreite_hz;             /* Antenne, 0 = automatisch */
    int plp;                            /* DVB-T2, -1 = automatisch */
} tvs_abstimmung_t;

/* Satellitenanlage je Position */
typedef struct {
    uint32_t lof_tief_khz;              /* 9750000 */
    uint32_t lof_hoch_khz;              /* 10600000; 0 = Einband-LNB */
    uint32_t umschalt_khz;              /* 11700000 */
    int diseqc;                         /* -1 = kein DiSEqC, 0..3 = Eingang (committed, DiSEqC 1.0) */
} tvs_lnb_t;
void tvs_lnb_universal(tvs_lnb_t *l, int diseqc);

/* Was ein Adapter an den Treiber gibt: bei Satellit schon Zwischenfrequenz, Spannung, Ton und DiSEqC-Befehl. */
typedef struct {
    tvs_system_t system;
    uint32_t frequenz_khz;              /* Satellit: ZF; sonst HF */
    uint32_t symbolrate;
    tvs_modulation_t modulation;
    uint32_t bandbreite_hz;
    int plp;
    int spannung;                       /* 0 = aus, 13 oder 18 Volt */
    int ton22;                          /* 22-kHz-Ton (oberes Band) */
    uint8_t diseqc[6];
    int diseqc_n;                       /* 0 = kein Befehl */
} tvs_auftrag_t;
/* 0 = gueltig; sonst Textschluessel in grund (z. B. "empfang_zf_bereich"). */
int tvs_auftrag_bilde(const tvs_abstimmung_t *a, const tvs_lnb_t *lnb, tvs_auftrag_t *z, char *grund, size_t n);

/* ---------- Tuner ---------- */
typedef struct {
    int sperre;                         /* Demodulator eingerastet */
    int signal_prozent;                 /* -1 = unbekannt */
    int snr_zehntel_db;                 /* -1 = unbekannt */
    long ber;                           /* -1 = unbekannt */
    long fehlerbloecke;                 /* -1 = unbekannt */
} tvs_empfangsstatus_t;

typedef struct tvs_tuner tvs_tuner_t;
typedef struct {
    const char *art;                    /* "linux-dvb", "simuliert" */
    /* ort: Geraeteordner (/dev/dvb/adapter0) bzw. Testdatenordner; NULL bei Fehler, Grund als Textschluessel */
    tvs_tuner_t *(*oeffne)(const char *ort, char *grund, size_t n);
    unsigned (*systeme)(tvs_tuner_t *t);                       /* Bitmaske TVS_SYS_BIT */
    const char *(*name)(tvs_tuner_t *t);                       /* Treibername bzw. "Testanlage" */
    int (*stimme)(tvs_tuner_t *t, const tvs_auftrag_t *a);     /* 0 = Auftrag angenommen (noch nicht eingerastet) */
    int (*status)(tvs_tuner_t *t, tvs_empfangsstatus_t *s);
    /* Liest die naechste Sektion mit (table_id & maske) == (tabelle & maske) auf pid. Liefert die Laenge,
     * 0 bei Zeitablauf, -1 bei Fehler. Die CRC ist geprueft (fehlerhafte Sektionen zaehlt crc_fehler). */
    int (*sektion)(tvs_tuner_t *t, int pid, int tabelle, int maske, uint8_t *puf, int max, int warte_ms);
    /* Datenstrom des Senders fuer die Wiedergabe: Pfad, den der Videoadapter oeffnen kann, oder NULL. Enthaelt nur
     * die angegebenen PIDs (PAT, PMT des Programms, Bild, gewaehlte Ton- und Untertitelspur). */
    const char *(*strom)(tvs_tuner_t *t, const int *pids, int n);
    /* 1 = Pakete dieser PIDs sind verschluesselt (transport_scrambling_control), 0 = nicht, -1 = unbekannt */
    int (*verschluesselt)(tvs_tuner_t *t, const int *pids, int n);
    long (*crc_fehler)(tvs_tuner_t *t);
    void (*schliesse)(tvs_tuner_t *t);
} tvs_tuner_adapter_t;

extern const tvs_tuner_adapter_t tvs_tuner_sim;
extern const tvs_tuner_adapter_t tvs_tuner_linuxdvb;

/* ---------- Sektionen aus TS-Paketen (fuer die Simulation und fuer Pruefungen) ---------- */
uint32_t tvs_crc32_mpeg(const uint8_t *d, size_t n);
typedef struct {
    int pid;
    uint8_t puf[4096 + 3];
    int laenge, soll;                   /* gesammelt, erwartet (0 = Kopf fehlt) */
    int zaehler;                        /* continuity_counter, -1 = unbekannt */
} tvs_sektionssammler_t;
void tvs_sammler_start(tvs_sektionssammler_t *s, int pid);
/* Verarbeitet ein TS-Paket (188 Byte). Ruft f fuer jede vollstaendige Sektion auf (CRC noch ungeprueft). */
int tvs_sammler_paket(tvs_sektionssammler_t *s, const uint8_t *paket,
                      void (*f)(const uint8_t *sek, int n, void *ctx), void *ctx);
/* 1 = Sektion mit CRC (section_syntax_indicator) und CRC stimmt, oder Sektion ohne CRC (TDT); 0 = fehlerhaft */
int tvs_sektion_gueltig(const uint8_t *sek, int n);

/* ---------- SI ---------- */
#define TVS_MAX_TON 8
#define TVS_MAX_UT 8
typedef struct {
    int pid;
    char sprache[4];
    char codec[12];                     /* "mpeg-audio", "ac3", "eac3", "aac", "dvbsub", "teletext" */
} tvs_spur_t;

typedef enum { TVS_DIENST_TV, TVS_DIENST_RADIO, TVS_DIENST_SONST } tvs_dienstart_t;

typedef struct {
    uint16_t onid, tsid, sid;
    int pmt_pid, pcr_pid;
    uint8_t dienst_typ;                 /* service_type aus der SDT */
    tvs_dienstart_t art;
    char name[64];
    char anbieter[64];
    int verschluesselt;                 /* free_CA_mode */
    int lcn;                            /* logische Kanalnummer, 0 = keine */
    int video_pid;
    char video_codec[12];               /* "mpeg2", "h264", "hevc", "" */
    int ton_n;
    tvs_spur_t ton[TVS_MAX_TON];
    int ut_n;
    tvs_spur_t ut[TVS_MAX_UT];
    /* Empfang */
    tvs_abstimmung_t abstimmung;
    int position;                       /* Satellit: DiSEqC-Eingang, -1 = keiner */
    /* Benutzer */
    int favorit;
    int ton_wahl;                       /* Index in ton */
    int ut_wahl;                        /* -1 = aus */
} tvs_sender_t;

/* Texte nach UTF-8 (EN 300 468 Anhang A: Standard ISO/IEC 6937, ISO 8859-x, UTF-8). Unbekannte Zeichen -> '?'. */
void tvs_dvb_text(const uint8_t *d, int n, char *ziel, size_t max);
/* Zeit aus MJD und BCD (UTC), in Sekunden seit 1970 */
long long tvs_dvb_zeit(const uint8_t *d5);
int tvs_dvb_dauer(const uint8_t *d3);   /* BCD hhmmss in Sekunden, -1 = ungueltig */

typedef struct { uint16_t sid; int pmt_pid; } tvs_pat_eintrag_t;
int tvs_si_pat(const uint8_t *s, int n, uint16_t *tsid, tvs_pat_eintrag_t *e, int max);   /* Anzahl, -1 = Fehler */
int tvs_si_pmt(const uint8_t *s, int n, tvs_sender_t *z);                                  /* 0 = gelesen */
/* SDT: fuellt fuer jeden Dienst onid/tsid/sid/Typ/Name/Anbieter/CA. Liefert Anzahl, -1 = Fehler. */
int tvs_si_sdt(const uint8_t *s, int n, tvs_sender_t *z, int max);

typedef struct {
    uint16_t onid, tsid;
    tvs_abstimmung_t abstimmung;
    int gueltig;                        /* Lieferdeskriptor vorhanden */
} tvs_nit_ts_t;
typedef struct { uint16_t onid, tsid, sid; int lcn; } tvs_lcn_t;
/* NIT: Netzname, Transportstroeme mit Lieferdeskriptor, logische Kanalnummern. -1 = Fehler. */
int tvs_si_nit(const uint8_t *s, int n, char *netzname, size_t nn, tvs_nit_ts_t *ts, int *ts_n, int ts_max,
               tvs_lcn_t *lcn, int *lcn_n, int lcn_max);

typedef struct {
    uint16_t onid, tsid, sid, ereignis;
    long long beginn;                   /* UTC, Sekunden seit 1970 */
    int dauer;                          /* Sekunden */
    char sprache[4];
    char titel[96];
    char text[192];
} tvs_epg_ereignis_t;
/* EIT (0x4E, 0x50..0x5F): Ereignisse. -1 = Fehler */
int tvs_si_eit(const uint8_t *s, int n, tvs_epg_ereignis_t *e, int max);
/* TDT (0x70) oder TOT (0x73): UTC-Zeit, -1 = Fehler */
long long tvs_si_zeit(const uint8_t *s, int n);

/* ---------- Programmfuehrer ---------- */
#define TVS_EPG_MAX 4096
typedef struct {
    tvs_epg_ereignis_t e[TVS_EPG_MAX];
    int n;
    long long zeit_strom;               /* letzte Zeit aus TDT/TOT (UTC), 0 = keine */
    unsigned long zeit_lokal_ms;        /* Monotone Uhr beim Empfang von zeit_strom */
} tvs_epg_t;
void tvs_epg_leer(tvs_epg_t *g);
void tvs_epg_neu(tvs_epg_t *g, const tvs_epg_ereignis_t *e);       /* ersetzt gleiche Kennung */
/* Ereignis zur Zeit t (UTC) und das folgende; NULL wenn keins */
const tvs_epg_ereignis_t *tvs_epg_jetzt(const tvs_epg_t *g, const tvs_sender_t *s, long long t);
const tvs_epg_ereignis_t *tvs_epg_danach(const tvs_epg_t *g, const tvs_sender_t *s, long long t);
/* Ereignisse eines Senders ab t, zeitlich sortiert; Anzahl */
int tvs_epg_liste(const tvs_epg_t *g, const tvs_sender_t *s, long long ab, const tvs_epg_ereignis_t **z, int max);

/* ---------- Senderliste ---------- */
#define TVS_SENDER_MAX 512
typedef struct {
    tvs_sender_t s[TVS_SENDER_MAX];
    int n;
} tvs_senderliste_t;
void tvs_liste_leer(tvs_senderliste_t *l);
/* Fuegt hinzu oder ersetzt (gleiche onid/tsid/sid); Favorit und Spurwahl bleiben. -1 = voll */
int tvs_liste_neu(tvs_senderliste_t *l, const tvs_sender_t *s);
/* Entfernt alle Sender eines Empfangswegs (vor automatischem Suchlauf). */
void tvs_liste_entferne_weg(tvs_senderliste_t *l, tvs_weg_t w);
void tvs_liste_sortiere(tvs_senderliste_t *l);     /* Weg, LCN (0 zuletzt), Name */
/* Indizes nach Filter: art (-1 = alle), nur_favoriten; Anzahl */
int tvs_liste_filter(const tvs_senderliste_t *l, int art, int nur_favoriten, int *idx, int max);
/* Textformat (versioniert, eine Zeile je Sender), fuer die Datenpartition */
int tvs_liste_text(const tvs_senderliste_t *l, char *ziel, size_t n);   /* benoetigte Laenge ohne NUL, -1 = zu klein */
int tvs_liste_lies(tvs_senderliste_t *l, const char *text);           /* 0 = gelesen */

/* ---------- Suchlauf ---------- */
typedef enum { TVS_SUCHE_AUTOMATISCH, TVS_SUCHE_MANUELL, TVS_SUCHE_NETZ } tvs_suchart_t;

typedef struct {
    tvs_weg_t weg;
    tvs_suchart_t art;
    tvs_abstimmung_t manuell;           /* manuell und Netzsuche: Start */
    tvs_lnb_t lnb;                      /* Satellit */
    int warte_sperre_ms;                /* Zeit bis zur Sperre je Frequenz */
    int warte_tabelle_ms;               /* Zeit je Tabelle */
    int mit_epg;
} tvs_suchauftrag_t;

typedef struct {
    volatile int laeuft, abbrechen;
    volatile int schritt, schritte;     /* Fortschritt */
    volatile uint32_t frequenz_khz;
    volatile int signal_prozent, sperre;
    int tv, radio, sonst, transponder, ohne_signal, datenfehler;
    char grund[48];                     /* Textschluessel bei Abbruch/Fehler, "" = ok */
    char netzname[64];
} tvs_suchstand_t;

/* Frequenzplan fuer einen Empfangsweg (automatischer Suchlauf). Anzahl der Abstimmungen. */
int tvs_suchlauf_plan(tvs_weg_t w, unsigned systeme, tvs_abstimmung_t *z, int max);
/* Fuehrt den Suchlauf aus (blockierend; die Oberflaeche ruft ihn in einem eigenen Faden auf).
 * Gefundene Sender landen in ergebnis, Ereignisse in epg (falls nicht NULL). 0 = ohne Fehler beendet. */
int tvs_suchlauf(const tvs_tuner_adapter_t *ad, tvs_tuner_t *t, const tvs_suchauftrag_t *a, tvs_suchstand_t *st,
                 tvs_senderliste_t *ergebnis, tvs_epg_t *epg);
/* Stimmt einen Sender ab und liest seine Ereignisse (EIT actual) in epg. 0 = Sperre erreicht. */
int tvs_empfang_stimme_sender(const tvs_tuner_adapter_t *ad, tvs_tuner_t *t, const tvs_sender_t *s,
                              const tvs_lnb_t *lnb, int warte_ms, tvs_empfangsstatus_t *st, tvs_epg_t *epg);

/* Monotone Uhr der Empfangsschicht in ms (Bezug fuer tvs_epg_t.zeit_lokal_ms) */
unsigned long tvs_empfang_ms(void);
/* Aktuelle UTC-Zeit nach dem Datenstrom (TDT), sonst nach der Systemuhr */
long long tvs_epg_uhr(const tvs_epg_t *g);

/* Bereichsgrenzen (Pruefung von Eingaben) */
int tvs_frequenz_gueltig(tvs_weg_t w, uint32_t khz);
/* Text kopieren, gewollt abgeschnitten auf n-1 Byte (ohne halbe UTF-8-Zeichen am Ende) */
void tvs_kopiere(char *ziel, size_t n, const char *quelle);

#endif
