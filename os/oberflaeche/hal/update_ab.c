/* Aktualisierung mit zwei Systempartitionen A und B.
 *
 * Geschrieben wird immer die inaktive Partition. Das Hilfsprogramm (Profil update.helfer) prueft das Paket
 * (SHA-256), schreibt, prueft die geschriebene Partition erneut und setzt erst dann die Bootsteuerung auf einen
 * Probestart. Der Bootlader startet die neue Partition hoechstens drei Mal; bestaetigt wird sie erst, wenn die
 * Oberflaeche bereit war. Sonst kehrt er zur vorigen Partition zurueck. Die Datenpartition bleibt unberuehrt.
 * Dieses Modul liest nur Zustaende und startet das Hilfsprogramm.
 */
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>
#include "tvs_hal.h"

#define STATUS "/run/tvs/update-status"
#define STEUERUNG "/run/tvs/bootsteuerung"

static char helfer[96], medium[64], slot[4] = "A";
static int pid = -1;

static unsigned long tvs_uptime_hal_ms(void)
{
    struct timespec t;
    clock_gettime(CLOCK_BOOTTIME, &t);
    return (unsigned long)t.tv_sec * 1000UL + (unsigned long)(t.tv_nsec / 1000000L);
}

static void wert(const char *text, const char *schluessel, char *ziel, size_t n)
{
    size_t k = strlen(schluessel);
    for(const char *z = text; z && *z; z = strchr(z, '\n') ? strchr(z, '\n') + 1 : NULL) {
        if(!strncmp(z, schluessel, k) && z[k] == '=') {
            size_t l = strcspn(z + k + 1, "\n");
            if(l >= n) l = n - 1;
            memcpy(ziel, z + k + 1, l);
            ziel[l] = 0;
            return;
        }
    }
    if(n) ziel[0] = 0;
}

static int start(const tvs_profil_t *p)
{
    snprintf(helfer, sizeof(helfer), "%s", tvs_profil_wert(p, "update.helfer", ""));
    snprintf(medium, sizeof(medium), "%s", tvs_profil_wert(p, "update.medium", ""));
    if(!helfer[0] || access(helfer, X_OK) != 0) return -1;
    char zeile[1024];
    if(tvs_lies_datei("/proc/cmdline", zeile, sizeof(zeile)) == 0) {
        const char *s = strstr(zeile, "tvs.slot=");
        if(s && (s[9] == 'A' || s[9] == 'B')) slot[0] = s[9];
    }
    return 0;
}

static int lage(tvs_updatestatus_t *s)
{
    memset(s, 0, sizeof(*s));
    snprintf(s->aktiv, sizeof(s->aktiv), "%s", slot);
    snprintf(s->inaktiv, sizeof(s->inaktiv), "%s", slot[0] == 'A' ? "B" : "A");
    char t[2048];
    tvs_lies_datei("/etc/tvs/bau.conf", t, sizeof(t));
    wert(t, "version", s->version, sizeof(s->version));
    if(tvs_lies_datei(STEUERUNG, t, sizeof(t)) == 0) {
        char z[16];
        wert(t, "probe", s->probe, sizeof(s->probe));
        wert(t, "probe_rest", z, sizeof(z));
        s->probe_rest = atoi(z);
        wert(t, "rueckfall", z, sizeof(z));
        s->rueckfall = z[0] == '1' ? 1 : z[0] == '2' ? 2 : 0;
        wert(t, "probe_version", s->rueckfall_version, sizeof(s->rueckfall_version));
    }
    /* Kopf des Mediums: Textzeilen im ersten 4-KiB-Block. Die Oberflaeche ruft lage() in ihrer Hauptschleife auf:
     * Waehrend einer Installation liest das Hilfsprogramm dasselbe Geraet in grossen Bloecken, ein Lesezugriff von
     * hier koennte dahinter lange warten und die Oberflaeche blockieren (Watchdog). Daher waehrend der Installation
     * gar nicht und sonst hoechstens alle 5 s lesen; dazwischen gilt der letzte Stand. */
    static int m_medium = 0;
    static char m_version[sizeof(s->medium_version)];
    static long long m_bytes;
    static unsigned long zuletzt;
    unsigned long jetzt_ms = (unsigned long)(tvs_uptime_hal_ms());
    /* Einmal je Aufruf nach dem Hilfsprogramm sehen; waitpid holt ein beendetes Kind dabei ab. */
    int code = 0, lauf = pid > 0 ? tvs_hintergrund_laeuft(pid, &code) : -1;
    int installiert = lauf == 1;
    if(medium[0] && !installiert && (!zuletzt || jetzt_ms - zuletzt >= 5000)) {
        zuletzt = jetzt_ms;
        m_medium = 0;
        int fd = open(medium, O_RDONLY | O_CLOEXEC);
        if(fd >= 0) {
            static char kopf[4097];
            ssize_t n = read(fd, kopf, sizeof(kopf) - 1);
            close(fd);
            if(n > 0) {
                kopf[n] = 0;
                char f[24], b[24];
                wert(kopf, "format", f, sizeof(f));
                /* Anzeige nur; geprueft (Signatur, Geraet, Folge) wird ausschliesslich im Hilfsprogramm.
                 * Format 1 wird angezeigt, damit die Ablehnung "nicht signiert" sichtbar begruendet wird. */
                if(!strcmp(f, "TVS-UPDATE-2") || !strcmp(f, "TVS-UPDATE-1")) {
                    m_medium = 1;
                    wert(kopf, "version", m_version, sizeof(m_version));
                    wert(kopf, "bytes", b, sizeof(b));
                    m_bytes = atoll(b);
                } else {
                    m_medium = -1;  /* Datentraeger vorhanden, aber kein gueltiges Paket */
                }
            }
        }
    }
    s->medium = m_medium;
    snprintf(s->medium_version, sizeof(s->medium_version), "%s", m_medium == 1 ? m_version : "");
    s->medium_bytes = m_medium == 1 ? m_bytes : 0;
    if(tvs_lies_datei(STATUS, t, sizeof(t)) == 0) {
        char z[16];
        wert(t, "phase", s->phase, sizeof(s->phase));
        wert(t, "fortschritt", z, sizeof(z));
        s->fortschritt = atoi(z);
        wert(t, "grund", s->grund, sizeof(s->grund));
    }
    if(lauf == 0) {
        pid = -1;
        if(code != 0 && strcmp(s->phase, "fehler")) {
            snprintf(s->phase, sizeof(s->phase), "fehler");
            if(!s->grund[0]) snprintf(s->grund, sizeof(s->grund), "update_abbruch");
        }
    }
    return 0;
}

static int installiere(void)
{
    if(tvs_hintergrund_laeuft(pid, NULL) == 1) return -1;
    mkdir("/run/tvs", 0755);
    unlink(STATUS);
    const char *argv[] = { helfer, "installiere", NULL };
    pid = tvs_hintergrund("/run/tvs/update-ausgabe", argv);
    return pid > 0 ? 0 : -1;
}

static const char *status(void) { return "update_ab"; }
static int verfuegbar(void) { return 1; }

const tvs_update_t tvs_update_ab = { "ab-grub", start, status, verfuegbar, lage, installiere };
/* Gleiches Verfahren mit U-Boot als Bootlader (qemu-aarch64); nur die Bootsteuerung im Hilfsprogramm ist anders. */
const tvs_update_t tvs_update_ab_uboot = { "ab-uboot", start, status, verfuegbar, lage, installiere };
