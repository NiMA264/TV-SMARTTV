package tvsmarttv.app;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.TextView;
import android.widget.Toast;
import android.widget.VideoView;

import java.io.InputStream;
import java.util.Locale;

/** Einfacher Spieler für Einträge der Medienbibliothek. Nicht exportiert. */
public final class SpielerActivity extends Activity {

    static final String ART = "art";
    private static final int MAX_KANTE = 1920;

    private VideoView video;

    @Override
    protected void onCreate(Bundle zustand) {
        super.onCreate(zustand);
        Uri uri = getIntent().getData();
        String art = getIntent().getStringExtra(ART);
        if (uri == null) {
            finish();
            return;
        }
        FrameLayout flaeche = new FrameLayout(this);
        flaeche.setBackgroundColor(Color.BLACK);
        setContentView(flaeche);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        FrameLayout.LayoutParams mitte = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT, Gravity.CENTER);
        if ("bild".equals(art)) {
            Bitmap bild = ladeBild(uri);
            if (bild == null) {
                melde();
                return;
            }
            ImageView v = new ImageView(this);
            v.setImageBitmap(bild);
            v.setContentDescription("bild");
            flaeche.addView(v, mitte);
            Log.i("TVSMARTTV", "Medium bereit: bild");
            return;
        }

        video = new VideoView(this);
        flaeche.addView(video, mitte);
        if ("musik".equals(art)) {
            TextView note = new TextView(this);
            note.setText(Texte.text(sprache(), "musik"));
            note.setTextColor(Color.WHITE);
            note.setTextSize(32);
            note.setGravity(Gravity.CENTER);
            flaeche.addView(note, mitte);
        }
        final String gespielt = art;
        video.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {
            @Override
            public void onPrepared(MediaPlayer mp) {
                video.start();
                Log.i("TVSMARTTV", "Medium bereit: " + gespielt);
            }
        });
        video.setOnErrorListener(new MediaPlayer.OnErrorListener() {
            @Override
            public boolean onError(MediaPlayer mp, int was, int extra) {
                melde();
                return true;
            }
        });
        video.setVideoURI(uri);
    }

    private String sprache() {
        return getSharedPreferences("runtime", MODE_PRIVATE).getString("sprache", Locale.getDefault().getLanguage());
    }

    private void melde() {
        Toast.makeText(this, Texte.text(sprache(), "fehler"), Toast.LENGTH_LONG).show();
        finish();
    }

    /** Verkleinert beim Dekodieren, sonst reißen große Fotos schwache Geräte mit. */
    private Bitmap ladeBild(Uri uri) {
        try {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                BitmapFactory.decodeStream(in, null, o);
            }
            o.inSampleSize = 1;
            while (Math.max(o.outWidth, o.outHeight) / o.inSampleSize > MAX_KANTE) {
                o.inSampleSize *= 2;
            }
            o.inJustDecodeBounds = false;
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                return BitmapFactory.decodeStream(in, null, o);
            }
        } catch (Exception | OutOfMemoryError fehler) {
            return null;
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int code = e.getKeyCode();
        boolean ok = code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_ENTER
                || code == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
        if (ok && video != null) {
            if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) {
                if (video.isPlaying()) {
                    video.pause();
                } else {
                    video.start();
                }
            }
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    @Override
    protected void onStop() {
        if (video != null) {
            video.stopPlayback();
        }
        super.onStop();
        finish();
    }
}
