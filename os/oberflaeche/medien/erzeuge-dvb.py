#!/usr/bin/env python3
"""Reproduzierbare DVB-Testdaten fuer die simulierte Empfangsanlage von TV-SMARTTV.

Erzeugt je Transponder eine MPEG-TS-Datei mit PAT, PMT, SDT, NIT, EIT (jetzt/danach und Zeitplan) und TDT sowie
anlage.conf (Beschreibung der Testanlage fuer tuner_sim.c) und pruefsummen.txt. Ohne Zufall, ohne Uhrzeit des
Rechners: zwei Laeufe ergeben bytegleiche Dateien.

Absichtlich unabhaengig vom C-Leser geschrieben (ETSI EN 300 468, ISO/IEC 13818-1), damit beide sich gegenseitig
pruefen. Netze, Namen und Frequenzen sind frei erfunden und gehoeren keinem echten Anbieter.

Aufruf: python3 -I erzeuge-dvb.py ZIELORDNER [--av ORDNER]   (ORDNER: Ausgabe von erzeuge-dvb-av.sh; ohne nur SI)
"""
import hashlib
import os
import sys
from datetime import datetime, timezone

BASIS = int(datetime(2026, 12, 1, 18, 0, 0, tzinfo=timezone.utc).timestamp())   # Beginn "jetzt"-Sendung
TDT_ZEIT = BASIS + 20 * 60                                                      # Uhrzeit im Datenstrom

# ---------- Grundbausteine ----------
def crc32_mpeg(daten):
    c = 0xFFFFFFFF
    for b in daten:
        c ^= b << 24
        for _ in range(8):
            c = ((c << 1) ^ 0x04C11DB7) if c & 0x80000000 else (c << 1)
            c &= 0xFFFFFFFF
    return c


def bcd(zahl, ziffern):
    s = str(zahl).rjust(ziffern, '0')
    assert len(s) == ziffern
    if ziffern % 2:
        s += '0'
    return bytes(int(s[i]) << 4 | int(s[i + 1]) for i in range(0, len(s), 2))


def zeit_mjd(unix):
    tage, rest = divmod(unix, 86400)
    mjd = tage + 40587
    h, rest = divmod(rest, 3600)
    m, s = divmod(rest, 60)
    return bytes([mjd >> 8, mjd & 0xFF]) + bcd(h, 2) + bcd(m, 2) + bcd(s, 2)


def dauer_bcd(sekunden):
    h, rest = divmod(sekunden, 3600)
    m, s = divmod(rest, 60)
    return bcd(h, 2) + bcd(m, 2) + bcd(s, 2)


# ISO/IEC 6937: Umlaute als Akzent 0xC8 + Grundbuchstabe, Akut 0xC2, Tilde 0xC4, sz 0xFB (EN 300 468 Tabelle 00)
ISO6937 = {'ä': b'\xc8a', 'ö': b'\xc8o', 'ü': b'\xc8u', 'Ä': b'\xc8A', 'Ö': b'\xc8O', 'Ü': b'\xc8U',
           'ß': b'\xfb', 'é': b'\xc2e', 'è': b'\xc1e', 'ñ': b'\xc4n', '°': b'\xb0'}


def text(s, art='6937'):
    if art == 'utf8':
        return b'\x15' + s.encode('utf-8')
    if art == 'latin1':
        return b'\x10\x00\x01' + s.encode('latin-1')
    aus = b''
    for z in s:
        if z in ISO6937:
            aus += ISO6937[z]
        else:
            o = ord(z)
            assert 0x20 <= o < 0x7F, z
            aus += bytes([o])
    return aus


def desk(tag, rumpf):
    assert len(rumpf) < 256
    return bytes([tag, len(rumpf)]) + rumpf


def sektion(tid, ext, nutz, version=3, nr=0, letzte=0, psi=False):
    """Lange Sektion mit CRC. psi=True: PAT/PMT (private_indicator 0), sonst SI (reserved_future_use 1)."""
    laenge = 5 + len(nutz) + 4
    assert laenge <= (1021 if psi else 4093)
    kopf = bytes([tid, 0x80 | (0x00 if psi else 0x40) | 0x30 | (laenge >> 8), laenge & 0xFF,
                  ext >> 8, ext & 0xFF, 0xC0 | (version << 1) | 1, nr, letzte])
    roh = kopf + nutz
    return roh + crc32_mpeg(roh).to_bytes(4, 'big')


