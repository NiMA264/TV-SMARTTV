/* Hardware-Abstraktion des TV-SMARTTV-Legacy-Systems.
 *
 * Der Kern der Oberflaeche ruft nur diese Schnittstellen auf. Welche Umsetzung dahinter steht,
 * bestimmt das Hardwareprofil /etc/tvs/profil.conf (Schluessel anzeige=, eingabe=, ...).
 * Geraetespezifische Treiber gehoeren in den Kernel bzw. in ein Board-Support-Paket, nie hierher.
 */
#ifndef TVS_HAL_H
#define TVS_HAL_H

#include <stddef.h>
#include "lvgl.h"
#include "../empfang/tvs_empfang.h"

/* ---------- Profil ---------- */
typedef struct tvs_profil tvs_profil_t;
tvs_profil_t *tvs_profil_lade(const char *pfad);
const char *tvs_profil_wert(const tvs_profil_t *p, const char *schluessel, const char *vorgabe);
int tvs_profil_zahl(const tvs_profil_t *p, const char *schluessel, int vorgabe);
/* Ruft f fuer jeden Schluessel mit dem Praefix auf. */
void tvs_profil_je(const tvs_profil_t *p, const char *praefix,
                   void (*f)(const char *schluessel, const char *wert, void *ctx), void *ctx);

/* ---------- Fernbedienung ---------- */
typedef enum {
    TVS_TASTE_KEINE = 0,
    TVS_TASTE_HOCH, TVS_TASTE_RUNTER, TVS_TASTE_LINKS, TVS_TASTE_RECHTS,
    TVS_TASTE_OK, TVS_TASTE_ZURUECK, TVS_TASTE_START,
    TVS_TASTE_SEITE_VOR, TVS_TASTE_SEITE_ZURUECK, TVS_TASTE_MENUE,
    TVS_TASTE_WIEDERGABE, TVS_TASTE_STOPP,
    TVS_TASTE_ANZAHL
} tvs_taste_t;
const char *tvs_taste_name(tvs_taste_t t);
tvs_taste_t tvs_taste_aus_name(const char *name);

/* ---------- Schnittstellen ---------- */
typedef struct {
    const char *art;
    int (*start)(const tvs_profil_t *p);
    lv_display_t *(*display)(void);
    int (*breite)(void);
    int (*hoehe)(void);
} tvs_anzeige_t;

typedef struct {
    const char *art;
    int (*start)(const tvs_profil_t *p);
    tvs_taste_t (*lies)(void);          /* nicht blockierend, TVS_TASTE_KEINE wenn nichts anliegt */
    int (*geraete)(void);               /* Anzahl geoeffneter Eingabegeraete */
} tvs_eingabe_t;

/* Zeitstempel der zuletzt gelieferten Taste in ms auf CLOCK_BOOTTIME (wie tvs_uptime_ms), vom Treiber gesetzt;
 * 0 = unbekannt. Dient der getrennten Messung Eingang (Kernel bis Programm) gegen Verarbeitung und Bildaufbau. */
extern unsigned long tvs_eingabe_zeitstempel_ms;
/* Dateideskriptoren der Eingabegeraete, damit die Hauptschleife mit poll() sofort auf Tasten aufwacht. */
#define TVS_EINGABE_MAX_FDS 8
extern int tvs_eingabe_fds[TVS_EINGABE_MAX_FDS];
extern int tvs_eingabe_fd_anzahl;

typedef struct {
    const char *art;
    int (*start)(const tvs_profil_t *p);
    int (*spiele_wav)(const char *pfad, int lautstaerke_prozent);  /* Lautstaerke in Software */
    void (*stopp)(void);
    int (*laeuft)(void);
    /* Tonstrom fuer die Medienwiedergabe: 16 Bit verschachtelt. schreibe blockiert, bis Platz ist. */
    int (*strom_oeffne)(int rate, int kanaele);
    long (*strom_schreibe)(const short *proben, long rahmen);
    long (*strom_verzoegerung)(void);   /* Rahmen, die noch im Ausgabepuffer liegen */
    void (*strom_verwerfe)(void);       /* Puffer sofort leeren (Pause, Stopp, Suchen) */
    void (*strom_schliesse)(void);
} tvs_audio_t;

typedef struct {
    char schnittstelle[16];
    char art[12];                       /* "ethernet", "wlan", "sonstige" */
    int vorhanden;
    int verbindung;                     /* Leitung/Traeger laut Kernel */
    int verbunden;                      /* Leitung und IPv4-Adresse */
    int dhcp;                           /* DHCP-Dienst laeuft fuer diese Schnittstelle */
    int praefix;
    char mac[18];
    char ipv4[16];
    char gateway[16];
    char dns[46];
} tvs_netzstatus_t;

typedef struct {
    int statisch;                       /* 0 = DHCP */
    char ipv4[16];
    int praefix;
    char gateway[16];
    char dns[16];
} tvs_netzkonfig_t;

