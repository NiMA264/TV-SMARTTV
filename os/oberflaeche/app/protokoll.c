/* Ereignisprotokoll fuer Abnahme und Fehlersuche. */
#include <stdarg.h>
#include <stdio.h>
#include <string.h>
#include <time.h>
#include "app.h"

static FILE *datei;

void tvs_protokoll_start(const tvs_speicher_t *speicher)
{
    if(!speicher) return;
    char pfad[256];
    snprintf(pfad, sizeof(pfad), "%s/protokoll/oberflaeche.log", speicher->datenpfad());
    datei = fopen(pfad, "a");
}

unsigned long tvs_uptime_ms(void)
{
    struct timespec t;
    clock_gettime(CLOCK_BOOTTIME, &t);
    return (unsigned long)t.tv_sec * 1000UL + (unsigned long)(t.tv_nsec / 1000000L);
}

long tvs_rss_kb(void)
{
    FILE *f = fopen("/proc/self/status", "r");
    long kb = -1;
    char zeile[128];
    while(f && fgets(zeile, sizeof(zeile), f))
        if(sscanf(zeile, "VmRSS: %ld kB", &kb) == 1) break;
    if(f) fclose(f);
    return kb;
}

/* Testeingriffe koennen kommagetrennt kombiniert werden, z. B. "last,oeffnen-synchron". */
int tvs_eingriff_hat(const char *liste, const char *name)
{
    size_t n = strlen(name);
    for(const char *p = liste ? liste : ""; *p; ) {
        size_t l = strcspn(p, ",");
        if(l == n && !strncmp(p, name, n)) return 1;
        p += l;
        if(*p == ',') p++;
    }
    return 0;
}

const char *tvs_json(const char *text)
{
    static char puffer[4][256];
    static int n;
    char *z = puffer[n = (n + 1) % 4];
    size_t i = 0;
    for(const char *s = text ? text : ""; *s && i < sizeof(puffer[0]) - 3; s++) {
        unsigned char c = (unsigned char)*s;
        if(c == '"' || c == '\\') { z[i++] = '\\'; z[i++] = (char)c; }
        else if(c < 0x20) z[i++] = ' ';
        else z[i++] = (char)c;
    }
    z[i] = 0;
    return z;
}

void tvs_ereignis(const char *name, const char *json_format, ...)
{
    char inhalt[1536];
    va_list a;
    va_start(a, json_format);
    vsnprintf(inhalt, sizeof(inhalt), json_format, a);
    va_end(a);
    printf("TVS:%s %s\n", name, inhalt);
    fflush(stdout);
    if(datei) {
        fprintf(datei, "%lu %s %s\n", tvs_uptime_ms(), name, inhalt);
        fflush(datei);
    }
}
