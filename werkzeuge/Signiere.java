import java.io.FileInputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.Signature;
import java.util.Base64;

/**
 * Signiert das Paketmanifest mit dem Schlüssel der APK und gibt den öffentlichen Schlüssel aus.
 * Aufruf: java Signiere.java speicher.p12 passwortdatei|env:NAME|- eingabe signatur oeffentlich.pem alias
 * "-" fragt das Passwort verdeckt im Terminal ab, "env:NAME" liest es aus der Umgebung des Prozesses.
 */
public class Signiere {
    public static void main(String[] a) throws Exception {
        char[] passwort;
        if (a[1].startsWith("env:")) {
            String wert = System.getenv(a[1].substring(4));
            if (wert == null || wert.isEmpty()) {
                throw new IllegalStateException("Umgebungsvariable fehlt: " + a[1].substring(4));
            }
            passwort = wert.trim().toCharArray();
        } else if ("-".equals(a[1])) {
            if (System.console() == null) {
                throw new IllegalStateException("Kein Terminal fuer die Passworteingabe");
            }
            passwort = System.console().readPassword("Passwort des Schluesselspeichers: ");
        } else {
            passwort = new String(Files.readAllBytes(Paths.get(a[1])), StandardCharsets.UTF_8).trim().toCharArray();
        }
        KeyStore speicher = KeyStore.getInstance("PKCS12");
        try (FileInputStream in = new FileInputStream(a[0])) {
            speicher.load(in, passwort);
        }
        Signature s = Signature.getInstance("SHA256withRSA");
        s.initSign((PrivateKey) speicher.getKey(a[5], passwort));
        s.update(Files.readAllBytes(Paths.get(a[2])));
        Files.write(Paths.get(a[3]), s.sign());

        byte[] key = speicher.getCertificate(a[5]).getPublicKey().getEncoded();
        String pem = "-----BEGIN PUBLIC KEY-----\n"
                + Base64.getMimeEncoder(64, new byte[] {'\n'}).encodeToString(key)
                + "\n-----END PUBLIC KEY-----\n";
        Files.write(Paths.get(a[4]), pem.getBytes(StandardCharsets.US_ASCII));
    }
}
