package com.tailremote.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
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

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;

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
    static final String KEY_BUTTON_POS = "buttonPos";
    public static final String EXTRA_SERVER = "server";

    private static final int REQ_FILE = 102;
    private static final int REQ_SCAN = 103;

    private WebView webView;
    private View failBar;
    private TextView failText;
    private SharedPreferences prefs;
    private String settingsJs;
    private String gameJs;
    private boolean overlayOpen;
    private boolean injectedForCurrentLoad;
    private String lastError = "";
    private ValueCallback<Uri[]> filePathCallback;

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
        FrameLayout root = new FrameLayout(this);
        webView = new WebView(this);
        root.addView(webView, new FrameLayout.LayoutParams(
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

        Button retryBtn = new Button(this);
        retryBtn.setText("Повторить");
        retryBtn.setTextSize(12);
        retryBtn.setAllCaps(false);
        retryBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { failBar.setVisibility(View.GONE); reloadCurrent(); }
        });
        failBtns.addView(retryBtn);

        Button browserBtn = new Button(this);
        browserBtn.setText("В браузере");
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
        failBtn.setText("Изменить сервер");
        failBtn.setTextSize(12);
        failBtn.setAllCaps(false);
        failBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { openHome(); }
        });
        failBtns.addView(failBtn);
        ((LinearLayout) failBar).addView(failBtns);
        root.addView(failBar);

        setContentView(root);

        // конфигурация WebView
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setLoadWithOverviewMode(false);
        s.setUseWideViewPort(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        webView.setBackgroundColor(0xFF09090B);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        // удалённая отладка WebView (chrome://inspect) и cookies для авторизации по токену
        WebView.setWebContentsDebuggingEnabled(true);
        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);
        webView.setDownloadListener(new DownloadListener() {
            @Override public void onDownloadStart(String url, String userAgent,
                    String contentDisposition, String mimeType, long contentLength) {
                handleDownload(url, contentDisposition, mimeType);
            }
        });

        webView.addJavascriptInterface(new WebAppBridge(this), "Android");
        webView.setWebViewClient(new ViewerClient());
        webView.setWebChromeClient(new ViewerChromeClient());

        settingsJs = loadAsset("settings-tab.js");
        gameJs = loadAsset("game-mode.js");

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
        if (overlayOpen) {
            webView.evaluateJavascript("window.__trCloseSettings && window.__trCloseSettings();", null);
            overlayOpen = false;
            return;
        }
        if (failBar.getVisibility() == View.VISIBLE) {
            failBar.setVisibility(View.GONE);
        }
        super.onBackPressed();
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
        if (!prefs.contains(KEY_BUTTON_POS)) e.putString(KEY_BUTTON_POS, "tr");
        e.apply();
    }

    String getServer() { return prefs.getString(KEY_SERVER, ""); }
    boolean getKeepScreenOn() { return prefs.getBoolean(KEY_KEEP_SCREEN_ON, true); }
    boolean getIgnoreSslErrors() { return prefs.getBoolean(KEY_IGNORE_SSL, true); }
    String getButtonPos() { return prefs.getString(KEY_BUTTON_POS, "tr"); }

    String getSavedServersJson() { return savedJson(this); }

    String getDiagnosticsJson() {
        try {
            JSONObject o = new JSONObject();
            o.put("server", getServer());
            o.put("lastError", lastError == null ? "" : lastError);
            o.put("failBarVisible", failBar != null && failBar.getVisibility() == View.VISIBLE);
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

    void onInjected() {
        injectedForCurrentLoad = true;
        failBar.setVisibility(View.GONE);
    }

    void setSetting(String key, String value) {
        final boolean bool = "1".equals(value) || "true".equalsIgnoreCase(value);
        SharedPreferences.Editor e = prefs.edit();
        if (KEY_KEEP_SCREEN_ON.equals(key)) {
            e.putBoolean(key, bool);
            applyKeepScreenOn();
        } else if (KEY_IGNORE_SSL.equals(key)) {
            e.putBoolean(key, bool);
        } else if (KEY_BUTTON_POS.equals(key)) {
            e.putString(key, value);
            final String v = value;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    webView.evaluateJavascript(
                            "window.__trOnSettingsChanged && window.__trOnSettingsChanged('buttonPos', '"
                                    + v.replace("'", "") + "');",
                            null);
                }
            });
        }
        e.apply();
    }

    // ---------------------------------------------------------------- сервер

    void connectTo(String rawUrl) {
        String url = normalizeUrl(rawUrl);
        if (url == null) {
            toast("Некорректный адрес сервера");
            return;
        }
        prefs.edit().putString(KEY_SERVER, url).apply();
        remember(this, url);
        injectedForCurrentLoad = false;
        failBar.setVisibility(View.GONE);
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

    static String normalizeUrl(String raw) {
        if (raw == null) return null;
        String u = raw.trim().replaceAll("\\s+", "");
        if (u.isEmpty()) return null;
        if (!u.startsWith("http://") && !u.startsWith("https://")) u = "https://" + u;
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
            toast("Не удалось открыть ссылку");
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
            toast("Сканер недоступен");
        }
    }

    private void applyKeepScreenOn() {
        if (getKeepScreenOn()) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } else {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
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
            Log.e("TailRemote", "Не удалось загрузить " + name, e);
            return null;
        }
    }

    // ---------------------------------------------------------------- загрузки и файлы

    private void handleDownload(String url, String contentDisposition, String mimeType) {
        try {
            String fileName = URLUtil.guessFileName(url, contentDisposition, mimeType);
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
            r.setTitle(fileName);
            r.setMimeType(mimeType);
            r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm != null) {
                dm.enqueue(r);
                toast("Загрузка: " + fileName);
            } else {
                toast("Загрузчик недоступен");
            }
        } catch (Exception e) {
            toast("Не удалось начать загрузку");
        }
    }

    boolean isSameOrigin(Uri u) {
        String server = getServer();
        if (TextUtils.isEmpty(server)) return false;
        Uri s = Uri.parse(server);
        return TextUtils.equals(s.getHost(), u.getHost())
                && (s.getPort() == u.getPort()
                    || ("http".equals(s.getScheme()) && u.getPort() == -1 && s.getPort() == 80)
                    || ("https".equals(s.getScheme()) && u.getPort() == -1 && s.getPort() == 443)
                    || (u.getPort() == -1 && (s.getPort() == 80 || s.getPort() == 443)));
    }

    // ---------------------------------------------------------------- WebViewClient

    private class ViewerClient extends WebViewClient {

        @Override
        public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            if (settingsJs != null) {
                view.evaluateJavascript(settingsJs, null);
            }
            if (gameJs != null) {
                view.evaluateJavascript(gameJs, null);
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            String scheme = u.getScheme();
            if (scheme == null) return false;
            // http/https всегда грузим в WebView (в т.ч. редиректы сервера);
            // наружу отдаём только нестандартные схемы (tel:, mailto: и т.п.)
            if (!"http".equals(scheme) && !"https".equals(scheme)) {
                openExternal(u.toString());
                return true;
            }
            return false;
        }

        @Override
        public void onReceivedSslError(WebView view, SslErrorHandler handler, android.net.http.SslError error) {
            if (getIgnoreSslErrors()) {
                handler.proceed();
            } else {
                handler.cancel();
                lastError = "SSL: " + error.getUrl() + " — " + error.getPrimaryError();
                showFail("Ошибка сертификата. Разрешите принятие самоподписанных сертификатов в настройках или измените сервер.");
            }
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) {
                lastError = "load error " + error.getErrorCode() + ": " + error.getDescription() + " — " + request.getUrl();
                showFail("Не удалось загрузить просмотрщик (" + error.getErrorCode() + " " + error.getDescription() + "). "
                        + "Проверьте адрес: " + request.getUrl());
            }
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
            if (request.isForMainFrame() && errorResponse.getStatusCode() >= 400) {
                int code = errorResponse.getStatusCode();
                lastError = "HTTP " + code + " — " + request.getUrl();
                String hint = code == 401 || code == 403
                        ? "Требуется токен доступа — добавьте ?token=… к адресу сервера."
                        : "Проверьте адрес сервера.";
                showFail("Сервер ответил HTTP " + code + ". " + hint);
            }
        }

        @Override
        public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
            lastError = "renderer gone (crash=" + detail.didCrash() + ")";
            showFail("Сбой отображения страницы. Нажмите «Повторить», чтобы перезагрузить просмотрщик.");
            return true;
        }
    }

    void showFail(String msg) {
        failText.setText(msg);
        failBar.setVisibility(View.VISIBLE);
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
                    request.grant(request.getResources());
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
                startActivityForResult(Intent.createChooser(intent, "Выберите файл"), REQ_FILE);
            } catch (Exception e) {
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