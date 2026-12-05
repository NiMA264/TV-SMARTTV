/* tvs-vdec-pruefung: weist nach, ob ein Hardware-Videodekoder ueber V4L2 M2M so vorliegt, wie ihn FFmpeg
 * (*_v4l2m2m) und damit die Wiedergabe von TV-SMARTTV nutzen kann. Herstellerneutral: prueft jede /dev/video*.
 *
 * Stufe 1 (immer): je Geraet VIDIOC_QUERYCAP, Formate der Eingabe- und Ausgabeseite, Dekoderbefehl STOP und
 *   Ereignis SOURCE_CHANGE. Zustandsbehaftet (H264, VP90, MPG2 ...) heisst: FFmpeg 6.1 kann ihn nutzen;
 *   zustandslos (S264, VP9F, MG2S ...) braucht die V4L2-Request-Schnittstelle, die FFmpeg 6.1 nicht hat.
 * Stufe 2 (--dekodiere): Ende-zu-Ende ueber FFmpeg. Erzeugt ein Testbild, kodiert es in Software als MPEG-2,
 *   dekodiert mit mpeg2_v4l2m2m (Hardware) und mpeg2video (Software) und vergleicht die Bilder (PSNR der Helligkeit).
 *   Mit --datei PFAD stattdessen die Bildspur einer Datei (H.264, VP9 ...), Hardware gegen Software.
 * Ausgabe: Zeilen "TVS:vdec {...}" und "TVS:vdec_ergebnis {...}". Rueckgabe 0 = nachgewiesen, 1 = nicht, 2 = Fehler.
 * Liest nur; schreibt nichts ausser auf die Standardausgabe. */
#include <errno.h>
#include <fcntl.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <time.h>
#include <unistd.h>
#include <linux/videodev2.h>
#ifndef TVS_OHNE_FFMPEG
#include <libavcodec/avcodec.h>
#include <libavformat/avformat.h>
#include <libavutil/imgutils.h>
#endif

#define FCC(f) (char)((f) & 0xff), (char)(((f) >> 8) & 0xff), (char)(((f) >> 16) & 0xff), (char)(((f) >> 24) & 0xff)

static int enthaelt(const unsigned *l, int n, unsigned f) { for(int i = 0; i < n; i++) if(l[i] == f) return 1; return 0; }

static int formate(int fd, unsigned typ, unsigned *l, int max)
{
    int n = 0;
    for(unsigned i = 0; n < max; i++) {
        struct v4l2_fmtdesc d = { .index = i, .type = typ };
        if(ioctl(fd, VIDIOC_ENUM_FMT, &d) < 0) break;
        l[n++] = d.pixelformat;
    }
    return n;
}

static void liste(const char *name, const unsigned *l, int n)
{
    printf(",\"%s\":[", name);
    for(int i = 0; i < n; i++) printf("%s\"%c%c%c%c\"", i ? "," : "", FCC(l[i]));
    printf("]");
}

static int zustandslos_brauchbar;

/* Stufe 1. Liefert die Zahl der Geraete, die FFmpeg (zustandsbehaftet) nutzen kann; zustandslose mit Request-API
 * zaehlt zustandslos_brauchbar. */
