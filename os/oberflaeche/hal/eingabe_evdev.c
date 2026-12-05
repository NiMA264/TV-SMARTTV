/* Fernbedienung ueber evdev. Jedes Geraet mit Tasten wird geoeffnet; die Zuordnung
 * Tastencode -> Funktion kommt ausschliesslich aus dem Profil (taste.<code>=<funktion>). */
#include <dirent.h>
#include <fcntl.h>
#include <linux/input.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <time.h>
#include <unistd.h>
#include "tvs_hal.h"

#define MAX_GERAETE 8
#define MAX_CODE 768

static int fds[MAX_GERAETE];
static int anzahl;
static unsigned char belegung[MAX_CODE];
static int uhr_bootzeit;

static void merke(const char *schluessel, const char *wert, void *ctx)
{
    (void)ctx;
    int code = atoi(schluessel + strlen("taste."));
    tvs_taste_t t = tvs_taste_aus_name(wert);
    if(code > 0 && code < MAX_CODE && t != TVS_TASTE_KEINE) belegung[code] = (unsigned char)t;
    else fprintf(stderr, "eingabe: Profilzeile %s=%s ungueltig\n", schluessel, wert);
}

static int hat_bit(const unsigned long *bits, int n)
{
    return (bits[n / (8 * sizeof(long))] >> (n % (8 * sizeof(long)))) & 1;
}

static int start(const tvs_profil_t *p)
{
    memset(belegung, 0, sizeof(belegung));
    tvs_profil_je(p, "taste.", merke, NULL);
    DIR *d = opendir("/dev/input");
    if(!d) return -1;
    struct dirent *e;
    while((e = readdir(d)) && anzahl < MAX_GERAETE) {
        if(strncmp(e->d_name, "event", 5) != 0) continue;
        char pfad[300];
        snprintf(pfad, sizeof(pfad), "/dev/input/%s", e->d_name);
        int fd = open(pfad, O_RDONLY | O_NONBLOCK | O_CLOEXEC);
        if(fd < 0) continue;
        unsigned long tasten[(KEY_MAX + 8 * sizeof(long)) / (8 * sizeof(long))] = { 0 };
        int nutzbar = 0;
        if(ioctl(fd, EVIOCGBIT(EV_KEY, sizeof(tasten)), tasten) >= 0)
            for(int c = 1; c < MAX_CODE && !nutzbar; c++) nutzbar = belegung[c] && hat_bit(tasten, c);
        if(nutzbar) {
            char name[128] = "?";
            ioctl(fd, EVIOCGNAME(sizeof(name)), name);
            /* Zeitstempel der Ereignisse auf derselben Uhr wie tvs_uptime_ms */
            int uhr = CLOCK_BOOTTIME;
            int uhr_ok = ioctl(fd, EVIOCSCLOCKID, &uhr) == 0;
            fprintf(stderr, "eingabe: %s (%s), Zeitstempel %s\n", pfad, name, uhr_ok ? "BOOTTIME" : "unbekannt");
            if(uhr_ok) uhr_bootzeit = 1;
            if(tvs_eingabe_fd_anzahl < TVS_EINGABE_MAX_FDS) tvs_eingabe_fds[tvs_eingabe_fd_anzahl++] = fd;
            fds[anzahl++] = fd;
        } else {
            close(fd);
        }
    }
    closedir(d);
    return anzahl > 0 ? 0 : -1;
}

static tvs_taste_t lies(void)
{
    struct input_event ev;
    for(int i = 0; i < anzahl; i++) {
        while(read(fds[i], &ev, sizeof(ev)) == (ssize_t)sizeof(ev)) {
            /* 1 = gedrueckt, 2 = gehalten (Wiederholung). Loslassen loest nichts aus. */
            if(ev.type == EV_KEY && (ev.value == 1 || ev.value == 2) && ev.code < MAX_CODE && belegung[ev.code]) {
                tvs_eingabe_zeitstempel_ms = uhr_bootzeit ? (unsigned long)ev.input_event_sec * 1000UL + (unsigned long)ev.input_event_usec / 1000UL : 0;
                return (tvs_taste_t)belegung[ev.code];
            }
        }
    }
    return TVS_TASTE_KEINE;
}

static int geraete(void) { return anzahl; }

const tvs_eingabe_t tvs_eingabe_evdev = { "evdev", start, lies, geraete };
