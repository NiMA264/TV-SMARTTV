/* Medienwiedergabe ueber FFmpeg mit Software-Dekodierung.
 *
 * Aufbau wie bei ueblichen Spielern: ein Lesefaden verteilt die Pakete der Datei auf zwei Warteschlangen,
 * je ein Faden dekodiert Bild und Ton. Der Tonfaden schreibt in den Tonstrom der Audio-Schnittstelle; die
 * Tonausgabe ist die Uhr. Bilder (XRGB8888, auf die Anzeige verkleinert) warten in einer kleinen Reihe, bis die
 * Oberflaeche sie im Takt abholt. Liegt ein Bild weit hinter der Uhr, wird es verworfen statt angezeigt.
 * Ein TV-SoC braeuchte hier eine Umsetzung fuer seinen Hardware-Dekoder (V4L2 M2M o. ae.); die Schnittstelle
 * bleibt gleich.
 *
 * Zweiter Adapter "gstreamer-v4l2request" (nur mit TVS_GSTREAMER): gleicher Lese-, Ton- und Uhrteil, das Bild aber
 * ueber einen zustandslosen Hardware-Dekoder der V4L2-Request-API (GStreamer v4l2codecs, vdec_gst.c). Fehlt ein
 * passender Dekoder oder scheitert er, dekodiert dieselbe Wiedergabe in Software weiter ("software-ersatz").
 */
#define _GNU_SOURCE                     /* pthread_setname_np: Fadennamen fuer die Fehlersuche */
#include <errno.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <libavcodec/avcodec.h>
#include <libavformat/avformat.h>
#include <libavutil/channel_layout.h>
#include <libswresample/swresample.h>
#include <libswscale/swscale.h>
#include "tvs_hal.h"
#ifdef TVS_GSTREAMER
#include "vdec_gst.h"
#endif

#define BILDER 6
#define TON_PUFFER_MS 1000              /* so viel Ton liest der Lesefaden hoechstens voraus */
#define BILD_PAKETE 40                  /* so viele Bildpakete hoechstens voraus */
#define SPAET_MS 500                    /* aelter als das: verwerfen */

typedef struct knoten {
    AVPacket *pkt;
    int serie;
    struct knoten *naechster;
} knoten_t;

typedef struct {
    knoten_t *kopf, *ende;
    int anzahl;
    long dauer_ms;
} schlange_t;

typedef struct {
    uint8_t *pixel;
    long pts_ms;
    int belegt;
} bild_t;

/* DVB-Untertitel: zuletzt dekodierter Anzeigesatz als ARGB-Rechtecke im Koordinatenraum des Untertitels */
#define UT_RECHTECKE 4
typedef struct {
    int x, y, b, h;
    uint32_t *argb;
} ut_rechteck_t;
typedef struct {
    ut_rechteck_t r[UT_RECHTECKE];
    int n;
    long von, bis;                      /* ms auf der Zeitachse der Wiedergabe */
    int ref_b, ref_h;                   /* Bezugsgroesse (Display Definition, sonst 720x576) */
} untertitel_t;

struct tvs_wiedergabe {
    AVFormatContext *fmt;
    AVCodecContext *vdec, *adec;
    int vidx, aidx;
    struct SwsContext *sws;
    SwrContext *swr;
    const tvs_audio_t *audio;
    int lautstaerke;
    int b, h;
    bild_t bild[BILDER];
    int rate, kanaele;
    schlange_t vq, aq;
    pthread_t lesen, bildfaden, tonfaden;
    int lesen_da, bild_da, ton_da;
    pthread_mutex_t m;
    pthread_cond_t c;
    int ende;                           /* Faeden beenden */
    int pause, gestoppt;
    int serie;                          /* steigt mit jeder Suche */
    long suche_ziel;                    /* -1 = keine Suche angefordert */
    long verwerfe_bis;                  /* nach Suche: Bilder und Ton davor verwerfen */
    int datei_ende, bild_leer, ton_leer;
    long ton_uhr_ms, ton_verz_ms;
    int ton_laeuft;
    long uhr_basis, uhr_mono;
    long letztes_bild_pts, letztes_ton_pts;
    int dekodierfehler, lesefehler;
    int standbild;
#ifdef TVS_GSTREAMER
    tvs_vdec_gst_t *gdec;               /* Request-API-Dekoder; NULL = Software (vdec) */
#endif
    int sidx;                           /* Untertitelspur, -1 = keine */
    AVCodecContext *sdec;
    /* Dekodierte Anzeigesaetze, zeitlich geordnet (geschuetzt durch m). Der Lesefaden liest voraus; ein neuer Satz
     * darf den gerade gezeigten nicht ersetzen, bevor seine Zeit gekommen ist. */
#define UT_SAETZE 4
    untertitel_t ut[UT_SAETZE];
    int ut_n;
    tvs_wg_status_t st;
};

/* Pfadzusatz fuer Fernsehen: "datei#tvs:prog=SID,ton=PID,ut=PID" (dezimal). Schneidet den Zusatz ab. */
static void tv_optionen(char *pfad, int *prog, int *ton, int *ut)
{
    *prog = *ton = *ut = 0;
    char *z = strstr(pfad, "#tvs:");
    if(!z) return;
    *z = 0;
    char *rest = NULL;                  /* oeffne laeuft im eigenen Faden: strtok_r */
    for(char *t = strtok_r(z + 5, ",", &rest); t; t = strtok_r(NULL, ",", &rest)) {
        if(!strncmp(t, "prog=", 5)) *prog = atoi(t + 5);
        else if(!strncmp(t, "ton=", 4)) *ton = atoi(t + 4);
        else if(!strncmp(t, "ut=", 3)) *ut = atoi(t + 3);
    }
}

static void ut_leeren(untertitel_t *u)
{
    for(int i = 0; i < u->n; i++) free(u->r[i].argb);
    u->n = 0;
}

/* Dekodierten Anzeigesatz uebernehmen (Aufruf ohne m). Palette von FFmpeg: AV_PIX_FMT_RGB32 (ARGB im Wort). */
static void ut_uebernehmen(struct tvs_wiedergabe *w, AVSubtitle *s, long pts)
{
    untertitel_t neu;
    memset(&neu, 0, sizeof(neu));
    neu.ref_b = w->sdec->width > 0 ? w->sdec->width : 720;
    neu.ref_h = w->sdec->height > 0 ? w->sdec->height : 576;
    neu.von = pts + (long)s->start_display_time;
    long dauer = s->end_display_time && s->end_display_time != UINT32_MAX ? (long)s->end_display_time : 5000;
    neu.bis = pts + dauer;
    for(unsigned i = 0; i < s->num_rects && neu.n < UT_RECHTECKE; i++) {
        AVSubtitleRect *r = s->rects[i];
        if(r->type != SUBTITLE_BITMAP || r->w <= 0 || r->h <= 0 || !r->data[0] || !r->data[1]) continue;
        ut_rechteck_t *z = &neu.r[neu.n];
        z->argb = malloc((size_t)r->w * (size_t)r->h * 4);
        if(!z->argb) break;
        const uint32_t *pal = (const uint32_t *)r->data[1];
        for(int y = 0; y < r->h; y++)
            for(int x = 0; x < r->w; x++) z->argb[y * r->w + x] = pal[r->data[0][y * r->linesize[0] + x]];
        z->x = r->x; z->y = r->y; z->b = r->w; z->h = r->h;
        neu.n++;
    }
    pthread_mutex_lock(&w->m);
    /* Ein leerer Satz beendet die Einblendung ab seiner Zeit: als Satz ohne Rechtecke einreihen. */
    if(w->ut_n == UT_SAETZE) {          /* aeltesten verwerfen */
        ut_leeren(&w->ut[0]);
        memmove(&w->ut[0], &w->ut[1], sizeof(w->ut[0]) * (UT_SAETZE - 1));
        w->ut_n--;
    }
    w->ut[w->ut_n++] = neu;
    w->st.untertitel++;
    pthread_mutex_unlock(&w->m);
}

