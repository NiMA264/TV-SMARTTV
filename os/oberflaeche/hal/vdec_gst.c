/* Bilddekoder ueber GStreamer v4l2codecs (Linux V4L2 Request-API, zustandslose Hardware-Dekoder).
 *
 * Kette je Datei, aus einzelnen Elementen gebaut (keine Textbeschreibung, keine Shell):
 *   appsrc (Pakete aus dem FFmpeg-Demuxer) -> [Parser] -> v4l2sl<codec>dec -> videoconvertscale -> appsink (BGRx)
 * Die Dekoder-Elemente legt v4l2codecs zur Laufzeit je gefundenem Request-API-Geraet an; ihr Name wird daher in der
 * Registry gesucht (Praefix v4l2sl, Endung <codec>dec). Herstellerneutral: kein SoC-, Board- oder Treibername.
 * Gibt es keinen passenden Dekoder oder scheitert die Kette, entscheidet der Aufrufer ueber den Rueckfall (Software).
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <gst/gst.h>
#include <gst/app/gstappsink.h>
#include <gst/app/gstappsrc.h>
#include <gst/video/video.h>
#include "vdec_gst.h"

struct tvs_vdec_gst {
    tvs_vcodec_t codec;
    uint8_t *extra;
    int extra_n;
    int breite, hoehe, ziel_b, ziel_h;
    char dekoder[64];
    GstElement *kette, *ein, *aus;
    GstBus *bus;
    GstSample *probe;                   /* bereitliegendes Bild */
    GstVideoInfo info;
    int info_da;
    int bytestrom_kopf;                 /* H.264 Annex B: Kopfdaten vor dem ersten Paket einspeisen */
    int fehler;
    char grund[96];
    long bilder;
};

static int gst_bereit;

int tvs_vdec_gst_start(void)
{
    if(gst_bereit) return 0;
    GError *e = NULL;
    if(!gst_init_check(NULL, NULL, &e)) {
        if(e) g_error_free(e);
        return -1;
    }
    gst_bereit = 1;
    return 0;
}

static const char *endung(tvs_vcodec_t c)
{
    switch(c) {
    case TVS_VC_H264: return "h264dec";
    case TVS_VC_VP8: return "vp8dec";
    case TVS_VC_VP9: return "vp9dec";
    case TVS_VC_MPEG2: return "mpeg2dec";
    default: return NULL;
    }
}

static const char *parser(tvs_vcodec_t c)
{
    switch(c) {
    case TVS_VC_H264: return "h264parse";
    case TVS_VC_VP9: return "vp9parse";
    case TVS_VC_MPEG2: return "mpegvideoparse";
    default: return NULL;               /* VP8: der Dekoder liest die Bildkoepfe selbst */
    }
}

int tvs_vdec_gst_dekoder(tvs_vcodec_t c, char *name, size_t n)
{
    const char *e = endung(c);
    if(!gst_bereit || !e) return -1;
    /* Bei mehreren Geraeten (v4l2slh264dec, v4l2slvideo1h264dec, ...) den kleinsten Namen nehmen: festgelegt. */
    char bester[64] = "";
    GList *liste = gst_registry_get_feature_list(gst_registry_get(), GST_TYPE_ELEMENT_FACTORY);
    for(GList *l = liste; l; l = l->next) {
        const char *fn = gst_plugin_feature_get_name(GST_PLUGIN_FEATURE(l->data));
        if(!fn || !g_str_has_prefix(fn, "v4l2sl") || !g_str_has_suffix(fn, e)) continue;
        if(!bester[0] || strcmp(fn, bester) < 0) snprintf(bester, sizeof(bester), "%s", fn);
    }
    gst_plugin_feature_list_free(liste);
    if(!bester[0]) return -1;
    snprintf(name, n, "%s", bester);
    return 0;
}

