package tvsmarttv.app;

import android.view.View;

/** Web-Oberfläche oder nativer Rückfall. */
interface Oberflaeche {
    View ansicht();

    void druecke(String taste);

    void aktualisiere();

    void schliesse();
}