/* Fuer ein Bild zur Zeit t gilt der juengste Satz, der schon begonnen hat und noch nicht abgelaufen ist. */
static untertitel_t *ut_fuer(struct tvs_wiedergabe *w, long t)
{
    untertitel_t *best = NULL;
    for(int i = 0; i < w->ut_n; i++)
        if(w->ut[i].von <= t && (!best || w->ut[i].von >= best->von)) best = &w->ut[i];
    return best && t < best->bis ? best : NULL;
}

/* Aktiven Untertitel in ein Bild (BGRA, b x h) einblenden. Aufruf mit gesperrtem m. */
static int ut_einblenden(struct tvs_wiedergabe *w, uint8_t *px, long t)
{
    untertitel_t *u = ut_fuer(w, t);
    if(!u || !u->n) return 0;
    for(int i = 0; i < u->n; i++) {
        ut_rechteck_t *r = &u->r[i];
        int x0 = r->x * w->b / u->ref_b, y0 = r->y * w->h / u->ref_h;
        int x1 = (r->x + r->b) * w->b / u->ref_b, y1 = (r->y + r->h) * w->h / u->ref_h;
        for(int y = y0 < 0 ? 0 : y0; y < y1 && y < w->h; y++)
            for(int x = x0 < 0 ? 0 : x0; x < x1 && x < w->b; x++) {
                uint32_t c = r->argb[((y - y0) * r->h / (y1 - y0 ? y1 - y0 : 1)) * r->b + (x - x0) * r->b / (x1 - x0 ? x1 - x0 : 1)];
                unsigned a = c >> 24;
                if(!a) continue;
                uint8_t *d = px + ((size_t)y * w->b + x) * 4;
                d[0] = (uint8_t)(((c & 0xFF) * a + d[0] * (255 - a)) / 255);
                d[1] = (uint8_t)((((c >> 8) & 0xFF) * a + d[1] * (255 - a)) / 255);
                d[2] = (uint8_t)((((c >> 16) & 0xFF) * a + d[2] * (255 - a)) / 255);
            }
    }
    return 1;
}

static int max_b_profil = 1920, max_h_profil = 1080;
/* video.dekoder=v4l2m2m: zuerst den Hardware-Dekoder ueber die herstellerneutrale Linux-Schnittstelle V4L2 M2M
 * (FFmpeg *_v4l2m2m) versuchen, bei Fehlen oder Fehler Software. Vorgabe ist Software. */
static int dekoder_v4l2m2m;
/* Adapter gstreamer-v4l2request: zuerst den Request-API-Dekoder versuchen (1), sonst wie ffmpeg-software. */
static int dekoder_request;

/* Name des V4L2-M2M-Dekoders in FFmpeg fuer eine Codec-Kennung, NULL wenn es keinen gibt. */
static const char *v4l2m2m_name(enum AVCodecID id)
{
    switch(id) {
    case AV_CODEC_ID_H264: return "h264_v4l2m2m";
    case AV_CODEC_ID_HEVC: return "hevc_v4l2m2m";
    case AV_CODEC_ID_VP9: return "vp9_v4l2m2m";
    case AV_CODEC_ID_VP8: return "vp8_v4l2m2m";
    case AV_CODEC_ID_MPEG2VIDEO: return "mpeg2_v4l2m2m";
    case AV_CODEC_ID_MPEG4: return "mpeg4_v4l2m2m";
    default: return NULL;
    }
}

static long mono_ms(void)
{
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return t.tv_sec * 1000L + t.tv_nsec / 1000000L;
}

static void warte_kurz(struct tvs_wiedergabe *w, long ms)
{
    struct timespec bis;
    clock_gettime(CLOCK_REALTIME, &bis);
    bis.tv_nsec += ms * 1000000L;
    while(bis.tv_nsec >= 1000000000L) { bis.tv_sec++; bis.tv_nsec -= 1000000000L; }
    pthread_cond_timedwait(&w->c, &w->m, &bis);
}

static int start(const tvs_profil_t *p)
{
    max_b_profil = tvs_profil_zahl(p, "video.max_breite", 1920);
    max_h_profil = tvs_profil_zahl(p, "video.max_hoehe", 1080);
    dekoder_v4l2m2m = strcmp(tvs_profil_wert(p, "video.dekoder", "software"), "v4l2m2m") == 0;
    av_log_set_level(AV_LOG_ERROR);
    return 0;
}

static void fehler(tvs_wg_status_t *st, const char *schluessel, const char *detail)
{
    st->zustand = TVS_WG_FEHLER;
    snprintf(st->fehler, sizeof(st->fehler), "%s", schluessel);
    snprintf(st->detail, sizeof(st->detail), "%s", detail ? detail : "");
}

static long pts_ms(AVStream *s, int64_t pts)
{
    if(pts == AV_NOPTS_VALUE) return -1;
    int64_t start = s->start_time == AV_NOPTS_VALUE ? 0 : s->start_time;
    return (long)av_rescale_q(pts - start, s->time_base, (AVRational){ 1, 1000 });
}

/* ---------- Warteschlangen (Aufruf mit gesperrtem m) ---------- */
static void schlange_rein(schlange_t *q, AVPacket *pkt, int serie, long dauer)
{
    knoten_t *k = malloc(sizeof(*k));
    if(!k) { av_packet_free(&pkt); return; }
    k->pkt = pkt;
    k->serie = serie;
    k->naechster = NULL;
    if(q->ende) q->ende->naechster = k; else q->kopf = k;
    q->ende = k;
    q->anzahl++;
    q->dauer_ms += dauer;
}

static AVPacket *schlange_raus(schlange_t *q, int *serie, AVStream *s)
{
    knoten_t *k = q->kopf;
    if(!k) return NULL;
    q->kopf = k->naechster;
    if(!q->kopf) q->ende = NULL;
    q->anzahl--;
    long d = k->pkt->duration > 0 ? (long)av_rescale_q(k->pkt->duration, s->time_base, (AVRational){ 1, 1000 }) : 0;
    q->dauer_ms -= d;
    if(q->dauer_ms < 0 || !q->anzahl) q->dauer_ms = 0;
    AVPacket *p = k->pkt;
    *serie = k->serie;
    free(k);
    return p;
}

