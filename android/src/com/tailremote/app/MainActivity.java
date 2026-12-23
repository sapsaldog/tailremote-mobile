package com.tailremote.app;

import android.Manifest;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.text.TextUtils;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/**
 * Экран сеанса: полноэкранный WebView с веб-просмотрщиком TailRemote.
 * Запускается из главного меню (HomeActivity) с адресом сервера.
 * Настройки доступны через вкладку, инжектированную в страницу (assets/settings-tab.js).
 */
public class MainActivity extends Activity {

    static final String PREFS = "tailremote";
    static final String KEY_SERVER = "server";
    static final String KEY_SAVED = "saved";
    static final String KEY_KEEP_SCREEN_ON = "keepScreenOn";
    static final String KEY_IGNORE_SSL = "ignoreSslErrors";
    static final String KEY_PIN_PREFIX = "pin://";
    public static final String EXTRA_SERVER = "server";
    /** Port of a host in the local network; the host serves it as plain http. */
    private static final int LAN_PORT = 7444;

    private static final int REQ_FILE = 102;
    private static final int REQ_SCAN = 103;
    private static final int REQ_STORAGE = 104;

    private WebView webView;
    private FrameLayout rootLayout;
    private View failBar;
    private TextView failText;
    private SharedPreferences prefs;
    private String i18nJs;
    private String settingsJs;
    private String gameJs;
    private byte[] viewerKo;
    private boolean overlayOpen;
    private boolean gameMode;
    private boolean injectedForCurrentLoad;
    private String lastError = "";
    private ValueCallback<Uri[]> filePathCallback;
    // origin главной страницы (scheme://host:port) и флаг плашки — читаются и из потоков JS-моста
    private volatile String currentOrigin;
    private volatile boolean failBarVisible;
    private Button trustBtn;
    private android.window.OnBackInvokedCallback backCallback;
    private String pendingTrustOrigin;
    private String pendingTrustFingerprint;
    // отложенная загрузка (ожидает разрешение на запись на API 26–28)
    private String pendingDownloadUrl;
    private String pendingDownloadUserAgent;
    private String pendingDownloadDisposition;
    private String pendingDownloadMime;

    // ---------------------------------------------------------------- lifecycle

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Свежий запуск без адреса сервера — показываем главное меню
        // (последние подключения), а не сразу трансляцию.
        String startServer = getIntent() != null ? getIntent().getStringExtra(EXTRA_SERVER) : null;
        if (TextUtils.isEmpty(startServer) && savedInstanceState == null) {
            startActivity(new Intent(this, HomeActivity.class));
            finish();
            return;
        }

        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        setDefaults();

