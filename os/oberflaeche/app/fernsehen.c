/* Fernsehen und Radio: Senderliste, Sender, Programmfuehrer, Empfangsdiagnose und Sendersuchlauf.
 *
 * Wird von ansichten.c eingebunden (#include), weil es deren Bausteine nutzt (element, zeile, raster, wechsle);
 * das Makefile uebersetzt diese Datei daher nicht einzeln. Der Tuner kommt aus hal->empfang (Linux-DVB oder die
 * simulierte Anlage); fehlt er, sagt die Oberflaeche das ausdruecklich und bietet nichts an, was nicht geht.
 * Tuner-Zugriffe laufen nur in eigenen Faeden (Suchlauf, Abstimmen), nie gleichzeitig (tuner_m). */

#define TV_SEITE 16
#define SENDERDATEI "senderliste.conf"

static tvs_senderliste_t *sender;       /* gespeicherte Senderliste */
static tvs_epg_t *programm;             /* Programmfuehrer, geschuetzt durch epg_m */
static pthread_mutex_t epg_m = PTHREAD_MUTEX_INITIALIZER;
static pthread_mutex_t tuner_m = PTHREAD_MUTEX_INITIALIZER;
static int tv_modus;                    /* 0 Fernsehen, 1 Radio, 2 Favoriten */
static int tv_idx[TVS_SENDER_MAX], tv_n, tv_seite;
static int sender_aktiv = -1;           /* Index in sender->s */
static tvs_lnb_t tv_lnb;
static const char *const TV_MODI[] = { "tv_fernsehen", "tv_radio", "tv_favoriten" };
static const ansicht_t A_EPG, A_DIAG, A_SUCHE;

#define SICHERUNGSDATEI "senderliste.sicherung"
#define LETZTERDATEI "letzter-sender"
static int tv_autoplay;                 /* nach dem Abstimmen sofort Bild und Ton */
static int epg_von_uebersicht;          /* Programmfuehrer aus der Uebersicht geoeffnet */
static void su_starten(void);

static int tv_bereit(void) { return hal->empfang && hal->tuner && sender && programm; }

/* Fehlertolerant: atomar geschriebene Hauptdatei, danach eine Sicherung mit demselben Inhalt. Beim Laden gilt die
 * Hauptdatei, ist sie beschaedigt (Pruefsumme), die Sicherung; beide pruefen tvs_liste_lies. */
static void tv_speichern(void)
{
    if(!hal->speicher || !sender) return;
    size_t n = 256 + (size_t)sender->n * 640;
    char *t = malloc(n);
    if(!t) return;
    int r = tvs_liste_text(sender, t, n);
    int ok = r > 0 && hal->speicher->schreibe_atomar(SENDERDATEI, t) == 0;
    int sicher = ok && hal->speicher->schreibe_atomar(SICHERUNGSDATEI, t) == 0;
    free(t);
    tvs_ereignis("senderliste", "{\"ereignis\":\"gespeichert\",\"ok\":%d,\"sicherung\":%d,\"sender\":%d}", ok, sicher, sender->n);
}

static void tv_merke_letzten(const tvs_sender_t *s)
{
    if(!hal->speicher) return;
    char t[64];
    snprintf(t, sizeof(t), "%u %u %u %d\n", s->onid, s->tsid, s->sid, (int)tvs_system_weg(s->abstimmung.system));
    hal->speicher->schreibe_atomar(LETZTERDATEI, t);
}

static int tv_letzter(void)
{
    char *t = hal->speicher ? hal->speicher->lies(LETZTERDATEI) : NULL;
    unsigned onid, tsid, sid;
    int weg, k = -1;
    if(t && sscanf(t, "%u %u %u %d", &onid, &tsid, &sid, &weg) == 4)
        for(int i = 0; i < sender->n; i++) {
            const tvs_sender_t *s = &sender->s[i];
            if(s->onid == onid && s->tsid == tsid && s->sid == sid && (int)tvs_system_weg(s->abstimmung.system) == weg) k = i;
        }
    free(t);
    return k;
}

static void tv_start(void)
{
    sender = calloc(1, sizeof(*sender));
    programm = calloc(1, sizeof(*programm));
    tvs_lnb_universal(&tv_lnb, -1);
    if(!sender || !programm) return;
    const char *quelle = "keine";
    char *t = hal->speicher ? hal->speicher->lies(SENDERDATEI) : NULL;
    if(t && tvs_liste_lies(sender, t) == 0) quelle = "datei";
    else {
        int defekt = t != NULL;
        free(t);
        t = hal->speicher ? hal->speicher->lies(SICHERUNGSDATEI) : NULL;
        if(t && tvs_liste_lies(sender, t) == 0) quelle = "sicherung";
        else if(defekt || t) quelle = "defekt";
    }
    free(t);
    tvs_ereignis("senderliste", "{\"ereignis\":\"geladen\",\"ok\":%d,\"quelle\":\"%s\",\"sender\":%d,\"empfang\":\"%s\",\"tuner\":\"%s\",\"systeme\":%u}",
                 strcmp(quelle, "datei") == 0 || strcmp(quelle, "sicherung") == 0, quelle, sender->n,
                 hal->empfang ? hal->empfang->art : "", tvs_json(tv_bereit() ? hal->empfang->name(hal->tuner) : ""),
                 tv_bereit() ? hal->empfang->systeme(hal->tuner) : 0u);
    if(!strcmp(quelle, "sicherung")) tv_speichern();   /* Hauptdatei aus der Sicherung wiederherstellen */
}

static void tv_filter(void)
{
    tv_n = sender ? tvs_liste_filter(sender, tv_modus == 2 ? -1 : tv_modus, tv_modus == 2, tv_idx, TVS_SENDER_MAX) : 0;
}

static void uhrzeit(long long t, char *z, size_t n)
{
    time_t tt = (time_t)t;
    struct tm tm;
    localtime_r(&tt, &tm);
    strftime(z, n, "%H:%M", &tm);
}