static int stufe1(void)
{
    static const unsigned zustandsbehaftet[] = { V4L2_PIX_FMT_H264, V4L2_PIX_FMT_HEVC, V4L2_PIX_FMT_VP9, V4L2_PIX_FMT_VP8,
                                                 V4L2_PIX_FMT_MPEG2, V4L2_PIX_FMT_MPEG4, V4L2_PIX_FMT_MPEG1 };
    static const unsigned zustandslos[] = { v4l2_fourcc('S', '2', '6', '4'), v4l2_fourcc('S', '2', '6', '5'),
                                            v4l2_fourcc('V', 'P', '9', 'F'), v4l2_fourcc('V', 'P', '8', 'F'),
                                            v4l2_fourcc('M', 'G', '2', 'S'), v4l2_fourcc('A', 'V', '1', 'F') };
    static const unsigned roh[] = { V4L2_PIX_FMT_NV12, V4L2_PIX_FMT_NV12M, V4L2_PIX_FMT_YUV420, V4L2_PIX_FMT_YUV420M,
                                    V4L2_PIX_FMT_NV21, V4L2_PIX_FMT_NV21M };
    int brauchbar = 0;
    for(int i = 0; i < 64; i++) {
        char pfad[32];
        snprintf(pfad, sizeof(pfad), "/dev/video%d", i);
        int fd = open(pfad, O_RDWR | O_NONBLOCK);
        if(fd < 0) continue;
        struct v4l2_capability c;
        memset(&c, 0, sizeof(c));
        if(ioctl(fd, VIDIOC_QUERYCAP, &c) < 0) { close(fd); continue; }
        unsigned caps = (c.capabilities & V4L2_CAP_DEVICE_CAPS) ? c.device_caps : c.capabilities;
        int mplane = !!(caps & V4L2_CAP_VIDEO_M2M_MPLANE), m2m = mplane || (caps & V4L2_CAP_VIDEO_M2M);
        unsigned ein[32], aus[32];
        int ne = formate(fd, mplane ? V4L2_BUF_TYPE_VIDEO_OUTPUT_MPLANE : V4L2_BUF_TYPE_VIDEO_OUTPUT, ein, 32);
        int na = formate(fd, mplane ? V4L2_BUF_TYPE_VIDEO_CAPTURE_MPLANE : V4L2_BUF_TYPE_VIDEO_CAPTURE, aus, 32);
        int zb = 0, zl = 0, r = 0;
        for(int k = 0; k < ne; k++) {
            zb += enthaelt(zustandsbehaftet, sizeof(zustandsbehaftet) / sizeof(*zustandsbehaftet), ein[k]);
            zl += enthaelt(zustandslos, sizeof(zustandslos) / sizeof(*zustandslos), ein[k]);
        }
        for(int k = 0; k < na; k++) r += enthaelt(roh, sizeof(roh) / sizeof(*roh), aus[k]);
        struct v4l2_decoder_cmd cmd = { .cmd = V4L2_DEC_CMD_STOP };
        int stopp = ioctl(fd, VIDIOC_TRY_DECODER_CMD, &cmd) == 0;
        struct v4l2_event_subscription sub = { .type = V4L2_EVENT_SOURCE_CHANGE };
        int ereignis = ioctl(fd, VIDIOC_SUBSCRIBE_EVENT, &sub) == 0;
        if(ereignis) ioctl(fd, VIDIOC_UNSUBSCRIBE_EVENT, &sub);
        /* Zustandslose Dekoder: Request-API auf der Eingabeseite (V4L2_BUF_CAP_SUPPORTS_REQUESTS, REQBUFS mit 0) */
        struct v4l2_requestbuffers rb = { .count = 0, .memory = V4L2_MEMORY_MMAP,
                                          .type = mplane ? V4L2_BUF_TYPE_VIDEO_OUTPUT_MPLANE : V4L2_BUF_TYPE_VIDEO_OUTPUT };
        int request = ioctl(fd, VIDIOC_REQBUFS, &rb) == 0 && (rb.capabilities & V4L2_BUF_CAP_SUPPORTS_REQUESTS);
        int ok = m2m && zb > 0 && r > 0 && stopp && ereignis;
        int ok_request = m2m && zl > 0 && r > 0 && request;
        brauchbar += ok;
        zustandslos_brauchbar += ok_request;
        printf("TVS:vdec {\"geraet\":\"%s\",\"treiber\":\"%.16s\",\"karte\":\"%.32s\",\"m2m\":%d,\"mplane\":%d", pfad,
               (const char *)c.driver, (const char *)c.card, m2m, mplane);
        liste("eingabe", ein, ne);
        liste("ausgabe", aus, na);
        printf(",\"zustandsbehaftet\":%d,\"zustandslos\":%d,\"dec_cmd_stop\":%d,\"source_change\":%d,\"request_api\":%d,"
               "\"ffmpeg_v4l2m2m\":%d,\"v4l2_request\":%d,\"pfad\":\"%s\"}\n",
               zb > 0, zl > 0, stopp, ereignis, request, ok, ok_request,
               ok ? "ffmpeg_v4l2m2m" : ok_request ? "v4l2_request (GStreamer v4l2codecs oder FFmpeg mit Request-Patches)" : "keiner");
        close(fd);
    }
    return brauchbar;
}

#ifndef TVS_OHNE_FFMPEG
static long jetzt_ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1000L + t.tv_nsec / 1000000L; }

/* PSNR der Helligkeit zweier Bilder gleicher Groesse (8 Bit, NV12/YUV420: Ebene 0 ist Y). */
static double psnr_y(const AVFrame *a, const AVFrame *b)
{
    if(a->width != b->width || a->height != b->height) return -1;
    double q = 0;
    for(int y = 0; y < a->height; y++)
        for(int x = 0; x < a->width; x++) {
            int d = a->data[0][y * a->linesize[0] + x] - b->data[0][y * b->linesize[0] + x];
            q += d * d;
        }
    q /= (double)a->width * a->height;
    return q == 0 ? 99.0 : 10.0 * log10(255.0 * 255.0 / q);
}

