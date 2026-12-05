#!/usr/bin/env python3
"""Manifeste fuer die Archivierung abgeschlossener Bauordner (nur lesend auf den Originalen).

  manifest.py baum   WURZEL REL AUSGABE        Manifest eines Verzeichnisbaums (WURZEL/REL)
  manifest.py tar    TARDATEI AUSGABE          Manifest aus einem tar-Archiv (Strom, ohne Entpacken)
  manifest.py vergleich A B                    Vergleich zweier Manifeste, Exitcode 1 bei Abweichung
  manifest.py gewinn WURZEL REL...             Belegte Bloecke, die nach Entfernen der Ordner frei wuerden

Manifestzeile je Eintrag (Tab-getrennt):
  Pfad  Typ(f|d|l|o)  Modus  uid  gid  Groesse  mtime_ns  sha256|Linkziel|rdev  xattrs
Hardlink-Gruppen: Zeilen 'H<TAB>pfad1<TAB>pfad2...' (sortiert). Kopfzeilen beginnen mit '#'.
"""
import hashlib, os, stat, sys, tarfile

BLOCK = 1 << 20


def sha_datei(pfad):
    h = hashlib.sha256()
    with open(pfad, 'rb') as f:
        while True:
            b = f.read(BLOCK)
            if not b:
                break
            h.update(b)
    return h.hexdigest()


def xattrs_von(pfad):
    try:
        namen = sorted(os.listxattr(pfad, follow_symlinks=False))
    except OSError:
        return ''
    teile = []
    for n in namen:
        try:
            teile.append(n + '=' + os.getxattr(pfad, n, follow_symlinks=False).hex())
        except OSError:
            teile.append(n + '=?')
    return ','.join(teile)


def baum(wurzel, rel, aus):
    basis = os.path.join(wurzel, rel)
    geraet = os.lstat(basis).st_dev
    zeilen, inoden = [], {}
    anzahl = {'f': 0, 'd': 0, 'l': 0, 'o': 0}
    bytes_ = 0
    stapel = [rel]
    while stapel:
        r = stapel.pop()
        p = os.path.join(wurzel, r)
        st = os.lstat(p)
        m = st.st_mode
        if stat.S_ISDIR(m):
            typ, extra, groesse = 'd', '', 0
            if st.st_dev == geraet:
                for n in os.listdir(p):
                    stapel.append(os.path.join(r, n))
        elif stat.S_ISREG(m):
            typ, groesse = 'f', st.st_size
            extra = sha_datei(p)
            bytes_ += groesse
            if st.st_nlink > 1:
                inoden.setdefault(st.st_ino, []).append(r)
        elif stat.S_ISLNK(m):
            typ, extra, groesse = 'l', os.readlink(p), 0
        else:
            typ, extra, groesse = 'o', '%x' % st.st_rdev, 0
        anzahl[typ] += 1
        zeilen.append('\t'.join([r, typ, '%o' % stat.S_IMODE(m), str(st.st_uid), str(st.st_gid), str(groesse),
                                 str(st.st_mtime_ns), extra, xattrs_von(p)]))
    gruppen = ['H\t' + '\t'.join(sorted(v)) for v in inoden.values() if len(v) > 1]
    schreibe(aus, zeilen, gruppen, anzahl, bytes_, {'quelle': basis})


class Hashleser:
    def __init__(self, f):
        self.f, self.h, self.n = f, hashlib.sha256(), 0

    def read(self, n=-1):
        b = self.f.read(n)
        self.h.update(b)
        self.n += len(b)
        return b


def ns_aus(info):
    t = info.pax_headers.get('mtime')
    if t is None:
        return int(info.mtime) * 10**9
    if '.' in t:
        s, frac = t.split('.')
        return int(s) * 10**9 + int((frac + '000000000')[:9])
    return int(t) * 10**9


