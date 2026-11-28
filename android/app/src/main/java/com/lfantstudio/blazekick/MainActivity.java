package com.lfantstudio.blazekick;

import android.app.Activity;
import android.content.Context;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;

/** The game itself lives on GitHub Pages; this app is its own window onto it (WebView, not Chrome/TWA, so Play counts the playtime as the app itself). */
public class MainActivity extends Activity {
    static final String URL = "https://elefantistvan-creator.github.io/blaze-kick-game/?app=1";
    WebView web;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xFF000000);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);   // game sounds start without an extra tap
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "BKApp");
        if (b != null) web.restoreState(b); else web.loadUrl(URL);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        hideBars();
    }

    /** Back: the page decides (pause / close a menu); on the main menu the app closes. */
    void handleBack() {
        web.evaluateJavascript("(window.bkBack&&window.bkBack())?'1':'0'", v -> {
            if (v == null || !v.contains("1")) finish();
        });
    }
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { handleBack(); }

    void hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
    }
    @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) hideBars(); }
    @Override protected void onPause() { super.onPause(); web.evaluateJavascript("window.bkAppPause&&window.bkAppPause()", null); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); web.saveState(o); }

    class Bridge {
        /** pattern: JSON list of ms, e.g. "[22,30,45]" = vibrate, pause, vibrate (same as navigator.vibrate) */
        @JavascriptInterface public void vibrate(String pattern) {
            Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (v == null || pattern == null) return;
            String[] p = pattern.replaceAll("[^0-9,]", "").split(",");
            long[] t = new long[p.length + 1];
            int total = 0;
            for (int i = 0; i < p.length; i++) {
                try { t[i + 1] = Math.max(0, Math.min(1000, Long.parseLong(p[i]))); } catch (Exception e) { t[i + 1] = 0; }
                total += t[i + 1];
            }
            if (total <= 0) { v.cancel(); return; }
            if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(t, -1));
            else v.vibrate(t, -1);
        }
        @JavascriptInterface public void exit() { runOnUiThread(MainActivity.this::finish); }
        @JavascriptInterface public boolean isApp() { return true; }
    }
}