def tdt(unix):
    return bytes([0x70, 0x70, 0x05]) + zeit_mjd(unix)


# ---------- Pakete ----------
class Strom:
    def __init__(self):
        self.zaehler = {}
        self.pakete = []

    def paket(self, pid, pusi, nutz):
        cc = self.zaehler.get(pid, 0)
        self.zaehler[pid] = (cc + 1) & 0x0F
        assert len(nutz) == 184
        self.pakete.append(bytes([0x47, (0x40 if pusi else 0) | (pid >> 8), pid & 0xFF, 0x10 | cc]) + nutz)

    def einzeln(self, pid, sek):
        """Jede Sektion beginnt in einem eigenen Paket (pointer_field 0), Rest mit 0xFF gefuellt."""
        daten = b'\x00' + sek
        for i in range(0, len(daten), 184):
            teil = daten[i:i + 184]
            self.paket(pid, i == 0, teil + b'\xff' * (184 - len(teil)))

    def fortlaufend(self, pid, sektionen):
        """Sektionen dicht hintereinander: neue Sektionen beginnen mitten im Paket (pointer_field > 0)."""
        daten = b''.join(sektionen)
        anfaenge = []
        p = 0
        for s in sektionen:
            anfaenge.append(p)
            p += len(s)
        pos = 0
        while pos < len(daten):
            start = next((a for a in anfaenge if pos <= a < pos + 183), None)
            if start is not None:
                teil = daten[pos:pos + 183]
                nutz = bytes([start - pos]) + teil
                self.paket(pid, True, nutz + b'\xff' * (184 - len(nutz)))
                pos += len(teil)
            elif any(a == pos + 183 for a in anfaenge):
                # Sektion endet genau 1 Byte vor Paketende: Fuellbyte, naechste beginnt im neuen Paket
                teil = daten[pos:pos + 183]
                self.paket(pid, False, teil + b'\xff')
                pos += len(teil)
            else:
                teil = daten[pos:pos + 184]
                self.paket(pid, False, teil + b'\xff' * (184 - len(teil)))
                pos += len(teil)

    def fuellung(self, anzahl):
        for _ in range(anzahl):
            self.pakete.append(bytes([0x47, 0x1F, 0xFF, 0x10]) + b'\xff' * 184)

    def daten(self):
        return b''.join(self.pakete)


# ---------- Testnetze (frei erfunden) ----------
def dienst(sid, name, typ, video=None, ton=(), ut=(), ca=0, lcn=0, namensart='6937'):
    return dict(sid=sid, name=name, typ=typ, video=video, ton=list(ton), ut=list(ut), ca=ca, lcn=lcn, namensart=namensart)


