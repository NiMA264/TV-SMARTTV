# Hardware-Unterstützungsmatrix

Erzeugt aus `data/soc-familien.json` und `data/hardware-anforderungen.json`, nicht von Hand ändern.

**Unterstützbar für ein eigenständiges System: 0 von 8 Familien.**
Dafür muss jeder Baustein auf der Hardware erprobt sein. Quellcode allein genügt nicht.

## Systemstart

| SoC-Familie | Bootloader startet fremden Kernel ohne Umgehung eines Schutzes | Kernel mit SoC-, Takt-, Speicher- und Interrupttreibern | Flash- und RAM-Aufbau samt geschützter Bereiche bekannt | Rückweg, der ohne das neue System funktioniert |
| --- | --- | --- | --- | --- |
| MStar, Generation um 2013 (Edison) | unvollständig oder proprietär | Quellcode vorhanden, nicht erprobt | nicht belegt | nicht belegt |
| MediaTek MT53xx und MT588x | unvollständig oder proprietär | Quellcode vorhanden, nicht erprobt | nicht belegt | nicht belegt |
| LG LG1K (LG1312, LG1313, verwandt LG1314) | nicht belegt | nur Grundunterstützung | nicht belegt | nicht belegt |
| MStar MSD3xxx | nicht belegt | nicht belegt | nicht belegt | nicht belegt |
| Novatek NT725xx | nicht belegt | nicht belegt | nur beschrieben | nicht belegt |
| Realtek RTD28xx | nicht belegt | nicht belegt | nicht belegt | nicht belegt |
| Amlogic TV-Reihe (T9xx) | nicht belegt | nicht belegt | nicht belegt | nicht belegt |
| HiSilicon Hi37xx | nicht belegt | nicht belegt | nicht belegt | nicht belegt |

## TV-Oberfläche

| SoC-Familie | Framebuffer oder DRM/KMS | Panel-Timing, Versorgung und Hintergrundlicht |
| --- | --- | --- |
| MStar, Generation um 2013 (Edison) | nicht belegt | nicht belegt |
| MediaTek MT53xx und MT588x | unvollständig oder proprietär | nicht belegt |
| LG LG1K (LG1312, LG1313, verwandt LG1314) | nicht belegt | nicht belegt |
| MStar MSD3xxx | nicht belegt | nicht belegt |
| Novatek NT725xx | nicht belegt | nicht belegt |
| Realtek RTD28xx | nicht belegt | nicht belegt |
| Amlogic TV-Reihe (T9xx) | nicht belegt | nicht belegt |
| HiSilicon Hi37xx | nicht belegt | nicht belegt |

## Netzwerk

| SoC-Familie | Ethernet oder WLAN mit Treiber und Firmware |
| --- | --- |
| MStar, Generation um 2013 (Edison) | nicht belegt |
| MediaTek MT53xx und MT588x | nicht belegt |
| LG LG1K (LG1312, LG1313, verwandt LG1314) | nicht belegt |
| MStar MSD3xxx | nicht belegt |
| Novatek NT725xx | nicht belegt |
| Realtek RTD28xx | nicht belegt |
| Amlogic TV-Reihe (T9xx) | nicht belegt |
| HiSilicon Hi37xx | nicht belegt |

## Medienwiedergabe

| SoC-Familie | Videodecoder mit nutzbarer Schnittstelle | Audioausgang und Verstärker |
| --- | --- | --- |
| MStar, Generation um 2013 (Edison) | nicht belegt | nicht belegt |
| MediaTek MT53xx und MT588x | nicht belegt | nicht belegt |
| LG LG1K (LG1312, LG1313, verwandt LG1314) | nicht belegt | nicht belegt |
| MStar MSD3xxx | nicht belegt | nicht belegt |
| Novatek NT725xx | nicht belegt | nicht belegt |
| Realtek RTD28xx | nicht belegt | nicht belegt |
| Amlogic TV-Reihe (T9xx) | nicht belegt | nicht belegt |
| HiSilicon Hi37xx | nicht belegt | nicht belegt |

## Fernbedienung

| SoC-Familie | Infrarotempfänger als Eingabegerät | Standby-Controller, Aufwecken und Abschalten |
| --- | --- | --- |
| MStar, Generation um 2013 (Edison) | Quellcode vorhanden, nicht erprobt | nicht belegt |
| MediaTek MT53xx und MT588x | nicht belegt | nicht belegt |
| LG LG1K (LG1312, LG1313, verwandt LG1314) | nicht belegt | nicht belegt |
| MStar MSD3xxx | nicht belegt | nicht belegt |
| Novatek NT725xx | nicht belegt | nicht belegt |
| Realtek RTD28xx | nicht belegt | nicht belegt |
| Amlogic TV-Reihe (T9xx) | nicht belegt | nicht belegt |
| HiSilicon Hi37xx | nicht belegt | nicht belegt |

## Belege

| Familie | Baustein | Befund | Quelle |
| --- | --- | --- | --- |
| MStar, Generation um 2013 (Edison) | bootloader | MBoot-Quellen, die erste Stufe (sboot) nur als Binärdatei | https://github.com/Benjamin-Dobell/kogan-tv-gpl |
| MStar, Generation um 2013 (Edison) | kernel | Veröffentlichter Herstellerkernel, nicht gebaut | https://github.com/Benjamin-Dobell/kogan-tv-gpl |
| MStar, Generation um 2013 (Edison) | eingabe | Infrarottreiber im Kernelbaum (mdrv_ir.c), nicht gebaut | https://github.com/Benjamin-Dobell/kogan-tv-gpl |
| MediaTek MT53xx und MT588x | bootloader | U-Boot-Quellen, das Makefile ist als proprietär gekennzeichnet | https://github.com/unitedcolorsofg/vizio_oss |
| MediaTek MT53xx und MT588x | kernel | Linux 3.0 des Herstellers, nicht gebaut | https://github.com/unitedcolorsofg/vizio_oss |
| MediaTek MT53xx und MT588x | anzeige | DirectFB-Grafikteil ist proprietär | https://github.com/unitedcolorsofg/vizio_oss |
| LG LG1K (LG1312, LG1313, verwandt LG1314) | kernel | Devicetrees für Referenzboards von LG1312 und LG1313 im Linux-Baum. Ein inoffizieller Port für LG1314 ist unfertig | https://ratatoskr.run/linux-devicetree/2026/01/3362754/t |
| Novatek NT725xx | speicher | NAND 8 Gbit, SPI-Flash, DDR3 mit widersprüchlicher Größe (2 oder 4 Gbit) | https://www.manualslib.com/manual/3642289/Vestel-Mb211.html |

## Speicherbedarf

**Entwurfsziele dieses Projekts. Auf keiner TV-Hardware gemessen.**

| Profil | RAM MB | Flash MB | Grad | Grund |
| --- | --- | --- | --- | --- |
| Schlankes System mit nativer Oberfläche, ohne Browser | 128 | 128 | entwurf | Kernel, Basissystem, Oberfläche mit LVGL, Mediendienst. Zwei Systemplätze und Recovery im Flash. Decoderpuffer sind die größte Unbekannte. |
| System mit Web-Runtime | 768 | 1024 | entwurf | Browser-Engine, GLES 2 und Seitenpuffer. Für Cog empfehlen Digi-Dokumente Sparoptionen ab 1 GiB abwärts. |
