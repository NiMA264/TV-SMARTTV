/* Netzwerk ueber die Standardschnittstellen des Linux-Kernels (sysfs, getifaddrs, /proc/net/route).
 * Aendern und Pruefen laeuft ueber das Hilfsprogramm laut Profil (netz.helfer), damit die Oberflaeche
 * waehrend DHCP oder Ping bedienbar bleibt. Angezeigt wird nur, was der Kernel meldet. */
#include <arpa/inet.h>
#include <dirent.h>
#include <ifaddrs.h>
#include <netinet/in.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>
#include "tvs_hal.h"

#define AUSGABE "/run/tvs/netz-auftrag"

static char bevorzugt[16];
static char helfer[96] = "/usr/libexec/tvs-netz";
static char pruefname[64];
static int auftrag_pid = -1;

static int lies_zeile(const char *pfad, char *ziel, size_t n)
{
    FILE *f = fopen(pfad, "r");
    if(!f) return -1;
    int ok = fgets(ziel, (int)n, f) != NULL;
    fclose(f);
    if(!ok) return -1;
    ziel[strcspn(ziel, "\r\n")] = 0;
    return 0;
}

static int start(const tvs_profil_t *p)
{
    snprintf(bevorzugt, sizeof(bevorzugt), "%s", tvs_profil_wert(p, "netz.schnittstelle", ""));
    snprintf(helfer, sizeof(helfer), "%s", tvs_profil_wert(p, "netz.helfer", "/usr/libexec/tvs-netz"));
    snprintf(pruefname, sizeof(pruefname), "%s", tvs_profil_wert(p, "netz.pruefname", ""));
    return access("/sys/class/net", R_OK) == 0 ? 0 : -1;
}

static int dhcp_laeuft(const char *name)
{
    const char *muster[] = { "/run/udhcpc.%s.pid", "/var/run/udhcpc.%s.pid", "/run/tvs/udhcpc.%s.pid" };
    for(size_t i = 0; i < 3; i++) {
        char pfad[96], wert[16], proc[32];
        snprintf(pfad, sizeof(pfad), muster[i], name);
        if(lies_zeile(pfad, wert, sizeof(wert)) != 0) continue;
        snprintf(proc, sizeof(proc), "/proc/%d", atoi(wert));
        if(atoi(wert) > 0 && access(proc, F_OK) == 0) return 1;
    }
    return 0;
}

static void fuelle(const char *name, tvs_netzstatus_t *s)
{
    memset(s, 0, sizeof(*s));
    snprintf(s->schnittstelle, sizeof(s->schnittstelle), "%s", name);
    char pfad[96], wert[64];
    snprintf(pfad, sizeof(pfad), "/sys/class/net/%s/operstate", name);
    if(lies_zeile(pfad, wert, sizeof(wert)) != 0) { snprintf(s->art, sizeof(s->art), "-"); return; }
    s->vorhanden = 1;
    char traeger[8] = "";
    snprintf(pfad, sizeof(pfad), "/sys/class/net/%s/carrier", name);
    /* carrier ist nur bei aktivierter Schnittstelle lesbar; sonst gilt operstate. */
    if(lies_zeile(pfad, traeger, sizeof(traeger)) == 0) s->verbindung = traeger[0] == '1';
    else s->verbindung = strcmp(wert, "up") == 0;
    snprintf(pfad, sizeof(pfad), "/sys/class/net/%s/wireless", name);
    if(access(pfad, F_OK) == 0) snprintf(s->art, sizeof(s->art), "wlan");
    else {
        snprintf(pfad, sizeof(pfad), "/sys/class/net/%s/type", name);
        snprintf(s->art, sizeof(s->art), "%s",
                 lies_zeile(pfad, wert, sizeof(wert)) == 0 && !strcmp(wert, "1") ? "ethernet" : "sonstige");
    }
    snprintf(pfad, sizeof(pfad), "/sys/class/net/%s/address", name);
    lies_zeile(pfad, s->mac, sizeof(s->mac));

    struct ifaddrs *liste, *a;
    if(getifaddrs(&liste) == 0) {
        for(a = liste; a; a = a->ifa_next)
            if(a->ifa_addr && a->ifa_addr->sa_family == AF_INET && strcmp(a->ifa_name, name) == 0) {
                inet_ntop(AF_INET, &((struct sockaddr_in *)a->ifa_addr)->sin_addr, s->ipv4, sizeof(s->ipv4));
                if(a->ifa_netmask) {
                    unsigned m = ntohl(((struct sockaddr_in *)a->ifa_netmask)->sin_addr.s_addr);
                    while(m & 0x80000000u) { s->praefix++; m <<= 1; }
                }
                break;
            }
        freeifaddrs(liste);
    }
    FILE *f = fopen("/proc/net/route", "r");
    if(f) {
        char zeile[256], n[32];
        unsigned ziel, gw, flags;
        while(fgets(zeile, sizeof(zeile), f))
            if(sscanf(zeile, "%31s %x %x %x", n, &ziel, &gw, &flags) == 4 && ziel == 0 && strcmp(n, name) == 0) {
                struct in_addr g = { .s_addr = gw };
                inet_ntop(AF_INET, &g, s->gateway, sizeof(s->gateway));
                break;
            }
        fclose(f);
    }
    f = fopen("/etc/resolv.conf", "r");
    if(f) {
        char zeile[128];
        while(fgets(zeile, sizeof(zeile), f))
            if(sscanf(zeile, "nameserver %45s", s->dns) == 1) break;
        fclose(f);
    }
    s->dhcp = dhcp_laeuft(name);
    /* Ohne Adresse gilt die Verbindung nicht als nutzbar. */
    s->verbunden = s->verbindung && s->ipv4[0];
}

