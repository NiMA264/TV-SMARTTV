# ODROID-C4: Nachweis der Videodekoder-Schnittstelle

**Ergebnis:** Statisch ist nachgewiesen, dass Kernel, Devicetree und FFmpeg des C4-Baus zueinander passen. Der Laufzeitnachweis fehlt noch, weil es ohne Hardware nicht anders geht. Er ist mit `tvs-vdec-pruefung` vorbereitet: Tests V1–V3 im Hardwaretestplan.

Aus dem Vorhandensein von `h264_v4l2m2m` allein folgt nichts. Deshalb sind unten beide Seiten gegeneinander geprüft.

## 1. Befund vorab: Die Wiedergabe nutzte bisher nie Hardware

`video_ffmpeg.c` öffnete den Dekoder mit `avcodec_find_decoder()` und bekam damit immer den Software-Dekoder, auch wenn ein V4L2-Dekoder vorhanden war.

**Geändert (herstellerneutral):**
- Mit `video.dekoder=v4l2m2m` im Profil versucht die Wiedergabe zuerst `<codec>_v4l2m2m` und fällt sonst auf Software zurück.
- Das Ereignis `medien_oeffnen` meldet, welcher Dekoder läuft: `software`, `v4l2m2m` oder `software-ersatz`.
- Nur das C4-Profil setzt den Schalter, die Emulatorprofile bleiben bei Software.

## 2. Gegenüberstellung (Quellen und Bau `/opt/tvsmart/bau-0.9.1-c4`)

| Anforderung von FFmpeg 6.1.5 (`libavcodec/v4l2_*`) | Amlogic-Treiber `staging/media/meson/vdec` (Kernel 6.18.7) | passt |
|---|---|---|
| Gerät mit `V4L2_CAP_VIDEO_M2M` oder `_M2M_MPLANE` (`v4l2_m2m.c:44/56`) | `device_caps = V4L2_CAP_VIDEO_M2M_MPLANE \| V4L2_CAP_STREAMING` (`vdec.c:1083`) | ja |
| **zustandsbehaftete** Eingabeformate (H264, VP90, MPG2) | Eingabe H264, VP9, MPEG1, MPEG2 (`vdec_platform.c`, SM1). Zustandslose Formate (S264 …) bietet der Treiber nicht an | ja |
| Ausgabe NV12/NV12M oder YUV420/YUV420M (`v4l2_fmt.c:65/71`) | NV12M, YUV420M | ja |
| Ereignis `V4L2_EVENT_SOURCE_CHANGE` (`v4l2_m2m_dec.c:115`) | `vdec_subscribe_event`: SOURCE_CHANGE, EOS | ja |
| Dekoderbefehl `V4L2_DEC_CMD_STOP` (`v4l2_context.c:232`) | `vidioc_try_decoder_cmd`, `vdec_decoder_cmd` (STOP, START) | ja |
| Bitstrom H.264 im Annex-B-Format | FFmpeg setzt den Filter `h264_mp4toannexb` ein, der im Bau vorhanden ist | ja |

Dazu der Bau:

| Punkt | Nachweis (`nachweise/videodekoder.txt`) |
|---|---|
| Treiber fest im Kernel | `CONFIG_VIDEO_MESON_VDEC=y`, `MESON_CANVAS=y`, `V4L2_MEM2MEM_DEV=y`, `VIDEOBUF2_DMA_CONTIG=y` |
| Knoten im Devicetree des Systems | `video-decoder@ff620000`, `compatible = "amlogic,sm1-vdec"`, nicht abgeschaltet. Der Treiber kennt `amlogic,sm1-vdec` |
| FFmpeg des C4-Baus | `CONFIG_V4L2_M2M 1`; Dekoder `h264/hevc/vp9/vp8/mpeg2/mpeg4_v4l2m2m`; `MPEG2VIDEO_ENCODER` für den Selbsttest |
| Programme im System | `tvs-oberflaeche` (mit V4L2-M2M-Pfad), `tvs-vdec-pruefung` (18.120 B) |

## 3. Was damit noch nicht bewiesen ist

| Punkt | Folge |
|---|---|
| Der Treiber ist in **staging**. Seine `TODO` nennt fehlenden dynamischen Auflösungswechsel bei MPEG-1/2 | Für MPEG-2 kann das Zusammenspiel mit FFmpeg scheitern. Der Selbsttest V2 zeigt es; dann ist V3 (H.264) der maßgebliche Nachweis |
| **HEVC:** Der Treiber bietet für SM1 kein HEVC an, obwohl es `hevc_v4l2m2m` gibt | HEVC läuft in Software (`software-ersatz`), die Leistung wird gemessen |
| Bildausgabe | Die Hardware liefert NV12. Die Wiedergabe wandelt mit swscale in der CPU nach BGRA. Ohne DMA-BUF-Weitergabe an DRM kostet 1080p CPU-Zeit; gemessen wird das in V5 |
| Laufzeit | `tvs-vdec-pruefung` ließ sich hier nicht ausführen (kein `qemu-user` in der Bau-Distribution, kein Gerät) |

## 4. Das Prüfprogramm `tvs-vdec-pruefung`

Es ist herstellerneutral und prüft jede `/dev/video*`.

**Stufe 1 (Schnittstelle):** Je Gerät ermittelt es:
- `VIDIOC_QUERYCAP`;
- die Ein- und Ausgabeformate;
- ob es sich um einen zustandsbehafteten oder zustandslosen Dekoder handelt;
- `VIDIOC_TRY_DECODER_CMD(STOP)`;
- `VIDIOC_SUBSCRIBE_EVENT(SOURCE_CHANGE)`.

Das Ergebnis ist `ffmpeg_v4l2m2m` mit 0 oder 1.

**Stufe 2 (Ende zu Ende):** Es dekodiert dieselbe Spur mit Hardware (`*_v4l2m2m`) und mit Software und vergleicht jedes Bild (PSNR der Helligkeit, mindestens 40 dB, gleiche Bildzahl):
- Ohne Datei kodiert es eine MPEG-2-Testsequenz selbst in Software.
- Mit `--datei` nimmt es die Bildspur einer echten Datei (H.264, VP9).

Ausgabe: Zeilen `TVS:vdec {...}` und `TVS:vdec_ergebnis {...}`.