SAT_A = dict(onid=0xFF01, name='TVS Testsatellit A', transponder=[
    dict(tsid=0x0101, system='dvbs2', f=11494000, pol='H', sr=22000000, mod='8psk', eingang=0, signal=82, snr=128, dienste=[
        dienst(0x1001, 'TVS Eins HD', 0x11, ('mpeg2', 0x101), [(0x102, 'deu', 'mpeg'), (0x103, 'eng', 'ac3')], [(0x104, 'deu', 'dvbsub')]),
        dienst(0x1002, 'TVS Zwei', 0x01, ('mpeg2', 0x111), [(0x112, 'deu', 'mpeg')]),
        dienst(0x1003, 'TVS Radio Klassik', 0x02, None, [(0x121, 'deu', 'mpeg')]),
        dienst(0x1004, 'TVS Datendienst', 0x0C, None, []),
    ]),
    dict(tsid=0x0102, system='dvbs', f=10729000, pol='V', sr=22000000, mod='qpsk', eingang=0, signal=74, snr=104, dienste=[
        dienst(0x1011, 'TVS Nachrichten', 0x01, ('mpeg2', 0x201), [(0x202, 'deu', 'mpeg')]),
        dienst(0x1012, 'TVS Musikradio', 0x0A, None, [(0x211, 'deu', 'aac')]),
        dienst(0x1013, 'TVS Pay', 0x01, ('mpeg2', 0x221), [(0x222, 'deu', 'mpeg')], ca=1),
    ]),
    dict(tsid=0x0103, system='dvbs', f=12188000, pol='H', sr=27500000, mod='qpsk', eingang=0, signal=69, snr=96, dienste=[
        dienst(0x1021, 'Grüße aus Köln', 0x01, ('mpeg2', 0x301), [(0x302, 'deu', 'mpeg')], [(0x303, 'deu', 'teletext')]),
        dienst(0x1022, 'Café Ñandú', 0x1F, ('hevc', 0x311), [(0x312, 'spa', 'eac3')], namensart='utf8'),
        dienst(0x1023, 'Radio Österreich-Test', 0x02, None, [(0x321, 'deu', 'mpeg')], namensart='latin1'),
    ]),
])
SAT_B = dict(onid=0xFF02, name='TVS Testsatellit B', transponder=[
    dict(tsid=0x0201, system='dvbs2', f=11700000, pol='V', sr=27500000, mod='qpsk', eingang=1, signal=77, snr=110, dienste=[
        dienst(0x2001, 'TVS B Eins', 0x19, ('h264', 0x401), [(0x402, 'deu', 'aac')]),
        dienst(0x2002, 'TVS B Radio', 0x02, None, [(0x411, 'deu', 'mpeg')]),
    ]),
    dict(tsid=0x0202, system='dvbs', f=10950000, pol='H', sr=22000000, mod='qpsk', eingang=1, signal=71, snr=99, dienste=[
        dienst(0x2011, 'TVS B Sport', 0x01, ('mpeg2', 0x501), [(0x502, 'deu', 'mpeg'), (0x503, 'eng', 'mpeg')]),
    ]),
])
KABEL = dict(onid=0xFF10, name='TVS Testkabel', transponder=[
    dict(tsid=0x1001, system='dvbc', f=330000, sr=6900000, mod='qam256', signal=88, snr=360, dienste=[
        dienst(0x3001, 'TVS Kabel 1', 0x19, ('h264', 0x101), [(0x102, 'deu', 'ac3')], [(0x103, 'deu', 'dvbsub')]),
        dienst(0x3002, 'TVS Kabel 2', 0x01, ('mpeg2', 0x111), [(0x112, 'deu', 'mpeg')]),
    ]),
    dict(tsid=0x1002, system='dvbc', f=346000, sr=6900000, mod='qam64', signal=85, snr=310, dienste=[
        dienst(0x3011, 'TVS Kabel 3', 0x01, ('mpeg2', 0x201), [(0x202, 'deu', 'mpeg')]),
        dienst(0x3012, 'TVS Kabel Radio', 0x02, None, [(0x211, 'deu', 'mpeg')]),
    ]),
    dict(tsid=0x1003, system='dvbc', f=602000, sr=6875000, mod='qam256', signal=80, snr=330, dienste=[
        dienst(0x3021, 'TVS Kabel 4', 0x19, ('h264', 0x301), [(0x302, 'deu', 'aac')]),
    ]),
])
ANTENNE = dict(onid=0xFF20, name='TVS Testantenne', transponder=[
    dict(tsid=0x2001, system='dvbt2', f=474000, bb=8000000, plp=0, signal=72, snr=245, dienste=[
        dienst(0x4001, 'TVS Antenne Eins HD', 0x1F, ('hevc', 0x101), [(0x102, 'deu', 'eac3'), (0x103, 'deu', 'aac')], [(0x104, 'deu', 'dvbsub')], lcn=1),
        dienst(0x4002, 'TVS Antenne Zwei HD', 0x1F, ('hevc', 0x111), [(0x112, 'deu', 'eac3')], lcn=2),
        dienst(0x4003, 'TVS Antenne Radio', 0x0A, None, [(0x121, 'deu', 'aac')], lcn=101),
    ]),
    dict(tsid=0x2002, system='dvbt2', f=538000, bb=8000000, plp=0, signal=58, snr=198, dienste=[
        dienst(0x4011, 'TVS Regional HD', 0x1F, ('hevc', 0x201), [(0x202, 'deu', 'eac3')], lcn=3),
        dienst(0x4012, 'TVS Antenne Kinder HD', 0x1F, ('hevc', 0x211), [(0x212, 'deu', 'eac3')], lcn=4),
    ]),
    dict(tsid=0x2003, system='dvbt', f=177500, bb=7000000, plp=-1, signal=61, snr=180, dienste=[
        dienst(0x4021, 'TVS VHF Test', 0x01, ('mpeg2', 0x301), [(0x302, 'deu', 'mpeg')], lcn=5),
    ]),
])
# Sonderfaelle ohne Netzeintrag
SCHWACH = dict(system='dvbt2', f=690000, bb=8000000, plp=0, signal=15, snr=31)     # rastet nicht ein
DEFEKT = dict(onid=0xFF10, tsid=0x10FF, system='dvbc', f=450000, sr=6900000, mod='qam256', signal=83, snr=300,
              dienste=[dienst(0x30FF, 'TVS Defekt', 0x01, ('mpeg2', 0x101), [(0x102, 'deu', 'mpeg')])])

