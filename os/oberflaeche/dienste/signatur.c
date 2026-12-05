/* tvs-signatur: prueft die Ed25519-Signatur eines Aktualisierungsmanifests mit libsodium.
 *
 *   tvs-signatur pruefe SCHLUESSELDATEI MANIFEST
 *   tvs-signatur kennung SCHLUESSELDATEI
 *
 * Manifest: Textzeilen im Kopf des Pakets. Die letzte Zeile lautet "signatur=<128 Hex-Zeichen>" (optional mit
 * Zeilenende). Signiert sind alle Bytes davor, also auch die Zeile "schluessel=<Kennung>".
 * Schluesseldatei: Zeile "schluessel=<64 Hex-Zeichen>" (oeffentlicher Ed25519-Schluessel, 32 Bytes).
 * Kennung eines Schluessels: die ersten 16 Hex-Zeichen von SHA-256 ueber die 32 Schluesselbytes.
 *
 * Eigene Kryptografie gibt es hier nicht: Pruefung und SHA-256 kommen aus libsodium.
 * Exitcodes: 0 gueltig, 1 Signatur falsch, 2 Manifest fehlerhaft, 3 Schluessel nicht zugelassen,
 *            4 Schluesseldatei fehlerhaft, 5 Aufruf oder libsodium nicht nutzbar.
 */
#include <sodium.h>
#include <stdio.h>
#include <string.h>

#define MAX_MANIFEST 4096

static size_t lies(const char *pfad, char *puffer, size_t groesse)
{
    FILE *f = fopen(pfad, "rb");
    if(!f) return (size_t)-1;
    size_t n = fread(puffer, 1, groesse - 1, f);
    int mehr = fgetc(f) != EOF;
    fclose(f);
    if(mehr) return (size_t)-1;
    puffer[n] = 0;
    return n;
}

/* Wert einer Zeile "schluessel=wert" am Zeilenanfang; Laenge ohne Zeilenende. */
static const char *wert(const char *text, const char *schluessel, size_t *laenge)
{
    size_t k = strlen(schluessel);
    for(const char *z = text; z && *z;) {
        if(!strncmp(z, schluessel, k) && z[k] == '=') {
            *laenge = strcspn(z + k + 1, "\n");
            return z + k + 1;
        }
        z = strchr(z, '\n');
        if(z) z++;
    }
    return NULL;
}

static int lade_schluessel(const char *pfad, unsigned char pk[crypto_sign_PUBLICKEYBYTES], char kennung[17])
{
    char text[1024];
    if(lies(pfad, text, sizeof(text)) == (size_t)-1) return -1;
    size_t l;
    const char *hex = wert(text, "schluessel", &l);
    size_t n = 0;
    if(!hex || l != 2 * crypto_sign_PUBLICKEYBYTES ||
       sodium_hex2bin(pk, crypto_sign_PUBLICKEYBYTES, hex, l, NULL, &n, NULL) != 0 || n != crypto_sign_PUBLICKEYBYTES)
        return -1;
    unsigned char h[crypto_hash_sha256_BYTES];
    crypto_hash_sha256(h, pk, crypto_sign_PUBLICKEYBYTES);
    sodium_bin2hex(kennung, 17, h, 8);
    return 0;
}

int main(int argc, char **argv)
{
    if(sodium_init() < 0) { puts("libsodium nicht nutzbar"); return 5; }
    unsigned char pk[crypto_sign_PUBLICKEYBYTES];
    char kennung[17];
    if(argc == 3 && !strcmp(argv[1], "kennung")) {
        if(lade_schluessel(argv[2], pk, kennung) != 0) { puts("schluesseldatei fehlerhaft"); return 4; }
        puts(kennung);
        return 0;
    }
    if(argc != 4 || strcmp(argv[1], "pruefe")) {
        fputs("Aufruf: tvs-signatur pruefe SCHLUESSELDATEI MANIFEST | kennung SCHLUESSELDATEI\n", stderr);
        return 5;
    }
    if(lade_schluessel(argv[2], pk, kennung) != 0) { puts("schluesseldatei fehlerhaft"); return 4; }

    static char m[MAX_MANIFEST + 1];
    size_t n = lies(argv[3], m, sizeof(m));
    if(n == (size_t)-1 || n == 0 || strlen(m) != n) { puts("manifest nicht lesbar oder enthaelt Nullbytes"); return 2; }

    /* Die Signaturzeile muss die letzte Zeile sein; alles davor ist signiert. */
    char *s = NULL;
    if(!strncmp(m, "signatur=", 9)) s = m;
    for(char *p = strstr(m, "\nsignatur="); p; p = strstr(p + 1, "\nsignatur=")) s = p + 1;
    if(!s || s == m) { puts("signaturzeile fehlt"); return 2; }
    char *hex = s + 9;
    size_t l = strcspn(hex, "\n");
    if(l != 2 * crypto_sign_BYTES || (hex[l] == '\n' && hex[l + 1] != 0)) { puts("signaturzeile ungueltig oder nicht am Ende"); return 2; }
    unsigned char sig[crypto_sign_BYTES];
    size_t sn = 0;
    if(sodium_hex2bin(sig, sizeof(sig), hex, l, NULL, &sn, NULL) != 0 || sn != sizeof(sig)) { puts("signatur kein Hex"); return 2; }

    size_t signiert = (size_t)(s - m);
    char vorne = *s;
    *s = 0;  /* fuer die Suche nach der Schluesselkennung nur den signierten Teil betrachten */
    size_t kl;
    const char *k = wert(m, "schluessel", &kl);
    int kennung_passt = k && kl == 16 && !strncmp(k, kennung, 16);
    *s = vorne;
    if(!k) { puts("schluesselkennung fehlt"); return 2; }
    if(!kennung_passt) { printf("schluessel %.*s nicht zugelassen (zugelassen %s)\n", (int)(kl > 64 ? 64 : kl), k, kennung); return 3; }

    if(crypto_sign_verify_detached(sig, (const unsigned char *)m, signiert, pk) != 0) { puts("signatur falsch"); return 1; }
    printf("gueltig %s\n", kennung);
    return 0;
}
