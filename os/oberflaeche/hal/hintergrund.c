/* Hilfsprogramme im Hintergrund, damit die Oberflaeche waehrend DHCP, Diagnose oder Aktualisierung bedienbar bleibt. */
#include <fcntl.h>
#include <spawn.h>
#include <stdio.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>
#include "tvs_hal.h"

extern char **environ;

int tvs_hintergrund(const char *ausgabe, const char *const argv[])
{
    posix_spawn_file_actions_t fa;
    posix_spawn_file_actions_init(&fa);
    posix_spawn_file_actions_addopen(&fa, 0, "/dev/null", O_RDONLY, 0);
    posix_spawn_file_actions_addopen(&fa, 1, ausgabe, O_WRONLY | O_CREAT | O_TRUNC, 0644);
    posix_spawn_file_actions_addopen(&fa, 2, "/dev/null", O_WRONLY, 0);
    pid_t pid;
    int r = posix_spawn(&pid, argv[0], &fa, NULL, (char *const *)argv, environ);
    posix_spawn_file_actions_destroy(&fa);
    return r == 0 ? (int)pid : -1;
}

int tvs_hintergrund_laeuft(int pid, int *code)
{
    if(pid <= 0) return -1;
    int st;
    pid_t r = waitpid(pid, &st, WNOHANG);
    if(r == 0) return 1;
    if(r < 0) return -1;
    if(code) *code = WIFEXITED(st) ? WEXITSTATUS(st) : 128 + (WIFSIGNALED(st) ? WTERMSIG(st) : 0);
    return 0;
}

int tvs_lies_datei(const char *pfad, char *ziel, size_t n)
{
    FILE *f = fopen(pfad, "r");
    if(!f) { if(n) ziel[0] = 0; return -1; }
    size_t r = fread(ziel, 1, n - 1, f);
    fclose(f);
    ziel[r] = 0;
    return 0;
}
