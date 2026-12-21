package com.tailremote.app;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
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

/**
 * Главное меню: до трёх последних подключений + ручной ввод адреса
 * и сканирование QR-кода рядом с полем ввода.
 */
public class HomeActivity extends Activity {

    private static final int REQ_SCAN = 302;
    private static final int MAX_SHOW = 3;

    private EditText input;
    private LinearLayout recentsList;
    private TextView noRecents;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_home);

        input = (EditText) findViewById(R.id.serverInput);
        recentsList = (LinearLayout) findViewById(R.id.recentsList);
        noRecents = (TextView) findViewById(R.id.noRecents);

        findViewById(R.id.qrButton).setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                try {
                    startActivityForResult(new Intent(HomeActivity.this, ScanActivity.class), REQ_SCAN);
                } catch (Exception e) {
                    toast("Сканер недоступен");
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
        del.setContentDescription("Удалить из последних");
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