/* Dekodiert alle Pakete mit dem Dekoder "name"; Bilder (Kopien) nach bilder[], Rueckgabe Anzahl, -1 bei Fehler. */
static int dekodiere(const char *name, const AVCodecParameters *par, AVPacket **pk, int npk, AVFrame **bilder, int max, long *ms)
{
    const AVCodec *c = avcodec_find_decoder_by_name(name);
    if(!c) return -1;
    AVCodecContext *d = avcodec_alloc_context3(c);
    if(!d || avcodec_parameters_to_context(d, par) < 0 || avcodec_open2(d, c, NULL) < 0) { avcodec_free_context(&d); return -1; }
    AVFrame *f = av_frame_alloc();
    int n = 0;
    long t0 = jetzt_ms();
    for(int i = 0; i <= npk && n < max; i++) {
        if(avcodec_send_packet(d, i < npk ? pk[i] : NULL) < 0 && i < npk) continue;
        while(n < max && avcodec_receive_frame(d, f) == 0) {
            bilder[n] = av_frame_clone(f);
            n++;
        }
    }
    *ms = jetzt_ms() - t0;
    av_frame_free(&f);
    avcodec_free_context(&d);
    return n;
}

/* Testsequenz: MPEG-2 in Software kodiert (bewegte Balken), 320x240, 25 Bilder. */
static int erzeuge_mpeg2(AVCodecParameters *par, AVPacket **pk, int max)
{
    const AVCodec *c = avcodec_find_encoder(AV_CODEC_ID_MPEG2VIDEO);
    if(!c) return -1;
    AVCodecContext *e = avcodec_alloc_context3(c);
    e->width = 320; e->height = 240; e->pix_fmt = AV_PIX_FMT_YUV420P;
    e->time_base = (AVRational){ 1, 25 }; e->framerate = (AVRational){ 25, 1 };
    e->gop_size = 12; e->max_b_frames = 0; e->bit_rate = 2000000;
    if(avcodec_open2(e, c, NULL) < 0) { avcodec_free_context(&e); return -1; }
    AVFrame *f = av_frame_alloc();
    f->width = e->width; f->height = e->height; f->format = e->pix_fmt;
    av_frame_get_buffer(f, 0);
    int n = 0;
    for(int i = 0; i <= 25; i++) {
        if(i < 25) {
            av_frame_make_writable(f);
            for(int y = 0; y < f->height; y++)
                for(int x = 0; x < f->width; x++) f->data[0][y * f->linesize[0] + x] = (uint8_t)(((x + i * 4) / 20) % 2 ? 200 : 40 + y / 2);
            for(int y = 0; y < f->height / 2; y++)
                for(int x = 0; x < f->width / 2; x++) {
                    f->data[1][y * f->linesize[1] + x] = (uint8_t)(128 + x / 4);
                    f->data[2][y * f->linesize[2] + x] = (uint8_t)(128 - y / 4);
                }
            f->pts = i;
        }
        avcodec_send_frame(e, i < 25 ? f : NULL);
        AVPacket *p = av_packet_alloc();
        while(n < max && avcodec_receive_packet(e, p) == 0) { pk[n++] = p; p = av_packet_alloc(); }
        av_packet_free(&p);
    }
    avcodec_parameters_from_context(par, e);
    av_frame_free(&f);
    avcodec_free_context(&e);
    return n;
}

static const char *hw_name(enum AVCodecID id)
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

