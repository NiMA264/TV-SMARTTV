/* Bootloader, Update und Board-Support im generischen Linux-Rahmen. */
#include <signal.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include "tvs_hal.h"

static int lies_datei(const char *pfad, char *ziel, size_t n)
{
    FILE *f = fopen(pfad, "r");
    if(!f) return -1;
    size_t r = fread(ziel, 1, n - 1, f);
    fclose(f);
    ziel[r] = 0;
    ziel[strcspn(ziel, "\r\n")] = 0;
    return 0;
}

/* ---------- Bootloader: GRUB (BIOS), Modus ueber die Kernel-Befehlszeile ---------- */
static char modus_[24] = "normal";

static int grub_start(const tvs_profil_t *p)
{
    (void)p;
    char zeile[1024];
    if(lies_datei("/proc/cmdline", zeile, sizeof(zeile)) != 0) return -1;
    const char *m = strstr(zeile, "tvs.modus=");
    if(m) {
        m += strlen("tvs.modus=");
        size_t n = strcspn(m, " ");
        if(n >= sizeof(modus_)) n = sizeof(modus_) - 1;
        memcpy(modus_, m, n);
        modus_[n] = 0;
    }
    if(strcmp(modus_, "normal") && strcmp(modus_, "wiederherstellung")) strcpy(modus_, "normal");
    return 0;
}
static const char *grub_modus(void) { return modus_; }
static const char *grub_beschreibung(void) { return "GRUB 2 (BIOS), Eintraege Normal und Wiederherstellung"; }
const tvs_bootloader_t tvs_bootloader_grub = { "grub-bios", grub_start, grub_modus, grub_beschreibung };
/* Kernel direkt gestartet (QEMU -kernel, Profil qemu-aarch64): dieselbe Auswertung von tvs.modus, kein A/B. */
static const char *direkt_beschreibung(void) { return "Kernel direkt gestartet (ohne Bootlader-Menue), Modus ueber tvs.modus"; }
const tvs_bootloader_t tvs_bootloader_direkt = { "kernel-direkt", grub_start, grub_modus, direkt_beschreibung };
/* U-Boot mit signiertem FIT-Abbild (Profil qemu-aarch64): Modus ebenfalls ueber tvs.modus. */
static const char *uboot_beschreibung(void) { return "U-Boot, signiertes FIT-Abbild (RSA-3072), Normal und Wiederherstellung"; }
const tvs_bootloader_t tvs_bootloader_uboot = { "uboot-fit", grub_start, grub_modus, uboot_beschreibung };

/* ---------- Update: im Emulatorprofil nicht vorhanden ---------- */
static int keins_start(const tvs_profil_t *p) { (void)p; return 0; }
/* Liefert einen Textschluessel; die Oberflaeche uebersetzt ihn. */
static const char *keins_status(void) { return "update_keins"; }
static int keins_verfuegbar(void) { return 0; }
const tvs_update_t tvs_update_keins = { "keins", keins_start, keins_status, keins_verfuegbar, NULL, NULL };

/* ---------- BSP: generisches Linux, Angaben aus DMI und /proc/cpuinfo ---------- */
static char board_[96] = "unbekannt", prozessor_[96] = "unbekannt", eingriff_[64] = "";

static int bsp_start(const tvs_profil_t *p)
{
    char hersteller[48] = "", produkt[48] = "";
    lies_datei("/sys/class/dmi/id/sys_vendor", hersteller, sizeof(hersteller));
    lies_datei("/sys/class/dmi/id/product_name", produkt, sizeof(produkt));
    if(hersteller[0] || produkt[0]) snprintf(board_, sizeof(board_), "%s %s", hersteller, produkt);
    /* ARM ohne DMI: Modell aus dem Device Tree */
    else if(lies_datei("/sys/firmware/devicetree/base/model", produkt, sizeof(produkt)) == 0 && produkt[0]) snprintf(board_, sizeof(board_), "%s", produkt);
    FILE *f = fopen("/proc/cpuinfo", "r");
    if(f) {
        char zeile[256];
        while(fgets(zeile, sizeof(zeile), f))
            if((!strncmp(zeile, "model name", 10) || !strncmp(zeile, "CPU part", 8)) && strchr(zeile, ':')) {
                snprintf(prozessor_, sizeof(prozessor_), "%s", strchr(zeile, ':') + 2);
                prozessor_[strcspn(prozessor_, "\n")] = 0;
                break;
            }
        fclose(f);
    }
    /* Testeingriffe nur, wenn das Profil sie ausdruecklich erlaubt und die Quelle nennt (Emulator). */
    const char *quelle = tvs_profil_wert(p, "testeingriffe.quelle", "");
    if(!strcmp(tvs_profil_wert(p, "testeingriffe", ""), "ja") && quelle[0] == '/')
        lies_datei(quelle, eingriff_, sizeof(eingriff_));
    return 0;
}
static const char *bsp_board(void) { return board_; }
static const char *bsp_prozessor(void) { return prozessor_; }
/* BusyBox-init: SIGTERM startet neu, SIGUSR2 schaltet aus. init fuehrt dabei die shutdown-Eintraege aus. */
static int bsp_neustart(void) { sync(); return kill(1, SIGTERM); }
static int bsp_ausschalten(void) { sync(); return kill(1, SIGUSR2); }
static const char *bsp_testeingriff(void) { return eingriff_; }
const tvs_bsp_t tvs_bsp_linux = {
    "linux-generisch", bsp_start, bsp_board, bsp_prozessor, bsp_neustart, bsp_ausschalten, bsp_testeingriff,
};