typedef struct {
    const char *art;
    int (*start)(const tvs_profil_t *p);
    int (*status)(tvs_netzstatus_t *s);  /* bevorzugte Schnittstelle */
    int (*liste)(tvs_netzstatus_t *s, int max);  /* alle Schnittstellen ausser lo */
    /* Wirkt im Hintergrund; Fortschritt und Ergebnis ueber auftrag(). */
    int (*setze)(const tvs_netzkonfig_t *k);
    int (*diagnose)(void);
    /* 1 = laeuft, 0 = fertig; ergebnis enthaelt Zeilen schritt=ok|fehler|uebersprungen [detail]. */
    int (*auftrag)(char *ergebnis, size_t n);
} tvs_netz_t;

typedef struct {
    const char *art;
    int (*start)(const tvs_profil_t *p);
    const char *(*datenpfad)(void);
    int (*bestaendig)(void);            /* 0, wenn die Datenpartition fehlt und nur tmpfs bereitsteht */
    int (*schreibe_atomar)(const char *name, const char *inhalt);
    char *(*lies)(const char *name);    /* malloc, NULL wenn nicht vorhanden */
    int (*entferne)(const char *name);
    int (*belegung)(unsigned long long *frei, unsigned long long *gesamt);
} tvs_speicher_t;

/* Medienwiedergabe: Dekodierung in eigenen Faeden, das Bild holt die Oberflaeche im Takt ab. */
typedef struct tvs_wiedergabe tvs_wiedergabe_t;
typedef enum { TVS_WG_LAEUFT, TVS_WG_PAUSE, TVS_WG_GESTOPPT, TVS_WG_ENDE, TVS_WG_FEHLER } tvs_wg_zustand_t;
typedef struct {
    tvs_wg_zustand_t zustand;
    char fehler[32];                    /* Textschluessel, z. B. "medien_unbekannt" */
    char detail[96];
    int hat_video, hat_ton;
    char video_codec[24], ton_codec[24];
    char dekoder[16];                   /* Bild: software, v4l2m2m, v4l2request oder software-ersatz (Hardware abgelehnt) */
    int breite, hoehe;                  /* Quelle */
    int rate, kanaele;
    long position_ms, dauer_ms;
    long bilder, verworfen, ton_rahmen;
    /* Dauer der Schritte beim Oeffnen (Datei, Spurinformationen mit Probedekodierung, Dekoder und Tonausgabe) */
    long oeffnen_datei_ms, oeffnen_info_ms, oeffnen_dekoder_ms;
    /* Fernsehen (Pfadzusatz "#tvs:prog=SID,ton=PID,ut=PID"): gewaehltes Programm laut PMT und Spuren als PID,
     * 0 = keine; Untertitel: dekodierte Anzeigesaetze und Bilder mit Einblendung */
    int programm, ton_pid, ut_pid;
    long untertitel, untertitel_bilder;
} tvs_wg_status_t;

typedef struct {
    const char *art;
    int (*start)(const tvs_profil_t *p);
    /* NULL bei Fehler; dann steht der Grund in st. max_b/max_h begrenzen die Bildgroesse. */
    tvs_wiedergabe_t *(*oeffne)(const char *pfad, const tvs_audio_t *audio, int lautstaerke, int max_b, int max_h,
                                tvs_wg_status_t *st);
    /* Liefert das neueste faellige Bild (XRGB8888) in ziel; 1 = neues Bild. */
    int (*bild)(tvs_wiedergabe_t *w, void *ziel, int stride, int *b, int *h);
    void (*pause)(tvs_wiedergabe_t *w, int an);
    void (*stopp)(tvs_wiedergabe_t *w);  /* angehalten, Position 0 */
    void (*suche)(tvs_wiedergabe_t *w, long ms_relativ);
    void (*status)(tvs_wiedergabe_t *w, tvs_wg_status_t *st);
    void (*schliesse)(tvs_wiedergabe_t *w);
    /* Fehlersuche: Fuellstand der Warteschlangen, Uhr und Tonverzoegerung als JSON-Teil. Sperrt nicht (trylock);
     * ist die Sperre belegt, steht das im Ergebnis. Darf aus einem anderen Faden aufgerufen werden. */
    void (*diagnose)(tvs_wiedergabe_t *w, char *json, size_t n);
} tvs_video_t;

typedef struct {
    const char *art;
    int (*start)(const tvs_profil_t *p);
    const char *(*modus)(void);         /* "normal" oder "wiederherstellung" */
    const char *(*beschreibung)(void);
} tvs_bootloader_t;