/* ---------- Senderliste ---------- */
static void tv_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 1);
    lv_obj_set_style_pad_row(r, 8, 0);
    int h = einst->schrift_gross ? 58 : 50;
    char t[200];
    if(!tv_bereit()) {
        const char *grund = hal->status[TVS_MODUL_EMPFANG].grund;
        snprintf(t, sizeof(t), "%s (%s)", tx("tv_kein_empfang"), grund[0] ? tx(grund) : "-");   /* Schluessel der Empfangsschicht uebersetzt */
        zeile(r, "", t);
        zeile(r, "", tx("tv_kein_empfang_hinweis"));
        tvs_ereignis("fernsehen", "{\"bereit\":0,\"grund\":\"%s\"}", tvs_json(grund));
        return;
    }
    tv_filter();
    int seiten = tv_n ? (tv_n + TV_SEITE - 1) / TV_SEITE : 1;
    if(tv_seite >= seiten) tv_seite = seiten - 1;
    if(tv_seite < 0) tv_seite = 0;
    snprintf(t, sizeof(t), "%s: %s   \xE2\x97\x82 \xE2\x96\xB8", tx("tv_liste"), tx(TV_MODI[tv_modus]));
    element(r, t, 940, h);
    element(r, tx("suchlauf"), 940, h);
    pthread_mutex_lock(&epg_m);
    long long jetzt = tvs_epg_uhr(programm);
    for(int i = tv_seite * TV_SEITE; i < tv_n && i < (tv_seite + 1) * TV_SEITE; i++) {
        const tvs_sender_t *s = &sender->s[tv_idx[i]];
        const tvs_epg_ereignis_t *e = tvs_epg_jetzt(programm, s, jetzt);
        char nr[16] = "";
        if(s->lcn > 0) snprintf(nr, sizeof(nr), "%d  ", s->lcn);
        snprintf(t, sizeof(t), "%s%s%s%s%s%s", nr, s->name[0] ? s->name : "?", s->verschluesselt ? tx("tv_verschluesselt") : "",
                 s->favorit ? " \xE2\x98\x85" : "", e ? "   \xC2\xB7   " : "", e ? e->titel : "");
        element(r, t, 940, h);
    }
    pthread_mutex_unlock(&epg_m);
    if(!tv_n) zeile(r, "", tx(tv_modus == 2 ? "tv_keine_favoriten" : "tv_keine_sender"));
    else if(seiten > 1) {
        snprintf(t, sizeof(t), "%s %d / %d", tx("seite"), tv_seite + 1, seiten);
        zeile(r, "", t);
    }
    tvs_ereignis("fernsehen", "{\"bereit\":1,\"modus\":\"%s\",\"sender\":%d,\"seite\":%d,\"seiten\":%d}", TV_MODI[tv_modus] + 3, tv_n,
                 tv_seite + 1, seiten);
}
static void tv_wert(int i, int richtung)
{
    if(i != 0) return;
    tv_modus = (tv_modus + richtung + 3) % 3;
    tv_seite = 0;
    wechsle(&A_TV, 0);
}
static void tv_ok(int i)
{
    if(i == 0) tv_wert(0, 1);
    else if(i == 1) wechsle(&A_SUCHE, 0);
    else {
        int k = tv_seite * TV_SEITE + i - 2;
        if(k < 0 || k >= tv_n) return;
        sender_aktiv = tv_idx[k];
        wechsle(&A_SENDER, 0);
    }
}
static int tv_taste(tvs_taste_t t)
{
    if(!tv_bereit() || (t != TVS_TASTE_SEITE_VOR && t != TVS_TASTE_SEITE_ZURUECK)) return 0;
    int seiten = tv_n ? (tv_n + TV_SEITE - 1) / TV_SEITE : 1;
    int neu = tv_seite + (t == TVS_TASTE_SEITE_VOR ? 1 : -1);
    if(neu >= 0 && neu < seiten) { tv_seite = neu; wechsle(&A_TV, 2); }
    return 1;
}
static void tv_zurueck(void) { wechsle(&A_START, tv_modus == 1 ? S_RADIO : S_SENDER); }
static const ansicht_t A_TV = { "fernsehen", "fernsehen", tv_baue, tv_ok, tv_wert, tv_zurueck, NULL, NULL, 1, tv_taste };

/* ---------- Sender: abstimmen im eigenen Faden ---------- */
typedef struct {
    tvs_sender_t s;
    tvs_lnb_t lnb;
    int warte_ms;
    tvs_empfangsstatus_t es;
    int ergebnis;
    unsigned long dauer_ms;
    int fertig, verworfen;
} abstimmung_t;
static abstimmung_t *abst;
static pthread_mutex_t abst_m = PTHREAD_MUTEX_INITIALIZER;
static tvs_empfangsstatus_t snd_es;
static int snd_ergebnis = -2;           /* -2 = laeuft, 0 = eingerastet, -1 = kein Empfang */
static lv_obj_t *snd_status, *snd_jetzt, *snd_danach, *snd_bild;

static void *abstimm_faden(void *arg)
{
    abstimmung_t *a = arg;
    tvs_epg_t *g = calloc(1, sizeof(*g));
    unsigned long t0 = tvs_empfang_ms();
    pthread_mutex_lock(&tuner_m);
    a->ergebnis = tvs_empfang_stimme_sender(hal->empfang, hal->tuner, &a->s, &a->lnb, a->warte_ms, &a->es, g);
    pthread_mutex_unlock(&tuner_m);
    a->dauer_ms = tvs_empfang_ms() - t0;
    if(g) {
        pthread_mutex_lock(&epg_m);
        for(int i = 0; i < g->n; i++) tvs_epg_neu(programm, &g->e[i]);
        if(g->zeit_strom) { programm->zeit_strom = g->zeit_strom; programm->zeit_lokal_ms = g->zeit_lokal_ms; }
        pthread_mutex_unlock(&epg_m);
        free(g);
    }
    pthread_mutex_lock(&abst_m);
    a->fertig = 1;
    int weg = a->verworfen;
    pthread_mutex_unlock(&abst_m);
    if(weg) free(a);
    return NULL;
}

static const char *spur_text(const tvs_spur_t *s, char *z, size_t n)
{
    snprintf(z, n, "%s (%s)", s->sprache, s->codec);
    return z;
}

/* Elemente der Senderansicht */
enum { SE_BILD, SE_TON, SE_UT, SE_FAVORIT, SE_EPG, SE_DIAG };

static void snd_elemente(void)
{
    const tvs_sender_t *s = &sender->s[sender_aktiv];
    char t[160], sp[48];
    snprintf(t, sizeof(t), "%s: %s", tx("tonspur"), s->ton_n ? spur_text(&s->ton[s->ton_wahl], sp, sizeof(sp)) : "-");
    setze_element(SE_TON, t);
    snprintf(t, sizeof(t), "%s: %s", tx("untertitel"), s->ut_wahl >= 0 ? spur_text(&s->ut[s->ut_wahl], sp, sizeof(sp)) : tx("aus"));
    setze_element(SE_UT, t);
    snprintf(t, sizeof(t), "%s: %s", tx("favorit"), tx(s->favorit ? "ja" : "nein"));
    setze_element(SE_FAVORIT, t);
}

static void snd_epg_zeilen(void)
{
    if(!snd_jetzt) return;
    const tvs_sender_t *s = &sender->s[sender_aktiv];
    char t[200], a[8], b[8];
    pthread_mutex_lock(&epg_m);
    long long jetzt = tvs_epg_uhr(programm);
    const tvs_epg_ereignis_t *j = tvs_epg_jetzt(programm, s, jetzt), *d = tvs_epg_danach(programm, s, jetzt);
    if(j) { uhrzeit(j->beginn, a, sizeof(a)); uhrzeit(j->beginn + j->dauer, b, sizeof(b)); snprintf(t, sizeof(t), "%s\xE2\x80\x93%s  %s", a, b, j->titel); }
    else snprintf(t, sizeof(t), "-");
    lv_label_set_text_fmt(snd_jetzt, "%s: %s", tx("jetzt"), t);
    if(d) { uhrzeit(d->beginn, a, sizeof(a)); snprintf(t, sizeof(t), "%s  %s", a, d->titel); }
    else snprintf(t, sizeof(t), "-");
    lv_label_set_text_fmt(snd_danach, "%s: %s", tx("danach"), t);
    pthread_mutex_unlock(&epg_m);
}