static void schlange_leeren(schlange_t *q)
{
    for(knoten_t *k = q->kopf, *n; k; k = n) {
        n = k->naechster;
        av_packet_free(&k->pkt);
        free(k);
    }
    q->kopf = q->ende = NULL;
    q->anzahl = 0;
    q->dauer_ms = 0;
}

/* Uhr: mit Ton die Tonausgabe, sonst die Wanduhr ab dem letzten Start. Aufruf mit gesperrtem m. */
static long uhr(struct tvs_wiedergabe *w)
{
    if(w->pause || w->gestoppt) return w->uhr_basis;
    if(w->aidx >= 0 && w->ton_laeuft) {
        long u = w->ton_uhr_ms - w->ton_verz_ms;
        return u < 0 ? 0 : u;
    }
    return w->uhr_basis + (mono_ms() - w->uhr_mono);
}

/* ---------- Lesefaden ---------- */
static void *lese_faden(void *arg)
{
    struct tvs_wiedergabe *w = arg;
    AVPacket *pkt = av_packet_alloc();
    for(;;) {
        pthread_mutex_lock(&w->m);
        if(w->ende) { pthread_mutex_unlock(&w->m); break; }
        if(w->suche_ziel >= 0) {
            long ziel = w->suche_ziel;
            w->suche_ziel = -1;
            w->serie++;
            schlange_leeren(&w->vq);
            schlange_leeren(&w->aq);
            for(int i = 0; i < BILDER; i++) w->bild[i].belegt = 0;
            w->standbild = 0;
            w->verwerfe_bis = ziel;
            w->datei_ende = w->bild_leer = w->ton_leer = 0;
            w->ton_uhr_ms = ziel;
            w->ton_verz_ms = 0;
            w->ton_laeuft = 0;
            w->uhr_basis = ziel;
            w->uhr_mono = mono_ms();
            for(int i = 0; i < w->ut_n; i++) ut_leeren(&w->ut[i]);   /* Untertitel nach der Suche neu lesen */
            w->ut_n = 0;
            pthread_cond_broadcast(&w->c);
            pthread_mutex_unlock(&w->m);
            int64_t ts = av_rescale(ziel, AV_TIME_BASE, 1000);
            if(w->fmt->start_time != AV_NOPTS_VALUE) ts += w->fmt->start_time;
            avformat_seek_file(w->fmt, -1, INT64_MIN, ts, ts, 0);
            continue;
        }
        /* Genug voraus gelesen, wenn jede vorhandene Spur ihren Vorrat hat. Fehlt einer Spur Nachschub,
         * wird weitergelesen, damit sich Bild und Ton nie gegenseitig aufhalten. */
        int bild_satt = w->vidx < 0 || w->vq.anzahl >= BILD_PAKETE;
        int ton_satt = w->aidx < 0 || w->aq.dauer_ms >= TON_PUFFER_MS || w->aq.anzahl >= 200;
        if(w->datei_ende || (bild_satt && ton_satt)) {
            warte_kurz(w, 20);
            pthread_mutex_unlock(&w->m);
            continue;
        }
        pthread_mutex_unlock(&w->m);
        int r = av_read_frame(w->fmt, pkt);
        if(r >= 0 && w->sdec && pkt->stream_index == w->sidx) {
            /* Untertitel gleich hier dekodieren (wenig Arbeit), Zeit auf der Zeitachse des Bildes */
            AVSubtitle sub;
            int bekommen = 0;
            if(avcodec_decode_subtitle2(w->sdec, &sub, &bekommen, pkt) >= 0 && bekommen) {
                AVStream *ss = w->fmt->streams[w->sidx];
                long t = pkt->pts == AV_NOPTS_VALUE ? -1 : (long)av_rescale_q(pkt->pts, ss->time_base, (AVRational){ 1, 1000 });
                if(t >= 0 && w->vidx >= 0 && w->fmt->streams[w->vidx]->start_time != AV_NOPTS_VALUE) {
                    AVStream *vs = w->fmt->streams[w->vidx];
                    t -= (long)av_rescale_q(vs->start_time, vs->time_base, (AVRational){ 1, 1000 });
                }
                if(t >= 0) ut_uebernehmen(w, &sub, t);
                avsubtitle_free(&sub);
            }
        }
        pthread_mutex_lock(&w->m);
        if(r < 0) {
            w->datei_ende = 1;
            if(r != AVERROR_EOF) w->lesefehler++;
        } else if(pkt->stream_index == w->vidx || pkt->stream_index == w->aidx) {
            AVPacket *kopie = av_packet_alloc();
            if(kopie) {
                av_packet_move_ref(kopie, pkt);
                AVStream *s = w->fmt->streams[kopie->stream_index];
                long d = kopie->duration > 0 ? (long)av_rescale_q(kopie->duration, s->time_base, (AVRational){ 1, 1000 }) : 0;
                schlange_rein(kopie->stream_index == w->vidx ? &w->vq : &w->aq, kopie, w->serie, d);
            }
        }
        av_packet_unref(pkt);
        pthread_cond_broadcast(&w->c);
        pthread_mutex_unlock(&w->m);
    }
    av_packet_free(&pkt);
    return NULL;
}

/* ---------- Bildfaden ---------- */
/* Platz fuer ein Bild mit Zeit t suchen. Liefert den freien Platz oder -1 (verworfen: veraltet, zu spaet, beendet).
 * *t wird ergaenzt, wenn die Zeit fehlt. Gleiche Regeln fuer Software- und Hardware-Dekoder. */
static int reserviere_bild(struct tvs_wiedergabe *w, long *t, int serie)
{
    pthread_mutex_lock(&w->m);
    if(*t < 0) *t = w->letztes_bild_pts + 40;
    if(serie != w->serie || *t < w->verwerfe_bis) { pthread_mutex_unlock(&w->m); return -1; }
    long lage = uhr(w) - *t;
    if(lage > SPAET_MS && !w->pause && !w->gestoppt) {
        /* Zu spaet: nicht umrechnen. Bei grossem Rueckstand dekodiert Software nur noch Schluesselbilder. */
        w->st.verworfen++;
        w->letztes_bild_pts = *t;
        if(w->vdec) w->vdec->skip_frame = lage > 3 * SPAET_MS ? AVDISCARD_NONKEY : AVDISCARD_DEFAULT;
        pthread_mutex_unlock(&w->m);
        return -1;
    }
    if(w->vdec) w->vdec->skip_frame = AVDISCARD_DEFAULT;
    int frei = -1;
    while(!w->ende && serie == w->serie) {
        for(int i = 0; i < BILDER && frei < 0; i++) if(!w->bild[i].belegt) frei = i;
        if(frei >= 0) break;
        warte_kurz(w, 20);
    }
    if(serie != w->serie) frei = -1;
    pthread_mutex_unlock(&w->m);
    return frei;
}

