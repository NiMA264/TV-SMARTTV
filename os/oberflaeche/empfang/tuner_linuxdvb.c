/* Tuner-Adapter fuer die Linux-DVB-API (DVBv5-Properties, linux/dvb/frontend.h und dmx.h).
 * Herstellerneutral: nutzt nur, was der Treiber des Fernsehers ueber /dev/dvb/adapterN anbietet, und meldet nur
 * die Empfangswege, die der Treiber selbst nennt (DTV_ENUM_DELSYS).
 * STAND: uebersetzt und statisch geprueft, an keiner echten Tunerhardware erprobt. */
#define _DEFAULT_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <unistd.h>
#include <linux/dvb/dmx.h>
#include <linux/dvb/frontend.h>
#include "tvs_empfang.h"

#define MAX_STROM 16

struct tvs_tuner {
    char ort[128];
    char name[128];
    int fe;
    unsigned systeme;
    /* zuletzt genutzter Sektionsfilter, bleibt offen, solange dieselbe Tabelle gelesen wird */
    int dmx, dmx_pid, dmx_tid, dmx_maske;
    int strom_fd[MAX_STROM];
    int strom_n;
    char dvr[160];
    long fehler;
};

static int setze(int fd, struct dtv_property *p, unsigned n)
{
    struct dtv_properties ps = { .num = n, .props = p };
    return ioctl(fd, FE_SET_PROPERTY, &ps);
}

static tvs_tuner_t *oeffne(const char *ort, char *grund, size_t n)
{
    char pfad[160];
    snprintf(pfad, sizeof(pfad), "%s/frontend0", ort);
    int fe = open(pfad, O_RDWR | O_NONBLOCK | O_CLOEXEC);
    if(fe < 0) { snprintf(grund, n, errno == ENOENT ? "empfang_kein_tuner" : "empfang_tuner_belegt"); return NULL; }
    tvs_tuner_t *t = calloc(1, sizeof(*t));
    if(!t) { close(fe); snprintf(grund, n, "empfang_speicher"); return NULL; }
    tvs_kopiere(t->ort, sizeof(t->ort), ort);
    t->fe = fe;
    t->dmx = -1;
    struct dvb_frontend_info info;
    if(ioctl(fe, FE_GET_INFO, &info) == 0) tvs_kopiere(t->name, sizeof(t->name), info.name);
    else snprintf(t->name, sizeof(t->name), "DVB-Tuner");
    struct dtv_property p = { .cmd = DTV_ENUM_DELSYS };
    struct dtv_properties ps = { .num = 1, .props = &p };
    if(ioctl(fe, FE_GET_PROPERTY, &ps) == 0) {
        for(unsigned i = 0; i < p.u.buffer.len && i < sizeof(p.u.buffer.data); i++) {
            switch(p.u.buffer.data[i]) {
                case SYS_DVBS: t->systeme |= TVS_SYS_BIT(TVS_SYS_DVBS); break;
                case SYS_DVBS2: t->systeme |= TVS_SYS_BIT(TVS_SYS_DVBS2); break;
                case SYS_DVBC_ANNEX_A: t->systeme |= TVS_SYS_BIT(TVS_SYS_DVBC); break;
                case SYS_DVBT: t->systeme |= TVS_SYS_BIT(TVS_SYS_DVBT); break;
                case SYS_DVBT2: t->systeme |= TVS_SYS_BIT(TVS_SYS_DVBT2); break;
                default: break;         /* DAB, ATSC, ISDB u. a.: in dieser Schicht nicht umgesetzt */
            }
        }
    }
    if(!t->systeme) { close(fe); free(t); snprintf(grund, n, "empfang_tuner_ohne_dvb"); return NULL; }
    return t;
}

static unsigned systeme(tvs_tuner_t *t) { return t->systeme; }
static const char *name(tvs_tuner_t *t) { return t->name; }

static int fe_mod(tvs_modulation_t m)
{
    switch(m) {
        case TVS_MOD_QPSK: return QPSK;
        case TVS_MOD_8PSK: return PSK_8;
        case TVS_MOD_QAM16: return QAM_16;
        case TVS_MOD_QAM32: return QAM_32;
        case TVS_MOD_QAM64: return QAM_64;
        case TVS_MOD_QAM128: return QAM_128;
        case TVS_MOD_QAM256: return QAM_256;
        default: return QAM_AUTO;
    }
}