static void snd_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 1);
    lv_obj_set_style_pad_row(r, 6, 0);
    if(!tv_bereit() || sender_aktiv < 0 || sender_aktiv >= sender->n) { zeile(r, "", tx("tv_keine_sender")); return; }
    tvs_sender_t *s = &sender->s[sender_aktiv];
    const tvs_abstimmung_t *ab = &s->abstimmung;
    char t[200];
    if(tvs_system_weg(ab->system) == TVS_WEG_SATELLIT)
        snprintf(t, sizeof(t), "%s  \xC2\xB7  %s %u,%03u GHz %c, %u kSym/s, %s %c", s->name, tvs_system_name(ab->system), ab->frequenz_khz / 1000000,
                 (ab->frequenz_khz / 1000) % 1000, ab->polarisation ? ab->polarisation : '-', ab->symbolrate / 1000, tx("position"),
                 s->position >= 0 ? 'A' + s->position : '-');
    else
        snprintf(t, sizeof(t), "%s  \xC2\xB7  %s %u,%03u MHz", s->name, tvs_system_name(ab->system), ab->frequenz_khz / 1000, ab->frequenz_khz % 1000);
    zeile(r, "", t);
    snd_status = zeile(r, tx("empfang"), tx("abstimmen"));
    snd_jetzt = zeile(r, "", "");
    snd_danach = zeile(r, "", "");
    snd_bild = zeile(r, "", "");
    snd_epg_zeilen();
    int h = einst->schrift_gross ? 56 : 48;
    element(r, tx(s->art == TVS_DIENST_RADIO ? "anhoeren" : "bild_anzeigen"), 820, h);
    for(int i = 0; i < 3; i++) element(r, "", 820, h);
    element(r, tx("programmfuehrer"), 820, h);
    element(r, tx("empfangsdiagnose"), 820, h);
    snd_elemente();
    if(s->verschluesselt) setze_text(snd_bild, tx("tv_verschluesselt_nicht"));
    /* abstimmen */
    pthread_mutex_lock(&abst_m);
    if(abst) { if(abst->fertig) free(abst); else abst->verworfen = 1; }
    abst = calloc(1, sizeof(*abst));
    pthread_mutex_unlock(&abst_m);
    snd_ergebnis = -2;
    memset(&snd_es, 0, sizeof(snd_es));
    if(!abst) return;
    abst->s = *s;
    abst->lnb = tv_lnb;
    abst->warte_ms = tvs_profil_zahl(hal->profil, "empfang.warte_sperre_ms", 1500);
    pthread_t f;
    pthread_attr_t at;
    pthread_attr_init(&at);
    pthread_attr_setdetachstate(&at, PTHREAD_CREATE_DETACHED);
    if(pthread_create(&f, &at, abstimm_faden, abst) != 0) { free(abst); abst = NULL; snd_ergebnis = -1; }
    pthread_attr_destroy(&at);
    tvs_ereignis("sender", "{\"ereignis\":\"abstimmen\",\"name\":\"%s\",\"system\":\"%s\",\"frequenz_khz\":%u,\"art\":\"%s\"}", tvs_json(s->name),
                 tvs_system_kurz(ab->system), ab->frequenz_khz, s->art == TVS_DIENST_RADIO ? "radio" : "tv");
}

static void snd_ok(int i);
static void snd_takt(void)
{
    if(snd_ergebnis != -2) { snd_epg_zeilen(); return; }
    pthread_mutex_lock(&abst_m);
    abstimmung_t *a = abst && abst->fertig ? abst : NULL;
    if(a) abst = NULL;
    pthread_mutex_unlock(&abst_m);
    if(!a) return;
    snd_ergebnis = a->ergebnis;
    snd_es = a->es;
    char t[160];
    if(a->ergebnis == 0)
        snprintf(t, sizeof(t), "%s, %s %d %%, %s %d,%d dB", tx("eingerastet"), tx("signal"), snd_es.signal_prozent, tx("snr_kurz"),
                 snd_es.snr_zehntel_db / 10, snd_es.snr_zehntel_db % 10);
    else
        snprintf(t, sizeof(t), "%s", tx("empfang_kein"));
    if(snd_status) lv_label_set_text_fmt(snd_status, "%s: %s", tx("empfang"), t);
    const tvs_sender_t *s = &sender->s[sender_aktiv];
    if(snd_bild) setze_text(snd_bild, tx(s->verschluesselt ? "tv_verschluesselt_nicht" : a->ergebnis != 0 ? "empfang_kein_hinweis" :
                                       s->art == TVS_DIENST_RADIO ? "bild_radio" : "bild_bereit"));
    if(a->ergebnis == 0) tv_merke_letzten(s);
    snd_epg_zeilen();
    pthread_mutex_lock(&epg_m);
    const tvs_epg_ereignis_t *j = tvs_epg_jetzt(programm, s, tvs_epg_uhr(programm));
    tvs_ereignis("sender", "{\"ereignis\":\"%s\",\"name\":\"%s\",\"sperre\":%d,\"signal\":%d,\"snr_zehntel_db\":%d,\"dauer_ms\":%lu,\"jetzt\":\"%s\",\"epg\":%d}",
                 a->ergebnis == 0 ? "empfang" : "kein_empfang", tvs_json(s->name), snd_es.sperre, snd_es.signal_prozent,
                 snd_es.snr_zehntel_db, a->dauer_ms, tvs_json(j ? j->titel : ""), programm->n);
    pthread_mutex_unlock(&epg_m);
    free(a);
    if(tv_autoplay) { tv_autoplay = 0; snd_ok(SE_BILD); }
}

static void snd_wert(int i, int r)
{
    tvs_sender_t *s = &sender->s[sender_aktiv];
    if(i == SE_TON && s->ton_n > 1) s->ton_wahl = (s->ton_wahl + r + s->ton_n) % s->ton_n;
    else if(i == SE_UT && s->ut_n > 0) s->ut_wahl = (s->ut_wahl + 1 + r + s->ut_n + 1) % (s->ut_n + 1) - 1;
    else if(i == SE_FAVORIT) s->favorit = !s->favorit;
    else return;
    snd_elemente();
    tv_speichern();
    tvs_ereignis("sender", "{\"ereignis\":\"einstellung\",\"name\":\"%s\",\"ton\":%d,\"untertitel\":%d,\"favorit\":%d}", tvs_json(s->name),
                 s->ton_wahl, s->ut_wahl, s->favorit);
}

static void snd_hinweis(const char *schluessel)
{
    snprintf(meldung, sizeof(meldung), "%s", tx(schluessel));
    setze_hinweis(meldung);
    meldung[0] = 0;
}