static void bestaetige_bild(struct tvs_wiedergabe *w, int frei, long t, int serie)
{
    pthread_mutex_lock(&w->m);
    if(serie == w->serie) {
        w->bild[frei].pts_ms = t;
        w->bild[frei].belegt = 1;
        w->letztes_bild_pts = t;
    }
    pthread_cond_broadcast(&w->c);
    pthread_mutex_unlock(&w->m);
}

static void lege_bild_ab(struct tvs_wiedergabe *w, AVFrame *f, int serie)
{
    long t = pts_ms(w->fmt->streams[w->vidx], f->best_effort_timestamp);
    int frei = reserviere_bild(w, &t, serie);
    if(frei < 0) return;
    uint8_t *ziel[4] = { w->bild[frei].pixel, NULL, NULL, NULL };
    int stride[4] = { w->b * 4, 0, 0, 0 };
    w->sws = sws_getCachedContext(w->sws, f->width, f->height, f->format, w->b, w->h, AV_PIX_FMT_BGRA,
                                  SWS_BILINEAR, NULL, NULL, NULL);
    if(!w->sws) return;
    sws_scale(w->sws, (const uint8_t *const *)f->data, f->linesize, 0, f->height, ziel, stride);
    if(w->sdec) {
        pthread_mutex_lock(&w->m);
        if(ut_einblenden(w, w->bild[frei].pixel, t)) w->st.untertitel_bilder++;
        pthread_mutex_unlock(&w->m);
    }
    bestaetige_bild(w, frei, t, serie);
}

#ifdef TVS_GSTREAMER
/* Alle bereitliegenden Bilder des Request-API-Dekoders abholen; warte_ms nur fuer das erste. */
static void hole_hw_bilder(struct tvs_wiedergabe *w, int serie, int warte_ms)
{
    long t;
    while(tvs_vdec_gst_hole(w->gdec, warte_ms, &t) == 1) {
        warte_ms = 0;
        int frei = reserviere_bild(w, &t, serie);
        if(frei < 0) { tvs_vdec_gst_verwerfe(w->gdec); continue; }
        if(tvs_vdec_gst_kopiere(w->gdec, w->bild[frei].pixel, w->b * 4) != 0) {
            pthread_mutex_lock(&w->m); w->dekodierfehler++; pthread_mutex_unlock(&w->m);
            continue;
        }
        bestaetige_bild(w, frei, t, serie);
    }
}

static AVCodecContext *oeffne_software(AVStream *s);

/* Hardware-Dekoder meldet einen Fehler: auf Software umschalten, ehrlich im Status vermerken. Die Wiedergabe
 * laeuft ab dem naechsten Schluesselbild in Software weiter. 0 = umgeschaltet. */
static int hw_rueckfall(struct tvs_wiedergabe *w, const char *grund)
{
    AVCodecContext *sw = oeffne_software(w->fmt->streams[w->vidx]);
    tvs_vdec_gst_schliesse(w->gdec);
    w->gdec = NULL;
    pthread_mutex_lock(&w->m);
    w->dekodierfehler++;
    snprintf(w->st.dekoder, sizeof(w->st.dekoder), "software-ersatz");
    snprintf(w->st.detail, sizeof(w->st.detail), "Request-Dekoder: %s", grund);
    if(!sw) { w->st.zustand = TVS_WG_FEHLER; snprintf(w->st.fehler, sizeof(w->st.fehler), "medien_codec"); }
    pthread_mutex_unlock(&w->m);
    if(!sw) return -1;
    sw->thread_count = 1;
    w->vdec = sw;
    return 0;
}

/* Bildfaden mit Request-API-Dekoder. Kehrt zurueck, wenn auf Software umgeschaltet wurde (1) oder beendet (0). */
static int bild_faden_hw(struct tvs_wiedergabe *w, int *meine)
{
    AVStream *s = w->fmt->streams[w->vidx];
    for(;;) {
        pthread_mutex_lock(&w->m);
        while(!w->ende && !w->vq.anzahl && !(w->datei_ende && !w->bild_leer)) {
            warte_kurz(w, 20);
            /* Waehrend des Wartens fertig gewordene Bilder nicht liegen lassen. */
            int serie_jetzt = w->serie;
            pthread_mutex_unlock(&w->m);
            if(serie_jetzt == *meine) hole_hw_bilder(w, serie_jetzt, 0);
            pthread_mutex_lock(&w->m);
        }
        if(w->ende) { pthread_mutex_unlock(&w->m); return 0; }
        int serie = w->serie;
        AVPacket *p = schlange_raus(&w->vq, &serie, s);
        int leeren = !p && w->datei_ende;
        pthread_cond_broadcast(&w->c);
        pthread_mutex_unlock(&w->m);
        if(serie != *meine) {
            if(*meine != -1 && tvs_vdec_gst_neu(w->gdec) != 0) {
                char g[96] = "";
                tvs_vdec_gst_fehler(w->gdec, g, sizeof(g));
                av_packet_free(&p);
                return hw_rueckfall(w, g[0] ? g : "Neuaufbau nach Suche") == 0 ? 1 : 0;
            }
            *meine = serie;
        }
        if(p) {
            if(tvs_vdec_gst_sende(w->gdec, p->data, p->size, pts_ms(s, p->pts), pts_ms(s, p->dts)) != 0) {
                pthread_mutex_lock(&w->m); w->dekodierfehler++; pthread_mutex_unlock(&w->m);
            }
            av_packet_free(&p);
            hole_hw_bilder(w, serie, 0);
        } else if(leeren) {
            tvs_vdec_gst_ende(w->gdec);
            /* Restbilder abholen, bis die Kette das Ende meldet (hoechstens 3 s ohne neues Bild). */
            for(long still = 0; still < 3000 && !tvs_vdec_gst_fertig(w->gdec); still += 50) {
                long vorher = tvs_vdec_gst_bilder(w->gdec);
                hole_hw_bilder(w, serie, 50);
                if(tvs_vdec_gst_bilder(w->gdec) != vorher) still = 0;
                pthread_mutex_lock(&w->m);
                int abbruch = w->ende || serie != w->serie;
                pthread_mutex_unlock(&w->m);
                if(abbruch || tvs_vdec_gst_fehler(w->gdec, NULL, 0)) break;
            }
            pthread_mutex_lock(&w->m);
            if(serie == w->serie) w->bild_leer = 1;
            pthread_mutex_unlock(&w->m);
        }
        char g[96];
        if(tvs_vdec_gst_fehler(w->gdec, g, sizeof(g))) return hw_rueckfall(w, g) == 0 ? 1 : 0;
    }
}
#endif

