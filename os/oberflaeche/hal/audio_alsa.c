/* Ton ueber ALSA. Spielt PCM-WAV (16 Bit) in einem eigenen Faden; Lautstaerke wird in Software angewandt. */
#include <alsa/asoundlib.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "tvs_hal.h"

static char geraet[64] = "default";
static pthread_t faden;
static atomic_int aktiv;
static atomic_int abbrechen;
static int faden_da;

typedef struct {
    char pfad[256];
    int lautstaerke;
} auftrag_t;

static uint32_t le32(const unsigned char *b) { return b[0] | b[1] << 8 | b[2] << 16 | (uint32_t)b[3] << 24; }
static uint16_t le16(const unsigned char *b) { return (uint16_t)(b[0] | b[1] << 8); }

static void *spiele(void *arg)
{
    auftrag_t *a = arg;
    FILE *f = fopen(a->pfad, "rb");
    snd_pcm_t *pcm = NULL;
    unsigned char kopf[12], stk[8];
    unsigned kanaele = 0, rate = 0, bits = 0;
    if(!f || fread(kopf, 1, 12, f) != 12 || memcmp(kopf, "RIFF", 4) || memcmp(kopf + 8, "WAVE", 4)) goto ende;
    /* Bloecke bis "data" ueberspringen, "fmt " auswerten. */
    while(fread(stk, 1, 8, f) == 8) {
        uint32_t n = le32(stk + 4);
        if(!memcmp(stk, "fmt ", 4)) {
            unsigned char fmt[16];
            if(n < 16 || fread(fmt, 1, 16, f) != 16) goto ende;
            if(le16(fmt) != 1) goto ende;  /* nur PCM */
            kanaele = le16(fmt + 2);
            rate = le32(fmt + 4);
            bits = le16(fmt + 14);
            if(n > 16) fseek(f, (long)(n - 16 + (n & 1)), SEEK_CUR);
        } else if(!memcmp(stk, "data", 4)) {
            break;
        } else {
            fseek(f, (long)(n + (n & 1)), SEEK_CUR);
        }
    }
    if(bits != 16 || !kanaele || !rate) goto ende;
    if(snd_pcm_open(&pcm, geraet, SND_PCM_STREAM_PLAYBACK, 0) < 0) goto ende;
    if(snd_pcm_set_params(pcm, SND_PCM_FORMAT_S16_LE, SND_PCM_ACCESS_RW_INTERLEAVED, kanaele, rate, 1, 200000) < 0) goto ende;
    int16_t puffer[1024 * 2];
    size_t rahmen = sizeof(puffer) / (2 * kanaele);
    size_t gelesen;
    while(!abbrechen && (gelesen = fread(puffer, 2 * kanaele, rahmen, f)) > 0) {
        for(size_t i = 0; i < gelesen * kanaele; i++) puffer[i] = (int16_t)(puffer[i] * a->lautstaerke / 100);
        snd_pcm_sframes_t r = snd_pcm_writei(pcm, puffer, gelesen);
        if(r < 0) r = snd_pcm_recover(pcm, (int)r, 1);
        if(r < 0) break;
    }
    if(!abbrechen) snd_pcm_drain(pcm);
    else snd_pcm_drop(pcm);
ende:
    if(!pcm && f) fprintf(stderr, "audio: %s nicht abspielbar\n", a->pfad);
    if(pcm) snd_pcm_close(pcm);
    if(f) fclose(f);
    free(a);
    aktiv = 0;
    return NULL;
}

/* ALSA startet Mixer oft stumm und auf 0. Hardwarepfad einschalten und voll aufdrehen;
 * die Lautstaerke der Oberflaeche wirkt danach in Software. */
