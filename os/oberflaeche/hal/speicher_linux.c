/* Bestaendige Daten auf der Datenpartition. Schreiben ist atomar: temporaere Datei, fsync, rename, fsync des Ordners. */
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/statvfs.h>
#include <unistd.h>
#include "tvs_hal.h"

static char pfad[128] = "/daten";
static int bestaendig_ = 1;

static int start(const tvs_profil_t *p)
{
    snprintf(pfad, sizeof(pfad), "%s", tvs_profil_wert(p, "speicher.daten", "/daten"));
    /* S05daten legt diese Marke an, wenn die Datenpartition nicht eingehaengt werden konnte. */
    bestaendig_ = access("/run/tvs/daten-fluechtig", F_OK) != 0;
    return access(pfad, W_OK) == 0 ? 0 : -1;
}

static const char *datenpfad(void) { return pfad; }
static int bestaendig(void) { return bestaendig_; }

static int schreibe_atomar(const char *name, const char *inhalt)
{
    char ziel[256], tmp[260];
    snprintf(ziel, sizeof(ziel), "%s/%s", pfad, name);
    snprintf(tmp, sizeof(tmp), "%s.neu", ziel);
    int fd = open(tmp, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644);
    if(fd < 0) return -1;
    size_t n = strlen(inhalt);
    int ok = write(fd, inhalt, n) == (ssize_t)n && fsync(fd) == 0;
    ok = close(fd) == 0 && ok;
    if(!ok || rename(tmp, ziel) != 0) {
        unlink(tmp);
        return -1;
    }
    int d = open(pfad, O_RDONLY | O_DIRECTORY | O_CLOEXEC);
    if(d >= 0) {
        fsync(d);
        close(d);
    }
    return 0;
}

static char *lies(const char *name)
{
    char ziel[256];
    snprintf(ziel, sizeof(ziel), "%s/%s", pfad, name);
    FILE *f = fopen(ziel, "rb");
    if(!f) return NULL;
    char *puffer = malloc(65536);
    size_t n = puffer ? fread(puffer, 1, 65535, f) : 0;
    fclose(f);
    if(puffer) puffer[n] = 0;
    return puffer;
}

static int entferne(const char *name)
{
    char ziel[256];
    snprintf(ziel, sizeof(ziel), "%s/%s", pfad, name);
    if(unlink(ziel) != 0 && errno != ENOENT) return -1;
    int d = open(pfad, O_RDONLY | O_DIRECTORY | O_CLOEXEC);
    if(d >= 0) {
        fsync(d);
        close(d);
    }
    return 0;
}

static int belegung(unsigned long long *frei, unsigned long long *gesamt)
{
    struct statvfs s;
    if(statvfs(pfad, &s) != 0) return -1;
    *frei = (unsigned long long)s.f_bavail * s.f_frsize;
    *gesamt = (unsigned long long)s.f_blocks * s.f_frsize;
    return 0;
}

const tvs_speicher_t tvs_speicher_linux = {
    "linux", start, datenpfad, bestaendig, schreibe_atomar, lies, entferne, belegung,
};