static void *bild_faden(void *arg)
{
    struct tvs_wiedergabe *w = arg;
    AVFrame *f = av_frame_alloc();
    int meine = -1;
#ifdef TVS_GSTREAMER
    if(w->gdec && bild_faden_hw(w, &meine) == 0) { av_frame_free(&f); return NULL; }
    meine = -1;                         /* nach dem Rueckfall: Software beginnt mit leerem Dekoder */
#endif
    for(;;) {
        pthread_mutex_lock(&w->m);
        while(!w->ende && !w->vq.anzahl && !(w->datei_ende && !w->bild_leer)) warte_kurz(w, 20);
        if(w->ende) { pthread_mutex_unlock(&w->m); break; }
        int serie = w->serie;
        AVPacket *p = schlange_raus(&w->vq, &serie, w->fmt->streams[w->vidx]);
        int leeren = !p && w->datei_ende;
        pthread_cond_broadcast(&w->c);
        pthread_mutex_unlock(&w->m);
        if(serie != meine) { avcodec_flush_buffers(w->vdec); meine = serie; }
        int r = avcodec_send_packet(w->vdec, p);  /* NULL am Dateiende: Dekoder leeren */
        av_packet_free(&p);
        if(r < 0 && r != AVERROR(EAGAIN) && r != AVERROR_EOF) {
            pthread_mutex_lock(&w->m); w->dekodierfehler++; pthread_mutex_unlock(&w->m);
        }
        while((r = avcodec_receive_frame(w->vdec, f)) >= 0) {
            lege_bild_ab(w, f, serie);
            av_frame_unref(f);
        }
        if(leeren) {
            pthread_mutex_lock(&w->m);
            if(serie == w->serie) w->bild_leer = 1;
            pthread_mutex_unlock(&w->m);
        }
    }
    av_frame_free(&f);
    return NULL;
}

/* ---------- Tonfaden ---------- */
static void *ton_faden(void *arg)
{
    struct tvs_wiedergabe *w = arg;
    AVFrame *f = av_frame_alloc();
    short *aus = NULL;
    int aus_n = 0, meine = -1, verworfen = 0;
    for(;;) {
        pthread_mutex_lock(&w->m);
        while(!w->ende && (w->pause || w->gestoppt || w->suche_ziel >= 0 || (!w->aq.anzahl && !(w->datei_ende && !w->ton_leer)))) {
            if((w->pause || w->gestoppt || w->suche_ziel >= 0) && !verworfen) {
                /* Ausgabepuffer leeren, damit Pause, Stopp und Suche sofort wirken. */
                pthread_mutex_unlock(&w->m);
                w->audio->strom_verwerfe();
                pthread_mutex_lock(&w->m);
                w->ton_verz_ms = 0;
                verworfen = 1;
                continue;
            }
            warte_kurz(w, 20);
        }
        if(w->ende) { pthread_mutex_unlock(&w->m); break; }
        verworfen = 0;
        int serie = w->serie;
        AVPacket *p = schlange_raus(&w->aq, &serie, w->fmt->streams[w->aidx]);
        int leeren = !p && w->datei_ende;
        long ab = w->verwerfe_bis;
        pthread_cond_broadcast(&w->c);
        pthread_mutex_unlock(&w->m);
        if(serie != meine) { avcodec_flush_buffers(w->adec); swr_init(w->swr); meine = serie; }
        int r = avcodec_send_packet(w->adec, p);
        av_packet_free(&p);
        if(r < 0 && r != AVERROR(EAGAIN) && r != AVERROR_EOF) {
            pthread_mutex_lock(&w->m); w->dekodierfehler++; pthread_mutex_unlock(&w->m);
        }
        while((r = avcodec_receive_frame(w->adec, f)) >= 0) {
            long t = pts_ms(w->fmt->streams[w->aidx], f->best_effort_timestamp);
            int max = swr_get_out_samples(w->swr, f->nb_samples);
            if(max > aus_n) { free(aus); aus = malloc((size_t)max * (size_t)w->kanaele * sizeof(short)); aus_n = aus ? max : 0; }
            if(!aus) break;
            uint8_t *ap[1] = { (uint8_t *)aus };
            int n = swr_convert(w->swr, ap, max, (const uint8_t **)f->extended_data, f->nb_samples);
            av_frame_unref(f);
            if(n <= 0) continue;
            long beginn = 0;
            if(t >= 0 && t < ab) { beginn = (ab - t) * w->rate / 1000; if(beginn > n) beginn = n; }
            if(beginn >= n) continue;
            for(long i = beginn * w->kanaele; i < (long)n * w->kanaele; i++) aus[i] = (short)(aus[i] * w->lautstaerke / 100);
            long geschrieben = w->audio->strom_schreibe(aus + beginn * w->kanaele, n - beginn);
            long verz = w->audio->strom_verzoegerung();
            pthread_mutex_lock(&w->m);
            if(geschrieben > 0 && serie == w->serie && !w->pause && !w->gestoppt) {
                long anfang = t >= 0 ? t + beginn * 1000L / w->rate : w->ton_uhr_ms;
                w->st.ton_rahmen += geschrieben;
                w->ton_uhr_ms = anfang + geschrieben * 1000L / w->rate;
                w->ton_verz_ms = verz * 1000L / w->rate;
                w->letztes_ton_pts = w->ton_uhr_ms;
                w->ton_laeuft = 1;
            }
            pthread_mutex_unlock(&w->m);
        }
        if(leeren) {
            pthread_mutex_lock(&w->m);
            if(serie == w->serie) { w->ton_leer = 1; w->ton_verz_ms = 0; }
            pthread_mutex_unlock(&w->m);
        }
    }
    free(aus);
    av_frame_free(&f);
    return NULL;
}

/* ---------- Schnittstelle ---------- */
static void schliesse(tvs_wiedergabe_t *w);

/* Hardware-Dekoder ueber V4L2 M2M oeffnen; NULL, wenn keiner da ist oder er die Spur nicht annimmt. */
static AVCodecContext *oeffne_v4l2m2m(AVStream *s)
{
    const char *n = v4l2m2m_name(s->codecpar->codec_id);
    const AVCodec *c = n ? avcodec_find_decoder_by_name(n) : NULL;
    if(!c) return NULL;
    AVCodecContext *d = avcodec_alloc_context3(c);
    if(!d || avcodec_parameters_to_context(d, s->codecpar) < 0 || avcodec_open2(d, c, NULL) < 0) {
        avcodec_free_context(&d);
        return NULL;
    }
    return d;
}

/* Nur Software-Dekoder (Rueckfall des Request-API-Wegs). */
static AVCodecContext *oeffne_software(AVStream *s)
{
    const AVCodec *c = avcodec_find_decoder(s->codecpar->codec_id);
    if(!c) return NULL;
    AVCodecContext *d = avcodec_alloc_context3(c);
    if(!d || avcodec_parameters_to_context(d, s->codecpar) < 0 || avcodec_open2(d, c, NULL) < 0) {
        avcodec_free_context(&d);
        return NULL;
    }
    return d;
}