static GstCaps *eingangs_caps(struct tvs_vdec_gst *d)
{
    GstCaps *caps = NULL;
    GstBuffer *cd = d->extra_n > 0 ? gst_buffer_new_memdup(d->extra, (gsize)d->extra_n) : NULL;
    d->bytestrom_kopf = 0;
    switch(d->codec) {
    case TVS_VC_H264:
        if(cd && d->extra_n >= 7 && d->extra[0] == 1)   /* avcC aus MP4/MKV */
            caps = gst_caps_new_simple("video/x-h264", "stream-format", G_TYPE_STRING, "avc", "alignment", G_TYPE_STRING,
                                       "au", "codec_data", GST_TYPE_BUFFER, cd, NULL);
        else {                                          /* Annex B (MPEG-TS, roher Strom) */
            caps = gst_caps_new_simple("video/x-h264", "stream-format", G_TYPE_STRING, "byte-stream", NULL);
            d->bytestrom_kopf = cd != NULL;
        }
        break;
    case TVS_VC_VP8: caps = gst_caps_new_empty_simple("video/x-vp8"); break;
    case TVS_VC_VP9: caps = gst_caps_new_empty_simple("video/x-vp9"); break;
    case TVS_VC_MPEG2:
        caps = gst_caps_new_simple("video/mpeg", "mpegversion", G_TYPE_INT, 2, "systemstream", G_TYPE_BOOLEAN, FALSE, NULL);
        if(cd) gst_caps_set_simple(caps, "codec_data", GST_TYPE_BUFFER, cd, NULL);
        break;
    default: break;
    }
    if(caps && d->breite > 0 && d->hoehe > 0)
        gst_caps_set_simple(caps, "width", G_TYPE_INT, d->breite, "height", G_TYPE_INT, d->hoehe, NULL);
    if(cd) gst_buffer_unref(cd);
    return caps;
}

static void baue_ab(struct tvs_vdec_gst *d)
{
    if(d->probe) { gst_sample_unref(d->probe); d->probe = NULL; }
    if(d->kette) {
        gst_element_set_state(d->kette, GST_STATE_NULL);
        gst_object_unref(d->kette);
    }
    if(d->bus) gst_object_unref(d->bus);
    d->kette = d->ein = d->aus = NULL;
    d->bus = NULL;
    d->info_da = 0;
}

static int setze_fehler(struct tvs_vdec_gst *d, const char *text)
{
    d->fehler = 1;
    snprintf(d->grund, sizeof(d->grund), "%s", text);
    return -1;
}

static int baue(struct tvs_vdec_gst *d)
{
    d->fehler = 0;
    d->grund[0] = 0;
    GstElement *kette = gst_pipeline_new("tvs-request");
    if(!kette) return setze_fehler(d, "Kette nicht anlegbar");
    GstElement *ein = gst_element_factory_make("appsrc", "ein");
    GstElement *par = parser(d->codec) ? gst_element_factory_make(parser(d->codec), "parser") : NULL;
    GstElement *dek = gst_element_factory_make(d->dekoder, "dekoder");
    GstElement *konv = gst_element_factory_make("videoconvertscale", "umrechnen");
    GstElement *aus = gst_element_factory_make("appsink", "aus");
    /* Alles Angelegte gehoert sofort der Kette; bei Fehlern gibt ein unref der Kette alles frei. */
    GstElement *alle[] = { ein, par, dek, konv, aus };
    for(size_t i = 0; i < sizeof(alle) / sizeof(alle[0]); i++) if(alle[i]) gst_bin_add(GST_BIN(kette), alle[i]);
    if(!ein || !dek || !konv || !aus || (parser(d->codec) && !par)) {
        const char *fehlt = !ein ? "appsrc" : !dek ? d->dekoder : !konv ? "videoconvertscale" : !aus ? "appsink" : parser(d->codec);
        char t[96];
        snprintf(t, sizeof(t), "Element fehlt: %s", fehlt);
        gst_object_unref(kette);
        return setze_fehler(d, t);
    }
    GstCaps *ec = eingangs_caps(d);
    GstCaps *ac = gst_caps_new_simple("video/x-raw", "format", G_TYPE_STRING, "BGRx", "width", G_TYPE_INT, d->ziel_b,
                                      "height", G_TYPE_INT, d->ziel_h, "pixel-aspect-ratio", GST_TYPE_FRACTION, 1, 1, NULL);
    g_object_set(ein, "caps", ec, "format", GST_FORMAT_TIME, "is-live", FALSE, "block", FALSE,
                 "max-bytes", (guint64)0, "emit-signals", FALSE, NULL);
    g_object_set(aus, "caps", ac, "sync", FALSE, "max-buffers", 0u, "drop", FALSE, "emit-signals", FALSE, NULL);
    if(ec) gst_caps_unref(ec);
    gst_caps_unref(ac);
    gboolean ok = par ? gst_element_link_many(ein, par, dek, konv, aus, NULL) : gst_element_link_many(ein, dek, konv, aus, NULL);
    d->kette = kette;
    d->ein = ein;
    d->aus = aus;
    d->bus = gst_element_get_bus(kette);
    if(!ok) { baue_ab(d); return setze_fehler(d, "Kette nicht verknuepfbar"); }
    if(gst_element_set_state(kette, GST_STATE_PLAYING) == GST_STATE_CHANGE_FAILURE) {
        char g[96];
        if(!tvs_vdec_gst_fehler(d, g, sizeof(g))) snprintf(g, sizeof(g), "Kette startet nicht");
        baue_ab(d);
        return setze_fehler(d, g);
    }
    if(d->bytestrom_kopf) {
        GstBuffer *b = gst_buffer_new_memdup(d->extra, (gsize)d->extra_n);
        if(gst_app_src_push_buffer(GST_APP_SRC(d->ein), b) != GST_FLOW_OK) { baue_ab(d); return setze_fehler(d, "Kopfdaten abgelehnt"); }
    }
    return 0;
}

