/* tvs-wache: System-Watchdog fuer Systemstart und laufende Oberflaeche.
 *
 * Bedient den Hardware-Watchdog (/dev/watchdog) nur, solange das System gesund ist:
 *   - bis wache.start_s nach dem Start dieses Dienstes muss die Oberflaeche gestartet sein: Bereitmarke
 *     (/run/tvs/bereit) und erster Puls (/run/tvs/puls),
 *   - danach muss ihr Puls (ein Zaehler, den die laufende Oberflaeche jede Sekunde erhoeht: Hauptschleife und
 *     Startmessung je Bild) sich mindestens alle wache.puls_max_s Sekunden aendern.
 * Sonst meldet der Dienst den Fehler, laesst den Zaehler in der Bootsteuerung erhoehen (Helfer, mit Zeitlimit)
 * und bedient den Watchdog nicht mehr: Die Hardware setzt das System nach wache.zeit_s Sekunden zurueck.
 * Reagiert die Hardware nicht, startet der Dienst das System selbst neu und meldet das.
 *
 * Gegen endlose Neustartschleifen zaehlt die Bootsteuerung jeden Start und jede Ausloesung (GRUB und
 * tvs-update); nach drei Fehlstarts wechselt GRUB auf die andere gueltige Partition oder in die
 * Wiederherstellung, die ohne Watchdog und ohne automatischen Neustart laeuft.
 * Nach wache.gesund_s Sekunden gesunden Betriebs wird der Startzaehler zurueckgesetzt, nach
 * wache.gesund_lang_s auch der Zaehler der Ausloesungen.
 */
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <linux/watchdog.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

#define PROFIL "/etc/tvs/profil.conf"

static char profil_text[8192];

static const char *wert(const char *schluessel, const char *vorgabe)
{
    static char aus[8][160];
    static int naechster;
    size_t k = strlen(schluessel);
    for(const char *z = profil_text; z && *z;) {
        if(!strncmp(z, schluessel, k) && z[k] == '=') {
            char *ziel = aus[naechster++ % 8];
            size_t l = strcspn(z + k + 1, "\n");
            if(l >= sizeof(aus[0])) l = sizeof(aus[0]) - 1;
            memcpy(ziel, z + k + 1, l);
            ziel[l] = 0;
            return ziel;
        }
        z = strchr(z, '\n');
        if(z) z++;
    }
    return vorgabe;
}

static double jetzt(void)
{
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return t.tv_sec + t.tv_nsec / 1e9;
}

static void melde(const char *ereignis, const char *zusatz)
{
    printf("TVS:wache {\"ereignis\":\"%s\"%s%s}\n", ereignis, zusatz && *zusatz ? "," : "", zusatz ? zusatz : "");
    fflush(stdout);
}

/* Befund vor einer Ausloesung: Zustand jedes Fadens der Oberflaeche (R rechnet, S schlaeft, D wartet auf E/A),
 * CPU-Zeit in Ticks und Wartestelle im Kernel. Zeigt, ob die Hauptschleife rechnete, auf eine Sperre wartete
 * (futex) oder gar nicht lief. Ausgabe als eine Zeile "TVS:wache {"ereignis":"befund",...}". */
static void befund(void)
{
    DIR *d = opendir("/proc");
    if(!d) return;
    struct dirent *e;
    char z[1200];
    int n = snprintf(z, sizeof(z), "\"faeden\":[");
    while((e = readdir(d))) {
        if(e->d_name[0] < '0' || e->d_name[0] > '9') continue;
        char pfad[300], name[32] = "";
        snprintf(pfad, sizeof(pfad), "/proc/%s/comm", e->d_name);
        FILE *f = fopen(pfad, "r");
        if(!f) continue;
        if(!fgets(name, sizeof(name), f)) name[0] = 0;
        fclose(f);
        name[strcspn(name, "\n")] = 0;
        if(strcmp(name, "tvs-oberflaeche")) continue;
        snprintf(pfad, sizeof(pfad), "/proc/%s/task", e->d_name);
        DIR *td = opendir(pfad);
        struct dirent *te;
        int erster = 1;
        while(td && (te = readdir(td))) {
            if(te->d_name[0] < '0' || te->d_name[0] > '9') continue;
            char st[512] = "", wchan[48] = "", tname[32] = "";
            char p2[560];
            snprintf(p2, sizeof(p2), "/proc/%s/task/%s/stat", e->d_name, te->d_name);
            FILE *g = fopen(p2, "r");
            if(g) { if(!fgets(st, sizeof(st), g)) st[0] = 0; fclose(g); }
            snprintf(p2, sizeof(p2), "/proc/%s/task/%s/wchan", e->d_name, te->d_name);
            g = fopen(p2, "r");
            if(g) { if(!fgets(wchan, sizeof(wchan), g)) wchan[0] = 0; fclose(g); }
            snprintf(p2, sizeof(p2), "/proc/%s/task/%s/comm", e->d_name, te->d_name);
            g = fopen(p2, "r");
            if(g) { if(!fgets(tname, sizeof(tname), g)) tname[0] = 0; fclose(g); }
            tname[strcspn(tname, "\n")] = 0;
            /* Nach dem Namen in Klammern: Zustand, dann Felder bis utime (14) und stime (15) */
            char *r = strrchr(st, ')');
            char zustand = '?';
            unsigned long ut = 0, stz = 0;
            if(r) sscanf(r + 2, "%c %*d %*d %*d %*d %*d %*u %*u %*u %*u %*u %lu %lu", &zustand, &ut, &stz);
            if(n < (int)sizeof(z) - 120)
                n += snprintf(z + n, sizeof(z) - (size_t)n, "%s{\"tid\":%s,\"name\":\"%s\",\"zustand\":\"%c\",\"cpu_ticks\":%lu,\"wartet\":\"%s\"}",
                              erster ? "" : ",", te->d_name, tname, zustand, ut + stz, wchan);
            erster = 0;
        }
        if(td) closedir(td);
        break;
    }
    closedir(d);
    if(n < (int)sizeof(z) - 2) snprintf(z + n, sizeof(z) - (size_t)n, "]");
    melde("befund", z);
}