#ifdef TVS_GSTREAMER
static tvs_vcodec_t request_codec(enum AVCodecID id)
{
    switch(id) {
    case AV_CODEC_ID_H264: return TVS_VC_H264;
    case AV_CODEC_ID_VP8: return TVS_VC_VP8;
    case AV_CODEC_ID_VP9: return TVS_VC_VP9;
    case AV_CODEC_ID_MPEG2VIDEO: return TVS_VC_MPEG2;
    default: return TVS_VC_ANDERE;
    }
}

/* Request-API-Dekoder fuer die Bildspur oeffnen (Zielgroesse b x h). NULL: Software uebernimmt; grund im Detail. */
static tvs_vdec_gst_t *oeffne_request(AVStream *s, int b, int h, tvs_wg_status_t *st)
{
    tvs_vcodec_t c = request_codec(s->codecpar->codec_id);
    char grund[96] = "Codec ohne Request-API-Weg";
    tvs_vdec_gst_t *d = c == TVS_VC_ANDERE ? NULL :
        tvs_vdec_gst_oeffne(c, s->codecpar->extradata, s->codecpar->extradata_size, s->codecpar->width,
                            s->codecpar->height, b, h, grund, sizeof(grund));
    snprintf(st->detail, sizeof(st->detail), "%s%s", d ? "" : "Request-Dekoder: ", grund);
    return d;
}
#endif

static AVCodecContext *oeffne_dekoder(AVStream *s, tvs_wg_status_t *st, char *name, size_t n)
{
    snprintf(name, n, "%s", avcodec_get_name(s->codecpar->codec_id));
    if(s->codecpar->codec_type == AVMEDIA_TYPE_VIDEO) {
        snprintf(st->dekoder, sizeof(st->dekoder), "software");
        if(dekoder_v4l2m2m) {
            AVCodecContext *hw = oeffne_v4l2m2m(s);
            if(hw) { snprintf(st->dekoder, sizeof(st->dekoder), "v4l2m2m"); return hw; }
            snprintf(st->dekoder, sizeof(st->dekoder), "software-ersatz");
        }
    }
    AVCodecContext *d = oeffne_software(s);
    if(!d) fehler(st, "medien_codec", name);
    return d;
}

static tvs_wiedergabe_t *oeffne(const char *pfad, const tvs_audio_t *audio, int lautstaerke, int max_b, int max_h,
                                tvs_wg_status_t *st)
{
    memset(st, 0, sizeof(*st));
    struct tvs_wiedergabe *w = calloc(1, sizeof(*w));
    if(!w) { fehler(st, "medien_speicher", ""); return NULL; }
    w->vidx = w->aidx = w->sidx = -1;
    char pfad_kopie[512];
    snprintf(pfad_kopie, sizeof(pfad_kopie), "%s", pfad);
    int prog, ton_pid, ut_pid;
    tv_optionen(pfad_kopie, &prog, &ton_pid, &ut_pid);
    pfad = pfad_kopie;
    w->suche_ziel = -1;
    w->audio = audio;
    w->lautstaerke = lautstaerke < 0 ? 0 : lautstaerke > 100 ? 100 : lautstaerke;
    pthread_mutex_init(&w->m, NULL);
    pthread_cond_init(&w->c, NULL);

    long t0 = mono_ms();
    int r = avformat_open_input(&w->fmt, pfad, NULL, NULL);
    st->oeffnen_datei_ms = mono_ms() - t0;
    if(r < 0) {
        char t[64];
        av_strerror(r, t, sizeof(t));
        fehler(st, r == AVERROR(ENOENT) ? "medien_fehlt" : "medien_unbekannt", t);
        schliesse(w);
        return NULL;
    }
    long t1 = mono_ms();
    int info = avformat_find_stream_info(w->fmt, NULL);
    st->oeffnen_info_ms = mono_ms() - t1;
    long t2 = mono_ms();
    if(info < 0) {
        fehler(st, "medien_defekt", "keine Spurinformationen");
        schliesse(w);
        return NULL;
    }
    if(prog > 0) {
        /* Fernsehen: Spuren nur aus dem Programm laut PMT, Ton und Untertitel nach PID (AVStream.id) */
        AVProgram *pg = NULL;
        for(unsigned i = 0; i < w->fmt->nb_programs; i++) if(w->fmt->programs[i]->id == prog) pg = w->fmt->programs[i];
        if(!pg) { fehler(st, "medien_programm", "Programm nicht in der PAT/PMT"); schliesse(w); return NULL; }
        for(unsigned k = 0; k < pg->nb_stream_indexes; k++) {
            int i = (int)pg->stream_index[k];
            AVStream *s = w->fmt->streams[i];
            enum AVMediaType typ = s->codecpar->codec_type;
            if(typ == AVMEDIA_TYPE_VIDEO && w->vidx < 0 && s->codecpar->width > 0) w->vidx = i;
            else if(typ == AVMEDIA_TYPE_AUDIO && (ton_pid ? s->id == ton_pid : w->aidx < 0) && s->codecpar->sample_rate > 0) w->aidx = i;
            else if(typ == AVMEDIA_TYPE_SUBTITLE && ut_pid && s->id == ut_pid) w->sidx = i;
        }
        st->programm = prog;
        st->ton_pid = w->aidx >= 0 ? w->fmt->streams[w->aidx]->id : 0;
        if(ton_pid && st->ton_pid != ton_pid) snprintf(st->detail, sizeof(st->detail), "Tonspur %d ohne Daten", ton_pid);
    } else {
        w->vidx = av_find_best_stream(w->fmt, AVMEDIA_TYPE_VIDEO, -1, -1, NULL, 0);
        w->aidx = av_find_best_stream(w->fmt, AVMEDIA_TYPE_AUDIO, -1, -1, NULL, 0);
    }
    if(w->vidx >= 0 && (w->fmt->streams[w->vidx]->disposition & AV_DISPOSITION_ATTACHED_PIC)) w->vidx = -1;
    if(w->sidx >= 0) {
        AVStream *s = w->fmt->streams[w->sidx];
        const AVCodec *c = avcodec_find_decoder(s->codecpar->codec_id);
        w->sdec = c ? avcodec_alloc_context3(c) : NULL;
        if(w->sdec && (avcodec_parameters_to_context(w->sdec, s->codecpar) < 0 || avcodec_open2(w->sdec, c, NULL) < 0))
            avcodec_free_context(&w->sdec);
        if(w->sdec) st->ut_pid = s->id;
        else { w->sidx = -1; snprintf(st->detail, sizeof(st->detail), "Untertitel nicht dekodierbar"); }
    }
    if(w->vidx < 0 && w->aidx < 0) {
        fehler(st, "medien_keine_spur", w->fmt->iformat ? w->fmt->iformat->name : "");
        schliesse(w);
        return NULL;
    }
    if(w->vidx >= 0) {
        AVStream *s = w->fmt->streams[w->vidx];
        st->breite = s->codecpar->width;
        st->hoehe = s->codecpar->height;
        if(st->breite <= 0 || st->hoehe <= 0) { fehler(st, "medien_defekt", "Bildgroesse fehlt"); schliesse(w); return NULL; }
        if(st->breite > max_b_profil || st->hoehe > max_h_profil) {
            char d[48];
            snprintf(d, sizeof(d), "%dx%d > %dx%d", st->breite, st->hoehe, max_b_profil, max_h_profil);
            fehler(st, "medien_zu_gross", d);
            schliesse(w);
            return NULL;
        }
        /* Auf die verfuegbare Flaeche verkleinern, Seitenverhaeltnis bleibt, gerade Masse. */
        double f = 1.0;
        if(st->breite > max_b) f = (double)max_b / st->breite;
        if(st->hoehe * f > max_h) f = (double)max_h / st->hoehe;
        w->b = ((int)(st->breite * f)) & ~1;
        w->h = ((int)(st->hoehe * f)) & ~1;
        if(w->b < 2 || w->h < 2) { fehler(st, "medien_defekt", "Bildgroesse"); schliesse(w); return NULL; }
#ifdef TVS_GSTREAMER
        if(dekoder_request && (w->gdec = oeffne_request(s, w->b, w->h, st)) != NULL) {
            snprintf(st->video_codec, sizeof(st->video_codec), "%s", avcodec_get_name(s->codecpar->codec_id));
            snprintf(st->dekoder, sizeof(st->dekoder), "v4l2request");
        } else
#endif
        {
            if(!(w->vdec = oeffne_dekoder(s, st, st->video_codec, sizeof(st->video_codec)))) { schliesse(w); return NULL; }
            w->vdec->thread_count = 1;
            /* Request-Weg verlangt, aber nicht moeglich: ehrlich als Ersatz melden (Grund steht im Detail). */
            if(dekoder_request) snprintf(st->dekoder, sizeof(st->dekoder), "software-ersatz");
        }
        for(int i = 0; i < BILDER; i++) {
            w->bild[i].pixel = malloc((size_t)w->b * (size_t)w->h * 4);
            if(!w->bild[i].pixel) { fehler(st, "medien_speicher", ""); schliesse(w); return NULL; }
        }
        st->hat_video = 1;
    }
    if(w->aidx >= 0) {
        AVStream *s = w->fmt->streams[w->aidx];
        tvs_wg_status_t probe = *st;
        w->adec = oeffne_dekoder(s, &probe, st->ton_codec, sizeof(st->ton_codec));
        if(!w->adec && w->vidx < 0) { *st = probe; schliesse(w); return NULL; }
        if(w->adec) {
            w->rate = w->adec->sample_rate;
            w->kanaele = w->adec->ch_layout.nb_channels > 1 ? 2 : 1;
            AVChannelLayout aus;
            av_channel_layout_default(&aus, w->kanaele);
            if(w->rate <= 0 || swr_alloc_set_opts2(&w->swr, &aus, AV_SAMPLE_FMT_S16, w->rate, &w->adec->ch_layout,
                                                   w->adec->sample_fmt, w->rate, 0, NULL) < 0 || swr_init(w->swr) < 0) {
                avcodec_free_context(&w->adec);
            } else if(!audio || !audio->strom_oeffne || audio->strom_oeffne(w->rate, w->kanaele) != 0) {
                /* Ohne Tonausgabe weiter, aber ehrlich melden. */
                snprintf(st->detail, sizeof(st->detail), "Tonausgabe nicht verfuegbar");
                avcodec_free_context(&w->adec);
            } else {
                st->hat_ton = 1;
                st->rate = w->rate;
                st->kanaele = w->kanaele;
            }
        }
        if(!w->adec) w->aidx = -1;
    }
    if(!st->hat_video && !st->hat_ton) {
        if(!st->fehler[0]) fehler(st, "medien_codec", st->ton_codec);
        schliesse(w);
        return NULL;
    }
    st->dauer_ms = w->fmt->duration != AV_NOPTS_VALUE ? (long)(w->fmt->duration / 1000) : -1;
    st->oeffnen_dekoder_ms = mono_ms() - t2;
    st->zustand = TVS_WG_LAEUFT;
    w->st = *st;
    w->uhr_mono = mono_ms();
    if(pthread_create(&w->lesen, NULL, lese_faden, w) != 0) { fehler(st, "medien_speicher", "Faden"); schliesse(w); return NULL; }
    w->lesen_da = 1;
    pthread_setname_np(w->lesen, "tvs-lesen");
    if(st->hat_video && pthread_create(&w->bildfaden, NULL, bild_faden, w) == 0) { w->bild_da = 1; pthread_setname_np(w->bildfaden, "tvs-bild"); }
    if(st->hat_ton && pthread_create(&w->tonfaden, NULL, ton_faden, w) == 0) { w->ton_da = 1; pthread_setname_np(w->tonfaden, "tvs-ton"); }
    return w;
}