tvs_vdec_gst_t *tvs_vdec_gst_oeffne(tvs_vcodec_t c, const uint8_t *extra, int extra_n, int breite, int hoehe,
                                   int ziel_b, int ziel_h, char *grund, size_t grund_n)
{
    if(tvs_vdec_gst_start() != 0) { snprintf(grund, grund_n, "GStreamer startet nicht"); return NULL; }
    struct tvs_vdec_gst *d = calloc(1, sizeof(*d));
    if(!d) { snprintf(grund, grund_n, "Speicher"); return NULL; }
    d->codec = c;
    d->breite = breite;
    d->hoehe = hoehe;
    d->ziel_b = ziel_b;
    d->ziel_h = ziel_h;
    if(tvs_vdec_gst_dekoder(c, d->dekoder, sizeof(d->dekoder)) != 0) {
        snprintf(grund, grund_n, "kein Request-API-Dekoder fuer diesen Codec");
        free(d);
        return NULL;
    }
    if(extra && extra_n > 0) {
        d->extra = malloc((size_t)extra_n);
        if(!d->extra) { snprintf(grund, grund_n, "Speicher"); free(d); return NULL; }
        memcpy(d->extra, extra, (size_t)extra_n);
        d->extra_n = extra_n;
    }
    if(baue(d) != 0) {
        snprintf(grund, grund_n, "%s: %s", d->dekoder, d->grund);
        free(d->extra);
        free(d);
        return NULL;
    }
    snprintf(grund, grund_n, "%s", d->dekoder);
    return d;
}

int tvs_vdec_gst_sende(tvs_vdec_gst_t *d, const uint8_t *daten, int n, long pts_ms, long dts_ms)
{
    if(!d || !d->ein || d->fehler || !daten || n <= 0) return -1;
    GstBuffer *b = gst_buffer_new_memdup(daten, (gsize)n);
    if(!b) return -1;
    GST_BUFFER_PTS(b) = pts_ms >= 0 ? (GstClockTime)pts_ms * GST_MSECOND : GST_CLOCK_TIME_NONE;
    GST_BUFFER_DTS(b) = dts_ms >= 0 ? (GstClockTime)dts_ms * GST_MSECOND : GST_CLOCK_TIME_NONE;
    return gst_app_src_push_buffer(GST_APP_SRC(d->ein), b) == GST_FLOW_OK ? 0 : -1;  /* uebernimmt b */
}