static void mixer_oeffnen(const char *name)
{
    snd_mixer_t *mx;
    if(snd_mixer_open(&mx, 0) < 0) return;
    if(snd_mixer_attach(mx, name) == 0 && snd_mixer_selem_register(mx, NULL, NULL) == 0 && snd_mixer_load(mx) == 0) {
        for(snd_mixer_elem_t *e = snd_mixer_first_elem(mx); e; e = snd_mixer_elem_next(e)) {
            if(!snd_mixer_selem_is_active(e)) continue;
            if(snd_mixer_selem_has_playback_switch(e)) snd_mixer_selem_set_playback_switch_all(e, 1);
            if(snd_mixer_selem_has_playback_volume(e)) {
                long min, max;
                snd_mixer_selem_get_playback_volume_range(e, &min, &max);
                snd_mixer_selem_set_playback_volume_all(e, max);
            }
        }
    } else {
        fprintf(stderr, "audio: Mixer %s nicht nutzbar\n", name);
    }
    snd_mixer_close(mx);
}

static int start(const tvs_profil_t *p)
{
    snprintf(geraet, sizeof(geraet), "%s", tvs_profil_wert(p, "audio.geraet", "default"));
    mixer_oeffnen(tvs_profil_wert(p, "audio.mixer", "default"));
    snd_pcm_t *pcm;
    /* Nur pruefen, ob das Geraet existiert; nicht offen halten. */
    if(snd_pcm_open(&pcm, geraet, SND_PCM_STREAM_PLAYBACK, SND_PCM_NONBLOCK) < 0) return -1;
    snd_pcm_close(pcm);
    return 0;
}

static void stopp(void)
{
    if(faden_da) {
        abbrechen = 1;
        pthread_join(faden, NULL);
        faden_da = 0;
    }
    abbrechen = 0;
}

static int spiele_wav(const char *pfad, int lautstaerke)
{
    stopp();
    auftrag_t *a = calloc(1, sizeof(*a));
    if(!a) return -1;
    snprintf(a->pfad, sizeof(a->pfad), "%s", pfad);
    a->lautstaerke = lautstaerke < 0 ? 0 : lautstaerke > 100 ? 100 : lautstaerke;
    aktiv = 1;
    if(pthread_create(&faden, NULL, spiele, a) != 0) {
        aktiv = 0;
        free(a);
        return -1;
    }
    faden_da = 1;
    return 0;
}

static int laeuft(void) { return aktiv; }

/* ---------- Tonstrom fuer die Medienwiedergabe ---------- */
static snd_pcm_t *strom;
static int strom_kanaele;

static int strom_oeffne(int rate, int kanaele)
{
    stopp();
    if(strom) return -1;
    if(snd_pcm_open(&strom, geraet, SND_PCM_STREAM_PLAYBACK, 0) < 0) { strom = NULL; return -1; }
    /* 250 ms Puffer: genug Reserve unter Software-Emulation, kurz genug fuer Pause und Stopp. */
    if(snd_pcm_set_params(strom, SND_PCM_FORMAT_S16_LE, SND_PCM_ACCESS_RW_INTERLEAVED, (unsigned)kanaele, (unsigned)rate, 1, 250000) < 0) {
        snd_pcm_close(strom);
        strom = NULL;
        return -1;
    }
    strom_kanaele = kanaele;
    return 0;
}

static long strom_schreibe(const short *proben, long rahmen)
{
    if(!strom) return -1;
    long geschrieben = 0;
    while(geschrieben < rahmen) {
        snd_pcm_sframes_t r = snd_pcm_writei(strom, proben + geschrieben * strom_kanaele, (snd_pcm_uframes_t)(rahmen - geschrieben));
        if(r < 0) r = snd_pcm_recover(strom, (int)r, 1);
        if(r < 0) return -1;
        geschrieben += r;
    }
    return geschrieben;
}

static long strom_verzoegerung(void)
{
    snd_pcm_sframes_t d = 0;
    if(!strom || snd_pcm_delay(strom, &d) < 0 || d < 0) return 0;
    return (long)d;
}

static void strom_verwerfe(void)
{
    if(!strom) return;
    snd_pcm_drop(strom);
    snd_pcm_prepare(strom);
}

static void strom_schliesse(void)
{
    if(!strom) return;
    snd_pcm_drop(strom);
    snd_pcm_close(strom);
    strom = NULL;
}

const tvs_audio_t tvs_audio_alsa = {
    "alsa", start, spiele_wav, stopp, laeuft,
    strom_oeffne, strom_schreibe, strom_verzoegerung, strom_verwerfe, strom_schliesse,
};