static void kopiere(struct tvs_wiedergabe *w, int i, void *ziel, int stride)
{
    for(int y = 0; y < w->h; y++)
        memcpy((uint8_t *)ziel + (size_t)y * stride, w->bild[i].pixel + (size_t)y * w->b * 4, (size_t)w->b * 4);
}

static int bild(tvs_wiedergabe_t *w, void *ziel, int stride, int *b, int *h)
{
    if(!w || w->vidx < 0) return 0;
    pthread_mutex_lock(&w->m);
    int zeige = -1;
    if(w->pause || w->gestoppt) {
        /* Angehalten: das erste Bild ab der Halteposition einmal zeigen und liegen lassen. */
        if(!w->standbild)
            for(int i = 0; i < BILDER; i++) if(w->bild[i].belegt && (zeige < 0 || w->bild[i].pts_ms < w->bild[zeige].pts_ms)) zeige = i;
        if(zeige < 0) { pthread_mutex_unlock(&w->m); return 0; }
        w->standbild = 1;
        kopiere(w, zeige, ziel, stride);
        *b = w->b;
        *h = w->h;
        pthread_mutex_unlock(&w->m);
        return 1;
    }
    long jetzt = uhr(w);
    for(int i = 0; i < BILDER; i++)
        if(w->bild[i].belegt && w->bild[i].pts_ms <= jetzt + 10 && (zeige < 0 || w->bild[i].pts_ms > w->bild[zeige].pts_ms)) zeige = i;
    if(zeige < 0) { pthread_mutex_unlock(&w->m); return 0; }
    for(int i = 0; i < BILDER; i++)
        if(i != zeige && w->bild[i].belegt && w->bild[i].pts_ms < w->bild[zeige].pts_ms) { w->bild[i].belegt = 0; w->st.verworfen++; }
    kopiere(w, zeige, ziel, stride);
    w->st.position_ms = w->bild[zeige].pts_ms;
    w->bild[zeige].belegt = 0;
    w->st.bilder++;
    *b = w->b;
    *h = w->h;
    pthread_cond_broadcast(&w->c);
    pthread_mutex_unlock(&w->m);
    return 1;
}

