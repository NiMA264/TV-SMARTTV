/* Stillstandsmelder der Oberflaeche (Fehlersuche, siehe stillstand.h).
 *
 * Ein eigener Faden sieht fuenfmal je Sekunde nach, wann die Hauptschleife zuletzt eine Phase begonnen hat. Steht sie
 * seit mindestens 1 s, nimmt er einen Befund auf: Ort in der Schleife und Taetigkeit der Oberflaeche (z. B. Aufbau
 * einer Ansicht), Zustand, Kernel-Wartestelle (wchan) und Systemaufruf des Hauptfadens, Zustand und Rechenzeit aller
 * Faeden, Rechenzeit des ganzen Systems (Nutzer, System, Leerlauf, Warten auf E/A), blockierte Prozesse, Last und,
 * falls der Kernel sie hat, Druckwerte (PSI). Dazu den Stand der Wiedergabe (Warteschlangen, Uhr, Tonverzoegerung),
 * ohne deren Sperre zu nehmen. Endet der Stillstand, meldet er "stillstand" mit den Aenderungen waehrend der Dauer.
 * Dauert er 5 s, meldet er schon "stillstand_laeuft" (vor dem Watchdog, der nach 10 s ausloest).
 *
 * waechter_luecke_ms: so lange bekam der Waechter selbst keine Rechenzeit. Ist sie etwa so lang wie der Stillstand,
 * stand der ganze Gast (z. B. Emulator ohne Rechenzeit auf dem Wirt), nicht nur die Oberflaeche.
 */
#define _GNU_SOURCE
#include <dirent.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include "app.h"
#include "stillstand.h"

#define SCHWELLE_MS 1000UL
#define LAEUFT_MS 5000UL
#define MAX_FAEDEN 10

static _Atomic unsigned long schleife_ms;
static _Atomic int schleife_ort;
static _Atomic(const char *) taet_art;
static _Atomic(const char *) taet_name;
static pthread_mutex_t wg_m = PTHREAD_MUTEX_INITIALIZER;
static const tvs_video_t *wg_v;
static tvs_wiedergabe_t *wg_w;

static const char *const ORTE[] = { "start", "eingabe", "takt", "lvgl", "puls", "warten" };

void tvs_schleife(tvs_ort_t ort)
{
    atomic_store_explicit(&schleife_ort, (int)ort, memory_order_relaxed);
    atomic_store_explicit(&schleife_ms, tvs_uptime_ms(), memory_order_release);
}

void tvs_taetigkeit(const char *art, const char *name)
{
    atomic_store(&taet_name, name);
    atomic_store(&taet_art, art);
}

void tvs_stillstand_wiedergabe(const tvs_video_t *v, tvs_wiedergabe_t *w)
{
    pthread_mutex_lock(&wg_m);
    wg_v = v;
    wg_w = w;
    pthread_mutex_unlock(&wg_m);
}

typedef struct {
    int tid;
    char name[16];
    char zustand;
    long ticks;
} faden_t;

typedef struct {
    unsigned long t;
    long cpu[8];                        /* user nice system idle iowait irq softirq steal (Ticks) */
    long blockiert;
    char last[12];
    char psi_cpu[16], psi_io[16];
    char wchan[40], syscall[24];
    char haupt_zustand;
    int n;
    faden_t f[MAX_FAEDEN];
} befund_t;

static int lies(const char *pfad, char *z, size_t n)
{
    FILE *f = fopen(pfad, "r");
    if(!f) { z[0] = 0; return -1; }
    size_t r = fread(z, 1, n - 1, f);
    fclose(f);
    z[r] = 0;
    return 0;
}

/* Nur unbedenkliche Zeichen in JSON-Texte */
static void sauber(char *ziel, size_t n, const char *quelle)
{
    size_t i = 0;
    for(const char *s = quelle ? quelle : ""; *s && i + 1 < n; s++) {
        char c = *s;
        ziel[i++] = ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '-' || c == '_' || c == '.') ? c : '_';
    }
    ziel[i] = 0;
}

