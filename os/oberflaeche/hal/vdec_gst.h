/* Bilddekoder ueber GStreamer v4l2codecs: zustandslose Hardware-Dekoder der Linux-V4L2-Request-API
 * (Media Controller, /dev/mediaN). Herstellerneutral: Welches Geraet dekodiert, entscheidet der Kernel; hier steht
 * kein SoC- oder Treibername. Nur gebaut mit TVS_GSTREAMER (Profile mit GStreamer im Abbild).
 *
 * Ablauf je Datei: oeffne -> sende (Pakete in Dekodierreihenfolge, Zeit in ms) -> hole/kopiere (Bilder BGRx in der
 * Zielgroesse, Zeit in ms) -> ende -> schliesse. neu() setzt nach einer Suche zurueck.
 */
#ifndef TVS_VDEC_GST_H
#define TVS_VDEC_GST_H

#include <stddef.h>
#include <stdint.h>

typedef enum { TVS_VC_H264, TVS_VC_VP8, TVS_VC_VP9, TVS_VC_MPEG2, TVS_VC_ANDERE } tvs_vcodec_t;
typedef struct tvs_vdec_gst tvs_vdec_gst_t;

/* GStreamer einmalig starten. 0 = bereit. */
int tvs_vdec_gst_start(void);
/* Name des ersten Request-API-Dekoders fuer den Codec (v4l2sl...dec), 0 = vorhanden. */
int tvs_vdec_gst_dekoder(tvs_vcodec_t c, char *name, size_t n);
/* NULL, wenn es keinen passenden Dekoder gibt oder die Kette nicht startet; grund nennt die Ursache. */
tvs_vdec_gst_t *tvs_vdec_gst_oeffne(tvs_vcodec_t c, const uint8_t *extra, int extra_n, int breite, int hoehe,
                                   int ziel_b, int ziel_h, char *grund, size_t grund_n);
/* Ein Paket einspeisen; pts_ms/dts_ms < 0 = unbekannt. 0 = angenommen. */
int tvs_vdec_gst_sende(tvs_vdec_gst_t *d, const uint8_t *daten, int n, long pts_ms, long dts_ms);
/* Dateiende melden; danach liefert hole die restlichen Bilder. */
void tvs_vdec_gst_ende(tvs_vdec_gst_t *d);
/* 1 = ein Bild liegt bereit (pts_ms gesetzt, -1 = unbekannt), 0 = keins innerhalb warte_ms. */
int tvs_vdec_gst_hole(tvs_vdec_gst_t *d, int warte_ms, long *pts_ms);
/* Das bereitliegende Bild nach ziel kopieren (BGRx, ziel_b x ziel_h) und freigeben. 0 = kopiert. */
int tvs_vdec_gst_kopiere(tvs_vdec_gst_t *d, uint8_t *ziel, int stride);
/* Das bereitliegende Bild ohne Kopie freigeben (zu spaet). */
void tvs_vdec_gst_verwerfe(tvs_vdec_gst_t *d);
/* 1 = Dateiende erreicht (alle Bilder geliefert). */
int tvs_vdec_gst_fertig(tvs_vdec_gst_t *d);
/* 1 = Fehler in der Kette (Text in grund). Prueft die Meldungen der Kette. */
int tvs_vdec_gst_fehler(tvs_vdec_gst_t *d, char *grund, size_t n);
/* Nach einer Suche: Kette neu aufbauen (verwirft alles Eingespeiste). 0 = bereit. */
int tvs_vdec_gst_neu(tvs_vdec_gst_t *d);
/* Bisher gelieferte Bilder. */
long tvs_vdec_gst_bilder(const tvs_vdec_gst_t *d);
void tvs_vdec_gst_schliesse(tvs_vdec_gst_t *d);

#endif
