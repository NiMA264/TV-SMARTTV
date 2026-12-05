# RockPro64: Videodekodierung (H.264, VP8, VP9)

Stand 2026-12-01. **Keine Hardwarebeschleunigung gilt als bestanden, bevor sie am realen Board gemessen ist.**

**Umsetzung (0.9.1):** Weg A ist eingebaut.
- **Adapter:** eigener, herstellerneutraler Videoadapter `video=gstreamer-v4l2request` (`os/oberflaeche/hal/vdec_gst.c`). Die Kette ist `appsrc → Parser → v4l2sl*dec → videoconvertscale → appsink`.
- **Rückfall:** `software-ersatz` über FFmpeg bleibt erhalten.
- **Bau und Prüfung:** gebaut, warnungsfrei übersetzt und statisch geprüft. Lauf 9 und 10 sind bytegleich (`BL31-GSTREAMER.md`).
- **Offen:** **nicht** am Board gemessen. Ob die Elemente am RK3399 entstehen und dekodieren, zeigen RV1 bis RV4.

## 1. Was der Kernel 6.18.7 für RK3399 anbietet (lokal geprüft)

| Codec | Treiber | Art | Eingabeformat (V4L2) | Ausgabe |
|---|---|---|---|---|
| H.264 | `rkvdec` (`rockchip,rk3399-vdec`) | zustandslos | `H264_SLICE` (S264) | NV12 (8 Bit), NV15/NV16/NV20 |
| VP9 | `rkvdec` | zustandslos | `VP9_FRAME` (VP9F) | NV12 |
| VP8 | Hantro (`rockchip,rk3399-vpu`, `HANTRO_VP8_DECODER`) | zustandslos | `VP8_FRAME` (VP8F) | NV12 |
| MPEG-2 | Hantro (`HANTRO_MPEG2_DECODER`) | zustandslos | `MPEG2_SLICE` (MG2S) | NV12 |
| HEVC | – (rkvdec für RK3399 in 6.18.7 ohne HEVC) | – | – | nur Software |

**Kernel:**
- Alle Dekoder brauchen die **V4L2-Request-API** (in 6.18 ohne eigene Option: `mc-request.o` wird mit `CONFIG_MEDIA_CONTROLLER=y` gebaut; im BSP gesetzt und von `post-build.sh` geprüft) und das Mediengerät `/dev/mediaN`.
- Zustandsbehaftete Dekoder gibt es auf dem RK3399 nicht.

## 2. Userspace-Wege

| Weg | Stand | Lizenz | Codecs RK3399 | Herkunft und Download |
|---|---|---|---|---|
| **A: GStreamer `v4l2codecs`** (`v4l2slh264dec`, `v4l2slvp8dec`, `v4l2slvp9dec`, `v4l2slmpeg2dec`) | **in GStreamer enthalten** (gst-plugins-bad). Buildroot 2026.02.3 bietet 1.24.13 mit `BR2_PACKAGE_GST1_PLUGINS_BAD_PLUGIN_V4L2CODECS`. Die Elemente entstehen je nach erkannten Geräten | LGPL-2.0+ (Kern, base, bad) | H.264, VP8, VP9, MPEG-2 | gstreamer, gst-plugins-base, gst-plugins-bad 1.24.13; Prüfsummen in Buildroot (z. B. bad: `3cbe7d7c…`). **Nicht im lokalen Downloadordner** |
| **B: FFmpeg mit V4L2-Request-Patches** (Jonas Karlman, LibreELEC) | **nicht in FFmpeg enthalten**: `libavcodec/v4l2_request.c` fehlt im offiziellen Repository (geprüft 2026-11-30). Patchreihe v2 vom August 2024 für MPEG-2, H.264, HEVC; VP8 und VP9 nur in älteren LibreELEC-Ständen | LGPL-2.1+ wie FFmpeg; rechtlich geeignet | H.264, MPEG-2 (VP8/VP9 offen) | Patches als Download; Pflege durch uns |
| C: Software (FFmpeg 6.1.5) | vorhanden, Rückfall | LGPL-2.1+ | alle | – |

### Bewertung

| Kriterium | A: GStreamer | B: FFmpeg + Patches |
|---|---|---|
| In der Upstream-Software enthalten | **ja** | nein |
| H.264 / VP8 / VP9 auf RK3399 | ja / ja / ja | ja / offen / offen |
| Pflegeaufwand | gering (Buildroot-Paket) | hoch (eigene Patches gegen 6.1) |
| Einbau in TV-SMARTTV | **groß:** neuer Videoadapter `video=gstreamer` in der HAL, eigene Pipeline mit `appsink` zur Oberfläche, Ton über `alsasink` oder unsere Tonschnittstelle, Zeitbasis neu | **klein:** Die Wiedergabe nutzt schon FFmpeg; `hwaccel` statt eigenem Dekoder |
| Systemvoraussetzung | `v4l2codecs` braucht in Buildroot **udev** (libgudev); unser System hat keins | keine neue |
| Größe im Abbild | GStreamer-Kern, base, bad, glib: geschätzt 10–20 MB | +wenige hundert KB |
| Lizenz für den Release | LGPL, dynamisch gelinkt: unkritisch | LGPL: unkritisch |

**Empfehlung:**
- Als hardwarebeschleunigten Weg **A (GStreamer `v4l2codecs`)**: Er ist upstream, deckt H.264, VP8 und VP9 ab und braucht keine eigenen Patches.
- Umsetzung als **zweiter, herstellerneutraler Videoadapter** `video=gstreamer` neben `ffmpeg-software`. Der bisherige Adapter bleibt Rückfall.
- Voraussetzungen: udev (eudev) im System und der Download der GStreamer-Pakete. Beides braucht deine Freigabe.
- B nur, wenn der Umbau auf GStreamer zu groß wird; dann zuerst H.264.

## 3. Vorbereitet (offline)

- `tvs-vdec-pruefung` erkennt jetzt zustandslose Dekoder samt Request-API (`V4L2_BUF_CAP_SUPPORTS_REQUESTS`) und nennt den passenden Weg (`pfad`).
- Die Ende-zu-Ende-Stufe 2 prüft weiterhin nur zustandsbehaftete Dekoder über FFmpeg.
- Für RK3399 meldet Stufe 2 `nur_zustandslos_request_pfad_nicht_eingebaut`, bis Weg A oder B eingebaut ist.

## 4. Abnahme auf dem Board (noch offen)

| Nr. | Prüfung | Bestanden, wenn |
|---|---|---|
| RV1 | `tvs-vdec-pruefung` | zwei Geräte (rkvdec, hantro) mit `zustandslos 1`, `request_api 1`, `v4l2_request 1` |
| RV2 | Software-Grundwert | H.264 1080p30, VP9 1080p30, VP8 720p in Software: Bildrate, verworfene Bilder, CPU-Last gemessen |
| RV3 | Hardware mit Weg A (nach Freigabe und Einbau) | gleiche Dateien über `v4l2slh264dec`, `v4l2slvp8dec`, `v4l2slvp9dec`: 10 min ohne verworfene Bilder, Ausgabe gegen Software verglichen (PSNR mindestens 40 dB), CPU-Last deutlich unter RV2 |
| RV4 | Rückfall | nicht unterstützter Codec (HEVC) läuft in Software weiter |

Quellen: GStreamer-Doku `v4l2codecs` (https://gstreamer.freedesktop.org/documentation/v4l2codecs/index.html), FFmpeg-Patchreihe (https://ffmpeg.org/pipermail/ffmpeg-devel/2024-August/332034.html), Kernelquellen 6.18.7 (`../nachweise/rockpro64-quellpruefung.txt`).