static int liste(tvs_netzstatus_t *s, int max)
{
    DIR *d = opendir("/sys/class/net");
    if(!d) return 0;
    int n = 0;
    struct dirent *e;
    char namen[16][16];
    while((e = readdir(d)) && n < 16) {
        if(e->d_name[0] == '.' || !strcmp(e->d_name, "lo") || strlen(e->d_name) >= 16) continue;
        snprintf(namen[n++], 16, "%s", e->d_name);
    }
    closedir(d);
    /* Feste Reihenfolge, damit die Anzeige nicht springt. */
    qsort(namen, (size_t)n, sizeof(namen[0]), (int (*)(const void *, const void *))strcmp);
    int k = 0;
    for(int i = 0; i < n && k < max; i++) fuelle(namen[i], &s[k++]);
    return k;
}

static int status(tvs_netzstatus_t *s)
{
    if(bevorzugt[0]) {
        fuelle(bevorzugt, s);
        if(s->vorhanden) return 0;
    }
    tvs_netzstatus_t alle[8];
    int n = liste(alle, 8);
    for(int i = 0; i < n; i++)
        if(alle[i].verbindung && !strcmp(alle[i].art, "ethernet")) { *s = alle[i]; return 0; }
    if(n) { *s = alle[0]; return 0; }
    fuelle(bevorzugt[0] ? bevorzugt : "-", s);
    return 0;
}

static int auftrag(char *ergebnis, size_t n)
{
    int code = 0;
    int laeuft = tvs_hintergrund_laeuft(auftrag_pid, &code) == 1;
    tvs_lies_datei(AUSGABE, ergebnis, n);
    if(!laeuft) auftrag_pid = -1;
    return laeuft;
}

static int starte(const char *const argv[])
{
    if(tvs_hintergrund_laeuft(auftrag_pid, NULL) == 1) return -1;  /* ein Auftrag zugleich */
    if(access("/run/tvs", F_OK) != 0 && mkdir("/run/tvs", 0755) != 0) return -1;
    auftrag_pid = tvs_hintergrund(AUSGABE, argv);
    return auftrag_pid > 0 ? 0 : -1;
}

static int setze(const tvs_netzkonfig_t *k)
{
    tvs_netzstatus_t s;
    status(&s);
    char praefix[8];
    snprintf(praefix, sizeof(praefix), "%d", k->praefix);
    if(!k->statisch) {
        const char *argv[] = { helfer, "dhcp", s.schnittstelle, NULL };
        return starte(argv);
    }
    const char *argv[] = { helfer, "statisch", s.schnittstelle, k->ipv4, praefix, k->gateway, k->dns[0] ? k->dns : "-", NULL };
    return starte(argv);
}

static int diagnose(void)
{
    tvs_netzstatus_t s;
    status(&s);
    const char *argv[] = { helfer, "diagnose", s.schnittstelle, s.gateway[0] ? s.gateway : "-", s.dns[0] ? s.dns : "-",
                           pruefname[0] ? pruefname : "-", NULL };
    return starte(argv);
}

const tvs_netz_t tvs_netz_linux = { "linux", start, status, liste, setze, diagnose, auftrag };