static void snd_ok(int i)
{
    if(i == SE_TON || i == SE_UT || i == SE_FAVORIT) { snd_wert(i, 1); return; }
    if(i == SE_EPG) { epg_von_uebersicht = 0; wechsle(&A_EPG, 0); return; }
    if(i == SE_DIAG) { wechsle(&A_DIAG, 0); return; }
    /* Bild und Ton: nur eingerastet, nicht verschluesselt, und nur, wenn der Adapter einen Datenstrom liefert */
    const tvs_sender_t *s = &sender->s[sender_aktiv];
    const char *pfad = NULL, *grund = "";
    int pids[4 + TVS_MAX_UT], n = 0;
    pids[n++] = 0;                      /* PAT */
    if(s->pmt_pid) pids[n++] = s->pmt_pid;
    if(s->video_pid) pids[n++] = s->video_pid;
    if(s->ton_n) pids[n++] = s->ton[s->ton_wahl].pid;    /* nur die gewaehlte Tonspur */
    if(s->ut_wahl >= 0) pids[n++] = s->ut[s->ut_wahl].pid;
    if(snd_ergebnis == -2) grund = "abstimmen";
    else if(snd_ergebnis != 0) grund = "empfang_kein_hinweis";
    else if(s->verschluesselt) grund = "tv_verschluesselt_nicht";
    else if(!hal->video) grund = "bild_nicht";
    else {
        pthread_mutex_lock(&tuner_m);
        if(hal->empfang->verschluesselt(hal->tuner, pids, n) == 1) grund = "tv_verschluesselt_nicht";
        else if(!(pfad = hal->empfang->strom(hal->tuner, pids, n)))
            grund = !strcmp(hal->empfang->art, "simuliert") ? "bild_simulation" : "bild_nicht";
        pthread_mutex_unlock(&tuner_m);
    }
    tvs_ereignis("sender", "{\"ereignis\":\"bild\",\"name\":\"%s\",\"strom\":\"%s\",\"grund\":\"%s\",\"programm\":%u,\"ton_pid\":%d,\"ut_pid\":%d}",
                 tvs_json(s->name), tvs_json(pfad ? pfad : ""), grund, s->sid, s->ton_n ? s->ton[s->ton_wahl].pid : 0,
                 s->ut_wahl >= 0 ? s->ut[s->ut_wahl].pid : 0);
    if(!pfad) { snd_hinweis(grund); return; }
    /* Programm laut PMT und Spuren als PID an den Spieler (video_ffmpeg.c: "#tvs:prog=,ton=,ut=") */
    snprintf(spieler_datei, sizeof(spieler_datei), "%s#tvs:prog=%u,ton=%d,ut=%d", pfad, s->sid,
             s->ton_n ? s->ton[s->ton_wahl].pid : 0, s->ut_wahl >= 0 ? s->ut[s->ut_wahl].pid : 0);
    spieler_von_tv = 1;
    wechsle(&A_SPIELER, 0);
}

/* Programm +/- (Senderansicht und laufendes Bild): naechster Sender der aktuellen Liste, Bild startet von selbst */
static void tv_programm_wechsel(int richtung)
{
    tv_filter();
    int k = -1;
    for(int i = 0; i < tv_n; i++) if(tv_idx[i] == sender_aktiv) k = i;
    if(k < 0 || tv_n < 2) return;
    k = (k + richtung + tv_n) % tv_n;
    sender_aktiv = tv_idx[k];
    tv_seite = k / TV_SEITE;
    tv_autoplay = aktuell == &A_SPIELER;
    tvs_ereignis("sender", "{\"ereignis\":\"programmwechsel\",\"richtung\":%d,\"name\":\"%s\",\"bild\":%d}", richtung,
                 tvs_json(sender->s[sender_aktiv].name), tv_autoplay);
    wechsle(&A_SENDER, aktuell == &A_SPIELER ? SE_BILD : fokus);
}

/* Startkachel Fernsehen: zuletzt gesehener Sender (sonst der erste Fernsehsender) mit Bild; ohne Sender die Liste */
static void tv_fernsehen(void)
{
    tv_modus = 0;
    tv_seite = 0;
    tv_filter();
    if(!tv_bereit() || !tv_n) { wechsle(&A_TV, 0); return; }
    int k = tv_letzter();
    if(k < 0 || sender->s[k].art != TVS_DIENST_TV) k = tv_idx[0];
    sender_aktiv = k;
    tv_autoplay = 1;
    wechsle(&A_SENDER, SE_BILD);
}

static int snd_taste(tvs_taste_t t)
{
    if(t != TVS_TASTE_SEITE_VOR && t != TVS_TASTE_SEITE_ZURUECK) return 0;
    tv_programm_wechsel(t == TVS_TASTE_SEITE_VOR ? 1 : -1);
    return 1;
}

static void snd_verlassen(void)
{
    pthread_mutex_lock(&abst_m);
    if(abst) { if(abst->fertig) free(abst); else abst->verworfen = 1; abst = NULL; }
    pthread_mutex_unlock(&abst_m);
    snd_status = snd_jetzt = snd_danach = snd_bild = NULL;
}
static void snd_zurueck(void)
{
    int k = 0;
    for(int i = 0; i < tv_n; i++) if(tv_idx[i] == sender_aktiv) k = i;
    wechsle(&A_TV, 2 + k % TV_SEITE);
}
static const ansicht_t A_SENDER = { "sender", "sender", snd_baue, snd_ok, snd_wert, snd_zurueck, snd_takt, snd_verlassen, 1, snd_taste };

/* ---------- Programmfuehrer ---------- */
static void epg_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 1);
    lv_obj_set_scrollable(r, true);
    lv_obj_set_style_pad_row(r, 6, 0);
    rollbereich = r;
    if(!tv_bereit() || sender_aktiv < 0) return;
    const tvs_sender_t *s = &sender->s[sender_aktiv];
    zeile(r, tx("sender"), s->name);
    const tvs_epg_ereignis_t *l[48];
    char t[340], a[8], b[8];
    pthread_mutex_lock(&epg_m);
    int n = tvs_epg_liste(programm, s, tvs_epg_uhr(programm), l, 48);
    for(int i = 0; i < n; i++) {
        uhrzeit(l[i]->beginn, a, sizeof(a));
        uhrzeit(l[i]->beginn + l[i]->dauer, b, sizeof(b));
        snprintf(t, sizeof(t), "%s\xE2\x80\x93%s  %s%s%s", a, b, l[i]->titel, l[i]->text[0] ? "\n" : "", l[i]->text);
        zeile(r, "", t);
    }
    tvs_ereignis("epg", "{\"sender\":\"%s\",\"eintraege\":%d,\"erster\":\"%s\",\"letzter\":\"%s\"}", tvs_json(s->name), n,
                 tvs_json(n ? l[0]->titel : ""), tvs_json(n ? l[n - 1]->titel : ""));
    pthread_mutex_unlock(&epg_m);
    if(!n) zeile(r, "", tx("epg_leer"));
}
static void epg_zurueck(void)
{
    if(epg_von_uebersicht) wechsle(&A_PROGRAMM, 0);
    else wechsle(&A_SENDER, SE_EPG);
}
static const ansicht_t A_EPG = { "epg", "programmfuehrer", epg_baue, NULL, NULL, epg_zurueck, NULL, NULL, 0, NULL };