void tvs_vdec_gst_ende(tvs_vdec_gst_t *d)
{
    if(d && d->ein) gst_app_src_end_of_stream(GST_APP_SRC(d->ein));
}

int tvs_vdec_gst_hole(tvs_vdec_gst_t *d, int warte_ms, long *pts_ms)
{
    if(!d || !d->aus) return 0;
    if(!d->probe) {
        d->probe = gst_app_sink_try_pull_sample(GST_APP_SINK(d->aus), warte_ms > 0 ? (GstClockTime)warte_ms * GST_MSECOND : 0);
        if(!d->probe) return 0;
        d->bilder++;
    }
    GstBuffer *b = gst_sample_get_buffer(d->probe);
    GstClockTime t = b ? GST_BUFFER_PTS(b) : GST_CLOCK_TIME_NONE;
    *pts_ms = GST_CLOCK_TIME_IS_VALID(t) ? (long)(t / GST_MSECOND) : -1;
    return 1;
}

int tvs_vdec_gst_kopiere(tvs_vdec_gst_t *d, uint8_t *ziel, int stride)
{
    if(!d || !d->probe) return -1;
    int r = -1;
    GstBuffer *b = gst_sample_get_buffer(d->probe);
    if(!d->info_da) {
        GstCaps *caps = gst_sample_get_caps(d->probe);
        d->info_da = caps && gst_video_info_from_caps(&d->info, caps);
    }
    GstMapInfo m;
    if(b && d->info_da && GST_VIDEO_INFO_WIDTH(&d->info) == d->ziel_b && GST_VIDEO_INFO_HEIGHT(&d->info) == d->ziel_h &&
       gst_buffer_map(b, &m, GST_MAP_READ)) {
        size_t zeile = (size_t)d->ziel_b * 4;
        size_t quelle = (size_t)GST_VIDEO_INFO_PLANE_STRIDE(&d->info, 0);
        size_t versatz = (size_t)GST_VIDEO_INFO_PLANE_OFFSET(&d->info, 0);
        if(quelle >= zeile && versatz + quelle * (size_t)(d->ziel_h - 1) + zeile <= m.size) {
            for(int y = 0; y < d->ziel_h; y++)
                memcpy(ziel + (size_t)y * (size_t)stride, m.data + versatz + (size_t)y * quelle, zeile);
            r = 0;
        }
        gst_buffer_unmap(b, &m);
    }
    gst_sample_unref(d->probe);
    d->probe = NULL;
    return r;
}

void tvs_vdec_gst_verwerfe(tvs_vdec_gst_t *d)
{
    if(d && d->probe) { gst_sample_unref(d->probe); d->probe = NULL; }
}

int tvs_vdec_gst_fertig(tvs_vdec_gst_t *d)
{
    return d && d->aus && !d->probe && gst_app_sink_is_eos(GST_APP_SINK(d->aus));
}

int tvs_vdec_gst_fehler(tvs_vdec_gst_t *d, char *grund, size_t n)
{
    if(!d) return 1;
    GstMessage *msg;
    while(d->bus && (msg = gst_bus_pop_filtered(d->bus, GST_MESSAGE_ERROR)) != NULL) {
        GError *e = NULL;
        gchar *info = NULL;
        gst_message_parse_error(msg, &e, &info);
        d->fehler = 1;
        snprintf(d->grund, sizeof(d->grund), "%s", e && e->message ? e->message : "Fehler in der Kette");
        if(e) g_error_free(e);
        g_free(info);
        gst_message_unref(msg);
    }
    if(d->fehler && grund) snprintf(grund, n, "%s", d->grund);
    return d->fehler;
}

int tvs_vdec_gst_neu(tvs_vdec_gst_t *d)
{
    if(!d) return -1;
    baue_ab(d);
    return baue(d);
}

long tvs_vdec_gst_bilder(const tvs_vdec_gst_t *d)
{
    return d ? d->bilder : 0;
}

void tvs_vdec_gst_schliesse(tvs_vdec_gst_t *d)
{
    if(!d) return;
    baue_ab(d);
    free(d->extra);
    free(d);
}
