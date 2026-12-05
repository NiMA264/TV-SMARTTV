/* TV-SMARTTV Legacy-System: Oberflaeche. Start durch init ueber /usr/libexec/tvs-start. */
#include <fcntl.h>
#include <poll.h>
#include <pthread.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>
#include "app.h"
#include "stillstand.h"

#define PROFIL "/etc/tvs/profil.conf"

static volatile sig_atomic_t ende;
static int bereit_gemeldet;
static unsigned long bereit_ms;
/* Testeingriffe des Watchdogs (nur Emulatorprofil, nur im Normalmodus) */
static int eingriff_kein_bereit, eingriff_einfrieren;

static void beende(int sig) { (void)sig; ende = 1; }

/* Testeingriff "last": zwei Rechenfaeden mit normaler Prioritaet belegen beide virtuellen Kerne, wie ein
 * Hintergrunddienst unter Volllast. Damit laesst sich die automatische Stufenwahl unter gemessener Last pruefen. */
static void *lastfaden(void *a)
{
    (void)a;
    volatile unsigned long x = 0;
    for(;;) x = x * 1103515245UL + 12345UL;
    return NULL;
}
/* Testeingriff "io-last": ein Faden schreibt fortlaufend 16 MiB auf die Datenpartition und erzwingt sie mit fsync,
 * wie ein Hintergrunddienst mit viel Schreiblast. Prueft, ob die Hauptschleife auf E/A wartet. */
static char io_pfad[256];
static void *io_faden(void *a)
{
    (void)a;
    static char block[1 << 20];
    memset(block, 0x5a, sizeof(block));
    for(;;) {
        int fd = open(io_pfad, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644);
        if(fd < 0) { sleep(1); continue; }
        for(int i = 0; i < 16; i++) if(write(fd, block, sizeof(block)) < 0) break;
        fsync(fd);
        close(fd);
    }
    return NULL;
}
static uint32_t takt_ms(void) { return (uint32_t)tvs_uptime_ms(); }

static void bild_fertig(lv_event_t *e)
{
    (void)e;
    if(bereit_gemeldet) return;
    bereit_gemeldet = 1;
    bereit_ms = tvs_uptime_ms();
    tvs_ereignis("bereit", "{\"uptime_ms\":%lu,\"rss_kb\":%ld,\"marke\":%d}", bereit_ms, tvs_rss_kb(), !eingriff_kein_bereit);
    if(eingriff_kein_bereit) {
        tvs_ereignis("testeingriff", "{\"art\":\"kein-bereit\"}");
        return;
    }
    /* Marke fuer die Startueberwachung (Probestart nach einer Aktualisierung, Watchdog). */
    mkdir("/run/tvs", 0755);
    FILE *m = fopen("/run/tvs/bereit", "w");
    if(m) fclose(m);
}

/* Puls fuer den Watchdog: ein Zaehler, den nur die laufende Oberflaeche erhoeht, hoechstens einmal je Sekunde.
 * Gerufen von der Hauptschleife und von der Startmessung der Darstellung nach jedem gezeichneten Bild: Beides
 * ist Fortschritt einer nicht blockierten Oberflaeche. Steht sie (Endlosschleife, Blockade beim Zeichnen, ein
 * einzelnes Bild dauert laenger als die Frist), steht der Puls, und tvs-wache bedient den Watchdog nicht mehr. */
void tvs_puls(void)
{
    static int fd = -2;
    static unsigned long n, letzter;
    unsigned long t = tvs_uptime_ms();
    if(fd != -2 && t - letzter < 1000) return;
    letzter = t;
    if(fd == -2) {
        mkdir("/run/tvs", 0755);
        fd = open("/run/tvs/puls", O_WRONLY | O_CREAT | O_CLOEXEC, 0644);
    }
    if(fd < 0) return;
    char z[24];
    int l = snprintf(z, sizeof(z), "%010lu\n", ++n);
    if(pwrite(fd, z, (size_t)l, 0) != l) { /* tmpfs; ein Fehler zeigt sich am stehenden Puls */ }
}

