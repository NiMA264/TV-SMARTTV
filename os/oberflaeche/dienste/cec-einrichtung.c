/* tvs-cec: richtet einen HDMI-CEC-Adapter (Linux CEC-API, herstellerneutral) als Wiedergabegeraet ein, damit
 * Tasten der Fernseher-Fernbedienung (CEC "User Control Pressed") als Eingabeereignisse ankommen
 * (Kernel: CONFIG_MEDIA_CEC_RC, Weiterleitung mit CEC_LOG_ADDRS_FL_ALLOW_RC_PASSTHRU).
 *   tvs-cec [--geraet /dev/cec0] [--name TV-SMARTTV] [--nur-pruefen]
 * Ausgabe: eine Zeile "TVS:cec {...}". Rueckgabe 0 = eingerichtet bzw. vorhanden, 1 = nicht moeglich, 2 = Aufruf.
 * Sendet selbst keine Befehle an den Fernseher (kein Einschalten, kein Umschalten der Quelle). */
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <sys/ioctl.h>
#include <unistd.h>
#include <linux/cec.h>

int main(int argc, char **argv)
{
    const char *geraet = "/dev/cec0", *name = "TV-SMARTTV";
    int nur_pruefen = 0;
    for(int i = 1; i < argc; i++) {
        if(!strcmp(argv[i], "--geraet") && i + 1 < argc) geraet = argv[++i];
        else if(!strcmp(argv[i], "--name") && i + 1 < argc) name = argv[++i];
        else if(!strcmp(argv[i], "--nur-pruefen")) nur_pruefen = 1;
        else { fprintf(stderr, "tvs-cec [--geraet /dev/cec0] [--name NAME] [--nur-pruefen]\n"); return 2; }
    }
    int fd = open(geraet, O_RDWR);
    if(fd < 0) { printf("TVS:cec {\"geraet\":\"%s\",\"fehler\":\"%s\"}\n", geraet, strerror(errno)); return 1; }
    struct cec_caps caps;
    memset(&caps, 0, sizeof(caps));
    if(ioctl(fd, CEC_ADAP_G_CAPS, &caps) < 0) {
        printf("TVS:cec {\"geraet\":\"%s\",\"fehler\":\"caps %s\"}\n", geraet, strerror(errno)); close(fd); return 1;
    }
    int rc = !!(caps.capabilities & CEC_CAP_RC), la = !!(caps.capabilities & CEC_CAP_LOG_ADDRS);
    __u16 pa = CEC_PHYS_ADDR_INVALID;
    ioctl(fd, CEC_ADAP_G_PHYS_ADDR, &pa);
    int ergebnis = 0;
    const char *zustand = "geprueft";
    if(!nur_pruefen) {
        if(!la) { zustand = "keine_logische_adresse_moeglich"; ergebnis = 1; }
        else {
            struct cec_log_addrs l;
            memset(&l, 0, sizeof(l));
            l.cec_version = CEC_OP_CEC_VERSION_1_4;
            l.vendor_id = CEC_VENDOR_ID_NONE;
            l.num_log_addrs = 1;
            l.log_addr_type[0] = CEC_LOG_ADDR_TYPE_PLAYBACK;
            l.primary_device_type[0] = CEC_OP_PRIM_DEVTYPE_PLAYBACK;
            l.all_device_types[0] = CEC_OP_ALL_DEVTYPE_PLAYBACK;
            l.flags = rc ? CEC_LOG_ADDRS_FL_ALLOW_RC_PASSTHRU : 0;
            snprintf(l.osd_name, sizeof(l.osd_name), "%s", name);
            /* vorhandene Adressen zuerst freigeben, dann neu beanspruchen */
            struct cec_log_addrs leer;
            memset(&leer, 0, sizeof(leer));
            ioctl(fd, CEC_ADAP_S_LOG_ADDRS, &leer);
            if(ioctl(fd, CEC_ADAP_S_LOG_ADDRS, &l) < 0) { zustand = strerror(errno); ergebnis = 1; }
            else zustand = l.log_addr[0] == CEC_LOG_ADDR_INVALID ? "keine_adresse_frei" : "eingerichtet";
            if(l.log_addr[0] == CEC_LOG_ADDR_INVALID) ergebnis = 1;
            printf("TVS:cec {\"geraet\":\"%s\",\"treiber\":\"%.32s\",\"rc_weiterleitung\":%d,\"phys\":\"%x.%x.%x.%x\","
                   "\"log_addr\":%d,\"zustand\":\"%s\"}\n", geraet, caps.driver, rc, pa >> 12, (pa >> 8) & 15, (pa >> 4) & 15,
                   pa & 15, l.log_addr[0], zustand);
            close(fd);
            return ergebnis;
        }
    }
    printf("TVS:cec {\"geraet\":\"%s\",\"treiber\":\"%.32s\",\"rc_moeglich\":%d,\"log_addrs_moeglich\":%d,\"phys\":\"%x.%x.%x.%x\","
           "\"zustand\":\"%s\"}\n", geraet, caps.driver, rc, la, pa >> 12, (pa >> 8) & 15, (pa >> 4) & 15, pa & 15, zustand);
    close(fd);
    return ergebnis;
}
