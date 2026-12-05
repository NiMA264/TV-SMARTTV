/* Gegenprobe der DVB-Untertitel aus den Testdaten mit dem dvbsub-Dekoder von FFmpeg (fremder Leser).
 * Aufruf: dvbsub_pruefung TRANSPONDER.ts   Ausgabe je Anzeigesatz; Exitcode 0 nur, wenn jeder Satz ein Rechteck
 * 400x48 ergibt. Uebersetzt mit der Toolchain des Zielsystems (empfang_test.sh), laeuft ueber dessen Lader. */
#include <stdio.h>
#include <stdlib.h>
#include <libavcodec/avcodec.h>
#include <libavformat/avformat.h>

int main(int argc, char **argv)
{
    AVFormatContext *f = NULL;
    if(argc != 2 || avformat_open_input(&f, argv[1], NULL, NULL) < 0 || avformat_find_stream_info(f, NULL) < 0) return 2;
    int si = -1;
    for(unsigned i = 0; i < f->nb_streams; i++) if(f->streams[i]->codecpar->codec_id == AV_CODEC_ID_DVB_SUBTITLE) si = (int)i;
    if(si < 0) { puts("keine DVB-Untertitelspur"); return 1; }
    const AVCodec *c = avcodec_find_decoder(AV_CODEC_ID_DVB_SUBTITLE);
    AVCodecContext *d = avcodec_alloc_context3(c);
    avcodec_parameters_to_context(d, f->streams[si]->codecpar);
    if(avcodec_open2(d, c, NULL) < 0) return 2;
    AVPacket *p = av_packet_alloc();
    int saetze = 0, gut = 0;
    while(av_read_frame(f, p) >= 0) {
        if(p->stream_index == si) {
            AVSubtitle s;
            int got = 0, r = avcodec_decode_subtitle2(d, &s, &got, p);
            saetze++;
            printf("Anzeigesatz %d: %d von %d Bytes gelesen, Ausgabe %d", saetze, r, p->size, got);
            if(got) {
                for(unsigned k = 0; k < s.num_rects; k++) printf(" [%d,%d %dx%d]", s.rects[k]->x, s.rects[k]->y, s.rects[k]->w, s.rects[k]->h);
                if(getenv("TVS_ZEILEN") && s.num_rects) {
                    /* Je Zeile: Anzahl deckender Pixel und Farbe der Mitte (ARGB aus der Palette) */
                    AVSubtitleRect *r = s.rects[0];
                    const uint32_t *pal = (const uint32_t *)r->data[1];
                    for(int y = 0; y < r->h; y += 6) {
                        int deckend = 0;
                        for(int x = 0; x < r->w; x++) deckend += (pal[r->data[0][y * r->linesize[0] + x]] >> 24) > 0;
                        printf("\n    Zeile %2d: %3d deckend, Mitte %08x", y, deckend, pal[r->data[0][y * r->linesize[0] + r->w / 2]]);
                    }
                }
                /* Erwartet: Bereich 402x48, Objekt 400x48: weisser Balken mit schwarzem Rand, deckend */
                if(s.num_rects == 1 && s.rects[0]->w == 402 && s.rects[0]->h == 48 && r == p->size) {
                    AVSubtitleRect *b = s.rects[0];
                    const uint32_t *pal = (const uint32_t *)b->data[1];
                    uint32_t mitte = pal[b->data[0][24 * b->linesize[0] + 200]], rand = pal[b->data[0][24 * b->linesize[0] + 1]];
                    uint32_t oben = pal[b->data[0][0 * b->linesize[0] + 200]], unten = pal[b->data[0][47 * b->linesize[0] + 200]];
                    int weiss = (mitte >> 24) == 0xff && ((mitte >> 16) & 0xff) > 200;
                    int schwarz = (rand >> 24) == 0xff && ((rand >> 16) & 0xff) < 40 && (oben >> 24) == 0xff && (unten >> 24) == 0xff;
                    if(weiss && schwarz) gut++;
                    else printf(" Inhalt falsch: Mitte %08x Rand %08x oben %08x unten %08x", mitte, rand, oben, unten);
                }
                avsubtitle_free(&s);
            }
            printf("\n");
        }
        av_packet_unref(p);
    }
    return saetze > 0 && gut == saetze ? 0 : 1;
}