static void pause_(tvs_wiedergabe_t *w, int an)
{
    if(!w) return;
    pthread_mutex_lock(&w->m);
    if(an && !w->pause && !w->gestoppt) {
        /* An der aktuellen Stelle neu aufsetzen, damit beim Fortsetzen nichts fehlt. */
        long pos = uhr(w);
        w->pause = 1;
        w->suche_ziel = pos;
        w->uhr_basis = pos;
        w->ton_laeuft = 0;
    } else if(!an && (w->pause || w->gestoppt)) {
        w->pause = 0;
        w->gestoppt = 0;
        w->uhr_mono = mono_ms();
    }
    pthread_cond_broadcast(&w->c);
    pthread_mutex_unlock(&w->m);
}

static void stopp(tvs_wiedergabe_t *w)
{
    if(!w) return;
    pthread_mutex_lock(&w->m);
    w->gestoppt = 1;
    w->pause = 0;
    w->suche_ziel = 0;
    w->uhr_basis = 0;
    w->ton_laeuft = 0;
    w->st.position_ms = 0;
    pthread_cond_broadcast(&w->c);
    pthread_mutex_unlock(&w->m);
}

static void suche(tvs_wiedergabe_t *w, long rel)
{
    if(!w) return;
    pthread_mutex_lock(&w->m);
    long ziel = uhr(w) + rel;
    if(w->st.dauer_ms > 0 && ziel > w->st.dauer_ms - 500) ziel = w->st.dauer_ms - 500;
    if(ziel < 0) ziel = 0;
    w->suche_ziel = ziel;
    w->uhr_basis = ziel;
    w->uhr_mono = mono_ms();
    w->ton_laeuft = 0;
    pthread_cond_broadcast(&w->c);
    pthread_mutex_unlock(&w->m);
}

static void status(tvs_wiedergabe_t *w, tvs_wg_status_t *st)
{
    if(!w) { memset(st, 0, sizeof(*st)); st->zustand = TVS_WG_GESTOPPT; return; }
    pthread_mutex_lock(&w->m);
    long jetzt = uhr(w);
    if(w->gestoppt) w->st.position_ms = 0;
    else if(!w->st.hat_video || jetzt > w->st.position_ms) w->st.position_ms = jetzt;
    if(w->st.zustand != TVS_WG_FEHLER) {
        int bilder_da = 0;
        for(int i = 0; i < BILDER; i++) bilder_da |= w->bild[i].belegt;
        int fertig = w->datei_ende && !w->vq.anzahl && !w->aq.anzahl && !bilder_da && (w->vidx < 0 || w->bild_leer) &&
                     (w->aidx < 0 || w->ton_leer);
        if(w->gestoppt) w->st.zustand = TVS_WG_GESTOPPT;
        else if(w->pause) w->st.zustand = TVS_WG_PAUSE;
        else if(fertig) {
            w->st.zustand = TVS_WG_ENDE;
            /* Endet die Datei deutlich vor ihrer angegebenen Dauer, ist sie unvollstaendig. */
            long erreicht = w->letztes_bild_pts > w->letztes_ton_pts ? w->letztes_bild_pts : w->letztes_ton_pts;
            if(w->st.dauer_ms > 0 && erreicht < w->st.dauer_ms - 2000) {
                snprintf(w->st.fehler, sizeof(w->st.fehler), "medien_unvollstaendig");
                snprintf(w->st.detail, sizeof(w->st.detail), "%ld von %ld ms", erreicht, w->st.dauer_ms);
            }
        } else w->st.zustand = TVS_WG_LAEUFT;
        if((w->dekodierfehler > 25 || w->lesefehler) && !w->st.fehler[0] && w->st.zustand == TVS_WG_ENDE) {
            snprintf(w->st.fehler, sizeof(w->st.fehler), "medien_defekt");
            snprintf(w->st.detail, sizeof(w->st.detail), "%d Dekodierfehler, %d Lesefehler", w->dekodierfehler, w->lesefehler);
        }
    }
    *st = w->st;
    pthread_mutex_unlock(&w->m);
}

static void schliesse(tvs_wiedergabe_t *w)
{
    if(!w) return;
    pthread_mutex_lock(&w->m);
    w->ende = 1;
    pthread_cond_broadcast(&w->c);
    pthread_mutex_unlock(&w->m);
    if(w->lesen_da) pthread_join(w->lesen, NULL);
    if(w->bild_da) pthread_join(w->bildfaden, NULL);
    if(w->ton_da) pthread_join(w->tonfaden, NULL);
    if(w->st.hat_ton && w->audio) w->audio->strom_schliesse();
    schlange_leeren(&w->vq);
    schlange_leeren(&w->aq);
#ifdef TVS_GSTREAMER
    tvs_vdec_gst_schliesse(w->gdec);
#endif
    avcodec_free_context(&w->vdec);
    avcodec_free_context(&w->adec);
    avcodec_free_context(&w->sdec);
    for(int i = 0; i < w->ut_n; i++) ut_leeren(&w->ut[i]);
    if(w->fmt) avformat_close_input(&w->fmt);
    sws_freeContext(w->sws);
    swr_free(&w->swr);
    for(int i = 0; i < BILDER; i++) free(w->bild[i].pixel);
    pthread_mutex_destroy(&w->m);
    pthread_cond_destroy(&w->c);
    free(w);
}

static void diagnose(tvs_wiedergabe_t *w, char *json, size_t n)
{
    if(!w) { snprintf(json, n, "{\"offen\":0}"); return; }
    if(pthread_mutex_trylock(&w->m) != 0) { snprintf(json, n, "{\"offen\":1,\"sperre\":\"belegt\"}"); return; }
    int bilder = 0;
    for(int i = 0; i < BILDER; i++) bilder += w->bild[i].belegt;
    snprintf(json, n, "{\"offen\":1,\"sperre\":\"frei\",\"bildpakete\":%d,\"tonpakete\":%d,\"ton_vorrat_ms\":%ld,\"bilder_bereit\":%d,\"uhr_ms\":%ld,\"ton_verz_ms\":%ld,\"letztes_bild_ms\":%ld,\"pause\":%d,\"datei_ende\":%d}",
             w->vq.anzahl, w->aq.anzahl, w->aq.dauer_ms, bilder, uhr(w), w->ton_verz_ms, w->letztes_bild_pts, w->pause, w->datei_ende);
    pthread_mutex_unlock(&w->m);
}

const tvs_video_t tvs_video_ffmpeg = { "ffmpeg-software", start, oeffne, bild, pause_, stopp, suche, status, schliesse, diagnose };

#ifdef TVS_GSTREAMER
/* Eigener Adapter: Bild ueber die V4L2-Request-API, Rueckfall Software. Startet auch ohne GStreamer-Laufzeit
 * (dann dekodiert jede Datei in Software und meldet "software-ersatz"), damit das Geraet Medien abspielt. */
static int start_request(const tvs_profil_t *p)
{
    int r = start(p);
    dekoder_request = tvs_vdec_gst_start() == 0;
    return r;
}

const tvs_video_t tvs_video_gst_request = { "gstreamer-v4l2request", start_request, oeffne, bild, pause_, stopp, suche,
                                            status, schliesse, diagnose };
#endif