/* Helfer mit Zeitlimit; ein haengender Helfer darf die Ueberwachung nicht blockieren. */
static int helfer(const char *pfad, const char *a1, const char *a2, int limit_s)
{
    pid_t p = fork();
    if(p == 0) {
        execl(pfad, pfad, a1, a2, (char *)NULL);
        _exit(127);
    }
    if(p < 0) return -1;
    for(int i = 0; i < limit_s * 10; i++) {
        int st;
        if(waitpid(p, &st, WNOHANG) == p) return WIFEXITED(st) ? WEXITSTATUS(st) : -1;
        usleep(100000);
    }
    kill(p, SIGKILL);
    waitpid(p, NULL, 0);
    return -2;
}

static long lies_puls(const char *pfad)
{
    char t[32] = "";
    int fd = open(pfad, O_RDONLY | O_CLOEXEC);
    if(fd < 0) return -1;
    ssize_t n = read(fd, t, sizeof(t) - 1);
    close(fd);
    if(n <= 0) return -1;
    t[n] = 0;
    return strtol(t, NULL, 10);
}

int main(void)
{
    /* Umlenkungen nur fuer Einheitstests ausserhalb des Geraets */
    const char *profil_pfad = getenv("TVS_PROFIL") ? getenv("TVS_PROFIL") : PROFIL;
    const char *run = getenv("TVS_RUN") ? getenv("TVS_RUN") : "/run/tvs";
    const char *neustart = getenv("TVS_NEUSTART");
    FILE *f = fopen(profil_pfad, "r");
    if(f) { size_t n = fread(profil_text, 1, sizeof(profil_text) - 1, f); profil_text[n] = 0; fclose(f); }
    const char *geraet = wert("wache.geraet", "/dev/watchdog");
    int zeit_s = atoi(wert("wache.zeit_s", "20"));
    int start_s = atoi(wert("wache.start_s", "60"));
    int puls_max_s = atoi(wert("wache.puls_max_s", "10"));
    int gesund_s = atoi(wert("wache.gesund_s", "30"));
    int gesund_lang_s = atoi(wert("wache.gesund_lang_s", "1800"));
    int nachlauf_s = atoi(wert("wache.nachlauf_s", "15"));
    const char *update = wert("update.helfer", "/usr/libexec/tvs-update");
    char bereit[200], puls_datei[200];
    snprintf(bereit, sizeof(bereit), "%s/bereit", run);
    snprintf(puls_datei, sizeof(puls_datei), "%s/puls", run);

    signal(SIGPIPE, SIG_IGN);
    int fd = open(geraet, O_WRONLY | O_CLOEXEC);
    if(fd < 0) {
        char z[200];
        snprintf(z, sizeof(z), "\"geraet\":\"%s\",\"fehler\":\"%s\"", geraet, strerror(errno));
        melde("kein_geraet", z);
        return 1;
    }
    int t = zeit_s, boot = 0;
    int t_ok = ioctl(fd, WDIOC_SETTIMEOUT, &t) == 0;
    ioctl(fd, WDIOC_GETTIMEOUT, &t);
    ioctl(fd, WDIOC_GETBOOTSTATUS, &boot);
    struct watchdog_info info;
    memset(&info, 0, sizeof(info));
    ioctl(fd, WDIOC_GETSUPPORT, &info);
    {
        char z[300];
        snprintf(z, sizeof(z), "\"geraet\":\"%s\",\"treiber\":\"%s\",\"zeit_s\":%d,\"zeit_gesetzt\":%d,\"bootstatus\":%d,\"start_s\":%d,\"puls_max_s\":%d",
                 geraet, (const char *)info.identity, t, t_ok, boot, start_s, puls_max_s);
        melde("start", z);
    }

    double t0 = jetzt(), letzte_aenderung = t0, bereit_seit = 0;
    long puls_alt = -2;
    int gesund_gemeldet = 0, gesund_lang_gemeldet = 0;
    const char *grund = NULL;
    double letzte_probe = t0, luecken = 0;
    for(;;) {
        double n = jetzt();
        /* Bekam dieser Dienst selbst laenger keine Rechenzeit (System angehalten, Emulator ohne Rechenzeit auf dem
         * Wirt), konnte auch die Oberflaeche nicht laufen: Die Luecke zaehlt nicht als Haenger. Die Uhr des Gastes
         * springt nach einer solchen Pause vor. */
        if(n - letzte_probe > 3.0) {
            double luecke = n - letzte_probe - 1.0;
            luecken += luecke;
            t0 += luecke;
            letzte_aenderung += luecke;
            if(bereit_seit) bereit_seit += luecke;
            char z[96];
            snprintf(z, sizeof(z), "\"luecke_s\":%.1f,\"summe_s\":%.1f", luecke, luecken);
            melde("luecke", z);
        }
        letzte_probe = n;
        int ist_bereit = access(bereit, F_OK) == 0;
        long puls = lies_puls(puls_datei);
        if(puls != puls_alt) { puls_alt = puls; letzte_aenderung = n; }
        /* Ueberwacht wird der Zustand, der wirklich vorliegt:
         *   - Bis die Oberflaeche gestartet ist (Bereitmarke UND erster Puls), gilt nur die Startfrist start_s.
         *   - Danach gilt die Pulsfrist puls_max_s, gerechnet ab dem Start bzw. dem letzten Puls.
         * Zwischen Bereitmarke (erstes Bild) und erstem Puls laeuft die Startmessung der Darstellung; sie pulst
         * selbst je gezeichnetem Bild. Bis abnahme-p4-01 begann die Pulsfrist mit dem Start dieses Dienstes, danach
         * (Zwischenstand) mit der Bereitmarke: Beides liess eine laufende, nicht blockierte Oberflaeche als
         * "eingefroren" gelten, wenn der Start bzw. die Messung laenger als puls_max_s dauerte. */
        int gestartet = ist_bereit && puls >= 0;
        if(gestartet && !bereit_seit) { bereit_seit = n; letzte_aenderung = n; }

        if(!gestartet && n - t0 > start_s) grund = ist_bereit ? "kein_puls" : "kein_bereit";
        else if(gestartet && n - letzte_aenderung > puls_max_s) grund = "eingefroren";
        if(grund) break;

        ioctl(fd, WDIOC_KEEPALIVE, 0);
        if(bereit_seit && !gesund_gemeldet && n - bereit_seit >= gesund_s) {
            gesund_gemeldet = 1;
            int r = helfer(update, "gesund", "kurz", 10);
            char z[64];
            snprintf(z, sizeof(z), "\"art\":\"kurz\",\"ergebnis\":%d", r);
            melde("gesund", z);
        }
        if(bereit_seit && !gesund_lang_gemeldet && n - bereit_seit >= gesund_lang_s) {
            gesund_lang_gemeldet = 1;
            int r = helfer(update, "gesund", "lang", 10);
            char z[64];
            snprintf(z, sizeof(z), "\"art\":\"lang\",\"ergebnis\":%d", r);
            melde("gesund", z);
        }
        usleep(1000000);
    }

    /* Fehler: festhalten, dann den Watchdog auslaufen lassen. Die Datei bleibt offen, damit er scharf bleibt. */
    /* Zwei Befunde im Abstand von 2 s: Aendert sich die CPU-Zeit der Hauptschleife, rechnet sie (zu langsam),
     * sonst steht sie (Sperre, E/A oder keine Rechenzeit). */
    befund();
    sleep(2);
    befund();
    double seit = jetzt() - (bereit_seit ? letzte_aenderung : t0);
    int r = helfer(update, "wache", grund, 10);
    char z[160];
    snprintf(z, sizeof(z), "\"grund\":\"%s\",\"seit_s\":%.1f,\"helfer\":%d,\"zeit_s\":%d", grund, seit, r, t);
    melde("ausloesung", z);
    sync();
    sleep((unsigned)(t + nachlauf_s));
    /* Die Hardware hat nicht zurueckgesetzt: selbst neu starten, damit das System nicht haengen bleibt. */
    melde("wirkungslos", "\"aktion\":\"reboot -f\"");
    sync();
    if(neustart) execl("/bin/sh", "sh", "-c", neustart, (char *)NULL);
    else execl("/sbin/reboot", "reboot", "-f", (char *)NULL);
    return 2;
}