static int stimme(tvs_tuner_t *t, const tvs_auftrag_t *a)
{
    tvs_weg_t w = tvs_system_weg(a->system);
    if(w == TVS_WEG_SATELLIT) {
        /* Reihenfolge wie in der DiSEqC-Spezifikation: Ton aus, Spannung, Befehl, dann Ton fuer das Band */
        if(ioctl(t->fe, FE_SET_TONE, SEC_TONE_OFF) != 0) return -1;
        if(ioctl(t->fe, FE_SET_VOLTAGE, a->spannung == 18 ? SEC_VOLTAGE_18 : SEC_VOLTAGE_13) != 0) return -1;
        usleep(15000);
        if(a->diseqc_n > 0) {
            struct dvb_diseqc_master_cmd c;
            memset(&c, 0, sizeof(c));
            memcpy(c.msg, a->diseqc, (size_t)a->diseqc_n);
            c.msg_len = (unsigned char)a->diseqc_n;
            if(ioctl(t->fe, FE_DISEQC_SEND_MASTER_CMD, &c) != 0) return -1;
            usleep(15000);
        }
        if(ioctl(t->fe, FE_SET_TONE, a->ton22 ? SEC_TONE_ON : SEC_TONE_OFF) != 0) return -1;
    }
    struct dtv_property p[12];
    unsigned n = 0;
    p[n++] = (struct dtv_property){ .cmd = DTV_CLEAR };
    int sys = a->system == TVS_SYS_DVBS ? SYS_DVBS : a->system == TVS_SYS_DVBS2 ? SYS_DVBS2 :
              a->system == TVS_SYS_DVBC ? SYS_DVBC_ANNEX_A : a->system == TVS_SYS_DVBT ? SYS_DVBT : SYS_DVBT2;
    p[n++] = (struct dtv_property){ .cmd = DTV_DELIVERY_SYSTEM, .u.data = (unsigned)sys };
    /* Satellit: Frequenz in kHz (ZF); Kabel und Antenne in Hz */
    p[n++] = (struct dtv_property){ .cmd = DTV_FREQUENCY, .u.data = w == TVS_WEG_SATELLIT ? a->frequenz_khz : a->frequenz_khz * 1000u };
    p[n++] = (struct dtv_property){ .cmd = DTV_INVERSION, .u.data = INVERSION_AUTO };
    if(w == TVS_WEG_SATELLIT || w == TVS_WEG_KABEL) {
        p[n++] = (struct dtv_property){ .cmd = DTV_SYMBOL_RATE, .u.data = a->symbolrate };
        p[n++] = (struct dtv_property){ .cmd = DTV_INNER_FEC, .u.data = FEC_AUTO };
    }
    if(a->modulation != TVS_MOD_AUTO || w == TVS_WEG_KABEL)
        p[n++] = (struct dtv_property){ .cmd = DTV_MODULATION, .u.data = (unsigned)fe_mod(a->modulation) };
    if(a->system == TVS_SYS_DVBS2) {
        p[n++] = (struct dtv_property){ .cmd = DTV_PILOT, .u.data = PILOT_AUTO };
        p[n++] = (struct dtv_property){ .cmd = DTV_ROLLOFF, .u.data = ROLLOFF_AUTO };
    }
    if(w == TVS_WEG_ANTENNE) {
        p[n++] = (struct dtv_property){ .cmd = DTV_BANDWIDTH_HZ, .u.data = a->bandbreite_hz };
        if(a->system == TVS_SYS_DVBT2)
            p[n++] = (struct dtv_property){ .cmd = DTV_STREAM_ID, .u.data = a->plp >= 0 ? (unsigned)a->plp : NO_STREAM_ID_FILTER };
    }
    p[n++] = (struct dtv_property){ .cmd = DTV_TUNE };
    if(t->dmx >= 0) { close(t->dmx); t->dmx = -1; }
    return setze(t->fe, p, n) == 0 ? 0 : -1;
}