def tarmanifest(tardatei, aus):
    zeilen, anzahl, bytes_ = {}, {'f': 0, 'd': 0, 'l': 0, 'o': 0}, 0
    links = {}
    with open(tardatei, 'rb') as roh:
        hl = Hashleser(roh)
        with tarfile.open(fileobj=hl, mode='r|') as t:
            for i in t:
                name = i.name.rstrip('/')
                xa = ','.join(sorted(k[len('SCHILY.xattr.'):] + '=' + v.encode('utf-8', 'surrogateescape').hex()
                                     for k, v in i.pax_headers.items() if k.startswith('SCHILY.xattr.')))
                kopf = ['%o' % i.mode, str(i.uid), str(i.gid)]
                if i.isreg():
                    h = hashlib.sha256()
                    f = t.extractfile(i)
                    while True:
                        b = f.read(BLOCK)
                        if not b:
                            break
                        h.update(b)
                    zeilen[name] = [name, 'f'] + kopf + [str(i.size), str(ns_aus(i)), h.hexdigest(), xa]
                    anzahl['f'] += 1
                    bytes_ += i.size
                elif i.islnk():
                    links[name] = i.linkname.rstrip('/')
                elif i.isdir():
                    zeilen[name] = [name, 'd'] + kopf + ['0', str(ns_aus(i)), '', xa]
                    anzahl['d'] += 1
                elif i.issym():
                    zeilen[name] = [name, 'l'] + kopf + ['0', str(ns_aus(i)), i.linkname, xa]
                    anzahl['l'] += 1
                else:
                    zeilen[name] = [name, 'o'] + kopf + ['0', str(ns_aus(i)), '%x' % os.makedev(i.devmajor, i.devminor), xa]
                    anzahl['o'] += 1
        while hl.read(BLOCK):
            pass
    gruppen = {}
    for name, ziel in links.items():
        z = list(zeilen[ziel])
        z[0] = name
        zeilen[name] = z
        anzahl['f'] += 1
        bytes_ += int(z[5])
        gruppen.setdefault(ziel, [ziel]).append(name)
    g = ['H\t' + '\t'.join(sorted(v)) for v in gruppen.values()]
    schreibe(aus, ['\t'.join(z) for z in zeilen.values()], g, anzahl, bytes_,
             {'quelle': tardatei, 'tar_sha256': hl.h.hexdigest(), 'tar_bytes': str(hl.n)})


def schreibe(aus, zeilen, gruppen, anzahl, bytes_, kopf):
    with open(aus, 'w', encoding='utf-8', errors='surrogateescape') as f:
        for k, v in kopf.items():
            f.write('# %s %s\n' % (k, v))
        f.write('# eintraege dateien=%d ordner=%d symlinks=%d sonstige=%d dateibytes=%d hardlinkgruppen=%d\n'
                % (anzahl['f'], anzahl['d'], anzahl['l'], anzahl['o'], bytes_, len(gruppen)))
        for z in sorted(zeilen):
            f.write(z + '\n')
        for z in sorted(gruppen):
            f.write(z + '\n')


def lies(p):
    with open(p, encoding='utf-8', errors='surrogateescape') as f:
        return [z.rstrip('\n') for z in f if not z.startswith('#')]


def vergleich(a, b):
    za, zb = lies(a), lies(b)
    sa, sb = set(za), set(zb)
    nur_a, nur_b = sorted(sa - sb), sorted(sb - sa)
    print('Zeilen %d / %d, nur in A %d, nur in B %d' % (len(za), len(zb), len(nur_a), len(nur_b)))
    for z in nur_a[:15]:
        print('A ' + z[:300])
    for z in nur_b[:15]:
        print('B ' + z[:300])
    sys.exit(0 if not nur_a and not nur_b else 1)


def gewinn(wurzel, rels):
    gesehen, frei, geteilt, anz_geteilt = {}, 0, 0, 0
    for rel in rels:
        basis = os.path.join(wurzel, rel)
        geraet = os.lstat(basis).st_dev
        for d, ordner, dateien in os.walk(basis):
            for n in ordner + dateien:
                st = os.lstat(os.path.join(d, n))
                if st.st_dev != geraet:
                    continue
                if stat.S_ISREG(st.st_mode) and st.st_nlink > 1:
                    e = gesehen.setdefault(st.st_ino, [st.st_nlink, 0, st.st_blocks])
                    e[1] += 1
                else:
                    frei += st.st_blocks * 512
            frei += 0
        frei += os.lstat(basis).st_blocks * 512
    for nlink, gefunden, bl in gesehen.values():
        if gefunden >= nlink:
            frei += bl * 512
        else:
            geteilt += bl * 512
            anz_geteilt += 1
    print('frei_werdend_bytes %d' % frei)
    print('mit_anderen_ordnern_geteilt_bytes %d dateien %d' % (geteilt, anz_geteilt))


if __name__ == '__main__':
    a = sys.argv[1:]
    {'baum': lambda: baum(a[1], a[2], a[3]), 'tar': lambda: tarmanifest(a[1], a[2]),
     'vergleich': lambda: vergleich(a[1], a[2]), 'gewinn': lambda: gewinn(a[1], a[2:])}[a[0]]()