/* Testeingriffe fuer die Einstellungsdatei (nur Emulatorprofil), je Systemstart einmal. */
static void einstellungen_eingriff(const tvs_speicher_t *s, const char *eingriff)
{
    int beide = !strcmp(eingriff, "einstellungen-beide-kaputt");
    if(!s || (!beide && strcmp(eingriff, "einstellungen-kaputt")) || access("/run/tvs/eingriff-einstellungen", F_OK) == 0) return;
    mkdir("/run/tvs", 0755);
    FILE *m = fopen("/run/tvs/eingriff-einstellungen", "w");
    if(m) fclose(m);
    const char *namen[] = { "einstellungen.conf", "einstellungen.alt" };
    for(int i = 0; i < (beide ? 2 : 1); i++) {
        char *inhalt = s->lies(namen[i]);
        if(!inhalt) continue;
        /* Ein Zeichen im Wert der Sprache ersetzen, wie ein umgefallenes Bit auf dem Datentraeger.
         * Fester Ersatz statt Kippen, damit ein zweiter Eingriff die Datei nicht zufaellig heilt. */
        char *w = strstr(inhalt, "sprache=");
        if(w) w[8] = 0x58;
        s->schreibe_atomar(namen[i], inhalt);
        free(inhalt);
    }
    tvs_ereignis("testeingriff", "{\"art\":\"%s\"}", eingriff);
}

static void lvgl_protokoll(lv_log_level_t stufe, const char *text)
{
    (void)stufe;
    fputs(text, stderr);
}

