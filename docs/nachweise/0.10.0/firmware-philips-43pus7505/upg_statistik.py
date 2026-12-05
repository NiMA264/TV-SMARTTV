"""Statistische Einordnung des Inhalts von autorun.upg (nur lesend, ohne Entpacken, ohne Entschluesselung).
Unterscheidet so weit moeglich: Verschluesselung (gleichverteilte Bytes, Chi-Quadrat im Erwartungsbereich) gegenueber
Kompression (bekannte Kopfkennungen, oft messbare Abweichung von der Gleichverteilung) und sucht nach einem
abgesetzten Block am Ende (moeglicher Signatur- oder Pruefblock).
Aufruf: python -I upg_statistik.py ARCHIV.zip"""
import math
import sys
import zipfile

BLOCK = 1 << 20
chi = []
seriell = []
gesamt = [0] * 256
ende = b''
with zipfile.ZipFile(sys.argv[1]) as z, z.open('autorun.upg') as f:
    f.read(512)                                  # Klartextkopf auslassen
    while True:
        b = f.read(BLOCK)
        if not b:
            break
        h = [0] * 256
        for x in b:
            h[x] += 1
        for i in range(256):
            gesamt[i] += h[i]
        e = len(b) / 256
        chi.append(sum((c - e) ** 2 / e for c in h))
        # serielle Korrelation benachbarter Bytes (Stichprobe 64 KiB)
        s = b[:65536]
        n = len(s) - 1
        if n > 0:
            mx = sum(s) / len(s)
            num = sum((s[i] - mx) * (s[i + 1] - mx) for i in range(n))
            den = sum((x - mx) ** 2 for x in s)
            seriell.append(num / den if den else 0)
        ende = (ende + b)[-65536:]
n = sum(gesamt)
e = n / 256
chi_ges = sum((c - e) ** 2 / e for c in gesamt)
# Chi-Quadrat mit 255 Freiheitsgraden: Erwartung 255, Standardabweichung ~22,6; 99-%-Bereich etwa 198..320
im_bereich = sum(1 for c in chi if 198 <= c <= 320)
print(f'Bytes ab Versatz 512: {n}')
print(f'Chi-Quadrat gesamt: {chi_ges:.1f} (Gleichverteilung erwartet ~255, 99-%-Bereich ~198..320)')
print(f'Chi-Quadrat je MiB: min {min(chi):.1f}, median {sorted(chi)[len(chi) // 2]:.1f}, max {max(chi):.1f}; {im_bereich}/{len(chi)} Bloecke im 99-%-Bereich')
print(f'Serielle Korrelation je MiB (Stichprobe): min {min(seriell):.4f}, max {max(seriell):.4f} (Zufall ~0)')
# Ende der Datei: Entropie in 256-Byte-Fenstern und Nullfuellung
def ent(b):
    h = [0] * 256
    for x in b:
        h[x] += 1
    return -sum(c / len(b) * math.log2(c / len(b)) for c in h if c)
print('Letzte 4 KiB (Entropie je 256 Bytes):', ' '.join(f'{ent(ende[i:i + 256]):.1f}' for i in range(len(ende) - 4096, len(ende), 256)))
print('Letzte 64 Bytes:', ende[-64:].hex())
print(f'Laenge ab 512 durch 16 teilbar: {n % 16 == 0}, Rest {n % 16}; durch 4096 teilbar: {n % 4096 == 0}')
