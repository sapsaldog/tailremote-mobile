package com.tailremote.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletionService;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorCompletionService;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.TimeUnit;

/**
 * Finds the computers for "My Devices" on the home screen.
 *
 * Android does not let an app read the device list of the Tailscale app, and no Tailscale API key is
 * needed here either: every TailRemote host answers GET /api/peers inside the tailnet with the other
 * computers it sees (the list "My Devices" shows on that computer). One known computer is enough:
 *   1. ask every known computer (listed before, saved server, announced on the local network) for
 *      /api/device, and the first ones that answer for /api/peers as well;
 *   2. ask the computers learned that way for /api/device too, which shows whether this phone
 *      reaches them and how fast;
 *   3. save the list, so that the next search has more computers to start from.
 * Everything runs only while the home screen is visible.
 */
final class DeviceFinder {

    enum State {
        SEARCHING,
        DONE,
        /** Computers are known, but none of them answered: usually Tailscale is off on this phone. */
        NOBODY_ANSWERED,
        /** No computer to start from yet. */
        NOTHING_KNOWN
    }

    interface Listener {
        /** Called on the main thread. */
        void onDevices(List<Device> devices, State state);
    }

    private static final String TAG = "TailRemote";
    private static final String KEY_DEVICES = "devices";
    private static final String SERVICE_TYPE = "_tailremote._tcp";
    private static final long REFRESH_EVERY_MS = 10_000;
    /** The VPN of a phone that was just unlocked needs a moment. */
    private static final long RETRY_AFTER_MS = 4_000;
    private static final long SEARCH_LIMIT_MS = 12_000;
    private static final int CONNECT_TIMEOUT_MS = 3_000;
    /** /api/peers takes a few seconds when the asked computer waits for a sleeping one. */
    private static final int READ_TIMEOUT_MS = 8_000;
    private static final int MAX_ANSWER_BYTES = 256 * 1024;
    /** Lists are taken from two computers: each one leaves itself out and may miss another. */
    private static final int LISTS_WANTED = 2;
    /** A first request includes the TLS handshake; above this it is measured again. */
    private static final int COLD_LATENCY_MS = 100;

    private final Context context;
    private final Listener listener;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable refresh = new Runnable() {
        @Override public void run() { refresh(); }
    };

    // everything below is used on the main thread only
    private List<Device> devices = Collections.emptyList();
    private final Set<String> announced = new LinkedHashSet<>();
    private ExecutorService pool;
    private boolean searching;
    private boolean searchAgain;
    private NsdManager nsd;
    private NsdManager.DiscoveryListener discovery;
    private final ArrayDeque<NsdServiceInfo> toResolve = new ArrayDeque<>();
    private boolean resolving;

    DeviceFinder(Context context, Listener listener) {
        this.context = context.getApplicationContext();
        this.listener = listener;
    }

    void start() {
        if (pool != null) return;
        pool = Executors.newCachedThreadPool();
        devices = load();
        startDiscovery();
        refresh();
    }

    void stop() {
        if (pool == null) return;
        main.removeCallbacksAndMessages(null);
        stopDiscovery();
        pool.shutdownNow();
        pool = null;
        searching = false;
        searchAgain = false;
    }

    void refresh() {
        if (pool == null) return;
        main.removeCallbacks(refresh);
        if (searching) {
            searchAgain = true;
            return;
        }
        final Set<String> start = startingPoints();
        if (start.isEmpty()) {
            listener.onDevices(devices, State.NOTHING_KNOWN);
            return; // a computer announced on the local network starts the search
        }
        searching = true;
        listener.onDevices(devices, State.SEARCHING);
        final ExecutorService p = pool;
        final List<Device> known = devices;
        final Set<String> unverified = new HashSet<>(announced);
        p.execute(new Runnable() {
            @Override public void run() {
                try {
                    search(p, known, start, unverified);
                } catch (InterruptedException | RejectedExecutionException ignored) {
                    // the home screen was left
                }
            }
        });
    }

    private Set<String> startingPoints() {
        Set<String> urls = new LinkedHashSet<>();
        for (Device d : devices) urls.add(d.url);
        try {
            JSONArray saved = new JSONArray(MainActivity.savedJson(context));
            for (int i = 0; i < saved.length(); i++) {
                String url = Device.baseUrl(saved.getJSONObject(i).optString("url"));
                if (url != null) urls.add(url);
            }
        } catch (JSONException ignored) {
        }
        urls.addAll(announced);
        return urls;
    }

    // ---------------------------------------------------------------- search (worker threads)

    /** Answer of one computer: about itself or, after /api/peers, about the others. */
    private static final class Answer {
        final String url;
        final Device self;
        final List<Device> peers;

        Answer(String url, Device self, List<Device> peers) {
            this.url = url;
            this.self = self;
            this.peers = peers;
        }
    }