typedef struct {
    char aktiv[4];                      /* gestartete Systempartition, "A" oder "B" */
    char inaktiv[4];
    char version[32];                   /* laufendes System */
    char probe[4];                      /* Partition im Probestart, sonst "" */
    int probe_rest;
    int rueckfall;                      /* letzter Probestart scheiterte, GRUB kehrte zurueck */
    char rueckfall_version[32];
    int medium;                         /* Aktualisierungsmedium vorhanden */
    char medium_version[32];
    long long medium_bytes;
    char phase[16];                     /* "", pruefen, schreiben, kontrolle, fertig, fehler */
    int fortschritt;                    /* Prozent */
    char grund[48];                     /* Textschluessel bei Fehler */
} tvs_updatestatus_t;

typedef struct {
    const char *art;
    int (*start)(const tvs_profil_t *p);
    const char *(*status)(void);        /* Textschluessel, z. B. "update_keins" */
    int (*verfuegbar)(void);
    int (*lage)(tvs_updatestatus_t *s); /* NULL, wenn keine Partitionen A/B */
    int (*installiere)(void);           /* startet im Hintergrund, Fortschritt ueber lage() */
} tvs_update_t;

typedef struct {
    const char *art;
    int (*start)(const tvs_profil_t *p);
    const char *(*board)(void);
    const char *(*prozessor)(void);
    int (*neustart)(void);              /* kontrolliert ueber init */
    int (*ausschalten)(void);
    const char *(*testeingriff)(void);  /* nur Emulatorprofile, sonst "" */
} tvs_bsp_t;

/* ---------- Auswahl laut Profil ---------- */
typedef struct {
    const char *schnittstelle;          /* z. B. "anzeige" */
    const char *art;                    /* gewaehlte Umsetzung laut Profil */
    int bereit;
    char grund[96];
} tvs_modulstatus_t;

enum {
    TVS_MODUL_ANZEIGE, TVS_MODUL_EINGABE, TVS_MODUL_AUDIO, TVS_MODUL_NETZ, TVS_MODUL_SPEICHER,
    TVS_MODUL_VIDEO, TVS_MODUL_BOOTLOADER, TVS_MODUL_UPDATE, TVS_MODUL_BSP, TVS_MODUL_EMPFANG, TVS_MODUL_ANZAHL
};

typedef struct {
    const tvs_profil_t *profil;
    const tvs_anzeige_t *anzeige;
    const tvs_eingabe_t *eingabe;
    const tvs_audio_t *audio;
    const tvs_netz_t *netz;
    const tvs_speicher_t *speicher;
    const tvs_video_t *video;
    const tvs_bootloader_t *bootloader;
    const tvs_update_t *update;
    const tvs_bsp_t *bsp;
    /* Empfangsteil (Tuner) des Fernsehers: Profilwert empfang=linux-dvb|simuliert|keins, Ort empfang.ort.
     * NULL, wenn das Geraet keinen nutzbaren Tuner hat; die Oberflaeche sagt das dann ausdruecklich. */
    const tvs_tuner_adapter_t *empfang;
    tvs_tuner_t *tuner;
    tvs_modulstatus_t status[TVS_MODUL_ANZAHL];
} tvs_hal_t;

/* Waehlt und startet alle Module. Nicht startbare Module bleiben NULL und tragen einen Grund. */
int tvs_hal_start(tvs_hal_t *hal, const tvs_profil_t *p);

/* Umsetzungen, die dieses Programm mitbringt. */
extern const tvs_anzeige_t tvs_anzeige_drm;
extern const tvs_eingabe_t tvs_eingabe_evdev;
extern const tvs_audio_t tvs_audio_alsa;
extern const tvs_netz_t tvs_netz_linux;
extern const tvs_speicher_t tvs_speicher_linux;
extern const tvs_video_t tvs_video_ffmpeg;
#ifdef TVS_GSTREAMER
/* Bild ueber die V4L2-Request-API (GStreamer v4l2codecs), Rueckfall Software; Profilwert video=gstreamer-v4l2request */
extern const tvs_video_t tvs_video_gst_request;
#endif
extern const tvs_bootloader_t tvs_bootloader_grub;
extern const tvs_bootloader_t tvs_bootloader_direkt;
extern const tvs_bootloader_t tvs_bootloader_uboot;
extern const tvs_update_t tvs_update_keins;
extern const tvs_update_t tvs_update_ab;
extern const tvs_update_t tvs_update_ab_uboot;

/* Startet ein Hilfsprogramm im Hintergrund (ohne Shell), stdout in die Datei ausgabe. Liefert die PID oder -1. */
int tvs_hintergrund(const char *ausgabe, const char *const argv[]);
/* 1 = laeuft noch, 0 = beendet (code gesetzt), -1 = unbekannt. */
int tvs_hintergrund_laeuft(int pid, int *code);
/* Liest eine Datei vollstaendig in ziel (abgeschnitten auf n-1). 0 = gelesen. */
int tvs_lies_datei(const char *pfad, char *ziel, size_t n);
extern const tvs_bsp_t tvs_bsp_linux;

#endif
