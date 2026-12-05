"""Nur lesend: gibt aus einem PDF die Abschnitte zu Softwareupdate und die Zeilen zu SoC, Speicher und Tuner aus.
Aufruf: python -I pdf_abschnitt.py DATEI.pdf"""
import re
import sys
import zlib

daten = open(sys.argv[1], 'rb').read()
texte = []
for m in re.finditer(rb'stream\r?\n', daten):
    start = m.end()
    ende = daten.find(b'endstream', start)
    try:
        inhalt = zlib.decompressobj().decompress(daten[start:ende])
    except Exception:
        continue
    if b'Tj' not in inhalt and b'TJ' not in inhalt:
        continue
    zeile = []
    for t in re.finditer(rb'\[(.*?)\]\s*TJ|\((.*?)(?<!\\)\)\s*Tj|(T\*|Td|TD|Tm|ET)', inhalt, re.S):
        if t.group(3):
            if zeile:
                texte.append(''.join(zeile)); zeile = []
            continue
        teil = t.group(1) if t.group(1) is not None else t.group(2)
        if t.group(1) is not None:
            teil = b''.join(re.findall(rb'\((.*?)(?<!\\)\)', teil, re.S))
        zeile.append(teil.replace(b'\\(', b'(').replace(b'\\)', b')').decode('latin-1', 'replace'))
    if zeile:
        texte.append(''.join(zeile))
texte = [re.sub(r'\s+', ' ', t).strip() for t in texte if t.strip() and not re.fullmatch(r'[.\s\d]*', t)]
voll = ' '.join(texte)
print(f'### {sys.argv[1].split("/")[-1]} ({len(texte)} Zeilen)')
# 1) Abschnitt(e) Software Update: Text ab der Ueberschrift (nicht im Inhaltsverzeichnis), 1500 Zeichen
for m in re.finditer(r'(software update|software upgrade|sw update|update procedure)', voll, re.I):
    stueck = voll[m.start():m.start() + 1500]
    if re.search(r'\.\.\.\.', stueck[:80]):
        continue
    print('\n--- Update-Abschnitt:', stueck)
# 2) Kennzeilen
print('\n--- Kennzeilen:')
for k in ['driven by', 'MSD', 'MT58', 'MT55', 'NT7', 'DDR3 SDRAM', 'DDR2', 'NAND', 'eMMC', 'SERIAL FLASH', 'Flash Memory', 'Tuner:', 'TUNER(',
          'Demodulator', 'secur', 'signat', 'encrypt', 'checksum', 'recover', 'MBoot', 'mboot', 'Ethernet', 'WLAN', 'Wi-Fi', 'CEC']:
    for m in list(re.finditer(re.escape(k), voll, re.I))[:3]:
        print(f'[{k}] …{voll[max(0, m.start() - 80):m.start() + 160]}…')