/* ---------- Programmfuehrer aller Sender (Startkachel), verknuepft mit der echten Senderliste ---------- */
static int pg_idx[TVS_SENDER_MAX], pg_n, pg_seite;
static void pg_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 1);
    lv_obj_set_style_pad_row(r, 8, 0);
    if(!tv_bereit()) { zeile(r, "", tx("tv_kein_empfang")); zeile(r, "", tx("tv_kein_empfang_hinweis")); return; }
    pg_n = tvs_liste_filter(sender, -1, 0, pg_idx, TVS_SENDER_MAX);
    if(!pg_n) { zeile(r, "", tx("tv_keine_sender")); tvs_ereignis("programmuebersicht", "{\"sender\":0,\"mit_epg\":0}"); return; }
    int seiten = (pg_n + TV_SEITE - 1) / TV_SEITE;
    if(pg_seite >= seiten) pg_seite = seiten - 1;
    int h = einst->schrift_gross ? 92 : 78, mit = 0;     /* Platz fuer zwei Zeilen (lange Namen und Titel) */
    char t[300], a[8], b[8];
    pthread_mutex_lock(&epg_m);
    long long jetzt = tvs_epg_uhr(programm);
    for(int i = pg_seite * TV_SEITE; i < pg_n && i < (pg_seite + 1) * TV_SEITE; i++) {
        const tvs_sender_t *s = &sender->s[pg_idx[i]];
        const tvs_epg_ereignis_t *j = tvs_epg_jetzt(programm, s, jetzt), *d = tvs_epg_danach(programm, s, jetzt);
        if(j) { uhrzeit(j->beginn, a, sizeof(a)); mit++; }
        if(d) uhrzeit(d->beginn, b, sizeof(b));
        int k = snprintf(t, sizeof(t), "%s   \xC2\xB7   ", s->name);
        if(j) k += snprintf(t + k, sizeof(t) - (size_t)k, "%s %s", a, j->titel);
        else k += snprintf(t + k, sizeof(t) - (size_t)k, "%s", tx("epg_leer"));
        if(d && k < (int)sizeof(t)) snprintf(t + k, sizeof(t) - (size_t)k, "   \xC2\xB7   %s %s %s", tx("danach"), b, d->titel);
        element(r, t, 1100, h);
    }
    pthread_mutex_unlock(&epg_m);
    tvs_ereignis("programmuebersicht", "{\"sender\":%d,\"mit_epg\":%d,\"seite\":%d}", pg_n, mit, pg_seite + 1);
}
static void pg_ok(int i)
{
    int k = pg_seite * TV_SEITE + i;
    if(k >= pg_n) return;
    sender_aktiv = pg_idx[k];
    epg_von_uebersicht = 1;
    wechsle(&A_EPG, 0);
}
static int pg_taste(tvs_taste_t t)
{
    if(t != TVS_TASTE_SEITE_VOR && t != TVS_TASTE_SEITE_ZURUECK) return 0;
    int seiten = pg_n ? (pg_n + TV_SEITE - 1) / TV_SEITE : 1, neu = pg_seite + (t == TVS_TASTE_SEITE_VOR ? 1 : -1);
    if(neu >= 0 && neu < seiten) { pg_seite = neu; wechsle(&A_PROGRAMM, 0); }
    return 1;
}
static void pg_zurueck(void) { wechsle(&A_START, S_PROGRAMM); }
static const ansicht_t A_PROGRAMM = { "programmuebersicht", "programmfuehrer", pg_baue, pg_ok, NULL, pg_zurueck, NULL, NULL, 1, pg_taste };

/* ---------- Smart-Apps: ehrlicher Stand ---------- */
static void apps_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 1);
    lv_obj_set_style_pad_row(r, 10, 0);
    zeile(r, "", tx("apps_stand"));
    zeile(r, "", tx("apps_eingebaut"));
    tvs_ereignis("smart_apps", "{\"apps\":0}");
}
static void apps_zurueck(void) { wechsle(&A_START, S_APPS); }
static const ansicht_t A_APPS = { "smart_apps", "smart_apps", apps_baue, NULL, NULL, apps_zurueck, NULL, NULL, 0, NULL };

/* ---------- Empfangsdiagnose ---------- */
static lv_obj_t *diag_zeilen[8];
static void diag_fuelle(void)
{
    if(!diag_zeilen[0] || !tv_bereit()) return;
    tvs_empfangsstatus_t es = { 0, -1, -1, -1, -1 };
    if(pthread_mutex_trylock(&tuner_m) != 0) return;   /* Suchlauf oder Abstimmen laeuft: spaeter */
    int ok = hal->empfang->status(hal->tuner, &es) == 0;
    long crc = hal->empfang->crc_fehler(hal->tuner);
    pthread_mutex_unlock(&tuner_m);
    char t[160];
    snprintf(t, sizeof(t), "%s", ok ? tx(es.sperre ? "ja" : "nein") : "-");
    lv_label_set_text_fmt(diag_zeilen[0], "%s: %s", tx("sperre"), t);
    if(es.signal_prozent >= 0) snprintf(t, sizeof(t), "%d %%", es.signal_prozent); else snprintf(t, sizeof(t), "-");
    lv_label_set_text_fmt(diag_zeilen[1], "%s: %s", tx("signal"), t);
    if(es.snr_zehntel_db >= 0) snprintf(t, sizeof(t), "%d,%d dB", es.snr_zehntel_db / 10, es.snr_zehntel_db % 10); else snprintf(t, sizeof(t), "-");
    lv_label_set_text_fmt(diag_zeilen[2], "%s: %s", tx("snr"), t);
    if(es.ber >= 0) snprintf(t, sizeof(t), "%ld", es.ber); else snprintf(t, sizeof(t), "-");
    lv_label_set_text_fmt(diag_zeilen[3], "%s: %s", tx("ber"), t);
    if(es.fehlerbloecke >= 0) snprintf(t, sizeof(t), "%ld", es.fehlerbloecke); else snprintf(t, sizeof(t), "-");
    lv_label_set_text_fmt(diag_zeilen[4], "%s: %s", tx("fehlerbloecke"), t);
    lv_label_set_text_fmt(diag_zeilen[5], "%s: %ld", tx("crc_fehler"), crc);
    setze_text(diag_zeilen[6], es.sperre ? "" : tx("empfang_kein_hinweis"));
    static int gemeldet;
    if(!gemeldet++) tvs_ereignis("empfangsdiagnose", "{\"sperre\":%d,\"signal\":%d,\"snr_zehntel_db\":%d,\"ber\":%ld,\"fehlerbloecke\":%ld,\"crc\":%ld}",
                                es.sperre, es.signal_prozent, es.snr_zehntel_db, es.ber, es.fehlerbloecke, crc);
}
static void diag_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 1);
    lv_obj_set_style_pad_row(r, 8, 0);
    memset(diag_zeilen, 0, sizeof(diag_zeilen));
    if(!tv_bereit() || sender_aktiv < 0) { zeile(r, "", tx("tv_kein_empfang")); return; }
    const tvs_sender_t *s = &sender->s[sender_aktiv];
    char t[160];
    snprintf(t, sizeof(t), "%s (%s)", hal->empfang->name(hal->tuner), hal->empfang->art);
    zeile(r, tx("empfangsteil"), t);
    uint32_t f = s->abstimmung.frequenz_khz;
    if(tvs_system_weg(s->abstimmung.system) == TVS_WEG_SATELLIT)
        snprintf(t, sizeof(t), "%s, %s, %u,%03u GHz %c", s->name, tvs_system_name(s->abstimmung.system), f / 1000000, (f / 1000) % 1000,
                 s->abstimmung.polarisation ? s->abstimmung.polarisation : '-');
    else
        snprintf(t, sizeof(t), "%s, %s, %u,%03u MHz", s->name, tvs_system_name(s->abstimmung.system), f / 1000, f % 1000);
    zeile(r, tx("sender"), t);
    for(int i = 0; i < 7; i++) diag_zeilen[i] = zeile(r, "", "");
    diag_fuelle();
}
static void diag_verlassen(void) { memset(diag_zeilen, 0, sizeof(diag_zeilen)); }
static void diag_zurueck(void) { wechsle(&A_SENDER, SE_DIAG); }
static const ansicht_t A_DIAG = { "empfangsdiagnose", "empfangsdiagnose", diag_baue, NULL, NULL, diag_zurueck, diag_fuelle, diag_verlassen, 0, NULL };

/* ---------- Sendersuchlauf ---------- */
enum { F_WEG, F_ART, F_FREQ, F_SR, F_POL, F_SYS, F_POS, F_START, F_ANZAHL };
static const uint32_t SR_SAT[] = { 22000000, 27500000, 29700000, 30000000, 23000000, 27000000 };
static const uint32_t SR_KABEL[] = { 6900000, 6875000, 6111000, 5900000 };
static const tvs_modulation_t MOD_KABEL[] = { TVS_MOD_AUTO, TVS_MOD_QAM64, TVS_MOD_QAM256 };
static struct {
    tvs_weg_t weg;
    int manuell;
    uint32_t freq[TVS_WEG_ANZAHL];
    int sr_i, pol_v, sys_alt, mod_i, pos;  /* sys_alt: 0 = S2/T2, 1 = S/T; pos 4 = ohne DiSEqC */
    int initialisiert;
} su;
static int su_feld[MAX_ELEMENTE];
static lv_obj_t *su_status;