int main(void)
{
    signal(SIGTERM, beende);
    signal(SIGINT, beende);
    signal(SIGPIPE, SIG_IGN);

    lv_init();
    lv_tick_set_cb(takt_ms);
    lv_log_register_print_cb(lvgl_protokoll);

    tvs_profil_t *profil = tvs_profil_lade(PROFIL);
    if(!profil) {
        printf("TVS:fehler {\"modul\":\"profil\",\"text\":\"%s fehlt\"}\n", PROFIL);
        return 2;
    }
    static tvs_hal_t hal;
    int hal_ok = tvs_hal_start(&hal, profil);
    tvs_protokoll_start(hal.speicher);

    char module[512] = "";
    for(int i = 0; i < TVS_MODUL_ANZAHL; i++) {
        char teil[64];
        snprintf(teil, sizeof(teil), "%s\"%s\":\"%s%s\"", i ? "," : "", hal.status[i].schnittstelle,
                 tvs_json(hal.status[i].art), hal.status[i].bereit ? "" : " (nicht bereit)");
        strncat(module, teil, sizeof(module) - strlen(module) - 1);
        if(!hal.status[i].bereit)
            tvs_ereignis("fehler", "{\"modul\":\"%s\",\"text\":\"%s\"}", hal.status[i].schnittstelle, tvs_json(hal.status[i].grund));
    }
    const char *modus = hal.bootloader ? hal.bootloader->modus() : "normal";
    tvs_ereignis("start", "{\"version\":\"%s\",\"profil\":\"%s\",\"modus\":\"%s\",\"module\":{%s}}", TVS_VERSION,
                 tvs_json(tvs_profil_wert(profil, "name", "?")), modus, module);
    if(hal_ok != 0) {
        tvs_ereignis("fehler", "{\"modul\":\"hal\",\"text\":\"Anzeige oder Eingabe fehlt, kein TV-Betrieb\"}");
        return 3;
    }

    /* Testeingriff (nur Emulatorprofil): einmaliger Absturz, um Neustart und Fehlerprotokoll zu pruefen. */
    const char *eingriff = hal.bsp ? hal.bsp->testeingriff() : "";
    if(!strcmp(eingriff, "absturz-einmal") && access("/run/tvs/absturz-erfolgt", F_OK) != 0) {
        mkdir("/run/tvs", 0755);
        FILE *m = fopen("/run/tvs/absturz-erfolgt", "w");
        if(m) fclose(m);
        tvs_ereignis("testeingriff", "{\"art\":\"absturz-einmal\"}");
        abort();
    }

    /* Testeingriffe des Watchdogs, nur im Normalmodus: Die Wiederherstellung soll gerade zeigen, dass das System
     * ohne Endlosschleife in einem bedienbaren Zustand ankommt. */
    if(!strcmp(modus, "normal")) {
        if(!strcmp(eingriff, "ui-startet-nicht")) {
            tvs_ereignis("testeingriff", "{\"art\":\"ui-startet-nicht\"}");
            return 4;
        }
        eingriff_kein_bereit = !strcmp(eingriff, "kein-bereit");
        eingriff_einfrieren = !strcmp(eingriff, "einfrieren");
    }
    if(tvs_eingriff_hat(eingriff, "last")) {
        pthread_t f;
        int n = 0;
        for(int i = 0; i < 2; i++) if(pthread_create(&f, NULL, lastfaden, NULL) == 0) { pthread_detach(f); n++; }
        tvs_ereignis("testeingriff", "{\"art\":\"last\",\"faeden\":%d}", n);
    }
    if(tvs_eingriff_hat(eingriff, "io-last") && hal.speicher && hal.speicher->bestaendig()) {
        snprintf(io_pfad, sizeof(io_pfad), "%s/io-last.bin", hal.speicher->datenpfad());
        pthread_t f;
        int ok = pthread_create(&f, NULL, io_faden, NULL) == 0;
        if(ok) pthread_detach(f);
        tvs_ereignis("testeingriff", "{\"art\":\"io-last\",\"faeden\":%d,\"mib\":16}", ok);
    }

    einstellungen_eingriff(hal.speicher, eingriff);
    if(!strcmp(eingriff, "einstellungen-abbruch") && access("/run/tvs/eingriff-abbruch", F_OK) != 0) {
        mkdir("/run/tvs", 0755);
        FILE *m = fopen("/run/tvs/eingriff-abbruch", "w");
        if(m) fclose(m);
        tvs_einstellungen_testabbruch(1);
    }
    static tvs_einstellungen_t einst;
    tvs_einst_quelle_t geladen = tvs_einstellungen_lade(hal.speicher, &einst);
    char json[400];
    tvs_einstellungen_json(&einst, json, sizeof(json));
    tvs_ereignis("einstellungen", "{\"quelle\":\"%s\",\"bestaendig\":%d,\"werte\":%s}", tvs_einstellungen_quelle(geladen),
                 hal.speicher ? hal.speicher->bestaendig() : 0, json);
    if(geladen == TVS_EINST_FEHLER)
        tvs_ereignis("fehler", "{\"modul\":\"einstellungen\",\"text\":\"Datei und Sicherung fehlerhaft, Vorgaben gelten\"}");
    else if(geladen == TVS_EINST_SICHERUNG)
        tvs_ereignis("fehler", "{\"modul\":\"einstellungen\",\"text\":\"Datei fehlerhaft, letzte gueltige Fassung wiederhergestellt\"}");
    /* Gespeicherte Netzeinstellung anwenden; DHCP startet das System ohnehin. */
    if(hal.netz && einst.netz.statisch) {
        int r = hal.netz->setze(&einst.netz);
        tvs_ereignis("netz_konfig", "{\"modus\":\"statisch\",\"adresse\":\"%s\",\"gestartet\":%d}", einst.netz.ipv4, r == 0);
    }

    lv_display_add_event_cb(hal.anzeige->display(), bild_fertig, LV_EVENT_REFR_READY, NULL);
    tvs_oberflaeche_start(&hal, &einst);

    tvs_stillstand_start();
    while(!ende) {
        tvs_taste_t t;
        tvs_schleife(TVS_ORT_EINGABE);
        while((t = hal.eingabe->lies()) != TVS_TASTE_KEINE) tvs_oberflaeche_taste(t);
        tvs_schleife(TVS_ORT_TAKT);
        tvs_oberflaeche_takt();
        tvs_schleife(TVS_ORT_LVGL);
        uint32_t warte = lv_timer_handler();
        tvs_schleife(TVS_ORT_PULS);
        tvs_puls();
        if(eingriff_einfrieren && bereit_gemeldet && tvs_uptime_ms() - bereit_ms > 5000) {
            tvs_ereignis("testeingriff", "{\"art\":\"einfrieren\",\"uptime_ms\":%lu}", tvs_uptime_ms());
            /* Haengt wie eine Endlosschleife: keine Eingabe, kein Bild, kein Puls, auch SIGTERM wirkt nicht. */
            for(;;) sleep(60);
        }
        if(warte > 10) warte = 10;
        /* Warten, bis eine Taste kommt oder LVGL wieder dran ist: Eine Taste weckt sofort, statt bis zu 10 ms
         * Schlaf abzuwarten. */
        tvs_schleife(TVS_ORT_WARTEN);
        struct pollfd pf[TVS_EINGABE_MAX_FDS];
        for(int i = 0; i < tvs_eingabe_fd_anzahl; i++) { pf[i].fd = tvs_eingabe_fds[i]; pf[i].events = POLLIN; pf[i].revents = 0; }
        if(tvs_eingabe_fd_anzahl > 0) poll(pf, (nfds_t)tvs_eingabe_fd_anzahl, (int)warte);
        else usleep(warte * 1000);
    }
    if(hal.audio) hal.audio->stopp();
    tvs_ereignis("beendet", "{\"uptime_ms\":%lu}", tvs_uptime_ms());
    return 0;
}