/* Stufe 2. 0 = nachgewiesen, 1 = nicht nachgewiesen, 2 = Fehler der Pruefung selbst. */
static int stufe2(const char *datei, int max_bilder)
{
    enum { MAXP = 4096 };
    AVPacket **pk = calloc(MAXP, sizeof(*pk));
    AVFrame **hw = calloc((size_t)max_bilder, sizeof(*hw)), **sw = calloc((size_t)max_bilder, sizeof(*sw));
    AVCodecParameters *par = avcodec_parameters_alloc();
    int npk = 0;
    av_log_set_level(AV_LOG_ERROR);
    if(datei) {
        AVFormatContext *fmt = NULL;
        if(avformat_open_input(&fmt, datei, NULL, NULL) < 0 || avformat_find_stream_info(fmt, NULL) < 0) {
            printf("TVS:vdec_ergebnis {\"stufe\":2,\"fehler\":\"datei\"}\n"); return 2;
        }
        int v = av_find_best_stream(fmt, AVMEDIA_TYPE_VIDEO, -1, -1, NULL, 0);
        if(v < 0) { printf("TVS:vdec_ergebnis {\"stufe\":2,\"fehler\":\"keine_bildspur\"}\n"); return 2; }
        avcodec_parameters_copy(par, fmt->streams[v]->codecpar);
        AVPacket *p = av_packet_alloc();
        while(npk < MAXP && av_read_frame(fmt, p) >= 0) {
            if(p->stream_index == v) { pk[npk++] = av_packet_clone(p); }
            av_packet_unref(p);
        }
        av_packet_free(&p);
        avformat_close_input(&fmt);
    } else if((npk = erzeuge_mpeg2(par, pk, MAXP)) <= 0) {
        printf("TVS:vdec_ergebnis {\"stufe\":2,\"fehler\":\"mpeg2_kodierer\"}\n"); return 2;
    }
    const char *hn = hw_name(par->codec_id);
    const AVCodec *swc = avcodec_find_decoder(par->codec_id);
    if(!hn || !swc) { printf("TVS:vdec_ergebnis {\"stufe\":2,\"fehler\":\"kein_v4l2m2m_dekoder\",\"codec\":\"%s\"}\n", avcodec_get_name(par->codec_id)); return 1; }
    long hms = 0, sms = 0;
    int nh = dekodiere(hn, par, pk, npk, hw, max_bilder, &hms);
    int ns = dekodiere(swc->name, par, pk, npk, sw, max_bilder, &sms);
    double min = 99.0;
    int n = nh < ns ? nh : ns;
    for(int i = 0; i < n; i++) { double q = psnr_y(hw[i], sw[i]); if(q < min) min = q; }
    int ok = nh > 0 && nh == ns && min >= 40.0;
    printf("TVS:vdec_ergebnis {\"stufe\":2,\"codec\":\"%s\",\"hw_dekoder\":\"%s\",\"pakete\":%d,\"bilder_hw\":%d,\"bilder_sw\":%d,"
           "\"hw_format\":\"%s\",\"psnr_y_min\":%.1f,\"ms_hw\":%ld,\"ms_sw\":%ld,\"nachgewiesen\":%d}\n",
           avcodec_get_name(par->codec_id), hn, npk, nh, ns, nh > 0 ? av_get_pix_fmt_name(hw[0]->format) : "-", n ? min : 0.0,
           hms, sms, ok);
    return ok ? 0 : 1;
}
#endif

int main(int argc, char **argv)
{
    int dekodieren = 0, bilder = 25;
    const char *datei = NULL;
    for(int i = 1; i < argc; i++) {
        if(!strcmp(argv[i], "--dekodiere")) dekodieren = 1;
        else if(!strcmp(argv[i], "--datei") && i + 1 < argc) { datei = argv[++i]; dekodieren = 1; }
        else if(!strcmp(argv[i], "--bilder") && i + 1 < argc) bilder = atoi(argv[++i]);
        else { fprintf(stderr, "tvs-vdec-pruefung [--dekodiere] [--datei PFAD] [--bilder N]\n"); return 2; }
    }
    if(bilder < 1 || bilder > 2000) bilder = 25;
    int n = stufe1();
    printf("TVS:vdec_ergebnis {\"stufe\":1,\"ffmpeg_v4l2m2m_geraete\":%d,\"v4l2_request_geraete\":%d}\n", n,
           zustandslos_brauchbar);
    if(!dekodieren) return n > 0 || zustandslos_brauchbar > 0 ? 0 : 1;
#ifdef TVS_OHNE_FFMPEG
    return 2;
#else
    /* Stufe 2 nutzt FFmpeg *_v4l2m2m und prueft damit nur zustandsbehaftete Dekoder. Zustandslose (Request-API)
     * brauchen GStreamer v4l2codecs oder FFmpeg mit Request-Patches; das ist hier nicht eingebaut. */
    if(n == 0) {
        printf("TVS:vdec_ergebnis {\"stufe\":2,\"uebersprungen\":\"%s\"}\n",
               zustandslos_brauchbar ? "nur_zustandslos_request_pfad_nicht_eingebaut" : "kein_geraet");
        return 1;
    }
    return stufe2(datei, bilder);
#endif
}