typedef struct {
    tvs_suchauftrag_t a;
    tvs_suchstand_t st;
    tvs_senderliste_t *ergebnis;
    tvs_epg_t *epg;
    int fertig, r;
    unsigned long beginn;
} suche_t;
static suche_t *such;                   /* laufender oder fertiger Suchlauf */
static char su_ergebnis[200];

static int weg_moeglich(tvs_weg_t w)
{
    unsigned s = tv_bereit() ? hal->empfang->systeme(hal->tuner) : 0;
    switch(w) {
        case TVS_WEG_SATELLIT: return (s & (TVS_SYS_BIT(TVS_SYS_DVBS) | TVS_SYS_BIT(TVS_SYS_DVBS2))) != 0;
        case TVS_WEG_KABEL: return (s & TVS_SYS_BIT(TVS_SYS_DVBC)) != 0;
        case TVS_WEG_ANTENNE: return (s & (TVS_SYS_BIT(TVS_SYS_DVBT) | TVS_SYS_BIT(TVS_SYS_DVBT2))) != 0;
        default: return 0;              /* DAB: keine Treiberschnittstelle umgesetzt */
    }
}

static void su_init(void)
{
    if(su.initialisiert) return;
    su.initialisiert = 1;
    su.weg = TVS_WEG_DAB;
    for(int w = TVS_WEG_SATELLIT; w <= TVS_WEG_ANTENNE; w++) if(weg_moeglich((tvs_weg_t)w) && su.weg == TVS_WEG_DAB) su.weg = (tvs_weg_t)w;
    /* Startwerte aus dem Profil (Testanlage) oder neutrale Vorgaben */
    su.freq[TVS_WEG_SATELLIT] = (uint32_t)tvs_profil_zahl(hal->profil, "empfang.start.satellit", 11000000);
    su.freq[TVS_WEG_KABEL] = (uint32_t)tvs_profil_zahl(hal->profil, "empfang.start.kabel", 114000);
    su.freq[TVS_WEG_ANTENNE] = (uint32_t)tvs_profil_zahl(hal->profil, "empfang.start.antenne", 474000);
    su.pol_v = !strcmp(tvs_profil_wert(hal->profil, "empfang.start.polarisation", "H"), "V");
    su.pos = 0;
}

static int su_hat(int f)
{
    tvs_weg_t w = su.weg;
    int sat = w == TVS_WEG_SATELLIT;
    switch(f) {
        case F_WEG: return 1;
        case F_ART: return w != TVS_WEG_DAB;
        case F_FREQ: return w != TVS_WEG_DAB && (sat || su.manuell);
        case F_SR: return (sat || (w == TVS_WEG_KABEL && su.manuell));
        case F_POL: case F_POS: return sat;
        case F_SYS: return (sat || su.manuell) && w != TVS_WEG_DAB;
        case F_START: return w != TVS_WEG_DAB;
        default: return 0;
    }
}

static void su_text(int f, char *t, size_t n)
{
    static const char *const WEG[] = { "satellit", "kabel", "antenne", "dab" };
    uint32_t fr = su.freq[su.weg];
    switch(f) {
        case F_WEG:
            snprintf(t, n, "%s: %s%s   \xE2\x97\x82 \xE2\x96\xB8", tx("empfangsweg"), tx(WEG[su.weg]), weg_moeglich(su.weg) ? "" : tx("weg_nicht"));
            break;
        case F_ART:
            snprintf(t, n, "%s: %s", tx("suchart"), tx(su.manuell ? "manuell" : su.weg == TVS_WEG_SATELLIT ? "netzsuche" : "automatisch"));
            break;
        case F_FREQ:
            if(su.weg == TVS_WEG_SATELLIT) snprintf(t, n, "%s: %u,%03u GHz", tx("frequenz"), fr / 1000000, (fr / 1000) % 1000);
            else snprintf(t, n, "%s: %u,%03u MHz", tx("frequenz"), fr / 1000, fr % 1000);
            break;
        case F_SR:
            snprintf(t, n, "%s: %u kSym/s", tx("symbolrate"), su.weg == TVS_WEG_SATELLIT ? SR_SAT[su.sr_i % 6] / 1000 : SR_KABEL[su.sr_i % 4] / 1000);
            break;
        case F_POL: snprintf(t, n, "%s: %s", tx("polarisation"), tx(su.pol_v ? "vertikal" : "horizontal")); break;
        case F_SYS:
            if(su.weg == TVS_WEG_KABEL) snprintf(t, n, "%s: %s", tx("modulation"), su.mod_i ? tvs_modulation_name(MOD_KABEL[su.mod_i]) : tx("automatisch"));
            else snprintf(t, n, "%s: %s", tx("uebertragung"), su.weg == TVS_WEG_SATELLIT ? (su.sys_alt ? "DVB-S" : "DVB-S2") : (su.sys_alt ? "DVB-T" : "DVB-T2"));
            break;
        case F_POS:
            if(su.pos < 4) snprintf(t, n, "%s: %c (DiSEqC %d/4)", tx("position"), 'A' + su.pos, su.pos + 1);
            else snprintf(t, n, "%s: %s", tx("position"), tx("ohne_diseqc"));
            break;
        case F_START: snprintf(t, n, "%s", tx("suchlauf_starten")); break;
        default: t[0] = 0;
    }
}

static void su_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 1);
    lv_obj_set_style_pad_row(r, 8, 0);
    int h = einst->schrift_gross ? 56 : 48;
    char t[200];
    su_status = NULL;
    if(!tv_bereit()) { zeile(r, "", tx("tv_kein_empfang")); return; }
    su_init();
    if(such) {                          /* laufend oder fertig */
        su_status = zeile(r, "", such->fertig ? su_ergebnis : tx("suchlauf_laeuft"));
        element(r, tx(such->fertig ? "zur_liste" : "abbrechen"), 820, h);
        if(such->fertig) element(r, tx("neuer_suchlauf"), 820, h);
        return;
    }
    int k = 0;
    for(int f = 0; f < F_ANZAHL; f++) {
        if(!su_hat(f)) continue;
        su_text(f, t, sizeof(t));
        element(r, t, 820, h);
        su_feld[k++] = f;
    }
    if(su.weg == TVS_WEG_DAB) zeile(r, "", tx("dab_hinweis"));
    else if(su.weg == TVS_WEG_SATELLIT) zeile(r, "", tx("sat_hinweis"));
}

static void su_aktualisiere(void)
{
    char t[200];
    for(int i = 0; i < anzahl; i++) { su_text(su_feld[i], t, sizeof(t)); setze_element(i, t); }
}

