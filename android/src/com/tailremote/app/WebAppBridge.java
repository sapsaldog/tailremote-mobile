package com.tailremote.app;

import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Мост Java <-> JavaScript для инжектированной вкладки настроек.
 */
public class WebAppBridge {

    private final MainActivity activity;

    public WebAppBridge(MainActivity activity) {
        this.activity = activity;
    }

    @JavascriptInterface
    public String getSettingsJson() {
        try {
            JSONObject o = new JSONObject();
            o.put("server", activity.getServer());
            o.put("saved", new JSONArray(activity.getSavedServersJson()));
            o.put("keepScreenOn", activity.getKeepScreenOn());
            o.put("ignoreSslErrors", activity.getIgnoreSslErrors());
            o.put("buttonPos", activity.getButtonPos());
            o.put("version", activity.getVersionName());
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    @JavascriptInterface
    public void setServer(final String url) {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { activity.connectTo(url); }
        });
    }

    @JavascriptInterface
    public void forgetServer(final String url) {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { activity.forgetServer(url); }
        });
    }

    @JavascriptInterface
    public void setSetting(final String key, final String value) {
        activity.setSetting(key, value);
    }

    @JavascriptInterface
    public void overlay(final boolean open) {
        activity.setOverlayOpen(open);
    }

    @JavascriptInterface
    public void reload() {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { activity.reloadCurrent(); }
        });
    }

    @JavascriptInterface
    public void toast(final String msg) {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { activity.toast(msg); }
        });
    }

    @JavascriptInterface
    public void openUrl(final String url) {
        activity.openExternal(url);
    }

    @JavascriptInterface
    public void scanQr() {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { activity.launchScan(); }
        });
    }

    @JavascriptInterface
    public void installed() {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { activity.onInjected(); }
        });
    }

    @JavascriptInterface
    public String getDiagnosticsJson() {
        return activity.getDiagnosticsJson();
    }
}