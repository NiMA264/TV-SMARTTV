#!/usr/bin/env python3
"""Erzeugt die Testmedien des Legacy-Systems ohne fremde Dateien: ein PNG, ein WAV und eine Datei ohne Format.
Kodierte Bild- und Tondateien erzeugt erzeuge-av.sh mit FFmpeg.

Gleiche Eingaben ergeben gleiche Bytes. Aufruf: python3 erzeuge.py ZIELORDNER
"""
import math
import os
import struct
import sys
import zlib

ziel = sys.argv[1]
os.makedirs(ziel, exist_ok=True)


def png(pfad, breite, hoehe, pixel):
    def block(art, daten):
        return struct.pack(">I", len(daten)) + art + daten + struct.pack(">I", zlib.crc32(art + daten) & 0xFFFFFFFF)
    zeilen = bytearray()
    for y in range(hoehe):
        zeilen.append(0)
        for x in range(breite):
            zeilen.extend(pixel(x, y))
    daten = (b"\x89PNG\r\n\x1a\n" + block(b"IHDR", struct.pack(">IIBBBBB", breite, hoehe, 8, 2, 0, 0, 0))
             + block(b"IDAT", zlib.compress(bytes(zeilen), 9)) + block(b"IEND", b""))
    with open(pfad, "wb") as f:
        f.write(daten)


# Testbild 640x360: acht Farbbalken oben, Graustufen unten, weisser Rahmen.
BALKEN = [(255, 255, 255), (255, 255, 0), (0, 255, 255), (0, 255, 0), (255, 0, 255), (255, 0, 0), (0, 0, 255), (16, 24, 32)]


def testbild(x, y):
    if x < 4 or y < 4 or x >= 636 or y >= 356:
        return (255, 255, 255)
    if y < 240:
        return BALKEN[x * 8 // 640]
    g = x * 255 // 639
    return (g, g, g)


png(os.path.join(ziel, "testbild.png"), 640, 360, testbild)

# Testton: 3 s, 48 kHz, Stereo, 16 Bit. Tonfolge 440, 660, 880 Hz mit weichen Uebergaengen.
RATE, DAUER = 48000, 3.0
proben = bytearray()
n = int(RATE * DAUER)
for i in range(n):
    t = i / RATE
    frequenz = (440, 660, 880)[min(int(t), 2)]
    huelle = min(1.0, (t % 1.0) * 50, (1.0 - (t % 1.0)) * 50)
    wert = int(0.5 * 32767 * huelle * math.sin(2 * math.pi * frequenz * t))
    proben += struct.pack("<hh", wert, wert)
wav = (b"RIFF" + struct.pack("<I", 36 + len(proben)) + b"WAVE"
       + b"fmt " + struct.pack("<IHHIIHH", 16, 1, 2, RATE, RATE * 4, 4, 16)
       + b"data" + struct.pack("<I", len(proben)) + proben)
with open(os.path.join(ziel, "testton.wav"), "wb") as f:
    f.write(wav)

# Unbekanntes Format: 64 KiB Pseudozufall (fester Startwert), Endung .mp4, ohne gueltigen Dateikopf.
zustand = 0x2545F491
daten = bytearray()
for i in range(65536):
    zustand = (zustand * 1103515245 + 12345) & 0x7FFFFFFF
    daten.append((zustand >> 16) & 0xFF)
daten[0:8] = b"TVS-KEIN"
with open(os.path.join(ziel, "unbekannt.mp4"), "wb") as f:
    f.write(bytes(daten))
print("Testmedien in", ziel)