static void su_frequenz(int r, int gross)
{
    uint32_t *f = &su.freq[su.weg];
    if(su.weg == TVS_WEG_SATELLIT) {
        long neu = (long)*f + r * (gross ? 100000L : 1000L);
        if(tvs_frequenz_gueltig(TVS_WEG_SATELLIT, (uint32_t)neu)) *f = (uint32_t)neu;
    } else if(su.weg == TVS_WEG_KABEL) {
        long neu = (long)*f + r * (gross ? 80000L : 8000L);
        if(neu >= 114000 && neu <= 858000) *f = (uint32_t)neu;
    } else if(su.weg == TVS_WEG_ANTENNE) {
        /* Kanalraster: VHF 177,5..226,5 MHz (7 MHz), UHF 474..858 MHz (8 MHz) */
        for(int k = 0; k < (gross ? 10 : 1); k++) {
            uint32_t v = *f;
            if(r > 0) v = v >= 474000 ? v + 8000 : v >= 226500 ? 474000 : v + 7000;
            else v = v > 474000 ? v - 8000 : v == 474000 ? 226500 : v > 177500 ? v - 7000 : v;
            if(v <= 858000) *f = v;
        }
    }
}

static void su_wert(int i, int r)
{
    if(such || i >= anzahl) return;
    switch(su_feld[i]) {
        case F_WEG: {
            int w = su.weg;
            do w = (w + r + TVS_WEG_ANZAHL) % TVS_WEG_ANZAHL; while(!weg_moeglich((tvs_weg_t)w) && w != TVS_WEG_DAB);
            su.weg = (tvs_weg_t)w;
            su.sr_i = su.sys_alt = su.mod_i = 0;
            wechsle(&A_SUCHE, 0);
            return;
        }
        case F_ART: su.manuell = !su.manuell; wechsle(&A_SUCHE, 1); return;
        case F_FREQ: su_frequenz(r, 0); break;
        case F_SR: su.sr_i = (su.sr_i + r + (su.weg == TVS_WEG_SATELLIT ? 6 : 4)) % (su.weg == TVS_WEG_SATELLIT ? 6 : 4); break;
        case F_POL: su.pol_v = !su.pol_v; break;
        case F_SYS: if(su.weg == TVS_WEG_KABEL) su.mod_i = (su.mod_i + r + 3) % 3; else su.sys_alt = !su.sys_alt; break;
        case F_POS: su.pos = (su.pos + r + 5) % 5; break;
        default: return;
    }
    su_aktualisiere();
}

static void *such_faden(void *arg)
{
    suche_t *s = arg;
    pthread_mutex_lock(&tuner_m);
    s->r = tvs_suchlauf(hal->empfang, hal->tuner, &s->a, &s->st, s->ergebnis, s->epg);
    pthread_mutex_unlock(&tuner_m);
    __atomic_store_n(&s->fertig, 1, __ATOMIC_RELEASE);
    return NULL;
}

static void su_starten(void)
{
    if(!weg_moeglich(su.weg)) { snprintf(meldung, sizeof(meldung), "%s", tx("weg_nicht")); setze_hinweis(meldung); meldung[0] = 0; return; }
    suche_t *s = calloc(1, sizeof(*s));
    if(s) { s->ergebnis = calloc(1, sizeof(*s->ergebnis)); s->epg = calloc(1, sizeof(*s->epg)); }
    if(!s || !s->ergebnis || !s->epg) { if(s) { free(s->ergebnis); free(s->epg); } free(s); return; }
    tvs_suchauftrag_t *a = &s->a;
    a->weg = su.weg;
    int sat = su.weg == TVS_WEG_SATELLIT;
    a->art = su.manuell ? TVS_SUCHE_MANUELL : sat ? TVS_SUCHE_NETZ : TVS_SUCHE_AUTOMATISCH;
    a->warte_sperre_ms = tvs_profil_zahl(hal->profil, "empfang.warte_sperre_ms", 1500);
    a->warte_tabelle_ms = tvs_profil_zahl(hal->profil, "empfang.warte_tabelle_ms", 2500);
    a->mit_epg = 1;
    tvs_lnb_universal(&a->lnb, sat && su.pos < 4 ? su.pos : -1);
    tvs_abstimmung_t *m = &a->manuell;
    m->frequenz_khz = su.freq[su.weg];
    m->modulation = TVS_MOD_AUTO;
    m->plp = -1;
    if(sat) {
        m->system = su.sys_alt ? TVS_SYS_DVBS : TVS_SYS_DVBS2;
        m->symbolrate = SR_SAT[su.sr_i % 6];
        m->polarisation = su.pol_v ? 'V' : 'H';
    } else if(su.weg == TVS_WEG_KABEL) {
        m->system = TVS_SYS_DVBC;
        m->symbolrate = SR_KABEL[su.sr_i % 4];
        m->modulation = MOD_KABEL[su.mod_i];
    } else {
        m->system = su.sys_alt ? TVS_SYS_DVBT : TVS_SYS_DVBT2;
        m->bandbreite_hz = m->frequenz_khz >= 474000 ? 8000000 : 7000000;
    }
    tv_lnb = a->lnb;
    s->beginn = tvs_uptime_ms();
    such = s;
    pthread_t f;
    pthread_attr_t at;
    pthread_attr_init(&at);
    pthread_attr_setdetachstate(&at, PTHREAD_CREATE_DETACHED);
    int ok = pthread_create(&f, &at, such_faden, s) == 0;
    pthread_attr_destroy(&at);
    tvs_ereignis("suchlauf", "{\"ereignis\":\"start\",\"weg\":\"%s\",\"art\":\"%s\",\"frequenz_khz\":%u,\"system\":\"%s\",\"diseqc\":%d,\"faden\":%d}",
                 tvs_weg_kurz(su.weg), a->art == TVS_SUCHE_MANUELL ? "manuell" : a->art == TVS_SUCHE_NETZ ? "netz" : "automatisch",
                 m->frequenz_khz, tvs_system_kurz(m->system), a->lnb.diseqc, ok);
    if(!ok) { s->fertig = 1; snprintf(s->st.grund, sizeof(s->st.grund), "empfang_speicher"); }
    wechsle(&A_SUCHE, 0);
}