static int status(tvs_tuner_t *t, tvs_empfangsstatus_t *s)
{
    fe_status_t st = 0;
    if(ioctl(t->fe, FE_READ_STATUS, &st) != 0) return -1;
    s->sperre = (st & FE_HAS_LOCK) != 0;
    s->signal_prozent = s->snr_zehntel_db = -1;
    s->ber = s->fehlerbloecke = -1;
    struct dtv_property p[3] = { { .cmd = DTV_STAT_SIGNAL_STRENGTH }, { .cmd = DTV_STAT_CNR },
                                 { .cmd = DTV_STAT_ERROR_BLOCK_COUNT } };
    struct dtv_properties ps = { .num = 3, .props = p };
    if(ioctl(t->fe, FE_GET_PROPERTY, &ps) == 0) {
        struct dtv_stats *sig = &p[0].u.st.stat[0], *cnr = &p[1].u.st.stat[0], *blk = &p[2].u.st.stat[0];
        if(p[0].u.st.len && sig->scale == FE_SCALE_RELATIVE) s->signal_prozent = (int)(sig->uvalue * 100 / 65535);
        else if(p[0].u.st.len && sig->scale == FE_SCALE_DECIBEL) {
            /* 0,001 dBm; grobe Zuordnung -85 dBm = 0 %, -25 dBm = 100 % (nur Anzeige, keine Messgroesse) */
            long dbm = (long)(sig->svalue / 1000);
            s->signal_prozent = dbm <= -85 ? 0 : dbm >= -25 ? 100 : (int)((dbm + 85) * 100 / 60);
        }
        if(p[1].u.st.len && cnr->scale == FE_SCALE_DECIBEL) s->snr_zehntel_db = (int)(cnr->svalue / 100);
        if(p[2].u.st.len && blk->scale == FE_SCALE_COUNTER) s->fehlerbloecke = (long)blk->uvalue;
    }
    if(s->signal_prozent < 0) {         /* alte Schnittstelle, Skala treiberabhaengig 0..65535 */
        uint16_t v;
        if(ioctl(t->fe, FE_READ_SIGNAL_STRENGTH, &v) == 0) s->signal_prozent = v * 100 / 65535;
    }
    return 0;
}

static int sektion(tvs_tuner_t *t, int pid, int tabelle, int maske, uint8_t *puf, int max, int warte_ms)
{
    if(t->dmx < 0 || t->dmx_pid != pid || t->dmx_tid != tabelle || t->dmx_maske != maske) {
        if(t->dmx >= 0) close(t->dmx);
        char pfad[160];
        snprintf(pfad, sizeof(pfad), "%s/demux0", t->ort);
        t->dmx = open(pfad, O_RDWR | O_NONBLOCK | O_CLOEXEC);
        if(t->dmx < 0) return -1;
        struct dmx_sct_filter_params f;
        memset(&f, 0, sizeof(f));
        f.pid = (uint16_t)pid;
        f.filter.filter[0] = (uint8_t)tabelle;
        f.filter.mask[0] = (uint8_t)maske;
        f.timeout = 0;
        f.flags = DMX_IMMEDIATE_START | DMX_CHECK_CRC;
        if(ioctl(t->dmx, DMX_SET_FILTER, &f) != 0) { close(t->dmx); t->dmx = -1; return -1; }
        t->dmx_pid = pid; t->dmx_tid = tabelle; t->dmx_maske = maske;
    }
    struct pollfd pf = { .fd = t->dmx, .events = POLLIN };
    int r = poll(&pf, 1, warte_ms);
    if(r <= 0) return r < 0 ? -1 : 0;
    ssize_t n = read(t->dmx, puf, (size_t)max);
    if(n < 0) {
        if(errno == EAGAIN) return 0;
        t->fehler++;                    /* EOVERFLOW (Puffer uebergelaufen) u. a.: naechster Versuch */
        return 0;
    }
    return (int)n;
}

static const char *strom(tvs_tuner_t *t, const int *pids, int n)
{
    for(int i = 0; i < t->strom_n; i++) close(t->strom_fd[i]);
    t->strom_n = 0;
    char pfad[160];
    snprintf(pfad, sizeof(pfad), "%s/demux0", t->ort);
    for(int i = 0; i < n && t->strom_n < MAX_STROM; i++) {
        int fd = open(pfad, O_RDWR | O_CLOEXEC);
        if(fd < 0) return NULL;
        struct dmx_pes_filter_params f = { .pid = (uint16_t)pids[i], .input = DMX_IN_FRONTEND, .output = DMX_OUT_TS_TAP,
                                           .pes_type = DMX_PES_OTHER, .flags = DMX_IMMEDIATE_START };
        if(ioctl(fd, DMX_SET_PES_FILTER, &f) != 0) { close(fd); return NULL; }
        t->strom_fd[t->strom_n++] = fd;
    }
    snprintf(t->dvr, sizeof(t->dvr), "%s/dvr0", t->ort);
    return t->dvr;
}

/* Verschluesselung erkennt hier nur die SDT (free_CA_mode); den Strom selbst prueft dieser Adapter nicht. */
static int verschluesselt(tvs_tuner_t *t, const int *pids, int n) { (void)t; (void)pids; (void)n; return -1; }

static long crc_fehler(tvs_tuner_t *t) { return t->fehler; }

static void schliesse(tvs_tuner_t *t)
{
    if(!t) return;
    for(int i = 0; i < t->strom_n; i++) close(t->strom_fd[i]);
    if(t->dmx >= 0) close(t->dmx);
    close(t->fe);
    free(t);
}

const tvs_tuner_adapter_t tvs_tuner_linuxdvb = {
    "linux-dvb", oeffne, systeme, name, stimme, status, sektion, strom, verschluesselt, crc_fehler, schliesse,
};
