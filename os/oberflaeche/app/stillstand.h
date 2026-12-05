/* Stillstandsmelder: erkennt, wenn die Hauptschleife der Oberflaeche mindestens 1 s nicht weiterkommt, und haelt
 * fest, wo sie stand und was System und Faeden in dieser Zeit taten. Nur Fehlersuche, aendert keine Grenzen. */
#ifndef TVS_STILLSTAND_H
#define TVS_STILLSTAND_H

typedef enum { TVS_ORT_START, TVS_ORT_EINGABE, TVS_ORT_TAKT, TVS_ORT_LVGL, TVS_ORT_PULS, TVS_ORT_WARTEN } tvs_ort_t;

/* Aufruf in jeder Phase der Hauptschleife (billig: zwei Speicherzugriffe). */
void tvs_schleife(tvs_ort_t ort);
/* Startet den Waechterfaden. */
void tvs_stillstand_start(void);

#endif