static void su_takt(void)
{
    if(!such || !su_status) return;
    char t[200];
    if(!__atomic_load_n(&such->fertig, __ATOMIC_ACQUIRE)) {
        tvs_suchstand_t *st = &such->st;
        snprintf(t, sizeof(t), "%s  \xC2\xB7  %s %d/%d  \xC2\xB7  %u,%03u MHz  \xC2\xB7  %s  \xC2\xB7  %s: %d TV, %d Radio", tx("suchlauf_laeuft"),
                 tx("schritt"), st->schritt, st->schritte, st->frequenz_khz / 1000, st->frequenz_khz % 1000,
                 st->sperre ? tx("eingerastet") : tx("kein_signal"), tx("gefunden"), st->tv, st->radio);
        setze_text(su_status, t);
        return;
    }
    if(su_ergebnis[0]) return;          /* schon uebernommen */
    tvs_suchstand_t *st = &such->st;
    int neu = 0;
    if(such->r == 0 || such->ergebnis->n > 0) {
        if(such->a.art == TVS_SUCHE_AUTOMATISCH || such->a.art == TVS_SUCHE_NETZ) {
            if(such->ergebnis->n > 0) tvs_liste_entferne_weg(sender, such->a.weg);
        }
        for(int i = 0; i < such->ergebnis->n; i++) if(tvs_liste_neu(sender, &such->ergebnis->s[i]) >= 0) neu++;
        tvs_liste_sortiere(sender);
        pthread_mutex_lock(&epg_m);
        for(int i = 0; i < such->epg->n; i++) tvs_epg_neu(programm, &such->epg->e[i]);
        if(such->epg->zeit_strom) { programm->zeit_strom = such->epg->zeit_strom; programm->zeit_lokal_ms = such->epg->zeit_lokal_ms; }
        pthread_mutex_unlock(&epg_m);
        if(neu) tv_speichern();
    }
    unsigned long dauer = tvs_uptime_ms() - such->beginn;
    if(st->grund[0] && strcmp(st->grund, "empfang_abgebrochen"))
        snprintf(su_ergebnis, sizeof(su_ergebnis), "%s: %s", tx("suchlauf_fehler"), tx(st->grund));
    else
        snprintf(su_ergebnis, sizeof(su_ergebnis), "%s%s: %d %s, %d %s, %d %s, %d %s%s%s", tx("suchlauf_fertig"),
                 st->grund[0] ? tx("abgebrochen_klammer") : "", st->tv, tx("tv_sender"), st->radio, tx("radio_sender"), st->transponder,
                 tx("transponder"), st->ohne_signal, tx("ohne_signal"), st->datenfehler ? ", " : "",
                 st->datenfehler ? tx("datenfehler") : "");
    tvs_ereignis("suchlauf", "{\"ereignis\":\"ende\",\"weg\":\"%s\",\"r\":%d,\"grund\":\"%s\",\"tv\":%d,\"radio\":%d,\"transponder\":%d,"
                 "\"ohne_signal\":%d,\"datenfehler\":%d,\"schritte\":%d,\"netz\":\"%s\",\"uebernommen\":%d,\"liste\":%d,\"epg\":%d,\"dauer_ms\":%lu}",
                 tvs_weg_kurz(such->a.weg), such->r, st->grund, st->tv, st->radio, st->transponder, st->ohne_signal, st->datenfehler,
                 st->schritte, tvs_json(st->netzname), neu, sender->n, programm->n, dauer);
    wechsle(&A_SUCHE, 0);
}

static void su_aufraeumen(void)
{
    if(!such || !such->fertig) return;
    free(such->ergebnis);
    free(such->epg);
    free(such);
    such = NULL;
    su_ergebnis[0] = 0;
}

static void su_ok(int i)
{
    if(such) {
        if(!such->fertig) { such->st.abbrechen = 1; setze_hinweis(tx("wird_abgebrochen")); return; }
        if(i == 0) { su_aufraeumen(); tv_modus = 0; tv_seite = 0; wechsle(&A_TV, 2); }
        else { su_aufraeumen(); wechsle(&A_SUCHE, 0); }
        return;
    }
    if(i < anzahl && su_feld[i] == F_START) su_starten();
    else if(i < anzahl && su_feld[i] != F_START) su_wert(i, 1);
}

static int su_taste(tvs_taste_t t)
{
    if(such || fokus >= anzahl || su_feld[fokus] != F_FREQ) return 0;
    if(t != TVS_TASTE_SEITE_VOR && t != TVS_TASTE_SEITE_ZURUECK) return 0;
    su_frequenz(t == TVS_TASTE_SEITE_VOR ? 1 : -1, 1);
    su_aktualisiere();
    return 1;
}

static void su_zurueck(void)
{
    if(such && !such->fertig) { such->st.abbrechen = 1; setze_hinweis(tx("wird_abgebrochen")); return; }
    su_aufraeumen();
    wechsle(&A_TV, 1);
}
static const ansicht_t A_SUCHE = { "suchlauf", "suchlauf", su_baue, su_ok, su_wert, su_zurueck, su_takt, NULL, 1, su_taste };

/* ---------- Ersteinrichtung: vorhandene Tuner erkennen, passende Suchlaeufe anbieten ---------- */
#define EINRICHTUNGSDATEI "einrichtung.conf"
static int einrichtung_stand = -1;      /* -1 unbekannt, 0 offen, 1 erledigt */
static tvs_weg_t ein_wege[TVS_WEG_ANZAHL];
static int ein_n;
static int weg_moeglich(tvs_weg_t w);
static int einrichtung_offen(void)
{
    if(einrichtung_stand < 0) {
        char *t = hal->speicher ? hal->speicher->lies(EINRICHTUNGSDATEI) : NULL;
        einrichtung_stand = t != NULL;
        free(t);
    }
    return einrichtung_stand == 0;
}
static void einrichtung_fertig(const char *wie)
{
    char t[64];
    snprintf(t, sizeof(t), "einrichtung=%s\n", wie);
    if(hal->speicher) hal->speicher->schreibe_atomar(EINRICHTUNGSDATEI, t);
    einrichtung_stand = 1;
    tvs_ereignis("einrichtung", "{\"ereignis\":\"fertig\",\"wie\":\"%s\"}", wie);
}
static void ein_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 1);
    lv_obj_set_style_pad_row(r, 10, 0);
    int h = einst->schrift_gross ? 58 : 50;
    char t[200], liste[96] = "";
    ein_n = 0;
    if(tv_bereit())
        for(int w = TVS_WEG_SATELLIT; w <= TVS_WEG_ANTENNE; w++)
            if(weg_moeglich((tvs_weg_t)w)) {
                ein_wege[ein_n++] = (tvs_weg_t)w;
                size_t k = strlen(liste);
                snprintf(liste + k, sizeof(liste) - k, "%s\"%s\"", k ? "," : "", tvs_weg_kurz((tvs_weg_t)w));
            }
    if(!ein_n) {
        snprintf(t, sizeof(t), "%s (%s)", tx("ein_kein_tuner"), hal->status[TVS_MODUL_EMPFANG].grund);
        zeile(r, "", t);
        element(r, tx("weiter"), 820, h);
    } else {
        snprintf(t, sizeof(t), "%s: %s", tx("ein_tuner"), hal->empfang->name(hal->tuner));
        zeile(r, "", t);
        zeile(r, "", tx("ein_frage"));
        for(int i = 0; i < ein_n; i++) {
            static const char *const W[] = { "ein_satellit", "ein_kabel", "ein_antenne" };
            element(r, tx(W[ein_wege[i]]), 820, h);
        }
        element(r, tx("spaeter"), 820, h);
    }
    if(!weg_moeglich(TVS_WEG_DAB)) zeile(r, "", tx("ein_dab"));
    tvs_ereignis("einrichtung", "{\"ereignis\":\"anzeige\",\"tuner\":%d,\"wege\":[%s]}", ein_n > 0, liste);
}
static void ein_ok(int i)
{
    if(i < ein_n) {
        einrichtung_fertig(tvs_weg_kurz(ein_wege[i]));
        su_init();
        su.weg = ein_wege[i];
        su.manuell = 0;
        su_starten();
        return;
    }
    einrichtung_fertig(ein_n ? "spaeter" : "ohne_tuner");
    wechsle(&A_START, 0);
}
static void ein_zurueck(void) { ein_ok(ein_n); }
static int ein_taste(tvs_taste_t t)
{
    if(t != TVS_TASTE_START) return 0;
    ein_ok(ein_n);                      /* Starttaste: Einrichtung ueberspringen, nichts vortaeuschen */
    return 1;
}
/* Wer die Ersteinrichtung auf anderem Weg verlaesst (z. B. Menuetaste), hat sie verschoben: sie erscheint nicht erneut. */
static void ein_verlassen(void) { if(einrichtung_stand == 0) einrichtung_fertig(ein_n ? "spaeter" : "ohne_tuner"); }
static const ansicht_t A_EINRICHTUNG = { "einrichtung", "einrichtung", ein_baue, ein_ok, NULL, ein_zurueck, NULL, ein_verlassen, 1, ein_taste };