static void faden_lies(int tid, faden_t *f)
{
    char pfad[64], t[512];
    snprintf(pfad, sizeof(pfad), "/proc/self/task/%d/stat", tid);
    f->tid = tid;
    f->zustand = '?';
    f->ticks = 0;
    f->name[0] = 0;
    if(lies(pfad, t, sizeof(t)) != 0) return;
    char *a = strchr(t, '('), *e = strrchr(t, ')');
    if(!a || !e || e < a) return;
    size_t l = (size_t)(e - a - 1);
    if(l >= sizeof(f->name)) l = sizeof(f->name) - 1;
    char roh[16];
    memcpy(roh, a + 1, l);
    roh[l] = 0;
    sauber(f->name, sizeof(f->name), roh);
    f->zustand = e[2];
    /* nach ")": Feld 3 Zustand ... Feld 14 utime, 15 stime */
    int feld = 2;
    long u = 0, s = 0;
    for(const char *z = e + 1; *z; z++) {
        if(*z != ' ') continue;
        feld++;
        if(feld == 14) u = atol(z + 1);
        if(feld == 15) { s = atol(z + 1); break; }
    }
    f->ticks = u + s;
}

static void wert_nach(const char *text, const char *marke, char *ziel, size_t n)
{
    const char *p = strstr(text, marke);
    ziel[0] = 0;
    if(!p) return;
    p += strlen(marke);
    size_t i = 0;
    while(p[i] && p[i] != ' ' && p[i] != '\n' && i + 1 < n) { ziel[i] = p[i]; i++; }
    ziel[i] = 0;
}

static void nimm(befund_t *b)
{
    char t[4096];
    memset(b, 0, sizeof(*b));
    b->t = tvs_uptime_ms();
    if(lies("/proc/stat", t, sizeof(t)) == 0) {
        sscanf(t, "cpu %ld %ld %ld %ld %ld %ld %ld %ld", &b->cpu[0], &b->cpu[1], &b->cpu[2], &b->cpu[3], &b->cpu[4], &b->cpu[5],
               &b->cpu[6], &b->cpu[7]);
        const char *p = strstr(t, "procs_blocked ");
        if(p) b->blockiert = atol(p + 14);
    }
    if(lies("/proc/loadavg", t, sizeof(t)) == 0) sscanf(t, "%11s", b->last);
    if(!b->last[0]) snprintf(b->last, sizeof(b->last), "-1");
    if(lies("/proc/pressure/cpu", t, sizeof(t)) == 0) wert_nach(t, "avg10=", b->psi_cpu, sizeof(b->psi_cpu));
    if(lies("/proc/pressure/io", t, sizeof(t)) == 0) wert_nach(t, "avg10=", b->psi_io, sizeof(b->psi_io));
    int haupt = (int)getpid();
    char pfad[64];
    snprintf(pfad, sizeof(pfad), "/proc/self/task/%d/wchan", haupt);
    char roh[64];
    if(lies(pfad, roh, sizeof(roh)) == 0) sauber(b->wchan, sizeof(b->wchan), roh);
    snprintf(pfad, sizeof(pfad), "/proc/self/task/%d/syscall", haupt);
    if(lies(pfad, roh, sizeof(roh)) == 0) { roh[strcspn(roh, " \n")] = 0; sauber(b->syscall, sizeof(b->syscall), roh); }
    DIR *d = opendir("/proc/self/task");
    if(!d) return;
    struct dirent *e;
    while((e = readdir(d)) && b->n < MAX_FAEDEN) {
        int tid = atoi(e->d_name);
        if(tid <= 0) continue;
        faden_lies(tid, &b->f[b->n]);
        if(tid == haupt) b->haupt_zustand = b->f[b->n].zustand;
        b->n++;
    }
    closedir(d);
}