MOD_KABEL = {'qam16': 1, 'qam32': 2, 'qam64': 3, 'qam128': 4, 'qam256': 5}
MOD_SAT = {'qpsk': 1, '8psk': 2}


def lieferdeskriptor(tp):
    s = tp['system']
    if s in ('dvbs', 'dvbs2'):
        pol = 'HVLR'.index(tp['pol'])
        b6 = (1 << 7) | (pol << 5) | ((1 if s == 'dvbs2' else 0) << 2) | MOD_SAT[tp['mod']]   # Ost, roll-off 0
        rumpf = bcd(tp['f'] // 10, 8) + bcd(192, 4) + bytes([b6])
        sr = bcd(tp['sr'] // 100, 7)                    # 7 Ziffern, danach FEC (4 Bit) = 0 (nicht definiert)
        rumpf += sr[:3] + bytes([sr[3] & 0xF0])
        return desk(0x43, rumpf)
    if s == 'dvbc':
        rumpf = bcd(tp['f'] * 10, 8) + bytes([0xFF, 0xF0 | 2, MOD_KABEL[tp['mod']]])
        sr = bcd(tp['sr'] // 100, 7)
        rumpf += sr[:3] + bytes([sr[3] & 0xF0])
        return desk(0x44, rumpf)
    if s == 'dvbt':
        bb = {8000000: 0, 7000000: 1, 6000000: 2, 5000000: 3}[tp['bb']]
        rumpf = (tp['f'] * 100).to_bytes(4, 'big') + bytes([bb << 5 | 0x1F, 0x00, 0x00, 0xFF, 0xFF, 0xFF, 0xFF])
        return desk(0x5A, rumpf)
    if s == 'dvbt2':
        bb = {8000000: 0, 7000000: 1, 6000000: 2, 5000000: 3}[tp['bb']]
        rumpf = bytes([0x04, tp['plp'], 0x00, 0x01, (0 << 6) | (bb << 2) | 0x03, 0x00])   # SISO, tfs_flag 0
        rumpf += (0x0001).to_bytes(2, 'big') + (tp['f'] * 100).to_bytes(4, 'big') + b'\x00'
        return desk(0x7F, rumpf)
    raise ValueError(s)


STROMTYP = {'mpeg2': 0x02, 'h264': 0x1B, 'hevc': 0x24}


def pmt(d):
    es = b''
    if d['video']:
        codec, pid = d['video']
        es += bytes([STROMTYP[codec], 0xE0 | pid >> 8, pid & 0xFF, 0xF0, 0x00])
    for pid, sprache, codec in d['ton']:
        info = desk(0x0A, sprache.encode() + b'\x00')
        if codec == 'mpeg':
            typ = 0x03
        elif codec == 'aac':
            typ = 0x0F
        else:
            typ = 0x06
            info = (desk(0x6A, b'\x00') if codec == 'ac3' else desk(0x7A, b'\x00')) + info
        es += bytes([typ, 0xE0 | pid >> 8, pid & 0xFF, 0xF0 | len(info) >> 8, len(info) & 0xFF]) + info
    for pid, sprache, codec in d['ut']:
        if codec == 'dvbsub':
            info = desk(0x59, sprache.encode() + bytes([0x10, 0x00, 0x01, 0x00, 0x01]))
        else:
            info = desk(0x56, sprache.encode() + bytes([(0x02 << 3) | 0x01, 0x50]))   # Untertitel, Seite 150
        es += bytes([0x06, 0xE0 | pid >> 8, pid & 0xFF, 0xF0 | len(info) >> 8, len(info) & 0xFF]) + info
    pcr = d['video'][1] if d['video'] else (d['ton'][0][0] if d['ton'] else 0x1FFF)
    nutz = bytes([0xE0 | pcr >> 8, pcr & 0xFF, 0xF0, 0x00]) + es
    return sektion(0x02, d['sid'], nutz, psi=True)


def sendungen(name, art='6937'):
    """Sechs feste Sendungen je Dienst, lueckenlos, um BASIS herum. Beim UTF-8-Dienst enthaelt der Titel den
    Gedankenstrich (U+2013, in ISO 6937 nicht vorhanden) und den Namen, damit dieser Weg mitgeprueft wird."""
    folge = [(-45, 45, 'Vorabend', 'Magazin am frühen Abend.'),
             (0, 45, 'Nachrichten', 'Aktuelle Meldungen und Wetter für morgen.'),
             (45, 45, 'Reportage', 'Ein Blick hinter die Kulissen.'),
             (90, 45, 'Quiz', 'Fragen, Antworten, Überraschungen.'),
             (135, 90, 'Spielfilm', 'Ein Testfilm in voller Länge.'),
             (225, 45, 'Spätausgabe', 'Der Tag im Rückblick.')]
    return [(i + 1, BASIS + v * 60, d * 60, f'{t} – {name}' if art == 'utf8' else t, x) for i, (v, d, t, x) in enumerate(folge)]


def ereignis(eid, beginn, dauer, titel, beschreibung, art='6937'):
    tt, tx = text(titel, art), text(beschreibung, art)
    rumpf = b'deu' + bytes([len(tt)]) + tt + bytes([len(tx)]) + tx
    desks = desk(0x4D, rumpf)
    return (eid.to_bytes(2, 'big') + zeit_mjd(beginn) + dauer_bcd(dauer)
            + bytes([0x80 | len(desks) >> 8, len(desks) & 0xFF]) + desks)   # running_status 4 (laeuft)


def eit(tid, onid, tsid, sid, liste, nr, letzte, art):
    nutz = tsid.to_bytes(2, 'big') + onid.to_bytes(2, 'big') + bytes([letzte, tid])
    for e in liste:
        nutz += ereignis(*e, art=art)
    return sektion(tid, sid, nutz, nr=nr, letzte=letzte)


# ---------- Bild und Ton (aus erzeuge-dvb-av.sh) und DVB-Untertitel ----------
def pakete_aus(daten):
    return [daten[i:i + 188] for i in range(0, len(daten), 188) if daten[i] == 0x47]


def pid_von(p):
    return ((p[1] & 0x1F) << 8) | p[2]


def erstes_pts(pakete, pid):
    """PTS (90 kHz) des ersten PES-Kopfs auf pid."""
    for p in pakete:
        if pid_von(p) != pid or not p[1] & 0x40:
            continue
        i = 4 + (1 + p[4] if p[3] & 0x20 else 0)
        h = p[i:]
        if h[:3] == b'\x00\x00\x01' and h[7] & 0x80:
            q = h[9:14]
            return ((q[0] >> 1) & 7) << 30 | q[1] << 22 | (q[2] >> 1) << 15 | q[3] << 7 | q[4] >> 1
    raise ValueError(f'kein PTS auf PID {pid:#x}')


def pts_bytes(pts):
    return bytes([0x21 | ((pts >> 29) & 0x0E), (pts >> 22) & 0xFF, 0x01 | ((pts >> 14) & 0xFE), (pts >> 7) & 0xFF, 0x01 | ((pts << 1) & 0xFE)])


def untertitel_pes(pts, version):
    """Ein DVB-Untertitel-Anzeigesatz (EN 300 743): Seite 1, ein Bereich 400x48 bei (160, 480) auf 720x576,
    8-Bit-Bitmap: weisser Balken mit schwarzem Rand. Ohne Schrift (keine Schriftdatei), als sichtbarer Nachweis."""
    seg = lambda typ, daten: bytes([0x0F, typ, 0x00, 0x01]) + len(daten).to_bytes(2, 'big') + daten
    b, h = 400, 48
    seite = bytes([6, (version << 4) | (2 << 2) | 3, 0, 0xFF]) + (160).to_bytes(2, 'big') + (480).to_bytes(2, 'big')
    # Bereich 2 Pixel breiter als das Objekt: FFmpeg wertet eine Zeile, die den Bereich genau fuellt, als
    # "Invalid object location" und verwirft den Rest des Objekts (Befund Abnahme fernsehen-x86-2)
    bereich = bytes([0, (version << 4) | 0x08 | 0x07]) + (b + 2).to_bytes(2, 'big') + h.to_bytes(2, 'big') + \
        bytes([(3 << 5) | (3 << 2) | 3, 0, 0, 0x03]) + \
        (0).to_bytes(2, 'big') + (0x0000).to_bytes(2, 'big') + (0xF000).to_bytes(2, 'big')   # Objekt 0: Bitmap, x 0 | reserviert, y 0
    clut = bytes([0, (version << 4) | 0x0F]) + bytes([1, 0x21, 235, 128, 128, 0]) + bytes([2, 0x21, 16, 128, 128, 0])
    def lauf(farbe, n):
        aus = b''
        while n > 0:
            k = min(n, 127)
            aus += bytes([0x00, 0x80 | k, farbe]) if k >= 3 else bytes([farbe]) * k
            n -= k
        return aus
    oben = b''
    for y in range(0, h, 2):                         # oberes Halbbild: Zeilen 0, 2, 4, ...
        zeile = lauf(2, b) if y in (0, h - 2) else lauf(2, 4) + lauf(1, b - 8) + lauf(2, 4)
        oben += b'\x12' + zeile + b'\x00\x00' + b'\xF0'
    objekt = (0).to_bytes(2, 'big') + bytes([(version << 4) | 0x00]) + len(oben).to_bytes(2, 'big') + (0).to_bytes(2, 'big') + oben
    if len(objekt) % 2:
        objekt += b'\x00'
    daten = b'\x20\x00' + seg(0x10, seite) + seg(0x11, bereich) + seg(0x12, clut) + seg(0x13, objekt) + seg(0x80, b'') + b'\xFF'
    kopf = bytes([0x84, 0x80, 0x05]) + pts_bytes(pts)
    return b'\x00\x00\x01\xBD' + (len(kopf) + len(daten)).to_bytes(2, 'big') + kopf + daten


def pes_pakete(pid, pes, zaehler):
    """PES in TS-Pakete; das letzte Paket mit Anpassungsfeld aufgefuellt (keine 0xFF in den Nutzdaten)."""
    aus, pos = [], 0
    while pos < len(pes):
        rest = len(pes) - pos
        cc = zaehler.get(pid, 0)
        zaehler[pid] = (cc + 1) & 0x0F
        kopf = bytes([0x47, (0x40 if pos == 0 else 0) | pid >> 8, pid & 0xFF])
        if rest >= 184:
            aus.append(kopf + bytes([0x10 | cc]) + pes[pos:pos + 184])
            pos += 184
        else:
            fuell = 184 - rest                       # Anpassungsfeld: Laengenbyte + (fuell-1) Bytes
            af = bytes([fuell - 1]) + (bytes([0x00]) + b'\xff' * (fuell - 2) if fuell >= 2 else b'')
            aus.append(kopf + bytes([0x30 | cc]) + af + pes[pos:])
            pos = len(pes)
    return aus


def av_pakete(tp, av):
    """Bild-, Ton- und Untertitelpakete der Dienste dieses Transponders, zeitlich verzahnt."""
    listen = []
    for d in tp['dienste']:
        pfad = os.path.join(av, f"av-{d['sid']:04x}.ts")
        if not os.path.exists(pfad):
            continue
        with open(pfad, 'rb') as f:
            alle = pakete_aus(f.read())
        pids = ({d['video'][1]} if d['video'] else set()) | {t[0] for t in d['ton']}
        eigen = [p for p in alle if pid_von(p) in pids]
        if d['ca']:                                  # verschluesselt: transport_scrambling_control = 10 (gerade)
            eigen = [p[:3] + bytes([p[3] | 0x80]) + p[4:] for p in eigen]
        for pid, _, codec in d['ut']:
            if codec != 'dvbsub' or not d['video']:
                continue
            basis, zaehler = erstes_pts(eigen, d['video'][1]), {}
            for k, sek in enumerate((1, 3, 5)):     # drei Anzeigesaetze im Abstand von 2 s
                ut = pes_pakete(pid, untertitel_pes(basis + sek * 90000, k), zaehler)
                stelle = len(eigen) * sek // 6
                eigen[stelle:stelle] = ut
        listen.append(eigen)
    schluessel = [(i / len(l), n, i) for n, l in enumerate(listen) for i in range(len(l))]
    return [listen[n][i] for _, n, i in sorted(schluessel)]


def transportstrom(netz, tp, alle_tp, kaputt=False, av=None):
    st = Strom()
    onid, tsid = netz['onid'], tp['tsid']
    sid_pmt = [(d['sid'], 0x0100 + 0x10 * i) for i, d in enumerate(tp['dienste'])]
    zusatz = av_pakete(tp, av) if av else []
    tabellen(st, netz, tp, alle_tp, kaputt, onid, tsid, sid_pmt)
    for i, p in enumerate(zusatz):
        if i and i % 3000 == 0:                      # SI-Tabellen wiederholen wie im Sendebetrieb
            tabellen(st, netz, tp, alle_tp, kaputt, onid, tsid, sid_pmt)
        st.pakete.append(p)
    st.fuellung(7)
    return st.daten()


def tabellen(st, netz, tp, alle_tp, kaputt, onid, tsid, sid_pmt):
    st.einzeln(0x14, tdt(TDT_ZEIT))
    pat = bytes([0x00, 0x00, 0xE0, 0x10])                                             # Programm 0 -> NIT-PID 0x10
    for sid, pid in sid_pmt:
        pat += sid.to_bytes(2, 'big') + bytes([0xE0 | pid >> 8, pid & 0xFF])
    sek_pat = sektion(0x00, tsid, pat, psi=True)
    sdt = onid.to_bytes(2, 'big') + b'\xff'
    for d in tp['dienste']:
        dn, an = text(d['name'], d['namensart']), text('TVS Testnetz')
        sd = desk(0x48, bytes([d['typ'], len(an)]) + an + bytes([len(dn)]) + dn)
        sdt += d['sid'].to_bytes(2, 'big') + bytes([0xFC | 0x03]) + bytes([0x80 | d['ca'] << 4 | len(sd) >> 8, len(sd) & 0xFF]) + sd
    sek_sdt = sektion(0x42, tsid, sdt)
    if kaputt:                                       # CRC zerstoeren: der Empfaenger muss die Daten verwerfen
        sek_pat = sek_pat[:-1] + bytes([sek_pat[-1] ^ 0x5A])
        sek_sdt = sek_sdt[:-1] + bytes([sek_sdt[-1] ^ 0xA5])
    st.einzeln(0x00, sek_pat)
    for (sid, pid), d in zip(sid_pmt, tp['dienste']):
        st.einzeln(pid, pmt(d))
    st.einzeln(0x11, sek_sdt)
    # NIT: Netzname, alle Transponder des Netzes mit Lieferdeskriptor, logische Kanalnummern
    nd = desk(0x40, text(netz['name']))
    tsl = b''
    for t in alle_tp:
        ds = lieferdeskriptor(t)
        lcn = b''.join(d['sid'].to_bytes(2, 'big') + (0xFC00 | d['lcn']).to_bytes(2, 'big') for d in t['dienste'] if d['lcn'])
        if lcn:
            ds += desk(0x5F, (0x28).to_bytes(4, 'big')) + desk(0x83, lcn)
        tsl += t['tsid'].to_bytes(2, 'big') + onid.to_bytes(2, 'big') + bytes([0xF0 | len(ds) >> 8, len(ds) & 0xFF]) + ds
    nit = bytes([0xF0 | len(nd) >> 8, len(nd) & 0xFF]) + nd + bytes([0xF0 | len(tsl) >> 8, len(tsl) & 0xFF]) + tsl
    st.einzeln(0x10, sektion(0x40, onid, nit))
    # EIT jetzt/danach: zwei Sektionen je Dienst in einem Paketzug (mehrere Sektionen je Paket)
    pf, plan = [], []
    for d in tp['dienste']:
        if d['typ'] == 0x0C:
            continue
        art = 'utf8' if d['namensart'] == 'utf8' else '6937'
        s = sendungen(d['name'], art)
        pf.append(eit(0x4E, onid, tsid, d['sid'], [s[1]], 0, 1, art))
        pf.append(eit(0x4E, onid, tsid, d['sid'], [s[2]], 1, 1, art))
        plan.append(eit(0x50, onid, tsid, d['sid'], s[:3], 0, 1, art))
        plan.append(eit(0x50, onid, tsid, d['sid'], s[3:], 1, 1, art))
    st.fortlaufend(0x12, pf)
    st.fortlaufend(0x12, plan)


def main():
    args = sys.argv[1:]
    av = None
    if len(args) == 3 and args[1] == '--av':
        av = args[2]
        args = args[:1]
    if len(args) != 1:
        print(__doc__)
        return 2
    ziel = args[0]
    os.makedirs(ziel, exist_ok=True)
    dateien = {}
    zeilen = ['# Simulierte Empfangsanlage, erzeugt von medien/erzeuge-dvb.py. Nicht von Hand aendern.',
              'name Testanlage', 'systeme dvbs dvbs2 dvbc dvbt dvbt2', 'lnb 9750000 10600000 11700000',
              '# tp system frequenz_khz pol eingang symbolrate modulation bandbreite_hz plp signal_% snr_0,1dB datei']
    for netz, praefix in ((SAT_A, 'sat-a'), (SAT_B, 'sat-b'), (KABEL, 'kabel'), (ANTENNE, 'antenne')):
        for tp in netz['transponder']:
            name = f"{praefix}-{tp['system']}-{tp['f']}{tp.get('pol', '').lower()}.ts"
            dateien[name] = transportstrom(netz, tp, netz['transponder'], av=av if praefix == 'sat-a' else None)
            zeilen.append(f"tp {tp['system']} {tp['f']} {tp.get('pol', '-')} {tp.get('eingang', '-')} {tp.get('sr', 0)} "
                          f"{tp.get('mod', 'auto')} {tp.get('bb', 0)} {tp.get('plp', -1)} {tp['signal']} {tp['snr']} {name}")
    dateien['kabel-defekt-450000.ts'] = transportstrom(KABEL, DEFEKT, [DEFEKT], kaputt=True)
    zeilen.append(f"tp dvbc 450000 - - 6900000 qam256 0 -1 {DEFEKT['signal']} {DEFEKT['snr']} kabel-defekt-450000.ts")
    zeilen.append(f"tp dvbt2 690000 - - 0 auto 8000000 0 {SCHWACH['signal']} {SCHWACH['snr']} -")
    dateien['anlage.conf'] = ('\n'.join(zeilen) + '\n').encode()
    for name, inhalt in sorted(dateien.items()):
        with open(os.path.join(ziel, name), 'wb') as f:
            f.write(inhalt)
    summen = ''.join(f"{hashlib.sha256(dateien[n]).hexdigest()}  {n}\n" for n in sorted(dateien))
    with open(os.path.join(ziel, 'pruefsummen.txt'), 'w') as f:
        f.write(summen)
    print(f'{len(dateien)} Dateien nach {ziel}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
