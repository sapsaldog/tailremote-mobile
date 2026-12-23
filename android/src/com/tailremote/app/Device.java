package com.tailremote.app;

import java.net.URI;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * One computer in "My Devices", plus the rules for building the list.
 * Uses no Android classes, so tests/DeviceTest.java can check it on a plain JVM.
 */
final class Device {

    enum Status { CHECKING, ONLINE, OFFLINE }

    static final int NO_LATENCY = -1;

    /** A computer nobody has reported for this long disappears from the list. */
    static final long FORGET_AFTER_MS = 30L * 24 * 60 * 60 * 1000;

    /** Address of the TailRemote host as returned by {@link #baseUrl}; also the identity of the computer. */
    final String url;
    final String name;
    final Status status;
    /** Round trip from this phone, or {@link #NO_LATENCY}. */
    final int latencyMs;
    /** Last time it was online, epoch milliseconds; 0 = unknown. */
    final long lastSeen;

    Device(String url, String name, Status status, int latencyMs, long lastSeen) {
        this.url = url;
        this.name = name == null || name.trim().isEmpty() ? firstLabel(url) : name.trim();
        this.status = status;
        this.latencyMs = latencyMs;
        this.lastSeen = lastSeen;
    }

    // ---------------------------------------------------------------- building the list

    /**
     * @param known    the list shown before (or saved last time)
     * @param reported what the asked computers say about the others
     * @param probed   computers that answered this phone directly
     * @param finished false while answers are still missing: computers without one keep their old status
     */
    static List<Device> merge(Collection<Device> known, Collection<Device> reported,
            Collection<Device> probed, long now, boolean finished) {
        Map<String, Device> before = new LinkedHashMap<>();
        for (Device d : known) before.put(d.url, d);

        Map<String, Device> out = new LinkedHashMap<>();
        for (Device r : reported) {
            Device other = out.get(r.url);
            // two computers may disagree: one that sees it online wins
            if (other != null && (other.status == Status.ONLINE || r.status != Status.ONLINE)) continue;
            Device old = before.get(r.url);
            long seen = r.status == Status.ONLINE ? now : Math.max(r.lastSeen, old == null ? 0 : old.lastSeen);
            out.put(r.url, new Device(r.url, r.name, r.status, NO_LATENCY, seen));
        }
        for (Device p : probed) {
            // A report carries the name shown in the Tailscale console, the computer itself only its own.
            // The name from the last search stays while the reports are on their way.
            Device named = out.containsKey(p.url) || finished ? out.get(p.url) : before.get(p.url);
            out.put(p.url, new Device(p.url, named != null ? named.name : p.name, Status.ONLINE, p.latencyMs, now));
        }
        for (Device k : before.values()) {
            if (out.containsKey(k.url)) continue;
            if (!finished) {
                out.put(k.url, k);
            } else if (now - k.lastSeen <= FORGET_AFTER_MS) {
                out.put(k.url, new Device(k.url, k.name, Status.OFFLINE, NO_LATENCY, k.lastSeen));
            }
        }

        List<Device> list = new ArrayList<>(out.values());
        Collections.sort(list, new Comparator<Device>() {
            @Override public int compare(Device a, Device b) {
                boolean aOff = a.status == Status.OFFLINE;
                boolean bOff = b.status == Status.OFFLINE;
                if (aOff != bOff) return aOff ? 1 : -1;
                int c = a.name.compareToIgnoreCase(b.name);
                return c != 0 ? c : a.url.compareTo(b.url);
            }
        });
        return list;
    }

    // ---------------------------------------------------------------- addresses

    /** "https://PC.example.ts.net:7443/?x" → "https://pc.example.ts.net:7443"; null unless it is https with a host name. */
    static String baseUrl(String raw) {
        if (raw == null) return null;
        try {
            URI u = new URI(raw.trim());
            String host = u.getHost();
            if (!"https".equalsIgnoreCase(u.getScheme()) || host == null || u.getUserInfo() != null) return null;
            host = host.toLowerCase(Locale.ROOT);
            if (host.endsWith(".")) host = host.substring(0, host.length() - 1);
            // an IP address cannot have a valid certificate here, so it could not be asked anyway
            if (host.indexOf('.') <= 0 || host.matches("[0-9.]+")) return null;
            int port = u.getPort();
            return "https://" + host + (port == -1 || port == 443 ? "" : ":" + port);
        } catch (Exception e) {
            return null;
        }
    }

    /** Address of another computer as reported by {@code reporter}; null if it is outside the same private network. */
    static String peerUrl(String reporter, String raw) {
        String url = baseUrl(raw);
        String from = baseUrl(reporter);
        if (url == null || from == null) return null;
        String host = host(url);
        String fromHost = host(from);
        boolean tailscale = isTailscaleName(host) && isTailscaleName(fromHost);
        return tailscale || domain(host).equals(domain(fromHost)) ? url : null;
    }

    static String host(String baseUrl) {
        String h = baseUrl.substring("https://".length());
        int colon = h.indexOf(':');
        return colon < 0 ? h : h.substring(0, colon);
    }

    static boolean isTailscaleName(String host) {
        return host.endsWith(".ts.net");
    }

    /** 100.64.0.0/10 or fd7a:115c:a1e0::/48: addresses that only exist inside a tailnet. */
    static boolean isTailscaleAddress(byte[] a) {
        if (a.length == 4) return (a[0] & 0xFF) == 100 && (a[1] & 0xC0) == 64;
        return a.length == 16 && (a[0] & 0xFF) == 0xFD && (a[1] & 0xFF) == 0x7A && (a[2] & 0xFF) == 0x11
                && (a[3] & 0xFF) == 0x5C && (a[4] & 0xFF) == 0xA1 && (a[5] & 0xFF) == 0xE0;
    }

    private static String domain(String host) {
        return host.substring(host.indexOf('.') + 1);
    }

    private static String firstLabel(String baseUrl) {
        String h = host(baseUrl);
        int dot = h.indexOf('.');
        return dot < 0 ? h : h.substring(0, dot);
    }

    // ---------------------------------------------------------------- time

    /** RFC 3339 → epoch milliseconds; 0 for missing, broken and the "never" value 0001-01-01. */
    static long parseTime(String raw) {
        if (raw == null || raw.isEmpty()) return 0;
        try {
            return Math.max(0, OffsetDateTime.parse(raw).toInstant().toEpochMilli());
        } catch (Exception e) {
            return 0;
        }
    }
}