        // корневой layout: WebView + верхняя плашка ошибки
        rootLayout = new FrameLayout(this);
        webView = createWebView();
        rootLayout.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        failBar = new LinearLayout(this);
        failBar.setId(View.generateViewId());
        ((LinearLayout) failBar).setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT);
        blp.topMargin = dp(44);
        blp.leftMargin = dp(10);
        blp.rightMargin = dp(10);
        failBar.setLayoutParams(blp);
        failBar.setVisibility(View.GONE);
        failBar.setBackgroundColor(0xF21C1C22);
        failBar.setPadding(dp(14), dp(10), dp(10), dp(10));

        failText = new TextView(this);
        failText.setTextColor(0xFFF4F4F5);
        failText.setTextSize(13);
        ((LinearLayout) failBar).addView(failText, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        LinearLayout failBtns = new LinearLayout(this);
        failBtns.setOrientation(LinearLayout.HORIZONTAL);
        failBtns.setGravity(android.view.Gravity.END);

        // «Доверить сертификат» — видна только при смене отпечатка (TOFU)
        trustBtn = new Button(this);
        trustBtn.setText(R.string.fail_trust);
        trustBtn.setTextSize(12);
        trustBtn.setAllCaps(false);
        trustBtn.setVisibility(View.GONE);
        trustBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                String origin = pendingTrustOrigin;
                String fp = pendingTrustFingerprint;
                pendingTrustOrigin = null;
                pendingTrustFingerprint = null;
                if (origin != null && fp != null) {
                    prefs.edit().putString(KEY_PIN_PREFIX + origin, fp).apply();
                }
                hideFail();
                reloadCurrent();
            }
        });
        failBtns.addView(trustBtn);

        Button retryBtn = new Button(this);
        retryBtn.setText(R.string.fail_retry);
        retryBtn.setTextSize(12);
        retryBtn.setAllCaps(false);
        retryBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { hideFail(); reloadCurrent(); }
        });
        failBtns.addView(retryBtn);

        Button browserBtn = new Button(this);
        browserBtn.setText(R.string.fail_browser);
        browserBtn.setTextSize(12);
        browserBtn.setAllCaps(false);
        browserBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                String s = getServer();
                if (!TextUtils.isEmpty(s)) openExternal(s);
            }
        });
        failBtns.addView(browserBtn);

        Button failBtn = new Button(this);
        failBtn.setText(R.string.fail_change_server);
        failBtn.setTextSize(12);
        failBtn.setAllCaps(false);
        failBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { openHome(); }
        });
        failBtns.addView(failBtn);
        ((LinearLayout) failBar).addView(failBtns);
        rootLayout.addView(failBar);

        setContentView(rootLayout);

        // the injected scripts use the language of the app, not the one the page finds
        String lang = getString(R.string.lang_code);
        i18nJs = loadAsset("i18n.js");
        if (i18nJs != null) i18nJs = "window.__trLang=" + JSONObject.quote(lang) + ";\n" + i18nJs;
        String pack = "ko".equals(lang) ? loadAsset("viewer-ko.json") : null;
        viewerKo = (pack != null ? pack : "{}").getBytes(StandardCharsets.UTF_8);
        settingsJs = loadAsset("settings-tab.js");
        gameJs = loadAsset("host-input.js") + "\n" + loadAsset("game-mode.js");

        if (!TextUtils.isEmpty(startServer)) {
            String url = normalizeUrl(startServer);
            if (url == null) {
                url = startServer;
            } else {
                prefs.edit().putString(KEY_SERVER, url).apply();
                remember(this, url);
            }
            webView.loadUrl(url);
        } else {
            // восстановление сеанса после пересоздания процесса
            String server = prefs.getString(KEY_SERVER, "");
            if (!TextUtils.isEmpty(server)) {
                webView.loadUrl(server);
            }
        }

        // API 33+: предикательная кнопка «назад» через OnBackInvokedDispatcher
        if (Build.VERSION.SDK_INT >= 33) {
            backCallback = new android.window.OnBackInvokedCallback() {
                @Override public void onBackInvoked() { handleBack(); }
            };
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback);
        }
    }

    /** Общая логика кнопки «назад»: настройки → игровой режим → скрыть плашку → выход. */
    private void handleBack() {
        if (overlayOpen || gameMode) {
            webView.evaluateJavascript("window.__trCloseSettings && window.__trCloseSettings();", null);
            overlayOpen = false;
            return;
        }
        if (failBarVisible) {
            hideFail();
        }
        finish();
    }

    /** Создаёт WebView со всей конфигурацией (используется и при восстановлении после падения renderer). */
    private WebView createWebView() {
        WebView wv = new WebView(this);
        WebSettings s = wv.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setLoadWithOverviewMode(false);
        s.setUseWideViewPort(false);
        // http-под ресурсами на https-странице не загружаем (сам вход по http:// — на выбор пользователя)
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        wv.setBackgroundColor(0xFF09090B);
        wv.setOverScrollMode(View.OVER_SCROLL_NEVER);
        // cookies для авторизации по токену
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(wv, true);
        // удалённая отладка WebView (chrome://inspect) — только в отладочных сборках
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        wv.setDownloadListener(new DownloadListener() {
            @Override public void onDownloadStart(String url, String userAgent,
                    String contentDisposition, String mimeType, long contentLength) {
                handleDownload(url, userAgent, contentDisposition, mimeType);
            }
        });
        wv.addJavascriptInterface(new WebAppBridge(this), "TailRemoteApp");
        wv.setWebViewClient(new ViewerClient());
        wv.setWebChromeClient(new ViewerChromeClient());
        return wv;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String server = intent != null ? intent.getStringExtra(EXTRA_SERVER) : null;
        if (!TextUtils.isEmpty(server)) {
            connectTo(server);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        applyKeepScreenOn();
        webView.onResume();
        applyImmersive();
    }

    @Override
    protected void onPause() {
        webView.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (backCallback != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backCallback);
            backCallback = null;
        }
        if (webView != null) {
            FrameLayout parent = (FrameLayout) webView.getParent();
            if (parent != null) parent.removeView(webView);
            webView.destroy();
        }
        super.onDestroy();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyImmersive();
    }

    @Override
    public void onBackPressed() {
        // API 33+ обрабатывается OnBackInvokedCallback (см. onCreate)
        if (Build.VERSION.SDK_INT >= 33) return;
        handleBack();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_SCAN) {
            if (resultCode == RESULT_OK && data != null) {
                String qr = data.getStringExtra(ScanActivity.EXTRA_QR);
                if (!TextUtils.isEmpty(qr)) {
                    final String js = "if(window.__trOnQrScanned)window.__trOnQrScanned("
                            + JSONObject.quote(qr) + ");";
                    webView.evaluateJavascript(js, null);
                }
            }
        } else if (requestCode == REQ_FILE) {
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                ClipData clip = data.getClipData();
                if (clip != null) {
                    List<Uri> uris = new ArrayList<>();
                    for (int i = 0; i < clip.getItemCount(); i++) {
                        Uri u = clip.getItemAt(i).getUri();
                        if (u != null) uris.add(u);
                    }
                    if (!uris.isEmpty()) results = uris.toArray(new Uri[0]);
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
            }
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
        }
    }

    // ---------------------------------------------------------------- настройки

    private void setDefaults() {
        SharedPreferences.Editor e = prefs.edit();
        if (!prefs.contains(KEY_KEEP_SCREEN_ON)) e.putBoolean(KEY_KEEP_SCREEN_ON, true);
        if (!prefs.contains(KEY_IGNORE_SSL)) e.putBoolean(KEY_IGNORE_SSL, true);
        e.apply();
    }

    String getServer() { return prefs.getString(KEY_SERVER, ""); }
    boolean getKeepScreenOn() { return prefs.getBoolean(KEY_KEEP_SCREEN_ON, true); }
    boolean getIgnoreSslErrors() { return prefs.getBoolean(KEY_IGNORE_SSL, true); }

    String getSavedServersJson() { return savedJson(this); }

    String getDiagnosticsJson() {
        try {
            JSONObject o = new JSONObject();
            o.put("server", getServer());
            o.put("lastError", lastError == null ? "" : lastError);
            o.put("failBarVisible", failBarVisible);
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    String getVersionName() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "1.0";
        }
    }

    void setOverlayOpen(boolean open) { overlayOpen = open; }

    /** Game mode: a thumb that starts at the edge of the screen must not count as the Back gesture. */
    void setGameMode(boolean on) {
        gameMode = on;
        if (Build.VERSION.SDK_INT >= 29) {
            Rect everywhere = new Rect(0, 0, 10000, 10000); // also after the phone was turned or unfolded
            webView.setSystemGestureExclusionRects(on ? Collections.singletonList(everywhere) : Collections.<Rect>emptyList());
        }
    }

    void onInjected() {
        injectedForCurrentLoad = true;
        hideFail();
    }

    void setSetting(String key, String value) {
        final boolean bool = "1".equals(value) || "true".equalsIgnoreCase(value);
        SharedPreferences.Editor e = prefs.edit();
        if (KEY_KEEP_SCREEN_ON.equals(key)) {
            e.putBoolean(key, bool);
            applyKeepScreenOn();
        } else if (KEY_IGNORE_SSL.equals(key)) {
            e.putBoolean(key, bool);
        }
        e.apply();
    }

    // ---------------------------------------------------------------- сервер

    void connectTo(String rawUrl) {
        String url = normalizeUrl(rawUrl);
        if (url == null) {
            toast(getString(R.string.connect_bad_url));
            return;
        }
        prefs.edit().putString(KEY_SERVER, url).apply();
        remember(this, url);
        injectedForCurrentLoad = false;
        hideFail();
        webView.loadUrl(url);
    }

    void forgetServer(String url) { forget(this, url); }

    static String savedJson(Context c) {
        String json = c.getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY_SAVED, "[]");
        return TextUtils.isEmpty(json) ? "[]" : json;
    }

    /** Добавляет/обновляет сервер в списке последних (дубликаты по хосту, свежий — первым). */
    static void remember(Context c, String url) {
        try {
            JSONArray arr = new JSONArray(savedJson(c));
            String key = serverKey(url);
            JSONArray out = new JSONArray();
            JSONObject entry = new JSONObject();
            entry.put("url", url);
            String host = url;
            try { host = Uri.parse(url).getHost(); } catch (Exception ignored) { }
            entry.put("name", host != null ? host : url);
            entry.put("last", System.currentTimeMillis());
            out.put(entry);
            for (int i = 0; i < arr.length() && out.length() < 8; i++) {
                JSONObject o = arr.getJSONObject(i);
                if (!serverKey(o.optString("url")).equals(key)) out.put(o);
            }
            c.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_SAVED, out.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    static void forget(Context c, String url) {
        try {
            JSONArray arr = new JSONArray(savedJson(c));
            JSONArray out = new JSONArray();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                if (!url.equals(o.optString("url"))) out.put(o);
            }
            c.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_SAVED, out.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    static String serverKey(String url) {
        try {
            Uri p = Uri.parse(url);
            String host = p.getHost();
            if (host == null) return url;
            return (p.getScheme() + "://" + host + ":" + p.getPort()).toLowerCase();
        } catch (Exception e) {
            return url;
        }
    }

    /** Удаляет все пробельные символы (включая табы и переводы строк) — для нормализации введённого адреса. */
    static String stripWhitespace(String s) {
        if (s == null) return null;
        StringBuilder sb = new StringBuilder(s.length());
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (!Character.isWhitespace(c)) sb.append(c);
        }
        return sb.toString();
    }

    /** A typed or scanned address → an http or https address; null if it is something else. */
    static String normalizeUrl(String raw) {
        if (raw == null) return null;
        String u = stripWhitespace(raw);
        if (u == null || u.isEmpty()) return null;
        int separator = u.indexOf("://");
        if (separator > 0) {
            // the QR code of a host is in capital letters: HTTP://192.0.2.5:7444/T/…
            String scheme = u.substring(0, separator).toLowerCase(Locale.ROOT);
            // явная чужая схема (ftp:// и т.п.) — не наш адрес
            if (!"http".equals(scheme) && !"https".equals(scheme)) return null;
            u = scheme + u.substring(separator);
        } else if (Uri.parse("https://" + u).getPort() == LAN_PORT) {
            u = "http://" + u;
        } else {
            u = "https://" + u;
        }
        // завершающий слэш не срезаем: путь может быть значимым
        try {
            Uri parsed = Uri.parse(u);
            if (parsed.getHost() == null) return null;
            String scheme = parsed.getScheme();
            if (!"http".equals(scheme) && !"https".equals(scheme)) return null;
            return u;
        } catch (Exception e) {
            return null;
        }
    }

    void reloadCurrent() {
        String server = getServer();
        if (!TextUtils.isEmpty(server)) {
            injectedForCurrentLoad = false;
            webView.loadUrl(server);
        }
    }

    // ---------------------------------------------------------------- UI

    void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }

    void openExternal(String url) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            startActivity(i);
        } catch (Exception e) {
            toast(getString(R.string.link_open_failed));
        }
    }

    private void openHome() {
        try {
            startActivity(new Intent(this, HomeActivity.class));
        } catch (Exception ignored) {
        }
        finish();
    }

    void launchScan() {
        try {
            startActivityForResult(new Intent(this, ScanActivity.class), REQ_SCAN);
        } catch (Exception e) {
            toast(getString(R.string.scanner_unavailable));
        }
    }

    private void applyKeepScreenOn() {
        // вызывается и из потока JS-моста — обновляем окно только в UI-потоке
        runOnUiThread(new Runnable() {
            @Override public void run() {
                if (getKeepScreenOn()) {
                    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } else {
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            }
        });
    }

    private void applyImmersive() {
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
    }

    private int dp(int v) {
        return Math.round(getResources().getDisplayMetrics().density * v);
    }

    private String loadAsset(String name) {
        try {
            InputStream is = getAssets().open(name);
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) > 0) bos.write(buf, 0, n);
            is.close();
            return bos.toString("UTF-8");
        } catch (Exception e) {
            Log.e("TailRemote", "asset not loaded: " + name, e);
            return null;
        }
    }

    // ---------------------------------------------------------------- загрузки и файлы

    private void handleDownload(String url, String userAgent, String contentDisposition, String mimeType) {
        // API 26–28: запись в Downloads без WRITE_EXTERNAL_STORAGE закончится отказом —
        // запрашиваем разрешение и продолжаем в onRequestPermissionsResult
        if (Build.VERSION.SDK_INT <= 28
                && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            pendingDownloadUrl = url;
            pendingDownloadUserAgent = userAgent;
            pendingDownloadDisposition = contentDisposition;
            pendingDownloadMime = mimeType;
            requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQ_STORAGE);
            return;
        }
        startDownload(url, userAgent, contentDisposition, mimeType);
    }

    private void startDownload(String url, String userAgent, String contentDisposition, String mimeType) {
        try {
            String fileName = URLUtil.guessFileName(url, contentDisposition, mimeType);
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
            r.setTitle(fileName);
            r.setMimeType(mimeType);
            r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
            // сессия и агент браузера — чтобы сервер узнал загрузку из того же сеанса
            try {
                String cookie = CookieManager.getInstance().getCookie(url);
                if (!TextUtils.isEmpty(cookie)) r.addRequestHeader("Cookie", cookie);
            } catch (Exception ignored) {
            }
            if (!TextUtils.isEmpty(userAgent)) r.addRequestHeader("User-Agent", userAgent);
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm != null) {
                dm.enqueue(r);
                toast(getString(R.string.download_started, fileName));
            } else {
                toast(getString(R.string.download_manager_missing));
            }
        } catch (SecurityException se) {
            toast(getString(R.string.download_no_permission));
        } catch (Exception e) {
            toast(getString(R.string.download_failed));
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_STORAGE) {
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (granted && pendingDownloadUrl != null) {
                startDownload(pendingDownloadUrl, pendingDownloadUserAgent,
                        pendingDownloadDisposition, pendingDownloadMime);
            } else if (!granted) {
                toast(getString(R.string.download_no_permission));
            }
            pendingDownloadUrl = null;
            pendingDownloadUserAgent = null;
            pendingDownloadDisposition = null;
            pendingDownloadMime = null;
        }
    }

    boolean isSameOrigin(Uri u) {
        String server = getServer();
        if (TextUtils.isEmpty(server)) return false;
        Uri s = Uri.parse(server);
        if (!TextUtils.equals(s.getHost(), u.getHost())) return false;
        if (!TextUtils.equals(s.getScheme(), u.getScheme())) return false;
        return normalizePort(s) == normalizePort(u);
    }

    /** Порт с подстановкой значения по умолчанию для схемы (http→80, https→443). */
    private static int normalizePort(Uri u) {
        int port = u.getPort();
        if (port != -1) return port;
        return "https".equals(u.getScheme()) ? 443 : 80;
    }

    /** Нормализует URL в origin: scheme://host:port (порты по умолчанию 80/443 подставляются). */
    static String originOf(String url) {
        if (url == null) return null;
        try {
            Uri u = Uri.parse(url);
            String scheme = u.getScheme();
            String host = u.getHost();
            if (scheme == null || host == null) return null;
            int port = u.getPort();
            if (port == -1) port = "https".equals(scheme) ? 443 : 80;
            return (scheme.toLowerCase() + "://" + host.toLowerCase() + ":" + port);
        } catch (Exception e) {
            return null;
        }
    }

    /** Origin совпадает с origin текущего сервера (с учётом портов по умолчанию)? */
    boolean originTrusted(String origin) {
        String server = getServer();
        if (TextUtils.isEmpty(server) || origin == null) return false;
        String srv = originOf(server);
        return srv != null && srv.equals(originOf(origin));
    }

    /** Текущая главная страница — доверенный origin сервера? (для JS-моста) */
    boolean isTrustedOrigin() {
        return originTrusted(currentOrigin);
    }

    // ---------------------------------------------------------------- WebViewClient

    private class ViewerClient extends WebViewClient {

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            super.onPageStarted(view, url, favicon);
            currentOrigin = originOf(url);
            overlayOpen = false;
            setGameMode(false);
        }

        @Override
        public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
            super.doUpdateVisitedHistory(view, url, isReload);
            currentOrigin = originOf(url);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            if (i18nJs != null) {
                view.evaluateJavascript(i18nJs, null);
            }
            if (settingsJs != null) {
                view.evaluateJavascript(settingsJs, null);
            }
            if (gameJs != null) {
                view.evaluateJavascript(gameJs, null);
            }
        }

        /**
         * The viewer downloads its Korean texts from dl.tailremote.com. Some networks block that server,
         * and the page would follow the phone instead of the language chosen in the app: answer from here.
         */
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (!"dl.tailremote.com".equals(u.getHost()) || !"/i18n/ko.json".equals(u.getPath())) return null;
            return new WebResourceResponse("application/json", "utf-8", 200, "OK",
                    Collections.singletonMap("Access-Control-Allow-Origin", "*"),
                    new ByteArrayInputStream(viewerKo));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            String scheme = u.getScheme();
            if (scheme == null) return false;
            // same-origin http/https грузим в WebView; остальное (чужие схемы и чужие origin) — в браузер
            if (!"http".equals(scheme) && !"https".equals(scheme)) {
                openExternal(u.toString());
                return true;
            }
            if (!isSameOrigin(u)) {
                openExternal(u.toString());
                return true;
            }
            return false;
        }

        @Override
        public void onReceivedSslError(WebView view, final SslErrorHandler handler,
                final android.net.http.SslError error) {
            // тумблер «Доверять самоподписанным» открывает доступ к TOFU-потоку;
            // выключен — любое ошибочное подтверждение сертификата отклоняется
            if (!getIgnoreSslErrors()) {
                handler.cancel();
                lastError = "SSL: " + error.getUrl() + " — " + error.getPrimaryError();
                showFail(getString(R.string.ssl_not_enabled));
                return;
            }
            java.security.cert.X509Certificate cert = null;
            try {
                if (error.getCertificate() != null) cert = error.getCertificate().getX509Certificate();
            } catch (Exception ignored) {
            }
            if (cert == null) {
                handler.cancel();
                lastError = getString(R.string.diag_ssl_no_cert, error.getUrl());
                showFail(getString(R.string.ssl_extract_failed));
                return;
            }
            final String fp;
            try {
                fp = fingerprint(cert);
            } catch (Exception e) {
                handler.cancel();
                lastError = getString(R.string.diag_ssl_fingerprint, error.getUrl());
                showFail(getString(R.string.ssl_fingerprint_failed));
                return;
            }
            final String origin = originOf(error.getUrl());
            final String host = hostOf(error.getUrl());
            String saved = origin == null ? null : prefs.getString(KEY_PIN_PREFIX + origin, null);
            if (saved == null) {
                // первое подключение с этим сертификатом — спрашиваем разрешение
                runOnUiThread(new Runnable() {
                    @Override public void run() { askTrust(handler, host, fp, origin); }
                });
            } else if (saved.equals(fp)) {
                handler.proceed();
            } else {
                // отпечаток сменился — блокируем и предлагаем явное повторное доверие
                handler.cancel();
                lastError = getString(R.string.diag_ssl_changed, error.getUrl());
                pendingTrustOrigin = origin;
                pendingTrustFingerprint = fp;
                showFail(getString(R.string.ssl_changed, host), true);
            }
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) {
                lastError = "load error " + error.getErrorCode() + ": " + error.getDescription() + " — " + request.getUrl();
                showFail(getString(R.string.fail_load, error.getErrorCode(),
                        String.valueOf(error.getDescription()), String.valueOf(request.getUrl())));
            }
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
            if (request.isForMainFrame() && errorResponse.getStatusCode() >= 400) {
                int code = errorResponse.getStatusCode();
                lastError = "HTTP " + code + " — " + request.getUrl();
                String hint = getString(code == 401 || code == 403
                        ? R.string.fail_http_token : R.string.fail_http_address);
                showFail(getString(R.string.fail_http, code, hint));
            }
        }

        @Override
        public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
            lastError = "renderer gone (crash=" + detail.didCrash() + ")";
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    // отменяем висющий выбор файла, чтобы веб-страница не ждала вечно
                    if (filePathCallback != null) {
                        try { filePathCallback.onReceiveValue(null); } catch (Exception ignored) { }
                        filePathCallback = null;
                    }
                    FrameLayout parent = (FrameLayout) view.getParent();
                    if (parent != null) parent.removeView(view);
                    view.destroy();
                    webView = createWebView();
                    rootLayout.addView(webView, 0, new FrameLayout.LayoutParams(
                            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
                    injectedForCurrentLoad = false;
                    reloadCurrent();
                }
            });
            return true;
        }
    }

    void showFail(String msg) {
        showFail(msg, false);
    }

    void showFail(String msg, boolean withTrustButton) {
        failText.setText(msg);
        trustBtn.setVisibility(withTrustButton ? View.VISIBLE : View.GONE);
        failBarVisible = true;
        failBar.setVisibility(View.VISIBLE);
    }

    private void hideFail() {
        failBarVisible = false;
        if (trustBtn != null) trustBtn.setVisibility(View.GONE);
        if (failBar != null) failBar.setVisibility(View.GONE);
    }

    /** Отпечаток сертификата: SHA-256 от getEncoded(), по байтам через двоеточие. */
    static String fingerprint(java.security.cert.X509Certificate cert) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        byte[] digest = md.digest(cert.getEncoded());
        StringBuilder sb = new StringBuilder(digest.length * 3);
        for (byte b : digest) {
            if (sb.length() > 0) sb.append(':');
            sb.append(String.format("%02X", b));
        }
        return sb.toString();
    }

    static String hostOf(String url) {
        try {
            Uri u = Uri.parse(url);
            String host = u.getHost();
            return host != null ? host : url;
        } catch (Exception e) {
            return url;
        }
    }

    /** Диалог первого доверия: хост + отпечаток, «Доверять» / «Отмена». */
    private void askTrust(final SslErrorHandler handler, String host, final String fp, final String origin) {
        new android.app.AlertDialog.Builder(this)
                .setTitle(R.string.ssl_dialog_title)
                .setMessage(getString(R.string.ssl_dialog_message, host, fp))
                .setPositiveButton(R.string.ssl_trust, new android.content.DialogInterface.OnClickListener() {
                    @Override public void onClick(android.content.DialogInterface d, int w) {
                        if (origin != null && fp != null) {
                            prefs.edit().putString(KEY_PIN_PREFIX + origin, fp).apply();
                        }
                        handler.proceed();
                    }
                })
                .setNegativeButton(R.string.ssl_cancel, new android.content.DialogInterface.OnClickListener() {
                    @Override public void onClick(android.content.DialogInterface d, int w) {
                        handler.cancel();
                        lastError = getString(R.string.diag_ssl_rejected, host);
                        showFail(getString(R.string.ssl_rejected));
                    }
                })
                .setOnCancelListener(new android.content.DialogInterface.OnCancelListener() {
                    @Override public void onCancel(android.content.DialogInterface d) {
                        handler.cancel();
                        lastError = getString(R.string.diag_ssl_closed, host);
                        showFail(getString(R.string.ssl_rejected));
                    }
                })
                .show();
    }

    // ---------------------------------------------------------------- WebChromeClient

    private class ViewerChromeClient extends WebChromeClient {

        @Override
        public boolean onConsoleMessage(ConsoleMessage msg) {
            Log.d("TailRemote/JS", msg.message() + " @" + msg.sourceId() + ":" + msg.lineNumber());
            return true;
        }

        @Override
        public void onPermissionRequest(final PermissionRequest request) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    // камера/микрофон — только со своего origin сервера
                    String origin = null;
                    try {
                        if (request.getOrigin() != null) origin = request.getOrigin().toString();
                    } catch (Exception ignored) {
                    }
                    if (originTrusted(origin)) request.grant(request.getResources());
                    else request.deny();
                }
            });
        }

        @Override
        public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback,
                FileChooserParams fileChooserParams) {
            if (MainActivity.this.filePathCallback != null) {
                MainActivity.this.filePathCallback.onReceiveValue(null);
            }
            MainActivity.this.filePathCallback = filePathCallback;
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("*/*");
            intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            try {
                startActivityForResult(Intent.createChooser(intent, getString(R.string.file_chooser_title)), REQ_FILE);
            } catch (Exception e) {
                // выборщик не открылся — сообщаем веб-странице об отмене
                if (MainActivity.this.filePathCallback != null) {
                    MainActivity.this.filePathCallback.onReceiveValue(null);
                }
                MainActivity.this.filePathCallback = null;
                return false;
            }
            return true;
        }

        @Override
        public boolean onCreateWindow(WebView view, boolean isDialog, boolean userGesture,
                android.os.Message resultMsg) {
            WebView newView = new WebView(MainActivity.this);
            newView.getSettings().setJavaScriptEnabled(true);
            newView.getSettings().setDomStorageEnabled(true);
            newView.setWebViewClient(new WebViewClient() {
                @Override
                public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                    Uri u = req.getUrl();
                    if (!"http".equals(u.getScheme()) && !"https".equals(u.getScheme())) {
                        openExternal(u.toString());
                        return true;
                    }
                    if (!isSameOrigin(u)) {
                        openExternal(u.toString());
                        return true;
                    }
                    MainActivity.this.webView.loadUrl(u.toString());
                    return true;
                }
            });
            newView.setWebChromeClient(new WebChromeClient() {
                @Override
                public void onPermissionRequest(PermissionRequest request) {
                    request.grant(request.getResources());
                }
            });
            WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
            transport.setWebView(newView);
            resultMsg.sendToTarget();
            return true;
        }
    }
}