    private void search(final ExecutorService p, List<Device> known, Set<String> start, Set<String> unverified)
            throws InterruptedException {
        long deadline = SystemClock.elapsedRealtime() + SEARCH_LIMIT_MS;
        CompletionService<Answer> requests = new ExecutorCompletionService<>(p);
        List<Device> probed = new ArrayList<>();
        List<Device> reported = new ArrayList<>();
        Set<String> asked = new HashSet<>(start);
        ArrayDeque<String> canList = new ArrayDeque<>();
        int listsMissing = LISTS_WANTED;
        int pending = 0;

        for (String url : start) {
            requests.submit(askDevice(url, unverified.contains(url) && !contains(known, url)));
            pending++;
        }
        while (pending > 0) {
            Future<Answer> f = requests.poll(deadline - SystemClock.elapsedRealtime(), TimeUnit.MILLISECONDS);
            if (f == null) break;
            pending--;
            Answer a;
            try {
                a = f.get();
            } catch (ExecutionException e) {
                continue; // logged by the request itself
            }
            if (a.self != null) {
                probed.add(a.self);
                canList.add(a.url);
            } else if (a.peers != null) {
                for (Device d : a.peers) {
                    reported.add(d);
                    if (d.status == Device.Status.ONLINE && asked.add(d.url)) {
                        requests.submit(askDevice(d.url, false));
                        pending++;
                    }
                }
            } else {
                listsMissing++; // no list from this one: ask another
            }
            while (listsMissing > 0 && !canList.isEmpty()) {
                listsMissing--;
                requests.submit(askPeers(canList.poll()));
                pending++;
            }
            // do not let the ones that are switched off hold up the others
            if (a.self != null) {
                report(p, Device.merge(known, reported, probed, System.currentTimeMillis(), false), State.SEARCHING);
            }
        }
        report(p, Device.merge(known, reported, probed, System.currentTimeMillis(), true),
                probed.isEmpty() ? State.NOBODY_ANSWERED : State.DONE);
    }

    private static boolean contains(List<Device> list, String url) {
        for (Device d : list) if (d.url.equals(url)) return true;
        return false;
    }

    private void report(final ExecutorService p, final List<Device> found, final State state) {
        main.post(new Runnable() {
            @Override public void run() {
                if (p != pool) return; // left the home screen in the meantime
                devices = found;
                if (state != State.SEARCHING) {
                    searching = false;
                    save(found);
                    main.postDelayed(refresh, searchAgain ? 0
                            : state == State.NOBODY_ANSWERED ? RETRY_AFTER_MS : REFRESH_EVERY_MS);
                    searchAgain = false;
                }
                listener.onDevices(found, state);
            }
        });
    }

    /** Asks a computer about itself. Fails with an exception when it does not answer as TailRemote. */
    private static Callable<Answer> askDevice(final String url, final boolean mustBeInTailnet) {
        return new Callable<Answer>() {
            @Override public Answer call() throws Exception {
                if (mustBeInTailnet) requireTailnet(Device.host(url));
                long t0 = SystemClock.elapsedRealtime();
                JSONObject o = new JSONObject(get(url + "/api/device"));
                int ms = (int) (SystemClock.elapsedRealtime() - t0);
                if (!"tailremote".equals(o.optString("service"))) throw new IOException("not TailRemote: " + url);
                if (ms > COLD_LATENCY_MS) {
                    try {
                        t0 = SystemClock.elapsedRealtime();
                        get(url + "/api/device");
                        ms = (int) (SystemClock.elapsedRealtime() - t0);
                    } catch (IOException ignored) {
                        // it did answer: keep the first value
                    }
                }
                return new Answer(url, new Device(url, o.optString("name"), Device.Status.ONLINE,
                        Math.max(1, ms), 0), null);
            }
        };
    }

    /** Asks a computer about the others. Never fails: without a list, another computer is asked. */
    private static Callable<Answer> askPeers(final String url) {
        return new Callable<Answer>() {
            @Override public Answer call() {
                try {
                    JSONArray rows = new JSONArray(get(url + "/api/peers"));
                    List<Device> peers = new ArrayList<>();
                    for (int i = 0; i < rows.length(); i++) {
                        JSONObject o = rows.getJSONObject(i);
                        String peer = Device.peerUrl(url, o.optString("url"));
                        if (peer == null) continue;
                        peers.add(new Device(peer, o.optString("name"),
                                o.optBoolean("available") ? Device.Status.ONLINE : Device.Status.OFFLINE,
                                Device.NO_LATENCY, Device.parseTime(o.optString("lastSeen"))));
                    }
                    return new Answer(url, null, peers);
                } catch (Exception e) {
                    Log.i(TAG, "no device list from " + url + ": " + e);
                    return new Answer(url, null, null);
                }
            }
        };
    }

