package com.tailremote.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.LocaleManager;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.os.LocaleList;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Главное меню: «Мои устройства» (компьютеры с TailRemote в tailnet), до трёх
 * последних подключений + ручной ввод адреса и сканирование QR-кода рядом с полем ввода.
 */
public class HomeActivity extends Activity {

    private static final int REQ_SCAN = 302;
    private static final int MAX_SHOW = 3;

    private EditText input;
    private LinearLayout recentsList;
    private TextView noRecents;
    private DeviceFinder finder;
    private LinearLayout devicesList;
    private TextView devicesHint;
    private View devicesProgress;
    private final List<DeviceRow> deviceRows = new ArrayList<>();
    private boolean refreshRequested;
    private boolean nobodyAnswered;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_home);

        devicesList = (LinearLayout) findViewById(R.id.devicesList);
        devicesHint = (TextView) findViewById(R.id.devicesHint);
        devicesProgress = findViewById(R.id.devicesProgress);
        finder = new DeviceFinder(this, new DeviceFinder.Listener() {
            @Override public void onDevices(List<Device> devices, DeviceFinder.State state) {
                renderDevices(devices, state);
            }
        });
        findViewById(R.id.devicesRefresh).setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                refreshRequested = true;
                devicesProgress.setVisibility(View.VISIBLE);
                finder.refresh();
            }
        });
        setUpLanguageButton((Button) findViewById(R.id.languageButton));

        input = (EditText) findViewById(R.id.serverInput);
        recentsList = (LinearLayout) findViewById(R.id.recentsList);
        noRecents = (TextView) findViewById(R.id.noRecents);

        findViewById(R.id.qrButton).setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                try {
                    startActivityForResult(new Intent(HomeActivity.this, ScanActivity.class), REQ_SCAN);
                } catch (Exception e) {
                    toast(getString(R.string.scanner_unavailable));
                }
            }
        });

        Button connect = (Button) findViewById(R.id.connectButton);
        connect.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { connect(input.getText().toString()); }
        });

        input.setOnEditorActionListener(new TextView.OnEditorActionListener() {
            @Override public boolean onEditorAction(TextView v, int actionId, KeyEvent event) {
                if (actionId == EditorInfo.IME_ACTION_DONE || actionId == EditorInfo.IME_ACTION_GO) {
                    connect(v.getText().toString());
                    return true;
                }
                return false;
            }
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        renderRecents();
        finder.start();
    }

    @Override
    protected void onPause() {
        finder.stop();
        super.onPause();
    }

    /** Folding, unfolding and rotating do not recreate the activity, so the side margin is updated here. */
    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        View content = findViewById(R.id.homeContent);
        int side = getResources().getDimensionPixelSize(R.dimen.home_side_padding);
        content.setPaddingRelative(side, content.getPaddingTop(), side, content.getPaddingBottom());
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_SCAN && resultCode == RESULT_OK && data != null) {
            String url = data.getStringExtra(ScanActivity.EXTRA_QR);
            if (!TextUtils.isEmpty(url)) {
                input.setText(url);
                input.setSelection(input.getText().length());
            }
        }
    }

    private void connect(String raw) {
        String url = MainActivity.normalizeUrl(raw);
        if (url == null) {
            toast(getString(R.string.home_bad_url));
            return;
        }
        MainActivity.remember(this, url);
        Intent i = new Intent(this, MainActivity.class);
        i.putExtra(MainActivity.EXTRA_SERVER, url);
        i.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        startActivity(i);
    }

    // ---------------------------------------------------------------- My Devices

    private static final class DeviceRow {
        final String url;
        final View view;
        final TextView name;
        final TextView status;
        final View dot;
        final View icon;
        final Button connect;

        DeviceRow(String url, View view) {
            this.url = url;
            this.view = view;
            name = (TextView) view.findViewById(R.id.deviceName);
            status = (TextView) view.findViewById(R.id.deviceStatus);
            dot = view.findViewById(R.id.deviceDot);
            icon = view.findViewById(R.id.deviceIcon);
            connect = (Button) view.findViewById(R.id.deviceConnect);
        }
    }

    private void renderDevices(List<Device> devices, DeviceFinder.State state) {
        boolean searching = state == DeviceFinder.State.SEARCHING;
        boolean checking = devices.isEmpty() || refreshRequested;
        // while the next search runs, the result of the last one stays on the screen
        if (!searching) nobodyAnswered = state == DeviceFinder.State.NOBODY_ANSWERED;
        for (Device d : devices) {
            checking |= d.status == Device.Status.CHECKING;
            if (d.status == Device.Status.ONLINE) nobodyAnswered = false;
        }
        // the search that repeats every few seconds stays silent
        devicesProgress.setVisibility(searching && checking ? View.VISIBLE : View.INVISIBLE);
        if (!searching) refreshRequested = false;

        int hint = 0;
        if (nobodyAnswered) hint = R.string.devices_unreachable;
        else if (devices.isEmpty()) hint = searching ? R.string.devices_looking : R.string.devices_empty;
        if (hint != 0) devicesHint.setText(hint);
        devicesHint.setVisibility(hint != 0 ? View.VISIBLE : View.GONE);

        // rows are rebuilt only when computers come, go or move: a tap must not lose its button
        boolean same = devices.size() == deviceRows.size();
        for (int i = 0; same && i < devices.size(); i++) same = devices.get(i).url.equals(deviceRows.get(i).url);
        if (!same) {
            devicesList.removeAllViews();
            deviceRows.clear();
            for (final Device d : devices) {
                View view = getLayoutInflater().inflate(R.layout.row_device, devicesList, false);
                DeviceRow row = new DeviceRow(d.url, view);
                row.connect.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) { connect(d.url); }
                });
                devicesList.addView(view);
                deviceRows.add(row);
            }
        }
        for (int i = 0; i < devices.size(); i++) fillDeviceRow(deviceRows.get(i), devices.get(i));
    }

    private void fillDeviceRow(DeviceRow row, Device d) {
        boolean offline = d.status == Device.Status.OFFLINE;
        setTextIfChanged(row.name, d.name);
        setTextIfChanged(row.status, statusText(d));
        row.dot.setBackgroundTintList(ColorStateList.valueOf(
                d.status == Device.Status.ONLINE ? 0xFF22C55E : 0xFF71717A));
        row.name.setAlpha(offline ? 0.6f : 1f);
        row.icon.setAlpha(offline ? 0.5f : 1f);
        // like on the Mac: a computer that is off has no button
        row.connect.setVisibility(offline ? View.GONE : View.VISIBLE);
        row.connect.setContentDescription(getString(R.string.devices_connect_desc, d.name));
    }

    private String statusText(Device d) {
        if (d.status == Device.Status.CHECKING) return getString(R.string.devices_checking);
        if (d.status == Device.Status.ONLINE) {
            return d.latencyMs == Device.NO_LATENCY ? getString(R.string.devices_online)
                    : getString(R.string.devices_latency, d.latencyMs);
        }
        if (d.lastSeen <= 0) return getString(R.string.devices_offline);
        long min = Math.max(0, System.currentTimeMillis() - d.lastSeen) / 60_000;
        String ago = min < 1 ? getString(R.string.time_just_now)
                : min < 60 ? getString(R.string.time_min_ago, min)
                : min < 24 * 60 ? getString(R.string.time_hour_ago, min / 60)
                : getString(R.string.time_day_ago, min / (24 * 60));
        return getString(R.string.devices_offline_since, ago);
    }

    private static void setTextIfChanged(TextView v, String text) {
        if (!TextUtils.equals(v.getText(), text)) v.setText(text);
    }

    // ---------------------------------------------------------------- language

    /** Android 13+ keeps a language per app; older versions follow the language of the phone. */
    private void setUpLanguageButton(Button button) {
        if (Build.VERSION.SDK_INT < 33) {
            button.setVisibility(View.GONE);
            return;
        }
        final String[] tags = {"", "ko", "en", "ru"};
        final String[] names = {getString(R.string.language_system), "한국어", "English", "Русский"};
        final LocaleManager locales = getSystemService(LocaleManager.class);
        LocaleList chosen = locales.getApplicationLocales();
        int index = 0;
        for (int i = 1; i < tags.length; i++) {
            if (!chosen.isEmpty() && tags[i].equals(chosen.get(0).getLanguage())) index = i;
        }
        final int current = index;
        button.setText(getString(R.string.language_current, names[current]));
        button.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                new AlertDialog.Builder(HomeActivity.this)
                        .setTitle(R.string.language_title)
                        .setSingleChoiceItems(names, current, new DialogInterface.OnClickListener() {
                            @Override public void onClick(DialogInterface dialog, int which) {
                                dialog.dismiss();
                                // Android restarts the screen in the new language
                                locales.setApplicationLocales(LocaleList.forLanguageTags(tags[which]));
                            }
                        })
                        .show();
            }
        });
    }

    // ---------------------------------------------------------------- последние подключения

    private void renderRecents() {
        recentsList.removeAllViews();
        JSONArray arr;
        try {
            arr = new JSONArray(MainActivity.savedJson(this));
        } catch (Exception e) {
            arr = new JSONArray();
        }
        noRecents.setVisibility(arr.length() == 0 ? View.VISIBLE : View.GONE);
        int shown = 0;
        for (int i = 0; i < arr.length() && shown < MAX_SHOW; i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            final String url = o.optString("url");
            if (TextUtils.isEmpty(url)) continue;
            recentsList.addView(buildRow(url, o.optString("name")));
            shown++;
        }
    }

    private View buildRow(final String url, String name) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackgroundResource(R.drawable.edit_bg);
        row.setPadding(dp(14), dp(12), dp(8), dp(12));
        LinearLayout.LayoutParams rlp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        rlp.bottomMargin = dp(8);
        row.setLayoutParams(rlp);
        row.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { connect(url); }
        });

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setLayoutParams(new LinearLayout.LayoutParams(
                0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        TextView title = new TextView(this);
        title.setText(!TextUtils.isEmpty(name) ? name : url);
        title.setTextColor(0xFFF4F4F5);
        title.setTextSize(15);
        title.setSingleLine(true);
        title.setEllipsize(TextUtils.TruncateAt.MIDDLE);
        col.addView(title);

        TextView sub = new TextView(this);
        sub.setText(url);
        sub.setTextColor(0xFFA1A1AA);
        sub.setTextSize(12);
        sub.setSingleLine(true);
        sub.setEllipsize(TextUtils.TruncateAt.MIDDLE);
        col.addView(sub);

        row.addView(col);

        ImageButton del = new ImageButton(this);
        del.setImageResource(android.R.drawable.ic_menu_close_clear_cancel);
        del.setContentDescription(getString(R.string.recent_remove));
        del.setBackgroundResource(0);
        del.setPadding(dp(12), dp(6), dp(12), dp(6));
        del.setColorFilter(0xFFA1A1AA);
        LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        del.setLayoutParams(dlp);
        del.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                MainActivity.forget(HomeActivity.this, url);
                renderRecents();
            }
        });
        row.addView(del);
        return row;
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }

    private int dp(int v) {
        return Math.round(getResources().getDisplayMetrics().density * v);
    }
}