static void melde(const char *art, unsigned long dauer, int ort, const char *ta, const char *tn, unsigned long luecke,
                  const befund_t *v, const befund_t *n)
{
    long hz = sysconf(_SC_CLK_TCK);
    if(hz <= 0) hz = 100;
    char faeden[600] = "";
    size_t l = 0;
    for(int i = 0; i < v->n && l < sizeof(faeden) - 64; i++) {
        long jetzt = v->f[i].ticks;
        for(int k = 0; k < n->n; k++) if(n->f[k].tid == v->f[i].tid) jetzt = n->f[k].ticks;
        l += (size_t)snprintf(faeden + l, sizeof(faeden) - l, "%s{\"n\":\"%s\",\"z\":\"%c\",\"ms\":%ld}", i ? "," : "", v->f[i].name,
                              v->f[i].zustand, (jetzt - v->f[i].ticks) * 1000 / hz);
    }
    char wg[320] = "null";
    pthread_mutex_lock(&wg_m);
    if(wg_v && wg_w && wg_v->diagnose) wg_v->diagnose(wg_w, wg, sizeof(wg));
    pthread_mutex_unlock(&wg_m);
    char a[24], nm[40];
    sauber(a, sizeof(a), ta ? ta : "");
    sauber(nm, sizeof(nm), tn ? tn : "");
#define D(i) ((n->cpu[i] - v->cpu[i]) * 1000 / hz)
    tvs_ereignis(art,
                 "{\"dauer_ms\":%lu,\"ort\":\"%s\",\"taetigkeit\":\"%s%s%s\",\"waechter_luecke_ms\":%lu,"
                 "\"haupt\":{\"zustand\":\"%c\",\"wchan\":\"%s\",\"syscall\":\"%s\"},\"faeden\":[%s],"
                 "\"cpu_ms\":{\"nutzer\":%ld,\"system\":%ld,\"leerlauf\":%ld,\"io_warten\":%ld,\"steal\":%ld},"
                 "\"blockiert\":%ld,\"last1\":%s,\"psi_cpu\":\"%s\",\"psi_io\":\"%s\",\"wiedergabe\":%s}",
                 dauer, ORTE[ort >= 0 && ort < 6 ? ort : 0], a, nm[0] ? ":" : "", nm, luecke, v->haupt_zustand ? v->haupt_zustand : '?',
                 v->wchan, v->syscall, faeden, D(0) + D(1), D(2) + D(5) + D(6), D(3), D(4), D(7), n->blockiert, n->last, n->psi_cpu,
                 n->psi_io, wg);
#undef D
}

static void *waechter(void *arg)
{
    (void)arg;
    static befund_t vorher, nachher;
    unsigned long letzt = tvs_uptime_ms(), beginn = 0, luecke_max = 0;
    int still = 0, laeuft_gemeldet = 0, ort = 0;
    const char *ta = NULL, *tn = NULL;
    for(;;) {
        usleep(200000);
        unsigned long jetzt = tvs_uptime_ms();
        unsigned long luecke = jetzt - letzt > 200 ? jetzt - letzt - 200 : 0;
        letzt = jetzt;
        unsigned long s = atomic_load_explicit(&schleife_ms, memory_order_acquire);
        if(!s) continue;
        if(!still) {
            if(jetzt > s && jetzt - s >= SCHWELLE_MS) {
                still = 1;
                beginn = s;
                laeuft_gemeldet = 0;
                luecke_max = luecke;
                ort = atomic_load_explicit(&schleife_ort, memory_order_relaxed);
                ta = atomic_load(&taet_art);
                tn = atomic_load(&taet_name);
                nimm(&vorher);
            }
            continue;
        }
        if(luecke > luecke_max) luecke_max = luecke;
        if(s != beginn) {
            nimm(&nachher);
            melde("stillstand", s - beginn, ort, ta, tn, luecke_max, &vorher, &nachher);
            still = 0;
        } else if(!laeuft_gemeldet && jetzt - beginn >= LAEUFT_MS) {
            nimm(&nachher);
            melde("stillstand_laeuft", jetzt - beginn, ort, ta, tn, luecke_max, &vorher, &nachher);
            laeuft_gemeldet = 1;
        }
    }
    return NULL;
}

void tvs_stillstand_start(void)
{
    pthread_t f;
    pthread_attr_t a;
    pthread_attr_init(&a);
    pthread_attr_setdetachstate(&a, PTHREAD_CREATE_DETACHED);
    if(pthread_create(&f, &a, waechter, NULL) == 0) pthread_setname_np(f, "tvs-waechter");
    pthread_attr_destroy(&a);
}