    /**
     * Anybody on the same Wi-Fi can announce an address. Accept it only if the name leads to a Tailscale
     * address, which this phone can only reach inside its own tailnet.
     */
    private static void requireTailnet(String host) throws IOException {
        for (InetAddress a : InetAddress.getAllByName(host)) {
            if (!Device.isTailscaleAddress(a.getAddress())) throw new IOException("not in the tailnet: " + host);
        }
    }

    private static String get(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(CONNECT_TIMEOUT_MS);
        c.setReadTimeout(READ_TIMEOUT_MS);
        c.setUseCaches(false);
        c.setInstanceFollowRedirects(false);
        c.setRequestProperty("Accept", "application/json");
        int code = c.getResponseCode();
        if (code != 200) {
            c.disconnect();
            throw new IOException("HTTP " + code + ": " + url);
        }
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > MAX_ANSWER_BYTES) throw new IOException("answer too long: " + url);
            }
            return out.toString("UTF-8");
        }
    }

    // ---------------------------------------------------------------- saved list

    private SharedPreferences prefs() {
        return context.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
    }

    private List<Device> load() {
        List<Device> list = new ArrayList<>();
        try {
            JSONArray arr = new JSONArray(prefs().getString(KEY_DEVICES, "[]"));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                String url = Device.baseUrl(o.optString("url"));
                if (url == null) continue;
                list.add(new Device(url, o.optString("name"),
                        o.optBoolean("online") ? Device.Status.CHECKING : Device.Status.OFFLINE,
                        Device.NO_LATENCY, o.optLong("seen")));
            }
        } catch (JSONException ignored) {
        }
        return list;
    }

    private void save(List<Device> list) {
        try {
            JSONArray arr = new JSONArray();
            for (Device d : list) {
                arr.put(new JSONObject().put("url", d.url).put("name", d.name)
                        .put("online", d.status == Device.Status.ONLINE).put("seen", d.lastSeen));
            }
            prefs().edit().putString(KEY_DEVICES, arr.toString()).apply();
        } catch (JSONException ignored) {
        }
    }

    // ---------------------------------------------------------------- computers announced on the local network

    /** TailRemote hosts announce themselves with mDNS; the TXT record "url" holds the tailnet address. */
    private void startDiscovery() {
        nsd = (NsdManager) context.getSystemService(Context.NSD_SERVICE);
        if (nsd == null) return;
        NsdManager.DiscoveryListener l = new NsdManager.DiscoveryListener() {
            @Override public void onServiceFound(final NsdServiceInfo info) {
                final NsdManager.DiscoveryListener self = this;
                main.post(new Runnable() {
                    @Override public void run() {
                        if (discovery != self) return;
                        toResolve.add(info);
                        resolveNext();
                    }
                });
            }
            @Override public void onServiceLost(NsdServiceInfo info) { }
            @Override public void onDiscoveryStarted(String type) { }
            @Override public void onDiscoveryStopped(String type) { }
            @Override public void onStartDiscoveryFailed(String type, int error) {
                Log.i(TAG, "local search not started: " + error);
            }
            @Override public void onStopDiscoveryFailed(String type, int error) { }
        };
        try {
            discovery = l;
            nsd.discoverServices(SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, l);
        } catch (RuntimeException e) {
            discovery = null;
            Log.i(TAG, "local search not available: " + e);
        }
    }

    private void stopDiscovery() {
        NsdManager.DiscoveryListener l = discovery;
        discovery = null;
        resolving = false;
        toResolve.clear();
        if (l == null) return;
        try {
            nsd.stopServiceDiscovery(l);
        } catch (RuntimeException ignored) {
            // it had not started
        }
    }

    /** One at a time: older Android versions refuse a second request while one is running. */
    private void resolveNext() {
        if (resolving || toResolve.isEmpty()) return;
        resolving = true;
        final NsdManager.DiscoveryListener session = discovery;
        nsd.resolveService(toResolve.poll(), new NsdManager.ResolveListener() {
            @Override public void onServiceResolved(NsdServiceInfo info) {
                byte[] url = info.getAttributes().get("url");
                resolved(session, url == null ? null : new String(url, StandardCharsets.UTF_8));
            }
            @Override public void onResolveFailed(NsdServiceInfo info, int error) { resolved(session, null); }
        });
    }

    private void resolved(final NsdManager.DiscoveryListener session, final String raw) {
        main.post(new Runnable() {
            @Override public void run() {
                if (discovery != session) return;
                resolving = false;
                String url = Device.baseUrl(raw);
                if (url != null && Device.isTailscaleName(Device.host(url))
                        && !startingPoints().contains(url) && announced.add(url)) {
                    refresh();
                }
                resolveNext();
            }
        });
    }
}
