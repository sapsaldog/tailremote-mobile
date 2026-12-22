package com.tailremote.app;

import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Мост Java <-> JavaScript для инжектированной вкладки настроек.
 * Все методы доступны только со origin текущего сервера (иначе no-op / "{}").
 */
public class WebAppBridge {

    private final MainActivity activity;

    public WebAppBridge(MainActivity activity) {
        this.activity = activity;
    }

    @JavascriptInterface
    public String getSettingsJson() {
        if (!activity.isTrustedOrigin()) return "{}";
        try {
            JSONObject o = new JSONObject();
            o.put("server", activity.getServer());
            o.put("saved", new JSONArray(activity.getSavedServersJson()));
            o.put("keepScreenOn", activity.getKeepScreenOn());
            o.put("ignoreSslErrors", activity.getIgnoreSslErrors());
            o.put("version", activity.getVersionName());
            o.put("platform", "Android");
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    @JavascriptInterface
    public void setServer(final String url) {
        if (!activity.isTrustedOrigin()) return;
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { activity.connectTo(url); }
        });
    }

    @JavascriptInterface
    public void forgetServer(final String url) {
        if (!activity.isTrustedOrigin()) return;
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { activity.forgetServer(url); }
        });
    }

    @JavascriptInterface
    public void setSetting(final String key, final String value) {
        if (!activity.isTrustedOrigin()) return;
        activity.setSetting(key, value);
    }

    @JavascriptInterface
    public void overlay(final boolean open) {
        if (!activity.isTrustedOrigin()) return;
        activity.setOverlayOpen(open);
    }

    @JavascriptInterface
    public void gameMode(final boolean on) {
        if (!activity.isTrustedOrigin()) return;
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { activity.setGameMode(on); }
        });
    }

    @JavascriptInterface
    public void reload() {
        if (!activity.isTrustedOrigin()) return;
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { activity.reloadCurrent(); }
        });
    }

    @JavascriptInterface
    public void toast(final String msg) {
        if (!activity.isTrustedOrigin()) return;
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { activity.toast(msg); }
        });
    }

    @JavascriptInterface
    public void openUrl(final String url) {
        if (!activity.isTrustedOrigin()) return;
        activity.openExternal(url);
    }

    @JavascriptInterface
    public void scanQr() {
        if (!activity.isTrustedOrigin()) return;
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { activity.launchScan(); }
        });
    }

    @JavascriptInterface
    public void installed() {
        if (!activity.isTrustedOrigin()) return;
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { activity.onInjected(); }
        });
    }

    @JavascriptInterface
    public String getDiagnosticsJson() {
        if (!activity.isTrustedOrigin()) return "{}";
        return activity.getDiagnosticsJson();
    }
}